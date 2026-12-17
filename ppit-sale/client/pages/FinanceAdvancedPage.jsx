import AccountingPrintCenter from '../components/AccountingPrintCenter';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Landmark,
  Building,
  Plus,
  Upload,
  Sparkles,
  BellRing,
  Send,
  Trash2,
  CheckCircle2,
  X,
  Wallet,
  Banknote,
  Printer
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate, formatThaiMonthYear } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import ThaiMonthInput from '../../../client/src/components/ThaiMonthInput';
import EditableSelect from '../../../client/src/components/EditableSelect';
import PurchaseGrPrintModal from '../components/PurchaseGrPrintModal';
import PaginationBar, { useAutoFitPageSize, usePageSize } from '../../../client/src/components/PaginationBar';
import BulkActionBar, { useBulkSelection, runBulkActions } from '../../../client/src/components/BulkActionBar';

export default function FinanceAdvancedPage({ defaultTab = '', currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');

  const [tab, setTab] = useState(defaultTab || 'bank'); // 'bank' | 'assets' | 'alerts' | 'petty_cash' | 'cash_advance'

  useEffect(() => {
    if (defaultTab) setTab(defaultTab);
  }, [defaultTab]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [selectedBankId, setSelectedBankId] = useState('');
  const [bankTxs, setBankTxs] = useState([]);
  const [assets, setAssets] = useState([]);
  const [bulkAssetBusy, setBulkAssetBusy] = useState(false);
  const assetBulk = useBulkSelection(assets);
  const [arPreview, setArPreview] = useState(null);
  const [depPeriod, setDepPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [saving, setSaving] = useState(false);

  const [pettyFunds, setPettyFunds] = useState([]);
  const [pettyVouchers, setPettyVouchers] = useState([]);
  const [cashAdvances, setCashAdvances] = useState([]);
  const [projects, setProjects] = useState([]);
  const tableRef = useRef(null);
  const [page, setPage] = useState(1);
  const [subPageSize, setSubPageSize] = usePageSize('finance_adv_sub', 10);

  const autoPageSize = useAutoFitPageSize(tableRef, {
    rowHeight: 48,
    headerHeight: 38,
    minRows: 5,
    watch: `${tab}:${selectedBankId}`
  });

  useEffect(() => {
    setPage(1);
  }, [tab, selectedBankId]);

  function slicePaged(rows, size) {
    const list = Array.isArray(rows) ? rows : [];
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * size;
    return { rows: list.slice(start, start + size), total: list.length, page: safePage };
  }

  const bankPaged = slicePaged(bankTxs, autoPageSize);
  const assetPaged = slicePaged(assets, autoPageSize);
  const pettyPaged = slicePaged(pettyVouchers, subPageSize);
  const advancePaged = slicePaged(cashAdvances, subPageSize);

  const [fundForm, setFundForm] = useState({ fund_name: '', limit_amount: '10000' });
  const [pcvForm, setPcvForm] = useState({
    fund_id: '',
    voucher_date: new Date().toISOString().slice(0, 10),
    voucher_type: 'expense',
    description: '',
    amount: '',
    vat_amount: '0'
  });
  const [advForm, setAdvForm] = useState({
    advance_date: new Date().toISOString().slice(0, 10),
    project_id: '',
    purpose: '',
    amount_requested: ''
  });
  const [settleTarget, setSettleTarget] = useState(null);
  const [settleForm, setSettleForm] = useState({ amount_cleared: '', amount_returned: '0' });
  const [printVoucher, setPrintVoucher] = useState(null); // null | { mode: 'PCV' | 'ADV', doc }

  const [bankModal, setBankModal] = useState(false);
  const [bankForm, setBankForm] = useState({ bank_name: '', branch: '', account_no: '', account_name: '', opening_balance: '0' });
  const [assetModal, setAssetModal] = useState(false);
  const [assetForm, setAssetForm] = useState({
    name: '',
    category: 'อุปกรณ์คอมพิวเตอร์และสำนักงาน',
    purchase_date: new Date().toISOString().slice(0, 10),
    purchase_cost: '',
    salvage_value: '1',
    useful_life_years: '5',
    serial_no: ''
  });

  const loadData = useCallback(async () => {
    try {
      const [bAcc, aRes, arRes, pfRes, pvRes, caRes, prRes] = await Promise.all([
        apiRequest('/api/finance/bank-accounts'),
        apiRequest('/api/finance/assets'),
        apiRequest('/api/finance/ar-alert-preview'),
        apiRequest('/api/finance/petty-cash/funds'),
        apiRequest('/api/finance/petty-cash/vouchers'),
        apiRequest('/api/finance/cash-advances'),
        apiRequest('/api/projects')
      ]);
      const accs = bAcc.data || [];
      setBankAccounts(accs);
      if (!selectedBankId && accs.length > 0) setSelectedBankId(String(accs[0].id));
      setAssets(aRes.data || []);
      setArPreview(arRes.preview || null);
      const funds = pfRes.data || [];
      setPettyFunds(funds);
      setPcvForm((prev) => ({ ...prev, fund_id: prev.fund_id || (funds[0] ? String(funds[0].id) : '') }));
      setPettyVouchers(pvRes.data || []);
      setCashAdvances(caRes.data || []);
      setProjects(prRes.data || []);

      const qs = selectedBankId ? `?bank_account_id=${selectedBankId}` : '';
      const txRes = await apiRequest(`/api/finance/bank-transactions${qs}`);
      setBankTxs(txRes.data || []);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }, [selectedBankId, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleAddBank(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/finance/bank-accounts', { method: 'POST', body: bankForm });
      notify?.('เพิ่มบัญชีธนาคารเรียบร้อยแล้ว');
      setBankModal(false);
      setBankForm({ bank_name: '', branch: '', account_no: '', account_name: '', opening_balance: '0' });
      setSelectedBankId(String(res.data.id));
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleImportStatement(e) {
    const file = e.target.files?.[0];
    if (!file || !selectedBankId) return notify?.('กรุณาเลือกบัญชีธนาคารก่อนนำเข้า', 'error');
    const fd = new FormData();
    fd.append('bank_account_id', selectedBankId);
    fd.append('file', file);
    try {
      const res = await apiRequest('/api/finance/bank-transactions/import', { method: 'POST', body: fd });
      notify?.(`นำเข้า Statement สำเร็จ ${res.imported} รายการ`);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleAutoMatch() {
    if (saving) return;
    setSaving(true);
    try {
      const res = await apiRequest('/api/finance/bank-transactions/auto-match', { method: 'POST', body: {} });
      notify?.(`จับคู่อัตโนมัติสำเร็จ ${res.matched} รายการ`);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddAsset(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await apiRequest('/api/finance/assets', { method: 'POST', body: assetForm });
      notify?.('ขึ้นทะเบียนสินทรัพย์ถาวรเรียบร้อยแล้ว');
      setAssetModal(false);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRunDepreciation() {
    if (saving) return;
    if (!window.confirm(`ยืนยันคำนวณและลงบัญชีค่าเสื่อมราคาประจำเดือน ${formatThaiMonthYear(depPeriod)} หรือไม่?`)) return;
    setSaving(true);
    try {
      const res = await apiRequest('/api/finance/assets/run-depreciation', {
        method: 'POST',
        body: { period_key: depPeriod }
      });
      notify?.(`คำนวณค่าเสื่อม ${res.processed} รายการ รวม ฿${formatCurrency(res.total_depreciation)} เรียบร้อยแล้ว`);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendArAlert() {
    if (saving) return;
    setSaving(true);
    try {
      const res = await apiRequest('/api/finance/send-ar-alert', { method: 'POST', body: {} });
      notify?.(`ส่งแจ้งเตือนลูกหนี้ผ่าน ${(res.channels || []).join(' & ')} สำเร็จ!`);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-600" />
            การเงินขั้นสูง: กระทบยอดธนาคาร สินทรัพย์ & แจ้งเตือนลูกหนี้
          </h1>
          {tab!=='assets' && <AccountingPrintCenter currentUser={currentUser} initial={tab==='petty_cash'?'PC-REPORT':tab==='cash_advance'?'ADV-CLR':'BANK-REC'} />}
          <p className="text-xs text-slate-500">
            นำเข้า Bank Statement จับคู่อัตโนมัติ, ทะเบียนสินทรัพย์ & ค่าเสื่อมราคา และแจ้งเตือนลูกหนี้ค้างชำระ via LINE/Telegram
          </p>
        </div>

        {tab === 'assets' && <AccountingPrintCenter initial="FA-REG" period={depPeriod} currentUser={currentUser} />}
        <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
          {[
            { id: 'bank', label: '1. กระทบยอดธนาคาร', icon: Landmark },
            { id: 'assets', label: '2. สินทรัพย์ & ค่าเสื่อมราคา', icon: Building },
            { id: 'alerts', label: '3. แจ้งเตือนลูกหนี้ (LINE/TG)', icon: BellRing },
            { id: 'petty_cash', label: '4. เงินสดย่อย (Petty Cash)', icon: Wallet },
            { id: 'cash_advance', label: '5. เงินทดรองหน้างาน (Advance)', icon: Banknote }
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
                  tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="card-fit-hd">
        {tab === 'bank' && (
          <>
            <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedBankId}
                  onChange={(e) => setSelectedBankId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold"
                >
                  <option value="">ทุกบัญชีธนาคาร</option>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bank_name} ({b.account_no}) — คงเหลือ ฿{formatCurrency(b.computed_balance)}
                    </option>
                  ))}
                </select>
                {canWrite && (
                  <button type="button" onClick={() => setBankModal(true)} className="btn-secondary py-1! min-h-7!">
                    <Plus className="w-3.5 h-3.5" /> เพิ่มบัญชีธนาคาร
                  </button>
                )}
              </div>
              {canWrite && (
                <div className="flex items-center gap-2">
                  <label className="btn-secondary py-1! min-h-7! cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> นำเข้า CSV / Excel Statement
                    <input type="file" accept=".csv,.xlsx,.xls,.txt,.tsv" onChange={handleImportStatement} className="hidden" />
                  </label>
                  <button type="button" onClick={handleAutoMatch} className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-1! min-h-7!">
                    <Sparkles className="w-3.5 h-3.5" /> จับคู่อัตโนมัติ (Auto-Match)
                  </button>
                </div>
              )}
            </div>

            <div ref={tableRef} className="table-fit-hd">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-3">วันที่</th>
                    <th className="py-2 px-3">ธนาคาร / รายการเดินบัญชี</th>
                    <th className="py-2 px-3 text-right">เงินเข้า (+)</th>
                    <th className="py-2 px-3 text-right">เงินออก (-)</th>
                    <th className="py-2 px-3">สถานะจับคู่</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bankPaged.total === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        ยังไม่มีรายการเดินบัญชี กด "+ เพิ่มบัญชีธนาคาร" แล้วนำเข้าไฟล์ CSV/Excel Statement (คอลัมน์: วันที่, รายการ, อ้างอิง, เงินเข้า, เงินออก, คงเหลือ)
                      </td>
                    </tr>
                  ) : (
                    bankPaged.rows.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(tx.tx_date)}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold">{tx.description}</div>
                          <div className="text-[10px] text-slate-400">{tx.bank_name} • {tx.account_no}</div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 font-bold">
                          {Number(tx.deposit) > 0 ? `+${formatCurrency(tx.deposit)}` : '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600 font-bold">
                          {Number(tx.withdrawal) > 0 ? `-${formatCurrency(tx.withdrawal)}` : '-'}
                        </td>
                        <td className="py-2 px-3">
                          {tx.reconcile_status === 'matched' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                              จับคู่แล้ว: {tx.matched_label}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                              รอจับคู่
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={bankPaged.total}
              currentPage={bankPaged.page}
              pageSize={autoPageSize}
              onPageChange={setPage}
              autoFit
              compact
            />
          </>
        )}

        {tab === 'assets' && (
          <>
            <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-slate-800">ทะเบียนสินทรัพย์ถาวร & ค่าเสื่อมราคาเส้นตรง</div>
              {canWrite && (
                <div className="flex flex-wrap items-center gap-2">
                  <ThaiMonthInput value={depPeriod} onChange={(e) => setDepPeriod(e.target.value)} />
                  <button type="button" onClick={handleRunDepreciation} className="btn-secondary py-1! min-h-7!">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" /> คำนวณค่าเสื่อมรายเดือน (ลง JV)
                  </button>
                  <button type="button" onClick={() => setAssetModal(true)} className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-1! min-h-7!">
                    <Plus className="w-3.5 h-3.5" /> ขึ้นทะเบียนสินทรัพย์
                  </button>
                </div>
              )}
            </div>

            <div ref={tableRef} className="table-fit-hd">
              {canDelete && (
                <div className="p-2">
                  <BulkActionBar
                    count={assetBulk.count}
                    totalFiltered={assets.length}
                    onSelectAllFiltered={assetBulk.selectAll}
                    onClear={assetBulk.clear}
                  >
                    <button
                      type="button"
                      disabled={bulkAssetBusy}
                      onClick={async () => {
                        const targets = assets.filter((a) => assetBulk.selectedSet.has(a.id));
                        if (!targets.length) return;
                        if (!window.confirm(`ยืนยันการลบสินทรัพย์ที่เลือก ${targets.length} รายการ ?`)) return;
                        setBulkAssetBusy(true);
                        const { okCount, failCount, firstError } = await runBulkActions(targets, (a) =>
                          apiRequest(`/api/finance/assets/${a.id}`, { method: 'DELETE' })
                        );
                        setBulkAssetBusy(false);
                        if (okCount > 0) {
                          notify?.(`ลบสินทรัพย์แล้ว ${okCount} รายการ`);
                          assetBulk.clear();
                          loadData();
                        }
                        if (failCount > 0) notify?.(`ลบไม่สำเร็จ ${failCount} รายการ: ${firstError}`, 'error');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> ลบที่เลือก ({assetBulk.count})
                    </button>
                  </BulkActionBar>
                </div>
              )}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    {canDelete && (
                      <th className="py-2 px-2.5 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={assetBulk.isPageAllSelected(assetPaged.rows)}
                          onChange={() => assetBulk.togglePage(assetPaged.rows)}
                          aria-label="เลือกทั้งหมดในหน้านี้"
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2 px-3">รหัส</th>
                    <th className="py-2 px-3">ชื่อสินทรัพย์ / หมวดหมู่</th>
                    <th className="py-2 px-3">วันที่ซื้อ</th>
                    <th className="py-2 px-3 text-right">ราคาทุน</th>
                    <th className="py-2 px-3 text-right">ค่าเสื่อมสะสม</th>
                    <th className="py-2 px-3 text-right">มูลค่าสุทธิ (NBV)</th>
                    <th className="py-2 px-3 text-center">อายุ</th>
                    {canDelete && <th className="py-2 px-3 text-right w-14">ลบ</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assetPaged.rows.map((a) => (
                    <tr key={a.id} className={assetBulk.selectedSet.has(a.id) ? 'bg-indigo-50/50' : ''}>
                      {canDelete && (
                        <td className="py-2 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={assetBulk.selectedSet.has(a.id)}
                            onChange={() => assetBulk.toggleOne(a.id)}
                            aria-label={`เลือก ${a.name}`}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 font-mono font-bold text-indigo-700">{a.asset_code}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold">{a.name}</div>
                        <div className="text-[10px] text-slate-400">{a.category}</div>
                      </td>
                      <td className="py-2 px-3">{formatThaiDate(a.purchase_date)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(a.purchase_cost)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">฿{formatCurrency(a.accumulated_depreciation)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">฿{formatCurrency(a.net_book_value)}</td>
                      <td className="py-2 px-3 text-center">{a.useful_life_years} ปี</td>
                      {canDelete && (
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`ลบสินทรัพย์ ${a.asset_code}?`)) return;
                              await apiRequest(`/api/finance/assets/${a.id}`, { method: 'DELETE' });
                              loadData();
                            }}
                            className="p-1 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={assetPaged.total}
              currentPage={assetPaged.page}
              pageSize={autoPageSize}
              onPageChange={setPage}
              autoFit
              compact
            />
          </>
        )}

        {tab === 'alerts' && (
          <div className="p-5 space-y-4 text-xs flex-1 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/70 p-4 rounded-2xl border border-amber-200">
              <div>
                <h2 className="text-sm font-bold text-amber-900">แจ้งเตือนลูกหนี้ครบกำหนด / เกินกำหนดชำระผ่าน LINE & Telegram</h2>
                <p className="text-xs text-amber-800">ดึงรายการใบวางบิล/ใบแจ้งหนี้ค้างรับอัตโนมัติและส่งพร้อมแจ้งเตือนสัญญารายวัน</p>
              </div>
              {canWrite && (
                <button type="button" onClick={handleSendArAlert} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                  <Send className="w-3.5 h-3.5" /> ส่งแจ้งเตือนลูกหนี้ทันที
                </button>
              )}
            </div>

            <div className="bg-slate-900 text-emerald-300 font-mono text-xs p-4 rounded-2xl whitespace-pre-wrap leading-relaxed">
              {arPreview?.text || 'ไม่มีลูกหนี้ค้างชำระเร่งด่วน'}
            </div>
          </div>
        )}

        {tab === 'petty_cash' && (
          <div className="p-4 space-y-4 text-xs flex-1 overflow-y-auto">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 space-y-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900">วงเงินสดย่อย ({pettyFunds.length} วงเงิน)</div>
                  {pettyFunds.map((f) => (
                    <div key={f.id} className="bg-white p-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{f.fund_name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {f.fund_code} • วงเงิน ฿{formatCurrency(f.limit_amount)}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums font-bold text-emerald-700">฿{formatCurrency(f.current_balance)}</div>
                    </div>
                  ))}
                  {canWrite && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!fundForm.fund_name.trim()) return;
                        try {
                          await apiRequest('/api/finance/petty-cash/funds', { method: 'POST', body: fundForm });
                          notify?.('เปิดวงเงินสดย่อยเรียบร้อย');
                          setFundForm({ fund_name: '', limit_amount: '10000' });
                          loadData();
                        } catch (err) {
                          notify?.(err.message, 'error');
                        }
                      }}
                      className="pt-2 border-t border-slate-200 space-y-2"
                    >
                      <input
                        type="text"
                        placeholder="ชื่อวงเงิน เช่น เงินสดย่อยสำนักงาน"
                        value={fundForm.fund_name}
                        onChange={(e) => setFundForm({ ...fundForm, fund_name: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          placeholder="วงเงินตั้งต้น"
                          value={fundForm.limit_amount}
                          onChange={(e) => setFundForm({ ...fundForm, limit_amount: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                        <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap">
                          + เปิดวงเงิน
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {canWrite && pettyFunds.length > 0 && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiRequest('/api/finance/petty-cash/vouchers', { method: 'POST', body: pcvForm });
                        notify?.('บันทึกรายการเงินสดย่อยและลงบัญชีคู่เรียบร้อย');
                        setPcvForm((p) => ({ ...p, description: '', amount: '', vat_amount: '0' }));
                        loadData();
                      } catch (err) {
                        notify?.(err.message, 'error');
                      }
                    }}
                    className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2"
                  >
                    <div className="font-bold text-slate-900">เบิกจ่าย / เติมเงินสดย่อย</div>
                    <select
                      value={pcvForm.fund_id}
                      onChange={(e) => setPcvForm({ ...pcvForm, fund_id: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    >
                      {pettyFunds.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.fund_name} (คงเหลือ ฿{formatCurrency(f.current_balance)})
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={pcvForm.voucher_type}
                        onChange={(e) => setPcvForm({ ...pcvForm, voucher_type: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="expense">จ่ายเงินสดย่อย</option>
                        <option value="replenish">เบิกชดเชย (เติมเงิน)</option>
                      </select>
                      <ThaiDateInput
                        value={pcvForm.voucher_date}
                        onChange={(e) => setPcvForm({ ...pcvForm, voucher_date: e.target.value })}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="รายละเอียด เช่น ค่าส่งเอกสาร / ค่าน้ำมัน..."
                      value={pcvForm.description}
                      onChange={(e) => setPcvForm({ ...pcvForm, description: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        placeholder="จำนวนเงิน (บาท)"
                        value={pcvForm.amount}
                        onChange={(e) => setPcvForm({ ...pcvForm, amount: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                        required
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="VAT (ถ้ามี)"
                        value={pcvForm.vat_amount}
                        onChange={(e) => setPcvForm({ ...pcvForm, vat_amount: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                      />
                    </div>
                    <button type="submit" className="w-full btn-primary bg-emerald-600 hover:bg-emerald-700">
                      บันทึกรายการเงินสดย่อย
                    </button>
                  </form>
                )}
              </div>

              <div className="lg:col-span-8 border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="py-2 px-3">เลขที่ / วันที่</th>
                      <th className="py-2 px-3">วงเงิน / รายละเอียด</th>
                      <th className="py-2 px-3 text-center">ประเภท</th>
                      <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                      <th className="py-2 px-3 text-right w-14">พิมพ์ A4</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pettyPaged.total === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">ยังไม่มีรายการเบิกจ่ายเงินสดย่อย</td>
                      </tr>
                    ) : (
                      pettyPaged.rows.map((v) => (
                        <tr key={v.id}>
                          <td className="py-2 px-3">
                            <div className="font-mono font-bold">{v.voucher_no}</div>
                            <div className="text-[10px] text-slate-400">{formatThaiDate(v.voucher_date)}</div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-800">{v.description}</div>
                            <div className="text-[10px] text-slate-500">{v.fund_name}</div>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                v.voucher_type === 'replenish' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {v.voucher_type === 'replenish' ? 'เติมเงิน (+)' : 'จ่ายออก (-)'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">฿{formatCurrency(v.amount)}</td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => setPrintVoucher({ mode: 'PCV', doc: v })}
                              title="พิมพ์ใบสำคัญเงินสดย่อย A4"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
                <PaginationBar
                  totalItems={pettyPaged.total}
                  currentPage={pettyPaged.page}
                  pageSize={subPageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'cash_advance' && (
          <div className="p-4 space-y-4 text-xs flex-1 overflow-y-auto">
            {canWrite && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/finance/cash-advances', { method: 'POST', body: advForm });
                    notify?.('สร้างใบขอเบิกเงินทดรองหน้างานเรียบร้อย');
                    setAdvForm((p) => ({ ...p, purpose: '', amount_requested: '' }));
                    loadData();
                  } catch (err) {
                    notify?.(err.message, 'error');
                  }
                }}
                className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
              >
                <div>
                  <label className="block font-semibold mb-1">วันที่ขอเบิก</label>
                  <ThaiDateInput
                    value={advForm.advance_date}
                    onChange={(e) => setAdvForm({ ...advForm, advance_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">โครงการ (ถ้ามี)</label>
                  <select
                    value={advForm.project_id}
                    onChange={(e) => setAdvForm({ ...advForm, project_id: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">— งานทั่วไป —</option>
                    {projects.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.project_code} — {pr.project_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">วัตถุประสงค์การเบิกเงินทดรอง *</label>
                  <input
                    type="text"
                    value={advForm.purpose}
                    onChange={(e) => setAdvForm({ ...advForm, purpose: e.target.value })}
                    placeholder="เช่น ค่าเดินทาง/เบี้ยเลี้ยงติดตั้งหน้างาน..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="จำนวนเงิน"
                    value={advForm.amount_requested}
                    onChange={(e) => setAdvForm({ ...advForm, amount_requested: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                    required
                  />
                  <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap">
                    + ขอเบิก
                  </button>
                </div>
              </form>
            )}

            <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <tr>
                    <th className="py-2 px-3">เลขที่ / วันที่</th>
                    <th className="py-2 px-3">ผู้ขอเบิก / โครงการ / วัตถุประสงค์</th>
                    <th className="py-2 px-3 text-right">ขอเบิก</th>
                    <th className="py-2 px-3 text-right">เคลียร์บิล / คืนเงิน</th>
                    <th className="py-2 px-3 text-center">สถานะ</th>
                    <th className="py-2 px-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {advancePaged.total === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">ยังไม่มีรายการเบิกเงินทดรองหน้างาน</td>
                    </tr>
                  ) : (
                    advancePaged.rows.map((ca) => (
                      <tr key={ca.id}>
                        <td className="py-2 px-3">
                          <div className="font-mono font-bold">{ca.advance_no}</div>
                          <div className="text-[10px] text-slate-400">{formatThaiDate(ca.advance_date)}</div>
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{ca.requester_name} — {ca.purpose}</div>
                          {ca.project_code && <div className="text-[10px] text-indigo-700">{ca.project_code} {ca.project_name}</div>}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">฿{formatCurrency(ca.amount_requested)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                          {ca.status === 'เคลียร์แล้ว'
                            ? `ใช้ ฿${formatCurrency(ca.amount_cleared)} / คืน ฿${formatCurrency(ca.amount_returned)}`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              ca.status === 'เคลียร์แล้ว'
                                ? 'bg-emerald-50 text-emerald-700'
                                : ca.status === 'จ่ายเงินแล้ว'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {ca.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setPrintVoucher({ mode: 'ADV', doc: ca })}
                              title="พิมพ์ใบเบิก / เคลียร์เงินทดรองหน้างาน A4"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {canWrite && ca.status === 'รออนุมัติ' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiRequest(`/api/finance/cash-advances/${ca.id}/disburse`, { method: 'POST', body: {} });
                                    notify?.(`จ่ายเงินทดรอง ${ca.advance_no} และลงบัญชี 11320 แล้ว`);
                                    loadData();
                                  } catch (err) {
                                    notify?.(err.message, 'error');
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                              >
                                อนุมัติ & จ่ายเงิน
                              </button>
                            )}
                            {canWrite && ca.status === 'จ่ายเงินแล้ว' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSettleTarget(ca);
                                  setSettleForm({ amount_cleared: String(ca.amount_requested), amount_returned: '0' });
                                }}
                                className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                              >
                                เคลียร์ยอด
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              </div>
              <PaginationBar
                totalItems={advancePaged.total}
                currentPage={advancePaged.page}
                pageSize={subPageSize}
                onPageChange={setPage}
                onPageSizeChange={setSubPageSize}
                compact
              />
            </div>

            {settleTarget && (
              <div className="modal-backdrop-hd" role="dialog" aria-modal="true">
                <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">เคลียร์เงินทดรอง — {settleTarget.advance_no}</h3>
                    <button type="button" onClick={() => setSettleTarget(null)} className="p-1 text-slate-400 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiRequest(`/api/finance/cash-advances/${settleTarget.id}/settle`, {
                          method: 'POST',
                          body: settleForm
                        });
                        notify?.(`เคลียร์เงินทดรอง ${settleTarget.advance_no} เรียบร้อยแล้ว`);
                        setSettleTarget(null);
                        loadData();
                      } catch (err) {
                        notify?.(err.message, 'error');
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label className="block font-semibold mb-1">ยอดค่าใช้จ่ายตามใบเสร็จ (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={settleForm.amount_cleared}
                        onChange={(e) => setSettleForm({ ...settleForm, amount_cleared: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">ยอดเงินสดเหลือคืน (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={settleForm.amount_returned}
                        onChange={(e) => setSettleForm({ ...settleForm, amount_returned: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 font-mono"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setSettleTarget(null)} className="btn-secondary">ยกเลิก</button>
                      <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกเคลียร์ยอด</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {bankModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="เพิ่มบัญชีธนาคาร">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">เพิ่มบัญชีธนาคารบริษัท</h3>
              <button type="button" onClick={() => setBankModal(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAddBank} className="p-5 space-y-3 text-xs">
              <EditableSelect
                groupKey="bank_names"
                label="ชื่อธนาคาร"
                required
                value={bankForm.bank_name}
                onChange={(val) => setBankForm({ ...bankForm, bank_name: val })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                notify={notify}
              />
              <input type="text" placeholder="เลขที่บัญชี *" value={bankForm.account_no} onChange={(e) => setBankForm({ ...bankForm, account_no: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300" required />
              <input type="text" placeholder="ชื่อบัญชี" value={bankForm.account_name} onChange={(e) => setBankForm({ ...bankForm, account_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              <input type="number" step="0.01" placeholder="ยอดยกมา" value={bankForm.opening_balance} onChange={(e) => setBankForm({ ...bankForm, opening_balance: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBankModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกบัญชี</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assetModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ขึ้นทะเบียนสินทรัพย์">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">ขึ้นทะเบียนสินทรัพย์ถาวร</h3>
              <button type="button" onClick={() => setAssetModal(false)} className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAddAsset} className="p-5 space-y-3 text-xs">
              <input type="text" placeholder="ชื่อสินทรัพย์ *" value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" required />
              <EditableSelect
                groupKey="asset_categories"
                label="หมวดหมู่สินทรัพย์"
                value={assetForm.category}
                onChange={(val) => setAssetForm({ ...assetForm, category: val })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                notify={notify}
              />
              <div className="grid grid-cols-2 gap-2">
                <ThaiDateInput value={assetForm.purchase_date} onChange={(e) => setAssetForm({ ...assetForm, purchase_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" required />
                <input type="number" step="0.01" placeholder="ราคาทุน *" value={assetForm.purchase_cost} onChange={(e) => setAssetForm({ ...assetForm, purchase_cost: e.target.value })} className="px-3 py-2 font-mono rounded-xl border border-slate-300" required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.5" placeholder="อายุใช้งาน (ปี)" value={assetForm.useful_life_years} onChange={(e) => setAssetForm({ ...assetForm, useful_life_years: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300" />
                <input type="number" step="0.01" placeholder="มูลค่าซาก" value={assetForm.salvage_value} onChange={(e) => setAssetForm({ ...assetForm, salvage_value: e.target.value })} className="px-3 py-2 font-mono rounded-xl border border-slate-300" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAssetModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกสินทรัพย์</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {printVoucher && (
        <PurchaseGrPrintModal
          mode={printVoucher.mode}
          doc={printVoucher.doc}
          onClose={() => setPrintVoucher(null)}
          notify={notify}
        />
      )}
    </div>
  );
}
