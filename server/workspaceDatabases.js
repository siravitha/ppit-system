const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { DatabaseSync } = require('node:sqlite');

const files = { main: 'ppit-doc.db', sale: 'ppit-sale.db', egp: 'ppit-egp.db' };
const readyFile = 'workspace-storage-v1';
const docTables = new Set([
  'activity_logs', 'contract_attachments', 'contract_embeddings', 'contract_installments',
  'contracts', 'employees', 'incoming_documents', 'outgoing_categories', 'outgoing_documents',
  'partner_aliases', 'partner_contacts', 'partners', 'settings', 'user_auth_cards', 'user_passkeys', 'users'
]);
const saleTables = new Set([
  'accounting_form_records', 'accounting_periods', 'asset_depreciation_logs', 'bank_accounts',
  'bank_transactions', 'branches', 'cash_advances', 'chart_of_accounts', 'delivery_order_items', 'delivery_orders',
  'document_sequences', 'fixed_assets', 'goods_receipt_items', 'goods_receipts', 'journal_entries',
  'journal_lines', 'payment_voucher_allocations', 'payment_vouchers', 'petty_cash_funds',
  'petty_cash_vouchers', 'print_templates', 'product_bundle_items', 'product_price_history',
  'product_serials', 'product_stock_movements', 'product_vendors', 'products', 'project_budget_lines',
  'project_budget_versions', 'project_change_order_lines', 'project_change_orders', 'project_cost_codes',
  'project_guarantees', 'project_members', 'project_milestones', 'project_retention_transactions',
  'projects', 'purchase_document_items', 'purchase_documents', 'periodic_report_items', 'sale_document_items', 'sale_document_schedules', 'sale_documents',
  'sale_partner_aliases', 'sale_partner_contacts', 'sale_partners', 'sale_payments', 'sale_employees', 'sale_settings', 'stock_issue_items', 'stock_issues', 'stock_transfer_items', 'stock_transfers', 'warehouse_stocks', 'warehouses',
  'stock_takes', 'stock_take_items', 'sales_returns', 'sales_return_items', 'rma_tickets', 'pdc_cheques',
  'commission_rules', 'commission_targets', 'commission_records'

]);
const egpTables = new Set(['egp_announcements', 'egp_sync_logs', 'egp_watchlists']);
// SQLite foreign keys cannot target an attached schema. Sale stores only the referenced
// IDs, while Doc owns their records. Triggers keep these keys in the writer's transaction.
const references = ['contracts', 'contract_installments', 'employees', 'partners', 'users'];
const refPrefix = '_ppit_ref_';
const identifier = (value) => `"${value.replace(/"/g, '""')}"`;
const qualified = (schema, table) => `${identifier(schema)}.${identifier(table)}`;

function workspaceSchema(table) {
  if (saleTables.has(table)) return 'sale';
  if (egpTables.has(table)) return 'egp';
  if (docTables.has(table)) return 'main';
  throw new Error(`No workspace owner for table ${table}`);
}

function schemaObjects(db, schema) {
  return db.prepare(`SELECT type, name, tbl_name, sql
    FROM ${identifier(schema)}.sqlite_schema
    WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_ppit_ref_*'
    ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END, name`).all();
}

function workspaceTables(db, split) {
  return (split ? Object.keys(files) : ['main']).flatMap((schema) =>
    schemaObjects(db, schema).filter(({ type }) => type === 'table').map(({ name }) => ({ schema, name }))
  );
}

function attach(db, filename, schema) {
  db.prepare(`ATTACH DATABASE ? AS ${identifier(schema)}`).run(filename);
}

function useRollbackJournal(db) {
  // A file-backed main database and rollback journals make attached writes atomic.
  for (const schema of Object.keys(files)) {
    const journal = db.prepare(`PRAGMA ${identifier(schema)}.journal_mode = DELETE`).get().journal_mode;
    if (journal !== 'delete') throw new Error(`Could not enable rollback journal for ${schema}`);
    db.exec(`PRAGMA ${identifier(schema)}.synchronous = FULL`);
  }
}

