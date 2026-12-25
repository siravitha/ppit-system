const { db, logActivity, withImmediateTx, generateNextDocSequence } = require('../../../server/db');
const { round2, postJournalEntry } = require('../../../server/accountingEngine');
const { authenticate, requirePermission } = require('../../../server/auth');

const DEFAULT_TIERS = [
  { min_pct: 0, max_pct: 80, rate: 3 },
  { min_pct: 80, max_pct: 100, rate: 5 },
  { min_pct: 100, max_pct: 9999, rate: 8 }
];

function ensureDefaultCommissionRule() {
  const count = db.prepare(`SELECT COUNT(*) AS c FROM commission_rules`).get()?.c || 0;
  if (count === 0) {
    db.prepare(`
      INSERT INTO commission_rules (name, calc_base, rate_type, flat_rate, tiers_json, min_margin_pct, require_collection, is_default, is_active, notes)
      VALUES (?, 'gross_profit', 'tiered', 5, ?, 10, 1, 1, 1, ?)
    `).run(
      'กติกามาตรฐาน (กำไรขั้นต้น ขั้นบันได 3-8%)',
      JSON.stringify(DEFAULT_TIERS),
      'ปลดล็อกสิทธิ์จ่ายเมื่อรับชำระเงิน (RC) แล้ว และมีกำไรขั้นต้นไม่ต่ำกว่า 10%'
    );
  }
}

function resolveTierRate(tiersJson, attainmentPct, fallbackRate) {
  try {
    const tiers = typeof tiersJson === 'string' ? JSON.parse(tiersJson) : tiersJson;
    if (Array.isArray(tiers) && tiers.length > 0) {
      const sorted = [...tiers].sort((a, b) => (Number(a.min_pct) || 0) - (Number(b.min_pct) || 0));
      for (const t of sorted) {
        const min = Number(t.min_pct) || 0;
        const max = Number(t.max_pct) || 999999;
        if (attainmentPct >= min && attainmentPct < max) {
          return Number(t.rate) || 0;
        }
      }
      return Number(sorted[sorted.length - 1].rate) || fallbackRate;
    }
  } catch {}
  return Number(fallbackRate) || 0;
}

