const { syncSaleStock, adjustWarehouse, seedWarehouse, warehouse } = require('../stock');
const { assertUnmatched, displayedDocuments, receivableFilter, conflict, sameCustomer, checkCollection, receiptDraft, activeBillingNote } = require('../receivables');
const crypto = require('crypto');
const ExcelJS = require('exceljs');
const {
  db,
  logActivity,
  withImmediateTx,
  generateNextProductCode,
  generateNextSaleNumber,
  generateNextDocSequence,
  resolveValidPartnerId
} = require('../../../server/db');
const {
  assertPeriodOpen,
  autoPostSaleDocument,
  autoPostSalePayment,
  voidSourceJournals
} = require('../../../server/accountingEngine');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { toThaiDate, thaiDateStamp } = require('../../../server/thaiDate');
const { draftSaleFollowUpWithAi } = require('../saleAiFollowUp');
const { draftQuotationItemsWithAi } = require('../../../server/aiClient');
const { notifyApprovalPendingAsync, registerApprovalHandlers } = require('../../../server/telegramApprovalBot');

const VALID_ITEM_TYPES = new Set(['product', 'service', 'bundle']);
const VALID_PRODUCT_VAT_MODES = new Set(['vat7', 'exempt']);
const VALID_DOC_TYPES = new Set(['QT', 'SO', 'DO', 'BL', 'IV', 'TX', 'RC', 'CN', 'DN']);
const VALID_VAT_MODES = new Set(['exclusive', 'inclusive', 'none']);
const VALID_DISCOUNT_TYPES = new Set(['amount', 'percent']);
const VALID_BILLING_MODES = new Set(['standard', 'rental_equipment', 'rental_software', 'milestone']);
const VALID_BILLING_CYCLES = new Set(['monthly', 'quarterly', 'yearly']);

function isRentalBillingMode(mode) {
  return mode === 'rental_equipment' || mode === 'rental_software';
}

const CONVERSION_MAP = {
  QT: new Set(['SO', 'BL', 'IV', 'TX', 'RC']),
  SO: new Set(['BL', 'IV', 'TX', 'RC']),
  BL: new Set(['IV', 'TX', 'RC']),
  IV: new Set(['TX', 'RC', 'CN', 'DN']),
  TX: new Set(['RC', 'CN', 'DN']),
  RC: new Set([]),
  CN: new Set([]),
  DN: new Set([])
};

const DOC_TYPE_THAI = {
  QT: 'ใบเสนอราคา',
  SO: 'สัญญาจ้าง / ใบสั่งขาย',
  DO: 'ใบส่งของ / ส่งมอบงาน',
  BL: 'ใบวางบิล',
  IV: 'ใบแจ้งหนี้',
  TX: 'ใบกำกับภาษี',
  RC: 'ใบเสร็จรับเงิน',
  CN: 'ใบลดหนี้',
  DN: 'ใบเพิ่มหนี้'
};

function recordProjectRetentionIfNeeded(projectId, saleDocId, retentionAmount, txDate, notes, userId) {
  const pid = parseInt(projectId, 10);
  const satang = Math.round((Number(retentionAmount) || 0) * 100);
  if (!pid || !saleDocId || satang <= 0) return;
  const exists = db
    .prepare(`SELECT id FROM project_retention_transactions WHERE project_id = ? AND sale_doc_id = ? AND transaction_type = 'withheld'`)
    .get(pid, saleDocId);
  if (exists) return;
  db.prepare(
    `INSERT INTO project_retention_transactions (project_id, sale_doc_id, transaction_type, amount_satang, transaction_date, notes, created_by)
     VALUES (?, ?, 'withheld', ?, ?, ?, ?)`
  ).run(pid, saleDocId, satang, txDate || todayYmd(), notes || 'หักเงินประกันผลงานจากใบแจ้งหนี้/วางบิล', userId || null);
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
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysYmd(ymd, days) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + (parseInt(days, 10) || 0));
  return dt.toISOString().slice(0, 10);
}

function canViewCostMargin(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Boolean(user.permissions?.view_cost_margin);
}

function stripProductCost(user, row) {
  if (!row || canViewCostMargin(user)) return row;
  const copy = { ...row };
  delete copy.cost_price;
  return copy;
}

function stripSaleCost(user, doc) {
  if (!doc || canViewCostMargin(user)) return doc;
  const copy = { ...doc };
  delete copy.total_cost;
  delete copy.gross_profit;
  delete copy.margin_percent;
  if (Array.isArray(copy.items)) {
    copy.items = copy.items.map((it) => {
      const c = { ...it };
      delete c.cost_unit;
      delete c.cost_total;
      return c;
    });
  }
  return copy;
}

/**
 * Computes deterministic 2-decimal rounded line items, VAT, WHT, Retention, Penalty, Net Receivable & Margin.
 */
function computeSaleTotals(header = {}, rawItems = []) {
  const billingMode = VALID_BILLING_MODES.has(header.billing_mode) ? header.billing_mode : 'standard';
  const isRental = isRentalBillingMode(billingMode);
  const contractMonths = isRental ? Math.max(1, parseInt(header.contract_months ?? 12, 10) || 1) : 1;
  const billingCycle = VALID_BILLING_CYCLES.has(header.billing_cycle) ? header.billing_cycle : 'monthly';
  const vatMode = VALID_VAT_MODES.has(header.vat_mode) ? header.vat_mode : 'exclusive';
  const vatRate = vatMode === 'none' ? 0 : Math.max(0, Number(header.vat_rate ?? 7) || 0);
  const discountType = VALID_DISCOUNT_TYPES.has(header.discount_type) ? header.discount_type : 'amount';
  const discountValueRaw = Math.max(0, Number(header.discount_value) || 0);

  const items = (Array.isArray(rawItems) ? rawItems : []).map((it, idx) => {
    const qty = Math.max(0, Number(it.qty ?? 1) || 0);
    const unitPrice = Math.max(0, Number(it.unit_price ?? 0) || 0);
    const itemDiscount = Math.max(0, Number(it.discount_amount ?? 0) || 0);
    const chargeType = isRental ? (it.charge_type === 'one_time' ? 'one_time' : 'recurring') : 'one_time';
    const periodCount = isRental && chargeType === 'recurring'
      ? Math.max(1, parseInt(it.period_count ?? contractMonths, 10) || contractMonths)
      : 1;
    const gross = round2(qty * unitPrice * periodCount);
    const lineDiscount = round2(Math.min(gross, itemDiscount));
    const lineTotal = round2(Math.max(0, gross - lineDiscount));
    const costUnit = Math.max(0, Number(it.cost_unit ?? 0) || 0);
    const costTotal = round2(qty * costUnit * periodCount);
    return {
      line_no: idx + 1,
      product_id: it.product_id ? parseInt(it.product_id, 10) || null : null,
      sku: String(it.sku || '').trim(),
      item_name: String(it.item_name || '').trim(),
      description: String(it.description || '').trim(),
      qty,
      unit: String(it.unit || 'หน่วย').trim() || 'หน่วย',
      unit_price: isRental && chargeType === 'recurring' ? Number(unitPrice.toFixed(6)) : round2(unitPrice),
      charge_type: chargeType,
      period_count: periodCount,
      discount_amount: lineDiscount,
      line_total: lineTotal,
      cost_unit: round2(costUnit),
      cost_total: costTotal,
      is_vat_exempt: it.is_vat_exempt ? 1 : 0
    };
  });

  const subtotal = round2(items.reduce((sum, it) => sum + it.line_total, 0));
  const monthlySubtotal = isRental
    ? round2(
        items
          .filter((it) => it.charge_type === 'recurring')
          .reduce((sum, it) => sum + it.line_total / Math.max(1, it.period_count || contractMonths), 0)
      )
    : 0;
  const onetimeSubtotal = isRental
    ? round2(items.filter((it) => it.charge_type === 'one_time').reduce((sum, it) => sum + it.line_total, 0))
    : subtotal;
  const totalCost = round2(items.reduce((sum, it) => sum + it.cost_total, 0));

  let discountValue = discountValueRaw;
  let discountAmount = 0;
  if (discountType === 'percent') {
    discountValue = clamp(discountValueRaw, 0, 100);
    discountAmount = round2((subtotal * discountValue) / 100);
  } else {
    discountValue = clamp(discountValueRaw, 0, subtotal);
    discountAmount = round2(discountValue);
  }

  const afterDiscount = round2(Math.max(0, subtotal - discountAmount));
  const taxableRaw = round2(items.reduce((sum, it) => sum + (it.is_vat_exempt ? 0 : it.line_total), 0));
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
    retentionRate > 0
      ? round2((grandTotal * retentionRate) / 100)
      : round2(Math.max(0, Number(header.retention_amount) || 0));

  const penaltyAmount = round2(Math.max(0, Number(header.penalty_amount) || 0));
  const netReceivable = round2(Math.max(0, grandTotal - whtAmount - retentionAmount - penaltyAmount));
  const grossProfit = round2(priceBeforeVat - totalCost);
  const marginPercent = priceBeforeVat > 0 ? round2((grossProfit / priceBeforeVat) * 100) : 0;

  return {
    items,
    billing_mode: billingMode,
    contract_months: contractMonths,
    billing_cycle: billingCycle,
    monthly_subtotal: monthlySubtotal,
    onetime_subtotal: onetimeSubtotal,
    vat_mode: vatMode,
    vat_rate: vatRate,
    subtotal,
    discount_type: discountType,
    discount_value: round2(discountValue),
    discount_amount: discountAmount,
    after_discount: afterDiscount,
    price_before_vat: priceBeforeVat,
    vat_amount: vatAmount,
    grand_total: grandTotal,
    wht_rate: whtRate,
    wht_amount: whtAmount,
    retention_rate: retentionRate,
    retention_amount: retentionAmount,
    penalty_amount: penaltyAmount,
    net_receivable: netReceivable,
    total_cost: totalCost,
    gross_profit: grossProfit,
    margin_percent: marginPercent
  };
}

function defaultStatusForDocType(docType, requestedStatus = '') {
  const req = String(requestedStatus || '').trim();
  if (req) return req;
  if (docType === 'QT') return 'ร่าง';
  if (docType === 'RC') return 'รับชำระครบแล้ว';
  if (docType === 'CN' || docType === 'DN') return 'ออกเอกสารแล้ว';
  return 'รอรับชำระ';
}

function recomputeDocPaymentState(docId) {
  const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(docId);
  if (!doc) return null;
  const paidRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(amount), 0) AS total_paid,
         COALESCE(SUM(wht_deducted), 0) AS total_wht,
         COALESCE(SUM(retention_deducted), 0) AS total_ret,
         COALESCE(SUM(penalty_deducted), 0) AS total_pen
       FROM sale_payments WHERE doc_id = ?`
    )
    .get(docId);
  const paidAmount = round2(paidRow?.total_paid || 0);
  const extraWht = round2(Math.max(0, Number(paidRow?.total_wht || 0) - Number(doc.wht_amount || 0)));
  const extraRet = round2(Math.max(0, Number(paidRow?.total_ret || 0) - Number(doc.retention_amount || 0)));
  const extraPen = round2(Math.max(0, Number(paidRow?.total_pen || 0) - Number(doc.penalty_amount || 0)));
  const effectiveSettled = round2(paidAmount + extraWht + extraRet + extraPen);
  const netReceivable = round2(doc.net_receivable || 0);
  const balanceDue = round2(Math.max(0, netReceivable - effectiveSettled));

  let nextStatus = doc.status;
  if (doc.status !== 'ยกเลิก' && ['BL', 'IV', 'TX', 'DN'].includes(doc.doc_type)) {
    if (balanceDue <= 0.009 && netReceivable > 0) {
      nextStatus = 'รับชำระครบแล้ว';
    } else if (paidAmount > 0) {
      nextStatus = 'รับชำระบางส่วน';
    } else if (doc.status === 'รับชำระบางส่วน' || doc.status === 'รับชำระครบแล้ว') {
      nextStatus = 'รอรับชำระ';
    }
  }

  db.prepare(
    `UPDATE sale_documents
     SET paid_amount = ?, balance_due = ?, status = ?, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(paidAmount, balanceDue, nextStatus, docId);

  const scheduleStatus = balanceDue <= 0.009 && netReceivable > 0 ? 'paid' : 'billed';
  db.prepare(`UPDATE sale_document_schedules SET status=? WHERE billed_doc_id IN (?,?)
              AND status IN ('billed','paid')`).run(scheduleStatus, docId,
    doc.doc_type === 'TX' ? doc.source_doc_id : null);

  const invoiceId = doc.doc_type === 'IV' ? doc.id : doc.doc_type === 'TX' ? doc.source_doc_id : null;
  if (invoiceId) {
    const note = activeBillingNote(db, invoiceId);
    if (note) {
      const totals = db.prepare(`SELECT SUM(i.balance_due) due, SUM(i.paid_amount) paid
        FROM sale_document_items line JOIN ${displayedDocuments(db)} i ON i.id=line.source_item_id
        WHERE line.doc_id=? AND i.doc_type='IV'`).get(note.id);
      const status = totals.due <= 0.009 ? 'รับชำระครบแล้ว' : totals.paid > 0 ? 'รับชำระบางส่วน' : 'รอรับชำระ';
      db.prepare('UPDATE sale_documents SET status=? WHERE id=?').run(status, note.id);
    }
  }
  return db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(docId);
}

function validateSalePaymentAmounts(doc, amount, whtDeducted, retentionDeducted, penaltyDeducted) {
  if (!doc) {
    const err = new Error('ไม่พบเอกสารขาย');
    err.statusCode = 404;
    throw err;
  }
  if (doc.status === 'ยกเลิก') {
    const err = new Error(`เอกสาร ${doc.doc_number} ยกเลิกแล้ว ไม่สามารถรับชำระได้`);
    err.statusCode = 409;
    throw err;
  }
  checkCollection(db, doc);
  if (!['BL', 'IV', 'TX', 'DN'].includes(doc.doc_type)) {
    const err = new Error(`เอกสาร ${doc.doc_number} ไม่ใช่ใบวางบิล/ใบแจ้งหนี้/ใบกำกับภาษี`);
    err.statusCode = 400;
    throw err;
  }
  if (amount <= 0) {
    const err = new Error(`กรุณาระบุยอดรับชำระของ ${doc.doc_number} มากกว่า 0`);
    err.statusCode = 400;
    throw err;
  }
  const prior = db
    .prepare(
      `SELECT COALESCE(SUM(wht_deducted), 0) AS wht, COALESCE(SUM(retention_deducted), 0) AS ret, COALESCE(SUM(penalty_deducted), 0) AS pen
       FROM sale_payments WHERE doc_id = ?`
    )
    .get(doc.id);
  const extraWht = round2(
    Math.max(0, Number(prior?.wht || 0) + whtDeducted - Number(doc.wht_amount || 0)) -
      Math.max(0, Number(prior?.wht || 0) - Number(doc.wht_amount || 0))
  );
  const extraRet = round2(
    Math.max(0, Number(prior?.ret || 0) + retentionDeducted - Number(doc.retention_amount || 0)) -
      Math.max(0, Number(prior?.ret || 0) - Number(doc.retention_amount || 0))
  );
  const extraPen = round2(
    Math.max(0, Number(prior?.pen || 0) + penaltyDeducted - Number(doc.penalty_amount || 0)) -
      Math.max(0, Number(prior?.pen || 0) - Number(doc.penalty_amount || 0))
  );
  if (round2(doc.balance_due) <= 0) conflict('บิลนี้ไม่มียอดค้างรับแล้ว');
  const effectivePay = round2(amount + extraWht + extraRet + extraPen);
  if (effectivePay > round2(doc.balance_due)) {
    const err = new Error(`ยอดรับชำระรวมรายการหักของ ${doc.doc_number} (${effectivePay}) เกินยอดคงเหลือ (${doc.balance_due})`);
    err.statusCode = 400;
    throw err;
  }
}

function carrySalePartner(id, source) {
  if (source.sale_partner_id) {
    db.prepare('UPDATE sale_documents SET sale_partner_id=? WHERE id=?').run(source.sale_partner_id, id);
  }
}

function assertFinancialStatus(type, status) {
  if (status === 'ยกเลิก' || (['IV','BL','TX','DN'].includes(type) &&
      ['รับชำระครบแล้ว','รับชำระบางส่วน','ปิดยอดด้วยใบลดหนี้'].includes(status))) {
    conflict('สถานะการชำระต้องมาจากรายการรับเงินหรือใบลดหนี้');
  }
}

