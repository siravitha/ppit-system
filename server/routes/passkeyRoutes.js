const crypto = require('crypto');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse
} = require('@simplewebauthn/server');
const { db, logActivity, getSetting } = require('../db');
const { signToken, authenticate } = require('../auth');
const { resolvePermissions } = require('../permissions');
const { requireEntryPermission } = require('../workspaceEntry');
const { isHubRequest, sendSession } = require('../hubSession');
const { issueStepUpProof } = require('../stepUpStore');

const KNOWN_AAGUIDS = {
  'fbfc3007-154e-4ecc-8c0b-6e020557d7bd': 'iCloud Keychain / Apple Face ID & Touch ID',
  'dd4ec289-e01d-41c9-bb89-70fa845d4bf2': 'iCloud Keychain (Managed)',
  'ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4': 'Google Password Manager',
  '08987058-cadc-4b81-b6e1-30de50dcbe96': 'Windows Hello',
  '9ddd1817-af5a-4672-a2b9-3e3dd95000a9': 'Windows Hello (Hardware TPM)',
  '6028b017-b1d4-4c02-b4b3-afcdafc96bb2': 'Windows Hello (Software)',
  'adce0002-35bc-c60a-648b-0b25f1f05503': 'Chrome on macOS (Touch ID)',
  'd548826e-79b4-db40-a3d8-11116f7e8349': 'Bitwarden Passkey',
  'bada5566-a7aa-401f-bd96-45619a55120d': '1Password Passkey',
  '531126d6-e717-415c-9320-3d9aa6981239': 'Dashlane Passkey',
  '2fc0579f-8113-47ea-b116-bb5a8db9202a': 'YubiKey 5 Series',
  'ee882879-721c-4913-9775-3dfcce97072a': 'YubiKey Bio Series'
};

const ZERO_AAGUID = '00000000-0000-0000-0000-000000000000';
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const passkeyChallenges = new Map();

function saveChallenge(payload) {
  const now = Date.now();
  for (const [k, v] of passkeyChallenges.entries()) {
    if (v.expiresAt < now) passkeyChallenges.delete(k);
  }
  const token = crypto.randomBytes(24).toString('base64url');
  passkeyChallenges.set(token, { ...payload, expiresAt: now + CHALLENGE_TTL_MS });
  return token;
}

function consumeChallenge(token) {
  if (!token) return null;
  const entry = passkeyChallenges.get(String(token));
  passkeyChallenges.delete(String(token));
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry;
}

function deriveDeviceLabel(userAgent = '') {
  const ua = String(userAgent || '');
  if (/iPhone|iPad/i.test(ua)) return 'iPhone / iPad (Face ID / Touch ID)';
  if (/Android/i.test(ua)) return 'Android (ลายนิ้วมือ / Screen Lock)';
  if (/Windows/i.test(ua)) return 'Windows (Windows Hello)';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac (Touch ID)';
  return 'อุปกรณ์นี้ (Passkey)';
}

function resolveCredentialName(aaguid, userAgent, customName) {
  const explicit = String(customName || '').trim().slice(0, 80);
  if (explicit) return explicit;
  const normalized = String(aaguid || '').toLowerCase();
  if (normalized && normalized !== ZERO_AAGUID && KNOWN_AAGUIDS[normalized]) {
    return KNOWN_AAGUIDS[normalized];
  }
  return deriveDeviceLabel(userAgent);
}

