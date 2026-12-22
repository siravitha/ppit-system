import { apiRequest } from '../../../client/src/api';
import { escapePrintHtml } from '../utils/printLayout';
import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, FileCheck2 } from 'lucide-react';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { numberToThaiBahtText } from '../utils/saleCalc';
import { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { fetchSaleSettings } from '../../../client/src/utils/centralData';

export default function Wht50TawiPrintModal({ doc, onClose, notify, template: supplied, savedCompany }) {
  const [template, setTemplate] = useState(supplied);
  const [error, setError] = useState('');
  useEffect(() => {
    if (supplied) { setTemplate(supplied); return; }
    let live = true;
    apiRequest('/api/erp/print-templates?doc_type=WHT50&active_only=1').then(({data}) => {
      const current = data.find(t => t.doc_type === 'WHT50');
      if (!current) throw Error('ไม่มีแม่แบบ 50 ทวิที่เปิดใช้');
      if (live) setTemplate(current);
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [supplied]);
  const [settings, setSettings] = useState(savedCompany || {});

  useEffect(() => {
    if (savedCompany) return;
    fetchSaleSettings().then((s) => setSettings(s || {})).catch(() => {});
  }, [savedCompany]);

  const companyAddress = useMemo(
    () =>
      buildPartnerFullAddress(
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
      ),
    [settings]
  );

  function handlePrint() {
    const payDate = doc.payment_date || doc.doc_date;
    const escape = value => String(value ?? '').replace(/[&<>"']/g, ch =>
      ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);
    const markup = (strings,...values) => strings.reduce((result,part,i) =>
      result + (i ? escape(values[i-1]) : '') + part, '');
    const html = markup`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>หนังสือรับรองการหักภาษี ณ ที่จ่าย 50 ทวิ - ${doc.wht_cert_no || doc.doc_number}</title>
  <link rel="stylesheet" href="/fonts/fonts.css" />
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Sarabun', 'Noto Sans Thai', sans-serif; color: #0f172a; font-size: 13.5px; line-height: 1.45; }
    .box { border: 1.5px solid #0f172a; padding: 10px 14px; margin-bottom: 10px; border-radius: 4px; }
    .head { text-align: center; margin-bottom: 10px; }
    .head h1 { font-size: 18px; margin: 0; }
    .head .sub { font-size: 12.5px; color: #334155; }
    .row { display: flex; justify-content: space-between; gap: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #334155; padding: 6px 8px; font-size: 13px; }
    th { background: #f1f5f9; text-align: center; }
    .tr { text-align: right; font-variant-numeric: tabular-nums; }
    .tc { text-align: center; }
    .sign { display: flex; justify-content: space-between; margin-top: 28px; align-items: flex-end; }
    .stamp { max-height: 70px; opacity: 0.85; }
  </style>
</head>
<body>
  <div class="head">
    <h1>${escapePrintHtml(template?.header_title_th || '') || 'หนังสือรับรองการหักภาษี ณ ที่จ่าย (ตามมาตรา 50 ทวิ)'}</h1>
    <div class="sub">เลขที่หนังสือรับรอง: <strong>${doc.wht_cert_no || doc.doc_number}</strong> • แบบยื่น: <strong>${doc.wht_form_type === 'PND3' ? 'ภ.ง.ด. 3' : 'ภ.ง.ด. 53'}</strong></div>
  </div>

  <div class="box">
    <div class="row">
      <div><strong>ผู้มีหน้าที่หักภาษี ณ ที่จ่าย:</strong> ${settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที'}</div>
      <div><strong>เลขผู้เสียภาษี:</strong> ${settings.company_tax_id || '-'}</div>
    </div>
    <div><strong>ที่อยู่:</strong> ${companyAddress || '-'}</div>
  </div>

  <div class="box">
    <div class="row">
      <div><strong>ผู้ถูกหักภาษี ณ ที่จ่าย:</strong> ${doc.vendor_name}</div>
      <div><strong>เลขผู้เสียภาษี:</strong> ${doc.vendor_tax_id || '-'}</div>
    </div>
    <div><strong>ที่อยู่:</strong> ${doc.vendor_address || '-'}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:40%">ประเภทเงินได้พึงประเมินที่จ่าย</th>
        <th style="width:18%">วัน เดือน ปี ที่จ่าย</th>
        <th style="width:12%">อัตรา (%)</th>
        <th style="width:15%">จำนวนเงินที่จ่าย</th>
        <th style="width:15%">ภาษีที่หักและนำส่งไว้</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>${doc.wht_income_type || 'ค่าบริการ / จ้างทำของ'} (${doc.subject || doc.doc_number})</td>
        <td class="tc">${formatThaiDate(payDate)}</td>
        <td class="tc">${doc.wht_rate}%</td>
        <td class="tr">${formatCurrency(doc.price_before_vat)}</td>
        <td class="tr"><strong>${formatCurrency(doc.wht_amount)}</strong></td>
      </tr>
      <tr>
        <td colspan="3" class="tr"><strong>รวมเงินที่จ่ายและภาษีที่หักนำส่ง</strong></td>
        <td class="tr"><strong>${formatCurrency(doc.price_before_vat)}</strong></td>
        <td class="tr"><strong>${formatCurrency(doc.wht_amount)}</strong></td>
      </tr>
    </tbody>
  </table>

  <div class="box" style="margin-top:10px; background:#f8fafc;">
    <strong>รวมเงินภาษีที่หักนำส่ง (ตัวอักษร):</strong> (${numberToThaiBahtText(doc.wht_amount)}) • <strong>ผู้จ่ายเงิน:</strong> (1) หัก ณ ที่จ่าย
  </div>

  <div class="sign">
    <div>
      <img class="stamp" id="company-stamp" hidden alt="Stamp" />
    </div>
    <div style="text-align:center; width:260px;">
      <div style="height:46px;"></div>
      <div style="border-bottom:1px solid #334155; margin-bottom:4px;"></div>
      <div>ลงชื่อ ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</div>
      <div style="font-size:12px; color:#475569;">วันที่ ${formatThaiDate(payDate)}</div>
    </div>
  </div>
  <div>${escapePrintHtml(template?.footer_note || '')}</div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 200); };</script>
</body>
</html>`;
    const w = window.open('', '_blank', 'width=900,height=850');
    if (!w) return notify?.('เบราว์เซอร์บล็อกหน้าต่างพิมพ์', 'error');
    w.document.open();
    w.document.write(html);
    const stamp = w.document.getElementById('company-stamp');
    if (stamp && settings.company_stamp) {
      stamp.src = settings.company_stamp;
      stamp.hidden = false;
    }
    w.document.close();
  }

  return (
    <div className="modal-backdrop-hd" role="dialog" aria-modal="true" aria-label="พิมพ์หนังสือรับรอง 50 ทวิ">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-md animate-modal-in">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-amber-50/70">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-amber-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ) — {doc.wht_cert_no || doc.doc_number}
              </h3>
              <p className="text-[11px] text-slate-500">
                แบบ {doc.wht_form_type === 'PND3' ? 'ภ.ง.ด. 3' : 'ภ.ง.ด. 53'} • {doc.vendor_name}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!template && <span role="status">{error || 'กำลังโหลดแม่แบบ…'}</span>}
            <button type="button" disabled={!template} onClick={handlePrint} className="btn-primary bg-amber-600 hover:bg-amber-700">
              <Printer className="w-4 h-4" /> พิมพ์ 50 ทวิ (A4)
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-3 text-xs bg-slate-50">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
            <div className="flex justify-between font-bold text-slate-900">
              <span>ผู้ถูกหัก: {doc.vendor_name}</span>
              <span className="font-mono">Tax ID: {doc.vendor_tax_id || '-'}</span>
            </div>
            <div className="text-slate-600">ประเภทเงินได้: {doc.wht_income_type || 'ค่าบริการ / จ้างทำของ'}</div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
              <div>ฐานภาษี: <strong className="font-mono">฿{formatCurrency(doc.price_before_vat)}</strong></div>
              <div>อัตรา: <strong>{doc.wht_rate}%</strong></div>
              <div className="text-amber-800">ภาษีที่หักไว้: <strong className="font-mono">฿{formatCurrency(doc.wht_amount)}</strong></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
