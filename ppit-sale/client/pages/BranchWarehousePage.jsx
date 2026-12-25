import React, { useCallback, useEffect, useRef, useState } from 'react';
import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import { Building2, Warehouse, ArrowLeftRight, Plus, CheckCircle2, Download, FileSpreadsheet, X } from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';

export default function BranchWarehousePage({ defaultTab = 'branches', currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canExport = hasPerm(currentUser, 'can_export');
  const [excelModal, setExcelModal] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [tab, setTab] = useState(defaultTab || 'branches'); // 'branches' | 'warehouses' | 'transfers'
  const [branches, setBranches] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [stockRows, setStockRows] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedWh, setSelectedWh] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const tableRef = useRef(null);
  const [page, setPage] = useState(1);

  const pageSize = useAutoFitPageSize(tableRef, {
    rowHeight: 44,
    headerHeight: 38,
    minRows: 6,
    watch: `${tab}:${selectedWh}:${search}:${loading}`
  });

  useEffect(() => {
    setPage(1);
  }, [tab, selectedWh, search]);

  const [branchForm, setBranchForm] = useState({ code: '', name: '', tax_id: '', address: '', phone: '', is_headquarters: false });
  const [showBranchModal, setShowBranchModal] = useState(false);

  const [whForm, setWhForm] = useState({ branch_id: '', code: '', name: '', address: '' });
  const [showWhModal, setShowWhModal] = useState(false);

  const [trForm, setTrForm] = useState({
    transfer_date: new Date().toISOString().slice(0, 10),
    from_warehouse_id: '',
    to_warehouse_id: '',
    notes: '',
    items: [{ product_id: '', qty: '1' }]
  });
  const [showTrModal, setShowTrModal] = useState(false);

  useEffect(() => {
    if (defaultTab) setTab(defaultTab);
  }, [defaultTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, wRes, sRes, tRes, pRes] = await Promise.all([
        apiRequest('/api/branches'),
        apiRequest('/api/warehouses'),
        apiRequest(`/api/warehouses/stock${selectedWh ? `?warehouse_id=${selectedWh}` : ''}`),
        apiRequest('/api/warehouses/transfers'),
        apiRequest('/api/products?active=1')
      ]);
      setBranches(bRes.data || []);
      setWarehouses(wRes.data || []);
      setStockRows(sRes.data || []);
      setTransfers(tRes.data || []);
      setProducts((pRes.data || []).filter((p) => p.track_stock !== 0 && p.item_type !== 'service'));
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedWh, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateBranch(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/branches', { method: 'POST', body: branchForm });
      notify?.(`เพิ่มสาขา ${branchForm.code} ${branchForm.name} เรียบร้อย`);
      setShowBranchModal(false);
      setBranchForm({ code: '', name: '', tax_id: '', address: '', phone: '', is_headquarters: false });
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreateWarehouse(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/warehouses', { method: 'POST', body: whForm });
      notify?.(`เพิ่มคลังสินค้า ${whForm.code} เรียบร้อย`);
      setShowWhModal(false);
      setWhForm({ branch_id: '', code: '', name: '', address: '' });
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleTransfer(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/warehouses/transfers', { method: 'POST', body: trForm });
      notify?.('โอนย้ายสินค้าระหว่างคลังเรียบร้อยแล้ว');
      setShowTrModal(false);
      setTrForm({
        transfer_date: new Date().toISOString().slice(0, 10),
        from_warehouse_id: '',
        to_warehouse_id: '',
        notes: '',
        items: [{ product_id: '', qty: '1' }]
      });
      loadAll();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  const filteredStock = stockRows.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [r.product_code, r.sku, r.product_name, r.warehouse_name, r.branch_name]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-600" />
            สาขา, คลังสินค้า & โอนย้ายระหว่างคลัง
          </h1>
          <p className="text-xs text-slate-500">
            บริหารโครงสร้าง 5 สาขา คลังสินค้าแยกตามสาขา สต็อกคงเหลือรายคลัง และโอนย้ายสินค้าระหว่างสาขา
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HeaderActionsDropdown
            label="จัดการ / นำเข้า-ส่งออก"
            items={[
              {
                id: 'export_excel',
                label: 'ส่งออก Excel',
                icon: Download,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: () => openWithTicket('/api/branches-warehouses/export').catch((e) => notify?.(e.message, 'error'))
              },
              {
                id: 'import_excel',
                label: 'นำเข้า Excel',
                icon: FileSpreadsheet,
                iconClassName: 'text-emerald-700',
                hidden: !canWrite,
                onClick: () => {
                  setExcelFile(null);
                  setExcelModal(true);
                }
              },
              {
                id: 'transfer_wh',
                label: 'โอนย้ายระหว่างคลัง',
                icon: ArrowLeftRight,
                iconClassName: 'text-indigo-600',
                variant: 'accent',
                hidden: !canWrite,
                onClick: () => setShowTrModal(true)
              },
              {
                id: 'add_wh',
                label: 'เพิ่มคลังสินค้า',
                icon: Plus,
                iconClassName: 'text-emerald-600',
                hidden: !canWrite,
                onClick: () => setShowWhModal(true)
              },
              {
                id: 'add_branch',
                label: 'เพิ่มสาขา',
                icon: Plus,
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => setShowBranchModal(true)
              }
            ]}
          />
        </div>
      </div>

      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
            {[
              { id: 'branches', label: `สาขา (${branches.length})` },
              { id: 'warehouses', label: `สต็อกรายคลัง (${warehouses.length} คลัง)` },
              { id: 'transfers', label: `ประวัติโอนย้าย (${transfers.length})` }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'warehouses' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedWh}
                onChange={(e) => setSelectedWh(e.target.value)}
                className="px-2.5 py-1 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="">ทุกคลังสินค้า</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} - {w.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาสินค้า / คลัง..."
                className="px-3 py-1 text-xs rounded-xl border border-slate-200 bg-white"
              />
            </div>
          )}
        </div>

        <div ref={tableRef} className="table-fit-hd p-3">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">กำลังโหลดข้อมูลสาขาและคลังสินค้า...</div>
          ) : tab === 'branches' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3 w-28">รหัสสาขา</th>
                  <th className="py-2 px-3">ชื่อสาขา</th>
                  <th className="py-2 px-3">ที่อยู่ / โทรศัพท์</th>
                  <th className="py-2 px-3 text-center w-24">จำนวนคลัง</th>
                  <th className="py-2 px-3 text-center w-28">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const totalPages = Math.max(1, Math.ceil(branches.length / pageSize));
                  const safePage = Math.min(Math.max(1, page), totalPages);
                  return branches.slice((safePage - 1) * pageSize, safePage * pageSize);
                })().map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-mono font-bold text-indigo-700">{b.code}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">
                      {b.name}
                      {b.is_headquarters ? (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                          สำนักงานใหญ่
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{b.address || '—'} {b.phone ? `• ${b.phone}` : ''}</td>
                    <td className="py-2 px-3 text-center font-mono">{b.warehouse_count || 0}</td>
                    <td className="py-2 px-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-50 text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" /> ใช้งาน
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'warehouses' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">คลังสินค้า / สาขา</th>
                  <th className="py-2 px-3 w-28">รหัสสินค้า</th>
                  <th className="py-2 px-3">ชื่อสินค้า</th>
                  <th className="py-2 px-3 text-right w-28">คงเหลือ</th>
                  <th className="py-2 px-3 w-20">หน่วย</th>
                  <th className="py-2 px-3 text-right w-28">ราคาขาย</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const totalPages = Math.max(1, Math.ceil(filteredStock.length / pageSize));
                  const safePage = Math.min(Math.max(1, page), totalPages);
                  return filteredStock.slice((safePage - 1) * pageSize, safePage * pageSize);
                })().map((r, idx) => (
                  <tr key={`${r.warehouse_id}-${r.product_id}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-800">{r.warehouse_name}</div>
                      <div className="text-[10px] text-slate-400">{r.branch_name || 'สำนักงานใหญ่'}</div>
                    </td>
                    <td className="py-2 px-3 font-mono text-indigo-700">{r.product_code || r.sku}</td>
                    <td className="py-2 px-3 text-slate-900">{r.product_name}</td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${Number(r.qty_on_hand) <= 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {formatCurrency(r.qty_on_hand)}
                    </td>
                    <td className="py-2 px-3 text-slate-500">{r.unit}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(r.sale_price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3 w-36">เลขที่โอน / วันที่</th>
                  <th className="py-2 px-3">จากคลังต้นทาง</th>
                  <th className="py-2 px-3">ไปยังคลังปลายทาง</th>
                  <th className="py-2 px-3 text-right w-24">จำนวนรายการ</th>
                  <th className="py-2 px-3 text-right w-24">รวมชิ้น</th>
                  <th className="py-2 px-3">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">ยังไม่มีรายการโอนย้ายระหว่างคลัง</td>
                  </tr>
                ) : (
                  (() => {
                    const totalPages = Math.max(1, Math.ceil(transfers.length / pageSize));
                    const safePage = Math.min(Math.max(1, page), totalPages);
                    return transfers.slice((safePage - 1) * pageSize, safePage * pageSize);
                  })().map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3">
                        <div className="font-mono font-bold text-indigo-700">{t.transfer_no}</div>
                        <div className="text-[10px] text-slate-400">{formatThaiDate(t.transfer_date)}</div>
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-800">{t.from_name}</td>
                      <td className="py-2 px-3 font-medium text-emerald-700">{t.to_name}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{t.item_count}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{formatCurrency(t.total_qty)}</td>
                      <td className="py-2 px-3 text-slate-500">{t.notes || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
        {!loading && (
          <PaginationBar
            totalItems={tab === 'branches' ? branches.length : tab === 'warehouses' ? filteredStock.length : transfers.length}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            autoFit
            compact
          />
        )}
      </div>

      {showBranchModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full mx-4 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">เพิ่มสาขาใหม่ (สร้างคลังประจำสาขาอัตโนมัติ)</h3>
            <form onSubmit={handleCreateBranch} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">รหัสสาขา *</label>
                  <input type="text" required placeholder="00001" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">ชื่อสาขา *</label>
                  <input type="text" required placeholder="สาขา..." value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">ที่อยู่</label>
                <input type="text" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">โทรศัพท์</label>
                <input type="text" value={branchForm.phone} onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBranchModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกสาขา</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showWhModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full mx-4 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">เพิ่มคลังสินค้าใหม่</h3>
            <form onSubmit={handleCreateWarehouse} className="space-y-2.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">สังกัดสาขา</label>
                <select value={whForm.branch_id} onChange={(e) => setWhForm({ ...whForm, branch_id: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300">
                  <option value="">— เลือกสาขา —</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.code} - {b.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">รหัสคลัง *</label>
                  <input type="text" required placeholder="WH-01" value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono" />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">ชื่อคลังสินค้า *</label>
                  <input type="text" required placeholder="คลังสินค้า..." value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowWhModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">บันทึกคลัง</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTrModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full mx-4 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-indigo-600" /> โอนย้ายสินค้าระหว่างคลัง / สาขา
            </h3>
            <form onSubmit={handleTransfer} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">วันที่โอน *</label>
                  <ThaiDateInput value={trForm.transfer_date} onChange={(e) => setTrForm({ ...trForm, transfer_date: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" required />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">จากคลังต้นทาง *</label>
                  <select required value={trForm.from_warehouse_id} onChange={(e) => setTrForm({ ...trForm, from_warehouse_id: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300">
                    <option value="">— เลือกคลังต้นทาง —</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">ไปยังคลังปลายทาง *</label>
                  <select required value={trForm.to_warehouse_id} onChange={(e) => setTrForm({ ...trForm, to_warehouse_id: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300">
                    <option value="">— เลือกคลังปลายทาง —</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {trForm.items.map((it, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      required
                      value={it.product_id}
                      onChange={(e) => setTrForm((prev) => ({ ...prev, items: prev.items.map((r, i) => (i === idx ? { ...r, product_id: e.target.value } : r)) }))}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300"
                    >
                      <option value="">— เลือกสินค้า —</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.product_code || p.sku} - {p.name}</option>)}
                    </select>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={it.qty}
                      onChange={(e) => setTrForm((prev) => ({ ...prev, items: prev.items.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)) }))}
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono tabular-nums"
                    />
                  </div>
                ))}
                <button type="button" onClick={() => setTrForm((prev) => ({ ...prev, items: [...prev.items, { product_id: '', qty: '1' }] }))} className="text-indigo-700 font-semibold hover:underline cursor-pointer">
                  + เพิ่มรายการสินค้า
                </button>
              </div>
              <input type="text" placeholder="หมายเหตุการโอนย้าย" value={trForm.notes} onChange={(e) => setTrForm({ ...trForm, notes: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTrModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">ยืนยันโอนย้าย</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {excelModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="นำเข้าสาขาและคลังสินค้า Excel">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">นำเข้าสาขา & คลังสินค้า (Excel .xlsx)</h3>
              <button type="button" onClick={() => setExcelModal(false)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!excelFile) return;
                setImportingExcel(true);
                try {
                  const fd = new FormData();
                  fd.append('file', excelFile);
                  const res = await apiRequest('/api/branches-warehouses/import-excel', { method: 'POST', body: fd });
                  notify?.(
                    `นำเข้าสำเร็จ: สาขา +${res.branches_created}/อัปเดต ${res.branches_updated}, คลัง +${res.warehouses_created}/อัปเดต ${res.warehouses_updated}`
                  );
                  setExcelModal(false);
                  setExcelFile(null);
                  loadAll();
                } catch (err) {
                  notify?.(err.message, 'error');
                } finally {
                  setImportingExcel(false);
                }
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-slate-600">
                <p>รองรับไฟล์ <span className="font-mono font-semibold">.xlsx</span> แบบ 2 ชีต (<span className="font-semibold">สาขา</span> และ <span className="font-semibold">คลังสินค้า</span>) อัปเดตอัตโนมัติจาก <span className="font-semibold">รหัสสาขา / รหัสคลัง</span></p>
                {canExport && (
                  <button
                    type="button"
                    onClick={() => openWithTicket('/api/branches-warehouses/export').catch((err) => notify?.(err.message, 'error'))}
                    className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> ดาวน์โหลดไฟล์ตัวอย่าง (ข้อมูลปัจจุบัน)
                  </button>
                )}
              </div>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                required
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setExcelModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" disabled={importingExcel || !excelFile} className="btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">
                  {importingExcel ? 'กำลังนำเข้า...' : 'นำเข้าข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
