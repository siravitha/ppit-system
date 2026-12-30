# รายการงาน PPIT Sale

## 2026-12-30 18:52 เวลาไทย · แยกโปรไฟล์ฟิลด์และหัวตารางตามประเภทเอกสาร (`20261230-r102`)
- [x] แยกโปรไฟล์ `QT/SO/IV/BL/TX/RC/CN/DN` ใน `SaleDocFormModal.jsx`
- [x] แยกโปรไฟล์ `PR/PO/WO/EXP/EXP_CN` และจำกัด `จ่ายเงินทันที/รับสต็อก` เฉพาะ `EXP` ใน `PurchaseFormModal.jsx`
- [x] ปรับหัวคอลัมน์และป้ายวันที่ใน `SaleDocumentsPage.jsx`, `PurchasePage.jsx` และ `SaleDocPrintModal.jsx`
- [x] `git diff --check`, Build (`✓ built in 4.15s`), แพ็ก `C:\PPIT-Deploy-20261230-r102` และ VM `36/36` ผ่าน
- [ ] Cutover รุ่น `20261230-r102` บน VM (รอผู้ใช้ตรวจและรันเอง)

## 2026-12-30 18:35 เวลาไทย · แก้ Tailwind `dark:` รั่ว & กันกลับรายการซ้ำ (`20261230-r101`)
- [x] เพิ่ม `@custom-variant dark (&:where(.dark, .dark *));` ใน `client/src/index.css`
- [x] กันกลับรายการซ้ำ/ซ้อน, เพิ่ม `reversed_by_entry_no`, เปิด `void` ให้ใบ `reversal` และเรียง `Dr` ก่อน `Cr`
- [x] `node --check`, `git diff --check`, Build (`✓ built in 4.38s`), แพ็ก `C:\PPIT-Deploy-20261230-r101` และ VM `36/36` ผ่าน
- [ ] Cutover รุ่น `20261230-r101` บน VM และกด `ยกเลิก (Void)` ใบทดสอบ `JV2026120001`–`JV2026120004`

## 2026-12-30 18:30 เวลาไทย · ตารางสมุดรายวันมาตรฐานบัญชี & กลับรายการ (`20261230-r100`)
- [x] เพิ่ม endpoint `POST /api/accounting/journals/:id/reverse` ใน `accountingRoutes.js`
- [x] ปรับตารางสมุดรายวัน (เยื้อง `Cr`, ยอดตรงคอลัมน์), ค้นหา, ย่อ-ขยาย, รวมยกเลิก และแถวสรุปยอดรวมใน `AccountingPage.jsx`
- [x] เพิ่ม Modal ดูรายละเอียดใบสำคัญ, Modal กลับรายการ (`JV`) และ `ConfirmModal` ยกเลิกใบสำคัญ
- [x] `node --check`, `git diff --check`, Build (`✓ built in 4.25s`), แพ็ก `C:\PPIT-Deploy-20261230-r100` และ VM `36/36` ผ่าน
- [ ] Cutover รุ่น `20261230-r100` บน VM (รอผู้ใช้ตรวจและรันเอง)

## 2026-12-30 18:11 เวลาไทย · ยกระดับระบบ Login, Security, MFA และ 4-Port SSO (`20261230-r99`)
- [x] เพิ่ม `Retry-After` / `retryAfterSec` และ `?next=sale|doc|egp` ในฝั่ง server & smoke test
- [x] อัปเดต Hub SSO return-to, พื้นหลัง `#f8fafc`, ป้ายบทบาท และแจ้งเตือน `must_change_password`
- [x] ปรับ `LoginPage.jsx`, `main.jsx`, `index.css` (Light/Dark Mode, Caps Lock, countdown, Card/NFC/Passkey UX)
- [x] อัปเกรดหน้าบังคับเปลี่ยนรหัสผ่าน (`Eye`/`EyeOff`, Caps Lock, checklist) และการ์ด `workspaceDenied` ใน `App.jsx`
- [x] `node --check`, `git diff --check`, Client build (`✓ built in 4.13s`), Next.js Hub build และ VM `36/36` ผ่าน
- [ ] Cutover รุ่น `20261230-r99` บน VM (รอผู้ใช้ตรวจและรันเอง)

## 2026-12-30 17:53 เวลาไทย · แก้การล้นขอบแนวนอนของ Product Picker (`20261230-r98`)
- [x] เพิ่ม `contain: inline-size`, `w-0 min-w-full overflow-hidden`, `min-w-0`, `shrink-0`, `overflow-x-hidden`, `title` ใน `SaleDocFormModal.jsx`
- [x] `git diff --check`, Build (`✓ built in 3.85s`), แพ็ก `C:\PPIT-Deploy-20261230-r98` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261230-r98` บน VM (รอผู้ใช้ตรวจและรันเอง)

## 2026-12-30 17:49 เวลาไทย · กระชับและจัดเรียงหน้าฟอร์ม Modal หลัก (`20261230-r97`)
- [x] ปรับขนาดกรอบและระยะห่าง Modal กลางใน `client/src/index.css`
- [x] จัดเรียงและกระชับ `PurchaseFormModal.jsx`, `SaleDocFormModal.jsx`, `GoodsReceiptModal.jsx`, `DeliveryOrderModal.jsx`, `StockIssueModal.jsx`, `SalePaymentModal.jsx`, `SaleContractDraftModal.jsx`
- [x] `git diff --check`, Build (`✓ built in 3.78s`), แพ็ก `C:\PPIT-Deploy-20261230-r97` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261230-r97` บน VM (รอผู้ใช้ตรวจและรันเอง)

## 2026-12-30 17:40 เวลาไทย · แก้ข้อตรวจทาน H1, H2, M1, M2, M3 & CommandPalette (`20261230-r96`)
- [x] H1: เปลี่ยน `loadData()` เป็น `loadDocs()` ใน `SaleDocumentsPage.jsx` และ `PurchasePage.jsx`
- [x] H2: ยก `z-30!` ให้ `td.sticky-col-right` ขณะเปิดเมนูใน `SaleDocumentsPage.jsx` และ `PurchasePage.jsx`
- [x] M1: แก้ `JV` layout ใน `PrintTemplatesManager.jsx` ให้ใช้ `version: 1` + `defaultPrintLayout('JV')`
- [x] M2: คงสี `border-l-*` ของการ์ด KPI ใน Dark Mode (`client/src/index.css`)
- [x] M3: ปรับ `useUnsavedGuard` / `shouldMarkDirty`, ป้องกัน `Esc` ชน popover และปิด `Ctrl+S` ใน `SaleContractDraftModal.jsx`
- [x] CommandPalette: กรองรายการเปิดล่าสุดตามสิทธิ์ปัจจุบัน (ตัด fallback `|| r`)
- [x] Build (`✓ built in 3.74s`), `git diff --check`, แพ็ก `C:\PPIT-Deploy-20261230-r96` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261230-r96` บน VM (รอผู้ใช้ตรวจและรันเอง)

## 2026-12-30 17:27 เวลาไทย · แก้ป้ายสถานะตารางสต็อกไม่ให้ตัดบรรทัด (`20261230-r95`)
- [x] ปรับป้ายสถานะเป็น `.badge-pill` และขยายคอลัมน์ `w-32 whitespace-nowrap` ใน [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx)
- [x] Build (`✓ built in 4.13s`), `git diff --check`, แพ็ก `C:\PPIT-Deploy-20261230-r95` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261230-r95` บน VM (รอคำสั่งยืนยัน)

## 2026-12-30 17:17 เวลาไทย · Hotfix Empty State (`20261230-r94`)
- [x] แก้ `openCreateModal` ใน `SaleDocumentsPage.jsx` และ `setFormTarget` ใน `PurchasePage.jsx` เป็น `setFormModal`
- [x] Build (`✓ built in 3.91s`), `git diff --check`, แพ็ก `C:\PPIT-Deploy-20261230-r94` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261230-r94` บน VM (รอคำสั่งยืนยัน)

## 2026-12-30 17:13 เวลาไทย · UI/UX Productivity, Dark Mode, Command Palette & Safety (`20261230-r93`)
- [x] Phase 1: Rollout `.kpi-card`/`.toolbar-hd`/`.modal-header-hd` และ Dark Mode Audit
- [x] Phase 2: `CommandPalette` (`Ctrl+K`), Sticky Left/Right Columns, Compact Toggle และ Empty State แยกตามเงื่อนไข
- [x] Phase 3: Live Mini-Preview A4/A5, Unsaved Changes Guard (`Ctrl+S` / `Esc`) และ `ConfirmModal` แทน `window.confirm`
- [x] Build (`✓ built in 4.24s`), `git diff --check`, แพ็ก `C:\PPIT-Deploy-20261230-r93` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261230-r93` บน VM (รอคำสั่งยืนยัน)

## 2026-12-30 12:53 เวลาไทย · Unified Enterprise UI/UX ครบ 4 เฟส (`20261230-r92`)
- [x] Phase 1–4: เพิ่ม Enterprise UI Primitives กลาง, มาตรฐานตาราง/ตัวกรอง/Modal และปรับ `#f8fafc` ครบทุกหน้า
- [x] Build ฝั่ง Client (`✓ built in 4.72s`), แพ็ก `C:\PPIT-Deploy-20261230-r92` และทดสอบ `install-release.cjs --test` บน VM `10.188.120.149` (`36/36` ผ่าน)
- [x] Cutover รุ่น `20261230-r92` บน VM ด้วยคำสั่ง `sudo` (`ppit-workspaces` & `ppit-hub` active)

