const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const bcrypt = require('bcryptjs');

assert.equal(process.env.PPIT_TEST_ISOLATED, '1', 'Use the isolated runner');
assert.ok(process.env.PPIT_WORKSPACE_DB_DIR, 'Use --split-workspaces');

const { db, DATA_DIR } = require('../server/db');
const { restoreFromFile } = require('../server/backup');

function fileDigest(filename) {
  return createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

test('Doc data reaches Sale and e-GP with separate files and survives backup, migration, and restore', async () => {
  const base = process.env.TEST_BASE_URL;
  const password = randomUUID();
  db.prepare(`INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password)
    VALUES ('workspace_test', ?, 'Workspace test', 'admin', 1, 0)`).run(bcrypt.hashSync(password, 10));
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'workspace_test', password })
  });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const partner = db.prepare(`INSERT INTO partners (partner_code, name, sector, dept_code)
    VALUES ('__WORKSPACE_PARTNER__', 'Workspace test agency', 'government', '9911')`).run().lastInsertRowid;
  const contract = db.prepare(`INSERT INTO contracts (contract_no, agency, partner_id)
    VALUES ('__WORKSPACE_CONTRACT__', 'Workspace test agency', ?)`).run(partner).lastInsertRowid;
  const saleResponse = await fetch(base + '/api/sale/documents', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      doc_type: 'QT', customer_name: 'Workspace test agency', partner_id: partner, contract_id: contract,
      items: [{ item_name: 'Workspace test item', quantity: 1, unit_price: 50 }]
    })
  });
  assert.equal(saleResponse.status, 201, await saleResponse.text());
  const sale = db.prepare('SELECT id, contract_id FROM sale.sale_documents WHERE partner_id = ?').get(partner);
  assert.equal(sale.contract_id, contract);

  const egpResponse = await fetch(base + '/api/egp/watchlists/import-partners', { method: 'POST', headers });
  assert.equal(egpResponse.status, 200);
  assert.ok((await egpResponse.json()).created >= 1);
  const watchlist = db.prepare('SELECT id FROM egp.egp_watchlists WHERE partner_id = ?').get(partner);
  assert.ok(watchlist);

  // Make the stored sequence larger than the largest row, as after a deletion.
  db.prepare("UPDATE sale.sqlite_sequence SET seq = 5000 WHERE name = 'sale_documents'").run();
  const download = await fetch(base + '/api/admin/backup-db', { headers });
  assert.equal(download.status, 200);
  const backup = path.join(DATA_DIR, 'workspace-regression-source.db');
  fs.writeFileSync(backup, Buffer.from(await download.arrayBuffer()));
  const originalDigest = fileDigest(backup);
  const destination = path.join(DATA_DIR, 'workspace-regression-split');
  const migration = spawnSync(process.execPath, ['scripts/split-workspace-databases.js', backup, destination], {
    encoding: 'utf8'
  });
  assert.equal(migration.status, 0, migration.stderr);
  assert.equal(fileDigest(backup), originalDigest);

  for (const [filename, table, id, foreignTables] of [
    ['ppit-doc.db', 'contracts', contract, ['sale_documents', 'egp_watchlists']],
    ['ppit-sale.db', 'sale_documents', sale.id, ['contracts', 'egp_watchlists']],
    ['ppit-egp.db', 'egp_watchlists', watchlist.id, ['contracts', 'sale_documents']]
  ]) {
    const stored = new DatabaseSync(path.join(destination, filename), { readOnly: true });
    try {
      assert.ok(stored.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id));
      for (const name of foreignTables) {
        assert.equal(stored.prepare('SELECT 1 FROM sqlite_schema WHERE name = ?').get(name), undefined);
      }
      if (table === 'sale_documents') {
        assert.equal(stored.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'sale_documents'").get().seq, 5000);
      }
      assert.deepEqual(stored.prepare('PRAGMA foreign_key_check').all(), []);
    } finally {
      stored.close();
    }
  }

  db.prepare('DELETE FROM contracts WHERE id = ?').run(contract);
  assert.equal(db.prepare('SELECT contract_id FROM sale_documents WHERE id = ?').get(sale.id).contract_id, null);
  await restoreFromFile(backup);
  assert.equal(db.prepare('SELECT contract_id FROM sale_documents WHERE id = ?').get(sale.id).contract_id, contract);
  assert.equal(db.prepare('SELECT partner_id FROM egp_watchlists WHERE id = ?').get(watchlist.id).partner_id, partner);
});
