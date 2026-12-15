const multer = require('multer');
const ExcelJS = require('exceljs');
const { db, logActivity, contractRefSortExpr } = require('../db');
const { authenticate, authenticateDownload, requirePermission } = require('../auth');
const { toThaiDate, toThaiDateTime, thaiDateStamp } = require('../thaiDate');

const CONTRACT_STATUSES = ['ดำเนินการ', 'รอส่งมอบ', 'อยู่ในระยะรับประกัน', 'เสร็จสิ้น', 'ยกเลิก'];
const PAYMENT_STATUSES = ['ยังไม่วางบิล', 'วางบิลบางส่วน', 'วางบิลแล้ว', 'รับเงินครบแล้ว'];
const GUARANTEE_TYPES = ['ไม่มี', 'เงินสด', 'หนังสือค้ำประกันธนาคาร (LG)', 'แคชเชียร์เช็ค', 'พันธบัตรรัฐบาล'];
const GUARANTEE_STATUSES = ['ไม่มี', 'วางค้ำอยู่', 'ทำเรื่องขอคืนแล้ว', 'ได้รับคืนแล้ว'];

const pad = (n) => String(n).padStart(2, '0');

function toCsv(headers, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (
    '\uFEFF' +
    [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n')
  );
}

async function sendTable(res, { filename, sheetName, headers, rows, format }) {
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    return res.send(toCsv(headers, rows));
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PPIT Doc';
  const ws = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = headers.map((h) => ({ header: h, key: h, width: Math.min(42, Math.max(12, h.length + 6)) }));
  rows.forEach((r) => ws.addRow(r));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 28;
  const buf = await wb.xlsx.writeBuffer();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
  res.send(Buffer.from(buf));
}

function cellText(v) {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('').trim();
    if (v.text !== undefined) return cellText(v.text);
    if (v.result !== undefined) return cellText(v.result);
    return '';
  }
  return String(v).trim();
}

