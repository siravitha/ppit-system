const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db, logActivity, getSetting } = require('../../../server/db');
const { authenticate } = require('../../../server/auth');
const { consumeStepUpProof } = require('../../../server/stepUpStore');
const { verifyUserCardAndPin } = require('../../../server/routes/authCardRoutes');
const notifier = require('../../../server/notifier');
const { registerApprovalHandlers } = require('../../../server/telegramApprovalBot');

const verifyHits = new Map();

function computeDocHash(doc) {
  const sigHash = crypto.createHash('sha256').update(String(doc.signed_signature_snapshot || '')).digest('hex');
  const payload = JSON.stringify([
    doc.doc_number,
    doc.doc_date,
    doc.category,
    doc.subject,
    doc.recipient,
    doc.body_content || '',
    doc.attachments_text || '',
    doc.reference_contract_id || null,
    doc.approver_employee_id || null,
    doc.approved_at || '',
    sigHash
  ]);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

const formatVerifyCode = (hash) => (hash ? hash.slice(0, 12).toUpperCase().match(/.{4}/g).join('-') : '');

function registerOutgoingSecurityRoutes(app, { adminOnly, badImage }) {
  const getDoc = (id) => db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(id);

  // =========================
  // OUTGOING DOCUMENTS: lock / void / approve
  // =========================
  app.put('/api/outgoing/:id', authenticate, (req, res, next) => {
    const doc = getDoc(parseInt(req.params.id, 10));
    if (doc && doc.voided_at) {
      return res.status(409).json({ error: `เอกสาร ${doc.doc_number} ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้` });
    }
    if (doc && doc.approval_status === 'อนุมัติแล้ว') {
      return res.status(409).json({
        error: `เอกสาร ${doc.doc_number} ลงนามอนุมัติแล้ว ไม่สามารถแก้ไขได้ (ผู้ดูแลระบบต้อง "ยกเลิกลายเซ็น" ก่อนจึงจะแก้ไขได้)`
      });
    }
    next();
  });

  app.post('/api/outgoing/:id/reject', authenticate, (req, res, next) => {
    const doc = getDoc(parseInt(req.params.id, 10));
    if (doc && (doc.voided_at || doc.approval_status === 'อนุมัติแล้ว')) {
      return res.status(409).json({
        error: 'เอกสารนี้ลงนามแล้วหรือถูกยกเลิกแล้ว กรุณาใช้ "ยกเลิกลายเซ็น" (ผู้ดูแลระบบ) หรือ "ยกเลิกเอกสาร"'
      });
    }
    next();
  });

  app.delete('/api/outgoing/:id', authenticate, (req, res) => {
    res.status(405).json({
      error: 'ไม่อนุญาตให้ลบเอกสารออก เพื่อรักษาเลขที่ในทะเบียน กรุณาใช้ "ยกเลิกเอกสาร (Void)" พร้อมระบุเหตุผล'
    });
  });

  app.post('/api/outgoing/:id/void', authenticate, (req, res) => {
    const doc = getDoc(parseInt(req.params.id, 10));
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ error: 'กรุณาระบุเหตุผลการยกเลิกเอกสาร (อย่างน้อย 3 ตัวอักษร)' });
    if (doc.voided_at) return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกไปแล้ว' });
    if (doc.approval_status === 'อนุมัติแล้ว' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'เอกสารที่ลงนามแล้ว เฉพาะผู้ดูแลระบบเท่านั้นที่ยกเลิกได้' });
    }
    db.prepare(
      `UPDATE outgoing_documents
       SET status = 'ยกเลิก', void_reason = ?, voided_at = datetime('now', 'localtime'), voided_by = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(reason, req.user.id, doc.id);
    logActivity(req.user, 'VOID', 'outgoing', doc.id, `ยกเลิกเอกสาร ${doc.doc_number} เหตุผล: ${reason}`);
    res.json({ ok: true });
  });

  app.patch('/api/outgoing/:id/delivery-status', authenticate, (req, res) => {
    const doc = getDoc(parseInt(req.params.id, 10));
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });
    if (doc.voided_at) return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกแล้ว' });

    const nextStatus = String(req.body?.status || '').trim();
    if (!['รอส่ง', 'ส่งแล้ว', 'ตอบรับแล้ว'].includes(nextStatus)) {
      return res.status(400).json({ error: 'สถานะต้องเป็น รอส่ง, ส่งแล้ว หรือ ตอบรับแล้ว' });
    }

    db.prepare(
      `UPDATE outgoing_documents
       SET status = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(nextStatus, doc.id);

    logActivity(req.user, 'UPDATE', 'outgoing', doc.id, `อัปเดตสถานะการจัดส่งเอกสาร ${doc.doc_number} เป็น "${nextStatus}"`, req);
    res.json({ ok: true, status: nextStatus });
  });

  app.post('/api/outgoing/:id/revoke-approval', ...adminOnly, (req, res) => {
    const doc = getDoc(parseInt(req.params.id, 10));
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });
    if (doc.approval_status !== 'อนุมัติแล้ว') return res.status(409).json({ error: 'เอกสารนี้ยังไม่ได้ลงนามอนุมัติ' });
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ error: 'กรุณาระบุเหตุผลการยกเลิกลายเซ็น' });
    db.prepare(
      `UPDATE outgoing_documents
       SET approval_status = 'รออนุมัติ', approved_at = '', signed_signature_snapshot = '', approval_hash = '',
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(doc.id);
    logActivity(req.user, 'REVOKE', 'outgoing', doc.id, `ยกเลิกลายเซ็นดิจิทัลเอกสาร ${doc.doc_number} เหตุผล: ${reason}`);
    res.json({ ok: true });
  });

  app.post('/api/outgoing/:id/approve', authenticate, (req, res) => {
    const doc = getDoc(parseInt(req.params.id, 10));
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });
    if (doc.voided_at) return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกแล้ว' });
    if (doc.approval_status === 'อนุมัติแล้ว') return res.status(409).json({ error: 'เอกสารนี้ลงนามอนุมัติแล้ว' });

    const approverId = parseInt(req.body?.approver_employee_id, 10) || doc.approver_employee_id;
    if (!approverId) {
      return res.status(400).json({ error: 'กรุณาระบุผู้อนุมัติ / ผู้มีอำนาจลงนามก่อนลงนามดิจิทัล' });
    }
    const approver = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(approverId);
    if (!approver) return res.status(404).json({ error: 'ไม่พบข้อมูลผู้อนุมัติในทะเบียนพนักงาน' });
    if (!approver.is_approver) {
      return res.status(400).json({ error: `"${approver.full_name}" ไม่ได้ถูกกำหนดเป็นผู้อนุมัติ/ผู้มีอำนาจลงนามในทะเบียนพนักงาน` });
    }

    const isAdmin = req.user.role === 'admin';
    const hasApprovePerm = Boolean(req.user.permissions?.can_approve || isAdmin);
    if (!hasApprovePerm) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ลงนามอนุมัติเอกสาร' });
    }
    const isSelf = approver.user_id && approver.user_id === req.user.id;
    if (!isAdmin && !isSelf) {
      return res.status(403).json({
        error: `เฉพาะ ${approver.full_name} (เจ้าของลายเซ็นที่ผูกกับบัญชีผู้ใช้) หรือผู้ดูแลระบบเท่านั้นที่ลงนามแทนได้`
      });
    }

    const userPinRow = db.prepare(`SELECT approval_pin_hash FROM users WHERE id = ?`).get(req.user.id);
    let authMethod = '';

    if (req.body?.step_up_token) {
      const proof = consumeStepUpProof(req.body.step_up_token, req.user.id);
      if (!proof) {
        return res.status(403).json({
          error: 'การยืนยันตัวตนด้วยบัตร/Passkey หมดอายุหรือไม่ถูกต้อง กรุณายืนยันใหม่อีกครั้ง',
          requireMfa: true
        });
      }
      authMethod = proof.method;
    } else if (req.body?.card_uid && req.body?.card_type) {
      const cardCheck = verifyUserCardAndPin({
        userId: req.user.id,
        cardType: req.body.card_type,
        cardUid: req.body.card_uid,
        pin: req.body.pin
      });
      if (!cardCheck.ok) {
        return res.status(cardCheck.status).json({ error: cardCheck.error, requirePin: cardCheck.requirePin, requireMfa: true });
      }
      authMethod = cardCheck.method;
    } else {
      const mfaPolicy = getSetting('approval_require_mfa', 'optional') || 'optional';
      if (mfaPolicy === 'card_or_passkey') {
        return res.status(403).json({
          error: 'นโยบายระบบกำหนดให้ต้องยืนยันตัวตนด้วยบัตร NFC, บัตรประชาชน หรือ Passkey ก่อนลงนามอนุมัติ',
          requireMfa: true
        });
      }
      if (userPinRow?.approval_pin_hash) {
        const pinInput = String(req.body?.pin || '').trim();
        if (!pinInput) {
          return res.status(400).json({ error: 'กรุณากรอก PIN ยืนยันการลงนาม (6 หลัก)', requirePin: true });
        }
        if (!bcrypt.compareSync(pinInput, userPinRow.approval_pin_hash)) {
          return res.status(403).json({ error: 'รหัส PIN ยืนยันการลงนามไม่ถูกต้อง', requirePin: true });
        }
        authMethod = 'PIN';
      } else {
        authMethod = 'SESSION';
      }
    }

    const signature = String(req.body?.signature_override || approver.signature_data || '').trim();
    if (!signature) {
      return res.status(400).json({
        error: `ยังไม่มีลายเซ็นดิจิทัลของ "${approver.full_name}" กรุณาเพิ่มลายเซ็นในหน้าทะเบียนพนักงาน หรือเซ็นสดในหน้าต่างนี้`
      });
    }
    if (badImage(signature)) return res.status(400).json({ error: 'ข้อมูลลายเซ็นไม่ถูกต้อง' });

    const approveIp = String(req.ip || req.headers?.['x-forwarded-for'] || '').slice(0, 80);
    const approveUa = String(req.headers?.['user-agent'] || '').slice(0, 220);

    db.prepare(
      `UPDATE outgoing_documents
       SET approver_employee_id = ?, approval_status = 'อนุมัติแล้ว',
           approved_at = datetime('now', 'localtime'), approved_by_user_id = ?,
           signed_signature_snapshot = ?,
           approved_ip = ?, approved_user_agent = ?,
           approval_auth_method = ?,
           status = CASE WHEN status = 'ร่าง' THEN 'รอส่ง' ELSE status END,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(approverId, req.user.id, signature, approveIp, approveUa, authMethod, doc.id);

    const fresh = getDoc(doc.id);
    const hash = computeDocHash(fresh);
    db.prepare(`UPDATE outgoing_documents SET approval_hash = ? WHERE id = ?`).run(hash, doc.id);

    logActivity(
      req.user,
      'APPROVE',
      'outgoing',
      doc.id,
      `ลงนามอนุมัติดิจิทัลเอกสาร ${doc.doc_number} (ผู้มีอำนาจลงนาม: ${approver.full_name}, ดำเนินการโดย ${req.user.username}, ยืนยันตัวตน: ${authMethod}) รหัสตรวจสอบ ${formatVerifyCode(hash)}`,
      req
    );
    res.json({ ok: true, verify_code: formatVerifyCode(hash), auth_method: authMethod });
  });

  // =========================
  // ONLINE / MOBILE APPROVAL WORKFLOW & PIN
  // =========================
  app.get('/api/auth/approval-pin', authenticate, (req, res) => {
    const row = db.prepare(`SELECT approval_pin_hash FROM users WHERE id = ?`).get(req.user.id);
    res.json({ ok: true, hasPin: Boolean(row?.approval_pin_hash) });
  });

  app.put('/api/auth/approval-pin', authenticate, (req, res) => {
    const pin = String(req.body?.pin || '').trim();
    if (!pin) {
      db.prepare(`UPDATE users SET approval_pin_hash = '' WHERE id = ?`).run(req.user.id);
      return res.json({ ok: true, hasPin: false });
    }
    if (!/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'รหัส PIN ต้องเป็นตัวเลข 6 หลัก' });
    }
    const hash = bcrypt.hashSync(pin, 10);
    db.prepare(`UPDATE users SET approval_pin_hash = ? WHERE id = ?`).run(hash, req.user.id);
    logActivity(req.user, 'UPDATE', 'users', req.user.id, 'ตั้งค่า/เปลี่ยนรหัส PIN ยืนยันการอนุมัติออนไลน์ (6 หลัก)', req);
    res.json({ ok: true, hasPin: true });
  });

  app.get('/api/approvals/pending', authenticate, (req, res) => {
    const rows = db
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
      .all();
    const qtCnt = db.prepare(`SELECT COUNT(*) AS cnt FROM sale_documents WHERE doc_type = 'QT' AND status = 'รออนุมัติ'`).get().cnt;
    const poCnt = db.prepare(`SELECT COUNT(*) AS cnt FROM purchase_documents WHERE doc_type = 'PO' AND status = 'รออนุมัติ'`).get().cnt;
    const outPending = rows.filter((r) => r.approval_status === 'รออนุมัติ').length;
    res.json({
      ok: true,
      data: rows,
      pendingCount: outPending + qtCnt + poCnt,
      pendingOutgoingCount: outPending,
      pendingQtCount: qtCnt,
      pendingPoCount: poCnt
    });
  });

  app.post('/api/outgoing/:id/request-approval', authenticate, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const doc = getDoc(id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });
    if (doc.voided_at) return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกแล้ว' });
    if (doc.approval_status === 'อนุมัติแล้ว') return res.status(409).json({ error: 'เอกสารนี้อนุมัติแล้ว' });

    db.prepare(
      `UPDATE outgoing_documents
       SET approval_status = 'รออนุมัติ',
           approval_requested_at = datetime('now', 'localtime'),
           approval_requested_by = ?,
           rejection_reason = '',
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(req.user.id, id);

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const publicBase = (getSetting('app_public_url', '') || baseUrl || notifier.DEFAULT_PUBLIC_URL || 'https://183.89.207.216:3443').replace(/\/+$/, '');
    let notifyResult = { sent: false, channels: [], errors: [], link: `${publicBase}/?page=approvals&doc=${id}` };
    try {
      notifyResult = await notifier.sendApprovalAlert({ doc, requester: req.user, baseUrl });
    } catch (err) {
      notifyResult.errors = [err.message];
    }

    logActivity(
      req.user,
      'REQUEST_APPROVAL',
      'outgoing',
      id,
      `ส่งขออนุมัติออนไลน์เอกสาร ${doc.doc_number}${notifyResult.sent ? ` (แจ้งเตือน ${notifyResult.channels.join(', ')})` : ''}`,
      req
    );
    res.json({ ok: true, ...notifyResult });
  });

  app.post('/api/outgoing/:id/reject', authenticate, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const doc = getDoc(id);
    if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });
    if (doc.voided_at) return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกแล้ว' });
    if (doc.approval_status === 'อนุมัติแล้ว') return res.status(409).json({ error: 'เอกสารนี้อนุมัติแล้ว' });

    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ error: 'กรุณาระบุเหตุผลในการส่งกลับแก้ไข' });

    const isAdmin = req.user.role === 'admin';
    if (!req.user.permissions?.can_approve && !isAdmin) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ส่งกลับแก้ไขเอกสาร' });
    }
    const approver = doc.approver_employee_id
      ? db.prepare(`SELECT user_id FROM employees WHERE id = ?`).get(doc.approver_employee_id)
      : null;
    const isSelf = approver?.user_id && approver.user_id === req.user.id;
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ error: 'เฉพาะผู้อนุมัติหรือผู้ดูแลระบบเท่านั้นที่ส่งกลับแก้ไขได้' });
    }

    db.prepare(
      `UPDATE outgoing_documents
       SET approval_status = 'ส่งกลับแก้ไข',
           rejection_reason = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(reason, id);

    logActivity(req.user, 'REJECT', 'outgoing', id, `ส่งกลับแก้ไขเอกสาร ${doc.doc_number}: ${reason}`, req);
    res.json({ ok: true });
  });

  registerApprovalHandlers({
    outgoing: {
      approve: async ({ docId, actor, tgLabel }) => {
        const doc = getDoc(docId);
        if (!doc) throw new Error('ไม่พบเอกสารออก');
        if (doc.voided_at) throw new Error('เอกสารนี้ถูกยกเลิกแล้ว');
        if (doc.approval_status === 'อนุมัติแล้ว') throw new Error('เอกสารนี้อนุมัติไปแล้ว');
        const approver = doc.approver_employee_id
          ? db.prepare(`SELECT * FROM employees WHERE id = ?`).get(doc.approver_employee_id)
          : db
              .prepare(
                `SELECT * FROM employees WHERE is_approver = 1 ORDER BY CASE WHEN COALESCE(signature_data, '') != '' THEN 0 ELSE 1 END ASC, id ASC LIMIT 1`
              )
              .get();
        const approverId = approver?.id || doc.approver_employee_id || null;
        const signature = String(approver?.signature_data || '').trim();
        db.prepare(
          `UPDATE outgoing_documents
           SET approver_employee_id = ?, approval_status = 'อนุมัติแล้ว',
               approved_at = datetime('now', 'localtime'), approved_by_user_id = ?,
               signed_signature_snapshot = ?,
               approval_auth_method = 'TELEGRAM_BOT',
               status = CASE WHEN status = 'ร่าง' THEN 'รอส่ง' ELSE status END,
               updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(approverId, actor?.id || null, signature, doc.id);
        const fresh = getDoc(doc.id);
        const hash = computeDocHash(fresh);
        db.prepare(`UPDATE outgoing_documents SET approval_hash = ? WHERE id = ?`).run(hash, doc.id);
        logActivity(
          actor,
          'APPROVE',
          'outgoing',
          doc.id,
          `อนุมัติเอกสาร ${doc.doc_number} ผ่าน Telegram (${tgLabel}) รหัสตรวจสอบ ${formatVerifyCode(hash)}`
        );
        return { toast: `✅ อนุมัติ ${doc.doc_number} เรียบร้อยแล้ว` };
      },
      reject: async ({ docId, actor, tgLabel }) => {
        const doc = getDoc(docId);
        if (!doc) throw new Error('ไม่พบเอกสารออก');
        if (doc.voided_at) throw new Error('เอกสารนี้ถูกยกเลิกแล้ว');
        if (doc.approval_status === 'อนุมัติแล้ว') throw new Error('เอกสารนี้อนุมัติไปแล้ว');
        const reason = `ส่งกลับแก้ไขผ่าน Telegram (${tgLabel})`;
        db.prepare(
          `UPDATE outgoing_documents
           SET approval_status = 'ส่งกลับแก้ไข', rejection_reason = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(reason, doc.id);
        logActivity(actor, 'REJECT', 'outgoing', doc.id, `ส่งกลับแก้ไข ${doc.doc_number} ผ่าน Telegram (${tgLabel})`);
        return { toast: `❌ ส่งกลับแก้ไข ${doc.doc_number} แล้ว` };
      }
    }
  });

  // Public verification of a signed document (no login)
  app.get('/api/public/verify', (req, res) => {
    const now = Date.now();
    const hits = (verifyHits.get(req.ip) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (hits.length >= 30) return res.status(429).json({ error: 'ตรวจสอบบ่อยเกินไป กรุณาลองใหม่ภายหลัง' });
    hits.push(now);
    verifyHits.set(req.ip, hits);

    const no = String(req.query.no || '').trim();
    const code = String(req.query.code || '').replace(/[^a-fA-F0-9]/g, '').toLowerCase();
    if (!no || code.length < 12) {
      return res.status(400).json({ error: 'กรุณาระบุเลขที่หนังสือและรหัสตรวจสอบ 12 หลัก' });
    }
    const doc = db
      .prepare(
        `SELECT o.*, e.full_name AS approver_name, e.position AS approver_position
         FROM outgoing_documents o LEFT JOIN employees e ON o.approver_employee_id = e.id
         WHERE o.doc_number = ?`
      )
      .get(no);

    const org = getSetting('company_name', '');
    if (!doc || doc.approval_status !== 'อนุมัติแล้ว' || !doc.approval_hash) {
      return res.json({ valid: false, reason: 'ไม่พบหนังสือที่ลงนามดิจิทัลตามเลขที่นี้', organization: org });
    }
    if (!doc.approval_hash.startsWith(code)) {
      return res.json({ valid: false, reason: 'รหัสตรวจสอบไม่ตรงกับเอกสารในระบบ', organization: org });
    }
    if (computeDocHash(doc) !== doc.approval_hash) {
      return res.json({ valid: false, reason: 'เนื้อหาเอกสารในระบบถูกเปลี่ยนแปลงหลังลงนาม', organization: org });
    }
    res.json({
      valid: true,
      organization: org,
      doc_number: doc.doc_number,
      doc_date: doc.doc_date,
      subject: doc.subject,
      recipient: doc.recipient,
      approver_name: doc.approver_name,
      approver_position: doc.approver_position,
      approved_at: doc.approved_at,
      voided: !!doc.voided_at,
      void_reason: doc.voided_at ? doc.void_reason : ''
    });
  });
}

module.exports = { registerOutgoingSecurityRoutes, computeDocHash, formatVerifyCode };
