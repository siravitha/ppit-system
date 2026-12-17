# จุดทำงานล่าสุด

## 2026-12-17 13:35 เวลาไทย · เพิ่มฟังก์ชันเลือกหลายรายการ (Multi-Select & Bulk Actions) ครบทุกหน้าหลักทั้ง 2 เฟส (`20261215-r28`)

- **งานที่เสร็จ**:
  - **Shared Bulk Component** ([BulkActionBar.jsx](../client/src/components/BulkActionBar.jsx)): สร้าง `useBulkSelection`, `BulkActionBar`, `runBulkActions` และ `exportRowsToCsv`
  - **เฟส 1 — PPIT Sale (7 หน้าที่มีตาราง/การ์ดจัดการ)**:
    - [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx): เปิดใช้งาน / ปิดใช้งาน / ลบที่เลือก
    - [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx): ส่งออก CSV / ยกเลิก (Void) / ลบที่เลือก (คงระบบรับชำระรวมเดิมไว้ครบ)
    - [SaleOrdersPage.jsx](../ppit-sale/client/pages/SaleOrdersPage.jsx): ส่งขออนุมัติ / ยกเลิก (Void) / ลบที่เลือก
    - [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx): ส่งขออนุมัติ (PR/PO/WO) / ยกเลิก (Void) / ลบที่เลือก
    - [InventoryPage.jsx](../ppit-sale/client/pages/InventoryPage.jsx): ส่งออก CSV / ยกเลิก (Void) ในแท็บใบรับเข้า (GR) และใบส่งสินค้า (DO)
    - [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx): ลบสินทรัพย์ถาวรที่เลือก
    - [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx): ลบพนักงานที่เลือก (สิทธิ์แอดมิน)
    - *(หมายเหตุ: `PeriodicReportPage.jsx` เป็นหน้ารายงานอ่านอย่างเดียว จึงไม่ได้เพิ่มปุ่มลบ)*
  - **เฟส 2 — ระบบอนุมัติ & PPIT Doc (4 หน้า)**:
    - [ApprovalsPage.jsx](../ppit-doc/client/pages/ApprovalsPage.jsx): อนุมัติเอกสารที่เลือกพร้อมกันหลายรายการ (ยังคงตรวจ MFA/PIN/Passkey ตามนโยบาย)
    - [IncomingPage.jsx](../ppit-doc/client/pages/IncomingPage.jsx), [OutgoingPage.jsx](../ppit-doc/client/pages/OutgoingPage.jsx), [ContractsPage.jsx](../ppit-doc/client/pages/ContractsPage.jsx): ส่งออก CSV / ลบที่เลือก (สิทธิ์ `can_delete`)
- **การตรวจสอบ**:
  - `git diff --check -- client ppit-sale ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r28\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r28` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-17 08:18 เวลาไทย · แก้ไขเสียงพูดภาษาไทย AI Assistant ผ่าน `/api/ai/tts` (`20261215-r27`)

- **งานที่เสร็จ**:
  - **Server-side Thai TTS** ([scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)): เพิ่ม `POST /api/ai/tts` แปลงยอด `฿`, ล้าง Markdown, ขยายตัวย่อเอกสาร (`QT/SO/IV/PO/...`) เป็นคำไทย แล้วสร้างไฟล์เสียง `audio/mpeg` ภาษาไทย (`tl=th`) ส่งกลับให้เบราว์เซอร์เล่นได้ทันทีโดยไม่ง้อชุดเสียงภาษาไทยของ Windows/OS
  - **Audio Playback in Widget** ([AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)): ปรับ `speakThai()` ให้เรียก `/api/ai/tts` และเล่นผ่าน HTML5 `Audio` (คง `window.speechSynthesis` เป็น fallback หากเซิร์ฟเวอร์ออกเสียงไม่สำเร็จ) พร้อมหยุดเสียงเมื่อกดปิด/สลับโหมด
- **การตรวจสอบ**:
  - `node --check server/routes/scannerAndAiRoutes.js` และ `git diff --check -- server client` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r27\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r27` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-17 08:12 เวลาไทย · เพิ่ม Gemini AI API (ใส่ URL/Key/Model) และปรับเสียงพูดภาษาไทย (`20261215-r26`)

- **งานที่เสร็จ**:
  - **Gemini AI API Provider** ([aiClient.js](../server/aiClient.js), [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)): เพิ่มการสลับผู้ให้บริการ AI (`ollama` / `gemini`), รองรับ `ai_gemini_base_url`, `ai_gemini_api_key` (ไม่ส่ง key กลับหน้าเว็บ), `ai_gemini_model`, ฟังก์ชัน `listGeminiModels` สำหรับทดสอบเชื่อมต่อ และปรับ System Prompt ให้สื่อสารภาษาไทยเป็นธรรมชาติ
  - **AI Settings UI & Thai Speech** ([UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx), [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)): เพิ่มตัวเลือกผู้ให้บริการ AI พร้อมช่องกรอก Gemini API URL / API Key / โมเดล, ปุ่มทดสอบเชื่อมต่อ Gemini และปรับ `speakThai` ให้อ่านยอดเงิน `฿` เป็นคำว่า `บาท` + ขยายตัวย่อเอกสาร + เลือกเสียงภาษาไทย (`th-TH`)
- **การตรวจสอบ**:
  - `node --check server/aiClient.js`, `node --check server/routes/scannerAndAiRoutes.js` และ `git diff --check -- server client` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r26\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r26` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-17 08:05 เวลาไทย · แยกฐานข้อมูลและคำสั่งของ PPIT Sale AI Assistant ออกจากระบบอื่น (`20261215-r25`)

- **งานที่เสร็จ**:
  - **Workspace-Isolated AI Context** ([aiClient.js](../server/aiClient.js), [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)): เพิ่มพารามิเตอร์ `workspace` ให้ `chatAssistantWithAi`, `buildAiContext` และ `detectVoiceAction` โดยเมื่อใช้งานจาก **PPIT Sale** จะอ่านเฉพาะตารางใน `ppit-sale.db` (`products`, `sale_partners`, `sale_documents`, `purchase_documents`, `branches`, `warehouse_stocks`, `sale_document_schedules`, `bank_accounts`) และตัดข้อมูลสัญญา/RAG/หนังสือรับ-ส่งของ PPIT Doc ออกทั้งหมด
  - **Updated Sale Prompts & Badge** ([AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)): ส่ง `workspace: workspaceMode` ไป API, เปลี่ยนป้าย `RAG 1/1` เป็น `Sale Live DB`, อัปเดตคำทักทายประจำระบบ Sale และปรับปุ่มลัดหัวข้อใหม่ให้เป็นปัจจุบัน (สินค้าแยกประเภท/หมวดหมู่, ยอดขาย/AR, สต็อก, จัดซื้อ/AP, งวดเช่า/งวดงาน, อนุมัติ, คู่ค้า PPIT Sale และรายงานประจำ)
- **การตรวจสอบ**:
  - `node --check server/aiClient.js`, `node --check server/routes/scannerAndAiRoutes.js` และ `git diff --check -- server client` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r25\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r25` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-17 00:12 เวลาไทย · ปรับช่อง "รูปแบบประกัน" ในสินค้าเป็น Dropdown เพิ่ม/ลบได้ (`20261215-r24`)

- **งานที่เสร็จ**:
  - **Product Master Options** ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js), [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx)): เพิ่ม `warranty_terms` ใน `product_master_options` (`On-Site NBD`, `On-Site 24x7`, `Carry-in`, `Next Business Day (NBD)`, `Return to Bench (RTB)`, `Advance Replacement`, `Limited Lifetime`, `ไม่มีประกัน`) และเปลี่ยนช่อง `รูปแบบประกัน` ในฟอร์มสินค้าเป็น Dropdown พร้อมปุ่ม `+ เพิ่ม/ลบ`
- **การตรวจสอบ**:
  - `node --check ppit-sale/server/routes/productAdvancedRoutes.js` และ `git diff --check -- ppit-sale` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r24\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r24` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 23:18 เวลาไทย · เพิ่ม Request Pacer + Retry ป้องกัน DBD บล็อกเมื่อค้นหาหลายรายการ (`20261215-r23`)

- **งานที่เสร็จ**:
  - **DBD Global Pacer & Retry** ([dbdLookup.js](../server/dbdLookup.js), [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [index.js](../server/index.js)): เพิ่มคิวหน่วงเวลาอัตโนมัติ (`scheduleDbdRequest`, ค่าเริ่มต้น `1200ms`/คำขอ) + retry อัตโนมัติ 1 ครั้ง (หน่วง `2500ms`) เมื่อติด rate-limit/เครือข่าย และเปลี่ยน `bulk-lookup-tax-id` เป็นแบบทีละรายการตาม `delay_ms`
  - **Bulk Modal Pacing & Retry UI** ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)): เพิ่มตัวเลือก **`หน่วงเวลาต่อเลข (กัน DBD บล็อก)`** (`1.0 / 1.5 / 2.0 / 3.0 วินาที`), ค้นหาทีละเลขพร้อมแถบความคืบหน้าแบบเรียลไทม์, ปุ่ม **`หยุดค้นหา`**, และปุ่ม **`ลองค้นหาซ้ำเฉพาะที่เชื่อมต่อไม่ได้`**
- **การตรวจสอบ**:
  - `node --check` (`server/dbdLookup.js`, `ppit-sale/server/routes/salePartnerRoutes.js`, `server/index.js`) และ `git diff --check -- server ppit-sale ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r23\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r23` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 23:06 เวลาไทย · เพิ่มคอลัมน์แสดงสาขาในตารางคู่ค้าและลูกค้า (`20261215-r22`)

- **งานที่เสร็จ**:
  - **Branch Column** ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)): เพิ่มคอลัมน์ **`สาขา`** ต่อจาก **`ชื่อหน่วยงาน / บริษัท`** ในตาราง Desktop และแสดงป้ายสาขาในการ์ด Mobile (`สำนักงานใหญ่` เป็นป้ายสีเทา, สาขาย่อยเป็นป้ายสีม่วง-น้ำเงิน)
- **การตรวจสอบ**:
  - `git diff --check -- ppit-doc/client/pages/PartnersPage.jsx` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r22\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r22` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 23:02 เวลาไทย · สืบค้นสาขาจากกรมสรรพากร (RD VAT) และ Pop-up เลือกสาขา (`20261215-r21`)

- **งานที่เสร็จ**:
  - **RD VAT Branch Lookup** ([rdVatLookup.js](../server/rdVatLookup.js), [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [index.js](../server/index.js)): เพิ่มบริการสืบค้นสาขาจาก `rdws.rd.go.th/serviceRD3/vatserviceRD3.asmx` พร้อม cache 24 ชม., เชื่อมใน `lookup-tax-id/:taxId`, `bulk-lookup-tax-id` (`has_branches`), และเพิ่ม `GET /api/sale/partners/lookup-branches/:taxId` / `GET /api/partners/lookup-branches/:taxId` (รองรับโหลดทีละ 15 สาขาและค้นหาเจาะจงเลขสาขา)
  - **Branch Picker Pop-up** ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)): เด้ง Pop-up ให้เลือกสาขาอัตโนมัติเมื่อเลขผู้เสียภาษีมีมากกว่า 1 สาขา (พร้อมเติมรหัสสาขาและที่อยู่ของสาขานั้นให้ทันที), ปุ่ม `เลือกสาขาอื่น` ในฟอร์ม, ปุ่ม `เลือกสาขา` ใน Pop-up นำเข้าหลายเลข, และแก้ข้อความเตือนซ้ำใน Sale ให้แสดงฐาน PPIT Sale + ชื่อสาขา
- **การตรวจสอบ**:
  - `node --check` (`server/rdVatLookup.js`, `ppit-sale/server/routes/salePartnerRoutes.js`, `server/index.js`) และ `git diff --check -- server ppit-sale ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r21\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r21` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 22:36 เวลาไทย · นำเข้าคู่ค้า/ลูกค้าหลายรายการด้วยการค้นหาเลขผู้เสียภาษีจาก DBD (`20261215-r20`)

- **งานที่เสร็จ**:
  - **Backend Bulk DBD Lookup** ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [index.js](../server/index.js)): เพิ่ม `POST /api/sale/partners/bulk-lookup-tax-id` และ `POST /api/partners/bulk-lookup-tax-id` ค้นหาเลขผู้เสียภาษี 13 หลักสูงสุด 50 เลขต่อครั้ง (แบ่งชุดละ 3 รายการ), ตรวจซ้ำในฐานข้อมูล, และสรุปยอด `total`, `found_count`, `ready_count`, `existing_count`, `not_found_count`
  - **Frontend Modal** ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)): แทนที่ปุ่ม `คัดลอกจาก PPIT Doc` ด้วยปุ่ม **`นำเข้าเลขผู้เสียภาษี (DBD)`** พร้อมหน้าต่าง Pop-up แสดงการ์ดสรุปจำนวนตามผลการค้นหา และแถบถามผู้ใช้ว่าต้องการ **`นำเข้าทั้งหมดนี้ (N รายการ)`** หรือกด **`นำเข้า`** ทีละรายการ
- **การตรวจสอบ**:
  - `node --check ppit-sale/server/routes/salePartnerRoutes.js`, `node --check server/index.js`, และ `git diff --check -- ppit-sale server ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r20\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r20` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 22:25 เวลาไทย · แก้ไขระบบสืบค้นและซิงก์ DBD ใน PPIT Sale Partners (`20261215-r19`)

- **งานที่เสร็จ**:
  - **DBD Lookup & Sync** ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)): แก้ไข `GET /api/sale/partners/lookup-tax-id/:taxId` และ `POST /api/sale/partners/:id/sync-dbd` ให้ตรวจซ้ำใน `sale_partners` และกระจายโครงสร้างผลลัพธ์ `lookupDbdByTaxId` (`ok, found, data, meta, source, message, existing`) ให้ตรงกับฝั่ง Frontend (`PartnersPage.jsx`), รองรับพารามิเตอร์ `search` ใน `GET /api/sale/partners` และส่ง `inserted` ใน `POST /api/sale/partners/copy-from-doc`
  - **Auto Code Switch** ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)): รองรับการสลับรหัส `SGOV-` เป็น `SCUS-` อัตโนมัติเมื่อสืบค้น DBD แล้วพบว่าเป็นนิติบุคคลเอกชน
- **การตรวจสอบ**:
  - `node --check ppit-sale/server/routes/salePartnerRoutes.js` และ `git diff --check -- ppit-sale ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r19\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r19` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 22:18 เวลาไทย · เพิ่มฟังก์ชันเลือกและลบคู่ค้า/ลูกค้าหลายรายการ (`20261215-r18`)

- **งานที่เสร็จ**:
  - **Backend Bulk Delete** ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [index.js](../server/index.js)): เพิ่ม `POST /api/sale/partners/bulk-delete` (ล้าง `sale_partner_id` ที่อ้างอิงในเอกสาร/บัญชีแล้วลบ `sale_partners` ภายใน transaction) และ `POST /api/partners/bulk-delete` (ลบ `partners` ใน transaction พร้อมตรวจ FK error) โดยใช้สิทธิ์ `can_delete`
  - **Frontend Multi-Select** ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)): เพิ่มช่องทำเครื่องหมาย (Checkbox) ทั้งในตาราง Desktop (`เลือกทั้งหมดในหน้านี้`) และ Mobile Card View, แถบ Bulk Action Bar (`เลือกแล้ว N รายการ`, `เลือกทั้งหมดที่กรอง`, `ยกเลิกการเลือก`, ปุ่ม `ลบที่เลือก (N)`) พร้อมรีเฟรชจำนวนคงเหลืออัตโนมัติ
- **การตรวจสอบ**:
  - `node --check ppit-sale/server/routes/salePartnerRoutes.js`, `node --check server/index.js`, และ `git diff --check -- ppit-sale server client ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r18\ppit-release.tar.gz` (`sha256`: `ccdd6b9d6db8a1f0ce1c1e065c6c8b69a1b4349b970b03a3dcc6d77dd685acb0`)
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r18` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-16 22:15 เวลาไทย · แยกฐานข้อมูลคู่ค้าและลูกค้า PPIT Sale (`sale_partners`) ออกจาก PPIT Doc (`20261215-r17`)

