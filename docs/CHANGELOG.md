# ประวัติงาน PPIT Sale

## 2026-12-30 (20261230-r102) · แยกโปรไฟล์ฟิลด์และหัวตารางตามประเภทเอกสารครบ 4 จุด
- ปรับ [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx) (`QT/SO/IV/BL/TX/RC/CN/DN`) ให้ตัดฟิลด์ `QT` ที่ไม่เกี่ยวข้องออกจากเอกสารปลายน้ำ (ซ่อน `SKU`/ส่วนลด/เงื่อนไขยืนราคา/ประกันผลงาน/ค่าปรับตามประเภทเอกสาร และเปลี่ยนป้ายชื่อผู้จัดทำ/สรุปยอดให้ตรงบริบท)
- ปรับ [PurchaseFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseFormModal.jsx) (`PR/PO/WO/EXP/EXP_CN`) แยกปุ่ม AI OCR, ภาษีซื้อ, หมวด GL, WHT/50 ทวิ, ชื่อปุ่มบันทึก และจำกัด `จ่ายเงินทันที/รับสต็อก` เฉพาะสร้าง `EXP`
- ปรับหัวคอลัมน์และป้ายวันที่ใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) และ Preview `BL` ใน [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx)
- ทดสอบ `git diff --check`, Client build (`✓ built in 4.15s`), แพ็ก `20261230-r102` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`, `duration_ms 10265.549425`)

## 2026-12-30 (20261230-r101) · แก้ Tailwind v4 `dark:` รั่วเข้า Light Mode + กันกลับรายการซ้ำ & เรียง Dr ก่อน Cr
- เพิ่ม `@custom-variant dark (&:where(.dark, .dark *));` ใน [index.css](file:///D:/ppit-system/client/src/index.css) ให้คลาส `dark:*` ทำงานเฉพาะเมื่อเปิด Dark Mode ในแอป
- ปรับ [accountingRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/accountingRoutes.js) และ [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx) ให้ป้องกันการกลับรายการซ้ำ/ซ้อนใบ `reversal` (`409`), แสดงป้าย `กลับรายการแล้ว (...)`, เปิดปุ่ม `ยกเลิก (Void)` ให้ใบ `reversal` และเรียงบรรทัด `Dr` ขึ้นก่อน `Cr` ทั้งตอนบันทึกและพรีวิว
- ทดสอบ `node --check`, `git diff --check`, Client build (`✓ built in 4.38s`), แพ็ก `20261230-r101` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`, `duration_ms 10359.090192`)

