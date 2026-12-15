import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../api';
import { composeStreetLine, formatThaiAddress, isBangkokProvince, stripAddrPrefix } from '../utils/address';

const postalCache = new Map();

function buildNormalized(value) {
  return {
    house_no: value?.house_no || '',
    building: value?.building || '',
    moo: value?.moo || '',
    soi: value?.soi || '',
    road: value?.road || '',
    address_line: value?.address_line || '',
    subdistrict: value?.subdistrict || '',
    district: value?.district || '',
    province: value?.province || '',
    postal_code: value?.postal_code || ''
  };
}

function uniqueSorted(list) {
  return [...new Set(list.filter(Boolean))];
}

function applyPostalAutoFill(cur, data) {
  if (!data?.found) return cur;
  const provinces = data.provinces || [];
  const entries = data.entries || [];

  const cleanCurProv = stripAddrPrefix(cur.province, 'province');
  const nextProvince =
    provinces.length === 1
      ? provinces[0]
      : provinces.includes(cleanCurProv)
      ? cleanCurProv
      : '';

  const provEntries = nextProvince
    ? entries.filter((e) => e.province === nextProvince)
    : entries;
  const districts = uniqueSorted(provEntries.map((e) => e.district));

  const cleanCurDist = stripAddrPrefix(cur.district, 'district');
  const nextDistrict =
    districts.length === 1
      ? districts[0]
      : districts.includes(cleanCurDist)
      ? cleanCurDist
      : '';

  const distEntries = nextDistrict
    ? provEntries.filter((e) => e.district === nextDistrict)
    : [];
  const subdistricts = uniqueSorted(distEntries.map((e) => e.subdistrict));

  const cleanCurSub = stripAddrPrefix(cur.subdistrict, 'subdistrict');
  const nextSubdistrict =
    subdistricts.length === 1
      ? subdistricts[0]
      : subdistricts.includes(cleanCurSub)
      ? cleanCurSub
      : '';

  return {
    ...cur,
    province: nextProvince,
    district: nextDistrict,
    subdistrict: nextSubdistrict
  };
}

export default function ThaiAddressFields({
  value = {},
  onChange,
  disabled = false,
  multilinePreview = false,
  previewLabel = '',
  idPrefix = 'addr',
  compact = false
}) {
  const normalized = buildNormalized(value);
  const zip = normalized.postal_code.trim();
  const isFiveDigitZip = /^\d{5}$/.test(zip);

  const [lookup, setLookup] = useState(() => (isFiveDigitZip ? postalCache.get(zip) || null : null));
  const [loadingZip, setLoadingZip] = useState(false);

  const latestValueRef = useRef(normalized);
  latestValueRef.current = normalized;

  const pendingAutoFillZipRef = useRef('');

  useEffect(() => {
    if (!isFiveDigitZip) {
      setLookup(null);
      setLoadingZip(false);
      return;
    }

    const cached = postalCache.get(zip);
    if (cached) {
      setLookup(cached);
      setLoadingZip(false);
      if (pendingAutoFillZipRef.current === zip && cached.found) {
        pendingAutoFillZipRef.current = '';
        const filled = applyPostalAutoFill(latestValueRef.current, cached);
        onChange?.(filled);
      }
      return;
    }

    let active = true;
    setLoadingZip(true);
    apiRequest(`/api/thai-address/postal/${zip}`)
      .then((res) => {
        if (!active) return;
        const data = {
          found: Boolean(res.found),
          postal_code: res.postal_code || zip,
          provinces: res.provinces || [],
          districts: res.districts || [],
          entries: res.entries || []
        };
        postalCache.set(zip, data);
        setLookup(data);
        if (pendingAutoFillZipRef.current === zip && data.found) {
          pendingAutoFillZipRef.current = '';
          const filled = applyPostalAutoFill(latestValueRef.current, data);
          onChange?.(filled);
        } else if (pendingAutoFillZipRef.current === zip) {
          pendingAutoFillZipRef.current = '';
        }
      })
      .catch(() => {
        if (!active) return;
        setLookup(null);
        if (pendingAutoFillZipRef.current === zip) {
          pendingAutoFillZipRef.current = '';
        }
      })
      .finally(() => {
        if (active) setLoadingZip(false);
      });

    return () => {
      active = false;
    };
  }, [zip, isFiveDigitZip]);

  const provinceOptions = useMemo(() => {
    if (!lookup?.found) return [];
    return lookup.provinces || [];
  }, [lookup]);

  const districtOptions = useMemo(() => {
    if (!lookup?.found) return [];
    const entries = lookup.entries || [];
    const cleanProv = stripAddrPrefix(normalized.province, 'province');
    const filtered = cleanProv ? entries.filter((e) => e.province === cleanProv) : entries;
    return uniqueSorted(filtered.map((e) => e.district));
  }, [lookup, normalized.province]);

  const subdistrictOptions = useMemo(() => {
    if (!lookup?.found) return [];
    const entries = lookup.entries || [];
    const cleanProv = stripAddrPrefix(normalized.province, 'province');
    const cleanDist = stripAddrPrefix(normalized.district, 'district');
    const filtered = entries.filter(
      (e) => (!cleanProv || e.province === cleanProv) && (!cleanDist || e.district === cleanDist)
    );
    return uniqueSorted(filtered.map((e) => e.subdistrict));
  }, [lookup, normalized.province, normalized.district]);

  const isBkk = isBangkokProvince(normalized.province || provinceOptions[0] || '');
  const preview = formatThaiAddress(normalized, { multiline: multilinePreview });

  function updateField(field, val) {
    const next = {
      ...latestValueRef.current,
      [field]: val
    };
    if (['house_no', 'building', 'soi', 'road'].includes(field)) {
      next.address_line = composeStreetLine(next);
    }
    onChange?.(next);
  }

  function handlePostalChange(rawVal) {
    const cleanZip = rawVal.replace(/[^\d]/g, '').slice(0, 5);
    if (cleanZip.length === 5) {
      pendingAutoFillZipRef.current = cleanZip;
      const cached = postalCache.get(cleanZip);
      if (cached?.found) {
        pendingAutoFillZipRef.current = '';
        const filled = applyPostalAutoFill({ ...latestValueRef.current, postal_code: cleanZip }, cached);
        setLookup(cached);
        onChange?.(filled);
        return;
      }
    } else {
      pendingAutoFillZipRef.current = '';
    }
    updateField('postal_code', cleanZip);
  }

  function handleProvinceSelect(nextProv) {
    if (!lookup?.found) {
      updateField('province', nextProv);
      return;
    }
    const provEntries = (lookup.entries || []).filter((e) => e.province === nextProv);
    const dists = uniqueSorted(provEntries.map((e) => e.district));
    const nextDist = dists.length === 1 ? dists[0] : '';
    const subs = nextDist
      ? uniqueSorted(provEntries.filter((e) => e.district === nextDist).map((e) => e.subdistrict))
      : [];
    const nextSub = subs.length === 1 ? subs[0] : '';
    onChange?.({
      ...latestValueRef.current,
      province: nextProv,
      district: nextDist,
      subdistrict: nextSub
    });
  }

  function handleDistrictSelect(nextDist) {
    if (!lookup?.found) {
      updateField('district', nextDist);
      return;
    }
    const cleanProv = stripAddrPrefix(latestValueRef.current.province, 'province');
    const subs = uniqueSorted(
      (lookup.entries || [])
        .filter((e) => (!cleanProv || e.province === cleanProv) && e.district === nextDist)
        .map((e) => e.subdistrict)
    );
    const nextSub = subs.length === 1 ? subs[0] : '';
    onChange?.({
      ...latestValueRef.current,
      district: nextDist,
      subdistrict: nextSub
    });
  }

  const inputCls = compact
    ? 'w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 focus:ring-2 focus:ring-indigo-500 focus:outline-none'
    : 'w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 focus:ring-2 focus:ring-indigo-500 focus:outline-none';

  const useZipDropdowns = isFiveDigitZip && lookup?.found && provinceOptions.length > 0;
  const cleanCurProv = stripAddrPrefix(normalized.province, 'province');
  const cleanCurDist = stripAddrPrefix(normalized.district, 'district');
  const cleanCurSub = stripAddrPrefix(normalized.subdistrict, 'subdistrict');

  const totalUniqueSubdistricts = useMemo(() => {
    if (!lookup?.found) return 0;
    return uniqueSorted((lookup.entries || []).map((e) => e.subdistrict)).length;
  }, [lookup]);

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className={`grid grid-cols-1 sm:grid-cols-12 ${compact ? 'gap-2' : 'gap-3'}`}>
        <div className="sm:col-span-3">
          <label htmlFor={`${idPrefix}-no`} className="block text-xs font-medium text-slate-700 mb-1">
            เลขที่
          </label>
          <input
            id={`${idPrefix}-no`}
            type="text"
            autoComplete="address-line1"
            disabled={disabled}
            value={normalized.house_no}
            onChange={(e) => updateField('house_no', e.target.value)}
            placeholder="เช่น 125/83"
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${idPrefix}-moo`} className="block text-xs font-medium text-slate-700 mb-1">
            หมู่ที่
          </label>
          <input
            id={`${idPrefix}-moo`}
            type="text"
            disabled={disabled}
            value={normalized.moo}
            onChange={(e) => updateField('moo', e.target.value)}
            placeholder="เช่น 5"
            className={inputCls}
          />
        </div>
        <div className="sm:col-span-7">
          <label htmlFor={`${idPrefix}-building`} className="block text-xs font-medium text-slate-700 mb-1">
            อาคาร / หมู่บ้าน
          </label>
          <input
            id={`${idPrefix}-building`}
            type="text"
            autoComplete="address-line2"
            disabled={disabled}
            value={normalized.building}
            onChange={(e) => updateField('building', e.target.value)}
            placeholder="เช่น อาคารเอ ชั้น 5 / หมู่บ้าน..."
            className={inputCls}
          />
        </div>
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? 'gap-2' : 'gap-3'}`}>
        <div>
          <label htmlFor={`${idPrefix}-soi`} className="block text-xs font-medium text-slate-700 mb-1">
            ซอย
          </label>
          <input
            id={`${idPrefix}-soi`}
            type="text"
            disabled={disabled}
            value={normalized.soi}
            onChange={(e) => updateField('soi', e.target.value)}
            placeholder="เช่น ลาดพร้าว 15"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-road`} className="block text-xs font-medium text-slate-700 mb-1">
            ถนน
          </label>
          <input
            id={`${idPrefix}-road`}
            type="text"
            disabled={disabled}
            value={normalized.road}
            onChange={(e) => updateField('road', e.target.value)}
            placeholder="เช่น ศรีชมชื่น"
            className={inputCls}
          />
        </div>
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${compact ? 'gap-2' : 'gap-3'}`}>
        <div>
          <label htmlFor={`${idPrefix}-postal`} className="block text-xs font-medium text-slate-700 mb-1">
            รหัสไปรษณีย์
          </label>
          <input
            id={`${idPrefix}-postal`}
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            disabled={disabled}
            value={normalized.postal_code}
            onChange={(e) => handlePostalChange(e.target.value)}
            placeholder="พิมพ์ 5 หลัก เช่น 41000"
            className={`${inputCls} font-mono`}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-province`} className="block text-xs font-medium text-slate-700 mb-1">
            จังหวัด
          </label>
          {useZipDropdowns ? (
            <select
              id={`${idPrefix}-province`}
              autoComplete="address-level1"
              disabled={disabled}
              value={cleanCurProv}
              onChange={(e) => handleProvinceSelect(e.target.value)}
              className={inputCls}
            >
              <option value="">-- เลือกจังหวัด --</option>
              {cleanCurProv && !provinceOptions.includes(cleanCurProv) && (
                <option value={cleanCurProv}>{cleanCurProv} (ค่าเดิม)</option>
              )}
              {provinceOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-province`}
              type="text"
              autoComplete="address-level1"
              disabled={disabled}
              value={normalized.province}
              onChange={(e) => updateField('province', e.target.value)}
              placeholder="เช่น อุดรธานี"
              className={inputCls}
            />
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-district`} className="block text-xs font-medium text-slate-700 mb-1">
            {isBkk ? 'เขต' : 'อำเภอ / เขต'}
          </label>
          {useZipDropdowns && districtOptions.length > 0 ? (
            <select
              id={`${idPrefix}-district`}
              autoComplete="address-level2"
              disabled={disabled}
              value={cleanCurDist}
              onChange={(e) => handleDistrictSelect(e.target.value)}
              className={inputCls}
            >
              <option value="">{`-- เลือก${isBkk ? 'เขต' : 'อำเภอ/เขต'} --`}</option>
              {cleanCurDist && !districtOptions.includes(cleanCurDist) && (
                <option value={cleanCurDist}>{cleanCurDist} (ค่าเดิม)</option>
              )}
              {districtOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-district`}
              type="text"
              autoComplete="address-level2"
              disabled={disabled}
              value={normalized.district}
              onChange={(e) => updateField('district', e.target.value)}
              placeholder={isBkk ? 'เช่น คลองเตย' : 'เช่น เมืองอุดรธานี'}
              className={inputCls}
            />
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-subdistrict`} className="block text-xs font-medium text-slate-700 mb-1">
            {isBkk ? 'แขวง' : 'ตำบล / แขวง'}
          </label>
          {useZipDropdowns && subdistrictOptions.length > 0 ? (
            <select
              id={`${idPrefix}-subdistrict`}
              autoComplete="address-level3"
              disabled={disabled}
              value={cleanCurSub}
              onChange={(e) => updateField('subdistrict', e.target.value)}
              className={inputCls}
            >
              <option value="">{`-- เลือก${isBkk ? 'แขวง' : 'ตำบล/แขวง'} --`}</option>
              {cleanCurSub && !subdistrictOptions.includes(cleanCurSub) && (
                <option value={cleanCurSub}>{cleanCurSub} (ค่าเดิม)</option>
              )}
              {subdistrictOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-subdistrict`}
              type="text"
              autoComplete="address-level3"
              disabled={disabled}
              value={normalized.subdistrict}
              onChange={(e) => updateField('subdistrict', e.target.value)}
              placeholder={isBkk ? 'เช่น คลองเตย' : 'เช่น หมากแข้ง'}
              className={inputCls}
            />
          )}
        </div>
      </div>

      {isFiveDigitZip && (
        <div className="text-[11px]">
          {loadingZip ? (
            <span className="text-slate-500">กำลังค้นหาข้อมูลรหัสไปรษณีย์ {zip}...</span>
          ) : lookup?.found ? (
            <span className="text-emerald-700 font-medium">
              พบข้อมูลรหัส {zip}: {provinceOptions.join(', ')} ({districtOptions.length} {isBkk ? 'เขต' : 'อำเภอ'} •{' '}
              {totalUniqueSubdistricts} {isBkk ? 'แขวง' : 'ตำบล'})
            </span>
          ) : (
            <span className="text-amber-700">
              ไม่พบรหัสไปรษณีย์ {zip} ในฐานข้อมูล (สามารถพิมพ์จังหวัด อำเภอ/เขต และตำบล/แขวงเองได้)
            </span>
          )}
        </div>
      )}

      {previewLabel && preview && (
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
          <div className="text-[11px] font-semibold text-slate-500 mb-0.5">{previewLabel}</div>
          <div className="whitespace-pre-line font-medium text-slate-800">{preview}</div>
        </div>
      )}
    </div>
  );
}