## 2026-12-30 12:49 เวลาไทย · ปรับปรุง Unified Enterprise UI/UX (`20261230-r91`)
- [x] ปรับพื้นหลัง `#F8FAFC`, Focus Ring ของฟอร์ม, เงา/ขอบมนการ์ด และ Hover/Sticky Header ตารางใน [index.html](file:///D:/ppit-system/client/index.html), [App.jsx](file:///D:/ppit-system/client/src/App.jsx), [index.css](file:///D:/ppit-system/client/src/index.css)
- [x] Build ฝั่ง Client (`✓ built in 5.18s`) และแพ็กเกจ `C:\PPIT-Deploy-20261230-r91\ppit-release.tar.gz`
- [ ] ต่อ VPN แล้วอัปโหลดขึ้น VM `10.188.120.149` เพื่อรัน `install-release.cjs --test` และ Cutover

## 2026-12-29 15:23 เวลาไทย · เพิ่มฟังก์ชันปรับแต่งขอบกระดาษ & ตัวอักษรในแม่แบบ (`20261229-r90`)
- [x] เพิ่มแผงตั้งค่าขอบกระดาษ (บน/ล่าง/ซ้าย/ขวา), ฟอนต์, ระยะบรรทัด และ presets ใน [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx)
- [x] เชื่อม `margins`/`typography` กับ server validation, print modals, `AccountingPaper`, `pagePrint` และการคำนวณแบ่งหน้าอัตโนมัติ
- [x] Build ฝั่ง Client (`✓ built in 5.34s`), แพ็ก `C:\PPIT-Deploy-20261229-r90` และทดสอบ `install-release.cjs --test` บน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261229-r90` บน VM ด้วยคำสั่ง `sudo`

## 2026-12-29 13:18 เวลาไทย · เพิ่มระยะขอบบนหัวฟอร์มและแบบรายงาน +0.5 นิ้ว (`20261229-r89`)
- [x] เพิ่มระยะขอบบน `+13mm` และปรับงบความสูงแบ่งหน้า `-13mm` ในฟอร์มและรายงานทั้ง 11 ไฟล์
- [x] Build ฝั่ง Client (`✓ built in 5.84s`), แพ็ก `C:\PPIT-Deploy-20261229-r89` และทดสอบ `install-release.cjs --test` บน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261229-r89` บน VM ด้วยคำสั่ง `sudo`

## 2026-12-29 13:12 เวลาไทย · ปรับผนวก ค. แบบ 2 ฝั่ง (`20261229-r88`)
- [x] แบ่งตารางผนวก ค. เป็น 2 ฝั่งเมื่อ `>= 16` งวด (`36` งวดต่อหน้า A4) + แถบ Grand Total ใน [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
- [x] Build ฝั่ง Client (`✓ built in 4.92s`), แพ็ก `C:\PPIT-Deploy-20261229-r88` และทดสอบ `install-release.cjs --test` บน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] Cutover รุ่น `20261229-r88` บน VM ด้วยคำสั่ง `sudo`

## 2026-12-29 13:09 เวลาไทย · เพิ่มผนวก ค. ตารางแยกเงินต้น/ดอกเบี้ย/VAT (`20261229-r87`)
- [x] เพิ่มตัวเลือก `แนบผนวก ค.` + ช่องปรับ `สัดส่วนเงินต้น (%)` (ค่าเริ่มต้น `89.29981%`) และการแบ่งหน้า A4 ใน `SaleContractDraftModal.jsx`
- [x] Build client (`4.55s`), แพ็กเกจ `20261229-r87`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261229-r87` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-29 12:41 เวลาไทย · เรียงปุ่มออกบิลรายงวดเป็น IV → BL → TX (`20261229-r86`)
- [x] ปรับลำดับและสีปุ่มเป็น `ออก IV | ออก BL | ออก TX` ใน `SaleOrdersPage.jsx` และ `SaleDocumentsPage.jsx`
- [x] Build client (`4.85s`), แพ็กเกจ `20261229-r86`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261229-r86` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-29 12:34 เวลาไทย · แก้สระ/วรรณยุกต์ตัดขอบและปรับระยะห่างบรรทัดทุกฟอร์มพิมพ์ (`20261229-r85`)
- [x] ตรวจสอบและปรับ `line-height` + `padding-top` ป้องกันวรรณยุกต์บนถูกตัดในฟอร์มพิมพ์ทั้ง 5 ไฟล์ (`SaleContractDraftModal`, `SaleDocPrintModal`, `PurchaseGrPrintModal`, `DoubleEntryPrintModal`, `Wht50TawiPrintModal`)
- [x] Build client (`4.92s`), แพ็กเกจ `20261229-r85`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261229-r85` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 15:34 เวลาไทย · ปรับความกว้างและจัดกึ่งกลางหัวตารางรายการสินค้า A4 (`20261228-r84`)
- [x] จัดหัวตาราง (`<th>`) ทุกคอลัมน์กึ่งกลาง + `จำนวน` กึ่งกลาง + ปรับความกว้างคอลัมน์ `34px / auto / 46px / 48px / 88px / 92px` ใน `SaleDocPrintModal.jsx` และ `SaleContractDraftModal.jsx`
- [x] Build client (`4.78s`), แพ็กเกจ `20261228-r84`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r84` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 15:25 เวลาไทย · ซ่อนปุ่มอนุมัติบน RC ที่รับชำระครบแล้ว (`20261228-r83`)
- [x] ซ่อนปุ่ม `อนุมัติ` บน `RC` ที่รับชำระครบแล้ว/เชื่อมบิลต้นทางใน `SaleDocumentsPage.jsx` และตั้ง `approval_status = 'approved'` ใน `saleRoutes.js`
- [x] Build client (`4.69s`), แพ็กเกจ `20261228-r83`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r83` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 15:11 เวลาไทย · ดึงเอกสารต้นทางในฟอร์มสร้าง SO / IV / TX / RC (`20261228-r82`)
- [x] อัปเดต Backend `POST /api/sale/documents` ใน `saleRoutes.js` ให้รองรับการดึง/อ้างอิง `SO ← QT`, `IV ← SO/QT`, `TX ← IV/SO/QT`, `RC ← TX/IV/BL` พร้อมเชื่อมบัญชี/AR/VAT ถูกต้อง
- [x] เพิ่มตัวเลือกดึงข้อมูลจากเอกสารเดิมใน `SaleDocFormModal.jsx`
- [x] Build client (`4.45s`), แพ็กเกจ `20261228-r82`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r82` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 14:17 เวลาไทย · เพิ่มตารางงวดรายเดือนและปุ่มออก DO ในหน้า SO (`20261228-r81`)
- [x] เพิ่มปุ่ม `ออก DO` และ `DeliveryOrderModal` ใน `SaleOrdersPage.jsx`
- [x] แสดงตารางงวดชำระรายเดือน (`ws.order.schedules`) พร้อมปุ่ม `ออก BL / IV / TX` รายงวดในหน้า `SaleOrdersPage.jsx`
- [x] Build client (`4.50s`), แพ็กเกจ `20261228-r81`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r81` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:55 เวลาไทย · ปรับระยะห่างบรรทัดและย่อหน้าภาษาไทย (`20261228-r80`)
- [x] ปรับ `line-height` หัวกระดาษและเนื้อหาสัญญา (`1.56`) + แยกย่อหน้า/ข้อย่อยให้ย่อหน้าตรงกันทุกข้อ + ลบช่องว่างเกิน
- [x] Build client (`4.58s`), แพ็กเกจ `20261228-r80`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r80` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:49 เวลาไทย · ลบเส้นส่วนท้ายร่างสัญญา (`20261228-r79`)
- [x] ลบเส้นประด้านบนส่วนท้ายและเส้นทึบเหนือ `ลงชื่อ ..........` ทั้ง 4 ช่องใน `SaleContractDraftModal.jsx`
- [x] Build client (`4.52s`), แพ็กเกจ `20261228-r79`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r79` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:41 เวลาไทย · อัปเกรดร่างสัญญาตามสัญญาจริง (`20261228-r78`)
- [x] เพิ่มประเภทสัญญาเช่าซื้อ (ป.พ.พ. ม.572–574) และข้อสัญญา 9 ข้อป้องกันความเสี่ยงครบถ้วน
- [x] เพิ่มช่องผู้ลงนามฝั่งลูกค้าคนที่ 2, ชื่อ/ตำแหน่งพยาน, Serial Number (S/N) และข้อความรับมอบในผนวก ก.
- [x] Build client (`4.83s`), แพ็กเกจ `20261228-r78`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r78` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:27 เวลาไทย · ปรับจูนการตัดหน้าและแสดงพยานทุกหน้า (`20261228-r77`)
- [x] ปรับค่าประมาณความสูงข้อความ (`CHARS_PER_LINE = 114`, `LINE_MM = 4.7`) ไม่ให้ตัดหน้าเร็วเกินไป
- [x] แสดงส่วนท้ายพร้อมช่องลงนามพยานบนทุกหน้าของเอกสารร่างสัญญา (รวมภาคผนวก)
- [x] Build client (`4.70s`), แพ็กเกจ `20261228-r77`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r77` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:23 เวลาไทย · แสดงหัวข้อถัดไปในข้อความต่อหน้า (`20261228-r76`)
- [x] ปรับข้อความท้ายหน้าของร่างสัญญาให้ระบุชื่อข้อสัญญาถัดไป (`<ชื่อข้อ> / ต่อ หน้าที่ X`) ใน `SaleContractDraftModal.jsx`
- [x] Build client (`4.66s`), แพ็กเกจ `20261228-r76`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r76` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:18 เวลาไทย · จัดหน้า A4 ร่างสัญญาครบทุกหน้า (`20261228-r75`)
- [x] เพิ่มหัวกระดาษ (โลโก้/ข้อมูลบริษัท/เลขที่สัญญา/`หน้า X/Y`) และท้ายลงนามบนทุกหน้าของเอกสารร่างสัญญา (เนื้อหาสัญญา + ภาคผนวก ก + ภาคผนวก ข) ใน `SaleContractDraftModal.jsx`
- [x] เพิ่มการแบ่งข้อสัญญาและตารางภาคผนวกข้ามหน้า พร้อมข้อความ `..... / ต่อ หน้าที่ ...` และ `(ต่อจากหน้าที่ ...)`
- [x] Build client (`4.47s`), แพ็กเกจ `20261228-r75`, และทดสอบ `install-release.cjs --test` บน VM ผ่าน `36/36` (`fail 0`)
- [ ] Cutover รุ่น `20261228-r75` ขึ้นระบบจริงบน VM `10.188.120.149`

## 2026-12-28 13:15 เวลาไทย · ปรับส่วนท้ายลงนามร่างสัญญา (`20261228-r74`)

- [x] ดึง `approver_signature` และจัดรูปแบบช่องลงนามคู่สัญญาใน `SaleContractDraftModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r74` บน VM `10.188.120.149`

## 2026-12-28 13:12 เวลาไทย · เพิ่มหัวกระดาษบริษัทในแบบพิมพ์ร่างสัญญา (`20261228-r73`)

- [x] เพิ่มหัวกระดาษบริษัท (โลโก้ + ชื่อ + ที่อยู่ + ช่องทางติดต่อ) ใน `SaleContractDraftModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r73` บน VM `10.188.120.149`

## 2026-12-28 13:08 เวลาไทย · แก้ไขยอดรายเดือน, ที่อยู่บริษัท, และการจัดหน้าลงนามในร่างสัญญา (`20261228-r72`)

- [x] แก้ยอดรายเดือนโหมด `inclusive`, ที่อยู่บริษัท, การจัดหน้าลงนาม, และ ผนวก ก. ใน `SaleContractDraftModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r72` บน VM `10.188.120.149`

## 2026-12-28 13:02 เวลาไทย · อัปเดตร่างสัญญาใน `SO` ให้อ้างอิงกฎหมายไทยครบถ้วน (`20261228-r71`)

- [x] เพิ่มอ้างอิงกฎหมายไทย 8 ข้อสัญญาใน `ppit-sale/client/components/SaleContractDraftModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r71` บน VM `10.188.120.149`

## 2026-12-28 12:58 เวลาไทย · เพิ่มฟังก์ชันร่างสัญญาใน `SO` และคุมขั้นตอน `QT → SO` (`20261228-r70`)

- [x] สร้าง `SaleContractDraftModal.jsx` และเพิ่มปุ่ม `ร่างสัญญา` ใน `SaleOrdersPage.jsx`
- [x] คุมขั้นตอน `QT → SO` ก่อนออกบิลรายงวดใน `SaleDocumentsPage.jsx` และ `saleRoutes.js`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r70` บน VM `10.188.120.149`

## 2026-12-28 12:45 เวลาไทย · ปรับปรุง Modal ตารางงวดชำระ / ออกบิลรายงวด (`20261228-r69`)

- [x] เพิ่มแถบสรุป, ตัวกรองสถานะ, และปุ่มคลิกพิมพ์เลขเอกสาร 1 บรรทัดใน `ppit-sale/client/pages/SaleDocumentsPage.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r69` บน VM `10.188.120.149`

## 2026-12-28 12:38 เวลาไทย · ล็อกยอด `grand_total` ตอนออกบิลจากงวดชำระ (`20261228-r68`)

- [x] เพิ่ม guard ปรับเศษ VAT ใน `schedules/:scheduleId/bill` (`saleRoutes.js`)
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r68` บน VM `10.188.120.149`

## 2026-12-28 12:25 เวลาไทย · เก็บความละเอียด `unit_price` 6 ตำแหน่งในโหมดเช่ารายเดือน (`20261228-r67`)

- [x] เก็บ `unit_price` 6 ตำแหน่งใน `computeSaleTotals` (`saleCalc.js` และ `saleRoutes.js`)
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r67` บน VM `10.188.120.149`

## 2026-12-28 12:06 เวลาไทย · แก้ไข `round2 is not defined` ใน `SaleDocFormModal` (`20261228-r66`)

- [x] เพิ่ม import `round2` ใน `ppit-sale/client/components/SaleDocFormModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r66` บน VM `10.188.120.149`

## 2026-12-28 12:02 เวลาไทย · แบ่งตารางเอกสารแนบท้ายเป็น 2 ฝั่งอัตโนมัติเมื่อมี 16 งวดขึ้นไป (`20261228-r65`)

- [x] เพิ่มตาราง 2 ฝั่ง (ซ้าย–ขวา) ในเอกสารแนบท้ายสำหรับ `schedules.length >= 16` ใน `ppit-sale/client/components/SaleDocPrintModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r65` บน VM `10.188.120.149`

## 2026-12-28 11:56 เวลาไทย · ปรับจำนวนงวดต่อหน้าในเอกสารแนบท้ายให้เต็มหน้ากระดาษ (`20261228-r64`)

- [x] ปรับ `rowsPerAttPage` เป็น 27 งวด/หน้า A4 แนวตั้งใน `ppit-sale/client/components/SaleDocPrintModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r64` บน VM `10.188.120.149`

## 2026-12-28 11:50 เวลาไทย · เพิ่มโหมด "กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)" สำหรับใบเสนอราคาเช่า (`20261228-r63`)

- [x] เพิ่มโหมด `กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)` ใน `ppit-sale/client/components/SaleDocFormModal.jsx`
- [x] แสดง `ราคา/เดือน` และ `(N ด.)` ในแบบพิมพ์เอกสารเช่า `ppit-sale/client/components/SaleDocPrintModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r63` บน VM `10.188.120.149`

## 2026-12-28 11:40 เวลาไทย · แยกตารางงวดชำระ / สัญญาเช่ารายเดือนเป็นเอกสารแนบท้าย (`20261228-r62`)

- [x] แยกตาราง `schedules` เป็นหน้าเอกสารแนบท้าย (`PAYMENT SCHEDULE ATTACHMENT`) ใน `ppit-sale/client/components/SaleDocPrintModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r62` บน VM `10.188.120.149`

## 2026-12-28 11:32 เวลาไทย · ขยับตราประทับบริษัทให้อยู่เหนือเส้นเซ็นในแบบพิมพ์ Sale (`20261228-r61`)

- [x] ปรับขนาดและตำแหน่งตราประทับให้อยู่เหนือเส้นเซ็นใน `ppit-sale/client/components/SaleDocPrintModal.jsx`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r61` บน VM `10.188.120.149`

