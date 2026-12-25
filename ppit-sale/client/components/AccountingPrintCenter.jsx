import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileCog } from 'lucide-react';
import { legacyOptions, legacyReport, supportsLegacy } from '../utils/legacyOperations.mjs';
import QRCode from 'qrcode';
import { apiRequest } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import { fetchSaleSettings } from '../../../client/src/utils/centralData';
import { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { excelRows, buildReport, singleAssets, vouchers, monthly, sourcePath } from '../utils/accountingReports.mjs';
import { reportLandscape } from './ReportLayoutEditor';
import AccountingPaper from './AccountingPaper';
import PurchaseGrPrintModal from './PurchaseGrPrintModal';
import Wht50TawiPrintModal from './Wht50TawiPrintModal';

const root = '/api/accounting/print';
const box = 'w-full bg-white rounded-lg border border-slate-300 px-2 py-2 text-xs text-slate-800';
const today = () => new Date(Date.now()+7*3600000).toISOString().slice(0,10);

export function canUseAccountingPrint(initial, currentUser) {
  const operation = __OPERATION_FORMS__.find((f) => f.id === initial);
  if (!operation) return true;
  return hasPerm(currentUser, operation.permission) && (!operation.cost || hasPerm(currentUser, 'view_cost_margin'));
}

export default function AccountingPrintCenter(props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = props.open !== undefined ? props.open : internalOpen;
  const setOpen = (v) => {
    if (props.onOpenChange) props.onOpenChange(v);
    else setInternalOpen(v);
  };
  const operation = __OPERATION_FORMS__.find(f=>f.id===props.initial);
  if (!canUseAccountingPrint(props.initial, props.currentUser)) return null;
  if (props.headless) {
    return open ? createPortal(<Dialog {...props} close={() => setOpen(false)} />, document.body) : null;
  }
  return <>
    <button type="button" className={props.className || "btn-secondary print:hidden"} onClick={() => setOpen(true)}>
      <Printer className="w-4 h-4 text-teal-700" /> {props.label || (operation ? "แบบพิมพ์เพิ่มเติม" : "พิมพ์รายงานบัญชีและภาษี")}
    </button>
    {open && createPortal(<Dialog {...props} close={() => setOpen(false)} />,document.body)}
  </>;
}

export function Dialog({ initial, initialItem, templateId, period, from, to, currentUser, close }) {
  const now = today();
  const [q,setQ] = useState({ type:initial==='PL-PROJ' && currentUser?.role!=='admin' && !hasPerm(currentUser,'view_cost_margin') ? 'PL' : initial, month:period || now.slice(0,7), from:from || now.slice(0,7)+'-01',
    to:to || now, compareFrom:(+now.slice(0,4)-1)+'-01-01', compareTo:(+now.slice(0,4)-1)+'-12-31',
    account:'',input:'',item:initialItem || '',scope:'project' });
  const [catalog,setCatalog] = useState([]);
  const [mode,setMode] = useState('loading');
  const [retry,setRetry] = useState(0);
  const [historyWarning,setHistoryWarning] = useState('');
  const [templates,setTemplates] = useState([]);
  const [tpl,setTpl] = useState(String(templateId || ''));
  const [opSelector,setOpSelector] = useState(null);
  const operationMode = __OPERATION_FORMS__.some(f=>f.id===initial);
  const [choices,setChoices] = useState([]);
  const [records,setRecords] = useState([]);
  const [snapshot,setSnapshot] = useState(null);
  const [id,setId] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [certificate,setCertificate] = useState(false);
  const [choiceSearch,setChoiceSearch] = useState('');
  const [voucherPrintId,setVoucherPrintId] = useState(null);
  const autoPreviewedRef = useRef(false);
  const frame = useRef(null);
  const type = q.type;
  const form = catalog.find(f => f.id === type);
  const options = templates.filter(t => t.doc_type === type);
  const selected = options.find(t => String(t.id) === tpl) || options.find(t => Number(t.is_default)) || options[0];
  const asset = singleAssets.includes(type);
  const voucher = vouchers.includes(type);
  const tax = form?.group === 'tax';
  const byMonth = tax || monthly.includes(type);
  const comparison = type.endsWith('-COMP');
  const byAccount = ['GL','GL-REC','VAT-REC'].includes(type);
  const project = type === 'PL-PROJ';
  const op = !!form?.source;
  const aging = ['AR-AGING','AP-AGING'].includes(type);
  const dates = ['dashboard','approval','bank','cash','petty','card'].includes(form?.source) || type==='CASH-FC' || !byMonth && !project && (['journals','statements'].includes(form?.group) || type==='OB');
  const permission = key => currentUser?.role === 'admin' || hasPerm(currentUser,key);
  const reset = () => { setSnapshot(null); setId(''); setError(''); };
  function change(key,value) {
    reset();
    if (key === 'type') { setTpl(''); setRecords([]); setChoices([]); setChoiceSearch(''); }
    setQ(old => ({ ...old,...(key==='type'?{account:'',input:''}:{}),
      ...(['type','from','to','month','scope'].includes(key)?{item:''}:{}),[key]:value }));
  }
  useEffect(() => {
    let active = true;
    setMode('loading');
    setError('');
    apiRequest('/api/erp/print-templates').then(r => {
      if (!active) return;
      if (!Array.isArray(r.data)) throw Error('เซิร์ฟเวอร์ไม่ส่งรายการแบบพิมพ์');
      const remote = operationMode ? r.operations : r.forms;
      const legacy = !remote?.length;
      const forms = (legacy ? (operationMode ? __OPERATION_FORMS__ : __ACCOUNTING_FORMS__) : remote)
        .filter(f=>(!f.permission || permission(f.permission)) && (!(f.cost || f.id==='PL-PROJ') || permission('view_cost_margin')));
      setCatalog(forms);
      // Older servers have no accounting templates yet. Respect explicitly disabled templates.
      const defaults = legacy ? forms.filter(f=>!r.data.some(t=>t.doc_type===f.id)).map(f=>({
        id:'local-'+f.id,doc_type:f.id,template_code:f.id,template_name:f.title+' (A4)',
        header_title_th:f.title,header_title_en:f.en,paper_size:'A4',show_logo:1,show_tax_id:1,
        show_signature:1,signer_label_1:'ผู้จัดทำ',signer_label_2:'ผู้ตรวจสอบ',signer_label_3:'ผู้อนุมัติ'
      })) : [];
      setTemplates([...r.data.filter(t=>Number(t.is_active)),...defaults]);
      setMode(legacy?'legacy':'ready');
    }).catch(e => {
      if (!active) return;
      setMode('failed');
      setError('โหลดแบบพิมพ์ไม่สำเร็จ • '+e.message);
    });
    return () => { active=false; };
  },[retry]);
  useEffect(() => {
    let active = true;
    setHistoryWarning('');
    if (mode !== 'ready' || !form) return;
    apiRequest(root+'/records?type='+type).then(r => {
      if (active) setRecords(r.data || []);
    })
      .catch(e => { if (active) setHistoryWarning('โหลดสำเนาไม่ได้ • '+e.message); });
    return () => { active=false; };
  },[type,id,mode]);
  useEffect(() => {
    let active = true;
    setChoices([]);
    setOpSelector(null);
    if (!form || (mode==='legacy' && (voucher || (op && !supportsLegacy(form))))) return;
    if (op) {
      const request=mode==='legacy'?legacyOptions(apiRequest,form):apiRequest(root+'/operations?choices=1&type='+encodeURIComponent(type));
      request.then(r=>{
        if (!active) return;
        setChoices(r.data);
        setOpSelector(r);
      }).catch(e=>{ if (active) setError(e.message); });
      return ()=>{active=false;};
    }
    const path = asset ? '/api/finance/assets' : voucher ? sourcePath({type,from:q.from,to:q.to,month:q.month}) :
      byAccount ? '/api/accounting/accounts' : project ? (q.scope==='project'?'/api/accounting/project-costing':'/api/accounting/contract-pnl') :
      type==='WHT50' ? '/api/tax/wht-report?period='+q.month : '';
    if (path) apiRequest(path).then(r => {
      if (active) setChoices(r.data || r.rows || []);
    }).catch(e => { if(active) setError(e.message); });
    return () => { active=false; };
  },[type,q.from,q.to,q.month,q.scope,asset,voucher,byAccount,project,form,mode]);

  async function run(action) {
    setBusy(true); setError('');
    try { await action(); } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  function caption() {
    let text = byMonth ? (type==='FA-DEP-Y'?q.month.slice(0,4):q.month) :
      aging ? 'ณ '+q.to : type==='OB' ? 'ต้นงวด '+q.from : type.startsWith('BS') ? 'ณ '+q.to :
      dates ? q.from+' ถึง '+q.to : 'วันที่จัดทำ '+now;
    if (comparison) text += '  เทียบกับ '+(type==='PL-COMP' ? q.compareFrom+' ถึง ' : '')+q.compareTo;
    if (tax && type!=='WHT50') text += '  •  เอกสารประกอบการตรวจสอบภายใน ไม่ใช้ยื่นแทนแบบทางการ';
    return text;
  }
  async function preview() {
    if (aging && !q.to) throw Error("กรุณาเลือกวันที่");
    if (dates && ((!type.startsWith('BS') && !q.from) || (type!=='OB' && !q.to) || (type!=='OB' && !type.startsWith('BS') && q.from>q.to))) throw Error('ตรวจสอบช่วงวันที่');
    if (comparison && (!q.compareTo || (type==='PL-COMP' && (!q.compareFrom || q.compareFrom>q.compareTo)))) throw Error('ตรวจสอบงวดเปรียบเทียบ');
    if (byMonth && !q.month) throw Error('กรุณาเลือกเดือน');
    const source = op && mode==='legacy' ? legacyReport(apiRequest,form,q,choices) : op ? apiRequest(root+'/operations?'+new URLSearchParams({type,item:q.item,from:aging?q.to:dates?q.from:now,to:dates || aging?q.to:now})) : buildReport(apiRequest,form,q,choices);
    const [report,settings] = await Promise.all([source,fetchSaleSettings()]);
    const fullCompanyAddress =
      settings?.company_address ||
      buildPartnerFullAddress(
        {
          address_no: settings?.company_address_no,
          address_building: settings?.company_address_building,
          address_moo: settings?.company_address_moo,
          address_soi: settings?.company_address_soi,
          address_road: settings?.company_address_road,
          address_line: settings?.company_address_line,
          address_subdistrict: settings?.company_address_subdistrict,
          address_district: settings?.company_address_district,
          province: settings?.company_address_province || settings?.company_province,
          postal_code: settings?.company_address_postal_code || settings?.company_postal_code
        },
        false
      );
    const company = {
      ...Object.fromEntries(
        Object.entries(settings || {}).filter(
          ([key]) =>
            ['company_name', 'company_logo', 'company_tax_id', 'company_address'].includes(key) ||
            (type === 'WHT50' && (key.startsWith('company_address_') || ['company_province', 'company_postal_code', 'company_stamp'].includes(key)))
        )
      ),
      company_address: fullCompanyAddress
    };
    const fields = [...form.fields.map(k => [k,'']),...(selected.custom_fields || []).map(f => [f.label,f.default_value || ''])];
    const qr = type==='FA-LBL' ? await QRCode.toDataURL(report.code,{margin:1}) : '';
    setId('');
    setSnapshot({type,report,template:selected,company,
      fields,caption:caption(),landscape:reportLandscape(selected, report.headers.length),qr});
  }
  useEffect(() => {
    if (!initialItem || autoPreviewedRef.current || mode !== 'ready' || !selected || !form || snapshot || busy) return;
    if (String(q.item) !== String(initialItem)) return;
    autoPreviewedRef.current = true;
    run(preview);
  }, [initialItem, mode, selected, form, snapshot, busy, q.item]);
  async function excel() {
    const rows = excelRows(snapshot);
    const blob = await apiRequest(root+'/excel',{method:'POST',body:{type,rows},asBlob:true});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download=type+'-'+now+'.xlsx'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),10000);
  }
  function date(key,label,kind='date') {
    return <label>{label}<input type={kind} className={box} value={q[key]} onChange={e=>change(key,e.target.value)} /></label>;
  }
  function accounts(key,label) {
    return <label>{label}<select className={box} value={q[key]} onChange={e=>change(key,e.target.value)}>
      <option value="">{type==='GL'?'ทุกบัญชี':'เลือกบัญชี'}</option>
      {choices.map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
    </select></label>;
  }
  function update(patch) { setSnapshot(old=>({...old,...patch})); setId(''); }
  return <div role="dialog" aria-modal="true" aria-label={form?.category || "แบบพิมพ์"}
    className="fixed inset-0 z-[10000] bg-slate-950/60 flex p-1 sm:p-5">
    <div className="bg-white w-full flex flex-col rounded-2xl overflow-hidden text-slate-800">
      <div className="flex items-center justify-between gap-3 p-3 border-b border-slate-200">
        <div className="font-bold text-sm">{operationMode ? "แบบพิมพ์ PPIT Sale" : "บัญชีและภาษี"} <span className="text-teal-700"> / {form?.title}</span></div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="จัดการแม่แบบเอกสาร"
            onClick={() => {
              close();
              if (props.onNavigate) props.onNavigate('document_center');
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 cursor-pointer transition"
            title="จัดการแม่แบบเอกสาร (PrintTemplatesManager)"
          >
            <FileCog className="w-5 h-5" />
          </button>
          <button type="button" aria-label="ปิด" onClick={close} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"><X size={20}/></button>
        </div>
      </div>
      <div className="flex flex-1 min-h-0 flex-col md:flex-row">
        <aside className="w-full md:w-80 shrink-0 overflow-auto max-h-[45vh] md:max-h-full p-4 text-xs">
          <fieldset disabled={busy} className="grid gap-3 min-w-0">
            {mode==='loading' && <p>กำลังโหลดรายการแบบพิมพ์…</p>}
            {mode==='legacy' && <p className="text-amber-800">เซิร์ฟเวอร์ยังเป็นรุ่นเดิม ใช้แบบมาตรฐานได้บางรายการ กรุณาเปิดเซิร์ฟเวอร์รุ่นล่าสุดเพื่อใช้ครบทุกฟังก์ชัน</p>}
            {historyWarning && <p className="text-amber-800">{historyWarning}</p>}
            {(mode==='failed' || mode==='legacy' || historyWarning) && <button type="button" className="btn-secondary" onClick={()=>setRetry(n=>n+1)}>โหลดรายการอีกครั้ง</button>}
            <label>เอกสาร<select className={box} value={type} onChange={e=>change('type',e.target.value)}>
              {[...new Set(catalog.map(f=>f.category))].map(group=><optgroup key={group} label={group}>
                {catalog.filter(f=>f.category===group).map(f=><option key={f.id} value={f.id}>{{PJ:'UV',SJ:'SV'}[f.id]||f.id} · {f.title}</option>)}
              </optgroup>)}
            </select></label>
            <label>แบบพิมพ์<select className={box} value={selected?.id || ''} onChange={e=>{reset();setTpl(e.target.value);}}>
              {options.map(t=><option key={t.id} value={t.id}>{t.template_name}</option>)}
            </select></label>
            {form && !selected && <p>ไม่มีแบบพิมพ์ที่เปิดใช้งาน</p>}
            {aging && date('to','ณ วันที่')}
            {byMonth && date('month',type==='FA-DEP-Y'?'เลือกเดือนในปีที่ต้องการ':'เดือน','month')}
            {dates && !type.startsWith('BS') && date('from',type==='OB'?'วันต้นงวด':'ตั้งแต่')}
            {dates && type!=='OB' && date('to',type.startsWith('BS')?'ณ วันที่':'ถึง')}
            {type==='PL-COMP' && date('compareFrom','งวดเปรียบเทียบ เริ่ม')}
            {comparison && date('compareTo','งวดเปรียบเทียบ สิ้นสุด')}
            {op && opSelector?.select && <label>รายการอ้างอิง<select className={box} value={q.item} onChange={e=>change('item',e.target.value)}>
              <option value="">{opSelector.optional?'ทุกโครงการ':choices.length?'เลือกรายการ':'ไม่พบรายการอ้างอิง'}</option>
              {choices.map((r,i)=><option key={i} value={r.id}>{r.label} · {r.id}</option>)}
            </select></label>}
            {byAccount && accounts('account',tax?'บัญชีภาษีขาย':'บัญชี')}
            {type==='VAT-REC' && accounts('input','บัญชีภาษีซื้อ')}
            {project && <label>แหล่งข้อมูล<select className={box} value={q.scope} onChange={e=>change('scope',e.target.value)}>
              <option value="project">ต้นทุนรายโครงการ</option><option value="contract">กำไรขาดทุนรายสัญญา</option>
            </select></label>}
            {(asset || voucher || project || type==='WHT50') && (() => {
              const sq = choiceSearch.trim().toLowerCase();
              const filteredChoices = sq
                ? choices.filter((r) =>
                    [r.project_code, r.project_name, r.asset_code, r.name, r.entry_no, r.description, r.contract_no, r.title, r.wht_cert_no, r.doc_number, r.vendor_name]
                      .filter(Boolean)
                      .some((v) => String(v).toLowerCase().includes(sq))
                  )
                : choices;
              return (
                <div className="grid gap-1.5">
                  <span className="font-medium text-slate-700">{project?(q.scope==='project'?'โครงการ':'สัญญา'):asset?'สินทรัพย์':'รายการอ้างอิง'}</span>
                  <input
                    type="search"
                    className={box}
                    placeholder="พิมพ์ค้นหาเลขที่ / ชื่อรายการ เช่น UV2026120029"
                    value={choiceSearch}
                    onChange={(e) => setChoiceSearch(e.target.value)}
                  />
                  <select className={box} value={q.item} onChange={e=>change('item',e.target.value)}>
                    <option value="">{project?'ทุกรายการ':`เลือกรายการ (${filteredChoices.length})`}</option>
                    {filteredChoices.map(r=><option key={r.id ?? r.project_id} value={r.id ?? r.project_id}>{r.project_code || r.asset_code || r.entry_no || r.contract_no || r.wht_cert_no || r.doc_number} · {r.project_name || r.name || r.description || r.title || r.vendor_name}</option>)}
                  </select>
                </div>
              );
            })()}
            {voucher && q.item && (
              <button type="button" className="btn-secondary" onClick={() => setVoucherPrintId(Number(q.item))}>
                <Printer className="w-3.5 h-3.5 text-indigo-600" /> พิมพ์ใบสำคัญ A4 (สมุดรายวัน 5 เล่ม)
              </button>
            )}
            {mode==='legacy' && (voucher || monthly.includes(type) || type==='WHT-IN') && <p>เอกสารนี้ต้องใช้เซิร์ฟเวอร์รุ่นล่าสุด</p>}
            {op && mode==='legacy' && !supportsLegacy(form) && <p>แบบพิมพ์เพิ่มเติมต้องใช้เซิร์ฟเวอร์รุ่นล่าสุด</p>}
            <button type="button" disabled={(op && (!opSelector || (opSelector.select && !opSelector.optional && !q.item))) || !selected || !form || mode==='loading' || mode==='failed' || (mode==='legacy' && (voucher || monthly.includes(type) || type==='WHT-IN'))} className="btn-primary w-full justify-center" onClick={()=>run(preview)}>สร้างตัวอย่างจากข้อมูลปัจจุบัน</button>
            {!!records.length && <label>เอกสารที่ฉันบันทึก<select className={box} value={id} onChange={e=>{
              const value=e.target.value;
              if (!value) return reset();
              run(async()=>{const r=await apiRequest(root+'/records/'+value);setSnapshot(r.data);setId(value);});
            }}><option value="">เลือกฉบับที่บันทึก</option>{records.map(r=><option key={r.id} value={r.id}>#{r.id} · {r.created_at}</option>)}</select></label>}
            {snapshot && <>
              <label><input type="checkbox" checked={snapshot.landscape} onChange={e=>update({landscape:e.target.checked})}/> กระดาษแนวนอน</label>
              {['FA','FA-CARD'].includes(type) && <label>รูปสินทรัพย์ (ไม่เกิน 1 MB)
                <input className={box} type="file" accept="image/jpeg,image/png" onChange={e=>{
                  const file=e.target.files[0];
                  if (!file) return;
                  if (file.size>1000000 || !['image/png','image/jpeg'].includes(file.type)) return setError('ใช้ภาพ PNG หรือ JPEG ไม่เกิน 1 MB');
                  const reader=new FileReader();
                  reader.onload=()=>update({photo:reader.result});
                  reader.readAsDataURL(file);
                }}/></label>}
              {['INSTALL','TEST','HANDOVER','ACCEPT','PROGRESS','QC'].includes(type) && <label>ภาพประกอบงาน (สูงสุด 3 ภาพ รวม 1.5 MB)
                <input type="file" multiple accept="image/png,image/jpeg" className={box} onChange={e=>{
                  const files=Array.from(e.target.files);
                  run(async()=>{
                    if (files.length>3 || files.some(f=>!['image/jpeg','image/png'].includes(f.type)) || files.reduce((sum,f)=>sum+f.size,0)>1500000)
                      throw Error('เลือก JPEG หรือ PNG ไม่เกิน 3 ภาพ รวม 1.5 MB');
                    const photos=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
                      const reader=new FileReader();
                      reader.onload=()=>resolve(reader.result);
                      reader.onerror=()=>reject(Error('เปิดภาพไม่ได้'));
                      reader.readAsDataURL(file);
                    })));
                    update({photos});
                  });
                }}/>
                {!!snapshot.photos?.length && <button type="button" className="mt-2 text-rose-700 hover:underline cursor-pointer" onClick={()=>update({photos:[]})}>นำภาพออก</button>}
              </label>}
              {!!form?.columns?.length && <RowEditor columns={form.columns} report={snapshot.report} update={update}/>}
              {snapshot.fields.map(([label,value],i)=><label key={i}>{label}
                <textarea className={box} value={value} rows={2} onChange={e=>update({fields:snapshot.fields.map((pair,j)=>i===j?[label,e.target.value]:pair)})}/>
              </label>)}
              <p className="text-slate-500">สำเนาสำหรับพิมพ์ซ้ำ ไม่มีผลต่อการอนุมัติ ยอดบัญชี สต๊อก หรือทะเบียนสินทรัพย์</p>
            </>}
          </fieldset>
        </aside>
        <main className="flex-1 bg-slate-100/90 min-h-0 min-w-0">
          {snapshot ? <AccountingPaper frame={frame} snapshot={snapshot} id={id} /> :
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-sm p-6 gap-2">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center">
                <Printer className="w-6 h-6 text-teal-600" aria-hidden="true" />
              </div>
              <div className="font-semibold text-slate-700">{busy ? 'กำลังจัดทำตัวอย่างเอกสาร…' : 'พร้อมสร้างตัวอย่างเอกสาร A4'}</div>
              <div className="text-xs text-slate-500 max-w-sm">เลือกช่วงวันที่หรือรายการอ้างอิงทางซ้าย แล้วกดปุ่ม “สร้างตัวอย่างจากข้อมูลปัจจุบัน” เพื่อตรวจสอบก่อนพิมพ์หรือส่งออก Excel</div>
            </div>}
        </main>
      </div>
      <div className="flex flex-wrap items-center gap-2 p-3 border-t border-slate-200 text-xs">
        <span role="status" className={error?'text-rose-700':'text-teal-700'}>{error || (busy?'กำลังดำเนินการ…':id?'บันทึกแล้ว #'+id:'')}</span>
        {snapshot && <fieldset disabled={busy} className="ml-auto flex flex-wrap justify-end gap-2">
          {mode==='ready' && permission('can_write_sale') && <button type="button" className="btn-secondary" disabled={!!id} onClick={()=>run(async()=>{
            const r=await apiRequest(root+'/records',{method:'POST',body:snapshot});setId(String(r.id));
          })}>บันทึกสำเนา</button>}
          {mode==='ready' && permission('can_export') && <button type="button" className="btn-secondary" onClick={()=>run(excel)}>Excel</button>}
          <button type="button" className="btn-primary" onClick={()=>type==='WHT50'?setCertificate(true):frame.current.contentWindow.print()}>
            <Printer size={16}/>{type==='WHT50'?'เปิดหนังสือรับรอง 50 ทวิ':'พิมพ์ / PDF'}</button>
        </fieldset>}
      </div>
    </div>
    {certificate && <Wht50TawiPrintModal doc={snapshot.report.doc} template={snapshot.template} savedCompany={snapshot.company} onClose={()=>setCertificate(false)} notify={setError}/>}
    {voucherPrintId && <PurchaseGrPrintModal mode="JV" docId={voucherPrintId} onClose={() => setVoucherPrintId(null)} />}
  </div>;
}

function RowEditor({ columns, report, update }) {
  const amount = columns.indexOf('จำนวนเงิน');
  function replace(rows) {
    update({report:{...report,rows,totals:amount>=0?[amount]:[]}});
  }
  function change(i,j,value) {
    replace(report.rows.map((row,k)=>k!==i?row:row.map((cell,c)=>c!==j?cell:
      j===amount && value!=='' ? Math.round(Number(value)*100)/100 : value)));
  }
  return <section className="space-y-2">
    <h3 className="font-semibold">รายการประกอบ ({report.rows.length})</h3>
    {report.rows.map((row,i)=><details key={i} open={i===report.rows.length-1}
      className="rounded-lg border border-slate-200 p-2">
      <summary className="cursor-pointer font-semibold">รายการที่ {i+1} {row[0]}</summary>
      {columns.map((col,j)=><label key={j} className="block mt-2">{col}
        <input className={box} value={row[j]} type={j===amount?'number':'text'} step={j===amount?'0.01':undefined}
          onChange={e=>change(i,j,e.target.value)} />
      </label>)}
      <button type="button" className="text-rose-700 hover:underline mt-2 cursor-pointer" onClick={()=>replace(report.rows.filter((_,k)=>k!==i))}>นำแถวนี้ออก</button>
    </details>)}
    <button type="button" className="btn-secondary" onClick={()=>replace([...report.rows,columns.map(()=>'')])}>+ เพิ่มรายการ</button>
  </section>;
}
