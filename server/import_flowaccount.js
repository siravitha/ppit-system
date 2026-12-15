/**
 * FlowAccount -> PPIT Sale importer
 *
 * Imports:
 *  1. paper1/ChartOfAccount.xlsx      -> chart_of_accounts
 *  2. paper1/GL-11111-59997.xlsx      -> journal_entries + journal_lines
 *
 * Usage:
 *   node import_flowaccount.js                   # dry-run (default)
 *   node import_flowaccount.js --commit          # write to the DB
 *   node import_flowaccount.js --commit --reset  # wipe FlowAccount-imported data first
 */

const path = require('path');
const Excel = require('exceljs');
const { db, initDatabase } = require('./db');

const COA_FILE = path.join(__dirname, '..', 'paper1', 'ChartOfAccount.xlsx');
const GL_FILE  = path.join(__dirname, '..', 'paper1', 'GL-11111-59997.xlsx');

const COMMIT = process.argv.includes('--commit');
const RESET  = process.argv.includes('--reset');

const CAT_MAP = {
  'สินทรัพย์': 'asset',
  'หนี้สิน':   'liability',
  'ส่วนของเจ้าของ': 'equity',
  'รายได้อื่น': 'revenue',
  'ค่าใช้จ่าย':  'expense',
};

const JOURNAL_TYPE_MAP = {
  'รายวันรับ':      'RV',
  'รายวันจ่าย':     'PV',
  'รายวันขาย':      'SJ',
  'รายวันซื้อ':      'PJ',
  'รายวันทั่วไป':   'JV',
};

function normStr(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && v.richText) return v.richText.map(t => t.text).join('');
  return String(v).replace(/\s+/g, ' ').trim();
}

function parseDate(v) {
  if (!v) return null;
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/);
  if (m) {
    let [, d, mo, y] = m;
    if (y.length === 2) y = '20' + y;
    return `${y.padStart(4,'0')}-${mo.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2,'0')}-${iso[3].padStart(2,'0')}`;
  return null;
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}
async function loadCOA() {
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(COA_FILE);
  const ws = wb.worksheets[0];
  let headerRow = null;
  for (let i = 1; i <= Math.min(30, ws.rowCount); i++) {
    if (normStr(ws.getRow(i).getCell(1).value) === 'Code') { headerRow = i; break; }
  }
  if (!headerRow) throw new Error('COA header row not found');
  const accounts = [];
  for (let i = headerRow + 1; i <= ws.rowCount; i++) {
    const code = normStr(ws.getRow(i).getCell(1).value);
    if (!code) continue;
    accounts.push({
      code: code.padStart(5, '0'),
      name: normStr(ws.getRow(i).getCell(2).value),
      name_en: normStr(ws.getRow(i).getCell(3).value),
      category: normStr(ws.getRow(i).getCell(5).value),
      is_control: /Control/i.test(normStr(ws.getRow(i).getCell(7).value)) ? 1 : 0,
    });
  }
  return accounts;
}

function accountTypeFromCode(code, category) {
  const head = code[0];
  if (head === '1') return 'asset';
  if (head === '2') return 'liability';
  if (head === '3') return 'equity';
  if (head === '4') return 'revenue';
  if (head >= '5') return 'expense';
  return CAT_MAP[category] || null;
}

async function loadGL() {
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(GL_FILE);
  const ws = wb.worksheets[0];
  let headerRow = null;
  for (let i = 1; i <= Math.min(30, ws.rowCount); i++) {
    if (normStr(ws.getRow(i).getCell(1).value) === 'รหัสบัญชี') { headerRow = i; break; }
  }
  if (!headerRow) throw new Error('GL header row not found');

  const entries = new Map();
  const skipped = { carry_over: 0, no_entry_no: 0, bad_dates: 0 };

  for (let i = headerRow + 1; i <= ws.rowCount; i++) {
    const r = ws.getRow(i);
    const accountCode = normStr(r.getCell(1).value);
    if (!accountCode) continue;

    const journalThai = normStr(r.getCell(3).value);
    const entryNo = normStr(r.getCell(4).value);
    const acctName = normStr(r.getCell(5).value);
    const contact = normStr(r.getCell(7).value);
    const detail = normStr(r.getCell(8).value);
    const debit = toNum(r.getCell(9).value);
    const credit = toNum(r.getCell(10).value);

    if (!entryNo) {
      if (/ยกมา/i.test(detail)) skipped.carry_over++;
      else skipped.no_entry_no++;
      continue;
    }

    const date = parseDate(r.getCell(2).value);
    if (!date) { skipped.bad_dates++; continue; }

    const journalType = JOURNAL_TYPE_MAP[journalThai] || 'JV';
    const key = `${entryNo}|${date}`;

    if (!entries.has(key)) {
      entries.set(key, {
        entry_no: entryNo,
        entry_date: date,
        journal_type: journalType,
        description: detail,
        lines: [],
      });
    }
    const entry = entries.get(key);
    if (detail && !/ยกมา/i.test(detail) && (!entry.description || /ยกมา/i.test(entry.description))) {
      entry.description = detail;
    }
    entry.lines.push({
      account_code: accountCode.padStart(5, '0'),
      account_name: acctName,
      contact, detail, debit, credit,
    });
  }

  return { entries: [...entries.values()], skipped };
}

