import React, { useMemo, useState } from 'react';
import { X, Printer, Barcode } from 'lucide-react';
import { generateCode128Svg } from '../utils/barcodeSvg';
import { formatCurrency } from '../../../client/src/utils/format';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function BarcodeLabelPrintModal({ product, onClose, notify }) {
  const [layout, setLayout] = useState('thermal_50x30'); // 'thermal_50x30' | 'a4_3x8'
  const [qty, setQty] = useState('1');
  const [showName, setShowName] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showPrice, setShowPrice] = useState(true);

  const codeValue = String(product?.barcode || product?.sku || product?.product_code || '').trim();
  const isUsingFallbackSku = Boolean(product && !String(product.barcode || '').trim());

  const previewSvg = useMemo(() => {
    if (!codeValue) return '';
    return generateCode128Svg(codeValue, { height: 52, barWidth: 1.7, showText: true, fontSize: 12 });
  }, [codeValue]);

  if (!product) return null;

  function handlePresetChange(nextLayout) {
    setLayout(nextLayout);
    if (nextLayout === 'a4_3x8' && Number(qty) === 1) {
      setQty('24');
    } else if (nextLayout === 'thermal_50x30' && Number(qty) === 24) {
      setQty('1');
    }
  }

  function handlePrint() {
    if (!codeValue || !previewSvg) {
      notify?.('ไม่พบรหัสบาร์โค้ดหรือ SKU สำหรับพิมพ์สติกเกอร์ (ต้องเป็นตัวอักษร ASCII/ตัวเลข)', 'error');
      return;
    }
    const count = Math.min(120, Math.max(1, parseInt(qty, 10) || 1));
    const stickerSvg = generateCode128Svg(codeValue, {
      height: layout === 'thermal_50x30' ? 36 : 40,
      barWidth: layout === 'thermal_50x30' ? 1.35 : 1.45,
      quietZone: 6,
      showText: true,
      fontSize: 10
    });

    const stickerInner = `
      <div class="label-card">
        ${showName ? `<div class="prod-name">${escapeHtml(product.name)}</div>` : ''}
        <div class="svg-wrap">${stickerSvg}</div>
        ${
          showSku || showPrice
            ? `<div class="meta-row">
                <span>${showSku ? escapeHtml(product.product_code || product.sku) : ''}</span>
                <span>${showPrice ? `฿${formatCurrency(product.sale_price || 0)}` : ''}</span>
              </div>`
            : ''
        }
      </div>
    `;
    const cards = Array.from({ length: count }, () => stickerInner).join('\n');

    const pageCss =
      layout === 'thermal_50x30'
        ? `@page { size: 50mm 30mm; margin: 1.5mm; }
           body { margin: 0; font-family: "Sarabun", "Tahoma", sans-serif; }
           .sheet { display: block; }
           .label-card { width: 47mm; height: 27mm; page-break-after: always; display: flex; flex-direction: column; justify-content: center; align-items: center; overflow: hidden; box-sizing: border-box; padding: 1mm; }`
        : `@page { size: A4 portrait; margin: 8mm; }
           body { margin: 0; font-family: "Sarabun", "Tahoma", sans-serif; }
           .sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
           .label-card { border: 0.5px dashed #cbd5e1; border-radius: 2mm; height: 31mm; display: flex; flex-direction: column; justify-content: center; align-items: center; overflow: hidden; box-sizing: border-box; padding: 2mm; break-inside: avoid; }`;

    const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>พิมพ์สติกเกอร์บาร์โค้ด - ${escapeHtml(product.product_code || product.sku)}</title>
  <style>
    ${pageCss}
    .prod-name { font-size: 9px; font-weight: 700; color: #0f172a; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; margin-bottom: 2px; }
    .svg-wrap { width: 100%; display: flex; justify-content: center; }
    .svg-wrap svg { max-width: 100%; height: auto; }
    .meta-row { width: 100%; display: flex; justify-content: space-between; font-size: 8.5px; font-weight: 600; color: #334155; margin-top: 2px; padding: 0 2mm; box-sizing: border-box; }
    @media print { .label-card { border-color: transparent; } }
  </style>
</head>
<body>
  <div class="sheet">${cards}</div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 180); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=840,height=680');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up', 'error');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="พิมพ์สติกเกอร์บาร์โค้ด">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-md animate-modal-in">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
              <Barcode className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">พิมพ์สติกเกอร์บาร์โค้ด (Code 128)</h2>
              <p className="text-[11px] text-slate-500">
                {product.product_code || product.sku} {product.sku && product.sku !== product.product_code ? `(${product.sku}) ` : ''}— {product.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center space-y-2">
            <div className="flex items-center justify-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">ตัวอย่างสติกเกอร์</span>
              {isUsingFallbackSku ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                  ใช้รหัสสินค้า/SKU แทน (ยังไม่ได้กำหนดบาร์โค้ด)
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                  บาร์โค้ดสินค้า
                </span>
              )}
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3 max-w-xs mx-auto shadow-2xs">
              {showName && <div className="text-[11px] font-bold text-slate-900 truncate mb-1">{product.name}</div>}
              {previewSvg ? (
                <div dangerouslySetInnerHTML={{ __html: previewSvg }} />
              ) : (
                <div className="py-4 text-xs text-rose-600">ไม่สามารถสร้างบาร์โค้ดจากรหัส "{codeValue}" ได้</div>
              )}
              {(showSku || showPrice) && (
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 mt-1 px-2">
                  <span>{showSku ? (product.product_code || product.sku) : ''}</span>
                  <span>{showPrice ? `฿${formatCurrency(product.sale_price || 0)}` : ''}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">รูปแบบสติกเกอร์ / กระดาษ</label>
              <select
                value={layout}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
              >
                <option value="thermal_50x30">เครื่องพิมพ์สติกเกอร์ความร้อน (50×30 มม.)</option>
                <option value="a4_3x8">กระดาษสติกเกอร์ A4 (3×8 = 24 ดวง/หน้า)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">จำนวนดวงที่ต้องการพิมพ์ (1–120)</label>
              <input
                type="number"
                min="1"
                max="120"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showName}
                onChange={(e) => setShowName(e.target.checked)}
                className="rounded border-slate-300 text-violet-600"
              />
              แสดงชื่อสินค้า
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showSku}
                onChange={(e) => setShowSku(e.target.checked)}
                className="rounded border-slate-300 text-violet-600"
              />
              แสดงรหัส SKU
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showPrice}
                onChange={(e) => setShowPrice(e.target.checked)}
                className="rounded border-slate-300 text-violet-600"
              />
              แสดงราคาขาย
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          <button type="button" onClick={onClose} className="btn-secondary">
            ปิด
          </button>
          <button type="button" onClick={handlePrint} className="btn-primary">
            <Printer className="w-4 h-4" />
            พิมพ์สติกเกอร์ ({Math.min(120, Math.max(1, parseInt(qty, 10) || 1))} ดวง)
          </button>
        </div>
      </div>
    </div>
  );
}
