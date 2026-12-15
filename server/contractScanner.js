const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PDFParse } = require('pdf-parse');
const { PDFDocument } = require('pdf-lib');
const { createWorker } = require('tesseract.js');
const { db, logActivity } = require('./db');

const ROOT_DIR = path.join(__dirname, '..');
const TESS_CACHE_DIR = path.join(ROOT_DIR, 'data', 'tessdata');
const UPLOADS_CONTRACTS_DIR = path.join(ROOT_DIR, 'uploads', 'contracts');

if (!fs.existsSync(TESS_CACHE_DIR)) fs.mkdirSync(TESS_CACHE_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_CONTRACTS_DIR)) fs.mkdirSync(UPLOADS_CONTRACTS_DIR, { recursive: true });

const SECTION_DOC_TYPES = [
  'แจ้งมาลงนามในสัญญาซื้อขายคอมพิวเตอร์',
  'สัญญา',
  'ใบเสร็จรับเงินค้ำประกัน',
  'หนังสือค้ำประกัน LG',
  'เอกสารแนบท้ายสัญญา',
  'สเปค',
  'แคตตาล็อค'
];

const THAI_MONTHS = {
  'มกราคม': '01', 'ม.ค.': '01', 'มค': '01',
  'กุมภาพันธ์': '02', 'ก.พ.': '02', 'กพ': '02',
  'มีนาคม': '03', 'มี.ค.': '03', 'มีค': '03',
  'เมษายน': '04', 'เม.ย.': '04', 'เมย': '04',
  'พฤษภาคม': '05', 'พ.ค.': '05', 'พค': '05',
  'มิถุนายน': '06', 'มิ.ย.': '06', 'มิย': '06',
  'กรกฎาคม': '07', 'ก.ค.': '07', 'กค': '07',
  'สิงหาคม': '08', 'ส.ค.': '08', 'สค': '08',
  'กันยายน': '09', 'ก.ย.': '09', 'กย': '09',
  'ตุลาคม': '10', 'ต.ค.': '10', 'ตค': '10',
  'พฤศจิกายน': '11', 'พ.ย.': '11', 'พย': '11',
  'ธันวาคม': '12', 'ธ.ค.': '12', 'ธค': '12'
};

function computeSha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function normalizeThaiDigits(str) {
  const map = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };
  return String(str || '').replace(/[๐-๙]/g, (d) => map[d] || d);
}

function parseThaiDateToIso(dayStr, monthStr, yearStr) {
  const d = String(parseInt(normalizeThaiDigits(dayStr), 10) || 0).padStart(2, '0');
  const mClean = String(monthStr || '').trim().replace(/\s+/g, '');
  const m = THAI_MONTHS[mClean];
  let y = parseInt(normalizeThaiDigits(yearStr), 10);
  if (!d || d === '00' || !m || !y) return '';
  if (y > 2400) y -= 543;
  if (y < 2000 || y > 2100) return '';
  return `${y}-${m}-${d}`;
}

/**
 * Classify a single OCR-extracted page text into one of the 6 contract document categories.
 */