function parseDateValue(raw) {
  if (raw == null || raw === '') return { value: '' };
  let y, m, d;
  if (raw instanceof Date) {
    y = raw.getUTCFullYear();
    m = raw.getUTCMonth() + 1;
    d = raw.getUTCDate();
  } else if (typeof raw === 'number') {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
    y = dt.getUTCFullYear();
    m = dt.getUTCMonth() + 1;
    d = dt.getUTCDate();
  } else {
    const s = cellText(raw);
    let mt;
    if ((mt = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
      y = +mt[1];
      m = +mt[2];
      d = +mt[3];
    } else if ((mt = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) {
      d = +mt[1];
      m = +mt[2];
      y = +mt[3];
    } else {
      return { error: `รูปแบบวันที่ไม่ถูกต้อง "${s}" (ใช้ YYYY-MM-DD หรือ วว/ดด/ปปปป)` };
    }
  }
  if (y > 2400) y -= 543;
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y < 1990 || y > 2100 || t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) {
    return { error: `วันที่ไม่มีอยู่จริง (${d}/${m}/${y})` };
  }
  return { value: `${y}-${pad(m)}-${pad(d)}` };
}

const CONTRACT_COLS = [
  { h: 'ID (ห้ามแก้ไข)', k: 'id', t: 'id', w: 10 },
  { h: 'เลขที่ภายใน', k: 'ref_no', t: 'text', w: 12 },
  { h: 'สัญญาเลขที่', k: 'contract_no', t: 'text', w: 26 },
  { h: 'ประเภทสัญญา', k: 'contract_type', t: 'text', w: 26 },
  { h: 'หน่วยงาน', k: 'agency', t: 'text', w: 30 },
  { h: 'ปีงบประมาณ', k: 'budget_year', t: 'text', w: 12 },
  { h: 'มูลค่าสัญญา (บาท)', k: 'contract_value', t: 'num', w: 18 },
  { h: 'วันที่ทำสัญญา', k: 'sign_date', t: 'date', w: 16 },
  { h: 'ครบกำหนดส่งมอบ', k: 'delivery_date', t: 'date', w: 16 },
  { h: 'วันที่ส่งมอบจริง', k: 'actual_delivery_date', t: 'date', w: 16 },
  { h: 'วันที่ตรวจรับ', k: 'inspection_date', t: 'date', w: 16 },
  { h: 'วันสิ้นสุดสัญญา', k: 'end_date', t: 'date', w: 16 },
  { h: 'วันสิ้นสุดรับประกัน', k: 'warranty_end_date', t: 'date', w: 18 },
  { h: 'สถานะสัญญา', k: 'status', t: 'enum', values: CONTRACT_STATUSES, w: 20 },
  { h: 'สถานะการรับเงิน', k: 'payment_status', t: 'enum', values: PAYMENT_STATUSES, w: 18 },
  { h: 'ประเภทหลักประกัน', k: 'guarantee_type', t: 'enum', values: GUARANTEE_TYPES, w: 28 },
  { h: 'ยอดหลักประกัน (บาท)', k: 'guarantee_amount', t: 'num', w: 18 },
  { h: 'เล่มที่หลักประกัน', k: 'guarantee_book_no', t: 'text', w: 16 },
  { h: 'เลขที่หลักประกัน', k: 'guarantee_no', t: 'text', w: 20 },
  { h: 'ธนาคาร/ผู้ออกหลักประกัน', k: 'guarantee_bank', t: 'text', w: 22 },
  { h: 'สถานะหลักประกัน', k: 'guarantee_status', t: 'enum', values: GUARANTEE_STATUSES, w: 18 },
  { h: 'วันที่ได้รับคืนหลักประกัน', k: 'guarantee_return_date', t: 'date', w: 20 },
  { h: 'ค่าปรับ (% ต่อวัน)', k: 'penalty_rate', t: 'num', w: 16 },
  { h: 'ผู้รับผิดชอบ (ห้างฯ)', k: 'responsible_person', t: 'text', w: 22 },
  { h: 'ผู้ประสานงาน (หน่วยงาน)', k: 'contact_name', t: 'text', w: 24 },
  { h: 'เบอร์โทรผู้ประสานงาน', k: 'contact_phone', t: 'text', w: 20 },
  { h: 'หมายเหตุ', k: 'notes', t: 'text', w: 34 }
];

async function buildContractTemplate() {
  const contracts = db.prepare(`SELECT * FROM contracts ORDER BY ${contractRefSortExpr('')} ASC, id ASC`).all();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PPIT Doc';
  const ws = wb.addWorksheet('ข้อมูลสัญญา', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
  ws.columns = CONTRACT_COLS.map((c) => ({ header: c.h, key: c.k, width: c.w }));

  for (const c of contracts) {
    const row = {};
    for (const col of CONTRACT_COLS) {
      let v = c[col.k];
      if (col.t === 'num') v = Number(v) > 0 ? Number(v) : '';
      else if (col.t === 'date') v = toThaiDate(v);
      else if (v == null) v = '';
      row[col.k] = v;
    }
    ws.addRow(row);
  }

  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 34;

  const lastRow = contracts.length + 1;
  CONTRACT_COLS.forEach((col, idx) => {
    for (let r = 2; r <= lastRow; r++) {
      const cell = ws.getCell(r, idx + 1);
      if (col.t === 'text' || col.t === 'date' || col.t === 'enum') cell.numFmt = '@';
      if (col.t === 'id') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      if (col.t === 'enum') {
        cell.dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`"${col.values.join(',')}"`]
        };
      }
    }
  });

  const guide = wb.addWorksheet('คำแนะนำ');
  guide.columns = [{ width: 30 }, { width: 90 }];
  [
    ['วิธีใช้', 'แก้ไข/กรอกข้อมูลในชีต "ข้อมูลสัญญา" แล้วอัปโหลดกลับเข้าระบบ (เมนู ทะเบียนสัญญา → นำเข้า/แก้ไขด้วย Excel)'],
    ['การจับคู่แถว', 'ระบบใช้คอลัมน์ ID เป็นหลัก (ห้ามแก้ไข) หากไม่มี ID จะใช้ "สัญญาเลขที่" ที่ตรงกันทุกตัวอักษร'],
    ['ช่องว่าง', 'ช่องที่เว้นว่างจะไม่ถูกเปลี่ยนค่า (ไม่ลบข้อมูลเดิม)'],
    ['รูปแบบวันที่', 'วว/ดด/ปปปป (พ.ศ.) เช่น 31/12/2569 (รองรับทั้ง พ.ศ. และ ค.ศ.)'],
    ['ตัวเลข', 'ใส่เฉพาะตัวเลข เช่น 125000 หรือ 125,000.50'],
    ['สถานะสัญญา', CONTRACT_STATUSES.join(' | ')],
    ['สถานะการรับเงิน', PAYMENT_STATUSES.join(' | ')],
    ['ประเภทหลักประกัน', GUARANTEE_TYPES.join(' | ')],
    ['สถานะหลักประกัน', GUARANTEE_STATUSES.join(' | ')],
    ['หมายเหตุ', 'การนำเข้าใช้สำหรับ "แก้ไข/เติมข้อมูลสัญญาที่มีอยู่" เท่านั้น ไม่สร้างสัญญาใหม่ (ใช้ปุ่ม เพิ่มสัญญาใหม่ หรือ สแกนโฟลเดอร์)']
  ].forEach((r) => guide.addRow(r));
  guide.getColumn(1).font = { bold: true };
  guide.eachRow((row) => (row.alignment = { vertical: 'top', wrapText: true }));

  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function processContractExcel(buffer, dry, user) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('ข้อมูลสัญญา') || wb.worksheets[0];
  if (!ws) throw new Error('ไม่พบชีตข้อมูลในไฟล์');

  const headerMap = {};
  ws.getRow(1).eachCell((cell, colNumber) => {
    headerMap[cellText(cell.value)] = colNumber;
  });
  const idColNumber = Object.keys(headerMap).find((h) => h.startsWith('ID'))
    ? headerMap[Object.keys(headerMap).find((h) => h.startsWith('ID'))]
    : 0;
  const colIdx = {};
  for (const col of CONTRACT_COLS) {
    if (col.t === 'id') colIdx[col.k] = idColNumber;
    else colIdx[col.k] = headerMap[col.h] || 0;
  }
  if (!colIdx.id && !colIdx.contract_no) {
    throw new Error('ไฟล์ไม่ใช่แม่แบบของระบบ (ไม่พบคอลัมน์ ID หรือ สัญญาเลขที่) กรุณาดาวน์โหลดแม่แบบใหม่');
  }

  const result = { dry, total_rows: 0, updated: 0, unchanged: 0, errors: [], samples: [] };
  const plan = [];

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    let anyValue = false;
    row.eachCell(() => (anyValue = true));
    if (!anyValue) continue;
    result.total_rows += 1;

    const rawId = colIdx.id ? row.getCell(colIdx.id).value : null;
    const idNum = parseInt(cellText(rawId), 10);
    let existing = null;
    if (Number.isFinite(idNum)) {
      existing = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(idNum);
      if (!existing) {
        result.errors.push({ row: r, message: `ไม่พบสัญญาที่มี ID ${idNum}` });
        continue;
      }
    } else {
      const no = colIdx.contract_no ? cellText(row.getCell(colIdx.contract_no).value) : '';
      if (!no) {
        result.errors.push({ row: r, message: 'ไม่มีทั้ง ID และสัญญาเลขที่ จึงระบุสัญญาไม่ได้' });
        continue;
      }
      const matches = db.prepare(`SELECT * FROM contracts WHERE contract_no = ?`).all(no);
      if (matches.length === 0) {
        result.errors.push({ row: r, message: `ไม่พบสัญญาเลขที่ "${no}" (การนำเข้าไม่สร้างสัญญาใหม่)` });
        continue;
      }
      if (matches.length > 1) {
        result.errors.push({ row: r, message: `สัญญาเลขที่ "${no}" ซ้ำกัน ${matches.length} ฉบับ กรุณาระบุ ID` });
        continue;
      }
      existing = matches[0];
    }

    const updates = {};
    const labels = [];
    let rowError = '';
    for (const col of CONTRACT_COLS) {
      if (col.t === 'id' || !colIdx[col.k]) continue;
      const raw = row.getCell(colIdx[col.k]).value;
      if (raw == null || cellText(raw) === '') continue;

      let val;
      if (col.t === 'text') {
        val = cellText(raw);
      } else if (col.t === 'num') {
        const n = Number(cellText(raw).replace(/,/g, ''));
        if (!Number.isFinite(n) || n < 0) {
          rowError = `${col.h}: "${cellText(raw)}" ไม่ใช่ตัวเลขที่ถูกต้อง`;
          break;
        }
        val = n;
      } else if (col.t === 'enum') {
        val = cellText(raw);
        if (!col.values.includes(val)) {
          rowError = `${col.h}: "${val}" ไม่อยู่ในรายการที่กำหนด (${col.values.join(' / ')})`;
          break;
        }
      } else if (col.t === 'date') {
        const p = parseDateValue(raw);
        if (p.error) {
          rowError = `${col.h}: ${p.error}`;
          break;
        }
        val = p.value;
      }

      const before = existing[col.k];
      const same = col.t === 'num' ? Number(before || 0) === val : String(before ?? '') === String(val);
      if (!same) {
        updates[col.k] = val;
        labels.push(col.h);
      }
    }

    if (rowError) {
      result.errors.push({ row: r, message: rowError });
      continue;
    }
    if (
      updates.guarantee_type &&
      updates.guarantee_type !== 'ไม่มี' &&
      !updates.guarantee_status &&
      (existing.guarantee_status || 'ไม่มี') === 'ไม่มี'
    ) {
      updates.guarantee_status = 'วางค้ำอยู่';
      labels.push('สถานะหลักประกัน (ตั้งอัตโนมัติ)');
    }

    if (Object.keys(updates).length === 0) {
      result.unchanged += 1;
      continue;
    }
    result.updated += 1;
    if (result.samples.length < 8) {
      result.samples.push({ row: r, contract_no: existing.contract_no, fields: labels });
    }
    plan.push({ id: existing.id, updates });
  }

  if (!dry && plan.length) {
    db.exec('BEGIN');
    try {
      for (const p of plan) {
        const keys = Object.keys(p.updates);
        const sql = `UPDATE contracts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now', 'localtime') WHERE id = ?`;
        db.prepare(sql).run(...keys.map((k) => p.updates[k]), p.id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    logActivity(
      user,
      'IMPORT',
      'contracts',
      null,
      `นำเข้า/แก้ไขสัญญาด้วย Excel: อัปเดต ${result.updated} ฉบับ, ไม่เปลี่ยนแปลง ${result.unchanged}, ผิดพลาด ${result.errors.length}`
    );
  }
  return result;
}

function registerExcelRoutes(app, { adminOnly, formatVerifyCode }) {
  app.get('/api/export/:type', authenticateDownload('export'), requirePermission('can_export'), async (req, res) => {
    try {
      const { type } = req.params;
      const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
      const dateStamp = thaiDateStamp();

      if (type === 'contracts') {
        const data = db.prepare(`SELECT * FROM contracts ORDER BY ${contractRefSortExpr('')} DESC, id DESC`).all();
        const headers = [
          'ลำดับ', 'เลขที่ภายใน', 'สัญญาเลขที่', 'ประเภทสัญญา', 'หน่วยงาน', 'ปีงบประมาณ', 'มูลค่าสัญญา (บาท)',
          'วันที่ทำสัญญา', 'ครบกำหนดส่งมอบ', 'วันที่ส่งมอบจริง', 'วันที่ตรวจรับ', 'วันสิ้นสุดสัญญา',
          'วันสิ้นสุดรับประกัน', 'สถานะสัญญา', 'สถานะการรับเงิน', 'ประเภทหลักประกัน', 'ยอดหลักประกัน (บาท)',
          'เลขที่หลักประกัน / ธนาคาร', 'สถานะหลักประกัน', 'วันที่ได้รับคืนหลักประกัน', 'ผู้รับผิดชอบ (ห้างฯ)',
          'ผู้ประสานงาน (หน่วยงาน)', 'หมายเหตุ', 'ชื่อไฟล์แนบ'
        ];
        const rows = data.map((r, i) => ({
          'ลำดับ': i + 1,
          'เลขที่ภายใน': r.ref_no,
          'สัญญาเลขที่': r.contract_no,
          'ประเภทสัญญา': r.contract_type,
          'หน่วยงาน': r.agency,
          'ปีงบประมาณ': r.budget_year,
          'มูลค่าสัญญา (บาท)': r.contract_value,
          'วันที่ทำสัญญา': toThaiDate(r.sign_date),
          'ครบกำหนดส่งมอบ': toThaiDate(r.delivery_date),
          'วันที่ส่งมอบจริง': toThaiDate(r.actual_delivery_date),
          'วันที่ตรวจรับ': toThaiDate(r.inspection_date),
          'วันสิ้นสุดสัญญา': toThaiDate(r.end_date),
          'วันสิ้นสุดรับประกัน': toThaiDate(r.warranty_end_date),
          'สถานะสัญญา': r.status,
          'สถานะการรับเงิน': r.payment_status || '',
          'ประเภทหลักประกัน': r.guarantee_type || 'ไม่มี',
          'ยอดหลักประกัน (บาท)': r.guarantee_amount || 0,
          'เลขที่หลักประกัน / ธนาคาร': [r.guarantee_book_no ? `เล่มที่ ${r.guarantee_book_no}` : '', r.guarantee_no, r.guarantee_bank].filter(Boolean).join(' / '),
          'สถานะหลักประกัน': r.guarantee_status || 'ไม่มี',
          'วันที่ได้รับคืนหลักประกัน': toThaiDate(r.guarantee_return_date),
          'ผู้รับผิดชอบ (ห้างฯ)': r.responsible_person || '',
          'ผู้ประสานงาน (หน่วยงาน)': [r.contact_name, r.contact_phone].filter(Boolean).join(' '),
          'หมายเหตุ': r.notes,
          'ชื่อไฟล์แนบ': r.file_name
        }));
        return sendTable(res, { filename: `contracts_${dateStamp}`, sheetName: 'ทะเบียนสัญญา', headers, rows, format });
      }

      if (type === 'outgoing') {
        const data = db
          .prepare(
            `SELECT o.*, c.contract_no AS ref_contract_no, ec.full_name AS creator_name, ea.full_name AS approver_name
             FROM outgoing_documents o
             LEFT JOIN contracts c ON o.reference_contract_id = c.id
             LEFT JOIN employees ec ON o.creator_employee_id = ec.id
             LEFT JOIN employees ea ON o.approver_employee_id = ea.id
             ORDER BY o.id DESC`
          )
          .all();
        const headers = [
          'ลำดับ', 'เลขที่เอกสาร', 'วันที่เอกสาร', 'หมวดหนังสือ', 'เรื่อง', 'เรียน / ผู้รับ', 'ผู้จัดทำ', 'ผู้อนุมัติ',
          'สถานะการลงนาม', 'วันที่ลงนาม', 'รหัสตรวจสอบ', 'อ้างอิงสัญญาเลขที่', 'สถานะเอกสาร', 'ยกเลิกเมื่อ',
          'เหตุผลที่ยกเลิก', 'หมายเหตุ', 'ชื่อไฟล์แนบ'
        ];
        const rows = data.map((r, i) => ({
          'ลำดับ': i + 1,
          'เลขที่เอกสาร': r.doc_number,
          'วันที่เอกสาร': toThaiDate(r.doc_date),
          'หมวดหนังสือ': r.category,
          'เรื่อง': r.subject,
          'เรียน / ผู้รับ': r.recipient,
          'ผู้จัดทำ': r.creator_name || r.sender_name || '',
          'ผู้อนุมัติ': r.approver_name || '',
          'สถานะการลงนาม': r.approval_status || '',
          'วันที่ลงนาม': toThaiDateTime(r.approved_at),
          'รหัสตรวจสอบ': formatVerifyCode(r.approval_hash),
          'อ้างอิงสัญญาเลขที่': r.ref_contract_no || '',
          'สถานะเอกสาร': r.status,
          'ยกเลิกเมื่อ': toThaiDateTime(r.voided_at),
          'เหตุผลที่ยกเลิก': r.void_reason || '',
          'หมายเหตุ': r.notes,
          'ชื่อไฟล์แนบ': r.file_name
        }));
        return sendTable(res, { filename: `outgoing_documents_${dateStamp}`, sheetName: 'ทะเบียนเอกสารออก', headers, rows, format });
      }

      res.status(400).json({ error: 'ประเภทรายงานไม่ถูกต้อง' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/admin/export-audit-logs', ...adminOnly, async (req, res) => {
    try {
      const data = db.prepare(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 5000`).all();
      const headers = ['ลำดับ', 'วัน-เวลา', 'ผู้ใช้งาน', 'การกระทำ', 'หมวดข้อมูล', 'รายละเอียด'];
      const rows = data.map((r, i) => ({
        'ลำดับ': i + 1,
        'วัน-เวลา': toThaiDateTime(r.created_at),
        'ผู้ใช้งาน': r.username,
        'การกระทำ': r.action,
        'หมวดข้อมูล': r.entity_type,
        'รายละเอียด': r.detail
      }));
      await sendTable(res, {
        filename: `audit_logs_${thaiDateStamp()}`,
        sheetName: 'AuditLog',
        headers,
        rows,
        format: 'xlsx'
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  const uploadMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

  app.get('/api/contracts/excel-template', authenticate, async (req, res) => {
    try {
      const buf = await buildContractTemplate();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="contracts_template_${thaiDateStamp()}.xlsx"`
      );
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/contracts/import-excel', authenticate, uploadMem.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel (.xlsx)' });
      const dry = String(req.query.dry || '1') !== '0';
      const result = await processContractExcel(req.file.buffer, dry, req.user);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: `อ่านไฟล์ Excel ไม่สำเร็จ: ${err.message}` });
    }
  });
}

module.exports = { registerExcelRoutes };
