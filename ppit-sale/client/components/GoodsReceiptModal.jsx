import React, { useEffect, useMemo, useState } from 'react';
import { X, PackageCheck, Plus, Trash2, Barcode, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency } from '../../../client/src/utils/format';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PartnerPicker from '../../../client/src/components/PartnerPicker';
import { fetchCentralProducts, notifyCentralUpdate } from '../../../client/src/utils/centralData';

function makeEmptyGrRow(defaultWarehouseId = '', defaultWarehouseName = '') {
  return {
    po_item_id: null,
    product_id: '',
    sku: '',
    item_name: '',
    qty_ordered: '0',
    remaining_qty: '0',
    qty_received: '1',
    unit: 'เครื่อง',
    unit_cost: '0',
    warehouse_id: defaultWarehouseId ? String(defaultWarehouseId) : '',
    warehouse_location: defaultWarehouseName || '',
    track_serial: false,
    serial_numbers: ''
  };
}

export default function GoodsReceiptModal({ initialPo = null, initialProduct = null, onClose, onSaved, notify }) {
  const today = new Date().toISOString().slice(0, 10);
  const [pendingPos, setPendingPos] = useState([]);
  const [products, setProducts] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    gr_number: '',
    gr_date: today,
    purchase_doc_id: initialPo?.id ? String(initialPo.id) : '',
    partner_id: initialPo?.partner_id ? String(initialPo.partner_id) : '',
    sale_partner_id: initialPo?.sale_partner_id ? String(initialPo.sale_partner_id) : '',
    vendor_name: initialPo?.vendor_name || '',
    contract_id: initialPo?.contract_id ? String(initialPo.contract_id) : '',
    project_id: initialPo?.project_id ? String(initialPo.project_id) : '',
    delivery_note_no: '',
    warehouse_id: '',
    warehouse_location: 'คลังหลัก',
    update_avg_cost: true,
    notes: ''
  });

  const [items, setItems] = useState(() => {
    if (initialProduct) {
      return [
        {
          ...makeEmptyGrRow(),
          product_id: String(initialProduct.id),
          sku: initialProduct.sku || initialProduct.product_code || '',
          item_name: initialProduct.name || '',
          unit: initialProduct.unit || 'เครื่อง',
          unit_cost: String(initialProduct.last_cost_price || initialProduct.cost_price || 0),
          warehouse_location: initialProduct.warehouse_location || ''
        }
      ];
    }
    return [makeEmptyGrRow()];
  });

  useEffect(() => {
    apiRequest(`/api/inventory/next-gr-number?gr_date=${today}`)
      .then((r) => r?.gr_number && setForm((p) => ({ ...p, gr_number: p.gr_number || r.gr_number })))
      .catch(() => {});
    apiRequest('/api/warehouses')
      .then((r) => {
        const whList = r?.data || [];
        setWarehouses(whList);
        const defWh = whList.find((w) => w.is_default) || whList[0];
        if (defWh) {
          setForm((prev) => ({
            ...prev,
            warehouse_id: prev.warehouse_id || String(defWh.id),
            warehouse_location: prev.warehouse_location === 'คลังหลัก' ? defWh.name : prev.warehouse_location
          }));
          setItems((prev) =>
            prev.map((row) =>
              row.warehouse_id ? row : { ...row, warehouse_id: String(defWh.id), warehouse_location: row.warehouse_location || defWh.name }
            )
          );
        }
      })
      .catch(() => {});
    apiRequest('/api/inventory/pending-pos')
      .then((r) => {
        const list = r.data || [];
        setPendingPos(list);
        if (initialPo?.id) {
          const found = list.find((po) => String(po.id) === String(initialPo.id));
          if (found) applyPoSelection(found);
        }
      })
      .catch(() => {});
    fetchCentralProducts({ activeOnly: true }).then(setProducts).catch(() => {});
    apiRequest('/api/sale/contract-references').then((r) => setContracts(r.data || [])).catch(() => {});
    apiRequest('/api/projects').then((r) => setProjects(r.data || [])).catch(() => {});
  }, [initialPo?.id]);

  function applyPoSelection(poObj) {
    if (!poObj) return;
    const defWhId = form.warehouse_id || (warehouses.find((w) => w.is_default) || warehouses[0])?.id || '';
    const defWhName =
      warehouses.find((w) => String(w.id) === String(defWhId))?.name || form.warehouse_location || 'คลังหลัก';
    setForm((prev) => ({
      ...prev,
      purchase_doc_id: String(poObj.id),
      partner_id: poObj.partner_id ? String(poObj.partner_id) : '',
      sale_partner_id: poObj.sale_partner_id ? String(poObj.sale_partner_id) : '',
      vendor_name: poObj.vendor_name || '',
      contract_id: poObj.contract_id ? String(poObj.contract_id) : '',
      project_id: poObj.project_id ? String(poObj.project_id) : '',
      notes: prev.notes || `รับสินค้าตาม ${poObj.doc_number}`
    }));
    const openLines = (poObj.items || [])
      .filter((it) => Number(it.remaining_qty ?? it.qty) > 0)
      .map((it) => {
        const matchedWh = warehouses.find((w) => w.name === it.warehouse_location);
        const rowWhId = matchedWh ? String(matchedWh.id) : String(defWhId || '');
        const rowWhName = matchedWh?.name || it.warehouse_location || defWhName;
        const unitCost =
          Number(it.unit_price) > 0
            ? Number(it.unit_price)
            : Number(it.product_last_cost_price || it.product_cost_price || 0);
        const rem = Number(it.remaining_qty ?? it.qty ?? 1);
        return {
          po_item_id: it.id,
          product_id: it.product_id ? String(it.product_id) : '',
          sku: it.sku || '',
          item_name: it.item_name || '',
          qty_ordered: String(it.qty || 0),
          remaining_qty: String(rem),
          qty_received: String(rem),
          unit: it.unit || 'เครื่อง',
          unit_cost: String(unitCost),
          warehouse_id: rowWhId,
          warehouse_location: rowWhName,
          track_serial: Boolean(it.track_serial),
          serial_numbers: ''
        };
      });
    setItems(openLines.length > 0 ? openLines : [makeEmptyGrRow(defWhId, defWhName)]);
  }

  function handleSelectPo(poId) {
    if (!poId) {
      setForm((p) => ({ ...p, purchase_doc_id: '' }));
      setItems([makeEmptyGrRow(form.warehouse_id, form.warehouse_location)]);
      return;
    }
    const found = pendingPos.find((x) => String(x.id) === String(poId));
    if (found) applyPoSelection(found);
  }

  async function handleBarcodeScan(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    setBarcodeInput('');
    const lower = code.toLowerCase();
    let product =
      products.find((p) => String(p.barcode || '').trim().toLowerCase() === lower) ||
      products.find((p) => String(p.sku || '').trim().toLowerCase() === lower) ||
      products.find((p) => String(p.product_code || '').trim().toLowerCase() === lower);
    if (!product) {
      try {
        const res = await apiRequest(`/api/products/by-barcode/${encodeURIComponent(code)}`);
        product = res?.data || null;
      } catch {
        product = null;
      }
    }
    if (!product) {
      notify?.(`ไม่พบสินค้าบาร์โค้ด "${code}"`, 'error');
      return;
    }
    const existingIdx = items.findIndex((it) => String(it.product_id) === String(product.id));
    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((it, i) => (i === existingIdx ? { ...it, qty_received: String((Number(it.qty_received) || 0) + 1) } : it))
      );
      notify?.(`เพิ่มจำนวนรับ ${product.name} (+1)`);
      return;
    }
    const newRow = {
      ...makeEmptyGrRow(),
      product_id: String(product.id),
      sku: product.sku || product.product_code || '',
      item_name: product.name || '',
      unit: product.unit || 'เครื่อง',
      unit_cost: String(product.last_cost_price || product.cost_price || 0),
      warehouse_location: product.warehouse_location || form.warehouse_location || ''
    };
    if (items.length === 1 && !items[0].item_name.trim()) setItems([newRow]);
    else setItems((p) => [...p, newRow]);
    notify?.(`เพิ่มรายการรับเข้า ${product.name}`);
  }

  const summary = useMemo(() => {
    const totalQty = items.reduce((s, it) => s + (Number(it.qty_received) || 0), 0);
    const totalCost = items.reduce((s, it) => s + (Number(it.qty_received) || 0) * (Number(it.unit_cost) || 0), 0);
    return { totalQty, totalCost };
  }, [items]);

  async function handleSubmit(e) {
    e.preventDefault();
    const valid = items.filter((it) => it.item_name.trim() && Number(it.qty_received) > 0);
    if (valid.length === 0) return notify?.('กรุณาระบุรายการสินค้าและจำนวนรับเข้ามากกว่า 0', 'error');

    for (const it of valid) {
      const qtyRec = Number(it.qty_received) || 0;
      if (qtyRec < 0) {
        return notify?.(`จำนวนรับเข้าของ "${it.item_name}" ต้องไม่ติดลบ`, 'error');
      }
      if (it.po_item_id && Number(it.remaining_qty) > 0 && qtyRec > Number(it.remaining_qty) + 0.001) {
        return notify?.(`จำนวนรับเข้า "${it.item_name}" (${qtyRec}) เกินยอดค้างรับใน PO (${it.remaining_qty})`, 'error');
      }
      const snList = String(it.serial_numbers || '')
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const prod = products.find((p) => String(p.id) === String(it.product_id));
      const isTrackSn = Boolean(it.track_serial || prod?.track_serial);
      if ((isTrackSn && snList.length > 0 && snList.length !== Math.round(qtyRec)) || (isTrackSn && snList.length === 0)) {
        return notify?.(`สินค้า "${it.item_name}" คุม Serial Number กรุณาระบุ SN ให้ครบ ${Math.round(qtyRec)} รายการ`, 'error');
      }
    }

    setSaving(true);
    try {
      const res = await apiRequest('/api/inventory/receipts', {
        method: 'POST',
        body: {
          ...form,
          purchase_doc_id: form.purchase_doc_id || null,
          partner_id: form.partner_id || null,
          sale_partner_id: form.sale_partner_id || null,
          contract_id: form.contract_id || null,
          project_id: form.project_id || null,
          warehouse_id: form.warehouse_id ? parseInt(form.warehouse_id, 10) : null,
          items: valid.map((it) => ({
            ...it,
            product_id: it.product_id ? parseInt(it.product_id, 10) : null,
            warehouse_id: it.warehouse_id ? parseInt(it.warehouse_id, 10) : form.warehouse_id ? parseInt(form.warehouse_id, 10) : null,
            qty_ordered: Number(it.qty_ordered) || 0,
            qty_received: Number(it.qty_received) || 0,
            unit_cost: Number(it.unit_cost) || 0
          }))
        }
      });
      notify?.(`บันทึกใบรับสินค้า ${res.data.gr_number} และเพิ่มสต๊อคเรียบร้อย`);
      notifyCentralUpdate('PRODUCTS');
      notifyCentralUpdate('SALE_DOCS');
      onSaved?.(res.data);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="รับสินค้าเข้าคลัง (Goods Receipt)">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-xl animate-modal-in">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between bg-emerald-50/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">รับสินค้าเข้าคลัง (Goods Receipt — GR)</h2>
              <p className="text-[11px] text-slate-500">รับของจากใบสั่งซื้อ (รับบางส่วน/รับครบ) หรือรับเข้าตรง + ลง Serial Number & สต๊อคอัตโนมัติ</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 lg:overflow-hidden">
          <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200">
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-semibold text-indigo-700 mb-1">อ้างอิงใบสั่งซื้อ (PO ที่รอรับของ)</label>
              <select
                value={form.purchase_doc_id}
                onChange={(e) => handleSelectPo(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-indigo-200 bg-white font-medium"
              >
                <option value="">— รับเข้าตรง / ไม่อ้างอิง PO —</option>
                {pendingPos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.doc_number} — {po.vendor_name} (฿{formatCurrency(po.grand_total)})
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">เลขที่ใบรับ (GR)</label>
              <input
                type="text"
                value={form.gr_number}
                onChange={(e) => setForm({ ...form, gr_number: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">วันที่รับเข้า</label>
              <ThaiDateInput
                value={form.gr_date}
                onChange={(e) => setForm({ ...form, gr_date: e.target.value })}
                className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                required
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">เลขใบส่งของซัพพลายเออร์</label>
              <input
                type="text"
                value={form.delivery_note_no}
                onChange={(e) => setForm({ ...form, delivery_note_no: e.target.value })}
                placeholder="DN / DO / INV"
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-300 bg-white"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">คลังจัดเก็บหลัก</label>
              {warehouses.length > 0 ? (
                <select
                  value={form.warehouse_id}
                  onChange={(e) => {
                    const wh = warehouses.find((w) => String(w.id) === e.target.value);
                    setForm((p) => ({
                      ...p,
                      warehouse_id: e.target.value,
                      warehouse_location: wh?.name || p.warehouse_location
                    }));
                    setItems((prev) =>
                      prev.map((row) =>
                        !row.warehouse_id || row.warehouse_id === form.warehouse_id
                          ? { ...row, warehouse_id: e.target.value, warehouse_location: wh?.name || row.warehouse_location }
                          : row
                      )
                    );
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.warehouse_location}
                  onChange={(e) => setForm({ ...form, warehouse_location: e.target.value })}
                  placeholder="คลังหลัก / ชั้น A1"
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                />
              )}
            </div>

            <div className="lg:col-span-5">
              <PartnerPicker
                apiBase="/api/sale/partners"
                selectedPartnerId={form.sale_partner_id || ''}
                textValue={form.vendor_name}
                onTextChange={(v) => {
                  if (form.purchase_doc_id && v !== form.vendor_name) {
                    notify?.('เอกสารนี้ผูกผู้ขายตาม PO อยู่ (หากต้องการเปลี่ยนผู้ขาย กรุณายกเลิกการเลือก PO ด้านบนก่อน)', 'error');
                    return;
                  }
                  setForm((p) => ({ ...p, vendor_name: v }));
                }}
                onSelectPartner={(p) => {
                  if (form.purchase_doc_id && p && p.name !== form.vendor_name) {
                    notify?.('ไม่สามารถเปลี่ยนผู้ขายให้ขัดกับ PO ที่อ้างอิงได้', 'error');
                    return;
                  }
                  setForm((prev) => ({
                    ...prev,
                    partner_id: '',
                    sale_partner_id: p ? String(p.id) : '',
                    vendor_name: p ? p.name : prev.vendor_name
                  }));
                }}
                label={form.purchase_doc_id ? 'ผู้ขาย / ซัพพลายเออร์ (อ้างอิงตาม PO)' : 'ผู้ขาย / ซัพพลายเออร์'}
                compact
              />
            </div>
            <div className="lg:col-span-4 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">ผูกสัญญา</label>
                <select
                  value={form.contract_id}
                  onChange={(e) => setForm({ ...form, contract_id: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">— ไม่ระบุ —</option>
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>{c.contract_no}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">ผูกโครงการ</label>
                <select
                  value={form.project_id}
                  onChange={(e) => setForm({ ...form, project_id: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">— ไม่ระบุ —</option>
                  {projects.map((pr) => (
                    <option key={pr.id} value={pr.id}>{pr.project_code} - {pr.project_name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="lg:col-span-3 flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={form.update_avg_cost}
                  onChange={(e) => setForm({ ...form, update_avg_cost: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600"
                />
                อัปเดตทุนเฉลี่ยถ่วงน้ำหนักอัตโนมัติ
              </label>
            </div>
          </div>

          <div className="flex-1 min-h-[140px] flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="shrink-0 px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>รายการสินค้าที่รับเข้าคลัง ({items.length})</span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Barcode className="w-3.5 h-3.5 text-violet-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleBarcodeScan(barcodeInput);
                      }
                    }}
                    placeholder="ยิงบาร์โค้ดรับเข้า (Enter)"
                    className="w-48 pl-8 pr-2.5 py-1 text-xs font-mono font-normal rounded-lg border border-violet-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setItems((p) => [...p, makeEmptyGrRow(form.warehouse_id, form.warehouse_location)])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> เพิ่มแถว
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-2.5 w-8 text-center">#</th>
                    <th className="py-2 px-2.5 min-w-[220px]">สินค้า (คลังกลาง)</th>
                    <th className="py-2 px-2 min-w-[130px]">คลัง</th>
                    <th className="py-2 px-2 w-20 text-right">สั่งซื้อ/ค้าง</th>
                    <th className="py-2 px-2 w-22 text-right">รับเข้า *</th>
                    <th className="py-2 px-2 w-18">หน่วย</th>
                    <th className="py-2 px-2 w-24 text-right">ทุน/หน่วย</th>
                    <th className="py-2 px-2 min-w-[170px]">Serial Numbers (คั่นด้วย , หรือขึ้นบรรทัด)</th>
                    <th className="py-2 px-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <tr key={idx} className="align-top">
                      <td className="py-2 px-2.5 text-center text-slate-400">{idx + 1}</td>
                      <td className="py-2 px-2.5 space-y-1">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={it.item_name}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))}
                            placeholder="ชื่อสินค้า..."
                            className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-300"
                            required
                          />
                          <select
                            value={it.product_id || ''}
                            onChange={(e) => {
                              const pr = products.find((p) => String(p.id) === e.target.value);
                              if (pr) {
                                setItems((p) =>
                                  p.map((x, i) =>
                                    i === idx
                                      ? {
                                          ...x,
                                          product_id: String(pr.id),
                                          sku: pr.sku || pr.product_code || '',
                                          item_name: pr.name,
                                          unit: pr.unit || 'เครื่อง',
                                          track_serial: Boolean(pr.track_serial),
                                          unit_cost: Number(x.unit_cost) > 0 ? x.unit_cost : String(pr.last_cost_price || pr.cost_price || 0),
                                          warehouse_location: pr.warehouse_location || x.warehouse_location
                                        }
                                      : x
                                  )
                                );
                              }
                            }}
                            className="px-2 py-1 text-[11px] rounded-lg border border-violet-200 bg-violet-50 text-violet-700 max-w-[130px]"
                          >
                            <option value="">— ผูกสินค้าคลังกลาง —</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>{p.product_code || p.sku}{p.sku && p.sku !== p.product_code ? ` (${p.sku})` : ''} - {p.name}</option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <select
                          value={it.warehouse_id || form.warehouse_id || ''}
                          onChange={(e) => {
                            const wh = warehouses.find((w) => String(w.id) === e.target.value);
                            setItems((p) =>
                              p.map((x, i) =>
                                i === idx ? { ...x, warehouse_id: e.target.value, warehouse_location: wh?.name || x.warehouse_location } : x
                              )
                            );
                          }}
                          className="w-full px-2 py-1 text-[11px] rounded-lg border border-slate-300 bg-white"
                        >
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-500 pt-2">
                        {Number(it.qty_ordered) > 0 ? (
                          <div>
                            <div>{it.qty_ordered}</div>
                            {it.po_item_id && <div className="text-[10px] text-indigo-600">ค้าง {it.remaining_qty}</div>}
                          </div>
                        ) : '—'}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max={it.po_item_id && Number(it.remaining_qty) > 0 ? Number(it.remaining_qty) : undefined}
                          value={it.qty_received}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, qty_received: e.target.value } : x)))}
                          className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums font-bold text-emerald-700 rounded-lg border border-emerald-300"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={it.unit}
                          readOnly={Boolean(it.po_item_id)}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))}
                          className={`w-full px-2 py-1 text-xs rounded-lg border border-slate-300 ${it.po_item_id ? 'bg-slate-100 text-slate-600' : ''}`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.unit_cost}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, unit_cost: e.target.value } : x)))}
                          className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <textarea
                          rows={1}
                          value={it.serial_numbers}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, serial_numbers: e.target.value } : x)))}
                          placeholder="SN001, SN002..."
                          className="w-full px-2 py-1 text-[11px] font-mono rounded-lg border border-slate-200"
                        />
                      </td>
                      <td className="py-2 px-2 text-center pt-2">
                        {items.length > 1 && (
                          <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 p-1 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </div>

          <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-4">
              <span>จำนวนรับรวม: <strong className="font-mono tabular-nums text-emerald-700">{summary.totalQty} หน่วย</strong></span>
              <span>มูลค่ารับเข้า: <strong className="font-mono tabular-nums text-slate-900">฿{formatCurrency(summary.totalCost)}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">ยกเลิก</button>
              <button type="submit" disabled={saving} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'กำลังบันทึกรับเข้า...' : 'ยืนยันรับสินค้าเข้าคลัง'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
