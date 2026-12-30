/**
 * Hardening, Auth & Modular Route Registration.
 * Registered BEFORE the legacy routes in index.js so guards and overrides take precedence.
 */
const zlib = require('zlib');
const bcrypt = require('bcryptjs');
const { db, logActivity } = require('./db');
const { signToken, issueFileTicket, authenticate, requireAdmin, requirePermission } = require('./auth');
const { resolvePermissions } = require('./permissions');
const { requireEntryPermission } = require('./workspaceEntry');
const { isHubRequest, sendSession, clearSession } = require('./hubSession');
const { createDownloadTicket } = require('./downloadTicket');
const registerReports = require('./reports');
const { startHttpsServer } = require('./httpsServer');
const { createRateLimiter, createFailureTracker } = require('./rateLimit');
const { registerOutgoingSecurityRoutes, formatVerifyCode } = require('../ppit-doc/server/routes/outgoingSecurityRoutes');
const { registerExcelRoutes } = require('./routes/excelRoutes');
const { registerAdminOpsRoutes } = require('./routes/adminOpsRoutes');
const { registerScannerAndAiRoutes } = require('./routes/scannerAndAiRoutes');
const { registerIncomingRoutes } = require('../ppit-doc/server/routes/incomingRoutes');
const { registerProjectRoutes } = require('./features/projects/routes/projectRoutes');
const { registerPasskeyRoutes, resolveRpConfig, ensurePasskeyUserId } = require('./routes/passkeyRoutes');
const { registerAuthCardRoutes } = require('./routes/authCardRoutes');
const { registerStorageRoutes } = require('./routes/storageRoutes');
const { registerProductAdvancedRoutes } = require('../ppit-sale/server/routes/productAdvancedRoutes');
const { registerSaleRoutes } = require('../ppit-sale/server/routes/saleRoutes');
const { registerPurchaseTaxRoutes } = require('../ppit-sale/server/routes/purchaseTaxRoutes');
const { registerInventoryRoutes } = require('../ppit-sale/server/routes/inventoryRoutes');
const { registerAccountingRoutes } = require('../ppit-sale/server/routes/accountingRoutes');
const { registerFinanceAdvancedRoutes } = require('../ppit-sale/server/routes/financeAdvancedRoutes');
const { registerPhase5Routes } = require('../ppit-sale/server/routes/phase5Routes');
const { registerErpSettingsRoutes } = require('../ppit-sale/server/routes/erpSettingsRoutes');
const { registerBranchWarehouseRoutes } = require('../ppit-sale/server/routes/branchWarehouseRoutes');
const { registerFlowAccountImportRoutes } = require('../ppit-sale/server/routes/flowaccountImportRoutes');
const { registerSalePartnerRoutes } = require('../ppit-sale/server/routes/salePartnerRoutes');
const { registerPeriodicReportRoutes } = require('../ppit-sale/server/routes/periodicReportRoutes');
const { registerErpExtendedRoutes } = require('../ppit-sale/server/routes/erpExtendedRoutes');
const { registerCommissionRoutes } = require('../ppit-sale/server/routes/commissionRoutes');
const { registerEgpRoutes } = require('../ppit-egp/server/routes/egpRoutes');

const WEAK_PASSWORDS = new Set(['admin1234', 'staff1234', '12345678', '123456789', 'password', '11111111', 'qwertyui']);
const IMG_RE = /^data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMG_CHARS = 3.2 * 1024 * 1024;

function passwordError(p) {
  const s = String(p || '');
  if (s.length < 8) return 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร';
  if (WEAK_PASSWORDS.has(s.toLowerCase())) return 'รหัสผ่านนี้คาดเดาง่ายเกินไป กรุณาตั้งรหัสผ่านใหม่';
  return '';
}

function badImage(v) {
  if (!v) return false;
  return !(typeof v === 'string' && v.length <= MAX_IMG_CHARS && IMG_RE.test(v));
}

