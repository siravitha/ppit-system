const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { db, WORKSPACE_DB_DIR, logActivity, getSetting, setSetting } = require('../db');
const backup = require('../backup');
const notifier = require('../notifier');
const { workspaceSchema } = require('../workspaceDatabases');

const ROOT_DIR = path.join(__dirname, '..', '..');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

const RESET_CATEGORY_META = [
  {
    key: 'contracts',
    group: 'PPIT Doc',
    label: 'ทะเบียนสัญญา',
    description: 'ข้อมูลสัญญา เอกสารแนบ งวดงาน และดัชนีค้นหา AI ของสัญญาทั้งหมด',
    tables: ['contracts', 'contract_attachments', 'contract_installments', 'contract_embeddings'],
    uploadSubdir: 'contracts'
  },
  {
    key: 'outgoing',
    group: 'PPIT Doc',
    label: 'ทะเบียนหนังสือออก',
    description: 'เอกสารออกทั้งหมด พร้อมรีเซ็ตเลขรันถัดไปของทุกหมวดหนังสือกลับเป็น 1',
    tables: ['outgoing_documents'],
    uploadSubdir: 'outgoing'
  },
  {
    key: 'incoming',
    group: 'PPIT Doc',
    label: 'ทะเบียนหนังสือรับ',
    description: 'เอกสารรับเข้าทั้งหมด และปลดการเชื่อมโยงตอบกลับในหนังสือออก',
    tables: ['incoming_documents'],
    uploadSubdir: 'incoming'
  },
  {
    key: 'sale_documents',
    group: 'PPIT Sale — งานขาย & โครงการ',
    label: 'เอกสารขาย & ส่งมอบงาน (QT/SO/DO/IV/TX/RC)',
    description: 'ใบเสนอราคา ใบสั่งขาย ตารางงวดเช่า/งวดงาน ใบส่งของ ใบแจ้งหนี้ ใบกำกับภาษี ใบเสร็จรับเงิน และประวัติรับชำระ + รีเซ็ตเลขรัน',
    tables: ['sale_documents', 'sale_document_items', 'sale_document_schedules', 'sale_payments', 'delivery_orders', 'delivery_order_items'],
    uploadSubdir: null
  },
  {
    key: 'projects',
    group: 'PPIT Sale — งานขาย & โครงการ',
    label: 'แฟ้มโครงการ & งบ BOQ / VO / BG / Retention',
    description: 'โครงการ งบประมาณ BOQ ใบสั่งเปลี่ยนแปลงงาน VO งวดงาน หนังสือค้ำประกัน และเงินประกันผลงาน',
    tables: [
      'projects',
      'project_members',
      'project_budget_versions',
      'project_budget_lines',
      'project_change_orders',
      'project_change_order_lines',
      'project_milestones',
      'project_guarantees',
      'project_retention_transactions'
    ],
    uploadSubdir: null
  },
  {
    key: 'purchase_documents',
    group: 'PPIT Sale — จัดซื้อ & คลังสินค้า',
    label: 'เอกสารจัดซื้อ ค่าใช้จ่าย & ใบสำคัญจ่าย (PR/PO/WO/EXP/PV)',
    description: 'ใบขอซื้อ ใบสั่งซื้อ/สั่งจ้างเหมาช่วง บิลซื้อ ค่าใช้จ่าย ใบลดหนี้ฝั่งซื้อ และใบสำคัญจ่าย + รีเซ็ตเลขรัน',
    tables: ['purchase_documents', 'purchase_document_items', 'payment_vouchers', 'payment_voucher_allocations'],
    uploadSubdir: 'expenses'
  },
  {
    key: 'inventory',
    group: 'PPIT Sale — จัดซื้อ & คลังสินค้า',
    label: 'รับเข้า ตรวจรับ เบิก/โอนย้ายวัสดุ & สต๊อค (GR/ISS/TRF/Serial)',
    description: 'ใบรับเข้า/ตรวจรับงาน ใบเบิกวัสดุ ใบโอนย้ายคลัง Serial Number บัตรคุมสต๊อค และรีเซ็ตยอดคงเหลือทุกคลังเป็น 0',
    tables: ['goods_receipts', 'goods_receipt_items', 'stock_issues', 'stock_issue_items', 'stock_transfers', 'stock_transfer_items', 'warehouse_stocks', 'product_serials', 'product_stock_movements'],
    uploadSubdir: null
  },
  {
    key: 'finance',
    group: 'PPIT Sale — การเงิน & บัญชี',
    label: 'ธนาคาร เงินสดย่อย เงินทดรอง สินทรัพย์ & รายงานประจำ',
    description: 'บัญชีธนาคาร Statement กระทบยอด วงเงินสดย่อย เงินทดรองหน้างาน ทะเบียนสินทรัพย์/ค่าเสื่อมราคา และรายการรายงานประจำ',
    tables: ['bank_accounts', 'bank_transactions', 'petty_cash_funds', 'petty_cash_vouchers', 'cash_advances', 'fixed_assets', 'asset_depreciation_logs', 'periodic_report_items'],
    uploadSubdir: null
  },
  {
    key: 'accounting',
    group: 'PPIT Sale — การเงิน & บัญชี',
    label: 'สมุดรายวัน บัญชีแยกประเภท & ปิดงวด (GL)',
    description: 'ใบสำคัญรายวัน (JV/RV/PJ/PV) รายการบัญชีคู่ ประวัติแบบพิมพ์งบการเงิน/ภาษี และสถานะปิดงวดบัญชี (คงผังบัญชีหลักไว้)',
    tables: ['journal_entries', 'journal_lines', 'accounting_periods', 'accounting_form_records'],
    uploadSubdir: null
  },
  {
    key: 'egp',
    group: 'PPIT e-GP',
    label: 'ประกาศ & Watchlist ระบบ e-GP',
    description: 'ประวัติประกาศจัดซื้อจัดจ้างภาครัฐ คำค้น Watchlist และประวัติการซิงค์ RSS',
    tables: ['egp_announcements', 'egp_watchlists', 'egp_sync_logs'],
    uploadSubdir: null
  },
  {
    key: 'products',
    group: 'ข้อมูลหลัก & ระบบกลาง',
    label: 'ทะเบียนสินค้า บริการ & ชุด BOQ',
    description: 'ฐานข้อมูลสินค้า ราคาทุน/ขาย ชุด BOQ ซัพพลายเออร์สินค้า และประวัติปรับราคา',
    tables: ['products', 'product_vendors', 'product_bundle_items', 'product_price_history'],
    uploadSubdir: null
  },
  {
    key: 'partners',
    group: 'ข้อมูลหลัก & ระบบกลาง',
    label: 'ฐานข้อมูลคู่ค้า & ลูกค้า (รัฐ/เอกชน)',
    description: 'รายชื่อหน่วยงาน/คู่ค้า ผู้ติดต่อ ชื่อเรียกแทน (Alias) และปลดลิงก์จากสัญญา/เอกสาร',
    tables: ['partners', 'partner_contacts', 'partner_aliases'],
    uploadSubdir: null
  },
  {
    key: 'employees',
    group: 'ข้อมูลหลัก & ระบบกลาง',
    label: 'ทะเบียนพนักงาน & ลายเซ็น',
    description: 'ข้อมูลพนักงาน ลายเซ็นดิจิทัล และปลดการอ้างอิงในหนังสือออก/เอกสารขาย-ซื้อ',
    tables: ['employees'],
    uploadSubdir: null
  },
  {
    key: 'activity_logs',
    group: 'ข้อมูลหลัก & ระบบกลาง',
    label: 'ประวัติการใช้งานระบบ (Audit Log)',
    description: 'บันทึกประวัติการใช้งานระบบทั้งหมด (ระบบจะบันทึกเหตุการณ์ล้างข้อมูลใหม่ให้อัตโนมัติ)',
    tables: ['activity_logs'],
    uploadSubdir: null
  },
  {
    key: 'ai_embeddings',
    group: 'ข้อมูลหลัก & ระบบกลาง',
    label: 'ดัชนีค้นหา AI / RAG Embeddings',
    description: 'ล้างเฉพาะข้อมูล Vector สำหรับ AI ค้นหาสัญญา (ไม่ลบข้อมูลสัญญา)',
    tables: ['contract_embeddings'],
    uploadSubdir: null
  },
  {
    key: 'sale_branches_templates',
    group: 'PPIT Sale — สาขา & แบบพิมพ์',
    label: 'สาขา คลังสินค้า & แบบพิมพ์กำหนดเอง',
    description: 'ข้อมูลสาขา คลังสินค้า ยอดสต็อกคงเหลือรายคลัง และแบบพิมพ์/ฟอร์มเอกสารที่กำหนดเอง',
    tables: ['branches', 'warehouses', 'print_templates'],
    uploadSubdir: null
  },
  {
    key: 'sale_partners',
    group: 'PPIT Sale — ลูกค้า & คู่ค้า',
    label: 'ฐานข้อมูลลูกค้า & คู่ค้า (PPIT Sale)',
    description: 'รายชื่อลูกค้า/ผู้ขาย ผู้ติดต่อ และชื่อเรียกแทนของ PPIT Sale ใน ppit-sale.db (ไม่กระทบ PPIT Doc)',
    tables: ['sale_partners', 'sale_partner_contacts', 'sale_partner_aliases'],
    uploadSubdir: null
  }
];

