import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import {
  Package,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Tag,
  Layers,
  Wrench,
  CheckCircle2,
  Ban,
  TrendingUp,
  Download,
  Upload,
  FileSpreadsheet,
  FileText,
  Truck,
  Box,
  History,
  Image as ImageIcon,
  ShieldCheck,
  AlertTriangle,
  Barcode,
  Printer,
  Camera,
  Sparkles
} from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import BulkActionBar, { useBulkSelection, runBulkActions } from '../../../client/src/components/BulkActionBar';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import { fetchSalePartners, notifyCentralUpdate } from '../../../client/src/utils/centralData';
import { generateCode128Svg, generateEan13Barcode } from '../utils/barcodeSvg';
import BarcodeLabelPrintModal from '../components/BarcodeLabelPrintModal';

const ITEM_TYPE_META = {
  product: { label: 'สินค้า (ฮาร์ดแวร์/ครุภัณฑ์)', short: 'สินค้า', badge: 'bg-sky-50 text-sky-700 border-sky-200', icon: Package },
  service: { label: 'บริการ / ติดตั้ง / MA', short: 'บริการ', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Wrench },
  bundle: { label: 'ชุดสินค้า / BOQ', short: 'ชุด BOQ', badge: 'bg-violet-50 text-violet-700 border-violet-200', icon: Layers }
};

const EMPTY_FORM = {
  product_code: '',
  sku: '',
  item_type: 'product',
  category: '',
  sub_category: '',
  brand: '',
  model: '',
  part_number: '',
  tags: '',
  name: '',
  description: '',
  unit: 'เครื่อง',
  cost_price: '',
  sale_price: '',
  gov_price: '',
  wholesale_price: '',
  gov_ref_code: '',
  gov_ref_price: '',
  vat_mode: 'vat7',
  default_wht_rate: '0',
  warranty_months: '12',
  warranty_terms: '',
  track_serial: false,
  track_stock: false,
  stock_qty: '0',
  min_stock_qty: '0',
  warehouse_location: '',
  image_data: '',
  revenue_account_code: '41101',
  expense_account_code: '51111',
  barcode: '',
  notes: '',
  is_active: true
};

