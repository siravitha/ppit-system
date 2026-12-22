import React, { useEffect, useState } from 'react';
import { supportsLegacy } from '../utils/legacyOperations.mjs';
import { ArrowUpRight, Files, Search, Settings2, ArrowLeft, X, CheckCircle2, Lock } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import PrintTemplatesManager from '../components/PrintTemplatesManager';
import AccountingPrintCenter from '../components/AccountingPrintCenter';

const routes = {
  QT:'sale_quotations',SO:'sale_orders',DO:'sale_deliveries',IV:'sale_iv',BL:'sale_billing',
  TX:'sale_invoices',RC:'sale_receipts',CN:'sale_cn',DN:'sale_dn',
  PR:'sale_pr',PO:'sale_po',WO:'sale_wo',GR:'sale_gr',ISS:'sale_iss',
  EXP:'sale_purchases',EXP_CN:'sale_purchases',PV:'sale_pv',PCV:'sale_petty_cash',ADV:'sale_cash_advance'
};
const groups = ['ภาพรวมและรายงาน','งานขายและโครงการ','จัดซื้อและคลังสินค้า','ค่าใช้จ่ายและการเงิน','บัญชีและภาษี'];
const GROUP_ACCENTS = [
  'border-l-indigo-500',
  'border-l-sky-500',
  'border-l-amber-500',
  'border-l-emerald-500',
  'border-l-teal-600'
];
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
    <header className="shrink-0 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
            <Files className="w-4 h-4 text-teal-700" aria-hidden="true"/>
          </span>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">ศูนย์เอกสารและรายงาน</h1>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 font-mono tabular-nums">
            {catalog.length} แบบพิมพ์
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">
          {manage
            ? 'ออกแบบ ปรับแต่งหัวกระดาษ สี โลโก้ QR และลายเซ็นของแม่แบบเอกสารทั้งหมดใน PPIT Sale'
            : 'ค้นหาและสั่งพิมพ์เอกสารซื้อ-ขาย คลังสินค้า การเงิน และรายงานบัญชี-ภาษีทั้งหมดจากจุดเดียว'}
        </p>
      </div>
      {can('can_write_sale') && (
        <button
          type="button"
          className={manage ? 'btn-secondary' : 'btn-primary bg-teal-700 hover:bg-teal-800'}
          onClick={()=>setManage(!manage)}
        >
          {manage ? <><ArrowLeft className="w-3.5 h-3.5"/> กลับไปเลือกเอกสาร</> : <><Settings2 className="w-3.5 h-3.5"/> จัดการแม่แบบเอกสาร</>}
        </button>
      )}
    </header>
    {manage ? (
      <div className="card-fit-hd">
        <PrintTemplatesManager currentUser={currentUser} notify={notify}/>
      </div>
    ) : <>
      <div className="shrink-0 bg-white rounded-2xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="bg-slate-50/70 flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 flex-1 min-w-[220px] focus-within:bg-white focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20 transition">
            <Search size={16} className="text-slate-400 shrink-0"/>
            <input aria-label="ค้นหาแบบพิมพ์" className="w-full bg-transparent outline-none text-slate-800 placeholder:text-slate-400" placeholder="ค้นหาชื่อแบบพิมพ์หรือรหัส เช่น BOQ, ใบส่งมอบ, PL, ภ.พ.30..." value={search} onChange={e=>setSearch(e.target.value)}/>
            {search && (
              <button type="button" onClick={()=>setSearch('')} aria-label="ล้างคำค้น" className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-3.5 h-3.5"/>
              </button>
            )}
          </label>
          {data && (
            <span className="text-xs font-medium text-slate-500 font-mono tabular-nums px-2">
              แสดง {list.length} / {catalog.length} ประเภท
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={()=>setFilter('')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              filter==='' ? 'bg-teal-700 text-white shadow-2xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            ทุกหมวด ({catalog.length})
          </button>
          {groups.map((g,i)=>{
            const cnt=catalog.filter(f=>f.index===i).length;
            const active=filter===String(i);
            return (
              <button
                key={g}
                type="button"
                onClick={()=>setFilter(active?'':String(i))}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active ? 'bg-teal-700 text-white shadow-2xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {i+1}. {g} <span className="opacity-75 font-mono tabular-nums">({cnt})</span>
              </button>
            );
          })}
        </div>
      </div>
      <section className="overflow-auto flex-1 min-h-0 pb-6 space-y-5">
        {error ? (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm text-rose-700 font-medium">{error}</p>
            <button type="button" className="btn-secondary" onClick={()=>setRetry(n=>n+1)}>โหลดอีกครั้ง</button>
          </div>
        ) : !data ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 pt-2">
            {Array.from({length:8}).map((_,i)=>(
              <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 h-32 animate-pulse space-y-3">
                <div className="h-4 w-20 bg-slate-200 rounded"/>
                <div className="h-4 w-3/4 bg-slate-200 rounded"/>
                <div className="h-8 w-full bg-slate-100 rounded-xl"/>
              </div>
            ))}
          </div>
        ) : <>
          {!data.operations?.length && <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 text-xs">โหมดสำรอง · อัปเดตเซิร์ฟเวอร์เพื่อบันทึกสำเนาและส่งออก Excel จากศูนย์แบบพิมพ์</p>}
          {!list.length && (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">ไม่พบแบบพิมพ์ที่ตรงกับ "{search}"</p>
              <button type="button" className="btn-secondary" onClick={()=>{setSearch('');setFilter('');}}>ล้างตัวกรองทั้งหมด</button>
            </div>
          )}
          {groups.map((g,i)=>{
            const forms=list.filter(f=>f.index===i);
            return forms.length>0 && <div key={g}>
              <div className="flex items-center justify-between my-2.5 px-1">
                <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <span>{i+1}. {g}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-mono text-[10px]">{forms.length}</span>
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {forms.map(f=><div key={f.id} className={`bg-white rounded-2xl border border-slate-200 border-l-4 ${GROUP_ACCENTS[i]} p-4 flex flex-col gap-2.5 shadow-2xs hover:border-teal-300 hover:shadow-sm transition duration-150`}>
                  <div className="flex flex-wrap gap-1.5 items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-teal-800 bg-teal-50 border border-teal-200/70 px-2 py-0.5 rounded-lg">{f.id}</span>
                    <div className="flex items-center gap-1.5">
                      {f.cost && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                          <Lock className="w-2.5 h-2.5"/> ภายใน
                        </span>
                      )}
                      {f.fallback ? (
                        <span className="text-[10px] text-slate-500">แบบสำรอง</span>
                      ) : f.page ? (
                        <span className="text-[10px] font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded-md">เอกสารหลัก</span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                          <CheckCircle2 className="w-2.5 h-2.5"/> {f.enabled.length} แบบ
                        </span>
                      )}
                    </div>
                  </div>
                  <h3 className="font-semibold text-sm text-slate-900 flex-1 leading-snug">{f.title}</h3>
                  {f.page ? (
                    <button type="button" className="btn-soft-sky w-full justify-between" onClick={()=>onNavigate(f.page)}>
                      <span>เลือกเอกสารต้นทาง</span> <ArrowUpRight size={15}/>
                    </button>
                  ) : f.source && !data.operations?.length && !supportsLegacy(f) ? (
                    <span className="text-xs text-amber-800">รออัปเดตเซิร์ฟเวอร์</span>
                  ) : f.enabled.length || f.fallback ? (
                    <AccountingPrintCenter initial={f.id} currentUser={currentUser} label="เปิดตัวอย่าง & สั่งพิมพ์" className="btn-secondary w-full justify-center hover:border-teal-300 hover:text-teal-800"/>
                  ) : (
                    <span className="text-xs text-slate-400 py-1.5 text-center">ยังไม่มีแบบพิมพ์ที่เปิดใช้</span>
                  )}
                </div>)}
              </div>
            </div>;
          })}
        </>}
      </section>
    </>}
  </div>;
}
