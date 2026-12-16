const { stripThaiAdminPrefix } = require('./thaiAddress');

const RD_VAT_SOAP_URL = 'https://rdws.rd.go.th/serviceRD3/vatserviceRD3.asmx';
const RD_VAT_SOAP_ACTION = '"https://rdws.rd.go.th/serviceRD3/vatserviceRD3/Service"';
const RD_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const RD_CACHE_MAX = 500;
const rdCache = new Map();

function cleanRdField(val) {
  if (val === null || val === undefined) return '';
  const s = String(val)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s === '-' || s === 'null' || s === 'undefined') return '';
  return s;
}

function prefixIfMissing(val, prefix, checkRe) {
  const s = cleanRdField(val);
  if (!s) return '';
  return checkRe.test(s) ? s : `${prefix}${s}`;
}

function extractSoapTag(xml, tag) {
  const block = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`))?.[1] || '';
  const val = block.match(/<anyType[^>]*>([\s\S]*?)<\/anyType>/)?.[1] || '';
  return cleanRdField(val);
}

function parseRdVatSoapBranch(xml) {
  const nid = extractSoapTag(xml, 'vNID').replace(/\D/g, '');
  if (!nid) return null;

  const branchNumRaw = extractSoapTag(xml, 'vBranchNumber').replace(/\D/g, '');
  const branchInt = branchNumRaw === '' ? 0 : parseInt(branchNumRaw, 10) || 0;
  const branch_no = String(branchInt).padStart(5, '0');
  const branch_code = branchInt === 0 ? 'สำนักงานใหญ่' : `สาขาที่ ${branch_no}`;

  const branchTitle = extractSoapTag(xml, 'vBranchTitleName');
  const branchNameRaw = extractSoapTag(xml, 'vBranchName');
  const mainNameRaw = extractSoapTag(xml, 'vName');
  const branch_label = branchNameRaw || [branchTitle, mainNameRaw].filter(Boolean).join(' ') || branch_code;

  const address_no = extractSoapTag(xml, 'vHouseNumber').replace(/^(?:บ้านเลขที่|เลขที่)\s*/i, '');
  const address_building = [
    extractSoapTag(xml, 'vBuildingName'),
    prefixIfMissing(extractSoapTag(xml, 'vFloorNumber'), 'ชั้น ', /^(?:ชั้น|Fl)/i),
    prefixIfMissing(extractSoapTag(xml, 'vRoomNumber'), 'ห้อง ', /^(?:ห้อง|Rm)/i),
    prefixIfMissing(extractSoapTag(xml, 'vVillageName'), 'หมู่บ้าน', /^(?:หมู่บ้าน|ม\.|บ้าน)/i)
  ]
    .filter(Boolean)
    .join(' ');
  const address_moo = extractSoapTag(xml, 'vMooNumber').replace(/^(?:หมู่ที่|หมู่|ม\.)\s*/i, '');
  const address_soi = [
    extractSoapTag(xml, 'vSoiName').replace(/^(?:ซอย|ซ\.)\s*/i, ''),
    prefixIfMissing(extractSoapTag(xml, 'vYaek'), 'แยก ', /^แยก/i)
  ]
    .filter(Boolean)
    .join(' ');
  const address_road = extractSoapTag(xml, 'vStreetName').replace(/^(?:ถนน|ถ\.)\s*/i, '');

  const address_subdistrict = stripThaiAdminPrefix(extractSoapTag(xml, 'vThambol'), 'subdistrict');
  const address_district = stripThaiAdminPrefix(extractSoapTag(xml, 'vAmphur'), 'district');
  const province = stripThaiAdminPrefix(extractSoapTag(xml, 'vProvince'), 'province');
  const postal_code = extractSoapTag(xml, 'vPostCode').replace(/\D/g, '').slice(0, 5);

  const address_line = [
    address_no,
    address_building,
    address_soi ? `ซ.${address_soi}` : '',
    address_road ? `ถ.${address_road}` : ''
  ]
    .filter(Boolean)
    .join(' ');

  const isBkk = /กรุงเทพ/.test(province);
  const fullAddress = [
    address_no ? `เลขที่ ${address_no}` : '',
    address_building,
    address_moo ? `หมู่ ${address_moo}` : '',
    address_soi ? `ซอย${address_soi}` : '',
    address_road ? `ถนน${address_road}` : '',
    address_subdistrict ? `${isBkk ? 'แขวง' : 'ต.'}${address_subdistrict}` : '',
    address_district ? `${isBkk ? 'เขต' : 'อ.'}${address_district}` : '',
    province ? `${isBkk ? '' : 'จ.'}${province}` : '',
    postal_code
  ]
    .filter(Boolean)
    .join(' ');

  return {
    tax_id: nid,
    branch_int: branchInt,
    branch_no,
    branch_code,
    branch_label,
    address_line,
    address_no,
    address_building,
    address_moo,
    address_soi,
    address_road,
    address_subdistrict,
    address_district,
    province,
    postal_code,
    address: fullAddress
  };
}

async function fetchRdVatBranch(taxId, branchNo = 0) {
  const digits = String(taxId || '').replace(/\D/g, '');
  if (!/^\d{13}$/.test(digits)) return null;
  const bn = Math.max(0, parseInt(branchNo, 10) || 0);

  const body = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <Service xmlns="https://rdws.rd.go.th/serviceRD3/vatserviceRD3">
      <username>anonymous</username>
      <password>anonymous</password>
      <TIN>${digits}</TIN>
      <Name></Name>
      <ProvinceCode>0</ProvinceCode>
      <BranchNumber>${bn}</BranchNumber>
      <AmphurCode>0</AmphurCode>
    </Service>
  </soap:Body>
</soap:Envelope>`;

  try {
    const res = await fetch(RD_VAT_SOAP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: RD_VAT_SOAP_ACTION
      },
      body,
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return null;
    const xml = await res.text();
    return parseRdVatSoapBranch(xml);
  } catch {
    return null;
  }
}

