import React, { useEffect, useRef, useState } from 'react';
import {
  Users,
  Settings,
  KeyRound,
  Plus,
  Trash2,
  Shield,
  UserCheck,
  X,
  Hash,
  Pencil,
  Upload,
  Image as ImageIcon,
  Database,
  Download,
  History,
  Search,
  FileSpreadsheet,
  BellRing,
  Send,
  Cpu,
  Fingerprint,
  LogOut,
  Eye,
  EyeOff,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  CreditCard,
  Wifi,
  Ban,
  Landmark,
  Printer,
  SlidersHorizontal
} from 'lucide-react';
import { apiRequest, getToken, openWithTicket, setToken } from '../api';
import {
  ROLE_META,
  ERP_PRIMARY_ROLES,
  WORKSPACE_PERMISSIONS,
  PAGE_PERMISSIONS,
  ACTION_PERMISSIONS,
  getPermissionDefaults,
  getRoleMeta
} from '../utils/permissions';
import {
  detectPasskeyCapabilities,
  registerPasskey,
  syncAcceptedCredentials,
  syncCurrentUserDetails
} from '../utils/passkey';
import ThaiAddressFields from '../components/ThaiAddressFields';
import { formatThaiAddress, parseStreetLine, parseThaiAddress } from '../utils/address';
import { checkCardAgentStatus, readThaiIdFromAgent } from '../utils/authCards';
import PaginationBar, { useAutoFitPageSize } from '../components/PaginationBar';
import PrintTemplatesManager from '../../../ppit-sale/client/components/PrintTemplatesManager';
import { notifyCentralUpdate, SALE_MENU_CATALOG, parseSaleMenuVisibility, parseCompanyBankAccounts } from '../utils/centralData';
import { setAppLang } from '../utils/i18n';
import ThaiDateInput from '../components/ThaiDateInput';
import { formatThaiDateTime } from '../utils/format';

const ACTION_BADGE = {
  CREATE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UPDATE: 'bg-sky-50 text-sky-700 border-sky-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
  APPROVE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  BACKUP: 'bg-amber-50 text-amber-700 border-amber-200',
  IMPORT: 'bg-purple-50 text-purple-700 border-purple-200',
  LOGIN: 'bg-slate-100 text-slate-600 border-slate-200'
};

function formatEpochThai(ms) {
  if (!ms) return '';
  const res = formatThaiDateTime(Number(ms));
  return res === '-' ? '' : res;
}