- **งานที่เสร็จ**:
  - **Database & Workspace Split** ([workspaceDatabases.js](../server/workspaceDatabases.js), [db.js](../server/db.js)): เพิ่มตาราง `sale_partners`, `sale_partner_contacts`, `sale_partner_aliases` ใน `ppit-sale.db` (ทั้งโหมดแยกฐานและฐานเดียว) พร้อมคอลัมน์ `sale_partner_id` ในตารางเอกสารขาย/จัดซื้อ/รับส่งสินค้า/ใบสำคัญจ่าย/บัญชี (`sale_documents`, `purchase_documents`, `delivery_orders`, `goods_receipts`, `payment_vouchers`, `journal_lines`) และ `generateNextSalePartnerCode`
  - **Backend API** ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [hardening.js](../server/hardening.js)): สร้างชุด API `/api/sale/partners*` (CRUD, lookup เลขผู้เสียภาษี, sync DBD, ตรวจซ้ำ/รวมรายการ, สรุปยอด และ `POST /api/sale/partners/copy-from-doc` สำหรับคัดลอกรายการที่ยังไม่มีจาก `PPIT Doc`)
  - **Sale/Purchase/Inventory & FlowAccount Routes** ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js), [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js), [flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js), [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js)): บันทึกและอัปเดต `sale_partner_id` ในเอกสารขาย/จัดซื้อ/GR/DO, ย้ายการนำเข้า FlowAccount มาใช้ `sale_partners`/`sale_partner_id`, และเพิ่มการล้าง `sale_partners` ในหมวด `partners` ของตัวล้างข้อมูลระบบ (คง 15 หมวดหมู่เดิม)
  - **Frontend** ([centralData.js](../client/src/utils/centralData.js), [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx), [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx), [App.jsx](../client/src/App.jsx), [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx), [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx), [DeliveryOrderModal.jsx](../ppit-sale/client/components/DeliveryOrderModal.jsx), [GoodsReceiptModal.jsx](../ppit-sale/client/components/GoodsReceiptModal.jsx)): รองรับ `scope="sale"` แยกจาก `PPIT Doc`, แสดงป้าย `ฐานข้อมูลแยกเฉพาะ PPIT Sale` + ปุ่ม `คัดลอกจาก PPIT Doc`, และให้ Modal เอกสารขาย/จัดซื้อ/DO/GR บันทึก `sale_partner_id`
- **การตรวจสอบ**:
  - `node --check` ผ่านทั้ง 9 ไฟล์ฝั่งเซิร์ฟเวอร์ที่แก้ไข/เพิ่ม และ `git diff --check` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r17\ppit-release.tar.gz` (`sha256`: `a8edc1fff15fe2aa8e66477e722899c681a57f7982276829dcceb30e42f6bfb6`) เรียบร้อย (ยังไม่ได้ทดสอบ build/integration test บน VM ในรอบนี้เนื่องจาก `client/node_modules` อยู่บนเครื่องเซิร์ฟเวอร์)
- **ขั้นตอนต่อไป**: อัปโหลด `C:\PPIT-Deploy-20261215-r17\ppit-release.tar.gz` และ `.sha256` ขึ้น VM เพื่อรัน `install-release.cjs --test`

## 2026-12-16 19:38 เวลาไทย · เพิ่มปุ่ม `Factory Reset (ล้างทุกอย่างของ PPIT Sale)` (`20261216-r31`)

- **งานที่เสร็จ**:
  - เพิ่ม `targets: ['sale_factory_reset']` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) บังคับ `confirm === 'RESET SALE'` ล้างครบทั้ง 8 หมวดของ PPIT Sale + ล้างตั้งค่าเฉพาะของ Sale (`company_bank_accounts`, `sale_menu_visibility`, `product_master_options`, `system_master_options`) โดยไม่กระทบ PPIT Doc และ PPIT e-GP
  - เพิ่มปุ่ม **`Factory Reset (ล้างทุกอย่างของ PPIT Sale)`** คู่กับ `ล้างข้อมูลที่เลือก` และ `ล้างข้อมูล PPIT Sale ทั้งหมด` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) พร้อมยืนยัน 2 ชั้น (ติ๊กช่องยืนยัน + พิมพ์ `RESET SALE`)
  - อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` (`20261216-r31`) บน VM `10.188.120.149` ผ่าน **`36/36`** (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r31`

## 2026-12-16 19:34 เวลาไทย · ปรับปุ่ม `Reset ข้อมูล PPIT Sale ทั้งหมด` เฉพาะระบบ Sale (`20261216-r30`)

- **งานที่เสร็จ**:
  - ปรับ [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) ให้ปุ่ม **`Reset ข้อมูล PPIT Sale ทั้งหมด`** (`all_sale`) ล้างเฉพาะข้อมูลของระบบ **PPIT Sale** ทั้ง 8 หมวด (ไม่กระทบ PPIT Doc และ PPIT e-GP) พร้อมระบบยืนยัน 2 ชั้น (ติ๊กช่องยืนยัน + พิมพ์ `RESET`)
  - เคลียร์โฟลเดอร์ Staging เก่าบน VM (`~3.3 GB`) และรัน `install-release.cjs --test` (`20261216-r30`) บน VM `10.188.120.149` ผ่าน **`36/36`** (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r30`

## 2026-12-16 19:31 เวลาไทย · เพิ่มปุ่ม `Reset ข้อมูลทั้งหมด (ทุกอย่างในระบบ)` พร้อมยืนยัน 2 ชั้น (`20261216-r29`)

- **งานที่เสร็จ**:
  - เพิ่ม `targets: ['factory_reset']` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) ที่บังคับ `confirm === 'RESET ALL'` และล้างครบทั้ง 16 หมวดหมู่ (ทั้ง PPIT Doc, PPIT Sale, PPIT e-GP, คู่ค้า, พนักงาน, สาขา/คลัง, AI Embeddings และ Audit Log) โดยยังคงสร้าง `pre-reset_*.db` และเก็บบัญชีผู้ใช้, ผังบัญชีหลัก, แบบพิมพ์ A4 มาตรฐาน และ `สัญญาจริง/` ไว้
  - เพิ่มปุ่ม **`Reset ข้อมูลทั้งหมด (ทุกอย่างในระบบ)`** ในหน้าล้างข้อมูลทั้งฝั่ง PPIT Sale และ PPIT Doc ของ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) พร้อมระบบยืนยัน 2 ชั้น (ติ๊กช่องยืนยัน + พิมพ์ `RESET ALL`)
  - อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` (`20261216-r29`) บน VM `10.188.120.149` ผ่าน **`36/36`** (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r29`

## 2026-12-16 19:26 เวลาไทย · รวม `products` ในหน้าล้างข้อมูล PPIT Sale (`20261216-r28`)

