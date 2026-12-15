import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  ShieldCheck,
  FileText,
  Mail,
  ClipboardList,
  ScrollText,
  SlidersHorizontal,
  Save,
  RotateCcw,
  Check
} from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import PartnerPicker, { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { formatThaiDateTime } from '../../../client/src/utils/format';

const THAI_FULL_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];

const ENVELOPE_SIZES = [
  { id: 'DL', label: 'ซองยาว DL / เบอร์ 9 (220 × 110 มม.)', widthMm: 220, heightMm: 110 },
  { id: 'C5', label: 'ซองครึ่ง A4 / C5 (229 × 162 มม.)', widthMm: 229, heightMm: 162 },
  { id: 'C4', label: 'ซองใหญ่ C4 ใส่ A4 เต็มแผ่น (324 × 229 มม.)', widthMm: 324, heightMm: 229 }
];

const PRINT_FONTS = [
  { id: 'sarabun', label: 'TH SarabunPSK / Sarabun (มาตรฐานราชการ)', css: "'TH SarabunPSK', 'TH Sarabun New', 'Sarabun', sans-serif", gf: 'Sarabun:wght@400;600;700' },
  { id: 'angsana', label: 'Angsana New (อังสนา นิว)', css: "'Angsana New', 'AngsanaUPC', 'Sarabun', serif", gf: 'Sarabun:wght@400;600;700' },
  { id: 'cordia', label: 'Cordia New (คอร์เดีย นิว)', css: "'Cordia New', 'CordiaUPC', 'Sarabun', sans-serif", gf: 'Sarabun:wght@400;600;700' },
  { id: 'noto-serif', label: 'Noto Serif Thai (มีหัว ทางการ)', css: "'Noto Serif Thai', 'Sarabun', serif", gf: 'Noto+Serif+Thai:wght@400;600;700' },
  { id: 'noto-sans', label: 'Noto Sans Thai (ทันสมัย)', css: "'Noto Sans Thai', 'Sarabun', sans-serif", gf: 'Noto+Sans+Thai:wght@400;600;700' },
  { id: 'prompt', label: 'Prompt (โมเดิร์น องค์กร)', css: "'Prompt', 'Sarabun', sans-serif", gf: 'Prompt:wght@400;600;700' },
  { id: 'kanit', label: 'Kanit (คณิต อ่านง่าย)', css: "'Kanit', 'Sarabun', sans-serif", gf: 'Kanit:wght@400;600;700' }
];

const DEFAULT_FORM_CONFIG = {
  defaultMode: 'external',
  fontId: 'sarabun',
  fontSizePt: 16,
  lineHeight: 1.65,
  indentCm: 2.2,
  marginTopMm: 18,
  marginRightMm: 20,
  marginBottomMm: 18,
  marginLeftMm: 28,
  logoHeightMm: 26,
  logoAlign: 'center', // 'center' | 'left' | 'right'
  dateAlign: 'center', // 'center' | 'right'
  stampSizeMm: 34,
  stampPosition: 'left', // 'left' | 'overlay' | 'right'
  stampOpacity: 0.9,
  signatureHeightMm: 16,
  signMarginTopMm: 10,
  closingText: 'ขอแสดงความนับถือ',
  useThaiDigits: false,
  showLogo: true,
  showDocNo: true,
  showCompanyStamp: true,
  showDigitalStamp: false,
  showFooterDept: false
};

const PRESETS = {
  ppit: {
    label: 'แบบห้างฯ PPIT (มาตรฐาน)',
    config: { ...DEFAULT_FORM_CONFIG }
  },
  gov: {
    label: 'แบบราชการเป๊ะ (ขอบ 3/2 ซม.)',
    config: {
      ...DEFAULT_FORM_CONFIG,
      fontId: 'sarabun',
      fontSizePt: 16,
      lineHeight: 1.45,
      indentCm: 2.5,
      marginTopMm: 25,
      marginRightMm: 20,
      marginBottomMm: 20,
      marginLeftMm: 30,
      logoHeightMm: 30,
      dateAlign: 'right',
      useThaiDigits: true,
      showFooterDept: true
    }
  },
  compact: {
    label: 'แบบกระชับ (เนื้อหายาว)',
    config: {
      ...DEFAULT_FORM_CONFIG,
      fontSizePt: 14,
      lineHeight: 1.42,
      indentCm: 2.0,
      marginTopMm: 14,
      marginRightMm: 16,
      marginBottomMm: 14,
      marginLeftMm: 22,
      logoHeightMm: 22,
      signMarginTopMm: 6
    }
  }
};

function toThaiDigits(str) {
  return String(str || '').replace(/\d/g, (d) => THAI_DIGITS[Number(d)]);
}

function formatOfficialThaiDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${d.getDate()} ${THAI_FULL_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseSavedConfig(raw) {
  if (!raw) return DEFAULT_FORM_CONFIG;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { ...DEFAULT_FORM_CONFIG, ...parsed };
  } catch {
    return DEFAULT_FORM_CONFIG;
  }
}

