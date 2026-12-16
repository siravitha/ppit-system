const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const registerHardening = require('./hardening');
const { registerMasterOptionsRoutes } = require('./masterOptions');
const backupService = require('./backup');
const notifierService = require('./notifier');
const egpRssService = require('../ppit-egp/server/egpRssService');
const aiClient = require('./aiClient');
const { lookupByPostalCode } = require('./thaiAddress');
const { lookupDbdByTaxId, normalizeTaxIdDigits } = require('./dbdLookup');
const { lookupRdVatBranches, hasMultipleRdBranches } = require('./rdVatLookup');
const { computeFileSha256 } = require('./pdfExtractor');

const {
  db,
  DB_PATH,
  WORKSPACE_DB_DIR,
  initDatabase,
  logActivity,
  getSetting,
  setSetting,
  generateNextOutgoingNumber,
  generateNextContractRefNo,
  contractRefSortExpr,
  normalizeContractRefCodes,
  generateNextPartnerCode,
  syncPartnersFromContracts,
  resolveValidPartnerId,
  findPartnerIdByName,
  findDuplicatePartners,
  mergePartners
} = require('./db');
const { snapshotWorkspaceDatabase } = require('./workspaceDatabases');
const { workspacePorts, workspaceEntry } = require('./workspaceEntry');
const { hubOrigin, isHubRequest, readHubCookie, verifyCookieOrigin, requireHubLogin } = require('./hubSession');
const { signToken, authenticate, authenticateDownload, requireAdmin, requirePermission } = require('./auth');
const { WORKSPACE_PERMISSION_KEYS, isValidRole, parsePermissionOverrides, resolvePermissions, sanitizePermissionOverrides } = require('./permissions');
const { importFromSourceFolder, parseContractFilename, readPdfPageCount } = require('./importContracts');

const ROOT_DIR = path.join(__dirname, '..');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const OUTGOING_UPLOAD_DIR = path.join(UPLOADS_DIR, 'outgoing');
const CONTRACT_UPLOAD_DIR = path.join(UPLOADS_DIR, 'contracts');
const CLIENT_DIST_DIR = path.join(ROOT_DIR, 'client', 'dist');
const WORKSPACE_PORTS = process.env.PPIT_WORKSPACE_PORTS === '1'
  ? workspacePorts
  : new Map();

for (const dir of [UPLOADS_DIR, OUTGOING_UPLOAD_DIR, CONTRACT_UPLOAD_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Initialize DB and auto-import existing PDFs on first run if contracts table is empty
initDatabase();
const existingContracts = db.prepare(`SELECT COUNT(*) AS cnt FROM contracts`).get().cnt;
if (existingContracts === 0) {
  const importRes = importFromSourceFolder();
  console.log(`[Init] Auto-imported ${importRes.imported} contracts from สัญญาจริง/`);
  const partnerRes = syncPartnersFromContracts(null);
  console.log(`[Init] Created ${partnerRes.created} partners from imported contracts`);
}

// Configure Multer with UTF-8 filename preservation
function makeUploader(destDir) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, destDir),
    filename: (req, file, cb) => {
      // Fix latin1-decoded UTF-8 filename from multipart headers
      const originalUtf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const ext = path.extname(originalUtf8);
      const base = path
        .basename(originalUtf8, ext)
        .replace(/[<>:"/\\|?*]/g, '_')
        .slice(0, 80);
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e4)}`;
      cb(null, `${unique}_${base}${ext}`);
    }
  });
  return multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 } // 50 MB max
  });
}

const uploadOutgoing = makeUploader(OUTGOING_UPLOAD_DIR);
const uploadContract = makeUploader(CONTRACT_UPLOAD_DIR);

const app = express();
// Behind nginx / reverse proxy (e.g. https://183.89.207.216:3443) on the same host, trust only loopback proxies so that
// req.ip is the real client address (needed for rate limits + audit log) and cannot be spoofed
// by external clients sending their own X-Forwarded-For. Override with PPIT_TRUST_PROXY.
app.set('trust proxy', process.env.PPIT_TRUST_PROXY || 'loopback');
app.use(express.json({ limit: '10mb' }));
app.use(verifyCookieOrigin);
app.post(['/api/auth/login', '/api/auth/login-card', '/api/auth/passkeys/login/options',
  '/api/auth/passkeys/login/verify'], requireHubLogin);
registerHardening(app);
registerMasterOptionsRoutes(app);

// Helper: compute days remaining from today (local YYYY-MM-DD)
function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

// =========================
// AUTH ROUTES
// =========================
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  }
  const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username.trim());
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }
  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }
  const token = signToken(user);
  logActivity(user, 'LOGIN', 'auth', user.id, 'เข้าสู่ระบบ');
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      department: user.department
    }
  });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  const user = db
    .prepare(`SELECT id, username, full_name, role, department, is_active, created_at FROM users WHERE id = ?`)
    .get(req.user.id);
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'บัญชีถูกระงับหรือไม่พบผู้ใช้งาน' });
  }
  res.json({ user });
});

app.post('/api/auth/change-password', authenticate, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password || new_password.length < 4) {
    return res.status(400).json({ error: 'กรุณากรอกรหัสผ่านเดิมและรหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)' });
  }
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
  if (!bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
  }
  const hash = bcrypt.hashSync(new_password, 10);
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hash, req.user.id);
  logActivity(req.user, 'CHANGE_PASSWORD', 'users', req.user.id, 'เปลี่ยนรหัสผ่าน');
  res.json({ ok: true });
});

// =========================
// SECURE FILE VIEWING / DOWNLOADING
// =========================
app.get('/api/files', authenticateDownload('file'), (req, res) => {
  const relPath = req.query.path;
  if (!relPath || typeof relPath !== 'string') {
    return res.status(400).json({ error: 'ไม่พบเส้นทางไฟล์' });
  }
  const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const allowedRoots = [path.join(ROOT_DIR, 'สัญญาจริง'), UPLOADS_DIR];
  const fullPath = path.resolve(ROOT_DIR, normalized);

  const isAllowed = allowedRoots.some((root) => {
    const r = path.resolve(root);
    return fullPath === r || fullPath.startsWith(r + path.sep);
  });
  if (!isAllowed || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'ไม่พบไฟล์เอกสารที่ระบุ' });
  }

  const relative = path.relative(ROOT_DIR, fullPath).split(path.sep);
  const saleAttachment = relative[0].toLowerCase() === 'uploads' &&
    ['expenses', 'products'].includes(relative[1]?.toLowerCase());
  const allowedPages = {
    expenses: ['page_finance', 'page_purchasing', 'page_accounting'],
    products: ['page_products'],
    incoming: ['page_incoming'],
    outgoing: ['page_outgoing'],
    contracts: ['page_contracts']
  };
  const pages = allowedPages[relative[1]?.toLowerCase()] || allowedPages.contracts;
  if (!req.user.permissions[saleAttachment ? 'workspace_sale' : 'workspace_doc'] ||
      !pages.some((permission) => req.user.permissions[permission])) {
    return res.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์เข้าถึงไฟล์ในระบบนี้' });
  }

  if (req.query.download === '1') {
    return res.download(fullPath, path.basename(fullPath));
  }
  res.sendFile(fullPath);
});

function computeAlerts(alertDays, includeAll = false) {
  const activeContracts = db
    .prepare(`SELECT * FROM contracts WHERE status NOT IN ('เสร็จสิ้น', 'ยกเลิก')`)
    .all();

  const alerts = [];
  for (const c of activeContracts) {
    const checks = [
      { field: 'delivery_date', label: 'ครบกำหนดส่งมอบ', date: c.delivery_date },
      { field: 'end_date', label: 'วันสิ้นสุดสัญญา', date: c.end_date },
      { field: 'warranty_end_date', label: 'วันสิ้นสุดรับประกัน', date: c.warranty_end_date }
    ];
    for (const chk of checks) {
      if (!chk.date) continue;
      // Skip delivery alert if already delivered
      if (chk.field === 'delivery_date' && c.actual_delivery_date) continue;
      const diff = daysUntil(chk.date);
      if (diff !== null && (includeAll || diff <= alertDays)) {
        alerts.push({
          contract_id: c.id,
          ref_no: c.ref_no,
          contract_no: c.contract_no,
          agency: c.agency,
          contract_type: c.contract_type,
          status: c.status,
          alert_type: chk.field,
          alert_label: chk.label,
          due_date: chk.date,
          days_remaining: diff,
          severity: diff < 0 ? 'overdue' : diff <= 7 ? 'urgent' : diff <= alertDays ? 'upcoming' : 'normal'
        });
      }
    }

    // Guarantee return reminder when warranty ends and guarantee is still held
    if (c.guarantee_status === 'วางค้ำอยู่' && c.warranty_end_date) {
      const diff = daysUntil(c.warranty_end_date);
      if (diff !== null && (includeAll || diff <= alertDays)) {
        alerts.push({
          contract_id: c.id,
          ref_no: c.ref_no,
          contract_no: c.contract_no,
          agency: c.agency,
          contract_type: c.contract_type,
          status: c.status,
          alert_type: 'guarantee_return',
          alert_label: `ขอคืนหลักประกัน (${c.guarantee_type})`,
          due_date: c.warranty_end_date,
          days_remaining: diff,
          severity: diff < 0 ? 'overdue' : diff <= 7 ? 'urgent' : diff <= alertDays ? 'upcoming' : 'normal'
        });
      }
    }
  }

  // Upcoming / overdue unpaid installments
  const unpaidInstallments = db
    .prepare(
      `SELECT i.*, c.ref_no, c.contract_no, c.agency, c.contract_type, c.status AS contract_status
       FROM contract_installments i
       JOIN contracts c ON i.contract_id = c.id
       WHERE i.status != 'รับเงินแล้ว' AND i.due_date != '' AND c.status != 'ยกเลิก'`
    )
    .all();

  for (const inst of unpaidInstallments) {
    const diff = daysUntil(inst.due_date);
    if (diff !== null && (includeAll || diff <= alertDays)) {
      alerts.push({
        contract_id: inst.contract_id,
        ref_no: inst.ref_no,
        contract_no: inst.contract_no,
        agency: inst.agency,
        contract_type: inst.contract_type,
        status: inst.contract_status,
        alert_type: `installment_${inst.id}`,
        alert_label: `ครบกำหนดงวดที่ ${inst.installment_no} (${inst.title})`,
        due_date: inst.due_date,
        days_remaining: diff,
        severity: diff < 0 ? 'overdue' : diff <= 7 ? 'urgent' : diff <= alertDays ? 'upcoming' : 'normal'
      });
    }
  }

  alerts.sort((a, b) => a.days_remaining - b.days_remaining);
  return alerts;
}

// =========================
// DASHBOARD & ALERTS
// =========================
app.get('/api/dashboard', authenticate, (req, res) => {
  const alertDays = parseInt(getSetting('alert_days_before', '30'), 10) || 30;

  const totalOutgoing = db.prepare(`SELECT COUNT(*) AS cnt FROM outgoing_documents`).get().cnt;
  const totalContracts = db.prepare(`SELECT COUNT(*) AS cnt FROM contracts`).get().cnt;
  const totalContractValue =
    db.prepare(`SELECT COALESCE(SUM(contract_value), 0) AS total FROM contracts WHERE status != 'ยกเลิก'`).get().total || 0;
  const heldGuaranteeCount =
    db.prepare(`SELECT COUNT(*) AS cnt FROM contracts WHERE guarantee_status = 'วางค้ำอยู่'`).get().cnt || 0;
  const heldGuaranteeValue =
    db.prepare(`SELECT COALESCE(SUM(guarantee_amount), 0) AS total FROM contracts WHERE guarantee_status = 'วางค้ำอยู่'`).get().total || 0;

  const outgoingByStatus = db
    .prepare(`SELECT status, COUNT(*) AS count FROM outgoing_documents GROUP BY status`)
    .all();

  const contractsByStatus = db
    .prepare(`SELECT status, COUNT(*) AS count FROM contracts GROUP BY status`)
    .all();

  const contractsByType = db
    .prepare(`SELECT contract_type AS name, COUNT(*) AS count FROM contracts GROUP BY contract_type ORDER BY count DESC LIMIT 8`)
    .all();

  const contractsByYear = db
    .prepare(
      `SELECT CASE WHEN budget_year = '' OR budget_year IS NULL THEN 'ไม่ระบุ' ELSE budget_year END AS year,
              COUNT(*) AS count, COALESCE(SUM(contract_value), 0) AS total_value
       FROM contracts
       GROUP BY year
       ORDER BY year DESC`
    )
    .all();

  const topAgencies = db
    .prepare(`SELECT agency AS name, COUNT(*) AS count FROM contracts GROUP BY agency ORDER BY count DESC LIMIT 8`)
    .all();

  const alerts = computeAlerts(alertDays, false);

  const recentOutgoing = db
    .prepare(`SELECT * FROM outgoing_documents ORDER BY id DESC LIMIT 5`)
    .all();
  const recentContracts = db
    .prepare(`SELECT * FROM contracts ORDER BY id DESC LIMIT 5`)
    .all();
  const recentLogs = db
    .prepare(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 10`)
    .all();

  const canViewValues = Boolean(req.user?.permissions?.view_contract_values);
  const safeContractsByYear = canViewValues
    ? contractsByYear
    : contractsByYear.map((y) => ({ ...y, total_value: null }));
  const safeRecentContracts = canViewValues
    ? recentContracts
    : recentContracts.map((c) => ({ ...c, contract_value: null, guarantee_amount: null }));

  res.json({
    summary: {
      totalOutgoing,
      totalContracts,
      totalContractValue: canViewValues ? totalContractValue : null,
      heldGuaranteeCount,
      heldGuaranteeValue: canViewValues ? heldGuaranteeValue : null,
      alertCount: alerts.length,
      overdueCount: alerts.filter((a) => a.severity === 'overdue').length,
      alertDays
    },
    outgoingByStatus,
    contractsByStatus,
    contractsByType,
    contractsByYear: safeContractsByYear,
    topAgencies,
    alerts,
    recentOutgoing,
    recentContracts: safeRecentContracts,
    recentLogs
  });
});

app.get('/api/alerts', authenticate, (req, res) => {
  const daysParam = parseInt(req.query.days, 10);
  const alertDays = !Number.isNaN(daysParam) ? daysParam : parseInt(getSetting('alert_days_before', '30'), 10) || 30;
  const includeAll = req.query.all === '1';
  const alerts = computeAlerts(alertDays, includeAll);
  res.json({ alerts, alertDays });
});

// =========================
// OUTGOING CATEGORIES (2-LETTER SUB-CODES)
// =========================
app.get('/api/outgoing-categories', authenticate, (req, res) => {
  const onlyActive = req.query.active === '1';
  const rows = db
    .prepare(
      onlyActive
        ? `SELECT * FROM outgoing_categories WHERE is_active = 1 ORDER BY id ASC`
        : `SELECT * FROM outgoing_categories ORDER BY id ASC`
    )
    .all();

  const data = rows.map((r) => ({
    ...r,
    next_doc_number: generateNextOutgoingNumber(r.code)
  }));
  res.json({ data });
});

