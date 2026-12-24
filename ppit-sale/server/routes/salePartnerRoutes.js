const multer = require('multer');
const ExcelJS = require('exceljs');
const {
  db,
  logActivity,
  withImmediateTx,
  generateNextSalePartnerCode
} = require('../../../server/db');
const { authenticate, authenticateDownload, requirePermission } = require('../../../server/auth');
const { lookupDbdByTaxId, normalizeTaxIdDigits } = require('../../../server/dbdLookup');
const { lookupRdVatBranches, hasMultipleRdBranches } = require('../../../server/rdVatLookup');

const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

function registerSalePartnerRoutes(app) {
  const requireSalePartnersRead = [authenticate, requirePermission('page_partners')];
  const requireSalePartnersWrite = [authenticate, requirePermission('can_write_sale')];
  const requireSaleRead = [authenticate, requirePermission('page_sale')];
  const requireSaleWrite = [authenticate, requirePermission('can_write_sale')];
  const requireExport = [authenticateDownload('report'), requirePermission('can_export')];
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

  // ── Export / Import Sale Partners (Excel) ──────────────────────────────────
  app.get('/api/sale/partners/export', ...requireExport, async (req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*,
                (SELECT c.contact_name FROM sale_partner_contacts c WHERE c.partner_id = p.id ORDER BY c.is_primary DESC, c.id ASC LIMIT 1) AS primary_contact_name,
                (SELECT c.position FROM sale_partner_contacts c WHERE c.partner_id = p.id ORDER BY c.is_primary DESC, c.id ASC LIMIT 1) AS primary_contact_position,
                (SELECT c.phone FROM sale_partner_contacts c WHERE c.partner_id = p.id ORDER BY c.is_primary DESC, c.id ASC LIMIT 1) AS primary_contact_phone
         FROM sale_partners p
         ORDER BY p.is_active DESC, p.id DESC`
      )
      .all();
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('คู่ค้าและลูกค้า PPIT Sale', { views: [{ state: 'frozen', ySplit: 1 }] });
    const headers = [
      'รหัสคู่ค้า', 'ภาคส่วน', 'ประเภทองค์กร', 'บทบาท', 'ชื่อหน่วยงาน/บริษัท', 'ชื่อย่อ',
      'เลขผู้เสียภาษี', 'สาขา', 'รหัสหน่วยงาน e-GP', 'ที่อยู่', 'จังหวัด',
      'โทรศัพท์องค์กร', 'อีเมลองค์กร', 'เว็บไซต์', 'ผู้ติดต่อหลัก', 'ตำแหน่งผู้ติดต่อ', 'เบอร์ผู้ติดต่อ',
      'เครดิตเทอม (วัน)', 'หมายเหตุ', 'สถานะ'
    ];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(34, Math.max(13, h.length + 5)) }));
    for (const r of rows) {
      ws.addRow({
        รหัสคู่ค้า: r.partner_code || '',
        ภาคส่วน: r.sector === 'private' ? 'เอกชน' : 'หน่วยงานรัฐ',
        ประเภทองค์กร: r.org_type || '',
        บทบาท: r.partner_role || 'customer',
        'ชื่อหน่วยงาน/บริษัท': r.name || '',
        ชื่อย่อ: r.short_name || '',
        เลขผู้เสียภาษี: r.tax_id || '',
        สาขา: r.branch_code || 'สำนักงานใหญ่',
        'รหัสหน่วยงาน e-GP': r.dept_code || '',
        ที่อยู่: r.address || '',
        จังหวัด: r.province || '',
        โทรศัพท์องค์กร: r.phone || '',
        อีเมลองค์กร: r.email || '',
        เว็บไซต์: r.website || '',
        ผู้ติดต่อหลัก: r.primary_contact_name || '',
        ตำแหน่งผู้ติดต่อ: r.primary_contact_position || '',
        เบอร์ผู้ติดต่อ: r.primary_contact_phone || '',
        'เครดิตเทอม (วัน)': r.credit_days ?? 30,
        หมายเหตุ: r.notes || '',
        สถานะ: r.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'
      });
    }
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    const buf = await wb.xlsx.writeBuffer();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ppit-sale-partners-${stamp}.xlsx"`);
    res.send(Buffer.from(buf));
  });

  app.post('/api/sale/partners/import-excel', ...requireSalePartnersWrite, uploadExcel.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel (.xlsx)' });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(req.file.buffer);
      const ws = wb.worksheets[0];
      if (!ws) return res.status(400).json({ error: 'ไม่พบชีตข้อมูลในไฟล์ Excel' });

      const headerRow = ws.getRow(1);
      const colMap = {};
      headerRow.eachCell((cell, colNumber) => {
        const key = String(cell.value || '').trim().toLowerCase();
        if (key) colMap[key] = colNumber;
      });
      const getVal = (row, ...names) => {
        for (const n of names) {
          const idx = colMap[n.toLowerCase()];
          if (idx) {
            const v = row.getCell(idx).value;
            if (v && typeof v === 'object' && v.result !== undefined) return v.result;
            return v ?? '';
          }
        }
        return '';
      };

      let created = 0;
      let updated = 0;
      let skipped = 0;

      withImmediateTx(() => {
        for (let r = 2; r <= ws.rowCount; r += 1) {
          const row = ws.getRow(r);
          const name = String(getVal(row, 'name', 'ชื่อหน่วยงาน/บริษัท', 'ชื่อลูกค้า', 'ชื่อคู่ค้า') || '').trim();
          if (!name) {
            skipped += 1;
            continue;
          }
          const rawSector = String(getVal(row, 'sector', 'ภาคส่วน') || '').trim().toLowerCase();
          const sector = rawSector === 'private' || rawSector === 'เอกชน' ? 'private' : 'government';
          const rawRole = String(getVal(row, 'partner_role', 'บทบาท') || 'customer').trim().toLowerCase();
          const partnerRole = ['customer', 'vendor', 'both'].includes(rawRole)
            ? rawRole
            : rawRole.includes('ขาย') || rawRole.includes('ซัพ')
            ? 'vendor'
            : rawRole.includes('ทั้ง')
            ? 'both'
            : 'customer';
          const rawCode = String(getVal(row, 'partner_code', 'รหัสคู่ค้า', 'รหัส') || '').trim().toUpperCase();
          const taxId = normalizeTaxIdDigits(String(getVal(row, 'tax_id', 'เลขผู้เสียภาษี') || ''));
          const branchCode = String(getVal(row, 'branch_code', 'สาขา') || 'สำนักงานใหญ่').trim() || 'สำนักงานใหญ่';

          let existing = rawCode ? db.prepare(`SELECT id, partner_code FROM sale_partners WHERE UPPER(partner_code) = UPPER(?)`).get(rawCode) : null;
          if (!existing && taxId.length === 13) {
            existing = db.prepare(`SELECT id, partner_code FROM sale_partners WHERE tax_id = ? AND branch_code = ?`).get(taxId, branchCode);
          }
          if (!existing) {
            existing = db.prepare(`SELECT id, partner_code FROM sale_partners WHERE LOWER(TRIM(name)) = LOWER(?)`).get(name);
          }

          const partnerCode = existing?.partner_code || rawCode || generateNextSalePartnerCode(sector);
          const creditDays = Math.max(0, parseInt(getVal(row, 'credit_days', 'credit_term_days', 'เครดิตเทอม (วัน)'), 10) || 30);
          let partnerId = existing?.id || null;

          if (existing) {
            db.prepare(
              `UPDATE sale_partners
               SET sector = ?, org_type = ?, partner_role = ?, name = ?, short_name = ?,
                   tax_id = COALESCE(NULLIF(?, ''), tax_id), branch_code = ?, dept_code = ?,
                   address = ?, province = ?, phone = ?, email = ?, website = ?,
                   credit_days = ?, notes = ?,
                   updated_at = datetime('now', 'localtime')
               WHERE id = ?`
            ).run(
              sector,
              String(getVal(row, 'org_type', 'ประเภทองค์กร') || '').trim(),
              partnerRole,
              name,
              String(getVal(row, 'short_name', 'ชื่อย่อ') || '').trim(),
              taxId,
              branchCode,
              String(getVal(row, 'dept_code', 'รหัสหน่วยงาน e-gp') || '').trim(),
              String(getVal(row, 'address', 'ที่อยู่') || '').trim(),
              String(getVal(row, 'province', 'จังหวัด') || '').trim(),
              String(getVal(row, 'phone', 'โทรศัพท์องค์กร') || '').trim(),
              String(getVal(row, 'email', 'อีเมลองค์กร') || '').trim(),
              String(getVal(row, 'website', 'เว็บไซต์') || '').trim(),
              creditDays,
              String(getVal(row, 'notes', 'หมายเหตุ') || '').trim(),
              existing.id
            );
            updated += 1;
          } else {
            const ins = db.prepare(
              `INSERT INTO sale_partners (
                partner_code, sector, org_type, partner_role, name, short_name,
                tax_id, branch_code, dept_code, address, province, phone, email, website,
                credit_days, notes, is_active, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
            ).run(
              partnerCode,
              sector,
              String(getVal(row, 'org_type', 'ประเภทองค์กร') || '').trim(),
              partnerRole,
              name,
              String(getVal(row, 'short_name', 'ชื่อย่อ') || '').trim(),
              taxId,
              branchCode,
              String(getVal(row, 'dept_code', 'รหัสหน่วยงาน e-gp') || '').trim(),
              String(getVal(row, 'address', 'ที่อยู่') || '').trim(),
              String(getVal(row, 'province', 'จังหวัด') || '').trim(),
              String(getVal(row, 'phone', 'โทรศัพท์องค์กร') || '').trim(),
              String(getVal(row, 'email', 'อีเมลองค์กร') || '').trim(),
              String(getVal(row, 'website', 'เว็บไซต์') || '').trim(),
              creditDays,
              String(getVal(row, 'notes', 'หมายเหตุ') || '').trim(),
              req.user.id
            );
            partnerId = Number(ins.lastInsertRowid);
            created += 1;
          }

          const cName = String(getVal(row, 'contact_name', 'ผู้ติดต่อหลัก') || '').trim();
          if (cName && partnerId) {
            const cPos = String(getVal(row, 'contact_position', 'ตำแหน่งผู้ติดต่อ') || '').trim();
            const cPhone = String(getVal(row, 'contact_phone', 'เบอร์ผู้ติดต่อ') || '').trim();
            const exContact = db.prepare(`SELECT id FROM sale_partner_contacts WHERE partner_id = ? AND is_primary = 1 LIMIT 1`).get(partnerId);
            if (exContact) {
              db.prepare(`UPDATE sale_partner_contacts SET contact_name = ?, full_name = ?, position = ?, phone = ? WHERE id = ?`).run(
                cName, cName, cPos, cPhone, exContact.id
              );
            } else {
              db.prepare(
                `INSERT INTO sale_partner_contacts (partner_id, contact_name, full_name, position, phone, is_primary) VALUES (?, ?, ?, ?, ?, 1)`
              ).run(partnerId, cName, cName, cPos, cPhone);
            }
          }
        }
      });

      logActivity(req.user, 'IMPORT', 'sale_partners', null, `นำเข้าคู่ค้า Sale Excel: ใหม่ ${created}, อัปเดต ${updated}`, req);
      res.json({ ok: true, created, updated, skipped });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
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
      ).slice(0, 300);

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

  app.post('/api/sale/partners/copy-from-doc', ...requireSalePartnersWrite, (_req, res) => {
    res.status(403).json({
      error: 'ฐานข้อมูลคู่ค้าและลูกค้าใน PPIT Sale เป็นแกนหลักแยกอิสระ (ppit-sale.db) ห้ามนำเข้าจาก PPIT Doc หรือ PPIT e-GP'
    });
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

  // ── Sale-isolated Settings (ppit-sale.db: sale_settings) ───────────────────

  app.get('/api/sale/settings', ...requireSaleRead, (_req, res) => {
    const rows = db.prepare(`SELECT key, value FROM sale_settings`).all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ settings });
  });

  app.put('/api/sale/settings', ...requireSaleWrite, (req, res) => {
    const allowed = [
      'company_name', 'company_branch', 'company_address', 'company_address_line',
      'company_address_no', 'company_address_building', 'company_address_moo',
      'company_address_soi', 'company_address_road', 'company_address_subdistrict',
      'company_address_district', 'company_address_province', 'company_address_postal_code',
      'company_phone', 'company_email', 'company_tax_id', 'company_logo', 'company_stamp',
      'company_bank_name', 'company_bank_branch', 'company_bank_account_no',
      'company_bank_account_name', 'company_promptpay_id', 'company_bank_accounts',
      'sale_prefix', 'sale_default_qt_terms', 'sale_default_iv_terms', 'sale_menu_visibility'
    ];
    const body = req.body || {};
    const upsert = db.prepare(
      `INSERT INTO sale_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    withImmediateTx(() => {
      for (const k of allowed) {
        if (body[k] !== undefined) {
          const val = typeof body[k] === 'object' && body[k] !== null ? JSON.stringify(body[k]) : String(body[k] ?? '');
          upsert.run(k, val);
        }
      }
    });
    const rows = db.prepare(`SELECT key, value FROM sale_settings`).all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    logActivity(req.user, 'UPDATE', 'sale_settings', null, 'อัปเดตตั้งค่าระบบ PPIT Sale', req);
    res.json({ ok: true, settings });
  });

  // ── Sale-isolated Employees (ppit-sale.db: sale_employees) ────────────────
  app.get('/api/sale/employees', ...requireSaleRead, (req, res) => {
    const { active } = req.query;
    const rows = db
      .prepare(
        active === '1'
          ? `SELECT * FROM sale_employees WHERE is_active = 1 ORDER BY is_approver DESC, id ASC`
          : `SELECT * FROM sale_employees ORDER BY is_approver DESC, id ASC`
      )
      .all();
    res.json({ data: rows });
  });

  app.post('/api/sale/employees', ...requireSaleWrite, (req, res) => {
    const body = req.body || {};
    const fullName = String(body.full_name || '').trim();
    if (!fullName) return res.status(400).json({ error: 'กรุณาระบุชื่อ-นามสกุลพนักงาน' });
    let empCode = String(body.emp_code || '').trim();
    if (!empCode) {
      const cnt = db.prepare(`SELECT COUNT(*) AS cnt FROM sale_employees`).get().cnt;
      empCode = `SEMP-${String(cnt + 1).padStart(3, '0')}`;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO sale_employees (emp_code, full_name, position, department, phone, email, is_creator, is_approver, signature_data, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .run(
          empCode,
          fullName,
          String(body.position || '').trim(),
          String(body.department || '').trim(),
          String(body.phone || '').trim(),
          String(body.email || '').trim(),
          body.is_creator ? 1 : 0,
          body.is_approver ? 1 : 0,
          String(body.signature_data || ''),
        );
      const created = db.prepare(`SELECT * FROM sale_employees WHERE id = ?`).get(info.lastInsertRowid);
      logActivity(req.user, 'CREATE', 'sale_employees', created.id, `เพิ่มพนักงาน Sale: ${created.emp_code} ${created.full_name}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'รหัสพนักงานซ้ำในระบบ PPIT Sale' });
      }
      throw err;
    }
  });

  app.put('/api/sale/employees/:id', ...requireSaleWrite, (req, res) => {
    const existing = db.prepare(`SELECT * FROM sale_employees WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลพนักงานในระบบ PPIT Sale' });
    const body = req.body || {};
    const fullName = String(body.full_name ?? existing.full_name).trim();
    if (!fullName) return res.status(400).json({ error: 'กรุณาระบุชื่อ-นามสกุลพนักงาน' });
    const empCode = String(body.emp_code ?? existing.emp_code).trim() || existing.emp_code;
    try {
      db.prepare(
        `UPDATE sale_employees
         SET emp_code = ?, full_name = ?, position = ?, department = ?, phone = ?, email = ?,
             is_creator = ?, is_approver = ?, signature_data = ?, is_active = ?,
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        empCode,
        fullName,
        String(body.position ?? existing.position).trim(),
        String(body.department ?? existing.department).trim(),
        String(body.phone ?? existing.phone).trim(),
        String(body.email ?? existing.email).trim(),
        body.is_creator !== undefined ? (body.is_creator ? 1 : 0) : existing.is_creator,
        body.is_approver !== undefined ? (body.is_approver ? 1 : 0) : existing.is_approver,
        body.signature_data !== undefined ? String(body.signature_data || '') : existing.signature_data,
        body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active,
        existing.id
      );
      const updated = db.prepare(`SELECT * FROM sale_employees WHERE id = ?`).get(existing.id);
      logActivity(req.user, 'UPDATE', 'sale_employees', existing.id, `แก้ไขพนักงาน Sale: ${updated.emp_code} ${updated.full_name}`, req);
      res.json({ data: updated });
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'รหัสพนักงานซ้ำในระบบ PPIT Sale' });
      }
      throw err;
    }
  });

  app.delete('/api/sale/employees/:id', ...requireDelete, (req, res) => {
    const existing = db.prepare(`SELECT * FROM sale_employees WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลพนักงานในระบบ PPIT Sale' });
    db.prepare(`DELETE FROM sale_employees WHERE id = ?`).run(existing.id);
    logActivity(req.user, 'DELETE', 'sale_employees', existing.id, `ลบพนักงาน Sale: ${existing.emp_code} ${existing.full_name}`, req);
    res.json({ ok: true, message: 'ลบข้อมูลพนักงานเรียบร้อยแล้ว' });
  });

  // ── Export / Import Sale Employees (Excel) ─────────────────────────────────
  app.get('/api/sale/employees/export', ...requireExport, async (req, res) => {
    const rows = db.prepare(`SELECT * FROM sale_employees ORDER BY is_approver DESC, id ASC`).all();
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('ทะเบียนพนักงาน PPIT Sale', { views: [{ state: 'frozen', ySplit: 1 }] });
    const headers = [
      'รหัสพนักงาน', 'ชื่อ-นามสกุล', 'ตำแหน่ง', 'แผนก', 'โทรศัพท์', 'อีเมล',
      'ผู้จัดทำเอกสาร', 'ผู้อนุมัติ', 'มีลายเซ็นดิจิทัล', 'ลายเซ็น (Base64)', 'สถานะ'
    ];
    ws.columns = headers.map((h) => ({ header: h, key: h, width: h === 'ลายเซ็น (Base64)' ? 24 : 18 }));
    for (const r of rows) {
      ws.addRow({
        รหัสพนักงาน: r.emp_code || '',
        'ชื่อ-นามสกุล': r.full_name || '',
        ตำแหน่ง: r.position || '',
        แผนก: r.department || '',
        โทรศัพท์: r.phone || '',
        อีเมล: r.email || '',
        ผู้จัดทำเอกสาร: r.is_creator ? 'ใช่' : 'ไม่',
        ผู้อนุมัติ: r.is_approver ? 'ใช่' : 'ไม่',
        มีลายเซ็นดิจิทัล: r.signature_data ? 'มี' : 'ไม่มี',
        'ลายเซ็น (Base64)': r.signature_data || '',
        สถานะ: r.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'
      });
    }
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
    const buf = await wb.xlsx.writeBuffer();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ppit-sale-employees-${stamp}.xlsx"`);
    res.send(Buffer.from(buf));
  });

  app.post('/api/sale/employees/import-excel', ...requireSaleWrite, uploadExcel.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel (.xlsx)' });
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(req.file.buffer);
      const ws = wb.worksheets[0];
      if (!ws) return res.status(400).json({ error: 'ไม่พบชีตข้อมูลในไฟล์ Excel' });

      const headerRow = ws.getRow(1);
      const colMap = {};
      headerRow.eachCell((cell, colNumber) => {
        const key = String(cell.value || '').trim().toLowerCase();
        if (key) colMap[key] = colNumber;
      });
      const getVal = (row, ...names) => {
        for (const n of names) {
          const idx = colMap[n.toLowerCase()];
          if (idx) {
            const v = row.getCell(idx).value;
            if (v && typeof v === 'object' && v.result !== undefined) return v.result;
            return v ?? '';
          }
        }
        return '';
      };

      const isYes = (v, def = false) => {
        const s = String(v ?? '').trim().toLowerCase();
        if (!s) return def;
        return ['1', 'true', 'ใช่', 'yes', 'y'].includes(s);
      };

      let created = 0;
      let updated = 0;
      let skipped = 0;

      withImmediateTx(() => {
        for (let r = 2; r <= ws.rowCount; r += 1) {
          const row = ws.getRow(r);
          const fullName = String(getVal(row, 'full_name', 'ชื่อ-นามสกุล', 'ชื่อพนักงาน') || '').trim();
          if (!fullName) {
            skipped += 1;
            continue;
          }
          const rawCode = String(getVal(row, 'emp_code', 'รหัสพนักงาน') || '').trim();
          let existing = rawCode ? db.prepare(`SELECT * FROM sale_employees WHERE UPPER(emp_code) = UPPER(?)`).get(rawCode) : null;
          if (!existing) {
            existing = db.prepare(`SELECT * FROM sale_employees WHERE LOWER(TRIM(full_name)) = LOWER(?)`).get(fullName);
          }

          const empCode = existing?.emp_code || rawCode || `SEMP-${String(db.prepare(`SELECT COUNT(*) AS cnt FROM sale_employees`).get().cnt + 1).padStart(3, '0')}`;
          const sigVal = String(getVal(row, 'signature_data', 'ลายเซ็น (base64)') || '').trim();

          if (existing) {
            db.prepare(
              `UPDATE sale_employees
               SET full_name = ?, position = ?, department = ?, phone = ?, email = ?,
                   is_creator = ?, is_approver = ?,
                   signature_data = COALESCE(NULLIF(?, ''), signature_data),
                   updated_at = datetime('now', 'localtime')
               WHERE id = ?`
            ).run(
              fullName,
              String(getVal(row, 'position', 'ตำแหน่ง') || '').trim(),
              String(getVal(row, 'department', 'แผนก') || '').trim(),
              String(getVal(row, 'phone', 'โทรศัพท์') || '').trim(),
              String(getVal(row, 'email', 'อีเมล') || '').trim(),
              isYes(getVal(row, 'is_creator', 'ผู้จัดทำเอกสาร'), Boolean(existing.is_creator)) ? 1 : 0,
              isYes(getVal(row, 'is_approver', 'ผู้อนุมัติ'), Boolean(existing.is_approver)) ? 1 : 0,
              sigVal,
              existing.id
            );
            updated += 1;
          } else {
            db.prepare(
              `INSERT INTO sale_employees (emp_code, full_name, position, department, phone, email, is_creator, is_approver, signature_data, is_active)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
            ).run(
              empCode,
              fullName,
              String(getVal(row, 'position', 'ตำแหน่ง') || '').trim(),
              String(getVal(row, 'department', 'แผนก') || '').trim(),
              String(getVal(row, 'phone', 'โทรศัพท์') || '').trim(),
              String(getVal(row, 'email', 'อีเมล') || '').trim(),
              isYes(getVal(row, 'is_creator', 'ผู้จัดทำเอกสาร'), true) ? 1 : 0,
              isYes(getVal(row, 'is_approver', 'ผู้อนุมัติ'), false) ? 1 : 0,
              sigVal
            );
            created += 1;
          }
        }
      });

      logActivity(req.user, 'IMPORT', 'sale_employees', null, `นำเข้าพนักงาน Sale Excel: ใหม่ ${created}, อัปเดต ${updated}`, req);
      res.json({ ok: true, created, updated, skipped });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerSalePartnerRoutes };
