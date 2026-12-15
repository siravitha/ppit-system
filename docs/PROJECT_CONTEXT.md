# ภาพรวม PPIT Doc

## 2026-12-14 · เข้าสู่ระบบที่ PPIT-System จุดเดียว

- Next.js พอร์ต 3000 เป็นทางเข้าสู่ระบบเดียว Express ตรวจเซสชันคุกกี้และสิทธิ์ของระบบงานที่พอร์ต 3001–3003 ทะเบียนผู้ใช้ยังอยู่ในฐาน Doc

## 2026-12-14 · หน้าเข้าสู่ระบบแยกตามงาน

- หน้า Login แยกเป็น /sale/login, /doc/login และ /egp/login Express ใช้พอร์ต listener ตรวจสิทธิ์ระบบและแจกหน้าแรกที่สอดคล้องกับงาน

## 2026-12-14 · กำหนดพอร์ตทั้งสี่ระบบ

- พอร์ต Hub คือ 3000 ทางเข้าของ PPIT Sale, PPIT Doc และ PPIT e-GP คือ 3001, 3002 และ 3003 ตามลำดับ ทั้งสามพอร์ตเป็น listeners ของ Express เดิม

## 2026-12-14 · บัญชีและสิทธิ์ของ PPIT-System

- PPIT-System มีทางเข้า /access ไปหน้าจัดการบัญชีเดิม สิทธิ์บัญชีถูกเก็บในทะเบียนผู้ใช้ในฐาน Doc และ Express ตรวจสิทธิ์ก่อนให้เข้าข้อมูลแต่ละระบบ

## 2026-12-14 · แยกฐานข้อมูล Sale, e-GP และ Doc

- เพิ่มโหมดจัดเก็บใน SQLite สามไฟล์สำหรับ Doc, Sale และ e-GP โดยใช้ Express และ API เดิม สำหรับบัญชีผู้ใช้และคู่ค้าใช้ฐาน Doc ร่วมกัน ดู [โครงสร้างและขั้นตอนสลับฐาน](WORKSPACE_DATABASES.md)

## 2026-12-14 · PPIT-System เป็นทางเข้าระบบเดิม

- PPIT-System คือหน้า Hub ใน D:\ppit-frontend ที่เชื่อมไป PPIT Sale, PPIT e-GP และ PPIT Doc ทั้งสามเป็น workspace ของระบบเดิมใน client/src และ server/
- Hub ใช้ลิงก์ /login?page=sale_dashboard, /login?page=egp_feed และ /login?page=dashboard ของระบบเดิม งานประมวลผล ข้อมูล ผู้ใช้ และสิทธิ์อยู่ที่ปลายทาง

โครงการ Windows ที่ `C:\ppit-doc` ใช้ PowerShell, Node.js, Express, SQLite และ React/Vite หน้าขาย จัดซื้อ การเงิน และบัญชีอยู่ใน PPIT Sale

| ส่วน | จุดเริ่มอ่าน |
|---|---|
| เมนูและสิทธิ์หน้าเว็บ | `client/src/App.jsx` และ `client/src/utils/permissions.js` |
| การเรียก API | `client/src/api.js` |
| จัดการแบบพิมพ์ | `client/src/features/sale/components/PrintTemplatesManager.jsx` |
| พิมพ์ขายและจัดซื้อ | `SaleDocPrintModal.jsx` และ `PurchaseGrPrintModal.jsx` ในโฟลเดอร์เดียวกัน |
| ตัวเลือกและหน้ากระดาษบัญชี | `AccountingPrintCenter.jsx` และ `AccountingPaper.jsx` ในโฟลเดอร์เดียวกัน |
| ข้อมูลรายงาน | `client/src/features/sale/utils/accountingReports.mjs` |
| รายการแบบบัญชี | `server/features/sale/accountingForms.js` ใช้ร่วมกับ `client/vite.config.js` สำหรับแบบสำรอง |
| API และสิทธิ์ | `server/features/sale/routes/` โดยเฉพาะ `erpSettingsRoutes.js`, `accountingRoutes.js`, `accountingPrintRoutes.js` และ `server/permissions.js` |
| ฐานข้อมูลและการเพิ่มแบบมาตรฐาน | `server/db.js` |

ตัวจัดการแบบพิมพ์โหลดข้อมูลจาก `/api/erp/print-templates` โดยใช้ `data` เป็นรายการแบบ และ `forms` เป็นประเภทเอกสารบัญชี หากขาด `forms` หน้าเว็บที่แก้ล่าสุดจะใช้รายการที่รวมตอน build ส่วนประวัติและ Excel ต้องใช้ API รุ่นใหม่

สำเนาที่บันทึกใช้พิมพ์ซ้ำ ไม่ลงบัญชี ไม่เปลี่ยนผู้ถือครองสินทรัพย์ และไม่อนุมัติรายการ รายงานประกอบภาษียังไม่ได้ตรวจรับเป็นแบบยื่นทางการ

ดู [ขั้นตอนทดสอบ](NEXT_SESSION.md) และ [ปัญหาค้าง](KNOWN_ISSUES.md)
