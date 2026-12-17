const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { PDFParse } = require('pdf-parse');
const {
  db,
  logActivity,
  withImmediateTx,
  generateNextPartnerCode
} = require('../../../server/db');
const backup = require('../../../server/backup');

const ROOT_DIR = path.resolve(__dirname, '../../..');
const FLOWACCOUNT_UPLOAD_DIR = path.join(ROOT_DIR, 'uploads', 'flowaccount');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }
});

function readZipEntries(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error('ไฟล์ ZIP ไม่ถูกต้อง (ไม่พบ End of Central Directory)');
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const entries = [];
  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries && ptr + 46 <= buf.length; idx++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const flags = buf.readUInt16LE(ptr + 8);
    const method = buf.readUInt16LE(ptr + 10);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);

    const nameBuf = buf.subarray(ptr + 46, ptr + 46 + nameLen);
    const isUtf8 = (flags & 0x0800) !== 0;
    const name = nameBuf.toString(isUtf8 ? 'utf8' : 'latin1');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
    const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compressed = buf.subarray(dataStart, dataStart + compressedSize);

    let data = null;
    if (method === 0) data = compressed;
    else if (method === 8) data = zlib.inflateRawSync(compressed);
    else continue;

    entries.push({ name, data });
  }
  return entries;
}

function parseFlowAccountPdfFilename(entryName, zipFilename = '') {
  const base = path.basename(String(entryName || ''), '.pdf').trim();
  const parts = base.split('_').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let docNumber = '';
  let docIdx = -1;
  for (let i = 0; i < parts.length; i++) {
    if (/^[A-Z]{2,5}\d{4,}$/i.test(parts[i])) {
      docNumber = parts[i].toUpperCase();
      docIdx = i;
      break;
    }
  }
  if (!docNumber) {
    const m = base.match(/([A-Z]{2,5}\d{4,})/i);
    docNumber = m ? m[1].toUpperCase() : base.slice(0, 40);
  }
  const customerName = docIdx >= 0 && parts[docIdx + 1] ? parts[docIdx + 1] : (parts[1] || 'ลูกค้าจาก FlowAccount');
  const subject = docIdx >= 0 && parts.length > docIdx + 2 ? parts.slice(docIdx + 2).join(' ') : '';

  let docType = 'TX';
  const zLow = String(zipFilename || '').toLowerCase();
  if (/^QT/i.test(docNumber) || zLow.includes('quotation')) docType = 'QT';
  else if (/^RE/i.test(docNumber) || /^RC/i.test(docNumber) || zLow.includes('receipt')) docType = 'RC';
  else if (/^BL/i.test(docNumber) || zLow.includes('billing')) docType = 'BL';
  else if (/^CN/i.test(docNumber) || zLow.includes('credit')) docType = 'CN';
  else if (/^DN/i.test(docNumber) || zLow.includes('debit')) docType = 'DN';
  else if (/^DO/i.test(docNumber) || zLow.includes('delivery')) docType = 'DO';
  else if (/^SO/i.test(docNumber)) docType = 'SO';

  return { doc_number: docNumber, doc_type: docType, customer_name: customerName, subject };
}

async function extractFlowAccountPdfFinancials(buffer) {
  let rawText = '';
  let parser = null;
  try {
    parser = new PDFParse({ data: buffer });
    const parsed = await parser.getText();
    rawText = String(parsed?.text || '');
  } catch {
    return { doc_date: '', price_before_vat: 0, vat_amount: 0, grand_total: 0, wht_amount: 0, net_receivable: 0 };
  } finally {
    try {
      await parser?.destroy?.();
    } catch {}
  }

  // Normalize decomposed Thai Sara Am (e.g. คำานวณ -> คำนวณ, จำานวน -> จำนวน, ชำาระ -> ชำระ)
  const text = rawText.replace(/ำา/g, 'ำ').replace(/\u0E4D\u0E32/g, 'ำ');

  let docDate = '';
  const dateMatch = text.match(/วันที่\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dateMatch) {
    let year = Number(dateMatch[3]);
    if (year > 2400) year -= 543;
    docDate = `${year}-${String(dateMatch[2]).padStart(2, '0')}-${String(dateMatch[1]).padStart(2, '0')}`;
  }

  const parseMoney = (regex) => {
    const m = text.match(regex);
    if (!m) return 0;
    const num = Number(String(m[1]).replace(/,/g, ''));
    return Number.isFinite(num) ? round2(num) : 0;
  };

  const priceBeforeVat = parseMoney(/(?:รวมเป็นเงิน|มูลค่าที่คำนวณภาษี|ผลต่าง|มูลค่าที่ถูกต้อง)\s*([0-9,]+\.\d{2})/);
  const vatAmount = parseMoney(/ภาษีมูลค่าเพิ่ม(?:\s*7%)?\s*([0-9,]+\.\d{2})/);
  let grandTotal = parseMoney(/(?:จำนวนเงินรวมทั้งสิ้น|ราคารวมทั้งสิ้น|ยอดรวมทั้งสิ้น|รวมทั้งสิ้น|ยอดชำระ)\s*([0-9,]+\.\d{2})/);
  if (!grandTotal && (priceBeforeVat > 0 || vatAmount > 0)) {
    grandTotal = round2(priceBeforeVat + vatAmount);
  }
  const whtAmount = parseMoney(/หักภาษี\s*ณ\s*ที่จ่าย(?:ทั้งสิ้น)?\s*([0-9,]+\.\d{2})/);
  const netReceivable = round2(Math.max(0, grandTotal - whtAmount));

  return {
    doc_date: docDate,
    price_before_vat: priceBeforeVat || round2(Math.max(0, grandTotal - vatAmount)),
    vat_amount: vatAmount,
    grand_total: grandTotal,
    wht_amount: whtAmount,
    net_receivable: netReceivable
  };
}

