import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';

export function shouldMarkDirty(e) {
  const target = e?.target;
  if (!target) return false;
  if (target.type === 'search') return false;
  if (target.dataset?.ignoreDirty === 'true') return false;
  if (typeof target.closest === 'function' && target.closest('[data-ignore-dirty="true"]')) return false;
  return true;
}

export function useUnsavedGuard({ dirty, onSave, onClose, disabled = false, enableCtrlS = true }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const onSaveRef = useRef(onSave);
  const onCloseRef = useRef(onClose);
  onSaveRef.current = onSave;
  onCloseRef.current = onClose;

  const requestClose = useCallback(() => {
    if (disabled) return;
    if (dirty) setConfirmOpen(true);
    else onCloseRef.current?.();
  }, [dirty, disabled]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (!enableCtrlS || typeof onSaveRef.current !== 'function') return;
        e.preventDefault();
        if (!disabled) onSaveRef.current();
        return;
      }
      if (e.key === 'Escape' && !confirmOpen && !disabled) {
        if (e.defaultPrevented) return;
        if (e.target?.closest?.('[data-popover-open="true"]')) return;
        if (document.querySelector('[data-popover-open="true"]')) return;
        if (document.querySelectorAll('[role="dialog"]').length > 1) return;
        e.preventDefault();
        if (dirty) setConfirmOpen(true);
        else onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dirty, confirmOpen, disabled, enableCtrlS]);

  return {
    requestClose,
    confirmProps: {
      open: confirmOpen,
      title: 'มีการแก้ไขที่ยังไม่ได้บันทึก',
      message: 'คุณมีการแก้ไขข้อมูลที่ยังไม่ได้บันทึก หากปิดหน้าต่างนี้ข้อมูลที่แก้ไขจะสูญหาย ต้องการออกโดยไม่บันทึกหรือไม่?',
      confirmLabel: 'ออกโดยไม่บันทึก',
      cancelLabel: 'กลับไปแก้ไข',
      tone: 'warning',
      onConfirm: () => {
        setConfirmOpen(false);
        onCloseRef.current?.();
      },
      onCancel: () => setConfirmOpen(false)
    }
  };
}

export default function ConfirmModal({
  open,
  title = 'ยืนยันการดำเนินการ',
  targetLabel = '',
  message = '',
  impact = '',
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) {
        e.preventDefault();
        onCancel?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const isDanger = tone === 'danger';
  const isWarning = tone === 'warning';

  return (
    <div
      className="modal-backdrop-hd z-[70]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel?.();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in overflow-hidden">
        <div className="modal-header-hd">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                  : isWarning
                  ? 'bg-amber-50 text-amber-600 border border-amber-200'
                  : 'bg-indigo-50 text-indigo-600 border border-indigo-200'
              }`}
            >
              {isDanger || isWarning ? <AlertTriangle className="w-4 h-4" /> : <HelpCircle className="w-4 h-4" />}
            </span>
            <h3 id="confirm-modal-title" className="text-sm font-bold text-slate-900 truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="btn-icon text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs text-slate-700 overflow-y-auto">
          {targetLabel && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800">
              {targetLabel}
            </div>
          )}
          {message && <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">{message}</p>}
          {impact && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                isDanger
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : isWarning
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
            >
              {impact}
            </div>
          )}
        </div>

        <div className="modal-footer-hd">
          <button type="button" disabled={loading} onClick={onCancel} className="btn-secondary">
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`btn-base text-white shadow-xs ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500'
                : isWarning
                ? 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500'
                : 'bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-500'
            }`}
          >
            {loading ? 'กำลังดำเนินการ...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