- **งานที่เสร็จ**:
  - แก้ไขตัวกรอง `saleCategories` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) ให้รวม `products` (`ทะเบียนสินค้า บริการ & ชุด BOQ`) เป็นครบ **8 หัวข้อ** ในหน้า `พื้นที่ล้างข้อมูล PPIT Sale`
  - Build และรัน `install-release.cjs --test` (`20261216-r28`) บน VM `10.188.120.149` ผ่าน **`36/36`** (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r28`

## 2026-12-16 19:24 เวลาไทย · อัปเดตระบบล้างข้อมูล PPIT Sale ครบทุกหัวข้อ (`20261216-r27`)

- **งานที่เสร็จ**:
  - อัปเดต [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) เพิ่ม `project_cost_codes` ในหมวด `projects`, เพิ่มหมวดที่ 16 `sale_branches_templates` (`branches`, `warehouses`, `print_templates` เฉพาะแบบพิมพ์กำหนดเอง `is_default = 0` เพื่อคงแบบพิมพ์ A4 มาตรฐานไว้), และเพิ่ม `targets: ['all_sale']` สำหรับล้างเฉพาะระบบ PPIT Sale ทั้งหมด
  - อัปเดต [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) เพิ่มปุ่มลัด **`เลือกเฉพาะ PPIT Sale ทั้งหมด`** และปุ่ม **`ล้างข้อมูลระบบ Sale ทั้งหมด`** ในหน้าจัดการล้างข้อมูล
  - อัปเดต [api.test.js](../tests/api.test.js) ทดสอบหมวดที่ 16 และ `all_sale` ครบถ้วน และรัน `install-release.cjs --test` (`20261216-r27`) บน VM `10.188.120.149` ผ่าน **`36/36`** (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r27`

## 2026-12-16 19:16 เวลาไทย · ระบบแจ้งเตือนและอนุมัติเอกสารผ่าน Telegram (`20261216-r26`)

- **งานที่เสร็จ**:
  - สร้าง [telegramApprovalBot.js](../server/telegramApprovalBot.js) สำหรับส่งแจ้งเตือนพร้อมปุ่ม **Inline Keyboard (`✅ อนุมัติ` / `❌ ส่งกลับแก้ไข` / `🔗 เปิดดูในระบบ`)** และ Long Polling (`getUpdates` + คำสั่ง `/pending`) เพื่อกดอนุมัติหรือส่งกลับแก้ไขได้ทันทีจาก Telegram
  - เชื่อม [notifier.js](../server/notifier.js), [outgoingSecurityRoutes.js](../ppit-doc/server/routes/outgoingSecurityRoutes.js), [phase5Routes.js](../ppit-sale/server/routes/phase5Routes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) และ [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js) ให้แจ้งเตือนเข้า Telegram ทันทีเมื่อส่งขออนุมัติหรือบันทึกสถานะ `รออนุมัติ` ครบทั้ง **หนังสือส่งออก (PPIT Doc)**, **เอกสารขาย (QT/SO)** และ **เอกสารจัดซื้อ/จ้างเหมา (PR/PO/WO)**
  - เพิ่มการตั้งค่า `telegram_approval_enabled` และ `telegram_approver_user_ids` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
  - ตรวจ `node --check`, `npm.cmd --prefix client run build` (`1769 modules`, `4.47s`) และรัน `install-release.cjs --test` (`20261216-r26`) บน VM `10.188.120.149` ผ่าน **`36/36`** (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r26` แล้วทดสอบส่งขออนุมัติและกดอนุมัติผ่าน Telegram

## 2026-12-16 19:08 เวลาไทย · ปรับ UI/UX ครบทุกหน้าและ Modal ทั้ง 3 ระบบ (`20261216-r25`)

- **งานที่เสร็จ**:
  - ตรวจสอบและปรับปรุง UI/UX ครบทุกหน้าและ Modal ใน `PPIT Doc`, `PPIT Sale` (ครบ 11 หมวด), และ `PPIT e-GP` ตามมาตรฐาน `ui-ux-pro-max` + `ppit-ui-design`:
    - Layout & Overflow: แทนที่ `md:overflow-hidden` ด้วย `overflow-y-auto` (`ApprovalsPage`, `AlertsPage`, `DashboardPage`, `UsersSettingsPage`) และเพิ่ม `overflow-x-auto` ให้ตารางกว้างทุกจุด (`SaleDocumentsPage`, `PurchasePage`, `StockIssueModal`, `PeriodicReportPage`, `PrintTemplatesManager`, `PurchaseGrPrintModal`, `EgpFeedPage`, `EgpReportsPage`, `UsersSettingsPage`)
    - Hierarchy & Numbers: อัปเกรดการ์ด KPI เป็น `rounded-2xl border-l-4` (`SaleDocumentsPage`, `PurchasePage`, `InventoryPage`, `TaxReportsPage`, `SaleOrdersPage`, `ProductsPage`, `AlertsPage`) และปรับตัวเลขเงิน/จำนวนในตาราง 27 ไฟล์เป็น `font-mono tabular-nums` ชิดขวา
    - Forms & Modals: ปรับ Modal ชิดบน `items-start` (`ErpReportsPage`), เพิ่ม `sticky bottom-0` ให้ฟอร์มยาว (`PurchaseFormModal`, `GoodsReceiptModal`, `DeliveryOrderModal`, `StockIssueModal`, `SalePaymentModal`, `ProductsPage`, `PurchasePage`, `UsersSettingsPage`) และเพิ่ม `disabled={saving}` กันกดซ้ำ
    - Print: เพิ่ม `print:hidden` ให้ปฏิทินลอย (`ThaiDateInput`)
  - Build & Deploy Prep (`20261216-r25`): `npm --prefix client run build` (`vite build` 1769 modules), `next build`, และ `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r25`

## 2026-12-16 18:55 เวลาไทย · ปรับ UI/UX ตามแนวทาง ui-ux-pro-max + ppit-ui-design

- **งานที่เสร็จ**:
  1. **Dashboard ([SaleDashboardPage.jsx](../ppit-sale/client/pages/SaleDashboardPage.jsx))**: จัดวางปุ่มศูนย์แบบพิมพ์ให้เป็นระเบียบคู่แถบ CTA ด้านขวา และเพิ่มแถบสีเน้นขอบซ้าย + เงาเมื่อ hover บนการ์ด KPI 4 ใบเพื่อให้อ่านเร็วใน 5 วินาที
  2. **ฟอร์มเอกสารขาย ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx))**: ปรับแถบปุ่มบันทึกด้านล่างเป็น `sticky bottom-0` พร้อมแสดงยอดรวมทั้งสิ้นและยอดรับสุทธิให้เห็นตลอดเวลาโดยไม่ต้องเลื่อนหา
  3. **รายงานประจำ ([PeriodicReportPage.jsx](../ppit-sale/client/pages/PeriodicReportPage.jsx))**: ปรับการ์ด KPI 4 ใบให้มีขอบซ้ายสีตามหมวดหมู่และ `tabular-nums`
  4. **ตั้งค่าองค์กร & เมนู ([UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx))**: เพิ่ม `sticky bottom-0` ให้ปุ่มบันทึกข้อมูลบริษัท และ `sticky top-0` ให้แถบปุ่มบันทึกหน้าเปิด-ปิดหัวข้อเมนู
- **การตรวจสอบ**: `npm.cmd --prefix client run build` (`1769 modules`, `4.71s`), `C:\PPIT-Deploy-20261216-r24\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7570.95ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r24` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 18:45 เวลาไทย · จัดทำคู่มือการใช้งานระบบฉบับสมบูรณ์ (User Manual HTML + Markdown)

- **งานที่เสร็จ**:
  1. สร้าง [USER_MANUAL.md](USER_MANUAL.md) และ [USER_MANUAL.html](USER_MANUAL.html) ครอบคลุมทั้ง 3 ระบบ (`PPIT Doc`, `PPIT Sale ครบ 11 หมวด` และ `PPIT e-GP`) พร้อมสารบัญค้นหา, ผังขั้นตอนการทำงาน (AR/PO), คำแนะนำฟังก์ชันล่าสุด และรองรับการเปิดผ่านเบราว์เซอร์เพื่อพิมพ์/บันทึกเป็น PDF ขนาด A4

## 2026-12-16 18:40 เวลาไทย · อัปเดตข้อมูลและซิงก์แบบเรียลไทม์ในหมวด 1. ภาพรวม & รายงาน

- **งานที่เสร็จ**:
  1. **Backend**: ปรับ `GET /api/sale/dashboard` ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js)) และ `buildArApAgingData` ([accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js)) ให้ตัด `[CONSOLIDATED_BL]` และ `TX` ที่แปลงจาก `IV` ออก เพื่อไม่ให้นับยอดขายและลูกหนี้ซ้ำกับ `IV` ต้นทาง
  2. **Frontend**: เพิ่ม `subscribeCentralUpdate('SALE_DOCS', ...)` ใน [ErpReportsPage.jsx](../ppit-sale/client/pages/ErpReportsPage.jsx) (Aging / Costing / Milestone & Retention / ยอดขาย / จัดซื้อ / คลัง / กระแสเงินสด), [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) (กำไรขาดทุนรายสัญญา / GL / งบการเงิน) และ [ApprovalsPage.jsx](../ppit-doc/client/pages/ApprovalsPage.jsx) (อนุมัติเอกสาร) ให้รีเฟรชข้อมูลเป็นปัจจุบันอัตโนมัติ
- **การตรวจสอบ**: `node --check ppit-sale/server/routes/saleRoutes.js`, `node --check ppit-sale/server/routes/accountingRoutes.js`, `npm.cmd --prefix client run build` (`1769 modules`, `4.30s`), `C:\PPIT-Deploy-20261216-r23\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7617.81ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r23` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 18:35 เวลาไทย · เชื่อมบัญชีธนาคารบริษัทกับหน้า "บัญชีธนาคาร & กระทบยอด" แบบ 2 ทาง

- **งานที่เสร็จ**:
  1. เพิ่ม `syncCompanySettingsToBankAccounts()` ใน `GET /api/finance/bank-accounts` ([financeAdvancedRoutes.js](../ppit-sale/server/routes/financeAdvancedRoutes.js)) เพื่อนำเข้าบัญชีธนาคารจาก `settings.company_bank_accounts` (และ `company_bank_*` เดิม) เข้า `bank_accounts` อัตโนมัติทันทีที่เปิดหน้า `บัญชีธนาคาร & กระทบยอด`
  2. อัปเดต `POST /api/finance/bank-accounts` ให้ซิงก์บัญชีที่สร้างใหม่กลับเข้า `settings.company_bank_accounts` ด้วย
- **การตรวจสอบ**: `node --check ppit-sale/server/routes/financeAdvancedRoutes.js` ผ่าน; อัปโหลด `C:\PPIT-Deploy-20261216-r22\ppit-release.tar.gz` ขึ้น VM (`sha256sum -c`: `OK`) แต่รัน `install-release.cjs --test` ติด `ENOSPC` (พื้นที่ดิสก์ `/` เหลือ `338M` / `99%`)
- **งานค้าง**: รอผู้ใช้ล้าง release เก่าบน VM (`sudo`) แล้วรัน `install-release.cjs --test` สำหรับ `r22`

## 2026-12-16 18:28 เวลาไทย · แก้ปัญหาเนื้อหาล้นขอบล่างในหน้าเปิด-ปิดหัวข้อเมนู / ล้างข้อมูล / บัญชีรับเงิน

- **งานที่เสร็จ**:
  1. เพิ่ม `flex-1 min-h-0 overflow-y-auto` ให้แท็บ `เปิด-ปิดหัวข้อเมนู` (`menus`), `ล้างข้อมูล` (`data_reset`) และ `บัญชีรับเงิน & เงื่อนไขขาย` (`sale_bank`) ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) เพื่อให้มีสกอร์บาร์เลื่อนดูรายการหมวด 5–11 ด้านล่างได้ครบถ้วนโดยไม่ถูก `.card-fit-hd` ตัดขอบ
- **การตรวจสอบ**: `npm.cmd --prefix client run build` (`1769 modules`, `4.36s`), `C:\PPIT-Deploy-20261216-r21\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7500.35ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r21` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 18:25 เวลาไทย · อัปเดตตัวล้างข้อมูลระบบ Sale ให้ครอบคลุมตารางล่าสุด

- **งานที่เสร็จ**:
  1. เพิ่ม `periodic_report_items` (รายการเงินกู้/ลูกหนี้บุคคล/รอวางบิลในหมวด `11. รายงานประจำ`) เข้าในหมวด `finance` ของ `RESET_CATEGORY_META` และ `POST /api/admin/data-reset` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js)
  2. เพิ่มการลบ `stock_transfer_items` และ `warehouse_stocks` ก่อนลบ `products` ในหมวด `products` เพื่อไม่ให้ติด FK error เมื่อล้างเฉพาะทะเบียนสินค้า
- **การตรวจสอบ**: `node --check server/routes/adminOpsRoutes.js`, `C:\PPIT-Deploy-20261216-r20\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7646.11ms` รวมถึงข้อ `27. System Data Reset`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r20` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 18:20 เวลาไทย · รองรับบัญชีธนาคารหลายบัญชีในข้อมูลบริษัทและเชื่อมใช้งานทั่วระบบ

- **งานที่เสร็จ**:
  1. เพิ่มคีย์ `company_bank_accounts` ใน [db.js](../server/db.js) และ [index.js](../server/index.js) (`PUT /api/settings` ซิงก์บัญชีธนาคารเข้า `bank_accounts` อัตโนมัติสำหรับเมนูกระทบยอด, จ่ายชำระ, รายงานประจำ และ Cashflow) พร้อม helper `parseCompanyBankAccounts` ใน [centralData.js](../client/src/utils/centralData.js)
  2. อัปเกรด [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) ให้เพิ่ม/แก้ไข/ลบ **หลายบัญชีธนาคาร** และเลือก **`บัญชีหลัก`** ได้ในหน้า `ข้อมูลบริษัทที่ใช้งานระบบ` (ซิงก์กับ `company_bank_*` เดิมอัตโนมัติ)
  3. เชื่อมใช้งานในหน้าพิมพ์เอกสารขาย [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) (เลือกแสดงบัญชีหลัก, เลือกเฉพาะบัญชี, หรือแสดงทุกบัญชีบน A4 พร้อม QR พร้อมเพย์ตามบัญชีที่เลือก) และหน้าบันทึกการรับชำระ [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx) (Dropdown เลือกบัญชีรับเงินของบริษัทได้ใน 1 คลิก)
- **การตรวจสอบ**: `node --check server/index.js`, `node --check server/db.js`, `npm.cmd --prefix client run build` (`1769 modules`, `4.34s`), `C:\PPIT-Deploy-20261216-r19\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7585.14ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r19` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 18:15 เวลาไทย · เพิ่มหัวข้อบัญชีธนาคารในหน้า "ข้อมูลบริษัทที่ใช้งานระบบ"

- **งานที่เสร็จ**:
  1. เพิ่มส่วน **`บัญชีธนาคาร (สำหรับรับเงิน & แสดงบนเอกสารขาย / QR พร้อมเพย์)`** (`ธนาคาร`, `สาขาธนาคาร`, `เลขที่บัญชี`, `ชื่อบัญชี`, `รหัสพร้อมเพย์`) ลงในแท็บ `ข้อมูลบริษัทที่ใช้งานระบบ` (`orgSubTab === 'company'`) ของ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) โดยเชื่อมกับ `settings.company_bank_*` และ `company_promptpay_id` ชุดเดียวกับระบบพิมพ์เอกสารและแท็บ `บัญชีรับเงิน & เงื่อนไขขาย`
- **การตรวจสอบ**: `npm.cmd --prefix client run build` (`1769 modules`, `4.38s`), `C:\PPIT-Deploy-20261216-r18\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7557.92ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r18` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 16:55 เวลาไทย · ปรับปรุงการค้นหาสินค้าในฟอร์มเอกสารขายให้ค้นหาอัตโนมัติและกดคีย์บอร์ดได้ทันที

- **งานที่เสร็จ**:
  1. ปรับ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้พิมพ์ค้นหาสินค้าได้ทันทีจากทั้งช่อง `รหัส/SKU` และช่อง `รายการสินค้า/บริการ` (เด้งรายการแนะนำอัตโนมัติโดยไม่ต้องกดปุ่ม `คลังสินค้า` ก่อน)
  2. รองรับการค้นหาหลายคำสลับลำดับ (เช่น `hp 107`), การกรองตามหมวดหมู่สินค้า, การเลื่อนเลือกด้วยคีย์บอร์ด (`↑`/`↓`), กด `Enter` เพื่อเลือกสินค้า (หรือจับคู่รหัส/บาร์โค้ดตรงตัวทันทีในช่อง `รหัส/SKU`) และ `Esc` เพื่อปิด
  3. แสดงป้ายสต็อกคงเหลือ (`คงเหลือ X ชิ้น` / `บริการ`) และยี่ห้อ/รุ่นในรายการแนะนำเพื่อให้ตัดสินใจเลือกได้รวดเร็ว
- **การตรวจสอบ**: `npm.cmd --prefix client run build` (`1769 modules`, `4.38s`), `C:\PPIT-Deploy-20261216-r17\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7587.90ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r17` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 16:48 เวลาไทย · เพิ่มตัวนับจำนวนรอบการวางบิล (BL) ของแต่ละใบแจ้งหนี้

- **งานที่เสร็จ**:
  1. เพิ่ม `bl_count` (จำนวนใบวางบิล `BL` ที่ยังไม่ยกเลิกซึ่งอ้างอิงบิลนี้) และ `bl_numbers` (เลขที่ `BL` ทั้งหมดที่วางบิลแล้ว) ใน `GET /api/sale/documents` ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js))
  2. แสดงป้าย **`วางบิลแล้ว X รอบ`** (พร้อม tooltip รายชื่อเลขที่ใบวางบิล) ในตารางหน้า `IV`/`TX` (ทั้ง Desktop และ Mobile) และเพิ่มคอลัมน์ **`ประวัติวางบิล`** ใน Modal `รวมหลายใบแจ้งหนี้ (IV/TX) เป็นใบวางบิลเดียว (BL)` ([SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx))
- **การตรวจสอบ**: `node --check ppit-sale/server/routes/saleRoutes.js`, `npm.cmd --prefix client run build` (`1769 modules`, `4.59s`), `C:\PPIT-Deploy-20261216-r16\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7548.28ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r16` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 16:40 เวลาไทย · เพิ่มระบบรวมหลายใบแจ้งหนี้ (IV/TX) เป็นใบวางบิลเดียว (BL) และปรับแบบพิมพ์ BL