## 2026-12-30 (20261230-r100) · ปรับปรุงตารางสมุดรายวันมาตรฐานบัญชี + API กลับรายการ (Reverse JV)
- เพิ่ม `POST /api/accounting/journals/:id/reverse` ใน [accountingRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/accountingRoutes.js) สร้างใบสำคัญกลับรายการ (`JV`, `source_type: 'reversal'`) พร้อมตรวจงวดบัญชีเปิดและสมดุล `Dr = Cr`
- ปรับแท็บสมุดรายวันใน [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx) ให้ยอด `Dr`/`Cr` เรียงตรงคอลัมน์, เยื้องบรรทัด `Cr`, เพิ่มค้นหา/ย่อ-ขยาย/รวมยกเลิก/แถวสรุปยอดรวม และเพิ่ม Modal ดูรายละเอียด, กลับรายการ (`JV`) และ `ConfirmModal` ยกเลิกใบสำคัญ
- ทดสอบ `node --check`, `git diff --check`, Client build (`✓ built in 4.25s`), แพ็ก `20261230-r100` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`, `duration_ms 10275.240748`)

## 2026-12-30 (20261230-r99) · ยกระดับระบบ Login, Security, MFA/Card/Passkey UX และ 4-Port SSO
- **4-Port SSO Return-To (`?next=sale|doc|egp`):** ปรับ [server/index.js](file:///D:/ppit-system/server/index.js), [hub-session.ts](file:///D:/ppit-system/hub/lib/hub-session.ts), [`hub/app/[workspace]/page.tsx`](file:///D:/ppit-system/hub/app/[workspace]/page.tsx), [hub/app/login/route.ts](file:///D:/ppit-system/hub/app/login/route.ts), [main.jsx](file:///D:/ppit-system/client/src/main.jsx), [App.jsx](file:///D:/ppit-system/client/src/App.jsx) และ [local-stack.smoke.js](file:///D:/ppit-system/tests/local-stack.smoke.js)
- **Hub Portal:** ปรับพื้นหลัง `#f8fafc` ใน [hub/app/layout.tsx](file:///D:/ppit-system/hub/app/layout.tsx), เพิ่มป้ายบทบาทและแจ้งเตือน `must_change_password` ใน [hub/app/page.tsx](file:///D:/ppit-system/hub/app/page.tsx)
- **Lockout & Security:** เพิ่ม `Retry-After` และ `retryAfterSec` ใน [hardening.js](file:///D:/ppit-system/server/hardening.js) / [authCardRoutes.js](file:///D:/ppit-system/server/routes/authCardRoutes.js), นับถอยหลัง `mm:ss` + Caps Lock + จำโหมด Login ใน [LoginPage.jsx](file:///D:/ppit-system/client/src/pages/LoginPage.jsx) และอัปเกรดหน้าบังคับเปลี่ยนรหัสผ่าน/Denied ใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx)
- **UI/UX, Dark Mode & Card/Passkey:** ปรับ Dark Mode ใน [index.css](file:///D:/ppit-system/client/src/index.css) + ปุ่มสลับธีม, กระชับให้พอดี 1 หน้าจอ, ยุบข้อความ Passkey บน IP และปรับ UX บัตร NFC / บัตร ปชช. / PIN `x/6`
- ทดสอบ `node --check`, `git diff --check`, Client build (`✓ built in 4.13s`), Next.js Hub build และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`, `duration_ms 10233.800349`)

## 2026-12-30 (20261230-r98) · แก้การล้นขอบแนวนอนของ Product Picker ใน `SaleDocFormModal`
- แก้กล่อง dropdown รายการสินค้า (`productPickerRow === idx`) ใน [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx) ไม่ให้ข้อความสเปกยาวๆ ดัน `<td>` ล้นขอบขวาด้วย `w-0 min-w-full overflow-hidden`, `style={{ contain: 'inline-size' }}`, `min-w-0`/`shrink-0`/`overflow-x-hidden`/`overflow-hidden` และเพิ่ม `title` บนบรรทัดสเปกเพื่อ hover ดูข้อความเต็ม
- ทดสอบ `git diff --check` ผ่าน, `npm --prefix client run build` ผ่าน (`✓ built in 3.85s`), แพ็ก `20261230-r98` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`, `duration_ms 10311.888908`)

## 2026-12-30 (20261230-r97) · กระชับและจัดเรียงหน้าฟอร์ม Modal หลักให้พอดีหน้าจอ
- ปรับระยะห่างและเพดานความสูง/กว้างของ `.modal-header-hd`, `.modal-footer-hd`, `.modal-backdrop-hd`, `.modal-panel-hd-md/lg/xl` ใน [index.css](file:///D:/ppit-system/client/src/index.css)
- ปรับ 7 Modal หลักเป็นโครงกระชับพอดีหน้าจอ Desktop (scroll เฉพาะส่วนรายการ/ข้อสัญญา และตรึง Footer ด้านล่าง คง scroll มือถือ `< 1024px`): [PurchaseFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseFormModal.jsx), [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx), [GoodsReceiptModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/GoodsReceiptModal.jsx), [DeliveryOrderModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/DeliveryOrderModal.jsx), [StockIssueModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/StockIssueModal.jsx), [SalePaymentModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SalePaymentModal.jsx), [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
- ทดสอบ `git diff --check` ผ่าน, `npm --prefix client run build` ผ่าน (`✓ built in 3.78s`), แพ็ก `20261230-r97` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`, `duration_ms 10244.61156`)

## 2026-12-30 (20261230-r96) · แก้ไขข้อตรวจทาน H1, H2, M1, M2, M3 และ CommandPalette
- **H1:** เปลี่ยน `loadData()` เป็น `loadDocs()` ใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx) (bulk Void/Delete) และ [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) (bulk request-approval/Void/Delete)
- **H2:** เพิ่ม `z-30!` บน `td.sticky-col-right` ขณะเปิดเมนู "จัดการ"/"ออกต่อ" ใน `SaleDocumentsPage.jsx` และ `PurchasePage.jsx`
- **M1:** แก้ `updateLayoutStyle` ใน [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx) ให้แม่แบบ `JV` ใช้ `version: 1` + `defaultPrintLayout('JV')`
- **M2:** ปรับ Dark Mode ใน [index.css](file:///D:/ppit-system/client/src/index.css) ไม่ให้ `border-color !important` ทับแถบสี `border-l-*` ของการ์ด KPI
- **M3:** ปรับ `useUnsavedGuard` และเพิ่ม `shouldMarkDirty` ใน [ConfirmModal.jsx](file:///D:/ppit-system/client/src/components/ConfirmModal.jsx), ป้องกัน `Esc` ชนปฏิทิน/ตัวเลือกใน [ThaiDateInput.jsx](file:///D:/ppit-system/client/src/components/ThaiDateInput.jsx), [PartnerPicker.jsx](file:///D:/ppit-system/client/src/components/PartnerPicker.jsx), [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx), กรอง dirty ใน `SaleDocFormModal`/`PurchaseFormModal`/`SaleContractDraftModal` และตัด `Ctrl+S` ออกจาก `SaleContractDraftModal`
- **CommandPalette:** ตัด fallback `|| r` ในรายการ "เปิดล่าสุด" ของ [CommandPalette.jsx](file:///D:/ppit-system/client/src/components/CommandPalette.jsx) ไม่ให้แสดงเมนูที่สิทธิ์ถูกถอนแล้ว
- ทดสอบ `git diff --check` ผ่าน, `npm --prefix client run build` ผ่าน (`✓ built in 3.74s`), แพ็ก `20261230-r96` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-30 (20261230-r95) · แก้ป้ายสถานะและหัวคอลัมน์ตารางสต็อก (`InventoryPage`)
- เปลี่ยนป้ายสถานะในตารางสต็อก [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx) ให้ใช้ `.badge-pill` (`inline-flex whitespace-nowrap`) และขยายคอลัมน์ `สถานะ` / `ต้นทุน / มูลค่าสต็อก` เป็น `w-32 whitespace-nowrap` ไม่ให้ตัดคำกลางบรรทัด
- ทดสอบ build (`✓ built in 4.13s`), `git diff --check` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-30 (20261230-r94) · Hotfix ปุ่มสร้างรายการแรกใน Empty State (`SaleDocumentsPage`, `PurchasePage`)
- แก้ ReferenceError ในปุ่ม `+ สร้างรายการแรก` ของ Empty State ใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx) (`setFormModal({ defaultDocType: cfg.defaultCreateType })`) และ [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) (`setFormModal`)
- ทดสอบ build (`✓ built in 3.91s`), `git diff --check` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-30 (20261230-r93) · UI/UX Productivity, Dark Mode Audit, Command Palette, Live Mini-Preview & Safety Modals
- **Phase 1 (Unified UI & Dark Mode):** นำ `.kpi-card`, `.toolbar-hd`, `.modal-header-hd`, `.modal-footer-hd` ไปใช้ในหน้าขาย/จัดซื้อ/คลัง/ภาษี/ขยายผล/คอมมิชชั่น และปรับ Dark Mode override ใน [index.css](file:///D:/ppit-system/client/src/index.css)
- **Phase 2 (Navigation & Table Productivity):** สร้าง [CommandPalette.jsx](file:///D:/ppit-system/client/src/components/CommandPalette.jsx) (`Ctrl+K` / `Cmd+K` + Recent 5 หน้า), Sticky คอลัมน์ซ้าย-ขวาใน `SaleDocumentsPage`/`PurchasePage`, Compact Toggle (`ปกติ/กระชับ`) ใน `SaleDocumentsPage`/`AccountingPage` และแยก Empty State ชัดเจน
- **Phase 3 (Print UX & Safety):** เพิ่ม Live Mini-Preview A4/A5 ใน [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx), เพิ่ม Unsaved Changes Guard + `Ctrl+S` ใน `SaleDocFormModal`/`PurchaseFormModal`/`SaleContractDraftModal` และสร้าง [ConfirmModal.jsx](file:///D:/ppit-system/client/src/components/ConfirmModal.jsx) แทน `window.confirm`
- ทดสอบ build (`✓ built in 4.24s`), `git diff --check` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-30 (20261230-r92) · Unified Enterprise UI/UX ครบ 4 เฟส
- เพิ่ม Utility Primitives มาตรฐานกลางใน [index.css](file:///D:/ppit-system/client/src/index.css) (`.kpi-card`, `.toolbar-hd`, `.badge-pill`, `.modal-header-hd`, `.modal-footer-hd`, `.form-label-hd`, `.form-input-hd`) และปรับตารางใน `.table-fit-hd` / `.card-fit-hd` ให้มีหัวตารางเด่นชัดและ Hover Highlight สม่ำเสมอทุกหน้า
- ปรับพื้นหลัง `#f8fafc` ให้ครบทุกหน้าที่เหลือใน [LoginPage.jsx](file:///D:/ppit-system/client/src/pages/LoginPage.jsx), [main.jsx](file:///D:/ppit-system/client/src/main.jsx), [VerifyPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/VerifyPage.jsx) และ [ContractsPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/ContractsPage.jsx)
- ทดสอบ build (`✓ built in 4.72s`) และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-30 (20261230-r91) · ปรับปรุง Unified Enterprise UI/UX มาตรฐานกลางทั้งระบบ
- ปรับพื้นหลังมาตรฐานเป็น `#F8FAFC` (`#f8fafc`) ใน [index.html](file:///D:/ppit-system/client/index.html), [App.jsx](file:///D:/ppit-system/client/src/App.jsx) และ [index.css](file:///D:/ppit-system/client/src/index.css)
- เพิ่ม Focus Ring (`#6366f1`) สำหรับ Input/Select/Textarea ทั่วทั้งระบบ, ปรับเงา/ขอบมนของ `.card-fit-hd` และเพิ่ม Hover/Sticky Header ของ `.table-fit-hd` ใน [index.css](file:///D:/ppit-system/client/src/index.css) โดยไม่แก้ไข Logic, API, DB หรือ Attributes ใดๆ
- Build ฝั่ง Client ผ่าน (`✓ built in 5.18s`) และแพ็กเกจ `C:\PPIT-Deploy-20261230-r91` แล้ว (รอเชื่อมต่อ VPN เพื่ออัปโหลดและรัน `install-release.cjs --test` บน VM `10.188.120.149`)

## 2026-12-29 (20261229-r90) · เพิ่มฟังก์ชันปรับแต่งระยะขอบกระดาษ & ตัวอักษรด้วยตัวเองในแม่แบบการพิมพ์
- เพิ่มแผงตั้งค่า **ระยะขอบกระดาษ (บน/ล่าง/ซ้าย/ขวา mm) + ขนาดฟอนต์ (px) + ระยะห่างบรรทัด** พร้อมปุ่มค่าสำเร็จรูปใน [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx)
- ขยาย schema ใน [server/printLayout.js](file:///D:/ppit-system/ppit-sale/server/printLayout.js) และตัวแสดงผลพิมพ์ใน [client/utils/printLayout.js](file:///D:/ppit-system/ppit-sale/client/utils/printLayout.js), [pagePrint.js](file:///D:/ppit-system/ppit-sale/client/utils/pagePrint.js), [AccountingPaper.jsx](file:///D:/ppit-system/ppit-sale/client/components/AccountingPaper.jsx), [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx), [PurchaseGrPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseGrPrintModal.jsx), [SalePrintLayoutEditor.jsx](file:///D:/ppit-system/ppit-sale/client/components/SalePrintLayoutEditor.jsx), [ReportLayoutEditor.jsx](file:///D:/ppit-system/ppit-sale/client/components/ReportLayoutEditor.jsx) ให้รองรับขอบกระดาษและฟอนต์แบบกำหนดเองพร้อมปรับงบแบ่งหน้าอัตโนมัติ
- ทดสอบ build และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-29 (20261229-r89) · เพิ่มระยะขอบบนหัวฟอร์มและแบบรายงานอีก 0.5 นิ้ว (+13 มม.)
- เพิ่มระยะขอบบน (`+13mm`) ให้หัวฟอร์มเอกสาร PPIT Sale และแบบรายงานทุกหน้าพิมพ์: [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx), [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx), [PurchaseGrPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseGrPrintModal.jsx), [DoubleEntryPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/DoubleEntryPrintModal.jsx), [Wht50TawiPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/Wht50TawiPrintModal.jsx), [AccountingPaper.jsx](file:///D:/ppit-system/ppit-sale/client/components/AccountingPaper.jsx), [ErpReportsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpReportsPage.jsx), [PeriodicReportPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PeriodicReportPage.jsx), [ReportsPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/ReportsPage.jsx), [EgpReportsPage.jsx](file:///D:/ppit-system/ppit-egp/client/pages/EgpReportsPage.jsx), [IncomingPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/IncomingPage.jsx)
- ลดความสูงหน้าและเกณฑ์แบ่งหน้าภายในลง `13mm` ในฟอร์มแบบล็อกความสูงหน้า (`SaleContractDraftModal`, `SaleDocPrintModal`, `PurchaseGrPrintModal`, `DoubleEntryPrintModal`, `AccountingPaper`) เพื่อไม่ให้ส่วนท้ายล้นหน้า
- ทดสอบ build และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-29 (20261229-r88) · ปรับผนวก ค. แบบ 2 ฝั่ง (36 งวด/หน้า) (`SaleContractDraftModal`)
- ปรับตารางเอกสารแนบท้ายสัญญา (ผนวก ค.) ใน [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx) ให้แบ่งเป็น 2 ฝั่งคู่กัน (`grid-template-columns:1fr 1fr;gap:6px`) เมื่อจำนวนงวด `>= 16` งวด (`36` งวดต่อหน้า A4: ฝั่งซ้าย 18 งวด + ฝั่งขวา 18 งวด) พร้อมแถบสรุปยอดรวมทั้งหมดด้านล่าง
- ปรับหัวตารางแบบกระชับ (`งวด`, `ชำระ/ด.`, `ไม่รวมVAT`, `เงินต้น`, `ดอกเบี้ย`, `VAT`, `คงเหลือ`) และฟอนต์ `8.6px` ให้พอดีหน้า A4 ไม่ล้นขอบ
- ทดสอบ build และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-29 (20261229-r87) · เพิ่มเอกสารแนบท้ายสัญญา (ผนวก ค.) แยกเงินต้น/ดอกเบี้ย/VAT (`SaleContractDraftModal`)
- เพิ่มตัวเลือก **`แนบผนวก ค. ตารางแยกเงินต้น/ดอกเบี้ย/VAT (ลูกค้าเอกชน)`** และช่องกำหนด **สัดส่วนเงินต้น (%)** (ค่าเริ่มต้น `89.29981%`) ใน `SaleContractDraftModal.jsx` โดยไม่แก้ไข/เพิ่มข้อมูลในฐานข้อมูล
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-29 (20261229-r86) · เรียงลำดับปุ่มออกบิลรายงวดเป็น `IV → BL → TX`
- ปรับลำดับและสีปุ่มออกบิลรายงวดใน `SaleOrdersPage.jsx` และ `SaleDocumentsPage.jsx` เป็น **`ออก IV` (`emerald`) | `ออก BL` (`green`) | `ออก TX` (`teal`)** ให้ตรงตาม Workflow Stepper
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-29 (20261229-r85) · แก้สระ/วรรณยุกต์ตัดขอบและปรับระยะห่างบรรทัดทุกฟอร์มพิมพ์ A4
- แก้ `SaleContractDraftModal.jsx`, `SaleDocPrintModal.jsx`, `PurchaseGrPrintModal.jsx`, `DoubleEntryPrintModal.jsx`, และ `Wht50TawiPrintModal.jsx` โดยเพิ่ม `line-height` ภาษาไทย (1.42–1.52) และ `padding-top` บนหัวข้อเอกสารที่อยู่ใต้ container `overflow: hidden` เพื่อป้องกันวรรณยุกต์บน (`้`, `๊`, `๋`) ถูกตัดขอบ
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r84) · ปรับความกว้างและจัดกึ่งกลางหัวตารางรายการสินค้า A4 (`SaleDocPrintModal` + `SaleContractDraftModal`)
- จัดหัวตาราง (`<th>`) ทุกคอลัมน์ให้อยู่กึ่งกลาง (`Center`) และจัดข้อมูลคอลัมน์ `จำนวน` ให้อยู่กึ่งกลาง
- ปรับความกว้างคอลัมน์เป็น `34px / auto / 46px / 48px / 88px / 92px` เพิ่มพื้นที่ให้ `รายการ / รายละเอียด` และรองรับตัวเลข 10 หลักรวม `.00` ทั้งในเอกสารขาย A4 และภาคผนวก ก. ของร่างสัญญา
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r83) · ซ่อนปุ่มอนุมัติบนใบเสร็จรับเงิน (`RC`) ที่รับชำระแล้ว
- ซ่อนปุ่ม `อนุมัติ` บน `RC` ที่เชื่อมบิลต้นทางหรือสถานะ `รับชำระครบแล้ว` ใน `SaleDocumentsPage.jsx` และตั้ง `approval_status = 'approved'` ใน `POST /api/sale/payments/multi` (`saleRoutes.js`)
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r82) · เพิ่มการดึง/อ้างอิงเอกสารต้นทางในฟอร์มสร้าง SO, IV, TX, RC (`SaleDocFormModal` + `saleRoutes`)
- เพิ่มช่อง **"ดึง / อ้างอิงข้อมูลจากเอกสารเดิม"** ใน `SaleDocFormModal.jsx` สำหรับหน้าสร้าง `SO ← QT`, `IV ← SO/QT`, `TX ← IV/SO/QT`, `RC ← TX/IV/BL` ตามรูปแบบ FlowAccount
- อัปเดต `POST /api/sale/documents` ใน `saleRoutes.js` ให้รองรับ `source_doc_id` พร้อมกฎคุมบัญชี/การเงิน: กันออกซ้ำ, กันออกทั้งก้อนเมื่อมีตารางงวด, ผูกโครงการ/สัญญา, ล้างภาษีขายยังไม่ถึงกำหนด (`IV → TX`), และตัดยอดลูกหนี้ + `autoPostSalePayment` สำหรับ `RC`
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r81) · เพิ่มตารางงวดชำระรายเดือนและปุ่มออก DO ในหน้าใบสั่งขาย (`SaleOrdersPage`)
- เพิ่มปุ่ม **`ออก DO`** ในหน้าใบสั่งขาย (`ppit-sale/client/pages/SaleOrdersPage.jsx`) เพื่อเปิด `DeliveryOrderModal` ได้โดยตรง
- แสดง **ตารางงวดชำระรายเดือน / เช่าซื้อ** (`ws.order.schedules`) ในแท็บ `งวดงาน & วางบิล` พร้อมตัวกรองสถานะและปุ่ม **`ออก BL` / `ออก IV` / `ออก TX`** ทีละงวด
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r80) · ปรับระยะห่างบรรทัด การย่อหน้า และวรรคคำภาษาไทยในร่างสัญญา (`SaleContractDraftModal`)
- ปรับ `line-height` ส่วนหัวบริษัท (`1.35` / `1.48`) และเนื้อหาสัญญา (`1.56`) ให้สระบน/วรรณยุกต์ภาษาไทยอ่านง่ายไม่ชิดกัน
- เพิ่ม `renderClauseBody()` แยกย่อหน้า `<p class="clause-p">` (`text-indent: 24px`) และข้อย่อย `<p class="clause-sub">` (`padding-left: 24px`) พร้อมตัดช่องว่างเกินหน้าคำว่า `ผู้ให้เช่า/ผู้เช่า`
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r79) · ลบเส้นคั่นประและเส้นทึบส่วนท้ายร่างสัญญา (`SaleContractDraftModal`)
- ลบเส้นประด้านบนส่วนท้าย (`.sign-section`) และเส้นทึบ `.sign-line` เหนือช่องลงนามผู้ให้เช่า/ผู้เช่าและพยานใน `ppit-sale/client/components/SaleContractDraftModal.jsx`
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r78) · อัปเกรดร่างสัญญาครบชุดตามสัญญาจริงของ PPIT (`SaleContractDraftModal`)
- เพิ่มตัวเลือก **สัญญาเช่าซื้อ (ป.พ.พ. มาตรา 572–574)** และขยายข้อสัญญาเป็น 9 ข้อครอบคลุมความรับผิดกรณีสูญหาย/เสียหาย การถูกยึดอายัด เหตุล้มละลาย สิทธิ์ติดตามยึดคืน ค่าขาดประโยชน์ ความเป็นโมฆะแยกส่วนได้ และการส่งคำบอกกล่าว
- เพิ่มช่อง **ผู้ลงนามฝั่งลูกค้าคนที่ 2**, **ชื่อ/ตำแหน่งพยาน 1–2**, ช่องระบุ **Serial Number (S/N)** ในผนวก ก. และข้อความยืนยันส่งมอบ-รับมอบท้ายผนวก ก.
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r77) · ปรับจูนการตัดหน้าและแสดงพยานท้ายเอกสารทุกหน้า (`SaleContractDraftModal`)
- ปรับ `CHARS_PER_LINE = 114`, `LINE_MM = 4.7`, `BODY_BUDGET_NORMAL = 198` ให้ตรงกับความสูงฟอนต์จริง ลดช่องว่างเกินบนหน้า 1 (ข้อ 6 สามารถอยู่ในหน้า 1 ได้)
- แสดงส่วนท้ายลงนามคู่สัญญา + พยาน 2 ช่องบนทุกหน้าของเอกสาร (`renderPageFooter(true)`) รวมถึงภาคผนวก ก และ ข
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r76) · แสดงหัวข้อถัดไปในข้อความต่อหน้าของร่างสัญญา (`SaleContractDraftModal`)
- ปรับ `.cont-next` ท้ายหน้าใน `ppit-sale/client/components/SaleContractDraftModal.jsx` ให้แสดงชื่อข้อสัญญาถัดไป (เช่น `ข้อ 6. การผิดสัญญา การผิดนัด และสิทธิบอกเลิกสัญญา / ต่อ หน้าที่ 2`) แทน `..... / ต่อ หน้าที่ 2`
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r75) · จัดหน้า A4 ร่างสัญญาครบทุกหน้า (`SaleContractDraftModal`)
- ปรับ `handlePrintContract()` ใน `ppit-sale/client/components/SaleContractDraftModal.jsx` ให้แบ่งหน้า A4 อัตโนมัติ พร้อมแสดงหัวกระดาษบริษัท เลขหน้า (`หน้า X/Y`) และท้ายลงนามผู้ให้เช่า/ผู้เช่า (พร้อมตราประทับและลายเซ็นดิจิทัล) บนทุกหน้า ทั้งหน้าเนื้อหาสัญญา ภาคผนวก ก และภาคผนวก ข (หน้าสุดท้ายของสัญญาแสดงช่องพยานเพิ่ม)
- รองรับการตัดแบ่งข้อสัญญาหรือตารางที่ยาวเกินหน้า โดยแสดง `..... / ต่อ หน้าที่ <ถัดไป>` ท้ายหน้า และ `(ต่อจากหน้าที่ <ก่อนหน้า>)` หัวหน้าถัดไป
- ทดสอบ build + `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)

## 2026-12-28 (20261228-r74) · ปรับส่วนท้ายลงนามร่างสัญญาและดึงลายเซ็นดิจิทัล (`SaleContractDraftModal`)

- ปรับ `ppit-sale/client/components/SaleContractDraftModal.jsx` ให้โหลด `approver_signature` ครบถ้วนและจัดช่องลงนามคู่สัญญาเป็น `ลงชื่อ ..........` + `( ชื่อ-นามสกุล )` ตามสัญญามาตรฐาน
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r73) · เพิ่มหัวกระดาษบริษัท (โลโก้ + ชื่อ + ที่อยู่) ในร่างสัญญา (`SaleContractDraftModal`)

- เพิ่ม `.company-band` แสดงโลโก้บริษัท, ชื่อนิติบุคคล, ที่อยู่, Tax ID, โทร และอีเมล ด้านบนสุดของร่างสัญญาใน `ppit-sale/client/components/SaleContractDraftModal.jsx`
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r72) · แก้ไขยอดรายเดือน `inclusive`, ที่อยู่บริษัท และการจัดหน้าลงนามในร่างสัญญา (`SaleContractDraftModal`)

- แก้ยอดรายเดือนในข้อ 3 ของ `SaleContractDraftModal.jsx` ไม่ให้คูณ VAT 7% ซ้ำเมื่อเป็นโหมด `inclusive`, แก้ที่อยู่บริษัทให้แสดงจังหวัด/รหัสไปรษณีย์ครบ, ผูกข้อ 8 คู่กับช่องลงนามไม่ให้หลุดไปหน้าเปล่า, และปรับหัวคอลัมน์ ผนวก ก. เป็น `ราคา/เดือน`
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r71) · เพิ่มการอ้างอิงกฎหมายไทยครบถ้วนในร่างสัญญา (`SaleContractDraftModal`)

- ปรับข้อสัญญาใน `ppit-sale/client/components/SaleContractDraftModal.jsx` เป็น 8 ข้อ อ้างอิง ป.พ.พ. (เช่าทรัพย์/จ้างทำของ/ซื้อขาย/ผิดนัด), ประมวลรัษฎากร (VAT, WHT ท.ป. 4/2528, อากรแสตมป์), พ.ร.บ. ลิขสิทธิ์, PDPA, และ พ.ร.บ. ธุรกรรมทางอิเล็กทรอนิกส์
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r70) · เพิ่มฟังก์ชันร่างสัญญาเช่า/สัญญาจ้าง (A4) ใน `SO` และคุมขั้นตอน `QT → SO`

- สร้าง `ppit-sale/client/components/SaleContractDraftModal.jsx` และเพิ่มปุ่ม `ร่างสัญญา` ใน `ppit-sale/client/pages/SaleOrdersPage.jsx` สำหรับแก้ไขข้อสัญญา 7 ข้อและพิมพ์ A4 พร้อมผนวก ก. และผนวก ข.
- ปรับ `ppit-sale/client/pages/SaleDocumentsPage.jsx` และ `ppit-sale/server/routes/saleRoutes.js` ให้บังคับแปลง `QT → SO` ก่อนจึงออกบิลรายงวด (`BL / IV / TX`) ได้
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r69) · ปรับปรุงหน้าต่างตารางงวดชำระ / ออกบิลรายงวด (`SaleDocumentsPage`)

- เพิ่มแถบสรุปยอดงวดที่ออกบิลแล้ว/คงเหลือ, ตัวกรอง `ทั้งหมด / รอออกบิล / ออกบิลแล้ว`, และปุ่มคลิกเปิดพิมพ์จากเลขเอกสารในคอลัมน์สถานะ (1 บรรทัดไม่ห่อ) ใน `ppit-sale/client/pages/SaleDocumentsPage.jsx`
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r68) · ล็อกยอด `grand_total` ตอนออกบิลจากงวดชำระให้ตรงกับ `schedule.amount` (`saleRoutes`)

- เพิ่ม guard ปรับเศษ VAT 1 สตางค์ใน `POST /api/sale/documents/:id/schedules/:scheduleId/bill` (`ppit-sale/server/routes/saleRoutes.js`) เพื่อให้ยอดบิลรายงวดตรงกับ `schedule.amount` เสมอ
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r67) · เก็บความละเอียด `unit_price` 6 ตำแหน่งสำหรับรายการเช่ารายเดือน (`saleCalc`, `saleRoutes`)

- ปรับ `computeSaleTotals` ใน `ppit-sale/client/utils/saleCalc.js` และ `ppit-sale/server/routes/saleRoutes.js` ให้เก็บ `unit_price` ที่ 6 ตำแหน่งเมื่อ `isRental && chargeType === 'recurring'` เพื่อให้ยอดรวมหลังหารเดือนตรงกับราคาขายรวมเดิม
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r66) · แก้ไข `round2 is not defined` ใน `SaleDocFormModal`

- เพิ่ม import `round2` จาก `../utils/saleCalc` ใน `ppit-sale/client/components/SaleDocFormModal.jsx`
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r65) · แบ่งตารางเอกสารแนบท้ายเป็น 2 ฝั่งสำหรับสัญญา 16–36 งวด (`SaleDocPrintModal`)

- ปรับ `ppit-sale/client/components/SaleDocPrintModal.jsx` แสดงตารางเอกสารแนบท้ายแบบ 2 ฝั่ง (ซ้าย–ขวา) อัตโนมัติเมื่อมี `16` งวดขึ้นไป ให้สัญญา 24 และ 36 เดือนจบครบในเอกสารแนบท้าย 1 แผ่น
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r64) · ปรับจำนวนงวดต่อหน้าเอกสารแนบท้ายเป็น 27 งวด/หน้า (`SaleDocPrintModal`)

- ปรับ `rowsPerAttPage` ใน `ppit-sale/client/components/SaleDocPrintModal.jsx` จาก 22 เป็น 27 งวด/หน้า A4 แนวตั้ง เพื่อไม่ให้เหลือพื้นที่ว่างด้านล่างของหน้าแนบท้าย
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r63) · เพิ่มโหมดกรอกราคาขายรวมหารเดือนอัตโนมัติในใบเสนอราคาเช่า (`SaleDocFormModal`, `SaleDocPrintModal`)

- เพิ่มตัวเลือก `กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)` เป็นค่าเริ่มต้นเมื่อสร้างเอกสารเช่าใหม่ใน `ppit-sale/client/components/SaleDocFormModal.jsx` (รองรับทั้งกรอกเองและดึงราคาจากคลังสินค้า)
- ปรับหัวคอลัมน์แบบพิมพ์เอกสารเช่าใน `ppit-sale/client/components/SaleDocPrintModal.jsx` เป็น `ราคา/เดือน` พร้อมระบุ `(N ด.)`
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r62) · แยกตารางงวดชำระ / สัญญาเช่ารายเดือนเป็นเอกสารแนบท้าย (`SaleDocPrintModal`)

- ปรับ `ppit-sale/client/components/SaleDocPrintModal.jsx` แยก `schedules` (`billing_mode !== 'standard'`) ออกมาพิมพ์เป็นหน้าเอกสารแนบท้าย (`PAYMENT SCHEDULE ATTACHMENT`) พร้อมหัวเอกสารอ้างอิง ตารางงวดแบบตัดหน้าอัตโนมัติ สรุปยอดรวม และช่องลายเซ็น ส่วนเอกสารหลักแสดงสรุปย่ออ้างอิงถึงเอกสารแนบท้าย
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r61) · ขยับตราประทับบริษัทให้อยู่เหนือเส้นเซ็น (`SaleDocPrintModal`)

- ปรับ `.sign-space` (`height: 56px; align-items: flex-end; padding-bottom: 3px;`) และ `.stamp` (`max-height: 52px; max-width: 96px;`) ใน `ppit-sale/client/components/SaleDocPrintModal.jsx` ไม่ให้ขอบล่างตราประทับทับเส้นเซ็นสีดำ
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-28 (20261228-r60) · เพิ่มความจุหน้า 1 และจัดระยะหัวบริษัทในแบบพิมพ์ Sale (`SaleDocPrintModal`)

- เพิ่มโควตาความสูงต่อหน้า A4 (`184/182 mm`) และปรับความกว้างตัดบรรทัด (`descWrapW: 64`) ใน `ppit-sale/client/components/SaleDocPrintModal.jsx` เพื่อใส่รายละเอียดรายการที่ 3 ในหน้า 1 ได้มากขึ้นก่อนตัดขึ้นหน้า 2
- ปรับบรรทัด Tax ID / โทร / อีเมล เป็น `flex-wrap` เว้นระยะอัตโนมัติแทนตัวคั่น `•` ไม่ให้จุดห้อยท้ายบรรทัด

## 2026-12-26 (20261226-r59) · ปรับปรุงแบบพิมพ์เอกสาร Sale และตัวจัดรูปสเปคครบชุด (`SaleDocPrintModal`, `ProductsPage`)

- ปรับ `ppit-sale/client/components/SaleDocPrintModal.jsx`: ย้ายตราประทับไปช่องผู้อนุมัติ, แสดงชื่อผู้จัดทำช่องกลาง, ซ่อนบัญชี/QR ใน QT, ซ่อนคอลัมน์ส่วนลดเมื่อไม่มีส่วนลด, ปรับโควตาตัดหน้า A4 ให้เต็มพื้นที่, ใช้ `@page { margin: 0; }` ตัด `about:blank`, แก้ `•` ห้อยท้ายหัวบริษัท, และจัดรูป Tax ID/อ้างอิงให้สะอาดขึ้น
- ปรับ `handleCleanFormatSpec` ใน `ppit-sale/client/pages/ProductsPage.jsx` ไม่ให้ตัดตัวเลขสเปค (`1 x 16GB`, `512 GB`, `14 inch`)
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-26 (20261226-r58) · รองรับ migration ถอด FK `employees` บน `sale_documents` ในโหมด `ppit-workspaces`

- เพิ่ม `ensureSaleDocumentsEmployeeFkDropped(schema)` ใน `server/db.js` รองรับทั้ง `employees` และ `_ppit_ref_employees` บน `sale` schema (`ppit-sale.db`) เมื่อเปิดโหมด `WORKSPACE_DB_DIR`
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-26 (20261226-r57) · แก้ไข `FOREIGN KEY constraint failed` เมื่อบันทึกเอกสาร Sale (`sale_documents`)

- ถอด Foreign Key เดิมของ `salesperson_id` และ `approver_id` ที่อ้างอิง `employees(id)` ใน `server/db.js` พร้อมเพิ่ม migration rebuild ตาราง `sale_documents` สำหรับฐานข้อมูลเดิม เพื่อรองรับการเลือกพนักงานจาก `sale_employees`
- อัปเดต `ppit-sale/server/routes/saleRoutes.js` ให้ query ชื่อ/ตำแหน่งของ `salesperson_id` และ `approver_id` จาก `sale_employees` ร่วมกับ `employees` (`COALESCE`)
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-26 (20261226-r56) · แก้ไขความผิดปกติใน Modal ทะเบียนพนักงาน (`EditableSelect`, `SignaturePad`, `EmployeesPage`)

- ปรับ `client/src/components/EditableSelect.jsx` ใช้ `appearance-none pr-9` + ไอคอน `ChevronDown` ไม่ให้ลูกศร `<select>` ชิดขอบขวา และแก้ป๊อปอัป `+ เพิ่ม/ลบ` ไม่ให้ใช้ `<form>` ซ้อน `<form>`
- ปรับ `client/src/components/SignaturePad.jsx` ใช้ `ResizeObserver` ซิงค์ความกว้าง canvas กับความกว้างจริงป้องกันภาพ/เส้นยืด และล้าง `e.target.value` หลังอัปโหลดรูปเพื่อให้อัปโหลดไฟล์เดิมซ้ำได้
- ปรับ `ppit-doc/client/pages/EmployeesPage.jsx` ให้ label ของ `ตำแหน่ง` และ `แผนก / ฝ่าย` ใช้ `font-medium` เท่ากับช่องอื่น
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-26 (20261226-r55) · ปรับหน้าต่างสร้าง/แก้ไขเอกสาร Sale (`SaleDocFormModal`)

- ปรับข้อความหัว Modal จาก `เชื่อมฐานข้อมูลลูกค้ากลาง...` เป็น `เชื่อมฐานข้อมูลคู่ค้า/ลูกค้า PPIT Sale + ทะเบียนสินค้า + สัญญา & งวดงานอัตโนมัติ` ใน `ppit-sale/client/components/SaleDocFormModal.jsx`
- ย่อ placeholder ช่องสแกนบาร์โค้ดเป็น `สแกนบาร์โค้ด (Enter)` (`w-44`) ไม่ให้ข้อความขาด
- เพิ่มระยะด้านล่างของฟอร์ม (`p-4 pb-8 space-y-3`) และปรับ sticky footer (`-mx-4 -mb-8 py-2.5`) ไม่ให้บังการ์ดสรุปยอดเงินรวมทั้งสิ้น
- เพิ่มปุ่มเรียงลำดับแถว (`ArrowUp` / `ArrowDown`) และคัดลอกแถว (`Copy`) ในรายการสินค้า/บริการ
- ทดสอบบน VM `10.188.120.149` (`install-release.cjs --test`): `vite build` + `next build` ผ่าน และ Integration Suite ผ่าน `36/36`

## 2026-12-25 (20261225-r54) · ปรับจำนวนแถวต่อหน้าในตาราง GL ให้เต็มพื้นที่ถึงด้านล่าง
- ปรับ `useAutoFitPageSize` ใน `ppit-sale/client/pages/AccountingPage.jsx` (`rowHeight: 33` สำหรับ `GL`, `maxRows: 45`) เพื่อให้แสดงรายการเต็มความสูงหน้าจอก่อนตัดหน้าถัดไป
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r53) · แก้ z-index ของ Sidebar ย่อไม่ให้หัวตารางทับ
- เพิ่ม `z-40` ให้ `<aside>` ใน `client/src/App.jsx` เพื่อให้เมนูย่อยลอยตอนย่อแถบเมนูด้านซ้ายอยู่เหนือหัวตาราง `sticky`
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r52) · แก้ปัญหา 500 `no such table` บนฐานแยกและแก้พื้นหลัง Modal
- เพิ่ม `ensureErpExtendedAndCommissionSchema('sale')` ใน `initDatabase()` ของ `server/db.js` เพื่อสร้างตารางใหม่ทั้ง 9 ตารางลง `ppit-sale.db` บนเครื่องที่แยกฐานข้อมูลแล้ว
- แก้พื้นหลัง Modal ใน `ErpExtendedPage.jsx` และ `CommissionPage.jsx` เป็น `bg-white` ทึบ
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r51) · ระบบค่าคอมมิชชั่น & Incentive พนักงานขาย
- เพิ่มตาราง `commission_rules`, `commission_targets`, `commission_records` (`server/db.js`, `server/workspaceDatabases.js`)
- เพิ่ม API คำนวณค่าคอมมิชชั่น (รองรับทั้งกำไรขั้นต้นและยอดขาย, อัตราคงที่/ขั้นบันได, Margin Floor, ปลดล็อกเมื่อรับเงิน `RC`, ออก `PV` + ลงบัญชี) ใน `ppit-sale/server/routes/commissionRoutes.js`
- เพิ่มหน้า `ppit-sale/client/pages/CommissionPage.jsx` และเชื่อมเมนู `sale_commissions` ใน `client/src/App.jsx` และ `client/src/utils/centralData.js`
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r50) · จัดระเบียบหน้าตั้งค่าข้อมูลบริษัท PPIT Sale ใหม่
- ปรับหัวข้อหน้าตั้งค่า PPIT Sale และนำช่องเฉพาะของ PPIT Doc ออกเมื่ออยู่ในโหมด `isSaleSettings` (`client/src/pages/UsersSettingsPage.jsx`)
- จัดเลย์เอาต์ข้อมูลบริษัทเป็น 3 การ์ดแยกสัดส่วน (`ข้อมูลทั่วไป โลโก้ & ผู้เสียภาษี`, `ที่อยู่สำนักงาน`, `บัญชีธนาคารของบริษัท`)
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r49) · ปรับผังบัญชี (COA Tree) ให้กระชับ ไม่เยื้องล้นจอ
- จำกัดระยะเยื้องสูงสุดของต้นไม้ผังบัญชีใน `ppit-sale/client/pages/AccountingPage.jsx` (`Math.min(depth, 4) * 14 + 8` px) และนำปุ่ม `+ สร้างผังบัญชี` ที่ซ้ำทุกโฟลเดอร์ออก เปลี่ยนเป็นปุ่ม `+ เพิ่มย่อย` ตอน hover บนแถวหมวด
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r48) · เพิ่ม 5 โมดูลใหม่ (Stock Take, Sales Return, RMA, PDC, Year-End) และจัดลำดับเมนู
- เพิ่มตารางและ API ครบทั้ง 5 โมดูล (`server/db.js`, `server/workspaceDatabases.js`, `ppit-sale/server/routes/erpExtendedRoutes.js`, `server/hardening.js`)
- เพิ่มหน้า UI `ppit-sale/client/pages/ErpExtendedPage.jsx` และเชื่อมเมนูใหม่ใน `client/src/App.jsx` กับ `client/src/utils/centralData.js`
- จัดลำดับเลขหมวดเมนู PPIT Sale `1..11` ให้เรียงถูกต้อง (แก้เลข `5.` ซ้ำ)
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r44) · ยุบรวมปุ่มคำสั่งด้านขวาบนหัวข้อหน้าเข้าเมนู Dropdown ทั้งโครงการ
- สร้าง `client/src/components/HeaderActionsDropdown.jsx` และเพิ่มโหมด `headless` ใน `AccountingPrintCenter.jsx`
- ยุบรวมกลุ่มปุ่มคำสั่งด้านขวาบน (`แบบพิมพ์เพิ่มเติม`, `ส่งออก Excel`, `+ สร้าง...`, ฯลฯ) เข้า Dropdown เดียวใน 11 หน้าหลักของ PPIT Sale (คง Workflow Stepper ไว้เหมือนเดิม)
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r43) · คืนค่า Workflow Stepper เป็นแถบปุ่มขั้นตอนแนวนอนเหมือนเดิม
- ปรับ `ppit-sale/client/components/SaleWorkflowStepper.jsx` กลับมาเป็นแถบปุ่มขั้นตอนแนวนอนวางใต้หัวข้อหน้าเหมือนรุ่น `20261225-r41`
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r42) · ปรับ Workflow Stepper เป็นเมนู Dropdown
- ปรับ `ppit-sale/client/components/SaleWorkflowStepper.jsx` ให้แสดงเป็นปุ่ม Dropdown ใต้หัวข้อหน้า ทั้งสายงานขาย (AR) และจัดซื้อ/การเงิน (AP)
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r41) · จัดตำแหน่ง Workflow Stepper ให้อยู่ใต้หัวข้อหน้าเหมือนกันทุกหน้า
- ย้าย `SaleWorkflowStepper` ลงมาวางใต้หัวข้อหน้า (ก่อนแถบ KPI) ใน `SaleDocumentsPage`, `InventoryPage`, และ `PurchasePage` ให้ตรงกับ `SaleOrdersPage`
- นำแถบขั้นตอนจัดซื้อแบบเก่าที่ซ้ำซ้อนใน `PurchasePage` ออก
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r40) · เพิ่ม Shared Workflow Stepper ครบทั้งสายงานขาย (AR) และจัดซื้อ/การเงิน (AP)
- สร้าง `ppit-sale/client/components/SaleWorkflowStepper.jsx` รองรับทั้งสายงานขาย (`QT → SO → DO → IV → BL → TX → RC`) และสายงานจัดซื้อ/การเงิน (`PR → PO → GR → EXP → PV`)
- เชื่อมใช้งานใน `SaleDocumentsPage`, `SaleOrdersPage`, `InventoryPage` (`DO` / `GR`), `PurchasePage` และส่ง `onNavigate` จาก `App.jsx`
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r39) · แก้สีและลิงก์ Workflow Stepper หน้าใบสั่งขาย (SO)
- เปลี่ยนคลาสสีปุ่ม Workflow Stepper ใน `ppit-sale/client/pages/SaleOrdersPage.jsx` เป็นคลาส Tailwind แบบ static ให้สีปุ่ม `ใบสั่งขาย (SO)` ที่ active แสดงผลชัดเจน
- ปรับลิงก์ `ใบแจ้งหนี้/วางบิล (IV/BL)` ให้ชี้ไปหน้า `sale_iv`
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r38) · นำเมนูจัดการแม่แบบเอกสาร (Print Templates) ที่ไม่ได้ใช้งานออก
- นำ `sale_settings_templates` ออกจากแถบเมนูตั้งค่าระบบ PPIT Sale (`client/src/App.jsx`, `client/src/utils/centralData.js`) เนื่องจากไม่มีแท็บ `templates` ใน `UsersSettingsPage` และระบบจัดการแม่แบบรวมอยู่ใน **ศูนย์เอกสารและรายงาน** แล้ว
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r37) · แก้ปัญหาเลือกประเภทบัญชีธนาคารของบริษัทแล้วไม่บันทึก
- แก้ไข `parseCompanyBankAccounts` ใน `client/src/utils/centralData.js` ให้เก็บฟิลด์ `account_type` ไว้ครบถ้วนไม่ถูกล้างตอน render/บันทึก
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r36) · เพิ่มช่องกรอกประเภทบัญชีในบัญชีธนาคารของบริษัท
- เพิ่มช่องเลือก `ประเภทบัญชี` (`ออมทรัพย์`, `กระแสรายวัน`, `ฝากประจำ`, `อื่นๆ`) ในหน้าตั้งค่า `บัญชีธนาคารของบริษัท` (`UsersSettingsPage.jsx`)
- แสดงประเภทบัญชีต่อท้ายชื่อธนาคารบนแบบพิมพ์เอกสารขาย (`SaleDocPrintModal.jsx`) เมื่อมีการระบุไว้
- ทดสอบบน VM `10.188.120.149` ด้วย `install-release.cjs --test` ผ่าน `36/36`

## 2026-12-25 (20261225-r35) · นำปุ่ม `+ เพิ่มบัญชีธนาคาร` ที่ซ้ำซ้อนออกจากหน้ากระทบยอดธนาคาร

- **Single Bank Source**: นำปุ่ม `+ เพิ่มบัญชีธนาคาร` และ Modal ออกมาจาก [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx) ให้จัดการบัญชีธนาคารทั้งหมดที่ `บัญชีธนาคารของบริษัท` เพียงจุดเดียว
- **Verification (`20261225-r35`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-25 (20261225-r34) · ตัดส่วน `บัญชีรับเงิน & พร้อมเพย์` ที่ซ้ำซ้อนออก ใช้ `บัญชีธนาคารของบริษัท` เพียงจุดเดียว

- **Deduplicate Bank Settings**: ตัดกล่อง `บัญชีรับเงิน & พร้อมเพย์` ที่ซ้ำซ้อนออกจากแท็บ `sale_bank` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) และเปลี่ยนชื่อแท็บเป็น `เงื่อนไขขาย & เลขรันเอกสาร` พร้อมลิงก์ไปจัดการที่ `บัญชีธนาคารของบริษัท`
- **Verification (`20261225-r34`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-24 (20261224-r33) · นำปุ่ม `ส่งออก CSV` ออกจากหน้าคู่ค้า & ลูกค้า PPIT Sale

- **Clean Action Bar**: ซ่อนปุ่ม `ส่งออก CSV` เมื่ออยู่ในโหมด `isSalePartners` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- **Verification (`20261224-r33`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-24 (20261224-r32) · แก้สคีมา Import/Export `sale_partners` ให้ตรงตารางจริง

- **Schema Fix**: ปรับ `GET /api/sale/partners/export` และ `POST /api/sale/partners/import-excel` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) ให้ใช้ `credit_days`, `website`, `notes` และเชื่อมผู้ติดต่อหลักผ่าน `sale_partner_contacts`
- **Verification (`20261224-r32`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-24 (20261224-r31) · แก้ `authenticateDownload('report')` ให้ Export Excel ทำงานทันทีไม่ค้าง

- **Middleware Factory Fix**: แก้ `authenticateDownload` เป็น `authenticateDownload('report')` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ [branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js)
- **Verification (`20261224-r31`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-24 (20261224-r30) · แก้ลำดับ Route `/api/sale/partners/export` ไม่ให้ชน `:id`

- **Route Ordering**: ย้าย `GET /api/sale/partners/export` และ `POST /api/sale/partners/import-excel` ขึ้นก่อน `GET /api/sale/partners/:id` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)
- **Verification (`20261224-r30`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-24 (20261224-r29) · เพิ่ม Import / Export Excel ครบทั้ง 4 ทะเบียนหลักของ PPIT Sale

- **Sale Partners Excel**: เพิ่ม `GET /api/sale/partners/export` และ `POST /api/sale/partners/import-excel` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) พร้อมปุ่มใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- **Products & BOQ Spec Round-trip**: เพิ่ม `รายละเอียดสเปค` ใน `GET /api/products/export` ใน [productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js)
- **Sale Employees & Signatures Excel**: เพิ่ม `GET /api/sale/employees/export` และ `POST /api/sale/employees/import-excel` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) พร้อมปุ่มใน [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx)
- **Branches & Warehouses Excel (2 Sheets)**: เพิ่ม `GET /api/branches-warehouses/export` และ `POST /api/branches-warehouses/import-excel` ใน [branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js) พร้อมปุ่มใน [BranchWarehousePage.jsx](../ppit-sale/client/pages/BranchWarehousePage.jsx)
- **Verification (`20261224-r29`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-23 (20261223-r35) · Cutover Production สำเร็จ — P0-P3 Frontend + Mojibake Fix + Menu Restructure + Terminology Alignment

- **Production Cutover**: สลับใช้งานเป็นเวอร์ชัน `20261223-r35` บน VM `10.188.120.149` สำเร็จแล้ว
  - Hub (port 80/443) + PPIT Doc + PPIT Sale + PPIT e-GP ทั้ง 4 workspaces active ใช้ r35
  - ตรวจ SHA-256 ของแพ็กเกจตรงกัน, `current` symlink ชี้ไป r35, HTTP/HTTPS 4 พอร์ตตอบ 200
  - **โครงสร้างพื้นที่ถาวร**: ย้าย uploads ไป `/var/lib/ppit/uploads`, ลบ Release เก่าทิ้ง, สร้าง SSL SAN รองรับ `10.188.120.149` และ `183.89.207.216`

### P0-P3 Frontend Tasks (รวมใน r35):
- **InventoryPage.jsx**: ปรับ `tabLabels` และหัวข้อหน้าจอ "คลังสินค้า & สต็อก (GR/DO/Stock/Serial)" แยก Tab 6 ประเภทครบ
- **SaleDocFormModal.jsx**: BL dropdown "ดึงจากใบแจ้งหนี้/ใบกำกับภาษี (IV/TX)" + `reason_text` CN/DN ตรงมาตรา 86/9, 86/10
- **AccountingPrintCenter.jsx**: เพิ่มปุ่ม FileCog ลิงก์ไป PrintTemplatesManager ใน dialog เดียวกัน
- **SaleOrdersPage.jsx**: เพิ่ม Workflow Stepper `QT → SO → DO → IV/BL → TX → RC` clickable navigation
- **Print Modals**:
  - SaleDocPrintModal: แสดง "เลขที่ 50 ทวิ" (wht_cert_no) บน TX, QR PromptPay, reason_text CN/DN
  - PurchaseGrPrintModal: DO print mode แสดง "อ้างอิง PO/WO" + Serial Number ในรายการ
  - Wht50TawiPrintModal: ตรวจสอบแบบฟอร์ม 50 ทวิ (PND3/PND53) ผ่านมาตรฐานสรรพากรแล้ว

### Fix Mojibake/Thai Encoding (2026-12-23):
- **InventoryPage.jsx**: แก้ไขข้อความไทยเพี้ยน (Mojibake) และสัญลักษณ์ ฿ ครบทุกส่วน — tab labels, buttons, table headers, loading states, confirm dialogs, CSV headers, status labels, currency symbols (`฿`), aria-labels
- **Verification**: `npm run build` (Vite) ผ่าน, ไม่พบ mojibake patterns (`เธฃ`, `เน€เธ`, `เธฟ`) คงเหลือ

### Menu Restructure (10 Groups):
- จัดกลุ่มเมนูใหม่ 10 กลุ่ม ลบเมนูซ้ำซ้อน
- ย้าย **DO (ใบส่งของ)** ไปอยู่กลุ่ม **คลังสินค้า & สต็อก** ให้สอดคล้องกับ workflow จริง (GR/DO/Stock/Serial)

### Terminology Alignment (Revenue Dept / Central Accounting Standards):
- แยก **TX (ใบกำกับภาษี)** ออกจาก **IV (ใบแจ้งหนี้)** ทุกจุดใน UI/API
- เพิ่ม **เหตุผล CN/DN** ตามมาตรา 86/9 (ลดหนี้) และ 86/10 (เพิ่มหนี้) พร้อม dropdown เลือกได้
- ปรับ **สมุดรายวัน 5 เล่ม** ให้ใช้รหัสมาตรฐาน: **UV** (ซื้อ), **SV** (ขาย), JV (ทั่วไป), PV (จ่าย), RV (รับ) — ทุกหน้าจอ/รายงาน/พิมพ์

## 2026-12-23 (20261223-r28) · แบ่งสเปคยาวข้ามหน้า, กันทับสรุปยอดหน้าสุดท้าย และลบเส้นขีดกลางตาราง

- **Split Long Specs & Last-Page Reserve**: ปรับ [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) ให้แตกบรรทัดสเปคยาวข้ามหน้าเป็น `(ต่อ)` และสำรองพื้นที่ `bottom-grid` หน้าสุดท้ายไม่ให้ซ้อนทับ
- **Vertical-Only Table Borders**: ลบเส้นแนวนอน `tbody td` ใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) และ [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- **Verification (`20261223-r28`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-23 (20261223-r27) · เพิ่มปุ่มดึงบิล TX ออกใบลดหนี้/เพิ่มหนี้ ค้นหาจากชื่อลูกค้าหรือหน่วยงาน

- **TX Picker Modal**: เพิ่มปุ่ม `ดึงจากบิล TX (ลดหนี้ / เพิ่มหนี้)` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) ค้นหาบิล TX จากชื่อลูกค้า/หน่วยงาน/เลขผู้เสียภาษี/เลขที่บิล แล้วเลือกออก CN หรือ DN ได้ทันที
- **CN/DN Form Reference & Reason**: เพิ่มแถบอ้างอิงบิล TX/IV, ตัวเลือกเหตุผลมาตรฐาน และส่ง `source_doc_id` ใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx)
- **Verification (`20261223-r27`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-23 (20261223-r26) · อนุญาตการสร้างใบลดหนี้/เพิ่มหนี้ (`CN/DN`) อ้างอิง `IV/TX` จากหน้าสร้างโดยตรง

- **Allow `CN/DN` with `source_doc_id`**: ปรับ [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js#L1426-L1432) ให้อนุญาต `sourceDocId` เฉพาะ `CN` และ `DN` ที่อ้างอิง `IV`/`TX` ที่ยังไม่ยกเลิก
- **Verification (`20261223-r26`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-23 (20261215-r34) · ปรับตัวเลือกอ้างอิง CN/DN ให้ซ่อน IV ที่ออก TX แล้วและเรียง TX ขึ้นก่อน

- **CN/DN Reference Picker**: ปรับ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้ซ่อน `IV` ที่ออก `TX` แล้ว, เรียง `TX` ขึ้นก่อน และแสดงป้าย `[ใบกำกับภาษี]` / `[ใบแจ้งหนี้]`
- **Verification**: `git diff --check -- ppit-sale/client/components/SaleDocFormModal.jsx` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r34\ppit-release.tar.gz`

