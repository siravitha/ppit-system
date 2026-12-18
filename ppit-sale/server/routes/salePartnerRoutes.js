const {
  db,
  logActivity,
  withImmediateTx,
  generateNextSalePartnerCode
} = require('../../../server/db');
const { authenticate, requirePermission } = require('../../../server/auth');
const { lookupDbdByTaxId, normalizeTaxIdDigits } = require('../../../server/dbdLookup');
const { lookupRdVatBranches, hasMultipleRdBranches } = require('../../../server/rdVatLookup');

function registerSalePartnerRoutes(app) {
  const requireSalePartnersRead = [authenticate, requirePermission('page_partners')];
  const requireSalePartnersWrite = [authenticate, requirePermission('can_write_sale')];
  const requireDelete = [authenticate, requirePermission('can_delete')];

  app.post('/api/sale/partners/:id/contacts', ...requireSalePartnersWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT id FROM sale_partners WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า' });
    const b = req.body || {};
    const fullName = String(b.contact_name || b.full_name || '').trim();
    if (!fullName) return res.status(400).json({ error: 'กรุณาระบุชื่อผู้ติดต่อ' });
    const info = db
      .prepare(
        `INSERT INTO sale_partner_contacts (partner_id, contact_name, full_name, position, department, phone, email, line_id, is_primary, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        fullName, fullName,
        String(b.position || '').trim(),
        String(b.department || '').trim(),
        String(b.phone || '').trim(),
        String(b.email || '').trim(),
        String(b.line_id || '').trim(),
        b.is_primary ? 1 : 0,
        String(b.notes || '').trim()
      );
    logActivity(req.user, 'CREATE', 'sale_partner_contacts', Number(info.lastInsertRowid), 'เพิ่มผู้ติดต่อคู่ค้า Sale', req);
    res.status(201).json({ data: db.prepare(`SELECT * FROM sale_partner_contacts WHERE id = ?`).get(Number(info.lastInsertRowid)) });
  });

  app.delete('/api/sale/partners/:id/contacts/:cid', ...requireSalePartnersWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const cid = parseInt(req.params.cid, 10);
    const result = db.prepare(`DELETE FROM sale_partner_contacts WHERE id = ? AND partner_id = ?`).run(cid, id);
    if (!result.changes) return res.status(404).json({ error: 'ไม่พบผู้ติดต่อในคู่ค้านี้' });
    logActivity(req.user, 'DELETE', 'sale_partner_contacts', cid, 'ลบผู้ติดต่อคู่ค้า Sale', req);
    res.json({ ok: true });
  });

  app.get('/api/sale/partners/next-code', ...requireSalePartnersRead, (req, res) => {
    const sector = req.query.sector === 'government' ? 'government' : 'private';
    res.json({ partner_code: generateNextSalePartnerCode(sector) });
  });

  app.get('/api/sale/partners/summary', ...requireSalePartnersRead, (req, res) => {
    const row = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_count,
           SUM(CASE WHEN sector = 'government' THEN 1 ELSE 0 END) AS gov_count,
           SUM(CASE WHEN sector = 'private' THEN 1 ELSE 0 END) AS private_count
         FROM sale_partners`
      )
      .get();
    res.json({ summary: row || { total: 0, active_count: 0, gov_count: 0, private_count: 0 } });
  });

  app.get('/api/sale/partners/duplicates', ...requireSalePartnersRead, (req, res) => {
    const rows = db
      .prepare(
        `SELECT LOWER(TRIM(name)) AS norm_name, COUNT(*) AS cnt, GROUP_CONCAT(id) AS ids
         FROM sale_partners
         GROUP BY norm_name
         HAVING cnt > 1`
      )
      .all();
    res.json({ duplicates: rows });
  });

  app.get('/api/sale/partners/lookup-tax-id/:taxId', ...requireSalePartnersRead, async (req, res) => {
    try {
      const digits = normalizeTaxIdDigits(req.params.taxId);
      if (digits.length !== 13) {
        return res.status(400).json({ error: 'กรุณาระบุเลขผู้เสียภาษี 13 หลักให้ครบถ้วน' });
      }
      const excludeId = Number(req.query.exclude_id || 0);
      const existing = db
        .prepare(
          `SELECT id, partner_code, name, sector, org_type, tax_id, branch_code, is_active
           FROM sale_partners
           WHERE REPLACE(REPLACE(COALESCE(tax_id, ''), '-', ''), ' ', '') = ?
             AND (? = 0 OR id != ?)
           ORDER BY id ASC
           LIMIT 5`
        )
        .all(digits, excludeId, excludeId);

      if (req.query.skip_external === '1') {
        return res.json({
          ok: true,
          tax_id: digits,
          existing,
          found: false,
          source: 'local',
          data: null,
          meta: null,
          message: existing.length ? 'พบเลขผู้เสียภาษีนี้ในระบบแล้ว' : 'ยังไม่พบในระบบ'
        });
      }

      const [dbd, rd] = await Promise.all([
        lookupDbdByTaxId(digits),
        lookupRdVatBranches(digits, { start: 0, limit: 15 })
      ]);
      res.json({
        ok: true,
        tax_id: digits,
        existing,
        ...dbd,
        branches: rd.branches || [],
        branches_has_more: Boolean(rd.has_more),
        branches_next_start: rd.next_start || 0
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'ค้นหาข้อมูลจากกรมพัฒนาธุรกิจการค้าไม่สำเร็จ' });
    }
  });

  app.get('/api/sale/partners/lookup-branches/:taxId', ...requireSalePartnersRead, async (req, res) => {
    try {
      const digits = normalizeTaxIdDigits(req.params.taxId);
      if (digits.length !== 13) {
        return res.status(400).json({ error: 'กรุณาระบุเลขผู้เสียภาษี 13 หลักให้ครบถ้วน' });
      }
      const start = Math.max(0, parseInt(req.query.start || '0', 10) || 0);
      const limit = Math.min(25, Math.max(1, parseInt(req.query.limit || '15', 10) || 15));
      const branchNo = req.query.branch_no !== undefined ? String(req.query.branch_no).trim() : null;
      const rd = await lookupRdVatBranches(digits, { start, limit, branchNo });
      res.json({
        ok: true,
        tax_id: digits,
        branches: rd.branches || [],
        has_more: Boolean(rd.has_more),
        next_start: rd.next_start || 0
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'ค้นหาสาขาจากกรมสรรพากรไม่สำเร็จ' });
    }
  });

  app.post('/api/sale/partners/bulk-lookup-tax-id', ...requireSalePartnersRead, async (req, res) => {
    try {
      const rawList = Array.isArray(req.body?.tax_ids) ? req.body.tax_ids : [];
      const taxIds = Array.from(
        new Set(
          rawList
            .map((v) => normalizeTaxIdDigits(v))
            .filter((d) => /^\d{13}$/.test(d))
        )
      ).slice(0, 50);

      if (taxIds.length === 0) {
        return res.status(400).json({ error: 'กรุณาระบุเลขผู้เสียภาษี 13 หลัก อย่างน้อย 1 รายการ' });
      }

      const stmtExisting = db.prepare(
        `SELECT id, partner_code, name, sector, org_type, tax_id, branch_code, is_active
         FROM sale_partners
         WHERE REPLACE(REPLACE(COALESCE(tax_id, ''), '-', ''), ' ', '') = ?
         ORDER BY id ASC
         LIMIT 5`
      );

      const delayMs = Math.min(5000, Math.max(500, parseInt(req.body?.delay_ms ?? '1500', 10) || 1500));
      const items = [];
      for (const digits of taxIds) {
        const existing = stmtExisting.all(digits);
        try {
          const dbd = await lookupDbdByTaxId(digits, { delayMs });
          const rdCheck = dbd.found ? await hasMultipleRdBranches(digits) : { has_branches: false };
          items.push({ tax_id: digits, existing, has_branches: rdCheck.has_branches, ...dbd });
        } catch (err) {
          items.push({
            tax_id: digits,
            existing,
            has_branches: false,
            found: false,
            data: null,
            meta: null,
            message: err?.message || 'ค้นหาข้อมูลไม่สำเร็จ'
          });
        }
      }

      const found_count = items.filter((it) => it.found && it.data).length;
      const existing_count = items.filter((it) => it.existing && it.existing.length > 0).length;
      const ready_count = items.filter((it) => it.found && it.data && (!it.existing || it.existing.length === 0)).length;
      const not_found_count = items.filter((it) => !it.found || !it.data).length;

      res.json({
        ok: true,
        total: items.length,
        found_count,
        ready_count,
        existing_count,
        not_found_count,
        items
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || 'ค้นหาข้อมูลจาก DBD ไม่สำเร็จ' });
    }
  });

  app.get('/api/sale/partners', ...requireSalePartnersRead, (req, res) => {
    const { q = '', search = '', sector = '', partner_role = '', active_only = '' } = req.query;
    const where = ['1=1'];
    const params = [];
    if (active_only === '1' || active_only === 'true') {
      where.push('p.is_active = 1');
    }
    if (sector === 'government' || sector === 'private') {
      where.push('p.sector = ?');
      params.push(sector);
    }
    if (partner_role) {
      where.push('(p.partner_role = ? OR p.partner_role = \'both\' OR p.partner_role = \'all\')');
      params.push(partner_role);
    }
    const keyword = String(search || q || '').trim();
    if (keyword) {
      const like = `%${keyword}%`;
      where.push('(p.name LIKE ? OR p.short_name LIKE ? OR p.partner_code LIKE ? OR p.tax_id LIKE ? OR p.province LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const partners = db
      .prepare(
        `SELECT p.*,
                (SELECT COUNT(*) FROM sale_partner_contacts c WHERE c.partner_id = p.id) AS contact_count
         FROM sale_partners p
         WHERE ${where.join(' AND ')}
         ORDER BY p.is_active DESC, p.name ASC`
      )
      .all(...params);
    res.json({ partners, data: partners });
  });

  app.get('/api/sale/partners/:id', ...requireSalePartnersRead, (req, res) => {
    const partner = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(req.params.id);
    if (!partner) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้าในระบบ Sale' });
    const contacts = db.prepare(`SELECT * FROM sale_partner_contacts WHERE partner_id = ? ORDER BY is_primary DESC, id ASC`).all(partner.id)
      .map(c => ({ ...c, contact_name: c.contact_name || c.full_name, full_name: c.full_name || c.contact_name }));
    const aliases = db.prepare(`SELECT * FROM sale_partner_aliases WHERE partner_id = ? ORDER BY id ASC`).all(partner.id);
    const saleDocs = db
      .prepare(
        `SELECT id, doc_type, doc_number, doc_date, status, grand_total, balance_due
         FROM sale_documents
         WHERE sale_partner_id = ? OR LOWER(TRIM(customer_name)) = LOWER(TRIM(?))
         ORDER BY doc_date DESC, id DESC LIMIT 30`
      )
      .all(partner.id, partner.name);
    res.json({ partner, contacts, aliases, documents: saleDocs });
  });

  app.post('/api/sale/partners', ...requireSalePartnersWrite, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อคู่ค้า / ลูกค้า' });

    const sector = b.sector === 'government' ? 'government' : 'private';
    const validRoles = new Set(['customer', 'vendor', 'both', 'subcontractor', 'all']);
    const partnerRole = validRoles.has(b.partner_role) ? b.partner_role : 'customer';
    const partnerCode = String(b.partner_code || '').trim() || generateNextSalePartnerCode(sector);
    const taxDigits = String(b.tax_id || '').replace(/\D/g, '');

    if (taxDigits) {
      const dupTax = db.prepare(`SELECT id, name FROM sale_partners WHERE tax_id = ? AND branch_code = ?`).get(taxDigits, String(b.branch_code || 'สำนักงานใหญ่').trim());
      if (dupTax) {
        return res.status(409).json({ error: `มีเลขประจำตัวผู้เสียภาษี ${taxDigits} (${dupTax.name}) ในฐานข้อมูล Sale แล้ว` });
      }
    }

    try {
      let newId = null;
      withImmediateTx(() => {
        const info = db
          .prepare(
            `INSERT INTO sale_partners (
               partner_code, sector, org_type, partner_role, name, short_name,
               tax_id, branch_code, dept_code, address, province, phone, email, website,
               credit_days, notes, is_active, created_by
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            partnerCode,
            sector,
            String(b.org_type || '').trim(),
            partnerRole,
            name,
            String(b.short_name || '').trim(),
            taxDigits,
            String(b.branch_code || 'สำนักงานใหญ่').trim() || 'สำนักงานใหญ่',
            String(b.dept_code || '').trim(),
            String(b.address || '').trim(),
            String(b.province || '').trim(),
            String(b.phone || '').trim(),
            String(b.email || '').trim(),
            String(b.website || '').trim(),
            Number(b.credit_days) || 30,
            String(b.notes || '').trim(),
            b.is_active === false || b.is_active === 0 ? 0 : 1,
            req.user?.id || null
          );
        newId = info.lastInsertRowid;

        const contacts = Array.isArray(b.contacts) ? b.contacts : [];
        const insContact = db.prepare(
          `INSERT INTO sale_partner_contacts (partner_id, contact_name, position, department, phone, email, line_id, is_primary, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const c of contacts) {
          const cName = String(c?.contact_name || c?.full_name || '').trim();
          if (!cName) continue;
          insContact.run(
            newId, cName, String(c.position || ''), String(c.department || ''),
            String(c.phone || ''), String(c.email || ''), String(c.line_id || ''),
            c.is_primary ? 1 : 0, String(c.notes || '')
          );
        }

        const aliases = Array.isArray(b.aliases) ? b.aliases : [];
        const insAlias = db.prepare(`INSERT INTO sale_partner_aliases (partner_id, alias_name, normalized_alias) VALUES (?, ?, ?)`);
        for (const al of aliases) {
          const aName = String(al?.alias_name || al || '').trim();
          if (!aName) continue;
          insAlias.run(newId, aName, aName.toLowerCase());
        }
      });

      const created = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(newId);
      logActivity(req.user, 'CREATE', 'sale_partners', newId, `เพิ่มคู่ค้า Sale: ${created.partner_code} ${created.name}`, req);
      res.status(201).json({ partner: created, id: newId, message: 'บันทึกข้อมูลคู่ค้า PPIT Sale เรียบร้อยแล้ว' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put('/api/sale/partners/:id', ...requireSalePartnersWrite, (req, res) => {
    const existing = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้าในระบบ Sale' });

    const b = req.body || {};
    const name = String(b.name || existing.name).trim();
    if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อคู่ค้า / ลูกค้า' });
    const sector = b.sector === 'government' || b.sector === 'private' ? b.sector : existing.sector;
    const taxDigits = b.tax_id !== undefined ? String(b.tax_id || '').replace(/\D/g, '') : existing.tax_id;

    try {
      withImmediateTx(() => {
        db.prepare(
          `UPDATE sale_partners
           SET sector = ?, org_type = ?, partner_role = ?, name = ?, short_name = ?,
               tax_id = ?, branch_code = ?, dept_code = ?, address = ?, province = ?,
               phone = ?, email = ?, website = ?, credit_days = ?, notes = ?, is_active = ?,
               updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          sector,
          b.org_type !== undefined ? String(b.org_type || '').trim() : existing.org_type,
          b.partner_role || existing.partner_role,
          name,
          b.short_name !== undefined ? String(b.short_name || '').trim() : existing.short_name,
          taxDigits,
          b.branch_code !== undefined ? String(b.branch_code || 'สำนักงานใหญ่').trim() : existing.branch_code,
          b.dept_code !== undefined ? String(b.dept_code || '').trim() : existing.dept_code,
          b.address !== undefined ? String(b.address || '').trim() : existing.address,
          b.province !== undefined ? String(b.province || '').trim() : existing.province,
          b.phone !== undefined ? String(b.phone || '').trim() : existing.phone,
          b.email !== undefined ? String(b.email || '').trim() : existing.email,
          b.website !== undefined ? String(b.website || '').trim() : existing.website,
          b.credit_days !== undefined ? Number(b.credit_days) || 30 : existing.credit_days,
          b.notes !== undefined ? String(b.notes || '').trim() : existing.notes,
          b.is_active === false || b.is_active === 0 ? 0 : 1,
          existing.id
        );

        if (Array.isArray(b.contacts)) {
          db.prepare(`DELETE FROM sale_partner_contacts WHERE partner_id = ?`).run(existing.id);
          const insContact = db.prepare(
            `INSERT INTO sale_partner_contacts (partner_id, contact_name, position, department, phone, email, line_id, is_primary, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          );
          for (const c of b.contacts) {
            const cName = String(c?.contact_name || c?.full_name || '').trim();
            if (!cName) continue;
            insContact.run(
              existing.id, cName, String(c.position || ''), String(c.department || ''),
              String(c.phone || ''), String(c.email || ''), String(c.line_id || ''),
              c.is_primary ? 1 : 0, String(c.notes || '')
            );
          }
        }

        if (Array.isArray(b.aliases)) {
          db.prepare(`DELETE FROM sale_partner_aliases WHERE partner_id = ?`).run(existing.id);
          const insAlias = db.prepare(`INSERT INTO sale_partner_aliases (partner_id, alias_name, normalized_alias) VALUES (?, ?, ?)`);
          for (const al of b.aliases) {
            const aName = String(al?.alias_name || al || '').trim();
            if (!aName) continue;
            insAlias.run(existing.id, aName, aName.toLowerCase());
          }
        }
      });

      const updated = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(existing.id);
      logActivity(req.user, 'UPDATE', 'sale_partners', existing.id, `แก้ไขคู่ค้า Sale: ${updated.partner_code} ${updated.name}`, req);
      res.json({ partner: updated, message: 'อัปเดตข้อมูลคู่ค้า PPIT Sale เรียบร้อยแล้ว' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/sale/partners/:id/sync-dbd', ...requireSalePartnersWrite, async (req, res) => {
    try {
      const existing = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(req.params.id);
      if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า' });
      const digits = normalizeTaxIdDigits(req.body?.tax_id || existing.tax_id);
      if (digits.length !== 13) return res.status(400).json({ error: 'กรุณาระบุเลขประจำตัวผู้เสียภาษี 13 หลัก' });
      const dbd = await lookupDbdByTaxId(digits);
      if (!dbd?.found || !dbd?.data) {
        return res.json({ ok: false, message: dbd?.message || 'ไม่พบข้อมูลนิติบุคคลในระบบ DBD' });
      }
      const d = dbd.data;
      const fullAddr =
        d.address ||
        [
          d.address_no,
          d.address_building,
          d.address_moo ? `หมู่ ${d.address_moo}` : '',
          d.address_soi ? `ซอย ${d.address_soi}` : '',
          d.address_road ? `ถนน ${d.address_road}` : '',
          d.address_subdistrict,
          d.address_district,
          d.province,
          d.postal_code
        ]
          .filter(Boolean)
          .join(' ');

      db.prepare(
        `UPDATE sale_partners
         SET name = COALESCE(NULLIF(?, ''), name),
             sector = COALESCE(NULLIF(?, ''), sector),
             org_type = COALESCE(NULLIF(?, ''), org_type),
             tax_id = ?,
             branch_code = COALESCE(NULLIF(?, ''), branch_code),
             address = COALESCE(NULLIF(?, ''), address),
             province = COALESCE(NULLIF(?, ''), province),
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        d.name || '',
        d.sector || '',
        d.org_type || '',
        digits,
        d.branch_code || '',
        fullAddr || '',
        d.province || '',
        existing.id
      );

      const updated = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(existing.id);
      res.json({ ok: true, data: updated, partner: updated, dbd, message: 'อัปเดตข้อมูลล่าสุดจาก DBD เรียบร้อยแล้ว' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/sale/partners/copy-from-doc', ...requireSalePartnersWrite, (req, res) => {
    let copied = 0;
    let skipped = 0;
    withImmediateTx(() => {
      const docPartners = db.prepare(`SELECT * FROM partners ORDER BY id ASC`).all();
      const existingNames = new Set(
        db.prepare(`SELECT LOWER(TRIM(name)) AS n FROM sale_partners`).all().map((r) => r.n)
      );
      const insert = db.prepare(
        `INSERT INTO sale_partners (
           partner_code, sector, org_type, partner_role, name, short_name,
           tax_id, branch_code, dept_code, address, province, phone, email, website,
           credit_days, notes, is_active, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of docPartners) {
        const key = String(p.name || '').trim().toLowerCase();
        if (!key || existingNames.has(key)) {
          skipped++;
          continue;
        }
        const code = generateNextSalePartnerCode(p.sector === 'government' ? 'government' : 'private');
        insert.run(
          code, p.sector || 'private', p.org_type || '', p.partner_role || 'both',
          p.name, p.short_name || '', p.tax_id || '', p.branch_code || 'สำนักงานใหญ่',
          p.dept_code || '', p.address || '', p.province || '', p.phone || '',
          p.email || '', p.website || '', p.credit_days || 30, p.notes || '',
          p.is_active ?? 1, req.user?.id || null
        );
        existingNames.add(key);
        copied++;
      }
    });
    logActivity(req.user, 'IMPORT', 'sale_partners', null, `คัดลอกคู่ค้าจาก PPIT Doc เข้า PPIT Sale: เพิ่ม ${copied} ราย (ซ้ำข้าม ${skipped} ราย)`, req);
    res.json({ ok: true, inserted: copied, copied, skipped, message: `คัดลอกคู่ค้าจาก PPIT Doc สำเร็จ ${copied} ราย (ซ้ำข้าม ${skipped} ราย)` });
  });

  app.post('/api/sale/partners/bulk-delete', ...requireDelete, (req, res) => {
    const ids = Array.from(
      new Set(
        (Array.isArray(req.body?.ids) ? req.body.ids : [])
          .map((v) => parseInt(v, 10))
          .filter((n) => Number.isInteger(n) && n > 0)
      )
    );
    if (ids.length === 0) {
      return res.status(400).json({ error: 'กรุณาเลือกรายการที่ต้องการลบอย่างน้อย 1 รายการ' });
    }
    const placeholders = ids.map(() => '?').join(',');
    const deleted = withImmediateTx(() => {
      db.prepare(`UPDATE sale_documents SET sale_partner_id = NULL WHERE sale_partner_id IN (${placeholders})`).run(...ids);
      db.prepare(`UPDATE purchase_documents SET sale_partner_id = NULL WHERE sale_partner_id IN (${placeholders})`).run(...ids);
      db.prepare(`UPDATE delivery_orders SET sale_partner_id = NULL WHERE sale_partner_id IN (${placeholders})`).run(...ids);
      db.prepare(`UPDATE goods_receipts SET sale_partner_id = NULL WHERE sale_partner_id IN (${placeholders})`).run(...ids);
      db.prepare(`UPDATE payment_vouchers SET sale_partner_id = NULL WHERE sale_partner_id IN (${placeholders})`).run(...ids);
      db.prepare(`UPDATE journal_lines SET sale_partner_id = NULL WHERE sale_partner_id IN (${placeholders})`).run(...ids);
      const info = db.prepare(`DELETE FROM sale_partners WHERE id IN (${placeholders})`).run(...ids);
      return info.changes || 0;
    });
    logActivity(req.user, 'DELETE', 'sale_partners', null, `ลบคู่ค้า Sale หลายรายการ (${deleted} รายการ)`, req);
    res.json({ ok: true, deleted, message: `ลบข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว ${deleted} รายการ` });
  });

  app.delete('/api/sale/partners/:id', ...requireDelete, (req, res) => {
    const existing = db.prepare(`SELECT * FROM sale_partners WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลคู่ค้า / ลูกค้าในระบบ Sale' });
    db.prepare(`DELETE FROM sale_partners WHERE id = ?`).run(existing.id);
    logActivity(req.user, 'DELETE', 'sale_partners', existing.id, `ลบคู่ค้า Sale: ${existing.partner_code} ${existing.name}`, req);
    res.json({ message: 'ลบข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว' });
  });
}

module.exports = { registerSalePartnerRoutes };
