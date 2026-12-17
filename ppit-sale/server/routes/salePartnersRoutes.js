const { db, logActivity } = require('../../../server/db');
const { authenticate, requirePermission } = require('../../../server/auth');

function generateNextSalePartnerCode(sector) {
  const prefix = sector === 'private' ? 'PRV' : 'GOV';
  const rows = db
    .prepare(`SELECT partner_code FROM sale_partners WHERE partner_code LIKE ?`)
    .all(`${prefix}-%`);
  let maxNum = 0;
  for (const r of rows) {
    const m = String(r.partner_code || '').match(/^[A-Z]+-(\d+)$/);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

function registerSalePartnersRoutes(app) {
  const requireSaleRead = [authenticate, requirePermission('workspace_sale')];
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];

  app.get('/api/sale/partners', ...requireSaleRead, (req, res) => {
    const { q = '', sector = '', partner_role = '', active_only = '', limit = '' } = req.query;
    let sql = `
      SELECT p.*,
        (SELECT COUNT(*) FROM sale_documents sd WHERE sd.sale_partner_id = p.id) AS sale_doc_count,
        (SELECT COUNT(*) FROM purchase_documents pd WHERE pd.sale_partner_id = p.id) AS purchase_doc_count,
        (SELECT COUNT(*) FROM sale_partner_contacts pc WHERE pc.partner_id = p.id) AS contact_count
      FROM sale_partners p
      WHERE 1=1
    `;
    const params = [];
    if (active_only === '1' || active_only === 'true') {
      sql += ` AND p.is_active = 1`;
    }
    if (sector && ['government', 'private'].includes(sector)) {
      sql += ` AND p.sector = ?`;
      params.push(sector);
    }
    if (partner_role && ['customer', 'vendor', 'both', 'subcontractor', 'all'].includes(partner_role)) {
      sql += ` AND p.partner_role = ?`;
      params.push(partner_role);
    }
    if (String(q || '').trim()) {
      const kw = `%${String(q).trim()}%`;
      sql += ` AND (
        p.name LIKE ? OR p.short_name LIKE ? OR p.partner_code LIKE ?
        OR p.tax_id LIKE ? OR p.dept_code LIKE ? OR p.province LIKE ?
        OR p.contact_name LIKE ? OR p.phone LIKE ?
      )`;
      params.push(kw, kw, kw, kw, kw, kw, kw, kw);
    }
    sql += ` ORDER BY p.is_active DESC, p.name ASC`;
    const lim = parseInt(limit, 10);
    if (Number.isFinite(lim) && lim > 0) {
      sql += ` LIMIT ?`;
      params.push(Math.min(lim, 2000));
    }
    res.json({ data: db.prepare(sql).all(...params) });
  });

  app.get('/api/sale/partners/next-code', ...requireSaleRead, (req, res) => {
    const sector = req.query.sector === 'private' ? 'private' : 'government';
    res.json({ code: generateNextSalePartnerCode(sector) });
  });

  app.get('/api/sale/partners/summary', ...requireSaleRead, (req, res) => {
    const total = db.prepare(`SELECT COUNT(*) AS c FROM sale_partners`).get().c;
    const gov = db.prepare(`SELECT COUNT(*) AS c FROM sale_partners WHERE sector = 'government'`).get().c;
    const priv = db.prepare(`SELECT COUNT(*) AS c FROM sale_partners WHERE sector = 'private'`).get().c;
    const active = db.prepare(`SELECT COUNT(*) AS c FROM sale_partners WHERE is_active = 1`).get().c;
    res.json({ data: { total, government: gov, private: priv, active } });
  });

  app.get('/api/sale/partners/duplicates', ...requireSaleRead, (req, res) => {
    const rows = db.prepare(`SELECT id, partner_code, name, sector, tax_id FROM sale_partners ORDER BY id ASC`).all();
    const byNorm = new Map();
    for (const r of rows) {
      const norm = String(r.name || '').trim().toLowerCase().replace(/\s+/g, '');
      if (!norm) continue;
      if (!byNorm.has(norm)) byNorm.set(norm, []);
      byNorm.get(norm).push(r);
    }
    const groups = [...byNorm.values()].filter((g) => g.length > 1);
    res.json({ data: groups });
  });

  app.get('/api/sale/partners/:id', ...requireSaleRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const partner = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(id);
    if (!partner) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้าในระบบ PPIT Sale' });

    const contacts = db
      .prepare(`SELECT * FROM sale_partner_contacts WHERE partner_id = ? ORDER BY is_primary DESC, id ASC`)
      .all(id);
    const aliases = db
      .prepare(`SELECT * FROM sale_partner_aliases WHERE partner_id = ? ORDER BY id ASC`)
      .all(id);
    const saleDocs = db
      .prepare(
        `SELECT id, doc_type, doc_number, doc_date, status, grand_total, balance_due
         FROM sale_documents WHERE sale_partner_id = ? ORDER BY doc_date DESC, id DESC LIMIT 50`
      )
      .all(id);
    const purchaseDocs = db
      .prepare(
        `SELECT id, doc_type, doc_number, doc_date, status, grand_total, balance_due
         FROM purchase_documents WHERE sale_partner_id = ? ORDER BY doc_date DESC, id DESC LIMIT 50`
      )
      .all(id);
    const projects = db
      .prepare(
        `SELECT id, project_code, name, status, contract_value
         FROM projects WHERE sale_partner_id = ? ORDER BY id DESC LIMIT 30`
      )
      .all(id);

    res.json({
      data: {
        ...partner,
        contacts,
        aliases,
        sale_documents: saleDocs,
        purchase_documents: purchaseDocs,
        projects
      }
    });
  });

  app.post('/api/sale/partners', ...requireSaleWrite, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อคู่ค้า / ลูกค้า' });

    const sector = b.sector === 'private' ? 'private' : 'government';
    const role = ['customer', 'vendor', 'both', 'subcontractor', 'all'].includes(b.partner_role)
      ? b.partner_role
      : 'customer';
    const partnerCode = String(b.partner_code || '').trim() || generateNextSalePartnerCode(sector);
    const dupCode = db.prepare(`SELECT id FROM sale_partners WHERE partner_code = ?`).get(partnerCode);
    if (dupCode) return res.status(409).json({ error: `รหัสคู่ค้า ${partnerCode} มีอยู่แล้วในระบบ PPIT Sale` });

    const info = db
      .prepare(
        `INSERT INTO sale_partners (
          partner_code, sector, org_type, partner_role, name, short_name, tax_id,
          branch_code, dept_code, address, province, phone, email, website,
          credit_term_days, payment_method, bank_name, bank_account_no, bank_account_name,
          contact_name, contact_position, contact_phone, contact_email, contact_line,
          notes, is_active, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        partnerCode,
        sector,
        String(b.org_type || '').trim(),
        role,
        name,
        String(b.short_name || '').trim(),
        String(b.tax_id || '').trim(),
        String(b.branch_code || 'สำนักงานใหญ่').trim(),
        String(b.dept_code || '').trim(),
        String(b.address || '').trim(),
        String(b.province || '').trim(),
        String(b.phone || '').trim(),
        String(b.email || '').trim(),
        String(b.website || '').trim(),
        parseInt(b.credit_term_days ?? 30, 10) || 30,
        String(b.payment_method || '').trim(),
        String(b.bank_name || '').trim(),
        String(b.bank_account_no || '').trim(),
        String(b.bank_account_name || '').trim(),
        String(b.contact_name || '').trim(),
        String(b.contact_position || '').trim(),
        String(b.contact_phone || '').trim(),
        String(b.contact_email || '').trim(),
        String(b.contact_line || '').trim(),
        String(b.notes || '').trim(),
        b.is_active === 0 || b.is_active === false ? 0 : 1,
        req.user?.id || null
      );

    const id = Number(info.lastInsertRowid);
    if (Array.isArray(b.contacts)) {
      const insContact = db.prepare(
        `INSERT INTO sale_partner_contacts (partner_id, full_name, position, department, phone, email, line_id, is_primary, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of b.contacts) {
        if (!String(c?.full_name || '').trim()) continue;
        insContact.run(
          id,
          String(c.full_name).trim(),
          String(c.position || '').trim(),
          String(c.department || '').trim(),
          String(c.phone || '').trim(),
          String(c.email || '').trim(),
          String(c.line_id || '').trim(),
          c.is_primary ? 1 : 0,
          String(c.notes || '').trim()
        );
      }
    }

    const created = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(id);
    logActivity(req.user, 'CREATE', 'sale_partners', id, `เพิ่มคู่ค้า PPIT Sale: ${created.name} (${created.partner_code})`, req);
    res.status(201).json({ data: created });
  });

  app.put('/api/sale/partners/:id', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้าในระบบ PPIT Sale' });

    const b = req.body || {};
    const name = String(b.name ?? ex.name).trim();
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อคู่ค้า / ลูกค้า' });
    const sector = b.sector === 'private' ? 'private' : b.sector === 'government' ? 'government' : ex.sector;
    const role = ['customer', 'vendor', 'both', 'subcontractor', 'all'].includes(b.partner_role)
      ? b.partner_role
      : ex.partner_role;

    db.prepare(
      `UPDATE sale_partners
       SET partner_code = ?, sector = ?, org_type = ?, partner_role = ?, name = ?, short_name = ?,
           tax_id = ?, branch_code = ?, dept_code = ?, address = ?, province = ?, phone = ?, email = ?, website = ?,
           credit_term_days = ?, payment_method = ?, bank_name = ?, bank_account_no = ?, bank_account_name = ?,
           contact_name = ?, contact_position = ?, contact_phone = ?, contact_email = ?, contact_line = ?,
           notes = ?, is_active = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      String(b.partner_code ?? ex.partner_code).trim() || ex.partner_code,
      sector,
      String(b.org_type ?? ex.org_type).trim(),
      role,
      name,
      String(b.short_name ?? ex.short_name).trim(),
      String(b.tax_id ?? ex.tax_id).trim(),
      String(b.branch_code ?? ex.branch_code).trim(),
      String(b.dept_code ?? ex.dept_code).trim(),
      String(b.address ?? ex.address).trim(),
      String(b.province ?? ex.province).trim(),
      String(b.phone ?? ex.phone).trim(),
      String(b.email ?? ex.email).trim(),
      String(b.website ?? ex.website).trim(),
      parseInt(b.credit_term_days ?? ex.credit_term_days ?? 30, 10) || 30,
      String(b.payment_method ?? ex.payment_method).trim(),
      String(b.bank_name ?? ex.bank_name).trim(),
      String(b.bank_account_no ?? ex.bank_account_no).trim(),
      String(b.bank_account_name ?? ex.bank_account_name).trim(),
      String(b.contact_name ?? ex.contact_name).trim(),
      String(b.contact_position ?? ex.contact_position).trim(),
      String(b.contact_phone ?? ex.contact_phone).trim(),
      String(b.contact_email ?? ex.contact_email).trim(),
      String(b.contact_line ?? ex.contact_line).trim(),
      String(b.notes ?? ex.notes).trim(),
      b.is_active === undefined ? ex.is_active : b.is_active ? 1 : 0,
      id
    );

    const updated = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'sale_partners', id, `แก้ไขคู่ค้า PPIT Sale: ${updated.name}`, req);
    res.json({ data: updated });
  });

  app.delete('/api/sale/partners/:id', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้าในระบบ PPIT Sale' });

    db.prepare(`UPDATE sale_documents SET sale_partner_id = NULL WHERE sale_partner_id = ?`).run(id);
    db.prepare(`UPDATE purchase_documents SET sale_partner_id = NULL WHERE sale_partner_id = ?`).run(id);
    db.prepare(`UPDATE projects SET sale_partner_id = NULL WHERE sale_partner_id = ?`).run(id);
    db.prepare(`UPDATE goods_receipts SET sale_partner_id = NULL WHERE sale_partner_id = ?`).run(id);
    db.prepare(`DELETE FROM sale_partners WHERE id = ?`).run(id);

    logActivity(req.user, 'DELETE', 'sale_partners', id, `ลบคู่ค้า PPIT Sale: ${ex.name}`, req);
    res.json({ ok: true });
  });

  app.post('/api/sale/partners/:id/contacts', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT id FROM sale_partners WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า' });
    const b = req.body || {};
    const fullName = String(b.full_name || '').trim();
    if (!fullName) return res.status(400).json({ error: 'กรุณาระบุชื่อผู้ติดต่อ' });
    const info = db
      .prepare(
        `INSERT INTO sale_partner_contacts (partner_id, full_name, position, department, phone, email, line_id, is_primary, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        fullName,
        String(b.position || '').trim(),
        String(b.department || '').trim(),
        String(b.phone || '').trim(),
        String(b.email || '').trim(),
        String(b.line_id || '').trim(),
        b.is_primary ? 1 : 0,
        String(b.notes || '').trim()
      );
    res.status(201).json({ data: db.prepare(`SELECT * FROM sale_partner_contacts WHERE id = ?`).get(Number(info.lastInsertRowid)) });
  });

  app.delete('/api/sale/partners/:id/contacts/:cid', ...requireSaleWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const cid = parseInt(req.params.cid, 10);
    db.prepare(`DELETE FROM sale_partner_contacts WHERE id = ? AND partner_id = ?`).run(cid, id);
    res.json({ ok: true });
  });
}

module.exports = { registerSalePartnersRoutes };
