# เริ่มงานรอบถัดไป

## 2026-12-30 18:52 เวลาไทย · Cutover รุ่น 20261230-r102 (แทน r101 — รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r102 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r102/ && sudo ln -sfn /opt/ppit/releases/20261230-r102 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r102" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบ:
   - เปิดสร้างเอกสารฝั่งขายแยกตามเมนู (`QT`, `SO`, `IV`, `BL`, `TX`, `RC`, `CN`, `DN`) ยืนยันว่าป้ายชื่อและฟิลด์ที่ซ่อน/แสดงตรงกับประเภทเอกสาร
   - เปิดสร้างฝั่งจัดซื้อแยกตามเมนู (`PR`, `PO`, `WO`, `EXP`, `EXP_CN`) ยืนยันว่า `PR/PO` ไม่มีปุ่ม AI OCR/ภาษีซื้อ/50 ทวิ/`จ่ายเงินทันที`/`รับสต็อก` และ `WO/EXP_CN` ไม่มี checkbox จ่ายเงินทันที/รับสต็อก
   - ตรวจหัวตาราง `SaleDocumentsPage.jsx`, `PurchasePage.jsx` และป้าย `วันนัดชำระ:` ใน Preview `BL`

## 2026-12-30 18:35 เวลาไทย · Cutover รุ่น 20261230-r101 (แทน r100 — รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r101 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r101/ && sudo ln -sfn /opt/ppit/releases/20261230-r101 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r101" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบ:
   - หน้าสมุดรายวันใน Light Mode กลับเป็นพื้นขาวสว่างตัวหนังสือคมชัด (ไม่โดนสีเทาเข้มจาก Windows Dark Theme)
   - กดปุ่มถังขยะ (`ยกเลิกใบสำคัญ`) ลบ `JV2026120001`–`JV2026120004` ที่สร้างทดสอบไว้ได้ทันที และยืนยันว่า `SV2026120005` กลับมากดปุ่ม `กลับรายการ` ได้ตามปกติ (ส่วนใบที่มีใบกลับรายการ `posted` แล้วจะแสดงป้าย `กลับรายการแล้ว (...)` และซ่อนปุ่มกลับรายการซ้ำ)

## 2026-12-30 18:30 เวลาไทย · Cutover รุ่น 20261230-r100 (แทน r99 — รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r100 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r100/ && sudo ln -sfn /opt/ppit/releases/20261230-r100 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r100" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบแท็บ **สมุดรายวัน** ในหน้าบัญชี:
   - ยอด `Dr`/`Cr` ของแต่ละบรรทัดเรียงตรงคอลัมน์ `เดบิต (Dr)` / `เครดิต (Cr)` และบรรทัด `Cr` เยื้องอ่านง่าย
   - ทดสอบค้นหา, ปุ่ม `ย่อคู่บัญชี / ขยายคู่บัญชี`, ตัวเลือก `รวมยกเลิก`, แถว `รวมทั้งหมด` ด้านล่าง และปุ่ม `ดูรายละเอียด` / `พิมพ์ A4` / `กลับรายการ` / `ยกเลิก`

## 2026-12-30 18:11 เวลาไทย · Cutover รุ่น 20261230-r99 (แทน r98 — รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r99 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r99/ && sudo ln -sfn /opt/ppit/releases/20261230-r99 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r99" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบ:
   - เปิดพอร์ต `3442` / `3444` / `3445` ตอนยังไม่ login → redirect ไป `/login?next=doc|sale|egp` และแสดงป้าย `ไปต่อที่ ...` หลัง login พากลับ workspace นั้น
   - สลับ Light/Dark Mode บนหน้า Login, ตรวจ Caps Lock, ตรวจปุ่ม `ดูเหตุผล` Passkey บน IP และแท็บบัตร NFC / บัตร ปชช. (`x/6` counter, `ตรวจสอบอีกครั้ง`)
   - ตรวจหน้า Portal Hub (`3443`): ป้ายบทบาท และหน้าบังคับเปลี่ยนรหัสผ่าน (`Eye`/`EyeOff`, checklist 4 ข้อ)

## 2026-12-30 17:53 เวลาไทย · Cutover รุ่น 20261230-r98 (แทน r97 — รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r98 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r98/ && sudo ln -sfn /opt/ppit/releases/20261230-r98 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r98" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วเปิดฟอร์มเอกสารขาย (`QT/SO/IV/TX/RC`) กดปุ่ม `คลังสินค้า` หรือพิมพ์ค้นหาสินค้าที่มีสเปกยาว ตรวจว่าเห็นช่องหมวดหมู่ ปุ่ม `ปิด` และราคา `฿` ครบโดยไม่ดันตารางล้นแนวนอน และ hover ที่สเปกเพื่อดูข้อความเต็มได้

## 2026-12-30 17:49 เวลาไทย · Cutover รุ่น 20261230-r97 (แทน r96 — รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r97 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r97/ && sudo ln -sfn /opt/ppit/releases/20261230-r97 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r97" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบความพอดีหน้าจอ Desktop (ไม่มีสไลด์บาร์นอกกรอบสำหรับ 1–3 รายการ) และ scroll ภายในตารางเมื่อมีหลายรายการ ใน Modal ทั้ง 7 ฟอร์ม รวมถึง Dark Mode, มือถือ `< 1024px` และ Unsaved Guard (`Esc`/`Ctrl+S`)

## 2026-12-30 17:40 เวลาไทย · Cutover รุ่น 20261230-r96 (รอผู้ใช้ยืนยันและรันเอง)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r96 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r96/ && sudo ln -sfn /opt/ppit/releases/20261230-r96 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r96" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบ H1 (bulk Void/Delete), H2 (เมนูจัดการไม่โดนทับ), M1 (บันทึกขอบ/ฟอนต์แม่แบบ JV), M2 (แถบสีซ้าย KPI ใน Dark Mode), M3 (Esc ในปฏิทิน/PartnerPicker/ProductPicker และ dirty/Ctrl+S) และ CommandPalette

## 2026-12-30 17:27 เวลาไทย · Cutover รุ่น 20261230-r95
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r95 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r95/ && sudo ln -sfn /opt/ppit/releases/20261230-r95 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r95" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบตารางคลังสินค้าและเอกสารขาย/จัดซื้อ

## 2026-12-30 17:17 เวลาไทย · Cutover รุ่น 20261230-r94 (แทน r93)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r94 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r94/ && sudo ln -sfn /opt/ppit/releases/20261230-r94 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r94" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. รีเฟรชหน้าเว็บ (`Ctrl+Shift+R`) แล้วตรวจสอบหน้าเอกสารขาย/จัดซื้อ

## 2026-12-30 17:13 เวลาไทย · Cutover รุ่น 20261230-r93 (เมื่อได้รับคำยืนยัน)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r93 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r93/ && sudo ln -sfn /opt/ppit/releases/20261230-r93 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r93" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบ `Ctrl+K` Command Palette, Compact Toggle, Sticky Columns, Dark Mode, Live Mini-Preview A4/A5, Unsaved Guard และ ConfirmModal บนหน้าเว็บจริง

## 2026-12-30 14:59 เวลาไทย · ตรวจสอบหน้าเว็บจริงหลัง Cutover รุ่น 20261230-r92
1. รุ่น `20261230-r92` cutover เรียบร้อยแล้ว (`/opt/ppit/current -> /opt/ppit/releases/20261230-r92`, `ppit-workspaces` & `ppit-hub` active)
2. ตรวจสอบหน้า Dashboard, ตารางข้อมูล, Modal และหน้าพิมพ์เอกสารบนเบราว์เซอร์จริง (`https://183.89.207.216:3442/`)

## 2026-12-30 12:53 เวลาไทย · Cutover รุ่น 20261230-r92 (เสร็จแล้ว)
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r92 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r92/ && sudo ln -sfn /opt/ppit/releases/20261230-r92 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r92" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบหน้า Dashboard, ตารางข้อมูล, Modal และปฏิทินบนเบราว์เซอร์จริง

## 2026-12-30 12:49 เวลาไทย · อัปโหลด ทดสอบ และ Cutover รุ่น 20261230-r91
1. เชื่อมต่อ VPN แล้วอัปโหลดแพ็กเกจและรันทดสอบบน VM `10.188.120.149`:
   ```powershell
   scp C:\PPIT-Deploy-20261230-r91\ppit-release.tar.gz siravith@10.188.120.149:~/
   ssh siravith@10.188.120.149 "rm -rf ~/ppit-release-new && mkdir -p ~/ppit-release-new && tar -xzf ~/ppit-release.tar.gz -C ~/ppit-release-new && node ~/ppit-release-new/ppit-release/scripts/install-release.cjs --test"
   ```
2. เมื่อทดสอบผ่าน `36/36` ให้รันคำสั่ง cutover บน VM:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261230-r91 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261230-r91/ && sudo ln -sfn /opt/ppit/releases/20261230-r91 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261230-r91" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```

## 2026-12-29 15:23 เวลาไทย · Cutover รุ่น 20261229-r90
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261229-r90 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261229-r90/ && sudo ln -sfn /opt/ppit/releases/20261229-r90 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261229-r90" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบเปิดหน้า **ศูนย์แม่แบบการพิมพ์** (`PrintTemplatesManager`) เพื่อปรับขอบกระดาษ/ฟอนต์ และทดลองพิมพ์เอกสารจริง

