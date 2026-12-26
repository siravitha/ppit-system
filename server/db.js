const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const { workspaceDbPath, connectWorkspaceDatabases } = require('./workspaceDatabases');

const DATA_DIR = process.env.PPIT_DATA_DIR
  ? path.resolve(process.env.PPIT_DATA_DIR)
  : path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const WORKSPACE_DB_DIR = process.env.PPIT_WORKSPACE_DB_DIR && path.resolve(process.env.PPIT_WORKSPACE_DB_DIR);
const DB_PATH = WORKSPACE_DB_DIR ? workspaceDbPath(WORKSPACE_DB_DIR) : path.join(DATA_DIR, 'ppit-doc.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA busy_timeout = 5000;`);
if (WORKSPACE_DB_DIR) {
  connectWorkspaceDatabases(db, WORKSPACE_DB_DIR);
} else {
  db.exec(`PRAGMA journal_mode = WAL;`);
}
db.exec(`PRAGMA foreign_keys = ON;`);

function ensureErpExtendedAndCommissionSchema(schema = 'main') {
  const q = (tbl) => `${schema}.${tbl}`;
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${q('stock_takes')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_no TEXT UNIQUE NOT NULL,
      take_date TEXT NOT NULL,
      warehouse_id INTEGER NULL,
      category TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('draft', 'approved', 'cancelled')) DEFAULT 'draft',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      approved_by INTEGER NULL,
      approved_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ${q('stock_take_items')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stock_take_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_code TEXT DEFAULT '',
      product_name TEXT NOT NULL,
      unit TEXT DEFAULT 'หน่วย',
      system_qty REAL DEFAULT 0,
      counted_qty REAL DEFAULT 0,
      variance_qty REAL DEFAULT 0,
      unit_cost REAL DEFAULT 0,
      note TEXT DEFAULT '',
      FOREIGN KEY (stock_take_id) REFERENCES stock_takes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${q('sales_returns')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_no TEXT UNIQUE NOT NULL,
      return_date TEXT NOT NULL,
      ref_doc_type TEXT DEFAULT '',
      ref_doc_id INTEGER NULL,
      ref_doc_no TEXT DEFAULT '',
      customer_name TEXT NOT NULL,
      reason TEXT DEFAULT '',
      total_amount REAL DEFAULT 0,
      cn_doc_id INTEGER NULL,
      cn_doc_no TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('completed', 'cancelled')) DEFAULT 'completed',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ${q('sales_return_items')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL,
      product_id INTEGER NULL,
      product_code TEXT DEFAULT '',
      description TEXT NOT NULL,
      qty REAL DEFAULT 1,
      unit TEXT DEFAULT 'หน่วย',
      unit_price REAL DEFAULT 0,
      line_total REAL DEFAULT 0,
      serial_no TEXT DEFAULT '',
      restock INTEGER DEFAULT 1,
      FOREIGN KEY (return_id) REFERENCES sales_returns(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ${q('rma_tickets')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rma_no TEXT UNIQUE NOT NULL,
      received_date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT DEFAULT '',
      product_id INTEGER NULL,
      product_name TEXT NOT NULL,
      serial_no TEXT DEFAULT '',
      warranty_status TEXT NOT NULL CHECK(warranty_status IN ('in_warranty', 'out_of_warranty')) DEFAULT 'in_warranty',
      issue_desc TEXT NOT NULL,
      vendor_name TEXT DEFAULT '',
      vendor_rma_no TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('received', 'diagnosing', 'sent_to_vendor', 'repaired', 'returned_to_customer', 'closed')) DEFAULT 'received',
      repair_cost REAL DEFAULT 0,
      resolution TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ${q('pdc_cheques')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cheque_no TEXT NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('in', 'out')) DEFAULT 'in',
      bank_name TEXT NOT NULL,
      branch TEXT DEFAULT '',
      cheque_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      party_name TEXT NOT NULL,
      doc_ref TEXT DEFAULT '',
      bank_account_id INTEGER NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'deposited', 'cleared', 'bounced', 'cancelled')) DEFAULT 'pending',
      cleared_date TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ${q('commission_rules')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      calc_base TEXT NOT NULL CHECK(calc_base IN ('gross_profit', 'net_sales')) DEFAULT 'gross_profit',
      rate_type TEXT NOT NULL CHECK(rate_type IN ('flat', 'tiered')) DEFAULT 'flat',
      flat_rate REAL NOT NULL DEFAULT 5,
      tiers_json TEXT NOT NULL DEFAULT '[{"min_pct":0,"max_pct":80,"rate":3},{"min_pct":80,"max_pct":100,"rate":5},{"min_pct":100,"max_pct":9999,"rate":8}]',
      min_margin_pct REAL NOT NULL DEFAULT 10,
      require_collection INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ${q('commission_targets')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_key TEXT NOT NULL,
      employee_id INTEGER NOT NULL,
      employee_name TEXT NOT NULL DEFAULT '',
      rule_id INTEGER NULL,
      target_amount REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      UNIQUE(period_key, employee_id)
    );

    CREATE TABLE IF NOT EXISTS ${q('commission_records')} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_key TEXT NOT NULL,
      employee_id INTEGER NULL,
      employee_name TEXT NOT NULL,
      doc_id INTEGER NOT NULL,
      doc_number TEXT NOT NULL,
      doc_date TEXT NOT NULL,
      customer_name TEXT DEFAULT '',
      rule_id INTEGER NULL,
      rule_name TEXT DEFAULT '',
      calc_base TEXT NOT NULL DEFAULT 'gross_profit',
      net_sales REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      gross_profit REAL NOT NULL DEFAULT 0,
      margin_percent REAL NOT NULL DEFAULT 0,
      collected_ratio REAL NOT NULL DEFAULT 0,
      applied_rate REAL NOT NULL DEFAULT 0,
      commission_amount REAL NOT NULL DEFAULT 0,
      payable_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('pending', 'eligible', 'approved', 'paid', 'ineligible')) DEFAULT 'pending',
      ineligible_reason TEXT DEFAULT '',
      pv_id INTEGER NULL,
      pv_number TEXT DEFAULT '',
      approved_by INTEGER NULL,
      approved_at TEXT DEFAULT '',
      paid_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      UNIQUE(period_key, doc_id, employee_name)
    );
  `);
}

function initDatabase() {
  if (WORKSPACE_DB_DIR) {
    ensurePrintLayoutColumn('sale');
    ensureSaleDocumentsEmployeeFkDropped('sale');
    ensureSaleScheduleSchema('sale');
    ensureMultiBranchSchema('sale');
    ensurePeriodicReportSchema('sale');
    ensureSalePartnersSchema('sale');
    ensureErpExtendedAndCommissionSchema('sale');
    seedDefaultEgpWatchlists();
    normalizeChartOfAccounts();
    return;
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'approver', 'staff', 'viewer', 'sales', 'project_site', 'purchase_store', 'finance_accounting')) DEFAULT 'staff',
      department TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      permissions_json TEXT DEFAULT '',
      passkey_user_id TEXT DEFAULT '',
      last_login_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS outgoing_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_number TEXT UNIQUE NOT NULL,
      doc_date TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'หนังสือราชการ',
      subject TEXT NOT NULL,
      recipient TEXT NOT NULL,
      sender_name TEXT DEFAULT '',
      reference_contract_id INTEGER NULL,
      status TEXT NOT NULL DEFAULT 'รอส่ง',
      notes TEXT DEFAULT '',
      file_path TEXT DEFAULT '',
      file_name TEXT DEFAULT '',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (reference_contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_no TEXT DEFAULT '',
      contract_no TEXT NOT NULL,
      contract_type TEXT NOT NULL DEFAULT 'ซื้อขาย',
      agency TEXT NOT NULL,
      title TEXT DEFAULT '',
      budget_year TEXT DEFAULT '',
      contract_value REAL DEFAULT 0,
      sign_date TEXT DEFAULT '',
      delivery_date TEXT DEFAULT '',
      end_date TEXT DEFAULT '',
      warranty_end_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ดำเนินการ',
      notes TEXT DEFAULT '',
      file_path TEXT DEFAULT '',
      file_name TEXT DEFAULT '',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outgoing_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      next_seq INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      detail TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS contract_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_id INTEGER NOT NULL,
      doc_type TEXT NOT NULL DEFAULT 'อื่นๆ',
      file_path TEXT NOT NULL,
      file_name TEXT NOT NULL,
      notes TEXT DEFAULT '',
      uploaded_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS contract_installments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_id INTEGER NOT NULL,
      installment_no INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      amount REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'รอดำเนินการ',
      paid_date TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      emp_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      position TEXT DEFAULT '',
      department TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      is_creator INTEGER DEFAULT 1,
      is_approver INTEGER DEFAULT 0,
      signature_data TEXT DEFAULT '',
      user_id INTEGER NULL,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS incoming_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_number TEXT UNIQUE NOT NULL,
      doc_date TEXT NOT NULL,
      received_date TEXT NOT NULL,
      sender_org TEXT NOT NULL,
      sender_doc_no TEXT DEFAULT '',
      subject TEXT NOT NULL,
      reference_contract_id INTEGER NULL,
      assigned_to TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'รับเข้า',
      notes TEXT DEFAULT '',
      file_path TEXT DEFAULT '',
      file_name TEXT DEFAULT '',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (reference_contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_code TEXT UNIQUE NOT NULL,
      sector TEXT NOT NULL CHECK(sector IN ('government', 'private')) DEFAULT 'government',
      org_type TEXT DEFAULT '',
      partner_role TEXT NOT NULL CHECK(partner_role IN ('customer', 'vendor', 'both', 'subcontractor', 'all')) DEFAULT 'customer',
      name TEXT NOT NULL,
      short_name TEXT DEFAULT '',
      tax_id TEXT DEFAULT '',
      branch_code TEXT DEFAULT 'สำนักงานใหญ่',
      dept_code TEXT DEFAULT '',
      address TEXT DEFAULT '',
      province TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      website TEXT DEFAULT '',
      credit_term_days INTEGER DEFAULT 30,
      payment_method TEXT DEFAULT '',
      bank_name TEXT DEFAULT '',
      bank_account_no TEXT DEFAULT '',
      bank_account_name TEXT DEFAULT '',
      contact_name TEXT DEFAULT '',
      contact_position TEXT DEFAULT '',
      contact_phone TEXT DEFAULT '',
      contact_email TEXT DEFAULT '',
      contact_line TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS partner_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      full_name TEXT NOT NULL,
      position TEXT DEFAULT '',
      department TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      line_id TEXT DEFAULT '',
      is_primary INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_outgoing_date ON outgoing_documents(doc_date);
    CREATE INDEX IF NOT EXISTS idx_incoming_date ON incoming_documents(received_date);
    CREATE INDEX IF NOT EXISTS idx_outgoing_status ON outgoing_documents(status);
    CREATE INDEX IF NOT EXISTS idx_contracts_agency ON contracts(agency);
    CREATE INDEX IF NOT EXISTS idx_contracts_type ON contracts(contract_type);
    CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);
    CREATE INDEX IF NOT EXISTS idx_contracts_year ON contracts(budget_year);
    CREATE INDEX IF NOT EXISTS idx_attachments_contract ON contract_attachments(contract_id);
    CREATE INDEX IF NOT EXISTS idx_installments_contract ON contract_installments(contract_id);
    CREATE INDEX IF NOT EXISTS idx_partners_sector ON partners(sector);
    CREATE INDEX IF NOT EXISTS idx_partners_role ON partners(partner_role);
    CREATE INDEX IF NOT EXISTS idx_partners_name ON partners(name);
    CREATE INDEX IF NOT EXISTS idx_partners_tax ON partners(tax_id);
    CREATE INDEX IF NOT EXISTS idx_partner_contacts_pid ON partner_contacts(partner_id);
  `);

  // Safe migrations for structured Thai address columns on partners
  const existingPartnerCols = new Set(
    db.prepare(`PRAGMA table_info(partners)`).all().map((c) => c.name)
  );
  const newPartnerCols = [
    ['address_line', "TEXT DEFAULT ''"],
    ['address_no', "TEXT DEFAULT ''"],
    ['address_building', "TEXT DEFAULT ''"],
    ['address_moo', "TEXT DEFAULT ''"],
    ['address_soi', "TEXT DEFAULT ''"],
    ['address_road', "TEXT DEFAULT ''"],
    ['address_subdistrict', "TEXT DEFAULT ''"],
    ['address_district', "TEXT DEFAULT ''"],
    ['postal_code', "TEXT DEFAULT ''"],
    ['name_en', "TEXT DEFAULT ''"],
    ['dbd_status', "TEXT DEFAULT ''"],
    ['register_date', "TEXT DEFAULT ''"],
    ['register_capital', 'REAL DEFAULT NULL'],
    ['paid_up_capital', 'REAL DEFAULT NULL'],
    ['tsic_code', "TEXT DEFAULT ''"],
    ['business_objective', "TEXT DEFAULT ''"],
    ['dbd_synced_at', "TEXT DEFAULT ''"]
  ];
  for (const [col, def] of newPartnerCols) {
    if (!existingPartnerCols.has(col)) {
      db.exec(`ALTER TABLE partners ADD COLUMN ${col} ${def};`);
    }
  }

  // Safe migrations for new contract columns on existing databases
  const existingCols = new Set(
    db.prepare(`PRAGMA table_info(contracts)`).all().map((c) => c.name)
  );
  const newContractCols = [
    ['guarantee_type', "TEXT DEFAULT 'ไม่มี'"],
    ['guarantee_amount', 'REAL DEFAULT 0'],
    ['guarantee_book_no', "TEXT DEFAULT ''"],
    ['guarantee_no', "TEXT DEFAULT ''"],
    ['guarantee_bank', "TEXT DEFAULT ''"],
    ['guarantee_status', "TEXT DEFAULT 'ไม่มี'"],
    ['guarantee_return_date', "TEXT DEFAULT ''"],
    ['actual_delivery_date', "TEXT DEFAULT ''"],
    ['inspection_date', "TEXT DEFAULT ''"],
    ['payment_status', "TEXT DEFAULT 'ยังไม่วางบิล'"],
    ['penalty_rate', 'REAL DEFAULT 0'],
    ['total_installments', 'INTEGER DEFAULT 1'],
    ['responsible_person', "TEXT DEFAULT ''"],
    ['contact_name', "TEXT DEFAULT ''"],
    ['contact_phone', "TEXT DEFAULT ''"],
    ['file_hash', "TEXT DEFAULT ''"],
    ['needs_review', 'INTEGER DEFAULT 0'],
    ['page_count', 'INTEGER DEFAULT 0'],
    ['doc_sections_json', "TEXT DEFAULT ''"],
    ['ocr_status', "TEXT DEFAULT ''"],
    ['checklist_json', "TEXT DEFAULT ''"],
    ['completeness_status', "TEXT DEFAULT ''"],
    ['ocr_text', "TEXT DEFAULT ''"],
    ['partner_id', 'INTEGER NULL REFERENCES partners(id) ON DELETE SET NULL']
  ];
  for (const [col, def] of newContractCols) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE contracts ADD COLUMN ${col} ${def};`);
    }
  }

  // Partner aliases (e.g. misspellings merged into one canonical partner) + automatic contract→partner link
  db.exec(`
    CREATE TABLE IF NOT EXISTS partner_aliases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      alias TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_aliases_alias ON partner_aliases(alias);
    CREATE INDEX IF NOT EXISTS idx_contracts_partner ON contracts(partner_id);
  `);
  // Recreated on every start so that changes to the matching rule are always applied.
  db.exec(`
    DROP TRIGGER IF EXISTS trg_contracts_link_partner_ins;
    DROP TRIGGER IF EXISTS trg_contracts_link_partner_upd;
    CREATE TRIGGER trg_contracts_link_partner_ins AFTER INSERT ON contracts
    WHEN NEW.partner_id IS NULL
    BEGIN
      UPDATE contracts SET partner_id = ${partnerMatchSql('NEW.agency')} WHERE id = NEW.id;
    END;
    CREATE TRIGGER trg_contracts_link_partner_upd AFTER UPDATE OF agency ON contracts
    WHEN OLD.agency IS NOT NEW.agency AND (NEW.partner_id IS NULL OR NEW.partner_id = OLD.partner_id)
    BEGIN
      UPDATE contracts SET partner_id = ${partnerMatchSql('NEW.agency')} WHERE id = NEW.id;
    END;
  `);
  relinkContractsToPartners();

  // Auto-tag existing contracts that mention "ค้ำเงินสด" in agency or filename
  db.exec(`
    UPDATE contracts
    SET guarantee_type = 'เงินสด', guarantee_status = 'วางค้ำอยู่'
    WHERE (guarantee_type IS NULL OR guarantee_type = '' OR guarantee_type = 'ไม่มี')
      AND (agency LIKE '%ค้ำเงินสด%' OR file_name LIKE '%ค้ำเงินสด%');
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS contract_embeddings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_id INTEGER NOT NULL,
      source_type TEXT DEFAULT 'metadata',
      chunk_text TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      model TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_contract_embeddings_cid ON contract_embeddings(contract_id);
  `);

  // Safe migrations for outgoing_documents (body_content, creator/approver, digital approval)
  const existingOutgoingCols = new Set(
    db.prepare(`PRAGMA table_info(outgoing_documents)`).all().map((c) => c.name)
  );
  const newOutgoingCols = [
    ['body_content', "TEXT DEFAULT ''"],
    ['attachments_text', "TEXT DEFAULT ''"],
    ['creator_employee_id', 'INTEGER NULL'],
    ['approver_employee_id', 'INTEGER NULL'],
    ['approval_status', "TEXT DEFAULT 'รออนุมัติ'"],
    ['approved_at', "TEXT DEFAULT ''"],
    ['approved_by_user_id', 'INTEGER NULL'],
    ['signed_signature_snapshot', "TEXT DEFAULT ''"],
    ['approval_hash', "TEXT DEFAULT ''"],
    ['void_reason', "TEXT DEFAULT ''"],
    ['voided_at', "TEXT DEFAULT ''"],
    ['voided_by', 'INTEGER NULL'],
    ['approved_ip', "TEXT DEFAULT ''"],
    ['approved_user_agent', "TEXT DEFAULT ''"],
    ['reference_incoming_id', 'INTEGER NULL'],
    ['approval_requested_at', "TEXT DEFAULT ''"],
    ['approval_requested_by', 'INTEGER NULL'],
    ['rejection_reason', "TEXT DEFAULT ''"],
    ['approval_auth_method', "TEXT DEFAULT ''"],
    ['partner_id', 'INTEGER NULL REFERENCES partners(id) ON DELETE SET NULL']
  ];
  for (const [col, def] of newOutgoingCols) {
    if (!existingOutgoingCols.has(col)) {
      db.exec(`ALTER TABLE outgoing_documents ADD COLUMN ${col} ${def};`);
    }
  }

  // Safe migrations for incoming_documents (partner_id)
  const existingIncomingCols = new Set(
    db.prepare(`PRAGMA table_info(incoming_documents)`).all().map((c) => c.name)
  );
  if (!existingIncomingCols.has('partner_id')) {
    db.exec(`ALTER TABLE incoming_documents ADD COLUMN partner_id INTEGER NULL REFERENCES partners(id) ON DELETE SET NULL;`);
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_outgoing_partner ON outgoing_documents(partner_id);
    CREATE INDEX IF NOT EXISTS idx_incoming_partner ON incoming_documents(partner_id);
  `);
  relinkDocumentsToPartners();

  // Safe migrations: users columns, 4-role CHECK constraint, passkey_user_id, approval_pin_hash
  const userCols = new Set(db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name));
  if (!userCols.has('must_change_password')) {
    db.exec(`ALTER TABLE users ADD COLUMN must_change_password INTEGER DEFAULT 0;`);
  }
  if (!userCols.has('approval_pin_hash')) {
    db.exec(`ALTER TABLE users ADD COLUMN approval_pin_hash TEXT DEFAULT '';`);
  }
  if (!userCols.has('token_version')) {
    db.exec(`ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!userCols.has('permissions_json')) {
    db.exec(`ALTER TABLE users ADD COLUMN permissions_json TEXT DEFAULT '';`);
  }
  if (!userCols.has('passkey_user_id')) {
    db.exec(`ALTER TABLE users ADD COLUMN passkey_user_id TEXT DEFAULT '';`);
  }
  if (!userCols.has('last_login_at')) {
    db.exec(`ALTER TABLE users ADD COLUMN last_login_at TEXT DEFAULT '';`);
  }

  // Expand CHECK(role) on users to allow 5 ERP roles + legacy roles
  const usersTableMeta = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`).get();
  if (
    usersTableMeta?.sql &&
    (!usersTableMeta.sql.includes("'approver'") ||
      !usersTableMeta.sql.includes("'viewer'") ||
      !usersTableMeta.sql.includes("'sales'"))
  ) {
    db.exec(`PRAGMA foreign_keys = OFF;`);
    try {
      db.exec(`
        BEGIN;
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          full_name TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'approver', 'staff', 'viewer', 'sales', 'project_site', 'purchase_store', 'finance_accounting')) DEFAULT 'staff',
          department TEXT DEFAULT '',
          is_active INTEGER DEFAULT 1,
          must_change_password INTEGER DEFAULT 0,
          approval_pin_hash TEXT DEFAULT '',
          token_version INTEGER NOT NULL DEFAULT 0,
          permissions_json TEXT DEFAULT '',
          passkey_user_id TEXT DEFAULT '',
          last_login_at TEXT DEFAULT '',
          created_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO users_new (
          id, username, password_hash, full_name, role, department, is_active,
          must_change_password, approval_pin_hash, token_version,
          permissions_json, passkey_user_id, last_login_at, created_at
        )
        SELECT
          id, username, password_hash, full_name, role, department, is_active,
          COALESCE(must_change_password, 0), COALESCE(approval_pin_hash, ''), COALESCE(token_version, 0),
          COALESCE(permissions_json, ''), COALESCE(passkey_user_id, ''), COALESCE(last_login_at, ''), created_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        COMMIT;
      `);
    } catch (err) {
      try { db.exec(`ROLLBACK;`); } catch {}
      throw err;
    } finally {
      db.exec(`PRAGMA foreign_keys = ON;`);
    }
  }

  // Any change to credentials / role / active flag / permissions invalidates every JWT issued before it.
  // Re-create cleanly so permission changes also revoke active sessions immediately.
  db.exec(`DROP TRIGGER IF EXISTS trg_users_revoke_tokens;`);
  db.exec(`
    CREATE TRIGGER trg_users_revoke_tokens
    AFTER UPDATE OF password_hash, is_active, role, permissions_json ON users
    WHEN OLD.password_hash IS NOT NEW.password_hash
      OR OLD.is_active IS NOT NEW.is_active
      OR OLD.role IS NOT NEW.role
      OR OLD.permissions_json IS NOT NEW.permissions_json
    BEGIN
      UPDATE users SET token_version = token_version + 1 WHERE id = NEW.id;
    END;
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS user_passkeys (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      public_key TEXT NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      device_type TEXT DEFAULT 'singleDevice',
      backed_up INTEGER DEFAULT 0,
      transports_json TEXT DEFAULT '[]',
      aaguid TEXT DEFAULT '',
      name TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      last_used_at INTEGER DEFAULT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_user_passkeys_uid ON user_passkeys(user_id);

    CREATE TABLE IF NOT EXISTS user_auth_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      card_type TEXT NOT NULL CHECK(card_type IN ('nfc', 'thai_id')),
      card_hash TEXT NOT NULL UNIQUE,
      card_label TEXT DEFAULT '',
      last4_masked TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      last_used_at TEXT DEFAULT '',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_user_auth_cards_uid ON user_auth_cards(user_id);
  `);
  const empCols = new Set(db.prepare(`PRAGMA table_info(employees)`).all().map((c) => c.name));
  if (!empCols.has('user_id')) {
    db.exec(`ALTER TABLE employees ADD COLUMN user_id INTEGER NULL;`);
  }

  // Safe migrations: activity_logs client_ip & user_agent for e-signature evidence
  const logCols = new Set(db.prepare(`PRAGMA table_info(activity_logs)`).all().map((c) => c.name));
  if (!logCols.has('client_ip')) {
    db.exec(`ALTER TABLE activity_logs ADD COLUMN client_ip TEXT DEFAULT '';`);
  }
  if (!logCols.has('user_agent')) {
    db.exec(`ALTER TABLE activity_logs ADD COLUMN user_agent TEXT DEFAULT '';`);
  }

  // Seed default employees (1 creator + 1 authorized signatory) if empty
  const empCount = db.prepare(`SELECT COUNT(*) AS cnt FROM employees`).get().cnt;
  if (empCount === 0) {
    const insertEmp = db.prepare(
      `INSERT INTO employees (emp_code, full_name, position, department, is_creator, is_approver) VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertEmp.run('EMP-001', 'เจ้าหน้าที่ธุรการและสัญญา', 'เจ้าหน้าที่เอกสาร', 'ฝ่ายธุรการและสัญญา', 1, 0);
    insertEmp.run('EMP-002', 'ผู้มีอำนาจลงนาม (หุ้นส่วนผู้จัดการ)', 'หุ้นส่วนผู้จัดการ', 'ฝ่ายบริหาร', 1, 1);
  }

  // Seed default settings
  const defaultSettings = [
    ['outgoing_prefix', 'PPIT'],
    ['outgoing_code_separator', ''],
    ['alert_days_before', '30'],
    ['company_name', 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที'],
    ['company_address', ''],
    ['company_address_line', ''],
    ['company_address_no', ''],
    ['company_address_building', ''],
    ['company_address_moo', ''],
    ['company_address_soi', ''],
    ['company_address_road', ''],
    ['company_address_subdistrict', ''],
    ['company_address_district', ''],
    ['company_address_province', ''],
    ['company_address_postal_code', ''],
    ['company_phone', ''],
    ['company_email', ''],
    ['company_tax_id', ''],
    ['company_logo', ''],
    ['company_stamp', ''],
    ['doc_form_config', ''],
    ['webauthn_rp_id', ''],
    ['approval_require_mfa', 'optional'],
    ['app_public_url', 'https://183.89.207.216:3443'],
    ['company_branch', 'สำนักงานใหญ่'],
    ['company_bank_name', ''],
    ['company_bank_branch', ''],
    ['company_bank_account_no', ''],
    ['company_bank_account_name', ''],
    ['company_promptpay_id', ''],
    ['company_bank_accounts', '[]'],
    ['sale_prefix', 'PPIT'],
    ['sale_default_qt_terms', 'ยืนราคา 30 วัน นับจากวันที่เสนอราคา\nกำหนดส่งมอบภายใน 30 วันหลังได้รับใบสั่งซื้อ/สัญญา'],
    ['sale_default_iv_terms', 'กรุณาชำระเงินภายในกำหนด หากชำระเงินแล้วโปรดส่งหลักฐานการโอนเงินพร้อมหนังสือรับรองหัก ณ ที่จ่าย (ถ้ามี)']
  ];
  const insertSetting = db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`);
  for (const [key, value] of defaultSettings) {
    insertSetting.run(key, value);
  }

  // Seed default outgoing categories with 2-letter English sub-codes
  const catCount = db.prepare(`SELECT COUNT(*) AS cnt FROM outgoing_categories`).get().cnt;
  if (catCount === 0) {
    const defaultCategories = [
      ['OF', 'หนังสือราชการ / หนังสือนำส่งทั่วไป'],
      ['QT', 'หนังสือนำส่งใบเสนอราคา / สืบราคา'],
      ['DL', 'หนังสือขอส่งมอบงาน'],
      ['WR', 'หนังสือคืนหลักประกันสัญญา'],
      ['AP', 'หนังสือขออนุมัติ (เปลี่ยนรุ่นสินค้า / เทียบเท่าสเปก / อนุมัติแบบ)'],
      ['IV', 'หนังสือนำส่งใบวางบิล / ใบแจ้งหนี้ / ขอเบิกจ่าย'],
      ['MA', 'หนังสือแจ้งเข้าบำรุงรักษา (PM) / รับประกันบริการ'],
      ['XT', 'หนังสือขอขยายระยะเวลาสัญญา'],
      ['AT', 'หนังสือมอบอำนาจ / หนังสือรับรองบุคลากร'],
      ['TR', 'หนังสือแจ้งกำหนดการฝึกอบรม'],
      ['WC', 'หนังสือรับรองการรับประกันสินค้า'],
      ['EX', 'หนังสือชี้แจง'],
      ['SV', 'หนังสือขอเข้าพื้นที่เพื่อสำรวจหน้างาน'],
      ['IM', 'หนังสือขอเข้าพื้นที่เพื่อติดตั้ง'],
      ['NT', 'หนังสือขอผ่อนผันงด/ลดค่าปรับตามสัญญา']
    ];
    const insertCat = db.prepare(`INSERT OR IGNORE INTO outgoing_categories (code, name, next_seq) VALUES (?, ?, 1)`);
    for (const [code, name] of defaultCategories) {
      insertCat.run(code, name);
    }
  }

  // Seed default admin & staff users if users table is empty
  const userCount = db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get().cnt;
  if (userCount === 0) {
    const adminHash = bcrypt.hashSync('admin1234', 10);
    const staffHash = bcrypt.hashSync('staff1234', 10);
    const insertUser = db.prepare(
      `INSERT INTO users (username, password_hash, full_name, role, department) VALUES (?, ?, ?, ?, ?)`
    );
    insertUser.run('admin', adminHash, 'ผู้ดูแลระบบ (Admin)', 'admin', 'ฝ่ายบริหาร');
    insertUser.run('staff', staffHash, 'เจ้าหน้าที่ธุรการ', 'staff', 'ฝ่ายเอกสารและสัญญา');
  }

  // Force a password change for any account still using the shipped default password
  for (const [uname, defaultPwd] of [['admin', 'admin1234'], ['staff', 'staff1234']]) {
    const row = db.prepare(`SELECT id, password_hash FROM users WHERE username = ?`).get(uname);
    if (row && bcrypt.compareSync(defaultPwd, row.password_hash)) {
      db.prepare(`UPDATE users SET must_change_password = 1 WHERE id = ?`).run(row.id);
    }
  }

  // Backfill unpadded Base64URL passkey_user_id for WebAuthn / Passkey accounts
  const missingPasskeyUsers = db
    .prepare(`SELECT id FROM users WHERE passkey_user_id IS NULL OR passkey_user_id = ''`)
    .all();
  if (missingPasskeyUsers.length > 0) {
    const assignUid = db.prepare(`UPDATE users SET passkey_user_id = ? WHERE id = ?`);
    for (const u of missingPasskeyUsers) {
      assignUid.run(crypto.randomBytes(32).toString('base64url'), u.id);
    }
  }

  // Auto-seed partners from existing contracts if partners table is empty
  const partnerCount = db.prepare(`SELECT COUNT(*) AS cnt FROM partners`).get().cnt;
  if (partnerCount === 0) {
    syncPartnersFromContracts(null);
  }

  // PPIT Sale Phase 1: Product catalog, Sale documents, Line items, and Payments
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_code TEXT NOT NULL DEFAULT '',
      sku TEXT DEFAULT '',
      item_type TEXT NOT NULL CHECK(item_type IN ('product', 'service', 'bundle')) DEFAULT 'product',
      category TEXT DEFAULT '',
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      unit TEXT DEFAULT 'หน่วย',
      cost_price REAL DEFAULT 0,
      sale_price REAL DEFAULT 0,
      vat_mode TEXT NOT NULL CHECK(vat_mode IN ('vat7', 'exempt')) DEFAULT 'vat7',
      default_wht_rate REAL DEFAULT 0,
      barcode TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_type TEXT NOT NULL CHECK(doc_type IN ('QT', 'SO', 'DO', 'BL', 'IV', 'TX', 'RC', 'CN', 'DN')),
      doc_number TEXT UNIQUE NOT NULL,
      doc_date TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      credit_days INTEGER DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'ร่าง',
      partner_id INTEGER NULL,
      customer_name TEXT NOT NULL,
      customer_tax_id TEXT DEFAULT '',
      customer_branch TEXT DEFAULT 'สำนักงานใหญ่',
      customer_address TEXT DEFAULT '',
      customer_contact TEXT DEFAULT '',
      customer_phone TEXT DEFAULT '',
      customer_email TEXT DEFAULT '',
      contract_id INTEGER NULL,
      installment_id INTEGER NULL,
      source_doc_id INTEGER NULL,
      reference_no TEXT DEFAULT '',
      subject TEXT DEFAULT '',
      vat_mode TEXT NOT NULL CHECK(vat_mode IN ('exclusive', 'inclusive', 'none')) DEFAULT 'exclusive',
      vat_rate REAL DEFAULT 7,
      subtotal REAL DEFAULT 0,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('amount', 'percent')) DEFAULT 'amount',
      discount_value REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      after_discount REAL DEFAULT 0,
      price_before_vat REAL DEFAULT 0,
      vat_amount REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      wht_rate REAL DEFAULT 0,
      wht_amount REAL DEFAULT 0,
      retention_rate REAL DEFAULT 0,
      retention_amount REAL DEFAULT 0,
      penalty_amount REAL DEFAULT 0,
      net_receivable REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      balance_due REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      gross_profit REAL DEFAULT 0,
      margin_percent REAL DEFAULT 0,
      salesperson_id INTEGER NULL,
      approver_id INTEGER NULL,
      approved_at TEXT DEFAULT '',
      approved_by_user_id INTEGER NULL,
      signed_signature_snapshot TEXT DEFAULT '',
      verify_hash TEXT DEFAULT '',
      terms_text TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      internal_notes TEXT DEFAULT '',
      reason_text TEXT DEFAULT '',
      voided_at TEXT DEFAULT '',
      voided_by INTEGER NULL,
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (installment_id) REFERENCES contract_installments(id) ON DELETE SET NULL,
      FOREIGN KEY (source_doc_id) REFERENCES sale_documents(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_document_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL DEFAULT 1,
      product_id INTEGER NULL,
      sku TEXT DEFAULT '',
      item_name TEXT NOT NULL,
      description TEXT DEFAULT '',
      qty REAL NOT NULL DEFAULT 1,
      unit TEXT DEFAULT 'หน่วย',
      unit_price REAL NOT NULL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      cost_unit REAL DEFAULT 0,
      cost_total REAL DEFAULT 0,
      is_vat_exempt INTEGER DEFAULT 0,
      FOREIGN KEY (doc_id) REFERENCES sale_documents(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_document_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      seq_no INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      percent REAL DEFAULT 0,
      amount REAL NOT NULL DEFAULT 0,
      wht_rate REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'billed', 'paid')),
      billed_doc_id INTEGER NULL,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (doc_id) REFERENCES sale_documents(id) ON DELETE CASCADE,
      FOREIGN KEY (billed_doc_id) REFERENCES sale_documents(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      receipt_doc_id INTEGER NULL,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      wht_deducted REAL DEFAULT 0,
      wht_cert_no TEXT DEFAULT '',
      retention_deducted REAL DEFAULT 0,
      penalty_deducted REAL DEFAULT 0,
      payment_method TEXT DEFAULT 'โอนเงินธนาคาร',
      bank_name TEXT DEFAULT '',
      reference_no TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (doc_id) REFERENCES sale_documents(id) ON DELETE CASCADE,
      FOREIGN KEY (receipt_doc_id) REFERENCES sale_documents(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_type ON products(item_type);
    CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_type ON sale_documents(doc_type);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_status ON sale_documents(status);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_date ON sale_documents(doc_date);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_due ON sale_documents(due_date);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_partner ON sale_documents(partner_id);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_contract ON sale_documents(contract_id);
    CREATE INDEX IF NOT EXISTS idx_sale_docs_source ON sale_documents(source_doc_id);
    CREATE INDEX IF NOT EXISTS idx_sale_items_doc ON sale_document_items(doc_id);
    CREATE INDEX IF NOT EXISTS idx_sale_payments_doc ON sale_payments(doc_id);
  `);

  // Phase 1.5 Product Upgrades: safe column migrations
  const existingProductCols = new Set(
    db.prepare(`PRAGMA table_info(products)`).all().map((c) => c.name)
  );
  const newProductCols = [
    ['product_code', "TEXT DEFAULT ''"],
    ['brand', "TEXT DEFAULT ''"],
    ['model', "TEXT DEFAULT ''"],
    ['part_number', "TEXT DEFAULT ''"],
    ['sub_category', "TEXT DEFAULT ''"],
    ['tags', "TEXT DEFAULT ''"],
    ['gov_ref_code', "TEXT DEFAULT ''"],
    ['gov_ref_price', 'REAL DEFAULT 0'],
    ['gov_price', 'REAL DEFAULT 0'],
    ['wholesale_price', 'REAL DEFAULT 0'],
    ['last_cost_price', 'REAL DEFAULT 0'],
    ['warranty_months', 'INTEGER DEFAULT 12'],
    ['warranty_terms', "TEXT DEFAULT ''"],
    ['track_serial', 'INTEGER DEFAULT 0'],
    ['track_stock', 'INTEGER DEFAULT 0'],
    ['stock_qty', 'REAL DEFAULT 0'],
    ['min_stock_qty', 'REAL DEFAULT 0'],
    ['warehouse_location', "TEXT DEFAULT ''"],
    ['image_data', "TEXT DEFAULT ''"],
    ['spec_file_path', "TEXT DEFAULT ''"],
    ['spec_file_name', "TEXT DEFAULT ''"],
    ['revenue_account_code', "TEXT DEFAULT '4101'"],
    ['expense_account_code', "TEXT DEFAULT '5101'"]
  ];
  for (const [col, def] of newProductCols) {
    if (!existingProductCols.has(col)) {
      db.exec(`ALTER TABLE products ADD COLUMN ${col} ${def};`);
    }
  }

  // Safe one-time rebuild of products table if old schema enforced `sku TEXT UNIQUE NOT NULL`
  const prodSchemaRow = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'`).get();
  if (prodSchemaRow && /sku\s+TEXT\s+UNIQUE\s+NOT\s+NULL/i.test(prodSchemaRow.sql)) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      withImmediateTx(() => {
        db.exec(`
          CREATE TABLE products_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_code TEXT NOT NULL DEFAULT '',
            sku TEXT DEFAULT '',
            item_type TEXT NOT NULL CHECK(item_type IN ('product', 'service', 'bundle')) DEFAULT 'product',
            category TEXT DEFAULT '',
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            unit TEXT DEFAULT 'หน่วย',
            cost_price REAL DEFAULT 0,
            sale_price REAL DEFAULT 0,
            vat_mode TEXT NOT NULL CHECK(vat_mode IN ('vat7', 'exempt')) DEFAULT 'vat7',
            default_wht_rate REAL DEFAULT 0,
            barcode TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            is_active INTEGER DEFAULT 1,
            created_by INTEGER,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime')),
            brand TEXT DEFAULT '',
            model TEXT DEFAULT '',
            part_number TEXT DEFAULT '',
            sub_category TEXT DEFAULT '',
            tags TEXT DEFAULT '',
            gov_ref_code TEXT DEFAULT '',
            gov_ref_price REAL DEFAULT 0,
            gov_price REAL DEFAULT 0,
            wholesale_price REAL DEFAULT 0,
            last_cost_price REAL DEFAULT 0,
            warranty_months INTEGER DEFAULT 12,
            warranty_terms TEXT DEFAULT '',
            track_serial INTEGER DEFAULT 0,
            track_stock INTEGER DEFAULT 0,
            stock_qty REAL DEFAULT 0,
            min_stock_qty REAL DEFAULT 0,
            warehouse_location TEXT DEFAULT '',
            image_data TEXT DEFAULT '',
            spec_file_path TEXT DEFAULT '',
            spec_file_name TEXT DEFAULT '',
            revenue_account_code TEXT DEFAULT '4101',
            expense_account_code TEXT DEFAULT '5101',
            FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
          );
        `);
        const newCols = new Set(db.prepare(`PRAGMA table_info(products_new)`).all().map((c) => c.name));
        const oldCols = db.prepare(`PRAGMA table_info(products)`).all().map((c) => c.name).filter((c) => newCols.has(c));
        const colList = oldCols.join(', ');
        db.exec(`INSERT INTO products_new (${colList}) SELECT ${colList} FROM products;`);
        db.exec(`DROP TABLE products; ALTER TABLE products_new RENAME TO products;`);
        db.exec(`
          CREATE INDEX IF NOT EXISTS idx_products_type ON products(item_type);
          CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
          CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
          CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Backfill product_code for legacy rows & create partial unique indexes
  const missingCodeRows = db
    .prepare(`SELECT id, sku, item_type FROM products WHERE TRIM(COALESCE(product_code, '')) = '' ORDER BY id ASC`)
    .all();
  if (missingCodeRows.length > 0) {
    withImmediateTx(() => {
      const remaining = [];
      for (const r of missingCodeRows) {
        const s = String(r.sku || '').trim().toUpperCase();
        if (/^(PRD|SRV|BND)-\d+$/.test(s)) {
          db.prepare(`UPDATE products SET product_code = ?, sku = '' WHERE id = ?`).run(s, r.id);
        } else {
          remaining.push(r);
        }
      }
      for (const r of remaining) {
        const nextCode = generateNextProductCode(r.item_type || 'product');
        db.prepare(`UPDATE products SET product_code = ? WHERE id = ?`).run(nextCode, r.id);
      }
    });
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_code_unique ON products(UPPER(product_code)) WHERE TRIM(COALESCE(product_code,'')) != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku_unique ON products(UPPER(sku)) WHERE TRIM(COALESCE(sku,'')) != '';
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS product_vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      partner_id INTEGER NOT NULL,
      vendor_sku TEXT DEFAULT '',
      cost_price REAL DEFAULT 0,
      lead_time_days INTEGER DEFAULT 3,
      is_preferred INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS product_bundle_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bundle_product_id INTEGER NOT NULL,
      child_product_id INTEGER NOT NULL,
      qty REAL NOT NULL DEFAULT 1,
      notes TEXT DEFAULT '',
      FOREIGN KEY (bundle_product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (child_product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS product_stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      movement_type TEXT NOT NULL CHECK(movement_type IN ('IN', 'OUT', 'ADJUST')),
      qty_change REAL NOT NULL,
      balance_after REAL NOT NULL DEFAULT 0,
      unit_cost REAL DEFAULT 0,
      ref_doc_type TEXT DEFAULT '',
      ref_doc_no TEXT DEFAULT '',
      contract_id INTEGER NULL,
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS product_price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      old_cost REAL DEFAULT 0,
      new_cost REAL DEFAULT 0,
      old_sale REAL DEFAULT 0,
      new_sale REAL DEFAULT 0,
      old_gov REAL DEFAULT 0,
      new_gov REAL DEFAULT 0,
      changed_by INTEGER NULL,
      changed_at TEXT DEFAULT (datetime('now', 'localtime')),
      note TEXT DEFAULT '',
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    -- Phase 2: Purchasing, Expenses & Thai Tax
    CREATE TABLE IF NOT EXISTS purchase_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_type TEXT NOT NULL CHECK(doc_type IN ('PR', 'PO', 'WO', 'EXP', 'AP', 'EXP_CN')),
      doc_number TEXT UNIQUE NOT NULL,
      doc_date TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      tax_invoice_no TEXT DEFAULT '',
      tax_invoice_date TEXT DEFAULT '',
      tax_period TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ร่าง',
      partner_id INTEGER NULL,
      vendor_name TEXT NOT NULL,
      vendor_tax_id TEXT DEFAULT '',
      vendor_branch TEXT DEFAULT 'สำนักงานใหญ่',
      vendor_address TEXT DEFAULT '',
      contract_id INTEGER NULL,
      source_po_id INTEGER NULL,
      expense_category TEXT DEFAULT '',
      account_code TEXT DEFAULT '5101',
      subject TEXT DEFAULT '',
      vat_mode TEXT NOT NULL CHECK(vat_mode IN ('exclusive', 'inclusive', 'none')) DEFAULT 'exclusive',
      vat_rate REAL DEFAULT 7,
      subtotal REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      price_before_vat REAL DEFAULT 0,
      vat_amount REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      wht_form_type TEXT DEFAULT '',
      wht_income_type TEXT DEFAULT '',
      wht_rate REAL DEFAULT 0,
      wht_amount REAL DEFAULT 0,
      net_payable REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      balance_due REAL DEFAULT 0,
      payment_date TEXT DEFAULT '',
      payment_method TEXT DEFAULT '',
      bank_name TEXT DEFAULT '',
      payment_ref TEXT DEFAULT '',
      wht_cert_no TEXT DEFAULT '',
      attachment_path TEXT DEFAULT '',
      attachment_name TEXT DEFAULT '',
      ai_extracted_json TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      reason_text TEXT DEFAULT '',
      voided_at TEXT DEFAULT '',
      voided_by INTEGER NULL,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (source_po_id) REFERENCES purchase_documents(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_document_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL DEFAULT 1,
      product_id INTEGER NULL,
      sku TEXT DEFAULT '',
      item_name TEXT NOT NULL,
      description TEXT DEFAULT '',
      qty REAL NOT NULL DEFAULT 1,
      unit TEXT DEFAULT 'หน่วย',
      unit_price REAL NOT NULL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      is_vat_exempt INTEGER DEFAULT 0,
      received_qty REAL DEFAULT 0,
      FOREIGN KEY (doc_id) REFERENCES purchase_documents(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    -- Phase 5: Goods Receipts (GR), Warehouse Stock & Serial Numbers
    CREATE TABLE IF NOT EXISTS goods_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gr_number TEXT UNIQUE NOT NULL,
      gr_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'รับเข้าแล้ว',
      purchase_doc_id INTEGER NULL,
      partner_id INTEGER NULL,
      vendor_name TEXT DEFAULT '',
      contract_id INTEGER NULL,
      delivery_note_no TEXT DEFAULT '',
      warehouse_location TEXT DEFAULT '',
      total_qty REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      void_reason TEXT DEFAULT '',
      voided_at TEXT DEFAULT '',
      voided_by INTEGER NULL,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (purchase_doc_id) REFERENCES purchase_documents(id) ON DELETE SET NULL,
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS goods_receipt_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gr_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL DEFAULT 1,
      po_item_id INTEGER NULL,
      product_id INTEGER NULL,
      sku TEXT DEFAULT '',
      item_name TEXT NOT NULL,
      qty_ordered REAL DEFAULT 0,
      qty_received REAL NOT NULL DEFAULT 0,
      unit TEXT DEFAULT 'หน่วย',
      unit_cost REAL DEFAULT 0,
      line_cost REAL DEFAULT 0,
      warehouse_location TEXT DEFAULT '',
      serial_numbers TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      FOREIGN KEY (gr_id) REFERENCES goods_receipts(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS product_serials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      serial_no TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_stock',
      gr_id INTEGER NULL,
      gr_number TEXT DEFAULT '',
      received_date TEXT DEFAULT '',
      unit_cost REAL DEFAULT 0,
      warranty_months INTEGER DEFAULT 12,
      warranty_expiry TEXT DEFAULT '',
      warehouse_location TEXT DEFAULT '',
      issued_date TEXT DEFAULT '',
      issued_ref TEXT DEFAULT '',
      contract_id INTEGER NULL,
      partner_id INTEGER NULL,
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (gr_id) REFERENCES goods_receipts(id) ON DELETE SET NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_gr_date ON goods_receipts(gr_date);
    CREATE INDEX IF NOT EXISTS idx_gr_po ON goods_receipts(purchase_doc_id);
    CREATE INDEX IF NOT EXISTS idx_gr_status ON goods_receipts(status);
    CREATE INDEX IF NOT EXISTS idx_gr_items_gr ON goods_receipt_items(gr_id);
    CREATE INDEX IF NOT EXISTS idx_serials_product ON product_serials(product_id);
    CREATE INDEX IF NOT EXISTS idx_serials_no ON product_serials(serial_no);
    CREATE INDEX IF NOT EXISTS idx_serials_status ON product_serials(status);

    -- Phase 5+: Delivery Orders (DO)
    CREATE TABLE IF NOT EXISTS delivery_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      do_number TEXT UNIQUE NOT NULL,
      do_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ส่งมอบแล้ว',
      sale_doc_id INTEGER NULL,
      partner_id INTEGER NULL,
      customer_name TEXT NOT NULL,
      customer_address TEXT DEFAULT '',
      customer_contact TEXT DEFAULT '',
      customer_phone TEXT DEFAULT '',
      contract_id INTEGER NULL,
      delivered_by TEXT DEFAULT '',
      receiver_name TEXT DEFAULT '',
      tracking_no TEXT DEFAULT '',
      total_qty REAL DEFAULT 0,
      total_cogs REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      void_reason TEXT DEFAULT '',
      voided_at TEXT DEFAULT '',
      voided_by INTEGER NULL,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (sale_doc_id) REFERENCES sale_documents(id) ON DELETE SET NULL,
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS delivery_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      do_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL DEFAULT 1,
      product_id INTEGER NULL,
      sku TEXT DEFAULT '',
      item_name TEXT NOT NULL,
      qty_ordered REAL DEFAULT 0,
      qty_delivered REAL NOT NULL DEFAULT 0,
      unit TEXT DEFAULT 'หน่วย',
      unit_cost REAL DEFAULT 0,
      line_cogs REAL DEFAULT 0,
      serial_numbers TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      FOREIGN KEY (do_id) REFERENCES delivery_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_do_date ON delivery_orders(do_date);
    CREATE INDEX IF NOT EXISTS idx_do_sale ON delivery_orders(sale_doc_id);
    CREATE INDEX IF NOT EXISTS idx_do_status ON delivery_orders(status);
    CREATE INDEX IF NOT EXISTS idx_do_items_do ON delivery_order_items(do_id);
  `);

  const existingPurItemCols = new Set(
    db.prepare(`PRAGMA table_info(purchase_document_items)`).all().map((c) => c.name)
  );
  if (!existingPurItemCols.has('received_qty')) {
    db.exec(`ALTER TABLE purchase_document_items ADD COLUMN received_qty REAL DEFAULT 0;`);
  }

  const existingSerialCols = new Set(db.prepare(`PRAGMA table_info(product_serials)`).all().map((c) => c.name));
  if (!existingSerialCols.has('do_id')) db.exec(`ALTER TABLE product_serials ADD COLUMN do_id INTEGER NULL;`);
  if (!existingSerialCols.has('do_number')) db.exec(`ALTER TABLE product_serials ADD COLUMN do_number TEXT DEFAULT '';`);

  const existingPurDocCols = new Set(db.prepare(`PRAGMA table_info(purchase_documents)`).all().map((c) => c.name));
  if (!existingPurDocCols.has('approver_id')) db.exec(`ALTER TABLE purchase_documents ADD COLUMN approver_id INTEGER NULL;`);
  if (!existingPurDocCols.has('approved_at')) db.exec(`ALTER TABLE purchase_documents ADD COLUMN approved_at TEXT DEFAULT '';`);
  if (!existingPurDocCols.has('approved_by_user_id')) db.exec(`ALTER TABLE purchase_documents ADD COLUMN approved_by_user_id INTEGER NULL;`);
  if (!existingPurDocCols.has('rejection_reason')) db.exec(`ALTER TABLE purchase_documents ADD COLUMN rejection_reason TEXT DEFAULT '';`);
  if (!existingPurDocCols.has('payment_details_json')) db.exec(`ALTER TABLE purchase_documents ADD COLUMN payment_details_json TEXT DEFAULT '{}';`);

  const pvTableExists = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='payment_vouchers'`).get();
  if (pvTableExists) {
    const existingPvCols = new Set(db.prepare(`PRAGMA table_info(payment_vouchers)`).all().map((c) => c.name));
    if (!existingPvCols.has('payment_details_json')) db.exec(`ALTER TABLE payment_vouchers ADD COLUMN payment_details_json TEXT DEFAULT '{}';`);
  }

  const existingSaleDocCols = new Set(db.prepare(`PRAGMA table_info(sale_documents)`).all().map((c) => c.name));
  if (!existingSaleDocCols.has('rejection_reason')) db.exec(`ALTER TABLE sale_documents ADD COLUMN rejection_reason TEXT DEFAULT '';`);
  if (!existingSaleDocCols.has('billing_mode')) db.exec(`ALTER TABLE sale_documents ADD COLUMN billing_mode TEXT NOT NULL DEFAULT 'standard';`);
  if (!existingSaleDocCols.has('contract_months')) db.exec(`ALTER TABLE sale_documents ADD COLUMN contract_months INTEGER DEFAULT 1;`);
  if (!existingSaleDocCols.has('billing_cycle')) db.exec(`ALTER TABLE sale_documents ADD COLUMN billing_cycle TEXT DEFAULT 'monthly';`);
  if (!existingSaleDocCols.has('rental_start_date')) db.exec(`ALTER TABLE sale_documents ADD COLUMN rental_start_date TEXT DEFAULT '';`);
  if (!existingSaleDocCols.has('rental_end_date')) db.exec(`ALTER TABLE sale_documents ADD COLUMN rental_end_date TEXT DEFAULT '';`);
  if (!existingSaleDocCols.has('monthly_subtotal')) db.exec(`ALTER TABLE sale_documents ADD COLUMN monthly_subtotal REAL DEFAULT 0;`);
  if (!existingSaleDocCols.has('onetime_subtotal')) db.exec(`ALTER TABLE sale_documents ADD COLUMN onetime_subtotal REAL DEFAULT 0;`);
  if (!existingSaleDocCols.has('source_schedule_id')) db.exec(`ALTER TABLE sale_documents ADD COLUMN source_schedule_id INTEGER NULL;`);

  const existingSaleItemCols = new Set(db.prepare(`PRAGMA table_info(sale_document_items)`).all().map((c) => c.name));
  if (!existingSaleItemCols.has('charge_type')) db.exec(`ALTER TABLE sale_document_items ADD COLUMN charge_type TEXT NOT NULL DEFAULT 'one_time';`);
  if (!existingSaleItemCols.has('period_count')) db.exec(`ALTER TABLE sale_document_items ADD COLUMN period_count INTEGER DEFAULT 1;`);

  db.exec(`

    -- Phase 3: Double-Entry Accounting (5-Digit Hierarchical DBD / FlowAccount COA)
    CREATE TABLE IF NOT EXISTS chart_of_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      name_en TEXT DEFAULT '',
      account_type TEXT NOT NULL CHECK(account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
      sub_type TEXT DEFAULT '',
      normal_side TEXT NOT NULL CHECK(normal_side IN ('debit', 'credit')),
      parent_code TEXT DEFAULT '',
      is_control INTEGER DEFAULT 0,
      is_system INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_no TEXT UNIQUE NOT NULL,
      entry_date TEXT NOT NULL,
      journal_type TEXT NOT NULL CHECK(journal_type IN ('SJ', 'PJ', 'RV', 'PV', 'JV')),
      description TEXT DEFAULT '',
      source_type TEXT DEFAULT '',
      source_id INTEGER NULL,
      contract_id INTEGER NULL,
      status TEXT NOT NULL CHECK(status IN ('posted', 'void')) DEFAULT 'posted',
      total_debit REAL DEFAULT 0,
      total_credit REAL DEFAULT 0,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS journal_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL DEFAULT 1,
      account_code TEXT NOT NULL,
      description TEXT DEFAULT '',
      debit REAL DEFAULT 0,
      credit REAL DEFAULT 0,
      partner_id INTEGER NULL,
      contract_id INTEGER NULL,
      FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS accounting_periods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_key TEXT UNIQUE NOT NULL,
      is_closed INTEGER DEFAULT 0,
      closed_at TEXT DEFAULT '',
      closed_by INTEGER NULL,
      notes TEXT DEFAULT ''
    );

    -- Phase 4: Bank Reconciliation & Fixed Assets
    CREATE TABLE IF NOT EXISTS bank_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bank_name TEXT NOT NULL,
      branch TEXT DEFAULT '',
      account_no TEXT UNIQUE NOT NULL,
      account_name TEXT DEFAULT '',
      account_code TEXT DEFAULT '1102',
      opening_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bank_account_id INTEGER NOT NULL,
      tx_date TEXT NOT NULL,
      description TEXT DEFAULT '',
      reference_no TEXT DEFAULT '',
      deposit REAL DEFAULT 0,
      withdrawal REAL DEFAULT 0,
      balance REAL DEFAULT 0,
      reconcile_status TEXT NOT NULL CHECK(reconcile_status IN ('unmatched', 'matched', 'ignored')) DEFAULT 'unmatched',
      matched_type TEXT DEFAULT '',
      matched_id INTEGER NULL,
      matched_label TEXT DEFAULT '',
      imported_at TEXT DEFAULT (datetime('now', 'localtime')),
      matched_by INTEGER NULL,
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS fixed_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT DEFAULT '',
      purchase_date TEXT NOT NULL,
      purchase_cost REAL NOT NULL DEFAULT 0,
      salvage_value REAL DEFAULT 1,
      useful_life_years REAL DEFAULT 5,
      depreciation_method TEXT DEFAULT 'straight_line',
      accumulated_depreciation REAL DEFAULT 0,
      net_book_value REAL DEFAULT 0,
      asset_account_code TEXT DEFAULT '1201',
      depreciation_account_code TEXT DEFAULT '5205',
      accum_dep_account_code TEXT DEFAULT '1209',
      serial_no TEXT DEFAULT '',
      location TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('active', 'disposed')) DEFAULT 'active',
      last_depreciation_period TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS asset_depreciation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id INTEGER NOT NULL,
      period_key TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      journal_entry_id INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (asset_id) REFERENCES fixed_assets(id) ON DELETE CASCADE,
      FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id) ON DELETE SET NULL,
      UNIQUE(asset_id, period_key)
    );

    CREATE TABLE IF NOT EXISTS stock_takes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_no TEXT UNIQUE NOT NULL,
      take_date TEXT NOT NULL,
      warehouse_id INTEGER NULL,
      category TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('draft', 'approved', 'cancelled')) DEFAULT 'draft',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      approved_by INTEGER NULL,
      approved_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS stock_take_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stock_take_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_code TEXT DEFAULT '',
      product_name TEXT NOT NULL,
      unit TEXT DEFAULT 'หน่วย',
      system_qty REAL DEFAULT 0,
      counted_qty REAL DEFAULT 0,
      variance_qty REAL DEFAULT 0,
      unit_cost REAL DEFAULT 0,
      note TEXT DEFAULT '',
      FOREIGN KEY (stock_take_id) REFERENCES stock_takes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sales_returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_no TEXT UNIQUE NOT NULL,
      return_date TEXT NOT NULL,
      ref_doc_type TEXT DEFAULT '',
      ref_doc_id INTEGER NULL,
      ref_doc_no TEXT DEFAULT '',
      customer_name TEXT NOT NULL,
      reason TEXT DEFAULT '',
      total_amount REAL DEFAULT 0,
      cn_doc_id INTEGER NULL,
      cn_doc_no TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('completed', 'cancelled')) DEFAULT 'completed',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS sales_return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL,
      product_id INTEGER NULL,
      product_code TEXT DEFAULT '',
      description TEXT NOT NULL,
      qty REAL DEFAULT 1,
      unit TEXT DEFAULT 'หน่วย',
      unit_price REAL DEFAULT 0,
      line_total REAL DEFAULT 0,
      serial_no TEXT DEFAULT '',
      restock INTEGER DEFAULT 1,
      FOREIGN KEY (return_id) REFERENCES sales_returns(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rma_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rma_no TEXT UNIQUE NOT NULL,
      received_date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT DEFAULT '',
      product_id INTEGER NULL,
      product_name TEXT NOT NULL,
      serial_no TEXT DEFAULT '',
      warranty_status TEXT NOT NULL CHECK(warranty_status IN ('in_warranty', 'out_of_warranty')) DEFAULT 'in_warranty',
      issue_desc TEXT NOT NULL,
      vendor_name TEXT DEFAULT '',
      vendor_rma_no TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('received', 'diagnosing', 'sent_to_vendor', 'repaired', 'returned_to_customer', 'closed')) DEFAULT 'received',
      repair_cost REAL DEFAULT 0,
      resolution TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS pdc_cheques (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cheque_no TEXT NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('in', 'out')) DEFAULT 'in',
      bank_name TEXT NOT NULL,
      branch TEXT DEFAULT '',
      cheque_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      party_name TEXT NOT NULL,
      doc_ref TEXT DEFAULT '',
      bank_account_id INTEGER NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'deposited', 'cleared', 'bounced', 'cancelled')) DEFAULT 'pending',
      cleared_date TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS commission_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      calc_base TEXT NOT NULL CHECK(calc_base IN ('gross_profit', 'net_sales')) DEFAULT 'gross_profit',
      rate_type TEXT NOT NULL CHECK(rate_type IN ('flat', 'tiered')) DEFAULT 'flat',
      flat_rate REAL NOT NULL DEFAULT 5,
      tiers_json TEXT NOT NULL DEFAULT '[{"min_pct":0,"max_pct":80,"rate":3},{"min_pct":80,"max_pct":100,"rate":5},{"min_pct":100,"max_pct":9999,"rate":8}]',
      min_margin_pct REAL NOT NULL DEFAULT 10,
      require_collection INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS commission_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_key TEXT NOT NULL,
      employee_id INTEGER NOT NULL,
      employee_name TEXT NOT NULL DEFAULT '',
      rule_id INTEGER NULL,
      target_amount REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      UNIQUE(period_key, employee_id)
    );

    CREATE TABLE IF NOT EXISTS commission_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_key TEXT NOT NULL,
      employee_id INTEGER NULL,
      employee_name TEXT NOT NULL,
      doc_id INTEGER NOT NULL,
      doc_number TEXT NOT NULL,
      doc_date TEXT NOT NULL,
      customer_name TEXT DEFAULT '',
      rule_id INTEGER NULL,
      rule_name TEXT DEFAULT '',
      calc_base TEXT NOT NULL DEFAULT 'gross_profit',
      net_sales REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      gross_profit REAL NOT NULL DEFAULT 0,
      margin_percent REAL NOT NULL DEFAULT 0,
      collected_ratio REAL NOT NULL DEFAULT 0,
      applied_rate REAL NOT NULL DEFAULT 0,
      commission_amount REAL NOT NULL DEFAULT 0,
      payable_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('pending', 'eligible', 'approved', 'paid', 'ineligible')) DEFAULT 'pending',
      ineligible_reason TEXT DEFAULT '',
      pv_id INTEGER NULL,
      pv_number TEXT DEFAULT '',
      approved_by INTEGER NULL,
      approved_at TEXT DEFAULT '',
      paid_at TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      UNIQUE(period_key, doc_id, employee_name)
    );

    CREATE INDEX IF NOT EXISTS idx_prod_vendors_pid ON product_vendors(product_id);
    CREATE INDEX IF NOT EXISTS idx_prod_bundle_pid ON product_bundle_items(bundle_product_id);
    CREATE INDEX IF NOT EXISTS idx_prod_stock_pid ON product_stock_movements(product_id);
    CREATE INDEX IF NOT EXISTS idx_prod_price_hist_pid ON product_price_history(product_id);
    CREATE INDEX IF NOT EXISTS idx_pur_docs_type ON purchase_documents(doc_type);
    CREATE INDEX IF NOT EXISTS idx_pur_docs_date ON purchase_documents(doc_date);
    CREATE INDEX IF NOT EXISTS idx_pur_docs_period ON purchase_documents(tax_period);
    CREATE INDEX IF NOT EXISTS idx_pur_docs_partner ON purchase_documents(partner_id);
    CREATE INDEX IF NOT EXISTS idx_pur_docs_contract ON purchase_documents(contract_id);
    CREATE INDEX IF NOT EXISTS idx_pur_items_doc ON purchase_document_items(doc_id);
    CREATE INDEX IF NOT EXISTS idx_je_date ON journal_entries(entry_date);
    CREATE INDEX IF NOT EXISTS idx_je_source ON journal_entries(source_type, source_id);
    CREATE INDEX IF NOT EXISTS idx_jl_entry ON journal_lines(entry_id);
    CREATE INDEX IF NOT EXISTS idx_jl_acc ON journal_lines(account_code);
    CREATE INDEX IF NOT EXISTS idx_bank_tx_acc ON bank_transactions(bank_account_id);
    CREATE INDEX IF NOT EXISTS idx_bank_tx_date ON bank_transactions(tx_date);

    CREATE TABLE IF NOT EXISTS egp_watchlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      dept_id TEXT DEFAULT '',
      dept_sub_id TEXT DEFAULT '',
      method_id TEXT DEFAULT '',
      announce_type TEXT DEFAULT 'D0',
      keywords TEXT DEFAULT '',
      partner_id INTEGER DEFAULT NULL,
      is_active INTEGER DEFAULT 1,
      last_synced_at TEXT DEFAULT '',
      last_count_by_day INTEGER DEFAULT 0,
      last_error TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS egp_announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dedupe_key TEXT NOT NULL UNIQUE,
      project_id TEXT DEFAULT '',
      announce_type TEXT DEFAULT '',
      announce_label TEXT DEFAULT '',
      method_name TEXT DEFAULT '',
      dept_id TEXT DEFAULT '',
      dept_sub_id TEXT DEFAULT '',
      watchlist_id INTEGER DEFAULT NULL,
      watchlist_name TEXT DEFAULT '',
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      link TEXT DEFAULT '',
      pub_date TEXT DEFAULT '',
      matched_keywords TEXT DEFAULT '',
      is_starred INTEGER DEFAULT 0,
      status TEXT DEFAULT 'ใหม่',
      notes TEXT DEFAULT '',
      first_seen_at TEXT DEFAULT (datetime('now', 'localtime')),
      last_seen_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS egp_sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger_source TEXT DEFAULT 'manual',
      watchlists_run INTEGER DEFAULT 0,
      fetched_total INTEGER DEFAULT 0,
      inserted_new INTEGER DEFAULT 0,
      status TEXT DEFAULT 'ok',
      error_message TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_egp_ann_pubdate ON egp_announcements(pub_date);
    CREATE INDEX IF NOT EXISTS idx_egp_ann_type ON egp_announcements(announce_type);
    CREATE INDEX IF NOT EXISTS idx_egp_ann_project ON egp_announcements(project_id);
    CREATE INDEX IF NOT EXISTS idx_egp_ann_status ON egp_announcements(status);
    CREATE INDEX IF NOT EXISTS idx_egp_ann_watchlist ON egp_announcements(watchlist_id);
  `);

  seedDefaultEgpWatchlists();

  // Ensure parent_code & is_control columns exist on chart_of_accounts, migrate legacy 4-digit codes, and seed 5-digit DBD Tree COA
  const coaCols = new Set(db.prepare(`PRAGMA table_info(chart_of_accounts)`).all().map((c) => c.name));
  if (!coaCols.has('parent_code')) {
    db.exec(`ALTER TABLE chart_of_accounts ADD COLUMN parent_code TEXT DEFAULT '';`);
  }
  if (!coaCols.has('is_control')) {
    db.exec(`ALTER TABLE chart_of_accounts ADD COLUMN is_control INTEGER DEFAULT 0;`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_coa_parent ON chart_of_accounts(parent_code);`);

  // P2: audit/versioning + currency metadata (low-risk additive columns)
  // NOTE: SQLite forbids ADD COLUMN with any non-constant (parenthesized) default,
  // so timestamps use constant '' default; app code sets datetime on INSERT/UPDATE.
  for (const [coaCol, coaDef] of [
    ['created_at', `TEXT DEFAULT ''`],
    ['updated_at', `TEXT DEFAULT ''`],
    ['effective_from', 'TEXT DEFAULT NULL'],
    ['effective_to', 'TEXT DEFAULT NULL'],
    ['currency', `TEXT NOT NULL DEFAULT 'THB'`]
  ]) {
    if (!coaCols.has(coaCol)) db.exec(`ALTER TABLE chart_of_accounts ADD COLUMN ${coaCol} ${coaDef};`);
  }
  // P2 backfill: stamp created_at/updated_at on rows that have empty timestamps (idempotent)
  const caBackfill = db.prepare(`UPDATE chart_of_accounts SET created_at = datetime('now', 'localtime') WHERE created_at IS NULL OR created_at = ''`).run();
  const uaBackfill = db.prepare(`UPDATE chart_of_accounts SET updated_at = datetime('now', 'localtime') WHERE updated_at IS NULL OR updated_at = ''`).run();
  console.log(`[db] P2 COA backfill: created_at updated ${caBackfill.changes} rows, updated_at updated ${uaBackfill.changes} rows`);

  // P4: ledger hot-path indexes (roll-up + balance scans)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_jl_account ON journal_lines(account_code);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_je_date ON journal_entries(entry_date, status);`);

  normalizeChartOfAccounts();
  initProjectsAndDocumentTables();
}