## 2026-12-28 11:25 เวลาไทย · เพิ่มความจุหน้า 1 และแก้ตัวคั่น `•` หัวบริษัทในแบบพิมพ์ Sale (`20261228-r60`)

- [x] เพิ่มโควตาความสูงหน้า A4 และปรับ `descWrapW` ใน `ppit-sale/client/components/SaleDocPrintModal.jsx`
- [x] แก้บรรทัด Tax ID / โทร / อีเมล ไม่ให้มี `•` ห้อยท้ายบรรทัด
- [x] Local `vite build` ผ่าน (`4.89s`) และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261228-r60\ppit-release.tar.gz`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261228-r60` บน VM `10.188.120.149`

## 2026-12-26 13:24 เวลาไทย · ปรับปรุงแบบพิมพ์เอกสาร Sale และตัวจัดรูปสเปคครบชุด (`20261226-r59`)

- [x] ย้ายตราประทับไปช่องผู้อนุมัติ, แสดงชื่อผู้จัดทำช่องกลาง, ซ่อนบัญชี/QR ใน `QT`, และซ่อน `ส่วนลด` เมื่อเป็น 0 ใน `SaleDocPrintModal.jsx`
- [x] ปรับโควตาตัดหน้า A4 (`172 mm`), ตัด `about:blank`, แก้ `•` ห้อยท้าย, และจัดรูป Tax ID/อ้างอิงใน `SaleDocPrintModal.jsx`
- [x] แก้ `handleCleanFormatSpec` ใน `ProductsPage.jsx` ไม่ให้ตัดตัวเลขสเปค
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261226-r59` บน VM `10.188.120.149`

## 2026-12-26 13:06 เวลาไทย · แก้ไข migration `sale_documents` สำหรับโหมดแยกฐานข้อมูล `ppit-workspaces` (`20261226-r58`)

- [x] เพิ่ม `ensureSaleDocumentsEmployeeFkDropped('sale')` รองรับ `_ppit_ref_employees` ใน `server/db.js`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261226-r58` บน VM `10.188.120.149`

## 2026-12-26 13:02 เวลาไทย · แก้ไข `FOREIGN KEY constraint failed` เมื่อบันทึกเอกสาร Sale (`20261226-r57`)

- [x] ถอด FK เก่า (`employees(id)`) ของ `salesperson_id` / `approver_id` และเพิ่ม migration ตาราง `sale_documents` ใน `server/db.js`
- [x] อัปเดต `LEFT JOIN sale_employees` ใน `ppit-sale/server/routes/saleRoutes.js`
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261226-r57` บน VM `10.188.120.149`

## 2026-12-26 12:55 เวลาไทย · แก้ไขความผิดปกติใน Modal ทะเบียนพนักงาน (`20261226-r56`)

- [x] แก้ลูกศร `<select>` ชิดขอบขวาและ `<form>` ซ้อน `<form>` ใน `client/src/components/EditableSelect.jsx`
- [x] แก้สัดส่วน canvas ของ `SignaturePad` ด้วย `ResizeObserver` และรีเซ็ต input file หลังอัปโหลด
- [x] ปรับน้ำหนัก label ใน `ppit-doc/client/pages/EmployeesPage.jsx` ให้สม่ำเสมอ
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261226-r56` บน VM `10.188.120.149`

## 2026-12-26 12:20 เวลาไทย · ปรับหน้าต่างสร้าง/แก้ไขเอกสาร Sale (`20261226-r55`)

- [x] ปรับคำอธิบายหัว Modal เป็นฐานข้อมูล PPIT Sale ใน `ppit-sale/client/components/SaleDocFormModal.jsx`
- [x] แก้ placeholder ช่องสแกนบาร์โค้ดไม่ให้ถูกตัด (`สแกนบาร์โค้ด (Enter)`, `w-44`)
- [x] เพิ่มระยะด้านล่างของฟอร์มและปรับ sticky footer ไม่ให้บังการ์ดสรุปยอดเงินรวมทั้งสิ้น
- [x] เพิ่มปุ่มเลื่อนแถวขึ้น/ลง และคัดลอกแถวรายการสินค้า/บริการ
- [x] บิลด์และทดสอบบน VM `10.188.120.149` (`install-release.cjs --test` ผ่าน `36/36`)
- [ ] รอผู้ใช้รันคำสั่ง `sudo` cutover รุ่น `20261226-r55` บน VM `10.188.120.149`