## 2026-12-23 (20261215-r33) · ปรับฟอร์มเอกสารขาย/ซื้อให้ตรงหลักบัญชีไทย และแก้แบ่งหน้าพิมพ์สเปคยาวครบทุกแบบพิมพ์

- **Sale Forms (`CN/DN`, `RC`, `IV/TX`)**: เพิ่มอ้างอิง `IV/TX` + เหตุผลมาตรฐานสรรพากรใน `CN/DN` (และพิมพ์บน A4), จำกัดโหมด BOQ เฉพาะ `QT/SO` และซ่อนเครดิต/ระดับราคาคลังใน `RC/CN/DN`
- **Purchase Credit Note (`EXP_CN`)**: เพิ่มตัวเลือกอ้างอิงบิลซื้อ `EXP/AP` + เหตุผลลดหนี้ และซ่อนบาร์โค้ด/สร้างสินค้าใหม่อัตโนมัติ
- **Print Pagination**: เพิ่มการตัดแบ่งบรรทัดสเปคยาวข้ามหน้าและ `overflow: hidden` ใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx) และ [DoubleEntryPrintModal.jsx](../ppit-sale/client/components/DoubleEntryPrintModal.jsx)
- **Verification**: `git diff --check -- ppit-sale/client/components` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r33\ppit-release.tar.gz`

## 2026-12-23 (20261215-r32) · ปรับหน้าสร้างใบวางบิล (BL) ให้เป็นมาตรฐานบัญชีไทย

- **Billing Note UI**: ปรับ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) สำหรับ `BL` ให้ดึงใบแจ้งหนี้/ใบกำกับภาษี (`IV/TX`) ค้างชำระของลูกค้ารายเดียวกันมาวางบิลได้ทันที หรือสลับเป็นเพิ่มรายการอ้างอิงเอง โดยซ่อน `โหมด BOQ`, `ยิงบาร์โค้ด`, `ระดับราคาคลัง` และ `คลังสินค้า`
- **Backend**: อัปเดต `POST /api/sale/billing-notes/consolidate` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) ให้รองรับทั้ง `IV` และ `TX` พร้อมฟิลด์จากฟอร์ม
- **Verification**: `node --check`, `git diff --check` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r32\ppit-release.tar.gz`