const LOGIN_MAX = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const LOGIN_IP_MAX = 25;
const loginUserFails = createFailureTracker({ max: LOGIN_MAX, lockMs: LOGIN_LOCK_MS });
const loginIpFails = createFailureTracker({ max: LOGIN_IP_MAX, lockMs: LOGIN_LOCK_MS });
const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: parseInt(process.env.PPIT_API_RATE_LIMIT || '900', 10)
});

function formatAuthUser(user) {
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    department: user.department || '',
    must_change_password: !!user.must_change_password,
    permissions: resolvePermissions(user.role, user.permissions_json),
    passkey_user_id: user.passkey_user_id || ensurePasskeyUserId(user.id),
    last_login_at: user.last_login_at || ''
  };
}

module.exports = function registerHardening(app) {
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (req.path.startsWith('/api/auth')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Lightweight gzip compression for API JSON & text payloads (>= 1 KB)
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (!String(req.headers['accept-encoding'] || '').includes('gzip')) return next();
    const p = req.path || '';
    if (
      p.startsWith('/api/files') ||
      p.startsWith('/api/contracts/storage/file') ||
      p.startsWith('/api/admin/backups/') ||
      p === '/api/admin/backup-db' ||
      p === '/api/admin/export-audit-logs' ||
      p.startsWith('/api/export') ||
      p.startsWith('/api/sale/export') ||
      p.startsWith('/api/inventory/export') ||
      p.startsWith('/api/products/export') ||
      p === '/api/products/excel-template' ||
      p.startsWith('/api/tax/vat-export') ||
      p.startsWith('/api/tax/rd-prep') ||
      p.endsWith('/etax-xml') ||
      p === '/api/contracts/excel-template'
    ) {
      return next();
    }

    const origSend = res.send.bind(res);
    res.send = function compressedSend(body) {
      if (res.headersSent || res.getHeader('Content-Encoding') || req.method === 'HEAD') {
        return origSend(body);
      }
      const ct = String(res.getHeader('Content-Type') || '').toLowerCase();
      const isTextOrJson =
        !ct ||
        ct.includes('json') ||
        ct.includes('javascript') ||
        ct.includes('text/') ||
        ct.includes('svg+xml');
      if (!isTextOrJson || body == null) return origSend(body);

      const buf = Buffer.isBuffer(body) ? body : typeof body === 'string' ? Buffer.from(body) : null;
      if (!buf || buf.length < 1024) return origSend(body);

      const gz = zlib.gzipSync(buf, { level: 6 });
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.removeHeader('Content-Length');
      return origSend(gz);
    };
    next();
  });

  app.use('/api', apiLimiter);

  const adminOnly = [authenticate, requireAdmin];
  const canWrite = [authenticate, requirePermission('can_write_docs')];
  const canDelete = [authenticate, requirePermission('can_delete')];

  registerReports(app);
  startHttpsServer(app);
  registerPasskeyRoutes(app);
  registerAuthCardRoutes(app, { loginUserFails, loginIpFails, formatAuthUser });

  // =========================
  // AUTH & USERS POLICY
  // =========================
  app.post('/api/auth/login', (req, res) => {
    const { username, password, remember_me = false } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
    }
    const key = `${req.ip}|${String(username).trim().toLowerCase()}`;
    const ipKey = String(req.ip || 'unknown');
    const lockedMs = Math.max(loginUserFails.lockedFor(key), loginIpFails.lockedFor(ipKey));
    if (lockedMs > 0) {
      const mins = Math.ceil(lockedMs / 60000);
      const retryAfterSec = Math.max(1, Math.ceil(lockedMs / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `ใส่รหัสผ่านผิดหลายครั้ง ระบบล็อกชั่วคราว กรุณาลองใหม่ใน ${mins} นาที`,
        retryAfterSec
      });
    }

    const user = db.prepare(`SELECT * FROM users WHERE username = ?`).get(String(username).trim());
    const ok = user && user.is_active && bcrypt.compareSync(String(password), user.password_hash);
    if (!ok) {
      loginUserFails.fail(key);
      loginIpFails.fail(ipKey);
      logActivity({ username: String(username).trim() }, 'LOGIN_FAIL', 'auth', null, `เข้าสู่ระบบไม่สำเร็จ (IP ${req.ip})`);
      return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    loginUserFails.clear(key);
    if (!isHubRequest(req) && !requireEntryPermission(req, res, resolvePermissions(user.role, user.permissions_json))) return;
    db.prepare(`UPDATE users SET last_login_at = datetime('now', 'localtime') WHERE id = ?`).run(user.id);
    const freshUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(user.id);
    logActivity(freshUser, 'LOGIN', 'auth', freshUser.id, 'เข้าสู่ระบบ', req);
    sendSession(req, res, {
      token: signToken(freshUser, { rememberMe: Boolean(remember_me) }),
      user: formatAuthUser(freshUser)
    }, Boolean(remember_me));
  });

  app.post('/api/auth/logout', (req, res) => clearSession(res));

  app.get('/api/auth/me', authenticate, (req, res) => {
    const user = db
      .prepare(
        `SELECT id, username, full_name, role, department, is_active, created_at, must_change_password, permissions_json, passkey_user_id, last_login_at
         FROM users WHERE id = ?`
      )
      .get(req.user.id);
    res.json({ user: formatAuthUser(user) });
  });

  app.put('/api/auth/profile', authenticate, (req, res) => {
    const nextFullName = String(req.body?.full_name || '').trim();
    if (!nextFullName) {
      return res.status(400).json({ error: 'กรุณากรอกชื่อ-นามสกุล' });
    }
    db.prepare(`UPDATE users SET full_name = ? WHERE id = ?`).run(nextFullName, req.user.id);
    const fresh = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
    logActivity(req.user, 'UPDATE', 'users', req.user.id, `อัปเดตชื่อโปรไฟล์เป็น ${nextFullName}`, req);
    const rp = resolveRpConfig(req);
    res.json({
      user: formatAuthUser(fresh),
      rpId: rp.rpId,
      userId: ensurePasskeyUserId(req.user.id)
    });
  });

  app.post('/api/auth/logout-all', authenticate, (req, res) => {
    db.prepare(`UPDATE users SET token_version = token_version + 1 WHERE id = ?`).run(req.user.id);
    const fresh = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
    logActivity(req.user, 'LOGOUT_ALL', 'auth', req.user.id, 'สั่งออกจากระบบทุกอุปกรณ์ที่เปิดค้างไว้', req);
    sendSession(req, res, {
      ok: true,
      token: signToken(fresh, { rememberMe: Boolean(req.tokenRememberMe) })
    }, Boolean(req.tokenRememberMe));
  });

  app.post('/api/auth/change-password', authenticate, (req, res) => {
    const { current_password, new_password } = req.body || {};
    const err = passwordError(new_password);
    if (!current_password || err) {
      return res.status(400).json({ error: err || 'กรุณากรอกรหัสผ่านเดิมและรหัสผ่านใหม่' });
    }
    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
    if (!bcrypt.compareSync(String(current_password), user.password_hash)) {
      return res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
    }
    if (String(new_password) === String(current_password)) {
      return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม' });
    }
    db.prepare(`UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?`).run(
      bcrypt.hashSync(String(new_password), 10),
      req.user.id
    );
    logActivity(req.user, 'CHANGE_PASSWORD', 'users', req.user.id, 'เปลี่ยนรหัสผ่าน', req);
    const fresh = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
    sendSession(req, res, { ok: true, token: signToken(fresh, { rememberMe: Boolean(req.tokenRememberMe) }) }, Boolean(req.tokenRememberMe));
  });

  app.post('/api/auth/file-ticket', authenticate, (req, res) => {
    res.json({ ticket: issueFileTicket(req.user.id) });
  });

  app.post('/api/auth/download-ticket', authenticate, (req, res) => {
    const { scope = 'file', target = '', inline = false } = req.body || {};
    const result = createDownloadTicket({
      userId: req.user.id,
      scope: String(scope || 'file'),
      target: String(target || ''),
      inline: !!inline
    });
    res.json(result);
  });

  app.post('/api/users', ...adminOnly, (req, res, next) => {
    const err = passwordError(req.body?.password);
    if (err) return res.status(400).json({ error: err });
    const uname = String(req.body?.username || '').trim();
    res.on('finish', () => {
      if (res.statusCode === 201) {
        db.prepare(`UPDATE users SET must_change_password = 1 WHERE username = ?`).run(uname);
      }
    });
    next();
  });

  app.put('/api/users/:id', ...adminOnly, (req, res, next) => {
    const pwd = req.body?.password;
    if (pwd && String(pwd).trim()) {
      const err = passwordError(pwd);
      if (err) return res.status(400).json({ error: err });
      const uid = parseInt(req.params.id, 10);
      res.on('finish', () => {
        if (res.statusCode === 200) {
          db.prepare(`UPDATE users SET must_change_password = 1 WHERE id = ?`).run(uid);
        }
      });
    }
    next();
  });

  app.post('/api/users/:id/force-logout', ...adminOnly, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const target = db.prepare(`SELECT id, username FROM users WHERE id = ?`).get(id);
    if (!target) return res.status(404).json({ error: 'ไม่พบผู้ใช้งาน' });
    db.prepare(`UPDATE users SET token_version = token_version + 1 WHERE id = ?`).run(id);
    logActivity(req.user, 'FORCE_LOGOUT', 'users', id, `บังคับออกจากระบบทุกอุปกรณ์สำหรับ ${target.username}`, req);
    res.json({ ok: true });
  });

  // =========================
  // GRANULAR ROLE & PERMISSION GUARDS
  // =========================
  for (const route of [
    ['post', '/api/contracts'],
    ['put', '/api/contracts/:id'],
    ['post', '/api/contracts/bulk-upload'],
    ['post', '/api/contracts/import-excel'],
    ['post', '/api/contracts/import-folder'],
    ['post', '/api/contracts/:id/attachments'],
    ['post', '/api/contracts/:id/installments'],
    ['post', '/api/contracts/:id/installments/generate'],
    ['put', '/api/contracts/:id/installments/:instId'],
    ['post', '/api/contracts/auto-extract-all'],
    ['post', '/api/contracts/rescan-folder'],
    ['post', '/api/contracts/scan-all-ocr'],
    ['post', '/api/contracts/:id/scan-ocr'],
    ['post', '/api/contracts/:id/split-sections'],
    ['post', '/api/contracts/scan-inbox/dir'],
    ['put', '/api/contracts/:id/checklist'],
    ['post', '/api/contracts/:id/checklist-upload'],
    ['post', '/api/contracts/:id/ai-scan'],
    ['post', '/api/contracts/ai-scan-all'],
    ['post', '/api/outgoing'],
    ['put', '/api/outgoing/:id'],
    ['patch', '/api/outgoing/:id/delivery-status'],
    ['post', '/api/outgoing/:id/void'],
    ['post', '/api/outgoing/:id/request-approval'],
    ['post', '/api/incoming'],
    ['put', '/api/incoming/:id'],
    ['post', '/api/partners'],
    ['put', '/api/partners/:id'],
    ['post', '/api/partners/sync-from-contracts']
  ]) {
    app[route[0]](route[1], ...canWrite, (req, res, next) => next());
  }

  for (const route of [
    ['delete', '/api/contracts/:id'],
    ['delete', '/api/contracts/:id/attachments/:attId'],
    ['delete', '/api/contracts/:id/installments/:instId']
  ]) {
    app[route[0]](route[1], ...canDelete, (req, res, next) => next());
  }

  app.put('/api/settings', ...adminOnly, (req, res, next) => {
    for (const k of ['company_logo', 'company_stamp']) {
      if (req.body && req.body[k] !== undefined && badImage(req.body[k])) {
        return res.status(400).json({ error: 'ไฟล์รูปภาพไม่ถูกต้อง (รองรับ PNG/JPG/WebP/SVG ขนาดไม่เกิน 2 MB)' });
      }
    }
    next();
  });
  app.put('/api/settings/doc-form', ...adminOnly, (req, res, next) => next());

  const employeeGuard = (req, res, next) => {
    if (badImage(req.body?.signature_data)) {
      return res.status(400).json({ error: 'ไฟล์ลายเซ็นไม่ถูกต้อง (รองรับ PNG/JPG/WebP ขนาดไม่เกิน 2 MB)' });
    }
    next();
  };
  app.post('/api/employees', ...adminOnly, employeeGuard, (req, res, next) => next());
  app.put('/api/employees/:id', ...adminOnly, employeeGuard, (req, res, next) => next());
  app.delete('/api/employees/:id', ...adminOnly, (req, res, next) => next());

  app.put('/api/employees/:id/link-user', ...adminOnly, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    if (!emp) return res.status(404).json({ error: 'ไม่พบข้อมูลพนักงาน' });
    const raw = req.body?.user_id;
    const userId = raw === '' || raw == null ? null : parseInt(raw, 10);
    if (userId !== null) {
      const u = db.prepare(`SELECT id, username FROM users WHERE id = ?`).get(userId);
      if (!u) return res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้ที่เลือก' });
    }
    db.prepare(`UPDATE employees SET user_id = ? WHERE id = ?`).run(userId, id);
    logActivity(req.user, 'UPDATE', 'employees', id, `ผูกบัญชีผู้ใช้กับพนักงาน ${emp.full_name} (user_id=${userId ?? 'ไม่ผูก'})`);
    res.json({ ok: true });
  });

  app.get('/api/employees', authenticate, (req, res) => {
    const rows = db
      .prepare(
        req.query.active === '1'
          ? `SELECT * FROM employees WHERE is_active = 1 ORDER BY is_approver DESC, id ASC`
          : `SELECT * FROM employees ORDER BY is_approver DESC, id ASC`
      )
      .all();
    const data = rows.map((e) => {
      const has = e.signature_data ? 1 : 0;
      const visible = req.user.role === 'admin' || (e.user_id && e.user_id === req.user.id);
      return { ...e, signature_data: visible ? e.signature_data : '', has_signature: has };
    });
    res.json({ data });
  });

  // Register modular route groups in exact precedence order
  registerOutgoingSecurityRoutes(app, { adminOnly, badImage });
  registerExcelRoutes(app, { adminOnly, formatVerifyCode });
  registerAdminOpsRoutes(app, { adminOnly });
  registerScannerAndAiRoutes(app, { adminOnly });
  registerIncomingRoutes(app, { adminOnly });
  registerProjectRoutes(app);
  registerStorageRoutes(app);
  registerProductAdvancedRoutes(app, { adminOnly });
  registerSaleRoutes(app, { adminOnly });
  registerPurchaseTaxRoutes(app, { adminOnly });
  registerInventoryRoutes(app, { adminOnly });
  registerAccountingRoutes(app, { adminOnly });
  registerFinanceAdvancedRoutes(app, { adminOnly });
  registerPhase5Routes(app, { adminOnly });
  registerErpSettingsRoutes(app);
  registerBranchWarehouseRoutes(app);
  registerFlowAccountImportRoutes(app, { adminOnly });
  registerSalePartnerRoutes(app);
  registerPeriodicReportRoutes(app);
  registerErpExtendedRoutes(app);
  registerCommissionRoutes(app);
  registerEgpRoutes(app);
};
