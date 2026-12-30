# จุดทำงานล่าสุด

## 2026-12-30 18:52 เวลาไทย · แยกโปรไฟล์ฟิลด์/หัวตารางตามประเภทเอกสารครบ 4 จุด (`20261230-r102`)

- **ไฟล์ที่แก้ไข (5 ไฟล์ frontend — คง API, DB Schema, คำนวณ, Dark Mode, `@media print` และ Unsaved Guard เดิมครบ):**
  - [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx): แยกป้าย/การแสดงฟิลด์ตาม `docType` (`QT / SO / IV / BL / TX / RC / CN / DN`):
    - ซ่อน `SKU` และ `ส่วนลด` รายแถว/ท้ายบิลใน `RC/CN/DN` (ยกเว้นเอกสารเดิมที่มีค่าอยู่แล้ว)
    - เปลี่ยนป้าย `ยืนราคาถึง / วันนัดชำระ / ครบกำหนด`, `พนักงานขาย / ผู้วางบิล / ผู้รับเงิน / ผู้ออกเอกสาร`, `ผู้มีอำนาจลงนาม`, `เงื่อนไขเอกสาร` (ใช้ preset `sale_terms` เฉพาะ `QT/SO`, ซ่อนกล่องเงื่อนไขใน `RC/CN/DN` ถ้าไม่มีข้อความเดิม) และ `บันทึกภายใน`
    - แยกหัวข้อสรุปยอด, ซ่อน WHT ใน `CN/DN` (หากไม่มีค่า) และซ่อน `ประกันผลงาน / ค่าปรับ` ใน `BL/RC/CN/DN` (หากไม่มีค่า)
  - [PurchaseFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseFormModal.jsx): แยกโปรไฟล์ `PR / PO / WO / EXP / EXP_CN`:
    - แสดงปุ่ม `AI OCR / ถ่ายรูปบิล`, `เลขใบกำกับภาษี`, `งวดภาษีซื้อ`, `50 ทวิ` เฉพาะ `EXP/EXP_CN` (และคง WHT/GL สำหรับ `WO`)
    - แยกป้ายคำโปรย, เรื่อง/วัตถุประสงค์, ไฟล์แนบ, หัวข้อรายการ, หัวข้อสรุปยอด และปุ่มบันทึกตามประเภทเอกสาร
    - **แก้บั๊กฟิลด์หลุด:** ย้าย `จ่ายเงินแล้วทันที` / `รับสินค้าเข้าสต็อกอัตโนมัติ` ให้แสดงเฉพาะสร้าง `EXP` และย้าย `auto_create_products` / `ชุด BOQ` ให้แสดงเฉพาะสร้าง `PO/EXP` (เพิ่มกล่อง `หมายเหตุ / เงื่อนไขการสั่งซื้อ` สำหรับ `PR/PO`)
  - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx): ปรับหัวคอลัมน์ `ค้างรับ / สุทธิ` เป็น `ยอดสุทธิ` (`QT`), `รับชำระสุทธิ` (`RC`), `มูลค่าสุทธิ` (`CN/DN`) และแก้ป้ายวันที่ใต้เลขที่เอกสารเป็น `ยืนราคาถึง` (`QT`), `นัดชำระ` (`BL`), `ครบ` (`IV/TX`), ซ่อนใน `RC/CN/DN`
  - [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx): ปรับหัวคอลัมน์แท็บ `PR/PO/WO` เป็น `สัญญา / โครงการ` และ `ยอดสุทธิ`
  - [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx): ปรับป้าย Preview ของ `BL` เป็น `วันนัดชำระ:` ให้ตรงกับ HTML พิมพ์
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 5 ไฟล์ (`450 insertions(+), 262 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.15s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r102\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10265.549425`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r102` บนเซิร์ฟเวอร์จริง (ยังไม่ได้ cutover)

## 2026-12-30 18:35 เวลาไทย · แก้ Tailwind `dark:` รั่วเข้า Light Mode + กันกลับรายการซ้ำ (`20261230-r101`)

- **สาเหตุที่พบจากภาพหน้าจอจริง (`r100`):**
  1. Tailwind CSS v4 ใช้ `prefers-color-scheme: dark` เป็นค่าเริ่มต้นของ `dark:` ทำให้บน Windows ที่เปิด Dark OS Theme ตัวแปร `dark:bg-slate-800` / `dark:bg-slate-900` ซ้อนเข้ากับ Light Mode จนพื้นหลังสมุดรายวันกลายเป็นสีเทาเข้มและตัวหนังสือกลืน
  2. `POST /api/accounting/journals/:id/reverse` ยังไม่กันการกลับรายการซ้ำหรือกลับรายการซ้อนใบ `reversal` (`JV2026120001`→`02/03/04`) และ `void` ยังไม่รองรับ `reversal`
  3. บรรทัดในใบ `reversal` ยังเรียงตามลำดับเดิม (`Cr` ขึ้นก่อน `Dr`)
- **ไฟล์ที่แก้ไข (3 ไฟล์โค้ด):**
  - [index.css](file:///D:/ppit-system/client/src/index.css): เพิ่ม `@custom-variant dark (&:where(.dark, .dark *));` หลัง `@import "tailwindcss";`
  - [accountingRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/accountingRoutes.js): เพิ่ม `reversed_by_entry_no` ใน `GET /api/accounting/journals` และ `:id`, อนุญาต `void` สำหรับ `source_type === 'reversal'`, ปฏิเสธการ reverse ใบ `reversal` หรือใบที่ถูก reverse ไปแล้ว (`409`) และเรียงบรรทัด `Dr` ขึ้นก่อน `Cr`
  - [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx): เปิดปุ่ม `ยกเลิก (Void)` สำหรับใบ `reversal`, ซ่อนปุ่ม `กลับรายการ` บนใบ `reversal` หรือใบที่มี `reversed_by_entry_no`, เพิ่มป้าย `กลับรายการแล้ว (...)` และเรียง `Dr` ขึ้นก่อน `Cr` ในพรีวิว `reverseModal`
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `node --check ppit-sale/server/routes/accountingRoutes.js` ผ่าน
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 3 ไฟล์ (`42 insertions(+), 16 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.38s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r101\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10359.090192`, client build บน VM `✓ built in 2.58s`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r101` บนเซิร์ฟเวอร์จริง จากนั้นสามารถกดปุ่มถังขยะ `ยกเลิก (Void)` ลบ `JV2026120001`–`JV2026120004` ที่ทดสอบไว้ได้ทันที

## 2026-12-30 18:30 เวลาไทย · ปรับปรุงตารางสมุดรายวันมาตรฐานบัญชี + API กลับรายการ (`20261230-r100`)

- **ตรวจสอบตรรกะการลงบัญชี ([accountingEngine.js](file:///D:/ppit-system/server/accountingEngine.js)):**
  - `IV` → `Dr 11301` ลูกหนี้ / `Cr 41101` (หรือ `revenue_account_code`) + `Cr 27103` ภาษีขายยังไม่ถึงกำหนด
  - `TX` จาก `IV` → โอนล้าง `Dr 27103` → `Cr 27101` ภาษีขาย โดยไม่ลงรายได้ซ้ำ (และลง `Dr 51111` / `Cr 11501` ต้นทุนขายถ้ามีการตัดสต็อก)
  - `RC` (รับชำระ) → `Dr 11101`/`11120` + `Dr 17102` (WHT) + `Dr 11310` (ประกันผลงาน) + `Dr 53151` (ค่าปรับ) / `Cr 11301` (หรือ `41101` กรณี `BL`)
  - `RC` ขายสด → ลงรายได้/ภาษีขาย `27101`/เงินรับ/COGS ในใบเดียว (`RV`)
- **ไฟล์ที่แก้ไข (2 ไฟล์โค้ด):**
  - [accountingRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/accountingRoutes.js): เพิ่ม `POST /api/accounting/journals/:id/reverse` สร้างใบสำคัญกลับรายการ (`JV`, `source_type: 'reversal'`) โดยสลับ `debit ↔ credit`, ตรวจงวดบัญชีเปิด (`assertPeriodOpen`) และบันทึก `activity_logs` (`REVERSE`)
  - [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx):
    - ปรับตารางแท็บสมุดรายวันให้ยอด `Dr`/`Cr` ของแต่ละบรรทัดเรียงตรงใต้คอลัมน์ `เดบิต (Dr)` / `เครดิต (Cr)` พร้อมเยื้องบรรทัด `Cr` (`pl-9`) และป้ายสีแยก `Dr`/`Cr` และ `source_type`
    - เพิ่มช่องค้นหา (เลขที่/คำอธิบาย/สัญญา/รหัส-ชื่อบัญชี), ปุ่ม `ย่อคู่บัญชี / ขยายคู่บัญชี` (รายใบและทั้งหมด), ตัวเลือก `รวมยกเลิก` และแถว `<tfoot>` สรุปยอดรวมพร้อมป้าย `สมดุล Dr = Cr`
    - เพิ่มปุ่มจัดการ (`ดูรายละเอียด`, `พิมพ์ A4`, `กลับรายการ`, `ยกเลิก`) พร้อม Modal รายละเอียดใบสำคัญ (`GET /api/accounting/journals/:id`), Modal กลับรายการพร้อมพรีวิวคู่บัญชีสลับข้าง และ `ConfirmModal` สำหรับยกเลิกใบสำคัญ `manual`/`opening_balance`
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `node --check ppit-sale/server/routes/accountingRoutes.js` ผ่าน
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 2 ไฟล์ (`698 insertions(+), 66 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.25s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r100\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10275.240748`, client build บน VM `✓ built in 2.64s`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r100` บนเซิร์ฟเวอร์จริง (ยังไม่ได้ cutover)

## 2026-12-30 18:11 เวลาไทย · ยกระดับระบบ Login, Security, MFA/Card/Passkey UX และ 4-Port SSO (`20261230-r99`)

- **ไฟล์ที่แก้ไข (13 ไฟล์ — ฝั่ง server, hub, client และ smoke test):**
  - **Server Lockout & Return-To:**
    - [hardening.js](file:///D:/ppit-system/server/hardening.js) & [authCardRoutes.js](file:///D:/ppit-system/server/routes/authCardRoutes.js): ตั้ง header `Retry-After` และส่ง `retryAfterSec` กลับใน `429` JSON (คงข้อความภาษาไทยเดิม)
    - [server/index.js](file:///D:/ppit-system/server/index.js): เมื่อไม่มีคุกกี้ Hub ให้ redirect ไป `/login?next=${entry.key}`
    - [local-stack.smoke.js](file:///D:/ppit-system/tests/local-stack.smoke.js): ปรับ assertion ให้ตรงกับ `?next=${key}`
  - **Hub 4-Port SSO & Portal:**
    - [hub-session.ts](file:///D:/ppit-system/hub/lib/hub-session.ts) & [`hub/app/[workspace]/page.tsx`](file:///D:/ppit-system/hub/app/[workspace]/page.tsx): ส่งต่อ `?next=<workspace>` เมื่อยังไม่ได้ login
    - [hub/app/login/route.ts](file:///D:/ppit-system/hub/app/login/route.ts): Whitelist `next` (`sale|doc|egp`) และส่งผู้ใช้ที่ login แล้วไป workspace ปลายทางตามสิทธิ์
    - [hub/app/layout.tsx](file:///D:/ppit-system/hub/app/layout.tsx): ปรับพื้นหลังเป็น `#f8fafc`
    - [hub/app/page.tsx](file:///D:/ppit-system/hub/app/page.tsx): เพิ่มป้ายบทบาทผู้ใช้ข้างชื่อ และแถบแจ้งเตือน `must_change_password`
  - **LoginPage UI/UX, Dark Mode, MFA & Guard:**
    - [main.jsx](file:///D:/ppit-system/client/src/main.jsx): โหลดธีม dark จาก `localStorage` ก่อน render และ redirect หลัง Hub login ไป `?next=sale|doc|egp`
    - [index.css](file:///D:/ppit-system/client/src/index.css): เพิ่ม Dark Mode override สำหรับ `.bg-slate-50/50`, `.bg-indigo-50/30`, `.bg-indigo-50/40`, `.shadow-slate-200/70`
    - [LoginPage.jsx](file:///D:/ppit-system/client/src/pages/LoginPage.jsx): ปุ่มสลับ Light/Dark Mode, ป้ายปลายทาง `?next=`, ป้าย 3 ระบบบน aside ของ `PPIT-System`, ลด padding ให้พอดี 1 หน้าจอ, เตือน Caps Lock, นับถอยหลัง lockout `mm:ss` (`429`), จำ `loginMode` ใน `localStorage`, NFC confirmation + `แตะบัตรใหม่`, Thai ID `ตรวจสอบอีกครั้ง` + คำแนะนำ `start-card-agent.bat`, ตัวนับ PIN `x/6` + ล้างและโฟกัสใหม่เมื่อ `401`/`403`, ยุบ Footer/Passkey notice ให้กดขยายดูเหตุผล
    - [App.jsx](file:///D:/ppit-system/client/src/App.jsx): คง `?next=` ตอน `onUnauthorized`, ปรับหน้า `usesHubSession() && !user` และ `workspaceDenied` เป็นการ์ด Enterprise และอัปเกรดหน้าบังคับเปลี่ยนรหัสผ่าน (`Eye`/`EyeOff` 3 ช่อง, Caps Lock, 4-item live checklist, Dark Mode toggle)
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `node --check` ผ่านทั้ง 4 ไฟล์ (`hardening.js`, `authCardRoutes.js`, `index.js`, `local-stack.smoke.js`)
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 13 ไฟล์ (`483 insertions(+), 130 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.13s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r99\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่าน (Client `✓ built in 2.65s`, Next.js Hub build ผ่าน, tests `36/36`, `fail 0`, `duration_ms 10233.800349`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r99` บนเซิร์ฟเวอร์จริง (ยังไม่ได้ cutover)

## 2026-12-30 17:53 เวลาไทย · แก้การล้นขอบแนวนอนของ Product Picker ใน `SaleDocFormModal` (`20261230-r98`)

- **สาเหตุ:** ใน [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx) กล่อง dropdown รายการสินค้า (`productPickerRow === idx`) แสดงแบบ in-flow (`relative`) ภายใน `<td>` ของตาราง `table-layout: auto` ทำให้ข้อความสเปกยาวๆ (`truncate` / `whitespace-nowrap`) ขยายความกว้าง `<td>` และดันตัวกรองหมวดหมู่ ปุ่มปิด และราคา `฿` หลุดขอบขวา
- **ไฟล์ที่แก้ไข (1 ไฟล์ frontend — ไม่แก้ event handler, keyboard nav, `data-ignore-dirty`, `data-popover-open` หรือ Business Logic):**
  - [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx): เพิ่ม `w-0 min-w-full overflow-hidden` และ `style={{ contain: 'inline-size' }}` บน wrapper ของ Product Picker, เพิ่ม `min-w-0` ให้แถบค้นหา/ช่องพิมพ์, `shrink-0` ให้ `<select>` หมวดหมู่และปุ่ม `ปิด`, `overflow-x-hidden` ให้รายการ scroll, `min-w-0` / `overflow-hidden` ในแต่ละแถวสินค้า และ `max-w-full` + `title` บนบรรทัดสเปกเพื่อให้ตัด `...` และดูข้อความเต็มเมื่อ hover
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 1 ไฟล์ (`17 insertions(+), 9 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 3.85s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r98\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10311.888908`, client build บน VM `✓ built in 2.60s`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r98` บนเซิร์ฟเวอร์จริง (ยังไม่ได้ cutover)

## 2026-12-30 17:49 เวลาไทย · กระชับและจัดเรียงหน้าฟอร์ม Modal หลักให้พอดีหน้าจอ (`20261230-r97`)

- **ไฟล์ที่แก้ไข (8 ไฟล์ frontend/CSS — คง Business Logic, API, DB, คำนวณ, Dark Mode, `@media print` และ Unsaved Guard เดิมครบ):**
  - [index.css](file:///D:/ppit-system/client/src/index.css): ลด padding ของ `.modal-header-hd`, `.modal-footer-hd`, `.modal-backdrop-hd` และขยายเพดานความสูง/กว้างของ `.modal-panel-hd-md/lg/xl`
  - [PurchaseFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseFormModal.jsx): จัดเป็น fixed-frame desktop (`lg:overflow-hidden`) แยก scroll เฉพาะตารางรายการ, ยุบแถบ GR/EXP_CN และจัดการ์ดขวาเป็น 3 แถว, จัดแถว VAT เป็น `grid-cols-2`, ตรึง Footer ด้านล่าง
  - [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx): ตรึง Footer ด้านล่าง (`shrink-0`), กระชับแถบดึงเอกสาร, ส่วนลูกค้า/เอกสาร, Billing Mode และสรุปยอด
  - [GoodsReceiptModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/GoodsReceiptModal.jsx), [DeliveryOrderModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/DeliveryOrderModal.jsx), [StockIssueModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/StockIssueModal.jsx): ปรับเป็น fixed-frame desktop (`lg:overflow-hidden`), scroll เฉพาะตารางรายการ, ตรึง Footer ด้านล่าง
  - [SalePaymentModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SalePaymentModal.jsx): กระชับ Header/Padding/การ์ด KPI 4 ใบ และจำกัดความสูงตารางบิลรวม (`max-h-52`)
  - [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx): ปรับเป็น fixed-frame desktop แยก scroll เฉพาะส่วน Serial Numbers และข้อสัญญา
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 8 ไฟล์ (`208 insertions(+), 206 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 3.78s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r97\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10244.61156`, client build บน VM `✓ built in 2.68s`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r97` บนเซิร์ฟเวอร์จริง (ยังไม่ได้ cutover)

## 2026-12-30 17:40 เวลาไทย · แก้ไขข้อตรวจทาน H1, H2, M1, M2, M3 และ CommandPalette (`20261230-r96`)

- **ไฟล์ที่แก้ไข (11 ไฟล์ frontend เท่านั้น — ไม่แตะ server/DB/RBAC และไม่แก้รายการ Low):**
  - **H1:** เปลี่ยน `loadData()` เป็น `loadDocs()` ใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx) (2 จุด: bulk Void/Delete) และ [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) (3 จุด: bulk request-approval/Void/Delete)
  - **H2:** ยก stacking context `z-30!` ให้เซลล์ `td.sticky-col-right` ขณะเปิดเมนู "จัดการ"/"ออกต่อ" ใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx) และ [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) ไม่ให้แถวถัดไปทับเมนู
  - **M1:** แก้ `updateLayoutStyle` ใน [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx) เมื่อ `doc_type === 'JV'` และยังไม่มี layout เดิม ให้ตั้ง `version: 1` พร้อม `defaultPrintLayout('JV')` ให้ตรงกับ `ppit-sale/server/printLayout.js`
  - **M2:** ปรับ Dark Mode ใน [index.css](file:///D:/ppit-system/client/src/index.css) ให้กำหนดเฉพาะ `border-top/right/bottom-color` (และ `border-left-color` เฉพาะองค์ประกอบที่ไม่มี `border-l-*`) เพื่อคงแถบสีซ้ายของการ์ด KPI
  - **M3:** เพิ่ม `shouldMarkDirty(e)` และ `enableCtrlS` ใน [ConfirmModal.jsx](file:///D:/ppit-system/client/src/components/ConfirmModal.jsx) ให้ `useUnsavedGuard` ข้าม `Esc` เมื่อ `e.defaultPrevented`, มี popover (`[data-popover-open="true"]`) หรือ dialog ซ้อน; ตั้ง `capture: true` + `stopPropagation` + `data-popover-open="true"` ใน [ThaiDateInput.jsx](file:///D:/ppit-system/client/src/components/ThaiDateInput.jsx) และ [PartnerPicker.jsx](file:///D:/ppit-system/client/src/components/PartnerPicker.jsx); กรอง dirty ใน [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx), [PurchaseFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseFormModal.jsx), [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx) และปิด `Ctrl+S` ใน `SaleContractDraftModal.jsx`
  - **CommandPalette:** ตัด fallback `|| r` ในรายการ "เปิดล่าสุด" ของ [CommandPalette.jsx](file:///D:/ppit-system/client/src/components/CommandPalette.jsx) ให้จับคู่เฉพาะเมนูที่อยู่ในรายการที่ผ่านการกรองสิทธิ์ของผู้ใช้ปัจจุบัน
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `git diff --check` ผ่าน (exit 0), `git diff --stat`: 11 ไฟล์ (`85 insertions(+), 30 deletions(-)`)
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 3.74s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r96\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10348.797579`)
- **งานค้าง:** รอผู้ใช้ตรวจและรันคำสั่ง `sudo` cutover รุ่น `20261230-r96` บนเซิร์ฟเวอร์จริง (ยังไม่ได้ cutover)

## 2026-12-30 17:27 เวลาไทย · แก้ป้ายสถานะและหัวคอลัมน์ตารางสต็อกไม่ให้ตัดบรรทัด (`20261230-r95`)

- **ไฟล์ที่แก้ไข:** [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx)
  - เปลี่ยนป้ายสถานะ `ไม่ติดตามสต็อก`, `สินค้าหมดสต็อก`, `ใกล้หมดสต็อก`, `ปลอดภัย` ให้ใช้ `.badge-pill` (`inline-flex whitespace-nowrap`) และขยายความกว้างคอลัมน์ `สถานะ` และ `ต้นทุน / มูลค่าสต็อก` เป็น `w-32 whitespace-nowrap`
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.13s`), `git diff --check` ผ่านไม่มี error
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r95\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10333.653319`)
- **งานค้าง:** รอคำสั่ง cutover รุ่น `20261230-r95` บนเซิร์ฟเวอร์จริง

## 2026-12-30 17:17 เวลาไทย · แก้ไข Hotfix ปุ่มสร้างรายการแรกใน Empty State (`20261230-r94`)

- **ไฟล์ที่แก้ไข:**
  - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx): แก้ `openCreateModal` เป็น `() => setFormModal({ defaultDocType: cfg.defaultCreateType })`
  - [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx): แก้ `setFormTarget` เป็น `setFormModal` ในปุ่มสร้างรายการแรกของ Empty State
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 3.91s`), `git diff --check` ผ่านไม่มี error
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r94\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10276.109987`)
- **งานค้าง:** รอคำยืนยันเพื่อ cutover รุ่น `20261230-r94` บนเซิร์ฟเวอร์จริง

## 2026-12-30 17:13 เวลาไทย · ยกระดับ UI/UX Productivity, Dark Mode, Command Palette, Live Mini-Preview & Safety Modals (`20261230-r93`)

- **ไฟล์ที่สร้างใหม่ (2 ไฟล์):**
  - [CommandPalette.jsx](file:///D:/ppit-system/client/src/components/CommandPalette.jsx): ค้นหาและกระโดดไปทุกเมนูใน PPIT Sale (ทั้ง 11 หมวด) + PPIT Doc + PPIT e-GP ด้วย `Ctrl+K` / `Cmd+K` หรือปุ่มค้นหาบน Topbar รองรับ `↑`/`↓`/`Enter`/`Esc` และแสดง **เปิดล่าสุด (Recent 5 หน้า)** จาก `localStorage`
  - [ConfirmModal.jsx](file:///D:/ppit-system/client/src/components/ConfirmModal.jsx): Modal ยืนยันกลาง (แสดงเลขที่เอกสาร/ผลกระทบ/ปุ่มยืนยันสีแดงสำหรับ Void/Delete) และ hook `useUnsavedGuard` สำหรับตรวจจับ Unsaved Changes + `Esc` + `Ctrl+S`
- **ไฟล์ที่แก้ไข (12 ไฟล์):**
  - [index.css](file:///D:/ppit-system/client/src/index.css) & [App.jsx](file:///D:/ppit-system/client/src/App.jsx): เพิ่ม Dark Mode audit (`.kpi-card`, `.toolbar-hd`, `.modal-header-hd`, `.modal-footer-hd`, `.form-input-hd`, `.sticky-col-left/right`, `.bg-[#f8fafc]`), เพิ่ม `.table-compact` และผูก `CommandPalette` บน Topbar
  - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx), [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx), [TaxReportsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/TaxReportsPage.jsx), [ErpExtendedPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpExtendedPage.jsx), [CommissionPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/CommissionPage.jsx), [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx): ใช้ `.kpi-card`/`.toolbar-hd` มาตรฐานเดียวกัน, Sticky คอลัมน์ซ้าย/ขวาใน `SaleDocumentsPage`/`PurchasePage`, ปุ่มสลับ `ปกติ/กระชับ` (`localStorage`) ใน `SaleDocumentsPage`/`AccountingPage`, แยก Empty State ชัดเจน และแทน `window.confirm` ด้วย `ConfirmModal`
  - [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx): เพิ่ม **Live Mini-Preview กระดาษ A4/A5 จำลอง** ข้างแผงตั้งค่าขอบกระดาษและตัวอักษร + ใช้ `ConfirmModal` ตอนลบแม่แบบ
  - [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx), [PurchaseFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseFormModal.jsx), [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx): เพิ่ม Unsaved Changes Guard (`dirty` + `Esc`/ปิด) และ `Ctrl+S`
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.24s`), `git diff --check` ผ่านไม่มี error
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r93\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10261.46402`)
- **งานค้าง:** รอคำยืนยันและรันคำสั่ง `sudo` cutover รุ่น `20261230-r93` บนเซิร์ฟเวอร์จริง

## 2026-12-30 12:53 เวลาไทย · ดำเนินการตามแผน Unified Enterprise UI/UX ครบทั้ง 4 เฟส (`20261230-r92`)

- **ไฟล์ที่แก้ไข (เฉพาะ HTML/CSS styling — คง Logic/API/DB/Attributes เดิม 100%):**
  - [index.css](file:///D:/ppit-system/client/src/index.css): เพิ่มคลาส Enterprise SaaS กลาง (`.kpi-card`, `.toolbar-hd`, `.badge-pill`, `.badge-success/warning/danger/info/neutral`, `.modal-header-hd`, `.modal-footer-hd`, `.form-label-hd`, `.form-input-hd`) และปรับมาตรฐานหัวตาราง/แถว Hover (`.table-fit-hd`, `.card-fit-hd`)
  - [LoginPage.jsx](file:///D:/ppit-system/client/src/pages/LoginPage.jsx), [main.jsx](file:///D:/ppit-system/client/src/main.jsx), [VerifyPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/VerifyPage.jsx), [ContractsPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/ContractsPage.jsx): เปลี่ยนพื้นหลังที่เหลือทั้งหมดเป็น `#F8FAFC` (`#f8fafc`)
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.72s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r92\ppit-release.tar.gz` และอัปโหลดขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10328.189945`)
- **สถานะ Deploy (`10.188.120.149`):** Cutover รุ่น `20261230-r92` แล้ว (`/opt/ppit/current -> /opt/ppit/releases/20261230-r92`, `ppit-workspaces` & `ppit-hub` active, ดิสก์ `/` ใช้ `14G/24G` ว่าง `8.6G`)
- **งานค้าง:** ไม่มี (พร้อมตรวจสอบหน้าเว็บจริงบนเบราว์เซอร์)

## 2026-12-30 12:49 เวลาไทย · ปรับปรุง Unified Enterprise UI/UX มาตรฐานกลางทั้งระบบ (`20261230-r91`)

- **ไฟล์ที่แก้ไข (3 ไฟล์, เฉพาะ HTML/CSS styling — ไม่แตะ Logic/API/DB/Attributes):**
  - [index.html](file:///D:/ppit-system/client/index.html) และ [App.jsx](file:///D:/ppit-system/client/src/App.jsx): ปรับพื้นหลังหลักเป็น `#F8FAFC` (`#f8fafc`) ให้เป็นมาตรฐาน Modern Enterprise SaaS เดียวกันทุกหน้า
  - [index.css](file:///D:/ppit-system/client/src/index.css):
    - ปรับพื้นหลัง `body` และ `.app-shell-hd` เป็น `#f8fafc` พร้อมลำดับฟอนต์ `'Plus Jakarta Sans', 'Noto Sans Thai', 'Sarabun', ...`
    - เพิ่ม Focus Ring (`#6366f1`) และ Transition ที่สม่ำเสมอให้ `input`, `select`, `textarea` ทุกหน้า
    - ปรับ `.card-fit-hd` ให้ใช้ขอบมน `0.875rem` และเงาบาง (`0 1px 3px ...`) และเพิ่ม Sticky Header + Row Hover Highlight ให้ `.table-fit-hd`
- **ผล Build & สถานะการทดสอบ:**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 5.18s`)
  - แพ็กเกจ `C:\PPIT-Deploy-20261230-r91\ppit-release.tar.gz` สร้างสำเร็จแล้ว
  - **ติดขัดชั่วคราว:** `scp` ไปยัง VM `10.188.120.149` หมดเวลาเชื่อมต่อ (`Connection timed out` — คาดว่า VPN ยังไม่ได้เปิด) และ `tests/run-isolated.js` บน Windows ไม่สามารถสตาร์ตเซิร์ฟเวอร์ได้เนื่องจากไม่มี `server/node_modules` (`Cannot find module 'bcryptjs'`)
- **งานค้าง:** ต่อ VPN แล้วอัปโหลด `C:\PPIT-Deploy-20261230-r91\ppit-release.tar.gz` ขึ้น VM รัน `install-release.cjs --test` และ cutover

## 2026-12-29 15:23 เวลาไทย · เพิ่มระบบปรับแต่งขอบกระดาษ & ตัวอักษรในแม่แบบการพิมพ์ (`20261229-r90`)

- **ไฟล์ที่แก้ไข (9 ไฟล์):**
  - [PrintTemplatesManager.jsx](file:///D:/ppit-system/ppit-sale/client/components/PrintTemplatesManager.jsx): เพิ่มแผง **ระยะขอบกระดาษ & ตัวอักษร (กำหนดเอง)** ปรับขอบบน/ล่าง/ซ้าย/ขวา (`0–60 mm`), ขนาดฟอนต์ (`8–22 px`), ระยะห่างบรรทัด (`1.0–2.4`) พร้อมปุ่มค่าสำเร็จรูป (`มาตรฐาน +0.5" บน`, `หัวจดหมาย +1" บน`, `ประหยัดพื้นที่`) และปุ่มล้างค่ากำหนดเอง รองรับทั้งเอกสารขาย/ซื้อ/บัญชี, รายงาน และ `pagePrintTypes`
  - [ppit-sale/server/printLayout.js](file:///D:/ppit-system/ppit-sale/server/printLayout.js): เพิ่มการตรวจสอบและจัดเก็บ `margins` และ `typography` ใน `normalizePrintLayout` พร้อมรองรับ `pageTypes` (`version: 3`) และอนุญาตให้บันทึกเฉพาะขอบกระดาษ/ตัวอักษรโดยไม่ต้องจัดบล็อกใหม่
  - [ppit-sale/client/utils/printLayout.js](file:///D:/ppit-system/ppit-sale/client/utils/printLayout.js) และ [pagePrint.js](file:///D:/ppit-system/ppit-sale/client/utils/pagePrint.js): ฉีด CSS override ของ `margins` และ `typography` เข้าสู่เอกสารพิมพ์ทั้งแบบ `.sheet`, `@page/.page-wrap` และรายงาน `pagePrint.decorate`
  - [AccountingPaper.jsx](file:///D:/ppit-system/ppit-sale/client/components/AccountingPaper.jsx), [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx), [PurchaseGrPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseGrPrintModal.jsx): ปรับความสูงหน้าและเกณฑ์แบ่งหน้าอัตโนมัติตามส่วนต่างของ `margins` ที่ผู้ใช้กำหนด
  - [SalePrintLayoutEditor.jsx](file:///D:/ppit-system/ppit-sale/client/components/SalePrintLayoutEditor.jsx) และ [ReportLayoutEditor.jsx](file:///D:/ppit-system/ppit-sale/client/components/ReportLayoutEditor.jsx): รักษาค่า `margins`/`typography` เมื่อแก้ไขผังบล็อกหรือผังรายงาน
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 5.34s`)
  - `node D:\ppit-system\scripts\prepare-release.cjs C:\PPIT-Deploy-20261229-r90` และอัปโหลด `ppit-release.tar.gz` ขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10250.965292`)
- **งานค้าง:** รันคำสั่ง `sudo` cutover รุ่น `20261229-r90` บนเครื่องเซิร์ฟเวอร์จริง

## 2026-12-29 13:18 เวลาไทย · เพิ่มระยะขอบบนหัวฟอร์มและแบบรายงานอีก 0.5 นิ้ว (+13 มม.) (`20261229-r89`)

- **ไฟล์ที่แก้ไข (11 ไฟล์):**
  - ฟอร์มเอกสาร PPIT Sale: [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx) (`padding: 24mm 15mm 11mm`), [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx) (`padding: 22mm 10mm 9mm`), [PurchaseGrPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseGrPrintModal.jsx) (`margin: 22mm 10mm 9mm`), [DoubleEntryPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/DoubleEntryPrintModal.jsx) (`margin: 22mm 10mm 9mm`), [Wht50TawiPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/Wht50TawiPrintModal.jsx) (`margin: 25mm 12mm 12mm`)
  - แบบรายงานและงบการเงิน: [AccountingPaper.jsx](file:///D:/ppit-system/ppit-sale/client/components/AccountingPaper.jsx) (`margin: 22mm 10mm 9mm`), [ErpReportsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpReportsPage.jsx) (`margin: 22mm 10mm 9mm`), [PeriodicReportPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PeriodicReportPage.jsx) (`margin: 22mm 10mm 9mm`), [ReportsPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/ReportsPage.jsx) (`margin: 27mm 15mm 14mm`), [EgpReportsPage.jsx](file:///D:/ppit-system/ppit-egp/client/pages/EgpReportsPage.jsx) (`margin: 25mm 12mm 12mm`), [IncomingPage.jsx](file:///D:/ppit-system/ppit-doc/client/pages/IncomingPage.jsx) (`margin: 28mm 15mm 15mm`)
  - ปรับความสูงพื้นที่เนื้อหาและเกณฑ์แบ่งหน้า (budget `-13mm`) ให้สอดคล้องในทุกฟอร์มที่ล็อกความสูงหน้า เพื่อไม่ให้ส่วนท้ายหรือลายเซ็นตกขอบล่าง
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 5.84s`)
  - `node D:\ppit-system\scripts\prepare-release.cjs C:\PPIT-Deploy-20261229-r89` และอัปโหลด `ppit-release.tar.gz` ขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10590.406825`)
- **งานค้าง:** รันคำสั่ง `sudo` cutover รุ่น `20261229-r89` บนเครื่องเซิร์ฟเวอร์จริง

## 2026-12-29 13:12 เวลาไทย · ปรับผนวก ค. แบบ 2 ฝั่ง (36 งวดต่อหน้า A4) ในร่างสัญญา (`20261229-r88`)

- **ไฟล์ที่แก้ไข:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
  - ปรับตารางเอกสารแนบท้ายสัญญา (ผนวก ค.) เมื่อมีจำนวนงวด `>= 16` งวด ให้แบ่งแสดงแบบ 2 ฝั่งคู่กัน (`useTwoColsC = cRows.length >= 16`, `perPageC = useTwoColsC ? 36 : 18`) ฝั่งซ้าย 18 งวด + ฝั่งขวา 18 งวด ภายในหน้า A4 เดียว และแสดงแถบสรุปยอดรวมทั้งหมด (Grand Total) ด้านล่าง
  - ปรับขนาดตัวอักษรตาราง 2 ฝั่ง (`font-size:8.6px;line-height:1.25`) และหัวตารางแบบกระชับ (`งวด`, `ชำระ/ด.`, `ไม่รวมVAT`, `เงินต้น`, `ดอกเบี้ย`, `VAT`, `คงเหลือ`) เพื่อไม่ให้ล้นความกว้างหน้า A4
- **ผล Build & ทดสอบบน VM (`10.188.120.149`):**
  - `npm --prefix D:\ppit-system\client run build` ผ่าน (`✓ built in 4.92s`)
  - `node D:\ppit-system\scripts\prepare-release.cjs C:\PPIT-Deploy-20261229-r88` และอัปโหลด `ppit-release.tar.gz` ขึ้น VM แล้ว
  - `install-release.cjs --test` บน VM ผ่านทั้งหมด `36/36` (`pass 36, fail 0`, `duration_ms 10239.053314`)
- **งานค้าง:** รันคำสั่ง `sudo` cutover รุ่น `20261229-r88` บนเครื่องเซิร์ฟเวอร์จริง

## 2026-12-29 13:09 เวลาไทย · เพิ่มผนวก ค. ตารางแยกเงินต้น/ดอกเบี้ย/VAT ในร่างสัญญาสำหรับลูกค้าเอกชน (`20261229-r87`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
  - เพิ่มตัวเลือก **`แนบผนวก ค. ตารางแยกเงินต้น/ดอกเบี้ย/VAT (ลูกค้าเอกชน)`** พร้อมช่องปรับ **สัดส่วนเงินต้น (%)** (ค่าเริ่มต้น **`89.29981%`** ตามตารางเช่าซื้อจริงของ PPIT)
  - คำนวณรายงวดครบ 7 คอลัมน์: `งวดที่`, `ยอดชำระ/เดือน`, `เงินงวด (ไม่รวม VAT)`, `เงินต้น`, `ดอกเบี้ย`, `ภาษี (VAT)`, และ `ยอดเงินคงเหลือ` พร้อมแถวสรุปรวมท้ายตารางและแบ่งหน้า A4 (24 งวด/หน้า) พร้อมส่วนหัว-ส่วนท้าย-เลขหน้าครบทุกหน้า
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.55s`), แพ็กเกจ `C:\PPIT-Deploy-20261229-r87\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261229-r87`

## 2026-12-29 12:41 เวลาไทย · เรียงปุ่มออกบิลรายงวดเป็น IV → BL → TX ตาม Workflow (`20261229-r86`)

- **ไฟล์ที่แก้:**
  - [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx): เรียงปุ่มออกบิลในตารางงวดชำระเป็น **`ออก IV` | `ออก BL` | `ออก TX`** พร้อมแยกสีตาม Workflow (`emerald` / `green` / `teal`)
  - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx): เรียงปุ่มในหน้าต่างตารางงวดชำระเป็น **`ออก IV` | `ออก BL` | `ออก TX`** ให้ตรงกัน
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.85s`), แพ็กเกจ `C:\PPIT-Deploy-20261229-r86\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261229-r86`

## 2026-12-29 12:34 เวลาไทย · แก้ปัญหาสระ/วรรณยุกต์ถูกตัดขอบบนและเพิ่มระยะห่างบรรทัดทุกฟอร์มพิมพ์ A4 (`20261229-r85`)

- **ไฟล์ที่แก้:**
  - [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx): เพิ่ม `padding-top: 3px` ใน `.sheet-body` และตั้ง `line-height: 1.5; padding-top: 2px` ให้ `.contract-title` กับ `.annex-title` เพื่อไม่ให้วรรณยุกต์ (`้`, `๊`, `๋`) บนสระบนถูกตัดขอบ
  - [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx): ปรับ `body` `line-height: 1.5`, `.doc-th` `line-height: 1.45; padding-top: 2px`, `.org-name` `1.4`, `.org-sub` `1.42`, และ `.items-table td` `1.45`
  - [PurchaseGrPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/PurchaseGrPrintModal.jsx): เพิ่ม `body` `line-height: 1.48`, `.jv-title-th` `line-height: 1.42; padding-top: 2px`, และ `.contact-box` `1.5`
  - [DoubleEntryPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/DoubleEntryPrintModal.jsx): ปรับ `body` `line-height: 1.5`
  - [Wht50TawiPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/Wht50TawiPrintModal.jsx): ปรับ `body` `line-height: 1.52` และ `.head h1` `line-height: 1.45`
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.92s`), แพ็กเกจ `C:\PPIT-Deploy-20261229-r85\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261229-r85`

## 2026-12-28 15:34 เวลาไทย · ปรับความกว้างคอลัมน์และจัดกึ่งกลางหัวตารางรายการสินค้า A4 (`20261228-r84`)

- **ไฟล์ที่แก้:**
  - [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx): จัดหัวตาราง (`<th>`) ทุกคอลัมน์ให้อยู่กึ่งกลาง (`Center`), ปรับความกว้าง `ลำดับ: 34px`, `จำนวน: 46px` (ข้อมูลกึ่งกลาง), `หน่วย: 48px`, `ราคา/หน่วย: 88px`, `จำนวนเงิน: 92px` (รองรับตัวเลข 10 หลักรวม `.00`) เพื่อเพิ่มความกว้างคอลัมน์ `รายการ / รายละเอียด`
  - [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx): ปรับสัดส่วนคอลัมน์และจัดกึ่งกลางหัวตารางภาคผนวก ก. ให้ตรงกัน (`34px / auto / 46px / 48px / 88px / 92px`)
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.78s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r84\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r84`

## 2026-12-28 15:25 เวลาไทย · ซ่อนปุ่มอนุมัติบนใบเสร็จรับเงินที่รับชำระครบแล้ว (`20261228-r83`)

- **ไฟล์ที่แก้:**
  - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx): ซ่อนปุ่ม `อนุมัติ` (`canDoApprove`) บนใบเสร็จรับเงิน (`RC`) ที่มี `source_doc_id` หรือสถานะเป็น `รับชำระครบแล้ว` เพื่อไม่ให้กดอนุมัติซ้ำแล้วติด error
  - [saleRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/saleRoutes.js): ตั้ง `approval_status = 'approved'` ให้ใบเสร็จรับเงิน (`RC`) ที่สร้างจาก `POST /api/sale/payments/multi` โดยตรง
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.69s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r83\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r83`

## 2026-12-28 15:11 เวลาไทย · เพิ่มระบบดึง/อ้างอิงเอกสารต้นทางในฟอร์มสร้าง SO / IV / TX / RC พร้อมควบคุมบัญชีและการเงิน (`20261228-r82`)

- **ไฟล์ที่แก้:**
  - [saleRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/saleRoutes.js): ปลดล็อก `source_doc_id` ใน `POST /api/sale/documents` สำหรับ `SO ← QT`, `IV ← SO/QT`, `TX ← IV/SO/QT`, `RC ← TX/IV/BL` พร้อมตรวจสถานะอนุมัติ, กันออกซ้ำ, กันออกทั้งก้อนเมื่อมีตารางงวด, ผูก `sales_order_id`/`project_id`/`contract_id`, คัดลอก `schedules` (`QT→SO`), อัปเดตสถานะต้นทาง (`แปลงเอกสารแล้ว` / `ออกใบกำกับภาษีแล้ว`), และสำหรับ `RC` ที่อ้างอิง `TX/IV/BL` ตั้ง `is_cash_sale = 0` + บันทึก `sale_payments` + `recomputeDocPaymentState` + `autoPostSalePayment` เพื่อตัดลูกหนี้และลงบัญชีถูกต้องไม่ลงรายได้ซ้ำ
  - [SaleDocFormModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocFormModal.jsx): เพิ่มกล่อง **"ดึง / อ้างอิงข้อมูลจากเอกสารเดิม"** ด้านบนสุดของฟอร์มเมื่อสร้าง `SO / IV / TX / RC` ดึงลูกค้า รายการ ราคา เงื่อนไขเช่า และตารางงวดเข้าฟอร์มให้ตรวจแก้ก่อนบันทึกได้ทันที (แบบ FlowAccount)
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.45s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r82\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r82`

## 2026-12-28 14:17 เวลาไทย · เพิ่มตารางงวดชำระรายเดือนและปุ่มออก DO ในหน้าใบสั่งขาย (SO) (`20261228-r81`)

- **ไฟล์ที่แก้:** [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx)
  - เพิ่มปุ่ม **`ออก DO`** ข้างปุ่ม **`ออก IV`** บนแถบเครื่องมือของ SO เพื่อเปิด `DeliveryOrderModal` ส่งมอบสินค้าและตัดสต็อกจากหน้า SO ได้ทันที
  - ดึง **ตารางงวดชำระรายเดือน / เช่าซื้อ (`ws.order.schedules`)** มาแสดงในแท็บ **`งวดงาน & วางบิล`** พร้อมตัวกรอง `ทั้งหมด / รอออกบิล / ออกบิลแล้ว`, ปุ่ม **`ออก BL` / `ออก IV` / `ออก TX`** ทีละงวด, และคลิกเลขที่เอกสารที่ออกแล้วเพื่อดู/พิมพ์ได้ทันที
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.50s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r81\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r81`

## 2026-12-28 13:55 เวลาไทย · ปรับระยะห่างบรรทัด การย่อหน้า และวรรคคำภาษาไทยในร่างสัญญา (`20261228-r80`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
  - ปรับ `line-height` เนื้อหาสัญญาจาก `1.44` เป็น `1.56` (`LINE_MM = 5.1`), `.company-name` เป็น `1.35`, และ `.company-sub` เป็น `1.48` เพื่อไม่ให้สระบน/วรรณยุกต์ชิดบรรทัดบน
  - แยกย่อหน้าในข้อสัญญาด้วย `renderClauseBody()` เป็น `<p class="clause-p">` (`text-indent: 24px`) และข้อย่อย `1)`, `2)`, `3)` เป็น `<p class="clause-sub">` (`padding-left: 24px`) ให้ย่อหน้าสม่ำเสมอทุกข้อ
  - ตัดช่องว่างเกินหน้าคำว่า `ผู้ให้เช่า` / `ผู้ให้เช่าซื้อ` / `ผู้เช่า` / `ผู้เช่าซื้อ` ในข้อความอัตโนมัติ
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.58s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r80\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r80`

## 2026-12-28 13:49 เวลาไทย · ลบเส้นคั่นประและเส้นทึบเหนือข้อความลงนามในส่วนท้ายร่างสัญญา (`20261228-r79`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx) — ลบ `border-top: 1px dashed #cbd5e1;` บน `.sign-section` และลบ `.sign-line` ทั้ง 4 จุดเหนือข้อความ `ลงชื่อ ..........` ให้ส่วนท้ายดูสะอาดตาขึ้น
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.52s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r79\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r79`

## 2026-12-28 13:41 เวลาไทย · อัปเกรดร่างสัญญา (เพิ่มสัญญาเช่าซื้อ, ข้อกฎหมาย 9 ข้อ, ผู้ลงนามคนที่ 2, พยาน, S/N) (`20261228-r78`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
  - เพิ่มตัวเลือก **ประเภทสัญญา** รองรับ **สัญญาเช่าซื้อ (ป.พ.พ. มาตรา 572–574)** พร้อมสัญญาเช่าอุปกรณ์, สิทธิซอฟต์แวร์, สัญญาจ้างทำของ และสัญญาซื้อขาย
  - อัปเกรดข้อสัญญาเป็น **9 ข้อ** ตามสัญญาจริงของบริษัท (ความรับผิดกรณีเสียหาย/สูญหายไม่ว่าจากเหตุใด, การใช้ผิดกฎหมาย/ถูกยึดอายัด, ผิดนัด 2 งวดติดต่อกันสำหรับเช่าซื้อ, พิทักษ์ทรัพย์/ล้มละลาย, สิทธิ์ติดตามยึดคืนและค่าขาดประโยชน์, ความเป็นโมฆะแยกส่วนได้, การส่งคำบอกกล่าวทางไปรษณีย์ลงทะเบียนตอบรับ)
  - เพิ่มช่อง **ผู้ลงนามฝั่งลูกค้าคนที่ 2**, **ชื่อ/ตำแหน่งพยาน 1–2**, **Serial Number (S/N) รายรายการ**, และ **ข้อความยืนยันการส่งมอบ-รับมอบ** ท้ายผนวก ก.
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.83s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r78\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r78`

## 2026-12-28 13:27 เวลาไทย · ปรับความหนาแน่นหน้า 1 ให้พอดีและแสดงพยานท้ายเอกสารทุกหน้า (`20261228-r77`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx)
  - ปรับค่าประมาณความสูงข้อความ (`CHARS_PER_LINE = 114`, `LINE_MM = 4.7`, `BODY_BUDGET_NORMAL = 198`) ให้ตรงกับฟอนต์ Sarabun 12.5px จริง เพื่อไม่ให้ตัดหน้าเร็วเกินไป (ให้ข้อ 6 อยู่หน้า 1 ได้)
  - แสดงส่วนท้ายพร้อม **พยาน 2 ช่อง** บนทุกหน้าของเอกสาร (รวมหน้า 1, 3, 4 และภาคผนวก) และปรับความสูงตารางภาคผนวก ก/ข (`ITEM_BUDGET_MM = 148`, `perPage = 18/36`) ให้พอดีกับส่วนท้ายที่มีพยาน
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.70s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r77\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r77`

## 2026-12-28 13:23 เวลาไทย · แสดงหัวข้อถัดไปที่ข้อความต่อหน้าในร่างสัญญา (`20261228-r76`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx) — เพิ่ม `nextLabel` ใน `contractPages` เพื่อให้ข้อความท้ายหน้าเมื่อมีการขึ้นหน้าใหม่แสดงชื่อข้อสัญญาถัดไปแทน `.....` เช่น `ข้อ 6. การผิดสัญญา การผิดนัด และสิทธิบอกเลิกสัญญา / ต่อ หน้าที่ 2` (หรือ `<ชื่อข้อ> (ต่อ) / ต่อ หน้าที่ ...` กรณีตัดกลางข้อ)
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.66s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r76\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r76`

## 2026-12-28 13:18 เวลาไทย · จัดหน้า A4 ร่างสัญญาครบทุกหน้า (Header/Footer, เลขหน้า, ต่อหน้าถัดไป) (`20261228-r75`)

- **ไฟล์ที่แก้:** [SaleContractDraftModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleContractDraftModal.jsx) — ปรับ `handlePrintContract()` ให้แบ่งหน้ากระดาษ A4 (`297mm`) อัตโนมัติพร้อม `renderPageHeader(pageNo)` (โลโก้/ที่อยู่บริษัท/เลขที่สัญญา/`หน้า X/Y`) และ `renderPageFooter(withWitness)` (กล่องลงนาม 2 ฝ่าย + ตราประทับ/ลายเซ็นดิจิทัลบนทุกหน้า และเพิ่มพยานในหน้าสุดท้ายของเนื้อหาสัญญา) รวมถึงรองรับการแบ่งข้อสัญญาและตารางภาคผนวก ก/ข ข้ามหน้าพร้อมข้อความ `(ต่อจากหน้าที่ ...)` และ `..... / ต่อ หน้าที่ ...`
- **ผลตรวจ:** `npm --prefix D:\ppit-system\client run build` ผ่าน (`4.47s`), แพ็กเกจ `C:\PPIT-Deploy-20261228-r75\ppit-release.tar.gz`, อัปโหลดและรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่าน `36/36` (`fail 0`)
- **งานค้าง:** รอผู้ใช้นำขึ้นระบบจริง (cutover) บน VM `10.188.120.149` ด้วยรุ่น `20261228-r75`

## 2026-12-28 13:15 เวลาไทย · ปรับส่วนท้ายลงนามร่างสัญญาและดึงลายเซ็นดิจิทัล (`20261228-r74`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleContractDraftModal.jsx`:
    - ให้ดึง `/api/sale/documents/:id` เมื่อ `doc.approver_signature === undefined` เพื่อให้ลายเซ็นดิจิทัลของผู้อนุมัติแสดงคู่กับตราประทับ
    - ปรับรูปแบบช่องลงนามคู่สัญญาเป็น `ลงชื่อ ................................................ ผู้ให้เช่า/ผู้เช่า` + `( ชื่อ-นามสกุล )` + ตำแหน่งและชื่อองค์กร
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.50s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.38s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9776.93 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r74`

## 2026-12-28 13:12 เวลาไทย · เพิ่มหัวกระดาษบริษัทในแบบพิมพ์ร่างสัญญา (`20261228-r73`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleContractDraftModal.jsx`:
    - เพิ่มหัวกระดาษบริษัท (`.company-band`) ด้านบนสุดของหน้า 1 แสดงโลโก้ `PPIT`, ชื่อบริษัท, ที่อยู่เต็ม, เลขประจำตัวผู้เสียภาษี, เบอร์โทร และอีเมล
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.50s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.43s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9588.13 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r73`

## 2026-12-28 13:08 เวลาไทย · แก้ไขยอดรายเดือนโหมด `inclusive`, ที่อยู่บริษัท, การจัดหน้าลงนาม และหัวคอลัมน์ ผนวก ก. (`20261228-r72`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleContractDraftModal.jsx`:
    - แก้ **ข้อ 3** ให้ดึงยอดงวดจริง (`schedules[0].amount`) หรือเช็ก `vat_mode === 'exclusive'` ก่อนคูณ VAT 7% (แก้ปัญหา `1,075.00` กลายเป็น `1,150.25` เมื่อเลือก `inclusive`)
    - แก้ key ที่อยู่บริษัทเป็น `company_address_province` / `company_address_postal_code` ให้แสดง `จ.อุดรธานี 41000` ครบถ้วน
    - ปรับระยะบรรทัด (`padding: 13mm 16mm; font-size: 13px; line-height: 1.46`) และห่อข้อ 8 คู่กับ `.sign-section` (`page-break-inside: avoid`) ไม่ให้ช่องลงนามหลุดไปลอยหน้าเปล่าหน้า 2 คนเดียว
    - ปรับหัวตาราง **ผนวก ก.** ในโหมดเช่าเป็น `ราคา/เดือน` พร้อมระบุ `(N ด.)`
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.53s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.43s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9701.70 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r72`

## 2026-12-28 13:02 เวลาไทย · อัปเดตร่างสัญญาใน `SO` ให้อ้างอิงกฎหมายไทยครบถ้วน (`20261228-r71`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleContractDraftModal.jsx`:
    - อัปเดตเป็น 8 ข้อสัญญาที่อ้างอิงบทบัญญัติกฎหมายไทยครบถ้วนตามประเภทสัญญา:
      - เช่าทรัพย์สิน: ป.พ.พ. ลักษณะ 4 (มาตรา 537, 544, 546–550, 552–554, 560–562, 566)
      - จ้างทำของ: ป.พ.พ. ลักษณะ 7 (มาตรา 587, 595–600, 602) / ซื้อขาย: ป.พ.พ. ลักษณะ 1 (มาตรา 453, 458, 472–474)
      - ซอฟต์แวร์ & ข้อมูล: พ.ร.บ. ลิขสิทธิ์ พ.ศ. 2537 และ พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)
      - ภาษี/ผิดนัด/อิเล็กทรอนิกส์: ประมวลรัษฎากร (VAT, WHT มาตรา 50 ทวิ & คำสั่ง ท.ป. 4/2528 ข้อ 6/8, อากรแสตมป์ มาตรา 103–129), ป.พ.พ. มาตรา 204, 224, 387–388, และ พ.ร.บ. ธุรกรรมทางอิเล็กทรอนิกส์ พ.ศ. 2544 มาตรา 9 และมาตรา 26
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.53s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.39s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9725.39 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r71`

## 2026-12-28 12:58 เวลาไทย · คุมขั้นตอน `QT → SO` และเพิ่มฟังก์ชัน "ร่างสัญญาเช่า / สัญญาจ้าง (A4)" ใน `SO` (`20261228-r70`)

- **ไฟล์ที่สร้าง / แก้ไข**:
  - `ppit-sale/client/components/SaleContractDraftModal.jsx` *(ใหม่)*:
    - หน้าต่างร่างสัญญาภาษาไทยมาตรฐาน (7 ข้อสัญญา แก้ไขได้อิสระก่อนพิมพ์) ปรับชื่อสัญญาและบทบาทคู่สัญญาอัตโนมัติตาม `billing_mode` (`สัญญาเช่าอุปกรณ์`, `สัญญาอนุญาตให้ใช้สิทธิซอฟต์แวร์`, `สัญญาจ้างทำของ`, `สัญญาซื้อขาย`)
    - รองรับพิมพ์ A4 พร้อมตราประทับ + ลายเซ็นดิจิทัล + พยาน และเลือกแนบ **ผนวก ก. (รายการสินค้า/บริการ)** กับ **ผนวก ข. (ตารางงวดชำระ)** ได้
  - `ppit-sale/client/pages/SaleOrdersPage.jsx`: เพิ่มปุ่ม **`ร่างสัญญา`** ในหน้าจัดการ `SO`
  - `ppit-sale/client/pages/SaleDocumentsPage.jsx` และ `ppit-sale/server/routes/saleRoutes.js`:
    - คุมขั้นตอน `QT → SO`: ใน `QT` ให้ดูตารางงวดและกด **แปลงเป็น SO** ได้เท่านั้น ส่วนการออกบิลรายงวด (`BL / IV / TX`) ทำได้จาก `SO` เท่านั้น (ป้องกันการข้ามขั้นตอน `SO`)
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.59s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.47s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9824.14 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r70`

## 2026-12-28 12:45 เวลาไทย · ปรับปรุง Modal ตารางงวดชำระ / ออกบิลรายงวด (`20261228-r69`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/pages/SaleDocumentsPage.jsx`:
    - เพิ่มแถบสรุปยอดความคืบหน้า (`ออกบิลแล้ว X/Y งวด (฿...) • คงเหลือ ... งวด (฿...)`)
    - เพิ่มปุ่มกรอง `ทั้งหมด` / `รอออกบิล` / `ออกบิลแล้ว` ในหน้าต่างตารางงวดชำระ
    - ปรับป้ายเลขเอกสารที่ออกบิลแล้ว (`PPIT-BL-... (ออกบิลแล้ว)`) ให้เป็นปุ่มคลิกเปิดดู/พิมพ์เอกสารได้ทันที และแสดง 1 บรรทัดไม่ห่อ (`whitespace-nowrap`)
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.45s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.40s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9744.55 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r69`

## 2026-12-28 12:38 เวลาไทย · ล็อกยอด `grand_total` ตอนออกบิลจากงวดชำระให้ตรงกับตารางงวด (`20261228-r68`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/server/routes/saleRoutes.js`:
    - ตรวจสอบ `POST /api/sale/documents/:id/schedules/:scheduleId/bill` (พบว่ามี `carrySalePartner(newId, src)` อยู่แล้ว) และเพิ่ม guard ปรับ `totals.vat_amount` / `totals.grand_total` / `totals.net_receivable` ให้ตรงกับ `schedule.amount` เมื่อ `vatMode === 'exclusive'` เพื่อป้องกันคลาดเคลื่อน 1 สตางค์ตอนถอด VAT
- **ผลการบิลด์และทดสอบ**:
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.47s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9639.22 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r68`

## 2026-12-28 12:25 เวลาไทย · เก็บความละเอียด `unit_price` 6 ตำแหน่งในโหมดเช่ารายเดือน (`20261228-r67`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/utils/saleCalc.js` และ `ppit-sale/server/routes/saleRoutes.js`:
    - ปรับ `computeSaleTotals` ให้เก็บ `unit_price` ที่ทศนิยม 6 ตำแหน่ง (`Number(unitPrice.toFixed(6))`) เมื่อ `isRental && chargeType === 'recurring'` เพื่อไม่ให้ยอดรวมตลอดสัญญาหายไป (เช่น `12,900 ÷ 36 = 358.333333 × 36 = 12,900.00` เป๊ะ ไม่กลายเป็น `12,899.88`)
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.45s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.50s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9725.37 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r67`

## 2026-12-28 12:06 เวลาไทย · แก้ไข `round2 is not defined` ใน `SaleDocFormModal` (`20261228-r66`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocFormModal.jsx`: เพิ่ม `round2` ใน import จาก `../utils/saleCalc`
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.44s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.43s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9664.85 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r66`

## 2026-12-28 12:02 เวลาไทย · แบ่งตารางเอกสารแนบท้ายเป็น 2 ฝั่งอัตโนมัติเมื่อมี 16 งวดขึ้นไป (`20261228-r65`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - เมื่อ `schedules.length >= 16` (เช่น สัญญา 18, 24, 36 เดือน) ให้แสดงตารางเอกสารแนบท้ายแบบ **2 ฝั่ง (ซ้าย–ขวา)** อัตโนมัติ (สูงสุด 48 งวด/หน้า A4 แนวตั้ง) เพื่อให้งวด 1–18 อยู่ฝั่งซ้าย และ 19–36 อยู่ฝั่งขวา จบครบในเอกสารแนบท้าย **1 แผ่นเดียว**
    - กรณีน้อยกว่า 16 งวดยังคงแสดงแบบตารางเดี่ยวเต็มความกว้างเหมือนเดิม
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.62s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.38s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9500.47 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r65`

## 2026-12-28 11:56 เวลาไทย · ปรับจำนวนงวดต่อหน้าในเอกสารแนบท้ายให้เต็มหน้ากระดาษ (`20261228-r64`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - ปรับ `rowsPerAttPage` ในหน้าเอกสารแนบท้ายเป็น **27 งวด/หน้า** สำหรับ A4 แนวตั้ง (15 งวดสำหรับ A4 แนวนอน, 14/10 งวดสำหรับ A5) จากเดิม 22 งวด เพื่อเติมพื้นที่ว่างด้านล่างของตารางให้พอดี
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.79s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.42s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9792.44 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r64`

## 2026-12-28 11:50 เวลาไทย · เพิ่มโหมด "กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)" สำหรับใบเสนอราคาเช่า (`20261228-r63`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocFormModal.jsx`:
    - เพิ่ม `rentalPriceMode` (`'divide_months'` สำหรับเอกสารใหม่ / `'monthly'` สำหรับแก้ไขเอกสารเดิม) พร้อมปุ่มสลับ `กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)` vs `กรอกราคาเช่า/เดือน (× เดือน)` ในแถบตั้งค่าเช่า
    - ในโหมด `divide_months` เมื่อกรอกราคาขายรวมหรือดึงสินค้าจากคลังสินค้า ระบบจะหารด้วยจำนวนเดือน (`toFixed(6)`) เพื่อคำนวณ `unit_price` รายเดือนให้โดยอัตโนมัติ พร้อมแสดง `= ฿.../ด.` ใต้ช่องกรอก และเมื่อสร้างงวดรายเดือน (`generateRentalSchedules`) ระบบจะปรับเศษสตางค์ในงวดสุดท้ายให้ตรงกับราคาขายรวมพอดี
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - ในโหมดเช่า (`rental_equipment` / `rental_software`) ปรับหัวคอลัมน์เป็น `ราคา/เดือน` และแสดง `(N ด.)` ใต้ราคาต่อเดือนของรายการรายเดือน
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.40s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.xx s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9762.10 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r63`

## 2026-12-28 11:40 เวลาไทย · แยกตารางงวดชำระ / สัญญาเช่ารายเดือนเป็น "เอกสารแนบท้าย" (`20261228-r62`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - ย้ายตาราง `schedules` (`billing_mode !== 'standard'`) ออกจากท้ายเอกสารหลัก ให้แสดงเป็นข้อความสรุปสั้น 1 กล่องบนเอกสารหลัก (คืนพื้นที่ตารางสินค้าหลักให้ไม่โดนบีบ)
    - สร้างหน้า **เอกสารแนบท้ายตารางงวดชำระ (`PAYMENT SCHEDULE ATTACHMENT`)** ต่อท้ายเอกสารหลักอัตโนมัติ มีหัวบริษัท เลขที่เอกสารอ้างอิง ชื่อลูกค้า ระยะเวลาสัญญา ค่าบริการรายเดือน ตารางงวด (ตัดหน้าอัตโนมัติ 22 งวด/หน้า A4 แนวตั้ง) สรุปยอดรวมตัวอักษร และช่องลงนามพร้อมตราประทับ
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.75s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.40s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9580.48 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r62`

## 2026-12-28 11:32 เวลาไทย · ขยับตราประทับบริษัทให้อยู่เหนือเส้นเซ็นในแบบพิมพ์ Sale (`20261228-r61`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - ปรับ `.sign-space` เป็น `height: 56px` พร้อม `align-items: flex-end; padding-bottom: 3px;` และลด `.stamp` เป็น `max-height: 52px; max-width: 96px;` (รวมถึงพรีวิว `embedded` เป็น `h-14 pb-1 items-end`) เพื่อไม่ให้ตราประทับทับเส้นสีดำใต้ช่องลงนาม
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.53s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.35s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `9775.01 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r61`

## 2026-12-28 11:25 เวลาไทย · เพิ่มความจุหน้า 1 และแก้ตัวคั่น `•` หัวบริษัทในแบบพิมพ์ Sale (`20261228-r60`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - เพิ่ม `MAX_INTERMEDIATE_MM` (`184 mm`) และ `MAX_LAST_PAGE_MM` (`182 mm`) สำหรับ A4 แนวตั้ง พร้อมปรับ `descWrapW` (`64` ตัวอักษรเมื่อซ่อนคอลัมน์ส่วนลด) และ `nameLines` (`48` ตัวอักษร) เพื่อให้รายการที่ 3 แสดงรายละเอียดต่อในหน้า 1 ได้เต็มพื้นที่ยิ่งขึ้น
    - ปรับบรรทัดข้อมูลบริษัท (Tax ID, โทร, อีเมล) ให้ใช้ `display:flex; flex-wrap:wrap; column-gap:12px;` แทน `' • '` เพื่อไม่ให้มีจุด `•` ห้อยท้ายบรรทัดก่อนอีเมล
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.89s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.54s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `14324.92 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261228-r60`

## 2026-12-26 13:24 เวลาไทย · ปรับปรุงแบบพิมพ์เอกสาร Sale และตัวจัดรูปสเปคครบชุด (`20261226-r59`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocPrintModal.jsx`:
    - ย้ายตราประทับบริษัท (`company_stamp`) ไปวางในช่อง **`ผู้มีอำนาจลงนาม / ผู้อนุมัติ`** คู่กับลายเซ็น และแสดงชื่อผู้ขาย/ผู้จัดทำ (`salesperson_name`) ในช่องเซ็นตรงกลาง
    - ซ่อนกล่องช่องทางชำระเงินและ QR PromptPay โดยอัตโนมัติใน `QT` / `CN` (ยังเปิด/ปิดเองได้ในแถบเครื่องมือ)
    - ปรับโควตาความสูงต่อหน้าสำหรับ A4 แนวตั้งเป็น `172 mm` เพื่อแก้ปัญหาหน้า 2 ตัดเร็วเกินไป และซ่อนคอลัมน์ `ส่วนลด` อัตโนมัติเมื่อทุกรายการไม่มีส่วนลด (คืนความกว้างให้ช่องรายการ/สเปค)
    - ตั้ง `@page { margin: 0; }` + padding ใน `.sheet` (`9mm 10mm`) เพื่อตัดข้อความ `about:blank` / วันที่ของเบราว์เซอร์
    - แก้จุด `•` ห้อยท้ายบรรทัดก่อน `info@ppit.co.th`, เพิ่มระยะห่างใต้ `ต้นฉบับ / ORIGINAL`, ไม่แสดง `(สำนักงานใหญ่)` เมื่อ `customer_tax_id` ว่าง/`-`, และรวม `source_doc_number` + `reference_no` ในช่องอ้างอิง
  - `ppit-sale/client/pages/ProductsPage.jsx`:
    - แก้ regex ใน `handleCleanFormatSpec` เป็น `/^[\s•\-*]+|^\s*\d+[.)]\s*/` ไม่ให้ตัดตัวเลขจริงของสเปค (`1 x 16GB`, `512 GB`, `14 inch`)
- **ผลการบิลด์และทดสอบ**:
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.62s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `10422.42 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261226-r59`

## 2026-12-26 13:06 เวลาไทย · แก้ไข migration `sale_documents` สำหรับโหมดแยกฐานข้อมูล `ppit-workspaces` (`20261226-r58`)

- **สาเหตุที่ `r57` ยังติด `FOREIGN KEY constraint failed`**:
  - ในโหมดแยกฐานข้อมูล (`WORKSPACE_DB_DIR` / `ppit-workspaces`) ฟังก์ชัน `initDatabase()` จะ return ออกก่อนช่วง migration ด้านล่าง และตาราง `sale_documents` อยู่ใน `sale` schema (`ppit-sale.db`) โดยอ้างอิง `_ppit_ref_employees(id)`
- **ไฟล์ที่แก้ไข**:
  - `server/db.js`:
    - แยกฟังก์ชัน `ensureSaleDocumentsEmployeeFkDropped(schema = 'main')` เพื่อตรวจสอบ `schema.sqlite_schema` และถอดทั้ง `REFERENCES employees(id)` และ `REFERENCES "_ppit_ref_employees"(id)` ออกจาก `sale_documents`
    - เรียก `ensureSaleDocumentsEmployeeFkDropped('sale')` ตั้งแต่ช่วงต้นของ `initDatabase()` เมื่อ `WORKSPACE_DB_DIR` เปิดใช้งาน และเรียก `ensureSaleDocumentsEmployeeFkDropped('main')` ในโหมดฐานข้อมูลเดียว
- **ผลการบิลด์และทดสอบ**:
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.53s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `10576.28 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261226-r58`

## 2026-12-26 13:02 เวลาไทย · แก้ไข `FOREIGN KEY constraint failed` เมื่อบันทึกเอกสาร Sale (`20261226-r57`)

- **สาเหตุ**:
  - ฟอร์มสร้าง/แก้ไขเอกสาร Sale (`SaleDocFormModal`) ดึงรายชื่อพนักงานขายและผู้อนุมัติจาก `sale_employees` (`/api/sale/employees`) แต่ตาราง `sale_documents` ยังมี `FOREIGN KEY (salesperson_id) REFERENCES employees(id)` และ `FOREIGN KEY (approver_id) REFERENCES employees(id)` ทำให้เมื่อเลือกพนักงานจาก `sale_employees` แล้วบันทึกเกิด `FOREIGN KEY constraint failed`
- **ไฟล์ที่แก้ไข**:
  - `server/db.js`:
    - ถอด `FOREIGN KEY (salesperson_id) REFERENCES employees(id) ON DELETE SET NULL` และ `FOREIGN KEY (approver_id) REFERENCES employees(id) ON DELETE SET NULL` ออกจาก `CREATE TABLE IF NOT EXISTS sale_documents`
    - เพิ่ม migration (2b) ตรวจสอบ `sqlite_master` ของ `sale_documents` เพื่อ rebuild ตารางถอด FK เก่าที่อ้างอิง `employees(id)` ออกโดยคงข้อมูลและ index เดิมทั้งหมด
  - `ppit-sale/server/routes/saleRoutes.js`:
    - อัปเดต query ดึงรายละเอียด/รายการ/export เอกสาร (`buildSaleDocumentDetail`, `GET /api/sale/documents/export`, `GET /api/sale/documents`) ให้ `LEFT JOIN sale_employees` ร่วมกับ `employees` ผ่าน `COALESCE(sp_sale.full_name, sp.full_name)` และ `COALESCE(ap_sale.full_name, ap.full_name)`
- **ผลการบิลด์และทดสอบ**:
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.47s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `10620.63 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261226-r57`

## 2026-12-26 12:55 เวลาไทย · แก้ไขความผิดปกติใน Modal ทะเบียนพนักงาน (`20261226-r56`)

- **ไฟล์ที่แก้ไข**:
  - `client/src/components/EditableSelect.jsx`:
    - ห่อ `<select>` ด้วย `relative` + `appearance-none pr-9` และไอคอน `ChevronDown` ด้านขวา ไม่ให้ลูกศร dropdown ชิดขอบกรอบ
    - เปลี่ยนป๊อปอัป `+ เพิ่ม/ลบ` จาก `<form onSubmit={handleAdd}>` เป็น `div` + `onClick`/`onKeyDown` (`Enter`) เพื่อแก้ปัญหา `<form>` ซ้อน `<form>` เมื่อใช้งานใน Modal ที่มี `<form>` ครอบอยู่
  - `client/src/components/SignaturePad.jsx`:
    - เพิ่ม `ResizeObserver` ซิงค์ `canvasWidth` ตามความกว้างจริงของกล่อง ไม่ให้เส้นและรูปลายเซ็นยืดออกด้านข้าง
    - รีเซ็ต `e.target.value = ''` ใน `handleUploadImage` เพื่อให้อัปโหลดรูปเดิมซ้ำหลังล้างลายเซ็นได้
  - `ppit-doc/client/pages/EmployeesPage.jsx`:
    - ส่ง `labelClassName="block text-xs font-medium text-slate-700"` ให้ `EditableSelect` (`ตำแหน่ง`, `แผนก / ฝ่าย`) เพื่อให้น้ำหนักฟอนต์ label สม่ำเสมอทั้ง Modal
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.63s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.76s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`, `10290.58 ms`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261226-r56`

## 2026-12-26 12:20 เวลาไทย · ปรับหน้าต่างสร้าง/แก้ไขเอกสาร Sale (`SaleDocFormModal`) ให้ครบและใช้งานง่าย (`20261226-r55`)

- **ไฟล์ที่แก้ไข**:
  - `ppit-sale/client/components/SaleDocFormModal.jsx`:
    - อัปเดตคำอธิบายหัว Modal เป็น `เชื่อมฐานข้อมูลคู่ค้า/ลูกค้า PPIT Sale + ทะเบียนสินค้า + สัญญา & งวดงานอัตโนมัติ`
    - ย่อ placeholder ช่องบาร์โค้ดเป็น `สแกนบาร์โค้ด (Enter)` และขยายเป็น `w-44` ไม่ให้ข้อความถูกตัด
    - ปรับ padding ฟอร์มเป็น `p-4 pb-8 space-y-3` และ sticky footer เป็น `-mx-4 -mb-8 py-2.5` เพื่อไม่ให้แถบบาร์ล่างบังยอด `จำนวนเงินรวมทั้งสิ้น`
    - เพิ่มปุ่มเลื่อนแถวขึ้น/ลง (`ArrowUp`, `ArrowDown`) และคัดลอกแถว (`Copy`) ข้างปุ่มลบ (`Trash2`) ในแต่ละแถวรายการ
- **ผลการบิลด์และทดสอบ**:
  - Local `vite build`: ผ่าน (`✓ built in 4.72s`)
  - VM `10.188.120.149` (`install-release.cjs --test`): `vite build` ผ่าน (`✓ built in 2.74s`), `next build` ผ่าน, Integration Suite ผ่าน `36/36` (`fail 0`)
- **สถานะแพ็กเกจ**:
  - อัปโหลด `ppit-release.tar.gz` และแตกไฟล์ไว้ที่ `~/ppit-release-new/ppit-release` บน VM `10.188.120.149` พร้อม cutover เป็น `/opt/ppit/releases/20261226-r55`

## 2026-12-25 12:48 เวลาไทย · ปรับจำนวนแถวต่อหน้าในตาราง GL ให้เต็มพื้นที่ถึงด้านล่าง (`20261225-r54`)
- **ปัญหา:** หน้า `แยกประเภท (GL)` ใน [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx#L205-L210) ใช้ `rowHeight: 46` และ `maxRows: 24` ทำให้แสดงเพียง `14/หน้า` ทั้งที่พื้นที่ด้านล่างยังว่างอีกมาก
- **การแก้ไข:** ปรับ `useAutoFitPageSize` ใน `AccountingPage.jsx` เป็น `rowHeight: tab === 'journals' ? 110 : tab === 'gl' ? 33 : 40`, `headerHeight: tab === 'coa' ? 86 : 36`, `maxRows: tab === 'journals' ? 12 : 45`
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.58s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r54\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10410.25ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r54` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 12:41 เวลาไทย · แก้ `z-index` ของ Sidebar ย่อไม่ให้หัวตารางทับ (`20261225-r53`)
- **ปัญหา:** เมื่อย่อแถบเมนูด้านซ้าย (`sidebarCollapsed`) แล้วกางเมนูย่อยลอยออกมา (`flyout`) หัวตารางแบบ `sticky` ในพื้นที่เนื้อหาหลักลอยขึ้นมาทับเมนูย่อย เพราะ `<aside>` มี `sticky top-0` โดยไม่ได้กำหนด `z-index`
- **การแก้ไข:** เพิ่ม `z-40` ให้ `<aside>` ใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx#L1237)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.65s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r53\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10243.28ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r53` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 12:38 เวลาไทย · แก้ปัญหา 500 `no such table: pdc_cheques` บนฐานแยกและแก้พื้นหลัง Modal (`20261225-r52`)
- **ปัญหา:**
  1. บน VM ที่แยกฐาน `ppit-sale.db` แล้ว ฟังก์ชัน `initDatabase()` ใน [db.js](file:///D:/ppit-system/server/db.js) return ออกหลังรัน `ensure*('sale')` ทำให้ไม่สร้างตารางใหม่ทั้ง 9 ตารางลง `ppit-sale.db` เกิด error `500 (no such table: pdc_cheques)`
  2. Modal ใน [ErpExtendedPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpExtendedPage.jsx) และ [CommissionPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/CommissionPage.jsx) ใช้คลาส `modal-card-hd` ซึ่งไม่มี `bg-white` ทำให้พื้นหลังโปร่งใส
- **การแก้ไข:**
  1. เพิ่ม `ensureErpExtendedAndCommissionSchema('sale')` ใน `initDatabase()` ของ [db.js](file:///D:/ppit-system/server/db.js)
  2. แก้ Modal wrapper และ card ใน `ErpExtendedPage.jsx` และ `CommissionPage.jsx` เป็น `bg-white rounded-2xl shadow-xl border border-slate-200`
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.66s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r52\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10368.61ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r52` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 12:24 เวลาไทย · สร้างระบบคำนวณและจ่ายค่าคอมมิชชั่น & Incentive (`20261225-r51`)
- **งานที่ทำ:**
  1. เพิ่มตาราง `commission_rules`, `commission_targets`, `commission_records` ใน [db.js](file:///D:/ppit-system/server/db.js) และลงทะเบียนใน `saleTables` ของ [workspaceDatabases.js](file:///D:/ppit-system/server/workspaceDatabases.js)
  2. สร้าง API routes ใน [commissionRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/commissionRoutes.js) (mount ใน [hardening.js](file:///D:/ppit-system/server/hardening.js)):
     - จัดการกติกา (`gross_profit` / `net_sales`, `flat` / `tiered`, `min_margin_pct`, `require_collection`)
     - ตั้งเป้าหมายยอดขายรายบุคคลรายเดือน
     - คำนวณยอดคอมมิชชั่นอัตโนมัติ (ปลดล็อกสิทธิ์จ่ายเมื่อรับชำระเงิน `RC` แล้ว), อนุมัติ และออกใบสำคัญจ่าย (`PV`) พร้อมหัก ณ ที่จ่ายและลงบัญชีคู่
  3. สร้างหน้า UI [CommissionPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/CommissionPage.jsx) และเชื่อมเมนู `ค่าคอมมิชชั่น & Incentive` (`sale_commissions`) ใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx) และ [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.70s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r51\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10194.13ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r51` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 12:15 เวลาไทย · จัดระเบียบหน้าตั้งค่าข้อมูลบริษัท PPIT Sale ใหม่ (`20261225-r50`)
- **ปัญหา:** หน้าตั้งค่า **ข้อมูลบริษัทที่ใช้งานระบบ** ใน PPIT Sale ([UsersSettingsPage.jsx](file:///D:/ppit-system/client/src/pages/UsersSettingsPage.jsx)) ยังแสดงหัวข้อ `ผู้ใช้งานและการตั้งค่าระบบ [ตั้งค่าระบบกลาง]` และมีช่องเฉพาะของ PPIT Doc ปนอยู่ (`คำนำหน้าหลัก`, `ตัวคั่นเลขรัน`, `แจ้งเตือน (วัน)`, `โดเมน Passkey`, `นโยบาย MFA ลงนาม`, `รูปแบบเลขที่หนังสือออก`) รวมถึงยังไม่ได้แบ่งกรอบการ์ดชัดเจน
- **การแก้ไข:**
  1. ปรับหัวข้อเมื่ออยู่ในโหมด `isSaleSettings` เป็น `ตั้งค่าระบบ PPIT Sale [PPIT Sale]`
  2. ซ่อนช่องตั้งค่าเฉพาะของ PPIT Doc เมื่ออยู่ในโหมด `isSaleSettings`
  3. จัดเลย์เอาต์หน้าข้อมูลบริษัทเป็น **3 การ์ดแยกสัดส่วน** (`ข้อมูลทั่วไป โลโก้ & ผู้เสียภาษี`, `ที่อยู่สำนักงาน`, `บัญชีธนาคารของบริษัท`) บนพื้นหลัง `bg-slate-50/40`
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.61s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r50\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10119.26ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r50` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 11:25 เวลาไทย · ปรับผังบัญชี (COA Tree) ให้กระชับ ไม่เยื้องล้นจอ (`20261225-r49`)
- **ปัญหา:** โครงสร้างต้นไม้ผังบัญชี 5 หลักใน [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx) เยื้องตามความลึก (`depth * 18px`) ทำให้เมื่อกางหมวดย่อยหลายชั้นแล้วเยื้องทะแยงล้นจอ และแสดงปุ่ม `+ สร้างผังบัญชี` ซ้ำท้ายทุกโฟลเดอร์
- **การแก้ไข:**
  1. จำกัดระยะเยื้องสูงสุดของต้นไม้ผังบัญชีเป็น `Math.min(depth, 4) * 14 + 8` px และปรับระยะห่างแถวให้กระชับ (`py-1 px-2`)
  2. นำปุ่ม `+ สร้างผังบัญชี` ท้ายทุกโฟลเดอร์ออก แล้วเปลี่ยนเป็นปุ่ม `+ เพิ่มย่อย` ที่แสดงเฉพาะเมื่อวางเมาส์บนแถวหมวดบัญชี
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.51s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r49\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 14929.22ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r49` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 11:22 เวลาไทย · เพิ่ม 5 โมดูลใหม่และจัดลำดับเลขแถบเมนู PPIT Sale (`20261225-r48`)
- **งานที่ทำ:**
  1. เพิ่มตารางใหม่ใน `ppit-sale.db` ([db.js](file:///D:/ppit-system/server/db.js) และ [workspaceDatabases.js](file:///D:/ppit-system/server/workspaceDatabases.js)): `stock_takes`, `stock_take_items`, `sales_returns`, `sales_return_items`, `rma_tickets`, `pdc_cheques`
  2. สร้าง API routes ใหม่ใน [erpExtendedRoutes.js](file:///D:/ppit-system/ppit-sale/server/routes/erpExtendedRoutes.js) (mount ใน [hardening.js](file:///D:/ppit-system/server/hardening.js)) ครบทั้ง 5 โมดูล:
     - ตรวจนับสต็อกประจำงวด (`/api/erp/stock-takes`)
     - รับคืนสินค้าเข้าคลัง (`/api/erp/sales-returns`)
     - ทะเบียนเคลม & ซ่อม (`/api/erp/rma`)
     - ทะเบียนเช็ครับ / เช็คจ่ายล่วงหน้า (`/api/erp/pdc`)
     - ปิดบัญชีสิ้นปี & ปิดล็อก 12 งวด (`/api/erp/year-end/preview`, `/api/erp/year-end/close`)
  3. สร้างหน้า UI ใน [ErpExtendedPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpExtendedPage.jsx) และเชื่อมเมนูพร้อมจัดลำดับเลขหมวดเมนู `1..11` ใน [App.jsx](file:///D:/ppit-system/client/src/App.jsx) และ [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build` + `next build`) และ `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10156.22ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r48` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:55 เวลาไทย · ยุบรวมปุ่มคำสั่งด้านขวาบนหัวข้อหน้าเข้าเมนู Dropdown ทั้งโครงการ (`20261225-r44`)
- **งานที่ทำ:**
  1. สร้าง [HeaderActionsDropdown.jsx](file:///D:/ppit-system/client/src/components/HeaderActionsDropdown.jsx) และเพิ่มโหมด `headless` + `canUseAccountingPrint` ใน [AccountingPrintCenter.jsx](file:///D:/ppit-system/ppit-sale/client/components/AccountingPrintCenter.jsx) เพื่อเปิด Dialog แบบพิมพ์เพิ่มเติมจากในเมนู Dropdown ได้โดยไม่หลุด state
  2. นำ `HeaderActionsDropdown` ไปใช้รวมปุ่มคำสั่งด้านขวาบนหัวข้อหน้าทั้งหมด 11 หน้า (โดยไม่แก้ไข Workflow Stepper):
     - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx), [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx), [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx), [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx), [SaleDashboardPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDashboardPage.jsx)
     - [AccountingPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/AccountingPage.jsx), [ProductsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ProductsPage.jsx), [BranchWarehousePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/BranchWarehousePage.jsx), [ErpReportsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/ErpReportsPage.jsx), [TaxReportsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/TaxReportsPage.jsx), [PeriodicReportPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PeriodicReportPage.jsx)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.53s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r44\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10127.86ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r44` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:45 เวลาไทย · คืนค่า Workflow Stepper เป็นแถบปุ่มขั้นตอนแนวนอนเหมือนเดิม (`20261225-r43`)
- **งานที่ทำ:** ปรับ [SaleWorkflowStepper.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleWorkflowStepper.jsx) จาก Dropdown กลับมาเป็นแถบปุ่มขั้นตอนแนวนอนเหมือนรุ่น `20261225-r41` (วางใต้หัวข้อหน้าเหมือนกันทุกหน้าทั้งสายงานขาย `QT → SO → DO → IV → BL → TX → RC` และสายงานจัดซื้อ/การเงิน `PR → PO → GR → EXP → PV`)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.66s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r43\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10096.98ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r43` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:42 เวลาไทย · ปรับ Workflow Stepper เป็นเมนู Dropdown (`20261225-r42`)
- **งานที่ทำ:**
  1. ปรับ [SaleWorkflowStepper.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleWorkflowStepper.jsx) จากแถบปุ่มแนวนอนเป็นเมนู **Dropdown** (`ขั้นตอนงานขาย / รับเงิน:` และ `ขั้นตอนจัดซื้อ / จ่ายเงิน:`) แสดงขั้นตอนปัจจุบันพร้อมลูกศร กดเปิดรายการลำดับ `1..N` เพื่อคลิกสลับหน้าได้ และปิดอัตโนมัติเมื่อคลิกนอกกรอบหรือกด `Escape`
  2. ลบ release เก่าบน VM (`10.188.120.149`) ทำให้ `/` มีพื้นที่ว่าง `8.9G` (ใช้ไป `60%`)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.54s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r42\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10217.85ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r42` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:38 เวลาไทย · จัดตำแหน่ง Workflow Stepper ให้อยู่ล่างหัวข้อหน้าเหมือนกันทุกหน้า (`20261225-r41`)
- **ปัญหา:** ในรุ่น `20261225-r40` ตำแหน่งของ `SaleWorkflowStepper` ใน `SaleDocumentsPage`, `InventoryPage`, และ `PurchasePage` อยู่เหนือหัวข้อหน้า (และใน `PurchasePage` มีแถบขั้นตอนเดิมซ้ำซ้อน) ไม่ตรงกับ `SaleOrdersPage` ที่วางอยู่ใต้หัวข้อหน้า
- **การแก้ไข:**
  1. ย้าย `<SaleWorkflowStepper />` ลงมาวาง **ใต้หัวข้อหน้า** (ก่อนแถบ KPI) ใน [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx), [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx) และ [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx)
  2. นำแถบขั้นตอนจัดซื้อแบบเก่าที่ซ้ำใน `PurchasePage.jsx` ออก
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.59s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r41\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 15009.06ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r41` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:35 เวลาไทย · เพิ่ม Shared Workflow Stepper ครบทุกหน้าทั้งสายงานขาย (AR) และจัดซื้อ/การเงิน (AP) (`20261225-r40`)
- **งานที่ทำ:**
  1. สร้าง [SaleWorkflowStepper.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleWorkflowStepper.jsx) รองรับ 2 สายงาน:
     - `flow="ar"`: `QT → SO → DO → IV → BL → TX → RC`
     - `flow="ap"`: `PR → PO → GR → EXP → PV`
  2. ติดตั้งลงในทุกหน้าของทั้ง 2 สายงาน:
     - [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx) (แทนแถบเดิม)
     - [SaleDocumentsPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleDocumentsPage.jsx) (`QT`, `IV`, `BL`, `TX`, `RC`)
     - [InventoryPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/InventoryPage.jsx) (`DO` แสดง AR stepper, `GR` แสดง AP stepper)
     - [PurchasePage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/PurchasePage.jsx) (`PR`, `PO`/`WO`, `EXP`, `PV`)
     - [App.jsx](file:///D:/ppit-system/client/src/App.jsx) ส่ง `onNavigate={setPage}` ให้ `InventoryPage` หน้า `sale_deliveries` และ `sale_gr`
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.62s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r40\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10308.42ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r40` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:28 เวลาไทย · แก้สีและลิงก์ Workflow Stepper ในหน้าใบสั่งขาย (`20261225-r39`)
- **ปัญหา:** แถบ Workflow Stepper ใน [SaleOrdersPage.jsx](file:///D:/ppit-system/ppit-sale/client/pages/SaleOrdersPage.jsx#L341-L366) ใช้คลาส Tailwind แบบต่อสตริง (`bg-${step.color}-600`) ทำให้สีปุ่ม `ใบสั่งขาย (SO)` ที่ active ไม่ถูกสร้างใน CSS (ตัวหนังสือขาวกลืนพื้นหลัง) และปุ่ม `ใบแจ้งหนี้/วางบิล (IV/BL)` ชี้ไปหน้า `sale_invoices` ซ้ำกับ `TX`
- **การแก้ไข:** เปลี่ยนเป็นคลาส Tailwind แบบ static (`bg-cyan-600 text-white shadow-sm` และสีพาสเทลสำหรับแต่ละขั้นตอน) และปรับลิงก์ `ใบแจ้งหนี้/วางบิล (IV/BL)` ให้ชี้ไปหน้า `sale_iv`
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.42s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r39\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10098.81ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r39` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:24 เวลาไทย · นำเมนู `จัดการแม่แบบเอกสาร (Print Templates)` ที่ไม่ได้ใช้งานออก (`20261225-r38`)
- **ปัญหา:** เมนู `จัดการแม่แบบเอกสาร (Print Templates)` (`sale_settings_templates`) ในแถบเมนูตั้งค่า PPIT Sale ชี้ไปที่ `UsersSettingsPage` พร้อม `defaultSubTab="templates"` ซึ่งไม่มีแท็บนี้อยู่จริง ทำให้เปิดแล้วไม่แสดงเนื้อหาจัดการแม่แบบ (โดยฟังก์ชันจัดการแม่แบบจริงถูกรวมอยู่ใน **ศูนย์เอกสารและรายงาน** แล้ว)
- **การแก้ไข:**
  1. [App.jsx](file:///D:/ppit-system/client/src/App.jsx) — นำ `sale_settings_templates` ออกจาก `PAGE_META`, `PAGE_PERMISSION_MAP`, `getNavGroupForPage`, `saleNavGroups` และบล็อก render หน้า
  2. [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js) — นำ `sale_settings_templates` ออกจาก `ALL_SALE_MENU_IDS` และ `SALE_MENU_CATALOG`
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.48s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r38\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 9913.39ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r38` และรีสตาร์ต `ppit-workspaces ppit-hub`

## 2026-12-25 10:15 เวลาไทย · แก้ปัญหาเลือก `ประเภทบัญชี` แล้วไม่บันทึก (`20261225-r37`)
- **ปัญหา:** ใน `UsersSettingsPage.jsx` เมื่อเลือก `ประเภทบัญชี` แล้วค่าถูกส่งเข้า `updateCompanyBanks` แต่ `parseCompanyBankAccounts` ใน [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js) ไม่ได้เก็บฟิลด์ `account_type` ไว้ตอนแปลงข้อมูล จึงถูกล้างกลับเป็นค่าว่างทันที
- **การแก้ไข:**
  1. [centralData.js](file:///D:/ppit-system/client/src/utils/centralData.js) — เพิ่ม `account_type: String(b?.account_type || '').trim()` ใน `parseCompanyBankAccounts` (ทั้งรายการหลักและ fallback `company_bank_account_type`)
  2. ตรวจพบระหว่าง cutover บน VM `10.188.120.149` ว่า service จริงคือ `ppit-workspaces` และ `ppit-hub` (ไม่ใช่ `ppit-doc.service`)
- **ผลทดสอบจริง:**
  - `npm run build` (`vite build`) ฝั่ง Windows ผ่าน (`4.50s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r37\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10087.97ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r37` และรีสตาร์ต `ppit-workspaces` กับ `ppit-hub`

## 2026-12-25 10:05 เวลาไทย · เพิ่มช่องกรอกประเภทบัญชีในบัญชีธนาคารของบริษัท (`20261225-r36`)
- **ปัญหา:** หน้าตั้งค่า `บัญชีธนาคารของบริษัท` ใน `UsersSettingsPage.jsx` มี 5 ช่อง (ธนาคาร, สาขาธนาคาร, เลขที่บัญชี, ชื่อบัญชี, รหัสพร้อมเพย์) แต่ยังไม่มีช่องเลือก `ประเภทบัญชี` (ออมทรัพย์ / กระแสรายวัน / ฝากประจำ / อื่นๆ)
- **การแก้ไข:**
  1. [UsersSettingsPage.jsx](file:///D:/ppit-system/client/src/pages/UsersSettingsPage.jsx) — เพิ่ม `account_type` ใน `updateCompanyBanks`, ค่าเริ่มต้น `'ออมทรัพย์'` ตอนกด `+ เพิ่มบัญชีธนาคาร`, ปรับกริดเป็น `lg:grid-cols-6` และเพิ่มช่องเลือก `ประเภทบัญชี` (`ออมทรัพย์`, `กระแสรายวัน`, `ฝากประจำ`, `อื่นๆ`)
  2. [SaleDocPrintModal.jsx](file:///D:/ppit-system/ppit-sale/client/components/SaleDocPrintModal.jsx) — แสดง `(${account_type})` ต่อท้ายชื่อธนาคารในส่วนช่องทางชำระเงินของเอกสารขายเมื่อมีการระบุไว้
- **ผลทดสอบจริง:**
  - `npx vite build` ฝั่ง Windows ผ่าน (`4.64s`)
  - อัปโหลด `C:\PPIT-Deploy-20261225-r36\ppit-release.tar.gz` และรัน `node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ `36/36` (`pass 36`, `fail 0`, `duration_ms 10276.52ms`)
- **ขั้นตอนต่อไป:** รันคำสั่ง `sudo` cutover บน VM `10.188.120.149` เพื่อสลับไปใช้รุ่น `20261225-r36`

## 2026-12-25 09:58 เวลาไทย · นำปุ่ม `+ เพิ่มบัญชีธนาคาร` ที่ซ้ำซ้อนออกจากหน้ากระทบยอดธนาคาร (`20261225-r35`)

- **งานที่เสร็จ**:
  - **Single Bank Source ([FinanceAdvancedPage.jsx](../ppit-sale/client/pages/FinanceAdvancedPage.jsx))**: นำปุ่ม `+ เพิ่มบัญชีธนาคาร` และ Modal เพิ่มบัญชีออกจากหน้า `การเงินขั้นสูง: กระทบยอดธนาคาร` เพื่อให้เพิ่ม/แก้ไขบัญชีธนาคารทั้งหมดจาก `ตั้งค่าระบบ → บัญชีธนาคารของบริษัท` เพียงจุดเดียว (Backend ซิงค์เข้า `bank_accounts` ให้อัตโนมัติ)
  - **Build & Test (`20261225-r35`)**: `vite build` (`4.90s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10069.25ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261225-r35`

## 2026-12-25 09:50 เวลาไทย · ตัดส่วน `บัญชีรับเงิน & พร้อมเพย์` ที่ซ้ำซ้อนออก ใช้ `บัญชีธนาคารของบริษัท` เพียงจุดเดียว (`20261225-r34`)

- **งานที่เสร็จ**:
  - **Single Bank Settings Entry ([UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx))**: ตัดกล่อง `บัญชีรับเงิน & พร้อมเพย์ (แสดงบนเอกสารขายและ QR Code)` ที่ซ้ำซ้อนออกจากแท็บ `sale_bank` (เปลี่ยนชื่อแท็บเป็น `เงื่อนไขขาย & เลขรันเอกสาร` / `เงื่อนไขขาย & PPIT Sale` พร้อมปุ่มลัดไปยัง `บัญชีธนาคารของบริษัท` โดยยังคงซิงค์ค่าบัญชีหลักลง `company_bank_*` และ `company_promptpay_id` อัตโนมัติ)
  - **Build & Test (`20261225-r34`)**: `vite build` (`5.14s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10183.82ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261225-r34`

## 2026-12-24 20:18 เวลาไทย · นำปุ่ม `ส่งออก CSV` ออกจากหน้าคู่ค้า & ลูกค้า PPIT Sale (`20261224-r33`)

- **งานที่เสร็จ**:
  - **Hide CSV Export in Sale Partners ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx))**: ซ่อนปุ่ม `ส่งออก CSV` เมื่ออยู่ในโหมด `isSalePartners` (ให้ใช้ `ส่งออก Excel` และ `นำเข้า Excel` แทน)
  - **Build & Test (`20261224-r33`)**: `vite build` (`4.55s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10323.85ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r33`

## 2026-12-24 20:16 เวลาไทย · แก้สคีมา Import/Export `sale_partners` (`credit_days` + `sale_partner_contacts`) (`20261224-r32`)

- **งานที่เสร็จ**:
  - **Schema Alignment ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js))**: ปรับ `GET /api/sale/partners/export` และ `POST /api/sale/partners/import-excel` ให้ใช้คอลัมน์จริงของ `sale_partners` (`credit_days`, `website`, `notes`) และบันทึก/อ่านผู้ติดต่อหลักในตาราง `sale_partner_contacts` แทน (แก้ error `table sale_partners has no column named contact_name`)
  - **Check & Test (`20261224-r32`)**: `node --check`, `vite build` (`2.59s` on VM), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10244.57ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r32`

## 2026-12-24 20:11 เวลาไทย · แก้ `authenticateDownload('report')` ใน Export Excel คู่ค้า, พนักงาน และสาขา/คลัง (`20261224-r31`)

- **งานที่เสร็จ**:
  - **Fix `authenticateDownload` Middleware Factory ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js))**: ปรับ `requireExport` จาก `authenticateDownload` เป็น `authenticateDownload('report')` เพื่อไม่ให้คำขอ Export Excel ค้างที่ `about:blank` / timeout
  - **Check & Test (`20261224-r31`)**: `node --check`, `vite build` (`2.61s` on VM), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10216.13ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r31`

## 2026-12-24 20:04 เวลาไทย · แก้ลำดับ Route `/api/sale/partners/export` ไม่ให้ชน `:id` (`20261224-r30`)

- **งานที่เสร็จ**:
  - **Route Order Fix ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js))**: ย้าย `GET /api/sale/partners/export` และ `POST /api/sale/partners/import-excel` ขึ้นมาก่อน `GET /api/sale/partners/:id` เพื่อไม่ให้ Express จับคำว่า `export` เป็น `:id` แล้วคืน error `ไม่พบข้อมูลคู่ค้า / ลูกค้าในระบบ Sale`
  - **Check & Test (`20261224-r30`)**: `node --check`, `vite build` (`2.7s` on VM), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10135.98ms`) (รวมงาน `r29` ทั้งหมด)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r30`

## 2026-12-24 19:57 เวลาไทย · เพิ่ม Import / Export Excel ครบทั้ง 4 ทะเบียนหลักของ PPIT Sale (`20261224-r29`)

- **งานที่เสร็จ**:
  - **คู่ค้า & ลูกค้า Sale ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx))**: เพิ่ม `GET /api/sale/partners/export` และ `POST /api/sale/partners/import-excel` (Upsert จากรหัสคู่ค้า / เลขผู้เสียภาษี+สาขา / ชื่อ) พร้อมปุ่ม `ส่งออก Excel` และ Modal `นำเข้า Excel` ในหน้าคู่ค้า (โหมด PPIT Sale)
  - **สินค้า บริการ & BOQ ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js))**: เพิ่มคอลัมน์ `รายละเอียดสเปค` ลงใน `GET /api/products/export` และรองรับการนำเข้ากลับใน `POST /api/products/import-excel` (หน้า [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) มีปุ่มนำเข้า/ส่งออกครบแล้ว)
  - **พนักงาน & ลายเซ็นดิจิทัล Sale ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx))**: เพิ่ม `GET /api/sale/employees/export` และ `POST /api/sale/employees/import-excel` (รองรับ Base64 ลายเซ็นและคงลายเซ็นเดิมไว้ถ้าช่องว่าง) พร้อมปุ่ม `ส่งออก Excel` และ Modal `นำเข้า Excel`
  - **สาขา & คลังสินค้า ([branchWarehouseRoutes.js](../ppit-sale/server/routes/branchWarehouseRoutes.js), [BranchWarehousePage.jsx](../ppit-sale/client/pages/BranchWarehousePage.jsx))**: เพิ่ม `GET /api/branches-warehouses/export` และ `POST /api/branches-warehouses/import-excel` (Excel 2 ชีต: `สาขา` และ `คลังสินค้า`) พร้อมปุ่ม `ส่งออก Excel` และ Modal `นำเข้า Excel`
  - **Check, Build & Test (`20261224-r29`)**: `node --check` ทั้ง 3 ไฟล์ route, `vite build` (`4.75s`), `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10233.77ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r29`

## 2026-12-23 14:00 เวลาไทย · Cutover Production สำเร็จ ใช้เวอร์ชัน `20261223-r35`

- **เวอร์ชัน**: `20261223-r35` (build จาก commit ล่าสุด)
- **สถานะ**: Cutover ขึ้น Production สำเร็จแล้ว บน VM `10.188.120.149`
- **บริการ**: Hub และ Workspaces ทั้งหมด active ใช้ r35 แล้ว
- **ตรวจสอบ**: HTTP ภายในและ HTTPS ภายนอก 4 พอร์ตได้ 200, SHA-256 ตรงกัน, current symlink ชี้ไป r35
- **โครงสร้างพื้นที่**: ย้าย uploads ไป `/var/lib/ppit/uploads` ถาวร, ลบ Release เก่าทิ้ง, สร้าง SSL SAN รองรับ `10.188.120.149` และ `183.89.207.216`

### งานที่รวมใน r35:
- **P0-P3 Frontend Tasks**: InventoryPage, SaleDocFormModal, AccountingPrintCenter, SaleOrdersPage, Print Modals
- **Fix Mojibake/Thai Encoding**: แก้ไขข้อความไทยเพี้ยน (Mojibake) และสัญลักษณ์ ฿ ใน InventoryPage.jsx ครบทุกส่วน
- **Menu Restructure**: จัดกลุ่มเมนูใหม่ 10 กลุ่ม (ลบเมนูซ้ำซ้อน, ย้าย DO ไปกลุ่มคลังสินค้า)
- **Terminology Alignment**: ปรับคำศัพท์เอกสาร/ภาษีให้ตรงมาตรฐานกรมสรรพากร/กรมบัญชีกลาง (แยก TX ออกจาก IV, เพิ่มเหตุผล CN/DN ตาม ม.86/9 และ ม.86/10, สมุดรายวัน 5 เล่มเป็น UV/SV)
- **Verification**: `npm run build` (Vite) ผ่าน, ไม่มี mojibake patterns คงเหลือ

## 2026-12-23 10:30 เวลาไทย · ดำเนินงาน P1-P3 Frontend Tasks ต่อจาก Session ใหม่ (`20261223-p1-p3`)

- **งานที่เสร็จ**:
  - **InventoryPage.jsx**: ปรับ `tabLabels` และหัวข้อหน้าจอให้ครบถ้วน: "คลังสินค้า & สต็อก (GR/DO/Stock/Serial)" และแยก Tab `stock`, `receipts (GR)`, `deliveries (DO)`, `issues (ISS)`, `movements`, `serials`
  - **SaleDocFormModal.jsx**: ปรับข้อความ BL dropdown เป็น "ดึงจากใบแจ้งหนี้/ใบกำกับภาษี (IV/TX)" และตรวจสอบ `reason_text` ของ CN/DN ให้ตรงตามมาตรา 86/9 และ 86/10
  - **AccountingPrintCenter.jsx**: เพิ่มปุ่มลิงก์ (FileCog) ไปยัง `PrintTemplatesManager` ภายในหน้าเดียวกัน (ใช้ API เดิม ห้ามแก้ Backend)
  - **SaleOrdersPage.jsx**: เพิ่ม Workflow Stepper แสดงลำดับ `QT → SO → DO → IV/BL → TX → RC` และตรวจสอบ Milestone/Retention tabs
  - **Print Modals**:
    - SaleDocPrintModal.jsx: เพิ่มแสดง "เลขที่ 50 ทวิ" (wht_cert_no) ในหน้าพิมพ์ TX
    - PurchaseGrPrintModal.jsx: เพิ่มแสดง "อ้างอิง PO" และ "อ้างอิง WO" ใน DO print mode + Serial Number ในรายการสินค้า
    - Wht50TawiPrintModal.jsx: ตรวจสอบแบบฟอร์มหนังสือรับรองการหักภาษี ณ ที่จ่าย ให้ตรงตามมาตรฐานกรมสรรพากร (PND3/PND53) - ผ่านแล้ว
- **การตรวจสอบ**:
  - `npm run build` (Vite) - Build ผ่านสมบูรณ์
  - ไฟล์ที่แก้ไข compile ได้ไม่มี error
- **ขั้นตอนต่อไป**: รัน `node tests/run-isolated.js` ยืนยัน Test Suite ผ่าน 36/36

## 2026-12-23 18:12 เวลาไทย · แก้สเปคยาวทับสรุปยอดหน้าสุดท้าย + แบ่งสเปคยาวข้ามหน้า + ลบเส้นขีดกลางตาราง (`20261223-r28`)

- **งานที่เสร็จ**:
  - **Split Long Multiline Specs & Reserve Last-Page Totals ([SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx))**: แตกบรรทัดสเปคที่ยาวหลายสิบบรรทัดข้ามหน้าเป็น `(ต่อ)` อัตโนมัติ และหักพื้นที่กล่อง `bottom-grid` (`ตัวอักษร / เงื่อนไข / ธนาคาร / ตารางยอดรวม`) ออกจากหน้าสุดท้าย (`maxLastMm`) เพื่อไม่ให้สเปคยาวทะลุมาทับสรุปยอดและลายเซ็น
  - **Clean Vertical Table Borders ([SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx), [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx))**: เปลี่ยนเส้นขอบ `tbody td` เป็นเส้นตั้งอย่างเดียว (ลบเส้นขีดแนวนอนคั่นกลางพื้นที่ว่างของตาราง) และหักพื้นที่ `sum-wrap` หน้าสุดท้ายในเอกสารจัดซื้อ/คลังด้วย
  - **Build & Test (`20261223-r28`)**: `vite build` (`4.51s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10246.77ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261223-r28`

## 2026-12-23 18:02 เวลาไทย · เพิ่มปุ่มดึงบิลใบกำกับภาษี (TX) ออกใบลดหนี้/เพิ่มหนี้ โดยค้นหาจากชื่อลูกค้า/หน่วยงาน (`20261223-r27`)

- **งานที่เสร็จ**:
  - **TX Picker for CN/DN ([SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx))**: เพิ่มปุ่ม **`ดึงจากบิล TX (ลดหนี้ / เพิ่มหนี้)`** ในหน้าใบลดหนี้ & ใบเพิ่มหนี้ พร้อม Modal ค้นหาจากชื่อลูกค้า, หน่วยงาน, เลขผู้เสียภาษี หรือเลขที่บิล TX แล้วกด **`ออกใบลดหนี้ (CN)`** หรือ **`ออกใบเพิ่มหนี้ (DN)`** เพื่อดึงข้อมูลบิล TX (ลูกค้า, รายการสินค้า, VAT/WHT, `source_doc_id`) ลงฟอร์มทันที
  - **CN/DN Reference & Reason ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx))**: เชื่อม `source_doc_id` ใน `form`/`payload` และเพิ่มแถบแสดงเลขที่บิลอ้างอิง + เลือกเหตุผลมาตรฐาน / กรอกเหตุผลตาม ม.86/9–86/10 สำหรับ `CN` และ `DN`
  - **Build & Test (`20261223-r27`)**: `vite build` (`4.77s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10121.35ms`) (รวมงาน `r26` ที่แก้ `saleRoutes.js` ด้วย)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261223-r27`

## 2026-12-23 17:51 เวลาไทย · ปลดบล็อกการสร้างใบลดหนี้/เพิ่มหนี้ (`CN/DN`) ที่อ้างอิง `IV/TX` จากหน้าสร้างโดยตรง (`20261223-r26`)

- **งานที่เสร็จ**:
  - **Allow `sourceDocId` for `CN/DN` ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js#L1426-L1432))**: ปรับเงื่อนไข `POST /api/sale/documents` ให้อนุญาต `sourceDocId` สำหรับ `CN` และ `DN` (ตรวจสอบว่าเอกสารอ้างอิงต้องเป็น `IV` หรือ `TX` ที่ไม่ถูกยกเลิก) เพื่อไม่ให้ขึ้นแจ้งเตือน `กรุณาออกเอกสารอ้างอิงผ่านคำสั่งแปลงเอกสาร` เมื่อสร้างจากหน้าฟอร์มโดยตรง
  - **Check & Package (`20261223-r26`)**: `node --check ppit-sale/server/routes/saleRoutes.js`, `vite build` (`2.62s` on VM), `next build` และ `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10229.12ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261223-r26`

## 2026-12-23 08:02 เวลาไทย · ปรับตัวเลือกอ้างอิง CN/DN ให้ซ่อน IV ที่ออก TX แล้วและเรียง TX ขึ้นก่อน (`20261215-r34`)

- **งานที่เสร็จ**:
  - **Smart TX/IV Reference Filter ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx))**: ซ่อน `IV` ที่ออกใบกำกับภาษี (`TX`) แล้ว (`collection_tx_id`, `txSourceIds` หรือสถานะ `ออกใบกำกับภาษีแล้ว`), เรียง `TX` ขึ้นก่อน `IV`, และติดป้าย `[ใบกำกับภาษี]` / `[ใบแจ้งหนี้]` เพื่อกันเลือกผิดในการออก `CN/DN`
- **การตรวจสอบ**:
  - `git diff --check -- ppit-sale/client/components/SaleDocFormModal.jsx` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r34\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r34` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-23 07:56 เวลาไทย · ปรับฟอร์มเอกสารขาย/ซื้อให้ตรงหลักบัญชีไทย และแก้แบ่งหน้าพิมพ์สเปคยาวครบทุกแบบพิมพ์ (`20261215-r33`)

- **งานที่เสร็จ**:
  - **`CN / DN` ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx), [SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx))**: เพิ่มตัวเลือกดึงใบกำกับภาษี/ใบแจ้งหนี้เดิม (`IV/TX`), ช่องเหตุผลมาตรฐานกรมสรรพากร (`reason_text`) พร้อมพิมพ์ลงแบบพิมพ์ A4, ซ่อน BOQ/บาร์โค้ด/ระดับราคาคลัง/ปุ่มคลังสินค้า/เครดิต-ครบกำหนด
  - **`RC` & `IV / TX` ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx))**: จำกัดปุ่ม `โหมด BOQ ต้นทุน/กำไร` และแถบกำไรขั้นต้นเฉพาะ `QT` และ `SO` (ซ่อนใน `IV/TX/RC/CN/DN/BL`) พร้อมซ่อนเครดิต-ครบกำหนด/บาร์โค้ด/ระดับราคาคลังใน `RC`
  - **`EXP_CN` ([PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx))**: เพิ่มตัวเลือกอ้างอิงบิลซื้อเดิม (`EXP/AP`) และช่องเหตุผลการลดหนี้/ส่งคืนสินค้า พร้อมซ่อนบาร์โค้ดและตัวเลือกสร้างสินค้าเข้าคลังอัตโนมัติ
  - **Line-level Print Pagination ([PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx), [DoubleEntryPrintModal.jsx](../ppit-sale/client/components/DoubleEntryPrintModal.jsx))**: เพิ่มการตัดแบ่งบรรทัดรายละเอียด/สเปคยาวข้ามหน้า (`(ต่อจากรายการที่ X)`), กันพื้นที่หน้าสุดท้าย และ `overflow: hidden` ให้แบบพิมพ์ `PR/PO/WO/GR/EXP/ISS/JV` และสมุดรายวัน `JE`
- **การตรวจสอบ**:
  - `git diff --check -- ppit-sale/client/components` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r33\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r33` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-23 07:38 เวลาไทย · ปรับหน้าสร้างใบวางบิล (BL) ให้เป็นมาตรฐานบัญชีไทย เลือกรวมใบแจ้งหนี้/ใบกำกับภาษี (IV/TX) (`20261215-r32`)

- **งานที่เสร็จ**:
  - **Thai-Standard Billing Note UI ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx))**:
    - เมื่อสร้างใบวางบิล (`docType === 'BL'`) ซ่อนปุ่ม `โหมด BOQ ต้นทุน/กำไร`, ช่อง `ยิงบาร์โค้ด`, `ระดับราคาคลัง`, ปุ่ม `คลังสินค้า` และแถบกำไรขั้นต้นทั้งหมด
    - เพิ่มโหมด **`ดึงจากใบแจ้งหนี้ (IV/TX)`** ที่ดึงใบแจ้งหนี้/ใบกำกับภาษีค้างชำระที่ยังไม่วางบิลของลูกค้ารายเดียวกันมาให้ติ๊กเลือก (1 หรือหลายบิลรวมกัน พร้อมเติมข้อมูลลูกค้าอัตโนมัติถ้ายังไม่ได้เลือก และสรุปยอดวางบิลสุทธิอัตโนมัติ)
    - เพิ่มโหมด **`เพิ่มรายการอ้างอิงเอง`** ด้วยตารางแบบใบวางบิล (`เลขที่ใบแจ้งหนี้ / อ้างอิง | รายละเอียดเอกสาร | จำนวน | หน่วย | ยอดวางบิล | รวมเงิน`) สำหรับเอกสารอ้างอิงภายนอกหรือการแก้ไขใบวางบิลเดิม
  - **Backend Consolidate BL Support ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js))**: ขยาย `POST /api/sale/billing-notes/consolidate` ให้รองรับทั้ง `IV` และ `TX` พร้อมรับ `credit_days`, `reference_no`, `terms_text`, `salesperson_id`, `approver_id` จากฟอร์ม
- **การตรวจสอบ**:
  - `node --check ppit-sale/server/routes/saleRoutes.js` และ `git diff --check` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r32\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r32` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-22 22:25 เวลาไทย · แก้ปัญหาสเปคสินค้ายาวล้นตารางทับท้ายใบเสนอราคา/เอกสารขาย (`20261215-r31`)

- **งานที่เสร็จ**:
  - **Line-level Description Splitting ([SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx))**: แก้ลอจิกแบ่งหน้าจากเดิมที่ตัดเฉพาะเมื่อมีมากกว่า 1 รายการ (`curItems.length > 0`) ให้สามารถตัดแบ่งบรรทัดของ `description` ภายในรายการเดียวข้ามหน้าได้ (แสดง `(ต่อจากรายการที่ X)` โดยไม่ซ้ำลำดับ/จำนวน/ราคา) และคำนวณงบความสูงหน้าสุดท้าย (`MAX_LAST_PAGE_MM`) ตามจำนวนบรรทัดจริงของ `terms`, `notes`, `bankHtml`, `qrHtml` และตารางยอดรวม เพื่อไม่ให้ข้อความสเปคทับ `ตัวอักษร`, `เงื่อนไข`, QR PromptPay และลายเซ็น
  - **Overflow & Flex Guard ([SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx))**: เพิ่ม `overflow: hidden` ให้ `.items-wrap` และ `flex-shrink: 0` ให้ `.bottom-grid` / `.sign-grid`
- **การตรวจสอบ**:
  - `git diff --check -- ppit-sale/client/components/SaleDocPrintModal.jsx` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r31\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r31` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-22 22:02 เวลาไทย · แก้ปัญหาตารางและรายการตกขอบล่างด้วย Scroll + Sticky Header ครบทุกหน้า (`20261215-r30`)

- **งานที่เสร็จ**:
  - **Global Table Scroll & Sticky Header** ([index.css](../client/src/index.css)): ปรับ `.table-fit-hd` บนจอ Desktop จาก `overflow-y: hidden` เป็น `overflow-y: auto` พร้อมเพิ่ม `position: sticky; top: 0` ให้หัวตาราง (`thead`) เพื่อไม่ให้รายการหลายบรรทัดถูกตัดตกขอบในทุกหน้า
  - **Journal Row Height** ([AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx)): ปรับ `rowHeight` ในแท็บสมุดรายวัน (`journals`) เป็น `110` (`minRows: 3`, `maxRows: 10`) ให้พอดีกับความสูงจริงของคู่บัญชี
  - **Zero-Clip Lists Across All Pages**: เปลี่ยน `md:overflow-hidden` เป็น `md:overflow-y-auto` ใน [AlertsPage.jsx](../ppit-doc/client/pages/AlertsPage.jsx), [ApprovalsPage.jsx](../ppit-doc/client/pages/ApprovalsPage.jsx), [DashboardPage.jsx](../ppit-doc/client/pages/DashboardPage.jsx), [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx)
- **การตรวจสอบ**:
  - `git diff --check -- client ppit-sale ppit-doc` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r30\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r30` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-22 17:25 เวลาไทย · แก้สเปคสินค้าขึ้นบรรทัดใหม่ในหน้าพิมพ์ (`pre-wrap`) + ปุ่มจัดรูปสเปคที่วางในหน้าสินค้า (`20261222-r25`)

- **งานที่เสร็จ**:
  - **Multiline Spec Printing ([SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx), [PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx))**: เพิ่ม `white-space: pre-wrap;` ให้ `.item-desc` และ `.sub` พร้อมคำนวณจำนวนบรรทัดจริงจาก `\n` ในตัวแบ่งหน้ามิลลิเมตร เพื่อไม่ให้สเปคที่เว้นบรรทัดถูกยุบติดกันเป็นพืด
  - **Format Pasted Spec Button ([ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx))**: เพิ่มปุ่ม **`จัดรูปสเปคที่วาง`** (`handleCleanFormatSpec`) ข้างปุ่ม `AI Gen สเปค` เพื่อแยกบรรทัดตามหัวข้อสเปคฮาร์ดแวร์อัตโนมัติ ตัดข้อมูลขนส่ง/ค่าว่าง (`Package Dimension`, `Gross Weight`, `Volume`, `None`, `N/A`) และจัดเลขข้อ `1. 2. 3.` ทันที
  - **Build & Test (`20261222-r25`)**: `vite build` (`4.31s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9735.21ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r25`

## 2026-12-22 17:15 เวลาไทย · ขยายแนวคิดแบ่งหน้าพิมพ์ A4/A5 ครบหัว-โครงตาราง-ท้ายทุกหน้า ไปยังทุกแบบพิมพ์และรายงาน (`20261222-r24`)

- **งานที่เสร็จ**:
  - **118 แบบพิมพ์บัญชีและภาษี ([AccountingPaper.jsx](../ppit-sale/client/components/AccountingPaper.jsx))**: ปรับ `@page { margin: 9mm 10mm }`, ล็อกความสูงหน้า `.paged` (`274mm` / `190mm`), ห่อตารางด้วย `.tbl-wrap` (`flex: 1`) และแสดง `.sign` (กล่องลายเซ็น 3 ช่อง) พร้อม `footer` (`หน้า X / Y`) ครบทุกหน้า
  - **เอกสารขาย `QT/SO/DO/IV/BL/TX/RC/CN/DN/BOQ` ([SaleDocPrintModal.jsx](../ppit-sale/client/components/SaleDocPrintModal.jsx))**: เพิ่มการแบ่งหน้าตามความสูงมิลลิเมตร โดยทุกหน้ามี `top-band` + ป้าย `หน้า X/Y`, `meta-grid`, `items-wrap` โครงตารางเต็มกรอบ (`มีต่อหน้าถัดไป` ในหน้าก่อนสุดท้าย / `bottom-grid` ยอดรวมในหน้าสุดท้าย) และ `sign-grid` + `footer_note` ทุกหน้า
  - **เอกสารจัดซื้อ/คลัง/การเงิน `PR/PO/WO/GR/DO/ISS/EXP/EXP_CN/PV/PCV/ADV` ([PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx))**: ใช้การแบ่งหน้าตามมิลลิเมตร (`MAX_TBODY_MM`) ให้ครบหัว-โครงตารางเต็มกรอบ-ท้ายทุกหน้าเช่นเดียวกับ JV
  - **สมุดรายวันบัญชีคู่ & รายงาน ERP/ประจำงวด ([DoubleEntryPrintModal.jsx](../ppit-sale/client/components/DoubleEntryPrintModal.jsx), [ErpReportsPage.jsx](../ppit-sale/client/pages/ErpReportsPage.jsx), [PeriodicReportPage.jsx](../ppit-sale/client/pages/PeriodicReportPage.jsx))**: เพิ่มการแบ่งหน้าครบหัว-โครงตาราง-ท้ายในใบสำคัญ JE และปรับ `@page margin: 9mm 10mm`, `thead` repeat, `break-inside: avoid` ในรายงานตารางแนวนอน
  - **Build & Test (`20261222-r24`)**: `vite build` (`5.06s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9809.90ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r24`

## 2026-12-22 17:04 เวลาไทย · ปรับเกณฑ์แบ่งหน้าใบสำคัญ A4 เป็นระดับมิลลิเมตร (`158mm`) ให้หน้าแรกจุรายการเต็มพื้นที่ (`20261222-r23`)

- **งานที่เสร็จ**:
  - **Millimeter-based JV Pagination ([PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx))**: ปรับการแบ่งหน้าใบสำคัญสมุดรายวัน (`JV/PJ/SJ/PV/RV`) จากการนับหน่วยแบบคงที่ (`22` หน่วย) เป็นการคำนวณความสูงจริงระดับมิลลิเมตร (`MAX_TBODY_MM = 158mm`, หักบรรทัดที่อยู่/คำอธิบายหัวบิลที่ห่อบรรทัด) ทำให้หน้าแรกจุรายการได้เต็มพื้นที่ ~16 แถว (2 บรรทัด) หรือ ~25 แถว (1 บรรทัด) ก่อนขึ้นหน้า 2 พร้อมหัว-โครงตาราง-ท้ายครบทุกหน้า
  - **Build & Test (`20261222-r23`)**: `vite build` (`4.54s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9526.42ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r23`

## 2026-12-22 16:58 เวลาไทย · แบ่งหน้าพิมพ์ใบสำคัญ A4 (`JV/PJ/SJ/PV/RV`) ให้ครบหัว-โครงตาราง-ท้ายทุกหน้า (`20261222-r22`)

- **งานที่เสร็จ**:
  - **Multi-page JV Voucher Print ([PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx))**: ปรับพิมพ์ใบสำคัญสมุดรายวันทั้ง 5 เล่มให้แบ่งหน้าอัตโนมัติ (~22 หน่วยบรรทัด/หน้า) โดยทุกหน้าแสดง **หัวเอกสาร + เลขหน้า `หน้า / Page X / Y`**, **โครงตารางเต็มหน้า (`jv-table-wrap` + `tr.filler`)**, แถว `มีต่อหน้าถัดไป` (หน้าแรกๆ) / `รวมทั้งสิ้น/Grand total` (หน้าสุดท้าย), และ **หมายเหตุ + กล่องลายเซ็น 3 ช่อง** พร้อมล็อก `.page-wrap { height: 274mm }` + `@page { margin: 9mm 10mm }` ไม่ให้กล่องลายเซ็นล้นเดี่ยวไปหน้าถัดไป
  - **Build & Test (`20261222-r22`)**: `vite build` (`4.56s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` (หลังเคลียร์พื้นที่ `/` ว่าง `10G`) ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9616.54ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r22`

## 2026-12-22 16:48 เวลาไทย · ยกระดับ UI/UX ทั้งโครงการ: Dark Mode (Print-safe), แก้ตำแหน่งปุ่ม Header และ Workflow Steppers (`20261222-r21`)

- **งานที่เสร็จ**:
  - **Dark Mode (Print-safe) ([index.css](../client/src/index.css), [App.jsx](../client/src/App.jsx))**: เพิ่ม Theme Tokens สำหรับ `.dark` พร้อม `@media print` บังคับพื้นขาวตัวอักษรดำ และเพิ่มปุ่มสลับธีม `Sun/Moon` (เก็บค่า `ppit_theme` ใน `localStorage`) ข้างปุ่มสลับภาษาใน Topbar
  - **Header Alignment Fix ([SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx), [SaleOrdersPage.jsx](../ppit-sale/client/pages/SaleOrdersPage.jsx), [InventoryPage.jsx](../ppit-sale/client/pages/InventoryPage.jsx), [TaxReportsPage.jsx](../ppit-sale/client/pages/TaxReportsPage.jsx))**: ย้ายปุ่ม `<AccountingPrintCenter />` ออกจากหัวข้อหน้าไปอยู่ในแถบ Action ด้านขวาให้เป็นระเบียบตรงกันทุกหน้า
  - **Workflow Steppers ([PurchasePage.jsx](../ppit-sale/client/pages/PurchasePage.jsx), [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx))**: เพิ่มแถบ Workflow Stepper แบบคลิกสลับหน้าได้ทันที (`PR → PO → WO → GR → EXP → PV` สำหรับจัดซื้อ และ `QT → SO → DO → IV → BL → TX → RC` สำหรับเอกสารขาย)
  - **Build & Test (`20261222-r21`)**: `vite build` (`4.91s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9716.55ms`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r21`

## 2026-12-22 16:15 เวลาไทย · จัดเรียงปุ่มกด, กลุ่มตัวกรองวันที่, และ `type="button"` / `cursor-pointer` ในหน้าบัญชีและระบบพิมพ์ (`20261222-r20`)

- **งานที่เสร็จ**:
  - **Toolbar Button Grouping ([AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx))**: จัดกลุ่ม `[ช่วงวันที่] → [พิมพ์รายงานบัญชีและภาษี] → [ลงบัญชีย้อนหลัง] → [ลงรายวันทั่วไป (JV)]` ให้ปุ่มเรียงตามลำดับ Secondary → Primary
  - **Button Accessibility & Alignment ([AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx), [PrintTemplatesManager.jsx](../ppit-sale/client/components/PrintTemplatesManager.jsx))**: เพิ่ม `type="button"`, `cursor-pointer`, `hover` state, `w-full justify-center` สำหรับปุ่มสร้างตัวอย่าง, และ `justify-end` สำหรับแถบปุ่มพิมพ์/ส่งออกด้านล่าง
  - **Build & Test (`20261222-r20`)**: `vite build` (`4.55s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9765`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r20`

## 2026-12-22 16:05 เวลาไทย · ออกแบบ Design System (`MASTER.md`) และยกระดับ UI/UX ศูนย์เอกสาร, แม่แบบ 118 แบบพิมพ์, และ `AccountingPrintCenter` (`20261222-r19`)

- **งานที่เสร็จ**:
  - **Design System ([MASTER.md](../design-system/ppit-system/MASTER.md))**: จัดทำระบบออกแบบกลางของ PPIT System ด้วย `ui-ux-pro-max` + `ppit-ui-design`
  - **ศูนย์เอกสารและรายงาน ([DocumentCenterPage.jsx](../ppit-sale/client/pages/DocumentCenterPage.jsx))**: ยกระดับ UI/UX เป็นการ์ดแยกแถบสี 5 หมวด, Category Pills พร้อมตัวนับ, ค้นหาทันทีพร้อมปุ่มล้าง, Skeleton loading, และป้ายแยก `เอกสารหลัก` / `ภายใน` / จำนวนแม่แบบ
  - **จัดการแม่แบบเอกสาร ([PrintTemplatesManager.jsx](../ppit-sale/client/components/PrintTemplatesManager.jsx))**: เพิ่ม `PaginationBar` (20 รายการ/หน้า), `sticky` thead, ช่องค้นหาและตัวกรองที่อ่านง่าย
  - **หน้าต่างพิมพ์รายงานบัญชี ([AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx))**: แก้ให้ประกอบที่อยู่บริษัทจากฟิลด์ `company_address_*` ด้วย `buildPartnerFullAddress` และปรับหน้าว่าง Preview ให้ชัดเจน
  - **Build & Test (`20261222-r19`)**: `vite build` (`4.77s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9614`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r19`

## 2026-12-22 15:32 เวลาไทย · เปิดใบสำคัญ A4 (5 เล่ม) ทันทีเมื่อกดพิมพ์รายแถว และเลือกเล่ม/สร้างตัวอย่างอัตโนมัติ (`20261222-r18`)

- **งานที่เสร็จ**:
  - **Direct A4 Voucher Print & Auto-Book ([AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx))**: ปรับปุ่มพิมพ์ A4 บนตารางสมุดรายวันให้เปิด `PurchaseGrPrintModal mode="JV"` โดยตรง (ไม่บังคับผู้ใช้ไปเลือกใหม่ใน `PrintDialog`), และปรับปุ่ม `พิมพ์รายงานบัญชีและภาษี` ให้เลือกเล่มตรงตาม `journalTypeFilter` (`JV->GJ`, `PJ->PJ`, `SJ->SJ`, `PV->CPJ`, `RV->CRJ`) อัตโนมัติ
  - **Auto-Preview on `initialItem` ([AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx))**: เมื่อเปิด `AccountingPrintCenter` พร้อม `initialItem` ระบบสร้างตัวอย่างให้อัตโนมัติทันทีที่โหลดแม่แบบเสร็จ
  - **Build & Test (`20261222-r18`)**: `vite build` (`4.84s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9946`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r18`

## 2026-12-22 15:25 เวลาไทย · เพิ่มค้นหาใบสำคัญ, ปุ่มพิมพ์ใบสำคัญ A4 (5 เล่ม), และรหัส `UV/SV` ใน `AccountingPrintCenter` (`20261222-r17`)

- **งานที่เสร็จ**:
  - **Voucher Search & A4 Print ([AccountingPrintCenter.jsx](../ppit-sale/client/components/AccountingPrintCenter.jsx))**: เพิ่มช่องค้นหาใน `รายการอ้างอิง` (ค้นหา `UV2026120029` หรือคำอธิบายได้ทันที), เพิ่มปุ่ม **`พิมพ์ใบสำคัญ A4 (สมุดรายวัน 5 เล่ม)`** เปิด `PurchaseGrPrintModal mode="JV"`, และแสดงรหัส `UV ·` / `SV ·` ในตัวเลือกเอกสาร
  - **Fallback & Labels ([accountingReports.mjs](../ppit-sale/client/utils/accountingReports.mjs), [accountingForms.js](../ppit-sale/server/accountingForms.js))**: ใช้ `l.account_name || l.account_code` ป้องกันชื่อบัญชีว่างและปรับชื่อ `PJ`/`SJ` เป็น `สมุดรายวันซื้อ/ขาย (รายงานสรุป)`
  - **Build & Test (`20261222-r17`)**: `node --check`, `vite build` (`4.47s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9912`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r17`

## 2026-12-22 15:18 เวลาไทย · ลดความซ้ำซ้อนทางเข้าจัดการแม่แบบเอกสารและปรับชื่อแบบพิมพ์ให้ชัดเจน (`20261222-r16`)

- **งานที่เสร็จ**:
  - **Single Entry Point ([UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx))**: นำแท็บ `จัดการแม่แบบเอกสาร` ที่ซ้ำซ้อนออกจากหน้าตั้งค่าระบบ ให้ใช้งานผ่านจุดเดียวใน **ศูนย์เอกสารและรายงาน** (`DocumentCenterPage`)
  - **Form Label Clarity ([operationForms.js](../ppit-sale/server/operationForms.js), [accountingForms.js](../ppit-sale/server/accountingForms.js))**: ปรับชื่อ `RV` เป็น `ใบสำคัญรับเงิน (รายรับอื่นๆ)` และปรับชื่อ `GJ / SJ / PJ / CRJ / CPJ` เป็นรายงานสรุปสมุดรายวัน 5 เล่ม (`JV / SV / UV / RV / PV - รายงานสรุป`) เพื่อไม่ให้สับสนกับการพิมพ์ใบสำคัญรายใบ
  - **Build & Test (`20261222-r16`)**: `node --check`, `vite build` (`4.63s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 9671`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r16`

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

ตรวจ 118 รหัสและจุดพิมพ์แยกใน 17 หน้า ผ่าน tests/run-isolated.js กับ api.test.js และ accountingPrint.test.js 34/34 ทั้งฐานรวมและ --split-workspaces ใช้ Node 24 ชั่วคราวหลังเครื่องขาด bcryptjs ไม่มีการแก้ระบบหรือสลับรุ่น ค้างตรวจ PDF และแบบที่ผู้ใช้สร้างจริง

## 2026-12-22 14:26 เวลาไทย · เปลี่ยนป้ายสมุดรายวันซื้อ/ขายเป็น `UV` และ `SV` (`20261222-r14`)

- **งานที่เสร็จ**:
  - **Journal Book Labels ([AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx))**: เปลี่ยนป้ายปุ่มแยกสมุดรายวันจาก `สมุดรายวันซื้อ (PJ)` เป็น `สมุดรายวันซื้อ (UV)` และ `สมุดรายวันขาย (SJ)` เป็น `สมุดรายวันขาย (SV)`
  - **Build & Test (`20261222-r14`)**: `vite build` (`4.48s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8763`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r14`

## 2026-12-22 14:17 เวลาไทย · แยก Topbar `sale_settings` และตัดการเขียนลง `partners` จาก `ensureProjectForSalesOrder` (`20261222-r13`)

- **งานที่เสร็จ**:
  - **Topbar Settings ([App.jsx](../client/src/App.jsx))**: ปรับ `refreshSettings` ให้ดึงจาก `fetchSaleSettings` (`/api/sale/settings`) เมื่ออยู่ในโหมด `sale` พร้อมรับ event `SALE_SETTINGS`
  - **Project Partner Isolation ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js), [db.js](../server/db.js))**: ปรับ `ensureProjectForSalesOrder` ให้สร้าง/ผูก `sale_partners` (`projects.sale_partner_id`) แทนการสร้างแถวใหม่ใน `partners` ของ `ppit-doc.db` และปรับ `projects.customer_partner_id` เป็น `NULL` ได้ (โดยคง `contracts` sync ไว้ตามชุดทดสอบ #12)
  - **Build & Test (`20261222-r13`)**: `node --check`, `vite build` (`4.84s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8216`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r13`

## 2026-12-22 14:11 เวลาไทย · แก้ไข `Cannot access 'he' before initialization` (TDZ ของ `workspaceMode` ใน `App.jsx`) (`20261222-r12`)

- **งานที่เสร็จ**:
  - **แก้ไข TDZ ([App.jsx](../client/src/App.jsx))**: เปลี่ยนการอ้างอิง `workspaceMode` ใน `useEffect` (`refreshCentralCounts` และ dependency array) มาใช้ `activeWorkspace` ซึ่งประกาศไว้ก่อนหน้า เพื่อแก้ปัญหา `Cannot access 'he' before initialization` หลัง build
  - **Build & Test (`20261222-r12`)**: `vite build` (`4.53s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8164`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r12`

## 2026-12-22 14:08 เวลาไทย · ปรับตัวเลขพนักงานบนเมนูซ้ายและป้ายกำกับหน้าพนักงานในโหมด PPIT Sale (`20261222-r11`)

- **งานที่เสร็จ**:
  - **Sidebar Count ([App.jsx](../client/src/App.jsx))**: ปรับ `refreshCentralCounts` ให้ใช้ `fetchSaleEmployees` เมื่ออยู่ในโหมด `sale` พร้อมฟัง event `SALE_EMPLOYEES` และ `workspaceMode` เพื่อแสดงจำนวนพนักงานจาก `ppit-sale.db` ตรงกับหน้าตาราง
  - **EmployeesPage Sale Mode ([EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx))**: ปรับป้ายกำกับเป็น `ฐานข้อมูลแยกเฉพาะ PPIT Sale (ppit-sale.db)` กับคำอธิบายสำหรับเอกสาร PPIT Sale และแก้ bulk delete ให้เรียก `${apiBase}/${e.id}` + `notifyCentralUpdate(empEvent)`
  - **Build & Test (`20261222-r11`)**: `vite build` (`5.00s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8288`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r11`

## 2026-12-22 13:05 เวลาไทย · รองรับการเลือกนำเข้าหลายสาขาพร้อมกันในหน้าต่างค้นหาสาขา DBD (`20261222-r10`)

- **งานที่เสร็จ**:
  - **Multi-Branch Selection & Import ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx))**: เพิ่มช่อง Checkbox เลือกหลายสาขาพร้อมกัน, ปุ่ม `เลือกทั้งหมดที่แสดง` / `ล้างที่เลือก` และปุ่ม `นำเข้าสาขาที่เลือก (X สาขา)` ในหน้าต่างเลือกสาขาของนิติบุคคล (DBD) พร้อมฟังก์ชัน `importMultipleBranchesForDbdItem` (ยังคงปุ่ม `เลือกสาขานี้` สำหรับการเลือกทีละสาขาไว้ด้วย)
  - **Build & Test (`20261222-r10`)**: `vite build` (`5.29s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8265`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r10`

## 2026-12-22 12:56 เวลาไทย · เพิ่มเพดานการค้นหาเลขผู้เสียภาษี DBD แบบหลายรายการจาก 50 เป็น 300 เลข/ครั้ง (`20261222-r9`)

- **งานที่เสร็จ**:
  - **Bulk DBD Lookup Limit ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx), [salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [index.js](../server/index.js))**: เพิ่มเพดานการค้นหาเลขผู้เสียภาษี 13 หลักแบบหลายรายการพร้อมกันจาก `50` เป็น `300` เลข/ครั้ง ทั้งฝั่ง Frontend และ Backend (รองรับทั้ง PPIT Sale และ PPIT Doc)
  - **Build & Test (`20261222-r9`)**: `node --check`, `vite build` (`4.39s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8135`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r9`

## 2026-12-22 11:57 เวลาไทย · แยก `sale_settings` และ `sale_employees` เข้า `ppit-sale.db` แยกขาดจาก PPIT Doc (`20261222-r8`)

- **งานที่เสร็จ**:
  - **Schema & Routing ([workspaceDatabases.js](../server/workspaceDatabases.js), [db.js](../server/db.js))**: เพิ่มตาราง `sale_settings` และ `sale_employees` ใน `ppit-sale.db` และเพิ่มคอลัมน์ `projects.sale_partner_id`
  - **Sale APIs ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js), [financeAdvancedRoutes.js](../ppit-sale/server/routes/financeAdvancedRoutes.js), [phase5Routes.js](../ppit-sale/server/routes/phase5Routes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js), [adminOpsRoutes.js](../server/routes/adminOpsRoutes.js))**: เพิ่ม `/api/sale/settings` และ `/api/sale/employees` (CRUD), ย้ายการซิงก์บัญชีธนาคารกับ e-Tax XML ไปอ่าน/เขียน `sale_settings`, ย้ายลายเซ็นผู้อนุมัติไปอ่าน `sale_employees`, และอัปเดต `sale_factory_reset` ให้ล้าง `sale_settings` กับ `sale_employees`
  - **Sale Frontend ([centralData.js](../client/src/utils/centralData.js), [App.jsx](../client/src/App.jsx), [EmployeesPage.jsx](../ppit-doc/client/pages/EmployeesPage.jsx), [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx), และทุกหน้าพิมพ์/รับชำระใน `ppit-sale/client/`)**: เปลี่ยนมาใช้ `fetchSaleSettings()` (`/api/sale/settings`) และ `fetchSaleEmployees()` (`/api/sale/employees`) แยกขาดจาก `PPIT Doc`
  - **Build & Test (`20261222-r8`)**: เพิ่ม assertion ใน [api.test.js](../tests/api.test.js), `node --check`, `vite build` (`4.46s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8366`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r8`

## 2026-12-22 11:39 เวลาไทย · แก้ไข `centralEvent is not defined` ใน `PartnersPage.jsx` (`20261222-r7`)

- **งานที่เสร็จ**:
  - **แก้ไข ReferenceError ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx))**: ประกาศ `const centralEvent = isSalePartners ? 'SALE_PARTNERS' : 'PARTNERS';` เพื่อให้การแจ้งอัปเดตข้อมูลกลางหลังบันทึก/ลบ/ซิงก์คู่ค้าทำงานได้ทั้งโหมด `PPIT Doc` และ `PPIT Sale`
  - **Build & Test (`20261222-r7`)**: `vite build` (`4.92s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8243`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r7`

## 2026-12-22 11:36 เวลาไทย · แยกฐานข้อมูลคู่ค้า & ลูกค้า PPIT Sale (`ppit-sale.db`) เป็นแกนหลักอิสระ ห้ามนำเข้าจาก PPIT Doc / PPIT e-GP (`20261222-r6`)

- **งานที่เสร็จ**:
  - **นำปุ่มนำเข้าจาก PPIT Doc ออก ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx))**: ลบปุ่ม `ดึงจาก PPIT Doc` ออกจากหน้าทะเบียนคู่ค้าในโหมด PPIT Sale
  - **ปิด Endpoint `copy-from-doc` ([salePartnerRoutes.js](../ppit-sale/server/routes/salePartnerRoutes.js))**: ปรับ `POST /api/sale/partners/copy-from-doc` ให้ตอบ `403` ห้ามนำเข้าคู่ค้าจาก `PPIT Doc` หรือ `PPIT e-GP` เข้าสู่ `ppit-sale.db`
  - **Sale Form Hydration ([SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx))**: ปรับการโหลดรายละเอียดคู่ค้าบนฟอร์มเอกสารขายให้เรียกเฉพาะ `/api/sale/partners/${form.sale_partner_id}` (ไม่ตกกลับไปเรียก `/api/partners/`)
  - **Build & Test (`20261222-r6`)**: `node --check`, `vite build` (`4.49s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8188`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r6`

## 2026-12-22 11:32 เวลาไทย · ทบทวนระบบคู่ค้า PPIT Sale ทั้งโครงการ: เชื่อม `PartnersPage` โหมด Sale เข้า `ppit-sale.db` + ปุ่มดึงจาก PPIT Doc (`20261222-r5`)

- **งานที่เสร็จ**:
  - **แยกหน้าทะเบียนคู่ค้าในโหมด Sale ([App.jsx](../client/src/App.jsx))**: ส่ง `apiBase={workspaceMode === 'sale' ? '/api/sale/partners' : '/api/partners'}` ให้ `<PartnersPage />` เพื่อให้หน้า `ฐานข้อมูลคู่ค้า & ลูกค้า` ใน PPIT Sale ดึงข้อมูลจาก `ppit-sale.db` (`/api/sale/partners`) ตรงกับฟอร์มเอกสาร `QT / EXP / PO`
  - **ปุ่มนำเข้าคู่ค้า ([PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx))**: เพิ่มปุ่ม **"ดึงจาก PPIT Doc"** (`POST /api/sale/partners/copy-from-doc`) ในแถบเครื่องมือเมื่อเปิดในโหมด PPIT Sale เพื่อให้คัดลอกคู่ค้า/ลูกค้าจาก `ppit-doc.db` เข้า `ppit-sale.db` ได้ทันที
  - **SQL Joins ส่วนที่เหลือ ([productAdvancedRoutes.js](../ppit-sale/server/routes/productAdvancedRoutes.js), [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js))**: ปรับ `product_vendors` และ `payment_vouchers` ให้ `LEFT JOIN sale_partners` (`COALESCE` กับ `partners`) เพื่อไม่ให้รายชื่อผู้ขายในสินค้าและใบสำคัญจ่าย (PV) หาย
  - **Build & Test (`20261222-r5`)**: `node --check`, `vite build` (`4.65s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8053`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r5`

## 2026-12-22 11:20 เวลาไทย · ปิดรายการคู่ค้าขยะ `JV...` จากการนำเข้า FlowAccount และปรับป้ายกำกับฐานข้อมูล Sale (`20261222-r4`)

- **งานที่เสร็จ**:
  - **ล้างรายการขยะอัตโนมัติ ([db.js](../server/db.js))**: เพิ่มการตั้ง `is_active = 0` ให้แถว `sale_partners` ที่มี `name` เป็นเลขที่เอกสาร/ใบสำคัญ (เช่น `JV2026040008`, `JV2026100002-R`) เพื่อไม่ให้มาบังรายชื่อลูกค้า/ผู้ขายจริงใน dropdown (โดยยังรักษา Foreign Key ของเอกสารเดิมไว้)
  - **ป้องกันการนำเข้าซ้ำ ([flowaccountImportRoutes.js](../ppit-sale/server/routes/flowaccountImportRoutes.js))**: ปรับ `parseFlowAccountPdfFilename` และ `analyzeParsedFiles` ไม่ให้นำเลขเอกสาร (`JV/UV/SV/PV/RV/IV/TX/...`) มาสร้างเป็นคู่ค้าใน `sale_partners` อีก
  - **UI & Labels ([PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx), [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx), [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx))**: ขยายจำนวนแสดงผลเริ่มต้นเมื่อยังไม่พิมพ์ค้นหาจาก `30` เป็น `80` รายการ และแก้ป้ายกำกับจาก `ระบบกลาง` เป็น `ฐานข้อมูลคู่ค้า Sale`
  - **Build & Test (`20261222-r4`)**: `node --check`, `vite build` (`4.51s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8119`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r4`

## 2026-12-22 11:10 เวลาไทย · ตรวจสอบและเชื่อมทั้งโครงการ PPIT Sale (Frontend & Backend) เข้า `ppit-sale.db` (`sale_partners`) (`20261222-r3`)

- **งานที่เสร็จ**:
  - **Frontend**:
    - แก้ไข [PartnerPicker.jsx](../client/src/components/PartnerPicker.jsx) (`handlePick`) ให้รองรับรูปแบบ `{ partner, contacts }` ที่ส่งกลับจาก `GET /api/sale/partners/:id` (เดิมอ่านเฉพาะ `res.data`)
    - แก้ไข [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้ดึงข้อมูลร่างคู่ค้าจาก `/api/sale/partners/${form.sale_partner_id}` และส่ง `apiBase="/api/sale/partners"` + `selectedPartnerId={form.sale_partner_id || ''}`
    - แก้ไข [ProductsPage.jsx](../ppit-sale/client/pages/ProductsPage.jsx) เปลี่ยนมาใช้ `fetchSalePartners` จาก `/api/sale/partners` แทน `fetchCentralPartners`
  - **Backend**:
    - แก้ไข SQL Join ใน [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js), [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js), [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) และ [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js) ให้ Join ตาราง `sale_partners` (`sale_partner_id`) ของ `ppit-sale.db` ก่อนและ fallback ไป `partners` (`partner_id`)
  - **Build & Test (`20261222-r3`)**: `node --check`, `vite build` (`5.53s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8143`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r3`

## 2026-12-22 10:55 เวลาไทย · เชื่อม `PartnerPicker` ในฟอร์มจัดซื้อ (`EXP/PO/PR/WO`) และเอกสารขายเข้าฐานข้อมูลคู่ค้า Sale (`ppit-sale.db`) (`20261222-r2`)

- **งานที่เสร็จ**:
  - แก้ไข [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) และ [SaleDocFormModal.jsx](../ppit-sale/client/components/SaleDocFormModal.jsx) ให้ส่ง `apiBase="/api/sale/partners"` และ `selectedPartnerId={form.sale_partner_id || ''}` ไปยัง `PartnerPicker` เพื่อดึงรายชื่อคู่ค้า/ผู้ขาย/ลูกค้าจาก `ppit-sale.db` (`/api/sale/partners`) แทน `ppit-doc.db`
  - `vite build` (`4.57s`), `next build` และรัน `install-release.cjs --test` (`20261222-r2`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8116`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r2`

## 2026-12-22 10:43 เวลาไทย · ปรับเลขคุมสมุดรายวันและแบบพิมพ์ A4 สมุดรายวัน 5 เล่มตามเอกสารนำเข้า (`20261222-r1`)

- **งานที่เสร็จ**:
  - **เลขคุมเอกสาร ([db.js](../server/db.js))**: ปรับ `generateNextJournalNumber` ให้รันเลขแบบเดียวกับเอกสารที่นำเข้า (`JVYYYYMM0001`, `UVYYYYMM0001` สำหรับ `PJ`, `SVYYYYMM0001` สำหรับ `SJ`, `PVYYYYMM0001`, `RVYYYYMM0001`) ต่อเนื่องจากเลขนำเข้าเดิมอัตโนมัติ
  - **ข้อมูลผู้ติดต่อ & อ้างอิง ([accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js))**: ปรับ `GET /api/accounting/journals/:id` ให้ดึง `reference_no`, `contact_name`, `contact_branch`, `contact_tax_id` จากเอกสารต้นทางหรือคู่ค้ามาแสดงในแบบพิมพ์
  - **แบบพิมพ์ A4 สมุดรายวัน 5 เล่ม ([PurchaseGrPrintModal.jsx](../ppit-sale/client/components/PurchaseGrPrintModal.jsx))**: ปรับ layout สำหรับ `mode="JV"` ให้แสดงหัวเอกสารตามสมุดรายวัน 5 เล่ม (`สมุดรายวันทั่วไป / Journal voucher`, `สมุดรายวันซื้อ / Purchase voucher`, `สมุดรายวันขาย / Sales voucher`, `สมุดรายวันจ่าย / Payment voucher`, `สมุดรายวันรับ / Receipt voucher`), ข้อมูลบริษัท + Tax ID, ผู้ติดต่อ, เลขอ้างอิง, ตาราง 4 คอลัมน์เต็มหน้า A4 พร้อมแถว `รวมทั้งสิ้น/Grand total`, ช่อง `หมายเหตุ/Remark`, และกรอบลงนาม 3 ช่อง (`ผู้จัดทำ/Prepared by`, `ผู้สอบทาน/Reviewed by`, `ผู้อนุมัติ/Approved by`)
  - **Build & Test (`20261222-r1`)**: `node --check`, `vite build` (`5.38s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8157`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r1`

## 2026-12-21 17:25 เวลาไทย · ปลดล็อก `LIMIT 200` ใน `/api/accounting/journals` ให้แสดงสมุดรายวันครบทุกรายการ (`20261221-r6`)

- **งานที่เสร็จ**:
  - แก้ไข [accountingRoutes.js](../ppit-sale/server/routes/accountingRoutes.js) (`GET /api/accounting/journals`) นำ `LIMIT 200` แบบตายตัวออก (รองรับ `?limit=` เป็นทางเลือก) เพื่อให้รายการสมุดรายวันทั้ง 5 เล่มแสดงครบทุกรายการไม่ถูกตัดที่ 200 รายการ
  - `node --check`, `vite build`, `next build` และรัน `install-release.cjs --test` (`20261221-r6`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8153`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r6`

## 2026-12-21 17:20 เวลาไทย · แก้ไขเงื่อนไขแสดงปุ่มสมุดรายวัน 5 เล่มเมื่อเปิดผ่านเมนู `defaultTab="journals"` (`20261221-r5`)

- **งานที่เสร็จ**:
  - แก้ไข [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) เพิ่ม `'journals'` ในเงื่อนไขแถบ Toolbar (`!defaultTab || ['journals', 'gl', 'periods', 'statements', 'contract_pnl'].includes(tab)`) เพื่อให้ปุ่มแยกดูสมุดรายวัน 5 เล่ม (`ทุกเล่ม`, `JV`, `PJ`, `SJ`, `PV`, `RV`) แสดงเมื่อเข้าจากเมนู `สมุดรายวัน (JV)` โดยตรง
  - `npm.cmd --prefix client run build` (`4.85s`), `next build` และรัน `install-release.cjs --test` (`20261221-r5`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 7986`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r5`

## 2026-12-21 17:16 เวลาไทย · เพิ่มปุ่มแยกดูสมุดรายวันครบทั้ง 5 เล่มในหน้าบัญชี (`20261221-r4`)

- **งานที่เสร็จ**:
  - แก้ไข [AccountingPage.jsx](../ppit-sale/client/pages/AccountingPage.jsx) เปลี่ยนชื่อแท็บเป็น `สมุดรายวัน (5 เล่ม)` และเพิ่มปุ่มแยกดูครบทั้ง 5 เล่ม (`ทุกเล่ม`, `สมุดรายวันทั่วไป (JV)`, `สมุดรายวันซื้อ (PJ)`, `สมุดรายวันขาย (SJ)`, `สมุดรายวันจ่าย (PV)`, `สมุดรายวันรับ (RV)`) พร้อมแสดงจำนวนรายการของแต่ละเล่ม
  - `npm.cmd --prefix client run build` (`4.65s`), `next build` และรัน `install-release.cjs --test` (`20261221-r4`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8272`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r4`

## 2026-12-21 16:41 เวลาไทย · ปรับช่องโมเดล PPIT Sale AI (แชท / เสียงพูด) เป็น Dropdown (`select`) เลือกจากระบบ (`20261221-r3`)

- **งานที่เสร็จ**:
  - แก้ไข [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx) เปลี่ยนช่อง `PPIT Sale AI (แชท — พิมพ์ถาม-ตอบ)` และ `PPIT Sale AI (เสียงพูด — MSI DGX)` จาก text input เป็น `<select>` dropdown ให้เลือกจากรายการโมเดลในระบบ (`aiCfg.models`) เหมือนหัวข้ออื่น พร้อม fallback ค่าปัจจุบันและ `openthai/openthai2.0-qwen3.8-27b`
  - `npm.cmd --prefix client run build` (`5.04s`), `next build` และรัน `install-release.cjs --test` (`20261221-r3`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 10091`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r3`

## 2026-12-21 15:23 เวลาไทย · แยกโมเดล PPIT Sale AI Assistant ระหว่างโหมดแชทกับโหมดเสียงพูด (`20261221-r2`)

- **งานที่เสร็จ**:
  - **Backend ([aiClient.js](../server/aiClient.js), [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js))**:
    - แยกตั้งค่า `ai_sale_chat_provider` (`global` / `ollama`), `ai_sale_chat_model` (โหมดแชทพิมพ์ถาม-ตอบ) และ `ai_sale_voice_model` (โหมดเสียงพูด ค่าเริ่มต้น `openthai/openthai2.0-qwen3.8-27b` บน MSI DGX)
    - รองรับพารามิเตอร์ `mode: 'chat' | 'voice'` ใน `POST /api/ai/chat` และ `GET /api/ai/status`
  - **Frontend ([UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx), [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx))**:
    - แยกช่องตั้งค่าในหน้า `UsersSettingsPage` เป็น **`PPIT Sale AI (แชท — พิมพ์ถาม-ตอบ)`** และ **`PPIT Sale AI (เสียงพูด — MSI DGX)`**
    - เมื่อพิมพ์แชทส่ง `mode: 'chat'` และเมื่อพูดผ่านไมโครโฟนส่ง `mode: 'voice'` พร้อมอัปเดตชื่อผู้ให้บริการและโมเดลบนหัวหน้าต่างตามจริง
  - **Build & Test (`20261221-r2`)**: `node --check`, `vite build` (`4.46s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8167`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r2`

## 2026-12-21 15:18 เวลาไทย · ตั้งค่า PPIT Sale AI Assistant ใช้ `openthai/openthai2.0-qwen3.8-27b` (MSI DGX) แทน Gemini AI พร้อมโหมดเสียงพูด (`20261221-r1`)

- **งานที่เสร็จ**:
  - **Backend ([aiClient.js](../server/aiClient.js), [scannerAndAiRoutes.js](../server/routes/scannerAndAiRoutes.js))**:
    - เพิ่ม `ai_sale_model` (ค่าเริ่มต้น `openthai/openthai2.0-qwen3.8-27b`) ใน `getAiConfig` / `saveAiConfig`
    - ปรับ `chatAssistantWithAi` และ `GET /api/ai/status?workspace=sale` ให้สำหรับ `PPIT Sale AI Assistant` ใช้ **MSI DGX (Ollama)** กับโมเดล `openthai/openthai2.0-qwen3.8-27b` แทน Gemini AI
  - **Frontend ([UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx), [AiAssistantWidget.jsx](../client/src/components/AiAssistantWidget.jsx))**:
    - เพิ่มช่องตั้งค่า `โมเดล PPIT Sale AI Assistant (เสียงพูด/แชท)` ในหน้าตั้งค่า Local AI
    - เปิดโหมดอ่านออกเสียงอัตโนมัติ (`autoSpeak = true` โดยค่าเริ่มต้น) สำหรับ `PPIT Sale AI Assistant` และส่ง `workspace` ไปยัง `/api/ai/status` เพื่อแสดงชื่อโมเดล `openthai/openthai2.0-qwen3.8-27b`
  - **Build & Test (`20261221-r1`)**: `node --check`, `vite build` (`4.82s`), `next build` และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8362`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r1`

## 2026-12-21 10:40 เวลาไทย · AI OCR สร้างสินค้า/บริการ และชุด BOQ เข้าทะเบียนกลางอัตโนมัติ (`20261217-r15`)

- **งานที่เสร็จ**:
  - **Backend ([purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js))**:
    - `POST /api/purchase/ai-ocr`: จับคู่รายการที่ AI อ่านได้กับ `products` อัตโนมัติ (ตาม SKU/รหัส/ชื่อ) ส่ง `matched_product_id`, `matched_sku`, `matched_item_type`, `is_new_product`
    - `POST /api/purchase/documents`: รองรับ `auto_create_products` (สร้างสินค้า/บริการใหม่ลง `products` อัตโนมัติพร้อมกันซ้ำ และผูก `product_id` กับรายการซื้อ + `receive_stock`) และ `auto_create_boq_bundle` + `boq_bundle_name` (สร้างชุด BOQ `item_type='bundle'` ใน `products` และ `product_bundle_items`)
  - **Frontend ([PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx))**: แสดงป้าย `ผูกคลังกลางแล้ว` / `รายการใหม่`, ตัวเลือก `สินค้า` / `บริการ` และ `เพิ่มเข้าคลัง` รายแถว, ช่องติ๊ก `สร้างรายการใหม่เข้าทะเบียนสินค้า / บริการ (ข้อมูลกลาง) อัตโนมัติเมื่อบันทึก` และ `รวมรายการในบิลเป็น "ชุด BOQ" ใหม่`
  - **Test & Build**: เพิ่ม test ใน [api.test.js](../tests/api.test.js), `node --check`, `vite build`, `next build` และรัน `install-release.cjs --test` (`20261217-r15`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 7971`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r15`
## 2026-12-18 14:21 เวลาไทย · ระยะ 4 จัดซื้อและกระทบธนาคาร

- ผูกบรรทัด PO ก่อนรับสินค้า ตรวจรับสะสม แยกตั้งหนี้ทางตรงจาก GR และปรับยอดตั้งหนี้เมื่อสร้างหรือย้อน EXP ป้องกันจับคู่จำนวนผิด ใช้ RC/PV และรายการย่อยซ้ำ หรือยกเลิกขณะยังจับคู่ ชุดเดิมผ่าน 36/36 และชุดตรวจ 20/20 ในฐานแยก
- ไฟล์หลัก financeAdvancedRoutes.js, inventoryRoutes.js, purchaseTaxRoutes.js, saleRoutes.js, receivables.js, tests/sale-workflow.audit.js ยังไม่เปลี่ยน Production
- ถัดไป รวมเส้นทางคู่ค้าซ้ำและแก้เมนู ตรวจการจ่ายหลายงวดและกรณีภาษีเพิ่มเติม ยังไม่กำหนดกฎใหม่เรื่องจ่ายหลายผู้ขายหรือข้อยกเว้นเลขภาษี

## 2026-12-18 14:17 เวลาไทย · ระยะ 3 ยอดเปิด บัญชี และ FlowAccount

- ยอดเปิดใช้ postJournalEntry และป้องกันยอดซ้ำ จำกัดการยกเลิก GL อัตโนมัติ แยกยอดนำเข้าและรายการ PV ออกจากการลงบัญชีย้อนหลัง ใช้ตัวสร้างรหัสคู่ค้า Sale เดิม คืนชื่อและแสดงสำเนา pre-import ชุดตรวจฐานแยกผ่าน 18/18 รวมการนำเข้า AR ซ้ำ การกู้คืนฐานทดสอบ และเรียก backfill ซ้ำ
- ไฟล์หลัก branchWarehouseRoutes.js, accountingRoutes.js, flowaccountImportRoutes.js, server/backup.js, tests/sale-workflow.audit.js ยังไม่เปลี่ยน Production
- ถัดไป ตรวจ PO/GR/EXP/PV และการจับคู่ธนาคาร ทดสอบ AP และการปิดงวดเพิ่มเติม ยังต้องตรวจเอกสารเก่าที่ไม่มีประวัติการเปลี่ยนแปลงครบ

## 2026-12-18 14:16 เวลาไทย · ระยะ 2 คลังและขายสด

- ใช้ประวัติการเคลื่อนไหวคำนวณส่วนต่างและคืนรายคลัง เชื่อม GR, ISS, DO, TX/RC และ POS ตรวจการส่งเกินและ Serial บันทึกต้นทุนและแยกรับเงินสด ปรับการนำเข้ายอดสินค้า ชุดเดิมผ่าน 36/36 ก่อนปรับการสร้างสินค้าและต้นทุน IV→TX รอบท้าย ชุดตรวจล่าสุดผ่าน 15/17 รวมยกเลิก POS และย้อนเมื่อของไม่พอ
- ไฟล์หลัก stock.js, saleRoutes.js, branchWarehouseRoutes.js, inventoryRoutes.js, productAdvancedRoutes.js, accountingEngine.js, tests/sale-workflow.audit.js ยังไม่เปลี่ยน Production
- ถัดไป แก้ยอดยกมาและ FlowAccount แล้วรันซ้ำ ตรวจสินค้าชุด Serial และหลายคลังเพิ่มเติมก่อนใช้งานจริง หากยอดสินค้าเดิมไม่ตรงยอดรายคลังต้องกระทบยอดก่อน

## 2026-12-18 14:09 เวลาไทย · ป้องกันรับเงินซ้ำและปรับรายงานลูกหนี้

- แก้ยอด IV/TX ร่าง RC งวดงาน BL รวม เงินประกัน และยอดย้อนหลังในเครื่อง ชุดเดิมผ่าน 36/36 ชุดตรวจแยกผ่าน 9/14 รวมรับเงินพร้อมกันและย้อนบางส่วน ยังไม่ผ่าน 5 กรณี
- ไฟล์หลัก receivables.js, saleRoutes.js, accountingRoutes.js, periodicReportRoutes.js, notifier.js และ tests/sale-workflow.audit.js ยังไม่เปลี่ยน Production
- ถัดไป แก้สต๊อก POS ยอดเปิดและนำเข้า ตรวจหลักฐานธนาคาร 4 คู่ก่อนพิจารณาปรับข้อมูลจริง

## 2026-12-18 14:03 เวลาไทย · เริ่มระยะ 0–1

- ตรวจฐาน Sale บน VM แบบอ่านอย่างเดียว พบ IV ค้าง 4 คู่ที่ TX รับครบ ยอดสุทธิตรงกัน มี RC และสมุดรายวันรับเงินครบ ไม่มีรับทั้งสองฝั่ง ไม่พบการจับคู่ธนาคารในระบบ จึงยังยืนยันหลักฐานธนาคารไม่ได้
- ไม่แก้ข้อมูลเดิม เริ่มปรับ saleRoutes.js ให้ช่องทางรับเงินใช้ยอดเดียวกัน และทดสอบด้วย tests/run-isolated.js ในแพ็กเกจชั่วคราว

## 2026-12-18 13:59 เวลาไทย · จัดทำแผนแก้ไข PPIT Sale

- เพิ่ม [แผนแก้ไข](SALE_REMEDIATION_PLAN.md) ระยะ 0–6 แยกการกระทบยอดเดิมจากการแก้โปรแกรม รวมเกณฑ์ตรวจรับ การเปิดใช้ และการย้อนกลับ เชื่อมกับแผนพัฒนาและเอกสารส่งต่องาน
- ตรวจเทียบรายงานที่ `5754ea4` กับ `tests/sale-workflow.audit.js` รอบนี้ปรับเฉพาะเอกสาร ไม่ได้รัน API ซ้ำหรือเปลี่ยน VM ผล 36/36 และ 1/12 ด้านล่างมาจากรอบตรวจเดิม
- งานถัดไปตามขอบเขตที่อนุมัติคือระยะ 0 ตรวจจำนวนคู่ IV/TX ล่าสุดและยืนยันกฎรับเงินก่อนเริ่มแก้

## 2026-12-18 13:53 เวลาไทย · สรุปผลตรวจ PPIT Sale

- [ตารางผลตรวจ](SALE_WORKFLOW_COVERAGE.md) ครอบคลุมเมนูจาก `client/src/App.jsx` 54 รายการและ API 187 เส้นทาง มี 2xx อย่างน้อยครั้งเดียว 175 เส้นทาง ล้มเหลวเมื่อส่งข้อมูลตัวอย่าง 3 และตรวจเฉพาะกรณีปฏิเสธ 9
- เพิ่ม `tests/sale-workflow.audit.js` ใน `3a1be2d` ตรวจไวยากรณ์ผ่าน รันผ่าน `tests/run-isolated.js --split-workspaces` ในสำเนาแพ็กเกจโดยไม่ติดตัวติดตาม ผ่าน 1 และไม่ผ่าน 11 จาก 12 เกณฑ์ที่เลือกมาตรวจปัญหา
- [รายงานและลำดับแก้](SALE_WORKFLOW_AUDIT.md) ให้ตรวจ IV ค้าง 4 คู่ที่ TX ชำระครบก่อนรับเงินเพิ่ม ทดสอบซ้ำหลังแก้กฎที่ได้รับอนุมัติ ยังไม่มีการแก้โค้ดธุรกิจหรือข้อมูลจริง

## 2026-12-18 13:40 เวลาไทย · ตรวจความเชื่อมโยง PPIT Sale

- สำเนาแพ็กเกจชั่วคราวจาก `9db1b19` ผ่าน Vite และ `tests/run-isolated.js --split-workspaces` ชุดเดิม 36/36 ติดตามเฉพาะ method, route, ตำแหน่งโค้ดและสถานะในสำเนา พบการเรียก 110 จาก 187 เส้นทางที่ไม่ซ้ำใน `ppit-sale/server/routes`
- พบ `salePartnerRoutes.js` และ `salePartnersRoutes.js` ลงทะเบียนซ้ำ 8 เส้นทาง
- 13:43 น. ทดสอบเพิ่มด้วย runner เดิมในสำเนาชั่วคราว พบ IV ค้างหลังรับ TX, RC ผิดต้นทาง, สต๊อกไม่ตรง และ Quick POS ตอบ 500 ทั้ง RC/TX ตรวจ VM แบบอ่านอย่างเดียวยืนยันโครงสร้างคอลัมน์ POS ไม่ตรง และพบ IV ค้าง 4 คู่ที่ TX รับครบพร้อมรายการลงบัญชี ยังไม่พบรับทั้งสองฝั่ง ขั้นต่อไปตรวจการยกเลิก เอกสารรวม งานซื้อและรายงาน

## 2026-12-18 13:35 เวลาไทย · ตรวจ VM ผ่าน VPN แบบอ่านอย่างเดียว

- ยืนยันว่า `/opt/ppit/current` และไดเรกทอรีทำงานของ Hub กับ Workspaces ชี้รุ่น `20261215-r29` ทั้งคู่ SHA-256 ของ `server/index.js`, `ppit-sale/server/routes/saleRoutes.js` และ backend lockfile ตรงกับเครื่องพัฒนา ไม่ต้องสลับไปรุ่นเก่าตามบันทึกก่อนหน้า
- Hub, Workspaces และ Nginx active และ enabled ทั้งหมด NRestarts เป็น 0 ดิสก์ใช้ 69% ว่าง 7.1 GiB RAM พร้อมใช้ 6.3 GiB
- ตรวจ SQLite แบบอ่านอย่างเดียวด้วย `PRAGMA quick_check` ผ่านทั้งสามฐานที่ Workspaces เปิดใช้อยู่และสำเนาอัตโนมัติล่าสุดเวลา 01:11 น. ยังไม่ได้ทดสอบกู้คืนสำเนาจริง
- ตรวจเส้นทางที่ `server/index.js` ใช้เปิดไฟล์ พบสัญญา 1 ไฟล์และไฟล์แนบ 3 ไฟล์ไม่มีในรุ่นปัจจุบัน ต้นฉบับเดิมกับสำเนาสำรองมี SHA-256 ตรงกันครบ 4 ไฟล์ ขั้นถัดไปให้เชื่อมพื้นที่ถาวรตาม [คู่มือ](DEPLOYMENT.md) เมื่อได้รับอนุมัติ ไม่มีการเปลี่ยนไฟล์หรือบริการบน VM

## 2026-12-18 13:31 เวลาไทย · ตรวจความพร้อมโดยไม่เปลี่ยน Production

- ตรวจ SHA-256 ของ `20261215-r29` ผ่าน แตกแพ็กเกจแล้วเทียบกับชุดที่สร้างด้วย `scripts/prepare-release.cjs` จาก `5a9039b` พบว่าไฟล์ตรงกัน รวมถึงงาน Sale ที่บันทึกในรุ่นก่อนหน้า
- เครื่องตรวจไม่เชื่อถือใบรับรอง self-signed ทั้งสี่พอร์ต เมื่อข้ามการตรวจใบรับรองเฉพาะการอ่านหน้าสาธารณะ พบ Login 200 และ Sale, Doc, e-GP ส่งต่อ 302 ไป Login กลาง หน้า `/verify` ที่ Hub ตอบ 404 ส่วน Doc ตอบ 200
- ทดสอบสำเนาแพ็กเกจด้วย Node.js 26.4.0 บน Windows ผ่าน `scripts/install-release.cjs --test` ทั้ง Vite, Next.js และชุดทดสอบฐานแยก 36/36 จากนั้นเปิดสี่พอร์ตบน loopback ด้วยฐานชั่วคราวและบัญชีจำลอง รัน `tests/run-isolated.js --local-stack` ผ่าน 6/6 รวมสิทธิ์เฉพาะ Sale
- SHA-256 ของ JavaScript หลักที่เรียกจากสี่พอร์ตและไฟล์ SaleDocumentsPage จากสามพอร์ตงานตรงกับผล build ในเครื่อง ยืนยันได้เฉพาะไฟล์ที่ตรวจ ไม่มีการ deploy หรือทดสอบ API กับฐานจริง
- ตรวจ dependency พบ 5 รายการระดับปานกลางฝั่ง backend และลิงก์แพ็กเกจออกนอกชุดติดตั้ง ดู [ปัญหาค้าง](KNOWN_ISSUES.md) SSH ไป VM หมดเวลา ให้ตรวจรุ่นที่เปิดใช้ สถานะบริการ พื้นที่ดิสก์ และการสำรองข้อมูลก่อนตัดสินใจสลับรุ่น

## 2026-12-18 07:50 เวลาไทย · ยืนยันการนำคอลัมน์ "ชำระ" ที่ซ้ำซ้อนออกจากตารางเอกสารขาย (`20261215-r29`)

- **งานที่เสร็จ**:
  - ตรวจสอบ [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx): คอลัมน์ `ชำระ` ที่ซ้ำซ้อนถูกนำออกเรียบร้อยแล้ว เหลือเพียงคอลัมน์ Checkbox กลางเพียงคอลัมน์เดียว ส่วนปุ่ม `รับชำระเงิน (1 / หลายบิล)` ยังคงใช้งานได้ตามปกติ
- **การตรวจสอบ**:
  - `git diff --check -- ppit-sale/client/pages/SaleDocumentsPage.jsx` ผ่าน
  - สร้างแพ็กเกจ `C:\PPIT-Deploy-20261215-r29\ppit-release.tar.gz`
- **ขั้นตอนต่อไป**: อัปโหลด `20261215-r29` ขึ้น VM เพื่อรัน `install-release.cjs --test` และ cutover

## 2026-12-17 17:10 เวลาไทย · จำกัดบิลในการวางบิลเดียว / วางบิลหลายบิล (BL) ให้อ้างอิงเฉพาะบิล `IV` (`20261217-r14`)

- **งานที่เสร็จ**:
  - แก้ไข [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) (`openConsolidateBlPicker`, `openConsolidateBlFromSelected` และปุ่ม `วางบิลรวม`) ให้ดึงและเลือกได้เฉพาะบิล `IV` (`doc_type=IV`) เท่านั้น (ไม่รวม `TX`)
  - แก้ไข [saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js) (`POST /api/sale/billing-notes/consolidate`) ให้ตรวจสอบและรับเฉพาะเอกสารประเภท `IV` เท่านั้น
  - รัน `node --check`, `npm.cmd --prefix client run build` (`4.54s`), `prepare-release.cjs` (`20261217-r14`), และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8740`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r14`

## 2026-12-17 16:47 เวลาไทย · จำกัดบิลในหน้าต่างรับชำระเงิน (1 / หลายบิล) ให้แสดงเฉพาะบิล `TX` (`20261217-r13`)

- **งานที่เสร็จ**:
  - แก้ไข [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx) (`loadAllUnpaidForStandalone`, `loadCustomerOpenBills`) ให้ดึงและแสดงเฉพาะบิล `TX` (`doc_type=TX`) เท่านั้นทั้งโหมดรับชำระบิลเดียวและหลายบิล (ไม่ปน `IV` / `BL`)
  - แก้ไข [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) ให้ปุ่ม `รับชำระรวม` แสดงและส่งเฉพาะบิล `TX` ที่เลือก (คงปุ่ม `วางบิลรวม` สำหรับ `IV` ไว้ตามเดิม)
  - รัน `npm.cmd --prefix client run build` (`4.48s`), `prepare-release.cjs` (`20261217-r13`), และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8764`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r13`

## 2026-12-17 16:41 เวลาไทย · นำปุ่ม `รับชำระ` รายแถวออกจากคอลัมน์จัดการของตารางเอกสาร (`20261217-r12`)

- **งานที่เสร็จ**:
  - แก้ไข [SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx) นำปุ่ม `รับชำระ` สีเขียวรายแถวออกจากคอลัมน์ `จัดการ` ของตารางเอกสาร (`IV`/`BL`/`TX`) โดยคงปุ่ม `รับชำระ / ออกใบเสร็จ` บนแถว `RC` ฉบับร่าง, ช่องติ๊ก `ชำระ` หลายบิล, และปุ่ม `รับชำระเงิน (1 / หลายบิล)` ในหน้า `ใบเสร็จรับเงิน (RC)` ไว้ครบถ้วน
  - รัน `npm.cmd --prefix client run build` (`5.16s`), `prepare-release.cjs` (`20261217-r12`), และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8599`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r12`

## 2026-12-17 16:20 เวลาไทย · ปรับปุ่ม "ออกต่อ" จาก TX → RC ให้ส่ง Job รอรับชำระโดยยังไม่เปลี่ยนสถานะ TX (`20261217-r11`)

- **งานที่เสร็จ**:
  - **Backend ([saleRoutes.js](../ppit-sale/server/routes/saleRoutes.js))**: ปรับ `POST /api/sale/documents/:id/convert` เมื่อแปลง `TX → RC` ให้สร้างเป็นใบเสร็จรับเงินฉบับร่าง (`status = 'ร่าง'`, `paid_amount = 0`, `balance_due = src.balance_due`) โดยไม่ตัดยอด/เปลี่ยนสถานะ `TX`, ไม่ซิงก์ `paid: true` และไม่ลง GL รับเงินทันที พร้อมป้องกันการส่งซ้ำ (`409`); และรองรับ `draft_receipt_id` ใน `POST /api/sale/documents/:id/payments` และ `POST /api/sale/payments/batch` เพื่ออัปเดตใบเสร็จร่างนั้นเป็น `รับชำระครบแล้ว` เมื่อรับชำระจริง
  - **Frontend ([SaleDocumentsPage.jsx](../ppit-sale/client/pages/SaleDocumentsPage.jsx), [SalePaymentModal.jsx](../ppit-sale/client/components/SalePaymentModal.jsx))**: ปรับข้อความยืนยัน/แจ้งเตือนเมื่อกด **"ออกต่อ → RC"** จากหน้า TX, และเพิ่มปุ่ม **"รับชำระ / ออกใบเสร็จ"** เฉพาะแถว `RC` สถานะ `ร่าง` ที่มี `source_doc_id` เพื่อเปิด `SalePaymentModal` ดำเนินการรับชำระตามกระบวนการหลักเดิมของหน้า RC
  - **Integration Test ([api.test.js](../tests/api.test.js))**: เพิ่มการทดสอบ `TX → RC` (สถานะ TX ยังเป็น `รอรับชำระ`, กันส่งซ้ำ `409`, และปิดยอดด้วย `draft_receipt_id`) และรัน `install-release.cjs --test` (`20261217-r11`) บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8704`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r11`

## 2026-12-17 15:56 เวลาไทย · บังคับกรอกเลขที่ใบกำกับภาษี (ผู้ขาย) `*` ในหน้า EXP/EXP_CN (`20261217-r10`)

- **งานที่เสร็จ**:
  - แก้ไข [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) ให้ช่อง **เลขที่ใบกำกับภาษี (ผู้ขาย)** แสดงเครื่องหมาย `*` สีแดง, ตั้ง `required`, และตรวจสอบ `!form.tax_invoice_no.trim()` ก่อนบันทึก เมื่อเอกสารเป็น `EXP` หรือ `EXP_CN` และ `vat_mode !== 'none'` เพื่อป้องกันการลืมกรอกจนไม่เข้าเงื่อนไขภาษีซื้อ (Input VAT)
  - รัน `npm.cmd --prefix client run build` (`4.63s`), `prepare-release.cjs` (`20261217-r10`), และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8391`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r10`

## 2026-12-17 15:31 เวลาไทย · อัปเกรด PO → GR, GR → EXP และ Local AI (DGX) + EXP OCR (`20261217-r9`)

- **งานที่เสร็จ**:
  - **PO → GR**: กรอง `GET /api/inventory/pending-pos` เฉพาะ PO ที่มียอดค้างรับจริง (`remaining_qty > 0`), อัปเดต `warehouse_stocks.qty_on_hand` แบบ Atomic ใน `POST /api/inventory/receipts` และ `/void` ([inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js)), แก้ไขป้าย `— ผูกสินค้าคลังกลาง —`, เพิ่มตัวเลือก `คลัง` รายแถว, Auto-fill ผู้ขาย/โครงการพร้อม guard, `unit` อ่านอย่างเดียวสำหรับรายการ PO, จำกัดจำนวนรับ `0..remaining_qty`, และตรวจจำนวน Serial Number เมื่อ `track_serial = 1` ([GoodsReceiptModal.jsx](../ppit-sale/client/components/GoodsReceiptModal.jsx))
  - **GR → EXP & ป้องกันตั้งหนี้ซ้ำ**: เพิ่มคอลัมน์ `purchase_documents.source_gr_id`, `gr_variance_reason`, `goods_receipts.project_id`, `warehouse_id`, `billed_amount`, `billing_status`, `goods_receipt_items.warehouse_id` ใน [db.js](../server/db.js); เพิ่ม `GET /api/inventory/pending-grs` และ `billed_amount`/`billing_status` sync ใน [inventoryRoutes.js](../ppit-sale/server/routes/inventoryRoutes.js) และ [purchaseTaxRoutes.js](../ppit-sale/server/routes/purchaseTaxRoutes.js) (รองรับ EXP, EXP_CN, void และแจ้งเตือน `409 duplicateTaxInvoice`); เพิ่มช่องเลือก GR ต้นทาง + เหตุผลส่วนต่าง + ยืนยันเลขใบกำกับภาษีซ้ำใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx) และส่ง `err.duplicateTaxInvoice` ใน [api.js](../client/src/api.js)
  - **Local AI (DGX) & EXP OCR**: เพิ่ม `ai_timeout_sec` (10–300 วินาที, ค่าเริ่มต้น 90 วินาที) ใน [aiClient.js](../server/aiClient.js) และ [UsersSettingsPage.jsx](../client/src/pages/UsersSettingsPage.jsx); เพิ่มการ map `suggested_account_code`, `suggested_wht_rate` และแบนเนอร์ `three_way_warnings` / `aiError` ใน [PurchaseFormModal.jsx](../ppit-sale/client/components/PurchaseFormModal.jsx)
  - รัน `node --check`, `npm.cmd --prefix client run build` (`4.48s`), `prepare-release.cjs` (`20261217-r9`), และรัน `install-release.cjs --test` บน VM `10.188.120.149` ผ่านครบ **`36/36`** (`pass 36, fail 0, duration_ms 8631`)
- **ขั้นตอนต่อไป**: รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r9`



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
