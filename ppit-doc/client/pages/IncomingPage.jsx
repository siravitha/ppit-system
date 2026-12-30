import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  X,
  Upload,
  FileInput,
  Reply,
  Printer,
  Download
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions, exportRowsToCsv } from '../../../client/src/components/BulkActionBar';
import { formatThaiDate, statusBadgeClass } from '../../../client/src/utils/format';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import PartnerPicker from '../../../client/src/components/PartnerPicker';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import { fetchCentralPartners, fetchCentralSettings, subscribeCentralUpdate } from '../../../client/src/utils/centralData';

const INCOMING_STATUSES = ['รับเข้า', 'กำลังดำเนินการ', 'ตอบกลับแล้ว', 'เสร็จสิ้น'];

export default function IncomingPage({ currentUser, onPreviewFile, onReplyIncoming, notify }) {
  const isAdmin = currentUser?.role === 'admin';
  const canDelete = isAdmin || currentUser?.permissions?.can_delete;
  const [items, setItems] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulk = useBulkSelection(items);
  const [contracts, setContracts] = useState([]);
  const [partnersList, setPartnersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const tableWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableWrapRef, {
    rowHeight: 62,
    headerHeight: 38,
    buffer: 6,
    minRows: 4,
    debounceMs: 150
  });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);

  async function handlePrintIncomingA4(item) {
    const esc = (v) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    let settings = {};
    try {
      settings = (await fetchCentralSettings()) || {};
    } catch {
      /* ignore */
    }
    const companyName = settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ใบรับหนังสือและบันทึกเกษียนสั่งการ - ${esc(item.doc_number)}</title>
  <style>
    @page { size: A4 portrait; margin: 28mm 15mm 15mm; }
    body { font-family: "Sarabun", "Tahoma", sans-serif; color: #0f172a; font-size: 13px; margin: 0; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #312e81; padding-bottom: 10px; margin-bottom: 16px; }
    .stamp { border: 2px solid #312e81; border-radius: 8px; padding: 8px 14px; text-align: left; min-width: 210px; background: #eef2ff; }
    .stamp .org { font-weight: 700; color: #312e81; font-size: 12px; border-bottom: 1px solid #a5b4fc; padding-bottom: 4px; margin-bottom: 4px; }
    .tbl { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    .tbl td { border: 1px solid #cbd5e1; padding: 8px 10px; vertical-align: top; }
    .tbl td.lbl { width: 160px; background: #f8fafc; font-weight: 700; color: #334155; }
    .box { border: 1px solid #94a3b8; border-radius: 8px; padding: 12px 14px; min-height: 180px; margin-bottom: 20px; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; }
    .sig { text-align: center; font-size: 12px; }
    .line { border-bottom: 1px dotted #475569; height: 46px; margin-bottom: 6px; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:17px;font-weight:700;color:#1e1b4b;">ใบรับหนังสือและบันทึกเกษียนสั่งการ</div>
      <div style="font-size:12.5px;color:#475569;margin-top:2px;">${esc(companyName)}</div>
    </div>
    <div class="stamp">
      <div class="org">ตราประทับลงรับหนังสือ</div>
      <div><b>เลขทะเบียนรับ:</b> <span style="font-family:monospace;font-size:14px;">${esc(item.doc_number)}</span></div>
      <div><b>วันที่รับ:</b> ${esc(formatThaiDate(item.received_date))}</div>
    </div>
  </div>
  <table class="tbl">
    <tr><td class="lbl">เลขที่หนังสือต้นทาง</td><td>${esc(item.external_doc_no || '—')}</td><td class="lbl">ลงวันที่ในหนังสือ</td><td>${esc(formatThaiDate(item.doc_date) || '—')}</td></tr>
    <tr><td class="lbl">จากหน่วยงาน / ผู้ส่ง</td><td colspan="3"><b>${esc(item.sender_name || '—')}</b></td></tr>
    <tr><td class="lbl">เรื่อง</td><td colspan="3">${esc(item.subject || '—')}</td></tr>
    <tr><td class="lbl">ผู้รับผิดชอบ / มอบหมาย</td><td>${esc(item.assigned_to || '—')}</td><td class="lbl">สถานะปัจจุบัน</td><td>${esc(item.status || '—')}</td></tr>
    <tr><td class="lbl">หมายเหตุ</td><td colspan="3">${esc(item.notes || '—')}</td></tr>
  </table>
  <div class="box">
    <div style="font-weight:700;margin-bottom:8px;color:#1e293b;">บันทึกเกษียนสั่งการ / ความเห็นผู้บริหาร:</div>
    <div style="border-bottom:1px dotted #cbd5e1;height:28px;"></div>
    <div style="border-bottom:1px dotted #cbd5e1;height:28px;"></div>
    <div style="border-bottom:1px dotted #cbd5e1;height:28px;"></div>
    <div style="border-bottom:1px dotted #cbd5e1;height:28px;"></div>
  </div>
  <div class="sigs">
    <div class="sig"><div class="line"></div><div>(เจ้าหน้าที่สารบรรณ / ผู้ลงรับหนังสือ)</div><div>วันที่ ......../......../........</div></div>
    <div class="sig"><div class="line"></div><div>(ผู้บริหาร / ผู้สั่งการ)</div><div>วันที่ ......../......../........</div></div>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>
</body>
</html>`;
    const win = window.open('', '_blank', 'width=900,height=740');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up', 'error');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({
    doc_number: '',
    doc_date: new Date().toISOString().slice(0, 10),
    received_date: new Date().toISOString().slice(0, 10),
    sender_org: '',
    partner_id: '',
    sender_doc_no: '',
    subject: '',
    reference_contract_id: '',
    assigned_to: '',
    status: 'รับเข้า',
    notes: ''
  });

  async function loadData(targetPage = page, targetLimit = pageSize) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), limit: String(targetLimit) });
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiRequest(`/api/incoming?${params.toString()}`);
      setItems(res.data || []);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
  }, [pageSize]);

  useEffect(() => {
    loadData(page, pageSize);
  }, [statusFilter, page, pageSize]);

  useEffect(() => {
    let active = true;
    const loadPartners = (force = false) => {
      fetchCentralPartners({ activeOnly: true, force })
        .then((list) => {
          if (active) setPartnersList(list);
        })
        .catch(() => {});
    };
    apiRequest('/api/contracts')
      .then((res) => {
        if (active) setContracts(res.data || []);
      })
      .catch(() => {});
    loadPartners(false);
    const unsub = subscribeCentralUpdate('PARTNERS', () => loadPartners(true));
    return () => {
      active = false;
      unsub();
    };
  }, []);

  async function openCreateModal() {
    setEditing(null);
    setFile(null);
    let nextNum = '';
    try {
      const r = await apiRequest('/api/incoming/next-number');
      nextNum = r.doc_number;
    } catch {}
    setForm({
      doc_number: nextNum,
      doc_date: new Date().toISOString().slice(0, 10),
      received_date: new Date().toISOString().slice(0, 10),
      sender_org: '',
      partner_id: '',
      sender_doc_no: '',
      subject: '',
      reference_contract_id: '',
      assigned_to: '',
      status: 'รับเข้า',
      notes: ''
    });
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditing(item);
    setFile(null);
    setForm({
      doc_number: item.doc_number || '',
      doc_date: item.doc_date || new Date().toISOString().slice(0, 10),
      received_date: item.received_date || new Date().toISOString().slice(0, 10),
      sender_org: item.sender_org || '',
      partner_id: item.partner_id ? String(item.partner_id) : '',
      sender_doc_no: item.sender_doc_no || '',
      subject: item.subject || '',
      reference_contract_id: item.reference_contract_id ? String(item.reference_contract_id) : '',
      assigned_to: item.assigned_to || '',
      status: item.status || 'รับเข้า',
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
      if (editing) {
        await apiRequest(`/api/incoming/${editing.id}`, { method: 'PUT', body: fd });
        notify('อัปเดตหนังสือรับเรียบร้อยแล้ว');
      } else {
        await apiRequest('/api/incoming', { method: 'POST', body: fd });
        notify('ลงทะเบียนหนังสือรับเรียบร้อยแล้ว');
      }
      setModalOpen(false);
      loadData(1);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`ยืนยันการลบหนังสือรับเลขที่ ${item.doc_number} ?`)) return;
    try {
      await apiRequest(`/api/incoming/${item.id}`, { method: 'DELETE' });
      notify('ลบหนังสือรับเรียบร้อยแล้ว');
      loadData(page);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">ทะเบียนหนังสือรับ</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            ลงรับหนังสือจากหน่วยงานภายนอก (รันเลข PPIT-RC0001) ผูกสัญญา และสร้างหนังสือตอบกลับอัตโนมัติ
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="btn-primary py-1.5! min-h-8! shrink-0"
        >
          <Plus className="w-4 h-4" />
          ลงรับหนังสือใหม่
        </button>
      </div>

      {/* Filters */}
      <div className="shrink-0 bg-white rounded-2xl px-3 py-2 border border-slate-200/80 shadow-2xs flex flex-col md:flex-row gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadData(1);
          }}
          className="flex-1 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาเลขที่รับ, เลขที่หนังสือต้นทาง, หน่วยงานผู้ส่ง, เรื่อง..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200"
            />
          </div>
          <button type="submit" className="px-3.5 py-1.5 text-xs font-medium rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer">
            ค้นหา
          </button>
        </form>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
        >
          <option value="">ทุกสถานะ</option>
          {INCOMING_STATUSES.map((s) => (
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
                  'incoming_documents',
                  ['เลขที่รับ', 'วันที่รับ', 'เลขที่หนังสือต้นทาง', 'หน่วยงานผู้ส่ง', 'เรื่อง', 'สถานะ'],
                  targets.map((i) => [i.doc_number, i.received_date, i.sender_doc_no, i.sender_org, i.subject, i.status])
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
                  if (!window.confirm(`ยืนยันลบหนังสือรับที่เลือก ${targets.length} ฉบับ ?`)) return;
                  setBulkBusy(true);
                  const { okCount, failCount, firstError } = await runBulkActions(targets, (it) =>
                    apiRequest(`/api/incoming/${it.id}`, { method: 'DELETE' })
                  );
                  setBulkBusy(false);
                  if (okCount > 0) {
                    notify(`ลบหนังสือรับแล้ว ${okCount} ฉบับ`);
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
                    checked={bulk.isPageAllSelected(items)}
                    onChange={() => bulk.togglePage(items)}
                    aria-label="เลือกทั้งหมดในหน้านี้"
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                  />
                </th>
                <th className="py-2 px-2 sm:py-2.5 sm:px-3 whitespace-nowrap">เลขที่รับ</th>
                <th className="hidden md:table-cell py-2.5 px-3 whitespace-nowrap">วันที่รับ / ลงวันที่</th>
                <th className="py-2 px-2 sm:py-2.5 sm:px-3">หน่วยงานผู้ส่ง / เรื่อง</th>
                <th className="hidden sm:table-cell py-2.5 px-3 whitespace-nowrap">ผู้รับผิดชอบ</th>
                <th className="py-2 px-2 sm:py-2.5 sm:px-3 whitespace-nowrap">สถานะ</th>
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
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <FileInput className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-medium text-slate-600">ยังไม่มีรายการหนังสือรับ</p>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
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
                      {item.sender_doc_no && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[140px]">ที่ต้นทาง: {item.sender_doc_no}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-xs text-slate-600">
                      <div>รับ: {formatThaiDate(item.received_date)}</div>
                      <div className="text-[11px] text-slate-400">ลง: {formatThaiDate(item.doc_date)}</div>
                    </td>
                    <td className="py-2 px-3 max-w-[360px]">
                      <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{item.sender_org}</span>
                        {item.partner_code && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                            {item.partner_code}
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-slate-900 truncate" title={item.subject}>{item.subject}</div>
                      {(item.partner_contact_phone || item.partner_phone || item.ref_contract_no) && (
                        <div className="text-[10px] text-slate-500 truncate">
                          {(item.partner_contact_phone || item.partner_phone) &&
                            `ผู้ติดต่อ: ${item.partner_contact_name || '-'} • โทร ${item.partner_contact_phone || item.partner_phone}`}
                          {item.ref_contract_no && ` • อ้างอิงสัญญา: ${item.ref_contract_no}`}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-xs text-slate-700">
                      {item.assigned_to || '-'}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 text-[11px] font-medium rounded-full border ${statusBadgeClass(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onReplyIncoming?.(item)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition cursor-pointer"
                          title="สร้างหนังสือตอบกลับอัตโนมัติ"
                        >
                          <Reply className="w-3 h-3" />
                          ตอบกลับ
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
                            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                            title="ดูไฟล์สแกน"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrintIncomingA4(item)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="พิมพ์ใบรับหนังสือ / เกษียนสั่งการ A4"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => openEditModal(item)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button onClick={() => handleDelete(item)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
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
          totalItems={pagination.total}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          autoFit={true}
        />
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-md animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="font-bold text-slate-900 text-base">
                {editing ? `แก้ไขหนังสือรับ (${editing.doc_number})` : 'ลงทะเบียนหนังสือรับใหม่'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่รับ (อัตโนมัติ)</label>
                  <input type="text" value={form.doc_number} onChange={(e) => setForm({ ...form, doc_number: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 font-semibold" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันที่รับหนังสือ</label>
                  <ThaiDateInput value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ลงวันที่ (ในหนังสือ)</label>
                  <ThaiDateInput value={form.doc_date} onChange={(e) => setForm({ ...form, doc_date: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300" required />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <PartnerPicker
                    partners={partnersList}
                    selectedPartnerId={form.partner_id}
                    textValue={form.sender_org}
                    onTextChange={(val) => setForm((prev) => ({ ...prev, sender_org: val }))}
                    onSelectPartner={(p) =>
                      setForm((prev) => ({
                        ...prev,
                        partner_id: p ? String(p.id) : '',
                        sender_org: p ? p.name : prev.sender_org
                      }))
                    }
                    label="หน่วยงานผู้ส่ง (เชื่อมฐานข้อมูลคู่ค้า)"
                    placeholder="พิมพ์ชื่อหน่วยงาน / รหัสคู่ค้า เช่น รพ.อุดรธานี"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่หนังสือต้นทาง (ที่ ...)</label>
                  <input type="text" value={form.sender_doc_no} onChange={(e) => setForm({ ...form, sender_doc_no: e.target.value })} placeholder="เช่น อด 0033.1/1234" className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เรื่อง *</label>
                <input type="text" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300" required />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">อ้างอิงสัญญา</label>
                  <select value={form.reference_contract_id} onChange={(e) => setForm({ ...form, reference_contract_id: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white">
                    <option value="">-- ไม่ระบุ --</option>
                    {contracts.map((c) => (
                      <option key={c.id} value={c.id}>[{c.ref_no || '-'}] {c.contract_no}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ผู้รับผิดชอบ</label>
                  <input type="text" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะ</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white">
                    {INCOMING_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">แนบไฟล์สแกนหนังสือรับ (PDF / รูปภาพ)</label>
                <label className="flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-xs text-slate-600 truncate">
                    {file ? `เลือกไฟล์: ${file.name}` : editing?.file_name ? `ไฟล์เดิม: ${editing.file_name}` : 'คลิกเพื่อเลือกไฟล์'}
                  </span>
                  <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="hidden" />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-200 cursor-pointer">ยกเลิก</button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer">
                  {saving ? 'กำลังบันทึก...' : 'บันทึกหนังสือรับ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
