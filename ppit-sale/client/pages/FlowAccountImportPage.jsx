import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Database,
  BookOpen,
  Receipt,
  FileInput,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency } from '../../../client/src/utils/format';

const KIND_LABELS = {
  journal: { label: 'สมุดรายวัน (GL)', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  ar: { label: 'ลูกหนี้ค้างรับ (AR)', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ap: { label: 'เจ้าหนี้ค้างจ่าย (AP)', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  pdf_zip: { label: 'คลัง PDF (.zip)', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
  unknown: { label: 'ไม่รู้จักรูปแบบ', badge: 'bg-rose-50 text-rose-700 border-rose-200' }
};

export default function FlowAccountImportPage({ notify }) {
  const [files, setFiles] = useState([]);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [importResult, setImportResult] = useState(null);

  function handleFileChange(e) {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    setFiles((prev) => {
      const map = new Map(prev.map((f) => [f.name, f]));
      for (const f of selected) map.set(f.name, f);
      return Array.from(map.values());
    });
    setPreviewData(null);
    setImportResult(null);
    e.target.value = '';
  }

  function removeFile(name) {
    setFiles((prev) => prev.filter((f) => f.name !== name));
    setPreviewData(null);
    setImportResult(null);
  }

  async function handlePreview() {
    if (files.length === 0) {
      notify?.('กรุณาเลือกไฟล์ Excel จาก FlowAccount อย่างน้อย 1 ไฟล์', 'error');
      return;
    }
    setPreviewing(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      for (const f of files) fd.append('files', f);
      const res = await apiRequest('/api/sale/flowaccount/preview', { method: 'POST', body: fd });
      setPreviewData(res);
      notify?.(`ตรวจสอบ ${files.length} ไฟล์เรียบร้อยแล้ว`);
    } catch (err) {
      notify?.(err.message || 'ตรวจสอบไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setPreviewing(false);
    }
  }

  async function handleImport() {
    if (files.length === 0) return;
    setImporting(true);
    try {
      const fd = new FormData();
      for (const f of files) fd.append('files', f);
      const res = await apiRequest('/api/sale/flowaccount/import', { method: 'POST', body: fd });
      setImportResult(res);
      setPreviewData(null);
      notify?.('นำเข้าข้อมูลจาก FlowAccount เรียบร้อยแล้ว');
    } catch (err) {
      notify?.(err.message || 'นำเข้าข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setImporting(false);
    }
  }

  const s = previewData?.summary;
  const hasBalancedWarning = s && (s.unbalanced_entries > 0 || Math.abs(s.total_debit - s.total_credit) >= 0.01);

  return (
    <div className="page-fit-hd">
      <div className="card-fit-hd p-4 sm:p-6 space-y-5 overflow-y-auto">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-bold text-indigo-950 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600 shrink-0" />
              นำเข้าข้อมูลจาก FlowAccount (Excel Multi-File Importer)
            </h2>
            <p className="text-xs text-indigo-900/80 leading-relaxed">
              รองรับการอัปโหลดพร้อมกันทั้ง <strong>สมุดรายวัน 5 เล่ม</strong> (รายวันรับ / จ่าย / ขาย / ซื้อ / ทั่วไป),{' '}
              <strong>รายงานลูกหนี้ตามเอกสาร (AR)</strong> และ <strong>รายงานเจ้าหนี้ตามเอกสาร (AP)</strong>{' '}
              โดยระบบจะสร้างจุดสำรอง (pre-import) ให้อัตโนมัติ, สร้างรหัสบัญชี 5 หลัก + คู่ค้าที่ยังไม่มีให้ครบ และนำเข้า AR/AP แบบไม่ลง GL ซ้ำ
            </p>
          </div>
        </div>

        {/* File Picker */}
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-3">
          <label className="inline-flex items-center justify-center gap-2 min-h-11 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer shadow-xs">
            <Upload className="w-4 h-4" />
            เลือกไฟล์ Excel (.xlsx) หรือ PDF Archive (.zip) จาก FlowAccount
            <input type="file" accept=".xlsx,.zip" multiple onChange={handleFileChange} className="hidden" />
          </label>
          <p className="text-[11px] text-slate-500">รองรับทั้งไฟล์ .xlsx (สมุดรายวัน 5 เล่ม / AR / AP) และ .zip (ชุดไฟล์ PDF เอกสาร) สูงสุดครั้งละ 20 ไฟล์</p>

          {files.length > 0 && (
            <div className="pt-2 flex flex-wrap justify-center gap-2 text-left">
              {files.map((f) => (
                <span
                  key={f.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 shadow-2xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate max-w-[240px]">{f.name}</span>
                  <button
                    type="button"
                    onClick={() => removeFile(f.name)}
                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="เอาไฟล์ออก"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {files.length > 0 && (
            <div className="pt-2 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                disabled={previewing || importing}
                onClick={handlePreview}
                className="btn-secondary min-h-11"
              >
                <Database className="w-4 h-4 text-indigo-600" />
                {previewing ? 'กำลังตรวจสอบไฟล์...' : '1. ตรวจสอบและ Preview ข้อมูล'}
              </button>
              {previewData && (
                <button
                  type="button"
                  disabled={importing || previewing}
                  onClick={handleImport}
                  className="btn-primary min-h-11 bg-emerald-600 hover:bg-emerald-700"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {importing ? 'กำลังสำรองและนำเข้าข้อมูล...' : '2. ยืนยันนำเข้าข้อมูลจริง'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Preview Summary */}
        {previewData && s && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600" /> สมุดรายวัน (GL)
                </div>
                <div className="text-lg font-bold font-mono text-slate-900">{s.journal_entries.toLocaleString()} ใบ</div>
                <div className="text-[11px] text-slate-500">
                  {s.journal_lines.toLocaleString()} บรรทัด · ซ้ำข้าม {s.journal_duplicates.toLocaleString()}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">สมดุลเดบิต / เครดิต</div>
                <div className="text-sm font-bold font-mono text-indigo-700">Dr ฿{formatCurrency(s.total_debit)}</div>
                <div className="text-sm font-bold font-mono text-emerald-700">Cr ฿{formatCurrency(s.total_credit)}</div>
                {hasBalancedWarning ? (
                  <div className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> พบใบที่ไม่สมดุล {s.unbalanced_entries} ใบ
                  </div>
                ) : (
                  <div className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> ยอดเดบิต = เครดิต 100%
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-emerald-600" /> ลูกหนี้ค้างรับ (AR)
                </div>
                <div className="text-lg font-bold font-mono text-slate-900">{s.ar_docs.toLocaleString()} ใบ</div>
                <div className="text-[11px] font-mono text-emerald-700 font-semibold">
                  ค้างรับ ฿{formatCurrency(s.ar_total_balance)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                  <FileInput className="w-3.5 h-3.5 text-amber-600" /> เจ้าหนี้ (AP) / PDF (.zip)
                </div>
                <div className="text-lg font-bold font-mono text-slate-900">
                  {s.ap_docs.toLocaleString()} AP {s.pdf_total > 0 ? `/ ${s.pdf_total} PDF` : ''}
                </div>
                <div className="text-[11px] font-mono text-amber-700 font-semibold">
                  ค้างจ่าย ฿{formatCurrency(s.ap_total_balance)}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="text-xs font-bold text-slate-800">
                รายละเอียดไฟล์ ({previewData.files?.length || 0} ไฟล์) · จะสร้างรหัสบัญชีใหม่ {s.new_coa_count} รหัส และคู่ค้าใหม่{' '}
                {s.new_partners_count} ราย
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {(previewData.files || []).map((f, idx) => {
                  const meta = KIND_LABELS[f.kind] || KIND_LABELS.unknown;
                  return (
                    <div key={idx} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{f.filename}</div>
                        <div className="text-[11px] text-slate-500">ชีต: {f.sheetName || '-'}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badge}`}>
                          {meta.label}
                        </span>
                        {f.error ? (
                          <span className="text-rose-600 font-semibold">{f.error}</span>
                        ) : (
                          <span className="font-mono text-slate-700">
                            ใหม่ {f.newCount} / ซ้ำ {f.duplicateCount}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Import Result */}
        {importResult && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 text-xs text-emerald-950">
            <div className="font-bold text-sm flex items-center gap-2 text-emerald-800">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              นำเข้าข้อมูลจาก FlowAccount สำเร็จเรียบร้อยแล้ว
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 font-mono">
              <div>ผังบัญชีใหม่: <strong>{importResult.imported?.coa_created || 0}</strong></div>
              <div>คู่ค้า/ลูกค้าใหม่: <strong>{importResult.imported?.partners_created || 0}</strong></div>
              <div>สมุดรายวัน: <strong>{importResult.imported?.journal_entries || 0}</strong> ใบ ({importResult.imported?.journal_lines || 0} บรรทัด)</div>
              <div>บิลลูกหนี้ AR: <strong>{importResult.imported?.ar_docs || 0}</strong> ใบ</div>
              <div>บิลเจ้าหนี้ AP: <strong>{importResult.imported?.ap_docs || 0}</strong> ใบ</div>
              <div>ไฟล์ PDF แนบ/เก็บประวัติ: <strong>{(importResult.imported?.pdf_attached || 0) + (importResult.imported?.pdf_archived || 0)}</strong> ฉบับ</div>
              {importResult.safety_backup && (
                <div>ไฟล์สำรอง: <strong>{importResult.safety_backup}</strong></div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
