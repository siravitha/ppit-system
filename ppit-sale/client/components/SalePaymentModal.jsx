import React, { useEffect, useState } from 'react';
import { X, Banknote, Trash2, CheckCircle2, FileCheck2, Link2 } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';

const PAYMENT_METHODS = [
  'โอนเงินธนาคาร',
  'กรมบัญชีกลาง (GFMIS / KTB Corporate)',
  'เช็คธนาคาร / แคชเชียร์เช็ค',
  'พร้อมเพย์ (PromptPay)',
  'เงินสด'
];

export default function SalePaymentModal({ doc, currentUser, onClose, onSaved, onOpenPrintDoc, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');

  const [detail, setDetail] = useState(doc);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    amount: String(Number(doc?.balance_due ?? doc?.net_receivable ?? 0).toFixed(2)),
    wht_deducted: String(Number(doc?.paid_amount || 0) === 0 ? Number(doc?.wht_amount || 0).toFixed(2) : '0'),
    retention_deducted: String(Number(doc?.paid_amount || 0) === 0 ? Number(doc?.retention_amount || 0).toFixed(2) : '0'),
    penalty_deducted: String(Number(doc?.paid_amount || 0) === 0 ? Number(doc?.penalty_amount || 0).toFixed(2) : '0'),
    payment_method: 'โอนเงินธนาคาร',
    bank_name: '',
    reference_no: '',
    notes: '',
    create_receipt: true
  });

  async function loadDetail() {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/sale/documents/${doc.id}`);
      const d = res.data;
      setDetail(d);
      setForm((prev) => ({
        ...prev,
        amount: String(Number(d.balance_due || 0).toFixed(2))
      }));
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [doc.id]);

  async function handleSubmit(e) {
    e.preventDefault();
    const amt = Number(form.amount) || 0;
    if (amt <= 0) {
      notify?.('กรุณาระบุจำนวนเงินรับชำระมากกว่า 0', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest(`/api/sale/documents/${doc.id}/payments`, {
        method: 'POST',
        body: {
          ...form,
          amount: amt,
          wht_deducted: Number(form.wht_deducted) || 0,
          retention_deducted: Number(form.retention_deducted) || 0,
          penalty_deducted: Number(form.penalty_deducted) || 0
        }
      });
      notify?.(
        res.receipt
          ? `บันทึกรับชำระและออกใบเสร็จรับเงิน ${res.receipt.doc_number} เรียบร้อยแล้ว`
          : 'บันทึกรับชำระเงินเรียบร้อยแล้ว'
      );
      onSaved?.(res.data, res.receipt);
      if (res.receipt && onOpenPrintDoc && window.confirm(`ต้องการเปิดพิมพ์ใบเสร็จรับเงิน ${res.receipt.doc_number} ทันทีหรือไม่?`)) {
        onOpenPrintDoc(res.receipt);
        onClose();
      } else {
        await loadDetail();
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePayment(payId) {
    if (!window.confirm('ต้องการลบรายการรับชำระนี้ใช่หรือไม่?')) return;
    try {
      const res = await apiRequest(`/api/sale/documents/${doc.id}/payments/${payId}`, { method: 'DELETE' });
      notify?.('ลบรายการรับชำระแล้ว');
      setDetail(res.data);
      onSaved?.(res.data);
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  const remaining = Number(detail?.balance_due || 0);

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="บันทึกรับชำระเงิน">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-md animate-modal-in">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-50/60 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600" />
              บันทึกรับชำระเงิน — <span className="font-mono text-emerald-700">{detail?.doc_number}</span>
            </h2>
            <p className="text-xs text-slate-600 truncate">{detail?.customer_name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">ยอดรวมเอกสาร</div>
              <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                ฿{formatCurrency(detail?.grand_total || 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">ยอดที่ต้องรับสุทธิ</div>
              <div className="text-sm font-bold text-indigo-700 font-mono tabular-nums mt-0.5">
                ฿{formatCurrency(detail?.net_receivable || 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] text-emerald-700">รับชำระแล้ว</div>
              <div className="text-sm font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                ฿{formatCurrency(detail?.paid_amount || 0)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] text-amber-800">ยอดคงเหลือ</div>
              <div className="text-sm font-bold text-amber-800 font-mono tabular-nums mt-0.5">
                ฿{formatCurrency(remaining)}
              </div>
            </div>
          </div>

          {detail?.installment_id && (
            <div className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                เชื่อมกับ <strong>สัญญา {detail.contract_no}</strong> ({detail.installment_title || `งวดที่ ${detail.installment_no}`}) — เมื่อรับชำระครบ ระบบจะอัปเดตสถานะงวดงานเป็น <strong>"รับเงินแล้ว"</strong> ให้อัตโนมัติ
              </span>
            </div>
          )}

          {/* New Payment Form */}
          {canWrite && remaining > 0.009 && (
            <form onSubmit={handleSubmit} className="bg-slate-50/70 rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-800">บันทึกรายการรับเงินใหม่</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">วันที่รับเงิน *</label>
                  <ThaiDateInput
                    value={form.payment_date}
                    onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">จำนวนเงินรับสุทธิ (บาท) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remaining}
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">ช่องทางรับชำระ</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">ธนาคาร / บัญชีรับเงิน</label>
                  <input
                    type="text"
                    value={form.bank_name}
                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                    placeholder="เช่น ธ.กรุงไทย / ธ.กสิกรไทย"
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">เลขอ้างอิงสลิป / เช็ค / GFMIS</label>
                  <input
                    type="text"
                    value={form.reference_no}
                    onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                    placeholder="เลขที่เช็ค / อ้างอิงโอน"
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">หมายเหตุ</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="หมายเหตุเพิ่มเติม"
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.create_receipt}
                    onChange={(e) => setForm({ ...form, create_receipt: e.target.checked })}
                    className="rounded border-emerald-400 text-emerald-600"
                  />
                  <FileCheck2 className="w-4 h-4 text-emerald-600" />
                  ออกใบเสร็จรับเงิน (RC) อัตโนมัติทันที
                </label>

                <button type="submit" disabled={saving} className="btn-soft-emerald">
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'กำลังบันทึก...' : 'บันทึกรับชำระเงิน'}
                </button>
              </div>
            </form>
          )}

          {/* Payment History */}
          <div>
            <div className="text-xs font-bold text-slate-700 mb-2">ประวัติการรับชำระ ({detail?.payments?.length || 0} ครั้ง)</div>
            {loading ? (
              <div className="py-6 text-center text-xs text-slate-400">กำลังโหลด...</div>
            ) : !detail?.payments?.length ? (
              <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                ยังไม่มีประวัติการรับชำระเงิน
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <th className="py-2 px-3">วันที่รับ</th>
                      <th className="py-2 px-3">ช่องทาง / อ้างอิง</th>
                      <th className="py-2 px-3">ใบเสร็จที่ออก</th>
                      <th className="py-2 px-3 text-right">จำนวนเงิน (บาท)</th>
                      {canDelete && <th className="py-2 px-3 text-right w-14">ลบ</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 whitespace-nowrap">{formatThaiDate(p.payment_date)}</td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-800">{p.payment_method}</div>
                          {(p.bank_name || p.reference_no) && (
                            <div className="text-[11px] text-slate-500">
                              {[p.bank_name, p.reference_no].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-teal-700 font-semibold">
                          {p.receipt_doc_number || '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          ฿{formatCurrency(p.amount)}
                        </td>
                        {canDelete && (
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="ลบรายการรับชำระ"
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
