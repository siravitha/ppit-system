const { conflict } = require('./receivables');
const round = n => Math.round(n * 100) / 100;

// All writes run inside the calling document's immediate transaction.
function warehouse(db, id) {
  const row = id != null && id !== ''
    ? db.prepare('SELECT id FROM warehouses WHERE id=? AND is_active=1').get(id)
    : db.prepare('SELECT id FROM warehouses WHERE is_active=1 ORDER BY is_default DESC,id LIMIT 1').get();
  if (!row) conflict('ไม่พบคลังสินค้าที่เปิดใช้งาน');
  return row.id;
}

function seedWarehouse(db, productId) {
  const { stock_qty } = db.prepare('SELECT stock_qty FROM products WHERE id=?').get(productId);
  const { n, total } = db.prepare('SELECT COUNT(*) n,SUM(qty_on_hand) total FROM warehouse_stocks WHERE product_id=?').get(productId);
  if (!n && stock_qty) {
    db.prepare('INSERT INTO warehouse_stocks(warehouse_id,product_id,qty_on_hand) VALUES (?,?,?)')
      .run(warehouse(db), productId, stock_qty);
  } else if (n && round(total) !== round(stock_qty)) {
    conflict('ยอดรวมสินค้าไม่ตรงกับยอดรายคลัง กรุณากระทบยอดก่อนทำรายการ');
  }
}

function adjustWarehouse(db, productId, warehouseId, delta) {
  const wh = warehouse(db, warehouseId);
  seedWarehouse(db, productId);
  const current = db.prepare('SELECT qty_on_hand FROM warehouse_stocks WHERE warehouse_id=? AND product_id=?').get(wh, productId);
  const next = round((current?.qty_on_hand || 0) + delta);
  if (!Number.isFinite(next) || next < 0) conflict('สินค้าในคลังไม่เพียงพอ');
  db.prepare(`INSERT INTO warehouse_stocks(warehouse_id,product_id,qty_on_hand) VALUES (?,?,?)
    ON CONFLICT(warehouse_id,product_id) DO UPDATE SET qty_on_hand=excluded.qty_on_hand,updated_at=datetime('now','localtime')`)
    .run(wh, productId, next);
  return wh;
}

function stockLines(db, productId, qty, unitCost, delivery = false, visited = new Set()) {
  if (!productId) return [];
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(productId);
  if (!p) conflict('ไม่พบสินค้า');
  if (p.item_type === 'service' || !p.track_stock) return [];
  if (p.track_serial && (!delivery || visited.size)) conflict('กรุณาส่งมอบสินค้าที่มี Serial แยกรายชิ้นผ่านใบส่งสินค้า');
  if (p.item_type !== 'bundle') return [{ productId, qty: round(qty), cost: unitCost || p.cost_price || 0 }];
  if (visited.has(productId)) conflict('รายการสินค้าชุดอ้างอิงวนซ้ำ');
  const parts = db.prepare('SELECT * FROM product_bundle_items WHERE bundle_product_id=?').all(productId);
  if (!parts.length || parts.some(part => !(part.qty > 0))) conflict('กรุณาตรวจส่วนประกอบสินค้าชุด');
  return parts.flatMap(part => stockLines(db, part.child_product_id, part.qty * qty, 0, delivery, new Set(visited).add(productId)));
}

// Compare desired issues with signed movement history. A void uses no current items or bundle definition.
function reconcileStock(db, type, number, contract, wh, lines, user) {
  const byProduct = new Map();
  function add(productId, warehouseId, delta, cost) {
    const key = productId + '/' + warehouseId;
    const row = byProduct.get(key) || { productId, warehouseId, delta: 0, cost };
    row.delta = round(row.delta + delta);
    byProduct.set(key, row);
  }
  const history = db.prepare(`SELECT product_id,warehouse_id,qty_change,unit_cost FROM product_stock_movements
    WHERE ref_doc_type=? AND ref_doc_no=? ORDER BY id`).all(type, number);
  for (const m of history) add(m.product_id, m.warehouse_id || warehouse(db), -m.qty_change, m.unit_cost);
  for (const line of lines) add(line.productId, wh, -line.qty, line.cost);
  for (const { productId, warehouseId, delta, cost } of byProduct.values()) {
    if (!delta) continue;
    adjustWarehouse(db, productId, warehouseId, delta);
    db.prepare("UPDATE products SET stock_qty=ROUND(stock_qty+?,2),updated_at=datetime('now','localtime') WHERE id=?").run(delta, productId);
    db.prepare(`INSERT INTO product_stock_movements(product_id,movement_type,qty_change,balance_after,
      unit_cost,ref_doc_type,ref_doc_no,contract_id,warehouse_id,created_by,notes)
      SELECT id,?,?,stock_qty,?,?,?,?,?,?,? FROM products WHERE id=?`)
      .run(delta < 0 ? 'OUT' : 'IN', delta, cost, type, number, contract, warehouseId, user?.id || null,
        (delta < 0 ? 'ตัดสินค้า ' : 'คืนสินค้า ') + number, productId);
  }
}

