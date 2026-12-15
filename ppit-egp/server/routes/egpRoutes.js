const ExcelJS = require('exceljs');
const { db, getSetting, setSetting, logActivity } = require('../../../server/db');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { syncAllActiveWatchlists } = require('../egpRssService');
const { triageEgpAnnouncement } = require('../egpOpportunityTriage');

const ALLOWED_STATUSES = ['ใหม่', 'สนใจ', 'กำลังทำราคา', 'ยื่นซองแล้ว', 'ไม่สนใจ'];

function registerEgpRoutes(app) {
  app.get('/api/egp/summary', authenticate, (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const total = db.prepare(`SELECT COUNT(*) AS cnt FROM egp_announcements`).get().cnt;
    const todayCount = db.prepare(`SELECT COUNT(*) AS cnt FROM egp_announcements WHERE pub_date = ?`).get(today).cnt;
    const starredCount = db.prepare(`SELECT COUNT(*) AS cnt FROM egp_announcements WHERE is_starred = 1`).get().cnt;
    const matchedCount = db.prepare(`SELECT COUNT(*) AS cnt FROM egp_announcements WHERE matched_keywords != ''`).get().cnt;
    const activeWatchlists = db.prepare(`SELECT COUNT(*) AS cnt FROM egp_watchlists WHERE is_active = 1`).get().cnt;
    const lastSync = db.prepare(`SELECT * FROM egp_sync_logs ORDER BY id DESC LIMIT 1`).get() || null;

    res.json({
      total,
      today_count: todayCount,
      starred_count: starredCount,
      matched_count: matchedCount,
      active_watchlists: activeWatchlists,
      last_sync: lastSync,
      settings: {
        egp_auto_sync_enabled: getSetting('egp_auto_sync_enabled', '1'),
        egp_sync_interval_hours: getSetting('egp_sync_interval_hours', '6'),
        egp_global_keywords: getSetting('egp_global_keywords', ''),
        egp_notify_enabled: getSetting('egp_notify_enabled', '0'),
        egp_govspending_configured: Boolean(
          (getSetting('egp_govspending_api_key', '').trim() || process.env.PPIT_EGP_GOVSPENDING_API_KEY || '').trim()
        ),
        egp_last_sync_at: getSetting('egp_last_sync_at', '')
      }
    });
  });

  app.get('/api/egp/free-datasets', authenticate, async (req, res) => {
    const q = String(req.query.q || 'e-gp').trim() || 'e-gp';
    const safeRows = Math.min(30, Math.max(1, parseInt(req.query.rows, 10) || 10));
    const upstreamUrl = `https://data.go.th/api/3/action/package_search?${new URLSearchParams({
      q,
      rows: String(safeRows)
    })}`;

    try {
      const upstream = await fetch(upstreamUrl, {
        signal: AbortSignal.timeout(15000),
        headers: { 'User-Agent': 'PPIT-Doc-eGP-Tracker/1.0' }
      });
      if (!upstream.ok) {
        return res.status(502).json({ ok: false, error: `data.go.th ตอบกลับ HTTP ${upstream.status}` });
      }
      const payload = await upstream.json();
      if (!payload?.success) {
        return res.status(502).json({ ok: false, error: 'data.go.th CKAN ไม่สามารถค้นชุดข้อมูลได้' });
      }

      const datasets = (payload.result?.results || []).map((dataset) => ({
        id: dataset.id,
        name: dataset.name,
        title: dataset.title || '',
        organization: dataset.organization?.title || dataset.organization?.name || '',
        metadata_modified: dataset.metadata_modified || '',
        notes: dataset.notes || '',
        resources: (dataset.resources || []).map((resource) => ({
          name: resource.name || resource.description || resource.format || 'ดาวน์โหลด',
          format: String(resource.format || '').toUpperCase(),
          url: resource.url || ''
        }))
      }));

      res.json({
        ok: true,
        query: q,
        total: Number(payload.result?.count || datasets.length),
        data: datasets
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err.name === 'TimeoutError'
          ? 'data.go.th ไม่ตอบกลับภายในเวลาที่กำหนด'
          : (err.message || 'ไม่สามารถเชื่อมต่อ data.go.th ได้')
      });
    }
  });

  app.get('/api/egp/govspending', authenticate, async (req, res) => {
    const sourceUrl = 'https://data.go.th/dataset/b0434126-068b-46be-8518-08af00ae8e09/resource/ef2c6a07-afdf-4b3a-b8d3-223a2bc2ad83/download/2568-egp-summarycontract.csv';
    const keyword = String(req.query.keyword || '').trim();
    const safeLimit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    try {
      const upstream = await fetch(sourceUrl, {
        signal: AbortSignal.timeout(60000),
        headers: { 'User-Agent': 'PPIT-Doc-eGP-Tracker/1.0' }
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({ ok: false, error: `ชุดข้อมูลเปิดตอบกลับ HTTP ${upstream.status}` });
      }
      const buffer = await upstream.arrayBuffer();
      const csvText = new TextDecoder('utf-8').decode(buffer);
      const lines = csvText.split(/\r?\n/).filter((line) => line.trim());
      if (lines.length === 0) {
        return res.json({ ok: true, source: sourceUrl, headers: [], data: [], total: 0 });
      }
      const parseCsvLine = (line) => {
        const values = [];
        let value = '';
        let quoted = false;
        for (let i = 0; i < line.length; i += 1) {
          const char = line[i];
          if (char === '"' && line[i + 1] === '"') {
            value += '"';
            i += 1;
          } else if (char === '"') {
            quoted = !quoted;
          } else if (char === ',' && !quoted) {
            values.push(value);
            value = '';
          } else {
            value += char;
          }
        }
        values.push(value);
        return values;
      };
      const headers = parseCsvLine(lines[0]);
      const rows = [];
      for (const line of lines.slice(1)) {
        const values = parseCsvLine(line);
        if (keyword && !values.join(' ').toLowerCase().includes(keyword.toLowerCase())) continue;
        const row = {};
        headers.forEach((header, index) => {
          row[header] = values[index] ?? '';
        });
        rows.push(row);
        if (rows.length >= safeLimit) break;
      }
      res.json({
        ok: true,
        source: sourceUrl,
        budget_year: '2568',
        headers,
        data: rows,
        total: rows.length,
        keyword
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err.name === 'TimeoutError'
          ? 'ชุดข้อมูลเปิด data.go.th ไม่ตอบกลับภายในเวลาที่กำหนด'
          : (err.message || 'ไม่สามารถดึงชุดข้อมูลเปิด data.go.th ได้')
      });
    }
  });

  app.get('/api/egp/announcements', authenticate, (req, res) => {
    const {
      q = '',
      announce_type = '',
      status = '',
      watchlist_id = '',
      starred_only = '',
      matched_only = '',
      date_from = '',
      date_to = '',
      page = '1',
      limit = '50'
    } = req.query;

    let where = ` WHERE 1=1`;
    const params = [];

    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (project_id LIKE ? OR title LIKE ? OR description LIKE ? OR method_name LIKE ? OR watchlist_name LIKE ? OR matched_keywords LIKE ? OR notes LIKE ?)`;
      params.push(like, like, like, like, like, like, like);
    }
    if (String(announce_type).trim()) {
      where += ` AND announce_type = ?`;
      params.push(String(announce_type).trim());
    }
    if (String(status).trim()) {
      where += ` AND status = ?`;
      params.push(String(status).trim());
    }
    if (String(watchlist_id).trim()) {
      where += ` AND watchlist_id = ?`;
      params.push(Number(watchlist_id));
    }
    if (starred_only === '1' || starred_only === 'true') {
      where += ` AND is_starred = 1`;
    }
    if (matched_only === '1' || matched_only === 'true') {
      where += ` AND matched_keywords != ''`;
    }
    if (String(date_from).trim()) {
      where += ` AND pub_date >= ?`;
      params.push(String(date_from).trim());
    }
    if (String(date_to).trim()) {
      where += ` AND pub_date <= ?`;
      params.push(String(date_to).trim());
    }

    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const total = db.prepare(`SELECT COUNT(*) AS cnt FROM egp_announcements ${where}`).get(...params).cnt;
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    const finalPage = Math.min(safePage, totalPages);
    const offset = (finalPage - 1) * safeLimit;

    const rows = db
      .prepare(`SELECT * FROM egp_announcements ${where} ORDER BY pub_date DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...params, safeLimit, offset);

    res.json({
      data: rows,
      total,
      page: finalPage,
      limit: safeLimit,
      totalPages
    });
  });

  app.post('/api/egp/announcements/:id/ai-triage', authenticate, requirePermission('can_analyze_egp'), async (req, res) => {
    try {
      const { workspace_sale, workspace_doc, page_products, page_contracts } = req.user.permissions;
      const result = await triageEgpAnnouncement(req.params.id, {
        includeProducts: workspace_sale && page_products,
        includeContracts: workspace_doc && page_contracts
      });
      logActivity(req.user, 'AI_TRIAGE', 'egp_announcements', result.announcement_id, 'ประเมินความเหมาะสมประกาศ e-GP ด้วย Local AI', req);
      res.json(result);
    } catch (err) {
      const status = Number.isInteger(err.statusCode) ? err.statusCode : 502;
      res.status(status).json({ error: err.message || 'ไม่สามารถวิเคราะห์ประกาศ e-GP ด้วย Local AI ได้' });
    }
  });

  app.patch('/api/egp/announcements/:id', authenticate, requirePermission('can_manage_egp'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare(`SELECT * FROM egp_announcements WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบรายการประกาศ e-GP' });

    const body = req.body || {};
    const nextStarred = body.is_starred !== undefined ? (body.is_starred ? 1 : 0) : existing.is_starred;
    let nextStatus = existing.status;
    if (body.status !== undefined) {
      const s = String(body.status || '').trim();
      if (!ALLOWED_STATUSES.includes(s)) {
        return res.status(400).json({ error: 'สถานะไม่ถูกต้อง' });
      }
      nextStatus = s;
    }
    const nextNotes = body.notes !== undefined ? String(body.notes ?? '').trim() : existing.notes;

    db.prepare(`
      UPDATE egp_announcements
      SET is_starred = ?, status = ?, notes = ?
      WHERE id = ?
    `).run(nextStarred, nextStatus, nextNotes, id);

    const updated = db.prepare(`SELECT * FROM egp_announcements WHERE id = ?`).get(id);
    res.json({ data: updated });
  });

  app.delete('/api/egp/announcements/:id', authenticate, requirePermission('can_delete_egp'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare(`SELECT * FROM egp_announcements WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบรายการประกาศ e-GP' });
    db.prepare(`DELETE FROM egp_announcements WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  app.get('/api/egp/watchlists', authenticate, (req, res) => {
    const rows = db.prepare(`SELECT * FROM egp_watchlists ORDER BY is_active DESC, id ASC`).all();
    res.json({ data: rows });
  });

  app.post('/api/egp/watchlists', authenticate, requirePermission('can_manage_egp'), (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อฟีดติดตาม' });

    const deptId = String(body.dept_id || '').trim();
    const deptSubId = String(body.dept_sub_id || '').trim();
    const methodId = String(body.method_id || '').trim();
    const announceType = String(body.announce_type ?? 'D0').trim();
    const keywords = String(body.keywords || '').trim();
    const partnerId = body.partner_id ? parseInt(body.partner_id, 10) : null;
    const isActive = body.is_active === false || body.is_active === 0 ? 0 : 1;

    const info = db.prepare(`
      INSERT INTO egp_watchlists (name, dept_id, dept_sub_id, method_id, announce_type, keywords, partner_id, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, deptId, deptSubId, methodId, announceType, keywords, partnerId, isActive);

    const created = db.prepare(`SELECT * FROM egp_watchlists WHERE id = ?`).get(Number(info.lastInsertRowid));
    logActivity(req.user, 'CREATE', 'egp_watchlists', created.id, `เพิ่มฟีดติดตาม e-GP: ${created.name}`);
    res.status(201).json({ data: created });
  });

  app.put('/api/egp/watchlists/:id', authenticate, requirePermission('can_manage_egp'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare(`SELECT * FROM egp_watchlists WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบฟีดติดตาม' });

    const body = req.body || {};
    const name = body.name !== undefined ? String(body.name || '').trim() : existing.name;
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อฟีดติดตาม' });

    const deptId = body.dept_id !== undefined ? String(body.dept_id || '').trim() : existing.dept_id;
    const deptSubId = body.dept_sub_id !== undefined ? String(body.dept_sub_id || '').trim() : existing.dept_sub_id;
    const methodId = body.method_id !== undefined ? String(body.method_id || '').trim() : existing.method_id;
    const announceType = body.announce_type !== undefined ? String(body.announce_type || '').trim() : existing.announce_type;
    const keywords = body.keywords !== undefined ? String(body.keywords || '').trim() : existing.keywords;
    const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;

    db.prepare(`
      UPDATE egp_watchlists
      SET name = ?, dept_id = ?, dept_sub_id = ?, method_id = ?, announce_type = ?, keywords = ?, is_active = ?
      WHERE id = ?
    `).run(name, deptId, deptSubId, methodId, announceType, keywords, isActive, id);

    const updated = db.prepare(`SELECT * FROM egp_watchlists WHERE id = ?`).get(id);
    res.json({ data: updated });
  });

  app.delete('/api/egp/watchlists/:id', authenticate, requirePermission('can_delete_egp'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const existing = db.prepare(`SELECT * FROM egp_watchlists WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบฟีดติดตาม' });
    db.prepare(`DELETE FROM egp_watchlists WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  app.post('/api/egp/watchlists/import-partners', authenticate, requirePermission('can_manage_egp'), (req, res) => {
    const partners = db
      .prepare(
        `SELECT id, name, dept_code
         FROM partners
         WHERE is_active = 1 AND sector = 'government' AND TRIM(COALESCE(dept_code, '')) != ''`
      )
      .all();

    const existingCodes = new Set();
    for (const w of db.prepare(`SELECT dept_id, dept_sub_id, partner_id FROM egp_watchlists`).all()) {
      if (w.dept_id) existingCodes.add(w.dept_id);
      if (w.dept_sub_id) existingCodes.add(w.dept_sub_id);
      if (w.partner_id) existingCodes.add(`p:${w.partner_id}`);
    }

    const ins = db.prepare(`
      INSERT INTO egp_watchlists (name, dept_id, dept_sub_id, method_id, announce_type, keywords, partner_id, is_active)
      VALUES (?, ?, ?, '', 'D0', '', ?, 1)
    `);

    let created = 0;
    for (const p of partners) {
      const code = String(p.dept_code || '').trim();
      if (!code || existingCodes.has(code) || existingCodes.has(`p:${p.id}`)) continue;
      const isMainDept = code.length <= 4;
      ins.run(`${p.name} (D0)`, isMainDept ? code : '', isMainDept ? '' : code, p.id);
      existingCodes.add(code);
      created += 1;
    }

    res.json({ ok: true, created, total_eligible: partners.length });
  });

  app.post('/api/egp/sync', authenticate, requirePermission('can_manage_egp'), async (req, res) => {
    try {
      const watchlistId = req.body?.watchlist_id ? Number(req.body.watchlist_id) : null;
      const result = await syncAllActiveWatchlists({
        triggerSource: 'manual',
        watchlistId,
        user: req.user
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/egp/sync-logs', authenticate, (req, res) => {
    const rows = db.prepare(`SELECT * FROM egp_sync_logs ORDER BY id DESC LIMIT 25`).all();
    res.json({ data: rows });
  });

  app.put('/api/egp/settings', authenticate, requirePermission('can_manage_egp'), (req, res) => {
    const body = req.body || {};
    if (body.egp_auto_sync_enabled !== undefined) {
      setSetting('egp_auto_sync_enabled', body.egp_auto_sync_enabled === '1' || body.egp_auto_sync_enabled === true ? '1' : '0');
    }
    if (body.egp_sync_interval_hours !== undefined) {
      const hrs = Math.min(168, Math.max(0.25, parseFloat(body.egp_sync_interval_hours) || 6));
      setSetting('egp_sync_interval_hours', String(hrs));
    }
    if (body.egp_global_keywords !== undefined) {
      setSetting('egp_global_keywords', String(body.egp_global_keywords ?? '').trim());
    }
    if (body.egp_notify_enabled !== undefined) {
      setSetting('egp_notify_enabled', body.egp_notify_enabled === '1' || body.egp_notify_enabled === true ? '1' : '0');
    }
    if (body.egp_govspending_api_key !== undefined) {
      const apiKey = String(body.egp_govspending_api_key || '').trim();
      if (apiKey) setSetting('egp_govspending_api_key', apiKey);
    }

    res.json({
      ok: true,
      settings: {
        egp_auto_sync_enabled: getSetting('egp_auto_sync_enabled', '1'),
        egp_sync_interval_hours: getSetting('egp_sync_interval_hours', '6'),
        egp_global_keywords: getSetting('egp_global_keywords', ''),
        egp_notify_enabled: getSetting('egp_notify_enabled', '0'),
        egp_govspending_configured: Boolean(
          (getSetting('egp_govspending_api_key', '').trim() || process.env.PPIT_EGP_GOVSPENDING_API_KEY || '').trim()
        ),
        egp_last_sync_at: getSetting('egp_last_sync_at', '')
      }
    });
  });

  // =====================================
  // PPIT e-GP ANALYTICS REPORTS & EXCEL EXPORT
  // =====================================
  function buildEgpReportData(dateFrom, dateTo) {
    let where = ` WHERE 1=1`;
    const params = [];
    if (String(dateFrom || '').trim()) {
      where += ` AND pub_date >= ?`;
      params.push(String(dateFrom).trim());
    }
    if (String(dateTo || '').trim()) {
      where += ` AND pub_date <= ?`;
      params.push(String(dateTo).trim());
    }
    const rows = db.prepare(`SELECT * FROM egp_announcements ${where} ORDER BY pub_date DESC, id DESC`).all(...params);

    const kpi = {
      total: rows.length,
      matched_count: rows.filter((r) => String(r.matched_keywords || '').trim() !== '').length,
      starred_count: rows.filter((r) => Number(r.is_starred) === 1).length,
      interested_count: rows.filter((r) => ['สนใจ', 'กำลังทำราคา', 'ยื่นซองแล้ว'].includes(r.status)).length,
      submitted_count: rows.filter((r) => r.status === 'ยื่นซองแล้ว').length,
      winner_count: rows.filter(
        (r) => r.announce_type === 'W0' || /ผู้ชนะ/.test(String(r.announce_label || '')) || /ผู้ชนะ/.test(String(r.title || ''))
      ).length
    };

    const typeMap = new Map();
    const monthMap = new Map();
    const wlMap = new Map();
    const statusMap = new Map();
    const winners = [];

    for (const r of rows) {
      const tKey = `${r.announce_type || '-'}|${r.announce_label || r.announce_type || 'ไม่ระบุ'}`;
      if (!typeMap.has(tKey)) {
        typeMap.set(tKey, { announce_type: r.announce_type || '-', announce_label: r.announce_label || r.announce_type || 'ไม่ระบุ', count: 0 });
      }
      typeMap.get(tKey).count += 1;

      const ym = String(r.pub_date || '').slice(0, 7) || 'ไม่ระบุ';
      if (!monthMap.has(ym)) monthMap.set(ym, { month: ym, count: 0, matched_count: 0 });
      const mm = monthMap.get(ym);
      mm.count += 1;
      if (String(r.matched_keywords || '').trim()) mm.matched_count += 1;

      const wlKey = r.watchlist_name || 'ประกาศทั่วไป';
      if (!wlMap.has(wlKey)) wlMap.set(wlKey, { watchlist_name: wlKey, total: 0, matched: 0, starred: 0, interested: 0 });
      const wl = wlMap.get(wlKey);
      wl.total += 1;
      if (String(r.matched_keywords || '').trim()) wl.matched += 1;
      if (Number(r.is_starred) === 1) wl.starred += 1;
      if (['สนใจ', 'กำลังทำราคา', 'ยื่นซองแล้ว'].includes(r.status)) wl.interested += 1;

      const stKey = r.status || 'ใหม่';
      statusMap.set(stKey, (statusMap.get(stKey) || 0) + 1);

      if (r.announce_type === 'W0' || /ผู้ชนะ/.test(String(r.announce_label || '')) || /ผู้ชนะ/.test(String(r.title || ''))) {
        if (winners.length < 100) winners.push(r);
      }
    }

    return {
      ok: true,
      kpi,
      by_type: Array.from(typeMap.values()).sort((a, b) => b.count - a.count),
      by_month: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      by_watchlist: Array.from(wlMap.values()).sort((a, b) => b.total - a.total),
      by_status: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
      winners,
      rows
    };
  }

  app.get('/api/egp/reports/summary', authenticate, requirePermission('page_egp_reports'), (req, res) => {
    const data = buildEgpReportData(req.query.date_from, req.query.date_to);
    delete data.rows;
    res.json(data);
  });

  app.get('/api/egp/reports/export', authenticateDownload('report'), requirePermission('page_egp_reports'), requirePermission('can_export_egp'), async (req, res) => {
    try {
      const data = buildEgpReportData(req.query.date_from, req.query.date_to);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'PPIT e-GP';
      const ws = wb.addWorksheet('e-GP Announcements', { views: [{ state: 'frozen', ySplit: 1 }] });
      const headers = ['วันที่ประกาศ', 'รหัสโครงการ', 'ประเภทประกาศ', 'วิธีจัดหา', 'หน่วยงาน / Watchlist', 'ชื่อเรื่องประกาศ', 'คีย์เวิร์ดที่ตรง', 'สถานะติดตาม', 'ลิงก์'];
      ws.addRow(headers);
      const head = ws.getRow(1);
      head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC2410C' } };
      head.height = 26;
      data.rows.forEach((r) => {
        ws.addRow([
          r.pub_date || '',
          r.project_id || '',
          r.announce_label || r.announce_type || '',
          r.method_name || '',
          r.watchlist_name || '',
          r.title || '',
          r.matched_keywords || '',
          r.status || 'ใหม่',
          r.link || ''
        ]);
      });
      ws.columns.forEach((col, i) => {
        col.width = Math.min(48, Math.max(14, String(headers[i] || '').length + 6));
      });
      const buf = Buffer.from(await wb.xlsx.writeBuffer());
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="egp_report_${new Date().toISOString().slice(0, 10)}.xlsx"`);
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerEgpRoutes };
