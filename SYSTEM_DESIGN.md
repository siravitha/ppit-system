# PPIT Doc — System Architecture & Design Specification
**Organization:** ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที (Pacific Plus IT Limited Partnership)  
**Domain:** Outgoing & Incoming Document Registry, Government/Private Contract & Partner Database, Guarantee Tracking, Online/Digital Sign-off, Local AI (Ollama/Whisper) & Official Thai Sarabun Print Engine  
**Deployment Model:** Linux Production VM (`10.188.120.149`, systemd `ppit-doc.service`, Node.js HTTP port `3000` / HTTPS port `3443`, Nginx reverse proxy `80`/`443`) exposed via Ruijie Firewall NAT at `https://183.89.207.216:3443`

---

## 1. Business Context & Problem Statement

ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที (PPIT) ดำเนินธุรกิจจำหน่ายและให้เช่าอุปกรณ์ไอที คอมพิวเตอร์ เครื่องพิมพ์ ตู้ KIOSK และงานจ้างกับหน่วยงานราชการ/โรงพยาบาลและภาคเอกชน โดยระบบนี้ถูกออกแบบมาเพื่อแก้ปัญหาหลัก:
1. **รวบรวมและค้นหาสัญญา PDF (`สัญญาจริง/` 55 ฉบับ + อัปโหลดใหม่):** รองรับทั้งอัปโหลดรายฉบับ, อัปโหลดหลายไฟล์พร้อมกัน (Multi-PDF), สแกน OCR แยกหมวดเอกสาร, และวิเคราะห์สัญญาด้วย Local AI (MSI DGX / Ollama)
2. **ติดตามหลักประกันสัญญา (ค้ำเงินสด / LG / แคชเชียร์เช็ค):** แจ้งเตือนก่อนครบกำหนดและสร้างหนังสือขอคืนหลักประกันอัตโนมัติ
3. **ติดตามงวดงาน/งวดค่าเช่ารายเดือน:** จัดการงวดส่งมอบ วางบิล และรับชำระเงินรายงวด
4. **งานสารบรรณครบวงจร (รับเข้า-ส่งออก):** ออกเลขที่หนังสือรับ (`PPIT-RC0001`) และหนังสือออก (`PPIT-XX0001`) ด้วยธุรกรรม SQLite `BEGIN IMMEDIATE`, ห้ามลบเอกสารออก (ต้อง Void), รองรับการลงนามอนุมัติออนไลน์ผ่านมือถือ (PIN 6 หลัก + ลายเซ็นดิจิทัล + SHA-256 Verification Code), และพิมพ์หนังสือราชการ/ซองจดหมายตามมาตรฐานงานสารบรรณไทย
5. **ฐานข้อมูลคู่ค้า & ลูกค้า (หน่วยงานรัฐ / เอกชน):** จัดเก็บข้อมูลหน่วยงานราชการและบริษัทเอกชน แยก `partner_id` FK ผูกกับสัญญาอัตโนมัติ พร้อมระบบตรวจจับและรวมชื่อซ้ำด้วย alias

---

## 2. Technology Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Runtime** | Node.js `v26.4.0` (CommonJS) | Native `node:sqlite` (`DatabaseSync`) — zero native C++ build issues |
| **Web Framework** | Express `5.3.0` | `trust proxy = loopback` behind Nginx / reverse proxy; REST API + static React SPA |
| **Database** | SQLite 3 (WAL mode, Foreign Keys ON) | `data/ppit-doc.db` (configurable via `PPIT_DATA_DIR`), DB triggers for token revocation & partner auto-linking |
| **Auth & Security** | `jsonwebtoken`, `bcryptjs`, `rateLimit.js`, `downloadTicket.js` | 24h JWT + DB `token_version` revocation, live DB RBAC check, global + login IP/user rate limits, env/file PFX passphrase |
| **File Uploads & PDF** | `multer 2.5.0`, `pdf-parse 2.4.5`, `pdf-lib 1.17.1` | 50 MB limit, UTF-8 Thai filename preservation, SHA-256 deduplication, PDF page counting & section splitting |
| **Excel & Reports** | `exceljs 4.4.0` | Styled `.xlsx` exports, Excel contract bulk-update template with dropdown validation, CSV UTF-8 BOM |
| **AI & OCR** | Local Ollama / Whisper (`aiClient.js`), Tesseract (`contractScanner.js`) | Contract extraction and RAG, read-only contract-record review, quotation follow-up drafts, e-GP opportunity triage, purchase invoice extraction, Thai/English OCR, voice transcription |
| **Frontend** | React `19.1`, Vite `6.4`, Tailwind CSS `4.1`, `lucide-react` | SPA with offline Thai fonts (`Sarabun`, `NotoSansThai`) & A4/Envelope print engine |
| **Deployment** | `systemd` + Nginx + Ruijie RG-WALL Z3200-S + `scripts/deploy.py` | Automated build + isolated local tests + SFTP tarball deploy + read-only health/HTTPS smoke checks |

