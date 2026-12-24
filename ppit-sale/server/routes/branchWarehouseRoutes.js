const multer = require('multer');
const ExcelJS = require('exceljs');
const { syncSaleStock, seedWarehouse } = require('../stock');
const {
  db,
  logActivity,
  withImmediateTx,
  generateNextDocSequence
} = require('../../../server/db');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { autoPostSaleDocument, autoPostSalePayment, postJournalEntry, assertPeriodOpen } = require('../../../server/accountingEngine');

const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function syncProductTotalStock(productId) {
  const sumRow = db
    .prepare(`SELECT COALESCE(SUM(qty_on_hand), 0) AS total FROM warehouse_stocks WHERE product_id = ?`)
    .get(productId);
  const total = round2(sumRow?.total || 0);
  db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(total, productId);
  return total;
}

function registerBranchWarehouseRoutes(app) {
  const requireSaleRead = [authenticate, requirePermission('page_sale')];
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];
  const requireExport = [authenticateDownload('report'), requirePermission('can_export')];
  const requirePurchaseRead = [authenticate, requirePermission('page_purchasing')];
  const requireAccountingRead = [authenticate, requirePermission('page_accounting')];

  // ── Export / Import Branches & Warehouses (Excel 2 Sheets) ─────────────────
  app.get('/api/branches-warehouses/export', ...requireExport, async (req, res) => {
    const branches = db.prepare(`SELECT * FROM branches ORDER BY is_headquarters DESC, code ASC`).all();
    const warehouses = db
      .prepare(
        `SELECT w.*, b.code AS branch_code
         FROM warehouses w
         LEFT JOIN branches b ON b.id = w.branch_id
         ORDER BY w.is_default DESC, w.code ASC`
      )
      .all();

    const wb = new ExcelJS.Workbook();
    const wsB = wb.addWorksheet('สาขา', { views: [{ state: 'frozen', ySplit: 1 }] });
    wsB.columns = ['รหัสสาขา', 'ชื่อสาขา', 'เลขผู้เสียภาษี', 'ที่อยู่', 'โทรศัพท์', 'สำนักงานใหญ่', 'สถานะ'].map((h) => ({
      header: h,
      key: h,
      width: Math.max(15, h.length + 6)
    }));
    for (const b of branches) {
      wsB.addRow({
        รหัสสาขา: b.code || '',
        ชื่อสาขา: b.name || '',
        เลขผู้เสียภาษี: b.tax_id || '',
        ที่อยู่: b.address || '',
        โทรศัพท์: b.phone || '',
        สำนักงานใหญ่: b.is_headquarters ? 'ใช่' : 'ไม่',
        สถานะ: b.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'
      });
    }
    wsB.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsB.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };

    const wsW = wb.addWorksheet('คลังสินค้า', { views: [{ state: 'frozen', ySplit: 1 }] });
    wsW.columns = ['รหัสคลัง', 'ชื่อคลัง', 'รหัสสาขา', 'ที่อยู่คลัง', 'คลังหลัก', 'สถานะ'].map((h) => ({
      header: h,
      key: h,
      width: Math.max(15, h.length + 6)
    }));
    for (const w of warehouses) {
      wsW.addRow({
        รหัสคลัง: w.code || '',
        ชื่อคลัง: w.name || '',
        รหัสสาขา: w.branch_code || '',
        ที่อยู่คลัง: w.address || '',
        คลังหลัก: w.is_default ? 'ใช่' : 'ไม่',
        สถานะ: w.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'
      });
    }
    wsW.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsW.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };

    const buf = await wb.xlsx.writeBuffer();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ppit-branches-warehouses-${stamp}.xlsx"`);
    res.send(Buffer.from(buf));
  });

  app.post('/api/branches-warehouses/import-excel', ...requireSaleWrite, uploadExcel.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel (.xlsx)' });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(req.file.buffer);
      if (!wb.worksheets.length) return res.status(400).json({ error: 'ไม่พบชีตข้อมูลในไฟล์ Excel' });

      const readHeader = (ws) => {
        const colMap = {};
        ws.getRow(1).eachCell((cell, colNumber) => {
          const key = String(cell.value || '').trim().toLowerCase();
          if (key) colMap[key] = colNumber;
        });
        const getVal = (row, ...names) => {
          for (const n of names) {
            const idx = colMap[n.toLowerCase()];
            if (idx) {
              const v = row.getCell(idx).value;
              if (v && typeof v === 'object' && v.result !== undefined) return v.result;
              return v ?? '';
            }
          }
          return '';
        };
        return { colMap, getVal };
      };
      const isYes = (v) => ['1', 'true', 'ใช่', 'yes', 'y'].includes(String(v ?? '').trim().toLowerCase());

      const wsBranches =
        wb.worksheets.find((w) => /สาขา|branch/i.test(w.name)) ||
        wb.worksheets[0];
      const wsWarehouses =
        wb.worksheets.find((w) => /คลัง|warehouse/i.test(w.name)) ||
        (wb.worksheets.length > 1 ? wb.worksheets[1] : null);

      let branchesCreated = 0;
      let branchesUpdated = 0;
      let warehousesCreated = 0;
      let warehousesUpdated = 0;

      withImmediateTx(() => {
        if (wsBranches) {
          const { colMap, getVal } = readHeader(wsBranches);
          if (colMap['รหัสสาขา'] || colMap['code'] || colMap['ชื่อสาขา']) {
            for (let r = 2; r <= wsBranches.rowCount; r += 1) {
              const row = wsBranches.getRow(r);
              const code = String(getVal(row, 'รหัสสาขา', 'code') || '').trim();
              const name = String(getVal(row, 'ชื่อสาขา', 'name') || '').trim();
              if (!code || !name) continue;
              const isHq = isYes(getVal(row, 'สำนักงานใหญ่', 'is_headquarters')) ? 1 : 0;
              if (isHq) db.prepare(`UPDATE branches SET is_headquarters = 0`).run();
              const ex = db.prepare(`SELECT id FROM branches WHERE UPPER(code) = UPPER(?)`).get(code);
              if (ex) {
                db.prepare(
                  `UPDATE branches SET name = ?, tax_id = ?, address = ?, phone = ?, is_headquarters = ? WHERE id = ?`
                ).run(
                  name,
                  String(getVal(row, 'เลขผู้เสียภาษี', 'tax_id') || '').trim(),
                  String(getVal(row, 'ที่อยู่', 'address') || '').trim(),
                  String(getVal(row, 'โทรศัพท์', 'phone') || '').trim(),
                  isHq,
                  ex.id
                );
                branchesUpdated += 1;
              } else {
                db.prepare(
                  `INSERT INTO branches (code, name, tax_id, address, phone, is_headquarters, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)`
                ).run(
                  code,
                  name,
                  String(getVal(row, 'เลขผู้เสียภาษี', 'tax_id') || '').trim(),
                  String(getVal(row, 'ที่อยู่', 'address') || '').trim(),
                  String(getVal(row, 'โทรศัพท์', 'phone') || '').trim(),
                  isHq
                );
                branchesCreated += 1;
              }
            }
          }
        }

        if (wsWarehouses) {
          const { colMap, getVal } = readHeader(wsWarehouses);
          if (colMap['รหัสคลัง'] || colMap['code'] || colMap['ชื่อคลัง']) {
            for (let r = 2; r <= wsWarehouses.rowCount; r += 1) {
              const row = wsWarehouses.getRow(r);
              const code = String(getVal(row, 'รหัสคลัง', 'code') || '').trim();
              const name = String(getVal(row, 'ชื่อคลัง', 'name') || '').trim();
              if (!code || !name) continue;
              const branchCode = String(getVal(row, 'รหัสสาขา', 'branch_code') || '').trim();
              const branchRow = branchCode
                ? db.prepare(`SELECT id FROM branches WHERE UPPER(code) = UPPER(?)`).get(branchCode)
                : db.prepare(`SELECT id FROM branches ORDER BY is_headquarters DESC, id ASC LIMIT 1`).get();
              const branchId = branchRow ? branchRow.id : null;
              const isDef = isYes(getVal(row, 'คลังหลัก', 'is_default')) ? 1 : 0;
              if (isDef) db.prepare(`UPDATE warehouses SET is_default = 0`).run();
              const ex = db.prepare(`SELECT id FROM warehouses WHERE UPPER(code) = UPPER(?)`).get(code);
              if (ex) {
                db.prepare(
                  `UPDATE warehouses SET branch_id = COALESCE(?, branch_id), name = ?, address = ?, is_default = ? WHERE id = ?`
                ).run(branchId, name, String(getVal(row, 'ที่อยู่คลัง', 'address') || '').trim(), isDef, ex.id);
                warehousesUpdated += 1;
              } else {
                db.prepare(
                  `INSERT INTO warehouses (branch_id, code, name, address, is_default, is_active) VALUES (?, ?, ?, ?, ?, 1)`
                ).run(branchId, code, name, String(getVal(row, 'ที่อยู่คลัง', 'address') || '').trim(), isDef);
                warehousesCreated += 1;
              }
            }
          }
        }
      });

      logActivity(
        req.user,
        'IMPORT',
        'branches',
        null,
        `นำเข้าสาขา/คลัง Excel: สาขา +${branchesCreated}/~${branchesUpdated}, คลัง +${warehousesCreated}/~${warehousesUpdated}`,
        req
      );
      res.json({
        ok: true,
        branches_created: branchesCreated,
        branches_updated: branchesUpdated,
        warehouses_created: warehousesCreated,
        warehouses_updated: warehousesUpdated
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── Branches ────────────────────────────────────────────────────────────────
  app.get('/api/branches', ...requireSaleRead, (req, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT b.*,
                  (SELECT COUNT(*) FROM warehouses w WHERE w.branch_id = b.id AND w.is_active = 1) AS warehouse_count
           FROM branches b
           ORDER BY b.is_headquarters DESC, b.code ASC`
        )
        .all();
      res.json({ data: rows });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/branches', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const code = String(b.code || '').trim();
      const name = String(b.name || '').trim();
      if (!code || !name) return res.status(400).json({ error: 'กรุณาระบุรหัสสาขาและชื่อสาขา' });
      const dup = db.prepare(`SELECT id FROM branches WHERE code = ?`).get(code);
      if (dup) return res.status(409).json({ error: `รหัสสาขา ${code} มีอยู่ในระบบแล้ว` });

      const newId = withImmediateTx(() => {
        if (b.is_headquarters) {
          db.prepare(`UPDATE branches SET is_headquarters = 0`).run();
        }
        const ins = db
          .prepare(
            `INSERT INTO branches (code, name, tax_id, address, phone, is_headquarters, is_active)
             VALUES (?, ?, ?, ?, ?, ?, 1)`
          )
          .run(
            code,
            name,
            String(b.tax_id || '').trim(),
            String(b.address || '').trim(),
            String(b.phone || '').trim(),
            b.is_headquarters ? 1 : 0
          );
        const bid = Number(ins.lastInsertRowid);
        if (b.create_default_warehouse !== false) {
          const whCode = `WH-${code}`;
          const whExists = db.prepare(`SELECT id FROM warehouses WHERE code = ?`).get(whCode);
          if (!whExists) {
            db.prepare(
              `INSERT INTO warehouses (branch_id, code, name, address, is_default, is_active)
               VALUES (?, ?, ?, ?, 0, 1)`
            ).run(bid, whCode, `คลังสินค้า (${name})`, String(b.address || '').trim());
          }
        }
        return bid;
      });
      const created = db.prepare(`SELECT * FROM branches WHERE id = ?`).get(newId);
      logActivity(req.user, 'CREATE', 'branches', newId, `สร้างสาขา ${code} ${name}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/branches/:id', ...requireSaleWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM branches WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลสาขา' });
      const b = req.body || {};
      const name = String(b.name ?? ex.name).trim();
      if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อสาขา' });

      withImmediateTx(() => {
        if (b.is_headquarters) {
          db.prepare(`UPDATE branches SET is_headquarters = 0 WHERE id != ?`).run(id);
        }
        db.prepare(
          `UPDATE branches
           SET name = ?, tax_id = ?, address = ?, phone = ?, is_headquarters = ?, is_active = ?
           WHERE id = ?`
        ).run(
          name,
          String(b.tax_id ?? ex.tax_id).trim(),
          String(b.address ?? ex.address).trim(),
          String(b.phone ?? ex.phone).trim(),
          b.is_headquarters !== undefined ? (b.is_headquarters ? 1 : 0) : ex.is_headquarters,
          b.is_active !== undefined ? (b.is_active ? 1 : 0) : ex.is_active,
          id
        );
      });
      res.json({ data: db.prepare(`SELECT * FROM branches WHERE id = ?`).get(id) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── Warehouses & Transfers ──────────────────────────────────────────────────
  app.get('/api/warehouses', ...requirePurchaseRead, (req, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT w.*, b.code AS branch_code, b.name AS branch_name
           FROM warehouses w
           LEFT JOIN branches b ON w.branch_id = b.id
           ORDER BY w.is_default DESC, w.code ASC`
        )
        .all();
      res.json({ data: rows });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/warehouses', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const code = String(b.code || '').trim().toUpperCase();
      const name = String(b.name || '').trim();
      if (!code || !name) return res.status(400).json({ error: 'กรุณาระบุรหัสคลังและชื่อคลังสินค้า' });
      const dup = db.prepare(`SELECT id FROM warehouses WHERE code = ?`).get(code);
      if (dup) return res.status(409).json({ error: `รหัสคลัง ${code} มีอยู่ในระบบแล้ว` });

      const newId = withImmediateTx(() => {
        if (b.is_default) db.prepare(`UPDATE warehouses SET is_default = 0`).run();
        const ins = db
          .prepare(
            `INSERT INTO warehouses (branch_id, code, name, address, is_default, is_active)
             VALUES (?, ?, ?, ?, ?, 1)`
          )
          .run(b.branch_id ? parseInt(b.branch_id, 10) : null, code, name, String(b.address || '').trim(), b.is_default ? 1 : 0);
        return Number(ins.lastInsertRowid);
      });
      res.status(201).json({ data: db.prepare(`SELECT * FROM warehouses WHERE id = ?`).get(newId) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/warehouses/stock', ...requirePurchaseRead, (req, res) => {
    try {
      const warehouseId = req.query.warehouse_id ? parseInt(req.query.warehouse_id, 10) : null;
      const q = String(req.query.q || '').trim().toLowerCase();
      const rows = db
        .prepare(
          `SELECT ws.warehouse_id, w.code AS warehouse_code, w.name AS warehouse_name,
                  b.id AS branch_id, b.code AS branch_code, b.name AS branch_name,
                  p.id AS product_id, p.product_code, p.sku, p.barcode, p.name AS product_name,
                  p.unit, p.cost_price, p.sale_price, COALESCE(ws.qty_on_hand, 0) AS qty_on_hand
           FROM warehouses w
           LEFT JOIN branches b ON w.branch_id = b.id
           CROSS JOIN products p
           LEFT JOIN warehouse_stocks ws ON ws.warehouse_id = w.id AND ws.product_id = p.id
           WHERE w.is_active = 1 AND p.is_active = 1 AND COALESCE(p.track_stock, 1) = 1
             ${warehouseId ? 'AND w.id = ?' : ''}
           ORDER BY w.is_default DESC, w.code ASC, p.product_code ASC`
        )
        .all(...(warehouseId ? [warehouseId] : []));
      const filtered = q
        ? rows.filter((r) => [r.product_code, r.sku, r.barcode, r.product_name, r.warehouse_name].filter(Boolean).join(' ').toLowerCase().includes(q))
        : rows;
      res.json({ data: filtered });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/warehouses/transfers', ...requirePurchaseRead, (req, res) => {
    try {
      const rows = db
        .prepare(
          `SELECT t.*, fw.code AS from_code, fw.name AS from_name, tw.code AS to_code, tw.name AS to_name,
                  (SELECT COUNT(*) FROM stock_transfer_items ti WHERE ti.transfer_id = t.id) AS item_count,
                  (SELECT COALESCE(SUM(ti.qty), 0) FROM stock_transfer_items ti WHERE ti.transfer_id = t.id) AS total_qty
           FROM stock_transfers t
           JOIN warehouses fw ON t.from_warehouse_id = fw.id
           JOIN warehouses tw ON t.to_warehouse_id = tw.id
           ORDER BY t.transfer_date DESC, t.id DESC
           LIMIT 200`
        )
        .all();
      res.json({ data: rows });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/warehouses/transfers', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const fromId = parseInt(b.from_warehouse_id, 10);
      const toId = parseInt(b.to_warehouse_id, 10);
      if (!fromId || !toId || fromId === toId) {
        return res.status(400).json({ error: 'กรุณาเลือกคลังต้นทางและคลังปลายทางที่ต่างกัน' });
      }
      const items = (Array.isArray(b.items) ? b.items : []).filter((it) => Number(it.product_id) > 0 && Number(it.qty) > 0);
      if (!items.length) return res.status(400).json({ error: 'กรุณาระบุรายการสินค้าและจำนวนที่ต้องการโอนย้าย' });
      const transferDate = String(b.transfer_date || todayYmd()).trim();
      assertPeriodOpen(transferDate);

      const transferId = withImmediateTx(() => {
        const fw = db.prepare(`SELECT * FROM warehouses WHERE id = ?`).get(fromId);
        const tw = db.prepare(`SELECT * FROM warehouses WHERE id = ?`).get(toId);
        if (!fw || !tw) throw Object.assign(new Error('ไม่พบคลังสินค้าที่ระบุ'), { statusCode: 404 });

        const transferNo = `TRF-${transferDate.replace(/-/g, '').slice(2, 6)}-${String(Date.now()).slice(-4)}`;
        const ins = db
          .prepare(
            `INSERT INTO stock_transfers (transfer_no, transfer_date, from_warehouse_id, to_warehouse_id, notes, created_by)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(transferNo, transferDate, fromId, toId, String(b.notes || '').trim(), req.user.id);
        const tid = Number(ins.lastInsertRowid);

        for (const it of items) {
          const pid = parseInt(it.product_id, 10);
          const qty = round2(it.qty);
          seedWarehouse(db, pid);
          const srcStock = db
            .prepare(`SELECT qty_on_hand FROM warehouse_stocks WHERE warehouse_id = ? AND product_id = ?`)
            .get(fromId, pid);
          const curFrom = round2(srcStock?.qty_on_hand || 0);
          if (curFrom < qty) {
            const prod = db.prepare(`SELECT name FROM products WHERE id = ?`).get(pid);
            throw Object.assign(new Error(`สินค้า "${prod?.name || pid}" ใน ${fw.name} มีคงเหลือ ${curFrom} ไม่พอโอน ${qty}`), {
              statusCode: 409
            });
          }

          const nextFrom = round2(curFrom - qty);
          db.prepare(
            `INSERT INTO warehouse_stocks (warehouse_id, product_id, qty_on_hand)
             VALUES (?, ?, ?)
             ON CONFLICT(warehouse_id, product_id) DO UPDATE SET qty_on_hand = excluded.qty_on_hand, updated_at = datetime('now', 'localtime')`
          ).run(fromId, pid, nextFrom);

          const dstStock = db
            .prepare(`SELECT qty_on_hand FROM warehouse_stocks WHERE warehouse_id = ? AND product_id = ?`)
            .get(toId, pid);
          const nextTo = round2((dstStock?.qty_on_hand || 0) + qty);
          db.prepare(
            `INSERT INTO warehouse_stocks (warehouse_id, product_id, qty_on_hand)
             VALUES (?, ?, ?)
             ON CONFLICT(warehouse_id, product_id) DO UPDATE SET qty_on_hand = excluded.qty_on_hand, updated_at = datetime('now', 'localtime')`
          ).run(toId, pid, nextTo);

          db.prepare(`INSERT INTO stock_transfer_items (transfer_id, product_id, qty, notes) VALUES (?, ?, ?, ?)`).run(
            tid,
            pid,
            qty,
            String(it.notes || '').trim()
          );
          db.prepare(
            `INSERT INTO product_stock_movements (product_id, movement_type, qty_change, balance_after, ref_doc_type, ref_doc_no, warehouse_id, notes, created_by)
             VALUES (?, 'OUT', ?, ?, 'TRF', ?, ?, ?, ?)`
          ).run(pid, -qty, nextFrom, transferNo, fromId, `โอนออกไปยัง ${tw.name}`, req.user.id);
          db.prepare(
            `INSERT INTO product_stock_movements (product_id, movement_type, qty_change, balance_after, ref_doc_type, ref_doc_no, warehouse_id, notes, created_by)
             VALUES (?, 'IN', ?, ?, 'TRF', ?, ?, ?, ?)`
          ).run(pid, qty, nextTo, transferNo, toId, `รับโอนจาก ${fw.name}`, req.user.id);

          syncProductTotalStock(pid);
        }
        return tid;
      });

      const created = db.prepare(`SELECT * FROM stock_transfers WHERE id = ?`).get(transferId);
      logActivity(req.user, 'TRANSFER', 'stock_transfers', transferId, `โอนย้ายสินค้าระหว่างคลัง ${created.transfer_no}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // ── Opening Balances (COA + Stock) ──────────────────────────────────────────
  app.post('/api/opening-balances/coa', ...requireAccountingRead, requirePermission('can_write_sale'), (req, res) => {
    try {
      const b = req.body || {};
      const entryDate = String(b.opening_date || todayYmd()).trim();
      assertPeriodOpen(entryDate);
      const rawLines = (Array.isArray(b.lines) ? b.lines : []).filter(
        (l) => l.account_code && (Number(l.debit) > 0 || Number(l.credit) > 0)
      );
      if (rawLines.length < 2) {
        return res.status(400).json({ error: 'กรุณาระบุยอดยกมาอย่างน้อย 2 บรรทัดให้เดบิตและเครดิตสมดุลกัน' });
      }
      const totalDr = round2(rawLines.reduce((s, l) => s + (Number(l.debit) || 0), 0));
      const totalCr = round2(rawLines.reduce((s, l) => s + (Number(l.credit) || 0), 0));
      if (rawLines.some(l => [l.debit, l.credit].some(v => !Number.isFinite(Number(v ?? 0)) || Number(v) < 0))) {
        return res.status(400).json({ error: 'กรุณาตรวจจำนวนเดบิตและเครดิต' });
      }
      if (totalDr !== totalCr) {
        return res.status(400).json({ error: `ยอดรวมเดบิต (${totalDr}) ต้องเท่ากับยอดรวมเครดิต (${totalCr})` });
      }

      const jvId = withImmediateTx(() => {
        const dupOpening = db
          .prepare(`SELECT entry_no FROM journal_entries WHERE source_type = 'opening_balance' AND entry_date = ? AND status = 'posted' LIMIT 1`)
          .get(entryDate);
        if (dupOpening) {
          throw Object.assign(new Error(`มียอดยกมาผังบัญชีของวันที่ ${entryDate} (${dupOpening.entry_no}) อยู่แล้ว กรุณายกเลิกใบเดิมก่อนบันทึกใหม่`), { statusCode: 409 });
        }
        return postJournalEntry({
          entryDate, journalType: 'JV', sourceType: 'opening_balance',
          description: String(b.description || `ยอดยกมาต้นปีบัญชี (${entryDate})`).trim(),
          lines: rawLines, user: req.user
        });
      });
      res.status(201).json({ data: db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(jvId) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/opening-balances/stock', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const warehouseId = parseInt(b.warehouse_id, 10);
      if (!warehouseId) return res.status(400).json({ error: 'กรุณาเลือกคลังสินค้าที่ต้องการตั้งยอดยกมา' });
      const openingDate = String(b.opening_date || todayYmd()).trim();
      assertPeriodOpen(openingDate);
      const items = (Array.isArray(b.items) ? b.items : []).filter((it) => Number(it.product_id) > 0 && Number(it.qty) >= 0);
      if (!items.length) return res.status(400).json({ error: 'กรุณาระบุรายการสินค้าที่ต้องการตั้งยอดยกมา' });

      withImmediateTx(() => {
        const wh = db.prepare(`SELECT * FROM warehouses WHERE id = ?`).get(warehouseId);
        if (!wh) throw Object.assign(new Error('ไม่พบคลังสินค้าที่ระบุ'), { statusCode: 404 });

        for (const it of items) {
          const pid = parseInt(it.product_id, 10);
          const qty = round2(it.qty);
          const prev = db
            .prepare(`SELECT qty_on_hand FROM warehouse_stocks WHERE warehouse_id = ? AND product_id = ?`)
            .get(warehouseId, pid);
          const diff = round2(qty - round2(prev?.qty_on_hand || 0));
          db.prepare(
            `INSERT INTO warehouse_stocks (warehouse_id, product_id, qty_on_hand)
             VALUES (?, ?, ?)
             ON CONFLICT(warehouse_id, product_id) DO UPDATE SET qty_on_hand = excluded.qty_on_hand, updated_at = datetime('now', 'localtime')`
          ).run(warehouseId, pid, qty);
          if (it.unit_cost !== undefined && Number(it.unit_cost) >= 0) {
            db.prepare(`UPDATE products SET cost_price = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
              round2(it.unit_cost),
              pid
            );
          }
          if (diff !== 0) {
            db.prepare(
              `INSERT INTO product_stock_movements (product_id, movement_type, qty_change, balance_after, unit_cost, ref_doc_type, ref_doc_no, warehouse_id, notes, created_by)
               VALUES (?, ?, ?, ?, ?, 'OPENING', ?, ?, ?, ?)`
            ).run(
              pid,
              diff > 0 ? 'IN' : 'OUT',
              diff,
              qty,
              round2(it.unit_cost || 0),
              `OPEN-${openingDate}`,
              warehouseId,
              `ตั้งยอดยกมาต้นปี (${wh.name})`,
              req.user.id
            );
          }
          syncProductTotalStock(pid);
        }
      });
      res.json({ ok: true, updated: items.length });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // ── Quick Cash Sale (Shop / Counter POS) ────────────────────────────────────
  app.post('/api/sale/quick-cash-sale', ...requireSaleWrite, (req, res) => {
    try {
      const b = req.body || {};
      const docType = b.doc_type === 'TX' ? 'TX' : 'RC';
      const docDate = String(b.doc_date || todayYmd()).trim();
      assertPeriodOpen(docDate);
      const rawItems = (Array.isArray(b.items) ? b.items : []).filter((it) => String(it.item_name || '').trim() && Number(it.qty) > 0);
      if (!rawItems.length) return res.status(400).json({ error: 'กรุณาเพิ่มสินค้าอย่างน้อย 1 รายการ' });

      const branchId = b.branch_id ? parseInt(b.branch_id, 10) : db.prepare(`SELECT id FROM branches ORDER BY is_headquarters DESC, id ASC LIMIT 1`).get()?.id || null;
      const warehouseId =
        b.warehouse_id
          ? parseInt(b.warehouse_id, 10)
          : db.prepare(`SELECT id FROM warehouses WHERE branch_id = ? ORDER BY is_default DESC, id ASC LIMIT 1`).get(branchId)?.id ||
            db.prepare(`SELECT id FROM warehouses ORDER BY is_default DESC, id ASC LIMIT 1`).get()?.id ||
            null;

      const vatRate = b.vat_mode === 'none' ? 0 : Math.max(0, Number(b.vat_rate ?? 7) || 0);
      const vatMode = ['exclusive', 'inclusive', 'none'].includes(b.vat_mode) ? b.vat_mode : 'inclusive';

      const items = rawItems.map((it, idx) => {
        const qty = round2(it.qty);
        const unitPrice = round2(it.unit_price || 0);
        const disc = round2(Math.min(qty * unitPrice, Math.max(0, Number(it.discount_amount || 0))));
        const lineTotal = round2(qty * unitPrice - disc);
        return {
          line_no: idx + 1,
          product_id: it.product_id ? parseInt(it.product_id, 10) : null,
          sku: String(it.sku || '').trim(),
          item_name: String(it.item_name || '').trim(),
          qty,
          unit: String(it.unit || 'ชิ้น').trim(),
          unit_price: unitPrice,
          discount_amount: disc,
          line_total: lineTotal
        };
      });
      const subtotal = round2(items.reduce((s, it) => s + it.line_total, 0));
      const vatAmount = vatMode === 'exclusive' ? round2((subtotal * vatRate) / 100) : vatMode === 'inclusive' && vatRate > 0 ? round2((subtotal * vatRate) / (100 + vatRate)) : 0;
      const priceBeforeVat = vatMode === 'inclusive' ? round2(subtotal - vatAmount) : subtotal;
      const grandTotal = vatMode === 'exclusive' ? round2(subtotal + vatAmount) : subtotal;

      const newId = withImmediateTx(() => {
        const docNumber = generateNextDocSequence(docType, docDate);
        const ins = db
          .prepare(
            `INSERT INTO sale_documents (
              doc_type, doc_number, doc_date, due_date, credit_days, status, approval_status,
              customer_name, customer_tax_id, customer_branch, is_cash_sale, subject,
              vat_mode, vat_rate, subtotal, after_discount, price_before_vat, vat_amount, grand_total,
              net_receivable, paid_amount, balance_due, branch_id, warehouse_id, notes, created_by
            ) VALUES (?, ?, ?, ?, 0, 'รับชำระครบแล้ว', 'approved', ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
          )
          .run(
            docType,
            docNumber,
            docDate,
            docDate,
            String(b.customer_name || 'ลูกค้าทั่วไป (ขายหน้าร้าน)').trim(),
            String(b.customer_tax_id || '').trim(),
            String(b.customer_branch || 'สำนักงานใหญ่').trim(),
            String(b.subject || 'ขายสดหน้าร้าน (Quick POS)').trim(),
            vatMode,
            vatRate,
            subtotal,
            subtotal,
            priceBeforeVat,
            vatAmount,
            grandTotal,
            grandTotal,
            grandTotal,
            branchId,
            warehouseId,
            String(b.notes || '').trim(),
            req.user.id
          );
        const docId = Number(ins.lastInsertRowid);
        const insItem = db.prepare(
          `INSERT INTO sale_document_items (
            doc_id, line_no, product_id, sku, item_name, qty, unit, unit_price, charge_type, period_count, discount_amount, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'one_time', 1, ?, ?)`
        );
        for (const it of items) {
          insItem.run(docId, it.line_no, it.product_id, it.sku, it.item_name, it.qty, it.unit, it.unit_price, it.discount_amount, it.line_total);
        }
        syncSaleStock(db, docId, req.user);
        const payment = db.prepare(
          `INSERT INTO sale_payments (doc_id, payment_date, amount, payment_method, reference_no, created_by)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(docId, docDate, grandTotal, String(b.payment_method || 'เงินสด'), String(b.payment_ref || ''), req.user.id);

        autoPostSaleDocument(docId, req.user);
        if (docType === 'TX') autoPostSalePayment(Number(payment.lastInsertRowid), req.user);
        return docId;
      });

      const created = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(newId);
      const createdItems = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ? ORDER BY line_no ASC`).all(newId);
      logActivity(req.user, 'CREATE', 'sale_documents', newId, `ขายสดหน้าร้าน ${created.doc_number}`, req);
      res.status(201).json({ data: { ...created, items: createdItems } });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });
}

module.exports = { registerBranchWarehouseRoutes };
