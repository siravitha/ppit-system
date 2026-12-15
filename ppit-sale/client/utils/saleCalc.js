export const SALE_DOC_TYPES = {
  QT: {
    code: 'QT',
    label: 'ใบเสนอราคา',
    shortLabel: 'เสนอราคา',
    enLabel: 'QUOTATION',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    accentBg: 'bg-indigo-600',
    defaultStatus: 'ร่าง',
    statusOptions: ['ร่าง', 'รออนุมัติ', 'ส่งกลับแก้ไข', 'อนุมัติแล้ว', 'ส่งแล้ว', 'แปลงเอกสารแล้ว', 'ยกเลิก'],
    convertTargets: [
      { type: 'SO', label: 'แปลงเป็นสัญญาจ้าง / ใบสั่งขาย (SO)' },
      { type: 'BL', label: 'แปลงเป็นใบวางบิล (BL)' },
      { type: 'IV', label: 'แปลงเป็นใบแจ้งหนี้ (IV)' },
      { type: 'TX', label: 'ขายสด → ใบกำกับภาษี (TX)' },
      { type: 'RC', label: 'ขายสด → ใบเสร็จรับเงิน (RC)' }
    ]
  },
  SO: {
    code: 'SO',
    label: 'สัญญาจ้าง / ใบสั่งขาย',
    shortLabel: 'ใบสั่งขาย',
    enLabel: 'SALES ORDER',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    accentBg: 'bg-cyan-700',
    defaultStatus: 'อนุมัติ/กำลังดำเนินการ',
    statusOptions: ['ร่าง', 'อนุมัติ/กำลังดำเนินการ', 'ส่งมอบบางส่วน', 'ส่งมอบครบแล้ว', 'ปิดโครงการ', 'ยกเลิก'],
    convertTargets: [
      { type: 'BL', label: 'ออกใบวางบิล (BL)' },
      { type: 'IV', label: 'ออกใบแจ้งหนี้ (IV)' },
      { type: 'TX', label: 'ออกใบกำกับภาษี (TX)' },
      { type: 'RC', label: 'ออกใบเสร็จรับเงิน (RC)' }
    ]
  },
  BL: {
    code: 'BL',
    label: 'ใบวางบิล',
    shortLabel: 'วางบิล',
    enLabel: 'BILLING NOTE',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    accentBg: 'bg-sky-600',
    defaultStatus: 'รอรับชำระ',
    statusOptions: ['ร่าง', 'รอรับชำระ', 'ออกใบแจ้งหนี้แล้ว', 'รับชำระบางส่วน', 'รับชำระครบแล้ว', 'ยกเลิก'],
    convertTargets: [
      { type: 'IV', label: 'ออกใบแจ้งหนี้ (IV)' },
      { type: 'TX', label: 'ออกใบกำกับภาษี (TX)' },
      { type: 'RC', label: 'ออกใบเสร็จรับเงิน (RC)' }
    ]
  },
  IV: {
    code: 'IV',
    label: 'ใบแจ้งหนี้',
    shortLabel: 'แจ้งหนี้',
    enLabel: 'INVOICE',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    accentBg: 'bg-blue-600',
    defaultStatus: 'รอรับชำระ',
    statusOptions: ['ร่าง', 'รอรับชำระ', 'รับชำระบางส่วน', 'รับชำระครบแล้ว', 'ยกเลิก'],
    convertTargets: [
      { type: 'TX', label: 'ออกใบกำกับภาษี (TX)' },
      { type: 'RC', label: 'ออกใบเสร็จรับเงิน (RC)' },
      { type: 'CN', label: 'ออกใบลดหนี้ (CN)' },
      { type: 'DN', label: 'ออกใบเพิ่มหนี้ (DN)' }
    ]
  },
  TX: {
    code: 'TX',
    label: 'ใบกำกับภาษี / ใบแจ้งหนี้',
    shortLabel: 'ใบกำกับภาษี',
    enLabel: 'TAX INVOICE',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accentBg: 'bg-emerald-600',
    defaultStatus: 'รอรับชำระ',
    statusOptions: ['ร่าง', 'รอรับชำระ', 'รับชำระบางส่วน', 'รับชำระครบแล้ว', 'ยกเลิก'],
    convertTargets: [
      { type: 'RC', label: 'ออกใบเสร็จรับเงิน (RC)' },
      { type: 'CN', label: 'ออกใบลดหนี้ (CN)' },
      { type: 'DN', label: 'ออกใบเพิ่มหนี้ (DN)' }
    ]
  },
  RC: {
    code: 'RC',
    label: 'ใบเสร็จรับเงิน',
    shortLabel: 'ใบเสร็จ',
    enLabel: 'RECEIPT',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    accentBg: 'bg-teal-600',
    defaultStatus: 'รับชำระครบแล้ว',
    statusOptions: ['ร่าง', 'รับชำระครบแล้ว', 'ยกเลิก'],
    convertTargets: []
  },
  CN: {
    code: 'CN',
    label: 'ใบลดหนี้',
    shortLabel: 'ลดหนี้',
    enLabel: 'CREDIT NOTE',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    accentBg: 'bg-amber-600',
    defaultStatus: 'ออกเอกสารแล้ว',
    statusOptions: ['ร่าง', 'ออกเอกสารแล้ว', 'ยกเลิก'],
    convertTargets: []
  },
  DN: {
    code: 'DN',
    label: 'ใบเพิ่มหนี้',
    shortLabel: 'เพิ่มหนี้',
    enLabel: 'DEBIT NOTE',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    accentBg: 'bg-violet-600',
    defaultStatus: 'ออกเอกสารแล้ว',
    statusOptions: ['ร่าง', 'ออกเอกสารแล้ว', 'ยกเลิก'],
    convertTargets: []
  }
};

