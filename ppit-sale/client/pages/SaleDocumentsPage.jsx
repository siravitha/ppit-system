import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import SaleWorkflowStepper from '../components/SaleWorkflowStepper';
import ConfirmModal from '../../../client/src/components/ConfirmModal';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Receipt,
  FileCheck2,
  FileSpreadsheet,
  Plus,
  Search,
  Pencil,
  Printer,
  ArrowRightLeft,
  Banknote,
  ShieldCheck,
  Ban,
  Trash2,
  Download,
  X,
  TrendingUp,
  Send,
  Truck,
  FileCode2,
  Sparkles,
  Copy,
  CalendarRange,
  MoreVertical,
  ChevronDown,
  ExternalLink
} from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions, exportRowsToCsv } from '../../../client/src/components/BulkActionBar';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { BILLING_MODES, SALE_DOC_TYPES, saleStatusBadgeClass } from '../utils/saleCalc';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import { notifyCentralUpdate, subscribeCentralUpdate } from '../../../client/src/utils/centralData';
import SaleDocFormModal from '../components/SaleDocFormModal';
import SaleDocPrintModal from '../components/SaleDocPrintModal';
import SalePaymentModal from '../components/SalePaymentModal';
import DeliveryOrderModal from '../components/DeliveryOrderModal';

const SECTION_CONFIG = {
  quotations: {
    title: 'ใบเสนอราคา & BOQ คำนวณกำไร',
    subtitle: 'สร้างใบเสนอราคาพร้อมโหมด BOQ ต้นทุน-กำไร และแปลงเป็นใบวางบิล/ใบแจ้งหนี้ได้ใน 1 คลิก',
    docTypes: ['QT'],
    defaultCreateType: 'QT',
    createLabel: '+ สร้างใบเสนอราคา (QT)',
    icon: FileText
  },
  iv: {
    title: 'ใบแจ้งหนี้ (Invoice — IV)',
    subtitle: 'ตั้งยอดลูกหนี้และแจ้งยอดเรียกเก็บเงินจากใบสั่งขายหรือใบส่งของ',
    docTypes: ['IV'],
    defaultCreateType: 'IV',
    createLabel: '+ สร้างใบแจ้งหนี้ (IV)',
    icon: FileSpreadsheet
  },
  bl: {
    title: 'ใบวางบิล (Billing Note — BL)',
    subtitle: 'รวบรวมใบแจ้งหนี้และวางบิลนัดรับชำระเงินจากลูกค้า',
    docTypes: ['BL'],
    defaultCreateType: 'BL',
    createLabel: '+ สร้างใบวางบิล (BL)',
    icon: FileSpreadsheet
  },
  tx: {
    title: 'ใบกำกับภาษี (Tax Invoice — TX)',
    subtitle: 'ออกใบกำกับภาษีมาตรฐานสรรพากร พร้อมหัก ณ ที่จ่าย ประกันผลงาน และ QR พร้อมเพย์',
    docTypes: ['TX'],
    defaultCreateType: 'TX',
    createLabel: '+ สร้างใบกำกับภาษี (TX)',
    icon: Receipt
  },
  rc: {
    title: 'ใบเสร็จรับเงิน (Receipt — RC)',
    subtitle: 'ทะเบียนใบเสร็จรับเงินทั้งหมด ทั้งที่ออกอัตโนมัติตอนรับเงินและออกแยก',
    docTypes: ['RC'],
    defaultCreateType: 'RC',
    createLabel: '+ สร้างใบเสร็จรับเงิน (RC)',
    icon: FileCheck2
  },
  cn: {
    title: 'ใบลดหนี้ (Credit Note — CN)',
    subtitle: 'ปรับลดมูลค่าสินค้า/บริการจากใบแจ้งหนี้หรือใบกำกับภาษีเดิม',
    docTypes: ['CN'],
    defaultCreateType: 'CN',
    createLabel: '+ สร้างใบลดหนี้ (CN)',
    icon: ArrowRightLeft
  },
  dn: {
    title: 'ใบเพิ่มหนี้ (Debit Note — DN)',
    subtitle: 'ปรับเพิ่มมูลค่าสินค้า/บริการจากใบแจ้งหนี้หรือใบกำกับภาษีเดิม',
    docTypes: ['DN'],
    defaultCreateType: 'DN',
    createLabel: '+ สร้างใบเพิ่มหนี้ (DN)',
    icon: ArrowRightLeft
  },
  billing: {
    title: 'ใบวางบิล (BL)',
    subtitle: 'รวบรวมใบแจ้งหนี้และวางบิลนัดรับชำระเงินจากลูกค้า',
    docTypes: ['BL'],
    defaultCreateType: 'BL',
    createLabel: '+ สร้างใบวางบิล (BL)',
    icon: FileSpreadsheet
  },
  invoices: {
    title: 'ใบกำกับภาษี / ใบแจ้งหนี้ (Tax Invoice)',
    subtitle: 'ออกใบกำกับภาษีมาตรฐานสรรพากร พร้อมหัก ณ ที่จ่าย ประกันผลงาน และ QR พร้อมเพย์',
    docTypes: ['TX'],
    defaultCreateType: 'TX',
    createLabel: '+ สร้างใบกำกับภาษี (TX)',
    icon: Receipt
  },
  receipts: {
    title: 'ใบเสร็จรับเงิน (Receipt)',
    subtitle: 'ทะเบียนใบเสร็จรับเงินทั้งหมด ทั้งที่ออกอัตโนมัติตอนรับเงินและออกแยก',
    docTypes: ['RC'],
    defaultCreateType: 'RC',
    createLabel: '+ สร้างใบเสร็จรับเงิน (RC)',
    icon: FileCheck2
  },
  adjustments: {
    title: 'ใบลดหนี้ & ใบเพิ่มหนี้ (CN / DN)',
    subtitle: 'ปรับลดหรือเพิ่มมูลค่าสินค้า/บริการจากใบแจ้งหนี้หรือใบกำกับภาษีเดิม',
    docTypes: ['CN', 'DN'],
    defaultCreateType: 'CN',
    createLabel: '+ สร้างใบลดหนี้ (CN)',
    icon: ArrowRightLeft
  }
};

function canCollect(doc) {
  if (doc.collection_tx_id || !['BL','IV','TX','DN'].includes(doc.doc_type)) return false;
  if (['ร่าง','ยกเลิก','รออนุมัติ','ส่งกลับแก้ไข'].includes(doc.status) || Number(doc.balance_due) <= 0.009) return false;
  return doc.doc_type !== 'BL' || (doc.internal_notes !== '[CONSOLIDATED_BL]' && doc.status !== 'ออกใบแจ้งหนี้แล้ว');
}

const DOC_TYPE_TO_PAGE = {
  QT: 'sale_quotations',
  SO: 'sale_orders',
  DO: 'sale_deliveries',
  IV: 'sale_iv',
  BL: 'sale_billing',
  TX: 'sale_invoices',
  RC: 'sale_receipts',
  CN: 'sale_cn',
  DN: 'sale_dn'
};

