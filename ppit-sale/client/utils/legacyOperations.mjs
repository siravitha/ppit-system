import { table } from './accountingReports.mjs';

// Read-only bridge for hosts still running the previous API. Never infer missing or truncated balances.
const references = {
  quote: 'sale/documents?doc_type=QT', order:'sale/documents?doc_type=SO',
  pr:'purchase/documents?doc_type=PR', work:'purchase/documents?doc_type=WO',
  expense:'purchase/documents?doc_type=EXP,AP', receipt:'inventory/receipts',
  advance:'finance/cash-advances',card:'inventory/stock?tracked_only=1',bank:'finance/bank-accounts',
  costing:'accounting/project-costing',petty:'finance/petty-cash/funds',delivery:'inventory/deliveries',
  receipts:'sale/documents?doc_type=IV,TX,BL'
};
export function supportsLegacy(form) {
  return !!references[form.source] || ['manual','stock','funds','advances','serial','cash','aging','dashboard','approval','retention','milestones'].includes(form.source);
}
async function list(api,path,cap) {
  const result = await api('/api/'+path);
  if (!Array.isArray(result.data) || result.pagination?.totalPages>1 || (cap && result.data.length>=cap))
    throw Error('เซิร์ฟเวอร์รุ่นเดิมอาจส่งข้อมูลไม่ครบ กรุณาอัปเดตก่อนพิมพ์');
  return result.data;
}
export async function legacyOptions(api,form) {
  if (form.source==='retention') {
    const a=await api('/api/accounting/ar-ap-aging');
    return {select:true,optional:form.id==='RET',data:a.retention.ar_receivable.map(r=>({id:r.project_id,label:r.project_code+' · '+r.project_name}))};
  }
  if (['AR-STMT','AP-STMT','COLLECTION'].includes(form.id)) {
    const ap=form.id==='AP-STMT';
    const options=await list(api,ap?'purchase/documents?doc_type=EXP,AP':'sale/documents?doc_type=IV,TX,BL');
    const partners = new Map();
    for (const r of options.filter(d=>d.balance_due>0.01 && !['ร่าง','ยกเลิก','ชำระแล้ว'].includes(d.status))) {
      const id=r.partner_id?'p'+r.partner_id:'d'+r.id;
      if (!partners.has(id)) partners.set(id,{id,label:r.customer_name || r.vendor_name,docs:[]});
      partners.get(id).docs.push(r.id);
    }
    return {select:true,optional:false,data:[...partners.values()]};
  }
  const path=references[form.source];
  const rows=path?await list(api,path):[];
  return {select:!!path,optional:form.source==='costing',data:rows.map(r=>({
    id:r.id ?? r.project_id,
    label:[r.doc_number || r.gr_number || r.advance_no || r.product_code || r.bank_name || r.project_code || r.fund_code || r.do_number,
      r.customer_name || r.vendor_name || r.requester_name || r.name || r.account_no || r.project_name || r.fund_name].filter(Boolean).join(' · ')
  }))};
}
export async function legacyReport(api,form,q,choices) {
  const {source,id}=form;
  const ref=choices.find(r=>String(r.id)===q.item)?.label || '';
  const item=encodeURIComponent(q.item);
  const range=d=>d>=q.from && d<=q.to;
  const make=(header,rows,totals=[],note='')=>table(header,rows,totals,[ref,note].filter(Boolean).join(' • '));
  const load=async path=>(await api('/api/'+path+'/'+item)).data;
  if (form.columns.length) {
    let rows=[];
    if (source==='pr') rows=(await load('purchase/documents')).items.map(r=>[r.item_name,r.qty]);
    if (source==='receipt') rows=(await load('inventory/receipts')).items.map(r=>id==='QC'?[r.item_name,r.qty_received]:[r.item_name,r.serial_numbers,'',r.unit]);
    if (source==='advance') {
      const a=(await list(api,'finance/cash-advances')).find(r=>String(r.id)===q.item);
      if (!a) throw Error('ไม่พบเงินทดรอง');
      return make(form.columns.join('|'),[form.columns.map(()=>'')],[],'เงินทดรอง '+a.amount_requested+' บาท • '+a.purpose);
    }
    return make(form.columns.join('|'),(rows.length?rows:[[]]).map(row=>form.columns.map((_,i)=>row[i]??'')));
  }
  if (source==='quote' || source==='order') {
    const d=await load('sale/documents');
    if (id==='COST') {
      if (d.items.some(r=>r.cost_total==null)) throw Error('ไม่พบข้อมูลต้นทุน');
      return make('รายการ|จำนวน|ราคาขายรวม|ต้นทุนรวม|ส่วนต่าง',d.items.map(r=>[r.item_name,r.qty,r.line_total,r.cost_total,Math.round((r.line_total-r.cost_total)*100)/100]),[2,3,4],'ใช้ภายใน • ก่อนส่วนลดท้ายบิลและภาษี');
    }
    if (id==='BOQ') return make('รหัส|รายการ|รายละเอียด|จำนวน|หน่วย|ราคา/หน่วย|รวม',d.items.map(r=>[r.sku,r.item_name,r.description,r.qty,r.unit,r.unit_price,r.line_total]),[6],'ก่อนส่วนลดท้ายบิลและภาษี');
    return make('รหัส|ขอบเขตตามสัญญา|จำนวน|หน่วย',d.items.map(r=>[r.sku,r.item_name,r.qty,r.unit]));
  }
  if (source==='work'||source==='expense'||source==='pr') {
    const d=await load('purchase/documents');
    if (source==='pr') return make('รหัส|สินค้า|รายละเอียด|จำนวน|หน่วย',d.items.map(r=>[r.sku,r.item_name,r.description,r.qty,r.unit]));
    return make('วันที่|เรื่อง|ยอดสุทธิ|จ่ายแล้ว|คงค้าง|กำหนดจ่าย|สถานะ',[[d.doc_date,d.subject,d.net_payable,d.paid_amount,d.balance_due,d.due_date,d.status]]);
  }
  if (source==='stock') {
    const data=await list(api,'inventory/stock?tracked_only=1');
    const value=id==='STOCK-VAL';
    if (value && data.some(r=>r.cost_price==null)) throw Error('ไม่พบราคาทุน');
    return make('รหัส|สินค้า|จุดเก็บ|หน่วย|คงเหลือ|'+(value?'ทุน/หน่วย|มูลค่า':id==='COUNT'?'นับจริง|ผลต่าง|หมายเหตุ':'ขั้นต่ำ'),
      data.map(r=>[r.product_code,r.name,r.warehouse_location,r.unit,r.stock_qty,...(value?[r.cost_price,Math.round(r.stock_qty*r.cost_price*100)/100]:id==='COUNT'?['','','']:[r.min_stock_qty])]),value?[6]:[]);
  }
  if (source==='card') return make('วันที่|ประเภท|อ้างอิง|รับ|จ่าย|คงเหลือ',
    (await list(api,'inventory/movements?limit=500&product_id='+item,500)).reverse().filter(r=>range(r.created_at.slice(0,10))).map(r=>[r.created_at,r.movement_type,r.ref_doc_no,Math.max(r.qty_change,0),Math.max(-r.qty_change,0),r.balance_after]),[3,4]);
  if (source==='serial') return make('รหัส|สินค้า|Serial No.|ใบส่งของ|สถานะ|ประกันถึง',
    (await list(api,'inventory/serials',500)).map(r=>[r.product_code,r.product_name,r.serial_no,r.do_number,r.status,r.warranty_expiry]));
  if (source==='bank') return make('วันที่|รายการ|อ้างอิง|เงินเข้า|เงินออก|ยอดธนาคาร|จับคู่|เอกสาร',
    (await list(api,'finance/bank-transactions?bank_account_id='+item,200)).reverse().filter(r=>range(r.tx_date)).map(r=>[r.tx_date,r.description,r.reference_no,r.deposit,r.withdrawal,r.balance,r.reconcile_status,r.matched_label]),[3,4]);
  if (source==='funds') return make('รหัส|กองเงิน|วงเงิน|คงเหลือ',(await list(api,'finance/petty-cash/funds')).filter(r=>r.is_active).map(r=>[r.fund_code,r.fund_name,r.limit_amount,r.current_balance]),[2,3]);
  if (source==='advances') return make('เลขที่|วันที่|ผู้เบิก|จ่าย|เคลียร์|คืน|ค้าง',(await list(api,'finance/cash-advances')).filter(r=>r.status==='จ่ายเงินแล้ว').map(r=>[r.advance_no,r.advance_date,r.requester_name,r.amount_requested,r.amount_cleared,r.amount_returned,Math.round((r.amount_requested-r.amount_cleared-r.amount_returned)*100)/100]),[3,4,5,6]);
  if (source==='petty') return make('วันที่|เลขที่|ผู้รับ|รายละเอียด|จำนวนเงิน',
    (await list(api,'finance/petty-cash/vouchers?fund_id='+item)).filter(r=>r.voucher_type==='expense' && r.status!=='ยกเลิก' && range(r.voucher_date))
      .map(r=>[r.voucher_date,r.voucher_no,r.payee_name,r.description,r.amount]),[4],'ตรวจสอบรายการที่เคยเบิกชดเชยก่อนเสนออนุมัติ');
  if (source==='delivery') return make('รหัส|สินค้า|Serial No.|ใบส่งของ|สถานะ|ประกันถึง',
    (await list(api,'inventory/serials',500)).filter(r=>String(r.do_id)===q.item).map(r=>[r.product_code,r.product_name,r.serial_no,r.do_number,r.status,r.warranty_expiry]));
  if (source==='receipts') return make('วันที่|วิธีรับ|อ้างอิง|รับเงิน|หักภาษี|หักประกัน',
    (await load('sale/documents')).payments.map(r=>[r.payment_date,r.payment_method,r.reference_no,r.amount,r.wht_deducted,r.retention_deducted]),[3,4,5],'รายการรับเงินทั้งหมดของเอกสารที่เลือก');
  if (source==='milestones') return make('โครงการ|งวด|งาน|กำหนด|มูลค่า|สถานะ',
    (await api('/api/accounting/reports/milestone-retention')).projects.map(r=>[r.project_code,r.milestone_no,r.title,r.due_date,r.planned_amount,r.status]),[4]);
  if (source==='retention') return make('โครงการ|หักไว้|คืนแล้ว|คงเหลือ',
    (await api('/api/accounting/ar-ap-aging')).retention.ar_receivable.filter(r=>!item || String(r.project_id)===item)
      .map(r=>[r.project_code,r.withheld,r.released,r.balance]),[1,2,3],'สรุปยอดสะสมรายโครงการ');
  if (source==='cash') {
    const accounts=(await list(api,'accounting/accounts')).filter(a=>a.sub_type==='cash');
    const codes=new Set(accounts.map(a=>a.code));
    return make('วันที่|เลขที่|รหัส|บัญชี|รายการ|รับ|จ่าย',(await list(api,'accounting/gl?date_from='+q.from+'&date_to='+q.to))
      .filter(r=>codes.has(r.account_code)).map(r=>[r.entry_date,r.entry_no,r.account_code,r.account_name,r.entry_desc,r.debit,r.credit]),[5,6]);
  }
  if (source==='dashboard' || source==='approval') {
    const sales=(await list(api,'sale/documents')).filter(r=>range(r.doc_date));
    if (source==='approval') return make('ประเภท|เลขที่|สถานะอนุมัติ|ผู้อนุมัติ|เวลา',
      [...sales,...(await list(api,'purchase/documents')).filter(r=>range(r.doc_date))]
        .map(r=>[r.doc_type,r.doc_number,r.approval_status,r.approved_by_name || r.approver_name,r.approved_at]),[],'สถานะล่าสุดตามวันที่เอกสาร');
    const grouped=new Map();
    for (const r of sales.filter(r=>!['ร่าง','ยกเลิก'].includes(r.status))) {
      const totals=grouped.get(r.doc_type)||[0,0,0,0];
      totals[0]++;
      ['price_before_vat','paid_amount','balance_due'].forEach((key,i)=>{totals[i+1]+=Math.round(r[key]*100);});
      grouped.set(r.doc_type,totals);
    }
    return make('ประเภท|จำนวนเอกสาร|ยอดก่อนภาษี|รับแล้ว|ยอดค้างปัจจุบัน',[...grouped].map(([k,[n,...amounts]])=>[k,String(n),...amounts.map(v=>v/100)]),[],'แยกตามประเภทเอกสาร');
  }
  if (source==='aging') {
    const a=await api('/api/accounting/ar-ap-aging'+(['AR-AGING','AP-AGING'].includes(id) ? '?as_of='+encodeURIComponent(q.to) : ''));
    if (id==='CASH-FC') return make('ครบกำหนด|เลขที่|คู่ค้า|คาดรับ|คาดจ่าย',
      [...a.ar.rows.map(r=>[r.due_date,r.doc_number,r.customer_name,r.balance_due,0]),...a.ap.rows.map(r=>[r.due_date,r.doc_number,r.vendor_name,0,r.balance_due])].filter(r=>range(r[0])).sort((x,y)=>x[0].localeCompare(y[0])),[3,4]);
    const ids=choices.find(r=>String(r.id)===q.item)?.docs;
    if (['AR-STMT','AP-STMT','COLLECTION'].includes(id) && !ids) throw Error('กรุณาเลือกคู่ค้า');
    return make('วันที่|เลขที่|คู่ค้า|ครบกำหนด|เกิน (วัน)|คงค้าง',(id.startsWith('AR') || id==='COLLECTION'?a.ar:a.ap).rows.filter(r=>!ids || ids.includes(r.id)).map(r=>[r.doc_date,r.doc_number,r.customer_name||r.vendor_name,r.due_date,String(r.days_overdue),r.balance_due]),[5]);
  }
  if (source==='costing') {
    const data=(await list(api,'accounting/project-costing')).filter(r=>!item||String(r.project_id)===item);
    if (data.some(r=>r.total_actual_cost==null)) throw Error('ไม่มีสิทธิ์ดูต้นทุน');
    return id==='PROJ-BUD'?make('โครงการ|งบประมาณ|ต้นทุนจริง|งบคงเหลือ',data.map(r=>[r.project_name,r.total_budget,r.total_actual_cost,r.budget_variance]),[1,2,3]):
      make('โครงการ|รายได้|ซื้อ|คลัง|หน้างาน|ต้นทุน|กำไรขั้นต้น',data.map(r=>[r.project_name,r.billed_revenue,r.actual_purchase,r.actual_stock_issue,r.actual_field_expense,r.total_actual_cost,r.gross_profit]),[1,2,3,4,5,6]);
  }
  throw Error('เอกสารนี้ต้องใช้เซิร์ฟเวอร์รุ่นล่าสุด');
}
