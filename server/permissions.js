const VALID_ROLES = [
  'admin',
  'sales',
  'project_site',
  'purchase_store',
  'finance_accounting',
  'approver',
  'staff',
  'viewer'
];

const ROLE_LABELS = {
  admin: 'ผู้บริหาร / ผู้ดูแลระบบ (Admin)',
  sales: 'ฝ่ายขาย & ประเมินราคา (Sales & Estimator)',
  project_site: 'วิศวกร / หน้างาน (Project & Site)',
  purchase_store: 'จัดซื้อ / สโตร์ (Purchase & Store)',
  finance_accounting: 'การเงิน / บัญชี (Finance & Accounting)',
  approver: 'ผู้อนุมัติ (Legacy)',
  staff: 'เจ้าหน้าที่ (Legacy)',
  viewer: 'ดูอย่างเดียว (Viewer)'
};

const WORKSPACE_PERMISSION_KEYS = [
  'workspace_doc',
  'workspace_egp',
  'workspace_sale',
  'page_egp_reports',
  'can_manage_egp',
  'can_delete_egp',
  'can_export_egp',
  'can_analyze_egp'
];

const PERMISSION_KEYS = [
  ...WORKSPACE_PERMISSION_KEYS,
  'page_dashboard',
  'page_reports',
  'page_incoming',
  'page_outgoing',
  'page_approvals',
  'page_contracts',
  'page_partners',
  'page_alerts',
  'page_employees',
  'page_sale',
  'page_sale_reports',
  'page_sale_orders',
  'page_sale_billing',
  'page_purchasing',
  'page_finance',
  'page_accounting',
  'page_products',
  'can_write_docs',
  'can_write_sale',
  'can_write_projects',
  'can_write_purchase',
  'can_write_finance',
  'can_approve',
  'can_delete',
  'view_contract_values',
  'view_cost_margin',
  'can_export'
];

const ALL_TRUE = Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true]));