export function saleStatusBadgeClass(status) {
  switch (status) {
    case 'รับชำระครบแล้ว':
    case 'อนุมัติแล้ว':
    case 'ออกเอกสารแล้ว':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'ส่งแล้ว':
    case 'แปลงเอกสารแล้ว':
    case 'ออกใบแจ้งหนี้แล้ว':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'รอรับชำระ':
    case 'รับชำระบางส่วน':
    case 'รออนุมัติ':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'ร่าง':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'ยกเลิก':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function computeSaleTotals(header = {}, rawItems = []) {
  const vatMode = ['exclusive', 'inclusive', 'none'].includes(header.vat_mode) ? header.vat_mode : 'exclusive';
  const vatRate = vatMode === 'none' ? 0 : Math.max(0, Number(header.vat_rate ?? 7) || 0);
  const discountType = header.discount_type === 'percent' ? 'percent' : 'amount';
  const discountValueRaw = Math.max(0, Number(header.discount_value) || 0);

  const items = (Array.isArray(rawItems) ? rawItems : []).map((it, idx) => {
    const qty = Math.max(0, Number(it.qty ?? 1) || 0);
    const unitPrice = Math.max(0, Number(it.unit_price ?? 0) || 0);
    const gross = round2(qty * unitPrice);
    const lineDiscount = round2(Math.min(gross, Math.max(0, Number(it.discount_amount ?? 0) || 0)));
    const lineTotal = round2(Math.max(0, gross - lineDiscount));
    const costUnit = Math.max(0, Number(it.cost_unit ?? 0) || 0);
    const costTotal = round2(qty * costUnit);
    return {
      ...it,
      line_no: idx + 1,
      qty,
      unit_price: round2(unitPrice),
      discount_amount: lineDiscount,
      line_total: lineTotal,
      cost_unit: round2(costUnit),
      cost_total: costTotal,
      is_vat_exempt: it.is_vat_exempt ? 1 : 0
    };
  });

  const subtotal = round2(items.reduce((sum, it) => sum + it.line_total, 0));
  const totalCost = round2(items.reduce((sum, it) => sum + it.cost_total, 0));

  let discountValue = discountValueRaw;
  let discountAmount = 0;
  if (discountType === 'percent') {
    discountValue = clamp(discountValueRaw, 0, 100);
    discountAmount = round2((subtotal * discountValue) / 100);
  } else {
    discountValue = clamp(discountValueRaw, 0, subtotal);
    discountAmount = round2(discountValue);
  }

  const afterDiscount = round2(Math.max(0, subtotal - discountAmount));
  const taxableRaw = round2(items.reduce((sum, it) => sum + (it.is_vat_exempt ? 0 : it.line_total), 0));
  const taxableAfterDiscount = subtotal > 0 ? round2(afterDiscount * (taxableRaw / subtotal)) : 0;

  let vatAmount = 0;
  let priceBeforeVat = afterDiscount;
  let grandTotal = afterDiscount;

  if (vatMode === 'exclusive' && vatRate > 0) {
    vatAmount = round2((taxableAfterDiscount * vatRate) / 100);
    priceBeforeVat = afterDiscount;
    grandTotal = round2(afterDiscount + vatAmount);
  } else if (vatMode === 'inclusive' && vatRate > 0) {
    vatAmount = round2((taxableAfterDiscount * vatRate) / (100 + vatRate));
    priceBeforeVat = round2(afterDiscount - vatAmount);
    grandTotal = afterDiscount;
  }

  const whtRate = clamp(Number(header.wht_rate) || 0, 0, 35);
  const whtAmount = round2((priceBeforeVat * whtRate) / 100);
  const retentionRate = clamp(Number(header.retention_rate) || 0, 0, 50);
  const retentionAmount =
    retentionRate > 0
      ? round2((grandTotal * retentionRate) / 100)
      : round2(Math.max(0, Number(header.retention_amount) || 0));
  const penaltyAmount = round2(Math.max(0, Number(header.penalty_amount) || 0));
  const netReceivable = round2(Math.max(0, grandTotal - whtAmount - retentionAmount - penaltyAmount));
  const grossProfit = round2(priceBeforeVat - totalCost);
  const marginPercent = priceBeforeVat > 0 ? round2((grossProfit / priceBeforeVat) * 100) : 0;

  return {
    items,
    vat_mode: vatMode,
    vat_rate: vatRate,
    subtotal,
    discount_type: discountType,
    discount_value: round2(discountValue),
    discount_amount: discountAmount,
    after_discount: afterDiscount,
    price_before_vat: priceBeforeVat,
    vat_amount: vatAmount,
    grand_total: grandTotal,
    wht_rate: whtRate,
    wht_amount: whtAmount,
    retention_rate: retentionRate,
    retention_amount: retentionAmount,
    penalty_amount: penaltyAmount,
    net_receivable: netReceivable,
    total_cost: totalCost,
    gross_profit: grossProfit,
    margin_percent: marginPercent
  };
}

const THAI_NUM_WORDS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const THAI_POS_WORDS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];

function readThaiIntGroup(numStr) {
  let out = '';
  const len = numStr.length;
  for (let i = 0; i < len; i += 1) {
    const d = Number(numStr[i]);
    const pos = len - i - 1;
    if (d === 0) continue;
    if (pos === 1 && d === 1) {
      out += 'สิบ';
    } else if (pos === 1 && d === 2) {
      out += 'ยี่สิบ';
    } else if (pos === 0 && d === 1 && len > 1) {
      out += 'เอ็ด';
    } else {
      out += `${THAI_NUM_WORDS[d]}${THAI_POS_WORDS[pos]}`;
    }
  }
  return out;
}

function readThaiInteger(intStr) {
  if (!intStr || /^0+$/.test(intStr)) return 'ศูนย์';
  const clean = intStr.replace(/^0+/, '');
  if (clean.length <= 6) return readThaiIntGroup(clean);
  const head = clean.slice(0, clean.length - 6);
  const tail = clean.slice(clean.length - 6);
  return `${readThaiInteger(head)}ล้าน${/^0+$/.test(tail) ? '' : readThaiIntGroup(tail)}`;
}

export function numberToThaiBahtText(amount) {
  const num = round2(Math.abs(Number(amount) || 0));
  if (num === 0) return 'ศูนย์บาทถ้วน';
  const [bahtStr, satangStr] = num.toFixed(2).split('.');
  const isNeg = Number(amount) < 0;
  const bahtPart = bahtStr === '0' ? '' : `${readThaiInteger(bahtStr)}บาท`;
  const satangNum = parseInt(satangStr, 10);
  const satangPart = satangNum === 0 ? 'ถ้วน' : `${readThaiIntGroup(satangStr)}สตางค์`;
  return `${isNeg ? 'ลบ' : ''}${bahtPart}${satangPart}`;
}

function tlv(id, val) {
  const s = String(val || '');
  return `${id}${String(s.length).padStart(2, '0')}${s}`;
}

function crc16CcittFalse(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i += 1) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 0x8000) !== 0 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildPromptPayPayload(target, amount = 0) {
  const digits = String(target || '').replace(/\D/g, '');
  if (!digits) return '';
  let subTag = '';
  let formattedTarget = '';
  if (digits.length === 10 && digits.startsWith('0')) {
    subTag = '01';
    formattedTarget = `0066${digits.slice(1)}`;
  } else if (digits.length === 13) {
    subTag = '02';
    formattedTarget = digits;
  } else if (digits.length >= 15) {
    subTag = '03';
    formattedTarget = digits;
  } else {
    return '';
  }

  const merchantInfo = tlv('00', 'A000000677010111') + tlv(subTag, formattedTarget);
  const amt = round2(Number(amount) || 0);
  const payload =
    tlv('00', '01') +
    tlv('01', amt > 0 ? '12' : '11') +
    tlv('29', merchantInfo) +
    tlv('53', '764') +
    (amt > 0 ? tlv('54', amt.toFixed(2)) : '') +
    tlv('58', 'TH') +
    '6304';
  return `${payload}${crc16CcittFalse(payload)}`;
}

export function addDaysToYmd(ymd, days) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + (parseInt(days, 10) || 0));
  return dt.toISOString().slice(0, 10);
}
