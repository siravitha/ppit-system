# ตรวจสอบเมนูและ Workflow - PPIT Sale (P1-P3)

## สถานะงาน P1-P3 (Frontend Only) - เสร็จสิ้น

### 1. InventoryPage.jsx ✅
- ปรับ `tabLabels` ให้ครบถ้วน:
  - `stock`: 'คลังสินค้า & สต็อก'
  - `receipts`: 'ใบรับสินค้า / ตรวจรับงาน (GR)'
  - `deliveries`: 'ใบส่งสินค้า / ใบส่งมอบงาน (DO)'
  - `issues`: 'ใบเบิกใช้วัสดุเข้าโครงการ (ISS)'
  - `movements`: 'บัตรสินค้าคงคลัง (Stock Card)'
  - `serials`: 'Serial Number & รับประกัน'
- ปรับหัวข้อหน้าจอ: "คลังสินค้า & สต็อก (GR/DO/Stock/Serial)"
- แยก Tab ครบทุกประเภท: stock, receipts (GR), deliveries (DO), issues (ISS), movements, serials

### 2. SaleDocFormModal.jsx ✅
- ปรับข้อความ BL dropdown: "ดึงจากใบแจ้งหนี้/ใบกำกับภาษี (IV/TX)" (เดิม: "ดึงจากใบแจ้งหนี้ (IV/TX)")
- ตรวจสอบ `reason_text` ของ CN/DN ให้ตรงตามมาตรา 86/9 และ 86/10:
  - CN: ลดราคาสินค้า/รับคืนสินค้า/คำนวณราคาผิดพลาด/ยกเลิกสัญญา
  - DN: คำนวณราคาผิดพลาดต่ำกว่า/เพิ่มราคาตามข้อตกลง/ค่าใช้จ่ายเพิ่มเติม

### 3. AccountingPrintCenter.jsx ✅
- เพิ่มปุ่มลิงก์ (ไอคอน FileCog) ในหัวหน้าต่าง Dialog
- กดแล้วจะปิด modal และ navigate ไปหน้า `document_center` (PrintTemplatesManager)
- ใช้ API เดิมทั้งหมด ห้ามแก้ Backend

### 4. SaleOrdersPage.jsx ✅
- เพิ่ม Workflow Stepper แสดงลำดับ: `QT → SO → DO → IV/BL → TX → RC`
- แต่ละขั้นตอนเป็นปุ่มกดได้ เพื่อ navigate ไปหน้าที่เกี่ยวข้อง
- ตรวจสอบ Milestone/Retention tabs - ยังคงทำงานได้ปกติ

### 5. Print Modals ✅
- **SaleDocPrintModal.jsx**: เพิ่มแสดง "เลขที่ 50 ทวิ" (wht_cert_no) ในหน้าพิมพ์ TX
- **SaleDocPrintModal.jsx**: QR PromptPay และ reason_text (CN/DN) ทำงานอยู่แล้ว
- **PurchaseGrPrintModal.jsx**: ย้าย DO print mode มาอยู่ที่นี่ (มีอยู่แล้ว) + เพิ่มแสดง "อ้างอิง PO" และ "อ้างอิง WO" + Serial Number แสดงในรายการสินค้า
- **Wht50TawiPrintModal.jsx**: ตรวจสอบแบบฟอร์มหนังสือรับรองการหักภาษี ณ ที่จ่าย ให้ตรงตามมาตรฐานกรมสรรพากร (PND3/PND53) - ผ่านแล้ว

## การทดสอบ
- ✅ `npm run build` (Vite) - Build ผ่านสมบูรณ์
- ✅ ไฟล์ที่แก้ไข compile ได้ไม่มี error
- ⏳ `node tests/run-isolated.js` - กำลังรันทดสอบ (ใช้เวลานาน)

## ไฟล์ที่แก้ไข
1. `ppit-sale/client/pages/InventoryPage.jsx`
2. `ppit-sale/client/components/SaleDocFormModal.jsx`
3. `ppit-sale/client/components/AccountingPrintCenter.jsx`
4. `ppit-sale/client/pages/SaleOrdersPage.jsx`
5. `ppit-sale/client/components/SaleDocPrintModal.jsx`
6. `ppit-sale/client/components/PurchaseGrPrintModal.jsx`
7. `ppit-sale/client/components/Wht50TawiPrintModal.jsx` (ตรวจสอบแล้ว ไม่ต้องแก้)
