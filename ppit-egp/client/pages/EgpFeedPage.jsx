import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Rss,
  RefreshCw,
  Settings,
  Search,
  Star,
  ExternalLink,
  StickyNote,
  Trash2,
  Plus,
  Building2,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Loader2,
  Clock,
  Play
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

const ANNOUNCE_TYPE_OPTIONS = [
  { value: '', label: 'ทุกประเภทประกาศ' },
  { value: 'D0', label: 'D0 — ประกาศเชิญชวน' },
  { value: 'B0', label: 'B0 — ร่างเอกสาร e-Bidding' },
  { value: 'W0', label: 'W0 — ประกาศผู้ชนะ' },
  { value: 'P0', label: 'P0 — แผนจัดซื้อจัดจ้าง' },
  { value: 'D1', label: 'D1 — ยกเลิกประกาศเชิญชวน' },
  { value: 'W1', label: 'W1 — ยกเลิกประกาศผู้ชนะ' },
  { value: 'W2', label: 'W2 — เปลี่ยนแปลงผู้ชนะ' }
];

const METHOD_OPTIONS = [
  { value: '', label: 'ทุกวิธีจัดหา' },
  { value: '16', label: '16 — e-bidding' },
  { value: '15', label: '15 — วิธีคัดเลือก' },
  { value: '19', label: '19 — เฉพาะเจาะจง' }
];

const TRACK_STATUSES = ['ใหม่', 'สนใจ', 'กำลังทำราคา', 'ยื่นซองแล้ว', 'ไม่สนใจ'];