function classifyPageText(rawText) {
  const text = normalizeThaiDigits(rawText).toLowerCase();
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length < 15) return null;

  const rules = [
    {
      doc_type: 'แจ้งมาลงนามในสัญญาซื้อขายคอมพิวเตอร์',
      patterns: [
        [/มาลงนามในสัญญา/, 8],
        [/ขอเชิญ.*ลงนาม/, 7],
        [/แจ้ง.*ลงนามในสัญญา/, 7],
        [/โปรด.*ลงนามในสัญญา/, 7],
        [/นัด.*ลงนาม/, 5],
        [/ขอให้.*ไปทำสัญญา/, 6]
      ]
    },
    {
      doc_type: 'หนังสือค้ำประกัน LG',
      patterns: [
        [/หนังสือค้ำประกัน/, 7],
        [/letter\s*of\s*guarantee/i, 7],
        [/bank\s*guarantee/i, 6],
        [/ผู้ค้ำประกัน/, 4],
        [/ค้ำประกันเป็นจำนวนเงิน/, 5],
        [/ธนาคาร.*ค้ำประกัน/, 4]
      ]
    },
    {
      doc_type: 'ใบเสร็จรับเงินค้ำประกัน',
      patterns: [
        [/ใบเสร็จรับเงิน/, 7],
        [/รับเงินจาก/, 4],
        [/เงินประกันสัญญา/, 5],
        [/ค่าหลักประกัน/, 5],
        [/กรมบัญชีกลาง/, 3]
      ]
    },
    {
      doc_type: 'สัญญา',
      patterns: [
        [/สัญญาซื้อขาย/, 7],
        [/สัญญาเช่า/, 7],
        [/สัญญาจ้าง/, 7],
        [/ทำขึ้น\s*ณ/, 5],
        [/ข้อ\s*\d+\s*[.\s]/, 5],
        [/ผู้ซื้อ.*ผู้ขาย|ผู้ว่าจ้าง.*ผู้รับจ้าง/, 5],
        [/คู่สัญญา/, 4],
        [/ลงชื่อ.*ผู้ซื้อ|ลงชื่อ.*ผู้ขาย/, 4]
      ]
    },
    {
      doc_type: 'เอกสารแนบท้ายสัญญา',
      patterns: [
        [/^.{0,220}เอกสารแนบท้าย/, 7],
        [/^.{0,220}ผนวก\s*[ก-ฮ0-9]/, 6],
        [/บัญชีรายละเอียดแนบท้าย/, 5],
        [/ใบเสนอราคา/, 5],
        [/ตารางแสดงวงเงิน/, 5]
      ]
    },
    {
      doc_type: 'สเปค',
      patterns: [
        [/คุณลักษณะเฉพาะ/, 6],
        [/รายละเอียดคุณลักษณะ/, 6],
        [/ขอบเขตของงาน|ขอบเขตงาน/, 5],
        [/\btor\b/i, 4],
        [/ข้อกำหนดทางเทคนิค/, 5],
        [/คุณสมบัติเฉพาะ/, 4]
      ]
    },
    {
      doc_type: 'แคตตาล็อค',
      patterns: [
        [/catalog|brochure|datasheet/i, 5],
        [/แคตตาล็อก|แคตตาล็อค/, 6],
        [/specifications|features/i, 3],
        [/\bmodel\b.*\bcpu\b|\bram\b|\bssd\b/i, 3]
      ]
    }
  ];

  let best = null;
  for (const rule of rules) {
    let score = 0;
    for (const [re, weight] of rule.patterns) {
      if (re.test(compact)) score += weight;
    }
    if (score >= 4 && (!best || score > best.score)) {
      best = { doc_type: rule.doc_type, score };
    }
  }

  if (!best) return null;
  return {
    doc_type: best.doc_type,
    confidence: Math.min(99, best.score * 12),
    snippet: compact.slice(0, 120)
  };
}

/**
 * Extract numeric contract/guarantee fields & Thai dates from combined OCR text.
 */
function extractThaiMetadataFromText(fullText) {
  const text = normalizeThaiDigits(fullText);
  const out = {
    contract_value: 0,
    sign_date: '',
    delivery_date: '',
    guarantee_type: '',
    guarantee_amount: 0,
    guarantee_book_no: '',
    guarantee_no: '',
    guarantee_bank: ''
  };

  // Contract value
  const valMatch =
    text.match(/รวมเป็นเงิน(?:ทั้งสิ้น)?\s*([\d,]+(?:\.\d{2})?)\s*บาท/) ||
    text.match(/เป็นจำนวนเงิน(?:ทั้งสิ้น)?\s*([\d,]+(?:\.\d{2})?)\s*บาท/) ||
    text.match(/มูลค่าสัญญา\s*([\d,]+(?:\.\d{2})?)\s*บาท/);
  if (valMatch) {
    const num = parseFloat(valMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0) out.contract_value = num;
  }

  // Sign date
  const signMatch =
    text.match(/ทำขึ้นเมื่อวันที่\s*(\d{1,2})\s*(?:เดือน\s*)?([ก-ฮ.]+)\s*(?:พ\.ศ\.\s*)?(\d{4})/) ||
    text.match(/ลงวันที่\s*(\d{1,2})\s*([ก-ฮ.]+)\s*(?:พ\.ศ\.\s*)?(\d{4})/);
  if (signMatch) {
    out.sign_date = parseThaiDateToIso(signMatch[1], signMatch[2], signMatch[3]);
  }

  // Delivery date
  const delivMatch = text.match(/(?:ส่งมอบ|แล้วเสร็จ)ภายในวันที่\s*(\d{1,2})\s*([ก-ฮ.]+)\s*(?:พ\.ศ\.\s*)?(\d{4})/);
  if (delivMatch) {
    out.delivery_date = parseThaiDateToIso(delivMatch[1], delivMatch[2], delivMatch[3]);
  }

  // Guarantee
  if (/หนังสือค้ำประกัน|letter\s*of\s*guarantee/i.test(text)) {
    out.guarantee_type = 'หนังสือค้ำประกัน (LG)';
  } else if (/ใบเสร็จรับเงิน/.test(text) && /ค้ำประกัน/.test(text)) {
    out.guarantee_type = 'เงินสด';
  }

  const gAmtMatch =
    text.match(/ค้ำประกัน(?:เป็นจำนวนเงิน|สัญญา)?[^0-9]{0,35}([\d,]+(?:\.\d{2})?)\s*บาท/) ||
    text.match(/หลักประกันสัญญา[^0-9]{0,35}([\d,]+(?:\.\d{2})?)\s*บาท/);
  if (gAmtMatch) {
    const num = parseFloat(gAmtMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0) out.guarantee_amount = num;
  }

  const gBookMatch = text.match(/เล่มที่\s*([A-Za-z0-9\-./]+)/);
  if (gBookMatch) out.guarantee_book_no = gBookMatch[1].trim();

  const gNoMatch = text.match(/หนังสือค้ำประกัน(?:เลขที่|ที่)\s*([A-Za-z0-9\-./]+)/);
  if (gNoMatch) out.guarantee_no = gNoMatch[1].trim();

  const gBankMatch = text.match(/ธนาคาร\s*(กสิกรไทย|กรุงไทย|ไทยพาณิชย์|กรุงเทพ|กรุงศรีอยุธยา|กรุงศรี|ทหารไทยธนชาต|ทีทีบี|ออมสิน|อาคารสงเคราะห์|ยูโอบี|ซีไอเอ็มบี|เกียรตินาคิน|ทิสโก้)/);
  if (gBankMatch) out.guarantee_bank = `ธนาคาร${gBankMatch[1].trim()}`;

  return out;
}

