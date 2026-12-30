import React, { useEffect, useState } from 'react';
import { X, ArrowUpRight, Plus, Trash2, Barcode, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { fetchCentralProducts, notifyCentralUpdate } from '../../../client/src/utils/centralData';

export default function StockIssueModal({ mode = 'OUT', initialProduct = null, onClose, onSaved, notify }) {
  const isAdjust = mode === 'ADJUST';
  const [products, setProducts] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [projectId, setProjectId] = useState('');
  const [contractId, setContractId] = useState('');
  const [refDocNo, setRefDocNo] = useState('');
  const [notes, setNotes] = useState(isAdjust ? 'ตรวจนับ/ปรับยอดสต๊อคประจำวัน' : 'เบิกจ่ายอุปกรณ์ติดตั้งโครงการ');
  const [saving, setSaving] = useState(false);

  const [rows, setRows] = useState(() =>
    initialProduct
      ? [
          {
            product_id: String(initialProduct.id),
            sku: initialProduct.sku || initialProduct.product_code || '',
            name: initialProduct.name || '',
            current_qty: Number(initialProduct.stock_qty || 0),
            qty: isAdjust ? String(initialProduct.stock_qty ?? 0) : '1',
            unit: initialProduct.unit || 'หน่วย',
            serial_nos: ''
          }
        ]
      : [{ product_id: '', sku: '', name: '', current_qty: 0, qty: isAdjust ? '0' : '1', unit: 'หน่วย', serial_nos: '' }]
  );

  useEffect(() => {
    fetchCentralProducts({ activeOnly: true }).then((list) => setProducts(list.filter((p) => p.item_type !== 'service'))).catch(() => {});
    apiRequest('/api/sale/contract-references').then((r) => setContracts(r.data || [])).catch(() => {});
    apiRequest('/api/projects').then((r) => setProjects(r.data || [])).catch(() => {});
  }, []);

  async function handleBarcodeScan(raw) {
    const code = String(raw || '').trim();
    if (!code) return;
    setBarcodeInput('');
    const lower = code.toLowerCase();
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
    if (!pr) return notify?.(`ไม่พบสินค้าบาร์โค้ด "${code}"`, 'error');

    const idx = rows.findIndex((r) => String(r.product_id) === String(pr.id));
    if (idx >= 0 && !isAdjust) {
      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: String((Number(r.qty) || 0) + 1) } : r)));
      notify?.(`เพิ่มจำนวนเบิก ${pr.name} (+1)`);
      return;
    }
    const newRow = {
      product_id: String(pr.id),
      sku: pr.sku || pr.product_code,
      name: pr.name,
      current_qty: Number(pr.stock_qty || 0),
      qty: isAdjust ? String(pr.stock_qty ?? 0) : '1',
      unit: pr.unit || 'หน่วย',
      serial_nos: ''
    };
    if (rows.length === 1 && !rows[0].product_id) setRows([newRow]);
    else setRows((prev) => [...prev, newRow]);
    notify?.(`เพิ่มรายการ ${pr.name}`);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const valid = rows.filter((r) => r.product_id && (isAdjust ? Number(r.qty) >= 0 : Number(r.qty) > 0));
    if (valid.length === 0) return notify?.('กรุณาเลือกสินค้าและระบุจำนวนให้ถูกต้อง', 'error');

    setSaving(true);
    try {
      const res = await apiRequest('/api/inventory/issue', {
        method: 'POST',
        body: {
          movement_type: isAdjust ? 'ADJUST' : 'OUT',
          project_id: projectId ? parseInt(projectId, 10) : null,
          contract_id: contractId || null,
          ref_doc_no: refDocNo,
          notes,
          items: valid.map((r) => ({
            product_id: parseInt(r.product_id, 10),
            qty: Number(r.qty) || 0,
            serial_nos: r.serial_nos
          }))
        }
      });
      notify?.(`${isAdjust ? 'ปรับยอดสต๊อค' : 'บันทึกเบิกสินค้าออกคลัง'} (${res.ref_doc_no}) เรียบร้อยแล้ว`);
      notifyCentralUpdate('PRODUCTS');
      onSaved?.(res);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label={isAdjust ? 'ปรับยอดสต๊อค' : 'เบิกสินค้าออกคลัง'}>
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-lg animate-modal-in">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-white ${isAdjust ? 'bg-amber-600' : 'bg-rose-600'}`}>
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isAdjust ? 'ตรวจนับ / ปรับยอดสต๊อคคงเหลือ (Adjust)' : 'เบิกสินค้า / จ่ายออกคลัง (Stock Issue OUT)'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isAdjust ? 'ระบุจำนวนที่นับได้จริงเพื่อปรับยอดในคลังให้ตรงกัน' : 'ตัดสต๊อคสินค้าหลายรายการพร้อมระบุสัญญาและ Serial Number'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden text-xs">
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 lg:overflow-hidden">
          <div className="shrink-0 grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">เลขที่ใบเบิก / เอกสารอ้างอิง</label>
              <input
                type="text"
                value={refDocNo}
                onChange={(e) => setRefDocNo(e.target.value)}
                placeholder="เว้นว่างเพื่อสร้างเลขอัตโนมัติ"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-indigo-700 mb-1">ตัดสต๊อคเข้าโครงการ (Project)</label>
              <select
                value={projectId}
                onChange={(e) => {
                  const pid = e.target.value;
                  setProjectId(pid);
                  const proj = projects.find((p) => String(p.id) === pid);
                  if (proj?.registry_contract_id) setContractId(String(proj.registry_contract_id));
                }}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">— ไม่ระบุโครงการ —</option>
                {projects.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.project_code} — {pr.project_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">สัญญา (ถ้ามี)</label>
              <select
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">— ไม่ระบุสัญญา —</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>{c.contract_no} ({c.agency})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">หมายเหตุ / เหตุผล</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div className="flex-1 min-h-[140px] flex flex-col border border-slate-200 rounded-xl overflow-hidden">
            <div className="shrink-0 px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>รายการสินค้า ({rows.length})</span>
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
                    placeholder="ยิงบาร์โค้ด (Enter)"
                    className="w-44 pl-8 pr-2.5 py-1 text-xs font-mono font-normal rounded-lg border border-violet-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setRows((p) => [...p, { product_id: '', sku: '', name: '', current_qty: 0, qty: isAdjust ? '0' : '1', unit: 'หน่วย', serial_nos: '' }])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-300 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> เพิ่มแถว
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">สินค้า</th>
                  <th className="py-2 px-2 w-24 text-right">คงเหลือเดิม</th>
                  <th className="py-2 px-2 w-28 text-right">{isAdjust ? 'ยอดใหม่จริง' : 'จำนวนเบิกออก'}</th>
                  {!isAdjust && <th className="py-2 px-2 w-48">Serial Numbers (ถ้ามี)</th>}
                  <th className="py-2 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3">
                      <select
                        value={r.product_id}
                        onChange={(e) => {
                          const pr = products.find((p) => String(p.id) === e.target.value);
                          setRows((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? pr
                                  ? { ...x, product_id: String(pr.id), sku: pr.sku || pr.product_code, name: pr.name, current_qty: Number(pr.stock_qty || 0), qty: isAdjust ? String(pr.stock_qty ?? 0) : '1', unit: pr.unit || 'หน่วย' }
                                  : { ...x, product_id: '', sku: '', name: '', current_qty: 0 }
                                : x
                            )
                          );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        required
                      >
                        <option value="">— เลือกสินค้า —</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.product_code || p.sku}{p.sku && p.sku !== p.product_code ? ` / ${p.sku}` : ''}] {p.name} (เหลือ {p.stock_qty} {p.unit})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-500">
                      {r.current_qty} {r.unit}
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min={isAdjust ? '0' : '0.01'}
                        value={r.qty}
                        onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))}
                        className="w-full px-2 py-1 text-right font-mono tabular-nums font-bold rounded-lg border border-slate-300"
                      />
                    </td>
                    {!isAdjust && (
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={r.serial_nos}
                          onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, serial_nos: e.target.value } : x)))}
                          placeholder="SN001, SN002"
                          className="w-full px-2 py-1 font-mono rounded-lg border border-slate-200"
                        />
                      </td>
                    )}
                    <td className="py-2 px-2 text-center">
                      {rows.length > 1 && (
                        <button type="button" onClick={() => setRows((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 p-1 cursor-pointer">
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

          <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 text-xs">
            <button type="button" onClick={onClose} className="btn-secondary">ยกเลิก</button>
            <button type="submit" disabled={saving} className={`btn-primary ${isAdjust ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'}`}>
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'กำลังบันทึก...' : isAdjust ? 'บันทึกปรับยอดสต๊อค' : 'ยืนยันเบิกสินค้าออก'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
