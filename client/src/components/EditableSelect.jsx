import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X, ChevronDown } from 'lucide-react';
import { apiRequest } from '../api';

let cachedOptions = null;
let inflightPromise = null;
const listeners = new Set();

function notifyListeners(nextOptions) {
  cachedOptions = nextOptions;
  for (const fn of listeners) fn(nextOptions);
}

async function fetchMasterOptions(force = false) {
  if (!force && cachedOptions) return cachedOptions;
  if (!force && inflightPromise) return inflightPromise;
  inflightPromise = apiRequest('/api/master-options')
    .then((res) => {
      const opts = res?.options || {};
      notifyListeners(opts);
      return opts;
    })
    .catch(() => cachedOptions || {})
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

export default function EditableSelect({
  groupKey,
  value = '',
  onChange,
  label,
  title,
  placeholder = '— เลือกรายการ —',
  required = false,
  disabled = false,
  canEdit = true,
  mode = 'select', // 'select' | 'preset'
  className = 'w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white',
  labelClassName = 'block text-xs font-semibold text-slate-700',
  notify
}) {
  const [optionsMap, setOptionsMap] = useState(cachedOptions || {});
  const [managerOpen, setManagerOpen] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handler = (next) => setOptionsMap(next || {});
    listeners.add(handler);
    fetchMasterOptions().then((opts) => setOptionsMap(opts || {}));
    return () => listeners.delete(handler);
  }, []);

  const items = Array.isArray(optionsMap[groupKey]) ? optionsMap[groupKey] : [];

  async function saveItems(nextItems) {
    setSaving(true);
    try {
      const res = await apiRequest(`/api/master-options/${encodeURIComponent(groupKey)}`, {
        method: 'PUT',
        body: { items: nextItems }
      });
      const updated = res?.options || { ...optionsMap, [groupKey]: nextItems };
      notifyListeners(updated);
      return true;
    } catch (err) {
      notify?.(err.message || 'ไม่สามารถบันทึกตัวเลือกได้', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleAdd(e) {
    e.preventDefault();
    const trimmed = newItem.trim();
    if (!trimmed) return;
    if (items.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
      notify?.('มีรายการนี้อยู่แล้ว', 'error');
      return;
    }
    const nextItems = [...items, trimmed];
    const ok = await saveItems(nextItems);
    if (ok) {
      setNewItem('');
      onChange?.(trimmed);
      notify?.(`เพิ่ม "${trimmed}" แล้ว`);
    }
  }

  async function handleDelete(target) {
    const nextItems = items.filter((v) => v !== target);
    const ok = await saveItems(nextItems);
    if (ok) {
      if (mode === 'select' && value === target) {
        onChange?.('');
      }
      notify?.(`ลบ "${target}" แล้ว`);
    }
  }

  return (
    <div>
      {(label || canEdit) && (
        <div className="flex items-center justify-between gap-1.5 mb-1">
          {label ? (
            <label className={labelClassName}>
              {label}
              {required ? ' *' : ''}
            </label>
          ) : (
            <span />
          )}
          {canEdit && !disabled && (
            <button
              type="button"
              onClick={() => {
                setNewItem('');
                setManagerOpen(true);
              }}
              className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer shrink-0"
            >
              + เพิ่ม/ลบ
            </button>
          )}
        </div>
      )}

      <div className="relative">
        <select
          value={mode === 'preset' ? '' : value || ''}
          onChange={(e) => {
            const val = e.target.value;
            if (mode === 'preset' && !val) return;
            onChange?.(val);
          }}
          required={mode === 'select' ? required : false}
          disabled={disabled}
          className={`${className} appearance-none pr-9`}
        >
          <option value="">{placeholder}</option>
          {items.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
          {mode === 'select' && value && !items.includes(value) && (
            <option value={value}>{value}</option>
          )}
        </select>
        <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      </div>

      {managerOpen && (
        <div
          className="modal-backdrop-hd z-[70]"
          role="dialog"
          aria-modal="true"
          aria-label={title || `จัดการรายการ ${label || groupKey}`}
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-sm font-bold text-slate-900">
                {title || `จัดการรายการ: ${label || groupKey}`}
              </span>
              <button
                type="button"
                onClick={() => setManagerOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAdd(e);
                    }
                  }}
                  placeholder="พิมพ์ชื่อรายการใหม่..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่ม
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {items.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-slate-400">ยังไม่มีรายการ</div>
                ) : (
                  items.map((item) => (
                    <div key={item} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="text-slate-800 truncate">{item}</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleDelete(item)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-40 cursor-pointer shrink-0"
                        title="ลบรายการ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
