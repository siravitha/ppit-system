import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Upload,
  ScanLine,
  MinusCircle,
  Clock,
  FileCheck2,
  Plus,
  Trash2,
  FolderOpen
} from 'lucide-react';
import { CHECKLIST_ITEMS, evaluateContractChecklist } from '../utils/checklist';
import { apiRequest } from '../../../client/src/api';

export default function ContractChecklistPanel({
  contract = {},
  attachments = [],
  checklistState,
  onChangeChecklist,
  queuedFiles = {},
  onQueueFile,
  onDirectUpload, // optional async (docType, file, inboxFile) => void for existing contracts
  notify
}) {
  const [customTitle, setCustomTitle] = useState('');
  const [scanInboxOpenFor, setScanInboxOpenFor] = useState(null);
  const [scanFiles, setScanFiles] = useState([]);
  const [scanDir, setScanDir] = useState('');
  const [loadingInbox, setLoadingInbox] = useState(false);

  const evalResult = evaluateContractChecklist(contract, attachments, checklistState, queuedFiles);
  const itemsMap = evalResult.items;
  const customItems = evalResult.customItems || [];

  function setItemStatus(key, status) {
    const next = {
      items: {
        ...itemsMap,
        [key]: { ...(itemsMap[key] || {}), status }
      },
      customItems
    };
    onChangeChecklist?.(next);
  }

  function addCustomItem() {
    const label = customTitle.trim();
    if (!label) return;
    const next = {
      items: itemsMap,
      customItems: [...customItems, { key: label, label, phase: 1, status: 'pending' }]
    };
    onChangeChecklist?.(next);
    setCustomTitle('');
  }

  function updateCustomStatus(idx, status) {
    const nextCustom = customItems.map((c, i) => (i === idx ? { ...c, status } : c));
    onChangeChecklist?.({ items: itemsMap, customItems: nextCustom });
  }

  function removeCustomItem(idx) {
    const nextCustom = customItems.filter((_, i) => i !== idx);
    onChangeChecklist?.({ items: itemsMap, customItems: nextCustom });
  }

  async function openScanInbox(docKey) {
    setScanInboxOpenFor(docKey);
    setLoadingInbox(true);
    try {
      const res = await apiRequest('/api/contracts/scan-inbox');
      setScanFiles(res.files || []);
      setScanDir(res.dir || '');
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoadingInbox(false);
    }
  }

  async function handlePickScanFile(docKey, fileName) {
    if (onDirectUpload) {
      await onDirectUpload(docKey, null, fileName);
      setScanInboxOpenFor(null);
    } else {
      onQueueFile?.(docKey, { inboxFile: fileName, name: fileName });
      setItemStatus(docKey, 'uploaded');
      setScanInboxOpenFor(null);
    }
  }

  async function handleFileSelect(docKey, fileObj) {
    if (!fileObj) return;
    if (onDirectUpload) {
      await onDirectUpload(docKey, fileObj, null);
    } else {
      onQueueFile?.(docKey, fileObj);
      setItemStatus(docKey, 'uploaded');
    }
  }

  const phase1Items = CHECKLIST_ITEMS.filter((i) => i.phase === 1);
  const phase2Items = CHECKLIST_ITEMS.filter((i) => i.phase === 2);
  const totalDone = evalResult.phase1Done + evalResult.phase2Done;
  const totalItems = evalResult.phase1Total + evalResult.phase2Total;
  const isComplete = evalResult.completeness_status === 'สมบูรณ์';

  function renderChecklistRow(item) {
    const st = itemsMap[item.key]?.status || 'pending';
    const queued = queuedFiles?.[item.key];
    const isReq =
      item.required ||
      (item.requiredByGuarantee && contract.guarantee_type === item.requiredByGuarantee);

    return (
      <div
        key={item.key}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-slate-200"
      >
        <div className="flex items-center gap-2 min-w-0">
          {st === 'uploaded' || st === 'in_main_pdf' ? (
            <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : st === 'na' ? (
            <MinusCircle className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-800 truncate">
              {item.label}
              {isReq && (
                <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-rose-50 text-rose-600 border border-rose-200">
                  จำเป็น
                </span>
              )}
            </div>
            {queued && (
              <div className="text-[11px] text-emerald-700 truncate">ไฟล์ที่เลือก: {queued.name}</div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer border border-indigo-200">
            <Upload className="w-3 h-3" />
            แนบไฟล์
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => handleFileSelect(item.key, e.target.files?.[0])}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => openScanInbox(item.key)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg bg-cyan-50 text-cyan-800 hover:bg-cyan-100 cursor-pointer border border-cyan-200"
            title="ดึงไฟล์จากโฟลเดอร์เครื่องสแกน"
          >
            <ScanLine className="w-3 h-3" />
            จากเครื่องสแกน
          </button>
          <select
            value={st}
            onChange={(e) => setItemStatus(item.key, e.target.value)}
            className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="pending">รอเอกสาร (ข้ามก่อน)</option>
            <option value="uploaded">มีไฟล์แนบแล้ว</option>
            <option value="in_main_pdf">อยู่ใน PDF หลัก</option>
            <option value="na">ไม่มี / ไม่ใช้ (N/A)</option>
          </select>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      {/* Completeness Summary Banner */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border ${
          isComplete ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isComplete ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="text-xs font-bold">
              สถานะความสมบูรณ์ของสัญญา: {evalResult.completeness_status}
              <span className="ml-2 font-normal opacity-80">
                ({totalDone}/{totalItems} รายการ)
              </span>
            </div>
            {!isComplete && (
              <div className="text-[11px] mt-0.5 text-amber-800">
                {evalResult.missingRequired.length > 0 && (
                  <span>ยังขาดเอกสารจำเป็น: {evalResult.missingRequired.join(', ')} </span>
                )}
                {!evalResult.hasCoreFields && (
                  <span>• กรุณากรอกเลขที่สัญญา, หน่วยงาน, มูลค่า, วันลงนามให้ครบ</span>
                )}
                <span className="block opacity-80">(สามารถบันทึกสัญญาไว้ก่อน แล้วมาอัปโหลดเพิ่มเติมภายหลังได้)</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Checklist Rows */}
      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide px-1 pt-0.5">
          เอกสารเริ่มต้นสัญญา ({evalResult.phase1Done}/{evalResult.phase1Total})
        </div>
        {phase1Items.map(renderChecklistRow)}

        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide px-1 pt-2 border-t border-slate-200/80">
          ส่งมอบ / ตรวจรับ / การเงิน ({evalResult.phase2Done}/{evalResult.phase2Total})
        </div>
        {phase2Items.map(renderChecklistRow)}

        {/* Custom Items */}
        {customItems.length > 0 && (
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide px-1 pt-2 border-t border-slate-200/80">
            หัวข้อเพิ่มเติม ({customItems.length})
          </div>
        )}
        {customItems.map((c, idx) => (
          <div key={idx} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-indigo-200">
            <span className="text-xs font-medium text-slate-800">{c.label}</span>
            <div className="flex items-center gap-1.5">
              <select
                value={c.status || 'pending'}
                onChange={(e) => updateCustomStatus(idx, e.target.value)}
                className="px-2 py-1 text-[11px] rounded-lg border border-slate-300 bg-white"
              >
                <option value="pending">รอเอกสาร</option>
                <option value="uploaded">มีไฟล์แล้ว</option>
                <option value="na">ไม่มี (N/A)</option>
              </select>
              <button type="button" onClick={() => removeCustomItem(idx)} className="p-1 text-rose-500 hover:bg-rose-50 rounded">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Custom Checklist Item */}
      <div className="flex gap-2 pt-1">
        <input
          type="text"
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder="เพิ่มหัวข้อเอกสารเพิ่มเติมเอง (ถ้ามี)..."
          className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
        />
        <button
          type="button"
          onClick={addCustomItem}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          เพิ่มหัวข้อ
        </button>
      </div>

      {/* Scan Inbox Picker Drawer */}
      {scanInboxOpenFor && (
        <div className="p-3 rounded-xl bg-white border border-cyan-300 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-900">
              <FolderOpen className="w-4 h-4 text-cyan-600" />
              เลือกไฟล์จากโฟลเดอร์สแกน ({scanDir || 'uploads/scan_inbox'}) — สำหรับ "{scanInboxOpenFor}"
            </div>
            <button type="button" onClick={() => setScanInboxOpenFor(null)} className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer">
              ปิด
            </button>
          </div>
          {loadingInbox ? (
            <div className="text-xs text-slate-500 py-2">กำลังอ่านรายการไฟล์จากเครื่องสแกน...</div>
          ) : scanFiles.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              ยังไม่มีไฟล์ PDF/รูปภาพในโฟลเดอร์สแกน ({scanDir}) — นำไฟล์ที่สแกนมาวางในโฟลเดอร์นี้แล้วกดรีเฟรช
            </div>
          ) : (
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
              {scanFiles.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => handlePickScanFile(scanInboxOpenFor, f.name)}
                  className="w-full flex items-center justify-between py-1.5 px-2 text-left text-xs hover:bg-cyan-50 rounded cursor-pointer"
                >
                  <span className="font-medium text-slate-800 truncate">{f.name}</span>
                  <span className="text-[11px] text-slate-500 shrink-0 ml-2">
                    {(f.size / 1024).toFixed(0)} KB
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
