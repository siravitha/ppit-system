/**
 * Small in-memory fixed-window rate limiter (per client IP).
 * Needs `app.set('trust proxy', ...)` so req.ip is the real client behind nginx / reverse proxy (https://183.89.207.216:3443).
 */
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map(); // ip -> { count, resetAt }
  let lastSweep = Date.now();

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    if (now - lastSweep > windowMs) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      lastSweep = now;
    }
    const key = String(req.ip || 'unknown');
    let rec = hits.get(key);
    if (!rec || rec.resetAt <= now) {
      rec = { count: 0, resetAt: now + windowMs };
      hits.set(key, rec);
    }
    rec.count += 1;
    if (rec.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((rec.resetAt - now) / 1000)));
      return res.status(429).json({ error: message || 'คำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' });
    }
    next();
  };
}

/** Counts failures per key and locks the key for `lockMs` after `max` failures. */
function createFailureTracker({ max, lockMs }) {
  const map = new Map(); // key -> { count, lockedUntil }
  return {
    lockedFor(key) {
      const rec = map.get(key);
      return rec && rec.lockedUntil > Date.now() ? rec.lockedUntil - Date.now() : 0;
    },
    fail(key) {
      const rec = map.get(key) || { count: 0, lockedUntil: 0 };
      rec.count += 1;
      if (rec.count >= max) {
        rec.lockedUntil = Date.now() + lockMs;
        rec.count = 0;
      }
      map.set(key, rec);
    },
    clear(key) {
      map.delete(key);
    }
  };
}

module.exports = { createRateLimiter, createFailureTracker };
