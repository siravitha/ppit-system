# รายการงาน PPIT Sale

## 2026-12-17 13:35 เวลาไทย · เพิ่มฟังก์ชันเลือกหลายรายการ (Multi-Select & Bulk Actions) ครบทุกหน้าหลัก (`20261215-r28`)

- [x] สร้าง [BulkActionBar.jsx](../client/src/components/BulkActionBar.jsx) (`useBulkSelection`, `runBulkActions`, `exportRowsToCsv`)
- [x] เฟส 1 (PPIT Sale): เพิ่ม Multi-Select ใน `ProductsPage`, `SaleDocumentsPage`, `SaleOrdersPage`, `PurchasePage`, `InventoryPage`, `FinanceAdvancedPage` และ `EmployeesPage`
- [x] เฟส 2 (Approvals & PPIT Doc): เพิ่ม Multi-Select ใน `ApprovalsPage`, `IncomingPage`, `OutgoingPage` และ `ContractsPage`
- [x] ตรวจ `git diff --check -- client ppit-sale ppit-doc` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r28\ppit-release.tar.gz`

## 2026-12-17 08:18 เวลาไทย · แก้ไขเสียงพูดภาษาไทย AI Assistant ผ่าน `/api/ai/tts` (`20261215-r27`)

- [x] เพิ่ม `POST /api/ai/tts` (ส่ง `audio/mpeg` ภาษาไทย) ใน [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)
- [x] ปรับ `speakThai` ให้เล่นเสียงจาก `/api/ai/tts` ผ่าน HTML5 `Audio` ใน [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- server client` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r27\ppit-release.tar.gz`

## 2026-12-17 08:12 เวลาไทย · เพิ่ม Gemini AI API (ใส่ URL/Key/Model) และปรับเสียงพูดภาษาไทย (`20261215-r26`)

- [x] เพิ่มผู้ให้บริการ `gemini` (`ai_gemini_base_url`, `ai_gemini_api_key`, `ai_gemini_model`, `listGeminiModels`) และ System Prompt ภาษาไทยใน [aiClient.js](../server/aiClient.js) + [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)
- [x] เพิ่มช่องกรอก Gemini API URL / Key / Model และปุ่มทดสอบเชื่อมต่อใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] ปรับ `speakThai` และแสดงชื่อผู้ให้บริการ (`Gemini AI` / `MSI DGX`) ใน [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- server client` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r26\ppit-release.tar.gz`

## 2026-12-17 08:05 เวลาไทย · แยก PPIT Sale AI Assistant ให้อ่านเฉพาะข้อมูล Sale + อัปเดตหัวข้อใหม่ (`20261215-r25`)

- [x] แยก `buildAiContext`, `detectVoiceAction` และ `chatAssistantWithAi` ตาม `workspace` ใน [aiClient.js](../server/aiClient.js) และ [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)
- [x] ส่ง `workspace`, ซ่อนป้าย `RAG` ของสัญญา, แสดง `Sale Live DB` และอัปเดต `SALE_QUICK_PROMPT_DEFS` ใน [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- server client` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r25\ppit-release.tar.gz`

## 2026-12-17 00:12 เวลาไทย · ปรับช่อง "รูปแบบประกัน" ในสินค้าเป็น Dropdown เพิ่ม/ลบได้ (`20261215-r24`)

- [x] เพิ่ม `warranty_terms` ใน `DEFAULT_PRODUCT_MASTER_OPTIONS`, `loadProductMasterOptions` และ `PUT /api/products/master-options` ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js))
- [x] เปลี่ยนช่อง `รูปแบบประกัน` เป็น Dropdown + ปุ่ม `+ เพิ่ม/ลบ` ใน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- ppit-sale` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r24\ppit-release.tar.gz`

## 2026-12-16 23:18 เวลาไทย · เพิ่ม Request Pacer + Retry ป้องกัน DBD บล็อก (`20261215-r23`)

- [x] เพิ่ม `scheduleDbdRequest` Pacer และ Auto-Retry 1 ครั้งใน [dbdLookup.js](../server/dbdLookup.js) และปรับ `bulk-lookup-tax-id` เป็นลำดับทีละเลขใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) + [index.js](../server/index.js)
- [x] เพิ่มตัวเลือกหน่วงเวลา `1.0–3.0 วินาที/เลข`, Progress Bar เรียลไทม์, ปุ่ม `หยุดค้นหา` และปุ่ม `ลองค้นหาซ้ำ` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- server ppit-sale ppit-doc` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r23\ppit-release.tar.gz`

## 2026-12-16 23:06 เวลาไทย · เพิ่มคอลัมน์แสดงสาขาในตารางคู่ค้าและลูกค้า (`20261215-r22`)

- [x] เพิ่มคอลัมน์ **`สาขา`** ต่อจาก `ชื่อหน่วยงาน / บริษัท` และป้ายสาขาบน Mobile Card ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] ตรวจ `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r22\ppit-release.tar.gz`

## 2026-12-16 23:02 เวลาไทย · สืบค้นสาขาจากกรมสรรพากร (RD VAT) และ Pop-up เลือกสาขา (`20261215-r21`)

- [x] สร้าง [rdVatLookup.js](../server/rdVatLookup.js) และเชื่อมใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) + [index.js](../server/index.js)
- [x] เพิ่ม Branch Picker Pop-up (เด้งอัตโนมัติเมื่อมีหลายสาขา, กรองชื่อ/จังหวัด, ค้นหาเลขสาขาตรง, โหลดเพิ่มเติม และเลือกสาขาตอนนำเข้าหลายรายการ) ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- server ppit-sale ppit-doc` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r21\ppit-release.tar.gz`

## 2026-12-16 22:36 เวลาไทย · นำเข้าคู่ค้า/ลูกค้าหลายรายการด้วยเลขผู้เสียภาษี (DBD) (`20261215-r20`)

- [x] เพิ่ม `POST /api/sale/partners/bulk-lookup-tax-id` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ `POST /api/partners/bulk-lookup-tax-id` ใน [index.js](../server/index.js)
- [x] แทนที่ปุ่ม `คัดลอกจาก PPIT Doc` ด้วยปุ่ม **`นำเข้าเลขผู้เสียภาษี (DBD)`** และ Pop-up สรุปจำนวน + เลือก **`นำเข้าทั้งหมดนี้`** หรือ **`นำเข้าทีละรายการ`** ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- ppit-sale server ppit-doc` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r20\ppit-release.tar.gz`

## 2026-12-16 22:25 เวลาไทย · แก้ไขระบบสืบค้นและซิงก์ DBD ใน PPIT Sale Partners (`20261215-r19`)

- [x] แก้ไข `lookup-tax-id/:taxId`, `sync-dbd`, `search` และ `copy-from-doc` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)
- [x] เพิ่มการสลับรหัส `SGOV-` เป็น `SCUS-` อัตโนมัติหลังสืบค้น DBD ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] ตรวจ `node --check`, `git diff --check -- ppit-sale ppit-doc` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r19\ppit-release.tar.gz`

