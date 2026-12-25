import { apiRequest } from '../api';

export const CENTRAL_EVENTS = {
  PARTNERS: 'ppit-central-partners-updated',
  SALE_PARTNERS: 'ppit-sale-partners-updated',
  EMPLOYEES: 'ppit-central-employees-updated',
  SALE_EMPLOYEES: 'ppit-sale-employees-updated',
  PRODUCTS: 'ppit-central-products-updated',
  SALE_DOCS: 'ppit-sale-docs-updated',
  SETTINGS: 'ppit-settings-updated',
  SALE_SETTINGS: 'ppit-sale-settings-updated',
  CATEGORIES: 'ppit-central-categories-updated',
  ANY: 'ppit-central-updated'
};

export const CENTRAL_PAGE_IDS = ['partners', 'employees', 'products', 'settings'];

export const APP_VERSION = 'v2.0.0';
export const APP_COPYRIGHT = '© 2026 PPIT System · สงวนลิขสิทธิ์';

export const SALE_PAGE_IDS = [
  'sale_dashboard',
  'sale_ar_ap_report',
  'sale_project_costing',
  'sale_commissions',
  'sale_retention_schedule',
  'sale_quotations',
  'sale_quick_pos',
  'sale_orders',
  'sale_deliveries',
  'sale_iv',
  'sale_billing',
  'sale_invoices',
  'sale_receipts',
  'sale_cn',
  'sale_dn',
  'sale_adjustments',
  'sale_sales_return',
  'sale_rma',
  'sale_pr',
  'sale_po',
  'sale_wo',
  'sale_gr',
  'sale_inventory',
  'sale_warehouses',
  'sale_iss',
  'sale_stock_take',
  'sale_purchases',
  'sale_pv',
  'sale_wht50',
  'sale_finance',
  'sale_pdc',
  'sale_petty_cash',
  'sale_cash_advance',
  'sale_coa',
  'sale_opening_balances',
  'sale_accounting',
  'sale_gl',
  'sale_assets',
  'sale_tax',
  'sale_tax_rd',
  'sale_tb',
  'sale_statements',
  'sale_year_end',
  'sale_print_center',
  'sale_settings',
  'sale_settings_company',
  'sale_settings_sequences',
  'sale_settings_bank',
  'sale_settings_ai',
  'sale_settings_menus',
  'sale_flowaccount_import',
  'sale_settings_reset',
  'sale_branches',
  'sale_periodic_daily',
  'sale_periodic_weekly',
  'sale_periodic_monthly',
  'sale_periodic_yearly'
];

export const EGP_PAGE_IDS = ['egp_feed', 'egp_reports'];

export function isEgpPage(pageId) {
  return EGP_PAGE_IDS.includes(pageId);
}

export function isCentralPage(pageId) {
  return CENTRAL_PAGE_IDS.includes(pageId);
}

export function isSalePage(pageId) {
  return SALE_PAGE_IDS.includes(pageId);
}

