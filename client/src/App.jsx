import React, { Suspense, lazy, useEffect, useState, useCallback, useRef } from 'react';
import {
  LayoutDashboard,
  RotateCcw,
  Wrench,
  FileOutput,
  FileInput,
  FileSignature,
  BellRing,
  Settings,
  LogOut,
  FileStack,
  Menu,
  X,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Calendar,
  ChevronRight,
  ChevronDown,
  UserSquare2,
  BarChart3,
  ShieldCheck,
  Building2,
  Bot,
  Layers,
  ArrowLeft,
  TrendingUp,
  FileText,
  FileSpreadsheet,
  Receipt,
  FileCheck2,
  ArrowRightLeft,
  Package,
  ShoppingCart,
  Landmark,
  BookOpen,
  Scale,
  Boxes,
  ClipboardList,
  CalendarClock,
  Rss,
  Briefcase,
  Wallet,
  Coins,
  Printer,
  Hash,
  Trash2,
  Cpu,
  SlidersHorizontal,
  Search,
  Eye,
  EyeOff,
  Lock,
  AlertTriangle
} from 'lucide-react';
import { apiRequest, getToken, setToken, usesHubSession } from './api';
import { formatCurrency, formatThaiDate } from './utils/format';
import { hasPerm, getRoleLabel } from './utils/permissions';
import {
  APP_VERSION,
  APP_COPYRIGHT,
  getWorkspaceMode,
  isSalePage,
  isEgpPage,
  parseSaleMenuVisibility,
  subscribeCentralUpdate,
  fetchCentralPartners,
  fetchSalePartners,
  fetchCentralEmployees,
  fetchSaleEmployees,
  fetchCentralProducts,
  fetchCentralSettings,
  fetchSaleSettings
} from './utils/centralData';
import { useAppLang, setAppLang, syncServerAppLang, tr, getTodayLabel } from './utils/i18n';
import LoginPage from './pages/LoginPage';
import LandingPage from './pages/LandingPage';
import CommandPalette, { recordRecentPage } from './components/CommandPalette';

const DocumentCenterPage = lazy(() => import('../../ppit-sale/client/pages/DocumentCenterPage'));
const CommissionPage = lazy(() => import('../../ppit-sale/client/pages/CommissionPage'));
const ErpExtendedPage = lazy(() => import('../../ppit-sale/client/pages/ErpExtendedPage'));
const DashboardPage = lazy(() => import('../../ppit-doc/client/pages/DashboardPage'));
const ReportsPage = lazy(() => import('../../ppit-doc/client/pages/ReportsPage'));
const ApprovalsPage = lazy(() => import('../../ppit-doc/client/pages/ApprovalsPage'));
const OutgoingPage = lazy(() => import('../../ppit-doc/client/pages/OutgoingPage'));
const IncomingPage = lazy(() => import('../../ppit-doc/client/pages/IncomingPage'));
const ContractsPage = lazy(() => import('../../ppit-doc/client/pages/ContractsPage'));
const EgpFeedPage = lazy(() => import('../../ppit-egp/client/pages/EgpFeedPage'));
const EgpReportsPage = lazy(() => import('../../ppit-egp/client/pages/EgpReportsPage'));
const AlertsPage = lazy(() => import('../../ppit-doc/client/pages/AlertsPage'));
const PartnersPage = lazy(() => import('../../ppit-doc/client/pages/PartnersPage'));
const EmployeesPage = lazy(() => import('../../ppit-doc/client/pages/EmployeesPage'));
const ProductsPage = lazy(() => import('../../ppit-sale/client/pages/ProductsPage'));
const UsersSettingsPage = lazy(() => import('./pages/UsersSettingsPage'));
const SaleDashboardPage = lazy(() => import('../../ppit-sale/client/pages/SaleDashboardPage'));
const SaleDocumentsPage = lazy(() => import('../../ppit-sale/client/pages/SaleDocumentsPage'));
const SaleOrdersPage = lazy(() => import('../../ppit-sale/client/pages/SaleOrdersPage'));
const PurchasePage = lazy(() => import('../../ppit-sale/client/pages/PurchasePage'));
const InventoryPage = lazy(() => import('../../ppit-sale/client/pages/InventoryPage'));
const TaxReportsPage = lazy(() => import('../../ppit-sale/client/pages/TaxReportsPage'));
const PeriodicReportPage = lazy(() => import('../../ppit-sale/client/pages/PeriodicReportPage'));
const AccountingPage = lazy(() => import('../../ppit-sale/client/pages/AccountingPage'));
const FinanceAdvancedPage = lazy(() => import('../../ppit-sale/client/pages/FinanceAdvancedPage'));
const ErpReportsPage = lazy(() => import('../../ppit-sale/client/pages/ErpReportsPage'));
const BranchWarehousePage = lazy(() => import('../../ppit-sale/client/pages/BranchWarehousePage'));
const OpeningBalancesPage = lazy(() => import('../../ppit-sale/client/pages/OpeningBalancesPage'));
const QuickPosPage = lazy(() => import('../../ppit-sale/client/pages/QuickPosPage'));
const FlowAccountImportPage = lazy(() => import('../../ppit-sale/client/pages/FlowAccountImportPage'));
const VerifyPage = lazy(() => import('../../ppit-doc/client/pages/VerifyPage'));
const PdfViewerModal = lazy(() => import('./components/PdfViewerModal'));
const AiAssistantWidget = lazy(() => import('./components/AiAssistantWidget'));

function PageLoader() {
  return (
    <div className="py-16 flex items-center justify-center text-sm text-slate-500">
      กำลังโหลดหน้าข้อมูล...
    </div>
  );
}

