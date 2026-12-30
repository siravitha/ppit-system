import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { X, Printer, QrCode, FileCheck2, Building2, FileCode2 } from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { buildPromptPayPayload, numberToThaiBahtText } from '../utils/saleCalc';
import { fetchSaleSettings, parseCompanyBankAccounts } from '../../../client/src/utils/centralData';
import { applyPrintLayout, escapePrintHtml as esc } from '../utils/printLayout';
import PrintPaperPreview from './PrintPaperPreview';

export default function SaleDocPrintModal({ doc, onClose, notify, templatePreview }) {
  const [detail, setDetail] = useState(doc);
  const [settings, setSettings] = useState({});
  const [copyMode, setCopyMode] = useState('original'); // 'original' | 'copy' | 'both'
  const isQuoteOrCn = ['QT', 'CN'].includes(doc?.doc_type);
  const [showBank, setShowBank] = useState(!isQuoteOrCn);
  const [showQr, setShowPromptPayQr] = useState(!isQuoteOrCn);
  const [showStamp, setShowStamp] = useState(true);
  const [showApproval, setShowSignature] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [detailStatus, setDetailStatus] = useState('');
  const [templates, setTemplates] = useState([]);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [selectedBankKey, setSelectedBankKey] = useState('default');

  const embedded = Boolean(templatePreview);
  const showPromptPayQr = embedded ? Boolean(templatePreview.show_qr_promptpay) : showQr;
  const showSignature = embedded ? Boolean(templatePreview.show_signature) : showApproval;

  useEffect(() => {
    let active = true;
    fetchSaleSettings().then((s) => active && setSettings(s || {})).catch(() => {});
    if (doc?.doc_type && !embedded) {
      apiRequest(`/api/erp/print-templates?doc_type=${encodeURIComponent(doc.doc_type)}&active_only=1`)
        .then((res) => {
          if (!active) return;
          const list = res?.data || [];
          setTemplates(list);
          const def = list.find((t) => Number(t.is_default) === 1 && t.doc_type === doc.doc_type) || list.find((t) => t.doc_type === doc.doc_type) || list[0];
          if (def) {
            setSelectedTplId(String(def.id));
            const allowPay = !['QT', 'CN'].includes(doc.doc_type);
            setShowBank(allowPay);
            setShowPromptPayQr(allowPay && Number(def.show_qr_promptpay) !== 0);
            setShowSignature(Number(def.show_signature) !== 0);
          }
        })
        .catch(() => {});
    }
    setDetail(doc);
    setDetailStatus('');
    if (doc?.id && (!Array.isArray(doc.items) || doc.approver_signature === undefined)) {
      setDetailStatus('loading');
      apiRequest(`/api/sale/documents/${doc.id}`)
        .then((res) => {
          if (!active) return;
          setDetail(res.data || doc);
          setDetailStatus(res.data ? '' : 'error');
        })
        .catch(() => { if (active) setDetailStatus('error'); });
    }
    return () => {
      active = false;
    };
  }, [doc, embedded]);

  const activeTpl = useMemo(
    () => templatePreview || templates.find((t) => String(t.id) === String(selectedTplId)) || null,
    [templatePreview, templates, selectedTplId]
  );
  const [landscape,setLandscape] = useState(false);
  const paper = activeTpl?.paper_size==='A5'?'A5':'A4';
  const showLogo = Number(activeTpl?.show_logo ?? 1)!==0;
  const showTax = Number(activeTpl?.show_tax_id ?? 1)!==0;
  const accent = /^#[0-9a-f]{6}$/i.test(activeTpl?.accent_color) ? activeTpl.accent_color : '#065f46';
  const extras = Array.isArray(activeTpl?.custom_fields) ? activeTpl.custom_fields : [];
  const companyBanks = useMemo(() => parseCompanyBankAccounts(settings), [settings]);
  const activeBanks = useMemo(() => {
    if (companyBanks.length === 0) return [];
    if (selectedBankKey === 'all') return companyBanks;
    if (selectedBankKey === 'default') {
      const def = companyBanks.find((b) => b.is_default) || companyBanks[0];
      return def ? [def] : [];
    }
    const found = companyBanks.find((b) => String(b.id) === String(selectedBankKey));
    return found ? [found] : [companyBanks[0]];
  }, [companyBanks, selectedBankKey]);
  const primaryActiveBank = activeBanks[0] || {};
  const promptPayTarget = primaryActiveBank.promptpay_id || settings.company_promptpay_id || settings.company_tax_id || '';
  const qrAmount = detail?.doc_type === 'RC' ? 0 : Number(detail?.balance_due || detail?.net_receivable || 0);

  useEffect(() => {
    let active = true;
    if (!showPromptPayQr || !promptPayTarget) {
      setQrDataUrl('');
      return undefined;
    }
    const payload = buildPromptPayPayload(promptPayTarget, qrAmount);
    if (!payload) {
      setQrDataUrl('');
      return undefined;
    }
    QRCode.toDataURL(payload, { width: 160, margin: 1 })
      .then((url) => active && setQrDataUrl(url))
      .catch(() => active && setQrDataUrl(''));
    return () => {
      active = false;
    };
  }, [showPromptPayQr, promptPayTarget, qrAmount]);

  const companyAddress = useMemo(() => {
    return buildPartnerFullAddress(
      {
        address: settings.company_address,
        address_line: settings.company_address_line,
        address_no: settings.company_address_no,
        address_building: settings.company_address_building,
        address_moo: settings.company_address_moo,
        address_soi: settings.company_address_soi,
        address_road: settings.company_address_road,
        address_subdistrict: settings.company_address_subdistrict,
        address_district: settings.company_address_district,
        province: settings.company_address_province,
        postal_code: settings.company_address_postal_code
      },
      false
    );
  }, [settings]);

  const fallbackTitle = useMemo(() => {
    const dt = detail?.doc_type;
    if (dt === 'TX') return { th: 'ใบกำกับภาษี / ใบแจ้งหนี้', en: 'TAX INVOICE / INVOICE' };
    if (dt === 'IV') return { th: 'ใบแจ้งหนี้ / ใบวางบิล', en: 'INVOICE' };
    if (dt === 'BL') return { th: 'ใบวางบิล', en: 'BILLING NOTE' };
    if (dt === 'RC') return { th: 'ใบเสร็จรับเงิน', en: 'OFFICIAL RECEIPT' };
    if (dt === 'CN') return { th: 'ใบลดหนี้', en: 'CREDIT NOTE' };
    if (dt === 'DN') return { th: 'ใบเพิ่มหนี้', en: 'DEBIT NOTE' };
    return { th: 'ใบเสนอราคา', en: 'QUOTATION' };
  }, [detail?.doc_type]);

  const headerTitle = {
    th: activeTpl?.header_title_th || fallbackTitle.th,
    en: activeTpl?.header_title_en || fallbackTitle.en
  };
  const terms = detail?.terms_text || activeTpl?.terms_text;
  const recipient = activeTpl?.signer_label_3 || (detail?.doc_type === 'BL' ? 'ผู้รับวางบิล / ลูกค้า' : 'ผู้รับเอกสาร / ลูกค้า');
  const approver =
    [activeTpl?.signer_label_2, detail?.approver_name].filter(Boolean).join(' · ') ||
    (detail?.doc_type === 'BL' ? 'ผู้วางบิล / ผู้มีอำนาจลงนาม' : 'ผู้มีอำนาจลงนาม');
  const isConsolidatedBl =
    detail?.doc_type === 'BL' &&
    (String(detail?.internal_notes || '').includes('[CONSOLIDATED_BL]') ||
      String(detail?.subject || '').includes('วางบิลรวม') ||
      (detail?.items || []).some((it) => String(it.unit || '') === 'บิล'));

  function buildCopyHtml(badgeLabel) {
    const d = detail || {};
    const items = d.items || [];
    const orgName = settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const taxId = settings.company_tax_id || '-';
    const branch = settings.company_branch || 'สำนักงานใหญ่';

    const bankHtml =
      showBank && activeBanks.length > 0
        ? `<div class="bank-box">
             <div class="box-title">ช่องทางชำระเงิน / โอนเงินเข้าบัญชี</div>
             ${activeBanks
               .map(
                 (bk, idx) => `
               <div style="${idx > 0 ? 'margin-top:4px;padding-top:4px;border-top:1px dashed #cbd5e1;' : ''}">
                 <div><strong>${esc(bk.bank_name)}</strong> ${bk.branch ? `สาขา${esc(bk.branch)}` : ''}${bk.account_type ? ` (${esc(bk.account_type)})` : ''}</div>
                 <div>เลขที่บัญชี: <strong class="mono">${esc(bk.account_no)}</strong></div>
                 <div>ชื่อบัญชี: ${esc(bk.account_name || orgName)}</div>
               </div>`
               )
               .join('')}
           </div>`
        : '';

    const qrHtml =
      showPromptPayQr && qrDataUrl
        ? `<div class="qr-box">
             <img src="${qrDataUrl}" alt="PromptPay QR" />
             <div class="qr-label">สแกนชำระ PromptPay</div>
           </div>`
        : '';

    // Paginate items by estimated millimeter height, splitting long multi-line descriptions across pages
    const subjectAndFooterMm = (d.subject ? 10 : 0) + (d.reason_text ? 10 : 0) + (activeTpl?.footer_note ? 6 : 0);
    const termsLines = terms ? String(terms).split(/\r?\n/).length : 0;
    const notesLines = d.notes ? String(d.notes).split(/\r?\n/).length : 0;
    const leftBottomMm =
      11 +
      (terms ? 10 + termsLines * 4.2 : 0) +
      (d.notes ? 10 + notesLines * 4.2 : 0) +
      (bankHtml || qrHtml ? 26 : 0);
    const hasNetRow =
      Number(d.wht_amount) > 0 || Number(d.retention_amount) > 0 || Number(d.penalty_amount) > 0;
    const totalsRows =
      4 +
      (Number(d.discount_amount) > 0 ? 1 : 0) +
      (Number(d.wht_amount) > 0 ? 1 : 0) +
      (Number(d.retention_amount) > 0 ? 1 : 0) +
      (Number(d.penalty_amount) > 0 ? 1 : 0) +
      (hasNetRow ? 1 : 0);
    const rightBottomMm = totalsRows * 7.2 + 6;
    const hasSchedules = d.billing_mode && d.billing_mode !== 'standard' && Array.isArray(d.schedules) && d.schedules.length > 0;
    const extraBottomMm =
      extras.length * 6 +
      (d.billing_mode && d.billing_mode !== 'standard' ? 14 : 0);
    const lastPageBottomMm = Math.max(leftBottomMm, rightBottomMm) + extraBottomMm + 4;

    const isRentalPrint = d.billing_mode === 'rental_equipment' || d.billing_mode === 'rental_software';
    const hasAnyDiscount = items.some((it) => Number(it.discount_amount || 0) > 0);
    const customM = activeTpl?.layout?.margins;
    const marginDeltaMm = customM ? (customM.top - 22) + (customM.bottom - 9) : 0;
    const MAX_INTERMEDIATE_MM = Math.max(
      60,
      (landscape ? (paper === 'A5' ? 59 : 101) : (paper === 'A5' ? 95 : 171)) - subjectAndFooterMm - marginDeltaMm
    );
    const MAX_LAST_PAGE_MM = Math.max(
      40,
      (landscape ? (paper === 'A5' ? 45 : 89) : (paper === 'A5' ? 79 : 169)) -
        subjectAndFooterMm -
        lastPageBottomMm -
        marginDeltaMm
    );

    const descWrapW = landscape ? (hasAnyDiscount ? 80 : 92) : (hasAnyDiscount ? 52 : 64);
    const descLineMm = (ln) => {
      const len = String(ln || '').trim().length;
      return Math.max(1, Math.ceil(len / descWrapW)) * 4.05;
    };

    const itemPages = [];
    let curItems = [];
    let curMm = 0;

    items.forEach((it, idx) => {
      const lineNo = idx + 1;
      const nameLen = String((it.sku ? `[${it.sku}] ` : '') + (it.item_name || '')).trim().length;
      const nameLines = Math.max(1, Math.ceil(nameLen / (landscape ? 72 : (hasAnyDiscount ? 42 : 48))));
      const nameMm = 3.2 + nameLines * 4.6;
      const rawDesc = String(it.description || '').trim();
      const rawLines = rawDesc ? rawDesc.split(/\r?\n/) : [];

      if (rawLines.length === 0) {
        if (curItems.length > 0 && curMm + nameMm > MAX_INTERMEDIATE_MM) {
          itemPages.push(curItems);
          curItems = [];
          curMm = 0;
        }
        curItems.push({ it, idx: lineNo, isContinuation: false, descChunk: '', estMm: nameMm });
        curMm += nameMm;
        return;
      }

      const firstLineMm = descLineMm(rawLines[0]);
      if (curItems.length > 0 && curMm + nameMm + firstLineMm > MAX_INTERMEDIATE_MM) {
        itemPages.push(curItems);
        curItems = [];
        curMm = 0;
      }

      let isCont = false;
      let chunkLines = [];
      let chunkMm = nameMm;

      for (const ln of rawLines) {
        const lnMm = descLineMm(ln);
        if (chunkLines.length > 0 && curMm + chunkMm + lnMm > MAX_INTERMEDIATE_MM) {
          curItems.push({
            it,
            idx: lineNo,
            isContinuation: isCont,
            descChunk: chunkLines.join('\n'),
            estMm: chunkMm,
          });
          itemPages.push(curItems);
          curItems = [];
          curMm = 0;
          isCont = true;
          chunkLines = [];
          chunkMm = 6.2;
        }
        chunkLines.push(ln);
        chunkMm += lnMm;
      }

      curItems.push({
        it,
        idx: lineNo,
        isContinuation: isCont,
        descChunk: chunkLines.join('\n'),
        estMm: chunkMm,
      });
      curMm += chunkMm;
    });

    if (curItems.length > 0 || itemPages.length === 0) itemPages.push(curItems);

    // Ensure the final page leaves enough room for totals, notes/terms/QR, and signatures
    let guard = 0;
    while (guard++ < 12) {
      const lastPage = itemPages[itemPages.length - 1];
      const lastMm = lastPage.reduce((s, r) => s + (r.estMm || 0), 0);
      if (lastMm <= MAX_LAST_PAGE_MM) break;

      if (lastPage.length > 1) {
        const popped = lastPage.pop();
        itemPages.push([popped]);
      } else if (lastPage.length === 1) {
        const row = lastPage[0];
        const lines = row.descChunk ? row.descChunk.split(/\r?\n/) : [];
        if (lines.length <= 1) {
          itemPages.push([]);
          break;
        }
        // Keep a prefix on the current page and move trailing lines that fit MAX_LAST_PAGE_MM to the new last page
        const tailBudget = Math.max(8, MAX_LAST_PAGE_MM - 6.2);
        let tailMm = 0;
        let splitIdx = lines.length - 1;
        for (let i = lines.length - 1; i >= 1; i--) {
          const lm = descLineMm(lines[i]);
          if (i < lines.length - 1 && tailMm + lm > tailBudget) {
            splitIdx = i + 1;
            break;
          }
          tailMm += lm;
          splitIdx = i;
        }
        const headLines = lines.slice(0, splitIdx);
        const tailLines = lines.slice(splitIdx);
        const headBaseMm = row.isContinuation
          ? 6.2
          : 3.2 +
            Math.max(
              1,
              Math.ceil(
                String((row.it.sku ? `[${row.it.sku}] ` : '') + (row.it.item_name || '')).trim()
                  .length / (landscape ? 68 : 42)
              )
            ) *
              4.6;
        row.descChunk = headLines.join('\n');
        row.estMm = headBaseMm + headLines.reduce((s, l) => s + descLineMm(l), 0);
        const tailRow = {
          it: row.it,
          idx: row.idx,
          isContinuation: true,
          descChunk: tailLines.join('\n'),
          estMm: 6.2 + tailLines.reduce((s, l) => s + descLineMm(l), 0),
        };
        itemPages.push([tailRow]);
        if (tailRow.estMm <= MAX_LAST_PAGE_MM) break;
      } else {
        break;
      }
    }

    const totalPages = itemPages.length;

    const itemPagesHtml = itemPages
      .map((pageItems, pIdx) => {
        const pageNo = pIdx + 1;
        const isLastPage = pageNo === totalPages;
        const pageRowsHtml = pageItems
          .map(({ it, idx, isContinuation, descChunk }) =>
            isContinuation
              ? `
      <tr class="cont-row">
        <td class="tc"></td>
        <td>
          <div class="cont-label">(ต่อจากรายการที่ ${idx})</div>
          ${descChunk ? `<div class="item-desc">${esc(descChunk)}</div>` : ''}
        </td>
        <td></td>
        <td></td>
        <td></td>
        ${hasAnyDiscount ? '<td></td>' : ''}
        <td></td>
      </tr>`
              : `
      <tr>
        <td class="tc">${esc(idx)}</td>
        <td>
          <div class="item-name">${it.sku ? `<span class="mono" style="color:#475569;font-size:10px">[${esc(it.sku)}]</span> ` : ''}${esc(it.item_name)}</div>
          ${descChunk ? `<div class="item-desc">${esc(descChunk)}</div>` : ''}
        </td>
        <td class="tc num">${isContinuation ? '' : Number(it.qty || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })}</td>
        <td class="tc">${isContinuation ? '' : esc(it.unit || 'หน่วย')}</td>
        <td class="tr num">${isContinuation ? '' : `${formatCurrency(it.unit_price)}${isRentalPrint && it.charge_type !== 'one_time' ? `<div style="font-size:9.5px;color:#64748b;">(${esc(it.period_count || d.contract_months || 1)} ด.)</div>` : ''}`}</td>
        ${hasAnyDiscount ? `<td class="tr num">${isContinuation ? '' : (Number(it.discount_amount) > 0 ? formatCurrency(it.discount_amount) : '-')}</td>` : ''}
        <td class="tr num fw">${isContinuation ? '' : formatCurrency(it.line_total)}</td>
      </tr>`
          )
          .join('');

        const orgMetaParts = [
          showTax ? `<span style="white-space:nowrap">เลขประจำตัวผู้เสียภาษี: <strong>${esc(taxId)}</strong> (${esc(branch)})</span>` : '',
          settings.company_phone ? `<span style="white-space:nowrap">โทร: ${esc(settings.company_phone)}</span>` : '',
          settings.company_email ? `<span style="white-space:nowrap">${esc(settings.company_email)}</span>` : ''
        ].filter(Boolean);
        const refParts = [d.source_doc_number, d.reference_no].filter((v, i, a) => v && a.indexOf(v) === i);
        const middleSignerLabel = [activeTpl?.signer_label_1, d.salesperson_name].filter(Boolean).join(' · ');

        return `
    <div class="sheet" data-print-layout>
      ${d.status === 'ยกเลิก' ? '<div class="void-watermark">ยกเลิก / VOID</div>' : ''}
      <div class="top-band">
        <div class="company-block">
          ${showLogo && settings.company_logo ? `<div data-print-block="logo"><img class="logo" src="${esc(settings.company_logo)}" alt="Logo" /></div>` : ''}
          <div data-print-block="company">
            <div class="org-name">${esc(orgName)}</div>
            <div class="org-sub">${esc(companyAddress || '')}</div>
            <div class="org-sub" style="display:flex;flex-wrap:wrap;column-gap:12px;row-gap:1px;">${orgMetaParts.join('')}</div>
          </div>
        </div>
        <div class="doc-title-block" data-print-block="title">
          <div style="display:flex;justify-content:flex-end;gap:6px;align-items:center;margin-bottom:6px;">
            <div class="copy-pill" style="margin-bottom:0;">${esc(badgeLabel)}</div>
            ${totalPages > 1 ? `<div class="copy-pill" style="margin-bottom:0;border-color:#0284c7;color:#0284c7;">หน้า ${pageNo}/${totalPages}</div>` : ''}
          </div>
          <div class="doc-th">${esc(headerTitle.th)}</div>
          <div class="doc-en">${esc(headerTitle.en)}</div>
        </div>
      </div>

      <div class="meta-grid">
        <div class="cust-box" data-print-block="customer">
          <div class="box-title">ลูกค้า / Customer</div>
          <div class="cust-name">${esc(d.customer_name)}</div>
          <div class="cust-line">${esc(d.customer_address || '-')}</div>
          <div class="cust-line">
            เลขผู้เสียภาษี: <strong>${esc(d.customer_tax_id || '-')}</strong>${d.customer_tax_id && d.customer_tax_id !== '-' ? ` (${esc(d.customer_branch || 'สำนักงานใหญ่')})` : ''}
          </div>
          ${d.customer_contact || d.customer_phone ? `<div class="cust-line">ผู้ติดต่อ: ${esc(d.customer_contact || '-')} ${d.customer_phone ? `โทร: ${esc(d.customer_phone)}` : ''}</div>` : ''}
        </div>
        <div class="info-box" data-print-block="document">
          <table>
            <tr><td>เลขที่เอกสาร:</td><td class="tr fw mono">${esc(d.doc_number)}</td></tr>
            <tr><td>วันที่เอกสาร:</td><td class="tr">${esc(formatThaiDate(d.doc_date))}</td></tr>
            ${d.due_date ? `<tr><td>${d.doc_type === 'QT' ? 'ยืนราคาถึง:' : d.doc_type === 'BL' ? 'วันนัดชำระ:' : 'ครบกำหนด:'}</td><td class="tr">${esc(formatThaiDate(d.due_date))}</td></tr>` : ''}
            ${refParts.length ? `<tr><td>${['CN', 'DN'].includes(d.doc_type) ? 'อ้างอิงใบกำกับภาษีเดิม:' : 'อ้างอิง:'}</td><td class="tr">${esc(refParts.join(' • '))}</td></tr>` : ''}
            ${d.contract_no ? `<tr><td>เลขที่สัญญา:</td><td class="tr">${esc(d.contract_no)}</td></tr>` : ''}
            ${d.salesperson_name ? `<tr><td>ผู้ขาย/ผู้จัดทำ:</td><td class="tr">${esc(d.salesperson_name)}</td></tr>` : ''}
            ${d.doc_type === 'TX' && d.wht_cert_no ? `<tr><td>เลขที่ 50 ทวิ:</td><td class="tr"><strong>${esc(d.wht_cert_no)}</strong></td></tr>` : ''}
          </table>
        </div>
      </div>

      ${d.subject ? `<div class="subject-bar" data-print-block="subject"><strong>เรื่อง / โครงการ:</strong> ${esc(d.subject)}</div>` : ''}
      ${d.reason_text ? `<div class="subject-bar" style="background:#fff1f2;border-color:#fecdd3;color:#881337;"><strong>เหตุผลในการออก${d.doc_type === 'CN' ? 'ใบลดหนี้' : d.doc_type === 'DN' ? 'ใบเพิ่มหนี้' : 'เอกสาร'}:</strong> ${esc(d.reason_text)}</div>` : ''}

      <div class="items-wrap">
        <table class="items-table" data-print-block="items">
          <thead>
            <tr>
              <th style="width:34px" class="tc">ลำดับ</th>
              <th class="tc">${isConsolidatedBl ? 'เลขที่ใบแจ้งหนี้ / รายละเอียดเอกสาร' : 'รายการ / รายละเอียด'}</th>
              <th style="width:46px" class="tc">จำนวน</th>
              <th style="width:48px" class="tc">หน่วย</th>
              <th style="width:88px" class="tc">${isConsolidatedBl ? 'ยอดตามบิล' : isRentalPrint ? 'ราคา/เดือน' : 'ราคา/หน่วย'}</th>
              ${hasAnyDiscount ? '<th style="width:74px" class="tc">ส่วนลด</th>' : ''}
              <th style="width:92px" class="tc">${isConsolidatedBl ? 'ยอดวางบิล' : 'จำนวนเงิน'}</th>
            </tr>
          </thead>
          <tbody>
            ${pageRowsHtml}
            <tr class="filler-row"><td></td><td></td><td></td><td></td><td></td>${hasAnyDiscount ? '<td></td>' : ''}<td></td></tr>
          </tbody>
          ${!isLastPage ? `<tfoot><tr><td colspan="${hasAnyDiscount ? 7 : 6}" class="tr" style="background:#f8fafc;color:#475569;font-weight:600;padding:4px 8px;">มีต่อหน้าถัดไป / Continued on next page (หน้า ${pageNo}/${totalPages})</td></tr></tfoot>` : ''}
        </table>
      </div>

      ${isLastPage ? `
      <div class="bottom-grid">
        <div class="left-notes" data-print-block="notes">
          <div class="baht-text">ตัวอักษร: <strong>(${esc(numberToThaiBahtText(isConsolidatedBl ? d.net_receivable : d.grand_total))})</strong></div>
          ${terms ? `<div class="terms-box"><div class="box-title">เงื่อนไข / Terms</div><div>${esc(terms).replace(/\n/g, '<br/>')}</div></div>` : ''}
          ${d.notes ? `<div class="terms-box"><div class="box-title">หมายเหตุ</div><div>${esc(d.notes).replace(/\n/g, '<br/>')}</div></div>` : ''}
          <div class="pay-row">${bankHtml}${qrHtml}</div>
        </div>
        <div class="totals-box" data-print-block="totals">
          <table>
            <tr><td>รวมเป็นเงิน</td><td class="tr num">${formatCurrency(d.subtotal)}</td></tr>
            ${Number(d.discount_amount) > 0 ? `<tr><td>หักส่วนลด</td><td class="tr num">-${formatCurrency(d.discount_amount)}</td></tr>` : ''}
            <tr><td>มูลค่าก่อนภาษีมูลค่าเพิ่ม</td><td class="tr num">${formatCurrency(d.price_before_vat)}</td></tr>
            <tr><td>ภาษีมูลค่าเพิ่ม (${Number(d.vat_rate || 0)}%)</td><td class="tr num">${formatCurrency(d.vat_amount)}</td></tr>
            <tr class="grand-row"><td>จำนวนเงินรวมทั้งสิ้น</td><td class="tr num">${formatCurrency(d.grand_total)}</td></tr>
            ${Number(d.wht_amount) > 0 ? `<tr><td>หัก ณ ที่จ่าย (${esc(d.wht_rate)}%)</td><td class="tr num">-${formatCurrency(d.wht_amount)}</td></tr>` : ''}
            ${Number(d.retention_amount) > 0 ? `<tr><td>หักเงินประกันผลงาน</td><td class="tr num">-${formatCurrency(d.retention_amount)}</td></tr>` : ''}
            ${Number(d.penalty_amount) > 0 ? `<tr><td>หักค่าปรับล่าช้า</td><td class="tr num">-${formatCurrency(d.penalty_amount)}</td></tr>` : ''}
            ${Number(d.wht_amount) > 0 || Number(d.retention_amount) > 0 || Number(d.penalty_amount) > 0 ? `<tr class="net-row"><td>ยอดรับชำระสุทธิ</td><td class="tr num">${formatCurrency(d.net_receivable)}</td></tr>` : ''}
          </table>
        </div>
      </div>

      ${extras.length ? `<div data-print-block="extra">${extras.map(f=>`<div><strong>${esc(f.label)}</strong> ${esc(f.default_value || '')}</div>`).join('')}</div>` : ''}
      ${d.billing_mode && d.billing_mode !== 'standard' ? `
        <div class="terms-box" style="margin-top:8px;">
          <div class="box-title">${d.billing_mode === 'milestone' ? 'การแบ่งชำระตามงวดงาน' : `เงื่อนไขสัญญาเช่ารายเดือน (${esc(d.contract_months || 1)} เดือน)`}</div>
          ${(d.billing_mode === 'rental_equipment' || d.billing_mode === 'rental_software') ? `
            <div>ค่าบริการรายเดือน: <strong>${formatCurrency(d.monthly_subtotal || 0)} บาท/เดือน</strong>${Number(d.onetime_subtotal) > 0 ? ` • ค่าใช้จ่ายครั้งเดียว: <strong>${formatCurrency(d.onetime_subtotal)} บาท</strong>` : ''}${d.rental_start_date ? ` • ระยะเวลา: ${esc(formatThaiDate(d.rental_start_date))} - ${esc(formatThaiDate(d.rental_end_date || ''))}` : ''}</div>
          ` : ''}
          ${hasSchedules ? `<div style="margin-top:2px;color:#475569;">รายละเอียดกำหนดการชำระเงินทั้งหมด <strong>${d.schedules.length} งวด</strong> แสดงใน <strong>เอกสารแนบท้าย</strong></div>` : ''}
        </div>
      ` : ''}
      ` : ''}
      <div class="sign-grid" data-print-block="signatures">
        <div class="sign-col">
          <div class="sign-space"></div>
          <div class="sign-line"></div>
          <div class="sign-label">${esc(recipient)}</div>
          <div class="sign-date">วันที่ ....... / ....... / .............</div>
        </div>
        <div class="sign-col">
          <div class="sign-space"></div>
          ${middleSignerLabel ? `<div class="sign-line"></div><div class="sign-label">${esc(middleSignerLabel)}</div><div class="sign-date">วันที่ ....... / ....... / .............</div>` : ''}
        </div>
        <div class="sign-col">
          <div class="sign-space" style="gap:8px;align-items:flex-end;padding-bottom:3px;">
            ${showStamp && settings.company_stamp ? `<img class="stamp" src="${esc(settings.company_stamp)}" alt="Stamp" />` : ''}
            ${showSignature && d.approver_signature ? `<img class="sig-img" src="${esc(d.approver_signature)}" alt="Signature" />` : ''}
          </div>
          <div class="sign-line"></div>
          <div class="sign-label">${esc(approver)}</div>
          <div class="sign-date">${esc(d.approver_position || orgName)}</div>
        </div>
      </div>
      ${activeTpl?.footer_note ? `<div data-print-block="footer" style="white-space:pre-wrap;margin-top:8px;font-size:11px;color:#475569;flex-shrink:0">${esc(activeTpl.footer_note)}</div>` : ''}
    </div>`;
      })
      .join('');

    let attachmentHtml = '';
    if (hasSchedules) {
      const scheds = d.schedules;
      const useTwoCols = scheds.length >= 16;
      const rowsPerAttPage = useTwoCols
        ? (landscape ? 28 : (paper === 'A5' ? 24 : 48))
        : (landscape ? (paper === 'A5' ? 10 : 15) : (paper === 'A5' ? 14 : 27));
      const attPages = [];
      for (let i = 0; i < scheds.length; i += rowsPerAttPage) {
        attPages.push(scheds.slice(i, i + rowsPerAttPage));
      }
      const attTotalPages = attPages.length;
      const totalSchedAmount = scheds.reduce((s, sc) => s + Number(sc.amount || 0), 0);
      const orgMetaPartsAtt = [
        showTax ? `<span style="white-space:nowrap">เลขประจำตัวผู้เสียภาษี: <strong>${esc(taxId)}</strong> (${esc(branch)})</span>` : '',
        settings.company_phone ? `<span style="white-space:nowrap">โทร: ${esc(settings.company_phone)}</span>` : '',
        settings.company_email ? `<span style="white-space:nowrap">${esc(settings.company_email)}</span>` : ''
      ].filter(Boolean);
      const middleSignerLabelAtt = [activeTpl?.signer_label_1, d.salesperson_name].filter(Boolean).join(' · ');

      const renderTwoColTable = (list, offset) => `
        <table class="items-table" style="margin-bottom:0;font-size:10.5px;">
          <thead>
            <tr>
              <th class="tc" style="width:34px;padding:4px 3px;">งวด</th>
              <th style="padding:4px 5px;">รายละเอียด</th>
              <th class="tc" style="width:74px;padding:4px 3px;">ครบกำหนด</th>
              <th class="tr" style="width:78px;padding:4px 5px;">ยอดเงิน</th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map(
                (sc, idx) => `
              <tr>
                <td class="tc" style="padding:2.5px 3px;font-size:10.5px;">${esc(sc.seq_no || offset + idx + 1)}</td>
                <td style="padding:2.5px 5px;font-size:10.5px;">${esc(sc.title || '')}</td>
                <td class="tc" style="padding:2.5px 3px;font-size:10.5px;white-space:nowrap;">${sc.due_date ? esc(formatThaiDate(sc.due_date)) : '-'}</td>
                <td class="tr num fw" style="padding:2.5px 5px;font-size:10.5px;">${formatCurrency(sc.amount || 0)}</td>
              </tr>`
              )
              .join('')}
            <tr class="filler-row"><td></td><td></td><td></td><td></td></tr>
          </tbody>
        </table>`;

      attachmentHtml = attPages
        .map((pageScheds, aIdx) => {
          const attPageNo = aIdx + 1;
          const isLastAtt = attPageNo === attTotalPages;
          const baseOffset = aIdx * rowsPerAttPage;
          let tableContentHtml = '';
          if (useTwoCols) {
            const half = Math.ceil(pageScheds.length / 2);
            const leftList = pageScheds.slice(0, half);
            const rightList = pageScheds.slice(half);
            tableContentHtml = `
              <div class="items-wrap" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:stretch;">
                ${renderTwoColTable(leftList, baseOffset)}
                ${renderTwoColTable(rightList, baseOffset + half)}
              </div>`;
          } else {
            const schedRowsHtml = pageScheds
              .map(
                (sc, idx) => `
              <tr>
                <td class="tc">${esc(sc.seq_no || baseOffset + idx + 1)}</td>
                <td>${esc(sc.title || '')}</td>
                <td class="tc">${sc.due_date ? esc(formatThaiDate(sc.due_date)) : '-'}</td>
                <td class="tr num">${Number(sc.percent || 0).toFixed(2)}%</td>
                <td class="tr num fw">${formatCurrency(sc.amount || 0)}</td>
              </tr>`
              )
              .join('');
            tableContentHtml = `
              <div class="items-wrap">
                <table class="items-table">
                  <thead>
                    <tr>
                      <th class="tc" style="width:52px">งวดที่</th>
                      <th>รายละเอียดงวดชำระ</th>
                      <th class="tc" style="width:110px">ครบกำหนด</th>
                      <th class="tr" style="width:76px">สัดส่วน (%)</th>
                      <th class="tr" style="width:130px">ยอดเงิน (รวม VAT)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${schedRowsHtml}
                    <tr class="filler-row"><td></td><td></td><td></td><td></td><td></td></tr>
                  </tbody>
                  ${!isLastAtt ? `<tfoot><tr><td colspan="5" class="tr" style="background:#f8fafc;color:#475569;font-weight:600;padding:4px 8px;">มีต่อเอกสารแนบท้ายหน้าถัดไป (หน้า ${attPageNo}/${attTotalPages})</td></tr></tfoot>` : ''}
                </table>
              </div>`;
          }

          return `
    <div class="sheet" data-print-layout>
      ${d.status === 'ยกเลิก' ? '<div class="void-watermark">ยกเลิก / VOID</div>' : ''}
      <div class="top-band">
        <div class="company-block">
          ${showLogo && settings.company_logo ? `<div><img class="logo" src="${esc(settings.company_logo)}" alt="Logo" /></div>` : ''}
          <div>
            <div class="org-name">${esc(orgName)}</div>
            <div class="org-sub">${esc(companyAddress || '')}</div>
            <div class="org-sub" style="display:flex;flex-wrap:wrap;column-gap:12px;row-gap:1px;">${orgMetaPartsAtt.join('')}</div>
          </div>
        </div>
        <div class="doc-title-block">
          <div style="display:flex;justify-content:flex-end;gap:6px;align-items:center;margin-bottom:6px;">
            <div class="copy-pill" style="margin-bottom:0;">เอกสารแนบท้าย • ${esc(badgeLabel)}</div>
            ${attTotalPages > 1 ? `<div class="copy-pill" style="margin-bottom:0;border-color:#0284c7;color:#0284c7;">หน้า ${attPageNo}/${attTotalPages}</div>` : ''}
          </div>
          <div class="doc-th">${d.billing_mode === 'milestone' ? 'ตารางงวดงานและการชำระเงิน' : `ตารางสัญญาเช่ารายเดือน (${esc(d.contract_months || scheds.length)} เดือน)`}</div>
          <div class="doc-en">PAYMENT SCHEDULE ATTACHMENT</div>
        </div>
      </div>

      <div class="subject-bar" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 16px;">
        <div><strong>อ้างอิง${esc(headerTitle.th)}:</strong> <span class="mono fw">${esc(d.doc_number)}</span> • <strong>วันที่:</strong> ${esc(formatThaiDate(d.doc_date))}</div>
        <div><strong>ลูกค้า:</strong> ${esc(d.customer_name)}</div>
        ${(d.billing_mode === 'rental_equipment' || d.billing_mode === 'rental_software') ? `
          <div style="width:100%;font-size:11.5px;color:#334155;">
            ค่าบริการรายเดือน: <strong>${formatCurrency(d.monthly_subtotal || 0)} บาท/เดือน</strong>
            ${Number(d.onetime_subtotal) > 0 ? ` • ค่าใช้จ่ายครั้งเดียว: <strong>${formatCurrency(d.onetime_subtotal)} บาท</strong>` : ''}
            ${d.rental_start_date ? ` • ระยะเวลาสัญญา: <strong>${esc(formatThaiDate(d.rental_start_date))} – ${esc(formatThaiDate(d.rental_end_date || ''))}</strong>` : ''}
          </div>
        ` : ''}
        ${d.subject ? `<div style="width:100%;font-size:11.5px;color:#334155;"><strong>เรื่อง / โครงการ:</strong> ${esc(d.subject)}</div>` : ''}
      </div>

      ${tableContentHtml}

      ${isLastAtt ? `
        <div class="baht-text" style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px;flex-shrink:0;">
          <span>รวมทั้งหมด <strong>${scheds.length} งวด</strong> • ตัวอักษร: <strong>(${esc(numberToThaiBahtText(totalSchedAmount))})</strong></span>
          <span class="num fw" style="font-size:13.5px;color:#065f46;">ยอดรวมทั้งสิ้น ${formatCurrency(totalSchedAmount)} บาท</span>
        </div>
      ` : ''}

      <div class="sign-grid">
        <div class="sign-col">
          <div class="sign-space"></div>
          <div class="sign-line"></div>
          <div class="sign-label">${esc(recipient)}</div>
          <div class="sign-date">วันที่ ....... / ....... / .............</div>
        </div>
        <div class="sign-col">
          <div class="sign-space"></div>
          ${middleSignerLabelAtt ? `<div class="sign-line"></div><div class="sign-label">${esc(middleSignerLabelAtt)}</div><div class="sign-date">วันที่ ....... / ....... / .............</div>` : ''}
        </div>
        <div class="sign-col">
          <div class="sign-space" style="gap:8px;align-items:flex-end;padding-bottom:3px;">
            ${showStamp && settings.company_stamp ? `<img class="stamp" src="${esc(settings.company_stamp)}" alt="Stamp" />` : ''}
            ${showSignature && d.approver_signature ? `<img class="sig-img" src="${esc(d.approver_signature)}" alt="Signature" />` : ''}
          </div>
          <div class="sign-line"></div>
          <div class="sign-label">${esc(approver)}</div>
          <div class="sign-date">${esc(d.approver_position || orgName)}</div>
        </div>
      </div>
    </div>`;
        })
        .join('');
    }

    return itemPagesHtml + attachmentHtml;
  }

  function buildPrintHtml(autoPrint = false) {
    const pages =
      copyMode === 'both'
        ? [buildCopyHtml('ต้นฉบับ / ORIGINAL'), buildCopyHtml('สำเนา / COPY')]
        : [buildCopyHtml(copyMode === 'copy' ? 'สำเนา / COPY' : 'ต้นฉบับ / ORIGINAL')];
    const sheetH = landscape ? (paper === 'A5' ? 148 : 210) : (paper === 'A5' ? 210 : 297);

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${esc(detail?.doc_number || 'PPIT Sale')}</title>
  <link rel="stylesheet" href="/fonts/fonts.css" />
  <style>
    @page { size: ${paper} ${landscape?'landscape':'portrait'}; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Sarabun', 'Noto Sans Thai', sans-serif; color: #0f172a; font-size: 13px; line-height: 1.5; background: #fff; }
    .sheet { position: relative; height: ${sheetH}mm; padding: 22mm 10mm 9mm; display: flex; flex-direction: column; overflow: hidden; page-break-after: always; }
    .sheet:last-child { page-break-after: auto; }
    .items-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; margin-bottom: 8px; overflow: hidden; }
    .items-table { width: 100%; border-collapse: collapse; flex: 1; }
    .items-table tbody tr.filler-row td { height: 100%; border-top: none; border-bottom: 1px solid #cbd5e1; }
    .items-table tr.cont-row td { border-top: none; padding-top: 2px; }
    .cont-label { font-size: 10px; color: #64748b; font-style: italic; margin-bottom: 2px; }
    .void-watermark { position: absolute; top: 42%; left: 50%; transform: translate(-50%, -50%) rotate(-24deg); font-size: 64px; font-weight: 800; color: rgba(225, 29, 72, 0.16); border: 6px solid rgba(225, 29, 72, 0.18); padding: 8px 28px; pointer-events: none; z-index: 10; }
    .top-band { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
    .company-block { display: flex; align-items: flex-start; gap: 10px; flex: 1; }
    .logo { max-height: 54px; max-width: 96px; object-fit: contain; }
    .org-name { font-size: 16px; font-weight: 700; color: #0f172a; line-height: 1.4; }
    .org-sub { font-size: 11.5px; color: #334155; line-height: 1.42; }
    .doc-title-block { text-align: right; min-width: 195px; }
    .copy-pill { display: inline-block; font-size: 10px; font-weight: 700; padding: 2px 8px; border: 1px solid #334155; border-radius: 4px; margin-bottom: 3px; }
    .doc-th { font-size: 18px; font-weight: 700; color: ${accent}; line-height: 1.45; padding-top: 2px; }
    .doc-en { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #475569; }
    .meta-grid { display: flex; gap: 10px; margin-bottom: 8px; }
    .cust-box { flex: 1.35; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; }
    .info-box { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; }
    .info-box table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .info-box td { padding: 1.5px 0; }
    .box-title { font-size: 10.5px; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 2px; }
    .cust-name { font-size: 13.5px; font-weight: 700; }
    .cust-line { font-size: 12px; color: #334155; }
    .subject-bar { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 10px; margin-bottom: 8px; font-size: 12.5px; }
    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    .items-table th { background: #f1f5f9; border: 1px solid #94a3b8; padding: 5px 6px; font-size: 11.5px; font-weight: 700; }
    .items-table td { border-left: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1; border-top: none; border-bottom: none; padding: 4px 6px; vertical-align: top; font-size: 12px; line-height: 1.45; }
    .items-table tfoot td { border: 1px solid #94a3b8; }
    .item-name { font-weight: 600; }
    .item-desc { font-size: 11px; color: #475569; margin-top: 1px; white-space: pre-wrap; }
    .tc { text-align: center; } .tr { text-align: right; } .fw { font-weight: 700; }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mono { font-family: ui-monospace, monospace; }
    .bottom-grid { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 14px; flex-shrink: 0; }
    .left-notes { flex: 1.3; display: flex; flex-direction: column; gap: 6px; }
    .baht-text { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 9px; font-size: 12px; }
    .terms-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 9px; font-size: 11.5px; color: #334155; }
    .pay-row { display: flex; gap: 8px; align-items: center; }
    .bank-box { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 9px; font-size: 11.5px; }
    .qr-box { text-align: center; border: 1px solid #cbd5e1; border-radius: 6px; padding: 4px; }
    .qr-box img { width: 72px; height: 72px; display: block; margin: 0 auto; }
    .qr-label { font-size: 9.5px; color: #475569; margin-top: 2px; }
    .totals-box { flex: 0.9; border: 1px solid #94a3b8; border-radius: 6px; overflow: hidden; }
    .totals-box table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .totals-box td { padding: 4px 8px; border-bottom: 1px solid #e2e8f0; }
    .grand-row td { background: #ecfdf5; font-weight: 700; font-size: 13.5px; color: #065f46; border-top: 1px solid #6ee7b7; border-bottom: 1px solid #6ee7b7; }
    .net-row td { background: #eef2ff; font-weight: 700; color: #3730a3; }
    .sign-grid { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; margin-top: 12px; page-break-inside: avoid; flex-shrink: 0; }
    .sign-col { flex: 1; text-align: center; }
    .sign-space { height: 56px; display: flex; align-items: flex-end; justify-content: center; }
    .sig-img { max-height: 48px; max-width: 150px; object-fit: contain; }
    .sign-line { border-bottom: 1px solid #334155; margin: 0 12px 4px; }
    .sign-label { font-size: 12px; font-weight: 600; }
    .sign-date { font-size: 11px; color: #475569; }
    .stamp-col { display: flex; justify-content: center; align-items: center; min-height: 68px; }
    .stamp { max-height: 52px; max-width: 96px; opacity: 0.88; object-fit: contain; }
    .stamp-placeholder { width: 74px; height: 74px; border: 1px dashed #cbd5e1; border-radius: 999px; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #94a3b8; text-align: center; padding: 6px; }
  </style>
</head>
<body>
  ${pages.join('')}
  ${autoPrint ? '<script>window.onload = function(){ setTimeout(function(){ window.print(); }, 200); };</script>' : ''}
</body>
</html>`;

    return applyPrintLayout(html, activeTpl?.layout, { preview: !autoPrint });
  }

  function handlePrint() {
    const win = window.open('', '_blank', 'width=960,height=900');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up', 'error');
      return;
    }
    win.document.open();
    win.document.write(buildPrintHtml(true));
    win.document.close();
  }

  const renderPaper = () => <PrintPaperPreview html={buildPrintHtml()} paper={paper} landscape={landscape} />;
  if (embedded) {
    if (detailStatus === 'loading') return <p role="status">กำลังโหลดข้อมูลเอกสาร...</p>;
    if (detailStatus === 'error') return <p role="status">โหลดรายละเอียดเอกสารไม่ได้ กรุณาเลือกเอกสารอื่น</p>;
    return renderPaper();
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="พิมพ์เอกสาร A4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-xl animate-modal-in">
        {/* Top Toolbar */}
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                ตัวอย่างแบบพิมพ์ {paper} — <span className="font-mono text-emerald-700">{detail?.doc_number}</span>
              </h2>
              <p className="text-[11px] text-slate-500">ฟอร์มมาตรฐานสรรพากร (ไม่แสดงต้นทุนและโน้ตภายใน)</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label><input type="checkbox" checked={landscape} onChange={e=>setLandscape(e.target.checked)}/> แนวนอน</label>
            {templates.length > 0 && (
              <select
                value={selectedTplId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedTplId(id);
                  const found = templates.find((t) => String(t.id) === id);
                  if (found) {
                    setShowPromptPayQr(Number(found.show_qr_promptpay) !== 0);
                    setShowSignature(Number(found.show_signature) !== 0);
                  }
                }}
                className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.template_code} — {t.template_name}
                  </option>
                ))}
              </select>
            )}
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
              {[
                { id: 'original', label: 'ต้นฉบับ' },
                { id: 'copy', label: 'สำเนา' },
                { id: 'both', label: 'ต้นฉบับ + สำเนา' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCopyMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    copyMode === m.id ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer">
              <input type="checkbox" checked={showBank} onChange={(e) => setShowBank(e.target.checked)} />
              บัญชีธนาคาร
            </label>
            {showBank && companyBanks.length > 1 && (
              <select
                value={selectedBankKey}
                onChange={(e) => setSelectedBankKey(e.target.value)}
                className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-medium"
                title="เลือกบัญชีธนาคารที่แสดงบนเอกสาร"
              >
                <option value="default">บัญชีหลัก ({(companyBanks.find((b) => b.is_default) || companyBanks[0])?.bank_name || 'หลัก'})</option>
                <option value="all">แสดงทุกบัญชี ({companyBanks.length} บัญชี)</option>
                {companyBanks.map((bk) => (
                  <option key={bk.id} value={bk.id}>
                    {bk.bank_name} {bk.account_no ? `(${bk.account_no})` : ''}
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer">
              <input type="checkbox" checked={showPromptPayQr} onChange={(e) => setShowPromptPayQr(e.target.checked)} />
              <QrCode className="w-3.5 h-3.5 text-indigo-600" /> QR พร้อมเพย์
            </label>
            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer">
              <input type="checkbox" checked={showStamp} onChange={(e) => setShowStamp(e.target.checked)} />
              ตราประทับ
            </label>
            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer">
              <input type="checkbox" checked={showSignature} onChange={(e) => setShowSignature(e.target.checked)} />
              ลายเซ็น
            </label>

            <button type="button" onClick={handlePrint} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
              <Printer className="w-4 h-4" />
              พิมพ์ / บันทึก PDF
            </button>
            {['TX', 'RC', 'IV', 'CN', 'DN'].includes(detail?.doc_type) && detail?.status !== 'ยกเลิก' && detail?.id && (
              <button
                type="button"
                onClick={() => openWithTicket(`/api/sale/documents/${detail.id}/etax-xml`).catch((e) => notify?.(e.message, 'error'))}
                title="ส่งออกไฟล์ XML มาตรฐาน ETDA e-Tax Invoice / e-Receipt"
                className="btn-secondary border-indigo-200 text-indigo-700"
              >
                <FileCode2 className="w-4 h-4" />
                e-Tax XML
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Interactive A4 Preview Canvas */}
        {activeTpl?.layout ? renderPaper() : <div className="flex-1 overflow-y-auto bg-slate-200/75 p-4 sm:p-6">
          <div className="mx-auto max-w-[820px] bg-white rounded-xl shadow-lg border border-slate-300 p-6 sm:p-8 text-xs text-slate-900 space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
              <div className="flex items-start gap-3">
                {!showLogo ? null : settings.company_logo ? (
                  <img src={settings.company_logo} alt="Logo" className="max-h-14 max-w-24 object-contain" />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                    <Building2 className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที'}
                  </div>
                  <div className="text-[11px] text-slate-600">{companyAddress || 'ตั้งค่าที่อยู่สำนักงานในเมนูตั้งค่าระบบกลาง'}</div>
                  <div className="text-[11px] text-slate-600">
                    {showTax && <>เลขประจำตัวผู้เสียภาษี: <strong>{settings.company_tax_id || '-'}</strong> ({settings.company_branch || 'สำนักงานใหญ่'})</>}
                    {settings.company_phone && ` • โทร ${settings.company_phone}`}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block px-2 py-0.5 rounded border border-slate-700 text-[10px] font-bold mb-1">
                  {copyMode === 'copy' ? 'สำเนา / COPY' : 'ต้นฉบับ / ORIGINAL'}
                </span>
                <div className="text-lg font-bold" style={{color:accent}}>{headerTitle.th}</div>
                <div className="text-[10px] font-bold tracking-wider text-slate-500">{headerTitle.en}</div>
              </div>
            </div>

            {/* Customer + Doc Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7 border border-slate-300 rounded-lg p-3 space-y-0.5">
                <div className="text-[10px] font-bold text-slate-500 uppercase">ลูกค้า / Customer</div>
                <div className="font-bold text-sm">{detail?.customer_name}</div>
                <div className="text-[11px] text-slate-600">{detail?.customer_address || '-'}</div>
                <div className="text-[11px] text-slate-600">
                  เลขผู้เสียภาษี: <strong>{detail?.customer_tax_id || '-'}</strong> ({detail?.customer_branch || 'สำนักงานใหญ่'})
                </div>
              </div>
              <div className="sm:col-span-5 border border-slate-300 rounded-lg p-3 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่เอกสาร:</span>
                  <span className="font-mono font-bold">{detail?.doc_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่เอกสาร:</span>
                  <span>{formatThaiDate(detail?.doc_date)}</span>
                </div>
                {detail?.due_date && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">{detail.doc_type === 'QT' ? 'ยืนราคาถึง:' : detail.doc_type === 'BL' ? 'วันนัดชำระ:' : 'ครบกำหนด:'}</span>
                    <span>{formatThaiDate(detail.due_date)}</span>
                  </div>
                )}
                {detail?.contract_no && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">เลขที่สัญญา:</span>
                    <span className="font-medium">{detail.contract_no}</span>
                  </div>
                )}
              </div>
            </div>

            {detail?.subject && (
              <div className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-[11px]">
                <strong>เรื่อง / โครงการ:</strong> {detail.subject}
              </div>
            )}

            {/* Items */}
            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold">
                    <th className="py-1.5 px-2 text-center w-10 border-r border-slate-300">#</th>
                    <th className="py-1.5 px-2 text-left border-r border-slate-300">{isConsolidatedBl ? 'เลขที่ใบแจ้งหนี้ / รายละเอียด' : 'รายการ'}</th>
                    <th className="py-1.5 px-2 text-right w-16 border-r border-slate-300">จำนวน</th>
                    <th className="py-1.5 px-2 text-center w-16 border-r border-slate-300">หน่วย</th>
                    <th className="py-1.5 px-2 text-right w-24 border-r border-slate-300">{isConsolidatedBl ? 'ยอดตามบิล' : 'ราคา/หน่วย'}</th>
                    <th className="py-1.5 px-2 text-right w-24">{isConsolidatedBl ? 'ยอดวางบิล' : 'จำนวนเงิน'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(detail?.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-2 text-center border-r border-slate-200">{idx + 1}</td>
                      <td className="py-1.5 px-2 border-r border-slate-200">
                        <div className="font-semibold">
                          {it.sku && <span className="font-mono text-[10px] text-slate-500 mr-1">[{it.sku}]</span>}
                          {it.item_name}
                        </div>
                        {it.description && <div className="text-[10px] text-slate-500">{it.description}</div>}
                      </td>
                      <td className="py-1.5 px-2 text-right tabular-nums border-r border-slate-200">{it.qty}</td>
                      <td className="py-1.5 px-2 text-center border-r border-slate-200">{it.unit}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums border-r border-slate-200">
                        {formatCurrency(it.unit_price)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold tabular-nums">
                        {formatCurrency(it.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Totals & Bank/QR */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className="sm:col-span-7 space-y-2 text-[11px]">
                <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300">
                  ตัวอักษร: <strong>({numberToThaiBahtText(detail?.grand_total || 0)})</strong>
                </div>
                {terms && (
                  <div className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 whitespace-pre-wrap">
                    <div className="font-bold text-slate-700 text-[10px]">เงื่อนไข</div>
                    {terms}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  {showBank && activeBanks.length > 0 && (
                    <div className="flex-1 px-3 py-2 rounded-lg border border-slate-300 space-y-1.5">
                      <div className="font-bold text-[10px] text-slate-500">โอนเงินเข้าบัญชี</div>
                      {activeBanks.map((bk, idx) => (
                        <div key={bk.id || idx} className={idx > 0 ? 'pt-1.5 border-t border-dashed border-slate-200' : ''}>
                          <div className="font-semibold">
                            {bk.bank_name} {bk.branch ? `สาขา${bk.branch}` : ''}
                          </div>
                          <div className="font-mono font-bold text-indigo-700">{bk.account_no}</div>
                          <div>{bk.account_name || settings.company_name}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {showPromptPayQr && qrDataUrl && (
                    <div className="p-1.5 rounded-lg border border-slate-300 text-center bg-white">
                      <img src={qrDataUrl} alt="PromptPay QR" className="w-16 h-16 mx-auto" />
                      <div className="text-[9px] text-slate-500 mt-0.5">PromptPay QR</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-5 border border-slate-300 rounded-lg overflow-hidden text-[11px]">
                <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                  <span>รวมเป็นเงิน</span>
                  <span className="font-mono">{formatCurrency(detail?.subtotal || 0)}</span>
                </div>
                {Number(detail?.discount_amount) > 0 && (
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200 text-rose-600">
                    <span>ส่วนลด</span>
                    <span className="font-mono">-{formatCurrency(detail.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                  <span>มูลค่าก่อน VAT</span>
                  <span className="font-mono">{formatCurrency(detail?.price_before_vat || 0)}</span>
                </div>
                <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                  <span>ภาษีมูลค่าเพิ่ม ({detail?.vat_rate || 0}%)</span>
                  <span className="font-mono">{formatCurrency(detail?.vat_amount || 0)}</span>
                </div>
                <div className="flex justify-between px-3 py-2 bg-emerald-50 font-bold text-emerald-900 text-xs">
                  <span>รวมทั้งสิ้น</span>
                  <span className="font-mono">฿{formatCurrency(detail?.grand_total || 0)}</span>
                </div>
                {(Number(detail?.wht_amount) > 0 || Number(detail?.retention_amount) > 0) && (
                  <div className="flex justify-between px-3 py-1.5 bg-indigo-50 font-bold text-indigo-900 border-t border-indigo-200">
                    <span>ยอดรับสุทธิ</span>
                    <span className="font-mono">฿{formatCurrency(detail?.net_receivable || 0)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Rental & Schedule Summary */}
            {detail?.billing_mode && detail.billing_mode !== 'standard' && (
              <div className="border border-indigo-200 bg-indigo-50/40 rounded-lg p-3 text-[11px] space-y-2">
                <div className="font-bold text-indigo-900">
                  {detail.billing_mode === 'milestone'
                    ? 'ตารางแบ่งชำระตามงวดงาน'
                    : `สรุปสัญญาเช่ารายเดือน (${detail.contract_months || 1} เดือน)`}
                </div>
                {(detail.billing_mode === 'rental_equipment' || detail.billing_mode === 'rental_software') && (
                  <div className="text-slate-700">
                    ค่าบริการรายเดือน: <strong className="font-mono">฿{formatCurrency(detail.monthly_subtotal || 0)}/เดือน</strong>
                    {Number(detail.onetime_subtotal) > 0 && (
                      <span> • ค่าใช้จ่ายครั้งเดียว: <strong className="font-mono">฿{formatCurrency(detail.onetime_subtotal)}</strong></span>
                    )}
                    {detail.rental_start_date && (
                      <span> • ระยะเวลา {formatThaiDate(detail.rental_start_date)} – {formatThaiDate(detail.rental_end_date || '')}</span>
                    )}
                  </div>
                )}
                {Array.isArray(detail.schedules) && detail.schedules.length > 0 && (
                  <div className="border border-slate-300 rounded overflow-hidden bg-white">
                    <table className="w-full text-[10px]">
                      <thead className="bg-slate-100 border-b border-slate-200">
                        <tr>
                          <th className="py-1 px-2 text-center w-10">งวด</th>
                          <th className="py-1 px-2 text-left">รายละเอียดงวด</th>
                          <th className="py-1 px-2 text-center w-24">ครบกำหนด</th>
                          <th className="py-1 px-2 text-right w-24">ยอดเงิน (รวม VAT)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.schedules.map((sc, i) => (
                          <tr key={sc.id || i}>
                            <td className="py-1 px-2 text-center font-mono">{sc.seq_no || i + 1}</td>
                            <td className="py-1 px-2">{sc.title}</td>
                            <td className="py-1 px-2 text-center">{sc.due_date ? formatThaiDate(sc.due_date) : '—'}</td>
                            <td className="py-1 px-2 text-right font-mono tabular-nums font-semibold">฿{formatCurrency(sc.amount || 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Sign Row */}
            {extras.map((f,i)=><div key={i}><strong>{f.label}</strong> {f.default_value}</div>)}
            <div className="grid grid-cols-3 gap-4 pt-6 items-end text-center text-[11px]">
              <div>
                <div className="h-12" />
                <div className="border-b border-slate-400 mx-4 mb-1" />
                <div className="font-semibold">{recipient}</div>
              </div>
              <div className="flex flex-col items-center justify-end">
                <div className="h-12" />
                {(activeTpl?.signer_label_1 || detail?.salesperson_name) && (
                  <div className="w-full border-t border-slate-400 font-semibold">
                    {[activeTpl?.signer_label_1, detail?.salesperson_name].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <div>
                <div className="h-14 pb-1 flex items-end justify-center gap-2">
                  {showStamp && settings.company_stamp && (
                    <img src={settings.company_stamp} alt="Stamp" className="max-h-12 object-contain opacity-85" />
                  )}
                  {showSignature && detail?.approver_signature && (
                    <img src={detail.approver_signature} alt="Signature" className="max-h-11 object-contain" />
                  )}
                </div>
                <div className="border-b border-slate-400 mx-4 mb-1" />
                <div className="font-semibold">{approver}</div>
              </div>
            </div>
            {activeTpl?.footer_note && <p className="whitespace-pre-wrap">{activeTpl.footer_note}</p>}
          </div>
        </div>}
      </div>
    </div>
  );
}
