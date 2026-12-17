# ประวัติงาน PPIT Sale

## 2026-12-17 (20261215-r28) · เพิ่มฟังก์ชันเลือกหลายรายการ (Multi-Select & Bulk Actions) ครบทั้ง 2 เฟส

- **Shared**: สร้าง `client/src/components/BulkActionBar.jsx` (`useBulkSelection`, `BulkActionBar`, `runBulkActions`, `exportRowsToCsv`)
- **Frontend (11 หน้า)**: เพิ่ม Checkbox เลือกรายการ + เลือกทั้งหน้า + `เลือกทั้งหมดที่กรอง` + Bulk Actions ใน `ProductsPage`, `SaleDocumentsPage`, `SaleOrdersPage`, `PurchasePage`, `InventoryPage`, `FinanceAdvancedPage`, `EmployeesPage`, `ApprovalsPage`, `IncomingPage`, `OutgoingPage` และ `ContractsPage`
- **Verification**: `git diff --check -- client ppit-sale ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r28\ppit-release.tar.gz`

## 2026-12-17 (20261215-r27) · แก้ไขเสียงพูดภาษาไทย AI Assistant ผ่าน `/api/ai/tts`

- **Backend**: เพิ่ม `POST /api/ai/tts` (`server/routes/scannerAndAiRoutes.js`) สร้างเสียงพูด `audio/mpeg` ภาษาไทยพร้อมขยายตัวย่อเอกสารและยอดเงิน `฿`
- **Frontend**: ปรับ `speakThai` ใน `AiAssistantWidget.jsx` ให้เล่นเสียง MP3 ภาษาไทยจาก `/api/ai/tts` โดยตรง (ใช้ได้แม้ Windows/เครื่องลูกข่ายไม่มีแพ็กเสียงภาษาไทย)
- **Verification**: `node --check server/routes/scannerAndAiRoutes.js` และ `git diff --check -- server client` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r27\ppit-release.tar.gz`

## 2026-12-17 (20261215-r26) · เพิ่ม Gemini AI API (URL/Key/Model) และปรับเสียงพูดภาษาไทย

- **Backend**: เพิ่ม `ai_provider` (`ollama` / `gemini`), `ai_gemini_base_url`, `ai_gemini_api_key`, `ai_gemini_model` ใน `server/aiClient.js` และ `server/routes/scannerAndAiRoutes.js` พร้อมปรับ System Prompt ให้สื่อสารภาษาไทยเป็นธรรมชาติ
- **Frontend**: เพิ่มช่องตั้งค่า Gemini API URL / API Key / โมเดล + ปุ่มทดสอบเชื่อมต่อใน `UsersSettingsPage.jsx` และปรับ `speakThai` ใน `AiAssistantWidget.jsx` ให้อ่านยอดเงิน/ตัวย่อเป็นภาษาไทยชัดเจน
- **Verification**: `node --check` ผ่าน 2 ไฟล์, `git diff --check -- server client` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r26\ppit-release.tar.gz`

## 2026-12-17 (20261215-r25) · แยก PPIT Sale AI Assistant ให้อ่านเฉพาะข้อมูลใน PPIT Sale และอัปเดตหัวข้อใหม่

- **Backend**: เพิ่มการแยก `workspace` ใน `server/aiClient.js` และ `server/routes/scannerAndAiRoutes.js` ให้ `PPIT Sale AI Assistant` อ่านเฉพาะข้อมูล PPIT Sale (`products`, `sale_partners`, `sale_documents`, `purchase_documents`, `branches`, `warehouse_stocks`, `sale_document_schedules`, `bank_accounts`) โดยไม่ดึงข้อมูลสัญญา/RAG ของ PPIT Doc
- **Frontend**: ส่ง `workspace: workspaceMode`, เปลี่ยนป้าย `RAG X/Y` เป็น `Sale Live DB` และอัปเดตหัวข้อ Quick Prompts ใน `AiAssistantWidget.jsx`
- **Verification**: `node --check` ผ่าน 2 ไฟล์, `git diff --check -- server client` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r25\ppit-release.tar.gz`

## 2026-12-17 (20261215-r24) · ปรับช่อง "รูปแบบประกัน" ในสินค้าเป็น Dropdown เพิ่ม/ลบได้

- **Backend & Frontend**: เพิ่ม `warranty_terms` ใน `product_master_options` (`productAdvancedRoutes.js`) และเปลี่ยนช่อง `รูปแบบประกัน` ใน `ProductsPage.jsx` เป็น Dropdown ที่กด `+ เพิ่ม/ลบ` รายการได้ทันที
- **Verification**: `node --check ppit-sale/server/routes/productAdvancedRoutes.js` และ `git diff --check -- ppit-sale` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r24\ppit-release.tar.gz`

## 2026-12-16 (20261215-r23) · เพิ่ม Request Pacer + Retry ป้องกัน DBD บล็อกเมื่อค้นหาหลายรายการ

- **Backend**: เพิ่มคิวหน่วงเวลาอัตโนมัติ (`1200ms`) + retry 1 ครั้ง (`2500ms`) ใน `server/dbdLookup.js` และเปลี่ยน `bulk-lookup-tax-id` ให้ยิงทีละเลขตาม `delay_ms`
- **Frontend**: เพิ่มตัวเลือกหน่วงเวลา `1.0 / 1.5 / 2.0 / 3.0 วินาที/เลข`, ค้นหาทีละเลขพร้อม Progress Bar, ปุ่ม `หยุดค้นหา`, และปุ่ม `ลองค้นหาซ้ำ` ใน `PartnersPage.jsx`
- **Verification**: `node --check` ผ่าน 3 ไฟล์, `git diff --check -- server ppit-sale ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r23\ppit-release.tar.gz`

## 2026-12-16 (20261215-r22) · เพิ่มคอลัมน์แสดงสาขาในตารางคู่ค้าและลูกค้า

