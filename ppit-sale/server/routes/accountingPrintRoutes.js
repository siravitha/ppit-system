const { db, logActivity } = require('../../../server/db');
const { authenticate, requirePermission } = require('../../../server/auth');
const forms = [...require('../accountingForms'), ...require('../operationForms')];

module.exports = function registerAccountingPrintRoutes(app, services) {
  const read = [authenticate, requirePermission('page_accounting')];
  const root = '/api/accounting/print';
  app.get(root + '/source', ...read, (req, res) => {
    const { type, month, from, to } = req.query;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || ![from,to].every(d => /^\d{4}-\d\d-\d\d$/.test(d)) || from > to)
      return res.status(400).json({ error: 'ตรวจสอบช่วงวันที่' });
    let data;
    switch (type) {
      case 'FA-DEP':
      case 'FA-DEP-Y':
        data = db.prepare(`SELECT a.asset_code,a.name,l.period_key,l.amount,j.entry_no
          FROM asset_depreciation_logs l JOIN fixed_assets a ON a.id=l.asset_id
          LEFT JOIN journal_entries j ON j.id=l.journal_entry_id
          WHERE l.period_key LIKE ? ORDER BY a.asset_code,l.period_key`)
          .all(type === 'FA-DEP' ? month : month.slice(0,4) + '-%');
        break;
      case 'WHT-IN':
        data = db.prepare(`SELECT p.payment_date,d.doc_number,d.customer_name,d.customer_tax_id,
          p.reference_no,p.amount,p.wht_deducted FROM sale_payments p JOIN sale_documents d ON d.id=p.doc_id
          WHERE p.wht_deducted>0 AND d.status!='ยกเลิก' AND substr(p.payment_date,1,7)=?
          ORDER BY p.payment_date,p.id`).all(month);
        break;
      case 'JV': case 'AJV': case 'RJV': case 'CJV':
        data = db.prepare(`SELECT id,entry_no,entry_date,description FROM journal_entries
          WHERE status='posted' AND entry_date BETWEEN ? AND ? ORDER BY entry_date DESC,id DESC`).all(from,to);
        break;
      case 'CLOSE':
        data = db.prepare(`SELECT period_key,is_closed,closed_at FROM accounting_periods WHERE period_key=?`).all(month);
        break;
      default: return res.status(400).json({ error: 'ไม่รองรับประเภทนี้' });
    }
    res.json({ data });
  });

  // Immutable copies for reprinting. Saving a copy never posts a journal or changes an asset.
  function canReadType(user,type) {
    const form = forms.find(f => f.id === type);
    if (!form) return false;
    const has = key => user.role === 'admin' || Boolean(user.permissions?.[key]);
    return has(form.permission || 'page_accounting') &&
      (!(form.cost || type === 'PL-PROJ') || has('view_cost_margin'));
  }
  app.get(root + '/operations', authenticate, (req,res) => {
    const form = forms.find(f => f.id === req.query.type && f.source);
    if (!form || !canReadType(req.user,form.id)) return res.status(403).json({error:'ไม่มีสิทธิ์ดูรายงานนี้'});
    const { from,to } = req.query;
    if (req.query.choices !== '1' && (! [from,to].every(v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) || from>to))
      return res.status(400).json({error:'ตรวจสอบช่วงวันที่'});
    const result = require('../operationReports')(db,services,form,req.query);
    if (!result) return res.status(404).json({error:'ไม่พบรายการอ้างอิง กรุณาเลือกใหม่'});
    res.json(result);
  });
  app.get(root + '/records', authenticate, (req,res) => {
    if (!canReadType(req.user,req.query.type)) return res.sendStatus(403);
    res.json({ data: db.prepare(`SELECT id,created_at FROM accounting_form_records
      WHERE doc_type=? AND created_by=? ORDER BY id DESC`).all(String(req.query.type), req.user.id) });
  });
  app.get(root + '/records/:id', authenticate, (req,res) => {
    const row = db.prepare('SELECT doc_type,snapshot FROM accounting_form_records WHERE id=? AND created_by=?')
      .get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'ไม่พบเอกสาร' });
    if (!canReadType(req.user,row.doc_type)) return res.sendStatus(403);
    res.json({ data: JSON.parse(row.snapshot) });
  });
  app.post(root + '/records', authenticate, requirePermission('can_write_sale'), (req,res) => {
    const { type, report, fields } = req.body || {};
    const snapshot = JSON.stringify(req.body || {});
    if (!canReadType(req.user,type)) return res.sendStatus(403);
    const cells = row => Array.isArray(row) && row.every(v => typeof v==='string' || Number.isFinite(v));
    if (!forms.some(f => f.id === type) || req.body.template?.doc_type !== type || !req.body.company
        || !Array.isArray(report?.rows) || !report.rows.every(cells) || !cells(report.headers) || !cells(report.totals)
        || !Array.isArray(fields) || !fields.every(cells) || (type==='WHT50' && !report.doc)
        || Buffer.byteLength(snapshot) > 3000000)
      return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้องหรือขนาดเกิน 3 MB' });
    const result = db.prepare('INSERT INTO accounting_form_records(doc_type,created_by,snapshot) VALUES (?,?,?)')
      .run(type,req.user.id,snapshot);
    logActivity(req.user,'create','accounting_form_records',result.lastInsertRowid,type,req);
    res.json({ id: result.lastInsertRowid });
  });

  app.post(root + '/excel', authenticate, requirePermission('can_export'), async (req,res,next) => {
    try {
      const { rows, type } = req.body || {};
      if (!canReadType(req.user,type)) return res.sendStatus(403);
      if (!forms.some(f => f.id === type) || !Array.isArray(rows) || rows.length > 50000 ||
          !rows.every(row => Array.isArray(row) && row.length <= 24 &&
            row.every(v => typeof v === 'number' || (typeof v === 'string' && v.length <= 32767))))
        return res.status(400).json({ error: 'ตรวจสอบข้อมูล หรือลดช่วงวันที่ส่งออก' });
      const Excel = require('exceljs');
      const book = new Excel.Workbook();
      const sheet = book.addWorksheet(type, { pageSetup: { fitToPage:true, fitToWidth:1, fitToHeight:0 } });
      sheet.addRows(rows);
      sheet.columns.forEach(col => {
        col.width = 22;
        col.numFmt = '#,##0.00';
        col.alignment = { wrapText:true, vertical:'middle' };
      });
      sheet.getRow(1).font = { bold:true, size:15 };
      const buffer = await book.xlsx.writeBuffer();
      res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);
    } catch (err) { next(err); }
  });
};
