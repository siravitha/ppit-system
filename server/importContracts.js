const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PDFParse } = require('pdf-parse');
const { db, initDatabase, logActivity } = require('./db');

const CONTRACTS_SOURCE_DIR = path.join(__dirname, '..', 'สัญญาจริง');

function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

async function readPdfPageCount(filePath) {
  const buf = fs.readFileSync(filePath);
  const parser = new PDFParse({ data: buf });
  try {
    const info = await parser.getInfo();
    return info?.total || 0;
  } catch {
    return 0;
  } finally {
    await parser.destroy();
  }
}

/**
 * Parse contract metadata from Thai PDF filenames in สัญญาจริง/
 * Examples:
 * - "สัญญาตัวจริง เลขที่ 184 สัญญาประเภทซื้อขายคอมพิวเตอร์ สัญญาเลขที่ อด 0033.1.077.2567  หน่วยงาน รพ.อุดรธานี.pdf"
 * - "สัญญาตัวจริง เอกสารเลขที่ 177 สัญญาประเภทการซื้อขายคอมพิวเตอร์ สัญญาเลขที่ มทร.31ค.งรด.2566 หน่วยงานมหาวิทยาลัยเทคโนโลยีราชมงคลอีสาน.pdf"
 * - "สัญญาตัวจริง เลขที่232 สัญญาประเภทเช่าคอมพิวเตอร์ สัญญาเลขที่PO6802068 หน่วยงาน รพ.โนนสัง.pdf"
 */
function parseContractFilename(filename) {
  const base = filename.replace(/\.pdf$/i, '').replace(/\.+$/, '').trim();

  let refNo = '';
  let contractType = 'ซื้อขาย';
  let contractNo = '';
  let agency = '';
  let budgetYear = '';

  // Extract ref_no: (เอกสาร)?เลขที่\s*(\d+)
  const refMatch = base.match(/(?:เอกสาร)?เลขที่\s*(\d+)/);
  if (refMatch) {
    refNo = refMatch[1].trim();
  }

  // Extract contract_type: between สัญญาประเภท and สัญญาเลขที่
  const typeMatch = base.match(/สัญญาประเภท\s*(.+?)\s*สัญญาเลขที่/);
  if (typeMatch) {
    contractType = typeMatch[1].trim().replace(/^การ/, '');
    if (!contractType) contractType = 'ซื้อขาย';
  }

  // Extract contract_no: between สัญญาเลขที่ and หน่วยงาน
  const noMatch = base.match(/สัญญาเลขที่\s*(.+?)\s*หน่วยงาน/);
  if (noMatch) {
    contractNo = noMatch[1].trim();
  }

  // Extract agency: after หน่วยงาน
  const agencyMatch = base.match(/หน่วยงาน\s*(.+)$/);
  if (agencyMatch) {
    agency = agencyMatch[1].trim().replace(/\s*-\s*Copy$/i, '').replace(/\.+$/, '').trim();
  }

  // Fallbacks if filename didn't follow standard pattern
  if (!contractNo) contractNo = refNo ? `REF-${refNo}` : base.slice(0, 40);
  if (!agency) agency = 'ไม่ระบุหน่วยงาน';

  // Extract Thai Buddhist budget year from contract_no (e.g. 2566-2575 or PO68/PO69)
  const yearMatch = contractNo.match(/(25[67]\d)/);
  if (yearMatch) {
    budgetYear = yearMatch[1];
  } else {
    const poMatch = contractNo.match(/PO\s*(\d{2})/i);
    if (poMatch) {
      budgetYear = `25${poMatch[1]}`;
    } else {
      // Fallback: check for 2549 typo in filename -> keep or check digits
      const anyYear = contractNo.match(/(25\d{2})/);
      if (anyYear) budgetYear = anyYear[1];
    }
  }

  // Normalize common contract type wording
  if (contractType === 'สัญญาจ้างทำของ') contractType = 'จ้างทำของ';
  if (contractType === 'สัญญาจ้างก่อสร้าง') contractType = 'จ้างก่อสร้าง';

  return {
    ref_no: refNo,
    contract_type: contractType,
    contract_no: contractNo,
    agency,
    budget_year: budgetYear,
    title: `${contractType} — ${agency}`,
    file_name: filename,
    file_path: `สัญญาจริง/${filename}`
  };
}

