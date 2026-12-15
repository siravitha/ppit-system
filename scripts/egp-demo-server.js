'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
const PORT = Number(process.env.EGP_DEMO_PORT) || 3456;
const DEMO_HTML_PATH = path.resolve(__dirname, '..', 'egp-api-demo.html');

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, payload) {
  setCorsHeaders(res);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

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
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? unescapeXml(m[1]) : '';
}

function parseEgpDescription(desc) {
  const parts = String(desc || '').split(',').map((s) => s.trim());
  const project_id = parts[0] || '';
  const method = parts[1] || '';
  const announce_label = parts.slice(2).join(', ');
  return { project_id, method, announce_label };
}

function parseEgpRssXml(xmlText) {
  const channelHeader = xmlText.split('<item>')[0] || xmlText;
  const lastBuildDate = extractTag(channelHeader, 'lastBuildDate');
  const countByDayRaw = extractTag(channelHeader, 'countbyday');
  const countByDay = countByDayRaw ? Number(countByDayRaw) : null;

  const items = [];
  const itemMatches = xmlText.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    const block = m[1];
    const title = extractTag(block, 'title');
    const link = extractTag(block, 'link');
    const description = extractTag(block, 'description');
    const pubDate = extractTag(block, 'pubDate');
    const parsedDesc = parseEgpDescription(description);
    items.push({
      project_id: parsedDesc.project_id,
      method: parsedDesc.method,
      announce_label: parsedDesc.announce_label,
      title,
      link,
      description,
      pubDate
    });
  }

  return { lastBuildDate, countByDay, items };
}

async function handleEgpRss(reqUrl, res) {
  try {
    const upstreamParams = new URLSearchParams();
    for (const key of ['deptId', 'deptsubId', 'methodId', 'anounceType']) {
      const val = reqUrl.searchParams.get(key);
      if (val && val.trim()) upstreamParams.set(key, val.trim());
    }
    const qs = upstreamParams.toString();
    const upstreamUrl = `https://process3.gprocurement.go.th/EPROCRssFeedWeb/egpannouncerss.xml${qs ? `?${qs}` : ''}`;

    const upstreamRes = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'PPIT-Doc-eGP-Demo/1.0' }
    });
    if (!upstreamRes.ok) {
      return sendJson(res, upstreamRes.status, {
        ok: false,
        upstreamUrl,
        error: `เซิร์ฟเวอร์ e-GP ตอบกลับ HTTP ${upstreamRes.status}`
      });
    }

    const buf = await upstreamRes.arrayBuffer();
    const xmlText = new TextDecoder('windows-874').decode(buf);
    const parsed = parseEgpRssXml(xmlText);

    return sendJson(res, 200, {
      ok: true,
      upstreamUrl,
      lastBuildDate: parsed.lastBuildDate,
      countByDay: parsed.countByDay,
      count: parsed.items.length,
      items: parsed.items
    });
  } catch (err) {
    return sendJson(res, 502, {
      ok: false,
      error: `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ e-GP RSS ได้: ${err.message}`
    });
  }
}

async function handleDataGoTh(reqUrl, res) {
  try {
    const q = (reqUrl.searchParams.get('q') || 'egp').trim() || 'egp';
    const rawRows = Number(reqUrl.searchParams.get('rows') || 15);
    const rows = Math.max(1, Math.min(30, Number.isFinite(rawRows) ? Math.floor(rawRows) : 15));

    const upstreamParams = new URLSearchParams({ q, rows: String(rows) });
    const upstreamUrl = `https://data.go.th/api/3/action/package_search?${upstreamParams.toString()}`;

    const upstreamRes = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'PPIT-Doc-eGP-Demo/1.0' }
    });
    const json = await upstreamRes.json();
    if (!upstreamRes.ok || !json?.success) {
      return sendJson(res, upstreamRes.ok ? 502 : upstreamRes.status, {
        ok: false,
        error: 'data.go.th CKAN API ตอบกลับไม่สำเร็จ'
      });
    }

    const datasets = (json.result?.results || []).map((ds) => ({
      id: ds.id,
      name: ds.name,
      title: ds.title || '',
      organization: ds.organization?.title || ds.organization?.name || '',
      metadata_modified: ds.metadata_modified || '',
      notes: ds.notes || '',
      resources: (ds.resources || []).map((r) => ({
        name: r.name || r.description || r.format || 'ดาวน์โหลด',
        format: String(r.format || '').toUpperCase(),
        url: r.url || ''
      }))
    }));

    return sendJson(res, 200, {
      ok: true,
      query: q,
      total: Number(json.result?.count || datasets.length),
      datasets
    });
  } catch (err) {
    return sendJson(res, 502, {
      ok: false,
      error: `ไม่สามารถเชื่อมต่อ data.go.th API ได้: ${err.message}`
    });
  }
}

async function handleGovSpending(reqUrl, res) {
  const apiKey = (reqUrl.searchParams.get('api-key') || '').trim();
  if (!apiKey) {
    return sendJson(res, 400, {
      ok: false,
      error: 'กรุณากรอก api-key จาก data.go.th / opend.data.go.th ก่อนเรียกข้อมูลจริง'
    });
  }

  try {
    const upstreamParams = new URLSearchParams({ 'api-key': apiKey });
    for (const key of ['year', 'dept_code', 'winner_tin', 'keyword', 'budget_start', 'budget_end', 'limit']) {
      const val = reqUrl.searchParams.get(key);
      if (val && val.trim()) upstreamParams.set(key, val.trim());
    }

    const upstreamUrl = `https://opend.data.go.th/govspending/cgdcontract?${upstreamParams.toString()}`;
    const upstreamRes = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'PPIT-Doc-eGP-Demo/1.0' }
    });
    const text = await upstreamRes.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
    return sendJson(res, upstreamRes.status, parsed);
  } catch (err) {
    return sendJson(res, 502, {
      ok: false,
      error: `ไม่สามารถเชื่อมต่อ opend.data.go.th ได้: ${err.message}`
    });
  }
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (req.method === 'OPTIONS' && reqUrl.pathname.startsWith('/api/live/')) {
    setCorsHeaders(res);
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && (reqUrl.pathname === '/' || reqUrl.pathname === '/egp-api-demo.html')) {
    try {
      const html = fs.readFileSync(DEMO_HTML_PATH, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      return res.end(html);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(`ไม่สามารถอ่านไฟล์ตัวอย่างได้: ${err.message}`);
    }
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/live/egp-rss') {
    return handleEgpRss(reqUrl, res);
  }
  if (req.method === 'GET' && reqUrl.pathname === '/api/live/data-go-th') {
    return handleDataGoTh(reqUrl, res);
  }
  if (req.method === 'GET' && reqUrl.pathname === '/api/live/govspending') {
    return handleGovSpending(reqUrl, res);
  }

  return sendJson(res, 404, { ok: false, error: 'Not Found' });
});

server.listen(PORT, HOST, () => {
  console.log(`e-GP Live Demo Proxy running at http://localhost:${PORT}/`);
});
