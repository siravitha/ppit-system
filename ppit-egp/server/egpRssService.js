const crypto = require('crypto');
const { db, getSetting, setSetting, logActivity } = require('../../server/db');
const { sendTelegram, sendLineMessaging } = require('../../server/notifier');

const EGP_RSS_ENDPOINT = 'https://process.gprocurement.go.th/EPROCRssFeedWeb/egpannouncerss.xml';
const EGP_RSS_FALLBACK_ENDPOINT = 'https://process3.gprocurement.go.th/EPROCRssFeedWeb/egpannouncerss.xml';

function unescapeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function extractTag(xml, tag) {
  const m = String(xml || '').match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? unescapeXml(m[1]) : '';
}

function parseEgpDescription(desc) {
  const parts = String(desc || '').split(',').map((s) => s.trim());
  const project_id = parts[0] || '';
  const method_name = parts[1] || '';
  const announce_label = parts.slice(2).join(', ');
  return { project_id, method_name, announce_label };
}

function parseEgpRssXml(xmlText) {
  const channelHeader = String(xmlText || '').split('<item>')[0] || '';
  const lastBuildDate = extractTag(channelHeader, 'lastBuildDate');
  const countByDayRaw = extractTag(channelHeader, 'countbyday');
  const countByDay = countByDayRaw && /^\d+$/.test(countByDayRaw) ? Number(countByDayRaw) : 0;

  const items = [];
  const itemMatches = String(xmlText || '').matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    const block = m[1];
    const title = extractTag(block, 'title');
    if (!title) continue;
    const link = extractTag(block, 'link');
    const description = extractTag(block, 'description');
    const pub_date = extractTag(block, 'pubDate');
    const parsedDesc = parseEgpDescription(description);
    items.push({
      project_id: parsedDesc.project_id,
      method_name: parsedDesc.method_name,
      announce_label: parsedDesc.announce_label,
      title,
      description,
      link,
      pub_date
    });
  }

  return { lastBuildDate, countByDay, items };
}

async function fetchEgpRssFeed(
  { dept_id = '', dept_sub_id = '', method_id = '', announce_type = '' } = {},
  { fetchImpl = fetch } = {}
) {
  const params = new URLSearchParams();
  if (String(dept_id || '').trim()) params.set('deptId', String(dept_id).trim());
  if (String(dept_sub_id || '').trim()) params.set('deptsubId', String(dept_sub_id).trim());
  if (String(method_id || '').trim()) params.set('methodId', String(method_id).trim());
  if (String(announce_type || '').trim()) params.set('anounceType', String(announce_type).trim());

  const qs = params.toString();
  const endpoints = [EGP_RSS_ENDPOINT, EGP_RSS_FALLBACK_ENDPOINT];
  let lastError = null;
  let lastUpstreamUrl = '';

  for (const endpoint of endpoints) {
    const upstreamUrl = `${endpoint}${qs ? `?${qs}` : ''}`;
    lastUpstreamUrl = upstreamUrl;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const resp = await fetchImpl(upstreamUrl, {
          signal: AbortSignal.timeout(30000),
          headers: { 'User-Agent': 'PPIT-Doc-eGP-Tracker/1.0' }
        });
        if (!resp.ok) {
          throw new Error(`เซิร์ฟเวอร์ e-GP ตอบกลับ HTTP ${resp.status}`);
        }

        const buf = await resp.arrayBuffer();
        const xmlText = new TextDecoder('windows-874').decode(buf);
        const parsed = parseEgpRssXml(xmlText);
        return { upstreamUrl, ...parsed };
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 750 * attempt));
        }
      }
    }
  }

  const isTimeout = lastError?.name === 'TimeoutError' || /aborted|timeout/i.test(lastError?.message || '');
  throw new Error(isTimeout
    ? 'เซิร์ฟเวอร์ e-GP ไม่ตอบกลับภายในเวลาที่กำหนด กรุณาลองซิงก์อีกครั้ง'
    : (lastError?.message || 'ไม่สามารถดึงข้อมูล RSS จาก e-GP ได้'));
}

