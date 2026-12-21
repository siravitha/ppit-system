// Opt-in audit. Run only through tests/run-isolated.js --split-workspaces.
// The original twelve cases cover the audit findings for r29. Additional checks follow.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const { PPIT_TEST_ISOLATED, PPIT_DATA_DIR, PPIT_WORKSPACE_DB_DIR, TEST_BASE_URL } = process.env;
assert.equal(PPIT_TEST_ISOLATED, '1', 'Use tests/run-isolated.js --split-workspaces');
assert.match(TEST_BASE_URL, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(path.dirname(fs.realpathSync.native(PPIT_DATA_DIR)), fs.realpathSync.native(os.tmpdir()));
assert.match(path.basename(PPIT_DATA_DIR), /^ppit-doc-test-[a-zA-Z0-9]+$/);
assert.equal(fs.realpathSync.native(PPIT_WORKSPACE_DB_DIR), path.join(fs.realpathSync.native(PPIT_DATA_DIR), 'workspaces'));

const { db } = require('../server/db');
const bcrypt = require('bcryptjs');
const date = '2026-12-12';
const item = { item_name: 'QA', unit_price: 100, qty: 1 };
const docs = '/sale/documents';
let token;

async function call(route, body, method = body ? 'POST' : 'GET', expectSuccess = true) {
  const multipart = body instanceof FormData;
  const response = await fetch(TEST_BASE_URL + '/api' + route, {
    method, redirect: 'error',
    headers: { ...(multipart ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: multipart ? body : JSON.stringify(body)
  });
  const result = await response.json();
  if (expectSuccess) assert.ok(response.ok, route + ' HTTP ' + response.status + ' ' + (result.error || ''));
  return { http: response.status, result };
}

before(async () => {
  const username = randomUUID();
  const password = randomUUID();
  db.prepare("INSERT INTO users (username,password_hash,full_name,role,department,is_active,must_change_password) VALUES (?,?,'QA','admin','QA',1,0)")
    .run(username, bcrypt.hashSync(password, 10));
  token = (await call('/auth/login', { username, password })).result.token;
  assert.ok(token);
});

const make = async (doc_type, extra = {}) => (await call(docs, {
  doc_type, customer_name: 'QA', doc_date: date, vat_mode: 'none', items: [item], ...extra
})).result.data;
const convert = async (doc, target_type) => (await call(docs + '/' + doc.id + '/convert', { target_type, doc_date: date })).result.data;
const pay = async doc => (await call(docs + '/' + doc.id + '/payments', {
  amount: doc.balance_due, payment_date: date, create_receipt: true
})).result.receipt;
const read = doc => db.prepare('SELECT * FROM sale_documents WHERE id=?').get(doc.id);
const cancel = doc => call(docs + '/' + doc.id + '/void', { reason_text: 'QA' });
const ar = async () => (await call('/sale/dashboard')).result.kpis.ar_balance;
async function quote(extra) {
  const q = await make('QT', extra);
  await call(docs + '/' + q.id + '/request-approval', {});
  await call(docs + '/' + q.id + '/approve', {});
  return q;
}

test('IV to TX to receipt clears the original receivable on the dashboard', async () => {
  const initial = await ar();
  const iv = await make('IV');
  const tx = await convert(iv, 'TX');
  await pay(tx);
  assert.equal(await ar(), initial);
});

test('a settled TX cannot be collected again against the IV', async () => {
  const iv = await make('IV');
  await pay(await convert(iv, 'TX'));
  const retry = await call(docs + '/' + iv.id + '/payments', { amount: 100, payment_date: date }, 'POST', false);
  assert.ok([400, 409].includes(retry.http), 'Second payment returned HTTP ' + retry.http);
});

test('a receipt draft cannot be used for a different customer', async () => {
  const a = await make('TX');
  const b = await make('TX', { customer_name: 'QB' });
  const draft = await convert(a, 'RC');
  await call(docs + '/' + b.id + '/payments', {
    amount: 100, payment_date: date, create_receipt: true, draft_receipt_id: draft.id
  }, 'POST', false);
  assert.equal(read(draft).paid_amount, 0);
});

test('voiding one combined receipt restores both TX balances', async () => {
  const bills = [await make('TX'), await make('TX')];
  const { result } = await call('/sale/payments/batch', {
    allocations: bills.map(b => ({ doc_id: b.id, amount: 100 })), payment_date: date, create_receipt: true
  });
  assert.deepEqual(bills.map(b => read(b).balance_due), [0, 0]);
  await cancel(result.receipt);
  assert.deepEqual(bills.map(b => read(b).balance_due), [100, 100]);
});

test('voiding a receipt reopens the linked schedule', async () => {
  const q = await quote({ schedules: [{ title: 'QA', amount: 100, percent: 100, due_date: date }] });
  const schedule = () => db.prepare('SELECT * FROM sale_document_schedules WHERE doc_id=?').get(q.id);
  const url = docs + '/' + q.id + '/schedules/' + schedule().id + '/bill';
  const tx = (await call(url, { target_type: 'TX', doc_date: date })).result.data;
  const receipt = await pay(tx);
  assert.equal(schedule().status, 'paid');
  await cancel(receipt);
  assert.equal(read(tx).balance_due, 100);
  assert.equal(schedule().status, 'billed');
});

test('retention after release agrees with the SO workspace', async () => {
  const so = await convert(await quote({ retention_rate: 5 }), 'SO');
  const root = '/sale/orders/' + so.id;
  await call(root + '/ensure-project', {});
  await convert(so, 'IV');
  await call(root + '/retention-release', { transaction_date: date, amount: 2 });
  const balance = (await call(root + '/workspace')).result.retention_summary.balance;
  assert.equal(balance, 3);
  assert.equal((await call('/sale/periodic-report?as_of=2026-12-31')).result.position.retention_ar, balance);
});

test('later payment preserves the previous month-end receivable', async () => {
  const month = async () => (await call('/sale/periodic-report?as_of=2025-11-30')).result.position.ar_balance;
  const iv = await make('IV', { doc_date: '2025-11-20' });
  const outstanding = await month();
  await pay(iv);
  assert.equal(await month(), outstanding);
});

test('edit and void a direct TX restores the original stock', async () => {
  const p = (await call('/products', { name: 'QA', item_type: 'product', unit: 'pcs', track_stock: true, stock_qty: 10 })).result.data;
  const qty = () => db.prepare('SELECT stock_qty FROM products WHERE id=?').get(p.id).stock_qty;
  const lines = n => [{ ...item, product_id: p.id, qty: n }];
  assert.equal(qty(), 10);
  const tx = await make('TX', { items: lines(2) });
  assert.equal(qty(), 8);
  await call(docs + '/' + tx.id, { customer_name: 'QA', doc_date: date, vat_mode: 'none', items: lines(3) }, 'PUT');
  assert.equal(qty(), 7);
  assert.equal(warehouseTotal(p), 7);
  await cancel(tx);
  assert.equal(qty(), 10);
  assert.equal(warehouseTotal(p), 10);
});

for (const doc_type of ['RC', 'TX']) {
  test('Quick POS saves a cash sale as ' + doc_type, async () => {
    const { result } = await call('/sale/quick-cash-sale', { doc_type, doc_date: date, vat_mode: 'inclusive', items: [item] });
    assert.equal(result.data.balance_due, 0);
    assert.equal(result.data.paid_amount, 100);
  });
}

test('a balanced opening journal can be saved', async () => {
  const { result } = await call('/opening-balances/coa', {
    opening_date: date, lines: [{ account_code: '11101', debit: 100 }, { account_code: '31201', credit: 100 }]
  });
  assert.equal(result.data.total_debit, 100);
  assert.equal(result.data.total_credit, 100);
  const repeat = await call('/opening-balances/coa', {
    opening_date: date, lines: [{ account_code:'11101', debit:100 }, { account_code:'31201', credit:100 }]
  }, 'POST', false);
  assert.equal(repeat.http, 409);
});

test('FlowAccount imports an AR row for a new partner after preview', async () => {
  const ExcelJS = require('exceljs');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('AR');
  sheet.getCell('B5').value = 'ชื่อลูกค้า/เลขที่เอกสาร';
  sheet.getCell('K5').value = 'ยอดค้างรับคงเหลือ';
  sheet.getCell('B6').value = 'QA Flow';
  sheet.getRow(7).values = ['', 'QA-IV-001', new Date(date), new Date(date), 'QA', '', '', 100, '', 0, 100];
  const form = new FormData();
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  form.append('files', new Blob([await book.xlsx.writeBuffer()], { type }), 'QA.xlsx');
  const preview = await call('/sale/flowaccount/preview', form);
  assert.equal(preview.result.new_partners.length, 1);
  const imported = await call('/sale/flowaccount/import', form);
  assert.equal(imported.result.imported.ar_docs, 1);
  const snapshot = imported.result.safety_backup;
  assert.match(snapshot, /^pre-import_/);
  assert.ok((await call('/admin/backups')).result.backups.some(b => b.name === snapshot));
  const repeat = (await call('/sale/flowaccount/import', form)).result;
  assert.equal(repeat.imported.ar_docs, 0);
  assert.equal(repeat.imported.partners_created, 0);
  const row = () => db.prepare("SELECT id FROM sale_documents WHERE doc_number='QA-IV-001'").get();
  assert.ok(row());
  await call('/accounting/backfill', {});
  assert.equal(db.prepare("SELECT COUNT(*) n FROM journal_entries WHERE source_type='sale_document' AND source_id=?").get(row().id).n, 0);
  await call('/admin/restore-from/' + snapshot, { confirm: 'RESTORE' });
  assert.equal(row(), undefined);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sale_partners WHERE name='QA Flow'").get().n, 0);
});

test('partial TX payment is visible on IV, cannot be repeated, and can be reversed', async () => {
  const initial = await ar();
  const iv = await make('IV');
  const tx = await convert(iv, 'TX');
  const draft = await convert(tx, 'RC');
  const post = (bill, amount) => call(docs + '/' + bill.id + '/payments',
    { payment_date: date, amount, create_receipt: true }, 'POST', false);
  const part = await post(tx, 40);
  assert.equal(part.result.receipt.id, draft.id);
  assert.equal(await ar(), initial + 60);
  const invoice = async () => (await call(docs + '/' + iv.id)).result.data;
  assert.equal((await invoice()).balance_due, 60);
  assert.equal((await post(iv, 60)).http, 409);
  const batch = await call('/sale/payments/batch', {
    payment_date: date, create_receipt: true, allocations: [{ doc_id: iv.id, amount: 60 }]
  }, 'POST', false);
  assert.equal(batch.http, 409);
  const replies = await Promise.all([post(tx, 60), post(tx, 60)]);
  assert.deepEqual(replies.map(x => x.http).sort(), [201, 409]);
  assert.equal(await ar(), initial);
  assert.equal((await invoice()).balance_due, 0);
  await cancel(replies.find(x => x.http === 201).result.receipt);
  assert.equal((await invoice()).balance_due, 60);
  await cancel(draft);
  assert.equal((await invoice()).balance_due, 100);
});

test('consolidated billing protects all invoices until voided', async () => {
  const a = await make('IV');
  const b = await make('IV');
  const consolidate = () => call('/sale/billing-notes/consolidate', { doc_date: date, doc_ids: [a.id,b.id] }, 'POST', false);
  const note = await consolidate();
  assert.equal(note.http, 201);
  assert.equal((await consolidate()).http, 409);
  assert.equal((await call(docs + '/' + b.id + '/void', { reason_text: 'QA' }, 'POST', false)).http, 409);
  await cancel(note.result.data);
  await cancel(b);
});

const warehouseTotal = p => db.prepare('SELECT SUM(qty_on_hand) n FROM warehouse_stocks WHERE product_id=?').get(p.id).n;
const stocked = extra => call('/products', { name: 'QA Stock', item_type: 'product', track_stock: true, stock_qty: 5, cost_price: 20, ...extra }).then(r => r.result.data);

for (const doc_type of ['RC','TX']) {
  test('POS ' + doc_type + ' posts cash and COGS once and voids both with stock', async () => {
    const product = await stocked();
    const payload = { doc_type, doc_date: date, payment_method: 'เงินสด', vat_mode: 'none', items: [{ ...item, product_id: product.id, qty: 2 }] };
    const sale = (await call('/sale/quick-cash-sale', payload)).result.data;
    const payment = db.prepare('SELECT id FROM sale_payments WHERE doc_id=?').get(sale.id);
    const debits = code => db.prepare(`SELECT COALESCE(SUM(l.debit),0) n FROM journal_entries e JOIN journal_lines l ON l.entry_id=e.id
      WHERE e.status='posted' AND l.account_code=? AND ((e.source_type='sale_document' AND e.source_id=?) OR
      (e.source_type='sale_payment' AND e.source_id=?))`).get(code,sale.id,payment.id).n;
    assert.equal(warehouseTotal(product), 3);
    assert.equal(debits('11101'), 200);
    assert.equal(debits('51111'), 40);
    const count = () => db.prepare('SELECT COUNT(*) n FROM sale_documents').get().n;
    const before = count();
    assert.equal((await call('/sale/quick-cash-sale', { ...payload, items: [...payload.items, ...payload.items] }, 'POST', false)).http, 409);
    assert.equal(count(), before);
    assert.equal(warehouseTotal(product), 3);
    await cancel(sale);
    assert.equal(warehouseTotal(product), 5);
    assert.equal(debits('11101'), 0);
    assert.equal(debits('51111'), 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sale_payments WHERE doc_id=?').get(sale.id).n, 0);
  });
}

test('draft TX, delivery limits, QT conversion and reversal use one issue', async () => {
  const p = await stocked();
  const items = [{ ...item, product_id: p.id, qty: 2 }];
  const draft = await make('TX', {status: 'ร่าง', items});
  assert.equal(warehouseTotal(p), 5);
  await cancel(draft);
  const q = await quote({ items });
  const delivery = { sale_doc_id: q.id, do_date: date, customer_name: 'QA', items: [{...items[0], qty_delivered: 2}] };
  const route = '/inventory/deliveries';
  const d = (await call(route, delivery)).result.data;
  assert.equal((await call(route, delivery, 'POST', false)).http, 409);
  assert.equal((await call(docs + '/' + q.id + '/void', {reason_text:'QA'}, 'POST', false)).http, 409);
  const tx = await convert(q, 'TX');
  assert.equal(warehouseTotal(p), 3);
  await cancel(tx);
  assert.equal(warehouseTotal(p), 3);
  await call(route + '/' + d.id + '/void', {reason_text:'QA'});
  assert.equal(warehouseTotal(p), 5);
  const cash = await convert(q, 'RC');
  assert.equal(warehouseTotal(p), 3);
  await cancel(cash);
  assert.equal(warehouseTotal(p), 5);
});

test('source journal cannot be voided directly or duplicated by backfill', async () => {
  const iv = await make('IV');
  const posted = () => db.prepare("SELECT id FROM journal_entries WHERE source_type='sale_document' AND source_id=? AND status='posted'").all(iv.id);
  const original = posted();
  assert.equal(original.length, 1);
  assert.equal((await call('/accounting/journals/' + original[0].id + '/void', {}, 'POST', false)).http, 409);
  await call('/accounting/backfill', {});
  await call('/accounting/backfill', {});
  assert.deepEqual(posted(), original);
});

function bankRow(deposit, withdrawal = 0) {
  const account = db.prepare("INSERT INTO bank_accounts (bank_name,account_no) VALUES ('QA',?)").run(randomUUID());
  const row = db.prepare('INSERT INTO bank_transactions(bank_account_id,tx_date,deposit,withdrawal) VALUES (?,?,?,?)')
    .run(account.lastInsertRowid,date,deposit,withdrawal);
  return '/finance/bank-transactions/' + row.lastInsertRowid;
}

test('bank matching checks receipt amount, allocation, uniqueness and cancellation', async () => {
  const tx = await make('TX', { items:[{...item, unit_price:741.24}] });
  const receipt = await pay(tx);
  const target = {matched_type:'sale_receipt', matched_id: receipt.id};
  const payment = db.prepare('SELECT id FROM sale_payments WHERE doc_id=?').get(tx.id);
  const first = bankRow(741.24);
  const second = bankRow(741.24);
  const reject = async (path, body) => {
    const { http, result } = await call(path,body,'POST',false);
    assert.equal(http,409,path + ' ' + result.error);
  };
  await reject(first + '/match', {...target, matched_id:999999});
  await reject(bankRow(742) + '/match',target);
  await reject(first + '/match',{matched_type:'sale_payment', matched_id:payment.id});
  await call(first + '/match',target);
  await reject(second + '/match',target);
  await reject(docs + '/' + receipt.id + '/void',{reason_text:'QA'});
  await call(first + '/unmatch',{});
  await call(second + '/match',{reconcile_status:'ignored'});
  await call('/finance/bank-transactions/auto-match',{});
  await reject(docs + '/' + receipt.id + '/void',{reason_text:'QA'});
  await call(first + '/unmatch',{});
  await cancel(receipt);
});

test('partial PO receipt, EXP, PV and statement reverse in dependency order', async () => {
  const p = await stocked();
  const buy = '/purchase/documents';
  const grs = '/inventory/receipts';
  const pvs = '/purchase/payment-vouchers';
  const order = (await call(buy,{doc_type:'PO',doc_date:date,vendor_name:'QA',vat_mode:'none',items:[{...item,qty:3,product_id:p.id}]})).result.data;
  const request = qty => ({gr_date:date,purchase_doc_id:order.id,vendor_name:'QA',
    items:[{item_name:'QA',product_id:p.id,qty_received:qty,unit_cost:100}]});
  const gr = (await call(grs,request(2))).result.data;
  assert.equal((await call(grs,request(2),'POST',false)).http,409);
  assert.equal(warehouseTotal(p),7);
  assert.equal((await call(buy+'/'+order.id+'/convert',{target_type:'EXP',doc_date:date},'POST',false)).http,409);
  const expense = (await call(grs+'/'+gr.id+'/create-expense',{doc_date:date,vat_mode:'none'})).result.data;
  const billed = () => db.prepare('SELECT billed_amount FROM goods_receipts WHERE id=?').get(gr.id).billed_amount;
  assert.equal(billed(),200);
  assert.equal((await call(grs+'/'+gr.id+'/create-expense',{doc_date:date},'POST',false)).http,409);
  const pv = (await call(pvs,{pv_date:date,allocations:[{purchase_doc_id:expense.id,allocated_amount:expense.balance_due}]})).result.data;
  const bank = bankRow(0,pv.net_paid);
  await call('/finance/bank-transactions/auto-match',{});
  const reason = {reason_text:'QA'};
  assert.equal((await call(pvs+'/'+pv.id+'/void',reason,'POST',false)).http,409);
  await call(bank+'/unmatch',{});
  await call(pvs+'/'+pv.id+'/void',reason);
  assert.equal(db.prepare('SELECT balance_due FROM purchase_documents WHERE id=?').get(expense.id).balance_due,expense.balance_due);
  await call(buy+'/'+expense.id+'/void',reason);
  assert.equal(billed(),0);
  await call(grs+'/'+gr.id+'/void',reason);
  assert.equal(warehouseTotal(p),5);
});

test('partner contacts and Sale IDs survive quote, receipt and purchase conversion', async () => {
  const partners = '/sale/partners';
  const partner = (await call(partners,{name:'QA Partner',partner_role:'both'})).result.partner;
  const path = partners + '/' + partner.id;
  const contact = (await call(path+'/contacts',{full_name:'QA contact'})).result.data;
  assert.equal((await call(path)).result.contacts[0].contact_name,'QA contact');
  await call(path+'/contacts/'+contact.id,undefined,'DELETE');
  assert.equal((await call(path)).result.contacts.length,0);
  const q = await quote({sale_partner_id:partner.id,customer_name:partner.name});
  const iv = await convert(q,'IV');
  const tx = await convert(iv,'TX');
  const rc = await pay(tx);
  for (const d of [q, iv, tx, rc]) {
    assert.equal(read(d).sale_partner_id,partner.id);
    assert.equal(read(d).partner_id,null);
  }
  const detail = (await call(docs + '/' + iv.id)).result.data;
  assert.equal(detail.collection_tx_id,tx.id);
  assert.equal(detail.payments[0].receipt_doc_id,rc.id);
  const purchase = '/purchase/documents';
  const po = (await call(purchase,{doc_type:'PO',doc_date:date,sale_partner_id:partner.id,vendor_name:partner.name,items:[item]})).result.data;
  const bill = (await call(purchase+'/'+po.id+'/convert',{target_type:'EXP',doc_date:date})).result.data;
  assert.equal(bill.sale_partner_id,partner.id);
});
