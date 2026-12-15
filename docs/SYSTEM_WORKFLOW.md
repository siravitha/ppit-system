# โครงสร้างการทำงานระบบ PPIT Doc (ระบบขายและคลังสินค้า)

## 1. โครงสร้างระบบ

### 1.1 เทคโนโลยีพื้นฐาน
- **ฐานข้อมูล**: SQLite (better-sqlite3)
- **ภาษา**: JavaScript (Node.js)
- **Backend**: Express.js
- **Frontend**: React

### 1.2 ไฟล์หลักที่เกี่ยวข้อง
| ไฟล์ | หน้าที่ |
|------|---------|
| `server/features/sale/routes/saleRoutes.js` | API เอกสารขาย (QT, SO, BL, IV, TX, RC, CN, DN) |
| `server/features/sale/routes/inventoryRoutes.js` | คลังสินค้า, GR, DO, Stock Movement, Serial Number |
| `server/features/sale/routes/productAdvancedRoutes.js` | จัดการสินค้า, Bundle Items, Vendors |
| `server/accountingEngine.js` | ระบบบัญชี, Auto-post, Void journals |
| `server/db.js` | ฐานข้อมูล, Transactions, Functions |

---

## 3. การทำ Database Transaction (TRANS)

### 3.1 หลักการสำคัญ
- **ทุกการเขียนข้อมูล (INSERT/UPDATE/DELETE) ต้องห่อไว้ด้วย `withImmediateTx(() => {...})`**
- ห้ามเขียนข้อมูลที่ไม่อยู่ใน transaction ยกเว้นการอ่าน (SELECT)
- ถ้ามีหลายการกระทำที่ต้องทำพร้อมกัน ต้องทำใน transaction เดียว

### 3.2 ตัวอย่างรูปแบบ

```javascript
// ✅ ถูกต้อง
withImmediateTx(() => {
  db.prepare(`INSERT INTO sale_documents ...`).run(...);
  db.prepare(`INSERT INTO sale_document_items ...`).run(...);
  autoPostSaleDocument(newId, user);
});

// ❌ ผิด (ขาด transaction)
db.prepare(`INSERT INTO sale_documents ...`).run(...);
db.prepare(`INSERT INTO sale_document_items ...`).run(...);
```

---

## 4. การคำนวณเงิน (FISCAL CALCULATIONS)

### 4.1 ฟังก์ชันหลัก: `computeSaleTotals()`
**ตำแหน่ง**: `server/features/sale/routes/saleRoutes.js:167-247`

### 4.2 ส่วนประกอบที่คำนวณ
1. **VAT (ภาษีมูลค่าเพิ่ม)**
   - Exclusive (7%): เพิ่มจากยอดสุทธิ
   - Inclusive: หัก 7/107 จากยอดรวม
   - Exempt: ไม่คิด VAT

2. **WHT (ภาษีเงินได้)**
   - อัตรา 0-35% (clamp)
   - คำนวณจาก `price_before_vat`

3. **Retention (เงินประกันผลงาน)**
   - เปอร์เซ็นต์ 0-50% หรือจำนวนคงที่
   - คำนวณจาก `grand_total`

4. **Penalty (ค่าปรับ)**:
   - จำนวนคงที่

### 4.3 สูตรคำนวณ
```
subtotal = Σ(line_total)
discount_amount (amount/percent)
after_discount = subtotal - discount_amount
taxable = Σ(line_total where is_vat_exempt = 0)
taxable_after_discount = after_discount * (taxable / subtotal)

VAT = taxable_after_discount * vat_rate / 100 (exclusive)
    = taxable_after_discount * vat_rate / (100 + vat_rate) (inclusive)

price_before_vat = after_discount - VAT (exclusive)
                 = after_discount (inclusive)

grand_total = price_before_vat + VAT
wht_amount = price_before_vat * wht_rate / 100
retention_amount = grand_total * retention_rate / 100
net_receivable = grand_total - wht_amount - retention_amount - penalty_amount
```

