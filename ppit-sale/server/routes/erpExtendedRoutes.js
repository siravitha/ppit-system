const { db, logActivity, withImmediateTx } = require('../../../server/db');
const { round2, postJournalEntry } = require('../../../server/accountingEngine');
const { authenticate, requirePermission } = require('../../../server/auth');

function nextRunningNo(table, col, prefix) {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const like = `${prefix}-${ym}-%`;
  const row = db.prepare(`SELECT ${col} AS no FROM ${table} WHERE ${col} LIKE ? ORDER BY id DESC LIMIT 1`).get(like);
  let seq = 1;
  if (row && row.no) {
    const m = String(row.no).match(/(\d+)$/);
    if (m) seq = parseInt(m[1], 10) + 1;
  }
  return `${prefix}-${ym}-${String(seq).padStart(4, '0')}`;
}

function registerErpExtendedRoutes(app) {
  const requireSaleRead = [authenticate, requirePermission('page_sale')];
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];
  const requireAccWrite = [authenticate, requirePermission('can_write_accounting')];

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. STOCK TAKE (ตรวจนับสต็อกประจำงวด)
  // ═══════════════════════════════════════════════════════════════════════════
  app.get('/api/erp/stock-takes', ...requireSaleRead, (_req, res) => {
    const rows = db.prepare(`
      SELECT st.*,
        (SELECT COUNT(*) FROM stock_take_items i WHERE i.stock_take_id = st.id) AS item_count,
        (SELECT COUNT(*) FROM stock_take_items i WHERE i.stock_take_id = st.id AND ABS(COALESCE(i.variance_qty, 0)) > 0.0001) AS diff_count,
        (SELECT COALESCE(SUM(i.variance_qty * i.unit_cost), 0) FROM stock_take_items i WHERE i.stock_take_id = st.id) AS variance_value
      FROM stock_takes st
      ORDER BY st.id DESC
    `).all();
    res.json({ data: rows });
  });

  app.get('/api/erp/stock-takes/:id', ...requireSaleRead, (req, res) => {
    const st = db.prepare(`SELECT * FROM stock_takes WHERE id = ?`).get(req.params.id);
    if (!st) return res.status(404).json({ error: 'ไม่พบใบตรวจนับสต็อก' });
    const items = db.prepare(`SELECT * FROM stock_take_items WHERE stock_take_id = ? ORDER BY id ASC`).all(st.id);
    res.json({ data: { ...st, items } });
  });

  app.post('/api/erp/stock-takes', ...requireSaleWrite, (req, res) => {
    const { take_date, warehouse_id = null, category = '', notes = '' } = req.body || {};
    const dt = String(take_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const id = withImmediateTx(() => {
      const docNo = nextRunningNo('stock_takes', 'doc_no', 'STK');
      const info = db.prepare(`
        INSERT INTO stock_takes (doc_no, take_date, warehouse_id, category, status, notes, created_by)
        VALUES (?, ?, ?, ?, 'draft', ?, ?)
      `).run(docNo, dt, warehouse_id || null, String(category || ''), String(notes || ''), req.user?.id || null);
      const stId = info.lastInsertRowid;

      let sql = `SELECT id, product_code, name, unit, COALESCE(stock_qty, 0) AS stock_qty, COALESCE(cost_price, 0) AS cost_price FROM products WHERE is_active = 1 AND item_type = 'product'`;
      const params = [];
      if (category) {
        sql += ` AND category = ?`;
        params.push(category);
      }
      sql += ` ORDER BY product_code ASC, name ASC`;
      const prods = db.prepare(sql).all(...params);
      const insItem = db.prepare(`
        INSERT INTO stock_take_items (stock_take_id, product_id, product_code, product_name, unit, system_qty, counted_qty, variance_qty, unit_cost)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `);
      for (const p of prods) {
        let sysQty = Number(p.stock_qty) || 0;
        if (warehouse_id) {
          const ws = db.prepare(`SELECT qty FROM warehouse_stocks WHERE warehouse_id = ? AND product_id = ?`).get(warehouse_id, p.id);
          if (ws) sysQty = Number(ws.qty) || 0;
        }
        insItem.run(stId, p.id, p.product_code || '', p.name, p.unit || 'หน่วย', sysQty, sysQty, Number(p.cost_price) || 0);
      }
      return stId;
    });
    logActivity(req.user, 'CREATE', 'stock_take', id, 'สร้างใบตรวจนับสต็อกประจำงวด', req);
    res.json({ ok: true, id });
  });

  app.put('/api/erp/stock-takes/:id/items', ...requireSaleWrite, (req, res) => {
    const st = db.prepare(`SELECT * FROM stock_takes WHERE id = ?`).get(req.params.id);
    if (!st) return res.status(404).json({ error: 'ไม่พบใบตรวจนับสต็อก' });
    if (st.status !== 'draft') return res.status(400).json({ error: 'แก้ไขได้เฉพาะใบตรวจนับสถานะร่าง' });
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const upd = db.prepare(`UPDATE stock_take_items SET counted_qty = ?, variance_qty = ROUND(? - system_qty, 4), note = ? WHERE id = ? AND stock_take_id = ?`);
    withImmediateTx(() => {
      for (const it of items) {
        const cq = Number(it.counted_qty) || 0;
        upd.run(cq, cq, String(it.note || ''), it.id, st.id);
      }
    });
    res.json({ ok: true });
  });

  app.post('/api/erp/stock-takes/:id/approve', ...requireSaleWrite, (req, res) => {
    const st = db.prepare(`SELECT * FROM stock_takes WHERE id = ?`).get(req.params.id);
    if (!st) return res.status(404).json({ error: 'ไม่พบใบตรวจนับสต็อก' });
    if (st.status !== 'draft') return res.status(400).json({ error: 'ใบตรวจนับนี้ถูกดำเนินการไปแล้ว' });

    const items = db.prepare(`SELECT * FROM stock_take_items WHERE stock_take_id = ?`).all(st.id);
    withImmediateTx(() => {
      let totalVarianceValue = 0;
      for (const it of items) {
        const diff = round2((Number(it.counted_qty) || 0) - (Number(it.system_qty) || 0));
        if (Math.abs(diff) < 0.0001) continue;
        const prod = db.prepare(`SELECT id, stock_qty FROM products WHERE id = ?`).get(it.product_id);
        if (!prod) continue;
        const newBal = round2((Number(prod.stock_qty) || 0) + diff);
        db.prepare(`UPDATE products SET stock_qty = ? WHERE id = ?`).run(newBal, prod.id);
        if (st.warehouse_id) {
          db.prepare(`
            INSERT INTO warehouse_stocks (warehouse_id, product_id, qty) VALUES (?, ?, ?)
            ON CONFLICT(warehouse_id, product_id) DO UPDATE SET qty = excluded.qty
          `).run(st.warehouse_id, prod.id, Number(it.counted_qty) || 0);
        }
        db.prepare(`
          INSERT INTO product_stock_movements (product_id, movement_type, qty_change, balance_after, unit_cost, ref_doc_type, ref_doc_no, notes, warehouse_id, created_by)
          VALUES (?, 'ADJUST', ?, ?, ?, 'STOCK_TAKE', ?, ?, ?, ?)
        `).run(prod.id, diff, newBal, Number(it.unit_cost) || 0, st.doc_no, `ตรวจนับสต็อก ${st.doc_no}`, st.warehouse_id || null, req.user?.id || null);
        totalVarianceValue = round2(totalVarianceValue + diff * (Number(it.unit_cost) || 0));
      }

      db.prepare(`UPDATE stock_takes SET status = 'approved', approved_by = ?, approved_at = datetime('now', 'localtime') WHERE id = ?`)
        .run(req.user?.id || null, st.id);

      if (Math.abs(totalVarianceValue) >= 0.01) {
        try {
          const invAcc = db.prepare(`SELECT code FROM chart_of_accounts WHERE code IN ('11500','11510','1105') AND is_active = 1 LIMIT 1`).get()?.code;
          const adjAcc = db.prepare(`SELECT code FROM chart_of_accounts WHERE code IN ('51200','5102','52900','42900') AND is_active = 1 LIMIT 1`).get()?.code;
          if (invAcc && adjAcc) {
            const amt = Math.abs(totalVarianceValue);
            const lines = totalVarianceValue > 0
              ? [{ account_code: invAcc, debit: amt, credit: 0, description: `ปรับเพิ่มสต็อก (${st.doc_no})` }, { account_code: adjAcc, debit: 0, credit: amt, description: `ผลต่างตรวจนับสต็อก (${st.doc_no})` }]
              : [{ account_code: adjAcc, debit: amt, credit: 0, description: `ผลต่างขาดสต็อก (${st.doc_no})` }, { account_code: invAcc, debit: 0, credit: amt, description: `ปรับลดสต็อก (${st.doc_no})` }];
            postJournalEntry({
              entry_date: st.take_date,
              journal_type: 'JV',
              reference_type: 'stock_take',
              reference_id: st.id,
              reference_no: st.doc_no,
              description: `ปรับปรุงผลต่างจากการตรวจนับสต็อก ${st.doc_no}`,
              lines,
              created_by: req.user?.id || null
            });
          }
        } catch {}
      }
    });
    logActivity(req.user, 'APPROVE', 'stock_take', st.id, `อนุมัติใบตรวจนับสต็อก ${st.doc_no}`, req);
    res.json({ ok: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. SALES RETURN (รับคืนสินค้าเข้าคลังจากลูกค้า)
  // ═══════════════════════════════════════════════════════════════════════════
  app.get('/api/erp/sales-returns', ...requireSaleRead, (_req, res) => {
    const rows = db.prepare(`
      SELECT sr.*, (SELECT COUNT(*) FROM sales_return_items i WHERE i.return_id = sr.id) AS item_count
      FROM sales_returns sr
      ORDER BY sr.id DESC
    `).all();
    res.json({ data: rows });
  });

  app.get('/api/erp/sales-returns/eligible-docs', ...requireSaleRead, (_req, res) => {
    const rows = db.prepare(`
      SELECT id, doc_type, doc_number, doc_date, customer_name, grand_total
      FROM sale_documents
      WHERE doc_type IN ('TX', 'IV', 'DO') AND status != 'cancelled'
      ORDER BY id DESC LIMIT 100
    `).all();
    res.json({ data: rows });
  });

  app.get('/api/erp/sales-returns/:id', ...requireSaleRead, (req, res) => {
    const sr = db.prepare(`SELECT * FROM sales_returns WHERE id = ?`).get(req.params.id);
    if (!sr) return res.status(404).json({ error: 'ไม่พบใบรับคืนสินค้า' });
    const items = db.prepare(`SELECT * FROM sales_return_items WHERE return_id = ? ORDER BY id ASC`).all(sr.id);
    res.json({ data: { ...sr, items } });
  });

  app.post('/api/erp/sales-returns', ...requireSaleWrite, (req, res) => {
    const { return_date, ref_doc_type = '', ref_doc_id = null, ref_doc_no = '', customer_name, reason = '', notes = '', items = [] } = req.body || {};
    if (!String(customer_name || '').trim()) return res.status(400).json({ error: 'กรุณาระบุชื่อลูกค้า' });
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'กรุณาระบุรายการสินค้าที่รับคืนอย่างน้อย 1 รายการ' });

    const dt = String(return_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const id = withImmediateTx(() => {
      const returnNo = nextRunningNo('sales_returns', 'return_no', 'SRN');
      let total = 0;
      const normalizedItems = items.map((it) => {
        const qty = Number(it.qty) || 1;
        const price = Number(it.unit_price) || 0;
        const lineTotal = round2(qty * price);
        total = round2(total + lineTotal);
        return { ...it, qty, price, lineTotal };
      });

      const info = db.prepare(`
        INSERT INTO sales_returns (return_no, return_date, ref_doc_type, ref_doc_id, ref_doc_no, customer_name, reason, total_amount, status, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
      `).run(returnNo, dt, String(ref_doc_type || ''), ref_doc_id || null, String(ref_doc_no || ''), String(customer_name).trim(), String(reason || ''), total, String(notes || ''), req.user?.id || null);
      const srId = info.lastInsertRowid;

      const insItem = db.prepare(`
        INSERT INTO sales_return_items (return_id, product_id, product_code, description, qty, unit, unit_price, line_total, serial_no, restock)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const it of normalizedItems) {
        const restock = it.restock === false || it.restock === 0 ? 0 : 1;
        insItem.run(srId, it.product_id || null, String(it.product_code || ''), String(it.description || 'สินค้าคืน'), it.qty, String(it.unit || 'หน่วย'), it.price, it.lineTotal, String(it.serial_no || ''), restock);
        if (restock && it.product_id) {
          const prod = db.prepare(`SELECT id, stock_qty, cost_price FROM products WHERE id = ?`).get(it.product_id);
          if (prod) {
            const newBal = round2((Number(prod.stock_qty) || 0) + it.qty);
            db.prepare(`UPDATE products SET stock_qty = ? WHERE id = ?`).run(newBal, prod.id);
            db.prepare(`
              INSERT INTO product_stock_movements (product_id, movement_type, qty_change, balance_after, unit_cost, ref_doc_type, ref_doc_no, notes, created_by)
              VALUES (?, 'IN', ?, ?, ?, 'SALES_RETURN', ?, ?, ?)
            `).run(prod.id, it.qty, newBal, Number(prod.cost_price) || 0, returnNo, `รับคืนสินค้าจากลูกค้า (${customer_name})`, req.user?.id || null);
          }
        }
        if (it.serial_no) {
          try {
            db.prepare(`UPDATE product_serials SET status = 'in_stock' WHERE serial_no = ?`).run(String(it.serial_no).trim());
          } catch {}
        }
      }
      return srId;
    });
    logActivity(req.user, 'CREATE', 'sales_return', id, 'บันทึกรับคืนสินค้าเข้าคลัง', req);
    res.json({ ok: true, id });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. RMA / WARRANTY SERVICE (ทะเบียนเคลมสินค้า & บริการหลังการขาย)
  // ═══════════════════════════════════════════════════════════════════════════
  app.get('/api/erp/rma', ...requireSaleRead, (req, res) => {
    const status = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim();
    let sql = `SELECT * FROM rma_tickets WHERE 1=1`;
    const params = [];
    if (status) {
      sql += ` AND status = ?`;
      params.push(status);
    }
    if (q) {
      sql += ` AND (rma_no LIKE ? OR customer_name LIKE ? OR product_name LIKE ? OR serial_no LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    sql += ` ORDER BY id DESC`;
    res.json({ data: db.prepare(sql).all(...params) });
  });

  app.post('/api/erp/rma', ...requireSaleWrite, (req, res) => {
    const b = req.body || {};
    if (!String(b.customer_name || '').trim() || !String(b.product_name || '').trim() || !String(b.issue_desc || '').trim()) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อลูกค้า, สินค้า และอาการเสีย' });
    }
    const dt = String(b.received_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const rmaNo = nextRunningNo('rma_tickets', 'rma_no', 'RMA');
    const info = db.prepare(`
      INSERT INTO rma_tickets (rma_no, received_date, customer_name, customer_phone, product_id, product_name, serial_no, warranty_status, issue_desc, vendor_name, vendor_rma_no, status, repair_cost, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?)
    `).run(
      rmaNo, dt, String(b.customer_name).trim(), String(b.customer_phone || ''),
      b.product_id || null, String(b.product_name).trim(), String(b.serial_no || ''),
      b.warranty_status === 'out_of_warranty' ? 'out_of_warranty' : 'in_warranty',
      String(b.issue_desc).trim(), String(b.vendor_name || ''), String(b.vendor_rma_no || ''),
      Number(b.repair_cost) || 0, String(b.notes || ''), req.user?.id || null
    );
    logActivity(req.user, 'CREATE', 'rma', info.lastInsertRowid, `เปิดใบรับซ่อม/เคลม ${rmaNo}`, req);
    res.json({ ok: true, id: info.lastInsertRowid, rma_no: rmaNo });
  });

  app.put('/api/erp/rma/:id', ...requireSaleWrite, (req, res) => {
    const existing = db.prepare(`SELECT * FROM rma_tickets WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบใบรับซ่อม/เคลม' });
    const b = req.body || {};
    db.prepare(`
      UPDATE rma_tickets
      SET status = COALESCE(?, status),
          vendor_name = COALESCE(?, vendor_name),
          vendor_rma_no = COALESCE(?, vendor_rma_no),
          repair_cost = COALESCE(?, repair_cost),
          resolution = COALESCE(?, resolution),
          notes = COALESCE(?, notes),
          updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      b.status || null, b.vendor_name ?? null, b.vendor_rma_no ?? null,
      b.repair_cost !== undefined ? Number(b.repair_cost) || 0 : null,
      b.resolution ?? null, b.notes ?? null, existing.id
    );
    res.json({ ok: true });
  });

  app.delete('/api/erp/rma/:id', ...requireSaleWrite, (req, res) => {
    db.prepare(`DELETE FROM rma_tickets WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PDC CHEQUES (ทะเบียนเช็ครับ / เช็คจ่ายล่วงหน้า)
  // ═══════════════════════════════════════════════════════════════════════════
  app.get('/api/erp/pdc', ...requireSaleRead, (req, res) => {
    const direction = String(req.query.direction || '').trim();
    const status = String(req.query.status || '').trim();
    let sql = `SELECT * FROM pdc_cheques WHERE 1=1`;
    const params = [];
    if (direction) {
      sql += ` AND direction = ?`;
      params.push(direction);
    }
    if (status) {
      sql += ` AND status = ?`;
      params.push(status);
    }
    sql += ` ORDER BY due_date ASC, id DESC`;
    const rows = db.prepare(sql).all(...params);
    res.json({ data: rows });
  });

  app.post('/api/erp/pdc', ...requireSaleWrite, (req, res) => {
    const b = req.body || {};
    if (!String(b.cheque_no || '').trim() || !String(b.bank_name || '').trim() || !String(b.party_name || '').trim()) {
      return res.status(400).json({ error: 'กรุณาระบุเลขที่เช็ค, ธนาคาร และชื่อคู่ค้า/ผู้สั่งจ่าย' });
    }
    const amt = round2(Number(b.amount) || 0);
    if (amt <= 0) return res.status(400).json({ error: 'จำนวนเงินหน้าเช็คต้องมากกว่า 0' });
    const today = new Date().toISOString().slice(0, 10);
    const info = db.prepare(`
      INSERT INTO pdc_cheques (cheque_no, direction, bank_name, branch, cheque_date, due_date, amount, party_name, doc_ref, bank_account_id, status, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(
      String(b.cheque_no).trim(),
      b.direction === 'out' ? 'out' : 'in',
      String(b.bank_name).trim(),
      String(b.branch || ''),
      String(b.cheque_date || today).slice(0, 10),
      String(b.due_date || today).slice(0, 10),
      amt,
      String(b.party_name).trim(),
      String(b.doc_ref || ''),
      b.bank_account_id || null,
      String(b.notes || ''),
      req.user?.id || null
    );
    logActivity(req.user, 'CREATE', 'pdc_cheque', info.lastInsertRowid, `บันทึกเช็ค ${b.cheque_no}`, req);
    res.json({ ok: true, id: info.lastInsertRowid });
  });

  app.put('/api/erp/pdc/:id/status', ...requireSaleWrite, (req, res) => {
    const chq = db.prepare(`SELECT * FROM pdc_cheques WHERE id = ?`).get(req.params.id);
    if (!chq) return res.status(404).json({ error: 'ไม่พบข้อมูลเช็ค' });
    const { status, cleared_date = '', notes = '' } = req.body || {};
    if (!['pending', 'deposited', 'cleared', 'bounced', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'สถานะเช็คไม่ถูกต้อง' });
    }
    const cDate = status === 'cleared' ? String(cleared_date || new Date().toISOString().slice(0, 10)).slice(0, 10) : chq.cleared_date;
    db.prepare(`
      UPDATE pdc_cheques
      SET status = ?, cleared_date = ?, notes = CASE WHEN ? != '' THEN ? ELSE notes END, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(status, cDate, String(notes || ''), String(notes || ''), chq.id);
    res.json({ ok: true });
  });

  app.delete('/api/erp/pdc/:id', ...requireSaleWrite, (req, res) => {
    db.prepare(`DELETE FROM pdc_cheques WHERE id = ? AND status IN ('pending', 'cancelled')`).run(req.params.id);
    res.json({ ok: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. YEAR-END CLOSING (ปิดบัญชีสิ้นปี & ยกยอดอัตโนมัติ)
  // ═══════════════════════════════════════════════════════════════════════════
  function computeYearEndSummary(yearStr) {
    const y = String(yearStr || new Date().getFullYear()).slice(0, 4);
    const start = `${y}-01-01`;
    const end = `${y}-12-31`;
    const rows = db.prepare(`
      SELECT coa.code, coa.name, coa.account_type,
        COALESCE(SUM(jl.debit), 0) AS sum_dr,
        COALESCE(SUM(jl.credit), 0) AS sum_cr
      FROM chart_of_accounts coa
      LEFT JOIN journal_lines jl ON jl.account_code = coa.code
      LEFT JOIN journal_entries je ON je.id = jl.entry_id AND je.status = 'posted' AND je.entry_date BETWEEN ? AND ?
      WHERE coa.account_type IN ('revenue', 'expense')
      GROUP BY coa.code
      HAVING ABS(sum_dr) > 0.001 OR ABS(sum_cr) > 0.001
      ORDER BY coa.code ASC
    `).all(start, end);

    let totalRevenue = 0;
    let totalExpense = 0;
    const accounts = rows.map((r) => {
      const bal = r.account_type === 'revenue' ? round2(r.sum_cr - r.sum_dr) : round2(r.sum_dr - r.sum_cr);
      if (r.account_type === 'revenue') totalRevenue = round2(totalRevenue + bal);
      else totalExpense = round2(totalExpense + bal);
      return { ...r, balance: bal };
    });
    const closedCount = db.prepare(`SELECT COUNT(*) AS c FROM accounting_periods WHERE period_key LIKE ? AND is_closed = 1`).get(`${y}-%`)?.c || 0;
    const closingEntry = db.prepare(`SELECT id, entry_no, entry_date FROM journal_entries WHERE reference_type = 'year_end_close' AND reference_no = ? AND status = 'posted' LIMIT 1`).get(`CLOSE-${y}`);
    return {
      year: y,
      total_revenue: totalRevenue,
      total_expense: totalExpense,
      net_profit: round2(totalRevenue - totalExpense),
      closed_months: closedCount,
      closing_entry: closingEntry || null,
      accounts
    };
  }

  app.get('/api/erp/year-end/preview', ...requireSaleRead, (req, res) => {
    const year = String(req.query.year || new Date().getFullYear()).slice(0, 4);
    res.json({ data: computeYearEndSummary(year) });
  });

  app.post('/api/erp/year-end/close', ...requireAccWrite, (req, res) => {
    const y = String(req.body?.year || new Date().getFullYear()).slice(0, 4);
    if (!/^\d{4}$/.test(y)) return res.status(400).json({ error: 'ปีบัญชีไม่ถูกต้อง' });
    const summary = computeYearEndSummary(y);
    if (summary.closing_entry) {
      return res.status(400).json({ error: `ปีบัญชี ${Number(y) + 543} ปิดบัญชีสิ้นปีแล้ว (${summary.closing_entry.entry_no})` });
    }

    const reAcc = db.prepare(`
      SELECT code FROM chart_of_accounts
      WHERE code IN ('32000', '32100', '3201', '3102') AND is_active = 1
      ORDER BY code ASC LIMIT 1
    `).get()?.code || db.prepare(`SELECT code FROM chart_of_accounts WHERE account_type = 'equity' AND is_control = 0 AND is_active = 1 ORDER BY code DESC LIMIT 1`).get()?.code;

    if (!reAcc) return res.status(400).json({ error: 'ไม่พบบัญชีกำไรสะสม (หมวด 3) ในผังบัญชี' });

    const closingEntryId = withImmediateTx(() => {
      const lines = [];
      for (const acc of summary.accounts) {
        if (Math.abs(acc.balance) < 0.01) continue;
        if (acc.account_type === 'revenue') {
          lines.push({
            account_code: acc.code,
            debit: acc.balance > 0 ? acc.balance : 0,
            credit: acc.balance < 0 ? Math.abs(acc.balance) : 0,
            description: `ปิดบัญชีรายได้สิ้นปี ${y}`
          });
        } else {
          lines.push({
            account_code: acc.code,
            debit: acc.balance < 0 ? Math.abs(acc.balance) : 0,
            credit: acc.balance > 0 ? acc.balance : 0,
            description: `ปิดบัญชีค่าใช้จ่ายสิ้นปี ${y}`
          });
        }
      }
      let jeId = null;
      if (lines.length > 0 && Math.abs(summary.net_profit) >= 0.01) {
        lines.push({
          account_code: reAcc,
          debit: summary.net_profit < 0 ? Math.abs(summary.net_profit) : 0,
          credit: summary.net_profit > 0 ? summary.net_profit : 0,
          description: `โอนกำไร(ขาดทุน)สุทธิเข้ากำไรสะสม ปี ${y}`
        });
        jeId = postJournalEntry({
          entry_date: `${y}-12-31`,
          journal_type: 'JV',
          reference_type: 'year_end_close',
          reference_no: `CLOSE-${y}`,
          description: `ปิดบัญชีสิ้นปี ${Number(y) + 543} (${y})`,
          lines,
          created_by: req.user?.id || null
        });
      }
      for (let m = 1; m <= 12; m++) {
        const pk = `${y}-${String(m).padStart(2, '0')}`;
        db.prepare(`
          INSERT INTO accounting_periods (period_key, is_closed, closed_at, closed_by, notes)
          VALUES (?, 1, datetime('now', 'localtime'), ?, ?)
          ON CONFLICT(period_key) DO UPDATE SET is_closed = 1, closed_at = datetime('now', 'localtime'), closed_by = excluded.closed_by
        `).run(pk, req.user?.id || null, `ปิดบัญชีสิ้นปี ${y}`);
      }
      return jeId;
    });

    logActivity(req.user, 'CLOSE_YEAR', 'accounting', closingEntryId, `ปิดบัญชีสิ้นปี ${y}`, req);
    res.json({ ok: true, closing_entry_id: closingEntryId, net_profit: summary.net_profit });
  });
}

module.exports = { registerErpExtendedRoutes };