## 2026-12-29 13:18 เวลาไทย · Cutover รุ่น 20261229-r89
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261229-r89 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261229-r89/ && sudo ln -sfn /opt/ppit/releases/20261229-r89 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261229-r89" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบระยะขอบบนในหน้าพิมพ์ร่างสัญญา, เอกสารขาย/ซื้อ/บัญชี และแบบรายงานว่าเว้นลงมาพอดีและส่วนท้ายไม่ตกขอบ

## 2026-12-29 13:12 เวลาไทย · Cutover รุ่น 20261229-r88
1. รันคำสั่ง cutover บน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261229-r88 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261229-r88/ && sudo ln -sfn /opt/ppit/releases/20261229-r88 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261229-r88" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบหน้าพิมพ์ร่างสัญญาที่มีผนวก ค. แบบ `>= 16` งวด (เช่น 24 หรือ 36 งวด) ว่าตารางแสดงผล 2 ฝั่งใน 1 หน้า A4 และแถบ Grand Total ด้านล่างครบถ้วนไม่ล้นขอบ

## 2026-12-29 13:09 เวลาไทย · Cutover รุ่น 20261229-r87
- รุ่น `20261229-r87` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261229-r87 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261229-r87/ && sudo ln -sfn /opt/ppit/releases/20261229-r87 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261229-r87" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-29 12:41 เวลาไทย · Cutover รุ่น 20261229-r86
- รุ่น `20261229-r86` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261229-r86 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261229-r86/ && sudo ln -sfn /opt/ppit/releases/20261229-r86 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261229-r86" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-29 12:34 เวลาไทย · Cutover รุ่น 20261229-r85
- รุ่น `20261229-r85` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261229-r85 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261229-r85/ && sudo ln -sfn /opt/ppit/releases/20261229-r85 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261229-r85" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 15:34 เวลาไทย · Cutover รุ่น 20261228-r84
- รุ่น `20261228-r84` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r84 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r84/ && sudo ln -sfn /opt/ppit/releases/20261228-r84 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r84" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 15:25 เวลาไทย · Cutover รุ่น 20261228-r83
- รุ่น `20261228-r83` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r83 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r83/ && sudo ln -sfn /opt/ppit/releases/20261228-r83 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r83" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 15:11 เวลาไทย · Cutover รุ่น 20261228-r82
- รุ่น `20261228-r82` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r82 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r82/ && sudo ln -sfn /opt/ppit/releases/20261228-r82 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r82" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 14:17 เวลาไทย · Cutover รุ่น 20261228-r81
- รุ่น `20261228-r81` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r81 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r81/ && sudo ln -sfn /opt/ppit/releases/20261228-r81 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r81" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 13:55 เวลาไทย · Cutover รุ่น 20261228-r80
- รุ่น `20261228-r80` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r80 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r80/ && sudo ln -sfn /opt/ppit/releases/20261228-r80 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r80" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 13:49 เวลาไทย · Cutover รุ่น 20261228-r79
- รุ่น `20261228-r79` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r79 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r79/ && sudo ln -sfn /opt/ppit/releases/20261228-r79 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r79" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 13:41 เวลาไทย · Cutover รุ่น 20261228-r78
- รุ่น `20261228-r78` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r78 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r78/ && sudo ln -sfn /opt/ppit/releases/20261228-r78 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r78" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 13:27 เวลาไทย · Cutover รุ่น 20261228-r77
- รุ่น `20261228-r77` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r77 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r77/ && sudo ln -sfn /opt/ppit/releases/20261228-r77 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r77" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 13:23 เวลาไทย · Cutover รุ่น 20261228-r76
- รุ่น `20261228-r76` ผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่า:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r76 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r76/ && sudo ln -sfn /opt/ppit/releases/20261228-r76 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r76" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```

## 2026-12-28 13:18 เวลาไทย · Cutover รุ่น 20261228-r75
- รุ่น `20261228-r75` ถูกแตกไฟล์และผ่าน `install-release.cjs --test` (`36/36`) บน VM `10.188.120.149` แล้ว
- คำสั่ง cutover พร้อมลบรุ่นเก่าเพื่อไม่ให้ disk เต็ม:
  ```bash
  sudo mkdir -p /opt/ppit/releases/20261228-r75 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r75/ && sudo ln -sfn /opt/ppit/releases/20261228-r75 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r75" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
  ```
- หลัง cutover แล้ว ให้ทดสอบพิมพ์ร่างสัญญา (SO) ที่มีหลายข้อ/หลายรายการ เพื่อตรวจดูหัวกระดาษ ท้ายลงนาม เลขหน้า `หน้า X/Y` และข้อความ `..... / ต่อ หน้าที่ ...` บนทุกหน้า

## 2026-12-28 13:15 เวลาไทย · Cutover รุ่น 20261228-r74

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r74 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r74/ && sudo ln -sfn /opt/ppit/releases/20261228-r74 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r74" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบพิมพ์ร่างสัญญา `PPIT-SO-690004` ดูหัวกระดาษบริษัทและช่องลงนามส่วนท้ายหลัง cutover

## 2026-12-28 13:12 เวลาไทย · Cutover รุ่น 20261228-r73

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r73 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r73/ && sudo ln -sfn /opt/ppit/releases/20261228-r73 /opt/ppit/current && sudo find /opt/ppit/releases -mindepth 1 -maxdepth 1 ! -name "20261228-r73" -exec rm -rf {} + && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบพิมพ์ร่างสัญญา `PPIT-SO-690004` ดูหัวกระดาษบริษัทหลัง cutover

## 2026-12-28 13:08 เวลาไทย · Cutover รุ่น 20261228-r72

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r72 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r72/ && sudo ln -sfn /opt/ppit/releases/20261228-r72 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบพิมพ์ร่างสัญญา `PPIT-SO-690004` อีกครั้งหลัง cutover

## 2026-12-28 13:02 เวลาไทย · Cutover รุ่น 20261228-r71

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r71 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r71/ && sudo ln -sfn /opt/ppit/releases/20261228-r71 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบเปิดปุ่ม `ร่างสัญญา` ในหน้า `SO` และสั่งพิมพ์ PDF ตรวจสอบข้อกฎหมายทั้ง 8 ข้อหลัง cutover

## 2026-12-28 12:58 เวลาไทย · Cutover รุ่น 20261228-r70

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r70 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r70/ && sudo ln -sfn /opt/ppit/releases/20261228-r70 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบแปลง `QT → SO` และเปิดปุ่ม `ร่างสัญญา` ในหน้า `SO` หลัง cutover

## 2026-12-28 12:45 เวลาไทย · Cutover รุ่น 20261228-r69

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r69 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r69/ && sudo ln -sfn /opt/ppit/releases/20261228-r69 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบ Modal ตารางงวดชำระ / ออกบิลรายงวดหลัง cutover

## 2026-12-28 12:38 เวลาไทย · Cutover รุ่น 20261228-r68

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r68 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r68/ && sudo ln -sfn /opt/ppit/releases/20261228-r68 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบออกบิลจากงวดชำระ (`BL/IV/TX`) ในใบเสนอราคา/ใบสั่งขายเช่ารายเดือนหลัง cutover

## 2026-12-28 12:25 เวลาไทย · Cutover รุ่น 20261228-r67

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r67 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r67/ && sudo ln -sfn /opt/ppit/releases/20261228-r67 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบแก้ไข/บันทึกใบเสนอราคาเช่า `12,900 ÷ 36` ให้ได้ยอดรวม `12,900.00` เป๊ะหลัง cutover

## 2026-12-28 12:06 เวลาไทย · Cutover รุ่น 20261228-r66

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r66 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r66/ && sudo ln -sfn /opt/ppit/releases/20261228-r66 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบเปิดหน้าสร้าง/แก้ไขใบเสนอราคาเช่าและสั่งพิมพ์เอกสารแนบท้าย 2 ฝั่งหลัง cutover

## 2026-12-28 12:02 เวลาไทย · Cutover รุ่น 20261228-r65

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r65 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r65/ && sudo ln -sfn /opt/ppit/releases/20261228-r65 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบเอกสารแนบท้าย 36 งวด (ฝั่งซ้าย 1–18 และฝั่งขวา 19–36 จบใน 1 แผ่น) หลัง cutover

## 2026-12-28 11:56 เวลาไทย · Cutover รุ่น 20261228-r64

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r64 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r64/ && sudo ln -sfn /opt/ppit/releases/20261228-r64 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบหน้าเอกสารแนบท้าย 36 งวด (ควรแสดง 27 งวดในหน้า 1/2 และ 9 งวดในหน้า 2/2) หลัง cutover

## 2026-12-28 11:50 เวลาไทย · Cutover รุ่น 20261228-r63

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r63 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r63/ && sudo ln -sfn /opt/ppit/releases/20261228-r63 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบสร้างใบเสนอราคาเช่า 12 เดือนด้วยโหมด "กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)" และสั่งพิมพ์ดูเอกสารแนบท้ายหลัง cutover

## 2026-12-28 11:40 เวลาไทย · Cutover รุ่น 20261228-r62

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r62 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r62/ && sudo ln -sfn /opt/ppit/releases/20261228-r62 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบสั่งพิมพ์เอกสารสัญญาเช่า/งวดงาน ดูหน้าเอกสารแนบท้ายตารางงวดชำระหลัง cutover

## 2026-12-28 11:32 เวลาไทย · Cutover รุ่น 20261228-r61

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r61 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r61/ && sudo ln -sfn /opt/ppit/releases/20261228-r61 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบตำแหน่งตราประทับเหนือเส้นเซ็นในหน้าสั่งพิมพ์ `PPIT-QT-690007` หลัง cutover