function printPlan(accounts, gl, coaByCode) {
  const totalLines = gl.entries.reduce((s, e) => s + e.lines.length, 0);
  console.log('\n================ DRY-RUN REPORT ================\n');
  console.log(`Chart of Accounts rows : ${accounts.length}`);
  const byType = {};
  for (const a of accounts) {
    const t = accountTypeFromCode(a.code, a.category) || 'UNKNOWN';
    byType[t] = (byType[t] || 0) + 1;
  }
  console.log('  by type            :', byType);

  console.log(`Journal entries       : ${gl.entries.length}`);
  console.log(`Journal lines         : ${totalLines}`);
  console.log('  skipped            :', gl.skipped);

  const byTypeJE = {};
  let unbalanced = 0;
  const unknownAccts = new Set();
  for (const e of gl.entries) {
    byTypeJE[e.journal_type] = (byTypeJE[e.journal_type] || 0) + 1;
    const td = e.lines.reduce((s, l) => s + l.debit, 0);
    const tc = e.lines.reduce((s, l) => s + l.credit, 0);
    if (Math.abs(td - tc) > 0.01) unbalanced++;
    for (const l of e.lines) if (!coaByCode.has(l.account_code)) unknownAccts.add(l.account_code);
  }
  console.log('  by journal type    :', byTypeJE);
  console.log('  unbalanced entries :', unbalanced);
  const ua = [...unknownAccts];
  console.log('  unknown accounts   :', ua.length ? ua.slice(0, 10).join(', ') + (ua.length > 10 ? ' …' : '') : '(none)');
  console.log('\n=================================================\n');
}

function commit(accounts, gl) {
  initDatabase();
  db.exec('BEGIN');
  try {
    if (RESET) {
      db.prepare('DELETE FROM journal_lines').run();
      db.prepare('DELETE FROM journal_entries').run();
      db.prepare('DELETE FROM chart_of_accounts WHERE is_system = 0').run();
    }

    const insAcct = db.prepare(`
      INSERT INTO chart_of_accounts
        (code, name, name_en, account_type, sub_type, normal_side, parent_code, is_control, is_system, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'imported from FlowAccount')
      ON CONFLICT(code) DO UPDATE SET
        name = excluded.name,
        name_en = excluded.name_en,
        account_type = excluded.account_type,
        normal_side = excluded.normal_side,
        parent_code = excluded.parent_code,
        is_control = excluded.is_control
    `);
    const insJE = db.prepare(`
      INSERT INTO journal_entries
        (entry_no, entry_date, journal_type, description, source_type, source_id, status, total_debit, total_credit, created_at)
      VALUES (?, ?, ?, ?, 'flowaccount', NULL, 'posted', ?, ?, datetime('now','localtime'))
      ON CONFLICT(entry_no) DO UPDATE SET
        entry_date = excluded.entry_date,
        journal_type = excluded.journal_type,
        description = excluded.description,
        total_debit = excluded.total_debit,
        total_credit = excluded.total_credit
    `);
    const delJL = db.prepare('DELETE FROM journal_lines WHERE entry_id = ?');
    const insJL = db.prepare(`
      INSERT INTO journal_lines (entry_id, line_no, account_code, description, debit, credit)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const a of accounts) {
      const t = accountTypeFromCode(a.code, a.category);
      if (!t) { console.warn('  SKIP account', a.code, a.name, '(unrecognized type)'); continue; }
      const normalSide = (t === 'asset' || t === 'expense') ? 'debit' : 'credit';
      const parentCode = a.code.length > 3 ? a.code.slice(0, a.code.length - 1) : '';
      insAcct.run(a.code, a.name, a.name_en, t, '', normalSide, parentCode, a.is_control);
    }

    for (const e of gl.entries) {
      const td = e.lines.reduce((s, l) => s + l.debit, 0);
      const tc = e.lines.reduce((s, l) => s + l.credit, 0);
      const je = insJE.run(e.entry_no, e.entry_date, e.journal_type, e.description, td, tc);
      const entryId = je.lastInsertRowid;
      delJL.run(entryId);
      e.lines.forEach((l, idx) => {
        const desc = [l.contact, l.detail].filter(Boolean).join(' — ') || l.account_name;
        insJL.run(entryId, idx + 1, l.account_code, desc, l.debit, l.credit);
      });
    }
    db.exec('COMMIT');
    console.log('Committed to database.');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  }
}

(async () => {
  const accounts = await loadCOA();
  const gl = await loadGL();
  const coaByCode = new Set(accounts.map(a => a.code));
  printPlan(accounts, gl, coaByCode);

  if (!COMMIT) {
    console.log('Dry-run only. Re-run with --commit to write to the database.\n');
    process.exit(0);
  }

  commit(accounts, gl);

  const coa = db.prepare('SELECT COUNT(*) n FROM chart_of_accounts').get().n;
  const je  = db.prepare('SELECT COUNT(*) n FROM journal_entries').get().n;
  const jl  = db.prepare('SELECT COUNT(*) n FROM journal_lines').get().n;
  const td  = db.prepare('SELECT COALESCE(SUM(debit),0) v FROM journal_lines').get().v;
  const tc  = db.prepare('SELECT COALESCE(SUM(credit),0) v FROM journal_lines').get().v;
  console.log('Imported into DB:');
  console.log(`  chart_of_accounts : ${coa}`);
  console.log(`  journal_entries   : ${je}`);
  console.log(`  journal_lines     : ${jl}`);
  console.log(`  total debit/credit: ${td.toFixed(2)} / ${tc.toFixed(2)}`);
})().catch(err => { console.error(err); process.exit(1); });
