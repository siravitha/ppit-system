const crypto = require('crypto');

const STEPUP_TTL_MS = 120 * 1000;
const stepUpTokens = new Map();

function issueStepUpProof({ userId, method, label = '' }) {
  const now = Date.now();
  for (const [k, v] of stepUpTokens.entries()) {
    if (v.expiresAt < now) stepUpTokens.delete(k);
  }
  const token = crypto.randomBytes(24).toString('base64url');
  stepUpTokens.set(token, {
    userId: Number(userId),
    method: String(method || '').trim(),
    label: String(label || '').trim(),
    expiresAt: now + STEPUP_TTL_MS
  });
  return {
    stepUpToken: token,
    method: String(method || '').trim(),
    label: String(label || '').trim(),
    expiresInSec: Math.round(STEPUP_TTL_MS / 1000)
  };
}

function consumeStepUpProof(token, expectedUserId) {
  if (!token) return null;
  const key = String(token).trim();
  const entry = stepUpTokens.get(key);
  stepUpTokens.delete(key);
  if (!entry || entry.expiresAt < Date.now()) return null;
  if (Number(expectedUserId) !== entry.userId) return null;
  return { method: entry.method, label: entry.label };
}

module.exports = {
  issueStepUpProof,
  consumeStepUpProof
};