function normalizeChartOfAccounts() {
  // P5: eliminate orphan parents (parent_code pointing at a non-existent account)
  // -> normalize to '' (root) so the client's exact-match tree renders them at top level
  //    instead of hiding them. Idempotent: only touches qualifying rows, safe on every boot.
  db.exec(
    `UPDATE chart_of_accounts
     SET parent_code = ''
     WHERE parent_code IS NULL
        OR TRIM(parent_code) NOT IN (SELECT code FROM chart_of_accounts);`
  );

  withImmediateTx(() => {
    // Migrate any existing 4-digit system accounts & historical references to 5-digit DBD codes
    const updCoaCode = db.prepare(`UPDATE chart_of_accounts SET code = ? WHERE code = ? AND NOT EXISTS (SELECT 1 FROM chart_of_accounts WHERE code = ?)`);
    const delDupOldCoa = db.prepare(`DELETE FROM chart_of_accounts WHERE code = ? AND EXISTS (SELECT 1 FROM chart_of_accounts WHERE code = ?)`);
    const updJl = db.prepare(`UPDATE journal_lines SET account_code = ? WHERE account_code = ?`);
    const updProdRev = db.prepare(`UPDATE products SET revenue_account_code = ? WHERE revenue_account_code = ?`);
    const updProdExp = db.prepare(`UPDATE products SET expense_account_code = ? WHERE expense_account_code = ?`);
    const updPurAcc = db.prepare(`UPDATE purchase_documents SET account_code = ? WHERE account_code = ?`);
    const updBankAcc = db.prepare(`UPDATE bank_accounts SET account_code = ? WHERE account_code = ?`);
    const updFaAsset = db.prepare(`UPDATE fixed_assets SET asset_account_code = ? WHERE asset_account_code = ?`);
    const updFaDep = db.prepare(`UPDATE fixed_assets SET depreciation_account_code = ? WHERE depreciation_account_code = ?`);
    const updFaAccum = db.prepare(`UPDATE fixed_assets SET accum_dep_account_code = ? WHERE accum_dep_account_code = ?`);

    for (const [oldCode, newCode] of Object.entries(COA_LEGACY_MAP)) {
      updCoaCode.run(newCode, oldCode, newCode);
      delDupOldCoa.run(oldCode, newCode);
      updJl.run(newCode, oldCode);
      updProdRev.run(newCode, oldCode);
      updProdExp.run(newCode, oldCode);
      updPurAcc.run(newCode, oldCode);
      updBankAcc.run(newCode, oldCode);
      updFaAsset.run(newCode, oldCode);
      updFaDep.run(newCode, oldCode);
      updFaAccum.run(newCode, oldCode);
    }

    // [code, name, name_en, account_type, sub_type, normal_side, parent_code, is_control, is_system]
    const dbdTreeCoa = [
      // ==================== 10000 สินทรัพย์ ====================
      ['10000', 'สินทรัพย์', 'Assets', 'asset', '', 'debit', '', 1, 1],
      ['11000', 'สินทรัพย์หมุนเวียน', 'Current Assets', 'asset', '', 'debit', '10000', 1, 1],
      ['11100', 'เงินสดและรายการเทียบเท่าเงินสด', 'Cash and Cash Equivalents', 'asset', 'cash', 'debit', '11000', 1, 1],
      ['11101', 'เงินสด', 'Cash on Hand', 'asset', 'cash', 'debit', '11100', 0, 1],
      ['11102', 'เงินสดย่อย', 'Petty Cash', 'asset', 'cash', 'debit', '11100', 0, 1],
      ['11120', 'เงินฝากธนาคาร', 'Cash at Bank', 'asset', 'bank', 'debit', '11100', 0, 1],
      ['11200', 'เงินลงทุนชั่วคราว', 'Short-term Investments', 'asset', 'other_asset', 'debit', '11000', 1, 1],
      ['11300', 'ลูกหนี้การค้าและลูกหนี้หมุนเวียนอื่น', 'Trade and Other Current Receivables', 'asset', 'receivable', 'debit', '11000', 1, 1],
      ['11301', 'ลูกหนี้การค้า', 'Accounts Receivable', 'asset', 'receivable', 'debit', '11300', 0, 1],
      ['11310', 'เงินประกันผลงานรอรับคืน', 'Retention Receivable', 'asset', 'other_asset', 'debit', '11300', 0, 1],
      ['11320', 'ลูกหนี้เงินทดรองจ่ายหน้างาน', 'Employee Cash Advances', 'asset', 'receivable', 'debit', '11300', 0, 1],
      ['11400', 'เงินให้กู้ยืมระยะสั้น', 'Short-term Loans Receivable', 'asset', 'receivable', 'debit', '11000', 1, 1],
      ['11500', 'สินค้าคงเหลือ', 'Inventories', 'asset', 'inventory', 'debit', '11000', 1, 1],
      ['11501', 'สินค้าคงเหลือ / วัสดุคงคลัง', 'Merchandise & Materials Inventory', 'asset', 'inventory', 'debit', '11500', 0, 1],
      ['11900', 'สินทรัพย์หมุนเวียนอื่น', 'Other Current Assets', 'asset', 'other_asset', 'debit', '11000', 1, 1],
      ['11970', 'สินทรัพย์ชีวภาพหมุนเวียน', 'Current Biological Assets', 'asset', 'other_asset', 'debit', '11000', 1, 1],
      ['11990', 'กลุ่มสินทรัพย์ที่ถือไว้เพื่อขายและการดำเนินงานที่ยกเลิก', 'Assets Held for Sale', 'asset', 'other_asset', 'debit', '11000', 1, 1],

      ['12000', 'สินทรัพย์ไม่หมุนเวียน', 'Non-current Assets', 'asset', '', 'debit', '10000', 1, 1],
      ['12200', 'เงินลงทุนระยะยาว', 'Long-term Investments', 'asset', 'other_asset', 'debit', '12000', 1, 1],
      ['12300', 'ลูกหนี้การค้าและลูกหนี้ไม่หมุนเวียนอื่น', 'Non-current Receivables', 'asset', 'receivable', 'debit', '12000', 1, 1],
      ['12400', 'เงินให้กู้ยืมระยะยาว', 'Long-term Loans Receivable', 'asset', 'receivable', 'debit', '12000', 1, 1],
      ['12500', 'อสังหาริมทรัพย์เพื่อการลงทุน', 'Investment Property', 'asset', 'fixed_asset', 'debit', '12000', 1, 1],
      ['12600', 'ที่ดิน อาคาร และอุปกรณ์', 'Property, Plant and Equipment', 'asset', 'fixed_asset', 'debit', '12000', 1, 1],
      ['12601', 'เครื่องคอมพิวเตอร์และอุปกรณ์สำนักงาน', 'Computers & Office Equipment', 'asset', 'fixed_asset', 'debit', '12600', 0, 1],
      ['12602', 'ยานพาหนะ', 'Vehicles', 'asset', 'fixed_asset', 'debit', '12600', 0, 1],
      ['12700', 'สินทรัพย์ไม่มีตัวตน', 'Intangible Assets', 'asset', 'fixed_asset', 'debit', '12000', 1, 1],
      ['12900', 'สินทรัพย์อื่นๆ', 'Other Non-current Assets', 'asset', 'other_asset', 'debit', '12000', 1, 1],
      ['12970', 'สินทรัพย์ชีวภาพไม่หมุนเวียน', 'Non-current Biological Assets', 'asset', 'other_asset', 'debit', '12000', 1, 1],

      ['17000', 'สินทรัพย์ทางภาษี', 'Tax Assets', 'asset', 'tax', 'debit', '10000', 1, 1],
      ['17100', 'สินทรัพย์ทางภาษีหมุนเวียน', 'Current Tax Assets', 'asset', 'tax', 'debit', '17000', 1, 1],
      ['17101', 'ภาษีซื้อ', 'Input VAT', 'asset', 'tax', 'debit', '17100', 0, 1],
      ['17102', 'ภาษีเงินได้หัก ณ ที่จ่ายถูกหัก (สินทรัพย์)', 'Withholding Tax Receivable', 'asset', 'tax', 'debit', '17100', 0, 1],
      ['17103', 'ภาษีซื้อยังไม่ถึงกำหนด / รอใบกำกับภาษี', 'Deferred Input VAT', 'asset', 'tax', 'debit', '17100', 0, 1],
      ['17200', 'สินทรัพย์ภาษีเงินได้รอตัดบัญชี', 'Deferred Tax Assets', 'asset', 'tax', 'debit', '17000', 0, 1],

      ['18000', 'ค่าเสื่อมราคา ด้อยค่า และการตีราคา', 'Accumulated Depreciation & Allowance', 'asset', 'contra_asset', 'credit', '10000', 1, 1],
      ['18200', 'ค่าเผื่อการด้อยค่า/การตีราคา เงินลงทุน', 'Allowance for Impairment - Investments', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18300', 'ค่าเผื่อหนี้สงสัยจะสูญ ลูกหนี้การค้าและลูกหนี้อื่น', 'Allowance for Doubtful Accounts', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18400', 'ค่าเผื่อการด้อยค่า/การตีราคา เงินให้กู้ยืม', 'Allowance for Impairment - Loans', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18500', 'ค่าเผื่อการด้อยค่า/การตีราคา สินค้าคงเหลือ', 'Allowance for Diminution in Inventory', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18600', 'ค่าเสื่อมราคา/การด้อยค่า/การตีราคา ที่ดิน อาคารอุปกรณ์', 'Accumulated Depreciation - PPE', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18601', 'ค่าเสื่อมราคาสะสม - อุปกรณ์และยานพาหนะ', 'Accumulated Depreciation - Equipment & Vehicles', 'asset', 'contra_asset', 'credit', '18600', 0, 1],
      ['18700', 'ค่าเสื่อมราคา/การด้อยค่า สินทรัพย์ไม่มีตัวตน', 'Accumulated Amortization - Intangibles', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18970', 'ค่าเสื่อมราคา/การด้อยค่า/การตีราคา อสังหาริมทรัพย์เพื่อการลงทุน', 'Accumulated Depreciation - Investment Property', 'asset', 'contra_asset', 'credit', '18000', 1, 1],
      ['18990', 'ค่าเสื่อมราคา/การด้อยค่า/การตีราคา สินทรัพย์ชีวภาพ', 'Accumulated Depreciation - Biological Assets', 'asset', 'contra_asset', 'credit', '18000', 1, 1],

      ['19000', 'บัญชีจากระบบ', 'System & Clearing Accounts', 'asset', 'other_asset', 'debit', '10000', 1, 1],
      ['19100', 'บัญชีจากระบบและรายการไม่สมดุล', 'System & Opening Balance Clearing', 'asset', 'other_asset', 'debit', '19000', 1, 1],
      ['19101', 'บัญชีพักยอดยกมาและปรับปรุงระบบ', 'Opening Balance Suspense', 'asset', 'other_asset', 'debit', '19100', 0, 1],
      ['19200', 'บัญชีพักจากสถานะเอกสารและเหตุการณ์', 'Document & Event Suspense Accounts', 'asset', 'other_asset', 'debit', '19000', 1, 1],
      ['19201', 'บัญชีพักกระทบยอดและรับสินค้าล่วงหน้า', 'Reconciliation & Unbilled GR Clearing', 'asset', 'other_asset', 'debit', '19200', 0, 1],

      // ==================== 20000 หนี้สิน ====================
      ['20000', 'หนี้สิน', 'Liabilities', 'liability', '', 'credit', '', 1, 1],
      ['21000', 'หนี้สินหมุนเวียน', 'Current Liabilities', 'liability', '', 'credit', '20000', 1, 1],
      ['21100', 'เงินเบิกเกินบัญชี/เงินกู้ยืมธนาคารระยะสั้น', 'Bank Overdrafts & Short-term Bank Loans', 'liability', 'other_liability', 'credit', '21000', 1, 1],
      ['21300', 'เจ้าหนี้การค้าและเจ้าหนี้หมุนเวียนอื่น', 'Trade and Other Current Payables', 'liability', 'payable', 'credit', '21000', 1, 1],
      ['21301', 'เจ้าหนี้การค้า', 'Accounts Payable', 'liability', 'payable', 'credit', '21300', 0, 1],
      ['21310', 'เจ้าหนี้เงินประกันผลงานผู้รับเหมา', 'Subcontractor Retention Payable', 'liability', 'other_liability', 'credit', '21300', 0, 1],
      ['21400', 'เงินกู้ยืมระยะสั้น', 'Short-term Borrowings', 'liability', 'other_liability', 'credit', '21000', 1, 1],
      ['21500', 'หนี้สินที่ถึงกำหนดชำระภายใน 1 ปี', 'Current Portion of Long-term Liabilities', 'liability', 'other_liability', 'credit', '21000', 1, 1],
      ['21800', 'ประมาณการหนี้สินระยะสั้น', 'Short-term Provisions', 'liability', 'other_liability', 'credit', '21000', 1, 1],
      ['21900', 'หนี้สินหมุนเวียนอื่น', 'Other Current Liabilities', 'liability', 'other_liability', 'credit', '21000', 1, 1],
      ['21901', 'เงินรับล่วงหน้า / ค่าใช้จ่ายค้างจ่าย', 'Unearned Revenue & Accrued Expenses', 'liability', 'other_liability', 'credit', '21900', 0, 1],
      ['21990', 'หนี้สินที่เกี่ยวกับกลุ่มสินทรัพย์ที่ถือไว้เพื่อขายและการดำเนินงานที่ยกเลิก', 'Liabilities Held for Sale', 'liability', 'other_liability', 'credit', '21000', 1, 1],

      ['22000', 'หนี้สินไม่หมุนเวียน', 'Non-current Liabilities', 'liability', '', 'credit', '20000', 1, 1],
      ['22300', 'เจ้าหนี้การค้าและเจ้าหนี้ไม่หมุนเวียนอื่น', 'Non-current Payables', 'liability', 'other_liability', 'credit', '22000', 1, 1],
      ['22400', 'เงินกู้ยืมระยะยาว', 'Long-term Borrowings', 'liability', 'other_liability', 'credit', '22000', 1, 1],
      ['22500', 'หนี้สินทางการเงินไม่หมุนเวียนอื่น', 'Other Non-current Financial Liabilities', 'liability', 'other_liability', 'credit', '22000', 1, 1],
      ['22800', 'ประมาณการหนี้สินระยะยาว', 'Long-term Provisions', 'liability', 'other_liability', 'credit', '22000', 1, 1],
      ['22900', 'หนี้สินอื่นๆ', 'Other Non-current Liabilities', 'liability', 'other_liability', 'credit', '22000', 1, 1],

      ['27000', 'หนี้สินทางภาษี', 'Tax Liabilities', 'liability', 'tax', 'credit', '20000', 1, 1],
      ['27100', 'หนี้สินทางภาษีหมุนเวียน', 'Current Tax Liabilities', 'liability', 'tax', 'credit', '27000', 1, 1],
      ['27101', 'ภาษีขาย', 'Output VAT', 'liability', 'tax', 'credit', '27100', 0, 1],
      ['27102', 'ภาษีหัก ณ ที่จ่ายค้างจ่าย (ภ.ง.ด.3/53)', 'Withholding Tax Payable', 'liability', 'tax', 'credit', '27100', 0, 1],
      ['27103', 'ภาษีขายยังไม่ถึงกำหนด', 'Deferred Output VAT', 'liability', 'tax', 'credit', '27100', 0, 1],
      ['27200', 'หนี้สินภาษีเงินได้รอตัดบัญชี', 'Deferred Tax Liabilities', 'liability', 'tax', 'credit', '27000', 0, 1],

      // ==================== 30000 ส่วนของผู้ถือหุ้น/ผู้เป็นหุ้นส่วน ====================
      ['30000', 'ส่วนของผู้ถือหุ้น/ส่วนของผู้เป็นหุ้นส่วน', 'Shareholders / Partners Equity', 'equity', '', 'credit', '', 1, 1],
      ['31000', 'ทุนที่ออกและชำระแล้ว', 'Issued and Paid-up Capital', 'equity', 'capital', 'credit', '30000', 1, 1],
      ['31100', 'ทุนจดทะเบียน', 'Authorized Share Capital', 'equity', 'capital', 'credit', '31000', 1, 1],
      ['31200', 'ทุนที่ชำระแล้ว', 'Paid-up Capital', 'equity', 'capital', 'credit', '31000', 1, 1],
      ['31201', 'ทุนเรือนหุ้น / เงินลงทุนของผู้เป็นหุ้นส่วน', 'Owner / Partner Paid-up Capital', 'equity', 'capital', 'credit', '31200', 0, 1],
      ['32000', 'ส่วนเกิน (ต่ำกว่า) มูลค่าหุ้น', 'Share Premium (Discount)', 'equity', 'capital', 'credit', '30000', 1, 1],
      ['32100', 'ส่วนเกิน (ต่ำกว่า) มูลค่าหุ้นสามัญ', 'Ordinary Share Premium', 'equity', 'capital', 'credit', '32000', 0, 1],
      ['33000', 'สำรองอื่น', 'Other Reserves', 'equity', 'retained', 'credit', '30000', 1, 1],
      ['34000', 'กำไร (ขาดทุน) สะสม', 'Retained Earnings (Deficit)', 'equity', 'retained', 'credit', '30000', 1, 1],
      ['34100', 'กำไร (ขาดทุน) สะสม - จัดสรรแล้ว', 'Appropriated Retained Earnings', 'equity', 'retained', 'credit', '34000', 1, 1],
      ['34200', 'กำไร (ขาดทุน) สะสม - ไม่ได้จัดสรร', 'Unappropriated Retained Earnings', 'equity', 'retained', 'credit', '34000', 0, 1],
      ['34998', 'กำไร (ขาดทุน) สะสม - รายงาน', 'Retained Earnings - Reporting', 'equity', 'retained', 'credit', '34000', 0, 1],
      ['34999', 'กำไร (ขาดทุน)', 'Current Period Profit (Loss)', 'equity', 'retained', 'credit', '34000', 0, 1],
      ['39000', 'องค์ประกอบอื่นของส่วนของผู้ถือหุ้น', 'Other Components of Equity', 'equity', 'retained', 'credit', '30000', 1, 1],
      ['39100', 'กำไรขาดทุนเบ็ดเสร็จอื่น', 'Other Comprehensive Income', 'equity', 'retained', 'credit', '39000', 1, 1],

      // ==================== 40000 รายได้ ====================
      ['40000', 'รายได้', 'Revenues', 'revenue', '', 'credit', '', 1, 1],
      ['41000', 'รายได้สุทธิ', 'Net Operating Revenues', 'revenue', 'operating_rev', 'credit', '40000', 1, 1],
      ['41100', 'รายได้จากการขายสินค้า', 'Revenue from Sale of Goods', 'revenue', 'operating_rev', 'credit', '41000', 1, 1],
      ['41101', 'รายได้จากการขายสินค้า / ครุภัณฑ์', 'Sales Revenue - Goods & Equipment', 'revenue', 'operating_rev', 'credit', '41100', 0, 1],
      ['41200', 'รายได้จากการให้บริการ', 'Revenue from Rendering of Services', 'revenue', 'operating_rev', 'credit', '41000', 1, 1],
      ['41201', 'รายได้ค่าบริการ / ติดตั้ง / MA', 'Service, Installation & MA Revenue', 'revenue', 'operating_rev', 'credit', '41200', 0, 1],
      ['41300', 'รับคืน', 'Sales Returns', 'revenue', 'operating_rev', 'debit', '41000', 0, 1],
      ['41400', 'ส่วนลดจ่าย', 'Sales Discounts', 'revenue', 'operating_rev', 'debit', '41000', 0, 1],
      ['47000', 'รายได้จากการดำเนินงานที่ยกเลิก', 'Revenue from Discontinued Operations', 'revenue', 'other_rev', 'credit', '40000', 1, 1],
      ['49000', 'รายได้อื่น', 'Other Income', 'revenue', 'other_rev', 'credit', '40000', 1, 1],
      ['49010', 'ดอกเบี้ยรับ', 'Interest Income', 'revenue', 'other_rev', 'credit', '49000', 0, 1],
      ['49020', 'เงินปันผลหรือส่วนแบ่งกำไร', 'Dividend Income', 'revenue', 'other_rev', 'credit', '49000', 0, 1],
      ['49030', 'รายได้ค่าสิทธิ', 'Royalty Income', 'revenue', 'other_rev', 'credit', '49000', 1, 1],
      ['49040', 'รายได้จากการให้เช่า', 'Rental Income', 'revenue', 'other_rev', 'credit', '49000', 1, 1],
      ['49060', 'รายได้จากการขายเศษวัสดุ', 'Scrap Sales Income', 'revenue', 'other_rev', 'credit', '49000', 0, 1],
      ['49090', 'ส่วนลดเงินสดรับ', 'Purchase Cash Discounts Received', 'revenue', 'other_rev', 'credit', '49000', 0, 1],
      ['49880', 'กำไร/ขาดทุนจากการจำหน่ายสินทรัพย์', 'Gain/Loss on Disposal of Assets', 'revenue', 'other_rev', 'credit', '49000', 0, 1],
      ['49890', 'กำไร/ขาดทุนจากอัตราแลกเปลี่ยน', 'Foreign Exchange Gain/Loss', 'revenue', 'other_rev', 'credit', '49000', 0, 1],
      ['49900', 'รายได้อื่น', 'Miscellaneous Other Income', 'revenue', 'other_rev', 'credit', '49000', 1, 1],
      ['49901', 'รายได้เบ็ดเตล็ดอื่น', 'Other Miscellaneous Income', 'revenue', 'other_rev', 'credit', '49900', 0, 1],

      // ==================== 50000 ค่าใช้จ่าย ====================
      ['50000', 'ค่าใช้จ่าย', 'Expenses', 'expense', '', 'debit', '', 1, 1],
      ['51000', 'ต้นทุนขายสุทธิ', 'Net Cost of Sales and Services', 'expense', 'cogs', 'debit', '50000', 1, 1],
      ['51100', 'ต้นทุนขายสินค้าเพื่อขาย', 'Cost of Goods Sold', 'expense', 'cogs', 'debit', '51000', 1, 1],
      ['51110', 'ส่วนเปลี่ยนแปลงของสินค้าสำเร็จรูป', 'Finished Goods Cost & Changes', 'expense', 'cogs', 'debit', '51100', 1, 1],
      ['51111', 'ต้นทุนขายสินค้า / อุปกรณ์โครงการ', 'Cost of Goods & Project Equipment', 'expense', 'cogs', 'debit', '51110', 0, 1],
      ['51120', 'วัตถุดิบและวัสดุสิ้นเปลืองใช้ไป', 'Raw Materials & Consumables Used', 'expense', 'cogs', 'debit', '51100', 1, 1],
      ['51130', 'ต้นทุนการผลิต/ต้นทุนคิดเข้างาน', 'Manufacturing & Direct Project Cost', 'expense', 'cogs', 'debit', '51100', 1, 1],
      ['51200', 'ต้นทุนการให้บริการ', 'Cost of Rendering Services', 'expense', 'cogs', 'debit', '51000', 1, 1],
      ['51210', 'ต้นทุนการให้บริการ', 'Direct Service Cost', 'expense', 'cogs', 'debit', '51200', 0, 1],
      ['51211', 'ค่าบริการ / ค่าจ้างเหมาช่วงโครงการ', 'Subcontractor & Outsource Service Cost', 'expense', 'cogs', 'debit', '51200', 0, 1],

      ['52000', 'ค่าใช้จ่ายในการขาย', 'Selling Expenses', 'expense', 'opex', 'debit', '50000', 1, 1],
      ['52010', 'ค่าพาหนะ/ค่าใช้จ่ายเดินทาง/ที่พัก', 'Travel, Vehicle & Accommodation', 'expense', 'opex', 'debit', '52000', 1, 1],
      ['52011', 'ค่าใช้จ่ายเดินทางและยานพาหนะ', 'Transportation, Fuel & Vehicle Expenses', 'expense', 'opex', 'debit', '52010', 0, 1],
      ['52019', 'ค่าพาหนะ/ค่าใช้จ่ายเดินทาง/ที่พัก อื่นๆ', 'Other Travel & Accommodation', 'expense', 'opex', 'debit', '52010', 0, 1],
      ['52020', 'เบี้ยเลี้ยงเดินทาง', 'Travel Per Diem & Allowance', 'expense', 'opex', 'debit', '52000', 0, 1],
      ['52030', 'ค่าขนส่งและลอจิสติกส์', 'Freight & Logistics', 'expense', 'opex', 'debit', '52000', 1, 1],
      ['52040', 'ค่ารับรองลูกค้า', 'Client Entertainment', 'expense', 'opex', 'debit', '52000', 0, 1],
      ['52050', 'ค่านายหน้าและส่วนแบ่งการขาย', 'Sales Commission & Brokerage', 'expense', 'opex', 'debit', '52000', 1, 1],
      ['52060', 'ค่าส่งเสริมการขายและอีเวนท์', 'Sales Promotion & Events', 'expense', 'opex', 'debit', '52000', 1, 1],
      ['52070', 'ค่าติดต่อสื่อสาร/ลูกค้าสัมพันธ์', 'Communication & Customer Relations', 'expense', 'opex', 'debit', '52000', 0, 1],
      ['52990', 'ค่าใช้จ่ายในการขายอื่นๆ', 'Other Selling Expenses', 'expense', 'opex', 'debit', '52000', 0, 1],

      ['53000', 'ค่าใช้จ่ายในการบริหาร', 'Administrative Expenses', 'expense', 'opex', 'debit', '50000', 1, 1],
      ['53010', 'ค่าใช้จ่ายเกี่ยวกับพนักงาน', 'Employee Benefit Expenses', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53011', 'เงินเดือนและค่าตอบแทนพนักงาน', 'Salaries, Wages & Bonuses', 'expense', 'opex', 'debit', '53010', 0, 1],
      ['53020', 'ค่าใช้จ่ายด้านโฆษณาและการตลาด', 'Advertising & Marketing', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53030', 'ค่าสาธารณูปโภคและค่าใช้จ่ายสำนักงาน', 'Utilities & Office Supplies', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53040', 'ค่าเบี้ยประกัน', 'Insurance Premiums', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53050', 'ค่าเช่า', 'Rent & Lease Expenses', 'expense', 'opex', 'debit', '53000', 0, 1],
      ['53060', 'ค่าซ่อมแซมและบำรุงรักษา', 'Repairs & Maintenance', 'expense', 'opex', 'debit', '53000', 0, 1],
      ['53070', 'ค่าใช้จ่ายในการวิจัยและพัฒนา', 'Research & Development', 'expense', 'opex', 'debit', '53000', 0, 1],
      ['53080', 'ค่าแห่งกู๊ดวิลล์/ลิขสิทธิ์/สิทธิอย่างอื่น', 'Goodwill & License Fees', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53100', 'ค่าบริการด้านวิชาชีพ', 'Professional & Accounting Fees', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53110', 'ค่าบริการทั่วไป', 'General Service Fees', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53150', 'ค่าปรับทางภาษี / ค่าปรับหน่วยงานราชการ', 'Tax & Government Penalties', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53151', 'ค่าปรับผิดสัญญา / ตัดหนี้สูญ', 'Contract Penalty & Bad Debt', 'expense', 'opex', 'debit', '53150', 0, 1],
      ['53210', 'ค่าธรรมเนียมต่างๆ', 'Bank & Government Fees', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53211', 'ค่าธรรมเนียมธนาคารและอากรแสตมป์', 'Bank Charges & Stamp Duty', 'expense', 'opex', 'debit', '53210', 0, 1],
      ['53700', 'ค่าภาษี', 'Taxes & Duties', 'expense', 'opex', 'debit', '53000', 1, 1],
      ['53990', 'ค่าใช้จ่ายบริหารอื่นๆ', 'Miscellaneous Administrative Expenses', 'expense', 'opex', 'debit', '53000', 0, 1],

      ['54000', 'ต้นทุนทางการเงิน', 'Finance Costs', 'expense', 'opex', 'debit', '50000', 1, 1],
      ['55000', 'ภาษีเงินได้นิติบุคคล', 'Corporate Income Tax', 'expense', 'opex', 'debit', '50000', 0, 1],
      ['57000', 'ค่าใช้จ่ายจากการดำเนินงานที่ยกเลิก', 'Expenses from Discontinued Operations', 'expense', 'opex', 'debit', '50000', 1, 1],
      ['58000', 'ค่าเสื่อมราคา ด้อยค่า และการตีราคา', 'Depreciation & Amortization Expenses', 'expense', 'opex', 'debit', '50000', 1, 1],
      ['58010', 'ค่าเสื่อมราคาสินทรัพย์', 'Depreciation Expense', 'expense', 'opex', 'debit', '58000', 0, 1],
      ['59000', 'ค่าใช้จ่ายอื่น', 'Other Expenses', 'expense', 'opex', 'debit', '50000', 1, 1]
    ];

    const insCoa = db.prepare(
      `INSERT OR IGNORE INTO chart_of_accounts (
         code, name, name_en, account_type, sub_type, normal_side, parent_code, is_control, is_system
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const syncParentMeta = db.prepare(
      `UPDATE chart_of_accounts
       SET parent_code = CASE WHEN parent_code IS NULL OR parent_code = '' THEN ? ELSE parent_code END,
           is_control = ?,
           is_system = 1
       WHERE code = ?`
    );
    if (getSetting('coa_seed_defaults', '1') !== '0') {
      for (const row of dbdTreeCoa) {
        insCoa.run(...row);
        syncParentMeta.run(row[6], row[7], row[0]);
      }
    }

    // Preserve postable system accounts used by Auto-GL. COA imports or manual edits
    // must not turn these into control/folder accounts.
    const autoGlPostableCodes = [
      '11101', '11102', '11120', '11301', '11310', '11320',
      '11501', '17101', '17102', '17103', '18601',
      '21301', '21310', '21901', '27101', '27102', '27103',
      '41101', '41201', '49010',
      '51111', '51210', '51211', '52011', '53011', '53050',
      '53151', '53211', '53990', '58010'
    ];
    const coaRowByCode = new Map(dbdTreeCoa.map((row) => [row[0], row]));
    const requiredCoaCodes = new Set(autoGlPostableCodes);

    for (const code of autoGlPostableCodes) {
      let current = coaRowByCode.get(code);
      while (current) {
        requiredCoaCodes.add(current[0]);
        current = current[6] ? coaRowByCode.get(current[6]) : null;
      }
    }

    for (const code of requiredCoaCodes) {
      const row = coaRowByCode.get(code);
      if (!row) continue;
      insCoa.run(...row);
      syncParentMeta.run(row[6], row[7], row[0]);
    }

    const enforcePostable = db.prepare(
      `UPDATE chart_of_accounts
       SET is_control = 0, is_active = 1, is_system = 1
       WHERE code = ?`
    );
    for (const code of autoGlPostableCodes) {
      enforcePostable.run(code);
    }
  });
}

function initProjectsAndDocumentTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_code TEXT NOT NULL UNIQUE,
      project_name TEXT NOT NULL,
      customer_partner_id INTEGER NULL,
      registry_contract_id INTEGER NULL,
      project_manager_user_id INTEGER NULL,
      status TEXT NOT NULL DEFAULT 'planning'
        CHECK(status IN ('planning', 'active', 'on_hold', 'completed', 'cancelled')),
      start_date TEXT DEFAULT '',
      planned_end_date TEXT DEFAULT '',
      actual_end_date TEXT DEFAULT '',
      contract_value_satang INTEGER NOT NULL DEFAULT 0 CHECK(contract_value_satang >= 0),
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (customer_partner_id) REFERENCES partners(id) ON DELETE RESTRICT,
      FOREIGN KEY (registry_contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (project_manager_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS project_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      project_role TEXT NOT NULL
        CHECK(project_role IN ('project_manager', 'sales', 'site', 'purchase', 'finance', 'viewer')),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
      assigned_by INTEGER NULL,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(project_id, user_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS project_cost_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cost_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      cost_type TEXT NOT NULL
        CHECK(cost_type IN ('material', 'labor', 'subcontract', 'equipment', 'overhead', 'revenue', 'other')),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS project_change_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      vo_number TEXT NOT NULL,
      title TEXT NOT NULL,
      reason TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK(status IN ('draft', 'pending_approval', 'approved', 'rejected', 'void')),
      submitted_at TEXT DEFAULT '',
      approved_at TEXT DEFAULT '',
      approved_by_user_id INTEGER NULL,
      rejection_reason TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(project_id, vo_number),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT,
      FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS project_budget_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      version_no INTEGER NOT NULL CHECK(version_no > 0),
      version_type TEXT NOT NULL
        CHECK(version_type IN ('baseline', 'variation', 'reforecast')),
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK(status IN ('draft', 'pending_approval', 'approved', 'rejected', 'superseded', 'void')),
      source_change_order_id INTEGER NULL,
      effective_date TEXT DEFAULT '',
      approved_at TEXT DEFAULT '',
      approved_by_user_id INTEGER NULL,
      created_by INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(project_id, version_no),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT,
      FOREIGN KEY (source_change_order_id) REFERENCES project_change_orders(id) ON DELETE RESTRICT,
      FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_project_budget_single_baseline
      ON project_budget_versions(project_id)
      WHERE version_type = 'baseline';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_project_budget_change_order
      ON project_budget_versions(source_change_order_id)
      WHERE source_change_order_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS project_budget_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      budget_version_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL CHECK(line_no > 0),
      cost_code_id INTEGER NULL,
      item_name TEXT NOT NULL,
      description TEXT DEFAULT '',
      quantity REAL NOT NULL DEFAULT 0 CHECK(quantity >= 0),
      unit TEXT DEFAULT '',
      unit_rate_satang INTEGER NOT NULL DEFAULT 0 CHECK(unit_rate_satang >= 0),
      budget_amount_satang INTEGER NOT NULL DEFAULT 0 CHECK(budget_amount_satang >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(budget_version_id, line_no),
      FOREIGN KEY (budget_version_id) REFERENCES project_budget_versions(id) ON DELETE CASCADE,
      FOREIGN KEY (cost_code_id) REFERENCES project_cost_codes(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS project_change_order_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      change_order_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL CHECK(line_no > 0),
      source_budget_line_id INTEGER NULL,
      cost_code_id INTEGER NULL,
      line_type TEXT NOT NULL CHECK(line_type IN ('add', 'omit', 'modify')),
      item_name TEXT NOT NULL,
      description TEXT DEFAULT '',
      quantity_delta REAL NOT NULL DEFAULT 0,
      unit TEXT DEFAULT '',
      unit_rate_satang INTEGER NOT NULL DEFAULT 0 CHECK(unit_rate_satang >= 0),
      amount_delta_satang INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(change_order_id, line_no),
      FOREIGN KEY (change_order_id) REFERENCES project_change_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (source_budget_line_id) REFERENCES project_budget_lines(id) ON DELETE SET NULL,
      FOREIGN KEY (cost_code_id) REFERENCES project_cost_codes(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS project_milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      milestone_no INTEGER NOT NULL CHECK(milestone_no > 0),
      title TEXT NOT NULL,
      due_date TEXT DEFAULT '',
      planned_amount_satang INTEGER NOT NULL DEFAULT 0 CHECK(planned_amount_satang >= 0),
      status TEXT NOT NULL DEFAULT 'not_started'
        CHECK(status IN ('not_started', 'in_progress', 'submitted', 'accepted', 'late', 'cancelled')),
      completed_at TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(project_id, milestone_no),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS project_guarantees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      guarantee_type TEXT NOT NULL
        CHECK(guarantee_type IN ('bid', 'performance', 'advance', 'warranty')),
      reference_no TEXT NOT NULL,
      issuer TEXT DEFAULT '',
      beneficiary TEXT DEFAULT '',
      amount_satang INTEGER NOT NULL DEFAULT 0 CHECK(amount_satang >= 0),
      issue_date TEXT DEFAULT '',
      expiry_date TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active'
        CHECK(status IN ('active', 'released', 'expired', 'claimed')),
      released_at TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS project_retention_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      sale_doc_id INTEGER NULL,
      transaction_type TEXT NOT NULL
        CHECK(transaction_type IN ('withheld', 'released', 'adjustment_increase', 'adjustment_decrease')),
      amount_satang INTEGER NOT NULL CHECK(
        (transaction_type IN ('withheld', 'adjustment_increase') AND amount_satang > 0)
        OR (transaction_type IN ('released', 'adjustment_decrease') AND amount_satang < 0)
      ),
      transaction_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE RESTRICT,
      FOREIGN KEY (sale_doc_id) REFERENCES sale_documents(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_projects_customer ON projects(customer_partner_id);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
    CREATE INDEX IF NOT EXISTS idx_projects_contract ON projects(registry_contract_id);
    CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_project_budget_status ON project_budget_versions(project_id, status);
    CREATE INDEX IF NOT EXISTS idx_project_budget_lines_cost_code ON project_budget_lines(cost_code_id);
    CREATE INDEX IF NOT EXISTS idx_project_change_orders_status ON project_change_orders(project_id, status);
    CREATE INDEX IF NOT EXISTS idx_project_milestones_due ON project_milestones(due_date, status);
    CREATE INDEX IF NOT EXISTS idx_project_guarantees_expiry ON project_guarantees(expiry_date, status);
    CREATE INDEX IF NOT EXISTS idx_project_retention_project_date
      ON project_retention_transactions(project_id, transaction_date);
    CREATE INDEX IF NOT EXISTS idx_project_retention_sale_doc ON project_retention_transactions(sale_doc_id);
  `);

  // =========================================================
  // PPIT Sale ERP Module 1 Migrations (Subcontractors, SO, PR, WO, PV, Stock Issues, Cash Advance, Running Numbers)
  // =========================================================
  const ensureCols = (tableName, cols) => {
    const existing = new Set(db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name));
    for (const [col, def] of cols) {
      if (!existing.has(col)) {
        db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${col} ${def};`);
      }
    }
  };

  // 1. Expand partners.partner_role to allow 'subcontractor' & 'all'
  const partnersMeta = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'partners'`).get();
  if (partnersMeta?.sql && !partnersMeta.sql.includes("'subcontractor'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      withImmediateTx(() => {
        db.exec(`
          DROP TRIGGER IF EXISTS trg_contracts_link_partner_ins;
          DROP TRIGGER IF EXISTS trg_contracts_link_partner_upd;
        `);
        const newSql = partnersMeta.sql
          .replace(/CREATE TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+["`]?partners["`]?/i, 'CREATE TABLE partners_new')
          .replace(
            /CHECK\s*\(\s*partner_role\s+IN\s*\([^)]+\)\s*\)/i,
            "CHECK(partner_role IN ('customer', 'vendor', 'both', 'subcontractor', 'all'))"
          );
        db.exec(newSql);
        const newCols = new Set(db.prepare(`PRAGMA table_info(partners_new)`).all().map((c) => c.name));
        const oldCols = db.prepare(`PRAGMA table_info(partners)`).all().map((c) => c.name).filter((c) => newCols.has(c));
        const colList = oldCols.join(', ');
        db.exec(`INSERT INTO partners_new (${colList}) SELECT ${colList} FROM partners;`);
        db.exec(`DROP TABLE partners; ALTER TABLE partners_new RENAME TO partners;`);
        db.exec(`
          CREATE INDEX IF NOT EXISTS idx_partners_sector ON partners(sector);
          CREATE INDEX IF NOT EXISTS idx_partners_role ON partners(partner_role);
          CREATE INDEX IF NOT EXISTS idx_partners_name ON partners(name);
          CREATE INDEX IF NOT EXISTS idx_partners_tax ON partners(tax_id);
          CREATE TRIGGER trg_contracts_link_partner_ins AFTER INSERT ON contracts
          WHEN NEW.partner_id IS NULL
          BEGIN
            UPDATE contracts SET partner_id = ${partnerMatchSql('NEW.agency')} WHERE id = NEW.id;
          END;
          CREATE TRIGGER trg_contracts_link_partner_upd AFTER UPDATE OF agency ON contracts
          WHEN OLD.agency IS NOT NEW.agency AND (NEW.partner_id IS NULL OR NEW.partner_id = OLD.partner_id)
          BEGIN
            UPDATE contracts SET partner_id = ${partnerMatchSql('NEW.agency')} WHERE id = NEW.id;
          END;
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // 2. Expand sale_documents to support 'SO' + Project & Approval fields
  const saleDocsMeta = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sale_documents'`).get();
  if (saleDocsMeta?.sql && !saleDocsMeta.sql.includes("'SO'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      withImmediateTx(() => {
        const newSql = saleDocsMeta.sql
          .replace(/CREATE TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+["`]?sale_documents["`]?/i, 'CREATE TABLE sale_documents_new')
          .replace(
            /CHECK\s*\(\s*doc_type\s+IN\s*\([^)]+\)\s*\)/i,
            "CHECK(doc_type IN ('QT', 'SO', 'DO', 'BL', 'IV', 'TX', 'RC', 'CN', 'DN'))"
          );
        db.exec(newSql);
        const newCols = new Set(db.prepare(`PRAGMA table_info(sale_documents_new)`).all().map((c) => c.name));
        const oldCols = db.prepare(`PRAGMA table_info(sale_documents)`).all().map((c) => c.name).filter((c) => newCols.has(c));
        const colList = oldCols.join(', ');
        db.exec(`INSERT INTO sale_documents_new (${colList}) SELECT ${colList} FROM sale_documents;`);
        db.exec(`DROP TABLE sale_documents; ALTER TABLE sale_documents_new RENAME TO sale_documents;`);
        db.exec(`
          CREATE INDEX IF NOT EXISTS idx_sale_docs_type ON sale_documents(doc_type);
          CREATE INDEX IF NOT EXISTS idx_sale_docs_status ON sale_documents(status);
          CREATE INDEX IF NOT EXISTS idx_sale_docs_date ON sale_documents(doc_date);
          CREATE INDEX IF NOT EXISTS idx_sale_docs_due ON sale_documents(due_date);
          CREATE INDEX IF NOT EXISTS idx_sale_docs_partner ON sale_documents(partner_id);
          CREATE INDEX IF NOT EXISTS idx_sale_docs_contract ON sale_documents(contract_id);
          CREATE INDEX IF NOT EXISTS idx_sale_docs_source ON sale_documents(source_doc_id);
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // 2b. Remove legacy REFERENCES employees(id) / _ppit_ref_employees(id) FK on sale_documents so sale_employees IDs save cleanly
  ensureSaleDocumentsEmployeeFkDropped('main');

  ensureCols('sale_documents', [
    ['project_id', 'INTEGER NULL'],
    ['sales_order_id', 'INTEGER NULL'],
    ['is_cash_sale', 'INTEGER DEFAULT 0'],
    ['approval_status', "TEXT NOT NULL DEFAULT 'draft'"],
    ['rejection_reason', "TEXT DEFAULT ''"]
  ]);
  db.exec(`
    UPDATE sale_documents
    SET approval_status = CASE
      WHEN COALESCE(approved_at, '') != '' OR status IN ('อนุมัติแล้ว', 'รอรับชำระ', 'ชำระบางส่วน', 'รับชำระครบแล้ว') THEN 'approved'
      WHEN status = 'รออนุมัติ' THEN 'pending_approval'
      WHEN status = 'ส่งกลับแก้ไข' THEN 'rejected'
      ELSE 'draft'
    END
    WHERE approval_status = 'draft'
      AND (COALESCE(approved_at, '') != '' OR status IN ('รออนุมัติ', 'ส่งกลับแก้ไข', 'อนุมัติแล้ว', 'รอรับชำระ', 'ชำระบางส่วน', 'รับชำระครบแล้ว'));
  `);
  ensureCols('sale_document_items', [
    ['cost_code_id', 'INTEGER NULL'],
    ['source_item_id', 'INTEGER NULL'],
    ['converted_qty', 'REAL DEFAULT 0']
  ]);

  // 3. Expand purchase_documents to support 'PR', 'WO', 'EXP_CN' + Project, Retention & Approval fields
  const purDocsMeta = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'purchase_documents'`).get();
  if (purDocsMeta?.sql && !purDocsMeta.sql.includes("'WO'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      withImmediateTx(() => {
        const newSql = purDocsMeta.sql
          .replace(/CREATE TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+["`]?purchase_documents["`]?/i, 'CREATE TABLE purchase_documents_new')
          .replace(
            /CHECK\s*\(\s*doc_type\s+IN\s*\([^)]+\)\s*\)/i,
            "CHECK(doc_type IN ('PR', 'PO', 'WO', 'EXP', 'AP', 'EXP_CN'))"
          );
        db.exec(newSql);
        const newCols = new Set(db.prepare(`PRAGMA table_info(purchase_documents_new)`).all().map((c) => c.name));
        const oldCols = db.prepare(`PRAGMA table_info(purchase_documents)`).all().map((c) => c.name).filter((c) => newCols.has(c));
        const colList = oldCols.join(', ');
        db.exec(`INSERT INTO purchase_documents_new (${colList}) SELECT ${colList} FROM purchase_documents;`);
        db.exec(`DROP TABLE purchase_documents; ALTER TABLE purchase_documents_new RENAME TO purchase_documents;`);
        db.exec(`
          CREATE INDEX IF NOT EXISTS idx_pur_docs_type ON purchase_documents(doc_type);
          CREATE INDEX IF NOT EXISTS idx_pur_docs_date ON purchase_documents(doc_date);
          CREATE INDEX IF NOT EXISTS idx_pur_docs_period ON purchase_documents(tax_period);
          CREATE INDEX IF NOT EXISTS idx_pur_docs_partner ON purchase_documents(partner_id);
          CREATE INDEX IF NOT EXISTS idx_pur_docs_contract ON purchase_documents(contract_id);
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  ensureCols('purchase_documents', [
    ['project_id', 'INTEGER NULL'],
    ['source_boq_version_id', 'INTEGER NULL'],
    ['source_pr_id', 'INTEGER NULL'],
    ['approval_status', "TEXT NOT NULL DEFAULT 'draft'"],
    ['approved_at', "TEXT DEFAULT ''"],
    ['approved_by_user_id', 'INTEGER NULL'],
    ['rejection_reason', "TEXT DEFAULT ''"],
    ['retention_rate', 'REAL DEFAULT 0'],
    ['retention_amount', 'REAL DEFAULT 0'],
    ['work_progress_pct', 'REAL DEFAULT 0'],
    ['contract_ref', "TEXT DEFAULT ''"]
  ]);
  db.exec(`
    UPDATE purchase_documents
    SET approval_status = CASE
      WHEN COALESCE(approved_at, '') != '' OR status IN ('อนุมัติสั่งซื้อ', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'รอชำระ', 'ชำระแล้ว') THEN 'approved'
      WHEN status = 'รออนุมัติ' THEN 'pending_approval'
      WHEN status = 'ส่งกลับแก้ไข' THEN 'rejected'
      ELSE 'draft'
    END
    WHERE approval_status = 'draft'
      AND (COALESCE(approved_at, '') != '' OR status IN ('รออนุมัติ', 'ส่งกลับแก้ไข', 'อนุมัติสั่งซื้อ', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'รอชำระ', 'ชำระแล้ว'));
  `);
  ensureCols('purchase_document_items', [
    ['cost_code_id', 'INTEGER NULL'],
    ['source_budget_line_id', 'INTEGER NULL'],
    ['source_pr_item_id', 'INTEGER NULL'],
    ['converted_qty', 'REAL DEFAULT 0']
  ]);

  ensureCols('delivery_orders', [
    ['project_id', 'INTEGER NULL'],
    ['sales_order_id', 'INTEGER NULL']
  ]);
  ensureCols('goods_receipts', [
    ['gr_type', "TEXT NOT NULL DEFAULT 'goods'"]
  ]);
  ensureCols('journal_lines', [
    ['project_id', 'INTEGER NULL'],
    ['cost_code_id', 'INTEGER NULL']
  ]);
  ensureCols('project_milestones', [
    ['sale_order_id', 'INTEGER NULL'],
    ['billed_doc_id', 'INTEGER NULL']
  ]);
  ensureCols('sale_payments', [
    ['bank_account_id', 'INTEGER NULL']
  ]);

  // 4. Create new ERP tables: document_sequences, stock_issues, payment_vouchers, petty_cash, cash_advances
  db.exec(`
    CREATE TABLE IF NOT EXISTS document_sequences (
      doc_type TEXT PRIMARY KEY,
      doc_label TEXT NOT NULL,
      prefix TEXT NOT NULL,
      year_digits INTEGER NOT NULL DEFAULT 2,
      separator TEXT NOT NULL DEFAULT '-',
      seq_digits INTEGER NOT NULL DEFAULT 4,
      next_seq INTEGER NOT NULL DEFAULT 1,
      reset_yearly INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS stock_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_number TEXT UNIQUE NOT NULL,
      issue_date TEXT NOT NULL,
      project_id INTEGER NULL,
      contract_id INTEGER NULL,
      requested_by_user_id INTEGER NULL,
      issued_by_user_id INTEGER NULL,
      status TEXT NOT NULL DEFAULT 'เบิกใช้งานแล้ว',
      total_qty REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      void_reason TEXT DEFAULT '',
      voided_at TEXT DEFAULT '',
      voided_by INTEGER NULL,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS stock_issue_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      line_no INTEGER NOT NULL DEFAULT 1,
      product_id INTEGER NULL,
      cost_code_id INTEGER NULL,
      sku TEXT DEFAULT '',
      item_name TEXT NOT NULL,
      qty REAL NOT NULL DEFAULT 1,
      unit TEXT DEFAULT 'หน่วย',
      unit_cost REAL DEFAULT 0,
      line_cost REAL DEFAULT 0,
      serial_numbers TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      FOREIGN KEY (issue_id) REFERENCES stock_issues(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      FOREIGN KEY (cost_code_id) REFERENCES project_cost_codes(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payment_vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pv_number TEXT UNIQUE NOT NULL,
      pv_date TEXT NOT NULL,
      partner_id INTEGER NULL,
      payee_name TEXT NOT NULL,
      payee_tax_id TEXT DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT 'โอนเงินธนาคาร',
      bank_account_id INTEGER NULL,
      petty_cash_fund_id INTEGER NULL,
      payment_ref TEXT DEFAULT '',
      gross_amount REAL DEFAULT 0,
      wht_amount REAL DEFAULT 0,
      net_paid REAL DEFAULT 0,
      wht_cert_no TEXT DEFAULT '',
      wht_form_type TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'จ่ายแล้ว',
      notes TEXT DEFAULT '',
      payment_details_json TEXT DEFAULT '{}',
      void_reason TEXT DEFAULT '',
      voided_at TEXT DEFAULT '',
      voided_by INTEGER NULL,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL,
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payment_voucher_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pv_id INTEGER NOT NULL,
      purchase_doc_id INTEGER NOT NULL,
      allocated_amount REAL NOT NULL DEFAULT 0,
      wht_deducted REAL NOT NULL DEFAULT 0,
      retention_deducted REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (pv_id) REFERENCES payment_vouchers(id) ON DELETE CASCADE,
      FOREIGN KEY (purchase_doc_id) REFERENCES purchase_documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS petty_cash_funds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fund_code TEXT UNIQUE NOT NULL,
      fund_name TEXT NOT NULL,
      custodian_employee_id INTEGER NULL,
      account_code TEXT DEFAULT '1103',
      limit_amount REAL DEFAULT 0,
      current_balance REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (custodian_employee_id) REFERENCES employees(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS petty_cash_vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_no TEXT UNIQUE NOT NULL,
      fund_id INTEGER NOT NULL,
      voucher_date TEXT NOT NULL,
      voucher_type TEXT NOT NULL CHECK(voucher_type IN ('expense', 'replenish')) DEFAULT 'expense',
      project_id INTEGER NULL,
      cost_code_id INTEGER NULL,
      purchase_doc_id INTEGER NULL,
      payee_name TEXT DEFAULT '',
      description TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      vat_amount REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'บันทึกแล้ว',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (fund_id) REFERENCES petty_cash_funds(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
      FOREIGN KEY (cost_code_id) REFERENCES project_cost_codes(id) ON DELETE SET NULL,
      FOREIGN KEY (purchase_doc_id) REFERENCES purchase_documents(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS cash_advances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advance_no TEXT UNIQUE NOT NULL,
      advance_date TEXT NOT NULL,
      employee_id INTEGER NULL,
      requester_name TEXT NOT NULL,
      project_id INTEGER NULL,
      purpose TEXT NOT NULL,
      amount_requested REAL NOT NULL DEFAULT 0,
      amount_cleared REAL DEFAULT 0,
      amount_returned REAL DEFAULT 0,
      bank_account_id INTEGER NULL,
      approval_status TEXT NOT NULL DEFAULT 'draft',
      status TEXT NOT NULL DEFAULT 'ร่าง',
      approved_by_user_id INTEGER NULL,
      approved_at TEXT DEFAULT '',
      disbursed_at TEXT DEFAULT '',
      cleared_at TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_stock_issues_project ON stock_issues(project_id);
    CREATE INDEX IF NOT EXISTS idx_pv_date ON payment_vouchers(pv_date);
    CREATE INDEX IF NOT EXISTS idx_pv_partner ON payment_vouchers(partner_id);
    CREATE INDEX IF NOT EXISTS idx_pcv_fund ON petty_cash_vouchers(fund_id, voucher_date);
    CREATE INDEX IF NOT EXISTS idx_adv_project ON cash_advances(project_id, status);

    CREATE TABLE IF NOT EXISTS print_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_code TEXT UNIQUE NOT NULL,
      template_name TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      header_title_th TEXT DEFAULT '',
      header_title_en TEXT DEFAULT '',
      paper_size TEXT NOT NULL DEFAULT 'A4',
      accent_color TEXT DEFAULT '#4f46e5',
      show_logo INTEGER DEFAULT 1,
      show_tax_id INTEGER DEFAULT 1,
      show_qr_promptpay INTEGER DEFAULT 1,
      show_signature INTEGER DEFAULT 1,
      signer_label_1 TEXT DEFAULT 'ผู้จัดทำเอกสาร',
      signer_label_2 TEXT DEFAULT 'ผู้ตรวจสอบ / ผู้อนุมัติ',
      signer_label_3 TEXT DEFAULT 'ผู้รับสินค้า / ผู้รับเงิน',
      terms_text TEXT DEFAULT '',
      footer_note TEXT DEFAULT '',
      custom_fields_json TEXT DEFAULT '[]',
      layout_json TEXT DEFAULT NULL,
      is_default INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_by INTEGER NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  ensurePrintLayoutColumn('main');
  const pvColsAfterSchema = new Set(db.prepare(`PRAGMA table_info(payment_vouchers)`).all().map((c) => c.name));
  if (!pvColsAfterSchema.has('payment_details_json')) {
    db.exec(`ALTER TABLE payment_vouchers ADD COLUMN payment_details_json TEXT DEFAULT '{}';`);
  }

  const defaultTemplates = [
    ['TPL-QT-STD', 'แบบพิมพ์ใบเสนอราคา มาตรฐาน A4', 'QT', 'ใบเสนอราคา', 'QUOTATION', '#4f46e5', 1, 'ผู้เสนอราคา', 'ผู้อนุมัติ', 'ลูกค้าลงนามอนุมัติ', 'ยืนราคา 30 วัน นับจากวันที่เสนอราคา'],
    ['TPL-SO-STD', 'แบบพิมพ์สัญญาจ้าง / ใบสั่งขาย มาตรฐาน A4', 'SO', 'สัญญาจ้าง / ใบสั่งขาย', 'SALES ORDER / CONTRACT', '#4f46e5', 1, 'ผู้จัดทำสัญญา', 'ผู้อนุมัติ', 'ผู้ว่าจ้าง / ลูกค้า', 'เงื่อนไขการส่งมอบและการชำระเงินเป็นไปตามงวดงานที่ระบุ'],
    ['TPL-DO-STD', 'แบบพิมพ์ใบส่งสินค้า มาตรฐาน A4', 'DO', 'ใบส่งสินค้า', 'DELIVERY ORDER', '#0369a1', 1, 'ผู้จัดสินค้า', 'ผู้ส่งสินค้า', 'ผู้รับสินค้า', 'กรุณาตรวจสอบรายการและจำนวนสินค้าก่อนลงนามรับสินค้า'],
    ['TPL-BL-STD', 'แบบพิมพ์ใบวางบิล มาตรฐาน A4', 'BL', 'ใบวางบิล', 'BILLING NOTE', '#4f46e5', 1, 'ผู้วางบิล', 'ผู้อนุมัติ', 'ผู้รับวางบิล', 'กรุณาระบุเลขที่ใบวางบิลเมื่อชำระเงิน'],
    ['TPL-CN-STD', 'แบบพิมพ์ใบลดหนี้ขาย มาตรฐาน A4', 'CN', 'ใบลดหนี้', 'CREDIT NOTE', '#be123c', 1, 'ผู้จัดทำใบลดหนี้', 'ผู้อนุมัติ', 'ผู้รับใบลดหนี้', 'กรุณาตรวจสอบยอดลดหนี้กับเอกสารอ้างอิง'],
    ['TPL-DN-STD', 'แบบพิมพ์ใบเพิ่มหนี้ขาย มาตรฐาน A4', 'DN', 'ใบเพิ่มหนี้', 'DEBIT NOTE', '#b45309', 1, 'ผู้จัดทำใบเพิ่มหนี้', 'ผู้อนุมัติ', 'ผู้รับใบเพิ่มหนี้', 'กรุณาตรวจสอบยอดเพิ่มหนี้กับเอกสารอ้างอิง'],
    ['TPL-IV-STD', 'แบบพิมพ์ใบแจ้งหนี้ มาตรฐาน A4', 'IV', 'ใบแจ้งหนี้ / ใบวางบิล', 'INVOICE', '#4f46e5', 1, 'ผู้วางบิล', 'ผู้มีอำนาจลงนาม', 'ผู้รับวางบิล', 'กรุณาชำระเงินภายในกำหนดและส่งหลักฐานการโอนให้ฝ่ายบัญชี'],
    ['TPL-TX-STD', 'แบบพิมพ์ใบกำกับภาษี มาตรฐาน A4', 'TX', 'ใบกำกับภาษี / ใบส่งของ', 'TAX INVOICE', '#059669', 1, 'ผู้จัดทำ', 'ผู้มีอำนาจลงนาม', 'ผู้รับสินค้า / บริการ', 'ได้รับสินค้า/บริการครบถ้วนถูกต้องตามรายการข้างต้น'],
    ['TPL-RC-STD', 'แบบพิมพ์ใบเสร็จรับเงิน มาตรฐาน A4', 'RC', 'ใบเสร็จรับเงิน / ใบกำกับภาษี', 'RECEIPT', '#059669', 1, 'ผู้รับเงิน', 'ผู้ตรวจสอบ', 'ผู้จ่ายเงิน', 'ใบเสร็จรับเงินฉบับนี้จะสมบูรณ์ต่อเมื่อได้รับเงินเข้าบัญชีเรียบร้อยแล้ว'],
    ['TPL-PR-STD', 'แบบพิมพ์ใบขอซื้อ / ขอจ้าง มาตรฐาน A4', 'PR', 'ใบขอซื้อ / ขอจ้าง', 'PURCHASE REQUISITION', '#0284c7', 1, 'ผู้ขอซื้อ / ผู้ขอจ้าง', 'หัวหน้าโครงการ / ผู้อนุมัติ', 'ฝ่ายจัดซื้อ', 'เอกสารภายในสำหรับขออนุมัติจัดซื้อ/จัดจ้าง'],
    ['TPL-PO-STD', 'แบบพิมพ์ใบสั่งซื้อ มาตรฐาน A4', 'PO', 'ใบสั่งซื้อสินค้า / บริการ', 'PURCHASE ORDER', '#059669', 1, 'ผู้จัดทำ / จัดซื้อ', 'ผู้อนุมัติสั่งซื้อ', 'ผู้ขายรับทราบคำสั่งซื้อ', 'โปรดระบุเลขที่ PO ในใบส่งของและใบกำกับภาษีทุกครั้ง'],
    ['TPL-WO-STD', 'แบบพิมพ์ใบสั่งจ้างเหมาช่วง มาตรฐาน A4', 'WO', 'ใบสั่งจ้างเหมาช่วง (Sub-contract)', 'WORK ORDER', '#d97706', 1, 'วิศวกร / ผู้จัดทำ', 'ผู้อนุมัติจ้างเหมา', 'ผู้รับเหมาช่วง', 'การเบิกจ่ายงวดงานและหักเงินประกันผลงานเป็นไปตามข้อตกลง'],
    ['TPL-GR-STD', 'แบบพิมพ์ใบรับเข้า / ตรวจรับงานจ้าง มาตรฐาน A4', 'GR', 'ใบรับสินค้าเข้าคลัง / ตรวจรับงาน', 'GOODS RECEIPT', '#059669', 1, 'ผู้ตรวจรับ / คลังสินค้า', 'หัวหน้าคลัง / วิศวกร', 'ผู้ส่งมอบ', 'ตรวจนับจำนวนและสภาพสินค้าเรียบร้อยแล้ว'],
    ['TPL-ISS-STD', 'แบบพิมพ์ใบเบิกวัสดุเข้าโครงการ มาตรฐาน A4', 'ISS', 'ใบเบิกใช้วัสดุเข้าโครงการ', 'MATERIAL ISSUE', '#e11d48', 1, 'ผู้เบิกวัสดุ', 'วิศวกร / ผู้อนุมัติ', 'เจ้าหน้าที่คลังสินค้า', 'เบิกจ่ายวัสดุเพื่อใช้งานในโครงการที่ระบุเท่านั้น'],
    ['TPL-EXP-STD', 'แบบพิมพ์ใบสำคัญบันทึกค่าใช้จ่าย / บิลซื้อ มาตรฐาน A4', 'EXP', 'ใบสำคัญบันทึกค่าใช้จ่าย / บิลซื้อ', 'EXPENSE VOUCHER', '#065f46', 1, 'ผู้บันทึกบัญชี / ผู้จัดทำ', 'ผู้ตรวจสอบ', 'ผู้อนุมัติ', 'ตรวจสอบเอกสารใบแจ้งหนี้/ใบกำกับภาษีของผู้ขายถูกต้องแล้ว'],
    ['TPL-ECN-STD', 'แบบพิมพ์ใบลดหนี้ / ส่งคืนฝั่งซื้อ มาตรฐาน A4', 'EXP_CN', 'ใบลดหนี้ / ส่งคืนฝั่งซื้อ', 'PURCHASE CREDIT NOTE', '#be123c', 1, 'ผู้บันทึกบัญชี', 'ผู้ตรวจสอบ', 'ผู้อนุมัติ', 'บันทึกปรับลดยอดเจ้าหนี้และภาษีซื้อตามเอกสารใบลดหนี้ผู้ขาย'],
    ['TPL-PV-STD', 'แบบพิมพ์ใบสำคัญจ่าย มาตรฐาน A4', 'PV', 'ใบสำคัญจ่าย', 'PAYMENT VOUCHER', '#0f766e', 1, 'ผู้จัดทำ / บัญชี', 'ผู้อนุมัติจ่าย', 'ผู้รับเงิน', 'จ่ายชำระหนี้ครบถ้วนตามบิลที่แนบพร้อมใบสำคัญจ่าย'],
    ['TPL-PCV-STD', 'แบบพิมพ์ใบสำคัญเงินสดย่อย มาตรฐาน A4', 'PCV', 'ใบสำคัญจ่าย / เบิกชดเชยเงินสดย่อย', 'PETTY CASH VOUCHER', '#0d9488', 1, 'ผู้เบิก / ผู้รับเงิน', 'ผู้รักษาเงินสดย่อย', 'ผู้อนุมัติ', 'แนบใบเสร็จรับเงินหรือบิลเงินสดประกอบการเบิกจ่ายทุกครั้ง'],
    ['TPL-ADV-STD', 'แบบพิมพ์ใบเบิก / เคลียร์เงินทดรองหน้างาน มาตรฐาน A4', 'ADV', 'ใบเบิกเงินทดรองหน้างาน / ใบเคลียร์เงินทดรอง', 'CASH ADVANCE VOUCHER', '#4338ca', 1, 'ผู้ขอเบิกเงินทดรอง', 'หัวหน้าโครงการ / ผู้ตรวจสอบ', 'ผู้อนุมัติ / การเงิน', 'กรุณานำใบเสร็จมาเคลียร์ยอดเงินทดรองภายในกำหนดหลังเสร็จภารกิจ'],
    ['TPL-JV-STD', 'แบบพิมพ์ใบสำคัญการลงบัญชี (สมุดรายวัน) มาตรฐาน A4', 'JV', 'ใบสำคัญการลงบัญชี (สมุดรายวัน)', 'JOURNAL VOUCHER', '#1e40af', 1, 'ผู้ลงบัญชี', 'ผู้ตรวจทาน', 'สมุห์บัญชี / ผู้อนุมัติ', 'ตรวจสอบยอดเดบิตและเครดิตสมดุลตามหลักการบัญชีคู่เรียบร้อยแล้ว']
  ];
  db.exec(`CREATE TABLE IF NOT EXISTS accounting_form_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doc_type TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    snapshot TEXT NOT NULL
  )`);
  const accountingForms = [...require('../ppit-sale/server/accountingForms'), ...require('../ppit-sale/server/operationForms')];
  for (const form of accountingForms) {
    if (form.id === 'JV') continue;
    defaultTemplates.push([
      `TPL-${form.id}-STD`, form.title, form.id, form.title, form.en || '', '#0f766e', 1,
      'ผู้จัดทำ', 'ผู้ตรวจสอบ', 'ผู้อนุมัติ', ''
    ]);
  }
  const insTpl = db.prepare(
    `INSERT OR IGNORE INTO print_templates (
      template_code, template_name, doc_type, header_title_th, header_title_en, accent_color,
      is_default, signer_label_1, signer_label_2, signer_label_3, terms_text, show_qr_promptpay
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const existingDefault = db.prepare('SELECT 1 FROM print_templates WHERE doc_type = ? AND is_default = 1');
  for (const template of defaultTemplates) {
    const type = template[2];
    if (existingDefault.get(type)) template[6] = 0;
    insTpl.run(...template, ['CN', 'DO'].includes(type) || accountingForms.some(form => form.id === type) ? 0 : 1);
  }

  // Seed default document running number sequences
  const defaultSequences = [
    ['QT', 'ใบเสนอราคา (Quotation)', 'PPIT-QT', 2, '-', 4],
    ['SO', 'สัญญาจ้าง / ใบสั่งขาย (Sales Order)', 'PPIT-SO', 2, '-', 4],
    ['DO', 'ใบส่งของ / ส่งมอบงาน (Delivery Order)', 'PPIT-DO', 2, '-', 4],
    ['BL', 'ใบวางบิล (Billing Note)', 'PPIT-BL', 2, '-', 4],
    ['IV', 'ใบแจ้งหนี้ (Invoice)', 'PPIT-IV', 2, '-', 4],
    ['TX', 'ใบกำกับภาษี (Tax Invoice)', 'PPIT-TX', 2, '-', 4],
    ['RC', 'ใบเสร็จรับเงิน (Receipt)', 'PPIT-RC', 2, '-', 4],
    ['CN', 'ใบลดหนี้ขาย (Credit Note)', 'PPIT-CN', 2, '-', 4],
    ['DN', 'ใบเพิ่มหนี้ขาย (Debit Note)', 'PPIT-DN', 2, '-', 4],
    ['PR', 'ใบขอซื้อ / ขอจ้าง (Purchase Requisition)', 'PPIT-PR', 2, '-', 4],
    ['PO', 'ใบสั่งซื้อ (Purchase Order)', 'PPIT-PO', 2, '-', 4],
    ['WO', 'ใบสั่งจ้างเหมาช่วง (Work Order)', 'PPIT-WO', 2, '-', 4],
    ['GR', 'ใบรับเข้าสินค้า / ตรวจรับงาน (Goods Receipt)', 'PPIT-GR', 2, '-', 4],
    ['ISS', 'ใบเบิกใช้วัสดุเข้าโครงการ (Stock Issue)', 'PPIT-ISS', 2, '-', 4],
    ['EXP', 'บิลซื้อ / ค่าใช้จ่าย (Expense)', 'PPIT-EXP', 2, '-', 4],
    ['EXP_CN', 'ใบลดหนี้ / ส่งคืนฝั่งซื้อ (Purchase CN)', 'PPIT-ECN', 2, '-', 4],
    ['PV', 'ใบสำคัญจ่าย (Payment Voucher)', 'PPIT-PV', 2, '-', 4],
    ['ADV', 'ใบเบิกเงินทดรองหน้างาน (Cash Advance)', 'PPIT-ADV', 2, '-', 4],
    ['JV', 'ใบสำคัญรายวันทั่วไป (Journal Voucher)', 'JV', 2, '-', 4]
  ];
  const insSeq = db.prepare(
    `INSERT OR IGNORE INTO document_sequences (doc_type, doc_label, prefix, year_digits, separator, seq_digits, next_seq, reset_yearly)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
  );
  for (const row of defaultSequences) insSeq.run(...row);

  // Also migrate petty_cash_funds legacy 1103 -> 11102 after petty_cash_funds table exists
  db.prepare(`UPDATE petty_cash_funds SET account_code = '11102' WHERE account_code = '1103'`).run();
  ensureMultiBranchSchema('main');
  ensurePeriodicReportSchema('main');
  ensureSalePartnersSchema('main');
}

function ensureSaleDocumentsEmployeeFkDropped(schema = 'main') {
  const meta = db
    .prepare(`SELECT sql FROM ${schema}.sqlite_schema WHERE type = 'table' AND name = 'sale_documents'`)
    .get();
  if (
    !meta?.sql ||
    !/FOREIGN\s+KEY\s*\(\s*(?:salesperson_id|approver_id)\s*\)\s+REFERENCES\s+["`]?(?:_ppit_ref_)?employees["`]?/i.test(
      meta.sql
    )
  ) {
    return;
  }
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    withImmediateTx(() => {
      const cleanedSql = meta.sql
        .replace(
          /CREATE TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:["`]?\w+["`]?\.)?["`]?sale_documents["`]?/i,
          `CREATE TABLE ${schema}.sale_documents_new`
        )
        .replace(
          /,\s*FOREIGN\s+KEY\s*\(\s*salesperson_id\s*\)\s+REFERENCES\s+["`]?(?:_ppit_ref_)?employees["`]?\s*\(\s*id\s*\)(?:\s+ON\s+DELETE\s+SET\s+NULL)?/gi,
          ''
        )
        .replace(
          /,\s*FOREIGN\s+KEY\s*\(\s*approver_id\s*\)\s+REFERENCES\s+["`]?(?:_ppit_ref_)?employees["`]?\s*\(\s*id\s*\)(?:\s+ON\s+DELETE\s+SET\s+NULL)?/gi,
          ''
        );
      db.exec(cleanedSql);
      const newCols = new Set(db.prepare(`PRAGMA ${schema}.table_info(sale_documents_new)`).all().map((c) => c.name));
      const oldCols = db
        .prepare(`PRAGMA ${schema}.table_info(sale_documents)`)
        .all()
        .map((c) => c.name)
        .filter((c) => newCols.has(c));
      const colList = oldCols.join(', ');
      db.exec(`INSERT INTO ${schema}.sale_documents_new (${colList}) SELECT ${colList} FROM ${schema}.sale_documents;`);
      db.exec(`DROP TABLE ${schema}.sale_documents; ALTER TABLE ${schema}.sale_documents_new RENAME TO sale_documents;`);
      db.exec(`
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_type ON sale_documents(doc_type);
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_status ON sale_documents(status);
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_date ON sale_documents(doc_date);
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_due ON sale_documents(due_date);
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_partner ON sale_documents(partner_id);
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_contract ON sale_documents(contract_id);
        CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_docs_source ON sale_documents(source_doc_id);
      `);
    });
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function ensurePrintLayoutColumn(schema) {
  if (!db.prepare(`PRAGMA ${schema}.table_info(print_templates)`).all().some(({ name }) => name === 'layout_json')) {
    withImmediateTx(() => {
      if (!db.prepare(`PRAGMA ${schema}.table_info(print_templates)`).all().some(({ name }) => name === 'layout_json')) {
        db.exec(`ALTER TABLE ${schema}.print_templates ADD COLUMN layout_json TEXT DEFAULT NULL`);
      }
    });
  }
}

function ensureSaleScheduleSchema(schema) {
  const docCols = new Set(db.prepare(`PRAGMA ${schema}.table_info(sale_documents)`).all().map((c) => c.name));
  const missingDocCols = [
    ['billing_mode', `TEXT NOT NULL DEFAULT 'standard'`],
    ['contract_months', `INTEGER DEFAULT 1`],
    ['billing_cycle', `TEXT DEFAULT 'monthly'`],
    ['rental_start_date', `TEXT DEFAULT ''`],
    ['rental_end_date', `TEXT DEFAULT ''`],
    ['monthly_subtotal', `REAL DEFAULT 0`],
    ['onetime_subtotal', `REAL DEFAULT 0`],
    ['source_schedule_id', `INTEGER NULL`],
    ['archive_pdf_path', `TEXT DEFAULT ''`]
  ].filter(([name]) => !docCols.has(name));

  const itemCols = new Set(db.prepare(`PRAGMA ${schema}.table_info(sale_document_items)`).all().map((c) => c.name));
  const missingItemCols = [
    ['charge_type', `TEXT NOT NULL DEFAULT 'one_time'`],
    ['period_count', `INTEGER DEFAULT 1`]
  ].filter(([name]) => !itemCols.has(name));

  const payCols = new Set(db.prepare(`PRAGMA ${schema}.table_info(sale_payments)`).all().map((c) => c.name));
  const missingPayCols = [['wht_cert_no', `TEXT DEFAULT ''`]].filter(([name]) => !payCols.has(name));

  const hasSchedules = db
    .prepare(`SELECT 1 FROM ${schema}.sqlite_master WHERE type = 'table' AND name = 'sale_document_schedules'`)
    .get();

  if (!missingDocCols.length && !missingItemCols.length && !missingPayCols.length && hasSchedules) return;

  withImmediateTx(() => {
    for (const [name, def] of missingDocCols) {
      db.exec(`ALTER TABLE ${schema}.sale_documents ADD COLUMN ${name} ${def}`);
    }
    for (const [name, def] of missingItemCols) {
      db.exec(`ALTER TABLE ${schema}.sale_document_items ADD COLUMN ${name} ${def}`);
    }
    for (const [name, def] of missingPayCols) {
      db.exec(`ALTER TABLE ${schema}.sale_payments ADD COLUMN ${name} ${def}`);
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${schema}.sale_document_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doc_id INTEGER NOT NULL,
        seq_no INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        due_date TEXT DEFAULT '',
        percent REAL DEFAULT 0,
        amount REAL NOT NULL DEFAULT 0,
        wht_rate REAL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'billed', 'paid')),
        billed_doc_id INTEGER NULL,
        notes TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (doc_id) REFERENCES sale_documents(id) ON DELETE CASCADE,
        FOREIGN KEY (billed_doc_id) REFERENCES sale_documents(id) ON DELETE SET NULL
      );
    `);
  });
}

function ensurePeriodicReportSchema(schema) {
  withImmediateTx(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${schema}.periodic_report_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_type TEXT NOT NULL CHECK(item_type IN ('personal_ar', 'pending_billing', 'loan_payable')),
        title TEXT NOT NULL,
        notes TEXT DEFAULT '',
        principal_amount REAL DEFAULT 0,
        interest_amount REAL DEFAULT 0,
        total_amount REAL DEFAULT 0,
        paid_amount REAL DEFAULT 0,
        balance_amount REAL DEFAULT 0,
        installment_amount REAL DEFAULT 0,
        paid_installments INTEGER DEFAULT 0,
        total_installments INTEGER DEFAULT 0,
        last_paid_date TEXT DEFAULT '',
        as_of_date TEXT DEFAULT '',
        is_active INTEGER DEFAULT 1,
        created_by INTEGER,
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT DEFAULT (datetime('now', 'localtime'))
      );
    `);
  });
}

function ensureMultiBranchSchema(schema) {
  withImmediateTx(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${schema}.branches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        tax_id TEXT DEFAULT '',
        address TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        is_headquarters INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE IF NOT EXISTS ${schema}.warehouses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        branch_id INTEGER NULL,
        code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        address TEXT DEFAULT '',
        is_default INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS ${schema}.warehouse_stocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        warehouse_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        qty_on_hand REAL NOT NULL DEFAULT 0,
        updated_at TEXT DEFAULT (datetime('now', 'localtime')),
        UNIQUE(warehouse_id, product_id),
        FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS ${schema}.stock_transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transfer_no TEXT UNIQUE NOT NULL,
        transfer_date TEXT NOT NULL,
        from_warehouse_id INTEGER NOT NULL,
        to_warehouse_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'โอนย้ายแล้ว',
        notes TEXT DEFAULT '',
        created_by INTEGER NULL,
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (from_warehouse_id) REFERENCES warehouses(id),
        FOREIGN KEY (to_warehouse_id) REFERENCES warehouses(id)
      );

      CREATE TABLE IF NOT EXISTS ${schema}.stock_transfer_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transfer_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        qty REAL NOT NULL DEFAULT 0,
        notes TEXT DEFAULT '',
        FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id)
      );
    `);

    for (const tbl of ['sale_documents', 'purchase_documents', 'projects', 'goods_receipts']) {
      const cols = new Set(db.prepare(`PRAGMA ${schema}.table_info(${tbl})`).all().map((c) => c.name));
      if (!cols.has('sale_partner_id')) {
        db.exec(`ALTER TABLE ${schema}.${tbl} ADD COLUMN sale_partner_id INTEGER NULL`);
      }
    }

    const extraCols = [
      ['purchase_documents', 'source_gr_id', 'INTEGER NULL'],
      ['purchase_documents', 'gr_variance_reason', "TEXT DEFAULT ''"],
      ['goods_receipts', 'project_id', 'INTEGER NULL'],
      ['goods_receipts', 'warehouse_id', 'INTEGER NULL'],
      ['goods_receipts', 'billed_amount', 'REAL DEFAULT 0'],
      ['goods_receipts', 'billing_status', "TEXT DEFAULT 'ยังไม่ตั้งหนี้'"],
      ['goods_receipt_items', 'warehouse_id', 'INTEGER NULL']
    ];
    for (const [tbl, col, def] of extraCols) {
      const cols = new Set(db.prepare(`PRAGMA ${schema}.table_info(${tbl})`).all().map((c) => c.name));
      if (!cols.has(col)) {
        db.exec(`ALTER TABLE ${schema}.${tbl} ADD COLUMN ${col} ${def}`);
      }
    }

    const branchCount = db.prepare(`SELECT COUNT(*) AS cnt FROM ${schema}.branches`).get().cnt;
    let hqId = null;
    if (branchCount === 0) {
      const insB = db
        .prepare(`INSERT INTO ${schema}.branches (code, name, is_headquarters, is_active) VALUES ('00000', 'สำนักงานใหญ่', 1, 1)`)
        .run();
      hqId = Number(insB.lastInsertRowid);
    } else {
      hqId = db.prepare(`SELECT id FROM ${schema}.branches ORDER BY is_headquarters DESC, id ASC LIMIT 1`).get()?.id || null;
    }

    const whCount = db.prepare(`SELECT COUNT(*) AS cnt FROM ${schema}.warehouses`).get().cnt;
    let defaultWhId = null;
    if (whCount === 0) {
      const insW = db
        .prepare(`INSERT INTO ${schema}.warehouses (branch_id, code, name, is_default, is_active) VALUES (?, 'WH-00', 'คลังสินค้าหลัก (สำนักงานใหญ่)', 1, 1)`)
        .run(hqId);
      defaultWhId = Number(insW.lastInsertRowid);
    } else {
      defaultWhId = db.prepare(`SELECT id FROM ${schema}.warehouses ORDER BY is_default DESC, id ASC LIMIT 1`).get()?.id || null;
    }

    if (defaultWhId) {
      const wsCount = db.prepare(`SELECT COUNT(*) AS cnt FROM ${schema}.warehouse_stocks`).get().cnt;
      if (wsCount === 0) {
        db.prepare(
          `INSERT OR IGNORE INTO ${schema}.warehouse_stocks (warehouse_id, product_id, qty_on_hand)
           SELECT ?, id, COALESCE(stock_qty, 0) FROM ${schema}.products WHERE COALESCE(track_stock, 1) = 1`
        ).run(defaultWhId);
      }
    }

    for (const [tbl, cols] of [
      ['sale_documents', [['branch_id', 'INTEGER NULL'], ['warehouse_id', 'INTEGER NULL']]],
      ['purchase_documents', [['branch_id', 'INTEGER NULL'], ['warehouse_id', 'INTEGER NULL']]],
      ['goods_receipts', [['branch_id', 'INTEGER NULL'], ['warehouse_id', 'INTEGER NULL']]],
      ['delivery_orders', [['branch_id', 'INTEGER NULL'], ['warehouse_id', 'INTEGER NULL']]],
      ['stock_issues', [['branch_id', 'INTEGER NULL'], ['warehouse_id', 'INTEGER NULL']]],
      ['product_stock_movements', [['warehouse_id', 'INTEGER NULL']]]
    ]) {
      const existing = new Set(db.prepare(`PRAGMA ${schema}.table_info(${tbl})`).all().map((c) => c.name));
      for (const [colName, colDef] of cols) {
        if (!existing.has(colName)) {
          db.exec(`ALTER TABLE ${schema}.${tbl} ADD COLUMN ${colName} ${colDef}`);
        }
      }
    }
  });
}

function ensureSalePartnersSchema(schema = 'main') {
  withImmediateTx(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${schema}.sale_partners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        partner_code TEXT UNIQUE NOT NULL,
        sector TEXT NOT NULL CHECK(sector IN ('government', 'private')) DEFAULT 'private',
        org_type TEXT DEFAULT '',
        partner_role TEXT NOT NULL CHECK(partner_role IN ('customer', 'vendor', 'both', 'subcontractor', 'all')) DEFAULT 'customer',
        name TEXT NOT NULL,
        short_name TEXT DEFAULT '',
        tax_id TEXT DEFAULT '',
        branch_code TEXT DEFAULT 'สำนักงานใหญ่',
        dept_code TEXT DEFAULT '',
        address TEXT DEFAULT '',
        province TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        website TEXT DEFAULT '',
        credit_days INTEGER DEFAULT 30,
        credit_term_days INTEGER DEFAULT 30,
        payment_method TEXT DEFAULT '',
        bank_name TEXT DEFAULT '',
        bank_account_no TEXT DEFAULT '',
        bank_account_name TEXT DEFAULT '',
        contact_name TEXT DEFAULT '',
        contact_position TEXT DEFAULT '',
        contact_phone TEXT DEFAULT '',
        contact_email TEXT DEFAULT '',
        contact_line TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        is_active INTEGER DEFAULT 1,
        created_by INTEGER NULL,
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE IF NOT EXISTS ${schema}.sale_partner_contacts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        partner_id INTEGER NOT NULL,
        full_name TEXT DEFAULT '',
        contact_name TEXT DEFAULT '',
        position TEXT DEFAULT '',
        department TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        line_id TEXT DEFAULT '',
        is_primary INTEGER DEFAULT 0,
        notes TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (partner_id) REFERENCES sale_partners(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS ${schema}.sale_partner_aliases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        partner_id INTEGER NOT NULL,
        alias TEXT DEFAULT '',
        alias_name TEXT DEFAULT '',
        normalized_alias TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now', 'localtime')),
        FOREIGN KEY (partner_id) REFERENCES sale_partners(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_partners_name ON sale_partners(name);
      CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_partners_tax ON sale_partners(tax_id);
      CREATE INDEX IF NOT EXISTS ${schema}.idx_sale_partner_aliases_norm ON sale_partner_aliases(normalized_alias);

      CREATE TABLE IF NOT EXISTS ${schema}.sale_settings (
        key TEXT PRIMARY KEY,
        value TEXT DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS ${schema}.sale_employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        emp_code TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        position TEXT DEFAULT '',
        department TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        is_creator INTEGER NOT NULL DEFAULT 1,
        is_approver INTEGER NOT NULL DEFAULT 0,
        signature_data TEXT DEFAULT '',
        user_id INTEGER NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );
    `);

    for (const [k, v] of [
      ['sale_prefix', 'PPIT'],
      ['company_bank_accounts', '[]'],
      ['sale_default_qt_terms', ''],
      ['sale_default_iv_terms', '']
    ]) {
      db.prepare(`INSERT OR IGNORE INTO ${schema}.sale_settings (key, value) VALUES (?, ?)`).run(k, v);
    }

    for (const tbl of ['sale_documents', 'purchase_documents', 'delivery_orders', 'goods_receipts', 'payment_vouchers', 'journal_lines', 'projects']) {
      const existing = new Set(db.prepare(`PRAGMA ${schema}.table_info(${tbl})`).all().map((c) => c.name));
      if (!existing.has('sale_partner_id')) {
        db.exec(`ALTER TABLE ${schema}.${tbl} ADD COLUMN sale_partner_id INTEGER NULL`);
      }
    }

    // Deactivate junk sale_partners rows whose name is a voucher/document number (e.g. JV2026040008 from FlowAccount PDF import)
    const docPartnerRe = /^(JV|UV|SV|PV|RV|IV|TX|RC|RE|QT|PO|GR|DO|CN|DN|EXP|BL|PR|WO)[-\s]?\d{4,}(?:-[A-Z0-9]+)?$/i;
    const activeSalePartners = db.prepare(`SELECT id, name FROM ${schema}.sale_partners WHERE is_active = 1`).all();
    const deactivateJunkPartner = db.prepare(`UPDATE ${schema}.sale_partners SET is_active = 0 WHERE id = ?`);
    for (const row of activeSalePartners) {
      if (docPartnerRe.test(String(row.name || '').trim())) {
        deactivateJunkPartner.run(row.id);
      }
    }
  });
}

function generateNextSalePartnerCode(sector = 'private') {
  const prefix = sector === 'government' ? 'SGOV' : 'SCUS';
  const rows = db.prepare(`SELECT partner_code FROM sale_partners WHERE partner_code LIKE ?`).all(`${prefix}-%`);
  let maxNum = 0;
  for (const r of rows) {
    const m = String(r.partner_code || '').match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

function seedDefaultEgpWatchlists() {
  withImmediateTx(() => {
    if (db.prepare(`SELECT 1 FROM egp_watchlists LIMIT 1`).get()) return;
    const insert = db.prepare(
      `INSERT INTO egp_watchlists (name, announce_type, is_active) VALUES (?, ?, 1)`
    );
    insert.run('ประกาศเชิญชวนล่าสุด (D0)', 'D0');
    insert.run('ร่างเอกสาร e-Bidding ล่าสุด (B0)', 'B0');
  });
}

function logActivity(user, action, entityType, entityId, detail = '', req = null) {
  try {
    const ip = req ? String(req.ip || req.headers?.['x-forwarded-for'] || '').slice(0, 80) : '';
    const ua = req ? String(req.headers?.['user-agent'] || '').slice(0, 220) : '';
    db.prepare(
      `INSERT INTO activity_logs (user_id, username, action, entity_type, entity_id, detail, client_ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(user?.id || null, user?.username || 'system', action, entityType, entityId || null, detail, ip, ua);
  } catch (err) {
    console.error('Failed to log activity:', err.message);
  }
}

function getSetting(key, fallback = '') {
  const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key);
  return row ? row.value : fallback;
}

function setSetting(key, value) {
  db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, String(value));
}

function withImmediateTx(fn) {
  if (db.isTransaction) {
    return fn();
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const res = fn();
    db.exec('COMMIT');
    return res;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

function generateNextOutgoingNumber(codeOrName = '') {
  return withImmediateTx(() => {
    const prefix = (getSetting('outgoing_prefix', 'PPIT').trim() || 'PPIT').replace(/-+$/, '');
    const sep = getSetting('outgoing_code_separator', '');

    let cat = null;
    const key = String(codeOrName || '').trim();
    if (key) {
      cat =
        db.prepare(`SELECT * FROM outgoing_categories WHERE UPPER(code) = UPPER(?)`).get(key) ||
        db.prepare(`SELECT * FROM outgoing_categories WHERE name = ?`).get(key);
    }
    if (!cat) {
      cat = db.prepare(`SELECT * FROM outgoing_categories WHERE is_active = 1 ORDER BY id ASC LIMIT 1`).get();
    }

    const subCode = cat ? cat.code.toUpperCase() : 'GN';
    const basePrefix = `${prefix}-${subCode}${sep}`;
    const pattern = `${basePrefix}%`;
    const rows = db.prepare(`SELECT doc_number FROM outgoing_documents WHERE doc_number LIKE ?`).all(pattern);

    let maxSeq = cat ? Math.max(0, (parseInt(cat.next_seq, 10) || 1) - 1) : 0;
    for (const r of rows) {
      const suffix = r.doc_number.slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }

    const nextNum = maxSeq + 1;
    const nextSeq = String(nextNum).padStart(4, '0');
    return `${basePrefix}${nextSeq}`;
  });
}

function getContractControlPrefix() {
  const prefix = (getSetting('outgoing_prefix', 'PPIT').trim() || 'PPIT').replace(/-+$/, '');
  const sep = getSetting('outgoing_code_separator', '');
  return `${prefix}-CT${sep}`;
}

function parseContractRefSeq(refNo, basePrefix = '') {
  const raw = String(refNo || '').trim();
  if (!raw) return 0;
  if (/^\d+$/.test(raw)) {
    const n = parseInt(raw, 10);
    return Number.isNaN(n) ? 0 : n;
  }
  const escaped = (basePrefix || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m =
    (escaped && raw.match(new RegExp(`^${escaped}(\\d+)$`, 'i'))) ||
    raw.match(/^[A-Za-z0-9]+-CT-?(\d+)$/i);
  if (m) {
    const n = parseInt(m[1], 10);
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

function generateNextContractRefNo() {
  return withImmediateTx(() => {
    const basePrefix = getContractControlPrefix();
    const rows = db.prepare(`SELECT ref_no FROM contracts WHERE ref_no != '' AND ref_no IS NOT NULL`).all();
    let maxNo = 0;
    for (const r of rows) {
      const n = parseContractRefSeq(r.ref_no, basePrefix);
      if (n > maxNo) maxNo = n;
    }
    return `${basePrefix}${String(maxNo + 1).padStart(4, '0')}`;
  });
}

function contractRefSortExpr(alias = 'c') {
  const col = alias ? `${alias}.ref_no` : 'ref_no';
  return `CASE
    WHEN ${col} != '' AND ${col} NOT GLOB '*[^0-9]*' THEN CAST(${col} AS INTEGER)
    WHEN instr(UPPER(${col}), '-CT-') > 0 THEN CAST(substr(${col}, instr(UPPER(${col}), '-CT-') + 4) AS INTEGER)
    WHEN instr(UPPER(${col}), '-CT') > 0 THEN CAST(substr(${col}, instr(UPPER(${col}), '-CT') + 3) AS INTEGER)
    ELSE 0
  END`;
}

function normalizeContractRefCodes() {
  return withImmediateTx(() => {
    const basePrefix = getContractControlPrefix();
    const rows = db.prepare(`SELECT id, ref_no FROM contracts ORDER BY id ASC`).all();
    const used = new Set(
      rows.map((r) => String(r.ref_no || '').trim().toUpperCase()).filter(Boolean)
    );

    let updated = 0;
    const updStmt = db.prepare(`UPDATE contracts SET ref_no = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`);

    for (const r of rows) {
      const raw = String(r.ref_no || '').trim();
      if (/^\d+$/.test(raw)) {
        const seq = parseInt(raw, 10);
        const candidate = `${basePrefix}${String(seq).padStart(4, '0')}`;
        if (!used.has(candidate.toUpperCase())) {
          used.delete(raw.toUpperCase());
          used.add(candidate.toUpperCase());
          updStmt.run(candidate, r.id);
          updated += 1;
        }
      }
    }

    // Assign sequential codes for any rows without ref_no
    for (const r of rows) {
      const raw = String(r.ref_no || '').trim();
      if (!raw) {
        const candidate = generateNextContractRefNo();
        if (!used.has(candidate.toUpperCase())) {
          used.add(candidate.toUpperCase());
          updStmt.run(candidate, r.id);
          updated += 1;
        }
      }
    }

    return { updated, prefix: basePrefix };
  });
}

function generateNextIncomingNumber() {
  const prefix = (getSetting('outgoing_prefix', 'PPIT').trim() || 'PPIT').replace(/-+$/, '');
  const sep = getSetting('outgoing_code_separator', '');
  const basePrefix = `${prefix}-RC${sep}`;
  const rows = db.prepare(`SELECT doc_number FROM incoming_documents WHERE doc_number LIKE ?`).all(`${basePrefix}%`);
  let maxSeq = 0;
  for (const r of rows) {
    const suffix = r.doc_number.slice(basePrefix.length);
    if (/^\d+$/.test(suffix)) {
      const n = parseInt(suffix, 10);
      if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function generateNextPartnerCode(sector = 'government') {
  return withImmediateTx(() => {
    const prefix = sector === 'private' ? 'PRV-' : 'GOV-';
    const rows = db.prepare(`SELECT partner_code FROM partners WHERE partner_code LIKE ?`).all(`${prefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.partner_code || '').slice(prefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function classifyPartnerName(rawName = '') {
  const name = String(rawName || '').trim();
  const lower = name.toLowerCase();
  if (/^(บริษัท|บจก\.?|หจก\.?|ห้างหุ้นส่วน)|จำกัด|มหาชน|\bco\.?,?\s*ltd\b|\bltd\.?\b|\binc\.?\b|คลินิก/i.test(lower)) {
    let orgType = 'บริษัทจำกัด';
    if (/^(หจก\.?|ห้างหุ้นส่วน)/.test(lower)) orgType = 'ห้างหุ้นส่วนจำกัด';
    else if (/โรงพยาบาล|คลินิก/.test(lower)) orgType = 'สถานพยาบาลเอกชน';
    return { sector: 'private', org_type: orgType };
  }
  let orgType = 'ส่วนราชการ / หน่วยงานรัฐ';
  if (/^(รพ\.?|โรงพยาบาล)/.test(name) || /โรงพยาบาล/.test(name)) orgType = 'โรงพยาบาลรัฐ';
  else if (/เทศบาล|อบต\.?|อบจ\.?|องค์การบริหาร|ท้องถิ่น/.test(name)) orgType = 'องค์กรปกครองส่วนท้องถิ่น';
  else if (/มหาวิทยาลัย|วิทยาลัย|โรงเรียน|ร\.ร/.test(name)) orgType = 'สถานศึกษา / มหาวิทยาลัย';
  return { sector: 'government', org_type: orgType };
}

function cleanAgencyName(raw = '') {
  return String(raw || '')
    .replace(/\s*\(ค้ำเงินสด\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * SQL expression (usable inside triggers) resolving a free-text agency name to partners.id,
 * by canonical name, short name or a recorded alias (case-insensitive, "(ค้ำเงินสด)" tag ignored).
 */
function partnerMatchSql(expr) {
  const norm = `lower(trim(replace(replace(${expr}, '(ค้ำเงินสด)', ''), '  ', ' ')))`;
  return `(SELECT id FROM (
    SELECT p.id AS id FROM partners p
      WHERE lower(trim(p.name)) = ${norm}
         OR (trim(p.short_name) != '' AND lower(trim(p.short_name)) = ${norm})
    UNION ALL
    SELECT a.partner_id AS id FROM partner_aliases a WHERE lower(trim(a.alias)) = ${norm}
  ) LIMIT 1)`;
}

/** Links every still-unlinked contract to a partner by name/alias. Returns number of rows linked. */
function relinkContractsToPartners() {
  const info = db
    .prepare(`UPDATE contracts SET partner_id = ${partnerMatchSql('contracts.agency')} WHERE partner_id IS NULL`)
    .run();
  const linked = db.prepare(`SELECT COUNT(*) AS c FROM contracts WHERE partner_id IS NOT NULL`).get().c;
  return { changes: Number(info.changes) || 0, linked };
}

/** Resolves a partner ID only if it exists in partners, else null. */
function resolveValidPartnerId(rawId) {
  const num = parseInt(rawId, 10);
  if (!Number.isFinite(num) || num <= 0) return null;
  const row = db.prepare(`SELECT id FROM partners WHERE id = ?`).get(num);
  return row ? row.id : null;
}

/** Finds a matching partner ID for a free-text organization/recipient name or alias. */
function findPartnerIdByName(rawName) {
  const text = String(rawName || '').trim();
  if (!text) return null;
  const cleaned = text
    .replace(/^(ผู้อำนวยการ\s*\/\s*หัวหน้าหน่วยงาน|ผู้อำนวยการ|หัวหน้าหน่วยงาน|ผู้จัดการ)\s*/i, '')
    .trim();
  const row = db.prepare(`SELECT ${partnerMatchSql('?')} AS id`).get(cleaned || text);
  return row?.id || null;
}

/** Links still-unlinked incoming and outgoing documents to partners via contract or name/alias. */
function relinkDocumentsToPartners() {
  const stripRecipientExpr = (col) =>
    `trim(replace(replace(replace(replace(${col}, 'ผู้อำนวยการ / หัวหน้าหน่วยงาน', ''), 'ผู้อำนวยการ', ''), 'หัวหน้าหน่วยงาน', ''), 'ผู้จัดการ', ''))`;
  const incInfo = db
    .prepare(
      `UPDATE incoming_documents
       SET partner_id = ${partnerMatchSql(stripRecipientExpr('incoming_documents.sender_org'))}
       WHERE partner_id IS NULL AND trim(COALESCE(sender_org, '')) != ''`
    )
    .run();
  const outViaContract = db
    .prepare(
      `UPDATE outgoing_documents
       SET partner_id = (SELECT c.partner_id FROM contracts c WHERE c.id = outgoing_documents.reference_contract_id)
       WHERE partner_id IS NULL AND reference_contract_id IS NOT NULL`
    )
    .run();
  const outViaName = db
    .prepare(
      `UPDATE outgoing_documents
       SET partner_id = ${partnerMatchSql(stripRecipientExpr('outgoing_documents.recipient'))}
       WHERE partner_id IS NULL AND trim(COALESCE(recipient, '')) != ''`
    )
    .run();
  return {
    incoming_linked: Number(incInfo.changes) || 0,
    outgoing_linked: (Number(outViaContract.changes) || 0) + (Number(outViaName.changes) || 0)
  };
}

function syncPartnersFromContracts(userId = null) {
  const contractAgencies = db
    .prepare(
      `SELECT agency, MAX(contact_name) AS contact_name, MAX(contact_phone) AS contact_phone
       FROM contracts
       WHERE agency IS NOT NULL AND TRIM(agency) != ''
       GROUP BY agency`
    )
    .all();

  const existingPartners = db.prepare(`SELECT id, name, short_name FROM partners`).all();
  const knownNames = new Set();
  for (const p of existingPartners) {
    if (p.name) knownNames.add(cleanAgencyName(p.name).toLowerCase());
    if (p.short_name) knownNames.add(cleanAgencyName(p.short_name).toLowerCase());
  }
  for (const a of db.prepare(`SELECT alias FROM partner_aliases`).all()) {
    knownNames.add(cleanAgencyName(a.alias).toLowerCase());
  }

  const insertPartner = db.prepare(`
    INSERT INTO partners (
      partner_code, sector, org_type, partner_role, name, short_name,
      contact_name, contact_phone, created_by
    ) VALUES (?, ?, ?, 'customer', ?, ?, ?, ?, ?)
  `);

  let created = 0;
  for (const row of contractAgencies) {
    const cleanName = cleanAgencyName(row.agency);
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (knownNames.has(key)) continue;

    const { sector, org_type } = classifyPartnerName(cleanName);
    const code = generateNextPartnerCode(sector);
    insertPartner.run(
      code,
      sector,
      org_type,
      cleanName,
      cleanName,
      String(row.contact_name || '').trim(),
      String(row.contact_phone || '').trim(),
      userId
    );
    knownNames.add(key);
    created += 1;
  }
  const relink = relinkContractsToPartners();
  return { created, linked: relink.linked };
}

// ---------- duplicate detection & merge ----------
function levenshtein(a, b) {
  const s = Array.from(a);
  const t = Array.from(b);
  const dp = Array.from({ length: s.length + 1 }, (_, i) => [i, ...Array(t.length).fill(0)]);
  for (let j = 1; j <= t.length; j++) dp[0][j] = j;
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[s.length][t.length];
}

function comparablePartnerName(name = '') {
  return cleanAgencyName(name)
    .toLowerCase()
    .replace(/^(โรงพยาบาล|รพ\.?)/, '')
    .replace(/[\s.()\-]/g, '');
}

/** Suggests partner pairs whose names are identical after normalisation or differ by ≤ 2 characters. */
function findDuplicatePartners(maxDistance = 2) {
  const rows = db.prepare(`SELECT id, partner_code, sector, name FROM partners ORDER BY id`).all();
  const prepared = rows.map((r) => ({ ...r, key: comparablePartnerName(r.name) }));
  const pairs = [];
  for (let i = 0; i < prepared.length; i++) {
    for (let j = i + 1; j < prepared.length; j++) {
      const a = prepared[i];
      const b = prepared[j];
      if (a.sector !== b.sector || !a.key || !b.key) continue;
      const shortest = Math.min(Array.from(a.key).length, Array.from(b.key).length);
      if (shortest < 5) continue; // too short to compare safely
      const d = levenshtein(a.key, b.key);
      if (d <= maxDistance) pairs.push({ a: { id: a.id, partner_code: a.partner_code, name: a.name }, b: { id: b.id, partner_code: b.partner_code, name: b.name }, distance: d });
    }
  }
  return pairs.sort((x, y) => x.distance - y.distance);
}

const MERGE_FILL_FIELDS = [
  'org_type', 'short_name', 'name_en', 'tax_id', 'dept_code',
  'dbd_status', 'register_date', 'tsic_code', 'business_objective',
  'address',
  'address_line', 'address_no', 'address_building', 'address_moo', 'address_soi', 'address_road',
  'address_subdistrict', 'address_district', 'province', 'postal_code',
  'phone', 'email', 'website', 'payment_method', 'bank_name', 'bank_account_no', 'bank_account_name',
  'contact_name', 'contact_position', 'contact_phone', 'contact_email', 'contact_line'
];

/**
 * Merges partner `dropId` into `keepId`: contracts & contacts are re-pointed, the dropped partner's
 * names are kept as aliases (so future contracts typed with the old spelling still link to `keepId`),
 * and any empty field on the kept partner is filled from the dropped one.
 */
function mergePartners(keepId, dropId) {
  keepId = Number(keepId);
  dropId = Number(dropId);
  if (!keepId || !dropId || keepId === dropId) throw new Error('ต้องเลือกคู่ค้า 2 รายการที่ต่างกัน');
  return withImmediateTx(() => {
    const keep = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(keepId);
    const drop = db.prepare(`SELECT * FROM partners WHERE id = ?`).get(dropId);
    if (!keep || !drop) throw new Error('ไม่พบข้อมูลคู่ค้าที่ต้องการรวม');

    const fills = {};
    for (const f of MERGE_FILL_FIELDS) {
      if (!String(keep[f] || '').trim() && String(drop[f] || '').trim()) fills[f] = drop[f];
    }
    const keys = Object.keys(fills);
    if (keys.length) {
      db.prepare(`UPDATE partners SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(
        ...keys.map((k) => fills[k]),
        keepId
      );
    }

    const addAlias = db.prepare(`INSERT OR IGNORE INTO partner_aliases (partner_id, alias) VALUES (?, ?)`);
    const keepNames = new Set([keep.name, keep.short_name].map((n) => String(n || '').trim().toLowerCase()));
    for (const alias of [drop.name, drop.short_name]) {
      const clean = String(alias || '').trim();
      if (clean && !keepNames.has(clean.toLowerCase())) addAlias.run(keepId, clean);
    }
    db.prepare(`UPDATE partner_aliases SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`UPDATE partner_contacts SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    const moved = db.prepare(`UPDATE contracts SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`UPDATE incoming_documents SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`UPDATE outgoing_documents SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`UPDATE sale_documents SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`UPDATE purchase_documents SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`UPDATE product_vendors SET partner_id = ? WHERE partner_id = ?`).run(keepId, dropId);
    db.prepare(`DELETE FROM partners WHERE id = ?`).run(dropId);
    return {
      kept: { id: keep.id, partner_code: keep.partner_code, name: keep.name },
      dropped: { id: drop.id, partner_code: drop.partner_code, name: drop.name },
      contracts_moved: Number(moved.changes) || 0,
      fields_filled: keys
    };
  });
}

function generateNextProductCode(itemType = 'product') {
  return withImmediateTx(() => {
    const prefix = itemType === 'service' ? 'SRV-' : itemType === 'bundle' ? 'BND-' : 'PRD-';
    const rows = db.prepare(`SELECT product_code FROM products WHERE product_code LIKE ?`).all(`${prefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.product_code || '').slice(prefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

const generateNextProductSku = generateNextProductCode;

function generateNextSaleNumber(docType = 'QT', docDate = '') {
  return withImmediateTx(() => {
    const type = String(docType || 'QT').toUpperCase();
    const prefix = (getSetting('sale_prefix', '') || getSetting('outgoing_prefix', 'PPIT') || 'PPIT')
      .trim()
      .replace(/-+$/, '') || 'PPIT';
    const m = String(docDate || '').match(/^(\d{4})-/);
    const ceYear = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const beYear2 = String((ceYear + 543) % 100).padStart(2, '0');
    const basePrefix = `${prefix}-${type}-${beYear2}`;
    const rows = db.prepare(`SELECT doc_number FROM sale_documents WHERE doc_number LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.doc_number || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function generateNextPurchaseNumber(docType = 'PO', docDate = '') {
  return withImmediateTx(() => {
    const type = String(docType || 'PO').toUpperCase();
    const prefix = (getSetting('sale_prefix', '') || getSetting('outgoing_prefix', 'PPIT') || 'PPIT')
      .trim()
      .replace(/-+$/, '') || 'PPIT';
    const m = String(docDate || '').match(/^(\d{4})-/);
    const ceYear = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const beYear2 = String((ceYear + 543) % 100).padStart(2, '0');
    const basePrefix = `${prefix}-${type}-${beYear2}`;
    const rows = db.prepare(`SELECT doc_number FROM purchase_documents WHERE doc_number LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.doc_number || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function generateNextWhtCertNo(docDate = '') {
  return withImmediateTx(() => {
    const m = String(docDate || '').match(/^(\d{4})-/);
    const ceYear = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const beYear2 = String((ceYear + 543) % 100).padStart(2, '0');
    const basePrefix = `WHT-${beYear2}`;
    const rows = db.prepare(`SELECT wht_cert_no FROM purchase_documents WHERE wht_cert_no LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.wht_cert_no || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function generateNextGrNumber(grDate = '') {
  return withImmediateTx(() => {
    const prefix = String(getSetting('doc_prefix') || 'PPIT')
      .trim()
      .replace(/-+$/, '') || 'PPIT';
    const m = String(grDate || '').match(/^(\d{4})-/);
    const ceYear = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const beYear2 = String((ceYear + 543) % 100).padStart(2, '0');
    const basePrefix = `${prefix}-GR-${beYear2}`;
    const rows = db.prepare(`SELECT gr_number FROM goods_receipts WHERE gr_number LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.gr_number || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function generateNextDoNumber(doDate = '') {
  return withImmediateTx(() => {
    const prefix = String(getSetting('doc_prefix') || 'PPIT')
      .trim()
      .replace(/-+$/, '') || 'PPIT';
    const m = String(doDate || '').match(/^(\d{4})-/);
    const ceYear = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const beYear2 = String((ceYear + 543) % 100).padStart(2, '0');
    const basePrefix = `${prefix}-DO-${beYear2}`;
    const rows = db.prepare(`SELECT do_number FROM delivery_orders WHERE do_number LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.do_number || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

const JOURNAL_VOUCHER_PREFIX = {
  JV: 'JV',
  PJ: 'UV',
  SJ: 'SV',
  PV: 'PV',
  RV: 'RV'
};

function generateNextJournalNumber(journalType = 'JV', entryDate = '') {
  return withImmediateTx(() => {
    const type = String(journalType || 'JV').toUpperCase();
    const prefixCode = JOURNAL_VOUCHER_PREFIX[type] || type;
    const m = String(entryDate || '').match(/^(\d{4})-(\d{2})/);
    const now = new Date();
    const ceYear = m ? m[1] : String(now.getFullYear());
    const ceMonth = m ? m[2] : String(now.getMonth() + 1).padStart(2, '0');
    const basePrefix = `${prefixCode}${ceYear}${ceMonth}`;
    const rows = db.prepare(`SELECT entry_no FROM journal_entries WHERE entry_no LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.entry_no || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function generateNextAssetCode() {
  return withImmediateTx(() => {
    const basePrefix = 'AST-';
    const rows = db.prepare(`SELECT asset_code FROM fixed_assets WHERE asset_code LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = 0;
    for (const r of rows) {
      const suffix = String(r.asset_code || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${basePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  });
}

function generateNextDocSequence(docType = 'QT', docDate = '') {
  return withImmediateTx(() => {
    const type = String(docType || 'QT').toUpperCase();
    const cfg = db.prepare(`SELECT * FROM document_sequences WHERE doc_type = ?`).get(type);
    const prefix = (cfg?.prefix || `PPIT-${type}`).trim();
    const sep = cfg?.separator ?? '-';
    const yearDigits = Number(cfg?.year_digits ?? 2);
    const seqDigits = Math.max(2, Number(cfg?.seq_digits ?? 4));
    const m = String(docDate || '').match(/^(\d{4})-/);
    const ceYear = m ? parseInt(m[1], 10) : new Date().getFullYear();
    const beYearFull = String(ceYear + 543);
    const yearPart = yearDigits === 4 ? beYearFull : yearDigits === 2 ? beYearFull.slice(-2) : '';
    const basePrefix = `${prefix}${sep}${yearPart}`;

    let table = 'sale_documents';
    let col = 'doc_number';
    if (['PR', 'PO', 'WO', 'EXP', 'AP', 'EXP_CN'].includes(type)) table = 'purchase_documents';
    else if (type === 'GR') {
      table = 'goods_receipts';
      col = 'gr_number';
    } else if (type === 'DO') {
      table = 'delivery_orders';
      col = 'do_number';
    } else if (type === 'ISS') {
      table = 'stock_issues';
      col = 'issue_number';
    } else if (type === 'PV') {
      table = 'payment_vouchers';
      col = 'pv_number';
    } else if (type === 'ADV') {
      table = 'cash_advances';
      col = 'advance_no';
    } else if (type === 'JV') {
      table = 'journal_entries';
      col = 'entry_no';
    }

    const rows = db.prepare(`SELECT ${col} AS num FROM ${table} WHERE ${col} LIKE ?`).all(`${basePrefix}%`);
    let maxSeq = Math.max(0, Number(cfg?.next_seq || 1) - 1);
    for (const r of rows) {
      const suffix = String(r.num || '').slice(basePrefix.length);
      if (/^\d+$/.test(suffix)) {
        const n = parseInt(suffix, 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    const nextNum = maxSeq + 1;
    if (cfg) {
      db.prepare(`UPDATE document_sequences SET next_seq = ?, updated_at = datetime('now', 'localtime') WHERE doc_type = ?`).run(
        nextNum + 1,
        type
      );
    }
    return `${basePrefix}${String(nextNum).padStart(seqDigits, '0')}`;
  });
}

const COA_LEGACY_MAP = Object.freeze({
  '1101': '11101',
  '1102': '11120',
  '1103': '11102',
  '1104': '11320',
  '1110': '11301',
  '1120': '17101',
  '1125': '17102',
  '1130': '11310',
  '1140': '11501',
  '1201': '12601',
  '1202': '12602',
  '1209': '18601',
  '2101': '21301',
  '2104': '21310',
  '2110': '27101',
  '2115': '27102',
  '2120': '21901',
  '3101': '31201',
  '3201': '34200',
  '4101': '41101',
  '4102': '41201',
  '4201': '49010',
  '5101': '51111',
  '5102': '51210',
  '5103': '51211',
  '5201': '53011',
  '5202': '53050',
  '5203': '52011',
  '5204': '53211',
  '5205': '58010',
  '5206': '53151',
  '5299': '53990'
});

function resolveCoaCode(code) {
  const c = String(code || '').trim();
  if (!c) return '';
  if (COA_LEGACY_MAP[c]) {
    const exact = db.prepare(`SELECT code FROM chart_of_accounts WHERE code = ?`).get(c);
    if (!exact) return COA_LEGACY_MAP[c];
  }
  return c;
}

module.exports = {
  db,
  DB_PATH,
  DATA_DIR,
  WORKSPACE_DB_DIR,
  COA_LEGACY_MAP,
  resolveCoaCode,
  initDatabase,
  logActivity,
  getSetting,
  setSetting,
  withImmediateTx,
  generateNextOutgoingNumber,
  generateNextContractRefNo,
  contractRefSortExpr,
  normalizeContractRefCodes,
  generateNextIncomingNumber,
  generateNextPartnerCode,
  generateNextSalePartnerCode,
  generateNextProductCode,
  generateNextProductSku,
  generateNextSaleNumber,
  generateNextPurchaseNumber,
  generateNextGrNumber,
  generateNextDoNumber,
  generateNextWhtCertNo,
  generateNextJournalNumber,
  generateNextAssetCode,
  generateNextDocSequence,
  syncPartnersFromContracts,
  relinkContractsToPartners,
  relinkDocumentsToPartners,
  resolveValidPartnerId,
  findPartnerIdByName,
  partnerMatchSql,
  findDuplicatePartners,
  mergePartners
};
