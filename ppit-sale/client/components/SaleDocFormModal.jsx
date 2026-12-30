import React, { useEffect, useMemo, useState } from 'react';
import ConfirmModal, { useUnsavedGuard, shouldMarkDirty } from '../../../client/src/components/ConfirmModal';
import {
  X,
  Plus,
  Trash2,
  TrendingUp,
  Eye,
  EyeOff,
  Package,
  FileSignature,
  Calculator,
  Save,
  CheckCircle2,
  Barcode,
  Repeat,
  CalendarRange,
  Sparkles,
  FileSpreadsheet,
  Copy,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PartnerPicker, { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import EditableSelect from '../../../client/src/components/EditableSelect';
import {
  BILLING_MODES,
  SALE_DOC_TYPES,
  addDaysToYmd,
  addMonthsToYmd,
  computeSaleTotals,
  generateRentalSchedules,
  isRentalBillingMode,
  numberToThaiBahtText,
  round2
} from '../utils/saleCalc';
import {
  fetchSaleEmployees,
  fetchCentralProducts,
  fetchSaleSettings,
  notifyCentralUpdate,
  subscribeCentralUpdate
} from '../../../client/src/utils/centralData';

function makeEmptyItem(chargeType = 'one_time', periodCount = '1') {
  return {
    product_id: null,
    sku: '',
    item_name: '',
    description: '',
    qty: '1',
    unit: chargeType === 'recurring' ? 'เดือน' : 'หน่วย',
    unit_price: '0',
    charge_type: chargeType,
    period_count: String(periodCount || '1'),
    discount_amount: '0',
    cost_unit: '0',
    is_vat_exempt: false
  };
}

export default function SaleDocFormModal({
  doc = null,
  draft = null,
  defaultDocType = 'QT',
  currentUser,
  onClose,
  onSaved,
  notify
}) {
  const canViewCost = hasPerm(currentUser, 'view_cost_margin');
  const isEdit = Boolean(doc?.id);
  const isPartiallyOrFullyPaid = isEdit && Number(doc?.paid_amount || 0) > 0;
  const docType = doc?.doc_type || draft?.doc_type || defaultDocType || 'QT';
  const typeMeta = SALE_DOC_TYPES[docType] || SALE_DOC_TYPES.QT;
  const isBillingNote = docType === 'BL';
  const isCreditOrDebitNote = ['CN', 'DN'].includes(docType);
  const isReceipt = docType === 'RC';
  const isPullSupported = !isEdit && ['SO', 'IV', 'TX', 'RC'].includes(docType);
  const allowBoqCost = ['QT', 'SO'].includes(docType);
  const hideCreditDue = isReceipt || isCreditOrDebitNote;
  const hideWarehouseTools = isBillingNote || isCreditOrDebitNote || isReceipt;
  const showItemSku = !isReceipt && !isCreditOrDebitNote;
  const showTermsPreset = ['QT', 'SO'].includes(docType);
  const dueDateLabel = docType === 'QT' ? 'ยืนราคาถึง' : docType === 'BL' ? 'วันนัดชำระ' : 'ครบกำหนด';
  const itemNamePlaceholder = isReceipt
    ? 'รายละเอียดรายการที่รับชำระเงิน...'
    : docType === 'CN'
    ? 'รายการสินค้า/บริการที่ลดหนี้...'
    : docType === 'DN'
    ? 'รายการสินค้า/บริการที่เพิ่มหนี้...'
    : 'พิมพ์ชื่อ / รหัส / ยี่ห้อ เพื่อค้นหาอัตโนมัติ หรือกดเลือกคลัง...';
  const preparerLabel = ['QT', 'SO'].includes(docType)
    ? 'พนักงานขาย / ผู้จัดทำ'
    : isBillingNote
    ? 'ผู้วางบิล / ผู้จัดทำ'
    : isReceipt
    ? 'ผู้รับเงิน / ผู้จัดทำ'
    : 'ผู้ออกเอกสาร / ผู้จัดทำ';
  const approverLabel = ['QT', 'SO'].includes(docType)
    ? 'ผู้มีอำนาจลงนามอนุมัติ'
    : isReceipt
    ? 'ผู้ตรวจสอบ / ผู้มีอำนาจลงนาม'
    : 'ผู้มีอำนาจลงนาม';
  const termsPlaceholder =
    docType === 'QT'
      ? 'เงื่อนไขการชำระเงิน / ยืนราคา / การรับประกัน...'
      : docType === 'SO'
      ? 'เงื่อนไขการส่งมอบ / การชำระเงิน / การรับประกัน...'
      : isBillingNote
      ? 'เงื่อนไขการวางบิล / ช่องทางนัดรับเช็คหรือโอนเงิน...'
      : 'เงื่อนไขการชำระเงิน / ช่องทางโอนเงิน...';
  const internalNotesLabel = ['QT', 'SO'].includes(docType)
    ? 'บันทึกภายใน (ไม่พิมพ์ส่งลูกค้า)'
    : 'หมายเหตุภายใน (ไม่พิมพ์ส่งลูกค้า)';
  const internalNotesPlaceholder = ['QT', 'SO'].includes(docType)
    ? 'โน้ตต้นทุน ซัพพลายเออร์ หรือทีมขาย...'
    : 'บันทึกช่วยจำภายในสำหรับฝ่ายบัญชี / การเงิน...';
  const summaryTitle = isBillingNote
    ? 'สรุปยอดวางบิล (อ้างอิงจากใบแจ้งหนี้)'
    : docType === 'CN'
    ? 'สรุปยอดลดหนี้ & ภาษีมูลค่าเพิ่ม'
    : docType === 'DN'
    ? 'สรุปยอดเพิ่มหนี้ & ภาษีมูลค่าเพิ่ม'
    : isReceipt
    ? 'สรุปยอดรับชำระเงิน'
    : ['QT', 'SO'].includes(docType)
    ? 'สรุปยอดเสนอราคา ภาษี และรายการหัก'
    : 'สรุปยอดเรียกเก็บ ภาษี และรายการหัก';
  const netSummaryLabel =
    docType === 'CN'
      ? 'ยอดลดหนี้สุทธิ'
      : docType === 'DN'
      ? 'ยอดเพิ่มหนี้สุทธิ'
      : isReceipt
      ? 'ยอดรับเงินสุทธิ'
      : isBillingNote
      ? 'ยอดวางบิลสุทธิ (Net Receivable)'
      : 'ยอดรับชำระสุทธิ (Net Receivable)';

  const [products, setProducts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [installments, setInstallments] = useState([]);
  const [priceTier, setPriceTier] = useState('sale_price'); // 'sale_price' | 'gov_price' | 'wholesale_price'
  const [showCostMode, setShowCostMode] = useState(allowBoqCost && docType === 'QT' && canViewCost);
  const [blMode, setBlMode] = useState(isBillingNote && !isEdit ? 'invoices' : 'manual');
  const [allUnpaidInvoices, setAllUnpaidInvoices] = useState([]);
  const [loadingUnpaid, setLoadingUnpaid] = useState(false);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState([]);
  const [refInvoices, setRefInvoices] = useState([]);
  const [refUpstreamDocs, setRefUpstreamDocs] = useState([]);
  const [productPickerRow, setProductPickerRow] = useState(null);
  const [productSearch, setProductSearch] = useState('');
  const [productHighlightIdx, setProductHighlightIdx] = useState(0);
  const [productCategoryFilter, setProductCategoryFilter] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [aiDraftOpen, setAiDraftOpen] = useState(false);
  const [aiDraftText, setAiDraftText] = useState('');
  const [aiDraftBusy, setAiDraftBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState(() => {
    const src = doc || draft || {};
    const dDate = src.doc_date || today;
    const cDays = src.credit_days ?? (docType === 'RC' ? 0 : 30);
    return {
      doc_number: src.doc_number || '',
      doc_date: dDate,
      credit_days: String(cDays),
      due_date: src.due_date || addDaysToYmd(dDate, cDays),
      status: src.status || typeMeta.defaultStatus,
      partner_id: src.partner_id ? String(src.partner_id) : '',
      sale_partner_id: src.sale_partner_id ? String(src.sale_partner_id) : '',
      customer_name: src.customer_name || '',
      customer_tax_id: src.customer_tax_id || '',
      customer_branch: src.customer_branch || 'สำนักงานใหญ่',
      customer_address: src.customer_address || '',
      customer_contact: src.customer_contact || '',
      customer_phone: src.customer_phone || '',
      customer_email: src.customer_email || '',
      contract_id: src.contract_id ? String(src.contract_id) : '',
      installment_id: src.installment_id ? String(src.installment_id) : '',
      source_doc_id: src.source_doc_id ? String(src.source_doc_id) : '',
      reference_no: src.reference_no || '',
      subject: src.subject || '',
      vat_mode: src.vat_mode || 'exclusive',
      vat_rate: String(src.vat_rate ?? 7),
      discount_type: src.discount_type || 'amount',
      discount_value: String(src.discount_value ?? 0),
      wht_rate: String(src.wht_rate ?? 0),
      billing_mode: src.billing_mode || 'standard',
      contract_months: String(src.contract_months ?? 12),
      billing_cycle: src.billing_cycle || 'monthly',
      rental_start_date: src.rental_start_date || dDate,
      rental_end_date: src.rental_end_date || addMonthsToYmd(src.rental_start_date || dDate, Number(src.contract_months ?? 12) || 12),
      retention_rate: String(src.retention_rate ?? 0),
      retention_amount: String(src.retention_amount ?? 0),
      penalty_amount: String(src.penalty_amount ?? 0),
      salesperson_id: src.salesperson_id ? String(src.salesperson_id) : '',
      approver_id: src.approver_id ? String(src.approver_id) : '',
      terms_text: src.terms_text || '',
      notes: src.notes || '',
      internal_notes: src.internal_notes || '',
      reason_text: src.reason_text || ''
    };
  });

  const [items, setItems] = useState(() => {
    const srcItems = doc?.items || draft?.items;
    if (Array.isArray(srcItems) && srcItems.length > 0) {
      return srcItems.map((it) => ({
        product_id: it.product_id || null,
        sku: it.sku || '',
        item_name: it.item_name || '',
        description: it.description || '',
        qty: String(it.qty ?? 1),
        unit: it.unit || 'หน่วย',
        unit_price: String(it.unit_price ?? 0),
        charge_type: it.charge_type || 'one_time',
        period_count: String(it.period_count ?? (doc?.contract_months || 1)),
        discount_amount: String(it.discount_amount ?? 0),
        cost_unit: String(it.cost_unit ?? 0),
        is_vat_exempt: Boolean(it.is_vat_exempt)
      }));
    }
    return [isBillingNote ? { ...makeEmptyItem(), unit: 'บิล' } : makeEmptyItem()];
  });

  const showLineDiscount = (!isReceipt && !isCreditOrDebitNote) || items.some((it) => Number(it.discount_amount) > 0);
  const showBillDiscount = (!isReceipt && !isCreditOrDebitNote) || Number(form.discount_value) > 0;
  const showTermsSection = ['QT', 'SO', 'IV', 'TX', 'BL'].includes(docType) || Boolean(form.terms_text?.trim());
  const showWht = !isCreditOrDebitNote || Number(form.wht_rate) > 0;
  const showRetentionPenalty =
    ['QT', 'SO', 'IV', 'TX'].includes(docType) || Number(form.retention_rate) > 0 || Number(form.penalty_amount) > 0;

  const [schedules, setSchedules] = useState(() => {
    const srcSchedules = doc?.schedules || draft?.schedules;
    if (Array.isArray(srcSchedules) && srcSchedules.length > 0) {
      return srcSchedules.map((sc, idx) => ({
        id: sc.id || null,
        seq_no: sc.seq_no || idx + 1,
        title: sc.title || `งวดที่ ${idx + 1}`,
        due_date: sc.due_date || '',
        percent: String(sc.percent ?? 0),
        amount: String(sc.amount ?? 0),
        wht_rate: String(sc.wht_rate ?? 0),
        status: sc.status || 'pending',
        billed_doc_number: sc.billed_doc_number || ''
      }));
    }
    return [];
  });

  const [rentalPriceMode, setRentalPriceMode] = useState(doc?.id ? 'monthly' : 'divide_months');
  const isRentalMode = isRentalBillingMode(form.billing_mode);

  // Load master lists + next doc number + default terms
  useEffect(() => {
    let active = true;
    const loadMaster = (force = false) => {
      fetchCentralProducts({ activeOnly: true, force }).then((list) => active && setProducts(list)).catch(() => {});
      fetchSaleEmployees({ activeOnly: true, force }).then((list) => active && setEmployees(list)).catch(() => {});
      fetchSaleSettings({ force })
        .then((s) => {
          if (!active || isEdit) return;
          setForm((prev) => {
            if (prev.terms_text) return prev;
            const defTerms = docType === 'QT' ? s.sale_default_qt_terms : ['BL', 'IV', 'TX'].includes(docType) ? s.sale_default_iv_terms : '';
            return defTerms ? { ...prev, terms_text: defTerms } : prev;
          });
        })
        .catch(() => {});
    };
    loadMaster(false);
    apiRequest('/api/sale/contract-references')
      .then((res) => active && setContracts(res.data || []))
      .catch(() => {});

    if (!isEdit && !form.doc_number) {
      apiRequest(`/api/sale/next-number?doc_type=${docType}&doc_date=${form.doc_date}`)
        .then((res) => active && res.doc_number && setForm((p) => ({ ...p, doc_number: p.doc_number || res.doc_number })))
        .catch(() => {});
    }

    const unsub = subscribeCentralUpdate(['PRODUCTS', 'EMPLOYEES', 'SETTINGS'], () => loadMaster(true));
    return () => {
      active = false;
      unsub();
    };
  }, [isEdit, docType]);

  // Load reference IV/TX invoices when creating CN/DN
  useEffect(() => {
    if (!isCreditOrDebitNote || isEdit) return undefined;
    let active = true;
    apiRequest('/api/sale/documents?limit=250')
      .then((res) => {
        if (!active) return;
        const docs = (res?.data || []).filter(
          (d) => ['IV', 'TX'].includes(d.doc_type) && d.status !== 'ร่าง' && d.status !== 'ยกเลิก'
        );
        const txSourceIds = new Set(
          docs
            .filter((d) => d.doc_type === 'TX' && Number(d.source_doc_id) > 0)
            .map((d) => Number(d.source_doc_id))
        );
        const list = docs
          .filter(
            (d) =>
              d.doc_type === 'TX' ||
              (!d.collection_tx_id &&
                !txSourceIds.has(Number(d.id)) &&
                d.status !== 'ออกใบกำกับภาษีแล้ว')
          )
          .sort((a, b) => {
            if (a.doc_type !== b.doc_type) return a.doc_type === 'TX' ? -1 : 1;
            return Number(b.id) - Number(a.id);
          });
        setRefInvoices(list);
      })
      .catch(() => {
        if (active) setRefInvoices([]);
      });
    return () => {
      active = false;
    };
  }, [isCreditOrDebitNote, isEdit]);

  // Load eligible upstream documents when creating SO / IV / TX / RC
  useEffect(() => {
    if (!isPullSupported) return undefined;
    let active = true;
    const PULL_ALLOWED = {
      SO: ['QT'],
      IV: ['SO', 'QT'],
      TX: ['IV', 'SO', 'QT'],
      RC: ['TX', 'IV', 'BL']
    };
    const allowed = new Set(PULL_ALLOWED[docType] || []);
    apiRequest('/api/sale/documents?limit=250')
      .then((res) => {
        if (!active) return;
        const docs = res?.data || [];
        const txSourceIds = new Set(
          docs.filter((d) => d.doc_type === 'TX' && d.status !== 'ยกเลิก' && Number(d.source_doc_id) > 0).map((d) => Number(d.source_doc_id))
        );
        const soSourceIds = new Set(
          docs.filter((d) => d.doc_type === 'SO' && d.status !== 'ยกเลิก' && Number(d.source_doc_id) > 0).map((d) => Number(d.source_doc_id))
        );
        const billedRootIds = new Set(
          docs
            .filter((d) => ['BL', 'IV', 'TX', 'RC'].includes(d.doc_type) && d.status !== 'ยกเลิก' && Number(d.source_doc_id) > 0)
            .map((d) => Number(d.source_doc_id))
        );
        const list = docs
          .filter((d) => {
            if (!allowed.has(d.doc_type)) return false;
            if (['ร่าง', 'ยกเลิก'].includes(d.status)) return false;
            if (d.doc_type === 'QT' && d.approval_status !== 'approved' && d.status !== 'อนุมัติแล้ว') return false;
            if (docType === 'SO') {
              return !soSourceIds.has(Number(d.id)) && d.status !== 'แปลงเอกสารแล้ว';
            }
            if (['IV', 'TX'].includes(docType) && ['QT', 'SO'].includes(d.doc_type)) {
              if (d.status === 'แปลงเอกสารแล้ว' || billedRootIds.has(Number(d.id))) return false;
              if (d.doc_type === 'QT' && soSourceIds.has(Number(d.id))) return false;
              return true;
            }
            if (docType === 'TX' && d.doc_type === 'IV') {
              return !txSourceIds.has(Number(d.id)) && d.status !== 'ออกใบกำกับภาษีแล้ว' && Number(d.balance_due || 0) > 0.009;
            }
            if (docType === 'RC') {
              if (Number(d.balance_due || 0) <= 0.009) return false;
              if (d.doc_type === 'IV' && (txSourceIds.has(Number(d.id)) || d.status === 'ออกใบกำกับภาษีแล้ว')) return false;
              if (d.doc_type === 'BL' && (d.internal_notes === '[CONSOLIDATED_BL]' || d.status === 'ออกใบแจ้งหนี้แล้ว')) return false;
              return true;
            }
            return true;
          })
          .sort((a, b) => Number(b.id) - Number(a.id));
        setRefUpstreamDocs(list);
      })
      .catch(() => {
        if (active) setRefUpstreamDocs([]);
      });
    return () => {
      active = false;
    };
  }, [isPullSupported, docType]);

  async function handlePickUpstreamDoc(upstreamId) {
    if (!upstreamId) {
      setForm((prev) => ({ ...prev, source_doc_id: '' }));
      return;
    }
    try {
      const res = await apiRequest(`/api/sale/documents/${upstreamId}`);
      const src = res?.data;
      if (!src) return;
      setForm((prev) => ({
        ...prev,
        source_doc_id: String(src.id),
        reference_no: src.doc_number || prev.reference_no,
        partner_id: src.partner_id ? String(src.partner_id) : prev.partner_id,
        sale_partner_id: src.sale_partner_id ? String(src.sale_partner_id) : prev.sale_partner_id,
        customer_name: src.customer_name || prev.customer_name,
        customer_tax_id: src.customer_tax_id || prev.customer_tax_id,
        customer_branch: src.customer_branch || prev.customer_branch,
        customer_address: src.customer_address || prev.customer_address,
        customer_contact: src.customer_contact || prev.customer_contact,
        customer_phone: src.customer_phone || prev.customer_phone,
        customer_email: src.customer_email || prev.customer_email,
        contract_id: src.contract_id ? String(src.contract_id) : prev.contract_id,
        installment_id: src.installment_id ? String(src.installment_id) : prev.installment_id,
        project_id: src.project_id ? String(src.project_id) : prev.project_id,
        sales_order_id:
          src.doc_type === 'SO' ? String(src.id) : src.sales_order_id ? String(src.sales_order_id) : prev.sales_order_id,
        vat_mode: src.vat_mode || prev.vat_mode,
        vat_rate: String(src.vat_rate ?? prev.vat_rate),
        discount_type: src.discount_type || prev.discount_type,
        discount_value: String(src.discount_value ?? prev.discount_value),
        wht_rate: String(src.wht_rate ?? prev.wht_rate),
        retention_rate: String(src.retention_rate ?? prev.retention_rate),
        billing_mode: src.billing_mode || prev.billing_mode,
        contract_months: String(src.contract_months ?? prev.contract_months),
        billing_cycle: src.billing_cycle || prev.billing_cycle,
        rental_start_date: src.rental_start_date || prev.rental_start_date,
        rental_end_date: src.rental_end_date || prev.rental_end_date,
        salesperson_id: src.salesperson_id ? String(src.salesperson_id) : prev.salesperson_id,
        subject: src.subject || prev.subject,
        terms_text: src.terms_text || prev.terms_text,
        notes: src.notes || prev.notes
      }));
      if (docType === 'RC' && Number(src.paid_amount || 0) > 0 && Number(src.balance_due || 0) > 0) {
        setItems([
          {
            product_id: null,
            sku: '',
            item_name: `รับชำระยอดค้างอ้างอิง ${src.doc_number}`,
            description: src.subject || '',
            qty: '1',
            unit: 'งวด',
            unit_price: String(src.balance_due),
            charge_type: 'one_time',
            period_count: '1',
            discount_amount: '0',
            cost_unit: '0',
            is_vat_exempt: true
          }
        ]);
      } else if (Array.isArray(src.items) && src.items.length > 0) {
        setItems(
          src.items.map((it) => ({
            product_id: it.product_id || null,
            sku: it.sku || '',
            item_name: it.item_name || '',
            description: it.description || '',
            qty: String(it.qty ?? 1),
            unit: it.unit || 'หน่วย',
            unit_price: String(it.unit_price ?? 0),
            charge_type: it.charge_type || 'one_time',
            period_count: String(it.period_count ?? 1),
            discount_amount: String(it.discount_amount ?? 0),
            cost_unit: String(it.cost_unit ?? 0),
            is_vat_exempt: Boolean(it.is_vat_exempt)
          }))
        );
      }
      if (docType === 'SO' && Array.isArray(src.schedules) && src.schedules.length > 0) {
        setSchedules(
          src.schedules.map((sc, idx) => ({
            id: null,
            seq_no: sc.seq_no || idx + 1,
            title: sc.title || `งวดที่ ${idx + 1}`,
            due_date: sc.due_date || '',
            percent: String(sc.percent ?? 0),
            amount: String(sc.amount ?? 0),
            wht_rate: String(sc.wht_rate ?? 0),
            status: 'pending',
            billed_doc_number: ''
          }))
        );
      }
      notify?.(`ดึงข้อมูลอ้างอิงจาก ${src.doc_number} เรียบร้อย`);
    } catch (err) {
      notify?.(err.message || 'ไม่สามารถดึงข้อมูลเอกสารต้นทางได้', 'error');
    }
  }

  async function handlePickRefInvoice(invId) {
    if (!invId) {
      setForm((prev) => ({ ...prev, source_doc_id: '' }));
      return;
    }
    try {
      const res = await apiRequest(`/api/sale/documents/${invId}`);
      const inv = res?.data;
      if (!inv) return;
      setForm((prev) => ({
        ...prev,
        source_doc_id: String(inv.id),
        reference_no: inv.doc_number || prev.reference_no,
        sale_partner_id: inv.sale_partner_id ? String(inv.sale_partner_id) : prev.sale_partner_id,
        customer_name: inv.customer_name || prev.customer_name,
        customer_tax_id: inv.customer_tax_id || prev.customer_tax_id,
        customer_branch: inv.customer_branch || prev.customer_branch,
        customer_address: inv.customer_address || prev.customer_address,
        customer_contact: inv.customer_contact || prev.customer_contact,
        customer_phone: inv.customer_phone || prev.customer_phone,
        customer_email: inv.customer_email || prev.customer_email,
        contract_id: inv.contract_id ? String(inv.contract_id) : prev.contract_id,
        vat_mode: inv.vat_mode || prev.vat_mode,
        vat_rate: String(inv.vat_rate ?? prev.vat_rate),
        subject: prev.subject || `${docType === 'CN' ? 'ลดหนี้อ้างอิง' : 'เพิ่มหนี้อ้างอิง'} ${inv.doc_number}`
      }));
      if (Array.isArray(inv.items) && inv.items.length > 0) {
        setItems(
          inv.items.map((it) => ({
            product_id: it.product_id || null,
            sku: it.sku || '',
            item_name: it.item_name || '',
            description: it.description || '',
            qty: String(it.qty ?? 1),
            unit: it.unit || 'หน่วย',
            unit_price: String(it.unit_price ?? 0),
            charge_type: 'one_time',
            period_count: '1',
            discount_amount: String(it.discount_amount ?? 0),
            cost_unit: '0',
            is_vat_exempt: Boolean(it.is_vat_exempt)
          }))
        );
      }
      notify?.(`ดึงข้อมูลอ้างอิงจาก ${inv.doc_number} เรียบร้อย (กรุณาปรับจำนวน/ยอดเงินตามจริง)`);
    } catch (err) {
      notify?.(err.message || 'ไม่สามารถดึงข้อมูลใบกำกับภาษีเดิมได้', 'error');
    }
  }

  // Load unpaid IV/TX invoices when creating a Billing Note (BL)
  useEffect(() => {
    if (!isBillingNote || isEdit) return undefined;
    let active = true;
    setLoadingUnpaid(true);
    apiRequest('/api/sale/documents?limit=250')
      .then((res) => {
        if (!active) return;
        const unpaid = (res?.data || []).filter(
          (d) =>
            ['IV', 'TX'].includes(d.doc_type) &&
            d.status !== 'ร่าง' &&
            d.status !== 'ยกเลิก' &&
            !Number(d.bl_count) &&
            Number(d.balance_due) > 0.009
        );
        setAllUnpaidInvoices(unpaid);
      })
      .catch(() => {
        if (active) setAllUnpaidInvoices([]);
      })
      .finally(() => {
        if (active) setLoadingUnpaid(false);
      });
    return () => {
      active = false;
    };
  }, [isBillingNote, isEdit]);

  // Load full doc if opened with summary row lacking items
  useEffect(() => {
    if (!doc?.id || Array.isArray(doc.items)) return undefined;
    let active = true;
    apiRequest(`/api/sale/documents/${doc.id}`)
      .then((res) => {
        if (!active || !res?.data) return;
        const d = res.data;
        if (Array.isArray(d.items) && d.items.length > 0) {
          setItems(
            d.items.map((it) => ({
              product_id: it.product_id || null,
              sku: it.sku || '',
              item_name: it.item_name || '',
              description: it.description || '',
              qty: String(it.qty ?? 1),
              unit: it.unit || 'หน่วย',
              unit_price: String(it.unit_price ?? 0),
              discount_amount: String(it.discount_amount ?? 0),
              cost_unit: String(it.cost_unit ?? 0),
              is_vat_exempt: Boolean(it.is_vat_exempt)
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [doc?.id]);

  // Load contract installments when contract_id changes
  useEffect(() => {
    if (!form.contract_id) {
      setInstallments([]);
      return undefined;
    }
    let active = true;
    apiRequest(`/api/sale/contract-references/${form.contract_id}/installments`)
      .then((res) => {
        if (!active) return;
        setInstallments(res.installments || res.data?.installments || []);
      })
      .catch(() => {
        if (active) setInstallments([]);
      });
    return () => {
      active = false;
    };
  }, [form.contract_id]);

  // If draft came with sale_partner_id but empty address/tax_id, hydrate from PPIT Sale partner API
  useEffect(() => {
    const pid = form.sale_partner_id;
    if (isEdit || !pid || (form.customer_address && form.customer_tax_id)) return undefined;
    let active = true;
    apiRequest(`/api/sale/partners/${pid}`)
      .then((res) => {
        const p = res?.data || res?.partner;
        if (!active || !p) return;
        const addr = buildPartnerFullAddress(p, false);
        setForm((prev) => ({
          ...prev,
          customer_name: prev.customer_name || p.name || '',
          customer_tax_id: prev.customer_tax_id || p.tax_id || '',
          customer_branch: prev.customer_branch || p.branch_code || 'สำนักงานใหญ่',
          customer_address: prev.customer_address || addr,
          customer_contact: prev.customer_contact || p.contact_name || '',
          customer_phone: prev.customer_phone || p.contact_phone || p.phone || '',
          customer_email: prev.customer_email || p.contact_email || p.email || ''
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isEdit, form.partner_id]);

  const totals = useMemo(() => computeSaleTotals(form, items), [form, items]);

  function sameBlCustomer(a, b) {
    if (!a || !b) return false;
    if (a.sale_partner_id && b.sale_partner_id) {
      return String(a.sale_partner_id) === String(b.sale_partner_id);
    }
    const taxA = String(a.customer_tax_id || '').trim();
    const taxB = String(b.customer_tax_id || '').trim();
    if (taxA && taxB) return taxA === taxB;
    const nameA = String(a.customer_name || '').trim().toLowerCase();
    const nameB = String(b.customer_name || '').trim().toLowerCase();
    return Boolean(nameA && nameB && nameA === nameB);
  }

  const customerUnpaidInvoices = useMemo(() => {
    if (!isBillingNote) return [];
    const hasCustomerFilter = Boolean(
      form.sale_partner_id || String(form.customer_tax_id || '').trim() || String(form.customer_name || '').trim()
    );
    if (!hasCustomerFilter) return allUnpaidInvoices;
    return allUnpaidInvoices.filter((inv) => sameBlCustomer(inv, form));
  }, [isBillingNote, allUnpaidInvoices, form.sale_partner_id, form.customer_tax_id, form.customer_name]);

  const blSelectedDocs = useMemo(
    () => allUnpaidInvoices.filter((inv) => selectedInvoiceIds.includes(inv.id)),
    [allUnpaidInvoices, selectedInvoiceIds]
  );

  const blInvoiceTotals = useMemo(() => {
    const sum = (key) =>
      Math.round(blSelectedDocs.reduce((s, d) => s + Number(d[key] || 0), 0) * 100) / 100;
    const priceBeforeVat = sum('price_before_vat');
    const vatAmount = sum('vat_amount');
    const grandTotal = sum('grand_total');
    const whtAmount = sum('wht_amount');
    const retentionAmount = sum('retention_amount');
    const penaltyAmount = sum('penalty_amount');
    const balanceDue = sum('balance_due');
    return {
      subtotal: priceBeforeVat,
      discount_amount: 0,
      price_before_vat: priceBeforeVat,
      vat_rate: blSelectedDocs[0]?.vat_rate ?? 7,
      vat_amount: vatAmount,
      grand_total: grandTotal,
      wht_amount: whtAmount,
      retention_amount: retentionAmount,
      penalty_amount: penaltyAmount,
      net_receivable: balanceDue,
      total_cost: 0,
      gross_profit: 0,
      margin_percent: 0
    };
  }, [blSelectedDocs]);

  const displayTotals = isBillingNote && !isEdit && blMode === 'invoices' ? blInvoiceTotals : totals;

  function toggleBlInvoice(inv) {
    const alreadySelected = selectedInvoiceIds.includes(inv.id);
    if (alreadySelected) {
      setSelectedInvoiceIds((prev) => prev.filter((id) => id !== inv.id));
      return;
    }
    if (blSelectedDocs.length > 0 && !sameBlCustomer(blSelectedDocs[0], inv)) {
      notify?.('กรุณาเลือกใบแจ้งหนี้ของลูกค้ารายเดียวกันเพื่อรวมวางบิล', 'error');
      return;
    }
    if (!form.customer_name.trim()) {
      const cDays = Number(inv.credit_days ?? 30);
      setForm((prev) => ({
        ...prev,
        sale_partner_id: inv.sale_partner_id ? String(inv.sale_partner_id) : '',
        customer_name: inv.customer_name || '',
        customer_tax_id: inv.customer_tax_id || '',
        customer_branch: inv.customer_branch || 'สำนักงานใหญ่',
        customer_address: inv.customer_address || '',
        customer_contact: inv.customer_contact || '',
        customer_phone: inv.customer_phone || '',
        customer_email: inv.customer_email || '',
        credit_days: String(cDays),
        due_date: addDaysToYmd(prev.doc_date, cDays)
      }));
    }
    setSelectedInvoiceIds((prev) => [...prev, inv.id]);
  }

  const productCategories = useMemo(() => {
    const cats = new Set();
    for (const p of products) {
      if (p.category) cats.add(p.category);
    }
    return [...cats].sort((a, b) => a.localeCompare(b, 'th'));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const tokens = productSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return products
      .filter((p) => {
        if (productCategoryFilter && p.category !== productCategoryFilter) return false;
        if (tokens.length === 0) return true;
        const hay = [p.product_code, p.sku, p.barcode, p.name, p.description, p.brand, p.model, p.category]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return tokens.every((tk) => hay.includes(tk));
      })
      .slice(0, 30);
  }, [products, productSearch, productCategoryFilter]);

  function handleProductKeyDown(e, idx, isSkuField = false) {
    if (e.key === 'Escape') {
      if (productPickerRow === idx) {
        e.preventDefault();
        setProductPickerRow(null);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (productPickerRow !== idx) {
        setProductPickerRow(idx);
        setProductHighlightIdx(0);
      } else if (filteredProducts.length > 0) {
        setProductHighlightIdx((prev) => (prev + 1) % filteredProducts.length);
      }
      return;
    }
    if (e.key === 'ArrowUp' && productPickerRow === idx && filteredProducts.length > 0) {
      e.preventDefault();
      setProductHighlightIdx((prev) => (prev - 1 + filteredProducts.length) % filteredProducts.length);
      return;
    }
    if (e.key === 'Enter' && productPickerRow === idx) {
      if (isSkuField) {
        const code = String(items[idx]?.sku || '').trim().toLowerCase();
        const exact = products.find(
          (p) =>
            String(p.sku || '').toLowerCase() === code ||
            String(p.product_code || '').toLowerCase() === code ||
            String(p.barcode || '').toLowerCase() === code
        );
        if (exact) {
          e.preventDefault();
          pickProductForRow(idx, exact);
          return;
        }
      }
      const chosen = filteredProducts[productHighlightIdx] || filteredProducts[0];
      if (chosen) {
        e.preventDefault();
        pickProductForRow(idx, chosen);
      }
    }
  }

  function handleSelectPartner(p) {
    if (!p) {
      setForm((prev) => ({ ...prev, partner_id: '', sale_partner_id: '' }));
      return;
    }
    if (p.sector === 'government') {
      setPriceTier('gov_price');
    } else {
      setPriceTier('sale_price');
    }
    const addr = buildPartnerFullAddress(p, false);
    const cDays = Number(p.credit_term_days ?? 30);
    setForm((prev) => ({
      ...prev,
      partner_id: '',
      sale_partner_id: String(p.id),
      customer_name: p.name || prev.customer_name,
      customer_tax_id: p.tax_id || '',
      customer_branch: p.branch_code || 'สำนักงานใหญ่',
      customer_address: addr || prev.customer_address,
      customer_contact: p.contact_name || '',
      customer_phone: p.contact_phone || p.phone || '',
      customer_email: p.contact_email || p.email || '',
      credit_days: String(cDays),
      due_date: addDaysToYmd(prev.doc_date, cDays)
    }));
    if (isBillingNote) {
      setSelectedInvoiceIds((prevIds) =>
        prevIds.filter((id) => {
          const inv = allUnpaidInvoices.find((x) => x.id === id);
          return (
            inv &&
            sameBlCustomer(inv, {
              sale_partner_id: String(p.id),
              customer_tax_id: p.tax_id || '',
              customer_name: p.name || ''
            })
          );
        })
      );
    }
  }

  function handlePickContract(cid) {
    const c = contracts.find((x) => String(x.id) === String(cid));
    setForm((prev) => ({
      ...prev,
      contract_id: cid,
      installment_id: '',
      reference_no: c ? c.contract_no : prev.reference_no,
      subject: prev.subject || (c ? c.title || `งานตามสัญญาเลขที่ ${c.contract_no}` : ''),
      partner_id: !prev.partner_id && c?.partner_id ? String(c.partner_id) : prev.partner_id,
      customer_name: !prev.customer_name && c?.agency ? c.agency : prev.customer_name
    }));
  }

  function handlePickInstallment(instId) {
    const inst = installments.find((x) => String(x.id) === String(instId));
    setForm((prev) => ({ ...prev, installment_id: instId }));
    if (inst && Number(inst.amount) > 0 && items.length === 1 && !items[0].item_name.trim()) {
      const amt = Number(inst.amount);
      const exVat = form.vat_mode === 'exclusive' ? Math.round((amt / 1.07) * 100) / 100 : amt;
      setItems([
        {
          ...makeEmptyItem(),
          item_name: `${inst.title || `งวดที่ ${inst.installment_no}`}`,
          description: form.reference_no ? `ตามสัญญาเลขที่ ${form.reference_no}` : '',
          qty: '1',
          unit: 'งวด',
          unit_price: String(exVat)
        }
      ]);
    }
  }

  function updateItem(idx, patch) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function resolveProductTierPrice(product) {
    if (priceTier === 'gov_price' && Number(product.gov_price) > 0) return Number(product.gov_price);
    if (priceTier === 'wholesale_price' && Number(product.wholesale_price) > 0) return Number(product.wholesale_price);
    return Number(product.sale_price ?? 0);
  }

  function pickProductForRow(idx, product) {
    const rawPrice = resolveProductTierPrice(product);
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const isRec = isRentalMode && it.charge_type !== 'one_time';
        const months = isRec ? Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1) : 1;
        const useDivide = isRec && rentalPriceMode === 'divide_months';
        return {
          ...it,
          product_id: product.id,
          sku: product.sku || product.product_code || '',
          item_name: product.name || '',
          description: [product.brand, product.model, product.description].filter(Boolean).join(' ').trim(),
          unit: product.unit || 'หน่วย',
          _total_price: useDivide ? String(rawPrice) : '',
          unit_price: useDivide ? String(Number((rawPrice / months).toFixed(6))) : String(rawPrice),
          cost_unit: canViewCost ? String(product.cost_price ?? 0) : it.cost_unit,
          is_vat_exempt: product.vat_mode === 'exempt'
        };
      })
    );
    if (Number(product.default_wht_rate) > 0 && Number(form.wht_rate) === 0) {
      setForm((prev) => ({ ...prev, wht_rate: String(product.default_wht_rate) }));
    }
    setProductPickerRow(null);
    setProductSearch('');
  }

  async function explodeBundleAtRow(idx, bundleProduct) {
    try {
      const res = await apiRequest(`/api/products/${bundleProduct.id}/detail`);
      const children = res?.data?.bundle_items || [];
      if (children.length === 0) {
        pickProductForRow(idx, bundleProduct);
        return;
      }
      const mapped = children.map((ch) => {
        const tierPrice =
          priceTier === 'gov_price' && Number(ch.child_gov) > 0
            ? ch.child_gov
            : Number(ch.child_sale ?? 0);
        return {
          product_id: ch.child_product_id,
          sku: ch.child_sku || ch.child_product_code || '',
          item_name: ch.child_name || '',
          description: ch.child_description || ch.notes || `จากชุด ${bundleProduct.product_code || bundleProduct.sku}`,
          qty: String(ch.qty ?? 1),
          unit: ch.child_unit || 'หน่วย',
          unit_price: String(tierPrice),
          discount_amount: '0',
          cost_unit: canViewCost ? String(ch.child_cost ?? 0) : '0',
          is_vat_exempt: ch.child_vat_mode === 'exempt'
        };
      });
      setItems((prev) => [...prev.slice(0, idx), ...mapped, ...prev.slice(idx + 1)]);
      setProductPickerRow(null);
      setProductSearch('');
      notify?.(`แตกชุด BOQ "${bundleProduct.name}" ออกเป็น ${mapped.length} รายการย่อยแล้ว`);
    } catch (err) {
      notify?.(err.message, 'error');
    }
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
        prev.map((it, i) => (i === existingIdx ? { ...it, qty: String((Number(it.qty) || 0) + 1) } : it))
      );
      notify?.(`เพิ่มจำนวน ${product.name} (+1)`);
      return;
    }

    if (items.length === 1 && !items[0].item_name.trim() && !items[0].product_id) {
      pickProductForRow(0, product);
      notify?.(`เพิ่มสินค้า ${product.name}`);
      return;
    }

    const unitPrice = resolveProductTierPrice(product);
    setItems((prev) => [
      ...prev,
      {
        product_id: product.id,
        sku: product.sku || product.product_code || '',
        item_name: product.name || '',
        description: [product.brand, product.model, product.description].filter(Boolean).join(' ').trim(),
        qty: '1',
        unit: product.unit || 'หน่วย',
        unit_price: String(unitPrice),
        discount_amount: '0',
        cost_unit: canViewCost ? String(product.cost_price ?? 0) : '0',
        is_vat_exempt: product.vat_mode === 'exempt'
      }
    ]);
    if (Number(product.default_wht_rate) > 0 && Number(form.wht_rate) === 0) {
      setForm((prev) => ({ ...prev, wht_rate: String(product.default_wht_rate) }));
    }
    notify?.(`เพิ่มสินค้า ${product.name}`);
  }

  async function handleSubmit(e, overrideStatus = null) {
    if (e) e.preventDefault();
    if (isBillingNote && !isEdit && blMode === 'invoices') {
      if (selectedInvoiceIds.length === 0) {
        notify?.('กรุณาเลือกใบแจ้งหนี้ (IV/TX) ที่ต้องการวางบิลอย่างน้อย 1 รายการ', 'error');
        return;
      }
      setSaving(true);
      try {
        const res = await apiRequest('/api/sale/billing-notes/consolidate', {
          method: 'POST',
          body: {
            doc_ids: selectedInvoiceIds,
            doc_date: form.doc_date,
            due_date: form.due_date,
            credit_days: Number(form.credit_days) || 0,
            subject: form.subject,
            reference_no: form.reference_no,
            terms_text: form.terms_text,
            notes: form.notes,
            salesperson_id: form.salesperson_id || null,
            approver_id: form.approver_id || null
          }
        });
        notify?.(`สร้างใบวางบิล ${res.data.doc_number} เรียบร้อย`);
        notifyCentralUpdate('SALE_DOCS');
        onSaved?.(res.data);
      } catch (err) {
        notify?.(err.message, 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!form.customer_name.trim()) {
      notify?.('กรุณาระบุชื่อลูกค้า / หน่วยงาน', 'error');
      return;
    }
    const cleanItems = items.filter((it) => it.item_name.trim());
    if (cleanItems.length === 0) {
      notify?.('กรุณากรอกรายการสินค้า/บริการอย่างน้อย 1 รายการ', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        doc_type: docType,
        source_doc_id: form.source_doc_id ? parseInt(form.source_doc_id, 10) : null,
        status: overrideStatus || form.status,
        credit_days: Number(form.credit_days) || 0,
        vat_rate: Number(form.vat_rate) || 0,
        discount_value: Number(form.discount_value) || 0,
        contract_months: Number(form.contract_months) || 1,
        wht_rate: Number(form.wht_rate) || 0,
        retention_rate: Number(form.retention_rate) || 0,
        retention_amount: Number(form.retention_amount) || 0,
        penalty_amount: Number(form.penalty_amount) || 0,
        items: cleanItems.map((it) => ({
          product_id: it.product_id || null,
          sku: it.sku || '',
          item_name: it.item_name.trim(),
          description: it.description || '',
          qty: Number(it.qty) || 0,
          unit: it.unit || 'หน่วย',
          unit_price: Number(it.unit_price) || 0,
          charge_type: isRentalMode ? (it.charge_type === 'one_time' ? 'one_time' : 'recurring') : 'one_time',
          period_count: isRentalMode && it.charge_type !== 'one_time' ? Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1) : 1,
          discount_amount: Number(it.discount_amount) || 0,
          cost_unit: canViewCost ? Number(it.cost_unit) || 0 : 0,
          is_vat_exempt: Boolean(it.is_vat_exempt)
        })),
        schedules: schedules.map((sc, idx) => ({
          id: sc.id || null,
          seq_no: idx + 1,
          title: String(sc.title || '').trim() || `งวดที่ ${idx + 1}`,
          due_date: sc.due_date || '',
          percent: Number(sc.percent) || 0,
          amount: Number(sc.amount) || 0,
          wht_rate: Number(sc.wht_rate) || 0
        }))
      };

      const res = isEdit
        ? await apiRequest(`/api/sale/documents/${doc.id}`, { method: 'PUT', body: payload })
        : await apiRequest('/api/sale/documents', { method: 'POST', body: payload });

      notify?.(isEdit ? `บันทึก ${res.data.doc_number} เรียบร้อย` : `สร้าง ${res.data.doc_number} เรียบร้อย`);
      setDirty(false);
      notifyCentralUpdate('SALE_DOCS');
      onSaved?.(res.data);
    } catch (err) {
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
      aria-label={typeMeta.label}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-xl animate-modal-in">
        {/* Top Modal Header */}
        <div className="modal-header-hd flex-wrap gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`px-2.5 py-1 rounded-xl text-xs font-bold text-white ${typeMeta.accentBg}`}>
              {docType}
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {isEdit ? `แก้ไข${typeMeta.label} (${doc.doc_number})` : `สร้าง${typeMeta.label}ใหม่`}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isBillingNote
                  ? 'รวบรวมใบแจ้งหนี้ / ใบกำกับภาษี (IV/TX) ที่ค้างชำระของลูกค้ารายเดียวกันเพื่อวางบิลนัดชำระเงิน'
                  : isCreditOrDebitNote
                  ? 'อ้างอิงใบกำกับภาษี/ใบแจ้งหนี้เดิม (IV/TX) พร้อมระบุเหตุผลตามข้อกำหนดกรมสรรพากร (ม.86/9–86/10)'
                  : isReceipt
                  ? 'บันทึกการรับชำระเงิน / ออกใบเสร็จรับเงิน'
                  : 'เชื่อมฐานข้อมูลคู่ค้า/ลูกค้า PPIT Sale + ทะเบียนสินค้า + สัญญา & งวดงานอัตโนมัติ'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canViewCost && !isPartiallyOrFullyPaid && allowBoqCost && (
              <button
                type="button"
                onClick={() => setShowCostMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  showCostMode
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {showCostMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                โหมด BOQ ต้นทุน/กำไร
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={(e) => handleSubmit(e)} onChangeCapture={(e) => { if (shouldMarkDirty(e)) setDirty(true); }} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {isPartiallyOrFullyPaid && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              เอกสารนี้มีการรับชำระเงินแล้ว (<strong>฿{formatCurrency(doc.paid_amount)}</strong>) เพื่อความถูกต้องทางบัญชี สามารถแก้ไขได้เฉพาะเงื่อนไขและหมายเหตุเท่านั้น
            </div>
          )}

          {isPullSupported && (
            <div className="bg-indigo-50/70 rounded-xl border border-indigo-200 px-3 py-1.5 flex flex-wrap items-center gap-2">
              <label className="text-[11px] font-semibold text-indigo-900 whitespace-nowrap">
                ดึงจาก (
                {docType === 'SO'
                  ? 'QT อนุมัติแล้ว'
                  : docType === 'IV'
                    ? 'SO / QT'
                    : docType === 'TX'
                      ? 'IV / SO / QT'
                      : 'TX / IV / BL'}
                ):
              </label>
              <select
                value={form.source_doc_id}
                onChange={(e) => handlePickUpstreamDoc(e.target.value)}
                className="flex-1 min-w-[240px] px-2.5 py-1 text-xs rounded-lg border border-indigo-300 bg-white"
              >
                <option value="">— เลือกเอกสารเดิมเพื่อดึงรายการ (หรือกรอกใหม่เอง) —</option>
                {refUpstreamDocs
                  .filter((d) => !form.customer_name.trim() || sameBlCustomer(d, form))
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.doc_type}] {d.doc_number} ({formatThaiDate(d.doc_date)}) — {d.customer_name} • ฿{formatCurrency(docType === 'RC' ? d.balance_due : d.grand_total)}
                    </option>
                  ))}
              </select>
              <span className="hidden xl:inline text-[11px] text-indigo-800/90 whitespace-nowrap">
                {docType === 'RC' ? 'ตัดยอดลูกหนี้ & ลงบัญชีอัตโนมัติ' : 'ดึงลูกค้า/รายการ/ราคา/ภาษีอัตโนมัติ'}
              </span>
            </div>
          )}

          {isCreditOrDebitNote && (
            <div className="bg-rose-50/70 rounded-xl border border-rose-200 p-2.5 space-y-1.5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {!isEdit && (
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                      อ้างอิงใบกำกับภาษี / ใบแจ้งหนี้เดิม (IV/TX)
                    </label>
                    <select
                      value={form.source_doc_id}
                      onChange={(e) => handlePickRefInvoice(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 bg-white"
                    >
                      <option value="">— เลือกเอกสารเดิม (หรือกรอกเลขอ้างอิงเอง) —</option>
                      {refInvoices
                        .filter((inv) => !form.customer_name.trim() || sameBlCustomer(inv, form))
                        .map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            [{inv.doc_type === 'TX' ? 'ใบกำกับภาษี' : 'ใบแจ้งหนี้'}] {inv.doc_number} ({formatThaiDate(inv.doc_date)}) — {inv.customer_name} • ฿{formatCurrency(inv.grand_total)}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className={isEdit ? 'md:col-span-12' : 'md:col-span-7'}>
                  <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                    เหตุผลในการออก{docType === 'CN' ? 'ใบลดหนี้' : 'ใบเพิ่มหนี้'} (แสดงบนเอกสาร A4) *
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value=""
                      disabled={isPartiallyOrFullyPaid}
                      onChange={(e) => {
                        if (e.target.value) setForm((prev) => ({ ...prev, reason_text: e.target.value }));
                      }}
                      className="sm:w-56 px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 bg-white"
                    >
                      <option value="">— เลือกเหตุผลมาตรฐาน —</option>
                      {(docType === 'CN'
                        ? [
                            'ลดราคาสินค้าเนื่องจากสินค้าผิดข้อกำหนด / ชำรุด',
                            'รับคืนสินค้าเนื่องจากชำรุด / ส่งผิดรายการ',
                            'คำนวณราคาสินค้าหรือค่าบริการผิดพลาดสูงกว่าความเป็นจริง',
                            'ยกเลิกสัญญาบริการ / ลดขอบเขตงาน'
                          ]
                        : [
                            'คำนวณราคาสินค้าหรือค่าบริการผิดพลาดต่ำกว่าความเป็นจริง',
                            'เพิ่มราคาสินค้าหรือค่าบริการตามข้อตกลงเพิ่มเติม',
                            'ค่าใช้จ่าย/ค่าขนส่งเพิ่มเติมที่เรียกเก็บภายหลัง'
                          ]
                      ).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      disabled={isPartiallyOrFullyPaid}
                      value={form.reason_text}
                      onChange={(e) => setForm((prev) => ({ ...prev, reason_text: e.target.value }))}
                      placeholder={
                        docType === 'CN'
                          ? 'ระบุเหตุผลในการลดหนี้ เช่น รับคืนสินค้า / ลดราคา...'
                          : 'ระบุเหตุผลในการเพิ่มหนี้ เช่น เพิ่มปริมาณงาน / คิดราคาขาด...'
                      }
                      required
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-rose-300 bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Section 1: Customer + Document Meta */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            {/* Customer Block */}
            <div className="lg:col-span-7 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-2">
              <PartnerPicker
                apiBase="/api/sale/partners"
                selectedPartnerId={form.sale_partner_id || ''}
                textValue={form.customer_name}
                onTextChange={(v) => setForm((p) => ({ ...p, customer_name: v }))}
                onSelectPartner={(p) => {
                  handleSelectPartner(p);
                  if (p) {
                    setForm((prev) => ({ ...prev, sale_partner_id: String(p.id), partner_id: '' }));
                  }
                }}
                onSelectContact={(ct) =>
                  setForm((p) => ({
                    ...p,
                    customer_contact: ct.full_name || p.customer_contact,
                    customer_phone: ct.phone || p.customer_phone
                  }))
                }
                label="ลูกค้า / หน่วยงานคู่สัญญา (ฐานข้อมูลคู่ค้า Sale)"
                required
                compact
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">เลขประจำตัวผู้เสียภาษี (13 หลัก)</label>
                  <input
                    type="text"
                    value={form.customer_tax_id}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, customer_tax_id: e.target.value })}
                    placeholder="01055..."
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">สาขา</label>
                  <input
                    type="text"
                    value={form.customer_branch}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, customer_branch: e.target.value })}
                    placeholder="สำนักงานใหญ่ / 00001"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">ผู้ติดต่อ / เบอร์โทร</label>
                  <input
                    type="text"
                    value={[form.customer_contact, form.customer_phone].filter(Boolean).join(' • ')}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => {
                      const [ct, ph] = e.target.value.split('•');
                      setForm({ ...form, customer_contact: (ct || '').trim(), customer_phone: (ph || '').trim() });
                    }}
                    placeholder="ชื่อผู้ติดต่อ • เบอร์โทร"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ที่อยู่สำหรับออกเอกสาร / ใบกำกับภาษี</label>
                <input
                  type="text"
                  value={form.customer_address}
                  disabled={isPartiallyOrFullyPaid}
                  onChange={(e) => setForm({ ...form, customer_address: e.target.value })}
                  placeholder="เลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>

            {/* Meta + Contract Block */}
            <div className="lg:col-span-5 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">เลขที่เอกสาร *</label>
                  <input
                    type="text"
                    value={form.doc_number}
                    disabled={isEdit}
                    onChange={(e) => setForm({ ...form, doc_number: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">สถานะ</label>
                  <select
                    value={form.status}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    {typeMeta.statusOptions.filter((s) => s !== 'ยกเลิก').map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={`grid ${hideCreditDue ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'} gap-2`}>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">วันที่เอกสาร *</label>
                  <ThaiDateInput
                    value={form.doc_date}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => {
                      const d = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        doc_date: d,
                        due_date: addDaysToYmd(d, Number(prev.credit_days) || 0)
                      }));
                    }}
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
                {!hideCreditDue && (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">เครดิต (วัน)</label>
                      <input
                        type="number"
                        min="0"
                        disabled={isPartiallyOrFullyPaid}
                        value={form.credit_days}
                        onChange={(e) => {
                          const c = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            credit_days: c,
                            due_date: addDaysToYmd(prev.doc_date, Number(c) || 0)
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        {dueDateLabel}
                      </label>
                      <ThaiDateInput
                        value={form.due_date}
                        disabled={isPartiallyOrFullyPaid}
                        onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Contract & Installment Link */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200/80">
                <div>
                  <label className="block text-[11px] font-medium text-indigo-700 mb-1 flex items-center gap-1">
                    <FileSignature className="w-3 h-3" /> เชื่อมทะเบียนสัญญา
                  </label>
                  <select
                    value={form.contract_id}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => handlePickContract(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">— ไม่เชื่อมสัญญา —</option>
                    {contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.contract_no} ({c.agency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-indigo-700 mb-1">งวดงานตามสัญญา</label>
                  <select
                    value={form.installment_id}
                    disabled={isPartiallyOrFullyPaid || !form.contract_id}
                    onChange={(e) => handlePickInstallment(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
                  >
                    <option value="">— เลือกงวดงาน (ถ้ามี) —</option>
                    {installments.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        งวด {inst.installment_no}: {inst.title} (฿{formatCurrency(inst.amount)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">ชื่อเรื่อง / โครงการ</label>
                  <input
                    type="text"
                    value={form.subject}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="เช่น จัดซื้อเครื่องคอมพิวเตอร์..."
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">เลขที่อ้างอิง (PO / สัญญา)</label>
                  <input
                    type="text"
                    value={form.reference_no}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                    placeholder="PO / เลขที่อ้างอิง"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 1.5: Billing Mode (Rental / Milestone) for QT / SO */}
          {['QT', 'SO'].includes(docType) && (
            <div className="bg-indigo-50/50 rounded-xl border border-indigo-200/80 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-indigo-950 flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-indigo-600" />
                  รูปแบบการเสนอราคา & การเรียกเก็บเงิน
                </div>
                {isRentalMode && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-800 font-semibold">
                      รายเดือน: ฿{formatCurrency(totals.monthly_subtotal)}/เดือน
                    </span>
                    {totals.onetime_subtotal > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold">
                        ครั้งเดียว: ฿{formatCurrency(totals.onetime_subtotal)}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold">
                      รวมตลอดสัญญา ({totals.contract_months} ด.): ฿{formatCurrency(totals.grand_total)}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {Object.values(BILLING_MODES).map((bm) => {
                  const active = form.billing_mode === bm.code;
                  return (
                    <button
                      key={bm.code}
                      type="button"
                      disabled={isPartiallyOrFullyPaid}
                      onClick={() => {
                        const nextIsRental = isRentalBillingMode(bm.code);
                        const months = Math.max(1, parseInt(form.contract_months, 10) || 12);
                        setForm((prev) => ({
                          ...prev,
                          billing_mode: bm.code,
                          contract_months: String(months),
                          rental_end_date: addMonthsToYmd(prev.rental_start_date || prev.doc_date, months),
                          wht_rate: bm.suggestedWhtRate !== null ? String(bm.suggestedWhtRate) : prev.wht_rate
                        }));
                        if (nextIsRental) {
                          setItems((prev) =>
                            prev.map((it) => ({
                              ...it,
                              charge_type: it.charge_type === 'one_time' && it.item_name ? 'one_time' : 'recurring',
                              period_count: String(months)
                            }))
                          );
                        }
                      }}
                      className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {bm.label}
                    </button>
                  );
                })}
              </div>

              {isRentalMode && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">ระยะเวลาเช่า (เดือน)</label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      disabled={isPartiallyOrFullyPaid}
                      value={form.contract_months}
                      onChange={(e) => {
                        const m = Math.max(1, parseInt(e.target.value, 10) || 1);
                        setForm((prev) => ({
                          ...prev,
                          contract_months: e.target.value,
                          rental_end_date: addMonthsToYmd(prev.rental_start_date || prev.doc_date, m)
                        }));
                        setItems((prev) =>
                          prev.map((it) => {
                            if (it.charge_type === 'one_time') return it;
                            if (rentalPriceMode === 'divide_months') {
                              const prevM = Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1);
                              const tot = it._total_price !== undefined && it._total_price !== '' ? Number(it._total_price) || 0 : round2((Number(it.unit_price) || 0) * prevM);
                              return {
                                ...it,
                                period_count: String(m),
                                _total_price: String(tot),
                                unit_price: String(Number((tot / m).toFixed(6)))
                              };
                            }
                            return { ...it, period_count: String(m) };
                          })
                        );
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">รอบการวางบิล</label>
                    <select
                      disabled={isPartiallyOrFullyPaid}
                      value={form.billing_cycle}
                      onChange={(e) => setForm((prev) => ({ ...prev, billing_cycle: e.target.value }))}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="monthly">รายเดือน (ทุกเดือน)</option>
                      <option value="quarterly">รายไตรมาส (ทุก 3 เดือน)</option>
                      <option value="yearly">รายปี (ทุก 12 เดือน)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">วันเริ่มสัญญาเช่า</label>
                    <ThaiDateInput
                      disabled={isPartiallyOrFullyPaid}
                      value={form.rental_start_date}
                      onChange={(e) => {
                        const sd = e.target.value;
                        const m = Math.max(1, parseInt(form.contract_months, 10) || 1);
                        setForm((prev) => ({
                          ...prev,
                          rental_start_date: sd,
                          rental_end_date: addMonthsToYmd(sd, m)
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">วันสิ้นสุดสัญญาเช่า</label>
                    <ThaiDateInput
                      disabled={isPartiallyOrFullyPaid}
                      value={form.rental_end_date}
                      onChange={(e) => setForm((prev) => ({ ...prev, rental_end_date: e.target.value }))}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-indigo-100/80">
                    <span className="text-[11px] font-medium text-slate-600">วิธีกรอกราคาในตารางรายการ:</span>
                    <div className="inline-flex rounded-lg border border-indigo-200 bg-white p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        disabled={isPartiallyOrFullyPaid}
                        onClick={() => {
                          setRentalPriceMode('divide_months');
                          setItems((prev) =>
                            prev.map((it) => {
                              if (it.charge_type === 'one_time') return it;
                              const m = Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1);
                              const tot = it._total_price !== undefined && it._total_price !== '' ? it._total_price : String(round2((Number(it.unit_price) || 0) * m));
                              return { ...it, _total_price: tot };
                            })
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                          rentalPriceMode === 'divide_months'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-indigo-50'
                        }`}
                      >
                        กรอกราคาขายรวม (÷ เดือนอัตโนมัติ)
                      </button>
                      <button
                        type="button"
                        disabled={isPartiallyOrFullyPaid}
                        onClick={() => setRentalPriceMode('monthly')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                          rentalPriceMode === 'monthly'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-indigo-50'
                        }`}
                      >
                        กรอกราคาเช่า/เดือน (× เดือน)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 2: Line Items & BOQ (or Billing Note Invoice Picker for BL) */}
          {isBillingNote ? (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-sky-600" />
                  {!isEdit && blMode === 'invoices'
                    ? `รายการใบแจ้งหนี้สำหรับวางบิล (เลือกแล้ว ${selectedInvoiceIds.length} บิล)`
                    : `รายการเอกสารอ้างอิงในใบวางบิล (${items.length} รายการ)`}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!isEdit && (
                    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setBlMode('invoices')}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                          blMode === 'invoices' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        ดึงจากใบแจ้งหนี้/ใบกำกับภาษี (IV/TX)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBlMode('manual')}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                          blMode === 'manual' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        เพิ่มรายการอ้างอิงเอง
                      </button>
                    </div>
                  )}
                  {!isEdit && blMode === 'invoices' && customerUnpaidInvoices.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const firstCust = blSelectedDocs[0] || customerUnpaidInvoices[0];
                          const sameCustIds = customerUnpaidInvoices
                            .filter((inv) => sameBlCustomer(inv, firstCust))
                            .map((inv) => inv.id);
                          if (!form.customer_name.trim() && firstCust) {
                            const cDays = Number(firstCust.credit_days ?? 30);
                            setForm((prev) => ({
                              ...prev,
                              sale_partner_id: firstCust.sale_partner_id ? String(firstCust.sale_partner_id) : '',
                              customer_name: firstCust.customer_name || '',
                              customer_tax_id: firstCust.customer_tax_id || '',
                              customer_branch: firstCust.customer_branch || 'สำนักงานใหญ่',
                              customer_address: firstCust.customer_address || '',
                              customer_contact: firstCust.customer_contact || '',
                              customer_phone: firstCust.customer_phone || '',
                              customer_email: firstCust.customer_email || '',
                              credit_days: String(cDays),
                              due_date: addDaysToYmd(prev.doc_date, cDays)
                            }));
                          }
                          setSelectedInvoiceIds(sameCustIds);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
                      >
                        เลือกทั้งหมด
                      </button>
                      {selectedInvoiceIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceIds([])}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                        >
                          ล้างที่เลือก
                        </button>
                      )}
                    </>
                  )}
                  {(!isPartiallyOrFullyPaid && (isEdit || blMode === 'manual')) && (
                    <button
                      type="button"
                      onClick={() => setItems((prev) => [...prev, { ...makeEmptyItem(), unit: 'บิล' }])}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มรายการวางบิล
                    </button>
                  )}
                </div>
              </div>

              {!isEdit && blMode === 'invoices' ? (
                loadingUnpaid ? (
                  <div className="p-6 text-center text-xs text-slate-500">กำลังโหลดรายการใบแจ้งหนี้ค้างชำระ...</div>
                ) : customerUnpaidInvoices.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="text-xs text-slate-500">
                      {form.customer_name.trim()
                        ? `ไม่พบใบแจ้งหนี้ (IV/TX) ค้างชำระที่ยังไม่วางบิลของ "${form.customer_name}"`
                        : 'ไม่พบใบแจ้งหนี้ (IV/TX) ค้างชำระที่ยังไม่วางบิลในระบบ'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setBlMode('manual')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 text-xs font-semibold cursor-pointer"
                    >
                      เปลี่ยนไปเพิ่มรายการอ้างอิงเอง
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-3 w-10 text-center">เลือก</th>
                          <th className="py-2 px-3">เลขที่ใบแจ้งหนี้</th>
                          <th className="py-2 px-3">วันที่เอกสาร</th>
                          <th className="py-2 px-3">ครบกำหนด</th>
                          <th className="py-2 px-3">ลูกค้า / เรื่อง</th>
                          <th className="py-2 px-3 text-right">ยอดตามบิล</th>
                          <th className="py-2 px-3 text-right">ยอดค้างวางบิล</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {customerUnpaidInvoices.map((inv) => {
                          const checked = selectedInvoiceIds.includes(inv.id);
                          const diffCustomer =
                            blSelectedDocs.length > 0 && !sameBlCustomer(blSelectedDocs[0], inv);
                          return (
                            <tr
                              key={inv.id}
                              onClick={() => !diffCustomer && toggleBlInvoice(inv)}
                              className={`transition ${
                                diffCustomer
                                  ? 'opacity-45 cursor-not-allowed bg-slate-50/40'
                                  : checked
                                  ? 'bg-sky-50/70 cursor-pointer'
                                  : 'hover:bg-slate-50 cursor-pointer'
                              }`}
                            >
                              <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={diffCustomer}
                                  title={diffCustomer ? 'เลือกได้เฉพาะลูกค้ารายเดียวกัน' : undefined}
                                  onChange={() => toggleBlInvoice(inv)}
                                  className="rounded border-slate-300 text-sky-600"
                                />
                              </td>
                              <td className="py-2 px-3 font-mono font-semibold text-sky-700 whitespace-nowrap">
                                {inv.doc_number}
                              </td>
                              <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                                {formatThaiDate(inv.doc_date)}
                              </td>
                              <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                                {inv.due_date ? formatThaiDate(inv.due_date) : '-'}
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-medium text-slate-900">{inv.customer_name}</div>
                                {inv.subject && (
                                  <div className="text-[11px] text-slate-500 truncate max-w-xs">{inv.subject}</div>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                                ฿{formatCurrency(inv.grand_total)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                                ฿{formatCurrency(inv.balance_due)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 px-2.5 text-center w-10">#</th>
                        <th className="py-2 px-2.5 w-44">เลขที่ใบแจ้งหนี้ / อ้างอิง</th>
                        <th className="py-2 px-2.5 min-w-[260px]">รายละเอียดเอกสาร (วันที่ / ครบกำหนด / โครงการ)</th>
                        <th className="py-2 px-2 text-right w-20">จำนวน</th>
                        <th className="py-2 px-2 w-20">หน่วย</th>
                        <th className="py-2 px-2 text-right w-32">ยอดวางบิล</th>
                        <th className="py-2 px-2.5 text-right w-28">รวมเงิน</th>
                        {!isPartiallyOrFullyPaid && <th className="py-2 px-2 w-10"></th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((it, idx) => {
                        const computed = totals.items[idx] || { line_total: 0 };
                        return (
                          <tr key={idx} className="align-top">
                            <td className="py-2 px-2.5 text-center text-slate-400 font-mono pt-3">{idx + 1}</td>
                            <td className="py-2 px-2.5">
                              <input
                                type="text"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.sku}
                                onChange={(e) => updateItem(idx, { sku: e.target.value.toUpperCase() })}
                                placeholder="เช่น IV690001"
                                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white focus:border-sky-400 focus:outline-none"
                              />
                            </td>
                            <td className="py-2 px-2.5 space-y-1">
                              <input
                                type="text"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.item_name}
                                onChange={(e) => updateItem(idx, { item_name: e.target.value })}
                                placeholder="เช่น ใบแจ้งหนี้ / ใบกำกับภาษี เลขที่ ..."
                                className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 focus:border-sky-400 focus:outline-none"
                                required
                              />
                              <input
                                type="text"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.description}
                                onChange={(e) => updateItem(idx, { description: e.target.value })}
                                placeholder="ลงวันที่ / ครบกำหนด / ชื่อโครงการ (ไม่บังคับ)"
                                className="w-full px-2.5 py-1 text-[11px] text-slate-600 rounded-lg border border-slate-200 bg-slate-50/50"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="1"
                                min="1"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.qty}
                                onChange={(e) => updateItem(idx, { qty: e.target.value })}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.unit}
                                onChange={(e) => updateItem(idx, { unit: e.target.value })}
                                className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.unit_price}
                                onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums font-semibold rounded-lg border border-slate-300"
                              />
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900 pt-3">
                              {formatCurrency(computed.line_total)}
                            </td>
                            {!isPartiallyOrFullyPaid && (
                              <td className="py-2 px-2 text-center pt-2.5">
                                <button
                                  type="button"
                                  disabled={items.length <= 1}
                                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-600" />
                รายการสินค้า / บริการ ({items.length} รายการ)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isPartiallyOrFullyPaid && !hideWarehouseTools && (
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
                      placeholder="สแกนบาร์โค้ด (Enter)"
                      title="ยิงบาร์โค้ดด้วยเครื่องสแกน USB หรือพิมพ์ SKU แล้วกด Enter (ยิงซ้ำเพื่อ +1 จำนวน)"
                      className="w-44 pl-8 pr-2.5 py-1 text-xs font-mono rounded-lg border border-violet-300 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                )}
                {!isPartiallyOrFullyPaid && !hideWarehouseTools && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    ระดับราคาคลัง:
                    <select
                      value={priceTier}
                      onChange={(e) => setPriceTier(e.target.value)}
                      className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-slate-800"
                    >
                      <option value="sale_price">ราคามาตรฐาน / เอกชน</option>
                      <option value="gov_price">ราคาราชการ / e-GP</option>
                      <option value="wholesale_price">ราคาขายส่ง</option>
                    </select>
                  </label>
                )}
                {!isPartiallyOrFullyPaid && docType === 'QT' && (
                  <button
                    type="button"
                    onClick={() => setAiDraftOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI ร่างรายการ QT
                  </button>
                )}
                {!isPartiallyOrFullyPaid && (
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        makeEmptyItem(isRentalMode ? 'recurring' : 'one_time', isRentalMode ? form.contract_months : '1')
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มแถวรายการ
                  </button>
                )}
              </div>
            </div>

            {aiDraftOpen && docType === 'QT' && !isPartiallyOrFullyPaid && (
              <div className="px-4 py-3 bg-indigo-50/60 border-b border-indigo-200 space-y-2">
                <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  วางข้อความความต้องการลูกค้า หรือ TOR เพื่อให้ Local AI ร่างรายการเสนอราคา (ตรวจทานก่อนบันทึก)
                </div>
                <textarea
                  rows={3}
                  value={aiDraftText}
                  onChange={(e) => setAiDraftText(e.target.value)}
                  placeholder="เช่น ขอเช่าเครื่องพิมพ์ความเร็วสูง 5 เครื่อง 12 เดือน พร้อมค่าติดตั้ง 15,000 บาท..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-indigo-200 bg-white"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAiDraftOpen(false)} className="btn-secondary py-1! min-h-7!">
                    ปิด
                  </button>
                  <button
                    type="button"
                    disabled={aiDraftBusy || !aiDraftText.trim()}
                    onClick={async () => {
                      setAiDraftBusy(true);
                      try {
                        const res = await apiRequest('/api/sale/ai-draft-qt-items', {
                          method: 'POST',
                          body: { text: aiDraftText }
                        });
                        const d = res?.data || {};
                        if (d.subject || d.billing_mode) {
                          setForm((prev) => ({
                            ...prev,
                            subject: d.subject || prev.subject,
                            billing_mode: d.billing_mode || prev.billing_mode,
                            contract_months: String(d.contract_months || prev.contract_months || 12)
                          }));
                        }
                        if (Array.isArray(d.items) && d.items.length > 0) {
                          setItems(
                            d.items.map((it) => ({
                              product_id: it.product_id || null,
                              sku: '',
                              item_name: it.item_name || '',
                              description: it.description || '',
                              qty: String(it.qty || 1),
                              unit: it.unit || 'หน่วย',
                              unit_price: String(it.unit_price || 0),
                              charge_type: it.charge_type || 'one_time',
                              period_count: String(it.charge_type === 'recurring' ? d.contract_months || 12 : 1),
                              discount_amount: '0',
                              cost_unit: '0',
                              is_vat_exempt: false
                            }))
                          );
                        }
                        setAiDraftOpen(false);
                        notify?.(`AI ร่างรายการให้แล้ว ${d.items?.length || 0} รายการ กรุณาตรวจทานราคา/จำนวนก่อนบันทึก`);
                      } catch (err) {
                        notify?.(err.message, 'error');
                      } finally {
                        setAiDraftBusy(false);
                      }
                    }}
                    className="btn-primary bg-indigo-600 hover:bg-indigo-700 py-1! min-h-7! disabled:opacity-40"
                  >
                    {aiDraftBusy ? 'กำลังวิเคราะห์...' : 'สร้างร่างรายการด้วย AI'}
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-2.5 text-center w-10">#</th>
                    <th className="py-2 px-2.5 min-w-[260px]">รายการสินค้า / บริการ และรายละเอียด</th>
                    <th className="py-2 px-2 text-right w-20">จำนวน</th>
                    <th className="py-2 px-2 w-20">หน่วย</th>
                    {isRentalMode && (
                      <>
                        <th className="py-2 px-2 w-24">วิธีคิดเงิน</th>
                        <th className="py-2 px-2 text-right w-16">เดือน</th>
                      </>
                    )}
                    {showCostMode && canViewCost && allowBoqCost && (
                      <th className="py-2 px-2 text-right w-26 bg-emerald-50/70 text-emerald-800">ทุน/หน่วย</th>
                    )}
                    <th className="py-2 px-2 text-right w-28">
                      {isRentalMode ? (rentalPriceMode === 'divide_months' ? 'ราคาขายรวม (÷ ด.)' : 'ราคา/เดือน') : 'ราคา/หน่วย'}
                    </th>
                    {showLineDiscount && <th className="py-2 px-2 text-right w-24">ส่วนลด</th>}
                    <th className="py-2 px-2 text-center w-16">ยกเว้น VAT</th>
                    <th className="py-2 px-2.5 text-right w-28">รวมเงิน</th>
                    {showCostMode && canViewCost && allowBoqCost && (
                      <th className="py-2 px-2 text-right w-24 bg-emerald-50/70 text-emerald-800">กำไร</th>
                    )}
                    {!isPartiallyOrFullyPaid && <th className="py-2 px-2 w-10"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => {
                    const computed = totals.items[idx] || { line_total: 0, cost_total: 0 };
                    const rowProfit = computed.line_total - computed.cost_total;
                    return (
                      <tr key={idx} className="align-top">
                        <td className="py-2 px-2.5 text-center text-slate-400 font-mono pt-3">{idx + 1}</td>
                        <td className="py-2 px-2.5 space-y-1 relative">
                          <div className="flex items-center gap-1.5">
                            {(showItemSku || it.sku) && (
                              <input
                                type="text"
                                disabled={isPartiallyOrFullyPaid}
                                value={it.sku}
                                onChange={(e) => {
                                  const val = e.target.value.toUpperCase();
                                  updateItem(idx, { sku: val });
                                  if (!isPartiallyOrFullyPaid && products.length > 0) {
                                    setProductPickerRow(idx);
                                    setProductSearch(val);
                                    setProductHighlightIdx(0);
                                  }
                                }}
                                onKeyDown={(e) => handleProductKeyDown(e, idx, true)}
                                placeholder="รหัส/SKU"
                                className="w-24 px-2 py-1.5 text-[11px] font-mono rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-violet-400 focus:outline-none"
                              />
                            )}
                            <input
                              type="text"
                              disabled={isPartiallyOrFullyPaid}
                              value={it.item_name}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateItem(idx, { item_name: val });
                                if (!isPartiallyOrFullyPaid && products.length > 0) {
                                  if (val.trim()) {
                                    setProductPickerRow(idx);
                                    setProductSearch(val);
                                    setProductHighlightIdx(0);
                                  } else if (productPickerRow === idx) {
                                    setProductSearch('');
                                  }
                                }
                              }}
                              onKeyDown={(e) => handleProductKeyDown(e, idx, false)}
                              placeholder={itemNamePlaceholder}
                              className="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 focus:border-violet-400 focus:outline-none"
                              required
                            />
                            {!isPartiallyOrFullyPaid && !isCreditOrDebitNote && products.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = productPickerRow === idx ? null : idx;
                                  setProductPickerRow(next);
                                  setProductSearch('');
                                  setProductHighlightIdx(0);
                                }}
                                title="เปิด/ปิดรายการสินค้าจากคลังกลาง"
                                className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold shrink-0 cursor-pointer ${
                                  productPickerRow === idx
                                    ? 'bg-violet-600 text-white border-violet-600'
                                    : 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                                }`}
                              >
                                คลังสินค้า
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            disabled={isPartiallyOrFullyPaid}
                            value={it.description}
                            onChange={(e) => updateItem(idx, { description: e.target.value })}
                            placeholder="รายละเอียดสเปก / Serial / หมายเหตุบรรทัด (ไม่บังคับ)"
                            className="w-full px-2.5 py-1 text-[11px] text-slate-600 rounded-lg border border-slate-200 bg-slate-50/50"
                          />

                          {productPickerRow === idx && (
                            <div
                              data-ignore-dirty="true"
                              data-popover-open="true"
                              style={{ contain: 'inline-size' }}
                              className="mt-1 w-0 min-w-full overflow-hidden bg-white rounded-xl border border-violet-300 shadow-xl p-2 space-y-1.5 z-30 relative"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <input
                                  type="text"
                                  value={productSearch}
                                  onChange={(e) => {
                                    setProductSearch(e.target.value);
                                    setProductHighlightIdx(0);
                                  }}
                                  onKeyDown={(e) => handleProductKeyDown(e, idx, false)}
                                  placeholder="ค้นหาหลายคำได้ (เช่น hp 107 หรือ รหัส/บาร์โค้ด) · ↑↓ เลือก · Enter ตกลง"
                                  className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg border border-slate-300 focus:border-violet-400 focus:outline-none"
                                />
                                {productCategories.length > 0 && (
                                  <select
                                    value={productCategoryFilter}
                                    onChange={(e) => {
                                      setProductCategoryFilter(e.target.value);
                                      setProductHighlightIdx(0);
                                    }}
                                    className="shrink-0 px-2 py-1 text-[11px] rounded-lg border border-slate-200 bg-slate-50 max-w-[140px]"
                                  >
                                    <option value="">ทุกหมวดหมู่</option>
                                    {productCategories.map((cat) => (
                                      <option key={cat} value={cat}>
                                        {cat}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setProductPickerRow(null)}
                                  className="shrink-0 px-2 py-1 rounded-lg text-[11px] text-slate-500 hover:bg-slate-100 cursor-pointer"
                                >
                                  ปิด
                                </button>
                              </div>
                              <div className="max-h-52 overflow-y-auto overflow-x-hidden divide-y divide-slate-100">
                                {filteredProducts.map((p, pIdx) => {
                                  const isHighlighted = pIdx === productHighlightIdx;
                                  const isService = p.item_type === 'service' || Number(p.track_stock) === 0;
                                  const stockQty = Number(p.stock_qty || 0);
                                  return (
                                    <div
                                      key={p.id}
                                      className={`px-2 py-1.5 rounded flex items-center justify-between gap-2 min-w-0 ${
                                        isHighlighted ? 'bg-violet-50 ring-1 ring-violet-300' : 'hover:bg-violet-50/60'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onMouseEnter={() => setProductHighlightIdx(pIdx)}
                                        onClick={() => pickProductForRow(idx, p)}
                                        className="flex-1 text-left min-w-0 overflow-hidden cursor-pointer"
                                      >
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-mono text-[10px] font-semibold text-violet-700">{p.product_code || p.sku}</span>
                                          {p.sku && p.sku !== p.product_code && (
                                            <span className="font-mono text-[10px] text-slate-500">({p.sku})</span>
                                          )}
                                          <span className="font-medium text-slate-900">{p.name}</span>
                                          {isService ? (
                                            <span className="px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[9px] font-semibold">บริการ</span>
                                          ) : (
                                            <span
                                              className={`px-1.5 py-0.2 rounded border text-[9px] font-semibold tabular-nums ${
                                                stockQty > 0
                                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                                              }`}
                                            >
                                              คงเหลือ {stockQty.toLocaleString('th-TH')} {p.unit || 'ชิ้น'}
                                            </span>
                                          )}
                                        </div>
                                        {(p.brand || p.model || p.description) && (
                                          <div
                                            title={[p.brand, p.model, p.description].filter(Boolean).join(' · ')}
                                            className="text-[10px] text-slate-400 truncate max-w-full"
                                          >
                                            {[p.brand, p.model, p.description].filter(Boolean).join(' · ')}
                                          </div>
                                        )}
                                      </button>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {p.item_type === 'bundle' && (
                                          <button
                                            type="button"
                                            onClick={() => explodeBundleAtRow(idx, p)}
                                            className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 hover:bg-violet-200 text-[10px] font-semibold cursor-pointer"
                                          >
                                            แตกชุด BOQ
                                          </button>
                                        )}
                                        <span className="font-mono font-semibold text-emerald-700">
                                          ฿{formatCurrency(resolveProductTierPrice(p))}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                                {filteredProducts.length === 0 && (
                                  <div className="py-2 text-center text-[11px] text-slate-400">ไม่พบสินค้าที่ตรงกัน</div>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={isPartiallyOrFullyPaid}
                            value={it.qty}
                            onChange={(e) => updateItem(idx, { qty: e.target.value })}
                            className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            disabled={isPartiallyOrFullyPaid}
                            value={it.unit}
                            onChange={(e) => updateItem(idx, { unit: e.target.value })}
                            className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                          />
                        </td>
                        {isRentalMode && (
                          <>
                            <td className="py-2 px-2">
                              <select
                                disabled={isPartiallyOrFullyPaid}
                                value={it.charge_type || 'recurring'}
                                onChange={(e) => {
                                  const ct = e.target.value;
                                  const m = Math.max(1, parseInt(form.contract_months, 10) || 1);
                                  if (ct === 'one_time') {
                                    const tot = it._total_price !== undefined && it._total_price !== '' ? it._total_price : String(round2((Number(it.unit_price) || 0) * Math.max(1, parseInt(it.period_count || m, 10) || 1)));
                                    updateItem(idx, { charge_type: ct, period_count: '1', unit_price: tot, _total_price: tot });
                                  } else {
                                    const tot = it._total_price !== undefined && it._total_price !== '' ? Number(it._total_price) || 0 : Number(it.unit_price) || 0;
                                    updateItem(idx, {
                                      charge_type: ct,
                                      period_count: String(m),
                                      _total_price: String(tot),
                                      unit_price: rentalPriceMode === 'divide_months' ? String(Number((tot / m).toFixed(6))) : String(tot)
                                    });
                                  }
                                }}
                                className="w-full px-1.5 py-1.5 text-[11px] rounded-lg border border-indigo-200 bg-indigo-50/40"
                              >
                                <option value="recurring">รายเดือน</option>
                                <option value="one_time">ครั้งเดียว</option>
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                min="1"
                                disabled={isPartiallyOrFullyPaid || it.charge_type === 'one_time'}
                                value={it.charge_type === 'one_time' ? '1' : it.period_count || form.contract_months}
                                onChange={(e) => {
                                  const nextP = e.target.value;
                                  const pNum = Math.max(1, parseInt(nextP, 10) || 1);
                                  if (rentalPriceMode === 'divide_months' && it.charge_type !== 'one_time') {
                                    const prevP = Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1);
                                    const tot = it._total_price !== undefined && it._total_price !== '' ? Number(it._total_price) || 0 : round2((Number(it.unit_price) || 0) * prevP);
                                    updateItem(idx, { period_count: nextP, _total_price: String(tot), unit_price: String(Number((tot / pNum).toFixed(6))) });
                                  } else {
                                    updateItem(idx, { period_count: nextP });
                                  }
                                }}
                                className="w-full px-1.5 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300 disabled:bg-slate-100"
                              />
                            </td>
                          </>
                        )}
                        {showCostMode && canViewCost && allowBoqCost && (
                          <td className="py-2 px-2 bg-emerald-50/40">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={isPartiallyOrFullyPaid}
                              value={it.cost_unit}
                              onChange={(e) => updateItem(idx, { cost_unit: e.target.value })}
                              className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-emerald-300 bg-white"
                            />
                          </td>
                        )}
                        <td className="py-2 px-2">
                          {isRentalMode && rentalPriceMode === 'divide_months' && it.charge_type !== 'one_time' ? (
                            <div>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                disabled={isPartiallyOrFullyPaid}
                                value={
                                  it._total_price !== undefined
                                    ? it._total_price
                                    : Number(it.unit_price) > 0
                                      ? String(round2(Number(it.unit_price) * Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1)))
                                      : '0'
                                }
                                onChange={(e) => {
                                  const v = e.target.value;
                                  const m = Math.max(1, parseInt(it.period_count || form.contract_months, 10) || 1);
                                  const num = Math.max(0, Number(v) || 0);
                                  updateItem(idx, {
                                    _total_price: v,
                                    unit_price: v === '' ? '0' : String(Number((num / m).toFixed(6)))
                                  });
                                }}
                                className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums font-semibold rounded-lg border border-indigo-300 bg-indigo-50/20"
                              />
                              <div className="text-[10px] text-indigo-700 font-mono text-right mt-0.5 whitespace-nowrap">
                                = ฿{formatCurrency(Number(it.unit_price) || 0)}/ด.
                              </div>
                            </div>
                          ) : (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={isPartiallyOrFullyPaid}
                              value={it.unit_price}
                              onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                              className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums font-semibold rounded-lg border border-slate-300"
                            />
                          )}
                        </td>
                        {showLineDiscount && (
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={isPartiallyOrFullyPaid}
                              value={it.discount_amount}
                              onChange={(e) => updateItem(idx, { discount_amount: e.target.value })}
                              className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300"
                            />
                          </td>
                        )}
                        <td className="py-2 px-2 text-center pt-3">
                          <input
                            type="checkbox"
                            disabled={isPartiallyOrFullyPaid}
                            checked={it.is_vat_exempt}
                            onChange={(e) => updateItem(idx, { is_vat_exempt: e.target.checked })}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900 tabular-nums pt-3">
                          {formatCurrency(computed.line_total)}
                        </td>
                        {showCostMode && canViewCost && allowBoqCost && (
                          <td
                            className={`py-2 px-2 text-right font-mono tabular-nums font-semibold tabular-nums pt-3 bg-emerald-50/40 ${
                              rowProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {formatCurrency(rowProfit)}
                          </td>
                        )}
                        {!isPartiallyOrFullyPaid && (
                          <td className="py-2 px-1.5 text-center pt-2.5 whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  setItems((prev) => {
                                    const next = [...prev];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    return next;
                                  })
                                }
                                title="เลื่อนขึ้น"
                                className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === items.length - 1}
                                onClick={() =>
                                  setItems((prev) => {
                                    const next = [...prev];
                                    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                    return next;
                                  })
                                }
                                title="เลื่อนลง"
                                className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-25 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setItems((prev) => {
                                    const copy = { ...prev[idx] };
                                    const next = [...prev];
                                    next.splice(idx + 1, 0, copy);
                                    return next;
                                  })
                                }
                                title="คัดลอกแถวนี้"
                                className="p-1 rounded text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={items.length <= 1}
                                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                                title="ลบแถว"
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Section 2.5: Payment / Billing Schedules (Rental Monthly or Milestone) */}
          {['QT', 'SO'].includes(docType) && (form.billing_mode !== 'standard' || schedules.length > 0) && (
            <div className="bg-white rounded-2xl border border-indigo-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-indigo-50/70 border-b border-indigo-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-indigo-950 flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-indigo-600" />
                  ตารางงวดชำระเงิน / งวดรายเดือน ({schedules.length} งวด)
                </div>
                {!isPartiallyOrFullyPaid && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isRentalMode ? (
                      <button
                        type="button"
                        onClick={() => {
                          const generated = generateRentalSchedules({
                            contract_months: Number(form.contract_months) || 12,
                            billing_cycle: form.billing_cycle,
                            rental_start_date: form.rental_start_date,
                            doc_date: form.doc_date,
                            wht_rate: Number(form.wht_rate) || 0,
                            grand_total: totals.grand_total,
                            subtotal: totals.subtotal,
                            monthly_subtotal: totals.monthly_subtotal,
                            onetime_subtotal: totals.onetime_subtotal
                          });
                          setSchedules(
                            generated.map((g) => ({
                              ...g,
                              percent: String(g.percent),
                              amount: String(g.amount),
                              wht_rate: String(g.wht_rate)
                            }))
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-semibold cursor-pointer"
                      >
                        สร้างงวดรายเดือนอัตโนมัติ ({form.contract_months} ด.)
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const half = Math.round((totals.grand_total * 50) / 100 * 100) / 100;
                            const rem = Math.round((totals.grand_total - half) * 100) / 100;
                            setSchedules([
                              { seq_no: 1, title: 'งวดที่ 1: มัดจำเริ่มงาน 50%', due_date: form.doc_date, percent: '50', amount: String(half), wht_rate: String(form.wht_rate || 0), status: 'pending' },
                              { seq_no: 2, title: 'งวดที่ 2: ส่งมอบงาน 50%', due_date: form.due_date, percent: '50', amount: String(rem), wht_rate: String(form.wht_rate || 0), status: 'pending' }
                            ]);
                          }}
                          className="px-2 py-1 rounded-lg bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                        >
                          สูตร 50 / 50
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const p1 = Math.round((totals.grand_total * 30) / 100 * 100) / 100;
                            const p2 = Math.round((totals.grand_total * 40) / 100 * 100) / 100;
                            const p3 = Math.round((totals.grand_total - p1 - p2) * 100) / 100;
                            setSchedules([
                              { seq_no: 1, title: 'งวดที่ 1: ทำสัญญา / มัดจำ 30%', due_date: form.doc_date, percent: '30', amount: String(p1), wht_rate: String(form.wht_rate || 0), status: 'pending' },
                              { seq_no: 2, title: 'งวดที่ 2: ส่งมอบอุปกรณ์/ติดตั้ง 40%', due_date: addMonthsToYmd(form.doc_date, 1), percent: '40', amount: String(p2), wht_rate: String(form.wht_rate || 0), status: 'pending' },
                              { seq_no: 3, title: 'งวดที่ 3: ตรวจรับงานครบถ้วน 30%', due_date: addMonthsToYmd(form.doc_date, 2), percent: '30', amount: String(p3), wht_rate: String(form.wht_rate || 0), status: 'pending' }
                            ]);
                          }}
                          className="px-2 py-1 rounded-lg bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-semibold cursor-pointer"
                        >
                          สูตร 30 / 40 / 30
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSchedules((prev) => [
                          ...prev,
                          {
                            seq_no: prev.length + 1,
                            title: `งวดที่ ${prev.length + 1}`,
                            due_date: addMonthsToYmd(form.doc_date, prev.length),
                            percent: '0',
                            amount: '0',
                            wht_rate: String(form.wht_rate || 0),
                            status: 'pending'
                          }
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มงวด
                    </button>
                  </div>
                )}
              </div>
              {schedules.length > 0 ? (
                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-1.5 px-2.5 text-center w-12">งวด</th>
                        <th className="py-1.5 px-2.5 min-w-[220px]">รายละเอียดงวดงาน / เดือน</th>
                        <th className="py-1.5 px-2 w-36">วันครบกำหนด</th>
                        <th className="py-1.5 px-2 text-right w-20">%</th>
                        <th className="py-1.5 px-2 text-right w-32">ยอดเงิน (รวม VAT)</th>
                        <th className="py-1.5 px-2 text-right w-20">WHT %</th>
                        <th className="py-1.5 px-2 text-center w-24">สถานะ</th>
                        <th className="py-1.5 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {schedules.map((sc, sIdx) => {
                        const locked = sc.status && sc.status !== 'pending';
                        return (
                          <tr key={sIdx}>
                            <td className="py-1.5 px-2.5 text-center font-mono text-slate-500">{sIdx + 1}</td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="text"
                                disabled={locked}
                                value={sc.title}
                                onChange={(e) =>
                                  setSchedules((prev) => prev.map((r, i) => (i === sIdx ? { ...r, title: e.target.value } : r)))
                                }
                                className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <ThaiDateInput
                                disabled={locked}
                                value={sc.due_date}
                                onChange={(e) =>
                                  setSchedules((prev) => prev.map((r, i) => (i === sIdx ? { ...r, due_date: e.target.value } : r)))
                                }
                                className="w-full px-2 py-1 text-xs rounded-lg border border-slate-300 disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="number"
                                step="0.01"
                                disabled={locked}
                                value={sc.percent}
                                onChange={(e) => {
                                  const pct = e.target.value;
                                  const amt = Math.round(((totals.grand_total * (Number(pct) || 0)) / 100) * 100) / 100;
                                  setSchedules((prev) =>
                                    prev.map((r, i) => (i === sIdx ? { ...r, percent: pct, amount: String(amt) } : r))
                                  );
                                }}
                                className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300 disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="number"
                                step="0.01"
                                disabled={locked}
                                value={sc.amount}
                                onChange={(e) => {
                                  const amt = e.target.value;
                                  const pct = totals.grand_total > 0 ? Math.round(((Number(amt) || 0) / totals.grand_total) * 10000) / 100 : 0;
                                  setSchedules((prev) =>
                                    prev.map((r, i) => (i === sIdx ? { ...r, amount: amt, percent: String(pct) } : r))
                                  );
                                }}
                                className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums font-semibold rounded-lg border border-slate-300 disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                max="35"
                                disabled={locked}
                                value={sc.wht_rate}
                                onChange={(e) =>
                                  setSchedules((prev) => prev.map((r, i) => (i === sIdx ? { ...r, wht_rate: e.target.value } : r)))
                                }
                                className="w-full px-2 py-1 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300 disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {locked ? (
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {sc.billed_doc_number || (sc.status === 'paid' ? 'ชำระแล้ว' : 'ออกบิลแล้ว')}
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                  รอดำเนินการ
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {!locked && (
                                <button
                                  type="button"
                                  onClick={() => setSchedules((prev) => prev.filter((_, i) => i !== sIdx))}
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="px-4 py-3 text-xs text-slate-500">
                  ยังไม่ได้กำหนดตารางงวดชำระ — กดปุ่มด้านบนเพื่อสร้างงวดรายเดือนอัตโนมัติหรือเพิ่มงวดงาน
                </div>
              )}
            </div>
          )}

          {/* Section 3: Terms/Signatures + Live Tax/Margin Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            {/* Left: People, Terms & Notes */}
            <div className="lg:col-span-6 space-y-2 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">{preparerLabel}</label>
                  <select
                    value={form.salesperson_id}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, salesperson_id: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">— เลือกผู้จัดทำ —</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">{approverLabel}</label>
                  <select
                    value={form.approver_id}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, approver_id: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">— เลือกผู้อนุมัติ —</option>
                    {employees
                      .filter((e) => e.is_approver)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.full_name} ({e.position || 'ผู้อนุมัติ'})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {showTermsSection && (
                <div>
                  <div className="mb-1.5">
                    {showTermsPreset ? (
                      <EditableSelect
                        groupKey="sale_terms"
                        mode="preset"
                        label="เงื่อนไขเอกสาร (แสดงในแบบพิมพ์ A4)"
                        labelClassName="block text-[11px] font-medium text-slate-600"
                        placeholder="— เลือกเงื่อนไขมาตรฐานเพื่อแทรก —"
                        onChange={(preset) =>
                          setForm((prev) => ({
                            ...prev,
                            terms_text: prev.terms_text?.trim() ? `${prev.terms_text.trim()}\n${preset}` : preset
                          }))
                        }
                        notify={notify}
                      />
                    ) : (
                      <label className="block text-[11px] font-medium text-slate-600">
                        เงื่อนไขการชำระเงิน (แสดงในแบบพิมพ์ A4)
                      </label>
                    )}
                  </div>
                  <textarea
                    rows={1}
                    value={form.terms_text}
                    onChange={(e) => setForm({ ...form, terms_text: e.target.value })}
                    placeholder={termsPlaceholder}
                    className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">หมายเหตุลูกค้า (พิมพ์บนเอกสาร)</label>
                  <textarea
                    rows={1}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-amber-800 mb-0.5">{internalNotesLabel}</label>
                  <textarea
                    rows={1}
                    value={form.internal_notes}
                    onChange={(e) => setForm({ ...form, internal_notes: e.target.value })}
                    placeholder={internalNotesPlaceholder}
                    className="w-full px-2.5 py-1 text-xs rounded-lg border border-amber-200 bg-amber-50/40"
                  />
                </div>
              </div>
            </div>

            {/* Right: Tax, WHT, Retention, Penalty & Net Receivable Calculator */}
            <div className="lg:col-span-6 bg-slate-50/70 rounded-xl border border-slate-200 p-2.5 space-y-1 text-xs">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-indigo-600" />
                  {summaryTitle}
                </span>
                {!(isBillingNote && !isEdit && blMode === 'invoices') && (
                  <select
                    value={form.vat_mode}
                    disabled={isPartiallyOrFullyPaid}
                    onChange={(e) => setForm({ ...form, vat_mode: e.target.value })}
                    className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="exclusive">ราคาไม่รวม VAT (บวก VAT 7%)</option>
                    <option value="inclusive">ราคารวม VAT 7% แล้ว</option>
                    <option value="none">ไม่มี VAT (0% / ยกเว้น)</option>
                  </select>
                )}
              </div>

              {isBillingNote && !isEdit && blMode === 'invoices' ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">จำนวนเอกสารที่วางบิล</span>
                    <span className="font-mono font-semibold tabular-nums">{blSelectedDocs.length} บิล</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">มูลค่าก่อนภาษีมูลค่าเพิ่ม</span>
                    <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(displayTotals.price_before_vat)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">ภาษีมูลค่าเพิ่ม</span>
                    <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(displayTotals.vat_amount)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <span>จำนวนเงินรวมทั้งสิ้น</span>
                    <span className="font-mono text-indigo-700 tabular-nums">฿{formatCurrency(displayTotals.grand_total)}</span>
                  </div>
                  <div className="text-[11px] text-right text-slate-500">({numberToThaiBahtText(displayTotals.grand_total)})</div>
                  {displayTotals.wht_amount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">หักภาษี ณ ที่จ่าย (WHT)</span>
                      <span className="font-mono text-amber-700 tabular-nums">-฿{formatCurrency(displayTotals.wht_amount)}</span>
                    </div>
                  )}
                  {displayTotals.retention_amount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">หักเงินประกันผลงาน</span>
                      <span className="font-mono text-amber-700 tabular-nums">-฿{formatCurrency(displayTotals.retention_amount)}</span>
                    </div>
                  )}
                  {displayTotals.penalty_amount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">หักค่าปรับล่าช้า</span>
                      <span className="font-mono text-rose-600 tabular-nums">-฿{formatCurrency(displayTotals.penalty_amount)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-900">
                    <span>ยอดวางบิลสุทธิ (Net Receivable)</span>
                    <span className="font-mono tabular-nums">฿{formatCurrency(displayTotals.net_receivable)}</span>
                  </div>
                </div>
              ) : (

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">รวมเป็นเงิน</span>
                  <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(totals.subtotal)}</span>
                </div>

                {showBillDiscount && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 flex items-center gap-1.5">
                      ส่วนลดท้ายบิล
                      <select
                        value={form.discount_type}
                        disabled={isPartiallyOrFullyPaid}
                        onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                        className="px-1.5 py-0.5 text-[11px] rounded border border-slate-300 bg-white"
                      >
                        <option value="amount">บาท</option>
                        <option value="percent">%</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={isPartiallyOrFullyPaid}
                        value={form.discount_value}
                        onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                        className="w-20 px-2 py-0.5 text-xs text-right font-mono tabular-nums rounded border border-slate-300 bg-white"
                      />
                    </span>
                    <span className="font-mono text-rose-600 tabular-nums">-฿{formatCurrency(totals.discount_amount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">มูลค่าก่อนภาษีมูลค่าเพิ่ม</span>
                  <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(totals.price_before_vat)}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">ภาษีมูลค่าเพิ่ม ({totals.vat_rate}%)</span>
                  <span className="font-mono font-semibold tabular-nums">฿{formatCurrency(totals.vat_amount)}</span>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>จำนวนเงินรวมทั้งสิ้น</span>
                  <span className="font-mono text-indigo-700 tabular-nums">฿{formatCurrency(totals.grand_total)}</span>
                </div>
                <div className="text-[11px] text-right text-slate-500">({numberToThaiBahtText(totals.grand_total)})</div>

                {/* Deductions: WHT, Retention, Penalty */}
                {(showWht || showRetentionPenalty) && (
                  <div className="pt-2 border-t border-dashed border-slate-300 space-y-1.5">
                    {showWht && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 flex items-center gap-1.5">
                          หักภาษี ณ ที่จ่าย (WHT)
                          <select
                            value={form.wht_rate}
                            disabled={isPartiallyOrFullyPaid}
                            onChange={(e) => setForm({ ...form, wht_rate: e.target.value })}
                            className="px-2 py-0.5 text-[11px] rounded border border-slate-300 bg-white"
                          >
                            <option value="0">ไม่หัก (0%)</option>
                            <option value="1">1%</option>
                            <option value="2">2%</option>
                            <option value="3">3%</option>
                            <option value="5">5%</option>
                          </select>
                        </span>
                        <span className="font-mono text-amber-700 tabular-nums">-฿{formatCurrency(totals.wht_amount)}</span>
                      </div>
                    )}

                    {showRetentionPenalty && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 flex items-center gap-1.5">
                            หักเงินประกันผลงาน (%)
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="50"
                              disabled={isPartiallyOrFullyPaid}
                              value={form.retention_rate}
                              onChange={(e) => setForm({ ...form, retention_rate: e.target.value })}
                              className="w-16 px-2 py-0.5 text-xs text-right font-mono tabular-nums rounded border border-slate-300 bg-white"
                            />
                          </span>
                          <span className="font-mono text-amber-700 tabular-nums">-฿{formatCurrency(totals.retention_amount)}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 flex items-center gap-1.5">
                            หักค่าปรับล่าช้า (บาท)
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={isPartiallyOrFullyPaid}
                              value={form.penalty_amount}
                              onChange={(e) => setForm({ ...form, penalty_amount: e.target.value })}
                              className="w-24 px-2 py-0.5 text-xs text-right font-mono tabular-nums rounded border border-slate-300 bg-white"
                            />
                          </span>
                          <span className="font-mono text-rose-600 tabular-nums">-฿{formatCurrency(totals.penalty_amount)}</span>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-900">
                  <span>{netSummaryLabel}</span>
                  <span className="font-mono tabular-nums">฿{formatCurrency(totals.net_receivable)}</span>
                </div>

                {canViewCost && allowBoqCost && (
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs">
                    <span className="flex items-center gap-1.5 text-emerald-300">
                      <TrendingUp className="w-3.5 h-3.5" />
                      ต้นทุนรวม ฿{formatCurrency(totals.total_cost)} • กำไรขั้นต้น (ภายใน):
                    </span>
                    <span className="font-mono font-bold tabular-nums text-emerald-300">
                      ฿{formatCurrency(totals.gross_profit)} ({totals.margin_percent.toFixed(1)}%)
                    </span>
                  </div>
                )}
              </div>
              )}
            </div>
          </div>
          </div>

          {/* Sticky Modal Footer inside form */}
          <div className="shrink-0 px-4 py-2 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button type="button" onClick={requestClose} className="btn-secondary">
                ยกเลิก
              </button>
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
                <span>รวมทั้งสิ้น <strong className="font-mono text-slate-900 tabular-nums">฿{formatCurrency(displayTotals.grand_total)}</strong></span>
                <span className="text-slate-300">|</span>
                <span>รับสุทธิ <strong className="font-mono text-emerald-700 tabular-nums">฿{formatCurrency(displayTotals.net_receivable)}</strong></span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!isEdit && docType === 'QT' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmit(null, 'ร่าง')}
                  className="btn-secondary"
                >
                  <Save className="w-3.5 h-3.5" />
                  บันทึกร่างไว้ก่อน
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="btn-primary bg-emerald-600 hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : `บันทึก${typeMeta.label}`}
              </button>
            </div>
          </div>
        </form>
      </div>
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