## 2026-12-28 11:25 เวลาไทย · Cutover รุ่น 20261228-r60

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261228-r60 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261228-r60/ && sudo ln -sfn /opt/ppit/releases/20261228-r60 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบสั่งพิมพ์ `PPIT-QT-690007` ดูจำนวนบรรทัดรายการที่ 3 ในหน้า 1 และบรรทัดหัวบริษัทหลัง cutover

## 2026-12-26 13:24 เวลาไทย · Cutover รุ่น 20261226-r59

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261226-r59 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261226-r59/ && sudo ln -sfn /opt/ppit/releases/20261226-r59 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบสั่งพิมพ์ `PPIT-IV-690003` และ `PPIT-QT-690007` เทียบกับ PDF เดิมหลัง cutover

## 2026-12-26 13:06 เวลาไทย · Cutover รุ่น 20261226-r58

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261226-r58 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261226-r58/ && sudo ln -sfn /opt/ppit/releases/20261226-r58 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบกดบันทึกใบเสนอราคาใหม่พร้อมเลือกพนักงานขาย/ผู้อนุมัติใน PPIT Sale หลัง cutover

## 2026-12-26 13:02 เวลาไทย · Cutover รุ่น 20261226-r57

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261226-r57 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261226-r57/ && sudo ln -sfn /opt/ppit/releases/20261226-r57 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ทดสอบกดบันทึกใบเสนอราคาใหม่พร้อมเลือกพนักงานขาย/ผู้อนุมัติใน PPIT Sale หลัง cutover

## 2026-12-26 12:55 เวลาไทย · Cutover รุ่น 20261226-r56

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261226-r56 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261226-r56/ && sudo ln -sfn /opt/ppit/releases/20261226-r56 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบหน้าต่างแก้ไขข้อมูลพนักงาน (`EmployeesPage`), dropdown `ตำแหน่ง`/`แผนก`, ป๊อปอัป `+ เพิ่ม/ลบ`, และกรอบลายเซ็นหลัง cutover

## 2026-12-26 12:20 เวลาไทย · Cutover รุ่น 20261226-r55

1. ผู้ใช้รันคำสั่งบน VM `10.188.120.149`:
   ```bash
   sudo mkdir -p /opt/ppit/releases/20261226-r55 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261226-r55/ && sudo ln -sfn /opt/ppit/releases/20261226-r55 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub
   ```
2. ตรวจสอบหน้าต่างสร้าง/แก้ไขเอกสาร Sale (`SaleDocFormModal`) บนเบราว์เซอร์หลัง cutover

## 2026-12-25 12:48 เวลาไทย · Cutover รุ่น 20261225-r54
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r54` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r54 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r54/ && sudo ln -sfn /opt/ppit/releases/20261225-r54 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบหน้า **บัญชีแยกประเภท (GL)** ว่าแสดงรายการเต็มพื้นที่ถึงด้านล่างก่อนตัดหน้าถัดไป

## 2026-12-25 12:41 เวลาไทย · Cutover รุ่น 20261225-r53
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r53` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r53 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r53/ && sudo ln -sfn /opt/ppit/releases/20261225-r53 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบเมนูย่อยตอนย่อ Sidebar ด้านซ้ายว่าไม่ถูกหัวตารางทับแล้ว

## 2026-12-25 12:38 เวลาไทย · Cutover รุ่น 20261225-r52
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r52` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r52 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r52/ && sudo ln -sfn /opt/ppit/releases/20261225-r52 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ทดสอบเปิดหน้า **ทะเบียนเช็ค (PDC)**, **ตรวจนับสต็อก**, **รับคืนสินค้า**, **RMA**, **ปิดบัญชีสิ้นปี** และ **ค่าคอมมิชชั่น & Incentive** พร้อม Modal บันทึกรายการ

## 2026-12-25 12:24 เวลาไทย · Cutover รุ่น 20261225-r51
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r51` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r51 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r51/ && sudo ln -sfn /opt/ppit/releases/20261225-r51 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบเมนู **1. ภาพรวม & รายงาน → ค่าคอมมิชชั่น & Incentive** (ตั้งกติกา/เป้า, กดคำนวณ, อนุมัติ และออก PV)

## 2026-12-25 12:15 เวลาไทย · Cutover รุ่น 20261225-r50
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r50` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r50 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r50/ && sudo ln -sfn /opt/ppit/releases/20261225-r50 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบหน้า **ตั้งค่าระบบ PPIT Sale → ข้อมูลบริษัทที่ใช้งานระบบ** ว่าสะอาดตา แยก 3 การ์ดชัดเจน และไม่มีช่องของ PPIT Doc ปนอยู่

## 2026-12-25 11:25 เวลาไทย · Cutover รุ่น 20261225-r49
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r49` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r49 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r49/ && sudo ln -sfn /opt/ppit/releases/20261225-r49 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบหน้า **ผังบัญชี (Chart of Accounts)** ว่าไม่เยื้องทะแยงล้นจอและไม่มีปุ่ม `+ สร้างผังบัญชี` ซ้ำซ้อน พร้อมตรวจสอบ 5 โมดูลใหม่

## 2026-12-25 11:22 เวลาไทย · Cutover รุ่น 20261225-r48
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r48` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r48 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r48/ && sudo ln -sfn /opt/ppit/releases/20261225-r48 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบเมนูใหม่ทั้ง 5 รายการ (`ตรวจนับสต็อก`, `รับคืนสินค้า`, `ทะเบียนเคลม RMA`, `ทะเบียนเช็ค PDC`, `ปิดบัญชีสิ้นปี`) และลำดับหมวดเมนู `1..11`

## 2026-12-25 10:55 เวลาไทย · Cutover รุ่น 20261225-r44
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r44` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r44 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r44/ && sudo ln -sfn /opt/ppit/releases/20261225-r44 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบเมนู Dropdown ปุ่มคำสั่งด้านขวาบนในหน้าต่างๆ (`QT`, `SO`, `IV`, `BL`, `TX`, `RC`, `CN/DN`, `DO`, `PR`, `PO`, `EXP`, `PV`, `Accounting`, `Products`, `Branches`, `Reports`, `Tax`) และตรวจว่า Workflow Stepper ยังแสดงเหมือนเดิม

## 2026-12-25 10:45 เวลาไทย · Cutover รุ่น 20261225-r43
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r43` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r43 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r43/ && sudo ln -sfn /opt/ppit/releases/20261225-r43 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบแถบ Workflow Stepper ใต้หัวข้อหน้าทั้งสายงานขาย (AR) และจัดซื้อ/การเงิน (AP)

## 2026-12-25 10:42 เวลาไทย · Cutover รุ่น 20261225-r42
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r42` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r42 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r42/ && sudo ln -sfn /opt/ppit/releases/20261225-r42 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ทดสอบเปิดปุ่ม Dropdown `ขั้นตอนงานขาย / รับเงิน` และ `ขั้นตอนจัดซื้อ / จ่ายเงิน` และคลิกสลับหน้า

## 2026-12-25 10:38 เวลาไทย · Cutover รุ่น 20261225-r41
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r41` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r41 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r41/ && sudo ln -sfn /opt/ppit/releases/20261225-r41 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบว่าแถบ Workflow Stepper อยู่ใต้หัวข้อหน้าเหมือนกันทุกหน้าทั้งฝั่งขาย (AR) และจัดซื้อ/การเงิน (AP)

## 2026-12-25 10:35 เวลาไทย · Cutover รุ่น 20261225-r40
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r40` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r40 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r40/ && sudo ln -sfn /opt/ppit/releases/20261225-r40 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ทดสอบคลิกสลับหน้าผ่านแถบ Workflow Stepper ทั้งฝั่งขาย (`QT → SO → DO → IV → BL → TX → RC`) และฝั่งจัดซื้อ/การเงิน (`PR → PO → GR → EXP → PV`)

## 2026-12-25 10:28 เวลาไทย · Cutover รุ่น 20261225-r39
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r39` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r39 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r39/ && sudo ln -sfn /opt/ppit/releases/20261225-r39 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบแถบ Workflow Stepper ในหน้า **ใบสั่งขาย (SO)** ว่าปุ่ม `ใบสั่งขาย (SO)` มีสีฟ้าเข้มชัดเจน และปุ่ม `ใบแจ้งหนี้/วางบิล (IV/BL)` กดแล้วพาไปหน้า `sale_iv`

## 2026-12-25 10:24 เวลาไทย · Cutover รุ่น 20261225-r38
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r38` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r38 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r38/ && sudo ln -sfn /opt/ppit/releases/20261225-r38 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ตรวจสอบแถบเมนูหมวด `9. การตั้งค่าระบบ PPIT Sale` ว่าไม่มีเมนู `จัดการแม่แบบเอกสาร (Print Templates)` แล้ว และทดสอบบันทึก `ประเภทบัญชี` ใน **บัญชีธนาคารของบริษัท**

## 2026-12-25 10:15 เวลาไทย · Cutover รุ่น 20261225-r37
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r37` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r37 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r37/ && sudo ln -sfn /opt/ppit/releases/20261225-r37 /opt/ppit/current && sudo systemctl stop ppit-doc && sudo systemctl restart ppit-workspaces ppit-hub`
2. ทดสอบเลือก `ประเภทบัญชี` ในหน้าตั้งค่า **บัญชีธนาคารของบริษัท** แล้วกด **บันทึกการตั้งค่าองค์กร** และรีเฟรชหน้าเพื่อยืนยันว่าค่าบันทึกอยู่ครบ

