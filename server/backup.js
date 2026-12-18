const fs = require('fs');
const path = require('path');
const { db, DATA_DIR, WORKSPACE_DB_DIR, getSetting, setSetting, logActivity, initDatabase } = require('./db');
const {
  workspaceTables, snapshotWorkspaceDatabase, rebuildWorkspaceReferences, copySequence, checkReferences
} = require('./workspaceDatabases');

const ROOT_DIR = path.join(__dirname, '..');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const TMP_DIR = path.join(DATA_DIR, 'tmp');

// Original files that are mirrored (incrementally) next to every database backup
const SOURCE_DIRS = [
  { src: path.join(ROOT_DIR, 'uploads'), name: 'uploads' },
  { src: path.join(ROOT_DIR, 'สัญญาจริง'), name: 'สัญญาจริง' }
];

const KEEP = { auto: 14, manual: 30, 'pre-restore': 10, 'pre-reset': 10, 'pre-import': 10 };
const NAME_RE = /^(auto|manual|pre-restore|pre-reset|pre-import)_\d{4}-\d{2}-\d{2}_\d{6}\.db$/;

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stamp = (d = new Date()) => `${ymd(d)}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const sqlQuote = (p) => `'${String(p).replace(/'/g, "''")}'`;
const identifier = (name) => `"${name.replace(/"/g, '""')}"`;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function isValidBackupName(name) {
  return NAME_RE.test(String(name || ''));
}

function backupPath(name) {
  return path.join(BACKUP_DIR, name);
}

function listBackups() {
  ensureDir(BACKUP_DIR);
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((n) => NAME_RE.test(n))
    .map((n) => {
      const st = fs.statSync(path.join(BACKUP_DIR, n));
      return { name: n, kind: n.split('_')[0], size: st.size, mtime: st.mtime.toISOString() };
    })
    .sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
}

async function mirrorFiles(destRoot, warnings) {
  for (const { src, name } of SOURCE_DIRS) {
    if (!fs.existsSync(src)) continue;
    try {
      await fs.promises.cp(src, path.join(destRoot, name), {
        recursive: true,
        force: false,
        errorOnExist: false
      });
    } catch (err) {
      warnings.push(`คัดลอกไฟล์ ${name}: ${err.message}`);
    }
  }
}

function prune(kind) {
  const limit = KEEP[kind];
  if (!limit) return;
  const same = listBackups().filter((b) => b.kind === kind);
  for (const old of same.slice(limit)) {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, old.name));
    } catch {
      /* ignore */
    }
  }
}

async function createBackup(kind = 'manual', user = null) {
  ensureDir(BACKUP_DIR);
  let dt = new Date();
  let name = `${kind}_${stamp(dt)}.db`;
  let file = path.join(BACKUP_DIR, name);
  while (fs.existsSync(file)) {
    dt = new Date(dt.getTime() + 1000);
    name = `${kind}_${stamp(dt)}.db`;
    file = path.join(BACKUP_DIR, name);
  }

  if (WORKSPACE_DB_DIR) {
    snapshotWorkspaceDatabase(db, file);
  } else {
    db.exec(`VACUUM INTO ${sqlQuote(file)}`);
  }

  const result = { name, size: fs.statSync(file).size, extra_dir: null, warnings: [] };

  await mirrorFiles(path.join(BACKUP_DIR, 'files'), result.warnings);

  const extra = String(getSetting('backup_extra_dir', '') || '').trim();
  if (extra) {
    try {
      ensureDir(extra);
      fs.copyFileSync(file, path.join(extra, name));
      await mirrorFiles(path.join(extra, 'files'), result.warnings);
      result.extra_dir = extra;
    } catch (err) {
      result.warnings.push(`โฟลเดอร์สำรองเพิ่มเติม (${extra}): ${err.message}`);
    }
  }

  prune(kind);
  setSetting(
    'backup_last_result',
    JSON.stringify({ at: new Date().toISOString(), name, kind, extra_dir: result.extra_dir, warnings: result.warnings })
  );
  logActivity(
    user,
    'BACKUP',
    'system',
    null,
    `สำรองฐานข้อมูล (${kind}) ${name}${result.extra_dir ? ` + คัดลอกไปที่ ${result.extra_dir}` : ''}${
      result.warnings.length ? ` [คำเตือน ${result.warnings.length} รายการ]` : ''
    }`
  );
  return result;
}

