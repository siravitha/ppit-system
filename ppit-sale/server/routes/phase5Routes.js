const bcrypt = require('bcryptjs');
const { db, logActivity, getSetting } = require('../../../server/db');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { consumeStepUpProof } = require('../../../server/stepUpStore');
const { verifyUserCardAndPin } = require('../../../server/routes/authCardRoutes');
const { buildEtaxXml } = require('../../../server/etaxGenerator');
const { notifyApprovalPendingAsync, registerApprovalHandlers } = require('../../../server/telegramApprovalBot');

function verifyApprovalAuth(req) {
  const userPinRow = db.prepare(`SELECT approval_pin_hash FROM users WHERE id = ?`).get(req.user.id);
  if (req.body?.step_up_token) {
    const proof = consumeStepUpProof(req.body.step_up_token, req.user.id);
    if (!proof) {
      return {
        ok: false,
        status: 403,
        error: 'การยืนยันตัวตนด้วยบัตร/Passkey หมดอายุหรือไม่ถูกต้อง กรุณายืนยันใหม่อีกครั้ง',
        requireMfa: true
      };
    }
    return { ok: true, method: proof.method };
  }
  if (req.body?.card_uid && req.body?.card_type) {
    const cardCheck = verifyUserCardAndPin({
      userId: req.user.id,
      cardType: req.body.card_type,
      cardUid: req.body.card_uid,
      pin: req.body.pin
    });
    if (!cardCheck.ok) {
      return {
        ok: false,
        status: cardCheck.status,
        error: cardCheck.error,
        requirePin: cardCheck.requirePin,
        requireMfa: true
      };
    }
    return { ok: true, method: cardCheck.method };
  }
  const mfaPolicy = getSetting('approval_require_mfa', 'optional') || 'optional';
  if (mfaPolicy === 'card_or_passkey') {
    return {
      ok: false,
      status: 403,
      error: 'นโยบายระบบกำหนดให้ต้องยืนยันตัวตนด้วยบัตร NFC, บัตรประชาชน หรือ Passkey ก่อนลงนามอนุมัติ',
      requireMfa: true
    };
  }
  if (userPinRow?.approval_pin_hash) {
    const pinInput = String(req.body?.pin || '').trim();
    if (!pinInput) {
      return { ok: false, status: 400, error: 'กรุณากรอก PIN ยืนยันการลงนาม (6 หลัก)', requirePin: true };
    }
    if (!bcrypt.compareSync(pinInput, userPinRow.approval_pin_hash)) {
      return { ok: false, status: 403, error: 'รหัส PIN ยืนยันการลงนามไม่ถูกต้อง', requirePin: true };
    }
    return { ok: true, method: 'PIN' };
  }
  return { ok: true, method: 'SESSION' };
}

