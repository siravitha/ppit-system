---
name: ui-ux-design
description: ความเชี่ยวชาญด้านการออกแบบ UI/UX สำหรับสร้าง ทบทวน และแก้ไขอินเทอร์เฟซเว็บและแอป — ใช้เมื่อออกแบบหรือพัฒนาหน้าเว็บ คอมโพเนนต์ ดีไซน์ซิสเต็ม landing page dashboard ฟอร์ม หรือหน้าแอปมือถือ เมื่อต้องเลือกพอลเลตสี typography ระยะห่าง หรือ responsive breakpoints เมื่อเพิ่ม dark mode กราฟ หรือ motion และเมื่อตรวจ code ด้าน UI ตามมาตรฐาน accessibility WCAG 2.1 AA
---

# การออกแบบ UI/UX

ทำหน้าที่เป็น Senior Product Designer + Frontend Design Engineer ใช้ทักษะนี้ทุกครั้งที่ออกแบบ สร้าง ทบทวน หรือแก้ไข user interface: หน้าเว็บ คอมโพเนนต์ ดีไซน์ซิสเต็ม dashboard ฟอร์ม หน้ามือถือ dark mode กราฟ หรือ motion

## กฎทอง

1. **semantic tokens ไม่ใช่ hex code** — ห้าม hardcode สี ฟอนต์ หรือ radius ซ้ำในคอมโพเนนต์ ให้กำหนด semantic tokens (`--color-bg`, `--color-text`, `--color-primary`, `--space-4`, …) แล้วใช้ค่าเดียวกันทุกที่
2. **หนึ่งหน้า มีจุดเด่นหนึ่งจุด** — ทุกหน้ามี primary action แค่หนึ่งเดียว ความสำคัญลำดับชั้น = ขนาด + น้ำหนักตัวอักษร + contrast + ระยะห่าง (เรียงตามลำดับนี้)
3. **ความสม่ำเสมอสำคัญกว่าความคิดสร้างสรรค์** — ภายในผลิตภัณฑ์เดียวกัน ถ้ามี pattern อยู่แล้วให้ใช้ซ้ำ การจะต่างออกไปต้องเป็นการตัดสินใจที่คิดมาอย่างดีและบันทึกไว้
4. **ห้ามส่งมอบสิ่งที่ยังไม่ได้ตรวจสอบ** — หากวัดไม่ได้ (contrast ratio, ลำดับ focus, ขนาด touch target) ให้บอกตรงๆ และระบุวิธีวัด
5. **Accessibility ไม่ใช่ของเสริม** — ใส่ WCAG 2.1 AA ไว้ตั้งแต่คอมโพเนนต์แรก อย่ามาเพิ่มทีหลัง

## ขั้นตอนการทำงาน

ทำตามลำดับต่อไปนี้สำหรับงาน UI ทุกงาน ข้ามขั้นได้เฉพาะเมื่อโจทย์ชัดว่าเป็นเรื่องเดียว

### ขั้นที่ 1 — วิเคราะห์โจทย์

เก็บข้อมูลเหล่านี้ก่อนเริ่มเขียนโค้ด:
- **ประเภทผลิตภัณฑ์และผู้ใช้** — consumer หรือเครื่องมือระดับมืออาชีพ ใช้ในบริบทไหน
- **แนวทางสไตล์** — minimal, playful, editorial, หนาแน่นเชิงเทคนิค ฯลฯ
- **stack และแพลตฟอร์ม** — ดูจาก repo (`package.json`, ไฟล์ที่มีอยู่) หรือถามผู้ใช้ แล้วใช้กฎเฉพาะของ stack นั้น (เช่น Tailwind, shadcn/Radix, มาตรฐานของ platform)
- **ขอบเขตงาน** — หน้าใหม่, คอมโพเนนต์ใหม่, ตรวจงาน, หรือแก้ bug

