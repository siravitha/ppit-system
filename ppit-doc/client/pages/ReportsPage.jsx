import React, { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Filter,
  RotateCcw,
  Building2,
  ShieldCheck,
  Truck,
  CalendarDays,
  Mail,
  Users,
  AlertTriangle,
  ClipboardCheck,
  FileOutput,
  FolderOpen
} from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { formatCurrency, formatNumber, formatThaiDate, statusBadgeClass } from '../../../client/src/utils/format';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

const REPORT_TABS = [
  { id: 'contracts_overview', label: '1. สรุปสัญญา & มูลค่า', icon: Building2 },
  { id: 'guarantee_control', label: '2. คุมหลักประกัน', icon: ShieldCheck },
  { id: 'delivery_payment', label: '3. ส่งมอบ & รับเงิน', icon: Truck },
  { id: 'billing_schedule', label: '4. งวดงาน / ค่าเช่า', icon: CalendarDays },
  { id: 'sarabun_summary', label: '5. งานสารบรรณ', icon: Mail },
  { id: 'staff_performance', label: '6. ผลงานรายบุคคล', icon: Users },
  { id: 'penalty_risk', label: '7. เสี่ยงค่าปรับ', icon: AlertTriangle },
  { id: 'completeness_audit', label: '8. ความครบถ้วน', icon: ClipboardCheck },
  { id: 'approval_sla', label: '9. ประสิทธิภาพอนุมัติ (SLA)', icon: ShieldCheck },
  { id: 'partner_activity', label: '10. สรุปคู่ค้า 360°', icon: Building2 }
];

const EMPTY_FILTERS = {
  budget_year: '',
  agency: '',
  contract_type: '',
  responsible_person: '',
  date_from: '',
  date_to: ''
};

