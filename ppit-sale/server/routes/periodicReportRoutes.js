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
  const arRow = db
    .prepare(
      `SELECT COALESCE(SUM(balance_due), 0) AS total
       FROM sale_documents
       WHERE doc_type IN ('BL', 'IV', 'TX')
         AND status != 'ยกเลิก'
         AND doc_date <= ?
         AND NOT (doc_type = 'BL' AND status = 'ออกใบแจ้งหนี้แล้ว')
         AND balance_due > 0.009`
    )
    .get(asOf);
  const arBalance = round2(arRow?.total || 0);

  const apRow = db
    .prepare(
      `SELECT COALESCE(SUM(balance_due), 0) AS total
       FROM purchase_documents
       WHERE doc_type IN ('EXP', 'AP')
         AND status != 'ยกเลิก'
         AND doc_date <= ?
         AND balance_due > 0.009`
    )
    .get(asOf);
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

  let retentionAr = 0;
  try {
    const retRow = db
      .prepare(
        `SELECT COALESCE(SUM(
           CASE WHEN tx_type = 'withheld' THEN amount ELSE -amount END
         ), 0) AS net
         FROM project_retention_transactions
         WHERE tx_date <= ?`
      )
      .get(asOf);
    retentionAr = round2(Math.max(0, retRow?.net || 0));
  } catch {}
  if (retentionAr === 0) {
    const docRet = db
      .prepare(
        `SELECT COALESCE(SUM(retention_amount), 0) AS total
         FROM sale_documents
         WHERE doc_type IN ('BL', 'IV', 'TX') AND status != 'ยกเลิก' AND doc_date <= ?`
      )
      .get(asOf);
    retentionAr = round2(docRet?.total || 0);
  }

  const manualItems = db
    .prepare(
      `SELECT * FROM periodic_report_items
       WHERE is_active = 1
       ORDER BY item_type ASC, id ASC`
    )
    .all();

  const personalAr = manualItems.filter((i) => i.item_type === 'personal_ar');
  const pendingManual = manualItems.filter((i) => i.item_type === 'pending_billing');
  const loans = manualItems.filter((i) => i.item_type === 'loan_payable');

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

  const personalArTotal = round2(personalAr.reduce((s, i) => s + round2(i.balance_amount || i.total_amount || 0), 0));
  const pendingManualTotal = round2(pendingManual.reduce((s, i) => s + round2(i.balance_amount || i.total_amount || 0), 0));
  const loanTotal = round2(loans.reduce((s, i) => s + round2(i.balance_amount || i.total_amount || 0), 0));

  const arGroup1Total = round2(arBalance + bankTotal + pettyTotal + retentionAr);
  const arGroup2Total = round2(personalArTotal + pendingManualTotal);
  const totalReceivableAll = round2(arGroup1Total + arGroup2Total);
  const totalPayableAll = round2(apBalance + loanTotal);
  const netPosition = round2(totalReceivableAll - totalPayableAll);

  return {
    as_of: asOf,
    ar_balance: arBalance,
    banks,
    bank_total: bankTotal,
    petty_cash_total: pettyTotal,
    retention_ar: retentionAr,
    ar_group1_total: arGroup1Total,
    personal_ar: personalAr,
    personal_ar_total: personalArTotal,
    pending_manual: pendingManual,
    pending_manual_total: pendingManualTotal,
    pending_sos: pendingSos,
    ar_group2_total: arGroup2Total,
    total_receivable_all: totalReceivableAll,
    ap_balance: apBalance,
    loans,
    loan_total: loanTotal,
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
         LEFT JOIN sale_documents bd ON sc.billed_doc_id = bd.id AND bd.status != 'ยกเลิก'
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

      // Section 1: สรุปฐานะ
      ws.addRow(['ส่วนที่ 1: สรุปฐานะลูกหนี้ - เงินสด - เจ้าหนี้ - เงินกู้ยืม']);
      ws.addRow(['รายการฝั่งลูกหนี้ / เงินสด / ค้ำประกัน', 'จำนวนเงิน', 'หมายเหตุ', 'รายการฝั่งเจ้าหนี้ / เงินกู้', 'จำนวนเงิน', 'หมายเหตุ']);
      ws.addRow(['ลูกหนี้การค้า (AR)', pos.ar_balance, asOf, 'เจ้าหนี้การค้า (AP)', pos.ap_balance, asOf]);
      const maxLen = Math.max(pos.banks.length + 2, pos.loans.length + 1);
      for (let i = 0; i < maxLen; i += 1) {
        const leftRow =
          i < pos.banks.length
            ? [`${pos.banks[i].bank_name} (${pos.banks[i].account_no || '-'})`, pos.banks[i].balance, pos.banks[i].last_date]
            : i === pos.banks.length
              ? ['เงินสดย่อยรวม', pos.petty_cash_total, asOf]
              : i === pos.banks.length + 1
                ? ['เงินค้ำประกัน / Retention', pos.retention_ar, asOf]
                : ['', '', ''];
        const loan = pos.loans[i];
        const rightRow = loan
          ? [loan.title, loan.balance_amount, `งวดที่ ${loan.paid_installments}/${loan.total_installments} ${loan.notes || ''}`.trim()]
          : ['', '', ''];
        ws.addRow([...leftRow, ...rightRow]);
      }
      ws.addRow(['รวมลูกหนี้ (1)', pos.ar_group1_total, '', 'รวมเจ้าหนี้ + เงินกู้', pos.total_payable_all, '']);
      for (const pa of pos.personal_ar) {
        ws.addRow([`[ลูกหนี้บุคคล] ${pa.title}`, pa.balance_amount, pa.notes || '', '', '', '']);
      }
      for (const pb of pos.pending_manual) {
        ws.addRow([`[รอวางบิล] ${pb.title}`, pb.balance_amount, pb.notes || '', '', '', '']);
      }
      for (const so of pos.pending_sos) {
        ws.addRow([`[SO รอเปิดบิล] ${so.doc_number} ${so.customer_name}`, so.grand_total, so.subject || '', '', '', '']);
      }
      ws.addRow([
        'รวมลูกหนี้ทั้งหมด (1+2)',
        pos.total_receivable_all,
        '',
        'คงเหลือสุทธิ (ลูกหนี้ - เจ้าหนี้)',
        pos.net_position,
        `เทียบ ${prevAsOf}: ผลต่าง ${round2(pos.net_position - prev.net_position)}`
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