## 2026-12-16 22:18 เวลาไทย · เพิ่มฟังก์ชันเลือกและลบคู่ค้า/ลูกค้าหลายรายการ

- [x] เพิ่ม `POST /api/sale/partners/bulk-delete` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ `POST /api/partners/bulk-delete` ใน [index.js](../server/index.js)
- [x] เพิ่ม Checkbox เลือกรายการ, เลือกทั้งหมดในหน้า/ที่กรอง และปุ่มลบหลายรายการใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) (รองรับทั้ง Desktop Table และ Mobile Card)
- [x] ตรวจ `node --check`, `git diff --check -- ppit-sale server client ppit-doc` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r18\ppit-release.tar.gz`

## 2026-12-16 22:15 เวลาไทย · แยกฐานข้อมูลคู่ค้า & ลูกค้า PPIT Sale (`sale_partners`) ออกจาก PPIT Doc

- [x] เพิ่ม `sale_partners`, `sale_partner_contacts`, `sale_partner_aliases` และคอลัมน์ `sale_partner_id` ใน [db.js](../server/db.js) และ [workspaceDatabases.js](../server/workspaceDatabases.js)
- [x] สร้าง [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) (`/api/sale/partners*` + `copy-from-doc`) และลงทะเบียนใน [hardening.js](../server/hardening.js)
- [x] อัปเดต [flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js), [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js) และ [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) ให้ใช้/ล้าง `sale_partners` และ `sale_partner_id`
- [x] อัปเดต [centralData.js](../client/src/utils/centralData.js), [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx), [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx), [App.jsx](../client/src/App.jsx) และ Modal ทั้ง 4 ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx), [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx), [DeliveryOrderModal.jsx](../ppit-sale/client/components/DeliveryOrderModal.jsx), [GoodsReceiptModal.jsx](../ppit-sale/client/components/GoodsReceiptModal.jsx)) ให้รองรับ `scope="sale"`
- [x] ตรวจ `node --check` (9 ไฟล์ backend), `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r17\ppit-release.tar.gz`

## 2026-12-16 19:38 เวลาไทย · เพิ่มปุ่ม Factory Reset (ล้างทุกอย่างของ PPIT Sale) (`20261216-r31`)

- [x] เพิ่ม `sale_factory_reset` (บังคับ `RESET SALE`) ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) ล้างทั้ง 8 หมวดของ Sale + ตั้งค่าเฉพาะของ Sale
- [x] เพิ่มปุ่ม **`Factory Reset (ล้างทุกอย่างของ PPIT Sale)`** + ยืนยัน 2 ชั้นใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM (`20261216-r31`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261216-r31`

## 2026-12-16 19:34 เวลาไทย · ปรับปุ่ม Reset ข้อมูล PPIT Sale ทั้งหมด เฉพาะระบบ Sale (`20261216-r30`)

- [x] ปรับ `Reset ข้อมูล PPIT Sale ทั้งหมด` (`all_sale`) ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) และ [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) ให้ล้างเฉพาะ PPIT Sale ทั้ง 8 หมวด พร้อมยืนยัน 2 ชั้น
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261216-r30`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261216-r30`

## 2026-12-16 19:31 เวลาไทย · เพิ่มปุ่ม Reset ข้อมูลทั้งหมด (ทุกอย่างในระบบ) (`20261216-r29`)

- [x] เพิ่ม `factory_reset` (บังคับ `RESET ALL`) ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js)
- [x] เพิ่มปุ่ม **`Reset ข้อมูลทั้งหมด (ทุกอย่างในระบบ)`** + ยืนยัน 2 ชั้น (ติ๊กถูก + พิมพ์ `RESET ALL`) ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261216-r29`

## 2026-12-16 19:24 เวลาไทย · อัปเดตระบบล้างข้อมูล PPIT Sale ครบทุกหัวข้อ (`20261216-r27`)

- [x] เพิ่ม `project_cost_codes` ใน `projects` และหมวด `sale_branches_templates` (`branches`, `warehouses`, `print_templates` กำหนดเอง) ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js)
- [x] เพิ่ม `all_sale` ใน API และปุ่ม **`เลือกเฉพาะ PPIT Sale ทั้งหมด`** + **`ล้างข้อมูลระบบ Sale ทั้งหมด`** ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] อัปเดต [api.test.js](../tests/api.test.js) และรัน `vite build`, `next build`, `install-release.cjs --test` บน VM ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261216-r27`

