const crypto = require('crypto');

/**
 * In-memory short-lived download ticket store.
 * - TTL: 30 seconds
 * - maxUses: 1 for normal download, 3 when inline=true (supports PDF Range requests in <iframe>)
 */
const tickets = new Map();
const DEFAULT_TTL_MS = 30 * 1000;

function cleanupExpired() {
  const now = Date.now();
  for (const [token, entry] of tickets.entries()) {
    if (entry.expiresAt <= now || entry.remainingUses <= 0) {
      tickets.delete(token);
    }
  }
}

const cleanupTimer = setInterval(cleanupExpired, 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

function createDownloadTicket({ userId, scope = 'file', target = '', inline = false, ttlMs = DEFAULT_TTL_MS }) {
  cleanupExpired();
  const ticket = crypto.randomBytes(24).toString('hex');
  const maxUses = inline ? 3 : 1;
  tickets.set(ticket, {
    userId,
    scope: String(scope || 'file'),
    target: String(target || ''),
    inline: !!inline,
    remainingUses: maxUses,
    expiresAt: Date.now() + ttlMs
  });
  return { ticket, expiresInMs: ttlMs, maxUses };
}

function consumeDownloadTicket(ticket, expectedScope, actualTarget = '') {
  const key = String(ticket || '');
  const entry = tickets.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now() || entry.remainingUses <= 0) {
    tickets.delete(key);
    return null;
  }

  if (expectedScope && entry.scope !== expectedScope) {
    return null;
  }

  if (entry.target && actualTarget && entry.target !== actualTarget) {
    return null;
  }

  entry.remainingUses -= 1;
  if (entry.remainingUses <= 0) {
    tickets.delete(key);
  }
  return entry;
}

module.exports = {
  createDownloadTicket,
  consumeDownloadTicket
};