function saveDocumentSchedules(docId, rawSchedules) {
  if (!Array.isArray(rawSchedules)) return;
  const existing = db.prepare(`SELECT * FROM sale_document_schedules WHERE doc_id = ?`).all(docId);
  const existingById = new Map(existing.map((r) => [r.id, r]));
  const billedRows = existing.filter((r) => r.status !== 'pending' && r.billed_doc_id);
  const billedIds = new Set(billedRows.map((r) => r.id));

  db.prepare(`DELETE FROM sale_document_schedules WHERE doc_id = ? AND status = 'pending'`).run(docId);
  const ins = db.prepare(
    `INSERT INTO sale_document_schedules (doc_id, seq_no, title, due_date, percent, amount, wht_rate, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  );
  rawSchedules.forEach((sc, idx) => {
    const scId = sc.id ? parseInt(sc.id, 10) : null;
    if (scId && billedIds.has(scId)) {
      return; // preserve already-billed/paid schedule rows untouched
    }
    const title = String(sc.title || '').trim() || `งวดที่ ${idx + 1}`;
    const amount = round2(Math.max(0, Number(sc.amount) || 0));
    const percent = round2(Math.max(0, Number(sc.percent) || 0));
    const whtRate = clamp(Number(sc.wht_rate) || 0, 0, 35);
    const dueDate = String(sc.due_date || '').trim();
    const notes = String(sc.notes || '').trim();
    if (scId && existingById.has(scId) && billedIds.has(scId)) return;
    ins.run(docId, parseInt(sc.seq_no, 10) || idx + 1, title, dueDate, percent, amount, whtRate, notes);
  });
}

function copyDocumentSchedules(srcDocId, dstDocId) {
  const rows = db.prepare(`SELECT * FROM sale_document_schedules WHERE doc_id = ? ORDER BY seq_no ASC, id ASC`).all(srcDocId);
  if (!rows.length) return;
  const ins = db.prepare(
    `INSERT INTO sale_document_schedules (doc_id, seq_no, title, due_date, percent, amount, wht_rate, status, billed_doc_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of rows) {
    ins.run(dstDocId, r.seq_no, r.title, r.due_date || '', r.percent || 0, r.amount || 0, r.wht_rate || 0, r.status || 'pending', r.billed_doc_id || null, r.notes || '');
  }
}

function syncContractAndInstallment(contractId, installmentId, { billed = false, paid = false, paymentDate = '' } = {}) {
  if (installmentId) {
    const inst = db.prepare(`SELECT * FROM contract_installments WHERE id = ?`).get(installmentId);
    if (inst) {
      if (paid) {
        db.prepare(`UPDATE contract_installments SET status = 'รับเงินแล้ว', paid_date = ? WHERE id = ?`).run(
          paymentDate || todayYmd(),
          inst.id
        );
      } else if (billed && ['รอดำเนินการ', 'ส่งมอบแล้ว', 'รับเงินแล้ว'].includes(inst.status) &&
                 !db.prepare("SELECT 1 FROM sale_documents WHERE installment_id=? AND status='รับชำระครบแล้ว' AND doc_type IN ('IV','TX','BL')").get(inst.id)) {
        db.prepare(`UPDATE contract_installments SET status = 'วางบิลแล้ว', paid_date = '' WHERE id = ?`).run(inst.id);
      }
      if (!contractId && inst.contract_id) {
        contractId = inst.contract_id;
      }
    }
  }

  if (!contractId) return;
  const rows = db.prepare(`SELECT status FROM contract_installments WHERE contract_id = ?`).all(contractId);
  if (rows.length > 0) {
    const paidCount = rows.filter((r) => r.status === 'รับเงินแล้ว').length;
    const billedCount = rows.filter((r) => r.status === 'วางบิลแล้ว').length;
    let payStatus = 'ยังไม่วางบิล';
    if (paidCount === rows.length) payStatus = 'รับเงินครบแล้ว';
    else if (paidCount > 0 || (billedCount > 0 && billedCount < rows.length)) payStatus = 'วางบิลบางส่วน';
    else if (billedCount === rows.length) payStatus = 'วางบิลแล้ว';
    db.prepare(`UPDATE contracts SET payment_status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
      payStatus,
      contractId
    );
    return;
  }

  // No installments defined on contract: infer from active sale docs linked to this contract
  const docs = db
    .prepare(
      `SELECT doc_type, status FROM ${displayedDocuments(db)}
       WHERE contract_id = ? AND doc_type IN ('BL', 'IV', 'TX', 'RC') AND status NOT IN ('ร่าง', 'ยกเลิก')`
    )
    .all(contractId);
  if (docs.length > 0) {
    const allPaid = docs.every((d) => d.status === 'รับชำระครบแล้ว' || d.doc_type === 'RC');
    const somePaid = docs.some((d) => d.status === 'รับชำระครบแล้ว' || d.status === 'รับชำระบางส่วน' || d.doc_type === 'RC');
    const payStatus = allPaid ? 'รับเงินครบแล้ว' : somePaid ? 'วางบิลบางส่วน' : 'วางบิลแล้ว';
    db.prepare(`UPDATE contracts SET payment_status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
      payStatus,
      contractId
    );
  }
}

function computeSaleVerifyHash(doc, items) {
  const sigHash = crypto.createHash('sha256').update(String(doc.signed_signature_snapshot || '')).digest('hex');
  const payload = JSON.stringify([
    doc.doc_type,
    doc.doc_number,
    doc.doc_date,
    doc.customer_name,
    doc.grand_total,
    doc.net_receivable,
    doc.approver_id || null,
    doc.approved_at || '',
    sigHash,
    items.map((i) => [i.item_name, i.qty, i.unit_price, i.line_total])
  ]);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function buildSaleDocumentDetail(id, user) {
  const row = db
    .prepare(
      `SELECT s.*,
              p.partner_code, p.sector AS partner_sector, p.name AS partner_name,
              c.ref_no AS contract_ref_no, c.contract_no AS contract_no, c.title AS contract_title,
              ci.installment_no, ci.title AS installment_title, ci.amount AS installment_amount,
              COALESCE(slp.partner_code, p.partner_code) AS partner_code,
              COALESCE(sp_sale.full_name, sp.full_name) AS salesperson_name,
              COALESCE(sp_sale.position, sp.position) AS salesperson_position,
              COALESCE(ap_sale.full_name, ap.full_name) AS approver_name,
              COALESCE(ap_sale.position, ap.position) AS approver_position,
              src.doc_number AS source_doc_number, src.doc_type AS source_doc_type,
              u.full_name AS created_by_name
       FROM ${displayedDocuments(db)} s
       LEFT JOIN sale_partners slp ON s.sale_partner_id = slp.id
       LEFT JOIN partners p ON s.partner_id = p.id
       LEFT JOIN contracts c ON s.contract_id = c.id
       LEFT JOIN contract_installments ci ON s.installment_id = ci.id
       LEFT JOIN sale_employees sp_sale ON s.salesperson_id = sp_sale.id
       LEFT JOIN employees sp ON s.salesperson_id = sp.id
       LEFT JOIN sale_employees ap_sale ON s.approver_id = ap_sale.id
       LEFT JOIN employees ap ON s.approver_id = ap.id
       LEFT JOIN sale_documents src ON s.source_doc_id = src.id
       LEFT JOIN users u ON s.created_by = u.id
       WHERE s.id = ?`
    )
    .get(id);
  if (!row) return null;

  const items = db
    .prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC, id ASC`)
    .all(id);
  const schedules = db
    .prepare(
      `SELECT sc.*, bd.doc_number AS billed_doc_number, bd.doc_type AS billed_doc_type, bd.status AS billed_doc_status
       FROM sale_document_schedules sc
       LEFT JOIN sale_documents bd ON sc.billed_doc_id = bd.id
       WHERE sc.doc_id = ?
       ORDER BY sc.seq_no ASC, sc.id ASC`
    )
    .all(id);
  const payments = db
    .prepare(
      `SELECT sp.*, rc.doc_number AS receipt_doc_number, u.full_name AS created_by_name
       FROM sale_payments sp
       LEFT JOIN sale_documents rc ON sp.receipt_doc_id = rc.id
       LEFT JOIN users u ON sp.created_by = u.id
       WHERE sp.doc_id = ?
       ORDER BY sp.payment_date DESC, sp.id DESC`
    )
    .all(row.collection_tx_id || id);
  const childDocs = db
    .prepare(
      `SELECT id, doc_type, doc_number, doc_date, status, grand_total, net_receivable
       FROM sale_documents WHERE source_doc_id = ? ORDER BY id ASC`
    )
    .all(id);

  // Include approver signature only if approved or user is admin / matching approver
  let approverSignature = row.signed_signature_snapshot || '';
  if (!approverSignature && row.approver_id) {
    const emp =
      db.prepare(`SELECT signature_data, user_id FROM sale_employees WHERE id = ?`).get(row.approver_id) ||
      db.prepare(`SELECT signature_data, user_id FROM employees WHERE id = ?`).get(row.approver_id);
    if (emp?.signature_data && (user.role === 'admin' || emp.user_id === user.id || row.approved_at)) {
      approverSignature = emp.signature_data;
    }
  }

  return stripSaleCost(user, {
    ...row,
    approver_signature: approverSignature,
    items,
    schedules,
    payments,
    child_docs: childDocs
  });
}

function registerSaleRoutes(app) {
  const requireSaleRead = [authenticate, requirePermission('page_sale')];
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];
  const requireSaleDelete = [authenticate, requirePermission('can_delete')];
  const requireProductsRead = [authenticate, requirePermission('page_products')];

  // =====================================
  // CENTRAL MASTER DATA: PRODUCTS & SERVICES
  // =====================================
  app.get('/api/products/next-code', ...requireProductsRead, (req, res) => {
    const itemType = VALID_ITEM_TYPES.has(req.query.item_type) ? req.query.item_type : 'product';
    const nextCode = generateNextProductCode(itemType);
    res.json({ product_code: nextCode, sku: nextCode });
  });

  app.get('/api/products/next-sku', ...requireProductsRead, (req, res) => {
    const itemType = VALID_ITEM_TYPES.has(req.query.item_type) ? req.query.item_type : 'product';
    const nextCode = generateNextProductCode(itemType);
    res.json({ product_code: nextCode, sku: nextCode });
  });

  app.get('/api/products', ...requireProductsRead, (req, res) => {
    const { q = '', item_type = '', category = '', active_only = '', page, limit } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (COALESCE(product_code,'') LIKE ? OR COALESCE(sku,'') LIKE ? OR name LIKE ? OR description LIKE ? OR category LIKE ? OR barcode LIKE ? OR COALESCE(brand,'') LIKE ? OR COALESCE(model,'') LIKE ? OR COALESCE(part_number,'') LIKE ?)`;
      params.push(like, like, like, like, like, like, like, like, like);
    }
    if (item_type && VALID_ITEM_TYPES.has(item_type)) {
      where += ` AND item_type = ?`;
      params.push(item_type);
    }
    if (String(category).trim()) {
      where += ` AND category = ?`;
      params.push(String(category).trim());
    }
    if (active_only === '1' || active_only === 'true') {
      where += ` AND is_active = 1`;
    }

    const summary = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_count,
                SUM(CASE WHEN item_type = 'product' THEN 1 ELSE 0 END) AS product_count,
                SUM(CASE WHEN item_type = 'service' THEN 1 ELSE 0 END) AS service_count,
                SUM(CASE WHEN item_type = 'bundle' THEN 1 ELSE 0 END) AS bundle_count
         FROM products`
      )
      .get();
    const categories = db
      .prepare(`SELECT DISTINCT category FROM products WHERE trim(category) != '' ORDER BY category ASC`)
      .all()
      .map((r) => r.category);

    const baseSql = `SELECT * FROM products ${where} ORDER BY is_active DESC, id DESC`;
    if (page !== undefined) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const l = Math.min(200, Math.max(10, parseInt(limit, 10) || 50));
      const total = db.prepare(`SELECT COUNT(*) AS cnt FROM products ${where}`).get(...params).cnt;
      const rows = db.prepare(`${baseSql} LIMIT ? OFFSET ?`).all(...params, l, (p - 1) * l);
      return res.json({
        data: rows.map((r) => stripProductCost(req.user, r)),
        summary,
        categories,
        pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) }
      });
    }

    const rows = db.prepare(baseSql).all(...params);
    res.json({
      data: rows.map((r) => stripProductCost(req.user, r)),
      summary,
      categories
    });
  });

  app.post('/api/products', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      if (!name) return res.status(400).json({ error: 'กรุณากรอกชื่อสินค้า / บริการ' });
      const itemType = VALID_ITEM_TYPES.has(b.item_type) ? b.item_type : 'product';
      const vatMode = VALID_PRODUCT_VAT_MODES.has(b.vat_mode) ? b.vat_mode : 'vat7';
      const productCode = String(b.product_code || '').trim().toUpperCase() || generateNextProductCode(itemType);
      const sku = String(b.sku || '').trim().toUpperCase();

      const dupCode = db.prepare(`SELECT id FROM products WHERE UPPER(product_code) = UPPER(?)`).get(productCode);
      if (dupCode) return res.status(409).json({ error: `รหัสสินค้า ${productCode} มีอยู่ในระบบแล้ว` });

      if (sku) {
        const dupSku = db.prepare(`SELECT id, product_code, name FROM products WHERE UPPER(sku) = UPPER(?)`).get(sku);
        if (dupSku) {
          return res.status(409).json({ error: `SKU ${sku} ซ้ำกับสินค้า ${dupSku.product_code || ''} (${dupSku.name})` });
        }
      }

      const barcode = String(b.barcode || '').trim();
      if (barcode) {
        const dupBarcode = db
          .prepare(`SELECT id, product_code, sku, name FROM products WHERE UPPER(barcode) = UPPER(?)`)
          .get(barcode);
        if (dupBarcode) {
          return res
            .status(409)
            .json({ error: `บาร์โค้ด ${barcode} ถูกใช้งานแล้วในสินค้า ${dupBarcode.product_code || dupBarcode.sku} (${dupBarcode.name})` });
        }
      }

      const costPrice = round2(Math.max(0, Number(b.cost_price) || 0));
      const salePrice = round2(Math.max(0, Number(b.sale_price) || 0));
      const govPrice = round2(Math.max(0, Number(b.gov_price) || 0));
      const wholesalePrice = round2(Math.max(0, Number(b.wholesale_price) || 0));
      const govRefPrice = round2(Math.max(0, Number(b.gov_ref_price) || 0));
      const stockQty = round2(Math.max(0, Number(b.stock_qty) || 0));
      const minStockQty = round2(Math.max(0, Number(b.min_stock_qty) || 0));

      const result = withImmediateTx(() => {
        const inserted = db
        .prepare(
          `INSERT INTO products (
            product_code, sku, item_type, category, sub_category, brand, model, part_number, tags,
            name, description, unit, cost_price, last_cost_price, sale_price, gov_price, wholesale_price,
            gov_ref_code, gov_ref_price, vat_mode, default_wht_rate,
            warranty_months, warranty_terms, track_serial, track_stock, stock_qty, min_stock_qty, warehouse_location,
            image_data, revenue_account_code, expense_account_code, barcode, notes, is_active, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          productCode,
          sku,
          itemType,
          String(b.category || '').trim(),
          String(b.sub_category || '').trim(),
          String(b.brand || '').trim(),
          String(b.model || '').trim(),
          String(b.part_number || '').trim(),
          String(b.tags || '').trim(),
          name,
          String(b.description || '').trim(),
          String(b.unit || 'หน่วย').trim() || 'หน่วย',
          costPrice,
          costPrice,
          salePrice,
          govPrice,
          wholesalePrice,
          String(b.gov_ref_code || '').trim(),
          govRefPrice,
          vatMode,
          clamp(Number(b.default_wht_rate) || 0, 0, 35),
          Math.max(0, parseInt(b.warranty_months ?? 12, 10) || 0),
          String(b.warranty_terms || '').trim(),
          b.track_serial ? 1 : 0,
          b.track_stock ? 1 : 0,
          stockQty,
          minStockQty,
          String(b.warehouse_location || '').trim(),
          String(b.image_data || '').trim(),
          String(b.revenue_account_code || (itemType === 'service' ? '41201' : '41101')).trim(),
          String(b.expense_account_code || (itemType === 'service' ? '51210' : '51111')).trim(),
          barcode,
          String(b.notes || '').trim(),
          b.is_active === false || b.is_active === 0 ? 0 : 1,
          req.user.id
        );
        if (stockQty) seedWarehouse(db, Number(inserted.lastInsertRowid));
        return inserted;
      });

      const created = db.prepare(`SELECT * FROM products WHERE id = ?`).get(Number(result.lastInsertRowid));
      logActivity(req.user, 'CREATE', 'products', created.id, `เพิ่มสินค้า/บริการ ${created.product_code}: ${created.name}`, req);
      res.status(201).json({ data: stripProductCost(req.user, created) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/products/:id', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });

    const b = req.body || {};
    const name = String(b.name ?? ex.name).trim();
    if (!name) return res.status(400).json({ error: 'กรุณากรอกชื่อสินค้า / บริการ' });
    const itemType = VALID_ITEM_TYPES.has(b.item_type) ? b.item_type : ex.item_type;
    const vatMode = VALID_PRODUCT_VAT_MODES.has(b.vat_mode) ? b.vat_mode : ex.vat_mode;
    const productCode = String(b.product_code ?? ex.product_code ?? '').trim().toUpperCase() || generateNextProductCode(itemType);
    const sku = String(b.sku ?? ex.sku ?? '').trim().toUpperCase();

    const dupCode = db.prepare(`SELECT id FROM products WHERE UPPER(product_code) = UPPER(?) AND id != ?`).get(productCode, id);
    if (dupCode) return res.status(409).json({ error: `รหัสสินค้า ${productCode} ซ้ำกับรายการอื่น` });

    if (sku) {
      const dupSku = db.prepare(`SELECT id, product_code, name FROM products WHERE UPPER(sku) = UPPER(?) AND id != ?`).get(sku, id);
      if (dupSku) {
        return res.status(409).json({ error: `SKU ${sku} ซ้ำกับสินค้า ${dupSku.product_code || ''} (${dupSku.name})` });
      }
    }

    const nextBarcode = String(b.barcode ?? ex.barcode ?? '').trim();
    if (nextBarcode) {
      const dupBarcode = db
        .prepare(`SELECT id, product_code, sku, name FROM products WHERE UPPER(barcode) = UPPER(?) AND id != ?`)
        .get(nextBarcode, id);
      if (dupBarcode) {
        return res
          .status(409)
          .json({ error: `บาร์โค้ด ${nextBarcode} ถูกใช้งานแล้วในสินค้า ${dupBarcode.product_code || dupBarcode.sku} (${dupBarcode.name})` });
      }
    }

    const nextCost =
      b.cost_price !== undefined && canViewCostMargin(req.user)
        ? round2(Math.max(0, Number(b.cost_price) || 0))
        : ex.cost_price;
    const nextSale = b.sale_price !== undefined ? round2(Math.max(0, Number(b.sale_price) || 0)) : ex.sale_price;
    const nextGov = b.gov_price !== undefined ? round2(Math.max(0, Number(b.gov_price) || 0)) : round2(ex.gov_price || 0);
    const nextWholesale =
      b.wholesale_price !== undefined ? round2(Math.max(0, Number(b.wholesale_price) || 0)) : round2(ex.wholesale_price || 0);
    const nextGovRef =
      b.gov_ref_price !== undefined ? round2(Math.max(0, Number(b.gov_ref_price) || 0)) : round2(ex.gov_ref_price || 0);

    withImmediateTx(() => {
      if (b.stock_qty !== undefined) {
        const delta = round2(Math.max(0, Number(b.stock_qty) || 0) - ex.stock_qty);
        if (delta) adjustWarehouse(db, id, b.warehouse_id, delta);
      }
      db.prepare(
        `UPDATE products
         SET product_code = ?, sku = ?, item_type = ?, category = ?, sub_category = ?, brand = ?, model = ?, part_number = ?, tags = ?,
             name = ?, description = ?, unit = ?,
             cost_price = ?, sale_price = ?, gov_price = ?, wholesale_price = ?, gov_ref_code = ?, gov_ref_price = ?,
             vat_mode = ?, default_wht_rate = ?, warranty_months = ?, warranty_terms = ?,
             track_serial = ?, track_stock = ?, stock_qty = ?, min_stock_qty = ?, warehouse_location = ?,
             image_data = ?, revenue_account_code = ?, expense_account_code = ?,
             barcode = ?, notes = ?, is_active = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        productCode,
        sku,
        itemType,
        String(b.category ?? ex.category).trim(),
        String(b.sub_category ?? ex.sub_category ?? '').trim(),
        String(b.brand ?? ex.brand ?? '').trim(),
        String(b.model ?? ex.model ?? '').trim(),
        String(b.part_number ?? ex.part_number ?? '').trim(),
        String(b.tags ?? ex.tags ?? '').trim(),
        name,
        String(b.description ?? ex.description).trim(),
        String(b.unit ?? ex.unit).trim() || 'หน่วย',
        nextCost,
        nextSale,
        nextGov,
        nextWholesale,
        String(b.gov_ref_code ?? ex.gov_ref_code ?? '').trim(),
        nextGovRef,
        vatMode,
        b.default_wht_rate !== undefined ? clamp(Number(b.default_wht_rate) || 0, 0, 35) : ex.default_wht_rate,
        b.warranty_months !== undefined ? Math.max(0, parseInt(b.warranty_months, 10) || 0) : ex.warranty_months ?? 12,
        String(b.warranty_terms ?? ex.warranty_terms ?? '').trim(),
        b.track_serial !== undefined ? (b.track_serial ? 1 : 0) : ex.track_serial ?? 0,
        b.track_stock !== undefined ? (b.track_stock ? 1 : 0) : ex.track_stock ?? 0,
        b.stock_qty !== undefined ? round2(Math.max(0, Number(b.stock_qty) || 0)) : round2(ex.stock_qty || 0),
        b.min_stock_qty !== undefined ? round2(Math.max(0, Number(b.min_stock_qty) || 0)) : round2(ex.min_stock_qty || 0),
        String(b.warehouse_location ?? ex.warehouse_location ?? '').trim(),
        b.image_data !== undefined ? String(b.image_data || '').trim() : ex.image_data ?? '',
        String(b.revenue_account_code ?? ex.revenue_account_code ?? '41101').trim(),
        String(b.expense_account_code ?? ex.expense_account_code ?? '51111').trim(),
        nextBarcode,
        String(b.notes ?? ex.notes).trim(),
        b.is_active !== undefined ? (b.is_active === false || b.is_active === 0 ? 0 : 1) : ex.is_active,
        id
      );

      if (
        round2(ex.cost_price) !== nextCost ||
        round2(ex.sale_price) !== nextSale ||
        round2(ex.gov_price || 0) !== nextGov
      ) {
        db.prepare(
          `INSERT INTO product_price_history (
            product_id, old_cost, new_cost, old_sale, new_sale, old_gov, new_gov, changed_by, note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          round2(ex.cost_price),
          nextCost,
          round2(ex.sale_price),
          nextSale,
          round2(ex.gov_price || 0),
          nextGov,
          req.user.id,
          String(b.price_note || 'แก้ไขราคาจากหน้าข้อมูลสินค้า').trim()
        );
      }
    });

    const updated = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'products', id, `แก้ไขสินค้า/บริการ ${updated.product_code}`, req);
    res.json({ data: stripProductCost(req.user, updated) });
  });

  app.delete('/api/products/:id', ...requireSaleDelete, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });
    db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
    logActivity(req.user, 'DELETE', 'products', id, `ลบสินค้า/บริการ ${ex.sku}: ${ex.name}`, req);
    res.json({ ok: true });
  });

  // =====================================
  // PPIT SALE DASHBOARD, NUMBERING & EXPORT
  // =====================================
  app.get('/api/sale/next-number', ...requireSaleRead, (req, res) => {
    const docType = String(req.query.doc_type || 'QT').toUpperCase();
    if (!VALID_DOC_TYPES.has(docType)) {
      return res.status(400).json({ error: 'ประเภทเอกสารไม่ถูกต้อง' });
    }
    const docDate = String(req.query.doc_date || todayYmd()).trim();
    res.json({ doc_number: generateNextDocSequence(docType, docDate) });
  });

  function canReadContractReferences(req, res, next) {
    const keys = ['page_sale', 'page_sale_orders', 'page_sale_billing', 'page_purchasing'];
    if (keys.some((key) => req.user.permissions[key])) return next();
    return res.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์ใช้ข้อมูลอ้างอิงสัญญาในงานขาย' });
  }

  app.get('/api/sale/contract-references', authenticate, canReadContractReferences, (req, res) => {
    const data = db.prepare(`SELECT id, contract_no, agency, title
      FROM contracts ORDER BY id DESC LIMIT 200`).all();
    res.json({ data });
  });

  app.get('/api/sale/contract-references/:id/installments', authenticate, canReadContractReferences, (req, res) => {
    const installments = db.prepare(`SELECT id, installment_no, title, amount
      FROM contract_installments WHERE contract_id = ? ORDER BY installment_no, id`).all(Number(req.params.id));
    res.json({
      installments: req.user.permissions.view_contract_values
        ? installments
        : installments.map((row) => ({ ...row, amount: null }))
    });
  });

  app.get('/api/sale/dashboard', ...requireSaleRead, (req, res) => {
    const today = todayYmd();
    const curMonth = today.slice(0, 7);
    const curYear = today.slice(0, 4);

    const unbilledWhere = receivableFilter('s');

    const monthSalesRow = db
      .prepare(
        `SELECT COALESCE(SUM(grand_total), 0) AS total, COUNT(*) AS cnt
         FROM ${displayedDocuments(db)} s
         WHERE ${unbilledWhere} AND substr(s.doc_date, 1, 7) = ?`
      )
      .get(curMonth);

    const yearSalesRow = db
      .prepare(
        `SELECT COALESCE(SUM(grand_total), 0) AS total, COUNT(*) AS cnt,
                COALESCE(SUM(price_before_vat), 0) AS pre_vat,
                COALESCE(SUM(gross_profit), 0) AS profit
         FROM ${displayedDocuments(db)} s
         WHERE ${unbilledWhere} AND substr(s.doc_date, 1, 4) = ?`
      )
      .get(curYear);

    const openQtRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(grand_total), 0) AS total
         FROM sale_documents
         WHERE doc_type = 'QT' AND status IN ('ร่าง', 'รออนุมัติ', 'อนุมัติแล้ว', 'ส่งแล้ว')`
      )
      .get();

    const arRows = db
      .prepare(
        `SELECT s.id, s.doc_type, s.doc_number, s.doc_date, s.due_date, s.customer_name, s.partner_id,
                s.grand_total, s.net_receivable, s.paid_amount, s.balance_due, s.status,
                c.contract_no
         FROM ${displayedDocuments(db)} s
         LEFT JOIN contracts c ON s.contract_id = c.id
         WHERE ${unbilledWhere} AND s.status != 'รับชำระครบแล้ว' AND s.balance_due > 0.009
         ORDER BY CASE WHEN s.due_date != '' THEN s.due_date ELSE s.doc_date END ASC`
      )
      .all();

    const aging = {
      current: { label: 'ยังไม่ครบกำหนด', count: 0, amount: 0 },
      d1_30: { label: 'เกิน 1–30 วัน', count: 0, amount: 0 },
      d31_60: { label: 'เกิน 31–60 วัน', count: 0, amount: 0 },
      d61_90: { label: 'เกิน 61–90 วัน', count: 0, amount: 0 },
      d90_plus: { label: 'เกิน 90+ วัน', count: 0, amount: 0 }
    };

    const todayMs = new Date(`${today}T00:00:00Z`).getTime();
    let arBalance = 0;
    let overdueBalance = 0;
    let overdueCount = 0;
    const overdueDocs = [];

    for (const r of arRows) {
      const bal = round2(r.balance_due);
      arBalance = round2(arBalance + bal);
      let overdueDays = 0;
      if (r.due_date && /^\d{4}-\d{2}-\d{2}$/.test(r.due_date)) {
        const dueMs = new Date(`${r.due_date}T00:00:00Z`).getTime();
        overdueDays = Math.floor((todayMs - dueMs) / 86400000);
      }
      if (overdueDays <= 0) {
        aging.current.count += 1;
        aging.current.amount = round2(aging.current.amount + bal);
      } else {
        overdueBalance = round2(overdueBalance + bal);
        overdueCount += 1;
        overdueDocs.push({ ...r, overdue_days: overdueDays });
        if (overdueDays <= 30) {
          aging.d1_30.count += 1;
          aging.d1_30.amount = round2(aging.d1_30.amount + bal);
        } else if (overdueDays <= 60) {
          aging.d31_60.count += 1;
          aging.d31_60.amount = round2(aging.d31_60.amount + bal);
        } else if (overdueDays <= 90) {
          aging.d61_90.count += 1;
          aging.d61_90.amount = round2(aging.d61_90.amount + bal);
        } else {
          aging.d90_plus.count += 1;
          aging.d90_plus.amount = round2(aging.d90_plus.amount + bal);
        }
      }
    }

    // Last 6 months sales vs received trend
    const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const monthlyTrend = [];
    const nowDt = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(nowDt.getFullYear(), nowDt.getMonth() - i, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = `${thaiMonths[dt.getMonth()]} ${String((dt.getFullYear() + 543) % 100)}`;
      const billedRow = db
        .prepare(
          `SELECT COALESCE(SUM(grand_total), 0) AS total
           FROM ${displayedDocuments(db)} s
           WHERE ${unbilledWhere} AND substr(s.doc_date, 1, 7) = ?`
        )
        .get(ym);
      const recRow = db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS total
           FROM sale_payments WHERE substr(payment_date, 1, 7) = ?`
        )
        .get(ym);
      monthlyTrend.push({
        month: ym,
        label,
        billed: round2(billedRow?.total || 0),
        received: round2(recRow?.total || 0)
      });
    }

    const openQuotations = db
      .prepare(
        `SELECT s.id, s.doc_type, s.doc_number, s.doc_date, s.due_date, s.customer_name, s.subject,
                s.grand_total, s.margin_percent, s.status, c.contract_no
         FROM ${displayedDocuments(db)} s
         LEFT JOIN contracts c ON s.contract_id = c.id
         WHERE s.doc_type = 'QT' AND s.status IN ('ร่าง', 'รออนุมัติ', 'อนุมัติแล้ว', 'ส่งแล้ว')
         ORDER BY s.id DESC LIMIT 15`
      )
      .all()
      .map((r) => stripSaleCost(req.user, r));

    const recentDocs = db
      .prepare(
        `SELECT s.id, s.doc_type, s.doc_number, s.doc_date, s.due_date, s.customer_name, s.subject,
                s.grand_total, s.net_receivable, s.balance_due, s.status, c.contract_no
         FROM ${displayedDocuments(db)} s
         LEFT JOIN contracts c ON s.contract_id = c.id
         ORDER BY s.id DESC LIMIT 15`
      )
      .all();

    const avgMargin =
      yearSalesRow?.pre_vat > 0 ? round2((yearSalesRow.profit / yearSalesRow.pre_vat) * 100) : 0;

    const kpis = {
      month_sales: round2(monthSalesRow?.total || 0),
      month_count: monthSalesRow?.cnt || 0,
      year_sales: round2(yearSalesRow?.total || 0),
      year_count: yearSalesRow?.cnt || 0,
      open_qt_count: openQtRow?.cnt || 0,
      open_qt_total: round2(openQtRow?.total || 0),
      ar_balance: arBalance,
      ar_count: arRows.length,
      overdue_balance: overdueBalance,
      overdue_count: overdueCount
    };
    if (canViewCostMargin(req.user)) {
      kpis.avg_margin_percent = avgMargin;
      kpis.year_gross_profit = round2(yearSalesRow?.profit || 0);
    }

    res.json({
      kpis,
      aging,
      monthly_trend: monthlyTrend,
      overdue_docs: overdueDocs.slice(0, 15),
      unpaid_docs: arRows.slice(0, 15),
      open_quotations: openQuotations,
      recent_docs: recentDocs
    });
  });

  app.get('/api/sale/export', authenticateDownload('report'), requirePermission('can_export'), async (req, res) => {
    try {
      const { doc_type = '', status = '', q = '', date_from = '', date_to = '' } = req.query;
      let where = ` WHERE 1=1`;
      const params = [];
      if (String(doc_type).trim()) {
        const types = String(doc_type)
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter((t) => VALID_DOC_TYPES.has(t));
        if (types.length > 0) {
          where += ` AND s.doc_type IN (${types.map(() => '?').join(',')})`;
          params.push(...types);
        }
      }
      if (String(status).trim()) {
        where += ` AND s.status = ?`;
        params.push(String(status).trim());
      }
      if (String(date_from).trim()) {
        where += ` AND s.doc_date >= ?`;
        params.push(String(date_from).trim());
      }
      if (String(date_to).trim()) {
        where += ` AND s.doc_date <= ?`;
        params.push(String(date_to).trim());
      }
      if (String(q).trim()) {
        const like = `%${String(q).trim()}%`;
        where += ` AND (s.doc_number LIKE ? OR s.customer_name LIKE ? OR s.subject LIKE ? OR s.reference_no LIKE ?)`;
        params.push(like, like, like, like);
      }

      const rows = db
        .prepare(
          `SELECT s.*, c.contract_no, COALESCE(sp_sale.full_name, sp.full_name) AS salesperson_name
           FROM ${displayedDocuments(db)} s
           LEFT JOIN contracts c ON s.contract_id = c.id
           LEFT JOIN sale_employees sp_sale ON s.salesperson_id = sp_sale.id
           LEFT JOIN employees sp ON s.salesperson_id = sp.id
           ${where}
           ORDER BY s.doc_date DESC, s.id DESC`
        )
        .all(...params);

      const wb = new ExcelJS.Workbook();
      wb.creator = 'PPIT Sale';
      const ws = wb.addWorksheet('เอกสารขาย PPIT Sale', { views: [{ state: 'frozen', ySplit: 1 }] });
      const showCost = canViewCostMargin(req.user);

      const headers = [
        'ประเภท',
        'เลขที่เอกสาร',
        'วันที่เอกสาร',
        'ครบกำหนด',
        'ลูกค้า / หน่วยงาน',
        'เลขผู้เสียภาษี',
        'เรื่อง / โครงการ',
        'อ้างอิงสัญญา',
        'ยอดก่อน VAT',
        'VAT',
        'รวมทั้งสิ้น',
        'หัก ณ ที่จ่าย',
        'ประกันผลงาน',
        'ยอดรับสุทธิ',
        'รับชำระแล้ว',
        'คงเหลือ',
        ...(showCost ? ['ต้นทุนรวม', 'กำไรขั้นต้น', '% กำไร'] : []),
        'สถานะ',
        'ผู้ขาย/ผู้จัดทำ'
      ];
      ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(36, Math.max(13, h.length + 5)) }));

      for (const r of rows) {
        const obj = {
          ประเภท: DOC_TYPE_THAI[r.doc_type] || r.doc_type,
          เลขที่เอกสาร: r.doc_number,
          วันที่เอกสาร: toThaiDate(r.doc_date),
          ครบกำหนด: toThaiDate(r.due_date) || '-',
          'ลูกค้า / หน่วยงาน': r.customer_name,
          เลขผู้เสียภาษี: r.customer_tax_id || '-',
          'เรื่อง / โครงการ': r.subject || '-',
          อ้างอิงสัญญา: r.contract_no || r.reference_no || '-',
          'ยอดก่อน VAT': round2(r.price_before_vat),
          VAT: round2(r.vat_amount),
          รวมทั้งสิ้น: round2(r.grand_total),
          'หัก ณ ที่จ่าย': round2(r.wht_amount),
          ประกันผลงาน: round2(r.retention_amount),
          ยอดรับสุทธิ: round2(r.net_receivable),
          รับชำระแล้ว: round2(r.paid_amount),
          คงเหลือ: round2(r.balance_due),
          สถานะ: r.status,
          'ผู้ขาย/ผู้จัดทำ': r.salesperson_name || '-'
        };
        if (showCost) {
          obj['ต้นทุนรวม'] = round2(r.total_cost);
          obj['กำไรขั้นต้น'] = round2(r.gross_profit);
          obj['% กำไร'] = round2(r.margin_percent);
        }
        ws.addRow(obj);
      }

      const head = ws.getRow(1);
      head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
      head.alignment = { vertical: 'middle', wrapText: true };
      head.height = 26;

      const buf = await wb.xlsx.writeBuffer();
      const stamp = thaiDateStamp();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="ppit-sale-${stamp}.xlsx"`);
      res.send(Buffer.from(buf));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // =====================================
  // SALE DOCUMENTS CRUD & WORKFLOW
  // =====================================
  app.get('/api/sale/documents', ...requireSaleRead, (req, res) => {
    const {
      doc_type = '',
      q = '',
      status = '',
      partner_id = '',
      contract_id = '',
      date_from = '',
      date_to = '',
      overdue_only = '',
      unpaid_only = '',
      customer_name = '',
      page,
      limit
    } = req.query;

    let scopeWhere = ` WHERE 1=1`;
    const scopeParams = [];
    if (String(doc_type).trim()) {
      const types = String(doc_type)
        .split(',')
        .map((t) => t.trim().toUpperCase())
        .filter((t) => VALID_DOC_TYPES.has(t));
      if (types.length > 0) {
        scopeWhere += ` AND s.doc_type IN (${types.map(() => '?').join(',')})`;
        scopeParams.push(...types);
      }
    }

    let where = scopeWhere;
    const params = [...scopeParams];

    if (String(status).trim()) {
      where += ` AND s.status = ?`;
      params.push(String(status).trim());
    }
    if (req.query.sale_partner_id) {
      where += ' AND s.sale_partner_id = ?';
      params.push(Number(req.query.sale_partner_id));
    }
    if (partner_id) {
      where += ` AND s.partner_id = ?`;
      params.push(parseInt(partner_id, 10));
    }
    if (String(customer_name).trim()) {
      where += ` AND s.customer_name = ?`;
      params.push(String(customer_name).trim());
    }
    if (String(unpaid_only) === '1' || String(unpaid_only) === 'true') {
      where += ` AND s.balance_due > 0.009 AND s.status NOT IN ('ร่าง','ยกเลิก','ออกใบแจ้งหนี้แล้ว')`;
    }
    if (contract_id) {
      where += ` AND s.contract_id = ?`;
      params.push(parseInt(contract_id, 10));
    }
    if (String(date_from).trim()) {
      where += ` AND s.doc_date >= ?`;
      params.push(String(date_from).trim());
    }
    if (String(date_to).trim()) {
      where += ` AND s.doc_date <= ?`;
      params.push(String(date_to).trim());
    }
    if (overdue_only === '1' || overdue_only === 'true') {
      where += ` AND s.due_date != '' AND s.due_date < ? AND s.balance_due > 0.009 AND s.status NOT IN ('ร่าง', 'ยกเลิก', 'รับชำระครบแล้ว')`;
      params.push(todayYmd());
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (s.doc_number LIKE ? OR s.customer_name LIKE ? OR s.customer_tax_id LIKE ? OR s.subject LIKE ? OR s.reference_no LIKE ? OR COALESCE(c.contract_no, '') LIKE ? OR COALESCE(p.partner_code, '') LIKE ?)`;
      params.push(like, like, like, like, like, like, like);
    }

    const today = todayYmd();
    const summary = db
      .prepare(
        `SELECT COUNT(*) AS total_count,
                COALESCE(SUM(CASE WHEN s.status != 'ยกเลิก' THEN s.grand_total ELSE 0 END), 0) AS sum_grand_total,
                COALESCE(SUM(CASE WHEN s.status != 'ยกเลิก' THEN s.balance_due ELSE 0 END), 0) AS sum_balance_due,
                COALESCE(SUM(CASE WHEN s.status != 'ยกเลิก' THEN s.paid_amount ELSE 0 END), 0) AS sum_paid_amount,
                SUM(CASE WHEN s.status = 'รับชำระครบแล้ว' THEN 1 ELSE 0 END) AS paid_count,
                SUM(CASE WHEN s.due_date != '' AND s.due_date < ? AND s.balance_due > 0.009 AND s.status NOT IN ('ร่าง', 'ยกเลิก', 'รับชำระครบแล้ว') THEN 1 ELSE 0 END) AS overdue_count
         FROM ${displayedDocuments(db)} s
         ${scopeWhere}`
      )
      .get(today, ...scopeParams);

    const baseSelect = `
      SELECT s.*,
             p.partner_code, p.sector AS partner_sector,
             c.contract_no, c.ref_no AS contract_ref_no,
             ci.installment_no, ci.title AS installment_title,
             COALESCE(sp_sale.full_name, sp.full_name) AS salesperson_name,
             COALESCE(ap_sale.full_name, ap.full_name) AS approver_name,
             src.doc_number AS source_doc_number,
             (SELECT COUNT(*) FROM sale_document_items it WHERE it.doc_id = s.id) AS item_count,
             (SELECT COUNT(*) FROM sale_documents ch WHERE ch.source_doc_id = s.id AND ch.status != 'ยกเลิก') AS child_count,
             (SELECT COUNT(*) FROM sale_document_schedules sc WHERE sc.doc_id = s.id) AS schedule_count,
             (SELECT COUNT(*) FROM sale_document_schedules sc WHERE sc.doc_id = s.id AND sc.status != 'pending') AS billed_schedule_count,
             (SELECT COUNT(DISTINCT b.id)
              FROM sale_document_items bi
              JOIN sale_documents b ON b.id = bi.doc_id
              WHERE b.doc_type = 'BL' AND b.status != 'ยกเลิก' AND s.doc_type IN ('IV', 'TX')
                AND ((b.internal_notes = '[CONSOLIDATED_BL]' AND bi.source_item_id = s.id) OR bi.sku = s.doc_number)) AS bl_count,
             (SELECT GROUP_CONCAT(DISTINCT b.doc_number)
              FROM sale_document_items bi
              JOIN sale_documents b ON b.id = bi.doc_id
              WHERE b.doc_type = 'BL' AND b.status != 'ยกเลิก' AND s.doc_type IN ('IV', 'TX')
                AND ((b.internal_notes = '[CONSOLIDATED_BL]' AND bi.source_item_id = s.id) OR bi.sku = s.doc_number)) AS bl_numbers
      FROM ${displayedDocuments(db)} s
      LEFT JOIN sale_partners slp ON s.sale_partner_id = slp.id
      LEFT JOIN partners p ON s.partner_id = p.id
      LEFT JOIN contracts c ON s.contract_id = c.id
      LEFT JOIN contract_installments ci ON s.installment_id = ci.id
      LEFT JOIN sale_employees sp_sale ON s.salesperson_id = sp_sale.id
      LEFT JOIN employees sp ON s.salesperson_id = sp.id
      LEFT JOIN sale_employees ap_sale ON s.approver_id = ap_sale.id
      LEFT JOIN employees ap ON s.approver_id = ap.id
      LEFT JOIN sale_documents src ON s.source_doc_id = src.id
      ${where}
      ORDER BY s.doc_date DESC, s.id DESC
    `;

    if (page !== undefined) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const l = Math.min(200, Math.max(10, parseInt(limit, 10) || 50));
      const total = db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM ${displayedDocuments(db)} s
           LEFT JOIN partners p ON s.partner_id = p.id
           LEFT JOIN contracts c ON s.contract_id = c.id
           ${where}`
        )
        .get(...params).cnt;
      const rows = db.prepare(`${baseSelect} LIMIT ? OFFSET ?`).all(...params, l, (p - 1) * l);
      return res.json({
        data: rows.map((r) => stripSaleCost(req.user, r)),
        summary,
        pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) }
      });
    }

    const rows = db.prepare(baseSelect).all(...params);
    res.json({
      data: rows.map((r) => stripSaleCost(req.user, r)),
      summary
    });
  });

  app.get('/api/sale/documents/:id', ...requireSaleRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const detail = buildSaleDocumentDetail(id, req.user);
    if (!detail) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    res.json({ data: detail });
  });

  app.post('/api/sale/documents/:id/ai-follow-up-draft', ...requireSaleWrite, async (req, res) => {
    try {
      const result = await draftSaleFollowUpWithAi(req.params.id);
      logActivity(
        req.user,
        'AI_DRAFT',
        'sale_documents',
        result.document_id,
        `สร้างร่างข้อความติดตามใบเสนอราคา ${result.document_number} ด้วย Local AI`,
        req
      );
      res.json({ ok: true, ...result });
    } catch (err) {
      const status = Number.isInteger(err.statusCode) ? err.statusCode : 502;
      res.status(status).json({ error: err.message || 'ไม่สามารถร่างข้อความติดตามใบเสนอราคาด้วย Local AI ได้' });
    }
  });

  app.post('/api/sale/ai-draft-qt-items', ...requireSaleWrite, async (req, res) => {
    try {
      const draft = await draftQuotationItemsWithAi(req.body?.text || '');
      res.json({ data: draft });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/sale/documents', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const docType = String(b.doc_type || 'QT').toUpperCase();
      if (!VALID_DOC_TYPES.has(docType)) {
        return res.status(400).json({ error: 'ประเภทเอกสารไม่ถูกต้อง' });
      }
      const customerName = String(b.customer_name || '').trim();
      if (!customerName) {
        return res.status(400).json({ error: 'กรุณาระบุชื่อลูกค้า / หน่วยงาน' });
      }
      const rawItems = Array.isArray(b.items) ? b.items : [];
      if (rawItems.length === 0 || !rawItems.some((it) => String(it.item_name || '').trim())) {
        return res.status(400).json({ error: 'กรุณาระบุรายการสินค้า/บริการ อย่างน้อย 1 รายการ' });
      }
      const validItems = rawItems.filter((it) => String(it.item_name || '').trim());

      const docDate = String(b.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);
      const creditDays = Math.max(0, parseInt(b.credit_days ?? 30, 10) || 0);
      const dueDate = String(b.due_date || '').trim() || addDaysYmd(docDate, creditDays);
      const partnerId = resolveValidPartnerId(b.partner_id);
      const salePartnerId = b.sale_partner_id ? parseInt(b.sale_partner_id, 10) || null : null;
      const contractId = b.contract_id ? parseInt(b.contract_id, 10) || null : null;
      const installmentId = b.installment_id ? parseInt(b.installment_id, 10) || null : null;
      const projectId = b.project_id ? parseInt(b.project_id, 10) || null : null;
      const salesOrderId = b.sales_order_id ? parseInt(b.sales_order_id, 10) || null : null;
      const sourceDocId = b.source_doc_id ? parseInt(b.source_doc_id, 10) || null : null;
      const status = defaultStatusForDocType(docType, b.status);
      assertFinancialStatus(docType, status);
      const PULL_SOURCE_MAP = {
        SO: new Set(['QT']),
        IV: new Set(['SO', 'QT']),
        TX: new Set(['IV', 'SO', 'QT']),
        RC: new Set(['TX', 'IV', 'BL']),
        CN: new Set(['IV', 'TX']),
        DN: new Set(['IV', 'TX'])
      };
      let pullSourceDoc = null;
      if (sourceDocId) {
        const allowedSources = PULL_SOURCE_MAP[docType];
        if (!allowedSources) conflict('กรุณาออกเอกสารอ้างอิงผ่านคำสั่งแปลงเอกสาร');
        const src = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(sourceDocId);
        if (!src || src.status === 'ยกเลิก' || src.status === 'ร่าง' || !allowedSources.has(src.doc_type)) {
          return res.status(400).json({ error: 'เอกสารอ้างอิงต้นทางไม่ถูกต้อง ร่าง หรือถูกยกเลิกแล้ว' });
        }
        if (src.doc_type === 'QT' && src.approval_status !== 'approved' && src.status !== 'อนุมัติแล้ว') {
          conflict('ใบเสนอราคา (QT) ต้องผ่านการอนุมัติ (Approved) ก่อนจึงจะดึงไปออกเอกสารต่อได้');
        }
        if (docType === 'SO' && src.doc_type === 'QT') {
          const existingSo = db
            .prepare(`SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND doc_type = 'SO' AND status != 'ยกเลิก' LIMIT 1`)
            .get(src.id);
          if (existingSo) conflict(`ใบเสนอราคานี้ถูกออกสัญญา/ใบสั่งขาย (${existingSo.doc_number}) ไปแล้ว`);
        }
        if (['IV', 'TX'].includes(docType) && ['QT', 'SO'].includes(src.doc_type)) {
          const hasSchedules = db.prepare(`SELECT 1 FROM sale_document_schedules WHERE doc_id = ? LIMIT 1`).get(src.id);
          if (hasSchedules) {
            conflict('เอกสารนี้มีการแบ่งงวดชำระ/รายเดือน กรุณาออกบิลทีละงวดผ่านตารางงวดชำระ');
          }
          const root = src.doc_type === 'QT' ? src.id : src.source_doc_id || src.id;
          const billed = db.prepare(`SELECT 1 FROM sale_documents b
            WHERE b.status!='ยกเลิก' AND b.doc_type IN ('BL','IV','TX','RC')
            AND (b.source_doc_id=? OR b.sales_order_id=? OR b.source_doc_id IN
              (SELECT id FROM sale_documents WHERE doc_type='SO' AND source_doc_id=? AND status!='ยกเลิก'))`).get(root, src.id, root);
          if (billed) conflict('มีการออกบิลจากใบเสนอราคาหรือใบสั่งขายชุดนี้แล้ว');
        }
        if (docType === 'TX' && src.doc_type === 'IV') {
          checkCollection(db, src);
          if (Number(src.balance_due || 0) <= 0.009) conflict('ใบแจ้งหนี้นี้ปิดยอดแล้ว');
        }
        if (docType === 'RC' && ['TX', 'IV', 'BL'].includes(src.doc_type)) {
          checkCollection(db, src);
          if (Number(src.balance_due || 0) <= 0.009) conflict('เอกสารต้นทางปิดยอดชำระแล้ว');
        }
        pullSourceDoc = src;
      }

      const effectiveContractId = contractId || pullSourceDoc?.contract_id || null;
      const effectiveInstallmentId = installmentId || pullSourceDoc?.installment_id || null;
      const effectiveProjectId = projectId || pullSourceDoc?.project_id || null;
      const effectiveSalesOrderId =
        salesOrderId ||
        (pullSourceDoc?.doc_type === 'SO' ? pullSourceDoc.id : pullSourceDoc?.sales_order_id || null);
      const approvalStatus =
        docType === 'QT'
          ? status === 'รออนุมัติ'
            ? 'pending_approval'
            : 'draft'
          : status === 'ร่าง'
            ? 'draft'
            : 'approved';

      const totals = computeSaleTotals(b, validItems);
      const balanceDue = ['QT', 'SO', 'RC', 'CN'].includes(docType) || status === 'ยกเลิก' ? 0 : totals.net_receivable;
      const paidAmount = docType === 'RC' && status !== 'ร่าง' ? totals.net_receivable : 0;

      const createdId = withImmediateTx(() => {
        const docNumber = String(b.doc_number || '').trim() || generateNextDocSequence(docType, docDate);
        const dup = db.prepare(`SELECT id FROM sale_documents WHERE doc_number = ?`).get(docNumber);
        if (dup) {
          const err = new Error(`เลขที่เอกสาร ${docNumber} มีอยู่ในระบบแล้ว`);
          err.statusCode = 409;
          throw err;
        }

        const ins = db
          .prepare(
            `INSERT INTO sale_documents (
              doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
              partner_id, sale_partner_id, customer_name, customer_tax_id, customer_branch, customer_address,
              customer_contact, customer_phone, customer_email,
              contract_id, installment_id, project_id, sales_order_id, source_doc_id, is_cash_sale, reference_no, subject,
              vat_mode, vat_rate, subtotal, discount_type, discount_value, discount_amount,
              after_discount, price_before_vat, vat_amount, grand_total,
              wht_rate, wht_amount, retention_rate, retention_amount, penalty_amount,
              net_receivable, paid_amount, balance_due, total_cost, gross_profit, margin_percent,
              billing_mode, contract_months, billing_cycle, rental_start_date, rental_end_date, monthly_subtotal, onetime_subtotal,
              salesperson_id, approver_id, terms_text, notes, internal_notes, reason_text, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            docType,
            docNumber,
            docDate,
            dueDate,
            creditDays,
            status,
            approvalStatus,
            partnerId,
            salePartnerId,
            customerName,
            String(b.customer_tax_id || '').trim(),
            String(b.customer_branch || 'สำนักงานใหญ่').trim() || 'สำนักงานใหญ่',
            String(b.customer_address || '').trim(),
            String(b.customer_contact || '').trim(),
            String(b.customer_phone || '').trim(),
            String(b.customer_email || '').trim(),
            effectiveContractId,
            effectiveInstallmentId,
            effectiveProjectId,
            effectiveSalesOrderId,
            sourceDocId,
            (docType === 'RC' && !pullSourceDoc) || b.is_cash_sale ? 1 : 0,
            String(b.reference_no || '').trim(),
            String(b.subject || '').trim(),
            totals.vat_mode,
            totals.vat_rate,
            totals.subtotal,
            totals.discount_type,
            totals.discount_value,
            totals.discount_amount,
            totals.after_discount,
            totals.price_before_vat,
            totals.vat_amount,
            totals.grand_total,
            totals.wht_rate,
            totals.wht_amount,
            totals.retention_rate,
            totals.retention_amount,
            totals.penalty_amount,
            totals.net_receivable,
            paidAmount,
            balanceDue,
            totals.total_cost,
            totals.gross_profit,
            totals.margin_percent,
            totals.billing_mode,
            totals.contract_months,
            totals.billing_cycle,
            String(b.rental_start_date || '').trim(),
            String(b.rental_end_date || '').trim(),
            totals.monthly_subtotal,
            totals.onetime_subtotal,
            b.salesperson_id ? parseInt(b.salesperson_id, 10) || null : null,
            b.approver_id ? parseInt(b.approver_id, 10) || null : null,
            String(b.terms_text || '').trim(),
            String(b.notes || '').trim(),
            String(b.internal_notes || '').trim(),
            String(b.reason_text || '').trim(),
            req.user.id
          );

        const newId = Number(ins.lastInsertRowid);
        const insItem = db.prepare(
          `INSERT INTO sale_document_items (
            doc_id, line_no, product_id, sku, item_name, description,
            qty, unit, unit_price, charge_type, period_count, discount_amount, line_total, cost_unit, cost_total, is_vat_exempt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
            it.charge_type,
            it.period_count,
            it.discount_amount,
            it.line_total,
            it.cost_unit,
            it.cost_total,
            it.is_vat_exempt
          );
        }

        if (Array.isArray(b.schedules) && b.schedules.length > 0) {
          saveDocumentSchedules(newId, b.schedules);
        } else if (docType === 'SO' && pullSourceDoc?.doc_type === 'QT') {
          copyDocumentSchedules(pullSourceDoc.id, newId);
        }

        if (pullSourceDoc && status !== 'ร่าง') {
          if (docType === 'SO' && pullSourceDoc.doc_type === 'QT') {
            db.prepare(
              `UPDATE sale_documents SET status = 'แปลงเอกสารแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`
            ).run(pullSourceDoc.id);
          } else if (['IV', 'TX'].includes(docType) && ['QT', 'SO'].includes(pullSourceDoc.doc_type)) {
            db.prepare(
              `UPDATE sale_documents SET status = 'แปลงเอกสารแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`
            ).run(pullSourceDoc.id);
          } else if (docType === 'TX' && pullSourceDoc.doc_type === 'IV') {
            db.prepare(
              `UPDATE sale_documents SET status = 'ออกใบกำกับภาษีแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`
            ).run(pullSourceDoc.id);
          } else if (docType === 'RC' && ['TX', 'IV', 'BL'].includes(pullSourceDoc.doc_type)) {
            const settleAmount = round2(Math.min(Number(pullSourceDoc.balance_due || 0), Number(totals.net_receivable || 0)));
            if (settleAmount > 0.009) {
              const payIns = db.prepare(
                `INSERT INTO sale_payments (
                  doc_id, receipt_doc_id, payment_date, amount,
                  wht_deducted, wht_cert_no, retention_deducted, penalty_deducted,
                  payment_method, bank_name, reference_no, notes, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              ).run(
                pullSourceDoc.id,
                newId,
                docDate,
                settleAmount,
                0,
                '',
                0,
                0,
                'โอนเงินธนาคาร',
                '',
                docNumber,
                `ออกใบเสร็จรับเงิน ${docNumber}`,
                req.user.id
              );
              const payId = Number(payIns.lastInsertRowid);
              const updatedSrc = recomputeDocPaymentState(pullSourceDoc.id);
              if (updatedSrc && (updatedSrc.contract_id || updatedSrc.installment_id)) {
                syncContractAndInstallment(updatedSrc.contract_id, updatedSrc.installment_id, {
                  billed: true,
                  paid: updatedSrc.balance_due <= 0.009,
                  paymentDate: docDate
                });
              }
              autoPostSalePayment(payId, req.user);
            }
          }
        }

        if (['BL', 'IV', 'TX'].includes(docType) && status !== 'ร่าง' && (effectiveContractId || effectiveInstallmentId)) {
          syncContractAndInstallment(effectiveContractId, effectiveInstallmentId, { billed: true });
        }
        if (
          !['IV', 'BL'].includes(pullSourceDoc?.doc_type) &&
          ['BL', 'IV', 'TX'].includes(docType) &&
          status !== 'ร่าง' &&
          effectiveProjectId &&
          totals.retention_amount > 0
        ) {
          recordProjectRetentionIfNeeded(effectiveProjectId, newId, totals.retention_amount, docDate, `หักประกันผลงาน ${docNumber}`, req.user.id);
        }

        if (b.warehouse_id) db.prepare('UPDATE sale_documents SET warehouse_id=? WHERE id=?').run(warehouse(db,b.warehouse_id),newId);
        syncSaleStock(db, newId, req.user);
        autoPostSaleDocument(newId, req.user);

        return newId;
      });

      const created = buildSaleDocumentDetail(createdId, req.user);
      logActivity(req.user, 'CREATE', 'sale_documents', createdId, `สร้าง${DOC_TYPE_THAI[docType]} ${created.doc_number}: ${created.customer_name}`, req);
      if (created.status === 'รออนุมัติ') {
        notifyApprovalPendingAsync({
          kind: 'sale',
          doc: created,
          requester: req.user,
          baseUrl: `${req.protocol}://${req.get('host')}`
        });
      }
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.put('/api/sale/documents/:id', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
      if (ex.status === 'ยกเลิก') {
        return res.status(409).json({ error: `เอกสาร ${ex.doc_number} ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้` });
      }

      const b = req.body || {};

      // If any payment has been recorded, protect financial numbers and allow updating notes/terms only
      if (Number(ex.paid_amount) > 0) {
        db.prepare(
          `UPDATE sale_documents
           SET terms_text = ?, notes = ?, internal_notes = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          String(b.terms_text ?? ex.terms_text).trim(),
          String(b.notes ?? ex.notes).trim(),
          String(b.internal_notes ?? ex.internal_notes).trim(),
          id
        );
        const updated = buildSaleDocumentDetail(id, req.user);
        logActivity(req.user, 'UPDATE', 'sale_documents', id, `อัปเดตหมายเหตุ ${ex.doc_number}`, req);
        return res.json({ data: updated });
      }

      const customerName = String(b.customer_name ?? ex.customer_name).trim();
      if (!customerName) return res.status(400).json({ error: 'กรุณาระบุชื่อลูกค้า / หน่วยงาน' });

      const existingItems = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(id);
      const rawItems = Array.isArray(b.items) ? b.items.filter((it) => String(it.item_name || '').trim()) : existingItems;
      if (rawItems.length === 0) {
        return res.status(400).json({ error: 'กรุณาระบุรายการสินค้า/บริการ อย่างน้อย 1 รายการ' });
      }

      // Preserve existing unit cost when editor cannot view costs
      const mergedItems = rawItems.map((it, idx) => {
        if (!canViewCostMargin(req.user)) {
          const prev = existingItems[idx];
          return { ...it, cost_unit: prev ? prev.cost_unit : 0 };
        }
        return it;
      });

      const docDate = String(b.doc_date ?? ex.doc_date).trim();
      assertPeriodOpen(ex.doc_date);
      assertPeriodOpen(docDate);
      const creditDays = Math.max(0, parseInt(b.credit_days ?? ex.credit_days, 10) || 0);
      const dueDate =
        b.due_date !== undefined
          ? String(b.due_date || '').trim() || addDaysYmd(docDate, creditDays)
          : ex.due_date || addDaysYmd(docDate, creditDays);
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
      const contractId =
        b.contract_id === '' || b.contract_id === null
          ? null
          : b.contract_id !== undefined
          ? parseInt(b.contract_id, 10) || null
          : ex.contract_id;
      const installmentId =
        b.installment_id === '' || b.installment_id === null
          ? null
          : b.installment_id !== undefined
          ? parseInt(b.installment_id, 10) || null
          : ex.installment_id;
      const nextStatus = b.status !== undefined ? String(b.status).trim() || ex.status : ex.status;
      assertFinancialStatus(ex.doc_type, nextStatus);
      if (ex.internal_notes === '[CONSOLIDATED_BL]' || (ex.doc_type === 'RC' && ex.source_doc_id) ||
          (ex.doc_type === 'IV' && activeBillingNote(db, id)) ||
          db.prepare("SELECT 1 FROM sale_documents WHERE source_doc_id=? AND status!='ยกเลิก' AND doc_type IN ('IV','TX','RC','CN','DN')").get(id)) {
        conflict('เอกสารเชื่อมโยงกับบิลอื่นแล้ว กรุณาตรวจเอกสารปลายทางก่อนแก้ไข');
      }

      const totals = computeSaleTotals(
        {
          billing_mode: b.billing_mode ?? ex.billing_mode,
          contract_months: b.contract_months ?? ex.contract_months,
          billing_cycle: b.billing_cycle ?? ex.billing_cycle,
          vat_mode: b.vat_mode ?? ex.vat_mode,
          vat_rate: b.vat_rate ?? ex.vat_rate,
          discount_type: b.discount_type ?? ex.discount_type,
          discount_value: b.discount_value ?? ex.discount_value,
          wht_rate: b.wht_rate ?? ex.wht_rate,
          retention_rate: b.retention_rate ?? ex.retention_rate,
          retention_amount: b.retention_amount ?? ex.retention_amount,
          penalty_amount: b.penalty_amount ?? ex.penalty_amount
        },
        mergedItems
      );

      const balanceDue = ['QT', 'RC', 'CN'].includes(ex.doc_type) ? 0 : totals.net_receivable;

      withImmediateTx(() => {
        db.prepare(
          `UPDATE sale_documents
           SET doc_date = ?, due_date = ?, credit_days = ?, status = ?,
               partner_id = ?, sale_partner_id = ?, customer_name = ?, customer_tax_id = ?, customer_branch = ?, customer_address = ?,
               customer_contact = ?, customer_phone = ?, customer_email = ?,
               contract_id = ?, installment_id = ?, reference_no = ?, subject = ?,
               vat_mode = ?, vat_rate = ?, subtotal = ?, discount_type = ?, discount_value = ?, discount_amount = ?,
               after_discount = ?, price_before_vat = ?, vat_amount = ?, grand_total = ?,
               wht_rate = ?, wht_amount = ?, retention_rate = ?, retention_amount = ?, penalty_amount = ?,
               net_receivable = ?, balance_due = ?, total_cost = ?, gross_profit = ?, margin_percent = ?,
               billing_mode = ?, contract_months = ?, billing_cycle = ?, rental_start_date = ?, rental_end_date = ?, monthly_subtotal = ?, onetime_subtotal = ?,
               salesperson_id = ?, approver_id = ?, terms_text = ?, notes = ?, internal_notes = ?, reason_text = ?,
               updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          docDate,
          dueDate,
          creditDays,
          nextStatus,
          partnerId,
          salePartnerId,
          customerName,
          String(b.customer_tax_id ?? ex.customer_tax_id).trim(),
          String(b.customer_branch ?? ex.customer_branch).trim() || 'สำนักงานใหญ่',
          String(b.customer_address ?? ex.customer_address).trim(),
          String(b.customer_contact ?? ex.customer_contact).trim(),
          String(b.customer_phone ?? ex.customer_phone).trim(),
          String(b.customer_email ?? ex.customer_email).trim(),
          contractId,
          installmentId,
          String(b.reference_no ?? ex.reference_no).trim(),
          String(b.subject ?? ex.subject).trim(),
          totals.vat_mode,
          totals.vat_rate,
          totals.subtotal,
          totals.discount_type,
          totals.discount_value,
          totals.discount_amount,
          totals.after_discount,
          totals.price_before_vat,
          totals.vat_amount,
          totals.grand_total,
          totals.wht_rate,
          totals.wht_amount,
          totals.retention_rate,
          totals.retention_amount,
          totals.penalty_amount,
          totals.net_receivable,
          balanceDue,
          totals.total_cost,
          totals.gross_profit,
          totals.margin_percent,
          totals.billing_mode,
          totals.contract_months,
          totals.billing_cycle,
          String(b.rental_start_date ?? ex.rental_start_date ?? '').trim(),
          String(b.rental_end_date ?? ex.rental_end_date ?? '').trim(),
          totals.monthly_subtotal,
          totals.onetime_subtotal,
          b.salesperson_id === '' ? null : b.salesperson_id ? parseInt(b.salesperson_id, 10) : ex.salesperson_id,
          b.approver_id === '' ? null : b.approver_id ? parseInt(b.approver_id, 10) : ex.approver_id,
          String(b.terms_text ?? ex.terms_text).trim(),
          String(b.notes ?? ex.notes).trim(),
          String(b.internal_notes ?? ex.internal_notes).trim(),
          String(b.reason_text ?? ex.reason_text).trim(),
          id
        );

        db.prepare(`DELETE FROM sale_document_items WHERE doc_id = ?`).run(id);
        const insItem = db.prepare(
          `INSERT INTO sale_document_items (
            doc_id, line_no, product_id, sku, item_name, description,
            qty, unit, unit_price, charge_type, period_count, discount_amount, line_total, cost_unit, cost_total, is_vat_exempt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
            it.charge_type,
            it.period_count,
            it.discount_amount,
            it.line_total,
            it.cost_unit,
            it.cost_total,
            it.is_vat_exempt
          );
        }

        if (Array.isArray(b.schedules)) {
          saveDocumentSchedules(id, b.schedules);
        }

        if (['BL', 'IV', 'TX'].includes(ex.doc_type) && nextStatus !== 'ร่าง' && (contractId || installmentId)) {
          syncContractAndInstallment(contractId, installmentId, { billed: true });
        }

        if (b.warehouse_id) db.prepare('UPDATE sale_documents SET warehouse_id=? WHERE id=?').run(warehouse(db,b.warehouse_id),id);
        syncSaleStock(db, id, req.user);
        autoPostSaleDocument(id, req.user);
      });

      const updated = buildSaleDocumentDetail(id, req.user);
      logActivity(req.user, 'UPDATE', 'sale_documents', id, `แก้ไข${DOC_TYPE_THAI[ex.doc_type]} ${ex.doc_number}`, req);
      if (ex.status !== 'รออนุมัติ' && updated.status === 'รออนุมัติ') {
        notifyApprovalPendingAsync({
          kind: 'sale',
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

  app.post('/api/sale/documents/:id/status', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    if (ex.status === 'ยกเลิก') {
      return res.status(409).json({ error: 'เอกสารที่ยกเลิกแล้วไม่สามารถเปลี่ยนสถานะได้' });
    }
    const nextStatus = String(req.body?.status || '').trim();
    if (!nextStatus) return res.status(400).json({ error: 'กรุณาระบุสถานะใหม่' });
    if (['ยกเลิก','รับชำระครบแล้ว','รับชำระบางส่วน','ปิดยอดด้วยใบลดหนี้'].includes(nextStatus) || ex.paid_amount > 0) {
      return res.status(409).json({ error: 'กรุณาใช้ขั้นตอนรับเงินหรือยกเลิกเอกสารเพื่อเปลี่ยนสถานะ' });
    }

    try {
      assertPeriodOpen(ex.doc_date);
      withImmediateTx(() => {
        db.prepare(`UPDATE sale_documents SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
          nextStatus,
          id
        );
        if (['BL', 'IV', 'TX'].includes(ex.doc_type) && nextStatus !== 'ร่าง' && (ex.contract_id || ex.installment_id)) {
          syncContractAndInstallment(ex.contract_id, ex.installment_id, { billed: true });
        }
        syncSaleStock(db, id, req.user);
        autoPostSaleDocument(id, req.user);
      });

      logActivity(req.user, 'STATUS', 'sale_documents', id, `เปลี่ยนสถานะ ${ex.doc_number} → ${nextStatus}`, req);
      if (ex.status !== 'รออนุมัติ' && nextStatus === 'รออนุมัติ') {
        notifyApprovalPendingAsync({
          kind: 'sale',
          doc: { ...ex, status: nextStatus },
          requester: req.user,
          baseUrl: `${req.protocol}://${req.get('host')}`
        });
      }
      res.json({ data: buildSaleDocumentDetail(id, req.user) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/sale/payments/batch', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const rawAllocs = Array.isArray(b.allocations) ? b.allocations : [];
      if (rawAllocs.length === 0) {
        return res.status(400).json({ error: 'กรุณาเลือกเอกสารที่ต้องการรับชำระอย่างน้อย 1 รายการ' });
      }

      const paymentDate = String(b.payment_date || todayYmd()).trim();
      const paymentMethod = String(b.payment_method || 'โอนเงินธนาคาร').trim();
      const bankName = String(b.bank_name || '').trim();
      const referenceNo = String(b.reference_no || '').trim();
      const sharedWhtCertNo = String(b.wht_cert_no || '').trim();
      const notes = String(b.notes || '').trim();
      const createReceipt = Boolean(b.create_receipt);
      const draftReceiptId = b.draft_receipt_id ? parseInt(b.draft_receipt_id, 10) : null;

      assertPeriodOpen(paymentDate);

      const seenDocIds = new Set();
      for (const item of rawAllocs) {
        const docId = parseInt(item.doc_id, 10);
        if (!Number.isFinite(docId) || docId <= 0) {
          return res.status(400).json({ error: 'รหัสเอกสารไม่ถูกต้อง' });
        }
        if (seenDocIds.has(docId)) {
          return res.status(400).json({ error: 'ห้ามเลือกเอกสารซ้ำในรายการรับชำระเดียวกัน' });
        }
        seenDocIds.add(docId);
      }

      const prepared = [];
      let receiptDocId = null;
      const updatedIds = [];

      withImmediateTx(() => {
        for (const item of rawAllocs) {
          const docId = parseInt(item.doc_id, 10);
          const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(docId);
          const amount = round2(Number(item.amount) || 0);
          const whtDeducted = round2(Math.max(0, Number(item.wht_deducted) || 0));
          const whtCertNo = String(item.wht_cert_no ?? sharedWhtCertNo ?? '').trim();
          const retentionDeducted = round2(Math.max(0, Number(item.retention_deducted) || 0));
          const penaltyDeducted = round2(Math.max(0, Number(item.penalty_deducted) || 0));
          validateSalePaymentAmounts(doc, amount, whtDeducted, retentionDeducted, penaltyDeducted);
          if (prepared.length && !sameCustomer(prepared[0].doc, doc)) conflict('กรุณาเลือกรับเงินจากลูกค้ารายเดียวกัน');
          prepared.push({ doc, amount, whtDeducted, whtCertNo, retentionDeducted, penaltyDeducted });
        }

        if (createReceipt) {
          const first = prepared[0].doc;
          const docNumbers = prepared.map((p) => p.doc.doc_number).join(', ');
          let sumPreVat = 0;
          let sumVat = 0;
          let sumGrand = 0;
          let sumWht = 0;
          let sumRet = 0;
          let sumPen = 0;
          let sumAmt = 0;

          for (const p of prepared) {
            const ratio = p.doc.net_receivable > 0 ? clamp(p.amount / p.doc.net_receivable, 0, 1) : 1;
            sumPreVat = round2(sumPreVat + round2(p.doc.price_before_vat * ratio));
            sumVat = round2(sumVat + round2(p.doc.vat_amount * ratio));
            sumGrand = round2(sumGrand + round2(p.doc.grand_total * ratio));
            sumWht = round2(sumWht + (p.whtDeducted > 0 ? p.whtDeducted : round2(p.doc.wht_amount * ratio)));
            sumRet = round2(sumRet + (p.retentionDeducted > 0 ? p.retentionDeducted : round2(p.doc.retention_amount * ratio)));
            sumPen = round2(sumPen + (p.penaltyDeducted > 0 ? p.penaltyDeducted : round2(p.doc.penalty_amount * ratio)));
            sumAmt = round2(sumAmt + p.amount);
          }

          const existingDraftRc = receiptDraft(db, prepared.map(p => p.doc), draftReceiptId);
          const batchWhtRate = sumWht > 0 && sumPreVat > 0 ? round2((sumWht / sumPreVat) * 100) : first.wht_rate;
          const batchSubject = `รับชำระรวม ${prepared.length} เอกสาร (${docNumbers})`;
          const batchNotes = notes || `รับชำระรวม (${paymentMethod}) ${referenceNo}`.trim();

          if (existingDraftRc) {
            db.prepare(
              `UPDATE sale_documents
               SET doc_date = ?, due_date = ?, status = 'รับชำระครบแล้ว',
                   source_doc_id = ?, reference_no = ?, subject = ?,
                   subtotal = ?, after_discount = ?, price_before_vat = ?, vat_amount = ?, grand_total = ?,
                   wht_rate = ?, wht_amount = ?, retention_rate = 0, retention_amount = ?, penalty_amount = ?,
                   net_receivable = ?, paid_amount = ?, balance_due = 0, notes = ?,
                   updated_at = datetime('now', 'localtime')
               WHERE id = ?`
            ).run(
              paymentDate,
              paymentDate,
              first.id,
              docNumbers,
              batchSubject,
              sumPreVat,
              sumPreVat,
              sumPreVat,
              sumVat,
              sumGrand,
              batchWhtRate,
              sumWht,
              sumRet,
              sumPen,
              sumAmt,
              sumAmt,
              batchNotes,
              existingDraftRc.id
            );
            db.prepare(`DELETE FROM sale_document_items WHERE doc_id = ?`).run(existingDraftRc.id);
            receiptDocId = existingDraftRc.id;
          } else {
            const rcNumber = generateNextSaleNumber('RC', paymentDate);
            const rcIns = db
              .prepare(
                `INSERT INTO sale_documents (
                  doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
                  partner_id, customer_name, customer_tax_id, customer_branch, customer_address,
                  customer_contact, customer_phone, customer_email,
                  contract_id, installment_id, source_doc_id, reference_no, subject,
                  vat_mode, vat_rate, subtotal, discount_type, discount_value, discount_amount,
                  after_discount, price_before_vat, vat_amount, grand_total,
                  wht_rate, wht_amount, retention_rate, retention_amount, penalty_amount,
                  net_receivable, paid_amount, balance_due, total_cost, gross_profit, margin_percent,
                  salesperson_id, approver_id, terms_text, notes, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .run(
                'RC',
                rcNumber,
                paymentDate,
                paymentDate,
                0,
                'รับชำระครบแล้ว',
                first.partner_id,
                first.customer_name,
                first.customer_tax_id,
                first.customer_branch,
                first.customer_address,
                first.customer_contact,
                first.customer_phone,
                first.customer_email,
                first.contract_id,
                null,
                first.id,
                docNumbers,
                batchSubject,
                first.vat_mode,
                first.vat_rate,
                sumPreVat,
                'amount',
                0,
                0,
                sumPreVat,
                sumPreVat,
                sumVat,
                sumGrand,
                batchWhtRate,
                sumWht,
                0,
                sumRet,
                sumPen,
                sumAmt,
                sumAmt,
                0,
                0,
                0,
                0,
                first.salesperson_id,
                first.approver_id,
                '',
                batchNotes,
                req.user.id
              );
            receiptDocId = Number(rcIns.lastInsertRowid);
          }

          const insRcItem = db.prepare(
            `INSERT INTO sale_document_items (
              doc_id, line_no, product_id, sku, item_name, description,
              qty, unit, unit_price, discount_amount, line_total, cost_unit, cost_total, is_vat_exempt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          );
          prepared.forEach((p, idx) => {
            const ratio = p.doc.net_receivable > 0 ? clamp(p.amount / p.doc.net_receivable, 0, 1) : 1;
            const linePreVat = round2(p.doc.price_before_vat * ratio);
            insRcItem.run(
              receiptDocId,
              idx + 1,
              null,
              p.doc.doc_number,
              `รับชำระตามเอกสาร ${p.doc.doc_number}`,
              p.whtDeducted > 0
                ? `หัก ณ ที่จ่าย ฿${p.whtDeducted.toFixed(2)}${p.whtCertNo ? ` (เลขที่ ${p.whtCertNo})` : ''}`
                : '',
              1,
              'บิล',
              linePreVat,
              0,
              linePreVat,
              0,
              0,
              p.doc.vat_mode === 'none' ? 1 : 0
            );
          });
        }

        if (receiptDocId) carrySalePartner(receiptDocId, prepared[0].doc);
        const insPay = db.prepare(
          `INSERT INTO sale_payments (
            doc_id, receipt_doc_id, payment_date, amount,
            wht_deducted, wht_cert_no, retention_deducted, penalty_deducted,
            payment_method, bank_name, reference_no, notes, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        for (const p of prepared) {
          const payRes = insPay.run(
            p.doc.id,
            receiptDocId,
            paymentDate,
            p.amount,
            p.whtDeducted,
            p.whtCertNo,
            p.retentionDeducted,
            p.penaltyDeducted,
            paymentMethod,
            bankName,
            referenceNo,
            notes,
            req.user.id
          );
          const payId = Number(payRes.lastInsertRowid);
          const updatedDoc = recomputeDocPaymentState(p.doc.id);
          if (updatedDoc && (updatedDoc.contract_id || updatedDoc.installment_id)) {
            syncContractAndInstallment(updatedDoc.contract_id, updatedDoc.installment_id, {
              billed: true,
              paid: updatedDoc.balance_due <= 0.009,
              paymentDate
            });
          }
          autoPostSalePayment(payId, req.user);
          updatedIds.push(p.doc.id);
        }
      });

      const receipt = receiptDocId ? buildSaleDocumentDetail(receiptDocId, req.user) : null;
      const totalAmt = round2(prepared.reduce((s, p) => s + p.amount, 0));
      logActivity(
        req.user,
        'BATCH_PAYMENT',
        'sale_documents',
        updatedIds[0],
        `รับชำระรวม ${prepared.length} บิล ยอดสุทธิ ${totalAmt} บาท${receipt ? ` (ออก ${receipt.doc_number})` : ''}`,
        req
      );
      res.status(201).json({
        receipt,
        count: prepared.length,
        total_amount: totalAmt,
        doc_ids: updatedIds
      });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/sale/billing-notes/consolidate', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const rawIds = Array.isArray(b.doc_ids) ? b.doc_ids : [];
      const docIds = [...new Set(rawIds.map((x) => parseInt(x, 10)).filter((n) => Number.isFinite(n) && n > 0))];
      if (docIds.length === 0) {
        return res.status(400).json({ error: 'กรุณาเลือกใบแจ้งหนี้ (IV) อย่างน้อย 1 รายการ' });
      }
      const docDate = String(b.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);
      const dueDate = String(b.due_date || '').trim() || addDaysYmd(docDate, 30);
      const notes = String(b.notes || '').trim();

      const createdId = withImmediateTx(() => {
        const docs = [];
        for (const docId of docIds) {
          const d = db.prepare(`SELECT * FROM ${displayedDocuments(db)} WHERE id = ?`).get(docId);
          if (!d) {
            const err = new Error(`ไม่พบเอกสาร #${docId}`);
            err.statusCode = 404;
            throw err;
          }
          if (d.status === 'ยกเลิก') {
            const err = new Error(`เอกสาร ${d.doc_number} ยกเลิกแล้ว ไม่สามารถนำมาวางบิลได้`);
            err.statusCode = 409;
            throw err;
          }
          if (!['IV', 'TX'].includes(d.doc_type)) {
            const err = new Error(`เอกสาร ${d.doc_number} ไม่ใช่ใบแจ้งหนี้/ใบกำกับภาษี (IV/TX)`);
            err.statusCode = 400;
            throw err;
          }
          if (round2(d.balance_due) <= 0.009) {
            const err = new Error(`เอกสาร ${d.doc_number} ไม่มียอดค้างชำระสำหรับวางบิล`);
            err.statusCode = 409;
            throw err;
          }
          if (d.status === 'ร่าง' || activeBillingNote(db, d.id)) conflict('ใบแจ้งหนี้เป็นร่างหรือมีใบวางบิลที่ยังไม่ยกเลิก');
          docs.push(d);
        }

        const first = docs[0];
        for (const d of docs) {
          if (!sameCustomer(first, d)) {
            const err = new Error('กรุณาเลือกใบแจ้งหนี้ของลูกค้ารายเดียวกันเพื่อรวมวางบิล');
            err.statusCode = 400;
            throw err;
          }
        }

        const blNumber = generateNextDocSequence('BL', docDate);
        const docNumbers = docs.map((d) => d.doc_number).join(', ');
        const sumPreVat = round2(docs.reduce((s, d) => s + Number(d.price_before_vat || 0), 0));
        const sumVat = round2(docs.reduce((s, d) => s + Number(d.vat_amount || 0), 0));
        const sumGrand = round2(docs.reduce((s, d) => s + Number(d.grand_total || 0), 0));
        const sumWht = round2(docs.reduce((s, d) => s + Number(d.wht_amount || 0), 0));
        const sumRet = round2(docs.reduce((s, d) => s + Number(d.retention_amount || 0), 0));
        const sumPen = round2(docs.reduce((s, d) => s + Number(d.penalty_amount || 0), 0));
        const sumBalance = round2(docs.reduce((s, d) => s + Number(d.balance_due || 0), 0));
        const subject = String(b.subject || '').trim() || `วางบิลรวม ${docs.length} เอกสาร (${docNumbers})`;

        const creditDays =
          b.credit_days !== undefined && b.credit_days !== ''
            ? Number(b.credit_days) || 0
            : (first.credit_days ?? 30);
        const referenceNo = String(b.reference_no || '').trim() || docNumbers;
        const salespersonId = b.salesperson_id
          ? parseInt(b.salesperson_id, 10) || first.salesperson_id
          : first.salesperson_id;
        const approverId = b.approver_id
          ? parseInt(b.approver_id, 10) || first.approver_id
          : first.approver_id;
        const termsText =
          b.terms_text !== undefined ? String(b.terms_text || '').trim() : (first.terms_text || '');

        const ins = db
          .prepare(
            `INSERT INTO sale_documents (
              doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
              partner_id, customer_name, customer_tax_id, customer_branch, customer_address,
              customer_contact, customer_phone, customer_email,
              contract_id, installment_id, project_id, source_doc_id, is_cash_sale, reference_no, subject,
              vat_mode, vat_rate, subtotal, discount_type, discount_value, discount_amount,
              after_discount, price_before_vat, vat_amount, grand_total,
              wht_rate, wht_amount, retention_rate, retention_amount, penalty_amount,
              net_receivable, paid_amount, balance_due, total_cost, gross_profit, margin_percent,
              salesperson_id, approver_id, terms_text, notes, internal_notes, created_by
            ) VALUES (?, ?, ?, ?, ?, 'รอรับชำระ', 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'amount', 0, 0, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?, ?, ?, '[CONSOLIDATED_BL]', ?)`
          )
          .run(
            'BL',
            blNumber,
            docDate,
            dueDate,
            creditDays,
            first.partner_id,
            first.customer_name,
            first.customer_tax_id,
            first.customer_branch,
            first.customer_address,
            first.customer_contact,
            first.customer_phone,
            first.customer_email,
            first.contract_id,
            null,
            first.project_id || null,
            first.id,
            referenceNo,
            subject,
            first.vat_mode || 'exclusive',
            first.vat_rate ?? 7,
            sumPreVat,
            sumPreVat,
            sumPreVat,
            sumVat,
            sumGrand,
            first.wht_rate || 0,
            sumWht,
            sumRet,
            sumPen,
            sumBalance,
            salespersonId,
            approverId,
            termsText,
            notes || `รวมวางบิลเอกสาร ${docNumbers}`,
            req.user.id
          );

        const blId = Number(ins.lastInsertRowid);
        carrySalePartner(blId, first);
        const insItem = db.prepare(
          `INSERT INTO sale_document_items (
            doc_id, line_no, product_id, sku, item_name, description,
            qty, unit, unit_price, discount_amount, line_total, cost_unit, cost_total, is_vat_exempt, source_item_id
          ) VALUES (?, ?, NULL, ?, ?, ?, 1, 'บิล', ?, 0, ?, 0, 0, ?, ?)`
        );
        docs.forEach((d, idx) => {
          const itemAmt = round2(d.balance_due);
          const descParts = [
            `ลงวันที่ ${d.doc_date}`,
            d.due_date ? `ครบกำหนด ${d.due_date}` : '',
            d.subject ? d.subject : ''
          ].filter(Boolean);
          insItem.run(
            blId,
            idx + 1,
            d.doc_number,
            `${d.doc_type === 'TX' ? 'ใบกำกับภาษี / ใบแจ้งหนี้' : 'ใบแจ้งหนี้'} เลขที่ ${d.doc_number}`,
            descParts.join(' • '),
            itemAmt,
            itemAmt,
            d.vat_mode === 'none' ? 1 : 0,
            d.id
          );
        });

        return blId;
      });

      const created = buildSaleDocumentDetail(createdId, req.user);
      logActivity(
        req.user,
        'CONSOLIDATE_BL',
        'sale_documents',
        createdId,
        `สร้างใบวางบิลรวม ${created.doc_number} (${docIds.length} เอกสาร)`,
        req
      );
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  function approveSaleDocumentInternal({ id, approverIdInput = null, actor }) {
    const ex = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!ex) {
      const err = new Error('ไม่พบเอกสารขาย');
      err.statusCode = 404;
      throw err;
    }
    if (ex.status === 'ยกเลิก') {
      const err = new Error('เอกสารที่ยกเลิกแล้วไม่สามารถอนุมัติได้');
      err.statusCode = 409;
      throw err;
    }
    if (ex.doc_type === 'RC' && ex.source_doc_id) conflict('กรุณารับชำระผ่านบิลต้นทางเพื่อออกใบเสร็จ');
    if (ex.approved_at || ex.approval_status === 'approved') {
      const err = new Error(`เอกสาร ${ex.doc_number} อนุมัติไปแล้ว`);
      err.statusCode = 409;
      throw err;
    }
    assertPeriodOpen(ex.doc_date);

    const approverId = approverIdInput ? parseInt(approverIdInput, 10) : ex.approver_id;
    let sigSnapshot = ex.signed_signature_snapshot || '';
    if (!sigSnapshot && approverId) {
      const emp =
        db.prepare(`SELECT signature_data FROM sale_employees WHERE id = ?`).get(approverId) ||
        db.prepare(`SELECT signature_data FROM employees WHERE id = ?`).get(approverId);
      if (emp?.signature_data) sigSnapshot = emp.signature_data;
    }

    const approvedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const items = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(id);
    const verifyHash = computeSaleVerifyHash(
      { ...ex, approver_id: approverId, approved_at: approvedAt, signed_signature_snapshot: sigSnapshot },
      items
    );

    let nextStatus = ex.status;
    if (ex.doc_type === 'QT') nextStatus = 'อนุมัติแล้ว';
    else if (ex.doc_type === 'SO') nextStatus = 'อนุมัติ/กำลังดำเนินการ';
    else if (ex.doc_type === 'RC') nextStatus = 'รับชำระครบแล้ว';
    else if (ex.status === 'ร่าง' || ex.status === 'รออนุมัติ') nextStatus = 'รอรับชำระ';

    withImmediateTx(() => {
      db.prepare(
        `UPDATE sale_documents
         SET approver_id = ?, approved_at = ?, approved_by_user_id = ?,
             signed_signature_snapshot = ?, verify_hash = ?, status = ?,
             approval_status = 'approved', rejection_reason = '',
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(approverId || null, approvedAt, actor?.id || null, sigSnapshot, verifyHash, nextStatus, id);

      if (['BL', 'IV', 'TX'].includes(ex.doc_type) && (ex.contract_id || ex.installment_id)) {
        syncContractAndInstallment(ex.contract_id, ex.installment_id, { billed: true });
      }
      if (['BL', 'IV', 'TX'].includes(ex.doc_type) && ex.project_id && Number(ex.retention_amount) > 0) {
        recordProjectRetentionIfNeeded(ex.project_id, id, ex.retention_amount, ex.doc_date, `หักประกันผลงาน ${ex.doc_number}`, actor?.id || null);
      }
      syncSaleStock(db, id, actor);
      autoPostSaleDocument(id, actor);
    });
    return ex;
  }

  app.post('/api/sale/documents/:id/approve', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!req.user.permissions?.can_approve && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'สิทธิ์ของคุณไม่สามารถลงนามอนุมัติเอกสารได้ (ต้องมีสิทธิ์ can_approve)' });
    }
    try {
      const ex = approveSaleDocumentInternal({ id, approverIdInput: req.body?.approver_id, actor: req.user });
      logActivity(req.user, 'APPROVE', 'sale_documents', id, `อนุมัติเอกสาร ${ex.doc_number}`, req);
      res.json({ data: buildSaleDocumentDetail(id, req.user) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  registerApprovalHandlers({
    sale: {
      approve: async ({ docId, actor, tgLabel }) => {
        const ex = approveSaleDocumentInternal({ id: docId, actor });
        logActivity(actor, 'APPROVE', 'sale_documents', docId, `อนุมัติเอกสาร ${ex.doc_number} ผ่าน Telegram (${tgLabel})`);
        return { toast: `✅ อนุมัติ ${ex.doc_number} เรียบร้อยแล้ว` };
      },
      reject: async ({ docId, actor, tgLabel }) => {
        const ex = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(docId);
        if (!ex) throw new Error('ไม่พบเอกสารขาย');
        if (['ยกเลิก', 'แปลงเอกสารแล้ว', 'รับชำระครบแล้ว', 'รับชำระบางส่วน'].includes(ex.status)) {
          throw new Error(`เอกสารสถานะ "${ex.status}" ไม่สามารถส่งกลับแก้ไขได้`);
        }
        const reason = `ส่งกลับแก้ไขผ่าน Telegram (${tgLabel})`;
        db.prepare(
          `UPDATE sale_documents SET status = 'ส่งกลับแก้ไข', approval_status = 'rejected', rejection_reason = ?, approved_at = '', updated_at = datetime('now', 'localtime') WHERE id = ?`
        ).run(reason, docId);
        logActivity(actor, 'REJECT', 'sale_documents', docId, `ส่งกลับแก้ไข ${ex.doc_number} ผ่าน Telegram (${tgLabel})`);
        return { toast: `❌ ส่งกลับแก้ไข ${ex.doc_number} แล้ว` };
      }
    }
  });

  app.post('/api/sale/documents/:id/convert', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const targetType = String(req.body?.target_type || '').toUpperCase();
      const docDate = String(req.body?.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);

      let srcDocNumber = '';
      const newId = withImmediateTx(() => {
        const src = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
        if (!src) {
          const err = new Error('ไม่พบเอกสารต้นทาง');
          err.statusCode = 404;
          throw err;
        }
        srcDocNumber = src.doc_number;
        if (src.status === 'ร่าง') conflict('กรุณาออกเอกสารให้เรียบร้อยก่อนแปลง');
        if (['IV','BL','TX'].includes(src.doc_type)) checkCollection(db, src);
        if (targetType === 'CN' && db.prepare("SELECT 1 FROM sale_documents WHERE source_doc_id=? AND doc_type='CN' AND status!='ยกเลิก'").get(id)) {
          conflict('เอกสารนี้มีใบลดหนี้เต็มจำนวนแล้ว');
        }
        if (targetType === 'TX' && src.doc_type === 'IV' && src.balance_due <= 0.009) conflict('ใบแจ้งหนี้นี้ปิดยอดแล้ว');
        if (src.status === 'ยกเลิก') {
          const err = new Error('เอกสารที่ยกเลิกแล้วไม่สามารถแปลงเป็นเอกสารอื่นได้');
          err.statusCode = 409;
          throw err;
        }
        if (src.doc_type === 'QT' && src.approval_status !== 'approved' && src.status !== 'อนุมัติแล้ว') {
          const err = new Error('ใบเสนอราคา (QT) ต้องผ่านการอนุมัติ (Approved) ก่อนจึงจะแปลงเป็นเอกสารขั้นถัดไปได้');
          err.statusCode = 409;
          throw err;
        }

        const allowedTargets = CONVERSION_MAP[src.doc_type];
        if (!allowedTargets || !allowedTargets.has(targetType)) {
          const err = new Error(`ไม่สามารถแปลง ${src.doc_type} เป็น ${targetType} ได้`);
          err.statusCode = 400;
          throw err;
        }

        if (['QT', 'SO'].includes(src.doc_type) && targetType !== 'SO') {
          const hasSchedules = db.prepare(`SELECT 1 FROM sale_document_schedules WHERE doc_id = ? LIMIT 1`).get(id);
          if (hasSchedules) {
            const err = new Error('เอกสารนี้มีการแบ่งงวดชำระ/รายเดือน กรุณาออกบิลทีละงวดผ่านปุ่ม "งวดชำระ" (หรือแปลงเป็น SO ก่อน)');
            err.statusCode = 409;
            throw err;
          }
        }
        if (['QT', 'SO'].includes(src.doc_type)) {
          const root = src.doc_type === 'QT' ? src.id : src.source_doc_id || src.id;
          const billed = db.prepare(`SELECT 1 FROM sale_documents b
            WHERE b.status!='ยกเลิก' AND b.doc_type IN ('BL','IV','TX','RC')
            AND (b.source_doc_id=? OR b.sales_order_id=? OR b.source_doc_id IN
              (SELECT id FROM sale_documents WHERE doc_type='SO' AND source_doc_id=? AND status!='ยกเลิก'))`).get(root, src.id, root);
          if (billed) conflict('มีการออกบิลจากใบเสนอราคาหรือใบสั่งขายชุดนี้แล้ว');
        }
        if (src.doc_type === 'QT') {
          if (targetType === 'SO') {
            const existingSo = db
              .prepare(`SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND doc_type = 'SO' AND status != 'ยกเลิก' LIMIT 1`)
              .get(id);
            if (existingSo) {
              const err = new Error(`ใบเสนอราคานี้ถูกแปลงเป็นสัญญา/ใบสั่งขาย (${existingSo.doc_number}) ไปแล้ว`);
              err.statusCode = 409;
              throw err;
            }
          } else {
            const existingChild = db
              .prepare(`SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND doc_type IN ('BL', 'IV', 'TX', 'RC') AND status != 'ยกเลิก' LIMIT 1`)
              .get(id);
            if (existingChild) {
              const err = new Error(`ใบเสนอราคานี้ถูกแปลงเป็นเอกสาร (${existingChild.doc_number}) ไปแล้ว`);
              err.statusCode = 409;
              throw err;
            }
          }
        }
        if (src.doc_type === 'SO') {
          const existingSoChild = db
            .prepare(`SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND doc_type IN ('BL', 'IV', 'TX', 'RC') AND status != 'ยกเลิก' LIMIT 1`)
            .get(id);
          if (src.status === 'แปลงเอกสารแล้ว' || existingSoChild) {
            const err = new Error(
              existingSoChild
                ? `ใบสั่งขายนี้ถูกแปลงเป็นเอกสาร (${existingSoChild.doc_number}) ไปแล้ว`
                : 'ใบสั่งขายนี้ถูกแปลงเป็นเอกสารอื่นไปแล้ว'
            );
            err.statusCode = 409;
            throw err;
          }
        }
        if (src.doc_type === 'BL' && src.internal_notes === '[CONSOLIDATED_BL]' && ['IV', 'TX'].includes(targetType)) {
          const err = new Error('ใบวางบิลรวมนี้รวบรวมจากใบแจ้งหนี้ที่มีอยู่แล้ว ไม่สามารถออกใบแจ้งหนี้ซ้ำได้');
          err.statusCode = 409;
          throw err;
        }
        if (src.doc_type === 'BL' && src.status === 'ออกใบแจ้งหนี้แล้ว' && ['IV', 'TX', 'RC'].includes(targetType)) {
          const err = new Error('ใบวางบิลนี้ออกใบแจ้งหนี้/ใบกำกับภาษีไปแล้ว');
          err.statusCode = 409;
          throw err;
        }
        if (src.doc_type === 'IV' && targetType === 'TX') {
          if (Number(src.paid_amount) > 0) {
            const err = new Error('ใบแจ้งหนี้นี้รับชำระเงินแล้ว กรุณาออกใบเสร็จรับเงิน (RC) แทนการตั้งหนี้ซ้ำ');
            err.statusCode = 409;
            throw err;
          }
          const existingTx = db
            .prepare(`SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND doc_type = 'TX' AND status != 'ยกเลิก' LIMIT 1`)
            .get(id);
          if (existingTx) {
            const err = new Error(`ใบแจ้งหนีนี้ออกใบกำกับภาษี (${existingTx.doc_number}) ไปแล้ว`);
            err.statusCode = 409;
            throw err;
          }
        }
        if (['BL', 'IV', 'TX'].includes(src.doc_type) && targetType === 'RC') {
          if (round2(src.balance_due) <= 0.009 || src.status === 'รับชำระครบแล้ว') {
            const err = new Error(`เอกสาร ${src.doc_number} รับชำระครบถ้วนแล้ว`);
            err.statusCode = 409;
            throw err;
          }
          if (src.doc_type === 'TX') {
            const existingDraftRc = db
              .prepare(`SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND doc_type = 'RC' AND status = 'ร่าง' LIMIT 1`)
              .get(id);
            if (existingDraftRc) {
              const err = new Error(`ใบกำกับภาษีนี้ถูกส่งไปรอออกใบเสร็จรับเงิน (${existingDraftRc.doc_number}) แล้ว`);
              err.statusCode = 409;
              throw err;
            }
          }
        }

        const creditDays = src.credit_days ?? 30;
        const dueDate = String(req.body?.due_date || '').trim() || addDaysYmd(docDate, creditDays);
        const srcItems = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(id);
        const isCashSale = ['QT','SO'].includes(src.doc_type) && targetType === 'RC' ? 1 : 0;
        const isTxToDraftRc = src.doc_type === 'TX' && targetType === 'RC';
        const settleSourceAsPayment = ['BL', 'IV'].includes(src.doc_type) && targetType === 'RC';
        const settleAmount = settleSourceAsPayment ? round2(src.balance_due) : round2(src.net_receivable);
        const status =
          targetType === 'SO'
            ? 'อนุมัติ/กำลังดำเนินการ'
            : isTxToDraftRc
              ? 'ร่าง'
              : targetType === 'RC'
                ? 'รับชำระครบแล้ว'
                : targetType === 'CN' || targetType === 'DN'
                  ? 'ออกเอกสารแล้ว'
                  : 'รอรับชำระ';
        const balanceDue = isTxToDraftRc
          ? round2(src.balance_due)
          : ['SO', 'RC', 'CN'].includes(targetType)
            ? 0
            : round2(src.net_receivable);
        const paidAmount = targetType === 'RC' && !isTxToDraftRc ? settleAmount : 0;
        const nextSalesOrderId = src.doc_type === 'SO' ? src.id : src.sales_order_id || null;
        const docNumber = generateNextDocSequence(targetType, docDate);
        const ins = db
          .prepare(
            `INSERT INTO sale_documents (
              doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
              partner_id, customer_name, customer_tax_id, customer_branch, customer_address,
              customer_contact, customer_phone, customer_email,
              contract_id, installment_id, project_id, sales_order_id, source_doc_id, is_cash_sale, reference_no, subject,
              vat_mode, vat_rate, subtotal, discount_type, discount_value, discount_amount,
              after_discount, price_before_vat, vat_amount, grand_total,
              wht_rate, wht_amount, retention_rate, retention_amount, penalty_amount,
              net_receivable, paid_amount, balance_due, total_cost, gross_profit, margin_percent,
              billing_mode, contract_months, billing_cycle, rental_start_date, rental_end_date, monthly_subtotal, onetime_subtotal,
              salesperson_id, approver_id, terms_text, notes, internal_notes, reason_text, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            targetType,
            docNumber,
            docDate,
            dueDate,
            creditDays,
            status,
            src.partner_id,
            src.customer_name,
            src.customer_tax_id,
            src.customer_branch,
            src.customer_address,
            src.customer_contact,
            src.customer_phone,
            src.customer_email,
            src.contract_id,
            src.installment_id,
            src.project_id || null,
            nextSalesOrderId,
            src.id,
            isCashSale,
            src.doc_number,
            src.subject,
            src.vat_mode,
            src.vat_rate,
            src.subtotal,
            src.discount_type,
            src.discount_value,
            src.discount_amount,
            src.after_discount,
            src.price_before_vat,
            src.vat_amount,
            src.grand_total,
            src.wht_rate,
            src.wht_amount,
            src.retention_rate,
            src.retention_amount,
            src.penalty_amount,
            src.net_receivable,
            paidAmount,
            balanceDue,
            src.total_cost,
            src.gross_profit,
            src.margin_percent,
            src.billing_mode || 'standard',
            src.contract_months || 1,
            src.billing_cycle || 'monthly',
            src.rental_start_date || '',
            src.rental_end_date || '',
            src.monthly_subtotal || 0,
            src.onetime_subtotal || 0,
            src.salesperson_id,
            src.approver_id,
            src.terms_text,
            src.notes,
            src.internal_notes,
            String(req.body?.reason_text || '').trim(),
            req.user.id
          );

        const createdDocId = Number(ins.lastInsertRowid);
        carrySalePartner(createdDocId, src);
        const insItem = db.prepare(
          `INSERT INTO sale_document_items (
            doc_id, line_no, product_id, sku, item_name, description,
            qty, unit, unit_price, charge_type, period_count, discount_amount, line_total, cost_unit, cost_total, is_vat_exempt,
            cost_code_id, source_item_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of srcItems) {
          insItem.run(
            createdDocId,
            it.line_no,
            it.product_id,
            it.sku,
            it.item_name,
            it.description,
            it.qty,
            it.unit,
            it.unit_price,
            it.charge_type || 'one_time',
            it.period_count || 1,
            it.discount_amount,
            it.line_total,
            it.cost_unit,
            it.cost_total,
            it.is_vat_exempt,
            it.cost_code_id || null,
            it.id
          );
        }

        if (targetType === 'SO') {
          copyDocumentSchedules(src.id, createdDocId);
        }

        if (src.doc_type === 'QT') {
          db.prepare(
            `UPDATE sale_documents SET status = 'แปลงเอกสารแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`
          ).run(src.id);
        } else if (src.doc_type === 'SO' && ['BL', 'IV', 'TX', 'RC'].includes(targetType)) {
          db.prepare(
            `UPDATE sale_documents SET status = 'แปลงเอกสารแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`
          ).run(src.id);
        } else if (src.doc_type === 'BL' && ['IV', 'TX'].includes(targetType)) {
          db.prepare(
            `UPDATE sale_documents SET status = 'ออกใบแจ้งหนี้แล้ว', updated_at = datetime('now', 'localtime') WHERE id = ? AND status IN ('ร่าง', 'รอรับชำระ')`
          ).run(src.id);
        }

        if (settleSourceAsPayment) {
          const payIns = db.prepare(
            `INSERT INTO sale_payments (
              doc_id, receipt_doc_id, payment_date, amount,
              wht_deducted, wht_cert_no, retention_deducted, penalty_deducted,
              payment_method, bank_name, reference_no, notes, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            src.id,
            createdDocId,
            docDate,
            settleAmount,
            0,
            '',
            0,
            0,
            'โอนเงินธนาคาร',
            '',
            docNumber,
            `ออกใบเสร็จรับเงิน ${docNumber}`,
            req.user.id
          );
          const payId = Number(payIns.lastInsertRowid);
          const updatedSrc = recomputeDocPaymentState(src.id);
          if (updatedSrc && (updatedSrc.contract_id || updatedSrc.installment_id)) {
            syncContractAndInstallment(updatedSrc.contract_id, updatedSrc.installment_id, {
              billed: true,
              paid: updatedSrc.balance_due <= 0.009,
              paymentDate: docDate
            });
          }
          autoPostSalePayment(payId, req.user);
        } else if (targetType === 'CN' && ['IV', 'TX', 'BL'].includes(src.doc_type)) {
          const nextBal = round2(Math.max(0, Number(src.balance_due || 0) - Number(src.net_receivable || 0)));
          const nextStatus = nextBal <= 0.009 ? 'ปิดยอดด้วยใบลดหนี้' : src.status;
          db.prepare(
            `UPDATE sale_documents SET balance_due = ?, status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
          ).run(nextBal, nextStatus, src.id);
        }

        if (['BL', 'IV', 'TX'].includes(targetType) && (src.contract_id || src.installment_id)) {
          syncContractAndInstallment(src.contract_id, src.installment_id, { billed: true });
        }
        if (!['IV', 'BL'].includes(src.doc_type) && ['BL', 'IV', 'TX'].includes(targetType) && src.project_id && Number(src.retention_amount) > 0) {
          recordProjectRetentionIfNeeded(src.project_id, createdDocId, src.retention_amount, docDate, `หักประกันผลงาน ${docNumber}`, req.user.id);
        }

        syncSaleStock(db, createdDocId, req.user);
        autoPostSaleDocument(createdDocId, req.user);

        return createdDocId;
      });

      const created = buildSaleDocumentDetail(newId, req.user);
      logActivity(
        req.user,
        'CONVERT',
        'sale_documents',
        newId,
        `แปลงเอกสาร ${srcDocNumber} → ${created.doc_number}`,
        req
      );
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/sale/documents/:id/schedules/:scheduleId/bill', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const scheduleId = parseInt(req.params.scheduleId, 10);
      const src = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
      if (!src) return res.status(404).json({ error: 'ไม่พบเอกสารต้นทาง' });
      if (src.status === 'ยกเลิก') {
        return res.status(409).json({ error: 'เอกสารที่ยกเลิกแล้วไม่สามารถออกบิลรายงวดได้' });
      }
      if (src.doc_type !== 'SO') {
        return res.status(409).json({
          error:
            src.doc_type === 'QT'
              ? 'กรุณาแปลงใบเสนอราคา (QT) เป็นสัญญาจ้าง / ใบสั่งขาย (SO) ก่อนออกบิลรายงวด'
              : 'ออกบิลรายงวดได้เฉพาะจากสัญญาจ้าง / ใบสั่งขาย (SO) เท่านั้น'
        });
      }

      const schedule = db
        .prepare(`SELECT * FROM sale_document_schedules WHERE id = ? AND doc_id = ?`)
        .get(scheduleId, id);
      if (!schedule) return res.status(404).json({ error: 'ไม่พบงวดชำระที่ระบุ' });
      if (schedule.status !== 'pending' || schedule.billed_doc_id) {
        return res.status(409).json({ error: 'งวดนี้ถูกออกเอกสารไปแล้ว' });
      }

      const targetType = String(req.body?.target_type || 'BL').toUpperCase();
      if (!['BL', 'IV', 'TX', 'RC'].includes(targetType)) {
        return res.status(400).json({ error: 'ประเภทเอกสารปลายทางไม่ถูกต้อง (รองรับ BL, IV, TX, RC)' });
      }

      const docDate = String(req.body?.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);
      const creditDays = src.credit_days ?? 30;
      const dueDate = String(req.body?.due_date || schedule.due_date || '').trim() || addDaysYmd(docDate, creditDays);
      const vatMode = VALID_VAT_MODES.has(src.vat_mode) ? src.vat_mode : 'exclusive';
      const vatRate = vatMode === 'none' ? 0 : Math.max(0, Number(src.vat_rate ?? 7) || 0);
      const schedGrand = round2(schedule.amount || 0);
      const unitPrice =
        vatMode === 'exclusive' && vatRate > 0 ? round2(schedGrand / (1 + vatRate / 100)) : schedGrand;
      const whtRate = clamp(Number(schedule.wht_rate ?? src.wht_rate ?? 0) || 0, 0, 35);

      const itemLine = {
        item_name: `${schedule.title} (อ้างอิง ${src.doc_number})`,
        description: src.subject || '',
        qty: 1,
        unit: 'งวด',
        unit_price: unitPrice,
        discount_amount: 0,
        cost_unit: 0,
        is_vat_exempt: 0
      };

      const totals = computeSaleTotals(
        {
          billing_mode: 'standard',
          vat_mode: vatMode,
          vat_rate: vatRate,
          discount_type: 'amount',
          discount_value: 0,
          wht_rate: whtRate,
          retention_rate: src.retention_rate || 0,
          penalty_amount: 0
        },
        [itemLine]
      );
      if (vatMode === 'exclusive' && vatRate > 0 && totals.grand_total !== schedGrand) {
        totals.vat_amount = round2(Math.max(0, schedGrand - totals.price_before_vat));
        totals.grand_total = schedGrand;
        totals.net_receivable = round2(
          Math.max(0, schedGrand - totals.wht_amount - totals.retention_amount - totals.penalty_amount)
        );
      }

      const status = targetType === 'RC' ? 'รับชำระครบแล้ว' : 'รอรับชำระ';
      const balanceDue = targetType === 'RC' ? 0 : totals.net_receivable;
      const paidAmount = targetType === 'RC' ? totals.net_receivable : 0;
      const nextSalesOrderId = src.doc_type === 'SO' ? src.id : src.sales_order_id || null;

      const createdDocId = withImmediateTx(() => {
        const docNumber = generateNextDocSequence(targetType, docDate);
        const ins = db
          .prepare(
            `INSERT INTO sale_documents (
              doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
              partner_id, customer_name, customer_tax_id, customer_branch, customer_address,
              customer_contact, customer_phone, customer_email,
              contract_id, installment_id, project_id, sales_order_id, source_doc_id, source_schedule_id, is_cash_sale, reference_no, subject,
              vat_mode, vat_rate, subtotal, discount_type, discount_value, discount_amount,
              after_discount, price_before_vat, vat_amount, grand_total,
              wht_rate, wht_amount, retention_rate, retention_amount, penalty_amount,
              net_receivable, paid_amount, balance_due, total_cost, gross_profit, margin_percent,
              billing_mode, contract_months, billing_cycle,
              salesperson_id, approver_id, terms_text, notes, internal_notes, reason_text, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'standard', 1, 'monthly', ?, ?, ?, ?, ?, '', ?)`
          )
          .run(
            targetType,
            docNumber,
            docDate,
            dueDate,
            creditDays,
            status,
            src.partner_id,
            src.customer_name,
            src.customer_tax_id,
            src.customer_branch,
            src.customer_address,
            src.customer_contact,
            src.customer_phone,
            src.customer_email,
            src.contract_id,
            src.installment_id,
            src.project_id || null,
            nextSalesOrderId,
            src.id,
            schedule.id,
            src.doc_number,
            `${src.subject ? `${src.subject} · ` : ''}${schedule.title}`,
            totals.vat_mode,
            totals.vat_rate,
            totals.subtotal,
            totals.discount_type,
            totals.discount_value,
            totals.discount_amount,
            totals.after_discount,
            totals.price_before_vat,
            totals.vat_amount,
            totals.grand_total,
            totals.wht_rate,
            totals.wht_amount,
            totals.retention_rate,
            totals.retention_amount,
            totals.penalty_amount,
            totals.net_receivable,
            paidAmount,
            balanceDue,
            totals.total_cost,
            totals.gross_profit,
            totals.margin_percent,
            src.salesperson_id,
            src.approver_id,
            src.terms_text,
            src.notes,
            src.internal_notes,
            req.user.id
          );

        const newId = Number(ins.lastInsertRowid);
        carrySalePartner(newId, src);
        if (targetType === 'RC') db.prepare('UPDATE sale_documents SET is_cash_sale=1 WHERE id=?').run(newId);
        const it = totals.items[0];
        db.prepare(
          `INSERT INTO sale_document_items (
            doc_id, line_no, item_name, description, qty, unit, unit_price, charge_type, period_count,
            discount_amount, line_total, cost_unit, cost_total, is_vat_exempt
          ) VALUES (?, 1, ?, ?, ?, ?, ?, 'one_time', 1, 0, ?, 0, 0, 0)`
        ).run(newId, it.item_name, it.description, it.qty, it.unit, it.unit_price, it.line_total);

        db.prepare(
          `UPDATE sale_document_schedules
           SET status = ?, billed_doc_id = ?
           WHERE id = ?`
        ).run(targetType === 'RC' ? 'paid' : 'billed', newId, schedule.id);

        autoPostSaleDocument(newId, req.user);
        return newId;
      });

      const created = buildSaleDocumentDetail(createdDocId, req.user);
      logActivity(
        req.user,
        'BILL_SCHEDULE',
        'sale_documents',
        createdDocId,
        `ออกเอกสารงวดที่ ${schedule.seq_no} จาก ${src.doc_number} → ${created.doc_number}`,
        req
      );
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/sale/documents/:id/payments', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const b = req.body || {};
      const amount = round2(Number(b.amount) || 0);
      const paymentDate = String(b.payment_date || todayYmd()).trim();
      assertPeriodOpen(paymentDate);

      const paymentMethod = String(b.payment_method || 'โอนเงินธนาคาร').trim();
      const bankName = String(b.bank_name || '').trim();
      const referenceNo = String(b.reference_no || '').trim();
      const sharedWhtCertNo = String(b.wht_cert_no || '').trim();
      const notes = String(b.notes || '').trim();
      const whtDeducted = round2(Math.max(0, Number(b.wht_deducted) || 0));
      const whtCertNo = String(b.wht_cert_no || '').trim();
      const retentionDeducted = round2(Math.max(0, Number(b.retention_deducted) || 0));
      const penaltyDeducted = round2(Math.max(0, Number(b.penalty_deducted) || 0));
      const createReceipt = Boolean(b.create_receipt);
      const draftReceiptId = b.draft_receipt_id ? parseInt(b.draft_receipt_id, 10) : null;

      let receiptDocId = null;
      let docNumber = '';

      withImmediateTx(() => {
        const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
        validateSalePaymentAmounts(doc, amount, whtDeducted, retentionDeducted, penaltyDeducted);
        docNumber = doc.doc_number;
        if (createReceipt) {
          const ratio = doc.net_receivable > 0 ? clamp(amount / doc.net_receivable, 0, 1) : 1;
          const rcGrand = round2(doc.grand_total * ratio);
          const rcPreVat = round2(doc.price_before_vat * ratio);
          const rcVat = round2(doc.vat_amount * ratio);
          const rcWht = whtDeducted > 0 ? whtDeducted : round2(doc.wht_amount * ratio);
          const rcRet = retentionDeducted > 0 ? retentionDeducted : round2(doc.retention_amount * ratio);
          const rcPen = penaltyDeducted > 0 ? penaltyDeducted : round2(doc.penalty_amount * ratio);
          const rcNotes = notes || `รับชำระ (${paymentMethod}) ${referenceNo}`.trim();

          const existingDraftRc = receiptDraft(db, [doc], draftReceiptId);

          if (existingDraftRc) {
            db.prepare(
              `UPDATE sale_documents
               SET doc_date = ?, due_date = ?, status = 'รับชำระครบแล้ว',
                   subtotal = ?, after_discount = ?, price_before_vat = ?, vat_amount = ?, grand_total = ?,
                   wht_amount = ?, retention_amount = ?, penalty_amount = ?,
                   net_receivable = ?, paid_amount = ?, balance_due = 0, notes = ?,
                   updated_at = datetime('now', 'localtime')
               WHERE id = ?`
            ).run(
              paymentDate,
              paymentDate,
              rcPreVat,
              rcPreVat,
              rcPreVat,
              rcVat,
              rcGrand,
              rcWht,
              rcRet,
              rcPen,
              amount,
              amount,
              rcNotes,
              existingDraftRc.id
            );
            db.prepare(`DELETE FROM sale_document_items WHERE doc_id = ?`).run(existingDraftRc.id);
            receiptDocId = existingDraftRc.id;
          } else {
            const rcNumber = generateNextSaleNumber('RC', paymentDate);
            const rcIns = db
              .prepare(
                `INSERT INTO sale_documents (
                  doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
                  partner_id, customer_name, customer_tax_id, customer_branch, customer_address,
                  customer_contact, customer_phone, customer_email,
                  contract_id, installment_id, source_doc_id, reference_no, subject,
                  vat_mode, vat_rate, subtotal, discount_type, discount_value, discount_amount,
                  after_discount, price_before_vat, vat_amount, grand_total,
                  wht_rate, wht_amount, retention_rate, retention_amount, penalty_amount,
                  net_receivable, paid_amount, balance_due, total_cost, gross_profit, margin_percent,
                  salesperson_id, approver_id, terms_text, notes, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .run(
                'RC',
                rcNumber,
                paymentDate,
                paymentDate,
                0,
                'รับชำระครบแล้ว',
                doc.partner_id,
                doc.customer_name,
                doc.customer_tax_id,
                doc.customer_branch,
                doc.customer_address,
                doc.customer_contact,
                doc.customer_phone,
                doc.customer_email,
                doc.contract_id,
                doc.installment_id,
                doc.id,
                doc.doc_number,
                doc.subject || `รับชำระตามเอกสาร ${doc.doc_number}`,
                doc.vat_mode,
                doc.vat_rate,
                rcPreVat,
                'amount',
                0,
                0,
                rcPreVat,
                rcPreVat,
                rcVat,
                rcGrand,
                doc.wht_rate,
                rcWht,
                doc.retention_rate,
                rcRet,
                rcPen,
                amount,
                amount,
                0,
                0,
                0,
                0,
                doc.salesperson_id,
                doc.approver_id,
                '',
                rcNotes,
                req.user.id
              );
            receiptDocId = Number(rcIns.lastInsertRowid);
          }

          const srcItems = db
            .prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`)
            .all(doc.id);
          const insRcItem = db.prepare(
            `INSERT INTO sale_document_items (
              doc_id, line_no, product_id, sku, item_name, description,
              qty, unit, unit_price, discount_amount, line_total, cost_unit, cost_total, is_vat_exempt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          );
          if (Math.abs(ratio - 1) < 0.001 && srcItems.length > 0) {
            for (const it of srcItems) {
              insRcItem.run(
                receiptDocId,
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
                it.cost_unit,
                it.cost_total,
                it.is_vat_exempt
              );
            }
          } else {
            insRcItem.run(
              receiptDocId,
              1,
              null,
              '',
              `รับชำระบางส่วนตามเอกสารเลขที่ ${doc.doc_number}`,
              notes,
              1,
              'งวด',
              rcPreVat,
              0,
              rcPreVat,
              0,
              0,
              doc.vat_mode === 'none' ? 1 : 0
            );
          }
        }

        if (receiptDocId) carrySalePartner(receiptDocId, doc);
        const payIns = db
          .prepare(
            `INSERT INTO sale_payments (
              doc_id, receipt_doc_id, payment_date, amount,
              wht_deducted, wht_cert_no, retention_deducted, penalty_deducted,
              payment_method, bank_name, reference_no, notes, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            id,
            receiptDocId,
            paymentDate,
            amount,
            whtDeducted,
            whtCertNo,
            retentionDeducted,
            penaltyDeducted,
            paymentMethod,
            bankName,
            referenceNo,
            notes,
            req.user.id
          );
        const payId = Number(payIns.lastInsertRowid);

        const updatedDoc = recomputeDocPaymentState(id);
        if (updatedDoc && (updatedDoc.contract_id || updatedDoc.installment_id)) {
          const isFullyPaid = updatedDoc.balance_due <= 0.009;
          syncContractAndInstallment(updatedDoc.contract_id, updatedDoc.installment_id, {
            billed: true,
            paid: isFullyPaid,
            paymentDate
          });
        }
        autoPostSalePayment(payId, req.user);
      });

      const detail = buildSaleDocumentDetail(id, req.user);
      const receipt = receiptDocId ? buildSaleDocumentDetail(receiptDocId, req.user) : null;
      logActivity(
        req.user,
        'PAYMENT',
        'sale_documents',
        id,
        `รับชำระเงิน ${docNumber} จำนวน ${amount} บาท${receipt ? ` (ออก ${receipt.doc_number})` : ''}`,
        req
      );
      res.status(201).json({ data: detail, receipt });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.delete('/api/sale/documents/:id/payments/:payId', ...requireSaleDelete, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const payId = parseInt(req.params.payId, 10);
    const pay = db.prepare(`SELECT * FROM sale_payments WHERE id = ? AND doc_id = ?`).get(payId, id);
    if (!pay) return res.status(404).json({ error: 'ไม่พบรายการรับชำระเงิน' });

    try {
      assertPeriodOpen(pay.payment_date);
      withImmediateTx(() => {
        assertUnmatched(db, 'sale_payment', payId);
        if (db.prepare('SELECT 1 FROM sale_documents WHERE id=? AND is_cash_sale=1').get(id)) conflict('กรุณายกเลิกเอกสารขายสด');
        if (pay.receipt_doc_id) conflict('กรุณายกเลิกใบเสร็จที่เชื่อมกับรายการนี้เพื่อย้อนยอดพร้อมกัน');
        voidSourceJournals('sale_payment', payId);
        db.prepare(`DELETE FROM sale_payments WHERE id = ?`).run(payId);
        const updated = recomputeDocPaymentState(id);
        if (updated && (updated.contract_id || updated.installment_id)) {
          syncContractAndInstallment(updated.contract_id, updated.installment_id, { billed: true, paid: false });
        }
      });

      logActivity(req.user, 'DELETE_PAYMENT', 'sale_documents', id, `ลบรายการรับชำระ #${payId}`, req);
      res.json({ data: buildSaleDocumentDetail(id, req.user) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/sale/documents/:id/void', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    if (ex.status === 'ยกเลิก') {
      return res.status(409).json({ error: 'เอกสารนี้ถูกยกเลิกแล้ว' });
    }
    const reason = String(req.body?.reason_text || '').trim();
    if (!reason) {
      return res.status(400).json({ error: 'กรุณาระบุเหตุผลการยกเลิกเอกสาร' });
    }

    try {
      assertPeriodOpen(ex.doc_date);
      withImmediateTx(() => {
        const freshEx = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
        if (!freshEx || freshEx.status === 'ยกเลิก') {
          const err = new Error('เอกสารนี้ถูกยกเลิกแล้ว');
          err.statusCode = 409;
          throw err;
        }
        if (ex.doc_type === 'IV' && activeBillingNote(db, id)) conflict('กรุณายกเลิกใบวางบิลรวมก่อน');
        if (db.prepare("SELECT 1 FROM delivery_orders WHERE (sale_doc_id=? OR sales_order_id=?) AND status!='ยกเลิก'").get(id,id)) {
          conflict('กรุณายกเลิกใบส่งของที่เกี่ยวข้องก่อน');
        }
        if (db.prepare("SELECT 1 FROM sale_payments WHERE doc_id=? AND receipt_doc_id IS NOT NULL").get(id)) {
          conflict('กรุณายกเลิกใบเสร็จที่รับชำระก่อน');
        }
        // ตรวจสอบว่ามีเอกสารปลายทางที่ผูกกับเอกสารนี้อยู่หรือไม่
        if (['QT', 'SO', 'BL', 'IV', 'TX'].includes(ex.doc_type)) {
          const childDocs = db.prepare(
            `SELECT doc_number FROM sale_documents WHERE source_doc_id = ? AND status != 'ยกเลิก'`
          ).all(id);
          if (childDocs && childDocs.length > 0) {
            const childDocNumbers = childDocs.map(d => d.doc_number).join(', ');
            const err = new Error(`ไม่สามารถยกเลิกเอกสารต้นทางได้ เพราะมีเอกสารปลายทางที่ผูกอยู่: ${childDocNumbers}`);
            err.statusCode = 409;
            throw err;
          }
        }

        // หากยกเลิก RC ให้ย้อนคืนรายการรับชำระและสมุดรายวันของบิลที่ผูกอยู่
        if (ex.doc_type === 'RC') {
          assertUnmatched(db, 'sale_receipt', id);
          const linkedPays = db.prepare(`SELECT id, doc_id, payment_date FROM sale_payments WHERE receipt_doc_id = ?`).all(id);
          for (const lp of linkedPays) {
            assertUnmatched(db, 'sale_payment', lp.id);
            assertPeriodOpen(lp.payment_date);
            voidSourceJournals('sale_payment', lp.id);
          }
          db.prepare(`DELETE FROM sale_payments WHERE receipt_doc_id = ?`).run(id);
          const affectedDocIds = [...new Set(linkedPays.map((lp) => lp.doc_id))];
          for (const affectedId of affectedDocIds) {
            const updatedDoc = recomputeDocPaymentState(affectedId);
            if (updatedDoc && (updatedDoc.contract_id || updatedDoc.installment_id)) {
              syncContractAndInstallment(updatedDoc.contract_id, updatedDoc.installment_id, {
                billed: true,
                paid: updatedDoc.balance_due <= 0.009
              });
            }
          }
        }

        // หากยกเลิก BL/IV/TX ให้ย้อนคืนรายการรับชำระที่ไม่มี RC หรือผูกตรงกับเอกสารนี้
        if (['BL', 'IV', 'TX', 'RC', 'DN'].includes(ex.doc_type)) {
          const directPays = db.prepare(`SELECT id, payment_date FROM sale_payments WHERE doc_id = ?`).all(id);
          for (const dp of directPays) {
            assertUnmatched(db, 'sale_payment', dp.id);
            assertPeriodOpen(dp.payment_date);
            voidSourceJournals('sale_payment', dp.id);
          }
          db.prepare(`DELETE FROM sale_payments WHERE doc_id = ?`).run(id);
          db.prepare(`DELETE FROM project_retention_transactions WHERE sale_doc_id = ?`).run(id);
        }
        
        syncSaleStock(db, id, req.user, true);
        db.prepare(
          `UPDATE sale_documents
           SET status = 'ยกเลิก', reason_text = ?, balance_due = 0,
               voided_at = datetime('now', 'localtime'), voided_by = ?,
               updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(reason, req.user.id, id);
        db.prepare(`UPDATE sale_document_schedules SET status = 'pending', billed_doc_id = NULL WHERE billed_doc_id = ?`).run(id);
        voidSourceJournals('sale_document', id);

        // คืนสถานะเอกสารต้นทางเมื่อเอกสารถูกยกเลิก
        if (ex.source_doc_id) {
          const parent = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(ex.source_doc_id);
          if (parent && parent.status !== 'ยกเลิก') {
            if (parent.doc_type === 'BL' && parent.status === 'ออกใบแจ้งหนี้แล้ว' && ['IV', 'TX'].includes(ex.doc_type)) {
              const otherChild = db
                .prepare(`SELECT 1 FROM sale_documents WHERE source_doc_id = ? AND id != ? AND status != 'ยกเลิก' AND doc_type IN ('IV', 'TX') LIMIT 1`)
                .get(parent.id, id);
              if (!otherChild) {
                db.prepare(`UPDATE sale_documents SET status = 'รอรับชำระ', updated_at = datetime('now', 'localtime') WHERE id = ?`).run(parent.id);
              }
            } else if (['QT', 'SO'].includes(parent.doc_type) && parent.status === 'แปลงเอกสารแล้ว') {
              const otherChild = db
                .prepare(`SELECT 1 FROM sale_documents WHERE source_doc_id = ? AND id != ? AND status != 'ยกเลิก' LIMIT 1`)
                .get(parent.id, id);
              if (!otherChild) {
                const restoredStatus = parent.doc_type === 'QT' ? 'อนุมัติแล้ว' : 'อนุมัติ/กำลังดำเนินการ';
                db.prepare(`UPDATE sale_documents SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(restoredStatus, parent.id);
              }
            }
          }
        }
        if (ex.doc_type === 'CN' && ex.source_doc_id) {
          recomputeDocPaymentState(ex.source_doc_id);
        }
        if (ex.installment_id && ['BL', 'IV', 'TX'].includes(ex.doc_type)) {
          const remaining = db.prepare(`SELECT 1 FROM sale_documents WHERE installment_id=? AND doc_type IN ('BL','IV','TX')
            AND status NOT IN ('ร่าง','ยกเลิก')`).get(ex.installment_id);
          if (!remaining) db.prepare(
            `UPDATE contract_installments SET status = 'รอดำเนินการ', paid_date = '' WHERE id = ?`
          ).run(ex.installment_id);
        }
      });

      logActivity(req.user, 'VOID', 'sale_documents', id, `ยกเลิกเอกสาร ${ex.doc_number}: ${reason}`, req);
      res.json({ data: buildSaleDocumentDetail(id, req.user) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.delete('/api/sale/documents/:id', ...requireSaleDelete, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบเอกสารขาย' });
    if (ex.status !== 'ร่าง') {
      return res.status(400).json({ error: 'สามารถลบถาวรได้เฉพาะเอกสารสถานะ "ร่าง" เท่านั้น (เอกสารที่ออกแล้วกรุณาใช้คำสั่งยกเลิก/Void)' });
    }
    db.prepare(`DELETE FROM sale_documents WHERE id = ?`).run(id);
    logActivity(req.user, 'DELETE', 'sale_documents', id, `ลบร่างเอกสาร ${ex.doc_number}`, req);
    res.json({ ok: true });
  });

  // =====================================
  // SALES ORDER (SO) PROJECT WORKSPACE: MILESTONES, BG/LG, VO & RETENTION
  // =====================================
  function ensureProjectForSalesOrder(so, user) {
    if (so.project_id) {
      const existing = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(so.project_id);
      if (existing) return existing;
    }
    let salePartnerId = so.sale_partner_id || null;
    if (!salePartnerId && so.customer_name) {
      const bySaleName = db.prepare(`SELECT id FROM sale_partners WHERE name = ? LIMIT 1`).get(so.customer_name);
      if (bySaleName) salePartnerId = bySaleName.id;
    }
    if (!salePartnerId) {
      const custName = String(so.customer_name || 'ลูกค้าทั่วไป').trim();
      const autoCode = `SCUS-SO-${so.id}-${Date.now().toString().slice(-4)}`;
      const insSp = db
        .prepare(
          `INSERT INTO sale_partners (partner_code, sector, partner_role, name, tax_id, address, created_by)
           VALUES (?, 'private', 'customer', ?, ?, ?, ?)`
        )
        .run(autoCode, custName, String(so.customer_tax_id || ''), String(so.customer_address || ''), user.id);
      salePartnerId = Number(insSp.lastInsertRowid);
    }

    let partnerId = so.partner_id;
    if (!partnerId && so.customer_name) {
      const byName = db.prepare(`SELECT id FROM partners WHERE name = ? LIMIT 1`).get(so.customer_name);
      if (byName) partnerId = byName.id;
    }
    if (!partnerId) {
      const firstP = db.prepare(`SELECT id FROM partners ORDER BY id ASC LIMIT 1`).get();
      if (firstP) partnerId = firstP.id;
    }

    const projCode = `PRJ-${so.doc_number}`;
    const existingByCode = db.prepare(`SELECT * FROM projects WHERE project_code = ?`).get(projCode);
    let proj = existingByCode;
    if (!proj) {
      const satang = Math.max(0, Math.round((Number(so.grand_total) || 0) * 100));
      const pIns = db
        .prepare(
          `INSERT INTO projects (project_code, project_name, customer_partner_id, sale_partner_id, registry_contract_id, project_manager_user_id, status, start_date, contract_value_satang, created_by)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
        )
        .run(
          projCode,
          so.subject || `โครงการตาม ${so.doc_number}`,
          partnerId || null,
          salePartnerId,
          so.contract_id || null,
          user.id,
          so.doc_date || todayYmd(),
          satang,
          user.id
        );
      const pid = Number(pIns.lastInsertRowid);
      db.prepare(`INSERT OR IGNORE INTO project_members (project_id, user_id, project_role, assigned_by) VALUES (?, ?, 'project_manager', ?)`).run(
        pid,
        user.id,
        user.id
      );
      const soItems = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(so.id);
      if (soItems.length > 0) {
        const bvIns = db
          .prepare(
            `INSERT INTO project_budget_versions (project_id, version_no, version_type, status, effective_date, approved_at, approved_by_user_id, created_by)
             VALUES (?, 1, 'baseline', 'approved', ?, datetime('now', 'localtime'), ?, ?)`
          )
          .run(pid, so.doc_date || todayYmd(), user.id, user.id);
        const bvId = Number(bvIns.lastInsertRowid);
        const lineIns = db.prepare(
          `INSERT INTO project_budget_lines (budget_version_id, line_no, cost_code_id, item_name, description, quantity, unit, unit_rate_satang, budget_amount_satang)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        soItems.forEach((it, idx) => {
          const costUnitSatang = Math.max(0, Math.round((Number(it.cost_unit) || 0) * 100));
          const costTotalSatang = Math.max(0, Math.round((Number(it.cost_total) || Number(it.qty) * Number(it.cost_unit) || 0) * 100));
          lineIns.run(bvId, idx + 1, it.cost_code_id || null, it.item_name, it.description || '', Number(it.qty) || 0, it.unit || '', costUnitSatang, costTotalSatang);
        });
      }
      proj = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(pid);
    }
    db.prepare(`UPDATE sale_documents SET project_id = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(proj.id, so.id);
    return proj;
  }

  app.get('/api/sale/orders/:id/workspace', ...requireSaleRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const so = buildSaleDocumentDetail(id, req.user);
    if (!so || so.doc_type !== 'SO') {
      return res.status(404).json({ error: 'ไม่พบใบสั่งขาย / สัญญาจ้าง (SO)' });
    }
    const project = so.project_id ? db.prepare(`SELECT * FROM projects WHERE id = ?`).get(so.project_id) : null;
    const milestones = project
      ? db.prepare(`SELECT * FROM project_milestones WHERE project_id = ? ORDER BY milestone_no ASC`).all(project.id)
      : [];
    const guarantees = project
      ? db.prepare(`SELECT * FROM project_guarantees WHERE project_id = ? ORDER BY id DESC`).all(project.id)
      : [];
    const changeOrders = project
      ? db
          .prepare(`SELECT * FROM project_change_orders WHERE project_id = ? ORDER BY id DESC`)
          .all(project.id)
          .map((vo) => ({
            ...vo,
            lines: db.prepare(`SELECT * FROM project_change_order_lines WHERE change_order_id = ? ORDER BY line_no ASC`).all(vo.id)
          }))
      : [];
    const retentions = project
      ? db
          .prepare(
            `SELECT rt.*, sd.doc_number AS sale_doc_number
             FROM project_retention_transactions rt
             LEFT JOIN sale_documents sd ON rt.sale_doc_id = sd.id
             WHERE rt.project_id = ?
             ORDER BY rt.transaction_date DESC, rt.id DESC`
          )
          .all(project.id)
      : [];
    const totalWithheld = retentions.filter((r) => r.amount_satang > 0).reduce((s, r) => s + r.amount_satang, 0) / 100;
    const totalReleased = Math.abs(retentions.filter((r) => r.amount_satang < 0).reduce((s, r) => s + r.amount_satang, 0)) / 100;
    const childDocs = db
      .prepare(
        `SELECT id, doc_type, doc_number, doc_date, status, grand_total, retention_amount, net_receivable, paid_amount, balance_due
         FROM sale_documents
         WHERE (sales_order_id = ? OR source_doc_id = ?) AND status != 'ยกเลิก'
         ORDER BY id DESC`
      )
      .all(so.id, so.id);
    const deliveries = db
      .prepare(
        `SELECT id, do_number, do_date, status, total_qty, total_cogs, tracking_no
         FROM delivery_orders
         WHERE (sales_order_id = ? OR sale_doc_id = ?) AND status != 'ยกเลิก'
         ORDER BY id DESC`
      )
      .all(so.id, so.id);

    res.json({
      ok: true,
      order: so,
      project,
      milestones,
      guarantees,
      change_orders: changeOrders,
      retention_transactions: retentions,
      retention_summary: {
        withheld: round2(totalWithheld),
        released: round2(totalReleased),
        balance: round2(totalWithheld - totalReleased)
      },
      child_docs: childDocs,
      deliveries
    });
  });

  app.post('/api/sale/orders/:id/ensure-project', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const so = db.prepare(`SELECT * FROM sale_documents WHERE id = ? AND doc_type = 'SO'`).get(id);
      if (!so) return res.status(404).json({ error: 'ไม่พบใบสั่งขาย (SO)' });
      const project = withImmediateTx(() => ensureProjectForSalesOrder(so, req.user));
      res.json({ ok: true, project });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/sale/orders/:id/retention-release', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const so = db.prepare(`SELECT * FROM sale_documents WHERE id = ? AND doc_type = 'SO'`).get(id);
      if (!so) return res.status(404).json({ error: 'ไม่พบใบสั่งขาย (SO)' });
      const amount = round2(Number(req.body?.amount) || 0);
      if (amount <= 0) return res.status(400).json({ error: 'กรุณาระบุยอดเงินประกันผลงานที่ขอคืนมากกว่า 0' });
      const txDate = String(req.body?.transaction_date || todayYmd()).trim();
      const notes = String(req.body?.notes || 'คืนเงินประกันผลงาน').trim();
      withImmediateTx(() => {
        const project = ensureProjectForSalesOrder(so, req.user);
        const satang = Math.round(amount * 100);
        assertPeriodOpen(txDate);
        const held = db.prepare(`SELECT COALESCE(SUM(amount_satang),0) AS amount FROM project_retention_transactions
          WHERE project_id=? AND transaction_date<=?`).get(project.id, txDate);
        if (satang > held.amount) conflict('ยอดขอคืนเกินเงินประกันที่คงเหลือ ณ วันที่เลือก');
        db.prepare(
          `INSERT INTO project_retention_transactions (project_id, sale_doc_id, transaction_type, amount_satang, transaction_date, notes, created_by)
           VALUES (?, ?, 'released', ?, ?, ?, ?)`
        ).run(project.id, so.id, -satang, txDate, notes, req.user.id);
      });
      res.status(201).json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
}

module.exports = { registerSaleRoutes, computeSaleTotals };
