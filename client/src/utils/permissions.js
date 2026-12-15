export const ROLE_META = {
  admin: {
    label: 'ผู้บริหาร / ผู้ดูแลระบบ',
    shortLabel: 'Admin',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    description: 'เข้าถึงและอนุมัติได้ทุกเมนู เห็นกำไรสุทธิ ตั้งค่าองค์กรและสิทธิ์ผู้ใช้'
  },
  sales: {
    label: 'ฝ่ายขาย & ประเมินราคา',
    shortLabel: 'Sales',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'จัดการ QT, SO, DO, IV/BL และติดตามยอดขายของตนเอง'
  },
  project_site: {
    label: 'วิศวกร / หน้างาน',
    shortLabel: 'Project/Site',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    description: 'ดูงบ BOQ โครงการตน, สร้าง DO, PR, ตรวจรับ GR, เบิกของ และเบิกเงินทดรอง'
  },
  purchase_store: {
    label: 'จัดซื้อ / สโตร์',
    shortLabel: 'Purchase/Store',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'จัดการ PR, PO/WO, GR, Stock & Issue รวมถึงข้อมูลผู้ขายและสินค้า'
  },
  finance_accounting: {
    label: 'การเงิน / บัญชี',
    shortLabel: 'Finance/Acc',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    description: 'จัดการ TX/RC, CN/DN, EXP, PV, Bank, Petty Cash, Assets, ภาษี, GL และงบการเงิน'
  },
  approver: {
    label: 'ผู้อนุมัติ (เดิม)',
    shortLabel: 'Approver',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    description: 'ลงนามอนุมัติเอกสารออนไลน์ ดูรายงานผู้บริหาร และจัดการเอกสารได้ครบ'
  },
  staff: {
    label: 'เจ้าหน้าที่ (เดิม)',
    shortLabel: 'Staff',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    description: 'บันทึกและแก้ไขเอกสารทั่วไปในระบบ (ไม่สามารถลบข้อมูลหรือตั้งค่าระบบ)'
  },
  viewer: {
    label: 'ดูอย่างเดียว',
    shortLabel: 'Viewer',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'ค้นหาและเปิดอ่านเอกสารอย่างเดียว ไม่สามารถแก้ไข ลบ หรือส่งออกข้อมูล'
  }
};

export const ERP_PRIMARY_ROLES = ['admin', 'sales', 'project_site', 'purchase_store', 'finance_accounting'];

export const WORKSPACE_PERMISSIONS = [
  { key: 'workspace_sale', label: 'PPIT Sale' },
  { key: 'workspace_egp', label: 'PPIT e-GP' },
  { key: 'workspace_doc', label: 'PPIT Doc' }
];

export const PAGE_PERMISSIONS = [
  { key: 'page_egp_reports', label: 'รายงาน PPIT e-GP', desc: 'ดูรายงานวิเคราะห์ประกาศและการติดตาม' },
  { key: 'page_dashboard', label: 'หน้าภาพรวม (PPIT Doc)', desc: 'แสดงสถิติภาพรวมเอกสารและปฏิทินงาน' },
  { key: 'page_reports', label: 'หน้ารายงานวิเคราะห์', desc: 'ดูรายงานผู้บริหาร 8 หมวด' },
  { key: 'page_incoming', label: 'ทะเบียนหนังสือรับ', desc: 'เข้าดูรายการหนังสือรับเข้า' },
  { key: 'page_outgoing', label: 'ทะเบียนเอกสารออก', desc: 'เข้าดูและออกเลขที่หนังสือ' },
  { key: 'page_approvals', label: 'อนุมัติออนไลน์ (Mobile)', desc: 'เข้าหน้าคิวอนุมัติเอกสาร QT / PO / หนังสือออก' },
  { key: 'page_contracts', label: 'ทะเบียนสัญญา', desc: 'เข้าดูแฟ้มสัญญาและเอกสารแนบ' },
  { key: 'page_partners', label: 'ลูกค้า, ผู้ขาย & ผู้รับเหมาช่วง', desc: 'เข้าดูฐานข้อมูลคู่ค้า ลูกค้า และผู้รับเหมาช่วง' },
  { key: 'page_alerts', label: 'ศูนย์แจ้งเตือน', desc: 'ติดตามกำหนดส่งมอบและหลักประกัน' },
  { key: 'page_employees', label: 'ทะเบียนพนักงาน & ลายเซ็น', desc: 'ดูรายชื่อผู้จัดทำ/ผู้อนุมัติ' },
  { key: 'page_sale', label: 'PPIT Sale — ภาพรวม & QT', desc: 'เข้าใช้ PPIT Sale Dashboard และใบเสนอราคา BOQ' },
  { key: 'page_sale_reports', label: 'รายงาน AR/AP & Project Costing', desc: 'ดูรายงานลูกหนี้-เจ้าหนี้ เงินประกัน และกำไรรายสัญญา' },
  { key: 'page_sale_orders', label: 'สัญญาจ้าง / ใบสั่งขาย (SO/VO/BG)', desc: 'ดูงวดงาน ค้ำประกัน และงานเพิ่ม-ลด VO' },
  { key: 'page_sale_billing', label: 'ส่งของ, แจ้งหนี้ & ใบเสร็จ (DO/IV/TX/RC)', desc: 'จัดการใบส่งของ วางบิล กำกับภาษี และใบลด/เพิ่มหนี้' },
  { key: 'page_purchasing', label: 'จัดซื้อ & คลังสินค้า (PR/PO/WO/GR/Stock)', desc: 'จัดการใบขอซื้อ ใบสั่งซื้อ/จ้างเหมา ตรวจรับ และเบิกสต๊อค' },
  { key: 'page_finance', label: 'ค่าใช้จ่าย, ใบสำคัญจ่าย & การเงิน', desc: 'จัดการ EXP, PV, ธนาคาร, เงินสดย่อย และเงินทดรองหน้างาน' },
  { key: 'page_accounting', label: 'บัญชี & ภาษี (Assets/VAT/WHT/GL/งบ)', desc: 'จัดการสินทรัพย์ ภ.พ.30, 50 ทวิ, GL และงบการเงิน' },
  { key: 'page_products', label: 'สินค้า, บริการ & ราคากลาง BOQ', desc: 'เข้าดูรายการสินค้า บริการ และชุดสินค้า/BOQ' }
];

