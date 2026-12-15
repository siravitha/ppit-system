export function isBangkokProvince(province = '') {
  return /กรุงเทพ|กทม/i.test(String(province || '').trim());
}

export function stripAddrPrefix(val, type) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (type === 'house_no') return s.replace(/^(?:บ้านเลขที่|เลขที่)\s*/i, '').trim();
  if (type === 'moo') return s.replace(/^(?:หมู่ที่|หมู่|ม\.)\s*/i, '').trim();
  if (type === 'soi') return s.replace(/^(?:ซอย|ซ\.)\s*/i, '').trim();
  if (type === 'road') return s.replace(/^(?:ถนน|ถ\.)\s*/i, '').trim();
  if (type === 'subdistrict') return s.replace(/^(?:แขวง|ตำบล|ต\.)\s*/i, '').trim();
  if (type === 'district') return s.replace(/^(?:เขต|อำเภอ|อ\.)\s*/i, '').trim();
  if (type === 'province') return s.replace(/^(?:จังหวัด|จ\.)\s*/i, '').trim();
  return s;
}

export function composeStreetLine(parts = {}) {
  const houseNo = stripAddrPrefix(parts.house_no, 'house_no');
  const building = String(parts.building || '').trim();
  const soi = stripAddrPrefix(parts.soi, 'soi');
  const road = stripAddrPrefix(parts.road, 'road');

  return [
    houseNo,
    building,
    soi ? `ซ.${soi}` : '',
    road ? `ถ.${road}` : ''
  ]
    .filter(Boolean)
    .join(' ');
}

export function parseStreetLine(line = '') {
  let rest = String(line || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let road = '';
  const roadMatch = rest.match(/(?:^|\s)(?:ถนน|ถ\.)\s*([^,]+?)(?=\s+(?:ซอย|ซ\.)|$)/);
  if (roadMatch) {
    road = roadMatch[1].trim();
    rest = `${rest.slice(0, roadMatch.index)} ${rest.slice(roadMatch.index + roadMatch[0].length)}`.trim();
  }

  let soi = '';
  const soiMatch = rest.match(/(?:^|\s)(?:ซอย|ซ\.)\s*([^,]+?)(?=\s+(?:ถนน|ถ\.)|$)/);
  if (soiMatch) {
    soi = soiMatch[1].trim();
    rest = `${rest.slice(0, soiMatch.index)} ${rest.slice(soiMatch.index + soiMatch[0].length)}`.trim();
  }

  let house_no = '';
  const houseMatch = rest.match(/^(?:บ้านเลขที่|เลขที่)?\s*(\d+(?:[\/\-]\d+)*)(?=\s|,|$)/);
  if (houseMatch) {
    house_no = houseMatch[1].trim();
    rest = rest.slice(houseMatch[0].length).trim();
  }

  const building = rest.replace(/^,+|,+$/g, '').replace(/\s+/g, ' ').trim();
  return { house_no, building, soi, road };
}

/**
 * Format structured Thai address components into a full address string.
 * When `multiline` is true, separates street/subdistrict onto Line 1 and district/province/zip onto Line 2
 * for clean official letterhead printing.
 */
export function formatThaiAddress(parts = {}, { multiline = false } = {}) {
  const houseNo = stripAddrPrefix(parts.house_no, 'house_no');
  const building = String(parts.building || '').trim();
  const soi = stripAddrPrefix(parts.soi, 'soi');
  const road = stripAddrPrefix(parts.road, 'road');
  const addressLine = String(parts.address_line || '').trim();
  const moo = stripAddrPrefix(parts.moo, 'moo');
  const sub = stripAddrPrefix(parts.subdistrict, 'subdistrict');
  const dist = stripAddrPrefix(parts.district, 'district');
  const prov = stripAddrPrefix(parts.province, 'province');
  const zip = String(parts.postal_code || '').trim();

  const isBkk = isBangkokProvince(prov);
  const hasGranular = Boolean(houseNo || building || soi || road);
  const line1Parts = hasGranular
    ? [
        houseNo,
        building,
        moo ? `หมู่ที่ ${moo}` : '',
        soi ? `ซ.${soi}` : '',
        road ? `ถ.${road}` : '',
        sub ? `${isBkk ? 'แขวง' : 'ต.'}${sub}` : ''
      ]
    : [
        addressLine,
        moo ? `หมู่ที่ ${moo}` : '',
        sub ? `${isBkk ? 'แขวง' : 'ต.'}${sub}` : ''
      ];

  const line1 = line1Parts.filter(Boolean).join(' ');

  const line2 = [
    dist ? `${isBkk ? 'เขต' : 'อ.'}${dist}` : '',
    prov ? (isBkk ? 'กรุงเทพมหานคร' : `จ.${prov}`) : '',
    zip
  ]
    .filter(Boolean)
    .join(' ');

  if (multiline) {
    return [line1, line2].filter(Boolean).join('\n');
  }
  return [line1, line2].filter(Boolean).join(' ');
}

/**
 * Parse a legacy free-text Thai address into structured fields.
 */
export function parseThaiAddress(fullAddress = '', fallbackProvince = '') {
  let rest = String(fullAddress || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let postal_code = '';
  const zipMatch = rest.match(/(?:\s|^)(\d{5})$/);
  if (zipMatch) {
    postal_code = zipMatch[1];
    rest = rest.slice(0, zipMatch.index).trim();
  }

  let province = '';
  const provMatch = rest.match(/(?:จังหวัด|จ\.)\s*([^\s,]+)$/) || rest.match(/(กรุงเทพมหานคร|กรุงเทพฯ|กทม\.?)$/);
  if (provMatch) {
    province = stripAddrPrefix(provMatch[1], 'province');
    if (/กรุงเทพ|กทม/i.test(province)) province = 'กรุงเทพมหานคร';
    rest = rest.slice(0, provMatch.index).trim();
  } else if (fallbackProvince) {
    province = stripAddrPrefix(fallbackProvince, 'province');
  }

  let district = '';
  const distMatch = rest.match(/(?:อำเภอ|อ\.|เขต)\s*([^\s,]+)/);
  if (distMatch) {
    district = distMatch[1].trim();
    rest = `${rest.slice(0, distMatch.index)} ${rest.slice(distMatch.index + distMatch[0].length)}`.trim();
  }

  let subdistrict = '';
  const subMatch = rest.match(/(?:ตำบล|ต\.|แขวง)\s*([^\s,]+)/);
  if (subMatch) {
    subdistrict = subMatch[1].trim();
    rest = `${rest.slice(0, subMatch.index)} ${rest.slice(subMatch.index + subMatch[0].length)}`.trim();
  }

  let moo = '';
  const mooMatch = rest.match(/(?:หมู่ที่|หมู่|ม\.)\s*(\d+[^\s,]*)/);
  if (mooMatch) {
    moo = mooMatch[1].trim();
    rest = `${rest.slice(0, mooMatch.index)} ${rest.slice(mooMatch.index + mooMatch[0].length)}`.trim();
  }

  const address_line = rest.replace(/\s+/g, ' ').trim();
  const street = parseStreetLine(address_line);
  return {
    house_no: street.house_no,
    building: street.building,
    soi: street.soi,
    road: street.road,
    address_line,
    moo,
    subdistrict,
    district,
    province,
    postal_code
  };
}