function copyRows(db, from, to, table, columns) {
  const list = columns.map(identifier).join(', ');
  db.exec(`INSERT INTO ${qualified(to, table)} (${list}) SELECT ${list} FROM ${qualified(from, table)}`);
}

function columnsOf(db, schema, table) {
  return db.prepare(`PRAGMA ${identifier(schema)}.table_xinfo(${identifier(table)})`).all()
    .filter(({ hidden }) => hidden === 0).map(({ name }) => name);
}

function copySequence(db, from, to, table) {
  const hasSequence = (schema) => db.prepare(`SELECT 1 FROM ${identifier(schema)}.sqlite_schema
    WHERE name = 'sqlite_sequence'`).get();
  if (!hasSequence(from) || !hasSequence(to)) return;

  const source = qualified(from, 'sqlite_sequence');
  if (!db.prepare(`SELECT 1 FROM ${source} WHERE name = ?`).get(table)) return;
  const target = qualified(to, 'sqlite_sequence');
  db.prepare(`DELETE FROM ${target} WHERE name = ?`).run(table);
  db.prepare(`INSERT INTO ${target} (name, seq) SELECT name, seq FROM ${source} WHERE name = ?`).run(table);
}

function createObject(db, object, schema, sql) {
  const header = /^(CREATE\s+(?:(?:UNIQUE)\s+)?(?:TABLE|INDEX|TRIGGER)\s+)(?:"(?:[^"]|"")*"|`[^`]*`|\[[^\]]*\]|[\w$]+)/i;
  if (!header.test(sql)) throw new Error(`Unsupported schema definition: ${object.name}`);
  db.exec(sql.replace(header, (_, prefix) => prefix + qualified(schema, object.name)));
}

function referenceSql(sql, split) {
  if (!split) return sql.replace(/(\bREFERENCES\s+)"_ppit_ref_(\w+)"/gi, (_, start, name) => start + identifier(name));
  const target = new RegExp(`(\\bREFERENCES\\s+)(?:"(${references.join('|')})"|(${references.join('|')})\\b)`, 'gi');
  return sql.replace(target, (_, start, quoted, bare) => start + identifier(refPrefix + (quoted || bare).toLowerCase()));
}

function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function checkReferences(db, schemas) {
  for (const schema of schemas) {
    const bad = db.prepare(`PRAGMA ${identifier(schema)}.foreign_key_check`).get();
    if (bad) throw new Error(`Foreign key check failed in ${schema}.${bad.table}`);
  }
}

function rebuildWorkspaceReferences(db) {
  for (const table of references) {
    const referenceTable = qualified('sale', refPrefix + table);
    db.exec(`DELETE FROM ${referenceTable} WHERE id NOT IN (SELECT id FROM ${qualified('main', table)});
      INSERT OR IGNORE INTO ${referenceTable} (id) SELECT id FROM ${qualified('main', table)};`);
  }
}