---

## 3. Project Directory Structure

```text
c:\ppit-doc\
├── package.json                      # Scripts: start, import, build:client, test, deploy
├── .gitignore                        # Excludes node_modules, dist, DBs, SSL PFX/pass, .env, .deploy.env, uploads, สัญญาจริง/
├── SYSTEM_DESIGN.md                  # Architecture & operational specification
├── สัญญาจริง\                         # 55 original government contract PDFs (ignored in git)
├── data\
│   ├── ppit-doc.db                   # Main SQLite database (WAL mode)
│   ├── .jwt_secret                   # Auto-generated 256-bit JWT secret
│   ├── ssl\                          # ppit-doc.pfx (+ optional pfx.pass / PPIT_PFX_PASSPHRASE env)
│   ├── tessdata\                     # Tesseract Thai/Eng traineddata cache
│   └── backups\                      # Auto daily (14), manual (30), pre-restore (10) + files\ mirror
├── uploads\                          # contracts\, outgoing\, incoming\, scan_inbox\
├── scripts\
│   ├── deploy.py                     # Safe deploy: build -> isolated npm test -> upload -> restart -> read-only smoke check
│   ├── deploy-to-vm.ps1              # PowerShell wrapper delegating to deploy.py
│   └── sync-contracts-to-vm.py       # Contract PDF sync helper (reads credentials from env/prompt)
├── tests\
│   ├── run-isolated.js               # Starts throw-away server on temp PPIT_DATA_DIR & free port; never touches live DB
│   └── api.test.js                   # Integration suite (guarded against direct non-isolated execution)
├── server\
│   ├── index.js                      # Express app, core contracts/outgoing/partners/users routes, static SPA
│   ├── db.js                         # SQLite schema (15 tables), migrations, triggers, seeds, number/partner helpers
│   ├── auth.js                       # JWT sign/verify (24h, token_version check), download ticket auth, RBAC
│   ├── downloadTicket.js             # Scope- & target-bound short-lived download tickets
│   ├── rateLimit.js                  # Fixed-window API rate limiter & failure lockout tracker
│   ├── hardening.js                  # Security headers, /api limiter, auth/users/employees guards, route module loader
│   ├── httpsServer.js                # Optional HTTPS listener (port 3443) with env/file PFX passphrase resolution
│   ├── reports.js                    # Executive & operational reports + Excel export
│   ├── backup.js                     # VACUUM INTO backup, incremental file mirror, atomic restore, daily scheduler
│   ├── notifier.js                   # Proactive Telegram / LINE Messaging notifications
│   ├── importContracts.js            # Thai filename parser, SHA-256 & PDF page counter for สัญญาจริง\ & bulk-upload
│   ├── pdfExtractor.js               # Text extraction & regex metadata parser
│   ├── contractScanner.js            # Tesseract OCR section detector & pdf-lib PDF splitter
│   ├── checklist.js                  # Contract document completeness evaluator
│   ├── aiClient.js                   # Ollama LLM/Vision/Embedding & Whisper client
│   ├── routes\                       # Shared auth, storage, admin & export routes
│   └── features\
│       ├── doc\
│       │   ├── routes\               # Incoming correspondence & outgoing security routes
│       │   └── contractAiReview.js   # Read-only Local AI review of contract records and schedules
│       ├── sale\
│       │   ├── routes\               # Sales, purchasing, inventory, accounting & tax routes
│       │   └── saleAiFollowUp.js     # Local AI quotation follow-up drafts (no send or document mutation)
│       └── egp\
│           ├── routes\               # e-GP watchlists, announcements & sync API
│           ├── egpRssService.js      # e-GP RSS sync and processing
│           └── egpOpportunityTriage.js # Local AI preliminary opportunity matching
└── client\
    └── src\
        ├── api.js                    # Fetch wrapper with Bearer token, fresh-token save on password change, ticket URLs
        ├── App.jsx                   # Collapsible sidebar shell, forced password change, route switcher
        ├── components\               # Shared UI: partner picker, pagination, Thai inputs, PDF viewer, signature pad
        ├── pages\                    # Shared app pages: LoginPage and UsersSettingsPage
        └── features\
            ├── doc\                  # Document registry, contracts, approvals, reports & shared doc UI
            ├── sale\                 # Sales, products, purchasing, inventory, tax & accounting UI
            └── egp\                  # e-GP feed and related UI
```

