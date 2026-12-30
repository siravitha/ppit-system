import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, CornerDownLeft, Search, X } from 'lucide-react';

const RECENT_KEY = 'ppit_recent_pages_v1';

export function recordRecentPage(item) {
  if (!item?.id || !item?.label) return;
  try {
    const prev = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    const filtered = Array.isArray(prev) ? prev.filter((x) => x.id !== item.id) : [];
    const next = [{ id: item.id, label: item.label, group: item.group || '', workspace: item.workspace || 'sale' }, ...filtered].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getRecentPages() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

export default function CommandPalette({ open, onClose, items = [], onSelect }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recent, setRecent] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setRecent(getRecentPages());
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentMatched = recent
        .map(
          (r) =>
            items.find((it) => it.id === r.id && (!r.workspace || !it.workspace || it.workspace === r.workspace)) ||
            items.find((it) => it.id === r.id)
        )
        .filter(Boolean);
      const rest = items.filter((it) => !recentMatched.some((r) => r.id === it.id));
      return {
        recentCount: recentMatched.length,
        list: [...recentMatched, ...rest].slice(0, 24)
      };
    }
    const matched = items.filter((it) =>
      [it.label, it.group, it.id, it.keywords || ''].join(' ').toLowerCase().includes(q)
    );
    return { recentCount: 0, list: matched.slice(0, 24) };
  }, [query, items, recent]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (results.list.length ? (idx + 1) % results.list.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) => (results.list.length ? (idx - 1 + results.list.length) % results.list.length : 0));
      } else if (e.key === 'Enter' && results.list[activeIndex]) {
        e.preventDefault();
        onSelect?.(results.list[activeIndex]);
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results.list, activeIndex, onSelect, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop-hd z-[75]"
      role="dialog"
      aria-modal="true"
      aria-label="ค้นหาเมนูและหน้าจออย่างรวดเร็ว"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in overflow-hidden max-w-xl">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 bg-slate-50/80">
          <Search className="w-4 h-4 text-indigo-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="พิมพ์ชื่อเมนู เช่น QT, SO, ใบกำกับภาษี, สต็อก, ภ.พ.30..."
            className="flex-1 bg-transparent border-0 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 bg-white border border-slate-200 rounded">
            Esc
          </kbd>
          <button type="button" onClick={onClose} className="btn-icon text-slate-400 hover:text-slate-700" aria-label="ปิด">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {results.list.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              ไม่พบเมนูที่ตรงกับ &ldquo;{query}&rdquo;
            </div>
          ) : (
            results.list.map((item, idx) => {
              const isRecent = !query.trim() && idx < results.recentCount;
              const isActive = idx === activeIndex;
              return (
                <React.Fragment key={`${item.workspace || 'sale'}-${item.id}`}>
                  {!query.trim() && idx === 0 && results.recentCount > 0 && (
                    <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> เปิดล่าสุด
                    </div>
                  )}
                  {!query.trim() && idx === results.recentCount && (
                    <div className="px-2.5 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      เมนูทั้งหมด
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onSelect?.(item);
                      onClose?.();
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                      isActive ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.label}</div>
                      {item.group && (
                        <div className={`text-[10px] truncate ${isActive ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {isRecent ? 'เปิดล่าสุด · ' : ''}{item.group}
                        </div>
                      )}
                    </div>
                    {isActive && <CornerDownLeft className="w-3.5 h-3.5 shrink-0 opacity-90" />}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 bg-slate-50/60 flex items-center justify-between text-[11px] text-slate-500">
          <span>↑ ↓ เลือกเมนู · Enter เพื่อเปิด · Esc ปิด</span>
          <span className="font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