export const SALE_MENU_CATALOG = [
  {
    key: 'sale_overview',
    label: '1. ภาพรวม & รายงาน',
    items: [
      { id: 'sale_dashboard', label: 'ภาพรวมธุรกิจ (Dashboard)' },
      { id: 'sale_ar_ap_report', label: 'รายงานลูกหนี้ & เจ้าหนี้ (Aging)' },
      { id: 'sale_project_costing', label: 'กำไรขาดทุนรายสัญญา' },
      { id: 'sale_commissions', label: 'ค่าคอมมิชชั่น & Incentive' },
      { id: 'sale_retention_schedule', label: 'แผน MILESTONE & RETENTION' },
      { id: 'approvals', label: 'อนุมัติเอกสาร (Approvals)' }
    ]
  },
  {
    key: 'sale_pos',
    label: '2. ขายหน้าร้าน (POS)',
    items: [
      { id: 'sale_quick_pos', label: 'ขายสดหน้าร้าน (Quick POS)' }
    ]
  },
  {
    key: 'sale_ar',
    label: '3. งานขาย & โครงการ [AR]',
    items: [
      { id: 'sale_quotations', label: 'ใบเสนอราคา & BOQ (QT)' },
      { id: 'sale_orders', label: 'สัญญาจ้าง / ใบสั่งขาย (SO)' },
      { id: 'sale_deliveries', label: 'ใบส่งของ / ส่งมอบงาน (DO)' },
      { id: 'sale_iv', label: 'ใบแจ้งหนี้ (IV)' },
      { id: 'sale_billing', label: 'ใบวางบิล (BL)' },
      { id: 'sale_invoices', label: 'ใบกำกับภาษี (TX)' },
      { id: 'sale_receipts', label: 'ใบเสร็จรับเงิน (RC)' },
      { id: 'sale_cn', label: 'ใบลดหนี้ (CN)' },
      { id: 'sale_dn', label: 'ใบเพิ่มหนี้ (DN)' },
      { id: 'sale_sales_return', label: 'รับคืนสินค้าเข้าคลัง (Return)' },
      { id: 'sale_rma', label: 'ทะเบียนเคลม & ซ่อม (RMA)' }
    ]
  },
  {
    key: 'sale_procure',
    label: '4. จัดซื้อ & จ้างเหมา [PO]',
    items: [
      { id: 'sale_pr', label: 'ใบขอซื้อ / ขอจ้าง (PR)' },
      { id: 'sale_po', label: 'ใบสั่งซื้อ (PO)' },
      { id: 'sale_wo', label: 'ใบสั่งจ้างเหมา (WO)' }
    ]
  },
  {
    key: 'sale_inventory_group',
    label: '5. คลังสินค้า & สต็อก',
    items: [
      { id: 'sale_gr', label: 'รับเข้า / ตรวจรับงาน (GR)' },
      { id: 'sale_inventory', label: 'คลังสินค้า & สต็อกคงเหลือ' },
      { id: 'sale_warehouses', label: 'โอนย้ายคลัง & สต็อกสาขา' },
      { id: 'sale_iss', label: 'เบิกวัสดุ / โอนเข้าโครงการ (ISS)' },
      { id: 'sale_stock_take', label: 'ตรวจนับสต็อกประจำงวด (Stock Take)' }
    ]
  },
  {
    key: 'sale_ap',
    label: '6. ค่าใช้จ่าย & การเงิน [AP]',
    items: [
      { id: 'sale_purchases', label: 'บิลซื้อ / ค่าใช้จ่าย (EXP)' },
      { id: 'sale_pv', label: 'ใบสำคัญจ่าย (PV)' },
      { id: 'sale_finance', label: 'บัญชีธนาคาร & กระทบยอด' },
      { id: 'sale_pdc', label: 'ทะเบียนเช็ครับ / เช็คจ่าย (PDC)' },
      { id: 'sale_petty_cash', label: 'เงินสดย่อย (Petty Cash)' },
      { id: 'sale_cash_advance', label: 'เงินทดรองจ่าย (Cash Advance)' }
    ]
  },
  {
    key: 'sale_acc',
    label: '7. บัญชี & งบการเงิน [GL]',
    items: [
      { id: 'sale_coa', label: 'ผังบัญชี (Chart of Accounts)' },
      { id: 'sale_opening_balances', label: 'ตั้งยอดยกมาต้นปี' },
      { id: 'sale_accounting', label: 'สมุดรายวัน (Journals)' },
      { id: 'sale_gl', label: 'บัญชีแยกประเภท (GL)' },
      { id: 'sale_assets', label: 'ทะเบียนสินทรัพย์ถาวร & ค่าเสื่อม' },
      { id: 'sale_tb', label: 'งบทดลอง (Trial Balance)' },
      { id: 'sale_statements', label: 'งบการเงิน (P&L / BS)' },
      { id: 'sale_year_end', label: 'ปิดบัญชีสิ้นปี (Year-End)' }
    ]
  },
  {
    key: 'sale_tax_group',
    label: '8. ภาษี & ยื่นสรรพากร [Tax]',
    items: [
      { id: 'sale_tax', label: 'ภาษีมูลค่าเพิ่ม (ภ.พ.30)' },
      { id: 'sale_wht50', label: 'หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)' },
      { id: 'sale_tax_rd', label: 'หัก ณ ที่จ่าย & ยื่นสรรพากร (RD)' }
    ]
  },
  {
    key: 'sale_master',
    label: '9. ข้อมูลหลัก PPIT Sale',
    items: [
      { id: 'partners', label: 'ฐานข้อมูลคู่ค้าและลูกค้า' },
      { id: 'products', label: 'สินค้า บริการ และชุด BOQ' },
      { id: 'employees', label: 'พนักงานและผู้มีอำนาจลงนาม' },
      { id: 'sale_branches', label: 'สาขา & คลังสินค้า' }
    ]
  },
  {
    key: 'sale_settings',
    label: '10. การตั้งค่าระบบ PPIT Sale',
    items: [
      { id: 'sale_print_center', label: 'ศูนย์เอกสารและรายงาน' },
      { id: 'sale_settings_company', label: 'ข้อมูลบริษัทที่ใช้งานระบบ' },
      { id: 'sale_settings_sequences', label: 'เลขรันเอกสาร Sale' },
      { id: 'sale_settings_bank', label: 'บัญชีรับเงิน & เงื่อนไขขาย' },
      { id: 'sale_settings_ai', label: 'ตั้งค่า Local AI (DGX)' },
      { id: 'sale_settings_menus', label: 'เปิด-ปิดหัวข้อเมนู Sale', locked: true },
      { id: 'sale_flowaccount_import', label: 'นำเข้าข้อมูลจาก FlowAccount' },
      { id: 'sale_settings_reset', label: 'ล้างข้อมูลระบบ Sale' }
    ]
  },
  {
    key: 'sale_periodic',
    label: '11. รายงานประจำ',
    items: [
      { id: 'sale_periodic_daily', label: 'รายงานประจำวัน' },
      { id: 'sale_periodic_weekly', label: 'รายงานประจำสัปดาห์' },
      { id: 'sale_periodic_monthly', label: 'รายงานประจำเดือน' },
      { id: 'sale_periodic_yearly', label: 'รายงานประจำปี' }
    ]
  }
];

