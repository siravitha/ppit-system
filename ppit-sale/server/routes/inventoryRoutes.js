const ExcelJS = require('exceljs');
const {
  db,
  logActivity,
  withImmediateTx,
  generateNextGrNumber,
  generateNextDoNumber,
  generateNextPurchaseNumber,
  generateNextDocSequence,
  resolveValidPartnerId
} = require('../../../server/db');
const { assertPeriodOpen, autoPostPurchaseDocument, autoPostDeliveryCogs, voidSourceJournals } = require('../../../server/accountingEngine');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addMonthsToYmd(ymd, months) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + (parseInt(months, 10) || 0), Number(m[3])));
  return dt.toISOString().slice(0, 10);
}

function canViewCostMargin(user) {
  return Boolean(user && (user.role === 'admin' || user.permissions?.view_cost_margin));
}

function parseSerialList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((s) => String(s || '').trim()).filter(Boolean))];
  }
  return [
    ...new Set(
      String(raw)
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ];
}

function recalculatePoReceivingStatus(poId, { forceOnVoid = false } = {}) {
  if (!poId) return;
  const po = db.prepare(`SELECT id, status FROM purchase_documents WHERE id = ? AND doc_type = 'PO'`).get(poId);
  if (!po || po.status === 'ยกเลิก' || (!forceOnVoid && po.status === 'รับของ/ตั้งหนี้แล้ว')) return;

  const items = db.prepare(`SELECT qty, received_qty FROM purchase_document_items WHERE doc_id = ?`).all(poId);
  if (items.length === 0) return;
  const allDone = items.every((it) => round2(it.received_qty || 0) >= round2(it.qty || 0) - 0.001);
  const anyRecv = items.some((it) => round2(it.received_qty || 0) > 0.001);
  const nextStatus = allDone ? 'รับครบแล้ว' : anyRecv ? 'รับบางส่วน' : 'อนุมัติสั่งซื้อ';
  db.prepare(`UPDATE purchase_documents SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
    nextStatus,
    poId
  );
}

function buildGrDetail(id) {
  const row = db
    .prepare(
      `SELECT g.*, po.doc_number AS po_number, po.doc_date AS po_date, po.status AS po_status,
              c.contract_no, c.title AS contract_title, p.partner_code, u.full_name AS created_by_name
       FROM goods_receipts g
       LEFT JOIN purchase_documents po ON g.purchase_doc_id = po.id
       LEFT JOIN contracts c ON g.contract_id = c.id
       LEFT JOIN partners p ON g.partner_id = p.id
       LEFT JOIN users u ON g.created_by = u.id
       WHERE g.id = ?`
    )
    .get(id);
  if (!row) return null;
  const items = db
    .prepare(`SELECT * FROM goods_receipt_items WHERE gr_id = ? ORDER BY line_no ASC, id ASC`)
    .all(id);
  const serials = db
    .prepare(
      `SELECT ps.*, pr.sku, pr.name AS product_name
       FROM product_serials ps
       JOIN products pr ON ps.product_id = pr.id
       WHERE ps.gr_id = ?
       ORDER BY ps.id ASC`
    )
    .all(id);
  return { ...row, items, serials };
}

function registerInventoryRoutes(app) {
  const requireRead = [authenticate, requirePermission('page_sale')];
  const requireWrite = [authenticate, requirePermission('can_write_sale')];
  const requireExport = [authenticateDownload('report'), requirePermission('can_export')];

  // 1. Stock Overview & Balance
  app.get('/api/inventory/stock', ...requireRead, (req, res) => {
    const showCost = canViewCostMargin(req.user);
    const { q = '', category = '', warehouse = '', low_stock_only = '', tracked_only = '' } = req.query;

    let where = ` WHERE is_active = 1 AND item_type != 'service'`;
    const params = [];
    if (tracked_only === '1' || tracked_only === 'true') {
      where += ` AND track_stock = 1`;
    }
    if (String(category).trim()) {
      where += ` AND category = ?`;
      params.push(String(category).trim());
    }
    if (String(warehouse).trim()) {
      where += ` AND warehouse_location LIKE ?`;
      params.push(`%${String(warehouse).trim()}%`);
    }
    if (low_stock_only === '1' || low_stock_only === 'true') {
      where += ` AND track_stock = 1 AND stock_qty <= COALESCE(min_stock_qty, 0)`;
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (product_code LIKE ? OR sku LIKE ? OR barcode LIKE ? OR name LIKE ? OR brand LIKE ? OR model LIKE ? OR part_number LIKE ? OR warehouse_location LIKE ?)`;
      params.push(like, like, like, like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT p.*,
                (SELECT COUNT(*) FROM product_serials s WHERE s.product_id = p.id AND s.status = 'in_stock') AS in_stock_serials_count
         FROM products p
         ${where.replace(/is_active/g, 'p.is_active').replace(/item_type/g, 'p.item_type').replace(/track_stock/g, 'p.track_stock').replace(/category/g, 'p.category').replace(/warehouse_location/g, 'p.warehouse_location').replace(/stock_qty/g, 'p.stock_qty').replace(/min_stock_qty/g, 'p.min_stock_qty').replace(/product_code/g, 'p.product_code').replace(/sku/g, 'p.sku').replace(/barcode/g, 'p.barcode').replace(/name/g, 'p.name').replace(/brand/g, 'p.brand').replace(/model/g, 'p.model').replace(/part_number/g, 'p.part_number')}
         ORDER BY CASE WHEN p.track_stock = 1 AND p.stock_qty <= COALESCE(p.min_stock_qty, 0) THEN 0 ELSE 1 END, p.track_stock DESC, p.stock_qty DESC, p.id DESC`
      )
      .all(...params)
      .map((r) => {
        const stockValue = round2((Number(r.stock_qty) || 0) * (Number(r.cost_price) || 0));
        const copy = { ...r, stock_value: stockValue };
        if (!showCost) {
          delete copy.cost_price;
          delete copy.last_cost_price;
          delete copy.stock_value;
        }
        return copy;
      });

    const statsRow = db
      .prepare(
        `SELECT COUNT(*) AS total_skus,
                SUM(CASE WHEN track_stock = 1 THEN 1 ELSE 0 END) AS tracked_skus,
                COALESCE(SUM(CASE WHEN track_stock = 1 THEN stock_qty ELSE 0 END), 0) AS total_units,
                SUM(CASE WHEN track_stock = 1 AND stock_qty <= COALESCE(min_stock_qty, 0) THEN 1 ELSE 0 END) AS low_stock_count,
                SUM(CASE WHEN track_stock = 1 AND stock_qty <= 0 THEN 1 ELSE 0 END) AS out_of_stock_count,
                COALESCE(SUM(CASE WHEN track_stock = 1 THEN stock_qty * cost_price ELSE 0 END), 0) AS total_stock_value
         FROM products
         WHERE is_active = 1 AND item_type != 'service'`
      )
      .get();

    const monthPrefix = todayYmd().slice(0, 7);
    const grCountMonth = db
      .prepare(`SELECT COUNT(*) AS cnt FROM goods_receipts WHERE status != 'ยกเลิก' AND substr(gr_date, 1, 7) = ?`)
      .get(monthPrefix).cnt;
    const pendingPoCount = db
      .prepare(`SELECT COUNT(*) AS cnt FROM purchase_documents WHERE doc_type = 'PO' AND status NOT IN ('ยกเลิก', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว')`)
      .get().cnt;
    const inStockSerials = db
      .prepare(`SELECT COUNT(*) AS cnt FROM product_serials WHERE status = 'in_stock'`)
      .get().cnt;

    const categories = db
      .prepare(`SELECT DISTINCT category FROM products WHERE is_active = 1 AND TRIM(COALESCE(category,'')) != '' ORDER BY category ASC`)
      .all()
      .map((r) => r.category);

    const summary = {
      total_skus: statsRow.total_skus || 0,
      tracked_skus: statsRow.tracked_skus || 0,
      total_units: round2(statsRow.total_units || 0),
      low_stock_count: statsRow.low_stock_count || 0,
      out_of_stock_count: statsRow.out_of_stock_count || 0,
      gr_count_month: grCountMonth || 0,
      pending_po_count: pendingPoCount || 0,
      in_stock_serials: inStockSerials || 0
    };
    if (showCost) {
      summary.total_stock_value = round2(statsRow.total_stock_value || 0);
    }

    res.json({ data: rows, summary, categories });
  });

  app.get('/api/inventory/export', ...requireExport, async (req, res) => {
    const showCost = canViewCostMargin(req.user);
    const rows = db
      .prepare(
        `SELECT * FROM products WHERE is_active = 1 AND item_type != 'service'
         ORDER BY track_stock DESC, stock_qty DESC, sku ASC`
      )
      .all();

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('รายงานสต๊อคคงเหลือ PPIT', { views: [{ state: 'frozen', ySplit: 1 }] });
    const headers = [
      'รหัสสินค้า',
      'SKU',
      'บาร์โค้ด',
      'ชื่อสินค้า',
      'หมวดหมู่',
      'ตำแหน่งจัดเก็บ',
      'คุมสต๊อค',
      'คงเหลือ',
      'จุดสั่งซื้อ (Min)',
      'หน่วย',
      ...(showCost ? ['ทุนมาตรฐาน/หน่วย', 'มูลค่าสต๊อคคงเหลือ'] : []),
      'สถานะสต๊อค'
    ];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(34, Math.max(13, h.length + 5)) }));

    for (const r of rows) {
      const qty = round2(r.stock_qty || 0);
      const minQty = round2(r.min_stock_qty || 0);
      const statusLabel = !r.track_stock
        ? 'ตามสั่งซื้อ'
        : qty <= 0
        ? 'สินค้าหมด'
        : qty <= minQty
        ? 'ต่ำกว่าจุดสั่งซื้อ'
        : 'ปกติ';
      const obj = {
        รหัสสินค้า: r.product_code || '',
        SKU: r.sku || '',
        บาร์โค้ด: r.barcode || '',
        ชื่อสินค้า: r.name,
        หมวดหมู่: r.category || '',
        ตำแหน่งจัดเก็บ: r.warehouse_location || '',
        คุมสต๊อค: r.track_stock ? 'ใช่' : 'ไม่',
        คงเหลือ: qty,
        'จุดสั่งซื้อ (Min)': minQty,
        หน่วย: r.unit || 'หน่วย',
        สถานะสต๊อค: statusLabel
      };
      if (showCost) {
        obj['ทุนมาตรฐาน/หน่วย'] = round2(r.cost_price || 0);
        obj['มูลค่าสต๊อคคงเหลือ'] = round2(qty * (r.cost_price || 0));
      }
      ws.addRow(obj);
    }

    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    const buf = await wb.xlsx.writeBuffer();
    const stamp = todayYmd();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ppit-inventory-${stamp}.xlsx"`);
    res.send(Buffer.from(buf));
  });

  // 2. Next GR Number & Pending POs
  app.get('/api/inventory/next-gr-number', ...requireRead, (req, res) => {
    res.json({ gr_number: generateNextGrNumber(req.query.gr_date || todayYmd()) });
  });

  app.get('/api/inventory/pending-pos', ...requireRead, (req, res) => {
    const pos = db
      .prepare(
        `SELECT d.*, c.contract_no, pr.project_code, pr.project_name
         FROM purchase_documents d
         LEFT JOIN contracts c ON d.contract_id = c.id
         LEFT JOIN projects pr ON d.project_id = pr.id
         WHERE d.doc_type IN ('PO', 'WO')
           AND d.status NOT IN ('ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข', 'ยกเลิก', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว')
           AND COALESCE(d.approval_status, 'approved') = 'approved'
         ORDER BY d.doc_date DESC, d.id DESC`
      )
      .all();

    const itemStmt = db.prepare(
      `SELECT pdi.*, p.barcode, p.warranty_months, p.track_serial, p.warehouse_location,
              p.cost_price AS product_cost_price, p.last_cost_price AS product_last_cost_price
       FROM purchase_document_items pdi
       LEFT JOIN products p ON pdi.product_id = p.id
       WHERE pdi.doc_id = ?
       ORDER BY pdi.line_no ASC, pdi.id ASC`
    );

    const data = pos
      .map((po) => {
        const items = itemStmt.all(po.id).map((it) => {
          const ordered = round2(it.qty || 0);
          const received = round2(it.received_qty || 0);
          return {
            ...it,
            qty: ordered,
            received_qty: received,
            remaining_qty: round2(Math.max(0, ordered - received))
          };
        });
        return { ...po, items };
      })
      .filter((po) => po.items.some((it) => it.remaining_qty > 0));

    res.json({ data });
  });

  app.get('/api/inventory/pending-grs', ...requireRead, (req, res) => {
    const grs = db
      .prepare(
        `SELECT g.*, po.doc_number AS po_number, c.contract_no, pr.project_code, pr.project_name,
                COALESCE(sp.tax_id, p.tax_id, '') AS vendor_tax_id,
                COALESCE(sp.branch_code, p.branch_code, 'สำนักงานใหญ่') AS vendor_branch,
                COALESCE(sp.address, p.address, '') AS vendor_address
         FROM goods_receipts g
         LEFT JOIN purchase_documents po ON g.purchase_doc_id = po.id
         LEFT JOIN contracts c ON g.contract_id = c.id
         LEFT JOIN projects pr ON g.project_id = pr.id
         LEFT JOIN sale_partners sp ON g.sale_partner_id = sp.id
         LEFT JOIN partners p ON g.partner_id = p.id
         WHERE g.status = 'รับเข้าแล้ว'
           AND COALESCE(g.billing_status, 'ยังไม่ตั้งหนี้') != 'ตั้งหนี้ครบแล้ว'
           AND ROUND(COALESCE(g.total_cost, 0) - COALESCE(g.billed_amount, 0), 2) > 0.01
         ORDER BY g.gr_date DESC, g.id DESC`
      )
      .all();

    const itemStmt = db.prepare(
      `SELECT gi.*, p.expense_account_code, p.cost_price AS product_cost_price
       FROM goods_receipt_items gi
       LEFT JOIN products p ON gi.product_id = p.id
       WHERE gi.gr_id = ?
       ORDER BY gi.line_no ASC, gi.id ASC`
    );

    const data = grs.map((g) => {
      const billed = round2(g.billed_amount || 0);
      const totalCost = round2(g.total_cost || 0);
      return {
        ...g,
        billed_amount: billed,
        remaining_amount: round2(Math.max(0, totalCost - billed)),
        items: itemStmt.all(g.id)
      };
    });

    res.json({ data });
  });

  // 3. Goods Receipts (GR) CRUD & Actions
  app.get('/api/inventory/receipts', ...requireRead, (req, res) => {
    const { q = '', status = '', purchase_doc_id = '', contract_id = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (String(status).trim()) {
      where += ` AND g.status = ?`;
      params.push(String(status).trim());
    }
    if (purchase_doc_id) {
      where += ` AND g.purchase_doc_id = ?`;
      params.push(parseInt(purchase_doc_id, 10));
    }
    if (contract_id) {
      where += ` AND g.contract_id = ?`;
      params.push(parseInt(contract_id, 10));
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (g.gr_number LIKE ? OR g.vendor_name LIKE ? OR g.delivery_note_no LIKE ? OR COALESCE(po.doc_number,'') LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT g.*, po.doc_number AS po_number, c.contract_no, u.full_name AS created_by_name,
                (SELECT COUNT(*) FROM goods_receipt_items gi WHERE gi.gr_id = g.id) AS item_count,
                (SELECT COUNT(*) FROM product_serials ps WHERE ps.gr_id = g.id AND ps.status != 'void') AS serial_count,
                (SELECT pd.doc_number FROM purchase_documents pd
                 WHERE pd.doc_type = 'EXP' AND pd.status != 'ยกเลิก'
                   AND (pd.notes = 'สร้างอัตโนมัติจาก ' || g.gr_number OR pd.subject = 'บิลซื้อสินค้าตามใบรับ ' || g.gr_number)
                 ORDER BY pd.id DESC LIMIT 1) AS expense_doc_number
         FROM goods_receipts g
         LEFT JOIN purchase_documents po ON g.purchase_doc_id = po.id
         LEFT JOIN contracts c ON g.contract_id = c.id
         LEFT JOIN users u ON g.created_by = u.id
         ${where}
         ORDER BY g.gr_date DESC, g.id DESC`
      )
      .all(...params);

    res.json({ data: rows });
  });

  app.get('/api/inventory/receipts/:id', ...requireRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const detail = buildGrDetail(id);
    if (!detail) return res.status(404).json({ error: 'ไม่พบใบรับสินค้าเข้าคลัง' });
    res.json({ data: detail });
  });

  app.post('/api/inventory/receipts', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const grDate = String(b.gr_date || todayYmd()).trim();
      assertPeriodOpen(grDate);
      const rawItems = Array.isArray(b.items) ? b.items : [];
      const validItems = rawItems
        .map((it) => ({
          ...it,
          qty_received: round2(Math.max(0, Number(it.qty_received) || 0)),
          unit_cost: round2(Math.max(0, Number(it.unit_cost) || 0))
        }))
        .filter((it) => String(it.item_name || '').trim() && it.qty_received > 0);

      if (validItems.length === 0) {
        return res.status(400).json({ error: 'กรุณาระบุรายการที่รับเข้าและจำนวนมากกว่า 0 อย่างน้อย 1 รายการ' });
      }

      const purchaseDocId = b.purchase_doc_id ? parseInt(b.purchase_doc_id, 10) || null : null;
      const updateAvgCost = b.update_avg_cost !== false && b.update_avg_cost !== 'false';
      const headerWh = String(b.warehouse_location || '').trim();
      const headerWhId = b.warehouse_id ? parseInt(b.warehouse_id, 10) || null : null;
      const contractId = b.contract_id ? parseInt(b.contract_id, 10) || null : null;
      const projectId = b.project_id ? parseInt(b.project_id, 10) || null : null;
      const partnerId = resolveValidPartnerId(b.partner_id);
      const salePartnerId = b.sale_partner_id ? parseInt(b.sale_partner_id, 10) || null : null;
      const vendorName = String(b.vendor_name || '').trim();

      const defaultWhRow =
        (headerWhId ? db.prepare(`SELECT id, name FROM warehouses WHERE id = ?`).get(headerWhId) : null) ||
        db.prepare(`SELECT id, name FROM warehouses ORDER BY is_default DESC, id ASC LIMIT 1`).get();

      const createdId = withImmediateTx(() => {
        let linkedPo = null;
        if (purchaseDocId) {
          linkedPo = db.prepare(`SELECT * FROM purchase_documents WHERE id = ? AND doc_type IN ('PO', 'WO')`).get(purchaseDocId);
          if (!linkedPo) {
            const err = new Error('ไม่พบใบสั่งซื้อ/สั่งจ้าง (PO/WO) ที่อ้างอิง');
            err.statusCode = 404;
            throw err;
          }
          if (linkedPo.status === 'ยกเลิก') {
            const err = new Error('ไม่สามารถตรวจรับจากใบสั่งซื้อ/สั่งจ้างที่ถูกยกเลิกแล้ว');
            err.statusCode = 409;
            throw err;
          }
          if (['รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว'].includes(linkedPo.status)) {
            const err = new Error(`ใบสั่งซื้อ/สั่งจ้าง ${linkedPo.doc_number} รับสินค้าครบถ้วนแล้ว`);
            err.statusCode = 409;
            throw err;
          }
          if (
            ['ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข'].includes(linkedPo.status) ||
            ['draft', 'pending_approval', 'rejected'].includes(linkedPo.approval_status)
          ) {
            const err = new Error(`เอกสาร ${linkedPo.doc_number} ยังไม่ได้รับการอนุมัติ (${linkedPo.status}) กรุณาอนุมัติก่อนตรวจรับ (GR)`);
            err.statusCode = 409;
            throw err;
          }
        }

        const grNumber = String(b.gr_number || '').trim() || generateNextGrNumber(grDate);
        const dup = db.prepare(`SELECT id FROM goods_receipts WHERE gr_number = ?`).get(grNumber);
        if (dup) {
          const err = new Error(`เลขที่ใบรับสินค้า ${grNumber} มีอยู่ในระบบแล้ว`);
          err.statusCode = 409;
          throw err;
        }

        const totalQty = round2(validItems.reduce((s, it) => s + it.qty_received, 0));
        const totalCost = round2(validItems.reduce((s, it) => s + round2(it.qty_received * it.unit_cost), 0));

        const insGr = db
          .prepare(
            `INSERT INTO goods_receipts (
              gr_number, gr_date, status, purchase_doc_id, partner_id, sale_partner_id, vendor_name, contract_id,
              project_id, warehouse_id, delivery_note_no, warehouse_location, total_qty, total_cost, notes, created_by
            ) VALUES (?, ?, 'รับเข้าแล้ว', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            grNumber,
            grDate,
            purchaseDocId,
            partnerId || linkedPo?.partner_id || null,
            salePartnerId || linkedPo?.sale_partner_id || null,
            vendorName || linkedPo?.vendor_name || 'รับเข้าคลังทั่วไป',
            contractId || linkedPo?.contract_id || null,
            projectId || linkedPo?.project_id || null,
            defaultWhRow?.id || null,
            String(b.delivery_note_no || '').trim(),
            headerWh || defaultWhRow?.name || '',
            totalQty,
            totalCost,
            String(b.notes || '').trim(),
            req.user.id
          );

        const newGrId = Number(insGr.lastInsertRowid);
        const insItem = db.prepare(
          `INSERT INTO goods_receipt_items (
            gr_id, line_no, po_item_id, product_id, sku, item_name,
            qty_ordered, qty_received, unit, unit_cost, line_cost,
            warehouse_id, warehouse_location, serial_numbers, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        const insSerial = db.prepare(
          `INSERT INTO product_serials (
            product_id, serial_no, status, gr_id, gr_number, received_date,
            unit_cost, warranty_months, warranty_expiry, warehouse_location,
            contract_id, notes, created_by
          ) VALUES (?, ?, 'in_stock', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        validItems.forEach((it, idx) => {
          const lineCost = round2(it.qty_received * it.unit_cost);
          const serials = parseSerialList(it.serial_numbers);
          const rowWhId = it.warehouse_id ? parseInt(it.warehouse_id, 10) || defaultWhRow?.id || null : defaultWhRow?.id || null;
          const rowWhObj = rowWhId ? db.prepare(`SELECT id, name FROM warehouses WHERE id = ?`).get(rowWhId) : null;
          const rowWh = String(it.warehouse_location || rowWhObj?.name || headerWh || '').trim();
          const productId = it.product_id ? parseInt(it.product_id, 10) || null : null;
          const poItemId = it.po_item_id ? parseInt(it.po_item_id, 10) || null : null;

          insItem.run(
            newGrId,
            idx + 1,
            poItemId,
            productId,
            String(it.sku || '').trim(),
            String(it.item_name || '').trim(),
            round2(Math.max(0, Number(it.qty_ordered) || 0)),
            it.qty_received,
            String(it.unit || 'หน่วย').trim() || 'หน่วย',
            it.unit_cost,
            lineCost,
            rowWhId,
            rowWh,
            serials.join('\n'),
            String(it.notes || '').trim()
          );

          if (productId) {
            const p = db
              .prepare(`SELECT id, stock_qty, cost_price, warranty_months, track_serial, warehouse_location FROM products WHERE id = ?`)
              .get(productId);
            if (p) {
              if (p.track_serial && serials.length > 0 && serials.length !== Math.round(it.qty_received)) {
                const err = new Error(`สินค้า "${it.item_name}" คุม Serial Number กรุณาระบุ SN ให้ครบ ${Math.round(it.qty_received)} รายการ (ปัจจุบัน ${serials.length})`);
                err.statusCode = 400;
                throw err;
              }
              const curQty = round2(p.stock_qty || 0);
              const curCost = round2(p.cost_price || 0);
              const nextQty = round2(curQty + it.qty_received);

              let nextCost = curCost;
              if (updateAvgCost && it.unit_cost > 0 && nextQty > 0) {
                nextCost =
                  curQty > 0
                    ? round2((curQty * curCost + it.qty_received * it.unit_cost) / nextQty)
                    : it.unit_cost;
              }
              const nextLastCost = it.unit_cost > 0 ? it.unit_cost : round2(p.cost_price || 0);
              const nextWh = p.warehouse_location || rowWh;

              db.prepare(
                `UPDATE products
                 SET track_stock = 1, stock_qty = ?, cost_price = ?, last_cost_price = ?,
                     warehouse_location = ?, updated_at = datetime('now', 'localtime')
                 WHERE id = ?`
              ).run(nextQty, nextCost, nextLastCost, nextWh, productId);

              if (rowWhId) {
                db.prepare(
                  `INSERT INTO warehouse_stocks (warehouse_id, product_id, qty_on_hand, updated_at)
                   VALUES (?, ?, ?, datetime('now', 'localtime'))
                   ON CONFLICT(warehouse_id, product_id)
                   DO UPDATE SET qty_on_hand = ROUND(qty_on_hand + excluded.qty_on_hand, 2),
                                 updated_at = datetime('now', 'localtime')`
                ).run(rowWhId, productId, it.qty_received);
              }

              db.prepare(
                `INSERT INTO product_stock_movements (
                  product_id, movement_type, qty_change, balance_after, unit_cost,
                  ref_doc_type, ref_doc_no, contract_id, notes, created_by
                ) VALUES (?, 'IN', ?, ?, ?, 'GR', ?, ?, ?, ?)`
              ).run(
                productId,
                it.qty_received,
                nextQty,
                it.unit_cost,
                grNumber,
                contractId || linkedPo?.contract_id || null,
                linkedPo ? `รับเข้าตาม ${linkedPo.doc_number}` : 'รับสินค้าเข้าคลัง (GR)',
                req.user.id
              );

              const warrantyMonths = Math.max(0, parseInt(it.warranty_months ?? p.warranty_months ?? 12, 10) || 0);
              const warrantyExp = warrantyMonths > 0 ? addMonthsToYmd(grDate, warrantyMonths) : '';
              for (const sn of serials) {
                insSerial.run(
                  productId,
                  sn,
                  newGrId,
                  grNumber,
                  grDate,
                  it.unit_cost,
                  warrantyMonths,
                  warrantyExp,
                  rowWh || nextWh,
                  contractId || linkedPo?.contract_id || null,
                  String(b.delivery_note_no || '').trim() ? `Ref: ${b.delivery_note_no}` : '',
                  req.user.id
                );
              }
            }
          }

          if (purchaseDocId) {
            if (poItemId) {
              const poIt = db.prepare(`SELECT qty, COALESCE(received_qty, 0) AS received_qty, item_name FROM purchase_document_items WHERE id = ? AND doc_id = ?`).get(poItemId, purchaseDocId);
              if (poIt && round2(poIt.received_qty + it.qty_received) > round2(poIt.qty) + 0.001) {
                const err = new Error(`จำนวนรับเข้า "${poIt.item_name}" (${it.qty_received}) เกินยอดค้างรับใน PO (${round2(poIt.qty - poIt.received_qty)})`);
                err.statusCode = 409;
                throw err;
              }
              db.prepare(
                `UPDATE purchase_document_items SET received_qty = ROUND(COALESCE(received_qty, 0) + ?, 2) WHERE id = ? AND doc_id = ?`
              ).run(it.qty_received, poItemId, purchaseDocId);
            } else if (productId) {
              db.prepare(
                `UPDATE purchase_document_items SET received_qty = ROUND(COALESCE(received_qty, 0) + ?, 2)
                 WHERE id = (SELECT id FROM purchase_document_items WHERE doc_id = ? AND product_id = ? LIMIT 1)`
              ).run(it.qty_received, purchaseDocId, productId);
            }
          }
        });

        if (purchaseDocId) {
          recalculatePoReceivingStatus(purchaseDocId);
        }

        return newGrId;
      });

      const created = buildGrDetail(createdId);
      logActivity(
        req.user,
        'CREATE',
        'goods_receipts',
        createdId,
        `รับสินค้าเข้าคลัง ${created.gr_number} (${created.total_qty} หน่วย)`,
        req
      );
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/inventory/receipts/:id/void', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const gr = db.prepare(`SELECT * FROM goods_receipts WHERE id = ?`).get(id);
      if (!gr) return res.status(404).json({ error: 'ไม่พบใบรับสินค้าเข้าคลัง' });
      if (gr.status === 'ยกเลิก') return res.status(409).json({ error: 'ใบรับสินค้านี้ถูกยกเลิกแล้ว' });

      assertPeriodOpen(gr.gr_date);
      const reason = String(req.body?.reason_text || req.body?.void_reason || 'ยกเลิกใบรับสินค้า').trim();

      withImmediateTx(() => {
        const freshGr = db.prepare(`SELECT * FROM goods_receipts WHERE id = ?`).get(id);
        if (!freshGr || freshGr.status === 'ยกเลิก') {
          const err = new Error('ใบรับสินค้านี้ถูกยกเลิกแล้ว');
          err.statusCode = 409;
          throw err;
        }
        const linkedExp = db
          .prepare(`SELECT doc_number FROM purchase_documents WHERE doc_type = 'EXP' AND status != 'ยกเลิก' AND (notes = ? OR subject = ?) LIMIT 1`)
          .get(`สร้างอัตโนมัติจาก ${freshGr.gr_number}`, `บิลซื้อสินค้าตามใบรับ ${freshGr.gr_number}`);
        if (linkedExp) {
          const err = new Error(`ไม่สามารถยกเลิก GR ที่ลงบิลค่าใช้จ่าย (${linkedExp.doc_number}) แล้ว กรุณายกเลิกบิล EXP ก่อน`);
          err.statusCode = 409;
          throw err;
        }
        const items = db.prepare(`SELECT * FROM goods_receipt_items WHERE gr_id = ?`).all(id);
        for (const it of items) {
          if (it.product_id && it.qty_received > 0) {
            const p = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(it.product_id);
            if (p) {
              const nextQty = round2(Math.max(0, round2(p.stock_qty || 0) - round2(it.qty_received)));
              db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
                nextQty,
                it.product_id
              );
              const voidWhId = it.warehouse_id || freshGr.warehouse_id;
              if (voidWhId) {
                db.prepare(
                  `UPDATE warehouse_stocks
                   SET qty_on_hand = MAX(0, ROUND(qty_on_hand - ?, 2)), updated_at = datetime('now', 'localtime')
                   WHERE warehouse_id = ? AND product_id = ?`
                ).run(round2(it.qty_received), voidWhId, it.product_id);
              }
              db.prepare(
                `INSERT INTO product_stock_movements (
                  product_id, movement_type, qty_change, balance_after, unit_cost,
                  ref_doc_type, ref_doc_no, contract_id, notes, created_by
                ) VALUES (?, 'OUT', ?, ?, ?, 'GR_VOID', ?, ?, ?, ?)`
              ).run(
                it.product_id,
                -round2(it.qty_received),
                nextQty,
                round2(it.unit_cost || 0),
                gr.gr_number,
                gr.contract_id || null,
                `ยกเลิก ${gr.gr_number}: ${reason}`,
                req.user.id
              );
            }
          }

          if (gr.purchase_doc_id) {
            if (it.po_item_id) {
              db.prepare(
                `UPDATE purchase_document_items
                 SET received_qty = MAX(0, ROUND(COALESCE(received_qty, 0) - ?, 2))
                 WHERE id = ? AND doc_id = ?`
              ).run(it.qty_received, it.po_item_id, gr.purchase_doc_id);
            } else if (it.product_id) {
              db.prepare(
                `UPDATE purchase_document_items
                 SET received_qty = MAX(0, ROUND(COALESCE(received_qty, 0) - ?, 2))
                 WHERE id = (SELECT id FROM purchase_document_items WHERE doc_id = ? AND product_id = ? LIMIT 1)`
              ).run(it.qty_received, gr.purchase_doc_id, it.product_id);
            }
          }
        }

        if (gr.purchase_doc_id) {
          recalculatePoReceivingStatus(gr.purchase_doc_id, { forceOnVoid: true });
        }

        db.prepare(`UPDATE product_serials SET status = 'void', notes = ? WHERE gr_id = ? AND status = 'in_stock'`).run(
          `ยกเลิกจาก ${gr.gr_number}`,
          id
        );
        db.prepare(
          `UPDATE goods_receipts
           SET status = 'ยกเลิก', void_reason = ?, voided_at = datetime('now', 'localtime'), voided_by = ?
           WHERE id = ?`
        ).run(reason, req.user.id, id);
      });

      logActivity(req.user, 'VOID', 'goods_receipts', id, `ยกเลิกใบรับสินค้า ${gr.gr_number}: ${reason}`, req);
      res.json({ data: buildGrDetail(id) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // Create Purchase Expense Bill (EXP) directly from Goods Receipt
  app.post('/api/inventory/receipts/:id/create-expense', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const b = req.body || {};

      let grNumberForLog = '';
      const createdExpId = withImmediateTx(() => {
        const gr = buildGrDetail(id);
        if (!gr) {
          const err = new Error('ไม่พบใบรับสินค้าเข้าคลัง');
          err.statusCode = 404;
          throw err;
        }
        if (gr.status === 'ยกเลิก') {
          const err = new Error('ไม่สามารถสร้างบิลจากใบรับสินค้าที่ยกเลิกแล้ว');
          err.statusCode = 409;
          throw err;
        }
        if (!gr.items || gr.items.length === 0) {
          const err = new Error('ไม่พบรายการสินค้าในใบรับสินค้า');
          err.statusCode = 400;
          throw err;
        }

        const existingExp = db
          .prepare(
            `SELECT id, doc_number FROM purchase_documents
             WHERE doc_type = 'EXP' AND status != 'ยกเลิก'
               AND (source_gr_id = ? OR notes = ? OR subject = ?)
             ORDER BY id DESC LIMIT 1`
          )
          .get(id, `สร้างอัตโนมัติจาก ${gr.gr_number}`, `บิลซื้อสินค้าตามใบรับ ${gr.gr_number}`);
        if (existingExp) {
          const err = new Error(`ใบรับสินค้า ${gr.gr_number} ลงบิล ${existingExp.doc_number} แล้ว ไม่สามารถลงบิลซ้ำได้`);
          err.statusCode = 409;
          throw err;
        }

        grNumberForLog = gr.gr_number;
        const docDate = String(b.doc_date || gr.gr_date || todayYmd()).trim();
        assertPeriodOpen(docDate);

        const partnerInfo = gr.sale_partner_id
          ? db.prepare(`SELECT tax_id, branch_code, address FROM sale_partners WHERE id = ?`).get(gr.sale_partner_id)
          : gr.partner_id
          ? db.prepare(`SELECT tax_id, branch_code, address FROM partners WHERE id = ?`).get(gr.partner_id)
          : null;

        const vatMode = ['exclusive', 'inclusive', 'none'].includes(b.vat_mode) ? b.vat_mode : 'exclusive';
        const vatRate = vatMode === 'none' ? 0 : 7;
        const subtotal = round2(gr.items.reduce((s, it) => s + round2(it.qty_received * it.unit_cost), 0));
        const vatAmount = vatMode === 'exclusive' ? round2((subtotal * vatRate) / 100) : vatMode === 'inclusive' ? round2((subtotal * vatRate) / (100 + vatRate)) : 0;
        const priceBeforeVat = vatMode === 'inclusive' ? round2(subtotal - vatAmount) : subtotal;
        const grandTotal = vatMode === 'exclusive' ? round2(subtotal + vatAmount) : subtotal;

        const docNumber = generateNextPurchaseNumber('EXP', docDate);
        const ins = db
          .prepare(
            `INSERT INTO purchase_documents (
              doc_type, doc_number, doc_date, due_date, tax_invoice_no, tax_invoice_date, tax_period, status,
              partner_id, sale_partner_id, vendor_name, vendor_tax_id, vendor_branch, vendor_address,
              contract_id, project_id, source_po_id, source_gr_id, expense_category, account_code, subject,
              vat_mode, vat_rate, subtotal, discount_amount, price_before_vat, vat_amount, grand_total,
              wht_rate, wht_amount, net_payable, paid_amount, balance_due, notes, created_by
            ) VALUES ('EXP', ?, ?, ?, ?, ?, ?, 'รอชำระ', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ซื้อสินค้าเข้าคลัง', '51111', ?, ?, ?, ?, 0, ?, ?, ?, 0, 0, ?, 0, ?, ?, ?)`
          )
          .run(
            docNumber,
            docDate,
            docDate,
            String(b.tax_invoice_no || gr.delivery_note_no || '').trim(),
            String(b.tax_invoice_no || gr.delivery_note_no || '').trim() ? docDate : '',
            docDate.slice(0, 7),
            gr.partner_id || null,
            gr.sale_partner_id || null,
            gr.vendor_name || 'ผู้ขาย',
            partnerInfo?.tax_id || '',
            partnerInfo?.branch_code || 'สำนักงานใหญ่',
            partnerInfo?.address || '',
            gr.contract_id || null,
            gr.project_id || null,
            gr.purchase_doc_id || null,
            gr.id,
            `บิลซื้อสินค้าตามใบรับ ${gr.gr_number}`,
            vatMode,
            vatRate,
            subtotal,
            priceBeforeVat,
            vatAmount,
            grandTotal,
            grandTotal,
            grandTotal,
            `สร้างอัตโนมัติจาก ${gr.gr_number}`,
            req.user.id
          );

        db.prepare(
          `UPDATE goods_receipts SET billed_amount = ?, billing_status = 'ตั้งหนี้ครบแล้ว' WHERE id = ?`
        ).run(subtotal, gr.id);

        const expId = Number(ins.lastInsertRowid);
        const insItem = db.prepare(
          `INSERT INTO purchase_document_items (
            doc_id, line_no, product_id, sku, item_name, description, qty, unit, unit_price, discount_amount, line_total, is_vat_exempt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0)`
        );
        gr.items.forEach((it, idx) => {
          insItem.run(
            expId,
            idx + 1,
            it.product_id || null,
            it.sku || '',
            it.item_name,
            it.serial_numbers ? `S/N: ${it.serial_numbers.replace(/\n/g, ', ')}` : '',
            it.qty_received,
            it.unit || 'หน่วย',
            it.unit_cost,
            round2(it.qty_received * it.unit_cost)
          );
        });

        if (gr.purchase_doc_id) {
          const po = db.prepare(`SELECT status FROM purchase_documents WHERE id = ?`).get(gr.purchase_doc_id);
          if (po && po.status === 'รับครบแล้ว') {
            db.prepare(`UPDATE purchase_documents SET status = 'รับของ/ตั้งหนี้แล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
              gr.purchase_doc_id
            );
          }
        }

        autoPostPurchaseDocument(expId, req.user);
        return expId;
      });

      const expDoc = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(createdExpId);
      logActivity(req.user, 'CREATE', 'purchase_documents', createdExpId, `ตั้งหนี้ ${expDoc.doc_number} จาก ${grNumberForLog}`, req);
      res.status(201).json({ data: expDoc });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // 4. Stock Movements Log (All Products) & Bulk Stock Issue / Adjustment
  app.get('/api/inventory/movements', ...requireRead, (req, res) => {
    const showCost = canViewCostMargin(req.user);
    const { product_id = '', movement_type = '', q = '', limit = '200' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (product_id) {
      where += ` AND m.product_id = ?`;
      params.push(parseInt(product_id, 10));
    }
    if (String(movement_type).trim()) {
      where += ` AND m.movement_type = ?`;
      params.push(String(movement_type).trim().toUpperCase());
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (p.product_code LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.name LIKE ? OR m.ref_doc_no LIKE ? OR m.notes LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like, like, like, like, like);
    }

    const lim = Math.min(500, Math.max(20, parseInt(limit, 10) || 200));
    const rows = db
      .prepare(
        `SELECT m.*, p.product_code, p.sku, p.barcode, p.name AS product_name, p.unit, c.contract_no, u.full_name AS created_by_name
         FROM product_stock_movements m
         JOIN products p ON m.product_id = p.id
         LEFT JOIN contracts c ON m.contract_id = c.id
         LEFT JOIN users u ON m.created_by = u.id
         ${where}
         ORDER BY m.id DESC
         LIMIT ?`
      )
      .all(...params, lim)
      .map((r) => {
        if (!showCost) delete r.unit_cost;
        return r;
      });

    res.json({ data: rows });
  });

  app.get('/api/inventory/issues', ...requireRead, (req, res) => {
    const { project_id = '', contract_id = '', q = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (project_id) {
      where += ` AND si.project_id = ?`;
      params.push(parseInt(project_id, 10));
    }
    if (contract_id) {
      where += ` AND si.contract_id = ?`;
      params.push(parseInt(contract_id, 10));
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (si.issue_number LIKE ? OR si.notes LIKE ? OR COALESCE(pr.project_name,'') LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like, like);
    }
    const rows = db
      .prepare(
        `SELECT si.*, pr.project_code, pr.project_name, c.contract_no, u.full_name AS issued_by_name,
                (SELECT COUNT(*) FROM stock_issue_items sii WHERE sii.issue_id = si.id) AS item_count
         FROM stock_issues si
         LEFT JOIN projects pr ON si.project_id = pr.id
         LEFT JOIN contracts c ON si.contract_id = c.id
         LEFT JOIN users u ON si.issued_by_user_id = u.id
         ${where}
         ORDER BY si.issue_date DESC, si.id DESC`
      )
      .all(...params);
    res.json({ data: rows });
  });

  app.get('/api/inventory/issues/:id', ...requireRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const issue = db
      .prepare(
        `SELECT si.*, pr.project_code, pr.project_name, c.contract_no, c.agency AS contract_agency, u.full_name AS issued_by_name
         FROM stock_issues si
         LEFT JOIN projects pr ON si.project_id = pr.id
         LEFT JOIN contracts c ON si.contract_id = c.id
         LEFT JOIN users u ON si.issued_by_user_id = u.id
         WHERE si.id = ?`
      )
      .get(id);
    if (!issue) return res.status(404).json({ error: 'ไม่พบใบเบิกวัสดุ (ISS)' });
    const items = db
      .prepare(`SELECT * FROM stock_issue_items WHERE issue_id = ? ORDER BY line_no ASC, id ASC`)
      .all(id);
    res.json({ data: { ...issue, items } });
  });

  app.post('/api/inventory/issue', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const mType = String(b.movement_type || 'OUT').toUpperCase() === 'ADJUST' ? 'ADJUST' : 'OUT';
      const rawItems = Array.isArray(b.items) ? b.items : [];
      if (rawItems.length === 0) {
        return res.status(400).json({ error: 'กรุณาระบุรายการสินค้าที่ต้องการทำรายการ' });
      }
      const projectId = b.project_id ? parseInt(b.project_id, 10) || null : null;
      let contractId = b.contract_id ? parseInt(b.contract_id, 10) || null : null;
      if (!contractId && projectId) {
        const proj = db.prepare(`SELECT registry_contract_id FROM projects WHERE id = ?`).get(projectId);
        if (proj?.registry_contract_id) contractId = proj.registry_contract_id;
      }
      const issueDate = String(b.issue_date || todayYmd()).trim();
      assertPeriodOpen(issueDate);
      const refDocNo =
        String(b.ref_doc_no || '').trim() ||
        (mType === 'OUT' ? generateNextDocSequence('ISS', issueDate) : `ADJ-${issueDate.replace(/-/g, '')}`);
      const notes = String(b.notes || (mType === 'OUT' ? 'เบิกจ่ายสินค้าออกจากคลัง' : 'ปรับยอดตรวจนับสต๊อค')).trim();

      let createdIssueId = null;
      const results = withImmediateTx(() => {
        const out = [];
        const issueItemsToInsert = [];
        for (const it of rawItems) {
          const productId = parseInt(it.product_id, 10);
          const qtyVal = round2(Number(it.qty) || 0);
          if (!productId) continue;
          if (mType === 'OUT' && qtyVal <= 0) continue;

          const prod = db.prepare(`SELECT id, sku, name, unit, stock_qty, cost_price FROM products WHERE id = ?`).get(productId);
          if (!prod) continue;

          const curQty = round2(prod.stock_qty || 0);
          let delta = 0;
          let nextQty = curQty;
          if (mType === 'OUT') {
            if (qtyVal > curQty) {
              const err = new Error(`สินค้า ${prod.name} มีคงเหลือ ${curQty} ไม่เพียงพอสำหรับเบิก ${qtyVal}`);
              err.statusCode = 409;
              throw err;
            }
            delta = -round2(qtyVal);
            nextQty = round2(curQty - qtyVal);
          } else {
            nextQty = round2(Math.max(0, qtyVal));
            delta = round2(nextQty - curQty);
          }

          db.prepare(
            `UPDATE products SET track_stock = 1, stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
          ).run(nextQty, productId);

          const unitCost = round2(prod.cost_price || 0);
          db.prepare(
            `INSERT INTO product_stock_movements (
              product_id, movement_type, qty_change, balance_after, unit_cost,
              ref_doc_type, ref_doc_no, contract_id, notes, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            productId,
            mType,
            delta,
            nextQty,
            unitCost,
            mType === 'OUT' ? 'ISSUE' : 'ADJUST',
            refDocNo,
            contractId,
            String(it.notes || notes).trim(),
            req.user.id
          );

          const serialNos = parseSerialList(it.serial_nos);
          if (mType === 'OUT' && serialNos.length > 0) {
            const updSn = db.prepare(
              `UPDATE product_serials
               SET status = 'issued', issued_date = ?, issued_ref = ?, contract_id = COALESCE(?, contract_id)
               WHERE product_id = ? AND serial_no = ? AND status = 'in_stock'`
            );
            for (const sn of serialNos) {
              updSn.run(todayYmd(), refDocNo, contractId, productId, sn);
            }
          }
          if (mType === 'OUT' && Array.isArray(it.serial_ids) && it.serial_ids.length > 0) {
            const updSnId = db.prepare(
              `UPDATE product_serials
               SET status = 'issued', issued_date = ?, issued_ref = ?, contract_id = COALESCE(?, contract_id)
               WHERE id = ? AND product_id = ? AND status = 'in_stock'`
            );
            for (const sid of it.serial_ids) {
              updSnId.run(todayYmd(), refDocNo, contractId, parseInt(sid, 10), productId);
            }
          }

          if (mType === 'OUT') {
            issueItemsToInsert.push({
              product_id: productId,
              cost_code_id: it.cost_code_id ? parseInt(it.cost_code_id, 10) || null : null,
              sku: prod.sku || '',
              item_name: prod.name,
              qty: qtyVal,
              unit: prod.unit || 'หน่วย',
              unit_cost: unitCost,
              line_cost: round2(qtyVal * unitCost),
              serial_numbers: serialNos.join(', '),
              notes: String(it.notes || '').trim()
            });
          }

          out.push({ product_id: productId, sku: prod.sku, balance_after: nextQty, qty_change: delta });
        }

        if (mType === 'OUT' && issueItemsToInsert.length > 0) {
          const totalQty = round2(issueItemsToInsert.reduce((s, x) => s + x.qty, 0));
          const totalCost = round2(issueItemsToInsert.reduce((s, x) => s + x.line_cost, 0));
          const insIssue = db
            .prepare(
              `INSERT INTO stock_issues (
                issue_number, issue_date, project_id, contract_id, requested_by_user_id, issued_by_user_id,
                status, total_qty, total_cost, notes, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, 'เบิกใช้งานแล้ว', ?, ?, ?, ?)`
            )
            .run(refDocNo, issueDate, projectId, contractId, req.user.id, req.user.id, totalQty, totalCost, notes, req.user.id);
          createdIssueId = Number(insIssue.lastInsertRowid);
          const insItem = db.prepare(
            `INSERT INTO stock_issue_items (
              issue_id, line_no, product_id, cost_code_id, sku, item_name, qty, unit, unit_cost, line_cost, serial_numbers, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          );
          issueItemsToInsert.forEach((item, idx) => {
            insItem.run(
              createdIssueId,
              idx + 1,
              item.product_id,
              item.cost_code_id,
              item.sku,
              item.item_name,
              item.qty,
              item.unit,
              item.unit_cost,
              item.line_cost,
              item.serial_numbers,
              item.notes
            );
          });
        }

        return out;
      });

      if (results.length === 0) {
        return res.status(400).json({ error: 'ไม่มีรายการสินค้าที่ถูกต้องสำหรับทำรายการ' });
      }
      logActivity(
        req.user,
        mType === 'OUT' ? 'STOCK_OUT' : 'STOCK_ADJUST',
        'product_stock_movements',
        createdIssueId,
        `${mType === 'OUT' ? 'เบิกสินค้า' : 'ปรับยอดสต๊อค'} ${refDocNo} (${results.length} รายการ)`,
        req
      );
      res.status(201).json({ ok: true, issue_id: createdIssueId, ref_doc_no: refDocNo, results });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // 5. Serial Numbers & Warranty Registry
  app.get('/api/inventory/serials', ...requireRead, (req, res) => {
    const { q = '', status = '', product_id = '' } = req.query;
    let where = ` WHERE ps.status != 'void'`;
    const params = [];
    if (String(status).trim()) {
      where += ` AND ps.status = ?`;
      params.push(String(status).trim());
    }
    if (product_id) {
      where += ` AND ps.product_id = ?`;
      params.push(parseInt(product_id, 10));
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (ps.serial_no LIKE ? OR pr.product_code LIKE ? OR pr.sku LIKE ? OR pr.name LIKE ? OR ps.gr_number LIKE ? OR ps.issued_ref LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT ps.*, pr.product_code, pr.sku, pr.barcode, pr.name AS product_name, pr.brand, pr.model,
                c.contract_no, pt.name AS customer_name
         FROM product_serials ps
         JOIN products pr ON ps.product_id = pr.id
         LEFT JOIN contracts c ON ps.contract_id = c.id
         LEFT JOIN partners pt ON ps.partner_id = pt.id
         ${where}
         ORDER BY ps.id DESC
         LIMIT 500`
      )
      .all(...params);

    res.json({ data: rows });
  });

  app.put('/api/inventory/serials/:id', ...requireWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM product_serials WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูล Serial Number' });

    const b = req.body || {};
    const validStatuses = new Set(['in_stock', 'issued', 'warranty_claim', 'returned']);
    const nextStatus = validStatuses.has(b.status) ? b.status : ex.status;
    db.prepare(
      `UPDATE product_serials
       SET status = ?, contract_id = ?, partner_id = ?, issued_date = ?, issued_ref = ?, notes = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      b.contract_id === '' || b.contract_id === null ? null : b.contract_id !== undefined ? parseInt(b.contract_id, 10) || null : ex.contract_id,
      b.partner_id === '' || b.partner_id === null ? null : b.partner_id !== undefined ? resolveValidPartnerId(b.partner_id) : ex.partner_id,
      nextStatus === 'issued' && !ex.issued_date ? todayYmd() : String(b.issued_date ?? ex.issued_date).trim(),
      String(b.issued_ref ?? ex.issued_ref).trim(),
      String(b.notes ?? ex.notes).trim(),
      id
    );
    const updated = db.prepare(`SELECT * FROM product_serials WHERE id = ?`).get(id);
    res.json({ data: updated });
  });

  // 6. Delivery Orders (DO) + Auto Stock Deduction + Auto COGS Journal + Warranty Activation
  function buildDoDetail(id) {
    const row = db
      .prepare(
        `SELECT d.*, s.doc_number AS sale_doc_number, s.doc_type AS sale_doc_type,
                c.contract_no, c.title AS contract_title, p.partner_code, u.full_name AS created_by_name
         FROM delivery_orders d
         LEFT JOIN sale_documents s ON d.sale_doc_id = s.id
         LEFT JOIN contracts c ON d.contract_id = c.id
         LEFT JOIN partners p ON d.partner_id = p.id
         LEFT JOIN users u ON d.created_by = u.id
         WHERE d.id = ?`
      )
      .get(id);
    if (!row) return null;
    const items = db
      .prepare(`SELECT * FROM delivery_order_items WHERE do_id = ? ORDER BY line_no ASC, id ASC`)
      .all(id);
    const serials = db
      .prepare(
        `SELECT ps.*, pr.sku, pr.name AS product_name
         FROM product_serials ps
         JOIN products pr ON ps.product_id = pr.id
         WHERE ps.do_id = ?
         ORDER BY ps.id ASC`
      )
      .all(id);
    return { ...row, items, serials };
  }

  app.get('/api/inventory/next-do-number', ...requireRead, (req, res) => {
    res.json({ do_number: generateNextDoNumber(req.query.do_date || todayYmd()) });
  });

  app.get('/api/inventory/deliveries', ...requireRead, (req, res) => {
    const showCost = canViewCostMargin(req.user);
    const { q = '', status = '', sale_doc_id = '', contract_id = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (String(status).trim()) {
      where += ` AND d.status = ?`;
      params.push(String(status).trim());
    }
    if (sale_doc_id) {
      where += ` AND d.sale_doc_id = ?`;
      params.push(parseInt(sale_doc_id, 10));
    }
    if (contract_id) {
      where += ` AND d.contract_id = ?`;
      params.push(parseInt(contract_id, 10));
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (d.do_number LIKE ? OR d.customer_name LIKE ? OR d.tracking_no LIKE ? OR COALESCE(s.doc_number,'') LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT d.*, s.doc_number AS sale_doc_number, c.contract_no, u.full_name AS created_by_name,
                (SELECT COUNT(*) FROM delivery_order_items di WHERE di.do_id = d.id) AS item_count,
                (SELECT COUNT(*) FROM product_serials ps WHERE ps.do_id = d.id) AS serial_count
         FROM delivery_orders d
         LEFT JOIN sale_documents s ON d.sale_doc_id = s.id
         LEFT JOIN contracts c ON d.contract_id = c.id
         LEFT JOIN users u ON d.created_by = u.id
         ${where}
         ORDER BY d.do_date DESC, d.id DESC`
      )
      .all(...params)
      .map((r) => {
        if (!showCost) delete r.total_cogs;
        return r;
      });

    res.json({ data: rows });
  });

  app.get('/api/inventory/deliveries/:id', ...requireRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const detail = buildDoDetail(id);
    if (!detail) return res.status(404).json({ error: 'ไม่พบใบส่งสินค้า (DO)' });
    if (!canViewCostMargin(req.user)) {
      delete detail.total_cogs;
      detail.items = (detail.items || []).map((it) => {
        const c = { ...it };
        delete c.unit_cost;
        delete c.line_cogs;
        return c;
      });
    }
    res.json({ data: detail });
  });

  app.post('/api/inventory/deliveries', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const doDate = String(b.do_date || todayYmd()).trim();
      assertPeriodOpen(doDate);

      const customerName = String(b.customer_name || '').trim();
      if (!customerName) return res.status(400).json({ error: 'กรุณาระบุชื่อลูกค้า / ผู้รับสินค้า' });

      const rawItems = Array.isArray(b.items) ? b.items : [];
      const validItems = rawItems
        .map((it) => ({
          ...it,
          qty_delivered: round2(Math.max(0, Number(it.qty_delivered) || 0))
        }))
        .filter((it) => String(it.item_name || '').trim() && it.qty_delivered > 0);

      if (validItems.length === 0) {
        return res.status(400).json({ error: 'กรุณาระบุรายการสินค้าและจำนวนที่ส่งมอบมากกว่า 0' });
      }

      const saleDocId = b.sale_doc_id ? parseInt(b.sale_doc_id, 10) || null : null;
      const partnerId = resolveValidPartnerId(b.partner_id);
      const salePartnerId = b.sale_partner_id ? parseInt(b.sale_partner_id, 10) || null : null;
      const contractId = b.contract_id ? parseInt(b.contract_id, 10) || null : null;
      const startWarrantyOnDelivery = b.start_warranty_on_delivery !== false && b.start_warranty_on_delivery !== 'false';

      const createdId = withImmediateTx(() => {
        const doNumber = String(b.do_number || '').trim() || generateNextDoNumber(doDate);
        const dup = db.prepare(`SELECT id FROM delivery_orders WHERE do_number = ?`).get(doNumber);
        if (dup) {
          const err = new Error(`เลขที่ใบส่งสินค้า ${doNumber} มีอยู่ในระบบแล้ว`);
          err.statusCode = 409;
          throw err;
        }

        let totalQty = 0;
        let totalCogs = 0;

        const insDo = db
          .prepare(
            `INSERT INTO delivery_orders (
              do_number, do_date, status, sale_doc_id, partner_id, sale_partner_id,
              customer_name, customer_address, customer_contact, customer_phone,
              contract_id, delivered_by, receiver_name, tracking_no,
              total_qty, total_cogs, notes, created_by
            ) VALUES (?, ?, 'ส่งมอบแล้ว', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
          )
          .run(
            doNumber,
            doDate,
            saleDocId,
            partnerId,
            salePartnerId,
            customerName,
            String(b.customer_address || '').trim(),
            String(b.customer_contact || '').trim(),
            String(b.customer_phone || '').trim(),
            contractId,
            String(b.delivered_by || req.user.full_name || '').trim(),
            String(b.receiver_name || b.customer_contact || '').trim(),
            String(b.tracking_no || '').trim(),
            String(b.notes || '').trim(),
            req.user.id
          );

        const newDoId = Number(insDo.lastInsertRowid);
        const insItem = db.prepare(
          `INSERT INTO delivery_order_items (
            do_id, line_no, product_id, sku, item_name, qty_ordered, qty_delivered,
            unit, unit_cost, line_cogs, serial_numbers, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        validItems.forEach((it, idx) => {
          const productId = it.product_id ? parseInt(it.product_id, 10) || null : null;
          const serials = parseSerialList(it.serial_numbers);
          let unitCost = round2(Math.max(0, Number(it.unit_cost) || 0));

          if (productId) {
            const p = db.prepare(`SELECT id, stock_qty, cost_price, warranty_months, item_type, track_stock FROM products WHERE id = ?`).get(productId);
            if (p) {
              if (unitCost <= 0) unitCost = round2(p.cost_price || 0);
              
              // ตรวจสอบประเภทสินค้า
              const itemType = String(p.item_type || '').trim();
              
              // จัดการสินค้าชุด (Bundle Items)
              let itemsToProcess = [];
              if (itemType === 'bundle' && p.track_stock === 1) {
                // สินค้าชุด: ดึงรายการสินค้าลูกจาก product_bundle_items
                const bundleItems = db.prepare(
                  `SELECT bi.qty AS qty_per_bundle, c.stock_qty, c.cost_price, c.id AS child_product_id
                   FROM product_bundle_items bi
                   JOIN products c ON bi.child_product_id = c.id
                   WHERE bi.bundle_product_id = ?`
                ).all(productId);
                
                // ตรวจสอบสต็อกสินค้าลูกแต่ละตัวก่อนตัด
                for (const bi of bundleItems) {
                  const childQtyNeeded = round2(it.qty_delivered * bi.qty_per_bundle);
                  if (bi.stock_qty < childQtyNeeded) {
                    const childProd = db.prepare(`SELECT product_code, name FROM products WHERE id = ?`).get(bi.child_product_id);
                    const err = new Error(`สินค้า ${childProd?.product_code || childProd?.name || 'ลูกชุด'} มีคงเหลือ ${bi.stock_qty} ไม่เพียงพอสำหรับส่งมอบ (${childQtyNeeded})`);
                    err.statusCode = 409;
                    throw err;
                  }
                }
                
                // หากมีสต็อกเพียงพอ บันทึกรายการสินค้าลูกทั้งหมด
                for (const bi of bundleItems) {
                  const childQtyNeeded = round2(it.qty_delivered * bi.qty_per_bundle);
                  itemsToProcess.push({
                    productId: bi.child_product_id,
                    qty: childQtyNeeded,
                    unitCost: round2(bi.cost_price || 0)
                  });
                }
              } else if (p.track_stock === 1 && itemType !== 'service') {
                // สินค้าทั่วไปที่คุมสต็อก: ตรวจสอบสต็อกก่อนตัด (ห้ามปัดเศษเป็น 0 อัตโนมัติ)
                const curQty = round2(p.stock_qty || 0);
                if (curQty < it.qty_delivered) {
                  const err = new Error(`สินค้า ${p.product_code || p.name} มีคงเหลือ ${curQty} ไม่เพียงพอสำหรับส่งมอบ (${it.qty_delivered})`);
                  err.statusCode = 409;
                  throw err;
                }
                itemsToProcess.push({
                  productId: productId,
                  qty: it.qty_delivered,
                  unitCost: unitCost
                });
              } else {
                // Service หรือไม่คุมสต็อก: ไม่ต้องตรวจสอบสต็อก
                itemsToProcess.push({
                  productId: productId,
                  qty: it.qty_delivered,
                  unitCost: unitCost
                });
              }
              
              // ตัดสต็อกและบันทึกประวัติ
              for (const item of itemsToProcess) {
                const prodId = item.productId;
                const productForStock = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prodId);
                const curQty = round2(productForStock?.stock_qty || 0);
                const nextQty = round2(curQty - item.qty);
                
                db.prepare(
                  `UPDATE products SET track_stock = 1, stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
                ).run(nextQty, prodId);
                
                db.prepare(
                  `INSERT INTO product_stock_movements (
                    product_id, movement_type, qty_change, balance_after, unit_cost,
                    ref_doc_type, ref_doc_no, contract_id, notes, created_by
                  ) VALUES (?, 'OUT', ?, ?, ?, 'DO', ?, ?, ?, ?)`
                ).run(
                  prodId,
                  -item.qty,
                  nextQty,
                  item.unitCost,
                  doNumber,
                  contractId,
                  `ส่งมอบสินค้าตาม ${doNumber} (${customerName})`,
                  req.user.id
                );
              }
              
              const warrantyMonths = Math.max(0, parseInt(p.warranty_months ?? 12, 10) || 0);
              const warrantyExp = warrantyMonths > 0 ? addMonthsToYmd(doDate, warrantyMonths) : '';
              
              for (const sn of serials) {
                const exSn = db
                  .prepare(`SELECT id, status, warranty_months, warranty_expiry FROM product_serials WHERE product_id = ? AND UPPER(serial_no) = UPPER(?) AND status != 'void' LIMIT 1`)
                  .get(productId, sn);
                if (exSn && exSn.status !== 'in_stock') {
                  const err = new Error(`Serial ${sn} ถูกเบิก/ส่งมอบไปแล้ว (${exSn.status})`);
                  err.statusCode = 409;
                  throw err;
                }
                if (exSn) {
                  const effExp = startWarrantyOnDelivery && warrantyExp ? warrantyExp : exSn.warranty_expiry;
                  db.prepare(
                    `UPDATE product_serials
                     SET status = 'issued', do_id = ?, do_number = ?, issued_date = ?, issued_ref = ?,
                         partner_id = COALESCE(?, partner_id), contract_id = COALESCE(?, contract_id),
                         warranty_expiry = COALESCE(NULLIF(?, ''), warranty_expiry)
                     WHERE id = ?`
                  ).run(newDoId, doNumber, doDate, doNumber, partnerId, contractId, effExp, exSn.id);
                } else {
                  db.prepare(
                    `INSERT INTO product_serials (
                      product_id, serial_no, status, do_id, do_number, received_date,
                      unit_cost, warranty_months, warranty_expiry, issued_date, issued_ref,
                      contract_id, partner_id, notes, created_by
                    ) VALUES (?, ?, 'issued', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
                  ).run(
                    productId,
                    sn,
                    newDoId,
                    doNumber,
                    doDate,
                    unitCost,
                    warrantyMonths,
                    warrantyExp,
                    doDate,
                    doNumber,
                    contractId,
                    partnerId,
                    `ลงทะเบียนอัตโนมัติตอนส่งมอบ ${doNumber}`,
                    req.user.id
                  );
                }
              }
            }
          }

          const lineCogs = round2(it.qty_delivered * unitCost);
          totalQty = round2(totalQty + it.qty_delivered);
          totalCogs = round2(totalCogs + lineCogs);

          insItem.run(
            newDoId,
            idx + 1,
            productId,
            String(it.sku || '').trim(),
            String(it.item_name || '').trim(),
            round2(Math.max(0, Number(it.qty_ordered) || it.qty_delivered)),
            it.qty_delivered,
            String(it.unit || 'หน่วย').trim() || 'หน่วย',
            unitCost,
            lineCogs,
            serials.join('\n'),
            String(it.notes || '').trim()
          );
        });

        db.prepare(`UPDATE delivery_orders SET total_qty = ?, total_cogs = ? WHERE id = ?`).run(totalQty, totalCogs, newDoId);
        autoPostDeliveryCogs(newDoId, req.user);
        return newDoId;
      });

      const created = buildDoDetail(createdId);
      logActivity(req.user, 'CREATE', 'delivery_orders', createdId, `ส่งมอบสินค้า ${created.do_number}: ${created.customer_name}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/inventory/deliveries/:id/void', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const d = db.prepare(`SELECT * FROM delivery_orders WHERE id = ?`).get(id);
      if (!d) return res.status(404).json({ error: 'ไม่พบใบส่งสินค้า (DO)' });
      if (d.status === 'ยกเลิก') return res.status(409).json({ error: 'ใบส่งสินค้านี้ถูกยกเลิกแล้ว' });

      assertPeriodOpen(d.do_date);
      const reason = String(req.body?.reason_text || req.body?.void_reason || 'ยกเลิกใบส่งสินค้า').trim();

      withImmediateTx(() => {
        const freshDo = db.prepare(`SELECT * FROM delivery_orders WHERE id = ?`).get(id);
        if (!freshDo || freshDo.status === 'ยกเลิก') {
          const err = new Error('ใบส่งสินค้านี้ถูกยกเลิกแล้ว');
          err.statusCode = 409;
          throw err;
        }
        const items = db.prepare(`SELECT * FROM delivery_order_items WHERE do_id = ?`).all(id);
        for (const it of items) {
          if (it.product_id && it.qty_delivered > 0) {
            const p = db.prepare(`SELECT stock_qty, item_type, track_stock FROM products WHERE id = ?`).get(it.product_id);
            if (p) {
              // ตรวจสอบประเภทสินค้า
              const itemType = String(p.item_type || '').trim();
              
              // จัดการสินค้าชุด (Bundle Items)
              if (itemType === 'bundle' && p.track_stock === 1) {
                // สินค้าชุด: ดึงรายการสินค้าลูกจาก product_bundle_items
                const bundleItems = db.prepare(
                  `SELECT bi.qty AS qty_per_bundle, c.stock_qty, c.id AS child_product_id
                   FROM product_bundle_items bi
                   JOIN products c ON bi.child_product_id = c.id
                   WHERE bi.bundle_product_id = ?`
                ).all(it.product_id);
                
                // คืนสต็อกสินค้าลูกแต่ละตัว
                for (const bi of bundleItems) {
                  const childQtyToReturn = round2(it.qty_delivered * bi.qty_per_bundle);
                  const nextQty = round2(bi.stock_qty + childQtyToReturn);
                  
                  db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
                    nextQty,
                    bi.child_product_id
                  );
                  
                  db.prepare(
                    `INSERT INTO product_stock_movements (
                      product_id, movement_type, qty_change, balance_after, unit_cost,
                      ref_doc_type, ref_doc_no, contract_id, notes, created_by
                    ) VALUES (?, 'IN', ?, ?, ?, 'DO_VOID', ?, ?, ?, ?)`
                  ).run(
                    bi.child_product_id,
                    round2(childQtyToReturn),
                    nextQty,
                    round2(it.unit_cost || 0),
                    d.do_number,
                    d.contract_id || null,
                    `ยกเลิก ${d.do_number}: ${reason}`,
                    req.user.id
                  );
                }
              } else if (p.track_stock === 1 && itemType !== 'service') {
                // สินค้าทั่วไปที่คุมสต็อก
                const nextQty = round2(p.stock_qty + it.qty_delivered);
                db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
                  nextQty,
                  it.product_id
                );
                db.prepare(
                  `INSERT INTO product_stock_movements (
                    product_id, movement_type, qty_change, balance_after, unit_cost,
                    ref_doc_type, ref_doc_no, contract_id, notes, created_by
                  ) VALUES (?, 'IN', ?, ?, ?, 'DO_VOID', ?, ?, ?, ?)`
                ).run(
                  it.product_id,
                  round2(it.qty_delivered),
                  nextQty,
                  round2(it.unit_cost || 0),
                  d.do_number,
                  d.contract_id || null,
                  `ยกเลิก ${d.do_number}: ${reason}`,
                  req.user.id
                );
              }
              // Service หรือไม่คุมสต็อก: ไม่ต้องคืนสต็อก
            }
          }
        }

        // Revert serials linked to this DO
        db.prepare(
          `UPDATE product_serials
           SET status = CASE WHEN gr_id IS NOT NULL THEN 'in_stock' ELSE 'void' END,
               do_id = NULL, do_number = '', issued_date = '', issued_ref = ''
           WHERE do_id = ?`
        ).run(id);

        voidSourceJournals('delivery_order', id);
        db.prepare(
          `UPDATE delivery_orders
           SET status = 'ยกเลิก', void_reason = ?, voided_at = datetime('now', 'localtime'), voided_by = ?
           WHERE id = ?`
        ).run(reason, req.user.id, id);
      });

      logActivity(req.user, 'VOID', 'delivery_orders', id, `ยกเลิกใบส่งสินค้า ${d.do_number}: ${reason}`, req);
      res.json({ data: buildDoDetail(id) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // 7. Serial Number / Warranty Lookup Endpoint
  app.get('/api/inventory/warranty/:serial', ...requireRead, (req, res) => {
    const serial = String(req.params.serial || '').trim();
    if (!serial) return res.status(400).json({ error: 'กรุณาระบุหมายเลข Serial Number' });

    const row = db
      .prepare(
        `SELECT ps.*, pr.product_code, pr.sku, pr.barcode, pr.name AS product_name, pr.brand, pr.model, pr.part_number,
                c.contract_no, c.title AS contract_title,
                pt.name AS customer_name, pt.phone AS customer_phone,
                g.gr_date, g.vendor_name,
                d.do_date
         FROM product_serials ps
         JOIN products pr ON ps.product_id = pr.id
         LEFT JOIN contracts c ON ps.contract_id = c.id
         LEFT JOIN partners pt ON ps.partner_id = pt.id
         LEFT JOIN goods_receipts g ON ps.gr_id = g.id
         LEFT JOIN delivery_orders d ON ps.do_id = d.id
         WHERE UPPER(ps.serial_no) = UPPER(?) AND ps.status != 'void'
         ORDER BY ps.id DESC
         LIMIT 1`
      )
      .get(serial);

    if (!row) {
      return res.status(404).json({ error: `ไม่พบข้อมูล Serial Number "${serial}" ในระบบ` });
    }

    const today = todayYmd();
    let isUnderWarranty = false;
    let daysRemaining = null;
    if (row.warranty_expiry) {
      const expMs = Date.parse(`${row.warranty_expiry}T23:59:59Z`);
      const nowMs = Date.parse(`${today}T00:00:00Z`);
      if (Number.isFinite(expMs) && Number.isFinite(nowMs)) {
        daysRemaining = Math.ceil((expMs - nowMs) / 86400000);
        isUnderWarranty = daysRemaining >= 0;
      }
    }

    res.json({
      data: {
        ...row,
        is_under_warranty: isUnderWarranty,
        days_remaining: daysRemaining
      }
    });
  });
}

module.exports = { registerInventoryRoutes };
