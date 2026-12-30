import { createPortal as printPortal } from 'react-dom';
import { Dialog as PrintDialog } from '../components/AccountingPrintCenter';
import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { subscribeCentralUpdate } from '../../../client/src/utils/centralData';
import {
  BookOpen,
  Plus,
  RefreshCw,
  Printer,
  Lock,
  Unlock,
  CheckCircle2,
  X,
  Briefcase,
  Scale,
  Trash2,
  Search,
  Pencil,
  Download,
  Upload,
  ExternalLink,
  Power,
  ShieldAlert,
  ClipboardList,
  Folder,
  FolderOpen,
  FileText,
  ChevronRight,
  ChevronDown,
  ListTree,
  Table2,
  Eye,
  RotateCcw
} from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import PurchaseGrPrintModal from '../components/PurchaseGrPrintModal';
import ConfirmModal from '../../../client/src/components/ConfirmModal';
import { formatCurrency, formatThaiDate, formatThaiMonthYear } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

const ACCOUNT_TYPE_META = {
  asset: {
    label: '10000 สินทรัพย์',
    short: '10000-สินทรัพย์',
    prefixHint: '1xxxx',
    defaultSide: 'debit',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  },
  liability: {
    label: '20000 หนี้สิน',
    short: '20000-หนี้สิน',
    prefixHint: '2xxxx',
    defaultSide: 'credit',
    badge: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  equity: {
    label: '30000 ส่วนของผู้ถือหุ้น',
    short: '30000-ทุน',
    prefixHint: '3xxxx',
    defaultSide: 'credit',
    badge: 'bg-violet-50 text-violet-700 border-violet-200'
  },
  revenue: {
    label: '40000 รายได้',
    short: '40000-รายได้',
    prefixHint: '4xxxx',
    defaultSide: 'credit',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  expense: {
    label: '50000 ค่าใช้จ่าย',
    short: '50000-ค่าใช้จ่าย',
    prefixHint: '5xxxx',
    defaultSide: 'debit',
    badge: 'bg-rose-50 text-rose-700 border-rose-200'
  }
};

const SUB_TYPE_OPTIONS = [
  { value: 'cash', label: 'เงินสด (Cash)', types: ['asset'] },
  { value: 'bank', label: 'เงินฝากธนาคาร (Bank)', types: ['asset'] },
  { value: 'receivable', label: 'ลูกหนี้ / เงินทดรอง (Receivable)', types: ['asset'] },
  { value: 'inventory', label: 'สินค้าคงเหลือ (Inventory)', types: ['asset'] },
  { value: 'fixed_asset', label: 'สินทรัพย์ถาวร (Fixed Asset)', types: ['asset'] },
  { value: 'contra_asset', label: 'ค่าเสื่อมราคาสะสม (Contra Asset)', types: ['asset'] },
  { value: 'other_asset', label: 'สินทรัพย์อื่น / เงินประกันรอรับคืน', types: ['asset'] },
  { value: 'tax', label: 'ภาษีซื้อ / ภาษีขาย / หัก ณ ที่จ่าย', types: ['asset', 'liability'] },
  { value: 'payable', label: 'เจ้าหนี้การค้า (Accounts Payable)', types: ['liability'] },
  { value: 'other_liability', label: 'หนี้สินอื่น / ค้างจ่าย / ประกันผลงาน', types: ['liability'] },
  { value: 'capital', label: 'ทุนเรือนหุ้น / เงินลงทุน (Capital)', types: ['equity'] },
  { value: 'retained', label: 'กำไรสะสม (Retained Earnings)', types: ['equity'] },
  { value: 'operating_rev', label: 'รายได้หลักจากการขาย/บริการ', types: ['revenue'] },
  { value: 'other_rev', label: 'รายได้อื่น / ดอกเบี้ยรับ', types: ['revenue'] },
  { value: 'cogs', label: 'ต้นทุนขาย / ต้นทุนโครงการ / จ้างเหมาช่วง (COGS)', types: ['expense'] },
  { value: 'opex', label: 'ค่าใช้จ่ายในการขายและบริหาร (OPEX)', types: ['expense'] }
];

const JOURNAL_SOURCE_META = {
  sale_document: { label: 'ขายอัตโนมัติ', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800/70' },
  sale_payment: { label: 'รับชำระเงิน', cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-200 dark:border-teal-800/70' },
  purchase_document: { label: 'จัดซื้ออัตโนมัติ', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/70' },
  purchase_payment: { label: 'จ่ายชำระเงิน', cls: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:border-orange-800/70' },
  payment_voucher: { label: 'ใบสำคัญจ่าย', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800/70' },
  opening_balance: { label: 'ยอดยกมา', cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800/70' },
  reversal: { label: 'กลับรายการ', cls: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-200 dark:border-violet-800/70' },
  manual: { label: 'ลงเอง (JV)', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-200 dark:border-indigo-800/70' }
};

const SUB_TYPE_LABEL_MAP = Object.fromEntries(SUB_TYPE_OPTIONS.map((o) => [o.value, o.label]));

function suggestNextChildCode(parentAcc, allAccounts) {
  if (!parentAcc) return '';
  const pCode = String(parentAcc.code || '').trim();
  const existingCodes = new Set(allAccounts.map((a) => String(a.code)));
  const directKids = allAccounts
    .filter((a) => a.parent_code === pCode && /^\d{5}$/.test(a.code))
    .map((a) => parseInt(a.code, 10))
    .sort((a, b) => a - b);

  if (/^\d{5}$/.test(pCode)) {
    const pNum = parseInt(pCode, 10);
    let step = 1;
    let maxRange = pNum + 9;
    if (pCode.endsWith('0000')) {
      step = 1000;
      maxRange = pNum + 9000;
    } else if (pCode.endsWith('000')) {
      step = 100;
      maxRange = pNum + 900;
    } else if (pCode.endsWith('00')) {
      step = 1;
      maxRange = pNum + 99;
    } else if (pCode.endsWith('0')) {
      step = 1;
      maxRange = pNum + 9;
    }
    if (directKids.length > 0 && step === 1) {
      for (let cand = pNum + 1; cand <= maxRange; cand += 1) {
        const s = String(cand).padStart(5, '0');
        if (!existingCodes.has(s)) return s;
      }
    }
    for (let cand = pNum + step; cand <= maxRange; cand += step) {
      const s = String(cand).padStart(5, '0');
      if (!existingCodes.has(s)) return s;
    }
  }
  return `${pCode}1`;
}

const normalizeAccountingTab = (t) => (t === 'coa_periods' ? 'coa' : t || 'journals');

import { usePagePrint } from '../utils/pagePrint';

export default function AccountingPage({ defaultTab = '', currentUser, notify }) {
  const isAdmin = currentUser?.role === 'admin';
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canExport = hasPerm(currentUser, 'can_export');

  const pagePrint = usePagePrint('FS-PAGE');
  const [tab, setTab] = useState(() => normalizeAccountingTab(defaultTab)); // 'coa' | 'journals' | 'gl' | 'tb' | 'statements' | 'contract_pnl' | 'periods'

  useEffect(() => {
    if (defaultTab) setTab(normalizeAccountingTab(defaultTab));
  }, [defaultTab]);
  const [accounts, setAccounts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [compactMode, setCompactMode] = useState(() => {
    try {
      return localStorage.getItem('ppit_table_compact_accounting') === '1';
    } catch {
      return false;
    }
  });
  const toggleCompactMode = () => {
    setCompactMode((prev) => {
      const next = !prev;
      try { localStorage.setItem('ppit_table_compact_accounting', next ? '1' : '0'); } catch {}
      return next;
    });
  };
  const [coaSummary, setCoaSummary] = useState({});
  const [journals, setJournals] = useState([]);
  const [glRows, setGlRows] = useState([]);
  const [tbData, setTbData] = useState({ data: [], totals: {} });
  const [pnlData, setPnlData] = useState(null);
  const [bsData, setBsData] = useState(null);
  const [contractPnl, setContractPnl] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);

  const [glAccount, setGlAccount] = useState('');
  const [journalTypeFilter, setJournalTypeFilter] = useState('ALL'); // 'ALL' | 'JV' | 'PJ' | 'SJ' | 'PV' | 'RV'
  const [journalSearch, setJournalSearch] = useState('');
  const [includeVoidJournals, setIncludeVoidJournals] = useState(false);
  const [collapsedJournalIds, setCollapsedJournalIds] = useState(() => new Set());
  const [journalsCollapsedAll, setJournalsCollapsedAll] = useState(false);
  const [jvDetailModal, setJvDetailModal] = useState(null); // { loading, data }
  const [reverseModal, setReverseModal] = useState(null); // { entry, entry_date, description, saving }
  const [voidJournalTarget, setVoidJournalTarget] = useState(null);
  const [voidJournalBusy, setVoidJournalBusy] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Chart of Accounts Tree & Split-Pane Inspector state
  const [coaViewMode, setCoaViewMode] = useState('tree'); // 'tree' | 'table'
  const [coaTypeFilter, setCoaTypeFilter] = useState('all');
  const [coaStatusFilter, setCoaStatusFilter] = useState('all');
  const [coaSearch, setCoaSearch] = useState('');
  const [expandedCodes, setExpandedCodes] = useState(() => new Set(['10000', '20000', '30000', '40000', '50000']));
  const [inspectorMode, setInspectorMode] = useState('edit'); // 'edit' | 'create'
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState('10000');
  const [showEnDesc, setShowEnDesc] = useState(false);
  const [coaModal, setCoaModal] = useState(null); // null | { mode: 'create' | 'edit', account?: object } (used in table view)
  const [coaSaving, setCoaSaving] = useState(false);
  const [coaImportOpen, setCoaImportOpen] = useState(false);
  const [coaImportFile, setCoaImportFile] = useState(null);
  const [coaImportPreview, setCoaImportPreview] = useState(null);
  const [coaImportLoading, setCoaImportLoading] = useState(false);
  const [coaImportApplying, setCoaImportApplying] = useState(false);
  const [coaForm, setCoaForm] = useState({
    code: '',
    name: '',
    name_en: '',
    account_type: 'asset',
    sub_type: '',
    normal_side: 'debit',
    parent_code: '',
    is_control: true,
    notes: '',
    is_active: true
  });
  const [printJvDoc, setPrintJvDoc] = useState(null);

  const tableRef = useRef(null);
  const coaImportInputRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableRef, {
    rowHeight: tab === 'journals' ? 110 : tab === 'gl' ? 33 : 40,
    headerHeight: tab === 'coa' ? 86 : 36,
    minRows: tab === 'journals' ? 3 : 5,
    maxRows: tab === 'journals' ? 12 : 45,
    watch: `${tab}-${coaViewMode}`
  });

  const [jvModal, setJvModal] = useState(false);
  const [jvForm, setJvForm] = useState({
    entry_date: new Date().toISOString().slice(0, 10),
    journal_type: 'JV',
    description: '',
    lines: [
      { account_code: '53990', description: '', debit: '', credit: '' },
      { account_code: '11120', description: '', debit: '', credit: '' }
    ]
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);

      const accQs = qs.toString() ? `?${qs.toString()}` : '';
      const accRes = await apiRequest(`/api/accounting/accounts${accQs}`);
      setAccounts(accRes.data || []);
      setCoaSummary(accRes.summary || {});

      if (tab === 'journals') {
        if (includeVoidJournals) qs.set('include_void', '1');
        const res = await apiRequest(`/api/accounting/journals?${qs.toString()}`);
        setJournals(res.data || []);
      } else if (tab === 'gl') {
        if (glAccount) qs.set('account_code', glAccount);
        const res = await apiRequest(`/api/accounting/gl?${qs.toString()}`);
        setGlRows(res.data || []);
      } else if (tab === 'tb') {
        const res = await apiRequest(`/api/accounting/trial-balance?${qs.toString()}`);
        setTbData(res);
      } else if (tab === 'statements') {
        const asOf = dateTo || new Date().toISOString().slice(0, 10);
        const [p, b] = await Promise.all([
          apiRequest(`/api/accounting/pnl?${qs.toString()}`),
          apiRequest(`/api/accounting/balance-sheet?as_of=${asOf}`)
        ]);
        setPnlData(p);
        setBsData(b);
      } else if (tab === 'contract_pnl') {
        const res = await apiRequest('/api/accounting/contract-pnl');
        setContractPnl(res.data || []);
      } else if (tab === 'periods') {
        const res = await apiRequest('/api/accounting/periods');
        setPeriods(res.data || []);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, glAccount, dateFrom, dateTo, includeVoidJournals, notify]);

  useEffect(() => {
    loadData();
    setPage(1);
    return subscribeCentralUpdate('SALE_DOCS', loadData);
  }, [loadData]);

  async function handleBackfill() {
    try {
      const res = await apiRequest('/api/accounting/backfill', { method: 'POST', body: {} });
      notify?.(`ลงบัญชีย้อนหลังอัตโนมัติ ${res.posted} รายการเรียบร้อย`);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreateJv(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/accounting/journals', {
        method: 'POST',
        body: {
          ...jvForm,
          lines: jvForm.lines.map((l) => ({
            ...l,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0
          }))
        }
      });
      notify?.('บันทึกใบสำคัญรายวัน (JV) เรียบร้อยแล้ว');
      setJvModal(false);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function toggleJournalCollapse(id) {
    setCollapsedJournalIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllJournalsCollapse() {
    if (journalsCollapsedAll) {
      setCollapsedJournalIds(new Set());
      setJournalsCollapsedAll(false);
    } else {
      setCollapsedJournalIds(new Set(journals.map((j) => j.id)));
      setJournalsCollapsedAll(true);
    }
  }

  async function openJournalDetail(entry) {
    setJvDetailModal({ loading: true, data: entry });
    try {
      const res = await apiRequest(`/api/accounting/journals/${entry.id}`);
      if (res?.data) setJvDetailModal({ loading: false, data: res.data });
      else setJvDetailModal({ loading: false, data: entry });
    } catch (err) {
      notify?.(err.message, 'error');
      setJvDetailModal({ loading: false, data: entry });
    }
  }

  function openReverseModal(entry) {
    setReverseModal({
      entry,
      entry_date: new Date().toISOString().slice(0, 10),
      description: `กลับรายการ ${entry.entry_no}: ${entry.description}`,
      saving: false
    });
  }

  async function handleConfirmReverse(e) {
    e.preventDefault();
    if (!reverseModal?.entry) return;
    setReverseModal((prev) => (prev ? { ...prev, saving: true } : prev));
    try {
      const res = await apiRequest(`/api/accounting/journals/${reverseModal.entry.id}/reverse`, {
        method: 'POST',
        body: {
          entry_date: reverseModal.entry_date,
          description: reverseModal.description
        }
      });
      notify?.(`สร้างใบสำคัญกลับรายการ ${res?.data?.entry_no || ''} เรียบร้อยแล้ว`);
      setReverseModal(null);
      setJvDetailModal(null);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
      setReverseModal((prev) => (prev ? { ...prev, saving: false } : prev));
    }
  }

  async function handleConfirmVoidJournal() {
    if (!voidJournalTarget) return;
    setVoidJournalBusy(true);
    try {
      await apiRequest(`/api/accounting/journals/${voidJournalTarget.id}/void`, { method: 'POST', body: {} });
      notify?.(`ยกเลิกใบสำคัญ ${voidJournalTarget.entry_no} เรียบร้อยแล้ว`);
      setVoidJournalTarget(null);
      setJvDetailModal(null);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setVoidJournalBusy(false);
    }
  }

  function handleTogglePeriod(p) {
    const label = formatThaiMonthYear(p.period_key);
    setConfirmDialog({
      title: p.is_closed ? 'ยืนยันเปิดงวดบัญชี' : 'ยืนยันปิดล็อกงวดบัญชี',
      targetLabel: label,
      message: `${p.is_closed ? 'เปิดงวดบัญชี' : 'ปิดล็อกงวดบัญชี'} ${label} ใช่หรือไม่?`,
      impact: p.is_closed ? 'หลังเปิดงวด จะสามารถลงรายการบัญชีในงวดนี้ได้อีกครั้ง' : 'หลังปิดล็อก จะไม่สามารถแก้ไขหรือลงรายการย้อนหลังในงวดนี้ได้',
      confirmLabel: p.is_closed ? 'เปิดงวด' : 'ปิดล็อกงวด',
      tone: p.is_closed ? 'primary' : 'warning',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await apiRequest('/api/accounting/periods/toggle', {
            method: 'POST',
            body: { period_key: p.period_key, close: !p.is_closed }
          });
          notify?.(`${p.is_closed ? 'เปิดงวด' : 'ปิดงวด'} ${label} เรียบร้อย`);
          loadData();
        } catch (err) {
          notify?.(err.message, 'error');
        }
      }
    });
  }

  const accountByCode = useMemo(() => {
    const m = new Map();
    for (const a of accounts) m.set(a.code, a);
    return m;
  }, [accounts]);

  const selectAccountForInspector = useCallback((acc) => {
    if (!acc) return;
    setInspectorMode('edit');
    setSelectedCode(acc.code);
    setShowEnDesc(Boolean(acc.name_en));
    setCoaForm({
      code: acc.code || '',
      name: acc.name || '',
      name_en: acc.name_en || '',
      account_type: acc.account_type || 'asset',
      sub_type: acc.sub_type || '',
      normal_side: acc.normal_side || 'debit',
      parent_code: acc.parent_code || '',
      is_control: Boolean(acc.is_control),
      notes: acc.notes || '',
      is_active: Boolean(acc.is_active)
    });
    setInspectorOpen(true);
  }, []);

  // Keep side inspector synced when accounts list loads/refreshes
  useEffect(() => {
    if (accounts.length === 0 || inspectorMode === 'create') return;
    const found = accounts.find((a) => a.code === selectedCode) || accounts[0];
    if (found) {
      setSelectedCode(found.code);
      setShowEnDesc(Boolean(found.name_en));
      setCoaForm({
        code: found.code || '',
        name: found.name || '',
        name_en: found.name_en || '',
        account_type: found.account_type || 'asset',
        sub_type: found.sub_type || '',
        normal_side: found.normal_side || 'debit',
        parent_code: found.parent_code || '',
        is_control: Boolean(found.is_control),
        notes: found.notes || '',
        is_active: Boolean(found.is_active)
      });
    }
  }, [accounts, selectedCode, inspectorMode]);

  function startInlineCreateUnderParent(parentAcc) {
    const pType = parentAcc?.account_type || (coaTypeFilter !== 'all' ? coaTypeFilter : 'expense');
    const defaultSub = parentAcc?.sub_type || SUB_TYPE_OPTIONS.find((o) => o.types.includes(pType))?.value || '';
    const nextCode = parentAcc ? suggestNextChildCode(parentAcc, accounts) : '';
    if (parentAcc?.code) {
      setExpandedCodes((prev) => new Set([...prev, parentAcc.code]));
      setSelectedCode(parentAcc.code);
    }
    setInspectorMode('create');
    setShowEnDesc(false);
    setCoaForm({
      code: nextCode,
      name: '',
      name_en: '',
      account_type: pType,
      sub_type: defaultSub,
      normal_side: parentAcc?.normal_side || ACCOUNT_TYPE_META[pType]?.defaultSide || 'debit',
      parent_code: parentAcc?.code || '',
      is_control: false,
      notes: '',
      is_active: true
    });
    if (coaViewMode === 'table') {
      setCoaModal({ mode: 'create' });
    } else {
      setInspectorOpen(true);
    }
  }

  function openCreateCoaModal() {
    const defaultRoot =
      coaTypeFilter !== 'all'
        ? accounts.find((a) => a.account_type === coaTypeFilter && !a.parent_code)
        : accounts.find((a) => a.code === selectedCode) || accounts.find((a) => a.code === '50000');
    startInlineCreateUnderParent(defaultRoot || null);
  }

  function openEditCoaModal(acc) {
    selectAccountForInspector(acc);
    if (coaViewMode === 'table') {
      setCoaModal({ mode: 'edit', account: acc });
    }
  }

  async function handleSaveAccount(e, forceMode = null) {
    e.preventDefault();
    setCoaSaving(true);
    try {
      const modeToUse = forceMode || (coaModal ? coaModal.mode : inspectorMode);
      const targetAcc =
        modeToUse === 'edit'
          ? coaModal?.account || accountByCode.get(selectedCode)
          : null;

      const payload = {
        ...coaForm,
        name_en: showEnDesc ? coaForm.name_en : ''
      };

      if (modeToUse === 'edit' && targetAcc) {
        const res = await apiRequest(`/api/accounting/accounts/${targetAcc.id}`, {
          method: 'PUT',
          body: payload
        });
        notify?.(`อัปเดตผังบัญชี ${res.data?.code || coaForm.code} เรียบร้อยแล้ว`);
        if (res.data?.code) setSelectedCode(res.data.code);
      } else {
        const res = await apiRequest('/api/accounting/accounts', {
          method: 'POST',
          body: payload
        });
        notify?.(`สร้างผังบัญชี ${res.data?.code || coaForm.code} เรียบร้อยแล้ว`);
        if (res.data?.code) {
          if (payload.parent_code) {
            setExpandedCodes((prev) => new Set([...prev, payload.parent_code]));
          }
          setInspectorMode('edit');
          setSelectedCode(res.data.code);
        }
      }
      setCoaModal(null);
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setCoaSaving(false);
    }
  }

  function handleToggleAccountActive(acc) {
    if (acc.is_system) return;
    const nextState = !acc.is_active;
    setConfirmDialog({
      title: nextState ? 'ยืนยันเปิดใช้งานรหัสบัญชี' : 'ยืนยันปิดการใช้งานรหัสบัญชี',
      targetLabel: `${acc.code} - ${acc.name}`,
      message: `${nextState ? 'เปิดใช้งาน' : 'ปิดการใช้งาน'}รหัสบัญชี "${acc.code} - ${acc.name}" ใช่หรือไม่?`,
      confirmLabel: nextState ? 'เปิดใช้งาน' : 'ปิดใช้งาน',
      tone: nextState ? 'primary' : 'warning',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await apiRequest(`/api/accounting/accounts/${acc.id}`, {
            method: 'PUT',
            body: { is_active: nextState }
          });
          notify?.(`${nextState ? 'เปิดใช้งาน' : 'ปิดการใช้งาน'}รหัสบัญชี ${acc.code} เรียบร้อย`);
          loadData();
        } catch (err) {
          notify?.(err.message, 'error');
        }
      }
    });
  }

  function handleDeleteAccount(acc) {
    if (acc.is_system) return;
    setConfirmDialog({
      title: 'ยืนยันลบรหัสบัญชี',
      targetLabel: `${acc.code} - ${acc.name}`,
      message: `ยืนยันการลบรหัสบัญชี "${acc.code} - ${acc.name}" ออกจากระบบหรือไม่?`,
      impact: 'การลบรหัสบัญชีไม่สามารถกู้คืนได้',
      confirmLabel: 'ลบรหัสบัญชี',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const fallbackParent = acc.parent_code || '10000';
          await apiRequest(`/api/accounting/accounts/${acc.id}`, { method: 'DELETE' });
          notify?.(`ลบรหัสบัญชี ${acc.code} เรียบร้อยแล้ว`);
          if (selectedCode === acc.code) {
            setSelectedCode(fallbackParent);
            setInspectorMode('edit');
          }
          loadData();
        } catch (err) {
          notify?.(err.message, 'error');
        }
      }
    });
  }

  async function handleExportCoaExcel() {
    try {
      const q = {};
      if (dateFrom) q.date_from = dateFrom;
      if (dateTo) q.date_to = dateTo;
      const url = await buildSecureDownloadUrl('/api/accounting/reports/export/chart_of_accounts', q, {
        scope: 'report'
      });
      window.open(url, '_blank');
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  function openCoaImport() {
    setCoaImportFile(null);
    setCoaImportPreview(null);
    setCoaImportOpen(true);
    if (coaImportInputRef.current) coaImportInputRef.current.value = '';
  }

  async function handleCoaImportFileChange(event) {
    const file = event.target.files?.[0];
    setCoaImportFile(file || null);
    setCoaImportPreview(null);
    if (!file) return;

    setCoaImportLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const result = await apiRequest('/api/accounting/accounts/import/preview', {
        method: 'POST',
        body: formData
      });
      setCoaImportPreview(result.data);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setCoaImportLoading(false);
    }
  }

  async function handleCoaImportApply() {
    if (!coaImportFile || !coaImportPreview?.valid) return;
    const createCount = Number(coaImportPreview.create_count || 0);
    const reparentCount = Number(coaImportPreview.reparent_count || 0);
    if (createCount + reparentCount === 0) return;
    const confirmed = window.confirm(
      `ยืนยันนำเข้าผังบัญชีหรือไม่?\nเพิ่มบัญชีใหม่ ${createCount} บัญชี\n` +
        `สร้างรหัสบัญชีคุมทดแทน ${coaImportPreview.alias_count || 0} บัญชี\n` +
        `แก้บัญชีแม่ ${reparentCount} บัญชี\nบัญชีระบบและประวัติ GL เดิมจะไม่ถูกแก้ไข`
    );
    if (!confirmed) return;

    setCoaImportApplying(true);
    try {
      const formData = new FormData();
      formData.append('file', coaImportFile);
      const result = await apiRequest('/api/accounting/accounts/import', {
        method: 'POST',
        body: formData
      });
      notify?.(
        `นำเข้าผังบัญชีแล้ว: เพิ่ม ${result.created} บัญชี, แก้บัญชีแม่ ${result.reparented}, ` +
          `สร้างรหัสบัญชีคุมทดแทน ${coaImportPreview.alias_count || 0}, ข้าม ${result.skipped}`
      );
      setCoaImportOpen(false);
      setCoaImportFile(null);
      setCoaImportPreview(null);
      if (coaImportInputRef.current) coaImportInputRef.current.value = '';
      loadData();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setCoaImportApplying(false);
    }
  }

  const coaTree = useMemo(() => {
    const q = coaSearch.trim().toLowerCase();
    const visibleCodes = new Set();

    for (const a of accounts) {
      if (coaTypeFilter !== 'all' && a.account_type !== coaTypeFilter) continue;
      if (coaStatusFilter === 'active' && !a.is_active) continue;
      if (coaStatusFilter === 'inactive' && a.is_active) continue;
      if (q) {
        const hay = `${a.code || ''} ${a.name || ''} ${a.name_en || ''} ${a.sub_type || ''} ${a.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      visibleCodes.add(a.code);
      // Include all ancestors so matched child nodes stay properly nested in the tree
      let p = a.parent_code;
      const guard = new Set();
      while (p && !guard.has(p)) {
        guard.add(p);
        visibleCodes.add(p);
        p = accountByCode.get(p)?.parent_code || '';
      }
    }

    const byParent = new Map();
    for (const a of accounts) {
      if (!visibleCodes.has(a.code)) continue;
      const p = a.parent_code && visibleCodes.has(a.parent_code) ? a.parent_code : '';
      if (!byParent.has(p)) byParent.set(p, []);
      byParent.get(p).push(a);
    }

    return {
      roots: byParent.get('') || [],
      byParent,
      forceExpandAll: Boolean(q)
    };
  }, [accounts, accountByCode, coaTypeFilter, coaStatusFilter, coaSearch]);

  const toggleExpandFolder = useCallback((code) => {
    setExpandedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }, []);

  const expandAllFolders = useCallback(() => {
    setExpandedCodes(new Set(accounts.filter((a) => a.is_control).map((a) => a.code)));
  }, [accounts]);

  const collapseToRoots = useCallback(() => {
    setExpandedCodes(new Set());
  }, []);

  const inspectorBreadcrumbs = useMemo(() => {
    const trail = [];
    let cur =
      inspectorMode === 'create'
        ? accountByCode.get(coaForm.parent_code)
        : accountByCode.get(selectedCode);
    const guard = new Set();
    while (cur && !guard.has(cur.code)) {
      guard.add(cur.code);
      trail.unshift(`${cur.code} ${cur.name}`);
      cur = cur.parent_code ? accountByCode.get(cur.parent_code) : null;
    }
    return trail;
  }, [inspectorMode, coaForm.parent_code, selectedCode, accountByCode]);

  const controlAccountOptions = useMemo(
    () => accounts.filter((a) => a.account_type === coaForm.account_type && a.code !== coaForm.code),
    [accounts, coaForm.account_type, coaForm.code]
  );

  const filteredCoa = useMemo(() => {
    const q = coaSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (coaTypeFilter !== 'all' && a.account_type !== coaTypeFilter) return false;
      if (coaStatusFilter === 'active' && !a.is_active) return false;
      if (coaStatusFilter === 'inactive' && a.is_active) return false;
      if (q) {
        const hay = `${a.code || ''} ${a.name || ''} ${a.name_en || ''} ${a.sub_type || ''} ${a.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, coaTypeFilter, coaStatusFilter, coaSearch]);

  const jvSumDr = useMemo(() => jvForm.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0), [jvForm.lines]);
  const jvSumCr = useMemo(() => jvForm.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0), [jvForm.lines]);

  const filteredJournals = useMemo(() => {
    const q = journalSearch.trim().toLowerCase();
    return journals.filter((j) => {
      if (journalTypeFilter !== 'ALL' && String(j.journal_type || '').toUpperCase() !== journalTypeFilter) {
        return false;
      }
      if (q) {
        const lineText = (j.lines || [])
          .map((l) => `${l.account_code || ''} ${l.account_name || ''} ${l.description || ''}`)
          .join(' ');
        const hay = `${j.entry_no || ''} ${j.description || ''} ${j.contract_no || ''} ${lineText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [journals, journalTypeFilter, journalSearch]);

  const journalSummaryTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    let postedCount = 0;
    let voidCount = 0;
    for (const j of filteredJournals) {
      if (j.status === 'void') {
        voidCount += 1;
      } else {
        postedCount += 1;
        debit += Number(j.total_debit) || 0;
        credit += Number(j.total_credit) || 0;
      }
    }
    return { debit, credit, postedCount, voidCount, balanced: Math.abs(debit - credit) < 0.01 };
  }, [filteredJournals]);

  const journalBookCounts = useMemo(() => {
    const counts = { ALL: journals.length, JV: 0, PJ: 0, SJ: 0, PV: 0, RV: 0 };
    for (const j of journals) {
      const jt = String(j.journal_type || '').toUpperCase();
      if (counts[jt] !== undefined) counts[jt] += 1;
    }
    return counts;
  }, [journals]);

  const activeRows = useMemo(() => {
    const src =
      tab === 'coa'
        ? filteredCoa
        : tab === 'journals'
        ? filteredJournals
        : tab === 'gl'
        ? glRows
        : tab === 'tb'
        ? tbData.data || []
        : tab === 'contract_pnl'
        ? contractPnl
        : [];
    const start = (page - 1) * pageSize;
    return src.slice(start, start + pageSize);
  }, [tab, filteredCoa, filteredJournals, glRows, tbData, contractPnl, page, pageSize]);

  const activeTotal =
    tab === 'coa'
      ? filteredCoa.length
      : tab === 'journals'
      ? filteredJournals.length
      : tab === 'gl'
      ? glRows.length
      : tab === 'tb'
      ? (tbData.data || []).length
      : tab === 'contract_pnl'
      ? contractPnl.length
      : 0;

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 print:hidden!">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            {tab === 'coa' ? (
              <ClipboardList className="w-5 h-5 text-emerald-600" />
            ) : (
              <BookOpen className="w-5 h-5 text-emerald-600" />
            )}
            {tab === 'coa'
              ? 'ผังบัญชีมาตรฐานไทย (Chart of Accounts)'
              : 'ระบบบัญชีคู่มาตรฐาน (Double-Entry Accounting)'}
          </h1>
          <p className="text-xs text-slate-500">
            {tab === 'coa'
              ? `ผังบัญชี 5 หลัก มาตรฐาน DBD (${accounts.length} บัญชี: บัญชีคุม 📁 ${coaSummary.control_count ?? 0} • บัญชีย่อยลงรายการ 📄 ${coaSummary.postable_count ?? 0})`
              : 'สมุดรายวันอัตโนมัติ (Dr/Cr) แยกประเภท งบทดลอง งบกำไรขาดทุน งบดุล กำไรรายสัญญา และปิดงวดบัญชี'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== 'coa' && (
            <div className="flex items-center gap-1.5">
              <ThaiDateInput value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white" />
              <span className="text-xs text-slate-400">ถึง</span>
              <ThaiDateInput value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white" />
            </div>
          )}
          <HeaderActionsDropdown
            label="จัดการ / พิมพ์"
            printCenter={{
              initial:
                tab === 'journals'
                  ? ({ ALL: 'GJ', JV: 'GJ', PJ: 'PJ', SJ: 'SJ', PV: 'CPJ', RV: 'CRJ' }[journalTypeFilter] || 'GJ')
                  : ({ coa: 'COA', gl: 'GL', tb: 'TB', statements: 'PL', contract_pnl: 'PL-PROJ', periods: 'CLOSE' }[tab] || 'COA'),
              from: dateFrom,
              to: dateTo,
              currentUser,
              label: 'พิมพ์รายงานบัญชีและภาษี'
            }}
            items={[
              {
                id: 'backfill_acc',
                label: 'ลงบัญชีย้อนหลัง',
                icon: RefreshCw,
                iconClassName: 'text-indigo-600',
                hidden: !(tab !== 'coa' && isAdmin),
                onClick: handleBackfill
              },
              {
                id: 'create_jv',
                label: 'ลงรายวันทั่วไป (JV)',
                icon: Plus,
                variant: 'primary',
                hidden: !(tab !== 'coa' && canWrite),
                onClick: () => setJvModal(true)
              }
            ]}
          />
        </div>
      </div>

      <div className="card-fit-hd">
        {(!defaultTab || ['journals', 'gl', 'periods', 'statements', 'contract_pnl'].includes(tab)) && (
          <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 print:hidden!">
            {!defaultTab ? (
              <div className="inline-flex flex-wrap bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
                {[
                  { id: 'coa', label: `ผังบัญชี (${accounts.length})` },
                  { id: 'journals', label: 'สมุดรายวัน (5 เล่ม)' },
                  { id: 'gl', label: 'แยกประเภท (GL)' },
                  { id: 'tb', label: 'งบทดลอง (Trial Balance)' },
                  { id: 'statements', label: 'งบกำไรขาดทุน & งบดุล' },
                  { id: 'contract_pnl', label: 'กำไรขาดทุนรายสัญญา' },
                  { id: 'periods', label: 'ปิดงวดบัญชี' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            ) : ['gl', 'periods'].includes(tab) ? (
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
                <button type="button" onClick={() => setTab('gl')} className={`px-2.5 py-1 rounded-lg cursor-pointer ${tab === 'gl' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                  แยกประเภท (GL)
                </button>
                <button type="button" onClick={() => setTab('periods')} className={`px-2.5 py-1 rounded-lg cursor-pointer ${tab === 'periods' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                  ปิดงวดบัญชี
                </button>
              </div>
            ) : ['statements', 'contract_pnl'].includes(tab) ? (
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
                <button type="button" onClick={() => setTab('statements')} className={`px-2.5 py-1 rounded-lg cursor-pointer ${tab === 'statements' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                  งบกำไรขาดทุน & งบดุล
                </button>
                <button type="button" onClick={() => setTab('contract_pnl')} className={`px-2.5 py-1 rounded-lg cursor-pointer ${tab === 'contract_pnl' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                  กำไรขาดทุนรายสัญญา
                </button>
              </div>
            ) : null}

            {tab === 'journals' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap items-center bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold gap-0.5">
                  {[
                    { id: 'ALL', label: 'ทุกเล่ม' },
                    { id: 'JV', label: 'สมุดรายวันทั่วไป (JV)' },
                    { id: 'PJ', label: 'สมุดรายวันซื้อ (UV)' },
                    { id: 'SJ', label: 'สมุดรายวันขาย (SV)' },
                    { id: 'PV', label: 'สมุดรายวันจ่าย (PV)' },
                    { id: 'RV', label: 'สมุดรายวันรับ (RV)' }
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setJournalTypeFilter(b.id);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                        journalTypeFilter === b.id
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {b.label} ({journalBookCounts[b.id] || 0})
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={journalSearch}
                    onChange={(e) => {
                      setJournalSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="ค้นหาเลขที่ / คำอธิบาย / รหัสบัญชี..."
                    className="pl-8 pr-7 py-1 text-xs rounded-xl border border-slate-200 bg-white w-56 focus:outline-none focus:border-indigo-400"
                  />
                  {journalSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setJournalSearch('');
                        setPage(1);
                      }}
                      aria-label="ล้างคำค้นหา"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleAllJournalsCollapse}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  {journalsCollapsedAll ? 'ขยายคู่บัญชี' : 'ย่อคู่บัญชี'}
                </button>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-1">
                  <input
                    type="checkbox"
                    checked={includeVoidJournals}
                    onChange={(e) => {
                      setIncludeVoidJournals(e.target.checked);
                      setPage(1);
                    }}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span>รวมยกเลิก</span>
                </label>
              </div>
            )}

            {tab === 'gl' && (
              <select
                value={glAccount}
                onChange={(e) => setGlAccount(e.target.value)}
                className="px-2.5 py-1 text-xs rounded-xl border border-slate-200 bg-white"
              >
                <option value="">ทุกหมวดบัญชี</option>
                {accounts.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </select>
            )}
            {tab === 'statements' && (
              <button type="button" onClick={() => pagePrint.ready() && window.print()} className="btn-secondary py-1! min-h-7!">
                <Printer className="w-3.5 h-3.5" /> พิมพ์งบการเงิน
              </button>
            )}
            <button
              type="button"
              onClick={toggleCompactMode}
              title="สลับความหนาแน่นตาราง"
              className={`ml-auto px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                compactMode ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {compactMode ? 'กระชับ' : 'ปกติ'}
            </button>
          </div>
        )}

        <div
          ref={tableRef}
          className={`table-fit-hd p-3 ${compactMode ? 'table-compact' : ''} ${
            (tab === 'coa' && coaViewMode === 'tree') || tab === 'statements' || tab === 'periods' ? 'overflow-y-auto!' : ''
          }`}
        >
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">กำลังประมวลผลข้อมูลบัญชี...</div>
          ) : tab === 'journals' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3 w-40">เลขที่ / วันที่</th>
                  <th className="py-2 px-3 min-w-[300px]">รายการ / ผังบัญชี</th>
                  <th className="py-2 px-3 text-right w-32">เดบิต (Dr)</th>
                  <th className="py-2 px-3 text-right w-32">เครดิต (Cr)</th>
                  <th className="py-2 px-3 text-right w-32">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      {journalSearch || journalTypeFilter !== 'ALL'
                        ? 'ไม่พบรายการสมุดรายวันตามเงื่อนไขที่ค้นหา'
                        : 'ยังไม่มีรายการสมุดรายวัน (กด "ลงบัญชีย้อนหลัง" เพื่อสร้างจากเอกสารเดิม)'}
                    </td>
                  </tr>
                ) : (
                  activeRows.map((j) => {
                    const isVoid = j.status === 'void';
                    const isCollapsed = collapsedJournalIds.has(j.id);
                    const srcMeta = JOURNAL_SOURCE_META[j.source_type] || {
                      label: j.source_type || 'ทั่วไป',
                      cls: 'bg-slate-100 text-slate-600 border-slate-200'
                    };
                    const canVoid = canWrite && !isVoid && ['manual', 'opening_balance', 'reversal'].includes(j.source_type);
                    const canReverse = canWrite && !isVoid && j.status === 'posted' && j.source_type !== 'reversal' && !j.reversed_by_entry_no;
                    return (
                      <React.Fragment key={j.id}>
                        <tr
                          className={`align-top border-t-2 border-slate-200/80 transition ${
                            isVoid
                              ? 'bg-rose-50/40 text-slate-400 line-through dark:bg-rose-950/20'
                              : 'bg-slate-50/70 hover:bg-indigo-50/30 dark:bg-slate-800/50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => toggleJournalCollapse(j.id)}
                                aria-label={isCollapsed ? 'ขยายคู่บัญชี' : 'ย่อคู่บัญชี'}
                                className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                              >
                                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => openJournalDetail(j)}
                                className={`font-mono font-bold hover:underline cursor-pointer ${
                                  isVoid ? 'text-slate-400' : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {j.entry_no}
                              </button>
                            </div>
                            <div className="pl-5 text-[10px] text-slate-400">{formatThaiDate(j.entry_date)}</div>
                            <div className="pl-5 mt-1 flex flex-wrap gap-1">
                              <span className={`inline-flex items-center px-1.5 py-0.2 rounded-full border text-[9px] font-semibold ${srcMeta.cls}`}>
                                {srcMeta.label}
                              </span>
                              {j.reversed_by_entry_no && (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded-full border text-[9px] font-semibold bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700/60">
                                  กลับรายการแล้ว ({j.reversed_by_entry_no})
                                </span>
                              )}
                              {isVoid && (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded-full border text-[9px] font-semibold bg-rose-100 text-rose-700 border-rose-200 no-underline">
                                  ยกเลิก
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <div className={`font-semibold ${isVoid ? 'text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                              {j.description}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                              <span className="px-1.5 py-0.2 rounded bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700">
                                {(j.lines || []).length} รายการย่อย
                              </span>
                              {j.contract_no && (
                                <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                                  สัญญา {j.contract_no}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                            ฿{formatCurrency(j.total_debit)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                            ฿{formatCurrency(j.total_credit)}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-0.5">
                              <button
                                type="button"
                                onClick={() => openJournalDetail(j)}
                                title="ดูรายละเอียด / เอกสารต้นทาง"
                                className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintJvDoc(j)}
                                title="พิมพ์ใบสำคัญการลงบัญชี (Journal Voucher) A4"
                                className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {canReverse && (
                                <button
                                  type="button"
                                  onClick={() => openReverseModal(j)}
                                  title="กลับรายการ (สร้างใบสำคัญ JV กลับด้าน Dr/Cr)"
                                  className="p-1.5 rounded-lg text-slate-600 hover:text-violet-700 hover:bg-violet-50 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canVoid && (
                                <button
                                  type="button"
                                  onClick={() => setVoidJournalTarget(j)}
                                  title="ยกเลิกใบสำคัญ (Void)"
                                  className="p-1.5 rounded-lg text-slate-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {!isCollapsed &&
                          (j.lines || []).map((l) => {
                            const isDr = Number(l.debit) > 0;
                            const showLineDesc = l.description && l.description.trim() && l.description.trim() !== String(j.description || '').trim();
                            return (
                              <tr
                                key={`${j.id}-${l.id}`}
                                className={`text-[11px] ${
                                  isVoid ? 'text-slate-400 line-through bg-rose-50/15' : 'bg-white hover:bg-slate-50/60 dark:bg-slate-900/40 dark:hover:bg-slate-800/40'
                                }`}
                              >
                                <td className="py-1 px-3" />
                                <td className={`py-1 px-3 ${isDr ? 'pl-3' : 'pl-9'}`}>
                                  <div className="flex items-start gap-1.5">
                                    <span
                                      className={`shrink-0 mt-0.5 inline-flex items-center justify-center w-6 px-1 py-0.2 rounded text-[9px] font-bold ${
                                        isDr
                                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-700/60'
                                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/60'
                                      }`}
                                    >
                                      {isDr ? 'Dr' : 'Cr'}
                                    </span>
                                    <div className="min-w-0">
                                      <span
                                        className={`font-mono font-semibold mr-1.5 ${
                                          isDr ? 'text-indigo-700 dark:text-indigo-300' : 'text-emerald-700 dark:text-emerald-300'
                                        }`}
                                      >
                                        {l.account_code}
                                      </span>
                                      <span className={isVoid ? 'text-slate-400' : 'text-slate-700 dark:text-slate-200'}>
                                        {l.account_name}
                                      </span>
                                      {showLineDesc && (
                                        <span className="ml-2 text-[10px] text-slate-400">· {l.description}</span>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-1 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                  {isDr ? formatCurrency(l.debit) : ''}
                                </td>
                                <td className="py-1 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                  {!isDr && Number(l.credit) > 0 ? formatCurrency(l.credit) : ''}
                                </td>
                                <td className="py-1 px-3" />
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
              {filteredJournals.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-100/80 dark:bg-slate-800 text-xs font-bold">
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-200">รวมทั้งหมด</td>
                    <td className="py-2 px-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-slate-700 dark:text-slate-200">
                          {journalSummaryTotals.postedCount} รายการที่ลงบัญชี
                          {journalSummaryTotals.voidCount > 0 ? ` (ยกเลิก ${journalSummaryTotals.voidCount})` : ''}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            journalSummaryTotals.balanced
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/60'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {journalSummaryTotals.balanced ? 'สมดุล Dr = Cr' : 'ไม่สมดุล'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      ฿{formatCurrency(journalSummaryTotals.debit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      ฿{formatCurrency(journalSummaryTotals.credit)}
                    </td>
                    <td className="py-2 px-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          ) : tab === 'gl' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">วันที่ / ใบสำคัญ</th>
                  <th className="py-2 px-3">บัญชี</th>
                  <th className="py-2 px-3">รายละเอียด</th>
                  <th className="py-2 px-3 text-right">เดบิต</th>
                  <th className="py-2 px-3 text-right">เครดิต</th>
                  <th className="py-2 px-3 text-right">คงเหลือสะสม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 px-3 whitespace-nowrap">
                      <span className="font-mono font-semibold text-indigo-700 mr-1.5">{r.entry_no}</span>
                      <span className="text-[11px] text-slate-400">{formatThaiDate(r.entry_date)}</span>
                    </td>
                    <td className="py-1.5 px-3">{r.account_code} {r.account_name}</td>
                    <td className="py-1.5 px-3 text-slate-600">{r.description || r.entry_desc}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums">{Number(r.debit) > 0 ? formatCurrency(r.debit) : '-'}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums">{Number(r.credit) > 0 ? formatCurrency(r.credit) : '-'}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums font-bold">{formatCurrency(r.running_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'tb' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span className="font-bold flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-emerald-600" />
                  งบทดลอง (Trial Balance)
                </span>
                <span className={`font-bold ${tbData.totals?.is_balanced ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {tbData.totals?.is_balanced ? 'สมดุลสมบูรณ์ (Dr = Cr)' : 'ยอดไม่สมดุล'} • รวม Dr ฿{formatCurrency(tbData.totals?.total_debit)} / Cr ฿{formatCurrency(tbData.totals?.total_credit)}
                </span>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-3 w-24">รหัส</th>
                    <th className="py-2 px-3">ชื่อบัญชี</th>
                    <th className="py-2 px-3 text-right">รวมเดบิต</th>
                    <th className="py-2 px-3 text-right">รวมเครดิต</th>
                    <th className="py-2 px-3 text-right">คงเหลือเดบิต</th>
                    <th className="py-2 px-3 text-right">คงเหลือเครดิต</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeRows.map((r) => (
                    <tr key={r.code}>
                      <td className="py-1.5 px-3 font-mono font-bold text-indigo-700">{r.code}</td>
                      <td className="py-1.5 px-3">{r.name}</td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums">{formatCurrency(r.debit_sum)}</td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums">{formatCurrency(r.credit_sum)}</td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold">{r.balance_debit > 0 ? formatCurrency(r.balance_debit) : '-'}</td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold">{r.balance_credit > 0 ? formatCurrency(r.balance_credit) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'statements' ? (
            <>
            {pagePrint.header && <h1 className="hidden print:block">{pagePrint.header}</h1>}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs print:grid-cols-1!">
              <div className="bg-slate-50/60 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="text-sm font-bold text-slate-900">งบกำไรขาดทุน (Profit & Loss)</h2>
                {(pnlData?.revenues || []).map((r) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.code} {r.name}</span>
                    <span className="font-mono text-emerald-700">฿{formatCurrency(r.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                  <span>รวมรายได้</span>
                  <span className="font-mono">฿{formatCurrency(pnlData?.summary?.total_revenue || 0)}</span>
                </div>
                {(pnlData?.cogs || []).map((r) => (
                  <div key={r.code} className="flex justify-between text-rose-700">
                    <span>{r.code} {r.name}</span>
                    <span className="font-mono">-฿{formatCurrency(r.amount)}</span>
                  </div>
                ))}
                {(pnlData?.opex || []).map((r) => (
                  <div key={r.code} className="flex justify-between text-rose-700">
                    <span>{r.code} {r.name}</span>
                    <span className="font-mono">-฿{formatCurrency(r.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-sm text-emerald-900">
                  <span>กำไร (ขาดทุน) สุทธิ</span>
                  <span className="font-mono">฿{formatCurrency(pnlData?.summary?.net_profit || 0)}</span>
                </div>
              </div>

              <div className="bg-slate-50/60 rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold text-slate-900">งบดุล (Balance Sheet)</h2>
                  <span className={`text-[11px] font-bold ${bsData?.totals?.is_balanced ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {bsData?.totals?.is_balanced ? 'A = L + E สมดุล' : 'ตรวจสอบยอด'}
                  </span>
                </div>
                <div className="font-bold text-indigo-700">สินทรัพย์ (Assets)</div>
                {(bsData?.assets || []).map((r) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.code} {r.name}</span>
                    <span className="font-mono">฿{formatCurrency(r.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                  <span>รวมสินทรัพย์</span>
                  <span className="font-mono">฿{formatCurrency(bsData?.totals?.total_assets || 0)}</span>
                </div>
                <div className="font-bold text-amber-800 pt-2">หนี้สิน & ส่วนของเจ้าของ (L + E)</div>
                {[...(bsData?.liabilities || []), ...(bsData?.equity || [])].map((r) => (
                  <div key={r.code} className="flex justify-between">
                    <span>{r.code} {r.name}</span>
                    <span className="font-mono">฿{formatCurrency(r.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between p-2 rounded-xl bg-indigo-50 border border-indigo-200 font-bold text-indigo-900">
                  <span>รวมหนี้สินและส่วนของเจ้าของ</span>
                  <span className="font-mono">฿{formatCurrency(bsData?.totals?.liabilities_plus_equity || 0)}</span>
                </div>
              </div>
            </div>
            {pagePrint.footer && <footer className="hidden print:block">{pagePrint.footer}</footer>}
            </>
          ) : tab === 'contract_pnl' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">สัญญา / หน่วยงาน</th>
                  <th className="py-2 px-3 text-right">มูลค่าสัญญา</th>
                  <th className="py-2 px-3 text-right">วางบิลรับรู้รายได้</th>
                  <th className="py-2 px-3 text-right">ต้นทุน/ค่าใช้จ่ายตรง</th>
                  <th className="py-2 px-3 text-right">กำไรสุทธิจริง</th>
                  <th className="py-2 px-3 text-right">% Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <div className="font-bold text-indigo-700 flex items-center gap-1">
                        <Briefcase className="w-3.5 h-3.5" /> {c.contract_no}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">{c.agency}</div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(c.contract_value)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-700 font-semibold">฿{formatCurrency(c.billed_revenue)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600">฿{formatCurrency(c.direct_expense)}</td>
                    <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${c.net_profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      ฿{formatCurrency(c.net_profit)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{Number(c.margin_percent || 0).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'coa' ? (
            <div className="h-full flex flex-col gap-2.5 min-h-0">
              {/* COA Filter & View Switcher Bar */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { id: 'all', label: 'ทั้งหมด', count: accounts.length },
                    { id: 'asset', label: '10000 สินทรัพย์', count: coaSummary.asset ?? 0 },
                    { id: 'liability', label: '20000 หนี้สิน', count: coaSummary.liability ?? 0 },
                    { id: 'equity', label: '30000 ส่วนของผู้ถือหุ้น', count: coaSummary.equity ?? 0 },
                    { id: 'revenue', label: '40000 รายได้', count: coaSummary.revenue ?? 0 },
                    { id: 'expense', label: '50000 ค่าใช้จ่าย', count: coaSummary.expense ?? 0 }
                  ].map((cat) => {
                    const activeCat = coaTypeFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setCoaTypeFilter(cat.id);
                          setPage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                          activeCat
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                            activeCat ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {cat.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setCoaViewMode('tree')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                        coaViewMode === 'tree' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ListTree className="w-3.5 h-3.5" /> ผังต้นไม้
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoaViewMode('table')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                        coaViewMode === 'table' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Table2 className="w-3.5 h-3.5" /> ตารางสรุป
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={coaSearch}
                      onChange={(e) => {
                        setCoaSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="ค้นหารหัส 5 หลัก / ชื่อบัญชี..."
                      className="pl-8 pr-2.5 py-1 text-xs rounded-xl border border-slate-200 bg-white w-44 sm:w-52"
                    />
                  </div>
                  <select
                    value={coaStatusFilter}
                    onChange={(e) => {
                      setCoaStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="px-2 py-1 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="all">ทุกสถานะ</option>
                    <option value="active">เฉพาะที่ใช้งาน</option>
                    <option value="inactive">ปิดใช้งาน</option>
                  </select>
                  {canExport && (
                    <button type="button" onClick={handleExportCoaExcel} className="btn-secondary py-1! min-h-7!">
                      <Download className="w-3.5 h-3.5 text-emerald-600" /> ส่งออก Excel
                    </button>
                  )}
                  {canWrite && (
                    <button type="button" onClick={openCoaImport} className="btn-secondary py-1! min-h-7!">
                      <Upload className="w-3.5 h-3.5 text-indigo-600" /> นำเข้า Excel
                    </button>
                  )}
                  {canWrite && (
                    <button
                      type="button"
                      onClick={openCreateCoaModal}
                      className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-1! min-h-7!"
                    >
                      <Plus className="w-3.5 h-3.5" /> สร้างผังบัญชี
                    </button>
                  )}
                </div>
              </div>

              {coaViewMode === 'tree' ? (
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
                  {/* LEFT PANE: Hierarchical 5-Digit Tree View (FlowAccount / DBD Style) */}
                  <div className={`${inspectorOpen ? 'lg:col-span-7' : 'lg:col-span-12'} border border-slate-200 rounded-2xl bg-white flex flex-col min-h-[380px] overflow-hidden`}>
                    <div className="shrink-0 px-3.5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-3 text-slate-600">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Folder className="w-3.5 h-3.5 text-amber-600" /> บัญชีคุม ({coaSummary.control_count ?? 0})
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <FileText className="w-3.5 h-3.5 text-sky-600" /> บัญชีย่อยลงรายการ ({coaSummary.postable_count ?? 0})
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={expandAllFolders}
                          className="text-sky-700 hover:underline font-semibold cursor-pointer"
                        >
                          กางทั้งหมด
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={collapseToRoots}
                          className="text-slate-500 hover:text-slate-800 hover:underline font-semibold cursor-pointer"
                        >
                          ยุบทั้งหมด
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5 text-xs">
                      {coaTree.roots.length === 0 ? (
                        <div className="py-12 text-center text-slate-400">ไม่พบรหัสบัญชีตามเงื่อนไขที่ค้นหา</div>
                      ) : (
                        (() => {
                          const renderTreeNode = (node, depth = 0) => {
                            const children = coaTree.byParent.get(node.code) || [];
                            const isFolder = Boolean(node.is_control);
                            const isExpanded = coaTree.forceExpandAll || expandedCodes.has(node.code);
                            const isSelected = inspectorMode === 'edit' && selectedCode === node.code;
                            const displayBal = isFolder ? Number(node.rollup_balance || 0) : Number(node.balance || 0);

                            return (
                              <div key={node.code} className="select-none">
                                <div
                                  className={`group flex items-center justify-between gap-2 py-1 px-2 rounded-lg transition cursor-pointer ${
                                    isSelected
                                      ? 'bg-sky-100/90 text-slate-950 ring-1 ring-sky-300'
                                      : 'hover:bg-slate-100/80 text-slate-800'
                                  } ${!node.is_active ? 'opacity-55' : ''}`}
                                  style={{ paddingLeft: `${Math.min(depth, 4) * 14 + 8}px` }}
                                  onClick={() => {
                                    selectAccountForInspector(node);
                                    if (isFolder && !expandedCodes.has(node.code)) {
                                      setExpandedCodes((prev) => new Set([...prev, node.code]));
                                    }
                                  }}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {isFolder ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleExpandFolder(node.code);
                                        }}
                                        aria-label={isExpanded ? 'ยุบหมวด' : 'กางหมวด'}
                                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 cursor-pointer shrink-0"
                                      >
                                        {isExpanded ? (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    ) : (
                                      <span className="w-4.5 shrink-0" />
                                    )}

                                    {isFolder ? (
                                      isExpanded ? (
                                        <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                                      ) : (
                                        <Folder className="w-4 h-4 text-amber-600 shrink-0" />
                                      )
                                    ) : (
                                      <FileText className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                    )}

                                    <span
                                      className={`truncate ${
                                        depth === 0
                                          ? 'font-bold text-[12.5px] text-slate-950'
                                          : isFolder
                                          ? 'font-semibold text-slate-800'
                                          : 'font-normal text-slate-700'
                                      }`}
                                    >
                                      <span className="font-mono">{node.code}</span> - {node.name}
                                    </span>

                                    {!node.is_active && (
                                      <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-600 text-[9.5px] font-semibold shrink-0">
                                        ปิดใช้
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {canWrite && isFolder && depth >= 1 && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          startInlineCreateUnderParent(node);
                                        }}
                                        title={`สร้างผังบัญชีย่อยใน ${node.code}`}
                                        className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 text-[10px] font-semibold transition cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" /> เพิ่มย่อย
                                      </button>
                                    )}
                                    {displayBal !== 0 && (
                                      <span
                                        className={`font-mono text-[11px] tabular-nums ${
                                          isFolder ? 'font-bold text-slate-600' : 'font-semibold text-emerald-700'
                                        }`}
                                      >
                                        ฿{formatCurrency(displayBal)}
                                      </span>
                                    )}
                                    {!isFolder && node.tx_count > 0 && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setGlAccount(node.code);
                                          setTab('gl');
                                        }}
                                        title={`ดูสมุดแยกประเภท (GL) ของ ${node.code}`}
                                        className="px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 text-[9.5px] font-bold tabular-nums cursor-pointer"
                                      >
                                        GL {node.tx_count}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isFolder && isExpanded && (
                                  <div>
                                    {children.map((child) => renderTreeNode(child, depth + 1))}
                                  </div>
                                )}
                              </div>
                            );
                          };

                          return <div className="space-y-0.5">{coaTree.roots.map((r) => renderTreeNode(r, 0))}</div>;
                        })()
                      )}
                    </div>
                  </div>

                  {/* RIGHT PANE: Side Inspector (แก้ไขผังบัญชี / สร้างผังบัญชี) */}
                  {inspectorOpen && (
                  <div className="lg:col-span-5 border border-slate-200 rounded-2xl bg-white flex flex-col min-h-[380px] overflow-hidden relative">
                    <button
                      type="button"
                      onClick={() => setInspectorOpen(false)}
                      title="ปิดแผงแก้ไข"
                      className="absolute right-3 top-3 z-10 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    {(() => {
                      const activeAcc = inspectorMode === 'edit' ? accountByCode.get(selectedCode) : null;
                      const lockStructural = Boolean(
                        activeAcc &&
                          (activeAcc.is_system ||
                            Number(activeAcc.any_line_count || 0) > 0 ||
                            Number(activeAcc.child_count || 0) > 0)
                      );
                      const canDeleteActive =
                        canWrite &&
                        inspectorMode === 'edit' &&
                        activeAcc &&
                        !activeAcc.is_system &&
                        Number(activeAcc.any_line_count || 0) === 0 &&
                        Number(activeAcc.child_count || 0) === 0;

                      return (
                        <form
                          onSubmit={(e) => handleSaveAccount(e, inspectorMode)}
                          className="flex-1 flex flex-col min-h-0"
                        >
                          <div className="shrink-0 px-5 py-3.5 border-b border-slate-100 bg-slate-50/50">
                            <div className="flex items-center justify-between gap-2">
                              <h2 className="text-base font-bold text-sky-700">
                                {inspectorMode === 'create' ? 'สร้างผังบัญชีใหม่' : 'แก้ไขผังบัญชี'}
                              </h2>
                              {activeAcc && !activeAcc.is_control && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setGlAccount(activeAcc.code);
                                    setTab('gl');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-semibold cursor-pointer"
                                >
                                  <BookOpen className="w-3.5 h-3.5" /> ดูแยกประเภท ({activeAcc.tx_count || 0})
                                </button>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {inspectorBreadcrumbs.length > 0 ? `${inspectorBreadcrumbs.join(' / ')} / ` : ''}
                              <span className="text-slate-600 font-semibold">
                                {inspectorMode === 'create' ? 'สร้างใหม่' : 'แก้ไข'}
                              </span>
                            </div>
                          </div>

                          <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
                            {activeAcc && (
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 flex items-center justify-between">
                                <div className="text-[11px] text-slate-600">
                                  {activeAcc.is_control ? 'ยอดรวมสะสมบัญชีย่อย (Roll-up)' : 'ยอดคงเหลือสุทธิใน GL'}
                                  <span className="ml-1.5 text-[10px] text-slate-400">
                                    ({activeAcc.rollup_tx_count || 0} รายการ)
                                  </span>
                                </div>
                                <div className="font-mono font-bold text-sm text-emerald-700">
                                  ฿{formatCurrency(activeAcc.is_control ? activeAcc.rollup_balance : activeAcc.balance)}
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-12 items-center gap-2">
                              <label className="col-span-4 font-semibold text-slate-700">หมวดหลัก / บัญชีแม่:</label>
                              <div className="col-span-8 grid grid-cols-2 gap-1.5">
                                <select
                                  value={coaForm.account_type}
                                  disabled={lockStructural}
                                  onChange={(e) => {
                                    const nextType = e.target.value;
                                    const nextSide = ACCOUNT_TYPE_META[nextType]?.defaultSide || 'debit';
                                    setCoaForm((prev) => ({
                                      ...prev,
                                      account_type: nextType,
                                      normal_side: nextSide,
                                      parent_code: ''
                                    }));
                                  }}
                                  className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                  <option value="asset">10000 - สินทรัพย์</option>
                                  <option value="liability">20000 - หนี้สิน</option>
                                  <option value="equity">30000 - ส่วนของผู้ถือหุ้น</option>
                                  <option value="revenue">40000 - รายได้</option>
                                  <option value="expense">50000 - ค่าใช้จ่าย</option>
                                </select>
                                <select
                                  value={coaForm.parent_code}
                                  disabled={Boolean(activeAcc?.is_system)}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, parent_code: e.target.value }))}
                                  className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                  <option value="">(ระดับบนสุด)</option>
                                  {controlAccountOptions.map((p) => (
                                    <option key={p.code} value={p.code}>
                                      {p.code} - {p.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-center gap-2">
                              <label className="col-span-4 font-semibold text-slate-700">
                                รหัสบัญชี: <span className="text-rose-500">*</span>
                              </label>
                              <div className="col-span-8">
                                <input
                                  type="text"
                                  value={coaForm.code}
                                  disabled={!canWrite || lockStructural}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, code: e.target.value }))}
                                  placeholder="เช่น 52012"
                                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold disabled:bg-slate-100 disabled:text-slate-600"
                                  required
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-center gap-2">
                              <label className="col-span-4 font-semibold text-slate-700">
                                ชื่อบัญชี: <span className="text-rose-500">*</span>
                              </label>
                              <div className="col-span-8">
                                <input
                                  type="text"
                                  value={coaForm.name}
                                  disabled={!canWrite}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, name: e.target.value }))}
                                  placeholder="ระบุชื่อผังบัญชีภาษาไทย"
                                  className="w-full px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100"
                                  required
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-12 items-start gap-2">
                              <label className="col-span-4 font-semibold text-slate-700 pt-1.5">คำอธิบายบัญชี:</label>
                              <div className="col-span-8">
                                <textarea
                                  rows={2}
                                  value={coaForm.notes}
                                  disabled={!canWrite}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, notes: e.target.value }))}
                                  placeholder="คำอธิบายหรือเงื่อนไขการลงบัญชี..."
                                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 disabled:bg-slate-100"
                                />
                              </div>
                            </div>

                            <div className="space-y-2 pt-1">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={showEnDesc}
                                  disabled={!canWrite}
                                  onChange={(e) => setShowEnDesc(e.target.checked)}
                                  className="rounded border-slate-300 text-sky-600"
                                />
                                <span className="font-medium text-slate-700">คำอธิบายภาษาอังกฤษ</span>
                              </label>

                              {showEnDesc && (
                                <input
                                  type="text"
                                  value={coaForm.name_en}
                                  disabled={!canWrite}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, name_en: e.target.value }))}
                                  placeholder="English Account Name / Description"
                                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300"
                                />
                              )}

                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={coaForm.is_control}
                                  disabled={!canWrite || lockStructural}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, is_control: e.target.checked }))}
                                  className="rounded border-slate-300 text-sky-600 disabled:opacity-60"
                                />
                                <span className="font-medium text-slate-700">
                                  สร้างเป็นบัญชีคุม (โฟลเดอร์รวมยอด ไม่ใช้ลงรายการ Dr/Cr โดยตรง)
                                </span>
                              </label>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ประเภทย่อยงบการเงิน</label>
                                <select
                                  value={coaForm.sub_type}
                                  disabled={!canWrite}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, sub_type: e.target.value }))}
                                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white"
                                >
                                  <option value="">-- ไม่ระบุ --</option>
                                  {SUB_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">ด้านบัญชีปกติ</label>
                                <select
                                  value={coaForm.normal_side}
                                  disabled={!canWrite || lockStructural}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, normal_side: e.target.value }))}
                                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100"
                                >
                                  <option value="debit">Dr เดบิต</option>
                                  <option value="credit">Cr เครดิต</option>
                                </select>
                              </div>
                            </div>

                            {activeAcc && !activeAcc.is_system && (
                              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={coaForm.is_active}
                                  disabled={!canWrite}
                                  onChange={(e) => setCoaForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                                  className="rounded border-slate-300 text-emerald-600"
                                />
                                <span className="font-medium text-slate-700">เปิดใช้งานรหัสบัญชีนี้</span>
                              </label>
                            )}
                          </div>

                          {canWrite && (
                            <div className="shrink-0 px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                              <div>
                                {canDeleteActive && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAccount(activeAcc)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 font-semibold text-xs cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> ลบบัญชี
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {inspectorMode === 'create' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const prevAcc = accountByCode.get(selectedCode) || accounts[0];
                                      if (prevAcc) selectAccountForInspector(prevAcc);
                                    }}
                                    className="btn-secondary py-1.5! min-h-8!"
                                  >
                                    ยกเลิก
                                  </button>
                                )}
                                <button
                                  type="submit"
                                  disabled={coaSaving}
                                  className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-1.5! min-h-8!"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {coaSaving
                                    ? 'กำลังบันทึก...'
                                    : inspectorMode === 'create'
                                    ? 'สร้างผังบัญชี'
                                    : 'บันทึกการแก้ไข'}
                                </button>
                              </div>
                            </div>
                          )}
                        </form>
                      );
                    })()}
                  </div>
                  )}
                </div>
              ) : (
                /* TABLE VIEW (Summary & Roll-up Balances) */
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 px-3 w-36">รหัสบัญชี</th>
                        <th className="py-2 px-3">ชื่อบัญชี (ไทย / อังกฤษ)</th>
                        <th className="py-2 px-3 w-48">หมวด / ประเภทย่อย</th>
                        <th className="py-2 px-3 w-24 text-center">ด้านปกติ</th>
                        <th className="py-2 px-3 w-24 text-center">รายการ GL</th>
                        <th className="py-2 px-3 w-36 text-right">ยอดคงเหลือ / สะสม</th>
                        <th className="py-2 px-3 w-20 text-center">สถานะ</th>
                        <th className="py-2 px-3 w-28 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            ไม่พบรหัสบัญชีตามเงื่อนไขที่ค้นหา
                          </td>
                        </tr>
                      ) : (
                        activeRows.map((a) => {
                          const typeMeta = ACCOUNT_TYPE_META[a.account_type] || ACCOUNT_TYPE_META.expense;
                          const canDelete =
                            canWrite &&
                            !a.is_system &&
                            Number(a.any_line_count || 0) === 0 &&
                            Number(a.child_count || 0) === 0;
                          const shownBal = a.is_control ? a.rollup_balance : a.balance;
                          return (
                            <tr
                              key={a.id}
                              className={`hover:bg-slate-50/80 ${!a.is_active ? 'opacity-60 bg-slate-50/40' : ''}`}
                            >
                              <td className="py-2 px-3 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  {a.is_control ? (
                                    <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                  )}
                                  <span className="font-mono font-bold text-indigo-700 text-[12.5px]">{a.code}</span>
                                  {a.is_control && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[9.5px] font-semibold">
                                      คุม
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                <div className={a.is_control ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}>
                                  {a.name}
                                </div>
                                {(a.name_en || a.notes) && (
                                  <div className="text-[10.5px] text-slate-400 truncate max-w-md">
                                    {a.name_en}
                                    {a.name_en && a.notes ? ' • ' : ''}
                                    {a.notes}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3">
                                <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-semibold ${typeMeta.badge}`}>
                                  {typeMeta.short}
                                </span>
                                {a.sub_type && (
                                  <div className="text-[10.5px] text-slate-500 mt-0.5 truncate max-w-[11rem]">
                                    {SUB_TYPE_LABEL_MAP[a.sub_type] || a.sub_type}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono font-semibold ${
                                    a.normal_side === 'debit'
                                      ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {a.normal_side === 'debit' ? 'Dr เดบิต' : 'Cr เครดิต'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                {a.is_control ? (
                                  <span className="text-[10.5px] text-slate-400 font-mono">{a.rollup_tx_count || 0}</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setGlAccount(a.code);
                                      setTab('gl');
                                    }}
                                    title={`เปิดดูบัญชีแยกประเภท (GL) ของ ${a.code}`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums transition cursor-pointer ${
                                      a.tx_count > 0
                                        ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                    }`}
                                  >
                                    {a.tx_count}
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap tabular-nums">
                                <span className={Number(shownBal) < 0 ? 'text-rose-600' : Number(shownBal) > 0 ? 'text-slate-900' : 'text-slate-400'}>
                                  ฿{formatCurrency(shownBal || 0)}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                {a.is_active ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                    ใช้งาน
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-semibold">
                                    ปิดใช้งาน
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1">
                                  {!a.is_control && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setGlAccount(a.code);
                                        setTab('gl');
                                      }}
                                      title="ดูสมุดแยกประเภท (GL)"
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                    >
                                      <BookOpen className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canWrite && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          selectAccountForInspector(a);
                                          setCoaViewMode('tree');
                                        }}
                                        title="เปิดในแผงแก้ไขผังบัญชี"
                                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      {!a.is_system && (
                                        <button
                                          type="button"
                                          onClick={() => handleToggleAccountActive(a)}
                                          title={a.is_active ? 'ปิดการใช้งานรหัสบัญชี' : 'เปิดใช้งานรหัสบัญชี'}
                                          className={`p-1.5 rounded-lg cursor-pointer ${
                                            a.is_active
                                              ? 'text-slate-500 hover:text-amber-700 hover:bg-amber-50'
                                              : 'text-emerald-600 hover:bg-emerald-50'
                                          }`}
                                        >
                                          <Power className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {canDelete && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteAccount(a)}
                                          title="ลบรหัสบัญชี"
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-2xl space-y-2 text-xs">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-rose-600" />
                ล็อกปิดงวดบัญชีรายเดือน (Close Accounting Periods)
              </div>
              <p className="text-[11px] text-slate-500">
                งวดเดือนที่ปิดล็อกแล้วจะไม่สามารถบันทึก แก้ไข หรือยกเลิกรายการสมุดรายวันย้อนหลังได้ เพื่อรักษาความถูกต้องของงบการเงินและภาษี ภ.พ.30
              </p>
              <div className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                {periods.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">ยังไม่มีข้อมูลงวดบัญชี</div>
                ) : (
                  periods.map((p) => (
                    <div key={p.period_key} className="px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <span className="font-semibold text-slate-900">{formatThaiMonthYear(p.period_key)}</span>
                        {p.is_closed ? (
                          <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                            ปิดงวดแล้ว
                          </span>
                        ) : (
                          <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                            เปิดลงบัญชี
                          </span>
                        )}
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleTogglePeriod(p)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            p.is_closed ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                          }`}
                        >
                          {p.is_closed ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          {p.is_closed ? 'ปลดล็อกงวด' : 'ปิดงวดบัญชี'}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {((tab === 'coa' && coaViewMode === 'table') || ['journals', 'gl', 'tb', 'contract_pnl'].includes(tab)) && (
          <PaginationBar totalItems={activeTotal} currentPage={page} pageSize={pageSize} onPageChange={setPage} autoFit compact />
        )}
      </div>

      {/* Add / Edit Chart of Accounts Modal (Top-aligned per PPIT UI Design Guardrail) */}
      {coaModal && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-3 sm:pt-6 px-4 pb-6 overflow-y-auto bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={coaModal.mode === 'edit' ? 'แก้ไขรหัสบัญชี' : 'เพิ่มรหัสบัญชีใหม่'}
        >
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-emerald-600" />
                {coaModal.mode === 'edit'
                  ? `แก้ไขผังบัญชี (${coaModal.account?.code})`
                  : 'เพิ่มรหัสบัญชีใหม่ (Chart of Accounts)'}
              </h3>
              <button
                type="button"
                onClick={() => setCoaModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="p-5 space-y-3.5 text-xs">
              {(() => {
                const editingAcc = coaModal.mode === 'edit' ? coaModal.account : null;
                const lockStructural = Boolean(
                  editingAcc && (editingAcc.is_system || Number(editingAcc.any_line_count || 0) > 0)
                );
                const typeInfo = ACCOUNT_TYPE_META[coaForm.account_type] || ACCOUNT_TYPE_META.expense;

                return (
                  <>
                    {lockStructural && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 text-[11px]">
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          {editingAcc?.is_system
                            ? 'รหัสบัญชีมาตรฐานของระบบ (เชื่อม Auto-GL): สามารถปรับแก้ชื่อไทย/อังกฤษ ประเภทย่อย และหมายเหตุได้ แต่ล็อกรหัส หมวดหลัก และการปิดใช้งาน'
                            : 'รหัสบัญชีนี้มีรายการบันทึกสมุดรายวันแล้ว ระบบจึงล็อกรหัสบัญชี หมวดหลัก และด้านบัญชีปกติเพื่อป้องกันงบไม่สมดุล'}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">หมวดบัญชีหลัก (1–5) *</label>
                        <select
                          value={coaForm.account_type}
                          disabled={lockStructural}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const nextSide = ACCOUNT_TYPE_META[nextType]?.defaultSide || 'debit';
                            const nextSub = SUB_TYPE_OPTIONS.find((o) => o.types.includes(nextType))?.value || '';
                            setCoaForm((prev) => ({
                              ...prev,
                              account_type: nextType,
                              normal_side: nextSide,
                              sub_type: nextSub
                            }));
                          }}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="asset">1 - สินทรัพย์ (Asset)</option>
                          <option value="liability">2 - หนี้สิน (Liability)</option>
                          <option value="equity">3 - ส่วนของเจ้าของ / ทุน (Equity)</option>
                          <option value="revenue">4 - รายได้ (Revenue)</option>
                          <option value="expense">5 - ต้นทุนและค่าใช้จ่าย (Expense)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          รหัสบัญชี (แนะนำ {typeInfo.prefixHint}) *
                        </label>
                        <input
                          type="text"
                          value={coaForm.code}
                          disabled={lockStructural}
                          onChange={(e) => setCoaForm((prev) => ({ ...prev, code: e.target.value }))}
                          placeholder={`เช่น ${typeInfo.prefixHint.replace('xxx', '210')}`}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono font-bold disabled:bg-slate-100 disabled:text-slate-500"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ชื่อบัญชี (ภาษาไทย) *</label>
                        <input
                          type="text"
                          value={coaForm.name}
                          onChange={(e) => setCoaForm((prev) => ({ ...prev, name: e.target.value }))}
                          placeholder="เช่น ค่ารับรองลูกค้า / วัสดุสิ้นเปลือง"
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                          required
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ชื่อบัญชี (ภาษาอังกฤษ)</label>
                        <input
                          type="text"
                          value={coaForm.name_en}
                          onChange={(e) => setCoaForm((prev) => ({ ...prev, name_en: e.target.value }))}
                          placeholder="e.g. Entertainment Expense"
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ประเภทย่อย (สำหรับจัดหมวดงบการเงิน)</label>
                        <select
                          value={coaForm.sub_type}
                          onChange={(e) => setCoaForm((prev) => ({ ...prev, sub_type: e.target.value }))}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white"
                        >
                          <option value="">-- ไม่ระบุประเภทย่อย --</option>
                          {SUB_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">ด้านบัญชีปกติ (Normal Side) *</label>
                        <select
                          value={coaForm.normal_side}
                          disabled={lockStructural}
                          onChange={(e) => setCoaForm((prev) => ({ ...prev, normal_side: e.target.value }))}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="debit">Dr เดบิต (สินทรัพย์ / ค่าใช้จ่าย)</option>
                          <option value="credit">Cr เครดิต (หนี้สิน / ทุน / รายได้ / ค่าเสื่อมสะสม)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">หมายเหตุ / คำอธิบายการลงบัญชี</label>
                      <input
                        type="text"
                        value={coaForm.notes}
                        onChange={(e) => setCoaForm((prev) => ({ ...prev, notes: e.target.value }))}
                        placeholder="คำอธิบายเพิ่มเติมสำหรับฝ่ายบัญชี (ถ้ามี)"
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2 select-none cursor-pointer">
                      <input
                        type="checkbox"
                        checked={coaForm.is_active}
                        disabled={Boolean(editingAcc?.is_system)}
                        onChange={(e) => setCoaForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span className="font-semibold text-slate-700">
                        เปิดใช้งานรหัสบัญชีนี้ในการบันทึกรายการสมุดรายวัน
                      </span>
                    </label>
                  </>
                );
              })()}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setCoaModal(null)} className="btn-secondary">
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={coaSaving}
                  className="btn-primary bg-emerald-600 hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {coaSaving ? 'กำลังบันทึก...' : coaModal.mode === 'edit' ? 'บันทึกการแก้ไข' : 'เพิ่มรหัสบัญชี'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {coaImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-3 sm:pt-6 px-4 pb-6 overflow-y-auto bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="coa-import-title"
        >
          <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
              <div>
                <h2 id="coa-import-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-indigo-600" /> นำเข้าผังบัญชีจาก Excel
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  รองรับไฟล์ผังบัญชีหลายรูปแบบ เพิ่มบัญชีใหม่โดยไม่เปลี่ยนยอด GL หรือบัญชีระบบเดิม
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoaImportOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200"
                aria-label="ปิดหน้าต่างนำเข้าผังบัญชี"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div>
                <label htmlFor="coa-import-file" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  เลือกไฟล์ผังบัญชี (.xlsx)
                </label>
                <input
                  ref={coaImportInputRef}
                  id="coa-import-file"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleCoaImportFileChange}
                  className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-xl file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  ระบบจะไม่เปลี่ยนยอด GL, ไม่ลบบัญชีเดิม และไม่แก้รายละเอียดบัญชีมาตรฐาน
                </p>
              </div>

              {coaImportLoading && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800" role="status">
                  กำลังตรวจสอบไฟล์และลำดับบัญชีแม่...
                </div>
              )}

              {coaImportPreview && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-slate-500">บัญชีในไฟล์</div>
                      <div className="mt-1 text-lg font-bold tabular-nums">{coaImportPreview.total}</div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <div className="text-emerald-700">เพิ่มใหม่</div>
                      <div className="mt-1 text-lg font-bold text-emerald-800 tabular-nums">{coaImportPreview.create_count}</div>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <div className="text-amber-800">ปรับบัญชีแม่</div>
                      <div className="mt-1 text-lg font-bold text-amber-900 tabular-nums">{coaImportPreview.reparent_count}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-slate-500">ข้าม (มีอยู่แล้ว)</div>
                      <div className="mt-1 text-lg font-bold tabular-nums">{coaImportPreview.skip_count}</div>
                    </div>
                    <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
                      <div className="text-orange-800">สร้างรหัสบัญชีคุมทดแทน</div>
                      <div className="mt-1 text-lg font-bold text-orange-900 tabular-nums">{coaImportPreview.alias_count || 0}</div>
                    </div>
                  </div>

                  {coaImportPreview.source_format === 'accounting-export' && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                      ตรวจพบไฟล์ส่งออกผังบัญชี ระบบอนุมานบัญชีแม่และด้านบัญชีปกติจากรหัส/ประเภทบัญชี
                      และตั้งสถานะเป็นใช้งานเมื่อไฟล์ไม่มีข้อมูลสถานะ
                    </div>
                  )}

                  {coaImportPreview.aliases?.length > 0 && (
                    <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900">
                      <div className="font-bold mb-1">รหัสบัญชีคุมชนกับบัญชีระบบเดิม</div>
                      <ul className="list-disc pl-5 space-y-1">
                        {coaImportPreview.aliases.map((row) => (
                          <li key={`alias-${row.source_code}`}>
                            {row.source_code} → {row.code}: {row.name} — เก็บบัญชีเดิมและประวัติ GL ไว้
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {coaImportPreview.corrected_parent_count > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      ตรวจพบรหัส 51113, 51114 หรือ 51118 ที่ไม่ได้ระบุบัญชีแม่ ระบบจะแก้เป็น 51110 ก่อนนำเข้า
                    </div>
                  )}

                  {coaImportPreview.errors?.length > 0 && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">
                      <div className="font-bold mb-1">
                        พบข้อผิดพลาด ({coaImportPreview.error_count || coaImportPreview.errors.length}) — ยังนำเข้าไม่ได้
                      </div>
                      <ul className="list-disc pl-5 space-y-1">
                        {coaImportPreview.errors.map((error, index) => (
                          <li key={`${error.row}-${index}`}>
                            แถว {error.row}{error.code ? ` (${error.code})` : ''}: {error.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {coaImportPreview.rows?.length > 0 && (
                    <div
                      className="max-h-72 overflow-auto rounded-xl border border-slate-200"
                      role="region"
                      aria-label="ตัวอย่างบัญชีที่จะนำเข้า"
                      tabIndex={0}
                    >
                      <table className="w-full text-left text-xs">
                        <caption className="sr-only">ตัวอย่างบัญชีสูงสุด 20 รายการจากไฟล์นำเข้า</caption>
                        <thead className="sticky top-0 bg-slate-50 text-[11px] text-slate-500">
                          <tr>
                            <th scope="col" className="px-3 py-2">รหัสบัญชี</th>
                            <th scope="col" className="px-3 py-2">ชื่อบัญชี</th>
                            <th scope="col" className="px-3 py-2">บัญชีแม่</th>
                            <th scope="col" className="px-3 py-2">การดำเนินการ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {coaImportPreview.rows.slice(0, 20).map((row) => (
                            <tr key={row.code}>
                              <th scope="row" className="px-3 py-2 font-mono text-indigo-700">
                                {row.code}
                                {row.alias_of && (
                                  <span className="block text-[10px] font-sans font-medium text-orange-700">
                                    แทนรหัส {row.source_code}
                                  </span>
                                )}
                              </th>
                              <td className="px-3 py-2">{row.name}</td>
                              <td className="px-3 py-2 font-mono">{row.parent_code || '-'}</td>
                              <td className="px-3 py-2">
                                {row.corrected_parent ? 'แก้บัญชีแม่อัตโนมัติ' :
                                  row.action === 'create' ? 'เพิ่มบัญชี' :
                                  row.action === 'reparent' ? 'ปรับบัญชีแม่' : 'ข้าม (มีแล้ว)'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {coaImportPreview.total > 20 && (
                        <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                          แสดงตัวอย่าง 20 จาก {coaImportPreview.total} บัญชี
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setCoaImportOpen(false)} className="btn-secondary" disabled={coaImportApplying}>
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleCoaImportApply}
                disabled={
                  !coaImportFile ||
                  !coaImportPreview?.valid ||
                  coaImportApplying ||
                  coaImportLoading ||
                  Number(coaImportPreview.create_count || 0) + Number(coaImportPreview.reparent_count || 0) === 0
                }
                className="btn-primary bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
              >
                {coaImportApplying ? 'กำลังนำเข้า...' : 'ยืนยันนำเข้าผังบัญชี'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual JV Modal */}
      {jvModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="บันทึกรายวันทั่วไป">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-md animate-modal-in">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-900">บันทึกสมุดรายวันทั่วไป (Manual Journal Voucher)</h3>
              <button type="button" onClick={() => setJvModal(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateJv} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">วันที่ลงบัญชี *</label>
                  <ThaiDateInput
                    value={jvForm.entry_date}
                    onChange={(e) => setJvForm({ ...jvForm, entry_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">คำอธิบายรายการ *</label>
                  <input
                    type="text"
                    value={jvForm.description}
                    onChange={(e) => setJvForm({ ...jvForm, description: e.target.value })}
                    placeholder="เช่น ปรับปรุงบัญชี / เบิกเงินสดย่อย"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px]">
                      <th className="py-1.5 px-2">รหัสบัญชี</th>
                      <th className="py-1.5 px-2 w-28 text-right">เดบิต (Dr)</th>
                      <th className="py-1.5 px-2 w-28 text-right">เครดิต (Cr)</th>
                      <th className="py-1.5 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {jvForm.lines.map((l, idx) => (
                      <tr key={idx} className="border-b border-slate-100">
                        <td className="p-1.5">
                          <select
                            value={l.account_code}
                            onChange={(e) =>
                              setJvForm((p) => ({
                                ...p,
                                lines: p.lines.map((x, i) => (i === idx ? { ...x, account_code: e.target.value } : x))
                              }))
                            }
                            className="w-full px-2 py-1 rounded border border-slate-300 bg-white"
                          >
                            {accounts
                              .filter((a) => (!a.is_control && a.is_active !== 0) || a.code === l.account_code)
                              .map((a) => (
                                <option key={a.code} value={a.code}>
                                  {a.code} - {a.name}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={l.debit}
                            onChange={(e) =>
                              setJvForm((p) => ({
                                ...p,
                                lines: p.lines.map((x, i) => (i === idx ? { ...x, debit: e.target.value, credit: '' } : x))
                              }))
                            }
                            className="w-full px-2 py-1 text-right font-mono tabular-nums rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={l.credit}
                            onChange={(e) =>
                              setJvForm((p) => ({
                                ...p,
                                lines: p.lines.map((x, i) => (i === idx ? { ...x, credit: e.target.value, debit: '' } : x))
                              }))
                            }
                            className="w-full px-2 py-1 text-right font-mono tabular-nums rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            disabled={jvForm.lines.length <= 2}
                            onClick={() => setJvForm((p) => ({ ...p, lines: p.lines.filter((_, i) => i !== idx) }))}
                            className="text-rose-500 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setJvForm((p) => ({ ...p, lines: [...p.lines, { account_code: '53990', description: '', debit: '', credit: '' }] }))
                  }
                  className="btn-secondary py-1! min-h-7!"
                >
                  + เพิ่มบรรทัด
                </button>
                <div className="font-mono font-bold">
                  Dr ฿{formatCurrency(jvSumDr)} | Cr ฿{formatCurrency(jvSumCr)}{' '}
                  <span className={Math.abs(jvSumDr - jvSumCr) < 0.01 && jvSumDr > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                    ({Math.abs(jvSumDr - jvSumCr) < 0.01 && jvSumDr > 0 ? 'สมดุล' : 'ยังไม่สมดุล'})
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setJvModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> บันทึกลงบัญชี
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Journal Voucher Detail Modal */}
      {jvDetailModal && (() => {
        const d = jvDetailModal.data || {};
        const isVoid = d.status === 'void';
        const srcMeta = JOURNAL_SOURCE_META[d.source_type] || {
          label: d.source_type || 'ทั่วไป',
          cls: 'bg-slate-100 text-slate-600 border-slate-200'
        };
        const canVoid = canWrite && !isVoid && ['manual', 'opening_balance', 'reversal'].includes(d.source_type);
        const canReverse = canWrite && !isVoid && d.status === 'posted' && d.source_type !== 'reversal' && !d.reversed_by_entry_no;
        return (
          <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label={`รายละเอียดใบสำคัญ ${d.entry_no || ''}`}>
            <div className="bg-white rounded-3xl shadow-2xl modal-panel-hd-lg flex flex-col overflow-hidden border border-slate-200">
              <div className="modal-header-hd flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-bold text-emerald-700 text-sm">{d.entry_no}</span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${srcMeta.cls}`}>
                    {srcMeta.label}
                  </span>
                  {d.reversed_by_entry_no && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700/60">
                      กลับรายการแล้ว ({d.reversed_by_entry_no})
                    </span>
                  )}
                  {isVoid && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-rose-100 text-rose-700 border-rose-200">
                      ยกเลิกแล้ว
                    </span>
                  )}
                </div>
                <button type="button" onClick={() => setJvDetailModal(null)} className="p-1.5 rounded-lg hover:bg-slate-200 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div>
                    <div className="text-[10px] text-slate-500">วันที่ลงบัญชี</div>
                    <div className="font-semibold text-slate-900">{formatThaiDate(d.entry_date)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">เลขที่อ้างอิงเอกสารต้นทาง</div>
                    <div className="font-mono font-semibold text-indigo-700">{d.reference_no || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">คู่ค้า / หน่วยงาน</div>
                    <div className="font-semibold text-slate-900 truncate" title={d.contact_name || ''}>{d.contact_name || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">ผู้บันทึก</div>
                    <div className="font-semibold text-slate-900">{d.created_by_name || '-'}</div>
                  </div>
                  <div className="col-span-2 sm:col-span-4 border-t border-slate-200 pt-2">
                    <div className="text-[10px] text-slate-500">คำอธิบายรายการ</div>
                    <div className="font-semibold text-slate-900">{d.description}</div>
                    {d.contract_no && (
                      <div className="mt-1 text-[11px] text-indigo-700 font-mono">ผูกสัญญา: {d.contract_no}</div>
                    )}
                    {d.contact_tax_id && (
                      <div className="mt-0.5 text-[11px] text-slate-500 font-mono">เลขประจำตัวผู้เสียภาษี: {d.contact_tax_id}</div>
                    )}
                  </div>
                </div>
                {jvDetailModal.loading && (
                  <div className="text-[11px] text-slate-400">กำลังโหลดข้อมูลเอกสารอ้างอิง...</div>
                )}
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 px-3">ผังบัญชี / คำอธิบาย</th>
                        <th className="py-2 px-3 text-right w-32">เดบิต (Dr)</th>
                        <th className="py-2 px-3 text-right w-32">เครดิต (Cr)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(d.lines || []).map((l) => {
                        const isDr = Number(l.debit) > 0;
                        return (
                          <tr key={l.id || `${l.account_code}-${l.line_no}`}>
                            <td className={`py-1.5 px-3 ${isDr ? 'pl-3' : 'pl-8'}`}>
                              <span className={`font-mono font-semibold mr-1.5 ${isDr ? 'text-indigo-700' : 'text-emerald-700'}`}>
                                {l.account_code}
                              </span>
                              <span className="text-slate-800">{l.account_name}</span>
                              {l.description && <div className="text-[10px] text-slate-400">{l.description}</div>}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums">{isDr ? formatCurrency(l.debit) : ''}</td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums">{!isDr && Number(l.credit) > 0 ? formatCurrency(l.credit) : ''}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold">
                        <td className="py-2 px-3">รวม</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(d.total_debit)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(d.total_credit)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
              <div className="modal-footer-hd flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrintJvDoc(d)}
                    className="btn-secondary py-1.5! min-h-8! text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                  </button>
                  {canReverse && (
                    <button
                      type="button"
                      onClick={() => openReverseModal(d)}
                      className="btn-secondary py-1.5! min-h-8! text-xs border-violet-200 text-violet-700 hover:bg-violet-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> กลับรายการ (JV)
                    </button>
                  )}
                  {canVoid && (
                    <button
                      type="button"
                      onClick={() => setVoidJournalTarget(d)}
                      className="btn-secondary py-1.5! min-h-8! text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> ยกเลิกใบสำคัญ
                    </button>
                  )}
                </div>
                <button type="button" onClick={() => setJvDetailModal(null)} className="btn-secondary py-1.5! min-h-8! text-xs">
                  ปิด
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Reverse Journal Modal */}
      {reverseModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label={`กลับรายการ ${reverseModal.entry?.entry_no || ''}`}>
          <form
            onSubmit={handleConfirmReverse}
            className="bg-white rounded-3xl shadow-2xl modal-panel-hd-lg flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="modal-header-hd flex items-center justify-between gap-2 border-b border-slate-200 bg-violet-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  กลับรายการสมุดรายวัน ({reverseModal.entry?.entry_no})
                </h3>
                <p className="text-[11px] text-slate-500">
                  ระบบจะสร้างใบสำคัญทั่วไป (JV) ใบใหม่โดยสลับข้าง เดบิต ↔ เครดิต โดยไม่ลบหรือแก้ไขใบเดิม
                </p>
              </div>
              <button type="button" onClick={() => setReverseModal(null)} className="p-1.5 rounded-lg hover:bg-slate-200 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">วันที่กลับรายการ *</label>
                  <ThaiDateInput
                    value={reverseModal.entry_date}
                    onChange={(e) => setReverseModal((p) => ({ ...p, entry_date: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">คำอธิบายรายการกลับ *</label>
                  <input
                    type="text"
                    value={reverseModal.description}
                    onChange={(e) => setReverseModal((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  ตัวอย่างคู่บัญชีหลังกลับข้าง (Dr ↔ Cr)
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                      <th className="py-1.5 px-3">บัญชี</th>
                      <th className="py-1.5 px-3 text-right w-32">เดบิตใหม่ (Dr)</th>
                      <th className="py-1.5 px-3 text-right w-32">เครดิตใหม่ (Cr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...(reverseModal.entry?.lines || [])]
                      .sort((a, b) => (Number(b.credit) > 0 ? 1 : 0) - (Number(a.credit) > 0 ? 1 : 0))
                      .map((l) => {
                      const newDr = Number(l.credit) || 0;
                      const newCr = Number(l.debit) || 0;
                      return (
                        <tr key={l.id || `${l.account_code}-${l.line_no}`}>
                          <td className={`py-1.5 px-3 ${newDr > 0 ? 'pl-3' : 'pl-8'}`}>
                            <span className="font-mono font-semibold text-violet-700 mr-1.5">{l.account_code}</span>
                            <span>{l.account_name}</span>
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums">{newDr > 0 ? formatCurrency(newDr) : ''}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums">{newCr > 0 ? formatCurrency(newCr) : ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer-hd flex justify-end gap-2 border-t border-slate-200 bg-white">
              <button type="button" onClick={() => setReverseModal(null)} className="btn-secondary">ยกเลิก</button>
              <button
                type="submit"
                disabled={reverseModal.saving}
                className="btn-primary bg-violet-600 hover:bg-violet-700 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {reverseModal.saving ? 'กำลังสร้างใบสำคัญกลับรายการ...' : 'ยืนยันกลับรายการ (สร้าง JV)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Journal Voucher A4 Print Modal (Direct 5-book A4 Voucher) */}
      {printJvDoc && (
        <PurchaseGrPrintModal mode="JV" doc={printJvDoc} docId={printJvDoc.id} onClose={() => setPrintJvDoc(null)} notify={notify} />
      )}
      <ConfirmModal
        open={Boolean(voidJournalTarget)}
        title="ยืนยันการยกเลิกใบสำคัญสมุดรายวัน"
        targetLabel={voidJournalTarget?.entry_no}
        message={`ต้องการยกเลิกใบสำคัญ "${voidJournalTarget?.entry_no || ''} — ${voidJournalTarget?.description || ''}" ใช่หรือไม่?`}
        impact="สถานะใบสำคัญจะเปลี่ยนเป็นยกเลิก (void) และไม่ถูกนำไปคำนวณในงบทดลอง งบกำไรขาดทุน หรือยอดคงเหลือแยกประเภท"
        confirmLabel={voidJournalBusy ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิกใบสำคัญ'}
        tone="danger"
        onConfirm={handleConfirmVoidJournal}
        onCancel={() => {
          if (!voidJournalBusy) setVoidJournalTarget(null);
        }}
      />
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