const ROLE_DEFAULT_PERMISSIONS = {
  admin: { ...ALL_TRUE },
  sales: {
    page_dashboard: true,
    page_reports: true,
    page_incoming: true,
    page_outgoing: true,
    page_approvals: false,
    page_contracts: true,
    page_partners: true,
    page_alerts: true,
    page_employees: false,
    page_sale: true,
    page_sale_reports: false,
    page_sale_orders: true,
    page_sale_billing: true,
    page_purchasing: false,
    page_finance: false,
    page_accounting: false,
    page_products: true,
    can_write_docs: true,
    can_write_sale: true,
    can_write_projects: false,
    can_write_purchase: false,
    can_write_finance: false,
    can_approve: false,
    can_delete: false,
    view_contract_values: true,
    view_cost_margin: true,
    can_export: true
  },
  project_site: {
    page_dashboard: true,
    page_reports: true,
    page_incoming: true,
    page_outgoing: true,
    page_approvals: false,
    page_contracts: true,
    page_partners: true,
    page_alerts: true,
    page_employees: false,
    page_sale: true,
    page_sale_reports: true,
    page_sale_orders: true,
    page_sale_billing: false,
    page_purchasing: true,
    page_finance: true,
    page_accounting: false,
    page_products: true,
    can_write_docs: false,
    can_write_sale: false,
    can_write_projects: true,
    can_write_purchase: true,
    can_write_finance: false,
    can_approve: false,
    can_delete: false,
    view_contract_values: true,
    view_cost_margin: false,
    can_export: true
  },
  purchase_store: {
    page_dashboard: true,
    page_reports: false,
    page_incoming: true,
    page_outgoing: false,
    page_approvals: false,
    page_contracts: true,
    page_partners: true,
    page_alerts: true,
    page_employees: false,
    page_sale: true,
    page_sale_reports: false,
    page_sale_orders: false,
    page_sale_billing: false,
    page_purchasing: true,
    page_finance: false,
    page_accounting: false,
    page_products: true,
    can_write_docs: true,
    can_write_sale: false,
    can_write_projects: false,
    can_write_purchase: true,
    can_write_finance: false,
    can_approve: false,
    can_delete: false,
    view_contract_values: false,
    view_cost_margin: true,
    can_export: true
  },
  finance_accounting: {
    page_dashboard: true,
    page_reports: true,
    page_incoming: true,
    page_outgoing: true,
    page_approvals: false,
    page_contracts: true,
    page_partners: true,
    page_alerts: true,
    page_employees: true,
    page_sale: true,
    page_sale_reports: true,
    page_sale_orders: true,
    page_sale_billing: true,
    page_purchasing: true,
    page_finance: true,
    page_accounting: true,
    page_products: true,
    can_write_docs: false,
    can_write_sale: true,
    can_write_projects: false,
    can_write_purchase: false,
    can_write_finance: true,
    can_approve: false,
    can_delete: false,
    view_contract_values: true,
    view_cost_margin: true,
    can_export: true
  },
  approver: {
    ...ALL_TRUE,
    can_delete: false,
    can_delete_egp: false
  },
  staff: {
    page_dashboard: true,
    page_reports: true,
    page_incoming: true,
    page_outgoing: true,
    page_approvals: false,
    page_contracts: true,
    page_partners: true,
    page_alerts: true,
    page_employees: false,
    page_sale: true,
    page_sale_reports: true,
    page_sale_orders: true,
    page_sale_billing: true,
    page_purchasing: true,
    page_finance: true,
    page_accounting: true,
    page_products: true,
    can_write_docs: true,
    can_write_sale: true,
    can_write_projects: true,
    can_write_purchase: true,
    can_write_finance: true,
    can_approve: false,
    can_delete: false,
    view_contract_values: true,
    view_cost_margin: true,
    can_export: true
  },
  viewer: {
    page_dashboard: true,
    page_reports: false,
    page_incoming: true,
    page_outgoing: true,
    page_approvals: false,
    page_contracts: true,
    page_partners: true,
    page_alerts: true,
    page_employees: false,
    page_sale: true,
    page_sale_reports: false,
    page_sale_orders: true,
    page_sale_billing: true,
    page_purchasing: true,
    page_finance: false,
    page_accounting: false,
    page_products: true,
    can_write_docs: false,
    can_write_sale: false,
    can_write_projects: false,
    can_write_purchase: false,
    can_write_finance: false,
    can_approve: false,
    can_delete: false,
    view_contract_values: false,
    view_cost_margin: false,
    can_export: false
  }
};

function isValidRole(role) {
  return VALID_ROLES.includes(String(role || '').trim());
}

function parsePermissionOverrides(permissionsJson) {
  if (!permissionsJson) return {};
  try {
    const raw = typeof permissionsJson === 'string' ? JSON.parse(permissionsJson) : permissionsJson;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const key of PERMISSION_KEYS) {
      if (typeof raw[key] === 'boolean') {
        out[key] = raw[key];
      }
    }
    return out;
  } catch {
    return {};
  }
}

function resolvePermissions(role, permissionsJson) {
  if (role === 'admin') {
    return { ...ROLE_DEFAULT_PERMISSIONS.admin };
  }
  const base = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.staff;
  const overrides = parsePermissionOverrides(permissionsJson);
  const legacy = { ...base, ...overrides };
  return {
    workspace_doc: true,
    workspace_egp: true,
    workspace_sale: true,
    page_egp_reports: true,
    can_manage_egp: legacy.can_write_docs,
    can_delete_egp: legacy.can_delete,
    can_export_egp: legacy.can_export,
    can_analyze_egp: legacy.page_contracts,
    ...legacy
  };
}

function sanitizePermissionOverrides(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return '';
  const clean = {};
  for (const key of PERMISSION_KEYS) {
    if (typeof obj[key] === 'boolean') {
      clean[key] = obj[key];
    }
  }
  return Object.keys(clean).length > 0 ? JSON.stringify(clean) : '';
}

module.exports = {
  VALID_ROLES,
  ROLE_LABELS,
  PERMISSION_KEYS,
  WORKSPACE_PERMISSION_KEYS,
  ROLE_DEFAULT_PERMISSIONS,
  isValidRole,
  parsePermissionOverrides,
  resolvePermissions,
  sanitizePermissionOverrides
};