## 2026-12-16 19:16 เวลาไทย · ระบบแจ้งเตือนและอนุมัติเอกสารผ่าน Telegram (`20261216-r26`)

- [x] สร้าง [telegramApprovalBot.js](../server/telegramApprovalBot.js) และเชื่อมกับ [notifier.js](../server/notifier.js) (Inline Keyboard `✅ อนุมัติ` / `❌ ส่งกลับแก้ไข` + `/pending`)
- [x] เชื่อมจุดส่งขออนุมัติและตัวจัดการอนุมัติสำหรับ `outgoing` (`PPIT Doc`), `sale` (`QT/SO`) และ `purchase` (`PR/PO/WO`)
- [x] เพิ่มตัวเลือก `telegram_approval_enabled` และ `telegram_approver_user_ids` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261216-r26`

## 2026-12-16 19:10 เวลาไทย · ตรวจสอบและปรับปรุง UI/UX ครบทุกหน้าและ Modal ทั้ง 3 ระบบ (`20261216-r25`)

- [x] ตรวจสอบและปรับ Layout & Overflow (`overflow-y-auto`, `overflow-x-auto`) ใน `PPIT Doc`, `PPIT Sale` และ `PPIT e-GP`
- [x] อัปเกรดการ์ด KPI เป็น `rounded-2xl border-l-4` และปรับคอลัมน์ตัวเลข 27 ไฟล์ + `EgpReportsPage` เป็น `font-mono tabular-nums` ชิดขวา
- [x] ปรับ Modal ชิดบน (`items-start`), เพิ่ม `sticky bottom-0` Save Footer + `disabled={saving}` ในฟอร์ม/Modal ยาว และ `print:hidden` ใน `ThaiDateInput`
- [x] รัน `npm.cmd --prefix client run build`, `next build` และ `install-release.cjs --test` บน VM ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261216-r25`

## 2026-12-16 14:15 เวลาไทย · เพิ่มหมวด 11. รายงานประจำ (รายวัน / รายสัปดาห์ / รายเดือน / รายปี)

- [x] เพิ่มตาราง `periodic_report_items` ใน [db.js](../server/db.js) และ [workspaceDatabases.js](../server/workspaceDatabases.js)
- [x] สร้าง [periodicReportRoutes.js](../ppit-sale/server/routes/periodicReportRoutes.js) (สรุปฐานะ, เปรียบเทียบงวด, ทะเบียนงานเช่า & รายงวด, CRUD เงินกู้/ลูกหนี้บุคคล และ Export Excel 3 ชีต)
- [x] สร้าง [PeriodicReportPage.jsx](../ppit-sale/client/pages/PeriodicReportPage.jsx) และเพิ่มหมวด **`11. รายงานประจำ`** ใน [App.jsx](../client/src/App.jsx), [centralData.js](../client/src/utils/centralData.js), [i18n.js](../client/src/utils/i18n.js)
- [x] รัน `npm.cmd --prefix client run build` (`1769 modules`, `4.21s`) และ `git diff --check` ผ่าน

## 2026-12-16 12:20 เวลาไทย · ปรับปรุงระบบรับชำระเงิน (บิลเดียว/หลายบิล + หัก ณ ที่จ่าย 1% หน่วยงานรัฐ)

- [x] อัปเดต `recomputeDocPaymentState` และเพิ่ม `POST /api/sale/payments/batch` + ตัวกรอง `unpaid_only` / `customer_name` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js)
- [x] เพิ่มช่องหัก ณ ที่จ่าย + ปุ่มลัด **`หน่วยงานรัฐ (1%)`** และโหมด **`ชำระบิลเดียว` / `ชำระหลายบิล`** ใน [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx)
- [x] เพิ่มช่องเลือกหลายบิลและปุ่ม `รับชำระรวม (N บิล)` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)
- [x] ตรวจ `node --check ppit-sale/server/routes/saleRoutes.js`, `npm.cmd --prefix client run build` (`1768 modules`, `4.55s`) และ `git diff --check` ผ่าน

## 2026-12-16 12:10 เวลาไทย · เพิ่มระบบแบ่งหน้า (Pagination) และ Scrollbar ให้ศูนย์รายงาน ERP และหน้าที่เกี่ยวข้องใน PPIT Sale

- [x] เพิ่ม `PaginationBar` (`1, 2, 3, 4...`) ครบทั้ง 6 แท็บและตารางย่อยทั้งหมดใน [ErpReportsPage.jsx](../ppit-sale/client/pages/ErpReportsPage.jsx)
- [x] เพิ่ม `PaginationBar` และ/หรือ `overflow-y-auto!` ใน [TaxReportsPage.jsx](../ppit-sale/client/pages/TaxReportsPage.jsx), [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx), [BranchWarehousePage.jsx](../ppit-sale/client/pages/BranchWarehousePage.jsx), [OpeningBalancesPage.jsx](../ppit-sale/client/pages/OpeningBalancesPage.jsx), [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) และ [SaleDashboardPage.jsx](../ppit-sale/client/pages/SaleDashboardPage.jsx)
- [x] รัน `npm.cmd --prefix client run build` (`1768 modules`, `4.73s`) และ `git diff --check` ผ่าน