function matchKeywords(text, keywordCsv) {
  const hay = String(text || '').toLowerCase();
  if (!hay) return [];
  const terms = String(keywordCsv || '')
    .split(/[,\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const unique = [];
  const seen = new Set();
  for (const term of terms) {
    const lower = term.toLowerCase();
    if (!seen.has(lower) && hay.includes(lower)) {
      seen.add(lower);
      unique.push(term);
    }
  }
  return unique;
}

function buildDedupeKey(item, announceType) {
  const baseId = item.project_id || item.title;
  const raw = `${baseId}|${announceType || ''}|${item.pub_date || ''}|${item.link || ''}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function syncWatchlist(watchlist, { fetchImpl = fetch } = {}) {
  const feed = await fetchEgpRssFeed(
    {
      dept_id: watchlist.dept_id,
      dept_sub_id: watchlist.dept_sub_id,
      method_id: watchlist.method_id,
      announce_type: watchlist.announce_type
    },
    { fetchImpl }
  );

  const globalKeywords = getSetting('egp_global_keywords', '');
  const combinedKeywords = [watchlist.keywords || '', globalKeywords || ''].filter(Boolean).join(',');

  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO egp_announcements (
      dedupe_key, project_id, announce_type, announce_label, method_name,
      dept_id, dept_sub_id, watchlist_id, watchlist_name,
      title, description, link, pub_date, matched_keywords
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const touchStmt = db.prepare(`
    UPDATE egp_announcements
    SET last_seen_at = datetime('now', 'localtime'),
        matched_keywords = CASE WHEN matched_keywords = '' THEN ? ELSE matched_keywords END
    WHERE dedupe_key = ?
  `);

  const newItems = [];
  const matchedNewItems = [];

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const item of feed.items) {
      const dedupeKey = buildDedupeKey(item, watchlist.announce_type);
      const haystack = `${item.title} ${item.description} ${item.project_id}`;
      const matched = matchKeywords(haystack, combinedKeywords);
      const matchedStr = matched.join(', ');

      const info = insertStmt.run(
        dedupeKey,
        item.project_id || '',
        watchlist.announce_type || '',
        item.announce_label || '',
        item.method_name || '',
        watchlist.dept_id || '',
        watchlist.dept_sub_id || '',
        watchlist.id || null,
        watchlist.name || '',
        item.title,
        item.description || '',
        item.link || '',
        item.pub_date || '',
        matchedStr
      );

      if (info.changes > 0) {
        const record = { ...item, id: Number(info.lastInsertRowid), matched_keywords: matchedStr };
        newItems.push(record);
        if (matchedStr) matchedNewItems.push(record);
      } else {
        touchStmt.run(matchedStr, dedupeKey);
      }
    }

    if (watchlist.id) {
      db.prepare(`
        UPDATE egp_watchlists
        SET last_synced_at = datetime('now', 'localtime'),
            last_count_by_day = ?,
            last_error = ''
        WHERE id = ?
      `).run(feed.countByDay || 0, watchlist.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    watchlistId: watchlist.id,
    watchlistName: watchlist.name,
    fetched: feed.items.length,
    inserted: newItems.length,
    newItems,
    matchedNewItems,
    countByDay: feed.countByDay,
    lastBuildDate: feed.lastBuildDate
  };
}

async function notifyMatchedEgpItems(matchedNewItems) {
  if (!matchedNewItems.length) return;
  const channel = getSetting('notify_channel', 'telegram');
  const tgToken = getSetting('telegram_bot_token', '').trim();
  const tgChat = getSetting('telegram_chat_id', '').trim();
  const lineToken = getSetting('line_channel_token', '').trim();
  const lineTarget = getSetting('line_target_id', '').trim();

  const lines = [`📢 พบประกาศ e-GP ตรงคีย์เวิร์ดใหม่ ${matchedNewItems.length} รายการ:`];
  for (const item of matchedNewItems.slice(0, 6)) {
    lines.push(`• [${item.project_id || '-'}] ${item.title.slice(0, 120)} (คำค้น: ${item.matched_keywords})`);
  }
  if (matchedNewItems.length > 6) {
    lines.push(`...และอีก ${matchedNewItems.length - 6} รายการในระบบ PPIT Doc`);
  }
  const text = lines.join('\n');

  if ((channel === 'telegram' || channel === 'both') && tgToken && tgChat) {
    await sendTelegram(tgToken, tgChat, text).catch(() => {});
  }
  if ((channel === 'line' || channel === 'both') && lineToken && lineTarget) {
    await sendLineMessaging(lineToken, lineTarget, text).catch(() => {});
  }
}

async function syncAllActiveWatchlists({ triggerSource = 'manual', watchlistId = null, user = null, fetchImpl = fetch } = {}) {
  const watchlists = watchlistId
    ? db.prepare(`SELECT * FROM egp_watchlists WHERE id = ?`).all(Number(watchlistId))
    : db.prepare(`SELECT * FROM egp_watchlists WHERE is_active = 1 ORDER BY id ASC`).all();

  let fetchedTotal = 0;
  let insertedNew = 0;
  const allMatchedNew = [];
  const errors = [];
  const results = [];

  for (let i = 0; i < watchlists.length; i += 1) {
    const wl = watchlists[i];
    if (i > 0 && fetchImpl === fetch) {
      await new Promise((r) => setTimeout(r, 200));
    }
    try {
      const res = await syncWatchlist(wl, { fetchImpl });
      fetchedTotal += res.fetched;
      insertedNew += res.inserted;
      allMatchedNew.push(...res.matchedNewItems);
      results.push({
        watchlist_id: wl.id,
        name: wl.name,
        fetched: res.fetched,
        inserted: res.inserted,
        count_by_day: res.countByDay
      });
    } catch (err) {
      const msg = err.message || 'Unknown error';
      errors.push(`${wl.name}: ${msg}`);
      db.prepare(`UPDATE egp_watchlists SET last_error = ? WHERE id = ?`).run(msg, wl.id);
    }
  }

  const status = errors.length === 0 ? 'ok' : errors.length === watchlists.length ? 'error' : 'partial';
  const errSummary = errors.join('; ').slice(0, 500);

  db.prepare(`
    INSERT INTO egp_sync_logs (trigger_source, watchlists_run, fetched_total, inserted_new, status, error_message)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(triggerSource, watchlists.length, fetchedTotal, insertedNew, status, errSummary);

  setSetting('egp_last_sync_at', new Date().toISOString());

  if (triggerSource === 'scheduler' && getSetting('egp_notify_enabled', '0') === '1' && allMatchedNew.length > 0) {
    await notifyMatchedEgpItems(allMatchedNew);
  }

  logActivity(
    user,
    'SYNC_EGP',
    'egp_announcements',
    null,
    `ซิงก์ประกาศ e-GP (${triggerSource}): ${watchlists.length} ฟีด, ดึง ${fetchedTotal}, ใหม่ ${insertedNew}`
  );

  return {
    ok: status !== 'error',
    status,
    watchlists_run: watchlists.length,
    fetched_total: fetchedTotal,
    inserted_new: insertedNew,
    matched_new: allMatchedNew.length,
    errors,
    results
  };
}

function startEgpSyncScheduler() {
  if (process.env.PPIT_TEST_ISOLATED === '1') return;

  const tick = async () => {
    try {
      if (getSetting('egp_auto_sync_enabled', '1') !== '1') return;
      const intervalHours = Math.max(0.25, parseFloat(getSetting('egp_sync_interval_hours', '6')) || 6);
      const lastIso = getSetting('egp_last_sync_at', '');
      if (lastIso) {
        const elapsedMs = Date.now() - new Date(lastIso).getTime();
        if (Number.isFinite(elapsedMs) && elapsedMs < intervalHours * 3600 * 1000) return;
      }
      await syncAllActiveWatchlists({ triggerSource: 'scheduler' });
    } catch (err) {
      console.error('[eGP-RSS] scheduler error:', err.message);
    }
  };

  setTimeout(tick, 90 * 1000);
  setInterval(tick, 60 * 1000);
}

module.exports = {
  EGP_RSS_ENDPOINT,
  EGP_RSS_FALLBACK_ENDPOINT,
  parseEgpRssXml,
  fetchEgpRssFeed,
  matchKeywords,
  buildDedupeKey,
  syncWatchlist,
  syncAllActiveWatchlists,
  startEgpSyncScheduler
};
