const { adjustWarehouse } = require('../stock');
const { assertUnmatched, conflict } = require('../receivables');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ExcelJS = require('exceljs');
const {
  db,
  logActivity,
  withImmediateTx,
  generateNextPurchaseNumber,
  generateNextDocSequence,
  generateNextWhtCertNo,
  generateNextProductCode,
  resolveValidPartnerId
} = require('../../../server/db');
const {
  assertPeriodOpen,
  autoPostPurchaseDocument,
  autoPostPurchasePayment,
  autoPostPaymentVoucher,
  voidSourceJournals
} = require('../../../server/accountingEngine');
const { notifyApprovalPendingAsync } = require('../../../server/telegramApprovalBot');
const { extractPurchaseBillWithAi } = require('../../../server/aiClient');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { toThaiDate, toThaiMonthYear } = require('../../../server/thaiDate');

const ROOT_DIR = path.resolve(__dirname, '../../..');
const EXP_UPLOAD_DIR = path.join(ROOT_DIR, 'uploads', 'expenses');
if (!fs.existsSync(EXP_UPLOAD_DIR)) {
  fs.mkdirSync(EXP_UPLOAD_DIR, { recursive: true });
}

const uploadBill = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, EXP_UPLOAD_DIR),
    filename: (req, file, cb) => {
      const originalUtf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const ext = path.extname(originalUtf8);
      const base = path.basename(originalUtf8, ext).replace(/[<>:"/\\|?*]/g, '_').slice(0, 70);
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e4)}_${base}${ext}`);
    }
  }),
  limits: { fileSize: 25 * 1024 * 1024 }
});

const VALID_DOC_TYPES = new Set(['PR', 'PO', 'WO', 'EXP', 'AP', 'EXP_CN']);
const VALID_VAT_MODES = new Set(['exclusive', 'inclusive', 'none']);

function derivePurchaseApprovalStatus(docType, status, explicit) {
  if (explicit && ['draft', 'pending_approval', 'approved', 'rejected'].includes(explicit)) {
    return explicit;
  }
  if (!['PR', 'PO', 'WO'].includes(docType)) return 'approved';
  if (status === 'อนุมัติสั่งซื้อ' || status === 'อนุมัติแล้ว' || status === 'รับบางส่วน' || status === 'รับครบแล้ว' || status === 'รับของ/ตั้งหนี้แล้ว' || status === 'ดำเนินการแล้ว') {
    return 'approved';
  }
  if (status === 'รออนุมัติ') return 'pending_approval';
  if (status === 'ส่งกลับแก้ไข') return 'rejected';
  return 'draft';
}

function isPurchaseOrderApproved(doc) {
  if (!doc || !['PO', 'WO'].includes(doc.doc_type)) return true;
  if (['ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข', 'ยกเลิก'].includes(doc.status)) return false;
  if (doc.approval_status && ['draft', 'pending_approval', 'rejected'].includes(doc.approval_status)) return false;
  return true;
}

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function computePurchaseTotals(header = {}, rawItems = []) {
  const vatMode = VALID_VAT_MODES.has(header.vat_mode) ? header.vat_mode : 'exclusive';
  const vatRate = vatMode === 'none' ? 0 : Math.max(0, Number(header.vat_rate ?? 7) || 0);

  const items = (Array.isArray(rawItems) ? rawItems : []).map((it, idx) => {
    const qty = Math.max(0, Number(it.qty ?? 1) || 0);
    const unitPrice = Math.max(0, Number(it.unit_price ?? 0) || 0);
    const gross = round2(qty * unitPrice);
    const disc = round2(Math.min(gross, Math.max(0, Number(it.discount_amount ?? 0) || 0)));
    const lineTotal = round2(Math.max(0, gross - disc));
    return {
      line_no: idx + 1,
      product_id: it.product_id ? parseInt(it.product_id, 10) || null : null,
      sku: String(it.sku || '').trim(),
      item_name: String(it.item_name || '').trim(),
      description: String(it.description || '').trim(),
      qty,
      unit: String(it.unit || 'หน่วย').trim() || 'หน่วย',
      unit_price: round2(unitPrice),
      discount_amount: disc,
      line_total: lineTotal,
      is_vat_exempt: it.is_vat_exempt ? 1 : 0,
      item_type: ['product', 'service'].includes(it.item_type) ? it.item_type : 'product',
      auto_create_product: it.auto_create_product !== false
    };
  });

  const subtotal = round2(items.reduce((s, it) => s + it.line_total, 0));
  const discountAmount = round2(clamp(Number(header.discount_amount) || 0, 0, subtotal));
  const afterDiscount = round2(Math.max(0, subtotal - discountAmount));
  const taxableRaw = round2(items.reduce((s, it) => s + (it.is_vat_exempt ? 0 : it.line_total), 0));
  const taxableAfterDiscount = subtotal > 0 ? round2(afterDiscount * (taxableRaw / subtotal)) : 0;

  let vatAmount = 0;
  let priceBeforeVat = afterDiscount;
  let grandTotal = afterDiscount;

  if (vatMode === 'exclusive' && vatRate > 0) {
    vatAmount = round2((taxableAfterDiscount * vatRate) / 100);
    priceBeforeVat = afterDiscount;
    grandTotal = round2(afterDiscount + vatAmount);
  } else if (vatMode === 'inclusive' && vatRate > 0) {
    vatAmount = round2((taxableAfterDiscount * vatRate) / (100 + vatRate));
    priceBeforeVat = round2(afterDiscount - vatAmount);
    grandTotal = afterDiscount;
  }

  const whtRate = clamp(Number(header.wht_rate) || 0, 0, 35);
  const whtAmount = round2((priceBeforeVat * whtRate) / 100);
  const retentionRate = clamp(Number(header.retention_rate) || 0, 0, 50);
  const retentionAmount =
    header.retention_amount !== undefined && header.retention_amount !== '' && Number(header.retention_amount) > 0
      ? round2(Number(header.retention_amount))
      : retentionRate > 0
      ? round2((grandTotal * retentionRate) / 100)
      : 0;
  const netPayable = round2(Math.max(0, grandTotal - whtAmount - retentionAmount));

  return {
    items,
    vat_mode: vatMode,
    vat_rate: vatRate,
    subtotal,
    discount_amount: discountAmount,
    price_before_vat: priceBeforeVat,
    vat_amount: vatAmount,
    grand_total: grandTotal,
    wht_rate: whtRate,
    wht_amount: whtAmount,
    retention_rate: retentionRate,
    retention_amount: retentionAmount,
    net_payable: netPayable
  };
}

function buildPurchaseDetail(id) {
  const row = db
    .prepare(
      `SELECT d.*, COALESCE(sp.partner_code, p.partner_code) AS partner_code, c.contract_no, c.title AS contract_title,
              pr.project_code, pr.project_name,
              src.doc_number AS source_po_number, u.full_name AS created_by_name
       FROM purchase_documents d
       LEFT JOIN sale_partners sp ON d.sale_partner_id = sp.id
       LEFT JOIN partners p ON d.partner_id = p.id
       LEFT JOIN contracts c ON d.contract_id = c.id
       LEFT JOIN projects pr ON d.project_id = pr.id
       LEFT JOIN purchase_documents src ON d.source_po_id = src.id
       LEFT JOIN users u ON d.created_by = u.id
       WHERE d.id = ?`
    )
    .get(id);
  if (!row) return null;
  const items = db
    .prepare(`SELECT * FROM purchase_document_items WHERE doc_id = ? ORDER BY line_no ASC, id ASC`)
    .all(id);
  return { ...row, items };
}

function parseJsonBodyField(raw, fallback) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function registerPurchaseTaxRoutes(app) {
  const requireRead = [authenticate, requirePermission('page_sale')];
  const requireWrite = [authenticate, requirePermission('can_write_sale')];
  const requireDelete = [authenticate, requirePermission('can_delete')];
  const requireExport = [authenticateDownload('report'), requirePermission('can_export')];

  app.get('/api/purchase/next-number', ...requireRead, (req, res) => {
    const docType = VALID_DOC_TYPES.has(String(req.query.doc_type || '').toUpperCase())
      ? String(req.query.doc_type).toUpperCase()
      : 'PO';
    res.json({ doc_number: generateNextDocSequence(docType, req.query.doc_date || todayYmd()) });
  });

  app.get('/api/purchase/boq-items', ...requireRead, (req, res) => {
    const projectId = parseInt(req.query.project_id, 10);
    if (!projectId) return res.status(400).json({ error: 'กรุณาระบุ project_id' });
    const project = db.prepare(`SELECT id, project_code, project_name, registry_contract_id FROM projects WHERE id = ?`).get(projectId);
    if (!project) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });

    const lines = db
      .prepare(
        `SELECT pbl.*, pbv.version_no, pbv.version_type, pcc.cost_code AS cost_code, pcc.name AS cost_code_name
         FROM project_budget_lines pbl
         JOIN project_budget_versions pbv ON pbl.budget_version_id = pbv.id
         LEFT JOIN project_cost_codes pcc ON pbl.cost_code_id = pcc.id
         WHERE pbv.project_id = ? AND pbv.status = 'approved'
         ORDER BY pbv.version_no ASC, pbl.line_no ASC`
      )
      .all(projectId)
      .map((l) => ({
        id: l.id,
        item_name: l.item_name,
        description: l.description || '',
        qty: Number(l.quantity) || 1,
        unit: l.unit || 'หน่วย',
        unit_price: round2((Number(l.unit_rate_satang) || 0) / 100),
        budget_amount: round2((Number(l.budget_amount_satang) || 0) / 100),
        version_no: l.version_no,
        version_type: l.version_type,
        cost_code: l.cost_code || '',
        cost_code_name: l.cost_code_name || ''
      }));

    res.json({ ok: true, project, data: lines });
  });

  // Local AI (MSI DGX) Bill / Tax Invoice OCR
  app.post('/api/purchase/ai-ocr', ...requireWrite, uploadBill.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'กรุณาอัปโหลดไฟล์บิลหรือใบกำกับภาษี (PDF/JPG/PNG)' });
      const origName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      const extracted = await extractPurchaseBillWithAi(req.file.path, origName);
      if (Array.isArray(extracted.items) && extracted.items.length > 0) {
        const centralProducts = db
          .prepare(
            `SELECT id, product_code, sku, name, item_type, unit, cost_price, vat_mode
             FROM products WHERE is_active = 1`
          )
          .all();
        const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
        extracted.items = extracted.items.map((it) => {
          const itSku = norm(it.sku);
          const itName = norm(it.item_name);
          let match = null;
          if (itSku) {
            match = centralProducts.find(
              (p) => norm(p.sku) === itSku || norm(p.product_code) === itSku
            );
          }
          if (!match && itName) {
            match = centralProducts.find((p) => norm(p.name) === itName);
          }
          if (!match && itName.length >= 4) {
            const partial = centralProducts.filter(
              (p) => norm(p.name).includes(itName) || (norm(p.name).length >= 4 && itName.includes(norm(p.name)))
            );
            if (partial.length === 1) match = partial[0];
          }
          return {
            ...it,
            matched_product_id: match ? match.id : null,
            matched_sku: match ? (match.sku || match.product_code || '') : '',
            matched_item_type: match ? match.item_type : 'product',
            is_new_product: !match
          };
        });
      }
      const threeWayWarnings = [];
      const sourcePoId = req.body?.source_po_id ? parseInt(req.body.source_po_id, 10) : null;
      if (sourcePoId) {
        const po = db.prepare(`SELECT doc_number, grand_total FROM purchase_documents WHERE id = ?`).get(sourcePoId);
        if (po && Number(extracted.grand_total) > Number(po.grand_total) + 0.01) {
          threeWayWarnings.push(
            `ยอดบิล (${extracted.grand_total}) สูงกว่าใบสั่งซื้อ ${po.doc_number} (${po.grand_total})`
          );
        }
      }
      if (Number(extracted.vat_amount) > 0 && (!extracted.vendor_tax_id || extracted.vendor_tax_id.length !== 13)) {
        threeWayWarnings.push('บิลมี VAT แต่เลขผู้เสียภาษีไม่ครบ 13 หลัก (ควรตรวจสอบก่อนยื่น ภ.พ.30)');
      }
      res.json({
        ok: true,
        extracted,
        three_way_warnings: threeWayWarnings,
        attachment_path: `uploads/expenses/${req.file.filename}`,
        attachment_name: origName
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/purchase/documents', ...requireRead, (req, res) => {
    const { doc_type = '', status = '', q = '', contract_id = '', project_id = '', period = '', page, limit } = req.query;
    let scopeWhere = ` WHERE 1=1`;
    const scopeParams = [];
    if (String(doc_type).trim()) {
      const types = String(doc_type)
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter((t) => VALID_DOC_TYPES.has(t));
      if (types.length > 0) {
        scopeWhere += ` AND d.doc_type IN (${types.map(() => '?').join(',')})`;
        scopeParams.push(...types);
      }
    }

    let where = scopeWhere;
    const params = [...scopeParams];
    if (String(status).trim()) {
      where += ` AND d.status = ?`;
      params.push(String(status).trim());
    }
    if (contract_id) {
      where += ` AND d.contract_id = ?`;
      params.push(parseInt(contract_id, 10));
    }
    if (project_id) {
      where += ` AND d.project_id = ?`;
      params.push(parseInt(project_id, 10));
    }
    if (String(period).trim()) {
      where += ` AND (d.tax_period = ? OR substr(d.doc_date, 1, 7) = ?)`;
      params.push(String(period).trim(), String(period).trim());
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (d.doc_number LIKE ? OR d.vendor_name LIKE ? OR d.vendor_tax_id LIKE ? OR d.tax_invoice_no LIKE ? OR d.subject LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like, like, like, like);
    }

    const summary = db
      .prepare(
        `SELECT COUNT(*) AS total_count,
                COALESCE(SUM(CASE WHEN d.status != 'ยกเลิก' THEN d.grand_total ELSE 0 END), 0) AS sum_grand_total,
                COALESCE(SUM(CASE WHEN d.status != 'ยกเลิก' THEN d.vat_amount ELSE 0 END), 0) AS sum_vat,
                COALESCE(SUM(CASE WHEN d.status != 'ยกเลิก' THEN d.wht_amount ELSE 0 END), 0) AS sum_wht,
                COALESCE(SUM(CASE WHEN d.status != 'ยกเลิก' THEN d.balance_due ELSE 0 END), 0) AS sum_balance_due
         FROM purchase_documents d
         ${scopeWhere}`
      )
      .get(...scopeParams);

    const baseSql = `
      SELECT d.*, COALESCE(sp.partner_code, p.partner_code) AS partner_code, c.contract_no, pr.project_code, pr.project_name, src.doc_number AS source_po_number,
             (SELECT COALESCE(SUM(pi.qty), 0) FROM purchase_document_items pi WHERE pi.doc_id = d.id) AS po_ordered_qty,
             (SELECT COALESCE(SUM(pi.received_qty), 0) FROM purchase_document_items pi WHERE pi.doc_id = d.id) AS po_received_qty
      FROM purchase_documents d
      LEFT JOIN sale_partners sp ON d.sale_partner_id = sp.id
      LEFT JOIN partners p ON d.partner_id = p.id
      LEFT JOIN contracts c ON d.contract_id = c.id
      LEFT JOIN projects pr ON d.project_id = pr.id
      LEFT JOIN purchase_documents src ON d.source_po_id = src.id
      ${where}
      ORDER BY d.doc_date DESC, d.id DESC
    `;

    if (page !== undefined) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const l = Math.min(200, Math.max(10, parseInt(limit, 10) || 50));
      const total = db
        .prepare(`SELECT COUNT(*) AS cnt FROM purchase_documents d LEFT JOIN contracts c ON d.contract_id = c.id ${where}`)
        .get(...params).cnt;
      const rows = db.prepare(`${baseSql} LIMIT ? OFFSET ?`).all(...params, l, (p - 1) * l);
      return res.json({
        data: rows,
        summary,
        pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) }
      });
    }

    const rows = db.prepare(baseSql).all(...params);
    res.json({ data: rows, summary });
  });

  app.get('/api/purchase/documents/:id', ...requireRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const detail = buildPurchaseDetail(id);
    if (!detail) return res.status(404).json({ error: 'ไม่พบเอกสารซื้อ / ค่าใช้จ่าย' });
    res.json({ data: detail });
  });

  app.post('/api/purchase/documents', ...requireWrite, uploadBill.single('file'), (req, res) => {
    try {
      const b = req.body || {};
      const docType = String(b.doc_type || 'EXP').toUpperCase();
      if (!VALID_DOC_TYPES.has(docType)) return res.status(400).json({ error: 'ประเภทเอกสารไม่ถูกต้อง' });
      const vendorName = String(b.vendor_name || (docType === 'PR' ? 'รอคัดเลือกผู้ขาย' : '')).trim();
      if (!vendorName) return res.status(400).json({ error: 'กรุณาระบุชื่อผู้ขาย / ซัพพลายเออร์' });

      const rawItems = parseJsonBodyField(b.items, []);
      const validItems = rawItems.filter((it) => String(it.item_name || '').trim());
      if (validItems.length === 0) {
        return res.status(400).json({ error: 'กรุณาระบุรายการซื้อ/ค่าใช้จ่าย อย่างน้อย 1 รายการ' });
      }

      const docDate = String(b.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);

      const taxInvDate = String(b.tax_invoice_date || '').trim() || (b.tax_invoice_no ? docDate : '');
      const taxPeriod = String(b.tax_period || '').trim() || (taxInvDate || docDate).slice(0, 7);
      const dueDate = String(b.due_date || '').trim() || docDate;
      const partnerId = resolveValidPartnerId(b.partner_id);
      const salePartnerId = b.sale_partner_id ? parseInt(b.sale_partner_id, 10) || null : null;
      const projectId = b.project_id ? parseInt(b.project_id, 10) || null : null;
      let contractId = b.contract_id ? parseInt(b.contract_id, 10) || null : null;
      if (!contractId && projectId) {
        const proj = db.prepare(`SELECT registry_contract_id FROM projects WHERE id = ?`).get(projectId);
        if (proj?.registry_contract_id) contractId = proj.registry_contract_id;
      }
      let sourcePoId = b.source_po_id ? parseInt(b.source_po_id, 10) || null : null;
      const sourceGrId = b.source_gr_id ? parseInt(b.source_gr_id, 10) || null : null;
      const grVarianceReason = String(b.gr_variance_reason || '').trim();
      const markPaid = b.mark_paid === true || b.mark_paid === 'true' || b.status === 'ชำระแล้ว';
      const defaultStatus = docType === 'PR' ? 'ร่าง' : docType === 'WO' ? 'ร่าง' : docType === 'PO' ? 'อนุมัติสั่งซื้อ' : markPaid ? 'ชำระแล้ว' : 'รอชำระ';
      const status = String(b.status || '').trim() || defaultStatus;
      const approvalStatus = derivePurchaseApprovalStatus(docType, status, b.approval_status);

      const totals = computePurchaseTotals({ ...b, doc_type: docType }, validItems);
      const isOrderType = ['PR', 'PO', 'WO'].includes(docType);
      const paidAmount = isOrderType ? 0 : status === 'ชำระแล้ว' ? totals.net_payable : 0;
      const balanceDue = isOrderType || status === 'ยกเลิก' ? 0 : round2(Math.max(0, totals.net_payable - paidAmount));
      const whtFormType =
        String(b.wht_form_type || '').trim() ||
        (totals.wht_amount > 0
          ? String(b.vendor_tax_id || '').replace(/\D/g, '').startsWith('0')
            ? 'PND53'
            : 'PND3'
          : '');
      const whtCertNo =
        String(b.wht_cert_no || '').trim() ||
        (totals.wht_amount > 0 && status === 'ชำระแล้ว' ? generateNextWhtCertNo(docDate) : '');

      const filePath = req.file
        ? `uploads/expenses/${req.file.filename}`
        : String(b.attachment_path || '').trim();
      const fileName = req.file
        ? Buffer.from(req.file.originalname, 'latin1').toString('utf8')
        : String(b.attachment_name || '').trim();

      const receiveStock = b.receive_stock === true || b.receive_stock === 'true';
      const autoCreateProducts = b.auto_create_products === true || b.auto_create_products === 'true' || b.auto_create_products === '1';
      const autoCreateBoqBundle = b.auto_create_boq_bundle === true || b.auto_create_boq_bundle === 'true' || b.auto_create_boq_bundle === '1';
      const boqBundleNameInput = String(b.boq_bundle_name || '').trim();
      const createdProducts = [];
      let createdBundle = null;

      const createdId = withImmediateTx(() => {
        const docNumber = String(b.doc_number || '').trim() || generateNextDocSequence(docType, docDate);
        const dup = db.prepare(`SELECT id FROM purchase_documents WHERE doc_number = ?`).get(docNumber);
        if (dup) {
          const err = new Error(`เลขที่เอกสาร ${docNumber} มีอยู่ในระบบแล้ว`);
          err.statusCode = 409;
          throw err;
        }

        if (['EXP','AP'].includes(docType) && sourcePoId && !sourceGrId) {
          const po = db.prepare("SELECT * FROM purchase_documents WHERE id=? AND doc_type IN ('PO','WO')").get(sourcePoId);
          if (!po || po.status === 'ยกเลิก' || !isPurchaseOrderApproved(po)) conflict('กรุณาตรวจใบสั่งซื้อที่อนุมัติแล้ว');
          if (db.prepare("SELECT 1 FROM goods_receipts WHERE purchase_doc_id=? AND status!='ยกเลิก'").get(sourcePoId)) conflict('กรุณาตั้งหนี้ผ่านใบรับสินค้า');
          if (db.prepare("SELECT 1 FROM purchase_documents WHERE source_po_id=? AND doc_type IN ('EXP','AP') AND status!='ยกเลิก'").get(sourcePoId)) conflict('ใบสั่งซื้อนี้ตั้งหนี้แล้ว');
        }
        if (docType === 'AP' && sourceGrId) conflict('กรุณาตั้งหนี้จาก GR ผ่าน EXP');
        if (docType === 'EXP' && sourceGrId) {
          const gr = db.prepare(`SELECT * FROM goods_receipts WHERE id = ?`).get(sourceGrId);
          if (!gr) {
            const err = new Error('ไม่พบใบรับสินค้า (GR) ที่อ้างอิง');
            err.statusCode = 404;
            throw err;
          }
          if (gr.status === 'ยกเลิก') {
            const err = new Error(`ใบรับสินค้า ${gr.gr_number} ถูกยกเลิกแล้ว`);
            err.statusCode = 409;
            throw err;
          }
          if (receiveStock) conflict('ใบรับสินค้านี้ลงสต็อกแล้ว');
          if (sourcePoId && sourcePoId !== gr.purchase_doc_id) conflict('ใบรับสินค้าไม่ตรงกับใบสั่งซื้อ');
          sourcePoId = gr.purchase_doc_id;
          if (gr.billing_status === 'ตั้งหนี้ครบแล้ว') conflict('ใบรับสินค้านี้ตั้งหนี้ครบแล้ว');
          const remainingGr = round2(Math.max(0, round2(gr.total_cost || 0) - round2(gr.billed_amount || 0)));
          if (totals.price_before_vat > remainingGr + 0.01 && !grVarianceReason) {
            const err = new Error(`ยอดตั้งหนี้ (${totals.price_before_vat.toLocaleString()}) เกินยอดคงเหลือใน GR ${gr.gr_number} (${remainingGr.toLocaleString()}) กรุณาระบุเหตุผลส่วนต่าง`);
            err.statusCode = 409;
            throw err;
          }
        }
        const taxInvInput = String(b.tax_invoice_no || '').trim();
        if (docType === 'EXP' && taxInvInput && !b.confirm_duplicate_tax_inv) {
          const dupTax = db
            .prepare(
              `SELECT doc_number FROM purchase_documents
               WHERE doc_type = 'EXP' AND status != 'ยกเลิก'
                 AND TRIM(tax_invoice_no) = ?
                 AND (LOWER(TRIM(vendor_name)) = LOWER(TRIM(?)) OR (TRIM(?) != '' AND TRIM(vendor_tax_id) = ?))
               LIMIT 1`
            )
            .get(taxInvInput, vendorName, String(b.vendor_tax_id || '').trim(), String(b.vendor_tax_id || '').trim());
          if (dupTax) {
            const err = new Error(`เลขที่ใบกำกับภาษี ${taxInvInput} ของผู้ขาย "${vendorName}" มีอยู่แล้วในบิล ${dupTax.doc_number}`);
            err.statusCode = 409;
            err.duplicateTaxInvoice = true;
            throw err;
          }
        }

        const ins = db
          .prepare(
            `INSERT INTO purchase_documents (
              doc_type, doc_number, doc_date, due_date, tax_invoice_no, tax_invoice_date, tax_period, status, approval_status,
              partner_id, sale_partner_id, vendor_name, vendor_tax_id, vendor_branch, vendor_address,
              contract_id, project_id, source_po_id, source_gr_id, gr_variance_reason, expense_category, account_code, subject,
              vat_mode, vat_rate, subtotal, discount_amount, price_before_vat, vat_amount, grand_total,
              wht_form_type, wht_income_type, wht_rate, wht_amount, retention_rate, retention_amount, net_payable, paid_amount, balance_due,
              payment_date, payment_method, bank_name, payment_ref, wht_cert_no,
              attachment_path, attachment_name, ai_extracted_json, notes, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            docType,
            docNumber,
            docDate,
            dueDate,
            taxInvInput,
            taxInvDate,
            taxPeriod,
            status,
            approvalStatus,
            partnerId,
            salePartnerId,
            vendorName,
            String(b.vendor_tax_id || '').trim(),
            String(b.vendor_branch || 'สำนักงานใหญ่').trim() || 'สำนักงานใหญ่',
            String(b.vendor_address || '').trim(),
            contractId,
            projectId,
            sourcePoId,
            sourceGrId,
            grVarianceReason,
            String(b.expense_category || '').trim(),
            String(b.account_code || '51111').trim() || '51111',
            String(b.subject || '').trim(),
            totals.vat_mode,
            totals.vat_rate,
            totals.subtotal,
            totals.discount_amount,
            totals.price_before_vat,
            totals.vat_amount,
            totals.grand_total,
            whtFormType,
            String(b.wht_income_type || 'ค่าบริการ / จ้างทำของ').trim(),
            totals.wht_rate,
            totals.wht_amount,
            totals.retention_rate,
            totals.retention_amount,
            totals.net_payable,
            paidAmount,
            balanceDue,
            status === 'ชำระแล้ว' ? String(b.payment_date || docDate).trim() : '',
            String(b.payment_method || (status === 'ชำระแล้ว' ? 'โอนเงินธนาคาร' : '')).trim(),
            String(b.bank_name || '').trim(),
            String(b.payment_ref || '').trim(),
            whtCertNo,
            filePath,
            fileName,
            String(b.ai_extracted_json || '').trim(),
            String(b.notes || '').trim(),
            req.user.id
          );

        const newId = Number(ins.lastInsertRowid);
        const accountCodeForNew = String(b.account_code || '51111').trim() || '51111';
        if (autoCreateProducts) {
          for (const it of totals.items) {
            if (it.product_id || !it.item_name || it.auto_create_product === false) continue;
            const cleanSku = String(it.sku || '').trim().toUpperCase();
            let existingProd = null;
            if (cleanSku) {
              existingProd = db
                .prepare(`SELECT id, product_code, sku FROM products WHERE UPPER(sku) = UPPER(?) OR UPPER(product_code) = UPPER(?) LIMIT 1`)
                .get(cleanSku, cleanSku);
            }
            if (!existingProd) {
              existingProd = db
                .prepare(`SELECT id, product_code, sku FROM products WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1`)
                .get(it.item_name);
            }
            if (existingProd) {
              it.product_id = existingProd.id;
              if (!it.sku) it.sku = existingProd.sku || existingProd.product_code || '';
              continue;
            }
            const itemType = ['product', 'service'].includes(it.item_type) ? it.item_type : 'product';
            const productCode = generateNextProductCode(itemType);
            const vatModeProd = it.is_vat_exempt || totals.vat_mode === 'none' ? 'exempt' : 'vat7';
            const unitCost = round2(Math.max(0, Number(it.unit_price) || 0));
            const prodRes = db
              .prepare(
                `INSERT INTO products (
                  product_code, sku, item_type, name, description, unit,
                  cost_price, last_cost_price, vat_mode, track_stock,
                  expense_account_code, is_active, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
              )
              .run(
                productCode,
                cleanSku,
                itemType,
                it.item_name,
                it.description || '',
                it.unit || 'หน่วย',
                unitCost,
                unitCost,
                vatModeProd,
                itemType === 'product' ? 1 : 0,
                accountCodeForNew,
                req.user.id
              );
            const newProdId = Number(prodRes.lastInsertRowid);
            it.product_id = newProdId;
            if (!it.sku) it.sku = cleanSku || productCode;
            createdProducts.push({ id: newProdId, product_code: productCode, sku: it.sku, name: it.item_name, item_type: itemType });
          }
        }

        if (autoCreateBoqBundle) {
          const bundleItems = totals.items.filter((it) => it.product_id && it.qty > 0);
          if (bundleItems.length > 0) {
            const bundleName = boqBundleNameInput || String(b.subject || '').trim() || `ชุด BOQ จาก ${docNumber}`;
            const existingBundle = db
              .prepare(`SELECT id, product_code, name FROM products WHERE item_type = 'bundle' AND LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1`)
              .get(bundleName);
            if (existingBundle) {
              createdBundle = existingBundle;
            } else {
              const bundleCode = generateNextProductCode('bundle');
              const bundleCost = round2(bundleItems.reduce((s, it) => s + round2((Number(it.qty) || 0) * (Number(it.unit_price) || 0)), 0));
              const bundleVat = totals.vat_mode === 'none' ? 'exempt' : 'vat7';
              const bRes = db
                .prepare(
                  `INSERT INTO products (
                    product_code, sku, item_type, name, description, unit,
                    cost_price, last_cost_price, vat_mode, track_stock,
                    expense_account_code, is_active, created_by
                  ) VALUES (?, '', 'bundle', ?, ?, 'ชุด', ?, ?, ?, 0, ?, 1, ?)`
                )
                .run(
                  bundleCode,
                  bundleName,
                  `สร้างอัตโนมัติจากเอกสาร ${docNumber}`,
                  bundleCost,
                  bundleCost,
                  bundleVat,
                  accountCodeForNew,
                  req.user.id
                );
              const bundleId = Number(bRes.lastInsertRowid);
              const qtyByChild = new Map();
              for (const it of bundleItems) {
                qtyByChild.set(it.product_id, round2((qtyByChild.get(it.product_id) || 0) + (Number(it.qty) || 1)));
              }
              const insBundleItem = db.prepare(
                `INSERT INTO product_bundle_items (bundle_product_id, child_product_id, qty, notes) VALUES (?, ?, ?, ?)`
              );
              for (const [childId, qtySum] of qtyByChild.entries()) {
                insBundleItem.run(bundleId, childId, qtySum, `จาก ${docNumber}`);
              }
              createdBundle = { id: bundleId, product_code: bundleCode, name: bundleName, item_type: 'bundle', items_count: qtyByChild.size };
            }
          }
        }

        const insItem = db.prepare(
          `INSERT INTO purchase_document_items (
            doc_id, line_no, product_id, sku, item_name, description, qty, unit, unit_price, discount_amount, line_total, is_vat_exempt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of totals.items) {
          insItem.run(
            newId,
            it.line_no,
            it.product_id,
            it.sku,
            it.item_name,
            it.description,
            it.qty,
            it.unit,
            it.unit_price,
            it.discount_amount,
            it.line_total,
            it.is_vat_exempt
          );

          // Auto-update product last cost price (and receive stock if enabled) for EXP/AP
          if (it.product_id && ['EXP', 'AP'].includes(docType) && status !== 'ร่าง') {
            if (it.unit_price > 0) {
              db.prepare(`UPDATE products SET last_cost_price = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
                it.unit_price,
                it.product_id
              );
            }
            if (receiveStock && it.qty > 0) {
              const p = db.prepare(`SELECT stock_qty, track_stock FROM products WHERE id = ?`).get(it.product_id);
              if (p) {
                const wh = adjustWarehouse(db, it.product_id, b.warehouse_id, it.qty);
                const nextQty = round2((p.stock_qty || 0) + it.qty);
                db.prepare(`UPDATE products SET track_stock = 1, stock_qty = ? WHERE id = ?`).run(nextQty, it.product_id);
                db.prepare(
                  `INSERT INTO product_stock_movements (
                    product_id, movement_type, qty_change, balance_after, unit_cost,
                    ref_doc_type, ref_doc_no, contract_id, notes, created_by, warehouse_id
                  ) VALUES (?, 'IN', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
                ).run(
                  it.product_id,
                  it.qty,
                  nextQty,
                  it.unit_price,
                  docType,
                  docNumber,
                  contractId,
                  `รับเข้าจาก ${docNumber}`,
                  req.user.id, wh
                );
              }
            }
          }
        }

        if (sourceGrId && ['EXP', 'EXP_CN'].includes(docType)) {
          const gr = db.prepare(`SELECT id, total_cost FROM goods_receipts WHERE id = ?`).get(sourceGrId);
          if (gr) {
            const agg = db
              .prepare(
                `SELECT COALESCE(SUM(CASE WHEN doc_type = 'EXP_CN' THEN -price_before_vat ELSE price_before_vat END), 0) AS billed
                 FROM purchase_documents
                 WHERE source_gr_id = ? AND doc_type IN ('EXP', 'EXP_CN') AND status != 'ยกเลิก'`
              )
              .get(sourceGrId);
            const billed = round2(Math.max(0, agg?.billed || 0));
            const totalCost = round2(gr.total_cost || 0);
            const bStatus = billed <= 0 ? 'ยังไม่ตั้งหนี้' : billed >= totalCost - 0.01 ? 'ตั้งหนี้ครบแล้ว' : 'ตั้งหนี้บางส่วน';
            db.prepare(`UPDATE goods_receipts SET billed_amount = ?, billing_status = ? WHERE id = ?`).run(billed, bStatus, sourceGrId);
          }
        }

        autoPostPurchaseDocument(newId, req.user);
        return newId;
      });

      const created = buildPurchaseDetail(createdId);
      logActivity(req.user, 'CREATE', 'purchase_documents', createdId, `สร้าง ${created.doc_number}: ${created.vendor_name}`, req);
      if (['PR', 'PO', 'WO'].includes(created.doc_type) && created.status === 'รออนุมัติ') {
        notifyApprovalPendingAsync({
          kind: 'purchase',
          doc: created,
          requester: req.user,
          baseUrl: `${req.protocol}://${req.get('host')}`
        });
      }
      res.status(201).json({
        data: created,
        created_products: createdProducts,
        created_bundle: createdBundle
      });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.put('/api/purchase/documents/:id', ...requireWrite, uploadBill.single('file'), (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสารซื้อ / ค่าใช้จ่าย' });
      if (ex.status === 'ยกเลิก') return res.status(409).json({ error: 'เอกสารที่ยกเลิกแล้วไม่สามารถแก้ไขได้' });

      const b = req.body || {};
      const vendorName = String(b.vendor_name ?? ex.vendor_name ?? (ex.doc_type === 'PR' ? 'รอคัดเลือกผู้ขาย' : '')).trim();
      if (!vendorName) return res.status(400).json({ error: 'กรุณาระบุชื่อผู้ขาย / ซัพพลายเออร์' });

      const docDate = String(b.doc_date ?? ex.doc_date).trim();
      assertPeriodOpen(ex.doc_date);
      assertPeriodOpen(docDate);

      const exItems = db.prepare(`SELECT * FROM purchase_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(id);
      const rawItems = parseJsonBodyField(b.items, exItems).filter((it) => String(it.item_name || '').trim());
      if (rawItems.length === 0) return res.status(400).json({ error: 'กรุณาระบุรายการอย่างน้อย 1 รายการ' });

      const totals = computePurchaseTotals(
        {
          doc_type: ex.doc_type,
          vat_mode: b.vat_mode ?? ex.vat_mode,
          vat_rate: b.vat_rate ?? ex.vat_rate,
          discount_amount: b.discount_amount ?? ex.discount_amount,
          wht_rate: b.wht_rate ?? ex.wht_rate,
          retention_rate: b.retention_rate ?? ex.retention_rate,
          retention_amount: b.retention_amount
        },
        rawItems
      );

      const nextStatus = String(b.status ?? ex.status).trim() || ex.status;
      const nextApprovalStatus = derivePurchaseApprovalStatus(ex.doc_type, nextStatus, b.approval_status);
      const taxInvNo = String(b.tax_invoice_no ?? ex.tax_invoice_no).trim();
      const taxInvDate = String(b.tax_invoice_date ?? ex.tax_invoice_date).trim() || (taxInvNo ? docDate : '');
      const taxPeriod = String(b.tax_period ?? ex.tax_period).trim() || (taxInvDate || docDate).slice(0, 7);
      const partnerId =
        b.partner_id === '' || b.partner_id === null
          ? null
          : b.partner_id !== undefined
          ? resolveValidPartnerId(b.partner_id)
          : ex.partner_id;
      const salePartnerId =
        b.sale_partner_id === '' || b.sale_partner_id === null
          ? null
          : b.sale_partner_id !== undefined
          ? parseInt(b.sale_partner_id, 10) || null
          : ex.sale_partner_id;
      const projectId =
        b.project_id === '' || b.project_id === null
          ? null
          : b.project_id !== undefined
          ? parseInt(b.project_id, 10) || null
          : ex.project_id;
      const contractId =
        b.contract_id === '' || b.contract_id === null
          ? null
          : b.contract_id !== undefined
          ? parseInt(b.contract_id, 10) || null
          : ex.contract_id;
      const balanceDue = ['PR', 'PO', 'WO'].includes(ex.doc_type) ? 0 : round2(Math.max(0, totals.net_payable - round2(ex.paid_amount || 0)));
      const filePath = req.file ? `uploads/expenses/${req.file.filename}` : ex.attachment_path;
      const fileName = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : ex.attachment_name;

      withImmediateTx(() => {
        db.prepare(
          `UPDATE purchase_documents
           SET doc_date = ?, due_date = ?, tax_invoice_no = ?, tax_invoice_date = ?, tax_period = ?, status = ?, approval_status = ?,
               partner_id = ?, sale_partner_id = ?, vendor_name = ?, vendor_tax_id = ?, vendor_branch = ?, vendor_address = ?,
               contract_id = ?, project_id = ?, expense_category = ?, account_code = ?, subject = ?,
               vat_mode = ?, vat_rate = ?, subtotal = ?, discount_amount = ?, price_before_vat = ?,
               vat_amount = ?, grand_total = ?, wht_form_type = ?, wht_income_type = ?,
               wht_rate = ?, wht_amount = ?, retention_rate = ?, retention_amount = ?, net_payable = ?, balance_due = ?,
               attachment_path = ?, attachment_name = ?, notes = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          docDate,
          String(b.due_date ?? ex.due_date).trim() || docDate,
          taxInvNo,
          taxInvDate,
          taxPeriod,
          nextStatus,
          nextApprovalStatus,
          partnerId,
          salePartnerId,
          vendorName,
          String(b.vendor_tax_id ?? ex.vendor_tax_id).trim(),
          String(b.vendor_branch ?? ex.vendor_branch).trim() || 'สำนักงานใหญ่',
          String(b.vendor_address ?? ex.vendor_address).trim(),
          contractId,
          projectId,
          String(b.expense_category ?? ex.expense_category).trim(),
          String(b.account_code ?? ex.account_code).trim() || '51111',
          String(b.subject ?? ex.subject).trim(),
          totals.vat_mode,
          totals.vat_rate,
          totals.subtotal,
          totals.discount_amount,
          totals.price_before_vat,
          totals.vat_amount,
          totals.grand_total,
          String(b.wht_form_type ?? ex.wht_form_type).trim(),
          String(b.wht_income_type ?? ex.wht_income_type).trim(),
          totals.wht_rate,
          totals.wht_amount,
          totals.retention_rate,
          totals.retention_amount,
          totals.net_payable,
          balanceDue,
          filePath,
          fileName,
          String(b.notes ?? ex.notes).trim(),
          id
        );

        db.prepare(`DELETE FROM purchase_document_items WHERE doc_id = ?`).run(id);
        const insItem = db.prepare(
          `INSERT INTO purchase_document_items (
            doc_id, line_no, product_id, sku, item_name, description, qty, unit, unit_price, discount_amount, line_total, is_vat_exempt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of totals.items) {
          insItem.run(
            id,
            it.line_no,
            it.product_id,
            it.sku,
            it.item_name,
            it.description,
            it.qty,
            it.unit,
            it.unit_price,
            it.discount_amount,
            it.line_total,
            it.is_vat_exempt
          );
        }

        autoPostPurchaseDocument(id, req.user);
      });

      const updated = buildPurchaseDetail(id);
      logActivity(req.user, 'UPDATE', 'purchase_documents', id, `แก้ไข ${ex.doc_number}`, req);
      if (['PR', 'PO', 'WO'].includes(updated.doc_type) && ex.status !== 'รออนุมัติ' && updated.status === 'รออนุมัติ') {
        notifyApprovalPendingAsync({
          kind: 'purchase',
          doc: updated,
          requester: req.user,
          baseUrl: `${req.protocol}://${req.get('host')}`
        });
      }
      res.json({ data: updated });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // 1-Click Convert PR -> PO/WO & PO/WO -> EXP/AP
  app.post('/api/purchase/documents/:id/convert', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const b = req.body || {};
      const docDate = String(b.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);

      let srcDocNumber = '';
      const newId = withImmediateTx(() => {
        const src = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
        if (!src) {
          const err = new Error('ไม่พบเอกสารต้นทาง');
          err.statusCode = 404;
          throw err;
        }
        srcDocNumber = src.doc_number;
        if (!['PR', 'PO', 'WO', 'EXP', 'AP'].includes(src.doc_type)) {
          const err = new Error('แปลงเอกสารได้เฉพาะจากใบขอซื้อ (PR), ใบสั่งซื้อ (PO), ใบสั่งจ้างเหมาช่วง (WO) หรือบิลค่าใช้จ่าย (EXP/AP) เท่านั้น');
          err.statusCode = 400;
          throw err;
        }
        if (src.status === 'ยกเลิก') {
          const err = new Error('เอกสารที่ยกเลิกแล้วไม่สามารถแปลงได้');
          err.statusCode = 409;
          throw err;
        }

        const srcItems = db.prepare(`SELECT * FROM purchase_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(id);

        let targetType;
        if (src.doc_type === 'PR') {
          targetType = b.target_type === 'WO' ? 'WO' : 'PO';
          const existingOrder = db
            .prepare(`SELECT doc_number FROM purchase_documents WHERE source_po_id = ? AND doc_type IN ('PO', 'WO') AND status != 'ยกเลิก' LIMIT 1`)
            .get(id);
          if (existingOrder || src.status === 'ดำเนินการแล้ว') {
            const err = new Error(
              existingOrder
                ? `ใบขอซื้อนี้ถูกแปลงเป็น ${existingOrder.doc_number} ไปแล้ว`
                : 'ใบขอซื้อนี้ถูกแปลงเป็นเอกสารอื่นไปแล้ว'
            );
            err.statusCode = 409;
            throw err;
          }
        } else if (['PO', 'WO'].includes(src.doc_type)) {
          if (!isPurchaseOrderApproved(src)) {
            const err = new Error(`เอกสาร ${src.doc_number} ยังไม่ได้รับการอนุมัติ (${src.status}) กรุณาขออนุมัติและอนุมัติก่อนแปลงเป็นบิลค่าใช้จ่าย`);
            err.statusCode = 409;
            throw err;
          }
          targetType = b.target_type === 'AP' ? 'AP' : 'EXP';
          if (db.prepare("SELECT 1 FROM goods_receipts WHERE purchase_doc_id=? AND status!='ยกเลิก'").get(id)) {
            conflict('ใบสั่งซื้อนี้รับสินค้าแล้ว กรุณาตั้งหนี้จากใบรับสินค้า');
          }
          const existingExp = db
            .prepare(`SELECT doc_number FROM purchase_documents WHERE source_po_id = ? AND doc_type IN ('EXP', 'AP') AND status != 'ยกเลิก' LIMIT 1`)
            .get(id);
          if (existingExp || src.status === 'รับของ/ตั้งหนี้แล้ว') {
            const err = new Error(
              existingExp
                ? `เอกสาร ${src.doc_number} ถูกแปลงเป็นบิลค่าใช้จ่าย (${existingExp.doc_number}) ไปแล้ว`
                : `เอกสาร ${src.doc_number} ถูกตั้งหนี้ไปแล้ว`
            );
            err.statusCode = 409;
            throw err;
          }
        } else {
          if (b.target_type !== 'EXP_CN') {
            const err = new Error('บิลค่าใช้จ่าย (EXP/AP) สามารถแปลงเป็นใบลดหนี้ซื้อ (EXP_CN) ได้เท่านั้น');
            err.statusCode = 400;
            throw err;
          }
          if (db.prepare("SELECT 1 FROM purchase_documents WHERE source_po_id=? AND doc_type='EXP_CN' AND status!='ยกเลิก'").get(id)) {
            conflict('บิลนี้มีใบลดหนี้แล้ว');
          }
          targetType = 'EXP_CN';
        }

        const isPrToOrder = src.doc_type === 'PR';
        const isCn = targetType === 'EXP_CN';
        const targetStatus = isPrToOrder ? 'ร่าง' : isCn ? 'ออกเอกสารแล้ว' : 'รอชำระ';
        const targetApprovalStatus = isPrToOrder ? 'draft' : 'approved';
        const partnerId = b.partner_id !== undefined ? resolveValidPartnerId(b.partner_id) : src.partner_id;
        const vendorName = String(b.vendor_name || src.vendor_name || 'รอคัดเลือกผู้ขาย').trim();
        const vendorTaxId = String(b.vendor_tax_id ?? src.vendor_tax_id ?? '').trim();
        const vendorBranch = String(b.vendor_branch ?? src.vendor_branch ?? 'สำนักงานใหญ่').trim() || 'สำนักงานใหญ่';
        const vendorAddress = String(b.vendor_address ?? src.vendor_address ?? '').trim();
        const taxInvNo = String(b.tax_invoice_no || '').trim();
        const taxInvDate = String(b.tax_invoice_date || '').trim() || (taxInvNo ? docDate : '');
        const taxPeriod = String(b.tax_period || '').trim() || (taxInvDate || docDate).slice(0, 7);

        const docNumber = generateNextDocSequence(targetType, docDate);
        const ins = db
          .prepare(
            `INSERT INTO purchase_documents (
              doc_type, doc_number, doc_date, due_date, tax_invoice_no, tax_invoice_date, tax_period, status, approval_status,
              partner_id, vendor_name, vendor_tax_id, vendor_branch, vendor_address,
              contract_id, project_id, source_po_id, expense_category, account_code, subject,
              vat_mode, vat_rate, subtotal, discount_amount, price_before_vat, vat_amount, grand_total,
              wht_form_type, wht_income_type, wht_rate, wht_amount, retention_rate, retention_amount, net_payable, paid_amount, balance_due,
              notes, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
          )
          .run(
            targetType,
            docNumber,
            docDate,
            String(b.due_date || docDate).trim(),
            taxInvNo,
            taxInvDate,
            taxPeriod,
            targetStatus,
            targetApprovalStatus,
            partnerId,
            vendorName,
            vendorTaxId,
            vendorBranch,
            vendorAddress,
            src.contract_id,
            src.project_id || null,
            src.id,
            src.expense_category,
            src.account_code || '51111',
            src.subject,
            src.vat_mode,
            src.vat_rate,
            src.subtotal,
            src.discount_amount,
            src.price_before_vat,
            src.vat_amount,
            src.grand_total,
            src.wht_form_type,
            src.wht_income_type,
            src.wht_rate,
            src.wht_amount,
            src.retention_rate || 0,
            src.retention_amount || 0,
            src.net_payable,
            isPrToOrder || isCn ? 0 : src.net_payable,
            src.notes,
            req.user.id
          );

        const createdId = Number(ins.lastInsertRowid);
        const salePartnerId = b.sale_partner_id === undefined ? src.sale_partner_id : Number(b.sale_partner_id) || null;
        if (salePartnerId) db.prepare('UPDATE purchase_documents SET sale_partner_id=? WHERE id=?').run(salePartnerId,createdId);
        const insItem = db.prepare(
          `INSERT INTO purchase_document_items (
            doc_id, line_no, product_id, sku, item_name, description, qty, unit, unit_price, discount_amount, line_total, is_vat_exempt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of srcItems) {
          insItem.run(
            createdId,
            it.line_no,
            it.product_id,
            it.sku,
            it.item_name,
            it.description,
            it.qty,
            it.unit,
            it.unit_price,
            it.discount_amount,
            it.line_total,
            it.is_vat_exempt
          );
        }

        if (!isCn) {
          const nextSrcStatus = isPrToOrder ? 'ดำเนินการแล้ว' : 'รับของ/ตั้งหนี้แล้ว';
          db.prepare(`UPDATE purchase_documents SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
            nextSrcStatus,
            src.id
          );
        } else {
          const nextBal = round2(Math.max(0, Number(src.balance_due || 0) - Number(src.net_payable || 0)));
          const nextStatus = nextBal <= 0.009 ? 'ปิดยอดด้วยใบลดหนี้' : src.status;
          db.prepare(`UPDATE purchase_documents SET balance_due = ?, status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
            nextBal,
            nextStatus,
            src.id
          );
        }
        if (!isPrToOrder) {
          autoPostPurchaseDocument(createdId, req.user);
        }
        return createdId;
      });

      const created = buildPurchaseDetail(newId);
      logActivity(req.user, 'CONVERT', 'purchase_documents', newId, `แปลง ${srcDocNumber} → ${created.doc_number}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // Record payment on EXP/AP & auto-issue 50 Tawi cert no if WHT > 0
  app.post('/api/purchase/documents/:id/pay', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const b = req.body || {};
      const paymentDate = String(b.payment_date || todayYmd()).trim();
      assertPeriodOpen(paymentDate);

      const method = String(b.payment_method || 'โอนเงินธนาคาร').trim();
      const paymentDetails =
        b.payment_details && typeof b.payment_details === 'object'
          ? b.payment_details
          : {};

      if (method === 'โอนเข้าบัญชีเจ้าหนี้') {
        if (!String(b.bank_name || paymentDetails.source_bank || '').trim()) {
          return res.status(400).json({ error: 'กรุณาเลือกธนาคารผู้จ่ายสำหรับการโอนเงิน' });
        }
        if (!String(b.payment_ref || paymentDetails.transfer_ref || '').trim()) {
          return res.status(400).json({ error: 'กรุณากรอกเลขที่อ้างอิงหรือเลขสลิปการโอน' });
        }
      }
      if (method === 'บัตรเครดิต') {
        if (!String(paymentDetails.card_last4 || '').trim()) {
          return res.status(400).json({ error: 'กรุณากรอก 4 หลักท้ายบัตรเครดิต' });
        }
        if (!String(paymentDetails.card_auth_code || '').trim()) {
          return res.status(400).json({ error: 'กรุณากรอกเลขอนุมัติบัตรเครดิต' });
        }
      }
      if (method === 'เช็คสั่งจ่าย') {
        if (!String(paymentDetails.check_no || '').trim()) return res.status(400).json({ error: 'กรุณากรอกเลขที่เช็ค' });
        if (!String(paymentDetails.check_bank || '').trim()) return res.status(400).json({ error: 'กรุณากรอกธนาคารของเช็ค' });
        if (!String(paymentDetails.check_date || '').trim()) return res.status(400).json({ error: 'กรุณากรอกวันลงเช็ค' });
        if (!String(paymentDetails.check_payee || '').trim()) return res.status(400).json({ error: 'กรุณากรอกชื่อผู้รับเงินตามเช็ค' });
      }

      const paymentDetailsJson = JSON.stringify({
        ...paymentDetails,
        method
      });

      let paidDocNumber = '';
      let paidAmount = 0;

      withImmediateTx(() => {
        const doc = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
        if (!doc) {
          const err = new Error('ไม่พบเอกสารซื้อ / ค่าใช้จ่าย');
          err.statusCode = 404;
          throw err;
        }
        if (doc.status === 'ยกเลิก') {
          const err = new Error('เอกสารที่ยกเลิกแล้วไม่สามารถบันทึกจ่ายได้');
          err.statusCode = 409;
          throw err;
        }
        if (!['EXP', 'AP'].includes(doc.doc_type)) {
          const err = new Error('บันทึกจ่ายชำระได้เฉพาะบิลค่าใช้จ่าย (EXP / AP) เท่านั้น');
          err.statusCode = 400;
          throw err;
        }
        if (doc.status === 'ร่าง') {
          const err = new Error('ไม่สามารถจ่ายชำระบิลที่ยังอยู่ในสถานะร่างได้');
          err.statusCode = 409;
          throw err;
        }

        const amount = round2(Number(b.amount ?? doc.balance_due) || 0);
        if (amount <= 0) {
          const err = new Error('กรุณาระบุจำนวนเงินจ่ายมากกว่า 0');
          err.statusCode = 400;
          throw err;
        }
        if (amount > round2(doc.balance_due) + 0.01) {
          const err = new Error(`ยอดจ่าย (${amount}) เกินยอดคงเหลือ (${doc.balance_due})`);
          err.statusCode = 400;
          throw err;
        }

        const nextPaid = round2((doc.paid_amount || 0) + amount);
        const nextBal = round2(Math.max(0, round2(doc.net_payable) - nextPaid));
        const nextStatus = nextBal <= 0.009 ? 'ชำระแล้ว' : 'ชำระบางส่วน';
        const whtFormType =
          String(b.wht_form_type || doc.wht_form_type || '').trim() ||
          (doc.wht_amount > 0 ? (String(doc.vendor_tax_id || '').startsWith('0') ? 'PND53' : 'PND3') : '');
        const whtCertNo =
          doc.wht_cert_no ||
          (doc.wht_amount > 0 ? generateNextWhtCertNo(paymentDate) : '');

        paidDocNumber = doc.doc_number;
        paidAmount = amount;

        db.prepare(
          `UPDATE purchase_documents
           SET paid_amount = ?, balance_due = ?, status = ?,
               payment_date = ?, payment_method = ?, bank_name = ?, payment_ref = ?,
               wht_form_type = ?, wht_cert_no = ?, payment_details_json = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          nextPaid,
          nextBal,
          nextStatus,
          paymentDate,
          method,
          String(b.bank_name || doc.bank_name || '').trim(),
          String(b.payment_ref || doc.payment_ref || '').trim(),
          whtFormType,
          whtCertNo,
          paymentDetailsJson,
          id
        );
        autoPostPurchasePayment(id, amount, paymentDate, method, req.user);
      });

      const updated = buildPurchaseDetail(id);
      logActivity(req.user, 'PAY', 'purchase_documents', id, `จ่ายชำระ ${paidDocNumber} จำนวน ${paidAmount} บาท`, req);
      res.json({ data: updated });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/purchase/documents/:id/void', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสารซื้อ / ค่าใช้จ่าย' });
      if (ex.status === 'ยกเลิก') return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกแล้ว' });
      const reason = String(req.body?.reason_text || '').trim();
      if (!reason) return res.status(400).json({ error: 'กรุณาระบุเหตุผลการยกเลิก' });

      assertPeriodOpen(ex.doc_date);
      withImmediateTx(() => {
        const fresh = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
        if (!fresh || fresh.status === 'ยกเลิก') {
          const err = new Error('เอกสารนี้ถูกยกเลิกแล้ว');
          err.statusCode = 409;
          throw err;
        }
        if (db.prepare("SELECT 1 FROM purchase_documents WHERE source_po_id=? AND status!='ยกเลิก'").get(id)
          || db.prepare("SELECT 1 FROM goods_receipts WHERE purchase_doc_id=? AND status!='ยกเลิก'").get(id)) {
          conflict('กรุณายกเลิกเอกสารปลายทางก่อน');
        }
        if (fresh.doc_type === 'EXP_CN' && fresh.source_po_id) {
          const parent = db.prepare("SELECT * FROM purchase_documents WHERE id=? AND doc_type IN ('EXP','AP') AND status!='ยกเลิก'").get(fresh.source_po_id);
          if (parent) {
            const balance = round2(Math.max(0, parent.net_payable - parent.paid_amount));
            db.prepare('UPDATE purchase_documents SET balance_due=?,status=? WHERE id=?')
              .run(balance, !balance ? 'ชำระแล้ว' : parent.paid_amount ? 'ชำระบางส่วน' : 'รอชำระ', parent.id);
          }
        }
        if (['EXP', 'AP'].includes(fresh.doc_type)) {
          assertUnmatched(db, 'purchase_document', id);
          const activePv = db
            .prepare(
              `SELECT pv.pv_number FROM payment_voucher_allocations a
               JOIN payment_vouchers pv ON pv.id = a.pv_id
               WHERE a.purchase_doc_id = ? AND pv.status != 'ยกเลิก' LIMIT 1`
            )
            .get(id);
          if (activePv) {
            const err = new Error(`ไม่สามารถยกเลิกบิลได้ เพราะถูกผูกกับใบสำคัญจ่าย ${activePv.pv_number} แล้ว กรุณายกเลิก PV ก่อน`);
            err.statusCode = 409;
            throw err;
          }
          const stockInMoves = db
            .prepare(
              `SELECT product_id, qty_change, warehouse_id FROM product_stock_movements
               WHERE ref_doc_type IN ('EXP', 'AP') AND ref_doc_no = ? AND movement_type = 'IN'`
            )
            .all(fresh.doc_number);
          for (const mv of stockInMoves) {
            const p = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(mv.product_id);
            if (p) {
              const wh = adjustWarehouse(db, mv.product_id, mv.warehouse_id, -mv.qty_change);
              const nextQty = round2(p.stock_qty - mv.qty_change);
              db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(nextQty, mv.product_id);
              db.prepare(
                `INSERT INTO product_stock_movements (product_id, movement_type, qty_change, balance_after, unit_cost, ref_doc_type, ref_doc_no, notes, created_by, warehouse_id)
                 VALUES (?, 'OUT', ?, ?, 0, 'EXP_VOID', ?, ?, ?, ?)`
              ).run(mv.product_id, -round2(mv.qty_change || 0), nextQty, fresh.doc_number, `ยกเลิก ${fresh.doc_number}: ${reason}`, req.user.id, wh);
            }
          }
          if (fresh.source_po_id) {
            const parentPo = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(fresh.source_po_id);
            if (parentPo && parentPo.status === 'รับของ/ตั้งหนี้แล้ว') {
              const otherExp = db
                .prepare(`SELECT 1 FROM purchase_documents WHERE source_po_id = ? AND id != ? AND doc_type IN ('EXP', 'AP') AND status != 'ยกเลิก' LIMIT 1`)
                .get(parentPo.id, id);
              if (!otherExp) {
                db.prepare("UPDATE purchase_documents SET status=?, updated_at=datetime('now','localtime') WHERE id=?")
                  .run(fresh.source_gr_id ? 'รับครบแล้ว' : 'อนุมัติสั่งซื้อ', parentPo.id);
              }
            }
          }
        }
        db.prepare(
          `UPDATE purchase_documents
           SET status = 'ยกเลิก', reason_text = ?, balance_due = 0,
               voided_at = datetime('now', 'localtime'), voided_by = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(reason, req.user.id, id);
        if (fresh.source_gr_id && ['EXP', 'EXP_CN'].includes(fresh.doc_type)) {
          const gr = db.prepare(`SELECT id, total_cost FROM goods_receipts WHERE id = ?`).get(fresh.source_gr_id);
          if (gr) {
            const agg = db
              .prepare(
                `SELECT COALESCE(SUM(CASE WHEN doc_type = 'EXP_CN' THEN -price_before_vat ELSE price_before_vat END), 0) AS billed
                 FROM purchase_documents
                 WHERE source_gr_id = ? AND doc_type IN ('EXP', 'EXP_CN') AND status != 'ยกเลิก'`
              )
              .get(fresh.source_gr_id);
            const billed = round2(Math.max(0, agg?.billed || 0));
            const totalCost = round2(gr.total_cost || 0);
            const bStatus = billed <= 0 ? 'ยังไม่ตั้งหนี้' : billed >= totalCost - 0.01 ? 'ตั้งหนี้ครบแล้ว' : 'ตั้งหนี้บางส่วน';
            db.prepare(`UPDATE goods_receipts SET billed_amount = ?, billing_status = ? WHERE id = ?`).run(billed, bStatus, fresh.source_gr_id);
          }
        }
        voidSourceJournals('purchase_document', id);
        voidSourceJournals('purchase_payment', id);
      });

      logActivity(req.user, 'VOID', 'purchase_documents', id, `ยกเลิก ${ex.doc_number}: ${reason}`, req);
      res.json({ data: buildPurchaseDetail(id) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.delete('/api/purchase/documents/:id', ...requireDelete, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสาร' });
    if (ex.doc_type === 'PO' && ex.status !== 'ร่าง') {
      return res.status(409).json({ error: 'ลบถาวรได้เฉพาะใบสั่งซื้อสถานะร่าง กรุณาใช้คำสั่งยกเลิก (Void) สำหรับใบสั่งซื้อที่ดำเนินการแล้ว' });
    }
    if (ex.status !== 'ร่าง' && ex.doc_type !== 'PO') {
      return res.status(400).json({ error: 'เอกสารตั้งหนี้/ค่าใช้จ่ายที่บันทึกแล้วไม่สามารถลบทิ้งได้ กรุณาใช้คำสั่งยกเลิก (Void)' });
    }
    if (ex.doc_type === 'PO') {
      const hasRelatedRecords = db.prepare(
        `SELECT
           EXISTS(SELECT 1 FROM goods_receipts WHERE purchase_doc_id = ?) OR
           EXISTS(SELECT 1 FROM purchase_documents WHERE source_po_id = ?) OR
           EXISTS(
             SELECT 1 FROM journal_entries
             WHERE source_type IN ('purchase_document', 'purchase_payment') AND source_id = ?
           ) AS has_related_records`
      ).get(id, id, id).has_related_records;
      if (hasRelatedRecords) {
        return res.status(409).json({ error: 'ไม่สามารถลบใบสั่งซื้อที่มีรายการรับสินค้า เอกสารต่อเนื่อง หรือรายการบัญชีที่เกี่ยวข้องได้' });
      }
    }
    db.prepare(`DELETE FROM purchase_documents WHERE id = ?`).run(id);
    logActivity(req.user, 'DELETE', 'purchase_documents', id, `ลบเอกสาร ${ex.doc_number}`, req);
    res.json({ ok: true });
  });

  // =====================================
  // PAYMENT VOUCHERS (PV - Multi-Bill AP Settlement + 50 Tawi)
  // =====================================
  function buildPaymentVoucherDetail(pvId) {
    const pv = db
      .prepare(
        `SELECT pv.*, COALESCE(sp.partner_code, p.partner_code) AS partner_code, ba.bank_name, ba.account_no, u.full_name AS created_by_name
         FROM payment_vouchers pv
         LEFT JOIN sale_partners sp ON pv.sale_partner_id = sp.id
         LEFT JOIN partners p ON pv.partner_id = p.id
         LEFT JOIN bank_accounts ba ON pv.bank_account_id = ba.id
         LEFT JOIN users u ON pv.created_by = u.id
         WHERE pv.id = ?`
      )
      .get(pvId);
    if (!pv) return null;
    const allocations = db
      .prepare(
        `SELECT a.*, pd.doc_number, pd.doc_date, pd.tax_invoice_no, pd.grand_total, pd.balance_due, pd.status AS bill_status
         FROM payment_voucher_allocations a
         JOIN purchase_documents pd ON a.purchase_doc_id = pd.id
         WHERE a.pv_id = ?
         ORDER BY a.id ASC`
      )
      .all(pvId);
    return { ...pv, allocations };
  }

  app.get('/api/purchase/payment-vouchers', ...requireRead, (req, res) => {
    const { q = '', status = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (String(status).trim()) {
      where += ` AND pv.status = ?`;
      params.push(String(status).trim());
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (pv.pv_number LIKE ? OR pv.payee_name LIKE ? OR pv.wht_cert_no LIKE ? OR pv.payment_ref LIKE ?)`;
      params.push(like, like, like, like);
    }
    const rows = db
      .prepare(
        `SELECT pv.*, COALESCE(sp.partner_code, p.partner_code) AS partner_code, ba.bank_name, u.full_name AS created_by_name,
                (SELECT COUNT(*) FROM payment_voucher_allocations a WHERE a.pv_id = pv.id) AS bill_count
         FROM payment_vouchers pv
         LEFT JOIN sale_partners sp ON pv.sale_partner_id = sp.id
         LEFT JOIN partners p ON pv.partner_id = p.id
         LEFT JOIN bank_accounts ba ON pv.bank_account_id = ba.id
         LEFT JOIN users u ON pv.created_by = u.id
         ${where}
         ORDER BY pv.pv_date DESC, pv.id DESC`
      )
      .all(...params);
    res.json({ data: rows });
  });

  app.get('/api/purchase/payment-vouchers/:id', ...requireRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const detail = buildPaymentVoucherDetail(id);
    if (!detail) return res.status(404).json({ error: 'ไม่พบใบสำคัญจ่าย (PV)' });
    res.json({ data: detail });
  });

  app.post('/api/purchase/payment-vouchers', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const pvDate = String(b.pv_date || todayYmd()).trim();
      assertPeriodOpen(pvDate);

      const rawAllocs = Array.isArray(b.allocations) ? b.allocations : [];
      const validAllocs = rawAllocs
        .map((a) => ({
          purchase_doc_id: parseInt(a.purchase_doc_id, 10),
          allocated_amount: round2(Number(a.allocated_amount) || 0),
          wht_deducted: round2(Number(a.wht_deducted) || 0),
          retention_deducted: round2(Number(a.retention_deducted) || 0)
        }))
        .filter((a) => a.purchase_doc_id && a.allocated_amount > 0);

      if (validAllocs.length === 0) {
        return res.status(400).json({ error: 'กรุณาเลือกบิลเจ้าหนี้ (EXP/AP) อย่างน้อย 1 รายการที่ต้องการจ่ายชำระ' });
      }

      const payeeName = String(b.payee_name || '').trim();
      const paymentMethod = String(b.payment_method || 'โอนเงินธนาคาร').trim() || 'โอนเงินธนาคาร';
      const bankAccountId = b.bank_account_id ? parseInt(b.bank_account_id, 10) || null : null;
      const pettyCashFundId = b.petty_cash_fund_id ? parseInt(b.petty_cash_fund_id, 10) || null : null;
      const paymentDetails =
        b.payment_details && typeof b.payment_details === 'object'
          ? b.payment_details
          : {};

      if (paymentMethod === 'โอนเข้าบัญชีเจ้าหนี้') {
        if (!bankAccountId && !String(paymentDetails.source_bank || '').trim()) {
          return res.status(400).json({ error: 'กรุณาเลือกบัญชีธนาคารผู้จ่าย' });
        }
        if (!String(b.payment_ref || paymentDetails.transfer_ref || '').trim()) {
          return res.status(400).json({ error: 'กรุณากรอกเลขที่อ้างอิงหรือเลขสลิปการโอน' });
        }
      }
      if (paymentMethod === 'บัตรเครดิต') {
        if (!String(paymentDetails.card_last4 || '').trim()) return res.status(400).json({ error: 'กรุณากรอก 4 หลักท้ายบัตรเครดิต' });
        if (!String(paymentDetails.card_auth_code || '').trim()) return res.status(400).json({ error: 'กรุณากรอกเลขอนุมัติบัตรเครดิต' });
      }
      if (paymentMethod === 'เช็คสั่งจ่าย') {
        if (!String(paymentDetails.check_no || '').trim()) return res.status(400).json({ error: 'กรุณากรอกเลขที่เช็ค' });
        if (!String(paymentDetails.check_bank || '').trim()) return res.status(400).json({ error: 'กรุณากรอกธนาคารของเช็ค' });
        if (!String(paymentDetails.check_date || '').trim()) return res.status(400).json({ error: 'กรุณากรอกวันลงเช็ค' });
        if (!String(paymentDetails.check_payee || '').trim()) return res.status(400).json({ error: 'กรุณากรอกชื่อผู้รับเงินตามเช็ค' });
      }

      const createdPvId = withImmediateTx(() => {
        let resolvedPartnerId = resolveValidPartnerId(b.partner_id);
        let resolvedPayeeName = payeeName;
        let resolvedTaxId = String(b.payee_tax_id || '').trim();
        let grossSum = 0;
        let whtSum = 0;

        const seenBillIds = new Set();
        for (const a of validAllocs) {
          if (seenBillIds.has(a.purchase_doc_id)) {
            const err = new Error('ห้ามเลือกบิลค่าใช้จ่ายซ้ำในใบสำคัญจ่ายเดียวกัน');
            err.statusCode = 400;
            throw err;
          }
          seenBillIds.add(a.purchase_doc_id);
          const bill = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(a.purchase_doc_id);
          if (!bill || !['EXP', 'AP'].includes(bill.doc_type)) {
            const err = new Error(`ไม่พบบิลค่าใช้จ่าย ID #${a.purchase_doc_id}`);
            err.statusCode = 404;
            throw err;
          }
          if (bill.status === 'ยกเลิก') {
            const err = new Error(`บิล ${bill.doc_number} ถูกยกเลิกแล้ว`);
            err.statusCode = 409;
            throw err;
          }
          if (['ร่าง','รออนุมัติ','ส่งกลับแก้ไข','ปิดยอดด้วยใบลดหนี้'].includes(bill.status)) conflict('บิลยังไม่พร้อมชำระ');
          assertUnmatched(db, 'purchase_document', bill.id);
          const curBal = round2(bill.balance_due || 0);
          if (a.allocated_amount > curBal) {
            const err = new Error(`ยอดตัดชำระบิล ${bill.doc_number} (${a.allocated_amount}) เกินยอดค้าง (${curBal})`);
            err.statusCode = 400;
            throw err;
          }
          if (!resolvedPartnerId && bill.partner_id) resolvedPartnerId = bill.partner_id;
          if (!resolvedPayeeName) resolvedPayeeName = bill.vendor_name;
          if (!resolvedTaxId && bill.vendor_tax_id) resolvedTaxId = bill.vendor_tax_id;
          grossSum = round2(grossSum + a.allocated_amount);
          whtSum = round2(whtSum + a.wht_deducted);
        }

        const netPaid = round2(Math.max(0, grossSum - whtSum));
        if (pettyCashFundId) {
          const fund = db.prepare(`SELECT * FROM petty_cash_funds WHERE id = ?`).get(pettyCashFundId);
          if (!fund) {
            const err = new Error('ไม่พบวงเงินสดย่อยที่ระบุ');
            err.statusCode = 404;
            throw err;
          }
          if (round2(fund.current_balance || 0) < netPaid - 0.01) {
            const err = new Error(`ยอดเงินสดย่อยคงเหลือ (${fund.current_balance}) ไม่เพียงพอสำหรับจ่าย (${netPaid})`);
            err.statusCode = 409;
            throw err;
          }
          db.prepare(
            `UPDATE petty_cash_funds SET current_balance = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
          ).run(round2(Number(fund.current_balance || 0) - netPaid), pettyCashFundId);
        }
        const pvNumber = String(b.pv_number || '').trim() || generateNextDocSequence('PV', pvDate);
        const whtFormType =
          String(b.wht_form_type || '').trim() ||
          (whtSum > 0 ? (resolvedTaxId.replace(/\D/g, '').startsWith('0') ? 'PND53' : 'PND3') : '');
        const whtCertNo = String(b.wht_cert_no || '').trim() || (whtSum > 0 ? generateNextWhtCertNo(pvDate) : '');

        const pvIns = db
          .prepare(
            `INSERT INTO payment_vouchers (
              pv_number, pv_date, partner_id, payee_name, payee_tax_id, payment_method,
              bank_account_id, petty_cash_fund_id, payment_ref, gross_amount, wht_amount, net_paid,
              wht_cert_no, wht_form_type, status, notes, payment_details_json, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'จ่ายแล้ว', ?, ?, ?)`
          )
          .run(
            pvNumber,
            pvDate,
            resolvedPartnerId,
            resolvedPayeeName || 'ผู้รับเงิน',
            resolvedTaxId,
            paymentMethod,
            bankAccountId,
            pettyCashFundId,
            String(b.payment_ref || '').trim(),
            grossSum,
            whtSum,
            netPaid,
            whtCertNo,
            whtFormType,
            String(b.notes || '').trim(),
            JSON.stringify({ ...paymentDetails, method: paymentMethod }),
            req.user.id
          );
        const pvId = Number(pvIns.lastInsertRowid);

        const insAlloc = db.prepare(
          `INSERT INTO payment_voucher_allocations (pv_id, purchase_doc_id, allocated_amount, wht_deducted, retention_deducted)
           VALUES (?, ?, ?, ?, ?)`
        );
        for (const a of validAllocs) {
          insAlloc.run(pvId, a.purchase_doc_id, a.allocated_amount, a.wht_deducted, a.retention_deducted);
          const bill = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(a.purchase_doc_id);
          const nextPaid = round2((bill.paid_amount || 0) + a.allocated_amount);
          const nextBal = round2(Math.max(0, (bill.net_payable || 0) - nextPaid));
          const nextStatus = nextBal <= 0.01 ? 'ชำระแล้ว' : 'ชำระบางส่วน';
          db.prepare(
            `UPDATE purchase_documents
             SET paid_amount = ?, balance_due = ?, status = ?, payment_date = ?, payment_method = ?, payment_ref = ?,
                 wht_cert_no = COALESCE(NULLIF(wht_cert_no, ''), ?), updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(nextPaid, nextBal, nextStatus, pvDate, paymentMethod, String(b.payment_ref || pvNumber).trim(), whtCertNo, bill.id);
        }

        autoPostPaymentVoucher(pvId, req.user);
        return pvId;
      });

      const detail = buildPaymentVoucherDetail(createdPvId);
      logActivity(req.user, 'CREATE', 'payment_vouchers', createdPvId, `ออกใบสำคัญจ่าย ${detail.pv_number} (${validAllocs.length} บิล)`, req);
      res.status(201).json({ data: detail });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/purchase/payment-vouchers/:id/void', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const pv = db.prepare(`SELECT * FROM payment_vouchers WHERE id = ?`).get(id);
      if (!pv) return res.status(404).json({ error: 'ไม่พบใบสำคัญจ่าย (PV)' });
      if (pv.status === 'ยกเลิก') return res.status(409).json({ error: 'ใบสำคัญจ่ายนี้ถูกยกเลิกแล้ว' });
      const reason = String(req.body?.reason_text || '').trim() || 'ยกเลิกใบสำคัญจ่าย';

      assertPeriodOpen(pv.pv_date);
      withImmediateTx(() => {
        assertUnmatched(db, 'payment_voucher', id);
        const allocs = db.prepare(`SELECT * FROM payment_voucher_allocations WHERE pv_id = ?`).all(id);
        for (const a of allocs) {
          const bill = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(a.purchase_doc_id);
          if (bill && bill.status !== 'ยกเลิก') {
            const nextPaid = round2(Math.max(0, (bill.paid_amount || 0) - a.allocated_amount));
            const nextBal = round2(Math.max(0, (bill.net_payable || 0) - nextPaid));
            const nextStatus = nextPaid > 0 ? 'ชำระบางส่วน' : 'รอชำระ';
            db.prepare(
              `UPDATE purchase_documents SET paid_amount = ?, balance_due = ?, status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
            ).run(nextPaid, nextBal, nextStatus, bill.id);
          }
        }
        db.prepare(
          `UPDATE payment_vouchers SET status = 'ยกเลิก', void_reason = ?, voided_at = datetime('now', 'localtime'), voided_by = ? WHERE id = ?`
        ).run(reason, req.user.id, id);
        voidSourceJournals('payment_voucher', id);
      });

      logActivity(req.user, 'VOID', 'payment_vouchers', id, `ยกเลิกใบสำคัญจ่าย ${pv.pv_number}: ${reason}`, req);
      res.json({ data: buildPaymentVoucherDetail(id) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // =====================================
  // THAI TAX REPORTS: PP30, VAT BUY/SELL, PND3/53 & RD PREP
  // =====================================
  function queryVatPeriod(period) {
    const p = /^\d{4}-\d{2}$/.test(String(period || '').trim()) ? String(period).trim() : todayYmd().slice(0, 7);

    const salesRows = db
      .prepare(
        `SELECT id, doc_type, doc_number, doc_date, customer_name, customer_tax_id, customer_branch,
                price_before_vat, vat_amount, grand_total, vat_mode, status
         FROM sale_documents
         WHERE (doc_type IN ('TX', 'CN', 'DN') OR (doc_type = 'RC' AND is_cash_sale = 1))
           AND status NOT IN ('ร่าง', 'ยกเลิก')
           AND substr(doc_date, 1, 7) = ?
           AND vat_mode != 'none'
         ORDER BY doc_date ASC, id ASC`
      )
      .all(p)
      .map((r) => {
        const sign = r.doc_type === 'CN' ? -1 : 1;
        return {
          ...r,
          signed_base: round2(sign * r.price_before_vat),
          signed_vat: round2(sign * r.vat_amount),
          signed_total: round2(sign * r.grand_total)
        };
      });

    const purchaseRows = db
      .prepare(
        `SELECT id, doc_type, doc_number, doc_date, tax_invoice_no, tax_invoice_date, tax_period,
                vendor_name, vendor_tax_id, vendor_branch, price_before_vat, vat_amount, grand_total, vat_mode, status
         FROM purchase_documents
         WHERE doc_type IN ('EXP', 'AP', 'EXP_CN')
           AND status NOT IN ('ร่าง', 'ยกเลิก')
           AND (tax_period = ? OR (tax_period = '' AND substr(doc_date, 1, 7) = ?))
           AND vat_mode != 'none'
           AND vat_amount > 0
           AND TRIM(COALESCE(tax_invoice_no, '')) != ''
         ORDER BY COALESCE(NULLIF(tax_invoice_date, ''), doc_date) ASC, id ASC`
      )
      .all(p, p)
      .map((r) => {
        const sign = r.doc_type === 'EXP_CN' ? -1 : 1;
        return {
          ...r,
          signed_base: round2(Number(r.price_before_vat || 0) * sign),
          signed_vat: round2(Number(r.vat_amount || 0) * sign)
        };
      });

    const salesBase = round2(salesRows.reduce((s, r) => s + r.signed_base, 0));
    const outputVat = round2(salesRows.reduce((s, r) => s + r.signed_vat, 0));
    const purchaseBase = round2(purchaseRows.reduce((s, r) => s + r.signed_base, 0));
    const inputVat = round2(purchaseRows.reduce((s, r) => s + r.signed_vat, 0));
    const netVat = round2(outputVat - inputVat);

    return {
      period: p,
      sales_vat: salesRows,
      purchase_vat: purchaseRows,
      pp30: {
        sales_base: salesBase,
        output_vat: outputVat,
        purchase_base: purchaseBase,
        input_vat: inputVat,
        net_vat_payable: netVat > 0 ? netVat : 0,
        excess_vat_credit: netVat < 0 ? Math.abs(netVat) : 0,
        net_vat: netVat
      }
    };
  }

  function queryWhtPeriod(period, formFilter = '') {
    const p = /^\d{4}-\d{2}$/.test(String(period || '').trim()) ? String(period).trim() : todayYmd().slice(0, 7);
    let where = `WHERE d.status != 'ยกเลิก' AND d.wht_amount > 0 AND substr(COALESCE(NULLIF(d.payment_date, ''), d.doc_date), 1, 7) = ?`;
    const params = [p];
    if (formFilter && ['PND3', 'PND53'].includes(formFilter.toUpperCase())) {
      where += ` AND d.wht_form_type = ?`;
      params.push(formFilter.toUpperCase());
    }
    const rows = db
      .prepare(
        `SELECT d.id, d.doc_type, d.doc_number, d.doc_date, d.payment_date, d.wht_cert_no, d.wht_form_type,
                d.wht_income_type, d.wht_rate, d.price_before_vat, d.wht_amount, d.net_payable,
                d.vendor_name, d.vendor_tax_id, d.vendor_branch, d.vendor_address, c.contract_no
         FROM purchase_documents d
         LEFT JOIN contracts c ON d.contract_id = c.id
         ${where}
         ORDER BY COALESCE(NULLIF(d.payment_date, ''), d.doc_date) ASC, d.id ASC`
      )
      .all(...params)
      .map((r) => ({ ...r, sign: r.doc_type === 'EXP_CN' ? -1 : 1 }));

    const pnd3Rows = rows.filter((r) => r.wht_form_type === 'PND3');
    const pnd53Rows = rows.filter((r) => r.wht_form_type !== 'PND3');
    return {
      period: p,
      rows,
      summary: {
        total_count: rows.length,
        total_base: round2(rows.reduce((s, r) => s + round2(r.price_before_vat) * r.sign, 0)),
        total_wht: round2(rows.reduce((s, r) => s + round2(r.wht_amount) * r.sign, 0)),
        pnd3_count: pnd3Rows.length,
        pnd3_wht: round2(pnd3Rows.reduce((s, r) => s + round2(r.wht_amount), 0)),
        pnd53_count: pnd53Rows.length,
        pnd53_wht: round2(pnd53Rows.reduce((s, r) => s + round2(r.wht_amount), 0))
      }
    };
  }

  app.get('/api/tax/vat-report', ...requireRead, (req, res) => {
    res.json(queryVatPeriod(req.query.period));
  });

  app.get('/api/tax/wht-report', ...requireRead, (req, res) => {
    res.json(queryWhtPeriod(req.query.period, req.query.form || ''));
  });

  app.get('/api/tax/rd-prep', ...requireExport, (req, res) => {
    const form = String(req.query.form || 'PND53').toUpperCase() === 'PND3' ? 'PND3' : 'PND53';
    const data = queryWhtPeriod(req.query.period, form);
    const lines = data.rows.map((r, idx) => {
      const payDate = r.payment_date || r.doc_date;
      const m = payDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const thaiDate = m ? `${m[3]}/${m[2]}/${parseInt(m[1], 10) + 543}` : payDate;
      const taxId = String(r.vendor_tax_id || '').replace(/\D/g, '').padStart(13, '0');
      const branch = String(r.vendor_branch || '00000').replace(/\D/g, '').padStart(5, '0') || '00000';
      return [
        idx + 1,
        taxId,
        branch,
        r.vendor_name,
        r.vendor_address || '-',
        thaiDate,
        r.wht_income_type || 'ค่าบริการ',
        round2(r.wht_rate).toFixed(2),
        round2(r.price_before_vat).toFixed(2),
        round2(r.wht_amount).toFixed(2),
        1 // เงื่อนไข 1 = หัก ณ ที่จ่าย
      ].join('|');
    });

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="RDPrep-${form}-${data.period}.txt"`);
    res.send(`\uFEFF${lines.join('\r\n')}`);
  });

  app.get('/api/tax/vat-export', ...requireExport, async (req, res) => {
    const data = queryVatPeriod(req.query.period);
    const wht = queryWhtPeriod(req.query.period);
    const wb = new ExcelJS.Workbook();

    const ws1 = wb.addWorksheet('รายงานภาษีขาย');
    ws1.columns = [
      { header: 'วันที่', key: 'doc_date', width: 13 },
      { header: 'เลขที่เอกสาร', key: 'doc_number', width: 18 },
      { header: 'ลูกค้า / ผู้ซื้อ', key: 'customer_name', width: 32 },
      { header: 'เลขผู้เสียภาษี', key: 'customer_tax_id', width: 16 },
      { header: 'มูลค่าสินค้า/บริการ', key: 'signed_base', width: 16 },
      { header: 'ภาษีขาย 7%', key: 'signed_vat', width: 14 },
      { header: 'รวมทั้งสิ้น', key: 'signed_total', width: 16 }
    ];
    for (const r of data.sales_vat) {
      ws1.addRow({ ...r, doc_date: toThaiDate(r.doc_date) });
    }

    const ws2 = wb.addWorksheet('รายงานภาษีซื้อ');
    ws2.columns = [
      { header: 'วันที่ใบกำกับ', key: 'tax_invoice_date', width: 13 },
      { header: 'เลขที่ใบกำกับภาษี', key: 'tax_invoice_no', width: 18 },
      { header: 'เลขที่อ้างอิงในระบบ', key: 'doc_number', width: 18 },
      { header: 'ผู้ขาย / ซัพพลายเออร์', key: 'vendor_name', width: 32 },
      { header: 'เลขผู้เสียภาษี', key: 'vendor_tax_id', width: 16 },
      { header: 'มูลค่าก่อน VAT', key: 'price_before_vat', width: 16 },
      { header: 'ภาษีซื้อ 7%', key: 'vat_amount', width: 14 }
    ];
    for (const r of data.purchase_vat) {
      ws2.addRow({ ...r, tax_invoice_date: toThaiDate(r.tax_invoice_date || r.doc_date) });
    }

    const ws3 = wb.addWorksheet('สรุป ภ.พ.30 & หัก ณ ที่จ่าย');
    ws3.addRow(['งวดภาษี', toThaiMonthYear(data.period)]);
    ws3.addRow(['ยอดขายรวม (ฐานภาษี)', data.pp30.sales_base]);
    ws3.addRow(['ภาษีขาย (Output VAT)', data.pp30.output_vat]);
    ws3.addRow(['ยอดซื้อที่มีสิทธิ์ขอคืน (ฐานภาษี)', data.pp30.purchase_base]);
    ws3.addRow(['ภาษีซื้อ (Input VAT)', data.pp30.input_vat]);
    ws3.addRow(['ภาษีต้องชำระเพิ่ม / (ชำระเกิน)', data.pp30.net_vat]);
    ws3.addRow([]);
    ws3.addRow(['ภ.ง.ด. 3 (จำนวนฉบับ / ยอดภาษี)', `${wht.summary.pnd3_count} ฉบับ / ${wht.summary.pnd3_wht}`]);
    ws3.addRow(['ภ.ง.ด. 53 (จำนวนฉบับ / ยอดภาษี)', `${wht.summary.pnd53_count} ฉบับ / ${wht.summary.pnd53_wht}`]);

    const buf = await wb.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ppit-tax-${data.period}.xlsx"`);
    res.send(Buffer.from(buf));
  });
}

module.exports = { registerPurchaseTaxRoutes, computePurchaseTotals };