export default function UsersSettingsPage({ currentUser, notify, onUserUpdated, initialSection = 'system', defaultSubTab = '' }) {
  const isAdmin = currentUser?.role === 'admin';
  const isSaleSettings = initialSection === 'sale';
  const isAccountSettings = initialSection === 'accounts';
  const [activeTab, setActiveTab] = useState(() => (isAdmin && !isAccountSettings ? 'org' : 'users')); // 'org' | 'users' | 'backup_audit'
  const [orgSubTab, setOrgSubTab] = useState('company'); // 'company' | 'categories' | 'notify' | 'ai'
  const [usersSubTab, setUsersSubTab] = useState(() => (currentUser?.role === 'admin' ? 'manage' : 'profile')); // 'profile' | 'cards' | 'manage'
  const [backupSubTab, setBackupSubTab] = useState('backup'); // 'backup' | 'wipe' | 'audit'
  const [catPage, setCatPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const [backupPage, setBackupPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [passkeyPage, setPasskeyPage] = useState(1);
  const [cardsPage, setCardsPage] = useState(1);
  const [saleResetPage, setSaleResetPage] = useState(1);
  const catWrapRef = useRef(null);
  const usersWrapRef = useRef(null);
  const backupWrapRef = useRef(null);
  const auditWrapRef = useRef(null);
  const catPageSize = useAutoFitPageSize(catWrapRef, {
    rowHeight: 42,
    headerHeight: 36,
    buffer: 8,
    minRows: 4,
    watch: `${activeTab}_${orgSubTab}`
  });
  const usersPageSize = useAutoFitPageSize(usersWrapRef, {
    rowHeight: 54,
    headerHeight: 36,
    buffer: 8,
    minRows: 4,
    watch: `${activeTab}_${usersSubTab}`
  });
  const backupPageSize = useAutoFitPageSize(backupWrapRef, {
    rowHeight: 44,
    headerHeight: 0,
    buffer: 8,
    minRows: 3,
    watch: `${activeTab}_${backupSubTab}`
  });
  const auditPageSize = useAutoFitPageSize(auditWrapRef, {
    rowHeight: 40,
    headerHeight: 36,
    buffer: 8,
    minRows: 4,
    watch: `${activeTab}_${backupSubTab}`
  });
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [docSequences, setDocSequences] = useState([]);
  const [seqSavingType, setSeqSavingType] = useState('');
  const [sysInfo, setSysInfo] = useState(null);
  const [backups, setBackups] = useState([]);
  const [backupSettings, setBackupSettings] = useState({ auto_enabled: true, extra_dir: '' });
  const [backupRunning, setBackupRunning] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [resetCategories, setResetCategories] = useState([]);
  const [loadingResetSummary, setLoadingResetSummary] = useState(false);
  const [selectedResetKeys, setSelectedResetKeys] = useState([]);
  const [deleteUploadsOnReset, setDeleteUploadsOnReset] = useState(false);
  const [resetModal, setResetModal] = useState(null);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetDoubleConfirm, setResetDoubleConfirm] = useState(false);
  const [resetRunning, setResetRunning] = useState(false);
  const [aiCfg, setAiCfg] = useState({
    ai_enabled: true,
    ai_provider: 'ollama',
    ai_base_url: 'http://100.125.54.90:11434',
    ai_text_model: 'gemma3:latest',
    ai_fast_model: 'gemma3:latest',
    ai_sale_chat_provider: 'global',
    ai_sale_chat_model: 'gemma3:latest',
    ai_sale_voice_model: 'openthai/openthai2.0-qwen3.8-27b',
    ai_sale_model: 'openthai/openthai2.0-qwen3.8-27b',
    ai_vision_model: 'gemma3:latest',
    ai_embed_model: 'bge-m3',
    ai_timeout_sec: 90,
    ai_whisper_url: '',
    ai_searxng_url: 'http://100.125.54.90:8888',
    ai_gemini_base_url: 'https://generativelanguage.googleapis.com/v1beta',
    ai_gemini_api_key: '',
    ai_gemini_has_key: false,
    ai_gemini_model: 'gemini-2.5-flash',
    online: false,
    models: [],
    reindexStatus: { indexedCount: 0, running: false }
  });
  const [pullModelName, setPullModelName] = useState('');
  const [aiPullStatus, setAiPullStatus] = useState(null);
  const [aiTesting, setAiTesting] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditFacets, setAuditFacets] = useState({ actions: [], entities: [], usernames: [] });
  const [auditQ, setAuditQ] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditEntity, setAuditEntity] = useState('');
  const [auditDateFrom, setAuditDateFrom] = useState('');
  const [auditDateTo, setAuditDateTo] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(false);

  const [notifyCfg, setNotifyCfg] = useState({
    notify_enabled: false,
    notify_channel: 'telegram',
    telegram_bot_token: '',
    telegram_chat_id: '',
    telegram_approval_enabled: true,
    telegram_approver_user_ids: '',
    line_channel_token: '',
    line_target_id: '',
    notify_hour: '8',
    notify_last_sent_date: '',
    app_public_url: 'https://183.89.207.216:3443'
  });
  const [testingNotify, setTestingNotify] = useState(false);

  const [settings, setSettings] = useState({
    company_name: '',
    company_address: '',
    company_address_line: '',
    company_address_no: '',
    company_address_building: '',
    company_address_moo: '',
    company_address_soi: '',
    company_address_road: '',
    company_address_subdistrict: '',
    company_address_district: '',
    company_address_province: '',
    company_address_postal_code: '',
    company_phone: '',
    company_email: '',
    company_tax_id: '',
    company_logo: '',
    company_stamp: '',
    outgoing_prefix: 'PPIT',
    outgoing_code_separator: '',
    alert_days_before: '30',
    webauthn_rp_id: '',
    approval_require_mfa: 'optional',
    company_branch: 'สำนักงานใหญ่',
    company_bank_name: '',
    company_bank_branch: '',
    company_bank_account_no: '',
    company_bank_account_name: '',
    company_promptpay_id: '',
    company_bank_accounts: '[]',
    sale_prefix: 'PPIT',
    sale_default_qt_terms: '',
    sale_default_iv_terms: '',
    sale_menu_visibility: '',
    app_language: 'th'
  });

  const [userModal, setUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    full_name: '',
    role: 'staff',
    department: ''
  });
  const [userPermForm, setUserPermForm] = useState(() => getPermissionDefaults('staff'));
  const [savingUser, setSavingUser] = useState(false);

  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ code: '', name: '', next_seq: 1 });

  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });
  const [showPwd, setShowPwd] = useState({ current: false, next: false });
  const [profileName, setProfileName] = useState(currentUser?.full_name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passkeyState, setPasskeyState] = useState({
    loading: true,
    supported: false,
    rpId: '',
    userId: '',
    reason: '',
    message: '',
    credentials: []
  });
  const [passkeyCaps, setPasskeyCaps] = useState({ supported: false, platformAuthenticator: false, conditionalGet: false });
  const [passkeyName, setPasskeyName] = useState('');
  const [passkeyBusy, setPasskeyBusy] = useState(false);

  const [companyTaxBusy, setCompanyTaxBusy] = useState(false);
  const [companyTaxInfo, setCompanyTaxInfo] = useState(null);

  useEffect(() => {
    if (isSaleSettings) {
      setActiveTab('org');
      setOrgSubTab(defaultSubTab || 'sale_bank');
    }
  }, [isSaleSettings, defaultSubTab]);

  // Employee NFC / Thai National ID Auth Cards management
  const [authCardsTargetUid, setAuthCardsTargetUid] = useState('');
  const [authCards, setAuthCards] = useState([]);
  const [authCardsHasPin, setAuthCardsHasPin] = useState(false);
  const [authCardsLoading, setAuthCardsLoading] = useState(false);
  const [newCardType, setNewCardType] = useState('nfc');
  const [newCardUid, setNewCardUid] = useState('');
  const [newCardMasked, setNewCardMasked] = useState('');
  const [newCardLabel, setNewCardLabel] = useState('');
  const [addingCard, setAddingCard] = useState(false);
  const [cardAgentInfo, setCardAgentInfo] = useState({ checked: false, running: false, readers: [] });
  const [readingNewThaiId, setReadingNewThaiId] = useState(false);

  async function loadAll() {
    const isSaleWs = typeof window !== 'undefined' && (window.location.pathname.startsWith('/sale') || document.body.dataset.ppitWorkspace === 'sale');
    try {
      const [sRes, cRes, seqRes] = await Promise.all([
        apiRequest(isSaleWs ? '/api/sale/settings' : '/api/settings'),
        isSaleWs ? Promise.resolve({ data: [] }) : apiRequest('/api/outgoing-categories'),
        apiRequest('/api/erp/document-sequences').catch(() => ({ data: [] }))
      ]);
      if (Array.isArray(seqRes?.data)) setDocSequences(seqRes.data);
      if (sRes.settings) {
        const s = { ...sRes.settings };
        const hasStructured = Boolean(
          s.company_address_line ||
            s.company_address_no ||
            s.company_address_building ||
            s.company_address_moo ||
            s.company_address_soi ||
            s.company_address_road ||
            s.company_address_subdistrict ||
            s.company_address_district ||
            s.company_address_province ||
            s.company_address_postal_code
        );
        const hasGranularStreet = Boolean(
          s.company_address_no ||
            s.company_address_building ||
            s.company_address_soi ||
            s.company_address_road
        );
        if (!hasStructured && s.company_address) {
          const parsed = parseThaiAddress(s.company_address);
          s.company_address_line = parsed.address_line;
          s.company_address_no = parsed.house_no;
          s.company_address_building = parsed.building;
          s.company_address_moo = parsed.moo;
          s.company_address_soi = parsed.soi;
          s.company_address_road = parsed.road;
          s.company_address_subdistrict = parsed.subdistrict;
          s.company_address_district = parsed.district;
          s.company_address_province = parsed.province;
          s.company_address_postal_code = parsed.postal_code;
        } else if (!hasGranularStreet && s.company_address_line) {
          const street = parseStreetLine(s.company_address_line);
          s.company_address_no = street.house_no;
          s.company_address_building = street.building;
          s.company_address_soi = street.soi;
          s.company_address_road = street.road;
        }
        setSettings((prev) => ({ ...prev, ...s }));
      }
      setCategories(cRes.data || []);
      if (isAdmin) {
        const [uRes, nRes, aiRes] = await Promise.all([
          apiRequest('/api/users'),
          apiRequest('/api/admin/notify-settings'),
          apiRequest('/api/admin/ai-settings').catch(() => null)
        ]);
        setUsers(uRes.data || []);
        if (nRes) setNotifyCfg((prev) => ({ ...prev, ...nRes }));
        if (aiRes) setAiCfg((prev) => ({ ...prev, ...aiRes }));
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function loadAuditLogs() {
    if (!isAdmin) return;
    setLoadingAudit(true);
    try {
      const params = new URLSearchParams();
      if (auditQ.trim()) params.set('q', auditQ.trim());
      if (auditAction) params.set('action', auditAction);
      if (auditEntity) params.set('entity_type', auditEntity);
      if (auditDateFrom) params.set('date_from', auditDateFrom);
      if (auditDateTo) params.set('date_to', auditDateTo);
      const [logRes, infoRes, bkRes, rstRes] = await Promise.all([
        apiRequest(`/api/audit-logs?${params.toString()}`),
        apiRequest('/api/admin/system-info'),
        apiRequest('/api/admin/backups'),
        apiRequest('/api/admin/data-reset/summary').catch(() => null)
      ]);
      setAuditLogs(logRes.data || []);
      if (logRes.facets) setAuditFacets(logRes.facets);
      setSysInfo(infoRes);
      setBackups(bkRes.backups || []);
      if (rstRes?.categories) setResetCategories(rstRes.categories);
      if (bkRes.settings) {
        setBackupSettings({
          auto_enabled: !!bkRes.settings.auto_enabled,
          extra_dir: bkRes.settings.extra_dir || ''
        });
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingAudit(false);
    }
  }

  async function loadResetSummary() {
    if (!isAdmin) return;
    setLoadingResetSummary(true);
    try {
      const res = await apiRequest('/api/admin/data-reset/summary');
      if (res?.categories) setResetCategories(res.categories);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingResetSummary(false);
    }
  }

  function toggleResetKey(key) {
    setSelectedResetKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function openResetModal(mode, keys) {
    setResetConfirmText('');
    setResetDoubleConfirm(false);
    setResetModal({ mode, keys });
  }

  async function handleConfirmDataReset(e) {
    e.preventDefault();
    const isSaleFactory = resetModal?.mode === 'sale_factory_reset';
    const expectedConfirm = isSaleFactory ? 'RESET SALE' : 'RESET';
    if (!resetModal || resetConfirmText.trim() !== expectedConfirm) return;
    if (isSaleFactory && !resetDoubleConfirm) return;
    setResetRunning(true);
    try {
      const res = await apiRequest('/api/admin/data-reset', {
        method: 'POST',
        body: {
          targets: resetModal.keys,
          confirm: resetConfirmText.trim(),
          delete_uploads: deleteUploadsOnReset
        }
      });
      setResetModal(null);
      setResetConfirmText('');
      setSelectedResetKeys([]);
      const totalCleared = Object.values(res.cleared || {}).reduce((acc, n) => acc + Number(n || 0), 0);
      notify(
        `ล้างข้อมูลสำเร็จ (${totalCleared.toLocaleString()} รายการ${
          res.deleted_files ? `, ลบไฟล์ ${res.deleted_files} ไฟล์` : ''
        }) • สำรองก่อนล้างที่ ${res.safety_backup}`
      );
      await Promise.all([loadResetSummary(), loadAll(), loadAuditLogs()]);
      notifyCentralUpdate('ANY');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setResetRunning(false);
    }
  }

  async function loadPasskeys() {
    try {
      const [res, clientCaps] = await Promise.all([
        apiRequest('/api/auth/passkeys'),
        detectPasskeyCapabilities()
      ]);
      setPasskeyCaps(clientCaps);
      setPasskeyState({
        loading: false,
        supported: Boolean(res.supported),
        rpId: res.rpId || '',
        userId: res.userId || '',
        reason: res.reason || '',
        message: res.message || '',
        credentials: res.credentials || []
      });
      await syncAcceptedCredentials(res.rpId, res.userId, res.credentials || []);
    } catch {
      setPasskeyState((prev) => ({ ...prev, loading: false }));
    }
  }

  useEffect(() => {
    setProfileName(currentUser?.full_name || '');
  }, [currentUser?.full_name]);

  useEffect(() => {
    loadAll();
    loadPasskeys();
    loadAuthCards();
  }, [isAdmin]);

  async function loadAuthCards(overrideUid) {
    setAuthCardsLoading(true);
    try {
      const uid = overrideUid !== undefined ? overrideUid : authCardsTargetUid;
      const qs = isAdmin && uid ? `?user_id=${encodeURIComponent(uid)}` : '';
      const res = await apiRequest(`/api/auth/cards${qs}`);
      setAuthCards(res.data || []);
      setAuthCardsHasPin(Boolean(res.hasPin));
    } catch {
      // ignore if user tab not permitted
    } finally {
      setAuthCardsLoading(false);
    }
  }

  async function refreshCardAgent() {
    const st = await checkCardAgentStatus();
    setCardAgentInfo({ checked: true, ...st });
  }

  async function handleReadNewThaiIdCard() {
    setReadingNewThaiId(true);
    try {
      const info = await readThaiIdFromAgent();
      setNewCardUid(info.cid);
      setNewCardMasked(`••••${info.last4}`);
      setCardAgentInfo((prev) => ({ ...prev, checked: true, running: true }));
      notify(`อ่านบัตรประชาชนลงท้าย ${info.last4} สำเร็จ — กด "ลงทะเบียนบัตร" เพื่อบันทึก`);
    } catch (err) {
      notify(err.message, 'error');
      refreshCardAgent();
    } finally {
      setReadingNewThaiId(false);
    }
  }

  async function handleRegisterAuthCard(e) {
    e.preventDefault();
    if (!newCardUid.trim()) {
      notify(newCardType === 'nfc' ? 'กรุณาแตะหรือกรอกรหัสบัตร NFC' : 'กรุณาอ่านบัตรประชาชนจากเครื่องอ่าน', 'error');
      return;
    }
    setAddingCard(true);
    try {
      const body = {
        card_type: newCardType,
        card_uid: newCardUid.trim(),
        card_label: newCardLabel.trim()
      };
      if (isAdmin && authCardsTargetUid) {
        body.target_user_id = parseInt(authCardsTargetUid, 10);
      }
      await apiRequest('/api/auth/cards', { method: 'POST', body });
      notify('ลงทะเบียนบัตรยืนยันตัวตนเรียบร้อยแล้ว (จัดเก็บแบบ HMAC Hash)');
      setNewCardUid('');
      setNewCardMasked('');
      setNewCardLabel('');
      await loadAuthCards();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setAddingCard(false);
    }
  }

  async function handleToggleAuthCard(card) {
    try {
      await apiRequest(`/api/auth/cards/${card.id}/toggle`, { method: 'PATCH' });
      notify(card.is_active ? 'ระงับใช้งานบัตรชั่วคราวแล้ว' : 'เปิดใช้งานบัตรอีกครั้งแล้ว');
      await loadAuthCards();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteAuthCard(card) {
    if (!window.confirm(`ยืนยันการลบบัตร "${card.card_label || card.last4_masked}" ออกจากระบบ?`)) return;
    try {
      await apiRequest(`/api/auth/cards/${card.id}`, { method: 'DELETE' });
      notify('ลบบัตรยืนยันตัวตนเรียบร้อยแล้ว');
      await loadAuthCards();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDownloadAgentFile(filename) {
    try {
      const token = getToken();
      const res = await fetch(`/api/auth/cards/agent-download/${encodeURIComponent(filename)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('ดาวน์โหลดไฟล์ไม่สำเร็จ');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    if (activeTab === 'backup_audit' && isAdmin) {
      loadAuditLogs();
    }
  }, [activeTab, auditAction, auditEntity, auditDateFrom, auditDateTo]);

  useEffect(() => {
    if (activeTab === 'org' && orgSubTab === 'data_reset' && isAdmin) {
      loadResetSummary();
    }
  }, [activeTab, orgSubTab, isAdmin]);

  async function handleRunBackupNow() {
    setBackupRunning(true);
    try {
      const r = await apiRequest('/api/admin/backups/run', { method: 'POST' });
      notify(`สำรองข้อมูลสำเร็จ: ${r.name}`);
      loadAuditLogs();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBackupRunning(false);
    }
  }

  async function handleSaveBackupSettings(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/backup-settings', { method: 'PUT', body: backupSettings });
      notify('บันทึกการตั้งค่าสำรองข้อมูลอัตโนมัติแล้ว');
      loadAuditLogs();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleRestoreFromServer(name) {
    const c = window.prompt(`คำเตือน: การกู้คืนจะเขียนทับข้อมูลปัจจุบันทั้งหมด (ระบบจะสำรองข้อมูลปัจจุบันไว้ให้ก่อนอัตโนมัติ)\nพิมพ์คำว่า RESTORE เพื่อยืนยันการกู้คืนจาก "${name}":`);
    if (c !== 'RESTORE') return;
    try {
      await apiRequest(`/api/admin/restore-from/${encodeURIComponent(name)}`, {
        method: 'POST',
        body: { confirm: 'RESTORE' }
      });
      notify('กู้คืนข้อมูลสำเร็จ กำลังรีโหลดระบบ...');
      setTimeout(() => window.location.reload(), 1000);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleRestoreUpload() {
    if (!restoreFile) return notify('กรุณาเลือกไฟล์ .db ก่อน', 'error');
    const c = window.prompt(`พิมพ์คำว่า RESTORE เพื่อยืนยันการกู้คืนจากไฟล์ "${restoreFile.name}":`);
    if (c !== 'RESTORE') return;
    try {
      const fd = new FormData();
      fd.append('confirm', 'RESTORE');
      fd.append('file', restoreFile);
      await apiRequest('/api/admin/restore', { method: 'POST', body: fd });
      notify('กู้คืนข้อมูลจากไฟล์สำเร็จ กำลังรีโหลดระบบ...');
      setTimeout(() => window.location.reload(), 1000);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDownloadBackup() {
    try {
      await openWithTicket('/api/admin/backup-db');
      setTimeout(() => loadAuditLogs(), 1200);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleExportAuditLogs() {
    try {
      await openWithTicket('/api/admin/export-audit-logs');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSaveNotify(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/notify-settings', { method: 'PUT', body: notifyCfg });
      notify('บันทึกการตั้งค่าแจ้งเตือน Telegram / LINE แล้ว');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleTestNotify() {
    setTestingNotify(true);
    try {
      await apiRequest('/api/admin/notify-settings', { method: 'PUT', body: notifyCfg });
      const res = await apiRequest('/api/admin/notify-test', { method: 'POST' });
      notify(`ส่งข้อความทดสอบสำเร็จผ่าน ${(res.channels || []).join(' & ')}`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setTestingNotify(false);
    }
  }

  const companyBanks = parseCompanyBankAccounts(settings);

  function updateCompanyBanks(nextList) {
    const cleaned = nextList.map((b, i) => ({
      id: b.id || `bank-${Date.now()}-${i}`,
      bank_name: b.bank_name || '',
      branch: b.branch || '',
      account_no: b.account_no || '',
      account_name: b.account_name || '',
      promptpay_id: b.promptpay_id || '',
      is_default: Boolean(b.is_default)
    }));
    if (cleaned.length > 0 && !cleaned.some((b) => b.is_default)) {
      cleaned[0].is_default = true;
    }
    const def = cleaned.find((b) => b.is_default) || cleaned[0] || {};
    setSettings((prev) => ({
      ...prev,
      company_bank_accounts: JSON.stringify(cleaned),
      company_bank_name: def.bank_name || '',
      company_bank_branch: def.branch || '',
      company_bank_account_no: def.account_no || '',
      company_bank_account_name: def.account_name || '',
      company_promptpay_id: def.promptpay_id || ''
    }));
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    const isSaleWs = typeof window !== 'undefined' && (window.location.pathname.startsWith('/sale') || document.body.dataset.ppitWorkspace === 'sale');
    try {
      await apiRequest(isSaleWs ? '/api/sale/settings' : '/api/settings', { method: 'PUT', body: settings });
      if (settings.app_language) setAppLang(settings.app_language);
      notify('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว');
      notifyCentralUpdate(isSaleWs ? 'SALE_SETTINGS' : 'SETTINGS');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleCompanyTaxLookup() {
    const digits = String(settings.company_tax_id || '').replace(/\D/g, '');
    if (digits.length !== 13) {
      notify('กรุณาระบุเลขประจำตัวผู้เสียภาษีให้ครบ 13 หลัก', 'error');
      return;
    }
    setCompanyTaxBusy(true);
    setCompanyTaxInfo(null);
    try {
      const res = await apiRequest(`/api/partners/lookup-tax-id/${digits}?skip_local=1`);
      setCompanyTaxInfo(res);
      if (res.found && res.data) {
        const d = res.data;
        const formattedAddr = formatThaiAddress(
          {
            house_no: d.address_no || '',
            building: d.address_building || '',
            moo: d.address_moo || '',
            soi: d.address_soi || '',
            road: d.address_road || '',
            address_line: d.address_line || '',
            subdistrict: d.address_subdistrict || '',
            district: d.address_district || '',
            province: d.province || '',
            postal_code: d.postal_code || ''
          },
          { multiline: true }
        );
        setSettings((prev) => ({
          ...prev,
          company_tax_id: digits,
          company_name: d.name || prev.company_name,
          company_address_no: d.address_no || '',
          company_address_building: d.address_building || '',
          company_address_moo: d.address_moo || '',
          company_address_soi: d.address_soi || '',
          company_address_road: d.address_road || '',
          company_address_line: d.address_line || '',
          company_address_subdistrict: d.address_subdistrict || '',
          company_address_district: d.address_district || '',
          company_address_province: d.province || '',
          company_address_postal_code: d.postal_code || '',
          company_address: formattedAddr
        }));
        notify('ดึงชื่อและที่อยู่องค์กรจาก DBD เรียบร้อยแล้ว (กด "บันทึกการตั้งค่า" เพื่อยืนยัน)');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setCompanyTaxBusy(false);
    }
  }

  function handleImageSettingUpload(fieldKey, label) {
    return (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        notify(`ไฟล์${label}ต้องมีขนาดไม่เกิน 2 MB`, 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSettings((prev) => ({ ...prev, [fieldKey]: reader.result }));
        }
      };
      reader.readAsDataURL(file);
    };
  }

  function openCreateCat() {
    setEditingCat(null);
    setCatForm({ code: '', name: '', next_seq: 1 });
    setCatModal(true);
  }

  function openEditCat(cat) {
    setEditingCat(cat);
    setCatForm({ code: cat.code, name: cat.name, next_seq: cat.next_seq || 1 });
    setCatModal(true);
  }

  async function handleSaveCat(e) {
    e.preventDefault();
    try {
      if (editingCat) {
        await apiRequest(`/api/outgoing-categories/${editingCat.id}`, { method: 'PUT', body: catForm });
        notify('แก้ไขหมวดหมู่หนังสือเรียบร้อยแล้ว');
      } else {
        await apiRequest('/api/outgoing-categories', { method: 'POST', body: catForm });
        notify('เพิ่มหมวดหมู่หนังสือเรียบร้อยแล้ว');
      }
      setCatModal(false);
      notifyCentralUpdate('CATEGORIES');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteCat(cat) {
    if (!window.confirm(`ยืนยันการลบหมวดหมู่ [${cat.code}] ${cat.name} ?`)) return;
    try {
      await apiRequest(`/api/outgoing-categories/${cat.id}`, { method: 'DELETE' });
      notify('ลบหมวดหมู่หนังสือเรียบร้อยแล้ว');
      notifyCentralUpdate('CATEGORIES');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function openCreateUserModal() {
    setEditingUser(null);
    setUserForm({ username: '', password: '', full_name: '', role: 'staff', department: '' });
    setUserPermForm({ ...getPermissionDefaults('staff'), workspace_sale: false, workspace_egp: false, workspace_doc: false });
    setUserModal(true);
  }

  function openEditUserModal(u) {
    setEditingUser(u);
    setUserForm({
      username: u.username,
      password: '',
      full_name: u.full_name || '',
      role: u.role || 'staff',
      department: u.department || ''
    });
    const base = getPermissionDefaults(u.role);
    setUserPermForm({ ...base, ...(u.permissions || {}) });
    setUserModal(true);
  }

  function handleUserRoleSelect(nextRole) {
    setUserForm((prev) => ({ ...prev, role: nextRole }));
    setUserPermForm((previous) => ({
      ...getPermissionDefaults(nextRole),
      ...Object.fromEntries(WORKSPACE_PERMISSIONS.map(({ key }) => [key, previous[key]]))
    }));
  }

  async function handleSaveUser(e) {
    e.preventDefault();
    setSavingUser(true);
    try {
      const defaults = getPermissionDefaults(userForm.role);
      const overrides = {};
      if (userForm.role !== 'admin') {
        for (const key of Object.keys(defaults)) {
          if (key.startsWith('workspace_') || key.endsWith('_egp') ||
              key === 'page_egp_reports' || Boolean(userPermForm[key]) !== Boolean(defaults[key])) {
            overrides[key] = Boolean(userPermForm[key]);
          }
        }
      }

      if (editingUser) {
        const body = {
          full_name: userForm.full_name,
          role: userForm.role,
          department: userForm.department,
          permissions: overrides
        };
        if (userForm.password.trim()) {
          body.password = userForm.password.trim();
        }
        const res = await apiRequest(`/api/users/${editingUser.id}`, { method: 'PUT', body });
        if (editingUser.id === currentUser?.id && res.data) {
          onUserUpdated?.(res.data);
        }
        notify(`อัปเดตบัญชี "${editingUser.username}" เรียบร้อยแล้ว`);
      } else {
        await apiRequest('/api/users', {
          method: 'POST',
          body: { ...userForm, permissions: overrides }
        });
        notify('เพิ่มผู้ใช้งานเรียบร้อยแล้ว');
      }
      setUserModal(false);
      setEditingUser(null);
      setUserForm({ username: '', password: '', full_name: '', role: 'staff', department: '' });
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleForceLogoutUser(u) {
    if (!window.confirm(`ยืนยันบังคับออกจากระบบทุกอุปกรณ์ของ "${u.username}" ?\nผู้ใช้จะต้องกรอกรหัสผ่านหรือสแกนลายนิ้วมือเข้าใหม่`)) {
      return;
    }
    try {
      await apiRequest(`/api/users/${u.id}/force-logout`, { method: 'POST' });
      notify(`สั่งออกจากระบบทุกเครื่องสำหรับ "${u.username}" แล้ว`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function toggleUserActive(u) {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PUT',
        body: { is_active: u.is_active ? 0 : 1 }
      });
      notify(`${u.is_active ? 'ระงับ' : 'เปิดใช้งาน'}บัญชี ${u.username} แล้ว`);
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function deleteUser(u) {
    if (!window.confirm(`ยืนยันการลบผู้ใช้งาน "${u.username}" ?`)) return;
    try {
      await apiRequest(`/api/users/${u.id}`, { method: 'DELETE' });
      notify('ลบผู้ใช้งานเรียบร้อยแล้ว');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/auth/change-password', { method: 'POST', body: pwdForm });
      if (res.token) setToken(res.token);
      notify('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
      setPwdForm({ current_password: '', new_password: '' });
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!profileName.trim()) return;
    setSavingProfile(true);
    try {
      const res = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: { full_name: profileName.trim() }
      });
      if (res.user) {
        onUserUpdated?.(res.user);
        await syncCurrentUserDetails(res.rpId, res.userId, res.user.username, res.user.full_name);
      }
      notify('อัปเดตชื่อโปรไฟล์เรียบร้อยแล้ว');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleLogoutAllDevices() {
    if (!window.confirm('ต้องการสั่งออกจากระบบบนอุปกรณ์อื่นทั้งหมด (คงไว้เฉพาะหน้าต่างนี้) หรือไม่?')) return;
    try {
      const res = await apiRequest('/api/auth/logout-all', { method: 'POST' });
      if (res.token) setToken(res.token);
      notify('สั่งออกจากระบบบนอุปกรณ์อื่นทั้งหมดเรียบร้อยแล้ว');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleRegisterPasskey() {
    setPasskeyBusy(true);
    try {
      await registerPasskey({ name: passkeyName.trim(), promotion: false });
      setPasskeyName('');
      notify('ลงทะเบียนลายนิ้วมือ / Face ID เรียบร้อยแล้ว');
      await loadPasskeys();
    } catch (err) {
      if (!err.cancelled) notify(err.message, 'error');
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function handleRenamePasskey(cred) {
    const next = window.prompt('ตั้งชื่อเรียกอุปกรณ์สำหรับ Passkey นี้:', cred.name || '');
    if (!next || !next.trim()) return;
    try {
      await apiRequest(`/api/auth/passkeys/${encodeURIComponent(cred.id)}`, {
        method: 'PUT',
        body: { name: next.trim() }
      });
      notify('เปลี่ยนชื่อ Passkey เรียบร้อยแล้ว');
      await loadPasskeys();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeletePasskey(cred) {
    if (!window.confirm(`ยืนยันการลบลายนิ้วมือ / Passkey "${cred.name}" ?`)) return;
    try {
      await apiRequest(`/api/auth/passkeys/${encodeURIComponent(cred.id)}`, { method: 'DELETE' });
      notify('ลบ Passkey ออกจากบัญชีแล้ว');
      await loadPasskeys();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const previewPrefix = (settings.outgoing_prefix || 'PPIT').replace(/-+$/, '');
  const previewFormat = `${previewPrefix}-XX${settings.outgoing_code_separator || ''}0001`;

  const catTotalPages = Math.max(1, Math.ceil(categories.length / catPageSize));
  const safeCatPage = Math.min(Math.max(1, catPage), catTotalPages);
  const pagedCategories = categories.slice((safeCatPage - 1) * catPageSize, safeCatPage * catPageSize);

  const usersTotalPages = Math.max(1, Math.ceil(users.length / usersPageSize));
  const safeUsersPage = Math.min(Math.max(1, usersPage), usersTotalPages);
  const pagedUsers = users.slice((safeUsersPage - 1) * usersPageSize, safeUsersPage * usersPageSize);

  const backupTotalPages = Math.max(1, Math.ceil(backups.length / backupPageSize));
  const safeBackupPage = Math.min(Math.max(1, backupPage), backupTotalPages);
  const pagedBackups = backups.slice((safeBackupPage - 1) * backupPageSize, safeBackupPage * backupPageSize);

  const auditTotalPages = Math.max(1, Math.ceil(auditLogs.length / auditPageSize));
  const safeAuditPage = Math.min(Math.max(1, auditPage), auditTotalPages);
  const pagedAuditLogs = auditLogs.slice((safeAuditPage - 1) * auditPageSize, safeAuditPage * auditPageSize);

  const passkeyPageSize = 3;
  const passkeyTotalPages = Math.max(1, Math.ceil(passkeyState.credentials.length / passkeyPageSize));
  const safePasskeyPage = Math.min(Math.max(1, passkeyPage), passkeyTotalPages);
  const pagedPasskeys = passkeyState.credentials.slice((safePasskeyPage - 1) * passkeyPageSize, safePasskeyPage * passkeyPageSize);

  const cardsPageSize = 3;
  const cardsTotalPages = Math.max(1, Math.ceil(authCards.length / cardsPageSize));
  const safeCardsPage = Math.min(Math.max(1, cardsPage), cardsTotalPages);
  const pagedAuthCards = authCards.slice((safeCardsPage - 1) * cardsPageSize, safeCardsPage * cardsPageSize);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">{isAccountSettings ? 'บัญชีผู้ใช้และสิทธิ์เข้าถึง' : 'ผู้ใช้งานและการตั้งค่าระบบ'}</h1>
            {isAdmin && (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200 shrink-0">
                ตั้งค่าระบบกลาง
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            {isAccountSettings ? 'จัดการบัญชีผู้บริหาร พนักงาน และสิทธิ์ของทั้งสามระบบ' : 'จัดการข้อมูลห้างฯ หมวดหมู่หนังสือ บัญชีผู้ใช้ สำรองฐานข้อมูล และประวัติการใช้งาน'}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-2xs shrink-0">
          {isAdmin && !isSaleSettings && !isAccountSettings && (
            <button
              type="button"
              onClick={() => setActiveTab('org')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'org' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              ตั้งค่าห้างฯ & ระบบ
            </button>
          )}
          {!isSaleSettings && (
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'users' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isAdmin ? 'ผู้ใช้งาน & ความปลอดภัย' : 'บัญชี & ความปลอดภัย'}
            </button>
          )}
          {isAdmin && !isSaleSettings && !isAccountSettings && (
            <button
              type="button"
              onClick={() => setActiveTab('backup_audit')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                activeTab === 'backup_audit' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              สำรองข้อมูล & ประวัติ
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ORG SETTINGS, CATEGORIES, NOTIFY & AI */}
      {activeTab === 'org' && (
        <div className="card-fit-hd">
          {/* Sub-Tab Header */}
          <div className="shrink-0 px-4 py-2 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap gap-1 bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
              {(isSaleSettings
                ? [
                    { id: 'company', label: 'ข้อมูลบริษัทที่ใช้งานระบบ', icon: Settings },
                    { id: 'sale_bank', label: 'บัญชีรับเงิน & เงื่อนไขขาย', icon: Landmark },
                    ...(isAdmin ? [{ id: 'sequences', label: `เลขรันเอกสาร Sale (${docSequences.length})`, icon: Hash }] : []),
                    { id: 'templates', label: 'จัดการแม่แบบเอกสาร Sale', icon: Printer },
                    ...(isAdmin ? [{ id: 'ai', label: 'ตั้งค่า Local AI (DGX)', icon: Cpu }] : []),
                    ...(isAdmin ? [{ id: 'menus', label: 'เปิด-ปิดหัวข้อเมนู', icon: SlidersHorizontal }] : []),
                    ...(isAdmin ? [{ id: 'data_reset', label: 'ล้างข้อมูล', icon: Trash2 }] : [])
                  ]
                : [
                    { id: 'company', label: 'ข้อมูลองค์กร & ที่อยู่', icon: Settings },
                    { id: 'sale_bank', label: 'บัญชีรับเงิน & PPIT Sale', icon: Landmark },
                    ...(isAdmin ? [{ id: 'sequences', label: `เลขรันเอกสาร ERP (${docSequences.length})`, icon: Hash }] : []),
                    { id: 'templates', label: 'จัดการแม่แบบเอกสาร', icon: Printer },
                    { id: 'categories', label: `หมวดหมู่หนังสือ (${categories.length})`, icon: Hash },
                    ...(isAdmin ? [{ id: 'notify', label: 'แจ้งเตือน LINE / Telegram', icon: BellRing }] : []),
                    ...(isAdmin ? [{ id: 'ai', label: 'Local AI (DGX)', icon: Cpu }] : [])
                  ]).map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setOrgSubTab(st.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${
                      orgSubTab === st.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {st.label}
                  </button>
                );
              })}
            </div>

            {orgSubTab === 'categories' && isAdmin && (
              <div className="flex items-center gap-2">
                <span className="hidden lg:inline text-[11px] text-slate-500">
                  รูปแบบเลขที่: <code className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">{previewFormat}</code>
                </span>
                <button
                  type="button"
                  onClick={openCreateCat}
                  className="btn-primary py-1! min-h-7!"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มหมวดหมู่หนังสือ
                </button>
              </div>
            )}
          </div>

          {/* Sub-Tab 1: Company Info & Address (Compact 2-Column Layout) */}
          {orgSubTab === 'company' && (
            <form onSubmit={handleSaveSettings} className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col justify-between gap-3">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left Column (5/12): Identity, Contact, Tax & Policy */}
                <div className="lg:col-span-5 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                      <div className="w-11 h-11 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 p-1">
                        {settings.company_logo ? (
                          <img src={settings.company_logo} alt="Logo" className="max-w-full max-h-full object-contain" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-slate-800 truncate">โลโก้องค์กร</div>
                        {isAdmin && (
                          <div className="flex items-center gap-1 mt-1">
                            <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded bg-white border border-slate-300 text-slate-700 hover:bg-indigo-50 cursor-pointer">
                              <Upload className="w-2.5 h-2.5" />
                              {settings.company_logo ? 'เปลี่ยน' : 'อัปโหลด'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                onChange={handleImageSettingUpload('company_logo', 'โลโก้')}
                                className="hidden"
                              />
                            </label>
                            {settings.company_logo && (
                              <button
                                type="button"
                                onClick={() => setSettings((prev) => ({ ...prev, company_logo: '' }))}
                                className="px-1.5 py-0.5 text-[10px] text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                ลบ
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                      <div className="w-11 h-11 rounded-lg bg-white border border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 p-1">
                        {settings.company_stamp ? (
                          <img src={settings.company_stamp} alt="ตราประทับ" className="max-w-full max-h-full object-contain" />
                        ) : (
                          <Shield className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-slate-800 truncate">ตราประทับ</div>
                        {isAdmin && (
                          <div className="flex items-center gap-1 mt-1">
                            <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded bg-white border border-slate-300 text-slate-700 hover:bg-indigo-50 cursor-pointer">
                              <Upload className="w-2.5 h-2.5" />
                              {settings.company_stamp ? 'เปลี่ยน' : 'อัปโหลด'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                onChange={handleImageSettingUpload('company_stamp', 'ตราประทับ')}
                                className="hidden"
                              />
                            </label>
                            {settings.company_stamp && (
                              <button
                                type="button"
                                onClick={() => setSettings((prev) => ({ ...prev, company_stamp: '' }))}
                                className="px-1.5 py-0.5 text-[10px] text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                ลบ
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">ชื่อห้างฯ / องค์กร (แสดงบนหัวหนังสือ)</label>
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={settings.company_name}
                      onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">โทรศัพท์</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={settings.company_phone || ''}
                        onChange={(e) => setSettings({ ...settings, company_phone: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">อีเมล</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={settings.company_email || ''}
                        onChange={(e) => setSettings({ ...settings, company_email: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">ภาษาเริ่มต้นของระบบ (Language)</label>
                      <select
                        disabled={!isAdmin}
                        value={settings.app_language || 'th'}
                        onChange={(e) => setSettings({ ...settings, app_language: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white disabled:bg-slate-50"
                      >
                        <option value="th">ภาษาไทย (Thai)</option>
                        <option value="en">English (EN)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">เลขประจำตัวผู้เสียภาษี (13 หลัก)</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={!isAdmin}
                        value={settings.company_tax_id || ''}
                        onChange={(e) => {
                          setSettings({ ...settings, company_tax_id: e.target.value });
                          if (companyTaxInfo) setCompanyTaxInfo(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && isAdmin) {
                            e.preventDefault();
                            handleCompanyTaxLookup();
                          }
                        }}
                        maxLength={17}
                        placeholder="01035..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 font-mono disabled:bg-slate-50"
                      />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={handleCompanyTaxLookup}
                          disabled={companyTaxBusy || String(settings.company_tax_id || '').replace(/\D/g, '').length !== 13}
                          title="ดึงชื่อและที่อยู่องค์กรอัตโนมัติจากกรมพัฒนาธุรกิจการค้า (DBD)"
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50 flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {companyTaxBusy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                          ดึงจาก DBD
                        </button>
                      )}
                    </div>
                    {companyTaxInfo && (
                      <div className={`mt-1 px-2.5 py-1 rounded-lg border text-[11px] ${companyTaxInfo.found ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                        {companyTaxInfo.found ? `ดึงข้อมูลจาก DBD สำเร็จ (${companyTaxInfo.meta?.status || 'ปกติ'})` : companyTaxInfo.message}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">คำนำหน้าหลัก</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={settings.outgoing_prefix}
                        onChange={(e) => setSettings({ ...settings, outgoing_prefix: e.target.value })}
                        placeholder="PPIT"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">ตัวคั่นเลขรัน</label>
                      <select
                        disabled={!isAdmin}
                        value={settings.outgoing_code_separator || ''}
                        onChange={(e) => setSettings({ ...settings, outgoing_code_separator: e.target.value })}
                        className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white disabled:bg-slate-50"
                      >
                        <option value="">ติดกัน</option>
                        <option value="-">มีขีดคั่น (-)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">แจ้งเตือน (วัน)</label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        disabled={!isAdmin}
                        value={settings.alert_days_before}
                        onChange={(e) => setSettings({ ...settings, alert_days_before: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">โดเมน Passkey (RP ID)</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={settings.webauthn_rp_id || ''}
                        onChange={(e) => setSettings({ ...settings, webauthn_rp_id: e.target.value.trim() })}
                        placeholder="อัตโนมัติ (HTTPS)"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-0.5">นโยบาย MFA ลงนาม</label>
                      <select
                        disabled={!isAdmin}
                        value={settings.approval_require_mfa || 'optional'}
                        onChange={(e) => setSettings({ ...settings, approval_require_mfa: e.target.value })}
                        className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white disabled:bg-slate-50"
                      >
                        <option value="optional">ยืดหยุ่น (PIN / บัตร / Passkey)</option>
                        <option value="card_or_passkey">เข้มงวด (บังคับบัตร / Passkey)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Right Column (7/12): Thai Address Split Fields */}
                <div className="lg:col-span-7 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    ที่อยู่สำนักงาน (แบ่งส่วนตามมาตรฐาน • ขึ้นบรรทัดใหม่อัตโนมัติตามแบบหัวหนังสือ)
                  </div>
                  <ThaiAddressFields
                    idPrefix="company-addr"
                    disabled={!isAdmin}
                    compact={true}
                    multilinePreview={true}
                    previewLabel="ตัวอย่างที่อยู่บนหัวหนังสือ (ขึ้นบรรทัดใหม่อัตโนมัติ)"
                    value={{
                      house_no: settings.company_address_no || '',
                      building: settings.company_address_building || '',
                      moo: settings.company_address_moo || '',
                      soi: settings.company_address_soi || '',
                      road: settings.company_address_road || '',
                      address_line: settings.company_address_line || '',
                      subdistrict: settings.company_address_subdistrict || '',
                      district: settings.company_address_district || '',
                      province: settings.company_address_province || '',
                      postal_code: settings.company_address_postal_code || ''
                    }}
                    onChange={(next) =>
                      setSettings((prev) => ({
                        ...prev,
                        company_address_no: next.house_no,
                        company_address_building: next.building,
                        company_address_moo: next.moo,
                        company_address_soi: next.soi,
                        company_address_road: next.road,
                        company_address_line: next.address_line,
                        company_address_subdistrict: next.subdistrict,
                        company_address_district: next.district,
                        company_address_province: next.province,
                        company_address_postal_code: next.postal_code,
                        company_address: formatThaiAddress(next, { multiline: true })
                      }))
                    }
                  />
                </div>
              </div>

              {/* Multi-Bank Account Section inside Company Info */}
              <div className="bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-emerald-600" />
                    บัญชีธนาคารของบริษัท ({companyBanks.length} บัญชี) — ใช้แสดงบนเอกสารขาย, QR พร้อมเพย์, รับชำระ และจ่ายชำระ
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        updateCompanyBanks([
                          ...companyBanks,
                          {
                            id: `bank-${Date.now()}`,
                            bank_name: '',
                            branch: '',
                            account_no: '',
                            account_name: settings.company_name || '',
                            promptpay_id: '',
                            is_default: companyBanks.length === 0
                          }
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มบัญชีธนาคาร
                    </button>
                  )}
                </div>

                {companyBanks.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center bg-white rounded-xl border border-dashed border-slate-200">
                    ยังไม่มีบัญชีธนาคาร กด &quot;+ เพิ่มบัญชีธนาคาร&quot; เพื่อเพิ่มบัญชีรับ-จ่ายของบริษัท
                  </div>
                ) : (
                  <div className="space-y-2">
                    {companyBanks.map((bank, bIdx) => (
                      <div key={bank.id || bIdx} className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="radio"
                              name="company_default_bank"
                              disabled={!isAdmin}
                              checked={Boolean(bank.is_default)}
                              onChange={() =>
                                updateCompanyBanks(
                                  companyBanks.map((x, xi) => ({ ...x, is_default: xi === bIdx }))
                                )
                              }
                              className="text-emerald-600"
                            />
                            <span>บัญชี #{bIdx + 1}</span>
                            {bank.is_default && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                บัญชีหลัก (แสดงบนเอกสาร)
                              </span>
                            )}
                          </label>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => updateCompanyBanks(companyBanks.filter((_, xi) => xi !== bIdx))}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> ลบ
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">ธนาคาร</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={bank.bank_name}
                              onChange={(e) =>
                                updateCompanyBanks(
                                  companyBanks.map((x, xi) => (xi === bIdx ? { ...x, bank_name: e.target.value } : x))
                                )
                              }
                              placeholder="เช่น ธนาคารกรุงไทย"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">สาขาธนาคาร</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={bank.branch}
                              onChange={(e) =>
                                updateCompanyBanks(
                                  companyBanks.map((x, xi) => (xi === bIdx ? { ...x, branch: e.target.value } : x))
                                )
                              }
                              placeholder="เช่น สาขาอุดรธานี"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">เลขที่บัญชี</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={bank.account_no}
                              onChange={(e) =>
                                updateCompanyBanks(
                                  companyBanks.map((x, xi) => (xi === bIdx ? { ...x, account_no: e.target.value } : x))
                                )
                              }
                              placeholder="xxx-x-xxxxx-x"
                              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">ชื่อบัญชี</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={bank.account_name}
                              onChange={(e) =>
                                updateCompanyBanks(
                                  companyBanks.map((x, xi) => (xi === bIdx ? { ...x, account_name: e.target.value } : x))
                                )
                              }
                              placeholder="ชื่อบัญชีบริษัท/ห้างฯ"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">รหัสพร้อมเพย์ (เบอร์/Tax ID)</label>
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={bank.promptpay_id}
                              onChange={(e) =>
                                updateCompanyBanks(
                                  companyBanks.map((x, xi) => (xi === bIdx ? { ...x, promptpay_id: e.target.value } : x))
                                )
                              }
                              placeholder="ว่าง = ใช้ Tax ID 13 หลัก"
                              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {isAdmin && (
                <div className="sticky bottom-0 z-10 -mx-4 -mb-4 px-4 py-2.5 bg-white/95 backdrop-blur-xs border-t border-slate-200 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    รูปแบบเลขที่หนังสือออก: <strong className="text-slate-600">{previewFormat}</strong>
                  </span>
                  <button type="submit" className="btn-primary py-1.5! min-h-8!">
                    บันทึกการตั้งค่าองค์กร
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Sub-Tab: Bank Account & PPIT Sale Config */}
          {orgSubTab === 'sale_bank' && (
            <form onSubmit={handleSaveSettings} className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col justify-between gap-3">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 space-y-2.5 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-emerald-600" />
                    บัญชีรับเงิน & พร้อมเพย์ (แสดงบนเอกสารขายและ QR Code)
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">ธนาคารรับเงิน</label>
                      <input
                        type="text"
                        value={settings.company_bank_name || ''}
                        onChange={(e) => setSettings({ ...settings, company_bank_name: e.target.value })}
                        placeholder="เช่น ธนาคารกรุงไทย"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">สาขาธนาคาร</label>
                      <input
                        type="text"
                        value={settings.company_bank_branch || ''}
                        onChange={(e) => setSettings({ ...settings, company_bank_branch: e.target.value })}
                        placeholder="เช่น สาขาอุดรธานี"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">เลขที่บัญชี</label>
                      <input
                        type="text"
                        value={settings.company_bank_account_no || ''}
                        onChange={(e) => setSettings({ ...settings, company_bank_account_no: e.target.value })}
                        placeholder="xxx-x-xxxxx-x"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">ชื่อบัญชีรับเงิน</label>
                      <input
                        type="text"
                        value={settings.company_bank_account_name || ''}
                        onChange={(e) => setSettings({ ...settings, company_bank_account_name: e.target.value })}
                        placeholder="ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">รหัสพร้อมเพย์ (เบอร์/Tax ID 13 หลัก)</label>
                      <input
                        type="text"
                        value={settings.company_promptpay_id || ''}
                        onChange={(e) => setSettings({ ...settings, company_promptpay_id: e.target.value })}
                        placeholder="ปล่อยว่างเพื่อใช้เลขผู้เสียภาษี 13 หลัก"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">สาขาสถานประกอบการ</label>
                      <input
                        type="text"
                        value={settings.company_branch || 'สำนักงานใหญ่'}
                        onChange={(e) => setSettings({ ...settings, company_branch: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-2.5 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200">
                  <div className="text-xs font-bold text-slate-800">เลขรันเอกสาร & เงื่อนไขเริ่มต้น (PPIT Sale)</div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">คำนำหน้าเลขที่เอกสารขาย (เช่น PPIT → PPIT-QT-690001)</label>
                    <input
                      type="text"
                      value={settings.sale_prefix || 'PPIT'}
                      onChange={(e) => setSettings({ ...settings, sale_prefix: e.target.value.toUpperCase() })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">เงื่อนไขมาตรฐานในใบเสนอราคา (QT)</label>
                    <textarea
                      rows={2}
                      value={settings.sale_default_qt_terms || ''}
                      onChange={(e) => setSettings({ ...settings, sale_default_qt_terms: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">เงื่อนไขมาตรฐานในใบวางบิล / ใบแจ้งหนี้ (BL/IV/TX)</label>
                    <textarea
                      rows={2}
                      value={settings.sale_default_iv_terms || ''}
                      onChange={(e) => setSettings({ ...settings, sale_default_iv_terms: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="shrink-0 pt-2 border-t border-slate-100 flex items-center justify-end">
                  <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700 py-1.5! min-h-8!">
                    บันทึกบัญชีรับเงิน & ตั้งค่า PPIT Sale
                  </button>
                </div>
              )}
            </form>
          )}

          {orgSubTab === 'templates' && (
            <PrintTemplatesManager currentUser={currentUser} notify={notify} />
          )}

          {orgSubTab === 'menus' && isAdmin && (() => {
            const vis = parseSaleMenuVisibility(settings.sale_menu_visibility);
            const disabledGroups = new Set(vis.disabledGroups);
            const disabledItems = new Set(vis.disabledItems);

            const updateVisibility = (nextGroups, nextItems) => {
              const serialized = JSON.stringify({
                disabledGroups: Array.from(nextGroups),
                disabledItems: Array.from(nextItems)
              });
              setSettings((prev) => ({ ...prev, sale_menu_visibility: serialized }));
            };

            const toggleGroup = (groupKey) => {
              if (groupKey === 'sale_settings') return;
              const nextGroups = new Set(disabledGroups);
              if (nextGroups.has(groupKey)) nextGroups.delete(groupKey);
              else nextGroups.add(groupKey);
              updateVisibility(nextGroups, disabledItems);
            };

            const toggleItem = (itemId) => {
              if (itemId === 'sale_settings_menus') return;
              const nextItems = new Set(disabledItems);
              if (nextItems.has(itemId)) nextItems.delete(itemId);
              else nextItems.add(itemId);
              updateVisibility(disabledGroups, nextItems);
            };

            const handleResetMenus = () => {
              updateVisibility(new Set(), new Set());
            };

            const handleSaveMenus = async () => {
              try {
                await apiRequest('/api/settings', {
                  method: 'PUT',
                  body: { sale_menu_visibility: settings.sale_menu_visibility || '{"disabledGroups":[],"disabledItems":[]}' }
                });
                notify('บันทึกการเปิด-ปิดหัวข้อเมนู PPIT Sale เรียบร้อยแล้ว');
                notifyCentralUpdate('SETTINGS');
                loadAll();
              } catch (err) {
                notify(err.message, 'error');
              }
            };

            return (
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
                <div className="sticky top-0 z-10 rounded-2xl border border-indigo-200 bg-indigo-50/95 backdrop-blur-xs shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-indigo-950">เปิด-ปิดหัวข้อหลักและหัวข้อย่อยของ PPIT Sale</p>
                    <p className="text-xs text-indigo-800/80">
                      เลือกซ่อนหรือแสดงหมวดงานและเมนูย่อยในแถบด้านซ้ายให้เหมาะกับขอบเขตการใช้งานของบริษัท (มีผลทันทีหลังบันทึก)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetMenus}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      เปิดใช้งานทั้งหมด
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveMenus}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer shadow-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      บันทึกการตั้งค่าเมนู
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {SALE_MENU_CATALOG.map((group) => {
                    const isSettingsGroup = group.key === 'sale_settings';
                    const groupEnabled = isSettingsGroup || !disabledGroups.has(group.key);

                    return (
                      <div
                        key={group.key}
                        className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                          groupEnabled ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/80 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <span className="text-sm font-bold text-slate-800">{group.label}</span>
                          {isSettingsGroup ? (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              เปิดใช้งานตลอด
                            </span>
                          ) : (
                            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={groupEnabled}
                                onChange={() => toggleGroup(group.key)}
                                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className={`text-xs font-semibold ${groupEnabled ? 'text-emerald-700' : 'text-slate-500'}`}>
                                {groupEnabled ? 'เปิดหัวข้อหลัก' : 'ปิดหัวข้อหลัก'}
                              </span>
                            </label>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {group.items.map((item) => {
                            const locked = Boolean(item.locked);
                            const itemEnabled = locked || !disabledItems.has(item.id);
                            return (
                              <label
                                key={item.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                  locked
                                    ? 'bg-slate-50 text-slate-500 cursor-not-allowed'
                                    : groupEnabled
                                    ? 'hover:bg-slate-50 text-slate-700 cursor-pointer'
                                    : 'text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                <div className="flex items-center gap-2 shrink-0">
                                  {locked ? (
                                    <span className="text-[10px] font-semibold text-slate-400">บังคับเปิด</span>
                                  ) : (
                                    <input
                                      type="checkbox"
                                      checked={itemEnabled}
                                      disabled={!groupEnabled}
                                      onChange={() => toggleItem(item.id)}
                                      className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40"
                                    />
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Data Reset Section (Sale Settings) — PPIT Sale only */}
          {orgSubTab === 'data_reset' && isAdmin && (() => {
            const saleCategories = resetCategories.filter((c) => c.group.startsWith('PPIT Sale') || c.key === 'products');
            const SALE_RESET_PAGE_SIZE = 4;
            const totalSalePages = Math.max(1, Math.ceil(saleCategories.length / SALE_RESET_PAGE_SIZE));
            const safeSalePage = Math.min(Math.max(1, saleResetPage), totalSalePages);
            const pageItems = saleCategories.slice((safeSalePage - 1) * SALE_RESET_PAGE_SIZE, safeSalePage * SALE_RESET_PAGE_SIZE);
            const saleAllKeys = saleCategories.map((c) => c.key);

            return (
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
                <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-rose-900 space-y-1">
                    <p className="font-bold text-sm text-rose-800">พื้นที่ล้างข้อมูล PPIT Sale</p>
                    <p className="text-rose-800/80">
                      เลือกหัวข้อที่ต้องการล้าง (เฉพาะข้อมูล PPIT Sale เท่านั้น)
                      ระบบจะสร้างจุดสำรองความปลอดภัย (pre-reset backup) อัตโนมัติ และเก็บบัญชีผู้ใช้งาน การตั้งค่า และหมวดหมู่หนังสือออกไว้
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-800">หัวข้อข้อมูล PPIT Sale</p>
                    <p className="text-[11px] text-slate-500">เลือกหัวข้อที่ต้องการล้างด้านล่าง</p>
                  </div>
                  {loadingResetSummary && (
                    <span className="text-[11px] text-slate-500">กำลังโหลดข้อมูล...</span>
                  )}
                </div>

                <div className="space-y-2">
                  {pageItems.map((cat) => (
                    <label
                      key={cat.key}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        selectedResetKeys.includes(cat.key)
                          ? 'border-rose-300 bg-rose-50/50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedResetKeys.includes(cat.key)}
                          onChange={() => toggleResetKey(cat.key)}
                          className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                        />
                        <span className="text-xs font-medium text-slate-800">{cat.label}</span>
                      </div>
                      <span className={`text-[11px] font-semibold ${Number(cat.count || 0) > 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                        {Number(cat.count || 0).toLocaleString()} รายการ
                      </span>
                    </label>
                  ))}
                </div>

                {/* PaginationBar */}
                <PaginationBar
                  totalItems={saleCategories.length}
                  currentPage={safeSalePage}
                  pageSize={SALE_RESET_PAGE_SIZE}
                  onPageChange={(p) => setSaleResetPage(p)}
                  compact
                />

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={selectedResetKeys.length === 0 || resetRunning}
                    onClick={() => openResetModal('selected', selectedResetKeys)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    ล้างข้อมูลที่เลือก ({selectedResetKeys.length})
                  </button>
                  <button
                    type="button"
                    disabled={resetRunning}
                    onClick={() => openResetModal('all_sale', ['all_sale'])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    ล้างข้อมูล PPIT Sale ทั้งหมด
                  </button>
                  <button
                    type="button"
                    disabled={resetRunning}
                    onClick={() => openResetModal('sale_factory_reset', ['sale_factory_reset'])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 text-white hover:bg-rose-900 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
                    Factory Reset (ล้างทุกอย่างของ PPIT Sale)
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer ml-auto">
                    <input
                      type="checkbox"
                      checked={deleteUploadsOnReset}
                      onChange={(e) => setDeleteUploadsOnReset(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300"
                    />
                    รวมลบไฟล์ที่อัปโหลดด้วย
                  </label>
                </div>
              </div>
            );
          })()}

          {/* Sub-Tab 2: Outgoing Categories (Auto-Fit Paginated Table) */}
          {orgSubTab === 'categories' && (
            <>
              <div ref={catWrapRef} className="table-fit-hd">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">อักษรย่อ (2 ตัว)</th>
                      <th className="py-2.5 px-4">หัวข้อ / ประเภทหนังสือ</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">เลขที่เอกสารออกถัดไป</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">เลขเริ่มต้น</th>
                      {isAdmin && <th className="py-2.5 px-4 text-right whitespace-nowrap">จัดการ</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {pagedCategories.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-4">
                          <span className="inline-flex items-center justify-center px-2 py-0.5 text-xs font-bold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 tracking-wider">
                            {c.code}
                          </span>
                        </td>
                        <td className="py-2 px-4 font-medium text-slate-800">{c.name}</td>
                        <td className="py-2 px-4">
                          <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-xs">
                            {c.next_doc_number}
                          </code>
                        </td>
                        <td className="py-2 px-4 text-xs text-slate-500">
                          {String(c.next_seq || 1).padStart(4, '0')}
                        </td>
                        {isAdmin && (
                          <td className="py-2 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => openEditCat(c)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer mr-1"
                              title="แก้ไข"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteCat(c)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="ลบ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {categories.length > 0 && (
                <PaginationBar
                  totalItems={categories.length}
                  currentPage={safeCatPage}
                  pageSize={catPageSize}
                  onPageChange={setCatPage}
                  autoFit={true}
                />
              )}
            </>
          )}

          {/* Sub-Tab 3: Telegram / LINE Notifications */}
          {orgSubTab === 'notify' && isAdmin && (
            <form onSubmit={handleSaveNotify} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">แจ้งเตือนอัตโนมัติรายวัน (Telegram / LINE)</h2>
                    <p className="text-xs text-slate-500">สรุปสัญญาใกล้ครบส่งมอบ ครบรับประกัน และงวดวางบิลเข้ากลุ่มอัตโนมัติ</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestNotify}
                    disabled={testingNotify}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingNotify ? 'กำลังส่ง...' : 'ทดสอบส่งทันที'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyCfg.notify_enabled}
                      onChange={(e) => setNotifyCfg({ ...notifyCfg, notify_enabled: e.target.checked })}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    เปิดใช้งานส่งสรุปอัตโนมัติทุกวัน
                  </label>
                  <select
                    value={notifyCfg.notify_channel}
                    onChange={(e) => setNotifyCfg({ ...notifyCfg, notify_channel: e.target.value })}
                    className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="telegram">Telegram Bot</option>
                    <option value="line">LINE Messaging API</option>
                    <option value="both">ทั้ง Telegram และ LINE</option>
                  </select>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span>ส่งเวลา</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={notifyCfg.notify_hour}
                      onChange={(e) => setNotifyCfg({ ...notifyCfg, notify_hour: e.target.value })}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-300 text-center"
                    />
                    <span>:00 น.</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {(notifyCfg.notify_channel === 'telegram' || notifyCfg.notify_channel === 'both') && (
                    <div className="p-3 rounded-xl bg-sky-50/50 border border-sky-200/70 space-y-2">
                      <div className="text-xs font-bold text-sky-900">Telegram Bot</div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Bot Token</label>
                        <input
                          type="text"
                          value={notifyCfg.telegram_bot_token}
                          onChange={(e) => setNotifyCfg({ ...notifyCfg, telegram_bot_token: e.target.value })}
                          placeholder="123456789:ABCdef..."
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Chat ID</label>
                        <input
                          type="text"
                          value={notifyCfg.telegram_chat_id}
                          onChange={(e) => setNotifyCfg({ ...notifyCfg, telegram_chat_id: e.target.value })}
                          placeholder="-1001234567890"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-sky-900 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyCfg.telegram_approval_enabled !== false}
                          onChange={(e) => setNotifyCfg({ ...notifyCfg, telegram_approval_enabled: e.target.checked })}
                          className="rounded border-slate-300 text-sky-600"
                        />
                        <span>ส่งปุ่มอนุมัติ/ส่งกลับแก้ไขเข้า Telegram ทันทีเมื่อมีเอกสารขออนุมัติ (Doc / Sale / Purchase)</span>
                      </label>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                          Telegram User ID ผู้อนุมัติ (ไม่บังคับ — เว้นว่างเพื่อให้ผู้ที่อยู่ใน Chat ID กดอนุมัติได้)
                        </label>
                        <input
                          type="text"
                          value={notifyCfg.telegram_approver_user_ids || ''}
                          onChange={(e) => setNotifyCfg({ ...notifyCfg, telegram_approver_user_ids: e.target.value })}
                          placeholder="เช่น 123456789, 987654321"
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {(notifyCfg.notify_channel === 'line' || notifyCfg.notify_channel === 'both') && (
                    <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/70 space-y-2">
                      <div className="text-xs font-bold text-emerald-900">LINE Messaging API</div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-0.5">Channel Access Token</label>
                        <input
                          type="text"
                          value={notifyCfg.line_channel_token}
                          onChange={(e) => setNotifyCfg({ ...notifyCfg, line_channel_token: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-0.5">User / Group ID</label>
                        <input
                          type="text"
                          value={notifyCfg.line_target_id}
                          onChange={(e) => setNotifyCfg({ ...notifyCfg, line_target_id: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <label htmlFor="notify-public-url" className="block text-[11px] font-medium text-slate-700 mb-1">
                    ลิงก์หลักของระบบสำหรับแจ้งเตือนอนุมัติ (Public URL)
                  </label>
                  <input
                    id="notify-public-url"
                    type="url"
                    value={notifyCfg.app_public_url || ''}
                    onChange={(e) => setNotifyCfg({ ...notifyCfg, app_public_url: e.target.value })}
                    placeholder="https://183.89.207.216:3443"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>

              <div className="shrink-0 pt-2 border-t border-slate-100 flex justify-end">
                <button type="submit" className="btn-primary py-1.5! min-h-8!">
                  บันทึกการตั้งค่าแจ้งเตือน
                </button>
              </div>
            </form>
          )}

          {/* Sub-Tab 4: Local AI (MSI DGX) */}
          {orgSubTab === 'ai' && isAdmin && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      {aiCfg.ai_provider === 'gemini' ? 'Gemini AI API & Local AI (MSI DGX)' : 'Local AI (MSI DGX — On-Premise)'}
                    </h2>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                        aiCfg.online
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {aiCfg.online ? `เชื่อมต่อแล้ว (${aiCfg.models?.length || 0} โมเดล)` : 'ออฟไลน์'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={aiTesting}
                    onClick={async () => {
                      setAiTesting(true);
                      try {
                        const r = await apiRequest('/api/admin/ai-test', {
                          method: 'POST',
                          body: {
                            ai_provider: aiCfg.ai_provider,
                            ai_base_url: aiCfg.ai_base_url,
                            ai_gemini_base_url: aiCfg.ai_gemini_base_url,
                            ai_gemini_api_key: aiCfg.ai_gemini_api_key
                          }
                        });
                        setAiCfg((prev) => ({ ...prev, online: true, models: r.models || [] }));
                        notify(
                          aiCfg.ai_provider === 'gemini'
                            ? `เชื่อมต่อ Gemini AI สำเร็จ พบ ${r.models?.length || 0} โมเดล`
                            : `เชื่อมต่อ MSI DGX สำเร็จ พบ ${r.models?.length || 0} โมเดล`
                        );
                      } catch (err) {
                        setAiCfg((prev) => ({ ...prev, online: false }));
                        notify(err.message, 'error');
                      } finally {
                        setAiTesting(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
                  >
                    {aiTesting ? 'กำลังทดสอบ...' : aiCfg.ai_provider === 'gemini' ? 'ทดสอบเชื่อมต่อ Gemini' : 'ทดสอบเชื่อมต่อ DGX'}
                  </button>
                </div>

                <form
                  id="ai-settings-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      const saved = await apiRequest('/api/admin/ai-settings', {
                        method: 'PUT',
                        body: {
                          ai_enabled: aiCfg.ai_enabled,
                          ai_provider: aiCfg.ai_provider,
                          ai_base_url: aiCfg.ai_base_url,
                          ai_text_model: aiCfg.ai_text_model,
                          ai_fast_model: aiCfg.ai_fast_model,
                          ai_sale_chat_provider: aiCfg.ai_sale_chat_provider,
                          ai_sale_chat_model: aiCfg.ai_sale_chat_model,
                          ai_sale_voice_model: aiCfg.ai_sale_voice_model,
                          ai_sale_model: aiCfg.ai_sale_voice_model,
                          ai_vision_model: aiCfg.ai_vision_model,
                          ai_embed_model: aiCfg.ai_embed_model,
                          ai_timeout_sec: aiCfg.ai_timeout_sec,
                          ai_whisper_url: aiCfg.ai_whisper_url,
                          ai_searxng_url: aiCfg.ai_searxng_url,
                          ai_gemini_base_url: aiCfg.ai_gemini_base_url,
                          ai_gemini_api_key: aiCfg.ai_gemini_api_key,
                          ai_gemini_model: aiCfg.ai_gemini_model
                        }
                      });
                      setAiCfg((prev) => ({
                        ...prev,
                        ...saved,
                        ai_gemini_api_key: ''
                      }));
                      notify('บันทึกการตั้งค่า AI เรียบร้อยแล้ว');
                    } catch (err) {
                      notify(err.message, 'error');
                    }
                  }}
                  className="space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiCfg.ai_enabled}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_enabled: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      เปิดใช้งาน AI Assistant ช่วยตอบคำถาม วิเคราะห์ และสรุปข้อมูล
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-600">ผู้ให้บริการ AI Assistant:</span>
                      <select
                        value={aiCfg.ai_provider || 'ollama'}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_provider: e.target.value, online: false })}
                        className="px-2.5 py-1 text-xs rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
                      >
                        <option value="ollama">Local AI (MSI DGX / Ollama)</option>
                        <option value="gemini">Gemini AI API (Google / Custom URL)</option>
                      </select>
                    </div>
                  </div>

                  {/* Gemini AI API Configuration */}
                  <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-indigo-900">ตั้งค่า Gemini AI API</div>
                      {aiCfg.ai_gemini_has_key && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          บันทึก API Key แล้ว
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Gemini API URL</label>
                        <input
                          type="text"
                          value={aiCfg.ai_gemini_base_url || ''}
                          onChange={(e) => setAiCfg({ ...aiCfg, ai_gemini_base_url: e.target.value })}
                          placeholder="https://generativelanguage.googleapis.com/v1beta"
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Gemini API Key</label>
                        <input
                          type="password"
                          value={aiCfg.ai_gemini_api_key || ''}
                          onChange={(e) => setAiCfg({ ...aiCfg, ai_gemini_api_key: e.target.value })}
                          placeholder={aiCfg.ai_gemini_has_key ? 'บันทึกไว้แล้ว (เว้นว่างหากไม่เปลี่ยน)' : 'AIza...'}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">โมเดล Gemini</label>
                        <input
                          type="text"
                          list="gemini-model-presets"
                          value={aiCfg.ai_gemini_model || 'gemini-2.5-flash'}
                          onChange={(e) => setAiCfg({ ...aiCfg, ai_gemini_model: e.target.value })}
                          placeholder="gemini-2.5-flash"
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-mono"
                        />
                        <datalist id="gemini-model-presets">
                          <option value="gemini-2.5-flash" />
                          <option value="gemini-2.5-pro" />
                          <option value="gemini-2.0-flash" />
                          {aiCfg.ai_provider === 'gemini' &&
                            (aiCfg.models || []).map((m) => <option key={m.name} value={m.name} />)}
                        </datalist>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Ollama API URL (MSI DGX)</label>
                      <input
                        type="text"
                        value={aiCfg.ai_base_url}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_base_url: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">โมเดลวิเคราะห์ละเอียด / บัญชี</label>
                      <select
                        value={aiCfg.ai_text_model}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_text_model: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {!aiCfg.models?.some((m) => m.name === aiCfg.ai_text_model) && (
                          <option value={aiCfg.ai_text_model}>{aiCfg.ai_text_model}</option>
                        )}
                        {(aiCfg.models || []).map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name} {m.parameter_size ? `(${m.parameter_size})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Timeout อ่านบิล / AI (วินาที)</label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={aiCfg.ai_timeout_sec ?? 90}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_timeout_sec: Number(e.target.value) || 90 })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">PPIT Sale AI (แชท — พิมพ์ถาม-ตอบ)</label>
                      <div className="flex gap-1.5">
                        <select
                          value={aiCfg.ai_sale_chat_provider || 'global'}
                          onChange={(e) => setAiCfg({ ...aiCfg, ai_sale_chat_provider: e.target.value })}
                          className="px-2 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                        >
                          <option value="global">ตามหลัก ({aiCfg.ai_provider === 'gemini' ? 'Gemini' : 'DGX'})</option>
                          <option value="ollama">MSI DGX</option>
                        </select>
                        <select
                          value={aiCfg.ai_sale_chat_model || aiCfg.ai_fast_model || aiCfg.ai_text_model || 'gemma3:latest'}
                          onChange={(e) => setAiCfg({ ...aiCfg, ai_sale_chat_model: e.target.value })}
                          disabled={aiCfg.ai_sale_chat_provider !== 'ollama' && aiCfg.ai_provider === 'gemini'}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          {!aiCfg.models?.some((m) => m.name === (aiCfg.ai_sale_chat_model || aiCfg.ai_fast_model || aiCfg.ai_text_model || 'gemma3:latest')) && (
                            <option value={aiCfg.ai_sale_chat_model || aiCfg.ai_fast_model || aiCfg.ai_text_model || 'gemma3:latest'}>
                              {aiCfg.ai_sale_chat_model || aiCfg.ai_fast_model || aiCfg.ai_text_model || 'gemma3:latest'}
                            </option>
                          )}
                          {(aiCfg.models || []).map((m) => (
                            <option key={m.name} value={m.name}>
                              {m.name} {m.parameter_size ? `(${m.parameter_size})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">PPIT Sale AI (เสียงพูด — MSI DGX)</label>
                      <select
                        value={aiCfg.ai_sale_voice_model || aiCfg.ai_sale_model || 'openthai/openthai2.0-qwen3.8-27b'}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_sale_voice_model: e.target.value, ai_sale_model: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {!aiCfg.models?.some((m) => m.name === (aiCfg.ai_sale_voice_model || aiCfg.ai_sale_model || 'openthai/openthai2.0-qwen3.8-27b')) && (
                          <option value={aiCfg.ai_sale_voice_model || aiCfg.ai_sale_model || 'openthai/openthai2.0-qwen3.8-27b'}>
                            {aiCfg.ai_sale_voice_model || aiCfg.ai_sale_model || 'openthai/openthai2.0-qwen3.8-27b'}
                          </option>
                        )}
                        {!aiCfg.models?.some((m) => m.name === 'openthai/openthai2.0-qwen3.8-27b') &&
                          (aiCfg.ai_sale_voice_model || aiCfg.ai_sale_model) !== 'openthai/openthai2.0-qwen3.8-27b' && (
                            <option value="openthai/openthai2.0-qwen3.8-27b">openthai/openthai2.0-qwen3.8-27b</option>
                          )}
                        {(aiCfg.models || []).map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name} {m.parameter_size ? `(${m.parameter_size})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">โมเดลงานเร็ว (Chat / POS / e-GP)</label>
                      <select
                        value={aiCfg.ai_fast_model || aiCfg.ai_text_model}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_fast_model: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {!aiCfg.models?.some((m) => m.name === (aiCfg.ai_fast_model || aiCfg.ai_text_model)) && (
                          <option value={aiCfg.ai_fast_model || aiCfg.ai_text_model}>{aiCfg.ai_fast_model || aiCfg.ai_text_model}</option>
                        )}
                        {(aiCfg.models || []).map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name} {m.parameter_size ? `(${m.parameter_size})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Timeout อ่านบิล / AI (วินาที)</label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={aiCfg.ai_timeout_sec ?? 90}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_timeout_sec: Number(e.target.value) || 90 })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">โมเดลอ่านภาพ (สแกน PDF)</label>
                      <select
                        value={aiCfg.ai_vision_model}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_vision_model: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {!aiCfg.models?.some((m) => m.name === aiCfg.ai_vision_model) && (
                          <option value={aiCfg.ai_vision_model}>{aiCfg.ai_vision_model}</option>
                        )}
                        {(aiCfg.models || []).map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name} {m.parameter_size ? `(${m.parameter_size})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Timeout อ่านบิล / AI (วินาที)</label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={aiCfg.ai_timeout_sec ?? 90}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_timeout_sec: Number(e.target.value) || 90 })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">โมเดล Embedding (RAG)</label>
                      <select
                        value={aiCfg.ai_embed_model || 'bge-m3'}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_embed_model: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {!aiCfg.models?.some((m) => m.name === (aiCfg.ai_embed_model || 'bge-m3')) && (
                          <option value={aiCfg.ai_embed_model || 'bge-m3'}>{aiCfg.ai_embed_model || 'bge-m3'}</option>
                        )}
                        {(aiCfg.models || []).map((m) => (
                          <option key={m.name} value={m.name}>
                            {m.name} {m.parameter_size ? `(${m.parameter_size})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Timeout อ่านบิล / AI (วินาที)</label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={aiCfg.ai_timeout_sec ?? 90}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_timeout_sec: Number(e.target.value) || 90 })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Whisper STT URL (ถ้ามี)</label>
                      <input
                        type="text"
                        value={aiCfg.ai_whisper_url || ''}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_whisper_url: e.target.value })}
                        placeholder="http://100.125.54.90:8000/v1/audio/transcriptions"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">SearXNG Search URL (ค้นหาสเปคผู้ผลิต)</label>
                      <input
                        type="text"
                        value={aiCfg.ai_searxng_url || ''}
                        onChange={(e) => setAiCfg({ ...aiCfg, ai_searxng_url: e.target.value })}
                        placeholder="http://100.125.54.90:8888"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>
                </form>

                {/* Pull new model */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-700 mr-1">ดาวน์โหลดโมเดลลง DGX:</span>
                    {['bge-m3', 'scb10x/typhoon2.1-gemma3-12b', 'qwen2.5vl:7b', 'gemma3:12b'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPullModelName(preset)}
                        className="px-2 py-0.5 text-[11px] rounded-lg bg-white hover:bg-indigo-50 text-slate-700 border border-slate-200 cursor-pointer"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pullModelName}
                      onChange={(e) => setPullModelName(e.target.value)}
                      placeholder="ระบุชื่อโมเดล Ollama เช่น qwen2.5vl:7b"
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!pullModelName.trim()) return;
                        try {
                          const r = await apiRequest('/api/admin/ai-pull', {
                            method: 'POST',
                            body: { model: pullModelName.trim() }
                          });
                          setAiPullStatus(r.state);
                          notify(`เริ่มดาวน์โหลดโมเดล ${pullModelName.trim()} บน MSI DGX แล้ว`);
                        } catch (err) {
                          notify(err.message, 'error');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-800 text-white hover:bg-slate-900 cursor-pointer"
                    >
                      ดาวน์โหลดลง DGX
                    </button>
                  </div>
                  {aiPullStatus?.status && <div className="text-[11px] text-indigo-700">{aiPullStatus.status}</div>}
                </div>
              </div>

              <div className="shrink-0 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={reindexing}
                  onClick={async () => {
                    setReindexing(true);
                    try {
                      const r = await apiRequest('/api/admin/ai-reindex', { method: 'POST' });
                      notify(`เริ่มสร้างดัชนีค้นหา RAG (${r.model}) สำหรับ ${r.total} สัญญาแล้ว`);
                      setTimeout(async () => {
                        const st = await apiRequest('/api/admin/ai-reindex-status').catch(() => null);
                        if (st) setAiCfg((prev) => ({ ...prev, reindexStatus: st }));
                        setReindexing(false);
                      }, 4000);
                    } catch (err) {
                      notify(err.message, 'error');
                      setReindexing(false);
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100 cursor-pointer disabled:opacity-60"
                >
                  {reindexing ? 'กำลังสร้างดัชนี RAG...' : `สร้างดัชนี RAG (${aiCfg.reindexStatus?.indexedCount || 0} สัญญา)`}
                </button>
                <button type="submit" form="ai-settings-form" className="btn-primary py-1.5! min-h-8!">
                  บันทึกการตั้งค่า Local AI
                </button>
              </div>
            </div>
          )}

          {orgSubTab === 'sequences' && isAdmin && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 bg-indigo-50/50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-indigo-950">
                  ตั้งค่าเลขที่เอกสารอัตโนมัติ (Running Numbers — ปี พ.ศ. ไทย)
                </span>
                <span className="text-[11px] text-slate-500">
                  ปรับ Prefix / จำนวนหลักปี พ.ศ. / เลขลำดับถัดไปได้รายประเภทเอกสาร
                </span>
              </div>
              <div className="flex-1 overflow-x-auto overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 z-10">
                    <tr>
                      <th className="py-2 px-3">ประเภท</th>
                      <th className="py-2 px-3">ชื่อเอกสาร</th>
                      <th className="py-2 px-3 w-32">Prefix</th>
                      <th className="py-2 px-3 w-20">ตัวคั่น</th>
                      <th className="py-2 px-3 w-28">ปี พ.ศ.</th>
                      <th className="py-2 px-3 w-24">จำนวนหลัก</th>
                      <th className="py-2 px-3 w-24">เลขถัดไป</th>
                      <th className="py-2 px-3">ตัวอย่างเลขที่</th>
                      <th className="py-2 px-3 text-right w-24">บันทึก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {docSequences.map((seq) => {
                      const beYearFull = String(new Date().getFullYear() + 543);
                      const yPart =
                        Number(seq.year_digits) === 4
                          ? beYearFull
                          : Number(seq.year_digits) === 2
                            ? beYearFull.slice(-2)
                            : '';
                      const livePreview = `${seq.prefix}${seq.separator ?? '-'}${yPart}${String(Math.max(1, Number(seq.next_seq || 1))).padStart(Math.max(2, Number(seq.seq_digits || 4)), '0')}`;
                      return (
                        <tr key={seq.doc_type} className="hover:bg-slate-50/70">
                          <td className="py-1.5 px-3 font-mono font-bold text-indigo-700">{seq.doc_type}</td>
                          <td className="py-1.5 px-3 text-slate-700">{seq.doc_label}</td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={seq.prefix}
                              onChange={(e) =>
                                setDocSequences((prev) =>
                                  prev.map((r) => (r.doc_type === seq.doc_type ? { ...r, prefix: e.target.value } : r))
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={seq.separator}
                              maxLength={4}
                              onChange={(e) =>
                                setDocSequences((prev) =>
                                  prev.map((r) => (r.doc_type === seq.doc_type ? { ...r, separator: e.target.value } : r))
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono text-center"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <select
                              value={seq.year_digits}
                              onChange={(e) =>
                                setDocSequences((prev) =>
                                  prev.map((r) =>
                                    r.doc_type === seq.doc_type ? { ...r, year_digits: Number(e.target.value) } : r
                                  )
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white"
                            >
                              <option value={2}>พ.ศ. 2 หลัก</option>
                              <option value={4}>พ.ศ. 4 หลัก</option>
                              <option value={0}>ไม่ใส่ปี</option>
                            </select>
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="number"
                              min={2}
                              max={8}
                              value={seq.seq_digits}
                              onChange={(e) =>
                                setDocSequences((prev) =>
                                  prev.map((r) =>
                                    r.doc_type === seq.doc_type ? { ...r, seq_digits: Number(e.target.value) } : r
                                  )
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono text-center"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="number"
                              min={1}
                              value={seq.next_seq}
                              onChange={(e) =>
                                setDocSequences((prev) =>
                                  prev.map((r) =>
                                    r.doc_type === seq.doc_type ? { ...r, next_seq: Number(e.target.value) } : r
                                  )
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 font-mono text-center"
                            />
                          </td>
                          <td className="py-1.5 px-3 font-mono font-semibold text-emerald-700">{livePreview}</td>
                          <td className="py-1.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={seqSavingType === seq.doc_type}
                              onClick={async () => {
                                setSeqSavingType(seq.doc_type);
                                try {
                                  const res = await apiRequest(`/api/erp/document-sequences/${seq.doc_type}`, {
                                    method: 'PUT',
                                    body: {
                                      prefix: seq.prefix,
                                      separator: seq.separator,
                                      year_digits: seq.year_digits,
                                      seq_digits: seq.seq_digits,
                                      next_seq: seq.next_seq
                                    }
                                  });
                                  setDocSequences((prev) =>
                                    prev.map((r) => (r.doc_type === seq.doc_type ? res.data : r))
                                  );
                                  notify(`บันทึกเลขรัน ${seq.doc_type} (${res.data.preview}) แล้ว`);
                                } catch (err) {
                                  notify(err.message, 'error');
                                } finally {
                                  setSeqSavingType('');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {seqSavingType === seq.doc_type ? '...' : 'บันทึก'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: USERS, PASSKEYS, AUTH CARDS & PERMISSIONS */}
      {activeTab === 'users' && (
        <div className="card-fit-hd">
          {/* Sub-Tab Header */}
          <div className="shrink-0 px-4 py-2 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap gap-1 bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
              {[
                ...(isAdmin ? [{ id: 'manage', label: `จัดการบัญชีผู้ใช้ (${users.length})`, icon: Users }] : []),
                { id: 'profile', label: 'บัญชีส่วนตัว & Passkey', icon: KeyRound },
                { id: 'cards', label: `บัตร NFC & บัตร ปชช. (${authCards.length})`, icon: CreditCard }
              ].map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setUsersSubTab(st.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${
                      usersSubTab === st.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {st.label}
                  </button>
                );
              })}
            </div>

            {usersSubTab === 'manage' && isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="hidden lg:flex flex-wrap items-center gap-1">
                  {[
                    ...ERP_PRIMARY_ROLES,
                    ...['approver', 'staff', 'viewer'].filter((legacy) => users.some((u) => u.role === legacy))
                  ].map((r) => {
                    const meta = getRoleMeta(r);
                    const count = users.filter((u) => u.role === r).length;
                    return (
                      <span
                        key={r}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full border tabular-nums ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}: <strong>{count}</strong>
                      </span>
                    );
                  })}
                </div>
                <button type="button" onClick={openCreateUserModal} className="btn-primary py-1! min-h-7!">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  เพิ่มผู้ใช้
                </button>
              </div>
            )}

            {usersSubTab === 'cards' && isAdmin && users.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-600">จัดการของ:</label>
                <select
                  value={authCardsTargetUid}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAuthCardsTargetUid(val);
                    loadAuthCards(val);
                  }}
                  className="px-2.5 py-1 text-xs rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">บัญชีของฉัน ({currentUser?.full_name || currentUser?.username})</option>
                  {users
                    .filter((u) => u.id !== currentUser?.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.username})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {/* Sub-Tab: Personal Profile, Password & Passkey */}
          {usersSubTab === 'profile' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {/* Personal Account & Password */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-indigo-50 text-indigo-600">
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">บัญชีส่วนตัว & รหัสผ่าน</h2>
                      <p className="text-[11px] text-slate-500">
                        บัญชี <strong>{currentUser?.username}</strong> • {getRoleMeta(currentUser?.role).label}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogoutAllDevices}
                    className="btn-soft-rose py-1! px-2.5! min-h-7! text-[11px]!"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    ออกจากทุกเครื่องอื่น
                  </button>
                </div>

                <form onSubmit={handleSaveProfile} className="pt-2 border-t border-slate-200/70 space-y-1.5">
                  <label htmlFor="profile-fullname" className="block text-[11px] font-medium text-slate-700">
                    ชื่อที่แสดงในระบบ (ซิงก์กับ Passkey Password Manager)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="profile-fullname"
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      required
                    />
                    <button type="submit" disabled={savingProfile} className="btn-secondary py-1.5! min-h-8! shrink-0">
                      {savingProfile ? 'บันทึก...' : 'อัปเดตชื่อ'}
                    </button>
                  </div>
                </form>

                <form onSubmit={handleChangePassword} className="pt-2 border-t border-slate-200/70 space-y-2.5">
                  <div>
                    <label htmlFor="pwd-current" className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      รหัสผ่านปัจจุบัน
                    </label>
                    <div className="relative">
                      <input
                        id="pwd-current"
                        type={showPwd.current ? 'text' : 'password'}
                        value={pwdForm.current_password}
                        onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                        autoComplete="current-password"
                        className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((p) => ({ ...p, current: !p.current }))}
                        aria-label={showPwd.current ? 'ซ่อนรหัสผ่านปัจจุบัน' : 'แสดงรหัสผ่านปัจจุบัน'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPwd.current ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="pwd-new" className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)
                    </label>
                    <div className="relative">
                      <input
                        id="pwd-new"
                        type={showPwd.next ? 'text' : 'password'}
                        value={pwdForm.new_password}
                        onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                        autoComplete="new-password"
                        className="w-full pl-3 pr-9 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                        minLength={8}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((p) => ({ ...p, next: !p.next }))}
                        aria-label={showPwd.next ? 'ซ่อนรหัสผ่านใหม่' : 'แสดงรหัสผ่านใหม่'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPwd.next ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <button type="submit" className="btn-primary py-1.5! min-h-8!">
                    อัปเดตรหัสผ่าน
                  </button>
                </form>
              </div>

              {/* Biometric / Passkey */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-xl bg-sky-50 text-sky-600">
                    <Fingerprint className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">ลายนิ้วมือ / Face ID / Windows Hello</h2>
                    <p className="text-[11px] text-slate-500">ลงทะเบียนอุปกรณ์เพื่อเข้าสู่ระบบและยืนยันตัวตน</p>
                  </div>
                </div>

                {!passkeyState.loading && !passkeyState.supported && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>{passkeyState.message}</div>
                  </div>
                )}

                {passkeyState.supported && passkeyCaps.supported && (
                  <div className="flex gap-2">
                    <input
                      id="passkey-nickname"
                      type="text"
                      value={passkeyName}
                      onChange={(e) => setPasskeyName(e.target.value)}
                      placeholder="ชื่อเรียกอุปกรณ์ (ไม่บังคับ)..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleRegisterPasskey}
                      disabled={passkeyBusy}
                      className="btn-primary py-1.5! min-h-8! shrink-0"
                    >
                      <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                      {passkeyBusy ? 'กำลังสแกน...' : 'ลงทะเบียน Passkey'}
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                    <span>อุปกรณ์ที่ผูกไว้ ({passkeyState.credentials.length} รายการ)</span>
                  </div>
                  {passkeyState.loading ? (
                    <div className="p-3 text-xs text-slate-400">กำลังโหลดข้อมูล...</div>
                  ) : passkeyState.credentials.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 text-xs text-slate-500 text-center bg-white">
                      ยังไม่มีลายนิ้วมือหรือ Passkey ที่ลงทะเบียนไว้
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {pagedPasskeys.map((cred) => (
                        <div
                          key={cred.id}
                          className="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-900 truncate">{cred.name}</span>
                              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-slate-100 text-slate-600">
                                {cred.backedUp || cred.deviceType === 'multiDevice' ? 'ซิงก์คลาวด์' : 'เฉพาะเครื่อง'}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              ลงทะเบียน: {formatEpochThai(cred.registeredAt) || '-'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRenamePasskey(cred)}
                              className="btn-icon min-h-7! min-w-7! text-slate-500 hover:text-indigo-700"
                              title="เปลี่ยนชื่อ"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePasskey(cred)}
                              className="btn-icon min-h-7! min-w-7! text-rose-600 hover:bg-rose-50"
                              title="ลบ"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {passkeyState.credentials.length > passkeyPageSize && (
                        <PaginationBar
                          totalItems={passkeyState.credentials.length}
                          currentPage={safePasskeyPage}
                          pageSize={passkeyPageSize}
                          onPageChange={setPasskeyPage}
                          autoFit={true}
                          compact={true}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab: Employee Auth Cards */}
          {usersSubTab === 'cards' && (
            <div className="flex-1 min-h-0 md:overflow-hidden p-4 flex flex-col gap-3">
              {!authCardsHasPin && (
                <div className="shrink-0 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>หมายเหตุ:</strong> บัญชีนี้ยังไม่ได้ตั้งรหัส <strong>PIN ลงนาม 6 หลัก</strong> — กรุณาไปตั้ง PIN ที่เมนู <strong>อนุมัติออนไลน์</strong> ก่อนใช้บัตร Login หรือลงนาม
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start flex-1 min-h-0">
                <form onSubmit={handleRegisterAuthCard} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-800">ลงทะเบียนบัตรใหม่ (HMAC-SHA256)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNewCardType('nfc');
                        setNewCardUid('');
                        setNewCardMasked('');
                      }}
                      className={`py-1.5 px-3 rounded-xl border font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        newCardType === 'nfc' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <Wifi className="w-3.5 h-3.5" /> บัตรพนักงาน NFC
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCardType('thai_id');
                        setNewCardUid('');
                        setNewCardMasked('');
                        refreshCardAgent();
                      }}
                      className={`py-1.5 px-3 rounded-xl border font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        newCardType === 'thai_id' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" /> บัตรประชาชน
                    </button>
                  </div>

                  {newCardType === 'nfc' ? (
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">รหัสบัตร NFC (แตะบัตรบนเครื่องอ่าน USB) *</label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={newCardUid}
                        onChange={(e) => setNewCardUid(e.target.value)}
                        placeholder="คลิกช่องนี้แล้วแตะบัตร NFC..."
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2 p-2.5 rounded-xl bg-white border border-slate-200">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700">PPIT Card Agent</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${cardAgentInfo.running ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                          {cardAgentInfo.running ? 'พร้อมใช้งาน' : 'ยังไม่เปิด Agent'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleReadNewThaiIdCard}
                        disabled={readingNewThaiId}
                        className="btn-secondary w-full py-1.5! min-h-8! text-xs border-indigo-200 text-indigo-800"
                      >
                        {readingNewThaiId ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CreditCard className="w-3.5 h-3.5" />}
                        {readingNewThaiId ? 'กำลังอ่านบัตร...' : 'อ่านเลขบัตรจากเครื่องอ่าน USB'}
                      </button>
                      {newCardMasked && (
                        <div className="text-emerald-700 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> อ่านบัตรสำเร็จ ({newCardMasked})
                        </div>
                      )}
                      <div className="pt-1 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-slate-500">ดาวน์โหลด Windows Agent:</span>
                        <button type="button" onClick={() => handleDownloadAgentFile('ppit-card-agent.ps1')} className="text-indigo-700 hover:underline font-medium cursor-pointer">ppit-card-agent.ps1</button>
                        <button type="button" onClick={() => handleDownloadAgentFile('start-card-agent.bat')} className="text-indigo-700 hover:underline font-medium cursor-pointer">start-card-agent.bat</button>
                        <button type="button" onClick={() => handleDownloadAgentFile('README.md')} className="text-indigo-700 hover:underline font-medium cursor-pointer">คู่มือ</button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">ชื่อเรียกบัตร (ไม่บังคับ)</label>
                    <input
                      type="text"
                      value={newCardLabel}
                      onChange={(e) => setNewCardLabel(e.target.value)}
                      placeholder={newCardType === 'nfc' ? 'เช่น บัตรพนักงานใบหลัก' : 'เช่น บัตรประชาชนพนักงาน'}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>

                  <button type="submit" disabled={addingCard || !newCardUid.trim()} className="btn-primary w-full py-1.5! min-h-8!">
                    {addingCard ? 'กำลังบันทึก...' : 'ลงทะเบียนบัตรเข้าบัญชี'}
                  </button>
                </form>

                {/* Registered Cards List */}
                <div className="space-y-2 text-xs">
                  <div className="font-semibold text-slate-800">รายการบัตรที่ผูกไว้ ({authCards.length} ใบ)</div>
                  {authCardsLoading ? (
                    <div className="text-slate-400 py-4">กำลังโหลดรายการบัตร...</div>
                  ) : authCards.length === 0 ? (
                    <div className="p-4 rounded-2xl border border-dashed border-slate-300 text-slate-500 text-center">
                      ยังไม่มีบัตร NFC หรือบัตรประชาชนที่ผูกกับบัญชีนี้
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pagedAuthCards.map((c) => (
                        <div
                          key={c.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                            c.is_active ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200 opacity-70'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  c.card_type === 'thai_id' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-violet-50 text-violet-700 border-violet-200'
                                }`}
                              >
                                {c.card_type === 'thai_id' ? 'บัตรประชาชน' : 'บัตร NFC'}
                              </span>
                              <span className="font-semibold text-slate-900 truncate">{c.card_label}</span>
                              <span className="font-mono text-[11px] text-slate-500">{c.last4_masked}</span>
                              {!c.is_active && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                  ระงับ
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              ลงทะเบียน: {formatThaiDateTime(c.created_at)} {c.last_used_at ? `• ใช้ล่าสุด: ${formatThaiDateTime(c.last_used_at)}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleAuthCard(c)}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                                c.is_active ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {c.is_active ? 'ระงับ' : 'เปิดใช้'}
                            </button>
                            <button type="button" onClick={() => handleDeleteAuthCard(c)} title="ลบบัตร" className="btn-icon min-h-7! min-w-7! text-rose-600 hover:bg-rose-50">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {authCards.length > cardsPageSize && (
                        <PaginationBar
                          totalItems={authCards.length}
                          currentPage={safeCardsPage}
                          pageSize={cardsPageSize}
                          onPageChange={setCardsPage}
                          autoFit={true}
                          compact={true}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab: Users Management Table (Admin Only) */}
          {usersSubTab === 'manage' && isAdmin && (
            <>
              <div ref={usersWrapRef} className="table-fit-hd" tabIndex={0} role="region" aria-label="ตารางจัดการผู้ใช้งาน">
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {pagedUsers.map((u) => {
                    const meta = getRoleMeta(u.role);
                    const overrideCount = Object.keys(u.permission_overrides || {}).length;
                    return (
                      <div key={u.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 text-sm">{u.full_name}</div>
                            <div className="text-xs text-slate-500">@{u.username} {u.department ? `• ${u.department}` : ''}</div>
                          </div>
                          <button
                            type="button"
                            disabled={u.id === currentUser.id}
                            onClick={() => toggleUserActive(u)}
                            className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full border cursor-pointer disabled:opacity-50 ${
                              u.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {u.is_active ? 'ใช้งานอยู่' : 'ระงับแล้ว'}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-medium ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          {overrideCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-medium">
                              กำหนดสิทธิ์เฉพาะ ({overrideCount})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-end gap-1 pt-1">
                          <button type="button" onClick={() => openEditUserModal(u)} className="btn-secondary py-1 px-2.5 text-[11px]">
                            <Pencil className="w-3.5 h-3.5" /> แก้ไขสิทธิ์
                          </button>
                          <button type="button" onClick={() => handleForceLogoutUser(u)} className="btn-icon text-amber-600 hover:bg-amber-50">
                            <LogOut className="w-4 h-4" />
                          </button>
                          {u.id !== currentUser.id && (
                            <button type="button" onClick={() => deleteUser(u)} className="btn-icon text-rose-600 hover:bg-rose-50">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <table className="hidden md:table w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4">ชื่อผู้ใช้ / ชื่อ-นามสกุล</th>
                      <th className="py-2.5 px-4">แผนก</th>
                      <th className="py-2.5 px-4">บทบาท & สิทธิ์</th>
                      <th className="py-2.5 px-4">Passkey</th>
                      <th className="py-2.5 px-4">เข้าใช้ล่าสุด</th>
                      <th className="py-2.5 px-4">สถานะ</th>
                      <th className="py-2.5 px-4 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {pagedUsers.map((u) => {
                      const meta = getRoleMeta(u.role);
                      const overrideCount = Object.keys(u.permission_overrides || {}).length;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4">
                            <div className="font-semibold text-slate-800">{u.full_name}</div>
                            <div className="text-[11px] text-slate-500">@{u.username}</div>
                          </td>
                          <td className="py-2 px-4 text-slate-500">{u.department || '-'}</td>
                          <td className="py-2 px-4">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border ${meta.badgeClass}`}>
                                {u.role === 'admin' ? <Shield className="w-3 h-3" /> : u.role === 'approver' ? <ShieldCheck className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                                {meta.label}
                              </span>
                              {overrideCount > 0 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-purple-50 text-purple-700 border border-purple-200 tabular-nums">
                                  +{overrideCount}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-4">
                            {u.passkey_count > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-medium tabular-nums">
                                <Fingerprint className="w-3 h-3" /> {u.passkey_count}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-slate-500 tabular-nums">{formatThaiDateTime(u.last_login_at)}</td>
                          <td className="py-2 px-4">
                            <button
                              type="button"
                              disabled={u.id === currentUser.id}
                              onClick={() => toggleUserActive(u)}
                              className={`px-2 py-0.5 text-[11px] font-medium rounded-full border cursor-pointer disabled:opacity-50 ${
                                u.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {u.is_active ? 'ใช้งานอยู่' : 'ระงับแล้ว'}
                            </button>
                          </td>
                          <td className="py-2 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button type="button" onClick={() => openEditUserModal(u)} className="btn-icon min-h-7! min-w-7! text-indigo-600 hover:bg-indigo-50" title="แก้ไขสิทธิ์">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => handleForceLogoutUser(u)} className="btn-icon min-h-7! min-w-7! text-amber-600 hover:bg-amber-50" title="Force Logout">
                                <LogOut className="w-3.5 h-3.5" />
                              </button>
                              {u.id !== currentUser.id && (
                                <button type="button" onClick={() => deleteUser(u)} className="btn-icon min-h-7! min-w-7! text-rose-600 hover:bg-rose-50" title="ลบผู้ใช้">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {users.length > 0 && (
                <PaginationBar
                  totalItems={users.length}
                  currentPage={safeUsersPage}
                  pageSize={usersPageSize}
                  onPageChange={setUsersPage}
                  autoFit={true}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: BACKUP DB, WIPE & AUDIT LOG (ADMIN) */}
      {activeTab === 'backup_audit' && isAdmin && (
        <div className="card-fit-hd">
          {/* Sub-Tab Header */}
          <div className="shrink-0 px-4 py-2 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap gap-1 bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
              {[
                { id: 'backup', label: `สำรองข้อมูล & กู้คืน (${backups.length})`, icon: Database },
                { id: 'wipe', label: 'ล้างข้อมูลระบบ', icon: Trash2 },
                { id: 'audit', label: `ประวัติการใช้งาน (${auditLogs.length})`, icon: History }
              ].map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setBackupSubTab(st.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer ${
                      backupSubTab === st.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {st.label}
                  </button>
                );
              })}
            </div>

            {backupSubTab === 'backup' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRunBackupNow}
                  disabled={backupRunning}
                  className="btn-primary py-1! min-h-7!"
                >
                  <Database className="w-3.5 h-3.5" />
                  {backupRunning ? 'กำลังสำรอง...' : 'สำรองข้อมูลทันที'}
                </button>
                <button onClick={handleDownloadBackup} className="btn-secondary py-1! min-h-7!">
                  <Download className="w-3.5 h-3.5" />
                  ดาวน์โหลด .db
                </button>
              </div>
            )}

            {backupSubTab === 'wipe' && (
              <button
                type="button"
                onClick={loadResetSummary}
                disabled={loadingResetSummary}
                className="btn-secondary py-1! min-h-7!"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${loadingResetSummary ? 'animate-spin' : ''}`} />
                รีเฟรชยอดล่าสุด
              </button>
            )}

            {backupSubTab === 'audit' && (
              <button onClick={handleExportAuditLogs} className="btn-secondary py-1! min-h-7!">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Export Audit Log
              </button>
            )}
          </div>

          {/* Sub-Tab 1: Backup & Restore */}
          {backupSubTab === 'backup' && (
            <div className="flex-1 min-h-0 md:overflow-hidden p-4 flex flex-col gap-3">
              {sysInfo && (
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50/60 border border-indigo-200/70 text-xs text-slate-700">
                  <div className="flex flex-wrap gap-3">
                    <span>ขนาดฐานข้อมูล: <strong>{(sysInfo.db_size_bytes / 1024).toFixed(1)} KB</strong></span>
                    <span>• สัญญา: <strong>{sysInfo.counts?.contracts || 0}</strong></span>
                    <span>• เอกสารออก: <strong>{sysInfo.counts?.outgoing || 0}</strong></span>
                    {sysInfo.last_backup && (
                      <span className="text-emerald-700">• สำรองล่าสุด: <strong>{formatThaiDateTime(sysInfo.last_backup.created_at)}</strong></span>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveBackupSettings} className="shrink-0 p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={backupSettings.auto_enabled}
                    onChange={(e) => setBackupSettings({ ...backupSettings, auto_enabled: e.target.checked })}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  สำรองอัตโนมัติทุกวัน (เก็บ 14 วัน)
                </label>
                <input
                  type="text"
                  value={backupSettings.extra_dir}
                  onChange={(e) => setBackupSettings({ ...backupSettings, extra_dir: e.target.value })}
                  placeholder="โฟลเดอร์สำรองเพิ่มเติม (เช่น D:\Backup\PPIT — เว้นว่างได้)"
                  className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                />
                <button type="submit" className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer shrink-0">
                  บันทึกตั้งค่าสำรอง
                </button>
              </form>

              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-7 border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-0">
                  <div className="shrink-0 px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    ไฟล์สำรองบนเซิร์ฟเวอร์ ({backups.length} ไฟล์)
                  </div>
                  <div ref={backupWrapRef} className="flex-1 min-h-0 md:overflow-hidden divide-y divide-slate-100 text-xs">
                    {backups.length === 0 ? (
                      <div className="py-8 text-center text-slate-400">ยังไม่มีไฟล์สำรอง</div>
                    ) : (
                      pagedBackups.map((b) => (
                        <div key={b.name} className="px-3.5 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono text-[11px] font-semibold text-slate-800 truncate">{b.name}</div>
                            <div className="text-[10px] text-slate-400">{(b.size / 1024).toFixed(1)} KB</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openWithTicket(`/api/admin/backups/${encodeURIComponent(b.name)}/download`)}
                              className="px-2 py-1 text-[11px] rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                            >
                              โหลด
                            </button>
                            <button
                              onClick={() => handleRestoreFromServer(b.name)}
                              className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 cursor-pointer"
                            >
                              กู้คืน
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  {backups.length > 0 && (
                    <PaginationBar
                      totalItems={backups.length}
                      currentPage={safeBackupPage}
                      pageSize={backupPageSize}
                      onPageChange={setBackupPage}
                      autoFit={true}
                      compact={true}
                    />
                  )}
                </div>

                <div className="lg:col-span-5 border border-amber-200 bg-amber-50/40 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-amber-950">กู้คืนฐานข้อมูลจากไฟล์ภายนอก (.db)</div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    เลือกไฟล์สำรอง `.db` จากเครื่องของคุณเพื่อกู้คืน (ระบบจะสำรองข้อมูลปัจจุบันเก็บไว้เป็น `pre-restore` ก่อนทุกครั้ง)
                  </p>
                  <div className="space-y-2">
                    <input
                      type="file"
                      accept=".db"
                      onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                      className="w-full text-xs file:mr-2 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-white file:text-slate-700 file:font-medium"
                    />
                    <button
                      onClick={handleRestoreUpload}
                      disabled={!restoreFile}
                      className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                    >
                      กู้คืนข้อมูลจากไฟล์นี้
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab 2: Selective & Full Data Reset */}
          {backupSubTab === 'wipe' && (
            <div className="flex-1 min-h-0 md:overflow-hidden p-4 flex flex-col justify-between gap-3">
              <div className="shrink-0 px-3 py-2 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  ระบบสร้างไฟล์สำรอง <code className="bg-white/80 px-1 rounded">pre-reset_*.db</code> อัตโนมัติก่อนลบจริง และ <strong>ไม่ลบผู้ใช้งาน / ตั้งค่าองค์กร / ไฟล์ใน สัญญาจริง/</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 flex-1 min-h-0 overflow-y-auto pr-1 content-start">
                {resetCategories.map((cat) => {
                  const checked = selectedResetKeys.includes(cat.key);
                  return (
                    <div
                      key={cat.key}
                      className={`p-2.5 rounded-xl border transition flex flex-col justify-between gap-2 ${
                        checked ? 'bg-rose-50/50 border-rose-300 shadow-xs' : 'bg-slate-50/60 border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleResetKey(cat.key)}
                          aria-label={`เลือกหัวข้อ ${cat.label}`}
                          className="mt-0.5 rounded border-slate-300 text-rose-600 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          {cat.group && (
                            <span className="inline-block mb-0.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 text-[9.5px] font-semibold">
                              {cat.group}
                            </span>
                          )}
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleResetKey(cat.key)}
                              className="text-xs font-bold text-slate-900 text-left cursor-pointer hover:text-rose-700 truncate"
                            >
                              {cat.label}
                            </button>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full border shrink-0 ${
                                cat.count > 0 ? 'bg-white text-slate-800 border-slate-300' : 'bg-slate-100 text-slate-400 border-slate-200'
                              }`}
                            >
                              {Number(cat.count || 0).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{cat.description}</p>
                        </div>
                      </div>
                      <div className="flex justify-end pt-1 border-t border-slate-200/60">
                        <button
                          type="button"
                          onClick={() => openResetModal('single', [cat.key])}
                          disabled={cat.count === 0}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> ล้างหัวข้อนี้
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="shrink-0 pt-2 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const allKeys = resetCategories.map((c) => c.key);
                      setSelectedResetKeys(selectedResetKeys.length === allKeys.length ? [] : allKeys);
                    }}
                    className="px-2.5 py-1 text-xs font-medium rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {selectedResetKeys.length === resetCategories.length && resetCategories.length > 0 ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทุกหัวข้อ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const saleKeys = resetCategories
                        .filter((c) => String(c.group || '').startsWith('PPIT Sale') || c.key === 'products')
                        .map((c) => c.key);
                      setSelectedResetKeys(saleKeys);
                    }}
                    className="px-2.5 py-1 text-xs font-medium rounded-xl bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 cursor-pointer"
                  >
                    เลือกเฉพาะ PPIT Sale ทั้งหมด
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deleteUploadsOnReset}
                      onChange={(e) => setDeleteUploadsOnReset(e.target.checked)}
                      className="rounded border-slate-300 text-rose-600"
                    />
                    <span>ลบไฟล์ที่อัปโหลดใน <code className="bg-slate-100 px-1 rounded">uploads/</code> ด้วย</span>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedResetKeys.length === 0}
                    onClick={() => openResetModal('selected', selectedResetKeys)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> ล้างที่เลือก ({selectedResetKeys.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => openResetModal('all_sale', ['all_sale'])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-orange-600 text-white hover:bg-orange-700 cursor-pointer shadow-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Reset ข้อมูล PPIT Sale ทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => openResetModal('all', ['all'])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> ล้างข้อมูลทั้งหมด (เริ่มระบบใหม่)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab 3: Searchable Audit Log (Auto-Fit Paginated) */}
          {backupSubTab === 'audit' && (
            <>
              <div className="shrink-0 px-3 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-col lg:flex-row gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setAuditPage(1);
                    loadAuditLogs();
                  }}
                  className="flex-1 flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={auditQ}
                      onChange={(e) => setAuditQ(e.target.value)}
                      placeholder="ค้นหารายละเอียด, ชื่อผู้ใช้..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <button type="submit" className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer">
                    ค้นหา
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  <select
                    value={auditAction}
                    onChange={(e) => {
                      setAuditAction(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">ทุกการกระทำ</option>
                    {auditFacets.actions.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  <select
                    value={auditEntity}
                    onChange={(e) => {
                      setAuditEntity(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">ทุกหมวดข้อมูล</option>
                    {auditFacets.entities.map((en) => (
                      <option key={en} value={en}>{en}</option>
                    ))}
                  </select>
                  <ThaiDateInput
                    value={auditDateFrom}
                    onChange={(e) => {
                      setAuditDateFrom(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                    placeholder="ตั้งแต่ วว/ดด/พ.ศ."
                  />
                  <ThaiDateInput
                    value={auditDateTo}
                    onChange={(e) => {
                      setAuditDateTo(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                    placeholder="ถึง วว/ดด/พ.ศ."
                  />
                </div>
              </div>

              <div ref={auditWrapRef} className="table-fit-hd">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2 px-4 whitespace-nowrap">วัน-เวลา</th>
                      <th className="py-2 px-4 whitespace-nowrap">ผู้ใช้งาน</th>
                      <th className="py-2 px-4 whitespace-nowrap">การกระทำ</th>
                      <th className="py-2 px-4 whitespace-nowrap">หมวด</th>
                      <th className="py-2 px-4">รายละเอียด</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingAudit ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">กำลังโหลดประวัติการใช้งาน...</td>
                      </tr>
                    ) : auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">ไม่พบประวัติการใช้งานตามเงื่อนไขที่เลือก</td>
                      </tr>
                    ) : (
                      pagedAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4 whitespace-nowrap text-slate-500 font-mono">{formatThaiDateTime(log.created_at)}</td>
                          <td className="py-2 px-4 whitespace-nowrap font-semibold text-slate-800">{log.username}</td>
                          <td className="py-2 px-4 whitespace-nowrap">
                            <span className={`inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full border ${ACTION_BADGE[log.action] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2 px-4 whitespace-nowrap text-slate-500">{log.entity_type}</td>
                          <td className="py-2 px-4 text-slate-800 truncate max-w-[480px]" title={log.detail}>{log.detail}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {auditLogs.length > 0 && (
                <PaginationBar
                  totalItems={auditLogs.length}
                  currentPage={safeAuditPage}
                  pageSize={auditPageSize}
                  onPageChange={setAuditPage}
                  autoFit={true}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Add / Edit Outgoing Category Modal */}
      {catModal && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-sm animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900">
                {editingCat ? `แก้ไขหมวดหมู่หนังสือ [${editingCat.code}]` : 'เพิ่มหมวดหมู่หนังสือใหม่'}
              </h3>
              <button onClick={() => setCatModal(false)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveCat} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">อักษรย่อภาษาอังกฤษ 2 ตัว *</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={catForm.code}
                    onChange={(e) => setCatForm({ ...catForm, code: e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase() })}
                    placeholder="เช่น HR, MD, QT"
                    className="w-full px-3 py-2 text-sm font-bold uppercase tracking-widest rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขรันเริ่มต้น</label>
                  <input
                    type="number"
                    min={1}
                    value={catForm.next_seq}
                    onChange={(e) => setCatForm({ ...catForm, next_seq: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อหัวข้อ / ประเภทหนังสือ *</label>
                <input
                  type="text"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  placeholder="เช่น หนังสือฝ่ายบุคคล, หนังสือรับรอง"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  required
                />
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-800">
                ตัวอย่างเลขที่ที่จะออกอัตโนมัติ:{' '}
                <strong className="font-mono">
                  {previewPrefix}-{catForm.code || 'XX'}{settings.outgoing_code_separator || ''}{String(catForm.next_seq || 1).padStart(4, '0')}
                </strong>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModal(false)}
                  className="px-4 py-2 text-sm rounded-xl border border-slate-200 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit User & Permissions Modal */}
      {userModal && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-md animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
              <div>
                <h3 className="font-bold text-slate-900">
                  {editingUser ? `แก้ไขบัญชีผู้ใช้: @${editingUser.username}` : 'เพิ่มผู้ใช้งานใหม่'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  กำหนดบทบาท 4 ระดับ และเปิด/ปิดสิทธิ์รายเมนูหรือความสามารถพิเศษได้ตามต้องการ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserModal(false);
                  setEditingUser(null);
                }}
                className="btn-icon text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้ใช้ (Username) *</label>
                  <input
                    type="text"
                    disabled={Boolean(editingUser)}
                    value={userForm.username}
                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 disabled:bg-slate-100 disabled:text-slate-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {editingUser ? 'รีเซ็ตรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)' : 'รหัสผ่านเริ่มต้น (อย่างน้อย 8 ตัวอักษร) *'}
                  </label>
                  <input
                    type="password"
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                    minLength={8}
                    placeholder={editingUser ? 'กรอกอย่างน้อย 8 ตัวอักษรหากต้องการเปลี่ยน' : 'อย่างน้อย 8 ตัวอักษร'}
                    required={!editingUser}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล *</label>
                  <input
                    type="text"
                    value={userForm.full_name}
                    onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">แผนก</label>
                  <input
                    type="text"
                    value={userForm.department}
                    onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {/* Role Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">บทบาทหลัก (Role)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(ROLE_META).map(([roleKey, meta]) => {
                    const selected = userForm.role === roleKey;
                    const disabledSelfDemote = editingUser?.id === currentUser?.id && roleKey !== 'admin';
                    return (
                      <button
                        key={roleKey}
                        type="button"
                        disabled={disabledSelfDemote}
                        onClick={() => handleUserRoleSelect(roleKey)}
                        className={`text-left p-3 rounded-xl border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          selected
                            ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{meta.shortLabel}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1.5 leading-snug">{meta.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Granular Permissions Matrix */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-800">สิทธิ์การใช้งานเฉพาะบุคคล (Permissions Matrix)</div>
                    <div className="text-[11px] text-slate-500">ปรับแต่งเพิ่ม/ลดจากค่าเริ่มต้นของบทบาทที่เลือกได้</div>
                  </div>
                  {userForm.role !== 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleUserRoleSelect(userForm.role)}
                      className="btn-secondary py-1.5 px-2.5 text-[11px]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      คืนค่าเริ่มต้นของ Role
                    </button>
                  )}
                </div>

                {userForm.role === 'admin' ? (
                  <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 flex items-center gap-2">
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ผู้ดูแลระบบ (Admin) ได้รับสิทธิ์เต็มทั้งหมดในระบบโดยอัตโนมัติ
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <fieldset className="md:col-span-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5">
                      <legend className="px-1 text-xs font-semibold text-indigo-900">สิทธิ์เข้าระบบ</legend>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {WORKSPACE_PERMISSIONS.map(({ key, label }) => (
                          <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm">
                            <input
                              type="checkbox"
                              className="size-4 accent-indigo-600"
                              checked={Boolean(userPermForm[key])}
                              onChange={(event) => setUserPermForm((previous) => ({ ...previous, [key]: event.target.checked }))}
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">สิทธิ์เข้าถึงเมนู</div>
                      {PAGE_PERMISSIONS.map((p) => (
                        <label key={p.key} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(userPermForm[p.key])}
                            onChange={(e) => setUserPermForm((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                            className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>
                            <span className="font-medium block leading-tight">{p.label}</span>
                            <span className="text-[10px] text-slate-500">{p.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">สิทธิ์ดำเนินการพิเศษ</div>
                      {ACTION_PERMISSIONS.map((p) => (
                        <label key={p.key} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(userPermForm[p.key])}
                            onChange={(e) => setUserPermForm((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                            className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>
                            <span className="font-medium block leading-tight">{p.label}</span>
                            <span className="text-[10px] text-slate-500">{p.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 z-10 -mx-6 -mb-5 px-6 py-3 bg-white/95 backdrop-blur-xs border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUserModal(false);
                    setEditingUser(null);
                  }}
                  className="btn-secondary"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="btn-primary"
                >
                  {savingUser ? 'กำลังบันทึก...' : editingUser ? 'บันทึกการเปลี่ยนแปลง' : 'สร้างผู้ใช้'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Data Reset Confirmation Modal */}
      {resetModal && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl modal-panel-hd-sm shadow-2xl border border-rose-200 animate-modal-in">
            <div className="px-6 py-4 border-b border-rose-100 bg-rose-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-800">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <h3 className="font-bold text-base">
                  {resetModal.mode === 'sale_factory_reset'
                    ? 'ยืนยันขั้นสุดท้าย: Factory Reset ระบบ PPIT Sale ทั้งหมด'
                    : resetModal.mode === 'all'
                    ? 'ยืนยันการล้างข้อมูลทั้งหมด'
                    : resetModal.mode === 'all_sale'
                    ? 'ยืนยันการล้างข้อมูล PPIT Sale ทั้งหมด'
                    : 'ยืนยันการล้างข้อมูลที่เลือก'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !resetRunning && setResetModal(null)}
                className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDataReset} className="p-6 space-y-4">
              <div className="text-xs text-slate-700 space-y-2">
                <p className="font-semibold text-slate-900">รายการที่จะถูกล้างออกจากฐานข้อมูล:</p>
                <ul className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-48 overflow-y-auto">
                  {(resetModal.keys.includes('all')
                    ? resetCategories.filter((c) => c.key !== 'ai_embeddings')
                    : resetModal.keys.includes('all_sale') || resetModal.keys.includes('sale_factory_reset')
                    ? resetCategories.filter((c) => String(c.group || '').startsWith('PPIT Sale') || c.key === 'products')
                    : resetCategories.filter((c) => resetModal.keys.includes(c.key))
                  ).map((cat) => (
                    <li key={cat.key} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">• {cat.label}</span>
                      <span className="font-semibold text-rose-700 shrink-0">
                        {Number(cat.count || 0).toLocaleString()} รายการ
                      </span>
                    </li>
                  ))}
                </ul>
                {deleteUploadsOnReset && (
                  <p className="text-[11px] text-rose-700 font-medium">
                    • รวมลบไฟล์ที่อัปโหลดในโฟลเดอร์ uploads ของหัวข้อที่เลือกด้วย (ไม่ลบโฟลเดอร์ สัญญาจริง/)
                  </p>
                )}
                <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  ระบบจะสร้างจุดสำรองปลอดภัย (pre-reset_*.db) ก่อนดำเนินการอัตโนมัติ และจะคงบัญชีผู้ใช้ การตั้งค่าระบบ และหมวดหมู่หนังสือออกไว้ครบถ้วน
                </p>
              </div>

              {resetModal.mode === 'sale_factory_reset' && (
                <label className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetDoubleConfirm}
                    onChange={(e) => setResetDoubleConfirm(e.target.checked)}
                    className="mt-0.5 rounded border-rose-400 text-rose-700"
                  />
                  <span className="font-semibold">
                    ฉันเข้าใจและยืนยันว่าจะล้างข้อมูลและตั้งค่าของ PPIT Sale ทั้งหมดทุกฟังก์ชันใน ppit-sale.db (ลูกค้า/คู่ค้า Sale, บัญชีธนาคารบริษัท, เมนู, ตัวเลือก Dropdown, สินค้า, เอกสาร, คลัง, บัญชี — ไม่กระทบ PPIT Doc และ PPIT e-GP)
                  </span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  พิมพ์คำว่า{' '}
                  <code className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-mono">
                    {resetModal.mode === 'sale_factory_reset' ? 'RESET SALE' : 'RESET'}
                  </code>{' '}
                  เพื่อยืนยัน:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder={resetModal.mode === 'sale_factory_reset' ? 'RESET SALE' : 'RESET'}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-rose-300 focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div className="sticky bottom-0 z-10 -mx-6 -mb-5 px-6 py-3 bg-white/95 backdrop-blur-xs border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={resetRunning}
                  onClick={() => setResetModal(null)}
                  className="btn-secondary"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={
                    resetRunning ||
                    resetConfirmText.trim() !== (resetModal.mode === 'sale_factory_reset' ? 'RESET SALE' : 'RESET') ||
                    (resetModal.mode === 'sale_factory_reset' && !resetDoubleConfirm)
                  }
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  {resetRunning ? 'กำลังสำรองและล้างข้อมูล...' : 'ยืนยันล้างข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
