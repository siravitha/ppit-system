import React, { useCallback, useEffect, useRef, useState } from 'react';
import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import {
  CalendarRange,
  FileSpreadsheet,
  RefreshCw,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  Printer
} from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { fetchSaleSettings } from '../../../client/src/utils/centralData';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PaginationBar, { usePageSize } from '../../../client/src/components/PaginationBar';

const PERIOD_TYPES = [
  { id: 'daily', label: 'รายวัน' },
  { id: 'weekly', label: 'รายสัปดาห์' },
  { id: 'monthly', label: 'รายเดือน' },
  { id: 'yearly', label: 'รายปี' }
];

import { usePagePrint } from '../utils/pagePrint';

export default function PeriodicReportPage({ defaultPeriodType = 'daily', currentUser, notify }) {
  const canExport = currentUser?.role === 'admin' || hasPerm(currentUser, 'can_export');

  const [periodType, setPeriodType] = useState(defaultPeriodType || 'daily');
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [expandedRentalIds, setExpandedRentalIds] = useState(() => new Set());
  const [data, setData] = useState(null);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);

  const [rentalPage, setRentalPage] = useState(1);
  const [rentalPageSize, setRentalPageSize] = usePageSize('periodic_rentals', 10);

  useEffect(() => {
    if (defaultPeriodType) setPeriodType(defaultPeriodType);
  }, [defaultPeriodType]);

  useEffect(() => {
    fetchSaleSettings().then((s) => s && setSettings(s)).catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest(
        `/api/sale/periodic-report?period_type=${encodeURIComponent(periodType)}&as_of=${encodeURIComponent(asOf)}`
      );
      setData(res);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [periodType, asOf, notify]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  async function handleExportExcel() {
    try {
      const url = await buildSecureDownloadUrl(
        `/api/sale/periodic-report/export?period_type=${encodeURIComponent(periodType)}&as_of=${encodeURIComponent(asOf)}`,
        'report'
      );
      window.open(url, '_blank');
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  const pagePrint = usePagePrint('PERIOD-PAGE');
  function handlePrintReport() {
    if (!pagePrint.ready()) return;
    const periodLabel = PERIOD_TYPES.find((p) => p.id === periodType)?.label || 'รายวัน';
    const companyName = settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const win = window.open('', '_blank', 'width=1024,height=760');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อก Pop-up กรุณาอนุญาตเพื่อพิมพ์รายงาน', 'error');
      return;
    }

    const bankRows = (pos.banks || [])
      .map(
        (b) =>
          `<tr><td>${b.bank_name} (${b.account_no || b.account_name || '-'})</td><td class="num">${formatCurrency(b.balance)}</td><td>${formatThaiDate(b.last_date)}</td></tr>`
      )
      .join('');
    const pendingSoRows = (pos.pending_sos || [])
      .map(
        (so) =>
          `<tr><td>[SO รอเปิดบิล] ${so.doc_number} — ${so.customer_name}</td><td class="num">${formatCurrency(so.grand_total)}</td><td>${so.subject || 'รอส่งมอบ/วางบิล'}</td></tr>`
      )
      .join('');
    const pendingPoRows = (pos.pending_pos || [])
      .map(
        (po) =>
          `<tr><td>[${po.doc_type} ค้างลงบิล] ${po.doc_number} — ${po.vendor_name}</td><td class="num">${formatCurrency(po.grand_total)}</td><td>${po.status}</td></tr>`
      )
      .join('');
    const rentalRowsHtml =
      rentals.length === 0
        ? `<tr><td colspan="7" class="center">ยังไม่มีสัญญาเช่า / งวดงานในระบบ</td></tr>`
        : rentals
            .map(
              (r) =>
                `<tr>
                  <td>${r.title}<br/><span class="sub">${r.doc_number} • ${r.customer_name}</span></td>
                  <td class="num">${formatCurrency(r.paid_amount)}</td>
                  <td class="num">${formatCurrency(r.initial_amount)}</td>
                  <td class="num">${formatCurrency(r.billed_amount)}</td>
                  <td class="num bold">${formatCurrency(r.remaining_amount)}</td>
                  <td>${r.latest_invoice_no || '—'}</td>
                  <td class="center">งวดที่ ${r.billed_count}/${r.total_schedules}</td>
                </tr>`
            )
            .join('');

    win.document.open();
    win.document.write(pagePrint.decorate(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>รายงานประจำ (${periodLabel}) ณ วันที่ ${formatThaiDate(asOf)} — PPIT Sale</title>
  <style>
    @page { size: A4 landscape; margin: 22mm 10mm 9mm; }
    body { font-family: "Sarabun", "Tahoma", sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #065f46; padding-bottom: 8px; margin-bottom: 10px; }
    .hdr-title { font-size: 15px; font-weight: 700; }
    .hdr-sub { font-size: 12px; font-weight: 700; color: #065f46; margin-top: 2px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    thead { display: table-header-group; }
    tfoot { display: table-row-group; }
    tr, .sigs { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    .sec-title { font-size: 12px; font-weight: 700; background: #e2e8f0; padding: 5px 8px; border: 1px solid #cbd5e1; border-bottom: none; }
    .num { text-align: right; font-family: ui-monospace, monospace; }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .sub { font-size: 9.5px; color: #475569; }
    .total-row { background: #fef3c7; font-weight: 700; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 22px; text-align: center; page-break-inside: avoid; }
    .sig-line { border-bottom: 1px dotted #475569; height: 32px; width: 220px; margin: 0 auto 6px; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div class="hdr-title">${companyName}</div>
      <div class="hdr-sub">รายงานประจำ (${periodLabel}) — สรุปฐานะการเงิน & ทะเบียนงานเช่า</div>
    </div>
    <div style="text-align:right;">
      <div>ณ วันที่: <strong>${formatThaiDate(asOf)}</strong></div>
      <div class="sub">พิมพ์วันที่: ${formatThaiDate(new Date().toISOString().slice(0, 10))}</div>
    </div>
  </div>

  <div class="grid2">
    <div>
      <div class="sec-title">ลูกหนี้ + เงินค้ำประกัน + เงินสด (แบงก์)</div>
      <table>
        <thead><tr><th>รายการ</th><th class="num">จำนวนเงิน (บาท)</th><th>หมายเหตุ</th></tr></thead>
        <tbody>
          <tr><td class="bold">ลูกหนี้การค้า (AR)</td><td class="num bold">${formatCurrency(pos.ar_balance || 0)}</td><td>${formatThaiDate(asOf)}</td></tr>
          ${bankRows}
          <tr><td>เงินสดย่อยรวม</td><td class="num">${formatCurrency(pos.petty_cash_total || 0)}</td><td>${formatThaiDate(asOf)}</td></tr>
          <tr><td>เงินทดรองหน้างานค้างเคลียร์</td><td class="num">${formatCurrency(pos.cash_advance_total || 0)}</td><td>${formatThaiDate(asOf)}</td></tr>
          <tr><td>เงินประกันผลงานรอรับคืน (AR Retention)</td><td class="num">${formatCurrency(pos.retention_ar || 0)}</td><td>${formatThaiDate(asOf)}</td></tr>
          ${pendingSoRows}
          <tr class="total-row"><td>รวมลูกหนี้ + เงินสด + ค้ำประกัน</td><td class="num">${formatCurrency(pos.total_receivable_all || 0)}</td><td>บาท</td></tr>
        </tbody>
      </table>
    </div>
    <div>
      <div class="sec-title">เจ้าหนี้การค้า + ประกันผลงาน + PO/WO ค้างลงบิล</div>
      <table>
        <thead><tr><th>รายการ</th><th class="num">จำนวนเงิน (บาท)</th><th>หมายเหตุ</th></tr></thead>
        <tbody>
          <tr><td class="bold">เจ้าหนี้การค้า (AP)</td><td class="num bold">${formatCurrency(pos.ap_balance || 0)}</td><td>${formatThaiDate(asOf)}</td></tr>
          <tr><td>เงินประกันผลงานผู้รับเหมาช่วง (AP Retention)</td><td class="num">${formatCurrency(pos.retention_ap || 0)}</td><td>${formatThaiDate(asOf)}</td></tr>
          ${pendingPoRows}
          <tr class="total-row"><td>รวมเจ้าหนี้ + ประกันผลงานค้างจ่าย</td><td class="num">${formatCurrency(pos.total_payable_all || 0)}</td><td>บาท</td></tr>
        </tbody>
      </table>

      <div class="sec-title">เปรียบเทียบฐานะสุทธิ (${periodLabel})</div>
      <table>
        <thead>
          <tr><th>สรุป</th><th class="num">${formatThaiDate(cmp.current_as_of)}</th><th class="num">${formatThaiDate(cmp.previous_as_of)}</th><th class="num">ผลต่าง</th></tr>
        </thead>
        <tbody>
          <tr><td>รวมลูกหนี้ + เงินสด</td><td class="num">${formatCurrency(cmp.current_ar || 0)}</td><td class="num">${formatCurrency(cmp.previous_ar || 0)}</td><td class="num">${(cmp.diff_ar || 0) >= 0 ? '+' : ''}${formatCurrency(cmp.diff_ar || 0)}</td></tr>
          <tr><td>หัก เจ้าหนี้ + ประกันผลงาน</td><td class="num">${formatCurrency(cmp.current_ap || 0)}</td><td class="num">${formatCurrency(cmp.previous_ap || 0)}</td><td class="num">${(cmp.diff_ap || 0) >= 0 ? '+' : ''}${formatCurrency(cmp.diff_ap || 0)}</td></tr>
          <tr class="total-row"><td>คงเหลือสุทธิ</td><td class="num">${formatCurrency(cmp.current_net || 0)}</td><td class="num">${formatCurrency(cmp.previous_net || 0)}</td><td class="num">${(cmp.diff_net || 0) >= 0 ? '+' : ''}${formatCurrency(cmp.diff_net || 0)}</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="sec-title">ทะเบียนงานเช่า / ผ่อนชำระทั้งหมด (${rentals.length} สัญญา)</div>
  <table>
    <thead>
      <tr>
        <th>งานเช่า / โครงการ</th>
        <th class="num">ชำระแล้ว</th>
        <th class="num">ยอดตั้งต้น</th>
        <th class="num">เปิดบิลแล้ว</th>
        <th class="num">คงเหลือ</th>
        <th>เลขที่บิลล่าสุด</th>
        <th class="center">งวดที่</th>
      </tr>
    </thead>
    <tbody>
      ${rentalRowsHtml}
      <tr class="total-row">
        <td>รวมงานเช่าทั้งหมด</td>
        <td class="num">${formatCurrency(rentalSum.paid_amount || 0)}</td>
        <td class="num">${formatCurrency(rentalSum.initial_amount || 0)}</td>
        <td class="num">${formatCurrency(rentalSum.billed_amount || 0)}</td>
        <td class="num">${formatCurrency(rentalSum.remaining_amount || 0)}</td>
        <td colspan="2"></td>
      </tr>
    </tbody>
  </table>

  <div class="sigs">
    <div><div class="sig-line"></div><div>ผู้จัดทำรายงาน</div></div>
    <div><div class="sig-line"></div><div>ผู้อนุมัติ / ผู้บริหาร</div></div>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>
</body>
</html>`));
    win.document.close();
  }

  const pos = data?.position || {};
  const cmp = data?.comparison || {};
  const rentals = data?.rentals || [];
  const rentalSum = data?.rental_summary || {};

  const rentalTotalPages = Math.max(1, Math.ceil(rentals.length / rentalPageSize));
  const safeRentalPage = Math.min(Math.max(1, rentalPage), rentalTotalPages);
  const pagedRentals = rentals.slice((safeRentalPage - 1) * rentalPageSize, safeRentalPage * rentalPageSize);

  function toggleRentalExpand(id) {
    setExpandedRentalIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-emerald-600" />
            11. รายงานประจำ (สรุปฐานะการเงิน & ทะเบียนคุมงวดเช่า)
          </h1>
          <p className="text-xs text-slate-500">
            สรุปยอดลูกหนี้, เงินฝากธนาคาร, เงินค้ำประกัน, เจ้าหนี้, เงินกู้ยืม และทะเบียนคุมงานเช่ารายงวด (รายวัน / รายสัปดาห์ / รายเดือน / รายปี)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 font-semibold">
            {PERIOD_TYPES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodType(p.id)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                  periodType === p.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">ณ วันที่:</span>
            <ThaiDateInput value={asOf} onChange={(e) => setAsOf(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
          </div>
          <HeaderActionsDropdown
            label="รายงาน / ส่งออก"
            items={[
              {
                id: 'refresh',
                label: 'รีเฟรช',
                icon: RefreshCw,
                onClick: loadReport
              },
              {
                id: 'export_excel',
                label: 'ส่งออก Excel',
                icon: FileSpreadsheet,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: handleExportExcel
              },
              {
                id: 'print_a4',
                label: 'พิมพ์รายงาน A4',
                icon: Printer,
                variant: 'primary',
                onClick: handlePrintReport
              }
            ]}
          />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-indigo-500 px-4 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">รวมลูกหนี้ + เงินสด + ค้ำประกัน</div>
          <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums mt-0.5">฿{formatCurrency(pos.total_receivable_all || 0)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-rose-500 px-4 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">รวมเจ้าหนี้ + ประกันผลงานค้างจ่าย</div>
          <div className="text-lg font-bold text-rose-700 font-mono tabular-nums mt-0.5">฿{formatCurrency(pos.total_payable_all || 0)}</div>
        </div>
        <div className={`bg-white rounded-2xl border border-slate-200 border-l-4 px-4 py-2.5 shadow-2xs ${(pos.net_position || 0) >= 0 ? 'border-l-emerald-500' : 'border-l-rose-500'}`}>
          <div className="text-[11px] font-semibold text-slate-500">ฐานะสุทธิ (ลูกหนี้ - เจ้าหนี้)</div>
          <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${(pos.net_position || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            ฿{formatCurrency(pos.net_position || 0)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 px-4 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">งานเช่าคงเหลือรอวางบิล ({rentalSum.count || 0} สัญญา)</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-0.5">฿{formatCurrency(rentalSum.remaining_amount || 0)}</div>
        </div>
      </div>

      {/* Unified Single-Sheet Content */}
      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800">รายงานรวม (ฐานะการเงิน + ทะเบียนงานเช่า + รายละเอียดรายงวด)</span>
          {data?.prev_as_of && (
            <span className="text-[11px] text-slate-500">
              เปรียบเทียบ ณ วันที่ <strong>{formatThaiDate(asOf)}</strong> กับ <strong>{formatThaiDate(data.prev_as_of)}</strong>
            </span>
          )}
        </div>

        <div className="table-fit-hd overflow-y-auto!">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">กำลังประมวลผลรายงานประจำ...</div>
          ) : (
            <div className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                {/* Left: AR + Bank + Guarantee + Personal AR + Pending Billing */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-amber-50 border-b border-slate-200 font-bold text-amber-900 flex items-center justify-between">
                    <span>ลูกหนี้ + เงินค้ำประกัน + เงินสด (แบงก์)</span>
                    <span className="font-mono">฿{formatCurrency(pos.total_receivable_all || 0)}</span>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr>
                        <th className="py-2 px-3">รายการ</th>
                        <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                        <th className="py-2 px-3">หมายเหตุ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 font-semibold text-slate-900">ลูกหนี้การค้า (AR)</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-700">฿{formatCurrency(pos.ar_balance || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      {(pos.banks || []).map((b) => (
                        <tr key={b.id}>
                          <td className="py-2 px-3">{b.bank_name} ({b.account_no || b.account_name})</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(b.balance)}</td>
                          <td className="py-2 px-3 text-slate-500">{formatThaiDate(b.last_date)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="py-2 px-3">เงินสดย่อยรวม</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(pos.petty_cash_total || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3">เงินทดรองหน้างานค้างเคลียร์</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(pos.cash_advance_total || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3">เงินประกันผลงานรอรับคืน (AR Retention)</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">฿{formatCurrency(pos.retention_ar || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      {(pos.pending_sos || []).map((so) => (
                        <tr key={`so-${so.id}`}>
                          <td className="py-2 px-3 text-slate-700">[SO รอเปิดบิล] {so.doc_number} — {so.customer_name}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">฿{formatCurrency(so.grand_total)}</td>
                          <td className="py-2 px-3 text-slate-400">{so.subject || 'รอส่งมอบ/วางบิล'}</td>
                        </tr>
                      ))}
                      <tr className="bg-orange-50 font-bold text-slate-900">
                        <td className="py-2 px-3">รวมลูกหนี้ + เงินสด + ค้ำประกัน</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-700">฿{formatCurrency(pos.total_receivable_all || 0)}</td>
                        <td className="py-2 px-3">บาท</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Right: AP + Retention + Open PO/WO */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-rose-50 border-b border-slate-200 font-bold text-rose-900 flex items-center justify-between">
                    <span>เจ้าหนี้การค้า + ประกันผลงาน + PO/WO ค้างลงบิล</span>
                    <span className="font-mono">฿{formatCurrency(pos.total_payable_all || 0)}</span>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr>
                        <th className="py-2 px-3">รายการ</th>
                        <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                        <th className="py-2 px-3">หมายเหตุ / สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 font-semibold text-slate-900">เจ้าหนี้การค้า (AP)</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">฿{formatCurrency(pos.ap_balance || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3">เงินประกันผลงานผู้รับเหมาช่วง (AP Retention)</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-amber-800">฿{formatCurrency(pos.retention_ap || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      {(pos.pending_pos || []).map((po) => (
                        <tr key={`po-${po.id}`}>
                          <td className="py-2 px-3 text-slate-700">[{po.doc_type} ค้างลงบิล] {po.doc_number} — {po.vendor_name}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">฿{formatCurrency(po.grand_total)}</td>
                          <td className="py-2 px-3 text-slate-400">{po.status}</td>
                        </tr>
                      ))}
                      <tr className="bg-amber-50/70 font-bold">
                        <td className="py-2 px-3">รวมเจ้าหนี้ + ประกันผลงานค้างจ่าย</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-700">฿{formatCurrency(pos.total_payable_all || 0)}</td>
                        <td className="py-2 px-3">บาท</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Comparison Strip */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-3.5 py-2 bg-indigo-50 border-b border-slate-200 font-bold text-indigo-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" /> สรุปเปรียบเทียบฐานะสุทธิ ({PERIOD_TYPES.find((p) => p.id === periodType)?.label})
                </div>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="py-2 px-3">สรุป</th>
                      <th className="py-2 px-3 text-right">{formatThaiDate(cmp.current_as_of)}</th>
                      <th className="py-2 px-3 text-right">{formatThaiDate(cmp.previous_as_of)}</th>
                      <th className="py-2 px-3 text-right">ผลต่าง (ลดลง / เพิ่มขึ้น)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    <tr>
                      <td className="py-2 px-3 font-sans font-semibold">ลูกหนี้ + เงินสด + ค้ำประกัน</td>
                      <td className="py-2 px-3 text-right">฿{formatCurrency(cmp.current_ar || 0)}</td>
                      <td className="py-2 px-3 text-right">฿{formatCurrency(cmp.previous_ar || 0)}</td>
                      <td className={`py-2 px-3 text-right font-bold ${(cmp.diff_ar || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {(cmp.diff_ar || 0) >= 0 ? '+' : ''}฿{formatCurrency(cmp.diff_ar || 0)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans font-semibold">หัก เจ้าหนี้ + เงินกู้ยืม</td>
                      <td className="py-2 px-3 text-right">฿{formatCurrency(cmp.current_ap || 0)}</td>
                      <td className="py-2 px-3 text-right">฿{formatCurrency(cmp.previous_ap || 0)}</td>
                      <td className={`py-2 px-3 text-right font-bold ${(cmp.diff_ap || 0) <= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {(cmp.diff_ap || 0) >= 0 ? '+' : ''}฿{formatCurrency(cmp.diff_ap || 0)}
                      </td>
                    </tr>
                    <tr className="bg-slate-100 font-bold">
                      <td className="py-2 px-3 font-sans">คงเหลือสุทธิ</td>
                      <td className="py-2 px-3 text-right text-indigo-700">฿{formatCurrency(cmp.current_net || 0)}</td>
                      <td className="py-2 px-3 text-right">฿{formatCurrency(cmp.previous_net || 0)}</td>
                      <td className={`py-2 px-3 text-right ${(cmp.diff_net || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {(cmp.diff_net || 0) >= 0 ? '+' : ''}฿{formatCurrency(cmp.diff_net || 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Unified Section 2 & 3: ทะเบียนงานเช่า + กางดูรายละเอียดรายงวด */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-3.5 py-2 bg-sky-50 border-b border-slate-200 font-bold text-sky-950 flex flex-wrap items-center justify-between gap-2">
                  <span>ทะเบียนงานเช่า & รายละเอียดรายงวด ({rentals.length} สัญญา)</span>
                  <span className="text-[11px] font-normal text-sky-800">คลิกที่แถวสัญญาเพื่อกางดูตารางงวดที่ 1..N ได้ทันที</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 px-3 w-8" />
                        <th className="py-2 px-3">งานเช่า / โครงการ</th>
                        <th className="py-2 px-3 text-right">ชำระแล้ว</th>
                        <th className="py-2 px-3 text-right">ยอดตั้งต้น</th>
                        <th className="py-2 px-3 text-right">เปิดบิลแล้ว</th>
                        <th className="py-2 px-3 text-right">คงเหลือ</th>
                        <th className="py-2 px-3">เลขที่บิลล่าสุด</th>
                        <th className="py-2 px-3 text-center">งวดที่</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rentals.length === 0 ? (
                        <tr><td colSpan={8} className="py-10 text-center text-slate-400">ยังไม่มีสัญญาเช่า / งวดงานในระบบ</td></tr>
                      ) : (
                        pagedRentals.map((r) => {
                          const isOpen = expandedRentalIds.has(r.id);
                          return (
                            <React.Fragment key={r.id}>
                              <tr onClick={() => toggleRentalExpand(r.id)} className="hover:bg-slate-50 cursor-pointer">
                                <td className="py-2 px-3 text-slate-400">
                                  {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                </td>
                                <td className="py-2 px-3">
                                  <div className="font-semibold text-slate-900">{r.title}</div>
                                  <div className="text-[10px] text-slate-500">{r.doc_number} • {r.customer_name}</div>
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">฿{formatCurrency(r.paid_amount)}</td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(r.initial_amount)}</td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-700">฿{formatCurrency(r.billed_amount)}</td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-800">฿{formatCurrency(r.remaining_amount)}</td>
                                <td className="py-2 px-3 font-mono text-slate-700">{r.latest_invoice_no || '—'}</td>
                                <td className="py-2 px-3 text-center font-mono">
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                                    งวดที่ {r.billed_count}/{r.total_schedules}
                                  </span>
                                </td>
                              </tr>
                              {isOpen && (
                                <tr className="bg-slate-50/70">
                                  <td colSpan={8} className="p-3">
                                    <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
                                      <table className="w-full text-left border-collapse text-[11px]">
                                        <thead className="bg-slate-100 border-b border-slate-200 text-slate-600">
                                          <tr>
                                            <th className="py-1.5 px-2.5">งวดที่</th>
                                            <th className="py-1.5 px-2.5 text-right">ยอด/งวด</th>
                                            <th className="py-1.5 px-2.5">เลขที่ INV</th>
                                            <th className="py-1.5 px-2.5 text-center">วางบิล (1/0)</th>
                                            <th className="py-1.5 px-2.5 text-center">จ่ายแล้ว (1/0)</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                          {r.schedules.map((sc) => (
                                            <tr key={sc.id}>
                                              <td className="py-1.5 px-2.5 font-medium">{sc.title}</td>
                                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">฿{formatCurrency(sc.amount)}</td>
                                              <td className="py-1.5 px-2.5 font-mono text-indigo-700">{sc.billed_doc_number || '—'}</td>
                                              <td className="py-1.5 px-2.5 text-center font-mono">{sc.billed_flag}</td>
                                              <td className={`py-1.5 px-2.5 text-center font-mono font-bold ${sc.paid_flag ? 'text-emerald-700' : 'text-rose-600'}`}>
                                                {sc.paid_flag}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={rentals.length}
                  currentPage={safeRentalPage}
                  pageSize={rentalPageSize}
                  onPageChange={setRentalPage}
                  onPageSizeChange={setRentalPageSize}
                  compact
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
