const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { db, logActivity, generateNextIncomingNumber, resolveValidPartnerId, findPartnerIdByName } = require('../../../server/db');
const { authenticate, requirePermission } = require('../../../server/auth');

const ROOT_DIR = path.resolve(__dirname, '../../../..');

function registerIncomingRoutes(app, { adminOnly }) {
  const INCOMING_DIR = path.join(ROOT_DIR, 'uploads', 'incoming');
  if (!fs.existsSync(INCOMING_DIR)) fs.mkdirSync(INCOMING_DIR, { recursive: true });
  const uploadIncoming = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, INCOMING_DIR),
      filename: (req, file, cb) => {
        const originalUtf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const ext = path.extname(originalUtf8);
        const base = path.basename(originalUtf8, ext).replace(/[<>:"/\\|?*]/g, '_').slice(0, 80);
        cb(null, `${Date.now()}-${Math.round(Math.random() * 1e4)}_${base}${ext}`);
      }
    }),
    limits: { fileSize: 50 * 1024 * 1024 }
  });

  app.get('/api/incoming/next-number', authenticate, (req, res) => {
    res.json({ doc_number: generateNextIncomingNumber() });
  });

  app.get('/api/incoming', authenticate, (req, res) => {
    const { q = '', status = '', page, limit } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (q.trim()) {
      const like = `%${q.trim()}%`;
      where += ` AND (i.doc_number LIKE ? OR i.sender_org LIKE ? OR i.sender_doc_no LIKE ? OR i.subject LIKE ? OR i.assigned_to LIKE ? OR COALESCE(p.name,'') LIKE ? OR COALESCE(p.partner_code,'') LIKE ?)`;
      params.push(like, like, like, like, like, like, like);
    }
    if (status) {
      where += ` AND i.status = ?`;
      params.push(status);
    }

    const baseSelect = `
      SELECT i.*,
             c.contract_no AS ref_contract_no,
             c.agency AS ref_contract_agency,
             p.partner_code AS partner_code,
             p.name AS partner_name,
             p.sector AS partner_sector,
             p.address AS partner_address,
             p.phone AS partner_phone,
             p.contact_name AS partner_contact_name,
             p.contact_phone AS partner_contact_phone,
             p.province AS partner_province,
             p.postal_code AS partner_postal_code
      FROM incoming_documents i
      LEFT JOIN contracts c ON i.reference_contract_id = c.id
      LEFT JOIN partners p ON i.partner_id = p.id
      ${where}
      ORDER BY i.id DESC
    `;

    if (page !== undefined) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const l = Math.min(200, Math.max(10, parseInt(limit, 10) || 50));
      const total = db
        .prepare(`SELECT COUNT(*) AS cnt FROM incoming_documents i LEFT JOIN partners p ON i.partner_id = p.id ${where}`)
        .get(...params).cnt;
      const rows = db.prepare(`${baseSelect} LIMIT ? OFFSET ?`).all(...params, l, (p - 1) * l);
      return res.json({ data: rows, pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) } });
    }

    const rows = db.prepare(baseSelect).all(...params);
    res.json({ data: rows });
  });

  app.post('/api/incoming', authenticate, uploadIncoming.single('file'), (req, res) => {
    try {
      const b = req.body || {};
      const subject = String(b.subject || '').trim();
      const senderOrg = String(b.sender_org || '').trim();
      if (!subject || !senderOrg) {
        return res.status(400).json({ error: 'กรุณากรอกเรื่องและหน่วยงานผู้ส่ง' });
      }
      const docDate = String(b.doc_date || '').trim() || new Date().toISOString().slice(0, 10);
      const receivedDate = String(b.received_date || '').trim() || new Date().toISOString().slice(0, 10);
      const senderDocNo = String(b.sender_doc_no || '').trim();
      const refContractId = b.reference_contract_id ? parseInt(b.reference_contract_id, 10) : null;
      const partnerId = resolveValidPartnerId(b.partner_id) || findPartnerIdByName(senderOrg);
      const assignedTo = String(b.assigned_to || '').trim();
      const status = String(b.status || 'รับเข้า').trim();
      const notes = String(b.notes || '').trim();
      const filePath = req.file ? `uploads/incoming/${req.file.filename}` : '';
      const fileName = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : '';

      let created;
      db.exec('BEGIN IMMEDIATE');
      try {
        const docNumber = String(b.doc_number || '').trim() || generateNextIncomingNumber();
        const result = db
          .prepare(
            `INSERT INTO incoming_documents
             (doc_number, doc_date, received_date, sender_org, sender_doc_no, subject, reference_contract_id, partner_id, assigned_to, status, notes, file_path, file_name, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(docNumber, docDate, receivedDate, senderOrg, senderDocNo, subject, refContractId, partnerId, assignedTo, status, notes, filePath, fileName, req.user.id);
        created = db.prepare(`SELECT * FROM incoming_documents WHERE id = ?`).get(Number(result.lastInsertRowid));
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      logActivity(req.user, 'CREATE', 'incoming', created.id, `รับหนังสือเข้า ${created.doc_number}: ${created.subject}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/incoming/:id', authenticate, uploadIncoming.single('file'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM incoming_documents WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบหนังสือรับ' });
    const b = req.body || {};
    const filePath = req.file ? `uploads/incoming/${req.file.filename}` : ex.file_path;
    const fileName = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : ex.file_name;
    const senderOrgNext = String(b.sender_org ?? ex.sender_org).trim();
    const partnerIdNext =
      b.partner_id === '' || b.partner_id === null || b.partner_id === 'null'
        ? null
        : b.partner_id !== undefined
        ? resolveValidPartnerId(b.partner_id)
        : ex.partner_id || findPartnerIdByName(senderOrgNext);
    db.prepare(
      `UPDATE incoming_documents
       SET doc_date = ?, received_date = ?, sender_org = ?, sender_doc_no = ?, subject = ?,
           reference_contract_id = ?, partner_id = ?, assigned_to = ?, status = ?, notes = ?,
           file_path = ?, file_name = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      String(b.doc_date ?? ex.doc_date).trim(),
      String(b.received_date ?? ex.received_date).trim(),
      senderOrgNext,
      String(b.sender_doc_no ?? ex.sender_doc_no).trim(),
      String(b.subject ?? ex.subject).trim(),
      b.reference_contract_id === '' ? null : b.reference_contract_id ? parseInt(b.reference_contract_id, 10) : ex.reference_contract_id,
      partnerIdNext,
      String(b.assigned_to ?? ex.assigned_to).trim(),
      String(b.status ?? ex.status).trim(),
      String(b.notes ?? ex.notes).trim(),
      filePath,
      fileName,
      id
    );
    const updated = db.prepare(`SELECT * FROM incoming_documents WHERE id = ?`).get(id);
    logActivity(req.user, 'UPDATE', 'incoming', id, `แก้ไขหนังสือรับ ${updated.doc_number}`, req);
    res.json({ data: updated });
  });

  app.delete('/api/incoming/:id', authenticate, requirePermission('can_delete'), (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM incoming_documents WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบหนังสือรับ' });
    db.prepare(`DELETE FROM incoming_documents WHERE id = ?`).run(id);
    logActivity(req.user, 'DELETE', 'incoming', id, `ลบหนังสือรับ ${ex.doc_number}`, req);
    res.json({ ok: true });
  });
}

module.exports = { registerIncomingRoutes };
