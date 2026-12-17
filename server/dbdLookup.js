const { findPostalCode, stripThaiAdminPrefix } = require('./thaiAddress');

const DBD_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DBD_CACHE_MAX = 500;
const DEFAULT_DBD_MIN_DELAY_MS = 1200;
const dbdCache = new Map();
const inFlight = new Map();
let nextDbdSlotAt = 0;
let dbdQueue = Promise.resolve();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function scheduleDbdRequest(minDelayMs, task) {
  const delay = Math.max(0, Number(minDelayMs) || 0);
  const run = dbdQueue.then(async () => {
    const waitMs = Math.max(0, nextDbdSlotAt - Date.now());
    if (waitMs > 0) await sleep(waitMs);
    nextDbdSlotAt = Date.now() + delay;
    return task();
  });
  dbdQueue = run.catch(() => {});
  return run;
}

function normalizeTaxIdDigits(raw = '') {
  return String(raw || '').replace(/\D/g, '');
}

function cleanField(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).replace(/\s+/g, ' ').trim();
  if (!s || s === '-' || s === 'null' || s === 'undefined') return '';
  return s;
}

function prefixIfMissing(val, prefix, checkRe) {
  const s = cleanField(val);
  if (!s) return '';
  return checkRe.test(s) ? s : `${prefix}${s}`;
}

function composeStreetLine({ address_no = '', address_building = '', address_soi = '', address_road = '' } = {}) {
  const houseNo = cleanField(address_no).replace(/^(?:บ้านเลขที่|เลขที่)\s*/i, '');
  const building = cleanField(address_building);
  const soi = cleanField(address_soi).replace(/^(?:ซอย|ซ\.)\s*/i, '');
  const road = cleanField(address_road).replace(/^(?:ถนน|ถ\.)\s*/i, '');

  return [
    houseNo,
    building,
    soi ? `ซ.${soi}` : '',
    road ? `ถ.${road}` : ''
  ]
    .filter(Boolean)
    .join(' ');
}

function mapDbdOrgType(juristicType = '') {
  const t = cleanField(juristicType);
  if (/มหาชน/.test(t)) return 'บริษัทมหาชนจำกัด';
  if (/บริษัทจำกัด/.test(t)) return 'บริษัทจำกัด';
  if (/ห้างหุ้นส่วน/.test(t)) return 'ห้างหุ้นส่วนจำกัด';
  return t || 'บริษัทจำกัด';
}

function parseNullableNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function formatDbdRegisterDate(raw = '') {
  const d = normalizeTaxIdDigits(raw);
  if (d.length === 8) {
    return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
  }
  return cleanField(raw);
}

/**
 * Parse a DBD Open API `v1/juristic_person/{id}` payload into PPIT partner fields & metadata.
 */
