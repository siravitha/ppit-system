import React, { useCallback, useEffect, useState } from 'react';
import {
  ClipboardCheck,
  RotateCcw,
  Wrench,
  CreditCard,
  CalendarCheck2,
  Plus,
  RefreshCw,
  CheckCircle2,
  Trash2,
  Search,
  Lock,
  X
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import ConfirmModal from '../../../client/src/components/ConfirmModal';

const RMA_STATUSES = [
  { id: 'received', label: 'รับเครื่องแล้ว', cls: 'bg-slate-100 text-slate-700' },
  { id: 'diagnosing', label: 'กำลังตรวจเช็ก', cls: 'bg-amber-100 text-amber-800' },
  { id: 'sent_to_vendor', label: 'ส่งเคลมซัพพลายเออร์', cls: 'bg-indigo-100 text-indigo-700' },
  { id: 'repaired', label: 'ซ่อม/เคลมเสร็จแล้ว', cls: 'bg-sky-100 text-sky-700' },
  { id: 'returned_to_customer', label: 'ส่งคืนลูกค้าแล้ว', cls: 'bg-emerald-100 text-emerald-700' },
  { id: 'closed', label: 'ปิดงาน', cls: 'bg-slate-200 text-slate-600' }
];

const PDC_STATUSES = [
  { id: 'pending', label: 'รอครบกำหนด', cls: 'bg-amber-100 text-amber-800' },
  { id: 'deposited', label: 'นำฝากแล้ว', cls: 'bg-sky-100 text-sky-700' },
  { id: 'cleared', label: 'ขึ้นเงินแล้ว', cls: 'bg-emerald-100 text-emerald-700' },
  { id: 'bounced', label: 'เช็คเด้ง', cls: 'bg-rose-100 text-rose-700' },
  { id: 'cancelled', label: 'ยกเลิก', cls: 'bg-slate-100 text-slate-500' }
];

export default function ErpExtendedPage({ section = 'stock_take', currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canWriteAcc = hasPerm(currentUser, 'can_write_accounting');
  const today = new Date().toISOString().slice(0, 10);

  // ── Stock Take State ────────────────────────────────────────────────────────
  const [stockTakes, setStockTakes] = useState([]);
  const [activeTake, setActiveTake] = useState(null);
  const [takeLoading, setTakeLoading] = useState(false);

  // ── Sales Return State ──────────────────────────────────────────────────────
  const [returns, setReturns] = useState([]);
  const [returnModal, setReturnModal] = useState(false);
  const [eligibleDocs, setEligibleDocs] = useState([]);
  const [returnForm, setReturnForm] = useState({
    return_date: today,
    ref_doc_no: '',
    customer_name: '',
    reason: '',
    items: [{ product_id: '', description: '', qty: 1, unit: 'ชิ้น', unit_price: 0, serial_no: '', restock: true }]
  });
  const [products, setProducts] = useState([]);

  // ── RMA State ───────────────────────────────────────────────────────────────
  const [rmas, setRmas] = useState([]);
  const [rmaQ, setRmaQ] = useState('');
  const [rmaModal, setRmaModal] = useState(false);
  const [rmaForm, setRmaForm] = useState({
    received_date: today,
    customer_name: '',
    customer_phone: '',
    product_name: '',
    serial_no: '',
    warranty_status: 'in_warranty',
    issue_desc: '',
    vendor_name: ''
  });

  // ── PDC Cheques State ───────────────────────────────────────────────────────
  const [cheques, setCheques] = useState([]);
  const [pdcDirFilter, setPdcDirFilter] = useState('');
  const [pdcModal, setPdcModal] = useState(false);
  const [pdcForm, setPdcForm] = useState({
    cheque_no: '',
    direction: 'in',
    bank_name: '',
    branch: '',
    cheque_date: today,
    due_date: today,
    amount: '',
    party_name: '',
    doc_ref: '',
    notes: ''
  });

  // ── Year-End Closing State ──────────────────────────────────────────────────
  const [closeYear, setCloseYear] = useState(String(new Date().getFullYear()));
  const [yearPreview, setYearPreview] = useState(null);
  const [closingBusy, setClosingBusy] = useState(false);

  const loadSection = useCallback(async () => {
    try {
      if (section === 'stock_take') {
        const res = await apiRequest('/api/erp/stock-takes');
        setStockTakes(res.data || []);
      } else if (section === 'sales_return') {
        const [rRes, pRes, dRes] = await Promise.all([
          apiRequest('/api/erp/sales-returns'),
          apiRequest('/api/products?active_only=1').catch(() => ({ data: [] })),
          apiRequest('/api/erp/sales-returns/eligible-docs').catch(() => ({ data: [] }))
        ]);
        setReturns(rRes.data || []);
        setProducts(pRes.data || []);
        setEligibleDocs(dRes.data || []);
      } else if (section === 'rma') {
        const qs = rmaQ.trim() ? `?q=${encodeURIComponent(rmaQ.trim())}` : '';
        const res = await apiRequest(`/api/erp/rma${qs}`);
        setRmas(res.data || []);
      } else if (section === 'pdc') {
        const qs = pdcDirFilter ? `?direction=${pdcDirFilter}` : '';
        const res = await apiRequest(`/api/erp/pdc${qs}`);
        setCheques(res.data || []);
      } else if (section === 'year_end') {
        const res = await apiRequest(`/api/erp/year-end/preview?year=${closeYear}`);
        setYearPreview(res.data || null);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }, [section, rmaQ, pdcDirFilter, closeYear, notify]);

  useEffect(() => {
    loadSection();
  }, [loadSection]);

  async function openStockTake(id) {
    setTakeLoading(true);
    try {
      const res = await apiRequest(`/api/erp/stock-takes/${id}`);
      setActiveTake(res.data);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setTakeLoading(false);
    }
  }

  async function handleCreateStockTake() {
    try {
      const res = await apiRequest('/api/erp/stock-takes', { method: 'POST', body: { take_date: today } });
      notify?.('สร้างใบตรวจนับสต็อกเรียบร้อย');
      await loadSection();
      if (res.id) openStockTake(res.id);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleSaveTakeItems() {
    if (!activeTake) return;
    try {
      await apiRequest(`/api/erp/stock-takes/${activeTake.id}/items`, {
        method: 'PUT',
        body: { items: activeTake.items }
      });
      notify?.('บันทึกยอดตรวจนับเรียบร้อย');
      loadSection();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  const [confirmDialog, setConfirmDialog] = useState(null);

  function handleApproveTake() {
    if (!activeTake) return;
    setConfirmDialog({
      title: 'ยืนยันอนุมัติใบตรวจนับสต็อก',
      targetLabel: activeTake.doc_no,
      message: `ยืนยันอนุมัติใบตรวจนับ ${activeTake.doc_no} และปรับยอดสต็อกจริง?`,
      impact: 'ระบบจะปรับปรุงยอดคงเหลือในคลังสินค้าตามผลตรวจนับทันที',
      confirmLabel: 'อนุมัติและปรับสต็อก',
      tone: 'warning',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await apiRequest(`/api/erp/stock-takes/${activeTake.id}/items`, {
            method: 'PUT',
            body: { items: activeTake.items }
          });
          await apiRequest(`/api/erp/stock-takes/${activeTake.id}/approve`, { method: 'POST' });
          notify?.('อนุมัติและปรับปรุงยอดสต็อกเรียบร้อย');
          setActiveTake(null);
          loadSection();
        } catch (err) {
          notify?.(err.message, 'error');
        }
      }
    });
  }

  async function handleCreateReturn(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/erp/sales-returns', { method: 'POST', body: returnForm });
      notify?.('บันทึกรับคืนสินค้าเข้าคลังเรียบร้อย');
      setReturnModal(false);
      loadSection();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreateRma(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/erp/rma', { method: 'POST', body: rmaForm });
      notify?.('เปิดใบรับซ่อม / เคลมสินค้าเรียบร้อย');
      setRmaModal(false);
      setRmaForm({
        received_date: today,
        customer_name: '',
        customer_phone: '',
        product_name: '',
        serial_no: '',
        warranty_status: 'in_warranty',
        issue_desc: '',
        vendor_name: ''
      });
      loadSection();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleUpdateRmaStatus(id, status) {
    try {
      await apiRequest(`/api/erp/rma/${id}`, { method: 'PUT', body: { status } });
      notify?.('อัปเดตสถานะงานเคลมแล้ว');
      loadSection();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreatePdc(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/erp/pdc', { method: 'POST', body: pdcForm });
      notify?.('บันทึกทะเบียนเช็คเรียบร้อย');
      setPdcModal(false);
      setPdcForm({
        cheque_no: '',
        direction: 'in',
        bank_name: '',
        branch: '',
        cheque_date: today,
        due_date: today,
        amount: '',
        party_name: '',
        doc_ref: '',
        notes: ''
      });
      loadSection();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handlePdcStatus(id, status) {
    try {
      await apiRequest(`/api/erp/pdc/${id}/status`, { method: 'PUT', body: { status } });
      notify?.('อัปเดตสถานะเช็คเรียบร้อย');
      loadSection();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function handleCloseYear() {
    setConfirmDialog({
      title: 'ยืนยันปิดบัญชีสิ้นปี',
      targetLabel: `พ.ศ. ${Number(closeYear) + 543} (${closeYear})`,
      message: `ยืนยันปิดบัญชีสิ้นปี พ.ศ. ${Number(closeYear) + 543} (${closeYear})?`,
      impact: 'ระบบจะสร้างรายการปิดรายได้-ค่าใช้จ่ายเข้ากำไรสะสม และปิดล็อกงวดทั้ง 12 เดือน',
      confirmLabel: 'ยืนยันปิดบัญชีสิ้นปี',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog(null);
        setClosingBusy(true);
        try {
          await apiRequest('/api/erp/year-end/close', { method: 'POST', body: { year: closeYear } });
          notify?.(`ปิดบัญชีสิ้นปี ${Number(closeYear) + 543} เรียบร้อยแล้ว`);
          loadSection();
        } catch (err) {
          notify?.(err.message, 'error');
        } finally {
          setClosingBusy(false);
        }
      }
    });
  }

  const meta = {
    stock_take: {
      title: 'ตรวจนับสต็อกประจำงวด (Stock Take)',
      subtitle: 'สร้างรอบตรวจนับ เทียบยอดในระบบกับยอดนับจริง และอนุมัติปรับสต็อกอัตโนมัติ',
      icon: ClipboardCheck
    },
    sales_return: {
      title: 'รับคืนสินค้าเข้าคลัง (Sales Return)',
      subtitle: 'รับคืนสินค้าจากลูกค้า คืนยอดสต็อกและ Serial Number กลับเข้าคลังสินค้า',
      icon: RotateCcw
    },
    rma: {
      title: 'ทะเบียนเคลมสินค้า & ซ่อม (RMA / Warranty)',
      subtitle: 'ติดตามสถานะเครื่องรับซ่อม ส่งเคลมซัพพลายเออร์ และส่งคืนลูกค้า',
      icon: Wrench
    },
    pdc: {
      title: 'ทะเบียนเช็ครับ / เช็คจ่ายล่วงหน้า (PDC)',
      subtitle: 'ติดตามเช็คครบกำหนดขึ้นเงิน นำฝาก เช็คเด้ง และยอดรวมเช็คคงค้าง',
      icon: CreditCard
    },
    year_end: {
      title: 'ปิดบัญชีสิ้นปี & ยกยอดอัตโนมัติ (Year-End Closing)',
      subtitle: 'สรุปกำไร(ขาดทุน)สุทธิประจำปี โอนเข้ากำไรสะสม และปิดล็อกงวดทั้ง 12 เดือน',
      icon: CalendarCheck2
    }
  }[section] || { title: 'โมดูลเพิ่มเติม', subtitle: '', icon: ClipboardCheck };

  const TitleIcon = meta.icon;

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <TitleIcon className="w-5 h-5 text-emerald-600" />
            {meta.title}
          </h1>
          <p className="text-xs text-slate-500">{meta.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HeaderActionsDropdown
            label="จัดการ / คำสั่ง"
            items={[
              { id: 'refresh', label: 'รีเฟรช', icon: RefreshCw, onClick: loadSection },
              {
                id: 'new_stock_take',
                label: '+ สร้างรอบตรวจนับสต็อก',
                icon: Plus,
                variant: 'primary',
                hidden: !(section === 'stock_take' && canWrite),
                onClick: handleCreateStockTake
              },
              {
                id: 'new_return',
                label: '+ บันทึกรับคืนสินค้า',
                icon: Plus,
                variant: 'primary',
                hidden: !(section === 'sales_return' && canWrite),
                onClick: () => setReturnModal(true)
              },
              {
                id: 'new_rma',
                label: '+ เปิดใบรับซ่อม / เคลม (RMA)',
                icon: Plus,
                variant: 'primary',
                hidden: !(section === 'rma' && canWrite),
                onClick: () => setRmaModal(true)
              },
              {
                id: 'new_pdc',
                label: '+ บันทึกเช็คใหม่',
                icon: Plus,
                variant: 'primary',
                hidden: !(section === 'pdc' && canWrite),
                onClick: () => setPdcModal(true)
              }
            ]}
          />
        </div>
      </div>

      {/* 1. STOCK TAKE */}
      {section === 'stock_take' && (
        <div className="card-fit-hd p-4 overflow-y-auto space-y-4">
          {activeTake ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div>
                  <span className="font-mono font-bold text-sm text-indigo-700">{activeTake.doc_no}</span>
                  <span className="ml-2 text-xs text-slate-500">วันที่ {formatThaiDate(activeTake.take_date)}</span>
                  <span className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold ${activeTake.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                    {activeTake.status === 'approved' ? 'อนุมัติแล้ว' : 'ร่าง (กำลังนับ)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setActiveTake(null)} className="btn-secondary">กลับหน้ารายการ</button>
                  {activeTake.status === 'draft' && canWrite && (
                    <>
                      <button type="button" onClick={handleSaveTakeItems} className="btn-secondary">บันทึกยอดนับ</button>
                      <button type="button" onClick={handleApproveTake} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติปรับสต็อก
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-3 text-left">รหัส</th>
                      <th className="py-2 px-3 text-left">สินค้า</th>
                      <th className="py-2 px-3 text-right">ยอดในระบบ</th>
                      <th className="py-2 px-3 text-right w-32">ยอดนับจริง</th>
                      <th className="py-2 px-3 text-right">ผลต่าง</th>
                      <th className="py-2 px-3 text-left">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(activeTake.items || []).map((it, idx) => {
                      const diff = (Number(it.counted_qty) || 0) - (Number(it.system_qty) || 0);
                      return (
                        <tr key={it.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-mono text-slate-500">{it.product_code || '-'}</td>
                          <td className="py-2 px-3 font-medium text-slate-800">{it.product_name}</td>
                          <td className="py-2 px-3 text-right font-mono">{it.system_qty} {it.unit}</td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              step="any"
                              disabled={activeTake.status !== 'draft'}
                              value={it.counted_qty}
                              onChange={(e) => {
                                const val = e.target.value;
                                setActiveTake((prev) => ({
                                  ...prev,
                                  items: prev.items.map((x, xi) => (xi === idx ? { ...x, counted_qty: val } : x))
                                }));
                              }}
                              className="w-24 px-2 py-1 text-right font-mono rounded-lg border border-slate-300 bg-white"
                            />
                          </td>
                          <td className={`py-2 px-3 text-right font-mono font-bold ${diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              disabled={activeTake.status !== 'draft'}
                              value={it.note || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setActiveTake((prev) => ({
                                  ...prev,
                                  items: prev.items.map((x, xi) => (xi === idx ? { ...x, note: val } : x))
                                }));
                              }}
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-3 text-left">เลขที่ตรวจนับ</th>
                  <th className="py-2 px-3 text-left">วันที่</th>
                  <th className="py-2 px-3 text-right">จำนวนรายการ</th>
                  <th className="py-2 px-3 text-right">รายการที่มีผลต่าง</th>
                  <th className="py-2 px-3 text-right">มูลค่าผลต่าง</th>
                  <th className="py-2 px-3 text-center">สถานะ</th>
                  <th className="py-2 px-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockTakes.length === 0 ? (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-400">ยังไม่มีรอบตรวจนับสต็อก กด &quot;จัดการ / คำสั่ง&quot; เพื่อสร้างรอบตรวจนับ</td></tr>
                ) : stockTakes.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{st.doc_no}</td>
                    <td className="py-2.5 px-3">{formatThaiDate(st.take_date)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{st.item_count}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{st.diff_count}</td>
                    <td className="py-2.5 px-3 text-right font-mono">฿{formatCurrency(st.variance_value || 0)}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                        {st.status === 'approved' ? 'อนุมัติแล้ว' : 'ร่าง'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button type="button" onClick={() => openStockTake(st.id)} disabled={takeLoading} className="text-indigo-600 hover:underline font-semibold cursor-pointer">
                        เปิดดู / นับสต็อก
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 2. SALES RETURN */}
      {section === 'sales_return' && (
        <div className="card-fit-hd p-4 overflow-y-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3 text-left">เลขที่รับคืน</th>
                <th className="py-2 px-3 text-left">วันที่รับคืน</th>
                <th className="py-2 px-3 text-left">อ้างอิงเอกสาร</th>
                <th className="py-2 px-3 text-left">ลูกค้า / หน่วยงาน</th>
                <th className="py-2 px-3 text-left">สาเหตุ</th>
                <th className="py-2 px-3 text-right">มูลค่าคืน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returns.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">ยังไม่มีรายการรับคืนสินค้า</td></tr>
              ) : returns.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{r.return_no}</td>
                  <td className="py-2.5 px-3">{formatThaiDate(r.return_date)}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{r.ref_doc_no || '-'}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{r.customer_name}</td>
                  <td className="py-2.5 px-3 text-slate-600">{r.reason || '-'}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-700">฿{formatCurrency(r.total_amount || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. RMA */}
      {section === 'rma' && (
        <div className="card-fit-hd p-4 overflow-y-auto space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={rmaQ}
                onChange={(e) => setRmaQ(e.target.value)}
                placeholder="ค้นหาเลข RMA, ลูกค้า, สินค้า, Serial..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3 text-left">เลขที่ RMA</th>
                <th className="py-2 px-3 text-left">วันที่รับ</th>
                <th className="py-2 px-3 text-left">ลูกค้า</th>
                <th className="py-2 px-3 text-left">สินค้า / Serial</th>
                <th className="py-2 px-3 text-left">อาการเสีย</th>
                <th className="py-2 px-3 text-left">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rmas.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">ยังไม่มีรายการรับซ่อม / เคลมสินค้า</td></tr>
              ) : rmas.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{r.rma_no}</td>
                  <td className="py-2.5 px-3">{formatThaiDate(r.received_date)}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{r.customer_name}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium">{r.product_name}</div>
                    {r.serial_no && <div className="text-[11px] font-mono text-slate-400">S/N: {r.serial_no}</div>}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{r.issue_desc}</td>
                  <td className="py-2.5 px-3">
                    <select
                      disabled={!canWrite}
                      value={r.status}
                      onChange={(e) => handleUpdateRmaStatus(r.id, e.target.value)}
                      className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white font-semibold"
                    >
                      {RMA_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. PDC CHEQUES */}
      {section === 'pdc' && (
        <div className="card-fit-hd p-4 overflow-y-auto space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { id: '', label: 'ทั้งหมด' },
              { id: 'in', label: 'เช็ครับ (จากลูกค้า)' },
              { id: 'out', label: 'เช็คจ่าย (ให้คู่ค้า)' }
            ].map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                onClick={() => setPdcDirFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer border ${
                  pdcDirFilter === f.id ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <th className="py-2 px-3 text-left">ประเภท</th>
                <th className="py-2 px-3 text-left">เลขที่เช็ค</th>
                <th className="py-2 px-3 text-left">ธนาคาร</th>
                <th className="py-2 px-3 text-left">วันที่ครบกำหนด</th>
                <th className="py-2 px-3 text-left">คู่ค้า / ผู้สั่งจ่าย</th>
                <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                <th className="py-2 px-3 text-left">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cheques.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400">ยังไม่มีรายการเช็ครับ / เช็คจ่าย</td></tr>
              ) : cheques.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${c.direction === 'in' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {c.direction === 'in' ? 'เช็ครับ' : 'เช็คจ่าย'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{c.cheque_no}</td>
                  <td className="py-2.5 px-3">{c.bank_name}</td>
                  <td className="py-2.5 px-3">{formatThaiDate(c.due_date)}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{c.party_name}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold">฿{formatCurrency(c.amount)}</td>
                  <td className="py-2.5 px-3">
                    <select
                      disabled={!canWrite}
                      value={c.status}
                      onChange={(e) => handlePdcStatus(c.id, e.target.value)}
                      className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white font-semibold"
                    >
                      {PDC_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. YEAR-END CLOSING */}
      {section === 'year_end' && (
        <div className="card-fit-hd p-4 overflow-y-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">เลือกปีบัญชี (ค.ศ. / พ.ศ.):</span>
              <input
                type="number"
                value={closeYear}
                onChange={(e) => setCloseYear(e.target.value)}
                className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
              <span className="text-slate-500">(พ.ศ. {Number(closeYear || 0) + 543})</span>
            </div>
            {canWriteAcc && yearPreview && !yearPreview.closing_entry && (
              <button
                type="button"
                disabled={closingBusy}
                onClick={handleCloseYear}
                className="btn-primary bg-indigo-600 hover:bg-indigo-700"
              >
                <Lock className="w-3.5 h-3.5" /> ยืนยันปิดบัญชีสิ้นปี {Number(closeYear) + 543}
              </button>
            )}
            {yearPreview?.closing_entry && (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-semibold">
                ปิดบัญชีสิ้นปีแล้ว ({yearPreview.closing_entry.entry_no})
              </span>
            )}
          </div>

          {yearPreview && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">รายได้รวมทั้งปี (หมวด 4)</div>
                <div className="text-lg font-bold font-mono text-emerald-700">฿{formatCurrency(yearPreview.total_revenue)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">ต้นทุนและค่าใช้จ่ายรวม (หมวด 5)</div>
                <div className="text-lg font-bold font-mono text-rose-700">฿{formatCurrency(yearPreview.total_expense)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">กำไร(ขาดทุน)สุทธิโอนเข้ากำไรสะสม</div>
                <div className={`text-lg font-bold font-mono ${yearPreview.net_profit >= 0 ? 'text-indigo-700' : 'text-rose-700'}`}>
                  ฿{formatCurrency(yearPreview.net_profit)}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">งวดบัญชีที่ปิดล็อกแล้ว</div>
                <div className="text-lg font-bold font-mono text-slate-800">{yearPreview.closed_months} / 12 เดือน</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Sales Return */}
      {returnModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateReturn} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-slate-900">บันทึกรับคืนสินค้าเข้าคลัง (Sales Return)</h3>
              <button type="button" onClick={() => setReturnModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">อ้างอิงเอกสารขาย (ถ้ามี)</label>
                <select
                  value={returnForm.ref_doc_no}
                  onChange={(e) => {
                    const doc = eligibleDocs.find((d) => d.doc_number === e.target.value);
                    setReturnForm((p) => ({
                      ...p,
                      ref_doc_no: e.target.value,
                      customer_name: doc ? doc.customer_name : p.customer_name
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">— ไม่ระบุ / กรอกเอง —</option>
                  {eligibleDocs.map((d) => (
                    <option key={d.id} value={d.doc_number}>{d.doc_number} — {d.customer_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">วันที่รับคืน</label>
                <ThaiDateInput value={returnForm.return_date} onChange={(e) => setReturnForm((p) => ({ ...p, return_date: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">ลูกค้า / หน่วยงาน *</label>
                <input required type="text" value={returnForm.customer_name} onChange={(e) => setReturnForm((p) => ({ ...p, customer_name: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">สาเหตุการรับคืน</label>
                <input type="text" value={returnForm.reason} onChange={(e) => setReturnForm((p) => ({ ...p, reason: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-slate-700">รายการสินค้าที่รับคืน</div>
              {returnForm.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={it.product_id}
                    onChange={(e) => {
                      const prod = products.find((p) => String(p.id) === e.target.value);
                      setReturnForm((p) => ({
                        ...p,
                        items: p.items.map((x, xi) => xi === idx ? {
                          ...x,
                          product_id: e.target.value,
                          description: prod ? prod.name : x.description,
                          unit: prod ? prod.unit : x.unit,
                          unit_price: prod ? prod.sale_price : x.unit_price
                        } : x)
                      }));
                    }}
                    className="col-span-5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">— เลือกสินค้า —</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.product_code ? `[${p.product_code}] ` : ''}{p.name}</option>)}
                  </select>
                  <input type="number" step="any" placeholder="จำนวน" value={it.qty} onChange={(e) => setReturnForm((p) => ({ ...p, items: p.items.map((x, xi) => xi === idx ? { ...x, qty: e.target.value } : x) }))} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300" />
                  <input type="number" step="any" placeholder="ราคา/หน่วย" value={it.unit_price} onChange={(e) => setReturnForm((p) => ({ ...p, items: p.items.map((x, xi) => xi === idx ? { ...x, unit_price: e.target.value } : x) }))} className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300" />
                  <input type="text" placeholder="S/N" value={it.serial_no} onChange={(e) => setReturnForm((p) => ({ ...p, items: p.items.map((x, xi) => xi === idx ? { ...x, serial_no: e.target.value } : x) }))} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300" />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReturnModal(false)} className="btn-secondary">ยกเลิก</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกรับคืน</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: RMA */}
      {rmaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateRma} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">เปิดใบรับซ่อม / เคลมสินค้า (RMA)</h3>
              <button type="button" onClick={() => setRmaModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">วันที่รับ *</label>
                <ThaiDateInput value={rmaForm.received_date} onChange={(e) => setRmaForm((p) => ({ ...p, received_date: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">สถานะประกัน</label>
                <select value={rmaForm.warranty_status} onChange={(e) => setRmaForm((p) => ({ ...p, warranty_status: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option value="in_warranty">อยู่ในประกัน</option>
                  <option value="out_of_warranty">หมดประกัน</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 mb-1">ชื่อลูกค้า / หน่วยงาน *</label>
                <input required type="text" value={rmaForm.customer_name} onChange={(e) => setRmaForm((p) => ({ ...p, customer_name: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">ชื่อสินค้า / รุ่น *</label>
                <input required type="text" value={rmaForm.product_name} onChange={(e) => setRmaForm((p) => ({ ...p, product_name: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Serial Number</label>
                <input type="text" value={rmaForm.serial_no} onChange={(e) => setRmaForm((p) => ({ ...p, serial_no: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 mb-1">อาการเสีย / รายละเอียด *</label>
                <textarea required rows={2} value={rmaForm.issue_desc} onChange={(e) => setRmaForm((p) => ({ ...p, issue_desc: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRmaModal(false)} className="btn-secondary">ยกเลิก</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกใบ RMA</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: PDC */}
      {pdcModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreatePdc} className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">บันทึกเช็ครับ / เช็คจ่ายล่วงหน้า</h3>
              <button type="button" onClick={() => setPdcModal(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">ประเภทเช็ค</label>
                <select value={pdcForm.direction} onChange={(e) => setPdcForm((p) => ({ ...p, direction: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option value="in">เช็ครับ (จากลูกค้า)</option>
                  <option value="out">เช็คจ่าย (ให้คู่ค้า)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">เลขที่เช็ค *</label>
                <input required type="text" value={pdcForm.cheque_no} onChange={(e) => setPdcForm((p) => ({ ...p, cheque_no: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">ธนาคาร *</label>
                <input required type="text" value={pdcForm.bank_name} onChange={(e) => setPdcForm((p) => ({ ...p, bank_name: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">จำนวนเงิน (บาท) *</label>
                <input required type="number" step="0.01" value={pdcForm.amount} onChange={(e) => setPdcForm((p) => ({ ...p, amount: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">วันที่หน้าเช็ค *</label>
                <ThaiDateInput value={pdcForm.cheque_date} onChange={(e) => setPdcForm((p) => ({ ...p, cheque_date: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">วันที่ครบกำหนด *</label>
                <ThaiDateInput value={pdcForm.due_date} onChange={(e) => setPdcForm((p) => ({ ...p, due_date: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 mb-1">ชื่อคู่ค้า / ผู้สั่งจ่าย *</label>
                <input required type="text" value={pdcForm.party_name} onChange={(e) => setPdcForm((p) => ({ ...p, party_name: e.target.value }))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPdcModal(false)} className="btn-secondary">ยกเลิก</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกเช็ค</button>
            </div>
          </form>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title}
        targetLabel={confirmDialog?.targetLabel}
        message={confirmDialog?.message}
        impact={confirmDialog?.impact}
        confirmLabel={confirmDialog?.confirmLabel}
        tone={confirmDialog?.tone}
        onConfirm={() => confirmDialog?.onConfirm?.()}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
}
