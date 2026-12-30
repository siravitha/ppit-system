import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import SaleWorkflowStepper from '../components/SaleWorkflowStepper';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  PackageCheck,
  ArrowUpRight,
  SlidersHorizontal,
  Download,
  Search,
  AlertTriangle,
  Printer,
  Receipt,
  Ban,
  History,
  Barcode,
  ShoppingCart,
  Truck,
  ShieldCheck
} from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions, exportRowsToCsv } from '../../../client/src/components/BulkActionBar';
import { formatCurrency, formatThaiDate, formatThaiDateTime } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import GoodsReceiptModal from '../components/GoodsReceiptModal';
import StockIssueModal from '../components/StockIssueModal';
import PurchaseGrPrintModal from '../components/PurchaseGrPrintModal';
import PurchaseFormModal from '../components/PurchaseFormModal';
import DeliveryOrderModal from '../components/DeliveryOrderModal';
import ConfirmModal from '../../../client/src/components/ConfirmModal';
import { notifyCentralUpdate, subscribeCentralUpdate } from '../../../client/src/utils/centralData';

export default function InventoryPage({ defaultTab = '', currentUser, notify, onNavigate }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canViewCost = hasPerm(currentUser, 'view_cost_margin');
  const canExport = hasPerm(currentUser, 'can_export');

  const [tab, setTab] = useState(defaultTab || 'stock'); // 'stock' | 'receipts' | 'deliveries' | 'movements' | 'serials'
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  useEffect(() => {
    if (defaultTab) setTab(defaultTab);
  }, [defaultTab]);
  
  // Map tab to display names
  const tabLabels = {
    stock: 'คลังสินค้า & สต็อก',
    receipts: 'ใบรับสินค้า / ตรวจรับงาน (GR)',
    deliveries: 'ใบส่งสินค้า / ใบส่งมอบงาน (DO)',
    issues: 'ใบเบิกใช้วัสดุเข้าโครงการ (ISS)',
    movements: 'บัตรสินค้าคงคลัง (Stock Card)',
    serials: 'Serial Number & รับประกัน'
  };
  const [stockRows, setStockRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [categories, setCategories] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [issues, setIssues] = useState([]);
  const [movements, setMovements] = useState([]);
  const [serials, setSerials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [moveTypeFilter, setMoveTypeFilter] = useState('');
  const [serialStatusFilter, setSerialStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const tableRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableRef, { rowHeight: 52, headerHeight: 40, minRows: 5, maxRows: 22, watch: tab });

  const [grModal, setGrModal] = useState(null); // null | { initialProduct? }
  const [doModal, setDoModal] = useState(null); // null | { initialSaleDoc? }
  const [issueModal, setIssueModal] = useState(null); // null | { mode: 'OUT'|'ADJUST', initialProduct? }
  const [printDoc, setPrintDoc] = useState(null); // { mode: 'GR'|'DO', doc }
  const [poDraft, setPoDraft] = useState(null);
  const [warrantySerial, setWarrantySerial] = useState('');
  const [warrantyResult, setWarrantyResult] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'stock') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        if (catFilter) qs.set('category', catFilter);
        if (lowStockOnly) qs.set('low_stock_only', '1');
        const res = await apiRequest(`/api/inventory/stock?${qs.toString()}`);
        setStockRows(res.data || []);
        setSummary(res.summary || {});
        if (Array.isArray(res.categories)) setCategories(res.categories);
      } else if (tab === 'receipts') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        const res = await apiRequest(`/api/inventory/receipts?${qs.toString()}`);
        setReceipts(res.data || []);
      } else if (tab === 'deliveries') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        const res = await apiRequest(`/api/inventory/deliveries?${qs.toString()}`);
        setDeliveries(res.data || []);
      } else if (tab === 'issues') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        const res = await apiRequest(`/api/inventory/issues?${qs.toString()}`);
        setIssues(res.data || []);
      } else if (tab === 'movements') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        if (moveTypeFilter) qs.set('movement_type', moveTypeFilter);
        const res = await apiRequest(`/api/inventory/movements?${qs.toString()}`);
        setMovements(res.data || []);
      } else if (tab === 'serials') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        if (serialStatusFilter) qs.set('status', serialStatusFilter);
        const res = await apiRequest(`/api/inventory/serials?${qs.toString()}`);
        setSerials(res.data || []);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, search, catFilter, lowStockOnly, moveTypeFilter, serialStatusFilter, notify]);

  useEffect(() => {
    const t = setTimeout(loadData, 140);
    return () => clearTimeout(t);
  }, [loadData]);

  useEffect(() => {
    apiRequest('/api/inventory/stock')
      .then((res) => res?.summary && setSummary(res.summary))
      .catch(() => {});
    const unsub = subscribeCentralUpdate(['PRODUCTS', 'SALE_DOCS'], loadData);
    return () => unsub();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [tab, search, catFilter, lowStockOnly, moveTypeFilter, serialStatusFilter, pageSize]);

  const activeList = useMemo(() => {
    if (tab === 'stock') return stockRows;
    if (tab === 'receipts') return receipts;
    if (tab === 'deliveries') return deliveries;
    if (tab === 'issues') return issues;
    if (tab === 'movements') return movements;
    return serials;
  }, [tab, stockRows, receipts, deliveries, issues, movements, serials]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return activeList.slice(start, start + pageSize);
  }, [activeList, page, pageSize]);

  const bulk = useBulkSelection(activeList);

  useEffect(() => {
    bulk.clear();
  }, [tab]);

  async function handleVoidGr(gr) {
    if (saving) return;
    const reason = window.prompt(`กรุณาระบุเหตุผลในการยกเลิก ใบรับสินค้า ${gr.gr_number}:`, 'ยกเลิก ใบรับสินค้า/ตรวจรับงาน เนื่องจากข้อมูลผิดพลาด');
    if (!reason || !reason.trim()) return;
    setSaving(true);
    try {
      await apiRequest(`/api/inventory/receipts/${gr.id}/void`, { method: 'POST', body: { reason_text: reason.trim() } });
      notify?.(`ยกเลิก ${gr.gr_number} เรียบร้อยแล้ว`);
      notifyCentralUpdate('PRODUCTS');
      notifyCentralUpdate('SALE_DOCS');
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleCreateExpenseFromGr(gr) {
    if (saving) return;
    setConfirmDialog({
      title: 'ยืนยันสร้างบิลค่าใช้จ่าย (EXP)',
      targetLabel: gr.gr_number,
      message: `สร้าง ใบสำคัญบันทึกค่าใช้จ่าย (EXP) จาก ใบรับสินค้า ${gr.gr_number} ใช่หรือไม่?`,
      confirmLabel: 'สร้าง EXP',
      tone: 'primary',
      onConfirm: async () => {
        setConfirmDialog(null);
        setSaving(true);
        try {
          const res = await apiRequest(`/api/inventory/receipts/${gr.id}/create-expense`, { method: 'POST', body: {} });
          notify?.(`สร้าง ${res.data.doc_number} เรียบร้อยแล้ว`);
          notifyCentralUpdate('SALE_DOCS');
          loadData();
        } catch (err) {
          notify?.(err.message, 'error');
        } finally {
          setSaving(false);
        }
      }
    });
  }

  function handleReorderPo(item) {
    const orderQty = Math.max(1, Math.ceil((Number(item.min_stock_qty || 0) * 2 || 5) - Number(item.stock_qty || 0)));
    setPoDraft({
      doc_type: 'PO',
      subject: `สั่งซื้อสินค้า: ${item.name}`,
      items: [
        {
          product_id: item.id,
          sku: item.sku || item.product_code,
          item_name: item.name,
          qty: orderQty,
          unit: item.unit || 'หน่วย',
          unit_price: Number(item.last_cost_price || item.cost_price || 0)
        }
      ]
    });
  }

  async function handleVoidDo(d) {
    const reason = window.prompt(`กรุณาระบุเหตุผลในการยกเลิก ใบส่งของ ${d.do_number}:`, 'ยกเลิก ใบส่งของ/ส่งมอบงาน');
    if (!reason || !reason.trim()) return;
    try {
      await apiRequest(`/api/inventory/deliveries/${d.id}/void`, { method: 'POST', body: { reason_text: reason.trim() } });
      notify?.(`ยกเลิก ${d.do_number} เรียบร้อยแล้ว + คืนสต็อก และ COGS เรียบร้อย`);
      notifyCentralUpdate('PRODUCTS');
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleWarrantyLookup(raw) {
    const sn = String(raw || warrantySerial).trim();
    if (!sn) return;
    try {
      const res = await apiRequest(`/api/inventory/warranty/${encodeURIComponent(sn)}`);
      setWarrantyResult(res.data);
    } catch (err) {
      setWarrantyResult(null);
      notify?.(err.message, 'error');
    }
  }

  async function handleUpdateSerialStatus(sn, nextStatus) {
    try {
      await apiRequest(`/api/inventory/serials/${sn.id}`, { method: 'PUT', body: { status: nextStatus } });
      notify?.(`อัปเดตสถานะ S/N ${sn.serial_no} เป็น "${nextStatus}" เรียบร้อยแล้ว`);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  return (
    <div className="page-fit-hd">
      {/* Header */}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Boxes className="w-5 h-5 text-emerald-600" />
            คลังสินค้า & สต็อก (GR/DO/Stock/Serial)
          </h1>
          <p className="text-xs text-slate-500">
            ใบรับสินค้า/ตรวจรับงาน (GR), ใบส่งสินค้า/ส่งมอบงาน (DO), สต็อกสินค้า, บัตรสินค้าคงคลัง (Stock Card), Serial Number และรับประกัน
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <HeaderActionsDropdown
            label="จัดการ / พิมพ์"
            printCenter={{
              currentUser,
              initial:
                tab === 'deliveries'
                  ? 'SERIAL'
                  : tab === 'serials'
                  ? 'STOCK-SN'
                  : tab === 'receipts'
                  ? 'QC'
                  : tab === 'movements'
                  ? 'STOCK-CARD'
                  : 'STOCK-BAL'
            }}
            items={[
              {
                id: 'export_excel',
                label: 'ส่งออก Excel',
                icon: Download,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: () => openWithTicket('/api/inventory/export').catch((e) => notify?.(e.message, 'error'))
              },
              {
                id: 'adjust_stock',
                label: 'ปรับสต็อก',
                icon: SlidersHorizontal,
                iconClassName: 'text-amber-600',
                hidden: !canWrite,
                onClick: () => setIssueModal({ mode: 'ADJUST' })
              },
              {
                id: 'issue_out',
                label: 'เบิก/ส่งมอบ',
                icon: ArrowUpRight,
                iconClassName: 'text-rose-600',
                hidden: !canWrite,
                onClick: () => setIssueModal({ mode: 'OUT' })
              },
              {
                id: 'create_gr',
                label: 'ใบรับสินค้า/ตรวจรับ (GR)',
                icon: PackageCheck,
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => setGrModal({})
              },
              {
                id: 'create_do',
                label: 'ใบส่งของ/ส่งมอบ (DO)',
                icon: Truck,
                iconClassName: 'text-sky-600',
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => setDoModal({})
              }
            ]}
          />
        </div>
      </div>

      {tab === 'deliveries' && (
        <SaleWorkflowStepper flow="ar" active="DO" onNavigate={onNavigate} />
      )}
      {tab === 'receipts' && (
        <SaleWorkflowStepper flow="ap" active="GR" onNavigate={onNavigate} />
      )}

      {/* 4 KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-card border-l-4 border-l-slate-400 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">รายการสินค้า / สต็อกนับ</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">
            {summary.tracked_skus || 0} <span className="text-xs font-medium text-slate-500">รายการ ({summary.total_units || 0} หน่วย)</span>
          </div>
        </div>
        <div className="kpi-card border-l-4 border-l-emerald-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">{canViewCost ? 'มูลค่าสต็อกรวม' : 'Serial คงเหลือ/ครบกำหนด'}</div>
          <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
            {canViewCost ? `฿${formatCurrency(summary.total_stock_value || 0)}` : `${summary.in_stock_serials || 0} รายการ`}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setTab('stock');
            setLowStockOnly((v) => !v);
          }}
          className={`kpi-card text-left border-l-4 border-l-rose-500 px-3.5 py-2.5 cursor-pointer ${
            lowStockOnly ? 'bg-rose-50 border-rose-300' : 'hover:border-rose-200'
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-rose-500" /> สินค้าต่ำกว่าจุดสั่งซื้อ
          </div>
          <div className="text-lg font-bold text-rose-700 tabular-nums">
            {summary.low_stock_count || 0} <span className="text-xs font-medium text-slate-500">(หมดสต็อก {summary.out_of_stock_count || 0})</span>
          </div>
        </button>
        <div className="kpi-card border-l-4 border-l-indigo-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">PO รอรับ / GR เดือนนี้</div>
          <div className="text-lg font-bold text-indigo-700 tabular-nums">
            {summary.pending_po_count || 0} <span className="text-xs font-medium text-slate-500">PO / {summary.gr_count_month || 0} GR</span>
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs font-semibold">
            {[
              { id: 'stock', label: tabLabels.stock },
              { id: 'receipts', label: tabLabels.receipts },
              { id: 'deliveries', label: tabLabels.deliveries },
              { id: 'issues', label: tabLabels.issues },
              { id: 'movements', label: tabLabels.movements },
              { id: 'serials', label: tabLabels.serials }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  tab === t.id ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            <div className="relative min-w-[210px] max-w-xs flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === 'serials'
                    ? 'ค้นหา S/N, SKU, ชื่อ...'
                    : tab === 'receipts'
                    ? 'ค้นหา GR, PO, ผู้ขาย...'
                    : tab === 'deliveries'
                    ? 'ค้นหา DO, ลูกค้า, สัญญา...'
                    : 'ค้นหา ชื่อสินค้า, SKU, หมวดหมู่...'
                }
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
              />
            </div>

            {tab === 'stock' && categories.length > 0 && (
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="">ทุกหมวดหมู่</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}

            {tab === 'movements' && (
              <select
                value={moveTypeFilter}
                onChange={(e) => setMoveTypeFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="">ทุกประเภท (IN/OUT/ADJ)</option>
                <option value="IN">ใบรับเข้า (IN)</option>
                <option value="OUT">เบิก/ส่งมอบ (OUT)</option>
                <option value="ADJUST">ปรับสต็อก (ADJUST)</option>
              </select>
            )}

            {tab === 'serials' && (
              <>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={warrantySerial}
                    onChange={(e) => setWarrantySerial(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleWarrantyLookup(warrantySerial);
                      }
                    }}
                    placeholder="พิมพ์ S/N เพื่อเช็คประกัน..."
                    className="w-44 px-2.5 py-1.5 text-xs font-mono rounded-xl border border-indigo-200 bg-indigo-50/40"
                  />
                  <button
                    type="button"
                    onClick={() => handleWarrantyLookup(warrantySerial)}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    เช็คประกัน
                  </button>
                </div>
                <select
                  value={serialStatusFilter}
                  onChange={(e) => setSerialStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="">ทุกสถานะ</option>
                  <option value="in_stock">ในสต็อก (In Stock)</option>
                  <option value="issued">เบิก/ส่งมอบแล้ว</option>
                  <option value="warranty_claim">กำลังเคลมประกัน</option>
                </select>
              </>
            )}
          </div>
        </div>

        <div ref={tableRef} className="table-fit-hd">
          {(tab === 'receipts' || tab === 'deliveries') && (
            <div className="px-3.5 pt-2">
              <BulkActionBar
                count={bulk.count}
                totalFiltered={activeList.length}
                onSelectAllFiltered={bulk.selectAll}
                onClear={bulk.clear}
              >
                <button
                  type="button"
                  onClick={() => {
                    const targets = activeList.filter((r) => bulk.selectedSet.has(r.id));
                    if (tab === 'receipts') {
                      exportRowsToCsv(
                        'goods_receipts',
                        ['เลขที่ GR', 'วันที่', 'ผู้ขาย', 'ยอดรับ', 'มูลค่ารับเข้า', 'สถานะ'],
                        targets.map((g) => [g.gr_number, g.gr_date, g.vendor_name, g.total_qty, g.total_cost, g.status])
                      );
                    } else {
                      exportRowsToCsv(
                        'delivery_orders',
                        ['เลขที่ DO', 'วันที่', 'ลูกค้า', 'ยอดส่ง', 'สถานะ'],
                        targets.map((d) => [d.do_number, d.do_date, d.customer_name, d.total_qty, d.status])
                      );
                    }
                  }}
                  className="btn-secondary py-1! px-2.5! min-h-7!"
                >
                  <Download className="w-3.5 h-3.5" /> ส่งออก CSV
                </button>
                {canWrite && (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => {
                      const targets = activeList.filter((r) => bulk.selectedSet.has(r.id) && r.status !== 'ยกเลิก');
                      if (!targets.length) return notify('กรุณาเลือกเอกสารที่ยังไม่ได้ยกเลิก', 'error');
                      setConfirmDialog({
                        title: 'ยืนยันยกเลิกเอกสาร (Void)',
                        targetLabel: `${targets.length} ฉบับ`,
                        message: `ยืนยันยกเลิก (Void) เอกสารที่เลือก ${targets.length} ฉบับ?`,
                        impact: 'เอกสารที่ถูกยกเลิกจะคืนยอดสต็อกที่เกี่ยวข้องและเปลี่ยนสถานะเป็น "ยกเลิก"',
                        confirmLabel: 'ยืนยันยกเลิก',
                        tone: 'danger',
                        onConfirm: async () => {
                          setConfirmDialog(null);
                          setBulkBusy(true);
                          const endpointBase = tab === 'receipts' ? '/api/inventory/receipts' : '/api/inventory/deliveries';
                          const { okCount, failCount, firstError } = await runBulkActions(targets, (r) =>
                            apiRequest(`${endpointBase}/${r.id}/void`, { method: 'POST', body: { reason_text: 'ยกเลิกหลายรายการ' } })
                          );
                          setBulkBusy(false);
                          if (okCount > 0) {
                            notify(`ยกเลิกเรียบร้อย ${okCount} ฉบับ`);
                            notifyCentralUpdate('SALE_DOCS');
                            bulk.clear();
                            loadData();
                          }
                          if (failCount > 0) notify(`ยกเลิกไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                        }
                      });
                    }}
                    className="btn-secondary py-1! px-2.5! min-h-7! text-amber-700 border-amber-200 hover:bg-amber-50"
                  >
                    <Ban className="w-3.5 h-3.5" /> ยกเลิก (Void)
                  </button>
                )}
              </BulkActionBar>
            </div>
          )}
          {tab === 'stock' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-3.5 w-32">SKU / รหัสสินค้า</th>
                  <th className="py-2 px-3">ชื่อสินค้า / รายละเอียด</th>
                  <th className="py-2 px-3 w-24 text-right">สต็อก</th>
                  <th className="py-2 px-3 w-20 text-right">Min</th>
                  {canViewCost && <th className="py-2 px-3 w-28 text-right">ต้นทุน / มูลค่าสต็อก</th>}
                  <th className="py-2 px-3 w-24 text-center">สถานะ</th>
                  <th className="py-2 px-3.5 w-44 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={canViewCost ? 7 : 6} className="py-10 text-center text-slate-400">กำลังโหลดข้อมูลสต็อก...</td></tr>
                ) : pagedRows.length === 0 ? (
                  <tr><td colSpan={canViewCost ? 7 : 6} className="py-10 text-center text-slate-400">ไม่พบสินค้าที่มีสต็อกนับ</td></tr>
                ) : (
                  pagedRows.map((item) => {
                    const low = Boolean(item.track_stock) && Number(item.stock_qty) <= Number(item.min_stock_qty || 0);
                    return (
                      <tr key={item.id} className="hover:bg-emerald-50/35 transition">
                        <td className="py-2 px-3.5 align-middle">
                          <div className="font-mono font-semibold text-violet-700">{item.product_code || item.sku}</div>
                          {item.sku && item.sku !== item.product_code && (
                            <div className="text-[10px] font-mono text-slate-600">SKU: {item.sku}</div>
                          )}
                          {item.barcode && <div className="text-[10px] font-mono text-slate-500">{item.barcode}</div>}
                        </td>
                        <td className="py-2 px-3 align-middle max-w-xs">
                          <div className="font-semibold text-slate-900 truncate">{item.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.warehouse_location || 'คลังหลัก'} โ€ข {[item.brand, item.model].filter(Boolean).join(' ') || item.category || 'ไม่ระบุ'}
                            {Number(item.in_stock_serials_count) > 0 && ` โ€ข ${item.in_stock_serials_count} S/N`}
                          </div>
                        </td>
                        <td className="py-2 px-3 align-middle text-right font-mono tabular-nums font-bold">
                          {item.stock_qty || 0} <span className="font-normal text-slate-500">{item.unit}</span>
                        </td>
                        <td className="py-2 px-3 align-middle text-right font-mono tabular-nums text-slate-500">{item.min_stock_qty || 0}</td>
                        {canViewCost && (
                          <td className="py-2 px-3 align-middle text-right font-mono tabular-nums">
                            <div>฿{formatCurrency(item.stock_value || 0)}</div>
                            <div className="text-[10px] text-slate-400">@฿{formatCurrency(item.cost_price || 0)}</div>
                          </td>
                        )}
                        <td className="py-2 px-3 align-middle text-center">
                          {!item.track_stock ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-600">ไม่ติดตามสต็อก</span>
                          ) : low ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              {Number(item.stock_qty) <= 0 ? 'สินค้าหมดสต็อก' : 'ใกล้หมดสต็อก'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">ปลอดภัย</span>
                          )}
                        </td>
                        <td className="py-2 px-3.5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setGrModal({ initialProduct: item })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                                >
                                  <PackageCheck className="w-3.5 h-3.5" />
                                  รับเข้า
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setIssueModal({ mode: 'OUT', initialProduct: item })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                  เบิก/ส่งมอบ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReorderPo(item)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                                >
                                  <ShoppingCart className="w-3.5 h-3.5" />
                                  สั่งซื้อ
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSearch(item.product_code || item.sku);
                                setTab('movements');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5" />
                              ประวัติ
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'receipts' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-2.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={bulk.isPageAllSelected(pagedRows)}
                      onChange={() => bulk.togglePage(pagedRows)}
                      aria-label="เลือกทั้งหมดในหน้านี้"
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                  </th>
                  <th className="py-2 px-3.5 w-36">เลขที่ GR / วันที่</th>
                  <th className="py-2 px-3">ผู้ขาย / ใบส่งของ</th>
                  <th className="py-2 px-3 w-36">อ้างอิง PO / สัญญา</th>
                  <th className="py-2 px-3 w-24 text-right">ยอดรับ</th>
                  {canViewCost && <th className="py-2 px-3 w-28 text-right">มูลค่ารับเข้า</th>}
                  <th className="py-2 px-3 w-24 text-center">สถานะ</th>
                  <th className="py-2 px-3.5 w-32 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={canViewCost ? 7 : 6} className="py-10 text-center text-slate-400">กำลังโหลด...</td></tr>
                ) : pagedRows.length === 0 ? (
                  <tr><td colSpan={canViewCost ? 7 : 6} className="py-10 text-center text-slate-400">ยังไม่มีใบรับสินค้า/ตรวจรับ (GR)</td></tr>
                ) : (
                  pagedRows.map((gr) => (
                    <tr key={gr.id} className={`hover:bg-emerald-50/35 ${bulk.selectedSet.has(gr.id) ? 'bg-indigo-50/50' : ''}`}>
                      <td className="py-2 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={bulk.selectedSet.has(gr.id)}
                          onChange={() => bulk.toggleOne(gr.id)}
                          aria-label={`เลือก ${gr.gr_number}`}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3.5">
                        <div className="font-mono font-bold text-slate-900">{gr.gr_number}</div>
                        <div className="text-[10px] text-slate-400">{formatThaiDate(gr.gr_date)}</div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{gr.vendor_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {gr.delivery_note_no ? `ใบส่งของ: ${gr.delivery_note_no}` : gr.warehouse_location || 'คลังหลัก'} โ€ข {gr.item_count} รายการ
                          {gr.serial_count > 0 && ` โ€ข ${gr.serial_count} S/N`}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[11px]">
                        {gr.po_number && <div className="font-mono font-semibold text-indigo-700">{gr.po_number}</div>}
                        {gr.contract_no && <div className="text-slate-600">{gr.contract_no}</div>}
                        {!gr.po_number && !gr.contract_no && 'รับเข้าตรง (Direct GR)'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{gr.total_qty}</td>
                      {canViewCost && <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(gr.total_cost)}</td>}
                      <td className="py-2 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          gr.status === 'ยกเลิก' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {gr.status}
                        </span>
                      </td>
                      <td className="py-2 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => setPrintDoc({ mode: 'GR', doc: gr })} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer">
                            <Printer className="w-3.5 h-3.5" /> พิมพ์
                          </button>
                          {gr.expense_doc_number && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-semibold">
                              EXP {gr.expense_doc_number}
                            </span>
                          )}
                          {canWrite && gr.status !== 'ยกเลิก' && (
                            <>
                              {!gr.expense_doc_number && (
                                <button type="button" disabled={saving} onClick={() => handleCreateExpenseFromGr(gr)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-40 text-[11px] font-semibold cursor-pointer">
                                  <Receipt className="w-3.5 h-3.5" /> สร้าง EXP
                                </button>
                              )}
                              <button type="button" disabled={saving} onClick={() => handleVoidGr(gr)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 text-[11px] font-semibold cursor-pointer">
                                <Ban className="w-3.5 h-3.5" /> ยกเลิก
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'deliveries' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-2.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={bulk.isPageAllSelected(pagedRows)}
                      onChange={() => bulk.togglePage(pagedRows)}
                      aria-label="เลือกทั้งหมดในหน้านี้"
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                  </th>
                  <th className="py-2 px-3.5 w-36">เลขที่ DO / วันที่</th>
                  <th className="py-2 px-3">ลูกค้า / ผู้รับ</th>
                  <th className="py-2 px-3 w-36">อ้างอิง SO / สัญญา</th>
                  <th className="py-2 px-3 w-24 text-right">ยอดส่ง</th>
                  {canViewCost && <th className="py-2 px-3 w-28 text-right">ต้นทุน (COGS)</th>}
                  <th className="py-2 px-3 w-24 text-center">สถานะ</th>
                  <th className="py-2 px-3.5 w-24 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={canViewCost ? 7 : 6} className="py-10 text-center text-slate-400">กำลังโหลด...</td></tr>
                ) : pagedRows.length === 0 ? (
                  <tr><td colSpan={canViewCost ? 7 : 6} className="py-10 text-center text-slate-400">ยังไม่มีใบส่งของ/ส่งมอบ (DO)</td></tr>
                ) : (
                  pagedRows.map((d) => (
                    <tr key={d.id} className={`hover:bg-sky-50/35 ${bulk.selectedSet.has(d.id) ? 'bg-indigo-50/50' : ''}`}>
                      <td className="py-2 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={bulk.selectedSet.has(d.id)}
                          onChange={() => bulk.toggleOne(d.id)}
                          aria-label={`เลือก ${d.do_number}`}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3.5">
                        <div className="font-mono font-bold text-slate-900">{d.do_number}</div>
                        <div className="text-[10px] text-slate-400">{formatThaiDate(d.do_date)}</div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{d.customer_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {d.tracking_no ? `ขนส่ง: ${d.tracking_no}` : d.receiver_name || 'ส่งมอบทั่วไป'} โ€ข {d.item_count} รายการ
                          {d.serial_count > 0 && ` โ€ข ${d.serial_count} S/N`}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[11px]">
                        {d.sale_doc_number && <div className="font-mono font-semibold text-indigo-700">{d.sale_doc_number}</div>}
                        {d.contract_no && <div className="text-slate-600">{d.contract_no}</div>}
                        {!d.sale_doc_number && !d.contract_no && 'เธชเนเธเธกเธญเธเธ—เธฑเนเธงเนเธ'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{d.total_qty}</td>
                      {canViewCost && <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(d.total_cogs)}</td>}
                      <td className="py-2 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          d.status === 'ยกเลิก' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}>
                          {d.status}
                        </span>
                      </td>
                      <td className="py-2 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => setPrintDoc({ mode: 'DO', doc: d })} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer">
                            <Printer className="w-3.5 h-3.5" /> พิมพ์
                          </button>
                          {canWrite && d.status !== 'ยกเลิก' && (
                            <button type="button" onClick={() => handleVoidDo(d)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer">
                              <Ban className="w-3.5 h-3.5" /> ยกเลิก
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'movements' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-3.5 w-36">วันที่-เวลา</th>
                  <th className="py-2 px-3">สินค้า (SKU)</th>
                  <th className="py-2 px-3 w-20 text-center">ประเภท</th>
                  <th className="py-2 px-3 w-24 text-right">จำนวนเปลี่ยน</th>
                  <th className="py-2 px-3 w-24 text-right">สต็อกคงเหลือ</th>
                  <th className="py-2 px-3">อ้างอิง / หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">กำลังโหลด...</td></tr>
                ) : pagedRows.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">ไม่พบประวัติการเคลื่อนไหวสต็อก</td></tr>
                ) : (
                  pagedRows.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3.5 font-mono text-[11px] text-slate-500">{formatThaiDateTime(m.created_at)}</td>
                      <td className="py-2 px-3">
                        <span className="font-mono font-semibold text-violet-700 mr-1.5">{m.product_code || m.sku}</span>
                        {m.sku && m.sku !== m.product_code && (
                          <span className="font-mono text-[10px] text-slate-500 mr-1.5">({m.sku})</span>
                        )}
                        <span className="font-medium text-slate-900">{m.product_name}</span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.movement_type === 'IN' ? 'bg-emerald-50 text-emerald-700' : m.movement_type === 'OUT' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {m.movement_type}
                        </span>
                      </td>
                      <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${m.qty_change >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {m.qty_change > 0 ? `+${m.qty_change}` : m.qty_change}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {m.balance_after} {m.unit}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-slate-600">
                        {m.ref_doc_no && <span className="font-mono font-semibold text-indigo-700 mr-1.5">{m.ref_doc_no}</span>}
                        {m.contract_no && <span className="text-slate-700 mr-1.5">[{m.contract_no}]</span>}
                        <span>{m.notes}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'issues' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-3.5">เลขที่เบิก / วันที่</th>
                  <th className="py-2 px-3">โครงการ / สัญญา / หมายเหตุ</th>
                  <th className="py-2 px-3 text-right">รายการ / จำนวน</th>
                  <th className="py-2 px-3 text-right">ต้นทุนเบิก</th>
                  <th className="py-2 px-3.5 text-right">พิมพ์</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={5} className="py-10 text-center text-slate-400">กำลังโหลด...</td></tr>
                ) : pagedRows.length === 0 ? (
                  <tr><td colSpan={5} className="py-10 text-center text-slate-400">ยังไม่มีใบเบิกใช้วัสดุเข้าโครงการ</td></tr>
                ) : (
                  pagedRows.map((iss) => (
                    <tr key={iss.id} className="hover:bg-rose-50/30">
                      <td className="py-2 px-3.5">
                        <div className="font-mono font-bold text-slate-900">{iss.issue_number}</div>
                        <div className="text-[10px] text-slate-400">{formatThaiDate(iss.issue_date)}</div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">
                          {iss.project_code ? `${iss.project_code} โ€” ${iss.project_name}` : 'เบิกใช้ทั่วไป'}
                        </div>
                        <div className="text-[10px] text-slate-500">{iss.notes || iss.contract_no || ''}</div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{iss.item_count || 0} รายการ ({iss.total_qty || 0})</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">฿{formatCurrency(iss.total_cost || 0)}</td>
                      <td className="py-2 px-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPrintDoc({ mode: 'ISS', doc: iss })}
                          title="พิมพ์ใบเบิกใช้วัสดุ A4"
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
          )}

          {tab === 'serials' && warrantyResult && (
            <div className={`mx-3.5 mt-2.5 mb-1 p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              warrantyResult.is_under_warranty ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <div>
                  <span className="font-mono font-bold mr-2">{warrantyResult.serial_no}</span>
                  <span className="font-semibold">{warrantyResult.product_name}</span>
                  <span className="ml-2 text-[11px]">
                    ({warrantyResult.is_under_warranty ? `ยังคงประกัน เหลือ ${warrantyResult.days_remaining} วัน` : 'หมดประกันแล้ว'} โ€ข หมดอายุ {formatThaiDate(warrantyResult.warranty_expiry)})
                  </span>
                  {warrantyResult.customer_name && <div className="text-[11px]">ลูกค้า: {warrantyResult.customer_name} โ€ข DO: {warrantyResult.do_number || '-'}</div>}
                </div>
              </div>
              <button type="button" onClick={() => setWarrantyResult(null)} className="text-[11px] underline cursor-pointer">ปิดการค้นหา</button>
            </div>
          )}

          {tab === 'serials' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-2 px-3.5 w-44">Serial Number</th>
                  <th className="py-2 px-3">สินค้า / รุ่น</th>
                  <th className="py-2 px-3 w-36">GR / วันที่รับเข้า</th>
                  <th className="py-2 px-3 w-32">ประกันสิ้นสุด</th>
                  <th className="py-2 px-3 w-36">อ้างอิง / สัญญา</th>
                  <th className="py-2 px-3.5 w-36 text-center">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">กำลังโหลด...</td></tr>
                ) : pagedRows.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">ยังไม่มี Serial Number ที่ตรวจสอบ</td></tr>
                ) : (
                  pagedRows.map((sn) => (
                    <tr key={sn.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3.5 font-mono font-bold text-indigo-700 flex items-center gap-1.5">
                        <Barcode className="w-3.5 h-3.5 text-slate-400" />
                        {sn.serial_no}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{sn.product_name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {sn.product_code || sn.sku} {sn.sku && sn.sku !== sn.product_code ? `(${sn.sku})` : ''} {sn.brand} {sn.model}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[11px]">
                        <div className="font-mono text-slate-700">{sn.gr_number || 'โ€”'}</div>
                        <div className="text-slate-400">{formatThaiDate(sn.received_date)}</div>
                      </td>
                      <td className="py-2 px-3 text-[11px]">
                        {sn.warranty_expiry ? formatThaiDate(sn.warranty_expiry) : `${sn.warranty_months || 0} เดือน`}
                      </td>
                      <td className="py-2 px-3 text-[11px]">
                        {sn.issued_ref && <div className="font-mono text-slate-700">{sn.issued_ref}</div>}
                        {sn.contract_no && <div className="text-indigo-700 font-semibold">{sn.contract_no}</div>}
                        {!sn.issued_ref && !sn.contract_no && 'โ€”'}
                      </td>
                      <td className="py-2 px-3.5 text-center">
                        <select
                          disabled={!canWrite}
                          value={sn.status}
                          onChange={(e) => handleUpdateSerialStatus(sn, e.target.value)}
                          className="px-2 py-1 text-[11px] rounded-lg border border-slate-200 bg-white font-semibold cursor-pointer"
                        >
                          <option value="in_stock">ในสต็อก</option>
                          <option value="issued">เบิก/ส่งมอบแล้ว</option>
                          <option value="warranty_claim">กำลังเคลมประกัน</option>
                          <option value="returned">คืนสินค้า</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        <PaginationBar totalItems={activeList.length} currentPage={page} pageSize={pageSize} onPageChange={setPage} autoFit compact />
      </div>

      {grModal && (
        <GoodsReceiptModal
          initialProduct={grModal.initialProduct || null}
          onClose={() => setGrModal(null)}
          onSaved={() => {
            setGrModal(null);
            setTab('receipts');
            loadData();
          }}
          notify={notify}
        />
      )}

      {doModal && (
        <DeliveryOrderModal
          initialSaleDoc={doModal.initialSaleDoc || null}
          onClose={() => setDoModal(null)}
          onSaved={() => {
            setDoModal(null);
            setTab('deliveries');
            loadData();
          }}
          notify={notify}
        />
      )}

      {issueModal && (
        <StockIssueModal
          mode={issueModal.mode}
          initialProduct={issueModal.initialProduct || null}
          onClose={() => setIssueModal(null)}
          onSaved={() => {
            setIssueModal(null);
            loadData();
          }}
          notify={notify}
        />
      )}

      {printDoc && <PurchaseGrPrintModal mode={printDoc.mode} doc={printDoc.doc} onClose={() => setPrintDoc(null)} notify={notify} />}

      {poDraft && (
        <PurchaseFormModal
          doc={poDraft}
          defaultDocType="PO"
          onClose={() => setPoDraft(null)}
          onSaved={() => {
            setPoDraft(null);
            notify?.('สร้างใบสั่งซื้อ (PO) จากการสั่งซื้อสินค้าเสร็จสมบูรณ์');
            loadData();
          }}
          notify={notify}
        />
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