### 4.4 ตัวอย่างการใช้งาน
```javascript
// ✅ ถูกต้อง
const { items, vat_amount, wht_amount, retention_amount, grand_total, net_receivable } = 
  computeSaleTotals(header, items);

// ❌ ผิด (คำนวณเองแทนที่จะใช้ฟังก์ชัน)
// ต้องใช้ computeSaleTotals() เท่านั้น
```

---

## 5. การตัดสต็อกและ Serial Number (STOCK & SERIAL)

### 5.1 ไฟล์หลัก: `inventoryRoutes.js`

### 5.2 จังหวะการตัดสต็อก
| สถานการณ์ | ไฟล์ | บรรทัด |
|------------|------|--------|
| **รับสินค้าเข้าคลัง (GR)** | `inventoryRoutes.js` | 474-534 |
| **ออกใบส่งสินค้า (DO)** | `inventoryRoutes.js` | 1241-1310 |
| **ยกเลิก GR** | `inventoryRoutes.js` | 582-648 |
| **ยกเลิก DO** | `inventoryRoutes.js` | 1357-1398 |

### 5.6 การตรวจสอบสต็อกก่อนตัด (Validate Stock)
**ตำแหน่ง**: `saleRoutes.js:1314-1382` (TX/RC โดยไม่มี DO), `inventoryRoutes.js:1241-1310` (DO)

**ขั้นตอนการตรวจสอบ:**
1. **ดึงข้อมูลสินค้าพร้อม stock_qty**: ต้องใช้ `SELECT id, stock_qty, item_type, track_stock FROM products WHERE id = ?`
2. **ตรวจสอบสินค้าเดี่ยว**:
   - ถ้า `track_stock = 1` และ `item_type !== 'service'`
   - คำนวณ `curQty = round2(p.stock_qty || 0)`
   - ถ้า `curQty < it.qty` → โยน Error (statusCode = 409)
3. **ตรวจสอบสินค้าชุด (Bundle)**:
   - ดึงรายการสินค้าลูกจาก `product_bundle_items`
   - ตรวจสอบทุกสินค้าลูกก่อนตัด: `if (bi.stock_qty < childQtyNeeded)`
   - ถ้าไม่เพียงพอ → โยน Error พร้อมชื่อสินค้าลูก (statusCode = 409)
4. **หลังจากตรวจสอบแล้วจึงตัดสต็อก**

**ข้อควรจำ**:
- ✅ ต้องตรวจสอบก่อนทุกครั้ง (ไม่ใช่แค่ดึงมาคำนวณแล้วตัดทันที)
- ✅ Error ต้องมี `statusCode = 409` เพื่อให้ Frontend แสดงข้อความถูกต้อง
- ✅ ต้องเลือก `id` ใน SELECT เพื่อใช้ใน UPDATE ทีหลัง

### 5.3 การอัปเดตสต็อก
```javascript
// ตัวอย่างการลดสต็อกตอน DO (บรรทัด 1246)
const p = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(productId);
const curQty = round2(p.stock_qty || 0);
const nextQty = round2(Math.max(0, curQty - it.qty_delivered));

db.prepare(`UPDATE products SET stock_qty = ? WHERE id = ?`).run(nextQty, productId);
```

### 5.7 การตัด/คืนสต็อกสินค้าย่อยใน Bundle อัตโนมัติ

**หลักการ**:
1. **ตอนตัดสต็อก (DO / TX/RC)**:
   - ถ้าเป็น Bundle: ดึงรายการสินค้าลูกจาก `product_bundle_items`
   - คำนวณจำนวนที่ต้องใช้: `childQtyNeeded = round2(qty_per_bundle * qty_delivered)`
   - ตรวจสอบสต็อกทุกลูก → ตัดสต็อกทุกลูกใน transaction เดียว