## 2026-12-15 21:55 เวลาไทย · เพิ่มตั้งค่าข้อมูลบริษัท, Local AI, เปิด-ปิดหัวข้อเมนู ใน PPIT Sale และอัปเดตตัวล้างข้อมูล Sale

- [x] เพิ่มเมนู `ข้อมูลบริษัทที่ใช้งานระบบ` (`sale_settings_company`) และ `ตั้งค่า Local AI (DGX)` (`sale_settings_ai`) ใน [App.jsx](../client/src/App.jsx), [centralData.js](../client/src/utils/centralData.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] เพิ่มเมนูและหน้าตั้งค่า `เปิด-ปิดหัวข้อเมนู Sale` (`sale_settings_menus`, `sale_menu_visibility` ใน `server/index.js`) พร้อมกรองเมนูหัวข้อหลัก/ย่อยแบบเรียลไทม์ใน [App.jsx](../client/src/App.jsx)
- [x] อัปเดต `RESET_CATEGORY_META` และ `POST /api/admin/data-reset` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) เพิ่ม `sale_document_schedules`, `stock_transfers`, `stock_transfer_items`, `warehouse_stocks` และ `accounting_form_records`
- [x] เพิ่มปุ่ม `AI Gen สเปค (7-10 ข้อ + ประกัน)` ใน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) เชื่อม `POST /api/products/ai-gen-spec` และ [productSpecAi.js](../server/productSpecAi.js) (Official Domain Allowlist + Local AI + Warranty N/A fallback)
- [x] เปลี่ยน `ประเภท`, `หมวดหมู่`, `หน่วยนับ`, `ยี่ห้อ (Brand)` ใน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) เป็น Dropdown ที่เพิ่ม/ลบรายการได้ (`GET/PUT /api/products/master-options`)
- [x] สร้างระบบ Dropdown กลางเพิ่ม/ลบได้ ([masterOptions.js](../server/masterOptions.js) + [EditableSelect.jsx](../client/src/components/EditableSelect.jsx)) และเชื่อมใน `SaleDocFormModal.jsx`, `PurchasePage.jsx`, `FinanceAdvancedPage.jsx` และ `EmployeesPage.jsx`
- [x] ปรับ WebGUI มือถือ & แท็บเล็ต iOS/Android ทั้ง 3 เฟส (PWA, Safe Area, iOS 16px anti-zoom, Full-screen modals, Tablet Mini-Rail, Mobile Card Views, Touch POS, Rear-camera OCR, iOS PDF UX)
- [x] แยกเมนูแถบข้าง PPIT Sale และ `SALE_MENU_CATALOG` เป็น 10 หมวด (`POS`, `คลังสินค้า & สต็อก`, `ภาษี & ยื่นสรรพากร [Tax]`) ใน [App.jsx](../client/src/App.jsx) และ [centralData.js](../client/src/utils/centralData.js)
- [x] เพิ่มการตั้งค่าและปุ่มสลับภาษาระบบ `TH | EN` ([i18n.js](../client/src/utils/i18n.js), [App.jsx](../client/src/App.jsx), [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx), `app_language` ใน [server/index.js](../server/index.js))
- [x] พัฒนา `นำเข้าข้อมูลจาก FlowAccount` (`POST /api/sale/flowaccount/preview` และ `/import` + [FlowAccountImportPage.jsx](../ppit-sale/client/pages/FlowAccountImportPage.jsx)) รองรับสมุดรายวัน 5 เล่ม และรายงาน AR/AP ค้างชำระ
- [x] เพิ่มการรองรับ `.zip` คลัง PDF จาก FlowAccount (`readZipEntries`, คอลัมน์ `archive_pdf_path` ใน [db.js](../server/db.js), ปุ่ม `PDF เดิม` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx))
- [x] ตรวจ `node --check` ไฟล์เซิร์ฟเวอร์ที่แก้/เพิ่ม และ `git diff --check` ผ่าน (`client/node_modules` ยังไม่ได้ติดตั้งบนเครื่องนี้)

## 2026-12-15 19:00 เวลาไทย · อัปเกรด Local AI (Multi-Model, OCR ลงบัญชี, 3-Way Match, AI ร่าง QT)

- [x] แยก `ai_fast_model` (Chat/POS/e-GP) จาก `ai_text_model` (Reasoning/บัญชี) พร้อม `temperature: 0.05` สำหรับงาน JSON (`server/aiClient.js`, `client/src/pages/UsersSettingsPage.jsx`)
- [x] อัปเกรด `extractPurchaseBillWithAi` และ `POST /api/purchase/ai-ocr` แนะนำรหัสผังบัญชี 5 หลัก + อัตรา WHT + เตือน 3-Way Match และเลขผู้เสียภาษี (`server/aiClient.js`, `ppit-sale/server/routes/purchaseTaxRoutes.js`)
- [x] เสริม `buildAiContext` ด้วยข้อมูล 5 สาขา/คลังสินค้า, งวดเช่า/งวดงานค้างออกบิล และจุดตรวจปิดงวดภาษีตาม RBAC (`server/aiClient.js`)
- [x] เพิ่ม `POST /api/sale/ai-draft-qt-items` และปุ่ม `AI ร่างรายการ QT` ใน `SaleDocFormModal.jsx`
- [x] ตรวจ syntax (`node --check`) และ build (`npm.cmd --prefix client run build`: 1765 modules, 4.50s)