function registerPhase5Routes(app) {
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];
  const requireExport = [authenticateDownload('report'), requirePermission('can_export')];

  // 1. Offline ETDA e-Tax Invoice / e-Receipt XML Export
  app.get('/api/sale/documents/:id/etax-xml', ...requireExport, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    if (['ยกเลิก', 'แปลงเอกสารแล้ว', 'รับชำระครบแล้ว', 'รับชำระบางส่วน'].includes(doc.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${doc.status}" ไม่สามารถส่งกลับแก้ไขได้` });
    }
    if (doc.status === 'ยกเลิก') {
      return res.status(409).json({ error: 'ไม่สามารถส่งออก e-Tax XML สำหรับเอกสารที่ยกเลิกแล้วได้' });
    }
    if (!['TX', 'RC', 'IV', 'CN', 'DN'].includes(doc.doc_type)) {
      return res.status(400).json({ error: 'รองรับการส่งออก e-Tax XML เฉพาะใบกำกับภาษี (TX), ใบเสร็จรับเงิน (RC), ใบแจ้งหนี้ (IV) และใบลด/เพิ่มหนี้' });
    }

    const items = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC, id ASC`).all(id);
    const settingRows = db.prepare(`SELECT key, value FROM sale_settings`).all();
    const settings = {};
    for (const r of settingRows) settings[r.key] = r.value;

    const xml = buildEtaxXml(doc, items, settings);
    logActivity(req.user, 'EXPORT_ETAX', 'sale_documents', id, `ส่งออก ETDA e-Tax XML เอกสาร ${doc.doc_number}`, req);

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ETAX-${doc.doc_number}.xml"`);
    res.send(xml);
  });

  // 2. Unified Mobile Approval Queue (Outgoing + Quotations + Purchase Orders)
  app.get('/api/approvals/unified', authenticate, (req, res) => {
    const outgoing = req.user.permissions.workspace_doc ? db
      .prepare(
        `SELECT o.*,
                ec.full_name AS creator_name, ec.position AS creator_position,
                ea.full_name AS approver_name, ea.position AS approver_position,
                ea.user_id AS approver_user_id,
                c.contract_no AS ref_contract_no, c.agency AS ref_contract_agency
         FROM outgoing_documents o
         LEFT JOIN employees ec ON o.creator_employee_id = ec.id
         LEFT JOIN employees ea ON o.approver_employee_id = ea.id
         LEFT JOIN contracts c ON o.reference_contract_id = c.id
         WHERE COALESCE(o.voided_at, '') = ''
           AND o.approval_status IN ('รออนุมัติ', 'ส่งกลับแก้ไข')
         ORDER BY
           CASE WHEN o.approval_requested_at != '' THEN 0 ELSE 1 END ASC,
           o.approval_requested_at DESC,
           o.id DESC`
      )
      .all() : [];

    const qtRows = req.user.permissions.workspace_sale && req.user.permissions.page_sale ? db
      .prepare(
        `SELECT s.*, c.contract_no, sp.full_name AS salesperson_name, ap.full_name AS approver_name
         FROM sale_documents s
         LEFT JOIN contracts c ON s.contract_id = c.id
         LEFT JOIN employees sp ON s.salesperson_id = sp.id
         LEFT JOIN employees ap ON s.approver_id = ap.id
         WHERE s.doc_type = 'QT'
           AND s.status IN ('ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข')
           AND COALESCE(s.approved_at, '') = ''
         ORDER BY CASE WHEN s.status = 'รออนุมัติ' THEN 0 ELSE 1 END ASC, s.id DESC`
      )
      .all() : [];
    const qtItemStmt = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`);
    const quotations = qtRows.map((q) => {
      const items = qtItemStmt.all(q.id);
      if (req.user.role !== 'admin' && !req.user.permissions?.view_cost_margin) {
        delete q.total_cost;
        delete q.gross_profit;
        delete q.margin_percent;
      }
      return { ...q, items };
    });

    const poRows = req.user.permissions.workspace_sale && req.user.permissions.page_purchasing ? db
      .prepare(
        `SELECT d.*, c.contract_no, ap.full_name AS approver_name
         FROM purchase_documents d
         LEFT JOIN contracts c ON d.contract_id = c.id
         LEFT JOIN employees ap ON d.approver_id = ap.id
         WHERE d.doc_type IN ('PR', 'PO', 'WO')
           AND d.status IN ('ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข')
           AND COALESCE(d.approved_at, '') = ''
         ORDER BY CASE WHEN d.status = 'รออนุมัติ' THEN 0 ELSE 1 END ASC, d.id DESC`
      )
      .all() : [];
    const poItemStmt = db.prepare(`SELECT * FROM purchase_document_items WHERE doc_id = ? ORDER BY line_no ASC`);
    const purchase_orders = poRows.map((po) => ({ ...po, items: poItemStmt.all(po.id) }));

    const counts = {
      outgoing: outgoing.filter((r) => r.approval_status === 'รออนุมัติ').length,
      quotations: quotations.filter((r) => r.status === 'รออนุมัติ').length,
      purchase_orders: purchase_orders.filter((r) => r.status === 'รออนุมัติ').length
    };
    counts.total = counts.outgoing + counts.quotations + counts.purchase_orders;

    res.json({ ok: true, outgoing, quotations, purchase_orders, counts });
  });

  // 3. QT Request Approval & Reject
  app.post('/api/sale/documents/:id/request-approval', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    if (['ยกเลิก', 'แปลงเอกสารแล้ว', 'รับชำระครบแล้ว', 'รับชำระบางส่วน'].includes(doc.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${doc.status}" ไม่สามารถส่งกลับแก้ไขได้` });
    }
    if (doc.status === 'ยกเลิก') return res.status(409).json({ error: 'เอกสารที่ยกเลิกแล้วไม่สามารถส่งขออนุมัติได้' });
    if (doc.approved_at) return res.status(409).json({ error: 'เอกสารนี้อนุมัติแล้ว' });

    db.prepare(
      `UPDATE sale_documents SET status = 'รออนุมัติ', approval_status = 'pending_approval', rejection_reason = '', updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(id);
    logActivity(req.user, 'REQUEST_APPROVAL', 'sale_documents', id, `ส่งขออนุมัติเอกสาร ${doc.doc_number}`, req);
    notifyApprovalPendingAsync({
      kind: 'sale',
      doc,
      requester: req.user,
      baseUrl: `${req.protocol}://${req.get('host')}`
    });
    res.json({ ok: true, status: 'รออนุมัติ' });
  });

  app.post('/api/sale/documents/:id/reject-approval', authenticate, (req, res) => {
    if (req.user.role !== 'admin' && !req.user.permissions?.can_approve) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ส่งกลับแก้ไขเอกสาร' });
    }
    const id = parseInt(req.params.id, 10);
    const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    if (['ยกเลิก', 'แปลงเอกสารแล้ว', 'รับชำระครบแล้ว', 'รับชำระบางส่วน'].includes(doc.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${doc.status}" ไม่สามารถส่งกลับแก้ไขได้` });
    }
    const reason = String(req.body?.reason || '').trim() || 'ส่งกลับแก้ไข';

    db.prepare(
      `UPDATE sale_documents SET status = 'ส่งกลับแก้ไข', approval_status = 'rejected', rejection_reason = ?, approved_at = '', updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(reason, id);
    logActivity(req.user, 'REJECT', 'sale_documents', id, `ส่งกลับแก้ไข ${doc.doc_number}: ${reason}`, req);
    res.json({ ok: true, status: 'ส่งกลับแก้ไข' });
  });

  // 4. Purchase (PR/PO/WO) Request Approval, Approve (with PIN/NFC/ThaiID/Passkey), & Reject
  app.post('/api/purchase/documents/:id/request-approval', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const po = db.prepare(`SELECT * FROM purchase_documents WHERE id = ? AND doc_type IN ('PR', 'PO', 'WO')`).get(id);
    if (!po) return res.status(404).json({ error: 'ไม่พบเอกสารจัดซื้อ (PR/PO/WO)' });
    if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${po.status}" ไม่สามารถส่งกลับแก้ไขได้` });
    }
    if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${po.status}" ไม่สามารถส่งขออนุมัติซ้ำได้` });
    }

    db.prepare(
      `UPDATE purchase_documents SET status = 'รออนุมัติ', approval_status = 'pending_approval', rejection_reason = '', updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(id);
    logActivity(req.user, 'REQUEST_APPROVAL', 'purchase_documents', id, `ส่งขออนุมัติเอกสาร ${po.doc_number}`, req);
    notifyApprovalPendingAsync({
      kind: 'purchase',
      doc: po,
      requester: req.user,
      baseUrl: `${req.protocol}://${req.get('host')}`
    });
    res.json({ ok: true, status: 'รออนุมัติ', approval_status: 'pending_approval' });
  });

  app.post('/api/purchase/documents/:id/approve', authenticate, (req, res) => {
    if (req.user.role !== 'admin' && !req.user.permissions?.can_approve) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์อนุมัติเอกสารจัดซื้อ' });
    }
    const id = parseInt(req.params.id, 10);
    const po = db.prepare(`SELECT * FROM purchase_documents WHERE id = ? AND doc_type IN ('PR', 'PO', 'WO')`).get(id);
    if (!po) return res.status(404).json({ error: 'ไม่พบเอกสารจัดซื้อ (PR/PO/WO)' });
    if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${po.status}" ไม่สามารถส่งกลับแก้ไขได้` });
    }
    if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${po.status}" ไม่สามารถอนุมัติซ้ำได้` });
    }

    const authCheck = verifyApprovalAuth(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        error: authCheck.error,
        requirePin: authCheck.requirePin,
        requireMfa: authCheck.requireMfa
      });
    }

    const approvedStatus = po.doc_type === 'PR' ? 'อนุมัติแล้ว' : 'อนุมัติสั่งซื้อ';
    const approverId = req.body?.approver_id ? parseInt(req.body.approver_id, 10) : po.approver_id;
    db.prepare(
      `UPDATE purchase_documents
       SET status = ?, approval_status = 'approved', approver_id = ?, approved_at = datetime('now', 'localtime'),
           approved_by_user_id = ?, rejection_reason = '', updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(approvedStatus, approverId || null, req.user.id, id);

    logActivity(
      req.user,
      'APPROVE',
      'purchase_documents',
      id,
      `อนุมัติเอกสาร ${po.doc_number} (ยืนยันตัวตน: ${authCheck.method})`,
      req
    );
    const updated = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
    res.json({ ok: true, data: updated, auth_method: authCheck.method });
  });

  app.post('/api/purchase/documents/:id/reject-approval', authenticate, (req, res) => {
    if (req.user.role !== 'admin' && !req.user.permissions?.can_approve) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ส่งกลับแก้ไขเอกสารจัดซื้อ' });
    }
    const id = parseInt(req.params.id, 10);
    const po = db.prepare(`SELECT * FROM purchase_documents WHERE id = ? AND doc_type IN ('PR', 'PO', 'WO')`).get(id);
    if (!po) return res.status(404).json({ error: 'ไม่พบเอกสารจัดซื้อ (PR/PO/WO)' });
    if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
      return res.status(409).json({ error: `เอกสารสถานะ "${po.status}" ไม่สามารถส่งกลับแก้ไขได้` });
    }
    const reason = String(req.body?.reason || '').trim() || 'ส่งกลับแก้ไข';

    db.prepare(
      `UPDATE purchase_documents SET status = 'ส่งกลับแก้ไข', approval_status = 'rejected', rejection_reason = ?, approved_at = '', updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(reason, id);
    logActivity(req.user, 'REJECT', 'purchase_documents', id, `ส่งกลับแก้ไข ${po.doc_number}: ${reason}`, req);
    res.json({ ok: true, status: 'ส่งกลับแก้ไข', approval_status: 'rejected' });
  });

  registerApprovalHandlers({
    purchase: {
      approve: async ({ docId, actor, tgLabel }) => {
        const po = db.prepare(`SELECT * FROM purchase_documents WHERE id = ? AND doc_type IN ('PR', 'PO', 'WO')`).get(docId);
        if (!po) throw new Error('ไม่พบเอกสารจัดซื้อ (PR/PO/WO)');
        if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
          throw new Error(`เอกสารสถานะ "${po.status}" ไม่สามารถอนุมัติได้`);
        }
        if (po.approved_at || po.approval_status === 'approved') {
          throw new Error(`เอกสาร ${po.doc_number} อนุมัติไปแล้ว`);
        }
        const approvedStatus = po.doc_type === 'PR' ? 'อนุมัติแล้ว' : 'อนุมัติสั่งซื้อ';
        db.prepare(
          `UPDATE purchase_documents
           SET status = ?, approval_status = 'approved', approved_at = datetime('now', 'localtime'),
               approved_by_user_id = ?, rejection_reason = '', updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(approvedStatus, actor?.id || null, docId);
        logActivity(actor, 'APPROVE', 'purchase_documents', docId, `อนุมัติเอกสาร ${po.doc_number} ผ่าน Telegram (${tgLabel})`);
        return { toast: `✅ อนุมัติ ${po.doc_number} เรียบร้อยแล้ว` };
      },
      reject: async ({ docId, actor, tgLabel }) => {
        const po = db.prepare(`SELECT * FROM purchase_documents WHERE id = ? AND doc_type IN ('PR', 'PO', 'WO')`).get(docId);
        if (!po) throw new Error('ไม่พบเอกสารจัดซื้อ (PR/PO/WO)');
        if (['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ดำเนินการแล้ว', 'ชำระแล้ว', 'ชำระบางส่วน'].includes(po.status)) {
          throw new Error(`เอกสารสถานะ "${po.status}" ไม่สามารถส่งกลับแก้ไขได้`);
        }
        const reason = `ส่งกลับแก้ไขผ่าน Telegram (${tgLabel})`;
        db.prepare(
          `UPDATE purchase_documents SET status = 'ส่งกลับแก้ไข', approval_status = 'rejected', rejection_reason = ?, approved_at = '', updated_at = datetime('now', 'localtime') WHERE id = ?`
        ).run(reason, docId);
        logActivity(actor, 'REJECT', 'purchase_documents', docId, `ส่งกลับแก้ไข ${po.doc_number} ผ่าน Telegram (${tgLabel})`);
        return { toast: `❌ ส่งกลับแก้ไข ${po.doc_number} แล้ว` };
      }
    }
  });
}

module.exports = { registerPhase5Routes };