2. **ตอนคืนสต็อก (Void DO / Void TX/RC)**:
   - ดึงรายการสินค้าลูกเหมือนตอนตัด
   - คำนวณจำนวนที่ต้องคืน: `childQtyToReturn = round2(qty_per_bundle * qty_voided)`
   - อัปเดต `stock_qty = stock_qty + childQtyToReturn`
   - บันทึก `product_stock_movements` พร้อม ref_doc_type = 'DO_VOID' หรือ 'TX_VOID'

**ตัวอย่างโค้ด (ตัดสต็อกBundle)**:
```javascript
if (itemType === 'bundle' && p.track_stock === 1) {
  const bundleItems = db.prepare(
    `SELECT bi.qty AS qty_per_bundle, c.stock_qty, c.id AS child_product_id
     FROM product_bundle_items bi
     JOIN products c ON bi.child_product_id = c.id
     WHERE bi.bundle_product_id = ?`
  ).all(productId);
  
  // 1. ตรวจสอบทุกลูกก่อนตัด
  for (const bi of bundleItems) {
    const childQtyNeeded = round2(qty * bi.qty_per_bundle);
    if (bi.stock_qty < childQtyNeeded) throw new Error(...);
  }
  
  // 2. ตัดสต็อกทุกลูก
  for (const bi of bundleItems) {
    const nextQty = round2(bi.stock_qty - round2(qty * bi.qty_per_bundle));
    db.prepare(`UPDATE products SET stock_qty = ? WHERE id = ?`).run(nextQty, bi.child_product_id);
    // INSERT product_stock_movements...
  }
}
```

### 5.8 การตัด/คืนสต็อกอัตโนมัติเมื่อออก TX/RC โดยไม่มี DO
**ตำแหน่ง**: `saleRoutes.js:1314-1382`

**หลักการ**:
1. **เงื่อนไข**: ถ้า `docType` เป็น `'TX'` หรือ `'RC'` และ `!sourceDocId` (ไม่ได้แปลงมาจาก DO)
2. **ตัดสต็อกอัตโนมัติ** ทุก item ที่มี `product_id`
3. **ไม่ต้องทำ GR**: ระบบจะตัดสต็อกโดยตรงจาก stock_qty

**ลำดับการดำเนินการ**:
```
1. สร้างเอกสาร TX/RC (ไม่มี source_doc_id)
   ↓
2. ตรวจสอบสต็อก (Validate Stock) → ดูหัวข้อ 5.6
   ↓
3. ตัดสต็อกสินค้า (หรือ Bundle Items)
   ↓
4. บันทึก product_stock_movements (movement_type = 'OUT')
   ↓
5. บันทึกบัญชี (autoPostSaleDocument)
```

### 5.9 การบล็อก Void เอกสารต้นทางที่มีเอกสารลูกผูกอยู่
**ตำแหน่ง**: `saleRoutes.js:1532-1542`

**หลักการ**:
- เอกสารต้นทาง (QT, SO, BL, IV, TX) ที่มีเอกสารลูก (DO, RC ฯลฯ) ผูกอยู่ **ห้ามยกเลิกโดยตรง**
- ต้องยกเลิกเอกสารลูกทั้งหมดก่อน จึงจะVoid เอกสารต้นทางได้

**การตรวจสอบ**:
```javascript
if (['QT', 'SO', 'BL', 'IV', 'TX'].includes(ex.doc_type)) {
  const childDocs = db.prepare(
    `SELECT doc_number FROM sale_documents 
     WHERE source_doc_id = ? AND status != 'ยกเลิก'`
  ).all(id);
  if (childDocs && childDocs.length > 0) {
    const err = new Error(`ไม่สามารถยกเลิกเอกสารต้นทางได้ เพราะมีเอกสารปลายทางที่ผูกอยู่: ${childDocNumbers}`);
    err.statusCode = 409;
    throw err;
  }
}
```