## 2026-12-15 18:35 เวลาไทย · ระยะที่ 0: หลายสาขา, หลายคลัง, ตั้งยอดยกมา, Quick POS

- เสร็จ · เพิ่มสคีมา `branches`, `warehouses`, `warehouse_stocks`, `stock_transfers` และ API จัดการสาขา/คลัง/โอนย้าย/ตั้งยอดยกมา/ขายสดหน้าร้าน
- เสร็จ · สร้างหน้า `BranchWarehousePage`, `OpeningBalancesPage`, `QuickPosPage` และเชื่อมเข้าเมนูซ้าย (`vite build` ผ่าน 1765 modules)
- ต่อไป · สร้างชุด Deploy ทดสอบบน VM (`install-release.cjs --test`) และต่อยอด Phase 0 ส่วนรวมวางบิล/รับชำระหลายใบฝั่งขาย + Phase 1 (เช็ครับ/จ่ายล่วงหน้า, ภ.ง.ด.3/53)

## 2026-12-15 17:34 เวลาไทย · ปรับแถบข้างและจัดหน้าผังบัญชีใหม่

- เสร็จ · เอาแถบสลับระบบ `Doc | Sale | e-GP` ออก และเพิ่ม Scrollbar แนวตั้งให้แถบเมนูด้านข้าง (`App.jsx`)
- เสร็จ · จัดหน้าผังบัญชี (`AccountingPage.jsx`) ใหม่ ลดแถบซ้อนและแสดงผังบัญชีเต็มความกว้างจนกว่าจะคลิกแก้ไข/สร้าง
- เสร็จ · `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules)

## 2026-12-15 17:25 เวลาไทย · ป้องกันการออกเอกสาร/ลงบัญชี/เมนูซ้ำซ้อน

- เสร็จ · เพิ่มตัวกันแปลงเอกสารซ้ำและกัน Auto-GL ลงบัญชีซ้ำ (`saleRoutes.js`, `purchaseTaxRoutes.js`, `accountingEngine.js`)
- เสร็จ · ปรับ UI ซ่อนปุ่มซ้ำซ้อน แก้ dropdown `ออกต่อ ▾` และอัปเดต Flow Strip / แถบมือถือให้ตรงเมนูใหม่
- เสร็จ · ตรวจ `node --check` และ `vite build` ผ่าน

## 2026-12-15 17:08 เวลาไทย · ปรับปุ่มจัดการเอกสารและเชื่อมโยงข้ามหมวด

- เสร็จ · เปลี่ยนปุ่มไอคอนล้วนในตารางเอกสาร (`SaleDocumentsPage`, `PurchasePage`, `InventoryPage`) เป็นปุ่มมีข้อความชัดเจน + เมนู `จัดการ ▾`
- เสร็จ · เชื่อมโยง `onNavigate` ข้ามหน้าเอกสารต้นทาง/ปลายทาง และรัน `vite build` ผ่าน

## 2026-12-15 16:57 เวลาไทย · แยกเมนูย่อยหมวด 7 การตั้งค่าระบบ PPIT Sale

- เสร็จ · แยกเมนูหมวด 7 เป็น 5 รายการชัดเจน (`ศูนย์แบบพิมพ์และฟอร์มเอกสาร`, `แบบพิมพ์เอกสาร Sale`, `เลขรันเอกสาร Sale`, `บัญชีรับเงิน & เงื่อนไขขาย`, `ล้างข้อมูลระบบ Sale`)
- เสร็จ · เพิ่ม `defaultSubTab` ใน `UsersSettingsPage.jsx` และรัน `vite build` ผ่าน

## 2026-12-15 16:52 เวลาไทย · แยกเมนูย่อยหมวด 2–5 และเรียงตาม Workflow

- เสร็จ · แยกเมนูเดี่ยวและเรียงลำดับหมวด 2–5 ใน `App.jsx` และ `centralData.js`
- เสร็จ · รองรับหน้าแยก `IV`, `BL`, `TX`, `RC`, `CN`, `DN`, `WO`, `ISS`, `50 ทวิ`, `Petty Cash`, `Cash Advance`, `GL`, `TB`, `RD` พร้อมลิงก์ใน `DocumentCenterPage.jsx`
- เสร็จ · `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules)

## 2026-12-15 16:08 เวลาไทย · อัปเกรดสคีมาฐานแยกบน Production (r4)

- เสร็จ · เพิ่ม `ensureSaleScheduleSchema('sale')` ใน `server/db.js`
- เสร็จ · Commit, `git push origin main` และสร้างชุดติดตั้ง `D:\PPIT-Deploy-20261215-r4\ppit-release.tar.gz`
- รออัปโหลดและสลับ release บน VM `10.188.120.149`

## 2026-12-15 15:46 เวลาไทย · แก้ ROOT_DIR ของ uploads (r3)

- เสร็จ · แก้ `ROOT_DIR` เป็น `../../..` ใน `incomingRoutes.js`, `productAdvancedRoutes.js` และ `purchaseTaxRoutes.js`
- เสร็จ · Commit, `git push origin main` และสร้างชุดติดตั้ง `D:\PPIT-Deploy-20261215-r3\ppit-release.tar.gz`
- รออัปโหลดและทดสอบ `install-release.cjs --test` บน VM `10.188.120.149`

## 2026-12-15 14:30 เวลาไทย · แก้ตารางแยกฐาน sale_document_schedules และชุด Deploy r2

