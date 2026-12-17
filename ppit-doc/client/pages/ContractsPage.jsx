import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  FileSpreadsheet,
  Eye,
  Pencil,
  Trash2,
  X,
  Upload,
  Download,
  FileSignature,
  FolderOpen,
  ShieldCheck,
  Paperclip,
  FileOutput,
  ChevronDown,
  SlidersHorizontal,
  FileText,
  Banknote,
  CalendarDays,
  Users
} from 'lucide-react';
import { apiRequest, downloadExport, openWithTicket } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions, exportRowsToCsv } from '../../../client/src/components/BulkActionBar';
import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES_SUGGESTED,
  GUARANTEE_STATUSES,
  GUARANTEE_TYPES,
  PAYMENT_STATUSES,
  formatCurrency,
  formatThaiDate,
  statusBadgeClass
} from '../../../client/src/utils/format';
import ContractDetailModal from '../components/ContractDetailModal';
import ContractTriageModal from '../components/ContractTriageModal';
import ContractChecklistPanel from '../components/ContractChecklistPanel';
import ContractFolderModal from '../components/ContractFolderModal';
import { evaluateContractChecklist } from '../utils/checklist';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import DeadlineBadge from '../components/DeadlineBadge';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import PartnerPicker from '../../../client/src/components/PartnerPicker';
import { hasPerm } from '../../../client/src/utils/permissions';
import { fetchCentralPartners, subscribeCentralUpdate } from '../../../client/src/utils/centralData';

const isValidIsoDate = (d) => Boolean(d && d !== '0000-00-00' && !String(d).startsWith('0000-'));

const formatControlCode = (refNo) => {
  const raw = String(refNo || '').trim();
  if (!raw) return '';
  return /^\d+$/.test(raw) ? `#${raw}` : raw;
};

function paymentDotClass(status) {
  if (status === 'รับเงินครบแล้ว') return 'bg-emerald-500';
  if (status === 'วางบิลแล้ว' || status === 'วางบิลบางส่วน') return 'bg-sky-500';
  return 'bg-slate-300';
}

function guaranteeDotClass(status) {
  if (status === 'วางค้ำอยู่') return 'bg-amber-500';
  if (status === 'ทำเรื่องขอคืนแล้ว') return 'bg-sky-500';
  if (status === 'ได้รับคืนแล้ว') return 'bg-emerald-500';
  return 'bg-slate-300';
}

function guaranteeTextClass(status) {
  if (status === 'วางค้ำอยู่') return 'text-amber-700 font-medium';
  if (status === 'ทำเรื่องขอคืนแล้ว') return 'text-sky-700 font-medium';
  if (status === 'ได้รับคืนแล้ว') return 'text-emerald-700 font-medium';
  return 'text-slate-400';
}

const EMPTY_FORM = {
  ref_no: '',
  contract_no: '',
  contract_type: 'ซื้อขายคอมพิวเตอร์',
  agency: '',
  partner_id: '',
  title: '',
  budget_year: String(new Date().getFullYear() + 543),
  contract_value: '',
  sign_date: '',
  delivery_date: '',
  actual_delivery_date: '',
  inspection_date: '',
  end_date: '',
  warranty_end_date: '',
  status: 'ดำเนินการ',
  payment_status: 'ยังไม่วางบิล',
  penalty_rate: '',
  guarantee_type: 'ไม่มี',
  guarantee_amount: '',
  guarantee_book_no: '',
  guarantee_no: '',
  guarantee_bank: '',
  guarantee_status: 'ไม่มี',
  guarantee_return_date: '',
  responsible_person: '',
  contact_name: '',
  contact_phone: '',
  notes: ''
};

