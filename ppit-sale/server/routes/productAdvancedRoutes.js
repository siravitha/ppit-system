const { adjustWarehouse, seedWarehouse } = require('../stock');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { db, getSetting, setSetting, logActivity, withImmediateTx, generateNextProductCode } = require('../../../server/db');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { generateProductSpecWithAi } = require('../../../server/productSpecAi');

const ROOT_DIR = path.resolve(__dirname, '../../..');
const PRODUCTS_UPLOAD_DIR = path.join(ROOT_DIR, 'uploads', 'products');
if (!fs.existsSync(PRODUCTS_UPLOAD_DIR)) {
  fs.mkdirSync(PRODUCTS_UPLOAD_DIR, { recursive: true });
}

const uploadSpec = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, PRODUCTS_UPLOAD_DIR),
    filename: (req, file, cb) => {
      const originalUtf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const ext = path.extname(originalUtf8);
      const base = path.basename(originalUtf8, ext).replace(/[<>:"/\\|?*]/g, '_').slice(0, 70);
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e4)}_${base}${ext}`);
    }
  }),
  limits: { fileSize: 25 * 1024 * 1024 }
});

const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function canViewCostMargin(user) {
  return Boolean(user && (user.role === 'admin' || user.permissions?.view_cost_margin));
}

function registerProductAdvancedRoutes(app) {
  const requireProductsRead = [authenticate, requirePermission('page_products')];
  const requireProductsWrite = [authenticate, requirePermission('can_write_sale')];
  const requireExport = [authenticateDownload('report'), requirePermission('can_export')];

  // Static & Barcode lookup endpoints FIRST (before /api/products/:id)
  const DEFAULT_PRODUCT_MASTER_OPTIONS = {
    item_types: [
      { value: 'product', label: 'สินค้า (ฮาร์ดแวร์/ครุภัณฑ์)', locked: true },
      { value: 'service', label: 'งานบริการ / ติดตั้ง / MA', locked: true },
      { value: 'bundle', label: 'ชุดสินค้า / BOQ โครงการ', locked: true }
    ],
    categories: [
      'คอมพิวเตอร์',
      'โน้ตบุ๊ก',
      'เครือข่าย (Networking)',
      'เครื่องพิมพ์ & สแกนเนอร์',
      'ระบบสำรองไฟ (UPS)',
      'กล้องวงจรปิด (CCTV)',
      'ซอฟต์แวร์ & คลาวด์',
      'อุปกรณ์ต่อพ่วง',
      'บริการ & ติดตั้ง'
    ],
    units: ['เครื่อง', 'ชุด', 'ชิ้น', 'อัน', 'กล่อง', 'แพ็ก', 'งาน', 'เดือน', 'ปี', 'License', 'User', 'เมตร', 'จุด'],
    brands: [
      'LENOVO',
      'HP',
      'DELL',
      'ASUS',
      'ACER',
      'APPLE',
      'MSI',
      'CISCO',
      'HPE',
      'ARUBA',
      'FORTINET',
      'RUIJIE',
      'UBIQUITI',
      'MIKROTIK',
      'TP-LINK',
      'SYNOLOGY',
      'APC',
      'EPSON',
      'BROTHER',
      'CANON',
      'HIKVISION',
      'MICROSOFT',
      'SAMSUNG',
      'LG',
      'LOGITECH'
    ],
    warranty_terms: [
      'On-Site NBD',
      'On-Site 24x7',
      'Carry-in',
      'Next Business Day (NBD)',
      'Return to Bench (RTB)',
      'Advance Replacement',
      'Limited Lifetime',
      'ไม่มีประกัน'
    ]
  };

  function loadProductMasterOptions() {
    let saved = null;
    try {
      const raw = getSetting('product_master_options', '');
      if (raw) saved = JSON.parse(raw);
    } catch {}

    const mergeStrings = (baseList, dbCol) => {
      const set = new Set((Array.isArray(baseList) ? baseList : []).map((s) => String(s || '').trim()).filter(Boolean));
      try {
        const rows = db.prepare(`SELECT DISTINCT ${dbCol} AS v FROM products WHERE ${dbCol} IS NOT NULL AND TRIM(${dbCol}) <> ''`).all();
        for (const r of rows) {
          const val = String(r.v || '').trim();
          if (val) set.add(val);
        }
      } catch {}
      return Array.from(set);
    };

    const rawTypes = Array.isArray(saved?.item_types) && saved.item_types.length > 0
      ? saved.item_types
      : DEFAULT_PRODUCT_MASTER_OPTIONS.item_types;
    const typeMap = new Map();
    for (const def of DEFAULT_PRODUCT_MASTER_OPTIONS.item_types) {
      typeMap.set(def.value, { ...def });
    }
    for (const item of rawTypes) {
      const value = String(item?.value || item || '').trim();
      const label = String(item?.label || value).trim();
      if (!value) continue;
      if (typeMap.has(value)) {
        typeMap.set(value, { value, label, locked: true });
      } else {
        typeMap.set(value, { value, label, locked: false });
      }
    }

    return {
      item_types: Array.from(typeMap.values()),
      categories: mergeStrings(Array.isArray(saved?.categories) ? saved.categories : DEFAULT_PRODUCT_MASTER_OPTIONS.categories, 'category'),
      units: mergeStrings(Array.isArray(saved?.units) ? saved.units : DEFAULT_PRODUCT_MASTER_OPTIONS.units, 'unit'),
      brands: mergeStrings(Array.isArray(saved?.brands) ? saved.brands : DEFAULT_PRODUCT_MASTER_OPTIONS.brands, 'brand'),
      warranty_terms: mergeStrings(
        Array.isArray(saved?.warranty_terms) ? saved.warranty_terms : DEFAULT_PRODUCT_MASTER_OPTIONS.warranty_terms,
        'warranty_terms'
      )
    };
  }

  app.get('/api/products/master-options', ...requireProductsRead, (req, res) => {
    res.json({ ok: true, options: loadProductMasterOptions() });
  });

  app.put('/api/products/master-options', ...requireProductsWrite, (req, res) => {
    const b = req.body || {};
    const current = loadProductMasterOptions();
    const cleanList = (arr, fallback) =>
      Array.isArray(arr)
        ? Array.from(new Set(arr.map((v) => String(v || '').trim()).filter(Boolean)))
        : fallback;

    let nextTypes = current.item_types;
    if (Array.isArray(b.item_types)) {
      const coreMap = new Map(DEFAULT_PRODUCT_MASTER_OPTIONS.item_types.map((d) => [d.value, { ...d }]));
      const outMap = new Map(coreMap);
      for (const t of b.item_types) {
        const value = String(t?.value || t || '').trim();
        const label = String(t?.label || value).trim();
        if (!value) continue;
        if (coreMap.has(value)) {
          outMap.set(value, { value, label: label || coreMap.get(value).label, locked: true });
        } else {
          outMap.set(value, { value, label, locked: false });
        }
      }
      nextTypes = Array.from(outMap.values());
    }

    const next = {
      item_types: nextTypes,
      categories: cleanList(b.categories, current.categories),
      units: cleanList(b.units, current.units),
      brands: cleanList(b.brands, current.brands),
      warranty_terms: cleanList(b.warranty_terms, current.warranty_terms)
    };
    setSetting('product_master_options', JSON.stringify(next));
    logActivity(req.user, 'UPDATE', 'settings', null, 'อัปเดตรายการตัวเลือกสินค้า (ประเภท/หมวดหมู่/หน่วยนับ/ยี่ห้อ)', req);
    res.json({ ok: true, options: next });
  });

  app.post('/api/products/ai-gen-spec', ...requireProductsWrite, async (req, res) => {
    try {
      const b = req.body || {};
      const brand = String(b.brand || '').trim();
      const model = String(b.model || '').trim();
      const sku = String(b.sku || '').trim();
      const part_number = String(b.part_number || '').trim();
      if (!sku && !part_number && !(brand && model) && !model) {
        return res.status(400).json({
          error: 'กรุณาระบุ ยี่ห้อ (Brand) และ รุ่น (Model) หรือ รหัสสินค้า (SKU) ก่อนกด AI Gen'
        });
      }
      const result = await generateProductSpecWithAi({
        brand,
        model,
        sku,
        part_number,
        item_type: String(b.item_type || 'product'),
        name: String(b.name || '').trim()
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message || 'ไม่สามารถสร้างสเปคด้วย Local AI ได้' });
    }
  });

  app.get('/api/products/by-barcode/:code', ...requireProductsRead, (req, res) => {
    const code = String(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'กรุณาระบุบาร์โค้ดหรือรหัสสินค้า' });
    const product = db
      .prepare(
        `SELECT * FROM products
         WHERE UPPER(barcode) = UPPER(?) OR UPPER(sku) = UPPER(?) OR UPPER(product_code) = UPPER(?)
         ORDER BY CASE WHEN UPPER(barcode) = UPPER(?) THEN 0 WHEN UPPER(sku) = UPPER(?) THEN 1 ELSE 2 END, is_active DESC, id DESC
         LIMIT 1`
      )
      .get(code, code, code, code, code);
    if (!product) {
      return res.status(404).json({ error: `ไม่พบสินค้าที่ตรงกับบาร์โค้ดหรือรหัส "${code}"` });
    }
    if (!canViewCostMargin(req.user)) {
      delete product.cost_price;
      delete product.last_cost_price;
    }
    res.json({ data: product });
  });

  app.get('/api/products/excel-template', ...requireExport, async (req, res) => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Template สินค้า PPIT', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = [
      { header: 'product_code', key: 'product_code', width: 15 },
      { header: 'sku', key: 'sku', width: 18 },
      { header: 'barcode', key: 'barcode', width: 18 },
      { header: 'item_type', key: 'item_type', width: 12 },
      { header: 'category', key: 'category', width: 18 },
      { header: 'brand', key: 'brand', width: 14 },
      { header: 'model', key: 'model', width: 20 },
      { header: 'part_number', key: 'part_number', width: 16 },
      { header: 'name', key: 'name', width: 34 },
      { header: 'description', key: 'description', width: 34 },
      { header: 'unit', key: 'unit', width: 10 },
      { header: 'cost_price', key: 'cost_price', width: 14 },
      { header: 'sale_price', key: 'sale_price', width: 14 },
      { header: 'gov_price', key: 'gov_price', width: 14 },
      { header: 'wholesale_price', key: 'wholesale_price', width: 14 },
      { header: 'gov_ref_price', key: 'gov_ref_price', width: 14 },
      { header: 'warranty_months', key: 'warranty_months', width: 14 },
      { header: 'vat_mode', key: 'vat_mode', width: 10 },
      { header: 'track_stock', key: 'track_stock', width: 12 },
      { header: 'stock_qty', key: 'stock_qty', width: 12 }
    ];
    ws.addRow({
      product_code: 'PRD-SAMPLE01',
      sku: 'HP-440G9-I5',
      barcode: '8859000000018',
      item_type: 'product',
      category: 'คอมพิวเตอร์',
      brand: 'HP',
      model: 'ProOne 440 G9',
      part_number: '9U001PA',
      name: 'เครื่องคอมพิวเตอร์ All-in-One สำนักงาน',
      description: 'Core i5 / RAM 16GB / SSD 512GB / 23.8 FHD',
      unit: 'เครื่อง',
      cost_price: 18500,
      sale_price: 23500,
      gov_price: 22900,
      wholesale_price: 21500,
      gov_ref_price: 24000,
      warranty_months: 36,
      vat_mode: 'vat7',
      track_stock: 1,
      stock_qty: 5
    });
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B21B6' } };
    const buf = await wb.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="ppit-products-template.xlsx"');
    res.send(Buffer.from(buf));
  });

  app.get('/api/products/export', ...requireExport, async (req, res) => {
    const rows = db.prepare(`SELECT * FROM products ORDER BY is_active DESC, id DESC`).all();
    const showCost = canViewCostMargin(req.user);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('ทะเบียนสินค้า PPIT', { views: [{ state: 'frozen', ySplit: 1 }] });
    const headers = [
      'รหัสสินค้า',
      'SKU',
      'บาร์โค้ด',
      'ประเภท',
      'หมวดหมู่',
      'ยี่ห้อ',
      'รุ่น',
      'Part No.',
      'ชื่อสินค้า / บริการ',
      'รายละเอียดสเปค',
      'หน่วย',
      ...(showCost ? ['ราคาทุนมาตรฐาน', 'ทุนล่าสุด'] : []),
      'ราคาขายมาตรฐาน',
      'ราคาราชการ (e-GP)',
      'ราคาขายส่ง',
      'ราคากลางอ้างอิง',
      'ประกัน (เดือน)',
      'คุมสต็อก',
      'คงเหลือ',
      'สถานะ'
    ];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(34, Math.max(12, h.length + 5)) }));
    for (const r of rows) {
      const obj = {
        รหัสสินค้า: r.product_code || '',
        SKU: r.sku || '',
        บาร์โค้ด: r.barcode || '',
        ประเภท: r.item_type,
        หมวดหมู่: r.category || '',
        ยี่ห้อ: r.brand || '',
        รุ่น: r.model || '',
        'Part No.': r.part_number || '',
        'ชื่อสินค้า / บริการ': r.name,
        รายละเอียดสเปค: r.description || '',
        หน่วย: r.unit || 'หน่วย',
        ราคาขายมาตรฐาน: round2(r.sale_price),
        'ราคาราชการ (e-GP)': round2(r.gov_price),
        ราคาขายส่ง: round2(r.wholesale_price),
        ราคากลางอ้างอิง: round2(r.gov_ref_price),
        'ประกัน (เดือน)': r.warranty_months ?? 12,
        คุมสต็อก: r.track_stock ? 'ใช่' : 'ไม่',
        คงเหลือ: round2(r.stock_qty),
        สถานะ: r.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'
      };
      if (showCost) {
        obj['ราคาทุนมาตรฐาน'] = round2(r.cost_price);
        obj['ทุนล่าสุด'] = round2(r.last_cost_price);
      }
      ws.addRow(obj);
    }
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B21B6' } };
    const buf = await wb.xlsx.writeBuffer();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ppit-products-${stamp}.xlsx"`);
    res.send(Buffer.from(buf));
  });

  app.post('/api/products/import-excel', ...requireProductsWrite, uploadExcel.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel (.xlsx)' });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(req.file.buffer);
      const ws = wb.worksheets[0];
      if (!ws) return res.status(400).json({ error: 'ไม่พบชีตข้อมูลในไฟล์ Excel' });

      const headerRow = ws.getRow(1);
      const colMap = {};
      headerRow.eachCell((cell, colNumber) => {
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

      let created = 0;
      let updated = 0;
      let skipped = 0;

      withImmediateTx(() => {
        for (let r = 2; r <= ws.rowCount; r += 1) {
          const row = ws.getRow(r);
          const name = String(getVal(row, 'name', 'ชื่อสินค้า / บริการ', 'ชื่อสินค้า') || '').trim();
          if (!name) {
            skipped += 1;
            continue;
          }
          const rawType = String(getVal(row, 'item_type', 'ประเภท') || 'product').trim().toLowerCase();
          const itemType = ['product', 'service', 'bundle'].includes(rawType) ? rawType : 'product';
          const rawCode = String(getVal(row, 'product_code', 'รหัสสินค้า') || '').trim().toUpperCase();
          const rawSku = String(getVal(row, 'sku') || '').trim().toUpperCase();
          const barcode = String(getVal(row, 'barcode', 'บาร์โค้ด') || '').trim();
          let existing = rawCode ? db.prepare(`SELECT id, product_code FROM products WHERE UPPER(product_code) = UPPER(?)`).get(rawCode) : null;
          if (!existing && rawSku) {
            existing = db.prepare(`SELECT id, product_code FROM products WHERE UPPER(sku) = UPPER(?)`).get(rawSku);
          }
          if (!existing && barcode) {
            existing = db.prepare(`SELECT id, product_code FROM products WHERE UPPER(barcode) = UPPER(?)`).get(barcode);
          }
          const productCode = existing?.product_code || rawCode || generateNextProductCode(itemType);
          const costPrice = round2(Math.max(0, Number(getVal(row, 'cost_price', 'ราคาทุนมาตรฐาน')) || 0));
          const salePrice = round2(Math.max(0, Number(getVal(row, 'sale_price', 'ราคาขายมาตรฐาน')) || 0));
          const govPrice = round2(Math.max(0, Number(getVal(row, 'gov_price', 'ราคาราชการ (e-gp)')) || 0));
          const wholesalePrice = round2(Math.max(0, Number(getVal(row, 'wholesale_price', 'ราคาขายส่ง')) || 0));
          const govRefPrice = round2(Math.max(0, Number(getVal(row, 'gov_ref_price', 'ราคากลางอ้างอิง')) || 0));
          const warrantyMonths = Math.max(0, parseInt(getVal(row, 'warranty_months', 'ประกัน (เดือน)') || 12, 10) || 12);
          const vatMode = String(getVal(row, 'vat_mode') || 'vat7').trim() === 'exempt' ? 'exempt' : 'vat7';
          const trackStock = ['1', 'true', 'ใช่', 'yes'].includes(String(getVal(row, 'track_stock', 'คุมสต็อก')).trim().toLowerCase()) ? 1 : 0;
          const qtyCell = getVal(row, 'stock_qty', 'คงเหลือ');
          const previous = existing ? db.prepare('SELECT stock_qty FROM products WHERE id=?').get(existing.id).stock_qty : 0;
          const stockQty = String(qtyCell ?? '').trim() === '' ? previous : round2(Math.max(0, Number(qtyCell) || 0));

          if (existing) {
            if (stockQty !== previous) adjustWarehouse(db, existing.id, null, round2(stockQty - previous));
            db.prepare(
              `UPDATE products
               SET sku = COALESCE(NULLIF(?, ''), sku), item_type = ?, barcode = COALESCE(NULLIF(?, ''), barcode), category = ?, brand = ?, model = ?, part_number = ?,
                   name = ?, description = ?, unit = ?, cost_price = ?, sale_price = ?,
                   gov_price = ?, wholesale_price = ?, gov_ref_price = ?, warranty_months = ?,
                   vat_mode = ?, track_stock = ?, stock_qty = ?, updated_at = datetime('now', 'localtime')
               WHERE id = ?`
            ).run(
              rawSku,
              itemType,
              barcode,
              String(getVal(row, 'category', 'หมวดหมู่') || '').trim(),
              String(getVal(row, 'brand', 'ยี่ห้อ') || '').trim(),
              String(getVal(row, 'model', 'รุ่น') || '').trim(),
              String(getVal(row, 'part_number', 'part no.') || '').trim(),
              name,
              String(getVal(row, 'description', 'รายละเอียดสเปค', 'รายละเอียด') || '').trim(),
              String(getVal(row, 'unit', 'หน่วย') || 'หน่วย').trim() || 'หน่วย',
              costPrice,
              salePrice,
              govPrice,
              wholesalePrice,
              govRefPrice,
              warrantyMonths,
              vatMode,
              trackStock,
              stockQty,
              existing.id
            );
            updated += 1;
          } else {
            const inserted = db.prepare(
              `INSERT INTO products (
                product_code, sku, barcode, item_type, category, brand, model, part_number,
                name, description, unit, cost_price, sale_price,
                gov_price, wholesale_price, gov_ref_price, warranty_months,
                vat_mode, track_stock, stock_qty, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              productCode,
              rawSku,
              barcode,
              itemType,
              String(getVal(row, 'category', 'หมวดหมู่') || '').trim(),
              String(getVal(row, 'brand', 'ยี่ห้อ') || '').trim(),
              String(getVal(row, 'model', 'รุ่น') || '').trim(),
              String(getVal(row, 'part_number', 'part no.') || '').trim(),
              name,
              String(getVal(row, 'description', 'รายละเอียดสเปค', 'รายละเอียด') || '').trim(),
              String(getVal(row, 'unit', 'หน่วย') || 'หน่วย').trim() || 'หน่วย',
              costPrice,
              salePrice,
              govPrice,
              wholesalePrice,
              govRefPrice,
              warrantyMonths,
              vatMode,
              trackStock,
              stockQty,
              req.user.id
            );
            if (stockQty) seedWarehouse(db, Number(inserted.lastInsertRowid));
            created += 1;
          }
        }
      });

      logActivity(req.user, 'IMPORT', 'products', null, `นำเข้าสินค้า Excel: เพิ่ม ${created}, อัปเดต ${updated}`, req);
      res.json({ ok: true, created, updated, skipped });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Full Product Detail (Vendors + Bundle Items + Stock Movements + Price History)
  app.get('/api/products/:id/detail', ...requireProductsRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!product) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });

    const showCost = canViewCostMargin(req.user);
    if (!showCost) {
      delete product.cost_price;
      delete product.last_cost_price;
    }

    const vendors = db
      .prepare(
        `SELECT pv.*,
                COALESCE(sp.partner_code, p.partner_code) AS partner_code,
                COALESCE(sp.name, p.name) AS vendor_name,
                COALESCE(sp.phone, p.phone) AS vendor_phone
         FROM product_vendors pv
         LEFT JOIN sale_partners sp ON pv.partner_id = sp.id
         LEFT JOIN partners p ON pv.partner_id = p.id
         WHERE pv.product_id = ?
         ORDER BY pv.is_preferred DESC, pv.cost_price ASC, pv.id ASC`
      )
      .all(id)
      .map((v) => {
        if (!showCost) delete v.cost_price;
        return v;
      });

    const bundleItems = db
      .prepare(
        `SELECT bi.*, c.product_code AS child_product_code, c.sku AS child_sku, c.name AS child_name, c.description AS child_description, c.unit AS child_unit,
                c.cost_price AS child_cost, c.sale_price AS child_sale, c.gov_price AS child_gov,
                c.wholesale_price AS child_wholesale, c.vat_mode AS child_vat_mode
         FROM product_bundle_items bi
         JOIN products c ON bi.child_product_id = c.id
         WHERE bi.bundle_product_id = ?
         ORDER BY bi.id ASC`
      )
      .all(id)
      .map((b) => {
        if (!showCost) delete b.child_cost;
        return b;
      });

    const stockMovements = db
      .prepare(
        `SELECT sm.*, u.full_name AS created_by_name, c.contract_no
         FROM product_stock_movements sm
         LEFT JOIN users u ON sm.created_by = u.id
         LEFT JOIN contracts c ON sm.contract_id = c.id
         WHERE sm.product_id = ?
         ORDER BY sm.id DESC LIMIT 40`
      )
      .all(id)
      .map((sm) => {
        if (!showCost) delete sm.unit_cost;
        return sm;
      });

    const priceHistory = showCost
      ? db
          .prepare(
            `SELECT ph.*, u.full_name AS changed_by_name
             FROM product_price_history ph
             LEFT JOIN users u ON ph.changed_by = u.id
             WHERE ph.product_id = ?
             ORDER BY ph.id DESC LIMIT 30`
          )
          .all(id)
      : [];

    res.json({
      data: {
        ...product,
        vendors,
        bundle_items: bundleItems,
        stock_movements: stockMovements,
        price_history: priceHistory
      }
    });
  });

  // PDF Spec / Datasheet Upload & Delete
  app.post('/api/products/:id/spec-file', ...requireProductsWrite, uploadSpec.single('file'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const prod = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!prod) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });
    if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ PDF สเปก/โบรชัวร์' });

    const filePath = `uploads/products/${req.file.filename}`;
    const fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    db.prepare(`UPDATE products SET spec_file_path = ?, spec_file_name = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
      filePath,
      fileName,
      id
    );
    logActivity(req.user, 'UPLOAD_SPEC', 'products', id, `อัปโหลดสเปก ${prod.sku}: ${fileName}`, req);
    res.json({ ok: true, spec_file_path: filePath, spec_file_name: fileName });
  });

  app.delete('/api/products/:id/spec-file', ...requireProductsWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const prod = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!prod) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });
    db.prepare(`UPDATE products SET spec_file_path = '', spec_file_name = '', updated_at = datetime('now', 'localtime') WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  // Replace Product Vendors
  app.put('/api/products/:id/vendors', ...requireProductsWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const prod = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!prod) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });
    const list = Array.isArray(req.body?.vendors) ? req.body.vendors : [];

    withImmediateTx(() => {
      db.prepare(`DELETE FROM product_vendors WHERE product_id = ?`).run(id);
      const ins = db.prepare(
        `INSERT INTO product_vendors (product_id, partner_id, vendor_sku, cost_price, lead_time_days, is_preferred, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const v of list) {
        const pid = parseInt(v.partner_id, 10);
        if (!pid) continue;
        ins.run(
          id,
          pid,
          String(v.vendor_sku || '').trim(),
          round2(Math.max(0, Number(v.cost_price) || 0)),
          Math.max(0, parseInt(v.lead_time_days ?? 3, 10) || 0),
          v.is_preferred ? 1 : 0,
          String(v.notes || '').trim()
        );
      }
    });

    logActivity(req.user, 'UPDATE_VENDORS', 'products', id, `อัปเดตซัพพลายเออร์ ${prod.sku}`, req);
    res.json({ ok: true });
  });

  // Replace Bundle BOQ Items
  app.put('/api/products/:id/bundle-items', ...requireProductsWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const prod = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!prod) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });
    const list = Array.isArray(req.body?.items) ? req.body.items : [];

    withImmediateTx(() => {
      db.prepare(`DELETE FROM product_bundle_items WHERE bundle_product_id = ?`).run(id);
      const ins = db.prepare(
        `INSERT INTO product_bundle_items (bundle_product_id, child_product_id, qty, notes) VALUES (?, ?, ?, ?)`
      );
      let sumCost = 0;
      let sumSale = 0;
      for (const it of list) {
        const cid = parseInt(it.child_product_id, 10);
        const qty = Math.max(0.01, Number(it.qty) || 1);
        if (!cid || cid === id) continue;
        ins.run(id, cid, qty, String(it.notes || '').trim());
        const child = db.prepare(`SELECT cost_price, sale_price FROM products WHERE id = ?`).get(cid);
        if (child) {
          sumCost = round2(sumCost + child.cost_price * qty);
          sumSale = round2(sumSale + child.sale_price * qty);
        }
      }
      if (req.body?.recalculate_bundle_price && list.length > 0) {
        db.prepare(`UPDATE products SET cost_price = ?, sale_price = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
          sumCost,
          sumSale,
          id
        );
      }
    });

    logActivity(req.user, 'UPDATE_BUNDLE', 'products', id, `อัปเดตรายการย่อยชุด BOQ ${prod.sku}`, req);
    res.json({ ok: true });
  });

  // Stock Movement (IN / OUT / ADJUST)
  app.post('/api/products/:id/stock-movements', ...requireProductsWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const prod = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    if (!prod) return res.status(404).json({ error: 'ไม่พบข้อมูลสินค้า / บริการ' });

    const b = req.body || {};
    const mType = ['IN', 'OUT', 'ADJUST'].includes(String(b.movement_type || '').toUpperCase())
      ? String(b.movement_type).toUpperCase()
      : 'IN';
    const qtyInput = Number(b.qty) || 0;
    if (mType !== 'ADJUST' && qtyInput <= 0) {
      return res.status(400).json({ error: 'กรุณาระบุจำนวนสินค้ามากกว่า 0' });
    }
    if (['DO','TX','RC'].includes(String(b.ref_doc_type || '').trim().toUpperCase())) {
      return res.status(409).json({ error: 'กรุณาปรับรายการผ่านเอกสารต้นทาง' });
    }
    const result = withImmediateTx(() => {
      const fresh = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(id);
      const curQty = round2(fresh.stock_qty || 0);
      let delta = qtyInput;
      let nextQty = curQty;
      if (mType === 'IN') {
        delta = round2(qtyInput);
        nextQty = round2(curQty + delta);
      } else if (mType === 'OUT') {
        delta = -round2(qtyInput);
        nextQty = round2(Math.max(0, curQty - qtyInput));
      } else {
        nextQty = round2(Math.max(0, qtyInput));
        delta = round2(nextQty - curQty);
      }

      const wh = adjustWarehouse(db, id, b.warehouse_id, delta);
      db.prepare(`UPDATE products SET track_stock = 1, stock_qty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
        nextQty,
        id
      );
      db.prepare(
        `INSERT INTO product_stock_movements (
          product_id, movement_type, qty_change, balance_after, unit_cost,
          ref_doc_type, ref_doc_no, contract_id, notes, created_by, warehouse_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        mType,
        delta,
        nextQty,
        round2(Number(b.unit_cost) || prod.cost_price || 0),
        String(b.ref_doc_type || '').trim(),
        String(b.ref_doc_no || '').trim(),
        b.contract_id ? parseInt(b.contract_id, 10) || null : null,
        String(b.notes || '').trim(),
        req.user.id, wh
      );
      return { balance_after: nextQty, qty_change: delta };
    });

    logActivity(req.user, 'STOCK', 'products', id, `สต็อก ${prod.sku} (${mType} ${result.qty_change}) -> คงเหลือ ${result.balance_after}`, req);
    res.status(201).json({ ok: true, ...result });
  });
}

module.exports = { registerProductAdvancedRoutes };
