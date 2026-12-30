import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  THAI_FULL_MONTHS,
  THAI_WEEKDAYS_SHORT,
  formatThaiDateNumeric,
  parseThaiDateInput
} from '../utils/format';

function getTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function splitYmd(ymd) {
  const m = String(ymd || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (y > 2400) y -= 543;
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, mo, d };
}

/**
 * True Thai Buddhist Era (พ.ศ.) date picker.
 * Displays DD/MM/BE (e.g. 09/12/2569) and renders a พ.ศ. calendar popover via portal,
 * while keeping ISO YYYY-MM-DD in `value` and `onChange` for backend compatibility.
 */
export default function ThaiDateInput({
  value = '',
  onChange,
  className = '',
  disabled = false,
  required = false,
  id,
  name,
  placeholder = 'วว/ดด/พ.ศ.'
}) {
  const [draft, setDraft] = useState(() => formatThaiDateNumeric(value));
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const todayIso = getTodayIso();
  const parsedVal = splitYmd(value);
  const fallbackParts = splitYmd(todayIso);

  const [viewYear, setViewYear] = useState(() => (parsedVal || fallbackParts).y);
  const [viewMonth, setViewMonth] = useState(() => (parsedVal || fallbackParts).mo - 1);

  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const popRef = useRef(null);

  useEffect(() => {
    setDraft(formatThaiDateNumeric(value));
    const p = splitYmd(value);
    if (p) {
      setViewYear(p.y);
      setViewMonth(p.mo - 1);
    }
  }, [value]);

  const emitChange = (nextYmd) => {
    if (nextYmd === (value || '')) return;
    onChange?.({ target: { value: nextYmd, name: name || '' } });
  };

  const commitDraft = () => {
    const trimmed = String(draft || '').trim();
    if (!trimmed) {
      if (!required) {
        emitChange('');
        setDraft('');
      } else {
        setDraft(formatThaiDateNumeric(value));
      }
      return;
    }
    const iso = parseThaiDateInput(trimmed);
    if (iso) {
      emitChange(iso);
      setDraft(formatThaiDateNumeric(iso));
      const p = splitYmd(iso);
      if (p) {
        setViewYear(p.y);
        setViewMonth(p.mo - 1);
      }
    } else {
      setDraft(formatThaiDateNumeric(value));
    }
  };

  const updatePosition = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 280;
    const popH = 310;
    const margin = 8;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popH || spaceBelow >= rect.top
        ? Math.min(window.innerHeight - popH - margin, rect.bottom + 4)
        : Math.max(margin, rect.top - popH - 4);
    const left = Math.min(Math.max(margin, rect.left), window.innerWidth - popW - margin);
    setCoords({ top, left });
  };

  const openPopover = () => {
    if (disabled) return;
    const p = splitYmd(value) || splitYmd(todayIso);
    if (p) {
      setViewYear(p.y);
      setViewMonth(p.mo - 1);
    }
    updatePosition();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (
        wrapRef.current?.contains(e.target) ||
        popRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onReposition = () => updatePosition();
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  }, [open]);

  const yearOptions = useMemo(() => {
    const minBe = Math.min(2540, viewYear + 543 - 5);
    const maxBe = Math.max(2595, viewYear + 543 + 5);
    const arr = [];
    for (let be = minBe; be <= maxBe; be++) {
      arr.push(be);
    }
    return arr;
  }, [viewYear]);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const handleSelectDay = (dayNum) => {
    const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    emitChange(iso);
    setDraft(formatThaiDateNumeric(iso));
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const hasWFull = /\bw-full\b/.test(className);
  const inputClasses = className
    ? `${hasWFull ? '' : 'w-[144px] '}${className} pr-8`
    : 'w-full px-3 py-2 pr-8 text-sm rounded-xl border border-slate-300 bg-white';

  return (
    <div ref={wrapRef} className={`relative ${hasWFull ? 'w-full' : 'inline-block'}`}>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        value={draft}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitDraft();
            setOpen(false);
          } else if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            openPopover();
          }
        }}
        className={inputClasses}
        title="รูปแบบ วัน/เดือน/ปี พ.ศ. เช่น 09/12/2569 หรือคลิกไอคอนปฏิทิน"
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPopover())}
        aria-label="เลือกวันที่ (พ.ศ.)"
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            data-popover-open="true"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed z-[120] w-[280px] rounded-2xl bg-white border border-slate-200 shadow-2xl p-3 text-xs select-none animate-modal-in print:hidden"
          >
            {/* Header: Month & พ.ศ. Year */}
            <div className="flex items-center justify-between gap-1 mb-2.5">
              <button
                type="button"
                onClick={prevMonth}
                className="min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                aria-label="เดือนก่อนหน้า"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1">
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(parseInt(e.target.value, 10))}
                  className="px-1.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800 text-[11px] cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {THAI_FULL_MONTHS.map((mName, idx) => (
                    <option key={mName} value={idx}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  value={viewYear + 543}
                  onChange={(e) => setViewYear(parseInt(e.target.value, 10) - 543)}
                  className="px-1.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-indigo-700 text-[11px] tabular-nums cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {yearOptions.map((be) => (
                    <option key={be} value={be}>
                      พ.ศ. {be}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={nextMonth}
                className="min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-2 sm:p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                aria-label="เดือนถัดไป"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekdays */}
            <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
              {THAI_WEEKDAYS_SHORT.map((wd, i) => (
                <div
                  key={wd}
                  className={`py-1 text-[10px] font-bold ${i === 0 ? 'text-rose-500' : 'text-slate-400'}`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {Array.from({ length: firstDay }).map((_, idx) => (
                <div key={`empty-${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const isSelected = value === iso;
                const isToday = todayIso === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => handleSelectDay(dayNum)}
                    className={`h-8 rounded-lg text-[11px] font-medium tabular-nums transition cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white font-bold shadow-xs'
                        : isToday
                          ? 'bg-indigo-50 text-indigo-700 font-bold ring-1 ring-indigo-300'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {dayNum}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  emitChange(todayIso);
                  setDraft(formatThaiDateNumeric(todayIso));
                  setOpen(false);
                }}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
              >
                วันนี้ ({formatThaiDateNumeric(todayIso)})
              </button>
              {!required && value && (
                <button
                  type="button"
                  onClick={() => {
                    emitChange('');
                    setDraft('');
                    setOpen(false);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  ล้าง
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
