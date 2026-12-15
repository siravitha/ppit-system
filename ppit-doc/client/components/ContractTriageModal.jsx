import React, { useEffect, useState } from 'react';
import { X, ArrowRight, CheckCircle2, FileText, Sparkles, Scissors, Plus, Trash2 } from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { GUARANTEE_TYPES } from '../../../client/src/utils/format';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

const SECTION_TYPES = [
  'แจ้งมาลงนามในสัญญาซื้อขายคอมพิวเตอร์',
  'สัญญา',
  'ใบเสร็จรับเงินค้ำประกัน',
  'หนังสือค้ำประกัน LG',
  'เอกสารแนบท้ายสัญญา',
  'สเปค',
  'แคตตาล็อค'
];

function parseSections(jsonStr) {
  if (!jsonStr) return [];
  try {
    const arr = JSON.parse(jsonStr);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export default function ContractTriageModal({ contracts, onClose, onSavedAll, notify }) {
  const reviewList = contracts.filter(
    (c) => c.needs_review || !c.contract_value || !c.sign_date || !c.warranty_end_date || !c.doc_sections_json
  );
  const [idx, setIdx] = useState(0);
  const [pdfUrl, setPdfUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [splitBusy, setSplitBusy] = useState(false);
  const [activeTab, setActiveTab] = useState('sections'); // 'sections' | 'fields'

  const current = reviewList[idx];

  const [sections, setSections] = useState([]);
  const [totalPages, setTotalPages] = useState(0);
  const [form, setForm] = useState({
    contract_value: '',
    sign_date: '',
    delivery_date: '',
    warranty_end_date: '',
    guarantee_type: 'ไม่มี',
    guarantee_amount: '',
    guarantee_book_no: '',
    guarantee_no: '',
    guarantee_bank: ''
  });

  useEffect(() => {
    if (!current) return;
    setForm({
      contract_value: current.contract_value ? String(current.contract_value) : '',
      sign_date: current.sign_date || '',
      delivery_date: current.delivery_date || '',
      warranty_end_date: current.warranty_end_date || '',
      guarantee_type: current.guarantee_type || 'ไม่มี',
      guarantee_amount: current.guarantee_amount ? String(current.guarantee_amount) : '',
      guarantee_book_no: current.guarantee_book_no || '',
      guarantee_no: current.guarantee_no || '',
      guarantee_bank: current.guarantee_bank || ''
    });
    const parsed = parseSections(current.doc_sections_json);
    setSections(parsed.length > 0 ? parsed : [{ doc_type: 'สัญญา', start_page: 1, end_page: current.page_count || 1 }]);
    setTotalPages(current.page_count || 0);
    setPdfUrl('');
    if (current.file_path) {
      buildSecureDownloadUrl(
        '/api/files',
        { path: current.file_path },
        { scope: 'file', target: current.file_path, inline: true }
      )
        .then(setPdfUrl)
        .catch(() => {});
    }
  }, [current?.id]);

  async function handleScanSingleOcr() {
    if (!current) return;
    setOcrBusy(true);
    try {
      const res = await apiRequest(`/api/contracts/${current.id}/scan-ocr`, {
        method: 'POST',
        body: {}
      });
      setTotalPages(res.total_pages || 0);
      if (Array.isArray(res.sections) && res.sections.length > 0) {
        setSections(res.sections);
      }
      if (res.contract) {
        setForm((prev) => ({
          ...prev,
          contract_value: res.contract.contract_value ? String(res.contract.contract_value) : prev.contract_value,
          sign_date: res.contract.sign_date || prev.sign_date,
          delivery_date: res.contract.delivery_date || prev.delivery_date,
          guarantee_type: res.contract.guarantee_type || prev.guarantee_type,
          guarantee_amount: res.contract.guarantee_amount ? String(res.contract.guarantee_amount) : prev.guarantee_amount,
          guarantee_book_no: res.contract.guarantee_book_no || prev.guarantee_book_no,
          guarantee_no: res.contract.guarantee_no || prev.guarantee_no,
          guarantee_bank: res.contract.guarantee_bank || prev.guarantee_bank
        }));
      }
      notify(`สแกน OCR สำเร็จ: พบ ${res.sections?.length || 0} หมวดเอกสาร (${res.total_pages} หน้า)`);
      onSavedAll?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setOcrBusy(false);
    }
  }

  async function handleScanSingleAi() {
    if (!current) return;
    setAiBusy(true);
    try {
      const res = await apiRequest(`/api/contracts/${current.id}/ai-scan`, {
        method: 'POST',
        body: { maxPages: 15 }
      });
      setTotalPages(res.total_pages || 0);
      if (Array.isArray(res.sections) && res.sections.length > 0) {
        setSections(res.sections);
      }
      if (res.contract) {
        setForm((prev) => ({
          ...prev,
          contract_value: res.contract.contract_value ? String(res.contract.contract_value) : prev.contract_value,
          sign_date: res.contract.sign_date || prev.sign_date,
          delivery_date: res.contract.delivery_date || prev.delivery_date,
          guarantee_type: res.contract.guarantee_type || prev.guarantee_type,
          guarantee_amount: res.contract.guarantee_amount ? String(res.contract.guarantee_amount) : prev.guarantee_amount,
          guarantee_book_no: res.contract.guarantee_book_no || prev.guarantee_book_no,
          guarantee_no: res.contract.guarantee_no || prev.guarantee_no,
          guarantee_bank: res.contract.guarantee_bank || prev.guarantee_bank
        }));
      }
      notify(`วิเคราะห์ด้วย AI (${res.model}) สำเร็จ: พบ ${res.sections?.length || 0} หมวดเอกสาร`);
      onSavedAll?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleSplitPdf() {
    if (!current) return;
    setSplitBusy(true);
    try {
      const res = await apiRequest(`/api/contracts/${current.id}/split-sections`, {
        method: 'POST',
        body: { sections }
      });
      notify(`แยกไฟล์ PDF สำเร็จ ${res.attachments?.length || 0} หมวด และบันทึกลงเอกสารแนบแล้ว`);
      onSavedAll?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSplitBusy(false);
    }
  }

  async function handleSaveAndNext(e) {
    e.preventDefault();
    if (!current) return;
    setSaving(true);
    try {
      await apiRequest(`/api/contracts/${current.id}`, {
        method: 'PUT',
        body: {
          ...form,
          guarantee_status:
            form.guarantee_type !== 'ไม่มี' && current.guarantee_status === 'ไม่มี'
              ? 'วางค้ำอยู่'
              : current.guarantee_status,
          needs_review: 0
        }
      });
      notify(`บันทึก ${current.contract_no} เรียบร้อยแล้ว`);
      onSavedAll?.();
      if (idx + 1 < reviewList.length) {
        setIdx(idx + 1);
      } else {
        onClose();
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  function addSectionRow() {
    const lastEnd = sections.length > 0 ? Number(sections[sections.length - 1].end_page || 1) : 0;
    const nextStart = totalPages > 0 ? Math.min(totalPages, lastEnd + 1) : lastEnd + 1;
    setSections([...sections, { doc_type: 'สเปค', start_page: nextStart, end_page: totalPages || nextStart }]);
  }

  function updateSection(i, patch) {
    setSections(sections.map((s, index) => (index === i ? { ...s, ...patch } : s)));
  }

  function removeSection(i) {
    setSections(sections.filter((_, index) => index !== i));
  }

  if (reviewList.length === 0) {
    return (
      <div className="modal-backdrop-hd">
        <div className="bg-white rounded-2xl shadow-2xl p-8 modal-panel-hd-sm text-center space-y-4 animate-modal-in">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <h3 className="font-bold text-slate-900 text-lg">ข้อมูลสัญญาครบถ้วนแล้ว!</h3>
          <p className="text-xs text-slate-500">ไม่มีสัญญาที่รอการตรวจสอบเพิ่มเติมในขณะนี้</p>
          <button onClick={onClose} className="px-5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white cursor-pointer">
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop-hd">
      <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-xl h-[min(92dvh,980px)] animate-modal-in">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-sm">
                ตรวจสอบ & แยกหมวด PDF ({idx + 1} / {reviewList.length} ฉบับ)
                {totalPages > 0 && <span className="ml-2 text-xs font-normal text-slate-500">({totalPages} หน้า)</span>}
              </h2>
              <p className="text-xs text-slate-500 truncate max-w-lg">
                [{current.ref_no || '-'}] {current.contract_no} — {current.agency}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleScanSingleAi}
              disabled={aiBusy || ocrBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${aiBusy ? 'animate-spin' : ''}`} />
              {aiBusy ? 'AI กำลังอ่าน...' : 'วิเคราะห์ด้วย AI (DGX)'}
            </button>
            <button
              type="button"
              onClick={handleScanSingleOcr}
              disabled={ocrBusy || aiBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${ocrBusy ? 'animate-spin' : ''}`} />
              {ocrBusy ? 'กำลังสแกน OCR...' : 'สแกน OCR ฉบับนี้'}
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Split-Screen Content */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Left: Inline PDF */}
          <div className="lg:w-[56%] h-72 lg:h-auto bg-slate-100 border-b lg:border-b-0 lg:border-r border-slate-200">
            {pdfUrl ? (
              <iframe src={pdfUrl} title={current.contract_no} className="w-full h-full border-0" />
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                กำลังโหลดไฟล์ PDF...
              </div>
            )}
          </div>

          {/* Right: Tabs for Sections & Fields */}
          <form onSubmit={handleSaveAndNext} className="flex-1 p-5 overflow-y-auto flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex gap-2 border-b border-slate-200 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('sections')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    activeTab === 'sections' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  1. แยกหมวดเอกสาร ({sections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('fields')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    activeTab === 'fields' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  2. ข้อมูลสัญญา & หลักประกัน
                </button>
              </div>

              {activeTab === 'sections' ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
                    ระบุช่วงเลขหน้าของเอกสารแต่ละหมวดในไฟล์นี้ (เช่น สัญญา, ใบเสร็จรับเงินค้ำประกัน, หนังสือค้ำประกัน LG, เอกสารแนบท้ายสัญญา, สเปค, แคตตาล็อค) แล้วกด <strong>แยกไฟล์เก็บเป็นเอกสารแนบ</strong>
                  </div>

                  <div className="space-y-2 max-h-[46vh] overflow-y-auto pr-1">
                    {sections.map((sec, i) => (
                      <div key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60">
                        <select
                          value={sec.doc_type}
                          onChange={(e) => updateSection(i, { doc_type: e.target.value })}
                          className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white font-medium"
                        >
                          {SECTION_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1 text-xs text-slate-600">
                          <span>หน้า</span>
                          <input
                            type="number"
                            min={1}
                            max={totalPages || 9999}
                            value={sec.start_page}
                            onChange={(e) => updateSection(i, { start_page: parseInt(e.target.value, 10) || 1 })}
                            className="w-16 px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white text-center"
                          />
                          <span>-</span>
                          <input
                            type="number"
                            min={1}
                            max={totalPages || 9999}
                            value={sec.end_page}
                            onChange={(e) => updateSection(i, { end_page: parseInt(e.target.value, 10) || 1 })}
                            className="w-16 px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white text-center"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeSection(i)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="ลบหมวดนี้"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={addSectionRow}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มหมวดเอกสาร
                    </button>
                    <button
                      type="button"
                      onClick={handleSplitPdf}
                      disabled={splitBusy || sections.length === 0}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      {splitBusy ? 'กำลังแยกไฟล์...' : 'แยกไฟล์เก็บเป็นเอกสารแนบ (Split PDF)'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">1. มูลค่าสัญญา (บาท)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.contract_value}
                      onChange={(e) => setForm({ ...form, contract_value: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">2. วันที่ทำสัญญา</label>
                      <ThaiDateInput
                        value={form.sign_date}
                        onChange={(e) => setForm({ ...form, sign_date: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">3. ครบกำหนดส่งมอบ</label>
                      <ThaiDateInput
                        value={form.delivery_date}
                        onChange={(e) => setForm({ ...form, delivery_date: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-amber-800 mb-1">4. วันสิ้นสุดรับประกัน</label>
                    <ThaiDateInput
                      value={form.warranty_end_date}
                      onChange={(e) => setForm({ ...form, warranty_end_date: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-amber-300 bg-amber-50/40"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">5. ประเภทหลักประกัน</label>
                      <select
                        value={form.guarantee_type}
                        onChange={(e) => setForm({ ...form, guarantee_type: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      >
                        {GUARANTEE_TYPES.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">6. จำนวนเงินหลักประกัน (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.guarantee_amount}
                        onChange={(e) => setForm({ ...form, guarantee_amount: e.target.value })}
                        placeholder="0.00"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">เล่มที่ (ใบเสร็จ)</label>
                      <input
                        type="text"
                        value={form.guarantee_book_no}
                        onChange={(e) => setForm({ ...form, guarantee_book_no: e.target.value })}
                        placeholder="เช่น 001"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">เลขที่ LG / ใบเสร็จ</label>
                      <input
                        type="text"
                        value={form.guarantee_no}
                        onChange={(e) => setForm({ ...form, guarantee_no: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ธนาคารผู้ออก LG</label>
                      <input
                        type="text"
                        value={form.guarantee_bank}
                        onChange={(e) => setForm({ ...form, guarantee_bank: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => setIdx(Math.max(0, idx - 1))}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
                >
                  ก่อนหน้า
                </button>
                <button
                  type="button"
                  disabled={idx + 1 >= reviewList.length}
                  onClick={() => setIdx(idx + 1)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-200 text-slate-600 disabled:opacity-40 cursor-pointer"
                >
                  ข้ามฉบับนี้
                </button>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer disabled:opacity-60"
              >
                {saving ? 'กำลังบันทึก...' : idx + 1 < reviewList.length ? 'บันทึกและไปฉบับถัดไป' : 'บันทึกและเสร็จสิ้น'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