export default function SaleDocumentsPage({
  section = 'quotations',
  currentUser,
  notify,
  onNavigate,
  pendingSaleDraft = null,
  onClearPendingSaleDraft
}) {
  const cfg = SECTION_CONFIG[section] || SECTION_CONFIG.quotations;
  const HeaderIcon = cfg.icon;
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canApprove = hasPerm(currentUser, 'can_approve');
  const canExport = hasPerm(currentUser, 'can_export');
  const canViewCost = hasPerm(currentUser, 'view_cost_margin');

  const [docs, setDocs] = useState([]);
  const [scheduleModalDoc, setScheduleModalDoc] = useState(null);
  const [scheduleFilter, setScheduleFilter] = useState('all');
  const [scheduleBillingId, setScheduleBillingId] = useState(null);
  const [moreMenuDocId, setMoreMenuDocId] = useState(null);
  const [lastCreatedLink, setLastCreatedLink] = useState(null);
  const [multiPayDocs, setMultiPayDocs] = useState(null);
  const [consolidateBlModal, setConsolidateBlModal] = useState(null);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [compactMode, setCompactMode] = useState(() => {
    try {
      return localStorage.getItem('ppit_table_compact_sale') === '1';
    } catch {
      return false;
    }
  });
  const toggleCompactMode = () => {
    setCompactMode((prev) => {
      const next = !prev;
      try { localStorage.setItem('ppit_table_compact_sale', next ? '1' : '0'); } catch {}
      return next;
    });
  };
  const bulk = useBulkSelection(docs);

  const [subType, setSubType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const tableRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableRef, {
    rowHeight: 56,
    headerHeight: 40,
    minRows: 5,
    maxRows: 22,
    mobilePageSize: 15,
    watch: section
  });

  const [formModal, setFormModal] = useState(null); // { doc?, draft?, defaultDocType }
  const [printDoc, setPrintDoc] = useState(null);
  const [payDoc, setPayDoc] = useState(null);
  const [draftReceiptId, setDraftReceiptId] = useState(null);
  const [convertMenuDocId, setConvertMenuDocId] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [doTarget, setDoTarget] = useState(null);
  const [followUpDraft, setFollowUpDraft] = useState(null);
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [txAdjustModal, setTxAdjustModal] = useState(null); // { loading, query, docs, busyId }

  useEffect(() => {
    setSubType('all');
    setStatusFilter('');
    setOverdueOnly(false);
    setPage(1);
    setConvertMenuDocId(null);
    setFollowUpDraft(null);
    bulk.clear();
  }, [section]);

  // Consume deep-link draft (e.g. created from Contract Installment tab)
  useEffect(() => {
    if (!pendingSaleDraft) return;
    setFormModal({
      draft: pendingSaleDraft,
      defaultDocType: pendingSaleDraft.doc_type || cfg.defaultCreateType
    });
    onClearPendingSaleDraft?.();
  }, [pendingSaleDraft, cfg.defaultCreateType, onClearPendingSaleDraft]);

  const activeDocTypesQuery = useMemo(() => {
    if (subType !== 'all' && cfg.docTypes.includes(subType)) return subType;
    return cfg.docTypes.join(',');
  }, [subType, cfg.docTypes]);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ doc_type: activeDocTypesQuery });
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (overdueOnly) qs.set('overdue_only', '1');
      const res = await apiRequest(`/api/sale/documents?${qs.toString()}`);
      setDocs(res.data || []);
      setSummary(res.summary || {});
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [activeDocTypesQuery, search, statusFilter, overdueOnly, notify]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadDocs();
    }, 150);
    return () => clearTimeout(t);
  }, [loadDocs]);

  useEffect(() => {
    const unsub = subscribeCentralUpdate('SALE_DOCS', loadDocs);
    return () => unsub();
  }, [loadDocs]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, overdueOnly, subType, pageSize]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return docs.slice(start, start + pageSize);
  }, [docs, page, pageSize]);

  const allStatusOptions = useMemo(() => {
    const set = new Set();
    for (const dt of cfg.docTypes) {
      for (const st of SALE_DOC_TYPES[dt]?.statusOptions || []) set.add(st);
    }
    return [...set];
  }, [cfg.docTypes]);

  async function handleConvert(srcDoc, targetType) {
    if (saving) return;
    setConvertMenuDocId(null);
    const targetMeta = SALE_DOC_TYPES[targetType];
    const isTxToDraftRc = srcDoc.doc_type === 'TX' && targetType === 'RC';
    const confirmMsg = isTxToDraftRc
      ? `ส่ง ${srcDoc.doc_number} ไปยังหน้าใบเสร็จรับเงิน (RC) เพื่อรอรับชำระ/ออกใบเสร็จหรือไม่?\n(สถานะและยอดค้างรับของใบกำกับภาษีจะยังไม่ถูกเปลี่ยนจนกว่าจะรับชำระจริงในหน้า RC)`
      : `ยืนยันแปลง ${srcDoc.doc_number} เป็น "${targetMeta?.label || targetType}" หรือไม่?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest(`/api/sale/documents/${srcDoc.id}/convert`, {
        method: 'POST',
        body: { target_type: targetType }
      });
      notify?.(
        isTxToDraftRc
          ? `ส่ง ${srcDoc.doc_number} ไปยังหน้าใบเสร็จรับเงิน (${res.data.doc_number}) แล้ว — สถานะ TX ยังคงเดิม`
          : `สร้าง ${res.data.doc_number} จาก ${srcDoc.doc_number} เรียบร้อย`
      );
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
      setLastCreatedLink({ docNumber: res.data.doc_number, docType: targetType, page: DOC_TYPE_TO_PAGE[targetType] });
      if (!isTxToDraftRc) {
        setPrintDoc(res.data);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenDraftReceiptPayment(rcDoc) {
    if (!rcDoc?.source_doc_id) return;
    try {
      const res = await apiRequest(`/api/sale/documents/${rcDoc.source_doc_id}`);
      const txDoc = res?.data;
      if (!txDoc) return notify?.('ไม่พบใบกำกับภาษีต้นทาง', 'error');
      if (txDoc.status === 'ยกเลิก') return notify?.(`ใบกำกับภาษี ${txDoc.doc_number} ถูกยกเลิกแล้ว`, 'error');
      if (Number(txDoc.balance_due) <= 0.009) {
        return notify?.(`ใบกำกับภาษี ${txDoc.doc_number} รับชำระครบถ้วนแล้ว`, 'error');
      }
      setDraftReceiptId(rcDoc.id);
      setPayDoc(txDoc);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function openConsolidateBlPicker() {
    const todayStr = new Date().toISOString().slice(0, 10);
    const dueStr = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    setConsolidateBlModal({
      mode: 'picker',
      availableDocs: [],
      selectedIds: [],
      customerName: '',
      doc_date: todayStr,
      due_date: dueStr,
      notes: '',
      loadingUnpaid: true
    });
    try {
      const res = await apiRequest('/api/sale/documents?doc_type=IV&unpaid_only=1');
      const unpaid = (res?.data || []).filter((d) => d.doc_type === 'IV' && d.status !== 'ร่าง' && !Number(d.bl_count) && Number(d.balance_due) > 0.009 && d.status !== 'ยกเลิก');
      const firstCust = unpaid[0]?.customer_name || '';
      setConsolidateBlModal((prev) =>
        prev
          ? {
              ...prev,
              availableDocs: unpaid,
              customerName: firstCust,
              loadingUnpaid: false
            }
          : null
      );
    } catch (err) {
      notify?.(err.message, 'error');
      setConsolidateBlModal(null);
    }
  }

  async function openTxAdjustPicker() {
    setTxAdjustModal({ loading: true, query: '', docs: [], busyId: null });
    try {
      const res = await apiRequest('/api/sale/documents?doc_type=TX');
      const validTx = (res?.data || []).filter((d) => d.doc_type === 'TX' && d.status !== 'ร่าง' && d.status !== 'ยกเลิก');
      setTxAdjustModal((prev) => (prev ? { ...prev, loading: false, docs: validTx } : null));
    } catch (err) {
      notify?.(err.message, 'error');
      setTxAdjustModal(null);
    }
  }

  async function handlePickTxForAdjust(txDoc, targetType) {
    if (!txDoc?.id) return;
    setTxAdjustModal((prev) => (prev ? { ...prev, busyId: txDoc.id } : null));
    try {
      const res = await apiRequest(`/api/sale/documents/${txDoc.id}`);
      const d = res?.data;
      if (!d) throw new Error('ไม่พบรายละเอียดใบกำกับภาษี');
      setTxAdjustModal(null);
      setFormModal({
        defaultDocType: targetType,
        draft: {
          doc_type: targetType,
          source_doc_id: d.id,
          partner_id: d.partner_id || '',
          sale_partner_id: d.sale_partner_id || '',
          customer_name: d.customer_name || '',
          customer_tax_id: d.customer_tax_id || '',
          customer_branch: d.customer_branch || 'สำนักงานใหญ่',
          customer_address: d.customer_address || '',
          customer_contact: d.customer_contact || '',
          customer_phone: d.customer_phone || '',
          customer_email: d.customer_email || '',
          contract_id: d.contract_id || '',
          installment_id: d.installment_id || '',
          reference_no: d.doc_number,
          subject: `${targetType === 'CN' ? 'ลดหนี้' : 'เพิ่มหนี้'}อ้างอิง ${d.doc_number}`,
          vat_mode: d.vat_mode || 'exclusive',
          vat_rate: d.vat_rate ?? 7,
          wht_rate: d.wht_rate ?? 0,
          reason_text:
            targetType === 'CN'
              ? 'ลดราคาสินค้าเนื่องจากสินค้าผิดข้อกำหนด / ชำรุด'
              : 'คิดค่าสินค้า / ค่าบริการเพิ่มเติมจากเดิม',
          items: Array.isArray(d.items) ? d.items : []
        }
      });
    } catch (err) {
      notify?.(err.message, 'error');
      setTxAdjustModal((prev) => (prev ? { ...prev, busyId: null } : null));
    }
  }

  async function handleConfirmConsolidateBl(e) {
    e.preventDefault();
    if (!consolidateBlModal || saving) return;
    if (!consolidateBlModal.selectedIds.length) {
      return notify?.('กรุณาเลือกใบแจ้งหนี้ (IV) อย่างน้อย 1 รายการ', 'error');
    }
    setSaving(true);
    try {
      const res = await apiRequest('/api/sale/billing-notes/consolidate', {
        method: 'POST',
        body: {
          doc_ids: consolidateBlModal.selectedIds,
          doc_date: consolidateBlModal.doc_date,
          due_date: consolidateBlModal.due_date,
          notes: consolidateBlModal.notes
        }
      });
      notify?.(`สร้างใบวางบิลรวม ${res.data.doc_number} เรียบร้อยแล้ว`);
      setConsolidateBlModal(null);
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
      setLastCreatedLink({ docNumber: res.data.doc_number, docType: 'BL', page: 'sale_bl' });
      setPrintDoc(res.data);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleApprove(doc) {
    if (saving) return;
    setConfirmDialog({
      title: 'ยืนยันอนุมัติเอกสาร',
      targetLabel: doc.doc_number,
      message: `ต้องการอนุมัติเอกสาร ${doc.doc_number} ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันอนุมัติ',
      tone: 'primary',
      onConfirm: async () => {
        setConfirmDialog(null);
        setSaving(true);
        try {
          await apiRequest(`/api/sale/documents/${doc.id}/approve`, { method: 'POST', body: {} });
          notify?.(`อนุมัติเอกสาร ${doc.doc_number} เรียบร้อยแล้ว`);
          notifyCentralUpdate('SALE_DOCS');
          loadDocs();
        } catch (err) {
          notify?.(err.message, 'error');
        } finally {
          setSaving(false);
        }
      }
    });
  }

  function handleDeleteDraft(doc) {
    if (saving) return;
    setConfirmDialog({
      title: 'ยืนยันลบร่างเอกสาร',
      targetLabel: doc.doc_number,
      message: `ต้องการลบร่างเอกสาร ${doc.doc_number} ถาวรใช่หรือไม่?`,
      impact: 'การลบเอกสารร่างไม่สามารถกู้คืนได้',
      confirmLabel: 'ลบถาวร',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog(null);
        setSaving(true);
        try {
          await apiRequest(`/api/sale/documents/${doc.id}`, { method: 'DELETE' });
          notify?.(`ลบร่างเอกสาร ${doc.doc_number} เรียบร้อย`);
          notifyCentralUpdate('SALE_DOCS');
          loadDocs();
        } catch (err) {
          notify?.(err.message, 'error');
        } finally {
          setSaving(false);
        }
      }
    });
  }

  async function handleGenerateFollowUpDraft(doc) {
    setFollowUpLoading(true);
    try {
      const result = await apiRequest(`/api/sale/documents/${doc.id}/ai-follow-up-draft`, {
        method: 'POST',
        body: {}
      });
      setFollowUpDraft(result);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setFollowUpLoading(false);
    }
  }

  async function handleCopyFollowUpDraft() {
    if (!followUpDraft?.draft) return;
    try {
      await navigator.clipboard.writeText(`${followUpDraft.draft.subject}\n\n${followUpDraft.draft.message}`);
      notify?.('คัดลอกร่างข้อความแล้ว');
    } catch (err) {
      notify?.(`คัดลอกข้อความไม่สำเร็จ: ${err.message}`, 'error');
    }
  }

  async function handleConfirmVoid(e) {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      await apiRequest(`/api/sale/documents/${voidTarget.id}/void`, {
        method: 'POST',
        body: { reason_text: voidReason.trim() }
      });
      notify?.(`ยกเลิกเอกสาร ${voidTarget.doc_number} เรียบร้อยแล้ว`);
      setVoidTarget(null);
      setVoidReason('');
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleExportExcel() {
    try {
      const qs = new URLSearchParams({ doc_type: activeDocTypesQuery });
      if (statusFilter) qs.set('status', statusFilter);
      if (search.trim()) qs.set('q', search.trim());
      await openWithTicket(`/api/sale/export?${qs.toString()}`);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  const activeArStep =
    section === 'quotations' ? 'QT' : section === 'iv' ? 'IV' : section === 'bl' ? 'BL' : section === 'tx' ? 'TX' : section === 'rc' ? 'RC' : '';

  return (
    <div className="page-fit-hd">
      {/* Page Title & Primary CTAs */}
      {lastCreatedLink?.page && onNavigate && (
        <div className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-emerald-900 font-medium">
            สร้างเอกสารใหม่ <strong className="font-mono">{lastCreatedLink.docNumber}</strong> เรียบร้อยแล้ว
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const targetPage = lastCreatedLink.page;
                setLastCreatedLink(null);
                onNavigate(targetPage);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-semibold cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              เปิดหน้า {lastCreatedLink.docType}
            </button>
            <button type="button" onClick={() => setLastCreatedLink(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HeaderIcon className="w-5 h-5 text-emerald-600" />
            {cfg.title}
          </h1>
          <p className="text-xs text-slate-500">{cfg.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HeaderActionsDropdown
            label="จัดการ / พิมพ์"
            printCenter={{
              currentUser,
              initial: section === 'quotations' ? 'BOQ' : 'COLLECTION'
            }}
            items={[
              {
                id: 'export_excel',
                label: 'ส่งออก Excel',
                icon: Download,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: handleExportExcel
              },
              {
                id: 'consolidate_bl',
                label: '+ รวมใบแจ้งหนี้ (IV) วางบิล',
                icon: FileSpreadsheet,
                iconClassName: 'text-indigo-600',
                variant: 'accent',
                hidden: !(canWrite && (section === 'bl' || section === 'billing')),
                onClick: openConsolidateBlPicker
              },
              {
                id: 'create_bl_billing',
                label: 'สร้างใบวางบิล (BL)',
                icon: Plus,
                hidden: !(canWrite && section === 'billing'),
                onClick: () => setFormModal({ defaultDocType: 'BL' })
              },
              {
                id: 'tx_adjust_picker',
                label: 'ดึงจากบิล TX (ลดหนี้ / เพิ่มหนี้)',
                icon: Search,
                iconClassName: 'text-amber-600',
                hidden: !(canWrite && (section === 'adjustments' || section === 'cn' || section === 'dn')),
                onClick: openTxAdjustPicker
              },
              {
                id: 'create_dn_adjustments',
                label: 'สร้างใบเพิ่มหนี้ (DN)',
                icon: Plus,
                iconClassName: 'text-violet-600',
                hidden: !(canWrite && section === 'adjustments'),
                onClick: () => setFormModal({ defaultDocType: 'DN' })
              },
              {
                id: 'receive_payment',
                label: 'รับชำระเงิน (1 / หลายบิล)',
                icon: Banknote,
                iconClassName: 'text-indigo-600',
                variant: 'accent',
                hidden: !(canWrite && (section === 'rc' || section === 'receipts')),
                onClick: () => {
                  setMultiPayDocs([]);
                  setPayDoc({ id: null, customer_name: '' });
                }
              },
              {
                id: 'create_doc',
                label: cfg.createLabel,
                icon: Plus,
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => setFormModal({ defaultDocType: cfg.defaultCreateType })
              }
            ]}
          />
        </div>
      </div>

      {/* Workflow Stepper */}
      <SaleWorkflowStepper flow="ar" active={activeArStep} onNavigate={onNavigate} />

      {/* Compact 4-KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-card border-l-4 border-l-slate-400 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">จำนวนเอกสารทั้งหมด</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{summary.total_count || 0} ฉบับ</div>
        </div>
        <div className="kpi-card border-l-4 border-l-indigo-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">มูลค่ารวม (ไม่รวมยกเลิก)</div>
          <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums">
            ฿{formatCurrency(summary.sum_grand_total || 0)}
          </div>
        </div>
        <div className="kpi-card border-l-4 border-l-emerald-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">รับชำระแล้ว</div>
          <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
            ฿{formatCurrency(summary.sum_paid_amount || 0)}
          </div>
        </div>
        <div className="kpi-card border-l-4 border-l-amber-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">ยอดค้างรับ / เกินกำหนด</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">
            ฿{formatCurrency(summary.sum_balance_due || 0)}{' '}
            {(summary.overdue_count || 0) > 0 && (
              <span className="text-xs font-semibold text-rose-600">({summary.overdue_count} เกินกำหนด)</span>
            )}
          </div>
        </div>
      </div>

      {followUpDraft && (
        <section className="shrink-0 bg-white rounded-2xl border border-emerald-200 shadow-xs p-4 space-y-3" aria-live="polite">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                ร่างข้อความติดตาม {followUpDraft.document_number}
              </h2>
              <p className="text-[11px] text-slate-500 mt-1">ร่างโดย {followUpDraft.model} • ตรวจและแก้ไขก่อนส่ง</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleCopyFollowUpDraft} className="btn-secondary py-2 px-3">
                <Copy className="w-3.5 h-3.5" />
                คัดลอก
              </button>
              <button
                type="button"
                onClick={() => setFollowUpDraft(null)}
                aria-label="ปิดร่างข้อความ"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="sale-ai-follow-up-subject" className="block text-[11px] font-semibold text-slate-600 mb-1">หัวข้อข้อความ</label>
            <input
              id="sale-ai-follow-up-subject"
              type="text"
              value={followUpDraft.draft.subject}
              onChange={(e) => setFollowUpDraft((current) => ({
                ...current,
                draft: { ...current.draft, subject: e.target.value }
              }))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label htmlFor="sale-ai-follow-up-message" className="block text-[11px] font-semibold text-slate-600 mb-1">เนื้อความ (แก้ไขได้)</label>
            <textarea
              id="sale-ai-follow-up-message"
              rows={5}
              value={followUpDraft.draft.message}
              onChange={(e) => setFollowUpDraft((current) => ({
                ...current,
                draft: { ...current.draft, message: e.target.value }
              }))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 leading-relaxed"
            />
          </div>
          {followUpDraft.draft.questions_to_confirm.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
              <div className="text-xs font-semibold text-amber-900">ข้อมูลที่ควรยืนยันก่อนส่ง</div>
              <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-amber-900">
                {followUpDraft.draft.questions_to_confirm.map((question, index) => <li key={index}>{question}</li>)}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-slate-500 leading-relaxed">
            ข้อความนี้ยังไม่ถูกส่งและไม่แก้ไขใบเสนอราคา ระบบไม่ส่งข้อมูลต้นทุนให้ AI โปรดตรวจราคา เงื่อนไข และรายละเอียดกับเอกสารจริงก่อนส่งลูกค้า
          </p>
        </section>
      )}

      {/* Table Card */}
      <div className="card-fit-hd">
        <div className="toolbar-hd rounded-none border-0 border-b border-slate-200/80 bg-slate-50/70 px-3.5 py-2 shadow-none">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร, ลูกค้า, เลขผู้เสียภาษี, สัญญา..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {cfg.docTypes.length > 1 && (
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSubType('all')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    subType === 'all' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                  }`}
                >
                  ทั้งหมด
                </button>
                {cfg.docTypes.map((dt) => (
                  <button
                    key={dt}
                    type="button"
                    onClick={() => setSubType(dt)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      subType === dt ? 'bg-emerald-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    {SALE_DOC_TYPES[dt]?.shortLabel} ({dt})
                  </button>
                ))}
              </div>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer"
            >
              <option value="">ทุกสถานะ</option>
              {allStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {(section === 'billing' || section === 'invoices') && (
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-rose-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => setOverdueOnly(e.target.checked)}
                  className="rounded border-rose-300 text-rose-600"
                />
                เฉพาะเกินกำหนด
              </label>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs">
            <span className="text-slate-500 tabular-nums">พบ {docs.length} รายการ</span>
            {(search || statusFilter || overdueOnly || subType !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                  setOverdueOnly(false);
                  setSubType('all');
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
              >
                ล้างตัวกรอง
              </button>
            )}
            <button
              type="button"
              onClick={toggleCompactMode}
              title="สลับความหนาแน่นตาราง"
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                compactMode ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {compactMode ? 'กระชับ' : 'ปกติ'}
            </button>
          </div>
        </div>

        <div className="px-3.5 pt-2">
          <BulkActionBar
            count={bulk.count}
            totalFiltered={docs.length}
            onSelectAllFiltered={bulk.selectAll}
            onClear={bulk.clear}
          >
            <button
              type="button"
              onClick={() => {
                const targets = docs.filter((d) => bulk.selectedSet.has(d.id));
                exportRowsToCsv(
                  `sale_documents_${section}`,
                  ['เลขที่', 'ประเภท', 'วันที่', 'ลูกค้า', 'รวมทั้งสิ้น', 'ค้างรับ', 'สถานะ'],
                  targets.map((d) => [d.doc_number, d.doc_type, d.doc_date, d.customer_name, d.grand_total, d.balance_due, d.status])
                );
              }}
              className="btn-secondary py-1! px-2.5! min-h-7!"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออก CSV
            </button>
            {canWrite && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => {
                  const targets = docs.filter((d) => bulk.selectedSet.has(d.id) && d.status !== 'ยกเลิก');
                  if (!targets.length) return notify('ไม่มีรายการที่สามารถยกเลิกได้', 'error');
                  setConfirmDialog({
                    title: 'ยืนยันยกเลิกเอกสาร (Void)',
                    targetLabel: `${targets.length} ฉบับ`,
                    message: `ยืนยันยกเลิกเอกสารที่เลือก ${targets.length} ฉบับ?`,
                    impact: 'เอกสารที่ถูกยกเลิกจะเปลี่ยนสถานะเป็น "ยกเลิก" และไม่นับรวมในยอดขาย/ลูกหนี้',
                    confirmLabel: 'ยืนยันยกเลิก',
                    tone: 'danger',
                    onConfirm: async () => {
                      setConfirmDialog(null);
                      setBulkBusy(true);
                      const { okCount, failCount, firstError } = await runBulkActions(targets, (d) =>
                        apiRequest(`/api/sale/documents/${d.id}/void`, { method: 'POST', body: { reason_text: 'ยกเลิกหลายรายการ' } })
                      );
                      setBulkBusy(false);
                      if (okCount > 0) {
                        notify(`ยกเลิกเอกสารแล้ว ${okCount} ฉบับ`);
                        notifyCentralUpdate('SALE_DOCS');
                        bulk.clear();
                        loadDocs();
                      }
                      if (failCount > 0) notify(`ยกเลิกไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                    }
                  });
                }}
                className="btn-secondary py-1! px-2.5! min-h-7! text-amber-700 border-amber-200 hover:bg-amber-50"
              >
                <Ban className="w-3.5 h-3.5" /> ยกเลิกที่เลือก (Void)
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => {
                  const targets = docs.filter((d) => bulk.selectedSet.has(d.id));
                  if (!targets.length) return;
                  setConfirmDialog({
                    title: 'ยืนยันลบเอกสารขายถาวร',
                    targetLabel: `${targets.length} ฉบับ`,
                    message: `ยืนยันการลบเอกสารขายที่เลือก ${targets.length} ฉบับ?`,
                    impact: 'การลบข้อมูลออกจากฐานข้อมูลไม่สามารถกู้คืนได้',
                    confirmLabel: 'ลบถาวร',
                    tone: 'danger',
                    onConfirm: async () => {
                      setConfirmDialog(null);
                      setBulkBusy(true);
                      const { okCount, failCount, firstError } = await runBulkActions(targets, (d) =>
                        apiRequest(`/api/sale/documents/${d.id}`, { method: 'DELETE' })
                      );
                      setBulkBusy(false);
                      if (okCount > 0) {
                        notify(`ลบเอกสารแล้ว ${okCount} ฉบับ`);
                        notifyCentralUpdate('SALE_DOCS');
                        bulk.clear();
                        loadDocs();
                      }
                      if (failCount > 0) notify(`ลบไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                    }
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> ลบที่เลือก ({bulk.count})
              </button>
            )}
          </BulkActionBar>
        </div>

        <div ref={tableRef} className="table-fit-hd">
          {/* Mobile Card View (< 640px) */}
          <div className="sm:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">กำลังโหลดข้อมูล...</div>
            ) : pagedRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                ไม่พบรายการเอกสารในหมวดนี้ กดปุ่ม "{cfg.createLabel}" เพื่อสร้างรายการแรก
              </div>
            ) : (
              pagedRows.map((d) => {
                const meta = SALE_DOC_TYPES[d.doc_type] || SALE_DOC_TYPES.QT;
                const canPay = canWrite && canCollect(d);
                return (
                  <div key={`m-${d.id}`} className="p-3.5 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${meta.badgeClass}`}>
                            {d.doc_type}
                          </span>
                          <span className="font-mono font-bold text-sm text-slate-900">{d.doc_number}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{formatThaiDate(d.doc_date)}</div>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${saleStatusBadgeClass(d.status)}`}>
                          {d.status}
                        </span>
                        {['IV', 'TX'].includes(d.doc_type) && Number(d.bl_count) > 0 && (
                          <span title={d.bl_numbers || ''} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-semibold">
                            วางบิลแล้ว {d.bl_count} รอบ
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 line-clamp-1">{d.customer_name}</div>
                      {d.subject && <div className="text-[11px] text-slate-500 line-clamp-1">{d.subject}</div>}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <span className="text-slate-500">รวมทั้งสิ้น</span>
                      <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                        ฿{formatCurrency(d.grand_total)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPrintDoc(d)}
                        className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-4 h-4" /> พิมพ์
                      </button>
                      {d.archive_pdf_path && (
                        <button
                          type="button"
                          onClick={() => openWithTicket(`/api/files?path=${encodeURIComponent(d.archive_pdf_path)}`).catch((e) => notify?.(e.message, 'error'))}
                          className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-50 text-violet-700 border border-violet-200 text-xs font-semibold cursor-pointer"
                        >
                          <FileText className="w-4 h-4" /> PDF เดิม
                        </button>
                      )}
                      {canWrite && d.status !== 'ยกเลิก' && (
                        <button
                          type="button"
                          onClick={() => setFormModal({ doc: d, defaultDocType: d.doc_type })}
                          className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" /> แก้ไข
                        </button>
                      )}
                      {canPay && (
                        <button
                          type="button"
                          onClick={() => setPayDoc(d)}
                          className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Banknote className="w-4 h-4" /> รับชำระ
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <table className={`hidden sm:table w-full text-left border-collapse ${compactMode ? 'table-compact' : ''}`}>
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-2.5 px-2.5 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={bulk.isPageAllSelected(pagedRows)}
                    onChange={() => bulk.togglePage(pagedRows)}
                    aria-label="เลือกทั้งหมดในหน้านี้"
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3.5 w-40 sticky-col-left">เลขที่ / วันที่</th>
                <th className="py-2.5 px-3">ลูกค้า / หน่วยงาน & เรื่อง</th>
                <th className="py-2.5 px-3 w-32">สัญญา / อ้างอิง</th>
                <th className="py-2.5 px-3 text-right w-32">รวมทั้งสิ้น</th>
                <th className="py-2.5 px-3 text-right w-32">
                  {section === 'quotations'
                    ? 'ยอดสุทธิ'
                    : ['receipts', 'rc'].includes(section)
                    ? 'รับชำระสุทธิ'
                    : ['cn', 'dn', 'adjustments'].includes(section)
                    ? 'มูลค่าสุทธิ'
                    : 'ค้างรับ / สุทธิ'}
                </th>
                {section === 'quotations' && canViewCost && (
                  <th className="py-2.5 px-3 text-right w-20">กำไร</th>
                )}
                <th className="py-2.5 px-3 text-center w-28">สถานะ</th>
                <th className="py-2.5 px-3.5 text-right w-44 sticky-col-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={section === 'quotations' && canViewCost ? 9 : 8} className="py-10 text-center text-slate-400">
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={section === 'quotations' && canViewCost ? 9 : 8} className="py-12 text-center">
                    {search || statusFilter || overdueOnly || subType !== 'all' ? (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-700">ไม่พบข้อมูลตามเงื่อนไขที่กรอง</p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setStatusFilter('');
                            setOverdueOnly(false);
                            setSubType('all');
                          }}
                          className="btn-secondary"
                        >
                          ล้างตัวกรอง
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-700">ยังไม่มีรายการเลย</p>
                        {canWrite && (
                          <button type="button" onClick={() => setFormModal({ defaultDocType: cfg.defaultCreateType })} className="btn-primary">
                            <Plus className="w-4 h-4" /> สร้างรายการแรก
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                pagedRows.map((d) => {
                  const meta = SALE_DOC_TYPES[d.doc_type] || SALE_DOC_TYPES.QT;
                  const isOverdue =
                    d.due_date &&
                    d.due_date < today &&
                    Number(d.balance_due) > 0.009 &&
                    !['ร่าง', 'ยกเลิก', 'รับชำระครบแล้ว'].includes(d.status);
                  const canPay = canWrite && canCollect(d);
                  const canCompleteDraftRc =
                    canWrite &&
                    d.doc_type === 'RC' &&
                    d.status === 'ร่าง' &&
                    Number(d.source_doc_id) > 0;
                  const isQtApproved =
                    d.doc_type !== 'QT' ||
                    d.approval_status === 'approved' ||
                    d.status === 'อนุมัติแล้ว';
                  const hasSchedules = Number(d.schedule_count) > 0;
                  const isAlreadyConverted =
                    (d.doc_type === 'QT' || d.doc_type === 'SO') && d.status === 'แปลงเอกสารแล้ว';
                  const rawTargets = !['ยกเลิก','ร่าง','รออนุมัติ','ส่งกลับแก้ไข'].includes(d.status) && !d.collection_tx_id && d.internal_notes !== '[CONSOLIDATED_BL]' && !isAlreadyConverted && isQtApproved ? meta.convertTargets : [];
                  const convertTargets = rawTargets.filter((t) => {
                    if (t.type === 'RC' && ['BL','IV','TX'].includes(d.doc_type) && !canCollect(d)) return false;
                    if (hasSchedules && ['QT', 'SO'].includes(d.doc_type) && t.type !== 'SO') return false;
                    if (d.doc_type === 'BL' && d.status === 'ออกใบแจ้งหนี้แล้ว' && ['IV', 'TX', 'RC'].includes(t.type)) return false;
                    if (d.doc_type === 'IV' && Number(d.paid_amount) > 0 && t.type === 'TX') return false;
                    return true;
                  });
                  const canDoApprove =
                    canApprove &&
                    d.status !== 'ยกเลิก' &&
                    !(d.doc_type === 'RC' && (Number(d.source_doc_id) > 0 || d.status === 'รับชำระครบแล้ว')) &&
                    !d.approved_at &&
                    d.approval_status !== 'approved';

                  return (
                    <tr key={d.id} className={`hover:bg-emerald-50/35 transition ${bulk.selectedSet.has(d.id) ? 'bg-indigo-50/50' : ''}`}>
                      <td className="py-2 px-2.5 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={bulk.selectedSet.has(d.id)}
                          onChange={() => bulk.toggleOne(d.id)}
                          aria-label={`เลือก ${d.doc_number}`}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3.5 align-middle whitespace-nowrap sticky-col-left">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${meta.badgeClass}`}>
                            {d.doc_type}
                          </span>
                          <span className="font-mono font-bold text-slate-900">{d.doc_number}</span>
                          {d.billing_mode && d.billing_mode !== 'standard' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {d.billing_mode === 'milestone' ? 'งวดงาน' : `เช่า ${d.contract_months || 1} ด.`}
                            </span>
                          )}
                          {Number(d.schedule_count) > 0 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-600">
                              {d.billed_schedule_count || 0}/{d.schedule_count} งวด
                            </span>
                          )}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${isOverdue ? 'text-rose-600 font-semibold' : 'text-slate-400'}`}>
                          {formatThaiDate(d.doc_date)}
                          {d.due_date && !['RC', 'CN', 'DN'].includes(d.doc_type)
                            ? ` • ${d.doc_type === 'QT' ? 'ยืนราคาถึง' : d.doc_type === 'BL' ? 'นัดชำระ' : 'ครบ'} ${formatThaiDate(d.due_date)}`
                            : ''}
                        </div>
                      </td>

                      <td className="py-2 px-3 align-middle max-w-xs">
                        <div className="font-semibold text-slate-900 truncate">{d.customer_name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{d.subject || `${d.item_count || 0} รายการ`}</div>
                      </td>

                      <td className="py-2 px-3 align-middle text-[11px] text-slate-600 whitespace-nowrap">
                        {d.contract_no && <div className="font-medium text-indigo-700">{d.contract_no}</div>}
                        {d.source_doc_number && (
                          <button
                            type="button"
                            onClick={() => {
                              const prefix = String(d.source_doc_number).split('-')[0];
                              if (DOC_TYPE_TO_PAGE[prefix] && onNavigate) onNavigate(DOC_TYPE_TO_PAGE[prefix]);
                            }}
                            title="คลิกเพื่อไปยังเอกสารต้นทาง"
                            className="text-indigo-600 hover:underline font-mono cursor-pointer block"
                          >
                            จาก {d.source_doc_number}
                          </button>
                        )}
                        {!d.contract_no && !d.source_doc_number && (d.reference_no || '—')}
                      </td>

                      <td className="py-2 px-3 align-middle text-right font-mono tabular-nums font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        ฿{formatCurrency(d.grand_total)}
                      </td>

                      <td className="py-2 px-3 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                        {['BL', 'IV', 'TX'].includes(d.doc_type) ? (
                          <div className={Number(d.balance_due) > 0 ? 'font-bold text-amber-700' : 'text-emerald-700 font-semibold'}>
                            ฿{formatCurrency(d.balance_due)}
                          </div>
                        ) : (
                          <div className="text-slate-600">฿{formatCurrency(d.net_receivable)}</div>
                        )}
                      </td>

                      {section === 'quotations' && canViewCost && (
                        <td className="py-2 px-3 align-middle text-right tabular-nums">
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                            <TrendingUp className="w-2.5 h-2.5" />
                            {Number(d.margin_percent || 0).toFixed(1)}%
                          </span>
                        </td>
                      )}

                      <td className="py-2 px-3 align-middle text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${saleStatusBadgeClass(d.status)}`}>
                          {d.status}
                        </span>
                        {isOverdue && (
                          <div className="text-[10px] font-bold text-rose-600 mt-0.5">เกินกำหนด</div>
                        )}
                        {['IV', 'TX'].includes(d.doc_type) && Number(d.bl_count) > 0 && (
                          <div
                            title={d.bl_numbers ? `ใบวางบิล: ${d.bl_numbers}` : ''}
                            className="inline-block mt-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold"
                          >
                            วางบิลแล้ว {d.bl_count} รอบ
                          </div>
                        )}
                      </td>

                      <td className={`py-2 px-3.5 align-middle text-right whitespace-nowrap sticky-col-right ${moreMenuDocId === d.id || convertMenuDocId === d.id ? 'z-30!' : ''}`}>
                        <div className="inline-flex items-center gap-1.5">
                          {canCompleteDraftRc && (
                            <button
                              type="button"
                              onClick={() => handleOpenDraftReceiptPayment(d)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 text-white hover:bg-teal-700 text-[11px] font-semibold cursor-pointer"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              รับชำระ / ออกใบเสร็จ
                            </button>
                          )}

                          {['QT', 'SO'].includes(d.doc_type) && Number(d.schedule_count) > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await apiRequest(`/api/sale/documents/${d.id}`);
                                  setScheduleModalDoc(res?.data || d);
                                } catch (err) {
                                  notify?.(err.message, 'error');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                            >
                              <CalendarRange className="w-3.5 h-3.5" />
                              งวดชำระ
                            </button>
                          )}

                          {canWrite && d.doc_type === 'QT' && ['ร่าง', 'ส่งกลับแก้ไข'].includes(d.status) && !d.approved_at && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiRequest(`/api/sale/documents/${d.id}/request-approval`, { method: 'POST' });
                                  notify?.(`ส่ง ${d.doc_number} เข้าคิวอนุมัติออนไลน์แล้ว`);
                                  loadDocs();
                                } catch (err) {
                                  notify?.(err.message, 'error');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              ส่งอนุมัติ
                            </button>
                          )}

                          {canDoApprove && (
                            <button
                              type="button"
                              onClick={() => handleApprove(d)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-600 text-white hover:bg-sky-700 text-[11px] font-semibold cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              อนุมัติ
                            </button>
                          )}

                          {canWrite && convertTargets.length > 0 && (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  setMoreMenuDocId(null);
                                  setConvertMenuDocId(convertMenuDocId === d.id ? null : d.id);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3 h-3" />
                                ออกต่อ
                                <ChevronDown className="w-3 h-3" />
                              </button>
                              {convertMenuDocId === d.id && (
                                <div className="absolute right-0 mt-1 w-60 bg-white rounded-xl border border-slate-200 shadow-xl z-50 py-1 text-left whitespace-normal flex flex-col">
                                  {convertTargets.map((t) => (
                                    <button
                                      key={t.type}
                                      type="button"
                                      onClick={() => handleConvert(d, t.type)}
                                      className="block w-full px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 text-left cursor-pointer"
                                    >
                                      {t.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setPrintDoc(d)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            พิมพ์
                          </button>
                          {d.archive_pdf_path && (
                            <button
                              type="button"
                              onClick={() => openWithTicket(`/api/files?path=${encodeURIComponent(d.archive_pdf_path)}`).catch((e) => notify?.(e.message, 'error'))}
                              title="เปิดไฟล์ PDF ต้นฉบับจาก FlowAccount"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 text-[11px] font-semibold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              PDF เดิม
                            </button>
                          )}

                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => {
                                setConvertMenuDocId(null);
                                setMoreMenuDocId(moreMenuDocId === d.id ? null : d.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                              จัดการ
                            </button>
                            {moreMenuDocId === d.id && (
                              <div className="absolute right-0 mt-1 w-52 bg-white rounded-xl border border-slate-200 shadow-xl z-50 py-1 text-left whitespace-normal flex flex-col">
                                {canWrite && d.status !== 'ยกเลิก' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoreMenuDocId(null);
                                      setFormModal({ doc: d, defaultDocType: d.doc_type });
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" /> ดู / แก้ไขเอกสาร
                                  </button>
                                )}
                                {canWrite && ['QT', 'BL', 'IV', 'TX'].includes(d.doc_type) && !['ร่าง','ยกเลิก','ส่งกลับแก้ไข'].includes(d.status) && !d.collection_tx_id && d.internal_notes !== '[CONSOLIDATED_BL]' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoreMenuDocId(null);
                                      setDoTarget(d);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-sky-700 hover:bg-sky-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Truck className="w-3.5 h-3.5" /> ออกใบส่งสินค้า (DO)
                                  </button>
                                )}
                                {section === 'quotations' && canWrite && d.doc_type === 'QT' && d.status !== 'ยกเลิก' && (
                                  <button
                                    type="button"
                                    disabled={followUpLoading}
                                    onClick={() => {
                                      setMoreMenuDocId(null);
                                      handleGenerateFollowUpDraft(d);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" /> ร่างข้อความติดตาม (AI)
                                  </button>
                                )}
                                {canExport && ['TX', 'RC', 'IV', 'CN', 'DN'].includes(d.doc_type) && d.status !== 'ยกเลิก' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoreMenuDocId(null);
                                      openWithTicket(`/api/sale/documents/${d.id}/etax-xml`).catch((e) => notify?.(e.message, 'error'));
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-indigo-700 hover:bg-indigo-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <FileCode2 className="w-3.5 h-3.5" /> ดาวน์โหลด e-Tax XML
                                  </button>
                                )}
                                {canWrite && d.status !== 'ยกเลิก' && d.status !== 'ร่าง' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoreMenuDocId(null);
                                      setVoidTarget(d);
                                      setVoidReason('');
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" /> ยกเลิกเอกสาร (Void)
                                  </button>
                                )}
                                {canDelete && d.status === 'ร่าง' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMoreMenuDocId(null);
                                      handleDeleteDraft(d);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> ลบร่างเอกสาร
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={docs.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          autoFit
          compact
        />
      </div>

      {/* Add/Edit Modal */}
      {formModal && (
        <SaleDocFormModal
          doc={formModal.doc}
          draft={formModal.draft}
          defaultDocType={formModal.defaultDocType}
          currentUser={currentUser}
          onClose={() => setFormModal(null)}
          onSaved={() => {
            setFormModal(null);
            loadDocs();
          }}
          notify={notify}
        />
      )}

      {/* A4 Print Modal */}
      {printDoc && (
        <SaleDocPrintModal doc={printDoc} onClose={() => setPrintDoc(null)} notify={notify} />
      )}

      {/* Delivery Order (DO) Modal */}
      {doTarget && (
        <DeliveryOrderModal
          initialSaleDoc={doTarget}
          onClose={() => setDoTarget(null)}
          onSaved={() => {
            setDoTarget(null);
            loadDocs();
          }}
          notify={notify}
        />
      )}

      {/* Payment Modal */}
      {payDoc && (
        <SalePaymentModal
          doc={payDoc}
          initialMultiDocs={multiPayDocs}
          draftReceiptId={draftReceiptId}
          currentUser={currentUser}
          onClose={() => {
            setPayDoc(null);
            setMultiPayDocs(null);
            setDraftReceiptId(null);
          }}
          onSaved={() => {
            setDraftReceiptId(null);
            loadDocs();
          }}
          onOpenPrintDoc={(rc) => setPrintDoc(rc)}
          notify={notify}
        />
      )}

      {/* TX Picker Modal for CN / DN */}
      {txAdjustModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ดึงบิลใบกำกับภาษี (TX) ออกใบลดหนี้/เพิ่มหนี้">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-lg animate-modal-in flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-amber-50/70 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ดึงข้อมูลจากใบกำกับภาษี (TX) เพื่อออกใบลดหนี้ (CN) / ใบเพิ่มหนี้ (DN)
                </h3>
                <p className="text-[11px] text-slate-600">
                  ค้นหาจากชื่อลูกค้า, หน่วยงาน, เลขผู้เสียภาษี หรือเลขที่บิล TX แล้วเลือกออกเอกสารอ้างอิงได้ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTxAdjustModal(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txAdjustModal.query}
                  onChange={(e) => setTxAdjustModal((p) => (p ? { ...p, query: e.target.value } : null))}
                  placeholder="พิมพ์ชื่อลูกค้า / หน่วยงาน / เลขที่ใบกำกับภาษี (เช่น โรงพยาบาลอุดรธานี, PPIT-TX-690001)..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  autoFocus
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {txAdjustModal.loading ? (
                <div className="py-10 text-center text-xs text-slate-500">กำลังโหลดรายการใบกำกับภาษี (TX)...</div>
              ) : (() => {
                const q = txAdjustModal.query.trim().toLowerCase();
                const filtered = txAdjustModal.docs.filter((d) => {
                  if (!q) return true;
                  return [d.doc_number, d.customer_name, d.customer_tax_id, d.subject, d.reference_no]
                    .filter(Boolean)
                    .some((v) => String(v).toLowerCase().includes(q));
                });
                if (filtered.length === 0) {
                  return <div className="py-10 text-center text-xs text-slate-500">ไม่พบใบกำกับภาษี (TX) ที่ตรงกับคำค้นหา</div>;
                }
                return (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {filtered.map((tx) => (
                      <div key={tx.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-emerald-700">{tx.doc_number}</span>
                            <span className="text-[11px] text-slate-500">{formatThaiDate(tx.doc_date)}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${saleStatusBadgeClass(tx.status)}`}>
                              {tx.status}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900 mt-0.5 truncate">{tx.customer_name}</div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                            {tx.customer_tax_id && <span>เลขผู้เสียภาษี: {tx.customer_tax_id}</span>}
                            <span>ยอดรวม: <strong className="font-mono text-slate-800">฿{formatCurrency(tx.grand_total)}</strong></span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={txAdjustModal.busyId === tx.id}
                            onClick={() => handlePickTxForAdjust(tx, 'CN')}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                          >
                            ออกใบลดหนี้ (CN)
                          </button>
                          <button
                            type="button"
                            disabled={txAdjustModal.busyId === tx.id}
                            onClick={() => handlePickTxForAdjust(tx, 'DN')}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 disabled:opacity-50 cursor-pointer"
                          >
                            ออกใบเพิ่มหนี้ (DN)
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Void Confirmation Modal */}
      {voidTarget && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ยกเลิกเอกสาร">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
              <h3 className="text-sm font-bold text-rose-900">
                ยกเลิกเอกสาร {voidTarget.doc_number} (Void)
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmVoid} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                เพื่อความโปร่งใสทางบัญชี เอกสารที่ยกเลิกจะยังคงเลขที่เดิมไว้ในระบบและแสดงลายน้ำ "ยกเลิก / VOID"
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">เหตุผลการยกเลิก *</label>
                <textarea
                  rows={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="ระบุสาเหตุที่ยกเลิก เช่น ออกเอกสารซ้ำ / เปลี่ยนแปลงรายการสินค้า"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                  required
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setVoidTarget(null)} className="btn-secondary">
                  ปิด
                </button>
                <button type="submit" disabled={saving} className="btn-soft-rose disabled:opacity-50">
                  ยืนยันยกเลิกเอกสาร
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {consolidateBlModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="รวมใบแจ้งหนี้วางบิล">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full mx-4 overflow-hidden animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-indigo-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                  รวมหลายใบแจ้งหนี้ (IV) เป็นใบวางบิลเดียว (BL)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">เลือกลูกค้าและใบแจ้งหนี้ที่ค้างชำระเพื่อออกใบวางบิลรวม</p>
              </div>
              <button type="button" onClick={() => setConsolidateBlModal(null)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmConsolidateBl} className="p-5 space-y-4">
              {consolidateBlModal.loadingUnpaid ? (
                <div className="py-8 text-center text-xs text-slate-400">กำลังโหลดใบแจ้งหนี้ค้างชำระ...</div>
              ) : (
                <>
                  {consolidateBlModal.mode === 'picker' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">เลือกลูกค้า / หน่วยงาน</label>
                      <select
                        value={consolidateBlModal.customerName}
                        onChange={(e) =>
                          setConsolidateBlModal((prev) => ({
                            ...prev,
                            customerName: e.target.value,
                            selectedIds: []
                          }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                      >
                        {[...new Set(consolidateBlModal.availableDocs.map((d) => d.customer_name))].map((cname) => (
                          <option key={cname} value={cname}>
                            {cname}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-60 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                          <th className="py-2 px-3 w-10 text-center">เลือก</th>
                          <th className="py-2 px-3">เลขที่เอกสาร</th>
                          <th className="py-2 px-3">วันที่</th>
                          <th className="py-2 px-3 text-center">ประวัติวางบิล</th>
                          <th className="py-2 px-3 text-right">ยอดค้างวางบิล</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {consolidateBlModal.availableDocs
                          .filter((d) => !consolidateBlModal.customerName || d.customer_name === consolidateBlModal.customerName)
                          .map((d) => {
                            const checked = consolidateBlModal.selectedIds.includes(d.id);
                            return (
                              <tr key={d.id} className="hover:bg-slate-50">
                                <td className="py-2 px-3 text-center">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setConsolidateBlModal((prev) => ({
                                        ...prev,
                                        selectedIds: e.target.checked
                                          ? [...prev.selectedIds, d.id]
                                          : prev.selectedIds.filter((x) => x !== d.id)
                                      }));
                                    }}
                                    className="rounded border-slate-300 text-indigo-600"
                                  />
                                </td>
                                <td className="py-2 px-3 font-mono font-semibold text-slate-800">{d.doc_number}</td>
                                <td className="py-2 px-3 text-slate-600">{formatThaiDate(d.doc_date)}</td>
                                <td className="py-2 px-3 text-center">
                                  {Number(d.bl_count) > 0 ? (
                                    <span title={d.bl_numbers || ''} className="inline-block px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                                      วางบิลแล้ว {d.bl_count} รอบ
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">ยังไม่เคยวางบิล</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                                  ฿{formatCurrency(d.balance_due)}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">วันที่วางบิล</label>
                      <input
                        type="date"
                        required
                        value={consolidateBlModal.doc_date}
                        onChange={(e) => setConsolidateBlModal((prev) => ({ ...prev, doc_date: e.target.value }))}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">วันนัดรับชำระ / ครบกำหนด</label>
                      <input
                        type="date"
                        required
                        value={consolidateBlModal.due_date}
                        onChange={(e) => setConsolidateBlModal((prev) => ({ ...prev, due_date: e.target.value }))}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุ</label>
                    <input
                      type="text"
                      value={consolidateBlModal.notes}
                      onChange={(e) => setConsolidateBlModal((prev) => ({ ...prev, notes: e.target.value }))}
                      placeholder="เช่น นัดรับเช็ควันศุกร์ / วางบิลรอบเดือน..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-600">
                  เลือก <strong>{consolidateBlModal.selectedIds.length}</strong> บิล • ยอดวางบิลรวม{' '}
                  <strong className="text-indigo-700 font-mono">
                    ฿
                    {formatCurrency(
                      consolidateBlModal.availableDocs
                        .filter((d) => consolidateBlModal.selectedIds.includes(d.id))
                        .reduce((s, d) => s + Number(d.balance_due || 0), 0)
                    )}
                  </strong>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConsolidateBlModal(null)} className="btn-secondary">
                    ยกเลิก
                  </button>
                  <button type="submit" disabled={saving || consolidateBlModal.selectedIds.length === 0} className="btn-primary bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40">
                    สร้างใบวางบิล (BL)
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {scheduleModalDoc && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ตารางงวดชำระและออกบิลรายงวด">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-4xl w-full mx-4 overflow-hidden animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-indigo-50/60">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-indigo-600" />
                  ตารางงวดชำระ / ออกบิลรายงวด: {scheduleModalDoc.doc_number}
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {scheduleModalDoc.customer_name} • {BILLING_MODES[scheduleModalDoc.billing_mode]?.label || 'งวดชำระ'} • มูลค่ารวม ฿{formatCurrency(scheduleModalDoc.grand_total)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalDoc(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
              {(() => {
                const allScheds = scheduleModalDoc.schedules || [];
                const billedScheds = allScheds.filter((s) => s.billed_doc_id || s.status !== 'pending');
                const pendingScheds = allScheds.filter((s) => !s.billed_doc_id && s.status === 'pending');
                const billedAmt = billedScheds.reduce((sum, r) => sum + Number(r.amount || 0), 0);
                const pendingAmt = pendingScheds.reduce((sum, r) => sum + Number(r.amount || 0), 0);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="text-slate-700">
                      ออกบิลแล้ว <strong className="text-emerald-700">{billedScheds.length}/{allScheds.length} งวด</strong>{' '}
                      <span className="font-mono text-emerald-700">(฿{formatCurrency(billedAmt)})</span>
                      <span className="mx-1.5 text-slate-300">•</span>
                      คงเหลือ <strong className="text-amber-700">{pendingScheds.length} งวด</strong>{' '}
                      <span className="font-mono text-amber-700">(฿{formatCurrency(pendingAmt)})</span>
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                      {[
                        { key: 'all', label: `ทั้งหมด (${allScheds.length})` },
                        { key: 'pending', label: `รอออกบิล (${pendingScheds.length})` },
                        { key: 'billed', label: `ออกบิลแล้ว (${billedScheds.length})` }
                      ].map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setScheduleFilter(tab.key)}
                          className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                            scheduleFilter === tab.key
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
              {scheduleModalDoc.doc_type === 'QT' && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <span>
                    <strong>ขั้นตอนที่แนะนำ:</strong> ใบเสนอราคา (QT) ต้องแปลงเป็น <strong>สัญญาจ้าง / ใบสั่งขาย (SO)</strong> ก่อน จึงจะออกบิลรายงวด (BL / IV / TX) ได้
                  </span>
                  {canWrite && !['ร่าง', 'ยกเลิก', 'รออนุมัติ', 'ส่งกลับแก้ไข'].includes(scheduleModalDoc.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = scheduleModalDoc;
                        setScheduleModalDoc(null);
                        handleConvert(target, 'SO');
                      }}
                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 cursor-pointer shrink-0"
                    >
                      แปลงเป็น SO (สัญญาจ้าง/ใบสั่งขาย)
                    </button>
                  )}
                </div>
              )}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-2.5 text-center w-12">งวด</th>
                    <th className="py-2 px-2.5">รายละเอียดงวด</th>
                    <th className="py-2 px-2.5 w-28">ครบกำหนด</th>
                    <th className="py-2 px-2.5 text-right w-28">ยอดเงิน (รวม VAT)</th>
                    <th className="py-2 px-2.5 text-center w-44">สถานะ</th>
                    <th className="py-2 px-2.5 text-right w-48">ออกเอกสารงวดนี้</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(scheduleModalDoc.schedules || [])
                    .filter((sc) => {
                      const isPend = sc.status === 'pending' && !sc.billed_doc_id;
                      if (scheduleFilter === 'pending') return isPend;
                      if (scheduleFilter === 'billed') return !isPend;
                      return true;
                    })
                    .map((sc) => {
                    const isPending = sc.status === 'pending' && !sc.billed_doc_id;
                    const canBill =
                      canWrite &&
                      isPending &&
                      scheduleModalDoc.doc_type !== 'QT' &&
                      scheduleModalDoc.status !== 'ยกเลิก';
                    const billSchedule = async (targetType) => {
                      setScheduleBillingId(sc.id);
                      try {
                        const res = await apiRequest(
                          `/api/sale/documents/${scheduleModalDoc.id}/schedules/${sc.id}/bill`,
                          { method: 'POST', body: { target_type: targetType } }
                        );
                        notify?.(`ออก ${res.data.doc_number} สำหรับงวดที่ ${sc.seq_no} เรียบร้อย`);
                        const refreshed = await apiRequest(`/api/sale/documents/${scheduleModalDoc.id}`);
                        setScheduleModalDoc(refreshed?.data || null);
                        loadDocs();
                      } catch (err) {
                        notify?.(err.message, 'error');
                      } finally {
                        setScheduleBillingId(null);
                      }
                    };
                    return (
                      <tr key={sc.id}>
                        <td className="py-2 px-2.5 text-center font-mono text-slate-500">{sc.seq_no}</td>
                        <td className="py-2 px-2.5 font-medium text-slate-900">{sc.title}</td>
                        <td className="py-2 px-2.5 text-slate-600">{sc.due_date ? formatThaiDate(sc.due_date) : '—'}</td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                          ฿{formatCurrency(sc.amount)}
                        </td>
                        <td className="py-2 px-2.5 text-center whitespace-nowrap">
                          {sc.billed_doc_number ? (
                            <button
                              type="button"
                              onClick={() => setPrintDoc({ id: sc.billed_doc_id, doc_number: sc.billed_doc_number })}
                              title="คลิกเพื่อดู / พิมพ์เอกสาร"
                              className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-mono whitespace-nowrap cursor-pointer"
                            >
                              {sc.billed_doc_number} ({sc.status === 'paid' ? 'ชำระแล้ว' : 'ออกบิลแล้ว'})
                            </button>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                              รอออกบิล
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                          {canBill ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={scheduleBillingId === sc.id}
                                onClick={() => billSchedule('IV')}
                                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                              >
                                ออก IV
                              </button>
                              <button
                                type="button"
                                disabled={scheduleBillingId === sc.id}
                                onClick={() => billSchedule('BL')}
                                className="px-2 py-1 rounded-lg bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 text-[11px] font-semibold cursor-pointer"
                              >
                                ออก BL
                              </button>
                              <button
                                type="button"
                                disabled={scheduleBillingId === sc.id}
                                onClick={() => billSchedule('TX')}
                                className="px-2 py-1 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100 text-[11px] font-semibold cursor-pointer"
                              >
                                ออก TX
                              </button>
                            </div>
                          ) : isPending ? (
                            <span className="text-[11px] text-slate-400">ต้องอนุมัติ QT ก่อน</span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title}
        targetLabel={confirmDialog?.targetLabel}
        message={confirmDialog?.message}
        impact={confirmDialog?.impact}
        confirmLabel={confirmDialog?.confirmLabel}
        tone={confirmDialog?.tone}
        onConfirm={() => confirmDialog?.onConfirm?.()}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
}
