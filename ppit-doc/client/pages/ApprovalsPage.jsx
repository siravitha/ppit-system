import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  KeyRound,
  FileText,
  Eye,
  Clock,
  ShieldCheck,
  RefreshCw,
  Send,
  Sparkles,
  CreditCard,
  Wifi,
  Fingerprint,
  ShoppingCart
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { detectPasskeyCapabilities, verifyPasskeyStepUp } from '../../../client/src/utils/passkey';
import { checkCardAgentStatus, readThaiIdFromAgent } from '../../../client/src/utils/authCards';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import { fetchCentralEmployees, subscribeCentralUpdate } from '../../../client/src/utils/centralData';
import BulkActionBar, { useBulkSelection, runBulkActions } from '../../../client/src/components/BulkActionBar';

export default function ApprovalsPage({ currentUser, initialDocId = null, onPreviewFile, onUpdated, notify }) {
  const canViewCost = hasPerm(currentUser, 'view_cost_margin');
  const [approvalTab, setApprovalTab] = useState('outgoing'); // 'outgoing' | 'qt' | 'po'
  const [items, setItems] = useState([]);
  const [qtItems, setQtItems] = useState([]);
  const [poItems, setPoItems] = useState([]);
  const [unifiedCounts, setUnifiedCounts] = useState({ outgoing: 0, quotations: 0, purchase_orders: 0, total: 0 });
  const [approvers, setApprovers] = useState([]);
  const [selectedId, setSelectedId] = useState(initialDocId ? Number(initialDocId) : null);
  const [selectedApproverId, setSelectedApproverId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Approval PIN & Multi-Factor Auth state
  const [hasPin, setHasPin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [requireMfaPolicy, setRequireMfaPolicy] = useState('optional');
  const [registeredCards, setRegisteredCards] = useState([]);
  const [authMode, setAuthMode] = useState('pin'); // 'pin' | 'nfc' | 'thai_id' | 'passkey'
  const [cardUidInput, setCardUidInput] = useState('');
  const [cardMaskedLabel, setCardMaskedLabel] = useState('');
  const [readingThaiId, setReadingThaiId] = useState(false);
  const [passkeyReady, setPasskeyReady] = useState(false);
  const [stepUpProof, setStepUpProof] = useState(null);
  const [passkeyStepBusy, setPasskeyStepBusy] = useState(false);
  const [agentOnline, setAgentOnline] = useState(false);

  // Reject reason modal
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [aiSumBusy, setAiSumBusy] = useState(false);
  const [fullBodyOpen, setFullBodyOpen] = useState(false);
  const [queuePage, setQueuePage] = useState(1);
  const queueWrapRef = useRef(null);
  const queuePageSize = useAutoFitPageSize(queueWrapRef, {
    rowHeight: 82,
    headerHeight: 0,
    buffer: 8,
    minRows: 3,
    watch: items.length
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [pendingRes, unifiedRes, empRes, pinRes, cardsRes, pkStatus, pkCaps, agentSt] = await Promise.all([
        apiRequest('/api/approvals/pending'),
        apiRequest('/api/approvals/unified').catch(() => ({ outgoing: [], quotations: [], purchase_orders: [], counts: {} })),
        apiRequest('/api/employees?active=1'),
        apiRequest('/api/auth/approval-pin'),
        apiRequest('/api/auth/cards').catch(() => ({ data: [], requireMfaPolicy: 'optional' })),
        fetch('/api/auth/passkeys/status').then((r) => r.json()).catch(() => ({ supported: false })),
        detectPasskeyCapabilities().catch(() => ({ supported: false })),
        checkCardAgentStatus(1000).catch(() => ({ running: false }))
      ]);
      const list = pendingRes.data || [];
      setItems(list);
      setQtItems(unifiedRes.quotations || []);
      setPoItems(unifiedRes.purchase_orders || []);
      setUnifiedCounts(unifiedRes.counts || { outgoing: list.length, quotations: 0, purchase_orders: 0, total: list.length });
      const appList = (empRes.data || []).filter((e) => e.is_approver);
      setApprovers(appList);
      setHasPin(Boolean(pinRes.hasPin));
      setRegisteredCards((cardsRes.data || []).filter((c) => c.is_active));
      const policy = cardsRes.requireMfaPolicy || 'optional';
      setRequireMfaPolicy(policy);
      const canPk = Boolean(pkStatus?.supported && pkCaps?.supported);
      setPasskeyReady(canPk);
      setAgentOnline(Boolean(agentSt?.running));
      if (policy === 'card_or_passkey' && authMode === 'pin') {
        setAuthMode(canPk ? 'passkey' : 'nfc');
      }

      if (initialDocId && list.some((d) => d.id === Number(initialDocId))) {
        setSelectedId(Number(initialDocId));
      } else if (list.length > 0 && (!selectedId || !list.some((d) => d.id === selectedId))) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    const unsubEmp = subscribeCentralUpdate('EMPLOYEES', () => {
      fetchCentralEmployees({ activeOnly: true, force: true })
        .then((list) => setApprovers(list.filter((e) => e.is_approver)))
        .catch(() => {});
    });
    const unsubSale = subscribeCentralUpdate('SALE_DOCS', loadAll);
    return () => {
      unsubEmp();
      unsubSale();
    };
  }, [initialDocId]);

  const activeQueueList = approvalTab === 'qt' ? qtItems : approvalTab === 'po' ? poItems : items;
  const current = activeQueueList.find((d) => d.id === selectedId) || activeQueueList[0] || null;
  const bulk = useBulkSelection(activeQueueList);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    bulk.clear();
  }, [approvalTab]);

  useEffect(() => {
    if (!current) return;
    setAiSummary('');
    if (current.approver_employee_id || current.approver_id) {
      setSelectedApproverId(String(current.approver_employee_id || current.approver_id));
    } else if (approvers.length > 0) {
      const selfApp = approvers.find((a) => a.user_id === currentUser?.id);
      setSelectedApproverId(String((selfApp || approvers[0]).id));
    }
  }, [current?.id, approvalTab, approvers.length]);

  async function handleReadThaiIdForApprove() {
    setReadingThaiId(true);
    try {
      const info = await readThaiIdFromAgent();
      setCardUidInput(info.cid);
      setCardMaskedLabel(`••••${info.last4}`);
      setAgentOnline(true);
      notify(`อ่านบัตรประชาชนลงท้าย ${info.last4} เรียบร้อยแล้ว`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setReadingThaiId(false);
    }
  }

  async function handleVerifyPasskeyStepUp() {
    setPasskeyStepBusy(true);
    try {
      const res = await verifyPasskeyStepUp();
      setStepUpProof(res);
      notify('ยืนยันตัวตนด้วย Passkey สำเร็จ (พร้อมลงนามอนุมัติ)');
    } catch (err) {
      if (!err.cancelled) notify(err.message, 'error');
    } finally {
      setPasskeyStepBusy(false);
    }
  }

  async function handleApprove() {
    if (!current) return;
    if (authMode === 'pin') {
      if (requireMfaPolicy === 'card_or_passkey') {
        notify('นโยบายระบบกำหนดให้ต้องยืนยันด้วยบัตร NFC, บัตรประชาชน หรือ Passkey ก่อนลงนาม', 'error');
        return;
      }
      if (hasPin && !/^\d{6}$/.test(pinInput.trim())) {
        notify('กรุณากรอกรหัส PIN ยืนยันการลงนาม 6 หลัก', 'error');
        return;
      }
    } else if (authMode === 'nfc' || authMode === 'thai_id') {
      if (!cardUidInput.trim()) {
        notify(authMode === 'nfc' ? 'กรุณาแตะบัตร NFC ก่อนลงนาม' : 'กรุณากดอ่านบัตรประชาชนก่อนลงนาม', 'error');
        return;
      }
      if (!/^\d{6}$/.test(pinInput.trim())) {
        notify('กรุณากรอกรหัส PIN 6 หลักคู่กับบัตร', 'error');
        return;
      }
    } else if (authMode === 'passkey' && !stepUpProof?.stepUpToken) {
      notify('กรุณากดปุ่ม "ยืนยันด้วย Passkey" ก่อนลงนามอนุมัติ', 'error');
      return;
    }

    setBusy(true);
    try {
      const body = {
        approver_employee_id: selectedApproverId ? parseInt(selectedApproverId, 10) : current.approver_employee_id,
        approver_id: selectedApproverId ? parseInt(selectedApproverId, 10) : current.approver_id
      };
      if (authMode === 'passkey' && stepUpProof?.stepUpToken) {
        body.step_up_token = stepUpProof.stepUpToken;
      } else if (authMode === 'nfc' || authMode === 'thai_id') {
        body.card_type = authMode;
        body.card_uid = cardUidInput.trim();
        body.pin = pinInput.trim();
      } else if (pinInput.trim()) {
        body.pin = pinInput.trim();
      }

      if (approvalTab === 'qt') {
        await apiRequest(`/api/sale/documents/${current.id}/approve`, { method: 'POST', body });
        notify(`อนุมัติใบเสนอราคา ${current.doc_number} เรียบร้อยแล้ว`);
      } else if (approvalTab === 'po') {
        const res = await apiRequest(`/api/purchase/documents/${current.id}/approve`, { method: 'POST', body });
        notify(`อนุมัติใบสั่งซื้อ ${current.doc_number} เรียบร้อยแล้ว (${res.auth_method || 'OK'})`);
      } else {
        const res = await apiRequest(`/api/outgoing/${current.id}/approve`, { method: 'POST', body });
        notify(
          `อนุมัติและลงนามดิจิทัล ${current.doc_number} สำเร็จ (${res.auth_method || 'OK'} • รหัสตรวจสอบ: ${res.verify_code})`
        );
      }
      setPinInput('');
      setCardUidInput('');
      setCardMaskedLabel('');
      setStepUpProof(null);
      await loadAll();
      onUpdated?.();
    } catch (err) {
      if (err.message?.includes('หมดอายุ')) setStepUpProof(null);
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(e) {
    e.preventDefault();
    if (!current || !rejectReason.trim()) return;
    setBusy(true);
    try {
      const rejectUrl =
        approvalTab === 'qt'
          ? `/api/sale/documents/${current.id}/reject-approval`
          : approvalTab === 'po'
          ? `/api/purchase/documents/${current.id}/reject-approval`
          : `/api/outgoing/${current.id}/reject`;
      await apiRequest(rejectUrl, {
        method: 'POST',
        body: { reason: rejectReason.trim() }
      });
      notify(`ส่งกลับแก้ไข ${current.doc_number} เรียบร้อยแล้ว`);
      setRejectOpen(false);
      setRejectReason('');
      await loadAll();
      onUpdated?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePin(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/auth/approval-pin', {
        method: 'PUT',
        body: { pin: newPin.trim() }
      });
      setHasPin(res.hasPin);
      setNewPin('');
      setPinModalOpen(false);
      notify(res.hasPin ? 'ตั้งค่ารหัส PIN ยืนยันลงนาม (6 หลัก) เรียบร้อยแล้ว' : 'ปิดการใช้ PIN ยืนยันลงนามแล้ว');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const pendingOnly = items.filter((i) => i.approval_status === 'รออนุมัติ');
  const queueTotalPages = Math.max(1, Math.ceil(activeQueueList.length / queuePageSize));
  const safeQueuePage = Math.min(Math.max(1, queuePage), queueTotalPages);
  const pagedQueue = activeQueueList.slice((safeQueuePage - 1) * queuePageSize, safeQueuePage * queuePageSize);

  return (
    <div className="page-fit-hd">
      {/* Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">อนุมัติออนไลน์ (Mobile Approval)</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            ตรวจสอบรายละเอียดเอกสารออก ใบเสนอราคา (QT) และใบสั่งซื้อ (PO) พร้อมลงนามอนุมัติดิจิทัล ({unifiedCounts.total || pendingOnly.length} รายการรออนุมัติ)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
            {[
              { id: 'outgoing', label: `หนังสือออก (${items.length})` },
              { id: 'qt', label: `ใบเสนอราคา QT (${qtItems.length})` },
              { id: 'po', label: `ใบสั่งซื้อ PO (${poItems.length})` }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setApprovalTab(t.id);
                  setQueuePage(1);
                  setSelectedId(null);
                }}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  approvalTab === t.id ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPinModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer ${
              hasPin
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            {hasPin ? 'เปิดใช้ PIN ลงนามแล้ว (แก้ไข)' : 'ตั้งค่า PIN ลงนาม 6 หลัก'}
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="btn-secondary py-1.5! min-h-8!"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            รีเฟรช
          </button>
        </div>
      </div>

      {loading && activeQueueList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          กำลังโหลดรายการรออนุมัติ...
        </div>
      ) : activeQueueList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <div className="text-base font-bold text-slate-800">ไม่มีเอกสารค้างรออนุมัติในหมวดนี้</div>
          <p className="text-xs text-slate-500">
            {approvalTab === 'qt'
              ? 'ไม่มีใบเสนอราคา (QT) ที่รออนุมัติ'
              : approvalTab === 'po'
              ? 'ไม่มีใบสั่งซื้อ (PO) ที่รออนุมัติ'
              : 'เอกสารออกทั้งหมดได้รับการอนุมัติเรียบร้อยแล้ว'}
          </p>
        </div>
      ) : (
        <div className="md:flex-1 md:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Pending Queue List (Auto-Fit Paginated) */}
          <div className="lg:col-span-4 card-fit-hd">
            {bulk.count > 0 && (
              <div className="p-2 border-b border-slate-200 bg-white">
                <BulkActionBar
                  count={bulk.count}
                  totalFiltered={activeQueueList.length}
                  onSelectAllFiltered={bulk.selectAll}
                  onClear={bulk.clear}
                >
                  <button
                    type="button"
                    disabled={bulkBusy || busy}
                    onClick={async () => {
                      const targets = activeQueueList.filter((it) => bulk.selectedSet.has(it.id));
                      if (!targets.length) return;
                      if (authMode === 'pin' && requireMfaPolicy === 'card_or_passkey') {
                        return notify('นโยบายระบบกำหนดให้ต้องยืนยันด้วยบัตร NFC, บัตรประชาชน หรือ Passkey ก่อนลงนาม', 'error');
                      }
                      if (!window.confirm(`ยืนยันอนุมัติเอกสารที่เลือก ${targets.length} รายการ ?`)) return;
                      const body = {
                        approver_employee_id: selectedApproverId ? parseInt(selectedApproverId, 10) : undefined
                      };
                      if (authMode === 'passkey' && stepUpProof?.stepUpToken) {
                        body.step_up_token = stepUpProof.stepUpToken;
                      } else if (authMode === 'nfc' || authMode === 'thai_id') {
                        body.card_type = authMode;
                        body.card_uid = cardUidInput.trim();
                        body.pin = pinInput.trim();
                      } else if (pinInput.trim()) {
                        body.pin = pinInput.trim();
                      }
                      setBulkBusy(true);
                      const { okCount, failCount, firstError } = await runBulkActions(targets, (it) => {
                        const url =
                          approvalTab === 'qt'
                            ? `/api/sale/documents/${it.id}/approve`
                            : approvalTab === 'po'
                            ? `/api/purchase/documents/${it.id}/approve`
                            : `/api/outgoing/${it.id}/approve`;
                        return apiRequest(url, { method: 'POST', body });
                      });
                      setBulkBusy(false);
                      if (okCount > 0) {
                        notify(`อนุมัติเอกสารเรียบร้อยแล้ว ${okCount} รายการ`);
                        bulk.clear();
                        await loadAll();
                        onUpdated?.();
                      }
                      if (failCount > 0) notify(`อนุมัติไม่สำเร็จ ${failCount} รายการ: ${firstError}`, 'error');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติที่เลือก ({bulk.count})
                  </button>
                </BulkActionBar>
              </div>
            )}
            <div ref={queueWrapRef} className="flex-1 min-h-0 md:overflow-hidden p-2.5 space-y-2">
              {pagedQueue.map((item) => {
                const active = current?.id === item.id;
                const statusTxt = approvalTab === 'outgoing' ? item.approval_status : item.status;
                const isRejected = statusTxt === 'ส่งกลับแก้ไข';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition cursor-pointer ${
                      bulk.selectedSet.has(item.id)
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : active
                        ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                        <input
                          type="checkbox"
                          checked={bulk.selectedSet.has(item.id)}
                          onChange={() => bulk.toggleOne(item.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`เลือก ${item.doc_number}`}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 cursor-pointer"
                        />
                        {item.doc_number}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                          isRejected
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {statusTxt}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {approvalTab === 'outgoing' ? item.subject : (item.subject || item.customer_name || item.vendor_name)}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate flex justify-between">
                      <span>
                        {approvalTab === 'outgoing'
                          ? `เรียน: ${item.recipient}`
                          : approvalTab === 'qt'
                          ? item.customer_name
                          : item.vendor_name}
                      </span>
                      {approvalTab !== 'outgoing' && (
                        <span className="font-mono font-bold text-slate-800">฿{formatCurrency(item.grand_total || 0)}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <PaginationBar
              totalItems={activeQueueList.length}
              currentPage={safeQueuePage}
              pageSize={queuePageSize}
              onPageChange={setQueuePage}
              autoFit={true}
              compact={true}
            />
          </div>

          {/* Detail & Action Card */}
          {current && (
            <div className="lg:col-span-8 card-fit-hd">
              <div className="shrink-0 px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold">
                    <FileText className="w-3.5 h-3.5" />
                    {current.doc_number}
                  </span>
                  <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> ลงวันที่ {formatThaiDate(current.doc_date)}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate" title={current.subject}>
                  {current.subject || (approvalTab === 'qt' ? `ใบเสนอราคาสำหรับ ${current.customer_name}` : `ใบสั่งซื้อ ${current.vendor_name}`)}
                </h2>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-600">
                  {approvalTab === 'outgoing' ? (
                    <>
                      <div className="truncate"><strong>เรียน:</strong> {current.recipient}</div>
                      <div><strong>ผู้จัดทำ:</strong> {current.creator_name || '-'}</div>
                    </>
                  ) : (
                    <>
                      <div className="truncate">
                        <strong>{approvalTab === 'qt' ? 'ลูกค้า:' : 'ผู้ขาย:'}</strong>{' '}
                        {approvalTab === 'qt' ? current.customer_name : current.vendor_name}
                      </div>
                      <div className="font-mono font-bold text-emerald-700">
                        รวมสุทธิ: ฿{formatCurrency(current.grand_total || 0)}
                      </div>
                      {approvalTab === 'qt' && canViewCost && Number(current.margin_percent) > 0 && (
                        <div className="font-semibold text-indigo-700">กำไร: {Number(current.margin_percent).toFixed(1)}%</div>
                      )}
                    </>
                  )}
                  {(current.ref_contract_no || current.contract_no) && (
                    <div className="truncate">
                      <strong>อ้างอิงสัญญา:</strong> {current.ref_contract_no || current.contract_no}
                    </div>
                  )}
                </div>
                {current.rejection_reason && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 truncate">
                    <strong>เหตุผลที่ส่งกลับแก้ไข:</strong> {current.rejection_reason}
                  </div>
                )}
              </div>

              {/* Body Preview & MFA Section */}
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col justify-between gap-2.5">
                {approvalTab === 'outgoing' ? (
                  <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
                    {current.body_content ? (
                      <div className="relative p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex-1 min-h-14 overflow-hidden">
                        <div className="whitespace-pre-wrap leading-relaxed line-clamp-4 sm:line-clamp-5">
                          {current.body_content}
                        </div>
                        <button
                          type="button"
                          onClick={() => setFullBodyOpen(true)}
                          className="mt-1 text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                        >
                          อ่านเนื้อหาฉบับเต็ม →
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                        ไม่มีข้อความร่างในระบบ — กรุณาเปิดดูไฟล์ PDF แนบด้านล่าง
                      </div>
                    )}

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      {current.file_path && (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewFile?.({
                              filePath: current.file_path,
                              fileName: current.file_name,
                              title: `${current.doc_number} — ${current.subject}`
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          เปิดไฟล์ PDF แนบ ({current.file_name || 'PDF'})
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={aiSumBusy}
                        onClick={async () => {
                          setAiSumBusy(true);
                          try {
                            const r = await apiRequest(`/api/outgoing/${current.id}/ai-summary`, { method: 'POST' });
                            setAiSummary(r.summary || '');
                          } catch (err) {
                            notify?.(err.message, 'error');
                          } finally {
                            setAiSumBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100 cursor-pointer disabled:opacity-60"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${aiSumBusy ? 'animate-spin' : ''}`} />
                        {aiSumBusy ? 'AI กำลังสรุป...' : 'สรุปสาระสำคัญด้วย AI (DGX)'}
                      </button>
                      {aiSummary && (
                        <span className="text-[11px] text-purple-900 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-xl truncate max-w-md" title={aiSummary}>
                          AI: {aiSummary}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                          <th className="py-1.5 px-2.5 w-8 text-center">#</th>
                          <th className="py-1.5 px-2.5">รายการสินค้า / บริการ</th>
                          <th className="py-1.5 px-2 w-16 text-right">จำนวน</th>
                          <th className="py-1.5 px-2 w-24 text-right">ราคา/หน่วย</th>
                          <th className="py-1.5 px-2.5 w-24 text-right">รวมเงิน</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(current.items || []).map((it, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 px-2.5 text-center text-slate-400">{idx + 1}</td>
                            <td className="py-1.5 px-2.5 font-medium text-slate-900">{it.item_name}</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums">{it.qty} {it.unit}</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums">฿{formatCurrency(it.unit_price)}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold">฿{formatCurrency(it.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Approver & Multi-Factor Verification Bar */}
                <div className="shrink-0 space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="text-xs font-semibold text-slate-700 shrink-0">ผู้มีอำนาจลงนาม:</label>
                    <select
                      value={selectedApproverId}
                      onChange={(e) => setSelectedApproverId(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="">-- เลือกผู้อนุมัติ --</option>
                      {approvers.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.full_name} ({a.position || 'ผู้อนุมัติ'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        วิธีตรวจสอบตัวตนก่อนลงนามดิจิทัล
                      </span>
                      {requireMfaPolicy === 'card_or_passkey' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          นโยบายองค์กร: บังคับใช้บัตร NFC / บัตร ปชช. หรือ Passkey
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          บัตรที่ผูกบัญชีไว้: {registeredCards.length} ใบ
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                      {requireMfaPolicy !== 'card_or_passkey' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('pin');
                            setStepUpProof(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer ${
                            authMode === 'pin'
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" /> PIN 6 หลัก
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('nfc');
                          setStepUpProof(null);
                          setCardUidInput('');
                          setCardMaskedLabel('');
                        }}
                        className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer ${
                          authMode === 'nfc'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Wifi className="w-3.5 h-3.5" /> บัตร NFC + PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('thai_id');
                          setStepUpProof(null);
                          setCardUidInput('');
                          setCardMaskedLabel('');
                        }}
                        className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer ${
                          authMode === 'thai_id'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" /> บัตร ปชช. + PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMode('passkey')}
                        className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer ${
                          authMode === 'passkey'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Fingerprint className="w-3.5 h-3.5" /> Passkey / YubiKey NFC
                      </button>
                    </div>

                    {authMode === 'pin' && (
                      hasPin ? (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            PIN ยืนยันการลงนาม (6 หลัก)
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="••••••"
                            className="w-full sm:w-56 px-3 py-2 text-sm rounded-xl border border-indigo-300 bg-white tracking-widest text-center font-bold"
                          />
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          ใช้สิทธิ์บัญชีปัจจุบันในการลงนาม (แนะนำให้ตั้งค่า PIN 6 หลัก หรือผูกบัตร NFC เพื่อเพิ่มความปลอดภัย)
                        </div>
                      )
                    )}

                    {authMode === 'nfc' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            แตะบัตร NFC ของผู้อนุมัติ
                          </label>
                          <input
                            type="password"
                            autoComplete="off"
                            value={cardUidInput}
                            onChange={(e) => setCardUidInput(e.target.value)}
                            placeholder="คลิกแล้วแตะบัตร NFC..."
                            className="w-full px-3 py-2 text-sm rounded-xl border border-indigo-300 bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            รหัส PIN 6 หลัก *
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="••••••"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-indigo-300 bg-white tracking-widest text-center font-bold"
                          />
                        </div>
                      </div>
                    )}

                    {authMode === 'thai_id' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">บัตรประชาชนผู้อนุมัติ</span>
                            <span className={agentOnline ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                              {agentOnline ? 'Agent พร้อม' : 'ยังไม่พบ Agent'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleReadThaiIdForApprove}
                            disabled={readingThaiId}
                            className="w-full py-2 px-3 rounded-xl border border-indigo-300 bg-white text-indigo-800 font-semibold text-xs hover:bg-indigo-50 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            {readingThaiId ? 'กำลังอ่านบัตร...' : cardMaskedLabel ? `อ่านแล้ว (${cardMaskedLabel})` : 'อ่านบัตร ปชช. จากเครื่องอ่าน'}
                          </button>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            รหัส PIN 6 หลัก *
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="••••••"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-indigo-300 bg-white tracking-widest text-center font-bold"
                          />
                        </div>
                      </div>
                    )}

                    {authMode === 'passkey' && (
                      <div className="space-y-2">
                        {!passkeyReady ? (
                          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                            Passkey / YubiKey NFC ต้องเปิดเว็บผ่านชื่อโดเมน HTTPS หรือ localhost จึงจะสแกนได้ (บน IP เปล่าให้ใช้บัตร NFC + PIN หรือ PIN 6 หลักแทน)
                          </div>
                        ) : stepUpProof?.stepUpToken ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                            <span className="font-semibold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              ยืนยันด้วย Passkey ({stepUpProof.label}) สำเร็จ — กดปุ่มอนุมัติสีเขียวด้านล่างได้เลย
                            </span>
                            <button
                              type="button"
                              onClick={() => setStepUpProof(null)}
                              className="text-[11px] underline cursor-pointer"
                            >
                              สแกนใหม่
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={handleVerifyPasskeyStepUp}
                            disabled={passkeyStepBusy}
                            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Fingerprint className="w-4 h-4" />
                            {passkeyStepBusy ? 'กำลังรอการสแกน...' : 'สแกนลายนิ้วมือ / แตะ YubiKey NFC เพื่อยืนยัน'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="shrink-0 px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApprove}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {busy ? 'กำลังลงนาม...' : 'อนุมัติ & ลงนามดิจิทัล'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectOpen(true)}
                  className="sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  ส่งกลับแก้ไข
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Body Text Modal */}
      {fullBodyOpen && current && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-md p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="font-bold text-slate-900 text-sm">เนื้อหาเอกสาร {current.doc_number}</h3>
              <button
                type="button"
                onClick={() => setFullBodyOpen(false)}
                className="px-3 py-1 text-xs rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                ปิด
              </button>
            </div>
            <div className="flex-1 overflow-y-auto text-sm text-slate-800 whitespace-pre-wrap leading-relaxed p-3 bg-slate-50 rounded-xl border border-slate-200">
              {current.body_content}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectOpen && (
        <div className="modal-backdrop-hd">
          <form onSubmit={handleReject} className="bg-white rounded-2xl shadow-xl modal-panel-hd-sm p-5 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">ส่งกลับแก้ไขเอกสาร {current?.doc_number}</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ระบุเหตุผล / จุดที่ต้องแก้ไข *</label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="เช่น แก้ไขเลขที่สัญญาอ้างอิง หรือแนบใบเสนอราคาเพิ่มเติม..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectOpen(false)}
                className="px-4 py-2 text-xs rounded-xl border border-slate-200 text-slate-600 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                ยืนยันส่งกลับแก้ไข
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PIN Setup Modal */}
      {pinModalOpen && (
        <div className="modal-backdrop-hd">
          <form onSubmit={handleSavePin} className="bg-white rounded-2xl shadow-xl modal-panel-hd-sm p-5 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">ตั้งค่า PIN ยืนยันการลงนาม (6 หลัก)</h3>
            <p className="text-xs text-slate-500">
              เมื่อเปิดใช้ ระบบจะถามรหัส PIN 6 หลักทุกครั้งก่อนลงนามอนุมัติดิจิทัล (เว้นว่างแล้วกดบันทึกเพื่อปิดการใช้ PIN)
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="กรอกตัวเลข 6 หลัก (หรือเว้นว่างเพื่อปิด)"
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 text-center tracking-widest font-bold"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="px-4 py-2 text-xs rounded-xl border border-slate-200 text-slate-600 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
              >
                บันทึก PIN
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