const PAGE_META = {
  dashboard: { title: 'ภาพรวมระบบ', subtitle: 'สรุปสถานะเอกสารออก สัญญา หลักประกัน และการแจ้งเตือน' },
  approvals: { title: 'อนุมัติออนไลน์ (Mobile Approval)', subtitle: 'ตรวจสอบและลงนามอนุมัติเอกสารออกผ่านมือถือหรืออุปกรณ์อื่น' },
  reports: { title: 'รายงานและวิเคราะห์ข้อมูล', subtitle: 'ศูนย์รายงานผู้บริหาร 8 หมวด พร้อมพิมพ์ A4 และส่งออก Excel (.xlsx)' },
  incoming: { title: 'ทะเบียนหนังสือรับ', subtitle: 'ลงรับหนังสือจากหน่วยงานภายนอก (PPIT-RC0001) และสร้างหนังสือตอบกลับ' },
  outgoing: { title: 'ทะเบียนหนังสือออก', subtitle: 'ออกเลขที่หนังสืออัตโนมัติ (PPIT-XX0001) ลงนามดิจิทัล และติดตามการส่ง' },
  contracts: { title: 'ทะเบียนสัญญาและหลักประกัน', subtitle: 'จัดการแฟ้มสัญญา หลักประกัน งวดงาน และไฟล์แนบ' },
  egp_feed: { title: 'ติดตามประกาศจัดซื้อจัดจ้างภาครัฐ (e-GP)', subtitle: 'ดึงประกาศจัดซื้อจัดจ้างภาครัฐอัตโนมัติและเก็บประวัติลงฐานข้อมูล' },
  egp_reports: { title: 'รายงานวิเคราะห์ e-GP', subtitle: 'สรุปโอกาสประมูล ประสิทธิภาพ Watchlist และประกาศผลผู้ชนะ' },
  partners: { title: 'ฐานข้อมูลคู่ค้า & ลูกค้า', subtitle: 'ทะเบียนหน่วยงานรัฐ เอกชน เลขผู้เสียภาษี ข้อมูลติดต่อ และบัญชีองค์กร' },
  alerts: { title: 'ศูนย์แจ้งเตือนกำหนดการ', subtitle: 'ติดตามวันส่งมอบ สิ้นสุดสัญญา รับประกัน และขอคืนหลักประกัน' },
  employees: { title: 'ทะเบียนพนักงาน & ลายเซ็นดิจิทัล', subtitle: 'จัดการผู้จัดทำเอกสาร ผู้อนุมัติ และผู้มีอำนาจลงนาม' },
  products: { title: 'ทะเบียนสินค้า & บริการ (BOQ)', subtitle: 'คลังรายการสินค้า บริการ ต้นทุน และราคาขายมาตรฐานกลาง' },
  settings: { title: 'ผู้ใช้งาน & ความปลอดภัย', subtitle: 'จัดการบัญชี รหัสผ่าน ลายนิ้วมือ (Passkey) และการตั้งค่าระบบ' },
  sale_dashboard: { title: 'ภาพรวมธุรกิจ (Dashboard)', subtitle: 'สรุปยอดขาย ลูกหนี้-เจ้าหนี้ และสถานะโครงการ PPIT Sale' },
  sale_ar_ap_report: { title: 'รายงานลูกหนี้ & เจ้าหนี้ (AR/AP Aging & Retention)', subtitle: 'วิเคราะห์อายุลูกหนี้-เจ้าหนี้ และยอดเงินประกันผลงานคงค้าง' },
  sale_project_costing: { title: 'กำไรขาดทุนรายสัญญา (Project Costing)', subtitle: 'เปรียบเทียบงบ BOQ + VO กับต้นทุนจริงและยอดผูกพัน PO/WO' },
  sale_commissions: { title: 'ค่าคอมมิชชั่น & Incentive', subtitle: 'คำนวณค่าคอมมิชชั่นจากกำไรขั้นต้น/ยอดขาย ปลดล็อกเมื่อรับเงิน (RC) และออก PV' },
  sale_retention_schedule: { title: 'แผน MILESTONE & RETENTION', subtitle: 'แผนกำหนดส่งมอบรายงวด ยอดเงินประกันผลงานหักสะสม ปล่อยคืน และคงค้าง' },
  sale_quotations: { title: 'ใบเสนอราคา & BOQ (QT)', subtitle: 'สร้างใบเสนอราคา คำนวณกำไรขั้นต้น อนุมัติ และแปลงเป็น SO หรือขายสด TX/RC' },
  sale_quick_pos: { title: 'ขายสดหน้าร้าน (Quick POS)', subtitle: 'ยิงบาร์โค้ดขายสดหน้าร้าน ตัดสต็อกตามสาขา/คลัง และลงบัญชีอัตโนมัติ' },
  sale_orders: { title: 'สัญญาจ้าง / ใบสั่งขาย (SO)', subtitle: 'บริหารงวดงาน หนังสือค้ำประกัน (BG/LG) และงานเพิ่ม-ลด (VO)' },
  sale_deliveries: { title: 'ใบส่งของ / ส่งมอบงาน (DO)', subtitle: 'บันทึกการส่งมอบสินค้าและงานโครงการ พร้อมตัดสต็อกและต้นทุนขาย' },
  sale_iv: { title: 'ใบแจ้งหนี้ (IV)', subtitle: 'ตั้งยอดลูกหนี้ AR และแจ้งยอดเรียกเก็บเงินจากใบสั่งขายหรือใบส่งของ' },
  sale_billing: { title: 'ใบวางบิล (BL)', subtitle: 'รวบรวมใบแจ้งหนี้ วางบิลนัดรับชำระ และเชื่อมงวดงานสัญญา' },
  sale_invoices: { title: 'ใบกำกับภาษี (TX)', subtitle: 'ออกใบกำกับภาษีมาตรฐานสรรพากร พร้อมหัก ณ ที่จ่าย และ QR พร้อมเพย์' },
  sale_receipts: { title: 'ใบเสร็จรับเงิน (RC)', subtitle: 'ทะเบียนใบเสร็จรับเงินทั้งหมดและหลักฐานการรับชำระ' },
  sale_cn: { title: 'ใบลดหนี้ (CN)', subtitle: 'ปรับลดมูลค่าใบแจ้งหนี้หรือใบกำกับภาษีตามเกณฑ์สรรพากร' },
  sale_dn: { title: 'ใบเพิ่มหนี้ (DN)', subtitle: 'ปรับเพิ่มมูลค่าใบแจ้งหนี้หรือใบกำกับภาษีตามเกณฑ์สรรพากร' },
  sale_pr: { title: 'ใบขอซื้อ / ขอจ้าง (PR)', subtitle: 'ขอซื้อวัสดุและขอจ้างผู้รับเหมาช่วงจากหน้างาน เพื่อแปลงเป็น PO/WO' },
  sale_po: { title: 'ใบสั่งซื้อ (PO)', subtitle: 'ออกใบสั่งซื้อสินค้า/วัสดุ ดึงรายการจาก BOQ หรือ PR อนุมัติ และตรวจรับ' },
  sale_wo: { title: 'ใบสั่งจ้างเหมา (WO)', subtitle: 'ออกใบสั่งจ้างเหมาช่วง (Work Order) สำหรับงานบริการและผู้รับเหมาโครงการ' },
  sale_gr: { title: 'รับเข้า / ตรวจรับงาน (GR)', subtitle: 'รับของตาม PO ลง Serial Number หรือตรวจรับความก้าวหน้างาน WO' },
  sale_inventory: { title: 'คลังสินค้า & สต็อกคงเหลือ', subtitle: 'ตรวจยอดคงเหลือ จุดสั่งซื้อ บัตรคุมสต็อก และ Serial Number' },
  sale_warehouses: { title: 'โอนย้ายคลัง & สต็อกสาขา', subtitle: 'ดูยอดสต็อกคงเหลือแยกตามคลังสินค้า/สาขา และโอนย้ายสินค้าระหว่างสาขา' },
  sale_iss: { title: 'เบิกวัสดุ / โอนเข้าโครงการ (ISS)', subtitle: 'บันทึกใบเบิกวัสดุออกคลังและตัดต้นทุนเข้าโครงการอัตโนมัติ' },
  sale_purchases: { title: 'บิลซื้อ / ค่าใช้จ่าย (EXP/AP)', subtitle: 'ตั้งยอดเจ้าหนี้ AP บันทึกภาษีซื้อ อ่านบิล AI OCR และใบลดหนี้ฝั่งซื้อ' },
  sale_pv: { title: 'ใบสำคัญจ่าย (PV)', subtitle: 'ออกใบสำคัญจ่ายตัดยอดเจ้าหนี้ AP และบันทึกการจ่ายชำระเงิน' },
  sale_wht50: { title: 'หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)', subtitle: 'ออกและพิมพ์หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) แบบมาตรฐานสรรพากร' },
  sale_finance: { title: 'บัญชีธนาคาร & กระทบยอด', subtitle: 'บริหารบัญชีธนาคารและกระทบยอด Bank Statement อัตโนมัติ' },
  sale_petty_cash: { title: 'เงินสดย่อย (Petty Cash)', subtitle: 'คุมวงเงินสดย่อย บันทึกใบสำคัญจ่ายเงินสดย่อย และเบิกชดเชย' },
  sale_cash_advance: { title: 'เงินทดรองจ่าย (Cash Advance)', subtitle: 'เบิกจ่ายและเคลียร์เงินทดรองจ่ายหน้างานโครงการ' },
  sale_coa: { title: 'ผังบัญชี (Chart of Accounts)', subtitle: 'บริหารรหัสบัญชี 5 หมวดมาตรฐานไทย ยอดคงเหลือ GL และการผูกบัญชีอัตโนมัติ' },
  sale_opening_balances: { title: 'ตั้งยอดยกมาต้นปีบัญชี', subtitle: 'กำหนดยอดยกมาสินค้าคงเหลือรายคลัง และยอดยกมาผังบัญชี ณ วันเปิดปีบัญชี' },
  sale_branches: { title: 'สาขา & คลังสินค้า (5 สาขา)', subtitle: 'บริหารทะเบียนสาขา สำนักงานใหญ่ และคลังสินค้าประจำสาขา' },
  sale_accounting: { title: 'สมุดรายวัน 5 เล่ม (JV/UV/SV/PV/RV)', subtitle: 'สมุดรายวันอัตโนมัติ (JV/UV/SV/PV/RV) และรายการบันทึกบัญชี' },
  sale_gl: { title: 'บัญชีแยกประเภท (GL)', subtitle: 'ตรวจสอบบัญชีแยกประเภททั่วไปรายบัญชีและปิดงวดบัญชี' },
  sale_assets: { title: 'ทะเบียนสินทรัพย์ถาวร & ค่าเสื่อมราคา', subtitle: 'ขึ้นทะเบียนทรัพย์สินและคำนวณค่าเสื่อมราคาลงบัญชีอัตโนมัติ' },
  sale_tax: { title: 'ภาษีมูลค่าเพิ่ม (ภ.พ.30)', subtitle: 'รายงานภาษีซื้อ-ภาษีขาย และสรุปแบบแสดงรายการ ภ.พ.30' },
  sale_tax_rd: { title: 'หัก ณ ที่จ่าย & ยื่นสรรพากร (RD Prep)', subtitle: 'รายงานหัก ณ ที่จ่าย (ภ.ง.ด.3 / 53) และส่งออกไฟล์ RD Prep (.txt)' },
  sale_tb: { title: 'งบทดลอง (Trial Balance)', subtitle: 'งบทดลองเปรียบเทียบยอดเดบิต-เครดิตตามผังบัญชี 5 หลัก' },
  sale_statements: { title: 'งบการเงิน (P&L / BS)', subtitle: 'งบกำไรขาดทุน และงบดุลมาตรฐานบัญชีไทย' },
  sale_stock_take: { title: 'ตรวจนับสต็อกประจำงวด (Stock Take)', subtitle: 'สร้างรอบนับ เทียบยอดระบบ-นับจริง และอนุมัติปรับสต็อก' },
  sale_sales_return: { title: 'รับคืนสินค้าเข้าคลัง (Sales Return)', subtitle: 'รับคืนสินค้าจากลูกค้า คืนสต็อกและ Serial Number เข้าคลัง' },
  sale_rma: { title: 'ทะเบียนเคลม & ซ่อม (RMA / Warranty)', subtitle: 'ติดตามเครื่องรับซ่อมและส่งเคลมซัพพลายเออร์' },
  sale_pdc: { title: 'ทะเบียนเช็ครับ / เช็คจ่ายล่วงหน้า (PDC)', subtitle: 'ติดตามเช็คครบกำหนด นำฝาก และเช็คคงค้าง' },
  sale_year_end: { title: 'ปิดบัญชีสิ้นปี & ยกยอดอัตโนมัติ', subtitle: 'โอนกำไร(ขาดทุน)สุทธิเข้ากำไรสะสมและปิดล็อกงวด 12 เดือน' },
  sale_print_center: { title: 'ศูนย์เอกสารและรายงาน', subtitle: 'ค้นหาและพิมพ์เอกสาร PPIT Sale ทุกหมวดงาน' },
  sale_settings: { title: 'การตั้งค่าระบบ PPIT Sale', subtitle: 'เลขรันเอกสาร แบบพิมพ์ บัญชีรับเงิน และเงื่อนไขเอกสารขาย' },
  sale_settings_company: { title: 'ข้อมูลบริษัทที่ใช้งานระบบ', subtitle: 'ตั้งค่าชื่อบริษัท เลขประจำตัวผู้เสียภาษี ที่อยู่ เบอร์โทร และโลโก้สำหรับเอกสาร Sale' },
  sale_settings_sequences: { title: 'เลขรันเอกสาร Sale', subtitle: 'ตั้งค่ารูปแบบเลขที่เอกสารอัตโนมัติ (QT, SO, IV, BL, TX, RC, PO, PV)' },
  sale_settings_bank: { title: 'บัญชีรับเงิน & เงื่อนไขขาย', subtitle: 'ตั้งค่าบัญชีธนาคารรับเงิน PromptPay และเงื่อนไขท้ายเอกสาร' },
  sale_settings_ai: { title: 'ตั้งค่า Local AI (DGX)', subtitle: 'กำหนด Endpoint, โมเดลหลัก, โมเดลงานเร็ว และทดสอบการเชื่อมต่อ AI' },
  sale_settings_menus: { title: 'เปิด-ปิดหัวข้อเมนู Sale', subtitle: 'กำหนดหัวข้อหลักและหัวข้อย่อยที่ต้องการแสดงหรือซ่อนในแถบเมนู PPIT Sale' },
  sale_flowaccount_import: { title: 'นำเข้าข้อมูลจาก FlowAccount', subtitle: 'นำเข้าสมุดรายวัน 5 เล่ม และรายงานลูกหนี้/เจ้าหนี้ค้างชำระจาก Excel ของ FlowAccount' },
  sale_settings_reset: { title: 'ล้างข้อมูลระบบ Sale', subtitle: 'ล้างข้อมูลรายหมวดหรือรีเซ็ตข้อมูลทดสอบสำหรับผู้ดูแลระบบ' },
  sale_periodic_daily: { title: 'รายงานประจำวัน', subtitle: 'สรุปฐานะลูกหนี้-เจ้าหนี้-ธนาคาร-เงินกู้ และทะเบียนคุมงวดงานเช่ารายวัน' },
  sale_periodic_weekly: { title: 'รายงานประจำสัปดาห์', subtitle: 'สรุปฐานะลูกหนี้-เจ้าหนี้-ธนาคาร-เงินกู้ และทะเบียนคุมงวดงานเช่ารายสัปดาห์' },
  sale_periodic_monthly: { title: 'รายงานประจำเดือน', subtitle: 'สรุปฐานะลูกหนี้-เจ้าหนี้-ธนาคาร-เงินกู้ และทะเบียนคุมงวดงานเช่ารายเดือน' },
  sale_periodic_yearly: { title: 'รายงานประจำปี', subtitle: 'สรุปฐานะลูกหนี้-เจ้าหนี้-ธนาคาร-เงินกู้ และทะเบียนคุมงวดงานเช่ารายปี' }
};

const PAGE_PERMISSION_MAP = {
  dashboard: 'page_dashboard',
  reports: 'page_reports',
  incoming: 'page_incoming',
  outgoing: 'page_outgoing',
  approvals: 'page_approvals',
  contracts: 'page_contracts',
  egp_feed: 'workspace_egp',
  egp_reports: 'page_egp_reports',
  partners: 'page_partners',
  alerts: 'page_alerts',
  employees: 'page_employees',
  products: 'page_products',
  settings: null,
  sale_dashboard: 'page_sale',
  sale_ar_ap_report: 'page_sale_reports',
  sale_project_costing: 'page_sale_reports',
  sale_commissions: 'page_sale_reports',
  sale_retention_schedule: 'page_sale_reports',
  sale_quotations: 'page_sale',
  sale_quick_pos: 'page_sale_billing',
  sale_orders: 'page_sale_orders',
  sale_deliveries: 'page_sale_billing',
  sale_iv: 'page_sale_billing',
  sale_billing: 'page_sale_billing',
  sale_invoices: 'page_sale_billing',
  sale_receipts: 'page_sale_billing',
  sale_cn: 'page_sale_billing',
  sale_dn: 'page_sale_billing',
  sale_pr: 'page_purchasing',
  sale_po: 'page_purchasing',
  sale_wo: 'page_purchasing',
  sale_gr: 'page_purchasing',
  sale_inventory: 'page_purchasing',
  sale_warehouses: 'page_purchasing',
  sale_iss: 'page_purchasing',
  sale_purchases: 'page_finance',
  sale_pv: 'page_finance',
  sale_wht50: 'page_finance',
  sale_finance: 'page_finance',
  sale_petty_cash: 'page_finance',
  sale_cash_advance: 'page_finance',
  sale_coa: 'page_accounting',
  sale_opening_balances: 'page_accounting',
  sale_branches: 'page_sale',
  sale_accounting: 'page_accounting',
  sale_gl: 'page_accounting',
  sale_assets: 'page_accounting',
  sale_tax: 'page_accounting',
  sale_tax_rd: 'page_accounting',
  sale_tb: 'page_accounting',
  sale_statements: 'page_accounting',
  sale_stock_take: 'page_purchasing',
  sale_sales_return: 'page_sale_billing',
  sale_rma: 'page_sale_billing',
  sale_pdc: 'page_finance',
  sale_year_end: 'page_accounting',
  sale_print_center: 'page_sale',
  sale_settings: null,
  sale_settings_company: null,
  sale_settings_sequences: null,
  sale_settings_bank: null,
  sale_settings_ai: null,
  sale_settings_menus: null,
  sale_flowaccount_import: null,
  sale_settings_reset: null,
  sale_periodic_daily: 'page_sale_reports',
  sale_periodic_weekly: 'page_sale_reports',
  sale_periodic_monthly: 'page_sale_reports',
  sale_periodic_yearly: 'page_sale_reports'
};

function getThaiTodayLabel() {
  const now = new Date();
  const days = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `วัน${days[now.getDay()]}ที่ ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear() + 543}`;
}

function findGroupKeyForPage(workspaceMode, pageId) {
  if (workspaceMode === 'central') return 'sale_master';
  if (workspaceMode === 'egp') return 'egp_main';
  if (workspaceMode === 'sale') {
    if (['sale_dashboard', 'sale_ar_ap_report', 'sale_project_costing', 'sale_retention_schedule', 'approvals'].includes(pageId))
      return 'sale_overview';
    if (['sale_quick_pos'].includes(pageId)) return 'sale_pos';
    if (
      ['sale_quotations', 'sale_orders', 'sale_iv', 'sale_billing', 'sale_invoices', 'sale_receipts', 'sale_cn', 'sale_dn', 'sale_sales_return', 'sale_rma'].includes(pageId)
    ) {
      return 'sale_ar';
    }
    if (['sale_pr', 'sale_po', 'sale_wo'].includes(pageId)) return 'sale_procure';
    if (['sale_deliveries', 'sale_gr', 'sale_inventory', 'sale_warehouses', 'sale_iss', 'sale_stock_take'].includes(pageId)) return 'sale_inventory_group';
    if (['sale_purchases', 'sale_pv', 'sale_finance', 'sale_petty_cash', 'sale_cash_advance', 'sale_pdc'].includes(pageId)) return 'sale_ap';
    if (['sale_coa', 'sale_opening_balances', 'sale_accounting', 'sale_gl', 'sale_assets', 'sale_tb', 'sale_statements', 'sale_year_end'].includes(pageId)) return 'sale_acc';
    if (['sale_tax', 'sale_wht50', 'sale_tax_rd'].includes(pageId)) return 'sale_tax_group';
    if (['partners', 'products', 'employees', 'sale_branches'].includes(pageId)) return 'sale_master';
    if (['sale_settings', 'sale_settings_company', 'sale_settings_sequences', 'sale_settings_bank', 'sale_settings_ai', 'sale_settings_menus', 'sale_flowaccount_import', 'sale_settings_reset', 'sale_print_center'].includes(pageId)) return 'sale_settings';
    if (['sale_periodic_daily', 'sale_periodic_weekly', 'sale_periodic_monthly', 'sale_periodic_yearly'].includes(pageId)) return 'sale_periodic';
    return 'sale_overview';
  }
  if (['dashboard', 'reports'].includes(pageId)) return 'docs_main';
  if (['incoming', 'outgoing', 'approvals', 'contracts', 'partners', 'alerts'].includes(pageId)) return 'docs_ops';
  return 'docs_main';
}