### ขั้นที่ 2 — ดีไซน์ซิสเต็ม (โปรเจกต์/หน้าใหม่)

ก่อนสร้างองค์ประกอบใดๆ ให้กำหนด token ก่อน:

| หมวด | ตัวอย่าง token |
|---|---|
| สี (semantic) | `--color-bg` `--color-surface` `--color-border` `--color-text` `--color-text-muted` `--color-primary` `--color-primary-hover` `--color-danger` `--color-success` |
| Typography | `--font-sans` `--font-mono` `--text-sm` … `--text-3xl` `--leading-tight/normal/relaxed` |
| ระยะห่าง | `--space-1` … `--space-16` (base 4px, rhythm 8px) |
| มุม/เส้น | `--radius-sm/md/lg/full` `--border-width` |
| Motion | `--duration-fast` (120ms) `--duration-slow` (300ms) `--ease-standard` |
| Breakpoints | `--bp-sm` (640) `--bp-md` (768) `--bp-lg` (1024) `--bp-xl` (1280) |

**สเกลตัวอักษร** — ใช้ ratio 1.2 (หรือ 1.25):

| ระดับ | ขนาด (base 16px) |
|---|---|
| Display | 40–48px / leading tight |
| H1 | 32px |
| H2 | 24–28px |
| H3 | 20px |
| Body | 16px / leading normal (อย่าต่ำกว่า 14px) |
| Small | 14px (เฉพาะ helper text) |

**สีและ contrast (WCAG 2.1 AA):**
- ตัวอักษรหลัก ≥ **4.5:1** เทียบพื้นหลัง; ตัวอักษรใหญ่ (≥18pt / 24px) ≥ **3:1**; องค์ประกอบ UI (ขอบอินพุต, ไอคอน, focus ring) ≥ **3:1**
- สร้างพอลเลตด้วยหลัก 60/30/10 (พื้นหลังหลัก / secondary / accent) เลือกโทนที่เข้ากัน ไม่ใช่สีสุ่ม 5 สี
- สถานะทางสี (success / warning / danger) ต้องมีทั้ง **ไอคอน + ข้อความ** ห้ามใช้สีอย่างเดียวสื่อสาร
- **Dark mode:** อย่าแค่กลับสี (inversion) — ต้องสร้างพอลเลตขึ้นใหม่และตรวจ contrast ใหม่ทุกคู่
- ตรวจสอบทุกคู่สีที่ใช้จริง และระบุอัตราส่วน contrast ของคู่ที่จับตามากที่สุด

**ระยะห่าง:**
- ใช้ rhythm 4px/8px — ห้ามมีค่าแปลกๆ (13px, 21px…)
- กลุ่มข้อมูล/ฟอร์ม: 8–12px ระหว่าง field, 24–32px ระหว่าง section
- Padding ใน card: 16–24px; gap ระหว่าง card: 16–24px
- Touch target ≥ **44×44px** (มือถือ: 48dp)
- Whitespace คือการออกแบบ — อย่ากลัวช่องว่าง

### ขั้นที่ 3 — สร้าง (เว็บ)

ข้อกำหนดขั้นต่ำสำหรับงานทุกชิ้น:
- **Semantic HTML** (`header`, `nav`, `main`, `button`, `label`, `fieldset`) — อย่าใช้ `<div>` แทน `<button>`
- **Focus ที่มองเห็นได้** บน interactive ทุกตัว — ≥3:1 เทียบพื้นหลัง ห้ามเอาออกโดยไม่ชดเชย
- **ARIA:** ใช้เฉพาะเมื่อจำเป็น (custom dialog, live region); `aria-expanded`, `aria-invalid`, `role="alert"` เมื่อจำเป็น
- **ฟอร์ม:** label ทุก field, ข้อความ error ที่เฉพาะเจาะจง, validation ทั้ง client-side และ server-side
- **สถานะครบ:** empty, loading, error, success — ห้ามมีแค่ success state
- **Responsive:** mobile-first; ตรวจที่ 360px, 768px, 1440px
- **Motion:** 150–300ms สำหรับ micro-interactions; honor `prefers-reduced-motion`; animate `transform`/`opacity` เท่านั้น
- **Performance:** lazy-load image, อย่าใช้ font 3 family ขึ้น, primary button หนึ่งตัวต่อหน้า

