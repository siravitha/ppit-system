import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Printer, CheckCircle2, X, Search } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar from '../../../client/src/components/PaginationBar';
import { pagePrintTypes } from '../utils/pagePrint';
import ReportLayoutEditor from './ReportLayoutEditor';
import SalePrintLayoutEditor from './SalePrintLayoutEditor';
import { defaultPrintLayout, printLayoutSchema } from '../utils/printLayout';
import ConfirmModal from '../../../client/src/components/ConfirmModal';

const BASE_TYPES = [
  { id: 'QT', label: 'QT — ใบเสนอราคา' },
  { id: 'SO', label: 'SO — สัญญาจ้าง / ใบสั่งขาย' },
  { id: 'DO', label: 'DO — ใบส่งสินค้า' },
  { id: 'BL', label: 'BL — ใบวางบิล' },
  { id: 'IV', label: 'IV — ใบแจ้งหนี้' },
  { id: 'TX', label: 'TX — ใบกำกับภาษี' },
  { id: 'RC', label: 'RC — ใบเสร็จรับเงิน' },
  { id: 'CN', label: 'CN — ใบลดหนี้ขาย' },
  { id: 'DN', label: 'DN — ใบเพิ่มหนี้ขาย' },
  { id: 'PR', label: 'PR — ใบขอซื้อ / ขอจ้าง' },
  { id: 'PO', label: 'PO — ใบสั่งซื้อ' },
  { id: 'WO', label: 'WO — ใบสั่งจ้างเหมาช่วง' },
  { id: 'GR', label: 'GR — ใบรับเข้า / ตรวจรับ' },
  { id: 'ISS', label: 'ISS — ใบเบิกวัสดุโครงการ' },
  { id: 'EXP', label: 'EXP — ใบสำคัญบันทึกค่าใช้จ่าย / บิลซื้อ' },
  { id: 'EXP_CN', label: 'EXP_CN — ใบลดหนี้ฝั่งซื้อ' },
  { id: 'PV', label: 'PV — ใบสำคัญจ่าย' },
  { id: 'PCV', label: 'PCV — ใบสำคัญเงินสดย่อย' },
  { id: 'ADV', label: 'ADV — ใบเบิก / เคลียร์เงินทดรองหน้างาน' },
  { id: 'JV', label: 'JV — ใบสำคัญการลงบัญชี (สมุดรายวัน)' },
  ...Object.entries(pagePrintTypes).map(([id,title]) => ({ id, label:id+' — '+title })),
  { id: 'CUSTOM', label: 'CUSTOM — แบบฟอร์มกำหนดเอง' }
];

const EMPTY_FORM = {
  template_code: '',
  template_name: '',
  doc_type: 'QT',
  header_title_th: '',
  header_title_en: '',
  paper_size: 'A4',
  accent_color: '#4f46e5',
  show_logo: true,
  show_tax_id: true,
  show_qr_promptpay: true,
  show_signature: true,
  signer_label_1: 'ผู้จัดทำเอกสาร',
  signer_label_2: 'ผู้ตรวจสอบ / ผู้อนุมัติ',
  signer_label_3: 'ผู้รับสินค้า / ผู้รับเงิน',
  terms_text: '',
  footer_note: '',
  is_default: false,
  is_active: true,
  custom_fields: [],
  layout: null
};