app.post('/api/outgoing-categories', authenticate, requireAdmin, (req, res) => {
  const { code = '', name = '', next_seq = 1 } = req.body || {};
  const cleanCode = String(code).trim().toUpperCase();
  const cleanName = String(name).trim();
  const startSeq = Math.max(1, parseInt(next_seq, 10) || 1);

  if (!/^[A-Z]{2}$/.test(cleanCode)) {
    return res.status(400).json({ error: 'อักษรย่อต้องเป็นภาษาอังกฤษ 2 ตัวเท่านั้น (เช่น OF, QT, HR)' });
  }
  if (!cleanName) {
    return res.status(400).json({ error: 'กรุณาระบุชื่อหัวข้อ/ประเภทหนังสือ' });
  }

  try {
    const result = db
      .prepare(`INSERT INTO outgoing_categories (code, name, next_seq) VALUES (?, ?, ?)`)
      .run(cleanCode, cleanName, startSeq);
    const created = db.prepare(`SELECT * FROM outgoing_categories WHERE id = ?`).get(Number(result.lastInsertRowid));
    logActivity(req.user, 'CREATE', 'outgoing_categories', created.id, `เพิ่มหมวดหนังสือ [${created.code}] ${created.name}`);
    res.status(201).json({
      data: { ...created, next_doc_number: generateNextOutgoingNumber(created.code) }
    });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: `อักษรย่อ "${cleanCode}" มีอยู่ในระบบแล้ว` });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/outgoing-categories/:id', authenticate, requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM outgoing_categories WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบหมวดหมู่หนังสือ' });

  const { code, name, next_seq, is_active } = req.body || {};
  const cleanCode = code !== undefined ? String(code).trim().toUpperCase() : existing.code;
  const cleanName = name !== undefined ? String(name).trim() : existing.name;
  const startSeq = next_seq !== undefined ? Math.max(1, parseInt(next_seq, 10) || 1) : existing.next_seq;
  const activeFlag = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

  if (!/^[A-Z]{2}$/.test(cleanCode)) {
    return res.status(400).json({ error: 'อักษรย่อต้องเป็นภาษาอังกฤษ 2 ตัวเท่านั้น (เช่น OF, QT, HR)' });
  }
  if (!cleanName) {
    return res.status(400).json({ error: 'กรุณาระบุชื่อหัวข้อ/ประเภทหนังสือ' });
  }

  try {
    db.prepare(`UPDATE outgoing_categories SET code = ?, name = ?, next_seq = ?, is_active = ? WHERE id = ?`).run(
      cleanCode,
      cleanName,
      startSeq,
      activeFlag,
      id
    );
    const updated = db.prepare(`SELECT * FROM outgoing_categories WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'outgoing_categories', id, `แก้ไขหมวดหนังสือ [${updated.code}] ${updated.name}`);
    res.json({
      data: { ...updated, next_doc_number: generateNextOutgoingNumber(updated.code) }
    });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: `อักษรย่อ "${cleanCode}" ซ้ำกับรายการอื่น` });
    }
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/outgoing-categories/:id', authenticate, requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM outgoing_categories WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบหมวดหมู่หนังสือ' });
  db.prepare(`DELETE FROM outgoing_categories WHERE id = ?`).run(id);
  logActivity(req.user, 'DELETE', 'outgoing_categories', id, `ลบหมวดหนังสือ [${existing.code}] ${existing.name}`);
  res.json({ ok: true });
});

// =========================
// OUTGOING DOCUMENTS ROUTES
// =========================
app.get('/api/outgoing/next-number', authenticate, (req, res) => {
  const codeOrName = req.query.code || req.query.category || '';
  res.json({ doc_number: generateNextOutgoingNumber(codeOrName) });
});

app.get('/api/outgoing', authenticate, (req, res) => {
  const { q = '', status = '', category = '', year = '', approval_status = '' } = req.query;
  let sql = `
    SELECT o.*,
           c.contract_no AS ref_contract_no,
           c.agency AS ref_contract_agency,
           COALESCE(o.partner_id, c.partner_id) AS resolved_partner_id,
           p.partner_code AS partner_code,
           p.name AS partner_name,
           p.sector AS partner_sector,
           p.address AS partner_address,
           p.address_line AS partner_address_line,
           p.address_no AS partner_address_no,
           p.address_building AS partner_address_building,
           p.address_moo AS partner_address_moo,
           p.address_soi AS partner_address_soi,
           p.address_road AS partner_address_road,
           p.address_subdistrict AS partner_address_subdistrict,
           p.address_district AS partner_address_district,
           p.province AS partner_province,
           p.postal_code AS partner_postal_code,
           p.phone AS partner_phone,
           p.contact_name AS partner_contact_name,
           p.contact_position AS partner_contact_position,
           p.contact_phone AS partner_contact_phone,
           p.tax_id AS partner_tax_id,
           ec.full_name AS creator_name,
           ec.position AS creator_position,
           ea.full_name AS approver_name,
           ea.position AS approver_position,
           ea.signature_data AS approver_signature
    FROM outgoing_documents o
    LEFT JOIN contracts c ON o.reference_contract_id = c.id
    LEFT JOIN partners p ON COALESCE(o.partner_id, c.partner_id) = p.id
    LEFT JOIN employees ec ON o.creator_employee_id = ec.id
    LEFT JOIN employees ea ON o.approver_employee_id = ea.id
    WHERE 1=1
  `;
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    sql += ` AND (o.doc_number LIKE ? OR o.subject LIKE ? OR o.recipient LIKE ? OR o.sender_name LIKE ? OR o.notes LIKE ? OR ec.full_name LIKE ? OR ea.full_name LIKE ? OR COALESCE(p.name,'') LIKE ? OR COALESCE(p.partner_code,'') LIKE ?)`;
    params.push(like, like, like, like, like, like, like, like, like);
  }
  if (status) {
    sql += ` AND o.status = ?`;
    params.push(status);
  }
  if (approval_status) {
    sql += ` AND o.approval_status = ?`;
    params.push(approval_status);
  }
  if (category) {
    sql += ` AND o.category = ?`;
    params.push(category);
  }
  if (year) {
    const yrNum = parseInt(year, 10);
    const christianYear = yrNum > 2400 ? String(yrNum - 543) : String(yrNum);
    sql += ` AND o.doc_date LIKE ?`;
    params.push(`${christianYear}-%`);
  }

  if (req.query.page !== undefined) {
    const p = Math.max(1, parseInt(req.query.page, 10) || 1);
    const l = Math.min(200, Math.max(10, parseInt(req.query.limit, 10) || 50));
    const countSql = sql.replace(/SELECT o\.\*[\s\S]*?FROM outgoing_documents o/, 'SELECT COUNT(*) AS cnt FROM outgoing_documents o');
    const total = db.prepare(countSql).get(...params).cnt;
    const rows = db.prepare(`${sql} ORDER BY o.id DESC LIMIT ? OFFSET ?`).all(...params, l, (p - 1) * l);
    return res.json({ data: rows, pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) } });
  }

  sql += ` ORDER BY o.id DESC`;
  const rows = db.prepare(sql).all(...params);
  res.json({ data: rows });
});

app.post('/api/outgoing', authenticate, uploadOutgoing.single('file'), (req, res) => {
  try {
    const body = req.body || {};
    const category = (body.category || 'หนังสือราชการ').trim();
    const docDate = (body.doc_date || '').trim() || new Date().toISOString().slice(0, 10);
    const subject = (body.subject || '').trim();
    const recipient = (body.recipient || '').trim();
    const senderName = (body.sender_name || req.user.full_name || '').trim();
    const referenceContractId = body.reference_contract_id ? parseInt(body.reference_contract_id, 10) : null;
    const referenceIncomingId = body.reference_incoming_id ? parseInt(body.reference_incoming_id, 10) : null;
    let partnerId = resolveValidPartnerId(body.partner_id);
    if (!partnerId && referenceContractId) {
      partnerId = db.prepare(`SELECT partner_id FROM contracts WHERE id = ?`).get(referenceContractId)?.partner_id || null;
    }
    if (!partnerId && referenceIncomingId) {
      partnerId = db.prepare(`SELECT partner_id FROM incoming_documents WHERE id = ?`).get(referenceIncomingId)?.partner_id || null;
    }
    if (!partnerId) {
      partnerId = findPartnerIdByName(recipient);
    }
    const status = (body.status || 'รอส่ง').trim();
    const notes = (body.notes || '').trim();
    const bodyContent = (body.body_content || '').trim();
    const attachmentsText = (body.attachments_text || '').trim();
    const creatorEmployeeId = body.creator_employee_id ? parseInt(body.creator_employee_id, 10) : null;
    const approverEmployeeId = body.approver_employee_id ? parseInt(body.approver_employee_id, 10) : null;
    const approvalStatus = (body.approval_status || (approverEmployeeId ? 'รออนุมัติ' : 'ร่าง')).trim();

    if (!subject || !recipient) {
      return res.status(400).json({ error: 'กรุณากรอกเรื่องและผู้รับเอกสาร' });
    }

    let filePath = '';
    let fileName = '';
    if (req.file) {
      filePath = `uploads/outgoing/${req.file.filename}`;
      fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    }

    let created;
    db.exec('BEGIN IMMEDIATE');
    try {
      const docNumber = (body.doc_number || '').trim() || generateNextOutgoingNumber(body.category_code || category);
      const result = db
        .prepare(
          `INSERT INTO outgoing_documents
           (doc_number, doc_date, category, subject, recipient, sender_name, reference_contract_id, reference_incoming_id, partner_id, status, notes,
            body_content, attachments_text, creator_employee_id, approver_employee_id, approval_status, file_path, file_name, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          docNumber,
          docDate,
          category,
          subject,
          recipient,
          senderName,
          referenceContractId || null,
          referenceIncomingId || null,
          partnerId || null,
          status,
          notes,
          bodyContent,
          attachmentsText,
          creatorEmployeeId || null,
          approverEmployeeId || null,
          approvalStatus,
          filePath,
          fileName,
          req.user.id
        );

      if (body.mark_guarantee_requested === '1' && referenceContractId) {
        db.prepare(`UPDATE contracts SET guarantee_status = 'ทำเรื่องขอคืนแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ? AND guarantee_status = 'วางค้ำอยู่'`).run(
          referenceContractId
        );
      }
      if (referenceIncomingId) {
        db.prepare(`UPDATE incoming_documents SET status = 'ตอบกลับแล้ว', updated_at = datetime('now', 'localtime') WHERE id = ?`).run(
          referenceIncomingId
        );
      }

      created = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(Number(result.lastInsertRowid));
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    logActivity(req.user, 'CREATE', 'outgoing', created.id, `สร้างเอกสารออก ${created.doc_number}: ${created.subject}`, req);
    res.status(201).json({ data: created });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'เลขที่เอกสารนี้มีอยู่ในระบบแล้ว' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/outgoing/:id', authenticate, uploadOutgoing.single('file'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบเอกสารออกที่ต้องการแก้ไข' });

    const body = req.body || {};
    const docNumber = (body.doc_number || existing.doc_number).trim();
    const docDate = (body.doc_date || existing.doc_date).trim();
    const category = (body.category || existing.category).trim();
    const subject = (body.subject ?? existing.subject).trim();
    const recipient = (body.recipient ?? existing.recipient).trim();
    const senderName = (body.sender_name ?? existing.sender_name).trim();
    const referenceContractId =
      body.reference_contract_id === '' || body.reference_contract_id === 'null'
        ? null
        : body.reference_contract_id
        ? parseInt(body.reference_contract_id, 10)
        : existing.reference_contract_id;
    const status = (body.status || existing.status).trim();
    const notes = (body.notes ?? existing.notes).trim();
    const bodyContent = (body.body_content ?? existing.body_content ?? '').trim();
    const attachmentsText = (body.attachments_text ?? existing.attachments_text ?? '').trim();
    const creatorEmployeeId =
      body.creator_employee_id === '' || body.creator_employee_id === 'null'
        ? null
        : body.creator_employee_id
        ? parseInt(body.creator_employee_id, 10)
        : existing.creator_employee_id;
    const approverEmployeeId =
      body.approver_employee_id === '' || body.approver_employee_id === 'null'
        ? null
        : body.approver_employee_id
        ? parseInt(body.approver_employee_id, 10)
        : existing.approver_employee_id;
    const approvalStatus = (body.approval_status ?? existing.approval_status ?? 'รออนุมัติ').trim();
    const partnerId =
      body.partner_id === '' || body.partner_id === null || body.partner_id === 'null'
        ? null
        : body.partner_id !== undefined
        ? resolveValidPartnerId(body.partner_id)
        : existing.partner_id || findPartnerIdByName(recipient);

    let filePath = existing.file_path;
    let fileName = existing.file_name;
    if (req.file) {
      filePath = `uploads/outgoing/${req.file.filename}`;
      fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    }

    db.prepare(
      `UPDATE outgoing_documents
       SET doc_number = ?, doc_date = ?, category = ?, subject = ?, recipient = ?,
           sender_name = ?, reference_contract_id = ?, partner_id = ?, status = ?, notes = ?,
           body_content = ?, attachments_text = ?, creator_employee_id = ?, approver_employee_id = ?, approval_status = ?,
           file_path = ?, file_name = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      docNumber,
      docDate,
      category,
      subject,
      recipient,
      senderName,
      referenceContractId,
      partnerId,
      status,
      notes,
      bodyContent,
      attachmentsText,
      creatorEmployeeId,
      approverEmployeeId,
      approvalStatus,
      filePath,
      fileName,
      id
    );

    const updated = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'outgoing', id, `แก้ไขเอกสารออก ${updated.doc_number}`);
    res.json({ data: updated });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'เลขที่เอกสารซ้ำกับรายการอื่น' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Digital Sign & Approve Outgoing Document
app.post('/api/outgoing/:id/approve', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const doc = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(id);
  if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });

  const approverId = req.body?.approver_employee_id
    ? parseInt(req.body.approver_employee_id, 10)
    : doc.approver_employee_id;

  if (!approverId) {
    return res.status(400).json({ error: 'กรุณาระบุผู้อนุมัติ / ผู้มีอำนาจลงนามก่อนลงนามดิจิทัล' });
  }

  const approver = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(approverId);
  if (!approver) return res.status(404).json({ error: 'ไม่พบข้อมูลผู้อนุมัติในทะเบียนพนักงาน' });

  const signatureToUse = (req.body?.signature_override || approver.signature_data || '').trim();
  if (!signatureToUse) {
    return res.status(400).json({
      error: `ยังไม่มีลายเซ็นดิจิทัลของ "${approver.full_name}" กรุณาเพิ่มลายเซ็นในหน้าทะเบียนพนักงาน หรือเซ็นสดในหน้าต่างนี้`
    });
  }

  db.prepare(
    `UPDATE outgoing_documents
     SET approver_employee_id = ?,
         approval_status = 'อนุมัติแล้ว',
         approved_at = datetime('now', 'localtime'),
         approved_by_user_id = ?,
         signed_signature_snapshot = ?,
         status = CASE WHEN status = 'ร่าง' THEN 'รอส่ง' ELSE status END,
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(approverId, req.user.id, signatureToUse, id);

  logActivity(req.user, 'APPROVE', 'outgoing', id, `ลงนามอนุมัติดิจิทัลเอกสาร ${doc.doc_number} โดย ${approver.full_name}`);
  res.json({ ok: true });
});

