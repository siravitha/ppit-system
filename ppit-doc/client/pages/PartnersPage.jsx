import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Building2,
  Landmark,
  Briefcase,
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  X,
  Phone,
  Mail,
  MapPin,
  Download,
  UserPlus,
  CreditCard,
  Users,
  CheckCircle2,
  Ban,
  UserCheck,
  GitMerge,
  RefreshCw,
  AlertTriangle,
  Copy,
  FileSpreadsheet
} from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import { hasPerm } from '../../../client/src/utils/permissions';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';
import ThaiAddressFields from '../../../client/src/components/ThaiAddressFields';
import { formatThaiAddress, parseStreetLine, parseThaiAddress } from '../../../client/src/utils/address';
import { notifyCentralUpdate } from '../../../client/src/utils/centralData';

const GOV_ORG_TYPES = [
  'โรงพยาบาลรัฐ',
  'องค์กรปกครองส่วนท้องถิ่น',
  'ส่วนราชการ / หน่วยงานรัฐ',
  'สถานศึกษา / มหาวิทยาลัย',
  'รัฐวิสาหกิจ',
  'องค์การมหาชน'
];

const PRIVATE_ORG_TYPES = [
  'บริษัทจำกัด',
  'บริษัทมหาชนจำกัด',
  'ห้างหุ้นส่วนจำกัด',
  'สถานพยาบาลเอกชน',
  'ร้านค้า / ผู้ประกอบการบุคคลธรรมดา',
  'มูลนิธิ / สมาคม'
];

const ROLE_LABELS = {
  customer: 'ลูกค้า',
  vendor: 'คู่ค้า / ผู้ขาย',
  both: 'ลูกค้าและคู่ค้า'
};

function formatBaht(val) {
  if (val === null || val === undefined || val === '') return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  return `฿${n.toLocaleString('th-TH', { maximumFractionDigits: 2 })}`;
}

function isDbdInactive(status = '') {
  return /เลิก|ร้าง|พิทักษ์ทรัพย์|ล้มละลาย/.test(String(status || ''));
}

function formatThaiAge(dateStr = '') {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(start.getTime())) return '';
  const now = new Date();
  let years = now.getFullYear() - start.getFullYear();
  if (
    now.getMonth() < start.getMonth() ||
    (now.getMonth() === start.getMonth() && now.getDate() < start.getDate())
  ) {
    years -= 1;
  }
  return years >= 1 ? `${years} ปี` : 'น้อยกว่า 1 ปี';
}

const EMPTY_FORM = {
  partner_code: '',
  sector: 'government',
  org_type: 'โรงพยาบาลรัฐ',
  partner_role: 'customer',
  name: '',
  short_name: '',
  name_en: '',
  dbd_status: '',
  register_date: '',
  register_capital: null,
  paid_up_capital: null,
  tsic_code: '',
  business_objective: '',
  dbd_synced_at: '',
  tax_id: '',
  branch_code: 'สำนักงานใหญ่',
  dept_code: '',
  address: '',
  address_line: '',
  address_no: '',
  address_building: '',
  address_moo: '',
  address_soi: '',
  address_road: '',
  address_subdistrict: '',
  address_district: '',
  province: '',
  postal_code: '',
  phone: '',
  email: '',
  website: '',
  credit_term_days: 30,
  payment_method: 'โอนเงิน',
  bank_name: '',
  bank_account_no: '',
  bank_account_name: '',
  contact_name: '',
  contact_position: '',
  contact_phone: '',
  contact_email: '',
  contact_line: '',
  notes: '',
  is_active: true,
  contacts: []
};


