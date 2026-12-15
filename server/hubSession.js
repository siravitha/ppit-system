const { timingSafeEqual } = require('node:crypto');

const hubOrigin = process.env.PPIT_HUB_ORIGIN || 'http://localhost:3000';
const cookieName = 'ppit_hub_session';
const cookieOptions = {
  httpOnly: true,
  secure: new URL(hubOrigin).protocol === 'https:',
  sameSite: 'strict',
  path: '/'
};

function isHubRequest(req) {
  const key = Buffer.from(process.env.PPIT_HUB_AUTH_KEY || '');
  const candidate = Buffer.from(req.get('x-ppit-hub-key') || '');
  return key.length >= 32 && candidate.length === key.length && timingSafeEqual(key, candidate);
}

function readHubCookie(req) {
  if (process.env.PPIT_WORKSPACE_PORTS !== '1') return '';
  return (req.headers.cookie || '').match(/(?:^|;\s*)ppit_hub_session=([A-Za-z0-9_.-]+)(?:;|$)/)?.[1] || '';
}

function verifyCookieOrigin(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && readHubCookie(req) &&
      !isHubRequest(req) && req.get('origin') !== `${req.protocol}://${req.get('host')}`) {
    return res.status(403).json({ error: 'การยืนยันที่มาของคำขอไม่สำเร็จ' });
  }
  next();
}

function requireHubLogin(req, res, next) {
  if (process.env.PPIT_WORKSPACE_PORTS !== '1' || isHubRequest(req)) return next();
  return res.status(403).json({ error: 'กรุณาเข้าสู่ระบบที่ PPIT-System' });
}

function sendSession(req, res, { token, ...data }, remember) {
  if (process.env.PPIT_WORKSPACE_PORTS !== '1' || (!isHubRequest(req) && !req.hubCookieAuth)) {
    return res.json({ token, ...data });
  }
  const options = remember ? { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 } : cookieOptions;
  res.set('Cache-Control', 'no-store');
  res.cookie(cookieName, token, options);
  return res.json(data);
}

function clearSession(res) {
  res.clearCookie(cookieName, cookieOptions);
  return res.status(204).end();
}

module.exports = {
  hubOrigin, isHubRequest, readHubCookie, verifyCookieOrigin, requireHubLogin, sendSession, clearSession
};
