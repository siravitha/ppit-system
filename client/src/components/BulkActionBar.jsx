import React, { useEffect, useMemo, useState } from 'react';

/**
 * Reusable multi-select state hook for tables and mobile cards.
 */
export function useBulkSelection(items = [], getId = (item) => item?.id) {
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    const valid = new Set((items || []).map(getId).filter((id) => id !== undefined && id !== null));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [items]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  function toggleOne(id) {
    if (id === undefined || id === null) return;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function isPageAllSelected(pageItems = []) {
    if (!pageItems.length) return false;
    return pageItems.every((it) => selectedSet.has(getId(it)));
  }

  function togglePage(pageItems = []) {
    const pageIds = pageItems.map(getId).filter((id) => id !== undefined && id !== null);
    if (!pageIds.length) return;
    const allSelected = pageIds.every((id) => selectedSet.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return Array.from(next);
    });
  }

  function selectAll() {
    setSelectedIds((items || []).map(getId).filter((id) => id !== undefined && id !== null));
  }

  function clear() {
    setSelectedIds([]);
  }

  return {
    selectedIds,
    selectedSet,
    count: selectedIds.length,
    toggleOne,
    togglePage,
    isPageAllSelected,
    selectAll,
    clear
  };
}

/**
 * Execute an async action sequentially across selected items, collecting summary counts.
 */
export async function runBulkActions(items = [], actionFn) {
  let okCount = 0;
  let failCount = 0;
  let firstError = '';
  for (const item of items) {
    try {
      await actionFn(item);
      okCount++;
    } catch (err) {
      failCount++;
      if (!firstError) firstError = err?.message || 'ดำเนินการไม่สำเร็จ';
    }
  }
  return { okCount, failCount, firstError };
}

/**
 * Export selected rows as UTF-8 BOM CSV for Excel.
 */
export function exportRowsToCsv(filenamePrefix, headers = [], rows = []) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const now = new Date();
  const stamp = `${now.getFullYear() + 543}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  a.download = `${filenamePrefix}_${stamp}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BulkActionBar({ count = 0, totalFiltered = 0, onSelectAllFiltered, onClear, children }) {
  if (!count) return null;
  return (
    <div className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold bg-indigo-600 text-white tabular-nums">
          เลือกแล้ว {count} รายการ
        </span>
        {totalFiltered > count && onSelectAllFiltered && (
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className="text-indigo-700 hover:underline font-medium cursor-pointer"
          >
            เลือกทั้งหมดที่กรอง ({totalFiltered} รายการ)
          </button>
        )}
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
          >
            ยกเลิกการเลือก
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}
