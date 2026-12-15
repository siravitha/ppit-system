# สถานะงานระบบ PPIT-System

## Production และการรับช่วงต่อ (14 ธ.ค. 2026 เวลา 17:12)

| ระบบ | HTTPS สาธารณะ | พอร์ตภายในบน VM |
| --- | --- | ---: |
| PPIT-System | https://183.89.207.216:3443/login | 3000 |
| PPIT Sale | https://183.89.207.216:3441/ | 3001 |
| PPIT Doc | https://183.89.207.216:3442/ | 3002 |
| PPIT e-GP | https://183.89.207.216:3444/ | 3003 |

- Production ที่ `10.188.120.149` ใช้ Next.js Hub จากโฟลเดอร์นี้ และ Express/React จาก `D:\ppit-system` บริการ `ppit-hub`, `ppit-workspaces` และ `nginx` เปิดใช้งานแล้ว
- ตรวจหน้า Login กลางผ่าน HTTPS ได้ 200 ส่วนระบบงานทั้งสามส่งต่อ 302 ไปที่ Hub และ API บัญชีตอบ 401 เมื่อไม่มีเซสชัน ยังรอทดสอบล็อกอินด้วยบัญชีจริงบน Production
- ฐานธุรกิจแยกสามไฟล์ใน `/opt/ppit/state-20261214/workspaces` ชุดติดตั้งที่รวมการแก้ HTTPS คือ `D:\PPIT-Deploy-20261214-r2\ppit-release.tar.gz`
- งานค้างคือ URL ตรวจเอกสาร `/verify` และ `/api/public/verify` บนพอร์ต Hub ตอบ 404 หน้า `/verify` บนพอร์ต Doc ตอบ 200
- บันทึกส่งต่องานพร้อมสถานะฐานข้อมูลและไฟล์สำรองอยู่ที่ [CHECKPOINT](/D:/ppit-system/docs/CHECKPOINT.md) และ [NEXT_SESSION](/D:/ppit-system/docs/NEXT_SESSION.md)

## เข้าสู่ระบบจุดเดียว (14 ธ.ค. 2026)

- เข้า http://localhost:3000/login แล้วเลือก Sale, Doc หรือ e-GP ตามสิทธิ์ ทั้งสามพอร์ตเปิดหน้าทำงานหลังตรวจเซสชันของ Hub
- ตั้งค่า PPIT_HUB_ORIGIN และ PPIT_HUB_AUTH_KEY ให้ตรงกับ Express ตั้ง PPIT_AUTH_BACKEND_ORIGIN สำหรับปลายทางหลังบ้าน ใช้ hostname เดียวกันทั้งสี่พอร์ต
- Chrome ตรวจทางเข้าจากสี่พอร์ต ชุด SSO ผ่าน 6/6 และชุด API ฐานแยกผ่าน 35/35

## หน้า Login แยกตามระบบ (14 ธ.ค. 2026)

| ระบบ | ทางเข้า |
| --- | --- |
| PPIT Sale | http://localhost:3001/sale/login |
| PPIT Doc | http://localhost:3002/doc/login |
| PPIT e-GP | http://localhost:3003/egp/login |

- Hub พอร์ต 3000 และเมนูจัดการบัญชี /access ใช้ทะเบียนบัญชีกลางร่วมกัน แต่แต่ละทางเข้าตรวจสิทธิ์เฉพาะระบบ
- Chrome เปิดครบทั้งสามหน้า ชุดทดสอบ Hub ผ่าน 8/8 รวมปฏิเสธบัญชี Sale-only เมื่อเข้า Doc หรือ e-GP

## พอร์ตปัจจุบันบน PC (14 ธ.ค. 2026)

| ระบบ | URL |
| --- | --- |
| PPIT-System | http://localhost:3000 |
| PPIT Sale | http://localhost:3001 |
| PPIT Doc | http://localhost:3002 |
| PPIT e-GP | http://localhost:3003 |

- จัดการบัญชีผ่าน http://localhost:3000/access ใช้บัญชี Preview เดิม
- Chrome เปิดครบสี่พอร์ต ชุดทดสอบ Hub ผ่าน 7/7 และชุด API ฐานแยกผ่าน 35/35
- เมื่อ deploy ไปเครื่องอื่น ตั้ง PPIT_SALE_ORIGIN, PPIT_DOC_ORIGIN และ PPIT_EGP_ORIGIN ให้ตรงกับ URL ที่เบราว์เซอร์เข้าถึงได้

## จัดการบัญชีและสิทธิ์ (14 ธ.ค. 2026)

- เข้า http://localhost:3005/access สำหรับจัดการบัญชีและสิทธิ์เข้าถึงสามระบบ ระบบใช้ทะเบียนบัญชีและหน้าล็อกอินเดิม บทบาท Admin ได้รับสิทธิ์ครบ
- Preview ใช้ Express บน 127.0.0.1:3006 และตรวจลิงก์ผ่าน 7/7 ชุดทดสอบ API และฐานแยกผ่าน 35/35

## Preview บน PC (14 ธ.ค. 2026)

