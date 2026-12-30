import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, MapPin, Phone, UserCheck, X } from 'lucide-react';
import { apiRequest } from '../api';
import { formatThaiAddress } from '../utils/address';
import { fetchCentralPartners, fetchSalePartners, subscribeCentralUpdate } from '../utils/centralData';


export function buildPartnerFullAddress(p = {}, multiline = false) {
  if (!p) return '';
  if (
    p.address_no ||
    p.address_building ||
    p.address_soi ||
    p.address_road ||
    p.address_line ||
    p.address_moo ||
    p.address_subdistrict ||
    p.address_district ||
    p.postal_code
  ) {
    const formatted = formatThaiAddress(
      {
        house_no: p.address_no || '',
        building: p.address_building || '',
        soi: p.address_soi || '',
        road: p.address_road || '',
        address_line: p.address_line || '',
        moo: p.address_moo || '',
        subdistrict: p.address_subdistrict || '',
        district: p.address_district || '',
        province: p.province || '',
        postal_code: p.postal_code || ''
      },
      { multiline }
    );
    if (formatted) return formatted;
  }
  return [p.address, p.province && !String(p.address || '').includes(p.province) ? p.province : '']
    .filter(Boolean)
    .join(' ')
    .trim();
}

export default function PartnerPicker({
  scope = 'doc', // 'doc' | 'sale'
  partners: externalPartners = null,
  selectedPartnerId = '',
  textValue = '',
  onTextChange,
  onSelectPartner,
  onSelectContact,
  apiBase = null,
  label = 'หน่วยงาน / คู่ค้า',
  placeholder = 'พิมพ์ชื่อ รหัสคู่ค้า หรือจังหวัด เพื่อค้นหา...',
  required = false,
  quickPrefixes = [],
  compact = false,
  hideTextInput = false
}) {
  const [internalPartners, setInternalPartners] = useState([]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedDetail, setSelectedDetail] = useState(null);
  const wrapRef = useRef(null);

  const resolvedApiBase =
    apiBase ||
    (typeof window !== 'undefined' && (window.location.pathname.startsWith('/sale') || document.body.dataset.ppitWorkspace === 'sale')
      ? '/api/sale/partners'
      : '/api/partners');
  const isSalePartners = resolvedApiBase === '/api/sale/partners';

  const partners = externalPartners ?? internalPartners;

  useEffect(() => {
    if (externalPartners !== null) return undefined;
    let active = true;
    const fetcher = isSalePartners ? fetchSalePartners : fetchCentralPartners;
    const evtKey = isSalePartners ? 'SALE_PARTNERS' : 'PARTNERS';
    const load = (force = false) => {
      fetcher({ activeOnly: true, force })
        .then((list) => {
          if (active) setInternalPartners(list);
        })
        .catch(() => {});
    };
    load(false);
    const unsub = subscribeCentralUpdate(evtKey, () => load(true));
    return () => {
      active = false;
      unsub();
    };
  }, [externalPartners, isSalePartners]);


  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectedPartner = useMemo(() => {
    if (!selectedPartnerId) return null;
    const sid = String(selectedPartnerId);
    if (selectedDetail && String(selectedDetail.id) === sid) return selectedDetail;
    return partners.find((p) => String(p.id) === sid) || null;
  }, [selectedPartnerId, selectedDetail, partners]);

  useEffect(() => {
    if (!selectedPartnerId) {
      setSelectedDetail(null);
      return undefined;
    }
    const sid = String(selectedPartnerId);
    let active = true;
    const loadDetail = () => {
      apiRequest(`${resolvedApiBase}/${sid}`)
        .then((res) => {
          const detail = res?.data || (res?.partner ? { ...res.partner, contacts: res.contacts || [] } : null);
          if (active && detail) setSelectedDetail(detail);
        })
        .catch(() => {});
    };
    if (!(selectedDetail && String(selectedDetail.id) === sid && Array.isArray(selectedDetail.contacts))) {
      loadDetail();
    }
    const unsub = subscribeCentralUpdate(isSalePartners ? 'SALE_PARTNERS' : 'PARTNERS', loadDetail);
    return () => {
      active = false;
      unsub();
    };
  }, [selectedPartnerId, resolvedApiBase, isSalePartners]);

  const queryText = (hideTextInput ? search : textValue).trim().toLowerCase();

  const filteredPartners = useMemo(() => {
    if (!queryText) return partners.slice(0, 80);
    // Strip common salutation prefixes when matching against partner names
    const cleaned = queryText
      .replace(/^(ผู้อำนวยการ\s*\/\s*หัวหน้าหน่วยงาน|ผู้อำนวยการ|หัวหน้าหน่วยงาน|ผู้จัดการ)\s*/i, '')
      .trim();
    const terms = [queryText, cleaned].filter(Boolean);
    return partners
      .filter((p) => {
        const hay = [
          p.name,
          p.short_name,
          p.partner_code,
          p.province,
          p.tax_id,
          p.phone,
          p.contact_name
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return terms.some((t) => hay.includes(t));
      })
      .slice(0, 30);
  }, [partners, queryText]);

  async function handlePick(partner) {
    setOpen(false);
    setSearch('');
    let full = partner;
    try {
      const res = await apiRequest(`${resolvedApiBase}/${partner.id}`);
      const detail = res?.data || (res?.partner ? { ...res.partner, contacts: res.contacts || [] } : null);
      if (detail) {
        full = detail;
        setSelectedDetail(full);
      }
    } catch {
      /* fallback to summary row */
    }
    onSelectPartner?.(full);
  }

  function handleUnlink() {
    setSelectedDetail(null);
    onSelectPartner?.(null);
  }

  const allContacts = useMemo(() => {
    if (!selectedPartner) return [];
    const list = [];
    if (selectedPartner.contact_name || selectedPartner.contact_phone) {
      list.push({
        id: 'primary',
        full_name: selectedPartner.contact_name || 'ผู้ติดต่อหลัก',
        position: selectedPartner.contact_position || '',
        phone: selectedPartner.contact_phone || selectedPartner.phone || '',
        is_primary: true
      });
    }
    for (const c of selectedPartner.contacts || []) {
      const dupPrimary =
        selectedPartner.contact_name &&
        c.full_name === selectedPartner.contact_name &&
        (c.phone || '') === (selectedPartner.contact_phone || '');
      if (!dupPrimary) list.push(c);
    }
    return list;
  }, [selectedPartner]);

  const addrText = selectedPartner ? buildPartnerFullAddress(selectedPartner, false) : '';

  return (
    <div ref={wrapRef} className="space-y-1.5 relative">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={`block font-medium text-slate-700 ${compact ? 'text-[11px]' : 'text-xs'}`}>
          {label} {required && '*'}
        </label>
        {selectedPartner && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Building2 className="w-2.5 h-2.5" />
            {selectedPartner.partner_code} • {selectedPartner.sector === 'private' ? 'เอกชน' : 'รัฐ'}
            <button
              type="button"
              onClick={handleUnlink}
              title="ยกเลิกการผูกคู่ค้า"
              className="ml-0.5 text-indigo-500 hover:text-rose-600 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        )}
      </div>

      <div className="relative">
        <input
          type="text"
          value={hideTextInput ? search : textValue}
          data-ignore-dirty={hideTextInput ? 'true' : undefined}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }
          }}
          onChange={(e) => {
            const val = e.target.value;
            if (hideTextInput) {
              setSearch(val);
            } else {
              onTextChange?.(val);
            }
            setOpen(true);
          }}
          placeholder={placeholder}
          required={required && !hideTextInput}
          className={`w-full pl-3 pr-8 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none ${
            compact ? 'py-1.5 text-xs' : 'py-2 text-sm'
          }`}
        />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="แสดงรายชื่อคู่ค้า"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" />
        </button>

        {open && (
          <div data-popover-open="true" className="absolute left-0 right-0 mt-1 z-40 bg-white rounded-xl border border-slate-200 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
            {filteredPartners.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">
                ไม่พบคู่ค้าที่ตรงกัน (สามารถพิมพ์ชื่อเองได้ทันที)
              </div>
            ) : (
              filteredPartners.map((p) => {
                const isSel = selectedPartnerId && String(p.id) === String(selectedPartnerId);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handlePick(p);
                    }}
                    className={`w-full text-left px-3 py-2 hover:bg-indigo-50/70 transition flex items-start justify-between gap-2 cursor-pointer ${
                      isSel ? 'bg-indigo-50' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500 truncate flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="font-mono text-indigo-700">{p.partner_code}</span>
                        {p.province && <span>• {p.province}</span>}
                        {(p.contact_phone || p.phone) && <span>• โทร {p.contact_phone || p.phone}</span>}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                        p.sector === 'private'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {p.sector === 'private' ? 'เอกชน' : 'รัฐ'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Quick Salutation Prefixes when Partner is picked */}
      {selectedPartner && quickPrefixes.length > 0 && !hideTextInput && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-400">คำขึ้นต้นด่วน:</span>
          {quickPrefixes.map((pref) => (
            <button
              key={pref}
              type="button"
              onClick={() => onTextChange?.(`${pref}${selectedPartner.name}`)}
              className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 cursor-pointer"
            >
              + {pref}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onTextChange?.(selectedPartner.name)}
            className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 cursor-pointer"
          >
            ชื่อหน่วยงานตรงๆ
          </button>
        </div>
      )}

      {/* Compact Linked Partner Contact Info Strip */}
      {selectedPartner && (addrText || selectedPartner.phone || allContacts.length > 0) && (
        <div className="px-3 py-2 rounded-xl bg-indigo-50/50 border border-indigo-200/70 text-[11px] text-slate-700 space-y-1">
          {addrText && (
            <div className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
              <span className="leading-snug">{addrText}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
            {selectedPartner.phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400" />
                องค์กร: <strong className="text-slate-800">{selectedPartner.phone}</strong>
              </span>
            )}
            {selectedPartner.contact_name && (
              <span className="inline-flex items-center gap-1">
                <UserCheck className="w-3 h-3 text-emerald-600" />
                ผู้ติดต่อ: <strong className="text-slate-800">{selectedPartner.contact_name}</strong>
                {selectedPartner.contact_phone && ` (${selectedPartner.contact_phone})`}
              </span>
            )}
          </div>
          {onSelectContact && allContacts.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-indigo-200/60">
              <span className="text-[10px] font-semibold text-indigo-700">เลือกผู้ติดต่อ:</span>
              {allContacts.map((ct, idx) => (
                <button
                  key={ct.id || idx}
                  type="button"
                  onClick={() => onSelectContact(ct)}
                  className="px-2 py-0.5 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-[10px] font-medium text-slate-700 cursor-pointer"
                >
                  {ct.full_name}
                  {ct.phone ? ` (${ct.phone})` : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
