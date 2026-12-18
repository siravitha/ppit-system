// Read projection only. Preserve the original invoice, its date and its GL posting.
// The tax invoice owns collection once issued. Never copy or replay a payment.
const active = "status NOT IN ('ร่าง','ยกเลิก')";
const linkedTax = `SELECT id FROM sale_documents
  WHERE source_doc_id = invoice.id AND doc_type = 'TX' AND ${active} ORDER BY id LIMIT 1`;

function displayedDocuments(db) {
  // Preserve the complete row shape for print, export and permission filtering.
  const fields = db.prepare('PRAGMA table_info(sale_documents)').all().map(({ name }) => {
    const column = '"' + name.replaceAll('"', '""') + '"';
    if (!['status', 'paid_amount', 'balance_due'].includes(name)) return 'invoice.' + column;
    return `COALESCE(tax.${column}, invoice.${column}) AS ${column}`;
  });
  return `(SELECT ${fields.join(', ')}, tax.id AS collection_tx_id
           FROM sale_documents invoice
           LEFT JOIN sale_documents tax ON tax.id = CASE
             WHEN invoice.doc_type='IV' AND invoice.${active} THEN (${linkedTax}) END)`;
}

// Use with displayedDocuments. Count the IV once and exclude its TX from totals.
function receivableFilter(alias) {
  return `${alias}.${active}
    AND ${alias}.doc_type IN ('IV','TX','BL','DN')
    AND NOT (${alias}.doc_type='BL' AND (
      COALESCE(${alias}.internal_notes,'')='[CONSOLIDATED_BL]' OR ${alias}.status='ออกใบแจ้งหนี้แล้ว'
      OR EXISTS (SELECT 1 FROM sale_documents child WHERE child.source_doc_id=${alias}.id
                 AND child.doc_type IN ('IV','TX') AND child.${active})))
    AND NOT (${alias}.doc_type='TX' AND EXISTS (
      SELECT 1 FROM sale_documents parent WHERE parent.id=${alias}.source_doc_id
      AND parent.doc_type='IV' AND parent.${active}))`;
}

function conflict(message) {
  throw Object.assign(new Error(message), { statusCode: 409 });
}

function sameCustomer(a, b) {
  const norm = v => String(v || '').trim().toLowerCase();
  for (const key of ['sale_partner_id', 'partner_id', 'customer_tax_id', 'customer_branch']) {
    if (norm(a[key]) && norm(b[key]) && norm(a[key]) !== norm(b[key])) return false;
  }
  return !!((a.sale_partner_id && a.sale_partner_id === b.sale_partner_id) ||
    (a.partner_id && a.partner_id === b.partner_id) || (norm(a.customer_name) && norm(a.customer_name) === norm(b.customer_name)));
}

function checkCollection(db, doc) {
  if (doc.status === 'ร่าง' || doc.status === 'ยกเลิก') conflict('ไม่สามารถรับเงินจากเอกสารร่างหรือยกเลิก');
  if (doc.doc_type === 'IV' && db.prepare(`SELECT id FROM sale_documents WHERE source_doc_id=? AND doc_type='TX' AND ${active}`).get(doc.id)) {
    conflict('ใบแจ้งหนี้นี้ออกใบกำกับภาษีแล้ว ให้รับเงินที่ TX เท่านั้น');
  }
  if (doc.doc_type === 'BL' && (doc.internal_notes === '[CONSOLIDATED_BL]' || doc.status === 'ออกใบแจ้งหนี้แล้ว')) {
    conflict('กรุณารับเงินที่เอกสารเรียกเก็บของใบวางบิลนี้');
  }
  if (doc.doc_type === 'TX' && doc.source_doc_id) {
    const iv = db.prepare("SELECT * FROM sale_documents WHERE id=? AND doc_type='IV'").get(doc.source_doc_id);
    if (iv && (iv.paid_amount > 0 || iv.status === 'ยกเลิก' || iv.status === 'ร่าง' ||
        Math.abs(iv.net_receivable - doc.net_receivable) > 0.009 ||
        db.prepare(`SELECT 1 FROM sale_documents WHERE source_doc_id=? AND doc_type='TX' AND id<>? AND ${active}`).get(iv.id, doc.id))) {
      conflict('ยอดหรือสถานะ IV และ TX ไม่ตรงกัน กรุณากระทบยอดก่อนรับเงิน');
    }
  }
}

function receiptDraft(db, docs, requestedId) {
  const pending = docs.flatMap(doc => db.prepare(
    "SELECT * FROM sale_documents WHERE source_doc_id=? AND doc_type='RC' AND status='ร่าง'"
  ).all(doc.id));
  if (!pending.length && requestedId == null) return null;
  if (pending.length !== 1 || docs.length !== 1 || !sameCustomer(pending[0], docs[0]) ||
      (requestedId != null && pending[0].id !== requestedId)) {
    conflict('ใบเสร็จร่างไม่ตรงกับลูกค้าหรือบิล กรุณาตรวจสอบและรับเงินแยกตามร่าง');
  }
  return pending[0];
}

function activeBillingNote(db, invoiceId) {
  return db.prepare(`SELECT b.id FROM sale_document_items i JOIN sale_documents b ON b.id=i.doc_id
    WHERE b.doc_type='BL' AND b.status!='ยกเลิก' AND b.internal_notes='[CONSOLIDATED_BL]'
      AND i.source_item_id=? LIMIT 1`).get(invoiceId);
}

function assertUnmatched(db, type, id) {
  if (db.prepare("SELECT 1 FROM bank_transactions WHERE reconcile_status='matched' AND matched_type=? AND matched_id=?").get(type, id)) {
    conflict('กรุณายกเลิกการจับคู่ธนาคารก่อนย้อนรายการ');
  }
}

module.exports = { assertUnmatched, displayedDocuments, receivableFilter, conflict, sameCustomer, checkCollection, receiptDraft, activeBillingNote };
