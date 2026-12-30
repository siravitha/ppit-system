import React, { useEffect, useState } from 'react';
import {
  X,
  FileText,
  ShieldCheck,
  CalendarDays,
  Paperclip,
  FileOutput,
  Eye,
  Trash2,
  Upload,
  Plus,
  Sparkles,
  Phone,
  User,
  Pencil,
  Building2,
  MapPin,
  Receipt
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import {
  ATTACHMENT_DOC_TYPES,
  INSTALLMENT_STATUSES,
  formatCurrency,
  formatThaiDate,
  formatThaiDateTime,
  statusBadgeClass
} from '../../../client/src/utils/format';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import ContractChecklistPanel from './ContractChecklistPanel';
import { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';

export default function ContractDetailModal({
  contractId,
  onClose,
  onEdit,
  onPreviewFile,
  onUpdated,
  onDraftGuaranteeReturn,
  onCreateSaleDoc,
  notify
}) {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [contract, setContract] = useState(null);
  const [partnerInfo, setPartnerInfo] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [installments, setInstallments] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [aiReview, setAiReview] = useState(null);
  const [aiReviewLoading, setAiReviewLoading] = useState(false);

  // Attachment upload state
  const [attDocType, setAttDocType] = useState('ใบส่งมอบงาน');
  const [attNotes, setAttNotes] = useState('');
  const [attFile, setAttFile] = useState(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);

  // Installment single add state
  const [instForm, setInstForm] = useState({ title: '', due_date: '', amount: '', notes: '' });
  // Auto-generate monthly rental installments state
  const [showGen, setShowGen] = useState(false);
  const [genForm, setGenForm] = useState({
    count: 12,
    start_date: new Date().toISOString().slice(0, 10),
    amount_per_period: '',
    label_prefix: 'งวดค่าเช่าเดือนที่'
  });

  async function loadDetail() {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/contracts/${contractId}`);
      setContract(res.data);
      setPartnerInfo(res.partner || null);
      setAttachments(res.attachments || []);
      setInstallments(res.installments || []);
      setOutgoing(res.outgoing || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (contractId) loadDetail();
  }, [contractId]);

  async function handleUploadAttachment(e) {
    e.preventDefault();
    if (!attFile) return notify('กรุณาเลือกไฟล์ที่ต้องการแนบ', 'error');
    setUploadingAtt(true);
    try {
      const fd = new FormData();
      fd.append('doc_type', attDocType);
      fd.append('notes', attNotes);
      fd.append('file', attFile);
      await apiRequest(`/api/contracts/${contractId}/attachments`, { method: 'POST', body: fd });
      notify('อัปโหลดเอกสารแนบเรียบร้อยแล้ว');
      setAttFile(null);
      setAttNotes('');
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUploadingAtt(false);
    }
  }

  async function handleDeleteAttachment(att) {
    if (!window.confirm(`ลบไฟล์แนบ "${att.file_name}" ?`)) return;
    try {
      await apiRequest(`/api/contracts/${contractId}/attachments/${att.id}`, { method: 'DELETE' });
      notify('ลบไฟล์แนบเรียบร้อยแล้ว');
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAddInstallment(e) {
    e.preventDefault();
    try {
      await apiRequest(`/api/contracts/${contractId}/installments`, {
        method: 'POST',
        body: instForm
      });
      notify('เพิ่มงวดงานเรียบร้อยแล้ว');
      setInstForm({ title: '', due_date: '', amount: '', notes: '' });
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleGenerateInstallments(e) {
    e.preventDefault();
    try {
      await apiRequest(`/api/contracts/${contractId}/installments/generate`, {
        method: 'POST',
        body: genForm
      });
      notify(`สร้างงวดงานอัตโนมัติ ${genForm.count} งวดเรียบร้อยแล้ว`);
      setShowGen(false);
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleUpdateInstStatus(inst, nextStatus) {
    try {
      await apiRequest(`/api/contracts/${contractId}/installments/${inst.id}`, {
        method: 'PUT',
        body: { status: nextStatus }
      });
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteInst(inst) {
    if (!window.confirm(`ลบงวด "${inst.title}" ?`)) return;
    try {
      await apiRequest(`/api/contracts/${contractId}/installments/${inst.id}`, { method: 'DELETE' });
      loadDetail();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAiReview() {
    setAiReviewLoading(true);
    try {
      const result = await apiRequest(`/api/contracts/${contractId}/ai-review`, {
        method: 'POST',
        body: {}
      });
      setAiReview(result);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setAiReviewLoading(false);
    }
  }

  if (!contractId) return null;

  const paidCount = installments.filter((i) => i.status === 'รับเงินแล้ว').length;
  const paidTotal = installments.filter((i) => i.status === 'รับเงินแล้ว').reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const instTotal = installments.reduce((s, i) => s + (Number(i.amount) || 0), 0);

  return (
    <div className="modal-backdrop-hd">
      <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-xl border border-slate-200 animate-modal-in">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 sm:gap-3 px-3.5 py-3 sm:px-6 sm:py-4 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {contract?.ref_no && (
                <span className="px-2 py-0.5 text-xs font-bold font-mono rounded-md bg-slate-200 text-slate-800">
                  รหัสคุม {contract.ref_no}
                </span>
              )}
              <h2 className="font-bold text-slate-900 text-base sm:text-lg truncate">
                {contract ? `สัญญาเลขที่ ${contract.contract_no}` : 'กำลังโหลดแฟ้มสัญญา...'}
              </h2>
              {contract && (
                <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full border ${statusBadgeClass(contract.status)}`}>
                  {contract.status}
                </span>
              )}
            </div>
            {contract && (
              <p className="text-xs text-slate-500 mt-1 truncate">
                {contract.agency} • {contract.contract_type} {contract.budget_year ? `(ปี ${contract.budget_year})` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {contract && (
              <button
                onClick={() => {
                  onClose();
                  onEdit(contract);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                แก้ไขสัญญา
              </button>
            )}
            <button
              onClick={onClose}
              className="btn-icon text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-3.5 sm:px-6 pt-2 sm:pt-3 border-b border-slate-200 bg-white overflow-x-auto shrink-0">
          {[
            { id: 'overview', label: 'ข้อมูลสัญญา & หลักประกัน', icon: ShieldCheck },
            { id: 'installments', label: `งวดงาน / ค่าเช่า (${installments.length})`, icon: CalendarDays },
            { id: 'attachments', label: `แฟ้มเอกสารแนบ (${attachments.length + (contract?.file_path ? 1 : 0)})`, icon: Paperclip },
            { id: 'outgoing', label: `เอกสารออกที่เกี่ยวข้อง (${outgoing.length})`, icon: FileOutput },
            { id: 'ai-review', label: 'AI ตรวจทาน', icon: Sparkles }
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
          {loading || !contract ? (
            <div className="py-12 text-center text-slate-400 text-sm">กำลังโหลดข้อมูล...</div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW & GUARANTEE */}
              {tab === 'overview' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Guarantee Card */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        ข้อมูลหลักประกันสัญญา
                      </h3>
                      <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full border ${statusBadgeClass(contract.guarantee_status || 'ไม่มี')}`}>
                        {contract.guarantee_status || 'ไม่มี'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <div className="text-slate-400">ประเภทหลักประกัน</div>
                        <div className="font-semibold text-slate-800 mt-0.5">{contract.guarantee_type || 'ไม่มี'}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">จำนวนเงินหลักประกัน</div>
                        <div className="font-semibold text-emerald-700 mt-0.5">
                          {Number(contract.guarantee_amount) > 0 ? `฿${formatCurrency(contract.guarantee_amount)}` : '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">เล่มที่</div>
                        <div className="font-medium text-slate-800 mt-0.5">{contract.guarantee_book_no || '-'}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">เลขที่ LG / ใบเสร็จ</div>
                        <div className="font-medium text-slate-800 mt-0.5">{contract.guarantee_no || '-'}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">ธนาคาร / ผู้ออก</div>
                        <div className="font-medium text-slate-800 mt-0.5">{contract.guarantee_bank || '-'}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">วันที่ได้รับคืนหลักประกัน</div>
                        <div className="font-medium text-slate-800 mt-0.5">{formatThaiDate(contract.guarantee_return_date)}</div>
                      </div>
                    </div>
                    {contract.guarantee_status === 'วางค้ำอยู่' && onDraftGuaranteeReturn && (
                      <div className="pt-2 border-t border-slate-100">
                        <button
                          onClick={() => onDraftGuaranteeReturn(contract)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer"
                        >
                          <FileOutput className="w-4 h-4" />
                          สร้างร่างหนังสือขอคืนหลักประกันอัตโนมัติ (แก้ไขก่อนบันทึกได้)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Delivery, Payment & Value Card */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                        <CalendarDays className="w-4 h-4 text-indigo-600" />
                        กำหนดการ & การรับเงิน
                      </h3>
                      <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full border ${statusBadgeClass(contract.payment_status || 'ยังไม่วางบิล')}`}>
                        {contract.payment_status || 'ยังไม่วางบิล'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <div className="text-slate-400">มูลค่าสัญญา</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {Number(contract.contract_value) > 0 ? `฿${formatCurrency(contract.contract_value)}` : '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">อัตราค่าปรับล่าช้า</div>
                        <div className="font-medium text-slate-800 mt-0.5">
                          {Number(contract.penalty_rate) > 0 ? `${contract.penalty_rate}% ต่อวัน` : '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">วันที่ทำสัญญา</div>
                        <div className="font-medium text-slate-800 mt-0.5">{formatThaiDate(contract.sign_date)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">ครบกำหนดส่งมอบ</div>
                        <div className="font-medium text-slate-800 mt-0.5">{formatThaiDate(contract.delivery_date)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">วันที่ส่งมอบจริง</div>
                        <div className="font-medium text-emerald-700 mt-0.5">{formatThaiDate(contract.actual_delivery_date)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">วันที่ตรวจรับงาน</div>
                        <div className="font-medium text-emerald-700 mt-0.5">{formatThaiDate(contract.inspection_date)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">วันสิ้นสุดสัญญา</div>
                        <div className="font-medium text-slate-800 mt-0.5">{formatThaiDate(contract.end_date)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">วันสิ้นสุดรับประกัน</div>
                        <div className="font-medium text-amber-700 mt-0.5">{formatThaiDate(contract.warranty_end_date)}</div>
                      </div>
                    </div>
                    {onCreateSaleDoc && (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onCreateSaleDoc(contract, null, 'IV')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          ออกใบแจ้งหนี้ / วางบิล (PPIT Sale)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* People / Contacts */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
                    <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                      <User className="w-4 h-4 text-sky-600" />
                      ผู้รับผิดชอบและผู้ประสานงาน
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-slate-400">ผู้รับผิดชอบฝั่งห้างฯ (Sale / PM)</div>
                        <div className="font-semibold text-slate-800 mt-0.5">{contract.responsible_person || '-'}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">ผู้ประสานงานฝั่งหน่วยงาน</div>
                        <div className="font-semibold text-slate-800 mt-0.5">{contract.contact_name || '-'}</div>
                        {contract.contact_phone && (
                          <a
                            href={`tel:${contract.contact_phone}`}
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline mt-0.5"
                          >
                            <Phone className="w-3 h-3" />
                            {contract.contact_phone}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Linked Partner Card */}
                  {partnerInfo && (
                    <div className="bg-white rounded-2xl p-5 border border-indigo-200/80 shadow-xs space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-indigo-600" />
                          ข้อมูลหน่วยงานคู่สัญญา (จากฐานข้อมูลคู่ค้า)
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[11px] font-semibold">
                          {partnerInfo.partner_code}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-700">
                        <div className="sm:col-span-2 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                          <span>{buildPartnerFullAddress(partnerInfo, false) || 'ยังไม่ได้บันทึกที่อยู่'}</span>
                        </div>
                        {partnerInfo.tax_id && (
                          <div>
                            <span className="text-slate-400">เลขผู้เสียภาษี: </span>
                            <span className="font-mono font-medium text-slate-800">{partnerInfo.tax_id}</span>
                          </div>
                        )}
                        {partnerInfo.phone && (
                          <div>
                            <span className="text-slate-400">โทรศัพท์องค์กร: </span>
                            <a href={`tel:${partnerInfo.phone}`} className="text-indigo-600 hover:underline font-medium">
                              {partnerInfo.phone}
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Notes */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-2">
                    <h3 className="font-semibold text-slate-900 text-sm">หมายเหตุเพิ่มเติม</h3>
                    <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">
                      {contract.notes || 'ไม่มีหมายเหตุ'}
                    </p>
                  </div>
                </div>
              )}

              {tab === 'ai-review' && (
                <section className="space-y-4" aria-live="polite">
                  <div className="bg-white rounded-2xl border border-indigo-200 p-4 sm:p-5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-indigo-600" />
                          ตรวจทานข้อมูลทะเบียนสัญญา
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Local AI ช่วยสรุปจุดที่ควรตรวจจากข้อมูลทะเบียน งวดงาน และชื่อไฟล์แนบ โดยไม่แก้ไขข้อมูลสัญญา
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAiReview}
                        disabled={aiReviewLoading}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-wait cursor-pointer shrink-0"
                      >
                        <Sparkles className={`w-4 h-4 ${aiReviewLoading ? 'animate-pulse' : ''}`} />
                        {aiReviewLoading ? 'กำลังตรวจทาน...' : aiReview ? 'ตรวจทานอีกครั้ง' : 'ตรวจทานด้วย Local AI'}
                      </button>
                    </div>
                  </div>

                  {aiReview && (
                    <>
                      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
                        <div>
                          <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">สรุปเบื้องต้น</div>
                          <p className="text-sm text-slate-800 mt-1 leading-relaxed">{aiReview.analysis.summary}</p>
                          <p className="text-[11px] text-slate-400 mt-2">
                            {aiReview.model} • {formatThaiDateTime(aiReview.analyzed_at)}
                          </p>
                        </div>

                        {aiReview.analysis.attention_points.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-bold text-amber-800">จุดที่ควรตรวจสอบ</h4>
                            {aiReview.analysis.attention_points.map((point, index) => (
                              <div key={`${point.source_key}-${index}`} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                                <div className="text-xs font-semibold text-slate-900">{point.title}</div>
                                <p className="text-xs text-slate-700 mt-1 leading-relaxed">{point.detail}</p>
                                <div className="text-[11px] text-amber-800 mt-1.5">อ้างอิง: {point.source_label}</div>
                              </div>
                            ))}
                          </div>
                        )}

                        {aiReview.analysis.questions.length > 0 && (
                          <div>
                            <h4 className="text-xs font-bold text-slate-800">คำถามสำหรับผู้รับผิดชอบ</h4>
                            <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-slate-700 leading-relaxed">
                              {aiReview.analysis.questions.map((question, index) => <li key={index}>{question}</li>)}
                            </ul>
                          </div>
                        )}

                        {aiReview.analysis.next_steps.length > 0 && (
                          <div>
                            <h4 className="text-xs font-bold text-slate-800">ขั้นตอนที่แนะนำ</h4>
                            <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-slate-700 leading-relaxed">
                              {aiReview.analysis.next_steps.map((step, index) => <li key={index}>{step}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        ใช้ข้อมูลทะเบียนและชื่อไฟล์แนบเท่านั้น ไม่ได้อ่านเนื้อหา PDF/เอกสารแนบฉบับเต็ม และไม่ใช่คำวินิจฉัยทางกฎหมาย โปรดตรวจสัญญาต้นฉบับก่อนดำเนินการ
                      </p>
                    </>
                  )}
                </section>
              )}

              {/* TAB 2: INSTALLMENTS */}
              {tab === 'installments' && (
                <div className="space-y-4">
                  {/* Summary & actions */}
                  <div className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs space-y-1">
                      <div className="text-slate-500">
                        ความคืบหน้าการรับเงิน: <strong className="text-slate-900">{paidCount} / {installments.length} งวด</strong>
                      </div>
                      <div className="text-slate-500">
                        รับเงินแล้ว <strong className="text-emerald-700">฿{formatCurrency(paidTotal)}</strong> จากยอดรวมงวด <strong>฿{formatCurrency(instTotal)}</strong>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowGen(!showGen)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      สร้างงวดเช่ารายเดือนอัตโนมัติ
                    </button>
                  </div>

                  {/* Auto-generator panel */}
                  {showGen && (
                    <form onSubmit={handleGenerateInstallments} className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 space-y-3">
                      <div className="text-xs font-semibold text-indigo-900">สร้างงวดเช่า/งวดงานรายเดือนอัตโนมัติ</div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">จำนวนงวด (เดือน)</label>
                          <input
                            type="number"
                            min={1}
                            max={120}
                            value={genForm.count}
                            onChange={(e) => setGenForm({ ...genForm, count: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">วันครบกำหนดงวดแรก</label>
                          <ThaiDateInput
                            value={genForm.start_date}
                            onChange={(e) => setGenForm({ ...genForm, start_date: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">ยอดเงินต่องวด (บาท)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={genForm.amount_per_period}
                            onChange={(e) => setGenForm({ ...genForm, amount_per_period: e.target.value })}
                            placeholder="0.00"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">คำนำหน้าชื่องวด</label>
                          <input
                            type="text"
                            value={genForm.label_prefix}
                            onChange={(e) => setGenForm({ ...genForm, label_prefix: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setShowGen(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white cursor-pointer">
                          ยกเลิก
                        </button>
                        <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer">
                          สร้าง {genForm.count} งวดทันที
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Add single installment */}
                  <form onSubmit={handleAddInstallment} className="bg-white rounded-2xl p-4 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">รายละเอียดงวด</label>
                      <input
                        type="text"
                        value={instForm.title}
                        onChange={(e) => setInstForm({ ...instForm, title: e.target.value })}
                        placeholder={`เช่น งวดที่ ${installments.length + 1} ส่งมอบเครื่อง`}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300"
                        required
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">วันครบกำหนด</label>
                      <ThaiDateInput
                        value={instForm.due_date}
                        onChange={(e) => setInstForm({ ...instForm, due_date: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">จำนวนเงิน (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={instForm.amount}
                        onChange={(e) => setInstForm({ ...instForm, amount: e.target.value })}
                        placeholder="0.00"
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        เพิ่มงวด
                      </button>
                    </div>
                  </form>

                  {/* Installments table */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">งวด</th>
                          <th className="py-2.5 px-3">รายละเอียด</th>
                          <th className="py-2.5 px-3">ครบกำหนด</th>
                          <th className="py-2.5 px-3 text-right">จำนวนเงิน</th>
                          <th className="py-2.5 px-3">สถานะ</th>
                          <th className="py-2.5 px-3 text-right">ลบ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {installments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              ยังไม่มีรายการงวดงาน/งวดค่าเช่า สามารถเพิ่มทีละงวดหรือกดสร้างรายเดือนอัตโนมัติได้ด้านบน
                            </td>
                          </tr>
                        ) : (
                          installments.map((inst) => (
                            <tr key={inst.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-bold text-slate-700">#{inst.installment_no}</td>
                              <td className="py-2.5 px-3 font-medium text-slate-900">{inst.title}</td>
                              <td className="py-2.5 px-3 text-slate-600">{formatThaiDate(inst.due_date)}</td>
                              <td className="py-2.5 px-3 text-right font-semibold text-slate-800">
                                {Number(inst.amount) > 0 ? `฿${formatCurrency(inst.amount)}` : '-'}
                              </td>
                              <td className="py-2.5 px-3">
                                <select
                                  value={inst.status}
                                  onChange={(e) => handleUpdateInstStatus(inst, e.target.value)}
                                  className={`px-2 py-1 text-xs font-medium rounded-lg border cursor-pointer ${statusBadgeClass(inst.status)}`}
                                >
                                  {INSTALLMENT_STATUSES.map((s) => (
                                    <option key={s} value={s} className="bg-white text-slate-800">{s}</option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                                {onCreateSaleDoc && inst.status !== 'รับเงินแล้ว' && (
                                  <button
                                    type="button"
                                    onClick={() => onCreateSaleDoc(contract, inst, 'IV')}
                                    title="สร้างใบแจ้งหนี้/วางบิลจากงวดนี้ใน PPIT Sale"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                                  >
                                    <Receipt className="w-3 h-3" />
                                    วางบิล
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeleteInst(inst)}
                                  className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: ATTACHMENTS FOLDER */}
              {tab === 'attachments' && (
                <div className="space-y-4">
                  {/* Checklist (Phase 1 & Phase 2) */}
                  <ContractChecklistPanel
                    contract={contract}
                    attachments={attachments}
                    onChangeChecklist={async (next) => {
                      try {
                        const r = await apiRequest(`/api/contracts/${contract.id}/checklist`, {
                          method: 'PUT',
                          body: { checklist: next }
                        });
                        if (r.contract) setContract(r.contract);
                        onUpdated?.();
                      } catch (err) {
                        notify(err.message, 'error');
                      }
                    }}
                    onDirectUpload={async (docType, fileObj, inboxFile) => {
                      try {
                        const fd = new FormData();
                        fd.append('doc_type', docType);
                        if (inboxFile) fd.append('inbox_file', inboxFile);
                        else if (fileObj) fd.append('file', fileObj);
                        const r = await apiRequest(`/api/contracts/${contract.id}/checklist-upload`, {
                          method: 'POST',
                          body: fd
                        });
                        if (r.contract) setContract(r.contract);
                        if (r.attachments) setAttachments(r.attachments);
                        notify(`แนบเอกสาร [${docType}] เรียบร้อยแล้ว`);
                        onUpdated?.();
                      } catch (err) {
                        notify(err.message, 'error');
                      }
                    }}
                    notify={notify}
                  />

                  {/* Upload form */}
                  <form onSubmit={handleUploadAttachment} className="bg-white rounded-2xl p-4 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ประเภทเอกสารแนบ</label>
                      <select
                        value={attDocType}
                        onChange={(e) => setAttDocType(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {ATTACHMENT_DOC_TYPES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">เลือกไฟล์ (PDF / รูปภาพ / เอกสาร)</label>
                      <label className="flex items-center gap-2 px-3 py-2 text-xs rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:border-indigo-400 cursor-pointer truncate">
                        <Upload className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate text-slate-600">
                          {attFile ? attFile.name : 'คลิกเพื่อเลือกไฟล์...'}
                        </span>
                        <input type="file" onChange={(e) => setAttFile(e.target.files?.[0] || null)} className="hidden" />
                      </label>
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        disabled={uploadingAtt}
                        className="w-full py-2 px-3 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                      >
                        {uploadingAtt ? 'กำลังอัปโหลด...' : 'อัปโหลดเข้าแฟ้ม'}
                      </button>
                    </div>
                  </form>

                  {/* File list */}
                  <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {contract.file_path && (
                      <div className="p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 mb-0.5">
                              ไฟล์สัญญาหลัก
                            </span>
                            <div className="text-xs font-medium text-slate-900 truncate">{contract.file_name}</div>
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            onPreviewFile({
                              filePath: contract.file_path,
                              fileName: contract.file_name,
                              title: `สัญญาเลขที่ ${contract.contract_no}`
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          เปิดดู
                        </button>
                      </div>
                    )}

                    {attachments.map((att) => (
                      <div key={att.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-2 rounded-xl bg-slate-100 text-slate-600 shrink-0">
                            <Paperclip className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 mb-0.5">
                              {att.doc_type}
                            </span>
                            <div className="text-xs font-medium text-slate-900 truncate">{att.file_name}</div>
                            <div className="text-[11px] text-slate-400">อัปโหลดเมื่อ {formatThaiDateTime(att.created_at)}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() =>
                              onPreviewFile({
                                filePath: att.file_path,
                                fileName: att.file_name,
                                title: `${att.doc_type} — ${contract.contract_no}`
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            เปิดดู
                          </button>
                          <button
                            onClick={() => handleDeleteAttachment(att)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="ลบไฟล์แนบ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {!contract.file_path && attachments.length === 0 && (
                      <div className="py-10 text-center text-xs text-slate-400">ยังไม่มีไฟล์เอกสารในแฟ้มสัญญานี้</div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: LINKED OUTGOING DOCUMENTS */}
              {tab === 'outgoing' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {outgoing.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      ยังไม่มีเอกสารออกที่อ้างอิงถึงสัญญานี้ (สามารถเลือกอ้างอิงสัญญาได้ตอนสร้างเอกสารออก)
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {outgoing.map((doc) => (
                        <div key={doc.id} className="p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-indigo-700">{doc.doc_number}</span>
                              <span className="text-[11px] text-slate-400">{formatThaiDate(doc.doc_date)}</span>
                              <span className={`px-2 py-0.5 text-[10px] font-medium rounded-full border ${statusBadgeClass(doc.status)}`}>
                                {doc.status}
                              </span>
                            </div>
                            <div className="text-xs font-medium text-slate-900 mt-1 truncate">{doc.subject}</div>
                            <div className="text-[11px] text-slate-500 truncate">เรียน: {doc.recipient}</div>
                          </div>
                          {doc.file_path && (
                            <button
                              onClick={() =>
                                onPreviewFile({
                                  filePath: doc.file_path,
                                  fileName: doc.file_name,
                                  title: `${doc.doc_number} — ${doc.subject}`
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              ดูไฟล์
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
