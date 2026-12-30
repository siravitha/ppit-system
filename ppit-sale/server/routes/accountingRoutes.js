const ExcelJS = require('exceljs');
const multer = require('multer');
const { db, logActivity, withImmediateTx } = require('../../../server/db');
const {
  round2,
  assertPeriodOpen,
  postJournalEntry,
  autoPostSaleDocument,
  autoPostSalePayment,
  autoPostPurchaseDocument,
  autoPostPurchasePayment
} = require('../../../server/accountingEngine');
const { authenticate, authenticateDownload, requireAdmin, requirePermission } = require('../../../server/auth');

const { displayedDocuments, receivableFilter } = require('../receivables');

function registerAccountingRoutes(app) {
  require('./accountingPrintRoutes')(app, { buildArApAgingData, buildProjectCostingData });
  const requireRead = [authenticate, requirePermission('page_sale')];
  const requireWrite = [authenticate, requirePermission('can_write_sale')];
  const uploadCoaExcel = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 }
  });

  async function parseCoaImportFile(file) {
    if (!file) throw new Error('กรุณาเลือกไฟล์ Excel (.xlsx)');
    if (!/\.xlsx$/i.test(String(file.originalname || ''))) {
      throw new Error('รองรับเฉพาะไฟล์ Excel นามสกุล .xlsx');
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new Error('ไม่พบชีตข้อมูลในไฟล์ Excel');
    if (worksheet.rowCount > 5000) throw new Error('ไฟล์มีจำนวนแถวเกิน 5,000 แถว');

    const headerAliases = {
      code: ['รหัสบัญชี (5 หลัก)', 'รหัสบัญชี', 'code', 'account code', 'accountcode'],
      parent: ['รหัสบัญชีแม่', 'parent_code', 'parent code', 'parentcode', 'parent'],
      name: ['ชื่อบัญชี (ไทย)', 'ชื่อบัญชี', 'name', 'account name th', 'accountname'],
      nameEn: ['ชื่อบัญชี (อังกฤษ)', 'account name', 'name_en', 'english name', 'accountnameen', 'name_en'],
      format: ['รูปแบบบัญชี', 'ประเภทบัญชี', 'account format', 'account type', 'accounttype', 'account_type', 'is_control', 'iscontrol', 'type', 'account type (control/detail)'],
      category: ['หมวดบัญชีหลัก', 'ประเภท', 'category', 'account_category', 'accountcategory', 'account category'],
      subType: ['ประเภทย่อย', 'sub_type', 'sub type', 'subtype', 'sub type', 'account subtype'],
      normalSide: ['ด้านบัญชีปกติ', 'normal_side', 'normal side', 'normalside'],
      status: ['สถานะ', 'status', 'active/inactive']
    };
    const normalizeHeader = (value) => String(value || '').trim().toLowerCase();
    let headerRowNumber = 0;
    let headerColumns = new Map();
    for (let rowNumber = 1; rowNumber <= Math.min(worksheet.rowCount, 12); rowNumber += 1) {
      const currentColumns = new Map();
      worksheet.getRow(rowNumber).eachCell((cell, column) => {
        const header = normalizeHeader(cell.value);
        if (header) currentColumns.set(header, column);
      });
      const hasCode = headerAliases.code.some((alias) => currentColumns.has(normalizeHeader(alias)));
      const hasName = headerAliases.name.some((alias) => currentColumns.has(normalizeHeader(alias)));
      if (hasCode && hasName) {
        headerRowNumber = rowNumber;
        headerColumns = currentColumns;
        break;
      }
    }
    if (!headerRowNumber) throw new Error('ไม่พบแถวหัวตารางรหัสบัญชีและชื่อบัญชีใน 12 แถวแรก');

    const columns = {};
    for (const [key, aliases] of Object.entries(headerAliases)) {
      columns[key] = aliases.map((alias) => headerColumns.get(normalizeHeader(alias))).find(Boolean) || 0;
    }
    const required = ['code', 'name', 'format', 'category'];
    const missing = required.filter((key) => !columns[key]);
    if (missing.length) {
      throw new Error(`ไม่พบคอลัมน์ที่จำเป็นในไฟล์: ${missing.map((key) => headerAliases[key][0]).join(', ')}`);
    }
    const hasExplicitParents = Boolean(columns.parent);

    const cellText = (row, column) => {
      if (!column) return '';
      let value = row.getCell(column).value;
      if (value && typeof value === 'object') {
        if (value.result !== undefined) value = value.result;
        else if (Array.isArray(value.richText)) value = value.richText.map((part) => part.text).join('');
        else if (value.text !== undefined) value = value.text;
      }
      return String(value ?? '').trim();
    };
    const normalizeCode = (value, padNumeric = false) => {
      const text = String(value || '').trim().replace(/\.0$/, '');
      return padNumeric && /^\d{1,4}$/.test(text) ? text.padStart(5, '0') : text;
    };
    const accountTypeByPrefix = {
      1: 'asset',
      2: 'liability',
      3: 'equity',
      4: 'revenue',
      5: 'expense'
    };
    const categoryType = (value) => {
      const text = String(value || '').trim().toLowerCase();
      if (/asset|สินทรัพย์/.test(text)) return 'asset';
      if (/liabilit|หนี้สิน/.test(text)) return 'liability';
      if (/equity|ทุน|ส่วนของ/.test(text)) return 'equity';
      if (/revenue|income|รายได้/.test(text)) return 'revenue';
      if (/expense|ค่าใช้จ่าย|ต้นทุน/.test(text)) return 'expense';
      return '';
    };
    const sourceRows = [];
    const errors = [];
    const seen = new Set();
    const autoParentCodes = new Set(['51113', '51114', '51118']);
    const rootCodes = new Set(['10000', '20000', '30000', '40000', '50000']);
    const isLegacyFormat = hasExplicitParents && Boolean(columns.normalSide) && Boolean(columns.status);

    for (let rowNumber = headerRowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const rawValues = Object.values(columns).filter(Boolean).map((column) => cellText(row, column));
      if (rawValues.every((value) => !value)) continue;

      const rawCode = cellText(row, columns.code);
      const code = normalizeCode(rawCode, isLegacyFormat);
      const name = cellText(row, columns.name);
      if (!code || !name) {
        errors.push({ row: rowNumber, message: 'ต้องระบุรหัสบัญชีและชื่อบัญชีภาษาไทย' });
        continue;
      }
      if (!/^\d{5}[A-Z]?(?:\.\d{1,2})?$/i.test(code)) {
        errors.push({ row: rowNumber, code, message: 'รหัสบัญชีต้องมีตัวเลข 5 หลัก และอาจมีตัวอักษรหรือทศนิยมต่อท้าย' });
        continue;
      }
      if (seen.has(code)) {
        errors.push({ row: rowNumber, code, message: 'มีรหัสบัญชีซ้ำในไฟล์' });
        continue;
      }
      seen.add(code);

      const category = cellText(row, columns.category);
      const accountType = accountTypeByPrefix[code[0]];
      if (!accountType) {
        errors.push({ row: rowNumber, code, message: 'หลักแรกของรหัสบัญชีต้องอยู่ระหว่าง 1 ถึง 5' });
        continue;
      }
      const categoryCode = category.match(/\b([1-5]\d{4})\b/)?.[1] || '';
      const describedType = categoryType(category);
      if ((categoryCode && categoryCode[0] !== code[0]) || (describedType && describedType !== accountType)) {
        errors.push({ row: rowNumber, code, message: 'หมวดบัญชีหลักไม่ตรงกับหลักแรกของรหัสบัญชี' });
        continue;
      }

      const format = cellText(row, columns.format).toLowerCase();
      let isControl;
      if (format.includes('folder') || format.includes('control account') || format.includes('บัญชีคุม')) isControl = 1;
      else if (format.includes('postable') || format.includes('sub-account') || format.includes('บัญชีย่อย')) isControl = 0;
      else {
        errors.push({ row: rowNumber, code, message: 'รูปแบบบัญชีต้องเป็นบัญชีคุมหรือบัญชีย่อย (Postable)' });
        continue;
      }

      const side = cellText(row, columns.normalSide).toLowerCase();
      const explicitSide = side.startsWith('dr') || side.includes('เดบิต')
        ? 'debit'
        : side.startsWith('cr') || side.includes('เครดิต')
        ? 'credit'
        : '';
      const accountNames = `${name} ${cellText(row, columns.nameEn)}`;
      const isContraAccount =
        /^1[89]/.test(code) ||
        (accountType === 'revenue' && /รับคืน|ส่วนลดจ่าย|sales returns?|sales discounts?/i.test(accountNames)) ||
        (accountType === 'expense' && /ส่งคืน|ส่วนลดรับ|purchase returns?|purchase discounts?/i.test(accountNames));
      const normalSide = explicitSide || (!columns.normalSide
        ? isContraAccount
          ? accountType === 'revenue'
            ? 'debit'
            : 'credit'
          : accountType === 'asset' || accountType === 'expense'
          ? 'debit'
          : 'credit'
        : '');
      if (!normalSide) {
        errors.push({ row: rowNumber, code, message: 'ด้านบัญชีปกติต้องระบุ Dr หรือ Cr' });
        continue;
      }

      const status = cellText(row, columns.status).toLowerCase();
      if (columns.status && !status) {
        errors.push({ row: rowNumber, code, message: 'สถานะบัญชีไม่ถูกต้อง' });
        continue;
      }
      const isActive = !status || ['ใช้งาน', 'active', '1', 'true'].includes(status);
      if (!isActive && !['ไม่ใช้งาน', 'inactive', '0', 'false'].includes(status)) {
        errors.push({ row: rowNumber, code, message: 'สถานะบัญชีไม่ถูกต้อง' });
        continue;
      }

      const rawParent = normalizeCode(cellText(row, columns.parent), isLegacyFormat);
      sourceRows.push({
        row: rowNumber,
        source_code: code,
        source_parent_code: rawParent === '-' ? '' : rawParent,
        name,
        name_en: cellText(row, columns.nameEn),
        account_type: accountType,
        sub_type: cellText(row, columns.subType),
        normal_side: normalSide,
        is_control: isControl,
        is_active: isActive ? 1 : 0,
        corrected_parent: false
      });
    }

    const existingRows = db.prepare(
      `SELECT code, name, name_en, parent_code, account_type, is_control, is_system, notes FROM chart_of_accounts`
    ).all();
    const existingByCode = new Map(existingRows.map((row) => [row.code, row]));
    const storageCodeBySourceCode = new Map();
    const sourceCodes = new Set(sourceRows.map((row) => row.source_code));

    for (const row of sourceRows) {
      const existing = existingByCode.get(row.source_code);
      const collision = existing?.is_system && row.is_control && !existing.is_control;
      if (!collision) {
        storageCodeBySourceCode.set(row.source_code, row.source_code);
        continue;
      }
      let candidate = `${row.source_code}-GRP`;
      let suffix = 2;
      while (
        sourceCodes.has(candidate) ||
        (existingByCode.has(candidate) &&
          !(
            existingByCode.get(candidate).is_control &&
            existingByCode.get(candidate).account_type === row.account_type &&
            existingByCode.get(candidate).name === row.name
          ))
      ) {
        if (existingByCode.has(candidate) && existingByCode.get(candidate).is_control &&
          existingByCode.get(candidate).account_type === row.account_type &&
          existingByCode.get(candidate).name === row.name) break;
        candidate = `${row.source_code}-GRP-${suffix}`;
        suffix += 1;
      }
      storageCodeBySourceCode.set(row.source_code, candidate);
      row.alias_of = row.source_code;
    }

    const controlsSeen = [];
    const commonPrefixLength = (left, right) => {
      let length = 0;
      while (length < left.length && length < right.length && left[length] === right[length]) length += 1;
      return length;
    };
    const rows = sourceRows.map((row) => {
      let sourceParentCode = row.source_parent_code;
      if (!hasExplicitParents) {
        const baseCode = row.source_code.split('.')[0];
        const parentCandidate = controlsSeen
          .map((candidate, index) => ({
            candidate,
            index,
            prefixLength: commonPrefixLength(baseCode, candidate.source_code.split('.')[0])
          }))
          .filter(({ candidate, prefixLength }) => prefixLength > 0 && candidate.source_code !== row.source_code)
          .sort((a, b) => b.prefixLength - a.prefixLength || b.index - a.index)[0];
        sourceParentCode = rootCodes.has(row.source_code) ? '' : parentCandidate?.candidate.source_code || '';
      }
      if (!sourceParentCode && autoParentCodes.has(row.source_code)) {
        sourceParentCode = '51110';
        row.corrected_parent = true;
      }
      const storageCode = storageCodeBySourceCode.get(row.source_code) || row.source_code;
      const parentCode = sourceParentCode
        ? storageCodeBySourceCode.get(sourceParentCode) || sourceParentCode
        : '';
      const outputRow = {
        ...row,
        code: storageCode,
        parent_code: parentCode,
        notes: row.alias_of ? `บัญชีคุมทดแทนรหัส ${row.alias_of} เพื่อคงบัญชีระบบเดิม` : ''
      };
      if (row.is_control) controlsSeen.push(row);
      return outputRow;
    });

    const uploadedByCode = new Map(rows.map((row) => [row.code, row]));

    for (const row of rows) {
      if (!row.parent_code) {
        if (!rootCodes.has(row.source_code)) {
          errors.push({ row: row.row, code: row.code, message: 'บัญชีย่อยต้องระบุรหัสบัญชีแม่' });
        }
        continue;
      }
      if (row.parent_code === row.code) {
        errors.push({ row: row.row, code: row.code, message: 'บัญชีแม่ต้องไม่เป็นรหัสเดียวกับบัญชีนี้' });
        continue;
      }
      const parent = uploadedByCode.get(row.parent_code) || existingByCode.get(row.parent_code);
      if (!parent) {
        errors.push({ row: row.row, code: row.code, message: `ไม่พบบัญชีแม่ ${row.parent_code}` });
        continue;
      }
      if (parent.account_type !== row.account_type) {
        errors.push({ row: row.row, code: row.code, message: `ประเภทบัญชีไม่ตรงกับบัญชีแม่ ${row.parent_code}` });
      }

      const visited = new Set([row.code]);
      let ancestorCode = row.parent_code;
      while (ancestorCode) {
        if (visited.has(ancestorCode)) {
          errors.push({ row: row.row, code: row.code, message: 'พบการอ้างอิงบัญชีแม่วนเป็นวงจร' });
          break;
        }
        visited.add(ancestorCode);
        const ancestor = uploadedByCode.get(ancestorCode) || existingByCode.get(ancestorCode);
        ancestorCode = ancestor?.parent_code || '';
      }
    }

    const operations = rows.map((row) => {
      const existing = existingByCode.get(row.code);
      if (!existing) return { ...row, action: 'create' };
      // Blank optional English names in imports must preserve existing translations.
      if (!row.name_en) row = { ...row, name_en: existing.name_en || '' };
      const nameChanged = existing.name !== row.name || (existing.name_en || '') !== (row.name_en || '');
      const parentChanged = String(existing.parent_code || '') !== row.parent_code;
      if (existing.is_system) {
        if (nameChanged) return { ...row, action: 'update_name' };
        return { ...row, action: 'skip' };
      }
      if (parentChanged) return { ...row, action: 'reparent' };
      if (nameChanged) return { ...row, action: 'update' };
      return { ...row, action: 'skip' };
    });
    return { rows: operations, errors, existingByCode, sourceFormat: isLegacyFormat ? 'legacy' : 'accounting-export' };
  }

  // 1. Chart of Accounts (5-Digit Hierarchical DBD / FlowAccount Tree + Roll-up Balances)
  // P1: ตัวตรวจสอบรหัสบัญชีกลาง — ตัวเลข 5 หลักตามมาตรฐาน DBD (อาจมีตัวอักษรต่อท้าย หรือทศนิยม 1-2 หลัก)
  const COA_CODE_RE = /^\d{5}[A-Z]?(?:\.\d{1,2})?$/i;
  function isValidCoaCode(code) {
    return COA_CODE_RE.test(String(code || '').trim());
  }

  function inferDefaultParentCode(code) {
    const clean = String(code || '').trim();
    if (!/^\d{5}$/.test(clean) || clean.endsWith('0000')) return '';
    const candidates = [
      `${clean.slice(0, 4)}0`,
      `${clean.slice(0, 3)}00`,
      `${clean.slice(0, 2)}000`,
      `${clean.slice(0, 1)}0000`
    ].filter((cand) => cand !== clean);
    for (const cand of candidates) {
      const row = db
        .prepare(`SELECT code FROM chart_of_accounts WHERE code = ? AND is_control = 1`)
        .get(cand);
      if (row) return row.code;
    }
    return '';
  }

  function queryChartOfAccountsWithBalances(dateFrom = '', dateTo = '') {
    let dateCond = '';
    const params = [];
    if (dateFrom) {
      dateCond += ` AND je.entry_date >= ?`;
      params.push(String(dateFrom));
    }
    if (dateTo) {
      dateCond += ` AND je.entry_date <= ?`;
      params.push(String(dateTo));
    }

    const rawRows = db
      .prepare(
        `SELECT
           c.*,
           COALESCE(gl.tx_count, 0) AS tx_count,
           COALESCE(gl.total_debit, 0) AS total_debit,
           COALESCE(gl.total_credit, 0) AS total_credit,
           COALESCE(all_gl.any_line_count, 0) AS any_line_count
         FROM chart_of_accounts c
         LEFT JOIN (
           SELECT
             jl.account_code,
             COUNT(je.id) AS tx_count,
             SUM(jl.debit) AS total_debit,
             SUM(jl.credit) AS total_credit
           FROM journal_lines jl
           JOIN journal_entries je ON jl.entry_id = je.id AND je.status = 'posted'${dateCond}
           GROUP BY jl.account_code
         ) gl ON gl.account_code = c.code
         LEFT JOIN (
           SELECT account_code, COUNT(*) AS any_line_count
           FROM journal_lines
           GROUP BY account_code
         ) all_gl ON all_gl.account_code = c.code
         ORDER BY c.code ASC`
      )
      .all(...params);

    const byCode = new Map();
    const childrenMap = new Map();
    const baseRows = rawRows.map((r) => {
      const dr = round2(r.total_debit);
      const cr = round2(r.total_credit);
      const balance = r.normal_side === 'debit' ? round2(dr - cr) : round2(cr - dr);
      const node = {
        ...r,
        parent_code: String(r.parent_code || ''),
        is_control: Number(r.is_control || 0),
        tx_count: Number(r.tx_count || 0),
        any_line_count: Number(r.any_line_count || 0),
        total_debit: dr,
        total_credit: cr,
        balance,
        child_count: 0,
        level: 0,
        rollup_tx_count: Number(r.tx_count || 0),
        rollup_debit: dr,
        rollup_credit: cr,
        rollup_balance: balance
      };
      byCode.set(node.code, node);
      return node;
    });

    for (const node of baseRows) {
      const pCode = node.parent_code && byCode.has(node.parent_code) ? node.parent_code : '';
      node.parent_code = pCode;
      if (pCode) {
        if (!childrenMap.has(pCode)) childrenMap.set(pCode, []);
        childrenMap.get(pCode).push(node);
      }
    }

    const visited = new Set();
    function computeRollup(node, depth = 0) {
      if (visited.has(node.code)) return;
      visited.add(node.code);
      node.level = depth;
      const kids = childrenMap.get(node.code) || [];
      node.child_count = kids.length;
      let sumTx = node.tx_count;
      let sumDr = node.total_debit;
      let sumCr = node.total_credit;
      for (const child of kids) {
        computeRollup(child, depth + 1);
        sumTx += child.rollup_tx_count;
        sumDr = round2(sumDr + child.rollup_debit);
        sumCr = round2(sumCr + child.rollup_credit);
      }
      node.rollup_tx_count = sumTx;
      node.rollup_debit = sumDr;
      node.rollup_credit = sumCr;
      node.rollup_balance = node.normal_side === 'debit' ? round2(sumDr - sumCr) : round2(sumCr - sumDr);
    }

    for (const node of baseRows) {
      if (!node.parent_code) computeRollup(node, 0);
    }
    for (const node of baseRows) {
      if (!visited.has(node.code)) computeRollup(node, 0);
    }

    const summary = {
      total: baseRows.length,
      control_count: baseRows.filter((r) => r.is_control).length,
      postable_count: baseRows.filter((r) => !r.is_control).length,
      active_count: baseRows.filter((r) => r.is_active).length,
      system_count: baseRows.filter((r) => r.is_system).length,
      custom_count: baseRows.filter((r) => !r.is_system).length,
      asset: baseRows.filter((r) => r.account_type === 'asset').length,
      liability: baseRows.filter((r) => r.account_type === 'liability').length,
      equity: baseRows.filter((r) => r.account_type === 'equity').length,
      revenue: baseRows.filter((r) => r.account_type === 'revenue').length,
      expense: baseRows.filter((r) => r.account_type === 'expense').length
    };

    return { rows: baseRows, summary };
  }

  app.get('/api/accounting/accounts', ...requireRead, (req, res) => {
    const { rows, summary } = queryChartOfAccountsWithBalances(req.query.date_from, req.query.date_to);
    res.json({ data: rows, summary });
  });

  app.post('/api/accounting/accounts/import/preview', ...requireWrite, uploadCoaExcel.single('file'), async (req, res) => {
    try {
      const { rows, errors, sourceFormat } = await parseCoaImportFile(req.file);
      const aliases = rows.filter((row) => row.alias_of);
      res.json({
        data: {
          valid: errors.length === 0,
          total: rows.length,
          create_count: rows.filter((row) => row.action === 'create').length,
          reparent_count: rows.filter((row) => row.action === 'reparent').length,
          skip_count: rows.filter((row) => row.action === 'skip').length,
          alias_count: aliases.length,
          aliases,
          corrected_parent_count: rows.filter((row) => row.corrected_parent).length,
          source_format: sourceFormat,
          rows: rows.slice(0, 200),
          error_count: errors.length,
          errors: errors.slice(0, 100)
        }
      });
    } catch (err) {
      res.status(400).json({ error: `อ่านไฟล์ผังบัญชีไม่สำเร็จ: ${err.message}` });
    }
  });

  app.post('/api/accounting/accounts/import', ...requireWrite, uploadCoaExcel.single('file'), async (req, res) => {
    let parsed;
    try {
      parsed = await parseCoaImportFile(req.file);
    } catch (err) {
      return res.status(400).json({ error: `อ่านไฟล์ผังบัญชีไม่สำเร็จ: ${err.message}` });
    }
    if (parsed.errors.length) {
      return res.status(400).json({
        error: 'ไฟล์ผังบัญชีมีข้อมูลไม่ถูกต้อง กรุณาตรวจสอบตัวอย่างก่อนนำเข้า',
        errors: parsed.errors.slice(0, 100)
      });
    }

    const createRows = parsed.rows.filter((row) => row.action === 'create');
    const pending = new Map(createRows.map((row) => [row.code, row]));
    const orderedRows = [];
    while (pending.size) {
      const ready = [...pending.values()].filter(
        (row) => !row.parent_code || !pending.has(row.parent_code)
      );
      if (!ready.length) {
        return res.status(400).json({ error: 'ลำดับบัญชีแม่มีวงจร ไม่สามารถนำเข้าผังบัญชีได้' });
      }
      for (const row of ready) {
        orderedRows.push(row);
        pending.delete(row.code);
      }
    }

    let created = 0;
    let reparented = 0;
    let updated = 0;
    withImmediateTx(() => {
      const insertAccount = db.prepare(
        `INSERT INTO chart_of_accounts
          (code, name, name_en, account_type, sub_type, normal_side, parent_code, is_control, is_system, is_active, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now', 'localtime'), datetime('now', 'localtime'))`
      );
      for (const row of orderedRows) {
        insertAccount.run(
          row.code,
          row.name,
          row.name_en,
          row.account_type,
          row.sub_type,
          row.normal_side,
          row.parent_code,
          row.is_control,
          row.is_active,
          row.notes
        );
        const account = db.prepare(`SELECT id FROM chart_of_accounts WHERE code = ?`).get(row.code);
        logActivity(req.user, 'CREATE', 'chart_of_accounts', account.id, `นำเข้าผังบัญชี ${row.code} ${row.name}`, req);
        created += 1;
      }

      for (const row of parsed.rows.filter((item) => item.action === 'reparent')) {
        const existing = db.prepare(`SELECT id, is_system, parent_code FROM chart_of_accounts WHERE code = ?`).get(row.code);
        if (!existing || existing.is_system || String(existing.parent_code || '') === row.parent_code) continue;
        db.prepare(`UPDATE chart_of_accounts SET parent_code = ? WHERE id = ? AND is_system = 0`)
          .run(row.parent_code, existing.id);
        logActivity(
          req.user,
          'UPDATE',
          'chart_of_accounts',
          existing.id,
          `แก้บัญชีแม่ ${row.code}: ${existing.parent_code || '-'} -> ${row.parent_code || '-'}`,
          req
        );
        reparented += 1;
      }

      for (const row of parsed.rows.filter((item) => item.action === 'update' || item.action === 'update_name')) {
        const existing = db.prepare(`SELECT id, name, name_en, is_system FROM chart_of_accounts WHERE code = ?`).get(row.code);
        if (!existing) continue;
        const newName = row.name;
        const newNameEn = row.name_en || '';
        if (existing.name !== newName || (existing.name_en || '') !== newNameEn) {
          db.prepare(`UPDATE chart_of_accounts SET name = ?, name_en = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`)
            .run(newName, newNameEn, existing.id);
          logActivity(
            req.user,
            'UPDATE',
            'chart_of_accounts',
            existing.id,
            `อัปเดตชื่อบัญชี ${row.code}: ${existing.name} -> ${newName}`,
            req
          );
          updated += 1;
        }
      }
    });

    res.json({
      created,
      reparented,
      updated,
      skipped: parsed.rows.filter((row) => row.action === 'skip').length
    });
  });

  app.post('/api/accounting/accounts', ...requireWrite, (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim();
    const name = String(b.name || '').trim();
    if (!code || !name) return res.status(400).json({ error: 'กรุณากรอกรหัสและชื่อบัญชี' });
    if (!isValidCoaCode(code)) {
      return res.status(400).json({ error: 'รหัสบัญชีต้องเป็นตัวเลข 5 หลักตามมาตรฐานผังบัญชี (อาจมีตัวอักษรต่อท้ายหรือทศนิยม 1-2 หลัก)' });
    }
    const dup = db.prepare(`SELECT id FROM chart_of_accounts WHERE code = ?`).get(code);
    if (dup) return res.status(409).json({ error: `รหัสบัญชี ${code} มีอยู่แล้ว` });

    let parentCode = b.parent_code !== undefined ? String(b.parent_code || '').trim() : inferDefaultParentCode(code);
    let parentRow = null;
    if (parentCode) {
      if (parentCode === code) return res.status(400).json({ error: 'บัญชีแม่ต้องไม่เป็นรหัสเดียวกับตัวเอง' });
      parentRow = db.prepare(`SELECT * FROM chart_of_accounts WHERE code = ?`).get(parentCode);
      if (!parentRow) return res.status(400).json({ error: `ไม่พบบัญชีแม่รหัส ${parentCode}` });
    }

    const accountType = String(b.account_type || parentRow?.account_type || 'expense').trim();
    if (!['asset', 'liability', 'equity', 'revenue', 'expense'].includes(accountType)) {
      return res.status(400).json({ error: 'หมวดบัญชีไม่ถูกต้อง' });
    }

    const defaultSide = parentRow?.normal_side || (['asset', 'expense'].includes(accountType) ? 'debit' : 'credit');
    const normalSide = ['debit', 'credit'].includes(b.normal_side) ? b.normal_side : defaultSide;
    const isControl = b.is_control ? 1 : 0;
    const isActive = b.is_active === undefined || b.is_active ? 1 : 0;
    const subType = String(b.sub_type !== undefined ? b.sub_type : parentRow?.sub_type || '').trim();

    const ins = db
      .prepare(
        `INSERT INTO chart_of_accounts (
           code, name, name_en, account_type, sub_type, normal_side, parent_code, is_control, is_system, is_active, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now', 'localtime'), datetime('now', 'localtime'))`
      )
      .run(
        code,
        name,
        String(b.name_en || '').trim(),
        accountType,
        subType,
        normalSide,
        parentCode,
        isControl,
        isActive,
        String(b.notes || '').trim()
      );
    const newId = Number(ins.lastInsertRowid);
    logActivity(req.user, 'CREATE', 'chart_of_accounts', newId, `เพิ่มผังบัญชี ${code} ${name}`, req);
    const { rows } = queryChartOfAccountsWithBalances();
    const created = rows.find((r) => r.id === newId);
    res.status(201).json({ data: created });
  });

  app.put('/api/accounting/accounts/:id', ...requireWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM chart_of_accounts WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบรหัสบัญชี' });
    const b = req.body || {};

    const nextName = String(b.name ?? ex.name).trim();
    if (!nextName) return res.status(400).json({ error: 'กรุณาระบุชื่อบัญชี' });

    const nextActive = b.is_active !== undefined ? (b.is_active ? 1 : 0) : ex.is_active;
    if (ex.is_system && !nextActive) {
      return res.status(400).json({
        error: 'ไม่สามารถปิดการใช้งานผังบัญชีมาตรฐานของระบบได้ เนื่องจากใช้ในการลงบัญชีอัตโนมัติ (Auto-GL)'
      });
    }

    const lineCount = db.prepare(`SELECT COUNT(*) AS c FROM journal_lines WHERE account_code = ?`).get(ex.code).c;
    const childCount = db.prepare(`SELECT COUNT(*) AS c FROM chart_of_accounts WHERE parent_code = ?`).get(ex.code).c;

    let nextCode = ex.code;
    let nextType = ex.account_type;
    let nextSide = ex.normal_side;
    let nextControl = Number(ex.is_control || 0);
    let nextParent = String(ex.parent_code || '');

    if (b.is_control !== undefined) {
      const wantControl = b.is_control ? 1 : 0;
      if (wantControl !== nextControl) {
        if (ex.is_system) {
          return res.status(400).json({ error: 'ไม่สามารถเปลี่ยนประเภทบัญชีคุมของผังบัญชีมาตรฐานระบบได้' });
        }
        if (wantControl === 1 && lineCount > 0) {
          return res.status(400).json({
            error: 'ไม่สามารถเปลี่ยนเป็นบัญชีคุมได้ เนื่องจากรหัสบัญชีนี้มีรายการลงสมุดรายวันแล้ว'
          });
        }
        if (wantControl === 0 && childCount > 0) {
          return res.status(400).json({
            error: 'ไม่สามารถยกเลิกบัญชีคุมได้ เนื่องจากยังมีบัญชีย่อยอยู่ภายใต้หมวดนี้'
          });
        }
        nextControl = wantControl;
      }
    }

    if (!ex.is_system && lineCount === 0 && childCount === 0) {
      if (b.code !== undefined) {
        const candidateCode = String(b.code).trim();
        if (!isValidCoaCode(candidateCode)) {
          return res.status(400).json({ error: 'รหัสบัญชีต้องเป็นตัวเลข 5 หลักตามมาตรฐานผังบัญชี (อาจมีตัวอักษรต่อท้ายหรือทศนิยม 1-2 หลัก)' });
        }
        if (candidateCode !== ex.code) {
          const dup = db.prepare(`SELECT id FROM chart_of_accounts WHERE code = ? AND id != ?`).get(candidateCode, id);
          if (dup) return res.status(409).json({ error: `รหัสบัญชี ${candidateCode} มีอยู่แล้ว` });
          nextCode = candidateCode;
        }
      }
      if (b.account_type !== undefined) {
        if (!['asset', 'liability', 'equity', 'revenue', 'expense'].includes(b.account_type)) {
          return res.status(400).json({ error: 'หมวดบัญชีไม่ถูกต้อง' });
        }
        nextType = b.account_type;
      }
      if (b.normal_side !== undefined) {
        if (!['debit', 'credit'].includes(b.normal_side)) {
          return res.status(400).json({ error: 'ด้านบัญชีปกติไม่ถูกต้อง' });
        }
        nextSide = b.normal_side;
      }
    }

    if (!ex.is_system && b.parent_code !== undefined) {
      const candParent = String(b.parent_code || '').trim();
      if (candParent) {
        if (candParent === nextCode) {
          return res.status(400).json({ error: 'บัญชีแม่ต้องไม่เป็นรหัสเดียวกับตัวเอง' });
        }
        const pRow = db.prepare(`SELECT * FROM chart_of_accounts WHERE code = ?`).get(candParent);
        if (!pRow) {
          return res.status(400).json({ error: `บัญชีแม่ (${candParent}) ไม่มีอยู่ในระบบ` });
        }
        // Prevent cycles
        let cur = pRow.parent_code;
        while (cur) {
          if (cur === ex.code || cur === nextCode) {
            return res.status(400).json({ error: 'ไม่สามารถเลือกบัญชีย่อยของตัวเองเป็นบัญชีแม่ได้' });
          }
          const up = db.prepare(`SELECT parent_code FROM chart_of_accounts WHERE code = ?`).get(cur);
          cur = up?.parent_code || '';
        }
      }
      nextParent = candParent;
    }

    const nextSubType = b.sub_type !== undefined ? String(b.sub_type).trim() : ex.sub_type;
    const nextNameEn = String(b.name_en ?? ex.name_en).trim();
    const nextNotes = String(b.notes ?? ex.notes).trim();

    db.prepare(
      `UPDATE chart_of_accounts
       SET code = ?, name = ?, name_en = ?, account_type = ?, sub_type = ?, normal_side = ?,
           parent_code = ?, is_control = ?, notes = ?, is_active = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      nextCode,
      nextName,
      nextNameEn,
      nextType,
      nextSubType,
      nextSide,
      nextParent,
      nextControl,
      nextNotes,
      nextActive,
      id
    );

    logActivity(req.user, 'UPDATE', 'chart_of_accounts', id, `แก้ไขผังบัญชี ${nextCode} ${nextName}`, req);
    const { rows } = queryChartOfAccountsWithBalances();
    const updated = rows.find((r) => r.id === id) || db.prepare(`SELECT * FROM chart_of_accounts WHERE id = ?`).get(id);
    res.json({ data: updated });
  });

  app.delete('/api/accounting/accounts/:id', ...requireWrite, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ex = db.prepare(`SELECT * FROM chart_of_accounts WHERE id = ?`).get(id);
    if (!ex) return res.status(404).json({ error: 'ไม่พบรหัสบัญชี' });
    if (ex.is_system) {
      return res.status(400).json({ error: 'ไม่สามารถลบผังบัญชีมาตรฐานของระบบได้' });
    }
    const childCount = db.prepare(`SELECT COUNT(*) AS c FROM chart_of_accounts WHERE parent_code = ?`).get(ex.code).c;
    if (childCount > 0) {
      return res.status(409).json({
        error: `ไม่สามารถลบบัญชีคุม ${ex.code} ได้ เนื่องจากยังมีบัญชีย่อยอยู่ข้างใต้ (${childCount} บัญชี)`
      });
    }
    const lineCount = db.prepare(`SELECT COUNT(*) AS c FROM journal_lines WHERE account_code = ?`).get(ex.code).c;
    if (lineCount > 0) {
      return res.status(409).json({
        error: `ไม่สามารถลบรหัสบัญชี ${ex.code} ได้ เนื่องจากมีรายการบันทึกบัญชีอ้างอิงอยู่ (${lineCount} รายการ) แนะนำให้ปิดการใช้งานแทน`
      });
    }
    db.prepare(`DELETE FROM chart_of_accounts WHERE id = ?`).run(id);
    logActivity(req.user, 'DELETE', 'chart_of_accounts', id, `ลบผังบัญชี ${ex.code} ${ex.name}`, req);
    res.json({ ok: true, deleted_id: id });
  });

  // 2. Journals & Backfill
  app.get('/api/accounting/journals', ...requireRead, (req, res) => {
    const { journal_type = '', date_from = '', date_to = '', contract_id = '', q = '', include_void = '' } = req.query;
    let where = ` WHERE 1=1`;
    const params = [];
    if (include_void !== '1') {
      where += ` AND je.status = 'posted'`;
    }
    if (journal_type) {
      where += ` AND je.journal_type = ?`;
      params.push(String(journal_type).toUpperCase());
    }
    if (date_from) {
      where += ` AND je.entry_date >= ?`;
      params.push(String(date_from));
    }
    if (date_to) {
      where += ` AND je.entry_date <= ?`;
      params.push(String(date_to));
    }
    if (contract_id) {
      where += ` AND je.contract_id = ?`;
      params.push(parseInt(contract_id, 10));
    }
    if (String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where += ` AND (je.entry_no LIKE ? OR je.description LIKE ? OR COALESCE(c.contract_no,'') LIKE ?)`;
      params.push(like, like, like);
    }

    const limitNum = parseInt(req.query.limit, 10);
    const limitSql = Number.isFinite(limitNum) && limitNum > 0 ? ` LIMIT ${Math.min(10000, limitNum)}` : '';

    const entries = db
      .prepare(
        `SELECT je.*, c.contract_no, u.full_name AS created_by_name,
                (SELECT rev.entry_no FROM journal_entries rev WHERE rev.source_type = 'reversal' AND rev.source_id = je.id AND rev.status = 'posted' ORDER BY rev.id DESC LIMIT 1) AS reversed_by_entry_no
         FROM journal_entries je
         LEFT JOIN contracts c ON je.contract_id = c.id
         LEFT JOIN users u ON je.created_by = u.id
         ${where}
         ORDER BY je.entry_date DESC, je.id DESC${limitSql}`
      )
      .all(...params);

    const getLines = db.prepare(
      `SELECT jl.*, coa.name AS account_name
       FROM journal_lines jl
       LEFT JOIN chart_of_accounts coa ON jl.account_code = coa.code
       WHERE jl.entry_id = ?
       ORDER BY jl.line_no ASC`
    );
    const data = entries.map((e) => ({ ...e, lines: getLines.all(e.id) }));
    res.json({ data });
  });

  app.get('/api/accounting/journals/:id', ...requireRead, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const entry = db
      .prepare(
        `SELECT je.*, c.contract_no, u.full_name AS created_by_name,
                (SELECT rev.entry_no FROM journal_entries rev WHERE rev.source_type = 'reversal' AND rev.source_id = je.id AND rev.status = 'posted' ORDER BY rev.id DESC LIMIT 1) AS reversed_by_entry_no
         FROM journal_entries je
         LEFT JOIN contracts c ON je.contract_id = c.id
         LEFT JOIN users u ON je.created_by = u.id
         WHERE je.id = ?`
      )
      .get(id);
    if (!entry) return res.status(404).json({ error: 'ไม่พบใบสำคัญสมุดรายวัน' });
    const lines = db
      .prepare(
        `SELECT jl.*, coa.name AS account_name
         FROM journal_lines jl
         LEFT JOIN chart_of_accounts coa ON jl.account_code = coa.code
         WHERE jl.entry_id = ?
         ORDER BY jl.line_no ASC`
      )
      .all(id);

    let referenceNo = '';
    let contactName = '';
    let contactBranch = '';
    let contactTaxId = '';

    if (entry.source_type === 'purchase_document' && entry.source_id) {
      const pd = db
        .prepare(`SELECT doc_number, vendor_name, vendor_branch, vendor_tax_id FROM purchase_documents WHERE id = ?`)
        .get(entry.source_id);
      if (pd) {
        referenceNo = pd.doc_number || '';
        contactName = pd.vendor_name || '';
        contactBranch = pd.vendor_branch || '';
        contactTaxId = pd.vendor_tax_id || '';
      }
    } else if (entry.source_type === 'sale_document' && entry.source_id) {
      const sd = db
        .prepare(`SELECT doc_number, customer_name, customer_branch, customer_tax_id FROM sale_documents WHERE id = ?`)
        .get(entry.source_id);
      if (sd) {
        referenceNo = sd.doc_number || '';
        contactName = sd.customer_name || '';
        contactBranch = sd.customer_branch || '';
        contactTaxId = sd.customer_tax_id || '';
      }
    } else if (entry.source_type === 'payment_voucher' && entry.source_id) {
      const pv = db
        .prepare(`SELECT pv_number, payee_name, payee_tax_id FROM payment_vouchers WHERE id = ?`)
        .get(entry.source_id);
      if (pv) {
        referenceNo = pv.pv_number || '';
        contactName = pv.payee_name || '';
        contactTaxId = pv.payee_tax_id || '';
      }
    }

    if (!contactName) {
      const partnerLine = lines.find((l) => l.sale_partner_id || l.partner_id);
      if (partnerLine?.sale_partner_id) {
        const pt = db
          .prepare(`SELECT name, branch_code, tax_id FROM sale_partners WHERE id = ?`)
          .get(partnerLine.sale_partner_id);
        if (pt) {
          contactName = pt.name || '';
          contactBranch = pt.branch_code || '';
          contactTaxId = pt.tax_id || '';
        }
      }
      if (!contactName && partnerLine?.partner_id) {
        const pt = db
          .prepare(`SELECT name, branch_code, tax_id FROM partners WHERE id = ?`)
          .get(partnerLine.partner_id);
        if (pt) {
          contactName = pt.name || '';
          contactBranch = pt.branch_code || '';
          contactTaxId = pt.tax_id || '';
        }
      }
    }
    if (!referenceNo && entry.description) {
      const refM = String(entry.description).match(/#([A-Za-z0-9-]+)/);
      if (refM) referenceNo = refM[1];
    }

    res.json({
      data: {
        ...entry,
        reference_no: referenceNo,
        contact_name: contactName,
        contact_branch: contactBranch,
        contact_tax_id: contactTaxId,
        lines
      }
    });
  });

  app.post('/api/accounting/journals', ...requireWrite, (req, res) => {
    try {
      const b = req.body || {};
      const entryDate = String(b.entry_date || new Date().toISOString().slice(0, 10)).trim();
      const entryId = postJournalEntry({
        entryDate,
        journalType: ['SJ', 'PJ', 'RV', 'PV', 'JV'].includes(String(b.journal_type || '').toUpperCase())
          ? String(b.journal_type).toUpperCase()
          : 'JV',
        description: String(b.description || '').trim() || 'บันทึกรายวันทั่วไป (Manual JV)',
        sourceType: 'manual',
        sourceId: null,
        contractId: b.contract_id ? parseInt(b.contract_id, 10) || null : null,
        lines: b.lines,
        user: req.user
      });
      const created = db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(entryId);
      const lines = db
        .prepare(
          `SELECT jl.*, coa.name AS account_name FROM journal_lines jl LEFT JOIN chart_of_accounts coa ON jl.account_code = coa.code WHERE jl.entry_id = ? ORDER BY jl.line_no ASC`
        )
        .all(entryId);
      logActivity(req.user, 'CREATE', 'journal_entries', entryId, `ลงบัญชี ${created.entry_no}: ${created.description}`, req);
      res.status(201).json({ data: { ...created, lines } });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/accounting/journals/:id/void', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบใบสำคัญลงบัญชี' });
      if (ex.status === 'void') return res.status(409).json({ error: 'สมุดรายวันนี้ถูกยกเลิกแล้ว' });
      if (!['manual', 'opening_balance', 'reversal'].includes(ex.source_type)) {
        return res.status(409).json({ error: 'กรุณายกเลิกผ่านเอกสารต้นทางเพื่อให้ยอดบัญชีตรงกัน' });
      }
      assertPeriodOpen(ex.entry_date);
      db.prepare(`UPDATE journal_entries SET status = 'void' WHERE id = ?`).run(id);
      logActivity(req.user, 'VOID', 'journal_entries', id, `ยกเลิกสมุดรายวัน ${ex.entry_no}`, req);
      res.json({ ok: true });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.post('/api/accounting/journals/:id/reverse', ...requireWrite, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ex = db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(id);
      if (!ex) return res.status(404).json({ error: 'ไม่พบใบสำคัญลงบัญชี' });
      if (ex.status !== 'posted') {
        return res.status(409).json({ error: 'สามารถกลับรายการได้เฉพาะใบสำคัญที่มีสถานะ posted เท่านั้น' });
      }
      if (ex.source_type === 'reversal') {
        return res.status(409).json({ error: 'ใบสำคัญนี้เป็นรายการกลับบัญชีอยู่แล้ว หากต้องการยกเลิกให้กดยกเลิก (Void) แทน' });
      }
      const existingRev = db
        .prepare(`SELECT entry_no FROM journal_entries WHERE source_type = 'reversal' AND source_id = ? AND status = 'posted' LIMIT 1`)
        .get(id);
      if (existingRev) {
        return res.status(409).json({ error: `ใบสำคัญนี้ถูกกลับรายการไปแล้ว (${existingRev.entry_no}) ไม่สามารถกลับรายการซ้ำได้` });
      }
      const origLines = db
        .prepare(`SELECT * FROM journal_lines WHERE entry_id = ? ORDER BY line_no ASC`)
        .all(id);
      if (origLines.length < 2) {
        return res.status(400).json({ error: 'รายการสมุดรายวันต้นฉบับมีบรรทัดไม่ครบสำหรับกลับรายการ' });
      }
      const entryDate = String(req.body?.entry_date || new Date().toISOString().slice(0, 10)).trim();
      const description =
        String(req.body?.description || '').trim() || `กลับรายการ ${ex.entry_no}: ${ex.description}`;
      const reversedLines = origLines
        .map((l) => ({
          account_code: l.account_code,
          description: l.description ? `กลับรายการ: ${l.description}` : `กลับรายการ ${ex.entry_no}`,
          debit: Number(l.credit) || 0,
          credit: Number(l.debit) || 0,
          partner_id: l.partner_id || null,
          contract_id: l.contract_id || ex.contract_id || null
        }))
        .sort((a, b) => (b.debit > 0 ? 1 : 0) - (a.debit > 0 ? 1 : 0));
      const newId = postJournalEntry({
        entryDate,
        journalType: 'JV',
        description,
        sourceType: 'reversal',
        sourceId: ex.id,
        contractId: ex.contract_id,
        lines: reversedLines,
        user: req.user
      });
      const created = db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(newId);
      const lines = db
        .prepare(
          `SELECT jl.*, coa.name AS account_name FROM journal_lines jl LEFT JOIN chart_of_accounts coa ON jl.account_code = coa.code WHERE jl.entry_id = ? ORDER BY jl.line_no ASC`
        )
        .all(newId);
      logActivity(
        req.user,
        'REVERSE',
        'journal_entries',
        newId,
        `กลับรายการสมุดรายวัน ${ex.entry_no} -> ${created.entry_no}`,
        req
      );
      res.status(201).json({ data: { ...created, lines } });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  // Backfill GL entries for existing Phase 1 / Phase 2 docs that lack posted journals
  app.post('/api/accounting/backfill', authenticate, requireAdmin, (req, res) => {
    let posted = 0;
    let skipped = 0;
    const saleDocs = db
      .prepare(`SELECT id FROM sale_documents WHERE (doc_type IN ('IV','TX','CN','DN') OR (doc_type='RC' AND is_cash_sale=1))
        AND status NOT IN ('ร่าง','ยกเลิก','ประวัติจาก FlowAccount','ส่งกลับแก้ไข','รออนุมัติ')
        AND COALESCE(notes,'') NOT LIKE '%FlowAccount (ไม่ลง GL ซ้ำ)%'`)
      .all();
    for (const s of saleDocs) {
      const has = db
        .prepare(`SELECT id FROM journal_entries WHERE source_type = 'sale_document' AND source_id = ? AND status = 'posted'`)
        .get(s.id);
      if (has) {
        skipped += 1;
        continue;
      }
      try {
        if (autoPostSaleDocument(s.id, req.user)) posted += 1;
      } catch {
        skipped += 1;
      }
    }

    const salePays = db.prepare(`SELECT id FROM sale_payments`).all();
    for (const p of salePays) {
      const has = db
        .prepare(`SELECT id FROM journal_entries WHERE source_type = 'sale_payment' AND source_id = ? AND status = 'posted'`)
        .get(p.id);
      if (has) continue;
      try {
        if (autoPostSalePayment(p.id, req.user)) posted += 1;
      } catch {}
    }

    const purDocs = db
      .prepare(`SELECT id, paid_amount, payment_date, payment_method FROM purchase_documents WHERE doc_type IN ('EXP','AP') AND status NOT IN ('ร่าง','ยกเลิก','ประวัติจาก FlowAccount')
        AND COALESCE(notes,'') NOT LIKE '%FlowAccount (ไม่ลง GL ซ้ำ)%'`)
      .all();
    for (const pd of purDocs) {
      const has = db
        .prepare(`SELECT id FROM journal_entries WHERE source_type = 'purchase_document' AND source_id = ? AND status = 'posted'`)
        .get(pd.id);
      if (!has) {
        try {
          if (autoPostPurchaseDocument(pd.id, req.user)) posted += 1;
        } catch {}
      }
      if (Number(pd.paid_amount) > 0 && pd.payment_date) {
        const alreadySettled = db.prepare(`SELECT 1 FROM payment_voucher_allocations a
          JOIN payment_vouchers v ON v.id=a.pv_id WHERE a.purchase_doc_id=? AND v.status!='ยกเลิก'
          UNION ALL SELECT 1 FROM journal_entries j JOIN journal_lines l ON l.entry_id=j.id
          WHERE j.source_type='purchase_document' AND j.source_id=? AND j.status='posted'
          AND l.account_code IN ('11101','11120') AND l.credit > 0 LIMIT 1`).get(pd.id, pd.id);
        if (alreadySettled) { skipped++; continue; }
        const hasPay = db
          .prepare(`SELECT id FROM journal_entries WHERE source_type = 'purchase_payment' AND source_id = ? AND status = 'posted'`)
          .get(pd.id);
        if (!hasPay) {
          try {
            if (autoPostPurchasePayment(pd.id, pd.paid_amount, pd.payment_date, pd.payment_method, req.user)) posted += 1;
          } catch {}
        }
      }
    }

    res.json({ ok: true, posted, skipped });
  });

  // 3. General Ledger (GL) by account
  app.get('/api/accounting/gl', ...requireRead, (req, res) => {
    const { account_code = '', date_from = '', date_to = '' } = req.query;
    let where = ` WHERE je.status = 'posted'`;
    const params = [];
    if (account_code) {
      where += ` AND jl.account_code = ?`;
      params.push(String(account_code).trim());
    }
    if (date_from) {
      where += ` AND je.entry_date >= ?`;
      params.push(String(date_from));
    }
    if (date_to) {
      where += ` AND je.entry_date <= ?`;
      params.push(String(date_to));
    }

    const rows = db
      .prepare(
        `SELECT jl.*, je.entry_no, je.entry_date, je.journal_type, je.description AS entry_desc,
                coa.name AS account_name, coa.normal_side, c.contract_no
         FROM journal_lines jl
         JOIN journal_entries je ON jl.entry_id = je.id
         LEFT JOIN chart_of_accounts coa ON jl.account_code = coa.code
         LEFT JOIN contracts c ON jl.contract_id = c.id
         ${where}
         ORDER BY je.entry_date ASC, je.id ASC, jl.line_no ASC`
      )
      .all(...params);

    let running = 0;
    const withBalance = rows.map((r) => {
      const side = r.normal_side === 'credit' ? -1 : 1;
      running = round2(running + side * (round2(r.debit) - round2(r.credit)));
      return { ...r, running_balance: running };
    });

    res.json({ data: withBalance });
  });

  // 4. Trial Balance
  app.get('/api/accounting/trial-balance', ...requireRead, (req, res) => {
    const { date_from = '', date_to = '' } = req.query;
    let dateWhere = `je.status = 'posted'`;
    const params = [];
    if (date_from) {
      dateWhere += ` AND je.entry_date >= ?`;
      params.push(String(date_from));
    }
    if (date_to) {
      dateWhere += ` AND je.entry_date <= ?`;
      params.push(String(date_to));
    }

    const rows = db
      .prepare(
        `SELECT coa.code, coa.name, coa.account_type, coa.normal_side,
                COALESCE(SUM(CASE WHEN ${dateWhere} THEN jl.debit ELSE 0 END), 0) AS debit_sum,
                COALESCE(SUM(CASE WHEN ${dateWhere} THEN jl.credit ELSE 0 END), 0) AS credit_sum
         FROM chart_of_accounts coa
         LEFT JOIN journal_lines jl ON coa.code = jl.account_code
         LEFT JOIN journal_entries je ON jl.entry_id = je.id
         GROUP BY coa.id
         HAVING debit_sum > 0 OR credit_sum > 0
         ORDER BY coa.code ASC`
      )
      .all(...params, ...params);

    let totalDebit = 0;
    let totalCredit = 0;
    const formatted = rows.map((r) => {
      const dr = round2(r.debit_sum);
      const cr = round2(r.credit_sum);
      const net = round2(dr - cr);
      const balDebit = net > 0 ? net : 0;
      const balCredit = net < 0 ? Math.abs(net) : 0;
      totalDebit = round2(totalDebit + dr);
      totalCredit = round2(totalCredit + cr);
      return { ...r, debit_sum: dr, credit_sum: cr, balance_debit: balDebit, balance_credit: balCredit };
    });

    res.json({
      data: formatted,
      totals: {
        total_debit: totalDebit,
        total_credit: totalCredit,
        balance_debit: round2(formatted.reduce((s, r) => s + r.balance_debit, 0)),
        balance_credit: round2(formatted.reduce((s, r) => s + r.balance_credit, 0)),
        is_balanced: Math.abs(totalDebit - totalCredit) < 0.01
      }
    });
  });

  // 5. Profit & Loss (Income Statement)
  app.get('/api/accounting/pnl', ...requireRead, (req, res) => {
    const { date_from = '', date_to = '', contract_id = '' } = req.query;
    let joinCond = `je.status = 'posted'`;
    const params = [];
    if (date_from) {
      joinCond += ` AND je.entry_date >= ?`;
      params.push(String(date_from));
    }
    if (date_to) {
      joinCond += ` AND je.entry_date <= ?`;
      params.push(String(date_to));
    }
    if (contract_id) {
      joinCond += ` AND COALESCE(jl.contract_id, je.contract_id) = ?`;
      params.push(parseInt(contract_id, 10));
    }

    const rows = db
      .prepare(
        `SELECT coa.code, coa.name, coa.account_type, coa.sub_type,
                COALESCE(SUM(CASE WHEN ${joinCond} THEN jl.debit ELSE 0 END), 0) AS dr,
                COALESCE(SUM(CASE WHEN ${joinCond} THEN jl.credit ELSE 0 END), 0) AS cr
         FROM chart_of_accounts coa
         LEFT JOIN journal_lines jl ON coa.code = jl.account_code
         LEFT JOIN journal_entries je ON jl.entry_id = je.id
         WHERE coa.account_type IN ('revenue', 'expense')
         GROUP BY coa.id
         HAVING dr != 0 OR cr != 0
         ORDER BY coa.code ASC`
      )
      .all(...params, ...params);

    const revenues = [];
    const cogs = [];
    const opex = [];
    for (const r of rows) {
      if (r.account_type === 'revenue') {
        const amt = round2(r.cr - r.dr);
        if (amt !== 0) revenues.push({ code: r.code, name: r.name, amount: amt });
      } else {
        const amt = round2(r.dr - r.cr);
        if (amt !== 0) {
          if (r.sub_type === 'cogs') cogs.push({ code: r.code, name: r.name, amount: amt });
          else opex.push({ code: r.code, name: r.name, amount: amt });
        }
      }
    }

    const totalRevenue = round2(revenues.reduce((s, r) => s + r.amount, 0));
    const totalCogs = round2(cogs.reduce((s, r) => s + r.amount, 0));
    const grossProfit = round2(totalRevenue - totalCogs);
    const totalOpex = round2(opex.reduce((s, r) => s + r.amount, 0));
    const netProfit = round2(grossProfit - totalOpex);

    res.json({
      revenues,
      cogs,
      opex,
      summary: { total_revenue: totalRevenue, total_cogs: totalCogs, gross_profit: grossProfit, total_opex: totalOpex, net_profit: netProfit }
    });
  });

  // 6. Balance Sheet (Statement of Financial Position)
  app.get('/api/accounting/balance-sheet', ...requireRead, (req, res) => {
    const asOf = String(req.query.as_of || new Date().toISOString().slice(0, 10)).trim();
    const rows = db
      .prepare(
        `SELECT coa.code, coa.name, coa.account_type, coa.sub_type, coa.normal_side,
                COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date <= ? THEN jl.debit ELSE 0 END), 0) AS dr,
                COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date <= ? THEN jl.credit ELSE 0 END), 0) AS cr
         FROM chart_of_accounts coa
         LEFT JOIN journal_lines jl ON coa.code = jl.account_code
         LEFT JOIN journal_entries je ON jl.entry_id = je.id
         GROUP BY coa.id
         HAVING dr != 0 OR cr != 0
         ORDER BY coa.code ASC`
      )
      .all(asOf, asOf);

    const assets = [];
    const liabilities = [];
    const equity = [];
    let netIncomeCurrent = 0;

    for (const r of rows) {
      if (r.account_type === 'asset') {
        const amt = round2(r.dr - r.cr);
        if (amt !== 0) assets.push({ code: r.code, name: r.name, amount: amt });
      } else if (r.account_type === 'liability') {
        const amt = round2(r.cr - r.dr);
        if (amt !== 0) liabilities.push({ code: r.code, name: r.name, amount: amt });
      } else if (r.account_type === 'equity') {
        const amt = round2(r.cr - r.dr);
        if (amt !== 0) equity.push({ code: r.code, name: r.name, amount: amt });
      } else if (r.account_type === 'revenue') {
        netIncomeCurrent = round2(netIncomeCurrent + round2(r.cr - r.dr));
      } else if (r.account_type === 'expense') {
        netIncomeCurrent = round2(netIncomeCurrent - round2(r.dr - r.cr));
      }
    }

    if (netIncomeCurrent !== 0) {
      equity.push({ code: '34999', name: 'กำไร (ขาดทุน) สุทธิสะสมงวดปัจจุบัน', amount: netIncomeCurrent });
    }

    const totalAssets = round2(assets.reduce((s, r) => s + r.amount, 0));
    const totalLiabilities = round2(liabilities.reduce((s, r) => s + r.amount, 0));
    const totalEquity = round2(equity.reduce((s, r) => s + r.amount, 0));

    res.json({
      as_of: asOf,
      assets,
      liabilities,
      equity,
      totals: {
        total_assets: totalAssets,
        total_liabilities: totalLiabilities,
        total_equity: totalEquity,
        liabilities_plus_equity: round2(totalLiabilities + totalEquity),
        is_balanced: Math.abs(totalAssets - round2(totalLiabilities + totalEquity)) < 0.01
      }
    });
  });

  // 7. Contract / Project P&L (PEAK Project Profitability upgraded directly on PPIT Contracts)
  app.get('/api/accounting/contract-pnl', ...requireRead, (req, res) => {
    const contracts = db
      .prepare(
        `SELECT id, ref_no, contract_no, agency, title, contract_value, status
         FROM contracts WHERE status != 'ยกเลิก' ORDER BY id DESC`
      )
      .all();

    const rows = contracts.map((c) => {
      const billedRow = db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN doc_type = 'CN' THEN -price_before_vat ELSE price_before_vat END), 0) AS revenue,
                  COALESCE(SUM(CASE WHEN doc_type = 'CN' THEN -paid_amount ELSE paid_amount END), 0) AS cash_in
           FROM sale_documents
           WHERE contract_id = ? AND doc_type IN ('IV','TX','CN','DN') AND status NOT IN ('ร่าง','ยกเลิก')`
        )
        .get(c.id);
      const costRow = db
        .prepare(
          `SELECT COALESCE(SUM(price_before_vat), 0) AS cost_ex_vat,
                  COALESCE(SUM(paid_amount), 0) AS cash_out
           FROM purchase_documents
           WHERE contract_id = ? AND doc_type IN ('EXP','AP') AND status NOT IN ('ร่าง','ยกเลิก')`
        )
        .get(c.id);

      const revenue = round2(billedRow?.revenue || 0);
      const expense = round2(costRow?.cost_ex_vat || 0);
      const profit = round2(revenue - expense);
      const margin = revenue > 0 ? round2((profit / revenue) * 100) : 0;

      return {
        ...c,
        billed_revenue: revenue,
        direct_expense: expense,
        net_profit: profit,
        margin_percent: margin,
        cash_in: round2(billedRow?.cash_in || 0),
        cash_out: round2(costRow?.cash_out || 0)
      };
    });

    const filtered = rows.filter(
      (r) => r.billed_revenue > 0 || r.direct_expense > 0 || Number(r.contract_value) > 0
    );
    res.json({ data: filtered });
  });

  // 8. Accounting Periods Close / Reopen
  app.get('/api/accounting/periods', ...requireRead, (req, res) => {
    const periods = db
      .prepare(
        `SELECT DISTINCT period_key FROM (
           SELECT substr(entry_date, 1, 7) AS period_key FROM journal_entries
           UNION SELECT substr(doc_date, 1, 7) AS period_key FROM sale_documents
           UNION SELECT substr(doc_date, 1, 7) AS period_key FROM purchase_documents
           UNION SELECT period_key FROM accounting_periods
         ) WHERE period_key != '' ORDER BY period_key DESC`
      )
      .all();

    const locks = new Map(
      db
        .prepare(
          `SELECT ap.*, u.full_name AS closed_by_name FROM accounting_periods ap LEFT JOIN users u ON ap.closed_by = u.id`
        )
        .all()
        .map((r) => [r.period_key, r])
    );

    res.json({
      data: periods.map((p) => {
        const l = locks.get(p.period_key);
        return {
          period_key: p.period_key,
          is_closed: Boolean(l?.is_closed),
          closed_at: l?.closed_at || '',
          closed_by_name: l?.closed_by_name || '',
          notes: l?.notes || ''
        };
      })
    });
  });

  app.post('/api/accounting/periods/toggle', authenticate, requireAdmin, (req, res) => {
    const periodKey = String(req.body?.period_key || '').trim();
    if (!/^\d{4}-\d{2}$/.test(periodKey)) return res.status(400).json({ error: 'รูปแบบงวดบัญชีต้องเป็น YYYY-MM' });
    const close = Boolean(req.body?.close);
    db.prepare(
      `INSERT INTO accounting_periods (period_key, is_closed, closed_at, closed_by, notes)
       VALUES (?, ?, datetime('now', 'localtime'), ?, ?)
       ON CONFLICT(period_key) DO UPDATE SET
         is_closed = excluded.is_closed,
         closed_at = CASE WHEN excluded.is_closed = 1 THEN datetime('now', 'localtime') ELSE '' END,
         closed_by = excluded.closed_by,
         notes = excluded.notes`
    ).run(periodKey, close ? 1 : 0, req.user.id, String(req.body?.notes || '').trim());

    logActivity(req.user, close ? 'CLOSE_PERIOD' : 'REOPEN_PERIOD', 'accounting_periods', null, `${close ? 'ปิดงวด' : 'เปิดงวด'} ${periodKey}`, req);
    res.json({ ok: true, period_key: periodKey, is_closed: close });
  });

  // 8. AR/AP Aging & Retention Report + Helper
  function buildArApAgingData(asOf) {
    const asOfMs = Date.parse(asOf) || Date.now();
    function bucketize(dueDateStr, docDateStr, amount) {
      const refStr = String(dueDateStr || docDateStr || asOf).slice(0, 10);
      const refMs = Date.parse(refStr);
      const daysOverdue = Number.isFinite(refMs) ? Math.floor((asOfMs - refMs) / 86400000) : 0;
      const amt = round2(amount || 0);
      const buckets = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 };
      if (daysOverdue <= 0) buckets.current = amt;
      else if (daysOverdue <= 30) buckets.d1_30 = amt;
      else if (daysOverdue <= 60) buckets.d31_60 = amt;
      else if (daysOverdue <= 90) buckets.d61_90 = amt;
      else buckets.d90_plus = amt;
      return { days_overdue: Math.max(0, daysOverdue), ...buckets };
    }
    function sumBuckets(rows) {
      return rows.reduce(
        (acc, r) => ({
          total: round2(acc.total + r.balance_due),
          current: round2(acc.current + r.current),
          d1_30: round2(acc.d1_30 + r.d1_30),
          d31_60: round2(acc.d31_60 + r.d31_60),
          d61_90: round2(acc.d61_90 + r.d61_90),
          d90_plus: round2(acc.d90_plus + r.d90_plus)
        }),
        { total: 0, current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 }
      );
    }
    const arRows = db
      .prepare(
        `SELECT d.id, d.doc_type, d.doc_number, d.doc_date, d.due_date, d.customer_name, d.net_receivable, d.paid_amount, d.balance_due,
                d.retention_amount, c.contract_no, pr.project_code
         FROM ${displayedDocuments(db)} d
         LEFT JOIN contracts c ON d.contract_id = c.id
         LEFT JOIN projects pr ON d.project_id = pr.id
         WHERE ${receivableFilter('d')} AND d.balance_due > 0.009
         ORDER BY COALESCE(NULLIF(d.due_date,''), d.doc_date) ASC`
      )
      .all()
      .map((r) => ({ ...r, ...bucketize(r.due_date, r.doc_date, r.balance_due) }));

    const apRows = db
      .prepare(
        `SELECT d.id, d.doc_type, d.doc_number, d.doc_date, d.due_date, d.vendor_name, d.net_payable, d.paid_amount, d.balance_due,
                d.retention_amount, c.contract_no, pr.project_code
         FROM purchase_documents d
         LEFT JOIN contracts c ON d.contract_id = c.id
         LEFT JOIN projects pr ON d.project_id = pr.id
         WHERE d.doc_type IN ('EXP', 'AP')
           AND d.status NOT IN ('ร่าง', 'ยกเลิก', 'ชำระแล้ว')
           AND d.balance_due > 0.01
         ORDER BY COALESCE(NULLIF(d.due_date,''), d.doc_date) ASC`
      )
      .all()
      .map((r) => ({ ...r, ...bucketize(r.due_date, r.doc_date, r.balance_due) }));

    const arRetentions = db
      .prepare(
        `SELECT pr.id AS project_id, pr.project_code, pr.project_name, p.name AS customer_name,
                COALESCE(SUM(CASE WHEN rt.amount_satang > 0 THEN rt.amount_satang ELSE 0 END), 0) / 100.0 AS withheld,
                ABS(COALESCE(SUM(CASE WHEN rt.amount_satang < 0 THEN rt.amount_satang ELSE 0 END), 0)) / 100.0 AS released
         FROM project_retention_transactions rt
         JOIN projects pr ON rt.project_id = pr.id
         LEFT JOIN partners p ON pr.customer_partner_id = p.id
         GROUP BY pr.id
         HAVING withheld > 0 OR released > 0`
      )
      .all()
      .map((r) => ({ ...r, balance: round2(r.withheld - r.released) }));

    const apRetentions = db
      .prepare(
        `SELECT d.id, d.doc_type, d.doc_number, d.doc_date, d.vendor_name, d.retention_rate, d.retention_amount,
                pr.project_code, pr.project_name
         FROM purchase_documents d
         LEFT JOIN projects pr ON d.project_id = pr.id
         WHERE d.doc_type IN ('EXP', 'AP') AND d.status != 'ยกเลิก' AND d.retention_amount > 0
         ORDER BY d.doc_date DESC`
      )
      .all();

    return {
      ok: true,
      as_of: asOf,
      ar: { rows: arRows, summary: sumBuckets(arRows) },
      ap: { rows: apRows, summary: sumBuckets(apRows) },
      retention: {
        ar_receivable: arRetentions,
        ar_total_balance: round2(arRetentions.reduce((s, r) => s + r.balance, 0)),
        ap_payable: apRetentions,
        ap_total_balance: round2(apRetentions.reduce((s, r) => s + round2(r.retention_amount || 0), 0))
      }
    };
  }

  app.get('/api/accounting/ar-ap-aging', ...requireRead, (req, res) => {
    const asOf = String(req.query.as_of || new Date().toISOString().slice(0, 10)).trim();
    res.json(buildArApAgingData(asOf));
  });

  // 9. Project Costing (BOQ + VO Budget vs Actual Cost & Committed PO/WO) + Helper
  function buildProjectCostingData(canViewCost = true) {
    const projects = db
      .prepare(
        `SELECT pr.*, p.name AS customer_name, c.contract_no, c.title AS contract_title
         FROM projects pr
         LEFT JOIN partners p ON pr.customer_partner_id = p.id
         LEFT JOIN contracts c ON pr.registry_contract_id = c.id
         ORDER BY pr.id DESC`
      )
      .all();

    const rows = projects.map((pr) => {
      const baselineSatang = db
        .prepare(
          `SELECT COALESCE(SUM(pbl.budget_amount_satang), 0) AS s
           FROM project_budget_lines pbl
           JOIN project_budget_versions pbv ON pbl.budget_version_id = pbv.id
           WHERE pbv.project_id = ? AND pbv.version_type = 'baseline' AND pbv.status = 'approved'`
        )
        .get(pr.id).s;

      const voBudgetSatang = db
        .prepare(
          `SELECT COALESCE(SUM(pbl.budget_amount_satang), 0) AS s
           FROM project_budget_lines pbl
           JOIN project_budget_versions pbv ON pbl.budget_version_id = pbv.id
           WHERE pbv.project_id = ? AND pbv.version_type = 'variation' AND pbv.status = 'approved'`
        )
        .get(pr.id).s;

      const baselineBudget = round2((Number(baselineSatang) || 0) / 100);
      const voBudget = round2((Number(voBudgetSatang) || 0) / 100);
      const totalBudget = round2(baselineBudget + voBudget);
      const contractValue = round2((Number(pr.contract_value_satang) || 0) / 100);

      const saleScopeWhere = pr.registry_contract_id ? `(project_id = ? OR contract_id = ?)` : `project_id = ?`;
      const saleScopeParams = pr.registry_contract_id ? [pr.id, pr.registry_contract_id] : [pr.id];
      const revRow = db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN doc_type = 'CN' THEN -price_before_vat ELSE price_before_vat END), 0) AS billed
           FROM sale_documents
           WHERE doc_type IN ('IV', 'BL', 'TX', 'RC', 'CN')
             AND status NOT IN ('ร่าง', 'ยกเลิก')
             AND ${saleScopeWhere}`
        )
        .get(...saleScopeParams);

      const purRow = db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN doc_type IN ('EXP', 'AP') THEN price_before_vat WHEN doc_type = 'EXP_CN' THEN -price_before_vat ELSE 0 END), 0) AS actual_pur,
             COALESCE(SUM(CASE WHEN doc_type IN ('PO', 'WO') AND status IN ('อนุมัติสั่งซื้อ', 'รับบางส่วน', 'รับครบแล้ว') THEN price_before_vat ELSE 0 END), 0) AS committed_po
           FROM purchase_documents
           WHERE status NOT IN ('ร่าง', 'ยกเลิก')
             AND ${saleScopeWhere}`
        )
        .get(...saleScopeParams);

      const stockRow = db
        .prepare(
          `SELECT COALESCE(SUM(total_cost), 0) AS s
           FROM stock_issues
           WHERE status != 'ยกเลิก' AND ${saleScopeWhere}`
        )
        .get(...saleScopeParams);

      const advRow = db
        .prepare(
          `SELECT COALESCE(SUM(amount_cleared), 0) AS s
           FROM cash_advances
           WHERE status = 'เคลียร์แล้ว' AND project_id = ?`
        )
        .get(pr.id);

      const pcvRow = db
        .prepare(
          `SELECT COALESCE(SUM(amount - COALESCE(vat_amount, 0)), 0) AS s
           FROM petty_cash_vouchers
           WHERE voucher_type = 'expense' AND status != 'ยกเลิก' AND project_id = ?`
        )
        .get(pr.id);

      const billedRevenue = round2(revRow?.billed || 0);
      const actualPurchase = round2(purRow?.actual_pur || 0);
      const committedPo = round2(purRow?.committed_po || 0);
      const actualStockIssue = round2(stockRow?.s || 0);
      const actualFieldExpense = round2((advRow?.s || 0) + (pcvRow?.s || 0));
      const totalActualCost = round2(actualPurchase + actualStockIssue + actualFieldExpense);
      const budgetVariance = round2(totalBudget - totalActualCost);
      const grossProfit = round2(billedRevenue - totalActualCost);
      const marginPercent = billedRevenue > 0 ? round2((grossProfit / billedRevenue) * 100) : 0;

      return {
        project_id: pr.id,
        project_code: pr.project_code,
        project_name: pr.project_name,
        customer_name: pr.customer_name || '',
        contract_no: pr.contract_no || '',
        status: pr.status,
        contract_value: contractValue,
        baseline_budget: canViewCost ? baselineBudget : null,
        vo_budget: canViewCost ? voBudget : null,
        total_budget: canViewCost ? totalBudget : null,
        billed_revenue: billedRevenue,
        committed_po: committedPo,
        retention_balance: round2(db.prepare(
          'SELECT COALESCE(SUM(amount_satang),0) AS balance FROM project_retention_transactions WHERE project_id=?'
        ).get(pr.id).balance / 100),
        actual_purchase: canViewCost ? actualPurchase : null,
        actual_stock_issue: canViewCost ? actualStockIssue : null,
        actual_field_expense: canViewCost ? actualFieldExpense : null,
        total_actual_cost: canViewCost ? totalActualCost : null,
        budget_variance: canViewCost ? budgetVariance : null,
        gross_profit: canViewCost ? grossProfit : null,
        margin_percent: canViewCost ? marginPercent : null
      };
    });

    const summary = rows.reduce(
      (acc, r) => ({
        contract_value: round2(acc.contract_value + r.contract_value),
        total_budget: canViewCost ? round2(acc.total_budget + (r.total_budget || 0)) : null,
        billed_revenue: round2(acc.billed_revenue + r.billed_revenue),
        committed_po: round2(acc.committed_po + r.committed_po),
        total_actual_cost: canViewCost ? round2(acc.total_actual_cost + (r.total_actual_cost || 0)) : null,
        gross_profit: canViewCost ? round2(acc.gross_profit + (r.gross_profit || 0)) : null
      }),
      { contract_value: 0, total_budget: 0, billed_revenue: 0, committed_po: 0, total_actual_cost: 0, gross_profit: 0 }
    );

    return { ok: true, data: rows, summary };
  }

  app.get('/api/accounting/project-costing', ...requireRead, (req, res) => {
    const canViewCost = req.user.role === 'admin' || Boolean(req.user.permissions?.view_cost_margin);
    res.json(buildProjectCostingData(canViewCost));
  });

  // 10. Sales & QT Conversion Report
  function buildDateFilter(col, dateFrom, dateTo) {
    let sql = '';
    const params = [];
    if (String(dateFrom || '').trim()) {
      sql += ` AND ${col} >= ?`;
      params.push(String(dateFrom).trim());
    }
    if (String(dateTo || '').trim()) {
      sql += ` AND ${col} <= ?`;
      params.push(String(dateTo).trim());
    }
    return { sql, params };
  }

  function buildSalesConversionData(dateFrom, dateTo) {
    const df = buildDateFilter('d.doc_date', dateFrom, dateTo);
    const docs = db
      .prepare(
        `SELECT d.*, e.full_name AS salesperson_name
         FROM sale_documents d
         LEFT JOIN employees e ON d.salesperson_id = e.id
         WHERE d.status != 'ยกเลิก' ${df.sql}`
      )
      .all(...df.params);

    const qtDocs = docs.filter((d) => d.doc_type === 'QT');
    const soDocs = docs.filter((d) => d.doc_type === 'SO');
    const billDocs = docs.filter((d) => ['IV', 'BL', 'TX'].includes(d.doc_type) && d.status !== 'ร่าง');
    const rcDocs = docs.filter((d) => d.doc_type === 'RC' && d.status !== 'ร่าง');
    const cnDocs = docs.filter((d) => d.doc_type === 'CN' && d.status !== 'ร่าง');
    const revenueDocs = docs.filter((d) => ['IV', 'BL', 'TX', 'RC', 'CN'].includes(d.doc_type) && d.status !== 'ร่าง');

    const qtIdsWithSo = new Set(soDocs.map((s) => s.source_doc_id).filter(Boolean));
    const qtIdsPaid = new Set(
      qtDocs
        .filter((q) => q.status === 'แปลงเอกสารแล้ว' || qtIdsWithSo.has(q.id))
        .filter((q) => docs.some((c) => (c.source_doc_id === q.id || c.contract_id === q.contract_id) && c.doc_type === 'RC'))
        .map((q) => q.id)
    );

    const funnel = {
      qt_count: qtDocs.length,
      qt_amount: round2(qtDocs.reduce((s, d) => s + Number(d.grand_total || 0), 0)),
      so_count: soDocs.length,
      so_amount: round2(soDocs.reduce((s, d) => s + Number(d.grand_total || 0), 0)),
      invoice_count: billDocs.length,
      invoice_amount: round2(billDocs.reduce((s, d) => s + Number(d.grand_total || 0), 0)),
      rc_count: rcDocs.length,
      rc_amount: round2(rcDocs.reduce((s, d) => s + Number(d.grand_total || 0), 0)),
      cn_amount: round2(cnDocs.reduce((s, d) => s + Number(d.grand_total || 0), 0)),
      qt_to_so_rate: qtDocs.length > 0 ? round2((soDocs.length / qtDocs.length) * 100) : 0,
      qt_to_paid_rate: qtDocs.length > 0 ? round2((Math.max(qtIdsPaid.size, rcDocs.length > 0 ? Math.min(rcDocs.length, qtDocs.length) : 0) / qtDocs.length) * 100) : 0
    };

    const monthMap = new Map();
    const custMap = new Map();
    const spMap = new Map();

    for (const d of revenueDocs) {
      const sign = d.doc_type === 'CN' ? -1 : 1;
      const preVat = round2(sign * Number(d.price_before_vat || 0));
      const grand = round2(sign * Number(d.grand_total || 0));
      const ym = String(d.doc_date || '').slice(0, 7) || 'ไม่ระบุ';
      if (!monthMap.has(ym)) monthMap.set(ym, { month: ym, doc_count: 0, price_before_vat: 0, grand_total: 0 });
      const m = monthMap.get(ym);
      m.doc_count += 1;
      m.price_before_vat = round2(m.price_before_vat + preVat);
      m.grand_total = round2(m.grand_total + grand);

      const cust = d.customer_name || 'ลูกค้าทั่วไป';
      if (!custMap.has(cust)) custMap.set(cust, { customer_name: cust, doc_count: 0, net_sales: 0, paid_amount: 0, balance_due: 0 });
      const c = custMap.get(cust);
      c.doc_count += 1;
      c.net_sales = round2(c.net_sales + grand);
      c.paid_amount = round2(c.paid_amount + Number(d.paid_amount || 0));
      c.balance_due = round2(c.balance_due + Number(d.balance_due || 0));

      const sp = d.salesperson_name || 'ไม่ระบุพนักงานขาย';
      if (!spMap.has(sp)) spMap.set(sp, { salesperson_name: sp, doc_count: 0, net_sales: 0 });
      const s = spMap.get(sp);
      s.doc_count += 1;
      s.net_sales = round2(s.net_sales + grand);
    }

    return {
      ok: true,
      funnel,
      by_month: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      by_customer: Array.from(custMap.values()).sort((a, b) => b.net_sales - a.net_sales),
      by_salesperson: Array.from(spMap.values()).sort((a, b) => b.net_sales - a.net_sales)
    };
  }

  app.get('/api/accounting/reports/sales-conversion', ...requireRead, (req, res) => {
    res.json(buildSalesConversionData(req.query.date_from, req.query.date_to));
  });

  // 11. Purchasing & Open PO/WO Report
  function buildPurchasingReportData(dateFrom, dateTo) {
    const df = buildDateFilter('d.doc_date', dateFrom, dateTo);
    const docs = db
      .prepare(
        `SELECT d.*, pr.project_code, pr.project_name,
                (SELECT COALESCE(SUM(pi.qty), 0) FROM purchase_document_items pi WHERE pi.doc_id = d.id) AS ordered_qty,
                (SELECT COALESCE(SUM(pi.received_qty), 0) FROM purchase_document_items pi WHERE pi.doc_id = d.id) AS received_qty
         FROM purchase_documents d
         LEFT JOIN projects pr ON d.project_id = pr.id
         WHERE d.status != 'ยกเลิก' ${df.sql}
         ORDER BY d.doc_date DESC, d.id DESC`
      )
      .all(...df.params);

    const openOrders = docs.filter(
      (d) =>
        ['PR', 'PO', 'WO'].includes(d.doc_type) &&
        !['ดำเนินการแล้ว', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว', 'ยกเลิก'].includes(d.status)
    );
    const expDocs = docs.filter((d) => ['EXP', 'AP'].includes(d.doc_type) && d.status !== 'ร่าง');

    const vendorMap = new Map();
    for (const d of docs) {
      const v = d.vendor_name || 'ไม่ระบุผู้ขาย';
      if (!vendorMap.has(v)) {
        vendorMap.set(v, { vendor_name: v, po_count: 0, wo_count: 0, order_total: 0, exp_total: 0, ap_balance: 0 });
      }
      const row = vendorMap.get(v);
      if (d.doc_type === 'PO') {
        row.po_count += 1;
        row.order_total = round2(row.order_total + Number(d.grand_total || 0));
      } else if (d.doc_type === 'WO') {
        row.wo_count += 1;
        row.order_total = round2(row.order_total + Number(d.grand_total || 0));
      } else if (['EXP', 'AP'].includes(d.doc_type)) {
        row.exp_total = round2(row.exp_total + Number(d.grand_total || 0));
        row.ap_balance = round2(row.ap_balance + Number(d.balance_due || 0));
      } else if (d.doc_type === 'EXP_CN') {
        row.exp_total = round2(row.exp_total - Number(d.grand_total || 0));
      }
    }

    return {
      ok: true,
      summary: {
        open_pr_count: openOrders.filter((d) => d.doc_type === 'PR').length,
        open_po_wo_count: openOrders.filter((d) => ['PO', 'WO'].includes(d.doc_type)).length,
        open_po_wo_amount: round2(openOrders.filter((d) => ['PO', 'WO'].includes(d.doc_type)).reduce((s, d) => s + Number(d.grand_total || 0), 0)),
        total_exp_amount: round2(expDocs.reduce((s, d) => s + Number(d.grand_total || 0), 0)),
        ap_balance: round2(expDocs.reduce((s, d) => s + Number(d.balance_due || 0), 0))
      },
      open_orders: openOrders.map((d) => ({
        id: d.id,
        doc_type: d.doc_type,
        doc_number: d.doc_number,
        doc_date: d.doc_date,
        vendor_name: d.vendor_name,
        project_code: d.project_code || '',
        status: d.status,
        grand_total: round2(d.grand_total || 0),
        ordered_qty: round2(d.ordered_qty || 0),
        received_qty: round2(d.received_qty || 0)
      })),
      by_vendor: Array.from(vendorMap.values()).sort((a, b) => b.exp_total + b.order_total - (a.exp_total + a.order_total))
    };
  }

  app.get('/api/accounting/reports/purchasing', ...requireRead, (req, res) => {
    res.json(buildPurchasingReportData(req.query.date_from, req.query.date_to));
  });

  // 12. Inventory & Project Material Usage Report
  function buildInventoryUsageData(dateFrom, dateTo, canViewCost = true) {
    const prods = db
      .prepare(
        `SELECT id, sku, product_code, name, category, unit, track_stock, stock_qty, min_stock_qty, cost_price
         FROM products
         WHERE is_active = 1 AND item_type != 'service'`
      )
      .all();

    const totalStockValue = round2(prods.reduce((s, p) => s + Math.max(0, Number(p.stock_qty || 0)) * Number(p.cost_price || 0), 0));
    const lowStock = prods
      .filter((p) => p.track_stock && Number(p.stock_qty || 0) <= Number(p.min_stock_qty || 0))
      .map((p) => ({
        id: p.id,
        sku: p.sku || p.product_code,
        name: p.name,
        category: p.category || '-',
        unit: p.unit || 'หน่วย',
        stock_qty: round2(p.stock_qty || 0),
        min_stock_qty: round2(p.min_stock_qty || 0),
        cost_price: canViewCost ? round2(p.cost_price || 0) : null,
        stock_value: canViewCost ? round2(Math.max(0, Number(p.stock_qty || 0)) * Number(p.cost_price || 0)) : null
      }));

    const df = buildDateFilter('si.issue_date', dateFrom, dateTo);
    const issues = db
      .prepare(
        `SELECT si.project_id, COALESCE(pr.project_code, 'GENERAL') AS project_code,
                COALESCE(pr.project_name, 'เบิกใช้งานทั่วไป') AS project_name,
                COUNT(*) AS issue_count,
                COALESCE(SUM(si.total_qty), 0) AS total_qty,
                COALESCE(SUM(si.total_cost), 0) AS total_cost
         FROM stock_issues si
         LEFT JOIN projects pr ON si.project_id = pr.id
         WHERE si.status != 'ยกเลิก' ${df.sql}
         GROUP BY COALESCE(si.project_id, 0)`
      )
      .all(...df.params)
      .map((r) => ({
        project_id: r.project_id,
        project_code: r.project_code,
        project_name: r.project_name,
        issue_count: r.issue_count,
        total_qty: round2(r.total_qty || 0),
        total_cost: canViewCost ? round2(r.total_cost || 0) : null
      }));

    const totalIssuedCost = round2(issues.reduce((s, r) => s + Number(r.total_cost || 0), 0));

    return {
      ok: true,
      summary: {
        total_skus: prods.length,
        low_stock_count: lowStock.length,
        total_stock_value: canViewCost ? totalStockValue : null,
        total_issued_cost: canViewCost ? totalIssuedCost : null
      },
      low_stock: lowStock,
      by_project: issues
    };
  }

  app.get('/api/accounting/reports/inventory-usage', ...requireRead, (req, res) => {
    const canViewCost = req.user.role === 'admin' || Boolean(req.user.permissions?.view_cost_margin);
    res.json(buildInventoryUsageData(req.query.date_from, req.query.date_to, canViewCost));
  });

  // 13. Cash Flow & Liquidity Report
  function buildCashflowData(dateFrom, dateTo) {
    const spDf = buildDateFilter('payment_date', dateFrom, dateTo);
    const spRows = db
      .prepare(`SELECT payment_date AS dt, amount FROM sale_payments WHERE 1=1 ${spDf.sql}`)
      .all(...spDf.params);

    const cashRcDf = buildDateFilter('doc_date', dateFrom, dateTo);
    const cashRcRows = db
      .prepare(
        `SELECT doc_date AS dt, paid_amount AS amount
         FROM sale_documents
         WHERE doc_type = 'RC' AND is_cash_sale = 1 AND status != 'ยกเลิก' ${cashRcDf.sql}`
      )
      .all(...cashRcDf.params);

    const pvDf = buildDateFilter('pv_date', dateFrom, dateTo);
    const pvRows = db
      .prepare(`SELECT pv_date AS dt, net_paid AS amount FROM payment_vouchers WHERE status != 'ยกเลิก' ${pvDf.sql}`)
      .all(...pvDf.params);

    const directExpDf = buildDateFilter('payment_date', dateFrom, dateTo);
    const directExpRows = db
      .prepare(
        `SELECT pd.payment_date AS dt, pd.paid_amount AS amount
         FROM purchase_documents pd
         WHERE pd.doc_type IN ('EXP', 'AP') AND pd.status = 'ชำระแล้ว'
           AND pd.payment_date != ''
           AND NOT EXISTS (SELECT 1 FROM payment_voucher_allocations pva JOIN payment_vouchers pv ON pva.pv_id = pv.id WHERE pva.purchase_doc_id = pd.id AND pv.status != 'ยกเลิก')
           ${directExpDf.sql}`
      )
      .all(...directExpDf.params);

    const pcvDf = buildDateFilter('voucher_date', dateFrom, dateTo);
    const pcvRows = db
      .prepare(
        `SELECT voucher_date AS dt, amount FROM petty_cash_vouchers WHERE voucher_type = 'expense' AND status != 'ยกเลิก' ${pcvDf.sql}`
      )
      .all(...pcvDf.params);

    const monthMap = new Map();
    const addFlow = (rows, key) => {
      for (const r of rows) {
        const ym = String(r.dt || '').slice(0, 7) || 'ไม่ระบุ';
        if (!monthMap.has(ym)) monthMap.set(ym, { month: ym, inflow: 0, outflow: 0, net: 0 });
        const m = monthMap.get(ym);
        m[key] = round2(m[key] + Number(r.amount || 0));
        m.net = round2(m.inflow - m.outflow);
      }
    };
    addFlow([...spRows, ...cashRcRows], 'inflow');
    addFlow([...pvRows, ...directExpRows, ...pcvRows], 'outflow');

    const byMonth = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
    const totalInflow = round2(byMonth.reduce((s, r) => s + r.inflow, 0));
    const totalOutflow = round2(byMonth.reduce((s, r) => s + r.outflow, 0));

    const bankAccounts = db
      .prepare(
        `SELECT ba.id, ba.bank_name, ba.account_no, ba.account_name,
                ba.opening_balance + COALESCE((SELECT SUM(bt.deposit - bt.withdrawal) FROM bank_transactions bt WHERE bt.bank_account_id = ba.id), 0) AS computed_balance
         FROM bank_accounts ba ORDER BY ba.id ASC`
      )
      .all()
      .map((b) => ({ ...b, computed_balance: round2(b.computed_balance || 0) }));

    const pettyFunds = db.prepare(`SELECT id, fund_code, fund_name, limit_amount, current_balance FROM petty_cash_funds ORDER BY id ASC`).all();
    const openAdvances = db
      .prepare(`SELECT id, advance_no, advance_date, requester_name, purpose, amount_requested, status FROM cash_advances WHERE status IN ('รออนุมัติ', 'จ่ายเงินแล้ว') ORDER BY id DESC`)
      .all();

    return {
      ok: true,
      summary: {
        total_inflow: totalInflow,
        total_outflow: totalOutflow,
        net_cashflow: round2(totalInflow - totalOutflow),
        bank_balance_total: round2(bankAccounts.reduce((s, b) => s + b.computed_balance, 0)),
        petty_cash_total: round2(pettyFunds.reduce((s, f) => s + Number(f.current_balance || 0), 0)),
        open_advance_total: round2(openAdvances.reduce((s, a) => s + Number(a.amount_requested || 0), 0))
      },
      by_month: byMonth,
      liquidity: { bank_accounts: bankAccounts, petty_cash_funds: pettyFunds, open_advances: openAdvances }
    };
  }

  app.get('/api/accounting/reports/cashflow', ...requireRead, (req, res) => {
    res.json(buildCashflowData(req.query.date_from, req.query.date_to));
  });

  // 14. Milestone & Retention Schedule (แผน MILESTONE & RETENTION)
  function buildMilestoneRetentionData(fromDate, toDate) {
    const range =
      fromDate && toDate
        ? ' AND m.due_date BETWEEN ? AND ?'
        : fromDate
          ? ' AND m.due_date >= ?'
          : toDate
            ? ' AND m.due_date <= ?'
            : '';
    const rangeParams = fromDate && toDate ? [fromDate, toDate] : fromDate ? [fromDate] : toDate ? [toDate] : [];
    const today = new Date().toISOString().slice(0, 10);
    const rows = db
      .prepare(
        `SELECT pr.id AS project_id, pr.project_code, pr.project_name, p.name AS customer_name,
                m.milestone_no, m.title, m.due_date,
                m.planned_amount_satang / 100.0 AS planned_amount,
                m.status, m.completed_at, m.notes,
                COALESCE((SELECT SUM(rt.amount_satang) FROM project_retention_transactions rt WHERE rt.project_id = m.project_id), 0) / 100.0 AS retention_net
         FROM project_milestones m
         JOIN projects pr ON m.project_id = pr.id
         LEFT JOIN partners p ON pr.customer_partner_id = p.id
         WHERE 1 = 1${range}
         ORDER BY pr.project_code, m.milestone_no`
      )
      .all(...rangeParams)
      .map((r) => ({
        ...r,
        retention_outstanding: Math.round(Math.max(0, r.retention_net) * 100) / 100,
        is_overdue: Boolean(r.due_date && r.due_date < today && !['accepted', 'late', 'cancelled'].includes(r.status))
      }));
    return {
      ok: true,
      generated_at: new Date().toISOString(),
      range: { from: fromDate || null, to: toDate || null },
      projects: rows,
      summary: {
        project_count: new Set(rows.map((r) => r.project_id)).size,
        milestone_count: rows.length,
        overdue_count: rows.filter((r) => r.is_overdue).length,
        accepted_count: rows.filter((r) => r.status === 'accepted').length,
        total_planned: Math.round(rows.reduce((s, r) => s + (r.planned_amount || 0), 0) * 100) / 100
      }
    };
  }

  app.get('/api/accounting/reports/milestone-retention', ...requireRead, (req, res) => {
    res.json(buildMilestoneRetentionData(req.query.date_from, req.query.date_to));
  });

  // 14. ERP Report Center Excel (.xlsx) Export
  app.get('/api/accounting/reports/export/:reportKey', authenticateDownload('report'), requirePermission('can_export'), async (req, res) => {
    try {
      const key = String(req.params.reportKey || '').trim().toLowerCase();
      const canViewCost = req.user.role === 'admin' || Boolean(req.user.permissions?.view_cost_margin);
      const { date_from = '', date_to = '', as_of = new Date().toISOString().slice(0, 10) } = req.query;

      const wb = new ExcelJS.Workbook();
      wb.creator = 'PPIT Sale ERP';
      let headers = [];
      let rows = [];
      let sheetTitle = key;

      if (key === 'retention') {
        const { ar_receivable, ap_payable } = buildArApAgingData(as_of).retention;
        sheetTitle = 'Retention';
        headers = ['ประเภท','โครงการ / เลขที่เอกสาร','คู่ค้า','ยอดหัก','รับคืน','คงเหลือ'];
        rows = [
          ...ar_receivable.map(r => ['AR',r.project_code,r.customer_name,r.withheld,r.released,r.balance]),
          ...ap_payable.map(r => ['AP',r.doc_number,r.vendor_name,r.retention_amount,null,r.retention_amount])
        ];
      } else if (key === 'ar_aging' || key === 'ap_aging') {
        const d = buildArApAgingData(as_of);
        const isAr = key === 'ar_aging';
        sheetTitle = isAr ? 'AR Aging' : 'AP Aging';
        headers = ['เลขที่เอกสาร', 'วันที่', 'ครบกำหนด', isAr ? 'ลูกค้า' : 'ผู้ขาย', 'ยังไม่ครบกำหนด', '1-30 วัน', '31-60 วัน', '61-90 วัน', '>90 วัน', 'รวมค้าง'];
        rows = (isAr ? d.ar.rows : d.ap.rows).map((r) => [
          r.doc_number, r.doc_date, r.due_date || r.doc_date, isAr ? r.customer_name : r.vendor_name,
          r.current, r.d1_30, r.d31_60, r.d61_90, r.d90_plus, r.balance_due
        ]);
      } else if (key === 'project_costing') {
        const d = buildProjectCostingData(canViewCost);
        sheetTitle = 'Project Costing';
        headers = canViewCost
          ? ['รหัสโครงการ', 'ชื่อโครงการ', 'ลูกค้า', 'งบ BOQ+VO', 'ผูกพัน PO/WO', 'ต้นทุนจริงรวม', 'ส่วนต่างงบ', 'รายได้ที่วางบิล', 'กำไรขั้นต้น', 'Margin %']
          : ['รหัสโครงการ', 'ชื่อโครงการ', 'ลูกค้า', 'ผูกพัน PO/WO', 'รายได้ที่วางบิล'];
        rows = d.data.map((r) =>
          canViewCost
            ? [r.project_code, r.project_name, r.customer_name, r.total_budget, r.committed_po, r.total_actual_cost, r.budget_variance, r.billed_revenue, r.gross_profit, r.margin_percent]
            : [r.project_code, r.project_name, r.customer_name, r.committed_po, r.billed_revenue]
        );
      } else if (key === 'sales_conversion') {
        const d = buildSalesConversionData(date_from, date_to);
        sheetTitle = 'Sales by Customer';
        headers = ['ลูกค้า', 'จำนวนเอกสาร', 'ยอดขายสุทธิ', 'รับชำระแล้ว', 'คงค้าง'];
        rows = d.by_customer.map((r) => [r.customer_name, r.doc_count, r.net_sales, r.paid_amount, r.balance_due]);
      } else if (key === 'purchasing') {
        const d = buildPurchasingReportData(date_from, date_to);
        sheetTitle = 'Purchasing Summary';
        headers = ['เลขที่', 'ประเภท', 'วันที่', 'ผู้ขาย/ผู้รับเหมา', 'โครงการ', 'สถานะ', 'จำนวนสั่ง', 'รับแล้ว', 'มูลค่ารวม'];
        rows = d.open_orders.map((r) => [r.doc_number, r.doc_type, r.doc_date, r.vendor_name, r.project_code, r.status, r.ordered_qty, r.received_qty, r.grand_total]);
      } else if (key === 'inventory_usage') {
        const d = buildInventoryUsageData(date_from, date_to, canViewCost);
        sheetTitle = 'Inventory Usage';
        headers = canViewCost
          ? ['รหัสโครงการ', 'ชื่อโครงการ', 'จำนวนใบเบิก', 'จำนวนชิ้นเบิกรวม', 'มูลค่าต้นทุนเบิก']
          : ['รหัสโครงการ', 'ชื่อโครงการ', 'จำนวนใบเบิก', 'จำนวนชิ้นเบิกรวม'];
        rows = d.by_project.map((r) =>
          canViewCost ? [r.project_code, r.project_name, r.issue_count, r.total_qty, r.total_cost] : [r.project_code, r.project_name, r.issue_count, r.total_qty]
        );
      } else if (key === 'cashflow') {
        const d = buildCashflowData(date_from, date_to);
        sheetTitle = 'Cash Flow';
        headers = ['เดือน (YYYY-MM)', 'เงินรับเข้า (+)', 'เงินจ่ายออก (-)', 'กระแสเงินสดสุทธิ'];
        rows = d.by_month.map((r) => [r.month, r.inflow, r.outflow, r.net]);
      } else if (key === 'milestone_retention') {
        const d = buildMilestoneRetentionData(date_from, date_to);
        sheetTitle = 'Milestone & Retention';
        headers = [
          'รหัสโครงการ',
          'ชื่อโครงการ',
          'ลูกค้า',
          'งวด',
          'หัวข้อ MILESTONE',
          'กำหนดส่งมอบ',
          'มูลค่า (บาท)',
          'สถานะ',
          'เกินกำหนด',
          'Retention คงค้าง (บาท)'
        ];
        rows = d.projects.map((r) => [
          r.project_code || '-',
          r.project_name || '-',
          r.customer_name || '-',
          r.milestone_no,
          r.title || '-',
          r.due_date || '-',
          r.planned_amount || 0,
          r.status || '-',
          r.is_overdue ? 'เกินกำหนด' : '-',
          r.retention_outstanding || 0
        ]);
      } else if (key === 'chart_of_accounts') {
        const { rows: coaRows } = queryChartOfAccountsWithBalances(date_from, date_to);
        const typeLabelMap = {
          asset: '10000 - สินทรัพย์ (Asset)',
          liability: '20000 - หนี้สิน (Liability)',
          equity: '30000 - ส่วนของผู้ถือหุ้น/ทุน (Equity)',
          revenue: '40000 - รายได้ (Revenue)',
          expense: '50000 - ค่าใช้จ่าย (Expense)'
        };
        sheetTitle = 'Chart of Accounts';
        headers = [
          'รหัสบัญชี (5 หลัก)',
          'รหัสบัญชีแม่',
          'ชื่อบัญชี (ไทย)',
          'ชื่อบัญชี (อังกฤษ)',
          'รูปแบบบัญชี',
          'หมวดบัญชีหลัก',
          'ประเภทย่อย',
          'ด้านบัญชีปกติ',
          'ประเภทผัง',
          'สถานะ',
          'จำนวนรายการ GL (รวมลูก)',
          'รวมเดบิต (Dr)',
          'รวมเครดิต (Cr)',
          'ยอดคงเหลือสะสม (Roll-up)',
          'หมายเหตุ'
        ];
        rows = coaRows.map((r) => [
          r.code,
          r.parent_code || '-',
          `${'  '.repeat(Math.min(4, r.level || 0))}${r.name}`,
          r.name_en || '',
          r.is_control ? 'บัญชีคุม (Folder)' : 'บัญชีย่อย (Postable)',
          typeLabelMap[r.account_type] || r.account_type,
          r.sub_type || '',
          r.normal_side === 'debit' ? 'Dr (เดบิต)' : 'Cr (เครดิต)',
          r.is_system ? 'มาตรฐานระบบ (DBD/Auto-GL)' : 'กำหนดเอง',
          r.is_active ? 'ใช้งาน' : 'ปิดใช้งาน',
          r.rollup_tx_count,
          r.rollup_debit,
          r.rollup_credit,
          r.rollup_balance,
          r.notes || ''
        ]);
      } else {
        return res.status(400).json({ error: 'ไม่พบประเภทรายงานที่ระบุ' });
      }

      const ws = wb.addWorksheet(sheetTitle, { views: [{ state: 'frozen', ySplit: 1 }] });
      ws.addRow(headers);
      const head = ws.getRow(1);
      head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
      head.height = 26;
      rows.forEach((r) => ws.addRow(r));
      ws.columns.forEach((col, i) => {
        col.width = Math.min(44, Math.max(14, String(headers[i] || '').length + 6));
      });

      const buffer = Buffer.from(await wb.xlsx.writeBuffer());
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="erp_${key}_${new Date().toISOString().slice(0, 10)}.xlsx"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { registerAccountingRoutes };
