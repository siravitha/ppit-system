import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import SaleWorkflowStepper from '../components/SaleWorkflowStepper';
import ConfirmModal from '../../../client/src/components/ConfirmModal';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Search,
  Pencil,
  ArrowRightLeft,
  Banknote,
  Printer,
  Ban,
  Trash2,
  Eye,
  X,
  PackageCheck,
  Send,
  CheckCircle2,
  MoreVertical
} from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions } from '../../../client/src/components/BulkActionBar';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import EditableSelect from '../../../client/src/components/EditableSelect';
import PurchaseFormModal from '../components/PurchaseFormModal';
import Wht50TawiPrintModal from '../components/Wht50TawiPrintModal';
import GoodsReceiptModal from '../components/GoodsReceiptModal';
import PurchaseGrPrintModal from '../components/PurchaseGrPrintModal';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import { numberToThaiBahtText } from '../utils/saleCalc';
import { notifyCentralUpdate, subscribeCentralUpdate } from '../../../client/src/utils/centralData';

const PAYMENT_METHODS = [
  { value: 'เงินสด', label: 'เงินสด' },
  { value: 'โอนเข้าบัญชีเจ้าหนี้', label: 'โอนเข้าบัญชีเจ้าหนี้' },
  { value: 'เช็คสั่งจ่าย', label: 'เช็คสั่งจ่าย' },
  { value: 'บัตรเครดิต', label: 'บัตรเครดิต' }
];

import { usePagePrint } from '../utils/pagePrint';

