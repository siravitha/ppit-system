import React from 'react';
import { X, Printer, FileCheck2, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatThaiDate, formatCurrency, formatThaiYear } from '../../../client/src/utils/format';

const JOURNAL_TYPE_LABEL = {
  sale: 'ขาย (Sales Journal)',
  purchase: 'ซื้อ (Purchases Journal)',
  revenue: 'รายได้ (Revenue Journal)',
  expense: 'ค่าใช้จ่าย (Expense Journal)',
  adjustment: 'ปรับปรุง (Adjusting Entry)',
  closing: 'ปิดงวด (Closing Entry)',
  general: 'ทั่วไป (General Journal)'
};

function round3(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 1000) / 1000;
}

function sumBy(lines, key) {
  return round3((lines || []).reduce((acc, l) => acc + (Number(l?.[key]) || 0), 0));
}

function balanceCheck(doc) {
  const d = sumBy(doc?.lines, 'debit');
  const c = sumBy(doc?.lines, 'credit');
  const diff = round3(Math.abs(d - c));
  return { debit: d, credit: c, diff, balanced: diff < 0.001, empty: !(doc?.lines || []).length };
}

function esc(v) {
  if (v == null) return '';
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function bahtText(n) {
  n = Number(n);
  if (!Number.isFinite(n) || n <= 0) return 'ศูนย์บาทถ้วน';
  const satang = Math.round(n * 100) % 100;
  return n.toLocaleString('th-TH') + (satang ? ' บาท ' + satang + ' สตางค์' : ' บาทถ้วน');
}

function openPrintWindow(html) {
  const w = window.open('', '_blank', 'width=1024,height=900');
  if (!w) return null;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return w;
}
function htmlForPrint({ doc, settings, accounts, bal, beYear, now, typeLabel, lines }) {
  const logo = settings?.logo_url
    ? `<img style="width:56px;height:56px;object-fit:contain;border:1px solid #cbd5e1;border-radius:8px" src="${esc(settings.logo_url)}"/>`
    : '';
  const stamp = settings?.company_stamp
    ? `<img style="width:60px;height:60px;object-fit:contain" src="${esc(settings.company_stamp)}"/>`
    : '';
  const css = `@page{size:A4 portrait;margin:22mm 10mm 9mm}*{box-sizing:border-box}body{font-family:'Kanit','Prompt','Noto Sans Thai','Tahoma',sans-serif;color:#0f172a;font-size:11.5px;line-height:1.5;margin:0}.page-wrap{height:261mm;display:flex;flex-direction:column;overflow:hidden}.page-wrap+.page-wrap{page-break-before:always;break-before:page}.tbl-wrap{flex:1;min-height:0;display:flex;flex-direction:column;margin-top:8px;overflow:hidden}table{width:100%;border-collapse:collapse;flex:1}th,td{border:1px solid #94a3b8;padding:4px 8px;vertical-align:top}th{background:#f1f5f9;font-weight:600;font-size:11px}tbody tr.filler td{height:100%}.tc{text-align:center}.tr{text-align:right}.mono{font-family:Consolas,'Courier New',monospace;font-size:11px}.muted{color:#64748b;font-size:10.5px}.header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #1e293b;padding-bottom:8px;flex-shrink:0}.badge{border:1.5px solid #1e293b;padding:4px 10px;border-radius:8px;font-weight:600;font-size:11px;text-align:center}.meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;margin-top:10px;flex-shrink:0}.meta div{padding:2px 0}.meta strong{display:inline-block;min-width:96px;color:#334155}.totals td{background:#f8fafc;font-weight:600}.diff td{background:#fef9c3}.narr{background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 10px;margin-top:8px;flex-shrink:0}.sign{display:flex;justify-content:space-between;gap:14px;margin-top:20px;flex-shrink:0}.sign>div{width:200px;text-align:center}.sign .line{border-bottom:1px solid #334155;height:28px;margin-bottom:4px}.footer{margin-top:10px;font-size:10px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:6px;display:flex;justify-content:space-between;flex-shrink:0}`;
  const MAX_INTERMEDIATE_MM = 141;
  const MAX_LAST_PAGE_MM = 123;
  const pages = [];
  let cur = [];
  let curMm = 0;
  (lines || []).forEach((l, i) => {
    const accName = accounts.find(a => String(a.code) === String(l.code))?.name || l.name || '';
    const textLen = (accName + (l.description ? ` — ${l.description}` : '')).length;
    const itemMm = 2.4 + Math.max(1, Math.ceil(textLen / 46)) * 4.4;
    if (cur.length > 0 && curMm + itemMm > MAX_INTERMEDIATE_MM) {
      pages.push(cur);
      cur = [];
      curMm = 0;
    }
    cur.push({ l, idx: i + 1, accName, itemMm });
    curMm += itemMm;
  });
  if (cur.length > 0 || pages.length === 0) pages.push(cur);
  let jeGuard = 0;
  while (jeGuard++ < 8) {
    const lastPage = pages[pages.length - 1];
    const lastMm = lastPage.reduce((s, r) => s + (r.itemMm || 0), 0);
    if (lastMm <= MAX_LAST_PAGE_MM || lastPage.length <= 1) break;
    const popped = lastPage.pop();
    pages.push([popped]);
  }
  const totalPages = pages.length;
  const pagesHtml = pages.map((pageItems, pIdx) => {
    const pageNo = pIdx + 1;
    const isLast = pageNo === totalPages;
    const rowsHtml = pageItems.map(({ l, idx, accName }) => {
      const d = Number(l.debit) || 0;
      const c = Number(l.credit) || 0;
      return `<tr><td class="tc">${idx}</td><td class="mono">${esc(l.code || '')}</td><td>${esc(accName)}${l.description ? ` <span class="muted">— ${esc(l.description)}</span>` : ''}</td><td class="tr mono">${d > 0 ? formatCurrency(d) : '—'}</td><td class="tr mono">${c > 0 ? formatCurrency(c) : '—'}</td></tr>`;
    }).join('');
    const tfootHtml = isLast
      ? `<tfoot><tr class="totals"><td colspan="3" class="tr">รวม (Total)</td><td class="tr mono"><strong>${formatCurrency(bal.debit)}</strong></td><td class="tr mono"><strong>${formatCurrency(bal.credit)}</strong></td></tr>${!bal.balanced ? `<tr class="diff"><td colspan="3" class="tr"><strong>ผลต่าง (Diff)</strong></td><td colspan="2" class="tr mono"><strong>&#8369; ${formatCurrency(bal.diff)}</strong> &mdash; &darr; ไม่ Balance</td></tr>` : ''}</tfoot>`
      : `<tfoot><tr class="totals"><td colspan="5" class="tr muted">มีต่อหน้าถัดไป / Continued on next page (หน้า ${pageNo}/${totalPages})</td></tr></tfoot>`;
    return `<div class="page-wrap">
<div class="header"><div style="display:flex;gap:12px;align-items:center">${logo}<div><div style="font-size:16px;font-weight:700">${esc(settings?.company_name || '&mdash;')}</div>${settings?.company_address ? `<div class="muted">${esc(settings.company_address)}</div>` : ''}${settings?.company_tax_id ? `<div class="muted">เลขผู้เสียภาษี: <span class="mono">${esc(settings.company_tax_id)}</span> &bull; โทร: ${esc(settings?.company_phone || '-')}</div>` : ''}</div></div><div class="badge"><div>บันทึกรายวัน (Journal Entry)</div><div style="font-size:10px;margin-top:3px">Double-Entry Accounting</div><div style="font-size:10px;margin-top:3px">ปี ${esc(beYear || '&mdash;')}${totalPages > 1 ? ` • หน้า ${pageNo}/${totalPages}` : ''}</div></div></div>
<div class="meta"><div><strong>เลขที่:</strong><span class="mono">${esc(doc?.journal_no || '&mdash;')}</span></div><div><strong>วันที่:</strong>${esc(formatThaiDate(doc?.date))}</div><div><strong>ประเภท:</strong>${esc(typeLabel)}</div><div><strong>อ้างอิง:</strong>${esc(doc?.source_ref || '-')}</div><div><strong>ผู้จัดทำ:</strong>${esc(doc?.prepared_by || '-')}</div><div><strong>ผู้อนุมัติ:</strong>${esc(doc?.approved_by || '-')}</div></div>
${doc?.narration ? `<div class="narr"><strong>เรื่อง:</strong> ${esc(doc.narration)}</div>` : ''}
<div class="tbl-wrap"><table><thead><tr><th style="width:40px" class="tc">ลำดับ</th><th style="width:90px">บัญชี</th><th>บัญชี / รายละเอียด</th><th style="width:130px" class="tr">เดบิต (฿)</th><th style="width:130px" class="tr">เครดิต (฿)</th></tr></thead><tbody>${rowsHtml}<tr class="filler"><td></td><td></td><td></td><td></td><td></td></tr></tbody>${tfootHtml}</table></div>
${isLast ? `<div style="margin-top:8px;flex-shrink:0"><strong>จำนวนเงิน:</strong> ${bahtText(bal.debit)}</div>` : ''}
<div class="sign"><div><div class="line"></div><div>ลงชื่อ ผู้จัดทำ</div><div class="muted">${esc(doc?.prepared_by || '')}</div></div><div><div class="line"></div><div>ลงชื่อ ผู้ตรวจสอบ</div><div class="muted">${esc(doc?.reviewer || '')}</div></div><div><div class="line"></div><div>ลงชื่อ ผู้อนุมัติ</div><div class="muted">${esc(doc?.approved_by || '')}</div></div>${stamp ? `<div style="width:110px">${stamp}<div class="muted">ตราประทับบริษัท</div></div>` : ''}</div>
<div class="footer"><span>พิมพ์วันที่ ${esc(formatThaiDate(now.toISOString().slice(0, 10)))} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น.</span><span>เอกสารอ้างอิง: ${esc(doc?.source_ref || '&mdash;')} &bull; ${esc(doc?.journal_no || '&mdash;')} (หน้า ${pageNo}/${totalPages})</span></div>
</div>`;
  }).join('');
  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"/><title>${esc(doc?.journal_no || 'JE')}&mdash; Journal Entry</title><style>${css}</style></head><body>${pagesHtml}<script>window.onload=function(){setTimeout(function(){window.print()},200)};</script></body></html>`;
}
import { usePagePrint } from '../utils/pagePrint';

export default function DoubleEntryPrintModal({ doc, settings, accounts = [], onClose, notify }) {
  const bal = balanceCheck(doc);

  const pagePrint = usePagePrint('ENTRY-PAGE');
  function handlePrint() {
    if (!pagePrint.ready()) return;
    if (bal.empty) return notify?.('ไม่มีรายการใน Journal Entry — เพิ่ม lines ก่อนพิมพ์', 'error');
    if (!bal.balanced && !window.confirm(
      `Debit ≠ Credit (Diff = ฿${bal.diff})\nต้องการพิมพ์ต่อ? (ไม่แนะนำ — บัญชีคู่ต้อง Balance)`
    )) return;
    const typeLabel = JOURNAL_TYPE_LABEL[doc?.journal_type] || 'ทั่วไป (General Journal)';
    const beYear = formatThaiYear((doc?.date || '').slice(0, 4));
    const now = new Date();
    const w = openPrintWindow(pagePrint.decorate(htmlForPrint({ doc, settings, accounts, bal, beYear, now, typeLabel, lines: doc.lines || [] })));
    if (!w) notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ — อนุญาต pop-up แล้วลองใหม่', 'error');
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="บันทึกรายวัน Double-Entry">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 animate-modal-in">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-900/5">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-slate-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">บันทึกรายวัน — {doc?.journal_no || '—'}</h3>
              <p className="text-[11px] text-slate-500">
                {JOURNAL_TYPE_LABEL[doc?.journal_type] || '—'} • {doc?.lines?.length || 0} รายการ
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer">
              <Printer className="w-4 h-4" />
              พิมพ์ A4
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-6 space-y-3 text-xs">
          {bal.empty && (
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
              <AlertCircle className="w-4 h-4 shrink-0" />
              ยังไม่มีรายการ — เพิ่ม lines ในหน้าฟอร์มก่อน
            </div>
          )}
          {!bal.empty && bal.balanced && (
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Balance ✓ — Debit = Credit = <strong className="font-mono">฿{formatCurrency(bal.debit)}</strong>
            </div>
          )}
          {!bal.empty && !bal.balanced && (
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <div>
                <div>ไม่ Balance — Diff <strong className="font-mono">฿{formatCurrency(bal.diff)}</strong></div>
                <div className="text-[10.5px] opacity-80">Debit ฿{formatCurrency(bal.debit)} ≠ Credit ฿{formatCurrency(bal.credit)}</div>
              </div>
            </div>
          )}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="px-3 py-2 w-8 text-center">ลำดับ</th>
                  <th className="px-3 py-2 w-20">บัญชี</th>
                  <th className="px-3 py-2 text-left">บัญชี / รายละเอียด</th>
                  <th className="px-3 py-2 w-24 text-right">เดบิต (฿)</th>
                  <th className="px-3 py-2 w-24 text-right">เครดิต (฿)</th>
                </tr>
              </thead>
              <tbody>
                {(doc?.lines || []).map((l, i) => (
                  <tr key={i} className="border-t border-slate-200">
                    <td className="px-3 py-2 text-center text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2 font-mono text-slate-700">{l.code || '—'}</td>
                    <td className="px-3 py-2">
                      {accounts.find(a => String(a.code) === String(l.code))?.name || l.name || '—'}
                      {l.description && <div className="text-slate-500 text-[10.5px] mt-0.5">— {l.description}</div>}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{Number(l.debit) > 0 ? formatCurrency(l.debit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{Number(l.credit) > 0 ? formatCurrency(l.credit) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                  <td colSpan={3} className="px-3 py-2 text-right text-slate-700">รวม (Total)</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">฿{formatCurrency(bal.debit)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">฿{formatCurrency(bal.credit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}