## 2026-12-25 12:48 เวลาไทย · ปรับแถวตาราง GL ให้เต็มหน้าจอก่อนตัดหน้า (`20261225-r54`)
- [x] ปรับ `useAutoFitPageSize` ใน [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx#L205-L210)
- [x] Build แพ็กเกจ `20261225-r54` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r54` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 12:41 เวลาไทย · แก้ `z-index` ของ Sidebar ย่อ (`20261225-r53`)
- [x] เพิ่ม `z-40` ให้ `<aside>` ใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx#L1237)
- [x] Build แพ็กเกจ `20261225-r53` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r53` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 12:38 เวลาไทย · แก้ 500 `no such table` บนฐานแยกและพื้นหลัง Modal (`20261225-r52`)
- [x] เพิ่ม `ensureErpExtendedAndCommissionSchema('sale')` ใน [db.js](file:///D:/ppit-system/server/db.js)
- [x] แก้ Modal `bg-white` ใน [ErpExtendedPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpExtendedPage.jsx) และ [CommissionPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/CommissionPage.jsx)
- [x] Build แพ็กเกจ `20261225-r52` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r52` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 12:24 เวลาไทย · ระบบค่าคอมมิชชั่น & Incentive (`20261225-r51`)
- [x] เพิ่มตารางใน [db.js](file:///D:/ppit-system/server/db.js) และ [workspaceDatabases.js](file:///D:/ppit-system/server/workspaceDatabases.js)
- [x] สร้าง API คำนวณและออก PV ใน [commissionRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/commissionRoutes.js)
- [x] สร้างหน้า UI ใน [CommissionPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/CommissionPage.jsx) และเชื่อมเมนูใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx)
- [x] Build แพ็กเกจ `20261225-r51` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r51` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 12:15 เวลาไทย · จัดระเบียบหน้าตั้งค่าข้อมูลบริษัท PPIT Sale (`20261225-r50`)
- [x] ปรับหัวข้อ ซ่อนช่อง PPIT Doc และจัดเลย์เอาต์ 3 การ์ดใน [UsersSettingsPage.jsx](file:///D:/ppit-system/client/src/pages/UsersSettingsPage.jsx)
- [x] Build แพ็กเกจ `20261225-r50` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r50` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 11:25 เวลาไทย · ปรับผังบัญชี (COA Tree) ให้กระชับ (`20261225-r49`)
- [x] จำกัดระยะเยื้องต้นไม้ผังบัญชีและเปลี่ยนปุ่มสร้างย่อยเป็น hover ใน [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx)
- [x] Build แพ็กเกจ `20261225-r49` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r49` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 11:22 เวลาไทย · เพิ่ม 5 โมดูลใหม่และจัดลำดับเลขแถบเมนู (`20261225-r48`)
- [x] เพิ่มสคีมาฐานข้อมูลใน [db.js](file:///D:/ppit-system/server/db.js) และลงทะเบียน `saleTables` ใน [workspaceDatabases.js](file:///D:/ppit-system/server/workspaceDatabases.js)
- [x] สร้าง API routes ใน [erpExtendedRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/erpExtendedRoutes.js) และ UI ใน [ErpExtendedPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpExtendedPage.jsx)
- [x] เชื่อมเมนูและจัดลำดับเลขหมวด `1..11` ใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx) และ [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js)
- [x] Build แพ็กเกจ `20261225-r48` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r48` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:55 เวลาไทย · ยุบรวมปุ่มคำสั่งหัวข้อหน้าเข้าเมนู Dropdown ทั้งโครงการ (`20261225-r44`)
- [x] สร้าง [HeaderActionsDropdown.jsx](file:///D:/ppit-system/client/src/components/HeaderActionsDropdown.jsx) และรองรับ `headless` ใน [AccountingPrintCenter.jsx](file:///D:/ppit-system/ppit-sale/client/components/AccountingPrintCenter.jsx)
- [x] ติดตั้งใช้งานครบทั้ง 11 หน้าที่มีกลุ่มปุ่มคำสั่งด้านขวาบน (ไม่แก้ Workflow Stepper)
- [x] Build แพ็กเกจ `20261225-r44` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r44` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:45 เวลาไทย · คืนค่า Workflow Stepper เป็นแถบปุ่มขั้นตอนแนวนอน (`20261225-r43`)
- [x] คืนค่า [SaleWorkflowStepper.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleWorkflowStepper.jsx) เป็นแถบปุ่มขั้นตอนแนวนอนเหมือนรุ่น `20261225-r41`
- [x] Build แพ็กเกจ `20261225-r43` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r43` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:42 เวลาไทย · ปรับ Workflow Stepper เป็นเมนู Dropdown (`20261225-r42`)
- [x] ปรับ [SaleWorkflowStepper.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleWorkflowStepper.jsx) เป็นเมนู Dropdown
- [x] Build แพ็กเกจ `20261225-r42` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r42` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:38 เวลาไทย · จัดตำแหน่ง Workflow Stepper ให้อยู่ใต้หัวข้อหน้า (`20261225-r41`)
- [x] ย้าย `<SaleWorkflowStepper />` ไว้ใต้หัวข้อหน้าใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx), [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx), [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) และตัดแถบเดิมที่ซ้ำออก
- [x] Build แพ็กเกจ `20261225-r41` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r41` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:35 เวลาไทย · เพิ่ม Shared Workflow Stepper ครบทั้ง AR และ AP (`20261225-r40`)
- [x] สร้าง [SaleWorkflowStepper.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleWorkflowStepper.jsx) รองรับ `ar` (`QT → SO → DO → IV → BL → TX → RC`) และ `ap` (`PR → PO → GR → EXP → PV`)
- [x] ติดตั้งใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx), [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx), [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx), [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) และ [App.jsx](file:///D:/ppit-system/client/src/App.jsx)
- [x] Build แพ็กเกจ `20261225-r40` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r40` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:28 เวลาไทย · แก้สีและลิงก์ Workflow Stepper หน้าใบสั่งขาย (`20261225-r39`)
- [x] แก้คลาสสี Tailwind แบบ static และลิงก์ `sale_iv` ใน [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx#L341-L366)
- [x] Build แพ็กเกจ `20261225-r39` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r39` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:24 เวลาไทย · นำเมนู `จัดการแม่แบบเอกสาร (Print Templates)` ออก (`20261225-r38`)
- [x] นำ `sale_settings_templates` ออกจาก [App.jsx](file:///D:/ppit-system/client/src/App.jsx) และ [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js)
- [x] Build แพ็กเกจ `20261225-r38` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r38` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:15 เวลาไทย · แก้ปัญหาเลือกประเภทบัญชีแล้วไม่บันทึก (`20261225-r37`)
- [x] แก้ไข `parseCompanyBankAccounts` ใน [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js) ให้เก็บ `account_type`
- [x] Build แพ็กเกจ `20261225-r37` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r37` และรีสตาร์ต `ppit-workspaces ppit-hub` บน VM

## 2026-12-25 10:05 เวลาไทย · เพิ่มช่องกรอกประเภทบัญชีในบัญชีธนาคารของบริษัท (`20261225-r36`)
- [x] เพิ่มช่องเลือก `ประเภทบัญชี` (`ออมทรัพย์`, `กระแสรายวัน`, `ฝากประจำ`, `อื่นๆ`) ใน [UsersSettingsPage.jsx](file:///D:/ppit-system/client/src/pages/UsersSettingsPage.jsx)
- [x] แสดงประเภทบัญชีบนแบบพิมพ์เอกสารขายใน [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx)
- [x] Build แพ็กเกจ `20261225-r36` และทดสอบบน VM `10.188.120.149` (`36/36` ผ่าน)
- [ ] รันคำสั่ง `sudo` cutover รุ่น `20261225-r36` บน VM

## 2026-12-25 09:58 เวลาไทย · นำปุ่ม `+ เพิ่มบัญชีธนาคาร` ออกจากหน้ากระทบยอดธนาคาร (`20261225-r35`)

- [x] นำปุ่ม `+ เพิ่มบัญชีธนาคาร` และ `bankModal` ออกจาก [FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261225-r35`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261225-r35`

## 2026-12-25 09:50 เวลาไทย · ตัดส่วน `บัญชีรับเงิน & พร้อมเพย์` ที่ซ้ำซ้อนออก (`20261225-r34`)

- [x] ตัดกล่อง `บัญชีรับเงิน & พร้อมเพย์` ที่ซ้ำซ้อนออกจาก `sale_bank` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] รัน `vite build` (`5.14s`) และแพ็ก `C:\PPIT-Deploy-20261225-r34\ppit-release.tar.gz`
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261225-r34`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261225-r34`

## 2026-12-24 20:18 เวลาไทย · นำปุ่ม `ส่งออก CSV` ออกจากหน้าคู่ค้า & ลูกค้า PPIT Sale (`20261224-r33`)

- [x] ซ่อนปุ่ม `ส่งออก CSV` ในโหมด `isSalePartners` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261224-r33`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261224-r33`

## 2026-12-24 20:16 เวลาไทย · แก้สคีมา Import/Export `sale_partners` (`20261224-r32`)

- [x] ปรับคอลัมน์ `sale_partners` (`credit_days`, `website`, `notes`) และเชื่อม `sale_partner_contacts` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)
- [x] รัน `node --check` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261224-r32`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261224-r32`

## 2026-12-24 20:11 เวลาไทย · แก้ `authenticateDownload('report')` ใน Export Excel (`20261224-r31`)

- [x] แก้ `authenticateDownload` → `authenticateDownload('report')` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ [branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js)
- [x] รัน `node --check` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261224-r31`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261224-r31`

## 2026-12-24 20:04 เวลาไทย · แก้ลำดับ Route `/api/sale/partners/export` ไม่ให้ชน `:id` (`20261224-r30`)

- [x] ย้าย `/api/sale/partners/export` และ `/api/sale/partners/import-excel` ขึ้นก่อน `:id` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)
- [x] รัน `node --check` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261224-r30`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261224-r30`

## 2026-12-24 19:57 เวลาไทย · เพิ่ม Import / Export Excel ครบทั้ง 4 ทะเบียนหลักของ PPIT Sale (`20261224-r29`)

- [x] เพิ่ม Import / Export Excel สำหรับ **คู่ค้า & ลูกค้า Sale** ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] เพิ่มคอลัมน์ `รายละเอียดสเปค` ใน Export/Import **สินค้า & BOQ** ใน [productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js)
- [x] เพิ่ม Import / Export Excel สำหรับ **พนักงาน & ลายเซ็นดิจิทัล Sale** ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx)
- [x] เพิ่ม Import / Export Excel (2 ชีต) สำหรับ **สาขา & คลังสินค้า** ใน [branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js) และ [BranchWarehousePage.jsx](../ppit-sale/client/pages/BranchWarehousePage.jsx)
- [x] ตรวจ `node --check`, `vite build` (`4.75s`) และแพ็ก `C:\PPIT-Deploy-20261224-r29\ppit-release.tar.gz`
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261224-r29`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261224-r29`

## 2026-12-23 10:30 เวลาไทย · ดำเนินงาน P1-P3 Frontend Tasks ต่อจาก Session ใหม่ (`20261223-p1-p3`)

- [x] **InventoryPage.jsx**: ปรับ `tabLabels` และหัวข้อหน้าจอให้ครบถ้วน: "คลังสินค้า & สต็อก (GR/DO/Stock/Serial)" และแยก Tab `stock`, `receipts (GR)`, `deliveries (DO)`, `issues (ISS)`, `movements`, `serials`
- [x] **SaleDocFormModal.jsx**: ปรับข้อความ BL dropdown เป็น "ดึงจากใบแจ้งหนี้/ใบกำกับภาษี (IV/TX)" และตรวจสอบ `reason_text` ของ CN/DN ให้ตรงตามมาตรา 86/9 และ 86/10
- [x] **AccountingPrintCenter.jsx**: เพิ่มปุ่มลิงก์ (FileCog) ไปยัง `PrintTemplatesManager` ภายในหน้าเดียวกัน (ใช้ API เดิม ห้ามแก้ Backend)
- [x] **SaleOrdersPage.jsx**: เพิ่ม Workflow Stepper แสดงลำดับ `QT → SO → DO → IV/BL → TX → RC` และตรวจสอบ Milestone/Retention tabs
- [x] **SaleDocPrintModal.jsx**: เพิ่มแสดง "เลขที่ 50 ทวิ" (wht_cert_no) ในหน้าพิมพ์ TX
- [x] **PurchaseGrPrintModal.jsx**: เพิ่มแสดง "อ้างอิง PO" และ "อ้างอิง WO" ใน DO print mode + Serial Number ในรายการสินค้า
- [x] **Wht50TawiPrintModal.jsx**: ตรวจสอบแบบฟอร์มหนังสือรับรองการหักภาษี ณ ที่จ่าย ให้ตรงตามมาตรฐานกรมสรรพากร (PND3/PND53) - ผ่านแล้ว
- [x] `npm run build` (Vite) - Build ผ่านสมบูรณ์

## 2026-12-23 18:12 เวลาไทย · แก้สเปคยาวทับสรุปยอดหน้าสุดท้าย + แบ่งสเปคยาวข้ามหน้า + ลบเส้นขีดกลางตาราง (`20261223-r28`)

- [x] แตกสเปคยาวข้ามหน้าเป็น `(ต่อ)` และสำรองพื้นที่ `bottom-grid` หน้าสุดท้ายใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx)
- [x] ลบเส้นขีดแนวนอนใน `tbody td` และสำรองพื้นที่ท้ายตารางใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) กับ [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261223-r28`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261223-r28`

## 2026-12-23 18:02 เวลาไทย · เพิ่มปุ่มดึงบิล TX ออกใบลดหนี้/เพิ่มหนี้ ค้นหาจากชื่อลูกค้าหรือหน่วยงาน (`20261223-r27`)

- [x] เพิ่มปุ่ม `ดึงจากบิล TX (ลดหนี้ / เพิ่มหนี้)` + Modal ค้นหาชื่อลูกค้า/หน่วยงาน ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)
- [x] เพิ่มแถบอ้างอิง TX/IV, เหตุผลมาตรฐาน และเชื่อม `source_doc_id` ใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx)
- [x] รัน `vite build` (`4.77s`) และแพ็ก `C:\PPIT-Deploy-20261223-r27\ppit-release.tar.gz`
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261223-r27`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261223-r27`

## 2026-12-23 17:51 เวลาไทย · ปลดบล็อกการสร้างใบลดหนี้/เพิ่มหนี้ (`CN/DN`) อ้างอิง `IV/TX` จากหน้าสร้าง (`20261223-r26`)

- [x] ปรับ `POST /api/sale/documents` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js#L1426-L1432) ให้อนุญาต `sourceDocId` สำหรับ `CN/DN` ที่อ้างอิง `IV/TX`
- [x] ตรวจ `node --check` และแพ็ก `C:\PPIT-Deploy-20261223-r26\ppit-release.tar.gz`
- [x] รัน `install-release.cjs --test` บน VM `10.188.120.149` (`20261223-r26`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261223-r26`

## 2026-12-23 08:02 เวลาไทย · ปรับตัวเลือกอ้างอิง CN/DN ให้ซ่อน IV ที่ออก TX แล้วและเรียง TX ขึ้นก่อน (`20261215-r34`)

- [x] ซ่อน `IV` ที่ออก `TX` แล้ว, เรียง `TX` ขึ้นก่อน และติดป้าย `[ใบกำกับภาษี]` / `[ใบแจ้งหนี้]` ใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx)
- [x] ตรวจ `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r34\ppit-release.tar.gz`

## 2026-12-23 07:56 เวลาไทย · ปรับฟอร์มเอกสารขาย/ซื้อให้ตรงหลักบัญชีไทย และแก้แบ่งหน้าพิมพ์สเปคยาวครบทุกแบบพิมพ์ (`20261215-r33`)

- [x] เพิ่มตัวเลือกอ้างอิง `IV/TX` และเหตุผล `CN/DN` ใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) และพิมพ์ลง A4 ใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx)
- [x] จำกัดโหมด BOQ เฉพาะ `QT/SO` (ซ่อนใน `IV/TX/RC/CN/DN/BL`) และซ่อนเครดิต/ระดับราคาคลังใน `RC`
- [x] เพิ่มตัวเลือกอ้างอิง `EXP/AP` และเหตุผลใน `EXP_CN` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx)
- [x] เพิ่มการแบ่งบรรทัดสเปคข้ามหน้า + `overflow: hidden` ใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx) และ [DoubleEntryPrintModal.jsx](../ppit-sale/client/components/DoubleEntryPrintModal.jsx)
- [x] ตรวจ `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r33\ppit-release.tar.gz`