export default function PartnersPage({ currentUser, notify, apiBase = '/api/partners' }) {
  const isSalePartners = apiBase === '/api/sale/partners';
  const centralEvent = isSalePartners ? 'SALE_PARTNERS' : 'PARTNERS';
  const isAdmin = currentUser?.role === 'admin';
  const canWrite = isSalePartners
    ? hasPerm(currentUser, 'can_write_sale') || hasPerm(currentUser, 'can_write_docs')
    : hasPerm(currentUser, 'can_write_docs');
  const canDelete = hasPerm(currentUser, 'can_delete');
  const canExport = hasPerm(currentUser, 'can_export');
  const [excelModal, setExcelModal] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [taxBatchOpen, setTaxBatchOpen] = useState(false);
  const [taxBatchText, setTaxBatchText] = useState('');
  const [taxBatchRole, setTaxBatchRole] = useState('customer');
  const [taxBatchBusy, setTaxBatchBusy] = useState(false);
  const [taxBatchResult, setTaxBatchResult] = useState(null);
  const [taxBatchImportingAll, setTaxBatchImportingAll] = useState(false);
  const [taxBatchImportingId, setTaxBatchImportingId] = useState('');
  const [taxBatchImportedMap, setTaxBatchImportedMap] = useState({});
  const [taxBatchErrorMap, setTaxBatchErrorMap] = useState({});
  const [taxBatchDelayMs, setTaxBatchDelayMs] = useState(1500);
  const [taxBatchProgress, setTaxBatchProgress] = useState(null);
  const taxBatchAbortRef = useRef(false);
  const [branchPicker, setBranchPicker] = useState(null);
  const [partners, setPartners] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [summary, setSummary] = useState({
    total: 0,
    government_count: 0,
    private_count: 0,
    customer_count: 0,
    vendor_count: 0,
    active_count: 0
  });
  const [loading, setLoading] = useState(true);
  const [sectorFilter, setSectorFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const tableWrapRef = useRef(null);
  const pageSize = useAutoFitPageSize(tableWrapRef, {
    rowHeight: 54,
    headerHeight: 38,
    buffer: 6,
    minRows: 4
  });
  const [currentPage, setCurrentPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [taxLookupBusy, setTaxLookupBusy] = useState(false);
  const [taxLookupInfo, setTaxLookupInfo] = useState(null);
  const [syncingDbdId, setSyncingDbdId] = useState(null);

  const [detailPartner, setDetailPartner] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [dupOpen, setDupOpen] = useState(false);
  const [dupPairs, setDupPairs] = useState([]);
  const [dupLoading, setDupLoading] = useState(false);

  async function openDuplicates() {
    setDupOpen(true);
    setDupLoading(true);
    try {
      const res = await apiRequest(`${apiBase}/duplicates`);
      setDupPairs(res.data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setDupLoading(false);
    }
  }

  async function handleMerge(keep, drop) {
    if (
      !window.confirm(
        `รวม "${drop.name}" (${drop.partner_code}) เข้ากับ "${keep.name}" (${keep.partner_code}) ?\n` +
          `สัญญาและผู้ติดต่อจะย้ายไปที่ "${keep.name}" และชื่อเดิมจะถูกเก็บเป็นชื่อพ้อง (ย้อนกลับไม่ได้)`
      )
    ) {
      return;
    }
    try {
      await apiRequest(`${apiBase}/${keep.id}/merge`, { method: 'POST', body: { drop_id: drop.id } });
      notify('รวมรายการคู่ค้าเรียบร้อยแล้ว');

      const res = await apiRequest(`${apiBase}/duplicates`);
      setDupPairs(res.data || []);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (sectorFilter !== 'all') qs.set('sector', sectorFilter);
      if (roleFilter !== 'all') qs.set('partner_role', roleFilter);
      if (search.trim()) qs.set('search', search.trim());
      if (activeOnly) qs.set('active_only', '1');

      const [listRes, sumRes] = await Promise.all([
        apiRequest(`${apiBase}?${qs.toString()}`),
        apiRequest(`${apiBase}/summary`)
      ]);
      setPartners(listRes.data || []);
      if (sumRes.summary) setSummary(sumRes.summary);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [apiBase, sectorFilter, roleFilter, search, activeOnly, notify]);

  useEffect(() => {
    const t = setTimeout(loadData, 150);
    return () => clearTimeout(t);
  }, [loadData]);

  async function fetchNextCode(sector) {
    try {
      const res = await apiRequest(`${apiBase}/next-code?sector=${sector}`);
      return res.partner_code || '';
    } catch {
      return '';
    }
  }

  async function handleTaxIdLookup() {
    const digits = String(form.tax_id || '').replace(/\D/g, '');
    if (digits.length !== 13) {
      notify('กรุณาระบุเลขผู้เสียภาษีให้ครบ 13 หลัก', 'error');
      return;
    }
    setTaxLookupBusy(true);
    setTaxLookupInfo(null);
    try {
      const qs = editing?.id ? `?exclude_id=${editing.id}` : '';
      const res = await apiRequest(`${apiBase}/lookup-tax-id/${digits}${qs}`);
      setTaxLookupInfo(res);

      if (res.found && res.data) {
        let nextCode = null;
        if (!editing && form.sector !== 'private' && (!form.partner_code || form.partner_code.startsWith('GOV-') || form.partner_code.startsWith('SGOV-'))) {
          nextCode = await fetchNextCode('private');
        }
        const d = res.data;
        const formattedAddr = formatThaiAddress(
          {
            house_no: d.address_no || '',
            building: d.address_building || '',
            moo: d.address_moo || '',
            soi: d.address_soi || '',
            road: d.address_road || '',
            address_line: d.address_line || '',
            subdistrict: d.address_subdistrict || '',
            district: d.address_district || '',
            province: d.province || '',
            postal_code: d.postal_code || ''
          },
          { multiline: false }
        );
        setForm((prev) => ({
          ...prev,
          tax_id: digits,
          sector: d.sector || 'private',
          partner_code: nextCode || prev.partner_code,
          org_type: d.org_type || prev.org_type,
          name: d.name || prev.name,
          name_en: d.name_en || prev.name_en || '',
          dbd_status: d.dbd_status || res.meta?.status || '',
          register_date: d.register_date || '',
          register_capital: d.register_capital ?? null,
          paid_up_capital: d.paid_up_capital ?? null,
          tsic_code: d.tsic_code || '',
          business_objective: d.business_objective || '',
          dbd_synced_at: new Date().toISOString(),
          branch_code: d.branch_code || prev.branch_code || 'สำนักงานใหญ่',
          address_no: d.address_no || '',
          address_building: d.address_building || '',
          address_moo: d.address_moo || '',
          address_soi: d.address_soi || '',
          address_road: d.address_road || '',
          address_line: d.address_line || '',
          address_subdistrict: d.address_subdistrict || '',
          address_district: d.address_district || '',
          province: d.province || '',
          postal_code: d.postal_code || '',
          address: formattedAddr
        }));
        if (res.existing?.length > 0) {
          notify('พบเลขผู้เสียภาษีนี้ในระบบแล้ว และดึงข้อมูลจาก DBD มาแสดงเรียบร้อย', 'error');
        } else {
          notify('ดึงข้อมูลนิติบุคคลจากกรมพัฒนาธุรกิจการค้า (DBD) เรียบร้อยแล้ว');
        }
        if (Array.isArray(res.branches) && res.branches.length > 1) {
          setBranchPicker({
            taxId: digits,
            companyName: d.name || '',
            branches: res.branches,
            hasMore: Boolean(res.branches_has_more),
            nextStart: res.branches_next_start || 0,
            loadingMore: false,
            filterText: '',
            searchBranchNo: '',
            mode: 'form',
            bulkItem: null
          });
        }
      } else if (res.existing?.length > 0) {
        notify('พบเลขผู้เสียภาษีนี้ในฐานข้อมูลระบบแล้ว', 'error');
        if (Array.isArray(res.branches) && res.branches.length > 1) {
          setBranchPicker({
            taxId: digits,
            companyName: res.existing[0]?.name || '',
            branches: res.branches,
            hasMore: Boolean(res.branches_has_more),
            nextStart: res.branches_next_start || 0,
            loadingMore: false,
            filterText: '',
            searchBranchNo: '',
            mode: 'form',
            bulkItem: null
          });
        }
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setTaxLookupBusy(false);
    }
  }

  async function openCreate(defaultSector = 'government') {
    setEditing(null);
    setTaxLookupBusy(false);
    setTaxLookupInfo(null);
    const code = await fetchNextCode(defaultSector);
    setForm({
      ...EMPTY_FORM,
      sector: defaultSector,
      org_type: defaultSector === 'private' ? PRIVATE_ORG_TYPES[0] : GOV_ORG_TYPES[0],
      partner_code: code
    });
    setModalOpen(true);
  }

  async function openEdit(row) {
    setEditing(row);
    setTaxLookupBusy(false);
    setTaxLookupInfo(null);
    try {
      const res = await apiRequest(`${apiBase}/${row.id}`);
      const d = res.data || row;
      const hasStructured = Boolean(
        d.address_line ||
          d.address_no ||
          d.address_building ||
          d.address_moo ||
          d.address_soi ||
          d.address_road ||
          d.address_subdistrict ||
          d.address_district ||
          d.postal_code
      );
      const hasGranularStreet = Boolean(d.address_no || d.address_building || d.address_soi || d.address_road);
      const parsed = !hasStructured && d.address ? parseThaiAddress(d.address, d.province) : null;
      const parsedStreet = hasStructured && !hasGranularStreet && d.address_line ? parseStreetLine(d.address_line) : null;
      setForm({
        partner_code: d.partner_code || '',
        sector: d.sector || 'government',
        org_type: d.org_type || '',
        partner_role: d.partner_role || 'customer',
        name: d.name || '',
        short_name: d.short_name || '',
        name_en: d.name_en || '',
        dbd_status: d.dbd_status || '',
        register_date: d.register_date || '',
        register_capital: d.register_capital ?? null,
        paid_up_capital: d.paid_up_capital ?? null,
        tsic_code: d.tsic_code || '',
        business_objective: d.business_objective || '',
        dbd_synced_at: d.dbd_synced_at || '',
        tax_id: d.tax_id || '',
        branch_code: d.branch_code || 'สำนักงานใหญ่',
        dept_code: d.dept_code || '',
        address: d.address || '',
        address_line: hasStructured ? d.address_line || '' : parsed?.address_line || '',
        address_no: hasGranularStreet ? d.address_no || '' : parsedStreet?.house_no ?? parsed?.house_no ?? '',
        address_building: hasGranularStreet ? d.address_building || '' : parsedStreet?.building ?? parsed?.building ?? '',
        address_moo: hasStructured ? d.address_moo || '' : parsed?.moo || '',
        address_soi: hasGranularStreet ? d.address_soi || '' : parsedStreet?.soi ?? parsed?.soi ?? '',
        address_road: hasGranularStreet ? d.address_road || '' : parsedStreet?.road ?? parsed?.road ?? '',
        address_subdistrict: hasStructured ? d.address_subdistrict || '' : parsed?.subdistrict || '',
        address_district: hasStructured ? d.address_district || '' : parsed?.district || '',
        province: hasStructured ? d.province || '' : parsed?.province || d.province || '',
        postal_code: hasStructured ? d.postal_code || '' : parsed?.postal_code || '',
        phone: d.phone || '',
        email: d.email || '',
        website: d.website || '',
        credit_term_days: d.credit_term_days ?? 30,
        payment_method: d.payment_method || '',
        bank_name: d.bank_name || '',
        bank_account_no: d.bank_account_no || '',
        bank_account_name: d.bank_account_name || '',
        contact_name: d.contact_name || '',
        contact_position: d.contact_position || '',
        contact_phone: d.contact_phone || '',
        contact_email: d.contact_email || '',
        contact_line: d.contact_line || '',
        notes: d.notes || '',
        is_active: d.is_active !== 0,
        contacts: Array.isArray(d.contacts) ? d.contacts : []
      });
      setModalOpen(true);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function openDetail(row) {
    setDetailPartner(row);
    setDetailLoading(true);
    try {
      const res = await apiRequest(`${apiBase}/${row.id}`);
      setDetailPartner(res.data);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSyncPartnerDbd(partner) {
    if (!partner?.id) return;
    setSyncingDbdId(partner.id);
    try {
      const res = await apiRequest(`${apiBase}/${partner.id}/sync-dbd`, { method: 'POST', body: {} });
      if (res.ok && res.data) {
        setDetailPartner((prev) => (prev && prev.id === partner.id ? { ...prev, ...res.data } : res.data));
        notify(res.message || 'อัปเดตข้อมูลล่าสุดจาก DBD เรียบร้อยแล้ว');
        notifyCentralUpdate(centralEvent);
        loadData();
      } else {
        notify(res.message || 'ไม่สามารถดึงข้อมูลจาก DBD ได้', 'error');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSyncingDbdId(null);
    }
  }

  async function handleSectorChange(newSector) {
    const orgList = newSector === 'private' ? PRIVATE_ORG_TYPES : GOV_ORG_TYPES;
    const nextOrgType = orgList.includes(form.org_type) ? form.org_type : orgList[0];
    if (!editing) {
      const code = await fetchNextCode(newSector);
      setForm((prev) => ({ ...prev, sector: newSector, org_type: nextOrgType, partner_code: code || prev.partner_code }));
    } else {
      setForm((prev) => ({ ...prev, sector: newSector, org_type: nextOrgType }));
    }
  }

  function addExtraContact() {
    setForm((prev) => ({
      ...prev,
      contacts: [
        ...prev.contacts,
        { full_name: '', position: '', department: '', phone: '', email: '', line_id: '', is_primary: false }
      ]
    }));
  }

  function updateExtraContact(idx, field, val) {
    setForm((prev) => {
      const next = [...prev.contacts];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, contacts: next };
    });
  }

  function removeExtraContact(idx) {
    setForm((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((_, i) => i !== idx)
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`${apiBase}/${editing.id}`, { method: 'PUT', body: form });
        notify('อัปเดตข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว');
      } else {
        await apiRequest(apiBase, { method: 'POST', body: form });
        notify('เพิ่มข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว');
      }
      setModalOpen(false);
      notifyCentralUpdate(centralEvent);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`ยืนยันการลบ "${row.name}" (${row.partner_code}) ออกจากฐานข้อมูล ?`)) return;
    try {
      await apiRequest(`${apiBase}/${row.id}`, { method: 'DELETE' });
      notify('ลบข้อมูลเรียบร้อยแล้ว');
      if (detailPartner?.id === row.id) setDetailPartner(null);
      notifyCentralUpdate(centralEvent);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function parseBatchTaxIds(raw) {
    const tokens = String(raw || '')
      .split(/[\r\n,;\t\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const valid = [];
    const seen = new Set();
    let invalidCount = 0;
    for (const tok of tokens) {
      const digits = tok.replace(/\D/g, '');
      if (digits.length === 13) {
        if (!seen.has(digits)) {
          seen.add(digits);
          valid.push(digits);
        }
      } else {
        invalidCount++;
      }
    }
    return { valid, invalidCount };
  }

  function applyBranchToForm(branch) {
    if (!branch) return;
    const formattedAddr = formatThaiAddress(
      {
        house_no: branch.address_no || '',
        building: branch.address_building || '',
        moo: branch.address_moo || '',
        soi: branch.address_soi || '',
        road: branch.address_road || '',
        address_line: branch.address_line || '',
        subdistrict: branch.address_subdistrict || '',
        district: branch.address_district || '',
        province: branch.province || '',
        postal_code: branch.postal_code || ''
      },
      { multiline: false }
    );
    setForm((prev) => ({
      ...prev,
      branch_code: branch.branch_code || prev.branch_code || 'สำนักงานใหญ่',
      address_no: branch.address_no || '',
      address_building: branch.address_building || '',
      address_moo: branch.address_moo || '',
      address_soi: branch.address_soi || '',
      address_road: branch.address_road || '',
      address_line: branch.address_line || '',
      address_subdistrict: branch.address_subdistrict || '',
      address_district: branch.address_district || '',
      province: branch.province || '',
      postal_code: branch.postal_code || '',
      address: formattedAddr || branch.address || ''
    }));
    notify(`เลือก ${branch.branch_code} เรียบร้อยแล้ว`);
  }

  async function openBranchPickerForBulkItem(item) {
    if (!item?.tax_id) return;
    setBranchPicker({
      taxId: item.tax_id,
      companyName: item.data?.name || '',
      branches: [],
      hasMore: false,
      nextStart: 0,
      loadingMore: true,
      filterText: '',
      searchBranchNo: '',
      mode: 'bulk',
      bulkItem: item,
      selectedBranchNos: []
    });
    try {
      const res = await apiRequest(`${apiBase}/lookup-branches/${item.tax_id}?start=0&limit=15`);
      setBranchPicker((prev) =>
        prev && prev.taxId === item.tax_id
          ? {
              ...prev,
              branches: res.branches || [],
              hasMore: Boolean(res.has_more),
              nextStart: res.next_start || 0,
              loadingMore: false
            }
          : prev
      );
    } catch (err) {
      notify(err.message || 'ดึงข้อมูลสาขาไม่สำเร็จ', 'error');
      setBranchPicker((prev) => (prev ? { ...prev, loadingMore: false } : null));
    }
  }

  async function loadMoreBranches() {
    if (!branchPicker || branchPicker.loadingMore || !branchPicker.hasMore) return;
    const { taxId, nextStart } = branchPicker;
    setBranchPicker((prev) => (prev ? { ...prev, loadingMore: true } : null));
    try {
      const res = await apiRequest(`${apiBase}/lookup-branches/${taxId}?start=${nextStart}&limit=15`);
      setBranchPicker((prev) => {
        if (!prev || prev.taxId !== taxId) return prev;
        const existingNos = new Set(prev.branches.map((b) => b.branch_no));
        const appended = (res.branches || []).filter((b) => !existingNos.has(b.branch_no));
        return {
          ...prev,
          branches: [...prev.branches, ...appended],
          hasMore: Boolean(res.has_more),
          nextStart: res.next_start || 0,
          loadingMore: false
        };
      });
    } catch (err) {
      notify(err.message || 'โหลดสาขาเพิ่มเติมไม่สำเร็จ', 'error');
      setBranchPicker((prev) => (prev ? { ...prev, loadingMore: false } : null));
    }
  }

  async function searchSpecificBranchNo() {
    if (!branchPicker || branchPicker.loadingMore) return;
    const digits = String(branchPicker.searchBranchNo || '').replace(/\D/g, '');
    if (!digits) return;
    const taxId = branchPicker.taxId;
    setBranchPicker((prev) => (prev ? { ...prev, loadingMore: true } : null));
    try {
      const res = await apiRequest(`${apiBase}/lookup-branches/${taxId}?branch_no=${digits}`);
      const hits = res.branches || [];
      if (hits.length === 0) {
        notify(`ไม่พบสาขาที่ ${digits.padStart(5, '0')} ในระบบกรมสรรพากร`, 'error');
      }
      setBranchPicker((prev) => {
        if (!prev || prev.taxId !== taxId) return prev;
        const existingNos = new Set(prev.branches.map((b) => b.branch_no));
        const appended = hits.filter((b) => !existingNos.has(b.branch_no));
        return {
          ...prev,
          branches: [...appended, ...prev.branches],
          loadingMore: false
        };
      });
    } catch (err) {
      notify(err.message || 'ค้นหาสาขาไม่สำเร็จ', 'error');
      setBranchPicker((prev) => (prev ? { ...prev, loadingMore: false } : null));
    }
  }

  function buildPartnerPayloadFromDbd(item, role, branchOverride = null) {
    const d = item?.data || {};
    const addrSrc = branchOverride || d;
    const formattedAddr = formatThaiAddress(
      {
        house_no: addrSrc.address_no || '',
        building: addrSrc.address_building || '',
        moo: addrSrc.address_moo || '',
        soi: addrSrc.address_soi || '',
        road: addrSrc.address_road || '',
        address_line: addrSrc.address_line || '',
        subdistrict: addrSrc.address_subdistrict || '',
        district: addrSrc.address_district || '',
        province: addrSrc.province || '',
        postal_code: addrSrc.postal_code || ''
      },
      { multiline: false }
    );
    return {
      sector: d.sector || 'private',
      org_type: d.org_type || 'บริษัทจำกัด',
      partner_role: role || 'customer',
      name: d.name || '',
      name_en: d.name_en || '',
      short_name: '',
      tax_id: item.tax_id,
      branch_code: branchOverride?.branch_code || d.branch_code || 'สำนักงานใหญ่',
      address_no: addrSrc.address_no || '',
      address_building: addrSrc.address_building || '',
      address_moo: addrSrc.address_moo || '',
      address_soi: addrSrc.address_soi || '',
      address_road: addrSrc.address_road || '',
      address_line: addrSrc.address_line || '',
      address_subdistrict: addrSrc.address_subdistrict || '',
      address_district: addrSrc.address_district || '',
      province: addrSrc.province || '',
      postal_code: addrSrc.postal_code || '',
      address: formattedAddr || addrSrc.address || d.address || '',
      dbd_status: d.dbd_status || item.meta?.status || '',
      register_date: d.register_date || '',
      register_capital: d.register_capital ?? null,
      paid_up_capital: d.paid_up_capital ?? null,
      tsic_code: d.tsic_code || '',
      business_objective: d.business_objective || '',
      dbd_synced_at: new Date().toISOString(),
      credit_term_days: 30,
      is_active: true
    };
  }

  function summarizeBatchItems(items) {
    return {
      ok: true,
      total: items.length,
      found_count: items.filter((it) => it.found && it.data).length,
      ready_count: items.filter((it) => it.found && it.data && (!it.existing || it.existing.length === 0)).length,
      existing_count: items.filter((it) => it.existing && it.existing.length > 0).length,
      not_found_count: items.filter((it) => !it.found || !it.data).length,
      items
    };
  }

  function openTaxBatchModal() {
    taxBatchAbortRef.current = true;
    setTaxBatchText('');
    setTaxBatchRole('customer');
    setTaxBatchResult(null);
    setTaxBatchProgress(null);
    setTaxBatchBusy(false);
    setTaxBatchImportedMap({});
    setTaxBatchErrorMap({});
    setTaxBatchOpen(true);
  }

  async function handleBulkTaxLookup(overrideIds = null) {
    const isRetry = Array.isArray(overrideIds) && overrideIds.length > 0;
    const rawIds = isRetry ? overrideIds : parseBatchTaxIds(taxBatchText).valid;
    if (rawIds.length === 0) {
      notify('กรุณาวางเลขผู้เสียภาษี 13 หลัก อย่างน้อย 1 รายการ', 'error');
      return;
    }
    if (!isRetry && rawIds.length > 300) {
      notify('ค้นหาได้สูงสุดครั้งละ 300 เลข (ระบบจะค้นหา 300 เลขแรกให้)', 'error');
    }
    const targetIds = rawIds.slice(0, 300);
    const delayMs = Math.max(500, Number(taxBatchDelayMs) || 1500);

    taxBatchAbortRef.current = false;
    setTaxBatchBusy(true);
    let currentItems = isRetry ? [...(taxBatchResult?.items || [])] : [];
    if (!isRetry) {
      setTaxBatchResult(null);
      setTaxBatchImportedMap({});
      setTaxBatchErrorMap({});
    }

    try {
      for (let i = 0; i < targetIds.length; i++) {
        if (taxBatchAbortRef.current) break;
        const digits = targetIds[i];
        setTaxBatchProgress({ current: i + 1, total: targetIds.length, currentTaxId: digits });

        let item;
        try {
          const res = await apiRequest(`${apiBase}/lookup-tax-id/${digits}`);
          item = {
            tax_id: digits,
            existing: res.existing || [],
            has_branches: Array.isArray(res.branches) && res.branches.length > 1,
            found: Boolean(res.found),
            upstream_unavailable: Boolean(res.upstream_unavailable),
            source: res.source || 'dbd',
            data: res.data || null,
            meta: res.meta || null,
            message: res.message || ''
          };
        } catch (err) {
          item = {
            tax_id: digits,
            existing: [],
            has_branches: false,
            found: false,
            upstream_unavailable: true,
            data: null,
            meta: null,
            message: err?.message || 'ค้นหาข้อมูลไม่สำเร็จ'
          };
        }

        const idx = currentItems.findIndex((x) => x.tax_id === digits);
        if (idx >= 0) {
          currentItems[idx] = item;
        } else {
          currentItems.push(item);
        }
        setTaxBatchResult(summarizeBatchItems([...currentItems]));

        if (i < targetIds.length - 1 && !taxBatchAbortRef.current) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    } finally {
      setTaxBatchBusy(false);
      setTaxBatchProgress(null);
    }
  }

  async function importMultipleBranchesForDbdItem(item, branches = []) {
    if (!item?.tax_id || !item?.found || !item?.data || branches.length === 0) return;
    setTaxBatchImportingId(item.tax_id);
    let createdCount = 0;
    let failedCount = 0;
    const importedLabels = [];
    let lastErr = '';
    try {
      for (const br of branches) {
        try {
          const payload = buildPartnerPayloadFromDbd(item, taxBatchRole, br);
          await apiRequest(apiBase, { method: 'POST', body: payload });
          createdCount++;
          importedLabels.push(payload.branch_code);
        } catch (err) {
          failedCount++;
          lastErr = err.message || 'นำเข้าไม่สำเร็จ';
        }
      }
      if (createdCount > 0) {
        setTaxBatchImportedMap((prev) => ({
          ...prev,
          [item.tax_id]: {
            partner_code: '',
            name: item.data.name,
            branch_code: importedLabels.slice(0, 3).join(', ') + (importedLabels.length > 3 ? ` (+${importedLabels.length - 3})` : '')
          }
        }));
        notify(
          `นำเข้า "${item.data.name}" สำเร็จ ${createdCount} สาขา${failedCount > 0 ? ` (ข้าม/ไม่สำเร็จ ${failedCount} สาขา)` : ''}`
        );
        notifyCentralUpdate(centralEvent);
        loadData();
      } else if (lastErr) {
        notify(lastErr, 'error');
      }
    } finally {
      setTaxBatchImportingId('');
    }
  }

  async function importSingleDbdItem(item, branchOverride = null) {
    if (!item?.tax_id || !item?.found || !item?.data) return;
    setTaxBatchImportingId(item.tax_id);
    setTaxBatchErrorMap((prev) => {
      const next = { ...prev };
      delete next[item.tax_id];
      return next;
    });
    try {
      const payload = buildPartnerPayloadFromDbd(item, taxBatchRole, branchOverride);
      const res = await apiRequest(apiBase, { method: 'POST', body: payload });
      const createdCode = res?.partner?.partner_code || res?.data?.partner_code || '';
      setTaxBatchImportedMap((prev) => ({
        ...prev,
        [item.tax_id]: { partner_code: createdCode, name: item.data.name, branch_code: payload.branch_code }
      }));
      notify(`นำเข้า "${item.data.name}" (${payload.branch_code}) เรียบร้อยแล้ว`);
      notifyCentralUpdate(centralEvent);
      loadData();
    } catch (err) {
      setTaxBatchErrorMap((prev) => ({ ...prev, [item.tax_id]: err.message || 'นำเข้าไม่สำเร็จ' }));
      notify(err.message || 'นำเข้าไม่สำเร็จ', 'error');
    } finally {
      setTaxBatchImportingId('');
    }
  }

  async function importAllReadyDbdItems() {
    const items = taxBatchResult?.items || [];
    const targets = items.filter(
      (it) => it.found && it.data && (!it.existing || it.existing.length === 0) && !taxBatchImportedMap[it.tax_id]
    );
    if (targets.length === 0) return;
    setTaxBatchImportingAll(true);
    let successCount = 0;
    let failCount = 0;
    for (const item of targets) {
      try {
        const payload = buildPartnerPayloadFromDbd(item, taxBatchRole);
        const res = await apiRequest(apiBase, { method: 'POST', body: payload });
        const createdCode = res?.partner?.partner_code || res?.data?.partner_code || '';
        setTaxBatchImportedMap((prev) => ({
          ...prev,
          [item.tax_id]: { partner_code: createdCode, name: item.data.name }
        }));
        successCount++;
      } catch (err) {
        failCount++;
        setTaxBatchErrorMap((prev) => ({ ...prev, [item.tax_id]: err.message || 'นำเข้าไม่สำเร็จ' }));
      }
    }
    setTaxBatchImportingAll(false);
    if (successCount > 0) {
      notify(`นำเข้าคู่ค้า / ลูกค้าสำเร็จ ${successCount} รายการ${failCount > 0 ? ` (ไม่สำเร็จ ${failCount} รายการ)` : ''}`);
      notifyCentralUpdate(centralEvent);
      loadData();
    } else if (failCount > 0) {
      notify(`นำเข้าไม่สำเร็จ ${failCount} รายการ`, 'error');
    }
  }

  async function handleBulkDelete() {
    if (!canDelete || selectedIds.length === 0) return;
    if (!window.confirm(`ยืนยันการลบคู่ค้า / ลูกค้าที่เลือก ${selectedIds.length} รายการ ออกจากฐานข้อมูล ? (ย้อนกลับไม่ได้)`)) {
      return;
    }
    setBulkDeleting(true);
    try {
      const res = await apiRequest(`${apiBase}/bulk-delete`, {
        method: 'POST',
        body: { ids: selectedIds }
      });
      const deletedCount = res?.deleted ?? selectedIds.length;
      notify(res?.message || `ลบข้อมูลคู่ค้า / ลูกค้าเรียบร้อยแล้ว ${deletedCount} รายการ`);
      if (detailPartner?.id && selectedIds.includes(detailPartner.id)) {
        setDetailPartner(null);
      }
      setSelectedIds([]);
      notifyCentralUpdate(centralEvent);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBulkDeleting(false);
    }
  }

  function handleExportCsv() {
    const headers = [
      'รหัส',
      'ภาคส่วน',
      'ประเภทองค์กร',
      'บทบาท',
      'ชื่อหน่วยงาน/บริษัท',
      'ชื่อย่อ',
      'เลขผู้เสียภาษี',
      'สาขา',
      'รหัสหน่วยงาน e-GP',
      'ที่อยู่',
      'จังหวัด',
      'โทรศัพท์องค์กร',
      'อีเมลองค์กร',
      'ผู้ติดต่อหลัก',
      'ตำแหน่งผู้ติดต่อ',
      'เบอร์ผู้ติดต่อ',
      'เครดิตเทอม (วัน)',
      'ธนาคาร',
      'เลขที่บัญชี'
    ];
    const escapeCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = partners.map((p) =>
      [
        p.partner_code,
        p.sector === 'private' ? 'เอกชน' : 'หน่วยงานรัฐ',
        p.org_type,
        ROLE_LABELS[p.partner_role] || p.partner_role,
        p.name,
        p.short_name,
        p.tax_id,
        p.branch_code,
        p.dept_code,
        p.address,
        p.province,
        p.phone,
        p.email,
        p.contact_name,
        p.contact_position,
        p.contact_phone,
        p.credit_term_days ?? 30,
        p.bank_name,
        p.bank_account_no
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const beStamp = `${now.getFullYear() + 543}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    a.download = `partners_database_${beStamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    setCurrentPage(1);
  }, [sectorFilter, roleFilter, search, activeOnly, pageSize]);

  useEffect(() => {
    setSelectedIds([]);
  }, [apiBase]);

  useEffect(() => {
    const validIds = new Set(partners.map((p) => p.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [partners]);

  const orgTypeOptions = form.sector === 'private' ? PRIVATE_ORG_TYPES : GOV_ORG_TYPES;
  const totalPages = Math.max(1, Math.ceil(partners.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pagedPartners = partners.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedSet = new Set(selectedIds);
  const pagedIds = pagedPartners.map((p) => p.id);
  const allPageSelected = pagedIds.length > 0 && pagedIds.every((id) => selectedSet.has(id));

  function toggleSelectOne(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectPage() {
    setSelectedIds((prev) => {
      const nextSet = new Set(prev);
      if (allPageSelected) {
        pagedIds.forEach((id) => nextSet.delete(id));
      } else {
        pagedIds.forEach((id) => nextSet.add(id));
      }
      return Array.from(nextSet);
    });
  }

  function selectAllFiltered() {
    setSelectedIds(partners.map((p) => p.id));
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  return (
    <div className="page-fit-hd">
      {/* Header */}
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              ฐานข้อมูลคู่ค้า & ลูกค้า (หน่วยงานรัฐ / เอกชน)
            </h1>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200 shrink-0">
              {isSalePartners ? 'ฐานข้อมูลแยกเฉพาะ PPIT Sale (ppit-sale.db)' : 'ข้อมูลส่วนกลาง • เชื่อมต่อทุกโมดูล'}
            </span>
          </div>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            จัดการฐานข้อมูลหน่วยงานราชการ รัฐวิสาหกิจ องค์กรเอกชน เลขผู้เสียภาษี ที่อยู่ และรายชื่อผู้ติดต่อ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={openDuplicates}
              className="btn-secondary py-1.5! min-h-8!"
            >
              <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
              ตรวจสอบชื่อซ้ำ
            </button>
          )}
          {canExport && isSalePartners && (
            <button
              type="button"
              onClick={() => openWithTicket('/api/sale/partners/export').catch((e) => notify?.(e.message, 'error'))}
              className="btn-secondary py-1.5! min-h-8!"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ส่งออก Excel
            </button>
          )}
          {canExport && !isSalePartners && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-secondary py-1.5! min-h-8!"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              ส่งออก CSV
            </button>
          )}
          {canWrite && isSalePartners && (
            <button
              type="button"
              onClick={() => {
                setExcelFile(null);
                setExcelModal(true);
              }}
              className="btn-secondary py-1.5! min-h-8!"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              นำเข้า Excel
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={openTaxBatchModal}
              className="btn-secondary py-1.5! min-h-8!"
              title="นำเข้าคู่ค้า / ลูกค้าหลายรายการด้วยการค้นหาเลขผู้เสียภาษี 13 หลักจาก DBD"
            >
              <Search className="w-3.5 h-3.5 mr-1" />
              นำเข้าเลขผู้เสียภาษี (DBD)
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => openCreate('government')}
              className="btn-primary py-1.5! min-h-8!"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              เพิ่มคู่ค้า / ลูกค้า
            </button>
          )}
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" aria-hidden="true" />
              <span className="truncate">คู่ค้า / ลูกค้าทั้งหมด</span>
            </div>
            <div className="text-[10px] text-slate-400 tabular-nums truncate">ใช้งานอยู่ {summary.active_count || 0} ราย</div>
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums shrink-0">{summary.total || 0}</div>
        </div>

        <div className="bg-white rounded-xl border border-sky-200/80 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-sky-700 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              <span className="truncate">หน่วยงานรัฐ</span>
            </div>
            <div className="text-[10px] text-sky-600/80 truncate">รพ. / ท้องถิ่น / ส่วนราชการ</div>
          </div>
          <div className="text-xl font-bold text-sky-900 tabular-nums shrink-0">{summary.government_count || 0}</div>
        </div>

        <div className="bg-white rounded-xl border border-violet-200/80 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-violet-700 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-violet-600 shrink-0" aria-hidden="true" />
              <span className="truncate">ภาคเอกชน</span>
            </div>
            <div className="text-[10px] text-violet-600/80 truncate">บริษัท / หจก. / รพ.เอกชน</div>
          </div>
          <div className="text-xl font-bold text-violet-900 tabular-nums shrink-0">{summary.private_count || 0}</div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200/80 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-emerald-700 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="truncate">ลูกค้า / คู่ค้า</span>
            </div>
            <div className="text-[10px] text-emerald-600/80 tabular-nums truncate">
              ลูกค้า {summary.customer_count || 0} • คู่ค้า {summary.vendor_count || 0}
            </div>
          </div>
          <div className="text-lg font-bold text-emerald-900 tabular-nums shrink-0">
            {summary.customer_count || 0}/{summary.vendor_count || 0}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="shrink-0 bg-white rounded-2xl border border-slate-200 px-3 py-2 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="inline-flex bg-slate-100 p-0.5 rounded-xl shrink-0">
            {[
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'government', label: 'หน่วยงานรัฐ' },
              { id: 'private', label: 'ภาคเอกชน' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSectorFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  sectorFilter === tab.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 md:justify-end">
            <div className="relative flex-1 md:max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ, รหัส, Tax ID, ผู้ติดต่อ, จังหวัด..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700"
            >
              <option value="all">ทุกบทบาท (ลูกค้า & คู่ค้า)</option>
              <option value="customer">ลูกค้า (Customer)</option>
              <option value="vendor">คู่ค้า / ผู้ขาย (Vendor)</option>
              <option value="both">ทั้งลูกค้าและคู่ค้า</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 px-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              เฉพาะที่ใช้งาน
            </label>
          </div>
        </div>
      </div>

      {canDelete && selectedIds.length > 0 && (
        <div className="shrink-0 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full font-semibold bg-rose-600 text-white tabular-nums">
              เลือกแล้ว {selectedIds.length} รายการ
            </span>
            {selectedIds.length < partners.length && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="text-indigo-700 hover:underline font-medium"
              >
                เลือกทั้งหมดที่กรอง ({partners.length} รายการ)
              </button>
            )}
            <button
              type="button"
              onClick={clearSelection}
              className="text-slate-600 hover:text-slate-900 underline"
            >
              ยกเลิกการเลือก
            </button>
          </div>
          <button
            type="button"
            onClick={handleBulkDelete}
            disabled={bulkDeleting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 transition"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            {bulkDeleting ? 'กำลังลบ...' : `ลบที่เลือก (${selectedIds.length})`}
          </button>
        </div>
      )}

      {/* Responsive List: Mobile Cards + Desktop Zero-Scroll Auto-Fit Table */}
      <div className="card-fit-hd">
        <div
          ref={tableWrapRef}
          tabIndex={0}
          role="region"
          aria-label="ตารางฐานข้อมูลคู่ค้าและลูกค้า"
          className="table-fit-hd"
        >
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-400">กำลังโหลดฐานข้อมูลคู่ค้า / ลูกค้า...</div>
          ) : partners.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Building2 className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
              <div className="text-sm font-medium text-slate-600">ไม่พบข้อมูลคู่ค้า / ลูกค้าตามเงื่อนไขที่เลือก</div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => openCreate(sectorFilter === 'private' ? 'private' : 'government')}
                  className="btn-primary"
                >
                  + เพิ่มรายการใหม่
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-slate-100">
                {pagedPartners.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => openDetail(p)}
                    className={`p-4 space-y-2.5 cursor-pointer hover:bg-indigo-50/30 transition ${
                      selectedSet.has(p.id) ? 'bg-rose-50/40' : !p.is_active ? 'opacity-65 bg-slate-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canDelete && (
                          <input
                            type="checkbox"
                            checked={selectedSet.has(p.id)}
                            onChange={() => toggleSelectOne(p.id)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`เลือก ${p.name}`}
                            className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                        )}
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800">
                          {p.partner_code}
                        </span>
                        {p.sector === 'private' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 text-violet-700 border border-violet-200">
                            <Briefcase className="w-3 h-3" aria-hidden="true" /> เอกชน
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                            <Landmark className="w-3 h-3" aria-hidden="true" /> หน่วยงานรัฐ
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700">
                          {ROLE_LABELS[p.partner_role] || p.partner_role}
                        </span>
                      </div>
                      {p.is_active ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> ใช้งาน
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 shrink-0">
                          <Ban className="w-3 h-3" aria-hidden="true" /> ปิดใช้งาน
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">{p.name}</span>
                        {isDbdInactive(p.dbd_status) && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            DBD: {p.dbd_status}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                        {p.branch_code && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            p.branch_code === 'สำนักงานใหญ่'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}>
                            {p.branch_code}
                          </span>
                        )}
                        {p.org_type && <span>{p.org_type}</span>}
                        {p.province && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" /> {p.province}
                          </span>
                        )}
                      </div>
                    </div>

                    {(p.tax_id || p.dept_code) && (
                      <div className="text-[11px] text-slate-600 font-mono flex flex-wrap gap-3">
                        {p.tax_id && <span>Tax: {p.tax_id}</span>}
                        {p.dept_code && <span>e-GP: {p.dept_code}</span>}
                      </div>
                    )}

                    {(p.contact_name || p.contact_phone || p.phone) && (
                      <div className="text-xs text-slate-700 flex flex-wrap items-center gap-3">
                        {p.contact_name && <span className="font-medium">{p.contact_name}</span>}
                        {(p.contact_phone || p.phone) && (
                          <a
                            href={`tel:${p.contact_phone || p.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-indigo-600 font-medium hover:underline"
                          >
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            {p.contact_phone || p.phone}
                          </a>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openDetail(p)}
                        className="btn-secondary py-1.5! px-3! min-h-9!"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        รายละเอียด
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="btn-soft-amber py-1.5! px-3! min-h-9!"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          แก้ไข
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          aria-label={`ลบ ${p.name}`}
                          className="btn-icon text-rose-600 hover:bg-rose-50 ml-auto"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <table className="hidden md:table w-full text-left border-collapse">
                <thead className="bg-slate-50/95">
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    {canDelete && (
                      <th className="w-10 py-2.5 px-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleSelectPage}
                          aria-label="เลือกทั้งหมดในหน้านี้"
                          className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3 whitespace-nowrap">รหัส / สถานะ</th>
                    <th className="py-2.5 px-3">ชื่อหน่วยงาน / บริษัท</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">สาขา</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">ภาคส่วน / บทบาท</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">เลขผู้เสียภาษี / รหัส e-GP</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">ผู้ติดต่อหลัก</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">ติดต่อองค์กร</th>
                    <th className="py-2.5 px-3 text-right sticky right-0 z-10 bg-slate-50/95 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {pagedPartners.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => openDetail(p)}
                      className={`group hover:bg-indigo-50/40 transition cursor-pointer ${
                        selectedSet.has(p.id) ? 'bg-rose-50/40' : !p.is_active ? 'opacity-60 bg-slate-50/40' : ''
                      }`}
                    >
                      {canDelete && (
                        <td
                          className="py-2 px-2.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSet.has(p.id)}
                            onChange={() => toggleSelectOne(p.id)}
                            aria-label={`เลือก ${p.name}`}
                            className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800">{p.partner_code}</div>
                        {p.is_active ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> ใช้งาน
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                            <Ban className="w-3 h-3" aria-hidden="true" /> ปิดใช้งาน
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 max-w-[300px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-slate-900 truncate" title={p.name}>{p.name}</span>
                          {isDbdInactive(p.dbd_status) && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                              DBD: {p.dbd_status}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 truncate">
                          {p.org_type && <span className="truncate">{p.org_type}</span>}
                          {p.province && (
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" /> {p.province}
                            </span>
                          )}
                          {(p.contract_count > 0 || p.incoming_count > 0 || p.outgoing_count > 0) && (
                            <span className="text-[10px] text-indigo-700 font-medium shrink-0 tabular-nums">
                              • สัญญา {p.contract_count || 0} / รับ {p.incoming_count || 0} / ออก {p.outgoing_count || 0}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          !p.branch_code || p.branch_code === 'สำนักงานใหญ่'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}>
                          {p.branch_code || 'สำนักงานใหญ่'}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          {p.sector === 'private' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200">
                              <Briefcase className="w-3 h-3" aria-hidden="true" /> เอกชน
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                              <Landmark className="w-3 h-3" aria-hidden="true" /> หน่วยงานรัฐ
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700">
                            {ROLE_LABELS[p.partner_role] || p.partner_role}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-mono text-slate-700">{p.tax_id || '—'}</div>
                        {p.dept_code && <div className="text-[10px] text-slate-500 font-mono">e-GP: {p.dept_code}</div>}
                      </td>
                      <td className="py-2 px-3 max-w-[180px]">
                        {p.contact_name || p.contact_phone ? (
                          <div className="min-w-0">
                            <div className="font-medium text-slate-800 truncate">{p.contact_name || '—'}</div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 truncate">
                              {p.contact_phone && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Phone className="w-3 h-3" aria-hidden="true" /> {p.contact_phone}
                                </span>
                              )}
                              {p.contacts_count > 0 && (
                                <span className="text-indigo-600 font-medium tabular-nums">+{p.contacts_count}</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">ยังไม่ได้ระบุ</span>
                        )}
                      </td>
                      <td className="py-2 px-3 max-w-[180px]">
                        <div className="text-[11px] text-slate-600 truncate">
                          {p.phone && (
                            <span className="inline-flex items-center gap-1 mr-2">
                              <Phone className="w-3 h-3 text-slate-400" aria-hidden="true" /> {p.phone}
                            </span>
                          )}
                          {p.email && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <Mail className="w-3 h-3 text-slate-400" aria-hidden="true" /> {p.email}
                            </span>
                          )}
                          {!p.phone && !p.email && <span className="text-slate-400">—</span>}
                        </div>
                      </td>
                      <td
                        className="py-2 px-3 text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-indigo-50/90 shadow-[-6px_0_12px_-6px_rgba(15,23,42,0.08)]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(p)}
                            aria-label={`ดูรายละเอียด ${p.name}`}
                            className="btn-icon min-h-7! min-w-7! text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="ดูรายละเอียด"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              aria-label={`แก้ไข ${p.name}`}
                              className="btn-icon min-h-7! min-w-7! text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                              title="แก้ไข"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(p)}
                              aria-label={`ลบ ${p.name}`}
                              className="btn-icon min-h-7! min-w-7! text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                              title="ลบ"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>

        {!loading && partners.length > 0 && (
          <PaginationBar
            totalItems={partners.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            autoFit={true}
          />
        )}
      </div>

      {/* Duplicate check Modal */}
      {dupOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-3xl shadow-2xl modal-panel-hd-md animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-base font-bold text-slate-900">ตรวจสอบชื่อคู่ค้าที่อาจซ้ำกัน</h2>
                <p className="text-xs text-slate-500 mt-0.5">ชื่อที่เหมือนกันหรือต่างกันไม่เกิน 2 ตัวอักษร (เช่น พิมพ์ผิด) เลือกรายการที่ต้องการเก็บไว้</p>
              </div>
              <button
                onClick={() => setDupOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-3 text-xs">
              {dupLoading ? (
                <div className="text-center text-slate-400 py-6">กำลังตรวจสอบ...</div>
              ) : dupPairs.length === 0 ? (
                <div className="text-center text-emerald-700 font-medium py-6">ไม่พบรายการที่อาจซ้ำกัน</div>
              ) : (
                dupPairs.map((pair) => (
                  <div key={`${pair.a.id}-${pair.b.id}`} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
                    <div className="font-semibold text-slate-800">
                      {pair.a.name} <span className="text-slate-400 font-normal">({pair.a.partner_code})</span>
                      {'  ↔  '}
                      {pair.b.name} <span className="text-slate-400 font-normal">({pair.b.partner_code})</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleMerge(pair.a, pair.b)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
                      >
                        เก็บ "{pair.a.name}"
                      </button>
                      <button
                        onClick={() => handleMerge(pair.b, pair.a)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
                      >
                        เก็บ "{pair.b.name}"
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailPartner && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-3xl shadow-2xl modal-panel-hd-lg animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-200 text-slate-800">
                    {detailPartner.partner_code}
                  </span>
                  {detailPartner.sector === 'private' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-100 text-violet-700">
                      ภาคเอกชน
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-700">
                      หน่วยงานรัฐ
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                    {ROLE_LABELS[detailPartner.partner_role] || detailPartner.partner_role}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-1.5 truncate">{detailPartner.name}</h2>
                {detailPartner.org_type && <p className="text-xs text-slate-500">{detailPartner.org_type}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    const target = detailPartner;
                    setDetailPartner(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" /> แก้ไข
                </button>
                <button
                  onClick={() => setDetailPartner(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {detailLoading ? (
                <div className="p-6 text-center text-xs text-slate-400">กำลังโหลดข้อมูล...</div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 mb-2">
                        <Building2 className="w-4 h-4 text-indigo-500" /> ข้อมูลองค์กรและภาษี
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">ชื่อย่อ:</span>
                        <span className="col-span-2 font-medium text-slate-800">{detailPartner.short_name || '—'}</span>
                        <span className="text-slate-500">เลขผู้เสียภาษี:</span>
                        <span className="col-span-2 font-mono text-slate-800">{detailPartner.tax_id || '—'}</span>
                        <span className="text-slate-500">สาขา:</span>
                        <span className="col-span-2 text-slate-800">{detailPartner.branch_code || 'สำนักงานใหญ่'}</span>
                        {detailPartner.sector === 'government' && (
                          <>
                            <span className="text-slate-500">รหัส e-GP:</span>
                            <span className="col-span-2 font-mono text-slate-800">{detailPartner.dept_code || '—'}</span>
                          </>
                        )}
                        <span className="text-slate-500">ที่อยู่:</span>
                        <span className="col-span-2 text-slate-800">
                          {detailPartner.address ||
                            formatThaiAddress({
                              house_no: detailPartner.address_no,
                              building: detailPartner.address_building,
                              soi: detailPartner.address_soi,
                              road: detailPartner.address_road,
                              address_line: detailPartner.address_line,
                              moo: detailPartner.address_moo,
                              subdistrict: detailPartner.address_subdistrict,
                              district: detailPartner.address_district,
                              province: detailPartner.province,
                              postal_code: detailPartner.postal_code
                            }) ||
                            '—'}
                        </span>
                        <span className="text-slate-500">จังหวัด / รหัส ปณ.:</span>
                        <span className="col-span-2 text-slate-800">
                          {[detailPartner.province, detailPartner.postal_code].filter(Boolean).join(' ') || '—'}
                        </span>
                        <span className="text-slate-500">โทรศัพท์:</span>
                        <span className="col-span-2 text-slate-800">{detailPartner.phone || '—'}</span>
                        <span className="text-slate-500">อีเมล:</span>
                        <span className="col-span-2 text-slate-800">{detailPartner.email || '—'}</span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5 mb-2">
                        <CreditCard className="w-4 h-4 text-emerald-500" /> การเงินและผู้ติดต่อหลัก
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <span className="text-slate-500">เครดิตเทอม:</span>
                        <span className="col-span-2 text-slate-800">{detailPartner.credit_term_days ?? 30} วัน</span>
                        <span className="text-slate-500">วิธีชำระเงิน:</span>
                        <span className="col-span-2 text-slate-800">{detailPartner.payment_method || '—'}</span>
                        <span className="text-slate-500">ธนาคาร:</span>
                        <span className="col-span-2 text-slate-800">
                          {detailPartner.bank_name ? `${detailPartner.bank_name} (${detailPartner.bank_account_no || '-'})` : '—'}
                        </span>
                        <span className="text-slate-500">ผู้ติดต่อหลัก:</span>
                        <span className="col-span-2 font-semibold text-slate-800">
                          {detailPartner.contact_name || '—'}{' '}
                          {detailPartner.contact_position ? `(${detailPartner.contact_position})` : ''}
                        </span>
                        <span className="text-slate-500">เบอร์ผู้ติดต่อ:</span>
                        <span className="col-span-2 text-slate-800">{detailPartner.contact_phone || '—'}</span>
                        <span className="text-slate-500">อีเมล / LINE:</span>
                        <span className="col-span-2 text-slate-800">
                          {[detailPartner.contact_email, detailPartner.contact_line].filter(Boolean).join(' • ') || '—'}
                        </span>
                        <span className="text-slate-500">หมายเหตุ:</span>
                        <span className="col-span-2 text-slate-700">{detailPartner.notes || '—'}</span>
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const cleanTax = String(detailPartner.tax_id || '').replace(/\D/g, '');
                    const canSyncDbd = cleanTax.length === 13 && !cleanTax.startsWith('0994');
                    const showDbdCard =
                      detailPartner.sector === 'private' ||
                      Boolean(detailPartner.dbd_status || detailPartner.register_capital || detailPartner.tsic_code) ||
                      canSyncDbd;
                    if (!showDbdCard) return null;
                    const inactive = isDbdInactive(detailPartner.dbd_status);
                    const ageLabel = formatThaiAge(detailPartner.register_date);
                    return (
                      <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/35 p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-indigo-950 flex flex-wrap items-center gap-2">
                            <Landmark className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span>ข้อมูลทะเบียนนิติบุคคล (กรมพัฒนาธุรกิจการค้า • DBD)</span>
                            {detailPartner.dbd_status && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  inactive
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {detailPartner.dbd_status}
                              </span>
                            )}
                          </div>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => handleSyncPartnerDbd(detailPartner)}
                              disabled={!canSyncDbd || syncingDbdId === detailPartner.id}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 disabled:cursor-not-allowed font-semibold cursor-pointer"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${syncingDbdId === detailPartner.id ? 'animate-spin' : ''}`} />
                              {syncingDbdId === detailPartner.id ? 'กำลังตรวจสอบ...' : 'เช็กสถานะล่าสุดจาก DBD'}
                            </button>
                          )}
                        </div>

                        {detailPartner.dbd_status ||
                        detailPartner.name_en ||
                        detailPartner.register_capital !== null && detailPartner.register_capital !== undefined ||
                        detailPartner.tsic_code ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
                            <div className="flex gap-2">
                              <span className="text-slate-500 w-28 shrink-0">ชื่อภาษาอังกฤษ:</span>
                              <span className="text-slate-800 font-medium">{detailPartner.name_en || '—'}</span>
                            </div>
                            <div className="flex gap-2">
                              <span className="text-slate-500 w-28 shrink-0">วันที่จดทะเบียน:</span>
                              <span className="text-slate-800">
                                {detailPartner.register_date || '—'}
                                {ageLabel ? ` (${ageLabel})` : ''}
                              </span>
                            </div>
                            <div className="flex gap-2">
                              <span className="text-slate-500 w-28 shrink-0">ทุนจดทะเบียน:</span>
                              <span className="text-slate-800 font-semibold tabular-nums">
                                {formatBaht(detailPartner.register_capital)}
                              </span>
                            </div>
                            <div className="flex gap-2">
                              <span className="text-slate-500 w-28 shrink-0">ทุนชำระแล้ว:</span>
                              <span className="text-slate-800 tabular-nums">
                                {formatBaht(detailPartner.paid_up_capital)}
                              </span>
                            </div>
                            <div className="flex gap-2 sm:col-span-2">
                              <span className="text-slate-500 w-28 shrink-0">ประเภทธุรกิจ:</span>
                              <span className="text-slate-800">
                                {detailPartner.tsic_code ? (
                                  <span className="font-mono text-indigo-700 font-semibold mr-1.5">
                                    [{detailPartner.tsic_code}]
                                  </span>
                                ) : null}
                                {detailPartner.business_objective || '—'}
                              </span>
                            </div>
                            {detailPartner.dbd_synced_at && (
                              <div className="flex gap-2 sm:col-span-2 text-[11px] text-slate-500">
                                <span className="w-28 shrink-0">อัปเดต DBD ล่าสุด:</span>
                                <span>{String(detailPartner.dbd_synced_at).replace('T', ' ').slice(0, 19)}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-600">
                            {canSyncDbd
                              ? 'ยังไม่มีข้อมูลทะเบียน DBD ในระบบ — กดปุ่ม "เช็กสถานะล่าสุดจาก DBD" เพื่อดึงทุนจดทะเบียน ประเภทธุรกิจ และสถานะกิจการได้ฟรี'
                              : 'ระบุเลขผู้เสียภาษี 13 หลัก (นิติบุคคล) เพื่อใช้งานการตรวจสอบข้อมูลกับกรมพัฒนาธุรกิจการค้า'}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {(detailPartner.contacts || []).length > 0 && (
                    <div className="rounded-2xl border border-slate-200 p-4">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-3">
                        <Users className="w-4 h-4 text-indigo-500" /> รายชื่อผู้ติดต่อเพิ่มเติม ({detailPartner.contacts.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {detailPartner.contacts.map((ct, idx) => (
                          <div key={ct.id || idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                            <div className="font-semibold text-slate-900">
                              {ct.full_name} {ct.position && <span className="text-slate-500 font-normal">• {ct.position}</span>}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-3">
                              {ct.department && <span>แผนก: {ct.department}</span>}
                              {ct.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3" /> {ct.phone}
                                </span>
                              )}
                              {ct.email && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="w-3 h-3" /> {ct.email}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Linked 360° Document History */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2">
                      <div className="font-bold text-slate-800 flex items-center justify-between">
                        <span>สัญญาที่เชื่อมโยง</span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px]">
                          {(detailPartner.contracts || []).length}
                        </span>
                      </div>
                      {(detailPartner.contracts || []).length === 0 ? (
                        <div className="text-[11px] text-slate-400">ยังไม่มีสัญญาที่เชื่อมโยง</div>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {detailPartner.contracts.map((c) => (
                            <div key={c.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
                              <div className="font-semibold text-indigo-700 truncate">
                                {c.ref_no ? `[${c.ref_no}] ` : ''}{c.contract_no}
                              </div>
                              <div className="text-[11px] text-slate-500 flex justify-between mt-0.5">
                                <span>{c.contract_type}</span>
                                <span>{c.status}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2">
                      <div className="font-bold text-slate-800 flex items-center justify-between">
                        <span>หนังสือรับจากหน่วยงาน</span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[10px]">
                          {(detailPartner.incoming || []).length}
                        </span>
                      </div>
                      {(detailPartner.incoming || []).length === 0 ? (
                        <div className="text-[11px] text-slate-400">ยังไม่มีหนังสือรับ</div>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {detailPartner.incoming.map((inc) => (
                            <div key={inc.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
                              <div className="font-semibold text-slate-800 truncate">{inc.doc_number}</div>
                              <div className="text-[11px] text-slate-600 truncate">{inc.subject}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 p-3.5 space-y-2">
                      <div className="font-bold text-slate-800 flex items-center justify-between">
                        <span>หนังสือออกถึงหน่วยงาน</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px]">
                          {(detailPartner.outgoing || []).length}
                        </span>
                      </div>
                      {(detailPartner.outgoing || []).length === 0 ? (
                        <div className="text-[11px] text-slate-400">ยังไม่มีหนังสือออก</div>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {detailPartner.outgoing.map((out) => (
                            <div key={out.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
                              <div className="font-semibold text-slate-800 truncate">{out.doc_number}</div>
                              <div className="text-[11px] text-slate-600 truncate">{out.subject}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="modal-backdrop-hd">
          <div className="bg-white rounded-3xl shadow-2xl modal-panel-hd-lg animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? `แก้ไขข้อมูลคู่ค้า / ลูกค้า (${editing.partner_code})` : 'เพิ่มคู่ค้า / ลูกค้าใหม่'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Section 1: Organization */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-indigo-700 uppercase tracking-wider">1. ข้อมูลองค์กร / หน่วยงาน</div>

                {/* Quick Tax ID Lookup Box */}
                <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="partner-tax-id-lookup" className="font-semibold text-indigo-950">
                      เลขผู้เสียภาษี / เลขทะเบียนนิติบุคคล (13 หลัก)
                    </label>
                    <span className="text-[11px] text-indigo-700">
                      ตรวจซ้ำในระบบ &amp; ดึงข้อมูลบริษัท-ที่อยู่จากกรมพัฒนาธุรกิจการค้า (DBD)
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="partner-tax-id-lookup"
                      type="text"
                      inputMode="numeric"
                      value={form.tax_id}
                      onChange={(e) => {
                        setForm({ ...form, tax_id: e.target.value });
                        if (taxLookupInfo) setTaxLookupInfo(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleTaxIdLookup();
                        }
                      }}
                      maxLength={17}
                      placeholder="พิมพ์เลข 13 หลัก เช่น 0107544000108 แล้วกดค้นหา"
                      className="flex-1 px-3 py-2 rounded-xl border border-indigo-200 bg-white font-mono text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleTaxIdLookup}
                      disabled={taxLookupBusy || String(form.tax_id || '').replace(/\D/g, '').length !== 13}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                    >
                      {taxLookupBusy ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      {taxLookupBusy ? 'กำลังค้นหา...' : 'ค้นหาข้อมูล (DBD)'}
                    </button>
                  </div>

                  {taxLookupInfo && (
                    <div className="space-y-2 pt-0.5">
                      {taxLookupInfo.existing?.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1.5">
                          <div className="font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            {isSalePartners ? 'พบเลขผู้เสียภาษีนี้ในฐานข้อมูล PPIT Sale แล้ว:' : 'พบเลขผู้เสียภาษีนี้ในฐานข้อมูล PPIT Doc แล้ว:'}
                          </div>
                          {taxLookupInfo.existing.map((dup) => (
                            <div key={dup.id} className="flex flex-wrap items-center justify-between gap-2 pl-5">
                              <span>
                                <span className="font-mono font-semibold">{dup.partner_code}</span> — {dup.name}{' '}
                                <span className="text-[11px] text-rose-700">({dup.branch_code || 'สำนักงานใหญ่'})</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setModalOpen(false);
                                  openDetail(dup);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 font-semibold text-[11px] cursor-pointer"
                              >
                                เปิดดูรายการเดิม
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {taxLookupInfo.found && taxLookupInfo.meta ? (
                        <div
                          className={`p-2.5 rounded-xl border ${
                            taxLookupInfo.meta.is_active_juristic
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-rose-50 border-rose-200 text-rose-900'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 font-semibold">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>ดึงข้อมูลจาก DBD สำเร็จ</span>
                            {taxLookupInfo.meta.status && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] ${
                                  taxLookupInfo.meta.is_active_juristic
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                สถานะ: {taxLookupInfo.meta.status}
                              </span>
                            )}
                            {taxLookupInfo.meta.juristic_type && (
                              <span className="text-[11px] font-normal opacity-80">
                                ({taxLookupInfo.meta.juristic_type})
                              </span>
                            )}
                          </div>
                          {taxLookupInfo.meta.name_en && (
                            <div className="text-[11px] pl-6 mt-0.5 opacity-85">{taxLookupInfo.meta.name_en}</div>
                          )}
                          {(taxLookupInfo.meta.register_capital !== null &&
                            taxLookupInfo.meta.register_capital !== undefined) ||
                          taxLookupInfo.meta.register_date ||
                          taxLookupInfo.meta.business_objective ? (
                            <div className="flex flex-wrap gap-1.5 pl-6 mt-1.5 text-[11px]">
                              {taxLookupInfo.meta.register_capital !== null &&
                                taxLookupInfo.meta.register_capital !== undefined && (
                                  <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-current/15 font-medium">
                                    ทุนจดทะเบียน {formatBaht(taxLookupInfo.meta.register_capital)}
                                  </span>
                                )}
                              {taxLookupInfo.meta.register_date && (
                                <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-current/15">
                                  จดทะเบียน {taxLookupInfo.meta.register_date}
                                </span>
                              )}
                              {taxLookupInfo.meta.business_objective && (
                                <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-current/15">
                                  {taxLookupInfo.meta.tsic_code ? `[${taxLookupInfo.meta.tsic_code}] ` : ''}
                                  {taxLookupInfo.meta.business_objective}
                                </span>
                              )}
                            </div>
                          ) : null}
                          {!taxLookupInfo.data?.postal_code && (
                            <div className="text-[11px] pl-6 mt-1 text-amber-700 font-medium">
                              * กรุณาตรวจสอบและกรอกรหัสไปรษณีย์ 5 หลักเพิ่มเติมด้านล่าง
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`p-2.5 rounded-xl border text-[11px] ${
                            taxLookupInfo.upstream_unavailable
                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          {taxLookupInfo.message}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ภาคส่วน *</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSectorChange('government')}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                          form.sector === 'government'
                            ? 'bg-sky-50 border-sky-500 text-sky-700'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <Landmark className="w-3.5 h-3.5" /> รัฐ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSectorChange('private')}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                          form.sector === 'private'
                            ? 'bg-violet-50 border-violet-500 text-violet-700'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <Briefcase className="w-3.5 h-3.5" /> เอกชน
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">บทบาท *</label>
                    <select
                      value={form.partner_role}
                      onChange={(e) => setForm({ ...form, partner_role: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="customer">ลูกค้า (Customer)</option>
                      <option value="vendor">คู่ค้า / ผู้ขาย (Vendor)</option>
                      <option value="both">ทั้งลูกค้าและคู่ค้า</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">รหัสคู่ค้า / ลูกค้า *</label>
                    <input
                      type="text"
                      value={form.partner_code}
                      onChange={(e) => setForm({ ...form, partner_code: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ชื่อหน่วยงาน / บริษัท *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder={form.sector === 'government' ? 'เช่น โรงพยาบาลอุดรธานี' : 'เช่น บริษัท ตัวอย่าง จำกัด'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ชื่อย่อ / ชื่อเรียก</label>
                    <input
                      type="text"
                      value={form.short_name}
                      onChange={(e) => setForm({ ...form, short_name: e.target.value })}
                      placeholder="เช่น รพ.อุดรธานี"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ประเภทองค์กร</label>
                    <select
                      value={orgTypeOptions.includes(form.org_type) ? form.org_type : '__custom'}
                      onChange={(e) => {
                        if (e.target.value !== '__custom') setForm({ ...form, org_type: e.target.value });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      {orgTypeOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {!orgTypeOptions.includes(form.org_type) && form.org_type && (
                        <option value="__custom">{form.org_type}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-semibold text-slate-700">สาขา</label>
                      {Array.isArray(taxLookupInfo?.branches) && taxLookupInfo.branches.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setBranchPicker({
                              taxId: String(form.tax_id || '').replace(/\D/g, ''),
                              companyName: form.name || '',
                              branches: taxLookupInfo.branches,
                              hasMore: Boolean(taxLookupInfo.branches_has_more),
                              nextStart: taxLookupInfo.branches_next_start || 0,
                              loadingMore: false,
                              filterText: '',
                              searchBranchNo: '',
                              mode: 'form',
                              bulkItem: null
                            })
                          }
                          className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                        >
                          เลือกสาขาอื่น ({taxLookupInfo.branches.length}{taxLookupInfo.branches_has_more ? '+' : ''})
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={form.branch_code}
                      onChange={(e) => setForm({ ...form, branch_code: e.target.value })}
                      placeholder="สำนักงานใหญ่"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {form.sector === 'government' ? 'รหัสหน่วยงาน (e-GP)' : 'เว็บไซต์'}
                    </label>
                    {form.sector === 'government' ? (
                      <input
                        type="text"
                        value={form.dept_code}
                        onChange={(e) => setForm({ ...form, dept_code: e.target.value })}
                        placeholder="เช่น 2100200000"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                      />
                    ) : (
                      <input
                        type="text"
                        value={form.website}
                        onChange={(e) => setForm({ ...form, website: e.target.value })}
                        placeholder="https://..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Section 2: Address & Contact */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-indigo-700 uppercase tracking-wider">2. ที่อยู่และข้อมูลติดต่อองค์กร</div>
                <ThaiAddressFields
                  idPrefix="partner-addr"
                  previewLabel="ตัวอย่างที่อยู่ที่จัดรูปแบบแล้ว"
                  value={{
                    house_no: form.address_no,
                    building: form.address_building,
                    moo: form.address_moo,
                    soi: form.address_soi,
                    road: form.address_road,
                    address_line: form.address_line,
                    subdistrict: form.address_subdistrict,
                    district: form.address_district,
                    province: form.province,
                    postal_code: form.postal_code
                  }}
                  onChange={(next) =>
                    setForm((prev) => ({
                      ...prev,
                      address_no: next.house_no,
                      address_building: next.building,
                      address_moo: next.moo,
                      address_soi: next.soi,
                      address_road: next.road,
                      address_line: next.address_line,
                      address_subdistrict: next.subdistrict,
                      address_district: next.district,
                      province: next.province,
                      postal_code: next.postal_code,
                      address: formatThaiAddress(next, { multiline: false })
                    }))
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">เบอร์โทรศัพท์องค์กร</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">อีเมลองค์กร</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Primary Contact & Extra Contacts */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-indigo-700 uppercase tracking-wider">3. ผู้ติดต่อ</div>
                  <button
                    type="button"
                    onClick={addExtraContact}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> เพิ่มผู้ติดต่อย่อย
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ชื่อผู้ติดต่อหลัก</label>
                    <input
                      type="text"
                      value={form.contact_name}
                      onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ตำแหน่ง</label>
                    <input
                      type="text"
                      value={form.contact_position}
                      onChange={(e) => setForm({ ...form, contact_position: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">เบอร์โทรผู้ติดต่อ</label>
                    <input
                      type="text"
                      value={form.contact_phone}
                      onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">LINE ID / อีเมล</label>
                    <input
                      type="text"
                      value={form.contact_line}
                      onChange={(e) => setForm({ ...form, contact_line: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                {form.contacts.map((ct, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 items-center">
                    <input
                      type="text"
                      value={ct.full_name}
                      onChange={(e) => updateExtraContact(idx, 'full_name', e.target.value)}
                      placeholder="ชื่อ-สกุล"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                    <input
                      type="text"
                      value={ct.position}
                      onChange={(e) => updateExtraContact(idx, 'position', e.target.value)}
                      placeholder="ตำแหน่ง"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                    <input
                      type="text"
                      value={ct.department}
                      onChange={(e) => updateExtraContact(idx, 'department', e.target.value)}
                      placeholder="แผนก/ฝ่าย"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                    <input
                      type="text"
                      value={ct.phone}
                      onChange={(e) => updateExtraContact(idx, 'phone', e.target.value)}
                      placeholder="เบอร์โทร"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={ct.email}
                        onChange={(e) => updateExtraContact(idx, 'email', e.target.value)}
                        placeholder="อีเมล"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeExtraContact(idx)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Section 4: Finance & Bank */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-indigo-700 uppercase tracking-wider">4. เงื่อนไขการเงินและบัญชีธนาคาร</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">เครดิตเทอม (วัน)</label>
                    <input
                      type="number"
                      value={form.credit_term_days}
                      onChange={(e) => setForm({ ...form, credit_term_days: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">วิธีชำระเงิน</label>
                    <input
                      type="text"
                      value={form.payment_method}
                      onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                      placeholder="โอนเงิน / GFMIS"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ธนาคาร</label>
                    <input
                      type="text"
                      value={form.bank_name}
                      onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">เลขที่บัญชี</label>
                    <input
                      type="text"
                      value={form.bank_account_no}
                      onChange={(e) => setForm({ ...form, bank_account_no: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ชื่อบัญชี</label>
                    <input
                      type="text"
                      value={form.bank_account_name}
                      onChange={(e) => setForm({ ...form, bank_account_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                  <div className="sm:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">หมายเหตุ</label>
                    <input
                      type="text"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 mt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    สถานะเปิดใช้งาน
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : editing ? 'บันทึกการแก้ไข' : 'เพิ่มคู่ค้า / ลูกค้า'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Tax ID (DBD) Import Modal */}
      {taxBatchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl my-6 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Search className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  นำเข้าคู่ค้า / ลูกค้าด้วยเลขผู้เสียภาษีหลายรายการ (DBD)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  วางเลขประจำตัวผู้เสียภาษี 13 หลักหลายๆ เลขเพื่อค้นหาข้อมูลจากกรมพัฒนาธุรกิจการค้า (DBD) พร้อมกัน (สูงสุด 300 เลข/ครั้ง)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTaxBatchOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    วางเลขผู้เสียภาษี 13 หลัก (คั่นด้วยขึ้นบรรทัดใหม่, จุลภาค หรือเว้นวรรค)
                  </label>
                  <textarea
                    rows={4}
                    value={taxBatchText}
                    onChange={(e) => setTaxBatchText(e.target.value)}
                    placeholder={'ตัวอย่าง:\n0105560000001\n0105561000002\n0413558001059'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {(() => {
                    const parsed = parseBatchTaxIds(taxBatchText);
                    return (
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span>
                          พบเลขผู้เสียภาษี 13 หลัก{' '}
                          <strong className="text-indigo-700 font-mono">{parsed.valid.length}</strong> เลข
                        </span>
                        {parsed.invalidCount > 0 && (
                          <span className="text-amber-600">
                            (ข้ามรูปแบบไม่ครบ 13 หลัก {parsed.invalidCount} รายการ)
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">บทบาทเมื่อนำเข้า</label>
                    <select
                      value={taxBatchRole}
                      onChange={(e) => setTaxBatchRole(e.target.value)}
                      disabled={taxBatchBusy}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="customer">ลูกค้า (Customer)</option>
                      <option value="vendor">คู่ค้า / ผู้ขาย (Vendor)</option>
                      <option value="both">ทั้งลูกค้าและคู่ค้า</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      หน่วงเวลาต่อเลข (กัน DBD บล็อก)
                    </label>
                    <select
                      value={taxBatchDelayMs}
                      onChange={(e) => setTaxBatchDelayMs(Number(e.target.value) || 1500)}
                      disabled={taxBatchBusy}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value={1000}>1.0 วินาที / เลข (เร็ว)</option>
                      <option value={1500}>1.5 วินาที / เลข (แนะนำ)</option>
                      <option value={2000}>2.0 วินาที / เลข (ปลอดภัย)</option>
                      <option value={3000}>3.0 วินาที / เลข (ปลอดภัยสูงสุด)</option>
                    </select>
                  </div>
                  {taxBatchBusy ? (
                    <button
                      type="button"
                      onClick={() => {
                        taxBatchAbortRef.current = true;
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-4 h-4" aria-hidden="true" />
                      หยุดค้นหา ({taxBatchProgress?.current || 0}/{taxBatchProgress?.total || 0})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBulkTaxLookup()}
                      disabled={parseBatchTaxIds(taxBatchText).valid.length === 0}
                      className="w-full btn-primary py-2! justify-center"
                    >
                      <Search className="w-4 h-4" aria-hidden="true" />
                      ค้นหาข้อมูลจาก DBD ({parseBatchTaxIds(taxBatchText).valid.length} เลข)
                    </button>
                  )}
                </div>
              </div>

              {taxBatchBusy && taxBatchProgress && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-indigo-900">
                    <span className="font-semibold flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" aria-hidden="true" />
                      กำลังค้นหา {taxBatchProgress.current} / {taxBatchProgress.total} เลข
                      <span className="font-mono text-indigo-700">({taxBatchProgress.currentTaxId})</span>
                    </span>
                    <span className="text-[11px] text-indigo-700">
                      หน่วงเวลา {(taxBatchDelayMs / 1000).toFixed(1)} วินาที/เลข เพื่อป้องกัน DBD บล็อก
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-indigo-100 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-300"
                      style={{ width: `${Math.round((taxBatchProgress.current / Math.max(1, taxBatchProgress.total)) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {taxBatchResult && (() => {
                const items = taxBatchResult.items || [];
                const remainingReady = items.filter(
                  (it) => it.found && it.data && (!it.existing || it.existing.length === 0) && !taxBatchImportedMap[it.tax_id]
                );
                const unavailableIds = items.filter((it) => it.upstream_unavailable).map((it) => it.tax_id);
                const importedCount = Object.keys(taxBatchImportedMap).length;
                return (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    {/* Retry Failed Banner if any upstream error/rate limit */}
                    {!taxBatchBusy && unavailableIds.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="text-amber-900 font-medium">
                          พบ {unavailableIds.length} รายการที่เชื่อมต่อ DBD ไม่ได้ชั่วคราว (อาจถูกจำกัดความถี่) — สามารถกดค้นหาซ้ำเฉพาะรายการที่พลาดได้
                        </span>
                        <button
                          type="button"
                          onClick={() => handleBulkTaxLookup(unavailableIds)}
                          className="btn-secondary py-1! px-3! min-h-7! text-amber-800 border-amber-300 hover:bg-amber-100 shrink-0"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          ลองค้นหาซ้ำ ({unavailableIds.length} เลข)
                        </button>
                      </div>
                    )}
                    {/* Summary KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <div className="text-[11px] text-slate-500">ค้นหาทั้งหมด</div>
                        <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">{taxBatchResult.total}</div>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                        <div className="text-[11px] text-emerald-700">พร้อมนำเข้าใหม่ (DBD)</div>
                        <div className="text-lg font-bold text-emerald-800 font-mono tabular-nums">
                          {remainingReady.length}
                          {importedCount > 0 && (
                            <span className="text-[11px] font-normal ml-1 text-emerald-700">
                              (นำเข้าแล้ว {importedCount})
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
                        <div className="text-[11px] text-amber-700">มีในระบบแล้ว (ซ้ำ)</div>
                        <div className="text-lg font-bold text-amber-800 font-mono tabular-nums">{taxBatchResult.existing_count}</div>
                      </div>
                      <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2">
                        <div className="text-[11px] text-rose-700">ไม่พบใน DBD</div>
                        <div className="text-lg font-bold text-rose-800 font-mono tabular-nums">{taxBatchResult.not_found_count}</div>
                      </div>
                    </div>

                    {/* Prompt asking Import All vs Import One-by-One */}
                    {remainingReady.length > 0 && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        <div className="text-xs text-indigo-950">
                          <div className="font-bold">
                            พบข้อมูลพร้อมนำเข้า {remainingReady.length} รายการ — ต้องการนำเข้าทั้งหมดนี้ หรือเลือกนำเข้าทีละรายการ?
                          </div>
                          <div className="text-[11px] text-indigo-700 mt-0.5">
                            กดปุ่ม &ldquo;นำเข้าทั้งหมดนี้&rdquo; เพื่อบันทึกทุกรายการที่ยังไม่ซ้ำทันที หรือกดปุ่ม &ldquo;นำเข้า&rdquo; ท้ายแถวทีละรายการ
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={importAllReadyDbdItems}
                          disabled={taxBatchImportingAll || Boolean(taxBatchImportingId)}
                          className="btn-primary py-1.5! px-4! shrink-0"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          {taxBatchImportingAll ? 'กำลังนำเข้าทั้งหมด...' : `นำเข้าทั้งหมดนี้ (${remainingReady.length} รายการ)`}
                        </button>
                      </div>
                    )}

                    {/* Results List */}
                    <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                      {items.map((it) => {
                        const importedInfo = taxBatchImportedMap[it.tax_id];
                        const errMsg = taxBatchErrorMap[it.tax_id];
                        const isExisting = it.existing && it.existing.length > 0;
                        const canImport = Boolean(it.found && it.data && !isExisting && !importedInfo);
                        return (
                          <div key={it.tax_id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                                  {it.tax_id}
                                </span>
                                {it.found && it.data ? (
                                  <>
                                    <span className="font-semibold text-slate-900">{it.data.name}</span>
                                    {it.data.org_type && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                                        {it.data.org_type}
                                      </span>
                                    )}
                                    {it.data.dbd_status && (
                                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                        DBD: {it.data.dbd_status}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-rose-600 font-medium">{it.message || 'ไม่พบข้อมูลใน DBD'}</span>
                                )}
                              </div>
                              {it.found && it.data && (
                                <div className="text-[11px] text-slate-500 truncate">
                                  {[
                                    it.data.address_no,
                                    it.data.address_subdistrict,
                                    it.data.address_district,
                                    it.data.province,
                                    it.data.postal_code
                                  ]
                                    .filter(Boolean)
                                    .join(' ') || it.data.address || '-'}
                                </div>
                              )}
                              {isExisting && (
                                <div className="text-[11px] text-amber-700">
                                  มีในระบบแล้ว: {it.existing.map((e) => `${e.partner_code} ${e.name}`).join(', ')}
                                </div>
                              )}
                              {errMsg && <div className="text-[11px] text-rose-600">{errMsg}</div>}
                            </div>

                            <div className="shrink-0 flex items-center gap-2">
                              {importedInfo ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  นำเข้าแล้ว {importedInfo.partner_code ? `(${importedInfo.partner_code})` : ''}
                                </span>
                              ) : isExisting ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                  มีในระบบแล้ว
                                </span>
                              ) : !it.found || !it.data ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700">
                                  ไม่พบใน DBD
                                </span>
                              ) : canImport ? (
                                <div className="flex items-center gap-1.5">
                                  {it.has_branches && (
                                    <button
                                      type="button"
                                      onClick={() => openBranchPickerForBulkItem(it)}
                                      disabled={taxBatchImportingAll || taxBatchImportingId === it.tax_id}
                                      className="btn-secondary py-1! px-2.5! min-h-7! text-violet-700 border-violet-200 hover:bg-violet-50"
                                      title="นิติบุคคลนี้มีหลายสาขา คลิกเพื่อเลือกสาขา"
                                    >
                                      เลือกสาขา
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => importSingleDbdItem(it)}
                                    disabled={taxBatchImportingAll || taxBatchImportingId === it.tax_id}
                                    className="btn-secondary py-1! px-3! min-h-7! text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    {taxBatchImportingId === it.tax_id ? 'กำลังนำเข้า...' : 'นำเข้า'}
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setTaxBatchText('');
                  setTaxBatchResult(null);
                  setTaxBatchImportedMap({});
                  setTaxBatchErrorMap({});
                }}
                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                ล้างและค้นหาชุดใหม่
              </button>
              <button
                type="button"
                onClick={() => setTaxBatchOpen(false)}
                className="px-4 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Branch Picker Pop-up (from Revenue Department VAT Service) */}
      {branchPicker && (
        <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl my-8 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-indigo-50/70">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  เลือกสาขาของนิติบุคคล ({branchPicker.taxId})
                </h2>
                {branchPicker.companyName && (
                  <p className="text-xs text-slate-600 truncate mt-0.5">{branchPicker.companyName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBranchPicker(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                aria-label="ปิดหน้าต่างเลือกสาขา"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={branchPicker.filterText}
                    onChange={(e) => setBranchPicker((prev) => (prev ? { ...prev, filterText: e.target.value } : null))}
                    placeholder="กรองชื่อสาขา / จังหวัด / รหัสสาขา..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={branchPicker.searchBranchNo}
                    onChange={(e) => setBranchPicker((prev) => (prev ? { ...prev, searchBranchNo: e.target.value } : null))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        searchSpecificBranchNo();
                      }
                    }}
                    placeholder="ระบุเลขสาขา เช่น 00025"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={searchSpecificBranchNo}
                    disabled={branchPicker.loadingMore || !String(branchPicker.searchBranchNo || '').trim()}
                    className="btn-secondary py-1.5! px-3! min-h-8!"
                  >
                    ค้นหาสาขา
                  </button>
                </div>
              </div>

              {(() => {
                const q = String(branchPicker.filterText || '').trim().toLowerCase();
                const filteredBranches = branchPicker.branches.filter((b) => {
                  if (!q) return true;
                  return [b.branch_no, b.branch_code, b.branch_label, b.province, b.address]
                    .filter(Boolean)
                    .some((v) => String(v).toLowerCase().includes(q));
                });
                const isBulkMode = branchPicker.mode === 'bulk' && branchPicker.bulkItem;
                const selectedSet = new Set(branchPicker.selectedBranchNos || []);
                const toggleBranchNo = (branchNo) => {
                  setBranchPicker((prev) => {
                    if (!prev) return prev;
                    const cur = new Set(prev.selectedBranchNos || []);
                    if (cur.has(branchNo)) cur.delete(branchNo);
                    else cur.add(branchNo);
                    return { ...prev, selectedBranchNos: Array.from(cur) };
                  });
                };
                return (
                  <div className="space-y-2">
                    {isBulkMode && filteredBranches.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                        <span className="text-slate-600">
                          ติ๊กเลือกได้หลายสาขาพร้อมกัน (เลือกแล้ว{' '}
                          <strong className="text-indigo-700 font-mono">{selectedSet.size}</strong> สาขา)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setBranchPicker((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      selectedBranchNos: Array.from(
                                        new Set([
                                          ...(prev.selectedBranchNos || []),
                                          ...filteredBranches.map((b) => b.branch_no)
                                        ])
                                      )
                                    }
                                  : prev
                              )
                            }
                            className="text-indigo-700 hover:underline font-medium cursor-pointer"
                          >
                            เลือกทั้งหมดที่แสดง ({filteredBranches.length})
                          </button>
                          {selectedSet.size > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBranchPicker((prev) => (prev ? { ...prev, selectedBranchNos: [] } : prev))
                              }
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              ล้างที่เลือก
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                      {branchPicker.loadingMore && branchPicker.branches.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">กำลังดึงข้อมูลสาขาจากกรมสรรพากร...</div>
                      ) : filteredBranches.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">ไม่พบรายการสาขาที่ตรงกับคำค้น</div>
                      ) : (
                        filteredBranches.map((b) => (
                          <div
                            key={b.branch_no}
                            onClick={() => isBulkMode && toggleBranchNo(b.branch_no)}
                            className={`px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-indigo-50/40 ${
                              isBulkMode ? 'cursor-pointer' : ''
                            } ${isBulkMode && selectedSet.has(b.branch_no) ? 'bg-indigo-50/60' : ''}`}
                          >
                            <div className="min-w-0 flex items-start gap-2.5">
                              {isBulkMode && (
                                <input
                                  type="checkbox"
                                  checked={selectedSet.has(b.branch_no)}
                                  onChange={() => toggleBranchNo(b.branch_no)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                                />
                              )}
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                                    {b.branch_no}
                                  </span>
                                  <span className="font-semibold text-indigo-700">{b.branch_code}</span>
                                  <span className="font-medium text-slate-900">{b.branch_label}</span>
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {b.address || [b.address_no, b.address_district, b.province, b.postal_code].filter(Boolean).join(' ') || '-'}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const picked = b;
                                const mode = branchPicker.mode;
                                const bulkItem = branchPicker.bulkItem;
                                setBranchPicker(null);
                                if (mode === 'bulk' && bulkItem) {
                                  importSingleDbdItem(bulkItem, picked);
                                } else {
                                  applyBranchToForm(picked);
                                }
                              }}
                              className="btn-primary py-1! px-3! min-h-7! shrink-0"
                            >
                              เลือกสาขานี้
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div>
                {branchPicker.hasMore && (
                  <button
                    type="button"
                    onClick={loadMoreBranches}
                    disabled={branchPicker.loadingMore}
                    className="btn-secondary py-1.5! px-3! min-h-8!"
                  >
                    {branchPicker.loadingMore ? 'กำลังโหลด...' : 'โหลดสาขาเพิ่มเติม'}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {branchPicker.mode === 'bulk' && branchPicker.bulkItem && (branchPicker.selectedBranchNos || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const chosenSet = new Set(branchPicker.selectedBranchNos || []);
                      const chosen = branchPicker.branches.filter((b) => chosenSet.has(b.branch_no));
                      const bulkItem = branchPicker.bulkItem;
                      setBranchPicker(null);
                      importMultipleBranchesForDbdItem(bulkItem, chosen);
                    }}
                    className="btn-primary py-1.5! px-4! min-h-8!"
                  >
                    นำเข้าสาขาที่เลือก ({(branchPicker.selectedBranchNos || []).length} สาขา)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBranchPicker(null)}
                  className="px-4 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {excelModal && isSalePartners && (
        <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="นำเข้าคู่ค้าและลูกค้า Excel">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-sm animate-modal-in">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">นำเข้าคู่ค้า & ลูกค้า PPIT Sale (Excel .xlsx)</h3>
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
                  const res = await apiRequest('/api/sale/partners/import-excel', { method: 'POST', body: fd });
                  notify?.(`นำเข้าสำเร็จ: เพิ่มใหม่ ${res.created} ราย, อัปเดต ${res.updated} ราย`);
                  setExcelModal(false);
                  setExcelFile(null);
                  notifyCentralUpdate('SALE_PARTNERS');
                  loadData();
                } catch (err) {
                  notify?.(err.message, 'error');
                } finally {
                  setImportingExcel(false);
                }
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-slate-600">
                <p>รองรับไฟล์ <span className="font-mono font-semibold">.xlsx</span> โดยจับคู่และอัปเดตอัตโนมัติจาก <span className="font-semibold">รหัสคู่ค้า</span>, <span className="font-semibold">เลขผู้เสียภาษี + สาขา</span> หรือ <span className="font-semibold">ชื่อหน่วยงาน/บริษัท</span></p>
                {canExport && (
                  <button
                    type="button"
                    onClick={() => openWithTicket('/api/sale/partners/export').catch((err) => notify?.(err.message, 'error'))}
                    className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline cursor-pointer"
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
                <button type="submit" disabled={importingExcel || !excelFile} className="btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">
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
