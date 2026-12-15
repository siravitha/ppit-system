const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, DATA_DIR } = require('./db');
const { consumeDownloadTicket } = require('./downloadTicket');
const { resolvePermissions } = require('./permissions');
const { authorizeWorkspace } = require('./workspaceAccess');
const { readHubCookie } = require('./hubSession');

// Persist a local JWT secret in data/.jwt_secret so sessions survive restarts
const secretPath = path.join(DATA_DIR, '.jwt_secret');
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  const dataDir = path.dirname(secretPath);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (fs.existsSync(secretPath)) {
    JWT_SECRET = fs.readFileSync(secretPath, 'utf8').trim();
  } else {
    JWT_SECRET = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, JWT_SECRET, 'utf8');
  }
}

// Short-lived single-use / 60-second tickets for GET file/download/export URLs
// so long-lived JWTs are never placed in URL query strings or browser history.
const fileTickets = new Map();

function issueFileTicket(userId, allowReuseMs = 60 * 1000) {
  const now = Date.now();
  for (const [k, v] of fileTickets.entries()) {
    if (v.expiresAt < now) fileTickets.delete(k);
  }
  const ticket = crypto.randomBytes(24).toString('hex');
  fileTickets.set(ticket, { userId, expiresAt: now + allowReuseMs });
  return ticket;
}

function consumeFileTicket(ticket) {
  const entry = fileTickets.get(ticket);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    fileTickets.delete(ticket);
    return null;
  }
  return entry.userId;
}

const TOKEN_TTL = process.env.PPIT_TOKEN_TTL || '24h';
const REMEMBER_TOKEN_TTL = process.env.PPIT_REMEMBER_TTL || '30d';

function signToken(user, options = {}) {
  const ttl = options.rememberMe ? REMEMBER_TOKEN_TTL : TOKEN_TTL;
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      department: user.department || '',
      tv: Number(user.token_version) || 0,
      rm: options.rememberMe ? 1 : 0
    },
    JWT_SECRET,
    { expiresIn: ttl }
  );
}

function buildReqUser(row) {
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    department: row.department || '',
    permissions: resolvePermissions(row.role, row.permissions_json),
    passkey_user_id: row.passkey_user_id || ''
  };
}

/**
 * Validates Authorization Bearer JWT OR short-lived ?ticket= (for GET file/export links),
 * and re-reads the user from SQLite on every request.
 * A JWT is also rejected when its token version no longer matches the user's
 * (password change / role change / deactivation revokes all earlier tokens).
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const cookie = readHubCookie(req);
  let userId = null;
  let tokenVersion = null;
  let tokenRemember = false;

  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      userId = decoded.id;
      tokenVersion = Number(decoded.tv) || 0;
      tokenRemember = Boolean(decoded.rm);
    } catch {
      return res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
    }
  } else if (req.method === 'GET' && req.query && req.query.ticket) {
    userId = consumeFileTicket(String(req.query.ticket));
    if (!userId) {
      return res.status(401).json({ error: 'ลิงก์ดาวน์โหลดหมดอายุ กรุณากดเปิดใหม่อีกครั้ง' });
    }
  } else if (req.method === 'GET' && req.query && req.query.token) {
    // Legacy fallback if any client still passes token
    try {
      const decoded = jwt.verify(String(req.query.token), JWT_SECRET);
      userId = decoded.id;
      tokenVersion = Number(decoded.tv) || 0;
      tokenRemember = Boolean(decoded.rm);
    } catch {
      return res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
    }
  } else if (cookie) {
    try {
      const decoded = jwt.verify(cookie, JWT_SECRET);
      userId = decoded.id;
      tokenVersion = Number(decoded.tv) || 0;
      tokenRemember = Boolean(decoded.rm);
      req.hubCookieAuth = true;
    } catch {
      return res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ PPIT-System ใหม่' });
    }
  }

  if (!userId) {
    return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' });
  }

  const row = db
    .prepare(
      `SELECT id, username, full_name, role, department, is_active, must_change_password, token_version, permissions_json, passkey_user_id FROM users WHERE id = ?`
    )
    .get(userId);
  if (!row || !row.is_active) {
    return res.status(401).json({ error: 'บัญชีถูกระงับหรือไม่พบผู้ใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
  }
  if (tokenVersion !== null && tokenVersion !== (Number(row.token_version) || 0)) {
    return res.status(401).json({ error: 'เซสชันนี้ถูกเพิกถอน (มีการเปลี่ยนรหัสผ่านหรือสิทธิ์) กรุณาเข้าสู่ระบบใหม่' });
  }

  req.user = buildReqUser(row);
  req.tokenRememberMe = tokenRemember;

  if (row.must_change_password && !req.originalUrl.startsWith('/api/auth/')) {
    return res.status(403).json({
      error: 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานระบบ',
      code: 'MUST_CHANGE_PASSWORD'
    });
  }
  return authorizeWorkspace(req, res, next);
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'ต้องใช้สิทธิ์ผู้ดูแลระบบ (Admin)' });
  }
  next();
}

function requirePermission(permKey) {
  return (req, res, next) => {
    if (!req.user || (!req.user.permissions?.[permKey] && req.user.role !== 'admin')) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ดำเนินการนี้' });
    }
    next();
  };
}

/**
 * Hybrid middleware for file/export GET routes:
 * 1) Checks short-lived ?ticket= via downloadTicket.js (scope & target bound)
 * 2) Falls back to standard authenticate() (Bearer, legacy file-ticket, or ?token=)
 */
function authenticateDownload(expectedScope) {
  return (req, res, next) => {
    if (req.method === 'GET' && req.query && req.query.ticket) {
      const actualTarget =
        expectedScope === 'file'
          ? String(req.query.path || '')
          : expectedScope === 'export'
          ? String(req.params?.type || '')
          : '';

      const entry = consumeDownloadTicket(req.query.ticket, expectedScope, actualTarget);
      if (entry) {
        const row = db
          .prepare(
            `SELECT id, username, full_name, role, department, is_active, must_change_password, permissions_json, passkey_user_id FROM users WHERE id = ?`
          )
          .get(entry.userId);
        if (!row || !row.is_active) {
          return res.status(401).json({ error: 'บัญชีถูกระงับหรือไม่พบผู้ใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
        }
        if (row.must_change_password) {
          return res.status(403).json({ error: 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานระบบ', code: 'MUST_CHANGE_PASSWORD' });
        }
        req.user = buildReqUser(row);
        return authorizeWorkspace(req, res, next);
      }
      // If not found in downloadTicket store, fall through to authenticate() for legacy fileTickets compatibility
    }
    return authenticate(req, res, next);
  };
}

function hmacCardSecret(payload) {
  const key = crypto
    .createHash('sha256')
    .update(`ppit-auth-card-v1:${JWT_SECRET}`)
    .digest();
  return crypto.createHmac('sha256', key).update(String(payload)).digest('hex');
}

module.exports = {
  signToken,
  issueFileTicket,
  authenticate,
  authenticateDownload,
  requireAdmin,
  requirePermission,
  hmacCardSecret
};
