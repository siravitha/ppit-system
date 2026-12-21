const { displayedDocuments, receivableFilter } = require('../receivables');
const ExcelJS = require('exceljs');
const { db, logActivity, withImmediateTx } = require('../../../server/db');
const { authenticate, requirePermission } = require('../../../server/auth');

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function todayYmd() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysYmd(ymd, deltaDays) {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return ymd;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function computePrevAsOf(asOf, periodType) {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(String(asOf || '')) ? asOf : todayYmd();
  if (periodType === 'daily') return addDaysYmd(safe, -1);
  if (periodType === 'weekly') return addDaysYmd(safe, -7);
  if (periodType === 'monthly') {
    const [y, m] = safe.split('-').map((x) => parseInt(x, 10));
    const prevLast = new Date(Date.UTC(y, m - 1, 0));
    return prevLast.toISOString().slice(0, 10);
  }
  if (periodType === 'yearly') {
    const y = parseInt(safe.slice(0, 4), 10);
    return `${y - 1}-12-31`;
  }
  return addDaysYmd(safe, -1);
}

function computePositionSnapshot(asOf) {
  // Rebuild the position before later settlements. An IV linked to TX shares its payments.
  // Imported starting balances with no local payments retain their original open amount.
  const arRow = db.prepare(`
    WITH paid AS (
      SELECT doc_id, SUM(amount) amount, SUM(wht_deducted) wht, SUM(retention_deducted) retention,
        SUM(penalty_deducted) penalty FROM sale_payments WHERE payment_date<=? GROUP BY doc_id
    ), all_paid AS (
      SELECT doc_id, SUM(amount) amount FROM sale_payments GROUP BY doc_id
    )
    SELECT COALESCE(SUM(CASE
      WHEN s.status='ปิดยอดด้วยใบลดหนี้' AND EXISTS (SELECT 1 FROM sale_documents cn
        WHERE cn.source_doc_id=COALESCE(s.collection_tx_id,s.id) AND cn.doc_type='CN'
        AND cn.doc_date<=? AND cn.status NOT IN ('ร่าง','ยกเลิก')) THEN 0
      WHEN a.doc_id IS NULL AND s.status!='ปิดยอดด้วยใบลดหนี้' THEN s.balance_due
      ELSE MAX(0, s.net_receivable - MAX(0,s.paid_amount-COALESCE(a.amount,0)) - COALESCE(p.amount,0)
        - MAX(0,COALESCE(p.wht,0)-s.wht_amount)
        - MAX(0,COALESCE(p.retention,0)-s.retention_amount)
        - MAX(0,COALESCE(p.penalty,0)-s.penalty_amount)) END),0) AS total
    FROM ${displayedDocuments(db)} s
    LEFT JOIN all_paid a ON a.doc_id=COALESCE(s.collection_tx_id,s.id)
    LEFT JOIN paid p ON p.doc_id=a.doc_id
    WHERE ${receivableFilter('s')} AND s.doc_date<=?
  `).get(asOf,asOf,asOf);
  const arBalance = round2(arRow.total);

  const apRow = db.prepare(`
    WITH later AS (
      SELECT source_id id, total_debit amount FROM journal_entries
      WHERE source_type='purchase_payment' AND status='posted' AND entry_date>?
      UNION ALL
      SELECT a.purchase_doc_id, a.allocated_amount FROM payment_voucher_allocations a
      JOIN payment_vouchers pv ON pv.id=a.pv_id WHERE pv.status!='ยกเลิก' AND pv.pv_date>?
    )
    SELECT COALESCE(SUM(d.balance_due + MIN(d.paid_amount, COALESCE(later.amount,0))),0) total
    FROM purchase_documents d
    LEFT JOIN (SELECT id,SUM(amount) amount FROM later GROUP BY id) later ON later.id=d.id
    WHERE d.doc_type IN ('EXP','AP') AND d.status NOT IN ('ร่าง','ยกเลิก') AND d.doc_date<=?
  `).get(asOf,asOf,asOf);
  const apBalance = round2(apRow?.total || 0);

  const bankAccounts = db.prepare(`SELECT * FROM bank_accounts ORDER BY id ASC`).all();
  const banks = bankAccounts.map((b) => {
    const tx = db
      .prepare(
        `SELECT COALESCE(SUM(deposit - withdrawal), 0) AS net, MAX(tx_date) AS last_date
         FROM bank_transactions
         WHERE bank_account_id = ? AND tx_date <= ?`
      )
      .get(b.id, asOf);
    const computed = round2((b.opening_balance || 0) + (tx?.net || 0));
    return {
      id: b.id,
      bank_name: b.bank_name,
      account_name: b.account_name,
      account_no: b.account_no,
      balance: computed,
      last_date: tx?.last_date || asOf
    };
  });
  const bankTotal = round2(banks.reduce((s, b) => s + b.balance, 0));

  const pettyFunds = db.prepare(`SELECT * FROM petty_cash_funds ORDER BY id ASC`).all();
  const pettyTotal = round2(pettyFunds.reduce((s, f) => s + round2(f.current_balance || 0), 0));

  let cashAdvanceTotal = 0;
  try {
    const caRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount_requested), 0) AS total
         FROM cash_advances
         WHERE status = 'จ่ายเงินแล้ว' AND advance_date <= ?`
      )
      .get(asOf);
    cashAdvanceTotal = round2(caRow?.total || 0);
  } catch {}

  // Releases already have a negative sign. Only include document-only balances without a project entry.
  const retentionAr = round2(db.prepare(`
    SELECT COALESCE((SELECT SUM(amount_satang)/100.0 FROM project_retention_transactions
      WHERE transaction_date<=?),0) + COALESCE(SUM(s.retention_amount),0) total
    FROM ${displayedDocuments(db)} s
    WHERE ${receivableFilter('s')} AND s.doc_date<=?
      AND NOT EXISTS (SELECT 1 FROM project_retention_transactions r
        WHERE r.sale_doc_id IN (s.id,s.collection_tx_id,s.source_doc_id) AND r.transaction_type='withheld')
  `).get(asOf, asOf).total);

  let retentionAp = 0;
  try {
    const apRet = db
      .prepare(
        `SELECT COALESCE(SUM(retention_amount), 0) AS total
         FROM purchase_documents
         WHERE doc_type IN ('EXP', 'AP') AND status != 'ยกเลิก' AND doc_date <= ?`
      )
      .get(asOf);
    retentionAp = round2(apRet?.total || 0);
  } catch {}

  const pendingSos = db
    .prepare(
      `SELECT id, doc_number, doc_date, customer_name, subject, grand_total, billing_mode, contract_months
       FROM sale_documents
       WHERE doc_type = 'SO'
         AND status NOT IN ('ยกเลิก', 'แปลงเอกสารแล้ว')
         AND doc_date <= ?
         AND NOT EXISTS (
           SELECT 1 FROM sale_documents child
           WHERE child.source_doc_id = sale_documents.id
             AND child.doc_type IN ('IV', 'BL', 'TX', 'RC')
             AND child.status != 'ยกเลิก'
         )
       ORDER BY doc_date DESC, id DESC`
    )
    .all(asOf);

  const pendingPos = db
    .prepare(
      `SELECT id, doc_type, doc_number, doc_date, vendor_name, grand_total, status
       FROM purchase_documents
       WHERE doc_type IN ('PO', 'WO')
         AND status NOT IN ('ยกเลิก', 'ลงบิลครบแล้ว', 'ปิดงานแล้ว')
         AND doc_date <= ?
       ORDER BY doc_date DESC, id DESC`
    )
    .all(asOf);

  const pendingSoTotal = round2(pendingSos.reduce((s, r) => s + round2(r.grand_total || 0), 0));
  const pendingPoTotal = round2(pendingPos.reduce((s, r) => s + round2(r.grand_total || 0), 0));

  const arGroup1Total = round2(arBalance + bankTotal + pettyTotal + cashAdvanceTotal + retentionAr);
  const totalReceivableAll = arGroup1Total;
  const totalPayableAll = round2(apBalance + retentionAp);
  const netPosition = round2(totalReceivableAll - totalPayableAll);

  return {
    as_of: asOf,
    ar_balance: arBalance,
    banks,
    bank_total: bankTotal,
    petty_cash_total: pettyTotal,
    cash_advance_total: cashAdvanceTotal,
    retention_ar: retentionAr,
    ar_group1_total: arGroup1Total,
    pending_sos: pendingSos,
    pending_so_total: pendingSoTotal,
    total_receivable_all: totalReceivableAll,
    ap_balance: apBalance,
    retention_ap: retentionAp,
    pending_pos: pendingPos,
    pending_po_total: pendingPoTotal,
    total_payable_all: totalPayableAll,
    net_position: netPosition
  };
}

function computeRentalSummary(asOf) {
  const docs = db
    .prepare(
      `SELECT d.*
       FROM sale_documents d
       WHERE d.status != 'ยกเลิก'
         AND d.doc_date <= ?
         AND (
           d.billing_mode != 'standard'
           OR EXISTS (SELECT 1 FROM sale_document_schedules sc WHERE sc.doc_id = d.id)
         )
         AND d.doc_type IN ('SO', 'QT')
         AND NOT (
           d.doc_type = 'QT'
           AND EXISTS (
             SELECT 1 FROM sale_documents so
             WHERE so.source_doc_id = d.id AND so.doc_type = 'SO' AND so.status != 'ยกเลิก'
           )
         )
       ORDER BY d.doc_date DESC, d.id DESC`
    )
    .all(asOf);

  const rentals = [];
  let sumPaid = 0;
  let sumInitial = 0;
  let sumBilled = 0;
  let sumRemaining = 0;

  for (const d of docs) {
    const schedules = db
      .prepare(
        `SELECT sc.*,
                bd.doc_number AS billed_doc_number,
                bd.status AS billed_doc_status,
                bd.paid_amount AS billed_paid_amount,
                bd.grand_total AS billed_grand_total,
                bd.balance_due AS billed_balance_due
         FROM sale_document_schedules sc
         LEFT JOIN ${displayedDocuments(db)} bd ON sc.billed_doc_id = bd.id AND bd.status != 'ยกเลิก'
         WHERE sc.doc_id = ?
         ORDER BY sc.seq_no ASC, sc.id ASC`
      )
      .all(d.id);

    const initialAmount = round2(d.grand_total || 0);
    let paidAmount = 0;
    let billedAmount = 0;
    let billedCount = 0;
    let paidCount = 0;
    let latestInvoiceNo = '';

    const mappedSchedules = schedules.map((sc) => {
      const isBilled = Boolean(sc.billed_doc_id && sc.billed_doc_number);
      const isPaid = sc.status === 'paid' || (isBilled && Number(sc.billed_balance_due || 0) <= 0.009 && Number(sc.billed_paid_amount || 0) > 0);
      const amt = round2(sc.amount || 0);
      if (isBilled) {
        billedCount += 1;
        billedAmount = round2(billedAmount + round2(sc.billed_grand_total || amt));
        latestInvoiceNo = sc.billed_doc_number;
      }
      if (isPaid) {
        paidCount += 1;
        paidAmount = round2(paidAmount + round2(sc.billed_paid_amount || amt));
      }
      return {
        id: sc.id,
        seq_no: sc.seq_no,
        title: sc.title,
        due_date: sc.due_date || '',
        amount: amt,
        billed_doc_number: sc.billed_doc_number || '',
        billed_flag: isBilled ? 1 : 0,
        paid_flag: isPaid ? 1 : 0,
        status: isPaid ? 'paid' : isBilled ? 'billed' : 'pending'
      };
    });

    const remainingAmount = round2(Math.max(0, initialAmount - billedAmount));
    sumPaid = round2(sumPaid + paidAmount);
    sumInitial = round2(sumInitial + initialAmount);
    sumBilled = round2(sumBilled + billedAmount);
    sumRemaining = round2(sumRemaining + remainingAmount);

    rentals.push({
      id: d.id,
      doc_type: d.doc_type,
      doc_number: d.doc_number,
      title: d.subject || `${d.doc_number} — ${d.customer_name}`,
      customer_name: d.customer_name,
      billing_mode: d.billing_mode,
      contract_months: d.contract_months || mappedSchedules.length || 1,
      paid_amount: paidAmount,
      initial_amount: initialAmount,
      billed_amount: billedAmount,
      remaining_amount: remainingAmount,
      latest_invoice_no: latestInvoiceNo,
      billed_count: billedCount,
      paid_count: paidCount,
      total_schedules: mappedSchedules.length,
      schedules: mappedSchedules
    });
  }

  return {
    rows: rentals,
    summary: {
      count: rentals.length,
      paid_amount: sumPaid,
      initial_amount: sumInitial,
      billed_amount: sumBilled,
      remaining_amount: sumRemaining
    }
  };
}

function registerPeriodicReportRoutes(app) {
  const requireRead = [authenticate, requirePermission('page_sale_reports')];
  const requireWrite = [authenticate, requirePermission('can_write_sale')];
  const requireDelete = [authenticate, requirePermission('can_delete')];

  app.get('/api/sale/periodic-report', ...requireRead, (req, res) => {
    try {
      const periodType = ['daily', 'weekly', 'monthly', 'yearly'].includes(String(req.query.period_type))
        ? String(req.query.period_type)
        : 'daily';
      const asOf = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.as_of || '')) ? String(req.query.as_of) : todayYmd();
      const prevAsOf = computePrevAsOf(asOf, periodType);

      const current = computePositionSnapshot(asOf);
      const previous = computePositionSnapshot(prevAsOf);
      const rentals = computeRentalSummary(asOf);

      const comparison = {
        current_as_of: asOf,
        previous_as_of: prevAsOf,
        current_ar: current.total_receivable_all,
        previous_ar: previous.total_receivable_all,
        diff_ar: round2(current.total_receivable_all - previous.total_receivable_all),
        current_ap: current.total_payable_all,
        previous_ap: previous.total_payable_all,
        diff_ap: round2(current.total_payable_all - previous.total_payable_all),
        current_net: current.net_position,
        previous_net: previous.net_position,
        diff_net: round2(current.net_position - previous.net_position)
      };

      res.json({
        ok: true,
        period_type: periodType,
        as_of: asOf,
        prev_as_of: prevAsOf,
        position: current,
        comparison,
        rentals: rentals.rows,
        rental_summary: rentals.summary
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sale/periodic-report/items', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const itemType = ['personal_ar', 'pending_billing', 'loan_payable'].includes(b.item_type) ? b.item_type : 'loan_payable';
      const title = String(b.title || '').trim();
      if (!title) return res.status(400).json({ error: 'กรุณาระบุชื่อรายการ' });

      const principal = round2(Number(b.principal_amount) || 0);
      const interest = round2(Number(b.interest_amount) || 0);
      const total = round2(Number(b.total_amount) || principal + interest);
      const paid = round2(Number(b.paid_amount) || 0);
      const balance = round2(b.balance_amount !== undefined && b.balance_amount !== '' ? Number(b.balance_amount) : Math.max(0, total - paid));

      const info = db
        .prepare(
          `INSERT INTO periodic_report_items (
            item_type, title, notes, principal_amount, interest_amount, total_amount,
            paid_amount, balance_amount, installment_amount, paid_installments, total_installments,
            last_paid_date, as_of_date, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          itemType,
          title,
          String(b.notes || '').trim(),
          principal,
          interest,
          total,
          paid,
          balance,
          round2(Number(b.installment_amount) || 0),
          parseInt(b.paid_installments, 10) || 0,
          parseInt(b.total_installments, 10) || 0,
          String(b.last_paid_date || '').trim(),
          String(b.as_of_date || todayYmd()).trim(),
          req.user.id
        );
      const created = db.prepare(`SELECT * FROM periodic_report_items WHERE id = ?`).get(Number(info.lastInsertRowid));
      logActivity(req.user, 'CREATE', 'periodic_report_items', created.id, `เพิ่มรายการรายงานประจำ: ${title}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/sale/periodic-report/items/:id', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM periodic_report_items WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบรายการ' });
      const b = req.body || {};

      const principal = b.principal_amount !== undefined ? round2(Number(b.principal_amount) || 0) : ex.principal_amount;
      const interest = b.interest_amount !== undefined ? round2(Number(b.interest_amount) || 0) : ex.interest_amount;
      const total = b.total_amount !== undefined ? round2(Number(b.total_amount) || 0) : ex.total_amount;
      const paid = b.paid_amount !== undefined ? round2(Number(b.paid_amount) || 0) : ex.paid_amount;
      const balance = b.balance_amount !== undefined ? round2(Number(b.balance_amount) || 0) : round2(Math.max(0, total - paid));

      db.prepare(
        `UPDATE periodic_report_items
         SET title = ?, notes = ?, principal_amount = ?, interest_amount = ?, total_amount = ?,
             paid_amount = ?, balance_amount = ?, installment_amount = ?,
             paid_installments = ?, total_installments = ?, last_paid_date = ?, as_of_date = ?,
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        b.title !== undefined ? String(b.title).trim() : ex.title,
        b.notes !== undefined ? String(b.notes).trim() : ex.notes,
        principal,
        interest,
        total,
        paid,
        balance,
        b.installment_amount !== undefined ? round2(Number(b.installment_amount) || 0) : ex.installment_amount,
        b.paid_installments !== undefined ? parseInt(b.paid_installments, 10) || 0 : ex.paid_installments,
        b.total_installments !== undefined ? parseInt(b.total_installments, 10) || 0 : ex.total_installments,
        b.last_paid_date !== undefined ? String(b.last_paid_date).trim() : ex.last_paid_date,
        b.as_of_date !== undefined ? String(b.as_of_date).trim() : ex.as_of_date,
        id
      );
      res.json({ data: db.prepare(`SELECT * FROM periodic_report_items WHERE id = ?`).get(id) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/sale/periodic-report/items/:id', ...requireDelete, (req, res) => {
    const id = parseInt(req.params.id, 10);
    db.prepare(`DELETE FROM periodic_report_items WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  app.get('/api/sale/periodic-report/export', ...requireRead, async (req, res) => {
    try {
      const periodType = ['daily', 'weekly', 'monthly', 'yearly'].includes(String(req.query.period_type))
        ? String(req.query.period_type)
        : 'daily';
      const asOf = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.as_of || '')) ? String(req.query.as_of) : todayYmd();
      const prevAsOf = computePrevAsOf(asOf, periodType);
      const pos = computePositionSnapshot(asOf);
      const prev = computePositionSnapshot(prevAsOf);
      const rentals = computeRentalSummary(asOf);

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('รายงานประจำ');
      ws.addRow([`รายงานประจำ (${periodType}) ณ วันที่ ${asOf}`]);
      ws.addRow([]);

      // Section 1: สรุปฐานะ (ข้อมูลจากระบบจริง 100%)
      ws.addRow(['ส่วนที่ 1: สรุปฐานะลูกหนี้ - เงินสด - เจ้าหนี้ (ข้อมูลจากระบบ)']);
      ws.addRow(['รายการฝั่งลูกหนี้ / เงินสด / ค้ำประกัน', 'จำนวนเงิน', 'หมายเหตุ', 'รายการฝั่งเจ้าหนี้ / ผูกพัน', 'จำนวนเงิน', 'หมายเหตุ']);
      ws.addRow(['ลูกหนี้การค้า (AR)', pos.ar_balance, asOf, 'เจ้าหนี้การค้า (AP)', pos.ap_balance, asOf]);
      const leftExtras = [
        ...pos.banks.map((b) => [`${b.bank_name} (${b.account_no || '-'})`, b.balance, b.last_date]),
        ['เงินสดย่อยรวม', pos.petty_cash_total, asOf],
        ['เงินทดรองหน้างานค้างเคลียร์', pos.cash_advance_total, asOf],
        ['เงินประกันผลงานรอรับคืน (AR Retention)', pos.retention_ar, asOf]
      ];
      const rightExtras = [
        ['เงินประกันผลงานผู้รับเหมาช่วง (AP Retention)', pos.retention_ap, asOf],
        ...pos.pending_pos.map((po) => [`[${po.doc_type} ค้างลงบิล] ${po.doc_number} ${po.vendor_name}`, po.grand_total, po.status])
      ];
      const maxLen = Math.max(leftExtras.length, rightExtras.length);
      for (let i = 0; i < maxLen; i += 1) {
        const l = leftExtras[i] || ['', '', ''];
        const r = rightExtras[i] || ['', '', ''];
        ws.addRow([...l, ...r]);
      }
      for (const so of pos.pending_sos) {
        ws.addRow([`[SO รอเปิดบิล] ${so.doc_number} ${so.customer_name}`, so.grand_total, so.subject || '', '', '', '']);
      }
      ws.addRow([
        'รวมลูกหนี้ + เงินสด + ค้ำประกัน',
        pos.total_receivable_all,
        '',
        'รวมเจ้าหนี้ + ประกันผลงานค้างจ่าย',
        pos.total_payable_all,
        `คงเหลือสุทธิ: ${pos.net_position} (เทียบ ${prevAsOf}: ผลต่าง ${round2(pos.net_position - prev.net_position)})`
      ]);

      // Section 2: งานเช่าทั้งหมด
      ws.addRow([]);
      ws.addRow([`ส่วนที่ 2: ทะเบียนงานเช่า / ผ่อนชำระทั้งหมด ณ วันที่ ${asOf}`]);
      ws.addRow(['โครงการ / สัญญา', 'ลูกค้า', 'ชำระแล้ว', 'ยอดตั้งต้น', 'เปิดบิลแล้ว', 'คงเหลือ', 'เลขที่บิลล่าสุด', 'งวดที่']);
      for (const r of rentals.rows) {
        ws.addRow([
          r.title,
          r.customer_name,
          r.paid_amount,
          r.initial_amount,
          r.billed_amount,
          r.remaining_amount,
          r.latest_invoice_no || '-',
          `งวดที่ ${r.billed_count}/${r.total_schedules}`
        ]);
      }
      ws.addRow([
        'รวมทั้งหมด',
        '',
        rentals.summary.paid_amount,
        rentals.summary.initial_amount,
        rentals.summary.billed_amount,
        rentals.summary.remaining_amount,
        '',
        ''
      ]);

      // Section 3: รายละเอียดรายงวด
      ws.addRow([]);
      ws.addRow(['ส่วนที่ 3: รายละเอียดรายงวดแต่ละสัญญา']);
      ws.addRow(['เลขที่สัญญา', 'ชื่อโครงการ', 'ลูกค้า', 'งวดที่', 'รายการงวด', 'กำหนดชำระ', 'ยอดต่องวด', 'เลขที่ INV', 'วางบิล (1/0)', 'จ่ายแล้ว (1/0)']);
      for (const r of rentals.rows) {
        for (const sc of r.schedules) {
          ws.addRow([
            r.doc_number,
            r.title,
            r.customer_name,
            sc.seq_no,
            sc.title,
            sc.due_date,
            sc.amount,
            sc.billed_doc_number || '-',
            sc.billed_flag,
            sc.paid_flag
          ]);
        }
      }

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="periodic-report-${periodType}-${asOf}.xlsx"`);
      await wb.xlsx.write(res);
      res.end();
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerPeriodicReportRoutes };
