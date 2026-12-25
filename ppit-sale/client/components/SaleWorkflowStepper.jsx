import React, { useEffect, useRef, useState } from 'react';
import {
  FileSignature,
  ShieldCheck,
  Send,
  FileSpreadsheet,
  FolderKanban,
  Receipt,
  Banknote,
  ClipboardList,
  ShoppingCart,
  PackageCheck,
  FileInput,
  FileOutput,
  ChevronDown,
  Check
} from 'lucide-react';

const AR_STEPS = [
  {
    id: 'QT',
    label: 'ใบเสนอราคา (QT)',
    icon: FileSignature,
    href: 'sale_quotations',
    activeCls: 'bg-indigo-600 text-white border-indigo-600',
    dotCls: 'bg-indigo-500',
    itemActiveCls: 'bg-indigo-50 text-indigo-700 font-semibold'
  },
  {
    id: 'SO',
    label: 'ใบสั่งขาย (SO)',
    icon: ShieldCheck,
    href: 'sale_orders',
    activeCls: 'bg-cyan-600 text-white border-cyan-600',
    dotCls: 'bg-cyan-500',
    itemActiveCls: 'bg-cyan-50 text-cyan-700 font-semibold'
  },
  {
    id: 'DO',
    label: 'ใบส่งของ (DO)',
    icon: Send,
    href: 'sale_deliveries',
    activeCls: 'bg-sky-600 text-white border-sky-600',
    dotCls: 'bg-sky-500',
    itemActiveCls: 'bg-sky-50 text-sky-700 font-semibold'
  },
  {
    id: 'IV',
    label: 'ใบแจ้งหนี้ (IV)',
    icon: FileSpreadsheet,
    href: 'sale_iv',
    activeCls: 'bg-emerald-600 text-white border-emerald-600',
    dotCls: 'bg-emerald-500',
    itemActiveCls: 'bg-emerald-50 text-emerald-700 font-semibold'
  },
  {
    id: 'BL',
    label: 'ใบวางบิล (BL)',
    icon: FolderKanban,
    href: 'sale_billing',
    activeCls: 'bg-green-600 text-white border-green-600',
    dotCls: 'bg-green-500',
    itemActiveCls: 'bg-green-50 text-green-700 font-semibold'
  },
  {
    id: 'TX',
    label: 'ใบกำกับภาษี (TX)',
    icon: Receipt,
    href: 'sale_invoices',
    activeCls: 'bg-teal-600 text-white border-teal-600',
    dotCls: 'bg-teal-500',
    itemActiveCls: 'bg-teal-50 text-teal-700 font-semibold'
  },
  {
    id: 'RC',
    label: 'ใบเสร็จรับเงิน (RC)',
    icon: Banknote,
    href: 'sale_receipts',
    activeCls: 'bg-amber-600 text-white border-amber-600',
    dotCls: 'bg-amber-500',
    itemActiveCls: 'bg-amber-50 text-amber-700 font-semibold'
  }
];

const AP_STEPS = [
  {
    id: 'PR',
    label: 'ใบขอซื้อ / ขอจ้าง (PR)',
    icon: ClipboardList,
    href: 'sale_pr',
    activeCls: 'bg-indigo-600 text-white border-indigo-600',
    dotCls: 'bg-indigo-500',
    itemActiveCls: 'bg-indigo-50 text-indigo-700 font-semibold'
  },
  {
    id: 'PO',
    label: 'ใบสั่งซื้อ (PO)',
    icon: ShoppingCart,
    href: 'sale_po',
    activeCls: 'bg-cyan-600 text-white border-cyan-600',
    dotCls: 'bg-cyan-500',
    itemActiveCls: 'bg-cyan-50 text-cyan-700 font-semibold'
  },
  {
    id: 'GR',
    label: 'รับเข้า / ตรวจรับ (GR)',
    icon: PackageCheck,
    href: 'sale_gr',
    activeCls: 'bg-sky-600 text-white border-sky-600',
    dotCls: 'bg-sky-500',
    itemActiveCls: 'bg-sky-50 text-sky-700 font-semibold'
  },
  {
    id: 'EXP',
    label: 'บิลซื้อ / ค่าใช้จ่าย (EXP)',
    icon: FileInput,
    href: 'sale_purchases',
    activeCls: 'bg-emerald-600 text-white border-emerald-600',
    dotCls: 'bg-emerald-500',
    itemActiveCls: 'bg-emerald-50 text-emerald-700 font-semibold'
  },
  {
    id: 'PV',
    label: 'ใบสำคัญจ่าย (PV)',
    icon: FileOutput,
    href: 'sale_pv',
    activeCls: 'bg-amber-600 text-white border-amber-600',
    dotCls: 'bg-amber-500',
    itemActiveCls: 'bg-amber-50 text-amber-700 font-semibold'
  }
];

export default function SaleWorkflowStepper({ flow = 'ar', active = '', onNavigate }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const steps = flow === 'ap' ? AP_STEPS : AR_STEPS;
  const currentStep = steps.find((s) => s.id === active) || null;
  const CurrentIcon = currentStep?.icon || (flow === 'ap' ? ShoppingCart : FileSignature);
  const flowLabel = flow === 'ap' ? 'ขั้นตอนจัดซื้อ / จ่ายเงิน' : 'ขั้นตอนงานขาย / รับเงิน';

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="shrink-0 relative inline-flex items-center gap-2 self-start">
      <span className="text-[11px] font-semibold text-slate-500">{flowLabel}:</span>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer shadow-2xs ${
          currentStep
            ? currentStep.activeCls
            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
        }`}
      >
        <CurrentIcon className="w-3.5 h-3.5 shrink-0" />
        <span>{currentStep ? currentStep.label : `เลือก${flowLabel}`}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full mt-1.5 z-40 min-w-[240px] rounded-xl border border-slate-200 bg-white shadow-lg py-1.5"
        >
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 mb-1">
            {flowLabel}
          </div>
          {steps.map((step, idx) => {
            const isActive = step.id === active;
            const Icon = step.icon;
            return (
              <button
                key={step.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate?.(step.href);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  isActive ? step.itemActiveCls : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-400 w-4">{idx + 1}.</span>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{step.label}</span>
                </span>
                {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