export default function PurchasePage({ section = 'EXP', currentUser, notify, onNavigate }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canApprove = currentUser?.role === 'admin' || hasPerm(currentUser, 'can_approve');

  const resolveTabFromSection = (sec) => (sec === 'PR' ? 'PR' : sec === 'PO' ? 'PO' : sec === 'WO' ? 'WO' : sec === 'PV' ? 'PV' : 'EXP');
  const [tab, setTab] = useState(() => resolveTabFromSection(section)); // 'EXP' | 'PO' | 'WO' | 'PR' | 'PV'
  const [docs, setDocs] = useState([]);
  const [pvRows, setPvRows] = useState([]);
  const [pvModal, setPvModal] = useState(null); // null | { unpaidBills, pv_date, payment_method, payment_ref, notes, bankAccountId, payment_details, selected: {} }
  const [bankAccounts, setBankAccounts] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const activeList = tab === 'PV' ? pvRows : docs;
  const bulk = useBulkSelection(activeList);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const tableRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableRef, { rowHeight: 54, headerHeight: 40, minRows: 5, maxRows: 22, watch: tab });

  const [formModal, setFormModal] = useState(null); // { doc?, defaultDocType }
  const [whtDoc, setWhtDoc] = useState(null);
  const [grPoTarget, setGrPoTarget] = useState(null);
  const [printPoTarget, setPrintPoTarget] = useState(null);
  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    amount: '',
    payment_method: 'โอนเข้าบัญชีเจ้าหนี้',
    payment_ref: '',
    bank_name: '',
    bank_account_id: '',
    source_bank: '',
    source_account_no: '',
    payee_bank_name: '',
    payee_bank_account_no: '',
    payee_bank_account_name: '',
    transfer_ref: '',
    card_brand: '',
    card_last4: '',
    card_auth_code: '',
    card_terminal: '',
    check_no: '',
    check_bank: '',
    check_branch: '',
    check_date: new Date().toISOString().slice(0, 10),
    check_payee: '',
    check_account_no: '',
    check_ac_payee: true,
    cash_receiver: ''
  });
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [moreMenuId, setMoreMenuId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const docTypeQuery = tab === 'PR' ? 'PR' : tab === 'PO' ? 'PO' : tab === 'WO' ? 'WO' : 'EXP,AP,EXP_CN';

  useEffect(() => {
    apiRequest('/api/finance/bank-accounts')
      .then((res) => setBankAccounts(res.data || []))
      .catch(() => setBankAccounts([]));
  }, []);

  function isOrderApproved(d) {
    if (!['PO', 'WO'].includes(d.doc_type)) return true;
    if (['ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข', 'ยกเลิก'].includes(d.status)) return false;
    if (['draft', 'pending_approval', 'rejected'].includes(d.approval_status)) return false;
    return true;
  }

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'PV') {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('q', search.trim());
        const res = await apiRequest(`/api/purchase/payment-vouchers?${qs.toString()}`);
        setPvRows(res.data || []);
      } else {
        const qs = new URLSearchParams({ doc_type: docTypeQuery });
        if (search.trim()) qs.set('q', search.trim());
        if (statusFilter) qs.set('status', statusFilter);
        const res = await apiRequest(`/api/purchase/documents?${qs.toString()}`);
        setDocs(res.data || []);
        setSummary(res.summary || {});
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, docTypeQuery, search, statusFilter, notify]);

  useEffect(() => {
    const t = setTimeout(loadDocs, 140);
    return () => clearTimeout(t);
  }, [loadDocs]);

  useEffect(() => {
    const unsub = subscribeCentralUpdate('SALE_DOCS', loadDocs);
    return () => unsub();
  }, [loadDocs]);

  useEffect(() => {
    setTab(resolveTabFromSection(section));
  }, [section]);

  useEffect(() => {
    setPage(1);
  }, [tab, search, statusFilter, pageSize]);

  const activeRowCount = tab === 'PV' ? pvRows.length : docs.length;
  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    const src = tab === 'PV' ? pvRows : docs;
    return src.slice(start, start + pageSize);
  }, [tab, pvRows, docs, page, pageSize]);

  async function openMultiBillPvModal() {
    try {
      const res = await apiRequest('/api/purchase/documents?doc_type=EXP,AP');
      const unpaid = (res.data || []).filter((d) => d.status !== 'ยกเลิก' && Number(d.balance_due) > 0);
      setPvModal({
        unpaidBills: unpaid,
        pv_date: new Date().toISOString().slice(0, 10),
        payment_method: 'โอนเข้าบัญชีเจ้าหนี้',
        payment_ref: '',
        bankAccountId: '',
        payment_details: {
          source_bank: '',
          source_account_no: '',
          payee_bank_name: '',
          payee_bank_account_no: '',
          payee_bank_account_name: '',
          transfer_ref: '',
          card_brand: '',
          card_last4: '',
          card_auth_code: '',
          card_terminal: '',
          check_no: '',
          check_bank: '',
          check_branch: '',
          check_date: new Date().toISOString().slice(0, 10),
          check_payee: '',
          check_account_no: '',
          check_ac_payee: true,
          cash_receiver: ''
        },
        notes: '',
        selected: {}
      });
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleSaveMultiBillPv(e) {
    e.preventDefault();
    if (!pvModal || saving) return;
    const allocs = Object.entries(pvModal.selected)
      .filter(([, v]) => v && v.checked && Number(v.amount) > 0)
      .map(([id, v]) => ({
        purchase_doc_id: Number(id),
        allocated_amount: Number(v.amount),
        wht_deducted: Number(v.wht) || 0
      }));
    if (allocs.length === 0) return notify?.('กรุณาเลือกบิลที่ต้องการจ่ายชำระอย่างน้อย 1 รายการ', 'error');
    const primaryRef =
      pvModal.payment_method === 'โอนเข้าบัญชีเจ้าหนี้'
        ? pvModal.payment_details.transfer_ref
        : pvModal.payment_method === 'บัตรเครดิต'
        ? pvModal.payment_details.card_auth_code
        : pvModal.payment_method === 'เช็คสั่งจ่าย'
        ? pvModal.payment_details.check_no
        : pvModal.payment_details.cash_receiver;
    setSaving(true);
    try {
      const res = await apiRequest('/api/purchase/payment-vouchers', {
        method: 'POST',
        body: {
          pv_date: pvModal.pv_date,
          payment_method: pvModal.payment_method,
          payment_ref: primaryRef,
          bank_account_id: pvModal.bankAccountId ? Number(pvModal.bankAccountId) : null,
          payment_details: pvModal.payment_details,
          notes: pvModal.notes,
          allocations: allocs
        }
      });
      notify?.(`ออกใบสำคัญจ่าย ${res.data.pv_number} เรียบร้อยแล้ว`);
      setPvModal(null);
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleInlineApprove(d) {
    try {
      await apiRequest(`/api/purchase/documents/${d.id}/approve`, { method: 'POST', body: {} });
      notify?.(`อนุมัติเอกสาร ${d.doc_number} เรียบร้อยแล้ว`);
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
    } catch (err) {
      if (/PIN/i.test(err.message)) {
        const pin = window.prompt(`กรอกรหัส PIN อนุมัติ 6 หลักสำหรับ ${d.doc_number}:`);
        if (!pin) return;
        try {
          await apiRequest(`/api/purchase/documents/${d.id}/approve`, { method: 'POST', body: { pin } });
          notify?.(`อนุมัติเอกสาร ${d.doc_number} เรียบร้อยแล้ว`);
          notifyCentralUpdate('SALE_DOCS');
          loadDocs();
        } catch (retryErr) {
          notify?.(retryErr.message, 'error');
        }
        return;
      }
      if (/NFC|Passkey|บัตร/i.test(err.message)) {
        notify?.(`${err.message} (กำลังนำทางไปหน้าอนุมัติเอกสาร)`, 'error');
        onNavigate?.('approvals');
        return;
      }
      notify?.(err.message, 'error');
    }
  }

  async function handleVoidPv(pv) {
    const reason = window.prompt(`ระบุเหตุผลการยกเลิกใบสำคัญจ่าย ${pv.pv_number}:`);
    if (!reason || !reason.trim()) return;
    try {
      await apiRequest(`/api/purchase/payment-vouchers/${pv.id}/void`, {
        method: 'POST',
        body: { reason_text: reason.trim() }
      });
      notify?.(`ยกเลิกใบสำคัญจ่าย ${pv.pv_number} แล้ว`);
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleEdit(row) {
    try {
      const res = await apiRequest(`/api/purchase/documents/${row.id}`);
      setFormModal({ doc: res.data, defaultDocType: row.doc_type });
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function handleConvertPr(pr, targetType) {
    if (saving) return;
    const label = targetType === 'WO' ? 'ใบสั่งจ้างเหมาช่วง (WO)' : 'ใบสั่งซื้อ (PO)';
    setConfirmDialog({
      title: 'ยืนยันการแปลงเอกสาร',
      targetLabel: pr.doc_number,
      message: `ต้องการแปลงใบขอซื้อ ${pr.doc_number} เป็น ${label} หรือไม่?`,
      confirmLabel: 'แปลงเอกสาร',
      tone: 'primary',
      onConfirm: async () => {
        setConfirmDialog(null);
        setSaving(true);
        try {
          const res = await apiRequest(`/api/purchase/documents/${pr.id}/convert`, {
            method: 'POST',
            body: { target_type: targetType }
          });
          notify?.(`สร้าง ${res.data.doc_number} เรียบร้อย (สถานะร่าง รอส่งขออนุมัติ)`);
          if (onNavigate) onNavigate(targetType === 'WO' ? 'sale_wo' : 'sale_po');
          else setTab(targetType === 'WO' ? 'WO' : 'PO');
          notifyCentralUpdate('SALE_DOCS');
        } catch (err) {
          notify?.(err.message, 'error');
        } finally {
          setSaving(false);
        }
      }
    });
  }

  function handleConvertPoToExp(po) {
    if (saving) return;
    setConfirmDialog({
      title: 'ยืนยันแปลงเป็นบิลค่าใช้จ่าย (EXP)',
      targetLabel: po.doc_number,
      message: `ต้องการแปลงใบสั่งซื้อ ${po.doc_number} เป็นบิลค่าใช้จ่าย (EXP) พร้อมลงบัญชีและภาษีซื้อหรือไม่?`,
      confirmLabel: 'ยืนยันแปลงเป็น EXP',
      tone: 'primary',
      onConfirm: async () => {
        setConfirmDialog(null);
        setSaving(true);
        try {
          const res = await apiRequest(`/api/purchase/documents/${po.id}/convert`, { method: 'POST', body: { target_type: 'EXP' } });
          notify?.(`สร้าง ${res.data.doc_number} เรียบร้อย`);
          if (onNavigate) onNavigate('sale_purchases');
          else setTab('EXP');
          notifyCentralUpdate('SALE_DOCS');
        } catch (err) {
          notify?.(err.message, 'error');
        } finally {
          setSaving(false);
        }
      }
    });
  }

  const pagePrint = usePagePrint('CHEQUE-PAGE');
  function handlePrintCheque({ payee, amount, chequeDate, chequeNo, chequeBank, chequeBranch, acPayee }) {
    if (!pagePrint.ready()) return;
    const win = window.open('', '_blank', 'width=920,height=740');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up', 'error');
      return;
    }
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>เช็คสั่งจ่าย ${chequeNo || ''}</title>
      <style>@page{size:A4 portrait;margin:12mm}body{font-family:"Sarabun","Tahoma",sans-serif;color:#0f172a;margin:0}.sheet{min-height:74mm;border:1px solid #94a3b8;margin:18mm 8mm;padding:14mm 16mm}.title{display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:6mm}.title h1{margin:0;font-size:20px}.field{display:flex;align-items:flex-end;gap:8px;margin-top:10mm}.label{width:28mm;font-weight:700}.line{flex:1;border-bottom:1px solid #334155;min-height:8mm}.amount{font-family:ui-monospace,monospace;font-size:18px;font-weight:700}.stamp{display:inline-block;border:1px solid #334155;border-radius:6px;padding:3px 8px;margin-left:8px}.foot{display:flex;justify-content:space-between;margin-top:12mm}.sign{width:55mm;border-top:1px dotted #334155;text-align:center;padding-top:3mm}</style></head>
      <body><div class="sheet"><div class="title"><div><h1>เช็คสั่งจ่าย / CHEQUE</h1><div>${chequeBank || ''}${chequeBranch ? ` สาขา${chequeBranch}` : ''}</div></div><div style="text-align:right"><div>เลขที่เช็ค <b>${chequeNo || '-'}</b></div><div>วันที่ <b>${chequeDate || '-'}</b></div></div></div>
      <div class="field"><div class="label">จ่ายให้</div><div class="line">${payee || '-' } ${acPayee ? '<span class="stamp">A/C Payee Only</span>' : ''}</div></div>
      <div class="field"><div class="label">จำนวนเงิน</div><div class="line amount">${amount > 0 ? `฿${formatCurrency(amount)}` : '฿0.00'} <span style="font-size:12px;font-weight:400">(${numberToThaiBahtText(amount)})</span></div></div>
      <div class="foot"><div class="sign">ผู้มีอำนาจลงนาม</div><div class="sign">ผู้อนุมัติจ่ายเช็ค</div></div></div><script>window.onload=function(){setTimeout(function(){window.print()},180)}</script></body></html>`;
    win.document.open();
    win.document.write(pagePrint.decorate(html));
    win.document.close();
  }

  async function handleConfirmPay(e) {
    e.preventDefault();
    if (!payTarget || saving) return;
    setSaving(true);
    try {
      const paymentDetails = {
        source_bank: payForm.source_bank,
        source_account_no: payForm.source_account_no,
        payee_bank_name: payForm.payee_bank_name,
        payee_bank_account_no: payForm.payee_bank_account_no,
        payee_bank_account_name: payForm.payee_bank_account_name,
        transfer_ref: payForm.transfer_ref,
        card_brand: payForm.card_brand,
        card_last4: payForm.card_last4,
        card_auth_code: payForm.card_auth_code,
        card_terminal: payForm.card_terminal,
        check_no: payForm.check_no,
        check_bank: payForm.check_bank,
        check_branch: payForm.check_branch,
        check_date: payForm.check_date,
        check_payee: payForm.check_payee,
        check_account_no: payForm.check_account_no,
        check_ac_payee: payForm.check_ac_payee,
        cash_receiver: payForm.cash_receiver
      };
      const primaryRef =
        payForm.payment_method === 'โอนเข้าบัญชีเจ้าหนี้'
          ? payForm.transfer_ref
          : payForm.payment_method === 'บัตรเครดิต'
          ? payForm.card_auth_code
          : payForm.payment_method === 'เช็คสั่งจ่าย'
          ? payForm.check_no
          : payForm.payment_ref;
      await apiRequest(`/api/purchase/documents/${payTarget.id}/pay`, {
        method: 'POST',
        body: {
          ...payForm,
          payment_ref: primaryRef,
          bank_name: payForm.source_bank,
          bank_account_id: payForm.bank_account_id ? Number(payForm.bank_account_id) : null,
          payment_details: paymentDetails,
          amount: Number(payForm.amount) || 0
        }
      });
      notify?.(`บันทึกจ่ายชำระ ${payTarget.doc_number} เรียบร้อยแล้ว`);
      setPayTarget(null);
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmVoid(e) {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      await apiRequest(`/api/purchase/documents/${voidTarget.id}/void`, { method: 'POST', body: { reason_text: voidReason.trim() } });
      notify?.(`ยกเลิกเอกสาร ${voidTarget.doc_number} แล้ว`);
      setVoidTarget(null);
      setVoidReason('');
      notifyCentralUpdate('SALE_DOCS');
      loadDocs();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function handleDeleteDoc(d) {
    setConfirmDialog({
      title: 'ยืนยันลบเอกสารจัดซื้อ',
      targetLabel: d.doc_number,
      message: `ต้องการลบเอกสาร ${d.doc_number} ใช่หรือไม่?`,
      impact: 'การลบเอกสารออกจากระบบไม่สามารถกู้คืนได้',
      confirmLabel: 'ลบเอกสาร',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await apiRequest(`/api/purchase/documents/${d.id}`, { method: 'DELETE' });
          notify?.('ลบเอกสารเรียบร้อยแล้ว');
          loadDocs();
        } catch (err) {
          notify?.(err.message, 'error');
        }
      }
    });
  }

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-emerald-600" />
            {tab === 'PR'
              ? 'ใบขอซื้อ / ขอจ้าง (Purchase Request — PR)'
              : tab === 'PO'
              ? 'ใบสั่งซื้อ (Purchase Order — PO)'
              : tab === 'WO'
              ? 'ใบสั่งจ้างเหมาช่วง (Work Order — WO)'
              : tab === 'PV'
              ? 'ใบสำคัญจ่าย & หัก ณ ที่จ่าย (Payment Voucher — PV)'
              : 'บิลซื้อ / ค่าใช้จ่าย (EXP)'}
          </h1>
          <p className="text-xs text-slate-500">
            {tab === 'PR'
              ? 'สร้างใบขอซื้อ/ขอจ้าง ดึงรายการจาก BOQ โครงการ ขออนุมัติ และแปลงเป็น PO/WO ได้ทันที'
              : tab === 'PO'
              ? 'ออกใบสั่งซื้อ (PO) ล็อกการตรวจรับ/ตั้งหนี้จนกว่าจะอนุมัติ'
              : tab === 'WO'
              ? 'ออกใบสั่งจ้างเหมาช่วง (WO) สำหรับงานจ้างบริการ/รับเหมาโครงการ'
              : tab === 'PV'
              ? 'ออกใบสำคัญจ่ายตัดยอดเจ้าหนี้ AP รวมจ่ายหลายบิลในครั้งเดียว พร้อมออกหนังสือ 50 ทวิ และลงบัญชีคู่'
              : 'บันทึกบิลค่าใช้จ่าย ใบลดหนี้ฝั่งซื้อ (EXP_CN) อ่านบิลด้วย Local AI (DGX) และลงบัญชีคู่'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HeaderActionsDropdown
            label="จัดการ / พิมพ์"
            printCenter={{
              currentUser,
              initial: ['PR', 'PO', 'WO'].includes(tab) ? 'RFQ' : 'PAY-REQ'
            }}
            items={[
              {
                id: 'go_gr',
                label: 'ไปหน้าตรวจรับเข้าคลัง (GR)',
                icon: PackageCheck,
                iconClassName: 'text-emerald-600',
                hidden: !(canWrite && (tab === 'PO' || tab === 'WO') && onNavigate),
                onClick: () => onNavigate?.('sale_gr')
              },
              {
                id: 'create_pr',
                label: 'สร้างใบขอซื้อ / ขอจ้าง (PR)',
                icon: Plus,
                variant: 'primary',
                hidden: !(canWrite && tab === 'PR'),
                onClick: () => setFormModal({ defaultDocType: 'PR' })
              },
              {
                id: 'create_wo',
                label: 'สร้างใบสั่งจ้างเหมา (WO)',
                icon: Plus,
                variant: 'primary',
                hidden: !(canWrite && tab === 'WO'),
                onClick: () => setFormModal({ defaultDocType: 'WO' })
              },
              {
                id: 'create_po',
                label: 'สร้างใบสั่งซื้อ (PO)',
                icon: Plus,
                variant: 'primary',
                hidden: !(canWrite && tab === 'PO'),
                onClick: () => setFormModal({ defaultDocType: 'PO' })
              },
              {
                id: 'create_pv',
                label: 'ออกใบสำคัญจ่าย (PV — จ่ายหลายบิล)',
                icon: Plus,
                variant: 'primary',
                hidden: !(canWrite && tab === 'PV'),
                onClick: openMultiBillPvModal
              },
              {
                id: 'create_exp_cn',
                label: 'ใบลดหนี้ฝั่งซื้อ (EXP_CN)',
                icon: Plus,
                iconClassName: 'text-rose-600',
                hidden: !(canWrite && !['PR', 'PO', 'WO', 'PV'].includes(tab)),
                onClick: () => setFormModal({ defaultDocType: 'EXP_CN' })
              },
              {
                id: 'create_exp',
                label: 'บันทึกค่าใช้จ่าย / บิลซื้อ (EXP)',
                icon: Plus,
                variant: 'primary',
                hidden: !(canWrite && !['PR', 'PO', 'WO', 'PV'].includes(tab)),
                onClick: () => setFormModal({ defaultDocType: 'EXP' })
              }
            ]}
          />
        </div>
      </div>

      {/* Purchase Workflow Stepper */}
      <SaleWorkflowStepper flow="ap" active={tab === 'WO' ? 'PO' : tab} onNavigate={onNavigate} />

      {/* 4 KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi-card border-l-4 border-l-slate-400 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">จำนวนเอกสาร</div>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{summary.total_count || 0} ฉบับ</div>
        </div>
        <div className="kpi-card border-l-4 border-l-indigo-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">ยอดซื้อ/ค่าใช้จ่ายรวม</div>
          <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums">฿{formatCurrency(summary.sum_grand_total || 0)}</div>
        </div>
        <div className="kpi-card border-l-4 border-l-emerald-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">ภาษีซื้อ / หัก ณ ที่จ่าย</div>
          <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
            ฿{formatCurrency(summary.sum_vat || 0)} <span className="text-xs text-amber-700">/ ฿{formatCurrency(summary.sum_wht || 0)}</span>
          </div>
        </div>
        <div className="kpi-card border-l-4 border-l-rose-500 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-500">เจ้าหนี้ค้างจ่าย (AP)</div>
          <div className="text-lg font-bold text-rose-700 font-mono tabular-nums">฿{formatCurrency(summary.sum_balance_due || 0)}</div>
        </div>
      </div>

      {/* Card */}
      <div className="card-fit-hd">
        <div className="toolbar-hd rounded-none border-0 border-b border-slate-200 bg-slate-50/70 px-3.5 py-2 shadow-none">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
              {tab === 'PR' ? 'รายการใบขอซื้อ / ขอจ้าง (PR)' : tab === 'PO' ? 'รายการใบสั่งซื้อ (PO)' : tab === 'WO' ? 'รายการใบสั่งจ้างเหมา (WO)' : tab === 'PV' ? 'รายการใบสำคัญจ่าย (PV)' : 'รายการบิลซื้อ / ค่าใช้จ่าย (EXP)'}
            </span>
            {false && (
            <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('PR')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${tab === 'PR' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
              >
                ใบขอซื้อ / ขอจ้าง (PR)
              </button>
              <button
                type="button"
                onClick={() => setTab('PO')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${tab === 'PO' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
              >
                ใบสั่งซื้อ / จ้างเหมาช่วง (PO/WO)
              </button>
              <button
                type="button"
                onClick={() => setTab('EXP')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${tab === 'EXP' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
              >
                บิลค่าใช้จ่าย & เจ้าหนี้ (EXP/AP)
              </button>
              <button
                type="button"
                onClick={() => setTab('PV')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${tab === 'PV' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
              >
                ใบสำคัญจ่าย (PV)
              </button>
            </div>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white cursor-pointer"
            >
              <option value="">ทุกสถานะ</option>
              <option value="รอชำระ">รอชำระ</option>
              <option value="ชำระแล้ว">ชำระแล้ว</option>
              <option value="ร่าง">ร่าง</option>
              <option value="รออนุมัติ">รออนุมัติ</option>
              <option value="ส่งกลับแก้ไข">ส่งกลับแก้ไข</option>
              <option value="อนุมัติสั่งซื้อ">อนุมัติสั่งซื้อ</option>
              <option value="รับบางส่วน">รับบางส่วน</option>
              <option value="รับครบแล้ว">รับครบแล้ว</option>
              <option value="รับของ/ตั้งหนี้แล้ว">รับของ/ตั้งหนี้แล้ว</option>
              <option value="ยกเลิก">ยกเลิก</option>
            </select>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร, ผู้ขาย, เลขผู้เสียภาษี, สัญญา..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <span className="text-slate-500 tabular-nums">พบ {activeList.length} รายการ</span>
            {(search || statusFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>

        {(canWrite || canDelete) && tab !== 'PV' && (
          <div className="px-3.5 pt-2">
            <BulkActionBar
              count={bulk.count}
              totalFiltered={activeList.length}
              onSelectAllFiltered={bulk.selectAll}
              onClear={bulk.clear}
            >
              {canWrite && ['PR', 'PO', 'WO'].includes(tab) && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    const targets = docs.filter((d) => bulk.selectedSet.has(d.id) && d.status === 'ร่าง');
                    if (!targets.length) return notify('กรุณาเลือกเอกสารสถานะ "ร่าง"', 'error');
                    setBulkBusy(true);
                    const { okCount, failCount, firstError } = await runBulkActions(targets, (d) =>
                      apiRequest(`/api/purchase/documents/${d.id}/request-approval`, { method: 'POST', body: {} })
                    );
                    setBulkBusy(false);
                    if (okCount > 0) {
                      notify(`ส่งขออนุมัติแล้ว ${okCount} ฉบับ`);
                      notifyCentralUpdate('SALE_DOCS');
                      bulk.clear();
                      loadDocs();
                    }
                    if (failCount > 0) notify(`ส่งขออนุมัติไม่สำเร็จ ${failCount} ฉบับ: ${firstError}`, 'error');
                  }}
                  className="btn-secondary py-1! px-2.5! min-h-7! text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                >
                  <Send className="w-3.5 h-3.5" /> ส่งขออนุมัติ
                </button>
              )}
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
                      impact: 'เอกสารที่ถูกยกเลิกจะเปลี่ยนสถานะเป็น "ยกเลิก"',
                      confirmLabel: 'ยืนยันยกเลิก',
                      tone: 'danger',
                      onConfirm: async () => {
                        setConfirmDialog(null);
                        setBulkBusy(true);
                        const { okCount, failCount, firstError } = await runBulkActions(targets, (d) =>
                          apiRequest(`/api/purchase/documents/${d.id}/void`, { method: 'POST', body: { reason_text: 'ยกเลิกหลายรายการ' } })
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
                      title: 'ยืนยันลบเอกสารจัดซื้อถาวร',
                      targetLabel: `${targets.length} ฉบับ`,
                      message: `ยืนยันการลบเอกสารที่เลือก ${targets.length} ฉบับ?`,
                      impact: 'การลบข้อมูลออกจากฐานข้อมูลไม่สามารถกู้คืนได้',
                      confirmLabel: 'ลบถาวร',
                      tone: 'danger',
                      onConfirm: async () => {
                        setConfirmDialog(null);
                        setBulkBusy(true);
                        const { okCount, failCount, firstError } = await runBulkActions(targets, (d) =>
                          apiRequest(`/api/purchase/documents/${d.id}`, { method: 'DELETE' })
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
        )}

        <div ref={tableRef} className="table-fit-hd">
          {/* Mobile Card View (< 640px) */}
          <div className="sm:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">กำลังโหลด...</div>
            ) : pagedRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">ยังไม่มีรายการเอกสารในหมวดนี้</div>
            ) : tab === 'PV' ? (
              pagedRows.map((pv) => (
                <div key={`m-pv-${pv.id}`} className="p-3.5 space-y-2.5 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-sm text-slate-900">{pv.pv_number}</div>
                      <div className="text-[11px] text-slate-500">{formatThaiDate(pv.pv_date)}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        pv.status === 'ยกเลิก' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {pv.status}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 truncate">{pv.payee_name}</div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                    <span className="text-slate-500">จ่ายสุทธิ ({pv.bill_count || 0} บิล)</span>
                    <span className="font-mono font-bold text-sm text-emerald-700">฿{formatCurrency(pv.net_paid)}</span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPrintPoTarget({ ...pv, doc_type: 'PV' })}
                      className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <Printer className="w-4 h-4" /> พิมพ์ PV
                    </button>
                  </div>
                </div>
              ))
            ) : (
              pagedRows.map((d) => (
                <div key={`m-doc-${d.id}`} className="p-3.5 space-y-2.5 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-sm text-slate-900">{d.doc_number}</div>
                      <div className="text-[11px] text-slate-500">{formatThaiDate(d.doc_date)}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        d.status === 'ชำระแล้ว' || d.status === 'รับของ/ตั้งหนี้แล้ว' || d.status === 'รับครบแล้ว' || d.status === 'อนุมัติแล้ว' || d.status === 'อนุมัติสั่งซื้อ' || d.status === 'ดำเนินการแล้ว'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : d.status === 'ยกเลิก' || d.status === 'ส่งกลับแก้ไข'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 line-clamp-1">{d.vendor_name}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-1">{d.subject || d.expense_category || '—'}</div>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                    <span className="text-slate-500">สุทธิ</span>
                    <span className="font-mono font-bold text-sm text-slate-900">฿{formatCurrency(d.net_payable)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPrintPoTarget(d)}
                      className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <Printer className="w-4 h-4" /> พิมพ์
                    </button>
                    {canWrite && d.status !== 'ยกเลิก' && (
                      <button
                        type="button"
                        onClick={() => handleEdit(d)}
                        className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" /> แก้ไข
                      </button>
                    )}
                    {canWrite && ['PO', 'WO'].includes(d.doc_type) && !['ยกเลิก', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว'].includes(d.status) && isOrderApproved(d) && (
                      <button
                        type="button"
                        onClick={() => setGrPoTarget(d)}
                        className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <PackageCheck className="w-4 h-4" /> ตรวจรับ
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <table className="hidden sm:table w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                {(canWrite || canDelete) && tab !== 'PV' && (
                  <th className="py-2 px-2.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={bulk.isPageAllSelected(pagedRows)}
                      onChange={() => bulk.togglePage(pagedRows)}
                      aria-label="เลือกทั้งหมดในหน้านี้"
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-2 px-3.5 w-38 sticky-col-left">เลขที่ / วันที่</th>
                <th className="py-2 px-3">ผู้ขาย / รายละเอียด</th>
                <th className="py-2 px-3 w-32">{['PR', 'PO', 'WO'].includes(tab) ? 'สัญญา / โครงการ' : 'สัญญา / ใบกำกับ'}</th>
                <th className="py-2 px-3 text-right w-28">รวมทั้งสิ้น</th>
                <th className="py-2 px-3 text-right w-28">{['PR', 'PO', 'WO'].includes(tab) ? 'ยอดสุทธิ' : 'จ่ายสุทธิ / ค้าง'}</th>
                <th className="py-2 px-3 text-center w-26">สถานะ</th>
                <th className="py-2 px-3.5 text-right w-40 sticky-col-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">กำลังโหลด...</td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    {search || statusFilter ? (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-700">ไม่พบข้อมูลตามเงื่อนไขที่กรอง</p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setStatusFilter('');
                          }}
                          className="btn-secondary"
                        >
                          ล้างตัวกรอง
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-slate-700">ยังไม่มีรายการเลย</p>
                        {canWrite && tab !== 'PV' && (
                          <button type="button" onClick={() => setFormModal({ defaultDocType: tab === 'PO' ? 'PO' : tab === 'WO' ? 'WO' : tab === 'PR' ? 'PR' : 'EXP' })} className="btn-primary">
                            <Plus className="w-4 h-4" /> สร้างรายการแรก
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ) : tab === 'PV' ? (
                pagedRows.map((pv) => (
                  <tr key={pv.id} className="hover:bg-emerald-50/35 transition">
                    <td className="py-2 px-3.5 align-middle whitespace-nowrap sticky-col-left">
                      <div className="font-mono font-bold text-slate-900">{pv.pv_number}</div>
                      <div className="text-[10px] text-slate-400">{formatThaiDate(pv.pv_date)}</div>
                    </td>
                    <td className="py-2 px-3 align-middle max-w-xs">
                      <div className="font-semibold text-slate-900 truncate">{pv.payee_name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        ตัดชำระ {pv.bill_count || 0} บิล • {pv.payment_method} {pv.payment_ref ? `(${pv.payment_ref})` : ''}
                      </div>
                    </td>
                    <td className="py-2 px-3 align-middle text-[11px] font-mono text-slate-600">
                      {pv.wht_cert_no ? <span className="text-amber-700 font-semibold">{pv.wht_cert_no}</span> : '—'}
                    </td>
                    <td className="py-2 px-3 align-middle text-right font-mono tabular-nums">
                      <div>฿{formatCurrency(pv.gross_amount)}</div>
                      {Number(pv.wht_amount) > 0 && <div className="text-[10px] text-amber-700">WHT -฿{formatCurrency(pv.wht_amount)}</div>}
                    </td>
                    <td className="py-2 px-3 align-middle text-right font-mono tabular-nums font-semibold text-emerald-700">
                      ฿{formatCurrency(pv.net_paid)}
                    </td>
                    <td className="py-2 px-3 align-middle text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          pv.status === 'ยกเลิก' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {pv.status}
                      </span>
                    </td>
                    <td className="py-2 px-3.5 align-middle text-right whitespace-nowrap sticky-col-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintPoTarget({ ...pv, doc_type: 'PV' })}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          พิมพ์ PV
                        </button>
                        {Number(pv.wht_amount) > 0 && pv.status !== 'ยกเลิก' && (
                          <button
                            type="button"
                            onClick={() =>
                              setWhtDoc({
                                ...pv,
                                doc_number: pv.pv_number,
                                doc_date: pv.pv_date,
                                vendor_name: pv.payee_name,
                                vendor_tax_id: pv.payee_tax_id,
                                price_before_vat: pv.gross_amount
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-semibold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            50 ทวิ
                          </button>
                        )}
                        {canWrite && pv.status !== 'ยกเลิก' && (
                          <button
                            type="button"
                            onClick={() => handleVoidPv(pv)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            ยกเลิก
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                pagedRows.map((d) => (
                  <tr key={d.id} className={`hover:bg-emerald-50/35 transition ${bulk.selectedSet.has(d.id) ? 'bg-indigo-50/50' : ''}`}>
                    {(canWrite || canDelete) && (
                      <td className="py-2 px-2.5 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={bulk.selectedSet.has(d.id)}
                          onChange={() => bulk.toggleOne(d.id)}
                          aria-label={`เลือก ${d.doc_number}`}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="py-2 px-3.5 align-middle whitespace-nowrap sticky-col-left">
                      <div className="font-mono font-bold text-slate-900">{d.doc_number}</div>
                      <div className="text-[10px] text-slate-400">{formatThaiDate(d.doc_date)}</div>
                    </td>
                    <td className="py-2 px-3 align-middle max-w-xs">
                      <div className="font-semibold text-slate-900 truncate">{d.vendor_name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{d.subject || d.expense_category || '—'}</div>
                    </td>
                    <td className="py-2 px-3 align-middle text-[11px]">
                      {d.contract_no && <div className="font-semibold text-indigo-700">{d.contract_no}</div>}
                      {d.tax_invoice_no && <div className="text-slate-500 font-mono">INV: {d.tax_invoice_no}</div>}
                      {!d.contract_no && !d.tax_invoice_no && '—'}
                    </td>
                    <td className="py-2 px-3 align-middle text-right font-mono tabular-nums font-bold">
                      <div>฿{formatCurrency(d.grand_total)}</div>
                      {Number(d.wht_amount) > 0 && (
                        <div className="text-[10px] text-amber-700">WHT -฿{formatCurrency(d.wht_amount)}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 align-middle text-right font-mono tabular-nums">
                      <div className="font-semibold text-slate-800">฿{formatCurrency(d.net_payable)}</div>
                      {Number(d.balance_due) > 0 && !['PR', 'PO', 'WO'].includes(d.doc_type) && (
                        <div className="text-[10px] font-bold text-rose-600">ค้าง ฿{formatCurrency(d.balance_due)}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 align-middle text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          d.status === 'ชำระแล้ว' || d.status === 'รับของ/ตั้งหนี้แล้ว' || d.status === 'รับครบแล้ว' || d.status === 'อนุมัติแล้ว' || d.status === 'อนุมัติสั่งซื้อ' || d.status === 'ดำเนินการแล้ว'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : d.status === 'ยกเลิก' || d.status === 'ส่งกลับแก้ไข'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {d.status}
                      </span>
                      {['PO', 'WO'].includes(d.doc_type) && Number(d.po_ordered_qty) > 0 && (
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          รับแล้ว {d.po_received_qty || 0}/{d.po_ordered_qty}
                        </div>
                      )}
                    </td>
                    <td className={`py-2 px-3.5 align-middle text-right whitespace-nowrap sticky-col-right ${moreMenuId === d.id ? 'z-30!' : ''}`}>
                      <div className="inline-flex items-center gap-1.5">
                        {canWrite && ['PR', 'PO', 'WO'].includes(d.doc_type) && ['ร่าง', 'ส่งกลับแก้ไข'].includes(d.status) && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/purchase/documents/${d.id}/request-approval`, { method: 'POST' });
                                notify?.(`ส่ง ${d.doc_number} เข้าคิวอนุมัติออนไลน์แล้ว`);
                                notifyCentralUpdate('SALE_DOCS');
                                loadDocs();
                              } catch (err) {
                                notify?.(err.message, 'error');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-semibold cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            ส่งอนุมัติ
                          </button>
                        )}
                        {canApprove && ['PR', 'PO', 'WO'].includes(d.doc_type) && ['ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข'].includes(d.status) && (
                          <button
                            type="button"
                            onClick={() => handleInlineApprove(d)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            อนุมัติ
                          </button>
                        )}
                        {canWrite && d.doc_type === 'PR' && d.status !== 'ยกเลิก' && d.status !== 'ดำเนินการแล้ว' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConvertPr(d, 'PO')}
                              className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                            >
                              ออก PO
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConvertPr(d, 'WO')}
                              className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-semibold cursor-pointer"
                            >
                              ออก WO
                            </button>
                          </>
                        )}
                        {canWrite && ['PO', 'WO'].includes(d.doc_type) && !['ยกเลิก', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว'].includes(d.status) && (
                          <button
                            type="button"
                            disabled={!isOrderApproved(d)}
                            onClick={() => setGrPoTarget(d)}
                            title={isOrderApproved(d) ? 'ตรวจรับสินค้า / งานจ้าง (GR)' : 'ต้องอนุมัติ PO/WO ก่อนจึงจะตรวจรับ (GR) ได้'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-semibold cursor-pointer"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            ตรวจรับ
                          </button>
                        )}
                        {canWrite && ['PO', 'WO'].includes(d.doc_type) && !['ยกเลิก', 'รับบางส่วน', 'รับครบแล้ว', 'รับของ/ตั้งหนี้แล้ว'].includes(d.status) && (
                          <button
                            type="button"
                            disabled={!isOrderApproved(d) || saving}
                            onClick={() => handleConvertPoToExp(d)}
                            title={isOrderApproved(d) ? 'แปลงเป็นบิลค่าใช้จ่าย (EXP)' : 'ต้องอนุมัติ PO/WO ก่อนจึงจะแปลงเป็นบิล (EXP) ได้'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-35 disabled:cursor-not-allowed text-[11px] font-semibold cursor-pointer"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            ลงบิล
                          </button>
                        )}
                        {canWrite && !['PR', 'PO', 'WO'].includes(d.doc_type) && d.status !== 'ยกเลิก' && Number(d.balance_due) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(d);
                              setPayForm({
                                payment_date: new Date().toISOString().slice(0, 10),
                                amount: String(d.balance_due),
                                payment_method: 'โอนเข้าบัญชีเจ้าหนี้',
                                payment_ref: '',
                                bank_name: '',
                                bank_account_id: '',
                                source_bank: '',
                                source_account_no: '',
                                payee_bank_name: '',
                                payee_bank_account_no: '',
                                payee_bank_account_name: d.vendor_name || '',
                                transfer_ref: '',
                                card_brand: '',
                                card_last4: '',
                                card_auth_code: '',
                                card_terminal: '',
                                check_no: '',
                                check_bank: '',
                                check_branch: '',
                                check_date: new Date().toISOString().slice(0, 10),
                                check_payee: d.vendor_name || '',
                                check_account_no: '',
                                check_ac_payee: true,
                                cash_receiver: d.vendor_name || ''
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            จ่ายเงิน
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintPoTarget(d)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          พิมพ์
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setMoreMenuId(moreMenuId === d.id ? null : d.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                            จัดการ
                          </button>
                          {moreMenuId === d.id && (
                            <div className="absolute right-0 mt-1 w-48 bg-white rounded-xl border border-slate-200 shadow-xl z-40 py-1 text-left">
                              {canWrite && d.status !== 'ยกเลิก' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMoreMenuId(null);
                                    handleEdit(d);
                                  }}
                                  className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" /> แก้ไขเอกสาร
                                </button>
                              )}
                              {Number(d.wht_amount) > 0 && d.status !== 'ยกเลิก' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMoreMenuId(null);
                                    setWhtDoc(d);
                                  }}
                                  className="w-full px-3 py-1.5 text-xs text-amber-700 hover:bg-amber-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5" /> พิมพ์ 50 ทวิ
                                </button>
                              )}
                              {d.attachment_path && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMoreMenuId(null);
                                    openWithTicket(`/api/files?path=${encodeURIComponent(d.attachment_path)}`);
                                  }}
                                  className="w-full px-3 py-1.5 text-xs text-indigo-700 hover:bg-indigo-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" /> ดูไฟล์บิลแนบ
                                </button>
                              )}
                              {canWrite && d.status !== 'ยกเลิก' && d.status !== 'ร่าง' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMoreMenuId(null);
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
                                    setMoreMenuId(null);
                                    handleDeleteDoc(d);
                                  }}
                                  className="w-full px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> ลบเอกสาร
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar totalItems={activeRowCount} currentPage={page} pageSize={pageSize} onPageChange={setPage} autoFit compact />
      </div>

      {pvModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ออกใบสำคัญจ่าย (PV — จ่ายหลายบิล)">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-xl animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-emerald-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900">ออกใบสำคัญจ่าย (PV) — รวมจ่ายเจ้าหนี้หลายบิล + 50 ทวิ</h3>
                <p className="text-[11px] text-slate-500">เลือกบิลค่าใช้จ่ายค้างจ่ายที่ต้องการตัดยอดในครั้งเดียว ระบบจะลงบัญชีคู่และออกเลข 50 ทวิให้อัตโนมัติ</p>
              </div>
              <button type="button" onClick={() => setPvModal(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMultiBillPv} className="p-5 space-y-4 text-xs flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">วันที่จ่ายเงิน *</label>
                  <ThaiDateInput
                    value={pvModal.pv_date}
                    onChange={(e) => setPvModal({ ...pvModal, pv_date: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ช่องทางชำระเงิน *</label>
                  <select
                    value={pvModal.payment_method}
                    onChange={(e) => setPvModal({ ...pvModal, payment_method: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>{method.label}</option>
                    ))}
                  </select>
                </div>
                {pvModal.payment_method === 'เงินสด' && (
                  <div>
                    <label className="block font-semibold mb-1">ผู้รับเงิน/ผู้จ่ายเงิน</label>
                    <input type="text" value={pvModal.payment_details.cash_receiver} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, cash_receiver: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" />
                  </div>
                )}
                {pvModal.payment_method !== 'เงินสด' && (
                  <div>
                    <label className="block font-semibold mb-1">
                      {pvModal.payment_method === 'โอนเข้าบัญชีเจ้าหนี้'
                        ? 'เลขอ้างอิง / สลิปโอน *'
                        : pvModal.payment_method === 'บัตรเครดิต'
                        ? 'เลขอนุมัติบัตร *'
                        : 'เลขที่เช็ค *'}
                    </label>
                    <input
                      type="text"
                      value={
                        pvModal.payment_method === 'โอนเข้าบัญชีเจ้าหนี้'
                          ? pvModal.payment_details.transfer_ref
                          : pvModal.payment_method === 'บัตรเครดิต'
                          ? pvModal.payment_details.card_auth_code
                          : pvModal.payment_details.check_no
                      }
                      onChange={(e) => {
                        if (pvModal.payment_method === 'โอนเข้าบัญชีเจ้าหนี้') setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, transfer_ref: e.target.value } });
                        else if (pvModal.payment_method === 'บัตรเครดิต') setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, card_auth_code: e.target.value } });
                        else setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_no: e.target.value } });
                      }}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-300"
                      required={pvModal.payment_method !== 'เงินสด'}
                    />
                  </div>
                )}
              </div>
              {pvModal.payment_method === 'โอนเข้าบัญชีเจ้าหนี้' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <label className="block font-semibold mb-1">บัญชีธนาคารผู้จ่าย *</label>
                    <select value={pvModal.bankAccountId} onChange={(e) => {
                      const account = bankAccounts.find((b) => String(b.id) === e.target.value);
                      setPvModal({ ...pvModal, bankAccountId: e.target.value, payment_details: { ...pvModal.payment_details, source_bank: account ? `${account.bank_name}${account.branch ? ` สาขา${account.branch}` : ''}` : '', source_account_no: account?.account_no || '' } });
                    }} className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white" required>
                      <option value="">เลือกบัญชีธนาคาร</option>
                      {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.bank_name} — {b.account_no}</option>)}
                    </select>
                  </div>
                  <div>
                    <EditableSelect
                      groupKey="bank_names"
                      label="ธนาคารปลายทาง"
                      labelClassName="block font-semibold"
                      value={pvModal.payment_details.payee_bank_name}
                      onChange={(val) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, payee_bank_name: val } })}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                      notify={notify}
                    />
                  </div>
                  <div><label className="block font-semibold mb-1">เลขบัญชีปลายทาง</label><input type="text" value={pvModal.payment_details.payee_bank_account_no} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, payee_bank_account_no: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" /></div>
                  <div><label className="block font-semibold mb-1">ชื่อเจ้าของบัญชีปลายทาง</label><input type="text" value={pvModal.payment_details.payee_bank_account_name} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, payee_bank_account_name: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" /></div>
                </div>
              )}
              {pvModal.payment_method === 'บัตรเครดิต' && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div><label className="block font-semibold mb-1">ประเภท/ธนาคารบัตร</label><input type="text" value={pvModal.payment_details.card_brand} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, card_brand: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" /></div>
                  <div><label className="block font-semibold mb-1">4 หลักท้ายบัตร *</label><input type="text" maxLength={4} inputMode="numeric" value={pvModal.payment_details.card_last4} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, card_last4: e.target.value.replace(/\D/g, '').slice(0, 4) } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">เลขอนุมัติบัตร *</label><input type="text" value={pvModal.payment_details.card_auth_code} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, card_auth_code: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">Terminal</label><input type="text" value={pvModal.payment_details.card_terminal} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, card_terminal: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" /></div>
                </div>
              )}
              {pvModal.payment_method === 'เช็คสั่งจ่าย' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <div><label className="block font-semibold mb-1">เลขที่เช็ค *</label><input type="text" value={pvModal.payment_details.check_no} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_no: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">ธนาคาร *</label><input type="text" value={pvModal.payment_details.check_bank} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_bank: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">สาขา</label><input type="text" value={pvModal.payment_details.check_branch} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_branch: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" /></div>
                  <div><label className="block font-semibold mb-1">วันที่ลงเช็ค *</label><ThaiDateInput value={pvModal.payment_details.check_date} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_date: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">ผู้รับเงิน *</label><input type="text" value={pvModal.payment_details.check_payee} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_payee: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">เลขบัญชีเช็ค</label><input type="text" value={pvModal.payment_details.check_account_no} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_account_no: e.target.value } })} className="w-full px-3 py-1.5 rounded-xl border border-slate-300" /></div>
                  <label className="lg:col-span-2 flex items-center gap-2 self-end pb-2"><input type="checkbox" checked={pvModal.payment_details.check_ac_payee} onChange={(e) => setPvModal({ ...pvModal, payment_details: { ...pvModal.payment_details, check_ac_payee: e.target.checked } })} /><span>A/C Payee Only</span></label>
                  <button type="button" onClick={() => {
                    const total = Object.entries(pvModal.selected).reduce((sum,[,v]) => sum + (v.checked ? Number(v.amount) || 0 : 0),0);
                    handlePrintCheque({ payee: pvModal.payment_details.check_payee, amount: total, chequeDate: pvModal.payment_details.check_date, chequeNo: pvModal.payment_details.check_no, chequeBank: pvModal.payment_details.check_bank, chequeBranch: pvModal.payment_details.check_branch, acPayee: pvModal.payment_details.check_ac_payee });
                  }} className="btn-secondary lg:col-span-4 justify-center"><Printer className="w-3.5 h-3.5" /> พิมพ์แบบฟอร์มเช็ค</button>
                </div>
              )}
              <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="py-2 px-3 w-10">เลือก</th>
                      <th className="py-2 px-3">เลขที่บิล / ผู้ขาย</th>
                      <th className="py-2 px-3 text-right w-28">ยอดค้าง</th>
                      <th className="py-2 px-3 text-right w-32">ยอดตัดชำระ</th>
                      <th className="py-2 px-3 text-right w-28">หัก ณ ที่จ่ายเพิ่ม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pvModal.unpaidBills.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">ไม่มีบิลเจ้าหนี้ค้างจ่าย</td>
                      </tr>
                    ) : (
                      pvModal.unpaidBills.map((b) => {
                        const sel = pvModal.selected[b.id] || { checked: false, amount: String(b.balance_due), wht: '0' };
                        return (
                          <tr key={b.id}>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(sel.checked)}
                                onChange={(e) =>
                                  setPvModal({
                                    ...pvModal,
                                    selected: {
                                      ...pvModal.selected,
                                      [b.id]: { ...sel, checked: e.target.checked }
                                    }
                                  })
                                }
                              />
                            </td>
                            <td className="py-2 px-3">
                              <div className="font-mono font-bold">{b.doc_number}</div>
                              <div className="text-[11px] text-slate-500">{b.vendor_name}</div>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600">฿{formatCurrency(b.balance_due)}</td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                step="0.01"
                                value={sel.amount}
                                disabled={!sel.checked}
                                onChange={(e) =>
                                  setPvModal({
                                    ...pvModal,
                                    selected: { ...pvModal.selected, [b.id]: { ...sel, amount: e.target.value } }
                                  })
                                }
                                className="w-28 px-2 py-1 text-right font-mono tabular-nums rounded-lg border border-slate-300 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                step="0.01"
                                value={sel.wht}
                                disabled={!sel.checked}
                                onChange={(e) =>
                                  setPvModal({
                                    ...pvModal,
                                    selected: { ...pvModal.selected, [b.id]: { ...sel, wht: e.target.value } }
                                  })
                                }
                                className="w-24 px-2 py-1 text-right font-mono tabular-nums rounded-lg border border-slate-300 disabled:bg-slate-50"
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="sticky bottom-0 z-10 -mx-5 -mb-5 px-5 py-3 bg-white/95 backdrop-blur-xs border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setPvModal(null)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" disabled={saving} className="btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">บันทึกออกใบสำคัญจ่าย (PV)</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {formModal && (
        <PurchaseFormModal
          doc={formModal.doc}
          defaultDocType={formModal.defaultDocType}
          onClose={() => setFormModal(null)}
          onSaved={() => {
            setFormModal(null);
            loadDocs();
          }}
          notify={notify}
        />
      )}

      {whtDoc && <Wht50TawiPrintModal doc={whtDoc} onClose={() => setWhtDoc(null)} notify={notify} />}

      {grPoTarget && (
        <GoodsReceiptModal
          initialPo={grPoTarget}
          onClose={() => setGrPoTarget(null)}
          onSaved={() => {
            setGrPoTarget(null);
            loadDocs();
          }}
          notify={notify}
        />
      )}

      {printPoTarget && (
        <PurchaseGrPrintModal mode={printPoTarget.doc_type || 'PO'} doc={printPoTarget} onClose={() => setPrintPoTarget(null)} notify={notify} />
      )}

      {payTarget && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="บันทึกจ่ายชำระเจ้าหนี้">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-emerald-50/70">
              <h3 className="text-sm font-bold text-slate-900">จ่ายชำระ — {payTarget.doc_number}</h3>
              <button type="button" onClick={() => setPayTarget(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmPay} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">วันที่จ่ายเงิน *</label>
                <ThaiDateInput
                  value={payForm.payment_date}
                  onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">จำนวนเงินจ่าย (บาท) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="w-full px-3 py-2 font-mono font-bold rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">ช่องทางจ่ายเงิน *</label>
                <select
                  value={payForm.payment_method}
                  onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method.value} value={method.value}>{method.label}</option>
                  ))}
                </select>
              </div>
              {payForm.payment_method === 'เงินสด' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">ผู้รับเงิน/ผู้จ่ายเงิน</label>
                    <input type="text" value={payForm.cash_receiver} onChange={(e) => setPayForm({ ...payForm, cash_receiver: e.target.value })} placeholder="ชื่อผู้รับเงินสด" className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">เลขอ้างอิงใบรับเงิน (ถ้ามี)</label>
                    <input type="text" value={payForm.payment_ref} onChange={(e) => setPayForm({ ...payForm, payment_ref: e.target.value })} placeholder="เลขใบรับเงิน" className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                </div>
              )}
              {payForm.payment_method === 'โอนเข้าบัญชีเจ้าหนี้' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">บัญชีธนาคารผู้จ่าย *</label>
                    <select
                      value={payForm.bank_account_id}
                      onChange={(e) => {
                        const account = bankAccounts.find((b) => String(b.id) === e.target.value);
                        setPayForm({
                          ...payForm,
                          bank_account_id: e.target.value,
                          source_bank: account ? `${account.bank_name}${account.branch ? ` สาขา${account.branch}` : ''}` : '',
                          source_account_no: account?.account_no || ''
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="">เลือกบัญชีธนาคาร</option>
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>{b.bank_name} — {b.account_no}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">เลขอ้างอิง / สลิปโอน *</label>
                    <input type="text" value={payForm.transfer_ref} onChange={(e) => setPayForm({ ...payForm, transfer_ref: e.target.value })} placeholder="เลขที่สลิปหรือเลขอ้างอิงธนาคาร" className="w-full px-3 py-2 rounded-xl border border-slate-300" required />
                  </div>
                  <div>
                    <EditableSelect
                      groupKey="bank_names"
                      label="ธนาคารปลายทาง"
                      labelClassName="block font-semibold"
                      value={payForm.payee_bank_name}
                      onChange={(val) => setPayForm({ ...payForm, payee_bank_name: val })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      notify={notify}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">เลขบัญชีปลายทาง</label>
                    <input type="text" value={payForm.payee_bank_account_no} onChange={(e) => setPayForm({ ...payForm, payee_bank_account_no: e.target.value })} placeholder="เลขที่บัญชีเจ้าหนี้" className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">ชื่อเจ้าของบัญชีปลายทาง</label>
                    <input type="text" value={payForm.payee_bank_account_name} onChange={(e) => setPayForm({ ...payForm, payee_bank_account_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                </div>
              )}
              {payForm.payment_method === 'บัตรเครดิต' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">ประเภท/ธนาคารบัตร</label>
                    <input type="text" value={payForm.card_brand} onChange={(e) => setPayForm({ ...payForm, card_brand: e.target.value })} placeholder="Visa / Mastercard" className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">4 หลักท้ายบัตร *</label>
                    <input type="text" maxLength={4} inputMode="numeric" value={payForm.card_last4} onChange={(e) => setPayForm({ ...payForm, card_last4: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="1234" className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300" required />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">เลขอนุมัติบัตร *</label>
                    <input type="text" value={payForm.card_auth_code} onChange={(e) => setPayForm({ ...payForm, card_auth_code: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" required />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">รหัสเครื่อง / Terminal</label>
                    <input type="text" value={payForm.card_terminal} onChange={(e) => setPayForm({ ...payForm, card_terminal: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                </div>
              )}
              {payForm.payment_method === 'เช็คสั่งจ่าย' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="block font-semibold mb-1">เลขที่เช็ค *</label><input type="text" value={payForm.check_no} onChange={(e) => setPayForm({ ...payForm, check_no: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" required /></div>
                  <div>
                    <EditableSelect
                      groupKey="bank_names"
                      label="ธนาคาร"
                      required
                      labelClassName="block font-semibold"
                      value={payForm.check_bank}
                      onChange={(val) => setPayForm({ ...payForm, check_bank: val })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      notify={notify}
                    />
                  </div>
                  <div><label className="block font-semibold mb-1">สาขา</label><input type="text" value={payForm.check_branch} onChange={(e) => setPayForm({ ...payForm, check_branch: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" /></div>
                  <div><label className="block font-semibold mb-1">วันที่ลงเช็ค *</label><ThaiDateInput value={payForm.check_date} onChange={(e) => setPayForm({ ...payForm, check_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">ผู้รับเงิน *</label><input type="text" value={payForm.check_payee} onChange={(e) => setPayForm({ ...payForm, check_payee: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" required /></div>
                  <div><label className="block font-semibold mb-1">เลขบัญชีเช็ค (ถ้ามี)</label><input type="text" value={payForm.check_account_no} onChange={(e) => setPayForm({ ...payForm, check_account_no: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" /></div>
                  <label className="sm:col-span-2 flex items-center gap-2">
                    <input type="checkbox" checked={payForm.check_ac_payee} onChange={(e) => setPayForm({ ...payForm, check_ac_payee: e.target.checked })} />
                    <span>ขีดคร่อมและระบุเฉพาะบัญชี (A/C Payee Only)</span>
                  </label>
                  <button type="button" onClick={() => handlePrintCheque({ payee: payForm.check_payee, amount: Number(payForm.amount) || 0, chequeDate: payForm.check_date, chequeNo: payForm.check_no, chequeBank: payForm.check_bank, chequeBranch: payForm.check_branch, acPayee: payForm.check_ac_payee })} className="btn-secondary sm:col-span-2 justify-center">
                    <Printer className="w-3.5 h-3.5" /> พิมพ์แบบฟอร์มเช็ค
                  </button>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayTarget(null)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" disabled={saving} className="btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">บันทึกจ่ายเงิน</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {voidTarget && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ยกเลิกเอกสาร">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
              <h3 className="text-sm font-bold text-rose-900">ยกเลิก {voidTarget.doc_number}</h3>
              <button type="button" onClick={() => setVoidTarget(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmVoid} className="p-5 space-y-3 text-xs">
              <textarea
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="ระบุเหตุผลการยกเลิก..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
                required
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setVoidTarget(null)} className="btn-secondary">ปิด</button>
                <button type="submit" disabled={saving} className="btn-soft-rose disabled:opacity-50">ยืนยันยกเลิก</button>
              </div>
            </form>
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