- **งานที่เสร็จ**:
  1. เพิ่ม `POST /api/sale/billing-notes/consolidate` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) สำหรับรวมหลายใบแจ้งหนี้/ใบกำกับภาษี (`IV`/`TX`) ที่ค้างชำระของลูกค้ารายเดียวกันเป็นใบวางบิลเดียว (`BL`) โดยตั้ง `balance_due = 0` และแท็ก `[CONSOLIDATED_BL]` เพื่อไม่ให้นับลูกหนี้ซ้ำใน AR Aging / รายงานประจำ พร้อมกันแปลง `BL` รวมไปเป็น `IV`/`TX` ซ้ำ
  2. เพิ่มปุ่ม **`+ รวมใบแจ้งหนี้ (IV/TX) วางบิล`** ในหน้า `ใบวางบิล (BL)` และปุ่ม **`วางบิลรวม (N บิล)`** เมื่อติ๊กเลือกหลายบิลในหน้า `IV` / `TX` ([SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)) พร้อม Modal กำหนดวันที่วางบิล, วันนัดรับชำระ และหมายเหตุ
  3. ปรับแบบพิมพ์ **`ใบวางบิล (BILLING NOTE)`** ใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) ทั้งตัวอย่างบนจอและ A4 สำหรับพิมพ์ ให้แสดงหัวตาราง `เลขที่ใบแจ้งหนี้ / รายละเอียดเอกสาร`, `ยอดตามบิล`, `ยอดวางบิล`, `วันนัดชำระ:` และช่องลงนาม `ผู้รับวางบิล` / `ผู้วางบิล`
- **การตรวจสอบ**: `node --check ppit-sale/server/routes/saleRoutes.js`, `npm.cmd --prefix client run build` (`1769 modules`, `4.23s`), `C:\PPIT-Deploy-20261216-r15\ppit-release.tar.gz` (`sha256sum -c`: `OK`) และ `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36`, `fail 0`, `7592.57ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r15` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 16:30 เวลาไทย · อุดจุดบอดและบัคทั้งระบบ (กันแปลง/จ่ายซ้ำ, คืนยอดตอน Void, สินค้าชุด, Period Lock, รายงานประจำ & ล็อกปุ่ม)

- **งานที่เสร็จ**:
  1. **ระบบขาย ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js))**: ลบ route `/api/sale/payments/batch` ที่ซ้ำออก 3 ชุด; ย้ายการตรวจสถานะ/ยอดชำระ/การแปลงเอกสารเข้า `withImmediateTx`; กัน `doc_id` ซ้ำใน batch; ตรวจยอดชำระรวม `extraWht/extraRet/extraPen`; กันแปลง `SO/IV->TX/QT->BL,IV,TX,RC` ซ้ำ; ให้ `BL/IV/TX -> RC` สร้าง `sale_payments` และตัดยอดจริง; ให้ `IV/TX -> CN` ลด `balance_due`; ยกเลิก `RC/IV/BL/TX` แล้วคืนยอด `sale_payments`, JV, สถานะ `BL/QT/SO` และงวดสัญญา; แก้ตัดสต็อกสินค้าชุด (`bundle`) ให้อ่าน `bi.stock_qty`; เพิ่ม `assertPeriodOpen`
  2. **ระบบจัดซื้อ ([purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [phase5Routes.js](../ppit-sale/server/routes/phase5Routes.js))**: ย้ายตรวจซ้ำและยอดจ่ายเข้า `withImmediateTx`; กัน `purchase_doc_id` ซ้ำใน `PV` และหักยอด `petty_cash_funds`; กัน void `EXP` ที่มี `PV` ผูกอยู่ พร้อมคืนสต็อกและสถานะ `PO`; รองรับ `EXP -> EXP_CN` และหักลบ `EXP_CN` ในรายงาน VAT/WHT; กันขอ/อนุมัติซ้ำหลัง `PO` รับของแล้ว
  3. **คลังสินค้า & สาขา ([inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js), [branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js))**: กันรับ `PO -> GR` เกินจำนวนและรับซ้ำเมื่อรับครบ; ย้าย `GR -> EXP` และ `void GR/DO` เข้า `withImmediateTx`; กัน `void GR` ที่ลงบิล `EXP` แล้ว; แก้ `COGS` สินค้าชุดใน `DO` และกันใช้ `S/N` ซ้ำ; กันตั้งยอดยกมา COA ซ้ำวันเดียวกันและกัน POS ตัดสต็อกติดลบ; เพิ่ม `assertPeriodOpen`
  4. **บัญชี, การเงิน & รายงาน ([accountingEngine.js](../server/accountingEngine.js), [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js), [financeAdvancedRoutes.js](../ppit-sale/server/routes/financeAdvancedRoutes.js), [periodicReportRoutes.js](../ppit-sale/server/routes/periodicReportRoutes.js))**: เพิ่ม `assertPeriodOpen` ใน `voidSourceJournals`; กัน void JV ซ้ำและกัน `BL` ที่ออก `IV` แล้วใน AR Aging; แก้ลบสินทรัพย์ให้ void JV ค่าเสื่อมจริง; ย้าย `cash-advances` `disburse`/`settle` เข้า `withImmediateTx` และกันเคลียร์เกินยอดเบิก; แก้ query `project_retention_transactions` (`transaction_type/amount_satang/transaction_date`) และกัน `TX` จาก `IV` ในรายงานประจำ
  5. **Frontend ([InventoryPage.jsx](../ppit-sale/client/pages/InventoryPage.jsx), [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx), [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx))**: เพิ่ม `saving` lock กันกดซ้ำ, เรียก `loadData()` หลัง `GR -> EXP`, ซ่อนปุ่มแปลง `QT/SO` และปุ่ม `ลงบิล` ของ `PO` ที่รับของแล้ว, จำกัดปุ่มลบเฉพาะ `ร่าง`
- **การตรวจสอบ**: `node --check` ผ่านทั้ง 9 ไฟล์ Backend, `npm.cmd --prefix client run build` (`1769 modules`, `4.34s`) และ `git diff --check` ผ่าน; สร้างชุดติดตั้ง `C:\PPIT-Deploy-20261216-r14\ppit-release.tar.gz`, อัปโหลดขึ้น VM (`sha256sum -c`: `OK`) และรัน `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36, fail 0`, `7567.32ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r14` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 14:15 เวลาไทย · เพิ่มหมวด 11. รายงานประจำ (รายวัน / รายสัปดาห์ / รายเดือน / รายปี) และปรับปรุง Auto-Match

- **งานที่เสร็จ**:
  1. เพิ่มตาราง `periodic_report_items` ใน [db.js](../server/db.js) และ [workspaceDatabases.js](../server/workspaceDatabases.js) สำหรับเก็บรายการเงินกู้ยืมผ่อนชำระ, ลูกหนี้บุคคล และรายการรอวางบิลเพิ่มเติม
  2. สร้าง [periodicReportRoutes.js](../ppit-sale/server/routes/periodicReportRoutes.js) และลงทะเบียนใน [hardening.js](../server/hardening.js):
     - `GET /api/sale/periodic-report?period_type=daily|weekly|monthly|yearly&as_of=YYYY-MM-DD`: สรุปฐานะลูกหนี้-ธนาคาร-ค้ำประกัน-เจ้าหนี้-เงินกู้ เปรียบเทียบกับงวดก่อน + ทะเบียนงานเช่าและรายละเอียดรายงวด
     - `POST/PUT/DELETE /api/sale/periodic-report/items`: จัดการรายการเงินกู้/ลูกหนี้บุคคล/รอวางบิล
     - `GET /api/sale/periodic-report/export`: ส่งออก Excel 3 ชีต (`สรุปฐานะ`, `งานเช่าทั้งหมด`, `รายละเอียดรายงวด`)
  3. สร้าง [PeriodicReportPage.jsx](../ppit-sale/client/pages/PeriodicReportPage.jsx) และเพิ่มหมวด **`11. รายงานประจำ`** (`รายงานประจำวัน`, `รายงานประจำสัปดาห์`, `รายงานประจำเดือน`, `รายงานประจำปี`) ใน [App.jsx](../client/src/App.jsx), [centralData.js](../client/src/utils/centralData.js) และ [i18n.js](../client/src/utils/i18n.js)
  4. ปรับ `POST /api/finance/bank-transactions/auto-match` ใน [financeAdvancedRoutes.js](../ppit-sale/server/routes/financeAdvancedRoutes.js) ให้จับคู่ใบเสร็จ `RC` (รวมหลายบิล), `PV` และขยายช่วงวันที่เป็น `±30 วัน`
- **การตรวจสอบ**: `npm.cmd --prefix client run build` (`1769 modules`, `4.59s`), `git diff --check` ผ่าน; เพิ่มตัวกันลงบิล `EXP` ซ้ำจากใบรับสินค้า `GR` (`inventoryRoutes.js` + `InventoryPage.jsx`), สร้างชุดติดตั้ง `C:\PPIT-Deploy-20261216-r13\ppit-release.tar.gz`, อัปโหลดขึ้น VM (`sha256sum -c`: `OK`) และรัน `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36, fail 0`, `7625.96ms`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r13` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 12:20 เวลาไทย · ปรับปรุงระบบรับชำระเงิน (บิลเดียว/หลายบิลพร้อมกัน + หัก ณ ที่จ่าย 1% หน่วยงานรัฐ)

- **งานที่เสร็จ**:
  1. **Backend ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js))**:
     - อัปเดต `recomputeDocPaymentState(docId)` ให้คำนวณยอดหัก ณ ที่จ่าย/ประกันผลงาน/ค่าปรับส่วนเพิ่มที่หัก ณ วันรับชำระ (`extraWht`, `extraRet`, `extraPen`) เพื่อปิดยอด `balance_due` และสถานะ `รับชำระครบแล้ว` ได้ถูกต้องแม้บิลต้นทางไม่ได้ตั้งหัก ณ ที่จ่ายไว้ล่วงหน้า (สอดคล้องกับ `autoPostSalePayment` ใน `server/accountingEngine.js`)
     - เพิ่มตัวกรอง `unpaid_only=1` และ `customer_name` ใน `GET /api/sale/documents`
     - เพิ่ม API `POST /api/sale/payments/batch` สำหรับรับชำระหลายบิลพร้อมกันใน Transaction เดียว (สร้างใบเสร็จรับเงิน `RC` รวม 1 ฉบับพร้อมรายการอ้างอิงทุกบิลที่ชำระ, บันทึก `sale_payments` แยกตามบิล, อัปเดตสถานะบิล/งวดสัญญา และลงบัญชี GL อัตโนมัติ)
  2. **Frontend ([SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx), [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx))**:
     - เพิ่มปุ่มเลือกอัตราหัก ณ ที่จ่ายด่วน (`ไม่หัก 0%`, **`หน่วยงานรัฐ (1%)`**, `บริการ 3%`, `ค่าเช่า 5%`), ช่องกรอก `หัก ณ ที่จ่าย (บาท)` และช่อง **`เลขที่เอกสาร หัก ณ ที่จ่าย`** (`wht_cert_no` ใน `sale_payments` + แสดงในรายการประวัติและสมุดรายวัน 17102) ที่คำนวณยอดรับโอนสุทธิอัตโนมัติ (พร้อมเลือก `กรมบัญชีกลาง (GFMIS / KTB Corporate)` ให้อัตโนมัติเมื่อเลือก 1%)
     - เพิ่มโหมด **`ชำระบิลเดียว` / `ชำระหลายบิล`** ใน `SalePaymentModal.jsx`, ช่องติ๊กเลือกบิลค้างชำระของลูกค้ารายเดียวกัน + ปุ่ม **`รับชำระรวม (N บิล)`** ใน `SaleDocumentsPage.jsx` และปุ่ม **`รับชำระเงิน (1 / หลายบิล)`** ในหน้า `ใบเสร็จรับเงิน (RC)` (เลือกลูกค้าค้างชำระแล้วตัดจ่าย 1 หรือหลายบิลได้ทันที)
- **การตรวจสอบ**: `npm.cmd --prefix client run build` (`1768 modules`, `4.55s`) และ `git diff --check` ผ่าน; สร้างชุดติดตั้ง `C:\PPIT-Deploy-20261216-r6\ppit-release.tar.gz`, อัปโหลดขึ้น VM (`sha256sum -c`: `OK`) และรัน `install-release.cjs --test` บน VM ผ่านครบ **36/36** (`pass 36, fail 0`) (รวมเมนูบนแนวนอน 5 คอลัมน์ใน `App.jsx` และตัวนำเข้า Statement `.xlsx` / `.xls` HTML / `.csv` / `.tsv` / eStatement Text Layout ใน `financeAdvancedRoutes.js`)
- **งานค้าง**: รันคำสั่ง `sudo` ที่คอนโซล VM เพื่อสลับ `/opt/ppit/current` ไปยังรุ่น `20261216-r6` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-16 12:10 เวลาไทย · เพิ่มระบบแบ่งหน้า (Pagination) และ Scrollbar ให้หน้าศูนย์รายงาน ERP และหน้าที่เกี่ยวข้องใน PPIT Sale

- **งานที่เสร็จ**:
  1. เพิ่ม `PaginationBar` (`useAutoFitPageSize` / `usePageSize`) ครบทั้ง 6 แท็บใน [ErpReportsPage.jsx](../ppit-sale/client/pages/ErpReportsPage.jsx) ได้แก่ `AR/AP Aging & Retention` (รวมตาราง AR Retention และ AP Retention), `Project Costing (BOQ+VO)`, `ยอดขาย & อัตราปิดการขาย`, `จัดซื้อ & ค้างรับ PO/WO`, `คลังสินค้า & เบิกเข้าโครงการ` และ `กระแสเงินสด & สภาพคล่อง` พร้อมเปิด `overflow-y-auto!` สำหรับกริดตารางคู่
  2. เพิ่ม `PaginationBar` ให้ตารางที่ยังไม่มีการแบ่งหน้าใน [TaxReportsPage.jsx](../ppit-sale/client/pages/TaxReportsPage.jsx) (`sales_vat`, `purchase_vat`, `wht` + `overflow-y-auto!` ใน `pp30`), [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx) (`bankTxs`, `assets`, `pettyVouchers`, `cashAdvances`), [BranchWarehousePage.jsx](../ppit-sale/client/pages/BranchWarehousePage.jsx) (`branches`, `filteredStock`, `transfers`) และ [OpeningBalancesPage.jsx](../ppit-sale/client/pages/OpeningBalancesPage.jsx) (แบ่งหน้าสินค้าคงเหลือ + `overflow-y-auto!` สำหรับฟอร์มยอดยกมา)
  3. เพิ่ม `overflow-y-auto!` สำหรับมุมมองที่ไม่ได้แบ่งหน้าใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) (ผังบัญชีแบบ Tree, งบการเงิน, ปิดงวดบัญชี) และ [SaleDashboardPage.jsx](../ppit-sale/client/pages/SaleDashboardPage.jsx)
- **การตรวจสอบ**: รัน `npm.cmd --prefix client run build` ผ่าน (`1768 modules transformed`, `✓ built in 4.73s`) และ `git diff --check` ผ่าน
- **งานค้าง**: รอทดสอบ integration (`tests/run-isolated.js`) และ deploy บน VM หากผู้ใช้สั่ง

## 2026-12-15 21:55 เวลาไทย · เพิ่มตั้งค่าข้อมูลบริษัท, Local AI, เปิด-ปิดหัวข้อเมนู ใน PPIT Sale และอัปเดตตัวล้างข้อมูล Sale

- **งานที่เสร็จ**:
  1. เพิ่มเมนูย่อย `ข้อมูลบริษัทที่ใช้งานระบบ` (`sale_settings_company` -> แท็บ `company`) และ `ตั้งค่า Local AI (DGX)` (`sale_settings_ai` -> แท็บ `ai`, เฉพาะ Admin) ในหมวด 7 (`การตั้งค่าระบบ PPIT Sale`) ของ [App.jsx](../client/src/App.jsx), [centralData.js](../client/src/utils/centralData.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
  2. เพิ่มฟังก์ชัน `เปิด-ปิดหัวข้อเมนู Sale` (`sale_settings_menus` -> แท็บ `menus`, เฉพาะ Admin) ในหมวด 7 โดยเก็บค่า `sale_menu_visibility` ใน `settings` (`PUT /api/settings` ใน [index.js](../server/index.js)) ใช้ `SALE_MENU_CATALOG` / `parseSaleMenuVisibility` ใน [centralData.js](../client/src/utils/centralData.js) และกรองแถบเมนูซ้ายแบบเรียลไทม์ใน [App.jsx](../client/src/App.jsx)
  3. อัปเดต `RESET_CATEGORY_META` และ `POST /api/admin/data-reset` ใน [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) ให้ครอบคลุมตารางใหม่ของ PPIT Sale ได้แก่ `sale_document_schedules` (ใน `sale_documents`), `stock_transfers`, `stock_transfer_items`, `warehouse_stocks` (ใน `inventory`), และ `accounting_form_records` (ใน `accounting`)
  4. ปรับ [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx) และ [App.jsx](../client/src/App.jsx) ให้แสดงชื่อ `PPIT Sale AI Assistant` / `PPIT e-GP AI Assistant` / `PPIT Doc AI Assistant` และ Quick Prompts ตาม `workspaceMode`
  5. เพิ่มเลขเวอร์ชัน (`v2.0.0`) และข้อความลิขสิทธิ์ (`© 2026 PPIT System · สงวนลิขสิทธิ์`) ใน [centralData.js](../client/src/utils/centralData.js), แถบด้านข้าง [App.jsx](../client/src/App.jsx) และ [LoginPage.jsx](../client/src/pages/LoginPage.jsx)
  6. เพิ่มระบบ `AI Gen สเปค (7-10 ข้อ + ประกัน)` ใน [productSpecAi.js](../server/productSpecAi.js), `POST /api/products/ai-gen-spec` ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js)) และ [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) โดยค้นหาผ่าน **SearXNG (`ai_searxng_url`)** บน DGX (`http://100.125.54.90:8888`) เฉพาะเว็บไซต์เจ้าของผลิตภัณฑ์ตาม Official Domain Allowlist เพื่อสรุปสเปค 7–10 ข้อ และระบุประกันจากผู้ผลิต (หรือ `N/A` หากไม่พบ)
  7. เปลี่ยนฟิลด์ `ประเภท *`, `หมวดหมู่`, `หน่วยนับ` และ `ยี่ห้อ (Brand)` ใน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) เป็น Dropdown พร้อมหน้าต่าง `+ เพิ่ม/ลบ` รายการ โดยบันทึกใน `settings` (`product_master_options`) ผ่าน `GET/PUT /api/products/master-options` ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js))
  8. สร้างระบบตัวเลือก Dropdown กลางทั้งระบบ ([masterOptions.js](../server/masterOptions.js) `GET/PUT /api/master-options` + [EditableSelect.jsx](../client/src/components/EditableSelect.jsx)) และเชื่อมใช้งานใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) (`เงื่อนไขเอกสาร`), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx) (`ธนาคารปลายทาง/ธนาคารเช็ค`), [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx) (`ชื่อธนาคาร/หมวดหมู่สินทรัพย์`), และ [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx) (`ตำแหน่ง/แผนก`)
  9. ปรับ WebGUI สำหรับมือถือ & แท็บเล็ต iOS/Android ครบทั้ง 3 เฟส: เพิ่ม PWA (`manifest.webmanifest`, `icon-app.svg`, `viewport-fit=cover` ใน [index.html](../client/index.html)), กัน iOS auto-zoom + Touch targets 44px + Full-screen modal sheets ใน [index.css](../client/src/index.css), Tablet Mini-Rail + Safe-area header ใน [App.jsx](../client/src/App.jsx), Mobile Card Views ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)/[PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx)/[ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx), และ Touch POS + กล้องหลัง OCR + iOS PDF UX ใน [QuickPosPage.jsx](../ppit-sale/client/pages/QuickPosPage.jsx)/[PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx)/[PdfViewerModal.jsx](../client/src/components/PdfViewerModal.jsx)
  10. ปรับโครงสร้างเมนูแถบข้าง PPIT Sale และ `SALE_MENU_CATALOG` ใน [App.jsx](../client/src/App.jsx) และ [centralData.js](../client/src/utils/centralData.js) จาก 7 หมวดเป็น 10 หมวด (แยก `2. ขายหน้าร้าน (POS)`, `5. คลังสินค้า & สต็อก`, `8. ภาษี & ยื่นสรรพากร [Tax]`) เพื่อให้เปิด-ปิดใช้งานแยกตามหน้าที่ได้ชัดเจน
  11. เพิ่มระบบสลับภาษา ไทย / อังกฤษ (`TH | EN`) ใน [i18n.js](../client/src/utils/i18n.js), แถบสลับภาษาบน Header + แปลเมนูทั้งหมดใน [App.jsx](../client/src/App.jsx), และการตั้งค่า `app_language` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) / [server/index.js](../server/index.js)
  12. พัฒนาระบบนำเข้าข้อมูลจาก FlowAccount (`นำเข้าข้อมูลจาก FlowAccount` ในหมวด 10) ใน [flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js), [hardening.js](../server/hardening.js), [FlowAccountImportPage.jsx](../ppit-sale/client/pages/FlowAccountImportPage.jsx), [App.jsx](../client/src/App.jsx), [centralData.js](../client/src/utils/centralData.js) และ [i18n.js](../client/src/utils/i18n.js) รองรับ Preview & Import สมุดรายวัน 5 เล่ม + AR/AP ค้างชำระ (สร้างสำรอง `pre-import`, สร้าง COA 5 หลัก & คู่ค้าใหม่, ไม่ลง GL ซ้ำ)
  13. เพิ่มการรองรับไฟล์ `.zip` คลัง PDF จาก FlowAccount (เช่น `TaxInvoice_*.zip`) ใน [flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js) พร้อมดึงวันที่จริง, มูลค่าก่อน VAT, VAT, ยอดรวมทั้งสิ้น และ WHT จากเนื้อหา PDF (`pdf-parse`) และเติมยอดให้รายการเดิมที่นำเข้าด้วยยอด `0.00` อัตโนมัติ, เพิ่มคอลัมน์ `archive_pdf_path` ใน [db.js](../server/db.js), และเพิ่มปุ่มเปิด **`PDF เดิม`** ใน [FlowAccountImportPage.jsx](../ppit-sale/client/pages/FlowAccountImportPage.jsx) และ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)
