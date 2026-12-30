import React, { useEffect, useMemo, useState } from 'react';
import { X, Plus, Trash2, Bot, Upload, CheckCircle2, Package, Calculator, FileSignature, Barcode, Camera, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency } from '../../../client/src/utils/format';
import PartnerPicker, { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import ThaiMonthInput from '../../../client/src/components/ThaiMonthInput';
import { fetchCentralProducts, notifyCentralUpdate } from '../../../client/src/utils/centralData';
import ConfirmModal, { useUnsavedGuard, shouldMarkDirty } from '../../../client/src/components/ConfirmModal';

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function makeEmptyItem() {
  return {
    product_id: null,
    sku: '',
    item_name: '',
    description: '',
    qty: '1',
    unit: 'หน่วย',
    unit_price: '0',
    discount_amount: '0',
    is_vat_exempt: false,
    item_type: 'product',
    auto_create_product: true
  };
}

export default function PurchaseFormModal({ doc = null, defaultDocType = 'EXP', onClose, onSaved, notify }) {
  const isEdit = Boolean(doc?.id);
  const docType = doc?.doc_type || defaultDocType || 'EXP';
  const isPreBill = ['PR', 'PO', 'WO'].includes(docType);
  const isBill = ['EXP', 'EXP_CN'].includes(docType);
  const showWhtCard = isBill || docType === 'WO';
  const today = new Date().toISOString().slice(0, 10);

  const [products, setProducts] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [billFile, setBillFile] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiWarnings, setAiWarnings] = useState([]);
  const [aiError, setAiError] = useState('');
  const [pendingGrs, setPendingGrs] = useState([]);
  const [refPurchaseDocs, setRefPurchaseDocs] = useState([]);
  const [refExpId, setRefExpId] = useState('');
  const [boqBusy, setBoqBusy] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(() => {
    const s = doc || {};
    const defaultStatus = ['PR', 'PO', 'WO'].includes(docType) ? 'ร่าง' : 'รอชำระ';
    return {
      doc_number: s.doc_number || '',
      doc_date: s.doc_date || today,
      due_date: s.due_date || today,
      tax_invoice_no: s.tax_invoice_no || '',
      tax_invoice_date: s.tax_invoice_date || '',
      tax_period: s.tax_period || (s.doc_date || today).slice(0, 7),
      status: s.status || defaultStatus,
      partner_id: s.partner_id ? String(s.partner_id) : '',
      sale_partner_id: s.sale_partner_id ? String(s.sale_partner_id) : '',
      vendor_name: s.vendor_name || '',
      vendor_tax_id: s.vendor_tax_id || '',
      vendor_branch: s.vendor_branch || 'สำนักงานใหญ่',
      vendor_address: s.vendor_address || '',
      project_id: s.project_id ? String(s.project_id) : '',
      contract_id: s.contract_id ? String(s.contract_id) : '',
      source_po_id: s.source_po_id ? String(s.source_po_id) : '',
      source_gr_id: s.source_gr_id ? String(s.source_gr_id) : '',
      gr_variance_reason: s.gr_variance_reason || '',
      expense_category:
        s.expense_category ||
        (docType === 'PR' ? 'ขอซื้อ/ขอจ้างโครงการ' : docType === 'WO' ? 'จ้างเหมาช่วง (Sub-contract)' : docType === 'PO' ? 'สั่งซื้อสินค้า/อุปกรณ์' : 'ค่าใช้จ่ายโครงการ'),
      account_code: s.account_code || '51111',
      subject: s.subject || '',
      vat_mode: s.vat_mode || 'exclusive',
      vat_rate: String(s.vat_rate ?? 7),
      discount_amount: String(s.discount_amount ?? 0),
      wht_form_type: s.wht_form_type || '',
      wht_income_type: s.wht_income_type || 'ค่าบริการ / จ้างทำของ',
      wht_rate: String(s.wht_rate ?? (docType === 'WO' ? 3 : 0)),
      retention_rate: String(s.retention_rate ?? (docType === 'WO' ? 5 : 0)),
      attachment_path: s.attachment_path || '',
      attachment_name: s.attachment_name || '',
      ai_extracted_json: s.ai_extracted_json || '',
      notes: s.notes || '',
      mark_paid: false,
      receive_stock: false,
      auto_create_products: false,
      auto_create_boq_bundle: false,
      boq_bundle_name: ''
    };
  });

  const [items, setItems] = useState(() => {
    if (Array.isArray(doc?.items) && doc.items.length > 0) {
      return doc.items.map((it) => ({
        product_id: it.product_id || null,
        sku: it.sku || '',
        item_name: it.item_name || '',
        description: it.description || '',
        qty: String(it.qty ?? 1),
        unit: it.unit || 'หน่วย',
        unit_price: String(it.unit_price ?? 0),
        discount_amount: String(it.discount_amount ?? 0),
        is_vat_exempt: Boolean(it.is_vat_exempt)
      }));
    }
    return [makeEmptyItem()];
  });

  useEffect(() => {
    fetchCentralProducts({ activeOnly: true }).then(setProducts).catch(() => {});
    apiRequest('/api/sale/contract-references').then((r) => setContracts(r.data || [])).catch(() => {});
    apiRequest('/api/projects').then((r) => setProjects(r.data || [])).catch(() => {});
    apiRequest('/api/accounting/accounts')
      .then((r) =>
        setAccounts(
          (r.data || []).filter(
            (a) => !a.is_control && a.is_active !== 0 && (a.account_type === 'expense' || a.sub_type === 'inventory' || a.code === '11501')
          )
        )
      )
      .catch(() => {});
    if (!isEdit && docType === 'EXP') {
      apiRequest('/api/inventory/pending-grs')
        .then((r) => setPendingGrs(r.data || []))
        .catch(() => {});
    }
    if (!isEdit && docType === 'EXP_CN') {
      apiRequest('/api/purchase/documents?doc_type=EXP,AP&limit=200')
        .then((r) =>
          setRefPurchaseDocs((r.data || []).filter((d) => d.status !== 'ยกเลิก' && d.status !== 'ร่าง'))
        )
        .catch(() => {});
    }
    if (!isEdit && !form.doc_number) {
      apiRequest(`/api/purchase/next-number?doc_type=${docType}&doc_date=${form.doc_date}`)
        .then((r) => r.doc_number && setForm((p) => ({ ...p, doc_number: p.doc_number || r.doc_number })))
        .catch(() => {});
    }
  }, [isEdit, docType]);

  const selectedGr = useMemo(
    () => pendingGrs.find((g) => String(g.id) === String(form.source_gr_id)) || null,
    [pendingGrs, form.source_gr_id]
  );

  const grRemaining = useMemo(() => {
    if (!selectedGr) return null;
    if (selectedGr.remaining_amount !== undefined && selectedGr.remaining_amount !== null) {
      return Number(selectedGr.remaining_amount) || 0;
    }
    return round2(Math.max(0, (Number(selectedGr.total_cost) || 0) - (Number(selectedGr.billed_amount) || 0)));
  }, [selectedGr]);

  const totals = useMemo(() => {
    const vatRate = form.vat_mode === 'none' ? 0 : Number(form.vat_rate) || 0;
    const subtotal = round2(
      items.reduce((s, it) => {
        const g = round2((Number(it.qty) || 0) * (Number(it.unit_price) || 0));
        return s + round2(Math.max(0, g - (Number(it.discount_amount) || 0)));
      }, 0)
    );
    const disc = round2(Math.min(subtotal, Math.max(0, Number(form.discount_amount) || 0)));
    const after = round2(Math.max(0, subtotal - disc));
    let preVat = after;
    let vat = 0;
    let grand = after;
    if (form.vat_mode === 'exclusive' && vatRate > 0) {
      vat = round2((after * vatRate) / 100);
      grand = round2(after + vat);
    } else if (form.vat_mode === 'inclusive' && vatRate > 0) {
      vat = round2((after * vatRate) / (100 + vatRate));
      preVat = round2(after - vat);
    }
    const wht = round2((preVat * (Number(form.wht_rate) || 0)) / 100);
    return {
      subtotal,
      price_before_vat: preVat,
      vat_amount: vat,
      grand_total: grand,
      wht_amount: wht,
      net_payable: round2(Math.max(0, grand - wht))
    };
  }, [items, form.vat_mode, form.vat_rate, form.discount_amount, form.wht_rate]);

  const isExceedingGr = Boolean(
    docType === 'EXP' && selectedGr && grRemaining !== null && totals.price_before_vat > grRemaining + 0.01
  );

  function handleSelectGr(grId) {
    if (!grId) {
      setForm((prev) => ({ ...prev, source_gr_id: '', gr_variance_reason: '' }));
      return;
    }
    const gr = pendingGrs.find((g) => String(g.id) === String(grId));
    if (!gr) return;
    const grItems = Array.isArray(gr.items) ? gr.items : [];
    const firstAcc = grItems.find((it) => it.expense_account_code)?.expense_account_code;
    setForm((prev) => ({
      ...prev,
      source_gr_id: String(gr.id),
      source_po_id: gr.po_id ? String(gr.po_id) : prev.source_po_id,
      sale_partner_id: gr.sale_partner_id ? String(gr.sale_partner_id) : prev.sale_partner_id,
      vendor_name: gr.vendor_name || prev.vendor_name,
      vendor_tax_id: gr.vendor_tax_id || prev.vendor_tax_id,
      vendor_branch: gr.vendor_branch || prev.vendor_branch || 'สำนักงานใหญ่',
      vendor_address: gr.vendor_address || prev.vendor_address,
      contract_id: gr.contract_id ? String(gr.contract_id) : prev.contract_id,
      project_id: gr.project_id ? String(gr.project_id) : prev.project_id,
      account_code: firstAcc || prev.account_code,
      subject: prev.subject || `ตั้งหนี้ตามใบรับสินค้า ${gr.gr_number}${gr.po_number ? ` (PO ${gr.po_number})` : ''}`,
      gr_variance_reason: ''
    }));
    if (grItems.length > 0) {
      setItems(
        grItems.map((it) => ({
          product_id: it.product_id || null,
          sku: it.sku || '',
          item_name: it.item_name || 'รายการสินค้า',
          description: `อ้างอิง ${gr.gr_number}`,
          qty: String(it.qty_received ?? 1),
          unit: it.unit || 'หน่วย',
          unit_price: String(it.unit_cost ?? 0),
          discount_amount: '0',
          is_vat_exempt: false
        }))
      );
    }
    notify?.(`ดึงข้อมูลจากใบรับสินค้า ${gr.gr_number} แล้ว (${grItems.length} รายการ)`);
  }

  async function handleAiOcrUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBillFile(file);
    setAiBusy(true);
    setAiError('');
    setAiWarnings([]);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (form.source_po_id) fd.append('source_po_id', form.source_po_id);
      const res = await apiRequest('/api/purchase/ai-ocr', { method: 'POST', body: fd });
      const ex = res.extracted || {};
      const hasNewOcrItems = Array.isArray(ex.items) && ex.items.some((it) => !it.matched_product_id);
      setForm((prev) => ({
        ...prev,
        vendor_name: ex.vendor_name || prev.vendor_name,
        vendor_tax_id: ex.vendor_tax_id || prev.vendor_tax_id,
        tax_invoice_no: ex.tax_invoice_no || prev.tax_invoice_no,
        doc_date: ex.doc_date || prev.doc_date,
        tax_invoice_date: ex.doc_date || prev.tax_invoice_date,
        tax_period: (ex.doc_date || prev.doc_date).slice(0, 7),
        subject: ex.subject || prev.subject,
        account_code: ex.suggested_account_code || prev.account_code,
        wht_rate:
          ex.suggested_wht_rate !== undefined && ex.suggested_wht_rate !== null && ex.suggested_wht_rate !== ''
            ? String(ex.suggested_wht_rate)
            : prev.wht_rate,
        vat_mode: Number(ex.vat_amount) > 0 ? 'exclusive' : prev.vat_mode,
        attachment_path: res.attachment_path || '',
        attachment_name: res.attachment_name || file.name,
        ai_extracted_json: JSON.stringify(ex),
        auto_create_products: hasNewOcrItems ? true : prev.auto_create_products
      }));
      if (Array.isArray(ex.items) && ex.items.length > 0) {
        setItems(
          ex.items.map((it) => ({
            ...makeEmptyItem(),
            product_id: it.matched_product_id || null,
            sku: it.matched_sku || it.sku || '',
            item_name: it.item_name || 'รายการจากบิล',
            qty: String(it.qty || 1),
            unit: it.unit || 'รายการ',
            unit_price: String(it.unit_price || 0),
            item_type: it.matched_item_type || 'product',
            auto_create_product: !it.matched_product_id
          }))
        );
      } else if (Number(ex.subtotal) > 0 || Number(ex.grand_total) > 0) {
        const pre = Number(ex.subtotal) > 0 ? Number(ex.subtotal) : round2(Number(ex.grand_total) / 1.07);
        setItems([{ ...makeEmptyItem(), item_name: ex.subject || 'ค่าสินค้า/บริการตามใบกำกับภาษี', qty: '1', unit: 'รายการ', unit_price: String(pre) }]);
      }
      if (Array.isArray(res.three_way_warnings) && res.three_way_warnings.length > 0) {
        setAiWarnings(res.three_way_warnings);
      }
      notify?.('AI (MSI DGX) อ่านข้อมูลจากบิลเรียบร้อยแล้ว กรุณาตรวจสอบความถูกต้องก่อนบันทึก');
    } catch (err) {
      const msg = err.message || 'ไม่สามารถเชื่อมต่อ Local AI (DGX) ได้ กรุณากรอกข้อมูลด้วยตนเอง';
      setAiError(msg);
      notify?.(`AI OCR: ${msg}`, 'error');
    } finally {
      setAiBusy(false);
      e.target.value = '';
    }
  }

  async function handleSelectRefExp(expId) {
    setRefExpId(expId);
    if (!expId) return;
    try {
      const res = await apiRequest(`/api/purchase/documents/${expId}`);
      const exp = res?.data;
      if (!exp) return;
      setForm((prev) => ({
        ...prev,
        sale_partner_id: exp.sale_partner_id ? String(exp.sale_partner_id) : prev.sale_partner_id,
        vendor_name: exp.vendor_name || prev.vendor_name,
        vendor_tax_id: exp.vendor_tax_id || prev.vendor_tax_id,
        vendor_branch: exp.vendor_branch || prev.vendor_branch,
        vendor_address: exp.vendor_address || prev.vendor_address,
        account_code: exp.account_code || prev.account_code,
        contract_id: exp.contract_id ? String(exp.contract_id) : prev.contract_id,
        project_id: exp.project_id ? String(exp.project_id) : prev.project_id,
        vat_mode: exp.vat_mode || prev.vat_mode,
        vat_rate: String(exp.vat_rate ?? prev.vat_rate),
        subject:
          prev.subject ||
          `ลดหนี้อ้างอิง ${exp.doc_number}${exp.tax_invoice_no ? ` (ใบกำกับฯ ${exp.tax_invoice_no})` : ''}`
      }));
      if (Array.isArray(exp.items) && exp.items.length > 0) {
        setItems(
          exp.items.map((it) => ({
            product_id: it.product_id || null,
            sku: it.sku || '',
            item_name: it.item_name || '',
            description: it.description || '',
            qty: String(it.qty ?? 1),
            unit: it.unit || 'หน่วย',
            unit_price: String(it.unit_price ?? 0),
            discount_amount: String(it.discount_amount ?? 0),
            is_vat_exempt: Boolean(it.is_vat_exempt),
            item_type: 'product',
            auto_create_product: false
          }))
        );
      }
      notify?.(`ดึงข้อมูลอ้างอิงจากบิล ${exp.doc_number} เรียบร้อย (กรุณาปรับจำนวน/ยอดลดหนี้ตามจริง)`);
    } catch (err) {
      notify?.(err.message || 'ไม่สามารถดึงข้อมูลบิลซื้อเดิมได้', 'error');
    }
  }

  function handleSelectPartner(p) {
    if (!p) {
      setForm((prev) => ({ ...prev, partner_id: '', sale_partner_id: '' }));
      return;
    }
    const tax = String(p.tax_id || '').replace(/\D/g, '');
    setForm((prev) => ({
      ...prev,
      partner_id: '',
      sale_partner_id: String(p.id),
      vendor_name: p.name || prev.vendor_name,
      vendor_tax_id: p.tax_id || '',
      vendor_branch: p.branch_code || 'สำนักงานใหญ่',
      vendor_address: buildPartnerFullAddress(p, false) || prev.vendor_address,
      wht_form_type: prev.wht_form_type || (tax.startsWith('0') ? 'PND53' : tax.length === 13 ? 'PND3' : '')
    }));
  }

  async function handleBarcodeScan(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    setBarcodeInput('');
    const lower = code.toLowerCase();
    let product =
      products.find((p) => String(p.barcode || '').trim().toLowerCase() === lower) ||
      products.find((p) => String(p.sku || '').trim().toLowerCase() === lower) ||
      products.find((p) => String(p.product_code || '').trim().toLowerCase() === lower);

    if (!product) {
      try {
        const res = await apiRequest(`/api/products/by-barcode/${encodeURIComponent(code)}`);
        product = res?.data || null;
      } catch {
        product = null;
      }
    }

    if (!product) {
      notify?.(`ไม่พบสินค้าบาร์โค้ด "${code}" ในทะเบียนสินค้ากลาง`, 'error');
      return;
    }

    const existingIdx = items.findIndex((it) => Number(it.product_id) === Number(product.id));
    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((x, i) => (i === existingIdx ? { ...x, qty: String((Number(x.qty) || 0) + 1) } : x))
      );
      notify?.(`เพิ่มจำนวน ${product.name} (+1)`);
      return;
    }

    const newRow = {
      product_id: product.id,
      sku: product.sku || product.product_code || '',
      item_name: product.name || '',
      description: [product.brand, product.model, product.description].filter(Boolean).join(' ').trim(),
      qty: '1',
      unit: product.unit || 'หน่วย',
      unit_price: String(product.cost_price || 0),
      discount_amount: '0',
      is_vat_exempt: product.vat_mode === 'exempt'
    };

    if (items.length === 1 && !items[0].item_name.trim() && !items[0].product_id) {
      setItems([newRow]);
    } else {
      setItems((prev) => [...prev, newRow]);
    }
    notify?.(`เพิ่มรายการซื้อ ${product.name}`);
  }

  async function handlePullBoqItems() {
    if (!form.project_id) return notify?.('กรุณาเลือกโครงการก่อนดึงรายการ BOQ', 'error');
    setBoqBusy(true);
    try {
      const res = await apiRequest(`/api/purchase/boq-items?project_id=${form.project_id}`);
      const list = res.data || [];
      if (list.length === 0) {
        return notify?.('ไม่พบรายการ BOQ ที่อนุมัติแล้วในโครงการนี้', 'error');
      }
      setItems(
        list.map((b) => ({
          product_id: null,
          sku: b.cost_code || '',
          item_name: b.item_name,
          description: b.description || '',
          qty: String(b.qty ?? 1),
          unit: b.unit || 'หน่วย',
          unit_price: String(b.unit_price ?? 0),
          discount_amount: '0',
          is_vat_exempt: false
        }))
      );
      notify?.(`ดึงรายการ BOQ เข้าเอกสาร ${list.length} รายการเรียบร้อย`);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setBoqBusy(false);
    }
  }

  async function handleSubmit(e) {
    e?.preventDefault();
    if (docType !== 'PR' && !form.vendor_name.trim()) return notify?.('กรุณาระบุชื่อผู้ขาย / ซัพพลายเออร์', 'error');
    if (['EXP', 'EXP_CN'].includes(docType) && form.vat_mode !== 'none' && !form.tax_invoice_no.trim()) {
      return notify?.('กรุณาระบุเลขที่ใบกำกับภาษี (ผู้ขาย) เพื่อใช้บันทึกภาษีซื้อ', 'error');
    }
    const cleanItems = items.filter((it) => it.item_name.trim());
    if (cleanItems.length === 0) return notify?.('กรุณาระบุรายการซื้อ/ค่าใช้จ่ายอย่างน้อย 1 รายการ', 'error');
    if (isExceedingGr && !form.gr_variance_reason.trim()) {
      return notify?.('ยอดก่อน VAT เกินยอดคงเหลือตั้งหนี้ของใบรับสินค้า (GR) กรุณาระบุเหตุผลส่วนต่าง', 'error');
    }

    async function sendForm(extraFields = {}) {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v ?? '')));
      Object.entries(extraFields).forEach(([k, v]) => fd.append(k, String(v ?? '')));
      fd.append('doc_type', docType);
      fd.append(
        'items',
        JSON.stringify(
          cleanItems.map((it) => ({
            ...it,
            qty: Number(it.qty) || 1,
            unit_price: Number(it.unit_price) || 0,
            discount_amount: Number(it.discount_amount) || 0
          }))
        )
      );
      if (billFile && !form.attachment_path) fd.append('file', billFile);

      return isEdit
        ? apiRequest(`/api/purchase/documents/${doc.id}`, { method: 'PUT', body: fd })
        : apiRequest('/api/purchase/documents', { method: 'POST', body: fd });
    }

    setSaving(true);
    try {
      const res = await sendForm();
      const extraParts = [];
      if (Array.isArray(res.created_products) && res.created_products.length > 0) {
        extraParts.push(`สร้างสินค้า/บริการใหม่ ${res.created_products.length} รายการ`);
        notifyCentralUpdate('PRODUCTS');
      }
      if (res.created_bundle) {
        extraParts.push(`สร้างชุด BOQ "${res.created_bundle.name}"`);
        notifyCentralUpdate('PRODUCTS');
      }
      notify?.(
        extraParts.length > 0
          ? `บันทึก ${res.data.doc_number} (${extraParts.join(' + ')}) เรียบร้อยแล้ว`
          : `บันทึก ${res.data.doc_number} เรียบร้อยแล้ว`
      );
      setDirty(false);
      notifyCentralUpdate('SALE_DOCS');
      onSaved?.(res.data);
    } catch (err) {
      if (err.duplicateTaxInvoice && window.confirm(`${err.message}\n\nต้องการยืนยันบันทึกใบกำกับภาษีซ้ำนี้ต่อหรือไม่?`)) {
        try {
          const res = await sendForm({ confirm_duplicate_tax_inv: '1' });
          notify?.(`บันทึก ${res.data.doc_number} เรียบร้อยแล้ว`);
          notifyCentralUpdate('SALE_DOCS');
          onSaved?.(res.data);
          return;
        } catch (retryErr) {
          notify?.(retryErr.message, 'error');
          return;
        }
      }
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const [dirty, setDirty] = useState(false);
  const { requestClose, confirmProps } = useUnsavedGuard({
    dirty,
    onSave: () => handleSubmit(null),
    onClose,
    disabled: saving
  });

  return (
    <div
      className="modal-backdrop-hd"
      role="dialog"
      aria-modal="true"
      aria-label="บันทึกเอกสารซื้อ / ค่าใช้จ่าย"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-xl animate-modal-in">
        <div className="modal-header-hd flex-wrap gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isEdit
                ? `แก้ไขเอกสาร (${doc.doc_number})`
                : docType === 'PR'
                ? 'สร้างใบขอซื้อ / ขอจ้าง (PR)'
                : docType === 'WO'
                ? 'สร้างใบสั่งจ้างเหมาช่วง (WO — Sub-contract)'
                : docType === 'PO'
                ? 'สร้างใบสั่งซื้อ (PO)'
                : docType === 'EXP_CN'
                ? 'บันทึกใบลดหนี้ฝั่งซื้อ / ส่งคืนสินค้า (EXP_CN)'
                : 'บันทึกค่าใช้จ่าย / บิลซัพพลายเออร์ (EXP)'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {docType === 'PR'
                ? 'ขออนุมัติจัดซื้อ / ขอจ้างภายในองค์กร (ดึงรายการจาก BOQ ได้ · ยังไม่ลงบัญชี)'
                : docType === 'PO'
                ? 'ออกใบสั่งซื้อให้ผู้ขาย / ซัพพลายเออร์ (รออนุมัติก่อนตรวจรับ GR · ยังไม่ลงบัญชี)'
                : docType === 'WO'
                ? 'ออกใบสั่งจ้างเหมาช่วงพร้อมเงื่อนไขหัก ณ ที่จ่าย / ประกันผลงาน (ยังไม่ลงบัญชี)'
                : docType === 'EXP_CN'
                ? 'บันทึกลดหนี้ฝั่งซื้อ / ส่งคืนสินค้า ปรับปรุงเจ้าหนี้และภาษีซื้ออัตโนมัติ'
                : 'รองรับ AI (MSI DGX) อ่านบิลอัตโนมัติ + ผูกต้นทุนสัญญา + ลงบัญชีคู่และภาษีซื้ออัตโนมัติ'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isBill && (
              <>
                <label className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer sm:hidden">
                  <Camera className="w-4 h-4" />
                  {aiBusy ? 'AI กำลังอ่าน...' : 'ถ่ายรูปบิล (OCR)'}
                  <input type="file" accept="image/*" capture="environment" onChange={handleAiOcrUpload} disabled={aiBusy} className="hidden" />
                </label>
                <label className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-0 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer">
                  <Bot className="w-3.5 h-3.5" />
                  {aiBusy ? 'AI กำลังอ่านบิล...' : 'AI อ่านบิล / ใบกำกับภาษี (OCR)'}
                  <input type="file" accept=".pdf,image/*" onChange={handleAiOcrUpload} disabled={aiBusy} className="hidden" />
                </label>
              </>
            )}
            <button type="button" onClick={requestClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} onChangeCapture={(e) => { if (shouldMarkDirty(e)) setDirty(true); }} className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 lg:overflow-hidden">
          {aiError && (
            <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold">AI อ่านบิลไม่สำเร็จ / เชื่อมต่อไม่ได้:</span> {aiError} (สามารถคีย์ข้อมูลด้วยตนเองต่อได้ทันที)
              </div>
              <button type="button" onClick={() => setAiError('')} className="text-rose-500 hover:text-rose-700 font-bold">✕</button>
            </div>
          )}

          {aiWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                คำเตือนจาก AI / 3-Way Match ({aiWarnings.length} รายการ) — กรุณาตรวจสอบก่อนบันทึก
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {aiWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {!isEdit && docType === 'EXP' && (
            <div className="shrink-0 bg-indigo-50/70 rounded-xl border border-indigo-200 px-3 py-1.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-semibold text-indigo-800 flex items-center gap-1 whitespace-nowrap">
                  <Package className="w-3.5 h-3.5" /> อ้างอิงใบรับสินค้า (GR):
                </label>
                <select
                  value={form.source_gr_id}
                  onChange={(e) => handleSelectGr(e.target.value)}
                  className="flex-1 min-w-[240px] px-2.5 py-1 text-xs rounded-lg border border-indigo-300 bg-white"
                >
                  <option value="">— ไม่ได้อ้างอิง GR (คีย์ค่าใช้จ่ายตรง / อ่านบิลด้วย AI) —</option>
                  {pendingGrs.map((gr) => (
                    <option key={gr.id} value={gr.id}>
                      {gr.gr_number} ({gr.received_date}) | {gr.vendor_name || 'ไม่ระบุผู้ขาย'}
                      {gr.po_number ? ` | PO ${gr.po_number}` : ''}
                      {gr.contract_no ? ` | ${gr.contract_no}` : ''} — คงเหลือตั้งหนี้ ฿{formatCurrency(gr.remaining_amount ?? gr.total_cost)}
                    </option>
                  ))}
                </select>
                {selectedGr && (
                  <div className="text-xs bg-white rounded-lg border border-indigo-200 px-2.5 py-1 flex items-center gap-2 whitespace-nowrap">
                    <span className="text-slate-600">คงเหลือ GR:</span>
                    <span className="font-mono font-bold text-indigo-700">฿{formatCurrency(grRemaining)}</span>
                  </div>
                )}
              </div>
              {isExceedingGr && (
                <div>
                  <label className="block text-[11px] font-semibold text-amber-800 mb-1">
                    ยอดก่อน VAT เกินยอดคงเหลือ GR (฿{formatCurrency(grRemaining)}) — กรุณาระบุเหตุผลส่วนต่าง *
                  </label>
                  <input
                    type="text"
                    value={form.gr_variance_reason}
                    onChange={(e) => setForm({ ...form, gr_variance_reason: e.target.value })}
                    placeholder="เช่น ค่าขนส่งเพิ่มเติม / ปรับราคาตามใบกำกับภาษีจริง"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-white"
                    required
                  />
                </div>
              )}
            </div>
          )}

          {docType === 'EXP_CN' && (
            <div className="shrink-0 bg-rose-50/70 rounded-xl border border-rose-200 p-2.5 space-y-1.5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {!isEdit && (
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                      อ้างอิงบิลซื้อ / ค่าใช้จ่ายเดิม (EXP/AP)
                    </label>
                    <select
                      value={refExpId}
                      onChange={(e) => handleSelectRefExp(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 bg-white"
                    >
                      <option value="">— เลือกบิลซื้อเดิม (หรือกรอกข้อมูลเอง) —</option>
                      {refPurchaseDocs
                        .filter(
                          (d) =>
                            !form.vendor_name.trim() ||
                            String(d.vendor_name || '').trim().toLowerCase() === form.vendor_name.trim().toLowerCase()
                        )
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.doc_number} ({d.doc_date}) — {d.vendor_name} • ฿{formatCurrency(d.grand_total)}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className={isEdit ? 'md:col-span-12' : 'md:col-span-7'}>
                  <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                    เหตุผลในการลดหนี้ / ส่งคืนสินค้า
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setForm((prev) => ({ ...prev, notes: e.target.value }));
                      }}
                      className="sm:w-52 px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 bg-white"
                    >
                      <option value="">— เลือกเหตุผลมาตรฐาน —</option>
                      <option value="ส่งคืนสินค้าเนื่องจากชำรุด / ไม่ตรงสเปก">ส่งคืนสินค้าเนื่องจากชำรุด / ไม่ตรงสเปก</option>
                      <option value="ผู้ขายลดราคา / ส่วนลดรับเพิ่มเติม">ผู้ขายลดราคา / ส่วนลดรับเพิ่มเติม</option>
                      <option value="ใบกำกับภาษีซื้อคำนวณราคาผิดพลาด">ใบกำกับภาษีซื้อคำนวณราคาผิดพลาด</option>
                      <option value="ยกเลิกบริการ / ลดปริมาณงาน">ยกเลิกบริการ / ลดปริมาณงาน</option>
                    </select>
                    <input
                      type="text"
                      value={form.notes}
                      onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                      placeholder="ระบุเหตุผลการลดหนี้ / ส่งคืนสินค้า..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            <div className="lg:col-span-7 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-2">
              <PartnerPicker
                apiBase="/api/sale/partners"
                selectedPartnerId={form.sale_partner_id || ''}
                textValue={form.vendor_name}
                onTextChange={(v) => setForm((p) => ({ ...p, vendor_name: v }))}
                onSelectPartner={handleSelectPartner}
                label={docType === 'PR' ? 'ผู้ขายที่แนะนำ (ไม่บังคับ)' : docType === 'WO' ? 'ผู้รับเหมาช่วง (Sub-contractor)' : 'ผู้ขาย / ซัพพลายเออร์'}
                required={docType !== 'PR'}
                compact
              />
              {isBill ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">เลขผู้เสียภาษี 13 หลัก</label>
                      <input
                        type="text"
                        value={form.vendor_tax_id}
                        onChange={(e) => setForm({ ...form, vendor_tax_id: e.target.value })}
                        className="w-full px-2.5 py-1 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        เลขที่ใบกำกับภาษี (ผู้ขาย){' '}
                        {form.vat_mode !== 'none' && <span className="text-rose-600">*</span>}
                      </label>
                      <input
                        type="text"
                        value={form.tax_invoice_no}
                        onChange={(e) => setForm({ ...form, tax_invoice_no: e.target.value })}
                        placeholder="TAX-xxxx"
                        required={form.vat_mode !== 'none'}
                        className="w-full px-2.5 py-1 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">งวดภาษีซื้อ (พ.ศ.)</label>
                      <ThaiMonthInput
                        value={form.tax_period}
                        onChange={(e) => setForm({ ...form, tax_period: e.target.value })}
                        className="w-full justify-between px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">ที่อยู่ผู้ขาย (สำหรับออก 50 ทวิ)</label>
                    <input
                      type="text"
                      value={form.vendor_address}
                      onChange={(e) => setForm({ ...form, vendor_address: e.target.value })}
                      className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">เลขผู้เสียภาษี 13 หลัก</label>
                    <input
                      type="text"
                      value={form.vendor_tax_id}
                      onChange={(e) => setForm({ ...form, vendor_tax_id: e.target.value })}
                      className="w-full px-2.5 py-1 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      {docType === 'WO' ? 'ที่อยู่ผู้รับเหมาช่วง' : 'ที่อยู่ผู้ขาย / ผู้รับจ้าง'}
                    </label>
                    <input
                      type="text"
                      value={form.vendor_address}
                      onChange={(e) => setForm({ ...form, vendor_address: e.target.value })}
                      className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">เลขที่เอกสาร *</label>
                  <input
                    type="text"
                    value={form.doc_number}
                    disabled={isEdit}
                    onChange={(e) => setForm({ ...form, doc_number: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1 text-xs font-mono font-bold rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">วันที่เอกสาร *</label>
                  <ThaiDateInput
                    value={form.doc_date}
                    onChange={(e) => setForm({ ...form, doc_date: e.target.value, tax_period: e.target.value.slice(0, 7) })}
                    className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
              </div>
              <div className={`grid grid-cols-1 ${showWhtCard ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2`}>
                <div>
                  <label className="block text-[11px] font-medium text-indigo-700 mb-0.5 flex items-center gap-1 truncate">
                    <FileSignature className="w-3 h-3 shrink-0" /> โครงการ / BOQ
                  </label>
                  <div className="flex gap-1">
                    <select
                      value={form.project_id}
                      onChange={(e) => {
                        const pid = e.target.value;
                        const proj = projects.find((p) => String(p.id) === pid);
                        setForm((prev) => ({
                          ...prev,
                          project_id: pid,
                          contract_id: proj?.registry_contract_id ? String(proj.registry_contract_id) : prev.contract_id
                        }));
                      }}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white min-w-0"
                    >
                      <option value="">— ไม่ระบุ —</option>
                      {projects.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.project_code} — {pr.project_name}
                        </option>
                      ))}
                    </select>
                    {isPreBill && (
                      <button
                        type="button"
                        onClick={handlePullBoqItems}
                        disabled={!form.project_id || boqBusy}
                        title="ดึงรายการจาก BOQ โครงการ"
                        className="px-1.5 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer"
                      >
                        {boqBusy ? '...' : 'BOQ'}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-indigo-700 mb-0.5 flex items-center gap-1 truncate">
                    <FileSignature className="w-3 h-3 shrink-0" /> ผูกสัญญา
                  </label>
                  <select
                    value={form.contract_id}
                    onChange={(e) => setForm({ ...form, contract_id: e.target.value })}
                    className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">— ทั่วไป —</option>
                    {contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.contract_no} ({c.agency})
                      </option>
                    ))}
                  </select>
                </div>
                {showWhtCard && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5 truncate">หมวดบัญชี (GL)</label>
                    <select
                      value={form.account_code}
                      onChange={(e) => setForm({ ...form, account_code: e.target.value })}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    >
                      {accounts.length === 0 ? (
                        <option value="5101">5101 - ต้นทุนขายสินค้า / อุปกรณ์โครงการ</option>
                      ) : (
                        accounts.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.code} - {a.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}
              </div>
              <div className={`grid ${docType === 'WO' ? 'grid-cols-3' : 'grid-cols-2'} gap-2 items-end`}>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    {docType === 'PR'
                      ? 'วัตถุประสงค์ / เรื่องที่ขอซื้อ'
                      : docType === 'PO'
                      ? 'เรื่อง / รายละเอียดใบสั่งซื้อ'
                      : docType === 'WO'
                      ? 'ขอบเขตงานจ้างเหมาช่วง'
                      : 'เรื่อง / รายละเอียดบิล'}
                  </label>
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder={isPreBill ? 'เช่น จัดซื้ออุปกรณ์ส่งมอบโครงการ...' : 'เช่น ซื้ออุปกรณ์ส่งมอบโครงการ...'}
                    className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    {isBill ? 'แนบไฟล์บิล/สลิป' : 'แนบใบเสนอราคาผู้ขาย / เอกสารประกอบ'}
                  </label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs cursor-pointer w-full truncate">
                    <Upload className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                    <span className="truncate">{billFile?.name || form.attachment_name || (isBill ? 'เลือกไฟล์บิล PDF/รูป' : 'เลือกไฟล์เอกสาร PDF/รูป')}</span>
                    <input type="file" accept=".pdf,image/*" onChange={(e) => setBillFile(e.target.files?.[0] || null)} className="hidden" />
                  </label>
                </div>
                {docType === 'WO' && (
                  <div>
                    <label className="block text-[11px] font-medium text-amber-700 mb-0.5">หักประกันผลงาน (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="50"
                      value={form.retention_rate}
                      onChange={(e) => setForm({ ...form, retention_rate: e.target.value })}
                      className="w-full px-2.5 py-1 text-xs font-mono rounded-lg border border-amber-300 bg-white"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="flex-1 min-h-[120px] flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="shrink-0 px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Package className="w-4 h-4 text-indigo-600" />{' '}
                {docType === 'PR'
                  ? 'รายการขอซื้อ / ขอจ้าง'
                  : docType === 'PO'
                  ? 'รายการสั่งซื้อสินค้า / อุปกรณ์'
                  : docType === 'WO'
                  ? 'รายการจ้างเหมาช่วง'
                  : docType === 'EXP_CN'
                  ? 'รายการลดหนี้ / ส่งคืนสินค้า'
                  : 'รายการซื้อ / ค่าใช้จ่าย'}{' '}
                ({items.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {docType !== 'EXP_CN' && (
                  <div className="relative">
                    <Barcode className="w-3.5 h-3.5 text-violet-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleBarcodeScan(barcodeInput);
                        }
                      }}
                      placeholder="ยิงบาร์โค้ดเพิ่มรายการ (Enter)"
                      title="สแกนบาร์โค้ดสินค้าหรือพิมพ์ SKU แล้วกด Enter"
                      className="w-48 pl-8 pr-2.5 py-1 text-xs font-mono font-normal rounded-lg border border-violet-300 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setItems((p) => [...p, makeEmptyItem()])}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 cursor-pointer"
                >
                  + เพิ่มรายการ
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-2.5 w-10 text-center">#</th>
                    <th className="py-2 px-2.5 min-w-[260px]">รายการ (เลือกจากคลังหรือพิมพ์เอง)</th>
                    <th className="py-2 px-2 w-20 text-right">จำนวน</th>
                    <th className="py-2 px-2 w-20">หน่วย</th>
                    <th className="py-2 px-2 w-28 text-right">ราคา/หน่วย</th>
                    <th className="py-2 px-2.5 w-28 text-right">รวมเงิน</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => {
                    const lt = round2((Number(it.qty) || 0) * (Number(it.unit_price) || 0));
                    return (
                      <tr key={idx}>
                        <td className="py-1.5 px-2.5 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2.5 space-y-1">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={it.sku}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, sku: e.target.value.toUpperCase() } : x)))}
                              placeholder="รหัส/SKU"
                              className="w-24 px-2 py-1 text-[11px] font-mono rounded-lg border border-slate-200 bg-slate-50/60"
                            />
                            <input
                              type="text"
                              value={it.item_name}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))}
                              placeholder="รายการสินค้า / ค่าใช้จ่าย"
                              className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-300"
                              required
                            />
                            {products.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  const pr = products.find((p) => String(p.id) === e.target.value);
                                  if (pr) {
                                    setItems((p) =>
                                      p.map((x, i) =>
                                        i === idx
                                          ? {
                                              ...x,
                                              product_id: pr.id,
                                              sku: pr.sku || pr.product_code || '',
                                              item_name: pr.name,
                                              description: [pr.brand, pr.model, pr.description].filter(Boolean).join(' ').trim(),
                                              unit: pr.unit || 'หน่วย',
                                              unit_price: String(pr.cost_price || 0)
                                            }
                                          : x
                                      )
                                    );
                                  }
                                }}
                                className="px-2 py-1 text-[11px] rounded-lg border border-violet-200 bg-violet-50 text-violet-700 cursor-pointer max-w-[120px]"
                              >
                                <option value="">+ คลังสินค้า</option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.product_code || p.sku}{p.sku && p.sku !== p.product_code ? ` (${p.sku})` : ''} - {p.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={it.description}
                              onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                              placeholder="รายละเอียดสินค้า / สเปก (ไม่บังคับ)"
                              className="flex-1 min-w-[160px] px-2.5 py-1 text-[11px] text-slate-600 rounded-lg border border-slate-200 bg-slate-50/40"
                            />
                            {it.product_id ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                ผูกคลังกลางแล้ว
                              </span>
                            ) : (
                              !isEdit &&
                              it.item_name.trim() && (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                    รายการใหม่
                                  </span>
                                  {form.auto_create_products && (
                                    <>
                                      <select
                                        value={it.item_type || 'product'}
                                        onChange={(e) =>
                                          setItems((p) => p.map((x, i) => (i === idx ? { ...x, item_type: e.target.value } : x)))
                                        }
                                        className="px-1.5 py-0.5 text-[10px] rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700"
                                      >
                                        <option value="product">สินค้า</option>
                                        <option value="service">บริการ</option>
                                      </select>
                                      <label className="inline-flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={it.auto_create_product !== false}
                                          onChange={(e) =>
                                            setItems((p) =>
                                              p.map((x, i) => (i === idx ? { ...x, auto_create_product: e.target.checked } : x))
                                            )
                                          }
                                        />
                                        เพิ่มเข้าคลัง
                                      </label>
                                    </>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            step="0.01"
                            value={it.qty}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))}
                            className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={it.unit}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))}
                            className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="number"
                            step="0.01"
                            value={it.unit_price}
                            onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, unit_price: e.target.value } : x)))}
                            className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300"
                          />
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold">฿{formatCurrency(lt)}</td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            disabled={items.length <= 1}
                            onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                            className="p-1 text-rose-500 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!isEdit && ['PO', 'EXP'].includes(docType) && (
              <div className="shrink-0 px-3 py-1.5 bg-indigo-50/50 border-t border-indigo-100 flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.auto_create_products}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        auto_create_products: e.target.checked,
                        auto_create_boq_bundle: e.target.checked ? prev.auto_create_boq_bundle : false
                      }))
                    }
                  />
                  สร้างรายการใหม่เข้าทะเบียนสินค้า / บริการ (ข้อมูลกลาง) อัตโนมัติเมื่อบันทึก
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-violet-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.auto_create_boq_bundle}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          auto_create_boq_bundle: e.target.checked,
                          auto_create_products: e.target.checked ? true : prev.auto_create_products
                        }))
                      }
                    />
                    รวมรายการในบิลเป็น "ชุด BOQ" ใหม่
                  </label>
                  {form.auto_create_boq_bundle && (
                    <input
                      type="text"
                      value={form.boq_bundle_name}
                      onChange={(e) => setForm((prev) => ({ ...prev, boq_bundle_name: e.target.value }))}
                      placeholder={form.subject ? `ชื่อชุด BOQ (ค่าเริ่มต้น: ${form.subject})` : 'ระบุชื่อชุด BOQ ใหม่...'}
                      className="w-60 px-2.5 py-1 text-xs rounded-lg border border-violet-300 bg-white"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Summary & WHT */}
          <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 text-xs">
            <div className="lg:col-span-6 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-1.5">
              {showWhtCard ? (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">แบบยื่น WHT</label>
                    <select
                      value={form.wht_form_type}
                      onChange={(e) => setForm({ ...form, wht_form_type: e.target.value })}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">เลือกอัตโนมัติ</option>
                      <option value="PND53">ภ.ง.ด. 53 (นิติบุคคล)</option>
                      <option value="PND3">ภ.ง.ด. 3 (บุคคลธรรมดา)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">หัก ณ ที่จ่าย (%)</label>
                    <select
                      value={form.wht_rate}
                      onChange={(e) => setForm({ ...form, wht_rate: e.target.value })}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="0">ไม่หัก (0%)</option>
                      <option value="1">1%</option>
                      <option value="2">2%</option>
                      <option value="3">3%</option>
                      <option value="5">5%</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">ประเภทเงินได้ (50 ทวิ)</label>
                    <input
                      type="text"
                      value={form.wht_income_type}
                      onChange={(e) => setForm({ ...form, wht_income_type: e.target.value })}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">หมายเหตุ / เงื่อนไขการสั่งซื้อ</label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder={docType === 'PR' ? 'ระบุเหตุผลการขอซื้อ / กำหนดวันที่ต้องการใช้งาน...' : 'ระบุสถานที่ส่งมอบ / เงื่อนไขเครดิต / การรับประกัน...'}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              )}

              {!isEdit && docType === 'EXP' && (
                <div className="flex flex-wrap gap-3 pt-0.5">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.mark_paid}
                      onChange={(e) => setForm({ ...form, mark_paid: e.target.checked })}
                    />
                    จ่ายเงินแล้วทันที (ออกเลข 50 ทวิถ้ามีหัก ณ ที่จ่าย)
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-violet-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.receive_stock}
                      onChange={(e) => setForm({ ...form, receive_stock: e.target.checked })}
                    />
                    รับสินค้าเข้าสต็อกอัตโนมัติ
                  </label>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700 flex items-center gap-1">
                  <Calculator className="w-3.5 h-3.5 text-indigo-600" />{' '}
                  {isBill ? 'สรุปยอดซื้อ & ภาษีซื้อ' : docType === 'WO' ? 'สรุปยอดสั่งจ้างเหมาช่วง' : 'สรุปยอดประมาณการ & ภาษี'}
                </span>
                <select
                  value={form.vat_mode}
                  onChange={(e) => setForm({ ...form, vat_mode: e.target.value })}
                  className="px-2 py-0.5 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="exclusive">ราคาไม่รวม VAT (+7%)</option>
                  <option value="inclusive">ราคารวม VAT 7%</option>
                  <option value="none">ไม่มี VAT</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">ก่อน VAT</span>
                  <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(totals.price_before_vat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{isBill ? 'ภาษีซื้อ (VAT)' : 'ภาษีมูลค่าเพิ่ม (VAT)'}</span>
                  <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(totals.vat_amount)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900">
                  <span>รวมทั้งสิ้น</span>
                  <span className="font-mono text-indigo-700 tabular-nums">฿{formatCurrency(totals.grand_total)}</span>
                </div>
                {(showWhtCard || Number(form.wht_rate) > 0) && (
                  <div className="flex justify-between text-amber-800">
                    <span>หัก ณ ที่จ่าย ({form.wht_rate}%)</span>
                    <span className="font-mono tabular-nums">-฿{formatCurrency(totals.wht_amount)}</span>
                  </div>
                )}
              </div>
              <div className="flex justify-between px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-bold text-emerald-900">
                <span>{isBill ? 'ยอดจ่ายสุทธิ (Net Payable)' : 'ยอดสุทธิโดยประมาณ'}</span>
                <span className="font-mono tabular-nums">฿{formatCurrency(totals.net_payable)}</span>
              </div>
            </div>
          </div>
          </div>

          <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex justify-between items-center gap-2">
            <button type="button" onClick={requestClose} className="btn-secondary">
              ยกเลิก
            </button>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-xs text-slate-600">
                {isBill ? 'จ่ายสุทธิ' : 'ยอดสุทธิ'} <strong className="font-mono tabular-nums text-emerald-700">฿{formatCurrency(totals.net_payable)}</strong>
              </span>
              <button type="submit" disabled={saving} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                {saving
                  ? 'กำลังบันทึก...'
                  : isEdit
                  ? 'บันทึกการแก้ไข'
                  : docType === 'PR'
                  ? 'บันทึกใบขอซื้อ (PR)'
                  : docType === 'PO'
                  ? 'บันทึกใบสั่งซื้อ (PO)'
                  : docType === 'WO'
                  ? 'บันทึกใบสั่งจ้าง (WO)'
                  : docType === 'EXP_CN'
                  ? 'บันทึกใบลดหนี้ซื้อ & ลงบัญชี'
                  : 'บันทึกค่าใช้จ่าย & ลงบัญชี'}
              </button>
            </div>
          </div>
        </form>
      </div>
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