app.post('/api/outgoing/:id/reject', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const doc = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(id);
  if (!doc) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });

  db.prepare(
    `UPDATE outgoing_documents
     SET approval_status = 'ไม่อนุมัติ',
         approved_at = '',
         signed_signature_snapshot = '',
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(id);
  logActivity(req.user, 'REJECT', 'outgoing', id, `ไม่อนุมัติเอกสาร ${doc.doc_number}`);
  res.json({ ok: true });
});

// =========================
// EMPLOYEES & DIGITAL SIGNATORIES REGISTRY
// =========================
app.get('/api/employees', authenticate, (req, res) => {
  const { active } = req.query;
  const rows = db
    .prepare(
      active === '1'
        ? `SELECT * FROM employees WHERE is_active = 1 ORDER BY is_approver DESC, id ASC`
        : `SELECT * FROM employees ORDER BY is_approver DESC, id ASC`
    )
    .all();
  res.json({ data: rows });
});

app.post('/api/employees', authenticate, (req, res) => {
  const body = req.body || {};
  const fullName = String(body.full_name || '').trim();
  if (!fullName) return res.status(400).json({ error: 'กรุณาระบุชื่อ-นามสกุลพนักงาน' });

  let empCode = String(body.emp_code || '').trim();
  if (!empCode) {
    const cnt = db.prepare(`SELECT COUNT(*) AS cnt FROM employees`).get().cnt;
    empCode = `EMP-${String(cnt + 1).padStart(3, '0')}`;
  }

  try {
    const result = db
      .prepare(
        `INSERT INTO employees (emp_code, full_name, position, department, phone, email, is_creator, is_approver, signature_data, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        empCode,
        fullName,
        String(body.position || '').trim(),
        String(body.department || '').trim(),
        String(body.phone || '').trim(),
        String(body.email || '').trim(),
        body.is_creator ? 1 : 0,
        body.is_approver ? 1 : 0,
        String(body.signature_data || '')
      );
    const created = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(Number(result.lastInsertRowid));
    logActivity(req.user, 'CREATE', 'employees', created.id, `เพิ่มทะเบียนพนักงาน ${created.emp_code} ${created.full_name}`);
    res.status(201).json({ data: created });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: `รหัสพนักงาน "${empCode}" มีอยู่ในระบบแล้ว` });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/employees/:id', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลพนักงาน' });

  const body = req.body || {};
  const empCode = body.emp_code !== undefined ? String(body.emp_code).trim() : existing.emp_code;
  const fullName = body.full_name !== undefined ? String(body.full_name).trim() : existing.full_name;
  const position = body.position !== undefined ? String(body.position).trim() : existing.position;
  const department = body.department !== undefined ? String(body.department).trim() : existing.department;
  const phone = body.phone !== undefined ? String(body.phone).trim() : existing.phone;
  const email = body.email !== undefined ? String(body.email).trim() : existing.email;
  const isCreator = body.is_creator !== undefined ? (body.is_creator ? 1 : 0) : existing.is_creator;
  const isApprover = body.is_approver !== undefined ? (body.is_approver ? 1 : 0) : existing.is_approver;
  const signatureData = body.signature_data !== undefined ? String(body.signature_data) : existing.signature_data;
  const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;

  try {
    db.prepare(
      `UPDATE employees
       SET emp_code = ?, full_name = ?, position = ?, department = ?, phone = ?, email = ?,
           is_creator = ?, is_approver = ?, signature_data = ?, is_active = ?
       WHERE id = ?`
    ).run(empCode, fullName, position, department, phone, email, isCreator, isApprover, signatureData, isActive, id);

    const updated = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'employees', id, `อัปเดตทะเบียนพนักงาน ${updated.full_name}`);
    res.json({ data: updated });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: `รหัสพนักงาน "${empCode}" ซ้ำกับรายการอื่น` });
    }
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/employees/:id', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลพนักงาน' });

  db.prepare(`DELETE FROM employees WHERE id = ?`).run(id);
  logActivity(req.user, 'DELETE', 'employees', id, `ลบทะเบียนพนักงาน ${existing.full_name}`);
  res.json({ ok: true });
});

app.delete('/api/outgoing/:id', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบเอกสารออก' });

  db.prepare(`DELETE FROM outgoing_documents WHERE id = ?`).run(id);
  logActivity(req.user, 'DELETE', 'outgoing', id, `ลบเอกสารออก ${existing.doc_number}: ${existing.subject}`);
  res.json({ ok: true });
});

// =========================
// CONTRACTS ROUTES
// =========================
app.get('/api/contracts/next-ref-no', authenticate, (req, res) => {
  res.json({ ref_no: generateNextContractRefNo() });
});

app.post('/api/contracts/normalize-ref-codes', authenticate, requireAdmin, (req, res) => {
  const result = normalizeContractRefCodes();
  logActivity(
    req.user,
    'UPDATE',
    'contracts',
    null,
    `จัดรูปแบบรหัสคุมสัญญาเป็น ${result.prefix}XXXX (${result.updated} ฉบับ)`,
    req
  );
  res.json({ ok: true, ...result });
});

app.get('/api/contracts', authenticate, (req, res) => {
  const {
    q = '',
    status = '',
    contract_type = '',
    agency = '',
    budget_year = '',
    guarantee_status = '',
    payment_status = '',
    responsible_person = ''
  } = req.query;

  let sql = `
    SELECT c.*,
      p.partner_code AS partner_code,
      p.name AS partner_name,
      p.sector AS partner_sector,
      p.phone AS partner_phone,
      p.address AS partner_address,
      p.tax_id AS partner_tax_id,
      (SELECT COUNT(*) FROM contract_attachments a WHERE a.contract_id = c.id) AS attachment_count,
      (SELECT COUNT(*) FROM contract_installments i WHERE i.contract_id = c.id) AS installment_count,
      (SELECT COUNT(*) FROM contract_installments i WHERE i.contract_id = c.id AND i.status = 'รับเงินแล้ว') AS paid_installments,
      (SELECT COUNT(*) FROM outgoing_documents o WHERE o.reference_contract_id = c.id) AS linked_outgoing_count
    FROM contracts c
    LEFT JOIN partners p ON c.partner_id = p.id
    WHERE 1=1
  `;
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    sql += ` AND (c.ref_no LIKE ? OR c.contract_no LIKE ? OR c.contract_type LIKE ? OR c.agency LIKE ? OR c.title LIKE ? OR c.notes LIKE ? OR c.responsible_person LIKE ? OR c.contact_name LIKE ? OR c.guarantee_book_no LIKE ? OR c.guarantee_no LIKE ?)`;
    params.push(like, like, like, like, like, like, like, like, like, like);
  }
  if (status) {
    sql += ` AND c.status = ?`;
    params.push(status);
  }
  if (contract_type) {
    sql += ` AND c.contract_type = ?`;
    params.push(contract_type);
  }
  if (agency) {
    sql += ` AND c.agency LIKE ?`;
    params.push(`%${agency}%`);
  }
  if (budget_year) {
    sql += ` AND c.budget_year = ?`;
    params.push(budget_year);
  }
  if (guarantee_status) {
    sql += ` AND c.guarantee_status = ?`;
    params.push(guarantee_status);
  }
  if (payment_status) {
    sql += ` AND c.payment_status = ?`;
    params.push(payment_status);
  }
  if (responsible_person) {
    sql += ` AND c.responsible_person = ?`;
    params.push(responsible_person);
  }
  if (req.query.needs_review === '1') {
    sql += ` AND c.needs_review = 1`;
  }

  const types = db
    .prepare(`SELECT DISTINCT contract_type FROM contracts WHERE contract_type != '' ORDER BY contract_type`)
    .all()
    .map((r) => r.contract_type);
  const years = db
    .prepare(`SELECT DISTINCT budget_year FROM contracts WHERE budget_year != '' ORDER BY budget_year DESC`)
    .all()
    .map((r) => r.budget_year);
  const owners = db
    .prepare(`SELECT DISTINCT responsible_person FROM contracts WHERE responsible_person != '' AND responsible_person IS NOT NULL ORDER BY responsible_person`)
    .all()
    .map((r) => r.responsible_person);

  const canViewValues = Boolean(req.user?.permissions?.view_contract_values);
  const maskContractRow = (c) => (canViewValues ? c : { ...c, contract_value: null, guarantee_amount: null });

  if (req.query.page !== undefined) {
    const p = Math.max(1, parseInt(req.query.page, 10) || 1);
    const l = Math.min(200, Math.max(10, parseInt(req.query.limit, 10) || 50));
    const countSql = sql.replace(/SELECT c\.\*[\s\S]*?FROM contracts c/, 'SELECT COUNT(*) AS cnt FROM contracts c');
    const total = db.prepare(countSql).get(...params).cnt;
    const rows = db.prepare(`${sql} ORDER BY ${contractRefSortExpr('c')} DESC, c.id DESC LIMIT ? OFFSET ?`).all(...params, l, (p - 1) * l);
    return res.json({ data: rows.map(maskContractRow), facets: { types, years, owners }, pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) } });
  }

  sql += ` ORDER BY ${contractRefSortExpr('c')} DESC, c.id DESC`;
  const rows = db.prepare(sql).all(...params);

  res.json({ data: rows.map(maskContractRow), facets: { types, years, owners } });
});

app.get('/api/contracts/:id', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const contract = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
  if (!contract) return res.status(404).json({ error: 'ไม่พบข้อมูลสัญญา' });

  const attachments = db
    .prepare(`SELECT * FROM contract_attachments WHERE contract_id = ? ORDER BY id DESC`)
    .all(id);
  const installments = db
    .prepare(`SELECT * FROM contract_installments WHERE contract_id = ? ORDER BY installment_no ASC, id ASC`)
    .all(id);
  const outgoing = db
    .prepare(`SELECT * FROM outgoing_documents WHERE reference_contract_id = ? ORDER BY id DESC`)
    .all(id);
  let partner = null;
  if (contract.partner_id) {
    partner = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(contract.partner_id) || null;
    if (partner) {
      partner.contacts = db
        .prepare(`SELECT * FROM partner_contacts WHERE partner_id = ? ORDER BY is_primary DESC, id ASC`)
        .all(partner.id);
    }
  }

  const canViewValues = Boolean(req.user?.permissions?.view_contract_values);
  const safeContract = canViewValues
    ? contract
    : { ...contract, contract_value: null, guarantee_amount: null };
  const safeInstallments = canViewValues
    ? installments
    : installments.map((inst) => ({ ...inst, amount: null }));

  res.json({ data: safeContract, attachments, installments: safeInstallments, outgoing, partner });
});

