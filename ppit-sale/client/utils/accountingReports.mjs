const round = n => Math.round(n * 100) / 100;
const sum = (rows, key) => round(rows.reduce((a,r) => a + Number(r[key] || 0),0));
const before = date => new Date(Date.parse(date) - 86400000).toISOString().slice(0,10);
export const vouchers = ['JV','AJV','RJV','CJV'];
export const singleAssets = ['FA','FA-CARD','FA-TRF','FA-BOR','FA-REP','FA-DIS','FA-LBL'];
export const monthly = ['FA-DEP','FA-DEP-Y','CLOSE'];
export const sourcePath = q => '/api/accounting/print/source?' + new URLSearchParams(q);
export function totalsRow(report, end, label) {
  return report.headers.map((_,i) => i === 0 ? label : report.totals.includes(i)
    ? report.rows.slice(0,end).reduce((sum,r) => sum + Math.round(Number(r[i])*100),0)/100 : '');
}

export function excelRows({ template, company, report, fields, caption }) {
  return [[template.header_title_th || template.template_name], [company.company_name || 'PPIT Sale'],
    [caption], [report.note || ''], report.headers, ...report.rows,
    ...(report.totals.length ? [totalsRow(report,report.rows.length,'รวม')] : []), ...fields];
}

export function table(headers, rows, totals = [], note = '') {
  return { headers: headers ? headers.split('|') : [], rows: rows.map(row => row.map(v => v ?? '')), totals, note };
}
export async function buildReport(api, form, q, choices = []) {
  const { type:t, month, from, to, item, account, input, compareFrom, compareTo } = q;
  const get = path => api('/api/accounting/' + path);
  const range = (a,b) => new URLSearchParams({date_from:a,date_to:b});
  const dates = range(from,to);
  const source = async () => (await api(sourcePath({ type:t, month,
    from:monthly.includes(t) || t==='WHT-IN' ? month+'-01' : from,
    to:monthly.includes(t) || t==='WHT-IN' ? month+'-01' : to }))).data;
  const tb = async (a,b) => (await get('trial-balance?' + range(a,b))).data;
  const ledger = async (code = '') => (await get('gl?' + dates + '&account_code=' + encodeURIComponent(code))).data;
  const balances = async day => get('balance-sheet?as_of=' + day);
  const pnl = (a,b) => get('pnl?' + range(a,b));
  const pairs = rows => table('รายการ|จำนวนเงิน (บาท)',rows);
  if (t === 'COA') return table('รหัส|ชื่อบัญชี|หมวด|ด้านปกติ|บัญชีแม่|สถานะ',
    (await get('accounts')).data.map(r => [r.code,r.name,r.account_type,r.normal_side,r.parent_code,r.is_active?'ใช้งาน':'ปิด']));
  if (['COA-REQ','COA-EDIT','FS-NOTE'].includes(t)) return table('',[]);
  if (form.group === 'assets') {
    if (monthly.includes(t)) return table('รหัส|สินทรัพย์|งวด|เลขที่บัญชีรายวัน|ค่าเสื่อมราคา',
      (await source()).map(r => [r.asset_code,r.name,r.period_key,r.entry_no,r.amount]),[4]);
    if (singleAssets.includes(t)) {
      const a = choices.find(r => String(r.id) === item);
      if (!a) throw Error('กรุณาเลือกสินทรัพย์');
      return { ...table('รายการ|รายละเอียด',[
        ['รหัสสินทรัพย์',a.asset_code],['ชื่อ',a.name],['ประเภท',a.category],['Serial No.',a.serial_no],
        ['สถานที่',a.location],['วันที่ซื้อ',a.purchase_date],['ราคาทุน',a.purchase_cost],
        ['มูลค่าซาก',a.salvage_value],['อายุใช้งาน (ปี)',String(a.useful_life_years)],
        ['ค่าเสื่อมสะสม',a.accumulated_depreciation],['มูลค่าสุทธิ',a.net_book_value],['สถานะ',a.status]
      ]), code:a.asset_code, name:a.name };
    }
    const list = (await api('/api/finance/assets')).data;
    if (t === 'FA-CHK') return table('รหัส|สินทรัพย์|Serial No.|สถานที่|พบ / ไม่พบ|สภาพ|หมายเหตุ',
      list.map(a => [a.asset_code,a.name,a.serial_no,a.location,'','','']));
    return table('รหัส|ชื่อ|ซื้อเมื่อ|สถานที่|ราคาทุน|ค่าเสื่อมสะสม|มูลค่าสุทธิ|สถานะ',
      list.map(a => [a.asset_code,a.name,a.purchase_date,a.location,a.purchase_cost,a.accumulated_depreciation,a.net_book_value,a.status]),[4,5,6]);
  }
  if (form.group === 'tax') {
    if (t === 'WHT-IN') return table('วันที่|เอกสาร|ผู้จ่าย|เลขผู้เสียภาษี|อ้างอิง|รับเงิน|ถูกหัก',
      (await source()).map(r => [r.payment_date,r.doc_number,r.customer_name,r.customer_tax_id,r.reference_no,r.amount,r.wht_deducted]),[5,6]);
    if (t.startsWith('PND') || t === 'WHT-OUT' || t === 'WHT50') {
      const { rows } = await api('/api/tax/wht-report?period=' + month);
      const list = rows.filter(r => !t.startsWith('PND') || r.wht_form_type === t.split('-')[0]);
      if (t === 'WHT50') {
        const doc = rows.find(r => String(r.id) === item);
        if (!doc) throw Error('กรุณาเลือกรายการหักภาษี');
        return { ...table('รายการ|รายละเอียด',[['ผู้รับเงิน',doc.vendor_name],['เลขผู้เสียภาษี',doc.vendor_tax_id],
          ['เลขที่',doc.wht_cert_no || doc.doc_number],['ฐาน',doc.price_before_vat],['ภาษีที่หัก',doc.wht_amount]]),doc };
      }
      if (['PND3','PND53'].includes(t)) return pairs([['จำนวนรายการ',String(list.length)],
        ['ฐานเงินได้',sum(list,'price_before_vat')],['ภาษีหัก ณ ที่จ่าย',sum(list,'wht_amount')]]);
      return table('วันที่|เลขที่|แบบ|ผู้รับเงิน|เลขประจำตัว|ประเภทเงินได้|ฐาน|อัตรา %|ภาษี',
        list.map(r => [r.payment_date || r.doc_date,r.wht_cert_no || r.doc_number,r.wht_form_type,r.vendor_name,r.vendor_tax_id,
          r.wht_income_type,r.price_before_vat,r.wht_rate,r.wht_amount]),[6,8]);
    }
    const { sales_vat:s, purchase_vat:p, pp30:v } = await api('/api/tax/vat-report?period=' + month);
    if (t === 'VAT-S') return table('วันที่|เลขที่|ลูกค้า|เลขประจำตัว|สาขา|ฐาน|ภาษี|รวม',
      s.map(r => [r.doc_date,r.doc_number,r.customer_name,r.customer_tax_id,r.customer_branch,r.signed_base,r.signed_vat,r.signed_total]),[5,6,7]);
    if (t === 'VAT-P') return table('วันที่|เลขที่|ผู้ขาย|เลขประจำตัว|สาขา|ฐาน|ภาษี',
      p.map(r => [r.tax_invoice_date || r.doc_date,r.tax_invoice_no || r.doc_number,r.vendor_name,r.vendor_tax_id,r.vendor_branch,r.price_before_vat,r.vat_amount]),[5,6]);
    if (t === 'VAT-REC') {
      if (!account || !input || input === account) throw Error('เลือกบัญชีภาษีขายและภาษีซื้อคนละบัญชี');
      const lines = await tb(month + '-01',before(new Date(Date.UTC(+month.slice(0,4),+month.slice(5),1)).toISOString()));
      const net = code => sum(lines.filter(r => r.code === code),'debit_sum') - sum(lines.filter(r => r.code === code),'credit_sum');
      return table('ประเภท|บัญชี|รายงานภาษี|ยอดเคลื่อนไหว GL|ผลต่าง',[
        ['ขาย',account,v.output_vat,round(-net(account)),round(v.output_vat+net(account))],
        ['ซื้อ',input,v.input_vat,round(net(input)),round(v.input_vat-net(input))]]);
    }
    const rows = [['ยอดขาย',v.sales_base],['ภาษีขาย',v.output_vat],['ยอดซื้อ',v.purchase_base],
      ['ภาษีซื้อ',v.input_vat],['ภาษีสุทธิที่ต้องชำระ',v.net_vat_payable],['เครดิตภาษีส่วนเกิน',v.excess_vat_credit]];
    if (t === 'TAX-PAY') {
      const w = (await api('/api/tax/wht-report?period=' + month)).rows;
      for (const kind of ['PND3','PND53']) rows.push([kind,sum(w.filter(r => r.wht_form_type === kind),'wht_amount')]);
    }
    return pairs(rows);
  }
  if (vouchers.includes(t)) {
    if (!item) throw Error('กรุณาเลือกใบสำคัญที่บันทึกแล้ว');
    const { data:d } = await get('journals/' + item);
    if (d.status !== 'posted') throw Error('รายการไม่ได้ลงบัญชี');
    return table('บัญชี|ชื่อบัญชี|รายละเอียด|เดบิต|เครดิต',d.lines.map(l => [l.account_code,l.account_name || l.account_code,l.description,l.debit,l.credit]),[3,4],
      [d.entry_date,d.entry_no,d.description,d.contract_no].filter(Boolean).join(' • '));
  }
  if (t === 'CLOSE') {
    const [period] = await source();
    return table('งวด|สถานะ|เวลาปิด',[[month,period?.is_closed?'ปิดแล้ว':'เปิด',period?.closed_at]]);
  }
  if (form.group === 'journals') {
    const kind = {GJ:'JV',SJ:'SJ',PJ:'PJ',CRJ:'RV',CPJ:'PV'}[t];
    if (t === 'GL-REC' && !account) throw Error('กรุณาเลือกบัญชี');
    const lines = (await ledger(kind?'':account)).filter(l => !kind || l.journal_type === kind);
    if (t === 'GL-REC') {
      const opening = (await tb('',before(from))).find(r => r.code === account);
      const start = (opening?.debit_sum || 0) - (opening?.credit_sum || 0);
      const dr = sum(lines,'debit'), cr = sum(lines,'credit');
      return table('บัญชี|ต้นงวด (Dr−Cr)|เดบิต|เครดิต|ปลายงวด (Dr−Cr)',[[account,round(start),dr,cr,round(start+dr-cr)]]);
    }
    if (t === 'GL') lines.sort((a,b) => a.account_code.localeCompare(b.account_code));
    return table('วันที่|เลขที่|รหัส|ชื่อบัญชี|รายละเอียด|สัญญา|เดบิต|เครดิต',
      lines.map(l => [l.entry_date,l.entry_no,l.account_code,l.account_name,l.description || l.entry_desc,l.contract_no,l.debit,l.credit]),[6,7]);
  }
  if (['OB','TB','TB-ADJ'].includes(t)) {
    const open = await tb('',before(from));
    if (t === 'OB') return table('รหัส|บัญชี|เดบิต|เครดิต',open.map(r => [r.code,r.name,r.balance_debit,r.balance_credit]),[2,3]);
    const period = await tb(from,to);
    const index = new Map(open.map(r => [r.code,r]));
    const movement = new Map(period.map(r => [r.code,r]));
    const codes = [...new Set([...index.keys(),...movement.keys()])].sort();
    return table('รหัส|ชื่อบัญชี|ยกมา Dr|ยกมา Cr|เดบิต|เครดิต|คงเหลือ Dr|คงเหลือ Cr',codes.map(code => {
      const a = index.get(code), b = movement.get(code);
      const dr = a?.balance_debit || 0, cr = a?.balance_credit || 0;
      const x = b?.debit_sum || 0, y = b?.credit_sum || 0;
      const net = round(dr-cr+x-y);
      return [code,(a || b).name,dr,cr,x,y,Math.max(net,0),Math.max(-net,0)];
    }),[2,3,4,5,6,7],t === 'TB-ADJ'?'รวมเฉพาะรายการที่ลงบัญชีแล้ว โปรดตรวจสอบการลงรายการปรับปรุงก่อนใช้':'รวมรายการที่ลงบัญชีแล้ว รวมถึงรายการปรับปรุงที่ลงบัญชีในงวด');
  }
  if (t === 'PL-PROJ' && q.scope==='project') {
    const list = (await get('project-costing')).data.filter(r => !item || String(r.project_id) === item);
    if (list.some(r => r.total_actual_cost == null)) throw Error('ไม่มีสิทธิ์ดูต้นทุนโครงการ');
    return table('โครงการ|สัญญา|รายได้|จัดซื้อ|เบิกคลัง|หน้างาน|ต้นทุนรวม|กำไรขั้นต้น|กำไร %|ประกันคงเหลือ',
      list.map(r => [r.project_code+' '+r.project_name,r.contract_no,r.billed_revenue,r.actual_purchase,r.actual_stock_issue,
        r.actual_field_expense,r.total_actual_cost,r.gross_profit,r.margin_percent,r.retention_balance]),[2,3,4,5,6,7,9],
      'ยอดสะสมตามรายงานต้นทุนโครงการ • เงินประกันแสดงแยกจากต้นทุน • รายละเอียดด้านล่างเป็นส่วนประกอบของต้นทุนรวม');
  }
  if (t === 'PL-PROJ') {
    const list = (await get('contract-pnl')).data.filter(r => !item || String(r.id) === item);
    return table('สัญญา|โครงการ|รายได้|ต้นทุนตรง|กำไร|กำไร %|เงินเข้า|เงินออก',
      list.map(r => [r.contract_no || r.ref_no,r.title,r.billed_revenue,r.direct_expense,r.net_profit,r.margin_percent,r.cash_in,r.cash_out]),[2,3,4,6,7],
      'ยอดสะสมตามรายงานรายสัญญา ไม่จำกัดช่วงเวลา');
  }
  if (t === 'CF') {
    const [accounts,open,lines] = await Promise.all([get('accounts'),tb('',before(from)),ledger()]);
    const cash = new Set(accounts.data.filter(a => ['cash','bank'].includes(a.sub_type)).map(a => a.code));
    if (!cash.size) throw Error('ยังไม่ได้กำหนดบัญชีประเภทเงินสดหรือธนาคาร');
    const start = open.filter(a => cash.has(a.code));
    const opening = round(sum(start,'debit_sum')-sum(start,'credit_sum'));
    const entries = new Map();
    for (const l of lines.filter(l => cash.has(l.account_code))) {
      const row = entries.get(l.entry_id) || [l.entry_date,l.entry_no,l.entry_desc,0];
      row[3] = round(row[3]+l.debit-l.credit);
      entries.set(l.entry_id,row);
    }
    const flows = [...entries.values()].filter(r => r[3]);
    return table('วันที่|เลขที่|รายละเอียด|เงินสดสุทธิ',[
      ['','','เงินสดต้นงวด',opening],...flows,['','','เงินสดปลายงวด',round(opening+sum(flows,3))]
    ],[],'กระแสเงินสดตามบัญชีเงินสดและธนาคาร หักรายการโอนภายในใบเดียวกันแล้ว');
  }
  if (t === 'EQ') {
    const [a,b] = await Promise.all([balances(before(from)),balances(to)]);
    const index = list => new Map(list.map(r => [r.code+' '+r.name,r.amount]));
    const start = index(a.equity), end = index(b.equity);
    return table('บัญชี|ต้นงวด|เปลี่ยนแปลงสุทธิ|ปลายงวด',[...new Set([...start.keys(),...end.keys()])].map(k =>
      [k,start.get(k)||0,round((end.get(k)||0)-(start.get(k)||0)),end.get(k)||0]),[1,2,3]);
  }
  const profit = p => [['รายได้',p.total_revenue],['ต้นทุนขาย',p.total_cogs],['กำไรขั้นต้น',p.gross_profit],
    ['ค่าใช้จ่ายดำเนินงาน',p.total_opex],['กำไรสุทธิ',p.net_profit]];
  const position = b => [['สินทรัพย์',b.total_assets],['หนี้สิน',b.total_liabilities],['ส่วนของเจ้าของ',b.total_equity],
    ['รวมหนี้สินและส่วนของเจ้าของ',b.liabilities_plus_equity],['ผลต่าง',round(b.total_assets-b.liabilities_plus_equity)]];
  if (t === 'FS-SUM') return pairs([...profit((await pnl(from,to)).summary),...position((await balances(to)).totals)]);
  const isPL = t.startsWith('PL');
  const statement = async (a,b) => {
    const data = isPL ? await pnl(a,b) : await balances(b);
    const groups = isPL ? [data.revenues,data.cogs,data.opex] : [data.assets,data.liabilities,data.equity];
    return [...groups.flatMap(g => g.map(r => [r.code+' '+r.name,r.amount])),
      ...(isPL ? profit(data.summary) : position(data.totals))];
  };
  const rows = await statement(from,to);
  if (!t.endsWith('-COMP')) return pairs(rows);
  const current = new Map(rows), past = new Map(await statement(compareFrom,compareTo));
  return table('รายการ|งวดที่เลือก|งวดเปรียบเทียบ|เปลี่ยนแปลง',[...new Set([...current.keys(),...past.keys()])].map(k =>
    [k,current.get(k)||0,past.get(k)||0,round((current.get(k)||0)-(past.get(k)||0))]));
}