## 2026-12-23 07:38 เวลาไทย · ปรับหน้าสร้างใบวางบิล (BL) ให้เป็นมาตรฐานบัญชีไทย (`20261215-r32`)

- [x] เพิ่มโหมดดึงใบแจ้งหนี้/ใบกำกับภาษี (`IV/TX`) ค้างชำระมาวางบิล และโหมดเพิ่มรายการอ้างอิงเองใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx)
- [x] ซ่อน `โหมด BOQ`, `ยิงบาร์โค้ด`, `ระดับราคาคลัง`, `คลังสินค้า` และแถบกำไรขั้นต้นเมื่อเปิดเอกสาร `BL`
- [x] ขยาย `POST /api/sale/billing-notes/consolidate` ให้รองรับ `TX` และฟิลด์จากฟอร์มใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js)
- [x] ตรวจ `node --check`, `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r32\ppit-release.tar.gz`

## 2026-12-22 22:25 เวลาไทย · แก้ปัญหาสเปคสินค้ายาวล้นตารางทับท้ายใบเสนอราคา/เอกสารขาย (`20261215-r31`)

- [x] เพิ่มการแบ่งบรรทัด `description` ของรายการเดียวข้ามหน้า (`cont-row` + `(ต่อจากรายการที่ X)`) และคำนวณ `MAX_LAST_PAGE_MM` ใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx)
- [x] เพิ่ม `overflow: hidden` ให้ `.items-wrap` และ `flex-shrink: 0` ให้ `.bottom-grid` / `.sign-grid`
- [x] ตรวจ `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r31\ppit-release.tar.gz`

## 2026-12-22 22:02 เวลาไทย · แก้ปัญหาตารางและรายการตกขอบล่างด้วย Scroll + Sticky Header ครบทุกหน้า (`20261215-r30`)

- [x] ปรับ `.table-fit-hd` (`overflow-y: auto` + sticky `thead`) ใน [index.css](../client/src/index.css)
- [x] ปรับ `rowHeight` แท็บ `journals` ใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)
- [x] เปลี่ยน `md:overflow-hidden` เป็น `md:overflow-y-auto` ใน `AlertsPage`, `ApprovalsPage`, `DashboardPage`, `EmployeesPage` และ `UsersSettingsPage`
- [x] ตรวจ `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r30\ppit-release.tar.gz`

## 2026-12-22 17:25 เวลาไทย · แก้สเปคสินค้าขึ้นบรรทัดใหม่ในหน้าพิมพ์ + ปุ่มจัดรูปสเปคที่วาง (`20261222-r25`)