- เสร็จ · เพิ่ม `sale_document_schedules` ใน `saleTables` ของ `server/workspaceDatabases.js`
- เสร็จ · Commit, `git push origin main` และสร้างชุดติดตั้ง `D:\PPIT-Deploy-20261215-r2\ppit-release.tar.gz`
- รออัปโหลดและทดสอบ `install-release.cjs --test` บน VM `10.188.120.149`

## 2026-12-15 14:25 เวลาไทย · Sync และ Deploy รอบ 2026-12-15

- เสร็จ · `git push origin main` ขึ้น GitHub (`ac749b4..0acf274`)
- เสร็จ · สร้างชุดติดตั้ง `D:\PPIT-Deploy-20261215\ppit-release.tar.gz` พร้อม `.sha256`
- ค้าง (ติดเครือข่าย SSH) · อัปโหลดและสลับรุ่นบน `10.188.120.149` ไม่สำเร็จ (`port 22: Connection timed out`) รอเชื่อมต่อเครือข่ายภายใน/VPN แล้วอัปโหลดซ้ำ

## 2026-12-15 11:45 เวลาไทย · เสนอราคาเช่าอุปกรณ์/Software รายเดือน และงวดงาน

- เสร็จ · เพิ่มสคีมา `sale_document_schedules` และการคำนวณแบบเช่ารายเดือน/งวดงานในฝั่งเซิร์ฟเวอร์และไคลเอนต์
- เสร็จ · เพิ่ม UI เลือกโหมดเช่าอุปกรณ์ (แนะนำ WHT 5%), เช่า Software (แนะนำ WHT 3%), แบ่งงวดงาน, ตารางงวดชำระ, ออกบิลรายงวด และแสดงตารางงวดในแบบพิมพ์
- เสร็จ · ตรวจ `node --check` และ `vite build` ผ่าน (รอทดสอบ API บนฐานจำลองด้วย Node.js >= 22.24.0 และ Deploy รอบถัดไป)

## 2026-12-15 10:58 เวลาไทย · จัดโครงสร้างโฟลเดอร์ตามระบบงาน

- เสร็จ · แยกโฟลเดอร์ `ppit-sale/`, `ppit-egp/` และ `ppit-doc/` (พร้อม `server/` และ `client/` ภายใน) อยู่ใน `D:\ppit-system` ร่วมกับ `hub/`
- เสร็จ · ปรับ import/require, `client/vite.config.js`, Tailwind `@source` และ `scripts/prepare-release.cjs` พร้อมตรวจ `vite build` และ `node --check` ผ่าน
- เสร็จ · รวมเป็น 1 commit สะอาดบนสาขา `main` พร้อมตั้ง remote และ push ขึ้น GitHub ใหม่

## 2026-12-15 10:55 เวลาไทย · รวมโค้ดขึ้น GitHub ใหม่

- เสร็จ · คัดลอกซอร์สโค้ด Next.js Hub จาก `D:\ppit-frontend` มาไว้ที่ `D:\ppit-system\hub` โดยคงโฟลเดอร์เดิมไว้และไม่รวมไฟล์ลับ/แคช
- เสร็จ · อัปเดต `.gitignore` และ `scripts/prepare-release.cjs` ให้รองรับ `hub/` ในคลังโค้ดเดียวกัน
- เสร็จ · ล้างประวัติ Git เดิมเป็น 1 commit สะอาดบน `main` พร้อมให้ตั้ง remote ใหม่และ push ขึ้น GitHub

## 2026-12-14 17:12 เวลาไทย · Production

- เสร็จ · สลับฐาน เปิด Hub กับ Workspaces และแก้พอร์ต HTTPS ชนกัน ตัวรับ HTTPS สาธารณะทำงานครบทั้งสี่พอร์ต
- เสร็จ · ตรวจหน้า Login กลาง 200, ระบบงานทั้งสามส่งต่อ 302 เข้าสู่ Hub และ API บัญชีตอบ 401 เมื่อไม่มีเซสชัน
- ค้าง · ยืนยัน SSO และสิทธิ์ด้วยบัญชีจริง ตรวจแบบพิมพ์บน Production และแก้ URL ตรวจเอกสารสาธารณะที่ Hub ตอบ 404

## 2026-12-14 · เตรียมสลับระบบจริง

- เสร็จ · ได้รับอนุญาตให้หยุดบริการ สำรองฐานออนไลน์และไฟล์แนบ ตรวจความครบถ้วนและเตรียมสคริปต์สลับพร้อมย้อนกลับก่อนเผยแพร่
- รอเครือข่ายและสิทธิ์ผู้ดูแล · เส้นทางสาธารณะ 3441, 3442 และ 3444 ยังเข้าไม่ถึง และ sudo ต้องยืนยันจากคอนโซล
- ตรวจหน้า eWeb ที่ผู้ใช้แจ้งแล้วว่าเข้าถึงได้ ค้างการแก้กฎ NAT เนื่องจากนโยบายเครื่องมือปฏิเสธการเปิดหน้า Admin ด้วยเบราว์เซอร์
- เสร็จ · ผู้ใช้สร้างกฎ DNAT และ Security Policy แล้ว ตรวจจาก IP สาธารณะถึง Sale 3441, Doc 3442 และ e-GP 3444 ครบ
- เสร็จ · กู้บริการเดิมหลังรอบแรกหยุดที่สิทธิ์โฟลเดอร์ ตรวจ HTTP 200 จาก URL สาธารณะแล้ว
- รอการรันสคริปต์รอบแก้ไขจากคอนโซล · SSH แบบไม่โต้ตอบยังใช้ sudo ไม่ได้