export default function OfficialLetterPrintModal({ doc, companyInfo = {}, onClose }) {
  const initialCfg = parseSavedConfig(companyInfo.doc_form_config);

  const [cfg, setCfg] = useState(initialCfg);
  const [mode, setMode] = useState(initialCfg.defaultMode || 'external');
  const [announceKind, setAnnounceKind] = useState('ประกาศ');
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  // Envelope options
  const [envSizeId, setEnvSizeId] = useState('DL');
  const [envPartnerId, setEnvPartnerId] = useState('');
  const [recipientName, setRecipientName] = useState(doc?.recipient || '');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [showContactOnEnv, setShowContactOnEnv] = useState(false);
  const [showPhoneOnEnv, setShowPhoneOnEnv] = useState(false);
  const [urgencyLabel, setUrgencyLabel] = useState('');
  const [showDocNoOnEnv, setShowDocNoOnEnv] = useState(true);
  const [showStampBox, setShowStampBox] = useState(true);

  useEffect(() => {
    if (!doc) return;
    const pid = doc.resolved_partner_id || doc.partner_id || '';
    const autoAddr = buildPartnerFullAddress(
      {
        address: doc.partner_address || '',
        address_line: doc.partner_address_line || '',
        address_no: doc.partner_address_no || '',
        address_building: doc.partner_address_building || '',
        address_moo: doc.partner_address_moo || '',
        address_soi: doc.partner_address_soi || '',
        address_road: doc.partner_address_road || '',
        address_subdistrict: doc.partner_address_subdistrict || '',
        address_district: doc.partner_address_district || '',
        province: doc.partner_province || '',
        postal_code: doc.partner_postal_code || ''
      },
      true
    );
    const autoContact = doc.partner_contact_name || '';
    const autoPhone = doc.partner_contact_phone || doc.partner_phone || '';
    setEnvPartnerId(pid ? String(pid) : '');
    setRecipientName(doc.recipient || '');
    setRecipientAddress(autoAddr);
    setRecipientContact(autoContact);
    setRecipientPhone(autoPhone);
    setShowContactOnEnv(Boolean(autoContact));
    setShowPhoneOnEnv(Boolean(autoPhone));
  }, [doc]);

  useEffect(() => {
    if (companyInfo.doc_form_config) {
      const loaded = parseSavedConfig(companyInfo.doc_form_config);
      setCfg(loaded);
    }
  }, [companyInfo.doc_form_config]);

  if (!doc) return null;

  const updateCfg = (patch) => setCfg((prev) => ({ ...prev, ...patch }));

  async function handleSaveAsDefault() {
    setSavingDefault(true);
    setSavedFeedback(false);
    try {
      const toSave = { ...cfg, defaultMode: mode === 'envelope' ? cfg.defaultMode : mode };
      await apiRequest('/api/settings/doc-form', {
        method: 'PUT',
        body: { config: toSave }
      });
      window.dispatchEvent(new Event('ppit-settings-updated'));
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } catch (err) {
      alert(err.message || 'บันทึกค่าตั้งต้นไม่สำเร็จ');
    } finally {
      setSavingDefault(false);
    }
  }

  function applyPreset(presetKey) {
    const preset = PRESETS[presetKey];
    if (preset) setCfg({ ...preset.config });
  }

  const activeFont = PRINT_FONTS.find((f) => f.id === cfg.fontId) || PRINT_FONTS[0];
  const isApproved = doc.approval_status === 'อนุมัติแล้ว';
  const signatureImg = doc.signed_signature_snapshot || (isApproved ? doc.approver_signature : '');

  const fmt = (text) => (cfg.useThaiDigits ? toThaiDigits(text) : String(text || ''));
  const companyName = companyInfo.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
  const companyAddress = companyInfo.company_address || '';
  const companyPhone = companyInfo.company_phone || '';
  const companyEmail = companyInfo.company_email || '';
  const companyLogo = companyInfo.company_logo || '';
  const companyStamp = companyInfo.company_stamp || '';

  const officialDate = fmt(formatOfficialThaiDate(doc.doc_date));
  const docNoFormatted = fmt(doc.doc_number);
  const rawParagraphs = (doc.body_content || doc.notes || '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^\s+/, '').trim())
    .filter(Boolean);

  const envSize = ENVELOPE_SIZES.find((s) => s.id === envSizeId) || ENVELOPE_SIZES[0];

  // Conversion helper for screen preview (1mm ≈ 3.7795px at 96dpi)
  const mmToPx = (mm) => Math.round(mm * 3.78);

  function buildA4Html() {
    const paragraphsHtml = rawParagraphs
      .map((p) => `<p class="para">${escapeHtml(fmt(p)).replace(/\n/g, '<br/>')}</p>`)
      .join('');

    const approverNameText = escapeHtml(doc.approver_name || doc.sender_name || '............................................');
    const approverPosText = doc.approver_position ? `<div>${escapeHtml(doc.approver_position)}</div>` : '';
    const verifyCode = doc.approval_hash
      ? doc.approval_hash.slice(0, 12).toUpperCase().match(/.{4}/g)?.join('-')
      : '';
    const digitalBadgeHtml =
      cfg.showDigitalStamp && isApproved && doc.approved_at
        ? `<div class="stamp">ลงนามดิจิทัลแล้ว • ${escapeHtml(fmt(formatThaiDateTime(doc.approved_at)))}${verifyCode ? ` • รหัส ${verifyCode}` : ''}</div>`
        : '';

    const hasStamp = cfg.showCompanyStamp && !!companyStamp;
    const stampImgTag = hasStamp ? `<img src="${companyStamp}" class="ppit-stamp-img" />` : '';
    const overlayStampTag =
      hasStamp && cfg.stampPosition === 'overlay'
        ? `<img src="${companyStamp}" class="overlay-seal" />`
        : '';

    const logoJustify =
      cfg.logoAlign === 'left' ? 'flex-start' : cfg.logoAlign === 'right' ? 'flex-end' : 'center';

    let innerContent = '';

    if (mode === 'external') {
      const addressHtml = companyAddress ? escapeHtml(fmt(companyAddress)).replace(/\n/g, '<br/>') : '';
      innerContent = `
        <div>
          ${
            cfg.showLogo && companyLogo
              ? `<div class="ppit-logo-top" style="justify-content:${logoJustify};"><img src="${companyLogo}" class="ppit-logo" /></div>`
              : `<div style="height: 8mm;"></div>`
          }

          <div class="ppit-head-row">
            <div class="ppit-docno">${cfg.showDocNo ? `ที่&nbsp;&nbsp;${escapeHtml(docNoFormatted)}` : ''}</div>
            <div class="ppit-addr">
              <div>${escapeHtml(companyName)}</div>
              ${addressHtml ? `<div>${addressHtml}</div>` : ''}
            </div>
          </div>

          <div class="ppit-date" style="${cfg.dateAlign === 'right' ? 'margin-left:52%;text-align:left;' : 'text-align:center;'}">
            ${escapeHtml(officialDate)}
          </div>

          <div class="meta-row"><span class="meta-label">เรื่อง</span><span class="meta-val">${escapeHtml(fmt(doc.subject))}</span></div>
          <div class="meta-row"><span class="meta-label">เรียน</span><span class="meta-val">${escapeHtml(fmt(doc.recipient))}</span></div>
          ${doc.ref_contract_no ? `<div class="meta-row"><span class="meta-label">อ้างถึง</span><span class="meta-val">สัญญาเลขที่ ${escapeHtml(fmt(doc.ref_contract_no))}</span></div>` : ''}
          ${doc.attachments_text ? `<div class="meta-row"><span class="meta-label">สิ่งที่ส่งมาด้วย</span><span class="meta-val">${escapeHtml(fmt(doc.attachments_text)).replace(/\n/g, '<br/>')}</span></div>` : ''}

          <div class="body-section">${paragraphsHtml}</div>

          <div class="ppit-sign-row">
            ${hasStamp && cfg.stampPosition === 'left' ? `<div class="ppit-stamp-col">${stampImgTag}</div>` : ''}
            <div class="ppit-sig-col">
              <div>${escapeHtml(cfg.closingText || 'ขอแสดงความนับถือ')}</div>
              <div class="sig-box">${signatureImg ? `<img src="${signatureImg}" />` : ''}${overlayStampTag}</div>
              <div>(${approverNameText})</div>
              ${approverPosText}
              ${digitalBadgeHtml}
            </div>
            ${hasStamp && cfg.stampPosition === 'right' ? `<div class="ppit-stamp-col">${stampImgTag}</div>` : ''}
          </div>
        </div>

        ${
          cfg.showFooterDept
            ? `<div class="footer-dept">
                <div>${escapeHtml(doc.creator_name ? `${doc.creator_position || 'ฝ่ายธุรการและสัญญา'} (${doc.creator_name})` : companyName)}</div>
                ${companyPhone ? `<div>โทร. ${escapeHtml(fmt(companyPhone))}</div>` : ''}
                ${companyEmail ? `<div>ไปรษณีย์อิเล็กทรอนิกส์ ${escapeHtml(companyEmail)}</div>` : ''}
              </div>`
            : `<div></div>`
        }
      `;
    } else if (mode === 'memo') {
      innerContent = `
        <div>
          <div class="memo-header">
            <div class="memo-logo-slot">
              ${cfg.showLogo && companyLogo ? `<img src="${companyLogo}" class="memo-logo" />` : ''}
            </div>
            <div class="memo-title">บันทึกข้อความ</div>
          </div>

          <div class="memo-line">
            <span class="memo-lbl">ส่วนราชการ</span>
            <span class="memo-dots">${escapeHtml(companyName)}${companyPhone ? ` โทร. ${escapeHtml(fmt(companyPhone))}` : ''}</span>
          </div>
          <div class="memo-line-split">
            <div class="memo-half-left">
              <span class="memo-lbl">ที่</span>
              <span class="memo-dots">${escapeHtml(docNoFormatted)}</span>
            </div>
            <div class="memo-half-right">
              <span class="memo-lbl">วันที่</span>
              <span class="memo-dots">${escapeHtml(officialDate)}</span>
            </div>
          </div>
          <div class="memo-line">
            <span class="memo-lbl">เรื่อง</span>
            <span class="memo-dots">${escapeHtml(fmt(doc.subject))}</span>
          </div>

          <div class="meta-row" style="margin-top: 8pt;">
            <span class="meta-label">เรียน</span>
            <span class="meta-val">${escapeHtml(fmt(doc.recipient))}</span>
          </div>
          ${doc.ref_contract_no ? `<div class="meta-row"><span class="meta-label">อ้างถึง</span><span class="meta-val">สัญญาเลขที่ ${escapeHtml(fmt(doc.ref_contract_no))}</span></div>` : ''}
          ${doc.attachments_text ? `<div class="meta-row"><span class="meta-label">สิ่งที่ส่งมาด้วย</span><span class="meta-val">${escapeHtml(fmt(doc.attachments_text)).replace(/\n/g, '<br/>')}</span></div>` : ''}

          <div class="body-section">${paragraphsHtml}</div>

          <div class="ppit-sign-row">
            ${hasStamp && cfg.stampPosition === 'left' ? `<div class="ppit-stamp-col">${stampImgTag}</div>` : ''}
            <div class="ppit-sig-col">
              <div class="sig-box">${signatureImg ? `<img src="${signatureImg}" />` : ''}${overlayStampTag}</div>
              <div>(${approverNameText})</div>
              ${approverPosText}
              ${digitalBadgeHtml}
            </div>
            ${hasStamp && cfg.stampPosition === 'right' ? `<div class="ppit-stamp-col">${stampImgTag}</div>` : ''}
          </div>
        </div>
        <div></div>
      `;
    } else {
      const datePrefix = announceKind === 'คำสั่ง' ? 'สั่ง ณ วันที่' : 'ประกาศ ณ วันที่';
      innerContent = `
        <div>
          <div class="ann-top">
            ${cfg.showLogo && companyLogo ? `<img src="${companyLogo}" class="ppit-logo" />` : ''}
            <div class="ann-heading">${escapeHtml(announceKind)}${escapeHtml(companyName)}</div>
            <div>ที่&nbsp;&nbsp;${escapeHtml(docNoFormatted)}</div>
            <div>เรื่อง&nbsp;&nbsp;${escapeHtml(fmt(doc.subject))}</div>
            <div class="ann-divider"></div>
          </div>

          <div class="body-section" style="margin-top: 12pt;">${paragraphsHtml}</div>
          <div class="ann-date">${datePrefix}&nbsp;&nbsp;${escapeHtml(officialDate)}</div>

          <div class="ppit-sign-row">
            ${hasStamp && cfg.stampPosition === 'left' ? `<div class="ppit-stamp-col">${stampImgTag}</div>` : ''}
            <div class="ppit-sig-col">
              <div class="sig-box">${signatureImg ? `<img src="${signatureImg}" />` : ''}${overlayStampTag}</div>
              <div>(${approverNameText})</div>
              ${approverPosText}
              ${digitalBadgeHtml}
            </div>
            ${hasStamp && cfg.stampPosition === 'right' ? `<div class="ppit-stamp-col">${stampImgTag}</div>` : ''}
          </div>
        </div>
        <div></div>
      `;
    }

    return `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.doc_number)} - ${escapeHtml(doc.subject)}</title>
  <link rel="stylesheet" href="${window.location.origin}/fonts/fonts.css" />
  <style>
    @page { size: 210mm 297mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      width: 210mm; height: 297mm; margin: 0; padding: 0; background: #fff;
      font-family: ${activeFont.css};
      color: #000;
      font-size: ${cfg.fontSizePt}pt;
      line-height: ${cfg.lineHeight};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .a4-sheet {
      width: 210mm;
      height: 297mm;
      padding: ${cfg.marginTopMm}mm ${cfg.marginRightMm}mm ${cfg.marginBottomMm}mm ${cfg.marginLeftMm}mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .ppit-logo-top { display: flex; margin-bottom: 5mm; }
    .ppit-logo { height: ${cfg.logoHeightMm}mm; max-width: 55mm; object-fit: contain; }
    .ppit-head-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 5mm; }
    .ppit-docno { width: 48%; text-align: left; }
    .ppit-addr { width: 48%; text-align: left; }
    .ppit-date { margin-bottom: 5mm; }
    .meta-row { display: flex; gap: 8px; margin-top: 4pt; }
    .meta-label { white-space: nowrap; min-width: 72px; }
    .meta-val { flex: 1; }
    .body-section { margin-top: 6pt; }
    .para { text-indent: ${cfg.indentCm}cm; margin: 6pt 0 0 0; text-align: justify; }
    .ppit-sign-row {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10mm;
      margin-top: ${cfg.signMarginTopMm}mm;
      padding-right: 4mm;
    }
    .ppit-stamp-col {
      width: ${cfg.stampSizeMm}mm;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .ppit-stamp-img {
      max-width: ${cfg.stampSizeMm}mm;
      max-height: ${cfg.stampSizeMm}mm;
      object-fit: contain;
      opacity: ${cfg.stampOpacity};
    }
    .ppit-sig-col { min-width: 56mm; text-align: center; }
    .sig-box {
      position: relative;
      height: ${cfg.signatureHeightMm + 2}mm;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 2mm 0 1mm 0;
    }
    .sig-box img:not(.overlay-seal) { max-height: ${cfg.signatureHeightMm}mm; max-width: 52mm; object-fit: contain; position: relative; z-index: 2; }
    .overlay-seal {
      position: absolute; right: -4mm; top: 50%; transform: translateY(-50%);
      max-height: ${cfg.stampSizeMm}mm; max-width: ${cfg.stampSizeMm}mm;
      object-fit: contain; opacity: ${cfg.stampOpacity}; z-index: 1;
    }
    .stamp {
      display: inline-block; margin-top: 4px; padding: 1px 8px; font-size: 10pt;
      color: #065f46; border: 1px solid #6ee7b7; border-radius: 999px; background: #ecfdf5;
    }
    .footer-dept { font-size: ${Math.max(12, cfg.fontSizePt - 2)}pt; line-height: 1.3; padding-top: 6pt; }
    .memo-header { position: relative; display: flex; align-items: flex-end; justify-content: center; min-height: 16mm; margin-bottom: 6pt; }
    .memo-logo-slot { position: absolute; left: 0; top: 0; }
    .memo-logo { height: 15mm; max-width: 26mm; object-fit: contain; }
    .memo-title { font-size: 29pt; font-weight: 700; line-height: 35pt; text-align: center; }
    .memo-line { display: flex; align-items: baseline; gap: 6px; margin-bottom: 3pt; }
    .memo-line-split { display: flex; gap: 10px; margin-bottom: 3pt; }
    .memo-half-left, .memo-half-right { flex: 1; display: flex; align-items: baseline; gap: 6px; }
    .memo-lbl { font-size: 20pt; font-weight: 700; white-space: nowrap; line-height: 1.1; }
    .memo-dots { flex: 1; border-bottom: 1px dotted #000; padding-left: 4px; min-height: 20px; }
    .ann-top { text-align: center; line-height: 1.35; }
    .ann-heading { font-weight: 700; margin-top: 6pt; }
    .ann-divider { width: 55%; margin: 6pt auto 0; border-bottom: 1px solid #000; }
    .ann-date { text-indent: 4cm; margin-top: 12pt; }
  </style>
</head>
<body>
  <div class="a4-sheet">${innerContent}</div>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`;
  }

  function handlePrintA4() {
    const printWin = window.open('', '_blank', 'width=920,height=1080');
    if (!printWin) return window.print();
    printWin.document.open();
    printWin.document.write(buildA4Html());
    printWin.document.close();
  }

  function handlePrintEnvelope() {
    const printWin = window.open('', '_blank', 'width=960,height=640');
    if (!printWin) return window.print();

    const isLarge = envSize.id === 'C4';
    const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>ซองจดหมาย - ${escapeHtml(doc.doc_number)}</title>
  <link rel="stylesheet" href="${window.location.origin}/fonts/fonts.css" />
  <style>
    @page { size: ${envSize.widthMm}mm ${envSize.heightMm}mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      width: ${envSize.widthMm}mm; height: ${envSize.heightMm}mm; margin: 0; padding: 0; background: #fff;
      font-family: ${activeFont.css}; color: #000; overflow: hidden;
    }
    .env-sheet {
      width: ${envSize.widthMm}mm; height: ${envSize.heightMm}mm;
      padding: ${isLarge ? '18mm 20mm' : '10mm 14mm'};
      position: relative; display: flex; flex-direction: column; justify-content: space-between;
    }
    .env-top { display: flex; justify-content: space-between; align-items: flex-start; }
    .sender-box { max-width: 60%; font-size: ${isLarge ? '15pt' : '12.5pt'}; line-height: 1.35; display: flex; gap: 10px; align-items: flex-start; }
    .sender-name { font-weight: 700; font-size: ${isLarge ? '16pt' : '13.5pt'}; }
    .stamp-box { width: 24mm; height: 28mm; border: 1px dashed #64748b; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 10pt; color: #64748b; }
    .recipient-wrap { margin-left: ${isLarge ? '36%' : '34%'}; font-size: ${isLarge ? '19pt' : '16pt'}; line-height: 1.45; }
    .recipient-label { font-weight: 700; }
    .urgency { position: absolute; left: ${isLarge ? '20mm' : '14mm'}; bottom: ${isLarge ? '16mm' : '10mm'}; border: 2px solid #dc2626; color: #dc2626; font-weight: 700; font-size: ${isLarge ? '16pt' : '14pt'}; padding: 1px 10px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="env-sheet">
    <div class="env-top">
      <div class="sender-box">
        ${cfg.showLogo && companyLogo ? `<img src="${companyLogo}" style="max-height:${isLarge ? '48px' : '36px'};max-width:${isLarge ? '64px' : '48px'};object-fit:contain;" />` : ''}
        <div>
          ${showDocNoOnEnv ? `<div>ที่ ${escapeHtml(docNoFormatted)}</div>` : ''}
          <div class="sender-name">${escapeHtml(companyName)}</div>
          ${companyAddress ? `<div>${escapeHtml(fmt(companyAddress)).replace(/\n/g, '<br/>')}</div>` : ''}
          ${companyPhone ? `<div>โทร. ${escapeHtml(fmt(companyPhone))}</div>` : ''}
        </div>
      </div>
      ${showStampBox ? `<div class="stamp-box">ติดแสตมป์<br/>/ ชำระค่า<br/>ฝากส่ง</div>` : ''}
    </div>
    <div class="recipient-wrap">
      <div><span class="recipient-label">เรียน</span>&nbsp;&nbsp;${escapeHtml(fmt(recipientName))}</div>
      ${recipientAddress ? `<div style="white-space: pre-wrap; margin-top: 2px;">${escapeHtml(fmt(recipientAddress))}</div>` : ''}
      ${showContactOnEnv && recipientContact ? `<div style="margin-top: 3px; font-size: 0.9em;">ถึง ${escapeHtml(fmt(recipientContact))}</div>` : ''}
      ${showPhoneOnEnv && recipientPhone ? `<div style="font-size: 0.9em;">โทร. ${escapeHtml(fmt(recipientPhone))}</div>` : ''}
    </div>
    <div style="height: 6mm;"></div>
    ${urgencyLabel ? `<div class="urgency">${escapeHtml(urgencyLabel)}</div>` : ''}
  </div>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }

  const hasStamp = cfg.showCompanyStamp && !!companyStamp;
  const logoJustifyClass =
    cfg.logoAlign === 'left' ? 'justify-start' : cfg.logoAlign === 'right' ? 'justify-end' : 'justify-center';

  const renderSignatureRowPreview = (includeClosing) => (
    <div
      className="flex justify-end items-center gap-8 pr-2"
      style={{ marginTop: `${mmToPx(cfg.signMarginTopMm)}px` }}
    >
      {hasStamp && cfg.stampPosition === 'left' && (
        <div
          className="flex items-center justify-center shrink-0"
          style={{ width: `${mmToPx(cfg.stampSizeMm)}px` }}
        >
          <img
            src={companyStamp}
            alt="ตราประทับองค์กร"
            style={{
              maxWidth: `${mmToPx(cfg.stampSizeMm)}px`,
              maxHeight: `${mmToPx(cfg.stampSizeMm)}px`,
              opacity: cfg.stampOpacity
            }}
            className="object-contain"
          />
        </div>
      )}

      <div className="min-w-[210px] text-center space-y-0.5">
        {includeClosing && <div>{cfg.closingText || 'ขอแสดงความนับถือ'}</div>}
        <div
          className="flex items-center justify-center my-1 relative"
          style={{ height: `${mmToPx(cfg.signatureHeightMm + 2)}px` }}
        >
          {signatureImg ? (
            <img
              src={signatureImg}
              alt="ลายเซ็นดิจิทัล"
              style={{ maxHeight: `${mmToPx(cfg.signatureHeightMm)}px` }}
              className="max-w-full object-contain relative z-10"
            />
          ) : (
            <span className="text-xs text-slate-300 italic">(รออนุมัติลงนามดิจิทัล)</span>
          )}
          {hasStamp && cfg.stampPosition === 'overlay' && (
            <img
              src={companyStamp}
              alt="ตราประทับองค์กร"
              style={{
                maxWidth: `${mmToPx(cfg.stampSizeMm)}px`,
                maxHeight: `${mmToPx(cfg.stampSizeMm)}px`,
                opacity: cfg.stampOpacity
              }}
              className="absolute -right-3 top-1/2 -translate-y-1/2 object-contain pointer-events-none"
            />
          )}
        </div>
        <div>({doc.approver_name || doc.sender_name || '............................................'})</div>
        {doc.approver_position && <div>{doc.approver_position}</div>}
        {cfg.showDigitalStamp && isApproved && doc.approved_at && (
          <div className="pt-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-3 h-3" />
              ลงนามดิจิทัลแล้ว • {fmt(formatThaiDateTime(doc.approved_at))}
              {doc.approval_hash && ` • รหัส ${doc.approval_hash.slice(0, 12).toUpperCase().match(/.{4}/g)?.join('-')}`}
            </span>
          </div>
        )}
      </div>

      {hasStamp && cfg.stampPosition === 'right' && (
        <div
          className="flex items-center justify-center shrink-0"
          style={{ width: `${mmToPx(cfg.stampSizeMm)}px` }}
        >
          <img
            src={companyStamp}
            alt="ตราประทับองค์กร"
            style={{
              maxWidth: `${mmToPx(cfg.stampSizeMm)}px`,
              maxHeight: `${mmToPx(cfg.stampSizeMm)}px`,
              opacity: cfg.stampOpacity
            }}
            className="object-contain"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="modal-backdrop-hd">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[min(96vw,1640px)] max-h-[min(94dvh,1000px)] flex flex-col overflow-hidden animate-modal-in">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3 border-b border-slate-200 bg-slate-50">
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/80 gap-0.5">
            {[
              { id: 'external', label: 'หนังสือภายนอก', icon: FileText },
              { id: 'memo', label: 'บันทึกข้อความ', icon: ClipboardList },
              { id: 'announcement', label: 'คำสั่ง / ประกาศ', icon: ScrollText },
              { id: 'envelope', label: 'ซองจดหมาย', icon: Mail }
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setMode(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    mode === t.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'announcement' && (
              <select
                value={announceKind}
                onChange={(e) => setAnnounceKind(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700"
              >
                <option value="ประกาศ">แบบประกาศ</option>
                <option value="คำสั่ง">แบบคำสั่ง</option>
              </select>
            )}

            <select
              value={cfg.fontId}
              onChange={(e) => updateCfg({ fontId: e.target.value })}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 max-w-[180px]"
              title="เลือกฟอนต์เอกสาร"
            >
              {PRINT_FONTS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>

            {mode !== 'envelope' && (
              <button
                onClick={() => setShowCustomizer(!showCustomizer)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition cursor-pointer ${
                  showCustomizer
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                ปรับแต่งขั้นสูง
              </button>
            )}

            {mode !== 'envelope' ? (
              <button
                onClick={handlePrintA4}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                พิมพ์ A4 / PDF
              </button>
            ) : (
              <button
                onClick={handlePrintEnvelope}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                พิมพ์ซอง ({envSize.id})
              </button>
            )}

            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: Optional Live Customizer Panel + Preview */}
        <div className="flex-1 flex overflow-hidden">
          {showCustomizer && mode !== 'envelope' && (
            <aside className="w-80 shrink-0 bg-white border-r border-slate-200 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-indigo-50/50">
                <div className="text-xs font-bold text-slate-900">ปรับแต่งรูปแบบฟอร์มเอกสาร (Live)</div>
                <p className="text-[11px] text-slate-500 mt-0.5">ปรับระยะขอบ ฟอนต์ โลโก้ ตราประทับ แล้วบันทึกเป็นค่าตั้งต้นได้</p>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">ชุดรูปแบบสำเร็จรูป (Preset)</div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {Object.entries(PRESETS).map(([k, p]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => applyPreset(k)}
                        className="text-left px-3 py-1.5 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/60 text-slate-700 font-medium transition cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Typography */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <div className="font-semibold text-slate-700">ตัวอักษรและระยะห่าง</div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">ขนาดฟอนต์</span>
                      <span className="font-bold text-indigo-700">{cfg.fontSizePt} pt</span>
                    </div>
                    <input
                      type="range" min={12} max={18} step={1}
                      value={cfg.fontSizePt}
                      onChange={(e) => updateCfg({ fontSizePt: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">ระยะห่างบรรทัด</span>
                      <span className="font-bold text-indigo-700">{cfg.lineHeight.toFixed(2)}</span>
                    </div>
                    <input
                      type="range" min={1.3} max={2.0} step={0.05}
                      value={cfg.lineHeight}
                      onChange={(e) => updateCfg({ lineHeight: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">ระยะย่อหน้า</span>
                      <span className="font-bold text-indigo-700">{cfg.indentCm.toFixed(1)} ซม.</span>
                    </div>
                    <input
                      type="range" min={1.0} max={3.0} step={0.1}
                      value={cfg.indentCm}
                      onChange={(e) => updateCfg({ indentCm: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>

                {/* Margins */}
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <div className="font-semibold text-slate-700">ระยะขอบกระดาษ A4 (มม.)</div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { k: 'marginTopMm', label: 'ขอบบน' },
                      { k: 'marginBottomMm', label: 'ขอบล่าง' },
                      { k: 'marginLeftMm', label: 'ขอบซ้าย' },
                      { k: 'marginRightMm', label: 'ขอบขวา' }
                    ].map((m) => (
                      <div key={m.k}>
                        <label className="block text-[11px] text-slate-500 mb-0.5">{m.label}</label>
                        <input
                          type="number" min={8} max={45}
                          value={cfg[m.k]}
                          onChange={(e) => updateCfg({ [m.k]: Math.max(8, Math.min(45, Number(e.target.value) || 15)) })}
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-300 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Logo, Stamp & Signature */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <div className="font-semibold text-slate-700">โลโก้ ตราประทับ และลายเซ็น</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">ตำแหน่งโลโก้</label>
                      <select
                        value={cfg.logoAlign}
                        onChange={(e) => updateCfg({ logoAlign: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="center">กึ่งกลาง</option>
                        <option value="left">ชิดซ้าย</option>
                        <option value="right">ชิดขวา</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">ตำแหน่งวันที่</label>
                      <select
                        value={cfg.dateAlign}
                        onChange={(e) => updateCfg({ dateAlign: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="center">กึ่งกลาง (PPIT)</option>
                        <option value="right">ขวา (ราชการ)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">ความสูงโลโก้</span>
                      <span className="font-bold text-indigo-700">{cfg.logoHeightMm} มม.</span>
                    </div>
                    <input
                      type="range" min={14} max={42} step={1}
                      value={cfg.logoHeightMm}
                      onChange={(e) => updateCfg({ logoHeightMm: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">ตำแหน่งตราประทับ</label>
                      <select
                        value={cfg.stampPosition}
                        onChange={(e) => updateCfg({ stampPosition: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="left">ซ้ายลายเซ็น (PPIT)</option>
                        <option value="overlay">ทับมุมขวาลายเซ็น</option>
                        <option value="right">ขวาลายเซ็น</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">ขนาดตรา (มม.)</label>
                      <input
                        type="number" min={18} max={50}
                        value={cfg.stampSizeMm}
                        onChange={(e) => updateCfg({ stampSizeMm: Number(e.target.value) || 32 })}
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-600">ระยะห่างก่อนส่วนลงนาม</span>
                      <span className="font-bold text-indigo-700">{cfg.signMarginTopMm} มม.</span>
                    </div>
                    <input
                      type="range" min={4} max={28} step={1}
                      value={cfg.signMarginTopMm}
                      onChange={(e) => updateCfg({ signMarginTopMm: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">คำลงท้าย</label>
                    <input
                      type="text"
                      value={cfg.closingText}
                      onChange={(e) => updateCfg({ closingText: e.target.value })}
                      className="w-full px-2.5 py-1 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                {/* Toggles */}
                <div className="space-y-1.5 pt-3 border-t border-slate-100">
                  <div className="font-semibold text-slate-700 mb-1">องค์ประกอบที่แสดง</div>
                  {[
                    { k: 'useThaiDigits', label: 'ใช้ตัวเลขไทย (๑๒๓)' },
                    { k: 'showLogo', label: 'แสดงโลโก้องค์กร' },
                    { k: 'showDocNo', label: 'แสดงเลขที่หนังสือ (ที่ ...)' },
                    { k: 'showCompanyStamp', label: 'แสดงตราประทับองค์กร' },
                    { k: 'showDigitalStamp', label: 'แสดงป้ายยืนยันลงนามดิจิทัล' },
                    { k: 'showFooterDept', label: 'แสดงข้อมูลผู้ประสานงานท้ายหนังสือ' }
                  ].map((item) => (
                    <label key={item.k} className="flex items-center gap-2 text-slate-700 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={!!cfg[item.k]}
                        onChange={(e) => updateCfg({ [item.k]: e.target.checked })}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Footer Actions: Save as Default / Reset */}
              <div className="p-3 border-t border-slate-200 bg-slate-50 space-y-2">
                <button
                  type="button"
                  onClick={handleSaveAsDefault}
                  disabled={savingDefault}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs disabled:opacity-60 cursor-pointer transition"
                >
                  {savedFeedback ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  {savedFeedback
                    ? 'บันทึกเป็นค่าตั้งต้นแล้ว!'
                    : savingDefault
                    ? 'กำลังบันทึก...'
                    : 'บันทึกเป็นค่าตั้งต้นของระบบ'}
                </button>
                <button
                  type="button"
                  onClick={() => setCfg({ ...DEFAULT_FORM_CONFIG })}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  คืนค่ามาตรฐานเริ่มต้น
                </button>
              </div>
            </aside>
          )}

          {/* Live Preview Canvas */}
          <div className="flex-1 overflow-y-auto bg-slate-200/80 p-4 sm:p-6">
            {mode !== 'envelope' ? (
              <div
                className="bg-white mx-auto shadow-xl border border-slate-300 text-black flex flex-col justify-between overflow-hidden"
                style={{
                  width: '794px',
                  minWidth: '794px',
                  height: '1123px',
                  padding: `${mmToPx(cfg.marginTopMm)}px ${mmToPx(cfg.marginRightMm)}px ${mmToPx(cfg.marginBottomMm)}px ${mmToPx(cfg.marginLeftMm)}px`,
                  fontFamily: activeFont.css,
                  fontSize: `${cfg.fontSizePt}px`,
                  lineHeight: cfg.lineHeight
                }}
              >
                {mode === 'external' && (
                  <>
                    <div>
                      {cfg.showLogo && companyLogo ? (
                        <div className={`flex ${logoJustifyClass} mb-5`}>
                          <img
                            src={companyLogo}
                            alt="Logo"
                            style={{ height: `${mmToPx(cfg.logoHeightMm)}px` }}
                            className="max-w-[200px] object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-6" />
                      )}

                      <div className="flex justify-between items-start gap-6 mb-5">
                        <div className="w-[48%]">{cfg.showDocNo ? `ที่\u00A0\u00A0${docNoFormatted}` : ''}</div>
                        <div className="w-[48%] text-left">
                          <div>{companyName}</div>
                          {companyAddress && <div className="whitespace-pre-wrap">{fmt(companyAddress)}</div>}
                        </div>
                      </div>

                      <div className={cfg.dateAlign === 'right' ? 'ml-[52%] text-left mb-5' : 'text-center mb-5'}>
                        {officialDate}
                      </div>

                      <div className="space-y-1.5 mb-4">
                        <div className="flex gap-3">
                          <span className="min-w-[78px] shrink-0">เรื่อง</span>
                          <span className="flex-1">{fmt(doc.subject)}</span>
                        </div>
                        <div className="flex gap-3">
                          <span className="min-w-[78px] shrink-0">เรียน</span>
                          <span className="flex-1">{fmt(doc.recipient)}</span>
                        </div>
                        {doc.ref_contract_no && (
                          <div className="flex gap-3">
                            <span className="min-w-[78px] shrink-0">อ้างถึง</span>
                            <span className="flex-1">สัญญาเลขที่ {fmt(doc.ref_contract_no)}</span>
                          </div>
                        )}
                        {doc.attachments_text && (
                          <div className="flex gap-3">
                            <span className="min-w-[78px] shrink-0">สิ่งที่ส่งมาด้วย</span>
                            <span className="flex-1 whitespace-pre-wrap">{fmt(doc.attachments_text)}</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5 mt-4">
                        {rawParagraphs.length > 0 ? (
                          rawParagraphs.map((p, idx) => (
                            <p
                              key={idx}
                              className="whitespace-pre-wrap text-justify"
                              style={{ textIndent: `${cfg.indentCm}cm` }}
                            >
                              {fmt(p)}
                            </p>
                          ))
                        ) : (
                          <p className="text-slate-400 italic" style={{ textIndent: `${cfg.indentCm}cm` }}>
                            (ยังไม่มีข้อความเนื้อหาหนังสือ)
                          </p>
                        )}
                      </div>

                      {renderSignatureRowPreview(true)}
                    </div>

                    {cfg.showFooterDept ? (
                      <div className="text-[13px] text-slate-800 leading-snug pt-3">
                        <div>
                          {doc.creator_name
                            ? `${doc.creator_position || 'ฝ่ายธุรการและสัญญา'} (${doc.creator_name})`
                            : companyName}
                        </div>
                        {companyPhone && <div>โทร. {fmt(companyPhone)}</div>}
                        {companyEmail && <div>ไปรษณีย์อิเล็กทรอนิกส์ {companyEmail}</div>}
                      </div>
                    ) : (
                      <div />
                    )}
                  </>
                )}

                {mode === 'memo' && (
                  <>
                    <div>
                      <div className="relative flex items-end justify-center min-h-[60px] mb-2">
                        {cfg.showLogo && companyLogo && (
                          <img
                            src={companyLogo}
                            alt="Logo"
                            className="absolute left-0 top-0 h-[56px] max-w-[96px] object-contain"
                          />
                        )}
                        <div className="font-bold text-center" style={{ fontSize: '34px', lineHeight: '42px' }}>
                          บันทึกข้อความ
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold whitespace-nowrap" style={{ fontSize: '21px' }}>ส่วนราชการ</span>
                          <span className="flex-1 border-b border-dotted border-black pl-1">
                            {companyName} {companyPhone ? `โทร. ${fmt(companyPhone)}` : ''}
                          </span>
                        </div>
                        <div className="flex gap-3">
                          <div className="flex-1 flex items-baseline gap-2">
                            <span className="font-bold whitespace-nowrap" style={{ fontSize: '21px' }}>ที่</span>
                            <span className="flex-1 border-b border-dotted border-black pl-1">{docNoFormatted}</span>
                          </div>
                          <div className="flex-1 flex items-baseline gap-2">
                            <span className="font-bold whitespace-nowrap" style={{ fontSize: '21px' }}>วันที่</span>
                            <span className="flex-1 border-b border-dotted border-black pl-1">{officialDate}</span>
                          </div>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold whitespace-nowrap" style={{ fontSize: '21px' }}>เรื่อง</span>
                          <span className="flex-1 border-b border-dotted border-black pl-1">{fmt(doc.subject)}</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 mt-3">
                        <div className="flex gap-2">
                          <span className="min-w-[60px] shrink-0">เรียน</span>
                          <span className="flex-1">{fmt(doc.recipient)}</span>
                        </div>
                        {doc.ref_contract_no && (
                          <div className="flex gap-2">
                            <span className="min-w-[60px] shrink-0">อ้างถึง</span>
                            <span className="flex-1">สัญญาเลขที่ {fmt(doc.ref_contract_no)}</span>
                          </div>
                        )}
                        {doc.attachments_text && (
                          <div className="flex gap-2">
                            <span className="min-w-[96px] shrink-0">สิ่งที่ส่งมาด้วย</span>
                            <span className="flex-1 whitespace-pre-wrap">{fmt(doc.attachments_text)}</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 mt-3">
                        {rawParagraphs.map((p, idx) => (
                          <p key={idx} className="whitespace-pre-wrap text-justify" style={{ textIndent: `${cfg.indentCm}cm` }}>
                            {fmt(p)}
                          </p>
                        ))}
                      </div>

                      {renderSignatureRowPreview(false)}
                    </div>
                    <div />
                  </>
                )}

                {mode === 'announcement' && (
                  <>
                    <div>
                      <div className="text-center space-y-1">
                        {cfg.showLogo && companyLogo && (
                          <img
                            src={companyLogo}
                            alt="Logo"
                            style={{ height: `${mmToPx(cfg.logoHeightMm)}px` }}
                            className="max-w-[180px] object-contain mx-auto mb-2"
                          />
                        )}
                        <div className="font-bold">
                          {announceKind}
                          {companyName}
                        </div>
                        <div>ที่&nbsp;&nbsp;{docNoFormatted}</div>
                        <div>เรื่อง&nbsp;&nbsp;{fmt(doc.subject)}</div>
                        <div className="w-[55%] mx-auto border-b border-black pt-1" />
                      </div>

                      <div className="space-y-2 mt-5">
                        {rawParagraphs.map((p, idx) => (
                          <p key={idx} className="whitespace-pre-wrap text-justify" style={{ textIndent: `${cfg.indentCm}cm` }}>
                            {fmt(p)}
                          </p>
                        ))}
                      </div>

                      <div className="mt-5" style={{ textIndent: '4cm' }}>
                        {announceKind === 'คำสั่ง' ? 'สั่ง ณ วันที่' : 'ประกาศ ณ วันที่'}&nbsp;&nbsp;{officialDate}
                      </div>

                      {renderSignatureRowPreview(false)}
                    </div>
                    <div />
                  </>
                )}
              </div>
            ) : (
              /* Envelope Configuration + Live Scaled Preview */
              <div className="max-w-4xl mx-auto space-y-5">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">ขนาดซองจดหมาย</label>
                      <select
                        value={envSizeId}
                        onChange={(e) => setEnvSizeId(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        {ENVELOPE_SIZES.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">ตราชั้นความเร็ว (มุมซ้ายล่าง)</label>
                      <select
                        value={urgencyLabel}
                        onChange={(e) => setUrgencyLabel(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="">ไม่ระบุ</option>
                        <option value="ด่วน">ด่วน</option>
                        <option value="ด่วนมาก">ด่วนมาก</option>
                        <option value="ด่วนที่สุด">ด่วนที่สุด</option>
                        <option value="เอกสารสำคัญ">เอกสารสำคัญ</option>
                      </select>
                    </div>
                    <div className="flex items-end gap-3 pb-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showDocNoOnEnv}
                          onChange={(e) => setShowDocNoOnEnv(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        แสดงเลขที่หนังสือ
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showStampBox}
                          onChange={(e) => setShowStampBox(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        กรอบแสตมป์
                      </label>
                    </div>
                  </div>

                  <PartnerPicker
                    compact
                    hideTextInput
                    selectedPartnerId={envPartnerId}
                    onSelectPartner={(p) => {
                      if (!p) {
                        setEnvPartnerId('');
                        return;
                      }
                      setEnvPartnerId(String(p.id));
                      const nextAddr = buildPartnerFullAddress(p, true);
                      const nextContact = p.contact_name || '';
                      const nextPhone = p.contact_phone || p.phone || '';
                      if (nextAddr) setRecipientAddress(nextAddr);
                      setRecipientContact(nextContact);
                      setRecipientPhone(nextPhone);
                      setShowContactOnEnv(Boolean(nextContact));
                      setShowPhoneOnEnv(Boolean(nextPhone));
                      if (!recipientName.trim()) {
                        setRecipientName(p.sector === 'government' ? `ผู้อำนวยการ${p.name}` : p.name);
                      }
                    }}
                    onSelectContact={(ct) => {
                      setRecipientContact(ct.full_name || '');
                      setShowContactOnEnv(Boolean(ct.full_name));
                      if (ct.phone) {
                        setRecipientPhone(ct.phone);
                        setShowPhoneOnEnv(true);
                      }
                    }}
                    label="ดึงข้อมูลผู้รับจากฐานข้อมูลคู่ค้า & ลูกค้า (จ่าหน้าซองอัตโนมัติ)"
                    placeholder="ค้นหาชื่อหน่วยงาน รหัสคู่ค้า หรือจังหวัด เพื่อดึงที่อยู่และเบอร์โทร..."
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">ชื่อผู้รับ (เรียน)</label>
                      <input
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">ที่อยู่ผู้รับ (สำหรับจ่าหน้าซอง)</label>
                      <textarea
                        rows={2}
                        value={recipientAddress}
                        onChange={(e) => setRecipientAddress(e.target.value)}
                        placeholder="เลขที่ หมู่ ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-600">ผู้ติดต่อ / ผู้รับเอกสาร (ถึง)</label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showContactOnEnv}
                            onChange={(e) => setShowContactOnEnv(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          แสดงบนซอง
                        </label>
                      </div>
                      <input
                        type="text"
                        value={recipientContact}
                        onChange={(e) => setRecipientContact(e.target.value)}
                        placeholder="เช่น คุณสมชาย ใจดี (ฝ่ายพัสดุ)"
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-600">เบอร์โทรศัพท์ผู้รับ</label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showPhoneOnEnv}
                            onChange={(e) => setShowPhoneOnEnv(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          แสดงบนซอง
                        </label>
                      </div>
                      <input
                        type="text"
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        placeholder="เช่น 042-222-456 / 08x-xxx-xxxx"
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto pb-2">
                  <div
                    className="bg-white mx-auto shadow-xl border border-slate-300 text-black relative flex flex-col justify-between"
                    style={{
                      width: `${envSize.widthMm * 3.1}px`,
                      height: `${envSize.heightMm * 3.1}px`,
                      padding: envSize.id === 'C4' ? '48px 56px' : '28px 38px',
                      fontFamily: activeFont.css
                    }}
                  >
                    <div className="flex justify-between items-start gap-4">
                      <div className="max-w-[58%] text-xs leading-snug flex items-start gap-2.5">
                        {cfg.showLogo && companyLogo && (
                          <img
                            src={companyLogo}
                            alt="Logo"
                            className={`${envSize.id === 'C4' ? 'max-h-12 max-w-[60px]' : 'max-h-9 max-w-[44px]'} object-contain shrink-0`}
                          />
                        )}
                        <div>
                          {showDocNoOnEnv && <div>ที่ {docNoFormatted}</div>}
                          <div className="font-bold text-sm">{companyName}</div>
                          {companyAddress && <div className="whitespace-pre-wrap">{fmt(companyAddress)}</div>}
                          {companyPhone && <div>โทร. {fmt(companyPhone)}</div>}
                        </div>
                      </div>
                      {showStampBox && (
                        <div className="w-16 h-20 border border-dashed border-slate-400 flex items-center justify-center text-center text-[10px] text-slate-400 leading-tight shrink-0">
                          ติดแสตมป์
                          <br />/ ชำระค่า
                          <br />
                          ฝากส่ง
                        </div>
                      )}
                    </div>

                    <div className="ml-[34%] my-auto text-base leading-relaxed">
                      <div>
                        <span className="font-bold">เรียน</span>&nbsp;&nbsp;{fmt(recipientName)}
                      </div>
                      {recipientAddress ? (
                        <div className="whitespace-pre-wrap text-sm mt-0.5">{fmt(recipientAddress)}</div>
                      ) : (
                        <div className="text-xs text-slate-300 italic mt-0.5">(เลือกคู่ค้าด้านบน หรือพิมพ์ที่อยู่ผู้รับ)</div>
                      )}
                      {showContactOnEnv && recipientContact && (
                        <div className="text-sm mt-0.5">ถึง {fmt(recipientContact)}</div>
                      )}
                      {showPhoneOnEnv && recipientPhone && (
                        <div className="text-sm">โทร. {fmt(recipientPhone)}</div>
                      )}
                    </div>

                    <div className="h-4" />

                    {urgencyLabel && (
                      <div className="absolute left-9 bottom-7 border-2 border-rose-600 text-rose-600 font-bold text-sm px-2.5 py-0.5 rounded">
                        {urgencyLabel}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