export const ACTION_PERMISSIONS = [
  { key: 'can_manage_egp', label: 'จัดการรายการติดตาม e-GP', desc: 'จัดการประกาศ ตั้งค่า และซิงก์รายการ' },
  { key: 'can_delete_egp', label: 'ลบข้อมูล e-GP', desc: 'ลบประกาศและรายการติดตาม' },
  { key: 'can_export_egp', label: 'ส่งออกรายงาน e-GP', desc: 'ดาวน์โหลดรายงาน e-GP เป็น Excel' },
  { key: 'can_analyze_egp', label: 'วิเคราะห์ประกาศ e-GP ด้วย AI', desc: 'เรียกใช้เครื่องมือวิเคราะห์ประกาศ' },
  { key: 'can_write_docs', label: 'สร้าง / แก้ไขข้อมูลสารบรรณ & คู่ค้า', desc: 'เพิ่ม/แก้ไขสัญญา เอกสารรับ-ออก และคู่ค้า' },
  { key: 'can_write_sale', label: 'สร้าง / แก้ไขงานขาย (QT/SO/IV)', desc: 'สร้าง/แก้ไขเอกสารขาย แปลงเอกสาร และรับชำระเงิน' },
  { key: 'can_write_projects', label: 'งานโครงการ & หน้างาน (BOQ/VO/DO/PR/GR/เบิก)', desc: 'จัดการงบ BOQ, VO, PR, ตรวจรับ GR, เบิกวัสดุ และเงินทดรอง' },
  { key: 'can_write_purchase', label: 'จัดซื้อ & คลัง (PO/WO/GR/Stock)', desc: 'ออกใบสั่งซื้อ/จ้างเหมา รับเข้า และปรับ/เบิกสต๊อค' },
  { key: 'can_write_finance', label: 'การเงิน & บัญชี (EXP/PV/GL/ภาษี)', desc: 'บันทึกบิลจ่าย จ่าย PV 50 ทวิ กระทบยอดธนาคาร และลง GL' },
  { key: 'can_approve', label: 'ลงนามอนุมัติ / ส่งกลับแก้ไข', desc: 'กดอนุมัติหรือส่งคืน QT, PO/WO และหนังสือออก' },
  { key: 'can_delete', label: 'ลบข้อมูล / ไฟล์แนบ', desc: 'ลบเอกสารร่าง สัญญา และไฟล์แนบ' },
  { key: 'view_contract_values', label: 'ดูมูลค่าสัญญา & หลักประกัน', desc: 'แสดงยอดเงินในหน้าสัญญาและภาพรวม' },
  { key: 'view_cost_margin', label: 'ดูต้นทุน & กำไรสุทธิ (BOQ)', desc: 'แสดงราคาทุนและกำไรในสินค้า ใบเสนอราคา และโครงการ' },
  { key: 'can_export', label: 'ส่งออก Excel / CSV / e-Tax', desc: 'ดาวน์โหลดไฟล์รายงาน ทะเบียน และ e-Tax XML' }
];

const ALL_TRUE = Object.fromEntries(
  [...WORKSPACE_PERMISSIONS, ...PAGE_PERMISSIONS, ...ACTION_PERMISSIONS].map((item) => [item.key, true])
);

export const ROLE_DEFAULT_PERMISSIONS = {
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
    can_delete: false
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

export function hasPerm(user, key) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.permissions && typeof user.permissions[key] === 'boolean') {
    return user.permissions[key];
  }
  const fallback = getPermissionDefaults(user.role);
  return Boolean(fallback[key]);
}

export function getPermissionDefaults(role) {
  if (role === 'admin') return { ...ALL_TRUE };
  const base = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.staff;
  return {
    workspace_sale: true,
    workspace_egp: true,
    workspace_doc: true,
    page_egp_reports: true,
    can_manage_egp: base.can_write_docs,
    can_delete_egp: base.can_delete,
    can_export_egp: base.can_export,
    can_analyze_egp: base.page_contracts,
    ...base,
    ...(role === 'approver' ? { can_delete_egp: false } : {})
  };
}

export function getRoleMeta(role) {
  return ROLE_META[role] || ROLE_META.staff;
}

export function getRoleLabel(role) {
  return getRoleMeta(role).label;
}
