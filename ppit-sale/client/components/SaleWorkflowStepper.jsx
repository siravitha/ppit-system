import React from 'react';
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
  ChevronRight
} from 'lucide-react';

const AR_STEPS = [
  {
    id: 'QT',
    label: 'ใบเสนอราคา (QT)',
    icon: FileSignature,
    href: 'sale_quotations',
    activeCls: 'bg-indigo-600 text-white shadow-sm',
    idleCls: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
  },
  {
    id: 'SO',
    label: 'ใบสั่งขาย (SO)',
    icon: ShieldCheck,
    href: 'sale_orders',
    activeCls: 'bg-cyan-600 text-white shadow-sm',
    idleCls: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100'
  },
  {
    id: 'DO',
    label: 'ใบส่งของ (DO)',
    icon: Send,
    href: 'sale_deliveries',
    activeCls: 'bg-sky-600 text-white shadow-sm',
    idleCls: 'bg-sky-50 text-sky-700 hover:bg-sky-100'
  },
  {
    id: 'IV',
    label: 'ใบแจ้งหนี้ (IV)',
    icon: FileSpreadsheet,
    href: 'sale_iv',
    activeCls: 'bg-emerald-600 text-white shadow-sm',
    idleCls: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
  },
  {
    id: 'BL',
    label: 'ใบวางบิล (BL)',
    icon: FolderKanban,
    href: 'sale_billing',
    activeCls: 'bg-green-600 text-white shadow-sm',
    idleCls: 'bg-green-50 text-green-700 hover:bg-green-100'
  },
  {
    id: 'TX',
    label: 'ใบกำกับภาษี (TX)',
    icon: Receipt,
    href: 'sale_invoices',
    activeCls: 'bg-teal-600 text-white shadow-sm',
    idleCls: 'bg-teal-50 text-teal-700 hover:bg-teal-100'
  },
  {
    id: 'RC',
    label: 'ใบเสร็จรับเงิน (RC)',
    icon: Banknote,
    href: 'sale_receipts',
    activeCls: 'bg-amber-600 text-white shadow-sm',
    idleCls: 'bg-amber-50 text-amber-700 hover:bg-amber-100'
  }
];

const AP_STEPS = [
  {
    id: 'PR',
    label: 'ใบขอซื้อ / ขอจ้าง (PR)',
    icon: ClipboardList,
    href: 'sale_pr',
    activeCls: 'bg-indigo-600 text-white shadow-sm',
    idleCls: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
  },
  {
    id: 'PO',
    label: 'ใบสั่งซื้อ (PO)',
    icon: ShoppingCart,
    href: 'sale_po',
    activeCls: 'bg-cyan-600 text-white shadow-sm',
    idleCls: 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100'
  },
  {
    id: 'GR',
    label: 'รับเข้า / ตรวจรับ (GR)',
    icon: PackageCheck,
    href: 'sale_gr',
    activeCls: 'bg-sky-600 text-white shadow-sm',
    idleCls: 'bg-sky-50 text-sky-700 hover:bg-sky-100'
  },
  {
    id: 'EXP',
    label: 'บิลซื้อ / ค่าใช้จ่าย (EXP)',
    icon: FileInput,
    href: 'sale_purchases',
    activeCls: 'bg-emerald-600 text-white shadow-sm',
    idleCls: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
  },
  {
    id: 'PV',
    label: 'ใบสำคัญจ่าย (PV)',
    icon: FileOutput,
    href: 'sale_pv',
    activeCls: 'bg-amber-600 text-white shadow-sm',
    idleCls: 'bg-amber-50 text-amber-700 hover:bg-amber-100'
  }
];

export default function SaleWorkflowStepper({ flow = 'ar', active = '', onNavigate }) {
  const steps = flow === 'ap' ? AP_STEPS : AR_STEPS;

  return (
    <div className="shrink-0 overflow-x-auto pb-1">
      <div className="flex items-center gap-1 min-w-max">
        {steps.map((step, idx) => {
          const isActive = step.id === active;
          const Icon = step.icon;
          return (
            <div key={step.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onNavigate?.(step.href)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  isActive ? step.activeCls : step.idleCls
                }`}
                title={step.label}
              >
                <Icon className="w-3.5 h-3.5" />
                {step.label}
              </button>
              {idx < steps.length - 1 && (
                <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