**สิ่งที่ต้องทำก่อน Void**:
1. ตรวจสอบว่ามีเอกสารลูกหรือไม่
2. ถ้ามี → แจ้งเตือนพร้อมรายชื่อเอกสารลูก
3. ถ้าไม่มี → ดำเนินการ Void ต่อ
```javascript
db.prepare(`
  INSERT INTO product_stock_movements (
    product_id, movement_type, qty_change, balance_after, unit_cost,
    ref_doc_type, ref_doc_no, contract_id, notes, created_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run(
  productId,
  'IN'/'OUT'/'ADJUST',
  qty_change,
  balance_after,
  unit_cost,
  ref_doc_type, // GR, DO, GR_VOID, ISSUE
  ref_doc_no,
  contract_id,
  notes,
  user_id
);
```

### 5.5 การจัดการ Serial Number
**ตาราง**: `product_serials`

| สถานะ | คำอธิบาย |
|--------|----------|
| `in_stock` | สินค้าในคลังพร้อมขาย |
| `issued` | จ่ายให้โครงการแล้ว |
| `void` | ยกเลิกแล้ว |

**การใช้งาน Serial Number:**
1. **ตอน GR**: เพิ่ม Serial Number พร้อม warranty_expiry
2. **ตอน DO**: เปลี่ยน status เป็น 'issued' + บันทึก do_id, do_number
3. **ตอนยกเลิก DO**: รีเซ็ต status เป็น 'in_stock' หรือ 'void'

---

## 6. การแก้ไขและยกเลิกเอกสาร (UPDATE & VOID)

### 6.1 เงื่อนไขการแก้ไข
| เงื่อนไข | อนุญาตให้แก้ไข | ห้ามแก้ไข |
|---------|----------------|-----------|
| `paid_amount = 0` | ✅ ทุกรายการ | - |
| `paid_amount > 0` | ✅ `terms_text`, `notes`, `internal_notes` | ❌ รายการสินค้า, ตัวเลขเงิน |

### 6.2 การยกเลิกเอกสาร (VOID)

**ขั้นตอนที่ต้องทำ:**
```javascript
withImmediateTx(() => {
  // 1. อัปเดตเอกสารให้เป็น 'ยกเลิก'
  db.prepare(`
    UPDATE sale_documents
    SET status = 'ยกเลิก', reason_text = ?, voided_at = datetime('now', 'localtime'),
        voided_by = ? WHERE id = ?
  `).run(reason, user_id, doc_id);

  // 2. ยกเลิกใบกำกับภาษีทั้งหมด
  voidSourceJournals('sale_document', doc_id);

  // 3. คืนสต็อก (ถ้ามี DO)
  // (ดูรายละเอียดใน inventoryRoutes.js:1357-1398)
});
```

**ห้ามทำ:**
- ❌ ลบข้อมูลจากฐานข้อมูลด้วย `DELETE`
- ❌ แก้ไขเลขที่เอกสาร
- ❌ แก้ไขข้อมูลที่มีการรับชำระแล้ว (เว้นแต่หมายเหตุ)

---

## 7. การใช้เครื่องมือ (TOOL USAGE)

### 7.1 เครื่องมือที่อนุญาต
| เครื่องมือ | วัตถุประสงค์ |
|-----------|-------------|
| `read_files` | อ่านโค้ดหรือเอกสาร |
| `search_codebase` | ค้นหารูปแบบในโค้ด |
| `run_commands` | รันคำสั่ง shell (git status, tests, etc.) |

### 7.2 เครื่องมือที่ห้ามใช้
| เครื่องมือ | เหตุผล |
|-----------|--------|
| `glob` | ไม่จำเป็น มี read_files แทนได้ |
| `list_files` | ไม่จำเป็น มี read_files แทนได้ |

---

## 8. ฟังก์ชันสำคัญ (KEY FUNCTIONS)

### 8.1 ฟังก์ชันใน `saleRoutes.js`
| ชื่อ | หน้าที่ |
|------|--------|
| `computeSaleTotals()` | คำนวณภาษี/ส่วนลด/ยอดเงิน |
| `recomputeDocPaymentState()` | คำนวณสถานะการชำระเงิน |
| `syncContractAndInstallment()` | อัปเดตสถานะสัญญา/งวด |
| `recordProjectRetentionIfNeeded()` | บันทึกเงินประกันผลงาน |
| `buildSaleDocumentDetail()` | ดึงข้อมูลเอกสารแบบละเอียด |
| `voidSourceJournals()` | ยกเลิกใบกำกับภาษี |

### 8.2 ฟังก์ชันใน `inventoryRoutes.js`
| ชื่อ | หน้าที่ |
|------|--------|
| `recalculatePoReceivingStatus()` | รับเข้า/รับครบแล้ว |
| `buildGrDetail()` | ดึงข้อมูล GR |
| `buildDoDetail()` | ดึงข้อมูล DO |
| `parseSerialList()` | แยก Serial Number |
| `withImmediateTx()` | ทำ transaction |

---

## 9. ข้อควรระวัง (CAUTIONS)

### 9.1 ข้อห้ามสำคัญ
1. **ห้ามเขียนข้อมูลโดยไม่มี transaction** - ทุกการ INSERT/UPDATE/DELETE ต้องอยู่ใน `withImmediateTx()`
2. **ห้ามคำนวณเอง** - ต้องใช้ `computeSaleTotals()` เสมอ
3. **ห้ามลบข้อมูล** - ต้องใช้ VOID แทนการ DELETE
4. **ห้ามแก้ไขข้อมูลเงิน** - ถ้ามีการรับชำระแล้ว แก้ไขได้เฉพาะหมายเหตุ
5. **ห้ามลืมบันทึก history** - ทุกการตัดสต็อกต้องเข้า `product_stock_movements`

### 9.2 ข้อควรทำ
1. **ใช้ `round2()` ทุกครั้ง** - ปัดทศนิยม 2 ตำแหน่ง
2. **ตรวจสอบ status ก่อนทำ** - เช็คว่าเอกสารยังไม่ถูกยกเลิก
3. **บันทึก logActivity()** - ทุกการสร้าง/แก้ไข/ยกเลิก
4. **คืนสต็อกเมื่อยกเลิก DO** - ทุกครั้งที่ void DO

---

## 10. โครงสร้างข้อมูลสำคัญ (DATA STRUCTURES)

### 10.1 ตารางหลัก
| ตาราง | คำอธิบาย |
|------|----------|
| `products` | สินค้า/บริการ, stock_qty, cost_price |
| `product_serials` | Serial Number + warranty |
| `product_stock_movements` | ประวัติเคลื่อนไหวสต็อก |
| `sale_documents` | ใบเสนอราคา, สัญญา, ใบแจ้งหนี้ |
| `sale_document_items` | รายการสินค้าในเอกสาร |
| `sale_payments` | การรับชำระเงิน |
| `delivery_orders` | ใบส่งของ (DO) |
| `delivery_order_items` | รายการ DO |
| `goods_receipts` | ใบรับสินค้า (GR) |
| `product_bundle_items` | รายการชุดสินค้า |

---

## 11. ลำดับการทำงาน (WORKFLOW)

### 11.1 กระบวนการขายแบบทั่วไป
```
1. สร้าง QT (ใบเสนอราคา)
   ↓
2. อนุมัติ QT
   ↓
3. แปลงเป็น SO (สัญญาจ้าง/ใบสั่งขาย)
   ↓
4. ดำเนินการ (ติดตั้ง/จัดส่ง)
   ↓
5. ออก DO (ใบส่งของ) → ตัดสต็อก
   ↓
6. ออก BL/IV/TX (ใบวางบิล/แจ้งหนี้/กำกับภาษี)
   ↓
7. รับชำระเงิน → สร้าง RC (ใบเสร็จรับเงิน)
```

### 11.2 การบันทึกบัญชี
```
1. อัปเดตเอกสาร
   ↓
2. เรียก autoPostSaleDocument()
   ↓
3. บันทึก journal entries
   ↓
4. เปลี่ยน status journal = 'posted'
```

---

*เอกสารนี้อัปเดตจากโค้ดจริงของระบบ PPIT Doc*
*อัปเดตครั้งล่าสุด: 2026-12-13*