## 2026-12-22 (20261215-r31) · แก้ปัญหาสเปคสินค้ายาวล้นตารางทับท้ายใบเสนอราคา/เอกสารขาย

- **Print Pagination**: ปรับ [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) ให้ตัดแบ่ง `description` ที่ยาวหลายสิบบรรทัดข้ามหน้าได้พร้อมแถวต่อเนื่อง `(ต่อจากรายการที่ X)` และสำรองความสูงหน้าสุดท้ายตาม `terms`, `notes`, `bankHtml`, `qrHtml` และตารางยอดรวม ป้องกันตารางทับท้ายเอกสาร
- **CSS Guard**: เพิ่ม `overflow: hidden` ให้ `.items-wrap` และ `flex-shrink: 0` ให้ `.bottom-grid` และ `.sign-grid`
- **Verification**: `git diff --check -- ppit-sale/client/components/SaleDocPrintModal.jsx` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r31\ppit-release.tar.gz`

## 2026-12-22 (20261215-r30) · แก้ปัญหาตารางและรายการตกขอบล่างด้วย Scroll + Sticky Header ครบทุกหน้า

- **UI/Layout**: ปรับ `.table-fit-hd` (`client/src/index.css`) เป็น `overflow-y: auto` + sticky `thead`, ปรับ `rowHeight` สมุดรายวันใน `AccountingPage.jsx`, และเปลี่ยน `md:overflow-hidden` เป็น `md:overflow-y-auto` ใน `AlertsPage`, `ApprovalsPage`, `DashboardPage`, `EmployeesPage`, `UsersSettingsPage`
- **Verification**: `git diff --check -- client ppit-sale ppit-doc` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r30\ppit-release.tar.gz`

