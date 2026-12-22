const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const bcrypt = require('bcryptjs');
if (process.env.PPIT_TEST_ISOLATED !== '1') throw Error('Run via tests/run-isolated.js');
const { db } = require('../server/db');

test('Accounting print catalog, all report builders, copies and XLSX', async () => {
  const { buildReport, singleAssets, excelRows } = await import('../ppit-sale/client/utils/accountingReports.mjs');
  const username = 'print_suite';
  const password = require('node:crypto').randomUUID();
  db.prepare(`INSERT INTO users(username,password_hash,full_name,role,department,is_active,must_change_password)
    VALUES(?,?,'Test Print','admin','QA',1,0)`).run(username,bcrypt.hashSync(password,10));
  const headers = { 'Content-Type':'application/json' };
  async function api(path,body) {
    const response = await fetch(process.env.TEST_BASE_URL+path,{headers,method:body?'POST':'GET',body:JSON.stringify(body)});
    if (!response.ok) assert.fail(path+' '+await response.text());
    return path.endsWith('/excel') ? response.arrayBuffer() : response.json();
  }
  headers.Authorization = 'Bearer '+(await api('/api/auth/login',{username,password})).token;
  db.exec(`
    INSERT INTO chart_of_accounts(code,name,account_type,sub_type,normal_side) VALUES('TEST1','Cash','asset','cash','debit'),('TEST2','Sales','revenue','operating_rev','credit');
    INSERT INTO journal_entries(entry_no,entry_date,journal_type,total_debit,total_credit) VALUES('print-1','2026-01-02','SJ',52,52);
    INSERT INTO journal_lines(entry_id,account_code,debit,credit)
      SELECT id,'TEST1',52,0 FROM journal_entries WHERE entry_no='print-1';
    INSERT INTO journal_lines(entry_id,account_code,debit,credit)
      SELECT id,'TEST2',0,52 FROM journal_entries WHERE entry_no='print-1';
    INSERT INTO fixed_assets(asset_code,name,purchase_date) VALUES('FA-PRINT','Test','2026-01-01');
    INSERT INTO purchase_documents(doc_type,doc_number,doc_date,vendor_name,wht_form_type,wht_amount,status)
      VALUES('EXP','print-2','2026-01-01','Test','PND3',3,'ชำระแล้ว');
  `);
  const { forms,data } = await api('/api/erp/print-templates?active_only=1');
  assert.equal(new Set(forms.map(f=>f.id)).size,50);
  const liveCatalog = await api('/api/erp/print-templates');
  assert.equal(liveCatalog.forms.length,50);
  const { schema } = require('../ppit-sale/server/printLayout');
  assert.equal(schema.reportTypes.length,97);
  const reportLayout = { orientation:'portrait', titleSide:'left', fieldsAt:'top', density:'compact' };
  for (const type of schema.reportTypes) {
    const tpl = data.find(t => t.doc_type===type && t.is_default);
    const save = layout => fetch(process.env.TEST_BASE_URL+'/api/erp/print-templates/'+tpl.id,{
      method:'PUT', headers, body:JSON.stringify({ layout })
    });
    const layout = type==='JV'
      ? { version:1, blocks:schema.blocks.map(({id,slot})=>({id,slot})), tableWidth:100,
          tableAlign:'center', columns:[7,42,17,17,17], report:reportLayout }
      : { version:2, report:reportLayout };
    const saved = await save(layout);
    assert.equal(saved.status,200,type);
    assert.deepEqual((await saved.json()).data.layout,layout,type);
    if (type==='TB') assert.equal((await save({...layout,report:{...reportLayout,density:'invalid'}})).status,400);
    assert.equal((await save(null)).status,200,type);
  }
  assert.ok(liveCatalog.data.some(t => t.doc_type==='PL' && t.is_active));
  assert.deepEqual((await api('/api/accounting/print/records?type=PL')).data,[]);
  db.exec(`
    INSERT INTO partners(partner_code,name) VALUES ('PRINT-TEST','Partner');
    INSERT INTO projects(project_code,project_name,customer_partner_id) SELECT 'PR-01','Project',id FROM partners WHERE partner_code='PRINT-TEST';
    INSERT INTO project_retention_transactions(project_id,transaction_type,amount_satang,transaction_date) SELECT id,'withheld',13000,'2026-01-02' FROM projects WHERE project_code='PR-01';
    INSERT INTO goods_receipts(gr_number,gr_date) VALUES ('GR-T','2026-01-01');
    INSERT INTO products(product_code,name,track_stock,stock_qty,cost_price) VALUES ('A1','Item',1,3,12);
    INSERT INTO bank_accounts(bank_name,account_no) VALUES ('Test Bank','000012');
    INSERT INTO petty_cash_funds(fund_code,fund_name) VALUES ('TEST','Fund');
    INSERT INTO cash_advances(advance_no,advance_date,requester_name,purpose) VALUES ('A1','2026-01-01','Staff','Test');
    INSERT INTO delivery_orders(do_number,do_date,customer_name) VALUES ('D1','2026-01-01','Test');
    INSERT INTO sale_documents(doc_type,doc_number,doc_date,customer_name,status,balance_due)
      VALUES ('QT','Q1','2026-01-01','Test','อนุมัติ',0),('SO','S1','2026-01-01','Test','อนุมัติ',0),('IV','I1','2026-01-01','Test','อนุมัติ',100);
    INSERT INTO sale_document_items(doc_id,item_name,qty,line_total,cost_total) SELECT id,'Item',2,120,92 FROM sale_documents WHERE doc_number='Q1';
    INSERT INTO sale_payments(doc_id,payment_date,amount) SELECT id,'2026-01-02',5 FROM sale_documents WHERE doc_number='I1';
    INSERT INTO purchase_documents(doc_type,doc_number,doc_date,vendor_name,balance_due,status)
      VALUES ('PR','P1','2026-01-01','Test',0,'อนุมัติ'),('WO','W1','2026-01-01','Test',0,'อนุมัติ'),('EXP','E1','2026-01-01','Test',20,'อนุมัติ');
  `);
  const legacy=await import('../ppit-sale/client/utils/legacyOperations.mjs');
  const previews = [];
  async function verifyOutput(form,report) {
    const type=form.id;
    const template=data.find(t=>t.doc_type===type && t.is_default);
    const fields=form.fields.map(label=>[label,'']);
    const preview={type,template,report,fields,caption:'ทดสอบ',company:{company_name:'บริษัทตัวอย่าง'},landscape:report.headers.length>=7};
    const rows=excelRows(preview);
    const book=new ExcelJS.Workbook();
    await book.xlsx.load(await api('/api/accounting/print/excel',{type,rows}));
    const sheet=book.worksheets[0];
    assert.equal(sheet.name,type);
    assert.equal(sheet.getCell('A1').value,template.header_title_th,type);
    rows.forEach((row,i)=>row.forEach((value,j)=>assert.equal(sheet.getRow(i+1).getCell(j+1).value,value,type)));
    previews.push(preview);
  }
  const operations=liveCatalog.operations;
  assert.equal(new Set(operations.map(f=>f.id)).size,49);
  for (const f of operations) {
    assert.equal(data.filter(t=>t.doc_type===f.id && t.is_default).length,1,f.id);
    const path='/api/accounting/print/operations?type='+f.id;
    const options=await api(path+'&choices=1');
    const report=await api(path+'&from=2026-01-01&to=2026-01-31&item='+(options.data[0]?.id||''));
    await verifyOutput(f,report);
    assert.ok(report.headers.length,f.id);
    for (const row of report.rows) assert.equal(row.length,report.headers.length,f.id);
    if(legacy.supportsLegacy(f)) {
      const {data:choices}=await legacy.legacyOptions(api,f);
      const oldReport=await legacy.legacyReport(api,f,{from:'2026-01-01',to:'2026-01-31',item:String(choices[0]?.id||'')},choices);
      assert.equal(oldReport.headers.length,report.headers.length,f.id);
      for(const row of oldReport.rows) assert.equal(row.length,oldReport.headers.length,f.id);
    }
    if(f.id==='COST') assert.equal(report.rows[0].at(-1),28);
    if(f.id==='BOQ') assert.ok(!JSON.stringify(report).includes('92'));
    if(f.id==='STOCK-VAL') assert.equal(report.rows.find(r=>r[0]==='A1').at(-1),36);
  }
  db.prepare(`INSERT INTO users(username,password_hash,full_name,role,department,is_active,must_change_password)
    VALUES(?,?,'Print Reader','viewer','QA',1,0)`).run('print_viewer',bcrypt.hashSync(password,10));
  const viewer=(await api('/api/auth/login',{username:'print_viewer',password})).token;
  const view=(path,options={})=>fetch(process.env.TEST_BASE_URL+'/api/accounting/print/'+path,{
    ...options,headers:{...headers,Authorization:'Bearer '+viewer}
  });
  for (const type of ['COST','STOCK-VAL','BANK-BOOK','DASH']) {
    assert.equal((await view('operations?choices=1&type='+type)).status,403,type);
    assert.equal((await view('records?type='+type)).status,403,type);
  }
  assert.equal((await view('operations?choices=1&type=BOQ')).status,200);
  assert.equal((await view('excel',{method:'POST',body:JSON.stringify({type:'BOQ',rows:[['Test']]})})).status,403);
  const boq=await api('/api/accounting/print/operations?type=BOQ&from=2026-01-01&to=2026-01-31&item='+
    (await api('/api/accounting/print/operations?type=BOQ&choices=1')).data[0].id);
  const templateUrl=process.env.TEST_BASE_URL+'/api/erp/print-templates';
  const postTemplate=(method,body,id='',token=headers.Authorization)=>fetch(templateUrl+id,{
    method,headers:{...headers,Authorization:token},body:JSON.stringify(body)
  });
  assert.equal((await postTemplate('POST',{template_name:'Denied'},'','Bearer '+viewer)).status,403);
  for(const type of ['ERP-PAGE','PERIOD-PAGE','FS-PAGE','ENTRY-PAGE','CHEQUE-PAGE','WHT50']){
    const created=await postTemplate('POST',{doc_type:type,template_name:type,template_code:'CHECK-'+type,is_default:true});
    assert.equal(created.status,201);
    const tpl=(await created.json()).data;
    const active=async()=> (await api('/api/erp/print-templates?active_only=1&doc_type='+type)).data.filter(t=>t.doc_type===type);
    assert.equal((await active())[0].id,tpl.id);
    assert.equal((await postTemplate('PUT',{is_active:false},'/'+tpl.id)).status,200);
    const remaining=await active();
    assert.equal(remaining.filter(t=>t.is_default).length,type==='WHT50'?1:0);
    assert.equal((await postTemplate('DELETE',undefined,'/'+tpl.id)).status,200);
  }
  const copyBody={type:'BOQ',report:boq,template:data.find(t=>t.doc_type==='BOQ'),company:{},fields:[]};
  const saved=await api('/api/accounting/print/records',copyBody);
  assert.equal((await view('records/'+saved.id)).status,404);
  assert.equal((await view('records',{method:'POST',body:JSON.stringify(copyBody)})).status,403);
  const assets = (await api('/api/finance/assets')).data;
  const q = {from:'2026-01-01',to:'2026-01-31',month:'2026-01',compareFrom:'2025-01-01',compareTo:'2025-01-31',account:'TEST1',input:'TEST2'};
  const retention = await fetch(process.env.TEST_BASE_URL+'/api/accounting/reports/export/retention',{headers});
  assert.equal(retention.status,200);
  const retentionBook = new ExcelJS.Workbook();
  await retentionBook.xlsx.load(await retention.arrayBuffer());
  assert.equal(retentionBook.worksheets[0].name,'Retention');
  let trial;
  for (const form of forms) {
    const type=form.id;
    assert.equal(data.filter(r=>r.doc_type===type && r.is_default).length,1,type);
    const item = singleAssets.includes(type) ? assets.find(a=>a.asset_code==='FA-PRINT').id :
      type==='WHT50' ? db.prepare("SELECT id FROM purchase_documents WHERE doc_number='print-2'").get().id :
      type.endsWith('JV') ? db.prepare("SELECT id FROM journal_entries WHERE entry_no='print-1'").get().id : '';
    const report = await buildReport(api,form,{...q,type,item:String(item)},assets);
    for (const row of report.rows) {
      assert.equal(row.length,report.headers.length,type);
      assert.ok(row.every(v=>typeof v==='string'||Number.isFinite(v)),type);
    }
    await verifyOutput(form,report);
    if (type==='PL-PROJ') {
      const project = await buildReport(api,form,{...q,type,scope:'project'},[]);
      assert.equal(project.headers.length,10);
    }
    if (type==='TB') trial=report.rows;
    if (type==='TB-ADJ') {
      assert.deepEqual(report.rows,trial);
      assert.match(report.note,/ปรับปรุง/);
    }
    if (type==='TB') assert.equal(report.rows.find(row=>row[0]==='TEST1')[6],52);
    if (type==='CF') assert.equal(report.rows.at(-1)[3],52);
    if (type==='PND3') assert.equal(report.rows.at(-1)[1],3);
    if (type==='SJ') assert.equal(report.rows.length,2);
    if (type==='COA' || type==='PL') {
      const copy={type,report,fields:[],template:data.find(t=>t.doc_type===type),company:{},caption:'test'};
      const {id}=await api('/api/accounting/print/records',copy);
      assert.equal((await api('/api/accounting/print/records?type='+type)).data[0].id,id);
      assert.deepEqual((await api('/api/accounting/print/records/'+id)).data,copy);
      const book=new ExcelJS.Workbook();
      await book.xlsx.load(await api('/api/accounting/print/excel',{type,rows:[report.headers,...report.rows]}));
      assert.equal(book.worksheets[0].rowCount,report.rows.length+1);
    }
  }
  assert.equal(previews.length,99);
  if (process.env.PPIT_PRINT_BROWSER) await require('./printBrowser')(previews,data);
});
