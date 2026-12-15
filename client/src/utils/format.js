export const THAI_MONTHS = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

export const THAI_FULL_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

export const THAI_WEEKDAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function parseIsoYmdParts(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (!s || s === '0000-00-00' || s.startsWith('0000-')) return null;
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (!m) return null;
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (y > 2400) y -= 543;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return { y, mo, d, beYear: y + 543 };
}

export function formatThaiYear(year) {
  const n = Number(year);
  if (!Number.isFinite(n) || n <= 0) return '-';
  return String(n > 2400 ? n : n + 543);
}

export function formatThaiDate(dateStr) {
  if (!dateStr || dateStr === '0000-00-00' || String(dateStr).startsWith('0000-')) return '-';
  const parts = parseIsoYmdParts(dateStr);
  if (parts) {
    return `${parts.d} ${THAI_MONTHS[parts.mo - 1]} ${parts.beYear}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
}

export function formatThaiDateNumeric(dateStr) {
  const parts = parseIsoYmdParts(dateStr);
  if (!parts) return '';
  return `${String(parts.d).padStart(2, '0')}/${String(parts.mo).padStart(2, '0')}/${parts.beYear}`;
}

export function formatThaiDateTime(val) {
  if (val === null || val === undefined || val === '') return '-';
  if (typeof val === 'number' || /^\d{10,13}$/.test(String(val).trim())) {
    const dt = new Date(Number(val));
    if (Number.isNaN(dt.getTime())) return '-';
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${dt.getDate()} ${THAI_MONTHS[dt.getMonth()]} ${dt.getFullYear() + 543} ${hh}:${mm} น.`;
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    let y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    if (!y || !mo || !d) return '-';
    if (y > 2400) y -= 543;
    if (m[4] !== undefined && m[5] !== undefined) {
      const hh = String(parseInt(m[4], 10)).padStart(2, '0');
      const mm = String(parseInt(m[5], 10)).padStart(2, '0');
      return `${d} ${THAI_MONTHS[mo - 1]} ${y + 543} ${hh}:${mm} น.`;
    }
    return `${d} ${THAI_MONTHS[mo - 1]} ${y + 543}`;
  }
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${dt.getDate()} ${THAI_MONTHS[dt.getMonth()]} ${dt.getFullYear() + 543} ${hh}:${mm} น.`;
}

export function formatThaiMonthYear(ymStr, { short = false } = {}) {
  if (!ymStr) return '-';
  const m = String(ymStr).trim().match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (!m) return String(ymStr);
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  if (mo < 1 || mo > 12) return String(ymStr);
  if (y > 2400) y -= 543;
  const label = (short ? THAI_MONTHS : THAI_FULL_MONTHS)[mo - 1];
  return `${label} ${y + 543}`;
}

export function parseThaiDateInput(text) {
  if (!text) return null;
  const s = String(text).trim();
  if (!s) return null;
  let y, mo, d;
  let m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/);
  if (m) {
    d = parseInt(m[1], 10);
    mo = parseInt(m[2], 10);
    y = parseInt(m[3], 10);
    if (m[3].length === 2) y = 2500 + y;
  } else if ((m = s.match(/^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})$/))) {
    y = parseInt(m[1], 10);
    mo = parseInt(m[2], 10);
    d = parseInt(m[3], 10);
  } else {
    return null;
  }
  if (y > 2400) y -= 543;
  if (y < 1900 || y > 2150 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function formatCurrency(num) {
  const n = Number(num) || 0;
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatNumber(num) {
  return (Number(num) || 0).toLocaleString('th-TH');
}

export const OUTGOING_STATUSES = ['ร่าง', 'รอส่ง', 'ส่งแล้ว', 'ตอบรับแล้ว', 'ยกเลิก'];
export const OUTGOING_CATEGORIES = [
  'หนังสือราชการ / หนังสือนำส่งทั่วไป',
  'หนังสือนำส่งใบเสนอราคา / สืบราคา',
  'หนังสือขอส่งมอบงาน',
  'หนังสือคืนหลักประกันสัญญา',
  'หนังสือขออนุมัติ (เปลี่ยนรุ่นสินค้า / เทียบเท่าสเปก / อนุมัติแบบ)',
  'หนังสือนำส่งใบวางบิล / ใบแจ้งหนี้ / ขอเบิกจ่าย',
  'หนังสือแจ้งเข้าบำรุงรักษา (PM) / รับประกันบริการ',
  'หนังสือขอขยายระยะเวลาสัญญา',
  'หนังสือมอบอำนาจ / หนังสือรับรองบุคลากร',
  'หนังสือแจ้งกำหนดการฝึกอบรม',
  'หนังสือรับรองการรับประกันสินค้า',
  'หนังสือชี้แจง',
  'หนังสือขอเข้าพื้นที่เพื่อสำรวจหน้างาน',
  'หนังสือขอเข้าพื้นที่เพื่อติดตั้ง',
  'หนังสือขอผ่อนผันงด/ลดค่าปรับตามสัญญา'
];

export const CONTRACT_STATUSES = ['ดำเนินการ', 'รอส่งมอบ', 'อยู่ในระยะรับประกัน', 'เสร็จสิ้น', 'ยกเลิก'];
export const CONTRACT_TYPES_SUGGESTED = [
  'ซื้อขายคอมพิวเตอร์',
  'ซื้อขาย',
  'เช่าคอมพิวเตอร์',
  'จ้างทำของ',
  'จ้างก่อสร้าง',
  'เช่าเครื่องพิมพ์พร้อมหมึกพิมพ์',
  'ครุภัณฑ์คอมพิวเตอร์',
  'อื่นๆ'
];

export const GUARANTEE_TYPES = [
  'ไม่มี',
  'เงินสด',
  'หนังสือค้ำประกันธนาคาร (LG)',
  'แคชเชียร์เช็ค',
  'พันธบัตรรัฐบาล'
];

export const GUARANTEE_STATUSES = [
  'ไม่มี',
  'วางค้ำอยู่',
  'ทำเรื่องขอคืนแล้ว',
  'ได้รับคืนแล้ว'
];

export const PAYMENT_STATUSES = [
  'ยังไม่วางบิล',
  'วางบิลบางส่วน',
  'วางบิลแล้ว',
  'รับเงินครบแล้ว'
];

export const INSTALLMENT_STATUSES = [
  'รอดำเนินการ',
  'ส่งมอบแล้ว',
  'วางบิลแล้ว',
  'รับเงินแล้ว'
];

export const ATTACHMENT_DOC_TYPES = [
  'แจ้งมาลงนามในสัญญาซื้อขายคอมพิวเตอร์',
  'สัญญา',
  'ใบสั่งซื้อ / ใบสั่งจ้าง (PO)',
  'ใบเสร็จรับเงินค้ำประกัน',
  'หนังสือค้ำประกัน LG',
  'เอกสารแนบท้ายสัญญา',
  'ใบเสนอราคา (Quotation)',
  'สเปค',
  'แคตตาล็อค',
  'หลักฐานชำระอากรแสตมป์ (อ.ส.4ข)',
  'ใบส่งของ / ใบส่งมอบงาน',
  'รูปถ่ายส่งมอบ / ติดตั้งหน้างาน & Serial Number',
  'ใบตรวจรับพัสดุ / ใบตรวจรับงานจ้าง',
  'ใบแจ้งหนี้ / ใบกำกับภาษี / ใบเสร็จรับเงิน',
  'หนังสือแก้ไขเพิ่มเติมสัญญา / ขยายเวลาส่งมอบ',
  'หนังสือขอคืนหลักประกัน / หลักฐานรับคืน',
  'สัญญาตัวจริง',
  'ใบสั่งซื้อ (PO)',
  'หลักประกันสัญญา (LG / ใบเสร็จค้ำเงินสด)',
  'ใบส่งมอบงาน',
  'ใบตรวจรับพัสดุ',
  'เอกสารขอคืนหลักประกัน',
  'อื่นๆ'
];

export function statusBadgeClass(status) {
  switch (status) {
    case 'ส่งแล้ว':
    case 'ตอบรับแล้ว':
    case 'เสร็จสิ้น':
    case 'รับเงินครบแล้ว':
    case 'รับเงินแล้ว':
    case 'ได้รับคืนแล้ว':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'รอส่ง':
    case 'รอส่งมอบ':
    case 'วางค้ำอยู่':
    case 'วางบิลบางส่วน':
    case 'รอดำเนินการ':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'ดำเนินการ':
    case 'อยู่ในระยะรับประกัน':
    case 'ทำเรื่องขอคืนแล้ว':
    case 'วางบิลแล้ว':
    case 'ส่งมอบแล้ว':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'ร่าง':
    case 'ไม่มี':
    case 'ยังไม่วางบิล':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'ยกเลิก':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
