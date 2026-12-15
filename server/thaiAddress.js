const rawZipData = require('thai-data/data.json');

const zipIndex = new Map();
const exactZipByAdmin = new Map();
const districtZipByAdmin = new Map();

function stripThaiAdminPrefix(val = '', type = '') {
  const s = String(val || '').trim();
  if (!s) return '';
  if (type === 'province') {
    const clean = s.replace(/^(?:จังหวัด|จ\.)\s*/i, '').trim();
    return /กรุงเทพ|กทม/i.test(clean) ? 'กรุงเทพมหานคร' : clean;
  }
  if (type === 'district') return s.replace(/^(?:เขต|อำเภอ|อ\.)\s*/i, '').trim();
  if (type === 'subdistrict') return s.replace(/^(?:แขวง|ตำบล|ต\.)\s*/i, '').trim();
  return s;
}

function normAdminKey(val = '', type = '') {
  return stripThaiAdminPrefix(val, type).replace(/\s+/g, '');
}

function buildZipIndex() {
  if (zipIndex.size > 0) return;

  for (const item of rawZipData) {
    const zip = String(item?.zipCode || '').trim();
    if (!/^\d{5}$/.test(zip)) continue;

    const provinceById = new Map();
    for (const p of item.provinceList || []) {
      const pid = String(p?.provinceId || '').trim();
      const pname = String(p?.provinceName || '').trim();
      if (pid && pname) provinceById.set(pid, pname);
    }

    const districtById = new Map();
    for (const d of item.districtList || []) {
      const did = String(d?.districtId || '').trim();
      const pid = String(d?.provinceId || d?.proviceId || '').trim();
      const dname = String(d?.districtName || '').trim();
      if (did && dname) {
        districtById.set(did, {
          district: dname,
          province: provinceById.get(pid) || ''
        });
      }
    }

    const seen = new Set();
    const entries = [];
    for (const s of item.subDistrictList || []) {
      const sname = String(s?.subDistrictName || '').trim();
      const did = String(s?.districtId || '').trim();
      const pid = String(s?.provinceId || '').trim();
      const dInfo = districtById.get(did);
      const province = provinceById.get(pid) || dInfo?.province || '';
      const district = dInfo?.district || '';
      if (!province || !district || !sname) continue;
      const key = `${province}|${district}|${sname}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({ province, district, subdistrict: sname });

      const np = normAdminKey(province, 'province');
      const nd = normAdminKey(district, 'district');
      const ns = normAdminKey(sname, 'subdistrict');
      if (np && nd && ns && !exactZipByAdmin.has(`${np}|${nd}|${ns}`)) {
        exactZipByAdmin.set(`${np}|${nd}|${ns}`, zip);
      }
      if (np && nd && !districtZipByAdmin.has(`${np}|${nd}`)) {
        districtZipByAdmin.set(`${np}|${nd}`, zip);
      }
    }

    // Fallback in case subDistrictList was empty
    if (entries.length === 0) {
      for (const [, dInfo] of districtById) {
        if (!dInfo.province || !dInfo.district) continue;
        const key = `${dInfo.province}|${dInfo.district}|`;
        if (!seen.has(key)) {
          seen.add(key);
          entries.push({ province: dInfo.province, district: dInfo.district, subdistrict: '' });
          const np = normAdminKey(dInfo.province, 'province');
          const nd = normAdminKey(dInfo.district, 'district');
          if (np && nd && !districtZipByAdmin.has(`${np}|${nd}`)) {
            districtZipByAdmin.set(`${np}|${nd}`, zip);
          }
        }
      }
    }

    entries.sort(
      (a, b) =>
        a.province.localeCompare(b.province, 'th') ||
        a.district.localeCompare(b.district, 'th') ||
        a.subdistrict.localeCompare(b.subdistrict, 'th')
    );

    const provinces = [...new Set(entries.map((e) => e.province).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'th')
    );
    const districts = [...new Set(entries.map((e) => e.district).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'th')
    );

    zipIndex.set(zip, {
      postal_code: zip,
      provinces,
      districts,
      entries
    });
  }
}

buildZipIndex();

/**
 * Look up Thailand provinces, districts/khet, and subdistricts/khwaeng by 5-digit postal code.
 */
function lookupByPostalCode(code) {
  const normalized = String(code || '').trim();
  if (!/^\d{5}$/.test(normalized)) {
    return { found: false, postal_code: normalized, provinces: [], districts: [], entries: [] };
  }
  const hit = zipIndex.get(normalized);
  if (!hit) {
    return { found: false, postal_code: normalized, provinces: [], districts: [], entries: [] };
  }
  return { found: true, ...hit };
}

/**
 * Reverse-look up a 5-digit Thai postal code from province, district/khet, and subdistrict/khwaeng.
 */
function findPostalCode({ province = '', district = '', subdistrict = '' } = {}) {
  const p = normAdminKey(province, 'province');
  const d = normAdminKey(district, 'district');
  const s = normAdminKey(subdistrict, 'subdistrict');
  if (p && d && s && exactZipByAdmin.has(`${p}|${d}|${s}`)) {
    return exactZipByAdmin.get(`${p}|${d}|${s}`);
  }
  if (p && d && districtZipByAdmin.has(`${p}|${d}`)) {
    return districtZipByAdmin.get(`${p}|${d}`);
  }
  return '';
}

module.exports = { lookupByPostalCode, findPostalCode, stripThaiAdminPrefix };