## 2026-12-14 · ตรวจการเข้าถึงเซิร์ฟเวอร์ก่อน Deploy

- เสร็จ · ยืนยัน SHA-256 ของชุดติดตั้งและการเข้าถึงปลายทาง SSH
- เสร็จ · เชื่อมต่อ SSH ติดตั้งชุดจริงในพื้นที่แยกและทดสอบบน Linux 35/35 ซ้อมแยกฐานจากไฟล์สำรองผ่านทั้งสามฐาน
- เสร็จ · ผู้ใช้อนุญาตให้เริ่มสลับแล้ว ติดตามสถานะล่าสุดในหัวข้อเตรียมสลับระบบจริง

## 2026-12-14 · ชุดติดตั้ง PPIT

- เสร็จ · จัดชุดรวม Hub และระบบงานพร้อม lockfile วิธีติดตั้ง แม่แบบ systemd/Nginx และวิธีสลับฐาน
- เสร็จ · แตกไฟล์ชุดส่งมอบและติดตั้งด้วย npm ci ตรวจฐานแยก 35/35 เซสชัน HTTPS 6/6 และ PDF A5 หลายหน้าจาก Chrome
- ขั้นตอนปลายทาง · ตั้งโดเมนและ TLS ตรวจ Linux systemd/Nginx แล้วสำรองและสลับฐานตาม [คู่มือ Deploy](DEPLOYMENT.md)

## 2026-12-14 · ตรวจความพร้อมขึ้นระบบ

- เสร็จ · ตรวจ Preview, เซสชันกลาง, ชุดทดสอบฐานแยก, การพิมพ์ PDF หลายหน้า และซ้อมอัปเกรดแม่แบบเดิมบนฐานทดสอบ
- เสร็จ · สร้าง Next.js จากการติดตั้งตาม lockfile ในโฟลเดอร์ทดสอบ และสร้าง React/Vite สำหรับระบบงาน
- รอการจัดชุด deploy ใหม่ · ชุดเดิมส่งเฉพาะ Express/React และใช้พอร์ตตรวจสุขภาพกับ lockfile คนละชุดกับที่ทดสอบ

## 2026-12-14 · ตัวจัดผังหน้าพิมพ์ PPIT Sale

- เสร็จ · เพิ่มตัวจัดลำดับหัวข้อ ตำแหน่ง ความกว้างตารางและคอลัมน์ พร้อมตัวอย่าง A4/A5 จากข้อมูลจริงหรือข้อมูลตัวอย่าง
- เสร็จ · ทดสอบฐานแยก 35/35 ฐานเดิม 34/34 เซสชันกลาง Preview 6/6 และตรวจการบันทึกผังกับ PDF ผ่าน Chrome
- เสร็จ · อัปเดต Preview บน PC ให้เปิดตัวจัดผังจากศูนย์แบบพิมพ์ได้

## 2026-12-14 · เข้าสู่ระบบที่ PPIT-System จุดเดียว

- เสร็จ · PPIT-System ล็อกอินครั้งเดียวและแสดงระบบตามสิทธิ์ Sale, Doc และ e-GP ใช้เซสชันจาก Hub
- เสร็จ · ทดสอบเข้าจากทุกพอร์ต ล็อกอินผู้บริหารและพนักงาน เปลี่ยนรหัสผ่าน ออกจากระบบ และตรวจคำขอต่าง origin

## 2026-12-14 · หน้าเข้าสู่ระบบแยกตามงาน

- เสร็จ · หน้าเข้าสู่ระบบของ Sale, Doc และ e-GP แยกเส้นทาง แบรนด์ และหน้าแรกตามพอร์ต
- เสร็จ · ตรวจสิทธิ์ของพอร์ตหลังยืนยันตัวตน ตรวจซ้ำเมื่อใช้เซสชัน และทดสอบบัญชีที่มีสิทธิ์ Sale อย่างเดียว

## 2026-12-14 · กำหนดพอร์ตทั้งสี่ระบบ

- เสร็จ · กำหนดพอร์ตและทางเข้าแยกครบสี่ระบบ ทดสอบพอร์ตตรง Hub การจัดการบัญชี และอ่าน API จากพอร์ตของแต่ละระบบ

## 2026-12-14 · บัญชีและสิทธิ์ของ PPIT-System

- เสร็จ · ทางเข้าจาก Hub และหน้าจัดการบัญชีสำหรับ Admin ใช้ฐานบัญชีรวมเดิม
- เสร็จ · แยกสิทธิ์รายระบบและฟังก์ชัน e-GP พร้อมทดสอบสร้างผู้ใช้ ปิดระบบ ปิดฟังก์ชัน และอ้างอิงสัญญาข้ามฐาน
- เสร็จ · เปิด Preview บนเครื่อง ทดสอบ 35/35 สำหรับ API และฐานแยก และ 7/7 สำหรับ Hub

## 2026-12-14 · Preview ฐานแยกบน PC

- เสร็จ · เปิดโหมดทดสอบ PC ที่ 3005 และ 3006 ใช้ข้อมูลจำลองและบัญชีทดสอบเฉพาะเครื่อง
- เสร็จ · ทดสอบลิงก์และล็อกอิน 6/6 และทดสอบงานข้ามฐาน 34/34

## 2026-12-14 · แยกฐานข้อมูล Sale, e-GP และ Doc