- Hub ที่ http://localhost:3005 เปิดระบบเดิมทั้งสามผ่าน backend ทดสอบที่ http://127.0.0.1:3006 ใช้ฐาน Sale, e-GP และ Doc แยกไฟล์พร้อมข้อมูลจำลอง
- ค่า PPIT_LEGACY_ORIGIN สำหรับเครื่องนี้อยู่ใน .env.local เฉพาะช่วง preview สภาพแวดล้อม deploy ใช้ URL ของเครื่องจริง
- Chrome เปิดทางเข้าครบ ชุดตรวจ Hub พร้อมล็อกอินผ่าน 6/6 และชุด API ฐานแยกผ่าน 34/34

## PPIT-System Hub (14 ธ.ค. 2026)

PPIT-System ที่ http://localhost:3005 เป็นทางเข้าไปยัง PPIT Sale, PPIT e-GP และ PPIT Doc ที่พัฒนาไว้แล้ว แต่ละลิงก์ไปหน้าล็อกอินของระบบเดิมพร้อมเลือก workspace ที่เกี่ยวข้อง

| ระบบ | หน้าปลายทางในระบบเดิม |
| --- | --- |
| PPIT Sale | /login?page=sale_dashboard |
| PPIT e-GP | /login?page=egp_feed |
| PPIT Doc | /login?page=dashboard |

- ค่าเริ่มต้นชี้ไป http://10.188.120.149:3000 ซึ่งเป็นเว็บเดิมบนเครือข่ายภายใน เปลี่ยนด้วย PPIT_LEGACY_ORIGIN ในสภาพแวดล้อมที่รัน Next.js
- ทางเข้า /sale/documents ส่งต่อไปหน้าใบเสนอราคาของ PPIT Sale เก็บไฟล์หน้าและ API ของ Hub ก่อนปรับใน .ppit-pre-hub
- ตรวจ TypeScript ผ่าน Chrome เปิดหน้า Hub และหน้าล็อกอินปลายทางได้ครบ และ node tests/run-isolated.js --local-stack จาก D:\ppit-system ผ่าน 5/5

## ประวัติการทดสอบก่อนปรับเป็น Hub (14 ธ.ค. 2026)

- Frontend เปิดที่ http://localhost:3005 แล้ว npm install สร้าง next.cmd กับ tsc.cmd ใหม่ ตรวจ TypeScript ผ่าน และ Chrome เปิดหน้าหลักกับหน้าเอกสารขายได้
- Center Hub (3000) ตอบการค้นหาคู่ค้าจาก frontend ผ่าน /api/partners โดยใช้คีย์จาก PPIT_CENTER_API_KEY ที่ฝั่งเซิร์ฟเวอร์ ส่วน Sale (3002) ผ่านการตรวจ CORS และตอบแชตจาก Ollama ที่กำหนดในโปรเจกต์
- จาก D:\ppit-system รัน node tests/run-isolated.js --local-stack เพื่อทดสอบทั้งสามบริการ ผลล่าสุดผ่าน 4/4 รวม CSS ที่สร้างจาก Tailwind และการตรวจข้อมูลคำขอออกเอกสารก่อนเขียนข้อมูล
- ยืนยันการเชื่อมต่อ PostgreSQL ของ Sale และการมีตารางเอกสารแล้ว การทดสอบบันทึกเอกสารสำเร็จยังต้องใช้ฐานทดสอบแยก
- สำรอง dependencies, lockfile และแคช Next.js เดิมไว้ที่ .npm-before-reinstall-20261214124057 หลังระบบปฏิเสธคำสั่งลบแบบ recursive

## สถานะก่อนรับช่วง (14 ธ.ค. 2026)

### 1. สถาปัตยกรรมและ Port ของทั้ง 3 โปรเจกต์

| โปรเจกต์ | ตำแหน่ง | Port | หน้าที่ |
|---------|---------|------|---------|
| **ppit-system** | `D:\ppit-system` | 3000 | Center Hub & Internal API |
| **ppit-sale** | `D:\ppit-sale` | 3002 | Sale Backend & Sale AI Assistant (เชื่อมต่อ Ollama) |
| **ppit-frontend** | `D:\ppit-frontend` | 3005 | Next.js Frontend UI/UX |

#### การเชื่อมต่อ
- Frontend (3005) เรียก API ผ่าน HTTP ไปยัง Backend (3000/3002)
- ไม่มีการ import โค้ดข้ามโปรเจกต์โดยตรง

---

### 2. รายชื่อไฟล์ที่สร้างเสร็จแล้วใน D:\ppit-frontend

#### Layout & Components
| ไฟล์ | หน้าที่ |
|------|---------|
| `app/layout.tsx` | โครงสร้างหลักของหน้า (Root Layout) |
| `components/layout/Sidebar.tsx` | เมนูด้านข้างสำหรับนำทาง |
| `components/layout/AIDrawer.tsx` | แถบเครื่องมือ AI Assistant |

