import { apiRequest } from '../api';

export const CENTRAL_EVENTS = {
  PARTNERS: 'ppit-central-partners-updated',
  EMPLOYEES: 'ppit-central-employees-updated',
  PRODUCTS: 'ppit-central-products-updated',
  SALE_DOCS: 'ppit-sale-docs-updated',
  SETTINGS: 'ppit-settings-updated',
  CATEGORIES: 'ppit-central-categories-updated',
  ANY: 'ppit-central-updated'
};

export const CENTRAL_PAGE_IDS = ['partners', 'employees', 'products', 'settings'];

export const SALE_PAGE_IDS = [
  'sale_dashboard',
  'sale_ar_ap_report',
  'sale_project_costing',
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
  'sale_pr',
  'sale_po',
  'sale_wo',
  'sale_gr',
  'sale_inventory',
  'sale_warehouses',
  'sale_iss',
  'sale_purchases',
  'sale_pv',
  'sale_wht50',
  'sale_finance',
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
  'sale_print_center',
  'sale_settings',
  'sale_settings_templates',
  'sale_settings_sequences',
  'sale_settings_bank',
  'sale_settings_reset',
  'sale_branches'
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

export function fetchCentralEmployees({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active=1' : '';
  return cachedFetch(`EMPLOYEES:${activeOnly ? 'active' : 'all'}`, `/api/employees${qs}`, (r) => r.data || [], force);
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

export function fetchCentralProducts({ activeOnly = true, force = false } = {}) {
  const qs = activeOnly ? '?active_only=1' : '';
  return cachedFetch(`PRODUCTS:${activeOnly ? 'active' : 'all'}`, `/api/products${qs}`, (r) => r.data || [], force);
}