function resolveRpConfig(req) {
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  const hostname = hostHeader.startsWith('[')
    ? hostHeader.toLowerCase()
    : hostHeader.split(':')[0].toLowerCase();
  const isIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.startsWith('[') || hostname.includes(':');
  const proto = req.headers['x-forwarded-proto']
    ? String(req.headers['x-forwarded-proto']).split(',')[0].trim().toLowerCase()
    : req.secure
    ? 'https'
    : String(req.protocol || 'http').toLowerCase();

  if (!hostname || isIp) {
    return {
      supported: false,
      rpId: '',
      expectedOrigin: '',
      rpName: getSetting('company_name', 'PPIT Doc'),
      reason: 'IP_ADDRESS_NOT_SUPPORTED',
      message: 'การสแกนลายนิ้วมือ / Face ID ต้องเข้าใช้งานผ่านชื่อโดเมน HTTPS หรือ localhost (เบราว์เซอร์ไม่อนุญาตบนเลข IP เปล่า)'
    };
  }

  if (hostname !== 'localhost' && proto !== 'https') {
    return {
      supported: false,
      rpId: '',
      expectedOrigin: '',
      rpName: getSetting('company_name', 'PPIT Doc'),
      reason: 'HTTPS_REQUIRED',
      message: 'การสแกนลายนิ้วมือ / Face ID ต้องเชื่อมต่อผ่าน HTTPS เท่านั้น'
    };
  }

  const configuredRpId = String(process.env.PPIT_WEBAUTHN_RP_ID || getSetting('webauthn_rp_id', '') || '')
    .trim()
    .toLowerCase();
  const rpId =
    configuredRpId && (hostname === configuredRpId || hostname.endsWith(`.${configuredRpId}`))
      ? configuredRpId
      : hostname;

  const expectedOrigin = req.headers.origin ? String(req.headers.origin) : `${proto}://${hostHeader}`;

  return {
    supported: true,
    rpId,
    expectedOrigin,
    rpName: getSetting('company_name', 'PPIT Doc') || 'PPIT Doc',
    reason: '',
    message: ''
  };
}

function ensurePasskeyUserId(userId) {
  const row = db.prepare(`SELECT passkey_user_id FROM users WHERE id = ?`).get(userId);
  if (row?.passkey_user_id) return row.passkey_user_id;
  const generated = crypto.randomBytes(32).toString('base64url');
  db.prepare(`UPDATE users SET passkey_user_id = ? WHERE id = ?`).run(generated, userId);
  return generated;
}

function mapCredentialRow(row) {
  let transports = [];
  try {
    const parsed = JSON.parse(row.transports_json || '[]');
    if (Array.isArray(parsed)) transports = parsed;
  } catch {}
  return {
    id: row.id,
    name: row.name || 'Passkey',
    aaguid: row.aaguid || '',
    deviceType: row.device_type || 'singleDevice',
    backedUp: Boolean(row.backed_up),
    transports,
    registeredAt: Number(row.created_at) || 0,
    lastUsedAt: row.last_used_at ? Number(row.last_used_at) : null
  };
}