function importFromSourceFolder(user = null) {
  initDatabase();
  if (!fs.existsSync(CONTRACTS_SOURCE_DIR)) {
    return { imported: 0, skipped: 0, totalFiles: 0, message: 'ไม่พบโฟลเดอร์ สัญญาจริง' };
  }

  const files = fs
    .readdirSync(CONTRACTS_SOURCE_DIR)
    .filter((f) => f.toLowerCase().endsWith('.pdf'));

  const checkExisting = db.prepare(`SELECT id FROM contracts WHERE file_path = ? OR file_name = ?`);
  const insertStmt = db.prepare(`
    INSERT INTO contracts (
      ref_no, contract_no, contract_type, agency, title, budget_year,
      status, file_path, file_name, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let imported = 0;
  let skipped = 0;
  const importedItems = [];

  for (const file of files) {
    const parsed = parseContractFilename(file);
    const existing = checkExisting.get(parsed.file_path, parsed.file_name);
    if (existing) {
      skipped++;
      continue;
    }

    const result = insertStmt.run(
      parsed.ref_no,
      parsed.contract_no,
      parsed.contract_type,
      parsed.agency,
      parsed.title,
      parsed.budget_year,
      'ดำเนินการ',
      parsed.file_path,
      parsed.file_name,
      user?.id || null
    );
    imported++;
    importedItems.push({ id: Number(result.lastInsertRowid), ...parsed });
  }

  if (imported > 0) {
    logActivity(
      user,
      'IMPORT',
      'contracts',
      null,
      `นำเข้าไฟล์สัญญา PDF จากโฟลเดอร์ สัญญาจริง จำนวน ${imported} รายการ (ข้าม ${skipped} รายการซ้ำ)`
    );
  }

  return {
    imported,
    skipped,
    totalFiles: files.length,
    importedItems
  };
}

async function rescanSourceFolder(user = null) {
  initDatabase();
  if (!fs.existsSync(CONTRACTS_SOURCE_DIR)) {
    return { imported: 0, updated: 0, skipped: 0, totalFiles: 0, totalPages: 0, message: 'ไม่พบโฟลเดอร์ สัญญาจริง' };
  }

  const files = fs
    .readdirSync(CONTRACTS_SOURCE_DIR)
    .filter((f) => f.toLowerCase().endsWith('.pdf'));

  const checkExisting = db.prepare(`SELECT * FROM contracts WHERE file_path = ? OR file_name = ?`);
  const insertStmt = db.prepare(`
    INSERT INTO contracts (
      ref_no, contract_no, contract_type, agency, title, budget_year,
      status, file_path, file_name, file_hash, page_count, needs_review, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const updateMetaStmt = db.prepare(`
    UPDATE contracts
    SET file_hash = ?, page_count = ?, needs_review = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let totalPages = 0;

  for (const file of files) {
    const fullPath = path.join(CONTRACTS_SOURCE_DIR, file);
    const parsed = parseContractFilename(file);
    const existing = checkExisting.get(parsed.file_path, parsed.file_name);
    const hash = computeFileSha256(fullPath);
    const pageCount = await readPdfPageCount(fullPath);
    totalPages += pageCount;

    if (!existing) {
      insertStmt.run(
        parsed.ref_no,
        parsed.contract_no,
        parsed.contract_type,
        parsed.agency,
        parsed.title,
        parsed.budget_year,
        'ดำเนินการ',
        parsed.file_path,
        parsed.file_name,
        hash,
        pageCount,
        user?.id || null
      );
      imported++;
    } else {
      const needsReview =
        !existing.doc_sections_json ||
        !Number(existing.contract_value) ||
        !existing.sign_date ||
        !existing.warranty_end_date
          ? 1
          : Number(existing.needs_review || 0);

      if (
        existing.file_hash !== hash ||
        Number(existing.page_count || 0) !== pageCount ||
        Number(existing.needs_review || 0) !== needsReview
      ) {
        updateMetaStmt.run(hash, pageCount, needsReview, existing.id);
        updated++;
      } else {
        skipped++;
      }
    }
  }

  logActivity(
    user,
    'RESCAN',
    'contracts',
    null,
    `สแกนอัปเดตโฟลเดอร์ สัญญาจริง (${files.length} ไฟล์, ${totalPages} หน้า): นำเข้าใหม่ ${imported}, อัปเดต ${updated}, คงเดิม ${skipped}`
  );

  return {
    imported,
    updated,
    skipped,
    totalFiles: files.length,
    totalPages
  };
}

// Allow running directly via `node server/importContracts.js`
if (require.main === module) {
  const res = importFromSourceFolder();
  console.log(`Import complete: ${res.imported} imported, ${res.skipped} skipped (total ${res.totalFiles} PDFs).`);
}

module.exports = {
  parseContractFilename,
  readPdfPageCount,
  importFromSourceFolder,
  rescanSourceFolder,
  CONTRACTS_SOURCE_DIR
};
