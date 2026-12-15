import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

const VALID_PAGE_SIZES = [10, 20, 30, 40, 50, 100];

export function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return isDesktop;
}

export function usePageSize(storageKey, defaultSize = 20) {
  const key = `ppit_page_size_${storageKey}`;
  const [pageSize, setPageSizeState] = useState(() => {
    try {
      const saved = parseInt(localStorage.getItem(key) || '', 10);
      if (VALID_PAGE_SIZES.includes(saved)) return saved;
    } catch {}
    return defaultSize;
  });

  function setPageSize(nextSize) {
    const parsed = parseInt(nextSize, 10);
    const clean = VALID_PAGE_SIZES.includes(parsed) ? parsed : defaultSize;
    setPageSizeState(clean);
    try {
      localStorage.setItem(key, String(clean));
    } catch {}
  }

  return [pageSize, setPageSize];
}

export function useAutoFitPageSize(containerRef, options = {}) {
  const {
    rowHeight = 56,
    headerHeight = 40,
    buffer = 8,
    minRows = 4,
    maxRows = 30,
    columns = 1,
    getColumns,
    mobilePageSize = 15,
    debounceMs = 80,
    watch = null
  } = options;

  const isDesktop = useIsDesktop();
  const [pageSize, setPageSize] = useState(() => (isDesktop ? Math.max(minRows, 6) : mobilePageSize));
  const mountedMeasuredRef = useRef(false);
  const timerRef = useRef(null);
  const getColumnsRef = useRef(getColumns);
  getColumnsRef.current = getColumns;

  useEffect(() => {
    mountedMeasuredRef.current = false;
  }, [watch, isDesktop]);

  useEffect(() => {
    if (!isDesktop) {
      setPageSize(mobilePageSize);
      return undefined;
    }

    const compute = () => {
      const el = containerRef?.current;
      if (!el) return;
      const h = el.clientHeight;
      if (!h || h <= 0) return;
      const usable = Math.max(0, h - headerHeight - buffer);
      const rows = Math.max(minRows, Math.min(maxRows, Math.floor(usable / rowHeight)));
      const cols =
        typeof getColumnsRef.current === 'function' ? Math.max(1, getColumnsRef.current(el.clientWidth)) : Math.max(1, columns);
      const next = Math.max(minRows, rows * cols);
      setPageSize((prev) => (prev === next ? prev : next));
    };

    const scheduleCompute = () => {
      if (!mountedMeasuredRef.current) {
        mountedMeasuredRef.current = true;
        compute();
        return;
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(compute, debounceMs);
    };

    compute();
    mountedMeasuredRef.current = true;

    const el = containerRef?.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;

    const ro = new ResizeObserver(scheduleCompute);
    ro.observe(el);

    return () => {
      ro.disconnect();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [containerRef, isDesktop, rowHeight, headerHeight, buffer, minRows, maxRows, columns, mobilePageSize, debounceMs, watch]);

  return pageSize;
}

function getVisiblePages(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let i = left; i <= right; i += 1) pages.push(i);
  if (right < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

export default function PaginationBar({
  totalItems = 0,
  currentPage = 1,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 30, 40, 50, 100],
  autoFit = false,
  compact = false
}) {
  if (!totalItems) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);
  const pages = getVisiblePages(safePage, totalPages);

  return (
    <div
      className={`shrink-0 border-t border-slate-200/80 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 print:hidden ${
        compact ? 'px-3 py-1.5' : 'px-3.5 py-2'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="tabular-nums">
          แสดง <strong>{startItem.toLocaleString('th-TH')}</strong>–<strong>{endItem.toLocaleString('th-TH')}</strong> จาก{' '}
          <strong>{totalItems.toLocaleString('th-TH')}</strong> รายการ
        </span>

        {autoFit ? (
          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px] font-medium tabular-nums">
            พอดีจอ ({pageSize}/หน้า)
          </span>
        ) : (
          onPageSizeChange && (
            <label className="inline-flex items-center gap-1.5 text-slate-600">
              <span>แสดงทีละ:</span>
              <select
                aria-label="จำนวนรายการต่อหน้า"
                value={pageSize}
                onChange={(e) => {
                  const next = parseInt(e.target.value, 10);
                  onPageSizeChange?.(next);
                  onPageChange?.(1);
                }}
                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 font-semibold text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                {pageSizeOptions.map((n) => (
                  <option key={n} value={n}>
                    {n} รายการ
                  </option>
                ))}
              </select>
            </label>
          )
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1 flex-wrap">
          {!compact && (
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange?.(1)}
              aria-label="หน้าแรก"
              title="หน้าแรก"
              className="btn-icon min-h-7! min-w-7! border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            >
              <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange?.(safePage - 1)}
            aria-label="หน้าก่อนหน้า"
            className="btn-secondary min-h-7! py-1! px-2!"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {!compact && <span className="hidden sm:inline">ก่อนหน้า</span>}
          </button>

          <span className="sm:hidden px-2 font-semibold text-slate-700 tabular-nums">
            {safePage}/{totalPages}
          </span>

          <div className="hidden sm:inline-flex items-center gap-1">
            {compact ? (
              <span className="px-2 font-semibold text-slate-700 tabular-nums">
                {safePage} / {totalPages}
              </span>
            ) : (
              pages.map((p) =>
                typeof p === 'string' ? (
                  <span key={p} className="px-1 text-slate-400 select-none">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onPageChange?.(p)}
                    aria-current={p === safePage ? 'page' : undefined}
                    className={`min-h-7 min-w-7 px-2 rounded-lg text-xs font-semibold transition cursor-pointer tabular-nums ${
                      p === safePage
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                )
              )
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange?.(safePage + 1)}
            aria-label="หน้าถัดไป"
            className="btn-secondary min-h-7! py-1! px-2!"
          >
            {!compact && <span className="hidden sm:inline">ถัดไป</span>}
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          {!compact && (
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange?.(totalPages)}
              aria-label="หน้าสุดท้าย"
              title="หน้าสุดท้าย"
              className="btn-icon min-h-7! min-w-7! border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            >
              <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
