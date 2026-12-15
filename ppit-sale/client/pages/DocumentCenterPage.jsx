import React, { useEffect, useState } from 'react';
import { supportsLegacy } from '../utils/legacyOperations.mjs';
import { ArrowUpRight, Files, Search } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import PrintTemplatesManager from '../components/PrintTemplatesManager';
import AccountingPrintCenter from '../components/AccountingPrintCenter';

const routes = {
  QT:'sale_quotations',SO:'sale_orders',DO:'sale_deliveries',BL:'sale_billing',IV:'sale_billing',
  TX:'sale_invoices',RC:'sale_invoices',CN:'sale_adjustments',DN:'sale_adjustments',
  PR:'sale_pr',PO:'sale_po',WO:'sale_po',GR:'sale_gr',ISS:'sale_inventory',
  EXP:'sale_purchases',EXP_CN:'sale_purchases',PV:'sale_pv',PCV:'sale_finance',ADV:'sale_finance'
};
const groups = ['ภาพรวมและรายงาน','งานขายและโครงการ','จัดซื้อและคลังสินค้า','ค่าใช้จ่ายและการเงิน','บัญชีและภาษี'];
export default function DocumentCenterPage({currentUser,notify,onNavigate,permissions}) {
  const [filter,setFilter]=useState('');
  const [search,setSearch]=useState('');
  const [manage,setManage]=useState(false);
  const [data,setData]=useState(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const can=key=>hasPerm(currentUser,key);
  useEffect(()=>{
    if (manage) return;
    let active=true;
    setError('');
    apiRequest('/api/erp/print-templates').then(result=>{
      if (!Array.isArray(result.data)) throw Error('โหลดแบบพิมพ์ไม่ได้');
      if (active) setData(result);
    }).catch(e=>{ if(active) setError(e.message); });
    return ()=>{active=false;};
  },[manage,retry]);
  const original=Object.entries(routes).map(([id,page])=>({
    id,page,permission:permissions[page],group:['PR','PO','WO','GR','ISS'].includes(id)?'stock':permissions[page]==='page_finance'?'money':'sales'
  }));
  const catalog=[...original,...(data?.operations || __OPERATION_FORMS__),...(data?.forms || __ACCOUNTING_FORMS__)]
    .filter(f=>can(f.permission || 'page_accounting') && (!(f.cost || f.id==='PL-PROJ') || can('view_cost_margin')))
    .map(f=>{
      const index=({reports:0,sales:1,stock:2,money:3})[f.group] ?? 4;
      const templates=(data?.data||[]).filter(t=>t.doc_type===f.id);
      const enabled=templates.filter(t=>Number(t.is_active));
      const title=f.title || templates[0]?.header_title_th || f.id;
      const fallback=!templates.length && !f.page && !(f.source?data?.operations:data?.forms)?.length;
      return {...f,index,title,enabled,fallback,search:[title,f.id,...templates.flatMap(t=>[t.template_code,t.template_name,t.header_title_en])].join(' ').toLowerCase()};
    });
  const query=search.trim().toLowerCase();
  const exact=catalog.some(f=>f.id.toLowerCase()===query && (!filter || f.index===Number(filter)));
  const list=catalog.filter(f=>(!filter || f.index===Number(filter)) && (exact?f.id.toLowerCase()===query:f.search.includes(query)));
  return <div className="page-fit-hd">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-bold flex items-center gap-2"><Files className="text-teal-700"/>ศูนย์แบบพิมพ์และฟอร์มเอกสาร</h1>
      {can('can_write_sale') && <button className="btn-secondary" onClick={()=>setManage(!manage)}>{manage?'กลับไปเลือกเอกสาร':'จัดการแบบพิมพ์'}</button>}
    </header>
    {manage ? <PrintTemplatesManager currentUser={currentUser} notify={notify}/> : <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="bg-white flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 flex-1">
          <Search size={17}/><input aria-label="ค้นหาแบบพิมพ์" className="w-full outline-none" placeholder="ค้นหาชื่อหรือรหัส เช่น BOQ, ใบส่งมอบ, PL" value={search} onChange={e=>setSearch(e.target.value)}/>
        </label>
        <select aria-label="หมวดงาน" className="bg-white border border-slate-200 rounded-xl px-3 py-2" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="">ทุกหมวดงาน</option>{groups.map((g,i)=><option key={g} value={i}>{i+1}. {g}</option>)}
        </select>
        {data && <span className="text-slate-500">{list.length} ประเภท</span>}
      </div>
      <section className="overflow-auto flex-1 min-h-0 pb-6">
        {error ? <button className="btn-secondary" onClick={()=>setRetry(n=>n+1)}>{error} · โหลดอีกครั้ง</button> : !data ? 'กำลังโหลด…' : <>
          {!data.operations?.length && <p className="text-amber-800 text-sm">โหมดสำรอง · อัปเดตเซิร์ฟเวอร์เพื่อบันทึกสำเนาและส่งออก Excel จากศูนย์แบบพิมพ์</p>}
          {!list.length && <p className="p-6 text-center text-slate-500">ไม่พบแบบพิมพ์ที่ตรงกับคำค้น</p>}
          {groups.map((g,i)=>{
            const forms=list.filter(f=>f.index===i);
            return forms.length>0 && <div key={g}>
              <h2 className="my-3 text-sm font-bold text-slate-700">{i+1}. {g} · {forms.length}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {forms.map(f=><div key={f.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-2">
                  <div className="flex gap-2 items-center text-xs text-slate-500"><strong className="text-teal-800 bg-teal-50 px-2 py-1 rounded">{f.id}</strong>
                    {f.fallback ? 'แบบสำรอง' : f.enabled.length+' แบบที่เปิดใช้'} {f.cost && ' · ภายใน'}</div>
                  <h3 className="font-semibold text-sm flex-1">{f.title}</h3>
                  {f.page ? <button className="btn-secondary" onClick={()=>onNavigate(f.page)}>เลือกเอกสารต้นทาง <ArrowUpRight size={15}/></button> :
                    f.source && !data.operations?.length && !supportsLegacy(f) ? <span className="text-xs text-amber-800">รออัปเดตเซิร์ฟเวอร์</span> :
                    f.enabled.length || f.fallback ? <AccountingPrintCenter initial={f.id} currentUser={currentUser} label="สร้างตัวอย่าง"/> :
                      <span className="text-xs text-slate-500">ยังไม่มีแบบพิมพ์ที่เปิดใช้</span>}
                </div>)}
              </div>
            </div>;
          })}
        </>}
      </section>
    </>}
  </div>;
}
