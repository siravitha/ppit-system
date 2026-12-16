const multer = require('multer');
const ExcelJS = require('exceljs');
const { db, logActivity, withImmediateTx, generateNextAssetCode, generateNextDocSequence } = require('../../../server/db');
const {
  round2,
  assertPeriodOpen,
  postJournalEntry,
  voidSourceJournals,
  autoPostPettyCashVoucher,
  autoPostCashAdvance
} = require('../../../server/accountingEngine');
const notifier = require('../../../server/notifier');
const { authenticate, requirePermission } = require('../../../server/auth');

const uploadStatement = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

function parseDateFlexible(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    let y = parseInt(m[1], 10);
    if (y > 2400) y -= 543;
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
  }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) {
    let y = parseInt(m[3], 10);
    if (y > 2400) y -= 543;
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2})(?:\s|$)/);
  if (m) {
    let y = parseInt(m[3], 10);
    y = y >= 50 ? 2500 + y - 543 : 2000 + y;
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  return '';
}

function registerFinanceAdvancedRoutes(app) {
  const requireRead = [authenticate, requirePermission('page_sale')];
  const requireWrite = [authenticate, requirePermission('can_write_sale')];
  const requireDelete = [authenticate, requirePermission('can_delete')];

  // =====================================
  // PHASE 4A: BANK RECONCILIATION
  // =====================================
  function syncCompanySettingsToBankAccounts() {
    try {
      const rows = db
        .prepare(
          `SELECT key, value FROM settings WHERE key IN ('company_bank_accounts', 'company_bank_name', 'company_bank_branch', 'company_bank_account_no', 'company_bank_account_name')`
        )
        .all();
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      let list = [];
      if (map.company_bank_accounts) {
        try {
          const parsed = JSON.parse(map.company_bank_accounts);
          if (Array.isArray(parsed)) list = parsed;
        } catch {}
      }
      if (list.length === 0 && (map.company_bank_name || map.company_bank_account_no)) {
        list.push({
          bank_name: map.company_bank_name || '',
          branch: map.company_bank_branch || '',
          account_no: map.company_bank_account_no || '',
          account_name: map.company_bank_account_name || ''
        });
      }
      for (const b of list) {
        const bName = String(b?.bank_name || '').trim();
        const bNo = String(b?.account_no || '').trim();
        const bBranch = String(b?.branch || '').trim();
        const bAccName = String(b?.account_name || '').trim();
        if (!bName && !bNo) continue;
        const existing = bNo
          ? db.prepare(`SELECT id FROM bank_accounts WHERE account_no = ? LIMIT 1`).get(bNo)
          : db.prepare(`SELECT id FROM bank_accounts WHERE bank_name = ? AND account_name = ? LIMIT 1`).get(bName, bAccName);
        if (!existing) {
          db.prepare(
            `INSERT INTO bank_accounts (bank_name, branch, account_no, account_name, account_code, opening_balance)
             VALUES (?, ?, ?, ?, '11120', 0)`
          ).run(bName || 'ธนาคาร', bBranch, bNo, bAccName);
        }
      }
    } catch {}
  }

  app.get('/api/finance/bank-accounts', ...requireRead, (req, res) => {
    syncCompanySettingsToBankAccounts();
    const accounts = db.prepare(`SELECT * FROM bank_accounts ORDER BY id ASC`).all();
    const withStats = accounts.map((a) => {
      const stats = db
        .prepare(
          `SELECT COUNT(*) AS total_tx,
                  SUM(CASE WHEN reconcile_status = 'unmatched' THEN 1 ELSE 0 END) AS unmatched_count,
                  COALESCE(SUM(deposit - withdrawal), 0) AS net_movement
           FROM bank_transactions WHERE bank_account_id = ?`
        )
        .get(a.id);
      return {
        ...a,
        total_tx: stats?.total_tx || 0,
        unmatched_count: stats?.unmatched_count || 0,
        computed_balance: round2((a.opening_balance || 0) + (stats?.net_movement || 0))
      };
    });
    res.json({ data: withStats });
  });

  app.post('/api/finance/bank-accounts', ...requireWrite, (req, res) => {
    const b = req.body || {};
    const bankName = String(b.bank_name || '').trim();
    const accountNo = String(b.account_no || '').trim();
    if (!bankName || !accountNo) return res.status(400).json({ error: 'กรุณากรอกชื่อธนาคารและเลขที่บัญชี' });

    const dup = db.prepare(`SELECT id FROM bank_accounts WHERE account_no = ?`).get(accountNo);
    if (dup) return res.status(409).json({ error: `เลขที่บัญชี ${accountNo} มีในระบบแล้ว` });

    const ins = db
      .prepare(
        `INSERT INTO bank_accounts (bank_name, branch, account_no, account_name, account_code, opening_balance)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        bankName,
        String(b.branch || '').trim(),
        accountNo,
        String(b.account_name || '').trim(),
        String(b.account_code || '11120').trim(),
        round2(Number(b.opening_balance) || 0)
      );
    const created = db.prepare(`SELECT * FROM bank_accounts WHERE id = ?`).get(Number(ins.lastInsertRowid));
    try {
      const row = db.prepare(`SELECT value FROM settings WHERE key = 'company_bank_accounts'`).get();
      let list = [];
      if (row?.value) {
        try {
          const parsed = JSON.parse(row.value);
          if (Array.isArray(parsed)) list = parsed;
        } catch {}
      }
      if (!list.some((x) => String(x?.account_no || '').trim() === accountNo)) {
        list.push({
          id: `bank-${created.id}`,
          bank_name: bankName,
          branch: String(b.branch || '').trim(),
          account_no: accountNo,
          account_name: String(b.account_name || '').trim(),
          promptpay_id: '',
          is_default: list.length === 0
        });
        db.prepare(
          `INSERT INTO settings (key, value) VALUES ('company_bank_accounts', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(JSON.stringify(list));
      }
    } catch {}
    res.status(201).json({ data: created });
  });

  app.get('/api/finance/bank-transactions', ...requireRead, (req, res) => {
    const { bank_account_id = '', status = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (bank_account_id) {
      where += ` AND bt.bank_account_id = ?`;
      params.push(parseInt(bank_account_id, 10));
    }
    if (status) {
      where += ` AND bt.reconcile_status = ?`;
      params.push(String(status));
    }
    const rows = db
      .prepare(
        `SELECT bt.*, ba.bank_name, ba.account_no
         FROM bank_transactions bt
         JOIN bank_accounts ba ON bt.bank_account_id = ba.id
         ${where}
         ORDER BY bt.tx_date DESC, bt.id DESC LIMIT 200`
      )
      .all(...params);

    // Also include recent candidate sale_payments & purchase_documents for manual match UI
    const saleCandidates = db
      .prepare(
        `SELECT sp.id, sp.payment_date, sp.amount, s.doc_number, s.customer_name
         FROM sale_payments sp
         JOIN sale_documents s ON sp.doc_id = s.id
         ORDER BY sp.id DESC LIMIT 60`
      )
      .all();
    const purchaseCandidates = db
      .prepare(
        `SELECT id, doc_number, payment_date, doc_date, paid_amount, vendor_name
         FROM purchase_documents
         WHERE doc_type IN ('EXP', 'AP') AND paid_amount > 0
         ORDER BY id DESC LIMIT 60`
      )
      .all();

    res.json({ data: rows, sale_candidates: saleCandidates, purchase_candidates: purchaseCandidates });
  });

  app.post('/api/finance/bank-transactions/import', ...requireWrite, uploadStatement.single('file'), async (req, res) => {
    try {
      const bankAccountId = parseInt(req.body?.bank_account_id, 10);
      const bank = db.prepare(`SELECT * FROM bank_accounts WHERE id = ?`).get(bankAccountId);
      if (!bank) return res.status(400).json({ error: 'กรุณาเลือกบัญชีธนาคารที่ต้องการนำเข้า' });

      let rows = [];
      if (Array.isArray(req.body?.transactions)) {
        rows = req.body.transactions;
      } else if (typeof req.body?.transactions === 'string' && req.body.transactions.trim()) {
        rows = JSON.parse(req.body.transactions);
      } else if (req.file) {
        const buf = req.file.buffer;
        const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b;
        const isOldBinaryXls = buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;

        if (isOldBinaryXls) {
          return res.status(400).json({
            error: 'ไฟล์ .xls แบบ Binary รุ่นเก่าไม่รองรับโดยตรง กรุณาเปิดใน Excel แล้ว Save As เป็น .xlsx หรือ .csv'
          });
        }

        if (isZip) {
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.load(buf);
          const ws = wb.worksheets[0];
          if (ws) {
            for (let r = 2; r <= ws.rowCount; r += 1) {
              const row = ws.getRow(r);
              const d = parseDateFlexible(row.getCell(1).value);
              const desc = String(row.getCell(2).value || '').trim();
              if (!d && !desc) continue;
              rows.push({
                tx_date: d || new Date().toISOString().slice(0, 10),
                description: desc,
                reference_no: String(row.getCell(3).value || '').trim(),
                deposit: Number(row.getCell(4).value) || 0,
                withdrawal: Number(row.getCell(5).value) || 0,
                balance: Number(row.getCell(6).value) || 0
              });
            }
          }
        } else {
          const text = buf.toString('utf8').replace(/^\uFEFF/, '');
          const trimmedLower = text.slice(0, 500).toLowerCase();
          if (trimmedLower.includes('<html') || trimmedLower.includes('<table') || trimmedLower.includes('<tr')) {
            const trMatches = text.match(/<tr[\s\S]*?<\/tr>/gi) || [];
            for (let i = 0; i < trMatches.length; i += 1) {
              const tdMatches = trMatches[i].match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || [];
              const cols = tdMatches.map((cell) =>
                cell.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()
              );
              if (cols.length < 4) continue;
              const d = parseDateFlexible(cols[0]);
              if (!d) continue;
              rows.push({
                tx_date: d,
                description: cols[1] || '',
                reference_no: cols[2] || '',
                deposit: Number(String(cols[3] || '0').replace(/,/g, '')) || 0,
                withdrawal: Number(String(cols[4] || '0').replace(/,/g, '')) || 0,
                balance: Number(String(cols[5] || '0').replace(/,/g, '')) || 0
              });
            }
          } else {
            const lines = text.split(/\r?\n/).filter((l) => l.trim());
            for (let i = 0; i < lines.length; i += 1) {
              const line = lines[i];
              const delim = line.includes('\t') ? '\t' : line.includes('|') ? '|' : line.includes(',') ? ',' : null;
              if (delim) {
                const cols = line.split(delim).map((c) => c.replace(/^"|"$/g, '').trim());
                if (cols.length < 4) continue;
                const d = parseDateFlexible(cols[0]);
                if (!d && i === 0) continue; // skip header row
                if (!d) continue;
                rows.push({
                  tx_date: d,
                  description: cols[1] || '',
                  reference_no: cols[2] || '',
                  deposit: Number(String(cols[3] || '0').replace(/,/g, '')) || 0,
                  withdrawal: Number(String(cols[4] || '0').replace(/,/g, '')) || 0,
                  balance: Number(String(cols[5] || '0').replace(/,/g, '')) || 0
                });
              } else {
                // Fixed-width / space-separated eStatement text layout
                const dateMatch = line.match(/^\s*(\d{1,4}[-/]\d{1,2}[-/]\d{1,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?\s+(.+)$/);
                if (!dateMatch) continue;
                const d = parseDateFlexible(dateMatch[1]);
                if (!d) continue;
                const rest = dateMatch[2].trim();
                const nums = rest.match(/[-+]?\d[\d,]*\.\d{2}/g) || [];
                const descPart = rest.replace(/[-+]?\d[\d,]*\.\d{2}/g, ' ').replace(/\s+/g, ' ').trim();
                const toNum = (s) => Number(String(s || '0').replace(/,/g, '')) || 0;
                let deposit = 0;
                let withdrawal = 0;
                let balance = 0;
                if (nums.length >= 3) {
                  withdrawal = Math.max(0, toNum(nums[nums.length - 3]));
                  deposit = Math.max(0, toNum(nums[nums.length - 2]));
                  balance = toNum(nums[nums.length - 1]);
                } else if (nums.length === 2) {
                  const amt = toNum(nums[0]);
                  if (amt < 0) withdrawal = Math.abs(amt);
                  else deposit = amt;
                  balance = toNum(nums[1]);
                } else if (nums.length === 1) {
                  const amt = toNum(nums[0]);
                  if (amt < 0) withdrawal = Math.abs(amt);
                  else deposit = amt;
                }
                if (deposit === 0 && withdrawal === 0 && balance === 0) continue;
                rows.push({
                  tx_date: d,
                  description: descPart,
                  reference_no: '',
                  deposit,
                  withdrawal,
                  balance
                });
              }
            }
          }
        }
      }

      if (rows.length === 0) return res.status(400).json({ error: 'ไม่พบรายการเดินบัญชีในข้อมูลที่นำเข้า' });

      const ins = db.prepare(
        `INSERT INTO bank_transactions (
          bank_account_id, tx_date, description, reference_no, deposit, withdrawal, balance
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      let imported = 0;
      withImmediateTx(() => {
        for (const r of rows) {
          const txDate = parseDateFlexible(r.tx_date) || String(r.tx_date || '').slice(0, 10);
          if (!txDate) continue;
          ins.run(
            bankAccountId,
            txDate,
            String(r.description || '').trim(),
            String(r.reference_no || '').trim(),
            round2(Math.max(0, Number(r.deposit) || 0)),
            round2(Math.max(0, Number(r.withdrawal) || 0)),
            round2(Number(r.balance) || 0)
          );
          imported += 1;
        }
      });

      logActivity(req.user, 'IMPORT', 'bank_transactions', bankAccountId, `นำเข้า Statement ${bank.bank_name} จำนวน ${imported} รายการ`, req);
      res.status(201).json({ ok: true, imported });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/finance/bank-transactions/auto-match', ...requireWrite, (req, res) => {
    const unmatched = db.prepare(`SELECT * FROM bank_transactions WHERE reconcile_status = 'unmatched'`).all();
    let matched = 0;

    withImmediateTx(() => {
      const upd = db.prepare(
        `UPDATE bank_transactions
         SET reconcile_status = 'matched', matched_type = ?, matched_id = ?, matched_label = ?, matched_by = ?
         WHERE id = ?`
      );
      for (const tx of unmatched) {
        if (round2(tx.deposit) > 0) {
          const depAmt = round2(tx.deposit);
          // 1) Try combined/single Receipt (RC) first (handles multi-bill batch payments)
          const rcCand = db
            .prepare(
              `SELECT id, doc_number, customer_name, net_receivable
               FROM sale_documents
               WHERE doc_type = 'RC' AND status != 'ยกเลิก'
                 AND ABS(net_receivable - ?) <= 0.01
                 AND ABS(julianday(doc_date) - julianday(?)) <= 30
                 AND NOT EXISTS (
                   SELECT 1 FROM bank_transactions bt2
                   WHERE bt2.matched_type = 'sale_receipt' AND bt2.matched_id = sale_documents.id AND bt2.reconcile_status = 'matched'
                 )
               ORDER BY ABS(julianday(doc_date) - julianday(?)) ASC LIMIT 1`
            )
            .get(depAmt, tx.tx_date, tx.tx_date);
          if (rcCand) {
            upd.run('sale_receipt', rcCand.id, `รับเงิน ${rcCand.doc_number} (${rcCand.customer_name})`, req.user.id, tx.id);
            matched += 1;
            continue;
          }

          // 2) Fallback: individual sale_payment (when RC wasn't created)
          const cand = db
            .prepare(
              `SELECT sp.id, sp.amount, s.doc_number, s.customer_name
               FROM sale_payments sp
               JOIN sale_documents s ON sp.doc_id = s.id
               WHERE ABS(sp.amount - ?) <= 0.01
                 AND ABS(julianday(sp.payment_date) - julianday(?)) <= 30
                 AND NOT EXISTS (
                   SELECT 1 FROM bank_transactions bt2
                   WHERE bt2.matched_type = 'sale_payment' AND bt2.matched_id = sp.id AND bt2.reconcile_status = 'matched'
                 )
               ORDER BY ABS(julianday(sp.payment_date) - julianday(?)) ASC LIMIT 1`
            )
            .get(depAmt, tx.tx_date, tx.tx_date);
          if (cand) {
            upd.run('sale_payment', cand.id, `รับเงิน ${cand.doc_number} (${cand.customer_name})`, req.user.id, tx.id);
            matched += 1;
          }
        } else if (round2(tx.withdrawal) > 0) {
          const wAmt = round2(tx.withdrawal);
          // 1) Try Payment Voucher (PV) first
          const pvCand = db
            .prepare(
              `SELECT id, pv_number, vendor_name
               FROM payment_vouchers
               WHERE status != 'ยกเลิก'
                 AND (ABS(net_paid_amount - ?) <= 0.01 OR ABS(total_amount - ?) <= 0.01)
                 AND ABS(julianday(pv_date) - julianday(?)) <= 30
                 AND NOT EXISTS (
                   SELECT 1 FROM bank_transactions bt2
                   WHERE bt2.matched_type = 'payment_voucher' AND bt2.matched_id = payment_vouchers.id AND bt2.reconcile_status = 'matched'
                 )
               ORDER BY ABS(julianday(pv_date) - julianday(?)) ASC LIMIT 1`
            )
            .get(wAmt, wAmt, tx.tx_date, tx.tx_date);
          if (pvCand) {
            upd.run('payment_voucher', pvCand.id, `จ่าย ${pvCand.pv_number} (${pvCand.vendor_name})`, req.user.id, tx.id);
            matched += 1;
            continue;
          }

          // 2) Fallback: purchase_documents (EXP / AP)
          const cand = db
            .prepare(
              `SELECT id, doc_number, vendor_name
               FROM purchase_documents
               WHERE doc_type IN ('EXP', 'AP') AND ABS(paid_amount - ?) <= 0.01
                 AND payment_date != ''
                 AND ABS(julianday(payment_date) - julianday(?)) <= 30
                 AND NOT EXISTS (
                   SELECT 1 FROM bank_transactions bt2
                   WHERE bt2.matched_type = 'purchase_document' AND bt2.matched_id = purchase_documents.id AND bt2.reconcile_status = 'matched'
                 )
               ORDER BY ABS(julianday(payment_date) - julianday(?)) ASC LIMIT 1`
            )
            .get(wAmt, tx.tx_date, tx.tx_date);
          if (cand) {
            upd.run('purchase_document', cand.id, `จ่าย ${cand.doc_number} (${cand.vendor_name})`, req.user.id, tx.id);
            matched += 1;
          }
        }
      }
    });

    res.json({ ok: true, matched });
  });

  app.post('/api/finance/bank-transactions/:id/match', ...requireWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const b = req.body || {};
    const status = b.reconcile_status === 'ignored' ? 'ignored' : 'matched';
    db.prepare(
      `UPDATE bank_transactions
       SET reconcile_status = ?, matched_type = ?, matched_id = ?, matched_label = ?, matched_by = ?
       WHERE id = ?`
    ).run(
      status,
      String(b.matched_type || '').trim(),
      b.matched_id ? parseInt(b.matched_id, 10) : null,
      String(b.matched_label || (status === 'ignored' ? 'ไม่จับคู่/ค่าธรรมเนียม' : '')).trim(),
      req.user.id,
      id
    );
    res.json({ ok: true });
  });

  app.post('/api/finance/bank-transactions/:id/unmatch', ...requireWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    db.prepare(
      `UPDATE bank_transactions
       SET reconcile_status = 'unmatched', matched_type = '', matched_id = NULL, matched_label = '', matched_by = NULL
       WHERE id = ?`
    ).run(id);
    res.json({ ok: true });
  });

  // =====================================
  // PHASE 4B: FIXED ASSETS & DEPRECIATION
  // =====================================
  app.get('/api/finance/assets', ...requireRead, (req, res) => {
    const assets = db.prepare(`SELECT * FROM fixed_assets ORDER BY id DESC`).all();
    res.json({ data: assets });
  });

  app.post('/api/finance/assets', ...requireWrite, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const purchaseDate = String(b.purchase_date || new Date().toISOString().slice(0, 10)).trim();
    const cost = round2(Math.max(0, Number(b.purchase_cost) || 0));
    const salvage = round2(Math.max(0, Number(b.salvage_value ?? 1)));
    const years = Math.max(0.5, Number(b.useful_life_years ?? 5) || 5);
    if (!name || cost <= 0) return res.status(400).json({ error: 'กรุณากรอกชื่อสินทรัพย์และราคาทุนมากกว่า 0' });

    const assetCode = String(b.asset_code || '').trim().toUpperCase() || generateNextAssetCode();
    const dup = db.prepare(`SELECT id FROM fixed_assets WHERE asset_code = ?`).get(assetCode);
    if (dup) return res.status(409).json({ error: `รหัสสินทรัพย์ ${assetCode} ซ้ำ` });

    const accum = round2(Math.max(0, Number(b.accumulated_depreciation) || 0));
    const nbv = round2(Math.max(salvage, cost - accum));

    const ins = db
      .prepare(
        `INSERT INTO fixed_assets (
          asset_code, name, category, purchase_date, purchase_cost, salvage_value, useful_life_years,
          accumulated_depreciation, net_book_value, asset_account_code, depreciation_account_code,
          accum_dep_account_code, serial_no, location, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        assetCode,
        name,
        String(b.category || 'อุปกรณ์คอมพิวเตอร์และสำนักงาน').trim(),
        purchaseDate,
        cost,
        salvage,
        years,
        accum,
        nbv,
        String(b.asset_account_code || '12601').trim(),
        String(b.depreciation_account_code || '58010').trim(),
        String(b.accum_dep_account_code || '18601').trim(),
        String(b.serial_no || '').trim(),
        String(b.location || '').trim(),
        String(b.notes || '').trim(),
        req.user.id
      );
    const created = db.prepare(`SELECT * FROM fixed_assets WHERE id = ?`).get(Number(ins.lastInsertRowid));
    logActivity(req.user, 'CREATE', 'fixed_assets', created.id, `ขึ้นทะเบียนสินทรัพย์ ${created.asset_code}: ${created.name}`, req);
    res.status(201).json({ data: created });
  });

  app.delete('/api/finance/assets/:id', ...requireDelete, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM fixed_assets WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบสินทรัพย์' });
      withImmediateTx(() => {
        const logs = db.prepare(`SELECT journal_entry_id FROM asset_depreciation_logs WHERE asset_id = ?`).all(id);
        for (const l of logs) {
          if (l.journal_entry_id) {
            const je = db.prepare(`SELECT entry_date, status FROM journal_entries WHERE id = ?`).get(l.journal_entry_id);
            if (je && je.status === 'posted') {
              assertPeriodOpen(je.entry_date);
              db.prepare(`UPDATE journal_entries SET status = 'void' WHERE id = ?`).run(l.journal_entry_id);
            }
          }
        }
        db.prepare(`DELETE FROM fixed_assets WHERE id = ?`).run(id);
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // Run Monthly Straight-Line Depreciation (Idempotent per period_key)
  app.post('/api/finance/assets/run-depreciation', ...requireWrite, (req, res) => {
    try {
      const periodKey = String(req.body?.period_key || new Date().toISOString().slice(0, 7)).trim();
      if (!/^\d{4}-\d{2}$/.test(periodKey)) {
        return res.status(400).json({ error: 'รูปแบบงวดเดือนต้องเป็น YYYY-MM' });
      }
      const [y, m] = periodKey.split('-').map((n) => parseInt(n, 10));
      const lastDay = new Date(y, m, 0).getDate();
      const entryDate = `${periodKey}-${String(lastDay).padStart(2, '0')}`;
      assertPeriodOpen(entryDate);

      const assets = db
        .prepare(`SELECT * FROM fixed_assets WHERE status = 'active' AND substr(purchase_date, 1, 7) <= ?`)
        .all(periodKey);

      let processed = 0;
      let totalDep = 0;

      withImmediateTx(() => {
        for (const a of assets) {
          const already = db
            .prepare(`SELECT id FROM asset_depreciation_logs WHERE asset_id = ? AND period_key = ?`)
            .get(a.id, periodKey);
          if (already) continue;

          const depreciable = Math.max(0, round2(a.purchase_cost - a.salvage_value - a.accumulated_depreciation));
          if (depreciable <= 0) continue;
          const monthly = round2((a.purchase_cost - a.salvage_value) / (a.useful_life_years * 12));
          const amt = round2(Math.min(depreciable, monthly));
          if (amt <= 0) continue;

          const journalId = postJournalEntry({
            entryDate,
            journalType: 'JV',
            description: `ค่าเสื่อมราคาประจำงวด ${periodKey} — ${a.asset_code} ${a.name}`,
            sourceType: 'asset_depreciation',
            sourceId: a.id,
            lines: [
              { account_code: a.depreciation_account_code || '58010', description: `ค่าเสื่อม ${a.asset_code}`, debit: amt, credit: 0 },
              { account_code: a.accum_dep_account_code || '18601', description: `ค่าเสื่อมสะสม ${a.asset_code}`, debit: 0, credit: amt }
            ],
            user: req.user
          });

          const newAccum = round2(a.accumulated_depreciation + amt);
          const newNbv = round2(Math.max(a.salvage_value, a.purchase_cost - newAccum));
          db.prepare(
            `UPDATE fixed_assets SET accumulated_depreciation = ?, net_book_value = ?, last_depreciation_period = ? WHERE id = ?`
          ).run(newAccum, newNbv, periodKey, a.id);
          db.prepare(
            `INSERT INTO asset_depreciation_logs (asset_id, period_key, amount, journal_entry_id) VALUES (?, ?, ?, ?)`
          ).run(a.id, periodKey, amt, journalId);

          processed += 1;
          totalDep = round2(totalDep + amt);
        }
      });

      logActivity(req.user, 'DEPRECIATION', 'fixed_assets', null, `คำนวณค่าเสื่อม ${periodKey}: ${processed} รายการ รวม ${totalDep} บาท`, req);
      res.json({ ok: true, period_key: periodKey, processed, total_depreciation: totalDep });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // =====================================
  // PHASE 4C: AR OVERDUE LINE / TELEGRAM ALERT
  // =====================================
  app.get('/api/finance/ar-alert-preview', ...requireRead, (req, res) => {
    const preview = notifier.buildArOverdueMessage();
    res.json({ preview: preview || { text: 'ไม่มีลูกหนี้เกินกำหนดหรือใกล้ครบกำหนดใน 7 วัน', count: 0, total_amount: 0 } });
  });

  app.post('/api/finance/send-ar-alert', ...requireWrite, async (req, res) => {
    try {
      const result = await notifier.sendArDigest({ user: req.user, isTest: true });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =====================================
  // 4. PETTY CASH (เงินสดย่อย)
  // =====================================
  app.get('/api/finance/petty-cash/funds', ...requireRead, (req, res) => {
    const rows = db
      .prepare(
        `SELECT f.*, e.full_name AS custodian_name
         FROM petty_cash_funds f
         LEFT JOIN employees e ON f.custodian_employee_id = e.id
         ORDER BY f.id ASC`
      )
      .all();
    res.json({ data: rows });
  });

  app.post('/api/finance/petty-cash/funds', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const fundCode = String(b.fund_code || `PCF-${Date.now().toString().slice(-4)}`).trim();
      const fundName = String(b.fund_name || '').trim();
      if (!fundName) return res.status(400).json({ error: 'กรุณาระบุชื่อวงเงินสดย่อย' });
      const limitAmt = round2(Math.max(0, Number(b.limit_amount) || 0));
      const initialBal = round2(Math.max(0, Number(b.current_balance ?? limitAmt) || 0));
      const custId = b.custodian_employee_id ? parseInt(b.custodian_employee_id, 10) || null : null;

      const ins = db
        .prepare(
          `INSERT INTO petty_cash_funds (fund_code, fund_name, custodian_employee_id, account_code, limit_amount, current_balance, notes)
           VALUES (?, ?, ?, '11102', ?, ?, ?)`
        )
        .run(fundCode, fundName, custId, limitAmt, initialBal, String(b.notes || '').trim());
      const created = db.prepare(`SELECT * FROM petty_cash_funds WHERE id = ?`).get(Number(ins.lastInsertRowid));
      logActivity(req.user, 'CREATE', 'petty_cash_funds', created.id, `เปิดวงเงินสดย่อย ${fundName}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/finance/petty-cash/vouchers', ...requireRead, (req, res) => {
    const { fund_id = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (fund_id) {
      where += ` AND v.fund_id = ?`;
      params.push(parseInt(fund_id, 10));
    }
    const rows = db
      .prepare(
        `SELECT v.*, f.fund_name, pr.project_code, pr.project_name, u.full_name AS created_by_name
         FROM petty_cash_vouchers v
         JOIN petty_cash_funds f ON v.fund_id = f.id
         LEFT JOIN projects pr ON v.project_id = pr.id
         LEFT JOIN users u ON v.created_by = u.id
         ${where}
         ORDER BY v.voucher_date DESC, v.id DESC`
      )
      .all(...params);
    res.json({ data: rows });
  });

  app.post('/api/finance/petty-cash/vouchers', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const fundId = parseInt(b.fund_id, 10);
      if (!fundId) return res.status(400).json({ error: 'กรุณาเลือกวงเงินสดย่อย' });
      const voucherType = b.voucher_type === 'replenish' ? 'replenish' : 'expense';
      const voucherDate = String(b.voucher_date || new Date().toISOString().slice(0, 10)).trim();
      assertPeriodOpen(voucherDate);
      const amount = round2(Number(b.amount) || 0);
      if (amount <= 0) return res.status(400).json({ error: 'กรุณาระบุจำนวนเงินมากกว่า 0' });
      const vatAmount = round2(Math.max(0, Number(b.vat_amount) || 0));
      const description = String(b.description || (voucherType === 'replenish' ? 'เบิกชดเชยเงินสดย่อย' : '')).trim();
      if (!description) return res.status(400).json({ error: 'กรุณาระบุรายละเอียดรายการ' });

      const createdId = withImmediateTx(() => {
        const fund = db.prepare(`SELECT * FROM petty_cash_funds WHERE id = ?`).get(fundId);
        if (!fund) {
          const err = new Error('ไม่พบวงเงินสดย่อย');
          err.statusCode = 404;
          throw err;
        }
        const curBal = round2(fund.current_balance || 0);
        if (voucherType === 'expense' && amount > curBal + 0.01) {
          const err = new Error(`ยอดเงินสดย่อยคงเหลือ (฿${curBal}) ไม่เพียงพอสำหรับจ่าย ฿${amount}`);
          err.statusCode = 409;
          throw err;
        }
        const nextBal = voucherType === 'replenish' ? round2(curBal + amount) : round2(curBal - amount);
        const voucherNo = String(b.voucher_no || '').trim() || `PCV-${voucherDate.replace(/-/g, '').slice(0, 6)}-${Date.now().toString().slice(-4)}`;
        const projectId = b.project_id ? parseInt(b.project_id, 10) || null : null;

        const ins = db
          .prepare(
            `INSERT INTO petty_cash_vouchers (
              voucher_no, fund_id, voucher_date, voucher_type, project_id, payee_name, description, amount, vat_amount, status, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'บันทึกแล้ว', ?)`
          )
          .run(voucherNo, fundId, voucherDate, voucherType, projectId, String(b.payee_name || '').trim(), description, amount, vatAmount, req.user.id);
        const pcvId = Number(ins.lastInsertRowid);
        db.prepare(`UPDATE petty_cash_funds SET current_balance = ? WHERE id = ?`).run(nextBal, fundId);
        autoPostPettyCashVoucher(pcvId, req.user);
        return pcvId;
      });

      const created = db.prepare(`SELECT * FROM petty_cash_vouchers WHERE id = ?`).get(createdId);
      logActivity(req.user, 'CREATE', 'petty_cash_vouchers', createdId, `บันทึกใบสำคัญเงินสดย่อย ${created.voucher_no}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  // =====================================
  // 5. CASH ADVANCES (เงินทดรองหน้างาน)
  // =====================================
  app.get('/api/finance/cash-advances', ...requireRead, (req, res) => {
    const { status = '', project_id = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (String(status).trim()) {
      where += ` AND ca.status = ?`;
      params.push(String(status).trim());
    }
    if (project_id) {
      where += ` AND ca.project_id = ?`;
      params.push(parseInt(project_id, 10));
    }
    const rows = db
      .prepare(
        `SELECT ca.*, pr.project_code, pr.project_name, e.full_name AS employee_name, u.full_name AS created_by_name
         FROM cash_advances ca
         LEFT JOIN projects pr ON ca.project_id = pr.id
         LEFT JOIN employees e ON ca.employee_id = e.id
         LEFT JOIN users u ON ca.created_by = u.id
         ${where}
         ORDER BY ca.advance_date DESC, ca.id DESC`
      )
      .all(...params);
    res.json({ data: rows });
  });

  app.post('/api/finance/cash-advances', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const advanceDate = String(b.advance_date || new Date().toISOString().slice(0, 10)).trim();
      const requesterName = String(b.requester_name || req.user.full_name || req.user.username || '').trim();
      const purpose = String(b.purpose || '').trim();
      const amountReq = round2(Number(b.amount_requested) || 0);
      if (!requesterName || !purpose || amountReq <= 0) {
        return res.status(400).json({ error: 'กรุณาระบุผู้ขอเบิก วัตถุประสงค์ และจำนวนเงินให้ครบถ้วน' });
      }
      const advanceNo = String(b.advance_no || '').trim() || generateNextDocSequence('ADV', advanceDate);
      const projectId = b.project_id ? parseInt(b.project_id, 10) || null : null;
      const empId = b.employee_id ? parseInt(b.employee_id, 10) || null : null;
      const bankId = b.bank_account_id ? parseInt(b.bank_account_id, 10) || null : null;

      const ins = db
        .prepare(
          `INSERT INTO cash_advances (
            advance_no, advance_date, employee_id, requester_name, project_id, purpose,
            amount_requested, bank_account_id, approval_status, status, notes, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', 'รออนุมัติ', ?, ?)`
        )
        .run(advanceNo, advanceDate, empId, requesterName, projectId, purpose, amountReq, bankId, String(b.notes || '').trim(), req.user.id);
      const created = db.prepare(`SELECT * FROM cash_advances WHERE id = ?`).get(Number(ins.lastInsertRowid));
      logActivity(req.user, 'CREATE', 'cash_advances', created.id, `ขอเบิกเงินทดรอง ${advanceNo}`, req);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/finance/cash-advances/:id/disburse', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const disburseDate = String(req.body?.disburse_date || new Date().toISOString().slice(0, 10)).trim();
      assertPeriodOpen(disburseDate);

      let advanceNo = '';
      withImmediateTx(() => {
        const ca = db.prepare(`SELECT * FROM cash_advances WHERE id = ?`).get(id);
        if (!ca) {
          const err = new Error('ไม่พบใบเบิกเงินทดรอง');
          err.statusCode = 404;
          throw err;
        }
        if (['จ่ายเงินแล้ว', 'เคลียร์แล้ว', 'ยกเลิก'].includes(ca.status)) {
          const err = new Error(`สถานะปัจจุบัน (${ca.status}) ไม่สามารถจ่ายเงินซ้ำได้`);
          err.statusCode = 409;
          throw err;
        }
        advanceNo = ca.advance_no;
        db.prepare(
          `UPDATE cash_advances
           SET approval_status = 'approved', status = 'จ่ายเงินแล้ว',
               approved_by_user_id = ?, approved_at = datetime('now', 'localtime'),
               disbursed_at = ?
           WHERE id = ?`
        ).run(req.user.id, disburseDate, id);
        autoPostCashAdvance(id, 'disburse', req.user);
      });
      const updated = db.prepare(`SELECT * FROM cash_advances WHERE id = ?`).get(id);
      logActivity(req.user, 'DISBURSE', 'cash_advances', id, `จ่ายเงินทดรอง ${advanceNo}`, req);
      res.json({ data: updated });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/finance/cash-advances/:id/settle', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const clearDate = String(req.body?.clear_date || new Date().toISOString().slice(0, 10)).trim();
      assertPeriodOpen(clearDate);
      const amtCleared = round2(Math.max(0, Number(req.body?.amount_cleared) || 0));
      const amtReturned = round2(Math.max(0, Number(req.body?.amount_returned) || 0));
      if (amtCleared + amtReturned <= 0) {
        return res.status(400).json({ error: 'กรุณาระบุยอดใบเสร็จที่เคลียร์ หรือยอดเงินคืน' });
      }

      let advanceNo = '';
      withImmediateTx(() => {
        const ca = db.prepare(`SELECT * FROM cash_advances WHERE id = ?`).get(id);
        if (!ca) {
          const err = new Error('ไม่พบใบเบิกเงินทดรอง');
          err.statusCode = 404;
          throw err;
        }
        if (ca.status !== 'จ่ายเงินแล้ว') {
          const err = new Error('ต้องจ่ายเงินทดรองก่อนจึงจะเคลียร์ยอดได้');
          err.statusCode = 409;
          throw err;
        }
        if (round2(amtCleared + amtReturned) > round2(ca.amount_requested || 0) + 0.01) {
          const err = new Error(`ยอดเคลียร์รวมคืน (${round2(amtCleared + amtReturned)}) เกินยอดที่เบิก (${ca.amount_requested})`);
          err.statusCode = 400;
          throw err;
        }
        advanceNo = ca.advance_no;
        db.prepare(
          `UPDATE cash_advances
           SET amount_cleared = ?, amount_returned = ?, status = 'เคลียร์แล้ว', cleared_at = ?
           WHERE id = ?`
        ).run(amtCleared, amtReturned, clearDate, id);
        autoPostCashAdvance(id, 'clear', req.user);
      });
      const updated = db.prepare(`SELECT * FROM cash_advances WHERE id = ?`).get(id);
      logActivity(req.user, 'SETTLE', 'cash_advances', id, `เคลียร์เงินทดรอง ${advanceNo}`, req);
      res.json({ data: updated });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });
}

module.exports = { registerFinanceAdvancedRoutes };
