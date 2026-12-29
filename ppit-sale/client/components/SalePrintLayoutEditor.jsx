import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { defaultPrintLayout, layoutColumns, printLayoutSchema } from '../utils/printLayout';
import PurchaseGrPrintModal from './PurchaseGrPrintModal';
import SaleDocPrintModal from './SaleDocPrintModal';

const previewSources = {
  DO: ['inventory/deliveries', 'do_number'],
  GR: ['inventory/receipts', 'gr_number'],
  ISS: ['inventory/issues', 'issue_number'],
  PV: ['purchase/payment-vouchers', 'pv_number'],
  PCV: ['finance/petty-cash/vouchers', 'voucher_no'],
  ADV: ['finance/cash-advances', 'advance_no'],
  JV: ['accounting/journals', 'entry_no']
};
const slotLabels = { full: 'เต็มแถว', left: 'ซ้าย', right: 'ขวา' };
const alignLabels = { left: 'ชิดซ้าย', center: 'กึ่งกลาง', right: 'ชิดขวา' };
const blockLabels = Object.fromEntries(printLayoutSchema.blocks.map(({ id, label }) => [id, label]));
const sampleItem = {
  item_name: 'อุปกรณ์สำนักงาน', description: 'รายการสำหรับตรวจตัวอย่างแบบพิมพ์',
  sku: 'DEMO-01', qty: 2, ordered_qty: 2, received_qty: 2, delivered_qty: 2,
  unit: 'ชุด', unit_price: 1500, unit_cost: 1500, line_total: 3000
};

export function makeSample(docType) {
  const number = `${docType}-SAMPLE-001`;
  const date = '2026-12-14';
  return {
    doc_type: docType, doc_number: number, doc_date: date, gr_number: number, gr_date: date,
    do_number: number, do_date: date, issue_number: number, issue_date: date, pv_number: number, pv_date: date,
    voucher_no: number, voucher_date: date, advance_no: number, advance_date: date, entry_no: number, entry_date: date,
    customer_name: 'บริษัท ตัวอย่าง จำกัด', customer_address: 'กรุงเทพมหานคร', vendor_name: 'บริษัท คู่ค้าตัวอย่าง จำกัด',
    payee_name: 'ผู้รับเงินตัวอย่าง', requester_name: 'ผู้เบิกตัวอย่าง', description: 'ซื้ออุปกรณ์สำนักงาน',
    subject: 'จัดหาอุปกรณ์สำนักงาน', notes: 'ส่งมอบในเวลาทำการ', purpose: 'ซื้ออุปกรณ์สำนักงาน',
    items: [sampleItem], allocations: [{ doc_number: 'EXP-SAMPLE-001', allocated_amount: 3000 }],
    lines: [{ account_code: '51001', account_name: 'ค่าอุปกรณ์สำนักงาน', debit: 3000, credit: 0 }],
    total_qty: 2, subtotal: 3000, price_before_vat: 3000, vat_rate: 7, vat_amount: 210,
    grand_total: 3210, net_receivable: 3210, balance_due: 3210, amount: 3210,
    amount_requested: 3210, total_debit: 3000, gross_amount: 3210, net_amount: 3210
  };
}