function registerPasskeyRoutes(app) {
  app.get('/api/auth/passkeys/status', (req, res) => {
    const rp = resolveRpConfig(req);
    res.json({
      supported: rp.supported,
      rpId: rp.rpId,
      reason: rp.reason,
      message: rp.message
    });
  });

  app.post('/api/auth/passkeys/login/options', async (req, res) => {
    const rp = resolveRpConfig(req);
    if (!rp.supported) {
      return res.status(400).json({ error: rp.message, code: rp.reason });
    }
    try {
      const options = await generateAuthenticationOptions({
        rpID: rp.rpId,
        allowCredentials: [],
        userVerification: 'preferred'
      });
      const challengeToken = saveChallenge({
        type: 'auth',
        challenge: options.challenge,
        expectedUserVerification: 'preferred',
        rpId: rp.rpId,
        expectedOrigin: rp.expectedOrigin
      });
      res.json({ options, challengeToken });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/auth/passkeys/login/verify', async (req, res) => {
    const { response, challengeToken, remember_me = true } = req.body || {};
    const state = consumeChallenge(challengeToken);
    if (!state || state.type !== 'auth') {
      return res.status(400).json({ error: 'คำขอสแกนหมดอายุ กรุณาลองใหม่อีกครั้ง' });
    }

    const credId = String(response?.id || '').trim();
    if (!credId) {
      return res.status(400).json({ error: 'ข้อมูล Passkey ไม่ครบถ้วน' });
    }

    const credRow = db.prepare(`SELECT * FROM user_passkeys WHERE id = ?`).get(credId);
    if (!credRow) {
      // Explicit HTTP 404 lets client invoke PublicKeyCredential.signalUnknownCredential()
      return res.status(404).json({
        error: 'ไม่พบข้อมูลลายนิ้วมือ/Passkey นี้ในระบบ (อาจถูกลบออกจากบัญชีแล้ว)',
        code: 'CREDENTIAL_NOT_FOUND'
      });
    }

    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(credRow.user_id);
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'บัญชีถูกระงับหรือไม่พบผู้ใช้งาน' });
    }

    try {
      let transports = [];
      try {
        const parsed = JSON.parse(credRow.transports_json || '[]');
        if (Array.isArray(parsed)) transports = parsed;
      } catch {}

      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: state.challenge,
        expectedOrigin: state.expectedOrigin,
        expectedRPID: state.rpId,
        requireUserVerification: state.expectedUserVerification === 'required',
        credential: {
          id: credRow.id,
          publicKey: new Uint8Array(Buffer.from(credRow.public_key, 'base64url')),
          counter: Number(credRow.counter) || 0,
          transports
        }
      });

      if (!verification.verified) {
        return res.status(401).json({ error: 'การยืนยันตัวตนด้วยลายนิ้วมือไม่สำเร็จ' });
      }

      const nowMs = Date.now();
      const { newCounter, credentialDeviceType, credentialBackedUp } = verification.authenticationInfo;
      db.prepare(
        `UPDATE user_passkeys SET counter = ?, device_type = ?, backed_up = ?, last_used_at = ? WHERE id = ?`
      ).run(
        Number(newCounter) || 0,
        credentialDeviceType || credRow.device_type,
        credentialBackedUp ? 1 : 0,
        nowMs,
        credRow.id
      );

      const freshUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(user.id);
      if (!freshUser?.is_active) return res.status(401).json({ error: 'บัญชีนี้ไม่สามารถเข้าสู่ระบบได้' });
      const permissions = resolvePermissions(freshUser.role, freshUser.permissions_json);
      if (!isHubRequest(req) && !requireEntryPermission(req, res, permissions)) return;
      const { last_login_at } = db.prepare(`UPDATE users SET last_login_at = datetime('now', 'localtime')
        WHERE id = ? RETURNING last_login_at`).get(user.id);
      logActivity(freshUser, 'LOGIN_PASSKEY', 'auth', freshUser.id, `เข้าสู่ระบบด้วย Passkey (${credRow.name})`, req);

      sendSession(req, res, {
        token: signToken(freshUser, { rememberMe: Boolean(remember_me) }),
        user: {
          id: freshUser.id,
          username: freshUser.username,
          full_name: freshUser.full_name,
          role: freshUser.role,
          department: freshUser.department,
          must_change_password: !!freshUser.must_change_password,
          permissions,
          passkey_user_id: ensurePasskeyUserId(freshUser.id),
          last_login_at
        }
      }, Boolean(remember_me));
    } catch (err) {
      logActivity(user, 'LOGIN_FAIL', 'auth', user.id, `เข้าสู่ระบบ Passkey ไม่สำเร็จ: ${err.message}`, req);
      res.status(401).json({ error: 'ไม่สามารถยืนยันตัวตนด้วย Passkey ได้ กรุณาลองใหม่หรือใช้รหัสผ่าน' });
    }
  });

  app.get('/api/auth/passkeys', authenticate, (req, res) => {
    const rp = resolveRpConfig(req);
    const passkeyUserId = ensurePasskeyUserId(req.user.id);
    const rows = db
      .prepare(`SELECT * FROM user_passkeys WHERE user_id = ? ORDER BY created_at DESC`)
      .all(req.user.id);
    res.json({
      supported: rp.supported,
      rpId: rp.rpId,
      reason: rp.reason,
      message: rp.message,
      userId: passkeyUserId,
      credentials: rows.map(mapCredentialRow)
    });
  });

  app.post('/api/auth/passkeys/register/options', authenticate, async (req, res) => {
    const rp = resolveRpConfig(req);
    if (!rp.supported) {
      return res.status(400).json({ error: rp.message, code: rp.reason });
    }

    try {
      const passkeyUserId = ensurePasskeyUserId(req.user.id);
      const existing = db.prepare(`SELECT id, transports_json FROM user_passkeys WHERE user_id = ?`).all(req.user.id);
      const excludeCredentials = existing.map((c) => {
        let transports = [];
        try {
          const parsed = JSON.parse(c.transports_json || '[]');
          if (Array.isArray(parsed)) transports = parsed;
        } catch {}
        return { id: c.id, transports };
      });

      const isPromotion = Boolean(req.body?.promotion);
      const options = await generateRegistrationOptions({
        rpName: rp.rpName,
        rpID: rp.rpId,
        userName: req.user.username,
        userDisplayName: req.user.full_name || req.user.username,
        userID: new Uint8Array(Buffer.from(passkeyUserId, 'base64url')),
        attestationType: 'none',
        excludeCredentials,
        authenticatorSelection: {
          residentKey: 'required',
          requireResidentKey: true,
          userVerification: 'preferred',
          ...(isPromotion ? { authenticatorAttachment: 'platform' } : {})
        }
      });

      const challengeToken = saveChallenge({
        type: 'register',
        userId: req.user.id,
        challenge: options.challenge,
        expectedUserVerification: 'preferred',
        rpId: rp.rpId,
        expectedOrigin: rp.expectedOrigin
      });

      res.json({ options, challengeToken });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/auth/passkeys/register/verify', authenticate, async (req, res) => {
    const { response, challengeToken, name } = req.body || {};
    const state = consumeChallenge(challengeToken);
    if (!state || state.type !== 'register' || state.userId !== req.user.id) {
      return res.status(400).json({ error: 'คำขอลงทะเบียน Passkey หมดอายุ กรุณาลองใหม่อีกครั้ง' });
    }

    try {
      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: state.challenge,
        expectedOrigin: state.expectedOrigin,
        expectedRPID: state.rpId,
        requireUserPresence: true,
        requireUserVerification: state.expectedUserVerification === 'required'
      });

      if (!verification.verified || !verification.registrationInfo?.credential) {
        return res.status(400).json({ error: 'ไม่สามารถยืนยันข้อมูลลายนิ้วมือ/Passkey ได้' });
      }

      const { aaguid, credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
      const publicKeyB64Url = Buffer.from(credential.publicKey).toString('base64url');
      const transportsJson = JSON.stringify(credential.transports || response?.response?.transports || []);
      const friendlyName = resolveCredentialName(aaguid, req.headers['user-agent'], name);
      const nowMs = Date.now();

      db.prepare(
        `INSERT INTO user_passkeys (id, user_id, public_key, counter, device_type, backed_up, transports_json, aaguid, name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           public_key = excluded.public_key,
           counter = excluded.counter,
           device_type = excluded.device_type,
           backed_up = excluded.backed_up,
           transports_json = excluded.transports_json,
           aaguid = excluded.aaguid,
           name = excluded.name`
      ).run(
        credential.id,
        req.user.id,
        publicKeyB64Url,
        Number(credential.counter) || 0,
        credentialDeviceType || 'singleDevice',
        credentialBackedUp ? 1 : 0,
        transportsJson,
        aaguid || '',
        friendlyName,
        nowMs
      );

      const saved = db.prepare(`SELECT * FROM user_passkeys WHERE id = ?`).get(credential.id);
      logActivity(req.user, 'PASSKEY_ADD', 'users', req.user.id, `ลงทะเบียน Passkey: ${friendlyName}`, req);

      res.status(201).json({
        ok: true,
        rpId: state.rpId,
        userId: ensurePasskeyUserId(req.user.id),
        credential: mapCredentialRow(saved)
      });
    } catch (err) {
      res.status(400).json({ error: `ลงทะเบียน Passkey ไม่สำเร็จ: ${err.message}` });
    }
  });

  app.put('/api/auth/passkeys/:id', authenticate, (req, res) => {
    const id = String(req.params.id || '');
    const row = db.prepare(`SELECT * FROM user_passkeys WHERE id = ?`).get(id);
    if (!row || row.user_id !== req.user.id) {
      return res.status(404).json({ error: 'ไม่พบข้อมูล Passkey นี้' });
    }
    const nextName = String(req.body?.name || '').trim().slice(0, 80);
    if (!nextName) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อเรียกอุปกรณ์' });
    }
    db.prepare(`UPDATE user_passkeys SET name = ? WHERE id = ?`).run(nextName, id);
    const updated = db.prepare(`SELECT * FROM user_passkeys WHERE id = ?`).get(id);
    res.json({ credential: mapCredentialRow(updated) });
  });

  app.delete('/api/auth/passkeys/:id', authenticate, (req, res) => {
    const id = String(req.params.id || '');
    const row = db.prepare(`SELECT * FROM user_passkeys WHERE id = ?`).get(id);
    if (!row || (row.user_id !== req.user.id && req.user.role !== 'admin')) {
      return res.status(404).json({ error: 'ไม่พบข้อมูล Passkey นี้' });
    }
    db.prepare(`DELETE FROM user_passkeys WHERE id = ?`).run(id);
    logActivity(req.user, 'PASSKEY_DELETE', 'users', row.user_id, `ลบ Passkey: ${row.name || id}`, req);
    res.json({ ok: true });
  });

  // Step-Up Passkey verification for already signed-in users (approvals / high-trust actions)
  app.post('/api/auth/passkeys/stepup/options', authenticate, async (req, res) => {
    const rp = resolveRpConfig(req);
    if (!rp.supported) {
      return res.status(400).json({ error: rp.message, code: rp.reason });
    }
    const existing = db.prepare(`SELECT id, transports_json FROM user_passkeys WHERE user_id = ?`).all(req.user.id);
    if (existing.length === 0) {
      return res.status(400).json({
        error: 'บัญชีนี้ยังไม่ได้ลงทะเบียน Passkey กรุณาลงทะเบียนในเมนู บัญชี & ความปลอดภัย ก่อน'
      });
    }
    try {
      const allowCredentials = existing.map((c) => {
        let transports = [];
        try {
          const parsed = JSON.parse(c.transports_json || '[]');
          if (Array.isArray(parsed)) transports = parsed;
        } catch {}
        return { id: c.id, transports };
      });
      const options = await generateAuthenticationOptions({
        rpID: rp.rpId,
        allowCredentials,
        userVerification: 'preferred'
      });
      const challengeToken = saveChallenge({
        type: 'stepup',
        userId: req.user.id,
        challenge: options.challenge,
        expectedUserVerification: 'preferred',
        rpId: rp.rpId,
        expectedOrigin: rp.expectedOrigin
      });
      res.json({ options, challengeToken });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/auth/passkeys/stepup/verify', authenticate, async (req, res) => {
    const { response, challengeToken } = req.body || {};
    const state = consumeChallenge(challengeToken);
    if (!state || state.type !== 'stepup' || state.userId !== req.user.id) {
      return res.status(400).json({ error: 'คำขอยืนยัน Passkey หมดอายุ กรุณาลองใหม่อีกครั้ง' });
    }
    const credId = String(response?.id || '').trim();
    if (!credId) {
      return res.status(400).json({ error: 'ข้อมูล Passkey ไม่ครบถ้วน' });
    }
    const credRow = db.prepare(`SELECT * FROM user_passkeys WHERE id = ? AND user_id = ?`).get(credId, req.user.id);
    if (!credRow) {
      return res.status(404).json({ error: 'ไม่พบ Passkey นี้ในบัญชีของคุณ' });
    }

    try {
      let transports = [];
      try {
        const parsed = JSON.parse(credRow.transports_json || '[]');
        if (Array.isArray(parsed)) transports = parsed;
      } catch {}
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: state.challenge,
        expectedOrigin: state.expectedOrigin,
        expectedRPID: state.rpId,
        requireUserVerification: state.expectedUserVerification === 'required',
        credential: {
          id: credRow.id,
          publicKey: new Uint8Array(Buffer.from(credRow.public_key, 'base64url')),
          counter: Number(credRow.counter) || 0,
          transports
        }
      });
      if (!verification.verified) {
        return res.status(401).json({ error: 'การยืนยันตัวตนด้วย Passkey ไม่สำเร็จ' });
      }

      const nowMs = Date.now();
      const { newCounter, credentialDeviceType, credentialBackedUp } = verification.authenticationInfo;
      db.prepare(
        `UPDATE user_passkeys SET counter = ?, device_type = ?, backed_up = ?, last_used_at = ? WHERE id = ?`
      ).run(
        Number(newCounter) || 0,
        credentialDeviceType || credRow.device_type,
        credentialBackedUp ? 1 : 0,
        nowMs,
        credRow.id
      );

      const proof = issueStepUpProof({
        userId: req.user.id,
        method: 'PASSKEY',
        label: credRow.name || 'Passkey'
      });
      logActivity(
        req.user,
        'STEPUP_PASSKEY',
        'auth',
        req.user.id,
        `ยืนยันตัวตนขั้นสูงด้วย Passkey (${credRow.name || 'Passkey'})`,
        req
      );
      res.json({ ok: true, ...proof });
    } catch (err) {
      res.status(401).json({ error: `การยืนยัน Passkey ไม่สำเร็จ: ${err.message}` });
    }
  });
}

module.exports = {
  registerPasskeyRoutes,
  resolveRpConfig,
  ensurePasskeyUserId
};
