import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import SaleWorkflowStepper from '../components/SaleWorkflowStepper';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  Printer,
  Pencil,
  CalendarDays,
  FileSignature,
  GitPullRequest,
  Banknote,
  ArrowRightLeft,
  FolderKanban,
  CheckCircle2,
  Ban,
  Trash2,
  Send,
  ChevronRight
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions } from '../../../client/src/components/BulkActionBar';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { saleStatusBadgeClass } from '../utils/saleCalc';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import SaleDocFormModal from '../components/SaleDocFormModal';
import SaleDocPrintModal from '../components/SaleDocPrintModal';
import SaleContractDraftModal from '../components/SaleContractDraftModal';
import DeliveryOrderModal from '../components/DeliveryOrderModal';
import { subscribeCentralUpdate } from '../../../client/src/utils/centralData';

const GUARANTEE_TYPE_LABELS = {
  bid: 'ค้ำประกันซอง (Bid Bond)',
  performance: 'ค้ำประกันสัญญา (Performance Bond)',
  advance: 'ค้ำประกันรับเงินล่วงหน้า (Advance)',
  warranty: 'ค้ำประกันผลงาน/ชำรุด (Warranty)'
};

export default function SaleOrdersPage({ currentUser, notify, onNavigate }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale') || hasPerm(currentUser, 'can_write_projects');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canApprove = hasPerm(currentUser, 'can_approve');
  const [orders, setOrders] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulk = useBulkSelection(orders);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState(null);
  const [ws, setWs] = useState(null);
  const [wsLoading, setWsLoading] = useState(false);
  const [wsTab, setWsTab] = useState('milestones'); // 'milestones' | 'guarantees' | 'vo' | 'retention'

  const [formModal, setFormModal] = useState(null);
  const [printDoc, setPrintDoc] = useState(null);
  const [contractDraftDoc, setContractDraftDoc] = useState(null);
  const [doTarget, setDoTarget] = useState(null);
  const [scheduleBillingId, setScheduleBillingId] = useState(null);
  const [scheduleFilter, setScheduleFilter] = useState('all'); // 'all' | 'pending' | 'billed'

  // Sub-forms
  const [msForm, setMsForm] = useState({ milestone_no: '1', title: '', due_date: '', planned_amount: '' });
  const [bgForm, setBgForm] = useState({
    guarantee_type: 'performance',
    reference_no: '',
    issuer: '',
    amount: '',
    issue_date: '',
    expiry_date: ''
  });
  const [voForm, setVoForm] = useState({
    vo_number: '',
    title: '',
    reason: '',
    line_type: 'add',
    item_name: '',
    quantity_delta: '1',
    unit: 'งาน',
    unit_rate: ''
  });
  const [retForm, setRetForm] = useState({ amount: '', transaction_date: new Date().toISOString().slice(0, 10), notes: 'ขอคืนเงินประกันผลงานตามสัญญา' });

  const tableRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableRef, { rowHeight: 54, headerHeight: 40, minRows: 5, maxRows: 18, watch: orders.length });

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ doc_type: 'SO' });
      if (search.trim()) qs.set('q', search.trim());
      const res = await apiRequest(`/api/sale/documents?${qs.toString()}`);
      const list = res.data || [];
      setOrders(list);
      if (list.length > 0 && (!selectedId || !list.some((o) => o.id === selectedId))) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, selectedId, notify]);

  const loadWorkspace = useCallback(async (soId) => {
    if (!soId) {
      setWs(null);
      return;
    }
    setWsLoading(true);
    try {
      const res = await apiRequest(`/api/sale/orders/${soId}/workspace`);
      setWs(res);
      setMsForm((prev) => ({ ...prev, milestone_no: String((res.milestones?.length || 0) + 1) }));
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setWsLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 140);
    return () => clearTimeout(t);
  }, [loadOrders]);

  useEffect(() => {
    if (selectedId) loadWorkspace(selectedId);
  }, [selectedId, loadWorkspace]);

  useEffect(() => {
    const unsub = subscribeCentralUpdate('SALE_DOCS', () => {
      loadOrders();
      if (selectedId) loadWorkspace(selectedId);
    });
    return () => unsub();
  }, [loadOrders, loadWorkspace, selectedId]);

  const pagedOrders = useMemo(() => {
    const start = (page - 1) * pageSize;
    return orders.slice(start, start + pageSize);
  }, [orders, page, pageSize]);

  async function ensureProject() {
    if (ws?.project?.id) return ws.project;
    const res = await apiRequest(`/api/sale/orders/${selectedId}/ensure-project`, { method: 'POST', body: {} });
    return res.project;
  }

  async function handleAddMilestone(e) {
    e.preventDefault();
    try {
      const proj = await ensureProject();
      await apiRequest(`/api/projects/${proj.id}/milestones`, {
        method: 'POST',
        body: {
          milestone_no: parseInt(msForm.milestone_no, 10) || 1,
          title: msForm.title,
          due_date: msForm.due_date,
          planned_amount_satang: Math.round((Number(msForm.planned_amount) || 0) * 100)
        }
      });
      notify?.('เพิ่มงวดงานเรียบร้อยแล้ว');
      setMsForm({ milestone_no: String((ws?.milestones?.length || 0) + 2), title: '', due_date: '', planned_amount: '' });
      loadWorkspace(selectedId);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleAddGuarantee(e) {
    e.preventDefault();
    try {
      const proj = await ensureProject();
      await apiRequest(`/api/projects/${proj.id}/guarantees`, {
        method: 'POST',
        body: {
          guarantee_type: bgForm.guarantee_type,
          reference_no: bgForm.reference_no,
          issuer: bgForm.issuer,
          amount_satang: Math.round((Number(bgForm.amount) || 0) * 100),
          issue_date: bgForm.issue_date,
          expiry_date: bgForm.expiry_date
        }
      });
      notify?.('บันทึกหนังสือค้ำประกัน (BG/LG) เรียบร้อยแล้ว');
      setBgForm({ guarantee_type: 'performance', reference_no: '', issuer: '', amount: '', issue_date: '', expiry_date: '' });
      loadWorkspace(selectedId);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreateVo(e) {
    e.preventDefault();
    try {
      const proj = await ensureProject();
      const voNum = voForm.vo_number.trim() || `VO-${String((ws?.change_orders?.length || 0) + 1).padStart(2, '0')}`;
      const voRes = await apiRequest(`/api/projects/${proj.id}/change-orders`, {
        method: 'POST',
        body: { vo_number: voNum, title: voForm.title, reason: voForm.reason }
      });
      const co = voRes.data;
      if (voForm.item_name.trim()) {
        const q = Number(voForm.quantity_delta) || 0;
        const rate = Math.round((Number(voForm.unit_rate) || 0) * 100);
        const amtDelta = voForm.line_type === 'omit' ? -Math.abs(Math.round(q * rate)) : Math.round(q * rate);
        await apiRequest(`/api/projects/${proj.id}/change-orders/${co.id}/lines`, {
          method: 'POST',
          body: {
            line_no: 1,
            line_type: voForm.line_type,
            item_name: voForm.item_name.trim(),
            quantity_delta: voForm.line_type === 'omit' ? -Math.abs(q) : q,
            unit: voForm.unit || 'งาน',
            unit_rate_satang: rate,
            amount_delta_satang: amtDelta
          }
        });
      }
      notify?.(`สร้างใบงานเพิ่ม-ลด ${voNum} เรียบร้อยแล้ว`);
      setVoForm({ vo_number: '', title: '', reason: '', line_type: 'add', item_name: '', quantity_delta: '1', unit: 'งาน', unit_rate: '' });
      loadWorkspace(selectedId);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleVoAction(vo, action) {
    try {
      await apiRequest(`/api/projects/${ws.project.id}/change-orders/${vo.id}/${action}`, { method: 'POST', body: {} });
      notify?.(action === 'approve' ? `อนุมัติ ${vo.vo_number} และปรับงบโครงการแล้ว` : `ส่งขออนุมัติ ${vo.vo_number} แล้ว`);
      loadWorkspace(selectedId);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleReleaseRetention(e) {
    e.preventDefault();
    try {
      await apiRequest(`/api/sale/orders/${selectedId}/retention-release`, {
        method: 'POST',
        body: {
          amount: Number(retForm.amount) || 0,
          transaction_date: retForm.transaction_date,
          notes: retForm.notes
        }
      });
      notify?.('บันทึกการคืนเงินประกันผลงานเรียบร้อยแล้ว');
      setRetForm((prev) => ({ ...prev, amount: '' }));
      loadWorkspace(selectedId);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleConvertSo(targetType) {
    if (!ws?.order) return;
    if (!window.confirm(`ยืนยันแปลง ${ws.order.doc_number} เป็น ${targetType} หรือไม่?`)) return;
    try {
      const res = await apiRequest(`/api/sale/documents/${ws.order.id}/convert`, {
        method: 'POST',
        body: { target_type: targetType }
      });
      notify?.(`สร้างเอกสาร ${res.data.doc_number} เรียบร้อย`);
      loadWorkspace(selectedId);
      setPrintDoc(res.data);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function openInvoiceFromMilestone(ms) {
    const so = ws?.order;
    if (!so) return;
    const amt = (Number(ms.planned_amount_satang) || 0) / 100;
    const preVat = Math.round((amt / 1.07) * 100) / 100;
    setFormModal({
      defaultDocType: 'IV',
      draft: {
        doc_type: 'IV',
        partner_id: so.partner_id ? String(so.partner_id) : '',
        customer_name: so.customer_name,
        customer_tax_id: so.customer_tax_id,
        customer_branch: so.customer_branch,
        customer_address: so.customer_address,
        customer_contact: so.customer_contact,
        customer_phone: so.customer_phone,
        contract_id: so.contract_id ? String(so.contract_id) : '',
        project_id: ws.project?.id ? String(ws.project.id) : '',
        sales_order_id: String(so.id),
        reference_no: so.doc_number,
        subject: `${so.subject || so.doc_number} — งวดที่ ${ms.milestone_no}: ${ms.title}`,
        retention_rate: String(so.retention_rate || 5),
        vat_mode: 'exclusive',
        items: [
          {
            item_name: `งวดที่ ${ms.milestone_no}: ${ms.title}`,
            description: `ตามใบสั่งขาย / สัญญา ${so.doc_number}`,
            qty: '1',
            unit: 'งวด',
            unit_price: String(preVat),
            discount_amount: '0',
            cost_unit: '0'
          }
        ]
      }
    });
  }

  const totalOrderValue = orders.reduce((s, o) => s + (Number(o.grand_total) || 0), 0);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cyan-700" />
            สัญญาจ้าง / ใบสั่งขาย (Sales Order — SO)
          </h1>
          <p className="text-xs text-slate-500">
            บริหารงวดงาน, หนังสือค้ำประกัน (BG/LG), งานเพิ่ม-ลด (VO) และเงินประกันผลงาน (Retention %)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HeaderActionsDropdown
            label="จัดการ / พิมพ์"
            buttonClassName="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
            printCenter={{ currentUser, initial: 'JOB' }}
            items={[
              {
                id: 'convert_qt',
                label: 'แปลงจาก QT',
                icon: ArrowRightLeft,
                iconClassName: 'text-indigo-600',
                variant: 'accent',
                hidden: !canWrite,
                onClick: () => onNavigate?.('sale_quotations')
              },
              {
                id: 'create_so',
                label: 'สร้างสัญญาจ้าง / SO',
                icon: Plus,
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => setFormModal({ defaultDocType: 'SO' })
              }
            ]}
          />
        </div>
      </div>

      {/* Workflow Stepper */}
      <SaleWorkflowStepper flow="ar" active="SO" onNavigate={onNavigate} />

      {/* KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-slate-400 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">จำนวนสัญญา / ใบสั่งขาย</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{orders.length} รายการ</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-cyan-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">มูลค่ารวมทั้งหมด</div>
          <div className="text-lg font-bold text-cyan-700 font-mono tabular-nums">฿{formatCurrency(totalOrderValue)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-indigo-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">งวดงาน / BG ใน SO ที่เลือก</div>
          <div className="text-lg font-bold text-indigo-700 tabular-nums">
            {ws?.milestones?.length || 0} งวด / {ws?.guarantees?.length || 0} BG
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">เงินประกันผลงานคงค้าง (Retention)</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">
            ฿{formatCurrency(ws?.retention_summary?.balance || 0)}
          </div>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="md:flex-1 md:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left List */}
        <div className="lg:col-span-5 card-fit-hd">
          <div className="shrink-0 p-2.5 border-b border-slate-200 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขที่ SO, ลูกค้า, ชื่อโครงการ..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
          <div ref={tableRef} className="table-fit-hd">
            {(canWrite || canDelete) && bulk.count > 0 && (
              <div className="p-2 border-b border-slate-200 bg-white">
                <BulkActionBar
                  count={bulk.count}
                  totalFiltered={orders.length}
                  onSelectAllFiltered={bulk.selectAll}
                  onClear={bulk.clear}
                >
                  {canWrite && (
                    <>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={async () => {
                          const targets = orders.filter((o) => bulk.selectedSet.has(o.id) && o.status === 'ร่าง');
                          if (!targets.length) return notify?.('กรุณาเลือกใบสั่งขายสถานะ "ร่าง"', 'error');
                          setBulkBusy(true);
                          const { okCount, failCount, firstError } = await runBulkActions(targets, (o) =>
                            apiRequest(`/api/sale/documents/${o.id}/request-approval`, { method: 'POST', body: {} })
                          );
                          setBulkBusy(false);
                          if (okCount > 0) {
                            notify?.(`ส่งขออนุมัติแล้ว ${okCount} ฉบับ`);
                            bulk.clear();
                            loadOrders();
                          }
                          if (failCount > 0) notify?.(`ส่งขออนุมัติไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                        }}
                        className="btn-secondary py-1! px-2! min-h-7! text-indigo-700 border-indigo-200"
                      >
                        <Send className="w-3 h-3" /> ขออนุมัติ
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={async () => {
                          const targets = orders.filter((o) => bulk.selectedSet.has(o.id) && o.status !== 'ยกเลิก');
                          if (!targets.length) return;
                          if (!window.confirm(`ยืนยันยกเลิก (Void) ใบสั่งขายที่เลือก ${targets.length} ฉบับ ?`)) return;
                          setBulkBusy(true);
                          const { okCount, failCount, firstError } = await runBulkActions(targets, (o) =>
                            apiRequest(`/api/sale/documents/${o.id}/void`, { method: 'POST', body: { reason_text: 'ยกเลิกหลายรายการ' } })
                          );
                          setBulkBusy(false);
                          if (okCount > 0) {
                            notify?.(`ยกเลิกใบสั่งขายแล้ว ${okCount} ฉบับ`);
                            bulk.clear();
                            loadOrders();
                          }
                          if (failCount > 0) notify?.(`ยกเลิกไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                        }}
                        className="btn-secondary py-1! px-2! min-h-7! text-amber-700 border-amber-200"
                      >
                        <Ban className="w-3 h-3" /> ยกเลิก
                      </button>
                    </>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={async () => {
                        const targets = orders.filter((o) => bulk.selectedSet.has(o.id));
                        if (!targets.length) return;
                        if (!window.confirm(`ยืนยันลบใบสั่งขายที่เลือก ${targets.length} ฉบับ ?`)) return;
                        setBulkBusy(true);
                        const { okCount, failCount, firstError } = await runBulkActions(targets, (o) =>
                          apiRequest(`/api/sale/documents/${o.id}`, { method: 'DELETE' })
                        );
                        setBulkBusy(false);
                        if (okCount > 0) {
                          notify?.(`ลบใบสั่งขายแล้ว ${okCount} ฉบับ`);
                          bulk.clear();
                          loadOrders();
                        }
                        if (failCount > 0) notify?.(`ลบไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> ลบ ({bulk.count})
                    </button>
                  )}
                </BulkActionBar>
              </div>
            )}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  {(canWrite || canDelete) && (
                    <th className="py-2 px-2.5 w-9 text-center">
                      <input
                        type="checkbox"
                        checked={bulk.isPageAllSelected(pagedOrders)}
                        onChange={() => bulk.togglePage(pagedOrders)}
                        aria-label="เลือกทั้งหมดในหน้านี้"
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-2 px-3">เลขที่ / วันที่</th>
                  <th className="py-2 px-3">ลูกค้า / โครงการ</th>
                  <th className="py-2 px-3 text-right">มูลค่า</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={3} className="py-8 text-center text-slate-400">กำลังโหลด...</td></tr>
                ) : pagedOrders.length === 0 ? (
                  <tr><td colSpan={3} className="py-8 text-center text-slate-400">ยังไม่มีใบสั่งขาย (SO) — แปลงจากใบเสนอราคา QT หรือสร้างใหม่ได้</td></tr>
                ) : (
                  pagedOrders.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => setSelectedId(o.id)}
                      className={`cursor-pointer transition ${bulk.selectedSet.has(o.id) ? 'bg-indigo-50/60' : selectedId === o.id ? 'bg-cyan-50/80' : 'hover:bg-slate-50'}`}
                    >
                      {(canWrite || canDelete) && (
                        <td className="py-2 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={bulk.selectedSet.has(o.id)}
                            onChange={() => bulk.toggleOne(o.id)}
                            aria-label={`เลือก ${o.doc_number}`}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-cyan-800">{o.doc_number}</div>
                        <div className="text-[10px] text-slate-400">{formatThaiDate(o.doc_date)}</div>
                      </td>
                      <td className="py-2 px-3 max-w-[180px]">
                        <div className="font-semibold text-slate-900 truncate">{o.customer_name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{o.subject || '-'}</div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                        <div>฿{formatCurrency(o.grand_total)}</div>
                        <span className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] border ${saleStatusBadgeClass(o.status)}`}>
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar totalItems={orders.length} currentPage={page} pageSize={pageSize} onPageChange={setPage} autoFit compact />
        </div>

        {/* Right Detail Workspace */}
        <div className="lg:col-span-7 card-fit-hd">
          {!ws?.order ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 p-8">
              {wsLoading ? 'กำลังโหลดข้อมูลโครงการ...' : 'เลือกใบสั่งขาย (SO) ด้านซ้ายเพื่อบริหารงวดงาน, BG/LG, VO และ Retention'}
            </div>
          ) : (
            <>
              <div className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-cyan-800">{ws.order.doc_number}</span>
                    {ws.project ? (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold inline-flex items-center gap-1">
                        <FolderKanban className="w-3 h-3" /> {ws.project.project_code}
                      </span>
                    ) : canWrite && (
                      <button
                        type="button"
                        onClick={async () => {
                          await ensureProject();
                          notify?.('สร้างแฟ้มโครงการและงบ BOQ ตั้งต้นเรียบร้อย');
                          loadWorkspace(selectedId);
                        }}
                        className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold cursor-pointer hover:bg-amber-100"
                      >
                        + เปิดแฟ้มโครงการ (BOQ)
                      </button>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate max-w-md">{ws.order.customer_name} • {ws.order.subject}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => setPrintDoc(ws.order)} className="btn-secondary py-1! min-h-7!">
                    <Printer className="w-3.5 h-3.5" /> พิมพ์ SO
                  </button>
                  <button type="button" onClick={() => setContractDraftDoc(ws.order)} className="btn-secondary py-1! min-h-7! text-indigo-700 border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100">
                    <FileSignature className="w-3.5 h-3.5" /> ร่างสัญญา
                  </button>
                  {canWrite && (
                    <>
                      <button type="button" onClick={() => setFormModal({ doc: ws.order, defaultDocType: 'SO' })} className="btn-secondary py-1! min-h-7!">
                        <Pencil className="w-3.5 h-3.5" /> แก้ไข
                      </button>
                      <button type="button" onClick={() => setDoTarget(ws.order)} className="btn-secondary py-1! min-h-7! text-sky-700 border-sky-200 bg-sky-50/70 hover:bg-sky-100">
                        <Send className="w-3.5 h-3.5" /> ออก DO
                      </button>
                      <button type="button" onClick={() => handleConvertSo('IV')} className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-1! min-h-7!">
                        <ArrowRightLeft className="w-3.5 h-3.5" /> ออก IV
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Tabs */}
              <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 flex flex-wrap gap-1 text-xs font-semibold">
                {[
                  { id: 'milestones', label: `งวดงาน & วางบิล (${(ws.milestones?.length || 0) + (ws.order?.schedules?.length || 0)})`, icon: CalendarDays },
                  { id: 'guarantees', label: `หนังสือค้ำประกัน BG (${ws.guarantees?.length || 0})`, icon: FileSignature },
                  { id: 'vo', label: `งานเพิ่ม-ลด VO (${ws.change_orders?.length || 0})`, icon: GitPullRequest },
                  { id: 'retention', label: `เงินประกันผลงาน (฿${formatCurrency(ws.retention_summary?.balance || 0)})`, icon: Banknote }
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setWsTab(t.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                        wsTab === t.id ? 'bg-cyan-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content */}
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs">
                {wsTab === 'milestones' && (
                  <>
                    {(ws.order?.schedules || []).length > 0 && (
                      <div className="border border-indigo-200 rounded-xl overflow-hidden bg-white">
                        <div className="px-3 py-2 bg-indigo-50/70 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-indigo-900 text-xs">
                            ตารางงวดชำระรายเดือน / เช่าซื้อ ({ws.order.schedules.length} งวด)
                          </div>
                          <div className="flex items-center gap-1 text-[10px]">
                            {[
                              { id: 'all', label: `ทั้งหมด (${ws.order.schedules.length})` },
                              { id: 'pending', label: `รอออกบิล (${ws.order.schedules.filter((s) => !s.billed_doc_id).length})` },
                              { id: 'billed', label: `ออกบิลแล้ว (${ws.order.schedules.filter((s) => !!s.billed_doc_id).length})` }
                            ].map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setScheduleFilter(f.id)}
                                className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                                  scheduleFilter === f.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="max-h-72 overflow-y-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-500">
                              <tr>
                                <th className="py-1.5 px-2.5 text-center w-12">งวด</th>
                                <th className="py-1.5 px-2.5">รายละเอียดงวด</th>
                                <th className="py-1.5 px-2.5 w-24">ครบกำหนด</th>
                                <th className="py-1.5 px-2.5 text-right w-24">ยอดเงิน</th>
                                <th className="py-1.5 px-2.5 text-center">สถานะ / ออกบิล</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {ws.order.schedules
                                .filter((sc) =>
                                  scheduleFilter === 'pending'
                                    ? !sc.billed_doc_id
                                    : scheduleFilter === 'billed'
                                      ? !!sc.billed_doc_id
                                      : true
                                )
                                .map((sc) => {
                                  const isPending = sc.status === 'pending' && !sc.billed_doc_id;
                                  const billSchedule = async (targetType) => {
                                    setScheduleBillingId(sc.id);
                                    try {
                                      const res = await apiRequest(`/api/sale/documents/${ws.order.id}/schedules/${sc.id}/bill`, {
                                        method: 'POST',
                                        body: { target_type: targetType }
                                      });
                                      notify?.(`ออก ${res.data.doc_number} สำหรับงวดที่ ${sc.seq_no} เรียบร้อย`);
                                      loadWorkspace(ws.order.id);
                                      loadOrders();
                                    } catch (err) {
                                      notify?.(err.message, 'error');
                                    } finally {
                                      setScheduleBillingId(null);
                                    }
                                  };
                                  return (
                                    <tr key={sc.id} className="hover:bg-slate-50/60">
                                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-500">{sc.seq_no}</td>
                                      <td className="py-1.5 px-2.5 font-medium text-slate-900">{sc.title}</td>
                                      <td className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap">{sc.due_date ? formatThaiDate(sc.due_date) : '—'}</td>
                                      <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-900">฿{formatCurrency(sc.amount)}</td>
                                      <td className="py-1.5 px-2.5 text-center whitespace-nowrap">
                                        {sc.billed_doc_number ? (
                                          <button
                                            type="button"
                                            onClick={() => setPrintDoc({ id: sc.billed_doc_id, doc_number: sc.billed_doc_number })}
                                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-mono cursor-pointer"
                                          >
                                            {sc.billed_doc_number} ({sc.status === 'paid' ? 'ชำระแล้ว' : 'ออกบิลแล้ว'})
                                          </button>
                                        ) : canWrite && isPending && ws.order.status !== 'ยกเลิก' ? (
                                          <div className="inline-flex items-center gap-1">
                                            {[
                                              { tp: 'IV', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
                                              { tp: 'BL', cls: 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' },
                                              { tp: 'TX', cls: 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100' }
                                            ].map(({ tp, cls }) => (
                                              <button
                                                key={tp}
                                                type="button"
                                                disabled={scheduleBillingId === sc.id}
                                                onClick={() => billSchedule(tp)}
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border disabled:opacity-50 cursor-pointer ${cls}`}
                                              >
                                                ออก {tp}
                                              </button>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-amber-700 font-semibold">รอออกบิล</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                    {canWrite && (
                      <form onSubmit={handleAddMilestone} className="grid grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <input type="number" min={1} placeholder="งวด" value={msForm.milestone_no} onChange={(e) => setMsForm({ ...msForm, milestone_no: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" required />
                        <input type="text" placeholder="ชื่องวดงาน / เงื่อนไขส่งมอบ *" value={msForm.title} onChange={(e) => setMsForm({ ...msForm, title: e.target.value })} className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" required />
                        <div className="col-span-3"><ThaiDateInput value={msForm.due_date} onChange={(e) => setMsForm({ ...msForm, due_date: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
                        <input type="number" step="0.01" placeholder="ยอดเงิน *" value={msForm.planned_amount} onChange={(e) => setMsForm({ ...msForm, planned_amount: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" required />
                        <button type="submit" className="col-span-1 rounded-lg bg-cyan-700 text-white font-bold cursor-pointer">+</button>
                      </form>
                    )}
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {(ws.milestones || []).length === 0 ? (
                        <div className="py-6 text-center text-slate-400">ยังไม่มีการแบ่งงวดงาน</div>
                      ) : (
                        ws.milestones.map((ms) => (
                          <div key={ms.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-cyan-800 mr-2">งวด {ms.milestone_no}:</span>
                              <span className="font-semibold text-slate-900">{ms.title}</span>
                              <div className="text-[10px] text-slate-500">ครบกำหนด: {formatThaiDate(ms.due_date)} • สถานะ: {ms.status}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900">฿{formatCurrency((ms.planned_amount_satang || 0) / 100)}</span>
                              {canWrite && (
                                <button
                                  type="button"
                                  onClick={() => openInvoiceFromMilestone(ms)}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
                                >
                                  ออกใบแจ้งหนี้ (IV)
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {wsTab === 'guarantees' && (
                  <>
                    {canWrite && (
                      <form onSubmit={handleAddGuarantee} className="grid grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <select value={bgForm.guarantee_type} onChange={(e) => setBgForm({ ...bgForm, guarantee_type: e.target.value })} className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 bg-white">
                          {Object.entries(GUARANTEE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <input type="text" placeholder="เลขที่หนังสือค้ำ *" value={bgForm.reference_no} onChange={(e) => setBgForm({ ...bgForm, reference_no: e.target.value })} className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" required />
                        <input type="text" placeholder="ธนาคาร" value={bgForm.issuer} onChange={(e) => setBgForm({ ...bgForm, issuer: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
                        <input type="number" step="0.01" placeholder="วงเงิน *" value={bgForm.amount} onChange={(e) => setBgForm({ ...bgForm, amount: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" required />
                        <div className="col-span-2 flex gap-1">
                          <ThaiDateInput value={bgForm.expiry_date} onChange={(e) => setBgForm({ ...bgForm, expiry_date: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" placeholder="หมดอายุ" />
                          <button type="submit" className="px-2.5 rounded-lg bg-cyan-700 text-white font-bold cursor-pointer">+</button>
                        </div>
                      </form>
                    )}
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {(ws.guarantees || []).length === 0 ? (
                        <div className="py-6 text-center text-slate-400">ยังไม่มีรายการหนังสือค้ำประกัน</div>
                      ) : (
                        ws.guarantees.map((g) => (
                          <div key={g.id} className="p-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-slate-900">{g.reference_no} — {GUARANTEE_TYPE_LABELS[g.guarantee_type] || g.guarantee_type}</div>
                              <div className="text-[10px] text-slate-500">ธนาคาร: {g.issuer || '-'} • หมดอายุ: {formatThaiDate(g.expiry_date)}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-bold text-indigo-700">฿{formatCurrency((g.amount_satang || 0) / 100)}</div>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100">{g.status}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {wsTab === 'vo' && (
                  <>
                    {canWrite && (
                      <form onSubmit={handleCreateVo} className="grid grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <input type="text" placeholder="เลข VO" value={voForm.vo_number} onChange={(e) => setVoForm({ ...voForm, vo_number: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
                        <input type="text" placeholder="หัวข้องานเพิ่ม-ลด (VO) *" value={voForm.title} onChange={(e) => setVoForm({ ...voForm, title: e.target.value })} className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" required />
                        <select value={voForm.line_type} onChange={(e) => setVoForm({ ...voForm, line_type: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white">
                          <option value="add">งานเพิ่ม (+)</option>
                          <option value="omit">งานลด (-)</option>
                          <option value="modify">แก้ไข</option>
                        </select>
                        <input type="text" placeholder="รายการ" value={voForm.item_name} onChange={(e) => setVoForm({ ...voForm, item_name: e.target.value })} className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
                        <div className="col-span-2 flex gap-1">
                          <input type="number" step="0.01" placeholder="มูลค่า" value={voForm.unit_rate} onChange={(e) => setVoForm({ ...voForm, unit_rate: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" />
                          <button type="submit" className="px-2.5 rounded-lg bg-cyan-700 text-white font-bold cursor-pointer">+</button>
                        </div>
                      </form>
                    )}
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {(ws.change_orders || []).length === 0 ? (
                        <div className="py-6 text-center text-slate-400">ยังไม่มีรายการงานเพิ่ม-ลด (VO)</div>
                      ) : (
                        ws.change_orders.map((vo) => {
                          const netSatang = (vo.lines || []).reduce((s, l) => s + (Number(l.amount_delta_satang) || 0), 0);
                          return (
                            <div key={vo.id} className="p-2.5 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-slate-900">{vo.vo_number}: {vo.title}</div>
                                <div className="text-[10px] text-slate-500">สถานะ: {vo.status} • รายการย่อย {vo.lines?.length || 0} รายการ</div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`font-mono font-bold ${netSatang >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                  {netSatang >= 0 ? '+' : ''}฿{formatCurrency(netSatang / 100)}
                                </span>
                                {canWrite && vo.status === 'draft' && (
                                  <button type="button" onClick={() => handleVoAction(vo, 'submit')} className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 cursor-pointer">
                                    ส่งอนุมัติ
                                  </button>
                                )}
                                {canApprove && vo.status === 'pending_approval' && (
                                  <button type="button" onClick={() => handleVoAction(vo, 'approve')} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white cursor-pointer">
                                    <CheckCircle2 className="w-3 h-3" /> อนุมัติ VO
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}

                {wsTab === 'retention' && (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                        <div className="text-[10px] text-amber-800">หักเงินประกันสะสม</div>
                        <div className="font-mono font-bold text-sm text-amber-900">฿{formatCurrency(ws.retention_summary?.withheld || 0)}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <div className="text-[10px] text-emerald-800">ได้รับคืนแล้ว</div>
                        <div className="font-mono font-bold text-sm text-emerald-900">฿{formatCurrency(ws.retention_summary?.released || 0)}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                        <div className="text-[10px] text-indigo-800">คงเหลือรอคืน</div>
                        <div className="font-mono font-bold text-sm text-indigo-900">฿{formatCurrency(ws.retention_summary?.balance || 0)}</div>
                      </div>
                    </div>
                    {canWrite && (
                      <form onSubmit={handleReleaseRetention} className="grid grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <input type="number" step="0.01" placeholder="ยอดขอคืน *" value={retForm.amount} onChange={(e) => setRetForm({ ...retForm, amount: e.target.value })} className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono" required />
                        <div className="col-span-3"><ThaiDateInput value={retForm.transaction_date} onChange={(e) => setRetForm({ ...retForm, transaction_date: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
                        <input type="text" placeholder="หมายเหตุ" value={retForm.notes} onChange={(e) => setRetForm({ ...retForm, notes: e.target.value })} className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
                        <button type="submit" className="col-span-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">คืนประกัน</button>
                      </form>
                    )}
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {(ws.retention_transactions || []).map((rt) => (
                        <div key={rt.id} className="p-2 flex justify-between">
                          <div>
                            <span className="font-semibold">{rt.transaction_type === 'withheld' ? 'หักประกันผลงาน' : 'คืนเงินประกันผลงาน'}</span>
                            <span className="text-[10px] text-slate-500 ml-2">{formatThaiDate(rt.transaction_date)} • {rt.sale_doc_number || rt.notes}</span>
                          </div>
                          <span className={`font-mono font-bold ${rt.amount_satang > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {rt.amount_satang > 0 ? '+' : ''}฿{formatCurrency((rt.amount_satang || 0) / 100)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {formModal && (
        <SaleDocFormModal
          doc={formModal.doc}
          draft={formModal.draft}
          defaultDocType={formModal.defaultDocType}
          currentUser={currentUser}
          onClose={() => setFormModal(null)}
          onSaved={() => {
            setFormModal(null);
            loadOrders();
            if (selectedId) loadWorkspace(selectedId);
          }}
          notify={notify}
        />
      )}

      {contractDraftDoc && (
        <SaleContractDraftModal
          doc={contractDraftDoc}
          onClose={() => setContractDraftDoc(null)}
        />
      )}
      {doTarget && (
        <DeliveryOrderModal
          initialSaleDoc={doTarget}
          onClose={() => setDoTarget(null)}
          onSaved={() => {
            setDoTarget(null);
            if (selectedId) loadWorkspace(selectedId);
          }}
          notify={notify}
        />
      )}
      {printDoc && (
        <SaleDocPrintModal
          doc={printDoc}
          currentUser={currentUser}
          onClose={() => setPrintDoc(null)}
          notify={notify}
        />
      )}
    </div>
  );
}