const RESET_VALID_KEYS = new Set(RESET_CATEGORY_META.map((c) => c.key));
const RESET_ALL_SALE_EXPANDED = [
  'accounting',
  'finance',
  'inventory',
  'purchase_documents',
  'sale_documents',
  'projects',
  'products',
  'sale_branches_templates',
  'sale_partners'
];
const RESET_ALL_EXPANDED = [
  'accounting',
  'finance',
  'inventory',
  'purchase_documents',
  'sale_documents',
  'projects',
  'contracts',
  'outgoing',
  'incoming',
  'egp',
  'products',
  'sale_partners',
  'partners',
  'employees',
  'activity_logs'
];

function countRows(tableName) {
  return db.prepare(`SELECT COUNT(*) AS c FROM "${tableName}"`).get().c;
}

function clearDirectoryContents(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      removed += clearDirectoryContents(full);
      try {
        fs.rmdirSync(full);
      } catch {
        /* ignore */
      }
    } else {
      try {
        fs.unlinkSync(full);
        removed += 1;
      } catch {
        /* ignore */
      }
    }
  }
  return removed;
}

function registerAdminOpsRoutes(app, { adminOnly }) {
  // =========================
  // BACKUP / RESTORE
  // =========================
  const uploadRestore = multer({ dest: backup.TMP_DIR, limits: { fileSize: 1024 * 1024 * 1024 } });
  const removeTmp = (f) => {
    try {
      if (f && fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      /* ignore */
    }
  };

  app.get('/api/admin/backups', ...adminOnly, (req, res) => {
    let last = null;
    try {
      last = JSON.parse(getSetting('backup_last_result', '') || 'null');
    } catch {
      last = null;
    }
    res.json({
      backups: backup.listBackups(),
      settings: {
        auto_enabled: getSetting('backup_auto_enabled', '1') === '1',
        extra_dir: getSetting('backup_extra_dir', ''),
        last_result: last
      }
    });
  });

  app.put('/api/admin/backup-settings', ...adminOnly, (req, res) => {
    const { auto_enabled, extra_dir } = req.body || {};
    if (auto_enabled !== undefined) setSetting('backup_auto_enabled', auto_enabled ? '1' : '0');
    if (extra_dir !== undefined) {
      const dir = String(extra_dir || '').trim();
      if (dir) {
        if (!path.isAbsolute(dir)) {
          return res.status(400).json({ error: 'โฟลเดอร์สำรองเพิ่มเติมต้องเป็นพาธเต็ม เช่น D:\\Backup\\PPIT หรือ \\\\NAS\\backup' });
        }
        try {
          fs.mkdirSync(dir, { recursive: true });
          fs.accessSync(dir, fs.constants.W_OK);
        } catch (err) {
          return res.status(400).json({ error: `ไม่สามารถเขียนไฟล์ในโฟลเดอร์นี้ได้: ${err.message}` });
        }
      }
      setSetting('backup_extra_dir', dir);
    }
    logActivity(req.user, 'UPDATE', 'settings', null, 'ตั้งค่าการสำรองข้อมูลอัตโนมัติ');
    res.json({ ok: true });
  });

  app.post('/api/admin/backups/run', ...adminOnly, async (req, res) => {
    try {
      res.json(await backup.createBackup('manual', req.user));
    } catch (err) {
      res.status(500).json({ error: `สำรองข้อมูลไม่สำเร็จ: ${err.message}` });
    }
  });

  app.get('/api/admin/backups/:name/download', ...adminOnly, (req, res) => {
    const name = req.params.name;
    if (!backup.isValidBackupName(name) || !fs.existsSync(backup.backupPath(name))) {
      return res.status(404).json({ error: 'ไม่พบไฟล์สำรองที่ระบุ' });
    }
    logActivity(req.user, 'BACKUP', 'system', null, `ดาวน์โหลดไฟล์สำรอง ${name}`);
    res.download(backup.backupPath(name), name);
  });

  app.post('/api/admin/restore', ...adminOnly, uploadRestore.single('file'), async (req, res) => {
    const tmp = req.file?.path;
    try {
      if (req.body?.confirm !== 'RESTORE') return res.status(400).json({ error: 'ต้องยืนยันการกู้คืนด้วยคำว่า RESTORE' });
      if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์สำรอง (.db)' });
      res.json({ ok: true, ...(await backup.restoreFromFile(tmp, req.user)) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    } finally {
      removeTmp(tmp);
    }
  });

  app.post('/api/admin/restore-from/:name', ...adminOnly, async (req, res) => {
    try {
      const name = req.params.name;
      if (req.body?.confirm !== 'RESTORE') return res.status(400).json({ error: 'ต้องยืนยันการกู้คืนด้วยคำว่า RESTORE' });
      if (!backup.isValidBackupName(name) || !fs.existsSync(backup.backupPath(name))) {
        return res.status(404).json({ error: 'ไม่พบไฟล์สำรองที่ระบุ' });
      }
      res.json({ ok: true, ...(await backup.restoreFromFile(backup.backupPath(name), req.user)) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =========================
  // PROACTIVE NOTIFICATIONS (TELEGRAM / LINE)
  // =========================
  app.get('/api/admin/notify-settings', ...adminOnly, (req, res) => {
    res.json({
      notify_enabled: getSetting('notify_enabled', '0') === '1',
      notify_channel: getSetting('notify_channel', 'telegram'),
      telegram_bot_token: getSetting('telegram_bot_token', ''),
      telegram_chat_id: getSetting('telegram_chat_id', ''),
      telegram_approval_enabled: getSetting('telegram_approval_enabled', '1') !== '0',
      telegram_approver_user_ids: getSetting('telegram_approver_user_ids', ''),
      line_channel_token: getSetting('line_channel_token', ''),
      line_target_id: getSetting('line_target_id', ''),
      notify_hour: getSetting('notify_hour', '8'),
      notify_last_sent_date: getSetting('notify_last_sent_date', ''),
      app_public_url: getSetting('app_public_url', 'https://183.89.207.216:3443')
    });
  });

  app.put('/api/admin/notify-settings', ...adminOnly, (req, res) => {
    const b = req.body || {};
    if (b.app_public_url !== undefined) {
      const urlVal = String(b.app_public_url || '').trim().replace(/\/+$/, '');
      if (urlVal && !/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(urlVal)) {
        return res.status(400).json({ error: 'รูปแบบ URL ไม่ถูกต้อง (ต้องขึ้นต้นด้วย http:// หรือ https://)' });
      }
      setSetting('app_public_url', urlVal);
    }
    if (b.notify_enabled !== undefined) setSetting('notify_enabled', b.notify_enabled ? '1' : '0');
    if (b.telegram_approval_enabled !== undefined) setSetting('telegram_approval_enabled', b.telegram_approval_enabled ? '1' : '0');
    for (const k of ['notify_channel', 'telegram_bot_token', 'telegram_chat_id', 'telegram_approver_user_ids', 'line_channel_token', 'line_target_id', 'notify_hour']) {
      if (b[k] !== undefined) setSetting(k, String(b[k]).trim());
    }
    logActivity(req.user, 'UPDATE', 'settings', null, 'อัปเดตการตั้งค่าแจ้งเตือนอัตโนมัติ (Telegram / LINE)', req);
    res.json({ ok: true });
  });

  app.post('/api/admin/notify-test', ...adminOnly, async (req, res) => {
    try {
      const result = await notifier.sendDigest({ isTest: true, user: req.user });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =========================
  // DATA RESET (PER CATEGORY OR ALL)
  // =========================
  app.get('/api/admin/data-reset/summary', ...adminOnly, (req, res) => {
    const categories = RESET_CATEGORY_META.map((meta) => {
      const breakdown = {};
      for (const tbl of meta.tables) {
        breakdown[tbl] = countRows(tbl);
      }
      let count = breakdown[meta.tables[0]] || 0;
      if (meta.key === 'inventory') {
        count = (breakdown.goods_receipts || 0) + (breakdown.stock_issues || 0) + (breakdown.stock_transfers || 0) + (breakdown.product_stock_movements || 0);
      } else if (meta.key === 'finance') {
        count =
          (breakdown.bank_accounts || 0) +
          (breakdown.petty_cash_funds || 0) +
          (breakdown.cash_advances || 0) +
          (breakdown.fixed_assets || 0);
      } else if (meta.key === 'purchase_documents') {
        count = (breakdown.purchase_documents || 0) + (breakdown.payment_vouchers || 0);
      } else if (meta.key === 'sale_documents') {
        count = (breakdown.sale_documents || 0) + (breakdown.delivery_orders || 0);
      } else if (meta.key === 'egp') {
        count = (breakdown.egp_announcements || 0) + (breakdown.egp_watchlists || 0);
      }
      return {
        key: meta.key,
        group: meta.group,
        label: meta.label,
        description: meta.description,
        count,
        breakdown,
        hasUploads: Boolean(meta.uploadSubdir)
      };
    });
    res.json({ ok: true, categories });
  });

  app.post('/api/admin/data-reset', ...adminOnly, async (req, res) => {
    try {
      const body = req.body || {};
      const rawTargets = Array.isArray(body.targets) ? body.targets : [];
      if (rawTargets.length === 0) {
        return res.status(400).json({ error: 'กรุณาเลือกอย่างน้อย 1 หัวข้อที่ต้องการล้างข้อมูล' });
      }
      const isSaleFactoryReset = rawTargets.includes('sale_factory_reset');
      const expectedConfirm = isSaleFactoryReset ? 'RESET SALE' : 'RESET';
      if (body.confirm !== expectedConfirm) {
        return res.status(400).json({ error: `ต้องพิมพ์คำว่า ${expectedConfirm} เพื่อยืนยันการล้างข้อมูล` });
      }
      for (const t of rawTargets) {
        if (t !== 'all' && t !== 'all_sale' && t !== 'sale_factory_reset' && !RESET_VALID_KEYS.has(t)) {
          return res.status(400).json({ error: `หัวข้อล้างข้อมูลไม่ถูกต้อง: ${String(t)}` });
        }
      }

      const expandedTargets = [];
      const addUnique = (k) => {
        if (!expandedTargets.includes(k)) expandedTargets.push(k);
      };
      for (const t of rawTargets) {
        if (t === 'all') {
          for (const k of RESET_ALL_EXPANDED) addUnique(k);
        } else if (t === 'all_sale' || t === 'sale_factory_reset') {
          for (const k of RESET_ALL_SALE_EXPANDED) addUnique(k);
        } else {
          addUnique(t);
        }
      }
      const orderRank = new Map([...RESET_ALL_EXPANDED, 'sale_branches_templates', 'ai_embeddings'].map((k, idx) => [k, idx]));
      expandedTargets.sort((a, b) => (orderRank.get(a) ?? 999) - (orderRank.get(b) ?? 999));

      // Always take a consistent safety backup BEFORE deleting any records
      const safety = await backup.createBackup('pre-reset', req.user);

      const cleared = {};
      const seqTables = new Set();

      const hasSeqTable = Boolean(
        db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'`).get()
      );
      const resetDocSeq = db.prepare(`UPDATE document_sequences SET next_seq = 1 WHERE doc_type = ?`);

      db.exec('BEGIN IMMEDIATE');
      try {
        for (const key of expandedTargets) {
          if (key === 'accounting') {
            const jCount = countRows('journal_entries');
            db.exec(`DELETE FROM accounting_form_records`);
            db.exec(`DELETE FROM journal_lines`);
            db.exec(`DELETE FROM journal_entries`);
            db.exec(`DELETE FROM accounting_periods`);
            resetDocSeq.run('JV');
            for (const tbl of ['journal_entries', 'journal_lines', 'accounting_periods', 'accounting_form_records']) seqTables.add(tbl);
            cleared.accounting = jCount;
          } else if (key === 'finance') {
            const fCount =
              countRows('bank_accounts') +
              countRows('petty_cash_funds') +
              countRows('cash_advances') +
              countRows('fixed_assets') +
              countRows('periodic_report_items');
            db.exec(`UPDATE payment_vouchers SET bank_account_id = NULL, petty_cash_fund_id = NULL`);
            db.exec(`DELETE FROM periodic_report_items`);
            db.exec(`DELETE FROM asset_depreciation_logs`);
            db.exec(`DELETE FROM fixed_assets`);
            db.exec(`DELETE FROM cash_advances`);
            db.exec(`DELETE FROM petty_cash_vouchers`);
            db.exec(`DELETE FROM petty_cash_funds`);
            db.exec(`DELETE FROM bank_transactions`);
            db.exec(`DELETE FROM bank_accounts`);
            resetDocSeq.run('ADV');
            for (const tbl of [
              'periodic_report_items',
              'asset_depreciation_logs',
              'fixed_assets',
              'cash_advances',
              'petty_cash_vouchers',
              'petty_cash_funds',
              'bank_transactions',
              'bank_accounts'
            ]) {
              seqTables.add(tbl);
            }
            cleared.finance = fCount;
          } else if (key === 'inventory') {
            const invCount = countRows('goods_receipts') + countRows('stock_issues') + countRows('stock_transfers') + countRows('product_stock_movements');
            db.exec(`UPDATE purchase_document_items SET received_qty = 0`);
            db.exec(`UPDATE products SET stock_qty = 0`);
            db.exec(`UPDATE warehouse_stocks SET qty_on_hand = 0`);
            db.exec(`DELETE FROM stock_transfer_items`);
            db.exec(`DELETE FROM stock_transfers`);
            db.exec(`DELETE FROM stock_issue_items`);
            db.exec(`DELETE FROM stock_issues`);
            db.exec(`DELETE FROM goods_receipt_items`);
            db.exec(`DELETE FROM goods_receipts`);
            db.exec(`DELETE FROM product_serials`);
            db.exec(`DELETE FROM product_stock_movements`);
            resetDocSeq.run('GR');
            resetDocSeq.run('ISS');
            for (const tbl of [
              'stock_transfer_items',
              'stock_transfers',
              'stock_issue_items',
              'stock_issues',
              'goods_receipt_items',
              'goods_receipts',
              'product_serials',
              'product_stock_movements'
            ]) {
              seqTables.add(tbl);
            }
            cleared.inventory = invCount;
          } else if (key === 'purchase_documents') {
            const pDocCount = countRows('purchase_documents') + countRows('payment_vouchers');
            db.exec(`UPDATE goods_receipts SET purchase_doc_id = NULL WHERE purchase_doc_id IS NOT NULL`);
            db.exec(`UPDATE petty_cash_vouchers SET purchase_doc_id = NULL WHERE purchase_doc_id IS NOT NULL`);
            db.exec(`DELETE FROM payment_voucher_allocations`);
            db.exec(`DELETE FROM payment_vouchers`);
            db.exec(`DELETE FROM purchase_document_items`);
            db.exec(`DELETE FROM purchase_documents`);
            for (const dt of ['PR', 'PO', 'WO', 'EXP', 'EXP_CN', 'PV']) resetDocSeq.run(dt);
            for (const tbl of [
              'payment_voucher_allocations',
              'payment_vouchers',
              'purchase_document_items',
              'purchase_documents'
            ]) {
              seqTables.add(tbl);
            }
            cleared.purchase_documents = pDocCount;
          } else if (key === 'sale_documents') {
            const sDocCount = countRows('sale_documents') + countRows('delivery_orders');
            db.exec(`UPDATE project_retention_transactions SET sale_doc_id = NULL WHERE sale_doc_id IS NOT NULL`);
            db.exec(`DELETE FROM delivery_order_items`);
            db.exec(`DELETE FROM delivery_orders`);
            db.exec(`DELETE FROM sale_payments`);
            db.exec(`DELETE FROM sale_document_schedules`);
            db.exec(`DELETE FROM sale_document_items`);
            db.exec(`DELETE FROM sale_documents`);
            for (const dt of ['QT', 'SO', 'DO', 'BL', 'IV', 'TX', 'RC', 'CN', 'DN']) resetDocSeq.run(dt);
            for (const tbl of [
              'delivery_order_items',
              'delivery_orders',
              'sale_payments',
              'sale_document_schedules',
              'sale_document_items',
              'sale_documents'
            ]) {
              seqTables.add(tbl);
            }
            cleared.sale_documents = sDocCount;
          } else if (key === 'projects') {
            const prjCount = countRows('projects');
            db.exec(`UPDATE sale_documents SET project_id = NULL, sales_order_id = NULL WHERE project_id IS NOT NULL OR sales_order_id IS NOT NULL`);
            db.exec(`UPDATE purchase_documents SET project_id = NULL WHERE project_id IS NOT NULL`);
            db.exec(`UPDATE stock_issues SET project_id = NULL WHERE project_id IS NOT NULL`);
            db.exec(`UPDATE petty_cash_vouchers SET project_id = NULL WHERE project_id IS NOT NULL`);
            db.exec(`UPDATE cash_advances SET project_id = NULL WHERE project_id IS NOT NULL`);
            db.exec(`UPDATE purchase_document_items SET cost_code_id = NULL WHERE cost_code_id IS NOT NULL`);
            db.exec(`UPDATE stock_issue_items SET cost_code_id = NULL WHERE cost_code_id IS NOT NULL`);
            db.exec(`DELETE FROM project_retention_transactions`);
            db.exec(`DELETE FROM project_guarantees`);
            db.exec(`DELETE FROM project_milestones`);
            db.exec(`DELETE FROM project_change_order_lines`);
            db.exec(`DELETE FROM project_budget_lines`);
            db.exec(`DELETE FROM project_budget_versions`);
            db.exec(`DELETE FROM project_change_orders`);
            db.exec(`DELETE FROM project_cost_codes`);
            db.exec(`DELETE FROM project_members`);
            db.exec(`DELETE FROM projects`);
            for (const tbl of [
              'project_retention_transactions',
              'project_guarantees',
              'project_milestones',
              'project_change_order_lines',
              'project_budget_lines',
              'project_budget_versions',
              'project_change_orders',
              'project_cost_codes',
              'project_members',
              'projects'
            ]) {
              seqTables.add(tbl);
            }
            cleared.projects = prjCount;
          } else if (key === 'sale_branches_templates') {
            const sbtCount = countRows('branches') + countRows('warehouses') + countRows('print_templates');
            db.exec(`DELETE FROM stock_transfer_items`);
            db.exec(`DELETE FROM stock_transfers`);
            db.exec(`DELETE FROM warehouse_stocks`);
            db.exec(`DELETE FROM warehouses`);
            db.exec(`DELETE FROM branches`);
            db.exec(`DELETE FROM print_templates WHERE COALESCE(is_default, 0) = 0`);
            for (const tbl of [
              'stock_transfer_items',
              'stock_transfers',
              'warehouse_stocks',
              'warehouses',
              'branches',
              'print_templates'
            ]) {
              seqTables.add(tbl);
            }
            cleared.sale_branches_templates = sbtCount;
          } else if (key === 'sale_partners') {
            const spCount = countRows('sale_partners');
            db.exec(`UPDATE sale_documents SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE purchase_documents SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE projects SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE goods_receipts SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`DELETE FROM sale_partner_aliases`);
            db.exec(`DELETE FROM sale_partner_contacts`);
            db.exec(`DELETE FROM sale_partners`);
            for (const tbl of ['sale_partner_aliases', 'sale_partner_contacts', 'sale_partners']) {
              seqTables.add(tbl);
            }
            cleared.sale_partners = spCount;
          } else if (key === 'contracts') {
            const cCount = countRows('contracts');
            db.exec(`UPDATE outgoing_documents SET reference_contract_id = NULL WHERE reference_contract_id IS NOT NULL`);
            db.exec(`UPDATE incoming_documents SET reference_contract_id = NULL WHERE reference_contract_id IS NOT NULL`);
            db.exec(`UPDATE projects SET registry_contract_id = NULL WHERE registry_contract_id IS NOT NULL`);
            db.exec(`UPDATE sale_documents SET contract_id = NULL, installment_id = NULL WHERE contract_id IS NOT NULL OR installment_id IS NOT NULL`);
            db.exec(`UPDATE purchase_documents SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE goods_receipts SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE delivery_orders SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE stock_issues SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE product_stock_movements SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE product_serials SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE journal_entries SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`UPDATE journal_lines SET contract_id = NULL WHERE contract_id IS NOT NULL`);
            db.exec(`DELETE FROM contract_embeddings`);
            db.exec(`DELETE FROM contract_installments`);
            db.exec(`DELETE FROM contract_attachments`);
            db.exec(`DELETE FROM contracts`);
            for (const tbl of ['contracts', 'contract_attachments', 'contract_installments', 'contract_embeddings']) {
              seqTables.add(tbl);
            }
            cleared.contracts = cCount;
          } else if (key === 'outgoing') {
            const oCount = countRows('outgoing_documents');
            db.exec(`DELETE FROM outgoing_documents`);
            db.exec(`UPDATE outgoing_categories SET next_seq = 1`);
            seqTables.add('outgoing_documents');
            cleared.outgoing = oCount;
          } else if (key === 'incoming') {
            const iCount = countRows('incoming_documents');
            db.exec(`UPDATE outgoing_documents SET reference_incoming_id = NULL WHERE reference_incoming_id IS NOT NULL`);
            db.exec(`DELETE FROM incoming_documents`);
            seqTables.add('incoming_documents');
            cleared.incoming = iCount;
          } else if (key === 'egp') {
            const egpCount = countRows('egp_announcements') + countRows('egp_watchlists');
            db.exec(`DELETE FROM egp_announcements`);
            db.exec(`DELETE FROM egp_watchlists`);
            db.exec(`DELETE FROM egp_sync_logs`);
            for (const tbl of ['egp_announcements', 'egp_watchlists', 'egp_sync_logs']) seqTables.add(tbl);
            cleared.egp = egpCount;
          } else if (key === 'products') {
            const prodCount = countRows('products');
            db.exec(`UPDATE sale_document_items SET product_id = NULL WHERE product_id IS NOT NULL`);
            db.exec(`UPDATE purchase_document_items SET product_id = NULL WHERE product_id IS NOT NULL`);
            db.exec(`UPDATE goods_receipt_items SET product_id = NULL WHERE product_id IS NOT NULL`);
            db.exec(`UPDATE delivery_order_items SET product_id = NULL WHERE product_id IS NOT NULL`);
            db.exec(`UPDATE stock_issue_items SET product_id = NULL WHERE product_id IS NOT NULL`);
            db.exec(`DELETE FROM stock_transfer_items`);
            db.exec(`DELETE FROM warehouse_stocks`);
            db.exec(`DELETE FROM product_price_history`);
            db.exec(`DELETE FROM product_bundle_items`);
            db.exec(`DELETE FROM product_vendors`);
            db.exec(`DELETE FROM product_serials`);
            db.exec(`DELETE FROM product_stock_movements`);
            db.exec(`DELETE FROM products`);
            for (const tbl of ['stock_transfer_items', 'warehouse_stocks', 'product_price_history', 'product_bundle_items', 'product_vendors', 'product_serials', 'product_stock_movements', 'products']) {
              seqTables.add(tbl);
            }
            cleared.products = prodCount;
          } else if (key === 'partners') {
            if (countRows('projects') > 0) {
              const err = new Error('ไม่สามารถล้างฐานข้อมูลคู่ค้าได้ เนื่องจากยังมีข้อมูล "แฟ้มโครงการ (Projects)" อ้างอิงอยู่ กรุณาเลือกล้างแฟ้มโครงการพร้อมกัน');
              err.statusCode = 409;
              throw err;
            }
            const pCount = countRows('partners');
            db.exec(`UPDATE contracts SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE incoming_documents SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE outgoing_documents SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE sale_documents SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE purchase_documents SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE goods_receipts SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE delivery_orders SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE payment_vouchers SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE journal_lines SET partner_id = NULL WHERE partner_id IS NOT NULL`);
            db.exec(`UPDATE sale_documents SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE purchase_documents SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE goods_receipts SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE delivery_orders SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE payment_vouchers SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`UPDATE journal_lines SET sale_partner_id = NULL WHERE sale_partner_id IS NOT NULL`);
            db.exec(`DELETE FROM product_vendors`);
            db.exec(`DELETE FROM sale_partner_aliases`);
            db.exec(`DELETE FROM sale_partner_contacts`);
            db.exec(`DELETE FROM sale_partners`);
            db.exec(`DELETE FROM partner_aliases`);
            db.exec(`DELETE FROM partner_contacts`);
            db.exec(`DELETE FROM partners`);
            for (const tbl of ['partners', 'partner_contacts', 'partner_aliases', 'sale_partners', 'sale_partner_contacts', 'sale_partner_aliases']) {
              seqTables.add(tbl);
            }
            cleared.partners = pCount;
          } else if (key === 'employees') {
            const eCount = countRows('employees');
            db.exec(`
              UPDATE outgoing_documents
              SET creator_employee_id = NULL, approver_employee_id = NULL
              WHERE creator_employee_id IS NOT NULL OR approver_employee_id IS NOT NULL
            `);
            db.exec(`UPDATE sale_documents SET salesperson_id = NULL, approver_id = NULL WHERE salesperson_id IS NOT NULL OR approver_id IS NOT NULL`);
            db.exec(`UPDATE purchase_documents SET approver_id = NULL WHERE approver_id IS NOT NULL`);
            db.exec(`UPDATE petty_cash_funds SET custodian_employee_id = NULL WHERE custodian_employee_id IS NOT NULL`);
            db.exec(`UPDATE cash_advances SET employee_id = NULL WHERE employee_id IS NOT NULL`);
            db.exec(`DELETE FROM employees`);
            seqTables.add('employees');
            cleared.employees = eCount;
          } else if (key === 'activity_logs') {
            const lCount = countRows('activity_logs');
            db.exec(`DELETE FROM activity_logs`);
            seqTables.add('activity_logs');
            cleared.activity_logs = lCount;
          } else if (key === 'ai_embeddings') {
            const embCount = countRows('contract_embeddings');
            db.exec(`DELETE FROM contract_embeddings`);
            seqTables.add('contract_embeddings');
            cleared.ai_embeddings = embCount;
          }
        }

        if (isSaleFactoryReset) {
          db.prepare(`INSERT OR REPLACE INTO sale_settings (key, value) VALUES ('company_bank_accounts', '[]')`).run();
          db.prepare(`DELETE FROM sale_settings WHERE key IN ('sale_menu_visibility', 'product_master_options', 'system_master_options')`).run();
          db.exec(`DELETE FROM sale_employees`);
          seqTables.add('sale_employees');
          db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('company_bank_accounts', '[]')`).run();
          db.prepare(`DELETE FROM settings WHERE key IN ('sale_menu_visibility', 'product_master_options', 'system_master_options')`).run();
          cleared.sale_settings = 1;
        }

        if (hasSeqTable || WORKSPACE_DB_DIR) {
          for (const tbl of seqTables) {
            const schema = WORKSPACE_DB_DIR ? workspaceSchema(tbl) : 'main';
            db.prepare(`DELETE FROM ${schema}.sqlite_sequence WHERE name = ?`).run(tbl);
          }
        }

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      let deletedFiles = 0;
      if (body.delete_uploads === true && process.env.PPIT_TEST_ISOLATED !== '1') {
        for (const key of expandedTargets) {
          const meta = RESET_CATEGORY_META.find((c) => c.key === key);
          if (meta?.uploadSubdir) {
            deletedFiles += clearDirectoryContents(path.join(UPLOADS_DIR, meta.uploadSubdir));
          }
        }
      }

      const labelList = expandedTargets
        .map((k) => RESET_CATEGORY_META.find((c) => c.key === k)?.label || k)
        .join(', ');
      logActivity(
        req.user,
        'RESET_DATA',
        'system',
        null,
        `ล้างข้อมูล (${labelList}) สำรองก่อนล้างที่ ${safety.name}${deletedFiles ? ` + ลบไฟล์อัปโหลด ${deletedFiles} ไฟล์` : ''}`,
        req
      );

      res.json({
        ok: true,
        safety_backup: safety.name,
        targets: expandedTargets,
        cleared,
        deleted_files: deletedFiles
      });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: `ล้างข้อมูลไม่สำเร็จ: ${err.message}` });
    }
  });
}

module.exports = { registerAdminOpsRoutes };