function registerCommissionRoutes(app) {
  const requireSaleRead = [authenticate, requirePermission('page_sale')];
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];
  const requireFinanceWrite = [authenticate, requirePermission('page_finance')];

  // ── 1. Commission Rules CRUD ────────────────────────────────────────────────
  app.get('/api/erp/commissions/rules', ...requireSaleRead, (_req, res) => {
    ensureDefaultCommissionRule();
    const rows = db.prepare(`SELECT * FROM commission_rules ORDER BY is_default DESC, id ASC`).all();
    res.json({ data: rows });
  });

  app.post('/api/erp/commissions/rules', ...requireSaleWrite, (req, res) => {
    const b = req.body || {};
    if (!String(b.name || '').trim()) return res.status(400).json({ error: 'กรุณาระบุชื่อกติกา' });
    const tiersStr = typeof b.tiers_json === 'string' ? b.tiers_json : JSON.stringify(b.tiers_json || DEFAULT_TIERS);
    const id = withImmediateTx(() => {
      if (b.is_default) db.prepare(`UPDATE commission_rules SET is_default = 0`).run();
      const info = db.prepare(`
        INSERT INTO commission_rules (name, calc_base, rate_type, flat_rate, tiers_json, min_margin_pct, require_collection, is_default, is_active, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(b.name).trim(),
        b.calc_base === 'net_sales' ? 'net_sales' : 'gross_profit',
        b.rate_type === 'flat' ? 'flat' : 'tiered',
        Number(b.flat_rate) || 0,
        tiersStr,
        Number(b.min_margin_pct) || 0,
        b.require_collection === false || b.require_collection === 0 ? 0 : 1,
        b.is_default ? 1 : 0,
        b.is_active === false || b.is_active === 0 ? 0 : 1,
        String(b.notes || '')
      );
      return info.lastInsertRowid;
    });
    res.json({ ok: true, id });
  });

  app.put('/api/erp/commissions/rules/:id', ...requireSaleWrite, (req, res) => {
    const existing = db.prepare(`SELECT * FROM commission_rules WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบกติกาค่าคอมมิชชั่น' });
    const b = req.body || {};
    const tiersStr = b.tiers_json !== undefined
      ? (typeof b.tiers_json === 'string' ? b.tiers_json : JSON.stringify(b.tiers_json))
      : existing.tiers_json;
    withImmediateTx(() => {
      if (b.is_default) db.prepare(`UPDATE commission_rules SET is_default = 0`).run();
      db.prepare(`
        UPDATE commission_rules
        SET name = ?, calc_base = ?, rate_type = ?, flat_rate = ?, tiers_json = ?, min_margin_pct = ?, require_collection = ?, is_default = ?, is_active = ?, notes = ?
        WHERE id = ?
      `).run(
        String(b.name || existing.name).trim(),
        b.calc_base ? (b.calc_base === 'net_sales' ? 'net_sales' : 'gross_profit') : existing.calc_base,
        b.rate_type ? (b.rate_type === 'flat' ? 'flat' : 'tiered') : existing.rate_type,
        b.flat_rate !== undefined ? Number(b.flat_rate) || 0 : existing.flat_rate,
        tiersStr,
        b.min_margin_pct !== undefined ? Number(b.min_margin_pct) || 0 : existing.min_margin_pct,
        b.require_collection !== undefined ? (b.require_collection ? 1 : 0) : existing.require_collection,
        b.is_default !== undefined ? (b.is_default ? 1 : 0) : existing.is_default,
        b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
        b.notes !== undefined ? String(b.notes) : existing.notes,
        existing.id
      );
    });
    res.json({ ok: true });
  });

  app.delete('/api/erp/commissions/rules/:id', ...requireSaleWrite, (req, res) => {
    db.prepare(`DELETE FROM commission_rules WHERE id = ? AND is_default = 0`).run(req.params.id);
    res.json({ ok: true });
  });

  // ── 2. Monthly Targets ──────────────────────────────────────────────────────
  app.get('/api/erp/commissions/targets', ...requireSaleRead, (req, res) => {
    const period = String(req.query.period || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const rows = db.prepare(`
      SELECT ct.*, cr.name AS rule_name
      FROM commission_targets ct
      LEFT JOIN commission_rules cr ON cr.id = ct.rule_id
      WHERE ct.period_key = ?
      ORDER BY ct.employee_name ASC
    `).all(period);
    res.json({ data: rows });
  });

  app.post('/api/erp/commissions/targets', ...requireSaleWrite, (req, res) => {
    const b = req.body || {};
    const period = String(b.period_key || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const empId = Number(b.employee_id) || 0;
    if (!empId) return res.status(400).json({ error: 'กรุณาเลือกพนักงานขาย' });
    const emp = db.prepare(`SELECT id, full_name FROM sale_employees WHERE id = ?`).get(empId);
    const empName = String(b.employee_name || emp?.full_name || `พนักงาน #${empId}`).trim();
    db.prepare(`
      INSERT INTO commission_targets (period_key, employee_id, employee_name, rule_id, target_amount, notes)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(period_key, employee_id) DO UPDATE SET
        employee_name = excluded.employee_name,
        rule_id = excluded.rule_id,
        target_amount = excluded.target_amount,
        notes = excluded.notes
    `).run(period, empId, empName, b.rule_id || null, Number(b.target_amount) || 0, String(b.notes || ''));
    res.json({ ok: true });
  });

  app.delete('/api/erp/commissions/targets/:id', ...requireSaleWrite, (req, res) => {
    db.prepare(`DELETE FROM commission_targets WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });

  // ── 3. Commission Records & Auto-Calculation ────────────────────────────────
  app.get('/api/erp/commissions/records', ...requireSaleRead, (req, res) => {
    const period = String(req.query.period || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const status = String(req.query.status || '').trim();
    let sql = `SELECT * FROM commission_records WHERE period_key = ?`;
    const params = [period];
    if (status) {
      sql += ` AND status = ?`;
      params.push(status);
    }
    sql += ` ORDER BY doc_date DESC, id DESC`;
    const rows = db.prepare(sql).all(...params);
    const summary = {
      total_commission: 0,
      pending_amount: 0,
      eligible_amount: 0,
      approved_amount: 0,
      paid_amount: 0
    };
    for (const r of rows) {
      summary.total_commission = round2(summary.total_commission + (Number(r.commission_amount) || 0));
      if (r.status === 'pending') summary.pending_amount = round2(summary.pending_amount + (Number(r.commission_amount) || 0));
      if (r.status === 'eligible') summary.eligible_amount = round2(summary.eligible_amount + (Number(r.payable_amount) || 0));
      if (r.status === 'approved') summary.approved_amount = round2(summary.approved_amount + (Number(r.payable_amount) || 0));
      if (r.status === 'paid') summary.paid_amount = round2(summary.paid_amount + (Number(r.payable_amount) || 0));
    }
    res.json({ data: rows, summary });
  });

  app.post('/api/erp/commissions/calculate', ...requireSaleWrite, (req, res) => {
    ensureDefaultCommissionRule();
    const period = String(req.body?.period_key || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const defaultRule = db.prepare(`SELECT * FROM commission_rules WHERE is_active = 1 ORDER BY is_default DESC, id ASC LIMIT 1`).get();
    if (!defaultRule) return res.status(400).json({ error: 'ไม่พบกติกาค่าคอมมิชชั่นที่เปิดใช้งาน' });

    const docs = db.prepare(`
      SELECT d.*, COALESCE(se.full_name, '') AS emp_name
      FROM sale_documents d
      LEFT JOIN sale_employees se ON se.id = d.salesperson_id
      WHERE d.doc_type IN ('TX', 'IV')
        AND d.doc_date LIKE ?
        AND d.status NOT IN ('ยกเลิก', 'cancelled')
      ORDER BY d.doc_date ASC, d.id ASC
    `).all(`${period}%`);

    const targets = db.prepare(`SELECT * FROM commission_targets WHERE period_key = ?`).all(period);
    const targetByEmp = new Map(targets.map((t) => [Number(t.employee_id), t]));
    const rulesById = new Map(db.prepare(`SELECT * FROM commission_rules`).all().map((r) => [r.id, r]));

    // Pre-sum net_sales per salesperson for tiered target attainment
    const salesByEmp = new Map();
    for (const d of docs) {
      const empKey = d.salesperson_id ? String(d.salesperson_id) : 'UNASSIGNED';
      salesByEmp.set(empKey, round2((salesByEmp.get(empKey) || 0) + (Number(d.price_before_vat) || 0)));
    }

    let calculated = 0;
    withImmediateTx(() => {
      for (const d of docs) {
        const empId = d.salesperson_id || null;
        const empName = String(d.emp_name || (empId ? `พนักงาน #${empId}` : 'ไม่ระบุพนักงานขาย')).trim();
        const existing = db.prepare(`SELECT id, status FROM commission_records WHERE period_key = ? AND doc_id = ? AND employee_name = ?`).get(period, d.id, empName);
        if (existing && (existing.status === 'approved' || existing.status === 'paid')) continue;

        const targetRow = empId ? targetByEmp.get(Number(empId)) : null;
        const rule = (targetRow?.rule_id && rulesById.get(targetRow.rule_id)) || defaultRule;

        const netSales = round2(Number(d.price_before_vat) || 0);
        const totalCost = round2(Number(d.total_cost) || 0);
        const grossProfit = round2(d.gross_profit !== undefined && d.gross_profit !== null ? Number(d.gross_profit) : netSales - totalCost);
        const marginPct = netSales > 0 ? round2((grossProfit / netSales) * 100) : 0;

        const empSales = salesByEmp.get(empId ? String(empId) : 'UNASSIGNED') || netSales;
        const attainmentPct = targetRow && Number(targetRow.target_amount) > 0
          ? round2((empSales / Number(targetRow.target_amount)) * 100)
          : 100;

        const appliedRate = rule.rate_type === 'flat'
          ? Number(rule.flat_rate) || 0
          : resolveTierRate(rule.tiers_json, attainmentPct, rule.flat_rate);

        const baseAmount = rule.calc_base === 'net_sales' ? netSales : Math.max(0, grossProfit);
        const commissionAmt = round2((baseAmount * appliedRate) / 100);

        const grandTotal = Number(d.grand_total) || 0;
        const paidAmt = Number(d.paid_amount) || 0;
        const collectedRatio = grandTotal > 0 ? Math.min(1, round2(paidAmt / grandTotal)) : 0;

        let status = 'pending';
        let reason = '';
        let payableAmt = 0;

        if (marginPct < Number(rule.min_margin_pct || 0)) {
          status = 'ineligible';
          reason = `กำไรขั้นต้น ${marginPct}% ต่ำกว่าเกณฑ์ขั้นต่ำ ${rule.min_margin_pct}%`;
        } else if (!rule.require_collection) {
          status = 'eligible';
          payableAmt = commissionAmt;
        } else if (collectedRatio > 0) {
          status = 'eligible';
          payableAmt = round2(commissionAmt * collectedRatio);
        } else {
          status = 'pending';
          payableAmt = 0;
        }

        db.prepare(`
          INSERT INTO commission_records (
            period_key, employee_id, employee_name, doc_id, doc_number, doc_date, customer_name,
            rule_id, rule_name, calc_base, net_sales, total_cost, gross_profit, margin_percent,
            collected_ratio, applied_rate, commission_amount, payable_amount, status, ineligible_reason
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(period_key, doc_id, employee_name) DO UPDATE SET
            rule_id = excluded.rule_id,
            rule_name = excluded.rule_name,
            calc_base = excluded.calc_base,
            net_sales = excluded.net_sales,
            total_cost = excluded.total_cost,
            gross_profit = excluded.gross_profit,
            margin_percent = excluded.margin_percent,
            collected_ratio = excluded.collected_ratio,
            applied_rate = excluded.applied_rate,
            commission_amount = excluded.commission_amount,
            payable_amount = excluded.payable_amount,
            status = excluded.status,
            ineligible_reason = excluded.ineligible_reason
        `).run(
          period, empId, empName, d.id, d.doc_number, d.doc_date, d.customer_name || '',
          rule.id, rule.name, rule.calc_base, netSales, totalCost, grossProfit, marginPct,
          collectedRatio, appliedRate, commissionAmt, payableAmt, status, reason
        );
        calculated++;
      }
    });

    logActivity(req.user, 'CALCULATE', 'commission', null, `คำนวณค่าคอมมิชชั่นงวด ${period} (${calculated} รายการ)`, req);
    res.json({ ok: true, calculated });
  });

  app.post('/api/erp/commissions/approve', ...requireSaleWrite, (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ error: 'กรุณาเลือกรายการที่ต้องการอนุมัติ' });
    const upd = db.prepare(`
      UPDATE commission_records
      SET status = 'approved', approved_by = ?, approved_at = datetime('now', 'localtime')
      WHERE id = ? AND status = 'eligible'
    `);
    let count = 0;
    withImmediateTx(() => {
      for (const id of ids) {
        count += upd.run(req.user?.id || null, id).changes;
      }
    });
    res.json({ ok: true, approved: count });
  });

  app.post('/api/erp/commissions/pay', ...requireFinanceWrite, (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    if (ids.length === 0) return res.status(400).json({ error: 'กรุณาเลือกรายการที่อนุมัติแล้วเพื่อออกใบสำคัญจ่าย (PV)' });
    const pvDate = String(req.body?.payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const whtRate = Number(req.body?.wht_rate) || 0;
    const paymentMethod = String(req.body?.payment_method || 'โอนเงินธนาคาร');
    const bankAccountId = req.body?.bank_account_id ? Number(req.body.bank_account_id) : null;

    const rows = ids
      .map((id) => db.prepare(`SELECT * FROM commission_records WHERE id = ? AND status = 'approved'`).get(id))
      .filter(Boolean);
    if (rows.length === 0) return res.status(400).json({ error: 'ไม่พบรายการสถานะ "อนุมัติแล้ว" ที่เลือก' });

    const byEmp = new Map();
    for (const r of rows) {
      const k = r.employee_name;
      if (!byEmp.has(k)) byEmp.set(k, []);
      byEmp.get(k).push(r);
    }

    const createdPvs = [];
    withImmediateTx(() => {
      for (const [empName, empRows] of byEmp.entries()) {
        const gross = round2(empRows.reduce((s, r) => s + (Number(r.payable_amount) || 0), 0));
        if (gross <= 0) continue;
        const wht = round2((gross * whtRate) / 100);
        const netPaid = round2(gross - wht);
        const pvNo = generateNextDocSequence('PV', pvDate);
        const pvInfo = db.prepare(`
          INSERT INTO payment_vouchers (pv_number, pv_date, payee_name, payment_method, bank_account_id, gross_amount, wht_amount, net_paid, status, notes, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'จ่ายแล้ว', ?, ?)
        `).run(pvNo, pvDate, empName, paymentMethod, bankAccountId, gross, wht, netPaid, `จ่ายค่าคอมมิชชั่น ${empRows[0].period_key} (${empRows.length} บิล)`, req.user?.id || null);
        const pvId = pvInfo.lastInsertRowid;

        for (const r of empRows) {
          db.prepare(`
            UPDATE commission_records
            SET status = 'paid', pv_id = ?, pv_number = ?, paid_at = datetime('now', 'localtime')
            WHERE id = ?
          `).run(pvId, pvNo, r.id);
        }

        try {
          const expAcc = db.prepare(`SELECT code FROM chart_of_accounts WHERE code IN ('52100','5201','52110','51200') AND is_active = 1 LIMIT 1`).get()?.code;
          const cashAcc = db.prepare(`SELECT code FROM chart_of_accounts WHERE code IN ('11120','11110','1102','1101') AND is_active = 1 LIMIT 1`).get()?.code;
          const whtAcc = wht > 0 ? db.prepare(`SELECT code FROM chart_of_accounts WHERE code IN ('21410','21310','2102') AND is_active = 1 LIMIT 1`).get()?.code : null;
          if (expAcc && cashAcc) {
            const lines = [{ account_code: expAcc, debit: gross, credit: 0, description: `ค่าคอมมิชชั่นขาย ${empName} (${pvNo})` }];
            if (wht > 0 && whtAcc) {
              lines.push({ account_code: cashAcc, debit: 0, credit: netPaid, description: `จ่ายค่าคอมมิชชั่นสุทธิ (${pvNo})` });
              lines.push({ account_code: whtAcc, debit: 0, credit: wht, description: `ภาษีหัก ณ ที่จ่าย (${pvNo})` });
            } else {
              lines.push({ account_code: cashAcc, debit: 0, credit: gross, description: `จ่ายค่าคอมมิชชั่น (${pvNo})` });
            }
            postJournalEntry({
              entry_date: pvDate,
              journal_type: 'PV',
              reference_type: 'payment_voucher',
              reference_id: pvId,
              reference_no: pvNo,
              description: `จ่ายค่าคอมมิชชั่น ${empName} (${pvNo})`,
              lines,
              created_by: req.user?.id || null
            });
          }
        } catch {}

        createdPvs.push({ pv_id: pvId, pv_number: pvNo, payee: empName, net_paid: netPaid });
      }
    });

    logActivity(req.user, 'PAY', 'commission', null, `ออกใบสำคัญจ่ายค่าคอมมิชชั่น ${createdPvs.length} ฉบับ`, req);
    res.json({ ok: true, created_pvs: createdPvs });
  });
}

module.exports = { registerCommissionRoutes };
