const { db, withImmediateTx, generateNextJournalNumber, resolveCoaCode } = require('./db');

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function assertPeriodOpen(dateYmd) {
  const periodKey = String(dateYmd || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(periodKey)) return;
  const p = db.prepare(`SELECT is_closed FROM accounting_periods WHERE period_key = ?`).get(periodKey);
  if (p && p.is_closed) {
    const err = new Error(`งวดบัญชี ${periodKey} ถูกปิดล็อกแล้ว ไม่สามารถบันทึกหรือแก้ไขรายการย้อนหลังได้`);
    err.statusCode = 409;
    throw err;
  }
}

function voidSourceJournals(sourceType, sourceId) {
  const existing = db
    .prepare(`SELECT id, entry_date FROM journal_entries WHERE source_type = ? AND source_id = ? AND status = 'posted'`)
    .all(sourceType, sourceId);
  for (const row of existing) {
    assertPeriodOpen(row.entry_date);
  }
  db.prepare(
    `UPDATE journal_entries SET status = 'void' WHERE source_type = ? AND source_id = ? AND status = 'posted'`
  ).run(sourceType, sourceId);
}

function postJournalEntry({
  entryDate,
  journalType = 'JV',
  description = '',
  sourceType = '',
  sourceId = null,
  contractId = null,
  lines = [],
  user = null
}) {
  assertPeriodOpen(entryDate);

  const cleanLines = (Array.isArray(lines) ? lines : [])
    .map((l, idx) => ({
      line_no: idx + 1,
      account_code: resolveCoaCode(l.account_code),
      description: String(l.description || '').trim(),
      debit: round2(Math.max(0, Number(l.debit) || 0)),
      credit: round2(Math.max(0, Number(l.credit) || 0)),
      partner_id: l.partner_id || null,
      contract_id: l.contract_id || contractId || null
    }))
    .filter((l) => l.account_code && (l.debit > 0 || l.credit > 0));

  if (cleanLines.length < 2) {
    const err = new Error('รายการสมุดรายวันต้องมีอย่างน้อย 2 บรรทัด (เดบิตและเครดิต)');
    err.statusCode = 400;
    throw err;
  }

  for (const l of cleanLines) {
    if (l.debit > 0 && l.credit > 0) {
      const err = new Error(`บรรทัดบัญชี ${l.account_code} ไม่สามารถใส่ทั้งเดบิตและเครดิตพร้อมกัน`);
      err.statusCode = 400;
      throw err;
    }
    const acc = db
      .prepare(`SELECT code, is_active, is_control FROM chart_of_accounts WHERE code = ?`)
      .get(l.account_code);
    if (!acc) {
      const err = new Error(`ไม่พบรหัสบัญชี ${l.account_code} ในผังบัญชี`);
      err.statusCode = 400;
      throw err;
    }
    if (!acc.is_active) {
      const err = new Error(`รหัสบัญชี ${l.account_code} ถูกปิดการใช้งาน ไม่สามารถบันทึกรายการใหม่ได้`);
      err.statusCode = 400;
      throw err;
    }
    if (acc.is_control) {
      const err = new Error(
        `รหัสบัญชี ${l.account_code} เป็น "บัญชีคุม" (โฟลเดอร์หลัก) ไม่สามารถบันทึกรายการเดบิต/เครดิตโดยตรงได้ กรุณาเลือกบัญชีย่อย`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  const totalDebit = round2(cleanLines.reduce((s, l) => s + l.debit, 0));
  const totalCredit = round2(cleanLines.reduce((s, l) => s + l.credit, 0));
  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.01) {
    const err = new Error(`ยอดเดบิต (${totalDebit}) และเครดิต (${totalCredit}) ไม่สมดุล`);
    err.statusCode = 400;
    throw err;
  }

  return withImmediateTx(() => {
    const entryNo = generateNextJournalNumber(journalType, entryDate);
    const ins = db
      .prepare(
        `INSERT INTO journal_entries (
          entry_no, entry_date, journal_type, description,
          source_type, source_id, contract_id, status, total_debit, total_credit, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, ?)`
      )
      .run(
        entryNo,
        entryDate,
        journalType,
        description,
        sourceType,
        sourceId,
        contractId || null,
        totalDebit,
        totalCredit,
        user?.id || null
      );

    const entryId = Number(ins.lastInsertRowid);
    const insLine = db.prepare(
      `INSERT INTO journal_lines (
        entry_id, line_no, account_code, description, debit, credit, partner_id, contract_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const l of cleanLines) {
      insLine.run(entryId, l.line_no, l.account_code, l.description, l.debit, l.credit, l.partner_id, l.contract_id);
    }
    return entryId;
  });
}

function autoPostSaleDocument(docId, user = null) {
  const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(docId);
  if (!doc) return null;

  voidSourceJournals('sale_document', doc.id);

  // Only IV, TX, CN, DN (plus Cash-Sale RC) affect General Ledger revenue / VAT / AR (QT, SO & BL are pre-invoice)
  const isCashReceipt = doc.doc_type === 'RC' && Number(doc.is_cash_sale) === 1;
  if ((!['IV', 'TX', 'CN', 'DN'].includes(doc.doc_type) && !isCashReceipt) || ['ร่าง','ยกเลิก','รออนุมัติ','ส่งกลับแก้ไข'].includes(doc.status)) {
    return null;
  }
  const costLines = [];
  if (doc.doc_type === 'TX' || isCashReceipt) {
    const { cogs } = db.prepare(`SELECT ROUND(-SUM(qty_change * unit_cost),2) cogs FROM product_stock_movements
      WHERE ref_doc_type=? AND ref_doc_no=?`).get(doc.doc_type, doc.doc_number);
    if (cogs > 0) costLines.push(
      { account_code: '51111', description: 'ต้นทุนขาย ' + doc.doc_number, debit: cogs, credit: 0 },
      { account_code: '11501', description: 'ตัดสินค้าคงเหลือ ' + doc.doc_number, debit: 0, credit: cogs }
    );
  }
  // Prevent double-posting AR & Revenue when TX is converted directly from an active IV that already posted AR/Revenue.
  // Instead, reclassify Deferred Output VAT (27103) -> Output VAT (27101) when TX is issued.
  if (doc.doc_type === 'TX' && doc.source_doc_id) {
    const srcDoc = db.prepare(`SELECT doc_type, status FROM sale_documents WHERE id = ?`).get(doc.source_doc_id);
    if (srcDoc && srcDoc.doc_type === 'IV' && srcDoc.status !== 'ยกเลิก' && srcDoc.status !== 'ร่าง') {
      const vatAmt = round2(doc.vat_amount);
      if (vatAmt <= 0 && !costLines.length) return null;
      return postJournalEntry({
        entryDate: doc.doc_date,
        journalType: 'SJ',
        description: `โอนรับรู้ภาษีขาย ${doc.doc_number} (จากใบแจ้งหนี้)`,
        sourceType: 'sale_document',
        sourceId: doc.id,
        contractId: doc.contract_id,
        lines: vatAmt <= 0 ? costLines : [
          ...costLines,
          {
            account_code: '27103',
            description: `ล้างภาษีขายยังไม่ถึงกำหนด ${doc.doc_number}`,
            debit: vatAmt,
            credit: 0,
            partner_id: doc.partner_id,
            contract_id: doc.contract_id
          },
          {
            account_code: '27101',
            description: `ภาษีขาย ${doc.doc_number}`,
            debit: 0,
            credit: vatAmt,
            partner_id: doc.partner_id,
            contract_id: doc.contract_id
          }
        ],
        user
      });
    }
  }
  if (round2(doc.grand_total) <= 0) return null;

  const items = db.prepare(`SELECT * FROM sale_document_items WHERE doc_id = ?`).all(doc.id);
  const revByAccount = new Map();
  let sumLineRev = 0;

  for (const it of items) {
    let accCode = '41101';
    if (it.product_id) {
      const p = db.prepare(`SELECT revenue_account_code, item_type FROM products WHERE id = ?`).get(it.product_id);
      if (p?.revenue_account_code) accCode = resolveCoaCode(p.revenue_account_code);
      else if (p?.item_type === 'service') accCode = '41201';
    }
    const lineAmt = round2(it.line_total);
    sumLineRev = round2(sumLineRev + lineAmt);
    revByAccount.set(accCode, round2((revByAccount.get(accCode) || 0) + lineAmt));
  }

  const targetPreVat = round2(doc.price_before_vat);
  const lines = [];
  const isCreditNote = doc.doc_type === 'CN';

  // Distribute targetPreVat proportionally across revenue accounts so Dr == Cr strictly
  const entries = [...revByAccount.entries()];
  let allocated = 0;
  entries.forEach(([accCode, rawAmt], idx) => {
    const revAmt =
      idx === entries.length - 1
        ? round2(targetPreVat - allocated)
        : sumLineRev > 0
        ? round2((targetPreVat * rawAmt) / sumLineRev)
        : targetPreVat;
    allocated = round2(allocated + revAmt);
    if (revAmt > 0) {
      lines.push({
        account_code: accCode,
        description: `${doc.doc_number} ${doc.customer_name}`,
        debit: isCreditNote ? revAmt : 0,
        credit: isCreditNote ? 0 : revAmt,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      });
    }
  });

  if (lines.length === 0 && targetPreVat > 0) {
    lines.push({
      account_code: '41101',
      description: `${doc.doc_number} ${doc.customer_name}`,
      debit: isCreditNote ? targetPreVat : 0,
      credit: isCreditNote ? 0 : targetPreVat,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  const vatAmt = round2(doc.vat_amount);
  if (vatAmt > 0) {
    const isDeferredVat = doc.doc_type === 'IV';
    lines.push({
      account_code: isDeferredVat ? '27103' : '27101',
      description: `${isDeferredVat ? 'ภาษีขายยังไม่ถึงกำหนด' : 'ภาษีขาย'} ${doc.doc_number}`,
      debit: isCreditNote ? vatAmt : 0,
      credit: isCreditNote ? 0 : vatAmt,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  const grandTotal = round2(doc.grand_total);
  if (isCashReceipt) {
    const whtAmt = round2(doc.wht_amount);
    const retAmt = round2(doc.retention_amount);
    const penAmt = round2(doc.penalty_amount);
    const cashIn = round2(Math.max(0, grandTotal - whtAmt - retAmt - penAmt));
    if (cashIn > 0) {
      lines.unshift({
        account_code: db.prepare("SELECT 1 FROM sale_payments WHERE doc_id=? AND payment_method LIKE '%เงินสด%'").get(doc.id) ? '11101' : '11120',
        description: `รับเงินขายสด ${doc.doc_number} - ${doc.customer_name}`,
        debit: cashIn,
        credit: 0,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      });
    }
    if (whtAmt > 0) {
      lines.unshift({ account_code: '17102', description: `ภาษีถูกหัก ณ ที่จ่าย ${doc.doc_number}`, debit: whtAmt, credit: 0, partner_id: doc.partner_id, contract_id: doc.contract_id });
    }
    if (retAmt > 0) {
      lines.unshift({ account_code: '11310', description: `เงินประกันผลงาน ${doc.doc_number}`, debit: retAmt, credit: 0, partner_id: doc.partner_id, contract_id: doc.contract_id });
    }
    if (penAmt > 0) {
      lines.unshift({ account_code: '53151', description: `ค่าปรับ ${doc.doc_number}`, debit: penAmt, credit: 0, partner_id: doc.partner_id, contract_id: doc.contract_id });
    }
  } else {
    lines.unshift({
      account_code: '11301',
      description: `${isCreditNote ? 'ลดหนี้ลูกหนี้' : 'ลูกหนี้การค้า'} ${doc.doc_number} - ${doc.customer_name}`,
      debit: isCreditNote ? 0 : grandTotal,
      credit: isCreditNote ? grandTotal : 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  lines.push(...costLines);
  return postJournalEntry({
    entryDate: doc.doc_date,
    journalType: isCashReceipt ? 'RV' : 'SJ',
    description: `${isCreditNote ? 'ลดหนี้ขาย' : doc.doc_type === 'DN' ? 'เพิ่มหนี้ขาย' : isCashReceipt ? 'ขายสดรับเงิน' : 'บันทึกขาย'} ${doc.doc_number} (${doc.customer_name})`,
    sourceType: 'sale_document',
    sourceId: doc.id,
    contractId: doc.contract_id,
    lines,
    user
  });
}

function autoPostSalePayment(paymentId, user = null) {
  const pay = db.prepare(`SELECT * FROM sale_payments WHERE id = ?`).get(paymentId);
  if (!pay) return null;
  const doc = db.prepare(`SELECT * FROM sale_documents WHERE id = ?`).get(pay.doc_id);
  if (!doc) return null;

  voidSourceJournals('sale_payment', pay.id);
  if (doc.doc_type === 'RC' && doc.is_cash_sale) return null;

  // If payment settled a Billing Note (BL) that wasn't posted to AR, still post Cash vs 4101 or AR if IV/TX
  const cashAmt = round2(pay.amount);
  const whtAmt = round2(pay.wht_deducted || 0);
  const retAmt = round2(pay.retention_deducted || 0);
  const penAmt = round2(pay.penalty_deducted || 0);
  const totalArCleared = round2(cashAmt + whtAmt + retAmt + penAmt);
  if (totalArCleared <= 0) return null;

  const bankAcc = String(pay.payment_method || '').includes('เงินสด') ? '11101' : '11120';
  const lines = [];
  if (cashAmt > 0) {
    lines.push({
      account_code: bankAcc,
      description: `รับชำระ ${doc.doc_number} (${pay.payment_method})`,
      debit: cashAmt,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }
  if (whtAmt > 0) {
    const whtCert = pay.wht_cert_no ? ` (${pay.wht_cert_no})` : '';
    lines.push({
      account_code: '17102',
      description: `ถูกหัก ณ ที่จ่าย ${doc.doc_number}${whtCert}`,
      debit: whtAmt,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }
  if (retAmt > 0) {
    lines.push({
      account_code: '11310',
      description: `เงินประกันผลงานถูกหัก ${doc.doc_number}`,
      debit: retAmt,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }
  if (penAmt > 0) {
    lines.push({
      account_code: '53151',
      description: `ค่าปรับล่าช้า ${doc.doc_number}`,
      debit: penAmt,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  lines.push({
    account_code: doc.doc_type === 'BL' ? '41101' : '11301',
    description: `ตัดยอด ${doc.doc_number} (${doc.customer_name})`,
    debit: 0,
    credit: totalArCleared,
    partner_id: doc.partner_id,
    contract_id: doc.contract_id
  });

  return postJournalEntry({
    entryDate: pay.payment_date,
    journalType: 'RV',
    description: `รับชำระเงินตาม ${doc.doc_number} (${doc.customer_name})`,
    sourceType: 'sale_payment',
    sourceId: pay.id,
    contractId: doc.contract_id,
    lines,
    user
  });
}

function autoPostPurchaseDocument(docId, user = null) {
  const doc = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(docId);
  if (!doc) return null;

  voidSourceJournals('purchase_document', doc.id);

  // PO/PR/WO do not hit GL until converted to EXP/AP/EXP_CN; drafts & voided docs do not hit GL
  if (!['EXP', 'AP', 'EXP_CN'].includes(doc.doc_type) || doc.status === 'ร่าง' || doc.status === 'ยกเลิก') {
    return null;
  }

  const preVat = round2(doc.price_before_vat);
  const vatAmt = round2(doc.vat_amount);
  const grandTotal = round2(doc.grand_total);
  const whtAmt = round2(doc.wht_amount);
  const retentionAmt = round2(doc.retention_amount);
  const netPayable = round2(doc.net_payable);
  if (grandTotal <= 0) return null;

  const expCode = resolveCoaCode(doc.account_code || '51111');
  const hasTaxInvoice = Boolean(String(doc.tax_invoice_no || '').trim());
  const inputVatAccount = hasTaxInvoice ? '17101' : '17103';
  const lines = [];

  if (doc.doc_type === 'EXP_CN') {
    // Purchase Credit Note: reverse AP/Cash (Dr) and Expense + Input VAT (Cr)
    lines.push({
      account_code: '21301',
      description: `ลดหนี้เจ้าหนี้ ${doc.doc_number} (${doc.vendor_name})`,
      debit: netPayable,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
    if (whtAmt > 0) {
      lines.push({
        account_code: '27102',
        description: `ลดยอดหัก ณ ที่จ่าย ${doc.doc_number}`,
        debit: whtAmt,
        credit: 0,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      });
    }
    if (retentionAmt > 0) {
      lines.push({
        account_code: '21310',
        description: `ลดยอดประกันผลงาน ${doc.doc_number}`,
        debit: retentionAmt,
        credit: 0,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      });
    }
    if (preVat > 0) {
      lines.push({
        account_code: expCode,
        description: `ลดยอดค่าใช้จ่าย/รับคืน ${doc.doc_number}`,
        debit: 0,
        credit: preVat,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      });
    }
    if (vatAmt > 0) {
      lines.push({
        account_code: inputVatAccount,
        description: `${hasTaxInvoice ? 'ลดยอดภาษีซื้อ' : 'ลดยอดภาษีซื้อรอใบกำกับภาษี'} ${doc.tax_invoice_no || doc.doc_number}`,
        debit: 0,
        credit: vatAmt,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      });
    }

    return postJournalEntry({
      entryDate: doc.doc_date,
      journalType: 'PJ',
      description: `ใบลดหนี้ฝั่งซื้อ ${doc.doc_number} (${doc.vendor_name})`,
      sourceType: 'purchase_document',
      sourceId: doc.id,
      contractId: doc.contract_id,
      lines,
      user
    });
  }
  if (preVat > 0) {
    lines.push({
      account_code: expCode,
      description: `${doc.doc_number} ${doc.subject || doc.vendor_name}`,
      debit: preVat,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }
  if (vatAmt > 0) {
    lines.push({
      account_code: inputVatAccount,
      description: `${hasTaxInvoice ? 'ภาษีซื้อ' : 'ภาษีซื้อรอใบกำกับภาษี'} ${doc.tax_invoice_no || doc.doc_number}`,
      debit: vatAmt,
      credit: 0,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  // If paid immediately at creation, credit Bank (11120) else Accounts Payable (21301)
  const settledNow = doc.status === 'ชำระแล้ว' && round2(doc.paid_amount) > 0;
  if (settledNow) {
    const bankAcc = String(doc.payment_method || '').includes('เงินสด') ? '11101' : '11120';
    lines.push({
      account_code: bankAcc,
      description: `จ่ายชำระ ${doc.doc_number} (${doc.vendor_name})`,
      debit: 0,
      credit: netPayable,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  } else {
    lines.push({
      account_code: '21301',
      description: `เจ้าหนี้การค้า ${doc.doc_number} (${doc.vendor_name})`,
      debit: 0,
      credit: netPayable,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  if (whtAmt > 0) {
    lines.push({
      account_code: '27102',
      description: `หัก ณ ที่จ่ายค้างส่ง ${doc.wht_form_type || ''} ${doc.doc_number}`.trim(),
      debit: 0,
      credit: whtAmt,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }
  if (retentionAmt > 0) {
    lines.push({
      account_code: '21310',
      description: `เงินประกันผลงานผู้รับเหมา ${doc.doc_number} (${doc.vendor_name})`,
      debit: 0,
      credit: retentionAmt,
      partner_id: doc.partner_id,
      contract_id: doc.contract_id
    });
  }

  // Reconcile any 0.01 rounding delta between preVat+vatAmt vs netPayable+whtAmt
  const drSum = round2(lines.reduce((s, l) => s + l.debit, 0));
  const crSum = round2(lines.reduce((s, l) => s + l.credit, 0));
  const diff = round2(drSum - crSum);
  if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.05 && lines[0]) {
    if (diff > 0) lines[0].debit = round2(lines[0].debit - diff);
    else lines[0].debit = round2(lines[0].debit + Math.abs(diff));
  }

  return postJournalEntry({
    entryDate: doc.doc_date,
    journalType: settledNow ? 'PV' : 'PJ',
    description: `บันทึกซื้อ/ค่าใช้จ่าย ${doc.doc_number} (${doc.vendor_name})`,
    sourceType: 'purchase_document',
    sourceId: doc.id,
    contractId: doc.contract_id,
    lines,
    user
  });
}

function autoPostPurchasePayment(docId, amount, paymentDate, paymentMethod = 'โอนเงินธนาคาร', user = null) {
  const doc = db.prepare(`SELECT * FROM purchase_documents WHERE id = ?`).get(docId);
  if (!doc) return null;
  const amt = round2(amount);
  if (amt <= 0) return null;
  const bankAcc = String(paymentMethod || '').includes('เงินสด') ? '11101' : '11120';
  return postJournalEntry({
    entryDate: paymentDate,
    journalType: 'PV',
    description: `จ่ายชำระเจ้าหนี้ ${doc.doc_number} (${doc.vendor_name})`,
    sourceType: 'purchase_payment',
    sourceId: doc.id,
    contractId: doc.contract_id,
    lines: [
      {
        account_code: '21301',
        description: `ตัดเจ้าหนี้ ${doc.doc_number} - ${doc.vendor_name}`,
        debit: amt,
        credit: 0,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      },
      {
        account_code: bankAcc,
        description: `จ่ายเงิน (${paymentMethod}) ${doc.doc_number}`,
        debit: 0,
        credit: amt,
        partner_id: doc.partner_id,
        contract_id: doc.contract_id
      }
    ],
    user
  });
}

function autoPostDeliveryCogs(doId, user = null) {
  voidSourceJournals('delivery_order', doId);
  const row = db.prepare(`SELECT * FROM delivery_orders WHERE id = ?`).get(doId);
  if (!row || row.status === 'ยกเลิก') return null;
  const cogs = round2(row.total_cogs || 0);
  if (cogs <= 0) return null;

  return postJournalEntry({
    entryDate: row.do_date,
    journalType: 'JV',
    description: `บันทึกต้นทุนขายจากใบส่งสินค้า ${row.do_number} (${row.customer_name})`,
    sourceType: 'delivery_order',
    sourceId: row.id,
    contractId: row.contract_id || null,
    lines: [
      {
        account_code: '51111',
        description: `ต้นทุนขาย ${row.do_number} - ${row.customer_name}`,
        debit: cogs,
        credit: 0,
        partner_id: row.partner_id || null,
        contract_id: row.contract_id || null
      },
      {
        account_code: '11501',
        description: `ตัดสินค้าคงเหลือ ${row.do_number}`,
        debit: 0,
        credit: cogs,
        partner_id: row.partner_id || null,
        contract_id: row.contract_id || null
      }
    ],
    user
  });
}

function autoPostPaymentVoucher(pvId, user = null) {
  voidSourceJournals('payment_voucher', pvId);
  const pv = db.prepare(`SELECT * FROM payment_vouchers WHERE id = ?`).get(pvId);
  if (!pv || pv.status === 'ยกเลิก') return null;
  const gross = round2(pv.gross_amount || 0);
  const wht = round2(pv.wht_amount || 0);
  const netPaid = round2(pv.net_paid || 0);
  if (gross <= 0 || netPaid <= 0) return null;

  const bankAcc = pv.petty_cash_fund_id
    ? '11102'
    : String(pv.payment_method || '').includes('เงินสด')
    ? '11101'
    : '11120';

  const lines = [
    {
      account_code: '21301',
      description: `ตัดเจ้าหนี้ตามใบสำคัญจ่าย ${pv.pv_number} (${pv.payee_name})`,
      debit: gross,
      credit: 0,
      partner_id: pv.partner_id || null
    },
    {
      account_code: bankAcc,
      description: `จ่ายชำระ ${pv.pv_number} (${pv.payment_method})`,
      debit: 0,
      credit: netPaid,
      partner_id: pv.partner_id || null
    }
  ];
  if (wht > 0) {
    lines.push({
      account_code: '27102',
      description: `หัก ณ ที่จ่ายเพิ่ม ${pv.wht_cert_no || pv.pv_number}`,
      debit: 0,
      credit: wht,
      partner_id: pv.partner_id || null
    });
  }

  return postJournalEntry({
    entryDate: pv.pv_date,
    journalType: 'PV',
    description: `ใบสำคัญจ่าย ${pv.pv_number} (${pv.payee_name})`,
    sourceType: 'payment_voucher',
    sourceId: pv.id,
    lines,
    user
  });
}

function autoPostPettyCashVoucher(pcvId, user = null) {
  voidSourceJournals('petty_cash_voucher', pcvId);
  const pcv = db.prepare(`SELECT * FROM petty_cash_vouchers WHERE id = ?`).get(pcvId);
  if (!pcv || pcv.status === 'ยกเลิก') return null;
  const amt = round2(pcv.amount || 0);
  const vat = round2(pcv.vat_amount || 0);
  if (amt <= 0) return null;

  const lines =
    pcv.voucher_type === 'replenish'
      ? [
          { account_code: '11102', description: `เบิกชดเชยเงินสดย่อย ${pcv.voucher_no}`, debit: amt, credit: 0 },
          { account_code: '11120', description: `โอนเติมเงินสดย่อย ${pcv.voucher_no}`, debit: 0, credit: amt }
        ]
      : [
          { account_code: '53990', description: `จ่ายเงินสดย่อย ${pcv.voucher_no}: ${pcv.description}`, debit: round2(amt - vat), credit: 0 },
          ...(vat > 0 ? [{ account_code: '17101', description: `ภาษีซื้อเงินสดย่อย ${pcv.voucher_no}`, debit: vat, credit: 0 }] : []),
          { account_code: '11102', description: `ตัดเงินสดย่อย ${pcv.voucher_no}`, debit: 0, credit: amt }
        ];

  return postJournalEntry({
    entryDate: pcv.voucher_date,
    journalType: pcv.voucher_type === 'replenish' ? 'JV' : 'PV',
    description: `${pcv.voucher_type === 'replenish' ? 'เบิกชดเชยเงินสดย่อย' : 'จ่ายเงินสดย่อย'} ${pcv.voucher_no}`,
    sourceType: 'petty_cash_voucher',
    sourceId: pcv.id,
    lines,
    user
  });
}

function autoPostCashAdvance(caId, stage, user = null) {
  const ca = db.prepare(`SELECT * FROM cash_advances WHERE id = ?`).get(caId);
  if (!ca) return null;
  if (stage === 'disburse') {
    voidSourceJournals('cash_advance_disburse', caId);
    const reqAmt = round2(ca.amount_requested || 0);
    if (reqAmt <= 0) return null;
    return postJournalEntry({
      entryDate: (ca.disbursed_at || ca.advance_date || '').slice(0, 10),
      journalType: 'PV',
      description: `จ่ายเงินทดรองหน้างาน ${ca.advance_no} (${ca.requester_name})`,
      sourceType: 'cash_advance_disburse',
      sourceId: ca.id,
      lines: [
        { account_code: '11320', description: `ลูกหนี้เงินทดรอง ${ca.advance_no} - ${ca.requester_name}`, debit: reqAmt, credit: 0 },
        { account_code: '11120', description: `โอนจ่ายเงินทดรอง ${ca.advance_no}`, debit: 0, credit: reqAmt }
      ],
      user
    });
  }
  if (stage === 'clear') {
    voidSourceJournals('cash_advance_clear', caId);
    const reqAmt = round2(ca.amount_requested || 0);
    const cleared = round2(ca.amount_cleared || 0);
    const returned = round2(ca.amount_returned || 0);
    const lines = [];
    if (cleared > 0) {
      lines.push({ account_code: '51111', description: `เคลียร์ค่าใช้จ่ายหน้างาน ${ca.advance_no} (${ca.requester_name})`, debit: cleared, credit: 0 });
    }
    if (returned > 0) {
      lines.push({ account_code: '11120', description: `รับคืนเงินทดรองเหลือจ่าย ${ca.advance_no}`, debit: returned, credit: 0 });
    }
    if (reqAmt > 0) {
      lines.push({ account_code: '11320', description: `ล้างลูกหนี้เงินทดรอง ${ca.advance_no}`, debit: 0, credit: reqAmt });
    }
    const extraReimburse = round2(cleared + returned - reqAmt);
    if (extraReimburse > 0.01) {
      lines.push({ account_code: '11120', description: `จ่ายชดเชยส่วนเกินเงินทดรอง ${ca.advance_no}`, debit: 0, credit: extraReimburse });
    }
    if (lines.length === 0) return null;
    return postJournalEntry({
      entryDate: (ca.cleared_at || ca.advance_date || '').slice(0, 10),
      journalType: 'JV',
      description: `เคลียร์เงินทดรองหน้างาน ${ca.advance_no} (${ca.requester_name})`,
      sourceType: 'cash_advance_clear',
      sourceId: ca.id,
      lines,
      user
    });
  }
  return null;
}

module.exports = {
  round2,
  assertPeriodOpen,
  postJournalEntry,
  voidSourceJournals,
  autoPostSaleDocument,
  autoPostSalePayment,
  autoPostPurchaseDocument,
  autoPostPurchasePayment,
  autoPostDeliveryCogs,
  autoPostPaymentVoucher,
  autoPostPettyCashVoucher,
  autoPostCashAdvance
};
