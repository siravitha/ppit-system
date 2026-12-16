import { useEffect, useState } from 'react';

const STORAGE_KEY = 'ppit_app_lang';
const listeners = new Set();

export function getAppLang() {
  if (typeof window === 'undefined') return 'th';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'th';
  } catch {
    return 'th';
  }
}

export function setAppLang(nextLang) {
  const normalized = nextLang === 'en' ? 'en' : 'th';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    } catch {}
    if (document?.documentElement) {
      document.documentElement.lang = normalized;
    }
  }
  for (const fn of listeners) fn(normalized);
}

export function syncServerAppLang(serverLang) {
  if (typeof window === 'undefined') return;
  try {
    const local = window.localStorage.getItem(STORAGE_KEY);
    if (!local && (serverLang === 'th' || serverLang === 'en')) {
      setAppLang(serverLang);
    }
  } catch {}
}

export function useAppLang() {
  const [lang, setLang] = useState(getAppLang);
  useEffect(() => {
    const handler = (next) => setLang(next);
    listeners.add(handler);
    if (document?.documentElement) {
      document.documentElement.lang = lang;
    }
    return () => listeners.delete(handler);
  }, []);
  return lang;
}

export function getTodayLabel(lang = 'th') {
  const now = new Date();
  if (lang === 'en') {
    return now.toLocaleDateString('en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }
  const days = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `วัน${days[now.getDay()]}ที่ ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear() + 543}`;
}

const EN_DICT = {
  // PPIT Sale Main Groups (10 groups)
  '1. ภาพรวม & รายงาน': '1. Overview & Reports',
  '2. ขายหน้าร้าน (POS)': '2. Point of Sale (POS)',
  '3. งานขาย & โครงการ [AR]': '3. Sales & Projects [AR]',
  '4. จัดซื้อ & จ้างเหมา [PO]': '4. Purchasing [PO]',
  '5. คลังสินค้า & สต็อก': '5. Inventory & Stock',
  '6. ค่าใช้จ่าย & การเงิน [AP]': '6. Expenses & Finance [AP]',
  '7. บัญชี & งบการเงิน [GL]': '7. Accounting & GL',
  '8. ภาษี & ยื่นสรรพากร [Tax]': '8. Tax & Filing [Tax]',
  '9. ข้อมูลหลัก PPIT Sale': '9. Master Data',
  '10. การตั้งค่าระบบ PPIT Sale': '10. System Settings',

  // PPIT Doc & e-GP Groups
  'ภาพรวมและรายงาน': 'Overview & Reports',
  'งานเอกสารและสัญญา': 'Documents & Contracts',
  'จัดซื้อจัดจ้างภาครัฐ (e-GP)': 'Gov. Procurement (e-GP)',

  // PPIT Sale Items
  'ภาพรวมธุรกิจ (Dashboard)': 'Business Dashboard',
  'รายงานลูกหนี้ & เจ้าหนี้ (Aging)': 'AR / AP Aging Report',
  'กำไรขาดทุนรายสัญญา': 'Project P&L',
  'แผน MILESTONE & RETENTION': 'Milestones & Retention',
  'อนุมัติเอกสาร (Approvals)': 'Document Approvals',
  'ขายสดหน้าร้าน (Quick POS)': 'Quick POS',
  'ใบเสนอราคา & BOQ (QT)': 'Quotations & BOQ (QT)',
  'สัญญาจ้าง / ใบสั่งขาย (SO)': 'Sales Orders (SO)',
  'ใบส่งของ / ส่งมอบงาน (DO)': 'Delivery Orders (DO)',
  'ใบแจ้งหนี้ (IV)': 'Invoices (IV)',
  'ใบวางบิล (BL)': 'Billing Notes (BL)',
  'ใบกำกับภาษี (TX)': 'Tax Invoices (TX)',
  'ใบเสร็จรับเงิน (RC)': 'Receipts (RC)',
  'ใบลดหนี้ (CN)': 'Credit Notes (CN)',
  'ใบเพิ่มหนี้ (DN)': 'Debit Notes (DN)',
  'ใบขอซื้อ / ขอจ้าง (PR)': 'Purchase Requisitions (PR)',
  'ใบสั่งซื้อ (PO)': 'Purchase Orders (PO)',
  'ใบสั่งจ้างเหมา (WO)': 'Work Orders (WO)',
  'รับเข้า / ตรวจรับงาน (GR)': 'Goods Receipts (GR)',
  'คลังสินค้า & สต็อกคงเหลือ': 'Inventory & Stock',
  'โอนย้ายคลัง & สต็อกสาขา': 'Warehouse Transfers',
  'เบิกวัสดุ / โอนเข้าโครงการ (ISS)': 'Stock Issues (ISS)',
  'บิลซื้อ / ค่าใช้จ่าย (EXP)': 'Expenses & Bills (EXP)',
  'ใบสำคัญจ่าย (PV)': 'Payment Vouchers (PV)',
  'หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)': 'WHT Certificates (50 Tawi)',
  'บัญชีธนาคาร & กระทบยอด': 'Bank & Reconciliation',
  'เงินสดย่อย (Petty Cash)': 'Petty Cash',
  'เงินทดรองจ่าย (Cash Advance)': 'Cash Advances',
  'ผังบัญชี (Chart of Accounts)': 'Chart of Accounts',
  'ตั้งยอดยกมาต้นปี': 'Opening Balances',
  'สมุดรายวัน (Journals)': 'Journals',
  'บัญชีแยกประเภท (GL)': 'General Ledger (GL)',
  'ทะเบียนสินทรัพย์ถาวร & ค่าเสื่อม': 'Fixed Assets',
  'ภาษีมูลค่าเพิ่ม (ภ.พ.30)': 'VAT Report (PP.30)',
  'หัก ณ ที่จ่าย & ยื่นสรรพากร (RD)': 'WHT & RD Filing',
  'งบทดลอง (Trial Balance)': 'Trial Balance',
  'งบการเงิน (P&L / BS)': 'Financial Statements',
  'ฐานข้อมูลคู่ค้าและลูกค้า': 'Partners & Customers',
  'สินค้า บริการ และชุด BOQ': 'Products, Services & BOQ',
  'พนักงานและผู้มีอำนาจลงนาม': 'Employees & Signatories',
  'สาขา & คลังสินค้า': 'Branches & Warehouses',
  'ศูนย์แบบพิมพ์และฟอร์มเอกสาร': 'Document Print Center',
  'ข้อมูลบริษัทที่ใช้งานระบบ': 'Company Profile',
  'แบบพิมพ์เอกสาร Sale': 'Print Templates',
  'เลขรันเอกสาร Sale': 'Document Sequences',
  'บัญชีรับเงิน & เงื่อนไขขาย': 'Bank & Sales Terms',
  'ตั้งค่า Local AI (DGX)': 'Local AI (DGX) Settings',
  'เปิด-ปิดหัวข้อเมนู Sale': 'Menu Visibility',
  'นำเข้าข้อมูลจาก FlowAccount': 'FlowAccount Import',
  'ล้างข้อมูลระบบ Sale': 'Reset Sale Data',
  '11. รายงานประจำ': '11. Periodic Reports',
  'รายงานประจำวัน': 'Daily Report',
  'รายงานประจำสัปดาห์': 'Weekly Report',
  'รายงานประจำเดือน': 'Monthly Report',
  'รายงานประจำปี': 'Yearly Report',

  // PPIT Doc & e-GP Items
  'แดชบอร์ดผู้บริหาร': 'Executive Dashboard',
  'รายงานและส่งออก': 'Reports & Export',
  'ทะเบียนเอกสารรับเข้า': 'Incoming Documents',
  'ทะเบียนเอกสารออก': 'Outgoing Documents',
  'อนุมัติออนไลน์ (Mobile)': 'Mobile Approvals',
  'ทะเบียนสัญญา': 'Contracts Registry',
  'คู่ค้า & ลูกค้า (รัฐ/เอกชน)': 'Partners & Customers',
  'ศูนย์แจ้งเตือน': 'Alert Center',
  'ติดตามประกาศ e-GP (RSS)': 'e-GP RSS Feed',
  'รายงานวิเคราะห์ e-GP': 'e-GP Analytics',

  // Common UI
  'ออกจากระบบ': 'Log Out',
  'ผู้ช่วย AI (DGX)': 'AI Assistant',
  '© 2026 PPIT System · สงวนลิขสิทธิ์': '© 2026 PPIT System · All rights reserved',
  'บันทึกการตั้งค่า': 'Save Settings',
  'ภาษาเริ่มต้นของระบบ (System Language)': 'Default System Language'
};

export function tr(thText, lang = 'th') {
  if (lang !== 'en' || !thText) return thText;
  return EN_DICT[thText] || thText;
}