export default function PrintTemplatesManager({ currentUser, notify }) {
  const canManage = currentUser?.role === 'admin' || hasPerm(currentUser, 'can_write_sale');
  const [forms, setForms] = useState([]);
  const [group, setGroup] = useState('');
  const DOC_TYPES = [...BASE_TYPES, ...forms.filter(f => f.id !== 'JV').map(f => ({ id:f.id, label:f.id + ' — ' + f.title }))];
  const baseGroup = id => ['PR','PO','WO','GR','ISS'].includes(id) ? 'stock'
    : ['EXP','EXP_CN','PV','PCV','ADV'].includes(id) ? 'money' : 'sales';
  const inGroup = id => !group || (forms.find(f=>f.id===id)?.group || (id==='CUSTOM' || pagePrintTypes[id]?'custom':baseGroup(id)))===group;
  const [search,setSearch] = useState('');
  const [templates, setTemplates] = useState([]);
  const [filterType, setFilterType] = useState('');
  const [tplPage, setTplPage] = useState(1);
  const TPL_PAGE_SIZE = 20;
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | { id?, ...form }
  const pageOnly = Boolean(pagePrintTypes[modal?.doc_type]);
  const [saving, setSaving] = useState(false);
  const [showLayout, setShowLayout] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const reportLayout = printLayoutSchema.reportTypes.includes(modal?.doc_type);
  const layoutSupported = ['A4', 'A5'].includes(modal?.paper_size) &&
    (reportLayout || printLayoutSchema.saleTypes.includes(modal?.doc_type) || printLayoutSchema.purchaseTypes.includes(modal?.doc_type));

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/erp/print-templates');
      setForms([...(res.operations || []), ...(res.forms || __ACCOUNTING_FORMS__)]);
      setTemplates(res.data || []);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const visible = templates.filter(t => inGroup(t.doc_type) && [t.doc_type,t.template_code,t.template_name,t.header_title_th,t.header_title_en].join(' ').toLowerCase().includes(search.trim().toLowerCase()) && (!filterType || t.doc_type === filterType));
  const totalTplPages = Math.max(1, Math.ceil(visible.length / TPL_PAGE_SIZE));
  const safeTplPage = Math.min(tplPage, totalTplPages);
  const pagedVisible = visible.slice((safeTplPage - 1) * TPL_PAGE_SIZE, safeTplPage * TPL_PAGE_SIZE);

  function getSuggestedTemplateCode(docType) {
    const codeMap = { EXP_CN: 'ECN' };
    const codeType = codeMap[docType] || docType;
    const stdCode = `TPL-${codeType}-STD`;
    const used = new Set(templates.map((t) => String(t.template_code || '').toUpperCase()));
    if (!used.has(stdCode)) return stdCode;
    let sequence = 1;
    while (used.has(`TPL-${codeType}-${String(sequence).padStart(2, '0')}`)) sequence += 1;
    return `TPL-${codeType}-${String(sequence).padStart(2, '0')}`;
  }

  function openCreate() {
    setShowLayout(false);
    const type = filterType || DOC_TYPES.find(d => inGroup(d.id))?.id || 'QT';
    setModal({
      ...EMPTY_FORM,
      doc_type: type, template_code: getSuggestedTemplateCode(type),
      custom_fields: []
    });
  }

  function openEdit(t) {
    setShowLayout(false);
    setModal({
      id: t.id,
      template_code: t.template_code || '',
      template_name: t.template_name || '',
      doc_type: t.doc_type || 'QT',
      header_title_th: t.header_title_th || '',
      header_title_en: t.header_title_en || '',
      paper_size: t.paper_size || 'A4',
      accent_color: t.accent_color || '#4f46e5',
      show_logo: Boolean(t.show_logo),
      show_tax_id: Boolean(t.show_tax_id),
      show_qr_promptpay: Boolean(t.show_qr_promptpay),
      show_signature: Boolean(t.show_signature),
      signer_label_1: t.signer_label_1 || 'ผู้จัดทำเอกสาร',
      signer_label_2: t.signer_label_2 || 'ผู้ตรวจสอบ / ผู้อนุมัติ',
      signer_label_3: t.signer_label_3 || 'ผู้รับสินค้า / ผู้รับเงิน',
      terms_text: t.terms_text || '',
      footer_note: t.footer_note || '',
      is_default: Boolean(t.is_default),
      is_active: Boolean(t.is_active),
      custom_fields: Array.isArray(t.custom_fields) ? t.custom_fields : [],
      layout: t.layout || null
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!modal?.template_name?.trim()) return notify?.('กรุณาระบุชื่อแบบพิมพ์', 'error');
    setSaving(true);
    try {
      if (modal.id) {
        await apiRequest(`/api/erp/print-templates/${modal.id}`, { method: 'PUT', body: modal });
        notify?.(`อัปเดตแบบพิมพ์ "${modal.template_name}" เรียบร้อยแล้ว`);
      } else {
        await apiRequest('/api/erp/print-templates', { method: 'POST', body: modal });
        notify?.(`สร้างแบบพิมพ์ "${modal.template_name}" เรียบร้อยแล้ว`);
      }
      setModal(null);
      loadTemplates();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(t) {
    setConfirmDialog({
      title: 'ยืนยันลบแบบพิมพ์',
      targetLabel: `${t.template_code} · ${t.template_name}`,
      message: `ต้องการลบแบบพิมพ์ "${t.template_name}" (${t.template_code}) ใช่หรือไม่?`,
      impact: 'การลบแบบพิมพ์ออกจากระบบไม่สามารถกู้คืนได้',
      confirmLabel: 'ลบแบบพิมพ์',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await apiRequest(`/api/erp/print-templates/${t.id}`, { method: 'DELETE' });
          notify?.('ลบแบบพิมพ์เรียบร้อยแล้ว');
          loadTemplates();
        } catch (err) {
          notify?.(err.message, 'error');
        }
      }
    });
  }

  const updateLayoutStyle = (patch) => {
    setModal((current) => {
      const prev = current.layout || {};
      const isJv = current.doc_type === 'JV';
      const base = isJv
        ? (prev.blocks ? prev : { ...defaultPrintLayout('JV'), ...prev, version: 1 })
        : prev;
      const next = { ...base, ...patch };
      if (isJv) {
        next.version = 1;
      } else if (!next.version) {
        next.version = reportLayout ? 2 : 3;
      }
      if (reportLayout && !isJv && !next.report) {
        next.report = { orientation: 'auto', titleSide: 'right', fieldsAt: 'bottom', density: 'normal' };
      }
      return { ...current, layout: next };
    });
  };
  const resetLayoutStyle = () => {
    setModal((current) => {
      if (!current.layout) return current;
      const { margins: _m, typography: _t, ...rest } = current.layout;
      if (rest.version === 3 && !rest.blocks && !rest.report) return { ...current, layout: null };
      return { ...current, layout: Object.keys(rest).length > 1 ? rest : null };
    });
  };
  const mCfg = modal?.layout?.margins || { top: 22, bottom: 9, left: 10, right: 10 };
  const tCfg = modal?.layout?.typography || { fontSize: '', lineHeight: '' };

  return (
    <div className="p-4 space-y-3 text-xs flex-1 flex flex-col min-h-0">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5 mr-1">
            <Printer className="w-4 h-4 text-indigo-600" />
            จัดการแม่แบบเอกสาร PPIT Sale
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-indigo-50 text-indigo-700 border border-indigo-200">{visible.length}</span>
          </div>
          <label className="flex items-center gap-1.5 border border-slate-200 rounded-xl px-2.5 py-1.5 bg-slate-50/70 focus-within:bg-white focus-within:border-indigo-500 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input aria-label="ค้นหาแบบพิมพ์" placeholder="ค้นหาชื่อหรือรหัส..." className="bg-transparent outline-none text-xs w-full" value={search} onChange={e=>{setSearch(e.target.value);setTplPage(1);}} />
          </label>
          <select aria-label="หมวดงาน" className="border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white text-xs" value={group}
            onChange={e => { setGroup(e.target.value); setFilterType(''); setTplPage(1); }}>
            <option value="">ทุกหมวดงาน</option>
            <option value="custom">หน้าพิมพ์เฉพาะและแบบกำหนดเอง</option>
            {[...new Map(forms.map(f => [f.group, f.category]))].map(([key, label]) =>
              <option key={key} value={key}>{label}</option>)}
          </select>
          <select
            value={filterType}
            onChange={(e) => { setFilterType(e.target.value); setTplPage(1); }}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs max-w-[220px]"
          >
            <option value="">ทุกประเภทเอกสาร</option>
            {DOC_TYPES.filter(d => inGroup(d.id)).map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </div>
        {canManage && (
          <button type="button" onClick={openCreate} className="btn-primary bg-indigo-600 hover:bg-indigo-700 shrink-0">
            <Plus className="w-3.5 h-3.5" /> สร้างแบบพิมพ์ / ฟอร์มใหม่
          </button>
        )}
      </div>

      <div className="border border-slate-200 rounded-2xl flex-1 min-h-0 overflow-auto bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 text-[11px] font-semibold text-slate-500">
            <tr>
              <th className="py-2 px-3">รหัส / ประเภท</th>
              <th className="py-2 px-3">ชื่อแบบพิมพ์ & หัวเอกสาร</th>
              <th className="py-2 px-3 text-center">ขนาด / สี</th>
              <th className="py-2 px-3 text-center">ตัวเลือกแสดงผล</th>
              <th className="py-2 px-3 text-center">ค่าเริ่มต้น</th>
              {canManage && <th className="py-2 px-3 text-right">จัดการ</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-400">กำลังโหลด...</td></tr>
            ) : visible.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-400">ยังไม่มีแบบพิมพ์ในหมวดนี้</td></tr>
            ) : (
              pagedVisible.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 whitespace-nowrap">
                    <div className="font-mono font-bold text-slate-900">{t.template_code}</div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">{t.doc_type}</span>
                  </td>
                  <td className="py-2 px-3">
                    <div className="font-semibold text-slate-900">{t.template_name}</div>
                    <div className="text-[11px] text-slate-500">
                      หัวเอกสาร: {t.header_title_th || '-'} {t.header_title_en ? `(${t.header_title_en})` : ''}
                      {Array.isArray(t.custom_fields) && t.custom_fields.length > 0 && (
                        <span className="ml-1.5 text-indigo-600">• +{t.custom_fields.length} ช่องกรอกเสริม</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-center whitespace-nowrap">
                    <span className="font-mono font-semibold mr-1.5">{t.paper_size}</span>
                    <span className="inline-block w-3 h-3 rounded-full align-middle border border-slate-300" style={{ backgroundColor: t.accent_color || '#4f46e5' }} />
                  </td>
                  <td className="py-2 px-3 text-center text-[10px] text-slate-600">
                    {[
                      t.show_logo ? 'โลโก้' : null,
                      t.show_qr_promptpay ? 'QR' : null,
                      t.show_signature ? 'ลายเซ็น' : null
                    ]
                      .filter(Boolean)
                      .join(' • ') || '—'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    {!t.is_active ? <span className="text-slate-500">ปิดใช้</span> : t.is_default ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" /> ค่าเริ่มต้น
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  {canManage && (
                    <td className="py-2 px-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        title="แก้ไขแบบพิมพ์"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t)}
                        title="ลบแบบพิมพ์"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="shrink-0">
        <PaginationBar
          page={safeTplPage}
          totalPages={totalTplPages}
          totalItems={visible.length}
          pageSize={TPL_PAGE_SIZE}
          onPageChange={setTplPage}
        />
      </div>

      {modal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="จัดการแม่แบบเอกสาร">
          <div className={`bg-white rounded-3xl shadow-2xl border border-slate-200 ${showLayout && layoutSupported ? 'modal-panel-hd-xl' : 'modal-panel-hd-lg'} animate-modal-in`}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
              <h3 className="text-sm font-bold text-slate-900">
                {modal.id ? `แก้ไขแบบพิมพ์ (${modal.template_code})` : 'สร้างแบบพิมพ์ / ฟอร์มเอกสารใหม่'}
              </h3>
              <button type="button" onClick={() => setModal(null)} aria-label="ปิดหน้าต่าง" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer transition">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form id="sale-print-template-form" onSubmit={handleSave} className="p-5 space-y-3 text-xs flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">ประเภทเอกสาร *</label>
                  <select
                    value={modal.doc_type}
                    onChange={(e) => {
                      const nextDocType = e.target.value;
                      setModal({
                        ...modal,
                        doc_type: nextDocType,
                        layout: null,
                        template_code: modal.id ? modal.template_code : getSuggestedTemplateCode(nextDocType)
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white"
                  >
                    {DOC_TYPES.map((d) => (
                      <option key={d.id} value={d.id}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">รหัสแบบพิมพ์</label>
                  <input
                    type="text"
                    disabled={Boolean(modal.id)}
                    value={modal.template_code}
                    onChange={(e) => setModal({ ...modal, template_code: e.target.value.toUpperCase() })}
                    placeholder="เว้นว่างเพื่อสร้างอัตโนมัติ"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 font-mono disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ชื่อแบบพิมพ์ / ฟอร์ม *</label>
                  <input
                    type="text"
                    value={modal.template_name}
                    onChange={(e) => setModal({ ...modal, template_name: e.target.value })}
                    placeholder="เช่น แบบฟอร์มเสนอราคาราชการ"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>

              {pagePrintTypes[modal.doc_type] && <p className="text-indigo-700">หน้าพิมพ์เฉพาะใช้หัวเอกสารภาษาไทยและหมายเหตุท้ายกระดาษจากแม่แบบเริ่มต้น ส่วนตารางและขนาดกระดาษใช้ตามหน้าต้นทาง</p>}

              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">ระยะขอบกระดาษ & ตัวอักษร (กำหนดเอง)</span>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <button type="button" onClick={() => updateLayoutStyle({ margins: { top: 22, bottom: 9, left: 10, right: 10 } })} className="px-2 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer">มาตรฐาน (+0.5" บน)</button>
                    <button type="button" onClick={() => updateLayoutStyle({ margins: { top: 35, bottom: 12, left: 15, right: 15 } })} className="px-2 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer">หัวจดหมาย (+1" บน)</button>
                    <button type="button" onClick={() => updateLayoutStyle({ margins: { top: 10, bottom: 8, left: 8, right: 8 } })} className="px-2 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer">ประหยัดพื้นที่</button>
                    {(modal.layout?.margins || modal.layout?.typography) && (
                      <button type="button" onClick={resetLayoutStyle} className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer">ล้างค่ากำหนดเอง</button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_180px] gap-3 items-start">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {[
                      ['top', 'ขอบบน (mm)'],
                      ['bottom', 'ขอบล่าง (mm)'],
                      ['left', 'ขอบซ้าย (mm)'],
                      ['right', 'ขอบขวา (mm)']
                    ].map(([side, label]) => (
                      <div key={side}>
                        <label className="form-label-hd mb-0.5">{label}</label>
                        <input
                          type="number" min="0" max="60" step="0.5"
                          value={mCfg[side]}
                          onChange={(e) => {
                            const v = e.target.value === '' ? 0 : Math.max(0, Math.min(60, Number(e.target.value)));
                            updateLayoutStyle({ margins: { ...mCfg, [side]: v } });
                          }}
                          className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                    ))}
                    <div>
                      <label className="form-label-hd mb-0.5">ฟอนต์ (px)</label>
                      <input
                        type="number" min="8" max="22" step="0.5" placeholder="อัตโนมัติ"
                        value={tCfg.fontSize ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextTypo = { ...tCfg, fontSize: raw === '' ? '' : Number(raw) };
                          if (!nextTypo.fontSize && !nextTypo.lineHeight) {
                            const next = { ...(modal.layout || {}) };
                            delete next.typography;
                            setModal({ ...modal, layout: Object.keys(next).length ? next : null });
                          } else {
                            updateLayoutStyle({ typography: nextTypo });
                          }
                        }}
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="form-label-hd mb-0.5">ระยะบรรทัด</label>
                      <input
                        type="number" min="1.0" max="2.4" step="0.05" placeholder="อัตโนมัติ"
                        value={tCfg.lineHeight ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const nextTypo = { ...tCfg, lineHeight: raw === '' ? '' : Number(raw) };
                          if (!nextTypo.fontSize && !nextTypo.lineHeight) {
                            const next = { ...(modal.layout || {}) };
                            delete next.typography;
                            setModal({ ...modal, layout: Object.keys(next).length ? next : null });
                          } else {
                            updateLayoutStyle({ typography: nextTypo });
                          }
                        }}
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  {/* Live Mini-Preview A4/A5 */}
                  {(() => {
                    const isA5 = modal.paper_size === 'A5';
                    const paperW = isA5 ? 148 : 210;
                    const paperH = isA5 ? 210 : 297;
                    const scale = 128 / paperW;
                    const previewFont = Math.max(5.5, (Number(tCfg.fontSize) || 12) * scale * 0.9);
                    const previewLH = Number(tCfg.lineHeight) || 1.5;
                    return (
                      <div className="flex flex-col items-center gap-1 bg-white border border-slate-200 rounded-xl p-2">
                        <div className="text-[10px] font-bold text-slate-500">
                          Live Mini-Preview ({modal.paper_size || 'A4'})
                        </div>
                        <div
                          className="relative bg-white border border-slate-300 shadow-xs overflow-hidden"
                          style={{
                            width: `${Math.round(paperW * scale)}px`,
                            height: `${Math.round(paperH * scale)}px`,
                            paddingTop: `${mCfg.top * scale}px`,
                            paddingBottom: `${mCfg.bottom * scale}px`,
                            paddingLeft: `${mCfg.left * scale}px`,
                            paddingRight: `${mCfg.right * scale}px`
                          }}
                        >
                          <div
                            className="w-full h-full border border-dashed border-indigo-400/80 bg-indigo-50/30 p-1 overflow-hidden flex flex-col justify-between"
                            style={{ fontSize: `${previewFont}px`, lineHeight: previewLH, color: '#0f172a' }}
                          >
                            <div>
                              <div className="font-bold truncate border-b border-slate-300 pb-0.5 mb-0.5" style={{ color: modal.accent_color || '#4f46e5' }}>
                                {modal.header_title_th || 'หัวเอกสารตัวอย่าง'}
                              </div>
                              <div className="text-slate-600">รายการสินค้า / บริการ</div>
                              <div className="text-slate-500">ตัวอย่างระยะบรรทัดภาษาไทย</div>
                            </div>
                            <div className="border-t border-slate-200 pt-0.5 text-right text-slate-400">
                              ท้ายกระดาษ
                            </div>
                          </div>
                        </div>
                        <div className="text-[9px] font-mono text-slate-400">
                          บน {mCfg.top} · ล่าง {mCfg.bottom} · ซ้าย {mCfg.left} · ขวา {mCfg.right} mm
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {layoutSupported && (
                <div className="space-y-3">
                  <button type="button" className="btn-secondary" aria-expanded={showLayout}
                    onClick={() => setShowLayout((open) => !open)}>
                    {showLayout ? 'ซ่อนตัวจัดผังหน้าพิมพ์' : 'ปรับผังหน้าพิมพ์'}
                  </button>
                  {showLayout && (
                    reportLayout ? <ReportLayoutEditor key={modal.doc_type} template={modal}
                      onChange={layout => setModal(current => ({ ...current, layout }))} /> :
                    <SalePrintLayoutEditor key={modal.doc_type} template={modal} notify={notify}
                      onChange={(layout) => setModal((current) => ({ ...current, layout }))} />
                  )}
                  {showLayout && modal.doc_type === 'JV' && <details>
                    <summary className="cursor-pointer py-2">ผังใบสำคัญที่ยังไม่ลงบัญชี</summary>
                    <SalePrintLayoutEditor template={modal} notify={notify}
                      onChange={layout => setModal(current => ({ ...current, layout:layout ||
                        (current.layout?.report ? { ...defaultPrintLayout('JV'), report:current.layout.report } : null) }))} />
                  </details>}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">หัวข้อเอกสาร (ภาษาไทย)</label>
                  <input
                    type="text"
                    value={modal.header_title_th}
                    onChange={(e) => setModal({ ...modal, header_title_th: e.target.value })}
                    placeholder="เช่น ใบเสนอราคา"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div hidden={pageOnly}>
                  <label className="block font-semibold mb-1">หัวข้อ (English)</label>
                  <input
                    type="text"
                    value={modal.header_title_en}
                    onChange={(e) => setModal({ ...modal, header_title_en: e.target.value })}
                    placeholder="QUOTATION"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div className={pageOnly ? "hidden" : "grid grid-cols-2 gap-2"}>
                  <div>
                    <label className="block font-semibold mb-1">ขนาด</label>
                    <select
                      value={modal.paper_size}
                      onChange={(e) => setModal({ ...modal, paper_size: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="A4">A4</option>
                      <option value="A5">A5</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">สีหัว</label>
                    <input
                      type="color"
                      value={modal.accent_color}
                      onChange={(e) => setModal({ ...modal, accent_color: e.target.value })}
                      className="w-full h-8 rounded-xl border border-slate-300 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200">
                {!pageOnly && <><label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={modal.show_logo} onChange={(e) => setModal({ ...modal, show_logo: e.target.checked })} />
                  แสดงโลโก้บริษัท
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={modal.show_tax_id} onChange={(e) => setModal({ ...modal, show_tax_id: e.target.checked })} />
                  แสดงเลขผู้เสียภาษี
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={modal.show_qr_promptpay} onChange={(e) => setModal({ ...modal, show_qr_promptpay: e.target.checked })} />
                  แสดง PromptPay QR
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={modal.show_signature} onChange={(e) => setModal({ ...modal, show_signature: e.target.checked })} />
                  แสดงช่องลายเซ็น
                </label></>}
                <label className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 cursor-pointer">
                  <input type="checkbox" checked={modal.is_active} onChange={e => setModal({ ...modal, is_active:e.target.checked, is_default:e.target.checked && modal.is_default })} />
                  เปิดใช้งาน
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 cursor-pointer">
                  <input type="checkbox" disabled={!modal.is_active} checked={modal.is_default} onChange={(e) => setModal({ ...modal, is_default: e.target.checked })} />
                  ตั้งเป็นค่าเริ่มต้นของประเภทนี้
                </label>
              </div>

              <div className={pageOnly ? "hidden" : "grid grid-cols-1 sm:grid-cols-3 gap-2"}>
                <div>
                  <label className="block font-semibold mb-1">ป้ายลายเซ็นช่อง 1</label>
                  <input
                    type="text"
                    value={modal.signer_label_1}
                    onChange={(e) => setModal({ ...modal, signer_label_1: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ป้ายลายเซ็นช่อง 2</label>
                  <input
                    type="text"
                    value={modal.signer_label_2}
                    onChange={(e) => setModal({ ...modal, signer_label_2: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ป้ายลายเซ็นช่อง 3</label>
                  <input
                    type="text"
                    value={modal.signer_label_3}
                    onChange={(e) => setModal({ ...modal, signer_label_3: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div hidden={pageOnly}>
                  <label className="block font-semibold mb-1">เงื่อนไข / หมายเหตุมาตรฐานท้ายเอกสาร</label>
                  <textarea
                    rows={2}
                    value={modal.terms_text}
                    onChange={(e) => setModal({ ...modal, terms_text: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ข้อความท้ายหน้ากระดาษ (Footer)</label>
                  <textarea
                    rows={2}
                    value={modal.footer_note}
                    onChange={(e) => setModal({ ...modal, footer_note: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div hidden={pageOnly} className="border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">ช่องข้อมูลเพิ่มเติมบนฟอร์ม / แบบพิมพ์ (Custom Fields)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        ...modal,
                        custom_fields: [...(modal.custom_fields || []), { label: '', default_value: '' }]
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold cursor-pointer"
                  >
                    + เพิ่มช่องข้อมูล
                  </button>
                </div>
                {(modal.custom_fields || []).map((cf, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="ชื่อช่อง เช่น สถานที่ส่งมอบ / เลขที่ e-GP"
                      value={cf.label}
                      onChange={(e) => {
                        const next = [...modal.custom_fields];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setModal({ ...modal, custom_fields: next });
                      }}
                      className="col-span-5 px-2.5 py-1 rounded-lg border border-slate-300"
                    />
                    <input
                      type="text"
                      placeholder="ค่าเริ่มต้น (ถ้ามี)"
                      value={cf.default_value || ''}
                      onChange={(e) => {
                        const next = [...modal.custom_fields];
                        next[idx] = { ...next[idx], default_value: e.target.value };
                        setModal({ ...modal, custom_fields: next });
                      }}
                      className="col-span-6 px-2.5 py-1 rounded-lg border border-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = modal.custom_fields.filter((_, i) => i !== idx);
                        setModal({ ...modal, custom_fields: next });
                      }}
                      className="col-span-1 p-1 text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

            </form>
            <div className="modal-footer-hd">
              <button type="button" onClick={() => setModal(null)} className="btn-secondary">ยกเลิก</button>
              <button type="submit" form="sale-print-template-form" disabled={saving} className="btn-primary bg-indigo-600 hover:bg-indigo-700">
                {saving ? 'กำลังบันทึก...' : modal.id ? 'บันทึกการแก้ไข' : 'สร้างแบบพิมพ์ / ฟอร์ม'}
              </button>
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
