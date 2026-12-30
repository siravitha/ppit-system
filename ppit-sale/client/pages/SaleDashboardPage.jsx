import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  FileText,
  Receipt,
  AlertTriangle,
  Banknote,
  Printer,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { SALE_DOC_TYPES, saleStatusBadgeClass } from '../utils/saleCalc';
import { subscribeCentralUpdate } from '../../../client/src/utils/centralData';
import SaleDocFormModal from '../components/SaleDocFormModal';
import SaleDocPrintModal from '../components/SaleDocPrintModal';
import SalePaymentModal from '../components/SalePaymentModal';

export default function SaleDashboardPage({ currentUser, onNavigate, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canViewCost = hasPerm(currentUser, 'view_cost_margin');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ar'); // 'ar' | 'qt' | 'recent'

  const [formState, setFormState] = useState(null); // { docType }
  const [printDoc, setPrintDoc] = useState(null);
  const [payDoc, setPayDoc] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/api/sale/dashboard');
      setData(res);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDashboard();
    const unsub = subscribeCentralUpdate('SALE_DOCS', loadDashboard);
    return () => unsub();
  }, [loadDashboard]);

  const kpis = data?.kpis || {};
  const aging = data?.aging || {};
  const monthlyTrend = data?.monthly_trend || [];

  const maxTrendVal = useMemo(() => {
    let max = 1;
    for (const m of monthlyTrend) {
      if (m.billed > max) max = m.billed;
      if (m.received > max) max = m.received;
    }
    return max;
  }, [monthlyTrend]);

  const tableRows = useMemo(() => {
    if (!data) return [];
    if (activeTab === 'ar') return data.unpaid_docs || [];
    if (activeTab === 'qt') return data.open_quotations || [];
    return data.recent_docs || [];
  }, [data, activeTab]);

  return (
    <div className="page-fit-hd">
      {/* Header + Quick Create CTAs */}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            PPIT Sale — ภาพรวมยอดขาย & ลูกหนี้การค้า
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ออกใบเสนอราคา วางบิล ใบแจ้งหนี้ ใบกำกับภาษี และติดตามอายุลูกหนี้รายวันในหน้าเดียว
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <HeaderActionsDropdown
            label="สร้าง / พิมพ์"
            printCenter={{ currentUser, initial: 'DASH' }}
            items={[
              {
                id: 'create_qt',
                label: 'ใบเสนอราคา (QT)',
                icon: Plus,
                iconClassName: 'text-indigo-600',
                variant: 'accent',
                hidden: !canWrite,
                onClick: () => setFormState({ docType: 'QT' })
              },
              {
                id: 'create_iv',
                label: 'ใบแจ้งหนี้/วางบิล (IV)',
                icon: Plus,
                iconClassName: 'text-blue-600',
                hidden: !canWrite,
                onClick: () => setFormState({ docType: 'IV' })
              },
              {
                id: 'create_tx',
                label: 'ใบกำกับภาษี (TX)',
                icon: Plus,
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => setFormState({ docType: 'TX' })
              }
            ]}
          />
        </div>
      </div>

      {/* Compact Interactive End-to-End Flow Strip */}
      <div className="shrink-0 bg-white rounded-xl border border-slate-200 px-3 py-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          <span className="font-bold text-slate-500 mr-0.5">1. จัดซื้อ:</span>
          <button type="button" onClick={() => onNavigate?.('sale_po')} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 font-semibold text-slate-700 cursor-pointer">PO สั่งซื้อ</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_gr')} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 font-semibold text-slate-700 cursor-pointer">GR รับเข้า</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_purchases')} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 font-semibold text-slate-700 cursor-pointer">EXP ตั้งหนี้/จ่าย</button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="font-bold text-slate-500 mr-0.5">2. ขาย:</span>
          <button type="button" onClick={() => onNavigate?.('sale_quotations')} className="px-2 py-0.5 rounded-md bg-indigo-50/70 hover:bg-indigo-100 font-semibold text-indigo-700 cursor-pointer">QT</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_iv')} className="px-2 py-0.5 rounded-md bg-sky-50/70 hover:bg-sky-100 font-semibold text-sky-700 cursor-pointer">IV</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_billing')} className="px-2 py-0.5 rounded-md bg-sky-50/70 hover:bg-sky-100 font-semibold text-sky-700 cursor-pointer">BL</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_invoices')} className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 font-semibold text-emerald-700 cursor-pointer">TX</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_receipts')} className="px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 font-semibold text-teal-700 cursor-pointer">RC รับเงิน</button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="font-bold text-slate-500 mr-0.5">3. ปิดงบ:</span>
          <button type="button" onClick={() => onNavigate?.('sale_finance')} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-violet-50 hover:text-violet-700 font-semibold text-slate-700 cursor-pointer">ธนาคาร/สินทรัพย์</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_tax')} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-violet-50 hover:text-violet-700 font-semibold text-slate-700 cursor-pointer">ภาษี ภ.พ.30</button>
          <ArrowRight className="w-3 h-3 text-slate-300" />
          <button type="button" onClick={() => onNavigate?.('sale_accounting')} className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-violet-50 hover:text-violet-700 font-semibold text-slate-700 cursor-pointer">บัญชีคู่/งบ</button>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => onNavigate?.('sale_invoices')}
          className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 p-3.5 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition-all duration-150 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>ยอดขายเดือนนี้</span>
            <Receipt className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-base sm:text-xl font-bold text-slate-900 font-mono tabular-nums mt-1 truncate">
            ฿{formatCurrency(kpis.month_sales || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
            <span>รวมทั้งปี: ฿{formatCurrency(kpis.year_sales || 0)}</span>
            {canViewCost && kpis.year_sales > 0 && (
              <span className="text-emerald-700 font-semibold">กำไร {kpis.avg_margin_percent || 0}%</span>
            )}
          </div>
        </div>

        <div
          onClick={() => onNavigate?.('sale_quotations')}
          className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-indigo-500 p-3.5 shadow-2xs hover:shadow-sm hover:border-indigo-300 transition-all duration-150 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>ใบเสนอราคารอปิดการขาย</span>
            <FileText className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-base sm:text-xl font-bold text-indigo-700 font-mono tabular-nums mt-1 truncate">
            ฿{formatCurrency(kpis.open_qt_total || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">จำนวน {kpis.open_qt_count || 0} ฉบับ (คลิกเพื่อแปลงบิล)</div>
        </div>

        <div
          onClick={() => onNavigate?.('sale_billing')}
          className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 p-3.5 shadow-2xs hover:shadow-sm hover:border-sky-300 transition-all duration-150 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>ลูกหนี้ค้างรับทั้งหมด (AR)</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-base sm:text-xl font-bold text-sky-700 font-mono tabular-nums mt-1 truncate">
            ฿{formatCurrency(kpis.ar_balance || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{kpis.ar_count || 0} รายการรอรับชำระ</div>
        </div>

        <div
          onClick={() => setActiveTab('ar')}
          className={`rounded-2xl border border-l-4 p-3.5 shadow-2xs hover:shadow-sm transition-all duration-150 cursor-pointer ${
            (kpis.overdue_count || 0) > 0
              ? 'bg-rose-50/70 border-rose-200 border-l-rose-500 hover:border-rose-300'
              : 'bg-white border-slate-200 border-l-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-rose-700">
            <span>เกินกำหนดชำระ (Overdue)</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-base sm:text-xl font-bold text-rose-700 font-mono tabular-nums mt-1 truncate">
            ฿{formatCurrency(kpis.overdue_balance || 0)}
          </div>
          <div className="text-[11px] text-rose-600 mt-0.5">{kpis.overdue_count || 0} ฉบับเกินกำหนด</div>
        </div>
      </div>

      {/* Main Split Workspace: Left Charts / Aging, Right Actionable Queue */}
      <div className="md:flex-1 md:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left Column: Aging + 6-Month Bar Chart */}
        <div className="lg:col-span-5 flex flex-col gap-3 md:min-h-0">
          {/* AR Aging 5 Buckets */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs shrink-0 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-800">วิเคราะห์อายุลูกหนี้ (AR Aging)</h2>
              <button
                type="button"
                onClick={() => onNavigate?.('sale_billing')}
                className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                ดูทั้งหมด <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {[
                { key: 'current', bar: 'bg-emerald-500' },
                { key: 'd1_30', bar: 'bg-amber-400' },
                { key: 'd31_60', bar: 'bg-orange-500' },
                { key: 'd61_90', bar: 'bg-rose-500' },
                { key: 'd90_plus', bar: 'bg-rose-700' }
              ].map(({ key, bar }) => {
                const b = aging[key] || { label: key, count: 0, amount: 0 };
                const pct = kpis.ar_balance > 0 ? Math.round((b.amount / kpis.ar_balance) * 100) : 0;
                return (
                  <div key={key} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600">
                        {b.label} <span className="text-slate-400">({b.count})</span>
                      </span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        ฿{formatCurrency(b.amount)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 6-Month Sales vs Received */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs md:flex-1 md:min-h-0 flex flex-col">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <h2 className="text-xs font-bold text-slate-800">เปรียบเทียบยอดขาย vs รับเงินจริง (6 เดือน)</h2>
              <div className="flex items-center gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500 inline-block" /> ยอดขาย/วางบิล
                </span>
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> รับเงินจริง
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-[120px] overflow-x-auto">
              <div className="h-full min-w-[280px] grid grid-cols-6 gap-1 sm:gap-2 items-end pt-2">
                {monthlyTrend.map((m) => {
                  const hBilled = Math.round((m.billed / maxTrendVal) * 100);
                  const hRec = Math.round((m.received / maxTrendVal) * 100);
                  return (
                    <div key={m.month} className="h-full flex flex-col items-center justify-end gap-1">
                      <div className="w-full flex-1 flex items-end justify-center gap-1">
                        <div
                          title={`ยอดขาย ${m.label}: ฿${formatCurrency(m.billed)}`}
                          className="w-3 sm:w-3.5 rounded-t bg-indigo-500/90 transition-all"
                          style={{ height: `${Math.max(m.billed > 0 ? 6 : 2, hBilled)}%` }}
                        />
                        <div
                          title={`รับเงิน ${m.label}: ฿${formatCurrency(m.received)}`}
                          className="w-3 sm:w-3.5 rounded-t bg-emerald-500/90 transition-all"
                          style={{ height: `${Math.max(m.received > 0 ? 6 : 2, hRec)}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">{m.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Actionable Table */}
        <div className="lg:col-span-7 card-fit-hd">
          <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200/80 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
              {[
                { id: 'ar', label: `รอรับชำระ (${data?.unpaid_docs?.length || 0})` },
                { id: 'qt', label: `เสนอราคารอปิด (${data?.open_quotations?.length || 0})` },
                { id: 'recent', label: 'เอกสารล่าสุด' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    activeTab === t.id ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate?.(activeTab === 'qt' ? 'sale_quotations' : 'sale_billing')}
              className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              เปิดทะเบียนเต็ม <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="table-fit-hd overflow-y-auto!">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-3">เลขที่ / วันที่</th>
                  <th className="py-2 px-3">ลูกค้า / เรื่อง</th>
                  <th className="py-2 px-3 text-right">ยอดเงิน</th>
                  <th className="py-2 px-3 text-center">สถานะ</th>
                  <th className="py-2 px-3 text-right w-24">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      กำลังโหลดข้อมูล PPIT Sale...
                    </td>
                  </tr>
                ) : tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-1" />
                      ไม่มีรายการค้างในหมวดนี้
                    </td>
                  </tr>
                ) : (
                  tableRows.slice(0, 8).map((r) => {
                    const meta = SALE_DOC_TYPES[r.doc_type] || SALE_DOC_TYPES.QT;
                    const showAmt = activeTab === 'ar' ? r.balance_due : r.grand_total;
                    return (
                      <tr key={r.id} className="hover:bg-emerald-50/35 transition">
                        <td className="py-2 px-3 align-middle whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${meta.badgeClass}`}>
                              {r.doc_type}
                            </span>
                            <span className="font-mono font-bold text-slate-900">{r.doc_number}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {formatThaiDate(r.doc_date)}
                            {r.due_date ? ` • ครบ ${formatThaiDate(r.due_date)}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-3 align-middle max-w-[240px]">
                          <div className="font-semibold text-slate-900 truncate">{r.customer_name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {r.subject || (r.contract_no ? `สัญญา ${r.contract_no}` : '—')}
                          </div>
                        </td>
                        <td className="py-2 px-3 align-middle text-right font-mono tabular-nums font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          ฿{formatCurrency(showAmt)}
                        </td>
                        <td className="py-2 px-3 align-middle text-center whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${saleStatusBadgeClass(r.status)}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && ['BL', 'IV', 'TX'].includes(r.doc_type) && Number(r.balance_due) > 0 && (
                              <button
                                type="button"
                                onClick={() => setPayDoc(r)}
                                title="บันทึกรับชำระเงิน"
                                className="min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                              >
                                <Banknote className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPrintDoc(r)}
                              title="พิมพ์ A4"
                              className="min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modals */}
      {formState && (
        <SaleDocFormModal
          defaultDocType={formState.docType}
          currentUser={currentUser}
          onClose={() => setFormState(null)}
          onSaved={() => {
            setFormState(null);
            loadDashboard();
          }}
          notify={notify}
        />
      )}
      {printDoc && (
        <SaleDocPrintModal doc={printDoc} onClose={() => setPrintDoc(null)} notify={notify} />
      )}
      {payDoc && (
        <SalePaymentModal
          doc={payDoc}
          currentUser={currentUser}
          onClose={() => setPayDoc(null)}
          onSaved={loadDashboard}
          onOpenPrintDoc={(rc) => setPrintDoc(rc)}
          notify={notify}
        />
      )}
    </div>
  );
}
