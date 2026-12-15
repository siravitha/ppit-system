#!/usr/bin/env node
/**
 * import_gl.js – Bulk-import Thai COA journal entries from Excel daily files into PPIT DB.
 * Usage:
 *   node import_gl.js            (dry-run, prints summary)
 *   node import_gl.js --import   (actually inserts)
 */
const path = require('path');
const { db, initDatabase } = require('./db');
const ExcelJS = require('exceljs');

const FILES = [
  { file: 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_รายวัน.xlsx',  jtype: 'RV' },
  { file: 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_รายวัน(1).xlsx', jtype: 'PV' },
  { file: 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_รายวัน(2).xlsx', jtype: 'SJ' },
  { file: 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_รายวัน(3).xlsx', jtype: 'PJ' },
  { file: 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_รายวัน(4).xlsx', jtype: 'JV' },
];

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function toYmd(s) {
  const str = String(s ?? '').trim();
  const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return str;
}

function num(v) {
  if (v == null || v === '') return 0;
  return Number(String(v).replace(/,/g, '').trim()) || 0;
}

async function parseFiles() {
  const baseDir = path.join(__dirname, '..', 'paper1');
  const map = new Map();
  for (const { file, jtype } of FILES) {
    const filePath = path.join(baseDir, file);
    console.log(`Reading ${file} ...`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);
    const ws = wb.worksheets[0];
    let rows = 0;
    for (let i = 6; i <= ws.rowCount; i++) {
      const r = ws.getRow(i);
      const dateStr = String(r.getCell(1).value ?? '').trim();
      const docNo   = String(r.getCell(3).value ?? '').trim();
      const desc    = String(r.getCell(5).value ?? '').trim();
      const accCode = String(r.getCell(6).value ?? '').trim();
      const debit   = round2(num(r.getCell(8).value));
      const credit  = round2(num(r.getCell(9).value));
      if (!dateStr || !docNo || !accCode) continue;
      if (debit === 0 && credit === 0) continue;
      if (!map.has(docNo)) {
        map.set(docNo, { docNo, date: toYmd(dateStr), jtype, desc, lines: [] });
      }
      const e = map.get(docNo);
      if (!e.desc && desc) e.desc = desc;
      e.lines.push({ acc: accCode, desc, debit, credit });
      rows++;
    }
    console.log(`  -> ${rows} data rows`);
  }
  return [...map.values()];
}
function validate(entries) {
  let ok = 0, bad = 0;
  const issues = [];
  const validCodes = new Set(
    db.prepare('SELECT code FROM chart_of_accounts WHERE is_active=1 AND is_control=0').all().map(r => r.code)
  );
  for (const e of entries) {
    const td = round2(e.lines.reduce((s, l) => s + l.debit, 0));
    const tc = round2(e.lines.reduce((s, l) => s + l.credit, 0));
    let valid = true;
    if (Math.abs(td - tc) > 0.01) { bad++; if (issues.length < 20) issues.push(`BAL  ${e.docNo}  D=${td} C=${tc}`); valid = false; }
    if (e.lines.length < 2) { bad++; if (issues.length < 20) issues.push(`LINE ${e.docNo}  only ${e.lines.length} line`); valid = false; }
    for (const l of e.lines) {
      if (!validCodes.has(l.acc)) { if (issues.length < 40) issues.push(`CODE ${e.docNo}  ${l.acc}`); valid = false; }
    }
    if (valid) ok++;
  }
  console.log(`\nValidation: ${ok} OK, ${bad} issues`);
  if (issues.length) { console.log('Issues (first ' + issues.length + '):'); issues.forEach(s => console.log('  ' + s)); }
  return { ok, bad, issues, validCodes };
}

function doImport(entries) {
  console.log('\n--- Importing ---');
  let imported = 0, skipped = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const insEntry = db.prepare(`
      INSERT INTO journal_entries
        (entry_no, entry_date, journal_type, description,
         source_type, status, total_debit, total_credit, created_by)
      VALUES (?, ?, ?, ?, 'manual_import', 'posted', ?, ?, 1)
    `);
    const insLine = db.prepare(`
      INSERT INTO journal_lines
        (entry_id, line_no, account_code, description, debit, credit)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const checkExists = db.prepare('SELECT 1 FROM journal_entries WHERE entry_no = ?');
    for (const e of entries) {
      const td = round2(e.lines.reduce((s, l) => s + l.debit, 0));
      const tc = round2(e.lines.reduce((s, l) => s + l.credit, 0));
      if (Math.abs(td - tc) > 0.01 || e.lines.length < 2) { skipped++; continue; }
      if (checkExists.get(e.docNo)) { skipped++; continue; }
      const info = insEntry.run(e.docNo, e.date, e.jtype, e.desc, td, tc);
      const entryId = Number(info.lastInsertRowid);
      e.lines.forEach((l, idx) => { insLine.run(entryId, idx + 1, l.acc, l.desc, l.debit, l.credit); });
      imported++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  console.log(`Imported: ${imported}  |  Skipped: ${skipped}`);
}

function verify() {
  const e = db.prepare('SELECT COUNT(*) n FROM journal_entries').get().n;
  const l = db.prepare('SELECT COUNT(*) n FROM journal_lines').get().n;
  const td = db.prepare('SELECT COALESCE(SUM(debit),0) s FROM journal_lines').get().s;
  const tc = db.prepare('SELECT COALESCE(SUM(credit),0) s FROM journal_lines').get().s;
  const byType = db.prepare('SELECT journal_type, COUNT(*) n FROM journal_entries GROUP BY journal_type ORDER BY journal_type').all();
  console.log('\n--- Verification ---');
  console.log(`journal_entries : ${e}`);
  console.log(`journal_lines   : ${l}`);
  console.log(`Total debit     : ${td.toFixed(2)}`);
  console.log(`Total credit    : ${tc.toFixed(2)}`);
  console.log(`Balanced        : ${Math.abs(td - tc) < 0.01 ? 'YES' : 'NO'}`);
  console.log('By type:');
  byType.forEach(r => console.log(`  ${r.journal_type}: ${r.n}`));
}

async function main() {
  initDatabase();
  const entries = await parseFiles();
  console.log(`\nTotal entries: ${entries.length}  |  Total lines: ${entries.reduce((s, e) => s + e.lines.length, 0)}`);
  const dates = entries.map(e => e.date).sort();
  if (dates.length) console.log(`Date range: ${dates[0]} -> ${dates[dates.length - 1]}`);
  validate(entries);
  if (process.argv.includes('--import')) {
    doImport(entries);
    verify();
  } else {
    console.log('\nDry-run complete. Add --import to actually insert.');
  }
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });

