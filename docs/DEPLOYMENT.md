# ติดตั้ง PPIT-System และระบบงาน

ชุดติดตั้งใช้ Node.js 22.24.0 ขึ้นไปสำหรับ SQLite และมีสองบริการบนเครื่องเดียวกัน PPIT-System ใช้พอร์ต 3000 ส่วน Express ให้บริการ PPIT Sale ที่ 3001, PPIT Doc ที่ 3002 และ PPIT e-GP ที่ 3003 พอร์ตเหล่านี้ฟังบน loopback เมื่อเปิดโหมดแยกพอร์ต Express ข้ามตัวรับ HTTPS เดิม แม้ว่าฐานข้อมูลเดิมจะมีไฟล์ PFX และให้ Nginx รับ HTTPS จากผู้ใช้

## เตรียมชุดติดตั้ง

จากคลังโค้ดระบบงาน ให้ระบุโฟลเดอร์ซอร์ส PPIT-System และโฟลเดอร์ผลลัพธ์ใหม่

```powershell
node scripts/prepare-release.cjs D:/ppit-frontend D:/PPIT-Release-20261214
```

ไฟล์ `ppit-release.tar.gz` รวมซอร์สและ lockfile ของ Hub, React และ Express พร้อมไฟล์ตัวอย่าง systemd และ Nginx ตัวสร้างอ่านเฉพาะโฟลเดอร์ซอร์สที่ระบุ ฐานข้อมูล ไฟล์แนบ และค่าตั้งระบบจริงจัดเก็บแยกจากชุดติดตั้ง

ตรวจ dependencies ด้วย `npm audit --omit=dev --audit-level=high` แยกที่ `backend` และ `hub` รุ่นนี้แก้ผลตรวจระดับสูงสำหรับ PostCSS และ unzipper แล้ว ส่วนรายงานระดับปานกลางของ glob ยังมาจากตัวเขียน Excel ผ่าน ExcelJS [ประกาศของ glob](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g)

## ติดตั้งบน Linux

1. ตรวจ SHA-256 ด้วย `sha256sum -c ppit-release.tar.gz.sha256` แตกชุดติดตั้งไว้ในไดเรกทอรีเวอร์ชันใหม่ เช่น `/opt/ppit/releases/20261214/ppit-release` แล้วเข้าไดเรกทอรีนั้น
2. รัน `node scripts/install-release.cjs --test` ด้วย Node.js ที่จะใช้กับบริการ คำสั่งติดตั้งด้วย `npm ci` สร้าง Next.js และ React/Vite แล้วทดสอบกับ SQLite ชั่วคราว หากเปลี่ยนปลายทางภายในจาก `http://127.0.0.1:3002` ให้กำหนด `PPIT_AUTH_BACKEND_ORIGIN` ตอน build และในค่าตั้ง runtime ให้ตรงกัน
3. สร้างบัญชีระบบ `ppit` ให้เข้าถึง release และเขียนในพื้นที่ข้อมูลถาวรได้ คัดลอก `deploy/linux/ppit.env.example` ไปเป็น `/etc/ppit/ppit.env` จำกัดสิทธิ์ไฟล์ให้ผู้ดูแล กำหนด URL HTTPS จริงทั้งสี่ URL ให้ใช้ hostname เดียวกัน และเพิ่มค่า `PPIT_HUB_AUTH_KEY` แบบสุ่มอย่างน้อย 32 ไบต์ ใช้ค่าชุดเดียวกันจากไฟล์นี้ในสองบริการ
4. จัดเตรียมข้อมูลตาม [ขั้นตอนสลับฐาน](WORKSPACE_DATABASES.md) ให้ `PPIT_DATA_DIR` ชี้พื้นที่ข้อมูลถาวรเดิมที่เก็บไฟล์สำรองและข้อมูลยืนยันตัวตน และ `PPIT_WORKSPACE_DB_DIR` ชี้ชุดฐานแยกที่ผ่านการตรวจแล้ว เชื่อม `backend/uploads` และ `backend/สัญญาจริง` ไปยังพื้นที่ไฟล์เดิมผ่าน symlink เพื่อให้ release ถัดไปใช้ไฟล์แนบชุดเดียวกัน
5. ประสานเวลาหยุดบริการ Express เดิมที่ใช้พอร์ต 3000 และหยุดตัวเขียนฐานเดิมก่อนสลับข้อมูล เก็บปลายทางของ `/opt/ppit/current` เดิมสำหรับย้อนกลับ แล้วชี้ลิงก์นี้ไป release ใหม่
6. ติดตั้งไฟล์ `ppit-workspaces.service` และ `ppit-hub.service` ลง `/etc/systemd/system/` ตรวจว่า `/usr/bin/node` ตรงกับรุ่นที่ทดสอบ รัน `systemctl daemon-reload` และเริ่มสองบริการด้วย `systemctl enable --now ppit-workspaces ppit-hub`
7. ปรับชื่อโฮสต์ พอร์ตภายนอก และพาธใบรับรองในไฟล์ Nginx ตัวอย่างให้ตรงกับไฟล์สภาพแวดล้อมและการตั้งค่าไฟร์วอลล์ ตรวจด้วย `nginx -t` ก่อนโหลดค่าใหม่

สำหรับรุ่นเดิมที่มีไฟล์ใน `server/features/uploads` ให้สำรองแล้วรวม `incoming`, `expenses` และ `products` เข้าโฟลเดอร์ uploads ถาวรก่อนสลับ ตรวจชื่อที่ชนกันก่อนคัดลอกทับ รุ่นนี้ใช้เส้นทางไฟล์ในฐานเดิมและจัดเก็บทั้งสามหมวดที่ uploads ส่วนกลาง

## ตรวจหลังติดตั้ง

- ตรวจ `systemctl is-active ppit-hub ppit-workspaces` และพอร์ตภายใน 3000–3003
- เปิด HTTPS ของ Hub เข้าสู่ระบบ แล้วเปิด Sale, Doc และ e-GP จาก Hub ในเบราว์เซอร์เดียวกัน ทดลองบัญชีที่มีสิทธิ์เฉพาะ Sale และตรวจว่าเข้า Doc กับ e-GP ไม่ได้
- ใน Sale เปิดแม่แบบพิมพ์ที่มีอยู่ ตรวจตัวอย่างและ PDF A4/A5 จากข้อมูลในสภาพแวดล้อมทดสอบ
- เมื่อพบปัญหาก่อนเปิดให้เขียน ให้สลับบริการและ reverse proxy กลับตามเวอร์ชันและฐานเดิมที่สำรองไว้ หากเปิดให้เขียนแล้ว ให้ใช้ขั้นตอนกู้คืนในเอกสารฐานข้อมูลเพื่อเก็บข้อมูลหลังสลับ
