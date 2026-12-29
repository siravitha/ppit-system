import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, FileText } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { numberToThaiBahtText } from '../utils/saleCalc';
import { fetchSaleSettings } from '../../../client/src/utils/centralData';
import { applyPrintLayout, escapePrintHtml as esc } from '../utils/printLayout';
import PrintPaperPreview from './PrintPaperPreview';

const DEFAULT_TITLES = {
  PR: 'ใบขอซื้อ / ขอจ้าง (Purchase Request)',
  PO: 'ใบสั่งซื้อ (Purchase Order)',
  WO: 'ใบสั่งจ้างเหมาช่วง (Sub-contract Work Order)',
  GR: 'ใบรับสินค้าเข้าคลัง / ตรวจรับงาน (Goods Receipt)',
  DO: 'ใบส่งสินค้า / ใบส่งมอบงาน (Delivery Order)',
  ISS: 'ใบเบิกใช้วัสดุเข้าโครงการ (Material Issue)',
  EXP: 'ใบสำคัญบันทึกค่าใช้จ่าย / บิลซื้อ (Expense Voucher)',
  EXP_CN: 'ใบลดหนี้ / ส่งคืนฝั่งซื้อ (Purchase Credit Note)',
  PV: 'ใบสำคัญจ่าย (Payment Voucher)',
  PCV: 'ใบสำคัญจ่าย / เบิกชดเชยเงินสดย่อย (Petty Cash Voucher)',
  ADV: 'ใบเบิกเงินทดรองหน้างาน / ใบเคลียร์เงินทดรอง (Cash Advance)',
  JV: 'ใบสำคัญการลงบัญชี / สมุดรายวัน (Journal Voucher)'
};

