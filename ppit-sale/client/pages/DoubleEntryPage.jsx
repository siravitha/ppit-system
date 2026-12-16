import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Printer,
  BookOpen,
  Scale,
  AlertCircle,
  CheckCircle2,
  X,
  FileText,
} from 'lucide-react';
import DoubleEntryPrintModal from '../components/DoubleEntryPrintModal';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { fetchCentralSettings } from '../../../client/src/utils/centralData';
import { apiRequest } from '../../../client/src/api';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

const JOURNAL_TYPES = [
  { value: 'sale',       label: 'ขาย (Sales Journal)' },
  { value: 'purchase',   label: 'ซื้อ (Purchases Journal)' },
  { value: 'revenue',    label: 'รายได้ (Revenue Journal)' },
  { value: 'expense',    label: 'ค่าใช้จ่าย (Expense Journal)' },
  { value: 'adjustment', label: 'ปรับปรุง (Adjusting Entry)' },
  { value: 'closing',    label: 'ปิดงวด (Closing Entry)' },
  { value: 'general',    label: 'ทั่วไป (General Journal)' },
];

const TYPE_BADGE = {
  sale:       'bg-emerald-50 text-emerald-800 border-emerald-200',
  purchase:   'bg-sky-50 text-sky-800 border-sky-200',
  revenue:    'bg-violet-50 text-violet-800 border-violet-200',
  expense:    'bg-rose-50 text-rose-800 border-rose-200',
  adjustment: 'bg-amber-50 text-amber-800 border-amber-200',
  closing:    'bg-slate-100 text-slate-700 border-slate-200',
  general:    'bg-slate-50 text-slate-700 border-slate-200',
};

