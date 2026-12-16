import React, { useEffect, useRef, useState } from 'react';
import { BellRing, CalendarClock, AlertTriangle, CheckCircle2, ArrowRight, FileOutput } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatThaiDate } from '../../../client/src/utils/format';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';

export default function AlertsPage({ onOpenContract, onDraftGuaranteeReturn }) {
  const [alerts, setAlerts] = useState([]);
  const [days, setDays] = useState('30');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const listWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(listWrapRef, {
    rowHeight: 62,
    headerHeight: 0,
    buffer: 8,
    minRows: 4,
    watch: alerts.length
  });

  async function loadAlerts(selectedDays) {
    setLoading(true);
    try {
      const qs = selectedDays === 'all' ? 'all=1' : `days=${selectedDays}`;
      const res = await apiRequest(`/api/alerts?${qs}`);
      setAlerts(res.alerts || []);
      setCurrentPage(1);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAlerts(days);
  }, [days]);

  const overdue = alerts.filter((a) => a.days_remaining < 0);
  const urgent = alerts.filter((a) => a.days_remaining >= 0 && a.days_remaining <= 7);
  const upcoming = alerts.filter((a) => a.days_remaining > 7);

  const totalPages = Math.max(1, Math.ceil(alerts.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedAlerts = alerts.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">ศูนย์แจ้งเตือนกำหนดการ</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            ติดตามวันครบกำหนดส่งมอบ วันสิ้นสุดสัญญา และวันสิ้นสุดระยะรับประกัน
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs shrink-0">
          {[
            { value: '7', label: '7 วัน' },
            { value: '30', label: '30 วัน' },
            { value: '60', label: '60 วัน' },
            { value: '90', label: '90 วัน' },
            { value: 'all', label: 'ทั้งหมด' }
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => setDays(opt.value)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition cursor-pointer ${
                days === opt.value
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-rose-50 border border-rose-200 border-l-4 border-l-rose-500 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-700" />
            <span className="text-xs font-medium text-rose-700">เกินกำหนดแล้ว</span>
          </div>
          <span className="text-xl font-bold text-rose-900 tabular-nums">{overdue.length}</span>
        </div>
        <div className="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-700" />
            <span className="text-xs font-medium text-amber-700">เร่งด่วน (ภายใน 7 วัน)</span>
          </div>
          <span className="text-xl font-bold text-amber-900 tabular-nums">{urgent.length}</span>
        </div>
        <div className="bg-sky-50 border border-sky-200 border-l-4 border-l-sky-500 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-sky-700" />
            <span className="text-xs font-medium text-sky-700">กำลังจะครบกำหนด</span>
          </div>
          <span className="text-xl font-bold text-sky-900 tabular-nums">{upcoming.length}</span>
        </div>
      </div>

      {/* Auto-Fit Paginated List */}
      <div className="card-fit-hd">
        <div ref={listWrapRef} className="flex-1 min-h-0 md:overflow-hidden divide-y divide-slate-100">
          {loading ? (
            <div className="py-12 text-center text-slate-400 text-sm">กำลังตรวจสอบกำหนดการ...</div>
          ) : alerts.length === 0 ? (
            <div className="py-14 text-center px-6">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-800">ไม่มีรายการแจ้งเตือนในช่วงเวลานี้</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                เมื่อคุณกรอก "วันครบกำหนดส่งมอบ", "วันสิ้นสุดสัญญา" หรือ "วันสิ้นสุดรับประกัน" ในหน้าทะเบียนสัญญา ระบบจะนำมาแสดงแจ้งเตือนที่นี่โดยอัตโนมัติ
              </p>
            </div>
          ) : (
            pagedAlerts.map((a, i) => (
              <div
                key={`${a.contract_id}-${a.alert_type}-${i}`}
                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full border shrink-0 ${
                        a.days_remaining < 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : a.days_remaining <= 7
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {a.alert_label}
                    </span>
                    <span className="font-bold text-xs text-slate-900 shrink-0">{a.contract_no}</span>
                    {a.ref_no && <span className="text-[11px] text-slate-400 shrink-0">(เลขที่ {a.ref_no})</span>}
                  </div>
                  <p className="text-xs text-slate-700 truncate mt-0.5">
                    {a.agency} • <span className="text-slate-500">{a.contract_type}</span>
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-semibold text-slate-900">{formatThaiDate(a.due_date)}</div>
                    <div
                      className={`text-[11px] font-semibold ${
                        a.days_remaining < 0
                          ? 'text-rose-600'
                          : a.days_remaining <= 7
                          ? 'text-amber-600'
                          : 'text-sky-600'
                      }`}
                    >
                      {a.days_remaining < 0
                        ? `เกินกำหนด ${Math.abs(a.days_remaining)} วัน`
                        : a.days_remaining === 0
                        ? 'ครบกำหนดวันนี้!'
                        : `เหลืออีก ${a.days_remaining} วัน`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {a.alert_type === 'guarantee_return' && onDraftGuaranteeReturn && (
                      <button
                        onClick={async () => {
                          try {
                            const res = await apiRequest(`/api/contracts/${a.contract_id}`);
                            if (res.data) onDraftGuaranteeReturn(res.data);
                          } catch {}
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer"
                      >
                        <FileOutput className="w-3.5 h-3.5" />
                        สร้างหนังสือขอคืน
                      </button>
                    )}
                    <button
                      onClick={() => onOpenContract(a.contract_id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 transition cursor-pointer"
                    >
                      จัดการสัญญา
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {!loading && alerts.length > 0 && (
          <PaginationBar
            totalItems={alerts.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            autoFit={true}
          />
        )}
      </div>
    </div>
  );
}