- **การตรวจสอบ**: `node --check server/index.js`, `node --check server/db.js`, `node --check server/hardening.js`, `node --check ppit-sale/server/routes/flowaccountImportRoutes.js` และ `git diff --check` ผ่าน; สร้างชุดติดตั้ง `C:\PPIT-Deploy-20261215-r15\ppit-release.tar.gz` (SHA-256: `b35fad6923b2d9e6a9719a331f95ef0bfa2adaf16a56236ec9f8af029bd60735`) แล้ว
- **งานค้าง**: ติดตั้ง dependencies (`npm install`) เพื่อรัน `vite build`, ทดสอบ integration (`tests/run-isolated.js`) และ deploy บน VM หากผู้ใช้สั่ง

## 2026-12-15 19:00 เวลาไทย · อัปเกรด Local AI (Multi-Model, OCR ลงบัญชีอัตโนมัติ, 3-Way Match และ AI ร่างรายการ QT)

- **งานที่เสร็จ**:
  1. แยกบทบาทโมเดลใน `server/aiClient.js` และ `client/src/pages/UsersSettingsPage.jsx`: เพิ่ม `ai_fast_model` (โมเดลงานเร็วสำหรับแชตผู้ช่วย/POS/e-GP) แยกจาก `ai_text_model` (โมเดลวิเคราะห์ละเอียด/บัญชี) และกำหนด `temperature: 0.05` เมื่อ `formatJson` เป็นจริงเพื่อลดความคลาดเคลื่อนของโครงสร้าง JSON และตัวเลขบัญชี
  2. อัปเกรด `extractPurchaseBillWithAi` ใน `server/aiClient.js` และ `POST /api/purchase/ai-ocr` ใน `ppit-sale/server/routes/purchaseTaxRoutes.js`: ให้ AI แนะนำรหัสบัญชีค่าใช้จ่าย/สินทรัพย์ 5 หลักจาก `chart_of_accounts` และอัตราภาษีหัก ณ ที่จ่าย (`0/1/2/3/5`) พร้อมตรวจสอบ 3-Way Match เทียบยอดรวมบิลกับใบสั่งซื้ออ้างอิง (`source_po_id`) และเตือนเลขผู้เสียภาษี 13 หลักเมื่อมี VAT
  3. เสริมข้อมูลบริบทใน `buildAiContext` (`server/aiClient.js`) ตามสิทธิ์ RBAC: สรุป 5 สาขา/คลังสินค้าใกล้หมด (ระดับ 2/3/4), งวดเช่า/งวดงานค้างออกบิล (ระดับ 2/4), และจุดตรวจปิดงวดภาษี (ระดับ 4)
  4. เพิ่ม `draftQuotationItemsWithAi` (`server/aiClient.js`), `POST /api/sale/ai-draft-qt-items` (`ppit-sale/server/routes/saleRoutes.js`) และปุ่ม `AI ร่างรายการ QT` ใน `ppit-sale/client/components/SaleDocFormModal.jsx` เพื่อร่างชื่องาน, `billing_mode`, `contract_months` และรายการสินค้า/บริการจากคำอธิบายสั้นๆ
- **การตรวจสอบ**: `node --check` ผ่านทั้ง 3 ไฟล์ (`server/aiClient.js`, `ppit-sale/server/routes/purchaseTaxRoutes.js`, `ppit-sale/server/routes/saleRoutes.js`) และ `npm.cmd --prefix client run build` ผ่าน (`1765 modules transformed`, `✓ built in 4.50s`)
- **งานค้าง**: รอทดสอบ integration (`tests/run-isolated.js`) และ deploy บน VM หากผู้ใช้สั่ง

## 2026-12-15 18:35 เวลาไทย · ระยะที่ 0: หลายสาขา, หลายคลัง, ตั้งยอดยกมา และขายสดหน้าร้าน (Quick POS)

- **Schema & Migration ([db.js](../server/db.js), [workspaceDatabases.js](../server/workspaceDatabases.js))**:
  - เพิ่มตาราง `branches`, `warehouses`, `warehouse_stocks`, `stock_transfers`, `stock_transfer_items` ลงใน `saleTables` และฟังก์ชัน `ensureMultiBranchSchema` (พร้อม seed สาขา `00000 สำนักงานใหญ่`, คลัง `WH-00 คลังสินค้าหลัก`, และ backfill ยอดสต็อกตั้งต้นอัตโนมัติ)
  - เพิ่มคอลัมน์ `branch_id`, `warehouse_id` ใน `sale_documents`, `purchase_documents`, `goods_receipts`, `delivery_orders`, `stock_issues`, `product_stock_movements`
- **Backend API ([branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js), [hardening.js](../server/hardening.js))**:
  - API สาขา, คลังสินค้า, สต็อกรายคลัง, โอนย้ายสินค้าระหว่างคลัง (`POST /api/warehouses/transfers`), ตั้งยอดยกมาผังบัญชี & สินค้ารายคลัง (`/api/opening-balances/coa`, `/api/opening-balances/stock`) และขายสดหน้าร้านตัดสต็อกตามสาขา/คลัง (`/api/sale/quick-cash-sale`)