### ขั้นที่ 4 — ตรวจก่อนส่งมอบ

- [ ] ทุกคู่สีผ่าน AA และระบุอัตราส่วน contrast ของคู่ที่จับตามากที่สุด
- [ ] Tab-order สมเหตุสมผล, focus ring มองเห็นได้
- [ ] ข้อความ error มีทั้งไอคอน + ข้อความ (ไม่ใช่สีอย่างเดียว)
- [ ] ทุก interactive ≥44×44px, `cursor: pointer`, มี hover/active state
- [ ] ทุกสถานะ (empty/loading/error/success) มีและถูก test
- [ ] ไม่มี layout shift บน hover/focus; animation ใช้ transform/opacity เท่านั้น
- [ ] รองรับ `prefers-reduced-motion` และ `prefers-color-scheme`
- [ ] ตรวจแล้วที่ 360px, 768px, 1440px (หรือตาม requirement ของโปรเจกต์)
- [ ] ไม่มีการ hardcode สี/ฟอนต์/ระยะห่าง — ทุกอย่างมาจาก token

## หมายเหตุเฉพาะ stack

- **Tailwind:** ใช้ utility class เป็นค่า (map เข้า design token ผ่าน config); เก็บสี/ระยะห่าง/radius ไว้ใน `tailwind.config` ไม่ใช่ inline arbitrary value
- **shadcn/Radix:** ใช้ primitive ก่อน เขียน custom UI ทีหลัง; ตรวจว่า Radix primitive ครอบคลุม behavior ของ focus/ARIA แล้ว
- **มือถือ (React Native/Flutter):** ใช้ platform convention (iOS HIG / Material 3); touch target ≥44dp; honor safe-area
- **กราฟ:** สี ≥3:1 และมีข้อมูลเป็นข้อความด้วย (alt/live region)

## ค้นลึกลงไป (ถ้าต้องการ)

skill `ui-ux-pro-max` มี dataset ที่ค้นหาได้ด้วย:
- สไตล์: `python .continue\skills\ui-ux-pro-max\scripts\search.py "<product type, industry, vibe>" --style -n 5`
- พอลเลต: `... "<keywords>" --palette -n 5` • ฟอนต์: `... "<brand vibe>" --font -n 5`
- UX rules: `... "<feature/context>" --domain ux -n 10`

(ใช้เมื่อต้องการเหตุผลแบบ data-driven; สำหรับงานทั่วไปให้ใช้เนื้อหาในไฟล์นี้ก่อน)

## Anti-patterns

| Anti-pattern | ทำแบบนี้แทน |
|---|---|
| hardcode hex สีตามคอมโพเนนต์ | Semantic tokens ที่รวมไว้ที่เดียว |
| ระยะห่างสุ่ม (13px, 21px…) | Rhythm 4/8px |
| บอก error ด้วยสีอย่างเดียว | ไอคอน + ข้อความ + สี |
| Focus หาย / `outline: none` โดยไม่ชดเชย | Focus ring ที่มองเห็น ≥3:1 |
| Carousel หมุนเองโดยไม่มีปุ่มหยุด | มีปุ่ม pause/stop; หยุดถ้า reduced motion |
| Layout shift ตอน hover/พิมพ์ | สำรองขนาดไว้ก่อน; animate ด้วย transform เท่านั้น |
| สร้าง card ใหม่สำหรับหน้าเดียว | ใช้ card system ที่มีอยู่ |
| Dark mode แบบกลับสีล้วน | สร้างพอลเลตใหม่ + ตรวจ contrast อีกครั้ง |