const JOURNAL_TYPE_MAP = {
  'รายวันขาย': 'SJ',
  'รายวันซื้อ': 'PJ',
  'รายวันรับ': 'RV',
  'รายวันจ่าย': 'PV',
  'รายวันทั่วไป': 'JV'
};

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function cellText(cell) {
  if (!cell) return '';
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.richText && Array.isArray(v.richText)) {
      return v.richText.map((r) => r.text || '').join('').trim();
    }
    if (v.text !== undefined) return String(v.text).trim();
    if (v.result !== undefined) return String(v.result).trim();
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

function cellNumber(cell) {
  if (!cell) return 0;
  const v = cell.value;
  if (typeof v === 'number' && Number.isFinite(v)) return round2(v);
  if (v && typeof v === 'object' && typeof v.result === 'number') return round2(v.result);
  const raw = cellText(cell).replace(/,/g, '').replace(/\s+/g, '');
  if (!raw || raw === '-') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? round2(parsed) : 0;
}

function parseDateYmd(cell) {
  if (!cell) return '';
  const v = cell.value;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = cellText(cell);
  if (!s) return '';
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year > 2400) year -= 543;
    return `${year}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }
  const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    let year = Number(ymd[1]);
    if (year > 2400) year -= 543;
    return `${year}-${String(ymd[2]).padStart(2, '0')}-${String(ymd[3]).padStart(2, '0')}`;
  }
  return '';
}

function inferCoaMeta(code) {
  const first = String(code || '').trim()[0];
  if (first === '1') return { account_type: 'asset', normal_side: 'debit' };
  if (first === '2') return { account_type: 'liability', normal_side: 'credit' };
  if (first === '3') return { account_type: 'equity', normal_side: 'credit' };
  if (first === '4') return { account_type: 'revenue', normal_side: 'credit' };
  return { account_type: 'expense', normal_side: 'debit' };
}

function parseFlowAccountWorksheet(ws, filename) {
  const row5 = ws.getRow(5);
  const headers = [];
  for (let c = 1; c <= 18; c++) headers.push(cellText(row5.getCell(c)));
  const headerJoined = headers.join('|');

  // 1. Journal Book (รายวันรับ / จ่าย / ขาย / ซื้อ / ทั่วไป)
  if (headerJoined.includes('สมุดรายวัน') && headerJoined.includes('รหัสบัญชี') && headerJoined.includes('เดบิต')) {
    const colIdx = (name) => headers.findIndex((h) => h === name) + 1;
    const cDate = colIdx('วันที่') || 1;
    const cBook = colIdx('สมุดรายวัน') || 2;
    const cDocNo = colIdx('เลขที่เอกสาร') || 3;
    const cLineNo = colIdx('บรรทัด') || 4;
    const cDesc = colIdx('คำอธิบายรายการ') || 5;
    const cCode = colIdx('รหัสบัญชี') || 6;
    const cName = colIdx('ชื่อบัญชี') || 7;
    const cDebit = colIdx('เดบิต') || 8;
    const cCredit = colIdx('เครดิต') || 9;
    const cSubDesc = colIdx('คำอธิบายรายการย่อย') || 10;
    const cStatus = colIdx('สถานะ') || 11;
    const cContact = colIdx('ผู้ติดต่อ') || 12;

    const entryMap = new Map();
    const coaMap = new Map();
    const partnerSet = new Set();

    for (let r = 6; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const entryNo = cellText(row.getCell(cDocNo));
      const accCode = cellText(row.getCell(cCode));
      if (!entryNo || !accCode) continue;

      const entryDate = parseDateYmd(row.getCell(cDate));
      const bookName = cellText(row.getCell(cBook));
      const journalType = JOURNAL_TYPE_MAP[bookName] || 'JV';
      const lineNo = parseInt(cellText(row.getCell(cLineNo)), 10) || 1;
      const desc = cellText(row.getCell(cDesc));
      const accName = cellText(row.getCell(cName)) || accCode;
      const debit = cellNumber(row.getCell(cDebit));
      const credit = cellNumber(row.getCell(cCredit));
      const subDesc = cellText(row.getCell(cSubDesc));
      const statusRaw = cellText(row.getCell(cStatus));
      const contact = cellText(row.getCell(cContact));

      if (!coaMap.has(accCode)) coaMap.set(accCode, accName);
      if (contact) partnerSet.add(contact);

      if (!entryMap.has(entryNo)) {
        entryMap.set(entryNo, {
          entry_no: entryNo,
          entry_date: entryDate || new Date().toISOString().slice(0, 10),
          journal_type: journalType,
          book_name: bookName || ws.name,
          description: desc,
          status: statusRaw === 'ยกเลิก' ? 'void' : 'posted',
          contact_name: contact,
          lines: [],
          total_debit: 0,
          total_credit: 0
        });
      }
      const entry = entryMap.get(entryNo);
      entry.lines.push({
        line_no: lineNo,
        account_code: accCode,
        account_name: accName,
        description: subDesc || desc,
        debit,
        credit,
        contact_name: contact
      });
      entry.total_debit = round2(entry.total_debit + debit);
      entry.total_credit = round2(entry.total_credit + credit);
    }

    const entries = Array.from(entryMap.values()).map((e) => ({
      ...e,
      balanced: Math.abs(e.total_debit - e.total_credit) < 0.01
    }));

    return {
      kind: 'journal',
      filename,
      sheetName: ws.name,
      entries,
      coaMap,
      partners: Array.from(partnerSet).map((name) => ({ name, role: 'both' }))
    };
  }

  // 2. AR Report (รายงานลูกหนี้ตามเอกสาร)
  if (headerJoined.includes('ชื่อลูกค้า/เลขที่เอกสาร') && headerJoined.includes('ยอดค้างรับคงเหลือ')) {
    const docs = [];
    const partnerSet = new Set();
    let currentCustomer = '';
    let currentBranch = 'สำนักงานใหญ่';

    for (let r = 6; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const colA = cellText(row.getCell(1));
      const colB = cellText(row.getCell(2));
      const colCDate = parseDateYmd(row.getCell(3));
      const colF = cellText(row.getCell(6));

      if (colF === 'ยอดรวม' || colB === 'ยอดรวม') continue;
      if (colB && !colCDate) {
        currentCustomer = colB;
        currentBranch = colA || 'สำนักงานใหญ่';
        if (currentCustomer) partnerSet.add(currentCustomer);
        continue;
      }
      if (colB && colCDate && currentCustomer) {
        const dueDate = parseDateYmd(row.getCell(4)) || colCDate;
        const subject = cellText(row.getCell(5)) || `ยอดค้างรับยกมาจาก FlowAccount (${colB})`;
        const grandTotal = cellNumber(row.getCell(8));
        const paidAmount = cellNumber(row.getCell(10));
        const balanceDue = cellNumber(row.getCell(11));
        if (balanceDue <= 0) continue;

        docs.push({
          doc_type: 'IV',
          doc_number: colB,
          doc_date: colCDate,
          due_date: dueDate,
          customer_name: currentCustomer,
          customer_branch: currentBranch || 'สำนักงานใหญ่',
          subject,
          reference_no: cellText(row.getCell(7)),
          grand_total: grandTotal || balanceDue,
          paid_amount: paidAmount,
          balance_due: balanceDue
        });
      }
    }

    return {
      kind: 'ar',
      filename,
      sheetName: ws.name,
      docs,
      coaMap: new Map(),
      partners: Array.from(partnerSet).map((name) => ({ name, role: 'customer' }))
    };
  }

  // 3. AP Report (รายงานเจ้าหนี้ตามเอกสาร)
  if (headerJoined.includes('ชื่อผู้จำหน่าย/เลขที่เอกสาร') && headerJoined.includes('ยอดค้างจ่ายคงเหลือ')) {
    const docs = [];
    const partnerSet = new Set();
    let currentVendor = '';
    let currentBranch = 'สำนักงานใหญ่';

    for (let r = 6; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const colA = cellText(row.getCell(1));
      const colB = cellText(row.getCell(2));
      const colCDate = parseDateYmd(row.getCell(3));
      const colF = cellText(row.getCell(6));

      if (colF === 'ยอดรวม' || colB === 'ยอดรวม') continue;
      if (colB && !colCDate) {
        currentVendor = colB;
        currentBranch = colA || 'สำนักงานใหญ่';
        if (currentVendor) partnerSet.add(currentVendor);
        continue;
      }
      if (colB && colCDate && currentVendor) {
        const dueDate = parseDateYmd(row.getCell(4)) || colCDate;
        const subject = cellText(row.getCell(5)) || `ยอดค้างจ่ายยกมาจาก FlowAccount (${colB})`;
        const refNo = cellText(row.getCell(6));
        const grandTotal = cellNumber(row.getCell(7));
        const balanceDue = cellNumber(row.getCell(8));
        if (balanceDue <= 0) continue;

        docs.push({
          doc_type: 'EXP',
          doc_number: colB,
          doc_date: colCDate,
          due_date: dueDate,
          vendor_name: currentVendor,
          vendor_branch: currentBranch || 'สำนักงานใหญ่',
          subject,
          tax_invoice_no: refNo,
          grand_total: grandTotal || balanceDue,
          balance_due: balanceDue
        });
      }
    }

    return {
      kind: 'ap',
      filename,
      sheetName: ws.name,
      docs,
      coaMap: new Map(),
      partners: Array.from(partnerSet).map((name) => ({ name, role: 'vendor' }))
    };
  }

  return {
    kind: 'unknown',
    filename,
    sheetName: ws.name,
    error: 'ไม่พบหัวคอลัมน์มาตรฐานของ FlowAccount ในแถวที่ 5',
    coaMap: new Map(),
    partners: []
  };
}

async function parseUploadedFiles(files = []) {
  const parsedFiles = [];
  for (const f of files) {
    const originalName = Buffer.from(f.originalname || 'file.xlsx', 'latin1').toString('utf8');
    if (originalName.toLowerCase().endsWith('.zip')) {
      const entries = readZipEntries(f.buffer);
      const pdfs = [];
      const partnerSet = new Set();
      for (const ent of entries) {
        if (!ent.name.toLowerCase().endsWith('.pdf')) continue;
        const meta = parseFlowAccountPdfFilename(ent.name, originalName);
        if (meta.customer_name) partnerSet.add(meta.customer_name);
        pdfs.push({ ...meta, entryName: ent.name, buffer: ent.data });
      }
      parsedFiles.push({
        kind: 'pdf_zip',
        filename: originalName,
        sheetName: `ZIP (${pdfs.length} PDF)`,
        pdfs,
        coaMap: new Map(),
        partners: Array.from(partnerSet).map((name) => ({ name, role: 'customer' }))
      });
      continue;
    }
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(f.buffer);
    const ws = wb.worksheets[0];
    if (!ws) {
      parsedFiles.push({
        kind: 'unknown',
        filename: originalName,
        sheetName: '',
        error: 'ไม่พบแผ่นงาน (Worksheet) ในไฟล์ Excel',
        coaMap: new Map(),
        partners: []
      });
      continue;
    }
    parsedFiles.push(parseFlowAccountWorksheet(ws, originalName));
  }
  return parsedFiles;
}

function analyzeParsedData(parsedFiles) {
  const existingEntries = new Set(db.prepare(`SELECT entry_no FROM journal_entries`).all().map((r) => r.entry_no));
  const existingSaleDocs = new Set(db.prepare(`SELECT doc_number FROM sale_documents`).all().map((r) => r.doc_number));
  const existingPurchaseDocs = new Set(db.prepare(`SELECT doc_number FROM purchase_documents`).all().map((r) => r.doc_number));
  const existingCoa = new Set(db.prepare(`SELECT code FROM chart_of_accounts`).all().map((r) => r.code));
  const existingPartners = new Map(
    db.prepare(`SELECT id, name FROM sale_partners`).all().map((r) => [String(r.name || '').trim().toLowerCase(), r.id])
  );

  const newCoaMap = new Map();
  const newPartnerMap = new Map();

  let journalEntries = 0;
  let journalLines = 0;
  let journalDuplicates = 0;
  let unbalancedEntries = 0;
  let totalDebit = 0;
  let totalCredit = 0;

  let arDocs = 0;
  let arDuplicates = 0;
  let arTotalBalance = 0;

  let apDocs = 0;
  let apDuplicates = 0;
  let apTotalBalance = 0;

  let pdfTotal = 0;
  let pdfMatchedExisting = 0;
  let pdfNewArchive = 0;

  const fileReports = [];

  for (const pf of parsedFiles) {
    for (const [code, name] of pf.coaMap || []) {
      if (!existingCoa.has(code) && !newCoaMap.has(code)) {
        newCoaMap.set(code, name);
      }
    }
    for (const p of pf.partners || []) {
      const key = String(p.name || '').trim().toLowerCase();
      if (key && !existingPartners.has(key) && !newPartnerMap.has(key)) {
        newPartnerMap.set(key, { name: p.name.trim(), role: p.role || 'both' });
      }
    }

    if (pf.kind === 'journal') {
      let fNew = 0;
      let fDup = 0;
      for (const e of pf.entries) {
        if (existingEntries.has(e.entry_no)) {
          journalDuplicates++;
          fDup++;
          continue;
        }
        journalEntries++;
        fNew++;
        journalLines += e.lines.length;
        if (!e.balanced) unbalancedEntries++;
        totalDebit = round2(totalDebit + e.total_debit);
        totalCredit = round2(totalCredit + e.total_credit);
      }
      fileReports.push({
        filename: pf.filename,
        sheetName: pf.sheetName,
        kind: pf.kind,
        newCount: fNew,
        duplicateCount: fDup,
        totalRows: pf.entries.length
      });
    } else if (pf.kind === 'ar') {
      let fNew = 0;
      let fDup = 0;
      for (const d of pf.docs) {
        if (existingSaleDocs.has(d.doc_number)) {
          arDuplicates++;
          fDup++;
          continue;
        }
        arDocs++;
        fNew++;
        arTotalBalance = round2(arTotalBalance + d.balance_due);
      }
      fileReports.push({
        filename: pf.filename,
        sheetName: pf.sheetName,
        kind: pf.kind,
        newCount: fNew,
        duplicateCount: fDup,
        totalRows: pf.docs.length
      });
    } else if (pf.kind === 'ap') {
      let fNew = 0;
      let fDup = 0;
      for (const d of pf.docs) {
        if (existingPurchaseDocs.has(d.doc_number)) {
          apDuplicates++;
          fDup++;
          continue;
        }
        apDocs++;
        fNew++;
        apTotalBalance = round2(apTotalBalance + d.balance_due);
      }
      fileReports.push({
        filename: pf.filename,
        sheetName: pf.sheetName,
        kind: pf.kind,
        newCount: fNew,
        duplicateCount: fDup,
        totalRows: pf.docs.length
      });
    } else if (pf.kind === 'pdf_zip') {
      let fMatched = 0;
      let fNew = 0;
      for (const pdf of pf.pdfs) {
        pdfTotal++;
        if (existingSaleDocs.has(pdf.doc_number)) {
          pdfMatchedExisting++;
          fMatched++;
        } else {
          pdfNewArchive++;
          fNew++;
        }
      }
      fileReports.push({
        filename: pf.filename,
        sheetName: pf.sheetName,
        kind: pf.kind,
        newCount: fNew,
        duplicateCount: fMatched,
        totalRows: pf.pdfs.length
      });
    } else {
      fileReports.push({
        filename: pf.filename,
        sheetName: pf.sheetName,
        kind: 'unknown',
        error: pf.error || 'ไม่รองรับรูปแบบไฟล์นี้'
      });
    }
  }

  return {
    fileReports,
    newCoaCodes: Array.from(newCoaMap.entries()).map(([code, name]) => ({ code, name })),
    newPartners: Array.from(newPartnerMap.values()),
    summary: {
      journal_entries: journalEntries,
      journal_lines: journalLines,
      journal_duplicates: journalDuplicates,
      unbalanced_entries: unbalancedEntries,
      total_debit: totalDebit,
      total_credit: totalCredit,
      ar_docs: arDocs,
      ar_duplicates: arDuplicates,
      ar_total_balance: arTotalBalance,
      ap_docs: apDocs,
      ap_duplicates: apDuplicates,
      ap_total_balance: apTotalBalance,
      pdf_total: pdfTotal,
      pdf_matched_existing: pdfMatchedExisting,
      pdf_new_archive: pdfNewArchive,
      new_coa_count: newCoaMap.size,
      new_partners_count: newPartnerMap.size
    }
  };
}

function registerFlowAccountImportRoutes(app, { adminOnly }) {
  app.post('/api/sale/flowaccount/preview', ...adminOnly, upload.array('files', 20), async (req, res) => {
    try {
      const files = Array.isArray(req.files) ? req.files : [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel ที่ส่งออกจาก FlowAccount อย่างน้อย 1 ไฟล์' });
      }
      const parsedFiles = await parseUploadedFiles(files);
      const analysis = analyzeParsedData(parsedFiles);
      res.json({
        ok: true,
        files: analysis.fileReports,
        summary: analysis.summary,
        new_coa_codes: analysis.newCoaCodes.slice(0, 50),
        new_partners: analysis.newPartners.slice(0, 50)
      });
    } catch (err) {
      res.status(400).json({ error: `อ่านไฟล์ไม่สำเร็จ: ${err.message}` });
    }
  });

  app.post('/api/sale/flowaccount/import', ...adminOnly, upload.array('files', 20), async (req, res) => {
    try {
      const files = Array.isArray(req.files) ? req.files : [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel อย่างน้อย 1 ไฟล์ก่อนนำเข้า' });
      }
      const parsedFiles = await parseUploadedFiles(files);
      const analysis = analyzeParsedData(parsedFiles);

      // Extract real dates & totals from PDFs before DB transaction
      for (const pf of parsedFiles) {
        if (pf.kind !== 'pdf_zip') continue;
        for (const pdf of pf.pdfs) {
          pdf.financials = await extractFlowAccountPdfFinancials(pdf.buffer);
        }
      }

      // Always create a safety backup before bulk migration
      const safety = await backup.createBackup('pre-import', req.user);

      const imported = {
        coa_created: 0,
        partners_created: 0,
        journal_entries: 0,
        journal_lines: 0,
        ar_docs: 0,
        ap_docs: 0,
        pdf_attached: 0,
        pdf_archived: 0
      };
      const skipped = {
        journal_duplicates: 0,
        ar_duplicates: 0,
        ap_duplicates: 0
      };

      withImmediateTx(() => {
        // 1. Auto-create missing COA codes
        const insertCoa = db.prepare(
          `INSERT OR IGNORE INTO chart_of_accounts (code, name, account_type, normal_side, is_active, notes)
           VALUES (?, ?, ?, ?, 1, 'นำเข้าอัตโนมัติจาก FlowAccount')`
        );
        for (const item of analysis.newCoaCodes) {
          const meta = inferCoaMeta(item.code);
          const info = insertCoa.run(item.code, item.name, meta.account_type, meta.normal_side);
          if (info.changes > 0) imported.coa_created++;
        }

        // 2. Auto-create missing sale_partners in ppit-sale.db and build lookup map
        const partnerIdByName = new Map(
          db.prepare(`SELECT id, name FROM sale_partners`).all().map((r) => [String(r.name || '').trim().toLowerCase(), r.id])
        );
        const insertPartner = db.prepare(
          `INSERT INTO sale_partners (partner_code, sector, partner_role, name, branch_code, created_by)
           VALUES (?, 'private', ?, ?, 'สำนักงานใหญ่', ?)`
        );
        const existingCodes = new Set(
          db.prepare(`SELECT partner_code FROM sale_partners WHERE partner_code LIKE 'PRV-%'`).all().map((r) => r.partner_code)
        );
        let maxPrv = 0;
        for (const c of existingCodes) {
          const m = String(c || '').match(/^PRV-(\d+)$/);
          if (m) maxPrv = Math.max(maxPrv, parseInt(m[1], 10));
        }
        for (const p of analysis.newPartners) {
          const key = p.name.trim().toLowerCase();
          if (partnerIdByName.has(key)) continue;
          maxPrv += 1;
          const pCode = `PRV-${String(maxPrv).padStart(4, '0')}`;
          const info = insertPartner.run(pCode, p.role || 'both', p.name.trim(), req.user?.id || null);
          partnerIdByName.set(key, info.lastInsertRowid);
          imported.partners_created++;
        }

        // 3. Import Journal Entries + Lines
        const checkEntry = db.prepare(`SELECT id FROM journal_entries WHERE entry_no = ?`);
        const insertEntry = db.prepare(
          `INSERT INTO journal_entries (entry_no, entry_date, journal_type, description, source_type, status, total_debit, total_credit, created_by)
           VALUES (?, ?, ?, ?, 'flowaccount_import', ?, ?, ?, ?)`
        );
        const insertLine = db.prepare(
          `INSERT INTO journal_lines (entry_id, line_no, account_code, description, debit, credit, partner_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );

        for (const pf of parsedFiles) {
          if (pf.kind !== 'journal') continue;
          for (const e of pf.entries) {
            if (checkEntry.get(e.entry_no)) {
              skipped.journal_duplicates++;
              continue;
            }
            const resEntry = insertEntry.run(
              e.entry_no,
              e.entry_date,
              e.journal_type,
              e.description || '',
              e.status,
              e.total_debit,
              e.total_credit,
              req.user?.id || null
            );
            const entryId = resEntry.lastInsertRowid;
            imported.journal_entries++;
            for (const ln of e.lines) {
              insertLine.run(entryId, ln.line_no, ln.account_code, ln.description || '', ln.debit, ln.credit, null);
              imported.journal_lines++;
            }
          }
        }

        // 4. Import Open AR Invoices (no duplicate GL)
        const checkSaleDoc = db.prepare(`SELECT id FROM sale_documents WHERE doc_number = ?`);
        const insertSaleDoc = db.prepare(
          `INSERT INTO sale_documents (
             doc_type, doc_number, doc_date, due_date, status, sale_partner_id,
             customer_name, customer_branch, reference_no, subject,
             vat_mode, vat_rate, subtotal, price_before_vat, vat_amount,
             grand_total, net_receivable, paid_amount, balance_due, notes, created_by
           ) VALUES ('IV', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', 0, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
        );
        const insertSaleItem = db.prepare(
          `INSERT INTO sale_document_items (doc_id, line_no, item_name, qty, unit, unit_price, line_total)
           VALUES (?, 1, ?, 1, 'รายการ', ?, ?)`
        );

        for (const pf of parsedFiles) {
          if (pf.kind !== 'ar') continue;
          for (const d of pf.docs) {
            if (checkSaleDoc.get(d.doc_number)) {
              skipped.ar_duplicates++;
              continue;
            }
            const pKey = d.customer_name.trim().toLowerCase();
            const partnerId = partnerIdByName.get(pKey) || null;
            const status = d.paid_amount > 0 ? 'รับชำระบางส่วน' : 'ออกเอกสารแล้ว';
            const resDoc = insertSaleDoc.run(
              d.doc_number,
              d.doc_date,
              d.due_date,
              status,
              partnerId,
              d.customer_name,
              d.customer_branch || 'สำนักงานใหญ่',
              d.reference_no || '',
              d.subject || '',
              d.grand_total,
              d.grand_total,
              d.grand_total,
              d.grand_total,
              d.paid_amount,
              d.balance_due,
              'นำเข้ายอดค้างรับจาก FlowAccount (ไม่ลง GL ซ้ำ)',
              req.user?.id || null
            );
            insertSaleItem.run(resDoc.lastInsertRowid, d.subject || `ยอดค้างรับยกมา ${d.doc_number}`, d.grand_total, d.grand_total);
            imported.ar_docs++;
          }
        }

        // 5. Import Open AP Bills (no duplicate GL)
        const checkPurchaseDoc = db.prepare(`SELECT id FROM purchase_documents WHERE doc_number = ?`);
        const insertPurchaseDoc = db.prepare(
          `INSERT INTO purchase_documents (
             doc_type, doc_number, doc_date, due_date, tax_invoice_no, status, sale_partner_id,
             vendor_name, vendor_branch, subject, vat_mode, vat_rate,
             subtotal, price_before_vat, vat_amount, grand_total, net_payable,
             paid_amount, balance_due, notes, created_by
           ) VALUES ('EXP', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', 0, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
        );

        for (const pf of parsedFiles) {
          if (pf.kind !== 'ap') continue;
          for (const d of pf.docs) {
            if (checkPurchaseDoc.get(d.doc_number)) {
              skipped.ap_duplicates++;
              continue;
            }
            const pKey = d.vendor_name.trim().toLowerCase();
            const partnerId = partnerIdByName.get(pKey) || null;
            const paidAmount = Math.max(0, round2(d.grand_total - d.balance_due));
            const status = paidAmount > 0 ? 'ชำระบางส่วน' : 'ตั้งหนี้แล้ว';
            insertPurchaseDoc.run(
              d.doc_number,
              d.doc_date,
              d.due_date,
              d.tax_invoice_no || '',
              status,
              partnerId,
              d.vendor_name,
              d.vendor_branch || 'สำนักงานใหญ่',
              d.subject || '',
              d.grand_total,
              d.grand_total,
              d.grand_total,
              d.grand_total,
              paidAmount,
              d.balance_due,
              'นำเข้ายอดค้างจ่ายจาก FlowAccount (ไม่ลง GL ซ้ำ)',
              req.user?.id || null
            );
            imported.ap_docs++;
          }
        }

        // 6. Import PDF Archives from ZIP (attach to existing sale_documents or create historical record)
        const hasPdfZip = parsedFiles.some((pf) => pf.kind === 'pdf_zip' && pf.pdfs.length > 0);
        if (hasPdfZip && !fs.existsSync(FLOWACCOUNT_UPLOAD_DIR)) {
          fs.mkdirSync(FLOWACCOUNT_UPLOAD_DIR, { recursive: true });
        }
        const checkSaleDocFull = db.prepare(`SELECT id, status, grand_total FROM sale_documents WHERE doc_number = ?`);
        const updateArchivePdf = db.prepare(`UPDATE sale_documents SET archive_pdf_path = ? WHERE id = ?`);
        const updateArchivePdfWithFinancials = db.prepare(
          `UPDATE sale_documents
           SET archive_pdf_path = ?,
               doc_date = CASE WHEN ? <> '' THEN ? ELSE doc_date END,
               vat_mode = ?,
               vat_rate = ?,
               subtotal = ?,
               price_before_vat = ?,
               vat_amount = ?,
               grand_total = ?,
               wht_amount = ?,
               net_receivable = ?,
               paid_amount = ?
           WHERE id = ?`
        );
        const insertArchiveDoc = db.prepare(
          `INSERT INTO sale_documents (
             doc_type, doc_number, doc_date, status, partner_id,
             customer_name, subject, vat_mode, vat_rate,
             subtotal, price_before_vat, vat_amount, grand_total, wht_amount,
             net_receivable, paid_amount, balance_due,
             archive_pdf_path, notes, created_by
           ) VALUES (?, ?, ?, 'ประวัติจาก FlowAccount', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
        );
        const todayYmd = new Date().toISOString().slice(0, 10);

        for (const pf of parsedFiles) {
          if (pf.kind !== 'pdf_zip') continue;
          for (const pdf of pf.pdfs) {
            const safeDoc = pdf.doc_number.replace(/[^A-Za-z0-9_-]/g, '_');
            const outName = `${safeDoc}_${Date.now()}_${Math.round(Math.random() * 1e4)}.pdf`;
            fs.writeFileSync(path.join(FLOWACCOUNT_UPLOAD_DIR, outName), pdf.buffer);
            const relPath = `uploads/flowaccount/${outName}`;

            const fin = pdf.financials || { doc_date: '', price_before_vat: 0, vat_amount: 0, grand_total: 0, wht_amount: 0, net_receivable: 0 };
            const vatMode = fin.vat_amount > 0 ? 'exclusive' : 'none';
            const vatRate = fin.vat_amount > 0 ? 7 : 0;
            const docDate = fin.doc_date || todayYmd;

            const existing = checkSaleDocFull.get(pdf.doc_number);
            if (existing) {
              if ((existing.status === 'ประวัติจาก FlowAccount' || Number(existing.grand_total) === 0) && fin.grand_total > 0) {
                updateArchivePdfWithFinancials.run(
                  relPath,
                  fin.doc_date || '',
                  docDate,
                  vatMode,
                  vatRate,
                  fin.price_before_vat,
                  fin.price_before_vat,
                  fin.vat_amount,
                  fin.grand_total,
                  fin.wht_amount,
                  fin.net_receivable,
                  fin.net_receivable,
                  existing.id
                );
              } else {
                updateArchivePdf.run(relPath, existing.id);
              }
              imported.pdf_attached++;
            } else {
              const pKey = pdf.customer_name.trim().toLowerCase();
              const partnerId = partnerIdByName.get(pKey) || null;
              const resArchive = insertArchiveDoc.run(
                pdf.doc_type,
                pdf.doc_number,
                docDate,
                partnerId,
                pdf.customer_name,
                pdf.subject || '',
                vatMode,
                vatRate,
                fin.price_before_vat,
                fin.price_before_vat,
                fin.vat_amount,
                fin.grand_total,
                fin.wht_amount,
                fin.net_receivable,
                fin.net_receivable,
                relPath,
                'นำเข้าไฟล์ PDF ต้นฉบับจาก FlowAccount (ไม่ลง GL ซ้ำ)',
                req.user?.id || null
              );
              insertSaleItem.run(
                resArchive.lastInsertRowid,
                pdf.subject || `เอกสารจาก FlowAccount ${pdf.doc_number}`,
                fin.price_before_vat || fin.grand_total,
                fin.price_before_vat || fin.grand_total
              );
              imported.pdf_archived++;
            }
          }
        }
      });

      logActivity(
        req.user,
        'IMPORT',
        'flowaccount',
        null,
        `นำเข้า FlowAccount: GL ${imported.journal_entries} ใบ, AR ${imported.ar_docs} ใบ, AP ${imported.ap_docs} ใบ`,
        req
      );

      res.json({
        ok: true,
        safety_backup: safety?.filename || null,
        imported,
        skipped
      });
    } catch (err) {
      res.status(400).json({ error: `นำเข้าข้อมูลไม่สำเร็จ: ${err.message}` });
    }
  });
}

module.exports = { registerFlowAccountImportRoutes };