export default function SalePrintLayoutEditor({ template, onChange, notify }) {
  const docType = template.doc_type;
  const isPurchase = printLayoutSchema.purchaseTypes.includes(docType);
  const columnLabels = layoutColumns(docType);
  const layout = template.layout?.blocks
    ? template.layout
    : { ...defaultPrintLayout(docType), ...(template.layout || {}), version: 1 };
  const [sample] = useState(() => makeSample(docType));
  const [sourceId, setSourceId] = useState('');
  const [sources, setSources] = useState([]);
  const [sourceStatus, setSourceStatus] = useState('loading');
  const [draggedId, setDraggedId] = useState(null);
  const [dropId, setDropId] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const resize = useRef(null);
  const ruler = useRef(null);

  const [path, numberField] = previewSources[docType] ||
    [isPurchase ? 'purchase/documents' : 'sale/documents', 'doc_number'];
  useEffect(() => {
    if (docType === 'CUSTOM') return undefined;
    let active = true;
    const query = new URLSearchParams({ page: '1', limit: '15' });
    if (!previewSources[docType]) query.set('doc_type', docType);
    apiRequest(`/api/${path}?${query}`)
      .then((response) => {
        if (!active) return;
        setSources(Array.isArray(response.data) ? response.data.slice(0, 15) : []);
        setSourceStatus('ready');
      })
      .catch(() => { if (active) setSourceStatus('error'); });
    return () => { active = false; };
  }, [docType, path]);

  function change(patch) {
    onChange({ ...layout, ...patch });
  }

  function moveBlock(id, to) {
    const from = layout.blocks.findIndex((block) => block.id === id);
    if (from < 0 || to < 0 || to >= layout.blocks.length || from === to) return;
    const blocks = [...layout.blocks];
    const [block] = blocks.splice(from, 1);
    blocks.splice(to, 0, block);
    change({ blocks });
    setAnnouncement(`ย้าย ${blockLabels[id]} ไปตำแหน่ง ${to + 1} จาก ${blocks.length}`);
  }

  function moveDivider(index, offset, start = layout.columns) {
    const min = printLayoutSchema.minColumnWidth;
    const delta = Math.max(min - start[index], Math.min(offset, start[index + 1] - min));
    const columns = [...start];
    columns[index] += delta;
    columns[index + 1] -= delta;
    change({ columns });
  }

  const source = sources.find((row) => String(row.id) === sourceId) || sample;

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4" aria-label="จัดผังหน้าพิมพ์">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-slate-900">จัดผังหน้าพิมพ์</h4>
        <button type="button" className="btn-secondary" disabled={!template.layout} onClick={() => onChange(null)}>
          คืนผังมาตรฐาน
        </button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(19rem,22rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <fieldset className="space-y-1">
            <legend className="font-semibold text-slate-800">ลำดับและตำแหน่งหัวข้อ</legend>
            <p className="mb-2 text-slate-500">ลากที่ด้ามจับ หรือใช้ปุ่มขึ้นลงเพื่อจัดลำดับ</p>
            {layout.blocks.map(({ id, slot }, index) => (
              <div
                key={id}
                className={`grid grid-cols-[1.25rem_minmax(0,1fr)_auto_auto_auto] items-center gap-1 rounded-lg border p-1.5 ${dropId === id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'} ${draggedId === id ? 'opacity-60' : ''}`}
                onDragOver={(event) => {
                  if (!draggedId || draggedId === id) return;
                  event.preventDefault();
                  setDropId(id);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  moveBlock(draggedId, index);
                  setDraggedId(null);
                  setDropId(null);
                }}
              >
                <span
                  draggable
                  aria-hidden="true"
                  className="cursor-grab select-none text-slate-500 active:cursor-grabbing"
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', id);
                    event.dataTransfer.effectAllowed = 'move';
                    setDraggedId(id);
                  }}
                  onDragEnd={() => { setDraggedId(null); setDropId(null); }}
                >
                  <GripVertical size={17} />
                </span>
                <span className="text-slate-800">{blockLabels[id]}</span>
                <select
                  className="rounded border border-slate-300 bg-white py-1"
                  aria-label={`ตำแหน่ง${blockLabels[id]}`}
                  value={slot}
                  disabled={id === 'items'}
                  onChange={(event) => change({
                    blocks: layout.blocks.map((block) => block.id === id ? { ...block, slot: event.target.value } : block)
                  })}
                >
                  {printLayoutSchema.slots.map((position) => <option key={position} value={position}>{slotLabels[position]}</option>)}
                </select>
                {[[ArrowUp, 'ขึ้น', -1], [ArrowDown, 'ลง', 1]].map(([Icon, direction, step]) => (
                  <button
                    key={direction}
                    type="button"
                    className="rounded p-1 text-slate-600 hover:bg-indigo-100 disabled:opacity-30"
                    aria-label={`ย้าย${blockLabels[id]}${direction}`}
                    disabled={index + step < 0 || index + step >= layout.blocks.length}
                    onClick={() => moveBlock(id, index + step)}
                  >
                    <Icon size={16} />
                  </button>
                ))}
              </div>
            ))}
            <p aria-live="polite" className="sr-only">{announcement}</p>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="font-semibold text-slate-800">ขนาดและแนววางตาราง</legend>
            <label className="block">
              ความกว้างตาราง {layout.tableWidth}%
              <input type="range" className="block w-full accent-indigo-600" min={printLayoutSchema.minTableWidth} max="100"
                value={layout.tableWidth} onChange={(event) => change({ tableWidth: Number(event.target.value) })} />
            </label>
            <label className="flex items-center justify-between gap-2">
              แนววางตาราง
              <select className="rounded border border-slate-300 bg-white px-2 py-1" value={layout.tableAlign}
                onChange={(event) => change({ tableAlign: event.target.value })}>
                {printLayoutSchema.tableAlignments.map((alignment) => <option key={alignment} value={alignment}>{alignLabels[alignment]}</option>)}
              </select>
            </label>
            <p className="text-slate-500">ลากเส้นแบ่งคอลัมน์ หรือใช้ลูกศรซ้ายขวาเมื่อเลือกเส้น</p>
            <div ref={ruler} className="relative flex h-9 rounded border border-slate-300 bg-indigo-50">
              {layout.columns.map((width, index) => (
                <div key={columnLabels[index]} className="relative min-w-0 border-r border-indigo-200 last:border-r-0"
                  style={{ width: `${width}%` }}>
                  <span className="block overflow-hidden px-0.5 pt-2 text-center text-[10px]" aria-hidden="true">{index + 1}</span>
                  {index < layout.columns.length - 1 && (
                    <button
                      type="button"
                      role="slider"
                      aria-label={`เส้นแบ่ง ${columnLabels[index]} กับ ${columnLabels[index + 1]}`}
                      aria-valuemin={printLayoutSchema.minColumnWidth}
                      aria-valuemax={width + layout.columns[index + 1] - printLayoutSchema.minColumnWidth}
                      aria-valuenow={width}
                      aria-valuetext={`${width}% / ${layout.columns[index + 1]}%`}
                      className="absolute inset-y-0 -right-1 z-10 w-2 touch-none cursor-col-resize bg-indigo-400 hover:bg-indigo-600 focus-visible:outline focus-visible:outline-2"
                      onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        resize.current = { x: event.clientX, columns: layout.columns, width: ruler.current.clientWidth };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        const start = resize.current;
                        if (start?.width && event.currentTarget.hasPointerCapture(event.pointerId)) {
                          moveDivider(index, Math.round((event.clientX - start.x) / start.width * 100), start.columns);
                        }
                      }}
                      onLostPointerCapture={() => { resize.current = null; }}
                      onKeyDown={(event) => {
                        const offsets = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -100, End: 100 };
                        if (!Object.hasOwn(offsets, event.key)) return;
                        event.preventDefault();
                        moveDivider(index, offsets[event.key]);
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
            <ol className="grid grid-cols-2 gap-x-2 text-slate-600">
              {columnLabels.map((label, index) => <li key={label}>{index + 1}. {label} · {layout.columns[index]}%</li>)}
            </ol>
          </fieldset>
        </div>
        <div className="min-w-0 space-y-2">
          <label className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
            ข้อมูลสำหรับดูตัวอย่าง
            <select className="max-w-full rounded border border-slate-300 bg-white px-2 py-1"
              value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              <option value="">เอกสารตัวอย่าง</option>
              {sources.map((row) => <option key={row.id} value={row.id}>{row[numberField] || row.id}</option>)}
            </select>
          </label>
          {docType !== 'CUSTOM' && sourceStatus === 'loading' && <p role="status">กำลังโหลดรายการเอกสาร...</p>}
          {sourceStatus === 'error' && <p role="status">โหลดรายการเอกสารจริงไม่ได้ แสดงเอกสารตัวอย่าง</p>}
          {isPurchase
            ? <PurchaseGrPrintModal key={sourceId} mode={docType} doc={source} templatePreview={template} notify={notify} />
            : <SaleDocPrintModal key={sourceId} doc={source} templatePreview={template} notify={notify} />}
        </div>
      </div>
    </section>
  );
}