app.post('/api/contracts', authenticate, uploadContract.single('file'), (req, res) => {
  try {
    const body = req.body || {};
    const refNo = (body.ref_no || '').trim() || generateNextContractRefNo();
    const contractNo = (body.contract_no || '').trim();
    const contractType = (body.contract_type || 'ซื้อขาย').trim();
    const agency = (body.agency || '').trim();
    const title = (body.title || `${contractType} — ${agency}`).trim();
    const budgetYear = (body.budget_year || '').trim();
    const contractValue = parseFloat(body.contract_value) || 0;
    const signDate = (body.sign_date || '').trim();
    const deliveryDate = (body.delivery_date || '').trim();
    const endDate = (body.end_date || '').trim();
    const warrantyEndDate = (body.warranty_end_date || '').trim();
    const status = (body.status || 'ดำเนินการ').trim();
    const notes = (body.notes || '').trim();

    const guaranteeType = (body.guarantee_type || 'ไม่มี').trim();
    const guaranteeAmount = parseFloat(body.guarantee_amount) || 0;
    const guaranteeBookNo = (body.guarantee_book_no || '').trim();
    const guaranteeNo = (body.guarantee_no || '').trim();
    const guaranteeBank = (body.guarantee_bank || '').trim();
    const guaranteeStatus = (body.guarantee_status || (guaranteeType === 'ไม่มี' ? 'ไม่มี' : 'วางค้ำอยู่')).trim();
    const guaranteeReturnDate = (body.guarantee_return_date || '').trim();

    const actualDeliveryDate = (body.actual_delivery_date || '').trim();
    const inspectionDate = (body.inspection_date || '').trim();
    const paymentStatus = (body.payment_status || 'ยังไม่วางบิล').trim();
    const penaltyRate = parseFloat(body.penalty_rate) || 0;
    const totalInstallments = Math.max(1, parseInt(body.total_installments, 10) || 1);

    const responsiblePerson = (body.responsible_person || '').trim();
    const contactName = (body.contact_name || '').trim();
    const contactPhone = (body.contact_phone || '').trim();

    if (!contractNo || !agency) {
      return res.status(400).json({ error: 'กรุณากรอกเลขที่สัญญาและหน่วยงาน' });
    }
    if (refNo) {
      const dupRef = db.prepare(`SELECT id, contract_no FROM contracts WHERE UPPER(ref_no) = UPPER(?)`).get(refNo);
      if (dupRef) {
        if (req.file) {
          try { fs.unlinkSync(req.file.path); } catch {}
        }
        return res.status(409).json({
          error: `รหัสคุมสัญญา "${refNo}" ซ้ำกับสัญญาเลขที่ ${dupRef.contract_no} ที่มีอยู่แล้ว`
        });
      }
    }

    let filePath = '';
    let fileName = '';
    let fileHash = '';
    if (req.file) {
      filePath = `uploads/contracts/${req.file.filename}`;
      fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      fileHash = computeFileSha256(req.file.path);
      if (fileHash && body.allow_duplicate !== '1') {
        const dup = db.prepare(`SELECT id, contract_no, agency FROM contracts WHERE file_hash = ?`).get(fileHash);
        if (dup) {
          try { fs.unlinkSync(req.file.path); } catch {}
          return res.status(409).json({
            error: `ไฟล์ PDF นี้ซ้ำกับสัญญาเลขที่ ${dup.contract_no} (${dup.agency}) ที่มีอยู่ในระบบแล้ว`
          });
        }
      }
    }

    const needsReview = !contractValue || !signDate || !warrantyEndDate ? 1 : 0;
    const explicitPartnerId = resolveValidPartnerId(body.partner_id);

    const result = db
      .prepare(
        `INSERT INTO contracts
         (ref_no, contract_no, contract_type, agency, title, budget_year, contract_value,
          sign_date, delivery_date, end_date, warranty_end_date, status, notes,
          guarantee_type, guarantee_amount, guarantee_book_no, guarantee_no, guarantee_bank, guarantee_status, guarantee_return_date,
          actual_delivery_date, inspection_date, payment_status, penalty_rate, total_installments,
          responsible_person, contact_name, contact_phone,
          file_path, file_name, file_hash, needs_review, partner_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        refNo,
        contractNo,
        contractType,
        agency,
        title,
        budgetYear,
        contractValue,
        signDate,
        deliveryDate,
        endDate,
        warrantyEndDate,
        status,
        notes,
        guaranteeType,
        guaranteeAmount,
        guaranteeBookNo,
        guaranteeNo,
        guaranteeBank,
        guaranteeStatus,
        guaranteeReturnDate,
        actualDeliveryDate,
        inspectionDate,
        paymentStatus,
        penaltyRate,
        totalInstallments,
        responsiblePerson,
        contactName,
        contactPhone,
        filePath,
        fileName,
        fileHash,
        needsReview,
        explicitPartnerId,
        req.user.id
      );

    const created = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(Number(result.lastInsertRowid));
    logActivity(req.user, 'CREATE', 'contracts', created.id, `เพิ่มสัญญา [${created.ref_no}] ${created.contract_no} (${created.agency})`);
    res.status(201).json({ data: created });
    aiClient.indexSingleContractEmbedding(created.id).catch(() => {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/contracts/:id', authenticate, uploadContract.single('file'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลสัญญา' });

    const body = req.body || {};
    const refNo = (body.ref_no ?? existing.ref_no).trim();
    if (refNo) {
      const dupRef = db
        .prepare(`SELECT id, contract_no FROM contracts WHERE UPPER(ref_no) = UPPER(?) AND id != ?`)
        .get(refNo, id);
      if (dupRef) {
        return res.status(409).json({
          error: `รหัสคุมสัญญา "${refNo}" ซ้ำกับสัญญาเลขที่ ${dupRef.contract_no} ที่มีอยู่แล้ว`
        });
      }
    }
    const contractNo = (body.contract_no ?? existing.contract_no).trim();
    const contractType = (body.contract_type ?? existing.contract_type).trim();
    const agency = (body.agency ?? existing.agency).trim();
    const title = (body.title ?? existing.title).trim();
    const budgetYear = (body.budget_year ?? existing.budget_year).trim();
    const contractValue = body.contract_value !== undefined ? parseFloat(body.contract_value) || 0 : existing.contract_value;
    const signDate = (body.sign_date ?? existing.sign_date).trim();
    const deliveryDate = (body.delivery_date ?? existing.delivery_date).trim();
    const endDate = (body.end_date ?? existing.end_date).trim();
    const warrantyEndDate = (body.warranty_end_date ?? existing.warranty_end_date).trim();
    const status = (body.status ?? existing.status).trim();
    const notes = (body.notes ?? existing.notes).trim();

    const guaranteeType = (body.guarantee_type ?? existing.guarantee_type ?? 'ไม่มี').trim();
    const guaranteeAmount = body.guarantee_amount !== undefined ? parseFloat(body.guarantee_amount) || 0 : (existing.guarantee_amount || 0);
    const guaranteeBookNo = (body.guarantee_book_no ?? existing.guarantee_book_no ?? '').trim();
    const guaranteeNo = (body.guarantee_no ?? existing.guarantee_no ?? '').trim();
    const guaranteeBank = (body.guarantee_bank ?? existing.guarantee_bank ?? '').trim();
    const guaranteeStatus = (body.guarantee_status ?? existing.guarantee_status ?? 'ไม่มี').trim();
    const guaranteeReturnDate = (body.guarantee_return_date ?? existing.guarantee_return_date ?? '').trim();

    const actualDeliveryDate = (body.actual_delivery_date ?? existing.actual_delivery_date ?? '').trim();
    const inspectionDate = (body.inspection_date ?? existing.inspection_date ?? '').trim();
    const paymentStatus = (body.payment_status ?? existing.payment_status ?? 'ยังไม่วางบิล').trim();
    const penaltyRate = body.penalty_rate !== undefined ? parseFloat(body.penalty_rate) || 0 : (existing.penalty_rate || 0);
    const totalInstallments = body.total_installments !== undefined ? Math.max(1, parseInt(body.total_installments, 10) || 1) : (existing.total_installments || 1);

    const responsiblePerson = (body.responsible_person ?? existing.responsible_person ?? '').trim();
    const contactName = (body.contact_name ?? existing.contact_name ?? '').trim();
    const contactPhone = (body.contact_phone ?? existing.contact_phone ?? '').trim();

    let filePath = existing.file_path;
    let fileName = existing.file_name;
    if (req.file) {
      filePath = `uploads/contracts/${req.file.filename}`;
      fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    }

    const needsReview = body.needs_review !== undefined
      ? (body.needs_review ? 1 : 0)
      : (!contractValue || !signDate || !warrantyEndDate ? 1 : 0);
    const partnerIdNext =
      body.partner_id === '' || body.partner_id === null || body.partner_id === 'null'
        ? null
        : body.partner_id !== undefined
        ? resolveValidPartnerId(body.partner_id)
        : existing.partner_id;

    db.prepare(
      `UPDATE contracts
       SET ref_no = ?, contract_no = ?, contract_type = ?, agency = ?, title = ?,
           budget_year = ?, contract_value = ?, sign_date = ?, delivery_date = ?,
           end_date = ?, warranty_end_date = ?, status = ?, notes = ?,
           guarantee_type = ?, guarantee_amount = ?, guarantee_book_no = ?, guarantee_no = ?, guarantee_bank = ?,
           guarantee_status = ?, guarantee_return_date = ?,
           actual_delivery_date = ?, inspection_date = ?, payment_status = ?,
           penalty_rate = ?, total_installments = ?,
           responsible_person = ?, contact_name = ?, contact_phone = ?,
           file_path = ?, file_name = ?, needs_review = ?, partner_id = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      refNo,
      contractNo,
      contractType,
      agency,
      title,
      budgetYear,
      contractValue,
      signDate,
      deliveryDate,
      endDate,
      warrantyEndDate,
      status,
      notes,
      guaranteeType,
      guaranteeAmount,
      guaranteeBookNo,
      guaranteeNo,
      guaranteeBank,
      guaranteeStatus,
      guaranteeReturnDate,
      actualDeliveryDate,
      inspectionDate,
      paymentStatus,
      penaltyRate,
      totalInstallments,
      responsiblePerson,
      contactName,
      contactPhone,
      filePath,
      fileName,
      needsReview,
      partnerIdNext,
      id
    );

    const updated = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'contracts', id, `แก้ไขสัญญา ${updated.contract_no}`);
    res.json({ data: updated });
    aiClient.indexSingleContractEmbedding(id).catch(() => {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/contracts/:id', authenticate, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลสัญญา' });

  db.prepare(`DELETE FROM contracts WHERE id = ?`).run(id);
  logActivity(req.user, 'DELETE', 'contracts', id, `ลบสัญญา ${existing.contract_no} (${existing.agency})`);
  res.json({ ok: true });
});