/**
 * Restore: copy every table from a backup .db into the live database inside one transaction.
 * A "pre-restore" safety backup of the current data is always created first.
 */
async function restoreFromFile(filePath, user = null) {
  const fd = fs.openSync(filePath, 'r');
  const header = Buffer.alloc(16);
  fs.readSync(fd, header, 0, 16, 0);
  fs.closeSync(fd);
  if (header.toString('utf8', 0, 15) !== 'SQLite format 3') {
    throw new Error('ไฟล์ที่เลือกไม่ใช่ไฟล์ฐานข้อมูลสำรองของระบบ (.db)');
  }

  const safety = await createBackup('pre-restore', user);

  let attached = false;
  const summary = {};
  try {
    db.exec(`ATTACH DATABASE ${sqlQuote(filePath)} AS bk`);
    attached = true;

    const bkTables = new Set(
      db.prepare(`SELECT name FROM bk.sqlite_master WHERE type = 'table'`).all().map((r) => r.name)
    );
    if (!bkTables.has('contracts') || !bkTables.has('users') || !bkTables.has('outgoing_documents')) {
      throw new Error('ไฟล์นี้ไม่ใช่ฐานข้อมูลของระบบ PPIT Doc (ไม่พบตารางสัญญา/ผู้ใช้/เอกสารออก)');
    }

    const tables = workspaceTables(db, WORKSPACE_DB_DIR);

    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      for (const { schema, name: t } of tables) {
        if (!bkTables.has(t)) continue;
        const table = identifier(t);
        const destination = `${identifier(schema)}.${table}`;
        const mainCols = db.prepare(`PRAGMA ${identifier(schema)}.table_info(${table})`).all().map((c) => c.name);
        const bkCols = new Set(db.prepare(`PRAGMA bk.table_info(${table})`).all().map((c) => c.name));
        const cols = mainCols.filter((c) => bkCols.has(c));
        if (!cols.length) continue;
        const list = cols.map(identifier).join(', ');
        db.exec(`DELETE FROM ${destination}`);
        db.exec(`INSERT INTO ${destination} (${list}) SELECT ${list} FROM bk.${table}`);
        if (WORKSPACE_DB_DIR) copySequence(db, 'bk', schema, t);
        summary[t] = db.prepare(`SELECT COUNT(*) AS c FROM ${destination}`).get().c;
      }
      if (WORKSPACE_DB_DIR) {
        rebuildWorkspaceReferences(db);
        checkReferences(db, ['main', 'sale', 'egp']);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  } finally {
    if (attached) {
      try {
        db.exec('DETACH DATABASE bk');
      } catch {
        /* ignore */
      }
    }
  }

  // Re-run migrations/seeds in case the backup came from an older version
  initDatabase();
  logActivity(user, 'RESTORE', 'system', null, `กู้คืนฐานข้อมูลจากไฟล์สำรอง (สำรองข้อมูลปัจจุบันไว้ที่ ${safety.name})`);
  return { safety_backup: safety.name, tables: summary };
}

function startScheduler() {
  const tick = async () => {
    try {
      if (getSetting('backup_auto_enabled', '1') !== '1') return;
      const now = new Date();
      if (now.getHours() < 1) return; // run after 01:00 local time
      const today = ymd(now);
      const done = listBackups().some((b) => b.kind === 'auto' && b.name.includes(today));
      if (!done) {
        const r = await createBackup('auto', null);
        console.log(`[Backup] auto backup created: ${r.name}`);
      }
    } catch (err) {
      console.error('[Backup] auto backup failed:', err.message);
    }
  };
  setTimeout(tick, 20 * 1000);
  setInterval(tick, 30 * 60 * 1000);
}

module.exports = {
  BACKUP_DIR,
  TMP_DIR,
  ensureDir,
  isValidBackupName,
  backupPath,
  listBackups,
  createBackup,
  restoreFromFile,
  startScheduler
};