## 2026-12-25 10:05 เวลาไทย · Cutover รุ่น 20261225-r36
1. รันคำสั่ง cutover บน VM `10.188.120.149` เพื่อเปิดใช้งานรุ่น `20261225-r36` ที่ทดสอบผ่านแล้ว (`36/36`):
   `sudo mkdir -p /opt/ppit/releases/20261225-r36 && sudo cp -a ~/ppit-release-new/ppit-release/* /opt/ppit/releases/20261225-r36/ && sudo ln -sfn /opt/ppit/releases/20261225-r36 /opt/ppit/current && sudo systemctl restart ppit-doc`
2. ตรวจสอบหน้าตั้งค่า **บัญชีธนาคารของบริษัท** ว่ามีช่องเลือก `ประเภทบัญชี` (`ออมทรัพย์`, `กระแสรายวัน`, `ฝากประจำ`, `อื่นๆ`) และแสดงบนแบบพิมพ์เอกสารขายเมื่อเลือกไว้

## 2026-12-25 09:58 เวลาไทย · Cutover รุ่น 20261225-r35

- แพ็กเกจ `20261225-r35` (นำปุ่ม `+ เพิ่มบัญชีธนาคาร` ออกจากหน้ากระทบยอดธนาคาร ให้จัดการที่ `บัญชีธนาคารของบริษัท` เพียงจุดเดียว) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261225-r35` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-25 09:50 เวลาไทย · Cutover รุ่น 20261225-r34

- แพ็กเกจ `20261225-r34` (ตัดส่วน `บัญชีรับเงิน & พร้อมเพย์` ที่ซ้ำซ้อนออก เหลือจัดการที่ `บัญชีธนาคารของบริษัท` เพียงจุดเดียว) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261225-r34` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-24 20:18 เวลาไทย · Cutover รุ่น 20261224-r33

- แพ็กเกจ `20261224-r33` (นำปุ่ม `ส่งออก CSV` ออกจากหน้าคู่ค้า & ลูกค้า PPIT Sale) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r33` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-24 20:16 เวลาไทย · Cutover รุ่น 20261224-r32

- แพ็กเกจ `20261224-r32` (แก้สคีมา Import/Export `sale_partners` ใช้ `credit_days` + `sale_partner_contacts`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r32` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-24 20:11 เวลาไทย · Cutover รุ่น 20261224-r31

- แพ็กเกจ `20261224-r31` (แก้ `authenticateDownload('report')` ใน `salePartnerRoutes.js` และ `branchWarehouseRoutes.js` ให้ Export Excel ไม่ค้าง) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r31` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-24 20:04 เวลาไทย · Cutover รุ่น 20261224-r30

- แพ็กเกจ `20261224-r30` (รวม `r29` + แก้ลำดับ route `/api/sale/partners/export` ขึ้นก่อน `:id`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r30` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-24 19:57 เวลาไทย · Cutover รุ่น 20261224-r29

- แพ็กเกจ `20261224-r29` (เพิ่ม Import / Export Excel ครบทั้ง 4 ทะเบียน: คู่ค้า & ลูกค้า, สินค้า & BOQ, พนักงาน & ลายเซ็นดิจิทัล, และสาขา & คลังสินค้า) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261224-r29` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-23 18:12 เวลาไทย · Cutover รุ่น 20261223-r28

- แพ็กเกจ `20261223-r28` (แบ่งสเปคยาวข้ามหน้าเป็น `(ต่อ)` + สำรองพื้นที่สรุปยอดหน้าสุดท้ายไม่ให้ทับกัน + ลบเส้นขีดกลางตาราง) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261223-r28` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-23 18:02 เวลาไทย · Cutover รุ่น 20261223-r27

- แพ็กเกจ `20261223-r27` (รวม `r26` + ปุ่มดึงบิล TX ออกใบลดหนี้/เพิ่มหนี้ ค้นหาจากชื่อลูกค้า/หน่วยงาน + แถบอ้างอิงและเหตุผลในฟอร์ม CN/DN) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261223-r27` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-23 17:51 เวลาไทย · Cutover รุ่น 20261223-r26

- แพ็กเกจ `20261223-r26` (แก้ `saleRoutes.js` ให้สร้าง `CN/DN` อ้างอิง `IV/TX` จากหน้าสร้างได้) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261223-r26` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 17:25 เวลาไทย · Cutover รุ่น 20261222-r25

- แพ็กเกจ `20261222-r25` (แก้สเปคขึ้นบรรทัดใหม่ `pre-wrap` ในหน้าพิมพ์ขาย/จัดซื้อ + เพิ่มปุ่มจัดรูปสเปคที่วางในหน้าสินค้า) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r25` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 17:15 เวลาไทย · Cutover รุ่น 20261222-r24

- แพ็กเกจ `20261222-r24` (ขยายแนวคิดแบ่งหน้าพิมพ์ A4/A5 ครบหัว-โครงตาราง-ท้ายทุกหน้า ไปยัง 118 แบบพิมพ์บัญชี, เอกสารขาย, เอกสารจัดซื้อ/คลัง, ใบสำคัญ JE และรายงาน ERP/ประจำงวด) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r24` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 17:04 เวลาไทย · Cutover รุ่น 20261222-r23

- แพ็กเกจ `20261222-r23` (ปรับการแบ่งหน้าใบสำคัญสมุดรายวัน 5 เล่มเป็นระดับมิลลิเมตร `158mm` ให้หน้าแรกเต็มพื้นที่มากขึ้น) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r23` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 16:58 เวลาไทย · Cutover รุ่น 20261222-r22

- แพ็กเกจ `20261222-r22` (รวม `r21` + แก้พิมพ์ใบสำคัญสมุดรายวัน 5 เล่มแบบแบ่งหน้า A4 ครบหัว-โครงตาราง-ท้ายทุกหน้า) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r22` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 16:48 เวลาไทย · Cutover รุ่น 20261222-r21

- แพ็กเกจ `20261222-r21` (Dark Mode Print-safe + แก้ตำแหน่งปุ่ม Header `<AccountingPrintCenter />` + Workflow Steppers ในหน้าขายและจัดซื้อ) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r21` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 16:15 เวลาไทย · Cutover รุ่น 20261222-r20

- แพ็กเกจ `20261222-r20` (จัดเรียงปุ่มและกลุ่มตัวกรองวันที่ในหน้าบัญชี + ปรับ `type="button"`/`cursor-pointer`/`justify-end` ในระบบพิมพ์ + รวมงาน `r19`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r20` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 16:05 เวลาไทย · Cutover รุ่น 20261222-r19

