import React, { useEffect, useMemo, useState } from 'react';
import { X, Banknote, Trash2, CheckCircle2, FileCheck2, Link2, Layers, Landmark } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import { fetchCentralSettings, parseCompanyBankAccounts } from '../../../client/src/utils/centralData';

const PAYMENT_METHODS = [
  'โอนเงินธนาคาร',
  'กรมบัญชีกลาง (GFMIS / KTB Corporate)',
  'เช็คธนาคาร / แคชเชียร์เช็ค',
  'พร้อมเพย์ (PromptPay)',
  'เงินสด'
];

const WHT_PRESETS = [
  { label: 'ไม่หัก (0%)', rate: 0 },
  { label: 'หน่วยงานรัฐ (1%)', rate: 1 },
  { label: 'บริการ (3%)', rate: 3 },
  { label: 'ค่าเช่า (5%)', rate: 5 }
];

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function calcWhtAmount(docItem, rate) {
  if (!docItem || !rate) return 0;
  const base = Number(docItem.price_before_vat || 0) > 0
    ? Number(docItem.price_before_vat)
    : Number(docItem.balance_due || 0);
  return round2((base * Number(rate)) / 100);
}

function customerKey(r) {
  const identity = r.sale_partner_id ? ['sale', r.sale_partner_id] : r.partner_id ? ['doc', r.partner_id] : ['name', r.customer_name];
  return JSON.stringify([...identity, r.customer_tax_id || '', r.customer_branch || '']);
}