export function parseSaleMenuVisibility(raw) {
  if (!raw) return { disabledGroups: [], disabledItems: [] };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      disabledGroups: Array.isArray(parsed?.disabledGroups) ? parsed.disabledGroups : [],
      disabledItems: Array.isArray(parsed?.disabledItems) ? parsed.disabledItems : []
    };
  } catch {
    return { disabledGroups: [], disabledItems: [] };
  }
}

export function getWorkspaceMode(pageId) {
  if (isCentralPage(pageId)) return 'central';
  if (isSalePage(pageId)) return 'sale';
  if (isEgpPage(pageId)) return 'egp';
  return 'docs';
}

const cache = new Map();
const inflight = new Map();

function resolveEventName(domainOrEvent) {
  if (!domainOrEvent) return CENTRAL_EVENTS.ANY;
  const upper = String(domainOrEvent).toUpperCase();
  return CENTRAL_EVENTS[upper] || domainOrEvent;
}

export function invalidateCentralCache(domain) {
  if (!domain) {
    cache.clear();
    return;
  }
  const prefix = `${String(domain).toUpperCase()}:`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}

export function notifyCentralUpdate(domain) {
  invalidateCentralCache(domain);
  if (typeof window === 'undefined') return;
  const evtName = resolveEventName(domain);
  window.dispatchEvent(new CustomEvent(evtName, { detail: { domain } }));
  if (evtName !== CENTRAL_EVENTS.ANY) {
    window.dispatchEvent(new CustomEvent(CENTRAL_EVENTS.ANY, { detail: { domain } }));
  }
}

export function subscribeCentralUpdate(domains, callback) {
  if (typeof window === 'undefined' || typeof callback !== 'function') {
    return () => {};
  }
  const list = Array.isArray(domains) ? domains : [domains];
  const eventNames = [...new Set(list.map(resolveEventName))];
  const handler = (event) => callback(event);
  for (const name of eventNames) {
    window.addEventListener(name, handler);
  }
  return () => {
    for (const name of eventNames) {
      window.removeEventListener(name, handler);
    }
  };
}