export default function PurchaseGrPrintModal({ mode = 'PO', doc, onClose, notify, templatePreview }) {
  const [detail, setDetail] = useState(doc);
  const [settings, setSettings] = useState({});
  const [templates, setTemplates] = useState([]);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const embedded = Boolean(templatePreview);

  useEffect(() => {
    let active = true;
    fetchSaleSettings().then((s) => active && setSettings(s || {})).catch(() => {});
    if (!embedded) apiRequest(`/api/erp/print-templates?doc_type=${encodeURIComponent(mode)}&active_only=1`)
      .then((res) => {
        if (!active) return;
        const list = res?.data || [];
        setTemplates(list);
        const def = list.find((t) => Number(t.is_default) === 1 && t.doc_type === mode) || list.find((t) => t.doc_type === mode) || list[0];
        setSelectedTplId(def ? String(def.id) : '');
      })
      .catch(() => {});
    setDetail(doc);
    setLoading(false);
    setDetailError(false);
    const cancel = () => { active = false; };
    if (!doc?.id) return cancel;
    if (['PCV', 'ADV'].includes(mode)) {
      setDetail(doc);
      return cancel;
    }
    const hasChildRows =
      mode === 'PV'
        ? Array.isArray(doc.allocations)
        : mode === 'JV'
        ? Array.isArray(doc.lines) && doc.reference_no !== undefined
        : Array.isArray(doc.items);
    if (hasChildRows) {
      setDetail(doc);
      return cancel;
    }
    setLoading(true);
    const url =
      mode === 'GR'
        ? `/api/inventory/receipts/${doc.id}`
        : mode === 'DO'
        ? `/api/inventory/deliveries/${doc.id}`
        : mode === 'ISS'
        ? `/api/inventory/issues/${doc.id}`
        : mode === 'PV'
        ? `/api/purchase/payment-vouchers/${doc.id}`
        : mode === 'JV'
        ? `/api/accounting/journals/${doc.id}`
        : `/api/purchase/documents/${doc.id}`;
    apiRequest(url)
      .then((res) => active && res?.data && setDetail(res.data))
      .catch((err) => {
        if (!active) return;
        setDetailError(true);
        if (!embedded) notify?.(err.message, 'error');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [doc, mode, notify, embedded]);

  const activeTpl = useMemo(
    () => templatePreview || templates.find((t) => String(t.id) === String(selectedTplId)) || null,
    [templatePreview, templates, selectedTplId]
  );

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

  if (!doc) return null;

  const isGr = mode === 'GR';
  const isDo = mode === 'DO';
  const isIss = mode === 'ISS';
  const isPv = mode === 'PV';
  const isPr = mode === 'PR';
  const isWo = mode === 'WO';
  const isExp = mode === 'EXP';
  const isExpCn = mode === 'EXP_CN';
  const isPcv = mode === 'PCV';
  const isAdv = mode === 'ADV';
  const isJv = mode === 'JV';

  const items = isPv
    ? detail?.allocations || []
    : isJv
    ? detail?.lines || []
    : isPcv
    ? [
        {
          item_name: detail?.description || (detail?.voucher_type === 'replenish' ? 'เบิกชดเชยวงเงินสดย่อย' : 'จ่ายค่าใช้จ่ายเงินสดย่อย'),
          description: detail?.fund_name ? `วงเงิน: ${detail.fund_name}` : '',
          qty: 1,
          unit: 'รายการ',
          unit_price: Math.max(0, Number(detail?.amount || 0) - Number(detail?.vat_amount || 0)),
          line_total: Number(detail?.amount || 0)
        }
      ]
    : isAdv
    ? [
        {
          item_name: `ขอเบิกเงินทดรอง: ${detail?.purpose || '-'}`,
          description: detail?.project_code ? `โครงการ: ${detail.project_code} — ${detail.project_name || ''}` : 'งานทั่วไป',
          qty: 1,
          unit: 'งวด',
          unit_price: Number(detail?.amount_requested || 0),
          line_total: Number(detail?.amount_requested || 0)
        },
        ...(detail?.status === 'เคลียร์แล้ว'
          ? [
              {
                item_name: 'สรุปเคลียร์ยอดค่าใช้จ่ายจริงตามใบเสร็จ / เงินสดรับคืน',
                description: `ใช้จ่ายจริง ฿${formatCurrency(detail?.amount_cleared || 0)} • เงินสดเหลือคืน ฿${formatCurrency(detail?.amount_returned || 0)}`,
                qty: 1,
                unit: 'รายการ',
                unit_price: Number(detail?.amount_cleared || 0),
                line_total: Number(detail?.amount_cleared || 0)
              }
            ]
          : [])
      ]
    : detail?.items || [];

  const docNo = isGr
    ? detail?.gr_number
    : isDo
    ? detail?.do_number
    : isIss
    ? detail?.issue_number
    : isPv
    ? detail?.pv_number
    : isPcv
    ? detail?.voucher_no
    : isAdv
    ? detail?.advance_no
    : isJv
    ? detail?.entry_no
    : detail?.doc_number;
  const docDate = isGr
    ? detail?.gr_date
    : isDo
    ? detail?.do_date
    : isIss
    ? detail?.issue_date
    : isPv
    ? detail?.pv_date
    : isPcv
    ? detail?.voucher_date
    : isAdv
    ? detail?.advance_date
    : isJv
    ? detail?.entry_date
    : detail?.doc_date;
  const titleTh = activeTpl?.header_title_th || DEFAULT_TITLES[mode] || DEFAULT_TITLES.PO;
  const accentColor =
    activeTpl?.accent_color ||
    (isDo
      ? '#0369a1'
      : isIss || isExpCn
      ? '#be123c'
      : isWo
      ? '#b45309'
      : isJv
      ? '#1e40af'
      : isAdv
      ? '#4338ca'
      : '#065f46');

  const totalVal = isGr || isIss
    ? Number(detail?.total_cost || 0)
    : isPv
    ? Number(detail?.net_paid || 0)
    : isExp || isExpCn
    ? Number(detail?.net_payable ?? detail?.grand_total ?? 0)
    : isPcv
    ? Number(detail?.amount || 0)
    : isAdv
    ? Number(detail?.amount_requested || 0)
    : isJv
    ? Number(detail?.total_debit || 0)
    : Number(detail?.grand_total || 0);

  const paper = activeTpl?.paper_size === 'A5' ? 'A5' : 'A4';

  function buildPrintHtml(autoPrint = false) {
    const companyName = settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const taxId = settings.company_tax_id || '';
    const phone = settings.company_phone || '';
    const showLogo = activeTpl ? Number(activeTpl.show_logo) !== 0 : true;
    const showTaxId = activeTpl ? Number(activeTpl.show_tax_id) !== 0 : true;
    const showSig = activeTpl ? Number(activeTpl.show_signature) !== 0 : true;
    const logoTag = showLogo && settings.company_logo
      ? `<div data-print-block="logo"><img src="${esc(settings.company_logo)}" alt="logo" style="max-height:52px;max-width:130px;object-fit:contain;" /></div>`
      : '';

    const jvLineMm = (ln) => Math.max(1, Math.ceil(String(ln || '').trim().length / 62)) * 3.8;
    const jvEntries = isJv
      ? items.map((it) => {
          const nameLen = String(it.account_name || it.account_code || '').trim().length;
          const nameLines = Math.max(1, Math.ceil(nameLen / 52));
          const rawDesc = String(it.description || '').trim();
          const descLines = rawDesc ? rawDesc.split(/\r?\n/) : [];
          return { it, nameMm: 2.2 + nameLines * 4.2, descLines };
        })
      : [];

    const itemSubWrapW = 50;
    const itemSubLineMm = (ln) => Math.max(1, Math.ceil(String(ln || '').trim().length / itemSubWrapW)) * 3.9;
    const itemEntries = isPv
      ? items.map((a, idx) => {
          const subText = `${a.tax_invoice_no ? `ใบกำกับภาษี: ${esc(a.tax_invoice_no)} • ` : ''}วันที่บิล: ${esc(formatThaiDate(a.doc_date))}`;
          const trHtml = `
          <tr>
            <td class="tc">${idx + 1}</td>
            <td>
              <div class="name">${esc(a.doc_number)}</div>
              <div class="sub">${subText}</div>
            </td>
            <td class="tr num">฿${formatCurrency(a.grand_total)}</td>
            <td class="tr num">฿${formatCurrency(a.allocated_amount)}</td>
            <td class="tr num">฿${formatCurrency(a.wht_deducted || 0)}</td>
          </tr>`;
          return { isPv: true, trHtml, mm: 11.0 };
        })
      : items.map((it, idx) => {
          const qtyCol = isGr ? Number(it.qty_received || 0) : isDo ? Number(it.qty_delivered || 0) : Number(it.qty || 0);
          const priceCol = isGr || isIss ? Number(it.unit_cost || 0) : Number(it.unit_price || 0);
          const totalCol = isGr || isIss ? Number(it.line_cost || 0) : Number(it.line_total || 0);
          const rawSub =
            (isGr || isDo || isIss) && it.serial_numbers
              ? `S/N: ${String(it.serial_numbers).replace(/\n/g, ', ')}`
              : !isGr && !isDo && !isIss && it.description
              ? String(it.description)
              : '';
          const nameText = `${it.sku ? `[${it.sku}] ` : ''}${it.item_name || ''}`;
          const nameLines = Math.max(1, Math.ceil(nameText.length / 42));
          const subLines = rawSub ? rawSub.trim().split(/\r?\n/) : [];
          return {
            isPv: false,
            it,
            idx: idx + 1,
            qtyCol,
            priceCol,
            totalCol,
            nameMm: 3.2 + nameLines * 4.4,
            subLines
          };
        });

    const partyBlock = isDo
      ? `<div><b>ลูกค้า / ผู้รับสินค้า:</b> ${esc(detail?.customer_name || '-')}</div>
         ${detail?.customer_address ? `<div><b>ที่อยู่จัดส่ง:</b> ${esc(detail.customer_address)}</div>` : ''}
         ${detail?.customer_phone ? `<div><b>โทรศัพท์:</b> ${esc(detail.customer_phone)}</div>` : ''}
         ${detail?.contract_no ? `<div><b>อ้างอิงสัญญา:</b> ${esc(detail.contract_no)}</div>` : ''}`
      : isIss
      ? `<div><b>โครงการที่เบิกใช้:</b> ${esc(detail?.project_code ? `${detail.project_code} — ${detail.project_name}` : 'เบิกใช้งานทั่วไป')}</div>
         <div><b>ผู้เบิก / ผู้ออกใบเบิก:</b> ${esc(detail?.issued_by_name || '-')}</div>
         ${detail?.contract_no ? `<div><b>อ้างอิงสัญญา:</b> ${esc(detail.contract_no)}</div>` : ''}`
      : isPv
      ? `<div><b>จ่ายให้แก่ (ผู้รับเงิน):</b> ${esc(detail?.payee_name || '-')}</div>
         ${detail?.payee_tax_id ? `<div><b>เลขผู้เสียภาษี:</b> ${esc(detail.payee_tax_id)}</div>` : ''}
         <div><b>ช่องทางชำระเงิน:</b> ${esc(detail?.payment_method || '-')} ${detail?.payment_ref ? `(${esc(detail.payment_ref)})` : ''}</div>
         ${detail?.wht_cert_no ? `<div><b>เลขที่หนังสือ 50 ทวิ:</b> ${esc(detail.wht_cert_no)}</div>` : ''}`
      : isPcv
      ? `<div><b>วงเงินสดย่อย:</b> ${esc(detail?.fund_name || '-')} ${detail?.fund_code ? `(${esc(detail.fund_code)})` : ''}</div>
         <div><b>ประเภทรายการ:</b> ${detail?.voucher_type === 'replenish' ? 'เบิกชดเชย (เติมเงินสดย่อย)' : 'เบิกจ่ายเงินสดย่อย'}</div>
         <div><b>รายละเอียด:</b> ${esc(detail?.description || '-')}</div>`
      : isAdv
      ? `<div><b>ผู้ขอเบิกเงินทดรอง:</b> ${esc(detail?.requester_name || '-')}</div>
         <div><b>โครงการ:</b> ${esc(detail?.project_code ? `${detail.project_code} — ${detail.project_name || ''}` : 'งานทั่วไป')}</div>
         <div><b>วัตถุประสงค์:</b> ${esc(detail?.purpose || '-')}</div>`
      : isJv
      ? `<div><b>สมุดรายวัน:</b> ${esc(detail?.journal_type || 'JV')}</div>
         <div><b>คำอธิบายรายการ:</b> ${esc(detail?.description || '-')}</div>
         ${detail?.contract_no ? `<div><b>อ้างอิงสัญญา:</b> ${esc(detail.contract_no)}</div>` : ''}`
      : `<div><b>${isPr ? 'ผู้ขายที่แนะนำ:' : isWo ? 'ผู้รับเหมาช่วง:' : 'ผู้ขาย / เจ้าหนี้:'}</b> ${esc(detail?.vendor_name || '-')}</div>
         ${detail?.vendor_tax_id ? `<div><b>เลขผู้เสียภาษี:</b> ${esc(detail.vendor_tax_id)} (${esc(detail.vendor_branch || 'สำนักงานใหญ่')})</div>` : ''}
         ${detail?.vendor_address ? `<div><b>ที่อยู่:</b> ${esc(detail.vendor_address)}</div>` : ''}
         ${detail?.project_code ? `<div><b>โครงการ:</b> ${esc(detail.project_code)} — ${esc(detail.project_name)}</div>` : ''}
         ${detail?.contract_no ? `<div><b>อ้างอิงสัญญา:</b> ${esc(detail.contract_no)}</div>` : ''}`;

    const rightBox = isGr
      ? `<div><b>อ้างอิงใบสั่งซื้อ (PO/WO):</b> ${esc(detail?.po_number || 'รับเข้าตรง (Direct GR)')}</div>
         <div><b>เลขที่ใบส่งของซัพพลายเออร์:</b> ${esc(detail?.delivery_note_no || '—')}</div>
         <div><b>คลัง/ตำแหน่งจัดเก็บ:</b> ${esc(detail?.warehouse_location || 'คลังหลัก')}</div>
         <div><b>จำนวนรับเข้าทั้งหมด:</b> ${formatCurrency(detail?.total_qty || 0)} หน่วย</div>`
      : isDo
      ? `<div><b>อ้างอิงเอกสารขาย:</b> ${esc(detail?.sale_doc_number || 'ส่งมอบทั่วไป')}</div>
         ${detail?.po_number ? `<div><b>อ้างอิง PO:</b> ${esc(detail.po_number)}</div>` : ''}
         ${detail?.wo_number ? `<div><b>อ้างอิง WO:</b> ${esc(detail.wo_number)}</div>` : ''}
         <div><b>เลขพัสดุ / ขนส่ง:</b> ${esc(detail?.tracking_no || '—')}</div>
         <div><b>ผู้ส่ง / ผู้รับ:</b> ${esc(detail?.delivered_by || '-')} / ${esc(detail?.receiver_name || '-')}</div>
         <div><b>จำนวนส่งมอบรวม:</b> ${formatCurrency(detail?.total_qty || 0)} หน่วย</div>`
      : isIss
      ? `<div><b>สถานะ:</b> ${esc(detail?.status || '-')}</div>
         <div><b>จำนวนเบิกรวม:</b> ${formatCurrency(detail?.total_qty || 0)} หน่วย</div>
         <div><b>มูลค่าต้นทุนเบิก:</b> ฿${formatCurrency(detail?.total_cost || 0)}</div>`
      : isPv
      ? `<div><b>สถานะ:</b> ${esc(detail?.status || '-')}</div>
         <div><b>จำนวนบิลที่ตัดจ่าย:</b> ${items.length} บิล</div>
         <div><b>ยอดรวมก่อนหักภาษี:</b> ฿${formatCurrency(detail?.gross_amount || 0)}</div>`
      : isPcv
      ? `<div><b>สถานะ:</b> บันทึกและลงบัญชีแล้ว</div>
         <div><b>ภาษีซื้อ (VAT):</b> ฿${formatCurrency(detail?.vat_amount || 0)}</div>
         <div><b>ยอดสุทธิ:</b> ฿${formatCurrency(detail?.amount || 0)}</div>`
      : isAdv
      ? `<div><b>สถานะเงินทดรอง:</b> ${esc(detail?.status || '-')}</div>
         <div><b>ยอดขอเบิก:</b> ฿${formatCurrency(detail?.amount_requested || 0)}</div>
         ${detail?.status === 'เคลียร์แล้ว' ? `<div><b>เคลียร์จริง / เงินคืน:</b> ฿${formatCurrency(detail?.amount_cleared || 0)} / ฿${formatCurrency(detail?.amount_returned || 0)}</div>` : ''}`
      : isJv
      ? `<div><b>สถานะการลงบัญชี:</b> ${esc(detail?.status === 'posted' ? 'ผ่านรายการแล้ว (Posted)' : detail?.status || '-')}</div>
         <div><b>ผู้บันทึกรายการ:</b> ${esc(detail?.created_by_name || '-')}</div>
         <div><b>จำนวนคู่บัญชี:</b> ${items.length} บรรทัด</div>`
      : isExp || isExpCn
      ? `<div><b>สถานะ:</b> ${esc(detail?.status || '-')}</div>
         ${detail?.tax_invoice_no ? `<div><b>เลขที่ใบกำกับภาษีผู้ขาย:</b> ${esc(detail.tax_invoice_no)}</div>` : ''}
         <div><b>หมวดค่าใช้จ่าย / GL:</b> ${esc(detail?.expense_category || '-')} ${detail?.account_code ? `(${esc(detail.account_code)})` : ''}</div>
         <div><b>ครบกำหนดชำระ:</b> ${esc(formatThaiDate(detail?.due_date || detail?.doc_date))}</div>`
      : `<div><b>สถานะ:</b> ${esc(detail?.status || '-')}</div>
         <div><b>ครบกำหนดส่งมอบ/ชำระ:</b> ${esc(formatThaiDate(detail?.due_date))}</div>
         ${activeTpl?.layout ? '' : `<div><b>เรื่อง:</b> ${esc(detail?.subject || '-')}</div>`}`;

    const customFieldsHtml = Array.isArray(activeTpl?.custom_fields) && activeTpl.custom_fields.length > 0
      ? `<div data-print-block="extra" style="margin-bottom:10px;border:1px solid #e2e8f0;border-radius:6px;padding:6px 10px;font-size:11px;display:flex;flex-wrap:wrap;gap:14px;">
          ${activeTpl.custom_fields
            .filter((f) => f && f.label)
            .map((f) => `<div><b>${esc(f.label)}:</b> ${esc(f.default_value || '................................')}</div>`)
            .join('')}
        </div>`
      : '';

    if (isJv) {
      const jt = String(detail?.journal_type || 'JV').toUpperCase();
      const JV_TITLES = {
        JV: { th: 'สมุดรายวันทั่วไป', en: 'Journal voucher' },
        PJ: { th: 'สมุดรายวันซื้อ', en: 'Purchase voucher' },
        SJ: { th: 'สมุดรายวันขาย', en: 'Sales voucher' },
        PV: { th: 'สมุดรายวันจ่าย', en: 'Payment voucher' },
        RV: { th: 'สมุดรายวันรับ', en: 'Receipt voucher' }
      };
      const jTitle = JV_TITLES[jt] || JV_TITLES.JV;
      const dParts = String(docDate || '').split('-');
      const ceDateStr = dParts.length === 3 ? `${dParts[2]}/${dParts[1]}/${dParts[0]}` : formatThaiDate(docDate);
      const companyTaxId = settings.company_tax_id || '';
      const contactName = detail?.contact_name || '';
      const contactBranch = detail?.contact_branch || '';
      const contactTaxId = detail?.contact_tax_id || '';
      const refNo = detail?.reference_no || detail?.contract_no || '';

      // Paginate JV items by estimated millimeter height, splitting long descriptions across pages
      const extraDescLines = Math.max(0, Math.ceil(String(detail?.description || '').trim().length / 78) - 1);
      const extraAddrLines = Math.max(0, Math.ceil(String(companyAddress || '').trim().length / 55) - 1);
      const jvMarginDeltaMm = activeTpl?.layout?.margins
        ? (activeTpl.layout.margins.top - 22) + (activeTpl.layout.margins.bottom - 9)
        : 0;
      const MAX_TBODY_MM = Math.max(90, 145 - extraDescLines * 4 - extraAddrLines * 4 - jvMarginDeltaMm);
      const pages = [];
      let curPage = [];
      let curMm = 0;
      for (const ent of jvEntries) {
        if (ent.descLines.length === 0) {
          if (curPage.length > 0 && curMm + ent.nameMm > MAX_TBODY_MM) {
            pages.push(curPage);
            curPage = [];
            curMm = 0;
          }
          curPage.push({ ...ent.it, isCont: false, descChunk: '' });
          curMm += ent.nameMm;
          continue;
        }
        const firstMm = jvLineMm(ent.descLines[0]);
        if (curPage.length > 0 && curMm + ent.nameMm + firstMm > MAX_TBODY_MM) {
          pages.push(curPage);
          curPage = [];
          curMm = 0;
        }
        let isCont = false;
        let chunk = [];
        let chunkMm = ent.nameMm;
        for (const ln of ent.descLines) {
          const lm = jvLineMm(ln);
          if (chunk.length > 0 && curMm + chunkMm + lm > MAX_TBODY_MM) {
            curPage.push({ ...ent.it, isCont, descChunk: chunk.join('\n') });
            pages.push(curPage);
            curPage = [];
            curMm = 0;
            isCont = true;
            chunk = [];
            chunkMm = 4.2;
          }
          chunk.push(ln);
          chunkMm += lm;
        }
        curPage.push({ ...ent.it, isCont, descChunk: chunk.join('\n') });
        curMm += chunkMm;
      }
      if (curPage.length > 0 || pages.length === 0) {
        pages.push(curPage);
      }
      const totalPages = pages.length;

      const pagesHtml = pages
        .map((pageItems, pIdx) => {
          const pageNo = pIdx + 1;
          const isLastPage = pageNo === totalPages;
          const rowsHtml = pageItems
            .map((it) =>
              it.isCont
                ? `
          <tr>
            <td></td>
            <td><div style="font-size:10.5px;color:#475569;white-space:pre-wrap;">${esc(it.descChunk)}</div></td>
            <td></td>
            <td></td>
          </tr>`
                : `
          <tr>
            <td style="font-family:ui-monospace,monospace;">${esc(it.account_code)}</td>
            <td>
              <div>${esc(it.account_name || it.account_code)}</div>
              ${it.descChunk ? `<div style="font-size:10.5px;color:#475569;white-space:pre-wrap;">${esc(it.descChunk)}</div>` : ''}
            </td>
            <td class="tr num">${Number(it.debit) > 0 ? formatCurrency(it.debit) : ''}</td>
            <td class="tr num">${Number(it.credit) > 0 ? formatCurrency(it.credit) : ''}</td>
          </tr>`
            )
            .join('');

          const tfootRow = isLastPage
            ? `<tr>
                <td style="border-right:none;"></td>
                <td class="tr" style="border-left:none;">รวมทั้งสิ้น/Grand total</td>
                <td class="tr num">${formatCurrency(detail?.total_debit || 0)}</td>
                <td class="tr num">${formatCurrency(detail?.total_credit || 0)}</td>
              </tr>`
            : `<tr>
                <td style="border-right:none;"></td>
                <td class="tr" style="border-left:none;color:#475569;">มีต่อหน้าถัดไป / Continued on next page (หน้า ${pageNo}/${totalPages})</td>
                <td class="tr num" style="color:#64748b;">-</td>
                <td class="tr num" style="color:#64748b;">-</td>
              </tr>`;

          return `
  <div class="page-wrap">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;">
      <div>
        <div class="jv-title-th">${esc(jTitle.th)}</div>
        <div class="jv-title-en">${esc(jTitle.en)}</div>
      </div>
      ${totalPages > 1 ? `<div style="font-size:11px;font-weight:700;color:#0284c7;border:1px solid #bae6fd;background:#f0f9ff;padding:2px 8px;border-radius:4px;">หน้า / Page ${pageNo} / ${totalPages}</div>` : ''}
    </div>
    <div class="top-grid">
      <div style="font-size:11.5px;line-height:1.4;max-width:360px;">
        <div style="font-weight:700;">${esc(companyName)}</div>
        ${companyAddress ? `<div>${esc(companyAddress)}</div>` : ''}
        ${companyTaxId ? `<div>เลขประจำตัวผู้เสียภาษี/Tax ID: ${esc(companyTaxId)}</div>` : ''}
      </div>
      <table class="meta-tbl">
        <tr><td class="meta-lbl">เลขที่/Voucher:</td><td>${esc(docNo)}</td></tr>
        <tr><td class="meta-lbl">วันที่/Date:</td><td>${esc(ceDateStr)}</td></tr>
        <tr><td class="meta-lbl">อ้างอิง/Reference:</td><td>${esc(refNo)}</td></tr>
        <tr><td class="meta-lbl">ผู้จัดทำ/Preparer:</td><td>${esc(detail?.created_by_name || 'ผู้ดูแลระบบ')}</td></tr>
      </table>
    </div>

    <div class="contact-box">
      <div style="color:#0284c7;">ผู้ติดต่อ/Contact:</div>
      <div>${esc(contactName || '-')}</div>
      ${contactBranch ? `<div>${esc(contactBranch)}</div>` : ''}
      <div>เลขประจำตัวผู้เสียภาษี/Tax ID: ${esc(contactTaxId || '-')}</div>
    </div>

    <div class="desc-line">คำอธิบาย/Description: ${esc(detail?.description || '-')}</div>

    <div class="jv-table-wrap">
      <table class="jv-table">
        <thead>
          <tr>
            <th style="width:95px;">รหัสบัญชี<br/><span style="font-weight:400;font-size:10.5px;">Code</span></th>
            <th>ชื่อบัญชี<br/><span style="font-weight:400;font-size:10.5px;">Account name</span></th>
            <th class="tr" style="width:115px;">เดบิต<br/><span style="font-weight:400;font-size:10.5px;">Debit</span></th>
            <th class="tr" style="width:115px;">เครดิต<br/><span style="font-weight:400;font-size:10.5px;">Credit</span></th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="filler"><td></td><td></td><td></td><td></td></tr>
        </tbody>
        <tfoot>
          ${tfootRow}
        </tfoot>
      </table>
    </div>

    <div class="remark-box">หมายเหตุ/Remark: ${esc(detail?.notes || '')}</div>
    <div class="sig-grid">
      <div class="sig-cell">
        <div>ผู้จัดทำ/Prepared by</div>
        <div class="sig-parens"><span>(</span><span>)</span></div>
        <div style="border-bottom:1px solid #334155;margin:-2px 14px 4px;"></div>
        <div style="text-align:left;padding-left:10px;">วันที่/Date:</div>
      </div>
      <div class="sig-cell">
        <div>ผู้สอบทาน/Reviewed by</div>
        <div class="sig-parens"><span>(</span><span>)</span></div>
        <div style="border-bottom:1px solid #334155;margin:-2px 14px 4px;"></div>
        <div style="text-align:left;padding-left:10px;">วันที่/Date:</div>
      </div>
      <div class="sig-cell">
        <div>ผู้อนุมัติ/Approved by</div>
        <div class="sig-parens"><span>(</span><span>)</span></div>
        <div style="border-bottom:1px solid #334155;margin:-2px 14px 4px;"></div>
        <div style="text-align:left;padding-left:10px;">วันที่/Date:</div>
      </div>
    </div>
  </div>`;
        })
        .join('');

      return `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${esc(jTitle.th)} - ${esc(docNo)}</title>
  <style>
    @page { size: ${paper} portrait; margin: 22mm 10mm 9mm; }
    * { box-sizing: border-box; }
    body { font-family: "Sarabun", "Tahoma", sans-serif; color: #0f172a; font-size: 12px; line-height: 1.48; margin: 0; }
    .page-wrap { height: ${Math.max(120, 261 - jvMarginDeltaMm)}mm; display: flex; flex-direction: column; overflow: hidden; }
    .page-wrap + .page-wrap { page-break-before: always; break-before: page; }
    @media screen {
      body { background: #e2e8f0; padding: 12px; }
      .page-wrap { width: 210mm; margin: 0 auto 14px; background: #ffffff; padding: 22mm 10mm 9mm; box-shadow: 0 2px 10px rgba(15,23,42,0.12); }
    }
    .jv-title-th { font-size: 20px; font-weight: 700; color: #0284c7; line-height: 1.42; padding-top: 2px; }
    .jv-title-en { font-size: 13px; color: #0284c7; margin-bottom: 6px; }
    .top-grid { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 8px; }
    .meta-tbl { border-collapse: collapse; font-size: 11.5px; min-width: 240px; }
    .meta-tbl td { border: none; padding: 2px 4px; }
    .meta-lbl { color: #0284c7; width: 115px; }
    .contact-box { margin-bottom: 8px; font-size: 11.5px; line-height: 1.5; }
    .desc-line { margin-bottom: 6px; font-size: 11.5px; }
    .jv-table-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; border: 1px solid #334155; overflow: hidden; }
    .jv-table { width: 100%; border-collapse: collapse; flex: 1; }
    .jv-table thead th { background: #0ea5e9; color: #ffffff; border: 1px solid #0284c7; padding: 5px 8px; font-size: 11.5px; font-weight: 700; text-align: left; }
    .jv-table thead th.tr { text-align: right; }
    .jv-table tbody td { border-left: 1px solid #94a3b8; border-right: 1px solid #94a3b8; border-top: none; border-bottom: none; padding: 3.5px 8px; vertical-align: top; font-size: 11.5px; }
    .jv-table tbody tr.filler td { height: 100%; }
    .jv-table tfoot td { border-top: 1px solid #334155; border-left: 1px solid #94a3b8; border-right: 1px solid #94a3b8; padding: 5px 8px; font-weight: 700; font-size: 11.5px; background: #ffffff; }
    .tr { text-align: right; }
    .num { font-family: ui-monospace, monospace; }
    .remark-box { border: 1px solid #334155; border-top: none; padding: 5px 8px; min-height: 36px; font-size: 11.5px; flex-shrink: 0; }
    .sig-grid { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid #334155; border-top: none; flex-shrink: 0; }
    .sig-cell { padding: 6px 12px 8px; text-align: center; font-size: 11px; border-right: 1px solid #334155; }
    .sig-cell:last-child { border-right: none; }
    .sig-parens { display: flex; justify-content: space-between; margin-top: 22px; color: #334155; font-size: 12px; padding: 0 12px; }
  </style>
</head>
<body>
  ${pagesHtml}
  ${autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>' : ''}
</body>
</html>`;
    }

    const tableHeadHtml = isPv
      ? `<tr>
          <th style="width:36px;">#</th>
          <th>เลขที่บิล / ใบกำกับภาษี</th>
          <th style="width:105px;">ยอดเต็มบิล</th>
          <th style="width:105px;">ยอดตัดจ่ายครั้งนี้</th>
          <th style="width:105px;">หัก ณ ที่จ่าย</th>
        </tr>`
      : isJv
      ? `<tr>
          <th style="width:36px;">#</th>
          <th style="width:92px;">รหัสบัญชี</th>
          <th>ชื่อบัญชี / คำอธิบายรายการ</th>
          <th style="width:115px;">เดบิต (Dr)</th>
          <th style="width:115px;">เครดิต (Cr)</th>
        </tr>`
      : `<tr>
          <th style="width:36px;">#</th>
          <th>รายการสินค้า / รายละเอียด</th>
          ${isGr || isDo ? `<th style="width:72px;">${isDo ? 'ตามบิล' : 'สั่งซื้อ'}</th>` : ''}
          <th style="width:72px;">${isGr ? 'รับเข้า' : isDo ? 'ส่งมอบ' : isIss ? 'เบิกออก' : 'จำนวน'}</th>
          <th style="width:62px;">หน่วย</th>
          ${!isDo ? `<th style="width:90px;">${isGr || isIss ? 'ต้นทุน/หน่วย' : 'ราคา/หน่วย'}</th><th style="width:100px;">จำนวนเงิน</th>` : ''}
        </tr>`;

    const sig1 =
      activeTpl?.signer_label_1 ||
      (isGr
        ? 'ผู้ส่งสินค้า'
        : isDo
        ? 'ผู้จัดเตรียมสินค้า'
        : isIss
        ? 'ผู้เบิกวัสดุ'
        : isPv || isExp || isExpCn
        ? 'ผู้จัดทำ / บันทึกบัญชี'
        : isPcv
        ? 'ผู้เบิก / ผู้รับเงิน'
        : isAdv
        ? 'ผู้ขอเบิกเงินทดรอง'
        : isJv
        ? 'ผู้ลงบัญชี'
        : 'ผู้จัดทำเอกสาร');
    const sig2 =
      activeTpl?.signer_label_2 ||
      (isGr
        ? 'ผู้ตรวจรับสินค้า'
        : isDo
        ? 'ผู้ส่งสินค้า'
        : isIss
        ? 'วิศวกร / ผู้อนุมัติ'
        : isPv
        ? 'ผู้อนุมัติจ่าย'
        : isPcv
        ? 'ผู้รักษาเงินสดย่อย'
        : isAdv
        ? 'หัวหน้าโครงการ / ผู้ตรวจสอบ'
        : isJv
        ? 'ผู้ตรวจทาน'
        : 'ผู้ตรวจสอบ');
    const sig3 =
      activeTpl?.signer_label_3 ||
      (isGr
        ? 'หัวหน้าคลังสินค้า'
        : isDo
        ? 'ผู้รับสินค้า (ลงชื่อชัดเจน)'
        : isIss
        ? 'เจ้าหน้าที่คลังสินค้า'
        : isPv
        ? 'ผู้รับเงิน'
        : isExp || isExpCn || isPcv
        ? 'ผู้อนุมัติ'
        : isAdv
        ? 'ผู้อนุมัติ / การเงิน'
        : isJv
        ? 'สมุห์บัญชี / ผู้อนุมัติ'
        : 'ผู้อนุมัติสั่งซื้อ');

    const customM = activeTpl?.layout?.margins;
    const marginDeltaMm = customM ? (customM.top - 22) + (customM.bottom - 9) : 0;
    const pageH = Math.max(100, (paper === 'A5' ? 177 : 261) - marginDeltaMm);
    const notesLines = detail?.notes ? String(detail.notes).split(/\r?\n/).length : 0;
    const termsLines = activeTpl?.terms_text ? String(activeTpl.terms_text).split(/\r?\n/).length : 0;
    const extraSumMm =
      (notesLines ? 4 + notesLines * 4 : 0) +
      (termsLines ? 4 + termsLines * 4 : 0) +
      (Number(detail?.wht_amount || 0) > 0 ? 6 : 0) +
      (Number(detail?.retention_amount || 0) > 0 ? 6 : 0);
    const MAX_INTERMEDIATE_MM = Math.max(40, (paper === 'A5' ? 83 : 143) - marginDeltaMm);
    const MAX_LAST_PAGE_MM = Math.max(30, (paper === 'A5' ? 63 : 127) - extraSumMm - marginDeltaMm);
    const docPages = [];
    let curRows = [];
    let curMm = 0;

    const buildItemTrHtml = (ent, isContinuation, subChunk) => {
      if (ent.isPv) return ent.trHtml;
      if (isContinuation) {
        return `
          <tr class="cont-row">
            <td class="tc"></td>
            <td>
              <div class="cont-label">(ต่อจากรายการที่ ${ent.idx})</div>
              ${subChunk ? `<div class="sub">${esc(subChunk)}</div>` : ''}
            </td>
            ${isGr || isDo ? '<td></td>' : ''}
            <td></td>
            <td></td>
            ${!isDo ? '<td></td><td></td>' : ''}
          </tr>`;
      }
      const { it, idx, qtyCol, priceCol, totalCol } = ent;
      return `
          <tr>
            <td class="tc">${idx}</td>
            <td>
              <div class="name">${it.sku ? `[${esc(it.sku)}] ` : ''}${esc(it.item_name)}</div>
              ${subChunk ? `<div class="sub">${esc(subChunk)}</div>` : ''}
            </td>
            ${isGr || isDo ? `<td class="tr num">${Number(it.qty_ordered || 0) > 0 ? formatCurrency(it.qty_ordered) : '—'}</td>` : ''}
            <td class="tr num">${formatCurrency(qtyCol)}</td>
            <td class="tc">${esc(it.unit || 'หน่วย')}</td>
            ${!isDo ? `<td class="tr num">${formatCurrency(priceCol)}</td><td class="tr num">${formatCurrency(totalCol)}</td>` : ''}
          </tr>`;
    };

    for (const ent of itemEntries) {
      if (ent.isPv) {
        if (curRows.length > 0 && curMm + ent.mm > MAX_INTERMEDIATE_MM) {
          docPages.push(curRows);
          curRows = [];
          curMm = 0;
        }
        curRows.push({ ent, isContinuation: false, subChunk: '', mm: ent.mm, trHtml: ent.trHtml });
        curMm += ent.mm;
        continue;
      }

      if (ent.subLines.length === 0) {
        if (curRows.length > 0 && curMm + ent.nameMm > MAX_INTERMEDIATE_MM) {
          docPages.push(curRows);
          curRows = [];
          curMm = 0;
        }
        curRows.push({
          ent,
          isContinuation: false,
          subChunk: '',
          mm: ent.nameMm,
          trHtml: buildItemTrHtml(ent, false, '')
        });
        curMm += ent.nameMm;
        continue;
      }

      const firstMm = itemSubLineMm(ent.subLines[0]);
      if (curRows.length > 0 && curMm + ent.nameMm + firstMm > MAX_INTERMEDIATE_MM) {
        docPages.push(curRows);
        curRows = [];
        curMm = 0;
      }
      let isCont = false;
      let chunk = [];
      let chunkMm = ent.nameMm;
      for (const ln of ent.subLines) {
        const lm = itemSubLineMm(ln);
        if (chunk.length > 0 && curMm + chunkMm + lm > MAX_INTERMEDIATE_MM) {
          const text = chunk.join('\n');
          curRows.push({
            ent,
            isContinuation: isCont,
            subChunk: text,
            mm: chunkMm,
            trHtml: buildItemTrHtml(ent, isCont, text)
          });
          docPages.push(curRows);
          curRows = [];
          curMm = 0;
          isCont = true;
          chunk = [];
          chunkMm = 6.2;
        }
        chunk.push(ln);
        chunkMm += lm;
      }
      const finalText = chunk.join('\n');
      curRows.push({
        ent,
        isContinuation: isCont,
        subChunk: finalText,
        mm: chunkMm,
        trHtml: buildItemTrHtml(ent, isCont, finalText)
      });
      curMm += chunkMm;
    }
    if (curRows.length > 0 || docPages.length === 0) docPages.push(curRows);

    // Ensure the last page leaves enough room for summary & signatures
    let guard = 0;
    while (guard++ < 12) {
      const lastPage = docPages[docPages.length - 1];
      const lastMm = lastPage.reduce((s, r) => s + (r.mm || 0), 0);
      if (lastMm <= MAX_LAST_PAGE_MM) break;
      if (lastPage.length > 1) {
        const popped = lastPage.pop();
        docPages.push([popped]);
      } else if (lastPage.length === 1 && !lastPage[0].ent.isPv) {
        const row = lastPage[0];
        const lines = row.subChunk ? row.subChunk.split(/\r?\n/) : [];
        if (lines.length <= 1) {
          docPages.push([]);
          break;
        }
        const tailBudget = Math.max(8, MAX_LAST_PAGE_MM - 6.2);
        let tailMm = 0;
        let splitIdx = lines.length - 1;
        for (let i = lines.length - 1; i >= 1; i--) {
          const lm = itemSubLineMm(lines[i]);
          if (i < lines.length - 1 && tailMm + lm > tailBudget) {
            splitIdx = i + 1;
            break;
          }
          tailMm += lm;
          splitIdx = i;
        }
        const headLines = lines.slice(0, splitIdx);
        const tailLines = lines.slice(splitIdx);
        const headText = headLines.join('\n');
        const tailText = tailLines.join('\n');
        row.subChunk = headText;
        row.mm =
          (row.isContinuation ? 6.2 : row.ent.nameMm) +
          headLines.reduce((s, l) => s + itemSubLineMm(l), 0);
        row.trHtml = buildItemTrHtml(row.ent, row.isContinuation, headText);
        const tailRow = {
          ent: row.ent,
          isContinuation: true,
          subChunk: tailText,
          mm: 6.2 + tailLines.reduce((s, l) => s + itemSubLineMm(l), 0),
          trHtml: buildItemTrHtml(row.ent, true, tailText)
        };
        docPages.push([tailRow]);
        if (tailRow.mm <= MAX_LAST_PAGE_MM) break;
      } else {
        break;
      }
    }
    const totalDocPages = docPages.length;
    const colCount = isPv || isJv ? 5 : isGr ? 7 : isDo ? 5 : 6;
    const fillerCells = Array.from({ length: colCount }, () => '<td></td>').join('');

    const sumBlockHtml = `
  <div class="sum-wrap">
    <div class="baht-text" data-print-block="notes">
      ${!isDo ? `<div><b>จำนวนเงิน (ตัวอักษร):</b> ${esc(numberToThaiBahtText(totalVal))}</div>` : activeTpl?.layout ? '' : `<div><b>รวมจำนวนสินค้าที่ส่งมอบทั้งสิ้น:</b> ${formatCurrency(detail?.total_qty || 0)} หน่วย</div>`}
      ${detail?.notes ? `<div style="margin-top:4px;"><b>หมายเหตุ:</b> ${esc(detail.notes)}</div>` : ''}
      ${activeTpl?.terms_text ? `<div style="margin-top:4px;color:#475569;"><b>เงื่อนไข:</b> ${esc(activeTpl.terms_text)}</div>` : ''}
    </div>
    ${
      !isDo
        ? `<table class="sum-tbl" data-print-block="totals">
            ${
              isPv
                ? `<tr><td>ยอดตัดเจ้าหนี้รวม</td><td class="tr num">฿${formatCurrency(detail?.gross_amount || 0)}</td></tr>
                   ${Number(detail?.wht_amount || 0) > 0 ? `<tr><td>หัก ณ ที่จ่ายรวม</td><td class="tr num">-฿${formatCurrency(detail.wht_amount)}</td></tr>` : ''}
                   <tr style="font-weight:700;background:#f1f5f9;"><td>จ่ายสุทธิ</td><td class="tr num">฿${formatCurrency(totalVal)}</td></tr>`
                : isPcv
                ? `<tr><td>มูลค่าก่อนภาษี</td><td class="tr num">฿${formatCurrency(Math.max(0, Number(detail?.amount || 0) - Number(detail?.vat_amount || 0)))}</td></tr>
                   ${Number(detail?.vat_amount || 0) > 0 ? `<tr><td>ภาษีซื้อ (VAT)</td><td class="tr num">฿${formatCurrency(detail.vat_amount)}</td></tr>` : ''}
                   <tr style="font-weight:700;background:#f1f5f9;"><td>ยอดเงินสดย่อยสุทธิ</td><td class="tr num">฿${formatCurrency(totalVal)}</td></tr>`
                : isAdv
                ? `<tr style="font-weight:700;background:#f1f5f9;"><td>ยอดขอเบิกเงินทดรอง</td><td class="tr num">฿${formatCurrency(detail?.amount_requested || 0)}</td></tr>
                   ${detail?.status === 'เคลียร์แล้ว' ? `<tr><td>ใช้จ่ายจริงตามบิล</td><td class="tr num">฿${formatCurrency(detail?.amount_cleared || 0)}</td></tr><tr><td>เงินสดเหลือคืน</td><td class="tr num">฿${formatCurrency(detail?.amount_returned || 0)}</td></tr>` : ''}`
                : isGr || isIss
                ? `<tr style="font-weight:700;background:#f1f5f9;"><td>${isIss ? 'มูลค่าเบิกวัสดุรวม' : 'มูลค่ารับเข้าคลังรวม'}</td><td class="tr num">฿${formatCurrency(totalVal)}</td></tr>`
                : `<tr><td>รวมเป็นเงิน</td><td class="tr num">฿${formatCurrency(detail?.price_before_vat || 0)}</td></tr>
                   <tr><td>ภาษีมูลค่าเพิ่ม (${detail?.vat_rate || 0}%)</td><td class="tr num">฿${formatCurrency(detail?.vat_amount || 0)}</td></tr>
                   <tr><td>ยอดรวมทั้งสิ้น</td><td class="tr num">฿${formatCurrency(detail?.grand_total || 0)}</td></tr>
                   ${Number(detail?.wht_amount || 0) > 0 ? `<tr><td>หักภาษี ณ ที่จ่าย (${detail?.wht_rate || 0}%)</td><td class="tr num">-฿${formatCurrency(detail.wht_amount)}</td></tr>` : ''}
                   ${Number(detail?.retention_amount || 0) > 0 ? `<tr><td>หักประกันผลงาน (${detail?.retention_rate || 0}%)</td><td class="tr num">-฿${formatCurrency(detail.retention_amount)}</td></tr>` : ''}
                   <tr style="font-weight:700;background:#f1f5f9;"><td>${isExp || isExpCn ? 'ยอดชำระสุทธิ' : 'ยอดรวมสุทธิ'}</td><td class="tr num">฿${formatCurrency(totalVal)}</td></tr>`
            }
          </table>`
        : activeTpl?.layout ? `<div class="baht-text" data-print-block="totals"><b>รวมจำนวนสินค้าที่ส่งมอบ:</b> ${formatCurrency(detail?.total_qty || 0)} หน่วย</div>` : ''
    }
  </div>`;

    const sigBlockHtml = showSig
      ? `<div class="sigs" data-print-block="signatures">
          <div class="sig-box"><div class="sig-line"></div><div>(${esc(sig1)})</div><div>วันที่ ......../......../........</div></div>
          <div class="sig-box"><div class="sig-line"></div><div>(${esc(sig2)})</div><div>วันที่ ......../......../........</div></div>
          <div class="sig-box"><div class="sig-line"></div><div>(${esc(sig3)})</div><div>วันที่ ......../......../........</div></div>
        </div>`
      : '';

    const pagesHtml = docPages
      .map((pageRows, pIdx) => {
        const pageNo = pIdx + 1;
        const isLast = pageNo === totalDocPages;
        const pageRowsHtml = pageRows.map((r) => r.trHtml).join('');
        return `
  <div class="page-wrap" data-print-layout>
  <div class="hdr">
    <div style="display:flex;gap:10px;align-items:center;">
      ${logoTag}
      <div data-print-block="company">
        <div style="font-size:15px;font-weight:700;">${esc(companyName)}</div>
        <div style="font-size:11px;color:#475569;max-width:340px;">${esc(companyAddress)}</div>
      </div>
    </div>
    <div class="hdr-title" data-print-block="title">
      <h1>${esc(titleTh)}</h1>
      ${activeTpl?.layout ? '' : `<div class="no">${esc(docNo)}</div>
      <div style="font-size:11px;color:#475569;">วันที่: ${esc(formatThaiDate(docDate))}${totalDocPages > 1 ? ` • หน้า ${pageNo}/${totalDocPages}` : ''}</div>`}
    </div>
  </div>

  <div class="box-grid">
    <div class="box" data-print-block="customer">${partyBlock}</div>
    <div class="box" data-print-block="document">
      ${activeTpl?.layout ? `<div><b>เลขที่เอกสาร:</b> ${esc(docNo)}${totalDocPages > 1 ? ` (หน้า ${pageNo}/${totalDocPages})` : ''}</div><div><b>วันที่:</b> ${esc(formatThaiDate(docDate))}</div>` : ''}
      ${rightBox}
    </div>
  </div>

  ${activeTpl?.layout && detail?.subject ? `<div data-print-block="subject"><b>เรื่อง:</b> ${esc(detail.subject)}</div>` : ''}
  ${customFieldsHtml}

  <div class="items-wrap">
    <table class="items-table" data-print-block="items">
      <thead>${tableHeadHtml}</thead>
      <tbody>${pageRowsHtml}<tr class="filler-row">${fillerCells}</tr></tbody>
      ${!isLast ? `<tfoot><tr><td colspan="${colCount}" class="tr" style="background:#f8fafc;color:#475569;font-weight:600;">มีต่อหน้าถัดไป / Continued on next page (หน้า ${pageNo}/${totalDocPages})</td></tr></tfoot>` : ''}
    </table>
  </div>

  ${isLast ? sumBlockHtml : ''}
  ${sigBlockHtml}
  ${activeTpl?.footer_note ? `<div data-print-block="footer" style="margin-top:8px;text-align:center;font-size:10px;color:#64748b;flex-shrink:0;">${esc(activeTpl.footer_note)}</div>` : ''}
  </div>`;
      })
      .join('');

    const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${esc(titleTh)} - ${esc(docNo)}</title>
  <style>
    @page { size: ${paper} portrait; margin: 22mm 10mm 9mm; }
    * { box-sizing: border-box; }
    body { font-family: "Sarabun", "Tahoma", sans-serif; color: #0f172a; font-size: 12px; line-height: 1.48; margin: 0; }
    .page-wrap { height: ${pageH}mm; display: flex; flex-direction: column; overflow: hidden; }
    .page-wrap + .page-wrap { page-break-before: always; break-before: page; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${accentColor}; padding-bottom: 8px; margin-bottom: 10px; flex-shrink: 0; }
    .hdr-title { text-align: right; }
    .hdr-title h1 { margin: 0; font-size: 17px; color: ${accentColor}; }
    .hdr-title .no { font-family: monospace; font-size: 14px; font-weight: 700; margin-top: 2px; }
    .box-grid { display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px; margin-bottom: 10px; flex-shrink: 0; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; font-size: 11.5px; }
    .items-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; margin-bottom: 8px; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; }
    table.items-table { flex: 1; table-layout: fixed; }
    table.items-table tbody tr.filler-row td { height: 100%; border-top: none; border-bottom: 1px solid #cbd5e1; }
    table.items-table tr.cont-row td { border-top: none; padding-top: 2px; }
    .cont-label { font-size: 10px; color: #64748b; font-style: italic; margin-bottom: 2px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; vertical-align: top; }
    table.items-table tbody td { border-top: none; border-bottom: none; border-left: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1; }
    table.items-table tfoot td { border: 1px solid #cbd5e1; }
    th { background: #f1f5f9; font-weight: 700; font-size: 11px; text-align: center; }
    .tc { text-align: center; }
    .tr { text-align: right; }
    .num { font-family: ui-monospace, monospace; }
    .name { font-weight: 600; }
    .sub { font-size: 10.5px; color: #475569; margin-top: 2px; white-space: pre-wrap; }
    .sum-wrap { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-shrink: 0; margin-bottom: 6px; }
    .baht-text { flex: 1; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; font-size: 11.5px; }
    .sum-tbl { width: 260px; border-collapse: collapse; }
    .sum-tbl td { border: 1px solid #cbd5e1; padding: 4px 8px; }
    .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 14px; flex-shrink: 0; }
    .sig-box { text-align: center; font-size: 11px; }
    .sig-line { border-bottom: 1px dotted #475569; height: 34px; margin-bottom: 5px; }
  </style>
</head>
<body>
  ${pagesHtml}
  ${autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>' : ''}
</body>
</html>`;

    return applyPrintLayout(html, activeTpl?.layout, { preview: !autoPrint, margin: 9 });
  }

  function handlePrint() {
    const win = window.open('', '_blank', 'width=920,height=740');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up', 'error');
      return;
    }
    win.document.open();
    win.document.write(buildPrintHtml(true));
    win.document.close();
  }

  const renderPaper = () => <PrintPaperPreview html={buildPrintHtml()} paper={paper} />;
  if (embedded) {
    if (loading) return <p role="status">กำลังโหลดข้อมูลเอกสาร...</p>;
    if (detailError) return <p role="status">โหลดรายละเอียดเอกสารไม่ได้ กรุณาเลือกเอกสารอื่น</p>;
    return renderPaper();
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label={titleTh}>
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-lg animate-modal-in">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">{titleTh} — {docNo}</h2>
              <p className="text-[11px] text-slate-500">
                {isDo
                  ? detail?.customer_name
                  : isPv
                  ? detail?.payee_name
                  : isIss
                  ? detail?.project_name || 'เบิกวัสดุโครงการ'
                  : isPcv
                  ? detail?.fund_name || 'เงินสดย่อย'
                  : isAdv
                  ? detail?.requester_name || 'เงินทดรองหน้างาน'
                  : isJv
                  ? detail?.description || 'สมุดรายวัน'
                  : detail?.vendor_name}{' '}
                • {formatThaiDate(docDate)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {templates.length > 0 && (
              <select
                value={selectedTplId}
                onChange={(e) => setSelectedTplId(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.template_code} — {t.template_name}
                  </option>
                ))}
              </select>
            )}
            <button type="button" onClick={handlePrint} disabled={loading} className="btn-primary bg-emerald-600 hover:bg-emerald-700">
              <Printer className="w-4 h-4" /> พิมพ์เอกสาร A4
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 text-xs">
          {loading ? (
            <div className="py-12 text-center text-slate-400">กำลังโหลดข้อมูลเอกสาร...</div>
          ) : activeTpl?.layout ? renderPaper() : (
            <div className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-white">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <div className="font-bold text-sm text-slate-900">{settings.company_name || 'หจก. แปซิฟิก พลัส ไอที'}</div>
                  <div className="text-[11px] text-slate-500">{companyAddress}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold" style={{ color: accentColor }}>{titleTh}</div>
                  <div className="font-mono font-bold text-slate-900">{docNo}</div>
                </div>
              </div>
              <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-2 px-2 w-8 text-center">#</th>
                    {isJv && <th className="py-2 px-2 w-24">รหัสบัญชี</th>}
                    <th className="py-2 px-2">{isPv ? 'เลขที่บิล / ใบกำกับภาษี' : isJv ? 'ชื่อบัญชี / คำอธิบาย' : 'รายการ'}</th>
                    {!isPv && !isJv && <th className="py-2 px-2 w-20 text-right">{isGr ? 'รับเข้า' : isDo ? 'ส่งมอบ' : isIss ? 'เบิกออก' : 'จำนวน'}</th>}
                    {!isPv && !isJv && <th className="py-2 px-2 w-16 text-center">หน่วย</th>}
                    {!isDo && <th className="py-2 px-2 w-24 text-right">{isPv ? 'ตัดจ่าย' : isJv ? 'เดบิต (Dr)' : isGr || isIss ? 'ทุน/หน่วย' : 'ราคา/หน่วย'}</th>}
                    {!isDo && <th className="py-2 px-2 w-28 text-right">{isPv ? 'WHT' : isJv ? 'เครดิต (Cr)' : 'รวมเงิน'}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) =>
                    isPv ? (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-mono font-semibold">{it.doc_number}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">฿{formatCurrency(it.allocated_amount)}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-amber-700">฿{formatCurrency(it.wht_deducted || 0)}</td>
                      </tr>
                    ) : isJv ? (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-mono font-bold text-indigo-700">{it.account_code}</td>
                        <td className="py-1.5 px-2">
                          <div className="font-semibold text-slate-900">{it.account_name || it.account_code}</div>
                          {it.description && <div className="text-[10.5px] text-slate-500">{it.description}</div>}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold">{Number(it.debit) > 0 ? `฿${formatCurrency(it.debit)}` : '—'}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold">{Number(it.credit) > 0 ? `฿${formatCurrency(it.credit)}` : '—'}</td>
                      </tr>
                    ) : (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-1.5 px-2">
                          <div className="font-semibold text-slate-900">{it.sku ? `[${it.sku}] ` : ''}{it.item_name}</div>
                          {(isGr || isDo || isIss) && it.serial_numbers && (
                            <div className="text-[10px] font-mono text-indigo-700">S/N: {it.serial_numbers.replace(/\n/g, ', ')}</div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">{isGr ? it.qty_received : isDo ? it.qty_delivered : it.qty}</td>
                        <td className="py-1.5 px-2 text-center">{it.unit}</td>
                        {!isDo && <td className="py-1.5 px-2 text-right font-mono tabular-nums">฿{formatCurrency(isGr || isIss ? it.unit_cost : it.unit_price)}</td>}
                        {!isDo && <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">฿{formatCurrency(isGr || isIss ? it.line_cost : it.line_total)}</td>}
                      </tr>
                    )
                  )}
                </tbody>
              </table>
              </div>
              {!isDo && (
                <div className="flex justify-between items-center pt-2 border-t border-slate-200 font-bold">
                  <span className="text-slate-600">{numberToThaiBahtText(totalVal)}</span>
                  <span className="text-base font-mono text-emerald-700">รวมสุทธิ ฿{formatCurrency(totalVal)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
