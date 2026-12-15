const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { splitWorkspaceDatabase } = require('../server/workspaceDatabases');

const [sourceArg, targetArg] = process.argv.slice(2);
if (!sourceArg || !targetArg) {
  console.error('Usage: node scripts/split-workspace-databases.js <source.db> <new-workspace-directory>');
  process.exit(1);
}

const sourceFile = fs.realpathSync(sourceArg);
const targetDir = path.resolve(targetArg);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ppit-split-'));
try {
  const copy = path.join(temporary, 'ppit-doc.db');
  const source = new DatabaseSync(sourceFile, { readOnly: true });
  try {
    const count = source.prepare(`SELECT COUNT(*) AS count FROM sqlite_schema
      WHERE type = 'table' AND name IN ('users', 'contracts', 'sale_documents', 'egp_watchlists')`).get().count;
    if (count !== 4) {
      throw new Error('Provide a combined PPIT backup containing Doc, Sale, and e-GP data');
    }
    source.prepare('VACUUM INTO ?').run(copy);
  } finally {
    source.close();
  }

  const env = { ...process.env, PPIT_DATA_DIR: temporary };
  delete env.PPIT_WORKSPACE_DB_DIR;
  const migration = spawnSync(process.execPath, ['-e', "require('./server/db').initDatabase()"], {
    cwd: path.join(__dirname, '..'),
    env,
    stdio: 'inherit'
  });
  if (migration.status !== 0) throw migration.error || new Error('Could not upgrade the database copy');
  splitWorkspaceDatabase(copy, targetDir);
  console.log('Prepared ppit-doc.db, ppit-sale.db, and ppit-egp.db in the requested directory');
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
