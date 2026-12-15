import React, { useEffect, useState } from 'react';
import { X, Download, ExternalLink, FileText } from 'lucide-react';
import { buildSecureDownloadUrl } from '../api';

export default function PdfViewerModal({ filePath, fileName, title, onClose }) {
  const [viewUrl, setViewUrl] = useState('');

  useEffect(() => {
    if (!filePath) return;
    let active = true;
    buildSecureDownloadUrl('/api/files', { path: filePath }, { scope: 'file', target: filePath, inline: true })
      .then((url) => {
        if (active) setViewUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [filePath]);

  async function handleDownload() {
    const url = await buildSecureDownloadUrl(
      '/api/files',
      { path: filePath, download: '1' },
      { scope: 'file', target: filePath, inline: false }
    );
    window.open(url, '_blank');
  }

  async function handleOpenNewTab() {
    const url = await buildSecureDownloadUrl(
      '/api/files',
      { path: filePath },
      { scope: 'file', target: filePath, inline: true }
    );
    window.open(url, '_blank');
  }

  if (!filePath) return null;
  const isPdf = filePath.toLowerCase().endsWith('.pdf');

  return (
    <div className="modal-backdrop-hd">
      <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-xl h-[min(92dvh,980px)] border border-slate-200 animate-modal-in">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                {title || fileName || 'ตัวอย่างเอกสาร'}
              </h3>
              {fileName && (
                <p className="text-xs text-slate-500 truncate">{fileName}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-3">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ดาวน์โหลด
            </button>
            <button
              type="button"
              onClick={handleOpenNewTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              เปิดแท็บใหม่
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition cursor-pointer"
              aria-label="ปิด"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 relative flex flex-col">
          {isPdf && (
            <div className="sm:hidden p-3 bg-indigo-50 border-b border-indigo-200 space-y-2 shrink-0">
              <p className="text-[11px] text-indigo-900">
                บน iOS / Android แนะนำให้เปิด PDF แบบเต็มหน้าจอหรือดาวน์โหลดเพื่อเลื่อนดูครบทุกหน้า
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenNewTab}
                  className="min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  เปิดเต็มหน้าจอ
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  ดาวน์โหลด PDF
                </button>
              </div>
            </div>
          )}
          <div className="flex-1 relative">
            {isPdf ? (
            viewUrl ? (
              <iframe
                src={viewUrl}
                title={title || 'PDF Viewer'}
                className="w-full h-full border-0"
              />
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-slate-400">
                กำลังเตรียมเอกสาร...
              </div>
            )
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
              <FileText className="w-16 h-16 text-slate-300 mb-3" />
              <p className="text-slate-700 font-medium mb-1">ไม่สามารถแสดงตัวอย่างไฟล์ประเภทนี้ในหน้าต่างได้</p>
              <p className="text-sm text-slate-500 mb-4">{fileName}</p>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                ดาวน์โหลดไฟล์
              </button>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
