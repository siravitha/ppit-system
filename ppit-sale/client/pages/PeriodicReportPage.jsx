import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarRange,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Trash2,
  Pencil,
  X,
  Landmark,
  TrendingUp,
  ChevronDown,
  ChevronRight
} from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PaginationBar, { usePageSize } from '../../../client/src/components/PaginationBar';

const PERIOD_TYPES = [
  { id: 'daily', label: 'รายวัน' },
  { id: 'weekly', label: 'รายสัปดาห์' },
  { id: 'monthly', label: 'รายเดือน' },
  { id: 'yearly', label: 'รายปี' }
];

export default function PeriodicReportPage({ defaultPeriodType = 'daily', currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canExport = currentUser?.role === 'admin' || hasPerm(currentUser, 'can_export');

  const [periodType, setPeriodType] = useState(defaultPeriodType || 'daily');
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [expandedRentalIds, setExpandedRentalIds] = useState(() => new Set());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [itemModal, setItemModal] = useState(null);
  const [savingItem, setSavingItem] = useState(false);

  const [rentalPage, setRentalPage] = useState(1);
  const [rentalPageSize, setRentalPageSize] = usePageSize('periodic_rentals', 10);

  useEffect(() => {
    if (defaultPeriodType) setPeriodType(defaultPeriodType);
  }, [defaultPeriodType]);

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

  function openAddItem(itemType = 'loan_payable') {
    setItemModal({
      id: null,
      item_type: itemType,
      title: '',
      notes: '',
      principal_amount: '',
      interest_amount: '',
      total_amount: '',
      paid_amount: '0',
      balance_amount: '',
      installment_amount: '',
      paid_installments: '0',
      total_installments: '0',
      last_paid_date: asOf
    });
  }

  function openEditItem(item) {
    setItemModal({
      ...item,
      principal_amount: String(item.principal_amount ?? ''),
      interest_amount: String(item.interest_amount ?? ''),
      total_amount: String(item.total_amount ?? ''),
      paid_amount: String(item.paid_amount ?? ''),
      balance_amount: String(item.balance_amount ?? ''),
      installment_amount: String(item.installment_amount ?? ''),
      paid_installments: String(item.paid_installments ?? '0'),
      total_installments: String(item.total_installments ?? '0')
    });
  }

  async function handleSaveItem(e) {
    e.preventDefault();
    if (!itemModal?.title?.trim()) {
      notify?.('กรุณาระบุชื่อรายการ', 'error');
      return;
    }
    setSavingItem(true);
    try {
      const payload = {
        ...itemModal,
        principal_amount: Number(itemModal.principal_amount) || 0,
        interest_amount: Number(itemModal.interest_amount) || 0,
        total_amount: Number(itemModal.total_amount) || (Number(itemModal.principal_amount) || 0) + (Number(itemModal.interest_amount) || 0),
        paid_amount: Number(itemModal.paid_amount) || 0,
        balance_amount:
          itemModal.balance_amount !== ''
            ? Number(itemModal.balance_amount) || 0
            : Math.max(
                0,
                (Number(itemModal.total_amount) || (Number(itemModal.principal_amount) || 0) + (Number(itemModal.interest_amount) || 0)) -
                  (Number(itemModal.paid_amount) || 0)
              ),
        installment_amount: Number(itemModal.installment_amount) || 0,
        paid_installments: parseInt(itemModal.paid_installments, 10) || 0,
        total_installments: parseInt(itemModal.total_installments, 10) || 0
      };
      if (itemModal.id) {
        await apiRequest(`/api/sale/periodic-report/items/${itemModal.id}`, { method: 'PUT', body: payload });
        notify?.('อัปเดตรายการเรียบร้อยแล้ว');
      } else {
        await apiRequest('/api/sale/periodic-report/items', { method: 'POST', body: payload });
        notify?.('เพิ่มรายการเรียบร้อยแล้ว');
      }
      setItemModal(null);
      loadReport();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSavingItem(false);
    }
  }

  async function handleDeleteItem(id) {
    if (!window.confirm('ต้องการลบรายการนี้ใช่หรือไม่?')) return;
    try {
      await apiRequest(`/api/sale/periodic-report/items/${id}`, { method: 'DELETE' });
      notify?.('ลบรายการแล้ว');
      loadReport();
    } catch (err) {
      notify?.(err.message, 'error');
    }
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
          <button type="button" onClick={loadReport} className="btn-secondary">
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
          </button>
          {canWrite && (
            <button type="button" onClick={() => openAddItem('loan_payable')} className="btn-secondary border-indigo-200 text-indigo-700 hover:bg-indigo-50">
              <Plus className="w-3.5 h-3.5" /> เพิ่มเงินกู้ / ลูกหนี้บุคคล
            </button>
          )}
          {canExport && (
            <button type="button" onClick={handleExportExcel} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
              <FileSpreadsheet className="w-3.5 h-3.5" /> ส่งออก Excel
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">รวมลูกหนี้ + เงินสด + ค้ำประกัน</div>
          <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums">฿{formatCurrency(pos.total_receivable_all || 0)}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">รวมเจ้าหนี้ + เงินกู้ยืม</div>
          <div className="text-lg font-bold text-rose-700 font-mono tabular-nums">฿{formatCurrency(pos.total_payable_all || 0)}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">ฐานะสุทธิ (ลูกหนี้ - เจ้าหนี้)</div>
          <div className={`text-lg font-bold font-mono tabular-nums ${(pos.net_position || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            ฿{formatCurrency(pos.net_position || 0)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
          <div className="text-[11px] text-slate-500">งานเช่าคงเหลือรอวางบิล ({rentalSum.count || 0} สัญญา)</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">฿{formatCurrency(rentalSum.remaining_amount || 0)}</div>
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
                        <td className="py-2 px-3 text-right font-mono font-bold text-indigo-700">฿{formatCurrency(pos.ar_balance || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      {(pos.banks || []).map((b) => (
                        <tr key={b.id}>
                          <td className="py-2 px-3">{b.bank_name} ({b.account_no || b.account_name})</td>
                          <td className="py-2 px-3 text-right font-mono">฿{formatCurrency(b.balance)}</td>
                          <td className="py-2 px-3 text-slate-500">{formatThaiDate(b.last_date)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="py-2 px-3">เงินสดย่อยรวม</td>
                        <td className="py-2 px-3 text-right font-mono">฿{formatCurrency(pos.petty_cash_total || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3">เงินค้ำประกัน / Retention</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700">฿{formatCurrency(pos.retention_ar || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      <tr className="bg-amber-50/60 font-bold">
                        <td className="py-2 px-3">ลูกหนี้ รวม (1)</td>
                        <td className="py-2 px-3 text-right font-mono">฿{formatCurrency(pos.ar_group1_total || 0)}</td>
                        <td className="py-2 px-3" />
                      </tr>
                      {(pos.personal_ar || []).map((pa) => (
                        <tr key={pa.id} className="bg-sky-50/30">
                          <td className="py-2 px-3">
                            <span className="font-semibold">[ลูกหนี้บุคคล]</span> {pa.title}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">฿{formatCurrency(pa.balance_amount)}</td>
                          <td className="py-2 px-3 flex items-center justify-between gap-1 text-slate-500">
                            <span>{pa.notes || '—'}</span>
                            {canWrite && (
                              <span className="inline-flex items-center gap-1">
                                <button type="button" onClick={() => openEditItem(pa)} className="p-1 text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"><Pencil className="w-3 h-3" /></button>
                                {canDelete && <button type="button" onClick={() => handleDeleteItem(pa.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"><Trash2 className="w-3 h-3" /></button>}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {(pos.pending_manual || []).map((pb) => (
                        <tr key={pb.id} className="bg-slate-50/60">
                          <td className="py-2 px-3"><span className="font-semibold">[รอวางบิล]</span> {pb.title}</td>
                          <td className="py-2 px-3 text-right font-mono">฿{formatCurrency(pb.balance_amount)}</td>
                          <td className="py-2 px-3 flex items-center justify-between gap-1 text-slate-500">
                            <span>{pb.notes || '—'}</span>
                            {canWrite && (
                              <span className="inline-flex items-center gap-1">
                                <button type="button" onClick={() => openEditItem(pb)} className="p-1 text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"><Pencil className="w-3 h-3" /></button>
                                {canDelete && <button type="button" onClick={() => handleDeleteItem(pb.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"><Trash2 className="w-3 h-3" /></button>}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {(pos.pending_sos || []).map((so) => (
                        <tr key={`so-${so.id}`}>
                          <td className="py-2 px-3 text-slate-700">[SO รอเปิดบิล] {so.doc_number} — {so.customer_name}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-500">฿{formatCurrency(so.grand_total)}</td>
                          <td className="py-2 px-3 text-slate-400">{so.subject || 'รอส่งมอบ/วางบิล'}</td>
                        </tr>
                      ))}
                      <tr className="bg-orange-50 font-bold text-slate-900">
                        <td className="py-2 px-3">รวมลูกหนี้ทั้งหมด (1 + 2)</td>
                        <td className="py-2 px-3 text-right font-mono text-indigo-700">฿{formatCurrency(pos.total_receivable_all || 0)}</td>
                        <td className="py-2 px-3">บาท</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Right: AP + Loans */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-rose-50 border-b border-slate-200 font-bold text-rose-900 flex items-center justify-between">
                    <span>เจ้าหนี้การค้า + เงินกู้ยืม / ภาระผ่อนชำระ</span>
                    <span className="font-mono">฿{formatCurrency(pos.total_payable_all || 0)}</span>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr>
                        <th className="py-2 px-3">รายการ</th>
                        <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                        <th className="py-2 px-3">หมายเหตุ / งวด</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 font-semibold text-slate-900">เจ้าหนี้การค้า (AP)</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">฿{formatCurrency(pos.ap_balance || 0)}</td>
                        <td className="py-2 px-3 text-slate-500">{formatThaiDate(asOf)}</td>
                      </tr>
                      {(pos.loans || []).length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-6 text-center text-slate-400">
                            ยังไม่มีรายการเงินกู้ยืม/ภาระผ่อนชำระ (กด "+ เพิ่มเงินกู้ / ลูกหนี้บุคคล" เพื่อเพิ่ม)
                          </td>
                        </tr>
                      ) : (
                        pos.loans.map((ln) => (
                          <tr key={ln.id}>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900">{ln.title}</div>
                              {ln.installment_amount > 0 && (
                                <div className="text-[10px] text-slate-500">งวดละ ฿{formatCurrency(ln.installment_amount)}</div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-amber-800">฿{formatCurrency(ln.balance_amount)}</td>
                            <td className="py-2 px-3">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-slate-600">
                                  {ln.total_installments > 0 ? `งวดที่ ${ln.paid_installments}/${ln.total_installments} ` : ''}
                                  {ln.notes}
                                </span>
                                {canWrite && (
                                  <span className="inline-flex items-center gap-1 shrink-0">
                                    <button type="button" onClick={() => openEditItem(ln)} className="p-1 text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"><Pencil className="w-3 h-3" /></button>
                                    {canDelete && <button type="button" onClick={() => handleDeleteItem(ln.id)} className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"><Trash2 className="w-3 h-3" /></button>}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                      <tr className="bg-amber-50/70 font-bold">
                        <td className="py-2 px-3">รวมเจ้าหนี้ + เงินกู้ทั้งหมด</td>
                        <td className="py-2 px-3 text-right font-mono text-rose-700">฿{formatCurrency(pos.total_payable_all || 0)}</td>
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
                                <td className="py-2 px-3 text-right font-mono text-emerald-700 font-semibold">฿{formatCurrency(r.paid_amount)}</td>
                                <td className="py-2 px-3 text-right font-mono">฿{formatCurrency(r.initial_amount)}</td>
                                <td className="py-2 px-3 text-right font-mono text-indigo-700">฿{formatCurrency(r.billed_amount)}</td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-amber-800">฿{formatCurrency(r.remaining_amount)}</td>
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
                                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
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
                                              <td className="py-1.5 px-2.5 text-right font-mono">฿{formatCurrency(sc.amount)}</td>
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

      {/* Add/Edit Off-Invoice Item Modal */}
      {itemModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="รายการเงินกู้ / ลูกหนี้บุคคล">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-md animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-indigo-50/70">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Landmark className="w-4 h-4 text-indigo-600" />
                {itemModal.id ? 'แก้ไขรายการรายงานประจำ' : 'เพิ่มรายการเงินกู้ / ลูกหนี้บุคคล / รอวางบิล'}
              </h3>
              <button type="button" onClick={() => setItemModal(null)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ประเภท *</label>
                  <select
                    value={itemModal.item_type}
                    disabled={Boolean(itemModal.id)}
                    onChange={(e) => setItemModal({ ...itemModal, item_type: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="loan_payable">เงินกู้ยืม / ภาระผ่อนชำระ (ฝั่งเจ้าหนี้)</option>
                    <option value="personal_ar">ลูกหนี้บุคคล (ฝั่งลูกหนี้)</option>
                    <option value="pending_billing">รายการรอวางบิลเพิ่มเติม (ฝั่งลูกหนี้)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ชื่อรายการ *</label>
                  <input
                    type="text"
                    value={itemModal.title}
                    onChange={(e) => setItemModal({ ...itemModal, title: e.target.value })}
                    placeholder="เช่น เงินกู้ธนาคารกรุงศรี / คุณรุ่ง"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">เงินต้น</label>
                  <input type="number" step="0.01" value={itemModal.principal_amount} onChange={(e) => setItemModal({ ...itemModal, principal_amount: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono text-right" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ดอกเบี้ยรวม</label>
                  <input type="number" step="0.01" value={itemModal.interest_amount} onChange={(e) => setItemModal({ ...itemModal, interest_amount: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono text-right" />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">ชำระแล้วสะสม</label>
                  <input type="number" step="0.01" value={itemModal.paid_amount} onChange={(e) => setItemModal({ ...itemModal, paid_amount: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono text-right" />
                </div>
                <div>
                  <label className="block font-semibold text-indigo-700 mb-1">ยอดคงเหลือสุทธิ *</label>
                  <input type="number" step="0.01" value={itemModal.balance_amount} onChange={(e) => setItemModal({ ...itemModal, balance_amount: e.target.value })} placeholder="คำนวณอัตโนมัติถ้าเว้นว่าง" className="w-full px-2.5 py-1.5 rounded-xl border border-indigo-300 font-mono font-bold text-right" />
                </div>
              </div>

              {itemModal.item_type === 'loan_payable' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">ค่างวดต่อเดือน</label>
                    <input type="number" step="0.01" value={itemModal.installment_amount} onChange={(e) => setItemModal({ ...itemModal, installment_amount: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono text-right" />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">จ่ายแล้ว (งวด)</label>
                    <input type="number" value={itemModal.paid_installments} onChange={(e) => setItemModal({ ...itemModal, paid_installments: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono text-right" />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">ทั้งหมด (งวด)</label>
                    <input type="number" value={itemModal.total_installments} onChange={(e) => setItemModal({ ...itemModal, total_installments: e.target.value })} className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono text-right" />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-600 mb-1">หมายเหตุ</label>
                <input type="text" value={itemModal.notes} onChange={(e) => setItemModal({ ...itemModal, notes: e.target.value })} placeholder="เช่น จ่าย 30/11/69" className="w-full px-3 py-1.5 rounded-xl border border-slate-300" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setItemModal(null)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" disabled={savingItem} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                  {savingItem ? 'กำลังบันทึก...' : 'บันทึกรายการ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