const WORKSPACE_ENTRIES = {
  docs: { port: '3002', path: '/doc/login', page: 'dashboard' },
  sale: { port: '3001', path: '/sale/login', page: 'sale_dashboard' },
  egp: { port: '3003', path: '/egp/login', page: 'egp_feed' }
};

function hubHref(path = '/') {
  const origin = document.querySelector('meta[name="ppit-hub-origin"]')?.content || 'http://localhost:3000';
  return new URL(path, origin).toString();
}

function workspaceHref(target) {
  const { port, path } = WORKSPACE_ENTRIES[target];
  if (!document.querySelector('meta[name="ppit-workspace-ports"]')) {
    return `/login?page=${WORKSPACE_ENTRIES[target].page}`;
  }
  const url = new URL('/', window.location.origin);
  url.port = port;
  return url.toString();
}

export default function App() {
  const initialParams = new URLSearchParams(window.location.search);
  const entryKey = document.querySelector('meta[name="ppit-workspace"]')?.content;
  const entryMode = entryKey === 'doc' ? 'docs' : entryKey;
  const defaultPage = WORKSPACE_ENTRIES[entryMode]?.page || 'dashboard';
  const requestedPage = initialParams.get('page') || defaultPage;
  const initialPage = !entryMode || getWorkspaceMode(requestedPage) === entryMode
    ? requestedPage
    : defaultPage;
  const loginWorkspace = initialPage === 'access_admin' ? 'system' : entryKey ||
    (getWorkspaceMode(initialPage) === 'docs' ? 'doc' : getWorkspaceMode(initialPage));
  const [deepLinkDocId, setDeepLinkDocId] = useState(initialParams.get('doc') || null);

  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [workspaceDenied, setWorkspaceDenied] = useState(false);
  const [showLanding, setShowLanding] = useState(() => {
    const p = window.location.pathname;
    return p === '/' || p === '/landing';
  });
  const [page, setPageState] = useState(initialPage);
  const [lastDocsPage, setLastDocsPage] = useState(() =>
    getWorkspaceMode(initialPage) === 'docs' ? initialPage : 'dashboard'
  );
  const [lastSalePage, setLastSalePage] = useState(() =>
    getWorkspaceMode(initialPage) === 'sale' ? initialPage : 'sale_dashboard'
  );
  const [lastCentralPage, setLastCentralPage] = useState(() =>
    getWorkspaceMode(initialPage) === 'central' ? initialPage : 'partners'
  );
  const [activeWorkspace, setActiveWorkspace] = useState(() =>
    ['partners', 'products', 'employees', 'settings'].includes(initialPage) ? 'sale' : getWorkspaceMode(initialPage)
  );
  const lang = useAppLang();
  const [centralCounts, setCentralCounts] = useState({ partners: null, salePartners: null, employees: null, products: null });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1100
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('ppit_theme');
      const isDark = saved === 'dark';
      if (typeof document !== 'undefined') document.documentElement.classList.toggle('dark', isDark);
      return isDark;
    } catch {
      return false;
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ppit_theme', next ? 'dark' : 'light');
      } catch {}
      if (typeof document !== 'undefined') document.documentElement.classList.toggle('dark', next);
      return next;
    });
  };
  const [gearMenuOpen, setGearMenuOpen] = useState(false);
  const [openGroupKey, setOpenGroupKey] = useState(() =>
    findGroupKeyForPage(getWorkspaceMode(initialPage), initialPage)
  );
  const [hoveredTopMenu, setHoveredTopMenu] = useState(null);
  const [collapsedFlyoutKey, setCollapsedFlyoutKey] = useState(null);
  const topMenuTimerRef = useRef(null);
  const collapsedFlyoutTimerRef = useRef(null);
  const [alertCount, setAlertCount] = useState(0);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [initialReportTab, setInitialReportTab] = useState('contracts_overview');
  const [companyInfo, setCompanyInfo] = useState({ company_name: 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที' });
  const companyName = companyInfo.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
  const [previewDoc, setPreviewDoc] = useState(null);
  const [editContractId, setEditContractId] = useState(null);
  const [pendingOutgoingDraft, setPendingOutgoingDraft] = useState(null);
  const [pendingSaleDraft, setPendingSaleDraft] = useState(null);
  const [toast, setToast] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [forcePwd, setForcePwd] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [forcePwdError, setForcePwdError] = useState('');
  const [forcePwdSaving, setForcePwdSaving] = useState(false);
  const [showForcePwd, setShowForcePwd] = useState({ current: false, next: false, confirm: false });
  const [forceCapsLock, setForceCapsLock] = useState(false);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      if (usesHubSession()) {
        const nextKey = entryMode === 'docs' ? 'doc' : entryMode === 'sale' || entryMode === 'egp' ? entryMode : '';
        window.location.replace(hubHref(nextKey ? `/login?next=${nextKey}` : '/login'));
      }
    };
    window.addEventListener('ppit-unauthorized', onUnauthorized);

    if (usesHubSession() || getToken()) {
      apiRequest('/api/auth/me')
        .then((res) => setUser(res.user))
        .catch((error) => {
          setToken('');
          if (error.status === 403) setWorkspaceDenied(true);
        })
        .finally(() => setCheckingAuth(false));
    } else {
      setCheckingAuth(false);
    }

    return () => window.removeEventListener('ppit-unauthorized', onUnauthorized);
  }, []);

  const navigateToPage = useCallback((nextPage, opts = {}) => {
    const mode = ['partners', 'products', 'employees', 'settings'].includes(nextPage)
      ? 'sale'
      : getWorkspaceMode(nextPage);
    if (mode === 'central') {
      setLastCentralPage(nextPage);
    } else if (mode === 'sale') {
      setLastSalePage(nextPage);
    } else if (mode === 'egp') {
      // PPIT e-GP is a standalone workspace; nothing to remember
    } else {
      setLastDocsPage(nextPage);
    }
    const isSharedOverlay = ['partners', 'products', 'employees', 'settings', 'approvals'].includes(nextPage);
    if (opts.forceWorkspace) {
      setActiveWorkspace(opts.forceWorkspace);
    } else if (!isSharedOverlay) {
      setActiveWorkspace(mode);
    }
    setPageState(nextPage);
  }, []);

  const setPage = navigateToPage;

  useEffect(() => {
    setOpenGroupKey(findGroupKeyForPage(activeWorkspace, page));
    setCollapsedFlyoutKey(null);
  }, [activeWorkspace, page]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setHoveredTopMenu(null);
        setCollapsedFlyoutKey(null);
        setGearMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (topMenuTimerRef.current) clearTimeout(topMenuTimerRef.current);
      if (collapsedFlyoutTimerRef.current) clearTimeout(collapsedFlyoutTimerRef.current);
    };
  }, []);

  const openTopMenu = useCallback((mode) => {
    if (topMenuTimerRef.current) clearTimeout(topMenuTimerRef.current);
    setHoveredTopMenu(mode);
  }, []);

  const scheduleCloseTopMenu = useCallback(() => {
    if (topMenuTimerRef.current) clearTimeout(topMenuTimerRef.current);
    topMenuTimerRef.current = setTimeout(() => {
      setHoveredTopMenu(null);
    }, 150);
  }, []);

  const openCollapsedFlyout = useCallback((key) => {
    if (collapsedFlyoutTimerRef.current) clearTimeout(collapsedFlyoutTimerRef.current);
    setCollapsedFlyoutKey(key);
  }, []);

  const scheduleCloseCollapsedFlyout = useCallback(() => {
    if (collapsedFlyoutTimerRef.current) clearTimeout(collapsedFlyoutTimerRef.current);
    collapsedFlyoutTimerRef.current = setTimeout(() => {
      setCollapsedFlyoutKey(null);
    }, 150);
  }, []);

  const switchWorkspace = useCallback(
    (targetMode) => {
      if (!hasPerm(user, targetMode === 'docs' ? 'workspace_doc' : `workspace_${targetMode}`)) return;
      if (entryMode && targetMode !== entryMode && document.querySelector('meta[name="ppit-workspace-ports"]')) {
        window.location.assign(workspaceHref(targetMode));
        return;
      }
      if (targetMode === 'sale') {
        const order = [
          lastSalePage,
          'sale_dashboard',
          'sale_quotations',
          'sale_orders',
          'sale_iv',
          'sale_billing',
          'sale_invoices',
          'sale_receipts',
          'sale_cn',
          'sale_dn',
          'sale_deliveries',
          'sale_gr',
          'sale_inventory',
          'sale_purchases',
          'sale_pv',
          'sale_accounting',
          'sale_tax'
        ];
        const target =
          order.find((id) => isSalePage(id) && (!PAGE_PERMISSION_MAP[id] || hasPerm(user, PAGE_PERMISSION_MAP[id]))) ||
          'sale_dashboard';
        navigateToPage(target, { forceWorkspace: 'sale' });
      } else if (targetMode === 'egp') {
        navigateToPage('egp_feed', { forceWorkspace: 'egp' });
      } else {
        const order = [lastDocsPage, 'dashboard', 'contracts', 'outgoing', 'incoming', 'approvals', 'alerts', 'reports'];
        const target =
          order.find(
            (id) =>
              getWorkspaceMode(id) === 'docs' &&
              (!PAGE_PERMISSION_MAP[id] || hasPerm(user, PAGE_PERMISSION_MAP[id]))
          ) || 'dashboard';
        navigateToPage(target, { forceWorkspace: 'docs' });
      }
      setMobileMenuOpen(false);
    },
    [entryMode, lastCentralPage, lastSalePage, lastDocsPage, navigateToPage, user]
  );

  const handleCreateSaleFromContract = useCallback(
    (contract, installment = null, docType = 'IV') => {
      if (!contract) return;
      const amt = Number(installment?.amount || contract.contract_value || 0);
      const exVat = amt > 0 ? Math.round((amt / 1.07) * 100) / 100 : 0;
      const itemTitle = installment
        ? `${installment.title || `งวดที่ ${installment.installment_no}`} ตามสัญญาเลขที่ ${contract.contract_no}`
        : `ค่าสินค้า/บริการ ตามสัญญาเลขที่ ${contract.contract_no}`;
      setPendingSaleDraft({
        doc_type: docType,
        partner_id: contract.partner_id ? String(contract.partner_id) : '',
        customer_name: contract.agency || '',
        customer_contact: contract.contact_name || '',
        customer_phone: contract.contact_phone || '',
        contract_id: String(contract.id),
        installment_id: installment?.id ? String(installment.id) : '',
        reference_no: contract.contract_no || '',
        subject: contract.title || `งานตามสัญญาเลขที่ ${contract.contract_no}`,
        vat_mode: 'exclusive',
        vat_rate: 7,
        items: [
          {
            item_name: itemTitle,
            description: contract.title || '',
            qty: '1',
            unit: installment ? 'งวด' : 'งาน',
            unit_price: String(exVat),
            discount_amount: '0',
            cost_unit: '0',
            is_vat_exempt: false
          }
        ]
      });
      const targetPage =
        docType === 'QT'
          ? 'sale_quotations'
          : docType === 'TX'
          ? 'sale_invoices'
          : docType === 'RC'
          ? 'sale_receipts'
          : 'sale_billing';
      navigateToPage(targetPage);
    },
    [navigateToPage]
  );

  useEffect(() => {
    if (!user) return;
    const refreshSettings = (force = false) => {
      const settingsFetcher = activeWorkspace === 'sale' ? fetchSaleSettings : fetchCentralSettings;
      settingsFetcher({ force })
        .then((s) => {
          if (s) {
            setCompanyInfo((prev) => ({ ...prev, ...s }));
            if (s.app_language) syncServerAppLang(s.app_language);
          }
        })
        .catch(() => {});
    };
    const refreshCentralCounts = (force = false) => {
      if (typeof document !== 'undefined') {
        document.body.dataset.ppitWorkspace = activeWorkspace || '';
      }
      if (hasPerm(user, 'page_partners')) {
        const partnerFetcher = activeWorkspace === 'sale' ? fetchSalePartners : fetchCentralPartners;
        partnerFetcher({ activeOnly: true, force })
          .then((list) => setCentralCounts((prev) => ({ ...prev, partners: list.length })))
          .catch(() => {});
        fetchSalePartners({ activeOnly: true, force })
          .then((list) => setCentralCounts((prev) => ({ ...prev, salePartners: list.length })))
          .catch(() => {});
      }
      if (hasPerm(user, 'page_employees')) {
        const empFetcher = activeWorkspace === 'sale' ? fetchSaleEmployees : fetchCentralEmployees;
        empFetcher({ activeOnly: true, force })
          .then((list) => setCentralCounts((prev) => ({ ...prev, employees: list.length })))
          .catch(() => {});
      }
      if (hasPerm(user, 'page_products')) {
        fetchCentralProducts({ activeOnly: true, force })
          .then((list) => setCentralCounts((prev) => ({ ...prev, products: list.length })))
          .catch(() => {});
      }
    };
    const refreshApprovalsCount = () => {
      apiRequest('/api/approvals/unified')
        .then((res) => setPendingApprovalCount(res.counts?.total ?? 0))
        .catch(() => {});
    };
    apiRequest('/api/alerts')
      .then((res) => setAlertCount((res.alerts || []).length))
      .catch(() => {});
    refreshApprovalsCount();
    refreshSettings(false);
    refreshCentralCounts(false);
    const unsubSettings = subscribeCentralUpdate(['SETTINGS', 'SALE_SETTINGS'], () => refreshSettings(true));
    const unsubMaster = subscribeCentralUpdate(['PARTNERS', 'SALE_PARTNERS', 'EMPLOYEES', 'SALE_EMPLOYEES', 'PRODUCTS'], () => refreshCentralCounts(true));
    const unsubSaleDocs = subscribeCentralUpdate('SALE_DOCS', refreshApprovalsCount);
    return () => {
      unsubSettings();
      unsubMaster();
      unsubSaleDocs();
    };
  }, [user, page, activeWorkspace]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!user) return;
    const reqPerm = PAGE_PERMISSION_MAP[page];
    if (reqPerm && !hasPerm(user, reqPerm) && page !== 'egp_feed' && page !== 'egp_reports') {
      const fallbackOrder = [
        'dashboard',
        'contracts',
        'outgoing',
        'incoming',
        'partners',
        'alerts',
        'reports',
        'approvals',
        'sale_dashboard',
        'sale_quotations',
        'sale_billing',
        'sale_invoices',
        'sale_receipts',
        'sale_adjustments',
        'employees',
        'products',
        'settings',
        ...Object.keys(PAGE_PERMISSION_MAP)
      ];
      const allowedPage = fallbackOrder.find((id) => {
        const mode = getWorkspaceMode(id);
        if (entryMode && mode !== entryMode) return false;
        const key = mode === 'docs' ? 'workspace_doc' : `workspace_${mode}`;
        return hasPerm(user, key) && (!PAGE_PERMISSION_MAP[id] || hasPerm(user, PAGE_PERMISSION_MAP[id]));
      });
      if (allowedPage && allowedPage !== page) {
        setPage(allowedPage);
      }
    }
  }, [user, page, entryMode]);

  async function handleLogout() {
    if (usesHubSession()) {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
        setToken('');
        window.location.replace(hubHref('/login'));
      } catch (error) {
        notify(error.message, 'error');
      }
      return;
    }
    setToken('');
    setUser(null);
    setActiveWorkspace(entryMode || 'docs');
    setPage(defaultPage);
  }

  function handleOpenContractFromAlert(contractId) {
    setEditContractId(contractId);
    setPage('contracts');
  }

  function handleDraftGuaranteeReturn(contract) {
    if (!contract) return;
    const gType = contract.guarantee_type && contract.guarantee_type !== 'ไม่มี' ? contract.guarantee_type : 'หลักประกันสัญญา';
    const amountLine =
      Number(contract.guarantee_amount) > 0
        ? ` จำนวนเงิน ${formatCurrency(contract.guarantee_amount)} บาท`
        : '';
    const bookNoLine = contract.guarantee_book_no ? ` เล่มที่ ${contract.guarantee_book_no}` : '';
    const refNoLine = contract.guarantee_no ? ` เลขที่ ${contract.guarantee_no}` : '';
    const bankLine = contract.guarantee_bank ? ` (${contract.guarantee_bank})` : '';
    const warrantyDateText = contract.warranty_end_date ? formatThaiDate(contract.warranty_end_date) : 'ครบกำหนดตามสัญญา';

    const orgFullName = companyInfo.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const orgShort = orgFullName.includes('บริษัท') ? 'บริษัทฯ' : 'ห้างฯ';

    const bodyText = `ตามที่${orgFullName} ได้เข้าทำสัญญา${contract.contract_type || ''} กับ ${contract.agency} ตามสัญญาเลขที่ ${contract.contract_no} และได้วางหลักประกันสัญญาเป็น${gType}${amountLine}${bookNoLine}${refNoLine}${bankLine} ไว้กับทางหน่วยงาน นั้น

บัดนี้ สัญญาดังกล่าวได้ครบกำหนดระยะเวลารับประกันความชำรุดบกพร่องแล้ว เมื่อวันที่ ${warrantyDateText} และ${orgShort} ได้ปฏิบัติตามเงื่อนไขแห่งสัญญาครบถ้วนเรียบร้อยแล้ว

จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติคืนหลักประกันสัญญาดังกล่าวให้แก่${orgShort} จักเป็นพระคุณยิ่ง`;

    setPendingOutgoingDraft({
      source: 'guarantee_return',
      contract_no: contract.contract_no,
      preferred_code: 'WR',
      subject: `ขอคืนหลักประกันสัญญา (${gType}) สัญญาเลขที่ ${contract.contract_no}`,
      recipient: `ผู้อำนวยการ / หัวหน้าหน่วยงาน ${contract.agency}`,
      reference_contract_id: String(contract.id),
      partner_id: contract.partner_id ? String(contract.partner_id) : '',
      attachments_text: `1. สำเนาสัญญาเลขที่ ${contract.contract_no} จำนวน 1 ชุด\n2. สำเนาหลักฐานการวางหลักประกันสัญญา (${gType}) จำนวน 1 ชุด`,
      body_content: bodyText,
      status: 'ร่าง',
      mark_guarantee_requested: true,
      notes: `สร้างอัตโนมัติจากสัญญาเลขที่ ${contract.contract_no} (ครบกำหนดรับประกัน ${warrantyDateText})`
    });
    setPage('outgoing');
  }

  function handleReplyIncoming(inc) {
    if (!inc) return;
    const refText = inc.sender_doc_no
      ? `หนังสือ ${inc.sender_org} ที่ ${inc.sender_doc_no} ลงวันที่ ${formatThaiDate(inc.doc_date)} (เลขที่รับ ${inc.doc_number})`
      : `หนังสือรับเลขที่ ${inc.doc_number} ลงวันที่ ${formatThaiDate(inc.received_date)}`;

    setPendingOutgoingDraft({
      source: 'reply_incoming',
      preferred_code: 'OF',
      subject: `ตอบกลับ: ${inc.subject}`,
      recipient: `ผู้อำนวยการ / หัวหน้าหน่วยงาน ${inc.sender_org}`,
      reference_contract_id: inc.reference_contract_id ? String(inc.reference_contract_id) : '',
      reference_incoming_id: String(inc.id),
      partner_id: inc.partner_id ? String(inc.partner_id) : '',
      body_content: `อ้างถึง ${refText}\n\nตามที่ท่านได้แจ้งเรื่อง "${inc.subject}" มายังห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที นั้น\n\nในการนี้ ห้างฯ ขอแจ้งผลการดำเนินการดังนี้`,
      status: 'ร่าง',
      notes: `ตอบกลับหนังสือรับ ${inc.doc_number}`
    });
    setPage('outgoing');
  }

  if (window.location.pathname === '/verify') {
    return (
      <Suspense fallback={<PageLoader />}>
        <VerifyPage
          onBackToApp={() => {
            window.history.pushState({}, '', '/');
            window.location.reload();
          }}
        />
      </Suspense>
    );
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] text-slate-500 text-sm">
        กำลังตรวจสอบสิทธิ์การใช้งาน...
      </div>
    );
  }

  if (!user) {
    if (usesHubSession()) {
      const nextKey = entryMode === 'docs' ? 'doc' : entryMode === 'sale' || entryMode === 'egp' ? entryMode : '';
      return (
        <main className="min-h-dvh flex items-center justify-center bg-[#f8fafc] p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-6 text-center space-y-4">
            <div className="mx-auto grid size-12 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              {workspaceDenied ? <AlertTriangle className="size-6" aria-hidden="true" /> : <Lock className="size-6" aria-hidden="true" />}
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {workspaceDenied ? 'บัญชีนี้ไม่มีสิทธิ์เข้าระบบนี้' : 'กรุณาเข้าสู่ระบบที่ PPIT-System'}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                {workspaceDenied
                  ? 'กรุณาติดต่อผู้ดูแลระบบเพื่อขอเปิดสิทธิ์เข้าใช้งานระบบงานนี้'
                  : 'เซสชันหมดอายุหรือยังไม่ได้ลงชื่อเข้าใช้ผ่านหน้าเข้าสู่ระบบกลาง'}
              </p>
            </div>
            <a
              className="btn-primary w-full justify-center"
              href={hubHref(workspaceDenied ? '/' : nextKey ? `/login?next=${nextKey}` : '/login')}
            >
              กลับไป PPIT-System
            </a>
          </div>
        </main>
      );
    }
    const isLandingPath =
      window.location.pathname === '/' || window.location.pathname === '/landing';
    if (!entryMode && isLandingPath && showLanding) {
      return <LandingPage onGoLogin={() => setShowLanding(false)} />;
    }
    return <LoginPage workspace={loginWorkspace} onLoginSuccess={setUser} />;
  }

  if (user.must_change_password) {
    const weakList = new Set(['admin1234', 'staff1234', '12345678', '123456789', 'password', '11111111', 'qwertyui']);
    const pwdRules = [
      { ok: forcePwd.new_password.length >= 8, label: 'อย่างน้อย 8 ตัวอักษร' },
      {
        ok: Boolean(forcePwd.new_password) && forcePwd.new_password !== forcePwd.current_password,
        label: 'ไม่ซ้ำรหัสผ่านเดิม'
      },
      {
        ok: forcePwd.new_password.length >= 8 && !weakList.has(forcePwd.new_password.toLowerCase()),
        label: 'ไม่ใช้รหัสผ่านที่คาดเดาง่าย'
      },
      {
        ok: Boolean(forcePwd.confirm_password) && forcePwd.new_password === forcePwd.confirm_password,
        label: 'ยืนยันรหัสผ่านตรงกัน'
      }
    ];
    const handleForceCaps = (e) => {
      if (typeof e.getModifierState === 'function') setForceCapsLock(e.getModifierState('CapsLock'));
    };

    const submitForcePwd = async (e) => {
      e.preventDefault();
      setForcePwdError('');
      if (forcePwd.new_password.length < 8) {
        return setForcePwdError('รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร');
      }
      if (forcePwd.new_password !== forcePwd.confirm_password) {
        return setForcePwdError('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
      }
      setForcePwdSaving(true);
      try {
        await apiRequest('/api/auth/change-password', {
          method: 'POST',
          body: { current_password: forcePwd.current_password, new_password: forcePwd.new_password }
        });
        setUser((prev) => ({ ...prev, must_change_password: false }));
        setForcePwd({ current_password: '', new_password: '', confirm_password: '' });
        notify('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว ยินดีต้อนรับเข้าสู่ระบบ');
      } catch (err) {
        setForcePwdError(err.message);
      } finally {
        setForcePwdSaving(false);
      }
    };

    return (
      <div className="relative min-h-dvh w-full max-w-[1920px] mx-auto flex items-center justify-center bg-gradient-to-br from-[#0b132b] via-[#132043] to-[#1d2d50] p-4">
        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
          className="absolute right-4 top-4 inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20 cursor-pointer"
        >
          {darkMode ? <Sun className="size-4 text-amber-300" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
        </button>
        <div className="bg-white rounded-3xl shadow-2xl modal-panel-hd-sm p-6 sm:p-7 border border-slate-200 animate-modal-in">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900">กรุณาตั้งรหัสผ่านใหม่ก่อนใช้งาน</h2>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                เพื่อความปลอดภัย บัญชี <strong>{user.username}</strong> ต้องเปลี่ยนจากรหัสผ่านเริ่มต้น
              </p>
            </div>
            {forceCapsLock && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                Caps Lock
              </span>
            )}
          </div>
          {forcePwdError && (
            <div role="alert" className="mb-3.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {forcePwdError}
            </div>
          )}
          <form onSubmit={submitForcePwd} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่านเดิม</label>
              <div className="relative">
                <input
                  type={showForcePwd.current ? 'text' : 'password'}
                  value={forcePwd.current_password}
                  onChange={(e) => setForcePwd({ ...forcePwd, current_password: e.target.value })}
                  onKeyDown={handleForceCaps}
                  onKeyUp={handleForceCaps}
                  className="w-full px-3.5 pr-10 py-2 text-sm rounded-xl border border-slate-300"
                  required
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowForcePwd((p) => ({ ...p, current: !p.current }))}
                  aria-label={showForcePwd.current ? 'ซ่อนรหัสผ่านเดิม' : 'แสดงรหัสผ่านเดิม'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showForcePwd.current ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</label>
              <div className="relative">
                <input
                  type={showForcePwd.next ? 'text' : 'password'}
                  value={forcePwd.new_password}
                  onChange={(e) => setForcePwd({ ...forcePwd, new_password: e.target.value })}
                  onKeyDown={handleForceCaps}
                  onKeyUp={handleForceCaps}
                  className="w-full px-3.5 pr-10 py-2 text-sm rounded-xl border border-slate-300"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowForcePwd((p) => ({ ...p, next: !p.next }))}
                  aria-label={showForcePwd.next ? 'ซ่อนรหัสผ่านใหม่' : 'แสดงรหัสผ่านใหม่'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showForcePwd.next ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ยืนยันรหัสผ่านใหม่</label>
              <div className="relative">
                <input
                  type={showForcePwd.confirm ? 'text' : 'password'}
                  value={forcePwd.confirm_password}
                  onChange={(e) => setForcePwd({ ...forcePwd, confirm_password: e.target.value })}
                  onKeyDown={handleForceCaps}
                  onKeyUp={handleForceCaps}
                  className="w-full px-3.5 pr-10 py-2 text-sm rounded-xl border border-slate-300"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowForcePwd((p) => ({ ...p, confirm: !p.confirm }))}
                  aria-label={showForcePwd.confirm ? 'ซ่อนยืนยันรหัสผ่านใหม่' : 'แสดงยืนยันรหัสผ่านใหม่'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showForcePwd.confirm ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px]">
              {pwdRules.map((rule) => (
                <div
                  key={rule.label}
                  className={`flex items-center gap-1.5 ${rule.ok ? 'text-emerald-700 dark:text-emerald-300 font-medium' : 'text-slate-500'}`}
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${rule.ok ? 'text-emerald-600' : 'text-slate-300'}`} aria-hidden="true" />
                  <span>{rule.label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ออกจากระบบ
              </button>
              <button
                type="submit"
                disabled={forcePwdSaving}
                className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                {forcePwdSaving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (page === 'access_admin') {
    return (
      <main className="min-h-screen bg-[#f8fafc] p-4 sm:p-6">
        <div className="mx-auto max-w-7xl">
          <header className="mb-4 flex items-center justify-between gap-3">
            <strong className="text-lg text-slate-900">PPIT-System</strong>
            <button type="button" className="btn-secondary" onClick={handleLogout}>
              ออกจากระบบ
            </button>
          </header>
          {user.role === 'admin' ? (
            <Suspense fallback={<PageLoader />}>
              <UsersSettingsPage currentUser={user} notify={notify} initialSection="accounts"
                onUserUpdated={(updated) => setUser((previous) => ({ ...previous, ...updated }))} />
            </Suspense>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5" role="alert">
              หน้านี้สำหรับผู้บริหารหรือผู้ดูแลระบบ
            </div>
          )}
          {toast && <p className="mt-3 rounded-xl bg-white p-3 text-sm" role="status">{toast.message}</p>}
        </div>
      </main>
    );
  }

  const workspaceMode = activeWorkspace;
  const workspaceKey = workspaceMode === 'docs' ? 'workspace_doc' : `workspace_${workspaceMode}`;
  if (['docs', 'sale', 'egp'].includes(workspaceMode) && !hasPerm(user, workspaceKey) && page !== 'settings') {
    return (
      <main className="min-h-dvh flex items-center justify-center bg-[#f8fafc] p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-6 text-center space-y-4">
          <div className="mx-auto grid size-12 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">บัญชีนี้ไม่มีสิทธิ์เข้าระบบนี้</h1>
            <p className="mt-1 text-xs text-slate-500">เลือกเปิดระบบอื่นที่บัญชีของคุณมีสิทธิ์ หรือติดต่อผู้ดูแลระบบ</p>
          </div>
          <nav aria-label="ระบบที่เข้าได้" className="flex flex-wrap justify-center gap-2">
            {hasPerm(user, 'workspace_sale') && <a className="btn-secondary" href={workspaceHref('sale')}>PPIT Sale</a>}
            {hasPerm(user, 'workspace_egp') && <a className="btn-secondary" href={workspaceHref('egp')}>PPIT e-GP</a>}
            {hasPerm(user, 'workspace_doc') && <a className="btn-secondary" href={workspaceHref('docs')}>PPIT Doc</a>}
            <button type="button" className="btn-secondary" onClick={handleLogout}>ออกจากระบบ</button>
          </nav>
        </div>
      </main>
    );
  }

  const docsNavGroups = [
    {
      key: 'docs_main',
      label: 'หน้าหลัก & รายงาน',
      icon: LayoutDashboard,
      items: [
        { id: 'dashboard', label: 'ภาพรวม (Dashboard)', icon: LayoutDashboard },
        { id: 'reports', label: 'รายงาน (Reports)', icon: BarChart3 }
      ]
    },
    {
      key: 'docs_ops',
      label: 'บริหารเอกสารและสัญญา',
      icon: FileSignature,
      items: [
        { id: 'incoming', label: 'ทะเบียนหนังสือรับ', icon: FileInput },
        { id: 'outgoing', label: 'ทะเบียนหนังสือออก', icon: FileOutput },
        { id: 'approvals', label: 'อนุมัติออนไลน์ (Mobile)', icon: ShieldCheck, badge: pendingApprovalCount },
        { id: 'contracts', label: 'ทะเบียนสัญญาและหลักประกัน', icon: FileSignature },
        { id: 'partners', label: 'คู่ค้า & ลูกค้า (รัฐ/เอกชน)', icon: Building2, count: centralCounts.partners },
        { id: 'alerts', label: 'ศูนย์แจ้งเตือน', icon: BellRing, badge: alertCount }
      ]
    }
  ];

  const egpNavGroups = [
    {
      key: 'egp_main',
      label: 'จัดซื้อจัดจ้างภาครัฐ (e-GP)',
      icon: Rss,
      items: [
        { id: 'egp_feed', label: 'ติดตามประกาศจัดซื้อจัดจ้างภาครัฐ (e-GP)', icon: Rss },
        { id: 'egp_reports', label: 'รายงานวิเคราะห์ e-GP', icon: BarChart3 }
      ]
    }
  ];

  const saleNavGroups = [
    {
      key: 'sale_overview',
      label: '1. ภาพรวม & รายงาน',
      icon: TrendingUp,
      items: [
        { id: 'sale_dashboard', label: 'ภาพรวมธุรกิจ (Dashboard)', icon: TrendingUp },
        { id: 'sale_ar_ap_report', label: 'รายงานลูกหนี้ & เจ้าหนี้ (Aging)', icon: BarChart3 },
        { id: 'sale_project_costing', label: 'กำไรขาดทุนรายสัญญา', icon: FileSignature },
        { id: 'sale_commissions', label: 'ค่าคอมมิชชั่น & Incentive', icon: Coins },
        { id: 'sale_retention_schedule', label: 'แผน MILESTONE & RETENTION', icon: CalendarClock },
        { id: 'approvals', label: 'อนุมัติเอกสาร (Approvals)', icon: ShieldCheck, badge: pendingApprovalCount }
      ]
    },
    {
      key: 'sale_pos',
      label: '2. ขายหน้าร้าน (POS)',
      icon: Receipt,
      items: [
        { id: 'sale_quick_pos', label: 'ขายสดหน้าร้าน (Quick POS)', icon: Receipt }
      ]
    },
    {
      key: 'sale_ar',
      label: '3. งานขาย & โครงการ [AR]',
      icon: FileText,
      items: [
        { id: 'sale_quotations', label: 'ใบเสนอราคา & BOQ (QT)', icon: FileText },
        { id: 'sale_orders', label: 'สัญญาจ้าง / ใบสั่งขาย (SO)', icon: ShieldCheck },
        { id: 'sale_iv', label: 'ใบแจ้งหนี้ (IV)', icon: FileSpreadsheet },
        { id: 'sale_billing', label: 'ใบวางบิล (BL)', icon: FileSpreadsheet },
        { id: 'sale_invoices', label: 'ใบกำกับภาษี (TX)', icon: Receipt },
        { id: 'sale_receipts', label: 'ใบเสร็จรับเงิน (RC)', icon: FileCheck2 },
        { id: 'sale_cn', label: 'ใบลดหนี้ (CN)', icon: ArrowRightLeft },
        { id: 'sale_dn', label: 'ใบเพิ่มหนี้ (DN)', icon: ArrowRightLeft },
        { id: 'sale_sales_return', label: 'รับคืนสินค้าเข้าคลัง (Return)', icon: RotateCcw },
        { id: 'sale_rma', label: 'ทะเบียนเคลม & ซ่อม (RMA)', icon: Wrench }
      ]
    },
    {
      key: 'sale_procure',
      label: '4. จัดซื้อ & จ้างเหมา [PO]',
      icon: ShoppingCart,
      items: [
        { id: 'sale_pr', label: 'ใบขอซื้อ / ขอจ้าง (PR)', icon: ClipboardList },
        { id: 'sale_po', label: 'ใบสั่งซื้อ (PO)', icon: ShoppingCart },
        { id: 'sale_wo', label: 'ใบสั่งจ้างเหมา (WO)', icon: Briefcase }
      ]
    },
    {
      key: 'sale_inventory_group',
      label: '5. ส่งมอบ & คลังสินค้า [Delivery & Stock]',
      icon: Boxes,
      items: [
        { id: 'sale_deliveries', label: 'ใบส่งของ / ส่งมอบงาน (DO)', icon: Package },
        { id: 'sale_gr', label: 'รับเข้า / ตรวจรับงาน (GR)', icon: FileCheck2 },
        { id: 'sale_inventory', label: 'คลังสินค้า & สต็อกคงเหลือ', icon: Boxes },
        { id: 'sale_warehouses', label: 'โอนย้ายคลัง & สต็อกสาขา', icon: ArrowRightLeft },
        { id: 'sale_iss', label: 'เบิกวัสดุ / โอนเข้าโครงการ (ISS)', icon: Package },
        { id: 'sale_stock_take', label: 'ตรวจนับสต็อกประจำงวด (Stock Take)', icon: ClipboardList }
      ]
    },
    {
      key: 'sale_ap',
      label: '6. ค่าใช้จ่าย & การเงิน [AP]',
      icon: Landmark,
      items: [
        { id: 'sale_purchases', label: 'บิลซื้อ / ค่าใช้จ่าย (EXP/AP)', icon: FileInput },
        { id: 'sale_pv', label: 'ใบสำคัญจ่าย (PV)', icon: FileOutput },
        { id: 'sale_finance', label: 'บัญชีธนาคาร & กระทบยอด', icon: Landmark },
        { id: 'sale_pdc', label: 'ทะเบียนเช็ครับ / เช็คจ่าย (PDC)', icon: Wallet },
        { id: 'sale_petty_cash', label: 'เงินสดย่อย (Petty Cash)', icon: Wallet },
        { id: 'sale_cash_advance', label: 'เงินทดรองจ่าย (Cash Advance)', icon: Coins }
      ]
    },
    {
      key: 'sale_acc',
      label: '7. บัญชี & งบการเงิน [GL]',
      icon: BookOpen,
      items: [
        { id: 'sale_coa', label: 'ผังบัญชี (Chart of Accounts)', icon: ClipboardList },
        { id: 'sale_opening_balances', label: 'ตั้งยอดยกมาต้นปี', icon: FileInput },
        { id: 'sale_accounting', label: 'สมุดรายวัน 5 เล่ม (JV/UV/SV/PV/RV)', icon: BookOpen },
        { id: 'sale_gl', label: 'บัญชีแยกประเภท (GL)', icon: FileText },
        { id: 'sale_assets', label: 'ทะเบียนสินทรัพย์ถาวร & ค่าเสื่อม', icon: Building2 },
        { id: 'sale_tb', label: 'งบทดลอง (Trial Balance)', icon: Scale },
        { id: 'sale_statements', label: 'งบการเงิน (P&L / BS)', icon: BarChart3 },
        { id: 'sale_year_end', label: 'ปิดบัญชีสิ้นปี (Year-End)', icon: ShieldCheck }
      ]
    },
    {
      key: 'sale_tax_group',
      label: '8. ภาษี & ยื่นสรรพากร [Tax]',
      icon: FileSpreadsheet,
      items: [
        { id: 'sale_tax', label: 'ภาษีมูลค่าเพิ่ม (ภ.พ.30)', icon: Receipt },
        { id: 'sale_wht50', label: 'หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)', icon: Receipt },
        { id: 'sale_tax_rd', label: 'หัก ณ ที่จ่าย & ยื่นสรรพากร (RD Prep)', icon: FileSpreadsheet }
      ]
    },
    {
      key: 'sale_master',
      label: '9. ข้อมูลหลัก PPIT Sale',
      icon: Settings,
      items: [
        { id: 'partners', label: 'ฐานข้อมูลคู่ค้าและลูกค้า', icon: Building2, count: centralCounts.salePartners },
        { id: 'products', label: 'สินค้า บริการ และชุด BOQ', icon: Package, count: centralCounts.products },
        { id: 'employees', label: 'พนักงานและผู้มีอำนาจลงนาม', icon: UserSquare2, count: centralCounts.employees },
        { id: 'sale_branches', label: 'สาขา & คลังสินค้า', icon: Building2 }
      ]
    },
    {
      key: 'sale_settings',
      label: '10. การตั้งค่าระบบ PPIT Sale',
      icon: Settings,
      items: [
        { id: 'sale_print_center', label: 'ศูนย์เอกสารและรายงาน', icon: ClipboardList },
        { id: 'sale_settings_company', label: 'ข้อมูลบริษัทที่ใช้งานระบบ', icon: Building2 },
        ...(user?.role === 'admin' ? [{ id: 'sale_settings_sequences', label: 'เลขรันเอกสาร Sale', icon: Hash }] : []),
        { id: 'sale_settings_bank', label: 'บัญชีรับเงิน & เงื่อนไขขาย', icon: Landmark },
        ...(user?.role === 'admin' ? [{ id: 'sale_settings_ai', label: 'ตั้งค่า Local AI (DGX)', icon: Cpu }] : []),
        ...(user?.role === 'admin' ? [{ id: 'sale_settings_menus', label: 'เปิด-ปิดหัวข้อเมนู Sale', icon: SlidersHorizontal }] : []),
        ...(user?.role === 'admin' ? [{ id: 'sale_flowaccount_import', label: 'นำเข้าข้อมูลจาก FlowAccount', icon: FileSpreadsheet }] : []),
        ...(user?.role === 'admin' ? [{ id: 'sale_settings_reset', label: 'ล้างข้อมูลระบบ Sale', icon: Trash2 }] : [])
      ]
    },
    {
      key: 'sale_periodic',
      label: '11. รายงานประจำ',
      icon: CalendarClock,
      items: [
        { id: 'sale_periodic_daily', label: 'รายงานประจำวัน', icon: CalendarClock },
        { id: 'sale_periodic_weekly', label: 'รายงานประจำสัปดาห์', icon: CalendarClock },
        { id: 'sale_periodic_monthly', label: 'รายงานประจำเดือน', icon: CalendarClock },
        { id: 'sale_periodic_yearly', label: 'รายงานประจำปี', icon: CalendarClock }
      ]
    }
  ];

  const filterGroups = (groups) =>
    groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => !PAGE_PERMISSION_MAP[item.id] || hasPerm(user, PAGE_PERMISSION_MAP[item.id]))
      }))
      .filter((g) => g.items.length > 0);

  const saleMenuVisibility = parseSaleMenuVisibility(companyInfo.sale_menu_visibility);
  const filteredDocsGroups = filterGroups(docsNavGroups);
  const filteredSaleGroups = filterGroups(
    saleNavGroups
      .filter((g) => g.key === 'sale_settings' || !saleMenuVisibility.disabledGroups.includes(g.key))
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => item.id === 'sale_settings_menus' || !saleMenuVisibility.disabledItems.includes(item.id))
      }))
  );
  const filteredEgpGroups = filterGroups(egpNavGroups);

  const commandPaletteItems = [
    ...filteredSaleGroups.flatMap((g) =>
      g.items.map((it) => ({ id: it.id, label: it.label, group: g.label, workspace: 'sale' }))
    ),
    ...filteredDocsGroups.flatMap((g) =>
      g.items.map((it) => ({ id: it.id, label: it.label, group: `PPIT Doc · ${g.label}`, workspace: 'docs' }))
    ),
    ...filteredEgpGroups.flatMap((g) =>
      g.items.map((it) => ({ id: it.id, label: it.label, group: `PPIT e-GP · ${g.label}`, workspace: 'egp' }))
    )
  ];

  const navGroups =
    workspaceMode === 'central'
      ? filteredSaleGroups
      : workspaceMode === 'sale'
      ? filteredSaleGroups
      : workspaceMode === 'egp'
      ? filteredEgpGroups
      : filteredDocsGroups;

  const topWorkspaceTabs = [
    {
      mode: 'docs',
      label: 'PPIT Doc',
      title: 'ระบบเอกสารและสัญญา (PPIT Doc)',
      icon: FileStack,
      activeClass: 'bg-indigo-600 text-white shadow-2xs',
      accentText: 'text-indigo-700',
      activeItemBg: 'bg-indigo-50 text-indigo-700 font-semibold',
      groups: filteredDocsGroups,
      wide: false
    },
    ...(hasPerm(user, 'workspace_sale')
      ? [
          {
            mode: 'sale',
            label: 'PPIT Sale',
            title: 'ระบบงานขาย เสนอราคา วางบิล ใบกำกับภาษี (PPIT Sale)',
            icon: TrendingUp,
            activeClass: 'bg-emerald-600 text-white shadow-2xs',
            accentText: 'text-emerald-700',
            activeItemBg: 'bg-emerald-50 text-emerald-700 font-semibold',
            groups: filteredSaleGroups,
            wide: true
          }
        ]
      : []),
    ...(hasPerm(user, 'workspace_egp')
      ? [
          {
            mode: 'egp',
            label: 'PPIT e-GP',
            title: 'ติดตามประกาศจัดซื้อจัดจ้างภาครัฐ (PPIT e-GP)',
            icon: Rss,
            activeClass: 'bg-orange-600 text-white shadow-2xs',
            accentText: 'text-orange-700',
            activeItemBg: 'bg-orange-50 text-orange-700 font-semibold',
            groups: filteredEgpGroups,
            wide: false
          }
        ]
      : [])
  ];

  const mobileQuickTabs =
    workspaceMode === 'central'
      ? [
          { id: '__switch_docs__', label: 'เอกสาร', icon: ArrowLeft, action: () => switchWorkspace('docs') }
        ].filter((tab) => tab.action || !PAGE_PERMISSION_MAP[tab.id] || hasPerm(user, PAGE_PERMISSION_MAP[tab.id]))
      : workspaceMode === 'egp'
      ? [
          { id: '__switch_docs__', label: 'PPIT Doc', icon: FileStack, action: () => switchWorkspace('docs') },
          { id: 'egp_feed', label: 'ประกาศ e-GP', icon: Rss }
        ].filter((tab) => tab.action || !PAGE_PERMISSION_MAP[tab.id] || hasPerm(user, PAGE_PERMISSION_MAP[tab.id]))
      : workspaceMode === 'sale'
      ? [
          { id: 'sale_dashboard', label: 'ภาพรวมขาย', icon: TrendingUp },
          { id: 'sale_quotations', label: 'เสนอราคา', icon: FileText },
          { id: 'sale_iv', label: 'แจ้งหนี้', icon: FileSpreadsheet },
          { id: 'sale_billing', label: 'วางบิล', icon: FileSpreadsheet },
          { id: '__switch_docs__', label: 'PPIT Doc', icon: FileStack, action: () => switchWorkspace('docs') }
        ].filter((tab) => tab.action || !PAGE_PERMISSION_MAP[tab.id] || hasPerm(user, PAGE_PERMISSION_MAP[tab.id]))
      : [
          ...[
            { id: 'dashboard', label: 'ภาพรวม', icon: LayoutDashboard },
            { id: 'contracts', label: 'สัญญา', icon: FileSignature },
            { id: 'outgoing', label: 'ออกเลข', icon: FileOutput }
          ].filter((tab) => !PAGE_PERMISSION_MAP[tab.id] || hasPerm(user, PAGE_PERMISSION_MAP[tab.id])),
          ...(hasPerm(user, 'workspace_sale')
            ? [{ id: '__switch_sale__', label: 'PPIT Sale', icon: TrendingUp, action: () => switchWorkspace('sale') }]
            : [])
        ];
  const currentMeta = PAGE_META[page] || PAGE_META.dashboard;
  const initials = (user.full_name || user.username || 'U').trim().slice(0, 2).toUpperCase();

  return (
    <div className="app-shell-hd">
      {/* Desktop Executive Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col shrink-0 bg-gradient-to-b from-[#0b132b] via-[#111c3a] to-[#0f172a] text-slate-100 border-r border-slate-800/80 transition-all duration-200 sticky top-0 z-40 h-dvh ${
          sidebarCollapsed ? 'w-20' : 'w-68'
        } print:hidden!`}
      >
        {/* Brand Header */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {companyInfo.company_logo ? (
              <div className="w-9 h-9 rounded-xl bg-white p-1 flex items-center justify-center shadow-md shadow-indigo-950/50 shrink-0 overflow-hidden">
                <img src={companyInfo.company_logo} alt="Logo" className="max-w-full max-h-full object-contain" />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-md shadow-indigo-950/50 shrink-0">
                <FileStack className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
            )}
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-tight text-white truncate">
                  {workspaceMode === 'sale'
                    ? 'PPIT Sale'
                    : workspaceMode === 'central'
                    ? 'PPIT Hub'
                    : workspaceMode === 'egp'
                    ? 'PPIT e-GP'
                    : 'PPIT Doc'}
                </div>
                <div className="text-[10px] text-sky-200/70 truncate">
                  {workspaceMode === 'sale'
                    ? 'Quotation, Billing & Tax'
                    : workspaceMode === 'central'
                    ? 'Central Master Data'
                    : workspaceMode === 'egp'
                    ? 'Government Procurement Tracker'
                    : 'Document & Contract Hub'}
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="ย่อเมนูด้านข้าง"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              title="ย่อเมนูด้านข้าง"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation Groups: Main Menu + Auto-Accordion Sub-menu Dropdown */}
        <nav
          aria-label="เมนูหลัก"
          className={`flex-1 px-2.5 py-2 space-y-1.5 ${
            sidebarCollapsed ? 'overflow-visible' : 'overflow-y-auto'
          }`}
        >
          {sidebarCollapsed && (
            <div className="flex justify-center mb-1">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="ขยายเมนูด้านข้าง"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                title="ขยายเมนูด้านข้าง"
              >
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {navGroups.map((group) => {
            const GroupIcon = group.icon;
            const isOpen = openGroupKey === group.key;
            const hasActive = group.items.some((it) => it.id === page);
            const groupBadge = group.items.reduce((sum, it) => sum + (it.badge || 0), 0);
            const groupAccent =
              workspaceMode === 'central'
                ? 'bg-violet-500/20 text-violet-100 border border-violet-400/30'
                : workspaceMode === 'egp'
                ? 'bg-orange-500/20 text-orange-100 border border-orange-400/30'
                : workspaceMode === 'sale'
                ? 'bg-emerald-500/20 text-emerald-100 border border-emerald-400/30'
                : 'bg-indigo-500/20 text-indigo-100 border border-indigo-400/30';

            if (sidebarCollapsed) {
              const flyoutOpen = collapsedFlyoutKey === group.key;
              return (
                <div
                  key={group.key}
                  className="relative flex justify-center"
                  onMouseEnter={() => openCollapsedFlyout(group.key)}
                  onMouseLeave={scheduleCloseCollapsedFlyout}
                >
                  <button
                    type="button"
                    onClick={() => setCollapsedFlyoutKey((prev) => (prev === group.key ? null : group.key))}
                    aria-expanded={flyoutOpen}
                    aria-label={tr(group.label, lang)}
                    title={tr(group.label, lang)}
                    className={`w-full py-2 rounded-xl flex items-center justify-center relative transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      hasActive || flyoutOpen
                        ? groupAccent
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <GroupIcon className="w-4.5 h-4.5" aria-hidden="true" />
                    {groupBadge > 0 && (
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-rose-500 absolute top-1.5 right-2 ring-2 ring-[#0f172a]"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {flyoutOpen && (
                    <div className="absolute left-full top-0 ml-2 w-56 rounded-2xl bg-[#111c3a] border border-white/15 shadow-2xl p-1.5 z-50 animate-modal-in">
                      <div className="px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-sky-200/80 border-b border-white/10 mb-1 flex items-center gap-1.5">
                        <GroupIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{tr(group.label, lang)}</span>
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = page === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setPage(item.id);
                                setCollapsedFlyoutKey(null);
                              }}
                              aria-current={active ? 'page' : undefined}
                              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                                active
                                  ? workspaceMode === 'central'
                                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                                    : workspaceMode === 'egp'
                                    ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white'
                                    : workspaceMode === 'sale'
                                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
                                    : 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
                                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{tr(item.label, lang)}</span>
                              </span>
                              {item.badge > 0 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white tabular-nums">
                                  {item.badge}
                                </span>
                              )}
                              {!item.badge && typeof item.count === 'number' && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-white/10 text-slate-300 tabular-nums">
                                  {item.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div key={group.key}>
                <button
                  type="button"
                  onClick={() => setOpenGroupKey((prev) => (prev === group.key ? null : group.key))}
                  aria-expanded={isOpen}
                  className={`w-full flex items-center justify-between px-2.5 min-h-9 py-1.5 rounded-xl text-[12px] font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    hasActive || isOpen
                      ? groupAccent
                      : 'text-slate-300 hover:bg-white/8 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <GroupIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tr(group.label, lang)}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {!isOpen && groupBadge > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white shadow-xs tabular-nums">
                        {groupBadge}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="ml-3.5 pl-2.5 border-l border-white/12 space-y-0.5 py-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = page === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setPage(item.id)}
                            tabIndex={isOpen ? 0 : -1}
                            aria-current={active ? 'page' : undefined}
                            className={`w-full flex items-center justify-between px-2.5 min-h-8 py-1 rounded-xl text-[12px] font-medium transition-all cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                              active
                                ? workspaceMode === 'central'
                                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-indigo-950/40'
                                  : workspaceMode === 'egp'
                                  ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-950/40'
                                  : workspaceMode === 'sale'
                                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-950/40'
                                  : 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-950/40'
                                : 'text-slate-300 hover:bg-white/8 hover:text-white'
                            }`}
                          >
                            {active && (
                              <span
                                className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-sky-300"
                                aria-hidden="true"
                              />
                            )}
                            <span className="flex items-center gap-2 min-w-0">
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{tr(item.label, lang)}</span>
                            </span>
                            {item.badge > 0 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white shadow-xs tabular-nums">
                                {item.badge}
                              </span>
                            )}
                            {!item.badge && typeof item.count === 'number' && (
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full tabular-nums ${
                                  active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                                }`}
                              >
                                {item.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

        </nav>

        {/* User Profile Footer + Bottom-Left Master Data & Settings Gear Menu (Group 6) */}
        <div className="p-2.5 border-t border-white/10 shrink-0 relative">
          {gearMenuOpen && (
            <div className="absolute bottom-full left-2.5 right-2.5 mb-1.5 rounded-2xl bg-[#111c3a] border border-white/15 shadow-2xl p-1.5 z-50 text-xs space-y-0.5 animate-modal-in">
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                6. ข้อมูลหลัก & ตั้งค่า
              </div>
            </div>
          )}

          <div
            className={`flex items-center ${
              sidebarCollapsed ? 'flex-col gap-2' : 'justify-between gap-1.5'
            } bg-white/6 border border-white/10 rounded-xl p-2`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500/80 to-sky-500/80 flex items-center justify-center text-xs font-bold text-white shrink-0">
                {initials}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{getRoleLabel(user.role)}</div>
                </div>
              )}
            </div>
            <div className={`flex items-center gap-1 shrink-0 ${sidebarCollapsed ? 'flex-col' : ''}`}>
              <button
                type="button"
                onClick={() => setGearMenuOpen((o) => !o)}
                aria-label="ข้อมูลหลักและการตั้งค่าระบบ"
                title="6. ข้อมูลหลัก & ตั้งค่าระบบ (Contacts / สินค้า BOQ / Running / RBAC)"
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  gearMenuOpen
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="ออกจากระบบ"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                title="ออกจากระบบ"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            className={`mt-2 px-1 text-[10px] text-slate-400/80 ${
              sidebarCollapsed ? 'text-center' : 'flex items-center justify-between gap-1'
            }`}
            title={`${APP_VERSION} · ${APP_COPYRIGHT}`}
          >
            {sidebarCollapsed ? (
              <span>{APP_VERSION}</span>
            ) : (
              <>
                <span className="font-medium text-slate-300/80">{APP_VERSION}</span>
                <span className="truncate">{tr(APP_COPYRIGHT, lang)}</span>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 md:h-dvh md:overflow-hidden">
        {/* Sticky Top Enterprise Header Bar */}
        <header className="sticky top-0 z-30 min-h-14 pt-[env(safe-area-inset-top,0px)] shrink-0 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3 sm:gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="เปิดเมนูนำทาง"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                <span className="hidden sm:inline truncate max-w-[140px] sm:max-w-xs">{companyName}</span>
                {workspaceMode === 'sale' && (
                  <>
                    <ChevronRight className="hidden sm:block w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px] shrink-0">
                      PPIT Sale
                    </span>
                  </>
                )}
                {workspaceMode === 'egp' && (
                  <>
                    <ChevronRight className="hidden sm:block w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="px-1.5 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-semibold text-[10px] shrink-0">
                      PPIT e-GP
                    </span>
                  </>
                )}
                <ChevronRight className="hidden sm:block w-3 h-3 shrink-0" aria-hidden="true" />
                <span
                  className={`${
                    workspaceMode === 'central'
                      ? 'text-violet-700'
                      : workspaceMode === 'sale'
                      ? 'text-emerald-700'
                      : workspaceMode === 'egp'
                      ? 'text-orange-700'
                      : 'text-indigo-600'
                  } font-semibold truncate`}
                >
                  {tr(currentMeta.title, lang)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block truncate">{currentMeta.subtitle}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              title="ค้นหาเมนูรวดเร็ว (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 hover:text-indigo-700 hover:bg-white transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ค้นหาเมนู</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-white border border-slate-200 rounded text-slate-500">Ctrl+K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="ค้นหาเมนู (Ctrl+K)"
              className="sm:hidden min-h-10 min-w-10 inline-flex items-center justify-center p-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 hover:text-indigo-700 cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'สลับเป็นโหมดสว่าง (Light Mode)' : 'สลับเป็นโหมดมืดถนอมสายตา (Dark Mode)'}
              aria-label={darkMode ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
              className="min-h-10 min-w-10 sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 hover:text-indigo-700 hover:bg-white transition cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-500" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-bold" role="group" aria-label="เปลี่ยนภาษา / Language">
              <button
                type="button"
                onClick={() => setAppLang('th')}
                className={`min-h-9 sm:min-h-0 px-2 py-1 rounded-lg transition cursor-pointer ${
                  lang === 'th' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                TH
              </button>
              <button
                type="button"
                onClick={() => setAppLang('en')}
                className={`min-h-9 sm:min-h-0 px-2 py-1 rounded-lg transition cursor-pointer ${
                  lang === 'en' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                EN
              </button>
            </div>

            <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/80 text-slate-600 text-xs font-medium">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              {getTodayLabel(lang)}
            </div>

            <div className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold">
              {topWorkspaceTabs.map((tab) => {
                const TabIcon = tab.icon;
                const isCurrentTab = workspaceMode === tab.mode;
                const isDropdownOpen = hoveredTopMenu === tab.mode && tab.groups.length > 0;
                return (
                  <div
                    key={tab.mode}
                    className="relative"
                    onMouseEnter={() => openTopMenu(tab.mode)}
                    onMouseLeave={scheduleCloseTopMenu}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        switchWorkspace(tab.mode);
                        setHoveredTopMenu(null);
                      }}
                      aria-expanded={isDropdownOpen}
                      aria-haspopup="menu"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        isCurrentTab ? tab.activeClass : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                      title={tab.title}
                    >
                      <TabIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                      <ChevronDown
                        className={`w-3 h-3 opacity-75 transition-transform duration-150 ${
                          isDropdownOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isDropdownOpen && (
                      <div
                        className={
                          tab.wide
                            ? 'fixed right-4 top-13 pt-1.5 z-50'
                            : 'absolute right-0 top-full pt-1.5 z-50'
                        }
                      >
                        <div
                          className={`rounded-2xl bg-white border border-slate-200/90 shadow-xl animate-modal-in ${
                            tab.wide
                              ? `w-[min(calc(100vw-2rem),1120px)] max-h-[82vh] overflow-y-auto p-3.5 grid grid-cols-2 sm:grid-cols-3 ${
                                  tab.groups.length <= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-5'
                                } gap-3 items-start`
                              : 'w-64 p-2.5 space-y-2'
                          }`}
                        >
                          {tab.groups.map((grp) => {
                            const GrpIcon = grp.icon;
                            return (
                              <div key={grp.key} className="space-y-1">
                                <div
                                  className={`px-2 py-1 text-[10.5px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${tab.accentText}`}
                                >
                                  <GrpIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{grp.label}</span>
                                </div>
                                <div className="space-y-0.5">
                                  {grp.items.map((item) => {
                                    const ItemIcon = item.icon;
                                    const activeItem = page === item.id;
                                    return (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => {
                                          navigateToPage(item.id, { forceWorkspace: tab.mode });
                                          setHoveredTopMenu(null);
                                        }}
                                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[12px] text-left transition cursor-pointer ${
                                          activeItem
                                            ? tab.activeItemBg
                                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-medium'
                                        }`}
                                      >
                                        <span className="flex items-center gap-2 min-w-0">
                                          <ItemIcon className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                                          <span className="truncate">{tr(item.label, lang)}</span>
                                        </span>
                                        {item.badge > 0 && (
                                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white tabular-nums">
                                            {item.badge}
                                          </span>
                                        )}
                                        {!item.badge && typeof item.count === 'number' && (
                                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-slate-100 text-slate-600 tabular-nums">
                                            {item.count}
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setAiOpen((prev) => !prev)}
              aria-label="ผู้ช่วย AI (เสียง/แชท)"
              aria-expanded={aiOpen}
              title="เปิดผู้ช่วย AI (MSI DGX) — รองรับสั่งงานด้วยเสียง"
              className={`inline-flex items-center gap-1.5 min-h-9 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                aiOpen
                  ? 'bg-indigo-700 text-white shadow-sm ring-2 ring-indigo-300'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
              }`}
            >
              <Bot className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">ผู้ช่วย AI</span>
            </button>

            {hasPerm(user, 'page_alerts') && (
              <button
                type="button"
                onClick={() => setPage('alerts')}
                aria-label="ศูนย์แจ้งเตือนกำหนดการ"
                className="relative min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-slate-100/80 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 transition cursor-pointer"
                title="ศูนย์แจ้งเตือนกำหนดการ"
              >
                <BellRing className="w-4 h-4" aria-hidden="true" />
                {alertCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-rose-500 text-white shadow-xs tabular-nums">
                    {alertCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setPage('settings')}
              className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 transition cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center">
                {initials}
              </span>
              <span className="text-xs font-semibold text-slate-700 max-w-[115px] truncate">{user.full_name}</span>
            </button>
          </div>
        </header>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 md:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="เมนูนำทาง"
          >
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-[min(20rem,84vw)] h-[100svh] bg-gradient-to-b from-[#0b132b] via-[#111c3a] to-[#0f172a] text-white flex flex-col shadow-2xl animate-drawer-in">
              <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shrink-0">
                    <FileStack className="w-4.5 h-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white truncate">PPIT Doc</div>
                    <div className="text-[11px] text-sky-200/70 truncate">{user.full_name}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="ปิดเมนูนำทาง"
                  className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="px-3 pt-3 shrink-0">
                <div className="grid grid-cols-3 gap-1 bg-white/8 p-1 rounded-xl border border-white/10 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => switchWorkspace('docs')}
                    className={`py-2 px-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                      workspaceMode === 'docs' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-300'
                    }`}
                  >
                    <FileStack className="w-3.5 h-3.5" aria-hidden="true" />
                    PPIT Doc
                  </button>
                  {hasPerm(user, 'workspace_sale') && (
                    <button
                      type="button"
                      onClick={() => switchWorkspace('sale')}
                      className={`py-2 px-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                        workspaceMode === 'sale' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-300'
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      PPIT Sale
                    </button>
                  )}
                  {hasPerm(user, 'workspace_egp') && (
                    <button
                      type="button"
                      onClick={() => switchWorkspace('egp')}
                      className={`py-2 px-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                        workspaceMode === 'egp' ? 'bg-orange-600 text-white shadow-xs' : 'text-slate-300'
                      }`}
                    >
                      <Rss className="w-3.5 h-3.5" aria-hidden="true" />
                      e-GP
                    </button>
                  )}
                </div>
              </div>

              <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-2">
                {navGroups.map((group) => {
                  const GroupIcon = group.icon;
                  const isOpen = openGroupKey === group.key;
                  const hasActive = group.items.some((it) => it.id === page);
                  const groupBadge = group.items.reduce((sum, it) => sum + (it.badge || 0), 0);
                  return (
                    <div key={group.key}>
                      <button
                        type="button"
                        onClick={() => setOpenGroupKey((prev) => (prev === group.key ? null : group.key))}
                        aria-expanded={isOpen}
                        className={`w-full flex items-center justify-between min-h-11 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          hasActive || isOpen
                            ? 'bg-white/12 text-white border border-white/15'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <GroupIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{tr(group.label, lang)}</span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {!isOpen && groupBadge > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white tabular-nums">
                              {groupBadge}
                            </span>
                          )}
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        </span>
                      </button>

                      <div
                        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                          isOpen ? 'grid-rows-[1fr] opacity-100 mt-1.5' : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="ml-3.5 pl-2.5 border-l border-white/15 space-y-1 py-0.5">
                            {group.items.map((item) => {
                              const Icon = item.icon;
                              const active = page === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setPage(item.id);
                                    setMobileMenuOpen(false);
                                  }}
                                  tabIndex={isOpen ? 0 : -1}
                                  aria-current={active ? 'page' : undefined}
                                  className={`w-full flex items-center justify-between min-h-11 px-3 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                                    active
                                      ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm'
                                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                  }`}
                                >
                                  <span className="flex items-center gap-2.5 min-w-0">
                                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{tr(item.label, lang)}</span>
                                  </span>
                                  {item.badge > 0 && (
                                    <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-rose-500 text-white tabular-nums">
                                      {item.badge}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </nav>

              <div className="p-3 border-t border-white/10 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-11 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  ออกจากระบบ ({user.username})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main key={page} className="app-main-hd animate-page-in">
          <Suspense fallback={<PageLoader />}>
            {page === 'dashboard' && (
              <DashboardPage
                onNavigate={(targetPage, reportTab) => {
                  if (reportTab) setInitialReportTab(reportTab);
                  setPage(targetPage);
                }}
                user={user}
              />
            )}
            {page === 'approvals' && (
              <ApprovalsPage
                currentUser={user}
                initialDocId={deepLinkDocId}
                onPreviewFile={setPreviewDoc}
                onUpdated={() => {
                  apiRequest('/api/approvals/unified')
                    .then((res) => setPendingApprovalCount(res.counts?.total ?? 0))
                    .catch(() => {});
                }}
                notify={notify}
              />
            )}
            {page === 'reports' && (
              <ReportsPage
                companyInfo={companyInfo}
                currentUser={user}
                initialTab={initialReportTab}
                onOpenContract={handleOpenContractFromAlert}
                onDraftGuaranteeReturn={handleDraftGuaranteeReturn}
                notify={notify}
              />
            )}
            {page === 'incoming' && (
              <IncomingPage
                currentUser={user}
                onPreviewFile={setPreviewDoc}
                onReplyIncoming={handleReplyIncoming}
                notify={notify}
              />
            )}
            {page === 'outgoing' && (
              <OutgoingPage
                currentUser={user}
                onPreviewFile={setPreviewDoc}
                notify={notify}
                companyInfo={companyInfo}
                pendingDraft={pendingOutgoingDraft}
                onClearPendingDraft={() => setPendingOutgoingDraft(null)}
              />
            )}
            {page === 'contracts' && (
              <ContractsPage
                currentUser={user}
                onPreviewFile={setPreviewDoc}
                notify={notify}
                initialEditId={editContractId}
                onClearInitialEdit={() => setEditContractId(null)}
                onDraftGuaranteeReturn={handleDraftGuaranteeReturn}
                onCreateSaleDoc={handleCreateSaleFromContract}
              />
            )}
            {page === 'egp_feed' && (
              <EgpFeedPage currentUser={user} notify={notify} />
            )}
            {page === 'egp_reports' && hasPerm(user, 'page_egp_reports') && (
              <EgpReportsPage currentUser={user} notify={notify} />
            )}
            {page === 'egp_reports' && !hasPerm(user, 'page_egp_reports') && (
              <p role="alert">บัญชีนี้ไม่มีสิทธิ์เข้าดูรายงาน e-GP</p>
            )}
            {page === 'partners' && (
              <PartnersPage
                currentUser={user}
                notify={notify}
                apiBase={workspaceMode === 'sale' ? '/api/sale/partners' : '/api/partners'}
                onOpenContract={handleOpenContractFromAlert}
              />
            )}
            {page === 'alerts' && (
              <AlertsPage
                onOpenContract={handleOpenContractFromAlert}
                onDraftGuaranteeReturn={handleDraftGuaranteeReturn}
              />
            )}
            {page === 'employees' && hasPerm(user, 'page_employees') && (
              <EmployeesPage
                currentUser={user}
                notify={notify}
                apiBase={workspaceMode === 'sale' ? '/api/sale/employees' : '/api/employees'}
              />
            )}
            {page === 'products' && hasPerm(user, 'page_products') && (
              <ProductsPage currentUser={user} notify={notify} />
            )}
            {page === 'sale_dashboard' && hasPerm(user, 'page_sale') && (
              <SaleDashboardPage currentUser={user} onNavigate={setPage} notify={notify} />
            )}
            {page === 'sale_ar_ap_report' && hasPerm(user, 'page_sale_reports') && (
              <ErpReportsPage section="aging" currentUser={user} notify={notify} />
            )}
            {page === 'sale_project_costing' && hasPerm(user, 'page_sale_reports') && (
              <ErpReportsPage section="costing" currentUser={user} notify={notify} />
            )}
            {page === 'sale_retention_schedule' && hasPerm(user, 'page_sale_reports') && (
              <ErpReportsPage section="retention" currentUser={user} notify={notify} />
            )}
            {page === 'sale_quotations' && hasPerm(user, 'page_sale') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="quotations"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_quick_pos' && hasPerm(user, 'page_sale_billing') && (
              <QuickPosPage currentUser={user} notify={notify} />
            )}
            {page === 'sale_warehouses' && hasPerm(user, 'page_purchasing') && (
              <BranchWarehousePage defaultTab="warehouses" currentUser={user} notify={notify} />
            )}
            {page === 'sale_opening_balances' && hasPerm(user, 'page_accounting') && (
              <OpeningBalancesPage currentUser={user} notify={notify} />
            )}
            {page === 'sale_branches' && hasPerm(user, 'page_sale') && (
              <BranchWarehousePage defaultTab="branches" currentUser={user} notify={notify} />
            )}
            {page === 'sale_orders' && hasPerm(user, 'page_sale_orders') && (
              <SaleOrdersPage currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_deliveries' && hasPerm(user, 'page_sale_billing') && (
              <InventoryPage defaultTab="deliveries" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_iv' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="iv"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_billing' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="bl"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_invoices' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="tx"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_receipts' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="rc"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_cn' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="cn"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_dn' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="dn"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_adjustments' && hasPerm(user, 'page_sale_billing') && (
              <SaleDocumentsPage
                onNavigate={setPage}
                section="adjustments"
                currentUser={user}
                notify={notify}
                pendingSaleDraft={pendingSaleDraft}
                onClearPendingSaleDraft={() => setPendingSaleDraft(null)}
              />
            )}
            {page === 'sale_pr' && hasPerm(user, 'page_purchasing') && (
              <PurchasePage section="PR" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_po' && hasPerm(user, 'page_purchasing') && (
              <PurchasePage section="PO" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_wo' && hasPerm(user, 'page_purchasing') && (
              <PurchasePage section="WO" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_gr' && hasPerm(user, 'page_purchasing') && (
              <InventoryPage defaultTab="receipts" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_inventory' && hasPerm(user, 'page_purchasing') && (
              <InventoryPage defaultTab="stock" currentUser={user} notify={notify} />
            )}
            {page === 'sale_iss' && hasPerm(user, 'page_purchasing') && (
              <InventoryPage defaultTab="issues" currentUser={user} notify={notify} />
            )}
            {page === 'sale_purchases' && hasPerm(user, 'page_finance') && (
              <PurchasePage section="EXP" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_pv' && hasPerm(user, 'page_finance') && (
              <PurchasePage section="PV" currentUser={user} notify={notify} onNavigate={setPage} />
            )}
            {page === 'sale_wht50' && hasPerm(user, 'page_finance') && (
              <TaxReportsPage defaultTab="wht" currentUser={user} notify={notify} />
            )}
            {page === 'sale_finance' && hasPerm(user, 'page_finance') && (
              <FinanceAdvancedPage defaultTab="bank" currentUser={user} notify={notify} />
            )}
            {page === 'sale_petty_cash' && hasPerm(user, 'page_finance') && (
              <FinanceAdvancedPage defaultTab="petty_cash" currentUser={user} notify={notify} />
            )}
            {page === 'sale_cash_advance' && hasPerm(user, 'page_finance') && (
              <FinanceAdvancedPage defaultTab="cash_advance" currentUser={user} notify={notify} />
            )}
            {page === 'sale_assets' && hasPerm(user, 'page_accounting') && (
              <FinanceAdvancedPage defaultTab="assets" currentUser={user} notify={notify} />
            )}
            {page === 'sale_tax' && hasPerm(user, 'page_accounting') && (
              <TaxReportsPage defaultTab="pp30" currentUser={user} notify={notify} />
            )}
            {page === 'sale_tax_rd' && hasPerm(user, 'page_accounting') && (
              <TaxReportsPage defaultTab="wht" rdPrep currentUser={user} notify={notify} />
            )}
            {page === 'sale_coa' && hasPerm(user, 'page_accounting') && (
              <AccountingPage defaultTab="coa" currentUser={user} notify={notify} />
            )}
            {page === 'sale_accounting' && hasPerm(user, 'page_accounting') && (
              <AccountingPage defaultTab="journals" currentUser={user} notify={notify} />
            )}
            {page === 'sale_gl' && hasPerm(user, 'page_accounting') && (
              <AccountingPage defaultTab="gl" currentUser={user} notify={notify} />
            )}
            {page === 'sale_tb' && hasPerm(user, 'page_accounting') && (
              <AccountingPage defaultTab="tb" currentUser={user} notify={notify} />
            )}
            {page === 'sale_statements' && hasPerm(user, 'page_accounting') && (
              <AccountingPage defaultTab="statements" currentUser={user} notify={notify} />
            )}
            {page === 'sale_periodic_daily' && hasPerm(user, 'page_sale_reports') && (
              <PeriodicReportPage defaultPeriodType="daily" currentUser={user} notify={notify} />
            )}
            {page === 'sale_periodic_weekly' && hasPerm(user, 'page_sale_reports') && (
              <PeriodicReportPage defaultPeriodType="weekly" currentUser={user} notify={notify} />
            )}
            {page === 'sale_periodic_monthly' && hasPerm(user, 'page_sale_reports') && (
              <PeriodicReportPage defaultPeriodType="monthly" currentUser={user} notify={notify} />
            )}
            {page === 'sale_periodic_yearly' && hasPerm(user, 'page_sale_reports') && (
              <PeriodicReportPage defaultPeriodType="yearly" currentUser={user} notify={notify} />
            )}
            {page === 'settings' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_print_center' && hasPerm(user,'page_sale') && (
              <DocumentCenterPage currentUser={user} notify={notify} onNavigate={setPage} permissions={PAGE_PERMISSION_MAP} />
            )}
            {page === 'sale_commissions' && hasPerm(user, 'page_sale_reports') && (
              <CommissionPage currentUser={user} notify={notify} />
            )}
            {page === 'sale_stock_take' && hasPerm(user, 'page_purchasing') && (
              <ErpExtendedPage section="stock_take" currentUser={user} notify={notify} />
            )}
            {page === 'sale_sales_return' && hasPerm(user, 'page_sale_billing') && (
              <ErpExtendedPage section="sales_return" currentUser={user} notify={notify} />
            )}
            {page === 'sale_rma' && hasPerm(user, 'page_sale_billing') && (
              <ErpExtendedPage section="rma" currentUser={user} notify={notify} />
            )}
            {page === 'sale_pdc' && hasPerm(user, 'page_finance') && (
              <ErpExtendedPage section="pdc" currentUser={user} notify={notify} />
            )}
            {page === 'sale_year_end' && hasPerm(user, 'page_accounting') && (
              <ErpExtendedPage section="year_end" currentUser={user} notify={notify} />
            )}
            {page === 'sale_settings' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="sale_bank"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_settings_company' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="company"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_settings_sequences' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="sequences"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_settings_bank' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="sale_bank"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_settings_ai' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="ai"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_settings_menus' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="menus"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
            {page === 'sale_flowaccount_import' && (
              <FlowAccountImportPage notify={notify} />
            )}
            {page === 'sale_settings_reset' && (
              <UsersSettingsPage
                currentUser={user}
                notify={notify}
                initialSection="sale"
                defaultSubTab="data_reset"
                onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Quick Navigation Bar */}
      <nav
        aria-label="แถบนำทางด่วนบนมือถือ"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, mobileQuickTabs.length)}, minmax(0, 1fr))` }}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid gap-1 shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] print:hidden"
      >
        {mobileQuickTabs.map((tab) => {
          const Icon = tab.icon;
          const active = !tab.action && page === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.action) {
                  tab.action();
                } else {
                  setPage(tab.id);
                  setMobileMenuOpen(false);
                }
              }}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-11 flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-semibold transition cursor-pointer ${
                active ? 'text-indigo-700 bg-indigo-50/90' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4.5 h-4.5 ${active ? 'text-indigo-600' : 'text-slate-500'}`} aria-hidden="true" />
              <span className="truncate max-w-full">{tab.label}</span>
              {tab.badge > 0 && (
                <span className="absolute top-0.5 right-2.5 min-w-[16px] h-[16px] px-1 flex items-center justify-center text-[9px] font-bold rounded-full bg-rose-500 text-white tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* PDF Viewer Modal */}
      {previewDoc && (
        <Suspense fallback={null}>
          <PdfViewerModal
            filePath={previewDoc.filePath}
            fileName={previewDoc.fileName}
            title={previewDoc.title}
            onClose={() => setPreviewDoc(null)}
          />
        </Suspense>
      )}

      {/* AI Assistant Chatbot (MSI DGX — launched from Top Header) */}
      <Suspense fallback={null}>
        <AiAssistantWidget
          onNavigate={setPage}
          currentUser={user}
          workspaceMode={workspaceMode}
          open={aiOpen}
          onOpenChange={setAiOpen}
          hideFloatingTrigger={true}
        />
      </Suspense>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={commandPaletteItems}
        onSelect={(item) => {
          recordRecentPage(item);
          navigateToPage(item.id, { forceWorkspace: item.workspace });
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-modal-in">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-sm font-medium ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