- **Frontend**: เพิ่มคอลัมน์ **`สาขา`** ต่อจากคอลัมน์ `ชื่อหน่วยงาน / บริษัท` ในตาราง Desktop และเพิ่มป้ายแสดงสาขาบน Mobile Card ใน `PartnersPage.jsx`
- **Verification**: `git diff --check -- ppit-doc/client/pages/PartnersPage.jsx` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r22\ppit-release.tar.gz`

## 2026-12-16 (20261215-r21) · สืบค้นสาขาจากกรมสรรพากร (RD VAT) และ Pop-up เลือกสาขา

- **Backend**: สร้าง `server/rdVatLookup.js` เชื่อม Web Service กรมสรรพากร (`vatserviceRD3.asmx`) ดึงรายการสาขา + ที่อยู่แยกตามสาขาใน `lookup-tax-id/:taxId`, `bulk-lookup-tax-id` และ endpoint `lookup-branches/:taxId`
- **Frontend**: เพิ่ม Pop-up เลือกสาขาใน `PartnersPage.jsx` เมื่อนิติบุคคลมีมากกว่า 1 สาขา (พร้อมค้นหาเลขสาขา, กรองจังหวัด/ชื่อสาขา, โหลดเพิ่ม และเลือกสาขาตอนนำเข้าหลายรายการ) รวมถึงปรับข้อความเตือนซ้ำใน PPIT Sale ให้แสดงสาขา
- **Verification**: `node --check` ผ่าน 3 ไฟล์, `git diff --check -- server ppit-sale ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r21\ppit-release.tar.gz`

## 2026-12-16 (20261215-r20) · นำเข้าคู่ค้า/ลูกค้าหลายรายการด้วยเลขผู้เสียภาษี (DBD)

- **Backend**: เพิ่ม `POST /api/sale/partners/bulk-lookup-tax-id` (`salePartnerRoutes.js`) และ `POST /api/partners/bulk-lookup-tax-id` (`server/index.js`) ค้นหาหลายเลขพร้อมกัน ตรวจซ้ำ และสรุปจำนวน
- **Frontend**: แทนที่ปุ่ม `คัดลอกจาก PPIT Doc` ด้วย **`นำเข้าเลขผู้เสียภาษี (DBD)`** ใน `PartnersPage.jsx` พร้อม Pop-up สรุปจำนวน 4 ช่อง และตัวเลือกนำเข้าทั้งหมดหรือนำเข้าทีละรายการ
- **Verification**: `node --check` ผ่านทั้ง 2 ไฟล์, `git diff --check -- ppit-sale server ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r20\ppit-release.tar.gz`

## 2026-12-16 (20261215-r19) · แก้ไขระบบสืบค้นและซิงก์ DBD ใน PPIT Sale Partners

- **Backend**: แก้ไข `GET /api/sale/partners/lookup-tax-id/:taxId` และ `POST /api/sale/partners/:id/sync-dbd` (`salePartnerRoutes.js`) ให้ส่งโครงสร้างข้อมูล DBD (`ok`, `found`, `data`, `meta`, `existing`) ตรงตามที่ `PartnersPage.jsx` คาดหวัง พร้อมรองรับ `search` และส่ง `inserted` ใน `copy-from-doc`
- **Frontend**: เพิ่มการสลับรหัส `SGOV-` เป็น `SCUS-` อัตโนมัติเมื่อสืบค้น DBD ใน `PartnersPage.jsx`
- **Verification**: `node --check ppit-sale/server/routes/salePartnerRoutes.js` และ `git diff --check -- ppit-sale ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r19\ppit-release.tar.gz`

## 2026-12-16 (20261215-r18) · เพิ่มฟังก์ชันเลือกและลบคู่ค้า/ลูกค้าหลายรายการ

- **Backend**: เพิ่ม `POST /api/sale/partners/bulk-delete` (`salePartnerRoutes.js`) และ `POST /api/partners/bulk-delete` (`server/index.js`) รองรับสิทธิ์ `can_delete` และลบแบบ Transaction
- **Frontend**: เพิ่ม Checkbox เลือกรายการ / เลือกทั้งหน้า / เลือกทั้งหมดที่กรอง และแถบ Bulk Action Bar สำหรับลบหลายรายการใน `PartnersPage.jsx` (ใช้ได้ทั้ง PPIT Sale และ PPIT Doc)
- **Verification**: `node --check` ผ่านทั้ง 2 ไฟล์, `git diff --check -- ppit-sale server client ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r18\ppit-release.tar.gz`

## 2026-12-16 (20261215-r17) · แยกฐานข้อมูลคู่ค้า & ลูกค้า PPIT Sale (`sale_partners`) ออกจาก PPIT Doc

- **Database & API**: เพิ่ม `sale_partners`, `sale_partner_contacts`, `sale_partner_aliases` ใน `ppit-sale.db` พร้อมคอลัมน์ `sale_partner_id` ในตารางเอกสาร Sale/Purchase/GR/DO/PV/Journal และชุด API `/api/sale/partners*` (รวม `POST /api/sale/partners/copy-from-doc`)
- **Import & Reset**: ปรับการนำเข้า FlowAccount (`flowaccountImportRoutes.js`) และการบันทึกเอกสาร (`saleRoutes.js`, `purchaseTaxRoutes.js`, `inventoryRoutes.js`) ให้ใช้ `sale_partners`/`sale_partner_id` รวมถึงอัปเดตตัวล้างข้อมูล (`adminOpsRoutes.js`)
- **Frontend**: เพิ่ม `scope="sale"` ใน `PartnersPage.jsx`, `PartnerPicker.jsx`, `centralData.js`, `App.jsx` และ Modal ทั้ง 4 (`SaleDocFormModal`, `PurchaseFormModal`, `DeliveryOrderModal`, `GoodsReceiptModal`)
- **Verification**: `node --check` 9 ไฟล์ฝั่งเซิร์ฟเวอร์และ `git diff --check` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r17\ppit-release.tar.gz`

## 2026-12-16 (r31) · เพิ่มปุ่ม Factory Reset (ล้างทุกอย่างของ PPIT Sale) พร้อมยืนยัน 2 ชั้น

- **Sale Factory Reset API**: เพิ่ม `targets: ['sale_factory_reset']` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) บังคับ `confirm === 'RESET SALE'` เพื่อล้างครบทั้ง 8 หมวดของ PPIT Sale + ตั้งค่าเฉพาะของ Sale (`company_bank_accounts`, `sale_menu_visibility`, `product_master_options`, `system_master_options`) โดยไม่กระทบ PPIT Doc และ PPIT e-GP
- **UI 3 ปุ่มครบในหน้าล้างข้อมูล PPIT Sale**: คงปุ่ม `ล้างข้อมูลที่เลือก`, `ล้างข้อมูล PPIT Sale ทั้งหมด` และเพิ่ม **`Factory Reset (ล้างทุกอย่างของ PPIT Sale)`** ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) พร้อมยืนยัน 2 ชั้น
- **Verification (`20261216-r31`)**: อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-16 (r30) · ปรับปุ่ม Reset ข้อมูล PPIT Sale ทั้งหมด (เฉพาะระบบ Sale + ยืนยัน 2 ชั้น)

- **Reset เฉพาะ PPIT Sale**: ปรับปุ่ม **`Reset ข้อมูล PPIT Sale ทั้งหมด`** (`all_sale`) ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) และ [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) ให้ล้างเฉพาะข้อมูล PPIT Sale ทั้ง 8 หมวด พร้อมยืนยัน 2 ชั้น (ติ๊กช่องยืนยัน + พิมพ์ `RESET`) โดยไม่กระทบ PPIT Doc และ PPIT e-GP
- **Verification (`20261216-r30`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-16 (r29) · เพิ่มปุ่ม Reset ข้อมูลทั้งหมด (ทุกอย่างในระบบ) พร้อมยืนยัน 2 ชั้น

- **Factory Reset API**: เพิ่ม `targets: ['factory_reset']` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) บังคับ `confirm === 'RESET ALL'` เพื่อล้างครบทั้ง 16 หมวด (Doc + Sale + e-GP + คู่ค้า + พนักงาน + สาขา/คลัง + AI Embeddings + Audit Log)
- **UI ยืนยัน 2 ชั้น**: เพิ่มปุ่ม **`Reset ข้อมูลทั้งหมด (ทุกอย่างในระบบ)`** ในทั้งหน้าล้างข้อมูล PPIT Sale และ PPIT Doc ของ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) (ต้องติ๊กยืนยัน + พิมพ์ `RESET ALL`)
- **Verification (`20261216-r29`)**: อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-16 (r27) · ปรับปรุงระบบล้างข้อมูล PPIT Sale ให้ครอบคลุมทุกหัวข้อหลักและย่อย