async function cachedFetch(cacheKey, url, extract, force = false) {
  if (!force && cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }
  if (!force && inflight.has(cacheKey)) {
    return inflight.get(cacheKey);
  }
  const promise = apiRequest(url)
    .then((res) => {
      const value = extract(res);
      cache.set(cacheKey, value);
      return value;
    })
    .finally(() => {
      inflight.delete(cacheKey);
    });
  inflight.set(cacheKey, promise);
  return promise;
}

export function fetchCentralPartners({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active_only=1' : '';
  return cachedFetch(`PARTNERS:${activeOnly ? 'active' : 'all'}`, `/api/partners${qs}`, (r) => r.data || [], force);
}

export function fetchSalePartners({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active_only=1' : '';
  return cachedFetch(`SALE_PARTNERS:${activeOnly ? 'active' : 'all'}`, `/api/sale/partners${qs}`, (r) => r.data || [], force);
}

export function fetchCentralEmployees({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active=1' : '';
  return cachedFetch(`EMPLOYEES:${activeOnly ? 'active' : 'all'}`, `/api/employees${qs}`, (r) => r.data || [], force);
}

export function fetchSaleEmployees({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active=1' : '';
  return cachedFetch(`SALE_EMPLOYEES:${activeOnly ? 'active' : 'all'}`, `/api/sale/employees${qs}`, (r) => r.data || [], force);
}

export function fetchCentralCategories({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active=1' : '';
  return cachedFetch(
    `CATEGORIES:${activeOnly ? 'active' : 'all'}`,
    `/api/outgoing-categories${qs}`,
    (r) => r.data || [],
    force
  );
}

export function fetchCentralSettings({ force = false } = {}) {
  return cachedFetch('SETTINGS:all', '/api/settings', (r) => r.settings || {}, force);
}

export function fetchSaleSettings({ force = false } = {}) {
  return cachedFetch('SALE_SETTINGS:all', '/api/sale/settings', (r) => r.settings || {}, force);
}

export function fetchCentralProducts({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active_only=1' : '';
  return cachedFetch(`PRODUCTS:${activeOnly ? 'active' : 'all'}`, `/api/products${qs}`, (r) => r.data || [], force);
}

export function parseCompanyBankAccounts(settings) {
  const s = settings || {};
  let list = [];
  if (Array.isArray(s.company_bank_accounts)) {
    list = s.company_bank_accounts;
  } else if (typeof s.company_bank_accounts === 'string' && s.company_bank_accounts.trim()) {
    try {
      const parsed = JSON.parse(s.company_bank_accounts);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  }
  const normalized = list
    .map((b, idx) => ({
      id: b?.id || `bank-${idx + 1}`,
      bank_name: String(b?.bank_name || '').trim(),
      branch: String(b?.branch || '').trim(),
      account_type: String(b?.account_type || '').trim(),
      account_no: String(b?.account_no || '').trim(),
      account_name: String(b?.account_name || '').trim(),
      promptpay_id: String(b?.promptpay_id || '').trim(),
      is_default: Boolean(b?.is_default)
    }))
    .filter((b) => b.bank_name || b.account_no || b.account_name || b.promptpay_id);

  if (normalized.length === 0 && (s.company_bank_name || s.company_bank_account_no || s.company_promptpay_id)) {
    normalized.push({
      id: 'bank-1',
      bank_name: String(s.company_bank_name || '').trim(),
      branch: String(s.company_bank_branch || '').trim(),
      account_type: String(s.company_bank_account_type || '').trim(),
      account_no: String(s.company_bank_account_no || '').trim(),
      account_name: String(s.company_bank_account_name || '').trim(),
      promptpay_id: String(s.company_promptpay_id || '').trim(),
      is_default: true
    });
  }
  if (normalized.length > 0 && !normalized.some((b) => b.is_default)) {
    normalized[0].is_default = true;
  }
  return normalized;
}
