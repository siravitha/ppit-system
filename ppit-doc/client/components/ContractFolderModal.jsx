import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Folder,
  FolderOpen,
  FolderPlus,
  Upload,
  RefreshCw,
  Search,
  ChevronRight,
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  File as FileIcon,
  Eye,
  Download,
  Trash2,
  FolderSync,
  Copy,
  Check,
  ExternalLink
} from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import { formatThaiDateTime } from '../../../client/src/utils/format';

function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(ms) {
  return formatThaiDateTime(ms);
}

export default function ContractFolderModal({
  currentUser,
  onClose,
  onPreviewFile,
  onOpenContract,
  onImportFolder,
  notify
}) {
  const canWrite = hasPerm(currentUser, 'can_write_docs');
  const canDelete = hasPerm(currentUser, 'can_delete');

  const [rootKey, setRootKey] = useState('source');
  const [currentPath, setCurrentPath] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState({
    roots: [],
    currentRoot: 'source',
    currentPath: '',
    displayPath: 'สัญญาจริง',
    absPath: '',
    breadcrumbs: [{ name: 'สัญญาจริง', path: '' }],
    folders: [],
    files: []
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [copiedPath, setCopiedPath] = useState(false);
  const fileInputRef = useRef(null);

  const loadDirectory = useCallback(
    async (targetRoot = rootKey, targetPath = currentPath, query = search) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ root: targetRoot });
        if (targetPath) params.set('path', targetPath);
        if (query.trim()) params.set('q', query.trim());
        const res = await apiRequest(`/api/contracts/storage/list?${params.toString()}`);
        setData(res);
      } catch (err) {
        notify?.(err.message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [rootKey, currentPath, search, notify]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      loadDirectory(rootKey, currentPath, search);
    }, 120);
    return () => clearTimeout(t);
  }, [rootKey, currentPath, search, loadDirectory]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function switchRoot(nextRoot) {
    setRootKey(nextRoot);
    setCurrentPath('');
    setCreatingFolder(false);
    setNewFolderName('');
  }

  function navigateTo(nextPath) {
    setCurrentPath(nextPath || '');
  }

  function goUp() {
    if (!currentPath) return;
    const parts = currentPath.split('/').filter(Boolean);
    parts.pop();
    setCurrentPath(parts.join('/'));
  }

  async function handleCopyPath() {
    const text = data.absPath || data.displayPath || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(true);
      notify?.('คัดลอกเส้นทางโฟลเดอร์แล้ว');
      setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      notify?.(`ตำแหน่งโฟลเดอร์: ${text}`);
    }
  }

  async function handleCreateFolder(e) {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    try {
      await apiRequest('/api/contracts/storage/mkdir', {
        method: 'POST',
        body: { root: rootKey, path: currentPath, name }
      });
      notify?.(`สร้างโฟลเดอร์ "${name}" เรียบร้อยแล้ว`);
      setCreatingFolder(false);
      setNewFolderName('');
      loadDirectory(rootKey, currentPath, search);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleUploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('root', rootKey);
      fd.append('path', currentPath);
      for (const f of files.slice(0, 30)) {
        fd.append('files', f);
      }
      const res = await apiRequest('/api/contracts/storage/upload', {
        method: 'POST',
        body: fd
      });
      notify?.(`อัปโหลดเข้าโฟลเดอร์สำเร็จ ${(res.uploaded || []).length} ไฟล์`);
      loadDirectory(rootKey, currentPath, search);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDownloadFile(file) {
    try {
      const url = await buildSecureDownloadUrl(
        '/api/files',
        { path: file.relPath, download: '1' },
        { scope: 'file', target: file.relPath }
      );
      window.open(url, '_blank');
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleDeleteItem(itemPath, label) {
    if (!window.confirm(`ยืนยันการลบ "${label}" ออกจากโฟลเดอร์ ?`)) return;
    try {
      await apiRequest('/api/contracts/storage/item', {
        method: 'DELETE',
        body: { root: rootKey, path: itemPath }
      });
      notify?.(`ลบ "${label}" เรียบร้อยแล้ว`);
      loadDirectory(rootKey, currentPath, search);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleScanImport() {
    if (!onImportFolder) return;
    await onImportFolder();
    loadDirectory(rootKey, currentPath, search);
  }

  const renderFileIcon = (ext) => {
    if (ext === '.pdf') return <FileText className="w-4.5 h-4.5 text-rose-600 shrink-0" aria-hidden="true" />;
    if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      return <ImageIcon className="w-4.5 h-4.5 text-sky-600 shrink-0" aria-hidden="true" />;
    }
    return <FileIcon className="w-4.5 h-4.5 text-slate-500 shrink-0" aria-hidden="true" />;
  };

  return (
    <div
      className="modal-backdrop-hd"
      role="dialog"
      aria-modal="true"
      aria-label="หน้าต่างเปิดโฟลเดอร์ที่จัดเก็บไฟล์สัญญาจริง"
    >
      <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-xl border border-slate-200 animate-modal-in">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
              <FolderOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-slate-900 text-base sm:text-lg truncate">
                โฟลเดอร์จัดเก็บไฟล์สัญญาจริง
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-500">
                <span className="font-mono truncate max-w-md">{data.absPath || data.displayPath}</span>
                {(data.absPath || data.displayPath) && (
                  <button
                    type="button"
                    onClick={handleCopyPath}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                    title="คัดลอกตำแหน่งโฟลเดอร์บนเซิร์ฟเวอร์"
                  >
                    {copiedPath ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" /> คัดลอกแล้ว
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" /> คัดลอก Path
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="btn-icon text-slate-500 hover:bg-slate-200/70 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Storage Root Tabs */}
        <div className="px-5 pt-3 pb-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2 shrink-0">
          {(data.roots.length > 0
            ? data.roots
            : [
                { key: 'source', label: 'โฟลเดอร์ สัญญาจริง/', fileCount: 0, totalSize: 0 },
                { key: 'uploads', label: 'uploads/contracts/', fileCount: 0, totalSize: 0 }
              ]
          ).map((r) => {
            const active = rootKey === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => switchRoot(r.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Folder className={`w-4 h-4 ${active ? 'text-amber-300' : 'text-amber-500'}`} aria-hidden="true" />
                <span>{r.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {r.fileCount} ไฟล์ • {formatBytes(r.totalSize)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Toolbar & Breadcrumbs */}
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50 space-y-2.5 shrink-0">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            {/* Breadcrumb Path */}
            <div className="flex items-center gap-1.5 flex-wrap text-xs min-w-0">
              {currentPath && (
                <button
                  type="button"
                  onClick={goUp}
                  className="btn-secondary py-1! px-2! min-h-7! text-[11px]"
                  title="ย้อนกลับ 1 ชั้น"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  ย้อนกลับ
                </button>
              )}
              {(data.breadcrumbs || []).map((b, idx) => {
                const isLast = idx === (data.breadcrumbs || []).length - 1;
                return (
                  <React.Fragment key={`${b.path}-${idx}`}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />}
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => navigateTo(b.path)}
                      className={`px-2 py-1 rounded-lg truncate max-w-[200px] ${
                        isLast
                          ? 'bg-indigo-50 text-indigo-800 font-semibold cursor-default'
                          : 'text-slate-600 hover:bg-slate-200/70 font-medium cursor-pointer'
                      }`}
                    >
                      {b.name}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => loadDirectory(rootKey, currentPath, search)}
                className="btn-secondary py-1.5! px-2.5! min-h-8!"
                title="รีเฟรชรายการไฟล์"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                รีเฟรช
              </button>

              {canWrite && (
                <>
                  <button
                    type="button"
                    onClick={() => setCreatingFolder((v) => !v)}
                    className="btn-secondary py-1.5! px-2.5! min-h-8!"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    สร้างโฟลเดอร์
                  </button>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary py-1.5! px-3! min-h-8!"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    {uploading ? 'กำลังอัปโหลด...' : 'อัปโหลดไฟล์ลงโฟลเดอร์นี้'}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                    className="hidden"
                    onChange={(e) => handleUploadFiles(e.target.files)}
                  />

                  {rootKey === 'source' && onImportFolder && (
                    <button
                      type="button"
                      onClick={handleScanImport}
                      className="btn-soft-sky py-1.5! px-2.5! min-h-8!"
                      title="สแกนไฟล์ PDF ในโฟลเดอร์ สัญญาจริง เพื่อนำเข้าหรืออัปเดตลงทะเบียนสัญญา"
                    >
                      <FolderSync className="w-3.5 h-3.5" aria-hidden="true" />
                      สแกนนำเข้าเข้าระบบ
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อไฟล์, โฟลเดอร์, เลขที่สัญญา, รหัสคุม หรือหน่วยงาน..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {creatingFolder && (
              <form onSubmit={handleCreateFolder} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="ชื่อโฟลเดอร์ใหม่..."
                  autoFocus
                  className="px-3 py-1.5 text-xs rounded-xl border border-indigo-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button type="submit" className="btn-primary py-1.5! px-3! min-h-8!">
                  สร้าง
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolder(false);
                    setNewFolderName('');
                  }}
                  className="btn-secondary py-1.5! px-2.5! min-h-8!"
                >
                  ยกเลิก
                </button>
              </form>
            )}
          </div>
        </div>

        {/* File & Folder Listing */}
        <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-slate-100">
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-400">กำลังโหลดรายการไฟล์...</div>
          ) : data.folders.length === 0 && data.files.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-2">
              <FolderOpen className="w-10 h-10 mx-auto text-slate-300" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-600">
                {search.trim() ? 'ไม่พบไฟล์หรือโฟลเดอร์ที่ตรงคำค้นหา' : 'โฟลเดอร์นี้ยังว่างอยู่'}
              </p>
              {canWrite && !search.trim() && (
                <p className="text-xs text-slate-400">
                  กดปุ่ม <strong>"อัปโหลดไฟล์ลงโฟลเดอร์นี้"</strong> หรือ <strong>"สร้างโฟลเดอร์"</strong> เพื่อจัดเก็บไฟล์สัญญาจริง
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Subfolders */}
              {data.folders.map((folder) => (
                <div
                  key={folder.path}
                  onClick={() => navigateTo(folder.path)}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-amber-50/40 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Folder className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-800 truncate">{folder.name}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        โฟลเดอร์ • {folder.itemCount} รายการ • แก้ไขล่าสุด {formatDateTime(folder.mtimeMs)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {canDelete && folder.itemCount === 0 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(folder.path, folder.name)}
                        title="ลบโฟลเดอร์ว่าง"
                        className="btn-icon min-h-8! min-w-8! text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  </div>
                </div>
              ))}

              {/* Files */}
              {data.files.map((file) => (
                <div
                  key={file.relPath}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/80 transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5">{renderFileIcon(file.ext)}</div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-medium text-slate-900 break-all leading-snug">
                        {file.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500 tabular-nums">
                        <span>{formatBytes(file.size)}</span>
                        <span>• {formatDateTime(file.mtimeMs)}</span>
                        {file.linkedContract ? (
                          <button
                            type="button"
                            onClick={() => onOpenContract?.(file.linkedContract.contractId)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium hover:bg-indigo-100 cursor-pointer"
                            title="เปิดแฟ้มสัญญานี้"
                          >
                            <span>
                              {file.linkedContract.ref_no ? `${file.linkedContract.ref_no} • ` : ''}
                              {file.linkedContract.contract_no}
                            </span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                            ยังไม่ผูกในทะเบียนสัญญา
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 sm:pl-2">
                    {file.isPreviewable && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewFile?.({
                            filePath: file.relPath,
                            fileName: file.name,
                            title: file.name
                          })
                        }
                        className="btn-soft-sky py-1.5! px-2.5! min-h-8!"
                        title="เปิดดูไฟล์"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        เปิดดู
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(file)}
                      className="btn-secondary py-1.5! px-2.5! min-h-8!"
                      title="ดาวน์โหลดไฟล์"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      โหลด
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(file.path, file.name)}
                        className="btn-icon min-h-8! min-w-8! text-rose-600 hover:bg-rose-50"
                        title={file.linkedContract ? 'ไม่สามารถลบไฟล์ที่ผูกกับสัญญาได้' : 'ลบไฟล์'}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 shrink-0 tabular-nums">
          <span>
            โฟลเดอร์ {data.folders.length} รายการ • ไฟล์ {data.files.length} ไฟล์
          </span>
          <span>ตำแหน่งปัจจุบัน: {data.displayPath}</span>
        </div>
      </div>
    </div>
  );
}