- **ครอบคลุมทุกตาราง Sale**: เพิ่ม `project_cost_codes` ใน `projects` และเพิ่มหมวด `sale_branches_templates` (`branches`, `warehouses`, `print_templates` เฉพาะแบบพิมพ์กำหนดเอง) ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js)
- **ล้างเฉพาะ PPIT Sale ทั้งหมด**: เพิ่ม `all_sale` ใน API และปุ่ม **`เลือกเฉพาะ PPIT Sale ทั้งหมด`** + **`ล้างข้อมูลระบบ Sale ทั้งหมด`** ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) (ไม่กระทบ PPIT Doc, PPIT e-GP, ผังบัญชีหลัก และแบบพิมพ์ A4 มาตรฐาน)
- **Verification (`20261216-r27`)**: อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-16 (r26) · ระบบแจ้งเตือนและอนุมัติเอกสารผ่าน Telegram แบบโต้ตอบได้

- **Telegram Approval Bot**: เพิ่ม [telegramApprovalBot.js](../server/telegramApprovalBot.js) รองรับการส่งข้อความพร้อมปุ่ม `✅ อนุมัติ` / `❌ ส่งกลับแก้ไข` / `🔗 เปิดดูในระบบ`, Long Polling `getUpdates`, ตรวจสิทธิ์ `telegram_chat_id` + `telegram_approver_user_ids`, อัปเดตสถานะข้อความเมื่อกดอนุมัติแล้ว, และคำสั่ง `/pending`
- **ครอบคลุมทุกจุดขออนุมัติ**: เชื่อมต่อหนังสือส่งออก ([outgoingSecurityRoutes.js](../ppit-doc/server/routes/outgoingSecurityRoutes.js)), เอกสารขาย ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js), [phase5Routes.js](../ppit-sale/server/routes/phase5Routes.js)) และจัดซื้อ PR/PO/WO ([purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [phase5Routes.js](../ppit-sale/server/routes/phase5Routes.js))
- **ตั้งค่าและ UI**: เพิ่ม `telegram_approval_enabled` และ `telegram_approver_user_ids` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- **Verification (`20261216-r26`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-16 (r25) · ตรวจสอบและปรับปรุง UI/UX ครบทุกหน้าและ Modal ทั้ง 3 ระบบ

- **Layout & Overflow**: แก้ปัญหา `md:overflow-hidden` เป็น `overflow-y-auto` ใน `ApprovalsPage`, `AlertsPage`, `DashboardPage`, `UsersSettingsPage` และเพิ่ม `overflow-x-auto` ให้ตารางใน `SaleDocumentsPage`, `PurchasePage`, `StockIssueModal`, `PeriodicReportPage`, `PrintTemplatesManager`, `PurchaseGrPrintModal`, `EgpFeedPage`, `EgpReportsPage`, `UsersSettingsPage`
- **Hierarchy & Numbers**: อัปเกรดการ์ด KPI เป็น `rounded-2xl border-l-4` (`SaleDocumentsPage`, `PurchasePage`, `InventoryPage`, `TaxReportsPage`, `SaleOrdersPage`, `ProductsPage`, `AlertsPage`) และเพิ่ม `tabular-nums` ให้คอลัมน์ตัวเลข `font-mono` ใน 27 ไฟล์ + `EgpReportsPage`
- **Forms, Modals & Print**: ปรับ Modal `ErpReportsPage` เป็น `items-start`, เพิ่ม `sticky bottom-0` footer และ `disabled={saving}` lock ในฟอร์ม/Modal ยาว (`PurchaseFormModal`, `GoodsReceiptModal`, `DeliveryOrderModal`, `StockIssueModal`, `SalePaymentModal`, `ProductsPage`, `PurchasePage`, `SaleDocumentsPage`, `UsersSettingsPage`), และเพิ่ม `print:hidden` ให้ `ThaiDateInput`
- **Verification (`20261216-r25`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-16 · ปรับปรุง UI/UX ตามแนวทาง ui-ux-pro-max และ ppit-ui-design

- ปรับ Layout หัวข้อและ KPI 4 ใบใน `SaleDashboardPage.jsx` และ `PeriodicReportPage.jsx`
- เพิ่ม Sticky Footer แสดงยอดรวม + ปุ่มบันทึกใน `SaleDocFormModal.jsx` และแถบ Sticky บันทึกใน `UsersSettingsPage.jsx` (แท็บข้อมูลบริษัทและเปิด-ปิดหัวข้อเมนู)

## 2026-12-16 · จัดทำคู่มือการใช้งานระบบ (User Manual) ครอบคลุม 3 ระบบ

- สร้าง `docs/USER_MANUAL.md` และ `docs/USER_MANUAL.html` (รองรับเปิดอ่านผ่านเว็บ, ค้นหาหัวข้อ, และพิมพ์เป็น PDF A4) ครอบคลุม PPIT Doc, PPIT Sale (ครบ 11 หมวด) และ PPIT e-GP

## 2026-12-16 · อัปเดตข้อมูลและซิงก์แบบเรียลไทม์ในหมวด 1. ภาพรวม & รายงาน

- ตัด `[CONSOLIDATED_BL]` และ `TX` ที่แปลงจาก `IV` ออกจาก `GET /api/sale/dashboard` (`saleRoutes.js`) และ `buildArApAgingData` (`accountingRoutes.js`) ไม่ให้นับยอดขายและลูกหนี้ซ้ำ
- เพิ่ม `subscribeCentralUpdate('SALE_DOCS', ...)` ใน `ErpReportsPage.jsx`, `AccountingPage.jsx` และ `ApprovalsPage.jsx` ให้ข้อมูลในหมวด `1. ภาพรวม & รายงาน` รีเฟรชเป็นปัจจุบันอัตโนมัติ

## 2026-12-16 · เชื่อมบัญชีธนาคารบริษัทกับหน้า "บัญชีธนาคาร & กระทบยอด" แบบ 2 ทาง

- เพิ่ม `syncCompanySettingsToBankAccounts()` ใน `GET /api/finance/bank-accounts` และซิงก์กลับ `company_bank_accounts` ใน `POST /api/finance/bank-accounts` (`financeAdvancedRoutes.js`)

## 2026-12-16 · แก้ปัญหาเนื้อหาล้นขอบล่างในหน้าเปิด-ปิดหัวข้อเมนู / ล้างข้อมูล / บัญชีรับเงิน

- เพิ่ม `flex-1 min-h-0 overflow-y-auto` ในแท็บ `menus`, `data_reset` และ `sale_bank` ของ `UsersSettingsPage.jsx` เพื่อไม่ให้หัวข้อหมวด 5–11 ด้านล่างถูกตัดขอบ

## 2026-12-16 · อัปเดตตัวล้างข้อมูลระบบ Sale ให้เป็นปัจจุบัน

- เพิ่มตาราง `periodic_report_items` (รายงานประจำหมวด 11) เข้าในหมวดล้างข้อมูล `finance` และเพิ่มการลบ `stock_transfer_items` กับ `warehouse_stocks` ในหมวด `products` (`adminOpsRoutes.js`)

## 2026-12-16 · รองรับบัญชีธนาคารหลายบัญชีในข้อมูลบริษัทและเชื่อมใช้งานทั่วระบบ

- เพิ่ม `company_bank_accounts` ใน `server/db.js`, `server/index.js` (`PUT /api/settings` ซิงก์เข้า `bank_accounts` อัตโนมัติ) และ `parseCompanyBankAccounts` ใน `centralData.js`
- อัปเกรด `UsersSettingsPage.jsx` ให้เพิ่ม/ลบ/เลือก `บัญชีหลัก` ได้หลายบัญชีในหน้า `ข้อมูลบริษัทที่ใช้งานระบบ`
- เชื่อมใช้งานใน `SaleDocPrintModal.jsx` (เลือกแสดงบัญชีหลัก/ทุกบัญชี/เฉพาะบัญชี + PromptPay QR) และ `SalePaymentModal.jsx` (เลือกบัญชีรับเงินของบริษัทได้ใน 1 คลิก)

## 2026-12-16 · เพิ่มหัวข้อบัญชีธนาคารในหน้า "ข้อมูลบริษัทที่ใช้งานระบบ"

- เพิ่มส่วนกรอก **`บัญชีธนาคาร`** (`ธนาคาร`, `สาขาธนาคาร`, `เลขที่บัญชี`, `ชื่อบัญชี`, `รหัสพร้อมเพย์`) ในแท็บ `ข้อมูลบริษัทที่ใช้งานระบบ` (`UsersSettingsPage.jsx`) ให้แก้ไขและบันทึกได้จากหน้าข้อมูลบริษัทโดยตรง

## 2026-12-16 · ปรับปรุงระบบค้นหาสินค้าในฟอร์มเอกสารขาย (Autocomplete + คีย์บอร์ด + สต็อกคงเหลือ)

- ปรับช่อง `รหัส/SKU` และ `รายการสินค้า/บริการ` ใน `SaleDocFormModal.jsx` ให้เด้งรายการสินค้าแนะนำอัตโนมัติขณะพิมพ์ รองรับการค้นหาหลายคำ (เช่น `hp 107`), ตัวกรองหมวดหมู่, ป้ายสต็อกคงเหลือ, และการเลือกด้วยคีย์บอร์ด (`↑`/`↓`/`Enter`/`Esc`)

## 2026-12-16 · บันทึกจำนวนรอบการวางบิล (BL) ของแต่ละใบแจ้งหนี้ (`IV`/`TX`)

- เพิ่ม `bl_count` และ `bl_numbers` ใน `GET /api/sale/documents` (`saleRoutes.js`) นับจำนวนรอบที่ `IV`/`TX` ถูกนำไปวางบิล (`BL` ที่ยังไม่ยกเลิก)
- แสดงป้าย **`วางบิลแล้ว X รอบ`** (พร้อม tooltip เลขที่ใบวางบิล) ในตาราง `IV`/`TX` และคอลัมน์ **`ประวัติวางบิล`** ในหน้าต่างรวมใบแจ้งหนี้วางบิล (`SaleDocumentsPage.jsx`)

## 2026-12-16 · รวมหลายใบแจ้งหนี้ (IV/TX) เป็นใบวางบิลเดียว (BL) และปรับแบบพิมพ์ BL

- เพิ่ม API `POST /api/sale/billing-notes/consolidate` (`saleRoutes.js`) รวมหลาย `IV/TX` ค้างชำระของลูกค้ารายเดียวกันเป็นใบวางบิล `BL` ใบเดียว โดยไม่นับลูกหนี้ `AR` ซ้ำ
- เพิ่มปุ่ม **`+ รวมใบแจ้งหนี้ (IV/TX) วางบิล`** ในหน้า `ใบวางบิล (BL)` และปุ่ม **`วางบิลรวม (N บิล)`** ในหน้า `IV/TX` (`SaleDocumentsPage.jsx`)
- ปรับแบบพิมพ์ **`ใบวางบิล (BILLING NOTE)`** (`SaleDocPrintModal.jsx`) ให้แสดงตารางเลขที่ใบแจ้งหนี้, ยอดตามบิล, ยอดวางบิล, วันนัดชำระ และช่องลงนามผู้รับวางบิล/ผู้วางบิล

## 2026-12-16 · อุดจุดบอดและบัคทั้งระบบ (กันแปลง/จ่ายซ้ำ, คืนยอดตอน Void, สินค้าชุด, Period Lock, รายงานประจำ & ล็อกปุ่ม)

- **ระบบขาย (`saleRoutes.js`)**: ลบ route `/api/sale/payments/batch` ที่ซ้ำ 3 ชุด, ย้ายการตรวจสถานะ/ยอดชำระ/การแปลงเอกสารเข้า `withImmediateTx`, กัน `doc_id` ซ้ำและยอดเกินใน `payments` / `payments/batch`, กันแปลง `SO` และ `IV->TX` และ `QT->BL/IV/TX/RC` ซ้ำ, ให้ `BL/IV/TX -> RC` ตัดยอดชำระจริง, ให้ `IV/TX -> CN` ลด `balance_due`, ยกเลิก `RC/IV/BL/TX` แล้วคืนยอด/JV/สถานะต้นทาง/งวดสัญญา, แก้สต็อกสินค้าชุด (`bundle`), และเพิ่ม `assertPeriodOpen`
- **ระบบจัดซื้อ (`purchaseTaxRoutes.js`, `phase5Routes.js`)**: ย้ายตรวจซ้ำและยอดจ่ายเข้า `withImmediateTx`, กัน `purchase_doc_id` ซ้ำใน `PV` และหักยอด `petty_cash_funds`, กัน void `EXP` ที่ผูก `PV` พร้อมคืนสต็อกและสถานะ `PO`, รองรับ `EXP -> EXP_CN` และหักลบ `EXP_CN` ใน VAT/WHT, กันขอ/อนุมัติซ้ำหลัง `PO` รับของแล้ว
- **คลังสินค้า & สาขา (`inventoryRoutes.js`, `branchWarehouseRoutes.js`)**: กันรับ `PO -> GR` เกินยอดและรับซ้ำเมื่อรับครบ, ย้าย `GR -> EXP` และ `void GR/DO` เข้า `withImmediateTx`, กัน `void GR` ที่ลงบิล `EXP` แล้ว, แก้ `COGS` สินค้าชุดใน `DO` และกันใช้ `S/N` ซ้ำ, กันตั้งยอดยกมา COA ซ้ำวันเดียวกัน, กัน POS สต็อกติดลบ และเพิ่ม `assertPeriodOpen`
- **บัญชี, การเงิน & รายงาน (`accountingEngine.js`, `accountingRoutes.js`, `financeAdvancedRoutes.js`, `periodicReportRoutes.js`)**: เพิ่ม `assertPeriodOpen` ใน `voidSourceJournals`, กัน void JV ซ้ำ, กัน `BL` ที่ออก `IV` แล้วใน AR Aging, แก้ลบสินทรัพย์ให้ void JV ค่าเสื่อมจริง, ย้าย `cash-advances` `disburse`/`settle` เข้า `withImmediateTx`, แก้ query เงินประกันผลงานและกัน `TX` จาก `IV` ในรายงานประจำ
- **Frontend (`InventoryPage.jsx`, `SaleDocumentsPage.jsx`, `PurchasePage.jsx`, `FinanceAdvancedPage.jsx`)**: เพิ่ม `saving` lock กันกดซ้ำ, เรียก `loadData()` หลัง `GR -> EXP`, ซ่อนปุ่มแปลง/ลงบิลที่ทำไปแล้ว, จำกัดปุ่มลบเฉพาะสถานะ `ร่าง`

## 2026-12-16 · เพิ่มหมวด 11. รายงานประจำ (รายวัน / รายสัปดาห์ / รายเดือน / รายปี) และส่งออก Excel 3 ชีต

- เพิ่มตัวกันลงบิล `EXP` ซ้ำจากใบรับสินค้า (`GR`) ทั้งฝั่ง API (`POST /api/inventory/receipts/:id/create-expense` คืน `409` เมื่อมีบิล `EXP` ที่ยังไม่ยกเลิกแล้ว) และฝั่งหน้าเว็บ (`InventoryPage.jsx` ซ่อนปุ่ม `ลงบิล EXP` และแสดงป้าย `ลงบิล EXP-xxx`)
- เพิ่มตาราง `periodic_report_items`, API `periodicReportRoutes.js` และหน้า `PeriodicReportPage.jsx` ภายใต้หมวดใหม่ **`11. รายงานประจำ`** (`รายงานประจำวัน`, `รายงานประจำสัปดาห์`, `รายงานประจำเดือน`, `รายงานประจำปี`) สรุปฐานะลูกหนี้-ธนาคาร-ค้ำประกัน-เจ้าหนี้เปรียบเทียบงวดก่อน พร้อมทะเบียนงานเช่า-รายละเอียดรายงวด, แบบพิมพ์รายงาน A4 และส่งออก Excel 1 ชีต

## 2026-12-16 · ปรับเมนูบนแนวนอนและรองรับนำเข้า Bank Statement / eStatement หลายรูปแบบ

- ปรับ Mega-menu ของแถบด้านบน (`PPIT Sale ^`) ใน `client/src/App.jsx` เป็นแนวนอน (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`) ไม่ให้ล้นขอบล่างหน้าจอ
- อัปเกรด `POST /api/finance/bank-transactions/import` (`financeAdvancedRoutes.js`) และ `FinanceAdvancedPage.jsx` ให้ตรวจจับรูปแบบไฟล์อัตโนมัติ รองรับ `.xlsx`, `.xls` แบบตาราง HTML, `.csv` / `.tsv` / `|` และ eStatement Text Layout (พร้อมแจ้งเตือนชัดเจนหากเป็น `.xls` Binary รุ่นเก่า)

## 2026-12-16 · ปรับปรุงการรับชำระเงิน (บิลเดียว / หลายบิลพร้อมกัน และหัก ณ ที่จ่าย 1% หน่วยงานรัฐ)

- เพิ่ม `POST /api/sale/payments/batch` และปรับ `recomputeDocPaymentState` ใน `saleRoutes.js` ให้รองรับการรับชำระหลายบิลในครั้งเดียวพร้อมออกใบเสร็จ `RC` รวม 1 ฉบับ และปิดยอดหนี้เมื่อหัก ณ ที่จ่าย ณ วันรับเงินได้ถูกต้องตรงกับ GL
- อัปเกรด `SalePaymentModal.jsx` และ `SaleDocumentsPage.jsx` ให้สลับได้ทั้งโหมดชำระบิลเดียวและชำระหลายบิล พร้อมปุ่มลัดหัก ณ ที่จ่าย **`หน่วยงานรัฐ (1%)`**, ช่อง **`เลขที่เอกสาร หัก ณ ที่จ่าย`** (`wht_cert_no` ใน `sale_payments`), คำนวณยอดรับโอนสุทธิอัตโนมัติ และเพิ่มปุ่ม **`รับชำระเงิน (1 / หลายบิล)`** ในหน้า `ใบเสร็จรับเงิน (RC)` สำหรับเลือกลูกค้าค้างชำระแล้วตัดจ่ายทันที

## 2026-12-16 · เพิ่มระบบแบ่งหน้า (Pagination) และ Scrollbar ให้ศูนย์รายงาน ERP และหน้าที่เกี่ยวข้องใน PPIT Sale

- เพิ่ม `PaginationBar` (`useAutoFitPageSize` / `usePageSize`) ครบทุกแท็บและตารางย่อยใน `ErpReportsPage.jsx`, `TaxReportsPage.jsx`, `FinanceAdvancedPage.jsx`, `BranchWarehousePage.jsx` และ `OpeningBalancesPage.jsx`
- เปิด `overflow-y-auto!` ในมุมมองที่ไม่เหมาะกับการแบ่งหน้า (เช่น ฟอร์มยอดยกมาผังบัญชี, งบการเงิน, ผังบัญชีแบบ Tree, สรุป ภ.พ.30 และตารางสรุป Dashboard) เพื่อไม่ให้ข้อมูลถูกตัดขอบ

## 2026-12-15 · เพิ่มเมนูข้อมูลบริษัท, Local AI, เปิด-ปิดหัวข้อเมนู ใน PPIT Sale และอัปเดตล้างข้อมูลระบบ Sale

- **ตั้งค่า PPIT Sale**: เพิ่มเมนู `ข้อมูลบริษัทที่ใช้งานระบบ` (`sale_settings_company`), `ตั้งค่า Local AI (DGX)` (`sale_settings_ai`) และ `เปิด-ปิดหัวข้อเมนู Sale` (`sale_settings_menus` / `sale_menu_visibility`) ในหมวด 7 พร้อมเปิดแท็บ `company`, `ai` และ `menus` ใน `UsersSettingsPage.jsx` และกรอง Sidebar ของ PPIT Sale ตามการตั้งค่า
- **นำเข้าข้อมูลจาก FlowAccount (Multi-File Importer + PDF `.zip`)**: เพิ่ม `flowaccountImportRoutes.js` (`POST /api/sale/flowaccount/preview` และ `/import`) และ `FlowAccountImportPage.jsx` ในหมวด `10. การตั้งค่าระบบ PPIT Sale` รองรับอัปโหลดสมุดรายวัน 5 เล่ม, รายงานลูกหนี้/เจ้าหนี้ (AR/AP) ค้างชำระ และไฟล์ `.zip` คลัง PDF เอกสารพร้อมกัน พร้อมตรวจสมดุล Dr=Cr, สำรอง `pre-import`, สร้างรหัสบัญชี/คู่ค้าใหม่อัตโนมัติ, เก็บ PDF ต้นฉบับ (`archive_pdf_path`) พร้อมปุ่ม **`PDF เดิม`** ใน `SaleDocumentsPage.jsx` และนำเข้า AR/AP แบบไม่ลง GL ซ้ำ
- **รองรับภาษาอังกฤษ (`TH | EN`)**: เพิ่ม `client/src/utils/i18n.js`, ปุ่มสลับภาษา `TH | EN` บนแถบด้านบน และตัวเลือก `ภาษาเริ่มต้นของระบบ (app_language)` ในหน้าตั้งค่าบริษัท พร้อมแปลเมนูหลัก/ย่อยทั้งหมดและวันที่เป็นภาษาอังกฤษ
- **แยกหมวดเมนู PPIT Sale เป็น 10 หมวด**: แยก `2. ขายหน้าร้าน (POS)`, `5. คลังสินค้า & สต็อก` และ `8. ภาษี & ยื่นสรรพากร [Tax]` ออกเป็นหัวข้อหลักอิสระใน Sidebar และหน้า `เปิด-ปิดหัวข้อเมนู Sale`
- **Mobile & Tablet WebGUI (iOS / Android) ครบ 3 เฟส**: เพิ่ม PWA (`manifest.webmanifest`, `icon-app.svg`), Safe Area + กัน iOS auto-zoom + ปุ่มสัมผัส ≥44px + Full-screen modal sheets (`index.css`), Tablet Mini-Rail (`App.jsx`), Mobile Card Views (`SaleDocumentsPage`, `PurchasePage`, `ProductsPage`), Touch Quick POS (`QuickPosPage`), ถ่ายรูปบิลกล้องหลัง OCR (`PurchaseFormModal`) และปุ่มเปิด PDF เต็มหน้าจอบนมือถือ (`PdfViewerModal`)
- **ตัวเลือก Dropdown กลางเพิ่ม/ลบได้ทั้งระบบ**: เพิ่ม `server/masterOptions.js` (`GET/PUT /api/master-options`) และคอมโพเนนต์ `EditableSelect.jsx` เชื่อมใช้งานใน `SaleDocFormModal.jsx` (เงื่อนไขเอกสาร), `PurchasePage.jsx` (ธนาคาร), `FinanceAdvancedPage.jsx` (ธนาคาร/หมวดสินทรัพย์) และ `EmployeesPage.jsx` (ตำแหน่ง/แผนก)
- **ตัวเลือกสินค้าแบบ Dropdown เพิ่ม/ลบได้**: เปลี่ยน `ประเภท`, `หมวดหมู่`, `หน่วยนับ` และ `ยี่ห้อ (Brand)` ใน `ProductsPage.jsx` เป็น Dropdown พร้อมปุ่ม `+ เพิ่ม/ลบ` รายการ บันทึกถาวรผ่าน `GET/PUT /api/products/master-options`
- **AI Gen สเปคสินค้า & ประกัน**: เพิ่ม `server/productSpecAi.js`, `POST /api/products/ai-gen-spec` และปุ่ม `AI Gen สเปค (7-10 ข้อ + ประกัน)` ใน `ProductsPage.jsx` สำหรับค้นหาเว็บเจ้าของผลิตภัณฑ์ตาม Official Domain Allowlist และสรุปด้วย Local AI (รองรับสินค้าและบริการ/ซอฟต์แวร์, ระบุ `N/A` เมื่อไม่พบข้อมูลรับประกัน)
- **ล้างข้อมูลระบบ Sale**: เพิ่ม `sale_document_schedules` (`sale_documents`), `stock_transfers`/`stock_transfer_items`/`warehouse_stocks` (`inventory`) และ `accounting_form_records` (`accounting`) ใน `server/routes/adminOpsRoutes.js`

## 2026-12-15 · อัปเกรด Local AI (Multi-Model, OCR บัญชี, 3-Way Match และ AI ร่างรายการ QT)

- **Multi-Model & JSON Precision**: เพิ่มการตั้งค่า `ai_fast_model` ใน `UsersSettingsPage.jsx` และ `server/aiClient.js` สำหรับงานตอบโต้เร็ว (แชตผู้ช่วย/POS/e-GP) แยกจาก `ai_text_model` สำหรับงานวิเคราะห์/บัญชี พร้อมกำหนด `temperature: 0.05` เมื่อ `formatJson` เป็นจริง
- **AI OCR ลงบัญชี + 3-Way Match**: อัปเกรด `extractPurchaseBillWithAi` และ `POST /api/purchase/ai-ocr` ให้แนะนำรหัสผังบัญชี 5 หลักและอัตรา WHT (`0/1/2/3/5`) พร้อมส่งคืน `three_way_warnings` เทียบยอด PO และตรวจเลขผู้เสียภาษี 13 หลัก
- **RBAC AI Context & AI QT Draft**: เสริม `buildAiContext` ด้วยข้อมูล 5 สาขา/คลัง, งวดเช่า/งวดงานค้างออกบิล และจุดตรวจภาษี และเพิ่ม `POST /api/sale/ai-draft-qt-items` พร้อมปุ่ม `AI ร่างรายการ QT` ใน `SaleDocFormModal.jsx`

## 2026-12-15 · ระยะที่ 0: หลายสาขา, หลายคลัง, ตั้งยอดยกมา และขายสดหน้าร้าน (Quick POS)

- เพิ่มระบบสาขา (`branches`), คลังสินค้าแยกสาขา (`warehouses`, `warehouse_stocks`), โอนย้ายระหว่างคลัง (`stock_transfers`), หน้าตั้งยอดยกมาต้นปี (`OpeningBalancesPage`) และหน้าขายสดหน้าร้าน (`QuickPosPage`)

## 2026-12-15 · ปรับแถบข้างและจัดหน้าผังบัญชีใหม่ (PPIT Sale)

- เอาแถบสลับระบบ `Doc | Sale | e-GP` ออกจากแถบข้างและเปิด Scrollbar แนวตั้งเมื่อเมนูย่อยล้นจอ พร้อมลดแถบซ้อนและขยายผังบัญชีให้เต็มความกว้างใน `AccountingPage.jsx`

## 2026-12-15 · ป้องกันการออกเอกสาร, ลงบัญชี และเมนูซ้ำซ้อน (PPIT Sale)

- เพิ่มตัวกันแปลงเอกสารซ้ำ (`QT/SO` ที่มีงวดชำระ, `QT→SO`, `BL→IV/TX`, `IV→TX`, `PR→PO/WO`, `PO/WO→EXP`), ป้องกัน `autoPostSaleDocument` ลงบัญชี AR/รายได้ซ้ำระหว่าง `IV→TX`, แก้ dropdown `ออกต่อ ▾` และอัปเดตลิงก์ Flow Strip

## 2026-12-15 · ปรับปุ่มจัดการเอกสารให้มีข้อความชัดเจนและเชื่อมข้ามหมวด

- เปลี่ยนปุ่มไอคอนในคอลัมน์จัดการของ `SaleDocumentsPage.jsx`, `PurchasePage.jsx` และ `InventoryPage.jsx` เป็นปุ่มมีข้อความภาษาไทย + เมนู `จัดการ ▾` พร้อมลิงก์เชื่อมข้ามหน้าเอกสารต้นทาง-ปลายทาง

## 2026-12-15 · แยกเมนูย่อยหมวด 7 การตั้งค่าระบบ PPIT Sale

- แยกเมนูตั้งค่า PPIT Sale ออกเป็น 5 รายการย่อย (`ศูนย์แบบพิมพ์และฟอร์มเอกสาร`, `แบบพิมพ์เอกสาร Sale`, `เลขรันเอกสาร Sale`, `บัญชีรับเงิน & เงื่อนไขขาย`, `ล้างข้อมูลระบบ Sale`) และรองรับ `defaultSubTab` ใน `UsersSettingsPage.jsx`

## 2026-12-15 · แยกเมนูย่อยหมวด 2–5 ตามกระบวนการทำงาน (PPIT Sale)

- แยกเอกสารและงานย่อยในหมวด 2–5 เป็นเมนูเดี่ยวเรียงตามลำดับการทำงานจริง (`QT→SO→DO→IV→BL→TX→RC→CN→DN`, `PR→PO→WO→GR→คลัง→ISS`, `EXP→PV→50 ทวิ→ธนาคาร→สดย่อย→ทดรอง`, `COA→Journals→GL→สินทรัพย์→ภ.พ.30→RD→TB→งบการเงิน`) พร้อมอัปเดตลิงก์ศูนย์แบบพิมพ์และฟอร์มเอกสาร

## 2026-12-15 · เสนอราคาเช่าอุปกรณ์/Software รายเดือน และแบ่งงวดงาน (PPIT Sale)

- เพิ่มโหมดการเสนอราคา `rental_equipment` (แนะนำ WHT 5%), `rental_software` (แนะนำ WHT 3%) และ `milestone` พร้อมตาราง `sale_document_schedules`, การออกบิลรายงวด (`BL`/`IV`/`TX`/`RC`) และตารางงวดชำระในแบบพิมพ์ใบเสนอราคา/ใบสั่งขาย

## 2026-12-15 · แยกโฟลเดอร์ ppit-sale, ppit-egp และ ppit-doc

- ย้ายโค้ดเฉพาะของแต่ละระบบออกจาก `server/features/*` และ `client/src/features/*` ไปยัง `ppit-sale/`, `ppit-egp/` และ `ppit-doc/` ภายใต้ `D:\ppit-system` พร้อมอัปเดต import, Vite config, Tailwind `@source` และ `scripts/prepare-release.cjs`

## 2026-12-15 · รวม Next.js Hub เข้าสู่คลังโค้ดหลัก

- คัดลอกซอร์สโค้ด Next.js Hub จาก `D:\ppit-frontend` มาไว้ใน `hub/` ของ `D:\ppit-system` พร้อมอัปเดต `.gitignore` และ `scripts/prepare-release.cjs` เพื่อเตรียมอัปโหลดขึ้น GitHub ใหม่

## 2026-12-14 · ยืนยันการเผยแพร่ระบบงานทั้งสาม

- ยืนยัน listener และ HTTPS บน Production ครบทั้งสี่พอร์ต หน้าเข้าสู่ระบบกลางเปิดได้ และทางเข้าจากทั้งสามระบบส่งต่อไปที่ Hub เมื่อไม่มีเซสชัน

## 2026-12-14 · ให้ Nginx รับ HTTPS ในโหมดแยกพอร์ต

- ข้ามตัวรับ HTTPS เดิมของ Express เมื่อเปิดโหมดแยกพอร์ต เพื่อให้ Nginx เปิดพอร์ตสาธารณะได้แม้โฟลเดอร์ข้อมูลเดิมมี PFX

## 2026-12-14 · กู้บริการเดิมและแก้สิทธิ์โฟลเดอร์ Deploy

- แก้ขั้นตอนสลับระบบบนเซิร์ฟเวอร์ให้ตรวจการเข้าถึงโฟลเดอร์และสำรองด้วยบัญชีบริการก่อนหยุดระบบ พร้อมเก็บไฟล์รอบที่ล้มเหลวแยกไว้

## 2026-12-14 · สำรองข้อมูลและเตรียมสลับระบบจริง

- ตรวจสำเนาฐานออนไลน์และไฟล์แนบล่าสุด เตรียมสคริปต์สลับระบบและตรวจเส้นทาง HTTPS สาธารณะ บริการเดิมยังเปิดตามปกติระหว่างรอเครือข่ายและ sudo

## 2026-12-14 · ซ้อมติดตั้งบนเซิร์ฟเวอร์

- ตรวจการติดตั้งและ build บน Linux ผ่านชุดทดสอบฐานแยก 35/35 และซ้อมแยกฐานจากไฟล์สำรองล่าสุดโดยรักษาไฟล์ต้นทาง

## 2026-12-14 · ชุดติดตั้ง PPIT

- เพิ่มชุดติดตั้งที่รวม Next.js Hub, Express และ React พร้อม SHA-256, manifest/lockfile, ตัวติดตั้ง และแม่แบบ systemd/Nginx
- ย้ายการเขียนไฟล์แนบหนังสือรับ ค่าใช้จ่าย และสินค้าไปที่ uploads ส่วนกลางให้ตรงกับเส้นทางดาวน์โหลดและสำรอง เพิ่มการทดสอบแนบแล้วดาวน์โหลดหนังสือรับ
- อัปเดต PostCSS ของ Hub รวมถึง unzipper และ uuid ที่ใช้ผ่าน ExcelJS ในชุดติดตั้ง

## 2026-12-14 · ตรวจความพร้อมขึ้นระบบ

- ตรวจ Preview หลังล็อกอินและซ้อมอัปเกรดฐานทดสอบจากรุ่นก่อนเพิ่มตัวจัดผัง บันทึกข้อจำกัดของสคริปต์ deploy และ dependency ที่ยังขาดในชุดติดตั้ง

## 2026-12-14 · ตัวจัดผังหน้าพิมพ์ PPIT Sale

- เพิ่มตัวจัดผังแม่แบบ A4/A5 ให้ย้ายโลโก้และหัวข้อ จัดตำแหน่งซ้าย/ขวา/เต็มแถว ปรับความกว้างรวมและรายคอลัมน์ และดูตัวอย่างจากเอกสารที่บันทึกไว้
- บันทึกผังลงฐาน Sale และใช้กับการพิมพ์หรือบันทึก PDF สำหรับเอกสารธุรกรรมที่รองรับ

## 2026-12-14 · เข้าสู่ระบบที่ PPIT-System จุดเดียว

- เพิ่มหน้าล็อกอินกลางและเซสชันร่วมแบบ HttpOnly ยกเลิกทางล็อกอินโดยตรงของพอร์ตงานและคงการตรวจสิทธิ์รายระบบ

## 2026-12-14 · หน้าเข้าสู่ระบบแยกตามงาน

- เพิ่มหน้า Login เฉพาะระบบและปรับลิงก์จาก Hub เป็น /sale/login, /doc/login และ /egp/login
- ตรวจสิทธิ์รายระบบในทางเข้าด้วยรหัสผ่าน บัตร และ Passkey และป้องกันการใช้เซสชันข้ามพอร์ตโดยขาดสิทธิ์

## 2026-12-14 · กำหนดพอร์ตทั้งสี่ระบบ

- ย้าย PPIT-System ไปพอร์ต 3000 เพิ่ม PPIT_WORKSPACE_PORTS สำหรับทางเข้า Sale 3001, Doc 3002 และ e-GP 3003

## 2026-12-14 · บัญชีและสิทธิ์ของ PPIT-System

- เพิ่ม PPIT-System /access สำหรับผู้บริหารจัดการบัญชีพนักงานและสิทธิ์รายระบบ ใช้การตั้งค่าผู้ใช้เดิมของ PPIT Doc
- ตรวจสิทธิ์ workspace และฟังก์ชันผ่าน API ของทั้งสามระบบ เพิ่มสิทธิ์ e-GP และทางอ่านข้อมูลอ้างอิงสัญญาแบบจำกัดสำหรับ Sale

## 2026-12-14 · Preview ฐานแยกบน PC

- เพิ่ม PPIT_BIND_HOST เพื่อให้ Express preview รับเฉพาะ loopback และเพิ่มการตรวจล็อกอินของทั้งสาม workspace แบบเลือกใช้ในชุด local-stack

## 2026-12-14 · แยกฐานข้อมูล Sale, e-GP และ Doc

- เพิ่มโหมด PPIT_WORKSPACE_DB_DIR สำหรับ Express เดิมโดยแยกฐาน Doc, Sale และ e-GP พร้อมรักษารหัสอ้างอิงและ transaction ข้ามฐาน
- เพิ่มคำสั่งแยกจากฐานรวม การสำรอง/กู้คืนไฟล์รวม และชุดทดสอบข้ามฐาน แก้ชุดทดสอบ pagination ให้สร้างข้อมูลทดสอบเองบนฐานแยก

## 2026-12-14 · PPIT-System เป็นทางเข้าระบบเดิม

- ปรับ PPIT-System ให้เป็นทางเข้าของ PPIT Sale, PPIT e-GP และ PPIT Doc ที่พัฒนาไว้แล้ว ยกเลิกการให้บริการหน้าออกเอกสาร ตัวช่วย AI และ API คู่ค้าจากตัว Hub
- คงทางเข้า /sale/documents ด้วยการส่งต่อไปหน้าใบเสนอราคาของระบบเดิม และปรับชุดทดสอบ Hub ให้ตรวจลิงก์ทั้งสามระบบ

## 2026-12-14 · เชื่อมสามโครงการบน localhost

- กู้การติดตั้ง ppit-frontend และเพิ่ม PostCSS สำหรับ Tailwind ย้ายการเรียก Center Hub ไปฝั่งเซิร์ฟเวอร์ของ Next.js และแก้รูปแบบข้อความของ Sale AI ให้ตรงกับ API
- เพิ่มชุดทดสอบสามโครงการผ่าน node tests/run-isolated.js --local-stack ผล 4/4

## 2026-12-13 11:19 เวลาไทย · Deploy master d9f0d32

- ผ่าน build, npm test 32/32 และ tests/accountingPrint.test.js บนฐานแยก
- npm.cmd run deploy หยุดก่อนอัปโหลดที่ SSH connect (WinError 10013) ยังไม่ได้เปลี่ยน production หรือ restart
- ขั้นต่อไป รัน npm.cmd run deploy จาก C:\ppit-doc ในเครือข่ายที่อนุญาต SSH ถึง VM ตรวจ LOCAL_HEALTH และ public HTTP 200 แล้วตรวจเมนู 7 และตัวอย่าง PL โหมดเต็ม ยังไม่ยืนยันหน้าพิมพ์ครบทุกแบบ
- ปัญหา I-02 แก้แล้วในฐานนี้ ตัวนำเข้าอ่านชื่ออังกฤษและรักษาค่าเดิมเมื่อเว้นว่าง

- P3–P7 · เชื่อมเมนู 7 หน้าทำงาน ตัวแก้แถวและแบบขาย A4/A5 แล้ว npm.cmd run build:client ผ่าน ตรวจ P8 ชุดรวมและสิทธิ์ต่อ

- P3–P7 · เพิ่ม operationForms.js และ operationReports.js เชื่อม API กับฐานแยก ทดสอบ 49 ประเภทใหม่และ 50 แบบบัญชีผ่าน งานต่อไปเชื่อมเมนู ตัวแก้รายการ และตรวจ build

- 13 ธ.ค. 2569 · P2.3 ฐาน master 515e256 เพิ่มการทดสอบ PL ใน tests/accountingPrint.test.js ผ่านด้วย runner แยก รวมประวัติ สำเนาและ Excel ยังไม่ได้ยืนยัน Chrome โหมดเต็ม งานต่อไป P3–P7 ตามคำสั่งล่าสุด

## 13 ธันวาคม 2569

- CP-01 เพิ่มกติกาส่งต่องานใน AGENTS.md พร้อมแผน สถานะ จุดทำงานล่าสุด และแนวทางทดสอบใน docs ทดสอบบัญชีแบบแยกผ่าน
- P2.2 Git `52907a3` เพิ่มรายการแบบมาตรฐานสำรองในเว็บ แยกข้อผิดพลาดประวัติออกจากการโหลดแบบพิมพ์ และเพิ่มปุ่มโหลดซ้ำ ดูสถานะไฟล์ใน [CHECKPOINT](CHECKPOINT.md)
- ฐาน Git `9984efc` มีแบบขายที่เพิ่มและระบบเอกสารบัญชี 50 ประเภท พร้อมตัวอย่าง สำเนา และส่งออก Excel

เพิ่มรายการใหม่ไว้ด้านบน ระบุวันที่ รหัสงาน ผลกระทบ ผลทดสอบ และรหัส commit เมื่อมี