#### Pages
| ไฟล์ | หน้าที่ |
|------|---------|
| `app/page.tsx` | หน้าหลัก (Home) |
| `app/sale/documents/page.tsx` | หน้าจัดการเอกสารขาย (QT, SO, BL, IV, TX, RC, CN, DN) |

#### Configuration
| ไฟล์ | หน้าที่ |
|------|---------|
| `package.json` | กำหนด dependencies และ scripts |
| `tsconfig.json` | ตั้งค่า TypeScript |
| `tailwind.config.ts` | ตั้งค่า Tailwind CSS |
| `.npmrc` | ตั้งค่า npm (symlinks=false) |
| `globals.css` | CSS ทั่วไป |

---

### 3. ปัญหาที่ค้างอยู่ล่าสุด

#### ปัญหา: npm install ไม่สร้างไฟล์ใน node_modules\.bin

**อาการ:**
- โฟลเดอร์ `D:\ppit-frontend\node_modules\.bin` ว่างเปล่า (ไม่มีไฟล์ `next.cmd`, `tsc.cmd`, ฯลฯ)
- ไม่สามารถรัน `npm run dev` เพื่อสตาร์ท Frontend ได้

**สาเหตุที่เป็นไปได้:**
1. Junction/symlink `.ppit-center-hub-*` ที่ชี้ไปยัง `D:\ppit-system` รบกวนการติดตั้ง
2. Package-lock.json เสียหรือไม่สมบูรณ์
3. npm cache เสีย

**ขั้นตอนที่ต้องทำ (ตามที่วางแผนไว้):**
1. ✅ ตรวจสอบ `package.json` - ไม่มี dependency ที่ชี้ไปยัง ppit-center-hub หรือ file:../ppit-system
2. ❌ ลบโฟลเดอร์ `node_modules` และ `package-lock.json`
3. ❌ รัน `npm cache clean --force`
4. ❌ รัน `npm install` ใหม่ใน `D:\ppit-frontend`
5. ❌ ตรวจสอบว่า `node_modules\.bin` มีไฟล์ `next.cmd`
6. ❌ สตาร์ทเซิร์ฟเวอร์ด้วย `npm run dev` (Port 3005)

** workaround ชั่วคราว:**
- ได้สร้างไฟล์ `next.cmd` โดยตรงใน `node_modules\.bin\`
- ไฟล์ `next.cmd` ถูกชี้ไปยัง `node_modules/next/dist/bin/next`
- แต่ยังต้องทำให้ npm install ทำงานอย่างถูกต้องตามปกติ

---

### 4. ไฟล์ที่ต้องตรวจสอบเพิ่มเติม

#### ไฟล์ที่อาจมีปัญหา:
- `node_modules` (โฟลเดอร์ที่ต้องล้างและติดตั้งใหม่)
- `package-lock.json` (ไฟล์ที่อาจเสีย)
- `.npmrc` (ต้องตรวจสอบว่า symlinks=false ถูกต้อง)

#### ไฟล์ที่ต้องสร้างเพิ่ม (ถ้ายังไม่มี):
- `next.config.js` (ถ้าต้องการปรับแต่ง Next.js)

---

### 5. คำสั่งที่ต้องรัน (เมื่อแก้ไขเสร็จแล้ว)

```bash
# ล้าง node_modules และ package-lock.json
Remove-Item -Recurse -Force "D:\ppit-frontend\node_modules"
Remove-Item "D:\ppit-frontend\package-lock.json"

# ล้าง npm cache
npm cache clean --force

# ติดตั้ง dependencies
cd D:\ppit-frontend
npm install

# ตรวจสอบไฟล์ใน .bin
dir "D:\ppit-frontend\node_modules\.bin\next*"

# สตาร์ท frontend
npm run dev
```

---

### 6. สถานะ Backend (ppit-system และ ppit-sale)

**ppit-system (Port 3000):**
- ✅ Backend พร้อมใช้งาน
- ✅ CORS รองรับ origin `http://localhost:3005`

**ppit-sale (Port 3002):**
- ✅ Backend พร้อมใช้งาน
- ✅ เชื่อมต่อ Ollama สำหรับ AI Assistant

---

### 7. ข้อมูลเพิ่มเติม

#### โครงสร้างโปรเจกต์ Frontend:
```
D:\ppit-frontend\
├── app/
│   ├── api/
│   ├── layout.tsx
│   ├── page.tsx
│   └── sale/
│       └── documents/
│           └── page.tsx
├── components/
│   └── layout/
│       ├── Sidebar.tsx
│       └── AIDrawer.tsx
├── node_modules/ (ต้องล้างและติดตั้งใหม่)
├── package.json
├── tsconfig.json
├── tailwind.config.ts
└── globals.css
```

#### เทคโนโลยีที่ใช้:
- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS, Lucide React
- **Backend:** Node.js, Express.js, SQLite (better-sqlite3)
- **AI:** Ollama (สำหรับ ppit-sale)

---

*เอกสารนี้ถูกสร้างขึ้นเพื่อส่งต่อให้ AI Agent ตัวถัดไป*
*อัปเดตครั้งล่าสุด: 14 ธ.ค. 2026*