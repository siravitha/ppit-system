import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Calculator,
  CheckCircle2,
  Banknote,
  Plus,
  Trash2,
  Target,
  SlidersHorizontal,
  RefreshCw,
  X
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { fetchSaleEmployees } from '../../../client/src/utils/centralData';
import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import ThaiMonthInput from '../../../client/src/components/ThaiMonthInput';

const STATUS_BADGES = {
  pending: { label: 'รอลูกค้าชำระ (RC)', cls: 'bg-amber-100 text-amber-800' },
  eligible: { label: 'พร้อมจ่าย (รับเงินแล้ว)', cls: 'bg-sky-100 text-sky-700' },
  approved: { label: 'อนุมัติแล้ว', cls: 'bg-indigo-100 text-indigo-700' },
  paid: { label: 'ออก PV จ่ายแล้ว', cls: 'bg-emerald-100 text-emerald-700' },
  ineligible: { label: 'ไม่เข้าเกณฑ์มาร์จิ้น', cls: 'bg-rose-100 text-rose-700' }
};

export default function CommissionPage({ currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canFinance = hasPerm(currentUser, 'page_finance');

  const [tab, setTab] = useState('records'); // 'records' | 'targets' | 'rules'
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);
  const [targets, setTargets] = useState([]);
  const [rules, setRules] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [busy, setBusy] = useState(false);

  const [payModal, setPayModal] = useState(false);
  const [whtRate, setWhtRate] = useState('3');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [targetForm, setTargetForm] = useState({ employee_id: '', target_amount: '', rule_id: '' });
  const [ruleModal, setRuleModal] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    name: '',
    calc_base: 'gross_profit',
    rate_type: 'tiered',
    flat_rate: 5,
    min_margin_pct: 10,
    require_collection: true,
    is_default: false,
    tiers: [
      { min_pct: 0, max_pct: 80, rate: 3 },
      { min_pct: 80, max_pct: 100, rate: 5 },
      { min_pct: 100, max_pct: 9999, rate: 8 }
    ]
  });

  const loadAll = useCallback(async () => {
    try {
      const [recRes, tgtRes, ruleRes, empList] = await Promise.all([
        apiRequest(`/api/erp/commissions/records?period=${period}`),
        apiRequest(`/api/erp/commissions/targets?period=${period}`),
        apiRequest('/api/erp/commissions/rules'),
        fetchSaleEmployees({ activeOnly: true }).catch(() => [])
      ]);
      setRecords(recRes.data || []);
      setSummary(recRes.summary || {});
      setTargets(tgtRes.data || []);
      setRules(ruleRes.data || []);
      setEmployees(Array.isArray(empList) ? empList : []);
      setSelectedIds([]);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }, [period, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCalculate() {
    setBusy(true);
    try {
      const res = await apiRequest('/api/erp/commissions/calculate', {
        method: 'POST',
        body: { period_key: period }
      });
      notify?.(`คำนวณค่าคอมมิชชั่นงวด ${period} สำเร็จ (${res.calculated || 0} รายการ)`);
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveSelected() {
    const eligibleSelected = records
      .filter((r) => selectedIds.includes(r.id) && r.status === 'eligible')
      .map((r) => r.id);
    if (eligibleSelected.length === 0) {
      notify?.('กรุณาเลือกรายการสถานะ "พร้อมจ่าย (รับเงินแล้ว)" ที่ต้องการอนุมัติ', 'error');
      return;
    }
    try {
      const res = await apiRequest('/api/erp/commissions/approve', {
        method: 'POST',
        body: { ids: eligibleSelected }
      });
      notify?.(`อนุมัติรายการค่าคอมมิชชั่น ${res.approved} รายการเรียบร้อย`);
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handlePaySelected(e) {
    e.preventDefault();
    const approvedSelected = records
      .filter((r) => selectedIds.includes(r.id) && r.status === 'approved')
      .map((r) => r.id);
    if (approvedSelected.length === 0) {
      notify?.('กรุณาเลือกรายการสถานะ "อนุมัติแล้ว" เพื่อสร้างใบสำคัญจ่าย (PV)', 'error');
      return;
    }
    try {
      const res = await apiRequest('/api/erp/commissions/pay', {
        method: 'POST',
        body: {
          ids: approvedSelected,
          payment_date: paymentDate,
          wht_rate: Number(whtRate) || 0
        }
      });
      notify?.(`ออกใบสำคัญจ่าย (PV) สำเร็จ ${res.created_pvs?.length || 0} ฉบับ`);
      setPayModal(false);
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleSaveTarget(e) {
    e.preventDefault();
    if (!targetForm.employee_id) return;
    try {
      await apiRequest('/api/erp/commissions/targets', {
        method: 'POST',
        body: {
          period_key: period,
          employee_id: Number(targetForm.employee_id),
          target_amount: Number(targetForm.target_amount) || 0,
          rule_id: targetForm.rule_id ? Number(targetForm.rule_id) : null
        }
      });
      notify?.('บันทึกเป้าหมายยอดขายเรียบร้อย');
      setTargetForm({ employee_id: '', target_amount: '', rule_id: '' });
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreateRule(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/erp/commissions/rules', {
        method: 'POST',
        body: {
          ...ruleForm,
          tiers_json: ruleForm.tiers
        }
      });
      notify?.('บันทึกกติกาค่าคอมมิชชั่นเรียบร้อย');
      setRuleModal(false);
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            ค่าคอมมิชชั่น & Incentive พนักงานขาย
          </h1>
          <p className="text-xs text-slate-500">
            คำนวณจากกำไรขั้นต้น/ยอดขาย (หัก Margin Floor), ปลดล็อกสิทธิ์เมื่อรับชำระเงิน (RC), อนุมัติและออกใบสำคัญจ่าย (PV)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ThaiMonthInput value={period} onChange={(e) => setPeriod(e.target.value)} />
          <HeaderActionsDropdown
            label="จัดการ / คำนวณ"
            items={[
              { id: 'refresh', label: 'รีเฟรชข้อมูล', icon: RefreshCw, onClick: loadAll },
              {
                id: 'calc',
                label: 'คำนวณยอดเดือนนี้',
                icon: Calculator,
                iconClassName: 'text-indigo-600',
                variant: 'accent',
                hidden: !canWrite,
                disabled: busy,
                onClick: handleCalculate
              },
              {
                id: 'approve',
                label: 'อนุมัติรายการที่เลือก',
                icon: CheckCircle2,
                iconClassName: 'text-emerald-600',
                hidden: !(canWrite && tab === 'records'),
                onClick: handleApproveSelected
              },
              {
                id: 'pay_pv',
                label: 'ออกใบสำคัญจ่าย (PV)',
                icon: Banknote,
                variant: 'primary',
                hidden: !(canFinance && tab === 'records'),
                onClick: () => setPayModal(true)
              },
              {
                id: 'new_rule',
                label: '+ เพิ่มกติกาคอมมิชชั่น',
                icon: Plus,
                variant: 'primary',
                hidden: !(canWrite && tab === 'rules'),
                onClick: () => setRuleModal(true)
              }
            ]}
          />
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-slate-400 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">คอมฯ คำนวณรวมทั้งเดือน</div>
          <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">฿{formatCurrency(summary.total_commission || 0)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">รอลูกค้าชำระ (Pending)</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">฿{formatCurrency(summary.pending_amount || 0)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">รับเงินแล้วพร้อมจ่าย (Eligible)</div>
          <div className="text-lg font-bold text-sky-700 font-mono tabular-nums">฿{formatCurrency(summary.eligible_amount || 0)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">อนุมัติ / จ่าย PV แล้ว</div>
          <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
            ฿{formatCurrency((summary.approved_amount || 0) + (summary.paid_amount || 0))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 inline-flex bg-white p-1 rounded-xl border border-slate-200 text-xs font-semibold gap-1 self-start">
        {[
          { id: 'records', label: '1. คำนวณ & อนุมัติจ่ายรายเดือน', icon: Calculator },
          { id: 'targets', label: '2. เป้าหมายยอดขายรายบุคคล', icon: Target },
          { id: 'rules', label: '3. กติกา & อัตราคอมมิชชั่น', icon: SlidersHorizontal }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition ${
                tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RECORDS */}
      {tab === 'records' && (
        <div className="card-fit-hd p-3 overflow-y-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2 px-2 w-8 text-center">
                  <input
                    type="checkbox"
                    checked={records.length > 0 && selectedIds.length === records.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? records.map((r) => r.id) : [])}
                  />
                </th>
                <th className="py-2 px-2 text-left">พนักงานขาย</th>
                <th className="py-2 px-2 text-left">เอกสาร / ลูกค้า</th>
                <th className="py-2 px-2 text-right">ยอดก่อน VAT</th>
                <th className="py-2 px-2 text-right">กำไรขั้นต้น (%)</th>
                <th className="py-2 px-2 text-right">รับเงินแล้ว</th>
                <th className="py-2 px-2 text-right">อัตรา</th>
                <th className="py-2 px-2 text-right">ยอดพร้อมจ่าย</th>
                <th className="py-2 px-2 text-center">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    ยังไม่มีข้อมูลคำนวณในงวด {period} — กดเมนู &quot;จัดการ / คำนวณ → คำนวณยอดเดือนนี้&quot;
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const badge = STATUS_BADGES[r.status] || STATUS_BADGES.pending;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(r.id)}
                          onChange={() => toggleSelect(r.id)}
                        />
                      </td>
                      <td className="py-2 px-2 font-semibold text-slate-800">{r.employee_name}</td>
                      <td className="py-2 px-2">
                        <div className="font-mono font-bold text-indigo-700">{r.doc_number}</div>
                        <div className="text-[11px] text-slate-500">{r.customer_name} • {formatThaiDate(r.doc_date)}</div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono">฿{formatCurrency(r.net_sales)}</td>
                      <td className="py-2 px-2 text-right font-mono">
                        ฿{formatCurrency(r.gross_profit)}{' '}
                        <span className="text-[10px] text-slate-400">({r.margin_percent}%)</span>
                      </td>
                      <td className="py-2 px-2 text-right font-mono">{Math.round((r.collected_ratio || 0) * 100)}%</td>
                      <td className="py-2 px-2 text-right font-mono font-semibold">{r.applied_rate}%</td>
                      <td className="py-2 px-2 text-right font-mono font-bold text-emerald-700">
                        ฿{formatCurrency(r.payable_amount)}
                      </td>
                      <td className="py-2 px-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.cls}`} title={r.ineligible_reason || ''}>
                          {badge.label}
                        </span>
                        {r.pv_number && <div className="text-[10px] font-mono text-emerald-700 mt-0.5">{r.pv_number}</div>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: TARGETS */}
      {tab === 'targets' && (
        <div className="card-fit-hd p-4 overflow-y-auto space-y-4">
          {canWrite && (
            <form onSubmit={handleSaveTarget} className="grid grid-cols-1 md:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs items-end">
              <div>
                <label className="block text-slate-600 mb-1">พนักงานขาย</label>
                <select
                  required
                  value={targetForm.employee_id}
                  onChange={(e) => setTargetForm((p) => ({ ...p, employee_id: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">— เลือกพนักงาน —</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">เป้ายอดขายเดือนนี้ (บาท)</label>
                <input
                  required
                  type="number"
                  step="any"
                  value={targetForm.target_amount}
                  onChange={(e) => setTargetForm((p) => ({ ...p, target_amount: e.target.value }))}
                  placeholder="เช่น 500000"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">ใช้กติกา</label>
                <select
                  value={targetForm.rule_id}
                  onChange={(e) => setTargetForm((p) => ({ ...p, rule_id: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">ใช้กติกาหลักอัตโนมัติ</option>
                  {rules.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700 justify-center">
                <Plus className="w-3.5 h-3.5" /> บันทึกเป้าหมาย
              </button>
            </form>
          )}
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3 text-left">พนักงานขาย</th>
                <th className="py-2 px-3 text-right">เป้ายอดขาย (บาท)</th>
                <th className="py-2 px-3 text-left">กติกาที่ใช้</th>
                <th className="py-2 px-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {targets.length === 0 ? (
                <tr><td colSpan={4} className="py-8 text-center text-slate-400">ยังไม่ได้ตั้งเป้าหมายรายบุคคลสำหรับงวด {period}</td></tr>
              ) : targets.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 px-3 font-semibold text-slate-800">{t.employee_name}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700">฿{formatCurrency(t.target_amount)}</td>
                  <td className="py-2.5 px-3 text-slate-600">{t.rule_name || 'กติกาหลัก'}</td>
                  <td className="py-2.5 px-3 text-right">
                    {canWrite && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/erp/commissions/targets/${t.id}`, { method: 'DELETE' });
                          loadAll();
                        }}
                        className="text-rose-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: RULES */}
      {tab === 'rules' && (
        <div className="card-fit-hd p-4 overflow-y-auto space-y-3">
          {rules.map((r) => (
            <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900">{r.name}</span>
                  {r.is_default ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold">กติกาหลัก</span>
                  ) : null}
                </div>
                <div className="text-xs text-slate-600 flex flex-wrap gap-3">
                  <span>ฐานคำนวณ: <strong>{r.calc_base === 'net_sales' ? 'ยอดขายสุทธิ (ก่อน VAT)' : 'กำไรขั้นต้น (Gross Profit)'}</strong></span>
                  <span>รูปแบบ: <strong>{r.rate_type === 'flat' ? `อัตราคงที่ ${r.flat_rate}%` : 'อัตราก้าวหน้าตามเป้า (Tiered)'}</strong></span>
                  <span>Margin Floor: <strong>{r.min_margin_pct}%</strong></span>
                  <span>เงื่อนไขจ่าย: <strong>{r.require_collection ? 'รับชำระเงิน (RC) แล้ว' : 'เมื่อออกบิล'}</strong></span>
                </div>
              </div>
              {canWrite && !r.is_default && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/erp/commissions/rules/${r.id}`, { method: 'DELETE' });
                    loadAll();
                  }}
                  className="text-rose-600 hover:underline text-xs font-semibold cursor-pointer"
                >
                  ลบ
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal: Pay PV */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handlePaySelected} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">ออกใบสำคัญจ่าย (PV) ค่าคอมมิชชั่น</h3>
              <button type="button" onClick={() => setPayModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">วันที่จ่ายเงิน</label>
              <input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">อัตราภาษีหัก ณ ที่จ่าย (%)</label>
              <select value={whtRate} onChange={(e) => setWhtRate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="0">0% (ไม่หัก ณ ที่จ่าย)</option>
                <option value="3">3% (ค่านายหน้า/บริการ)</option>
                <option value="5">5% (รางวัล/ส่งเสริมการขาย)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayModal(false)} className="btn-secondary">ยกเลิก</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">ยืนยันออก PV</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: New Rule */}
      {ruleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateRule} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">สร้างกติกาค่าคอมมิชชั่นใหม่</h3>
              <button type="button" onClick={() => setRuleModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">ชื่อกติกา *</label>
              <input required type="text" value={ruleForm.name} onChange={(e) => setRuleForm((p) => ({ ...p, name: e.target.value }))} placeholder="เช่น คอมมิชชั่นงานโครงการ 2569" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">ฐานคำนวณ</label>
                <select value={ruleForm.calc_base} onChange={(e) => setRuleForm((p) => ({ ...p, calc_base: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option value="gross_profit">กำไรขั้นต้น (Gross Profit)</option>
                  <option value="net_sales">ยอดขายสุทธิ (ก่อน VAT)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">รูปแบบอัตรา</label>
                <select value={ruleForm.rate_type} onChange={(e) => setRuleForm((p) => ({ ...p, rate_type: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option value="tiered">อัตราก้าวหน้าตามเป้า (Tiered)</option>
                  <option value="flat">อัตราคงที่ (Flat %)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Margin Floor ขั้นต่ำ (%)</label>
                <input type="number" step="0.1" value={ruleForm.min_margin_pct} onChange={(e) => setRuleForm((p) => ({ ...p, min_margin_pct: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
              </div>
              {ruleForm.rate_type === 'flat' && (
                <div>
                  <label className="block text-slate-600 mb-1">อัตราคอมมิชชั่น (%)</label>
                  <input type="number" step="0.1" value={ruleForm.flat_rate} onChange={(e) => setRuleForm((p) => ({ ...p, flat_rate: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input type="checkbox" checked={ruleForm.require_collection} onChange={(e) => setRuleForm((p) => ({ ...p, require_collection: e.target.checked }))} />
              <span>ปลดล็อกจ่ายเมื่อรับชำระเงิน (RC) แล้วเท่านั้น</span>
            </label>
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input type="checkbox" checked={ruleForm.is_default} onChange={(e) => setRuleForm((p) => ({ ...p, is_default: e.target.checked }))} />
              <span>ตั้งเป็นกติกาหลัก</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRuleModal(false)} className="btn-secondary">ยกเลิก</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกกติกา</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