- **Frontend UI ([BranchWarehousePage.jsx](../ppit-sale/client/pages/BranchWarehousePage.jsx), [OpeningBalancesPage.jsx](../ppit-sale/client/pages/OpeningBalancesPage.jsx), [QuickPosPage.jsx](../ppit-sale/client/pages/QuickPosPage.jsx), [App.jsx](../client/src/App.jsx), [centralData.js](../client/src/utils/centralData.js))**:
  - เพิ่มเมนู `ขายสดหน้าร้าน (Quick POS)`, `โอนย้ายคลัง & สต็อกสาขา`, `ตั้งยอดยกมาต้นปี`, และ `สาขา & คลังสินค้า`
- ตรวจ `node --check` 4 ไฟล์เซิร์ฟเวอร์และ `npm.cmd --prefix client run build` ผ่าน (`vite build` 1765 modules, 4.25s)

## 2026-12-15 17:34 เวลาไทย · ปรับแถบข้าง (เอาตัวสลับระบบออก + Scrollbar) และจัดหน้าผังบัญชีใหม่

- **[App.jsx](../client/src/App.jsx)**:
  - เอาแถบสลับระบบ `Doc | Sale | e-GP` ออกจากแถบข้าง
  - เปลี่ยนพื้นที่เมนูหลักจาก `md:overflow-y-hidden overflow-y-auto` เป็น `overflow-y-auto` เพื่อให้เลื่อนขึ้น-ลงได้เมื่อเมนูย่อยล้นหน้าจอ
- **[AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)**:
  - ลดความซับซ้อนของหัวข้อและแท็บ: ซ่อนตัวกรองวันที่/ลงบัญชีย้อนหลัง/ปุ่ม JV ออกจากหน้าผังบัญชี และซ่อนแถบ 7 แท็บที่ซ้ำกับเมนูซ้ายเมื่อเปิดจากเมนูเฉพาะ (คงสวิตช์ย่อยเฉพาะ `GL/ปิดงวดบัญชี` และ `งบการเงิน/กำไรรายสัญญา`)
  - ปรับผังต้นไม้ผังบัญชีให้แสดงเต็มความกว้าง (`lg:col-span-12`) โดยเริ่มต้นซ่อนแผงแก้ไขด้านขวา (`inspectorOpen = false`) และเปิดเฉพาะเมื่อคลิกเลือกรายการหรือกด `+ สร้างผังบัญชี` พร้อมปุ่มปิด `X`
- รัน `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.31s)

## 2026-12-15 17:25 เวลาไทย · ป้องกันการออกเอกสาร/ลงบัญชีซ้ำซ้อน และแก้เมนูซ้ำใน PPIT Sale

- **Backend guards**:
  - [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js): ห้ามแปลง `QT`/`SO` ที่มีตารางงวด (`sale_document_schedules`) เป็น `BL`/`IV`/`TX`/`RC` ทั้งก้อนซ้ำ, ห้ามแปลง `QT → SO` ซ้ำ, ห้ามแปลง `BL` ที่ออกใบแจ้งหนี้แล้วซ้ำ และห้ามแปลง `IV` ที่รับชำระแล้วเป็น `TX`
  - [accountingEngine.js](../server/accountingEngine.js): ป้องกัน `autoPostSaleDocument` ลงบัญชี AR/รายได้ซ้ำเมื่อ `TX` แปลงมาจาก `IV` ที่ยังไม่ยกเลิก
  - [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js): ห้ามแปลง `PR → PO/WO` หรือ `PO/WO → EXP/AP` ซ้ำหากมีเอกสารปลายทางที่ยังไม่ยกเลิกอยู่แล้ว
- **Frontend UI & Cross-links**:
  - [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx): ซ่อนตัวเลือกแปลงเอกสารที่ซ้ำซ้อน/ไม่สอดคล้องกับสถานะ (`BL` ที่ออกบิลแล้วไม่แสดงปุ่มรับชำระ, `QT`/`SO` มีงวดชำระแสดงเฉพาะ `SO`), แก้ dropdown `ออกต่อ ▾` / `จัดการ ▾` ด้วย `whitespace-normal flex flex-col z-50` ไม่ให้โดนตัดขอบ
  - [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx): ซ่อนแถบสลับ `PR|PO|EXP|PV` ที่ซ้ำกับเมนูซ้าย และซ่อนปุ่ม `ลงบิล` เมื่อ `PO/WO` ตั้งหนี้ครบแล้ว
  - [SaleDashboardPage.jsx](../ppit-sale/client/pages/SaleDashboardPage.jsx) & [App.jsx](../client/src/App.jsx): อัปเดต Flow Strip และแถบมือถือให้ตรงกับเมนูย่อยใหม่ (`GR`, `IV`, `BL`, `TX`, `RC`)
- ตรวจ `node --check` และ `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.48s)

## 2026-12-15 17:08 เวลาไทย · ปรับปุ่มจัดการเอกสารให้มีข้อความชัดเจนและเชื่อมข้ามหมวด

- ปรับคอลัมน์ "จัดการ" ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx) และ [InventoryPage.jsx](../ppit-sale/client/pages/InventoryPage.jsx) จากปุ่มไอคอนล้วนเป็นปุ่มที่มีข้อความภาษาไทยชัดเจน (`รับชำระ`, `งวดชำระ`, `ส่งอนุมัติ`, `อนุมัติ`, `ออกต่อ ▾`, `ออก PO`, `ออก WO`, `ตรวจรับ`, `ลงบิล`, `จ่ายเงิน`, `พิมพ์`, `จัดการ ▾`)
- เชื่อมโยงข้ามหน้าใน [App.jsx](../client/src/App.jsx) และ `SaleDocumentsPage.jsx` / `PurchasePage.jsx`: คลิกเลขอ้างอิงต้นทาง (`จาก QT-xxx`) หรือแถบเปิดหน้าเอกสารใหม่หลังแปลงเอกสารเพื่อกระโดดไปยังเมนูย่อยของเอกสารนั้นทันที
- รัน `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.05s)

## 2026-12-15 16:57 เวลาไทย · แยกเมนูย่อยหมวด 7 การตั้งค่าระบบ PPIT Sale

- แยกเมนูหมวด 7 (`การตั้งค่าระบบ PPIT Sale`) ใน [App.jsx](../client/src/App.jsx) และ [centralData.js](../client/src/utils/centralData.js) ออกเป็น 5 เมนูย่อย: `ศูนย์แบบพิมพ์และฟอร์มเอกสาร`, `แบบพิมพ์เอกสาร Sale`, `เลขรันเอกสาร Sale`, `บัญชีรับเงิน & เงื่อนไขขาย`, และ `ล้างข้อมูลระบบ Sale`
- เพิ่ม prop `defaultSubTab` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) เพื่อเปิดตรงไปยังแท็บย่อยที่เลือก
- รัน `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.20s)

## 2026-12-15 16:52 เวลาไทย · แยกเมนูย่อยหมวด 2–5 และเรียงลำดับตามกระบวนการทำงาน

- แยกและจัดเรียงเมนูแถบซ้ายใน [App.jsx](../client/src/App.jsx) และ [centralData.js](../client/src/utils/centralData.js) ครบทั้ง 4 หมวด:
  - หมวด 2 (`งานขาย & โครงการ [AR]`): `QT → SO → DO → IV → BL → TX → RC → CN → DN`
  - หมวด 3 (`จัดซื้อ & คลังสินค้า`): `PR → PO → WO → GR → คลังสินค้า → ISS`
  - หมวด 4 (`ค่าใช้จ่าย & การเงิน [AP]`): `EXP → PV → 50 ทวิ → ธนาคาร → เงินสดย่อย → เงินทดรอง`
  - หมวด 5 (`บัญชี & ภาษี`): `COA → Journals → GL → สินทรัพย์ถาวร → ภ.พ.30 → RD/50 ทวิ → งบทดลอง → งบการเงิน`
- อัปเดต [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx), [TaxReportsPage.jsx](../ppit-sale/client/pages/TaxReportsPage.jsx) และลิงก์ฟอร์ม/แบบพิมพ์ใน [DocumentCenterPage.jsx](../ppit-sale/client/pages/DocumentCenterPage.jsx) ให้เปิดตรงตามประเภทเอกสารและคงการทำงานของฟอร์มและแบบพิมพ์ครบถ้วน
- รัน `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.37s)

## 2026-12-15 16:08 เวลาไทย · เพิ่ม ensureSaleScheduleSchema('sale') สำหรับฐานแยกบน Production (r4)

- เพิ่ม `ensureSaleScheduleSchema('sale')` ใน [db.js](../server/db.js) เพื่อให้โหมดฐานแยก (`WORKSPACE_DB_DIR`) อัปเกรดคอลัมน์ `billing_mode`, `contract_months`, `billing_cycle`, `rental_start_date`, `rental_end_date`, `monthly_subtotal`, `onetime_subtotal`, `source_schedule_id`, `charge_type`, `period_count` และสร้างตาราง `sale_document_schedules` บน `ppit-sale.db` เดิมโดยอัตโนมัติ
- Commit, push ขึ้น GitHub และสร้างชุดติดตั้ง `D:\PPIT-Deploy-20261215-r4\ppit-release.tar.gz` พร้อม `.sha256`

## 2026-12-15 15:46 เวลาไทย · แก้ ROOT_DIR ของ uploads ใน routes ที่ย้ายโฟลเดอร์ (r3)

- แก้ `ROOT_DIR` จาก `../../../..` เป็น `../../..` ใน [incomingRoutes.js](../ppit-doc/server/routes/incomingRoutes.js), [productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js) และ [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js) หลังพบข้อทดสอบที่ 3 (`GET /api/files?path=uploads/incoming/...`) ได้ 404 บน VM
- Commit, push ขึ้น GitHub และสร้างชุดติดตั้ง `D:\PPIT-Deploy-20261215-r3\ppit-release.tar.gz` พร้อม `.sha256`

## 2026-12-15 14:30 เวลาไทย · แก้สิทธิ์เจ้าของตาราง sale_document_schedules และจัดชุด Deploy r2

- เพิ่ม `sale_document_schedules` ใน `saleTables` ของ [workspaceDatabases.js](../server/workspaceDatabases.js) หลังพบ `Error: No workspace owner for table sale_document_schedules` ระหว่างรัน `install-release.cjs --test` บน VM
- Commit, push ขึ้น GitHub และสร้างชุดติดตั้งใหม่ที่ `D:\PPIT-Deploy-20261215-r2\ppit-release.tar.gz` พร้อม `.sha256` สำหรับนำไปอัปโหลดและรัน `install-release.cjs --test` บน VM

## 2026-12-15 14:25 เวลาไทย · Sync GitHub และเตรียมชุด Deploy (ติดเครือข่าย SSH)

- Push สาขา `main` ขึ้น GitHub (`https://github.com/siravitha/ppit-system.git`) สำเร็จ (`ac749b4..0acf274`)
- สร้างชุดติดตั้งใหม่ที่ `D:\PPIT-Deploy-20261215\ppit-release.tar.gz` (SHA-256: `2fc99092343e39ca7a07f905c76f1a0b1550e773067017970abbaf451fe37a79`)
- อัปโหลดไปยัง `siravith@10.188.120.149` ไม่สำเร็จ (`ssh: connect to host 10.188.120.149 port 22: Connection timed out`) เนื่องจากเครื่องไม่อยู่ในเครือข่ายภายในที่เข้าถึงพอร์ต 22 ของ VM ได้ในขณะนี้ Production ยังใช้รุ่นเดิม `/opt/ppit/releases/20261214`

## 2026-12-15 11:45 เวลาไทย · เพิ่มระบบเสนอราคาเช่าอุปกรณ์/Software รายเดือน และงวดงานใน PPIT Sale