function parseDbdJuristicResponse(payload) {
  if (!payload || String(payload?.status?.code || '') !== '1000') return null;
  if (!Array.isArray(payload.data) || payload.data.length === 0) return null;

  const jp = payload.data[0]?.['cd:OrganizationJuristicPerson'] || payload.data[0];
  if (!jp || typeof jp !== 'object') return null;

  const tax_id = normalizeTaxIdDigits(jp['cd:OrganizationJuristicID']);
  const name = cleanField(jp['cd:OrganizationJuristicNameTH']);
  if (!name && !tax_id) return null;

  const name_en = cleanField(jp['cd:OrganizationJuristicNameEN']);
  const juristic_type = cleanField(jp['cd:OrganizationJuristicType']);
  const status = cleanField(jp['cd:OrganizationJuristicStatus']);
  const is_active_juristic = !/เลิก|ร้าง|พิทักษ์ทรัพย์|ล้มละลาย/.test(status);
  const branch_code = cleanField(jp['cd:OrganizationJuristicBranchName']) || 'สำนักงานใหญ่';
  const register_date = formatDbdRegisterDate(jp['cd:OrganizationJuristicRegisterDate']);
  const register_capital = parseNullableNumber(jp['cd:OrganizationJuristicRegisterCapital']);
  const paid_up_capital = parseNullableNumber(jp['cd:OrganizationJuristicPaidUpCapital']);

  const rawObjective = jp['cd:OrganizationJuristicObjective']?.['td:JuristicObjective'];
  const objItem = Array.isArray(rawObjective) ? rawObjective[0] : rawObjective || {};
  const tsic_code = cleanField(objItem['td:JuristicObjectiveCode']);
  const business_objective = cleanField(objItem['td:JuristicObjectiveTextTH']);
  const business_objective_en = cleanField(objItem['td:JuristicObjectiveTextEN']);

  const rawAddr = jp['cd:OrganizationJuristicAddress'];
  const addrWrap = Array.isArray(rawAddr) ? rawAddr[0] : rawAddr;
  const addr = addrWrap?.['cr:AddressType'] || addrWrap || {};

  const address_no = cleanField(addr['cd:AddressNo']).replace(/^(?:บ้านเลขที่|เลขที่)\s*/i, '');
  const address_building = [
    cleanField(addr['cd:Building']),
    prefixIfMissing(addr['cd:Floor'], 'ชั้น ', /^(?:ชั้น|Fl)/i),
    prefixIfMissing(addr['cd:RoomNo'], 'ห้อง ', /^(?:ห้อง|Rm)/i),
    prefixIfMissing(addr['cd:Village'], 'หมู่บ้าน', /^(?:หมู่บ้าน|ม\.|บ้าน)/i)
  ]
    .filter(Boolean)
    .join(' ');
  const address_moo = cleanField(addr['cd:Moo']).replace(/^(?:หมู่ที่|หมู่|ม\.)\s*/i, '');
  const address_soi = [
    cleanField(addr['cd:Soi']).replace(/^(?:ซอย|ซ\.)\s*/i, ''),
    prefixIfMissing(addr['cd:Yaek'], 'แยก ', /^แยก/i),
    prefixIfMissing(addr['cd:Trok'], 'ตรอก', /^ตรอก/i)
  ]
    .filter(Boolean)
    .join(' ');
  const address_road = cleanField(addr['cd:Road']).replace(/^(?:ถนน|ถ\.)\s*/i, '');

  const address_subdistrict = stripThaiAdminPrefix(
    addr['cd:CitySubDivision']?.['cr:CitySubDivisionTextTH'],
    'subdistrict'
  );
  const address_district = stripThaiAdminPrefix(addr['cd:City']?.['cr:CityTextTH'], 'district');
  const province = stripThaiAdminPrefix(addr['cd:CountrySubDivision']?.['cr:CountrySubDivisionTextTH'], 'province');
  const postal_code = findPostalCode({
    province,
    district: address_district,
    subdistrict: address_subdistrict
  });
  const address_line =
    composeStreetLine({ address_no, address_building, address_soi, address_road }) ||
    cleanField(addr['cd:Address']);

  return {
    data: {
      tax_id,
      name,
      name_en,
      sector: 'private',
      org_type: mapDbdOrgType(juristic_type),
      branch_code,
      dbd_status: status,
      register_date,
      register_capital,
      paid_up_capital,
      tsic_code,
      business_objective,
      address_line,
      address_no,
      address_building,
      address_moo,
      address_soi,
      address_road,
      address_subdistrict,
      address_district,
      province,
      postal_code
    },
    meta: {
      name_en,
      juristic_type,
      status,
      is_active_juristic,
      register_date,
      register_capital,
      paid_up_capital,
      tsic_code,
      business_objective,
      business_objective_en
    }
  };
}

function setCachedResult(taxId, value) {
  if (dbdCache.size >= DBD_CACHE_MAX) {
    const oldestKey = dbdCache.keys().next().value;
    if (oldestKey) dbdCache.delete(oldestKey);
  }
  dbdCache.set(taxId, { value, expiresAt: Date.now() + DBD_CACHE_TTL_MS });
}

function getCachedResult(taxId) {
  const hit = dbdCache.get(taxId);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    dbdCache.delete(taxId);
    return null;
  }
  return hit.value;
}

/**
 * Look up a 13-digit Thai juristic person ID against DBD Open API.
 * Uses caching, in-flight deduplication, government 0994 short-circuit, and WAF-safe error handling.
 */
