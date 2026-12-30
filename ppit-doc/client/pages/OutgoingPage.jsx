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
  FileText,
  Download,
  PenTool,
  Printer,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Ban,
  Unlock,
  Send
} from 'lucide-react';
import { apiRequest, downloadExport } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions, exportRowsToCsv } from '../../../client/src/components/BulkActionBar';
import {
  formatThaiDate,
  OUTGOING_CATEGORIES,
  OUTGOING_STATUSES,
  statusBadgeClass
} from '../../../client/src/utils/format';
import SignaturePad from '../../../client/src/components/SignaturePad';
import OfficialLetterPrintModal from '../components/OfficialLetterPrintModal';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import PartnerPicker from '../../../client/src/components/PartnerPicker';
import {
  fetchCentralCategories,
  fetchCentralEmployees,
  fetchCentralPartners,
  subscribeCentralUpdate
} from '../../../client/src/utils/centralData';

export default function OutgoingPage({
  currentUser,
  onPreviewFile,
  notify,
  companyInfo = {},
  pendingDraft,
  onClearPendingDraft
}) {
  const isAdmin = currentUser?.role === 'admin';
  const canDelete = isAdmin || currentUser?.permissions?.can_delete;
  const [items, setItems] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulk = useBulkSelection(items);
  const [contracts, setContracts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [partnersList, setPartnersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const tableWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableWrapRef, {
    rowHeight: 62,
    headerHeight: 38,
    buffer: 6,
    minRows: 4
  });
  const [currentPage, setCurrentPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [isAutoDraft, setIsAutoDraft] = useState(false);
  const [markGuaranteeRequested, setMarkGuaranteeRequested] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    doc_number: '',
    doc_date: new Date().toISOString().slice(0, 10),
    category: 'หนังสือราชการ',
    category_code: 'OF',
    subject: '',
    recipient: '',
    partner_id: '',
    sender_name: '',
    creator_employee_id: '',
    approver_employee_id: '',
    reference_contract_id: '',
    reference_incoming_id: '',
    status: 'รอส่ง',
    attachments_text: '',
    body_content: '',
    notes: ''
  });
  const [file, setFile] = useState(null);

  // Digital Sign & Approve modal
  const [signDoc, setSignDoc] = useState(null);
  const [signApproverId, setSignApproverId] = useState('');
  const [signOverride, setSignOverride] = useState('');
  const [signing, setSigning] = useState(false);

  // Print A4 preview modal
  const [printDoc, setPrintDoc] = useState(null);

  async function loadCategoriesAndEmployees(force = false) {
    try {
      const [cats, emps] = await Promise.all([
        fetchCentralCategories({ activeOnly: true, force }),
        fetchCentralEmployees({ activeOnly: true, force })
      ]);
      setCategories(cats);
      setEmployees(emps);
      return { cats, emps };
    } catch {
      return { cats: [], emps: [] };
    }
  }

  async function loadData() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      const res = await apiRequest(`/api/outgoing?${params.toString()}`);
      setItems(res.data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCurrentPage(1);
    loadData();
  }, [statusFilter, categoryFilter, pageSize]);

  useEffect(() => {
    let active = true;
    const loadPartners = (force = false) => {
      fetchCentralPartners({ activeOnly: true, force })
        .then((list) => {
          if (active) setPartnersList(list);
        })
        .catch(() => {});
    };
    loadCategoriesAndEmployees(false);
    apiRequest('/api/contracts')
      .then((res) => {
        if (active) setContracts(res.data || []);
      })
      .catch(() => {});
    loadPartners(false);
    const unsubPartners = subscribeCentralUpdate('PARTNERS', () => loadPartners(true));
    const unsubEmpCat = subscribeCentralUpdate(['EMPLOYEES', 'CATEGORIES'], () => loadCategoriesAndEmployees(true));
    return () => {
      active = false;
      unsubPartners();
      unsubEmpCat();
    };
  }, []);

  async function fetchNextDocNumber(codeOrName) {
    try {
      const r = await apiRequest(`/api/outgoing/next-number?code=${encodeURIComponent(codeOrName)}`);
      return r.doc_number || '';
    } catch {
      return '';
    }
  }

  // Handle auto-draft from Contracts / Alerts (NOT saved yet — opens modal for review & edit)
  useEffect(() => {
    if (!pendingDraft) return;
    (async () => {
      const { cats, emps } =
        categories.length > 0 && employees.length > 0
          ? { cats: categories, emps: employees }
          : await loadCategoriesAndEmployees();

      const preferredCat =
        cats.find((c) => c.code === pendingDraft.preferred_code) ||
        cats.find((c) => c.code === 'OF') ||
        cats[0] || { code: 'WR', name: 'หนังสือรับประกัน' };

      const nextNum = await fetchNextDocNumber(preferredCat.code);
      const defaultCreator = emps.find((e) => e.is_creator && !e.is_approver) || emps.find((e) => e.is_creator);
      const defaultApprover = emps.find((e) => e.is_approver);

      setEditing(null);
      setFile(null);
      setIsAutoDraft(true);
      setMarkGuaranteeRequested(!!pendingDraft.mark_guarantee_requested);
      setForm({
        doc_number: nextNum,
        doc_date: new Date().toISOString().slice(0, 10),
        category: preferredCat.name,
        category_code: preferredCat.code,
        subject: pendingDraft.subject || '',
        recipient: pendingDraft.recipient || '',
        partner_id: pendingDraft.partner_id || '',
        sender_name: defaultCreator?.full_name || '',
        creator_employee_id: defaultCreator ? String(defaultCreator.id) : '',
        approver_employee_id: defaultApprover ? String(defaultApprover.id) : '',
        reference_contract_id: pendingDraft.reference_contract_id || '',
        reference_incoming_id: pendingDraft.reference_incoming_id || '',
        status: pendingDraft.status || 'ร่าง',
        attachments_text: pendingDraft.attachments_text || '',
        body_content: pendingDraft.body_content || '',
        notes: pendingDraft.notes || ''
      });
      setModalOpen(true);
      onClearPendingDraft?.();
    })();
  }, [pendingDraft]);

  async function openCreateModal() {
    setEditing(null);
    setFile(null);
    setIsAutoDraft(false);
    setMarkGuaranteeRequested(false);
    const firstCat = categories[0] || { code: 'OF', name: 'หนังสือราชการ' };
    const nextNum = await fetchNextDocNumber(firstCat.code);
    const defaultCreator = employees.find((e) => e.is_creator && !e.is_approver) || employees.find((e) => e.is_creator);
    const defaultApprover = employees.find((e) => e.is_approver);
    setForm({
      doc_number: nextNum,
      doc_date: new Date().toISOString().slice(0, 10),
      category: firstCat.name,
      category_code: firstCat.code,
      subject: '',
      recipient: '',
      partner_id: '',
      sender_name: defaultCreator?.full_name || '',
      creator_employee_id: defaultCreator ? String(defaultCreator.id) : '',
      approver_employee_id: defaultApprover ? String(defaultApprover.id) : '',
      reference_contract_id: '',
      reference_incoming_id: '',
      status: 'รอส่ง',
      attachments_text: '',
      body_content: '',
      notes: ''
    });
    setModalOpen(true);
  }

  async function handleCategoryChange(catName) {
    const matched = categories.find((c) => c.name === catName);
    const code = matched ? matched.code : '';
    if (!editing && code) {
      const nextNum = await fetchNextDocNumber(code);
      setForm((prev) => ({ ...prev, category: catName, category_code: code, doc_number: nextNum }));
    } else {
      setForm((prev) => ({ ...prev, category: catName, category_code: code }));
    }
  }

  function openEditModal(item) {
    setEditing(item);
    setFile(null);
    setIsAutoDraft(false);
    setMarkGuaranteeRequested(false);
    const matched = categories.find((c) => c.name === item.category);
    setForm({
      doc_number: item.doc_number || '',
      doc_date: item.doc_date || new Date().toISOString().slice(0, 10),
      category: item.category || 'หนังสือราชการ',
      category_code: matched ? matched.code : '',
      subject: item.subject || '',
      recipient: item.recipient || '',
      partner_id: item.partner_id ? String(item.partner_id) : item.resolved_partner_id ? String(item.resolved_partner_id) : '',
      sender_name: item.sender_name || '',
      creator_employee_id: item.creator_employee_id ? String(item.creator_employee_id) : '',
      approver_employee_id: item.approver_employee_id ? String(item.approver_employee_id) : '',
      reference_contract_id: item.reference_contract_id ? String(item.reference_contract_id) : '',
      reference_incoming_id: item.reference_incoming_id ? String(item.reference_incoming_id) : '',
      status: item.status || 'รอส่ง',
      attachments_text: item.attachments_text || '',
      body_content: item.body_content || '',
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
      if (markGuaranteeRequested) fd.append('mark_guarantee_requested', '1');
      if (file) fd.append('file', file);

      if (editing) {
        await apiRequest(`/api/outgoing/${editing.id}`, { method: 'PUT', body: fd });
        notify('อัปเดตเอกสารออกเรียบร้อยแล้ว');
      } else {
        await apiRequest('/api/outgoing', { method: 'POST', body: fd });
        notify('บันทึกเอกสารออกใหม่เรียบร้อยแล้ว');
      }
      setModalOpen(false);
      setIsAutoDraft(false);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleVoid(item) {
    const reason = window.prompt(`ระบุเหตุผลที่ต้องการยกเลิกเอกสารเลขที่ ${item.doc_number} (เลขที่จะถูกคงไว้ในทะเบียน):`);
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) notify('กรุณาระบุเหตุผลอย่างน้อย 3 ตัวอักษร', 'error');
      return;
    }
    try {
      await apiRequest(`/api/outgoing/${item.id}/void`, {
        method: 'POST',
        body: { reason: reason.trim() }
      });
      notify(`ยกเลิกเอกสาร ${item.doc_number} เรียบร้อยแล้ว`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleRevokeApproval(item) {
    const reason = window.prompt(`ระบุเหตุผลที่ต้องการยกเลิกลายเซ็นดิจิทัลของเอกสาร ${item.doc_number}:`);
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) notify('กรุณาระบุเหตุผลอย่างน้อย 3 ตัวอักษร', 'error');
      return;
    }
    try {
      await apiRequest(`/api/outgoing/${item.id}/revoke-approval`, {
        method: 'POST',
        body: { reason: reason.trim() }
      });
      notify(`ยกเลิกลายเซ็นเอกสาร ${item.doc_number} แล้ว (สามารถแก้ไขได้)`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function openSignModal(doc) {
    const defaultApprover =
      doc.approver_employee_id
        ? String(doc.approver_employee_id)
        : employees.find((e) => e.is_approver)
        ? String(employees.find((e) => e.is_approver).id)
        : '';
    const emp = employees.find((e) => String(e.id) === defaultApprover);
    setSignDoc(doc);
    setSignApproverId(defaultApprover);
    setSignOverride(emp?.signature_data || '');
  }

  async function handleApproveSign(e) {
    e.preventDefault();
    if (!signDoc) return;
    setSigning(true);
    try {
      await apiRequest(`/api/outgoing/${signDoc.id}/approve`, {
        method: 'POST',
        body: {
          approver_employee_id: signApproverId,
          signature_override: signOverride
        }
      });
      notify(`ลงนามอนุมัติดิจิทัลเอกสาร ${signDoc.doc_number} เรียบร้อยแล้ว`);
      setSignDoc(null);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSigning(false);
    }
  }

  async function handleRequestApproval(item) {
    try {
      const res = await apiRequest(`/api/outgoing/${item.id}/request-approval`, { method: 'POST' });
      const chMsg = res.sent ? ` และแจ้งเตือนผ่าน ${res.channels.join(', ')} แล้ว` : '';
      notify(`ส่งขออนุมัติออนไลน์เอกสาร ${item.doc_number} เรียบร้อย${chMsg}`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleUpdateDeliveryStatus(item, nextStatus) {
    try {
      await apiRequest(`/api/outgoing/${item.id}/delivery-status`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });
      notify(`อัปเดตสถานะเอกสาร ${item.doc_number} เป็น "${nextStatus}" เรียบร้อยแล้ว`);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const creators = employees.filter((e) => e.is_creator);
  const approvers = employees.filter((e) => e.is_approver);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="page-fit-hd">
      {/* Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">ทะเบียนเอกสารออก</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            ออกเลขที่เอกสารอัตโนมัติ (PPIT-XX0001) ระบุผู้สร้าง/ผู้อนุมัติ และลงนามดิจิทัล
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => downloadExport('outgoing', 'xlsx')}
            className="btn-secondary py-1.5! min-h-8!"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Excel
          </button>
          <button
            onClick={() => downloadExport('outgoing', 'csv')}
            className="btn-secondary py-1.5! min-h-8!"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            CSV
          </button>
          <button
            onClick={openCreateModal}
            className="btn-primary py-1.5! min-h-8!"
          >
            <Plus className="w-4 h-4" />
            ออกเอกสารใหม่
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="shrink-0 bg-white rounded-2xl px-3 py-2 border border-slate-200/80 shadow-2xs flex flex-col md:flex-row gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadData();
          }}
          className="flex-1 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาเลขที่เอกสาร, เรื่อง, ผู้รับ, ผู้จัดทำ, ผู้อนุมัติ..."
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

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">ทุกหมวดหนังสือ</option>
          {(categories.length > 0 ? categories : OUTGOING_CATEGORIES.map((n) => ({ code: '', name: n }))).map((c) => (
            <option key={c.name} value={c.name}>
              {c.code ? `[${c.code}] ${c.name}` : c.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">ทุกสถานะ</option>
          {OUTGOING_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="card-fit-hd">
        <div className="px-3 pt-2.5">
          <BulkActionBar
            count={bulk.count}
            totalFiltered={items.length}
            onSelectAllFiltered={bulk.selectAll}
            onClear={bulk.clear}
          >
            <button
              type="button"
              onClick={() => {
                const targets = items.filter((it) => bulk.selectedSet.has(it.id));
                exportRowsToCsv(
                  'outgoing_documents',
                  ['เลขที่เอกสาร', 'วันที่', 'ประเภท', 'เรื่อง', 'เรียน / ผู้รับ', 'สถานะ'],
                  targets.map((o) => [o.doc_number, o.doc_date, o.category, o.subject, o.recipient, o.approval_status || o.status])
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
                  const targets = items.filter((it) => bulk.selectedSet.has(it.id));
                  if (!targets.length) return;
                  if (!window.confirm(`ยืนยันลบหนังสือส่งออกที่เลือก ${targets.length} ฉบับ ?`)) return;
                  setBulkBusy(true);
                  const { okCount, failCount, firstError } = await runBulkActions(targets, (it) =>
                    apiRequest(`/api/outgoing/${it.id}`, { method: 'DELETE' })
                  );
                  setBulkBusy(false);
                  if (okCount > 0) {
                    notify(`ลบหนังสือส่งออกแล้ว ${okCount} ฉบับ`);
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
        <div ref={tableWrapRef} className="table-fit-hd">
          <table className="w-full text-left border-collapse">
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
                <th className="py-2 px-2 sm:py-2.5 sm:px-3 whitespace-nowrap">เลขที่เอกสาร</th>
                <th className="hidden md:table-cell py-2.5 px-3 whitespace-nowrap">วันที่</th>
                <th className="py-2 px-2 sm:py-2.5 sm:px-3">ประเภท / เรื่อง</th>
                <th className="hidden sm:table-cell py-2.5 px-3">เรียน / ผู้รับ</th>
                <th className="py-2 px-2 sm:py-2.5 sm:px-3 whitespace-nowrap">การลงนาม / สถานะ</th>
                <th className="py-2 px-2 sm:py-2.5 sm:px-3 text-right whitespace-nowrap md:sticky md:right-0 md:z-10 bg-slate-50/95 md:shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]">
                  จัดการ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">กำลังโหลดข้อมูล...</td>
                </tr>
              ) : pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-medium text-slate-600">ยังไม่มีรายการเอกสารออก</p>
                    <p className="text-xs mt-1">คลิกปุ่ม "ออกเอกสารใหม่" เพื่อเริ่มออกเลขที่เอกสาร</p>
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => (
                  <tr key={item.id} className={`group hover:bg-slate-50/70 transition ${bulk.selectedSet.has(item.id) ? 'bg-indigo-50/50' : ''}`}>
                    <td className="py-2 px-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={bulk.selectedSet.has(item.id)}
                        onChange={() => bulk.toggleOne(item.id)}
                        aria-label={`เลือก ${item.doc_number}`}
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="font-semibold text-indigo-700">{item.doc_number}</span>
                      {item.ref_contract_no && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[140px]">อ้างอิง: {item.ref_contract_no}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-slate-600 text-xs">
                      {formatThaiDate(item.doc_date)}
                    </td>
                    <td className="py-2 px-3 max-w-[340px]">
                      <div className="flex items-center gap-1.5 mb-0.5 min-w-0">
                        <span className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                          {item.category}
                        </span>
                        <span className="font-medium text-slate-900 truncate" title={item.subject}>{item.subject}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        ผู้จัดทำ: {item.creator_name || item.sender_name || '-'}
                        {item.approver_name ? ` • ผู้อนุมัติ: ${item.approver_name}` : ''}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-slate-700 max-w-[220px]">
                      <div className="truncate font-medium text-slate-800" title={item.recipient}>{item.recipient}</div>
                      {item.partner_code && (
                        <div className="text-[10px] text-indigo-700 flex items-center gap-1.5 mt-0.5 truncate">
                          <span className="px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200 font-mono text-[10px] shrink-0">
                            {item.partner_code}
                          </span>
                          {(item.partner_contact_phone || item.partner_phone) && (
                            <span className="text-slate-500 truncate">โทร {item.partner_contact_phone || item.partner_phone}</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex px-2 py-0.5 text-[10px] font-medium rounded-full border ${statusBadgeClass(item.status)}`}>
                          {item.status}
                        </span>
                        {!item.voided_at && item.approval_status === 'อนุมัติแล้ว' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            ลงนามแล้ว
                          </span>
                        ) : !item.voided_at ? (
                          <span className="inline-flex px-2 py-0.5 text-[10px] font-medium rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            {item.approval_status || 'รออนุมัติ'}
                          </span>
                        ) : null}
                      </div>
                      {item.voided_at && (
                        <div className="text-[10px] text-rose-600 max-w-[180px] truncate mt-0.5" title={item.void_reason}>
                          เหตุผล: {item.void_reason}
                        </div>
                      )}
                      {!item.voided_at && item.approval_status === 'อนุมัติแล้ว' && item.approval_hash && (
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          รหัส: {item.approval_hash.slice(0, 12).toUpperCase().match(/.{4}/g)?.join('-')}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]">
                      <div className="inline-flex items-center gap-1">
                        {!item.voided_at && item.approval_status !== 'อนุมัติแล้ว' && (
                          <>
                            <button
                              onClick={() => handleRequestApproval(item)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition cursor-pointer"
                              title="ส่งขออนุมัติออนไลน์ไปมือถือ Admin (แจ้งเตือน Telegram/LINE)"
                            >
                              <Send className="w-3 h-3" />
                              ขออนุมัติ
                            </button>
                            <button
                              onClick={() => openSignModal(item)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer"
                              title="ลงนามอนุมัติดิจิทัล"
                            >
                              <PenTool className="w-3 h-3" />
                              ลงนาม
                            </button>
                          </>
                        )}
                        {!item.voided_at && item.approval_status === 'อนุมัติแล้ว' && item.status === 'รอส่ง' && (
                          <button
                            onClick={() => handleUpdateDeliveryStatus(item, 'ส่งแล้ว')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition cursor-pointer"
                            title="บันทึกว่าส่งเอกสารให้ปลายทางแล้ว"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            ส่งแล้ว
                          </button>
                        )}
                        {!item.voided_at && item.approval_status === 'อนุมัติแล้ว' && item.status === 'ส่งแล้ว' && (
                          <button
                            onClick={() => handleUpdateDeliveryStatus(item, 'ตอบรับแล้ว')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer"
                            title="บันทึกว่าหน่วยงานปลายทางตอบรับแล้ว"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            ตอบรับแล้ว
                          </button>
                        )}
                        {!item.voided_at && item.approval_status === 'อนุมัติแล้ว' && isAdmin && (
                          <button
                            onClick={() => handleRevokeApproval(item)}
                            className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                            title="ยกเลิกลายเซ็นเพื่อปลดล็อกแก้ไข (Admin)"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => setPrintDoc(item)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 transition cursor-pointer"
                          title="พรีวิว / พิมพ์หนังสือ A4"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {item.file_path && (
                          <button
                            onClick={() =>
                              onPreviewFile({
                                filePath: item.file_path,
                                fileName: item.file_name,
                                title: `${item.doc_number} — ${item.subject}`
                              })
                            }
                            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                            title="ดูไฟล์แนบ"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!item.voided_at && item.approval_status !== 'อนุมัติแล้ว' && (
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                            title="แก้ไข"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!item.voided_at && (item.approval_status !== 'อนุมัติแล้ว' || isAdmin) && (
                          <button
                            onClick={() => handleVoid(item)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="ยกเลิกเอกสาร (Void — รักษาเลขที่ไว้ในทะเบียน)"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={items.length}
          currentPage={safePage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          autoFit={true}
        />
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-lg animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="font-bold text-slate-900 text-base">
                {editing
                  ? `แก้ไขเอกสารออก (${editing.doc_number})`
                  : isAutoDraft
                  ? 'ร่างหนังสือขอคืนหลักประกันสัญญา (สร้างอัตโนมัติ — ยังไม่บันทึก)'
                  : 'ออกเอกสารใหม่'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
              {isAutoDraft && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">ระบบสร้างร่างหนังสือขอคืนหลักประกันให้อัตโนมัติ (ยังไม่ได้บันทึก)</div>
                    <p className="text-amber-800 mt-0.5">
                      คุณสามารถตรวจสอบและแก้ไขข้อความ ชื่อผู้รับ ผู้จัดทำ หรือผู้อนุมัติลงนามได้ก่อนกดปุ่ม "บันทึกข้อมูล"
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่เอกสาร (รันอัตโนมัติ)</label>
                  <input
                    type="text"
                    value={form.doc_number}
                    onChange={(e) => setForm({ ...form, doc_number: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-semibold rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่เอกสาร</label>
                  <ThaiDateInput
                    value={form.doc_date}
                    onChange={(e) => setForm({ ...form, doc_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมวดหมู่ / หัวข้อหนังสือ (อักษรย่อ 2 ตัว)</label>
                  <select
                    value={form.category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    {(categories.length > 0 ? categories : OUTGOING_CATEGORIES.map((n) => ({ code: '', name: n }))).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.code ? `[${c.code}] ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะเอกสาร</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    {OUTGOING_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เรื่อง *</label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="ระบุหัวข้อ/เรื่องของเอกสาร"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <PartnerPicker
                    partners={partnersList}
                    selectedPartnerId={form.partner_id}
                    textValue={form.recipient}
                    onTextChange={(val) => setForm((prev) => ({ ...prev, recipient: val }))}
                    onSelectPartner={(p) =>
                      setForm((prev) => ({
                        ...prev,
                        partner_id: p ? String(p.id) : '',
                        recipient: p
                          ? prev.recipient && !prev.partner_id
                            ? prev.recipient
                            : p.sector === 'government'
                            ? `ผู้อำนวยการ${p.name}`
                            : p.name
                          : prev.recipient
                      }))
                    }
                    quickPrefixes={['ผู้อำนวยการ', 'หัวหน้าหน่วยงาน', 'ผู้จัดการ']}
                    label="เรียน / หน่วยงานผู้รับ (เชื่อมฐานข้อมูลคู่ค้า)"
                    placeholder="เช่น ผู้อำนวยการโรงพยาบาลอุดรธานี หรือพิมพ์ค้นหาคู่ค้า"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">อ้างอิงสัญญา (ถ้ามี)</label>
                  <select
                    value={form.reference_contract_id}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const matchedCt = contracts.find((c) => String(c.id) === cid);
                      setForm((prev) => ({
                        ...prev,
                        reference_contract_id: cid,
                        partner_id:
                          prev.partner_id || (matchedCt?.partner_id ? String(matchedCt.partner_id) : ''),
                        recipient:
                          prev.recipient || (matchedCt?.partner_name ? `ผู้อำนวยการ${matchedCt.partner_name}` : '')
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  >
                    <option value="">-- ไม่ระบุสัญญาอ้างอิง --</option>
                    {contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.ref_no || '-'}] {c.contract_no} — {c.agency}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Creator & Approver from Employee Registry */}
              <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-200/70 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">พนักงานผู้สร้าง / ผู้จัดทำ</label>
                  <select
                    value={form.creator_employee_id}
                    onChange={(e) => {
                      const emp = employees.find((x) => String(x.id) === e.target.value);
                      setForm({
                        ...form,
                        creator_employee_id: e.target.value,
                        sender_name: emp ? emp.full_name : form.sender_name
                      });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">-- เลือกจากทะเบียนพนักงาน --</option>
                    {(creators.length > 0 ? creators : employees).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} {e.position ? `(${e.position})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-800 mb-1">ผู้อนุมัติ / ผู้มีอำนาจลงนาม (ดิจิทัล)</label>
                  <select
                    value={form.approver_employee_id}
                    onChange={(e) => setForm({ ...form, approver_employee_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">-- เลือกผู้มีอำนาจลงนาม --</option>
                    {(approvers.length > 0 ? approvers : employees).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} {e.position ? `(${e.position})` : ''} {e.signature_data ? '✓ มีลายเซ็น' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Attachments text (สิ่งที่ส่งมาด้วย) */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  สิ่งที่ส่งมาด้วย (ตามแบบหนังสือราชการ — ใส่ได้หลายบรรทัด)
                </label>
                <textarea
                  rows={2}
                  value={form.attachments_text}
                  onChange={(e) => setForm({ ...form, attachments_text: e.target.value })}
                  placeholder="เช่น 1. สำเนาสัญญา จำนวน 1 ชุด"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              {/* Full Letter Body */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    เนื้อหาหนังสือ (ใช้สำหรับพรีวิว/พิมพ์หนังสือ A4 พร้อมลายเซ็นดิจิทัล)
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        notify('กำลังให้ Local AI (MSI DGX) ช่วยร่างเนื้อความ...');
                        const r = await apiRequest('/api/outgoing/ai-draft', {
                          method: 'POST',
                          body: {
                            subject: form.subject,
                            recipient: form.recipient,
                            category: form.category,
                            contractId: form.reference_contract_id || null,
                            incomingId: form.reference_incoming_id || null
                          }
                        });
                        if (r.draft) {
                          setForm((prev) => ({ ...prev, body_content: r.draft }));
                          notify(`ร่างเนื้อความด้วย AI (${r.model}) เรียบร้อยแล้ว`);
                        }
                      } catch (err) {
                        notify(err.message, 'error');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    ให้ AI (DGX) ร่างข้อความ
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={form.body_content}
                  onChange={(e) => setForm({ ...form, body_content: e.target.value })}
                  placeholder="พิมพ์รายละเอียดเนื้อหาหนังสือ..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {isAutoDraft && form.reference_contract_id && (
                <label className="flex items-center gap-2 text-xs font-medium text-indigo-800 bg-indigo-50 px-3.5 py-2.5 rounded-xl border border-indigo-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markGuaranteeRequested}
                    onChange={(e) => setMarkGuaranteeRequested(e.target.checked)}
                    className="rounded border-indigo-300 text-indigo-600"
                  />
                  อัปเดตสถานะหลักประกันของสัญญานี้เป็น "ทำเรื่องขอคืนแล้ว" อัตโนมัติเมื่อกดบันทึก
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">แนบไฟล์เอกสารเพิ่มเติม (ถ้ามี)</label>
                  <label className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-indigo-400 bg-slate-50 cursor-pointer transition">
                    <Upload className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs text-slate-600 truncate">
                      {file
                        ? `เลือกไฟล์: ${file.name}`
                        : editing?.file_name
                        ? `ไฟล์เดิม: ${editing.file_name}`
                        : 'คลิกเพื่อเลือกไฟล์แนบ'}
                    </span>
                    <input
                      type="file"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุภายใน</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300"
                    placeholder="บันทึกเพิ่มเติม..."
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Digital Sign & Approve Modal */}
      {signDoc && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-sm animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-emerald-50/60">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">ลงนามอนุมัติดิจิทัล ({signDoc.doc_number})</h3>
              </div>
              <button onClick={() => setSignDoc(null)} className="p-1 rounded-lg hover:bg-slate-200 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleApproveSign} className="p-6 space-y-4">
              <div className="text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">{signDoc.subject}</div>
                <div className="text-slate-500">เรียน: {signDoc.recipient}</div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ผู้มีอำนาจลงนาม *</label>
                <select
                  value={signApproverId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSignApproverId(id);
                    const emp = employees.find((x) => String(x.id) === id);
                    setSignOverride(emp?.signature_data || '');
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  required
                >
                  <option value="">-- เลือกผู้อนุมัติ --</option>
                  {(approvers.length > 0 ? approvers : employees).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name} ({e.position || 'ผู้มีอำนาจลงนาม'})
                    </option>
                  ))}
                </select>
              </div>

              <SignaturePad value={signOverride} onChange={setSignOverride} height={130} />

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSignDoc(null)}
                  className="px-4 py-2 text-sm rounded-xl border border-slate-200 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={signing}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {signing ? 'กำลังลงนาม...' : 'ยืนยันลงนามอนุมัติ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Official Letter Modal */}
      {printDoc && (
        <OfficialLetterPrintModal
          doc={printDoc}
          companyInfo={companyInfo}
          onClose={() => setPrintDoc(null)}
        />
      )}
    </div>
  );
}