- เพิ่มตาราง `sale_document_schedules` และคอลัมน์รองรับ `billing_mode` (`standard`, `rental_equipment`, `rental_software`, `milestone`), `contract_months`, `billing_cycle`, `rental_start_date`, `rental_end_date`, `monthly_subtotal`, `onetime_subtotal`, `charge_type`, `period_count` ใน [db.js](../server/db.js)
- อัปเดต [saleCalc.js](../ppit-sale/client/utils/saleCalc.js) และ [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) ให้คำนวณมูลค่ารวมตลอดสัญญา (รายเดือน × จำนวนเดือน + ครั้งเดียว), สร้างตารางงวดรายเดือนอัตโนมัติ, แนะนำ WHT 5% (เช่าอุปกรณ์) / 3% (Software-บริการ) และเพิ่ม API `POST /api/sale/documents/:id/schedules/:scheduleId/bill` สำหรับออก `BL`/`IV`/`TX`/`RC` ทีละงวดพร้อมอัปเดตสถานะชำระ/ยกเลิกอัตโนมัติ
- อัปเดต [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx), [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) และ [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) ให้กำหนดงวดรายเดือน/งวดงาน ออกบิลรายงวด และพิมพ์ตารางงวดชำระในเอกสารได้
- ตรวจ `node --check server/db.js`, `node --check ppit-sale/server/routes/saleRoutes.js` และ `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.28s) ส่วน `tests/run-isolated.js` รอ Node.js >= 22.24.0 ที่มี `node:sqlite`

## 2026-12-15 10:58 เวลาไทย · แยกโฟลเดอร์ ppit-sale, ppit-egp, ppit-doc ใน D:\ppit-system

- ย้ายโค้ดเฉพาะของแต่ละระบบออกจาก `server/features/{sale,egp,doc}` และ `client/src/features/{sale,egp,doc}` มาเป็นโฟลเดอร์ระดับบนภายใต้ `D:\ppit-system` ได้แก่ [ppit-sale/](../ppit-sale), [ppit-egp/](../ppit-egp) และ [ppit-doc/](../ppit-doc) (แต่ละโฟลเดอร์แยก `server/` และ `client/` ของตัวเอง) ขณะที่ [hub/](../hub) เป็น PPIT-System หลัก และ [server/](../server) กับ [client/](../client) เป็นแกนกลางร่วม
- ปรับเส้นทาง import/require ในโค้ด 67 ไฟล์, `client/vite.config.js` (เพิ่มตัวแก้ path จาก `client/node_modules` และ `server.fs.allow`), `client/src/index.css` (`@source` ของ Tailwind), `tests/` และ `scripts/prepare-release.cjs` ให้รวมทั้งสามโฟลเดอร์ในชุดติดตั้ง
- ตรวจ syntax ไฟล์ JS ฝั่งเซิร์ฟเวอร์และสคริปต์ผ่านทั้งหมด และรัน `npm.cmd --prefix client run build` ผ่าน (`vite build` 1762 modules, 4.18s) ส่วน `tests/run-isolated.js` รอ Node.js >= 22.24.0 ที่มี `node:sqlite`

## 2026-12-15 10:55 เวลาไทย · รวมโค้ดเข้า D:\ppit-system สำหรับขึ้น GitHub ใหม่

- คัดลอกซอร์สโค้ด Next.js Hub (`app`, `components`, `hooks`, `lib`, `public`, ไฟล์ตั้งค่า และ `PROJECT_STATUS.md`) จาก `D:\ppit-frontend` มาไว้ที่ [hub/](../hub) โดยคง `D:\ppit-frontend` เดิมไว้ และไม่รวม `node_modules`, `.next`, `.env.local` หรือไฟล์สำรองชั่วคราว
- ปรับ `.gitignore` ให้ครอบคลุม `hub/node_modules/`, `hub/.next/`, `hub/out/`, `hub/.env*`, `hub/tsconfig.tsbuildinfo`, `.pgpass` และไฟล์ชั่วคราวในรากโปรเจกต์ พร้อมปรับ `scripts/prepare-release.cjs` ให้ใช้โฟลเดอร์ `hub/` เป็นค่าเริ่มต้นเมื่อไม่ระบุเส้นทางต้นทาง
- ตรวจ syntax ของ `scripts/prepare-release.cjs` ด้วย `node --check` ผ่าน และตรวจไม่มีไฟล์ลับหรือ `node_modules` ใน `hub/` ส่วน `node tests/run-isolated.js --split-workspaces tests/workspaceAccess.test.js` ไม่สามารถรันในเครื่องนี้ได้เนื่องจาก `node` บน PATH เป็น `v22.11.0` ซึ่งยังไม่มี `node:sqlite`
- ล้างประวัติ Git เดิมเป็น commit แรกสะอาด 1 รายการบนสาขา `main` พร้อมให้ผู้ใช้ตั้งค่า remote GitHub ใหม่และ push ด้วยตนเอง (คงงาน Production และการแก้ `/verify` จากรอบ 2026-12-14 ไว้ตามเดิม)

## 2026-12-14 17:12 เวลาไทย · สถานะจริงสำหรับรับช่วงต่อ

- Production VM `ppit-doc` ที่ `10.188.120.149` ใช้ release `/opt/ppit/releases/20261214` ผ่าน `/opt/ppit/current` บริการ `ppit-hub`, `ppit-workspaces` และ `nginx` active/enabled บริการ `ppit-doc` เดิม inactive/disabled
- Workspaces เริ่มด้วยแพตช์ HTTPS เวลา 17:07 ใช้ Hub ภายใน 3000 และ Sale/Doc/e-GP ภายใน 3001/3002/3003 Nginx รับ HTTPS สาธารณะ ชุดแก้โค้ด `40a04ca` ทดสอบฐานจำลองบน Linux ผ่าน 36/36
- ตรวจ HTTPS จากภายนอกด้วยใบรับรองของเครื่องจริง หน้า Login ได้ 200 บน `3443` ส่วนหน้าแรก `3441` (Sale), `3442` (Doc) และ `3444` (e-GP) ได้ 302 ไปหน้า Login กลาง และ `/api/auth/me` ทั้งสามพอร์ตตอบ 401 เมื่อไม่มีเซสชัน
- ฐานจริงแยกเป็น `ppit-doc.db`, `ppit-sale.db` และ `ppit-egp.db` ใน `/opt/ppit/state-20261214/workspaces` ค่าตั้งและไฟล์สนับสนุนเดิมอยู่ใน `/opt/ppit-doc/data` สำเนาก่อนสลับและไฟล์แนบอยู่ใน `/opt/ppit/state-20261214/backup` พร้อม `SHA256SUMS`
- งานต่อไปคือยืนยัน SSO ด้วยบัญชีจริงของผู้ใช้แบบอ่านอย่างเดียว ตรวจสิทธิ์จาก Hub และแก้เส้นทางตรวจเอกสารสาธารณะ `/verify` ที่ Hub ตอบ 404 ขณะที่พอร์ต Doc ตอบ 200 ดู [ปัญหาค้าง](KNOWN_ISSUES.md)
- ชุดติดตั้งรุ่นแก้ HTTPS อยู่ที่ `D:\PPIT-Deploy-20261214-r2\ppit-release.tar.gz` พร้อม SHA-256 และต้นทาง Next.js ที่ `D:\ppit-frontend` มีบันทึก [PROJECT_STATUS.md](/D:/ppit-frontend/PROJECT_STATUS.md)

## 2026-12-14 · แก้พอร์ต HTTPS ชนกันหลังสลับ

- บริการเดิมหยุดแล้ว Hub และ Workspaces เริ่มทำงานบนพอร์ตภายใน 3000–3003 แต่ HTTPS เดิมใน Express จับพอร์ต 3443 ทำให้ Nginx ไม่เริ่มรับพอร์ตงานสาธารณะ 3441, 3442 และ 3444
- แก้ `server/httpsServer.js` ให้ข้าม HTTPS เดิมเมื่อเปิดโหมดแยกพอร์ต ชุดทดสอบฐานจำลองบน Linux ผ่าน 36/36 ลงแพตช์ที่ release บนเครื่องจริงแล้ว รอ restart Workspaces และ reload Nginx จากคอนโซล จึงค่อยตรวจ HTTPS จากภายนอก

## 2026-12-14 · กู้บริการหลัง Deploy รอบแรกไม่สำเร็จ

- การสลับรอบแรกหยุดก่อนเผยแพร่ เพราะ `install -d` สร้างโฟลเดอร์แม่ `/opt/ppit` เป็นโหมด 700 ทำให้บัญชีบริการเปิดไฟล์สำรองใหม่ไม่ได้
- ระหว่างย้อนกลับ บริการเดิมเริ่มไม่ได้เพราะ dependencies บางตัวหายจาก `node_modules` เติมลิงก์เฉพาะแพ็กเกจที่ขาดจากชุดติดตั้งที่ผ่านทดสอบ แล้วตรวจบริการเดิมผ่าน HTTP 200 ทั้งจาก VM และ URL สาธารณะ
- เตรียม `retry-cutover.sh` ให้แยกเก็บไฟล์ของรอบที่ล้มเหลว และ `cutover-v2.sh` ให้สร้างโฟลเดอร์แม่ด้วยสิทธิ์ traverse และตรวจการอ่าน/เขียนด้วยบัญชีบริการก่อนหยุดระบบ ตรวจ syntax บนเซิร์ฟเวอร์แล้ว

## 2026-12-14 · พอร์ตสาธารณะพร้อมสลับระบบ

- หลังผู้ใช้เพิ่ม Security Policy ของ Doc3442 ทดสอบผ่าน IP สาธารณะครบ Sale 3441, Doc 3442 และ e-GP 3444 ปิด listener ชั่วคราวแล้ว และตรวจว่าพอร์ตสำหรับสลับว่าง
- บริการเดิมยัง active และตอบ HTTP 200 การสลับจริงรอผู้ดูแลรันสคริปต์ผ่าน sudo จากคอนโซลเซิร์ฟเวอร์

## 2026-12-14 · ทดสอบกฎ NAT หลังบันทึก

- ภาพจากผู้ใช้แสดงกฎเปิดใช้งานสี่รายการ ได้แก่ 3441 → 3441, 3442 → 3442, 3444 → 3444 และกฎเดิม 3443 → 443 ที่ VM เดียวกัน
- listener ชั่วคราวบน VM รับข้อมูลจาก IP สาธารณะได้ที่ 3441 และ 3444 ส่วน 3442 ผ่าน LAN แต่เชื่อม TCP จาก IP สาธารณะไม่สำเร็จทั้งสองรอบ ต้องตรวจเงื่อนไขกฎ Doc และ Security Policy ก่อนสลับระบบ

## 2026-12-14 · ตรวจช่องทางจัดการ Firewall

- ผู้ใช้ให้ที่อยู่ `https://10.188.119.254/` ตรวจจากเครื่องผู้ใช้แล้วเข้าถึง HTTPS พอร์ต 443 และหน้าเว็บตอบชื่อ eWeb
- นโยบายการเรียกเครื่องมือปฏิเสธการเปิดเบราว์เซอร์ไปยังหน้า Admin ทั้งในโปรไฟล์แยกและเบราว์เซอร์ปกติ จึงยังไม่ได้เข้าไปเปลี่ยนกฎ Firewall หรือสลับบริการเดิม

## 2026-12-14 · เตรียมสลับระบบหลังได้รับอนุญาต

- ผู้ใช้อนุญาตให้เริ่มสลับระบบได้ทันที สร้างสำเนา SQLite ขณะระบบทำงานและสำรองไฟล์แนบที่ `~/ppit-release-20261214.ZU1qaGGF/pre-cutover-20261214-162235.YgVqhABy` ตรวจ SQLite, รายการไฟล์ใน archive และ SHA-256 ผ่าน ไม่มีชื่อไฟล์แนบชนกันที่มีเนื้อหาต่างกัน
- ทดสอบ listener ชั่วคราวแล้ว LAN เข้า 3441, 3442 และ 3444 ได้ ส่วนเส้นทางจากเครื่องผู้ใช้ผ่าน IP สาธารณะเข้าได้เฉพาะ 3443 ที่เป็นบริการเดิม จบการทดสอบและปิด listener ชั่วคราวแล้ว
- เตรียม `~/ppit-release-20261214.ZU1qaGGF/cutover.sh` และตรวจ `bash -n` ผ่าน โหมด `--check` ตรวจสิทธิ์และค่า Nginx ก่อนสลับ บัญชี SSH ยังใช้ sudo แบบไม่โต้ตอบไม่ได้ บริการเดิมยัง active และตอบ HTTP 200

## 2026-12-14 · ตรวจชุดติดตั้งบนเซิร์ฟเวอร์

- SSH เข้า VM `ppit-doc` ด้วยบัญชี `siravith` ได้แล้ว ตรวจ SHA-256 และติดตั้งจากโฟลเดอร์ส่วนตัว `~/ppit-release-20261214.ZU1qaGGF` ด้วย Node.js 26.4.0 ที่ `/usr/local/bin/node` ทั้งสองเว็บ build ผ่านและชุดทดสอบฐานแยกผ่าน 35/35
- ซ้อมแบ่งข้อมูลจากไฟล์สำรองล่าสุดบนเซิร์ฟเวอร์เป็นฐาน Doc, Sale และ e-GP ตรวจ SQLite `quick_check` ผ่านทั้งสามไฟล์ และค่า SHA-256 ของไฟล์ต้นทางคงเดิม
- บริการเดิมยังตอบ HTTP 200 ที่พอร์ต 3000 ต้องยืนยันช่วงหยุดบริการและประสานผู้ดูแลที่ใช้ sudo เพื่อปรับ systemd/Nginx และสำรองข้อมูลล่าสุดก่อนสลับจริง

## 2026-12-14 · ตรวจการเข้าถึงเซิร์ฟเวอร์ก่อน Deploy

- ตรวจ SHA-256 ของชุดติดตั้งที่ `D:\PPIT-Deploy-20261214\ppit-release.tar.gz` แล้วตรงกับไฟล์กำกับ
- SSH ไป VM ที่ระบุในเอกสารระบบและยืนยัน host key ได้ แต่เซิร์ฟเวอร์ปฏิเสธบัญชี deploy ในโหมด public key จึงยังตรวจบริการ ฐาน และไฟล์สำรองบนเครื่องปลายทางไม่ได้

## 2026-12-14 · ชุดติดตั้ง PPIT

- เพิ่มตัวสร้างชุดติดตั้งพร้อม SHA-256, lockfile ของ Express, ตัวติดตั้ง และตัวอย่าง systemd/Nginx สำหรับ Hub กับระบบงานทั้งสาม
- ตรวจ SHA-256 และติดตั้งจาก `D:\PPIT-Deploy-20261214\ppit-release.tar.gz` บน PC ด้วย Node.js 22.24.0 การ build ทั้งสองเว็บผ่าน ชุดทดสอบฐานแยกผ่าน 35/35 รวมการแนบแล้วดาวน์โหลดหนังสือรับ
- ซ้อมสองบริการหลัง HTTPS proxy จำลอง ชุดเซสชันกลางผ่าน 6/6 Chrome บันทึกแม่แบบผ่าน HTTPS และออก PDF A5 หลายหน้าทั้งต้นฉบับและสำเนาจากชุดติดตั้งได้
- npm audit ของ dependencies ที่ใช้จริงไม่มีระดับสูงหรือวิกฤต พบรายการระดับปานกลางผ่าน glob ในสาย ExcelJS ขั้นตอนปลายทางอยู่ใน [คู่มือ Deploy](DEPLOYMENT.md)

## 2026-12-14 · ตรวจความพร้อมขึ้นระบบ

