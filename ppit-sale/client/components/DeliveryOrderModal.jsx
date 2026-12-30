import React, { useEffect, useMemo, useState } from 'react';
import { X, Truck, Plus, Trash2, Barcode, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency } from '../../../client/src/utils/format';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PartnerPicker, { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { fetchCentralProducts, notifyCentralUpdate } from '../../../client/src/utils/centralData';

function makeEmptyDoRow() {
  return {
    product_id: '',
    sku: '',
    item_name: '',
    qty_ordered: '1',
    qty_delivered: '1',
    unit: 'เครื่อง',
    unit_cost: '0',
    serial_numbers: ''
  };
}

export default function DeliveryOrderModal({ initialSaleDoc = null, onClose, onSaved, notify }) {
  const today = new Date().toISOString().slice(0, 10);
  const [saleDocs, setSaleDocs] = useState([]);
  const [products, setProducts] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [inStockSerials, setInStockSerials] = useState([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    do_number: '',
    do_date: today,
    sale_doc_id: initialSaleDoc?.id ? String(initialSaleDoc.id) : '',
    partner_id: initialSaleDoc?.partner_id ? String(initialSaleDoc.partner_id) : '',
    sale_partner_id: initialSaleDoc?.sale_partner_id ? String(initialSaleDoc.sale_partner_id) : '',
    customer_name: initialSaleDoc?.customer_name || '',
    customer_address: initialSaleDoc?.customer_address || '',
    customer_contact: initialSaleDoc?.customer_contact || '',
    customer_phone: initialSaleDoc?.customer_phone || '',
    contract_id: initialSaleDoc?.contract_id ? String(initialSaleDoc.contract_id) : '',
    delivered_by: '',
    receiver_name: initialSaleDoc?.customer_contact || '',
    tracking_no: '',
    start_warranty_on_delivery: true,
    notes: initialSaleDoc?.doc_number ? `ส่งมอบตาม ${initialSaleDoc.doc_number}` : ''
  });

  const [items, setItems] = useState(() => {
    if (Array.isArray(initialSaleDoc?.items) && initialSaleDoc.items.length > 0) {
      return initialSaleDoc.items.map((it) => ({
        product_id: it.product_id ? String(it.product_id) : '',
        sku: it.sku || '',
        item_name: it.item_name || '',
        qty_ordered: String(it.qty || 1),
        qty_delivered: String(it.qty || 1),
        unit: it.unit || 'หน่วย',
        unit_cost: String(it.cost_unit || 0),
        serial_numbers: ''
      }));
    }
    return [makeEmptyDoRow()];
  });

  useEffect(() => {
    apiRequest(`/api/inventory/next-do-number?do_date=${today}`)
      .then((r) => r?.do_number && setForm((p) => ({ ...p, do_number: p.do_number || r.do_number })))
      .catch(() => {});
    apiRequest('/api/sale/documents?limit=150')
      .then((r) => setSaleDocs((r.data || []).filter((d) => ['QT', 'BL', 'IV', 'TX'].includes(d.doc_type) && d.status !== 'ยกเลิก')))
      .catch(() => {});
    fetchCentralProducts({ activeOnly: true }).then(setProducts).catch(() => {});
    apiRequest('/api/sale/contract-references').then((r) => setContracts(r.data || [])).catch(() => {});
    apiRequest('/api/inventory/serials?status=in_stock').then((r) => setInStockSerials(r.data || [])).catch(() => {});

    if (initialSaleDoc?.id && !Array.isArray(initialSaleDoc.items)) {
      apiRequest(`/api/sale/documents/${initialSaleDoc.id}`)
        .then((res) => {
          const d = res?.data;
          if (d?.items?.length) {
            setItems(
              d.items.map((it) => ({
                product_id: it.product_id ? String(it.product_id) : '',
                sku: it.sku || '',
                item_name: it.item_name || '',
                qty_ordered: String(it.qty || 1),
                qty_delivered: String(it.qty || 1),
                unit: it.unit || 'หน่วย',
                unit_cost: String(it.cost_unit || 0),
                serial_numbers: ''
              }))
            );
          }
        })
        .catch(() => {});
    }
  }, [initialSaleDoc?.id]);

  async function handleSelectSaleDoc(saleId) {
    setForm((p) => ({ ...p, sale_doc_id: saleId }));
    if (!saleId) return;
    try {
      const res = await apiRequest(`/api/sale/documents/${saleId}`);
      const d = res?.data;
      if (!d) return;
      setForm((prev) => ({
        ...prev,
        sale_doc_id: String(d.id),
        partner_id: d.partner_id ? String(d.partner_id) : '',
        sale_partner_id: d.sale_partner_id ? String(d.sale_partner_id) : '',
        customer_name: d.customer_name || '',
        customer_address: d.customer_address || '',
        customer_contact: d.customer_contact || '',
        customer_phone: d.customer_phone || '',
        contract_id: d.contract_id ? String(d.contract_id) : '',
        receiver_name: d.customer_contact || '',
        notes: prev.notes || `ส่งมอบตาม ${d.doc_number}`
      }));
      if (Array.isArray(d.items) && d.items.length > 0) {
        setItems(
          d.items.map((it) => ({
            product_id: it.product_id ? String(it.product_id) : '',
            sku: it.sku || '',
            item_name: it.item_name || '',
            qty_ordered: String(it.qty || 1),
            qty_delivered: String(it.qty || 1),
            unit: it.unit || 'หน่วย',
            unit_cost: String(it.cost_unit || 0),
            serial_numbers: ''
          }))
        );
      }
    } catch {}
  }

  async function handleBarcodeScan(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    setBarcodeInput('');
    const lower = code.toLowerCase();

    // Also allow scanning a Serial Number directly!
    const matchedSn = inStockSerials.find((s) => String(s.serial_no || '').trim().toLowerCase() === lower);
    if (matchedSn) {
      const targetIdx = items.findIndex((it) => String(it.product_id) === String(matchedSn.product_id));
      if (targetIdx >= 0) {
        setItems((prev) =>
          prev.map((it, i) => {
            if (i !== targetIdx) return it;
            const list = String(it.serial_numbers || '').split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
            if (!list.includes(matchedSn.serial_no)) list.push(matchedSn.serial_no);
            return { ...it, serial_numbers: list.join('\n'), qty_delivered: String(Math.max(Number(it.qty_delivered) || 0, list.length)) };
          })
        );
        notify?.(`เพิ่ม S/N ${matchedSn.serial_no} (${matchedSn.product_name})`);
        return;
      }
    }

    let pr =
      products.find((p) => String(p.barcode || '').trim().toLowerCase() === lower) ||
      products.find((p) => String(p.sku || '').trim().toLowerCase() === lower) ||
      products.find((p) => String(p.product_code || '').trim().toLowerCase() === lower);
    if (!pr) {
      try {
        const res = await apiRequest(`/api/products/by-barcode/${encodeURIComponent(code)}`);
        pr = res?.data || null;
      } catch {
        pr = null;
      }
    }
    if (!pr) return notify?.(`ไม่พบสินค้าหรือ S/N "${code}"`, 'error');

    const idx = items.findIndex((it) => String(it.product_id) === String(pr.id));
    if (idx >= 0) {
      setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, qty_delivered: String((Number(it.qty_delivered) || 0) + 1) } : it)));
      notify?.(`เพิ่มจำนวนส่ง ${pr.name} (+1)`);
      return;
    }
    const newRow = {
      ...makeEmptyDoRow(),
      product_id: String(pr.id),
      sku: pr.sku || pr.product_code || '',
      item_name: pr.name || '',
      unit: pr.unit || 'เครื่อง',
      unit_cost: String(pr.cost_price || 0)
    };
    if (items.length === 1 && !items[0].item_name.trim()) setItems([newRow]);
    else setItems((p) => [...p, newRow]);
    notify?.(`เพิ่มรายการส่ง ${pr.name}`);
  }

  function appendSerialChip(idx, serialNo) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const list = String(it.serial_numbers || '').split(/[\r\n,;]+/).map((s) => s.trim()).filter(Boolean);
        if (list.includes(serialNo)) {
          return { ...it, serial_numbers: list.filter((s) => s !== serialNo).join('\n') };
        }
        list.push(serialNo);
        return { ...it, serial_numbers: list.join('\n') };
      })
    );
  }

  const totalQty = useMemo(() => items.reduce((s, it) => s + (Number(it.qty_delivered) || 0), 0), [items]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.customer_name.trim()) return notify?.('กรุณาระบุชื่อลูกค้า / ผู้รับสินค้า', 'error');
    const valid = items.filter((it) => it.item_name.trim() && Number(it.qty_delivered) > 0);
    if (valid.length === 0) return notify?.('กรุณาระบุรายการสินค้าและจำนวนที่ส่งมอบมากกว่า 0', 'error');

    setSaving(true);
    try {
      const res = await apiRequest('/api/inventory/deliveries', {
        method: 'POST',
        body: {
          ...form,
          sale_doc_id: form.sale_doc_id || null,
          partner_id: form.partner_id || null,
          sale_partner_id: form.sale_partner_id || null,
          contract_id: form.contract_id || null,
          items: valid.map((it) => ({
            ...it,
            product_id: it.product_id ? parseInt(it.product_id, 10) : null,
            qty_ordered: Number(it.qty_ordered) || Number(it.qty_delivered) || 0,
            qty_delivered: Number(it.qty_delivered) || 0,
            unit_cost: Number(it.unit_cost) || 0
          }))
        }
      });
      notify?.(`บันทึกใบส่งสินค้า ${res.data.do_number} พร้อมตัดสต๊อคและลงต้นทุนขาย (COGS) เรียบร้อย`);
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
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ใบส่งสินค้า (Delivery Order)">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-xl animate-modal-in">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-sky-50/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">ออกใบส่งสินค้า (Delivery Order — DO)</h2>
              <p className="hidden sm:block text-[11px] text-slate-500 truncate">ตัดสต๊อคอัตโนมัติ ผูก Serial Number เริ่มนับประกันลูกค้า และลงบัญชีต้นทุนขาย (COGS Dr 5101 / Cr 1140)</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn-icon text-slate-400 hover:text-slate-700 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 lg:overflow-hidden">
          <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200">
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-semibold text-indigo-700 mb-1">อ้างอิงเอกสารขาย (QT / BL / IV / TX)</label>
              <select
                value={form.sale_doc_id}
                onChange={(e) => handleSelectSaleDoc(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-indigo-200 bg-white font-medium"
              >
                <option value="">— ออกใบส่งสินค้าอิสระ —</option>
                {saleDocs.map((sd) => (
                  <option key={sd.id} value={sd.id}>
                    {sd.doc_number} — {sd.customer_name} (฿{formatCurrency(sd.grand_total)})
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">เลขที่ใบส่งของ (DO)</label>
              <input
                type="text"
                value={form.do_number}
                onChange={(e) => setForm({ ...form, do_number: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">วันที่ส่งมอบ</label>
              <ThaiDateInput
                value={form.do_date}
                onChange={(e) => setForm({ ...form, do_date: e.target.value })}
                className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                required
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">เลขพัสดุ / ขนส่ง</label>
              <input
                type="text"
                value={form.tracking_no}
                onChange={(e) => setForm({ ...form, tracking_no: e.target.value })}
                placeholder="Tracking / ทะเบียนรถ"
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">ผู้รับสินค้าหน้างาน</label>
              <input
                type="text"
                value={form.receiver_name}
                onChange={(e) => setForm({ ...form, receiver_name: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
              />
            </div>

            <div className="lg:col-span-6">
              <PartnerPicker
                scope="sale"
                selectedPartnerId={form.sale_partner_id || ''}
                textValue={form.customer_name}
                onTextChange={(v) => setForm((p) => ({ ...p, customer_name: v }))}
                onSelectPartner={(p) =>
                  setForm((prev) => ({
                    ...prev,
                    partner_id: '',
                    sale_partner_id: p ? String(p.id) : '',
                    customer_name: p ? p.name : prev.customer_name,
                    customer_address: p ? buildPartnerFullAddress(p, false) : prev.customer_address,
                    customer_contact: p ? p.contact_name || '' : prev.customer_contact,
                    customer_phone: p ? p.contact_phone || p.phone || '' : prev.customer_phone
                  }))
                }
                label="ลูกค้า / หน่วยงานผู้รับ"
                required
                compact
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">ผูกสัญญา / โครงการ</label>
              <select
                value={form.contract_id}
                onChange={(e) => setForm({ ...form, contract_id: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
              >
                <option value="">— ไม่ระบุสัญญา —</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>{c.contract_no} ({c.agency})</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-3 flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={form.start_warranty_on_delivery}
                  onChange={(e) => setForm({ ...form, start_warranty_on_delivery: e.target.checked })}
                  className="rounded border-slate-300 text-sky-600"
                />
                เริ่มนับประกันจากวันส่งมอบ (DO)
              </label>
            </div>
          </div>

          <div className="flex-1 min-h-[140px] flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="shrink-0 px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>รายการสินค้าที่ส่งมอบ ({items.length})</span>
              <div className="flex items-center gap-2">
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
                    placeholder="ยิงบาร์โค้ด หรือ S/N (Enter)"
                    className="w-52 pl-8 pr-2.5 py-1 text-xs font-mono font-normal rounded-lg border border-violet-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setItems((p) => [...p, makeEmptyDoRow()])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 cursor-pointer"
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
                    <th className="py-2 px-2.5 min-w-[240px]">สินค้า (คลังกลาง)</th>
                    <th className="py-2 px-2 w-22 text-right">ส่งมอบ *</th>
                    <th className="py-2 px-2 w-18">หน่วย</th>
                    <th className="py-2 px-2 min-w-[220px]">Serial Numbers (เลือกจากคลังหรือสแกน)</th>
                    <th className="py-2 px-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => {
                    const availableSn = inStockSerials.filter((s) => String(s.product_id) === String(it.product_id));
                    const pickedSn = new Set(String(it.serial_numbers || '').split(/[\r\n,;]+/).map((x) => x.trim()).filter(Boolean));
                    return (
                      <tr key={idx} className="align-top">
                        <td className="py-2 px-2.5 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-2.5">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={it.item_name}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))}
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
                                        ? { ...x, product_id: String(pr.id), sku: pr.sku || pr.product_code || '', item_name: pr.name, unit: pr.unit || 'เครื่อง', unit_cost: String(pr.cost_price || 0) }
                                        : x
                                    )
                                  );
                                }
                              }}
                              className="px-2 py-1 text-[11px] rounded-lg border border-violet-200 bg-violet-50 text-violet-700 max-w-[120px]"
                            >
                              <option value="">เลือกคลัง</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>{p.product_code || p.sku}{p.sku && p.sku !== p.product_code ? ` (${p.sku})` : ''} - {p.name}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={it.qty_delivered}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, qty_delivered: e.target.value } : x)))}
                            className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums font-bold text-sky-700 rounded-lg border border-sky-300"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={it.unit}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))}
                            className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300"
                          />
                        </td>
                        <td className="py-2 px-2 space-y-1">
                          <textarea
                            rows={1}
                            value={it.serial_numbers}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, serial_numbers: e.target.value } : x)))}
                            placeholder="SN001, SN002..."
                            className="w-full px-2 py-1 text-[11px] font-mono rounded-lg border border-slate-200"
                          />
                          {availableSn.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {availableSn.slice(0, 6).map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => appendSerialChip(idx, s.serial_no)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                                    pickedSn.has(s.serial_no)
                                      ? 'bg-sky-600 text-white border-sky-600'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50'
                                  }`}
                                >
                                  {s.serial_no}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-center pt-2">
                          {items.length > 1 && (
                            <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 p-1 cursor-pointer">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          </div>

          <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>จำนวนส่งมอบรวม: <strong className="font-mono tabular-nums text-sky-700">{totalQty} หน่วย</strong></span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">ยกเลิก</button>
              <button type="submit" disabled={saving} className="btn-primary bg-sky-600 hover:bg-sky-700">
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'กำลังบันทึก...' : 'ยืนยันส่งมอบ & ตัดสต๊อค'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
