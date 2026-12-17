const TOKEN_KEY = 'ppit_doc_token';

export function usesHubSession() {
  return Boolean(document.querySelector('meta[name="ppit-workspace-ports"], meta[name="ppit-hub-login"]'));
}

export function getToken() {
  if (usesHubSession()) return '';
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token, options = {}) {
  if (token && usesHubSession()) return;
  if (!token) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    return;
  }
  const hasSessionOnly = !localStorage.getItem(TOKEN_KEY) && !!sessionStorage.getItem(TOKEN_KEY);
  const useRemember =
    options.remember !== undefined ? Boolean(options.remember) : !hasSessionOnly;

  if (useRemember) {
    localStorage.setItem(TOKEN_KEY, token);
    sessionStorage.removeItem(TOKEN_KEY);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(path, {
    ...options,
    headers,
    body: isFormData ? options.body : options.body ? JSON.stringify(options.body) : undefined
  });

  if (res.status === 401) {
    setToken('');
    window.dispatchEvent(new Event('ppit-unauthorized'));
  }

  if (options.asBlob && res.ok) return res.blob();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `เกิดข้อผิดพลาด (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.data = data;
    err.duplicateTaxInvoice = Boolean(data.duplicateTaxInvoice);
    throw err;
  }
  // Password change or logout-all revokes older tokens server-side and returns a fresh one for this session.
  if ((path === '/api/auth/change-password' || path === '/api/auth/logout-all') && data.token) {
    setToken(data.token);
  }
  return data;
}

/**
 * Fetches a short-lived (60s) download ticket so long-lived JWTs are never placed in URLs.
 */
export async function getFileTicket() {
  const res = await apiRequest('/api/auth/file-ticket', { method: 'POST' });
  return res.ticket;
}

/**
 * Requests a scope- & target-bound 30-second download ticket and builds the full URL.
 * @param {string} baseUrl e.g. '/api/files' or '/api/export/contracts'
 * @param {Record<string, string>} queryParams e.g. { path: '...', download: '1' }
 * @param {{ scope?: string, target?: string, inline?: boolean }} options
 */
export async function buildSecureDownloadUrl(baseUrl, queryParams = {}, options = {}) {
  const scope =
    options.scope ||
    (baseUrl.startsWith('/api/reports/export')
      ? 'report'
      : baseUrl.startsWith('/api/export')
      ? 'export'
      : 'file');
  const target = options.target ?? (queryParams.path || '');
  const inline = !!options.inline;

  const { ticket } = await apiRequest('/api/auth/download-ticket', {
    method: 'POST',
    body: { scope, target, inline }
  });

  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(queryParams)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  params.set('ticket', ticket);
  return `${baseUrl}?${params.toString()}`;
}

export async function openWithTicket(baseUrl) {
  const ticket = await getFileTicket();
  const sep = baseUrl.includes('?') ? '&' : '?';
  window.open(`${baseUrl}${sep}ticket=${encodeURIComponent(ticket)}`, '_blank');
}

export function getFileUrl(filePath, download = false, ticket = '') {
  if (!filePath) return '';
  const params = new URLSearchParams({ path: filePath });
  if (ticket) params.set('ticket', ticket);
  if (download) params.set('download', '1');
  return `/api/files?${params.toString()}`;
}

export async function downloadExport(type, format = 'xlsx') {
  const url = await buildSecureDownloadUrl(`/api/export/${type}`, { format }, { scope: 'export', target: type });
  window.open(url, '_blank');
}