- [x] เพิ่ม `white-space: pre-wrap;` และนับบรรทัดจริงจาก `\n` ใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx) และ [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- [x] เพิ่มปุ่ม `จัดรูปสเปคที่วาง` ใน [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r25`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r25`

## 2026-12-22 17:15 เวลาไทย · ขยายแนวคิดแบ่งหน้าพิมพ์ A4/A5 ครบหัว-โครงตาราง-ท้ายทุกหน้า ไปยังทุกแบบพิมพ์และรายงาน (`20261222-r24`)

- [x] ปรับ [AccountingPaper.jsx](../ppit-sale/client/components/AccountingPaper.jsx) ให้ครบหัว-โครงตาราง-ลายเซ็น-ท้ายหน้าทุกหน้า (`@page 9mm 10mm`)
- [x] เพิ่มแบ่งหน้าตามมิลลิเมตรครบหัว-โครงตาราง-ท้ายทุกหน้าใน [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx), [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx), [DoubleEntryPrintModal.jsx](../ppit-sale/client/components/DoubleEntryPrintModal.jsx)
- [x] ปรับ `thead` repeat และ `break-inside: avoid` ใน [ErpReportsPage.jsx](../ppit-sale/client/pages/ErpReportsPage.jsx) และ [PeriodicReportPage.jsx](../ppit-sale/client/pages/PeriodicReportPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r24`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r24`

## 2026-12-22 17:04 เวลาไทย · ปรับเกณฑ์แบ่งหน้าใบสำคัญ A4 เป็นระดับมิลลิเมตร (`158mm`) (`20261222-r23`)

- [x] ปรับการคำนวณความจุต่อหน้าเป็นมิลลิเมตร (`MAX_TBODY_MM = 158mm`) ใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r23`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r23`

## 2026-12-22 16:58 เวลาไทย · แบ่งหน้าพิมพ์ใบสำคัญ A4 (`JV/PJ/SJ/PV/RV`) ให้ครบหัว-โครงตาราง-ท้ายทุกหน้า (`20261222-r22`)

- [x] เพิ่ม Multi-page pagination พร้อมหัวเอกสาร, เลขหน้า `X/Y`, โครงตารางเต็มหน้า และท้าย (`หมายเหตุ + ลายเซ็น`) ทุกหน้าใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r22`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r22`

## 2026-12-22 16:48 เวลาไทย · ยกระดับ UI/UX ทั้งโครงการ: Dark Mode, Header Alignment และ Workflow Steppers (`20261222-r21`)

- [x] เพิ่ม Dark Mode CSS tokens (`.dark`) + `@media print` reset ใน [index.css](../client/src/index.css) และปุ่ม `Sun/Moon` ใน [App.jsx](../client/src/App.jsx)
- [x] ย้าย `<AccountingPrintCenter />` ไปอยู่แถบ Action ด้านขวาใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx), [SaleOrdersPage.jsx](../ppit-sale/client/pages/SaleOrdersPage.jsx), [InventoryPage.jsx](../ppit-sale/client/pages/InventoryPage.jsx) และ [TaxReportsPage.jsx](../ppit-sale/client/pages/TaxReportsPage.jsx)
- [x] เพิ่ม Workflow Stepper (`PR → PO → WO → GR → EXP → PV` และ `QT → SO → DO → IV → BL → TX → RC`) ใน [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx) และ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r21`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r21`

## 2026-12-22 16:15 เวลาไทย · จัดเรียงปุ่มกดและตำแหน่งการจัดวางในหน้าบัญชีและระบบพิมพ์ (`20261222-r20`)

- [x] จัดลำดับ `[ช่วงวันที่] → [ปุ่ม Secondary] → [ปุ่ม Primary]` ใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)
- [x] ปรับ `type="button"`, `cursor-pointer` และ `justify-end` ใน [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx) กับ [PrintTemplatesManager.jsx](../ppit-sale/client/components/PrintTemplatesManager.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r20`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r20`

## 2026-12-22 16:05 เวลาไทย · ออกแบบ Design System และยกระดับ UI/UX ศูนย์เอกสาร, แม่แบบ 118 แบบพิมพ์ (`20261222-r19`)

- [x] จัดทำ [MASTER.md](../design-system/ppit-system/MASTER.md) ด้วย `ui-ux-pro-max` + `ppit-ui-design`
- [x] ปรับปรุง UI/UX [DocumentCenterPage.jsx](../ppit-sale/client/pages/DocumentCenterPage.jsx) และ [PrintTemplatesManager.jsx](../ppit-sale/client/components/PrintTemplatesManager.jsx)
- [x] ปรับ `company_address_*` fallback และ Empty State ใน [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r19`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r19`

## 2026-12-22 15:32 เวลาไทย · เปิดใบสำคัญ A4 (5 เล่ม) ทันทีและเลือกเล่ม/สร้างตัวอย่างอัตโนมัติ (`20261222-r18`)

- [x] เปิด `PurchaseGrPrintModal mode="JV"` ทันทีเมื่อคลิกพิมพ์แถวสมุดรายวัน และ map `journalTypeFilter` ใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)
- [x] เพิ่ม auto-preview เมื่อเปิดพร้อม `initialItem` ใน [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r18`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r18`

## 2026-12-22 15:25 เวลาไทย · เพิ่มค้นหาใบสำคัญ, ปุ่มพิมพ์ใบสำคัญ A4 (5 เล่ม) และรหัส `UV/SV` (`20261222-r17`)

- [x] เพิ่มช่องค้นหา `รายการอ้างอิง`, ปุ่ม `พิมพ์ใบสำคัญ A4 (สมุดรายวัน 5 เล่ม)` และแสดง `UV/SV` ใน [AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx)
- [x] ปรับ `account_name || account_code` ใน [accountingReports.mjs](../ppit-sale/client/utils/accountingReports.mjs) และชื่อรายงานสรุปใน [accountingForms.js](../ppit-sale/server/accountingForms.js)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r17`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r17`

## 2026-12-22 15:18 เวลาไทย · ลดความซ้ำซ้อนทางเข้าจัดการแม่แบบเอกสารและปรับชื่อแบบพิมพ์ (`20261222-r16`)

- [x] ลบแท็บ `จัดการแม่แบบเอกสาร` ที่ซ้ำซ้อนออกจาก [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] ปรับชื่อ `RV` และ `GJ/SJ/PJ/CRJ/CPJ` ใน [operationForms.js](../ppit-sale/server/operationForms.js) และ [accountingForms.js](../ppit-sale/server/accountingForms.js)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r16`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r16`

## 2026-12-22 · ระบบพิมพ์ Production ใช้ 20261222-r15 แล้ว

แพ็กเกจ 20261222-r15 จาก 7e86bcd ติดตั้งที่ /opt/ppit/releases/20261222-r15/ppit-release บน VM ตรวจ SHA-256 ผ่าน Vite และ Next build ผ่าน install-release.cjs --test 36/36 ตรวจ bash -n cutover.sh ผ่าน สลับ r14 เป็น r15 แล้ว บริการ active ทั้งสองตัว ยืนยัน current และโปรเซสทั้งสองใช้ r15 จาก 7e86bcd แล้ว ห้ามสลับซ้ำหรือเอา r14 ออกเพราะ r15 เชื่อม uploads ไป r14 ตรวจ HTTP ภายในและ HTTPS ภายนอก 4 พอร์ตได้ 200 เมื่อข้ามการตรวจ CA เครื่อง Windows ไม่เชื่อถือ root แต่ลายนิ้วมือใบรับรองตรงกับ VM ทุกพอร์ต ไฟล์ JS หลักและตัวจัดการแม่แบบตรงกับรุ่นใหม่ ยังไม่ทดสอบล็อกอินจริง ควรจัดการใบรับรองและย้าย uploads ไปพื้นที่ถาวรก่อนเก็บกวาดรุ่นเก่า

## 2026-12-22 · ระบบพิมพ์ P6

ปรับ accountingReports ให้ใช้ excelRows ร่วมกับ tests/accountingPrint.test.js เพิ่ม printBrowser.js และ printPreview.jsx ตรวจ PDF 118 รหัสและ XLSX 99 แบบ ปรับ tests/run-isolated.js เฉพาะการทดสอบพิมพ์หลังพบ 429 ทดสอบซ้ำฐานรวม 35/35 ฐานแยก 36/36 พร้อม Chrome และ Vite build ผ่าน ดู SALE_PRINT_AUDIT.md P1–P6 เสร็จในโค้ด ยังไม่ deploy หรือสลับรุ่น ควรตรวจภาพเอกสารจริงและระยะขอบเครื่องพิมพ์ก่อนใช้งานจริง ห้ามถือว่า r14 รวมการแก้รอบนี้

## 2026-12-22 · ระบบพิมพ์ P5

ReportLayoutEditor, AccountingPaper และ printLayout รองรับผังรายงาน 97 แบบ รวม JV แยกผังร่างจากผัง posted ทดสอบ PUT และคืนค่าครบ 97 รหัส ผ่าน isolated 34/34 และ Vite แก้ escape ซ้ำใน 50 ทวิ 50 ทวิและฉลากสินทรัพย์มีผังเฉพาะ ต่อ P6 ตรวจการพิมพ์ในเบราว์เซอร์และส่งออก

## 2026-12-22 · ระบบพิมพ์ P4

เพิ่ม usePagePrint และตัวเลือกแม่แบบหัวไทย/ท้ายกระดาษให้ ERP รายงานตามงวด งบตามหน้าจอ บัญชีคู่ และเช็ค ค่าเดิมยังใช้ได้เมื่อไม่มีแม่แบบ ตั้งค่าที่ PrintTemplatesManager หมวดหน้าพิมพ์เฉพาะ Vite ผ่าน บาร์โค้ดคงขนาดกระดาษเฉพาะ ต่อ P5–P6 ผังรายงานและทดสอบฐานแยก

## 2026-12-22 · ระบบพิมพ์ P2–P3

ปรับ App, UsersSettings, DocumentCenter และป้ายจัดการแม่แบบ แก้ ErpReports และ accountingRoutes ให้ Excel เงินประกันตรงแท็บ ส่งวันที่ให้อายุหนี้ และระบุฐานยอด TB/TB-ADJ ใน accountingReports ทดสอบ isolated 34/34 และ Vite ผ่าน ต่อ P4–P6 ตรวจการตั้งค่าหน้าเฉพาะ ผัง และ PDF ยังไม่ขึ้นระบบจริง

## 2026-12-22 · ระบบพิมพ์ P1

JV ที่ posted เปิด AccountingPrintCenter พร้อมรายการเดิม 50 ทวิใช้แม่แบบกลาง ปรับ PrintTemplatesManager และ erpSettingsRoutes ให้ admin หรือ can_write_sale จัดการได้ ป้องกันลบ ปิด หรือย้ายแบบมาตรฐานสุดท้าย เพิ่ม tests/api.test.js ผ่าน isolated รวม 34/34 รอตรวจ build และผล PDF ต่อ P2–P6 ข้อสังเกตใน SALE_PRINT_AUDIT เป็นสถานะก่อนแก้

## 2026-12-22 · [ตรวจแบบพิมพ์ PPIT Sale](SALE_PRINT_AUDIT.md)

- [x] ตรวจทะเบียน 118 รหัสและจุดพิมพ์แยก ทดสอบ API และ accountingPrint ผ่าน 34/34 ต่อโหมดฐานรวมและฐานแยก
- [ ] หากดำเนินการต่อ ให้เทียบผลพิมพ์ JV และ 50 ทวิทุกทางเข้าด้วยข้อมูลทดสอบ

## 2026-12-22 14:26 เวลาไทย · เปลี่ยนป้ายสมุดรายวันซื้อ/ขายเป็น `UV` และ `SV` (`20261222-r14`)

- [x] เปลี่ยนป้ายปุ่มใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) เป็น `สมุดรายวันซื้อ (UV)` และ `สมุดรายวันขาย (SV)`
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r14`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r14`

## 2026-12-22 14:17 เวลาไทย · แยก Topbar `sale_settings` และตัดการเขียน `partners` จาก SO Project (`20261222-r13`)

- [x] ปรับ `refreshSettings` ใน [App.jsx](../client/src/App.jsx) ให้ใช้ `fetchSaleSettings` ในโหมด `sale`
- [x] ปรับ `ensureProjectForSalesOrder` ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js)) ให้ใช้ `sale_partners` และปรับ `projects.customer_partner_id` ([db.js](../server/db.js)) ให้รองรับ `NULL`
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r13`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r13`

## 2026-12-22 14:11 เวลาไทย · แก้ไข TDZ `workspaceMode` ใน `App.jsx` (`20261222-r12`)

- [x] เปลี่ยน `workspaceMode` เป็น `activeWorkspace` ใน `useEffect` ของ [App.jsx](../client/src/App.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r12`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r12`

## 2026-12-22 14:08 เวลาไทย · ปรับตัวเลขพนักงานบนเมนูซ้ายและป้ายกำกับหน้าพนักงานโหมด Sale (`20261222-r11`)

- [x] ปรับ `refreshCentralCounts` ใน [App.jsx](../client/src/App.jsx) ให้ใช้ `fetchSaleEmployees` ในโหมด Sale
- [x] ปรับป้ายกำกับและ bulk delete ใน [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx) สำหรับโหมด Sale
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r11`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r11`

## 2026-12-22 13:05 เวลาไทย · รองรับการเลือกนำเข้าหลายสาขาพร้อมกันจาก DBD (`20261222-r10`)

- [x] เพิ่ม Checkbox เลือกหลายสาขา + `เลือกทั้งหมดที่แสดง` + `นำเข้าสาขาที่เลือก (X สาขา)` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r10`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r10`

## 2026-12-22 12:56 เวลาไทย · เพิ่มเพดานการค้นหาเลขผู้เสียภาษี DBD จาก 50 เป็น 300 เลข/ครั้ง (`20261222-r9`)

- [x] เพิ่มเพดานจาก `50` เป็น `300` เลข/ครั้ง ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx), [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js) และ [index.js](../server/index.js)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r9`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r9`

