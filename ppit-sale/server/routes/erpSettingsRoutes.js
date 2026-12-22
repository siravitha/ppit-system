const { db, logActivity, generateNextDocSequence, withImmediateTx } = require('../../../server/db');
const { authenticate, requireAdmin } = require('../../../server/auth');
const { normalizePrintLayout } = require('../printLayout');

function serializeTemplate(row) {
  const parse = (raw, fallback) => {
    try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
  };
  return { ...row, custom_fields: parse(row.custom_fields_json, []), layout: parse(row.layout_json, null) };
}

const DOC_TYPE_ORDER = [
  'QT', 'SO', 'DO', 'BL', 'IV', 'TX', 'RC', 'CN', 'DN',
  'PR', 'PO', 'WO', 'GR', 'ISS', 'EXP', 'EXP_CN', 'PV', 'ADV', 'JV'
];

function previewSequence(row) {
  const beYearFull = String(new Date().getFullYear() + 543);
  const yearDigits = Number(row.year_digits ?? 2);
  const yearPart = yearDigits === 4 ? beYearFull : yearDigits === 2 ? beYearFull.slice(-2) : '';
  const seqDigits = Math.max(2, Number(row.seq_digits ?? 4));
  const nextSeq = Math.max(1, Number(row.next_seq || 1));
  return `${row.prefix}${row.separator ?? '-'}${yearPart}${String(nextSeq).padStart(seqDigits, '0')}`;
}