export default function DoubleEntryPage({ currentUser, notify }) {
  const [doc, setDoc] = useState({
    journal_no: '',
    journal_type: 'general',
    date: new Date().toISOString().slice(0, 10),
    source_ref: '',
    prepared_by: currentUser?.username || currentUser?.name || '',
    approved_by: '',
    narration: '',
    lines: [{ code: '', name: '', description: '', debit: '', credit: '' }],
  });
  const [accounts, setAccounts] = useState([]);
  const [settings, setSettings] = useState({});
  const [showPrint, setShowPrint] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    fetchCentralSettings().then(s => active && setSettings(s || {})).catch(() => {});
    apiRequest('/api/erp/accounts?active_only=1')
      .then(res => active && setAccounts(res?.data || res?.accounts || []))
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const totals = useMemo(() => {
    const d = doc.lines.reduce((a, l) => a + (Number(l.debit) || 0), 0);
    const c = doc.lines.reduce((a, l) => a + (Number(l.credit) || 0), 0);
    return {
      debit: d,
      credit: c,
      diff: Math.abs(d - c),
      balanced: Math.abs(d - c) < 0.001,
      empty: doc.lines.length === 0,
    };
  }, [doc.lines]);

  function updateLine(idx, key, val) {
    setDoc(prev => {
      const lines = prev.lines.map((l, i) => {
        if (i !== idx) return l;
        const updated = { ...l, [key]: val };
        if (key === 'code') {
          const acc = accounts.find(a => String(a.code) === String(val));
          updated.name = acc?.name || '';
        }
        if (key === 'debit') updated.credit = '';
        if (key === 'credit') updated.debit = '';
        return updated;
      });
      return { ...prev, lines };
    });
  }

  function addLine() {
    setDoc(prev => ({
      ...prev,
      lines: [...prev.lines, { code: '', name: '', description: '', debit: '', credit: '' }],
    }));
  }

  function removeLine(idx) {
    setDoc(prev => ({ ...prev, lines: prev.lines.filter((_, i) => i !== idx) }));
  }

  function updateHeader(key, val) {
    setDoc(prev => ({ ...prev, [key]: val }));
  }

  async function handleSave() {
    if (!doc.journal_no.trim()) { notify?.('กรุณากรอกเลขที่ใบสำคัญ', 'error'); return; }
    if (!doc.date) { notify?.('กรุณาเลือกวันที่', 'error'); return; }
    if (doc.lines.length === 0) { notify?.('กรุณาเพิ่มรายการอย่างน้อย 1 รายการ', 'error'); return; }
    if (!totals.balanced) { notify?.(`ไม่ Balance — Diff ฿${formatCurrency(totals.diff)}`, 'error'); return; }
    setSaving(true);
    try {
      await apiRequest('/api/erp/journals', {
        method: 'POST',
        body: JSON.stringify({
          ...doc,
          debit_total: totals.debit,
          credit_total: totals.credit,
          created_by: currentUser?.id || currentUser?.username,
        }),
      });
      notify?.(`บันทึกใบสำคัญรายวัน ${doc.journal_no} เรียบร้อยแล้ว`, 'success');
      setDoc({
        journal_no: '',
        journal_type: 'general',
        date: new Date().toISOString().slice(0, 10),
        source_ref: '',
        prepared_by: currentUser?.username || '',
        approved_by: '',
        narration: '',
        lines: [{ code: '', name: '', description: '', debit: '', credit: '' }],
      });
    } catch (err) {
      notify?.(err.message || 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  }
  const typeBadge = TYPE_BADGE[doc.journal_type] || TYPE_BADGE.general;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-50 border border-indigo-200"><BookOpen className="w-5 h-5 text-indigo-700" /></div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">ใบสำคัญรายวัน (Double-Entry Journal)</h1>
            <p className="text-[11.5px] text-slate-500 mt-0.5">บันทึกบัญชีรายวันแบบคู่ — Debit ต้องเท่ากับ Credit</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${typeBadge}`}>{JOURNAL_TYPES.find(t => t.value === doc.journal_type)?.label}</span>
          <button onClick={addLine} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"><Plus className="w-3.5 h-3.5" /> เพิ่มรายการ</button>
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-2">
          <FileText className="w-3.5 h-3.5 text-slate-400" /><span className="text-[11.5px] font-semibold text-slate-600 uppercase tracking-wide">ข้อมูลหัวใบสำคัญ</span>
        </div>
        <div className="p-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <div><label htmlFor="jv-journal-no" className="block text-[11.5px] font-semibold text-slate-600 mb-1">เลขที่ใบสำคัญ *</label>
            <input id="jv-journal-no" type="text" value={doc.journal_no} onChange={e => updateHeader('journal_no', e.target.value)} placeholder="JV-2568-001" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors" /></div>
          <div><label htmlFor="jv-type" className="block text-[11.5px] font-semibold text-slate-600 mb-1">ประเภทใบสำคัญ</label>
            <select id="jv-type" value={doc.journal_type} onChange={e => updateHeader('journal_type', e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors">
              {JOURNAL_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select></div>
          <div><label htmlFor="jv-date" className="block text-[11.5px] font-semibold text-slate-600 mb-1">วันที่ *</label>
            <input id="jv-date" type="date" value={doc.date} onChange={e => updateHeader('date', e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors" /></div>
          <div><label htmlFor="jv-source" className="block text-[11.5px] font-semibold text-slate-600 mb-1">อ้างอิงต้นทาง</label>
            <input id="jv-source" type="text" value={doc.source_ref} onChange={e => updateHeader('source_ref', e.target.value)} placeholder="SO-2568-0042" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors" /></div>
          <div><label htmlFor="jv-narration" className="block text-[11.5px] font-semibold text-slate-600 mb-1">หมายเหตุ</label>
            <input id="jv-narration" type="text" value={doc.narration} onChange={e => updateHeader('narration', e.target.value)} placeholder="ขายสินค้า / รับเงิน…" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors" /></div>
        </div>
        <div className="px-5 pb-4 grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
          <div><label htmlFor="jv-prepared" className="block text-[11.5px] font-semibold text-slate-600 mb-1">ผู้บันทึก</label>
            <input id="jv-prepared" type="text" value={doc.prepared_by} onChange={e => updateHeader('prepared_by', e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors" /></div>
          <div><label htmlFor="jv-approved" className="block text-[11.5px] font-semibold text-slate-600 mb-1">ผู้อนุมัติ</label>
            <input id="jv-approved" type="text" value={doc.approved_by} onChange={e => updateHeader('approved_by', e.target.value)} placeholder="ระบุชื่อ" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-colors" /></div>
          <div className="flex items-end gap-2">
            <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-60 transition-colors">
              <CheckCircle2 className="w-3.5 h-3.5" />{saving ? 'กำลังบันทึก…' : 'บันทึกใบสำคัญ'}
            </button>
          </div>
          <div className="flex items-end gap-2">
            <button onClick={() => setShowPrint(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors">
              <Printer className="w-3.5 h-3.5" /> พรีวิว & พิมพ์ A4
            </button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2"><Scale className="w-3.5 h-3.5 text-slate-400" /><span className="text-[11.5px] font-semibold text-slate-600 uppercase tracking-wide">รายการบัญชี (Journal Lines)</span></div>
          <span className={`text-[11px] font-bold flex items-center gap-1 ${totals.balanced ? 'text-emerald-700' : 'text-rose-600'}`}>
            {totals.balanced ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}{totals.balanced ? 'Balance' : `Diff ฿${formatCurrency(totals.diff)}`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="bg-slate-50 border-b border-slate-100">
              <th className="px-3 py-2.5 text-left w-8 text-slate-400 font-medium">#</th>
              <th className="px-3 py-2.5 text-left w-24 text-slate-600 font-semibold">บัญชี</th>
              <th className="px-3 py-2.5 text-left text-slate-600 font-semibold">ชื่อบัญชี</th>
              <th className="px-3 py-2.5 text-left text-slate-600 font-semibold">รายละเอียด</th>
              <th className="px-3 py-2.5 text-right w-28 text-slate-600 font-semibold">Debit</th>
              <th className="px-3 py-2.5 text-right w-28 text-slate-600 font-semibold">Credit</th>
              <th className="px-3 py-2.5 w-8" />
            </tr></thead>
            <tbody className="divide-y divide-slate-50">
              {doc.lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-slate-50/40">
                  <td className="px-3 py-2 text-slate-400">{idx + 1}</td>
                  <td className="px-3 py-2"><input type="text" value={line.code} onChange={e => updateLine(idx, 'code', e.target.value)} placeholder="1100" className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40" /></td>
                  <td className="px-3 py-2"><input type="text" value={line.name} onChange={e => updateLine(idx, 'name', e.target.value)} placeholder="เงินฝาก / ลูกหนี้…" className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40" /></td>
                  <td className="px-3 py-2"><input type="text" value={line.description} onChange={e => updateLine(idx, 'description', e.target.value)} placeholder="รายละเอียด…" className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40" /></td>
                  <td className="px-3 py-2"><input type="number" min="0" value={line.debit} onChange={e => updateLine(idx, 'debit', e.target.value)} placeholder="0.00" className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-right font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40" /></td>
                  <td className="px-3 py-2"><input type="number" min="0" value={line.credit} onChange={e => updateLine(idx, 'credit', e.target.value)} placeholder="0.00" className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-right font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40" /></td>
                  <td className="px-3 py-2"><button onClick={() => removeLine(idx)} disabled={doc.lines.length <= 1} className="p-1 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="bg-slate-50 border-t-2 border-slate-200">
              <td colSpan={4} className="px-3 py-2.5 text-right"><span className="text-[11.5px] font-bold text-slate-700">รวม (Total)</span></td>
              <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-slate-900 font-mono">฿{formatCurrency(totals.debit)}</span></td>
              <td className="px-3 py-2.5 text-right"><span className={`text-xs font-bold font-mono ${totals.balanced ? 'text-emerald-700' : 'text-rose-600'}`}>฿{formatCurrency(totals.credit)}</span></td>
              <td />
            </tr></tfoot>
          </table>
        </div>
        <div className="px-5 py-3 flex items-center justify-between border-t border-slate-100">
          <button onClick={addLine} className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"><Plus className="w-3.5 h-3.5" /> เพิ่มรายการบัญชี</button>
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border ${totals.balanced ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
            {totals.balanced ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
            {totals.balanced ? `Balance — Debit = Credit = ฿${formatCurrency(totals.debit)}` : `ไม่ Balance — Diff ฿${formatCurrency(totals.diff)}`}
          </div>
        </div>
      </div>
      {showPrint && <DoubleEntryPrintModal doc={doc} settings={settings} onClose={() => setShowPrint(false)} />}
    </div>
  );
}