export default function ReportsPage({
  companyInfo = {},
  currentUser,
  initialTab = 'contracts_overview',
  onOpenContract,
  onDraftGuaranteeReturn,
  notify
}) {
  const [activeReport, setActiveReport] = useState(initialTab || 'contracts_overview');
  const [overviewSubTab, setOverviewSubTab] = useState('agency'); // 'agency' | 'year' | 'type'
  const [staffSubTab, setStaffSubTab] = useState('owners'); // 'owners' | 'employees'
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reportPage, setReportPage] = useState(1);

  const tableWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableWrapRef, {
    rowHeight: 40,
    headerHeight: 36,
    buffer: 6,
    minRows: 4,
    watch: `${activeReport}_${overviewSubTab}_${staffSubTab}_${Boolean(data)}`
  });

  async function loadReports(activeFilters = filters) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(activeFilters)) {
        if (v) params.set(k, v);
      }
      const res = await apiRequest(`/api/reports/summary?${params.toString()}`);
      setData(res);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports(filters);
  }, [filters.budget_year, filters.agency, filters.contract_type, filters.responsible_person]);

  useEffect(() => {
    setReportPage(1);
  }, [activeReport, overviewSubTab, staffSubTab, pageSize]);

  async function handleExportExcel() {
    try {
      const url = await buildSecureDownloadUrl(
        `/api/reports/export/${activeReport}`,
        filters,
        { scope: 'report', target: activeReport, inline: false }
      );
      window.open(url, '_blank');
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function handlePrintA4() {
    const el = document.getElementById('report-printable-area');
    if (!el) return window.print();
    const tabMeta = REPORT_TABS.find((t) => t.id === activeReport);
    const orgName = companyInfo.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const orgAddr = companyInfo.company_address || '';
    const orgLogo = companyInfo.company_logo || '';
    const todayStr = formatThaiDate(new Date().toISOString().slice(0, 10));

    const printWin = window.open('', '_blank', 'width=1024,height=900');
    if (!printWin) return window.print();
    printWin.document.open();
    printWin.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${tabMeta?.label || 'รายงาน'} - ${orgName}</title>
  <link rel="stylesheet" href="${window.location.origin}/fonts/fonts.css" />
  <style>
    @page { size: A4 landscape; margin: 27mm 15mm 14mm; }
    body { font-family: 'Sarabun', 'Noto Sans Thai', sans-serif; color: #0f172a; font-size: 12pt; margin: 0; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 8px; margin-bottom: 14px; }
    .hdr-left { display: flex; align-items: center; gap: 12px; }
    .hdr-logo { max-height: 46px; max-width: 80px; object-fit: contain; }
    .org { font-size: 15pt; font-weight: 700; }
    .sub { font-size: 10pt; color: #475569; }
    .r-title { font-size: 14pt; font-weight: 700; color: #1e3a8a; margin-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5pt; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .no-print { display: none !important; }
    .print-only { display: block !important; }
    .sign-footer { margin-top: 28px; display: flex; justify-content: flex-end; gap: 60px; font-size: 11pt; }
    .sign-box { text-align: center; min-width: 180px; }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="hdr-left">
      ${orgLogo ? `<img src="${orgLogo}" class="hdr-logo" />` : ''}
      <div>
        <div class="org">${orgName}</div>
        ${orgAddr ? `<div class="sub">${orgAddr.replace(/\n/g, ' ')}</div>` : ''}
      </div>
    </div>
    <div style="text-align:right; font-size:10pt; color:#475569;">
      <div>พิมพ์เมื่อ: ${todayStr}</div>
      <div>ผู้จัดทำ: ${currentUser?.full_name || '-'}</div>
    </div>
  </div>
  <div class="r-title">${tabMeta?.label || 'รายงาน'}</div>
  ${el.innerHTML}
  <div class="sign-footer">
    <div class="sign-box">
      <div style="height:36px;"></div>
      <div>(..................................................)</div>
      <div>ผู้จัดทำรายงาน</div>
    </div>
    <div class="sign-box">
      <div style="height:36px;"></div>
      <div>(..................................................)</div>
      <div>ผู้ตรวจสอบ / ผู้อนุมัติ</div>
    </div>
  </div>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`);
    printWin.document.close();
  }

  const facets = data?.facets || { years: [], agencies: [], types: [], owners: [] };

  function getActiveRows() {
    if (!data) return [];
    switch (activeReport) {
      case 'contracts_overview':
        if (overviewSubTab === 'year') return data.contracts_overview.by_year || [];
        if (overviewSubTab === 'type') return data.contracts_overview.by_type || [];
        return data.contracts_overview.by_agency || [];
      case 'guarantee_control':
        return data.guarantee_control.rows || [];
      case 'delivery_payment':
        return data.delivery_payment.rows || [];
      case 'billing_schedule':
        return data.billing_schedule.rows || [];
      case 'sarabun_summary':
        return data.sarabun_summary.by_category || [];
      case 'staff_performance':
        return staffSubTab === 'employees'
          ? data.staff_performance.by_employee || []
          : data.staff_performance.by_contract_owner || [];
      case 'penalty_risk':
        return data.penalty_risk.rows || [];
      case 'completeness_audit':
        return data.completeness_audit.rows || [];
      case 'approval_sla':
        return data.approval_sla?.rows || [];
      case 'partner_activity':
        return data.partner_activity?.rows || [];
      default:
        return [];
    }
  }

  function renderKpis() {
    if (!data) return null;
    switch (activeReport) {
      case 'contracts_overview':
        return (
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">สัญญาทั้งหมด (ไม่รวมยกเลิก)</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">{formatNumber(data.contracts_overview.active_count)} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">มูลค่าสัญญารวม</span>
              <span className="text-lg font-bold text-emerald-700 tabular-nums">฿{formatCurrency(data.contracts_overview.total_value)}</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">หน่วยงานคู่สัญญา</span>
              <span className="text-lg font-bold text-indigo-700 tabular-nums">{formatNumber(data.contracts_overview.by_agency.length)} หน่วยงาน</span>
            </div>
          </div>
        );
      case 'guarantee_control':
        return (
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-slate-500">วางค้ำประกันอยู่</div>
                <div className="text-[10px] text-slate-400 tabular-nums">฿{formatCurrency(data.guarantee_control.held_amount)}</div>
              </div>
              <span className="text-lg font-bold text-amber-700 tabular-nums">{data.guarantee_control.held_count}</span>
            </div>
            <div className="bg-rose-50 rounded-xl px-3.5 py-2 border border-rose-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-rose-700 font-medium">ครบประกัน พร้อมขอคืน</span>
              <span className="text-lg font-bold text-rose-900 tabular-nums">{data.guarantee_control.ready_count} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">ทำเรื่องขอคืนแล้ว</span>
              <span className="text-lg font-bold text-indigo-700 tabular-nums">{data.guarantee_control.requested_count} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">ได้รับคืนแล้ว</span>
              <span className="text-base font-bold text-emerald-700 tabular-nums">฿{formatCurrency(data.guarantee_control.returned_amount)}</span>
            </div>
          </div>
        );
      case 'delivery_payment':
        return (
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-rose-50 rounded-xl px-3.5 py-2 border border-rose-200 flex items-center justify-between">
              <span className="text-[11px] text-rose-700">เลยกำหนดส่งมอบ</span>
              <span className="text-lg font-bold text-rose-900 tabular-nums">{data.delivery_payment.overdue_delivery} ฉบับ</span>
            </div>
            <div className="bg-amber-50 rounded-xl px-3.5 py-2 border border-amber-200 flex items-center justify-between">
              <span className="text-[11px] text-amber-700">ส่งมอบแล้ว รอตรวจรับ</span>
              <span className="text-lg font-bold text-amber-900 tabular-nums">{data.delivery_payment.pending_inspection} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">ยอดคงค้างรับเงิน</span>
              <span className="text-base font-bold text-indigo-700 tabular-nums">฿{formatCurrency(data.delivery_payment.pending_payment_value)}</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">รับเงินครบแล้ว</span>
              <span className="text-base font-bold text-emerald-700 tabular-nums">฿{formatCurrency(data.delivery_payment.collected_value)}</span>
            </div>
          </div>
        );
      case 'billing_schedule':
        return (
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">จำนวนงวดทั้งหมด</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">{data.billing_schedule.total_installments} งวด</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">รับเงินแล้ว</span>
              <span className="text-lg font-bold text-emerald-700 tabular-nums">฿{formatCurrency(data.billing_schedule.paid_amount)}</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">รอวางบิล / รอรับเงิน</span>
              <span className="text-lg font-bold text-amber-700 tabular-nums">฿{formatCurrency(data.billing_schedule.pending_amount)}</span>
            </div>
          </div>
        );
      case 'sarabun_summary':
        return (
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">หนังสือออกทั้งหมด</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">{data.sarabun_summary.outgoing_total} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">ลงนามดิจิทัลแล้ว</span>
              <span className="text-lg font-bold text-emerald-700 tabular-nums">{data.sarabun_summary.outgoing_approved} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">หนังสือรับทั้งหมด</span>
              <span className="text-lg font-bold text-indigo-700 tabular-nums">{data.sarabun_summary.incoming_total} ฉบับ</span>
            </div>
            <div className="bg-amber-50 rounded-xl px-3.5 py-2 border border-amber-200 flex items-center justify-between">
              <span className="text-[11px] text-amber-800">หนังสือรับรอตอบกลับ</span>
              <span className="text-lg font-bold text-amber-900 tabular-nums">{data.sarabun_summary.incoming_unreplied} ฉบับ</span>
            </div>
          </div>
        );
      case 'penalty_risk':
        return (
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">สัญญาที่ต้องเฝ้าระวัง</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">{data.penalty_risk.total_at_risk} ฉบับ</span>
            </div>
            <div className="bg-rose-50 rounded-xl px-3.5 py-2 border border-rose-200 flex items-center justify-between">
              <span className="text-xs text-rose-700">ส่งมอบล่าช้ากว่ากำหนดแล้ว</span>
              <span className="text-lg font-bold text-rose-900 tabular-nums">{data.penalty_risk.already_late_count} ฉบับ</span>
            </div>
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">ประมาณการค่าปรับสะสม</span>
              <span className="text-lg font-bold text-rose-700 tabular-nums">฿{formatCurrency(data.penalty_risk.total_estimated_penalty)}</span>
            </div>
          </div>
        );
      case 'completeness_audit':
        return (
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">ความสมบูรณ์ของข้อมูล</span>
              <span className="text-lg font-bold text-indigo-700 tabular-nums">{data.completeness_audit.completion_pct}%</span>
            </div>
            <div className="bg-emerald-50 rounded-xl px-3.5 py-2 border border-emerald-200 flex items-center justify-between">
              <span className="text-xs text-emerald-700">กรอกข้อมูลครบแล้ว</span>
              <span className="text-lg font-bold text-emerald-900 tabular-nums">{data.completeness_audit.complete_count} ฉบับ</span>
            </div>
            <div className="bg-amber-50 rounded-xl px-3.5 py-2 border border-amber-200 flex items-center justify-between">
              <span className="text-xs text-amber-800">ยังกรอกข้อมูลไม่ครบ</span>
              <span className="text-lg font-bold text-amber-900 tabular-nums">{data.completeness_audit.incomplete_count} ฉบับ</span>
            </div>
          </div>
        );
      case 'approval_sla':
        return (
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">ติดตามทั้งหมด</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">{data.approval_sla?.total_tracked || 0}</span>
            </div>
            <div className="bg-emerald-50 rounded-xl px-3.5 py-2 border border-emerald-200 flex items-center justify-between">
              <span className="text-xs text-emerald-700">อนุมัติแล้ว</span>
              <span className="text-lg font-bold text-emerald-900 tabular-nums">{data.approval_sla?.approved_count || 0}</span>
            </div>
            <div className="bg-amber-50 rounded-xl px-3.5 py-2 border border-amber-200 flex items-center justify-between">
              <span className="text-xs text-amber-800">ค้างรออนุมัติ</span>
              <span className="text-lg font-bold text-amber-900 tabular-nums">{data.approval_sla?.pending_count || 0}</span>
            </div>
            <div className="bg-indigo-50 rounded-xl px-3.5 py-2 border border-indigo-200 flex items-center justify-between">
              <span className="text-xs text-indigo-700">เฉลี่ยอนุมัติ (ชม.)</span>
              <span className="text-lg font-bold text-indigo-900 tabular-nums">{data.approval_sla?.avg_hours || 0} ชม.</span>
            </div>
          </div>
        );
      case 'partner_activity':
        return (
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-white rounded-xl px-3.5 py-2 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">คู่ค้าที่มีความเคลื่อนไหว</span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">{data.partner_activity?.total_active_partners || 0} ราย</span>
            </div>
            <div className="bg-emerald-50 rounded-xl px-3.5 py-2 border border-emerald-200 flex items-center justify-between">
              <span className="text-xs text-emerald-700">มูลค่าสัญญารวม</span>
              <span className="text-lg font-bold text-emerald-900 tabular-nums">฿{formatCurrency(data.partner_activity?.total_value || 0)}</span>
            </div>
            <div className="bg-amber-50 rounded-xl px-3.5 py-2 border border-amber-200 flex items-center justify-between">
              <span className="text-xs text-amber-800">หลักประกันค้างคืนรวม</span>
              <span className="text-lg font-bold text-amber-900 tabular-nums">฿{formatCurrency(data.partner_activity?.total_active_guarantee || 0)}</span>
            </div>
          </div>
        );
      default:
        return null;
    }
  }

  function renderTable(rows) {
    if (activeReport === 'contracts_overview') {
      const firstHeader =
        overviewSubTab === 'year' ? 'ปีงบประมาณ' : overviewSubTab === 'type' ? 'ประเภทสัญญา' : 'หน่วยงาน';
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-4">{firstHeader}</th>
              <th className="py-2 px-4 text-right">จำนวน</th>
              <th className="py-2 px-4 text-right">มูลค่า (บาท)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={3} className="py-8 text-center text-slate-400">ยังไม่มีข้อมูล</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.name} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-medium text-slate-800 truncate max-w-[420px]">
                    {overviewSubTab === 'year' ? `ปี ${r.name}` : r.name}
                  </td>
                  <td className="py-2 px-4 text-right font-semibold tabular-nums">{r.count}</td>
                  <td className="py-2 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                    {formatCurrency(r.total_value)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'guarantee_control') {
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-3">สัญญาเลขที่</th>
              <th className="py-2 px-3">หน่วยงาน</th>
              <th className="py-2 px-3">ประเภท / ธนาคาร</th>
              <th className="py-2 px-3 text-right">ยอดค้ำ (บาท)</th>
              <th className="py-2 px-3">วันหมดรับประกัน</th>
              <th className="py-2 px-3">สถานะ</th>
              <th className="py-2 px-3 text-right no-print">ดำเนินการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">ยังไม่มีรายการหลักประกันสัญญา</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-indigo-700 whitespace-nowrap">{r.contract_no}</td>
                  <td className="py-2 px-3 truncate max-w-[220px]" title={r.agency}>{r.agency}</td>
                  <td className="py-2 px-3 truncate max-w-[220px]">
                    <div>{r.guarantee_type} {r.guarantee_bank ? `(${r.guarantee_bank})` : ''}</div>
                    {(r.guarantee_book_no || r.guarantee_no) && (
                      <div className="text-[11px] text-slate-500 truncate">
                        {[r.guarantee_book_no ? `เล่มที่ ${r.guarantee_book_no}` : '', r.guarantee_no ? `เลขที่ ${r.guarantee_no}` : ''].filter(Boolean).join(' ')}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatCurrency(r.guarantee_amount)}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(r.warranty_end_date)}</td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-medium ${statusBadgeClass(r.guarantee_status)}`}>
                      {r.guarantee_status}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right no-print whitespace-nowrap">
                    {r.guarantee_status === 'วางค้ำอยู่' && onDraftGuaranteeReturn && (
                      <button
                        onClick={() => apiRequest(`/api/contracts/${r.id}`).then((res) => res.data && onDraftGuaranteeReturn(res.data))}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-semibold cursor-pointer"
                      >
                        <FileOutput className="w-3 h-3" />
                        ขอคืนค้ำ
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'delivery_payment') {
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-3">สัญญาเลขที่</th>
              <th className="py-2 px-3">หน่วยงาน</th>
              <th className="py-2 px-3 text-right">มูลค่า (บาท)</th>
              <th className="py-2 px-3">กำหนดส่งมอบ</th>
              <th className="py-2 px-3">ส่งมอบจริง</th>
              <th className="py-2 px-3">ตรวจรับ</th>
              <th className="py-2 px-3">สถานะรับเงิน</th>
              <th className="py-2 px-3">ขั้นตอนปัจจุบัน</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={8} className="py-8 text-center text-slate-400">ยังไม่มีข้อมูล</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-indigo-700 whitespace-nowrap">{r.contract_no}</td>
                  <td className="py-2 px-3 truncate max-w-[200px]" title={r.agency}>{r.agency}</td>
                  <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatCurrency(r.contract_value)}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(r.delivery_date)}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(r.actual_delivery_date)}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(r.inspection_date)}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{r.payment_status}</td>
                  <td className="py-2 px-3 font-medium whitespace-nowrap">{r.stage}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'billing_schedule') {
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-4">สัญญาเลขที่</th>
              <th className="py-2 px-4">หน่วยงาน</th>
              <th className="py-2 px-4">งวดที่ / รายละเอียด</th>
              <th className="py-2 px-4">ครบกำหนด</th>
              <th className="py-2 px-4 text-right">จำนวนเงิน (บาท)</th>
              <th className="py-2 px-4">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-400">ยังไม่มีรายการงวดงาน/งวดค่าเช่า</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-semibold text-indigo-700 whitespace-nowrap">{r.contract_no}</td>
                  <td className="py-2 px-4 truncate max-w-[200px]" title={r.agency}>{r.agency}</td>
                  <td className="py-2 px-4 truncate max-w-[240px]">#{r.installment_no} {r.title}</td>
                  <td className="py-2 px-4 whitespace-nowrap">{formatThaiDate(r.due_date)}</td>
                  <td className="py-2 px-4 text-right font-semibold tabular-nums">{formatCurrency(r.amount)}</td>
                  <td className="py-2 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] ${statusBadgeClass(r.status)}`}>{r.status}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'sarabun_summary') {
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-4">อักษรย่อ</th>
              <th className="py-2 px-4">หมวดหนังสือออก</th>
              <th className="py-2 px-4 text-right">ทั้งหมด</th>
              <th className="py-2 px-4 text-right">ลงนามแล้ว</th>
              <th className="py-2 px-4 text-right">รออนุมัติ</th>
              <th className="py-2 px-4 text-right">ยกเลิก (Void)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.category} className="hover:bg-slate-50">
                <td className="py-2 px-4 font-bold text-indigo-700">{r.code}</td>
                <td className="py-2 px-4 font-medium">{r.category}</td>
                <td className="py-2 px-4 text-right font-semibold tabular-nums">{r.total}</td>
                <td className="py-2 px-4 text-right text-emerald-700 font-semibold tabular-nums">{r.approved}</td>
                <td className="py-2 px-4 text-right text-amber-700 font-semibold tabular-nums">{r.pending}</td>
                <td className="py-2 px-4 text-right text-rose-600 font-semibold tabular-nums">{r.voided}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'staff_performance') {
      if (staffSubTab === 'employees') {
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-2 px-4">ชื่อ-นามสกุล</th>
                <th className="py-2 px-4">ตำแหน่ง</th>
                <th className="py-2 px-4 text-right">จัดทำ (ฉบับ)</th>
                <th className="py-2 px-4 text-right">ลงนามอนุมัติ (ฉบับ)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-medium">{e.full_name}</td>
                  <td className="py-2 px-4 text-slate-500">{e.position || '-'}</td>
                  <td className="py-2 px-4 text-right font-semibold tabular-nums">{e.created_docs}</td>
                  <td className="py-2 px-4 text-right font-semibold text-indigo-700 tabular-nums">{e.approved_docs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      }
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-4">ผู้รับผิดชอบ</th>
              <th className="py-2 px-4 text-right">จำนวนสัญญา</th>
              <th className="py-2 px-4 text-right">มูลค่ารวม (บาท)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.name} className="hover:bg-slate-50">
                <td className="py-2 px-4 font-medium">{r.name}</td>
                <td className="py-2 px-4 text-right font-semibold tabular-nums">{r.contract_count}</td>
                <td className="py-2 px-4 text-right font-semibold text-emerald-700 tabular-nums">{formatCurrency(r.contract_value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'penalty_risk') {
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-3">สัญญาเลขที่</th>
              <th className="py-2 px-3">หน่วยงาน</th>
              <th className="py-2 px-3">กำหนดส่งมอบ</th>
              <th className="py-2 px-3 text-right">ค่าปรับ (%/วัน)</th>
              <th className="py-2 px-3 text-right">ล่าช้า (วัน)</th>
              <th className="py-2 px-3 text-right">ประมาณการค่าปรับ</th>
              <th className="py-2 px-3">ระดับความเสี่ยง</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-emerald-600 font-medium">ไม่มีสัญญาที่เสี่ยงค่าปรับล่าช้าในขณะนี้</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-indigo-700 whitespace-nowrap">{r.contract_no}</td>
                  <td className="py-2 px-3 truncate max-w-[200px]" title={r.agency}>{r.agency}</td>
                  <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(r.delivery_date)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{r.penalty_rate || '-'}%</td>
                  <td className="py-2 px-3 text-right font-bold text-rose-600 tabular-nums">{r.late_days}</td>
                  <td className="py-2 px-3 text-right font-bold text-rose-700 tabular-nums">฿{formatCurrency(r.estimated_penalty)}</td>
                  <td className="py-2 px-3 font-semibold whitespace-nowrap">{r.risk_level}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'completeness_audit') {
      return (
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
            <tr>
              <th className="py-2 px-3">เลขที่</th>
              <th className="py-2 px-3">สัญญาเลขที่</th>
              <th className="py-2 px-3">หน่วยงาน</th>
              <th className="py-2 px-3">ข้อมูลที่ยังขาด</th>
              <th className="py-2 px-3 text-right no-print">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="py-8 text-center text-emerald-600 font-medium">ข้อมูลสัญญาครบถ้วนทุกฉบับแล้ว!</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold whitespace-nowrap">{r.ref_no || '-'}</td>
                  <td className="py-2 px-3 font-semibold text-indigo-700 whitespace-nowrap">{r.contract_no}</td>
                  <td className="py-2 px-3 truncate max-w-[200px]" title={r.agency}>{r.agency}</td>
                  <td className="py-2 px-3 max-w-[320px]">
                    <div className="flex flex-wrap gap-1">
                      {r.missing_fields.slice(0, 4).map((f) => (
                        <span key={f} className="px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px]">
                          {f}
                        </span>
                      ))}
                      {r.missing_fields.length > 4 && (
                        <span className="text-[10px] text-amber-700 font-semibold">+{r.missing_fields.length - 4}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right no-print whitespace-nowrap">
                    <button
                      onClick={() => onOpenContract?.(r.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      เปิดแฟ้ม
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'approval_sla') {
      return (
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
            <tr>
              <th className="py-2.5 px-4">เลขที่หนังสือ / วันที่</th>
              <th className="py-2.5 px-4">เรื่อง</th>
              <th className="py-2.5 px-4">ผู้อนุมัติ</th>
              <th className="py-2.5 px-4 text-center">สถานะ</th>
              <th className="py-2.5 px-4 text-right">ระยะเวลา (ชม. / วัน)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="py-10 text-center text-slate-400">ยังไม่มีรายการติดตาม SLA การอนุมัติ</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-4 whitespace-nowrap">
                    <div className="font-mono font-bold text-slate-900">{r.doc_number}</div>
                    <div className="text-[10px] text-slate-400">{formatThaiDate(r.doc_date)}</div>
                  </td>
                  <td className="py-2 px-4 font-medium text-slate-800">{r.subject}</td>
                  <td className="py-2 px-4">{r.approver_name}</td>
                  <td className="py-2 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusBadgeClass(r.approval_status)}`}>
                      {r.approval_status}
                    </span>
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold">{r.elapsed_hours} ชม. ({r.elapsed_days} วัน)</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (activeReport === 'partner_activity') {
      return (
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
            <tr>
              <th className="py-2.5 px-4">รหัส / หน่วยงาน & คู่ค้า</th>
              <th className="py-2.5 px-4 text-center">ภาคส่วน</th>
              <th className="py-2.5 px-4 text-right">สัญญา</th>
              <th className="py-2.5 px-4 text-right">มูลค่าสัญญารวม</th>
              <th className="py-2.5 px-4 text-right">รับ / ออก</th>
              <th className="py-2.5 px-4 text-right">หลักประกันค้างคืน</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-slate-400">ยังไม่มีข้อมูลกิจกรรมคู่ค้า</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-4">
                    <div className="font-semibold text-slate-900">{r.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{r.partner_code} • {r.province}</div>
                  </td>
                  <td className="py-2 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${r.sector === 'government' ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {r.sector === 'government' ? 'ภาครัฐ' : 'เอกชน'}
                    </span>
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-bold">{r.contract_count}</td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">฿{formatCurrency(r.total_contract_value)}</td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums">{r.incoming_count} / {r.outgoing_count}</td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">฿{formatCurrency(r.active_guarantee_amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    return null;
  }

  const activeRows = getActiveRows();
  const totalPages = Math.max(1, Math.ceil(activeRows.length / pageSize));
  const safePage = Math.min(Math.max(1, reportPage), totalPages);
  const pagedRows = activeRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="page-fit-hd">
      {/* Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">ศูนย์รายงานผู้บริหารและปฏิบัติการ</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            สรุปข้อมูลสัญญา หลักประกัน ค่าปรับ งานสารบรรณ และผลงาน พร้อมพิมพ์ A4 และ Export Excel
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handlePrintA4}
            disabled={loading || !data}
            className="btn-secondary py-1.5! min-h-8!"
          >
            <Printer className="w-3.5 h-3.5 text-indigo-600" />
            พิมพ์รายงาน A4
          </button>
          <button
            onClick={handleExportExcel}
            disabled={loading || !data}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-8 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Compact Global Report Filters */}
      <div className="shrink-0 bg-white rounded-2xl px-3 py-2 border border-slate-200/80 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 items-center">
          <select
            value={filters.budget_year}
            onChange={(e) => setFilters({ ...filters, budget_year: e.target.value })}
            className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกปีงบฯ</option>
            {facets.years.map((y) => (
              <option key={y} value={y}>ปี {y}</option>
            ))}
          </select>

          <select
            value={filters.agency}
            onChange={(e) => setFilters({ ...filters, agency: e.target.value })}
            className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกหน่วยงาน</option>
            {facets.agencies.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>

          <select
            value={filters.contract_type}
            onChange={(e) => setFilters({ ...filters, contract_type: e.target.value })}
            className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกประเภท</option>
            {facets.types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={filters.responsible_person}
            onChange={(e) => setFilters({ ...filters, responsible_person: e.target.value })}
            className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกผู้รับผิดชอบ</option>
            {facets.owners.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>

          <ThaiDateInput
            value={filters.date_from}
            onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
            className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            placeholder="ตั้งแต่ วว/ดด/พ.ศ."
          />

          <ThaiDateInput
            value={filters.date_to}
            onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
            className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            placeholder="ถึง วว/ดด/พ.ศ."
          />

          <div className="flex gap-1.5 col-span-2 sm:col-span-1">
            <button
              onClick={() => loadReports(filters)}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
            >
              <Filter className="w-3 h-3" /> กรอง
            </button>
            <button
              onClick={() => {
                setFilters(EMPTY_FILTERS);
                loadReports(EMPTY_FILTERS);
              }}
              className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 text-slate-600 hover:text-indigo-600 cursor-pointer"
              title="ล้างตัวกรอง"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="shrink-0 flex flex-wrap gap-1 bg-white px-2 py-1.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        {REPORT_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeReport === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveReport(t.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-xl transition cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Report Content Area */}
      <div id="report-printable-area" className="md:flex-1 md:min-h-0 flex flex-col gap-2.5">
        {loading || !data ? (
          <div className="card-fit-hd p-12 text-center text-slate-400 text-sm">
            กำลังประมวลผลรายงาน...
          </div>
        ) : (
          <>
            {renderKpis()}

            <div className="card-fit-hd no-print">
              {(activeReport === 'contracts_overview' || activeReport === 'staff_performance') && (
                <div className="shrink-0 px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  {activeReport === 'contracts_overview' ? (
                    <div className="inline-flex bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
                      {[
                        { id: 'agency', label: 'แยกตามหน่วยงานคู่สัญญา' },
                        { id: 'year', label: 'แยกตามปีงบประมาณ (พ.ศ.)' },
                        { id: 'type', label: 'แยกตามประเภทสัญญา' }
                      ].map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setOverviewSubTab(st.id)}
                          className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                            overviewSubTab === st.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="inline-flex bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
                      {[
                        { id: 'owners', label: 'ผู้รับผิดชอบสัญญา' },
                        { id: 'employees', label: 'จัดทำ & ลงนามเอกสารรายบุคคล' }
                      ].map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setStaffSubTab(st.id)}
                          className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                            staffSubTab === st.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div ref={tableWrapRef} className="table-fit-hd">
                {renderTable(pagedRows)}
              </div>

              {activeRows.length > 0 && (
                <PaginationBar
                  totalItems={activeRows.length}
                  currentPage={safePage}
                  pageSize={pageSize}
                  onPageChange={setReportPage}
                  autoFit={true}
                />
              )}
            </div>

            {/* Hidden full table for A4 print */}
            <div className="print-only">
              {renderTable(activeRows)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