function registerErpSettingsRoutes(app) {
  app.get('/api/erp/document-sequences', authenticate, (req, res) => {
    const rows = db.prepare(`SELECT * FROM document_sequences`).all();
    const orderIdx = new Map(DOC_TYPE_ORDER.map((t, i) => [t, i]));
    rows.sort((a, b) => (orderIdx.get(a.doc_type) ?? 999) - (orderIdx.get(b.doc_type) ?? 999));
    res.json({
      ok: true,
      data: rows.map((r) => ({ ...r, preview: previewSequence(r) }))
    });
  });

  app.get('/api/erp/document-sequences/:docType/next', authenticate, (req, res) => {
    const type = String(req.params.docType || '').toUpperCase();
    const docDate = String(req.query.doc_date || '').trim();
    if (!DOC_TYPE_ORDER.includes(type)) {
      return res.status(400).json({ error: 'ประเภทเอกสารไม่ถูกต้อง' });
    }
    const row = db.prepare(`SELECT * FROM document_sequences WHERE doc_type = ?`).get(type);
    if (!row) return res.status(404).json({ error: 'ไม่พบการตั้งค่าเลขรันเอกสาร' });
    res.json({ ok: true, doc_type: type, preview: previewSequence(row), doc_date: docDate });
  });

  app.put('/api/erp/document-sequences/:docType', authenticate, requireAdmin, (req, res) => {
    const type = String(req.params.docType || '').toUpperCase();
    const existing = db.prepare(`SELECT * FROM document_sequences WHERE doc_type = ?`).get(type);
    if (!existing) return res.status(404).json({ error: 'ไม่พบประเภทเอกสารในตารางเลขรัน' });

    const b = req.body || {};
    const prefix = String(b.prefix ?? existing.prefix).trim().slice(0, 24);
    if (!prefix) return res.status(400).json({ error: 'กรุณาระบุ Prefix ของเลขเอกสาร' });
    const yearDigits = [0, 2, 4].includes(Number(b.year_digits)) ? Number(b.year_digits) : existing.year_digits;
    const separator = String(b.separator ?? existing.separator).slice(0, 4);
    const seqDigits = Math.min(8, Math.max(2, parseInt(b.seq_digits ?? existing.seq_digits, 10) || 4));
    const nextSeq = Math.max(1, parseInt(b.next_seq ?? existing.next_seq, 10) || 1);
    const resetYearly = b.reset_yearly !== undefined ? (b.reset_yearly ? 1 : 0) : existing.reset_yearly;

    db.prepare(
      `UPDATE document_sequences
       SET prefix = ?, year_digits = ?, separator = ?, seq_digits = ?, next_seq = ?, reset_yearly = ?,
           updated_at = datetime('now', 'localtime')
       WHERE doc_type = ?`
    ).run(prefix, yearDigits, separator, seqDigits, nextSeq, resetYearly, type);

    const updated = db.prepare(`SELECT * FROM document_sequences WHERE doc_type = ?`).get(type);
    logActivity(req.user, 'UPDATE', 'document_sequences', null, `ตั้งค่าเลขรันเอกสาร ${type}: ${previewSequence(updated)}`, req);
    res.json({ ok: true, data: { ...updated, preview: previewSequence(updated) } });
  });

  app.get('/api/erp/cost-codes', authenticate, (req, res) => {
    const rows = db.prepare(`SELECT * FROM project_cost_codes ORDER BY display_order ASC, id ASC`).all();
    res.json({ ok: true, data: rows });
  });

  app.post('/api/erp/cost-codes', authenticate, requireAdmin, (req, res) => {
    const b = req.body || {};
    const code = String(b.cost_code || '').trim().toUpperCase();
    const name = String(b.name || '').trim();
    const costType = String(b.cost_type || 'other').trim();
    if (!code || !name) return res.status(400).json({ error: 'กรุณาระบุรหัสและชื่อหมวดต้นทุน' });
    try {
      const info = db
        .prepare(
          `INSERT INTO project_cost_codes (cost_code, name, cost_type, display_order)
           VALUES (?, ?, ?, ?)`
        )
        .run(code, name, costType, parseInt(b.display_order || 0, 10) || 0);
      const row = db.prepare(`SELECT * FROM project_cost_codes WHERE id = ?`).get(info.lastInsertRowid);
      res.status(201).json({ ok: true, data: row });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =====================================
  // PRINT TEMPLATES & CUSTOM FORMS CRUD
  // =====================================
  app.get('/api/erp/print-templates', authenticate, (req, res) => {
    const docType = String(req.query.doc_type || '').trim().toUpperCase();
    const activeOnly = req.query.active_only === '1';
    let where = ` WHERE 1=1`;
    const params = [];
    if (docType) {
      where += ` AND (doc_type = ? OR doc_type = 'CUSTOM')`;
      params.push(docType);
    }
    if (activeOnly) where += ` AND is_active = 1`;
    const rows = db
      .prepare(`SELECT * FROM print_templates ${where} ORDER BY is_default DESC, doc_type ASC, id ASC`)
      .all(...params)
      .map(serializeTemplate);
    res.json({ ok: true, data: rows, forms: require('../accountingForms'), operations: require('../operationForms') });
  });

  function canManageTemplates(user) {
    return user?.role === 'admin' || Boolean(user?.permissions?.can_write_sale);
  }

  function ensureDefault(type) {
    const first = db.prepare('SELECT id FROM print_templates WHERE doc_type=? AND is_active=1 ORDER BY is_default DESC,id LIMIT 1').get(type);
    if (first) db.prepare('UPDATE print_templates SET is_default=(id=?) WHERE doc_type=?').run(first.id,type);
  }

  function lastActive(row) {
    return row.is_active && row.doc_type !== 'CUSTOM' && !['ERP-PAGE','PERIOD-PAGE','FS-PAGE','ENTRY-PAGE','CHEQUE-PAGE'].includes(row.doc_type) &&
      !db.prepare('SELECT 1 FROM print_templates WHERE doc_type=? AND is_active=1 AND id<>?').get(row.doc_type,row.id);
  }

  app.post('/api/erp/print-templates', authenticate, (req, res) => {
    if (!canManageTemplates(req.user)) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์สร้างแบบพิมพ์ / ฟอร์ม' });
    }
    try {
      const b = req.body || {};
      const templateName = String(b.template_name || '').trim();
      if (!templateName) return res.status(400).json({ error: 'กรุณาระบุชื่อแบบพิมพ์ / ฟอร์ม' });
      const docType = String(b.doc_type || 'CUSTOM').trim().toUpperCase();
      const templateCode = String(b.template_code || `TPL-${docType}-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
      const isDefault = b.is_default && b.is_active !== false && b.is_active !== 0 ? 1 : 0;
      const customFieldsJson = JSON.stringify(Array.isArray(b.custom_fields) ? b.custom_fields : []);
      const paperSize = ['A4', 'A5', '80mm'].includes(b.paper_size) ? b.paper_size : 'A4';
      const layout = normalizePrintLayout(b.layout, docType, paperSize);

      const created = withImmediateTx(() => {
        if (isDefault) {
          db.prepare(`UPDATE print_templates SET is_default = 0 WHERE doc_type = ?`).run(docType);
        }

        const ins = db
          .prepare(
            `INSERT INTO print_templates (
              template_code, template_name, doc_type, header_title_th, header_title_en,
              paper_size, accent_color, show_logo, show_tax_id, show_qr_promptpay, show_signature,
              signer_label_1, signer_label_2, signer_label_3, terms_text, footer_note,
              custom_fields_json, layout_json, is_default, is_active, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            templateCode,
            templateName,
            docType,
            String(b.header_title_th || templateName).trim(),
            String(b.header_title_en || '').trim(),
            paperSize,
            String(b.accent_color || '#4f46e5').trim(),
            b.show_logo === false || b.show_logo === 0 ? 0 : 1,
            b.show_tax_id === false || b.show_tax_id === 0 ? 0 : 1,
            b.show_qr_promptpay === false || b.show_qr_promptpay === 0 ? 0 : 1,
            b.show_signature === false || b.show_signature === 0 ? 0 : 1,
            String(b.signer_label_1 || 'ผู้จัดทำเอกสาร').trim(),
            String(b.signer_label_2 || 'ผู้ตรวจสอบ / ผู้อนุมัติ').trim(),
            String(b.signer_label_3 || 'ผู้รับสินค้า / ผู้รับเงิน').trim(),
            String(b.terms_text || '').trim(),
            String(b.footer_note || '').trim(),
            customFieldsJson,
            layout ? JSON.stringify(layout) : null,
            isDefault,
            b.is_active === false || b.is_active === 0 ? 0 : 1,
            req.user.id
          );
        ensureDefault(docType);
        return db.prepare(`SELECT * FROM print_templates WHERE id = ?`).get(Number(ins.lastInsertRowid));
      });
      logActivity(req.user, 'CREATE', 'print_templates', created.id, `สร้างแบบพิมพ์ ${created.template_name} (${created.doc_type})`, req);
      res.status(201).json({ ok: true, data: serializeTemplate(created) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put('/api/erp/print-templates/:id', authenticate, (req, res) => {
    if (!canManageTemplates(req.user)) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์แก้ไขแบบพิมพ์ / ฟอร์ม' });
    }
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM print_templates WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบแบบพิมพ์ที่ต้องการแก้ไข' });

    try {
      const b = req.body || {};
      const docType = String(b.doc_type ?? ex.doc_type).trim().toUpperCase();
      const templateName = String(b.template_name ?? ex.template_name).trim();
      if (!templateName) return res.status(400).json({ error: 'กรุณาระบุชื่อแบบพิมพ์' });
      const active = b.is_active === undefined ? ex.is_active : Number(Boolean(b.is_active));
      if ((!active || docType !== ex.doc_type) && lastActive(ex)) {
        return res.status(409).json({ error: 'ต้องมีแม่แบบที่เปิดใช้อย่างน้อยหนึ่งแบบต่อประเภท' });
      }
      const isDefault = active && (b.is_default ?? ex.is_default) ? 1 : 0;
      const customFieldsJson =
        b.custom_fields !== undefined ? JSON.stringify(Array.isArray(b.custom_fields) ? b.custom_fields : []) : ex.custom_fields_json;
      const paperSize = ['A4', 'A5', '80mm'].includes(b.paper_size) ? b.paper_size : ex.paper_size;
      const existingLayout = docType === ex.doc_type ? serializeTemplate(ex).layout : null;
      const layout = normalizePrintLayout(b.layout === undefined ? existingLayout : b.layout, docType, paperSize);

      const updated = withImmediateTx(() => {
        if (isDefault) {
          db.prepare(`UPDATE print_templates SET is_default = 0 WHERE doc_type = ? AND id != ?`).run(docType, id);
        }

        db.prepare(
          `UPDATE print_templates
           SET template_name = ?, doc_type = ?, header_title_th = ?, header_title_en = ?,
               paper_size = ?, accent_color = ?, show_logo = ?, show_tax_id = ?, show_qr_promptpay = ?, show_signature = ?,
               signer_label_1 = ?, signer_label_2 = ?, signer_label_3 = ?, terms_text = ?, footer_note = ?,
               custom_fields_json = ?, layout_json = ?, is_default = ?, is_active = ?, updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(
          templateName,
          docType,
          String(b.header_title_th ?? ex.header_title_th).trim(),
          String(b.header_title_en ?? ex.header_title_en).trim(),
          paperSize,
          String(b.accent_color ?? ex.accent_color).trim(),
          b.show_logo !== undefined ? (b.show_logo ? 1 : 0) : ex.show_logo,
          b.show_tax_id !== undefined ? (b.show_tax_id ? 1 : 0) : ex.show_tax_id,
          b.show_qr_promptpay !== undefined ? (b.show_qr_promptpay ? 1 : 0) : ex.show_qr_promptpay,
          b.show_signature !== undefined ? (b.show_signature ? 1 : 0) : ex.show_signature,
          String(b.signer_label_1 ?? ex.signer_label_1).trim(),
          String(b.signer_label_2 ?? ex.signer_label_2).trim(),
          String(b.signer_label_3 ?? ex.signer_label_3).trim(),
          String(b.terms_text ?? ex.terms_text).trim(),
          String(b.footer_note ?? ex.footer_note).trim(),
          customFieldsJson,
          layout ? JSON.stringify(layout) : null,
          isDefault,
          b.is_active !== undefined ? (b.is_active ? 1 : 0) : ex.is_active,
          id
        );

        ensureDefault(ex.doc_type);
        if (docType !== ex.doc_type) ensureDefault(docType);
        return db.prepare(`SELECT * FROM print_templates WHERE id = ?`).get(id);
      });
      logActivity(req.user, 'UPDATE', 'print_templates', id, `แก้ไขแบบพิมพ์ ${updated.template_name}`, req);
      res.json({ ok: true, data: serializeTemplate(updated) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/erp/print-templates/:id', authenticate, (req, res) => {
    if (!canManageTemplates(req.user)) {
      return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ลบแบบพิมพ์ / ฟอร์ม' });
    }
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM print_templates WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบแบบพิมพ์ที่ต้องการลบ' });
    if (lastActive(ex)) return res.status(409).json({ error: 'กรุณาเปิดใช้แม่แบบอื่นในประเภทเดียวกันก่อนลบ' });
    withImmediateTx(() => {
      db.prepare('DELETE FROM print_templates WHERE id = ?').run(id);
      ensureDefault(ex.doc_type);
    });
    logActivity(req.user, 'DELETE', 'print_templates', id, `ลบแบบพิมพ์ ${ex.template_name}`, req);
    res.json({ ok: true });
  });
}

module.exports = { registerErpSettingsRoutes, generateNextDocSequence };