// =========================
// CONTRACT ATTACHMENTS (MULTI-FILE FOLDER)
// =========================
app.post('/api/contracts/:id/attachments', authenticate, uploadContract.single('file'), (req, res) => {
  const contractId = parseInt(req.params.id, 10);
  const contract = db.prepare(`SELECT id, contract_no FROM contracts WHERE id = ?`).get(contractId);
  if (!contract) return res.status(404).json({ error: 'ไม่พบข้อมูลสัญญา' });
  if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ที่ต้องการแนบ' });

  const docType = (req.body?.doc_type || 'อื่นๆ').trim();
  const notes = (req.body?.notes || '').trim();
  const filePath = `uploads/contracts/${req.file.filename}`;
  const fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

  const result = db
    .prepare(
      `INSERT INTO contract_attachments (contract_id, doc_type, file_path, file_name, notes, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(contractId, docType, filePath, fileName, notes, req.user.id);

  const created = db.prepare(`SELECT * FROM contract_attachments WHERE id = ?`).get(Number(result.lastInsertRowid));
  logActivity(req.user, 'UPLOAD', 'contract_attachments', created.id, `แนบไฟล์ [${docType}] ให้สัญญา ${contract.contract_no}`);
  res.status(201).json({ data: created });
});

app.delete('/api/contracts/:id/attachments/:attId', authenticate, (req, res) => {
  const contractId = parseInt(req.params.id, 10);
  const attId = parseInt(req.params.attId, 10);
  const existing = db
    .prepare(`SELECT * FROM contract_attachments WHERE id = ? AND contract_id = ?`)
    .get(attId, contractId);
  if (!existing) return res.status(404).json({ error: 'ไม่พบไฟล์แนบ' });

  db.prepare(`DELETE FROM contract_attachments WHERE id = ?`).run(attId);
  logActivity(req.user, 'DELETE', 'contract_attachments', attId, `ลบไฟล์แนบ ${existing.file_name}`);
  res.json({ ok: true });
});

// =========================
// CONTRACT INSTALLMENTS (งวดงาน / งวดค่าเช่า)
// =========================
app.post('/api/contracts/:id/installments', authenticate, (req, res) => {
  const contractId = parseInt(req.params.id, 10);
  const contract = db.prepare(`SELECT id, contract_no FROM contracts WHERE id = ?`).get(contractId);
  if (!contract) return res.status(404).json({ error: 'ไม่พบข้อมูลสัญญา' });

  const body = req.body || {};
  const maxNoRow = db.prepare(`SELECT COALESCE(MAX(installment_no), 0) AS mx FROM contract_installments WHERE contract_id = ?`).get(contractId);
  const installmentNo = parseInt(body.installment_no, 10) || (maxNoRow.mx + 1);
  const title = (body.title || `งวดที่ ${installmentNo}`).trim();
  const dueDate = (body.due_date || '').trim();
  const amount = parseFloat(body.amount) || 0;
  const status = (body.status || 'รอดำเนินการ').trim();
  const paidDate = (body.paid_date || '').trim();
  const notes = (body.notes || '').trim();

  const result = db
    .prepare(
      `INSERT INTO contract_installments (contract_id, installment_no, title, due_date, amount, status, paid_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(contractId, installmentNo, title, dueDate, amount, status, paidDate, notes);

  const created = db.prepare(`SELECT * FROM contract_installments WHERE id = ?`).get(Number(result.lastInsertRowid));
  logActivity(req.user, 'CREATE', 'contract_installments', created.id, `เพิ่มงวดงาน ${title} สัญญา ${contract.contract_no}`);
  res.status(201).json({ data: created });
});

app.post('/api/contracts/:id/installments/generate', authenticate, (req, res) => {
  const contractId = parseInt(req.params.id, 10);
  const contract = db.prepare(`SELECT id, contract_no FROM contracts WHERE id = ?`).get(contractId);
  if (!contract) return res.status(404).json({ error: 'ไม่พบข้อมูลสัญญา' });

  const { count = 12, start_date = '', amount_per_period = 0, label_prefix = 'งวดค่าเช่าเดือนที่' } = req.body || {};
  const total = Math.min(120, Math.max(1, parseInt(count, 10) || 1));
  const amount = parseFloat(amount_per_period) || 0;

  const maxNoRow = db.prepare(`SELECT COALESCE(MAX(installment_no), 0) AS mx FROM contract_installments WHERE contract_id = ?`).get(contractId);
  let startNo = maxNoRow.mx + 1;

  const insertStmt = db.prepare(
    `INSERT INTO contract_installments (contract_id, installment_no, title, due_date, amount, status)
     VALUES (?, ?, ?, ?, ?, 'รอดำเนินการ')`
  );

  const baseDate = start_date ? new Date(`${start_date}T00:00:00`) : new Date();
  for (let i = 0; i < total; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, baseDate.getDate());
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const no = startNo + i;
    insertStmt.run(contractId, no, `${label_prefix} ${no}`, iso, amount);
  }

  db.prepare(`UPDATE contracts SET total_installments = (SELECT COUNT(*) FROM contract_installments WHERE contract_id = ?) WHERE id = ?`).run(
    contractId,
    contractId
  );

  const installments = db
    .prepare(`SELECT * FROM contract_installments WHERE contract_id = ? ORDER BY installment_no ASC, id ASC`)
    .all(contractId);
  logActivity(req.user, 'GENERATE', 'contract_installments', contractId, `สร้างงวดงานอัตโนมัติ ${total} งวด สำหรับสัญญา ${contract.contract_no}`);
  res.status(201).json({ data: installments });
});

app.put('/api/contracts/:id/installments/:instId', authenticate, (req, res) => {
  const contractId = parseInt(req.params.id, 10);
  const instId = parseInt(req.params.instId, 10);
  const existing = db
    .prepare(`SELECT * FROM contract_installments WHERE id = ? AND contract_id = ?`)
    .get(instId, contractId);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลงวดงาน' });

  const body = req.body || {};
  const title = (body.title ?? existing.title).trim();
  const dueDate = (body.due_date ?? existing.due_date).trim();
  const amount = body.amount !== undefined ? parseFloat(body.amount) || 0 : existing.amount;
  const status = (body.status ?? existing.status).trim();
  const paidDate =
    body.paid_date !== undefined
      ? body.paid_date.trim()
      : status === 'รับเงินแล้ว' && !existing.paid_date
      ? new Date().toISOString().slice(0, 10)
      : existing.paid_date;
  const notes = (body.notes ?? existing.notes).trim();

  db.prepare(
    `UPDATE contract_installments SET title = ?, due_date = ?, amount = ?, status = ?, paid_date = ?, notes = ? WHERE id = ?`
  ).run(title, dueDate, amount, status, paidDate, notes, instId);

  const updated = db.prepare(`SELECT * FROM contract_installments WHERE id = ?`).get(instId);
  res.json({ data: updated });
});

app.delete('/api/contracts/:id/installments/:instId', authenticate, (req, res) => {
  const contractId = parseInt(req.params.id, 10);
  const instId = parseInt(req.params.instId, 10);
  db.prepare(`DELETE FROM contract_installments WHERE id = ? AND contract_id = ?`).run(instId, contractId);
  res.json({ ok: true });
});

app.post('/api/contracts/import-folder', authenticate, (req, res) => {
  const result = importFromSourceFolder(req.user);
  const partners = syncPartnersFromContracts(req.user.id);
  res.json({ ...result, partners_created: partners.created });
});

app.post('/api/contracts/bulk-upload', authenticate, uploadContract.array('files', 50), async (req, res) => {
  const files = req.files || [];
  if (files.length === 0) {
    return res.status(400).json({ error: 'กรุณาเลือกไฟล์ PDF อย่างน้อย 1 ไฟล์' });
  }

  const allowDuplicate = req.body?.allow_duplicate === '1';
  const insertStmt = db.prepare(`
    INSERT INTO contracts
      (ref_no, contract_no, contract_type, agency, title, budget_year, status,
       file_path, file_name, file_hash, page_count, needs_review, created_by)
    VALUES (?, ?, ?, ?, ?, ?, 'ดำเนินการ', ?, ?, ?, ?, 1, ?)
  `);
  const insertInstallment = db.prepare(
    `INSERT INTO contract_installments (contract_id, installment_no, title, amount, status) VALUES (?, 1, 'งวดที่ 1 (ทั้งหมด)', 0, 'รอดำเนินการ')`
  );

  let imported = 0;
  let skipped = 0;
  const items = [];

  for (const f of files) {
    const originalName = Buffer.from(f.originalname, 'latin1').toString('utf8');
    if (!originalName.toLowerCase().endsWith('.pdf')) {
      try { fs.unlinkSync(f.path); } catch {}
      skipped += 1;
      items.push({ file_name: originalName, status: 'skipped', reason: 'ไม่ใช่ไฟล์ PDF' });
      continue;
    }

    try {
    const fileHash = computeFileSha256(f.path);
    if (fileHash && !allowDuplicate) {
      const dup = db.prepare(`SELECT id, contract_no, agency FROM contracts WHERE file_hash = ?`).get(fileHash);
      if (dup) {
        try { fs.unlinkSync(f.path); } catch {}
        skipped += 1;
        items.push({
          file_name: originalName,
          status: 'skipped',
          reason: `ซ้ำกับสัญญาเลขที่ ${dup.contract_no} (${dup.agency})`
        });
        continue;
      }
    }

    const parsed = parseContractFilename(originalName);
    const refNo = parsed.ref_no || generateNextContractRefNo();
    const contractNo = parsed.contract_no || `PDF-${refNo}`;
    const contractType = parsed.contract_type || 'ซื้อขาย';
    const agency = parsed.agency || 'รอระบุหน่วยงาน';
    const title = parsed.title || originalName.replace(/\.pdf$/i, '');
    const budgetYear = parsed.budget_year || '';
    const pageCount = await readPdfPageCount(f.path);
    const relPath = `uploads/contracts/${f.filename}`;

    const info = insertStmt.run(
      refNo,
      contractNo,
      contractType,
      agency,
      title,
      budgetYear,
      relPath,
      originalName,
      fileHash,
      pageCount,
      req.user.id
    );
    const newId = Number(info.lastInsertRowid);
    insertInstallment.run(newId);
    imported += 1;
    items.push({
      id: newId,
      file_name: originalName,
      contract_no: contractNo,
      agency,
      page_count: pageCount,
      status: 'imported'
    });
    } catch (err) {
      try { fs.unlinkSync(f.path); } catch {}
      skipped += 1;
      items.push({ file_name: originalName, status: 'skipped', reason: `ผิดพลาด: ${err.message}` });
    }
  }

  // Agencies coming from the file names get a partner record + contracts are linked automatically
  const partnerSync = imported > 0 ? syncPartnersFromContracts(req.user.id) : { created: 0 };

  logActivity(
    req.user,
    'BULK_UPLOAD',
    'contracts',
    null,
    `อัปโหลด PDF เข้าฐานข้อมูลโดยตรง ${files.length} ไฟล์: นำเข้า ${imported}, ข้าม ${skipped}`,
    req
  );

  res.status(201).json({
    message: `อัปโหลด PDF เข้าฐานข้อมูลสำเร็จ ${imported} ไฟล์${skipped ? ` (ข้าม ${skipped} ไฟล์)` : ''}`,
    imported,
    skipped,
    total: files.length,
    partners_created: partnerSync.created,
    items
  });
});

// =========================
// EXPORT (EXCEL & CSV)
// =========================
app.get('/api/export/:type', authenticate, (req, res) => {
  const { type } = req.params; // 'outgoing' | 'contracts'
  const format = (req.query.format || 'xlsx').toLowerCase(); // 'xlsx' | 'csv'

  let rows = [];
  let sheetName = 'Report';
  let filePrefix = 'report';

  if (type === 'outgoing') {
    const data = db
      .prepare(
        `SELECT o.*, c.contract_no AS ref_contract_no
         FROM outgoing_documents o
         LEFT JOIN contracts c ON o.reference_contract_id = c.id
         ORDER BY o.id DESC`
      )
      .all();
    rows = data.map((r, idx) => ({
      'ลำดับ': idx + 1,
      'เลขที่เอกสาร': r.doc_number,
      'วันที่เอกสาร': r.doc_date,
      'ประเภทเอกสาร': r.category,
      'เรื่อง': r.subject,
      'เรียน / ผู้รับ': r.recipient,
      'ผู้รับผิดชอบ': r.sender_name,
      'อ้างอิงสัญญาเลขที่': r.ref_contract_no || '',
      'สถานะ': r.status,
      'หมายเหตุ': r.notes,
      'ชื่อไฟล์แนบ': r.file_name
    }));
    sheetName = 'ทะเบียนเอกสารออก';
    filePrefix = 'outgoing_documents';
  } else if (type === 'contracts') {
    const data = db.prepare(`SELECT * FROM contracts ORDER BY ${contractRefSortExpr('')} DESC, id DESC`).all();
    rows = data.map((r, idx) => ({
      'ลำดับ': idx + 1,
      'เลขที่ภายใน': r.ref_no,
      'สัญญาเลขที่': r.contract_no,
      'ประเภทสัญญา': r.contract_type,
      'หน่วยงาน': r.agency,
      'ปีงบประมาณ': r.budget_year,
      'มูลค่าสัญญา (บาท)': r.contract_value,
      'วันที่ทำสัญญา': r.sign_date,
      'ครบกำหนดส่งมอบ': r.delivery_date,
      'วันที่ส่งมอบจริง': r.actual_delivery_date || '',
      'วันที่ตรวจรับ': r.inspection_date || '',
      'วันสิ้นสุดสัญญา': r.end_date,
      'วันสิ้นสุดรับประกัน': r.warranty_end_date,
      'สถานะสัญญา': r.status,
      'สถานะการรับเงิน': r.payment_status || '',
      'ประเภทหลักประกัน': r.guarantee_type || 'ไม่มี',
      'ยอดหลักประกัน (บาท)': r.guarantee_amount || 0,
      'เลขที่หลักประกัน / ธนาคาร': [r.guarantee_book_no ? `เล่มที่ ${r.guarantee_book_no}` : '', r.guarantee_no, r.guarantee_bank].filter(Boolean).join(' / '),
      'สถานะหลักประกัน': r.guarantee_status || 'ไม่มี',
      'วันที่ได้รับคืนหลักประกัน': r.guarantee_return_date || '',
      'ผู้รับผิดชอบ (ห้างฯ)': r.responsible_person || '',
      'ผู้ประสานงาน (หน่วยงาน)': [r.contact_name, r.contact_phone].filter(Boolean).join(' '),
      'หมายเหตุ': r.notes,
      'ชื่อไฟล์แนบ': r.file_name
    }));
    sheetName = 'ทะเบียนสัญญา';
    filePrefix = 'contracts';
  } else {
    return res.status(400).json({ error: 'ประเภทรายงานไม่ถูกต้อง' });
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  const dateStamp = new Date().toISOString().slice(0, 10);
  if (format === 'csv') {
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filePrefix}_${dateStamp}.csv"`);
    return res.send(csv);
  }

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filePrefix}_${dateStamp}.xlsx"`);
  res.send(buffer);
});

// =========================
// USERS MANAGEMENT (ADMIN)
// =========================
app.get('/api/users', authenticate, requireAdmin, (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, username, full_name, role, department, is_active, must_change_password,
              permissions_json, last_login_at, created_at,
              (SELECT COUNT(*) FROM user_passkeys p WHERE p.user_id = users.id) AS passkey_count
       FROM users ORDER BY id ASC`
    )
    .all();
  const users = rows.map((u) => ({
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    role: u.role,
    department: u.department || '',
    is_active: u.is_active,
    must_change_password: !!u.must_change_password,
    last_login_at: u.last_login_at || '',
    created_at: u.created_at,
    passkey_count: Number(u.passkey_count) || 0,
    permission_overrides: parsePermissionOverrides(u.permissions_json),
    permissions: resolvePermissions(u.role, u.permissions_json)
  }));
  res.json({ data: users });
});

app.post('/api/users', authenticate, requireAdmin, (req, res) => {
  const { username, password, full_name, role = 'staff', department = '', permissions } = req.body || {};
  if (!username || !password || !full_name) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้ รหัสผ่าน และชื่อ-นามสกุล' });
  }
  const nextRole = isValidRole(role) ? role : 'staff';
  const permJson = nextRole === 'admin' ? '' : sanitizePermissionOverrides(permissions);
  const passkeyUid = crypto.randomBytes(32).toString('base64url');
  try {
    const hash = bcrypt.hashSync(password, 10);
    const result = db
      .prepare(
        `INSERT INTO users (username, password_hash, full_name, role, department, permissions_json, passkey_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(username.trim(), hash, full_name.trim(), nextRole, department.trim(), permJson, passkeyUid);
    const created = db
      .prepare(
        `SELECT id, username, full_name, role, department, is_active, must_change_password, permissions_json, last_login_at, created_at
         FROM users WHERE id = ?`
      )
      .get(Number(result.lastInsertRowid));
    logActivity(req.user, 'CREATE', 'users', created.id, `เพิ่มผู้ใช้งาน ${created.username} (${created.role})`, req);
    res.status(201).json({
      data: {
        ...created,
        must_change_password: !!created.must_change_password,
        passkey_count: 0,
        permission_overrides: parsePermissionOverrides(created.permissions_json),
        permissions: resolvePermissions(created.role, created.permissions_json)
      }
    });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/users/:id', authenticate, requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบผู้ใช้งาน' });

  const { full_name, role, department, is_active, password, permissions } = req.body || {};
  const nextFullName = (full_name ?? existing.full_name).trim();
  const nextRole = role !== undefined && isValidRole(role) ? role : existing.role;
  const nextDept = (department ?? existing.department).trim();
  const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

  if (id === req.user.id && nextRole !== 'admin') {
    return res.status(400).json({ error: 'ไม่สามารถลดสิทธิ์ผู้ดูแลระบบของบัญชีตัวเองได้' });
  }
  if (id === req.user.id && !nextActive) {
    return res.status(400).json({ error: 'ไม่สามารถระงับบัญชีที่กำลังใช้งานอยู่ได้' });
  }

  let nextPermJson = existing.permissions_json || '';
  if (nextRole === 'admin') {
    nextPermJson = '';
  } else if (permissions !== undefined) {
    const currentOverrides = parsePermissionOverrides(nextPermJson);
    const workspaceOverrides = Object.fromEntries(WORKSPACE_PERMISSION_KEYS
      .filter((key) => typeof currentOverrides[key] === 'boolean')
      .map((key) => [key, currentOverrides[key]]));
    nextPermJson = sanitizePermissionOverrides({ ...workspaceOverrides, ...parsePermissionOverrides(permissions) });
  }

  if (password && password.trim()) {
    if (password.trim().length < 8) {
      return res.status(400).json({ error: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร' });
    }
    const hash = bcrypt.hashSync(password.trim(), 10);
    db.prepare(
      `UPDATE users SET full_name = ?, role = ?, department = ?, is_active = ?, permissions_json = ?, password_hash = ? WHERE id = ?`
    ).run(nextFullName, nextRole, nextDept, nextActive, nextPermJson, hash, id);
  } else {
    db.prepare(
      `UPDATE users SET full_name = ?, role = ?, department = ?, is_active = ?, permissions_json = ? WHERE id = ?`
    ).run(nextFullName, nextRole, nextDept, nextActive, nextPermJson, id);
  }

  const updated = db
    .prepare(
      `SELECT id, username, full_name, role, department, is_active, must_change_password, permissions_json, last_login_at, created_at,
              (SELECT COUNT(*) FROM user_passkeys p WHERE p.user_id = users.id) AS passkey_count
       FROM users WHERE id = ?`
    )
    .get(id);
  logActivity(req.user, 'UPDATE', 'users', id, `อัปเดตผู้ใช้งาน ${updated.username} (${updated.role})`, req);
  res.json({
    data: {
      ...updated,
      must_change_password: !!updated.must_change_password,
      passkey_count: Number(updated.passkey_count) || 0,
      permission_overrides: parsePermissionOverrides(updated.permissions_json),
      permissions: resolvePermissions(updated.role, updated.permissions_json)
    }
  });
});

app.delete('/api/users/:id', authenticate, requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' });
  }
  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบผู้ใช้งาน' });

  db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  logActivity(req.user, 'DELETE', 'users', id, `ลบผู้ใช้งาน ${existing.username}`);
  res.json({ ok: true });
});

// =========================
// PUBLIC BRANDING (FOR LOGIN PAGE)
// =========================
app.get('/api/public/brand', (req, res) => {
  const companyName = getSetting('company_name', 'PPIT Doc');
  const companyLogo = getSetting('company_logo', '');
  const etag = `"${crypto
    .createHash('sha1')
    .update(`${companyName}|${companyLogo.length}|${companyLogo.slice(0, 64)}|${companyLogo.slice(-64)}`)
    .digest('hex')}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  res.json({
    company_name: companyName,
    company_logo: companyLogo
  });
});

// =========================
// SETTINGS ROUTES
// =========================
app.get('/api/settings', authenticate, (req, res) => {
  const rows = db.prepare(`SELECT key, value FROM settings`).all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  res.json({ settings: obj });
});

app.put('/api/settings', authenticate, requireAdmin, (req, res) => {
  const allowed = [
    'outgoing_prefix',
    'outgoing_code_separator',
    'alert_days_before',
    'company_name',
    'company_address',
    'company_address_line',
    'company_address_no',
    'company_address_building',
    'company_address_moo',
    'company_address_soi',
    'company_address_road',
    'company_address_subdistrict',
    'company_address_district',
    'company_address_province',
    'company_address_postal_code',
    'company_phone',
    'company_email',
    'company_tax_id',
    'company_logo',
    'company_stamp',
    'doc_form_config',
    'webauthn_rp_id',
    'approval_require_mfa',
    'company_branch',
    'company_bank_name',
    'company_bank_branch',
    'company_bank_account_no',
    'company_bank_account_name',
    'company_promptpay_id',
    'company_bank_accounts',
    'sale_prefix',
    'sale_default_qt_terms',
    'sale_default_iv_terms',
    'sale_menu_visibility',
    'app_language'
  ];
  for (const k of allowed) {
    if (req.body && req.body[k] !== undefined) {
      const val =
        k === 'company_bank_accounts' && typeof req.body[k] !== 'string'
          ? JSON.stringify(req.body[k])
          : req.body[k];
      setSetting(k, val);
    }
  }
  if (req.body && req.body.company_bank_accounts !== undefined) {
    try {
      const list = Array.isArray(req.body.company_bank_accounts)
        ? req.body.company_bank_accounts
        : JSON.parse(String(req.body.company_bank_accounts || '[]'));
      if (Array.isArray(list)) {
        for (const b of list) {
          const bName = String(b?.bank_name || '').trim();
          const bNo = String(b?.account_no || '').trim();
          const bBranch = String(b?.branch || '').trim();
          const bAccName = String(b?.account_name || '').trim();
          if (!bName && !bNo) continue;
          const existing = bNo
            ? db.prepare(`SELECT id FROM bank_accounts WHERE account_no = ? LIMIT 1`).get(bNo)
            : db.prepare(`SELECT id FROM bank_accounts WHERE bank_name = ? AND account_name = ? LIMIT 1`).get(bName, bAccName);
          if (existing) {
            db.prepare(
              `UPDATE bank_accounts SET bank_name = COALESCE(NULLIF(?, ''), bank_name), branch = COALESCE(NULLIF(?, ''), branch), account_name = COALESCE(NULLIF(?, ''), account_name) WHERE id = ?`
            ).run(bName, bBranch, bAccName, existing.id);
          } else {
            db.prepare(
              `INSERT INTO bank_accounts (bank_name, branch, account_no, account_name, opening_balance) VALUES (?, ?, ?, ?, 0)`
            ).run(bName || 'ธนาคาร', bBranch, bNo, bAccName);
          }
        }
      }
    } catch {}
  }
  logActivity(req.user, 'UPDATE', 'settings', null, 'อัปเดตการตั้งค่าระบบ');
  res.json({ ok: true });
});

app.put('/api/settings/doc-form', authenticate, (req, res) => {
  const config = req.body?.config;
  if (!config || typeof config !== 'object') {
    return res.status(400).json({ error: 'ข้อมูลการตั้งค่าฟอร์มไม่ถูกต้อง' });
  }
  setSetting('doc_form_config', JSON.stringify(config));
  logActivity(req.user, 'UPDATE', 'settings', null, 'บันทึกค่าตั้งต้นรูปแบบฟอร์มเอกสาร');
  res.json({ ok: true });
});

app.get('/api/thai-address/postal/:code', authenticate, (req, res) => {
  const code = String(req.params.code || '').trim();
  if (!/^\d{5}$/.test(code)) {
    return res.status(400).json({ error: 'รหัสไปรษณีย์ต้องเป็นตัวเลข 5 หลัก' });
  }
  res.json({ ok: true, ...lookupByPostalCode(code) });
});

// =========================
// ADMIN: BACKUP DB & AUDIT LOGS
// =========================
app.get('/api/admin/system-info', authenticate, requireAdmin, (req, res) => {
  const dbSize = db.prepare('PRAGMA database_list').all()
    .reduce((sum, { file }) => sum + (file && fs.existsSync(file) ? fs.statSync(file).size : 0), 0);
  const lastBackup = db
    .prepare(`SELECT created_at, username FROM activity_logs WHERE action = 'BACKUP' ORDER BY id DESC LIMIT 1`)
    .get();
  res.json({
    db_size_bytes: dbSize,
    counts: {
      contracts: db.prepare(`SELECT COUNT(*) AS cnt FROM contracts`).get().cnt,
      outgoing: db.prepare(`SELECT COUNT(*) AS cnt FROM outgoing_documents`).get().cnt,
      employees: db.prepare(`SELECT COUNT(*) AS cnt FROM employees`).get().cnt,
      users: db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get().cnt,
      logs: db.prepare(`SELECT COUNT(*) AS cnt FROM activity_logs`).get().cnt
    },
    last_backup: lastBackup || null
  });
});

app.get('/api/admin/backup-db', authenticate, requireAdmin, (req, res) => {
  try {
    // Flush WAL into the main SQLite file so the backup is 100% consistent
    db.exec(`PRAGMA wal_checkpoint(TRUNCATE);`);
  } catch (err) {
    console.error('WAL checkpoint warning:', err.message);
  }
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  const filename = `ppit-doc-backup_${stamp}.db`;
  if (WORKSPACE_DB_DIR) {
    const download = path.join(os.tmpdir(), `ppit-workspaces-${crypto.randomUUID()}.db`);
    snapshotWorkspaceDatabase(db, download);
    logActivity(req.user, 'BACKUP', 'system', null, filename);
    return res.download(download, filename, (error) => {
      fs.unlink(download, () => {});
      if (error && !res.headersSent) res.status(500).end();
    });
  }
  logActivity(req.user, 'BACKUP', 'system', null, `ดาวน์โหลดไฟล์สำรองฐานข้อมูล (${filename})`);
  res.download(DB_PATH, filename);
});

app.get('/api/audit-logs', authenticate, requireAdmin, (req, res) => {
  const { q = '', action = '', entity_type = '', username = '', date_from = '', date_to = '', limit = '200' } = req.query;
  let sql = `SELECT * FROM activity_logs WHERE 1=1`;
  const params = [];

  if (q.trim()) {
    const like = `%${q.trim()}%`;
    sql += ` AND (detail LIKE ? OR username LIKE ? OR action LIKE ? OR entity_type LIKE ?)`;
    params.push(like, like, like, like);
  }
  if (action) {
    sql += ` AND action = ?`;
    params.push(action);
  }
  if (entity_type) {
    sql += ` AND entity_type = ?`;
    params.push(entity_type);
  }
  if (username) {
    sql += ` AND username = ?`;
    params.push(username);
  }
  if (date_from) {
    sql += ` AND substr(created_at, 1, 10) >= ?`;
    params.push(date_from);
  }
  if (date_to) {
    sql += ` AND substr(created_at, 1, 10) <= ?`;
    params.push(date_to);
  }

  const maxRows = Math.min(1000, Math.max(10, parseInt(limit, 10) || 200));
  sql += ` ORDER BY id DESC LIMIT ?`;
  params.push(maxRows);

  const rows = db.prepare(sql).all(...params);
  const actions = db.prepare(`SELECT DISTINCT action FROM activity_logs ORDER BY action`).all().map((r) => r.action);
  const entities = db.prepare(`SELECT DISTINCT entity_type FROM activity_logs ORDER BY entity_type`).all().map((r) => r.entity_type);
  const usernames = db.prepare(`SELECT DISTINCT username FROM activity_logs WHERE username IS NOT NULL ORDER BY username`).all().map((r) => r.username);

  res.json({ data: rows, facets: { actions, entities, usernames } });
});

app.get('/api/admin/export-audit-logs', authenticate, requireAdmin, (req, res) => {
  const rows = db
    .prepare(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 2000`)
    .all()
    .map((r, idx) => ({
      'ลำดับ': idx + 1,
      'วัน-เวลา': r.created_at,
      'ผู้ใช้งาน': r.username,
      'การกระทำ': r.action,
      'หมวดข้อมูล': r.entity_type,
      'รายละเอียด': r.detail
    }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'AuditLog');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="audit_logs_${dateStamp}.xlsx"`);
  res.send(buffer);
});

// =========================
// PARTNERS / CUSTOMERS REGISTRY (GOV & PRIVATE)
// Contracts are linked to partners by contracts.partner_id (set automatically by DB triggers
// from the agency name / partner aliases — see db.js).
// =========================
function savePartnerContacts(partnerId, contacts) {
  if (!Array.isArray(contacts)) return;
  db.prepare(`DELETE FROM partner_contacts WHERE partner_id = ?`).run(partnerId);
  const insertContact = db.prepare(`
    INSERT INTO partner_contacts (partner_id, full_name, position, department, phone, email, line_id, is_primary, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const ct of contacts) {
    const fullName = String(ct?.full_name || '').trim();
    if (!fullName) continue;
    insertContact.run(
      partnerId,
      fullName,
      String(ct?.position || '').trim(),
      String(ct?.department || '').trim(),
      String(ct?.phone || '').trim(),
      String(ct?.email || '').trim(),
      String(ct?.line_id || '').trim(),
      ct?.is_primary ? 1 : 0,
      String(ct?.notes || '').trim()
    );
  }
}

app.get('/api/partners/next-code', authenticate, (req, res) => {
  const sector = req.query.sector === 'private' ? 'private' : 'government';
  res.json({ partner_code: generateNextPartnerCode(sector) });
});

app.get('/api/partners/summary', authenticate, (req, res) => {
  const summary = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN sector = 'government' THEN 1 ELSE 0 END) AS government_count,
         SUM(CASE WHEN sector = 'private' THEN 1 ELSE 0 END) AS private_count,
         SUM(CASE WHEN partner_role IN ('customer', 'both') THEN 1 ELSE 0 END) AS customer_count,
         SUM(CASE WHEN partner_role IN ('vendor', 'both') THEN 1 ELSE 0 END) AS vendor_count,
         SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_count
       FROM partners`
    )
    .get();
  const unlinked = db
    .prepare(`SELECT COUNT(*) AS c FROM contracts WHERE partner_id IS NULL`)
    .get().c;
  res.json({ summary: { ...summary, unlinked_contracts: unlinked } });
});

app.get('/api/partners/duplicates', authenticate, (req, res) => {
  res.json({ data: findDuplicatePartners(2) });
});

app.get('/api/partners/lookup-tax-id/:taxId', authenticate, async (req, res) => {
  const taxId = normalizeTaxIdDigits(req.params.taxId);
  if (!/^\d{13}$/.test(taxId)) {
    return res.status(400).json({ error: 'กรุณาระบุเลขผู้เสียภาษี 13 หลักให้ครบถ้วน' });
  }

  const excludeId = Number(req.query.exclude_id || 0);
  const existing = db
    .prepare(
      `SELECT id, partner_code, name, sector, org_type, tax_id, branch_code, is_active
       FROM partners
       WHERE REPLACE(REPLACE(COALESCE(tax_id, ''), '-', ''), ' ', '') = ?
         AND (? = 0 OR id != ?)
       ORDER BY id ASC
       LIMIT 5`
    )
    .all(taxId, excludeId, excludeId);

  if (req.query.skip_external === '1') {
    return res.json({
      ok: true,
      tax_id: taxId,
      existing,
      found: false,
      source: 'local',
      data: null,
      meta: null,
      message: existing.length ? 'พบเลขผู้เสียภาษีนี้ในระบบแล้ว' : 'ยังไม่พบในระบบ'
    });
  }

  const [dbd, rd] = await Promise.all([
    lookupDbdByTaxId(taxId),
    lookupRdVatBranches(taxId, { start: 0, limit: 15 })
  ]);
  res.json({
    ok: true,
    tax_id: taxId,
    existing,
    ...dbd,
    branches: rd.branches || [],
    branches_has_more: Boolean(rd.has_more),
    branches_next_start: rd.next_start || 0
  });
});

app.get('/api/partners/lookup-branches/:taxId', authenticate, async (req, res) => {
  const taxId = normalizeTaxIdDigits(req.params.taxId);
  if (!/^\d{13}$/.test(taxId)) {
    return res.status(400).json({ error: 'กรุณาระบุเลขผู้เสียภาษี 13 หลักให้ครบถ้วน' });
  }
  const start = Math.max(0, parseInt(req.query.start || '0', 10) || 0);
  const limit = Math.min(25, Math.max(1, parseInt(req.query.limit || '15', 10) || 15));
  const branchNo = req.query.branch_no !== undefined ? String(req.query.branch_no).trim() : null;
  const rd = await lookupRdVatBranches(taxId, { start, limit, branchNo });
  res.json({
    ok: true,
    tax_id: taxId,
    branches: rd.branches || [],
    has_more: Boolean(rd.has_more),
    next_start: rd.next_start || 0
  });
});

app.post('/api/partners/bulk-lookup-tax-id', authenticate, async (req, res) => {
  try {
    const rawList = Array.isArray(req.body?.tax_ids) ? req.body.tax_ids : [];
    const taxIds = Array.from(
      new Set(
        rawList
          .map((v) => normalizeTaxIdDigits(v))
          .filter((d) => /^\d{13}$/.test(d))
      )
    ).slice(0, 50);

    if (taxIds.length === 0) {
      return res.status(400).json({ error: 'กรุณาระบุเลขผู้เสียภาษี 13 หลัก อย่างน้อย 1 รายการ' });
    }

    const stmtExisting = db.prepare(
      `SELECT id, partner_code, name, sector, org_type, tax_id, branch_code, is_active
       FROM partners
       WHERE REPLACE(REPLACE(COALESCE(tax_id, ''), '-', ''), ' ', '') = ?
       ORDER BY id ASC
       LIMIT 5`
    );

    const items = [];
    for (let i = 0; i < taxIds.length; i += 3) {
      const chunk = taxIds.slice(i, i + 3);
      const chunkResults = await Promise.all(
        chunk.map(async (digits) => {
          const existing = stmtExisting.all(digits);
          try {
            const [dbd, rdCheck] = await Promise.all([
              lookupDbdByTaxId(digits),
              hasMultipleRdBranches(digits)
            ]);
            return { tax_id: digits, existing, has_branches: rdCheck.has_branches, ...dbd };
          } catch (err) {
            return {
              tax_id: digits,
              existing,
              found: false,
              data: null,
              meta: null,
              message: err?.message || 'ค้นหาข้อมูลไม่สำเร็จ'
            };
          }
        })
      );
      items.push(...chunkResults);
    }

    const found_count = items.filter((it) => it.found && it.data).length;
    const existing_count = items.filter((it) => it.existing && it.existing.length > 0).length;
    const ready_count = items.filter((it) => it.found && it.data && (!it.existing || it.existing.length === 0)).length;
    const not_found_count = items.filter((it) => !it.found || !it.data).length;

    res.json({
      ok: true,
      total: items.length,
      found_count,
      ready_count,
      existing_count,
      not_found_count,
      items
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'ค้นหาข้อมูลจาก DBD ไม่สำเร็จ' });
  }
});

app.get('/api/partners', authenticate, (req, res) => {
  const { sector, partner_role, org_type, province, search, active_only } = req.query;
  const where = [];
  const params = [];

  if (sector && ['government', 'private'].includes(sector)) {
    where.push(`p.sector = ?`);
    params.push(sector);
  }
  if (partner_role && ['customer', 'vendor', 'both'].includes(partner_role)) {
    where.push(`(p.partner_role = ? OR p.partner_role = 'both')`);
    params.push(partner_role);
  }
  if (org_type) {
    where.push(`p.org_type = ?`);
    params.push(org_type);
  }
  if (province) {
    where.push(`p.province = ?`);
    params.push(province);
  }
  if (active_only === '1' || active_only === 'true') {
    where.push(`p.is_active = 1`);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push(
      `(p.partner_code LIKE ? OR p.name LIKE ? OR p.short_name LIKE ? OR p.tax_id LIKE ? OR p.dept_code LIKE ? OR p.contact_name LIKE ? OR p.province LIKE ?)`
    );
    params.push(q, q, q, q, q, q, q);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM contracts c WHERE c.partner_id = p.id) AS contract_count,
        (SELECT COUNT(*) FROM incoming_documents i WHERE i.partner_id = p.id) AS incoming_count,
        (SELECT COUNT(*) FROM outgoing_documents o WHERE COALESCE(o.partner_id, (SELECT c.partner_id FROM contracts c WHERE c.id = o.reference_contract_id)) = p.id) AS outgoing_count,
        (SELECT COUNT(*) FROM partner_contacts pc WHERE pc.partner_id = p.id) AS contacts_count
       FROM partners p
       ${whereSql}
       ORDER BY p.is_active DESC, p.sector ASC, p.name ASC`
    )
    .all(...params);

  res.json({ data: rows });
});

