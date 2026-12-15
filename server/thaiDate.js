const THAI_FULL_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const pad = (n) => String(n).padStart(2, '0');

function toThaiDate(iso) {
  if (!iso) return '';
  const s = String(iso).trim();
  if (!s || s === '0000-00-00' || s.startsWith('0000-')) return '';
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (!m) return s;
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (!y || !mo || !d) return '';
  if (y > 2400) y -= 543;
  return `${pad(d)}/${pad(mo)}/${y + 543}`;
}

function toThaiDateTime(iso) {
  if (!iso) return '';
  const s = String(iso).trim();
  if (!s || s.startsWith('0000-')) return '';
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!m) return s;
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (!y || !mo || !d) return '';
  if (y > 2400) y -= 543;
  if (m[4] !== undefined && m[5] !== undefined) {
    return `${pad(d)}/${pad(mo)}/${y + 543} ${pad(parseInt(m[4], 10))}:${pad(parseInt(m[5], 10))}`;
  }
  return `${pad(d)}/${pad(mo)}/${y + 543}`;
}

function toThaiMonthYear(ym) {
  if (!ym) return '';
  const m = String(ym).trim().match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (!m) return String(ym);
  let y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  if (mo < 1 || mo > 12) return String(ym);
  if (y > 2400) y -= 543;
  return `${THAI_FULL_MONTHS[mo - 1]} ${y + 543}`;
}

function thaiDateStamp(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  return `${dt.getFullYear() + 543}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

module.exports = {
  toThaiDate,
  toThaiDateTime,
  toThaiMonthYear,
  thaiDateStamp
};