export default function ContractsPage({
  currentUser,
  onPreviewFile,
  notify,
  initialEditId,
  onClearInitialEdit,
  onDraftGuaranteeReturn,
  onCreateSaleDoc
}) {
  const isAdmin = currentUser?.role === 'admin';
  const canWrite = hasPerm(currentUser, 'can_write_docs');
  const canWriteSale = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canExport = hasPerm(currentUser, 'can_export');
  const canViewValues = hasPerm(currentUser, 'view_contract_values');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [excelModal, setExcelModal] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [excelPreview, setExcelPreview] = useState(null);
  const [excelBusy, setExcelBusy] = useState(false);
  const [bulkPdfModal, setBulkPdfModal] = useState(false);
  const [bulkPdfFiles, setBulkPdfFiles] = useState([]);
  const [bulkPdfBusy, setBulkPdfBusy] = useState(false);
  const [bulkPdfResult, setBulkPdfResult] = useState(null);
  const [triageOpen, setTriageOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef(null);
  const [ocrStatus, setOcrStatus] = useState(null);
  const [aiScanStatus, setAiScanStatus] = useState(null);
  const [items, setItems] = useState([]);
  const [facets, setFacets] = useState({ types: [], years: [], owners: [] });
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [guaranteeFilter, setGuaranteeFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [completenessFilter, setCompletenessFilter] = useState('');
  const tableWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableWrapRef, {
    rowHeight: 68,
    headerHeight: 38,
    buffer: 8,
    minRows: 4
  });
  const [currentPage, setCurrentPage] = useState(1);

  const [detailId, setDetailId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [partnersList, setPartnersList] = useState([]);
  const [checklistState, setChecklistState] = useState({ items: {}, customItems: [] });
  const [queuedChecklistFiles, setQueuedChecklistFiles] = useState({});

  async function loadData() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('contract_type', typeFilter);
      if (yearFilter) params.set('budget_year', yearFilter);
      if (guaranteeFilter) params.set('guarantee_status', guaranteeFilter);
      if (paymentFilter) params.set('payment_status', paymentFilter);
      const res = await apiRequest(`/api/contracts?${params.toString()}`);
      setItems(res.data || []);
      if (res.facets) setFacets(res.facets);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [statusFilter, typeFilter, yearFilter, guaranteeFilter, paymentFilter]);

  useEffect(() => {
    let active = true;
    const loadPartners = (force = false) => {
      fetchCentralPartners({ activeOnly: true, force })
        .then((list) => {
          if (active) setPartnersList(list);
        })
        .catch(() => {});
    };
    loadPartners(false);
    const unsub = subscribeCentralUpdate('PARTNERS', () => loadPartners(true));
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (initialEditId && items.length > 0) {
      setDetailId(initialEditId);
      onClearInitialEdit?.();
    }
  }, [initialEditId, items]);

  async function openCreateModal() {
    setEditing(null);
    setFile(null);
    setChecklistState({ items: {}, customItems: [] });
    setQueuedChecklistFiles({});
    let nextRef = '';
    try {
      const r = await apiRequest('/api/contracts/next-ref-no');
      nextRef = r.ref_no || '';
    } catch {}
    setForm({
      ...EMPTY_FORM,
      ref_no: nextRef,
      budget_year: String(new Date().getFullYear() + 543)
    });
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditing(item);
    setFile(null);
    let parsedChk = { items: {}, customItems: [] };
    if (item.checklist_json) {
      try { parsedChk = JSON.parse(item.checklist_json); } catch {}
    }
    setChecklistState(parsedChk);
    setQueuedChecklistFiles({});
    setForm({
      ref_no: item.ref_no || '',
      contract_no: item.contract_no || '',
      contract_type: item.contract_type || 'ซื้อขาย',
      agency: item.agency || '',
      partner_id: item.partner_id ? String(item.partner_id) : '',
      title: item.title || '',
      budget_year: item.budget_year || '',
      contract_value: item.contract_value ? String(item.contract_value) : '',
      sign_date: item.sign_date || '',
      delivery_date: item.delivery_date || '',
      actual_delivery_date: item.actual_delivery_date || '',
      inspection_date: item.inspection_date || '',
      end_date: item.end_date || '',
      warranty_end_date: item.warranty_end_date || '',
      status: item.status || 'ดำเนินการ',
      payment_status: item.payment_status || 'ยังไม่วางบิล',
      penalty_rate: item.penalty_rate ? String(item.penalty_rate) : '',
      guarantee_type: item.guarantee_type || 'ไม่มี',
      guarantee_amount: item.guarantee_amount ? String(item.guarantee_amount) : '',
      guarantee_book_no: item.guarantee_book_no || '',
      guarantee_no: item.guarantee_no || '',
      guarantee_bank: item.guarantee_bank || '',
      guarantee_status: item.guarantee_status || 'ไม่มี',
      guarantee_return_date: item.guarantee_return_date || '',
      responsible_person: item.responsible_person || '',
      contact_name: item.contact_name || '',
      contact_phone: item.contact_phone || '',
      notes: item.notes || ''
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v ?? ''));
      if (file) fd.append('file', file);

      let savedContract = null;
      if (editing) {
        const res = await apiRequest(`/api/contracts/${editing.id}`, { method: 'PUT', body: fd });
        savedContract = res.data;
        notify('อัปเดตข้อมูลสัญญาเรียบร้อยแล้ว');
      } else {
        const res = await apiRequest('/api/contracts', { method: 'POST', body: fd });
        savedContract = res.data;
        notify('เพิ่มข้อมูลสัญญาใหม่เรียบร้อยแล้ว');
      }

      if (savedContract?.id) {
        await apiRequest(`/api/contracts/${savedContract.id}/checklist`, {
          method: 'PUT',
          body: { checklist: checklistState }
        });
        for (const [docType, qFile] of Object.entries(queuedChecklistFiles)) {
          if (!qFile) continue;
          const cfd = new FormData();
          cfd.append('doc_type', docType);
          if (qFile.inboxFile) {
            cfd.append('inbox_file', qFile.inboxFile);
          } else {
            cfd.append('file', qFile);
          }
          await apiRequest(`/api/contracts/${savedContract.id}/checklist-upload`, {
            method: 'POST',
            body: cfd
          });
        }
      }

      setModalOpen(false);
      loadData();

      // Auto-redirect to unsaved outgoing letter form if contract is due for guarantee return!
      const todayIso = new Date().toISOString().slice(0, 10);
      if (
        savedContract &&
        savedContract.guarantee_status === 'วางค้ำอยู่' &&
        savedContract.warranty_end_date &&
        savedContract.warranty_end_date <= todayIso &&
        onDraftGuaranteeReturn
      ) {
        notify(`สัญญา ${savedContract.contract_no} ครบกำหนดขอคืนหลักประกันแล้ว — กำลังเปิดฟอร์มหนังสือขอคืนอัตโนมัติ (ยังไม่บันทึก)`);
        onDraftGuaranteeReturn(savedContract);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`ยืนยันการลบสัญญาเลขที่ ${item.contract_no} (${item.agency}) ?`)) return;
    try {
      await apiRequest(`/api/contracts/${item.id}`, { method: 'DELETE' });
      notify('ลบข้อมูลสัญญาเรียบร้อยแล้ว');
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleImportFolder() {
    setImporting(true);
    try {
      const res = await apiRequest('/api/contracts/rescan-folder', { method: 'POST' });
      notify(`สแกนโฟลเดอร์ "สัญญาจริง" สำเร็จ (${res.totalFiles} ไฟล์ / ${res.totalPages || 0} หน้า): นำเข้าใหม่ ${res.imported}, อัปเดต ${res.updated || 0}`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleStartAutoPdfScan() {
    try {
      const res = await apiRequest('/api/contracts/auto-scan-all', {
        method: 'POST',
        body: {}
      });
      if (res.engine === 'ai') {
        if (res.started) {
          notify(`เริ่มสแกนด้วย AI Vision (${res.model}) ในพื้นหลัง (${res.total} ฉบับ)`);
          setAiScanStatus(res.status);
        } else {
          notify(res.message || 'ไม่มีสัญญาที่รอสแกนด้วย AI');
          if (res.status) setAiScanStatus(res.status);
        }
      } else {
        if (res.started) {
          const fb = res.fallbackReason ? ' (AI ออฟไลน์ — สลับใช้ OCR แทน)' : '';
          notify(`เริ่มสแกน OCR อัตโนมัติในพื้นหลัง (${res.total} ฉบับ)${fb}`);
          setOcrStatus(res.status);
        } else {
          notify(res.message || 'ไม่มีสัญญาที่รอสแกน');
          if (res.status) setOcrStatus(res.status);
        }
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    if (!ocrStatus?.running) return undefined;
    const timer = setInterval(async () => {
      try {
        const s = await apiRequest('/api/contracts/scan-all-status');
        setOcrStatus(s);
        if (!s.running) {
          clearInterval(timer);
          notify(`สแกน OCR เสร็จสิ้น ${s.completed}/${s.total} ฉบับ`);
          loadData();
        }
      } catch {
        clearInterval(timer);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [ocrStatus?.running]);

  useEffect(() => {
    if (!aiScanStatus?.running) return undefined;
    const timer = setInterval(async () => {
      try {
        const s = await apiRequest('/api/contracts/ai-scan-all-status');
        setAiScanStatus(s);
        if (!s.running) {
          clearInterval(timer);
          notify(`สแกนด้วย AI Vision (${s.model}) เสร็จสิ้น ${s.completed}/${s.total} ฉบับ`);
          loadData();
        }
      } catch {
        clearInterval(timer);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [aiScanStatus?.running]);

  async function handleBulkPdfUpload(e) {
    e.preventDefault();
    if (!bulkPdfFiles.length) return notify('กรุณาเลือกไฟล์ PDF อย่างน้อย 1 ไฟล์', 'error');
    setBulkPdfBusy(true);
    try {
      const fd = new FormData();
      for (const f of bulkPdfFiles) {
        fd.append('files', f);
      }
      const res = await apiRequest('/api/contracts/bulk-upload', { method: 'POST', body: fd });
      setBulkPdfResult(res);
      notify(res.message || `อัปโหลด PDF สำเร็จ ${res.imported} ไฟล์`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBulkPdfBusy(false);
    }
  }

  async function handleDownloadExcelTemplate() {
    try {
      await openWithTicket('/api/contracts/excel-template');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleExcelCheck(fileToCheck, dry = true) {
    if (!fileToCheck) return;
    setExcelBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', fileToCheck);
      const res = await apiRequest(`/api/contracts/import-excel?dry=${dry ? '1' : '0'}`, {
        method: 'POST',
        body: fd
      });
      setExcelPreview(res);
      if (!dry) {
        notify(`นำเข้าข้อมูลสัญญาด้วย Excel สำเร็จ: อัปเดต ${res.updated} ฉบับ`);
        setExcelModal(false);
        setExcelFile(null);
        setExcelPreview(null);
        loadData();
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setExcelBusy(false);
    }
  }

  async function handleNormalizeRefCodes() {
    if (
      !window.confirm(
        'ต้องการจัดรูปแบบ "รหัสคุมสัญญา" เดิมที่เป็นตัวเลขล้วน (เช่น #262) ให้เข้าชุดกับหนังสือออก (PPIT-CT-XXXX) ทั้งหมดหรือไม่?'
      )
    ) {
      return;
    }
    try {
      const res = await apiRequest('/api/contracts/normalize-ref-codes', { method: 'POST' });
      notify(
        res.updated > 0
          ? `จัดรูปแบบรหัสคุมสัญญาแล้ว ${res.updated} ฉบับ (${res.prefix}XXXX)`
          : 'รหัสคุมสัญญาทั้งหมดเป็นรูปแบบมาตรฐานแล้ว'
      );
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    if (!toolsMenuOpen) return undefined;
    const onPointer = (e) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target)) {
        setToolsMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setToolsMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [toolsMenuOpen]);

  useEffect(() => {
    setCurrentPage(1);
  }, [q, statusFilter, typeFilter, yearFilter, guaranteeFilter, paymentFilter, completenessFilter, pageSize]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const dueForGuaranteeReturn = items.filter(
    (c) => c.guarantee_status === 'วางค้ำอยู่' && isValidIsoDate(c.warranty_end_date) && c.warranty_end_date <= todayIso
  );
  const filteredItems = items.filter((item) => {
    if (!completenessFilter) return true;
    const comp = item.completeness_status || evaluateContractChecklist(item).completeness_status;
    return comp === completenessFilter;
  });
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize);
  const bulk = useBulkSelection(filteredItems);
  const backgroundBusy = Boolean(ocrStatus?.running || aiScanStatus?.running || importing);
  const hasLegacyRefCodes = items.some((c) => {
    const r = String(c.ref_no || '').trim();
    return !r || /^\d+$/.test(r);
  });

  return (
    <div className="page-fit-hd">
      {/* Auto-Action Banner for Contracts Due for Guarantee Return */}
      {canWrite && dueForGuaranteeReturn.length > 0 && (
        <div className="shrink-0 bg-amber-50 border border-amber-300/80 rounded-xl px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="text-xs min-w-0 truncate">
              <span className="font-bold text-amber-950">
                มีสัญญาครบรับประกันแล้ว {dueForGuaranteeReturn.length} ฉบับ:{' '}
              </span>
              <span className="text-amber-800">
                {dueForGuaranteeReturn[0].contract_no} ({dueForGuaranteeReturn[0].agency})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDraftGuaranteeReturn?.(dueForGuaranteeReturn[0])}
            className="btn-soft-amber shrink-0 py-1! min-h-7! bg-amber-600! text-white! border-amber-600! hover:bg-amber-700!"
          >
            <FileOutput className="w-3.5 h-3.5" aria-hidden="true" />
            เปิดฟอร์มขอคืนทันที
          </button>
        </div>
      )}

      {/* Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">ทะเบียนสัญญา</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate tabular-nums">
            จัดการสัญญา หลักประกัน งวดงาน แฟ้มเอกสารแนบ และแจ้งเตือนครบกำหนด ({filteredItems.length} รายการ)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFolderModalOpen(true)}
            className="btn-secondary py-1.5! min-h-8!"
            title="เปิดดูโฟลเดอร์ที่จัดเก็บไฟล์สัญญาจริง (สัญญาจริง / uploads)"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>โฟลเดอร์ไฟล์สัญญา</span>
          </button>

          {/* Consolidated Tools Dropdown */}
          {(canWrite || canExport) && (
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setToolsMenuOpen((o) => !o)}
              aria-expanded={toolsMenuOpen}
              aria-haspopup="menu"
              className="btn-secondary py-1.5! min-h-8!"
            >
              <SlidersHorizontal className={`w-3.5 h-3.5 text-indigo-600 ${backgroundBusy ? 'animate-pulse' : ''}`} aria-hidden="true" />
              <span>เครื่องมือเพิ่มเติม</span>
              {backgroundBusy && (
                <span className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" aria-hidden="true" />
              )}
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${toolsMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>

            {toolsMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl z-30 py-2 text-xs animate-modal-in"
              >
                <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  นำเข้า & ส่งออกข้อมูล
                </div>
                {canWrite && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      setExcelFile(null);
                      setExcelPreview(null);
                      setExcelModal(true);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span className="font-medium">นำเข้า / แก้ไขด้วย Excel</span>
                  </button>
                )}
                {canExport && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      downloadExport('contracts', 'xlsx');
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>ส่งออก Excel (.xlsx)</span>
                  </button>
                )}
                {canWrite && (
                  <>
                    <div className="my-1.5 border-t border-slate-100" />
                    <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      สแกน AI & ตรวจสอบเอกสาร
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={Boolean(aiScanStatus?.running || ocrStatus?.running)}
                      onClick={() => {
                        setToolsMenuOpen(false);
                        handleStartAutoPdfScan();
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-slate-700 hover:bg-purple-50 hover:text-purple-800 disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck
                        className={`w-4 h-4 text-purple-600 shrink-0 ${
                          aiScanStatus?.running || ocrStatus?.running ? 'animate-spin' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {aiScanStatus?.running
                          ? `AI กำลังอ่าน (${aiScanStatus.completed}/${aiScanStatus.total})`
                          : ocrStatus?.running
                            ? `กำลังสแกน OCR (${ocrStatus.completed}/${ocrStatus.total})`
                            : 'สแกนอ่าน PDF อัตโนมัติ (AI / OCR)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setTriageOpen(true);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-slate-700 hover:bg-amber-50 hover:text-amber-800 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                      <span>ตรวจสอบ PDF (Split-Screen)</span>
                    </button>
                    {isAdmin && hasLegacyRefCodes && (
                      <>
                        <div className="my-1.5 border-t border-slate-100" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            handleNormalizeRefCodes();
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                        >
                          <FileSignature className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                          <span>จัดรูปแบบรหัสคุมเก่า (PPIT-CT)</span>
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          )}

          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => {
                  setBulkPdfFiles([]);
                  setBulkPdfResult(null);
                  setBulkPdfModal(true);
                }}
                className="btn-soft-sky py-1.5! min-h-8!"
              >
                <Upload className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                อัปโหลด PDF
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary py-1.5! min-h-8!"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                เพิ่มสัญญาใหม่
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="shrink-0 bg-white rounded-2xl px-3 py-2 border border-slate-200/80 shadow-2xs space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadData();
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาเลขที่ภายใน, เลขที่สัญญา, หน่วยงาน, ผู้รับผิดชอบ, ผู้ประสานงาน, เลขที่ LG..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 text-xs font-medium rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
          >
            ค้นหา
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white max-w-[190px]"
          >
            <option value="">ทุกประเภทสัญญา</option>
            {facets.types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกปีงบประมาณ</option>
            {facets.years.map((y) => (
              <option key={y} value={y}>ปี {y}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกสถานะสัญญา</option>
            {CONTRACT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={guaranteeFilter}
            onChange={(e) => setGuaranteeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกสถานะหลักประกัน</option>
            {GUARANTEE_STATUSES.map((s) => (
              <option key={s} value={s}>หลักประกัน: {s}</option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกสถานะการรับเงิน</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>การรับเงิน: {s}</option>
            ))}
          </select>

          <select
            value={completenessFilter}
            onChange={(e) => setCompletenessFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="">ทุกความครบถ้วนเอกสาร</option>
            <option value="สมบูรณ์">เอกสารสมบูรณ์</option>
            <option value="ยังไม่สมบูรณ์">เอกสารยังไม่สมบูรณ์</option>
          </select>
        </div>
      </div>

      {/* Responsive Contracts List: Mobile Cards + Desktop Zero-Scroll Auto-Fit Table */}
      <div className="card-fit-hd">
        <div className="px-3 pt-2.5">
          <BulkActionBar
            count={bulk.count}
            totalFiltered={filteredItems.length}
            onSelectAllFiltered={bulk.selectAll}
            onClear={bulk.clear}
          >
            <button
              type="button"
              onClick={() => {
                const targets = filteredItems.filter((c) => bulk.selectedSet.has(c.id));
                exportRowsToCsv(
                  'contracts',
                  ['เลขที่สัญญา', 'หน่วยงาน', 'ประเภท', 'มูลค่า', 'กำหนดส่งมอบ', 'หมดประกัน', 'สถานะ'],
                  targets.map((c) => [c.contract_no, c.agency, c.contract_type, canViewValues ? c.contract_value : '', c.delivery_date, c.warranty_end_date, c.status])
                );
              }}
              className="btn-secondary py-1! px-2.5! min-h-7!"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออก CSV
            </button>
            {canDelete && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={async () => {
                  const targets = filteredItems.filter((c) => bulk.selectedSet.has(c.id));
                  if (!targets.length) return;
                  if (!window.confirm(`ยืนยันลบสัญญาที่เลือก ${targets.length} ฉบับ ?`)) return;
                  setBulkBusy(true);
                  const { okCount, failCount, firstError } = await runBulkActions(targets, (c) =>
                    apiRequest(`/api/contracts/${c.id}`, { method: 'DELETE' })
                  );
                  setBulkBusy(false);
                  if (okCount > 0) {
                    notify(`ลบสัญญาแล้ว ${okCount} ฉบับ`);
                    bulk.clear();
                    loadData();
                  }
                  if (failCount > 0) notify(`ลบไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> ลบที่เลือก ({bulk.count})
              </button>
            )}
          </BulkActionBar>
        </div>
        <div
          ref={tableWrapRef}
          tabIndex={0}
          role="region"
          aria-label="ตารางทะเบียนสัญญา"
          className="table-fit-hd"
        >
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-400">กำลังโหลดข้อมูลสัญญา...</div>
          ) : filteredItems.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <FileSignature className="w-10 h-10 mx-auto text-slate-300 mb-2" aria-hidden="true" />
              <p className="font-medium text-slate-600">ไม่พบข้อมูลสัญญาที่ตรงเงื่อนไข</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-slate-100">
                {pagedItems.map((item) => {
                  const comp = item.completeness_status || evaluateContractChecklist(item).completeness_status;
                  const hasDelivery = isValidIsoDate(item.delivery_date);
                  const hasWarranty = isValidIsoDate(item.warranty_end_date);
                  return (
                    <div key={item.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailId(item.id)}
                              className="text-sm font-bold text-indigo-700 hover:underline text-left cursor-pointer"
                            >
                              {item.contract_no}
                            </button>
                            <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                              {formatControlCode(item.ref_no) || '-'}
                            </span>
                            {item.budget_year && (
                              <span className="text-[11px] text-slate-400 tabular-nums">ปี {item.budget_year}</span>
                            )}
                          </div>
                        </div>
                        <span className={`inline-flex px-2.5 py-0.5 text-[11px] font-semibold rounded-full border shrink-0 ${statusBadgeClass(item.status)}`}>
                          {item.status}
                        </span>
                      </div>

                      <div>
                        <div className="text-sm font-semibold text-slate-900">{item.agency}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{item.contract_type || 'ไม่ระบุประเภท'}</div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                        {!canViewValues ? (
                          <span className="text-slate-400">มูลค่า: ปกปิด</span>
                        ) : (
                          Number(item.contract_value) > 0 && (
                            <span className="font-bold text-slate-900">฿{formatCurrency(item.contract_value)}</span>
                          )
                        )}
                        {item.installment_count > 0 && (
                          <span className="text-indigo-700 font-medium">
                            งวด {item.paid_installments}/{item.installment_count}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        {item.guarantee_type && item.guarantee_type !== 'ไม่มี' && (
                          <span className={`inline-flex items-center gap-1.5 ${guaranteeTextClass(item.guarantee_status)}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${guaranteeDotClass(item.guarantee_status)}`} aria-hidden="true" />
                            {item.guarantee_type} ({item.guarantee_status})
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <span className={`w-1.5 h-1.5 rounded-full ${paymentDotClass(item.payment_status || 'ยังไม่วางบิล')}`} aria-hidden="true" />
                          {item.payment_status || 'ยังไม่วางบิล'}
                        </span>
                        <span className={comp === 'สมบูรณ์' ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                          {comp === 'สมบูรณ์' ? '✓ เอกสารครบ' : '• เอกสารยังไม่ครบ'}
                        </span>
                      </div>

                      {(hasDelivery || hasWarranty) && (
                        <div className="text-xs text-slate-600 space-y-1 pt-0.5">
                          {hasDelivery && (
                            <div>
                              ส่งมอบ: {formatThaiDate(item.delivery_date)}
                              {!item.actual_delivery_date && <DeadlineBadge date={item.delivery_date} status={item.status} />}
                            </div>
                          )}
                          {hasWarranty && (
                            <div>
                              ประกันถึง: {formatThaiDate(item.warranty_end_date)}
                              <DeadlineBadge date={item.warranty_end_date} status={item.status} />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setDetailId(item.id)}
                          className="btn-secondary py-1.5! px-3! min-h-9!"
                        >
                          <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          แฟ้ม
                        </button>
                        {item.file_path && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewFile({
                                filePath: item.file_path,
                                fileName: item.file_name,
                                title: `สัญญาเลขที่ ${item.contract_no} — ${item.agency}`
                              })
                            }
                            className="btn-soft-sky py-1.5! px-3! min-h-9!"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            PDF
                          </button>
                        )}
                        {canWrite && item.guarantee_status === 'วางค้ำอยู่' && onDraftGuaranteeReturn && (
                          <button
                            type="button"
                            onClick={() => onDraftGuaranteeReturn(item)}
                            className="btn-soft-amber py-1.5! px-3! min-h-9!"
                          >
                            <FileOutput className="w-3.5 h-3.5" aria-hidden="true" />
                            ขอคืนค้ำ
                          </button>
                        )}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="btn-icon text-slate-600 hover:bg-slate-100 ml-auto"
                            aria-label={`แก้ไข ${item.contract_no}`}
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className={`btn-icon text-rose-600 hover:bg-rose-50 ${!canWrite ? 'ml-auto' : ''}`}
                            aria-label={`ลบ ${item.contract_no}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View (6 high-clarity columns + sticky right Actions) */}
              <table className="hidden md:table w-full text-left border-collapse">
                <thead className="bg-slate-50/95">
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-2.5 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={bulk.isPageAllSelected(pagedItems)}
                        onChange={() => bulk.togglePage(pagedItems)}
                        aria-label="เลือกทั้งหมดในหน้านี้"
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 min-w-[250px]">สัญญา / หน่วยงาน</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">มูลค่า / การรับเงิน</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">หลักประกัน</th>
                    <th className="py-2.5 px-3 min-w-[165px]">กำหนดการ / ไฟล์</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">สถานะ</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap sticky right-0 z-10 bg-slate-50/95 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 text-xs">
                  {pagedItems.map((item) => {
                    const comp = item.completeness_status || evaluateContractChecklist(item).completeness_status;
                    const isComplete = comp === 'สมบูรณ์';
                    const hasDelivery = isValidIsoDate(item.delivery_date);
                    const hasWarranty = isValidIsoDate(item.warranty_end_date);
                    const paymentLabel = item.payment_status || 'ยังไม่วางบิล';
                    const hasGuarantee = Boolean(item.guarantee_type && item.guarantee_type !== 'ไม่มี');
                    return (
                      <tr
                        key={item.id}
                        className={`group transition-colors ${
                          bulk.selectedSet.has(item.id) ? 'bg-indigo-50/60' : 'odd:bg-white even:bg-slate-50/45 hover:bg-indigo-50/40'
                        }`}
                      >
                        <td className="py-2 px-2.5 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={bulk.selectedSet.has(item.id)}
                            onChange={() => bulk.toggleOne(item.id)}
                            aria-label={`เลือก ${item.contract_no}`}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-3 align-middle max-w-[330px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => setDetailId(item.id)}
                              className="text-[13px] font-bold text-indigo-700 hover:text-indigo-900 hover:underline text-left truncate cursor-pointer"
                              title={item.contract_no}
                            >
                              {item.contract_no}
                            </button>
                            <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums shrink-0">
                              {formatControlCode(item.ref_no) || '-'}
                            </span>
                            {item.budget_year && (
                              <span className="text-[10px] text-slate-400 tabular-nums shrink-0">ปี {item.budget_year}</span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-800 truncate" title={item.agency}>
                            {item.agency}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.contract_type || 'ไม่ระบุประเภท'}
                            {item.responsible_person ? ` · ${item.responsible_person}` : ''}
                          </div>
                        </td>

                        <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                          {!canViewValues ? (
                            <div className="text-xs text-slate-400">ปกปิด</div>
                          ) : Number(item.contract_value) > 0 ? (
                            <div className="text-[13px] font-bold text-slate-900 tabular-nums">
                              ฿{formatCurrency(item.contract_value)}
                            </div>
                          ) : (
                            <div className="text-xs text-slate-300">—</div>
                          )}
                          <div className="inline-flex items-center justify-end gap-1.5 text-[11px] text-slate-500 mt-0.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${paymentDotClass(paymentLabel)}`}
                              aria-hidden="true"
                            />
                            <span>{paymentLabel}</span>
                          </div>
                        </td>

                        <td className="py-2 px-3 align-middle whitespace-nowrap">
                          {hasGuarantee ? (
                            <>
                              <div className="text-xs font-semibold text-slate-700">{item.guarantee_type}</div>
                              <div
                                className={`inline-flex items-center gap-1.5 text-[11px] mt-0.5 ${guaranteeTextClass(item.guarantee_status)}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${guaranteeDotClass(item.guarantee_status)}`}
                                  aria-hidden="true"
                                />
                                <span>{item.guarantee_status}</span>
                              </div>
                            </>
                          ) : (
                            <span className="text-xs text-slate-300">—</span>
                          )}
                        </td>

                        <td className="py-2 px-3 align-middle text-[11px] text-slate-600 space-y-0.5 whitespace-nowrap">
                          {hasDelivery && (
                            <div className="truncate">
                              ส่งมอบ {formatThaiDate(item.delivery_date)}
                              {!item.actual_delivery_date && (
                                <DeadlineBadge date={item.delivery_date} status={item.status} />
                              )}
                            </div>
                          )}
                          {hasWarranty && (
                            <div className="truncate">
                              ประกัน {formatThaiDate(item.warranty_end_date)}
                              <DeadlineBadge date={item.warranty_end_date} status={item.status} />
                            </div>
                          )}
                          {(item.installment_count > 0 || item.attachment_count > 0) && (
                            <div className="flex items-center gap-2 text-[10px] text-slate-500 tabular-nums">
                              {item.installment_count > 0 && (
                                <span className="text-indigo-700 font-medium">
                                  งวด {item.paid_installments}/{item.installment_count}
                                </span>
                              )}
                              {item.attachment_count > 0 && (
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <Paperclip className="w-3 h-3" aria-hidden="true" />
                                  {item.attachment_count} ไฟล์
                                </span>
                              )}
                            </div>
                          )}
                          {!hasDelivery && !hasWarranty && item.installment_count === 0 && item.attachment_count === 0 && (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="py-2 px-3 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-full border ${statusBadgeClass(item.status)}`}
                          >
                            {item.status}
                          </span>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              isComplete ? 'text-emerald-700 font-medium' : 'text-amber-700/90'
                            }`}
                          >
                            {isComplete ? '✓ เอกสารครบ' : '• ยังไม่ครบ'}
                          </div>
                        </td>

                        <td className="py-2 px-3 align-middle text-right whitespace-nowrap sticky right-0 z-10 bg-white group-even:bg-slate-50 group-hover:bg-indigo-50/90 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]">
                          <div className="inline-flex items-center gap-1">
                            {canWrite && item.guarantee_status === 'วางค้ำอยู่' && onDraftGuaranteeReturn && (
                              <button
                                type="button"
                                onClick={() => onDraftGuaranteeReturn(item)}
                                className="btn-soft-amber py-1! px-2! min-h-7!"
                                title="สร้างร่างหนังสือขอคืนหลักประกันอัตโนมัติ (ยังไม่บันทึก)"
                              >
                                <FileOutput className="w-3.5 h-3.5" aria-hidden="true" />
                                ขอคืนค้ำ
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailId(item.id)}
                              className="btn-secondary py-1! px-2! min-h-7! text-slate-700"
                              title="เปิดแฟ้มสัญญา (หลักประกัน / งวดงาน / แนบไฟล์)"
                            >
                              <FolderOpen className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                              แฟ้ม
                            </button>
                            {item.file_path && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPreviewFile({
                                    filePath: item.file_path,
                                    fileName: item.file_name,
                                    title: `สัญญาเลขที่ ${item.contract_no} — ${item.agency}`
                                  })
                                }
                                className="btn-soft-sky py-1! px-2! min-h-7!"
                                title="เปิดดูไฟล์ PDF"
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                PDF
                              </button>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label={`แก้ไข ${item.contract_no}`}
                                className="btn-icon min-h-7! min-w-7! text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                                title="แก้ไข"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                aria-label={`ลบ ${item.contract_no}`}
                                className="btn-icon min-h-7! min-w-7! text-rose-600 hover:bg-rose-50"
                                title="ลบสัญญา"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>

        {!loading && filteredItems.length > 0 && (
          <PaginationBar
            totalItems={filteredItems.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            autoFit={true}
          />
        )}
      </div>

      {/* Bulk Excel Import / Edit Modal */}
      {excelModal && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-md animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-base">นำเข้า / แก้ไขข้อมูลสัญญาเป็นกลุ่มด้วย Excel</h3>
              <button onClick={() => setExcelModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-indigo-950">ขั้นตอนที่ 1: ดาวน์โหลดแม่แบบข้อมูลสัญญาปัจจุบัน</div>
                  <p className="text-indigo-800 mt-0.5">
                    ไฟล์จะมีรายชื่อสัญญาทั้ง {items.length} ฉบับพร้อมช่องกรอกมูลค่า วันทำสัญญา วันส่งมอบ วันหมดรับประกัน และ Dropdown เลือกสถานะ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadExcelTemplate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  ดาวน์โหลดแม่แบบ (.xlsx)
                </button>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-800">ขั้นตอนที่ 2: อัปโหลดไฟล์ Excel ที่กรอกแล้วเพื่อตรวจสอบก่อนบันทึก</div>
                <label className="flex items-center gap-3 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-400 bg-slate-50 cursor-pointer transition">
                  <Upload className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span className="text-slate-700 truncate">
                    {excelFile ? `เลือกไฟล์: ${excelFile.name}` : 'คลิกเพื่อเลือกไฟล์ .xlsx'}
                  </span>
                  <input
                    type="file"
                    accept=".xlsx"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setExcelFile(f);
                      setExcelPreview(null);
                      if (f) handleExcelCheck(f, true);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {excelBusy && <div className="text-center py-4 text-slate-500">กำลังตรวจสอบข้อมูลในไฟล์ Excel...</div>}

              {excelPreview && (
                <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                      <div className="text-[11px] text-emerald-700">จะอัปเดต</div>
                      <div className="text-xl font-bold text-emerald-900">{excelPreview.updated}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                      <div className="text-[11px] text-slate-500">ไม่เปลี่ยนแปลง</div>
                      <div className="text-xl font-bold text-slate-800">{excelPreview.unchanged}</div>
                    </div>
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                      <div className="text-[11px] text-rose-700">ข้อผิดพลาด</div>
                      <div className="text-xl font-bold text-rose-900">{excelPreview.errors?.length || 0}</div>
                    </div>
                  </div>

                  {excelPreview.samples?.length > 0 && (
                    <div>
                      <div className="font-semibold text-slate-700 mb-1">ตัวอย่างรายการที่จะอัปเดต:</div>
                      <div className="space-y-1 max-h-28 overflow-y-auto">
                        {excelPreview.samples.map((s) => (
                          <div key={s.row} className="text-[11px] text-slate-600">
                            แถว {s.row} (<strong>{s.contract_no}</strong>): {s.fields.join(', ')}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {excelPreview.errors?.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 space-y-1 max-h-32 overflow-y-auto">
                      <div className="font-semibold text-rose-800">รายการที่พบข้อผิดพลาด (จะถูกข้าม):</div>
                      {excelPreview.errors.map((er, i) => (
                        <div key={i} className="text-[11px] text-rose-700">
                          แถว {er.row}: {er.message}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 px-6 py-3.5 border-t border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setExcelModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white cursor-pointer"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={!excelFile || !excelPreview || excelPreview.updated === 0 || excelBusy}
                onClick={() => handleExcelCheck(excelFile, false)}
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                ยืนยันบันทึกการแก้ไข ({excelPreview?.updated || 0} ฉบับ)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Split-Screen PDF Triage Modal */}
      {triageOpen && (
        <ContractTriageModal
          contracts={items}
          onClose={() => setTriageOpen(false)}
          onSavedAll={loadData}
          notify={notify}
        />
      )}

      {/* Contract Folder Detail Modal */}
      {detailId && (
        <ContractDetailModal
          contractId={detailId}
          onClose={() => setDetailId(null)}
          onEdit={(c) => openEditModal(c)}
          onPreviewFile={onPreviewFile}
          onUpdated={loadData}
          onDraftGuaranteeReturn={(c) => {
            setDetailId(null);
            onDraftGuaranteeReturn?.(c);
          }}
          onCreateSaleDoc={
            canWriteSale && onCreateSaleDoc
              ? (c, inst, docType = 'IV') => {
                  setDetailId(null);
                  onCreateSaleDoc(c, inst, docType);
                }
              : undefined
          }
          notify={notify}
        />
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-[#f4f6fa] rounded-3xl shadow-2xl modal-panel-hd-lg animate-modal-in border border-slate-200/80">
            {/* Pinned Modal Header + Quick Section Jump Bar */}
            <div className="bg-white border-b border-slate-200 px-5 sm:px-6 pt-4 pb-3 shrink-0 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <FileSignature className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-slate-900 text-base truncate">
                        {editing ? `แก้ไขข้อมูลสัญญา (${editing.contract_no})` : 'เพิ่มข้อมูลสัญญาใหม่'}
                      </h2>
                      {form.ref_no && (
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {form.ref_no}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      จัดหมวดหมู่ข้อมูลสัญญา การเงิน กำหนดการ หลักประกัน ผู้ติดต่อ และเอกสารแนบไว้ครบในหน้าเดียว
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'contract-sec-1', label: '1. ข้อมูลหลัก' },
                  { id: 'contract-sec-2', label: '2. การเงินและสถานะ' },
                  { id: 'contract-sec-3', label: '3. กำหนดการ' },
                  { id: 'contract-sec-4', label: '4. หลักประกัน' },
                  { id: 'contract-sec-5', label: '5. ผู้ติดต่อ' },
                  { id: 'contract-sec-6', label: '6. เอกสารและไฟล์' }
                ].map((nav) => (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => document.getElementById(nav.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="shrink-0 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border border-slate-200/80 hover:border-indigo-200 transition cursor-pointer"
                  >
                    {nav.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                {/* หมวดที่ 1: ข้อมูลหลักของสัญญา & หน่วยงานคู่สัญญา */}
                <section id="contract-sec-1" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">ข้อมูลหลักของสัญญา & หน่วยงานคู่สัญญา</h3>
                      <p className="text-[11px] text-slate-500">รหัสคุม เลขที่สัญญา ประเภทโครงการ และเชื่อมโยงหน่วยงานจากฐานข้อมูลคู่ค้า</p>
                    </div>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="space-y-3">
                      <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                        1.1 รหัสอ้างอิงและรายละเอียดสัญญา
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">รหัสคุมสัญญา (รันอัตโนมัติ)</label>
                          <input
                            type="text"
                            value={form.ref_no}
                            onChange={(e) => setForm({ ...form, ref_no: e.target.value })}
                            placeholder="เช่น PPIT-CT-0001"
                            className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700 mb-1">สัญญาเลขที่ / เลขที่ PO *</label>
                          <input
                            type="text"
                            value={form.contract_no}
                            onChange={(e) => setForm({ ...form, contract_no: e.target.value })}
                            placeholder="เช่น อด 0033.1.077.2569"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ปีงบประมาณ (พ.ศ.)</label>
                          <input
                            type="text"
                            value={form.budget_year}
                            onChange={(e) => setForm({ ...form, budget_year: e.target.value })}
                            placeholder="2569"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทสัญญา *</label>
                          <input
                            type="text"
                            list="contract-types-list"
                            value={form.contract_type}
                            onChange={(e) => setForm({ ...form, contract_type: e.target.value })}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                            required
                          />
                          <datalist id="contract-types-list">
                            {Array.from(new Set([...CONTRACT_TYPES_SUGGESTED, ...facets.types])).map((t) => (
                              <option key={t} value={t} />
                            ))}
                          </datalist>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อโครงการ / เรื่องสัญญา (ถ้ามี)</label>
                          <input
                            type="text"
                            value={form.title}
                            onChange={(e) => setForm({ ...form, title: e.target.value })}
                            placeholder="ระบบจะตั้งชื่ออัตโนมัติหากเว้นว่าง"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                        1.2 หน่วยงานคู่สัญญา (เชื่อมฐานข้อมูลคู่ค้า & ลูกค้า)
                      </div>
                      <PartnerPicker
                        partners={partnersList}
                        selectedPartnerId={form.partner_id}
                        textValue={form.agency}
                        onTextChange={(val) => setForm((prev) => ({ ...prev, agency: val }))}
                        onSelectPartner={(p) =>
                          setForm((prev) => ({
                            ...prev,
                            partner_id: p ? String(p.id) : '',
                            agency: p ? p.name : prev.agency,
                            contact_name: p ? p.contact_name || prev.contact_name : prev.contact_name,
                            contact_phone: p ? p.contact_phone || p.phone || prev.contact_phone : prev.contact_phone
                          }))
                        }
                        onSelectContact={(ct) =>
                          setForm((prev) => ({
                            ...prev,
                            contact_name: ct.full_name || prev.contact_name,
                            contact_phone: ct.phone || prev.contact_phone
                          }))
                        }
                        label="เลือกหรือค้นหาหน่วยงานคู่สัญญา"
                        placeholder="เช่น รพ.อุดรธานี หรือพิมพ์รหัสคู่ค้า (GOV-... / COM-...)"
                        required
                      />
                    </div>
                  </div>
                </section>

                {/* หมวดที่ 2: มูลค่า การเงิน และสถานะดำเนินการ */}
                <section id="contract-sec-2" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">มูลค่า การเงิน และสถานะดำเนินการ</h3>
                      <p className="text-[11px] text-slate-500">ยอดเงินตามสัญญา อัตราค่าปรับ และสถานะการส่งมอบ/วางบิล</p>
                    </div>
                  </div>
                  <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">มูลค่าสัญญา (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.contract_value}
                        onChange={(e) => setForm({ ...form, contract_value: e.target.value })}
                        placeholder="0.00"
                        className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">ค่าปรับล่าช้า (% / วัน)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.penalty_rate}
                        onChange={(e) => setForm({ ...form, penalty_rate: e.target.value })}
                        placeholder="เช่น 0.2"
                        className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">สถานะสัญญา</label>
                      <select
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        {CONTRACT_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">สถานะการรับเงิน</label>
                      <select
                        value={form.payment_status}
                        onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      >
                        {PAYMENT_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                {/* หมวดที่ 3: กำหนดการสำคัญ */}
                <section id="contract-sec-3" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-amber-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <CalendarDays className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">กำหนดการสำคัญ (ลงนาม / ส่งมอบ / ตรวจรับ / รับประกัน)</h3>
                      <p className="text-[11px] text-slate-500">ใช้คำนวณการแจ้งเตือนวันครบกำหนดส่งมอบและวันสิ้นสุดประกันล่วงหน้าอัตโนมัติ</p>
                    </div>
                  </div>
                  <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        3.1 การลงนามและการส่งมอบงาน
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">วันที่ทำสัญญา</label>
                          <ThaiDateInput value={form.sign_date} onChange={(e) => setForm({ ...form, sign_date: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">ครบกำหนดส่งมอบ</label>
                          <ThaiDateInput value={form.delivery_date} onChange={(e) => setForm({ ...form, delivery_date: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">วันที่ส่งมอบจริง</label>
                          <ThaiDateInput value={form.actual_delivery_date} onChange={(e) => setForm({ ...form, actual_delivery_date: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 space-y-3">
                      <div className="text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                        3.2 การตรวจรับและระยะเวลารับประกัน
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">วันที่ตรวจรับงาน</label>
                          <ThaiDateInput value={form.inspection_date} onChange={(e) => setForm({ ...form, inspection_date: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">วันสิ้นสุดสัญญา</label>
                          <ThaiDateInput value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">วันสิ้นสุดรับประกัน</label>
                          <ThaiDateInput value={form.warranty_end_date} onChange={(e) => setForm({ ...form, warranty_end_date: e.target.value })} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white" />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* หมวดที่ 4: หลักประกันสัญญา */}
                <section id="contract-sec-4" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      4
                    </span>
                    <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">หลักประกันสัญญา (ค้ำเงินสด / หนังสือค้ำประกันธนาคาร LG)</h3>
                      <p className="text-[11px] text-slate-500">ติดตามสถานะการวางค้ำประกันและการทำเรื่องขอคืนเมื่อครบรับประกัน</p>
                    </div>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold text-sky-700 uppercase tracking-wider">4.1 ประเภทและวงเงินหลักประกัน</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ประเภทหลักประกัน</label>
                          <select
                            value={form.guarantee_type}
                            onChange={(e) => {
                              const val = e.target.value;
                              setForm({
                                ...form,
                                guarantee_type: val,
                                guarantee_status: val === 'ไม่มี' ? 'ไม่มี' : form.guarantee_status === 'ไม่มี' ? 'วางค้ำอยู่' : form.guarantee_status
                              });
                            }}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          >
                            {GUARANTEE_TYPES.map((g) => (
                              <option key={g} value={g}>{g}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">จำนวนเงินหลักประกัน (บาท)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={form.guarantee_amount}
                            onChange={(e) => setForm({ ...form, guarantee_amount: e.target.value })}
                            placeholder="0.00"
                            className="w-full px-3 py-2 text-sm tabular-nums rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">สถานะหลักประกัน</label>
                          <select
                            value={form.guarantee_status}
                            onChange={(e) => setForm({ ...form, guarantee_status: e.target.value })}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          >
                            {GUARANTEE_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`pt-3 border-t border-slate-100 space-y-2.5 transition ${
                        form.guarantee_type === 'ไม่มี' ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-sky-700 uppercase tracking-wider">
                          4.2 เอกสารค้ำประกันและการขอคืน
                        </span>
                        {form.guarantee_type === 'ไม่มี' && (
                          <span className="text-[11px] text-slate-400">
                            เลือกประเภทหลักประกันด้านบนเพื่อระบุรายละเอียดเพิ่มเติม
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">เล่มที่</label>
                          <input
                            type="text"
                            value={form.guarantee_book_no}
                            onChange={(e) => setForm({ ...form, guarantee_book_no: e.target.value })}
                            placeholder="เช่น 001 (กรณีใบเสร็จ)"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่ LG / เลขที่ใบเสร็จ</label>
                          <input
                            type="text"
                            value={form.guarantee_no}
                            onChange={(e) => setForm({ ...form, guarantee_no: e.target.value })}
                            placeholder="ระบุเลขที่เอกสารค้ำประกัน"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ธนาคาร / ผู้ออกหลักประกัน</label>
                          <input
                            type="text"
                            value={form.guarantee_bank}
                            onChange={(e) => setForm({ ...form, guarantee_bank: e.target.value })}
                            placeholder="เช่น ธ.กสิกรไทย / เงินสด"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ได้รับคืนหลักประกัน</label>
                          <ThaiDateInput
                            value={form.guarantee_return_date}
                            onChange={(e) => setForm({ ...form, guarantee_return_date: e.target.value })}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* หมวดที่ 5: ผู้รับผิดชอบและผู้ประสานงาน */}
                <section id="contract-sec-5" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-violet-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      5
                    </span>
                    <Users className="w-4 h-4 text-violet-600 shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">ผู้รับผิดชอบและผู้ประสานงาน</h3>
                      <p className="text-[11px] text-slate-500">แบ่งผู้ดูแลฝั่งห้างฯ และผู้ติดต่อหลักของหน่วยงานคู่สัญญา</p>
                    </div>
                  </div>
                  <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2">
                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">5.1 ฝั่งบริษัท (PPIT)</div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">ผู้รับผิดชอบ (Sale / PM)</label>
                        <input
                          type="text"
                          value={form.responsible_person}
                          onChange={(e) => setForm({ ...form, responsible_person: e.target.value })}
                          placeholder="ชื่อพนักงานที่ดูแล"
                          className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-2 p-3.5 rounded-xl bg-violet-50/40 border border-violet-200/70 space-y-2">
                      <div className="text-[11px] font-bold text-violet-800 uppercase tracking-wider">
                        5.2 ผู้ประสานงานฝั่งหน่วยงานคู่สัญญา
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้ประสานงาน</label>
                          <input
                            type="text"
                            value={form.contact_name}
                            onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                            placeholder="ชื่อเจ้าหน้าที่พัสดุ / ผู้ติดต่อ"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรผู้ประสานงาน</label>
                          <input
                            type="text"
                            value={form.contact_phone}
                            onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                            placeholder="08x-xxx-xxxx"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* หมวดที่ 6: ไฟล์สัญญา เช็คลิสต์เอกสาร และหมายเหตุ */}
                <section id="contract-sec-6" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      6
                    </span>
                    <Paperclip className="w-4 h-4 text-slate-700 shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold text-slate-900">ไฟล์สัญญา เช็คลิสต์เอกสาร และหมายเหตุ</h3>
                      <p className="text-[11px] text-slate-500">อัปโหลดไฟล์ PDF สัญญาหลัก บันทึกหมายเหตุ และตรวจสอบเอกสารประกอบครบชุด</p>
                    </div>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        6.1 ไฟล์สัญญาหลัก (PDF) และหมายเหตุเพิ่มเติม
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">ไฟล์สัญญาหลัก (PDF)</label>
                          <label className="flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50 cursor-pointer transition min-h-[70px]">
                            <Upload className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span className="text-xs text-slate-600 truncate">
                              {file
                                ? `เลือกไฟล์: ${file.name}`
                                : editing?.file_name
                                ? `ไฟล์ปัจจุบัน: ${editing.file_name}`
                                : 'คลิกเพื่อเลือกไฟล์ PDF'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,application/pdf"
                              onChange={(e) => setFile(e.target.files?.[0] || null)}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุเพิ่มเติม</label>
                          <textarea
                            rows={2}
                            value={form.notes}
                            onChange={(e) => setForm({ ...form, notes: e.target.value })}
                            placeholder="เงื่อนไขพิเศษ, รายละเอียดอุปกรณ์..."
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 min-h-[70px] focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                        6.2 เช็คลิสต์เอกสารประกอบสัญญา (16 รายการ)
                      </div>
                      <ContractChecklistPanel
                        contract={{ ...editing, ...form }}
                        checklistState={checklistState}
                        onChangeChecklist={setChecklistState}
                        queuedFiles={queuedChecklistFiles}
                        onQueueFile={(docKey, fObj) =>
                          setQueuedChecklistFiles((prev) => ({ ...prev, [docKey]: fObj }))
                        }
                        notify={notify}
                      />
                    </div>
                  </div>
                </section>
              </div>

              {/* Pinned Modal Footer */}
              <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <span className="text-[11px] text-slate-500">* ช่องที่มีเครื่องหมายดอกจันจำเป็นต้องกรอก</span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="btn-secondary"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-primary"
                  >
                    {saving ? 'กำลังบันทึก...' : 'บันทึกสัญญา'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {bulkPdfModal && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-3xl shadow-2xl modal-panel-hd-md animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-base font-bold text-slate-900">อัปโหลดไฟล์ PDF สัญญาเข้าฐานข้อมูลโดยตรง</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  เลือกหรือลากวางไฟล์ PDF ได้พร้อมกันสูงสุด 50 ไฟล์ ระบบจะดึงข้อมูลจากชื่อไฟล์ นับหน้า และตรวจสอบไฟล์ซ้ำอัตโนมัติ
                </p>
              </div>
              <button
                onClick={() => setBulkPdfModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkPdfUpload} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = Array.from(e.dataTransfer.files || []).filter((f) =>
                    f.name.toLowerCase().endsWith('.pdf')
                  );
                  if (dropped.length) {
                    setBulkPdfFiles((prev) => [...prev, ...dropped].slice(0, 50));
                    setBulkPdfResult(null);
                  }
                }}
                className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-sky-300 bg-sky-50/40 hover:bg-sky-50 rounded-2xl p-6 cursor-pointer transition"
              >
                <Upload className="w-8 h-8 text-sky-600" />
                <div className="font-semibold text-slate-800 text-sm">คลิกเลือกไฟล์ PDF หรือลากไฟล์มาวางที่นี่</div>
                <div className="text-slate-500">รองรับสูงสุด 50 ไฟล์ต่อครั้ง (ไฟล์ละไม่เกิน 50 MB)</div>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    if (picked.length) {
                      setBulkPdfFiles((prev) => [...prev, ...picked].slice(0, 50));
                      setBulkPdfResult(null);
                    }
                  }}
                />
              </label>

              {bulkPdfFiles.length > 0 && (
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between font-semibold text-slate-700">
                    <span>ไฟล์ที่เลือก ({bulkPdfFiles.length} ไฟล์)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setBulkPdfFiles([]);
                        setBulkPdfResult(null);
                      }}
                      className="text-rose-600 hover:underline cursor-pointer"
                    >
                      ล้างรายการ
                    </button>
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                    {bulkPdfFiles.map((f, idx) => (
                      <div key={idx} className="px-4 py-2 flex items-center justify-between gap-2">
                        <span className="truncate text-slate-800">{f.name}</span>
                        <span className="text-slate-400 shrink-0">{(f.size / (1024 * 1024)).toFixed(2)} MB</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {bulkPdfResult && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
                  <div className="font-bold text-emerald-900">
                    ผลลัพธ์: นำเข้าสำเร็จ {bulkPdfResult.imported} ไฟล์ • ข้าม {bulkPdfResult.skipped} ไฟล์
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {(bulkPdfResult.items || []).map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-slate-700">{it.file_name}</span>
                        {it.status === 'imported' ? (
                          <span className="text-emerald-700 font-semibold shrink-0">
                            นำเข้าแล้ว ({it.contract_no}, {it.page_count} หน้า)
                          </span>
                        ) : (
                          <span className="text-amber-700 shrink-0">{it.reason || 'ข้าม'}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkPdfModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  disabled={bulkPdfBusy || bulkPdfFiles.length === 0}
                  className="px-5 py-2 rounded-xl bg-sky-600 text-white font-semibold hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
                >
                  {bulkPdfBusy ? 'กำลังอัปโหลดเข้าฐานข้อมูล...' : `อัปโหลด ${bulkPdfFiles.length} ไฟล์`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {folderModalOpen && (
        <ContractFolderModal
          currentUser={currentUser}
          onClose={() => setFolderModalOpen(false)}
          onPreviewFile={onPreviewFile}
          onOpenContract={(id) => {
            setFolderModalOpen(false);
            setDetailId(id);
          }}
          onImportFolder={handleImportFolder}
          notify={notify}
        />
      )}
    </div>
  );
}