async function lookupDbdByTaxId(
  rawTaxId,
  { fetchImpl = globalThis.fetch, timeoutMs = 8000, forceRefresh = false, delayMs = DEFAULT_DBD_MIN_DELAY_MS } = {}
) {
  const taxId = normalizeTaxIdDigits(rawTaxId);
  if (!/^\d{13}$/.test(taxId)) {
    return {
      found: false,
      invalid: true,
      source: 'dbd',
      data: null,
      meta: null,
      message: 'กรุณาระบุเลขผู้เสียภาษี 13 หลักให้ครบถ้วน'
    };
  }

  if (taxId.startsWith('0994')) {
    return {
      found: false,
      is_government_tax_id: true,
      source: 'dbd',
      data: null,
      meta: null,
      message:
        'เลขผู้เสียภาษีขึ้นต้นด้วย 0994 เป็นหน่วยงานราชการ/องค์กรของรัฐ ซึ่งไม่ได้จดทะเบียนในฐานข้อมูลกรมพัฒนาธุรกิจการค้า (DBD) กรุณากรอกข้อมูลด้วยตนเอง'
    };
  }

  const useCache = fetchImpl === globalThis.fetch;
  if (useCache && !forceRefresh) {
    const cached = getCachedResult(taxId);
    if (cached) return cached;
    if (inFlight.has(taxId)) return inFlight.get(taxId);
  } else if (useCache && forceRefresh && inFlight.has(taxId)) {
    return inFlight.get(taxId);
  }

  const fetchOnce = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetchImpl(`https://openapi.dbd.go.th/api/v1/juristic_person/${taxId}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'PPIT-Doc/1.0'
        },
        signal: controller.signal
      });
      const text = await resp.text();
      return { ok: resp.ok, status: resp.status, text };
    } catch (err) {
      return { ok: false, status: 0, text: '', error: err };
    } finally {
      clearTimeout(timer);
    }
  };

  const runFetch = async () => {
    const effectiveDelay = useCache ? Math.max(300, Number(delayMs) || DEFAULT_DBD_MIN_DELAY_MS) : 0;
    let res = useCache ? await scheduleDbdRequest(effectiveDelay, fetchOnce) : await fetchOnce();

    if (!res.ok && useCache) {
      await sleep(2500);
      res = await scheduleDbdRequest(effectiveDelay, fetchOnce);
    }

    if (!res.ok) {
      return {
        found: false,
        upstream_unavailable: true,
        source: 'dbd',
        data: null,
        meta: null,
        message:
          'ไม่สามารถเชื่อมต่อฐานข้อมูลกรมพัฒนาธุรกิจการค้า (DBD) ได้ชั่วคราว กรุณาลองใหม่อีกครั้งในอีกสักครู่ หรือกรอกข้อมูลด้วยตนเอง'
      };
    }

    let payload = null;
    try {
      payload = JSON.parse(res.text);
    } catch {
      return {
        found: false,
        upstream_unavailable: true,
        source: 'dbd',
        data: null,
        meta: null,
        message:
          'ระบบกรมพัฒนาธุรกิจการค้า (DBD) ตอบกลับในรูปแบบที่ไม่ใช่ข้อมูล JSON กรุณาลองใหม่อีกครั้ง หรือกรอกข้อมูลด้วยตนเอง'
      };
    }

    if (String(payload?.status?.code || '') === '1004') {
      const notFoundRes = {
        found: false,
        source: 'dbd',
        data: null,
        meta: null,
        message: 'ไม่พบข้อมูลนิติบุคคลนี้ในฐานข้อมูลกรมพัฒนาธุรกิจการค้า (DBD) กรุณากรอกข้อมูลด้วยตนเอง'
      };
      if (useCache) setCachedResult(taxId, notFoundRes);
      return notFoundRes;
    }

    const parsed = parseDbdJuristicResponse(payload);
    if (!parsed) {
      const fallbackRes = {
        found: false,
        source: 'dbd',
        data: null,
        meta: null,
        message: 'ไม่พบข้อมูลนิติบุคคลนี้ในฐานข้อมูลกรมพัฒนาธุรกิจการค้า (DBD) กรุณากรอกข้อมูลด้วยตนเอง'
      };
      if (useCache) setCachedResult(taxId, fallbackRes);
      return fallbackRes;
    }

    const successRes = {
      found: true,
      source: 'dbd',
      data: parsed.data,
      meta: parsed.meta,
      message: 'พบข้อมูลนิติบุคคลจากกรมพัฒนาธุรกิจการค้า (DBD)'
    };
    if (useCache) setCachedResult(taxId, successRes);
    return successRes;
  };

  if (!useCache) return runFetch();

  const promise = runFetch().finally(() => {
    inFlight.delete(taxId);
  });
  inFlight.set(taxId, promise);
  return promise;
}

module.exports = {
  normalizeTaxIdDigits,
  parseDbdJuristicResponse,
  lookupDbdByTaxId
};
