import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Award, Filter, RefreshCw, FileSpreadsheet, Printer, ExternalLink } from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

export default function EgpReportsPage({ currentUser, notify }) {
  const canExport = currentUser?.role === 'admin' || hasPerm(currentUser, 'can_export_egp');
  const [tab, setTab] = useState('opportunity'); // 'opportunity' | 'watchlist' | 'winners'
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const printAreaRef = useRef(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      const q = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiRequest(`/api/egp/reports/summary${q}`);
      setData(res);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, notify]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  async function handleExportExcel() {
    const qs = new URLSearchParams();
    if (dateFrom) qs.set('date_from', dateFrom);
    if (dateTo) qs.set('date_to', dateTo);
    const url = await buildSecureDownloadUrl(`/api/egp/reports/export?${qs.toString()}`, 'report');
    window.open(url, '_blank');
  }

  function handlePrintA4() {
    const bodyHtml = printAreaRef.current?.innerHTML || '';
    const win = window.open('', '_blank', 'width=1024,height=760');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อก Pop-up กรุณาอนุญาตเพื่อพิมพ์รายงาน', 'error');
      return;
    }
    win.document.open();
    win.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>รายงานวิเคราะห์จัดซื้อจัดจ้างภาครัฐ PPIT e-GP</title>
  <style>
    @page { size: A4 landscape; margin: 25mm 12mm 12mm; }
    body { font-family: "Sarabun", "Tahoma", sans-serif; font-size: 11px; color: #0f172a; margin: 0; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #c2410c; padding-bottom: 8px; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #f8fafc; font-weight: 700; }
    .text-right { text-align: right; }
    .font-mono { font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  <div class="hdr">
    <div><div style="font-size:15px;font-weight:700;color:#c2410c;">PPIT e-GP — รายงานวิเคราะห์จัดซื้อจัดจ้างภาครัฐ</div></div>
    <div>พิมพ์วันที่: ${formatThaiDate(new Date().toISOString().slice(0, 10))}</div>
  </div>
  ${bodyHtml}
  <script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>
</body>
</html>`);
    win.document.close();
  }

  const kpi = data?.kpi || {};

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-orange-600" />
            รายงานวิเคราะห์จัดซื้อจัดจ้างภาครัฐ (PPIT e-GP Reports)
          </h1>
          <p className="text-xs text-slate-500">สรุปโอกาสประมูลแยกตามประเภทประกาศ, ประสิทธิภาพ Watchlist/คีย์เวิร์ด และฐานข้อมูลประกาศผลผู้ชนะ</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <ThaiDateInput value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white" />
            <span className="text-slate-400">ถึง</span>
            <ThaiDateInput value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white" />
          </div>
          <button type="button" onClick={loadReport} className="btn-secondary">
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
          </button>
          {canExport && (
            <button type="button" onClick={handleExportExcel} className="btn-secondary text-emerald-700 border-emerald-200 bg-emerald-50">
              <FileSpreadsheet className="w-3.5 h-3.5" /> ส่งออก Excel
            </button>
          )}
          <button type="button" onClick={handlePrintA4} className="btn-primary bg-orange-600 hover:bg-orange-700">
            <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">ประกาศทั้งหมด</div>
          <div className="text-lg font-bold text-slate-900 font-mono">{kpi.total || 0} รายการ</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">ตรงคีย์เวิร์ด Watchlist</div>
          <div className="text-lg font-bold text-orange-700 font-mono">{kpi.matched_count || 0} รายการ</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">สนใจ / กำลังทำราคา</div>
          <div className="text-lg font-bold text-indigo-700 font-mono">{kpi.interested_count || 0} รายการ</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">ยื่นซองแล้ว</div>
          <div className="text-lg font-bold text-emerald-700 font-mono">{kpi.submitted_count || 0} รายการ</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">ประกาศผลผู้ชนะ</div>
          <div className="text-lg font-bold text-amber-700 font-mono">{kpi.winner_count || 0} รายการ</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2">
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
            {[
              { id: 'opportunity', label: '1. สรุปโอกาสประมูล (Opportunity)', icon: BarChart3 },
              { id: 'watchlist', label: '2. วิเคราะห์ Watchlist & คีย์เวิร์ด', icon: Filter },
              { id: 'winners', label: '3. ประกาศผลผู้ชนะ (Winner Benchmark)', icon: Award }
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg cursor-pointer ${
                    tab === t.id ? 'bg-orange-600 text-white' : 'text-slate-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div ref={printAreaRef} className="table-fit-hd p-4 overflow-y-auto text-xs">
          {loading ? (
            <div className="py-12 text-center text-slate-400">กำลังประมวลผลรายงาน e-GP...</div>
          ) : tab === 'opportunity' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">แยกตามประเภทประกาศ e-GP</div>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr><th className="py-2 px-3">รหัส</th><th className="py-2 px-3">ประเภทประกาศ</th><th className="py-2 px-3 text-right">จำนวน</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.by_type || []).length === 0 ? (
                      <tr><td colSpan={3} className="py-8 text-center text-slate-400">ยังไม่มีข้อมูลประกาศ</td></tr>
                    ) : (
                      data.by_type.map((r, i) => (
                        <tr key={i}>
                          <td className="py-2 px-3 font-mono font-bold text-orange-700">{r.announce_type}</td>
                          <td className="py-2 px-3 font-semibold">{r.announce_label}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{r.count}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">แนวโน้มประกาศรายเดือน (พ.ศ.) & สถานะติดตาม</div>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr><th className="py-2 px-3">เดือน</th><th className="py-2 px-3 text-right">ประกาศทั้งหมด</th><th className="py-2 px-3 text-right">ตรงคีย์เวิร์ด</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.by_month || []).length === 0 ? (
                      <tr><td colSpan={3} className="py-8 text-center text-slate-400">ยังไม่มีข้อมูลรายเดือน</td></tr>
                    ) : (
                      data.by_month.map((m) => (
                        <tr key={m.month}>
                          <td className="py-2 px-3 font-mono font-semibold">{m.month.length === 7 ? formatThaiDate(`${m.month}-01`).slice(3) : m.month}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{m.count}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-orange-700 font-bold">{m.matched_count}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === 'watchlist' ? (
            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <tr>
                    <th className="py-2 px-3.5">Watchlist / หน่วยงาน</th>
                    <th className="py-2 px-3 text-right">ประกาศที่พบทั้งหมด</th>
                    <th className="py-2 px-3 text-right">ตรงคีย์เวิร์ด</th>
                    <th className="py-2 px-3 text-right">ติดดาว</th>
                    <th className="py-2 px-3 text-right">สนใจ / ยื่นซอง</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.by_watchlist || []).length === 0 ? (
                    <tr><td colSpan={5} className="py-10 text-center text-slate-400">ยังไม่มีข้อมูล Watchlist</td></tr>
                  ) : (
                    data.by_watchlist.map((w, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3.5 font-semibold text-slate-900">{w.watchlist_name}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{w.total}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-orange-700 font-bold">{w.matched}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-600">{w.starred}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 font-bold">{w.interested}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <tr>
                    <th className="py-2 px-3.5">วันที่ประกาศ</th>
                    <th className="py-2 px-3">หน่วยงาน / Watchlist</th>
                    <th className="py-2 px-3">รายละเอียดประกาศผลผู้ชนะ</th>
                    <th className="py-2 px-3 text-right">ลิงก์</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.winners || []).length === 0 ? (
                    <tr><td colSpan={4} className="py-10 text-center text-slate-400">ยังไม่มีประกาศผลผู้ชนะในช่วงเวลานี้</td></tr>
                  ) : (
                    data.winners.map((w) => (
                      <tr key={w.id} className="hover:bg-orange-50/30">
                        <td className="py-2 px-3.5 whitespace-nowrap font-mono">{formatThaiDate(w.pub_date)}</td>
                        <td className="py-2 px-3 font-semibold text-slate-800">{w.watchlist_name || '-'}</td>
                        <td className="py-2 px-3">{w.title}</td>
                        <td className="py-2 px-3 text-right">
                          {w.link && (
                            <a href={w.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-orange-700 hover:underline">
                              ดูประกาศ <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