// Quote, order and invoice may all identify the same delivery.
function saleChain(db, id) {
  return db.prepare(`WITH RECURSIVE chain(id) AS (
    SELECT ? UNION SELECT d.id FROM sale_documents d JOIN chain c ON d.source_doc_id=c.id
      WHERE d.status!='ยกเลิก' AND d.doc_type IN ('SO','IV','TX','RC')
    UNION SELECT d.source_doc_id FROM sale_documents d JOIN chain c ON d.id=c.id WHERE d.source_doc_id IS NOT NULL
  ) SELECT id FROM chain`).all(id).map(r => r.id);
}

function validateDelivery(db, id, items) {
  if (!id) return;
  const doc = db.prepare('SELECT * FROM sale_documents WHERE id=?').get(id);
  if (!doc || ['ร่าง','ยกเลิก','ส่งกลับแก้ไข'].includes(doc.status)) conflict('กรุณาตรวจเอกสารต้นทางก่อนส่งมอบ');
  const family = saleChain(db, id);
  const marks = family.map(() => '?').join(',');
  const issued = db.prepare(`SELECT 1 FROM product_stock_movements m JOIN sale_documents d
    ON d.doc_type=m.ref_doc_type AND d.doc_number=m.ref_doc_no
    WHERE d.id IN (${marks}) AND d.status!='ยกเลิก' GROUP BY m.product_id HAVING ROUND(SUM(m.qty_change),2)<0`).get(...family);
  if (issued) conflict('เอกสารขายในชุดนี้ตัดสต็อกแล้ว');
  const remaining = new Map(db.prepare('SELECT product_id, SUM(qty) qty FROM sale_document_items WHERE doc_id=? GROUP BY product_id')
    .all(id).map(row => [row.product_id, row.qty]));
  const previous = db.prepare(`SELECT i.product_id,i.qty_delivered FROM delivery_order_items i JOIN delivery_orders d ON d.id=i.do_id
    WHERE d.status!='ยกเลิก' AND d.sale_doc_id IN (${marks})`).all(...family);
  for (const item of [...previous, ...items]) {
    const key = Number(item.product_id) || null;
    const left = round((remaining.get(key) || 0) - item.qty_delivered);
    if (left < 0) conflict('จำนวนส่งมอบสะสมเกินเอกสารต้นทาง');
    remaining.set(key, left);
  }
}

function syncSaleStock(db, id, user, voiding = false) {
  const doc = db.prepare('SELECT * FROM sale_documents WHERE id=?').get(id);
  if (doc.doc_type !== 'TX' && !(doc.doc_type === 'RC' && (doc.is_cash_sale || !doc.source_doc_id))) return;
  const lines = [];
  let wh = doc.warehouse_id;
  if (!voiding && !['ร่าง','ยกเลิก','รออนุมัติ','ส่งกลับแก้ไข'].includes(doc.status) && !doc.source_schedule_id) {
    const family = saleChain(db, id);
    const hasDelivery = db.prepare(`SELECT 1 FROM delivery_orders WHERE status!='ยกเลิก' AND sale_doc_id IN (${family.map(() => '?').join(',')})`).get(...family);
    if (!hasDelivery) {
      for (const item of db.prepare('SELECT * FROM sale_document_items WHERE doc_id=?').all(id)) {
        lines.push(...stockLines(db, item.product_id, item.qty, item.cost_unit));
      }
      if (lines.length) {
        wh = warehouse(db, wh);
        db.prepare('UPDATE sale_documents SET warehouse_id=? WHERE id=?').run(wh, id);
      }
    }
  }
  reconcileStock(db, doc.doc_type, doc.doc_number, doc.contract_id, wh, lines, user);
}

module.exports = { warehouse, seedWarehouse, adjustWarehouse, stockLines, reconcileStock, validateDelivery, syncSaleStock };