- ชุดทดสอบฐานแยกผ่าน 35/35 และเซสชันกลาง Preview ผ่าน 6/6 ตรวจ Chrome ตั้งแต่ล็อกอิน Hub จนถึงบันทึกแม่แบบ เปิดใหม่ และพิมพ์ PDF A5 หลายหน้าทั้งต้นฉบับและสำเนา
- ซ้อมอัปเกรดสำเนาฐานทดสอบที่ยังไม่มี `layout_json` ทั้งการแยกจากฐานรวมและการเพิ่มคอลัมน์ให้ฐาน Sale ที่แยกแล้ว ตรวจว่าแม่แบบเดิม ค่าเริ่มต้น เงื่อนไข และไฟล์ต้นทางคงอยู่
- Next.js production build ผ่านหลังติดตั้งจาก lockfile ในโฟลเดอร์ทดสอบ และ Vite build ผ่าน ชุด deploy เดิมยังไม่ครอบคลุม Next.js Hub ตรวจ backend ที่พอร์ต 3000 แบบเดิม และใช้ lockfile ที่ขาด dependencies ของ Express เดิม

## 2026-12-14 · ตัวจัดผังหน้าพิมพ์ PPIT Sale

- `PrintTemplatesManager.jsx` เปิดตัวจัดผังสำหรับ A4/A5 และ `SaleDocPrintModal.jsx` กับ `PurchaseGrPrintModal.jsx` ใช้ผังเดียวกันในการดูตัวอย่างและพิมพ์จริง ฐาน Sale เก็บค่าที่ `print_templates.layout_json`
- Vite build ผ่าน ชุดทดสอบฐานแยกผ่าน 35/35 และชุดที่ใช้กับฐานเดิมผ่าน 34/34 ตรวจด้วย Chrome ทั้งการลากย้าย บันทึก เปิดใหม่ ออก PDF A5 ต้นฉบับพร้อมสำเนา และตัวอย่างใบส่งมอบบนจอมือถือ
- อัปเดต Preview บน PC แล้ว ตรวจใน Chrome ตั้งแต่ล็อกอิน PPIT-System ที่พอร์ต 3000 ถึงเปิดตัวจัดผังที่พอร์ต 3001 ชุดทดสอบเซสชันกลางและสิทธิ์ทั้งสามระบบผ่าน 6/6

## 2026-12-14 · เข้าสู่ระบบที่ PPIT-System จุดเดียว

- หน้า Hub ที่ localhost:3000 ต้องล็อกอินก่อน เปิดจากพอร์ต 3001–3003 โดยไม่มีเซสชันจะกลับไป localhost:3000/login ทางเข้าล็อกอินเดิมของทั้งสามพอร์ตถูกส่งต่อ
- ทดสอบ Chrome ครบสี่พอร์ต ชุด SSO ใน Preview ผ่าน 6/6 รวมถึงสิทธิ์พนักงาน การออกจากระบบ และการต่อเซสชันเมื่อเปลี่ยนรหัสผ่าน ชุด API ฐานแยกผ่าน 35/35 และ TypeScript กับ Vite build ผ่าน
- ใช้ PPIT_HUB_AUTH_KEY เดียวกันที่ Next.js และ Express สำหรับการเชื่อมหลังบ้าน เก็บค่าจริงไว้ในสภาพแวดล้อมของ Preview

## 2026-12-14 · หน้าเข้าสู่ระบบแยกตามงาน

- Preview เปิดหน้า Sale /sale/login ที่ 3001, Doc /doc/login ที่ 3002 และ e-GP /egp/login ที่ 3003 แยกชื่อและหน้าปลายทางของแต่ละระบบจาก Hub 3000
- Chrome แสดงหน้า Login ของทั้งสามระบบ และชุดทดสอบ Hub ผ่าน 8/8 รวมบัญชี Sale-only ถูกปฏิเสธที่ Doc และ e-GP
- ชุดทดสอบ API ฐานแยกผ่าน 35/35 จัดการบัญชีที่ /access บน Hub และเปิดได้ด้วย Preview Admin เดิม

## 2026-12-14 · กำหนดพอร์ตทั้งสี่ระบบ

- เปิดบน PC แล้ว PPIT-System 3000, PPIT Sale 3001, PPIT Doc 3002, PPIT e-GP 3003 ใช้ Express เดิม process เดียวสำหรับสามพอร์ต และฐานธุรกิจสามไฟล์ของ Preview
- ย้ายบริการ Preview ออกจาก 3005/3006 และปิดโปรเซสทดลองก่อนหน้าที่ถือ 3000/3002 ตรวจ Chrome ครบสี่พอร์ต ชุด Hub ผ่าน 7/7 และชุด API ฐานแยกผ่าน 35/35

## 2026-12-14 · บัญชีและสิทธิ์ของ PPIT-System

- เปิดเมนูบัญชีและสิทธิ์จาก localhost:3005/access บน Preview แล้ว ใช้ทะเบียนผู้ใช้เดิมของ PPIT Doc ร่วมกัน ผู้บริหารใช้บทบาท Admin และได้รับสิทธิ์ครบ
- เพิ่มสิทธิ์เปิด PPIT Sale, PPIT e-GP และ PPIT Doc แยกจากสิทธิ์ฟังก์ชัน ตรวจฝั่ง Express และคงเส้นทางข้อมูลอ้างอิงสัญญาสำหรับ Sale
- ผลจริง TypeScript และ Vite build ผ่าน ชุด API และฐานแยกผ่าน 35/35 ชุด Hub ผ่าน 7/7 Chrome เปิดหน้าล็อกอินจากเมนูบริหารได้ ตรวจการเปลี่ยนสิทธิ์ด้วย API บนฐานแยก

## 2026-12-14 · Preview ฐานแยกบน PC

- เปิด Hub localhost:3005 ชี้ไป backend ทดสอบ 127.0.0.1:3006 ซึ่งใช้ไฟล์ Sale, e-GP และ Doc คนละไฟล์ใน %LOCALAPPDATA%\PPIT\LocalPreview-20261214
- Build React ผ่าน Chrome เปิด Hub และหน้าล็อกอินทั้งสามทางเข้าได้ ชุด local-stack ผ่าน 6/6 รวมเข้าสู่ระบบและอ่าน API ทุก workspace ชุดฐานแยกผ่าน 34/34
- ยังไม่สลับฐานบนเครื่องจริง ทดสอบการใช้งานจริงบน PC ก่อนรวม deploy

## 2026-12-14 · แยกฐานข้อมูล Sale, e-GP และ Doc

- แยกข้อมูลจากฐานในเครื่องไปที่ data/workspaces-20261214 ได้แล้ว ตรวจจำนวนแถวตรงกัน 62 ตาราง และทั้งสามฐานผ่าน quick_check กับ foreign_key_check
- ทดสอบ Node.js 22.24.0 บนฐานทดสอบแยกผ่าน 34/34 เทียบกับฐานรวม 33/33 รวม Sale อ้างสัญญา Doc, e-GP นำเข้าคู่ค้า, ดาวน์โหลดไฟล์สำรอง, แยกซ้ำ และกู้คืน
- Hub ที่ผู้ใช้เปิดยังไปเครื่องจริง เครื่องตอบ TCP/22 แต่ SSH ปฏิเสธการยืนยันตัวตนและไม่มีโปรไฟล์ deploy สำหรับรอบนี้ ขั้นตอนสลับและย้อนกลับอยู่ใน WORKSPACE_DATABASES.md

## 2026-12-14 · PPIT-System เป็นทางเข้าระบบเดิม

- แก้ ppit-frontend ที่พอร์ต 3005 ให้มีลิงก์ตรงไป PPIT Sale, PPIT e-GP และ PPIT Doc บนระบบเดิม ใช้หน้าล็อกอินและสิทธิ์เดิมของระบบปลายทาง
- ทดสอบ TypeScript ผ่าน และ node tests/run-isolated.js --local-stack ผ่าน 5/5 หลังสร้างแคช Next.js ใหม่ Chrome เปิดหน้า Hub และหน้าล็อกอินปลายทางได้ครบ
- เก็บไฟล์หน้าเอกสารขาย ตัวช่วย AI เมนู และเส้นทางคู่ค้าของ Hub เดิมใน D:\ppit-frontend\.ppit-pre-hub พร้อมเปลี่ยน /sale/documents ให้ไปหน้าใบเสนอราคาเดิม

## 2026-12-14 · เชื่อมสามโครงการบน localhost

- ppit-frontend ติดตั้งใหม่ด้วย npm install และ npm สร้าง next.cmd กับ tsc.cmd แล้ว ตรวจ TypeScript ผ่าน ปรับหน้าเอกสารขาย เส้นทางค้นหาคู่ค้าฝั่งเซิร์ฟเวอร์ รูปแบบคำขอ Sale AI และ PostCSS
- localhost:3005 เปิดหน้าหลักและหน้าเอกสารขายใน Chrome แล้ว พอร์ต 3000 และ 3002 ทำงาน ชุด node tests/run-isolated.js --local-stack ผ่าน 4/4 รวม Tailwind, Center Hub, การตรวจข้อมูลก่อนออกเอกสาร และคำตอบ AI จากโมเดลจริง
- ตรวจการเชื่อมต่อและการมีตารางบน PostgreSQL ของ Sale ด้วยคำสั่งอ่าน metadata งานออกเอกสารสำเร็จพร้อมบันทึกยังต้องตรวจในฐานทดสอบแยก

## 2026-12-13 11:19 เวลาไทย · Deploy master d9f0d32

- ผ่าน build, npm test 32/32 และ tests/accountingPrint.test.js บนฐานแยก
- npm.cmd run deploy หยุดก่อนอัปโหลดที่ SSH connect (WinError 10013) ยังไม่ได้เปลี่ยน production หรือ restart
- ขั้นต่อไป รัน npm.cmd run deploy จาก C:\ppit-doc ในเครือข่ายที่อนุญาต SSH ถึง VM ตรวจ LOCAL_HEALTH และ public HTTP 200 แล้วตรวจเมนู 7 และตัวอย่าง PL โหมดเต็ม ยังไม่ยืนยันหน้าพิมพ์ครบทุกแบบ
- ปัญหา I-02 แก้แล้วในฐานนี้ ตัวนำเข้าอ่านชื่ออังกฤษและรักษาค่าเดิมเมื่อเว้นว่าง

- P3–P7 · เชื่อมเมนู 7 หน้าทำงาน ตัวแก้แถวและแบบขาย A4/A5 แล้ว npm.cmd run build:client ผ่าน ตรวจ P8 ชุดรวมและสิทธิ์ต่อ

- P3–P7 · เพิ่ม operationForms.js และ operationReports.js เชื่อม API กับฐานแยก ทดสอบ 49 ประเภทใหม่และ 50 แบบบัญชีผ่าน งานต่อไปเชื่อมเมนู ตัวแก้รายการ และตรวจ build

- 13 ธ.ค. 2569 · P2.3 ฐาน master 515e256 เพิ่มการทดสอบ PL ใน tests/accountingPrint.test.js ผ่านด้วย runner แยก รวมประวัติ สำเนาและ Excel ยังไม่ได้ยืนยัน Chrome โหมดเต็ม งานต่อไป P3–P7 ตามคำสั่งล่าสุด

**13 ธันวาคม 2569 เวลาไทย · งาน CP-01** จัดทำเอกสารส่งต่องานแล้ว จุดตรวจถัดไปเมื่อผู้ใช้สั่งทำงานแบบพิมพ์ต่อคือ **P2.3** ตรวจเซิร์ฟเวอร์ที่เบราว์เซอร์ใช้งานจริง

## ฐาน Git ล่าสุดก่อนบันทึกเอกสาร

สาขา `master` ที่ `52907a39af889d0510fd2cb95edba7b9ff0ce28c` เก็บงานแก้ 404 ทั้งสองไฟล์แล้ว เนื้อหาตรงกับตอนเริ่มงานที่ฐาน `9984efc` ค่า Git blob ด้านล่างใช้เทียบเนื้อหาด้วย `git hash-object` ไม่ใช่สำเนาสำรอง

| ไฟล์ | Git blob ตอนตรวจ |
|---|---|
| `client/src/features/sale/components/AccountingPrintCenter.jsx` | `95ab07ab0a770356f9c19d3bfcd9bea5f5cf1e03` |
| `client/vite.config.js` | `c7237d4f6cf2268a91a5c5adc727157ab902a535` |

รอบ CP-01 เพิ่มเฉพาะ `AGENTS.md` และเอกสาร Markdown 7 ไฟล์ใน `docs/` ขณะส่งต่องาน Git สร้าง .git/index.lock ไม่ได้เนื่องจากสิทธิ์เขียน เอกสารจึงยังไม่ commit ณ เวลานั้น ตรวจ Git อีกครั้งก่อนเริ่มรอบใหม่

## ผลตรวจและสิ่งที่ค้าง

- รอบนี้รัน `node tests/run-isolated.js tests/accountingPrint.test.js` ผ่าน 1 ชุด รวมการสร้างข้อมูล สำเนา และ XLSX ตรวจแค็ตตาล็อกพบ 50 รหัสไม่ซ้ำ
- รอบก่อน build ผ่านและตรวจ PL ใน Chrome ได้ในโหมดสำรอง ยังไม่ได้ยืนยันว่าเซิร์ฟเวอร์ที่ Chrome เชื่อมอยู่รองรับ API ใหม่ครบ
- ชุดรวมรอบก่อนมีข้อผิดพลาดนำเข้าผังบัญชี ดู [ปัญหาค้าง](KNOWN_ISSUES.md) รอบนี้ไม่ได้รันชุดรวมซ้ำ
- เริ่มงานต่อที่ [NEXT_SESSION](NEXT_SESSION.md) ตรวจสถานะปัจจุบันก่อนเปิดเซิร์ฟเวอร์ ห้ามเปิดซ้อนหรือหยุดบริการที่ยังไม่ทราบเจ้าของ

## ข้อมูลที่ให้บันทึกครั้งถัดไป

วันที่และเวลาไทย • รหัสงาน • สาขาและฐาน Git • ไฟล์ที่เปลี่ยนและงานเดิมที่ต้องรักษา • สิ่งที่ทำแล้ว • คำสั่งทดสอบและผลจริง • ปัญหาค้าง • ขั้นตอนถัดไปที่ตรวจสอบได้