/**
 * Get page count of a PDF file quickly without OCR.
 */
async function getPdfPageCount(fullPath) {
  const buf = fs.readFileSync(fullPath);
  const parser = new PDFParse({ data: buf });
  try {
    const info = await parser.getInfo();
    return info?.total || 0;
  } finally {
    await parser.destroy();
  }
}

/**
 * Run Thai+English OCR on a single contract PDF to classify pages into the 6 sections
 * and extract initial contract/guarantee metadata.
 */
async function scanContractOcr(contractId, options = {}) {
  const contract = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(contractId);
  if (!contract) throw new Error('ไม่พบข้อมูลสัญญา');
  if (!contract.file_path) throw new Error('สัญญานี้ยังไม่มีไฟล์ PDF แนบ');

  const fullPath = path.resolve(ROOT_DIR, contract.file_path);
  if (!fs.existsSync(fullPath)) throw new Error('ไม่พบไฟล์ PDF ในระบบ');

  const maxPages = Number(options.maxPages) || 0;
  const buf = fs.readFileSync(fullPath);
  const parser = new PDFParse({ data: buf });
  const info = await parser.getInfo();
  const totalPages = info?.total || 0;
  const pagesToScan = maxPages > 0 ? Math.min(totalPages, maxPages) : totalPages;

  const worker = options.worker || (await createWorker(['tha', 'eng'], 1, {
    cachePath: TESS_CACHE_DIR,
    logger: () => {}
  }));
  const ownWorker = !options.worker;

  const pageResults = [];
  let combinedText = '';

  try {
    for (let p = 1; p <= pagesToScan; p++) {
      const shot = await parser.getScreenshot({ partial: [p], scale: 1.2 });
      const pngBuf = shot?.pages?.[0]?.data;
      if (!pngBuf) continue;

      const ocrRes = await worker.recognize(pngBuf);
      const pageText = ocrRes?.data?.text || '';
      combinedText += `\n--- PAGE ${p} ---\n${pageText}`;
      const cls = classifyPageText(pageText);
      pageResults.push({
        page: p,
        doc_type: cls?.doc_type || null,
        confidence: cls?.confidence || 0,
        snippet: cls?.snippet || ''
      });
    }
  } finally {
    await parser.destroy();
    if (ownWorker) {
      await worker.terminate();
    }
  }

  // Group consecutive pages into sections
  const sections = [];
  let active = null;
  for (const pr of pageResults) {
    const type = pr.doc_type || (active ? active.doc_type : 'สัญญา');
    if (active && active.doc_type === type) {
      active.end_page = pr.page;
      if (pr.confidence > active.confidence) {
        active.confidence = pr.confidence;
        if (pr.snippet) active.snippet = pr.snippet;
      }
    } else {
      if (active) sections.push(active);
      active = {
        doc_type: type,
        start_page: pr.page,
        end_page: pr.page,
        confidence: pr.confidence || 50,
        snippet: pr.snippet || ''
      };
    }
  }
  if (active) sections.push(active);

  const extracted = extractThaiMetadataFromText(combinedText);
  const nextVal = Number(contract.contract_value) > 0 ? contract.contract_value : extracted.contract_value;
  const nextSign = contract.sign_date || extracted.sign_date;
  const nextDeliv = contract.delivery_date || extracted.delivery_date;
  const nextGuarType =
    contract.guarantee_type && contract.guarantee_type !== 'ไม่มี'
      ? contract.guarantee_type
      : (extracted.guarantee_type || 'ไม่มี');
  const nextGuarAmt = Number(contract.guarantee_amount) > 0 ? contract.guarantee_amount : extracted.guarantee_amount;
  const nextGuarBookNo = contract.guarantee_book_no || extracted.guarantee_book_no;
  const nextGuarNo = contract.guarantee_no || extracted.guarantee_no;
  const nextGuarBank = contract.guarantee_bank || extracted.guarantee_bank;
  const nextGuarStatus =
    nextGuarType !== 'ไม่มี' && (!contract.guarantee_status || contract.guarantee_status === 'ไม่มี')
      ? 'วางค้ำอยู่'
      : contract.guarantee_status;

  const hash = contract.file_hash || computeSha256(fullPath);

  db.prepare(
    `UPDATE contracts
     SET file_hash = ?, page_count = ?, doc_sections_json = ?, ocr_status = 'scanned',
         contract_value = ?, sign_date = ?, delivery_date = ?,
         guarantee_type = ?, guarantee_amount = ?, guarantee_book_no = ?, guarantee_no = ?, guarantee_bank = ?,
         guarantee_status = ?, needs_review = 1, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    hash,
    totalPages,
    JSON.stringify(sections),
    nextVal,
    nextSign,
    nextDeliv,
    nextGuarType,
    nextGuarAmt,
    nextGuarBookNo,
    nextGuarNo,
    nextGuarBank,
    nextGuarStatus,
    contractId
  );

  return {
    contract_id: contractId,
    total_pages: totalPages,
    scanned_pages: pagesToScan,
    sections,
    extracted
  };
}

/**
 * Split the master PDF into individual attachment PDFs based on verified page ranges
 * and save them into contract_attachments.
 */
async function splitContractPdfSections(contractId, sections, user = null) {
  const contract = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(contractId);
  if (!contract) throw new Error('ไม่พบข้อมูลสัญญา');
  if (!contract.file_path) throw new Error('สัญญานี้ยังไม่มีไฟล์ PDF หลัก');

  const fullPath = path.resolve(ROOT_DIR, contract.file_path);
  if (!fs.existsSync(fullPath)) throw new Error('ไม่พบไฟล์ PDF หลักในระบบ');

  const validSections = (Array.isArray(sections) ? sections : []).filter(
    (s) => s && s.doc_type && Number(s.start_page) >= 1 && Number(s.end_page) >= Number(s.start_page)
  );
  if (validSections.length === 0) {
    throw new Error('กรุณาระบุช่วงหน้าเอกสารอย่างน้อย 1 หมวด');
  }

  const srcBytes = fs.readFileSync(fullPath);
  const srcDoc = await PDFDocument.load(srcBytes);
  const totalPages = srcDoc.getPageCount();

  // Remove old auto-split attachments for this contract before creating fresh ones
  const oldSplits = db
    .prepare(`SELECT id, file_path FROM contract_attachments WHERE contract_id = ? AND notes LIKE '[แยกจากไฟล์สัญญา]%'`)
    .all(contractId);
  for (const old of oldSplits) {
    const oldAbs = path.resolve(ROOT_DIR, old.file_path);
    if (fs.existsSync(oldAbs)) {
      try { fs.unlinkSync(oldAbs); } catch {}
    }
    db.prepare(`DELETE FROM contract_attachments WHERE id = ?`).run(old.id);
  }

  const createdAttachments = [];
  const insertStmt = db.prepare(
    `INSERT INTO contract_attachments (contract_id, doc_type, file_path, file_name, notes, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (let i = 0; i < validSections.length; i++) {
    const sec = validSections[i];
    const start = Math.max(1, Math.min(totalPages, Number(sec.start_page)));
    const end = Math.max(start, Math.min(totalPages, Number(sec.end_page)));

    const outDoc = await PDFDocument.create();
    const indices = [];
    for (let p = start; p <= end; p++) indices.push(p - 1);
    const copied = await outDoc.copyPages(srcDoc, indices);
    copied.forEach((page) => outDoc.addPage(page));

    const outBytes = await outDoc.save();
    const safeType = sec.doc_type.replace(/[<>:"/\\|?*\s]+/g, '_');
    const outFileName = `${contract.contract_no || contract.id}_${sec.doc_type}_หน้า${start}-${end}.pdf`.replace(/[<>:"/\\|?*]/g, '_');
    const diskName = `split_${contractId}_${Date.now()}_${i}_${safeType}_p${start}-${end}.pdf`;
    const diskPath = path.join(UPLOADS_CONTRACTS_DIR, diskName);
    fs.writeFileSync(diskPath, outBytes);

    const relPath = `uploads/contracts/${diskName}`;
    const note = `[แยกจากไฟล์สัญญา] หน้า ${start}-${end} (${end - start + 1} หน้า)`;
    const info = insertStmt.run(contractId, sec.doc_type, relPath, outFileName, note, user?.id || null);
    createdAttachments.push({
      id: Number(info.lastInsertRowid),
      doc_type: sec.doc_type,
      file_path: relPath,
      file_name: outFileName,
      start_page: start,
      end_page: end
    });
  }

  db.prepare(
    `UPDATE contracts
     SET page_count = ?, doc_sections_json = ?, ocr_status = 'verified', updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(totalPages, JSON.stringify(validSections), contractId);

  logActivity(
    user,
    'SPLIT_PDF',
    'contracts',
    contractId,
    `แยกหมวดเอกสารจาก PDF สัญญา ${contract.contract_no} จำนวน ${createdAttachments.length} หมวด`
  );

  return {
    ok: true,
    total_pages: totalPages,
    attachments: createdAttachments
  };
}

// Background Batch OCR state
const batchState = {
  running: false,
  total: 0,
  completed: 0,
  currentContractNo: '',
  errors: [],
  startedAt: null,
  finishedAt: null
};

async function startBatchOcr(user = null, options = {}) {
  if (batchState.running) {
    return { started: false, message: 'กำลังสแกน OCR อยู่ในขณะนี้', status: { ...batchState } };
  }

  const onlyUnscanned = options.onlyUnscanned !== false;
  const sql = onlyUnscanned
    ? `SELECT id, contract_no FROM contracts WHERE file_path != '' AND (ocr_status IS NULL OR ocr_status = '') ORDER BY id ASC`
    : `SELECT id, contract_no FROM contracts WHERE file_path != '' ORDER BY id ASC`;
  const targets = db.prepare(sql).all();

  if (targets.length === 0) {
    return { started: false, message: 'ไม่มีสัญญาที่รอสแกน OCR', status: { ...batchState } };
  }

  batchState.running = true;
  batchState.total = targets.length;
  batchState.completed = 0;
  batchState.currentContractNo = '';
  batchState.errors = [];
  batchState.startedAt = new Date().toISOString();
  batchState.finishedAt = null;

  (async () => {
    let worker = null;
    try {
      worker = await createWorker(['tha', 'eng'], 1, {
        cachePath: TESS_CACHE_DIR,
        logger: () => {}
      });
      for (const t of targets) {
        batchState.currentContractNo = t.contract_no;
        try {
          await scanContractOcr(t.id, { worker, maxPages: options.maxPages || 0 });
        } catch (err) {
          batchState.errors.push({ id: t.id, contract_no: t.contract_no, error: err.message });
        }
        batchState.completed++;
      }
      logActivity(
        user,
        'OCR_BATCH',
        'contracts',
        null,
        `สแกน OCR สัญญาทั้งหมด ${batchState.completed}/${batchState.total} ฉบับ (ผิดพลาด ${batchState.errors.length})`
      );
    } catch (err) {
      batchState.errors.push({ error: err.message });
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch {}
      }
      batchState.running = false;
      batchState.currentContractNo = '';
      batchState.finishedAt = new Date().toISOString();
    }
  })();

  return { started: true, total: targets.length, status: { ...batchState } };
}

function getBatchOcrStatus() {
  return { ...batchState };
}

module.exports = {
  SECTION_DOC_TYPES,
  classifyPageText,
  extractThaiMetadataFromText,
  getPdfPageCount,
  scanContractOcr,
  splitContractPdfSections,
  startBatchOcr,
  getBatchOcrStatus
};