## 2026-12-22 11:57 เวลาไทย · แยก `sale_settings` และ `sale_employees` เข้า `ppit-sale.db` (`20261222-r8`)

- [x] เพิ่ม `sale_settings`, `sale_employees` และ `projects.sale_partner_id` ใน [workspaceDatabases.js](../server/workspaceDatabases.js) และ [db.js](../server/db.js)
- [x] เพิ่ม `/api/sale/settings`, `/api/sale/employees` และปรับ `financeAdvancedRoutes.js`, `phase5Routes.js`, `saleRoutes.js`, `adminOpsRoutes.js`
- [x] ปรับ Frontend (`centralData.js`, `App.jsx`, `EmployeesPage.jsx`, `UsersSettingsPage.jsx` และทุกหน้าใน `ppit-sale/client/`) ให้ใช้ `sale_settings` และ `sale_employees`
- [x] เพิ่ม test ใน [api.test.js](../tests/api.test.js), รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r8`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r8`

## 2026-12-22 11:39 เวลาไทย · แก้ไข `centralEvent is not defined` ใน `PartnersPage.jsx` (`20261222-r7`)

- [x] ประกาศ `centralEvent` (`SALE_PARTNERS` / `PARTNERS`) ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r7`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r7`

## 2026-12-22 11:36 เวลาไทย · แยกฐานข้อมูลคู่ค้า PPIT Sale (`ppit-sale.db`) อิสระ ห้ามนำเข้าจาก PPIT Doc / PPIT e-GP (`20261222-r6`)

- [x] ลบปุ่ม `ดึงจาก PPIT Doc` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) และปิด `POST /api/sale/partners/copy-from-doc` ด้วย `403` ใน [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js)
- [x] ปรับ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้เรียกเฉพาะ `/api/sale/partners/:id`
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r6`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r6`

## 2026-12-22 11:32 เวลาไทย · ทบทวนระบบคู่ค้า PPIT Sale ทั้งโครงการ (`20261222-r5`)

- [x] ส่ง `apiBase` ตาม `workspaceMode` ให้ `PartnersPage` ใน [App.jsx](../client/src/App.jsx)
- [x] เพิ่มปุ่ม **"ดึงจาก PPIT Doc"** ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) เมื่ออยู่ในโหมด PPIT Sale
- [x] แก้ไข `LEFT JOIN sale_partners` ใน [productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js) (`product_vendors`) และ [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js) (`payment_vouchers`)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r5`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r5`

## 2026-12-22 11:20 เวลาไทย · ปิดรายการคู่ค้าขยะ `JV...` จาก FlowAccount และปรับป้ายกำกับ Sale (`20261222-r4`)

