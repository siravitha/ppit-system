const { requireEntryPermission } = require('./workspaceEntry');
const { isHubRequest } = require('./hubSession');

const WORKSPACE_ROUTES = {
  accounting: 'sale', erp: 'sale', finance: 'sale', inventory: 'sale', products: 'sale',
  projects: 'sale', 'project-cost-codes': 'sale', purchase: 'sale', sale: 'sale', tax: 'sale',
  egp: 'egp',
  alerts: 'doc', contracts: 'doc', dashboard: 'doc', incoming: 'doc',
  outgoing: 'doc', 'outgoing-categories': 'doc', reports: 'doc', export: 'doc', ai: 'doc'
};

const DOC_PAGE_PERMISSIONS = {
  alerts: 'page_alerts',
  approvals: 'page_approvals',
  contracts: 'page_contracts',
  dashboard: 'page_dashboard',
  incoming: 'page_incoming',
  outgoing: 'page_outgoing',
  reports: 'page_reports'
};

function authorizeWorkspace(req, res, next) {
  if (req.path === '/api/auth/me' && isHubRequest(req)) return next();
  if (!requireEntryPermission(req, res, req.user.permissions)) return;
  if (req.user.role === 'admin') return next();

  const segments = (req.baseUrl + req.path).toLowerCase().split('/');
  const category = segments[2];
  const workspace = WORKSPACE_ROUTES[category];
  const permissions = req.user.permissions;
  const noWorkspace = workspace && !permissions[`workspace_${workspace}`];
  const noApprovalWorkspace = category === 'approvals' && !permissions.workspace_doc &&
    (segments[3] !== 'unified' || !permissions.workspace_sale);
  if (noWorkspace || noApprovalWorkspace) {
    return res.status(403).json({ code: 'WORKSPACE_ACCESS_DENIED', error: 'บัญชีนี้ไม่มีสิทธิ์เข้าระบบนี้' });
  }

  const docPage = DOC_PAGE_PERMISSIONS[category];
  const noPartnerAccess = category === 'partners' &&
    (!permissions.page_partners || (!permissions.workspace_doc && !permissions.workspace_sale));
  if ((docPage && !permissions[docPage]) || noPartnerAccess) {
    return res.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์เข้าถึงฟังก์ชันนี้' });
  }
  next();
}

module.exports = { authorizeWorkspace };