app.get('/api/partners/:id', authenticate, (req, res) => {
  const p = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(req.params.id);
  if (!p) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้า' });

  const contacts = db
    .prepare(`SELECT * FROM partner_contacts WHERE partner_id = ? ORDER BY is_primary DESC, id ASC`)
    .all(p.id);
  const aliases = db
    .prepare(`SELECT alias FROM partner_aliases WHERE partner_id = ? ORDER BY id ASC`)
    .all(p.id)
    .map((a) => a.alias);

  const canViewValues = Boolean(req.user?.permissions?.view_contract_values);
  const linkedContracts = db
    .prepare(
      `SELECT id, ref_no, contract_no, contract_type, title, status, sign_date, delivery_date, contract_value
       FROM contracts WHERE partner_id = ?
       ORDER BY ${contractRefSortExpr('contracts')} DESC, id DESC LIMIT 50`
    )
    .all(p.id)
    .map((c) => (canViewValues ? c : { ...c, contract_value: null }));

  const linkedIncoming = db
    .prepare(
      `SELECT id, doc_number, received_date, doc_date, sender_doc_no, subject, status
       FROM incoming_documents WHERE partner_id = ?
       ORDER BY id DESC LIMIT 50`
    )
    .all(p.id);

  const linkedOutgoing = db
    .prepare(
      `SELECT o.id, o.doc_number, o.doc_date, o.category, o.subject, o.status, o.approval_status
       FROM outgoing_documents o
       LEFT JOIN contracts c ON o.reference_contract_id = c.id
       WHERE COALESCE(o.partner_id, c.partner_id) = ?
       ORDER BY o.id DESC LIMIT 50`
    )
    .all(p.id);

  res.json({
    data: {
      ...p,
      contacts,
      aliases,
      contracts: linkedContracts,
      incoming: linkedIncoming,
      outgoing: linkedOutgoing
    }
  });
});

