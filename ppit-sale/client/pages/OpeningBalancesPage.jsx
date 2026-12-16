import React, { useEffect, useState } from 'react';
import { BookOpen, Package, Save } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PaginationBar, { usePageSize } from '../../../client/src/components/PaginationBar';

export default function OpeningBalancesPage({ currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const [tab, setTab] = useState('stock'); // 'stock' | 'coa'
  const [openingDate, setOpeningDate] = useState(() => `${new Date().getFullYear() + 1}-01-01`);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedWh, setSelectedWh] = useState('');
  const [products, setProducts] = useState([]);
  const [stockQtyMap, setStockQtyMap] = useState({});
  const [accounts, setAccounts] = useState([]);
  const [coaLines, setCoaLines] = useState([
    { account_code: '11120', description: 'ยอดยกมาเงินฝากธนาคาร', debit: '', credit: '' },
    { account_code: '31000', description: 'ยอดยกมาทุนเรือนหุ้น', debit: '', credit: '' }
  ]);
  const [saving, setSaving] = useState(false);
  const [stockPage, setStockPage] = useState(1);
  const [stockPageSize, setStockPageSize] = usePageSize('opening_stock', 20);

  useEffect(() => {
    Promise.all([
      apiRequest('/api/warehouses'),
      apiRequest('/api/products?active=1'),
      apiRequest('/api/accounting/accounts')
    ])
      .then(([wRes, pRes, aRes]) => {
        const whs = wRes.data || [];
        setWarehouses(whs);
        if (whs.length > 0) setSelectedWh(String(whs[0].id));
        setProducts((pRes.data || []).filter((p) => p.track_stock !== 0 && p.item_type !== 'service'));
        setAccounts((aRes.data || []).filter((a) => !a.is_control && a.is_active));
      })
      .catch((err) => notify?.(err.message, 'error'));
  }, [notify]);

  const totalDr = coaLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCr = coaLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

  async function handleSaveStockOpening(e) {
    e.preventDefault();
    const items = Object.entries(stockQtyMap)
      .filter(([, v]) => v !== '' && Number(v) >= 0)
      .map(([pid, qty]) => ({ product_id: Number(pid), qty: Number(qty) }));
    if (!selectedWh || items.length === 0) {
      notify?.('กรุณาเลือกคลังสินค้าและกรอกจำนวนสินค้ายกมาอย่างน้อย 1 รายการ', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/opening-balances/stock', {
        method: 'POST',
        body: { warehouse_id: Number(selectedWh), opening_date: openingDate, items }
      });
      notify?.(`บันทึกยอดยกมาสินค้า ${items.length} รายการเรียบร้อยแล้ว`);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCoaOpening(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/opening-balances/coa', {
        method: 'POST',
        body: { opening_date: openingDate, description: `ยอดยกมาต้นปีบัญชี (${openingDate})`, lines: coaLines }
      });
      notify?.('บันทึกใบสำคัญยอดยกมาผังบัญชี (JV) เรียบร้อยแล้ว');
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
            <BookOpen className="w-5 h-5 text-emerald-600" />
            ตั้งยอดยกมาต้นปีบัญชี (Opening Balances)
          </h1>
          <p className="text-xs text-slate-500">
            กำหนดยอดยกมาสต็อกสินค้ารายคลัง/สาขา และยอดยกมางบทดลอง (ผังบัญชี) ณ วันเปิดปีบัญชีใหม่
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">วันที่เปิดปีบัญชี:</span>
          <ThaiDateInput value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>

      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
            <button type="button" onClick={() => setTab('stock')} className={`px-3 py-1 rounded-lg cursor-pointer ${tab === 'stock' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}>
              1. ยอดยกมาสินค้าคงเหลือ (รายคลัง)
            </button>
            <button type="button" onClick={() => setTab('coa')} className={`px-3 py-1 rounded-lg cursor-pointer ${tab === 'coa' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}>
              2. ยอดยกมาผังบัญชี (TB ต้นปี)
            </button>
          </div>
          {tab === 'stock' && (
            <select value={selectedWh} onChange={(e) => setSelectedWh(e.target.value)} className="px-2.5 py-1 text-xs rounded-xl border border-slate-200 bg-white">
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} - {w.name}</option>)}
            </select>
          )}
        </div>

        <div className="table-fit-hd p-4 overflow-y-auto!">
          {tab === 'stock' ? (
            <form onSubmit={handleSaveStockOpening} className="space-y-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-3 w-28">รหัสสินค้า</th>
                    <th className="py-2 px-3">ชื่อสินค้า</th>
                    <th className="py-2 px-3 w-20">หน่วย</th>
                    <th className="py-2 px-3 text-right w-36">จำนวนยกมาในคลังนี้</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(() => {
                    const totalPages = Math.max(1, Math.ceil(products.length / stockPageSize));
                    const safePage = Math.min(Math.max(1, stockPage), totalPages);
                    return products.slice((safePage - 1) * stockPageSize, safePage * stockPageSize);
                  })().map((p) => (
                    <tr key={p.id}>
                      <td className="py-1.5 px-3 font-mono text-indigo-700">{p.product_code || p.sku}</td>
                      <td className="py-1.5 px-3 font-medium text-slate-900 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-slate-400" /> {p.name}
                      </td>
                      <td className="py-1.5 px-3 text-slate-500">{p.unit}</td>
                      <td className="py-1.5 px-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="ไม่เปลี่ยน"
                          value={stockQtyMap[p.id] ?? ''}
                          onChange={(e) => setStockQtyMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-300 text-right font-mono tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <PaginationBar
                totalItems={products.length}
                currentPage={stockPage}
                pageSize={stockPageSize}
                onPageChange={setStockPage}
                onPageSizeChange={setStockPageSize}
                compact
              />
              {canWrite && (
                <div className="flex justify-end">
                  <button type="submit" disabled={saving} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                    <Save className="w-3.5 h-3.5" /> บันทึกยอดยกมาคลังสินค้า
                  </button>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleSaveCoaOpening} className="space-y-3">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-3 w-72">รหัสบัญชี</th>
                    <th className="py-2 px-3">คำอธิบาย</th>
                    <th className="py-2 px-3 text-right w-36">เดบิต (Dr)</th>
                    <th className="py-2 px-3 text-right w-36">เครดิต (Cr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {coaLines.map((l, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-3">
                        <select
                          value={l.account_code}
                          onChange={(e) => setCoaLines((prev) => prev.map((r, i) => (i === idx ? { ...r, account_code: e.target.value } : r)))}
                          className="w-full px-2 py-1 rounded-lg border border-slate-300"
                        >
                          <option value="">— เลือกบัญชี —</option>
                          {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} - {a.name}</option>)}
                        </select>
                      </td>
                      <td className="py-1.5 px-3">
                        <input type="text" value={l.description} onChange={(e) => setCoaLines((prev) => prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))} className="w-full px-2 py-1 rounded-lg border border-slate-300" />
                      </td>
                      <td className="py-1.5 px-3">
                        <input type="number" min="0" step="0.01" value={l.debit} onChange={(e) => setCoaLines((prev) => prev.map((r, i) => (i === idx ? { ...r, debit: e.target.value, credit: e.target.value ? '' : r.credit } : r)))} className="w-full px-2 py-1 rounded-lg border border-slate-300 text-right font-mono tabular-nums" />
                      </td>
                      <td className="py-1.5 px-3">
                        <input type="number" min="0" step="0.01" value={l.credit} onChange={(e) => setCoaLines((prev) => prev.map((r, i) => (i === idx ? { ...r, credit: e.target.value, debit: e.target.value ? '' : r.debit } : r)))} className="w-full px-2 py-1 rounded-lg border border-slate-300 text-right font-mono tabular-nums" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button type="button" onClick={() => setCoaLines((prev) => [...prev, { account_code: '', description: 'ยอดยกมาต้นปี', debit: '', credit: '' }])} className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer">
                  + เพิ่มบรรทัดบัญชี
                </button>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span>รวม Dr: <strong>฿{formatCurrency(totalDr)}</strong></span>
                  <span>รวม Cr: <strong>฿{formatCurrency(totalCr)}</strong></span>
                  {canWrite && (
                    <button type="submit" disabled={saving || Math.abs(totalDr - totalCr) > 0.01 || totalDr <= 0} className="btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40">
                      <Save className="w-3.5 h-3.5" /> บันทึกยอดยกมาผังบัญชี
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