export default function ProductsPage({ currentUser, notify }) {
  const canWrite = hasPerm(currentUser, 'can_write_sale');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canViewCost = hasPerm(currentUser, 'view_cost_margin');
  const canExport = hasPerm(currentUser, 'can_export');

  const [products, setProducts] = useState([]);
  const [partners, setPartners] = useState([]);
  const [summary, setSummary] = useState({ total: 0, active_count: 0, product_count: 0, service_count: 0, bundle_count: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const tableContainerRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableContainerRef, {
    rowHeight: 54,
    headerHeight: 40,
    minRows: 5,
    maxRows: 22,
    mobilePageSize: 15
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('general'); // 'general' | 'pricing' | 'vendors_boq' | 'stock_history'
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [detailData, setDetailData] = useState(null);
  const [vendorsList, setVendorsList] = useState([]);
  const [bundleItems, setBundleItems] = useState([]);
  const [stockMove, setStockMove] = useState({ movement_type: 'IN', qty: '', unit_cost: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulk = useBulkSelection(products);
  const [aiGenBusy, setAiGenBusy] = useState(false);
  const [aiGenMeta, setAiGenMeta] = useState(null);
  const [masterOptions, setMasterOptions] = useState({
    item_types: [
      { value: 'product', label: 'สินค้า (ฮาร์ดแวร์/ครุภัณฑ์)', locked: true },
      { value: 'service', label: 'งานบริการ / ติดตั้ง / MA', locked: true },
      { value: 'bundle', label: 'ชุดสินค้า / BOQ โครงการ', locked: true }
    ],
    categories: [],
    units: ['เครื่อง', 'ชุด', 'ชิ้น', 'งาน'],
    brands: [],
    warranty_terms: ['On-Site NBD', 'On-Site 24x7', 'Carry-in', 'Next Business Day (NBD)', 'Return to Bench (RTB)', 'Advance Replacement', 'Limited Lifetime', 'ไม่มีประกัน']
  });
  const [optionManager, setOptionManager] = useState(null); // { key, title }
  const [newOptionValue, setNewOptionValue] = useState('');

  const [excelModal, setExcelModal] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [importingExcel, setImportingExcel] = useState(false);

  const [labelProduct, setLabelProduct] = useState(null);
  const [quickScanCode, setQuickScanCode] = useState('');
  const [cameraTarget, setCameraTarget] = useState(null); // null | 'quick' | 'form'
  const videoRef = useRef(null);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (typeFilter !== 'all') qs.set('item_type', typeFilter);
      if (categoryFilter) qs.set('category', categoryFilter);
      if (activeOnly) qs.set('active_only', '1');
      const res = await apiRequest(`/api/products?${qs.toString()}`);
      setProducts(res.data || []);
      if (res.summary) setSummary(res.summary);
      if (Array.isArray(res.categories)) setCategories(res.categories);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, categoryFilter, activeOnly, notify]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchProducts();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchProducts]);

  useEffect(() => {
    fetchSalePartners({ activeOnly: true }).then(setPartners).catch(() => {});
    apiRequest('/api/products/master-options')
      .then((res) => {
        if (res?.options) setMasterOptions(res.options);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, categoryFilter, activeOnly, pageSize]);

  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return products.slice(start, start + pageSize);
  }, [products, page, pageSize]);

  const formBarcodePreviewSvg = useMemo(() => {
    const code = String(form.barcode || form.sku || form.product_code || '').trim();
    if (!code) return '';
    return generateCode128Svg(code, { height: 34, barWidth: 1.35, quietZone: 6, showText: true, fontSize: 10 });
  }, [form.barcode, form.sku, form.product_code]);

  async function handleQuickBarcodeLookup(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    setQuickScanCode('');
    try {
      const res = await apiRequest(`/api/products/by-barcode/${encodeURIComponent(code)}`);
      if (res?.data) {
        notify?.(`พบรหัส ${code}: ${res.data.name}`);
        openEditModal(res.data);
      }
    } catch (err) {
      if (canWrite && String(err.message || '').includes('ไม่พบสินค้า')) {
        notify?.(`ยังไม่พบบาร์โค้ด "${code}" — เปิดฟอร์มเพิ่มสินค้าใหม่ให้แล้ว`);
        openAddModal('product', code);
      } else {
        notify?.(err.message || `ไม่พบบาร์โค้ด "${code}"`, 'error');
      }
    }
  }

  useEffect(() => {
    if (!cameraTarget) return undefined;
    if (typeof window === 'undefined' || !('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      notify?.('เบราว์เซอร์/HTTP นี้ไม่รองรับกล้องสแกนบาร์โค้ด — สามารถใช้เครื่องยิงบาร์โค้ด USB หรือพิมพ์รหัสได้ทันที', 'info');
      setCameraTarget(null);
      return undefined;
    }
    let cancelled = false;
    let stream = null;
    let rafId = 0;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code']
        });
        const tick = async () => {
          if (cancelled) return;
          try {
            if (videoRef.current && videoRef.current.readyState >= 2) {
              const found = await detector.detect(videoRef.current);
              const raw = found?.[0]?.rawValue?.trim();
              if (raw) {
                const target = cameraTarget;
                setCameraTarget(null);
                if (target === 'form') {
                  setForm((prev) => ({ ...prev, barcode: raw }));
                  notify?.(`สแกนบาร์โค้ดสำเร็จ: ${raw}`);
                } else {
                  handleQuickBarcodeLookup(raw);
                }
                return;
              }
            }
          } catch {}
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          notify?.(`ไม่สามารถเปิดกล้องได้: ${err.message}`, 'error');
          setCameraTarget(null);
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraTarget]);

  async function loadProductDetail(id) {
    try {
      const res = await apiRequest(`/api/products/${id}/detail`);
      const d = res.data;
      setDetailData(d);
      setVendorsList(
        (d.vendors || []).map((v) => ({
          partner_id: String(v.partner_id),
          vendor_sku: v.vendor_sku || '',
          cost_price: String(v.cost_price ?? 0),
          lead_time_days: String(v.lead_time_days ?? 3),
          is_preferred: Boolean(v.is_preferred),
          notes: v.notes || ''
        }))
      );
      setBundleItems(
        (d.bundle_items || []).map((b) => ({
          child_product_id: String(b.child_product_id),
          qty: String(b.qty ?? 1),
          notes: b.notes || ''
        }))
      );
    } catch {}
  }

  async function openAddModal(presetType = 'product', presetBarcode = '') {
    setEditId(null);
    setDetailData(null);
    setVendorsList([]);
    setBundleItems([]);
    setAiGenMeta(null);
    setModalTab('general');
    let nextCode = '';
    try {
      const res = await apiRequest(`/api/products/next-code?item_type=${presetType}`);
      nextCode = res.product_code || res.sku || '';
    } catch {}
    setForm({
      ...EMPTY_FORM,
      item_type: presetType,
      unit: presetType === 'service' ? 'งาน' : presetType === 'bundle' ? 'ชุด' : 'เครื่อง',
      default_wht_rate: presetType === 'service' ? '3' : '0',
      revenue_account_code: presetType === 'service' ? '41201' : '41101',
      expense_account_code: presetType === 'service' ? '51210' : '51111',
      product_code: nextCode,
      sku: '',
      barcode: presetBarcode || ''
    });
    setModalOpen(true);
  }

  async function handleBulkProductActive(nextActive) {
    const targets = products.filter((p) => bulk.selectedSet.has(p.id));
    if (!targets.length) return;
    setBulkBusy(true);
    const { okCount, failCount, firstError } = await runBulkActions(targets, (p) =>
      apiRequest(`/api/products/${p.id}`, {
        method: 'PUT',
        body: { ...p, is_active: nextActive ? 1 : 0 }
      })
    );
    setBulkBusy(false);
    if (okCount > 0) {
      notify(`${nextActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}สินค้า ${okCount} รายการแล้ว`);
      notifyCentralUpdate('PRODUCTS');
      bulk.clear();
      fetchProducts();
    }
    if (failCount > 0) notify(`ไม่สำเร็จ ${failCount} รายการ: ${firstError}`, 'error');
  }

  async function handleBulkProductDelete() {
    if (!canDelete) return;
    const targets = products.filter((p) => bulk.selectedSet.has(p.id));
    if (!targets.length) return;
    if (!window.confirm(`ยืนยันการลบสินค้า/บริการที่เลือก ${targets.length} รายการ ?`)) return;
    setBulkBusy(true);
    const { okCount, failCount, firstError } = await runBulkActions(targets, (p) =>
      apiRequest(`/api/products/${p.id}`, { method: 'DELETE' })
    );
    setBulkBusy(false);
    if (okCount > 0) {
      notify(`ลบสินค้า/บริการเรียบร้อยแล้ว ${okCount} รายการ`);
      notifyCentralUpdate('PRODUCTS');
      bulk.clear();
      fetchProducts();
    }
    if (failCount > 0) notify(`ลบไม่สำเร็จ ${failCount} รายการ: ${firstError}`, 'error');
  }

  async function openEditModal(item) {
    setEditId(item.id);
    setAiGenMeta(null);
    setModalTab('general');
    setForm({
      product_code: item.product_code || '',
      sku: item.sku || '',
      item_type: item.item_type || 'product',
      category: item.category || '',
      sub_category: item.sub_category || '',
      brand: item.brand || '',
      model: item.model || '',
      part_number: item.part_number || '',
      tags: item.tags || '',
      name: item.name || '',
      description: item.description || '',
      unit: item.unit || 'หน่วย',
      cost_price: item.cost_price !== undefined && item.cost_price !== null ? String(item.cost_price) : '0',
      sale_price: item.sale_price !== undefined && item.sale_price !== null ? String(item.sale_price) : '0',
      gov_price: String(item.gov_price ?? 0),
      wholesale_price: String(item.wholesale_price ?? 0),
      gov_ref_code: item.gov_ref_code || '',
      gov_ref_price: String(item.gov_ref_price ?? 0),
      vat_mode: item.vat_mode || 'vat7',
      default_wht_rate: String(item.default_wht_rate ?? 0),
      warranty_months: String(item.warranty_months ?? 12),
      warranty_terms: item.warranty_terms || '',
      track_serial: Boolean(item.track_serial),
      track_stock: Boolean(item.track_stock),
      stock_qty: String(item.stock_qty ?? 0),
      min_stock_qty: String(item.min_stock_qty ?? 0),
      warehouse_location: item.warehouse_location || '',
      image_data: item.image_data || '',
      revenue_account_code: item.revenue_account_code || '41101',
      expense_account_code: item.expense_account_code || '51111',
      barcode: item.barcode || '',
      notes: item.notes || '',
      is_active: Boolean(item.is_active)
    });
    setModalOpen(true);
    loadProductDetail(item.id);
  }

  async function handleTypeChangeInForm(nextType) {
    setForm((prev) => ({
      ...prev,
      item_type: nextType,
      unit:
        !editId && (prev.unit === 'เครื่อง' || prev.unit === 'งาน' || prev.unit === 'ชุด' || prev.unit === 'หน่วย')
          ? nextType === 'service'
            ? 'งาน'
            : nextType === 'bundle'
            ? 'ชุด'
            : 'เครื่อง'
          : prev.unit,
      default_wht_rate: !editId ? (nextType === 'service' ? '3' : '0') : prev.default_wht_rate,
      revenue_account_code: !editId ? (nextType === 'service' ? '41201' : '41101') : prev.revenue_account_code,
      expense_account_code: !editId ? (nextType === 'service' ? '51210' : '51111') : prev.expense_account_code
    }));
    if (!editId) {
      try {
        const res = await apiRequest(`/api/products/next-code?item_type=${nextType}`);
        const code = res.product_code || res.sku || '';
        if (code) setForm((prev) => ({ ...prev, product_code: code }));
      } catch {}
    }
  }

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      notify?.('รูปภาพต้องมีขนาดไม่เกิน 1.5 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((prev) => ({ ...prev, image_data: String(reader.result || '') }));
    reader.readAsDataURL(file);
  }

  async function handleSpecUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !editId) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiRequest(`/api/products/${editId}/spec-file`, { method: 'POST', body: fd });
      notify?.(`อัปโหลดสเปก "${res.spec_file_name}" เรียบร้อย`);
      loadProductDetail(editId);
      fetchProducts();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function saveMasterOptions(nextOptions) {
    try {
      const res = await apiRequest('/api/products/master-options', {
        method: 'PUT',
        body: nextOptions
      });
      if (res?.options) setMasterOptions(res.options);
      return res?.options || nextOptions;
    } catch (err) {
      notify(err.message || 'ไม่สามารถบันทึกตัวเลือกได้', 'error');
      return null;
    }
  }

  async function handleAddMasterOption(e) {
    e.preventDefault();
    if (!optionManager) return;
    const raw = newOptionValue.trim();
    if (!raw) return;
    const { key } = optionManager;

    if (key === 'item_types') {
      const exists = masterOptions.item_types.some((t) => t.value.toLowerCase() === raw.toLowerCase() || t.label === raw);
      if (exists) {
        notify('มีรายการนี้อยู่แล้ว', 'error');
        return;
      }
      const next = {
        ...masterOptions,
        item_types: [...masterOptions.item_types, { value: raw, label: raw, locked: false }]
      };
      const saved = await saveMasterOptions(next);
      if (saved) {
        setNewOptionValue('');
        handleTypeChangeInForm(raw);
        notify(`เพิ่มประเภท "${raw}" แล้ว`);
      }
      return;
    }

    const list = Array.isArray(masterOptions[key]) ? masterOptions[key] : [];
    const normalized = key === 'brands' ? raw.toUpperCase() : raw;
    if (list.some((v) => v.toLowerCase() === normalized.toLowerCase())) {
      notify('มีรายการนี้อยู่แล้ว', 'error');
      return;
    }
    const next = { ...masterOptions, [key]: [...list, normalized] };
    const saved = await saveMasterOptions(next);
    if (saved) {
      setNewOptionValue('');
      const fieldMap = { categories: 'category', units: 'unit', brands: 'brand', warranty_terms: 'warranty_terms' };
      const field = fieldMap[key];
      if (field) setForm((prev) => ({ ...prev, [field]: normalized }));
      notify(`เพิ่ม "${normalized}" แล้ว`);
    }
  }

  async function handleDeleteMasterOption(key, targetValue) {
    if (key === 'item_types') {
      const targetObj = masterOptions.item_types.find((t) => t.value === targetValue);
      if (targetObj?.locked) return;
      const next = {
        ...masterOptions,
        item_types: masterOptions.item_types.filter((t) => t.value !== targetValue)
      };
      const saved = await saveMasterOptions(next);
      if (saved) {
        if (form.item_type === targetValue) handleTypeChangeInForm('product');
        notify('ลบรายการแล้ว');
      }
      return;
    }
    const next = {
      ...masterOptions,
      [key]: (masterOptions[key] || []).filter((v) => v !== targetValue)
    };
    const saved = await saveMasterOptions(next);
    if (saved) {
      const fieldMap = { categories: 'category', units: 'unit', brands: 'brand', warranty_terms: 'warranty_terms' };
      const field = fieldMap[key];
      if (field && form[field] === targetValue) {
        setForm((prev) => ({ ...prev, [field]: '' }));
      }
      notify(`ลบ "${targetValue}" แล้ว`);
    }
  }

  function handleCleanFormatSpec() {
    const raw = String(form.description || '').trim();
    if (!raw) {
      notify('กรุณาวางข้อความสเปคในช่องรายละเอียดก่อนกดจัดรูป', 'error');
      return;
    }
    // Insert line breaks before common distributor spec labels if pasted as a single paragraph
    const labels = [
      'Processor', 'CPU', 'Chipset', 'Graphics', 'Main Memory', 'Memory Slot', 'Memory',
      'Storage Slot', 'Storage', 'Optical Disk Drive', 'CardReader', 'Card Reader',
      'Audio Jack', 'Audio', 'Network', 'Wireless', 'Bluetooth', 'Power Supply', 'PSU',
      'Operating System', 'OS', 'AI Engine', 'Front I/O Ports', 'Rear I/O Ports', 'Ports', 'Port',
      'Expansion Slots', 'Keyboard', 'Mouse', 'Package Dimension', 'Dimension',
      'Net Weight', 'Gross Weight', 'Volume', 'Warranty', 'การรับประกัน'
    ];
    let normalized = raw.replace(/\r\n/g, '\n');
    const labelRegex = new RegExp(`(?<!^|\\n)\\s+(?=(?:${labels.map(l => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\s*[:\\-]|\\s+[A-Za-z0-9]))`, 'g');
    normalized = normalized.replace(labelRegex, '\n');

    const skipNoise = /^(?:Package Dimension|Gross Weight|Net Weight|Volume\s*\(|CardReader\s+None|Optical Disk Drive\s+None|Chipset\s+N\/A)/i;
    const lines = normalized
      .split('\n')
      .map((l) => l.replace(/^[\s•\-*]+|^\s*\d+[.)]\s*/, '').trim())
      .filter((l) => l && !skipNoise.test(l) && !/^(?:None|N\/A|-)$/i.test(l));

    if (!lines.length) {
      notify('ไม่พบข้อความสเปคที่จัดรูปได้', 'error');
      return;
    }
    const formatted = lines.map((l, idx) => `${idx + 1}. ${l}`).join('\n');
    setForm((prev) => ({ ...prev, description: formatted }));
    notify(`จัดรูปสเปค ${lines.length} ข้อเรียบร้อยแล้ว`);
  }

  async function handleAiGenSpec() {
    if (!form.sku?.trim() && !form.part_number?.trim() && !(form.brand?.trim() && form.model?.trim()) && !form.model?.trim()) {
      notify('กรุณากรอก ยี่ห้อ (Brand) + รุ่น (Model) หรือ รหัสสินค้า (SKU) ก่อนกด AI Gen', 'error');
      return;
    }
    setAiGenBusy(true);
    try {
      const res = await apiRequest('/api/products/ai-gen-spec', {
        method: 'POST',
        body: {
          brand: form.brand,
          model: form.model,
          sku: form.sku,
          part_number: form.part_number,
          item_type: form.item_type,
          name: form.name
        }
      });
      setForm((prev) => ({
        ...prev,
        name: prev.name?.trim() ? prev.name : res.suggested_name || prev.name,
        description: res.description || prev.description
      }));
      setAiGenMeta({
        sources: Array.isArray(res.sources) ? res.sources : [],
        warranty_found: Boolean(res.warranty_found),
        model_used: res.model_used || ''
      });
      if (res.sources?.length > 0) {
        notify(`สร้างสเปค ${res.specs?.length || 0} ข้อจากเว็บไซต์ผู้ผลิตเรียบร้อยแล้ว`);
      } else {
        notify('สร้างสเปคเบื้องต้นแล้ว แต่ไม่พบหน้าเว็บผู้ผลิตโดยตรง (การรับประกันระบุ N/A)', 'error');
      }
    } catch (err) {
      notify(err.message || 'ไม่สามารถสร้างสเปคด้วย AI ได้', 'error');
    } finally {
      setAiGenBusy(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      notify?.('กรุณากรอกชื่อสินค้า / บริการ', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        cost_price: Number(form.cost_price) || 0,
        sale_price: Number(form.sale_price) || 0,
        gov_price: Number(form.gov_price) || 0,
        wholesale_price: Number(form.wholesale_price) || 0,
        gov_ref_price: Number(form.gov_ref_price) || 0,
        default_wht_rate: Number(form.default_wht_rate) || 0,
        warranty_months: Number(form.warranty_months) || 0,
        stock_qty: Number(form.stock_qty) || 0,
        min_stock_qty: Number(form.min_stock_qty) || 0
      };
      let targetId = editId;
      if (editId) {
        await apiRequest(`/api/products/${editId}`, { method: 'PUT', body: payload });
      } else {
        const res = await apiRequest('/api/products', { method: 'POST', body: payload });
        targetId = res.data?.id;
      }

      if (targetId && vendorsList.length > 0) {
        await apiRequest(`/api/products/${targetId}/vendors`, {
          method: 'PUT',
          body: {
            vendors: vendorsList.map((v) => ({
              ...v,
              partner_id: parseInt(v.partner_id, 10),
              cost_price: Number(v.cost_price) || 0,
              lead_time_days: Number(v.lead_time_days) || 3
            }))
          }
        });
      }
      if (targetId && form.item_type === 'bundle') {
        await apiRequest(`/api/products/${targetId}/bundle-items`, {
          method: 'PUT',
          body: {
            items: bundleItems.map((b) => ({
              child_product_id: parseInt(b.child_product_id, 10),
              qty: Number(b.qty) || 1,
              notes: b.notes || ''
            })),
            recalculate_bundle_price: bundleItems.length > 0 && Number(form.sale_price) === 0
          }
        });
      }

      notify?.(editId ? 'บันทึกการแก้ไขสินค้า / บริการเรียบร้อยแล้ว' : 'เพิ่มสินค้า / บริการใหม่เรียบร้อยแล้ว');
      setModalOpen(false);
      notifyCentralUpdate('PRODUCTS');
      fetchProducts();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleStockAdjustment() {
    if (!editId) return;
    if (stockMove.movement_type !== 'ADJUST' && (!stockMove.qty || Number(stockMove.qty) <= 0)) {
      notify?.('กรุณากรอกจำนวนสินค้ามากกว่า 0', 'error');
      return;
    }
    try {
      const res = await apiRequest(`/api/products/${editId}/stock-movements`, {
        method: 'POST',
        body: {
          movement_type: stockMove.movement_type,
          qty: Number(stockMove.qty) || 0,
          unit_cost: Number(stockMove.unit_cost) || Number(form.cost_price) || 0,
          notes: stockMove.notes || 'ปรับสต็อกหน้าข้อมูลสินค้า'
        }
      });
      notify?.(`ปรับสต็อกเรียบร้อย (คงเหลือ ${res.balance_after})`);
      setForm((p) => ({ ...p, track_stock: true, stock_qty: String(res.balance_after) }));
      setStockMove({ movement_type: 'IN', qty: '', unit_cost: '', notes: '' });
      loadProductDetail(editId);
      fetchProducts();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`ต้องการลบ "${item.product_code || item.sku} - ${item.name}" หรือไม่?`)) return;
    try {
      await apiRequest(`/api/products/${item.id}`, { method: 'DELETE' });
      notify?.('ลบรายการสินค้า / บริการเรียบร้อยแล้ว');
      notifyCentralUpdate('PRODUCTS');
      fetchProducts();
    } catch (err) {
      notify?.(err.message, 'error');
    }
  }

  async function handleImportExcel(e) {
    e.preventDefault();
    if (!excelFile) return;
    setImportingExcel(true);
    try {
      const fd = new FormData();
      fd.append('file', excelFile);
      const res = await apiRequest('/api/products/import-excel', { method: 'POST', body: fd });
      notify?.(`นำเข้าสำเร็จ: เพิ่มใหม่ ${res.created} รายการ, อัปเดต ${res.updated} รายการ`);
      setExcelModal(false);
      setExcelFile(null);
      notifyCentralUpdate('PRODUCTS');
      fetchProducts();
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setImportingExcel(false);
    }
  }

  const formCost = Number(form.cost_price) || 0;
  const formSale = Number(form.sale_price) || 0;
  const formProfit = formSale - formCost;
  const formMargin = formSale > 0 ? (formProfit / formSale) * 100 : 0;

  return (
    <div className="page-fit-hd">
      {/* Compact Header & CTA */}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-violet-600" />
            ทะเบียนสินค้า บริการ และชุด BOQ (ข้อมูลกลาง)
          </h1>
          <p className="text-xs text-slate-500">
            คลังสินค้า สเปก/ราคากลาง ราคาขาย 3 ระดับ ซัพพลายเออร์ ชุด BOQ และสต็อก เชื่อมตรง PPIT Sale
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <HeaderActionsDropdown
            label="จัดการ / นำเข้า-ส่งออก"
            items={[
              {
                id: 'export_excel',
                label: 'ส่งออก Excel',
                icon: Download,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: () => openWithTicket('/api/products/export').catch((e) => notify?.(e.message, 'error'))
              },
              {
                id: 'import_excel',
                label: 'นำเข้า Excel',
                icon: FileSpreadsheet,
                iconClassName: 'text-violet-600',
                hidden: !canWrite,
                onClick: () => setExcelModal(true)
              },
              {
                id: 'add_bundle',
                label: '+ ชุด BOQ',
                icon: Layers,
                iconClassName: 'text-violet-600',
                variant: 'accent',
                hidden: !canWrite,
                onClick: () => openAddModal('bundle')
              },
              {
                id: 'add_product',
                label: 'เพิ่มสินค้า / บริการ',
                icon: Plus,
                variant: 'primary',
                hidden: !canWrite,
                onClick: () => openAddModal('product')
              }
            ]}
          />
        </div>
      </div>

      {/* Compact 4-KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-violet-500 px-3.5 py-2.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">รายการทั้งหมด</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">{summary.total || 0}</div>
          </div>
          <div className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
            <Tag className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 px-3.5 py-2.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">สินค้า / ครุภัณฑ์</div>
            <div className="text-lg font-bold text-sky-700 tabular-nums">{summary.product_count || 0}</div>
          </div>
          <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
            <Package className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 px-3.5 py-2.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">งานบริการ / ติดตั้ง</div>
            <div className="text-lg font-bold text-emerald-700 tabular-nums">{summary.service_count || 0}</div>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Wrench className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-indigo-500 px-3.5 py-2.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">ชุด BOQ / พร้อมใช้งาน</div>
            <div className="text-lg font-bold text-indigo-700 tabular-nums">
              {summary.bundle_count || 0} <span className="text-xs font-medium text-slate-400">({summary.active_count || 0} เปิด)</span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200/80 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {[
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'product', label: 'สินค้า' },
              { id: 'service', label: 'บริการ' },
              { id: 'bundle', label: 'ชุด BOQ' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  typeFilter === t.id ? 'bg-violet-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            <div className="relative min-w-[200px] max-w-xs flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหา รหัสสินค้า, SKU, บาร์โค้ด, ชื่อ, รายละเอียด..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="relative w-44">
              <Barcode className="w-3.5 h-3.5 text-violet-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickScanCode}
                onChange={(e) => setQuickScanCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleQuickBarcodeLookup(quickScanCode);
                  }
                }}
                placeholder="ยิงบาร์โค้ด (Enter)"
                title="สแกนด้วยเครื่องยิงบาร์โค้ด USB เพื่อเปิดแก้ไขหรือเพิ่มสินค้าใหม่อัตโนมัติ"
                className="w-full pl-8 pr-7 py-1.5 text-xs font-mono rounded-xl border border-violet-200 bg-violet-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="button"
                onClick={() => setCameraTarget('quick')}
                title="สแกนบาร์โค้ดด้วยกล้อง"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-violet-700 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            {categories.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer"
              >
                <option value="">ทุกหมวดหมู่</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="rounded border-slate-300 text-violet-600"
              />
              เฉพาะใช้งาน
            </label>
          </div>
        </div>

        {(canWrite || canDelete) && (
          <div className="px-3.5 pt-2">
            <BulkActionBar
              count={bulk.count}
              totalFiltered={products.length}
              onSelectAllFiltered={bulk.selectAll}
              onClear={bulk.clear}
            >
              {canWrite && (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkProductActive(true)}
                    className="btn-secondary py-1! px-2.5! min-h-7! text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> เปิดใช้งาน
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulkProductActive(false)}
                    className="btn-secondary py-1! px-2.5! min-h-7! text-slate-700 border-slate-300 hover:bg-slate-100"
                  >
                    <Ban className="w-3.5 h-3.5" /> ปิดใช้งาน
                  </button>
                </>
              )}
              {canDelete && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkProductDelete}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ลบที่เลือก ({bulk.count})
                </button>
              )}
            </BulkActionBar>
          </div>
        )}

        <div ref={tableContainerRef} className="table-fit-hd">
          {/* Mobile Card View (< 640px) */}
          <div className="sm:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">กำลังโหลดทะเบียนสินค้า...</div>
            ) : pagedRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                ยังไม่มีรายการสินค้า/บริการ กดปุ่ม "+ เพิ่มสินค้า / บริการ" เพื่อเริ่มต้น
              </div>
            ) : (
              pagedRows.map((item) => {
                const meta = ITEM_TYPE_META[item.item_type] || ITEM_TYPE_META.product;
                const salePrice = Number(item.sale_price) || 0;
                const lowStock = Boolean(item.track_stock) && Number(item.stock_qty) <= Number(item.min_stock_qty || 0);
                return (
                  <div key={`m-prd-${item.id}`} className="p-3.5 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-xs text-violet-700">{item.product_code || item.sku}</span>
                          {item.brand && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600">
                              {item.brand}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 mt-0.5 line-clamp-2">{item.name}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${meta.badge}`}>
                        {meta.short}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <div>
                        {item.track_stock ? (
                          <span className={`font-semibold ${lowStock ? 'text-rose-600' : 'text-emerald-700'}`}>
                            สต็อก {item.stock_qty} {item.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">ตามสั่งซื้อ</span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-sm text-slate-900">฿{formatCurrency(salePrice)}</span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setLabelProduct(item)}
                        className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-4 h-4" /> บาร์โค้ด
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" /> แก้ไข
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <table className="hidden sm:table w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                {(canWrite || canDelete) && (
                  <th className="py-2 px-2.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={bulk.isPageAllSelected(pagedRows)}
                      onChange={() => bulk.togglePage(pagedRows)}
                      aria-label="เลือกทั้งหมดในหน้านี้"
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-2 px-3.5 w-36">รหัสสินค้า / SKU</th>
                <th className="py-2 px-3">รายการสินค้า / รายละเอียด</th>
                <th className="py-2 px-3 w-22">ประเภท</th>
                <th className="py-2 px-3 w-26 text-center">ประกัน / สเปก</th>
                <th className="py-2 px-3 w-24 text-center">สต็อก</th>
                {canViewCost && <th className="py-2 px-3 text-right w-26">ทุน/หน่วย</th>}
                <th className="py-2 px-3 text-right w-32">ราคาขาย (มาตรฐาน/รัฐ)</th>
                {canViewCost && <th className="py-2 px-3 text-right w-20">กำไร</th>}
                <th className="py-2 px-3.5 text-right w-22">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={canViewCost ? 9 : 7} className="py-10 text-center text-slate-400">
                    กำลังโหลดทะเบียนสินค้า...
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={canViewCost ? 9 : 7} className="py-10 text-center text-slate-400">
                    ยังไม่มีรายการสินค้า/บริการ กดปุ่ม "+ เพิ่มสินค้า / บริการ" เพื่อเริ่มต้น
                  </td>
                </tr>
              ) : (
                pagedRows.map((item) => {
                  const meta = ITEM_TYPE_META[item.item_type] || ITEM_TYPE_META.product;
                  const salePrice = Number(item.sale_price) || 0;
                  const govPrice = Number(item.gov_price) || 0;
                  const costPrice = Number(item.cost_price) || 0;
                  const margin = salePrice > 0 ? ((salePrice - costPrice) / salePrice) * 100 : 0;
                  const lowStock = Boolean(item.track_stock) && Number(item.stock_qty) <= Number(item.min_stock_qty || 0);
                  return (
                    <tr key={item.id} className={`hover:bg-violet-50/40 transition ${bulk.selectedSet.has(item.id) ? 'bg-indigo-50/50' : ''}`}>
                      {(canWrite || canDelete) && (
                        <td className="py-2 px-2.5 align-middle text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={bulk.selectedSet.has(item.id)}
                            onChange={() => bulk.toggleOne(item.id)}
                            aria-label={`เลือก ${item.name}`}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3.5 align-middle">
                        <div className="font-mono font-semibold text-violet-700">{item.product_code || item.sku}</div>
                        {item.sku && item.product_code !== item.sku && (
                          <div className="text-[10px] font-mono text-slate-600 truncate max-w-[130px]" title={`SKU: ${item.sku}`}>
                            SKU: {item.sku}
                          </div>
                        )}
                        {item.barcode && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 max-w-[130px] truncate" title={`บาร์โค้ด: ${item.barcode}`}>
                            <Barcode className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                            <span className="truncate">{item.barcode}</span>
                          </div>
                        )}
                        <div>
                          {!item.is_active ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-rose-600 font-medium">
                              <Ban className="w-2.5 h-2.5" /> ปิดใช้
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-medium">
                              <CheckCircle2 className="w-2.5 h-2.5" /> ใช้งาน
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle max-w-xs">
                        <div className="flex items-center gap-2">
                          {item.image_data && (
                            <img src={item.image_data} alt="" className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{item.name}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {[item.brand, item.model, item.part_number, item.description].filter(Boolean).join(' • ') || item.category || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badge}`}>
                          {meta.short}
                        </span>
                      </td>
                      <td className="py-2 px-3 align-middle text-center text-[11px]">
                        <div className="text-slate-700 font-medium">{item.warranty_months ?? 12} เดือน</div>
                        {item.spec_file_path && (
                          <span className="text-[10px] text-indigo-600 font-semibold">มี PDF สเปก</span>
                        )}
                      </td>
                      <td className="py-2 px-3 align-middle text-center">
                        {item.track_stock ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              lowStock
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {lowStock && <AlertTriangle className="w-2.5 h-2.5" />}
                            {item.stock_qty} {item.unit}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">ตามสั่งซื้อ</span>
                        )}
                      </td>
                      {canViewCost && (
                        <td className="py-2 px-3 align-middle text-right font-mono tabular-nums text-slate-500">
                          ฿{formatCurrency(costPrice)}
                        </td>
                      )}
                      <td className="py-2 px-3 align-middle text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">฿{formatCurrency(salePrice)}</div>
                        {govPrice > 0 && (
                          <div className="text-[10px] text-sky-700">รัฐ: ฿{formatCurrency(govPrice)}</div>
                        )}
                      </td>
                      {canViewCost && (
                        <td className="py-2 px-3 align-middle text-right tabular-nums">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              margin >= 20
                                ? 'bg-emerald-50 text-emerald-700'
                                : margin > 0
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {margin.toFixed(1)}%
                          </span>
                        </td>
                      )}
                      <td className="py-2 px-3.5 align-middle text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setLabelProduct(item)}
                            title="พิมพ์สติกเกอร์บาร์โค้ด"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="แก้ไข / ดูรายละเอียด"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              title="ลบ"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={products.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          autoFit
          compact
        />
      </div>

      {/* 4-Tab Comprehensive Product Modal */}
      {modalOpen && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="ข้อมูลสินค้า / บริการ">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-lg animate-modal-in">
            <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editId ? `แก้ไขสินค้า / บริการ (${form.product_code || form.sku})` : 'เพิ่มสินค้า / บริการใหม่'}
                </h2>
                <p className="text-xs text-slate-500">จัดการสเปก ราคากลาง ราคา 3 ระดับ ซัพพลายเออร์ ชุด BOQ และสต็อก</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex bg-slate-200/70 p-0.5 rounded-xl text-xs font-semibold">
                  {[
                    { id: 'general', label: '1. สเปก & รูป/PDF', icon: FileText },
                    { id: 'pricing', label: '2. ราคา 3 ระดับ & บัญชี', icon: TrendingUp },
                    { id: 'vendors_boq', label: form.item_type === 'bundle' ? '3. ชุด BOQ & ซัพพลายเออร์' : '3. ซัพพลายเออร์', icon: Truck },
                    ...(editId ? [{ id: 'stock_history', label: '4. สต็อก & ประวัติราคา', icon: Box }] : [])
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setModalTab(t.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer ${
                          modalTab === t.id ? 'bg-white text-violet-700 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* TAB 1: GENERAL & SPEC */}
              {modalTab === 'general' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-3">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">ประเภท *</label>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewOptionValue('');
                              setOptionManager({ key: 'item_types', title: 'จัดการรายการประเภทสินค้า/บริการ' });
                            }}
                            className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            + เพิ่ม/ลบ
                          </button>
                        )}
                      </div>
                      <select
                        value={form.item_type}
                        onChange={(e) => handleTypeChangeInForm(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {masterOptions.item_types.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                        {form.item_type && !masterOptions.item_types.some((t) => t.value === form.item_type) && (
                          <option value={form.item_type}>{form.item_type}</option>
                        )}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-semibold text-violet-700 mb-1 flex items-center justify-between">
                        <span>รหัสสินค้า *</span>
                        <span className="px-1.5 py-0.2 rounded bg-violet-50 border border-violet-200 text-[10px] font-medium">Auto-run</span>
                      </label>
                      <input
                        type="text"
                        value={form.product_code}
                        onChange={(e) => setForm({ ...form, product_code: e.target.value.toUpperCase() })}
                        placeholder="PRD-0001"
                        className="w-full px-3 py-2 text-xs font-mono font-semibold text-violet-800 bg-violet-50/40 rounded-xl border border-violet-300"
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสสินค้า (SKU)</label>
                      <input
                        type="text"
                        value={form.sku}
                        onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                        placeholder="กรอกเอง (ไม่บังคับ)"
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">หมวดหมู่</label>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewOptionValue('');
                              setOptionManager({ key: 'categories', title: 'จัดการรายการหมวดหมู่' });
                            }}
                            className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            + เพิ่ม/ลบ
                          </button>
                        )}
                      </div>
                      <select
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="">— เลือกหมวดหมู่ —</option>
                        {masterOptions.categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        {form.category && !masterOptions.categories.includes(form.category) && (
                          <option value={form.category}>{form.category}</option>
                        )}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">หน่วยนับ</label>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewOptionValue('');
                              setOptionManager({ key: 'units', title: 'จัดการรายการหน่วยนับ' });
                            }}
                            className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            + เพิ่ม/ลบ
                          </button>
                        )}
                      </div>
                      <select
                        value={form.unit}
                        onChange={(e) => setForm({ ...form, unit: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="">— เลือกหน่วยนับ —</option>
                        {masterOptions.units.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                        {form.unit && !masterOptions.units.includes(form.unit) && (
                          <option value={form.unit}>{form.unit}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">ยี่ห้อ (Brand)</label>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewOptionValue('');
                              setOptionManager({ key: 'brands', title: 'จัดการรายการยี่ห้อ (Brand)' });
                            }}
                            className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            + เพิ่ม/ลบ
                          </button>
                        )}
                      </div>
                      <select
                        value={form.brand}
                        onChange={(e) => setForm({ ...form, brand: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="">— เลือกยี่ห้อ —</option>
                        {masterOptions.brands.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                        {form.brand && !masterOptions.brands.includes(form.brand) && (
                          <option value={form.brand}>{form.brand}</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">รุ่น (Model)</label>
                      <input
                        type="text"
                        value={form.model}
                        onChange={(e) => setForm({ ...form, model: e.target.value })}
                        placeholder="ProOne 440 G9..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Part Number / รหัสผู้ผลิต</label>
                      <input
                        type="text"
                        value={form.part_number}
                        onChange={(e) => setForm({ ...form, part_number: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อสินค้า / บริการ *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                      required
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="block text-xs font-semibold text-slate-700">รายละเอียดสเปก (แสดงในใบเสนอราคา)</label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleCleanFormatSpec}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="แยกบรรทัดและตัดข้อมูลขนส่ง/None ออกจากสเปคที่วาง"
                        >
                          จัดรูปสเปคที่วาง
                        </button>
                        <button
                          type="button"
                          disabled={aiGenBusy}
                          onClick={handleAiGenSpec}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-semibold bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 cursor-pointer shadow-xs"
                        >
                          <Sparkles className={`w-3.5 h-3.5 ${aiGenBusy ? 'animate-spin' : ''}`} />
                          {aiGenBusy ? 'กำลังค้นหาเว็บผู้ผลิต & สรุปสเปค...' : 'AI Gen สเปค (7-10 ข้อ + ประกัน)'}
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={7}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="1. หน่วยประมวลผล...&#10;2. หน่วยความจำ...&#10;...&#10;9. การรับประกัน (อ้างอิงจากเจ้าของผลิตภัณฑ์)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 leading-relaxed"
                    />
                    {aiGenMeta && (
                      <div className="mt-2 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-2.5 text-[11px] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-indigo-900">
                            แหล่งอ้างอิงจากเจ้าของผลิตภัณฑ์ ({aiGenMeta.sources.length} แหล่ง)
                            {aiGenMeta.model_used ? ` · ${aiGenMeta.model_used}` : ''}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              aiGenMeta.warranty_found
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {aiGenMeta.warranty_found ? 'พบข้อมูลรับประกันจากผู้ผลิต' : 'ไม่พบข้อมูลประกัน (ระบุ N/A)'}
                          </span>
                        </div>
                        {aiGenMeta.sources.length > 0 ? (
                          <ul className="space-y-0.5 text-indigo-700">
                            {aiGenMeta.sources.map((src, idx) => (
                              <li key={idx} className="truncate">
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:underline"
                                >
                                  {idx + 1}. {src.title || src.url} ({src.url})
                                </a>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-amber-800">
                            ไม่พบหน้าสเปคบนเว็บไซต์ผู้ผลิตโดยตรง กรุณาตรวจสอบสเปคและระบุเงื่อนไขการรับประกันเพิ่มเติม
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Barcode Input + Live Code128 Preview */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-violet-50/40 p-3 rounded-2xl border border-violet-200/80">
                    <div className="sm:col-span-7 space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <Barcode className="w-3.5 h-3.5 text-violet-600" />
                        รหัสบาร์โค้ด (EAN-13 / Code 128 — รองรับเครื่องยิง USB)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          value={form.barcode}
                          onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.preventDefault();
                          }}
                          placeholder="ยิงบาร์โค้ดสินค้าหรือกดสุ่ม EAN-13"
                          className="flex-1 min-w-[160px] px-3 py-1.5 text-xs font-mono rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, barcode: generateEan13Barcode(p.product_code || p.sku) }))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-violet-200 text-violet-700 hover:bg-violet-50 text-[11px] font-semibold cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" /> สุ่ม EAN-13
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, barcode: p.product_code || p.sku || '' }))}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                        >
                          ใช้รหัสสินค้า
                        </button>
                        {form.sku && (
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, barcode: p.sku }))}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                          >
                            ใช้ SKU
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setCameraTarget('form')}
                          title="สแกนบาร์โค้ดด้วยกล้อง"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                        >
                          <Camera className="w-3 h-3" /> กล้อง
                        </button>
                      </div>
                    </div>
                    <div className="sm:col-span-5 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                      <div className="flex-1 min-w-0 text-center">
                        {formBarcodePreviewSvg ? (
                          <div dangerouslySetInnerHTML={{ __html: formBarcodePreviewSvg }} />
                        ) : (
                          <div className="text-[11px] text-slate-400 py-2">กรอกบาร์โค้ดหรือรหัสสินค้าเพื่อดูตัวอย่าง</div>
                        )}
                      </div>
                      {(form.barcode || form.sku || form.product_code) && (
                        <button
                          type="button"
                          onClick={() =>
                            setLabelProduct({
                              ...form,
                              id: editId,
                              sale_price: Number(form.sale_price) || 0
                            })
                          }
                          title="พิมพ์สติกเกอร์บาร์โค้ด"
                          className="shrink-0 inline-flex flex-col items-center justify-center px-2 py-1.5 rounded-lg bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 text-[10px] font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 mb-0.5" />
                          พิมพ์
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-xl bg-white border border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                        {form.image_data ? (
                          <img src={form.image_data} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-slate-300" />
                        )}
                      </div>
                      <div className="space-y-1 text-xs">
                        <div className="font-semibold text-slate-700">รูปภาพสินค้า</div>
                        <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer font-medium">
                          <Upload className="w-3.5 h-3.5" /> เลือกรูปภาพ
                          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                        </label>
                        {form.image_data && (
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, image_data: '' })}
                            className="ml-2 text-rose-600 hover:underline cursor-pointer"
                          >
                            ลบรูป
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="font-semibold text-slate-700">ไฟล์สเปก / Datasheet (PDF)</div>
                      {editId ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer font-medium">
                            <Upload className="w-3.5 h-3.5" /> อัปโหลด PDF สเปก
                            <input type="file" accept=".pdf,image/*" onChange={handleSpecUpload} className="hidden" />
                          </label>
                          {detailData?.spec_file_path && (
                            <button
                              type="button"
                              onClick={() =>
                                openWithTicket(`/api/files?path=${encodeURIComponent(detailData.spec_file_path)}`).catch((err) =>
                                  notify?.(err.message, 'error')
                                )
                              }
                              className="text-indigo-700 underline cursor-pointer truncate max-w-[200px]"
                            >
                              {detailData.spec_file_name || 'เปิดไฟล์สเปก'}
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400">บันทึกสินค้าก่อน จึงจะอัปโหลดไฟล์ PDF สเปกได้</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: MULTI-TIER PRICING, WARRANTY & GL */}
              {modalTab === 'pricing' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50/80 p-4 rounded-2xl border border-slate-200">
                    {canViewCost && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">ราคาทุนมาตรฐาน (บาท)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={form.cost_price}
                          onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                        />
                        {detailData?.last_cost_price > 0 && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            ทุนซื้อล่าสุด: ฿{formatCurrency(detailData.last_cost_price)}
                          </div>
                        )}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ราคาขายมาตรฐาน / เอกชน</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.sale_price}
                        onChange={(e) => setForm({ ...form, sale_price: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-sky-800 mb-1">ราคาราชการ / e-GP</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.gov_price}
                        onChange={(e) => setForm({ ...form, gov_price: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-sky-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ราคาขายส่ง / ตัวแทน</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.wholesale_price}
                        onChange={(e) => setForm({ ...form, wholesale_price: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">ราคากลาง DE / อ้างอิง</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.gov_ref_price}
                        onChange={(e) => setForm({ ...form, gov_ref_price: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสเกณฑ์ราคากลาง</label>
                      <input
                        type="text"
                        value={form.gov_ref_code}
                        onChange={(e) => setForm({ ...form, gov_ref_code: e.target.value })}
                        placeholder="เช่น ICT-69-01"
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    {canViewCost && formSale > 0 && (
                      <div className="sm:col-span-3 flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
                        <span className="text-slate-600">กำไรขั้นต้น (มาตรฐาน vs ทุน):</span>
                        <span className={`font-bold tabular-nums ${formProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                          ฿{formatCurrency(formProfit)} ({formMargin.toFixed(1)}%)
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">VAT</label>
                      <select
                        value={form.vat_mode}
                        onChange={(e) => setForm({ ...form, vat_mode: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="vat7">คิด VAT 7%</option>
                        <option value="exempt">ยกเว้น VAT</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">หัก ณ ที่จ่ายเริ่มต้น</label>
                      <select
                        value={form.default_wht_rate}
                        onChange={(e) => setForm({ ...form, default_wht_rate: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="0">0% (ไม่หัก)</option>
                        <option value="1">1%</option>
                        <option value="2">2%</option>
                        <option value="3">3% (บริการ)</option>
                        <option value="5">5% (เช่า)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">รับประกัน (เดือน)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.warranty_months}
                        onChange={(e) => setForm({ ...form, warranty_months: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">รูปแบบประกัน</label>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewOptionValue('');
                              setOptionManager({ key: 'warranty_terms', title: 'จัดการรูปแบบประกัน' });
                            }}
                            className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                          >
                            + เพิ่ม/ลบ
                          </button>
                        )}
                      </div>
                      <select
                        value={form.warranty_terms}
                        onChange={(e) => setForm({ ...form, warranty_terms: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="">— เลือกรูปแบบประกัน —</option>
                        {(masterOptions.warranty_terms || []).map((wt) => (
                          <option key={wt} value={wt}>
                            {wt}
                          </option>
                        ))}
                        {form.warranty_terms && !(masterOptions.warranty_terms || []).includes(form.warranty_terms) && (
                          <option value={form.warranty_terms}>{form.warranty_terms}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-indigo-50/50 p-3.5 rounded-2xl border border-indigo-200/70">
                    <div>
                      <label className="block text-xs font-semibold text-indigo-900 mb-1">ผังบัญชีรายได้ (GL)</label>
                      <input
                        type="text"
                        value={form.revenue_account_code}
                        onChange={(e) => setForm({ ...form, revenue_account_code: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-indigo-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-indigo-900 mb-1">ผังบัญชีต้นทุน/ซื้อ (GL)</label>
                      <input
                        type="text"
                        value={form.expense_account_code}
                        onChange={(e) => setForm({ ...form, expense_account_code: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-indigo-200 bg-white"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.track_serial}
                          onChange={(e) => setForm({ ...form, track_serial: e.target.checked })}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        ติดตาม Serial Number (S/N)
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: VENDORS & BUNDLE BOQ */}
              {modalTab === 'vendors_boq' && (
                <div className="space-y-4">
                  {form.item_type === 'bundle' && (
                    <div className="bg-violet-50/60 p-4 rounded-2xl border border-violet-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-violet-900">รายการสินค้าย่อยในชุด BOQ</div>
                        <button
                          type="button"
                          onClick={() => setBundleItems((p) => [...p, { child_product_id: '', qty: '1', notes: '' }])}
                          className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-violet-700 text-xs font-semibold cursor-pointer"
                        >
                          + เพิ่มส่วนประกอบชุด
                        </button>
                      </div>
                      {bundleItems.length === 0 ? (
                        <div className="text-xs text-slate-500">ยังไม่มีสินค้าย่อยในชุดนี้</div>
                      ) : (
                        bundleItems.map((bi, i) => (
                          <div key={i} className="grid grid-cols-12 gap-2 items-center">
                            <select
                              value={bi.child_product_id}
                              onChange={(e) =>
                                setBundleItems((p) =>
                                  p.map((x, idx) => (idx === i ? { ...x, child_product_id: e.target.value } : x))
                                )
                              }
                              className="col-span-7 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="">— เลือกสินค้า/บริการย่อย —</option>
                              {products
                                .filter((p) => p.id !== editId)
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.product_code || p.sku}{p.sku && p.sku !== p.product_code ? ` (${p.sku})` : ''} - {p.name} (฿{formatCurrency(p.sale_price)})
                                  </option>
                                ))}
                            </select>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={bi.qty}
                              onChange={(e) =>
                                setBundleItems((p) => p.map((x, idx) => (idx === i ? { ...x, qty: e.target.value } : x)))
                              }
                              className="col-span-3 px-2.5 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300 bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => setBundleItems((p) => p.filter((_, idx) => idx !== i))}
                              className="col-span-2 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer flex justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-slate-800">ซัพพลายเออร์เทียบราคา (Vendor Price List)</div>
                      <button
                        type="button"
                        onClick={() =>
                          setVendorsList((p) => [
                            ...p,
                            { partner_id: '', vendor_sku: '', cost_price: '0', lead_time_days: '3', is_preferred: p.length === 0, notes: '' }
                          ])
                        }
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        + เพิ่มซัพพลายเออร์
                      </button>
                    </div>
                    {vendorsList.length === 0 ? (
                      <div className="text-xs text-slate-400">ยังไม่ได้ผูกซัพพลายเออร์สำหรับสินค้านี้</div>
                    ) : (
                      vendorsList.map((v, i) => (
                        <div key={i} className="grid grid-cols-12 gap-2 items-center">
                          <select
                            value={v.partner_id}
                            onChange={(e) =>
                              setVendorsList((p) => p.map((x, idx) => (idx === i ? { ...x, partner_id: e.target.value } : x)))
                            }
                            className="col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="">— เลือกซัพพลายเออร์ (ฐานข้อมูลคู่ค้า Sale) —</option>
                            {partners.map((pt) => (
                              <option key={pt.id} value={pt.id}>
                                {pt.name} ({pt.partner_code})
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="รหัสผู้ขาย"
                            value={v.vendor_sku}
                            onChange={(e) =>
                              setVendorsList((p) => p.map((x, idx) => (idx === i ? { ...x, vendor_sku: e.target.value } : x)))
                            }
                            className="col-span-2 px-2 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                          {canViewCost && (
                            <input
                              type="number"
                              step="0.01"
                              placeholder="ทุน"
                              value={v.cost_price}
                              onChange={(e) =>
                                setVendorsList((p) => p.map((x, idx) => (idx === i ? { ...x, cost_price: e.target.value } : x)))
                              }
                              className="col-span-2 px-2 py-1.5 text-xs text-right font-mono tabular-nums rounded-lg border border-slate-300 bg-white"
                            />
                          )}
                          <input
                            type="number"
                            placeholder="วันส่ง"
                            value={v.lead_time_days}
                            onChange={(e) =>
                              setVendorsList((p) =>
                                p.map((x, idx) => (idx === i ? { ...x, lead_time_days: e.target.value } : x))
                              )
                            }
                            className="col-span-2 px-2 py-1.5 text-xs text-center rounded-lg border border-slate-300 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setVendorsList((p) => p.filter((_, idx) => idx !== i))}
                            className="col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer flex justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: STOCK MOVEMENTS & PRICE HISTORY */}
              {modalTab === 'stock_history' && editId && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200 items-end">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pb-1.5">
                      <input
                        type="checkbox"
                        checked={form.track_stock}
                        onChange={(e) => setForm({ ...form, track_stock: e.target.checked })}
                        className="rounded border-slate-300 text-violet-600"
                      />
                      เปิดคุมสต็อกสินค้านี้
                    </label>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">คงเหลือปัจจุบัน</label>
                      <input
                        type="number"
                        value={form.stock_qty}
                        onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">จุดแจ้งเตือนขั้นต่ำ</label>
                      <input
                        type="number"
                        value={form.min_stock_qty}
                        onChange={(e) => setForm({ ...form, min_stock_qty: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">ตำแหน่งจัดเก็บ</label>
                      <input
                        type="text"
                        value={form.warehouse_location}
                        onChange={(e) => setForm({ ...form, warehouse_location: e.target.value })}
                        placeholder="คลังหลัก / ชั้น A1"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  {/* Quick Stock Movement */}
                  <div className="grid grid-cols-12 gap-2 items-end bg-emerald-50/50 p-3 rounded-2xl border border-emerald-200">
                    <div className="col-span-3">
                      <label className="block text-[11px] font-semibold text-emerald-900 mb-1">เคลื่อนไหวสต็อก</label>
                      <select
                        value={stockMove.movement_type}
                        onChange={(e) => setStockMove({ ...stockMove, movement_type: e.target.value })}
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-emerald-300 bg-white"
                      >
                        <option value="IN">รับเข้า (+IN)</option>
                        <option value="OUT">เบิกออก (-OUT)</option>
                        <option value="ADJUST">ปรับยอดใหม่ (ADJUST)</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-emerald-900 mb-1">จำนวน</label>
                      <input
                        type="number"
                        step="0.01"
                        value={stockMove.qty}
                        onChange={(e) => setStockMove({ ...stockMove, qty: e.target.value })}
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-lg border border-emerald-300 bg-white"
                      />
                    </div>
                    <div className="col-span-5">
                      <label className="block text-[11px] font-semibold text-emerald-900 mb-1">หมายเหตุ / เลขอ้างอิง</label>
                      <input
                        type="text"
                        value={stockMove.notes}
                        onChange={(e) => setStockMove({ ...stockMove, notes: e.target.value })}
                        placeholder="รับของจาก PO / เบิกติดตั้งสัญญา"
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-emerald-300 bg-white"
                      />
                    </div>
                    <div className="col-span-2">
                      <button
                        type="button"
                        onClick={handleStockAdjustment}
                        className="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        บันทึกสต็อก
                      </button>
                    </div>
                  </div>

                  {/* Histories */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-3 py-2 bg-slate-50 font-bold text-slate-700 border-b border-slate-200 flex items-center gap-1.5">
                        <Box className="w-3.5 h-3.5 text-emerald-600" /> ประวัติเคลื่อนไหวสต็อก
                      </div>
                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                        {(detailData?.stock_movements || []).length === 0 ? (
                          <div className="p-3 text-center text-slate-400">ยังไม่มีรายการ</div>
                        ) : (
                          detailData.stock_movements.map((sm) => (
                            <div key={sm.id} className="px-3 py-1.5 flex items-center justify-between">
                              <div>
                                <span className="font-bold mr-1.5">{sm.movement_type}</span>
                                <span className="text-slate-600">{sm.notes || sm.ref_doc_no || '-'}</span>
                              </div>
                              <div className="font-mono font-bold tabular-nums">
                                {sm.qty_change > 0 ? `+${sm.qty_change}` : sm.qty_change} → {sm.balance_after}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {canViewCost && (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-3 py-2 bg-slate-50 font-bold text-slate-700 border-b border-slate-200 flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-violet-600" /> ประวัติการปรับราคา
                        </div>
                        <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                          {(detailData?.price_history || []).length === 0 ? (
                            <div className="p-3 text-center text-slate-400">ยังไม่มีประวัติปรับราคา</div>
                          ) : (
                            detailData.price_history.map((ph) => (
                              <div key={ph.id} className="px-3 py-1.5 flex items-center justify-between text-[11px]">
                                <span className="text-slate-500">{formatThaiDate(ph.changed_at?.slice(0, 10))}</span>
                                <span className="font-mono">
                                  ทุน {formatCurrency(ph.old_cost)}→{formatCurrency(ph.new_cost)} | ขาย {formatCurrency(ph.old_sale)}→{formatCurrency(ph.new_sale)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="sticky bottom-0 z-20 -mx-6 -mb-5 px-6 py-3 bg-white/95 backdrop-blur-xs border-t border-slate-200 shadow-[0_-4px_12px_-4px_rgba(15,23,42,0.08)] flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  เปิดใช้งานรายการนี้ในหน้าออกเอกสารขาย
                </label>

                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                    ยกเลิก
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary">
                    {saving ? 'กำลังบันทึก...' : editId ? 'บันทึกการแก้ไข' : 'บันทึกสินค้า / บริการ'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {excelModal && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="นำเข้าสินค้าจาก Excel">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-violet-50/70">
              <h3 className="text-sm font-bold text-slate-900">นำเข้าทะเบียนสินค้าจาก Excel (.xlsx)</h3>
              <button
                type="button"
                onClick={() => setExcelModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleImportExcel} className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span>ดาวน์โหลดไฟล์เทมเพลตมาตรฐาน:</span>
                <button
                  type="button"
                  onClick={() => openWithTicket('/api/products/excel-template').catch((e) => notify?.(e.message, 'error'))}
                  className="btn-secondary py-1! min-h-7!"
                >
                  <Download className="w-3.5 h-3.5" /> เทมเพลต .xlsx
                </button>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">เลือกไฟล์ Excel สินค้า *</label>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setExcelModal(false)} className="btn-secondary">
                  ปิด
                </button>
                <button type="submit" disabled={importingExcel} className="btn-primary">
                  {importingExcel ? 'กำลังนำเข้า...' : 'นำเข้าข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {labelProduct && (
        <BarcodeLabelPrintModal product={labelProduct} onClose={() => setLabelProduct(null)} notify={notify} />
      )}

      {cameraTarget && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="สแกนบาร์โค้ดด้วยกล้อง">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Camera className="w-4 h-4 text-violet-600" /> สแกนบาร์โค้ดด้วยกล้อง
              </span>
              <button
                type="button"
                onClick={() => setCameraTarget(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-center">
              <video ref={videoRef} playsInline muted className="w-full rounded-xl bg-slate-900 aspect-video object-cover" />
              <p className="text-xs text-slate-500">หันบาร์โค้ดเข้าหากล้อง ระบบจะอ่านอัตโนมัติ</p>
            </div>
          </div>
        </div>
      )}

      {optionManager && (
        <div
          className="modal-backdrop-hd z-[60]"
          role="dialog"
          aria-modal="true"
          aria-label={optionManager.title}
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-sm font-bold text-slate-900">{optionManager.title}</span>
              <button
                type="button"
                onClick={() => setOptionManager(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <form onSubmit={handleAddMasterOption} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newOptionValue}
                  onChange={(e) => setNewOptionValue(e.target.value)}
                  placeholder="พิมพ์ชื่อรายการใหม่..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
                  autoFocus
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่ม
                </button>
              </form>

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {(optionManager.key === 'item_types'
                  ? masterOptions.item_types
                  : (masterOptions[optionManager.key] || []).map((v) => ({ value: v, label: v, locked: false }))
                ).map((item) => (
                  <div key={item.value} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span className="text-slate-800 truncate">{item.label}</span>
                    {item.locked ? (
                      <span className="text-[10px] font-semibold text-slate-400 shrink-0">ค่าหลักระบบ</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteMasterOption(optionManager.key, item.value)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer shrink-0"
                        title="ลบรายการ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