export default function SalePaymentModal({
  doc,
  initialMultiDocs = null,
  draftReceiptId = null,
  currentUser,
  onClose,
  onSaved,
  onOpenPrintDoc,
  notify
}) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');

  const isStandalone = !doc?.id;
  const isInitialMulti = isStandalone || (Array.isArray(initialMultiDocs) && initialMultiDocs.length > 1);
  const [multiMode, setMultiMode] = useState(isInitialMulti);
  const [detail, setDetail] = useState(doc);
  const [loading, setLoading] = useState(!isStandalone);
  const [saving, setSaving] = useState(false);

  // Standalone customer selector (when opened from Receipts page without a specific doc)
  const [allUnpaidBills, setAllUnpaidBills] = useState([]);
  const [selectedCustomerKey, setSelectedCustomerKey] = useState('');

  // Multi-bill state
  const [openBills, setOpenBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [allocMap, setAllocMap] = useState(() => {
    const map = {};
    const list = Array.isArray(initialMultiDocs) && initialMultiDocs.length > 0 ? initialMultiDocs : doc ? [doc] : [];
    for (const d of list) {
      map[d.id] = {
        selected: true,
        wht_rate: Number(d.wht_rate || 0),
        wht_deducted: Number(d.paid_amount || 0) === 0 ? Number(d.wht_amount || 0) : 0,
        amount: round2(Number(d.balance_due ?? d.net_receivable ?? 0))
      };
    }
    return map;
  });

  const [whtRatePreset, setWhtRatePreset] = useState(() => Number(doc?.wht_rate || 0));
  const [companyBanks, setCompanyBanks] = useState([]);
  useEffect(() => {
    let active = true;
    fetchCentralSettings()
      .then((s) => {
        if (!active) return;
        setCompanyBanks(parseCompanyBankAccounts(s));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [form, setForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    amount: String(Number(doc?.balance_due ?? doc?.net_receivable ?? 0).toFixed(2)),
    wht_deducted: String(Number(doc?.paid_amount || 0) === 0 ? Number(doc?.wht_amount || 0).toFixed(2) : '0'),
    wht_cert_no: '',
    retention_deducted: String(Number(doc?.paid_amount || 0) === 0 ? Number(doc?.retention_amount || 0).toFixed(2) : '0'),
    penalty_deducted: String(Number(doc?.paid_amount || 0) === 0 ? Number(doc?.penalty_amount || 0).toFixed(2) : '0'),
    payment_method: 'โอนเงินธนาคาร',
    bank_name: '',
    reference_no: '',
    notes: '',
    create_receipt: true
  });

  async function loadDetail() {
    if (!doc?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest(`/api/sale/documents/${doc.id}`);
      const d = res.data;
      setDetail(d);
      setWhtRatePreset(Number(d.wht_rate || 0));
      setForm((prev) => ({
        ...prev,
        amount: String(Number(d.balance_due || 0).toFixed(2)),
        wht_deducted: String(Number(d.paid_amount || 0) === 0 ? Number(d.wht_amount || 0).toFixed(2) : '0'),
        retention_deducted: String(Number(d.paid_amount || 0) === 0 ? Number(d.retention_amount || 0).toFixed(2) : '0'),
        penalty_deducted: String(Number(d.paid_amount || 0) === 0 ? Number(d.penalty_amount || 0).toFixed(2) : '0')
      }));
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function loadAllUnpaidForStandalone() {
    setLoadingBills(true);
    try {
      const res = await apiRequest('/api/sale/documents?doc_type=TX&unpaid_only=1&limit=300');
      const rows = (res.data || []).filter(
        (r) => r.doc_type === 'TX' && !['ร่าง','ยกเลิก','รออนุมัติ','ส่งกลับแก้ไข'].includes(r.status) && Number(r.balance_due) > 0.009
      );
      setAllUnpaidBills(rows);
      if (rows.length > 0 && !selectedCustomerKey) {
        const firstKey = customerKey(rows[0]);
        setSelectedCustomerKey(firstKey);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoadingBills(false);
    }
  }

  async function loadCustomerOpenBills(targetDoc) {
    const src = targetDoc || detail || doc;
    if (!src?.id) {
      await loadAllUnpaidForStandalone();
      return;
    }
    setLoadingBills(true);
    try {
      const params = new URLSearchParams({
        doc_type: 'TX',
        unpaid_only: '1',
        limit: '100'
      });
      if (src.sale_partner_id) {
        params.set('sale_partner_id', String(src.sale_partner_id));
      } else if (src.partner_id) {
        params.set('partner_id', String(src.partner_id));
      } else if (src.customer_name) {
        params.set('customer_name', src.customer_name);
      }
      const res = await apiRequest(`/api/sale/documents?${params.toString()}`);
      const rows = (res.data || []).filter(
        (r) => r.doc_type === 'TX' && !['ร่าง','ยกเลิก','รออนุมัติ','ส่งกลับแก้ไข'].includes(r.status) && Number(r.balance_due) > 0.009
      );
      setOpenBills(rows);
      setAllocMap((prev) => {
        const next = { ...prev };
        for (const r of rows) {
          if (!next[r.id]) {
            next[r.id] = {
              selected: false,
              wht_rate: Number(r.wht_rate || 0),
              wht_deducted: Number(r.paid_amount || 0) === 0 ? Number(r.wht_amount || 0) : 0,
              amount: round2(r.balance_due || 0)
            };
          }
        }
        return next;
      });
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoadingBills(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [doc?.id]);

  useEffect(() => {
    if (multiMode) {
      loadCustomerOpenBills(detail || doc);
    }
  }, [multiMode]);

  const standaloneCustomers = useMemo(() => {
    if (!isStandalone) return [];
    const map = new Map();
    for (const r of allUnpaidBills) {
      const key = customerKey(r);
      if (!map.has(key)) {
        map.set(key, { key, name: r.customer_name || 'ไม่ระบุชื่อ', count: 0, total: 0 });
      }
      const entry = map.get(key);
      entry.count += 1;
      entry.total = round2(entry.total + Number(r.balance_due || 0));
    }
    return Array.from(map.values());
  }, [isStandalone, allUnpaidBills]);

  useEffect(() => {
    if (!isStandalone || !selectedCustomerKey) return;
    const filtered = allUnpaidBills.filter((r) => {
      const key = customerKey(r);
      return key === selectedCustomerKey;
    });
    setOpenBills(filtered);
    setAllocMap((prev) => {
      const next = {};
      for (const r of filtered) {
        next[r.id] = prev[r.id] || {
          selected: filtered.length === 1,
          wht_rate: Number(r.wht_rate || 0),
          wht_deducted: Number(r.paid_amount || 0) === 0 ? Number(r.wht_amount || 0) : 0,
          amount: round2(r.balance_due || 0)
        };
      }
      return next;
    });
  }, [isStandalone, selectedCustomerKey, allUnpaidBills]);

  function applySingleWhtRate(rate) {
    const d = detail || doc;
    setWhtRatePreset(rate);
    const whtAmt = calcWhtAmount(d, rate);
    const existingWht = Number(d?.paid_amount || 0) === 0 ? Number(d?.wht_amount || 0) : 0;
    const extraWht = Math.max(0, round2(whtAmt - existingWht));
    const maxPayable = Math.max(0, round2(Number(d?.balance_due || 0) - extraWht));
    setForm((prev) => ({
      ...prev,
      wht_deducted: whtAmt.toFixed(2),
      amount: maxPayable.toFixed(2),
      payment_method: rate === 1 && prev.payment_method === 'โอนเงินธนาคาร' ? 'กรมบัญชีกลาง (GFMIS / KTB Corporate)' : prev.payment_method
    }));
  }

  function handleSingleWhtChange(val) {
    setWhtRatePreset(-1);
    const d = detail || doc;
    const whtAmt = Math.max(0, Number(val) || 0);
    const existingWht = Number(d?.paid_amount || 0) === 0 ? Number(d?.wht_amount || 0) : 0;
    const extraWht = Math.max(0, round2(whtAmt - existingWht));
    const maxPayable = Math.max(0, round2(Number(d?.balance_due || 0) - extraWht));
    setForm((prev) => ({
      ...prev,
      wht_deducted: val,
      amount: maxPayable.toFixed(2)
    }));
  }

  function applyBatchWhtRate(rate) {
    setAllocMap((prev) => {
      const next = { ...prev };
      for (const bill of openBills) {
        const cur = next[bill.id];
        if (!cur?.selected) continue;
        const whtAmt = calcWhtAmount(bill, rate);
        const existingWht = Number(bill.paid_amount || 0) === 0 ? Number(bill.wht_amount || 0) : 0;
        const extraWht = Math.max(0, round2(whtAmt - existingWht));
        next[bill.id] = {
          ...cur,
          wht_rate: rate,
          wht_deducted: whtAmt,
          amount: Math.max(0, round2(Number(bill.balance_due || 0) - extraWht))
        };
      }
      return next;
    });
    if (rate === 1 && form.payment_method === 'โอนเงินธนาคาร') {
      setForm((prev) => ({ ...prev, payment_method: 'กรมบัญชีกลาง (GFMIS / KTB Corporate)' }));
    }
  }

  function toggleBillSelected(bill) {
    setAllocMap((prev) => {
      const cur = prev[bill.id] || {
        selected: false,
        wht_rate: Number(bill.wht_rate || 0),
        wht_deducted: Number(bill.paid_amount || 0) === 0 ? Number(bill.wht_amount || 0) : 0,
        amount: round2(bill.balance_due || 0)
      };
      return { ...prev, [bill.id]: { ...cur, selected: !cur.selected } };
    });
  }

  function updateBillAlloc(bill, patch) {
    setAllocMap((prev) => {
      const cur = prev[bill.id] || {};
      const merged = { ...cur, ...patch };
      if (patch.wht_deducted !== undefined) {
        const existingWht = Number(bill.paid_amount || 0) === 0 ? Number(bill.wht_amount || 0) : 0;
        const extraWht = Math.max(0, round2((Number(patch.wht_deducted) || 0) - existingWht));
        merged.amount = Math.max(0, round2(Number(bill.balance_due || 0) - extraWht));
      }
      return { ...prev, [bill.id]: merged };
    });
  }

  const batchSummary = useMemo(() => {
    let count = 0;
    let totalWht = 0;
    let totalAmount = 0;
    const allocations = [];
    for (const bill of openBills) {
      const a = allocMap[bill.id];
      if (!a?.selected) continue;
      count += 1;
      const amt = round2(a.amount || 0);
      const wht = round2(a.wht_deducted || 0);
      totalWht = round2(totalWht + wht);
      totalAmount = round2(totalAmount + amt);
      allocations.push({
        doc_id: bill.id,
        amount: amt,
        wht_deducted: wht,
        retention_deducted: 0,
        penalty_deducted: 0
      });
    }
    return { count, totalWht, totalAmount, allocations };
  }, [openBills, allocMap]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (multiMode) {
      if (batchSummary.allocations.length === 0) {
        notify?.('กรุณาเลือกบิลที่ต้องการรับชำระอย่างน้อย 1 รายการ', 'error');
        return;
      }
      if (batchSummary.totalAmount <= 0) {
        notify?.('กรุณาระบุจำนวนเงินรับสุทธิมากกว่า 0', 'error');
        return;
      }
      setSaving(true);
      try {
        const res = await apiRequest('/api/sale/payments/batch', {
          method: 'POST',
          body: {
            allocations: batchSummary.allocations,
            payment_date: form.payment_date,
            payment_method: form.payment_method,
            bank_name: form.bank_name,
            wht_cert_no: form.wht_cert_no,
            reference_no: form.reference_no,
            notes: form.notes,
            create_receipt: form.create_receipt,
            draft_receipt_id: draftReceiptId || undefined
          }
        });
        notify?.(
          res.receipt
            ? `บันทึกรับชำระรวม ${res.count} บิล และออกใบเสร็จ ${res.receipt.doc_number} เรียบร้อยแล้ว`
            : `บันทึกรับชำระรวม ${res.count} บิล เรียบร้อยแล้ว`
        );
        onSaved?.(null, res.receipt);
        if (res.receipt && onOpenPrintDoc && window.confirm(`ต้องการเปิดพิมพ์ใบเสร็จรับเงิน ${res.receipt.doc_number} ทันทีหรือไม่?`)) {
          onOpenPrintDoc(res.receipt);
        }
        onClose();
      } catch (err) {
        notify?.(err.message, 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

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
          penalty_deducted: Number(form.penalty_deducted) || 0,
          draft_receipt_id: draftReceiptId || undefined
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
      <div className={`bg-white rounded-3xl shadow-2xl border border-slate-200 ${multiMode ? 'modal-panel-hd-lg' : 'modal-panel-hd-md'} animate-modal-in`}>
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-emerald-50/60 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600" />
              {multiMode ? (
                <span>บันทึกรับชำระเงินหลายบิลพร้อมกัน</span>
              ) : (
                <span>
                  บันทึกรับชำระเงิน — <span className="font-mono text-emerald-700">{detail?.doc_number}</span>
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-600 truncate">{detail?.customer_name}</p>
          </div>

          <div className="flex items-center gap-2">
            {canWrite && !isStandalone && (
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMultiMode(false)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${!multiMode ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
                >
                  ชำระบิลเดียว
                </button>
                <button
                  type="button"
                  onClick={() => setMultiMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${multiMode ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
                >
                  <Layers className="w-3.5 h-3.5" /> ชำระหลายบิล
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!multiMode && (
            <>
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
            </>
          )}

          {/* New Payment Form (Single or Multi-bill) */}
          {canWrite && (multiMode || remaining > 0.009) && (
            <form onSubmit={handleSubmit} className="bg-slate-50/70 rounded-2xl border border-slate-200 p-4 space-y-3">
              {multiMode ? (
                <div className="space-y-2.5">
                  {isStandalone && (
                    <div className="bg-white rounded-xl border border-indigo-200 p-3">
                      <label className="block text-[11px] font-bold text-indigo-800 mb-1">
                        เลือกลูกค้า / คู่ค้าที่ต้องการรับชำระเงิน ({standaloneCustomers.length} รายค้างชำระ)
                      </label>
                      <select
                        value={selectedCustomerKey}
                        onChange={(e) => setSelectedCustomerKey(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        {standaloneCustomers.length === 0 ? (
                          <option value="">ไม่มีลูกค้าค้างชำระ</option>
                        ) : (
                          standaloneCustomers.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.name} ({c.count} บิล • ค้าง ฿{formatCurrency(c.total)})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800">
                      เลือกบิลค้างชำระของลูกค้ารายนี้ ({openBills.length} บิล)
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">หัก ณ ที่จ่ายทุกบิลที่เลือก:</span>
                      {WHT_PRESETS.map((p) => (
                        <button
                          key={p.rate}
                          type="button"
                          onClick={() => applyBatchWhtRate(p.rate)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            p.rate === 1
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white max-h-64 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 sticky top-0">
                        <tr>
                          <th className="py-2 px-2.5 w-8 text-center">เลือก</th>
                          <th className="py-2 px-2.5">เลขที่เอกสาร / วันที่</th>
                          <th className="py-2 px-2.5 text-right">ก่อน VAT</th>
                          <th className="py-2 px-2.5 text-right">คงเหลือ</th>
                          <th className="py-2 px-2.5 text-right w-32">หัก ณ ที่จ่าย</th>
                          <th className="py-2 px-2.5 text-right w-36">รับสุทธิ (บาท)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {loadingBills ? (
                          <tr><td colSpan={6} className="py-6 text-center text-slate-400">กำลังโหลดบิลค้างชำระ...</td></tr>
                        ) : openBills.length === 0 ? (
                          <tr><td colSpan={6} className="py-6 text-center text-slate-400">ไม่มีบิลค้างชำระของลูกค้ารายนี้</td></tr>
                        ) : (
                          openBills.map((bill) => {
                            const alloc = allocMap[bill.id] || {};
                            return (
                              <tr key={bill.id} className={alloc.selected ? 'bg-emerald-50/40' : 'hover:bg-slate-50'}>
                                <td className="py-1.5 px-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(alloc.selected)}
                                    onChange={() => toggleBillSelected(bill)}
                                    className="rounded border-slate-300 text-emerald-600 cursor-pointer"
                                  />
                                </td>
                                <td className="py-1.5 px-2.5">
                                  <div className="font-mono font-bold text-slate-900">{bill.doc_number}</div>
                                  <div className="text-[10px] text-slate-400">{formatThaiDate(bill.doc_date)}</div>
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
                                  ฿{formatCurrency(bill.price_before_vat || 0)}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-amber-800">
                                  ฿{formatCurrency(bill.balance_due || 0)}
                                </td>
                                <td className="py-1.5 px-2.5">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    disabled={!alloc.selected}
                                    value={alloc.wht_deducted ?? 0}
                                    onChange={(e) => updateBillAlloc(bill, { wht_deducted: e.target.value })}
                                    className="w-full px-2 py-1 text-right font-mono tabular-nums rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                                  />
                                </td>
                                <td className="py-1.5 px-2.5">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={bill.balance_due}
                                    disabled={!alloc.selected}
                                    value={alloc.amount ?? 0}
                                    onChange={(e) => updateBillAlloc(bill, { amount: e.target.value })}
                                    className="w-full px-2 py-1 text-right font-mono tabular-nums font-bold rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                                  />
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                    <span className="font-semibold text-emerald-900">
                      เลือกแล้ว {batchSummary.count} บิล
                    </span>
                    <div className="flex flex-wrap items-center gap-4 font-mono">
                      <span className="text-indigo-700">หัก ณ ที่จ่ายรวม: <strong>฿{formatCurrency(batchSummary.totalWht)}</strong></span>
                      <span className="text-emerald-800 font-bold text-sm">ยอดรับโอนสุทธิรวม: ฿{formatCurrency(batchSummary.totalAmount)}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800">บันทึกรายการรับเงินใหม่</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Landmark className="w-3 h-3" /> หัก ณ ที่จ่าย:
                      </span>
                      {WHT_PRESETS.map((p) => (
                        <button
                          key={p.rate}
                          type="button"
                          onClick={() => applySingleWhtRate(p.rate)}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            whtRatePreset === p.rate
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : p.rate === 1
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                      <label className="block text-[11px] font-semibold text-indigo-700 mb-1">หัก ณ ที่จ่าย (บาท)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.wht_deducted}
                        onChange={(e) => handleSingleWhtChange(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-mono font-bold text-indigo-700 rounded-xl border border-indigo-200 bg-white"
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
                </>
              )}

              {multiMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-indigo-700 mb-1">
                    เลขที่เอกสาร หัก ณ ที่จ่าย
                  </label>
                  <input
                    type="text"
                    value={form.wht_cert_no}
                    onChange={(e) => setForm({ ...form, wht_cert_no: e.target.value })}
                    placeholder="เช่น 50 ทวิ / เลขที่หนังสือรับรอง"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-indigo-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">ธนาคาร / บัญชีรับเงิน</label>
                  {companyBanks.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setForm({ ...form, bank_name: e.target.value });
                      }}
                      className="w-full mb-1.5 px-2.5 py-1 text-[11px] rounded-lg border border-emerald-200 bg-emerald-50/50 text-emerald-800 font-medium"
                    >
                      <option value="">-- เลือกบัญชีธนาคารของบริษัท ({companyBanks.length} บัญชี) --</option>
                      {companyBanks.map((bk, i) => {
                        const label = `${bk.bank_name}${bk.account_no ? ` (${bk.account_no})` : ''}`;
                        return (
                          <option key={bk.id || i} value={label}>
                            {label}{bk.is_default ? ' [บัญชีหลัก]' : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}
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

              <div className="sticky bottom-0 z-10 -mx-5 -mb-5 px-5 py-3 bg-white/95 backdrop-blur-xs border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.create_receipt}
                    onChange={(e) => setForm({ ...form, create_receipt: e.target.checked })}
                    className="rounded border-emerald-400 text-emerald-600"
                  />
                  <FileCheck2 className="w-4 h-4 text-emerald-600" />
                  {multiMode ? 'ออกใบเสร็จรับเงิน (RC) รวม 1 ฉบับอัตโนมัติ' : 'ออกใบเสร็จรับเงิน (RC) อัตโนมัติทันที'}
                </label>

                <button type="submit" disabled={saving} className="btn-soft-emerald">
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'กำลังบันทึก...' : multiMode ? `บันทึกรับชำระรวม (${batchSummary.count} บิล)` : 'บันทึกรับชำระเงิน'}
                </button>
              </div>
            </form>
          )}

          {/* Payment History */}
          {!multiMode && (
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
                        <th className="py-2 px-3 text-right">หัก ณ ที่จ่าย</th>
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
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-indigo-700 tabular-nums">
                            {Number(p.wht_deducted || 0) > 0 ? (
                              <div>
                                <div>฿{formatCurrency(p.wht_deducted)}</div>
                                {p.wht_cert_no && <div className="text-[10px] text-slate-500">{p.wht_cert_no}</div>}
                              </div>
                            ) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 tabular-nums">
                            ฿{formatCurrency(p.amount)}
                          </td>
                          {canDelete && (
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                disabled={!!p.receipt_doc_id || !!detail.is_cash_sale || !!detail.collection_tx_id}
                                onClick={() => handleDeletePayment(p.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                                title={p.receipt_doc_id || detail.is_cash_sale ? 'กรุณายกเลิกผ่านเอกสารรับเงิน' : detail.collection_tx_id ? 'ดูรายการที่ TX' : 'ลบรายการรับชำระ'}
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
          )}
        </div>
      </div>
    </div>
  );
}
