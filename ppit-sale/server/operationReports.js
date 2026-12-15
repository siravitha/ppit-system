const round = n => Math.round(n*100)/100;
const selectors = {
  quote: "SELECT id,doc_number || ' · ' || customer_name label FROM sale_documents WHERE doc_type='QT'",
  order: "SELECT id,doc_number || ' · ' || customer_name label FROM sale_documents WHERE doc_type='SO'",
  delivery: "SELECT id,do_number || ' · ' || customer_name label FROM delivery_orders",
  receipt: "SELECT id,gr_number || ' · ' || vendor_name label FROM goods_receipts",
  pr: "SELECT id,doc_number || ' · ' || vendor_name label FROM purchase_documents WHERE doc_type='PR'",
  work: "SELECT id,doc_number || ' · ' || vendor_name label FROM purchase_documents WHERE doc_type='WO'",
  expense: "SELECT id,doc_number || ' · ' || vendor_name label FROM purchase_documents WHERE doc_type IN ('EXP','AP')",
  advance: "SELECT id,advance_no || ' · ' || requester_name label FROM cash_advances",
  bank: "SELECT id,bank_name || ' · ' || account_no label FROM bank_accounts",
  petty: "SELECT id,fund_code || ' · ' || fund_name label FROM petty_cash_funds",
  card: "SELECT id,product_code || ' · ' || name label FROM products WHERE track_stock=1",
  retention: "SELECT id,project_code || ' · ' || project_name label FROM projects",
  costing: "SELECT id,project_code || ' · ' || project_name label FROM projects",
  milestones: "SELECT id,project_code || ' · ' || project_name label FROM projects",
  receipts: "SELECT p.id,d.doc_number || ' · ' || d.customer_name || ' · ' || p.payment_date label FROM sale_payments p JOIN sale_documents d ON d.id=p.doc_id WHERE d.status!='ยกเลิก'"
};
module.exports = function operationReports(db, services, form, q) {
  const {source,id:t} = form;
  const {from,to,item=''} = q;
  const all = (sql,...args) => db.prepare(sql).all(...args);
  const rows = (sql,...args) => all(sql,...args).map(r=>Object.values(r));
  const optional = ['PROJ-COST','PROJ-BUD','RET','MILE'].includes(t);
  const single = ['AR-STMT','AP-STMT','COLLECTION'].includes(t);
  const ap = t.startsWith('AP-');
  const selector = single ? (ap
    ? "SELECT DISTINCT COALESCE('p'||partner_id,'d'||id) id,vendor_name label FROM purchase_documents WHERE doc_type IN ('EXP','AP') AND balance_due>0.01 AND status NOT IN ('ร่าง','ยกเลิก','ชำระแล้ว')"
    : "SELECT DISTINCT COALESCE('p'||partner_id,'d'||id) id,customer_name label FROM sale_documents WHERE doc_type IN ('IV','BL','TX') AND balance_due>0.01 AND status NOT IN ('ร่าง','ยกเลิก','ชำระแล้ว')")
    : selectors[source];
  if (q.choices==='1') return { optional,select:!!selector,data:selector ? all(selector+' ORDER BY 1 DESC') : [] };
  let ref='';
  if (selector && (!optional || item)) {
    const selected = db.prepare('SELECT * FROM ('+selector+') WHERE CAST(id AS TEXT)=?').get(String(item));
    if (!selected) return null;
    ref=selected.label;
  }
  function table(columns,data,totals=[],note='') {
    return { headers:columns?columns.split('|'):[], rows:data.map(row=>row.map(v=>v??'')), totals,
      note:[ref,note].filter(Boolean).join(' • ') };
  }
  if (source==='advance') {
    const a=db.prepare('SELECT amount_requested,purpose FROM cash_advances WHERE id=?').get(item);
    ref+=' • เงินทดรอง '+a.amount_requested+' บาท • '+a.purpose;
  }
  if (form.columns.length) {
    let data=[];
    if (t==='COMPARE') data=rows('SELECT item_name,qty FROM purchase_document_items WHERE doc_id=? ORDER BY line_no',item);
    if (t==='QC' || t==='RTV') data=rows(t==='QC'?
      'SELECT item_name,qty_received FROM goods_receipt_items WHERE gr_id=? ORDER BY line_no':
      "SELECT item_name,serial_numbers,'' qty,unit FROM goods_receipt_items WHERE gr_id=? ORDER BY line_no",item);
    return table(form.columns.join('|'),(data.length?data:[[]]).map(row=>form.columns.map((_,i)=>row[i]??'')));
  }
  switch (source) {
    case 'quote':
    case 'order': {
      const list=all('SELECT sku,item_name,description,qty,unit,unit_price,line_total,cost_total FROM sale_document_items WHERE doc_id=? ORDER BY line_no,id',item);
      if (t==='COST') return table('รายการ|จำนวน|ราคาขายรวม|ต้นทุนรวม|ส่วนต่าง',list.map(r=>[r.item_name,r.qty,r.line_total,r.cost_total,round(r.line_total-r.cost_total)]),[2,3,4],'ใช้ภายใน • ก่อนส่วนลดท้ายบิลและภาษี');
      if (t==='BOQ') return table('รหัส|รายการ|รายละเอียด|จำนวน|หน่วย|ราคา/หน่วย|รวม',list.map(r=>[r.sku,r.item_name,r.description,r.qty,r.unit,r.unit_price,r.line_total]),[6],'ก่อนส่วนลดท้ายบิลและภาษี');
      return table('รหัส|ขอบเขตตามสัญญา|จำนวน|หน่วย',list.map(r=>[r.sku,r.item_name,r.qty,r.unit]));
    }
    case 'delivery':
    case 'serial':
      return table('รหัส|สินค้า|Serial No.|ใบส่งของ|สถานะ|ประกันถึง',rows(`SELECT p.product_code,p.name,s.serial_no,s.do_number,s.status,s.warranty_expiry
        FROM product_serials s JOIN products p ON p.id=s.product_id ${source==='delivery'?'WHERE s.do_id=?':''} ORDER BY p.product_code,s.serial_no`,...(source==='delivery'?[item]:[])));
    case 'pr': return table('รหัส|สินค้า|รายละเอียด|จำนวน|หน่วย',rows('SELECT sku,item_name,description,qty,unit FROM purchase_document_items WHERE doc_id=? ORDER BY line_no',item));
    case 'stock': {
      const cols=t==='COUNT'?"'' counted,'' difference,'' remarks":t==='STOCK-VAL'?'cost_price,ROUND(stock_qty*cost_price,2) value':'min_stock_qty';
      return table('รหัส|สินค้า|จุดเก็บ|หน่วย|คงเหลือ|'+(t==='COUNT'?'นับจริง|ผลต่าง|หมายเหตุ':t==='STOCK-VAL'?'ทุน/หน่วย|มูลค่า':'ขั้นต่ำ'),
        rows('SELECT product_code,name,warehouse_location,unit,stock_qty,'+cols+' FROM products WHERE track_stock=1 ORDER BY product_code'),t==='STOCK-VAL'?[6]:[]);
    }
    case 'card': return table('วันที่|ประเภท|อ้างอิง|รับ|จ่าย|คงเหลือ',rows(`SELECT created_at,movement_type,ref_doc_no,MAX(qty_change,0) incoming,MAX(-qty_change,0) outgoing,balance_after
      FROM product_stock_movements WHERE product_id=? AND substr(created_at,1,10) BETWEEN ? AND ? ORDER BY created_at,id`,item,from,to),[3,4]);
    case 'work':
    case 'expense': return table('วันที่|เรื่อง|ยอดสุทธิ|จ่ายแล้ว|คงค้าง|กำหนดจ่าย|สถานะ',
      rows('SELECT doc_date,subject,net_payable,paid_amount,balance_due,due_date,status FROM purchase_documents WHERE id=?',item));
    case 'receipts': return table('วันที่|วิธีรับ|อ้างอิง|รับเงิน|หักภาษี|หักประกัน',rows('SELECT payment_date,payment_method,reference_no,amount,wht_deducted,retention_deducted FROM sale_payments WHERE id=?',item));
    case 'funds': return table('รหัส|กองเงิน|วงเงิน|คงเหลือ',rows('SELECT fund_code,fund_name,limit_amount,current_balance FROM petty_cash_funds WHERE is_active=1'),[2,3]);
    case 'petty': return table('วันที่|เลขที่|ผู้รับ|รายละเอียด|จำนวนเงิน',rows(`SELECT voucher_date,voucher_no,payee_name,description,amount FROM petty_cash_vouchers WHERE fund_id=? AND voucher_type='expense' AND status!='ยกเลิก' AND voucher_date BETWEEN ? AND ? ORDER BY voucher_date`,item,from,to),[4],'ตรวจสอบรายการที่เคยเบิกชดเชยก่อนเสนออนุมัติ');
    case 'advances': return table('เลขที่|วันที่|ผู้เบิก|จ่าย|เคลียร์|คืน|ค้าง',rows(`SELECT advance_no,advance_date,requester_name,amount_requested,amount_cleared,amount_returned,ROUND(amount_requested-amount_cleared-amount_returned,2) outstanding FROM cash_advances WHERE status='จ่ายเงินแล้ว' ORDER BY advance_date`),[3,4,5,6]);
    case 'bank': return table('วันที่|รายการ|อ้างอิง|เงินเข้า|เงินออก|ยอดธนาคาร|จับคู่|เอกสาร',rows(`SELECT tx_date,description,reference_no,deposit,withdrawal,balance,reconcile_status,matched_label FROM bank_transactions WHERE bank_account_id=? AND tx_date BETWEEN ? AND ? ORDER BY tx_date,id`,item,from,to),[3,4]);
    case 'cash': return table('วันที่|เลขที่|รหัส|บัญชี|รายการ|รับ|จ่าย',rows(`SELECT j.entry_date,j.entry_no,a.code,a.name,j.description,l.debit,l.credit FROM journal_lines l JOIN journal_entries j ON j.id=l.entry_id JOIN chart_of_accounts a ON a.code=l.account_code WHERE a.sub_type='cash' AND j.status='posted' AND j.entry_date BETWEEN ? AND ? ORDER BY j.entry_date,j.id,l.line_no`,from,to),[5,6]);
    case 'aging': {
      const aging=services.buildArApAgingData(to);
      if (t==='CASH-FC') {
        const list=[...aging.ar.rows.map(r=>[r.due_date,r.doc_number,r.customer_name,r.balance_due,0]),
          ...aging.ap.rows.map(r=>[r.due_date,r.doc_number,r.vendor_name,0,r.balance_due])];
        return table('ครบกำหนด|เลขที่|คู่ค้า|คาดรับ|คาดจ่าย',list.filter(r=>r[0]>=from && r[0]<=to).sort((a,b)=>a[0].localeCompare(b[0])),[3,4],'จากยอดค้างปัจจุบันที่ระบุวันครบกำหนด');
      }
      let list=ap?aging.ap.rows:aging.ar.rows;
      if (single) {
        const ids = new Set(all("SELECT id FROM "+(ap?'purchase_documents':'sale_documents')+" WHERE COALESCE('p'||partner_id,'d'||id)=?",item).map(r=>r.id));
        list=list.filter(r=>ids.has(r.id));
      }
      return table('วันที่|เลขที่|คู่ค้า|ครบกำหนด|เกิน (วัน)|คงค้าง',list.map(r=>[r.doc_date,r.doc_number,ap?r.vendor_name:r.customer_name,r.due_date,String(r.days_overdue),r.balance_due]),[5],'ยอดค้างปัจจุบัน คำนวณอายุ ณ '+to);
    }
    case 'dashboard': return table('ประเภท|จำนวนเอกสาร|ยอดก่อนภาษี|รับแล้ว|ยอดค้างปัจจุบัน',rows(`SELECT doc_type,CAST(COUNT(*) AS TEXT) n,SUM(price_before_vat) base,SUM(paid_amount) paid,SUM(balance_due) due FROM sale_documents WHERE status NOT IN ('ร่าง','ยกเลิก') AND doc_date BETWEEN ? AND ? GROUP BY doc_type`,from,to),[],'แสดงแยกประเภท ไม่รวมยอดเอกสารที่แปลงต่อกัน');
    case 'approval': return table('ประเภท|เลขที่|สถานะอนุมัติ|ผู้อนุมัติ|เวลา',rows(`SELECT d.doc_type,d.doc_number,d.approval_status,u.full_name,d.approved_at FROM sale_documents d LEFT JOIN users u ON u.id=d.approved_by_user_id WHERE d.doc_date BETWEEN ? AND ?
      UNION ALL SELECT d.doc_type,d.doc_number,d.approval_status,u.full_name,d.approved_at FROM purchase_documents d LEFT JOIN users u ON u.id=d.approved_by_user_id WHERE d.doc_date BETWEEN ? AND ?`,from,to,from,to),[],'สถานะล่าสุดตามวันที่เอกสาร');
    case 'costing': {
      const list=services.buildProjectCostingData(true).data.filter(r=>!item||String(r.project_id)===item);
      return t==='PROJ-BUD'?table('โครงการ|งบประมาณ|ต้นทุนจริง|งบคงเหลือ',list.map(r=>[r.project_name,r.total_budget,r.total_actual_cost,r.budget_variance]),[1,2,3]):
        table('โครงการ|รายได้|ซื้อ|คลัง|หน้างาน|ต้นทุน|กำไรขั้นต้น',list.map(r=>[r.project_name,r.billed_revenue,r.actual_purchase,r.actual_stock_issue,r.actual_field_expense,r.total_actual_cost,r.gross_profit]),[1,2,3,4,5,6]);
    }
    case 'milestones': return table('โครงการ|งวด|งาน|กำหนด|มูลค่า|สถานะ',rows(`SELECT p.project_code,m.milestone_no,m.title,m.due_date,m.planned_amount_satang/100.0 amount,m.status FROM project_milestones m JOIN projects p ON p.id=m.project_id WHERE (?='' OR p.id=?) ORDER BY p.project_code,m.milestone_no`,item,item),[4]);
    case 'retention': return table('โครงการ|วันที่|รายการ|จำนวนเงิน',rows(`SELECT p.project_code,r.transaction_date,r.transaction_type,r.amount_satang/100.0 amount FROM project_retention_transactions r JOIN projects p ON p.id=r.project_id WHERE (?='' OR p.id=?) ORDER BY p.project_code,r.transaction_date`,item,item),[3],'ยอดรับคืนแสดงเป็นค่าลบ');
    default: throw Error('Unknown report '+t);
  }
};