## 2026-12-22 (20261222-r25) · แก้สเปคสินค้าขึ้นบรรทัดใหม่ในหน้าพิมพ์ + ปุ่มจัดรูปสเปคที่วาง

- **Multiline Spec Print**: เพิ่ม `white-space: pre-wrap;` และนับบรรทัดจริงจาก `\n` ใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) และ [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- **Clean & Format Spec Button**: เพิ่มปุ่ม `จัดรูปสเปคที่วาง` ใน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) เพื่อแยกหัวข้อและตัดข้อมูลขนส่ง/None ออกจากสเปคดิบ
- **Verification (`20261222-r25`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r24) · ขยายแนวคิดแบ่งหน้าพิมพ์ครบหัว-โครงตาราง-ท้ายทุกหน้า ไปยังทุกแบบพิมพ์และรายงาน

- **Accounting Forms (118 Forms)**: ปรับ [AccountingPaper.jsx](../ppit-sale/client/components/AccountingPaper.jsx) ให้ใช้ `@page margin: 9mm 10mm`, ล็อกความสูงหน้า `.paged`, และแสดงลายเซ็น+ท้ายหน้าทุกหน้า
- **Sale & Purchase/Inventory Documents**: เพิ่มการแบ่งหน้าตามมิลลิเมตรครบหัว-โครงตารางเต็มกรอบ-ท้ายทุกหน้าใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) และ [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx) (non-JV)
- **JE & ERP/Periodic Reports**: เพิ่มแบ่งหน้าใน [DoubleEntryPrintModal.jsx](../ppit-sale/client/components/DoubleEntryPrintModal.jsx) และปรับ `thead` repeat + `break-inside: avoid` ใน [ErpReportsPage.jsx](../ppit-sale/client/pages/ErpReportsPage.jsx), [PeriodicReportPage.jsx](../ppit-sale/client/pages/PeriodicReportPage.jsx)
- **Verification (`20261222-r24`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r23) · ปรับเกณฑ์แบ่งหน้าใบสำคัญ A4 เป็นระดับมิลลิเมตร (`158mm`)