app.post('/api/partners/:id/merge', authenticate, requireAdmin, (req, res) => {
  try {
    const result = mergePartners(req.params.id, req.body?.drop_id);
    logActivity(
      req.user,
      'MERGE',
      'partners',
      result.kept.id,
      `รวมคู่ค้า ${result.dropped.partner_code} "${result.dropped.name}" เข้ากับ ${result.kept.partner_code} "${result.kept.name}" (ย้ายสัญญา ${result.contracts_moved} ฉบับ)`,
      req
    );
    res.json({ message: 'รวมรายการคู่ค้าเรียบร้อยแล้ว', ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/partners/sync-from-contracts', authenticate, (req, res) => {
  const result = syncPartnersFromContracts(req.user.id);
  logActivity(req.user, 'SYNC', 'partners', null, `นำเข้าคู่ค้า/ลูกค้าจากทะเบียนสัญญาเพิ่ม ${result.created} รายการ`, req);
  res.json({ message: `ซิงค์ข้อมูลคู่ค้า/ลูกค้าจากทะเบียนสัญญาเรียบร้อย (เพิ่มใหม่ ${result.created} รายการ)`, ...result });
});

function composePartnerStreetLine({
  address_no = '',
  address_building = '',
  address_soi = '',
  address_road = ''
} = {}) {
  const clean = (v) => String(v || '').trim();
  const houseNo = clean(address_no).replace(/^(?:บ้านเลขที่|เลขที่)\s*/i, '');
  const building = clean(address_building);
  const soi = clean(address_soi).replace(/^(?:ซอย|ซ\.)\s*/i, '');
  const road = clean(address_road).replace(/^(?:ถนน|ถ\.)\s*/i, '');

  return [
    houseNo,
    building,
    soi ? `ซ.${soi}` : '',
    road ? `ถ.${road}` : ''
  ]
    .filter(Boolean)
    .join(' ');
}

function composePartnerAddress({
  address_line = '',
  address_no = '',
  address_building = '',
  address_moo = '',
  address_soi = '',
  address_road = '',
  address_subdistrict = '',
  address_district = '',
  province = '',
  postal_code = ''
} = {}) {
  const clean = (v) => String(v || '').trim();
  const houseNo = clean(address_no).replace(/^(?:บ้านเลขที่|เลขที่)\s*/i, '');
  const building = clean(address_building);
  const soi = clean(address_soi).replace(/^(?:ซอย|ซ\.)\s*/i, '');
  const road = clean(address_road).replace(/^(?:ถนน|ถ\.)\s*/i, '');
  const line = clean(address_line);
  const moo = clean(address_moo).replace(/^(?:หมู่ที่|หมู่|ม\.)\s*/i, '');
  const sub = clean(address_subdistrict).replace(/^(?:แขวง|ตำบล|ต\.)\s*/i, '');
  const dist = clean(address_district).replace(/^(?:เขต|อำเภอ|อ\.)\s*/i, '');
  const prov = clean(province).replace(/^(?:จังหวัด|จ\.)\s*/i, '');
  const zip = clean(postal_code);
  const isBkk = /กรุงเทพ|กทม/i.test(prov);
  const hasGranular = Boolean(houseNo || building || soi || road);

  return (
    hasGranular
      ? [
          houseNo,
          building,
          moo ? `หมู่ที่ ${moo}` : '',
          soi ? `ซ.${soi}` : '',
          road ? `ถ.${road}` : '',
          sub ? `${isBkk ? 'แขวง' : 'ต.'}${sub}` : '',
          dist ? `${isBkk ? 'เขต' : 'อ.'}${dist}` : '',
          prov ? (isBkk ? 'กรุงเทพมหานคร' : `จ.${prov}`) : '',
          zip
        ]
      : [
          line,
          moo ? `หมู่ที่ ${moo}` : '',
          sub ? `${isBkk ? 'แขวง' : 'ต.'}${sub}` : '',
          dist ? `${isBkk ? 'เขต' : 'อ.'}${dist}` : '',
          prov ? (isBkk ? 'กรุงเทพมหานคร' : `จ.${prov}`) : '',
          zip
        ]
  )
    .filter(Boolean)
    .join(' ');
}

function parseNullableNum(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(String(val).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

app.post('/api/partners', authenticate, (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อหน่วยงาน / บริษัท' });

  const sector = b.sector === 'private' ? 'private' : 'government';
  const partnerRole = ['customer', 'vendor', 'both'].includes(b.partner_role) ? b.partner_role : 'customer';
  const partnerCode = String(b.partner_code || '').trim() || generateNextPartnerCode(sector);

  const dupCode = db.prepare(`SELECT id FROM partners WHERE partner_code = ?`).get(partnerCode);
  if (dupCode) return res.status(409).json({ error: `รหัส ${partnerCode} ถูกใช้งานแล้ว` });

  const nameEn = String(b.name_en || '').trim();
  const dbdStatus = String(b.dbd_status || '').trim();
  const registerDate = String(b.register_date || '').trim();
  const registerCapital = parseNullableNum(b.register_capital);
  const paidUpCapital = parseNullableNum(b.paid_up_capital);
  const tsicCode = String(b.tsic_code || '').trim();
  const businessObjective = String(b.business_objective || '').trim();
  const dbdSyncedAt =
    String(b.dbd_synced_at || '').trim() ||
    (dbdStatus || tsicCode || registerCapital !== null ? new Date().toISOString() : '');

  const addressNo = String(b.address_no || '').trim();
  const addressBuilding = String(b.address_building || '').trim();
  const addressMoo = String(b.address_moo || '').trim();
  const addressSoi = String(b.address_soi || '').trim();
  const addressRoad = String(b.address_road || '').trim();
  const hasGranularStreet = Boolean(addressNo || addressBuilding || addressSoi || addressRoad);
  const addressLine =
    String(b.address_line || '').trim() ||
    (hasGranularStreet
      ? composePartnerStreetLine({
          address_no: addressNo,
          address_building: addressBuilding,
          address_soi: addressSoi,
          address_road: addressRoad
        })
      : '');
  const addressSubdistrict = String(b.address_subdistrict || '').trim();
  const addressDistrict = String(b.address_district || '').trim();
  const province = String(b.province || '').trim();
  const postalCode = String(b.postal_code || '').trim();
  const hasStructuredAddr = Boolean(
    addressLine || hasGranularStreet || addressMoo || addressSubdistrict || addressDistrict || postalCode
  );
  const resolvedAddress =
    String(b.address || '').trim() ||
    (hasStructuredAddr
      ? composePartnerAddress({
          address_line: addressLine,
          address_no: addressNo,
          address_building: addressBuilding,
          address_moo: addressMoo,
          address_soi: addressSoi,
          address_road: addressRoad,
          address_subdistrict: addressSubdistrict,
          address_district: addressDistrict,
          province,
          postal_code: postalCode
        })
      : '');

  try {
    const info = db
      .prepare(
        `INSERT INTO partners (
          partner_code, sector, org_type, partner_role, name, short_name, tax_id, branch_code, dept_code,
          name_en, dbd_status, register_date, register_capital, paid_up_capital, tsic_code, business_objective, dbd_synced_at,
          address, address_line, address_no, address_building, address_moo, address_soi, address_road, address_subdistrict, address_district, province, postal_code,
          phone, email, website, credit_term_days, payment_method,
          bank_name, bank_account_no, bank_account_name,
          contact_name, contact_position, contact_phone, contact_email, contact_line,
          notes, is_active, created_by
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?
        )`
      )
      .run(
        partnerCode,
        sector,
        String(b.org_type || '').trim(),
        partnerRole,
        name,
        String(b.short_name || '').trim(),
        String(b.tax_id || '').trim(),
        String(b.branch_code || 'สำนักงานใหญ่').trim(),
        String(b.dept_code || '').trim(),
        nameEn,
        dbdStatus,
        registerDate,
        registerCapital,
        paidUpCapital,
        tsicCode,
        businessObjective,
        dbdSyncedAt,
        resolvedAddress,
        addressLine,
        addressNo,
        addressBuilding,
        addressMoo,
        addressSoi,
        addressRoad,
        addressSubdistrict,
        addressDistrict,
        province,
        postalCode,
        String(b.phone || '').trim(),
        String(b.email || '').trim(),
        String(b.website || '').trim(),
        Number.isFinite(Number(b.credit_term_days)) ? parseInt(b.credit_term_days, 10) : 30,
        String(b.payment_method || '').trim(),
        String(b.bank_name || '').trim(),
        String(b.bank_account_no || '').trim(),
        String(b.bank_account_name || '').trim(),
        String(b.contact_name || '').trim(),
        String(b.contact_position || '').trim(),
        String(b.contact_phone || '').trim(),
        String(b.contact_email || '').trim(),
        String(b.contact_line || '').trim(),
        String(b.notes || '').trim(),
        b.is_active === 0 || b.is_active === false ? 0 : 1,
        req.user.id
      );

    const newId = Number(info.lastInsertRowid);
    if (Array.isArray(b.contacts)) {
      savePartnerContacts(newId, b.contacts);
    }

    const created = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(newId);
    logActivity(req.user, 'CREATE', 'partners', newId, `เพิ่มคู่ค้า/ลูกค้า: ${partnerCode} ${name}`, req);
    res.status(201).json({ data: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/partners/:id', authenticate, (req, res) => {
  const existing = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้า' });

  const b = req.body || {};
  const name = b.name !== undefined ? String(b.name).trim() : existing.name;
  if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อหน่วยงาน / บริษัท' });

  const sector = b.sector !== undefined ? (b.sector === 'private' ? 'private' : 'government') : existing.sector;
  const partnerRole =
    b.partner_role !== undefined && ['customer', 'vendor', 'both'].includes(b.partner_role)
      ? b.partner_role
      : existing.partner_role;
  const partnerCode = b.partner_code !== undefined ? String(b.partner_code).trim() || existing.partner_code : existing.partner_code;

  const dupCode = db.prepare(`SELECT id FROM partners WHERE partner_code = ? AND id != ?`).get(partnerCode, existing.id);
  if (dupCode) return res.status(409).json({ error: `รหัส ${partnerCode} ถูกใช้งานแล้ว` });

  const nameEn = b.name_en !== undefined ? String(b.name_en || '').trim() : (existing.name_en || '');
  const dbdStatus = b.dbd_status !== undefined ? String(b.dbd_status || '').trim() : (existing.dbd_status || '');
  const registerDate =
    b.register_date !== undefined ? String(b.register_date || '').trim() : (existing.register_date || '');
  const registerCapital =
    b.register_capital !== undefined ? parseNullableNum(b.register_capital) : existing.register_capital;
  const paidUpCapital =
    b.paid_up_capital !== undefined ? parseNullableNum(b.paid_up_capital) : existing.paid_up_capital;
  const tsicCode = b.tsic_code !== undefined ? String(b.tsic_code || '').trim() : (existing.tsic_code || '');
  const businessObjective =
    b.business_objective !== undefined
      ? String(b.business_objective || '').trim()
      : (existing.business_objective || '');
  const dbdSyncedAt =
    b.dbd_synced_at !== undefined ? String(b.dbd_synced_at || '').trim() : (existing.dbd_synced_at || '');

  const addressNo = b.address_no !== undefined ? String(b.address_no || '').trim() : (existing.address_no || '');
  const addressBuilding =
    b.address_building !== undefined ? String(b.address_building || '').trim() : (existing.address_building || '');
  const addressMoo = b.address_moo !== undefined ? String(b.address_moo || '').trim() : (existing.address_moo || '');
  const addressSoi = b.address_soi !== undefined ? String(b.address_soi || '').trim() : (existing.address_soi || '');
  const addressRoad = b.address_road !== undefined ? String(b.address_road || '').trim() : (existing.address_road || '');
  const hasGranularPatch =
    b.address_no !== undefined ||
    b.address_building !== undefined ||
    b.address_soi !== undefined ||
    b.address_road !== undefined;
  const addressLine =
    b.address_line !== undefined
      ? String(b.address_line || '').trim()
      : hasGranularPatch
      ? composePartnerStreetLine({
          address_no: addressNo,
          address_building: addressBuilding,
          address_soi: addressSoi,
          address_road: addressRoad
        })
      : existing.address_line || '';
  const addressSubdistrict =
    b.address_subdistrict !== undefined ? String(b.address_subdistrict || '').trim() : (existing.address_subdistrict || '');
  const addressDistrict =
    b.address_district !== undefined ? String(b.address_district || '').trim() : (existing.address_district || '');
  const province = b.province !== undefined ? String(b.province || '').trim() : (existing.province || '');
  const postalCode = b.postal_code !== undefined ? String(b.postal_code || '').trim() : (existing.postal_code || '');

  const hasStructuredPatch =
    hasGranularPatch ||
    b.address_line !== undefined ||
    b.address_moo !== undefined ||
    b.address_subdistrict !== undefined ||
    b.address_district !== undefined ||
    b.postal_code !== undefined;
  const resolvedAddress =
    b.address !== undefined && String(b.address).trim()
      ? String(b.address).trim()
      : hasStructuredPatch
      ? composePartnerAddress({
          address_line: addressLine,
          address_no: addressNo,
          address_building: addressBuilding,
          address_moo: addressMoo,
          address_soi: addressSoi,
          address_road: addressRoad,
          address_subdistrict: addressSubdistrict,
          address_district: addressDistrict,
          province,
          postal_code: postalCode
        })
      : b.address !== undefined
      ? String(b.address).trim()
      : existing.address;

  db.prepare(
    `UPDATE partners SET
      partner_code = ?, sector = ?, org_type = ?, partner_role = ?, name = ?, short_name = ?,
      tax_id = ?, branch_code = ?, dept_code = ?,
      name_en = ?, dbd_status = ?, register_date = ?, register_capital = ?, paid_up_capital = ?, tsic_code = ?, business_objective = ?, dbd_synced_at = ?,
      address = ?, address_line = ?, address_no = ?, address_building = ?, address_moo = ?, address_soi = ?, address_road = ?, address_subdistrict = ?, address_district = ?, province = ?, postal_code = ?,
      phone = ?, email = ?, website = ?,
      credit_term_days = ?, payment_method = ?, bank_name = ?, bank_account_no = ?, bank_account_name = ?,
      contact_name = ?, contact_position = ?, contact_phone = ?, contact_email = ?, contact_line = ?,
      notes = ?, is_active = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?`
  ).run(
    partnerCode,
    sector,
    b.org_type !== undefined ? String(b.org_type).trim() : existing.org_type,
    partnerRole,
    name,
    b.short_name !== undefined ? String(b.short_name).trim() : existing.short_name,
    b.tax_id !== undefined ? String(b.tax_id).trim() : existing.tax_id,
    b.branch_code !== undefined ? String(b.branch_code).trim() : existing.branch_code,
    b.dept_code !== undefined ? String(b.dept_code).trim() : existing.dept_code,
    nameEn,
    dbdStatus,
    registerDate,
    registerCapital,
    paidUpCapital,
    tsicCode,
    businessObjective,
    dbdSyncedAt,
    resolvedAddress,
    addressLine,
    addressNo,
    addressBuilding,
    addressMoo,
    addressSoi,
    addressRoad,
    addressSubdistrict,
    addressDistrict,
    province,
    postalCode,
    b.phone !== undefined ? String(b.phone).trim() : existing.phone,
    b.email !== undefined ? String(b.email).trim() : existing.email,
    b.website !== undefined ? String(b.website).trim() : existing.website,
    b.credit_term_days !== undefined ? parseInt(b.credit_term_days, 10) || 0 : existing.credit_term_days,
    b.payment_method !== undefined ? String(b.payment_method).trim() : existing.payment_method,
    b.bank_name !== undefined ? String(b.bank_name).trim() : existing.bank_name,
    b.bank_account_no !== undefined ? String(b.bank_account_no).trim() : existing.bank_account_no,
    b.bank_account_name !== undefined ? String(b.bank_account_name).trim() : existing.bank_account_name,
    b.contact_name !== undefined ? String(b.contact_name).trim() : existing.contact_name,
    b.contact_position !== undefined ? String(b.contact_position).trim() : existing.contact_position,
    b.contact_phone !== undefined ? String(b.contact_phone).trim() : existing.contact_phone,
    b.contact_email !== undefined ? String(b.contact_email).trim() : existing.contact_email,
    b.contact_line !== undefined ? String(b.contact_line).trim() : existing.contact_line,
    b.notes !== undefined ? String(b.notes).trim() : existing.notes,
    b.is_active !== undefined ? (b.is_active === 0 || b.is_active === false ? 0 : 1) : existing.is_active,
    existing.id
  );

  if (Array.isArray(b.contacts)) {
    savePartnerContacts(existing.id, b.contacts);
  }

  const updated = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(existing.id);
  logActivity(req.user, 'UPDATE', 'partners', existing.id, `แก้ไขคู่ค้า/ลูกค้า: ${partnerCode} ${name}`, req);
  res.json({ data: updated });
});

app.post('/api/partners/:id/sync-dbd', authenticate, async (req, res) => {
  const existing = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้า' });

  const taxId = normalizeTaxIdDigits(existing.tax_id);
  if (!/^\d{13}$/.test(taxId)) {
    return res.status(400).json({ error: 'คู่ค้ารายนี้ยังไม่มีเลขผู้เสียภาษี 13 หลัก' });
  }

  const dbd = await lookupDbdByTaxId(taxId, { forceRefresh: true });
  if (!dbd.found || !dbd.data) {
    return res.json({ ok: false, ...dbd });
  }

  const d = dbd.data;
  const shouldFillAddress =
    req.body?.update_address === true ||
    (!existing.address && !existing.address_line && !existing.address_no);

  if (shouldFillAddress) {
    const resolvedAddress = composePartnerAddress(d);
    db.prepare(
      `UPDATE partners SET
        name_en = ?, dbd_status = ?, register_date = ?, register_capital = ?, paid_up_capital = ?,
        tsic_code = ?, business_objective = ?, dbd_synced_at = datetime('now', 'localtime'),
        address = ?, address_line = ?, address_no = ?, address_building = ?, address_moo = ?,
        address_soi = ?, address_road = ?, address_subdistrict = ?, address_district = ?,
        province = ?, postal_code = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?`
    ).run(
      d.name_en || existing.name_en || '',
      d.dbd_status || '',
      d.register_date || '',
      d.register_capital ?? null,
      d.paid_up_capital ?? null,
      d.tsic_code || '',
      d.business_objective || '',
      resolvedAddress,
      d.address_line || '',
      d.address_no || '',
      d.address_building || '',
      d.address_moo || '',
      d.address_soi || '',
      d.address_road || '',
      d.address_subdistrict || '',
      d.address_district || '',
      d.province || '',
      d.postal_code || '',
      existing.id
    );
  } else {
    db.prepare(
      `UPDATE partners SET
        name_en = ?, dbd_status = ?, register_date = ?, register_capital = ?, paid_up_capital = ?,
        tsic_code = ?, business_objective = ?, dbd_synced_at = datetime('now', 'localtime'),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?`
    ).run(
      d.name_en || existing.name_en || '',
      d.dbd_status || '',
      d.register_date || '',
      d.register_capital ?? null,
      d.paid_up_capital ?? null,
      d.tsic_code || '',
      d.business_objective || '',
      existing.id
    );
  }

  const updated = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(existing.id);
  logActivity(req.user, 'SYNC_DBD', 'partners', existing.id, `อัปเดตข้อมูล DBD: ${existing.partner_code} (${d.dbd_status || 'สำเร็จ'})`, req);
  res.json({
    ok: true,
    found: true,
    data: updated,
    meta: dbd.meta,
    address_filled: shouldFillAddress,
    message: 'อัปเดตข้อมูลล่าสุดจากกรมพัฒนาธุรกิจการค้า (DBD) เรียบร้อยแล้ว'
  });
});

app.post('/api/partners/bulk-delete', authenticate, requirePermission('can_delete'), (req, res) => {
  const ids = Array.from(
    new Set(
      (Array.isArray(req.body?.ids) ? req.body.ids : [])
        .map((v) => parseInt(v, 10))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );
  if (ids.length === 0) {
    return res.status(400).json({ error: 'กรุณาเลือกรายการที่ต้องการลบอย่างน้อย 1 รายการ' });
  }
  const placeholders = ids.map(() => '?').join(',');
  try {
    db.exec('BEGIN IMMEDIATE');
    const info = db.prepare(`DELETE FROM partners WHERE id IN (${placeholders})`).run(...ids);
    db.exec('COMMIT');
    const deleted = info.changes || 0;
    logActivity(req.user, 'DELETE', 'partners', null, `ลบคู่ค้า/ลูกค้าหลายรายการ (${deleted} รายการ)`, req);
    res.json({ ok: true, deleted, message: `ลบข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว ${deleted} รายการ` });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    const isFk = /FOREIGN KEY/i.test(err?.message || '');
    res.status(isFk ? 409 : 500).json({
      error: isFk
        ? 'ไม่สามารถลบบางรายการได้เนื่องจากมีการอ้างอิงอยู่ในสัญญาหรือเอกสารอื่น'
        : `ลบข้อมูลไม่สำเร็จ: ${err?.message || 'เกิดข้อผิดพลาด'}`
    });
  }
});

app.delete('/api/partners/:id', authenticate, requirePermission('can_delete'), (req, res) => {
  const existing = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้า' });
  db.prepare(`DELETE FROM partners WHERE id = ?`).run(existing.id);
  logActivity(req.user, 'DELETE', 'partners', existing.id, `ลบคู่ค้า/ลูกค้า: ${existing.partner_code} ${existing.name}`, req);
  res.json({ message: 'ลบข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว' });
});

// =========================
// SERVE FRONTEND STATIC BUILD
// =========================
if (fs.existsSync(CLIENT_DIST_DIR)) {
  function sendWorkspaceClient(res, entry, { onPort, centralLogin = false, title = entry.name }) {
    const portMeta = onPort
      ? `<meta name="ppit-workspace-ports" content="1"><meta name="ppit-hub-origin" content="${new URL(hubOrigin).origin}">`
      : centralLogin ? '<meta name="ppit-hub-login" content="1">' : '';
    const pageTitle = centralLogin ? `${title} — เข้าสู่ระบบ` : title;
    const html = fs.readFileSync(path.join(CLIENT_DIST_DIR, 'index.html'), 'utf8')
      .replace(/<title>[^<]*<\/title>/, `<meta name="ppit-workspace" content="${entry.key}">${portMeta}<title>${pageTitle}</title>`);
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(html);
  }

  function sendWorkspaceHome(req, res, entry) {
    if (!readHubCookie(req)) return res.redirect(new URL('/login', hubOrigin).href);
    return sendWorkspaceClient(res, entry, { onPort: true });
  }

  app.get('/__hub/login', (req, res) => {
    if (!isHubRequest(req)) return res.sendStatus(404);
    return sendWorkspaceClient(res, { key: 'system', name: 'PPIT-System' }, { centralLogin: true });
  });

  app.get(['/', '/index.html'], (req, res, next) => {
    const entry = workspaceEntry(req);
    if (!entry) return next();
    return sendWorkspaceHome(req, res, entry);
  });

  const entries = [...workspacePorts.values()];
  app.get(['/login', ...entries.map((entry) => entry.path)], (req, res, next) => {
    const pathname = req.path.toLowerCase().replace(/\/$/, '');
    const requested = entries.find((entry) => entry.path === pathname);
    const onPort = workspaceEntry(req);
    if (onPort) {
      const query = req.query.page && typeof req.query.page === 'string'
        ? `?${new URLSearchParams({ page: req.query.page })}`
        : '';
      return res.redirect(`/${query}`);
    }
    const entry = onPort || requested;
    if (!entry) return next();

    const title = entry.key === 'doc' && req.query.page === 'access_admin' ? 'PPIT-System' : entry.name;
    return sendWorkspaceClient(res, entry, { onPort, title });
  });

  const assetGzipCache = new Map();
  const MIME_MAP = {
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.json': 'application/json; charset=utf-8'
  };

  // Serve compressed cached static assets under /assets/ and /fonts/*.css
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !String(req.headers['accept-encoding'] || '').includes('gzip')) {
      return next();
    }
    if (!req.path.startsWith('/assets/') && !req.path.startsWith('/fonts/')) return next();
    const ext = path.extname(req.path).toLowerCase();
    const contentType = MIME_MAP[ext];
    if (!contentType) return next();

    const rel = req.path.replace(/^\/+/, '');
    const fullPath = path.resolve(CLIENT_DIST_DIR, rel);
    if (!fullPath.startsWith(CLIENT_DIST_DIR + path.sep) || !fs.existsSync(fullPath)) return next();

    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) return next();
      let cached = assetGzipCache.get(fullPath);
      if (!cached || cached.mtimeMs !== stat.mtimeMs) {
        cached = {
          mtimeMs: stat.mtimeMs,
          gz: zlib.gzipSync(fs.readFileSync(fullPath), { level: 6 })
        };
        assetGzipCache.set(fullPath, cached);
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader(
        'Cache-Control',
        req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=604800'
      );
      return res.send(cached.gz);
    } catch {
      return next();
    }
  });

  app.use(
    express.static(CLIENT_DIST_DIR, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (filePath.includes(`${path.sep}fonts${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=604800');
        }
      }
    })
  );

  // Never serve index.html for missing JS/CSS/font files (prevents MIME mismatch on stale cache)
  app.get(/^\/(assets|fonts)\//, (req, res) => {
    res.status(404).end();
  });

  app.get(/^\/(?!api\/).*/, (req, res) => {
    const entry = workspaceEntry(req);
    if (entry && req.path !== '/verify') return sendWorkspaceHome(req, res, entry);
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
  });
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

const bindHost = process.env.PPIT_BIND_HOST || '0.0.0.0';
const ports = WORKSPACE_PORTS.size ? [...WORKSPACE_PORTS.keys()] : [process.env.PORT || 3000];
backupService.startScheduler();
notifierService.startNotificationScheduler();
egpRssService.startEgpSyncScheduler();
for (const port of ports) {
  app.listen(port, bindHost, () => {
    const localHost = bindHost === '0.0.0.0' ? 'localhost' : bindHost;
    const entry = WORKSPACE_PORTS.get(port);
    console.log(`${entry?.name || 'PPIT Doc'}: http://${localHost}:${port}${entry?.path || ''}`);
    if (bindHost === '0.0.0.0') {
      for (const ip of getLanAddresses()) console.log(`Network: http://${ip}:${port}${entry?.path || ''}`);
    }
  }).on('error', (error) => {
    console.error(`PPIT could not listen on port ${port}: ${error.message}`);
    process.exit(1);
  });
}