- แพ็กเกจ `20261222-r19` (Design System `MASTER.md` + ยกระดับ UI/UX ศูนย์เอกสารและรายงาน, จัดการแม่แบบ 118 แบบพิมพ์, และแก้ `company_address_*` ใน `AccountingPrintCenter`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r19` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 15:32 เวลาไทย · Cutover รุ่น 20261222-r18

- แพ็กเกจ `20261222-r18` (คลิกพิมพ์แถวสมุดรายวันเปิดใบสำคัญ A4 สมุดรายวัน 5 เล่มทันที ไม่ต้องเลือกใหม่ + auto-match เล่มสมุดรายวัน + auto-preview `initialItem`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r18` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 15:25 เวลาไทย · Cutover รุ่น 20261222-r17

- แพ็กเกจ `20261222-r17` (เพิ่มช่องค้นหา `รายการอ้างอิง` ใน `AccountingPrintCenter`, ปุ่มพิมพ์ใบสำคัญ A4 สมุดรายวัน 5 เล่ม, และแสดง `UV ·` / `SV ·`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r17` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 15:18 เวลาไทย · Cutover รุ่น 20261222-r16

- แพ็กเกจจาก `~/ppit-release-new/ppit-release` (ลดความซ้ำซ้อนทางเข้าจัดการแม่แบบเอกสารให้เหลือจุดเดียวในศูนย์เอกสารและรายงาน + ปรับชื่อแบบพิมพ์ `RV` และรายงานสรุป 5 เล่ม) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r16` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 · ระบบพิมพ์ Production ใช้ 20261222-r15 แล้ว

ยืนยัน current และโปรเซสทั้งสองใช้ r15 จาก 7e86bcd แล้ว ห้ามสลับซ้ำหรือเอา r14 ออกเพราะ r15 เชื่อม uploads ไป r14 ตรวจ HTTP ภายในและ HTTPS ภายนอก 4 พอร์ตได้ 200 เมื่อข้ามการตรวจ CA เครื่อง Windows ไม่เชื่อถือ root แต่ลายนิ้วมือใบรับรองตรงกับ VM ทุกพอร์ต ไฟล์ JS หลักและตัวจัดการแม่แบบตรงกับรุ่นใหม่ ยังไม่ทดสอบล็อกอินจริง ควรจัดการใบรับรองและย้าย uploads ไปพื้นที่ถาวรก่อนเก็บกวาดรุ่นเก่า

## 2026-12-22 · ระบบพิมพ์ P6

P1–P6 เสร็จในโค้ด ยังไม่ deploy หรือสลับรุ่น ควรตรวจภาพเอกสารจริงและระยะขอบเครื่องพิมพ์ก่อนใช้งานจริง ห้ามถือว่า r14 รวมการแก้รอบนี้

## 2026-12-22 · ระบบพิมพ์ P5

50 ทวิและฉลากสินทรัพย์มีผังเฉพาะ ต่อ P6 ตรวจการพิมพ์ในเบราว์เซอร์และส่งออก

## 2026-12-22 · ระบบพิมพ์ P4

บาร์โค้ดคงขนาดกระดาษเฉพาะ ต่อ P5–P6 ผังรายงานและทดสอบฐานแยก

## 2026-12-22 · ระบบพิมพ์ P2–P3

ต่อ P4–P6 ตรวจการตั้งค่าหน้าเฉพาะ ผัง และ PDF ยังไม่ขึ้นระบบจริง

## 2026-12-22 · ระบบพิมพ์ P1

รอตรวจ build และผล PDF ต่อ P2–P6 ข้อสังเกตใน SALE_PRINT_AUDIT เป็นสถานะก่อนแก้

## 2026-12-22 · [ตรวจแบบพิมพ์ PPIT Sale](SALE_PRINT_AUDIT.md)

หากทำงานแบบพิมพ์ต่อ ให้เทียบ JV และ 50 ทวิจากรายการเดียวกันในฐานแยก ตรวจสิทธิ์ manage_users และการลบแม่แบบสุดท้าย ยังไม่ได้เปลี่ยนระบบหรือดำเนินการ cutover

## 2026-12-22 14:26 เวลาไทย · Cutover รุ่น 20261222-r14

- แพ็กเกจ `20261222-r14` (เปลี่ยนป้าย `สมุดรายวันซื้อ (PJ)` -> `(UV)` และ `สมุดรายวันขาย (SJ)` -> `(SV)` + รวมงาน `r13`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r14` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 14:17 เวลาไทย · Cutover รุ่น 20261222-r13

- แพ็กเกจ `20261222-r13` (แยก Topbar `sale_settings` ในโหมด Sale และตัดการเขียนลง `partners` จาก `ensureProjectForSalesOrder`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r13` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 14:11 เวลาไทย · Cutover รุ่น 20261222-r12

- แพ็กเกจ `20261222-r12` (แก้ไข TDZ `Cannot access 'he' before initialization` ใน `App.jsx` + รวมงาน `r11`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r12` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 14:08 เวลาไทย · Cutover รุ่น 20261222-r11

- แพ็กเกจ `20261222-r11` (ปรับตัวเลขพนักงานบนเมนูซ้าย, ป้ายกำกับ, และ bulk delete ของหน้าพนักงานในโหมด PPIT Sale ให้ใช้ `ppit-sale.db` 100%) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r11` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 13:05 เวลาไทย · Cutover รุ่น 20261222-r10

- แพ็กเกจ `20261222-r10` (รองรับการเลือกนำเข้าหลายสาขาพร้อมกันในหน้าต่างค้นหาสาขา DBD + รวมเพดานค้นหา 300 เลข/ครั้งจาก `r9`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r10` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 12:56 เวลาไทย · Cutover รุ่น 20261222-r9

- แพ็กเกจ `20261222-r9` (เพิ่มเพดานการค้นหาเลขผู้เสียภาษี DBD แบบหลายรายการจาก 50 เป็น 300 เลข/ครั้ง) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r9` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 11:57 เวลาไทย · Cutover รุ่น 20261222-r8

- แพ็กเกจ `20261222-r8` (แยก `sale_settings` และ `sale_employees` เข้า `ppit-sale.db` + ปรับหน้าตั้งค่า, ทะเบียนพนักงาน, แบบพิมพ์, ธนาคาร, e-Tax และชุดทดสอบ) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r8` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 11:39 เวลาไทย · Cutover รุ่น 20261222-r7

- แพ็กเกจ `20261222-r7` (แก้ไข `centralEvent is not defined` ใน `PartnersPage.jsx` + รวมการแยกฐานข้อมูลคู่ค้า PPIT Sale `20261222-r6`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r7` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 11:36 เวลาไทย · Cutover รุ่น 20261222-r6

- แพ็กเกจ `20261222-r6` (ฐานข้อมูลคู่ค้า & ลูกค้า PPIT Sale แยกอิสระบน `ppit-sale.db` และปิดการนำเข้าจาก PPIT Doc / PPIT e-GP) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r6` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 11:32 เวลาไทย · Cutover รุ่น 20261222-r5

- แพ็กเกจ `20261222-r5` (ทบทวนระบบคู่ค้า PPIT Sale ทั้งโครงการ: `PartnersPage` โหมด Sale ใช้ `/api/sale/partners`, ปุ่ม "ดึงจาก PPIT Doc", และ `sale_partners` joins ใน `product_vendors`/`payment_vouchers`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r5` (หลัง cutover กด `Ctrl+Shift+R`; จากนั้นเข้าเมนู `ฐานข้อมูลคู่ค้า & ลูกค้า` ใน PPIT Sale แล้วกด **"ดึงจาก PPIT Doc"** หากต้องการคัดลอก `GOV-...` จาก PPIT Doc เข้า `ppit-sale.db`)

## 2026-12-22 11:20 เวลาไทย · Cutover รุ่น 20261222-r4

- แพ็กเกจ `20261222-r4` (ปิดรายการคู่ค้าขยะ `JV...` จาก FlowAccount ใน `sale_partners`, ขยาย `PartnerPicker` เป็น 80 รายการ และแก้ป้ายกำกับ `ระบบกลาง` -> `ฐานข้อมูลคู่ค้า Sale`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r4` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 11:10 เวลาไทย · Cutover รุ่น 20261222-r3

- แพ็กเกจ `20261222-r3` (เชื่อม Frontend & Backend ของ PPIT Sale ทั้งโครงการเข้า `ppit-sale.db` (`sale_partners`)) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r3` (หลัง cutover กด `Ctrl+Shift+R`; หากตาราง `sale_partners` ใน `ppit-sale.db` ยังไม่มีข้อมูล สามารถกดปุ่ม **"ดึงจาก PPIT Doc"** ในหน้า `ฐานข้อมูลคู่ค้าและลูกค้า` เพื่อคัดลอกคู่ค้าเข้า `ppit-sale.db` ได้)

## 2026-12-22 10:55 เวลาไทย · Cutover รุ่น 20261222-r2

- แพ็กเกจ `20261222-r2` (เชื่อม `PartnerPicker` ในฟอร์มจัดซื้อ `EXP/PO/PR/WO` และเอกสารขายเข้า `/api/sale/partners` + รวมงาน `20261222-r1`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r2` (หลัง cutover กด `Ctrl+Shift+R`)

## 2026-12-22 10:43 เวลาไทย · Cutover รุ่น 20261222-r1

- แพ็กเกจ `20261222-r1` (เลขคุมสมุดรายวัน `JV/UV/SV/PV/RV + YYYYMM + 0001` และแบบพิมพ์ A4 สมุดรายวัน 5 เล่มตามเอกสารนำเข้า) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261222-r1` (หลัง cutover กด `Ctrl+Shift+R` ก่อนทดสอบพิมพ์ A4)

## 2026-12-21 17:25 เวลาไทย · Cutover รุ่น 20261221-r6

- แพ็กเกจ `20261221-r6` (ปลดล็อก `LIMIT 200` ใน `/api/accounting/journals` ให้แสดงสมุดรายวันครบทุกรายการ + รวมงาน `r1-r5`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r6`

## 2026-12-21 17:20 เวลาไทย · Cutover รุ่น 20261221-r5

- แพ็กเกจ `20261221-r5` (แก้ไขให้ปุ่มแยกดูสมุดรายวัน 5 เล่มแสดงในเมนู `สมุดรายวัน (JV)` โดยตรง + รวมงาน `r1-r4`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r5` (หลัง cutover กด `Ctrl+Shift+R` ที่เบราว์เซอร์เพื่อโหลด JS ใหม่)

## 2026-12-21 17:16 เวลาไทย · Cutover รุ่น 20261221-r4

- แพ็กเกจ `20261221-r4` (ปุ่มแยกดูสมุดรายวันครบทั้ง 5 เล่ม + รวมงาน `r1-r3`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r4`

## 2026-12-21 16:41 เวลาไทย · Cutover รุ่น 20261221-r3

- แพ็กเกจ `20261221-r3` (ปรับช่องเลือกโมเดล PPIT Sale AI แชท/เสียงพูด เป็น Dropdown จากระบบ + รวมงาน `r1-r2`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r3`

## 2026-12-21 15:23 เวลาไทย · Cutover รุ่น 20261221-r2

- แพ็กเกจ `20261221-r2` (แยกโมเดล PPIT Sale AI Assistant ระหว่างโหมดแชทกับโหมดเสียงพูด `openthai/openthai2.0-qwen3.8-27b`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r2`

## 2026-12-21 15:18 เวลาไทย · Cutover รุ่น 20261221-r1

- แพ็กเกจ `20261221-r1` (PPIT Sale AI Assistant ใช้ `openthai/openthai2.0-qwen3.8-27b` แทน Gemini AI พร้อมโหมดเสียงพูด + รวมงานก่อนหน้าทั้งหมด) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261221-r1` (ตรวจสอบบน MSI DGX Ollama ด้วยว่ามีโมเดล `openthai/openthai2.0-qwen3.8-27b` พร้อมใช้งานแล้ว)

## 2026-12-21 10:40 เวลาไทย · Cutover รุ่น 20261217-r15

- แพ็กเกจ `20261217-r15` (AI OCR จับคู่และสร้างทะเบียนสินค้า/บริการ + ชุด BOQ อัตโนมัติ + รวมงาน `r9-r14`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r15`
## 2026-12-18 14:21 · ระยะ 4 จัดซื้อและกระทบธนาคาร

- รวมเส้นทางคู่ค้าซ้ำและแก้เมนู ตรวจการจ่ายหลายงวดและกรณีภาษีเพิ่มเติม ยังไม่กำหนดกฎใหม่เรื่องจ่ายหลายผู้ขายหรือข้อยกเว้นเลขภาษี ดูผลล่าสุดใน [จุดทำงาน](CHECKPOINT.md) บันทึกเก่าด้านล่างเป็นประวัติ

## 2026-12-18 14:17 · ระยะ 3 ยอดเปิด บัญชี และ FlowAccount

- ตรวจ PO/GR/EXP/PV และการจับคู่ธนาคาร ทดสอบ AP และการปิดงวดเพิ่มเติม ยังต้องตรวจเอกสารเก่าที่ไม่มีประวัติการเปลี่ยนแปลงครบ ดูผลล่าสุดใน [จุดทำงาน](CHECKPOINT.md) บันทึกเก่าด้านล่างเป็นประวัติ

## 2026-12-18 14:16 · ระยะ 2 คลังและขายสด

- แก้ยอดยกมาและ FlowAccount แล้วรันซ้ำ ตรวจสินค้าชุด Serial และหลายคลังเพิ่มเติมก่อนใช้งานจริง หากยอดสินค้าเดิมไม่ตรงยอดรายคลังต้องกระทบยอดก่อน ดูผลล่าสุดใน [จุดทำงาน](CHECKPOINT.md) บันทึกเก่าด้านล่างเป็นประวัติ

## 2026-12-18 14:09 · ป้องกันรับเงินซ้ำและปรับรายงานลูกหนี้

- แก้สต๊อก POS ยอดเปิดและนำเข้า ตรวจหลักฐานธนาคาร 4 คู่ก่อนพิจารณาปรับข้อมูลจริง ดูผลล่าสุดใน [จุดทำงาน](CHECKPOINT.md) บันทึกเก่าด้านล่างเป็นประวัติ

## 2026-12-18 · แผนดำเนินการแก้ไข PPIT Sale

- รอบล่าสุดจัดทำ [แผนแก้ไข](SALE_REMEDIATION_PLAN.md) ตามคำขอ ยังไม่ได้เริ่มแก้โค้ดหรือข้อมูลจริง
- เมื่อเริ่มระยะ 0 ให้ตรวจจำนวนคู่ IV/TX ใหม่แบบอ่านอย่างเดียว เทียบ RC รายการรับเงินและ GL แยกกรณีแสดงยอดผิดจากกรณีต้องปรับข้อมูล ห้ามลงรับซ้ำเพื่อปิด IV
- ตรวจรับงานป้องกันรับเงินซ้ำเป็นชุดแรก แล้วติดตามงานส่วนอื่นใน [รายการงาน](TASK_PROGRESS.md)

## 2026-12-18 · ผลตรวจ PPIT Sale

- อ่าน [ผลตรวจ](SALE_WORKFLOW_AUDIT.md) และ [ตารางเมนูและ API](SALE_WORKFLOW_COVERAGE.md) ก่อนเลือกงานแก้ไข ขอบเขตรอบนี้เป็นการตรวจเท่านั้น
- ประเด็นแรกคือ IV ค้าง 4 คู่ที่ TX มีรายการรับครบและลงบัญชีแล้ว ตรวจสอบก่อนติดตามหนี้หรือรับเงินเพิ่ม หลีกเลี่ยงการแก้ยอดเหมารวมโดยไม่มีการกระทบยอดรายคู่
- ตรวจซ้ำด้วย `node tests/run-isolated.js --split-workspaces tests/sale-workflow.audit.js` ในสำเนาแพ็กเกจที่รวมชุดตรวจใหม่ ชุดนี้แยกจากชุดติดตั้งปกติ

## 2026-12-18 · ตรวจไฟล์สัญญาก่อนสลับระบบครั้งถัดไป

- ยืนยันผ่าน VPN แล้วว่าระบบใช้ `20261215-r29` ทั้ง Hub และ Workspaces บันทึกการสลับรุ่นเก่าด้านล่างเป็นประวัติ ผล build, ทดสอบฐานแยก 36/36 และ SSO 6/6 มาจากเครื่องทดสอบ
- งานเร่งด่วนเมื่อได้รับอนุมัติคือเชื่อม `backend/uploads` และ `backend/สัญญาจริง` เข้าพื้นที่ถาวรตาม [คู่มือ](DEPLOYMENT.md) ตรวจไฟล์ใหม่ก่อนเปลี่ยนพาธ ต้นฉบับเดิมกับสำเนาสำรองตรงกันครบสี่ไฟล์ ณ เวลาตรวจ
- ตรวจความเชื่อถือใบรับรอง เส้นทาง `/verify` ของ Hub และ [ปัญหาค้าง](KNOWN_ISSUES.md) การเข้าสู่ระบบจริงตามสิทธิ์ยังรอยืนยัน

## 2026-12-17 17:10 เวลาไทย · Cutover รุ่น 20261217-r14

- แพ็กเกจ `20261217-r14` (จำกัดการวางบิลเดียว/หลายบิลให้อ้างอิงเฉพาะ `IV` + รวมงาน `r9-r13`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r14`

## 2026-12-17 16:47 เวลาไทย · Cutover รุ่น 20261217-r13

- แพ็กเกจ `20261217-r13` (จำกัดบิลในหน้ารับชำระเงินให้อ้างอิงเฉพาะ `TX` + รวมงาน `r9-r12`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r13`

## 2026-12-17 16:41 เวลาไทย · Cutover รุ่น 20261217-r12

- แพ็กเกจ `20261217-r12` (นำปุ่ม `รับชำระ` รายแถวออกจากคอลัมน์จัดการ + รวมงาน `r9-r11`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r12`

## 2026-12-17 16:20 เวลาไทย · Cutover รุ่น 20261217-r11

- แพ็กเกจ `20261217-r11` (ปรับปุ่ม `ออกต่อ` จาก TX → RC ให้ส่ง Job รอรับชำระโดยคงสถานะ TX เดิม + รวมงาน `r9-r10`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r11`

## 2026-12-17 15:56 เวลาไทย · Cutover รุ่น 20261217-r10

- แพ็กเกจ `20261217-r10` (บังคับกรอก `เลขที่ใบกำกับภาษี (ผู้ขาย) *` ในหน้า EXP/EXP_CN + รวมงาน `r9`) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r10`

## 2026-12-17 15:31 เวลาไทย · Cutover รุ่น 20261217-r9

- แพ็กเกจ `20261217-r9` (อัปเกรด PO → GR, GR → EXP + ป้องกันตั้งหนี้/ใบกำกับภาษีซ้ำ, และตั้งค่า Timeout Local AI (DGX) + EXP OCR warnings/errors) ผ่าน `install-release.cjs --test` บน VM `10.188.120.149` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r9`

## 2026-12-17 15:06 เวลาไทย · Cutover รุ่น 20261217-r8

- แพ็กเกจ `20261217-r8` (คืนค่า `taxBatch*` + `branchPicker` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) + รวมงานแยก `ppit-sale.db` + ภาษีขาย/ซื้อ + `r25-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r8`

## 2026-12-17 15:01 เวลาไทย · Cutover รุ่น 20261217-r6

- แพ็กเกจ `20261217-r6` (แก้ `isSaleScope is not defined` ใน [PartnersPage.jsx](../ppit-doc/client/pages/PartnersPage.jsx) + รวมงานแยก `ppit-sale.db` + ภาษีขาย/ซื้อ + `r25-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r6`

## 2026-12-17 14:58 เวลาไทย · Cutover รุ่น 20261217-r5

- แพ็กเกจ `20261217-r5` (แก้ `fetchSalePartners is not defined` ใน [App.jsx](../client/src/App.jsx) + รวมงานแยก `ppit-sale.db` + ภาษีขาย/ซื้อ + `r25-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r5`

## 2026-12-17 14:55 เวลาไทย · Cutover รุ่น 20261217-r4

- แพ็กเกจ `20261217-r4` (แก้ `sale_partner_aliases` + รวมงานแยก `ppit-sale.db` + ภาษีขาย/ซื้อ + `r25-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r4`

## 2026-12-17 14:32 เวลาไทย · Cutover รุ่น 20261217-r3

- แพ็กเกจ `20261217-r3` (แยก `sale_partners` ลง `ppit-sale.db` + รวมภาษีขาย `r1` + ภาษีซื้อ `r2` + งาน `r25-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r3`

## 2026-12-17 14:23 เวลาไทย · Cutover รุ่น 20261217-r2

- แพ็กเกจ `20261217-r2` (รวมปรับภาษีขาย `r1` + ปรับภาษีซื้อต้องมี `tax_invoice_no` `r2` + งาน `r25-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r2`

## 2026-12-17 14:12 เวลาไทย · Cutover รุ่น 20261217-r1

- แพ็กเกจ `20261217-r1` (ปรับภาษีขาย ภ.พ.30 และ GL ตามแนวทางที่ 1 + รวมงาน `r25-r31`) อัปโหลดขึ้น VM และผ่าน `install-release.cjs --test` ครบ **`36/36`** แล้ว
- รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261217-r1` จากนั้นรีเฟรชหน้า `ภาษีไทย (ภ.พ.30)` เพื่อตรวจยืนยันว่า `IV` ไม่ถูกนับรวมในรายงานภาษีขายแล้ว (เหลือเฉพาะ `TX`)

## 2026-12-16 19:38 เวลาไทย · Cutover รุ่น 20261216-r31

- แพ็กเกจ `20261216-r31` (รวมงาน UI/UX `r25`, Telegram Approval `r26`, ล้างข้อมูล Sale ครบ 8 หมวด + ปุ่ม `Factory Reset (ล้างทุกอย่างของ PPIT Sale)` `r27-r31`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r31`

## 2026-12-16 19:34 เวลาไทย · Cutover รุ่น 20261216-r30

- แพ็กเกจ `20261216-r30` (รวมงาน UI/UX `r25`, Telegram Approval `r26`, ล้างข้อมูล Sale ครบ 8 หัวข้อ + ยืนยัน 2 ชั้นเฉพาะ PPIT Sale `r27-r30`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r30`

## 2026-12-16 19:31 เวลาไทย · Cutover รุ่น 20261216-r29

- แพ็กเกจ `20261216-r29` (รวมงาน UI/UX `r25`, Telegram Approval `r26`, ล้างข้อมูล Sale ครบ 8 หัวข้อ `r27-r28`, และ Factory Reset 2 ชั้น `r29`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r29`

## 2026-12-16 19:26 เวลาไทย · Cutover รุ่น 20261216-r28

- แพ็กเกจ `20261216-r28` (รวมงาน UI/UX `r25`, Telegram Approval `r26`, และล้างข้อมูล PPIT Sale ครบ 8 หัวข้อ `r27-r28`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r28`

## 2026-12-16 19:24 เวลาไทย · Cutover รุ่น 20261216-r27

- แพ็กเกจ `20261216-r27` (รวมงาน UI/UX `r25`, Telegram Approval `r26`, และล้างข้อมูล PPIT Sale ครบทุกหัวข้อ `r27`) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r27`

## 2026-12-16 19:16 เวลาไทย · Cutover รุ่น 20261216-r26 และทดสอบอนุมัติผ่าน Telegram

- แพ็กเกจ `20261216-r26` (รวมงาน UI/UX `r25` + ระบบแจ้งเตือนและอนุมัติผ่าน Telegram) ผ่าน `install-release.cjs --test` บน VM ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r26` จากนั้นลองกดส่งขออนุมัติ (หนังสือส่งออก / QT / PR / PO / WO) เพื่อทดสอบรับแจ้งเตือนและกดปุ่ม `✅ อนุมัติ` / `❌ ส่งกลับแก้ไข` หรือพิมพ์ `/pending` ใน Telegram

## 2026-12-16 19:10 เวลาไทย · Cutover รุ่น 20261216-r25 และตรวจรับ UI/UX

- แพ็กเกจ `20261216-r25` ถูกอัปโหลดไปยัง VM (`10.188.120.149`) และผ่าน `install-release.cjs --test` ครบ **`36/36`** แล้ว
- รอบถัดไปให้รันคำสั่ง `sudo` cutover บน VM เพื่อสลับ `/opt/ppit/current` ไปยัง `/opt/ppit/releases/20261216-r25` จากนั้นตรวจรับหน้า UI/UX จริงทั้ง `PPIT Doc`, `PPIT Sale` (ครบ 11 หมวด) และ `PPIT e-GP` รวมถึง [USER_MANUAL.md](USER_MANUAL.md) หากต้องการปรับปรุงหรือขยายคู่มือผู้ใช้ต่อ

## 2026-12-16 14:15 เวลาไทย · ตรวจรับหมวด 11. รายงานประจำ

- เปิดหมวด **`11. รายงานประจำ`** (รายวัน / รายสัปดาห์ / รายเดือน / รายปี) ตรวจแท็บ `สรุปฐานะ`, `ทะเบียนงานเช่าทั้งหมด`, `รายละเอียดรายงวด`, ทดลองเพิ่มรายการเงินกู้/ลูกหนี้บุคคล และกด `ส่งออก Excel (3 ชีต)`

## 2026-12-16 12:20 เวลาไทย · ตรวจรับการรับชำระเงิน (บิลเดียว/หลายบิล + หัก 1% หน่วยงานรัฐ)

- ทดสอบเปิดหน้า `ใบวางบิล (BL)` / `ใบแจ้งหนี้ (IV)` / `ใบกำกับภาษี (TX)` เลือกชำระ 1 บิล หรือติ๊กเลือกหลายบิลของลูกค้ารายเดียวกันแล้วกด `รับชำระรวม` ทดลองกดปุ่ม **`หน่วยงานรัฐ (1%)`** และตรวจใบเสร็จ `RC` กับสมุดรายวัน GL

## 2026-12-16 12:10 เวลาไทย · ตรวจรับ Pagination & Scrollbar ใน PPIT Sale

- ตรวจหน้า `ศูนย์รายงานวิเคราะห์ธุรกิจ ERP (PPIT Sale Report Center)`, `ภาษีไทย (TaxReportsPage)`, `การเงินขั้นสูง (FinanceAdvancedPage)`, `สาขา & คลังสินค้า (BranchWarehousePage)` และ `ตั้งยอดยกมาต้นปี (OpeningBalancesPage)` ว่าแสดง `PaginationBar` (1, 2, 3, ...) และ/หรือ Scrollbar ได้ครบถ้วนไม่โดนตัดขอบ
- เมื่อพร้อมนำขึ้น Production ให้สร้าง release ใหม่ (`scripts/prepare-release.cjs`) และ deploy ตามขั้นตอน

## 2026-12-15 10:58 เวลาไทย · อัปโหลดขึ้น GitHub ใหม่และต่อยอด Production

- คลังโค้ด `D:\ppit-system` จัดโครงสร้างเป็น `hub/` (PPIT-System หลัก), `ppit-sale/`, `ppit-egp/`, `ppit-doc/` และแกนกลาง `server/`, `client/` พร้อมประวัติ Git 1 commit บนสาขา `main`

## 2026-12-15 10:55 เวลาไทย · อัปโหลดขึ้น GitHub ใหม่และต่อยอด Production

- คลังโค้ด `D:\ppit-system` รวมทั้ง Express/React และ Next.js Hub (`hub/`) แล้ว พร้อมประวัติ Git ใหม่ 1 commit บนสาขา `main`
- หากต้องการ push ขึ้น GitHub repo ใหม่ ให้ตั้งค่า remote (`git remote set-url origin <URL>`) แล้วสั่ง `git push -u origin main`
- งาน Production ที่ยังค้างต่อจาก 2026-12-14 ดูรายละเอียดด้านล่างและใน [KNOWN_ISSUES](KNOWN_ISSUES.md)

## 2026-12-14 17:12 เวลาไทย · วิธีรับช่วง Production

- เริ่มจาก [CHECKPOINT](CHECKPOINT.md) และ [KNOWN_ISSUES](KNOWN_ISSUES.md) ระบบใหม่ทำงานจริงตั้งแต่ 17:07 และ HTTPS ผ่านทั้งสี่พอร์ตแล้ว การแก้ครั้งถัดไปเป็นการอัปเดตบนฐานแยกที่ให้บริการอยู่ คำสั่งสลับฐานด้านล่างเป็นประวัติการ Deploy ครั้งแรก
- ให้ผู้ใช้ล็อกอินจาก [PPIT-System](https://183.89.207.216:3443/login) ด้วยบัญชีจริง แล้วตรวจว่าเปิด Sale, Doc และ e-GP ตามสิทธิ์ได้ในเบราว์เซอร์เดียวกัน งานสุ่มเพิ่มบัญชีและทดสอบการเขียนให้รันกับฐานจำลองผ่าน `tests/run-isolated.js`
- ตรวจลิงก์ตรวจเอกสารที่ออกก่อนสลับระบบและแก้การส่งต่อสาธารณะของ `/verify` บน Hub ไปยัง Doc โดยรักษา query string แล้วตรวจ URL ที่ประกาศในเอกสารกับการเรียก `/api/public/verify`
- SSH ที่ยืนยันแล้วคือ `siravith@10.188.120.149` ผ่านคีย์ของเครื่องนี้ บัญชีใช้ sudo แบบไม่โต้ตอบไม่ได้ ให้ผู้ดูแลรันคำสั่งระดับระบบที่คอนโซลเมื่อมีการเปลี่ยนจริง
- ชุดติดตั้งที่รวมการแก้ HTTPS คือ `D:\PPIT-Deploy-20261214-r2\ppit-release.tar.gz` พร้อมไฟล์ SHA-256

## 2026-12-14 · ประวัติการสลับฐานครั้งแรก

- ใช้ชุด `D:\PPIT-Deploy-20261214\ppit-release.tar.gz` และไฟล์ SHA-256 ตาม [คู่มือ Deploy](DEPLOYMENT.md) สำหรับ Next.js Hub และ Express/React
- ชุดที่ build และผ่านทดสอบบนเซิร์ฟเวอร์อยู่ใน `~/ppit-release-20261214.ZU1qaGGF/ppit-release` ให้ปรับ `ExecStart` เป็น `/usr/local/bin/node` ตามเครื่องจริง
- ผู้ใช้อนุญาตช่วงหยุดบริการและตรวจพอร์ตสาธารณะผ่านแล้ว รอบแรกหยุดก่อนเผยแพร่เพราะสิทธิ์โฟลเดอร์ จากคอนโซลเซิร์ฟเวอร์ให้ใช้ `sudo bash ~/ppit-release-20261214.ZU1qaGGF/retry-cutover.sh` ซึ่งจะเก็บไฟล์ของรอบที่ล้มเหลวแล้วเรียกสคริปต์ที่แก้สิทธิ์ก่อนหยุดบริการ
- เมื่อสลับให้เก็บ snapshot หลังหยุดตัวเขียนเดิมตาม [ขั้นตอนสลับฐาน](WORKSPACE_DATABASES.md) และตรวจเซสชันกลางผ่าน HTTPS ก่อนเปิดให้ผู้ใช้เขียน

## 2026-12-14 · ตัวจัดผังหน้าพิมพ์ PPIT Sale

- เข้า http://localhost:3000/login เลือก PPIT Sale แล้วเปิดศูนย์แบบพิมพ์และฟอร์มเอกสาร → จัดการแบบพิมพ์ → แก้ไขแบบพิมพ์ → ปรับผังหน้าพิมพ์
- หากนำขึ้นระบบ ให้สำรองฐาน Sale ตามขั้นตอน deploy เดิม เซิร์ฟเวอร์เพิ่มคอลัมน์ `layout_json` อัตโนมัติเมื่อเริ่มทำงาน

## 2026-12-14 · เข้าสู่ระบบที่ PPIT-System จุดเดียว

- เปิด http://localhost:3000/login ใช้บัญชี Preview เดิม ทดสอบสิทธิ์จากหน้า Hub และเมนูจัดการบัญชี /access
- ก่อน deploy ใช้ HTTPS โฮสต์เดียวกันสำหรับ Hub และระบบงาน ตั้ง PPIT_HUB_ORIGIN และ PPIT_HUB_AUTH_KEY ให้ตรงกันที่ Next.js กับ Express พร้อมตั้ง PPIT_AUTH_BACKEND_ORIGIN เป็น URL ภายในที่ Next.js เข้าถึงได้

## 2026-12-14 · หน้าเข้าสู่ระบบแยกตามงาน

- เปิด Hub ที่ http://localhost:3000 แล้วเลือก Sale, Doc หรือ e-GP เพื่อเข้าหน้า Login ของแต่ละพอร์ต ทดสอบสิทธิ์ด้วยบัญชี Preview และใช้ /access เพื่อจัดการสิทธิ์
- ตรวจซ้ำด้วย node tests/run-isolated.js --local-stack ในโหมด Preview ที่กำหนดไฟล์ตั้งค่าบัญชีทดสอบผ่าน PPIT_PREVIEW_LOGIN_FILE

## 2026-12-14 · กำหนดพอร์ตทั้งสี่ระบบ

- เปิด Hub ที่ http://localhost:3000 หรือเข้าตรง Sale 3001, Doc 3002, e-GP 3003 เปิด Express ด้วย PPIT_WORKSPACE_PORTS=1 และใช้ไดเรกทอรีฐาน Preview เดิม
- หาก deploy ด้วยชื่อโฮสต์อื่น ให้ตั้ง PPIT_SALE_ORIGIN, PPIT_DOC_ORIGIN และ PPIT_EGP_ORIGIN เป็น URL ที่ผู้ใช้เข้าถึงได้

## 2026-12-14 · บัญชีและสิทธิ์ของ PPIT-System

- เปิด http://localhost:3005/access แล้วล็อกอินด้วยบัญชี Admin ของ Preview เพื่อจัดการบัญชีหรือกำหนดสิทธิ์พนักงาน
- ตรวจซ้ำด้วย node tests/run-isolated.js --split-workspaces tests/api.test.js tests/accountingPrint.test.js tests/workspaceDatabases.test.js tests/workspaceAccess.test.js

## 2026-12-14 · Preview ฐานแยกบน PC

- ระหว่างตรวจรับ PC เปิด http://localhost:3005 และเลือกหนึ่งในสามระบบ backend ทดสอบฟังที่ 127.0.0.1:3006
- ตรวจรอบ deploy หลังทดสอบ PC โดยใช้ [ขั้นตอนแยกฐานและสลับระบบ](WORKSPACE_DATABASES.md) และตั้งปลายทาง Hub ให้ตรงเครื่องจริง

## 2026-12-14 · แยกฐานข้อมูล Sale, e-GP และ Doc

- อ่าน [ขั้นตอนแยกฐานและสลับระบบ](WORKSPACE_DATABASES.md) แล้วลอง SSH ที่ได้รับสิทธิ์อีกครั้ง ชุดฐานแยกใน data/workspaces-20261214 มาจากฐานในเครื่อง ใช้ snapshot ล่าสุดของเครื่องจริงในการสลับบริการ
- ผลล่าสุด node tests/run-isolated.js --split-workspaces tests/api.test.js tests/accountingPrint.test.js tests/workspaceDatabases.test.js ผ่าน 34/34 และฐานรวมผ่าน 33/33

## 2026-12-14 · PPIT-System เป็นทางเข้าระบบเดิม

- เปิด PPIT-System ที่ http://localhost:3005 และเลือก PPIT Sale, PPIT e-GP หรือ PPIT Doc การแก้ฟอร์ม งานขาย เอกสาร และ e-GP ให้ทำในระบบเดิม
- ตรวจลิงก์ด้วย node tests/run-isolated.js --local-stack เมื่อใช้ปลายทางอื่นให้ตั้ง PPIT_LEGACY_ORIGIN ให้ตรงกันทั้งกระบวนการ Next.js และเทอร์มินัลที่รันชุดทดสอบ

## 2026-12-14 · เชื่อมสามโครงการบน localhost

- เปิด http://localhost:3005 ขณะ Center Hub ทำงานบน 3000 และ Sale บน 3002 ใช้ node tests/run-isolated.js --local-stack เพื่อตรวจซ้ำ
- Frontend ค้นหาคู่ค้าผ่าน /api/partners ให้ตั้ง PPIT_CENTER_API_KEY ในไฟล์ env ของ Next.js ให้ตรงกับ INTERNAL_API_SECRET ของ Center Hub
- เมื่อทำงานออกเอกสารต่อ ให้เตรียมฐาน PostgreSQL ทดสอบแยกเพื่อทดสอบเขียนข้อมูล

## 2026-12-13 11:19 เวลาไทย · Deploy master d9f0d32

- ผ่าน build, npm test 32/32 และ tests/accountingPrint.test.js บนฐานแยก
- npm.cmd run deploy หยุดก่อนอัปโหลดที่ SSH connect (WinError 10013) ยังไม่ได้เปลี่ยน production หรือ restart
- ขั้นต่อไป รัน npm.cmd run deploy จาก C:\ppit-doc ในเครือข่ายที่อนุญาต SSH ถึง VM ตรวจ LOCAL_HEALTH และ public HTTP 200 แล้วตรวจเมนู 7 และตัวอย่าง PL โหมดเต็ม ยังไม่ยืนยันหน้าพิมพ์ครบทุกแบบ
- ปัญหา I-02 แก้แล้วในฐานนี้ ตัวนำเข้าอ่านชื่ออังกฤษและรักษาค่าเดิมเมื่อเว้นว่าง

ใช้ข้อความนี้เมื่อเปิดแชตใหม่ที่มีสิทธิ์เข้าถึงโครงการ

> เปิด C:\ppit-doc อ่าน AGENTS.md และ docs/CHECKPOINT.md ตรวจ Git และดำเนินงานที่ค้างต่อจาก P2.3 ตาม docs/TASK_PROGRESS.md ทดสอบและบันทึก Checkpoint หลังงานย่อยแต่ละงาน

## 1. ตรวจสภาพงาน

```powershell
Set-Location -LiteralPath 'C:\ppit-doc'
git status --short --branch
git log -1 --oneline
git diff --stat
git diff --cached --stat
git diff -- client/src/features/sale/components/AccountingPrintCenter.jsx client/vite.config.js
```

เทียบกับ [จุดล่าสุด](CHECKPOINT.md) และ [ปัญหาค้าง](KNOWN_ISSUES.md) หากคำสั่งผู้ใช้เปลี่ยน ให้ปรับงานตามคำสั่งล่าสุด

## 2. ตรวจ P2.3 ในระบบที่เปิดใช้งาน

1. เข้า PPIT Sale → บัญชี & ภาษี → งบการเงิน → แบบพิมพ์บัญชีและภาษี ตรวจว่ามีคำเตือนเซิร์ฟเวอร์รุ่นเดิมหรือไม่
2. ตรวจผล GET `/api/erp/print-templates` ว่ามี `forms` และ `data` และ GET `/api/accounting/print/records?type=PL` คืนรายการหรืออาร์เรย์ว่างโดยไม่มี 404 ตรวจในเซสชันที่มีสิทธิ์ ห้ามบันทึก token
3. หากรุ่นไม่ตรง ให้ตรวจว่าเว็บใช้บริการใดก่อนรีสตาร์ต ตรวจสิทธิ์เมื่อพบ 401 หรือ 403 อย่าลดสิทธิ์ตรวจสอบเพื่อให้ผ่าน
4. เลือก PL และสร้างตัวอย่าง ตรวจหน้าพิมพ์ PDF และปุ่ม Excel ตามสิทธิ์ ทดสอบการบันทึกและเปิดสำเนาซ้ำในฐานแยกเท่านั้น
5. บันทึกผลจริงใน [รายการงาน](TASK_PROGRESS.md) และ [จุดล่าสุด](CHECKPOINT.md) หากยังติดปัญหาให้ระบุขั้นตอนที่ทำซ้ำได้

## 3. คำสั่งตรวจโค้ดจากโฟลเดอร์โครงการ

```powershell
node tests/run-isolated.js tests/accountingPrint.test.js
npm.cmd run build:client
npm.cmd test
git diff --check
```

คำสั่งแรกทดสอบแบบพิมพ์โดยเฉพาะ ส่วน npm test เรียกชุด API หลักด้วยฐานชั่วคราวแยกกัน ตรวจผลแต่ละคำสั่งก่อนสรุป หลีกเลี่ยงการ build ทับไฟล์ที่ผู้ใช้อื่นกำลังใช้งาน