function getRdCache(key) {
  const entry = rdCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    rdCache.delete(key);
    return null;
  }
  return entry.value;
}

function setRdCache(key, value) {
  if (rdCache.size >= RD_CACHE_MAX) {
    const oldest = rdCache.keys().next().value;
    if (oldest) rdCache.delete(oldest);
  }
  rdCache.set(key, { value, expiresAt: Date.now() + RD_CACHE_TTL_MS });
}

async function lookupRdVatBranches(taxId, { start = 0, limit = 15, branchNo = null } = {}) {
  const digits = String(taxId || '').replace(/\D/g, '');
  if (!/^\d{13}$/.test(digits)) {
    return { branches: [], has_more: false, next_start: 0 };
  }

  const safeStart = Math.max(0, parseInt(start, 10) || 0);
  const safeLimit = Math.min(25, Math.max(1, parseInt(limit, 10) || 15));
  const specificBn =
    branchNo !== null && branchNo !== undefined && String(branchNo).trim() !== ''
      ? Math.max(0, parseInt(String(branchNo).replace(/\D/g, ''), 10) || 0)
      : null;

  const cacheKey = `${digits}:${safeStart}:${safeLimit}:${specificBn ?? ''}`;
  const cached = getRdCache(cacheKey);
  if (cached) return cached;

  if (specificBn !== null) {
    const hit = await fetchRdVatBranch(digits, specificBn);
    const result = {
      branches: hit ? [hit] : [],
      has_more: false,
      next_start: 0
    };
    setRdCache(cacheKey, result);
    return result;
  }

  const branches = [];
  const end = safeStart + safeLimit;
  let consecutiveMisses = 0;
  let lastProbed = safeStart - 1;
  let stoppedEarly = false;

  for (let cursor = safeStart; cursor < end; cursor += 5) {
    const waveNums = [];
    for (let n = cursor; n < Math.min(cursor + 5, end); n++) {
      waveNums.push(n);
    }
    const waveResults = await Promise.all(waveNums.map((n) => fetchRdVatBranch(digits, n)));
    lastProbed = waveNums[waveNums.length - 1];

    if (cursor === 0) {
      const hasSubBranchInFirstWave = waveResults.slice(1).some(Boolean);
      if (!hasSubBranchInFirstWave) {
        if (waveResults[0]) branches.push(waveResults[0]);
        stoppedEarly = true;
        break;
      }
    }

    for (const item of waveResults) {
      if (item) {
        branches.push(item);
        consecutiveMisses = 0;
      } else {
        consecutiveMisses++;
      }
    }

    if (consecutiveMisses >= 3) {
      stoppedEarly = true;
      break;
    }
  }

  const has_more = !stoppedEarly && lastProbed === end - 1 && branches.length > 0;
  const result = {
    branches,
    has_more,
    next_start: has_more ? lastProbed + 1 : 0
  };
  setRdCache(cacheKey, result);
  return result;
}

async function hasMultipleRdBranches(taxId) {
  const digits = String(taxId || '').replace(/\D/g, '');
  if (!/^\d{13}$/.test(digits)) {
    return { has_branches: false, sample_branches: [] };
  }
  const cacheKey = `multi:${digits}`;
  const cached = getRdCache(cacheKey);
  if (cached) return cached;

  const [b0, b1] = await Promise.all([fetchRdVatBranch(digits, 0), fetchRdVatBranch(digits, 1)]);
  const result = {
    has_branches: Boolean(b1),
    sample_branches: [b0, b1].filter(Boolean)
  };
  setRdCache(cacheKey, result);
  return result;
}

module.exports = {
  fetchRdVatBranch,
  lookupRdVatBranches,
  hasMultipleRdBranches
};