- **Millimeter-based JV Pagination**: ปรับสูตรแบ่งหน้าใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx) ให้คำนวณความสูงจริงเป็นมิลลิเมตร (`MAX_TBODY_MM = 158mm`) เพื่อใช้พื้นที่ตารางหน้าแรกให้เต็ม ก่อนตัดขึ้นหน้า 2
- **Verification (`20261222-r23`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r22) · แบ่งหน้าพิมพ์ใบสำคัญสมุดรายวัน 5 เล่ม A4 ให้ครบหัว-โครงตาราง-ท้ายทุกหน้า

- **Multi-page JV Voucher Print**: ปรับ [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx) ให้แบ่งหน้าใบสำคัญ (`JV/PJ/SJ/PV/RV`) เมื่อรายการล้น โดยคง **หัวเอกสาร + เลขหน้า `X/Y`**, **โครงตารางเต็มกรอบ**, **ท้าย (`หมายเหตุ + ลายเซ็น 3 ช่อง`)** ครบทุกหน้า และกันกล่องลายเซ็นล้นเดี่ยวไปหน้า 2
- **Verification (`20261222-r22`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r21) · ยกระดับ UI/UX ทั้งโครงการ: Dark Mode (Print-safe), แก้ตำแหน่งปุ่ม Header และ Workflow Steppers

- **Dark Mode (Print-safe)**: เพิ่ม `.dark` CSS Tokens พร้อม `@media print` reset ใน [index.css](../client/src/index.css) และปุ่มสลับธีม `Sun/Moon` ใน [App.jsx](../client/src/App.jsx)
- **Header Alignment**: ย้าย `<AccountingPrintCenter />` ไปอยู่แถบ Action ด้านขวาใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx), [SaleOrdersPage.jsx](../ppit-sale/client/pages/SaleOrdersPage.jsx), [InventoryPage.jsx](../ppit-sale/client/pages/InventoryPage.jsx) และจัดลำดับใน [TaxReportsPage.jsx](../ppit-sale/client/pages/TaxReportsPage.jsx)
- **Workflow Steppers**: เพิ่มแถบ Workflow Stepper สำหรับจัดซื้อ (`PR → PO → WO → GR → EXP → PV`) ใน [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx) และเอกสารขาย (`QT → SO → DO → IV → BL → TX → RC`) ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)
- **Verification (`20261222-r21`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r20) · จัดเรียงปุ่มกด, กลุ่มตัวกรองวันที่ และความเรียบร้อยของปุ่มในหน้าบัญชีและระบบพิมพ์

- **Button Grouping & Ordering**: จัดลำดับกลุ่มตัวกรองวันที่และปุ่ม Secondary → Primary ใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)
- **Button Consistency**: เพิ่ม `type="button"`, `cursor-pointer`, `justify-end` และ hover states ใน [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx) และ [PrintTemplatesManager.jsx](../ppit-sale/client/components/PrintTemplatesManager.jsx)
- **Verification (`20261222-r20`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r19) · ยกระดับ UI/UX ศูนย์เอกสารและรายงาน, จัดการแม่แบบ 118 แบบพิมพ์ และ `AccountingPrintCenter`

- **PPIT Design System**: เพิ่ม [MASTER.md](../design-system/ppit-system/MASTER.md) ด้วย `ui-ux-pro-max` + `ppit-ui-design`
- **Document Center & Print Templates**: ปรับปรุง [DocumentCenterPage.jsx](../ppit-sale/client/pages/DocumentCenterPage.jsx) (Category Pills, Skeleton, Badges, Card accents) และ [PrintTemplatesManager.jsx](../ppit-sale/client/components/PrintTemplatesManager.jsx) (PaginationBar, Sticky thead, Search)
- **Company Address & Preview**: ปรับ [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx) ให้ประกอบที่อยู่บริษัทจาก `company_address_*` และปรับ Empty State
- **Verification (`20261222-r19`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r18) · เปิดใบสำคัญ A4 (5 เล่ม) ทันทีเมื่อกดพิมพ์รายแถว และเลือกเล่ม/สร้างตัวอย่างอัตโนมัติ

- **Direct Voucher Print & Auto Book**: ปรับ [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) ให้คลิกพิมพ์แถวสมุดรายวันเปิด `PurchaseGrPrintModal mode="JV"` ทันที และส่งเล่มตาม `journalTypeFilter` ไปยัง `AccountingPrintCenter` อัตโนมัติ
- **Auto-Preview**: ปรับ [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx) ให้สร้างตัวอย่างอัตโนมัติเมื่อเปิดพร้อม `initialItem`
- **Verification (`20261222-r18`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r17) · เพิ่มค้นหาใบสำคัญ, ปุ่มพิมพ์ใบสำคัญ A4 (5 เล่ม) และรหัส `UV/SV` ใน `AccountingPrintCenter`

- **AccountingPrintCenter UX**: เพิ่มช่องค้นหาใน `รายการอ้างอิง`, เพิ่มปุ่ม `พิมพ์ใบสำคัญ A4 (สมุดรายวัน 5 เล่ม)` (`PurchaseGrPrintModal mode="JV"`), และแสดง `UV ·` / `SV ·` ใน [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx)
- **Fallback & Labels**: ปรับ `l.account_name || l.account_code` ใน [accountingReports.mjs](../ppit-sale/client/utils/accountingReports.mjs) และชื่อรายงานสรุปใน [accountingForms.js](../ppit-sale/server/accountingForms.js)
- **Verification (`20261222-r17`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r16) · ลดความซ้ำซ้อนทางเข้าจัดการแม่แบบเอกสารและปรับชื่อแบบพิมพ์

- **Consolidated Print Templates Entry**: ลบแท็บ `จัดการแม่แบบเอกสาร` ที่ซ้ำซ้อนใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) ให้จัดการได้จาก **ศูนย์เอกสารและรายงาน** เพียงจุดเดียว
- **Clarified Form Titles**: ปรับชื่อ `RV` ใน [operationForms.js](../ppit-sale/server/operationForms.js) และ `GJ/SJ/PJ/CRJ/CPJ` ใน [accountingForms.js](../ppit-sale/server/accountingForms.js) ให้ชัดเจนไม่ชนกับหน้าพิมพ์ใบสำคัญรายใบ
- **Verification (`20261222-r16`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 · ระบบพิมพ์ Production ใช้ 20261222-r15 แล้ว

แพ็กเกจ 20261222-r15 จาก 7e86bcd ติดตั้งที่ /opt/ppit/releases/20261222-r15/ppit-release บน VM ตรวจ SHA-256 ผ่าน Vite และ Next build ผ่าน install-release.cjs --test 36/36 ตรวจ bash -n cutover.sh ผ่าน สลับ r14 เป็น r15 แล้ว บริการ active ทั้งสองตัว

## 2026-12-22 · ระบบพิมพ์ P6

ปรับ accountingReports ให้ใช้ excelRows ร่วมกับ tests/accountingPrint.test.js เพิ่ม printBrowser.js และ printPreview.jsx ตรวจ PDF 118 รหัสและ XLSX 99 แบบ ปรับ tests/run-isolated.js เฉพาะการทดสอบพิมพ์หลังพบ 429 ทดสอบซ้ำฐานรวม 35/35 ฐานแยก 36/36 พร้อม Chrome และ Vite build ผ่าน ดู SALE_PRINT_AUDIT.md

## 2026-12-22 · ระบบพิมพ์ P5

ReportLayoutEditor, AccountingPaper และ printLayout รองรับผังรายงาน 97 แบบ รวม JV แยกผังร่างจากผัง posted ทดสอบ PUT และคืนค่าครบ 97 รหัส ผ่าน isolated 34/34 และ Vite แก้ escape ซ้ำใน 50 ทวิ

## 2026-12-22 · ระบบพิมพ์ P4

เพิ่ม usePagePrint และตัวเลือกแม่แบบหัวไทย/ท้ายกระดาษให้ ERP รายงานตามงวด งบตามหน้าจอ บัญชีคู่ และเช็ค ค่าเดิมยังใช้ได้เมื่อไม่มีแม่แบบ ตั้งค่าที่ PrintTemplatesManager หมวดหน้าพิมพ์เฉพาะ Vite ผ่าน

## 2026-12-22 · ระบบพิมพ์ P2–P3

ปรับ App, UsersSettings, DocumentCenter และป้ายจัดการแม่แบบ แก้ ErpReports และ accountingRoutes ให้ Excel เงินประกันตรงแท็บ ส่งวันที่ให้อายุหนี้ และระบุฐานยอด TB/TB-ADJ ใน accountingReports ทดสอบ isolated 34/34 และ Vite ผ่าน

## 2026-12-22 · ระบบพิมพ์ P1

JV ที่ posted เปิด AccountingPrintCenter พร้อมรายการเดิม 50 ทวิใช้แม่แบบกลาง ปรับ PrintTemplatesManager และ erpSettingsRoutes ให้ admin หรือ can_write_sale จัดการได้ ป้องกันลบ ปิด หรือย้ายแบบมาตรฐานสุดท้าย เพิ่ม tests/api.test.js ผ่าน isolated รวม 34/34

## 2026-12-22 · [ตรวจแบบพิมพ์ PPIT Sale](SALE_PRINT_AUDIT.md)

เพิ่มตารางตรวจ 118 รหัส พร้อมจุดพิมพ์เฉพาะหน้า ผลทดสอบและข้อจำกัด ไม่มีการเปลี่ยนพฤติกรรมระบบ

## 2026-12-22 (20261222-r14) · เปลี่ยนป้ายสมุดรายวันซื้อ/ขายเป็น `UV` และ `SV`

- **Journal Book Labels**: ปรับป้ายปุ่มแยกสมุดรายวันใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) เป็น `สมุดรายวันซื้อ (UV)` และ `สมุดรายวันขาย (SV)`
- **Verification (`20261222-r14`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r13) · แยก Topbar `sale_settings` และตัดการเขียน `partners` จาก `ensureProjectForSalesOrder`