function splitWorkspaceDatabase(sourceFile, directory) {
  if (!fs.statSync(sourceFile).isFile()) throw new Error('Source must be a SQLite file');
  // Publish the marker only after all three files have passed validation.
  fs.mkdirSync(directory, { mode: 0o700 });
  const db = new DatabaseSync(path.join(directory, files.main));
  try {
    for (const schema of ['sale', 'egp']) attach(db, path.join(directory, files[schema]), schema);
    useRollbackJournal(db);
    attach(db, pathToFileURL(sourceFile).href + '?mode=ro', 'legacy');
    db.exec('PRAGMA foreign_keys = OFF');
    const objects = schemaObjects(db, 'legacy');
    const tables = objects.filter(({ type }) => type === 'table');
    const expected = [...docTables, ...saleTables, ...egpTables];
    const missing = expected.filter((table) => !tables.some(({ name }) => name === table));
    if (missing.length) throw new Error(`Upgrade a copy of the legacy database first. Missing tables: ${missing.join(', ')}`);
    transaction(db, () => {
      for (const table of references) {
        db.exec(`CREATE TABLE ${qualified('sale', refPrefix + table)} (id INTEGER PRIMARY KEY)`);
      }
      for (const object of tables) {
        const schema = workspaceSchema(object.name);
        const keys = db.prepare(`PRAGMA legacy.foreign_key_list(${identifier(object.name)})`).all();
        for (const key of keys) {
          if (workspaceSchema(key.table) === schema) continue;
          if (schema !== 'sale' || !references.includes(key.table) || key.to !== 'id' || key.seq !== 0) {
            throw new Error(`Unsupported cross-workspace reference: ${object.name} to ${key.table}`);
          }
        }
        createObject(db, object, schema, schema === 'sale' ? referenceSql(object.sql, true) : object.sql);
        copyRows(db, 'legacy', schema, object.name, columnsOf(db, 'legacy', object.name));
        copySequence(db, 'legacy', schema, object.name);
      }
      rebuildWorkspaceReferences(db);
      for (const object of objects.filter(({ type }) => type !== 'table')) {
        createObject(db, object, workspaceSchema(object.tbl_name), object.sql);
      }
      checkReferences(db, Object.keys(files));
    });
  } finally {
    db.close();
  }
  fs.writeFileSync(path.join(directory, readyFile), '1\n', { flag: 'wx', mode: 0o600 });
}

function connectWorkspaceDatabases(db, directory) {
  for (const schema of ['sale', 'egp']) attach(db, path.join(directory, files[schema]), schema);
  useRollbackJournal(db);
  for (const table of references) {
    const reference = identifier(refPrefix + table);
    const parent = qualified('main', table);
    db.exec(`
      CREATE TEMP TRIGGER ${identifier(refPrefix + table + '_insert')} AFTER INSERT ON ${parent}
      BEGIN INSERT INTO ${reference}(id) VALUES (NEW.id); END;
      CREATE TEMP TRIGGER ${identifier(refPrefix + table + '_update')} AFTER UPDATE ON ${parent}
      WHEN OLD.id <> NEW.id BEGIN UPDATE ${reference} SET id = NEW.id WHERE id = OLD.id; END;
      CREATE TEMP TRIGGER ${identifier(refPrefix + table + '_delete')} AFTER DELETE ON ${parent}
      BEGIN DELETE FROM ${reference} WHERE id = OLD.id; END;`);
  }
}

function workspaceDbPath(directory) {
  for (const name of [readyFile, ...Object.values(files)]) {
    if (!fs.statSync(path.join(directory, name), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Workspace database migration is incomplete: ${name}`);
    }
  }
  return path.join(directory, files.main);
}

// Keep the existing single-file backup format, including the original foreign keys.
function snapshotWorkspaceDatabase(db, filename) {
  const file = fs.openSync(filename, 'wx', 0o600);
  fs.closeSync(file);
  let attached = false;
  let completed = false;
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    attach(db, filename, 'workspace_backup');
    attached = true;
    transaction(db, () => {
      const objects = Object.keys(files).flatMap((schema) =>
        schemaObjects(db, schema).map((object) => ({ ...object, schema }))
      );
      for (const object of objects.filter(({ type }) => type === 'table')) {
        const { schema, name, sql } = object;
        createObject(db, object, 'workspace_backup', schema === 'sale' ? referenceSql(sql, false) : sql);
        copyRows(db, schema, 'workspace_backup', name, columnsOf(db, schema, name));
        copySequence(db, schema, 'workspace_backup', name);
      }
      for (const object of objects.filter(({ type }) => type !== 'table')) {
        createObject(db, object, 'workspace_backup', object.sql);
      }
      checkReferences(db, ['workspace_backup']);
    });
    completed = true;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
    if (attached) db.exec('DETACH DATABASE workspace_backup');
    if (!completed) fs.unlinkSync(filename);
  }
}

module.exports = {
  workspaceSchema, workspaceTables, workspaceDbPath, splitWorkspaceDatabase,
  connectWorkspaceDatabases, snapshotWorkspaceDatabase, rebuildWorkspaceReferences,
  copySequence, checkReferences
};
