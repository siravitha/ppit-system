import React, { useEffect, useMemo, useState } from 'react';
import { Barcode, Banknote, Plus, Trash2, Printer, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import SaleDocPrintModal from '../components/SaleDocPrintModal';

export default function QuickPosPage({ currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const [branches, setBranches] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [docType, setDocType] = useState('RC'); // 'RC' | 'TX'
  const [customerName, setCustomerName] = useState('ลูกค้าทั่วไป (ขายหน้าร้าน)');
  const [paymentMethod, setPaymentMethod] = useState('เงินสด');
  const [receivedCash, setReceivedCash] = useState('');
  const [barcode, setBarcode] = useState('');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [printDoc, setPrintDoc] = useState(null);

  useEffect(() => {
    Promise.all([apiRequest('/api/branches'), apiRequest('/api/warehouses'), apiRequest('/api/products?active=1')])
      .then(([bRes, wRes, pRes]) => {
        const bs = bRes.data || [];
        const ws = wRes.data || [];
        setBranches(bs);
        setWarehouses(ws);
        if (bs.length > 0) setBranchId(String(bs[0].id));
        if (ws.length > 0) setWarehouseId(String(ws[0].id));
        setProducts(pRes.data || []);
      })
      .catch((err) => notify?.(err.message, 'error'));
  }, [notify]);

  const branchWarehouses = useMemo(() => {
    if (!branchId) return warehouses;
    const matched = warehouses.filter((w) => String(w.branch_id) === String(branchId));
    return matched.length > 0 ? matched : warehouses;
  }, [warehouses, branchId]);

  useEffect(() => {
    if (branchWarehouses.length > 0 && !branchWarehouses.some((w) => String(w.id) === String(warehouseId))) {
      setWarehouseId(String(branchWarehouses[0].id));
    }
  }, [branchWarehouses, warehouseId]);

  function addProductToCart(p) {
    setCart((prev) => {
      const idx = prev.findIndex((it) => it.product_id === p.id);
      if (idx >= 0) {
        return prev.map((it, i) => (i === idx ? { ...it, qty: it.qty + 1 } : it));
      }
      return [
        ...prev,
        {
          product_id: p.id,
          sku: p.sku || p.product_code || '',
          item_name: p.name,
          unit: p.unit || 'ชิ้น',
          unit_price: Number(p.sale_price || 0),
          qty: 1
        }
      ];
    });
  }

  function handleBarcodeEnter(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = barcode.trim().toLowerCase();
    if (!q) return;
    const found = products.find(
      (p) =>
        String(p.barcode || '').toLowerCase() === q ||
        String(p.sku || '').toLowerCase() === q ||
        String(p.product_code || '').toLowerCase() === q
    );
    if (!found) {
      notify?.(`ไม่พบสินค้า "${barcode}"`, 'error');
      return;
    }
    addProductToCart(found);
    setBarcode('');
  }

  const grandTotal = cart.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unit_price || 0), 0);
  const cashChange = paymentMethod === 'เงินสด' && Number(receivedCash) > grandTotal ? Number(receivedCash) - grandTotal : 0;

  async function handleCheckout() {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await apiRequest('/api/sale/quick-cash-sale', {
        method: 'POST',
        body: {
          doc_type: docType,
          branch_id: branchId ? Number(branchId) : null,
          warehouse_id: warehouseId ? Number(warehouseId) : null,
          customer_name: customerName,
          payment_method: paymentMethod,
          vat_mode: 'inclusive',
          vat_rate: 7,
          items: cart
        }
      });
      notify?.(`ออกบิลขายสด ${res.data.doc_number} เรียบร้อย (฿${formatCurrency(res.data.grand_total)})`);
      setPrintDoc(res.data);
      setCart([]);
      setReceivedCash('');
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const filteredProducts = products
    .filter((p) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return [p.product_code, p.sku, p.barcode, p.name].filter(Boolean).join(' ').toLowerCase().includes(q);
    })
    .slice(0, 30);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Banknote className="w-5 h-5 text-emerald-600" />
            ขายสดหน้าร้าน (Quick POS)
          </h1>
          <p className="text-xs text-slate-500">ยิงบาร์โค้ดขายสดหน้าร้าน ตัดสต็อกตามสาขา/คลัง และลงบัญชีอัตโนมัติใน 1 คลิก</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold">
            {branches.map((b) => <option key={b.id} value={b.id}>สาขา {b.code}: {b.name}</option>)}
          </select>
          <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold">
            {branchWarehouses.map((w) => <option key={w.id} value={w.id}>คลัง: {w.name}</option>)}
          </select>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left: Product Quick Picker */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Barcode className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="สแกนบาร์โค้ด / พิมพ์ SKU แล้วกด Enter..."
                className="w-full min-h-11 sm:min-h-0 pl-9 pr-3 py-2 text-xs font-mono rounded-xl border border-emerald-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อสินค้า..."
              className="w-full sm:w-48 min-h-11 sm:min-h-0 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
            />
          </div>
          <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProductToCart(p)}
                className="min-h-[84px] p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 active:scale-[0.98] text-left transition cursor-pointer flex flex-col justify-between"
              >
                <div className="text-[10px] font-mono text-indigo-700 truncate">{p.product_code || p.sku}</div>
                <div className="text-xs font-semibold text-slate-900 line-clamp-2 mt-0.5">{p.name}</div>
                <div className="flex items-center justify-between mt-1.5 text-xs">
                  <span className="font-mono font-bold text-emerald-700">฿{formatCurrency(p.sale_price)}</span>
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Cart & Checkout */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-sm font-bold text-slate-900">ตะกร้าขายหน้าร้าน ({cart.length} รายการ)</span>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="px-2 py-1 text-xs rounded-lg border border-slate-200 font-semibold">
              <option value="RC">ออกใบเสร็จรับเงิน (RC)</option>
              <option value="TX">ออกใบกำกับภาษี (TX)</option>
            </select>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">สแกนบาร์โค้ดหรือคลิกเลือกสินค้าด้านซ้าย</div>
            ) : (
              cart.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">{it.item_name}</div>
                    <div className="text-[11px] font-mono text-slate-500">฿{formatCurrency(it.unit_price)} / {it.unit}</div>
                  </div>
                  <input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={it.qty}
                    onChange={(e) => setCart((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: Math.max(1, Number(e.target.value) || 1) } : r)))}
                    className="w-16 min-h-10 sm:min-h-0 px-2 py-1 rounded-lg border border-slate-300 text-right font-mono tabular-nums bg-white"
                  />
                  <span className="w-20 text-right font-mono tabular-nums font-bold text-slate-900">
                    ฿{formatCurrency(it.qty * it.unit_price)}
                  </span>
                  <button type="button" onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
            <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="ชื่อลูกค้า" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
            <div className="grid grid-cols-2 gap-2">
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300">
                <option value="เงินสด">เงินสด</option>
                <option value="PromptPay QR">PromptPay QR</option>
                <option value="โอนเงิน">โอนเงิน</option>
                <option value="บัตรเครดิต/เดบิต">บัตรเครดิต/เดบิต</option>
              </select>
              {paymentMethod === 'เงินสด' && (
                <input type="number" inputMode="decimal" placeholder="รับเงินมา (บาท)" value={receivedCash} onChange={(e) => setReceivedCash(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono tabular-nums" />
              )}
            </div>
            <div className="flex justify-between items-center p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="font-bold text-emerald-900">ยอดรวมสุทธิ (รวม VAT)</span>
              <span className="text-lg font-bold font-mono text-emerald-700">฿{formatCurrency(grandTotal)}</span>
            </div>
            {cashChange > 0 && (
              <div className="flex justify-between text-xs font-bold text-indigo-700 px-1">
                <span>เงินทอน</span>
                <span className="font-mono">฿{formatCurrency(cashChange)}</span>
              </div>
            )}
            {canWrite && (
              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={handleCheckout}
                className="w-full min-h-12 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'กำลังบันทึก...' : `รับเงิน & ออก ${docType}`}
              </button>
            )}
          </div>
        </div>
      </div>

      {printDoc && (
        <SaleDocPrintModal
          doc={printDoc}
          onClose={() => setPrintDoc(null)}
          notify={notify}
        />
      )}
    </div>
  );
}
