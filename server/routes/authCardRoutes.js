const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { db, logActivity, getSetting } = require('../db');
const { signToken, authenticate, authenticateDownload, hmacCardSecret } = require('../auth');
const { issueStepUpProof } = require('../stepUpStore');
const { requireEntryPermission } = require('../workspaceEntry');
const { resolvePermissions } = require('../permissions');
const { isHubRequest, sendSession } = require('../hubSession');

const SAFE_CARD_COLS = `id, user_id, card_type, card_label, last4_masked, is_active, last_used_at, created_at`;
const AGENT_FILES = {
  'ppit-card-agent.ps1': 'text/plain; charset=utf-8',
  'start-card-agent.bat': 'text/plain; charset=utf-8',
  'README.md': 'text/markdown; charset=utf-8'
};

function validateThaiCidChecksum(digits = '') {
  const s = String(digits || '').replace(/\D/g, '');
  if (!/^\d{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(s[i]) * (13 - i);
  }
  const check = (11 - (sum % 11)) % 10;
  return check === Number(s[12]);
}

function normalizeCardInput(cardType, rawUid) {
  const type = String(cardType || '').trim();
  if (!['nfc', 'thai_id'].includes(type)) {
    return { error: 'ประเภทบัตรไม่ถูกต้อง (รองรับเฉพาะ nfc หรือ thai_id)' };
  }

  const raw = String(rawUid || '').trim();
  if (type === 'thai_id') {
    const digits = raw.replace(/\D/g, '');
    if (!validateThaiCidChecksum(digits)) {
      return { error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้อง (Checksum ไม่ผ่าน)' };
    }
    return {
      cardType: 'thai_id',
      normalized: digits,
      cardHash: hmacCardSecret(`thai_id:${digits}`),
      last4Masked: `••••${digits.slice(-4)}`
    };
  }

  const cleaned = raw.replace(/[\s:\-]/g, '').toUpperCase();
  if (cleaned.length < 4 || cleaned.length > 64) {
    return { error: 'รหัสบัตร NFC ต้องมีความยาว 4–64 ตัวอักษร' };
  }
  return {
    cardType: 'nfc',
    normalized: cleaned,
    cardHash: hmacCardSecret(`nfc:${cleaned}`),
    last4Masked: `••••${cleaned.slice(-4)}`
  };
}

function verifyUserCardAndPin({ userId, cardType, cardUid, pin }) {
  const norm = normalizeCardInput(cardType, cardUid);
  if (norm.error) {
    return { ok: false, status: 400, error: norm.error };
  }

  const cleanPin = String(pin || '').trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    return { ok: false, status: 400, error: 'กรุณากรอกรหัส PIN 6 หลักคู่กับการยืนยันบัตร' };
  }

  const user = db.prepare(`SELECT id, is_active, approval_pin_hash FROM users WHERE id = ?`).get(Number(userId));
  if (!user || !user.is_active) {
    return { ok: false, status: 401, error: 'บัญชีถูกระงับหรือไม่พบผู้ใช้งาน' };
  }
  if (!user.approval_pin_hash) {
    return { ok: false, status: 400, error: 'กรุณาตั้งรหัส PIN ลงนาม 6 หลักก่อนใช้งานยืนยันด้วยบัตร' };
  }
  if (!bcrypt.compareSync(cleanPin, user.approval_pin_hash)) {
    return { ok: false, status: 403, error: 'รหัส PIN 6 หลักไม่ถูกต้อง', requirePin: true };
  }

  const card = db
    .prepare(
      `SELECT ${SAFE_CARD_COLS} FROM user_auth_cards WHERE user_id = ? AND card_type = ? AND card_hash = ?`
    )
    .get(Number(userId), norm.cardType, norm.cardHash);

  if (!card) {
    return {
      ok: false,
      status: 403,
      error: `ไม่พบบัตร${norm.cardType === 'thai_id' ? 'ประชาชน' : ' NFC'} ใบนี้ที่ผูกกับบัญชีของคุณ`
    };
  }
  if (!card.is_active) {
    return { ok: false, status: 403, error: 'บัตรใบนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ' };
  }

  db.prepare(`UPDATE user_auth_cards SET last_used_at = datetime('now', 'localtime') WHERE id = ?`).run(card.id);

  return {
    ok: true,
    method: norm.cardType === 'thai_id' ? 'THAI_ID + PIN' : 'NFC + PIN',
    card
  };
}

function registerAuthCardRoutes(app, { loginUserFails, loginIpFails, formatAuthUser }) {
  app.post('/api/auth/login-card', (req, res) => {
    const { card_type, card_uid, pin, remember_me = true } = req.body || {};
    const norm = normalizeCardInput(card_type, card_uid);
    if (norm.error) {
      return res.status(400).json({ error: norm.error });
    }

    const cleanPin = String(pin || '').trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return res.status(400).json({ error: 'กรุณากรอกรหัส PIN 6 หลักคู่กับบัตรเพื่อเข้าสู่ระบบ' });
    }

    const ipKey = String(req.ip || 'unknown');
    const cardKey = `card:${norm.cardHash.slice(0, 24)}`;
    const lockedMs = Math.max(loginIpFails.lockedFor(ipKey), loginUserFails.lockedFor(cardKey));
    if (lockedMs > 0) {
      const mins = Math.ceil(lockedMs / 60000);
      const retryAfterSec = Math.max(1, Math.ceil(lockedMs / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `ยืนยันตัวตนผิดพลาดหลายครั้ง ระบบล็อกชั่วคราว กรุณาลองใหม่ใน ${mins} นาที`,
        retryAfterSec
      });
    }

    const row = db
      .prepare(
        `SELECT c.id AS card_id, c.card_type, c.card_label, c.last4_masked, c.is_active AS card_active,
                u.*
         FROM user_auth_cards c
         JOIN users u ON u.id = c.user_id
         WHERE c.card_hash = ?`
      )
      .get(norm.cardHash);

    const cardLabelTh = norm.cardType === 'thai_id' ? 'บัตรประชาชน' : 'บัตรพนักงาน NFC';

    if (!row || !row.card_active || !row.is_active) {
      loginIpFails.fail(ipKey);
      loginUserFails.fail(cardKey);
      logActivity(
        { username: row?.username || `card:${norm.last4Masked}` },
        'LOGIN_FAIL',
        'auth',
        row?.id || null,
        `เข้าสู่ระบบด้วย${cardLabelTh} (${norm.last4Masked}) ไม่สำเร็จ: บัตรไม่พบหรือถูกระงับ`,
        req
      );
      return res.status(401).json({
        error: row && !row.card_active
          ? 'บัตรใบนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ'
          : `ไม่พบ${cardLabelTh} ที่ลงทะเบียนไว้กับบัญชีที่ใช้งานอยู่`
      });
    }

    if (!row.approval_pin_hash) {
      return res.status(400).json({
        error: 'บัญชีนี้ยังไม่ได้ตั้งรหัส PIN 6 หลัก กรุณาเข้าสู่ระบบด้วยรหัสผ่านและตั้ง PIN ก่อนใช้บัตรเข้าสู่ระบบ'
      });
    }

    if (!bcrypt.compareSync(cleanPin, row.approval_pin_hash)) {
      loginIpFails.fail(ipKey);
      loginUserFails.fail(cardKey);
      logActivity(
        row,
        'LOGIN_FAIL',
        'auth',
        row.id,
        `เข้าสู่ระบบด้วย${cardLabelTh} (${row.last4_masked}) ไม่สำเร็จ: รหัส PIN 6 หลักไม่ถูกต้อง`,
        req
      );
      return res.status(401).json({ error: 'รหัส PIN 6 หลักไม่ถูกต้อง' });
    }

    loginIpFails.clear(ipKey);
    loginUserFails.clear(cardKey);
    if (!isHubRequest(req) && !requireEntryPermission(req, res, resolvePermissions(row.role, row.permissions_json))) return;
    db.prepare(`UPDATE user_auth_cards SET last_used_at = datetime('now', 'localtime') WHERE id = ?`).run(row.card_id);
    db.prepare(`UPDATE users SET last_login_at = datetime('now', 'localtime') WHERE id = ?`).run(row.id);

    const freshUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(row.id);
    logActivity(
      freshUser,
      'LOGIN_CARD',
      'auth',
      freshUser.id,
      `เข้าสู่ระบบด้วย${cardLabelTh} (${row.last4_masked}) + PIN`,
      req
    );

    sendSession(req, res, {
      token: signToken(freshUser, { rememberMe: Boolean(remember_me) }),
      user: formatAuthUser(freshUser)
    }, Boolean(remember_me));
  });

  app.get('/api/auth/cards', authenticate, (req, res) => {
    const requestedUid = req.query.user_id ? parseInt(req.query.user_id, 10) : req.user.id;
    const targetUserId = req.user.role === 'admin' && Number.isFinite(requestedUid) ? requestedUid : req.user.id;
    const rows = db
      .prepare(`SELECT ${SAFE_CARD_COLS} FROM user_auth_cards WHERE user_id = ? ORDER BY id DESC`)
      .all(targetUserId);
    const uRow = db.prepare(`SELECT approval_pin_hash FROM users WHERE id = ?`).get(targetUserId);
    res.json({
      data: rows,
      targetUserId,
      hasPin: Boolean(uRow?.approval_pin_hash),
      requireMfaPolicy: getSetting('approval_require_mfa', 'optional') || 'optional'
    });
  });

  app.post('/api/auth/cards', authenticate, (req, res) => {
    const { card_type, card_uid, card_label = '', target_user_id } = req.body || {};
    const norm = normalizeCardInput(card_type, card_uid);
    if (norm.error) {
      return res.status(400).json({ error: norm.error });
    }

    const reqTarget = target_user_id ? parseInt(target_user_id, 10) : req.user.id;
    if (reqTarget !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบเท่านั้นที่ลงทะเบียนบัตรให้ผู้ใช้อื่นได้' });
    }

    const targetUser = db.prepare(`SELECT id, username, full_name FROM users WHERE id = ?`).get(reqTarget);
    if (!targetUser) {
      return res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้เป้าหมาย' });
    }

    const dup = db.prepare(`SELECT id, user_id FROM user_auth_cards WHERE card_hash = ?`).get(norm.cardHash);
    if (dup) {
      return res.status(409).json({ error: 'บัตรใบนี้ถูกลงทะเบียนในระบบแล้ว' });
    }

    const cleanLabel = String(card_label || '').trim().slice(0, 80) ||
      (norm.cardType === 'thai_id' ? `บัตรประชาชน (${norm.last4Masked})` : `บัตร NFC (${norm.last4Masked})`);

    const info = db
      .prepare(
        `INSERT INTO user_auth_cards (user_id, card_type, card_hash, card_label, last4_masked, is_active, created_by)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(targetUser.id, norm.cardType, norm.cardHash, cleanLabel, norm.last4Masked, req.user.id);

    const created = db.prepare(`SELECT ${SAFE_CARD_COLS} FROM user_auth_cards WHERE id = ?`).get(Number(info.lastInsertRowid));
    logActivity(
      req.user,
      'AUTH_CARD_ADD',
      'users',
      targetUser.id,
      `ลงทะเบียน${norm.cardType === 'thai_id' ? 'บัตรประชาชน' : 'บัตร NFC'} (${norm.last4Masked}) ให้ ${targetUser.username}`,
      req
    );
    res.status(201).json({ data: created });
  });

  app.patch('/api/auth/cards/:id/toggle', authenticate, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const card = db.prepare(`SELECT ${SAFE_CARD_COLS} FROM user_auth_cards WHERE id = ?`).get(id);
    if (!card || (card.user_id !== req.user.id && req.user.role !== 'admin')) {
      return res.status(404).json({ error: 'ไม่พบข้อมูลบัตรยืนยันตัวตน' });
    }
    const nextActive = card.is_active ? 0 : 1;
    db.prepare(`UPDATE user_auth_cards SET is_active = ? WHERE id = ?`).run(nextActive, id);
    const updated = db.prepare(`SELECT ${SAFE_CARD_COLS} FROM user_auth_cards WHERE id = ?`).get(id);
    logActivity(
      req.user,
      'AUTH_CARD_TOGGLE',
      'users',
      card.user_id,
      `${nextActive ? 'เปิดใช้งาน' : 'ระงับใช้งาน'}บัตร ${card.card_type} (${card.last4_masked})`,
      req
    );
    res.json({ ok: true, data: updated });
  });

  app.delete('/api/auth/cards/:id', authenticate, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const card = db.prepare(`SELECT ${SAFE_CARD_COLS} FROM user_auth_cards WHERE id = ?`).get(id);
    if (!card || (card.user_id !== req.user.id && req.user.role !== 'admin')) {
      return res.status(404).json({ error: 'ไม่พบข้อมูลบัตรยืนยันตัวตน' });
    }
    db.prepare(`DELETE FROM user_auth_cards WHERE id = ?`).run(id);
    logActivity(
      req.user,
      'AUTH_CARD_DELETE',
      'users',
      card.user_id,
      `ลบบัตรยืนยันตัวตน ${card.card_type} (${card.last4_masked})`,
      req
    );
    res.json({ ok: true });
  });

  app.post('/api/auth/cards/verify-stepup', authenticate, (req, res) => {
    const { card_type, card_uid, pin } = req.body || {};
    const check = verifyUserCardAndPin({
      userId: req.user.id,
      cardType: card_type,
      cardUid: card_uid,
      pin
    });
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error, requirePin: check.requirePin });
    }
    const proof = issueStepUpProof({
      userId: req.user.id,
      method: check.method,
      label: check.card.card_label || check.card.last4_masked
    });
    logActivity(
      req.user,
      'STEPUP_CARD',
      'auth',
      req.user.id,
      `ยืนยันตัวตนขั้นสูงด้วย ${check.method} (${check.card.last4_masked})`,
      req
    );
    res.json({ ok: true, ...proof });
  });

  app.get('/api/auth/cards/agent-download/:file', authenticateDownload('card-agent'), (req, res) => {
    const file = String(req.params.file || '').trim();
    const contentType = AGENT_FILES[file];
    if (!contentType) {
      return res.status(404).json({ error: 'ไม่พบไฟล์ PPIT Card Agent ที่ต้องการ' });
    }
    const fullPath = path.join(__dirname, '..', '..', 'tools', 'thai-id-agent', file);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'ไม่พบไฟล์ต้นฉบับบนเซิร์ฟเวอร์' });
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
    res.send(fs.readFileSync(fullPath));
  });
}

module.exports = {
  registerAuthCardRoutes,
  validateThaiCidChecksum,
  normalizeCardInput,
  verifyUserCardAndPin
};