- **Sale Topbar Settings**: ปรับ `refreshSettings` ใน [App.jsx](../client/src/App.jsx) ให้ใช้ `fetchSaleSettings` ในโหมด `sale`
- **SO Project Partner Isolation**: ปรับ `ensureProjectForSalesOrder` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) ให้สร้าง/ผูก `sale_partners` (`projects.sale_partner_id`) แทน `partners` และปรับ `projects.customer_partner_id` ใน [db.js](../server/db.js) เป็น `NULL` ได้
- **Verification (`20261222-r13`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r12) · แก้ไข TDZ `Cannot access 'he' before initialization` ใน `App.jsx`

- **TDZ Fix**: เปลี่ยน `workspaceMode` เป็น `activeWorkspace` ใน `useEffect` (`refreshCentralCounts`) ของ [App.jsx](../client/src/App.jsx)
- **Verification (`20261222-r12`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r11) · ปรับตัวเลขพนักงานบนเมนูซ้ายและป้ายกำกับหน้าพนักงานโหมด PPIT Sale

- **Sale Employee Sidebar & UI**: ปรับ [App.jsx](../client/src/App.jsx) ให้ดึงจำนวนพนักงานจาก `fetchSaleEmployees` ในโหมด Sale และปรับป้ายกำกับ/คำอธิบาย/bulk delete ใน [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx) ให้แยกขาดจาก PPIT Doc
- **Verification (`20261222-r11`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r10) · รองรับการเลือกและนำเข้าหลายสาขาพร้อมกันจากหน้าต่างสาขา DBD

- **Multi-Branch DBD Import**: เพิ่ม Checkbox, `เลือกทั้งหมดที่แสดง`, `ล้างที่เลือก` และปุ่ม `นำเข้าสาขาที่เลือก (X สาขา)` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) เพื่อนำเข้าหลายสาขาของนิติบุคคลเดียวกันได้ในการค้นหาครั้งเดียว
- **Verification (`20261222-r10`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r9) · เพิ่มเพดานการค้นหาเลขผู้เสียภาษี DBD แบบหลายรายการจาก 50 เป็น 300 เลข/ครั้ง

- **Bulk DBD Limit 50 → 300**: ปรับเพดานใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx), [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ [index.js](../server/index.js) จาก `50` เป็น `300` เลข/ครั้ง
- **Verification (`20261222-r9`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r8) · แยก `sale_settings` และ `sale_employees` เข้า `ppit-sale.db`

- **Sale DB Isolation**: เพิ่มตาราง `sale_settings` และ `sale_employees` ใน [workspaceDatabases.js](../server/workspaceDatabases.js) และ [db.js](../server/db.js) พร้อม API `/api/sale/settings` และ `/api/sale/employees` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)
- **Sale Backend & Reset**: ย้ายการอ่าน/เขียนตั้งค่าธนาคาร, e-Tax XML, ลายเซ็นพนักงาน และ `sale_factory_reset` ใน [financeAdvancedRoutes.js](../ppit-sale/server/routes/financeAdvancedRoutes.js), [phase5Routes.js](../ppit-sale/server/routes/phase5Routes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) และ [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js) มาที่ `sale_settings` / `sale_employees`
- **Sale Frontend**: เพิ่ม `fetchSaleSettings()` / `fetchSaleEmployees()` ใน [centralData.js](../client/src/utils/centralData.js), ส่ง `apiBase` ให้ [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx) จาก [App.jsx](../client/src/App.jsx), ปรับ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) โหมด Sale และทุกหน้าใน `ppit-sale/client/`
- **Verification (`20261222-r8`)**: เพิ่ม test ใน [api.test.js](../tests/api.test.js), `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r7) · แก้ไข `centralEvent is not defined` ใน `PartnersPage.jsx`

- **PartnersPage Fix**: ประกาศ `const centralEvent = isSalePartners ? 'SALE_PARTNERS' : 'PARTNERS';` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) เพื่อแก้ `centralEvent is not defined` เมื่อบันทึก/ลบ/ซิงก์คู่ค้า
- **Verification (`20261222-r7`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r6) · ยืนยันฐานข้อมูลคู่ค้า PPIT Sale (`ppit-sale.db`) เป็นแกนหลักอิสระ ห้ามนำเข้าจาก PPIT Doc / PPIT e-GP

- **Remove Cross-DB Partner Import**: ลบปุ่ม `ดึงจาก PPIT Doc` ออกจาก [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) และปิด `POST /api/sale/partners/copy-from-doc` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) ด้วย `403`
- **Strict Sale Hydration**: ปรับ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้เรียกเฉพาะ `/api/sale/partners/:id` โดยไม่เรียก `/api/partners/:id`
- **Verification (`20261222-r6`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r5) · ทบทวนระบบคู่ค้า PPIT Sale ทั้งโครงการ: เชื่อม `PartnersPage` โหมด Sale + ปุ่มดึงจาก PPIT Doc

- **Sale Partners Page Routing**: ส่ง `apiBase={workspaceMode === 'sale' ? '/api/sale/partners' : '/api/partners'}` ใน [App.jsx](../client/src/App.jsx) ให้ `PartnersPage` ในโหมด Sale ใช้ `ppit-sale.db` ตรงกับทุกฟอร์ม
- **Copy From Doc UI**: เพิ่มปุ่ม **"ดึงจาก PPIT Doc"** (`POST /api/sale/partners/copy-from-doc`) ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) สำหรับโหมด PPIT Sale
- **Backend Joins**: ปรับ `product_vendors` ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js)) และ `payment_vouchers` ([purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js)) ให้ Join `sale_partners` ร่วมกับ `partners`
- **Verification (`20261222-r5`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r4) · ปิดรายการคู่ค้าขยะ `JV...` จาก FlowAccount และปรับป้ายกำกับฐานข้อมูล Sale

- **Cleanup & Import Guard**: ปรับ [db.js](../server/db.js) ตั้ง `is_active = 0` ให้ `sale_partners` ที่ชื่อเป็นเลขเอกสาร/ใบสำคัญ (`JV...`) และปรับ [flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js) ไม่ให้สร้างเลขเอกสารเป็นคู่ค้าอีก
- **PartnerPicker & Labels**: ขยายรายการแสดงผลเริ่มต้นใน [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx) เป็น 80 รายการ และปรับป้ายกำกับใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) กับ [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) จาก `ระบบกลาง` เป็น `ฐานข้อมูลคู่ค้า Sale`
- **Verification (`20261222-r4`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r3) · ตรวจสอบและเชื่อมทั้งโครงการ PPIT Sale เข้า `ppit-sale.db` (`sale_partners`)

- **Frontend Partner Integration**: ปรับ `handlePick` ใน [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx) ให้รองรับ `{ partner, contacts }` จาก `GET /api/sale/partners/:id`, ปรับการโหลดคู่ค้าใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) และเปลี่ยน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) จาก `fetchCentralPartners` เป็น `fetchSalePartners`
- **Backend `sale_partners` Joins**: เพิ่ม `LEFT JOIN sale_partners` + `COALESCE` จาก `sale_partner_id` (fallback `partners`) ใน [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) และ [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js)
- **Verification (`20261222-r3`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r2) · เชื่อม `PartnerPicker` ในฟอร์มจัดซื้อ (EXP/PO/PR/WO) และเอกสารขายเข้า `ppit-sale.db`

- **Sale Partners Picker Fix**: เพิ่ม `apiBase="/api/sale/partners"` และ `selectedPartnerId={form.sale_partner_id || ''}` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) และ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้ค้นหาและเลือกคู่ค้าจากฐานข้อมูล `ppit-sale.db` ได้ถูกต้อง
- **Verification (`20261222-r2`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-22 (20261222-r1) · ปรับเลขคุมสมุดรายวันและแบบพิมพ์ A4 สมุดรายวัน 5 เล่มตามเอกสารนำเข้า

- **Voucher Numbering**: ปรับ `generateNextJournalNumber` ใน [db.js](../server/db.js) เป็นรูปแบบ `PREFIX + YYYYMM + 0001` (`JV`, `UV`, `SV`, `PV`, `RV`) ต่อเนื่องจากเอกสารนำเข้าเดิม
- **A4 Voucher Layout**: ปรับ `GET /api/accounting/journals/:id` ([accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js)) และ `mode="JV"` ใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx) ให้แสดงหัวเอกสารตามสมุดรายวัน 5 เล่ม, ผู้ติดต่อ/Tax ID, อ้างอิง, ตารางเต็มหน้า A4, หมายเหตุ และช่องลงนาม 3 ช่อง
- **Verification (`20261222-r1`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-21 (20261221-r6) · ปลดล็อก `LIMIT 200` ของสมุดรายวันให้แสดงครบทุกรายการ

- **Full Journal Listing**: นำ `LIMIT 200` แบบตายตัวออกจาก `GET /api/accounting/journals` ใน [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js) (รองรับ `?limit=` เป็นทางเลือก) เพื่อให้แสดงรายการสมุดรายวันครบทุกเล่มและทุกงวด
- **Verification (`20261221-r6`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-21 (20261221-r5) · แสดงแถบปุ่มแยกสมุดรายวัน 5 เล่มเมื่อเข้าผ่านเมนู `สมุดรายวัน (JV)` โดยตรง

- **Toolbar Visibility Fix**: เพิ่ม `'journals'` ในเงื่อนไขแสดงแถบเครื่องมือของ [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) เพื่อแสดงปุ่มแยกสมุดรายวัน 5 เล่ม (`ทุกเล่ม`, `JV`, `PJ`, `SJ`, `PV`, `RV`) เมื่อเปิดจากเมนูด้านซ้าย (`defaultTab="journals"`)
- **Verification (`20261221-r5`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-21 (20261221-r4) · เพิ่มปุ่มแยกดูสมุดรายวันครบทั้ง 5 เล่ม (JV / PJ / SJ / PV / RV)

- **5-Book Journal Filter**: เพิ่มปุ่มแยกดูสมุดรายวันครบทั้ง 5 เล่ม (`ทุกเล่ม`, `สมุดรายวันทั่วไป (JV)`, `สมุดรายวันซื้อ (PJ)`, `สมุดรายวันขาย (SJ)`, `สมุดรายวันจ่าย (PV)`, `สมุดรายวันรับ (RV)`) พร้อมตัวนับจำนวนรายการใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)
- **Verification (`20261221-r4`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-21 (20261221-r3) · ปรับช่องเลือกโมเดล PPIT Sale AI (แชท / เสียงพูด) เป็น Dropdown จากระบบ

- **Dropdown Model Pickers**: ปรับช่อง `PPIT Sale AI (แชท — พิมพ์ถาม-ตอบ)` และ `PPIT Sale AI (เสียงพูด — MSI DGX)` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) เป็น `<select>` dropdown เลือกจากรายการโมเดลในระบบ (`aiCfg.models`) เหมือนช่องอื่น
- **Build**: `vite build` (`5.04s`) และแพ็กเกจ `C:\PPIT-Deploy-20261221-r3\ppit-release.tar.gz` เสร็จแล้ว (รอต่อ VPN เพื่อรัน `install-release.cjs --test` บน VM `10.188.120.149`)

## 2026-12-21 (20261221-r2) · แยกโมเดลแชทกับโมเดลเสียงพูดใน PPIT Sale AI Assistant

- **Split Chat vs Voice Model**: แยก `ai_sale_chat_provider` + `ai_sale_chat_model` (สำหรับโหมดพิมพ์แชท) ออกจาก `ai_sale_voice_model` (`openthai/openthai2.0-qwen3.8-27b` บน MSI DGX สำหรับโหมดพูดผ่านไมโครโฟน) ใน [aiClient.js](../server/aiClient.js), [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js), [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) และ [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- **Verification (`20261221-r2`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-21 (20261221-r1) · PPIT Sale AI Assistant ใช้ `openthai/openthai2.0-qwen3.8-27b` (MSI DGX) แทน Gemini AI พร้อมเสียงพูด

- **Sale AI Model (`openthai/openthai2.0-qwen3.8-27b`)**: เพิ่ม `ai_sale_model` ใน [aiClient.js](../server/aiClient.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) โดยให้ `chatAssistantWithAi` และ `/api/ai/status?workspace=sale` ([scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)) ใช้ Local AI (MSI DGX) โมเดล `openthai/openthai2.0-qwen3.8-27b` แทน Gemini AI สำหรับ PPIT Sale
- **Voice Mode Default**: เปิด `autoSpeak` อัตโนมัติเป็นค่าเริ่มต้นสำหรับ `PPIT Sale AI Assistant` ใน [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- **Verification (`20261221-r1`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-21 (r15) · AI OCR จับคู่และสร้างทะเบียนสินค้า/บริการ และชุด BOQ อัตโนมัติ

- **AI OCR Auto-Match**: `POST /api/purchase/ai-ocr` ใน [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js) จับคู่รายการกับ `products` อัตโนมัติ (ตาม SKU/รหัส/ชื่อ) พร้อมระบุ `is_new_product`
- **Auto-Create Products & BOQ Bundle**: `POST /api/purchase/documents` รองรับ `auto_create_products` และ `auto_create_boq_bundle` + `boq_bundle_name` เพื่อสร้างรายการลง `products` และ `product_bundle_items` ใน Transaction เดียวกันตอนบันทึกเอกสาร
- **UI**: ปรับ [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) แสดงสถานะ `ผูกคลังกลางแล้ว` / `รายการใหม่`, เลือก `สินค้า` / `บริการ` รายแถว และตัวเลือกสร้างเข้าทะเบียนกลาง / ชุด BOQ อัตโนมัติ
- **Build & Test**: เพิ่ม test ใน [api.test.js](../tests/api.test.js), `node --check` + `vite build` (`5.28s`) ผ่านแล้ว (รอต่อ VPN เพื่อรัน `install-release.cjs --test` บน VM `10.188.120.149`)
## 2026-12-18 14:21 · ระยะ 4 จัดซื้อและกระทบธนาคาร

- ผูกบรรทัด PO ก่อนรับสินค้า ตรวจรับสะสม แยกตั้งหนี้ทางตรงจาก GR และปรับยอดตั้งหนี้เมื่อสร้างหรือย้อน EXP ป้องกันจับคู่จำนวนผิด ใช้ RC/PV และรายการย่อยซ้ำ หรือยกเลิกขณะยังจับคู่ ชุดเดิมผ่าน 36/36 และชุดตรวจ 20/20 ในฐานแยก

## 2026-12-18 14:17 · ระยะ 3 ยอดเปิด บัญชี และ FlowAccount

- ยอดเปิดใช้ postJournalEntry และป้องกันยอดซ้ำ จำกัดการยกเลิก GL อัตโนมัติ แยกยอดนำเข้าและรายการ PV ออกจากการลงบัญชีย้อนหลัง ใช้ตัวสร้างรหัสคู่ค้า Sale เดิม คืนชื่อและแสดงสำเนา pre-import ชุดตรวจฐานแยกผ่าน 18/18 รวมการนำเข้า AR ซ้ำ การกู้คืนฐานทดสอบ และเรียก backfill ซ้ำ

## 2026-12-18 14:16 · ระยะ 2 คลังและขายสด

- ใช้ประวัติการเคลื่อนไหวคำนวณส่วนต่างและคืนรายคลัง เชื่อม GR, ISS, DO, TX/RC และ POS ตรวจการส่งเกินและ Serial บันทึกต้นทุนและแยกรับเงินสด ปรับการนำเข้ายอดสินค้า ชุดเดิมผ่าน 36/36 ก่อนปรับการสร้างสินค้าและต้นทุน IV→TX รอบท้าย ชุดตรวจล่าสุดผ่าน 15/17 รวมยกเลิก POS และย้อนเมื่อของไม่พอ

## 2026-12-18 14:09 · ป้องกันรับเงินซ้ำและปรับรายงานลูกหนี้

- แก้ยอด IV/TX ร่าง RC งวดงาน BL รวม เงินประกัน และยอดย้อนหลังในเครื่อง ชุดเดิมผ่าน 36/36 ชุดตรวจแยกผ่าน 9/14 รวมรับเงินพร้อมกันและย้อนบางส่วน ยังไม่ผ่าน 5 กรณี

## 2026-12-18 · เสนอแผนแก้ไข PPIT Sale

- เพิ่ม [แผนระยะ 0–6](SALE_REMEDIATION_PLAN.md) พร้อมกรอบเวลา ผู้ตรวจรับที่เสนอ เงื่อนไขตรวจยอด และวิธีย้อนกลับ เริ่มที่ความเสี่ยงรับชำระซ้ำ ยังไม่มีการแก้ระบบจริง

## 2026-12-18 · ตรวจความสอดคล้องของเอกสารและฟังก์ชัน PPIT Sale

- เพิ่ม [รายงานผลตรวจ](SALE_WORKFLOW_AUDIT.md) และ [ตารางเมนูและ API](SALE_WORKFLOW_COVERAGE.md) ครอบคลุม 11 กลุ่ม 54 เมนู และ 187 เส้นทางของโมดูล
- เพิ่มชุดตรวจแยก `tests/sale-workflow.audit.js` สำหรับปัญหาที่ตรวจพบ ชุดเดิมผ่าน 36/36 ชุดตรวจเพิ่มเติมผ่าน 1/12 ไม่ผ่าน 11/12 ไม่มีการเปลี่ยนพฤติกรรมแอปหรือข้อมูลบน VM

## 2026-12-18 · ตรวจ VM ผ่าน VPN

- ยืนยันรุ่นใช้งาน `20261215-r29` บริการทั้งสาม และผลตรวจ SQLite ของฐานจริงกับสำเนาอัตโนมัติ บันทึกปัญหาพาธสัญญาและไฟล์แนบ 4 รายการใน [ปัญหาค้าง](KNOWN_ISSUES.md) ไม่มีการแก้ไขระบบจริง

## 2026-12-18 · ตรวจความพร้อมของแพ็กเกจ 20261215-r29 และหน้าสาธารณะ

- ตรวจ SHA-256 และไฟล์เทียบโค้ด `5a9039b` ตรงกัน สร้าง React และ Hub ผ่าน ทดสอบฐานแยก 36/36 และ SSO ด้วยบัญชีจำลอง 6/6 บน Windows
- บันทึกผลตรวจ HTTPS, เส้นทางตรวจเอกสาร, dependency และข้อจำกัดการเข้า VM ในเอกสารส่งต่องาน ไม่มีการแก้โค้ดระบบหรือสลับรุ่น

## 2026-12-18 (20261215-r29) · ยืนยันการนำคอลัมน์ "ชำระ" ที่ซ้ำซ้อนออกจากตารางเอกสารขาย

- **Frontend**: ตรวจสอบ `SaleDocumentsPage.jsx` คอลัมน์ Checkbox `ชำระ` ที่ซ้ำซ้อนถูกนำออกแล้ว เหลือคอลัมน์เลือกกลางเพียง 1 คอลัมน์
- **Verification**: `git diff --check -- ppit-sale/client/pages/SaleDocumentsPage.jsx` ผ่าน, สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r29\ppit-release.tar.gz`

