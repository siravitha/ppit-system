import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Printer, SlidersHorizontal } from 'lucide-react';
import AccountingPrintCenter, { canUseAccountingPrint } from '../../../ppit-sale/client/components/AccountingPrintCenter';

export default function HeaderActionsDropdown({
  label = 'คำสั่ง / พิมพ์',
  items = [],
  printCenter = null,
  align = 'right',
  buttonClassName = ''
}) {
  const [open, setOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const wrapRef = useRef(null);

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

  const mergedItems = [];
  if (printCenter && canUseAccountingPrint(printCenter.initial, printCenter.currentUser)) {
    mergedItems.push({
      id: 'accounting_print_center',
      label: printCenter.label || 'แบบพิมพ์เพิ่มเติม',
      icon: Printer,
      iconClassName: 'text-teal-700',
      onClick: () => setPrintOpen(true)
    });
  }
  for (const item of items) {
    if (item && !item.hidden) mergedItems.push(item);
  }

  return (
    <>
      {mergedItems.length > 0 && (
        <div ref={wrapRef} className="relative inline-block">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-haspopup="menu"
            className={
              buttonClassName ||
              'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer'
            }
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
            <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>

          {open && (
            <div
              role="menu"
              className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} top-full mt-1.5 z-40 min-w-[235px] rounded-xl border border-slate-200 bg-white shadow-lg py-1.5`}
            >
              {mergedItems.map((item, idx) => {
                const Icon = item.icon;
                const isPrimary = item.variant === 'primary';
                const prevNotPrimary = idx > 0 && mergedItems[idx - 1]?.variant !== 'primary';
                return (
                  <React.Fragment key={item.id || idx}>
                    {isPrimary && prevNotPrimary && <div className="my-1 border-t border-slate-100" />}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false);
                        item.onClick?.();
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center gap-2.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isPrimary
                          ? 'text-emerald-700 font-semibold hover:bg-emerald-50'
                          : item.variant === 'accent'
                          ? 'text-indigo-700 font-semibold hover:bg-indigo-50'
                          : 'text-slate-700 font-medium hover:bg-slate-50'
                      }`}
                    >
                      {Icon && (
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.iconClassName || (isPrimary ? 'text-emerald-600' : 'text-slate-500')
                          }`}
                        />
                      )}
                      <span className="truncate">{item.label}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      )}

      {printCenter && (
        <AccountingPrintCenter
          {...printCenter}
          headless
          open={printOpen}
          onOpenChange={setPrintOpen}
        />
      )}
    </>
  );
}
