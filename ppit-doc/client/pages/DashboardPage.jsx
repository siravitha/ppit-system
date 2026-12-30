import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileOutput,
  FileSignature,
  AlertTriangle,
  Banknote,
  ArrowRight,
  Building2,
  CalendarClock,
  Activity,
  FileSpreadsheet,
  ShieldCheck,
  Plus,
  PenTool,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon
} from 'lucide-react';
import { apiRequest, downloadExport } from '../../../client/src/api';
import { formatCurrency, formatNumber, formatThaiDate, formatThaiDateTime } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';

const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];
const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export default function DashboardPage({ onNavigate, user }) {
  const canViewValues = hasPerm(user, 'view_contract_values');
  const [data, setData] = useState(null);
  const [contracts, setContracts] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [hoveredType, setHoveredType] = useState(null);
  const [chartSort, setChartSort] = useState(() => (hasPerm(user, 'view_contract_values') ? 'value' : 'count'));
  const [leftTab, setLeftTab] = useState('chart'); // 'chart' | 'agencies' | 'logs'
  const [rightTab, setRightTab] = useState('calendar'); // 'calendar' | 'alerts'

  const [chartPage, setChartPage] = useState(1);
  const [logsPage, setLogsPage] = useState(1);
  const [alertsPage, setAlertsPage] = useState(1);

  const leftBodyRef = useRef(null);
  const rightBodyRef = useRef(null);

  const chartPageSize = useAutoFitPageSize(leftBodyRef, {
    rowHeight: 50,
    headerHeight: 46,
    buffer: 8,
    minRows: 3,
    maxRows: 12,
    watch: leftTab
  });
  const logsPageSize = useAutoFitPageSize(leftBodyRef, {
    rowHeight: 48,
    headerHeight: 0,
    buffer: 8,
    minRows: 3,
    maxRows: 15,
    watch: leftTab
  });
  const alertsPageSize = useAutoFitPageSize(rightBodyRef, {
    rowHeight: 52,
    headerHeight: 0,
    buffer: 8,
    minRows: 3,
    maxRows: 12,
    watch: rightTab
  });

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(now.toISOString().slice(0, 10));

  async function loadDashboard() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [dashRes, contractsRes, appRes] = await Promise.all([
        apiRequest('/api/dashboard'),
        apiRequest('/api/contracts?limit=500').catch(() => ({ data: [] })),
        apiRequest('/api/approvals/pending').catch(() => ({ pendingCount: 0 }))
      ]);
      setData(dashRes);
      setContracts(contractsRes.data || []);
      setPendingApprovals(appRes.pendingCount || 0);
    } catch (err) {
      setErrorMsg(err?.message || 'ไม่สามารถโหลดข้อมูลภาพรวมได้');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  const valueByType = useMemo(() => {
    const map = new Map();
    for (const c of contracts) {
      if (c.status === 'ยกเลิก') continue;
      const key = (c.contract_type || 'อื่นๆ').trim() || 'อื่นๆ';
      if (!map.has(key)) {
        map.set(key, { name: key, count: 0, contractValue: 0, guaranteeValue: 0 });
      }
      const entry = map.get(key);
      entry.count += 1;
      entry.contractValue += Number(c.contract_value || 0);
      entry.guaranteeValue += Number(c.guarantee_amount || 0);
    }
    return Array.from(map.values()).sort((a, b) =>
      chartSort === 'count'
        ? b.count - a.count || b.contractValue - a.contractValue
        : b.contractValue - a.contractValue || b.count - a.count
    );
  }, [contracts, chartSort]);

  const maxChartAmount = useMemo(
    () => Math.max(1, ...valueByType.map((v) => Math.max(v.contractValue, v.guaranteeValue))),
    [valueByType]
  );

  const chartTotals = useMemo(() => {
    return valueByType.reduce(
      (acc, v) => ({
        count: acc.count + v.count,
        contractValue: acc.contractValue + v.contractValue,
        guaranteeValue: acc.guaranteeValue + v.guaranteeValue
      }),
      { count: 0, contractValue: 0, guaranteeValue: 0 }
    );
  }, [valueByType]);

  const activeChartItem = useMemo(
    () => (hoveredType ? valueByType.find((v) => v.name === hoveredType) || null : null),
    [hoveredType, valueByType]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map();
    const pushEvent = (iso, ev) => {
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      if (!map.has(iso)) map.set(iso, []);
      map.get(iso).push(ev);
    };

    for (const c of contracts) {
      if (c.status === 'ยกเลิก') continue;
      if (c.delivery_date && !c.actual_delivery_date) {
        pushEvent(c.delivery_date, {
          color: 'red',
          label: 'ครบกำหนดส่งมอบ',
          contract_no: c.contract_no,
          agency: c.agency
        });
      }
      if (c.end_date) {
        pushEvent(c.end_date, {
          color: 'red',
          label: 'สิ้นสุดสัญญา',
          contract_no: c.contract_no,
          agency: c.agency
        });
      }
      if (c.warranty_end_date) {
        pushEvent(c.warranty_end_date, {
          color: 'green',
          label: c.guarantee_status === 'วางค้ำอยู่' ? 'ครบกำหนดขอคืนหลักประกัน' : 'สิ้นสุดรับประกัน',
          contract_no: c.contract_no,
          agency: c.agency
        });
      }
    }

    if (data?.alerts) {
      for (const a of data.alerts) {
        if (a.alert_type === 'installment' || a.alert_type === 'incoming') {
          pushEvent(a.due_date, {
            color: 'orange',
            label: a.alert_label,
            contract_no: a.contract_no,
            agency: a.agency
          });
        }
      }
    }
    return map;
  }, [contracts, data?.alerts]);

  useEffect(() => {
    setChartPage(1);
  }, [chartSort, chartPageSize]);

  if (loading) {
    return (
      <div className="page-fit-hd animate-pulse" aria-busy="true" aria-label="กำลังโหลดข้อมูลภาพรวม">
        <div className="h-16 rounded-2xl bg-slate-200/80 shrink-0" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 shrink-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-white border border-slate-200/80" />
          ))}
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 min-h-64" />
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 min-h-64" />
        </div>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3 shadow-xs">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <div className="text-sm font-bold text-slate-900">ไม่สามารถโหลดข้อมูลหน้าภาพรวมได้</div>
        <p className="text-xs text-slate-500">{errorMsg || 'การเชื่อมต่อเซิร์ฟเวอร์ขัดข้อง'}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
        >
          ลองโหลดใหม่
        </button>
      </div>
    );
  }

  const { summary, contractsByYear = [], topAgencies = [], alerts = [], recentLogs = [] } = data;
  const maxAgencyCount = Math.max(1, ...topAgencies.map((a) => a.count));
  const maxYearCount = Math.max(1, ...contractsByYear.map((y) => y.count));

  const chartTotalPages = Math.max(1, Math.ceil(valueByType.length / chartPageSize));
  const safeChartPage = Math.min(chartPage, chartTotalPages);
  const pagedChartItems = valueByType.slice((safeChartPage - 1) * chartPageSize, safeChartPage * chartPageSize);

  const logsTotalPages = Math.max(1, Math.ceil(recentLogs.length / logsPageSize));
  const safeLogsPage = Math.min(logsPage, logsTotalPages);
  const pagedLogs = recentLogs.slice((safeLogsPage - 1) * logsPageSize, safeLogsPage * logsPageSize);

  const alertsTotalPages = Math.max(1, Math.ceil(alerts.length / alertsPageSize));
  const safeAlertsPage = Math.min(alertsPage, alertsTotalPages);
  const pagedAlerts = alerts.slice((safeAlertsPage - 1) * alertsPageSize, safeAlertsPage * alertsPageSize);

  const firstDayOfMonth = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayIso = now.toISOString().slice(0, 10);
  const selectedEvents = eventsByDate.get(selectedDate) || [];

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };
  const jumpToday = () => {
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
    setSelectedDate(todayIso);
  };

  return (
    <div className="page-fit-hd">
      {/* 1. Compact Executive Hero + Quick Actions Bar */}
      <section className="shrink-0 relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b132b] via-[#172554] to-[#1e3a8a] text-white px-4 py-3 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
              สวัสดีคุณ {user?.full_name || 'ผู้ใช้งาน'}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/10 text-sky-100 border border-white/15 tabular-nums">
                {formatNumber(summary.totalContracts)} สัญญา
              </span>
              {pendingApprovals > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('approvals')}
                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-200 border border-amber-300/30 hover:bg-amber-400/30 cursor-pointer tabular-nums"
                >
                  รออนุมัติ {pendingApprovals}
                </button>
              )}
              {summary.overdueCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('alerts')}
                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/25 text-rose-200 border border-rose-400/35 hover:bg-rose-500/35 cursor-pointer tabular-nums"
                >
                  เกินกำหนด {summary.overdueCount}
                </button>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {hasPerm(user, 'page_outgoing') && hasPerm(user, 'can_write_docs') && (
              <button
                type="button"
                onClick={() => onNavigate('outgoing')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-indigo-950 hover:bg-sky-50 text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                สร้างหนังสือออก
              </button>
            )}
            {hasPerm(user, 'page_contracts') && hasPerm(user, 'can_write_docs') && (
              <button
                type="button"
                onClick={() => onNavigate('contracts')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
              >
                <FileSignature className="w-3.5 h-3.5 text-sky-200" aria-hidden="true" />
                บันทึกสัญญา
              </button>
            )}
            {hasPerm(user, 'page_approvals') && (
              <button
                type="button"
                onClick={() => onNavigate('approvals')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/30 text-xs font-semibold transition cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                อนุมัติ ({pendingApprovals})
              </button>
            )}
            {hasPerm(user, 'page_reports') && (
              <button
                type="button"
                onClick={() => onNavigate('reports', 'guarantee_control')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                ขอคืนค้ำ
              </button>
            )}
            {hasPerm(user, 'page_partners') && (
              <button
                type="button"
                onClick={() => onNavigate('partners')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold transition cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-sky-200" aria-hidden="true" />
                คู่ค้า
              </button>
            )}
            {hasPerm(user, 'can_export') && (
              <button
                type="button"
                onClick={() => downloadExport('contracts', 'xlsx')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-400/30 text-xs font-semibold transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                Excel
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Compact 5-Card KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('contracts')}
          className="text-left bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/80 shadow-2xs hover:border-indigo-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 truncate">สัญญาทั้งหมด</span>
            <FileSignature className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">{formatNumber(summary.totalContracts)}</span>
            <span className="text-[11px] text-indigo-600 font-medium inline-flex items-center gap-0.5">
              ทะเบียน <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('outgoing')}
          className="text-left bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/80 shadow-2xs hover:border-sky-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 truncate">เอกสารออก</span>
            <FileOutput className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">{formatNumber(summary.totalOutgoing)}</span>
            <span className="text-[11px] text-sky-600 font-medium inline-flex items-center gap-0.5">
              ดูทั้งหมด <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <div className="bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 truncate">มูลค่าสัญญารวม</span>
            <Banknote className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1 tabular-nums truncate">
            {canViewValues && summary.totalContractValue != null ? `฿${formatCurrency(summary.totalContractValue)}` : '•••'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reports', 'guarantee_control')}
          className="text-left bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/80 shadow-2xs hover:border-amber-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 truncate">หลักประกันวางค้ำ</span>
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
              {formatNumber(summary.heldGuaranteeCount || 0)}
            </span>
            <span className="text-[11px] text-amber-700 font-medium truncate tabular-nums">
              {canViewValues && Number(summary.heldGuaranteeValue) > 0
                ? `฿${formatCurrency(summary.heldGuaranteeValue)}`
                : 'สัญญา'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="col-span-2 lg:col-span-1 text-left bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/80 shadow-2xs hover:border-rose-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500 truncate">แจ้งเตือน ({summary.alertDays} วัน)</span>
            <AlertTriangle className={`w-4 h-4 shrink-0 ${summary.overdueCount > 0 ? 'text-rose-600' : 'text-orange-500'}`} aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">{formatNumber(summary.alertCount)}</span>
            <span className={`text-[11px] font-semibold tabular-nums ${summary.overdueCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
              {summary.overdueCount > 0 ? `เกินกำหนด ${summary.overdueCount}` : 'ส่งมอบ / รับประกัน'}
            </span>
          </div>
        </button>
      </div>

      {/* 3. Main Zero-Scroll Workspace Split */}
      <div className="md:flex-1 md:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left Panel (7/12): Chart | Top Agencies & Years | Recent Activity */}
        <div className="lg:col-span-7 card-fit-hd">
          <div className="shrink-0 px-3 sm:px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap max-w-full bg-slate-200/70 p-0.5 rounded-xl text-[11px] sm:text-xs font-semibold">
              {[
                { id: 'chart', label: 'สรุปตามประเภทสัญญา' },
                { id: 'agencies', label: 'คู่สัญญา & ปีงบฯ' },
                { id: 'logs', label: `กิจกรรมล่าสุด (${recentLogs.length})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg transition cursor-pointer ${
                    leftTab === t.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {leftTab === 'chart' && (
              <div className="inline-flex items-center bg-slate-200/70 p-0.5 rounded-xl text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setChartSort('value')}
                  className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                    chartSort === 'value' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  ตามมูลค่า
                </button>
                <button
                  type="button"
                  onClick={() => setChartSort('count')}
                  className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                    chartSort === 'count' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  ตามจำนวนฉบับ
                </button>
              </div>
            )}
          </div>

          <div ref={leftBodyRef} className="flex-1 min-h-0 md:overflow-y-auto p-3 flex flex-col gap-2">
            {leftTab === 'chart' && (
              <>
                <div className="shrink-0 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-slate-800 truncate">
                    {activeChartItem ? (
                      <>
                        {activeChartItem.name}{' '}
                        <span className="text-slate-500 font-normal tabular-nums">({activeChartItem.count} ฉบับ)</span>
                      </>
                    ) : (
                      <>
                        รวมทั้งหมด <span className="text-slate-500 font-normal tabular-nums">({chartTotals.count} ฉบับ)</span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                    <span className="inline-flex items-center gap-1 text-indigo-700 font-semibold">
                      <span className="w-2 h-2 rounded-xs bg-indigo-600 inline-block" aria-hidden="true" />
                      มูลค่า: {canViewValues ? `฿${formatCurrency(activeChartItem ? activeChartItem.contractValue : chartTotals.contractValue)}` : '•••'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                      <span className="w-2 h-2 rounded-xs bg-amber-500 inline-block" aria-hidden="true" />
                      ค้ำ: {canViewValues ? `฿${formatCurrency(activeChartItem ? activeChartItem.guaranteeValue : chartTotals.guaranteeValue)}` : '•••'}
                    </span>
                  </div>
                </div>

                {valueByType.length === 0 ? (
                  <p className="text-sm text-slate-400 py-8 text-center">ยังไม่มีข้อมูลสัญญา</p>
                ) : (
                  <div className="space-y-1.5 flex-1 min-h-0 md:overflow-y-auto">
                    {pagedChartItems.map((item) => {
                      const valPct =
                        item.contractValue > 0 ? Math.max(4, Math.round((item.contractValue / maxChartAmount) * 100)) : 0;
                      const guarPct =
                        item.guaranteeValue > 0 ? Math.max(3, Math.round((item.guaranteeValue / maxChartAmount) * 100)) : 0;
                      const sharePct =
                        chartTotals.contractValue > 0
                          ? Math.round((item.contractValue / chartTotals.contractValue) * 100)
                          : 0;
                      const isActive = hoveredType === item.name;
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onMouseEnter={() => setHoveredType(item.name)}
                          onMouseLeave={() => setHoveredType(null)}
                          onClick={() => setHoveredType(isActive ? null : item.name)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-xl transition cursor-pointer border ${
                            isActive ? 'bg-indigo-50/60 border-indigo-200' : 'border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs mb-1 gap-2">
                            <span className="font-semibold text-slate-800 truncate">{item.name}</span>
                            <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                              {item.count} ฉบับ{sharePct > 0 ? ` • ${sharePct}%` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 space-y-1">
                              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div className="bg-indigo-600 h-1.5 rounded-full" style={{ width: `${valPct}%` }} />
                              </div>
                              <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden">
                                <div className="bg-amber-500 h-1 rounded-full" style={{ width: `${guarPct}%` }} />
                              </div>
                            </div>
                            <div className="text-[11px] font-semibold text-indigo-700 w-24 text-right shrink-0 tabular-nums">
                              {canViewValues ? `฿${formatCurrency(item.contractValue)}` : '•••'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {leftTab === 'agencies' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0 overflow-y-auto">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Building2 className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                    หน่วยงานคู่สัญญาสูงสุด (Top 5)
                  </div>
                  {topAgencies.length === 0 ? (
                    <p className="text-xs text-slate-400">ยังไม่มีข้อมูล</p>
                  ) : (
                    <div className="space-y-2.5">
                      {topAgencies.slice(0, 5).map((item, idx) => (
                        <div key={item.name}>
                          <div className="flex items-center justify-between text-xs mb-1 gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-4.5 h-4.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold inline-flex items-center justify-center shrink-0 tabular-nums">
                                {idx + 1}
                              </span>
                              <span className="text-slate-700 font-medium truncate">{item.name}</span>
                            </div>
                            <span className="text-slate-900 font-bold shrink-0 tabular-nums">{item.count}</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-gradient-to-r from-emerald-500 to-teal-500 h-1.5 rounded-full"
                              style={{ width: `${Math.round((item.count / maxAgencyCount) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <BarChart3 className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                    สัญญาแยกตามปีงบประมาณ
                  </div>
                  {contractsByYear.length === 0 ? (
                    <p className="text-xs text-slate-400">ยังไม่มีข้อมูล</p>
                  ) : (
                    <div className="space-y-2.5">
                      {contractsByYear.slice(0, 6).map((y) => (
                        <div key={y.year} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 tabular-nums">ปีงบประมาณ {y.year}</span>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold tabular-nums">
                              {y.count} ฉบับ
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-indigo-500 h-1.5 rounded-full"
                              style={{ width: `${Math.max(8, Math.round((y.count / maxYearCount) * 100))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {leftTab === 'logs' && (
              <div className="space-y-2 flex-1 min-h-0 md:overflow-y-auto">
                {recentLogs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">ยังไม่มีประวัติกิจกรรม</p>
                ) : (
                  pagedLogs.map((log) => (
                    <div key={log.id} className="text-xs border-l-2 border-indigo-300 pl-3 py-1 bg-slate-50/70 rounded-r-xl pr-2.5">
                      <p className="text-slate-700 truncate" title={log.detail}>{log.detail}</p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        โดย {log.username} • {formatThaiDateTime(log.created_at)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {leftTab === 'chart' && valueByType.length > chartPageSize && (
            <PaginationBar
              totalItems={valueByType.length}
              currentPage={safeChartPage}
              pageSize={chartPageSize}
              onPageChange={setChartPage}
              autoFit={true}
              compact={true}
            />
          )}
          {leftTab === 'logs' && recentLogs.length > 0 && (
            <PaginationBar
              totalItems={recentLogs.length}
              currentPage={safeLogsPage}
              pageSize={logsPageSize}
              onPageChange={setLogsPage}
              autoFit={true}
              compact={true}
            />
          )}
        </div>

        {/* Right Panel (5/12): Monthly Alert Calendar | Upcoming Alerts */}
        <div className="lg:col-span-5 card-fit-hd">
          <div className="shrink-0 px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRightTab('calendar')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  rightTab === 'calendar' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
                ปฏิทินครบกำหนด
              </button>
              <button
                type="button"
                onClick={() => setRightTab('alerts')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer tabular-nums ${
                  rightTab === 'alerts' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                ใกล้ครบกำหนด ({alerts.length})
              </button>
            </div>

            {rightTab === 'calendar' ? (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={jumpToday}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                >
                  วันนี้
                </button>
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="เดือนก่อนหน้า"
                  className="min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 sm:p-1 rounded-lg hover:bg-slate-200/70 text-slate-600 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="text-[11px] font-semibold text-slate-800 min-w-[88px] text-center tabular-nums">
                  {THAI_MONTHS_FULL[calMonth]} {calYear + 543}
                </span>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="เดือนถัดไป"
                  className="min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 sm:p-1 rounded-lg hover:bg-slate-200/70 text-slate-600 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                ดูทั้งหมด →
              </button>
            )}
          </div>

          <div ref={rightBodyRef} className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col justify-between gap-2">
            {rightTab === 'calendar' ? (
              <>
                <div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400 mb-1">
                    {WEEKDAYS.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs">
                    {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
                      <div key={`empty-${idx}`} className="h-10 sm:h-8" />
                    ))}
                    {Array.from({ length: daysInMonth }).map((_, idx) => {
                      const dayNum = idx + 1;
                      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                      const dayEvents = eventsByDate.get(iso) || [];
                      const hasRed = dayEvents.some((e) => e.color === 'red');
                      const hasGreen = dayEvents.some((e) => e.color === 'green');
                      const hasOrange = dayEvents.some((e) => e.color === 'orange');
                      const isToday = iso === todayIso;
                      const isSelected = iso === selectedDate;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => setSelectedDate(iso)}
                          aria-pressed={isSelected}
                          className={`h-10 sm:h-8 rounded-lg flex flex-col items-center justify-center transition cursor-pointer tabular-nums ${
                            isSelected
                              ? 'bg-indigo-600 text-white font-bold shadow-xs'
                              : isToday
                              ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200'
                              : 'hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="text-[11px] leading-none">{dayNum}</span>
                          {dayEvents.length > 0 && (
                            <span className="flex items-center gap-0.5 mt-0.5" aria-hidden="true">
                              {hasRed && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-rose-200' : 'bg-rose-500'}`} />}
                              {hasGreen && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-emerald-200' : 'bg-emerald-500'}`} />}
                              {hasOrange && <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-200' : 'bg-amber-500'}`} />}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 shrink-0">
                  {selectedEvents.length > 0 && (
                    <div className="px-2.5 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-0.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900">
                        <span>กำหนดการ {formatThaiDate(selectedDate)}</span>
                        {selectedEvents.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setRightTab('alerts')}
                            className="text-[10px] underline cursor-pointer"
                          >
                            +{selectedEvents.length - 2} รายการ
                          </button>
                        )}
                      </div>
                      {selectedEvents.slice(0, 2).map((ev, i) => (
                        <div key={i} className="text-[11px] text-indigo-800 truncate">
                          • {ev.label}: <strong>{ev.contract_no}</strong> ({ev.agency})
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 pt-1.5 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" /> ส่งมอบ / หมดสัญญา
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" /> ขอคืนค้ำ / หมดประกัน
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" /> งวดงาน / อื่นๆ
                    </span>
                  </div>
                </div>
              </>
            ) : alerts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                ไม่มีรายการครบกำหนดใน {summary.alertDays} วันข้างหน้า
              </p>
            ) : (
              <div className="space-y-1.5 flex-1 min-h-0 md:overflow-hidden">
                {pagedAlerts.map((a, idx) => (
                  <button
                    key={`${a.contract_id}-${a.alert_type}-${idx}`}
                    type="button"
                    onClick={() => onNavigate('alerts')}
                    className="w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {a.alert_label} • {a.contract_no}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{a.agency}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 border tabular-nums ${
                        a.days_remaining < 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : a.days_remaining <= 7
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {a.days_remaining < 0
                        ? `เกิน ${Math.abs(a.days_remaining)} วัน`
                        : a.days_remaining === 0
                        ? 'วันนี้'
                        : `อีก ${a.days_remaining} วัน`}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {rightTab === 'alerts' && alerts.length > 0 && (
            <PaginationBar
              totalItems={alerts.length}
              currentPage={safeAlertsPage}
              pageSize={alertsPageSize}
              onPageChange={setAlertsPage}
              autoFit={true}
              compact={true}
            />
          )}
        </div>
      </div>
    </div>
  );
}