- เสร็จ · โหมดสามฐาน SQLite, คงข้อมูลอ้างอิงและ API เดิม, สำรองรวมและกู้คืน ตรวจชุดแบ่งฐานผ่าน 34/34
- เสร็จ · สร้างชุดฐานแยกจากข้อมูลในเครื่องแบบอ่านต้นทางอย่างเดียว จำนวนแถวตรงกันครบ 62 ตาราง ฐานต้นทางยังเป็นจุดอ้างอิงก่อนสลับ
- รอ · เปิดสิทธิ์ SSH ไปเครื่องจริง แล้วตรวจต้นทาง สำรอง และสลับตาม WORKSPACE_DATABASES.md

## 2026-12-14 · PPIT-System เป็นทางเข้าระบบเดิม

- เสร็จ · หน้า Hub แสดงทางเข้าทั้งสามระบบ /sale, /egp และ /doc ส่งต่อไปหน้าที่สอดคล้องกัน ส่วน /sale/documents ส่งต่อไป PPIT Sale เดิม
- เสร็จ · TypeScript ผ่าน ชุดทดสอบการเชื่อมต่อ 5/5 และเปิดหน้า Hub กับหน้าล็อกอินเดิมใน Chrome ได้ครบ

## 2026-12-14 · เชื่อมสามโครงการบน localhost

- เสร็จ · ติดตั้ง frontend ใหม่ ตรวจ next.cmd และ TypeScript สตาร์ท 3005 และตรวจ backend ทั้งสองพอร์ต
- เสร็จ · ปรับ app/sale/documents/page.tsx, app/api/partners/route.ts, AIDrawer.tsx และ PostCSS รัน node tests/run-isolated.js --local-stack ผ่าน 4/4
- ค้าง · ทดสอบออกเอกสารจนบันทึกสำเร็จในฐาน PostgreSQL ทดสอบแยก

## 2026-12-13 11:19 เวลาไทย · Deploy master d9f0d32

- ผ่าน build, npm test 32/32 และ tests/accountingPrint.test.js บนฐานแยก
- npm.cmd run deploy หยุดก่อนอัปโหลดที่ SSH connect (WinError 10013) ยังไม่ได้เปลี่ยน production หรือ restart
- ขั้นต่อไป รัน npm.cmd run deploy จาก C:\ppit-doc ในเครือข่ายที่อนุญาต SSH ถึง VM ตรวจ LOCAL_HEALTH และ public HTTP 200 แล้วตรวจเมนู 7 และตัวอย่าง PL โหมดเต็ม ยังไม่ยืนยันหน้าพิมพ์ครบทุกแบบ
- ปัญหา I-02 แก้แล้วในฐานนี้ ตัวนำเข้าอ่านชื่ออังกฤษและรักษาค่าเดิมเมื่อเว้นว่าง

- P3–P7 · เชื่อมเมนู 7 หน้าทำงาน ตัวแก้แถวและแบบขาย A4/A5 แล้ว npm.cmd run build:client ผ่าน ตรวจ P8 ชุดรวมและสิทธิ์ต่อ

- P3–P7 · เพิ่ม operationForms.js และ operationReports.js เชื่อม API กับฐานแยก ทดสอบ 49 ประเภทใหม่และ 50 แบบบัญชีผ่าน งานต่อไปเชื่อมเมนู ตัวแก้รายการ และตรวจ build

- 13 ธ.ค. 2569 · P2.3 ฐาน master 515e256 เพิ่มการทดสอบ PL ใน tests/accountingPrint.test.js ผ่านด้วย runner แยก รวมประวัติ สำเนาและ Excel ยังไม่ได้ยืนยัน Chrome โหมดเต็ม งานต่อไป P3–P7 ตามคำสั่งล่าสุด

อัปเดต 13 ธันวาคม 2569 ตามเวลาไทย ดู [จุดล่าสุด](CHECKPOINT.md) ก่อนเริ่ม

| งาน | สถานะ | หลักฐานหรือสิ่งที่ยังขาด |
|---|---|---|
| CP-01 เอกสารส่งต่องาน | จัดทำแล้ว | AGENTS.md และเอกสาร 7 ไฟล์ใน docs |
| P1 แบบเดิม 20 ประเภท | พัฒนาแล้ว | ข้อทดสอบแบบพิมพ์เดิมผ่านในรอบก่อน |
| P2.1 รายการบัญชี 50 ประเภท | ผ่านการทดสอบข้อมูล | ตรวจ 50 รหัสไม่ซ้ำและสร้างรายงานในฐานแยกได้ รวม JV ที่มีอยู่แล้ว |
| P2.2 แก้ช่องเลือกว่างและ 404 | อยู่ใน commit `52907a3` | รอบก่อน Chrome แสดงตัวอย่าง PL ในโหมดสำรองได้ ยังต้องตรวจโหมดเต็ม |
| P2.3 ตรวจระบบจริงหลังเปลี่ยนรุ่น | ค้าง | ตรวจรายการ ประวัติ ปุ่ม Excel และ PDF ตาม [วิธีทดสอบ](NEXT_SESSION.md) |
| P2.4 ตรวจรูปแบบเอกสาร | ค้าง | ยังไม่ได้ตรวจหน้าพิมพ์ครบ 50 แบบและรูปแบบภาษีทางการ |
| P3–P7 | ข้อเสนอ | สำรวจเมนู 1–4 แล้ว ยังไม่มีการพัฒนารอบใหม่ตามข้อเสนอ |
| P8 | ค้าง | แยกปัญหาชุดทดสอบผังบัญชีออกจากการทดสอบแบบพิมพ์ |

เมื่อปิดงานให้ระบุหลักฐานสั้น ๆ และเพิ่มบันทึกใน [ประวัติ](CHANGELOG.md)