## 2026-12-17 (r14) · จำกัดใบวางบิล (บิลเดียว / หลายบิล) ให้อ้างอิงเฉพาะ `IV`

- **IV-Only Billing Note Consolidation**: ปรับ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) (`openConsolidateBlPicker`, `openConsolidateBlFromSelected`, ปุ่ม `วางบิลรวม`) และ `POST /api/sale/billing-notes/consolidate` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) ให้เลือกและรวมวางบิลได้เฉพาะใบแจ้งหนี้ (`IV`) เท่านั้น
- **Verification (`20261217-r14`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-17 (r13) · จำกัดบิลในหน้ารับชำระเงิน (บิลเดียว / หลายบิล) ให้อ้างอิงเฉพาะ `TX`

- **TX-Only Payment Selection**: ปรับ [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx) ให้ดึงเฉพาะบิล `TX` ที่ค้างชำระ (`doc_type=TX`) และปรับปุ่ม `รับชำระรวม` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) ให้รับชำระเฉพาะบิล `TX` (ยังคง `วางบิลรวม` บนหน้า `IV` ไว้ตามเดิม)
- **Verification (`20261217-r13`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-17 (r12) · นำปุ่ม `รับชำระ` รายแถวออกจากคอลัมน์จัดการในตารางเอกสาร

- **Row Action Cleanup**: นำปุ่ม `รับชำระ` สีเขียวรายแถวออกจากคอลัมน์ `จัดการ` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) (คงปุ่ม `รับชำระ / ออกใบเสร็จ` บนแถว `RC` ฉบับร่างและ Flow รับชำระในหน้า `RC` ไว้ตามเดิม)
- **Verification (`20261217-r12`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-17 (r11) · ปรับปุ่ม "ออกต่อ" จาก TX → RC ให้ส่ง Job ไปหน้า RC โดยคงสถานะ TX เดิม

- **TX → RC Draft Job**: ปรับ `POST /api/sale/documents/:id/convert` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) เมื่อแปลง `TX → RC` ให้สร้างเป็น `RC` สถานะ `ร่าง` (`paid_amount = 0`) โดยยังไม่ตัดยอด/เปลี่ยนสถานะ `TX` หรือลงบัญชีรับเงิน พร้อมกันส่งซ้ำ (`409`) และรองรับ `draft_receipt_id` ใน `/payments` และ `/payments/batch`
- **RC Completion UI**: ปรับ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) และ [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx) ให้ปุ่ม **"รับชำระ / ออกใบเสร็จ"** บน `RC` ฉบับร่างเปิด `SalePaymentModal` เพื่อรับชำระตาม Flow เดิมของหน้า RC
- **Verification (`20261217-r11`)**: อัปเดต [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-17 (r10) · บังคับกรอกเลขที่ใบกำกับภาษี (ผู้ขาย) `*` ในหน้า EXP/EXP_CN

- **Mandatory Vendor Tax Invoice**: เพิ่ม `*` สีแดง, `required` และ validation ห้ามเว้นว่างในช่อง `เลขที่ใบกำกับภาษี (ผู้ขาย)` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) สำหรับ `EXP` / `EXP_CN` ที่มี VAT (`vat_mode !== 'none'`) เพื่อให้เอกสารเข้าเงื่อนไขรายงานภาษีซื้อ (Input VAT / ภ.พ.30) เสมอ
- **Verification (`20261217-r10`)**: `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)

## 2026-12-17 (r9) · อัปเกรด PO → GR, GR → EXP และ Local AI (DGX) + EXP OCR

- **PO → GR**: กรอง `GET /api/inventory/pending-pos` เฉพาะ PO ที่ยังมีรายการค้างรับ (`remaining_qty > 0`), อัปเดต `warehouse_stocks.qty_on_hand` ใน Transaction เดียวกับรับเข้า/ยกเลิก ([inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js)), และปรับปรุง [GoodsReceiptModal.jsx](../ppit-sale/client/components/GoodsReceiptModal.jsx) ให้ Auto-fill คู่ค้า/โครงการ, เลือกคลังรายแถว, อ่านหน่วยจาก PO, จำกัดรับเข้าไม่เกินยอดค้าง, และตรวจ SN สำหรับสินค้า `track_serial = 1`
- **GR → EXP**: เพิ่ม `source_gr_id` / `gr_variance_reason` / `billed_amount` / `billing_status` ใน [db.js](../server/db.js), `GET /api/inventory/pending-grs`, คำนวณยอดตั้งหนี้คงเหลือ + ป้องกันเลขใบกำกับภาษีซ้ำ (`409 duplicateTaxInvoice`) ใน [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js) และตัวเลือก GR + เหตุผลส่วนต่างใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) / [api.js](../client/src/api.js)
- **Local AI (DGX) & EXP OCR**: เพิ่ม `ai_timeout_sec` (10–300s) ใน [aiClient.js](../server/aiClient.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx); เพิ่มการ map `suggested_account_code`, `suggested_wht_rate` และแสดงแบนเนอร์ `three_way_warnings` / `aiError` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx)
- **Verification (`20261217-r9`)**: `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`pass 36, fail 0`)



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