- [x] ตั้ง `is_active = 0` ให้แถว `sale_partners` ที่เป็นเลขเอกสาร (`JV...`) ใน [db.js](../server/db.js) และกันการนำเข้าซ้ำใน [flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js)
- [x] ขยายรายการเริ่มต้นใน [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx) เป็น 80 รายการ และแก้ป้ายกำกับใน [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) กับ [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r4`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r4`

## 2026-12-22 11:10 เวลาไทย · ตรวจสอบและเชื่อมทั้งโครงการ PPIT Sale เข้า `ppit-sale.db` (`sale_partners`) (`20261222-r3`)

- [x] ปรับ [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx), [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) และ [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) ให้ดึง/โหลดคู่ค้าจาก `/api/sale/partners` (`ppit-sale.db`)
- [x] ปรับ SQL Join `sale_partners` (`sale_partner_id`) ใน [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) และ [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r3`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r3`

## 2026-12-22 10:55 เวลาไทย · เชื่อม `PartnerPicker` ในฟอร์มจัดซื้อ/ขายเข้า `ppit-sale.db` (`20261222-r2`)

- [x] เพิ่ม `apiBase="/api/sale/partners"` และ `selectedPartnerId` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) และ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r2`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r2`

## 2026-12-22 10:43 เวลาไทย · ปรับเลขคุมและแบบพิมพ์ A4 สมุดรายวัน 5 เล่ม (`20261222-r1`)

- [x] ปรับ `generateNextJournalNumber` ใน [db.js](../server/db.js) เป็น `JV/UV/SV/PV/RV + YYYYMM + 0001`
- [x] เพิ่มข้อมูลผู้ติดต่อ/อ้างอิงใน [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js) และปรับแบบพิมพ์ A4 สมุดรายวัน 5 เล่มใน [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261222-r1`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261222-r1`

## 2026-12-21 17:25 เวลาไทย · ปลดล็อก `LIMIT 200` ของสมุดรายวัน (`20261221-r6`)

- [x] นำ `LIMIT 200` แบบตายตัวออกจาก `GET /api/accounting/journals` ใน [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261221-r6`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261221-r6`

## 2026-12-21 17:20 เวลาไทย · แสดงแถบปุ่มสมุดรายวัน 5 เล่มในเมนู `สมุดรายวัน (JV)` (`20261221-r5`)

- [x] แก้ไขเงื่อนไขแสดงแถบ Toolbar ใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) ให้รวม `'journals'`
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261221-r5`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261221-r5`

## 2026-12-21 17:16 เวลาไทย · เพิ่มปุ่มแยกดูสมุดรายวันครบทั้ง 5 เล่ม (`20261221-r4`)

- [x] เพิ่มปุ่มแยกดูสมุดรายวันครบทั้ง 5 เล่ม (`JV`, `PJ`, `SJ`, `PV`, `RV`) ใน [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261221-r4`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261221-r4`

## 2026-12-21 16:38 เวลาไทย · ปรับช่องเลือกโมเดล PPIT Sale AI (แชท / เสียงพูด) เป็น Dropdown (`20261221-r3`)

- [x] เปลี่ยนช่อง `PPIT Sale AI (แชท)` และ `PPIT Sale AI (เสียงพูด)` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) เป็น `<select>` เลือกจากระบบ
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261221-r3`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261221-r3`

## 2026-12-21 15:23 เวลาไทย · แยกโมเดลแชทกับโมเดลเสียงพูดใน PPIT Sale AI Assistant (`20261221-r2`)

- [x] แยก `ai_sale_chat_provider` / `ai_sale_chat_model` และ `ai_sale_voice_model` (`mode: 'chat' | 'voice'`) ใน [aiClient.js](../server/aiClient.js) และ [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)
- [x] แยกช่องตั้งค่าและสลับส่ง `mode` ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) และ [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261221-r2`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261221-r2`

## 2026-12-21 15:18 เวลาไทย · PPIT Sale AI Assistant ใช้ `openthai/openthai2.0-qwen3.8-27b` แทน Gemini AI พร้อมเสียงพูด (`20261221-r1`)

- [x] เพิ่ม `ai_sale_model` (`openthai/openthai2.0-qwen3.8-27b`) และบังคับ Sale AI Assistant ใช้ MSI DGX แทน Gemini ใน [aiClient.js](../server/aiClient.js) และ [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js)
- [x] เพิ่มช่องตั้งค่าโมเดล Sale AI ใน [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) และเปิดโหมดเสียงพูดอัตโนมัติใน [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261221-r1`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261221-r1`

## 2026-12-21 10:37 เวลาไทย · AI OCR สร้างทะเบียนสินค้า/บริการ และชุด BOQ อัตโนมัติ (`20261217-r15`)

- [x] เพิ่ม Auto-Match ใน `POST /api/purchase/ai-ocr` และ `auto_create_products` / `auto_create_boq_bundle` ใน `POST /api/purchase/documents` ([purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js))
- [x] เพิ่ม UI สถานะ `ผูกคลังกลางแล้ว` / `รายการใหม่`, เลือก `สินค้า`/`บริการ` และตัวเลือกสร้างทะเบียนกลาง + ชุด BOQ ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx)
- [x] เพิ่ม test ใน [api.test.js](../tests/api.test.js), รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` (`20261217-r15`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r15`
## 2026-12-18 14:21 · ระยะ 4 จัดซื้อและกระทบธนาคาร

- [x] ผูกบรรทัด PO ก่อนรับสินค้า ตรวจรับสะสม แยกตั้งหนี้ทางตรงจาก GR และปรับยอดตั้งหนี้เมื่อสร้างหรือย้อน EXP ป้องกันจับคู่จำนวนผิด ใช้ RC/PV และรายการย่อยซ้ำ หรือยกเลิกขณะยังจับคู่ ชุดเดิมผ่าน 36/36 และชุดตรวจ 20/20 ในฐานแยก
- [ ] รวมเส้นทางคู่ค้าซ้ำและแก้เมนู ตรวจการจ่ายหลายงวดและกรณีภาษีเพิ่มเติม ยังไม่กำหนดกฎใหม่เรื่องจ่ายหลายผู้ขายหรือข้อยกเว้นเลขภาษี

## 2026-12-18 14:17 · ระยะ 3 ยอดเปิด บัญชี และ FlowAccount

- [x] ยอดเปิดใช้ postJournalEntry และป้องกันยอดซ้ำ จำกัดการยกเลิก GL อัตโนมัติ แยกยอดนำเข้าและรายการ PV ออกจากการลงบัญชีย้อนหลัง ใช้ตัวสร้างรหัสคู่ค้า Sale เดิม คืนชื่อและแสดงสำเนา pre-import ชุดตรวจฐานแยกผ่าน 18/18 รวมการนำเข้า AR ซ้ำ การกู้คืนฐานทดสอบ และเรียก backfill ซ้ำ
- [ ] ตรวจ PO/GR/EXP/PV และการจับคู่ธนาคาร ทดสอบ AP และการปิดงวดเพิ่มเติม ยังต้องตรวจเอกสารเก่าที่ไม่มีประวัติการเปลี่ยนแปลงครบ

## 2026-12-18 14:16 · ระยะ 2 คลังและขายสด

- [x] ใช้ประวัติการเคลื่อนไหวคำนวณส่วนต่างและคืนรายคลัง เชื่อม GR, ISS, DO, TX/RC และ POS ตรวจการส่งเกินและ Serial บันทึกต้นทุนและแยกรับเงินสด ปรับการนำเข้ายอดสินค้า ชุดเดิมผ่าน 36/36 ก่อนปรับการสร้างสินค้าและต้นทุน IV→TX รอบท้าย ชุดตรวจล่าสุดผ่าน 15/17 รวมยกเลิก POS และย้อนเมื่อของไม่พอ
- [ ] แก้ยอดยกมาและ FlowAccount แล้วรันซ้ำ ตรวจสินค้าชุด Serial และหลายคลังเพิ่มเติมก่อนใช้งานจริง หากยอดสินค้าเดิมไม่ตรงยอดรายคลังต้องกระทบยอดก่อน

## 2026-12-18 14:09 · ป้องกันรับเงินซ้ำและปรับรายงานลูกหนี้

- [x] แก้ยอด IV/TX ร่าง RC งวดงาน BL รวม เงินประกัน และยอดย้อนหลังในเครื่อง ชุดเดิมผ่าน 36/36 ชุดตรวจแยกผ่าน 9/14 รวมรับเงินพร้อมกันและย้อนบางส่วน ยังไม่ผ่าน 5 กรณี
- [ ] แก้สต๊อก POS ยอดเปิดและนำเข้า ตรวจหลักฐานธนาคาร 4 คู่ก่อนพิจารณาปรับข้อมูลจริง

## 2026-12-18 · ดำเนินงานตามแผนแก้ไข

- [x] ระยะ 0 ตรวจ IV/TX ซ้ำแบบอ่านอย่างเดียว 4 คู่ มี RC และ GL แต่ยังไม่พบการจับคู่ธนาคาร
- [ ] ตรวจหลักฐานรับเงินจริงกับฝ่ายการเงินก่อนปรับข้อมูลเดิม หากจำเป็น

## 2026-12-18 · แผนแก้ไข PPIT Sale ที่เสนอ

- [x] จัดทำ [แผนงาน เกณฑ์ตรวจรับ และวิธีย้อนกลับ](SALE_REMEDIATION_PLAN.md) อ้างอิงผลตรวจเดิม ไม่มีการทดสอบระบบซ้ำในงานเอกสาร
- [ ] ระยะ 0 ตรวจคู่ IV/TX ที่ต้องกระทบยอดและสรุปกฎรับเงินกับฝ่ายที่เกี่ยวข้อง
- [ ] ระยะ 1 แก้การรับซ้ำและการย้อนเอกสาร ตรวจรับชุดแรกแยกต่างหาก
- [ ] ระยะ 2–5 ตรวจและแก้คลัง POS บัญชี รายงาน งานซื้อ คู่ค้า เมนู และสิทธิ์
- [ ] ระยะ 6 ทดสอบครบกระบวนการและซ้อมย้อนกลับก่อนพิจารณาเปิดใช้

## 2026-12-18 13:40 เวลาไทย · ตรวจความซ้ำซ้อนและความเชื่อมโยง PPIT Sale

- [x] ตรวจการลงทะเบียน API จาก `server/hardening.js` และ `ppit-sale/server/routes` เทียบผลชุดทดสอบแยกฐาน 36/36 ผ่าน พบคู่ค้า 8 เส้นทางซ้ำ
- [x] จำลอง IV → TX → RC, CN/DN, งวด, คลังและ POS ด้วย `tests/run-isolated.js` พบความขัดแย้งของยอดและสถานะ ตรวจ VM เฉพาะโครงสร้างและยอดนับรวม
- [x] ตรวจการยกเลิก เอกสารรวม งานซื้อ รายงาน และจัดทำ `docs/SALE_WORKFLOW_COVERAGE.md` แยกผลเรียก 187 เส้นทาง
- [x] เก็บกรณีตรวจซ้ำที่กระทบยอดใน `tests/sale-workflow.audit.js` ผ่าน 1/12 ไม่ผ่าน 11/12 ตามพฤติกรรมปัจจุบัน แยกจากชุดเดิม
- [x] สรุปผลกระทบและลำดับแก้ใน [รายงาน PPIT Sale](SALE_WORKFLOW_AUDIT.md)
- [ ] รอขอบเขตการแก้ไข เริ่มจากกระทบยอด IV/TX และตรวจซ้ำในฐานแยกก่อนพิจารณาแก้ข้อมูลจริง

## 2026-12-18 13:35 เวลาไทย · ตรวจ VM หลังต่อ VPN

- [x] ยืนยัน Hub และ Workspaces ใช้ `20261215-r29` บริการรวม Nginx ทำงานครบ และ `quick_check` ผ่านทั้งสามฐานกับสำเนาอัตโนมัติล่าสุด
- [x] เทียบพาธไฟล์ตาม `server/index.js` และ SHA-256 ของต้นฉบับเดิมกับสำเนาสำรองตรงกัน 4/4 ไฟล์
- [ ] เชื่อมพื้นที่เก็บไฟล์ถาวรเมื่อได้รับอนุมัติ แล้วตรวจว่ารุ่นที่ใช้งานเข้าถึงไฟล์ครบทั้งสี่รายการ

## 2026-12-18 13:31 เวลาไทย · ตรวจความพร้อมของระบบ

- [x] ตรวจ SHA-256 และเทียบไฟล์ของ `20261215-r29` กับผลจาก `scripts/prepare-release.cjs` ของ `5a9039b` ตรงกัน ตรวจหน้าสาธารณะพบข้อจำกัดใบรับรองและ Hub `/verify` ตอบ 404
- [x] `scripts/install-release.cjs --test` ผ่านทั้งสอง build และ 36/36 รายการบนเครื่องทดสอบ ส่วน `tests/run-isolated.js --local-stack` ผ่าน 6/6 ด้วยบัญชีจำลอง
- [x] ตรวจไฟล์ JavaScript หลักของสี่พอร์ตตรงกับผล build และตรวจ `npm audit --omit=dev` ทั้งสามส่วน ไม่พบระดับสูงหรือวิกฤต
- [ ] ตรวจใบรับรอง เส้นทางตรวจเอกสารของ Hub และ dependency ฝั่ง backend ตาม [ปัญหาค้าง](KNOWN_ISSUES.md)
- [x] ตรวจรุ่นที่ใช้งานและสถานะบริการบน VM ผ่าน VPN แล้ว

## 2026-12-18 07:50 เวลาไทย · ยืนยันการนำคอลัมน์ "ชำระ" ที่ซ้ำซ้อนออกจากตารางเอกสารขาย (`20261215-r29`)

- [x] ยืนยันการนำคอลัมน์ `ชำระ` ที่ซ้ำซ้อนออกจาก [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) เหลือคอลัมน์ Checkbox กลางเพียงคอลัมน์เดียว
- [x] ตรวจ `git diff --check` และสร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r29\ppit-release.tar.gz`

## 2026-12-17 17:10 เวลาไทย · จำกัดใบวางบิล (บิลเดียว / หลายบิล) ให้อ้างอิงเฉพาะ `IV` (`20261217-r14`)

- [x] ปรับ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) และ [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) ให้การวางบิลเดียว / วางบิลหลายบิลอ้างอิงเฉพาะบิล `IV`
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261217-r14`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r14`

## 2026-12-17 16:47 เวลาไทย · จำกัดบิลในหน้ารับชำระเงินให้อ้างอิงเฉพาะ `TX` (`20261217-r13`)

- [x] ปรับ [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx) และปุ่ม `รับชำระรวม` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) ให้อ้างอิงเฉพาะบิล `TX`
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261217-r13`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r13`

## 2026-12-17 16:41 เวลาไทย · นำปุ่ม `รับชำระ` รายแถวออกจากคอลัมน์จัดการ (`20261217-r12`)

- [x] นำปุ่ม `รับชำระ` รายแถวออกจากคอลัมน์ `จัดการ` ใน [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261217-r12`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r12`

## 2026-12-17 16:20 เวลาไทย · ปรับปุ่ม "ออกต่อ" จาก TX → RC ให้ส่ง Job ไปหน้า RC โดยคงสถานะ TX เดิม (`20261217-r11`)

- [x] ปรับ `TX → RC` ใน [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) ให้สร้าง `RC` สถานะ `ร่าง` โดยไม่เปลี่ยนสถานะ/ยอดค้างของ TX และรองรับ `draft_receipt_id` ในการรับชำระ
- [x] ปรับ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) และ [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx) เพิ่มปุ่ม `รับชำระ / ออกใบเสร็จ` บน `RC` ฉบับร่างโดยคง Flow หลักของหน้า RC เดิม
- [x] เพิ่ม Integration test ใน [api.test.js](../tests/api.test.js) และรัน `install-release.cjs --test` บน VM (`20261217-r11`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r11`

## 2026-12-17 15:56 เวลาไทย · บังคับกรอกเลขที่ใบกำกับภาษี (ผู้ขาย) `*` ในหน้า EXP/EXP_CN (`20261217-r10`)

- [x] เพิ่ม `*`, `required` และ validation ห้ามเว้นว่างสำหรับ `tax_invoice_no` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) (เมื่อ `EXP` / `EXP_CN` และ `vat_mode !== 'none'`)
- [x] รัน `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261217-r10`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r10`

## 2026-12-17 15:31 เวลาไทย · อัปเกรด PO → GR, GR → EXP และ Local AI (DGX) + EXP OCR (`20261217-r9`)

- [x] เพิ่ม Schema (`source_gr_id`, `gr_variance_reason`, `billed_amount`, `billing_status`, `warehouse_id`, `project_id`) ใน [db.js](../server/db.js) และ `ai_timeout_sec` ใน [aiClient.js](../server/aiClient.js) / [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- [x] อัปเกรด PO → GR ใน [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js) และ [GoodsReceiptModal.jsx](../ppit-sale/client/components/GoodsReceiptModal.jsx)
- [x] อัปเกรด GR → EXP, ป้องกันตั้งหนี้ซ้ำ/ใบกำกับภาษีซ้ำ, และ EXP OCR warnings/errors ใน [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) และ [api.js](../client/src/api.js)
- [x] รัน `node --check`, `vite build`, `next build` และ `install-release.cjs --test` บน VM (`20261217-r9`) ผ่าน **`36/36`** (`pass 36, fail 0`)
- [ ] รันคำสั่ง `sudo` cutover บน VM เพื่อสลับใช้งาน `/opt/ppit/releases/20261217-r9`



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