function statusBadgeClass(st) {
  switch (st) {
    case 'สนใจ':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'กำลังทำราคา':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'ยื่นซองแล้ว':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'ไม่สนใจ':
      return 'bg-slate-100 text-slate-500 border-slate-200';
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
}

function triageLabel(suitability) {
  switch (suitability) {
    case 'strong':
      return 'สอดคล้องสูง';
    case 'possible':
      return 'ควรพิจารณา';
    case 'weak':
      return 'สอดคล้องต่ำ';
    default:
      return 'ข้อมูลไม่พอ';
  }
}

function triageBadgeClass(suitability) {
  switch (suitability) {
    case 'strong':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'possible':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'weak':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
}

function safeHref(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function formatSyncTime(iso) {
  if (!iso) return 'ยังไม่เคยซิงก์';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatSyncInterval(hours) {
  const value = Number(hours);
  if (!Number.isFinite(value)) return '6 ชั่วโมง';
  if (value < 1) return `ทุก ${Math.round(value * 60)} นาที`;
  if (value === 24) return 'วันละ 1 ครั้ง';
  return `ทุก ${value} ชั่วโมง`;
}

export default function EgpFeedPage({ currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_manage_egp');
  const canDelete = hasPerm(currentUser, 'can_delete_egp');
  const canAnalyze = hasPerm(currentUser, 'can_analyze_egp');

  const [summary, setSummary] = useState({
    total: 0,
    today_count: 0,
    starred_count: 0,
    matched_count: 0,
    active_watchlists: 0,
    last_sync: null,
    settings: {
      egp_auto_sync_enabled: '1',
      egp_sync_interval_hours: '6',
      egp_global_keywords: '',
      egp_notify_enabled: '0',
      egp_govspending_configured: false,
      egp_last_sync_at: ''
    }
  });
  const [items, setItems] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [watchlists, setWatchlists] = useState([]);
  const [syncLogs, setSyncLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Filters
  const [q, setQ] = useState('');
  const [announceType, setAnnounceType] = useState('');
  const [trackStatus, setTrackStatus] = useState('');
  const [watchlistId, setWatchlistId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [starredOnly, setStarredOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const tableWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableWrapRef, {
    rowHeight: 62,
    headerHeight: 38,
    buffer: 8,
    minRows: 4
  });

  // Manage Modal
  const [manageOpen, setManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState('watchlists'); // 'watchlists' | 'settings' | 'logs'
  const [newWl, setNewWl] = useState({
    name: '',
    dept_id: '',
    dept_sub_id: '',
    method_id: '',
    announce_type: 'D0',
    keywords: ''
  });
  const [savingWl, setSavingWl] = useState(false);
  const [importingPartners, setImportingPartners] = useState(false);

  // Settings form inside modal
  const [settingsForm, setSettingsForm] = useState({
    egp_auto_sync_enabled: true,
    egp_sync_interval_hours: '6',
    egp_global_keywords: '',
    egp_notify_enabled: false,
    egp_govspending_api_key: '',
    egp_govspending_configured: false
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [freeDataLoading, setFreeDataLoading] = useState(false);
  const [freeDataQuery, setFreeDataQuery] = useState('e-gp');
  const [freeDataResult, setFreeDataResult] = useState(null);
  const [govDataLoading, setGovDataLoading] = useState(false);
  const [govDataQuery, setGovDataQuery] = useState('');
  const [govDataResult, setGovDataResult] = useState(null);

  // Notes modal
  const [noteTarget, setNoteTarget] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [triageState, setTriageState] = useState(null);
  const triageAbortRef = useRef(null);
  const triageDialogRef = useRef(null);

  useEffect(() => {
    if (triageState && triageDialogRef.current && !triageDialogRef.current.open) {
      triageDialogRef.current.showModal();
    }
  }, [triageState]);

  const loadMeta = useCallback(async () => {
    try {
      const [sumRes, wlRes] = await Promise.all([
        apiRequest('/api/egp/summary'),
        apiRequest('/api/egp/watchlists')
      ]);
      setSummary(sumRes);
      setWatchlists(wlRes.data || []);
      if (sumRes.settings) {
        setSettingsForm({
          egp_auto_sync_enabled: sumRes.settings.egp_auto_sync_enabled === '1',
          egp_sync_interval_hours: String(sumRes.settings.egp_sync_interval_hours || '6'),
          egp_global_keywords: sumRes.settings.egp_global_keywords || '',
          egp_notify_enabled: sumRes.settings.egp_notify_enabled === '1',
          egp_govspending_api_key: '',
          egp_govspending_configured: sumRes.settings.egp_govspending_configured === true
        });
      }
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }, [notify]);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (announceType) qs.set('announce_type', announceType);
      if (trackStatus) qs.set('status', trackStatus);
      if (watchlistId) qs.set('watchlist_id', watchlistId);
      if (matchedOnly) qs.set('matched_only', '1');
      if (starredOnly) qs.set('starred_only', '1');
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      qs.set('page', String(currentPage));
      qs.set('limit', String(pageSize));

      const res = await apiRequest(`/api/egp/announcements?${qs.toString()}`);
      setItems(res.data || []);
      setTotalItems(res.total || 0);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [q, announceType, trackStatus, watchlistId, matchedOnly, starredOnly, dateFrom, dateTo, currentPage, pageSize, notify]);

  const loadSyncLogs = useCallback(async () => {
    try {
      const res = await apiRequest('/api/egp/sync-logs');
      setSyncLogs(res.data || []);
    } catch {}
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const t = setTimeout(loadAnnouncements, 120);
    return () => clearTimeout(t);
  }, [loadAnnouncements]);

  useEffect(() => {
    if (document.visibilityState !== 'visible') return undefined;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        Promise.all([loadMeta(), loadAnnouncements(), loadSyncLogs()]);
      }
    }, 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [loadMeta, loadAnnouncements, loadSyncLogs]);

  useEffect(() => {
    setCurrentPage(1);
  }, [q, announceType, trackStatus, watchlistId, matchedOnly, starredOnly, dateFrom, dateTo, pageSize]);

  async function handleSyncNow(singleWatchlistId = null) {
    setSyncing(true);
    try {
      const res = await apiRequest('/api/egp/sync', {
        method: 'POST',
        body: singleWatchlistId ? { watchlist_id: singleWatchlistId } : {}
      });
      if (res.errors?.length > 0 && res.status === 'error') {
        notify?.(`ซิงก์ไม่สำเร็จ: ${res.errors[0]}`, 'error');
      } else {
        notify?.(
          `ดึงประกาศ e-GP สำเร็จ: ตรวจพบ ${res.fetched_total} รายการ • บันทึกใหม่ ${res.inserted_new} รายการ`
        );
      }
      await Promise.all([loadMeta(), loadAnnouncements(), loadSyncLogs()]);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSyncing(false);
    }
  }

  async function handleToggleStar(row) {
    if (!canWrite) return;
    try {
      const nextStar = row.is_starred ? 0 : 1;
      await apiRequest(`/api/egp/announcements/${row.id}`, {
        method: 'PATCH',
        body: { is_starred: nextStar }
      });
      setItems((prev) => prev.map((it) => (it.id === row.id ? { ...it, is_starred: nextStar } : it)));
      loadMeta();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleStatusChange(row, nextStatus) {
    if (!canWrite) return;
    try {
      await apiRequest(`/api/egp/announcements/${row.id}`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });
      setItems((prev) => prev.map((it) => (it.id === row.id ? { ...it, status: nextStatus } : it)));
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleSaveNote(e) {
    e.preventDefault();
    if (!noteTarget) return;
    setSavingNote(true);
    try {
      await apiRequest(`/api/egp/announcements/${noteTarget.id}`, {
        method: 'PATCH',
        body: { notes: noteText }
      });
      setItems((prev) => prev.map((it) => (it.id === noteTarget.id ? { ...it, notes: noteText.trim() } : it)));
      notify?.('บันทึกหมายเหตุประกาศ e-GP เรียบร้อยแล้ว');
      setNoteTarget(null);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSavingNote(false);
    }
  }

  function closeTriage() {
    triageAbortRef.current?.abort();
    triageAbortRef.current = null;
    if (triageDialogRef.current?.open) triageDialogRef.current.close();
    setTriageState(null);
  }

  async function handleAiTriage(row) {
    if (triageAbortRef.current) return;
    const controller = new AbortController();
    triageAbortRef.current = controller;
    setTriageState({ row, loading: true, result: null, error: '' });
    try {
      const result = await apiRequest(`/api/egp/announcements/${row.id}/ai-triage`, {
        method: 'POST',
        signal: controller.signal
      });
      setTriageState({ row, loading: false, result, error: '' });
    } catch (err) {
      if (err.name !== 'AbortError') {
        setTriageState({ row, loading: false, result: null, error: err.message });
      }
    } finally {
      if (triageAbortRef.current === controller) triageAbortRef.current = null;
    }
  }

  async function handleDeleteAnnouncement(row) {
    if (!window.confirm(`ต้องการลบประกาศ "${row.title}" ออกจากประวัติใช่หรือไม่?`)) return;
    try {
      await apiRequest(`/api/egp/announcements/${row.id}`, { method: 'DELETE' });
      notify?.('ลบรายการออกจากประวัติแล้ว');
      await Promise.all([loadMeta(), loadAnnouncements()]);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleCreateWatchlist(e) {
    e.preventDefault();
    if (!newWl.name.trim()) return;
    setSavingWl(true);
    try {
      await apiRequest('/api/egp/watchlists', { method: 'POST', body: newWl });
      setNewWl({ name: '', dept_id: '', dept_sub_id: '', method_id: '', announce_type: 'D0', keywords: '' });
      notify?.('เพิ่มฟีดติดตาม e-GP เรียบร้อยแล้ว');
      await loadMeta();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSavingWl(false);
    }
  }

  async function handleToggleWatchlistActive(wl) {
    try {
      await apiRequest(`/api/egp/watchlists/${wl.id}`, {
        method: 'PUT',
        body: { is_active: wl.is_active ? 0 : 1 }
      });
      await loadMeta();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleDeleteWatchlist(wl) {
    if (!window.confirm(`ลบฟีดติดตาม "${wl.name}" ใช่หรือไม่? (ประวัติประกาศที่เก็บไว้แล้วจะไม่ถูกลบ)`)) return;
    try {
      await apiRequest(`/api/egp/watchlists/${wl.id}`, { method: 'DELETE' });
      notify?.('ลบฟีดติดตามแล้ว');
      await loadMeta();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleImportFromPartners() {
    setImportingPartners(true);
    try {
      const res = await apiRequest('/api/egp/watchlists/import-partners', { method: 'POST' });
      if (res.created > 0) {
        notify?.(`นำเข้าฟีดจากฐานข้อมูลคู่ค้าสำเร็จ ${res.created} หน่วยงาน`);
      } else {
        notify?.(`ไม่พบคู่ค้าที่มีรหัส e-GP ใหม่ (มีทั้งหมด ${res.total_eligible} หน่วยงาน)`);
      }
      await loadMeta();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setImportingPartners(false);
    }
  }

  async function handleSearchFreeData(e) {
    e?.preventDefault();
    setFreeDataLoading(true);
    try {
      const qs = new URLSearchParams({ q: freeDataQuery.trim() || 'e-gp', rows: '10' });
      const res = await apiRequest(`/api/egp/free-datasets?${qs.toString()}`);
      setFreeDataResult(res);
    } catch (err) {
      setFreeDataResult({ ok: false, error: err.message });
      notify?.(err.message, 'error');
    } finally {
      setFreeDataLoading(false);
    }
  }

  async function handleLoadGovData(e) {
    e?.preventDefault();
    setGovDataLoading(true);
    try {
      const qs = new URLSearchParams({ keyword: govDataQuery.trim(), limit: '50' });
      const res = await apiRequest(`/api/egp/govspending?${qs.toString()}`);
      setGovDataResult(res);
    } catch (err) {
      setGovDataResult({ ok: false, error: err.message });
      notify?.(err.message, 'error');
    } finally {
      setGovDataLoading(false);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiRequest('/api/egp/settings', {
        method: 'PUT',
        body: {
          egp_auto_sync_enabled: settingsForm.egp_auto_sync_enabled ? '1' : '0',
          egp_sync_interval_hours: settingsForm.egp_sync_interval_hours,
          egp_global_keywords: settingsForm.egp_global_keywords,
          egp_notify_enabled: settingsForm.egp_notify_enabled ? '1' : '0',
          ...(settingsForm.egp_govspending_api_key.trim()
            ? { egp_govspending_api_key: settingsForm.egp_govspending_api_key.trim() }
            : {})
        }
      });
      notify?.('บันทึกการตั้งค่าซิงก์ e-GP อัตโนมัติเรียบร้อยแล้ว');
      await loadMeta();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="page-fit-hd">
      {/* Header */}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              ติดตามประกาศ e-GP (RSS รายวัน)
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
              <Rss className="w-3 h-3" />
              RSS ฟรี • เก็บประวัติใน SQLite
            </span>
          </div>
          <p className="text-xs text-slate-500 truncate">
            ซิงก์ล่าสุด: {formatSyncTime(summary.settings?.egp_last_sync_at || summary.last_sync?.created_at)} •{' '}
            {summary.settings?.egp_auto_sync_enabled === '1'
              ? `ซิงก์อัตโนมัติ ${formatSyncInterval(summary.settings?.egp_sync_interval_hours || 6)}`
              : 'ปิดซิงก์อัตโนมัติ'} • หน้าจออัปเดตอัตโนมัติทุก 60 วินาที
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setManageOpen(true);
              loadSyncLogs();
            }}
            className="btn-secondary py-1.5! min-h-8!"
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            จัดการฟีด &amp; ตั้งค่า ({watchlists.filter((w) => w.is_active).length})
          </button>
          {canWrite && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => handleSyncNow(null)}
              className="btn-primary py-1.5! min-h-8!"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {syncing ? 'กำลังดึงประกาศ e-GP...' : 'ดึงประกาศ e-GP ตอนนี้'}
            </button>
          )}
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
              <Rss className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span className="truncate">ประวัติสะสมทั้งหมด</span>
            </div>
            <div className="text-[10px] text-slate-400 truncate">บันทึกไม่ซ้ำในฐานข้อมูล</div>
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums shrink-0">{summary.total || 0}</div>
        </div>

        <div className="bg-white rounded-xl border border-sky-200/80 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-sky-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="truncate">ประกาศวันนี้</span>
            </div>
            <div className="text-[10px] text-sky-600/80 truncate">ลงวันที่ประกาศวันนี้</div>
          </div>
          <div className="text-xl font-bold text-sky-900 tabular-nums shrink-0">{summary.today_count || 0}</div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200/80 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-emerald-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">ตรงคีย์เวิร์ดที่สนใจ</span>
            </div>
            <div className="text-[10px] text-emerald-600/80 truncate">จับคู่คำค้นอัตโนมัติ</div>
          </div>
          <div className="text-xl font-bold text-emerald-900 tabular-nums shrink-0">{summary.matched_count || 0}</div>
        </div>

        <div className="bg-white rounded-xl border border-amber-200/80 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-amber-800 flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="truncate">ปักหมุดติดตาม</span>
            </div>
            <div className="text-[10px] text-amber-700/80 truncate">รายการสำคัญที่เลือกไว้</div>
          </div>
          <div className="text-xl font-bold text-amber-900 tabular-nums shrink-0">{summary.starred_count || 0}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="shrink-0 bg-white rounded-2xl border border-slate-200 px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาเลขโครงการ, ชื่อโครงการ, วิธีจัดหา, คำค้น..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <select
            value={announceType}
            onChange={(e) => setAnnounceType(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700"
          >
            {ANNOUNCE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select
            value={trackStatus}
            onChange={(e) => setTrackStatus(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700"
          >
            <option value="">ทุกสถานะติดตาม</option>
            {TRACK_STATUSES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            value={watchlistId}
            onChange={(e) => setWatchlistId(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 max-w-[180px]"
          >
            <option value="">ทุกฟีดที่ติดตาม</option>
            {watchlists.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>

          <div className="w-32">
            <ThaiDateInput
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              placeholder="ตั้งแต่วันที่"
              className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            />
          </div>
          <div className="w-32">
            <ThaiDateInput
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              placeholder="ถึงวันที่"
              className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
            />
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={matchedOnly}
              onChange={(e) => setMatchedOnly(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            ตรงคีย์เวิร์ด
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 px-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={starredOnly}
              onChange={(e) => setStarredOnly(e.target.checked)}
              className="rounded border-slate-300 text-amber-500"
            />
            ปักหมุด
          </label>
        </div>
      </div>

      {/* Table Card */}
      <div className="card-fit-hd">
        <div
          ref={tableWrapRef}
          tabIndex={0}
          role="region"
          aria-label="ตารางประวัติประกาศ e-GP"
          className="table-fit-hd"
        >
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-400">กำลังโหลดประวัติประกาศ e-GP...</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Rss className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-600">
                ยังไม่มีประกาศ e-GP ในฐานข้อมูลตามเงื่อนไขที่เลือก
              </div>
              {canWrite && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => handleSyncNow(null)}
                  className="btn-primary"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  ดึงประกาศ e-GP จากกรมบัญชีกลางตอนนี้
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {items.map((row) => {
                  const url = safeHref(row.link);
                  return (
                    <div key={row.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleToggleStar(row)}
                            className="p-1 rounded-lg hover:bg-amber-50 cursor-pointer"
                            aria-label="ปักหมุด"
                          >
                            <Star
                              className={`w-4 h-4 ${row.is_starred ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`}
                            />
                          </button>
                          <span className="font-mono text-xs font-bold text-indigo-700">{row.project_id || '-'}</span>
                          <span className="text-[11px] text-slate-500">{formatThaiDate(row.pub_date)}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeClass(row.status)}`}>
                          {row.status}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 leading-relaxed">{row.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {row.announce_label || row.announce_type} • {row.method_name || '-'}
                      </div>
                      {row.matched_keywords && (
                        <div className="flex flex-wrap gap-1">
                          {row.matched_keywords.split(',').map((kw, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                            >
                              {kw.trim()}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        {canWrite && (
                          <select
                            value={row.status}
                            onChange={(e) => handleStatusChange(row, e.target.value)}
                            className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white"
                          >
                            {TRACK_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        )}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!canAnalyze || triageState?.loading}
                            onClick={() => handleAiTriage(row)}
                            title="ประเมินความเหมาะสมเบื้องต้นด้วย Local AI"
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-violet-200 bg-violet-50 text-violet-700 text-xs font-semibold disabled:opacity-50"
                          >
                            {triageState?.loading && triageState.row.id === row.id
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                            AI ประเมิน
                          </button>
                          {url && (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> เปิดดู
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <table className="hidden md:table w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-600 sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-2.5 w-9 text-center"></th>
                    <th className="py-2.5 px-3 w-32">วันที่ / เลขโครงการ</th>
                    <th className="py-2.5 px-3 w-48">ประเภท &amp; วิธีจัดหา</th>
                    <th className="py-2.5 px-3">ชื่อโครงการ / เรื่องที่ประกาศ</th>
                    <th className="py-2.5 px-3 w-32">สถานะติดตาม</th>
                    <th className="py-2.5 px-3 w-28 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row) => {
                    const url = safeHref(row.link);
                    return (
                      <tr key={row.id} className="hover:bg-indigo-50/25 transition">
                        <td className="py-2 px-2.5 text-center align-middle">
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => handleToggleStar(row)}
                            title={row.is_starred ? 'ยกเลิกปักหมุด' : 'ปักหมุดติดตาม'}
                            className="p-1 rounded-lg hover:bg-amber-50 cursor-pointer disabled:opacity-50"
                          >
                            <Star
                              className={`w-4 h-4 ${row.is_starred ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`}
                            />
                          </button>
                        </td>
                        <td className="py-2 px-3 align-middle whitespace-nowrap">
                          <div className="font-mono font-bold text-indigo-700">{row.project_id || '-'}</div>
                          <div className="text-[11px] text-slate-500">{formatThaiDate(row.pub_date)}</div>
                        </td>
                        <td className="py-2 px-3 align-middle">
                          <div className="font-semibold text-slate-800 truncate max-w-[190px]" title={row.announce_label}>
                            <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] mr-1">
                              {row.announce_type || 'RSS'}
                            </span>
                            {row.announce_label || '-'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[190px]" title={row.method_name}>
                            {row.method_name || '-'}
                          </div>
                        </td>
                        <td className="py-2 px-3 align-middle">
                          <div className="font-medium text-slate-900 line-clamp-2" title={row.title}>
                            {row.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {row.watchlist_name && (
                              <span className="text-[10px] text-slate-400">ฟีด: {row.watchlist_name}</span>
                            )}
                            {row.matched_keywords &&
                              row.matched_keywords.split(',').map((kw, i) => (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                                >
                                  {kw.trim()}
                                </span>
                              ))}
                            {row.notes && (
                              <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 rounded border border-amber-200 truncate max-w-[200px]">
                                โน้ต: {row.notes}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 align-middle">
                          <select
                            disabled={!canWrite}
                            value={row.status || 'ใหม่'}
                            onChange={(e) => handleStatusChange(row, e.target.value)}
                            className={`px-2 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${statusBadgeClass(row.status)}`}
                          >
                            {TRACK_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-3 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canAnalyze || triageState?.loading}
                              onClick={() => handleAiTriage(row)}
                              title="ประเมินความเหมาะสมเบื้องต้นด้วย Local AI"
                              aria-label={`ประเมินประกาศ ${row.project_id || row.title} ด้วย AI`}
                              className="p-1.5 rounded-lg text-violet-700 hover:bg-violet-50 cursor-pointer disabled:opacity-50"
                            >
                              {triageState?.loading && triageState.row.id === row.id
                                ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                : <Sparkles className="w-4 h-4" aria-hidden="true" />}
                            </button>
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="เปิดประกาศจริงบนเว็บไซต์ e-GP"
                                className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNoteTarget(row);
                                  setNoteText(row.notes || '');
                                }}
                                title="บันทึกโน้ต"
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <StickyNote className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteAnnouncement(row)}
                                title="ลบรายการ"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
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

        <PaginationBar
          totalItems={totalItems}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          autoFit={true}
        />
      </div>

      {triageState && (
        <dialog
          ref={triageDialogRef}
          closedby="any"
          aria-labelledby="egp-ai-triage-title"
          onClose={closeTriage}
          className="egp-triage-dialog fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-y-auto border-0 bg-transparent p-3 sm:p-6 backdrop:bg-slate-950/50"
        >
          <section
            className="mx-auto bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
          >
            <header className="px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-violet-700 text-xs font-semibold">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Local AI • ประเมินเบื้องต้น
                </div>
                <h1 id="egp-ai-triage-title" className="text-base sm:text-lg font-bold text-slate-900 mt-1 leading-relaxed">
                  {triageState.row.title}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  โครงการ {triageState.row.project_id || '-'} • {triageState.row.method_name || triageState.row.announce_label || 'ไม่ระบุวิธีจัดหา'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeTriage}
                autoFocus
                className="shrink-0 p-2 rounded-xl text-slate-500 hover:bg-slate-200"
                aria-label="ปิดผลประเมิน"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {triageState.loading && (
                <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800" role="status">
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                  กำลังเทียบประกาศกับรายการสินค้าและสัญญาในระบบผ่าน Local AI...
                </div>
              )}

              {triageState.error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
                  <div className="font-semibold">วิเคราะห์ไม่สำเร็จ</div>
                  <div className="mt-1 leading-relaxed">{triageState.error}</div>
                  <button
                    type="button"
                    onClick={() => handleAiTriage(triageState.row)}
                    className="mt-3 px-3 py-2 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100"
                  >
                    ลองอีกครั้ง
                  </button>
                </div>
              )}

              {triageState.result && (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`px-2.5 py-1 rounded-full border text-xs font-bold ${triageBadgeClass(triageState.result.analysis.suitability)}`}>
                        {triageLabel(triageState.result.analysis.suitability)}
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-700 tabular-nums">
                        {triageState.result.analysis.score}/100
                        <span className="font-sans font-normal text-[11px] text-slate-500 ml-1">คะแนนประเมิน ไม่ใช่โอกาสชนะ</span>
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed mt-3">{triageState.result.analysis.summary}</p>
                    <div className="text-[11px] text-slate-400 mt-3">
                      โมเดล {triageState.result.model || '-'} • ประเมิน {formatSyncTime(triageState.result.analyzed_at)}
                    </div>
                  </div>

                  {[
                    { title: 'เหตุผลที่อาจตรงกับ PPIT', values: triageState.result.analysis.reasons },
                    { title: 'ข้อควรระวัง', values: triageState.result.analysis.concerns },
                    { title: 'สิ่งที่ควรตรวจต่อจาก TOR', values: triageState.result.analysis.questions }
                  ].map((section) => (
                    <section key={section.title} className="rounded-xl border border-slate-200 p-4">
                      <h3 className="text-xs font-bold text-slate-700">{section.title}</h3>
                      {section.values.length ? (
                        <ul className="mt-2 space-y-1.5 list-disc pl-5 text-xs text-slate-600 leading-relaxed">
                          {section.values.map((item, index) => <li key={`${section.title}-${index}`}>{item}</li>)}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400 mt-2">ไม่มีข้อมูล</p>
                      )}
                    </section>
                  ))}

                  <div className="grid md:grid-cols-2 gap-3">
                    {[
                      { title: 'สินค้าในระบบที่อาจเกี่ยวข้อง', values: triageState.result.analysis.product_matches },
                      { title: 'สัญญาในระบบที่อาจเกี่ยวข้อง', values: triageState.result.analysis.contract_matches }
                    ].map((section) => (
                      <section key={section.title} className="rounded-xl border border-slate-200 p-4">
                        <h3 className="text-xs font-bold text-slate-700">{section.title}</h3>
                        {section.values.length ? (
                          <ul className="mt-2 space-y-2">
                            {section.values.map((item) => (
                              <li key={item.id} className="text-xs leading-relaxed">
                                <span className="font-semibold text-slate-800">{item.label}</span>
                                {item.reason && <span className="block text-slate-500 mt-0.5">{item.reason}</span>}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-400 mt-2">ไม่พบรายการที่ยืนยันได้จากข้อมูลในระบบ</p>
                        )}
                      </section>
                    ))}
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 leading-relaxed">
                    ผลนี้ใช้ข้อมูล RSS ของประกาศและข้อมูลสินค้า/ชื่อสัญญาในระบบเท่านั้น ยังไม่ได้อ่าน TOR หรือเอกสารแนบฉบับเต็ม
                    ({triageState.result.basis.products_considered} รายการสินค้า, {triageState.result.basis.contracts_considered} สัญญาที่ตรวจเทียบ)
                    โปรดเปิดประกาศจริงและให้ผู้รับผิดชอบตรวจสอบก่อนตัดสินใจ
                  </div>
                </>
              )}
            </div>
          </section>
        </dialog>
      )}

      {/* Note Modal */}
      {noteTarget && (
        <div className="modal-backdrop-hd">
          <form
            onSubmit={handleSaveNote}
            className="bg-white rounded-2xl shadow-2xl modal-panel-hd-sm border border-slate-200 animate-modal-in"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                บันทึกโน้ต — {noteTarget.project_id || 'ประกาศ e-GP'}
              </h3>
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600 line-clamp-2">{noteTarget.title}</p>
              <textarea
                rows={4}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="จดบันทึกทีมขาย / ราคาประเมิน / กำหนดยื่นซอง..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setNoteTarget(null)} className="btn-secondary">
                ยกเลิก
              </button>
              <button type="submit" disabled={savingNote} className="btn-primary">
                {savingNote ? 'กำลังบันทึก...' : 'บันทึกโน้ต'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Watchlists, Auto-Sync Settings & Logs Modal */}
      {manageOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-lg border border-slate-200 animate-modal-in">
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700 shrink-0">
                  <Rss className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    จัดการฟีดติดตาม e-GP และตั้งค่าซิงก์อัตโนมัติ
                  </h2>
                  <p className="text-xs text-slate-500">
                    เพิ่มหน่วยงาน/คำค้นที่สนใจ หรือดึงรหัส e-GP จากฐานข้อมูลคู่ค้าในระบบ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="shrink-0 flex gap-2 px-5 pt-3 border-b border-slate-200 bg-white">
              {[
                { id: 'watchlists', label: `ฟีดที่ติดตาม (${watchlists.length})` },
                { id: 'settings', label: 'ตั้งค่าซิงก์อัตโนมัติ & คีย์เวิร์ดกลาง' },
                { id: 'logs', label: `ประวัติการซิงก์ (${syncLogs.length})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setManageTab(t.id)}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                    manageTab === t.id
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
              {manageTab === 'watchlists' && (
                <>
                  {canWrite && (
                    <form onSubmit={handleCreateWatchlist} className="bg-slate-50/80 rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-slate-800">เพิ่มฟีดติดตามใหม่</h3>
                        <button
                          type="button"
                          disabled={importingPartners}
                          onClick={handleImportFromPartners}
                          className="btn-soft-sky py-1! min-h-7! text-[11px]!"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          {importingPartners ? 'กำลังนำเข้า...' : 'นำเข้าจากคู่ค้าที่มีรหัส e-GP'}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">ชื่อฟีดติดตาม *</label>
                          <input
                            type="text"
                            required
                            value={newWl.name}
                            onChange={(e) => setNewWl({ ...newWl, name: e.target.value })}
                            placeholder="เช่น รพ.เป้าหมาย (D0)"
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">รหัสหน่วยงานหลัก (deptId)</label>
                          <input
                            type="text"
                            value={newWl.dept_id}
                            onChange={(e) => setNewWl({ ...newWl, dept_id: e.target.value })}
                            placeholder="ว่าง = ทุกหน่วยงาน (เช่น 0205)"
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">รหัสหน่วยงานย่อย (deptsubId)</label>
                          <input
                            type="text"
                            value={newWl.dept_sub_id}
                            onChange={(e) => setNewWl({ ...newWl, dept_sub_id: e.target.value })}
                            placeholder="เช่น 0205090001"
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">ประเภทประกาศ</label>
                          <select
                            value={newWl.announce_type}
                            onChange={(e) => setNewWl({ ...newWl, announce_type: e.target.value })}
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                          >
                            {ANNOUNCE_TYPE_OPTIONS.map((o) => (
                              <option key={o.value || 'all'} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">วิธีจัดหา</label>
                          <select
                            value={newWl.method_id}
                            onChange={(e) => setNewWl({ ...newWl, method_id: e.target.value })}
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                          >
                            {METHOD_OPTIONS.map((o) => (
                              <option key={o.value || 'all'} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">คีย์เวิร์ดเฉพาะฟีด (คั่นด้วยจุลภาค)</label>
                          <input
                            type="text"
                            value={newWl.keywords}
                            onChange={(e) => setNewWl({ ...newWl, keywords: e.target.value })}
                            placeholder="เช่น คอมพิวเตอร์, เครือข่าย, ซอฟต์แวร์"
                            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button type="submit" disabled={savingWl} className="btn-primary py-1.5! min-h-8!">
                          <Plus className="w-3.5 h-3.5" />
                          {savingWl ? 'กำลังบันทึก...' : 'เพิ่มฟีดติดตาม'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
                    {watchlists.map((wl) => (
                      <div key={wl.id} className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">{wl.name}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {wl.announce_type || 'ALL'}
                            </span>
                            {wl.dept_id && (
                              <span className="text-[11px] text-slate-500 font-mono">deptId={wl.dept_id}</span>
                            )}
                            {wl.dept_sub_id && (
                              <span className="text-[11px] text-slate-500 font-mono">deptsubId={wl.dept_sub_id}</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3">
                            <span>ซิงก์ล่าสุด: {formatSyncTime(wl.last_synced_at)}</span>
                            {wl.last_count_by_day > 0 && <span>ประกาศวันนี้: {wl.last_count_by_day}</span>}
                            {wl.keywords && <span className="text-emerald-700">คำค้น: {wl.keywords}</span>}
                          </div>
                          {wl.last_error && (
                            <div className="text-[11px] text-rose-600 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              {wl.last_error}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                disabled={syncing}
                                onClick={() => handleSyncNow(wl.id)}
                                className="btn-secondary py-1! min-h-7! text-[11px]!"
                                title="ซิงก์เฉพาะฟีดนี้"
                              >
                                <Play className="w-3 h-3" /> ซิงก์ฟีดนี้
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleWatchlistActive(wl)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                  wl.is_active
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {wl.is_active ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteWatchlist(wl)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="ลบฟีด"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {manageTab === 'settings' && (
                <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <div className="text-xs font-bold text-slate-900">เปิดการซิงก์ประกาศ e-GP อัตโนมัติ</div>
                        <div className="text-[11px] text-slate-500">
                          ระบบจะดึง RSS ของทุกฟีดที่เปิดใช้งานแล้วเก็บสะสมลง SQLite โดยไม่ซ้ำให้อัตโนมัติ
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settingsForm.egp_auto_sync_enabled}
                        onChange={(e) => setSettingsForm({ ...settingsForm, egp_auto_sync_enabled: e.target.checked })}
                        className="w-4 h-4 rounded text-indigo-600"
                      />
                    </label>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ความถี่ในการซิงก์อัตโนมัติ</label>
                      <select
                        value={settingsForm.egp_sync_interval_hours}
                        onChange={(e) => setSettingsForm({ ...settingsForm, egp_sync_interval_hours: e.target.value })}
                        className="w-full sm:w-56 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="0.25">ทุก 15 นาที</option>
                        <option value="0.5">ทุก 30 นาที</option>
                        <option value="1">ทุก 1 ชั่วโมง</option>
                        <option value="2">ทุก 2 ชั่วโมง</option>
                        <option value="4">ทุก 4 ชั่วโมง</option>
                        <option value="6">ทุก 6 ชั่วโมง (แนะนำ)</option>
                        <option value="12">ทุก 12 ชั่วโมง</option>
                        <option value="24">วันละ 1 ครั้ง (ทุก 24 ชม.)</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <label className="block text-xs font-bold text-slate-900">
                      คีย์เวิร์ดกลางสำหรับคัดกรองประกาศที่สนใจ (คั่นด้วยเครื่องหมายจุลภาค , )
                    </label>
                    <textarea
                      rows={3}
                      value={settingsForm.egp_global_keywords}
                      onChange={(e) => setSettingsForm({ ...settingsForm, egp_global_keywords: e.target.value })}
                      placeholder="เช่น คอมพิวเตอร์, แม่ข่าย, เครือข่าย, ซอฟต์แวร์, UPS, กล้องวงจรปิด"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={settingsForm.egp_notify_enabled}
                        onChange={(e) => setSettingsForm({ ...settingsForm, egp_notify_enabled: e.target.checked })}
                        className="rounded text-indigo-600"
                      />
                      แจ้งเตือนเข้า Telegram / LINE อัตโนมัติเมื่อซิงก์รอบปกติพบประกาศใหม่ที่ตรงคีย์เวิร์ด
                    </label>
                  </div>

                  <div className="p-4 rounded-2xl bg-violet-50/70 border border-violet-200 space-y-3">
                    <div>
                      <div className="text-xs font-bold text-violet-900">ข้อมูลสรุปจัดซื้อจัดจ้างจาก data.go.th ปี 2568</div>
                      <div className="text-[11px] text-violet-700">
                        ดาวน์โหลดฟรีแบบ CSV ไม่ต้องใช้ API Key
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={govDataQuery}
                        onChange={(e) => setGovDataQuery(e.target.value)}
                        placeholder="ค้นชื่อหน่วยงาน / รหัสหน่วยงาน"
                        className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-violet-300 bg-white"
                      />
                      <button
                        type="button"
                        disabled={govDataLoading}
                        onClick={handleLoadGovData}
                        className="btn-secondary py-1.5! min-h-8!"
                      >
                        <Search className="w-3.5 h-3.5" />
                        {govDataLoading ? 'กำลังโหลดข้อมูล...' : 'ดึงข้อมูล 2568'}
                      </button>
                    </div>
                    {govDataResult?.error && (
                      <div className="text-[11px] text-rose-700">{govDataResult.error}</div>
                    )}
                    {govDataResult?.ok && (
                      <div className="space-y-2">
                        <div className="text-[11px] text-slate-600">
                          พบ {govDataResult.total || 0} รายการ
                          {govDataResult.keyword ? ` ที่ตรงกับ “${govDataResult.keyword}”` : ''}
                        </div>
                        <div className="overflow-x-auto border border-violet-100 rounded-xl">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead className="bg-violet-50 text-violet-800">
                              <tr>
                                {(govDataResult.headers || []).slice(0, 7).map((header) => (
                                  <th key={header} className="py-2 px-2 whitespace-nowrap">{header}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-violet-100 bg-white">
                              {(govDataResult.data || []).map((row, index) => (
                                <tr key={index}>
                                  {(govDataResult.headers || []).slice(0, 7).map((header) => (
                                    <td key={header} className="py-2 px-2 whitespace-nowrap">
                                      {row[header] || '-'}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                              {(govDataResult.data || []).length === 0 && (
                                <tr>
                                  <td colSpan={7} className="py-4 text-center text-slate-400">ไม่พบข้อมูลที่ตรงเงื่อนไข</td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-3">
                    <div className="text-xs font-bold text-sky-900">ชุดข้อมูลเปิดฟรีจาก data.go.th (ไม่ใช้ API Key)</div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={freeDataQuery}
                        onChange={(e) => setFreeDataQuery(e.target.value)}
                        placeholder="เช่น e-gp, govspending"
                        className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-sky-300 bg-white"
                      />
                      <button
                        type="button"
                        disabled={freeDataLoading}
                        onClick={handleSearchFreeData}
                        className="btn-secondary py-1.5! min-h-8!"
                      >
                        <Search className="w-3.5 h-3.5" />
                        {freeDataLoading ? 'กำลังค้นหา...' : 'ค้นชุดข้อมูลเปิด'}
                      </button>
                    </div>
                    {freeDataResult?.error && (
                      <div className="text-[11px] text-rose-700">{freeDataResult.error}</div>
                    )}
                    {freeDataResult?.ok && (
                      <div className="space-y-2">
                        <div className="text-[11px] text-slate-600">พบ {freeDataResult.total || 0} ชุดข้อมูล</div>
                        <div className="grid gap-2">
                          {(freeDataResult.data || []).map((dataset) => (
                            <div key={dataset.id} className="rounded-xl bg-white border border-sky-100 p-3">
                              <div className="text-xs font-bold text-slate-900">{dataset.title || dataset.name}</div>
                              <div className="text-[11px] text-slate-500 mt-1">{dataset.organization}</div>
                              {dataset.resources?.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {dataset.resources.slice(0, 4).map((resource, index) => (
                                    <a
                                      key={`${dataset.id}-${index}`}
                                      href={resource.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[10px] font-semibold text-sky-700 hover:bg-sky-100"
                                    >
                                      {resource.format || 'ดาวน์โหลด'}: {resource.name}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {canWrite && (
                    <div className="flex justify-end">
                      <button type="submit" disabled={savingSettings} className="btn-primary">
                        <CheckCircle2 className="w-4 h-4" />
                        {savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                      </button>
                    </div>
                  )}
                </form>
              )}

              {manageTab === 'logs' && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                      <tr>
                        <th className="py-2 px-3">เวลาที่ทำงาน</th>
                        <th className="py-2 px-3">รูปแบบ</th>
                        <th className="py-2 px-3 text-right">ฟีด</th>
                        <th className="py-2 px-3 text-right">ดึงได้</th>
                        <th className="py-2 px-3 text-right">เข้าใหม่</th>
                        <th className="py-2 px-3">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {syncLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            ยังไม่มีประวัติการซิงก์
                          </td>
                        </tr>
                      ) : (
                        syncLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="py-2 px-3 whitespace-nowrap text-slate-700">{log.created_at}</td>
                            <td className="py-2 px-3">{log.trigger_source === 'scheduler' ? 'อัตโนมัติ' : 'กดเอง'}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{log.watchlists_run}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{log.fetched_total}</td>
                            <td className="py-2 px-3 text-right tabular-nums font-bold text-emerald-700">+{log.inserted_new}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  log.status === 'ok'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : log.status === 'partial'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                {log.status}
                              </span>
                              {log.error_message && (
                                <span className="ml-2 text-[11px] text-rose-600">{log.error_message}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