---

## 4. Database Schema (SQLite 3 — 15 Tables)

```mermaid
erDiagram
    users ||--o{ outgoing_documents : creates
    users ||--o{ contracts : creates
    users ||--o{ activity_logs : performs
    users ||--o| employees : "linked signatory"
    partners ||--o{ partner_contacts : has
    partners ||--o{ partner_aliases : has
    partners ||--o{ contracts : "partner_id FK"
    employees ||--o{ outgoing_documents : "creator_employee_id"
    employees ||--o{ outgoing_documents : "approver_employee_id"
    contracts ||--o{ outgoing_documents : "reference_contract_id"
    contracts ||--o{ incoming_documents : "reference_contract_id"
    contracts ||--o{ contract_attachments : has
    contracts ||--o{ contract_installments : has
    contracts ||--o{ contract_embeddings : "RAG chunks"
```

1. **`users`** — Login accounts, RBAC (`admin` | `staff`), `must_change_password`, `approval_pin_hash`, `token_version` (auto-incremented by `trg_users_revoke_tokens` trigger on changes to `password_hash`, `is_active`, or `role`).
2. **`employees`** — Document creators, authorized signatories, digital `signature_data`, optional `user_id` link.
3. **`partners`** — Pure partner/customer master directory (`partner_code` `GOV-XXXX`/`PRV-XXXX`, `sector` `government`|`private`, `org_type`, `partner_role` `customer`|`vendor`|`both`, `name`, `short_name`, `tax_id`, `branch_code`, `dept_code` e-GP, address, credit terms, bank info, primary contact).
4. **`partner_contacts`** — Multiple secondary contacts per partner (`ON DELETE CASCADE`).
5. **`partner_aliases`** — Canonical spelling aliases created automatically when merging duplicate partners (`trg_contracts_link_partner_ins` / `upd` resolve `contracts.agency` to `partners.id` via name, `short_name`, or `partner_aliases`).
6. **`outgoing_categories`** — 2-letter uppercase sub-codes (`OF`, `QT`, `DL`, `WR`, `IV`, `EX`, `GN`) for outgoing numbering.
7. **`outgoing_documents`** — Outgoing correspondence (`PPIT-XX0001`), digital approval snapshot, `approval_hash`, `approved_ip`/`approved_user_agent`, `reference_incoming_id`, immutable Void fields.
8. **`incoming_documents`** — Incoming correspondence (`PPIT-RC0001`), sender org/doc no, linked contract, assignment, file attachment.
9. **`contracts`** — Master contracts (`ref_no`, `contract_no`, `partner_id` FK, values, dates, guarantee tracking, payment status, `file_hash`, `page_count`, `checklist_json`, `ocr_text`).
10. **`contract_attachments`** — Multi-file attachments per contract (`ON DELETE CASCADE`).
11. **`contract_installments`** — Payment/rental schedule (`ON DELETE CASCADE`).
12. **`contract_embeddings`** — Vector embeddings for AI semantic search (`ON DELETE CASCADE`).
13. **`settings`** — Key-value organization, print layout (`doc_form_config`), backup, notification, and AI settings.
14. **`activity_logs`** — Immutable audit trail with `client_ip` and `user_agent`.

---

## 5. Security Controls

