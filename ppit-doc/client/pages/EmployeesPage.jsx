import React, { useEffect, useRef, useState } from 'react';
import {
  UserSquare2,
  Plus,
  Pencil,
  Trash2,
  X,
  PenTool,
  ShieldCheck,
  FileEdit,
  Phone,
  Mail,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import SignaturePad from '../../../client/src/components/SignaturePad';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import EditableSelect from '../../../client/src/components/EditableSelect';
import { notifyCentralUpdate } from '../../../client/src/utils/centralData';
import BulkActionBar, { useBulkSelection, runBulkActions } from '../../../client/src/components/BulkActionBar';

const EMPTY_EMP = {
  emp_code: '',
  full_name: '',
  position: '',
  department: '',
  phone: '',
  email: '',
  is_creator: true,
  is_approver: false,
  signature_data: ''
};

export default function EmployeesPage({ currentUser, notify, apiBase = '/api/employees' }) {
  const isSaleEmployees = apiBase === '/api/sale/employees';
  const empEvent = isSaleEmployees ? 'SALE_EMPLOYEES' : 'EMPLOYEES';
  const isAdmin = currentUser?.role === 'admin';
  const canExport = hasPerm(currentUser, 'can_export');
  const canWriteSale = isAdmin || hasPerm(currentUser, 'can_write_sale');
  const [excelModal, setExcelModal] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulk = useBulkSelection(employees);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_EMP);
  const [saving, setSaving] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const gridWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(gridWrapRef, {
    rowHeight: 204,
    headerHeight: 0,
    buffer: 12,
    minRows: 1,
    maxRows: 4,
    getColumns: (w) => (w >= 1280 ? 3 : w >= 768 ? 2 : 1),
    mobilePageSize: 20,
    watch: employees.length
  });

  async function loadEmployees() {
    setLoading(true);
    try {
      const res = await apiRequest(apiBase);
      setEmployees(res.data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmployees();
  }, [apiBase]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_EMP,
      emp_code: `EMP-${String(employees.length + 1).padStart(3, '0')}`
    });
    setModalOpen(true);
  }

  function openEdit(emp) {
    setEditing(emp);
    setForm({
      emp_code: emp.emp_code || '',
      full_name: emp.full_name || '',
      position: emp.position || '',
      department: emp.department || '',
      phone: emp.phone || '',
      email: emp.email || '',
      is_creator: !!emp.is_creator,
      is_approver: !!emp.is_approver,
      signature_data: emp.signature_data || ''
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`${apiBase}/${editing.id}`, { method: 'PUT', body: form });
        notify('อัปเดตทะเบียนพนักงานเรียบร้อยแล้ว');
      } else {
        await apiRequest(apiBase, { method: 'POST', body: form });
        notify('เพิ่มพนักงานและลายเซ็นเรียบร้อยแล้ว');
      }
      setModalOpen(false);
      notifyCentralUpdate(empEvent);
      loadEmployees();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(emp) {
    if (!window.confirm(`ยืนยันการลบ "${emp.full_name}" ออกจากทะเบียนพนักงาน ?`)) return;
    try {
      await apiRequest(`${apiBase}/${emp.id}`, { method: 'DELETE' });
      notify('ลบข้อมูลพนักงานเรียบร้อยแล้ว');
      notifyCentralUpdate(empEvent);
      loadEmployees();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const totalPages = Math.max(1, Math.ceil(employees.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedEmployees = employees.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">ทะเบียนพนักงาน & ผู้มีอำนาจลงนาม</h1>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200 shrink-0">
              {isSaleEmployees ? 'ฐานข้อมูลแยกเฉพาะ PPIT Sale (ppit-sale.db)' : 'ข้อมูลส่วนกลาง • เชื่อมต่อทุกโมดูล'}
            </span>
          </div>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            {isSaleEmployees
              ? `จัดการรายชื่อผู้จัดทำเอกสาร ผู้อนุมัติ และลายเซ็นดิจิทัลสำหรับเอกสารใน PPIT Sale (${employees.length} คน)`
              : `จัดการรายชื่อผู้จัดทำเอกสาร ผู้อนุมัติ และลายเซ็นดิจิทัลสำหรับลงนามในหนังสือออก (${employees.length} คน)`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSaleEmployees && canExport && (
            <button
              type="button"
              onClick={() => openWithTicket('/api/sale/employees/export').catch((e) => notify(e.message, 'error'))}
              className="btn-secondary py-1.5! min-h-8!"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              ส่งออก Excel
            </button>
          )}
          {isSaleEmployees && canWriteSale && (
            <button
              type="button"
              onClick={() => {
                setExcelFile(null);
                setExcelModal(true);
              }}
              className="btn-secondary py-1.5! min-h-8!"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
              นำเข้า Excel
            </button>
          )}
          {isAdmin && (
            <button
              onClick={openCreate}
              className="btn-primary py-1.5! min-h-8! shrink-0"
            >
              <Plus className="w-4 h-4" />
              เพิ่มพนักงาน / ผู้มีอำนาจลงนาม
            </button>
          )}
        </div>
      </div>

      <div className="card-fit-hd">
        {isAdmin && (
          <div className="px-3 pt-2.5">
            <BulkActionBar
              count={bulk.count}
              totalFiltered={employees.length}
              onSelectAllFiltered={bulk.selectAll}
              onClear={bulk.clear}
            >
              <button
                type="button"
                disabled={bulkBusy}
                onClick={async () => {
                  const targets = employees.filter((e) => bulk.selectedSet.has(e.id));
                  if (!targets.length) return;
                  if (!window.confirm(`ยืนยันลบพนักงานที่เลือก ${targets.length} คน ?`)) return;
                  setBulkBusy(true);
                  const { okCount, failCount, firstError } = await runBulkActions(targets, (e) =>
                    apiRequest(`${apiBase}/${e.id}`, { method: 'DELETE' })
                  );
                  setBulkBusy(false);
                  if (okCount > 0) {
                    notify(`ลบพนักงานแล้ว ${okCount} คน`);
                    notifyCentralUpdate(empEvent);
                    bulk.clear();
                    loadEmployees();
                  }
                  if (failCount > 0) notify(`ลบไม่สำเร็จ ${failCount} คน: ${firstError}`, 'error');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> ลบที่เลือก ({bulk.count})
              </button>
            </BulkActionBar>
          </div>
        )}
        <div ref={gridWrapRef} className="flex-1 min-h-0 md:overflow-y-auto p-3">
          {loading ? (
            <div className="py-12 text-center text-slate-400 text-sm">กำลังโหลดทะเบียนพนักงาน...</div>
          ) : employees.length === 0 ? (
            <div className="p-12 text-center">
              <UserSquare2 className="w-12 h-12 mx-auto text-slate-300 mb-2" />
              <p className="font-semibold text-slate-700">ยังไม่มีข้อมูลพนักงาน</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {pagedEmployees.map((emp) => (
                <div
                  key={emp.id}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2 hover:border-indigo-300 transition ${
                    bulk.selectedSet.has(emp.id) ? 'bg-indigo-50/60 border-indigo-300' : 'bg-slate-50/40 border-slate-200/90'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isAdmin && (
                            <input
                              type="checkbox"
                              checked={bulk.selectedSet.has(emp.id)}
                              onChange={() => bulk.toggleOne(emp.id)}
                              aria-label={`เลือก ${emp.full_name}`}
                              className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer shrink-0"
                            />
                          )}
                          <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {emp.emp_code}
                          </span>
                          <h3 className="font-bold text-slate-900 text-sm truncate">{emp.full_name}</h3>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {emp.position || '-'} {emp.department ? `• ${emp.department}` : ''}
                        </p>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => openEdit(emp)}
                            className="p-1 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                            title="แก้ไข / ตั้งค่าลายเซ็น"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(emp)}
                            className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="ลบ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Role Badges + Contact */}
                    <div className="flex flex-wrap items-center gap-1">
                      {emp.is_creator ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                          <FileEdit className="w-2.5 h-2.5" /> ผู้จัดทำ
                        </span>
                      ) : null}
                      {emp.is_approver ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-2.5 h-2.5" /> ผู้อนุมัติ
                        </span>
                      ) : null}
                      {emp.phone && (
                        <span className="text-[10px] text-slate-500 inline-flex items-center gap-0.5 ml-1">
                          <Phone className="w-2.5 h-2.5" /> {emp.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Digital Signature Box */}
                  <div className="pt-1.5 border-t border-slate-200/70">
                    <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <PenTool className="w-2.5 h-2.5 text-indigo-500" />
                        ลายเซ็นดิจิทัล
                      </span>
                      <button
                        onClick={() => openEdit(emp)}
                        className="text-indigo-600 hover:underline font-medium cursor-pointer"
                      >
                        {emp.signature_data ? 'เปลี่ยน' : '+ เพิ่ม'}
                      </button>
                    </div>
                    <div className="h-14 rounded-lg border border-dashed border-slate-200 bg-white flex items-center justify-center p-1 overflow-hidden">
                      {emp.signature_data ? (
                        <img
                          src={emp.signature_data}
                          alt={`ลายเซ็น ${emp.full_name}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400">ยังไม่ได้บันทึกลายเซ็นดิจิทัล</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {!loading && employees.length > 0 && (
          <PaginationBar
            totalItems={employees.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            autoFit={true}
          />
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-2xl shadow-2xl modal-panel-hd-md animate-modal-in">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="font-bold text-slate-900 text-base">
                {editing ? `แก้ไขข้อมูลพนักงาน (${editing.emp_code})` : 'เพิ่มพนักงาน / ผู้มีอำนาจลงนาม'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รหัสพนักงาน *</label>
                  <input
                    type="text"
                    value={form.emp_code}
                    onChange={(e) => setForm({ ...form, emp_code: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล (พร้อมคำนำหน้า) *</label>
                  <input
                    type="text"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="เช่น นายสมชาย ใจดี"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <EditableSelect
                    groupKey="employee_positions"
                    label="ตำแหน่ง"
                    labelClassName="block text-xs font-medium text-slate-700"
                    value={form.position}
                    onChange={(val) => setForm({ ...form, position: val })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                    notify={notify}
                  />
                </div>
                <div>
                  <EditableSelect
                    groupKey="employee_departments"
                    label="แผนก / ฝ่าย"
                    labelClassName="block text-xs font-medium text-slate-700"
                    value={form.department}
                    onChange={(val) => setForm({ ...form, department: val })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                    notify={notify}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทร</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">อีเมล</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {/* Roles */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">บทบาทในระบบเอกสาร</div>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_creator}
                      onChange={(e) => setForm({ ...form, is_creator: e.target.checked })}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    ผู้สร้าง / ผู้จัดทำเอกสาร
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_approver}
                      onChange={(e) => setForm({ ...form, is_approver: e.target.checked })}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    ผู้อนุมัติ / ผู้มีอำนาจลงนามดิจิทัล
                  </label>
                </div>
              </div>

              {/* Digital Signature Pad */}
              <div className="pt-1">
                <SignaturePad
                  value={form.signature_data}
                  onChange={(dataUrl) => setForm({ ...form, signature_data: dataUrl })}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนพนักงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {excelModal && isSaleEmployees && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="นำเข้าพนักงาน Excel">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">นำเข้าทะเบียนพนักงาน & ลายเซ็นดิจิทัล (Excel .xlsx)</h3>
              <button type="button" onClick={() => setExcelModal(false)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!excelFile) return;
                setImportingExcel(true);
                try {
                  const fd = new FormData();
                  fd.append('file', excelFile);
                  const res = await apiRequest('/api/sale/employees/import-excel', { method: 'POST', body: fd });
                  notify(`นำเข้าสำเร็จ: เพิ่มใหม่ ${res.created} คน, อัปเดต ${res.updated} คน`);
                  setExcelModal(false);
                  setExcelFile(null);
                  notifyCentralUpdate(empEvent);
                  loadEmployees();
                } catch (err) {
                  notify(err.message, 'error');
                } finally {
                  setImportingExcel(false);
                }
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-slate-600">
                <p>รองรับไฟล์ <span className="font-mono font-semibold">.xlsx</span> อัปเดตอัตโนมัติจาก <span className="font-semibold">รหัสพนักงาน</span> หรือ <span className="font-semibold">ชื่อ-นามสกุล</span> (หากช่องลายเซ็นว่าง จะคงลายเซ็นเดิมไว้ไม่ทับ)</p>
                {canExport && (
                  <button
                    type="button"
                    onClick={() => openWithTicket('/api/sale/employees/export').catch((err) => notify(err.message, 'error'))}
                    className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> ดาวน์โหลดไฟล์ตัวอย่าง (ข้อมูลปัจจุบัน)
                  </button>
                )}
              </div>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                required
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setExcelModal(false)} className="btn-secondary">ยกเลิก</button>
                <button type="submit" disabled={importingExcel || !excelFile} className="btn-primary bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50">
                  {importingExcel ? 'กำลังนำเข้า...' : 'นำเข้าข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