- **Proxy & Client IP Accuracy:** `app.set('trust proxy', process.env.PPIT_TRUST_PROXY || 'loopback')` trusts local Nginx / reverse proxies so rate limiters and audit logs use the real client IP without allowing external `X-Forwarded-For` spoofing.
- **Rate Limiting & Brute-Force Protection:** Global `/api` fixed-window limiter (`PPIT_API_RATE_LIMIT`, default 900 req/min/IP); login lockout after 5 failed attempts per `(ip, username)` or 25 failed attempts per `ip` (15-minute lock); public `/api/public/verify` limited to 30 req / 10 min / IP.
- **Token Lifecycle & Instant Revocation:** JWT TTL defaults to `24h` (`PPIT_TOKEN_TTL`), embedding `tv` (`token_version`). SQLite trigger `trg_users_revoke_tokens` increments `token_version` whenever password, role, or active status changes; `authenticate` verifies both DB `is_active` and matching `token_version`. `POST /api/auth/change-password` returns a fresh token to keep the active session logged in while invalidating older sessions.
- **Transport & Secret Management:** Optional HTTPS listener reads PFX passphrase from `PPIT_PFX_PASSPHRASE` env var or `data/ssl/pfx.pass` (falling back with a warning only for legacy setups). Deploy credentials reside in gitignored `.deploy.env` or environment variables.
- **File & Path Safety:** `/api/files` normalizes paths and checks exact root or `root + path.sep` boundaries for `สัญญาจริง/` and `uploads/`. All file/export downloads use scope- and target-bound short-lived tickets (`downloadTicket.js`).
- **Safe Isolated Testing:** `npm test` launches `tests/run-isolated.js` with a temporary `PPIT_DATA_DIR` on an ephemeral localhost port; `tests/api.test.js` refuses to run unless `PPIT_TEST_ISOLATED=1`.

---

## 6. REST API Summary (Highlights)

| Module | Key Endpoints | Auth / Role |
| :--- | :--- | :--- |
| **Public** | `GET /api/public/brand`, `GET /api/public/verify` | Public (verify rate-limited) |
| **Auth** | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/file-ticket`, `POST /api/auth/download-ticket` | Public / Auth |
| **Incoming Docs** | `GET /api/incoming/next-number`, `GET/POST/PUT/DELETE /api/incoming*` | Auth (Delete = Admin) |
| **Outgoing & Approvals** | `GET/POST/PUT /api/outgoing*`, `PATCH /api/outgoing/:id/delivery-status`, `POST /api/outgoing/:id/{request-approval,approve,reject,void,revoke-approval}`, `GET /api/approvals/pending`, `GET/PUT /api/auth/approval-pin` | Auth (Revoke = Admin) |
| **Contracts** | `GET/POST/PUT/DELETE /api/contracts*`, `POST /api/contracts/bulk-upload`, `POST /api/contracts/import-folder`, `POST /api/contracts/rescan-folder`, `POST /api/contracts/:id/ai-review`, Excel template/import, OCR & AI scan, checklist | Auth (`ai-review` = `page_contracts`; Delete = Admin) |
| **PPIT Sale** | `GET/POST /api/sale/documents*`, `POST /api/sale/documents/:id/ai-follow-up-draft` | Auth (`ai-follow-up-draft` = `can_write_sale`) |
| **Partners** | `GET /api/partners/summary`, `GET /api/partners/next-code`, `GET /api/partners/duplicates`, `GET/POST/PUT/DELETE /api/partners*`, `POST /api/partners/:id/merge`, `POST /api/partners/sync-from-contracts` | Auth (Delete/Merge = Admin) |
| **Reports & Exports** | `GET /api/dashboard`, `GET /api/alerts`, `GET /api/reports/*`, `GET /api/export/:type`, `GET /api/admin/export-audit-logs` | Auth / Admin |
| **Admin Ops & AI** | Users, Employees, Settings, Backup/Restore, Telegram/LINE Notify, Ollama/Whisper AI settings & chat | Admin / Auth |

---

## 7. Remaining Improvements / Future Roadmap

1. **Token Blacklist Persistence / Refresh Flow:** Currently rate-limit counters live in-memory (reset on service restart); moving counters to SQLite or adding short access + refresh tokens would survive restarts.
2. **PFX Certificate Rotation:** Replace the legacy default PFX passphrase on Production with a generated secret in `PPIT_PFX_PASSPHRASE` / `/opt/ppit-doc/data/ssl/pfx.pass` (or let Let's Encrypt / CA-signed cert handle TLS on Nginx if a public domain is bound).
3. **Sync Policy Between Dev & Production:** Maintain Windows (`c:\ppit-doc`) strictly for development and isolated testing (`npm test`), deploying code changes via `npm run deploy` while keeping Production SQLite/uploads as the single source of truth.
