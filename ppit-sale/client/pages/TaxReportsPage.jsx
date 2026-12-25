import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Download, Printer, Receipt, Landmark } from 'lucide-react';
import { apiRequest, openWithTicket } from '../../../client/src/api';
import { formatCurrency, formatThaiDate, formatThaiMonthYear } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import Wht50TawiPrintModal from '../components/Wht50TawiPrintModal';
import ThaiMonthInput from '../../../client/src/components/ThaiMonthInput';
import PaginationBar, { useAutoFitPageSize } from '../../../client/src/components/PaginationBar';

export default function TaxReportsPage({ defaultTab = '', rdPrep = false, currentUser, notify }) {
  const canExport = hasPerm(currentUser, 'can_export');
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [tab, setTab] = useState(defaultTab || 'pp30'); // 'pp30' | 'sales_vat' | 'purchase_vat' | 'wht'

  useEffect(() => {
    if (defaultTab) setTab(defaultTab);
  }, [defaultTab]);
  const [vatData, setVatData] = useState(null);
  const [whtData, setWhtData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [whtDoc, setWhtDoc] = useState(null);
  const tableRef = useRef(null);
  const [page, setPage] = useState(1);

  const pageSize = useAutoFitPageSize(tableRef, {
    rowHeight: 40,
    headerHeight: 40,
    minRows: 6,
    watch: `${tab}:${period}:${loading}`
  });

  useEffect(() => {
    setPage(1);
  }, [tab, period]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [v, w] = await Promise.all([
        apiRequest(`/api/tax/vat-report?period=${period}`),
        apiRequest(`/api/tax/wht-report?period=${period}`)
      ]);
      setVatData(v);
      setWhtData(w);
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [period, notify]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const pp30 = vatData?.pp30 || {};
  const whtSum = whtData?.summary || {};
  const activeRows =
    tab === 'sales_vat'
      ? vatData?.sales_vat || []
      : tab === 'purchase_vat'
        ? vatData?.purchase_vat || []
        : tab === 'wht'
          ? whtData?.rows || []
          : [];
  const totalPages = Math.max(1, Math.ceil(activeRows.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedRows = activeRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-600" />
            {rdPrep ? 'เตรียมไฟล์ RD Prep สำหรับ ภ.ง.ด. 3 และ 53' : defaultTab === 'wht' ? 'รายงานภาษีหัก ณ ที่จ่าย' : 'ภ.พ.30 และรายงานภาษีซื้อขาย'}
          </h1>
          <p className="text-xs text-slate-500">{rdPrep ? 'เลือกเดือน ตรวจผู้รับเงินและยอดภาษี แล้วดาวน์โหลดไฟล์ตามแบบที่ต้องยื่น' : 'ตรวจยอดภาษีรายเดือนและพิมพ์รายงาน'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ThaiMonthInput
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
          <HeaderActionsDropdown
            label="พิมพ์ / ส่งออกภาษี"
            printCenter={{
              initial: { pp30: 'PP30', sales_vat: 'VAT-S', purchase_vat: 'VAT-P', wht: 'WHT-OUT' }[tab],
              period,
              currentUser,
              label: 'พิมพ์รายงานบัญชีและภาษี'
            }}
            items={[
              {
                id: 'vat_export',
                label: 'Excel ภาษีซื้อ-ขาย',
                icon: Download,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: () => openWithTicket(`/api/tax/vat-export?period=${period}`).catch((e) => notify?.(e.message, 'error'))
              },
              {
                id: 'rd_pnd53',
                label: 'RD Prep ภ.ง.ด.53 (.txt)',
                icon: FileSpreadsheet,
                iconClassName: 'text-indigo-600',
                variant: rdPrep ? 'primary' : 'default',
                hidden: !canExport,
                onClick: () => openWithTicket(`/api/tax/rd-prep?period=${period}&form=PND53`).catch((e) => notify?.(e.message, 'error'))
              },
              {
                id: 'rd_pnd3',
                label: 'RD Prep ภ.ง.ด.3 (.txt)',
                icon: FileSpreadsheet,
                iconClassName: 'text-sky-600',
                variant: rdPrep ? 'primary' : 'default',
                hidden: !canExport,
                onClick: () => openWithTicket(`/api/tax/rd-prep?period=${period}&form=PND3`).catch((e) => notify?.(e.message, 'error'))
              }
            ]}
          />
        </div>
      </div>

      {/* 4 Tax KPIs */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-indigo-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">ภาษีขาย (Output VAT)</div>
          <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums">฿{formatCurrency(pp30.output_vat || 0)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-emerald-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">ภาษีซื้อ (Input VAT)</div>
          <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums">฿{formatCurrency(pp30.input_vat || 0)}</div>
        </div>
        <div className={`bg-white rounded-2xl border border-slate-200 border-l-4 px-3.5 py-2.5 shadow-2xs ${pp30.net_vat >= 0 ? 'border-l-rose-500' : 'border-l-emerald-500'}`}>
          <div className="text-[11px] font-semibold text-slate-500">
            {pp30.net_vat >= 0 ? 'ภ.พ.30 ต้องชำระเพิ่ม' : 'เครดิตภาษีซื้อชำระเกิน'}
          </div>
          <div className={`text-lg font-bold font-mono tabular-nums ${pp30.net_vat >= 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            ฿{formatCurrency(Math.abs(pp30.net_vat || 0))}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 px-3.5 py-2.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">หัก ณ ที่จ่าย ภ.ง.ด. 3 / 53</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">฿{formatCurrency(whtSum.total_wht || 0)}</div>
        </div>
      </div>

      <div className="card-fit-hd">
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
            {[
              { id: 'pp30', label: 'สรุปแบบ ภ.พ.30' },
              { id: 'sales_vat', label: `รายงานภาษีขาย (${vatData?.sales_vat?.length || 0})` },
              { id: 'purchase_vat', label: `รายงานภาษีซื้อ (${vatData?.purchase_vat?.length || 0})` },
              { id: 'wht50', label: `หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ) (${whtData?.rows?.filter(r => r.wht_form_type !== 'PND3' && r.wht_form_type !== 'PND53')?.length || 0})` },
              { id: 'pnd3_53', label: `ภ.ง.ด. 3 / 53 (${whtData?.rows?.filter(r => r.wht_form_type === 'PND3' || r.wht_form_type === 'PND53')?.length || 0})` }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1 rounded-lg cursor-pointer ${tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={tableRef} className={`table-fit-hd p-4 ${tab === 'pp30' ? 'overflow-y-auto!' : ''}`}>
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">กำลังประมวลผลรายงานภาษี...</div>
          ) : tab === 'pp30' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-50/70 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-indigo-600" /> สรุปการคำนวณภาษีมูลค่าเพิ่ม (ภ.พ.30) ประจำงวด {formatThaiMonthYear(period)}
                </h2>
                <div className="flex justify-between py-1.5 border-b border-slate-200">
                  <span>1. ยอดขายที่ต้องเสียภาษี (ฐานภาษีขาย)</span>
                  <span className="font-mono font-semibold">฿{formatCurrency(pp30.sales_base || 0)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200">
                  <span>2. ภาษีขายเดือนนี้ (7%)</span>
                  <span className="font-mono font-bold text-indigo-700">฿{formatCurrency(pp30.output_vat || 0)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200">
                  <span>3. ยอดซื้อที่มีสิทธิ์นำภาษีซื้อมาหัก (ฐานภาษีซื้อ)</span>
                  <span className="font-mono font-semibold">฿{formatCurrency(pp30.purchase_base || 0)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200">
                  <span>4. ภาษีซื้อเดือนนี้ (7%)</span>
                  <span className="font-mono font-bold text-emerald-700">฿{formatCurrency(pp30.input_vat || 0)}</span>
                </div>
                <div className="flex justify-between p-3 rounded-xl bg-white border border-slate-300 font-bold text-sm">
                  <span>{pp30.net_vat >= 0 ? '5. ภาษีมูลค่าเพิ่มต้องชำระเพิ่มเติม' : '5. ภาษีที่ชำระเกิน (เครดิตยกไป)'}</span>
                  <span className={`font-mono ${pp30.net_vat >= 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    ฿{formatCurrency(Math.abs(pp30.net_vat || 0))}
                  </span>
                </div>
              </div>

              <div className="bg-slate-50/70 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="text-sm font-bold text-slate-900">สรุปภาษีเงินได้หัก ณ ที่จ่าย (ภ.ง.ด. 3 / 53)</h2>
                <div className="flex justify-between py-1.5 border-b border-slate-200">
                  <span>ภ.ง.ด. 3 (บุคคลธรรมดา — {whtSum.pnd3_count || 0} รายการ)</span>
                  <span className="font-mono font-bold text-sky-700">฿{formatCurrency(whtSum.pnd3_wht || 0)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-200">
                  <span>ภ.ง.ด. 53 (นิติบุคคล — {whtSum.pnd53_count || 0} รายการ)</span>
                  <span className="font-mono font-bold text-indigo-700">฿{formatCurrency(whtSum.pnd53_wht || 0)}</span>
                </div>
                <div className="flex justify-between p-3 rounded-xl bg-amber-50 border border-amber-200 font-bold text-sm text-amber-900">
                  <span>รวมภาษีหัก ณ ที่จ่ายนำส่งสรรพากร</span>
                  <span className="font-mono">฿{formatCurrency(whtSum.total_wht || 0)}</span>
                </div>
              </div>
            </div>
          ) : tab === 'sales_vat' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">วันที่</th>
                  <th className="py-2 px-3">เลขที่เอกสาร</th>
                  <th className="py-2 px-3">ชื่อผู้ซื้อสินค้า / บริการ</th>
                  <th className="py-2 px-3">เลขผู้เสียภาษี</th>
                  <th className="py-2 px-3 text-right">มูลค่าสินค้า/บริการ</th>
                  <th className="py-2 px-3 text-right">ภาษีมูลค่าเพิ่ม</th>
                  <th className="py-2 px-3 text-right">รวมทั้งสิ้น</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3">{formatThaiDate(r.doc_date)}</td>
                    <td className="py-2 px-3 font-mono font-bold">{r.doc_number}</td>
                    <td className="py-2 px-3">{r.customer_name}</td>
                    <td className="py-2 px-3 font-mono">{r.customer_tax_id || '-'}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{formatCurrency(r.signed_base)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-700">{formatCurrency(r.signed_vat)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">{formatCurrency(r.signed_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'purchase_vat' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">วันที่ใบกำกับ</th>
                  <th className="py-2 px-3">เลขที่ใบกำกับภาษี</th>
                  <th className="py-2 px-3">ผู้ขาย</th>
                  <th className="py-2 px-3">เลขผู้เสียภาษี</th>
                  <th className="py-2 px-3 text-right">มูลค่าก่อน VAT</th>
                  <th className="py-2 px-3 text-right">ภาษีซื้อ 7%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3">{formatThaiDate(r.tax_invoice_date || r.doc_date)}</td>
                    <td className="py-2 px-3 font-mono font-bold">{r.tax_invoice_no || r.doc_number}</td>
                    <td className="py-2 px-3">{r.vendor_name}</td>
                    <td className="py-2 px-3 font-mono">{r.vendor_tax_id || '-'}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{formatCurrency(r.price_before_vat)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">{formatCurrency(r.vat_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 px-3">วันที่จ่าย</th>
                  <th className="py-2 px-3">เลขที่ 50 ทวิ</th>
                  <th className="py-2 px-3">แบบ</th>
                  <th className="py-2 px-3">ผู้ถูกหักภาษี</th>
                  <th className="py-2 px-3 text-right">ฐานเงินได้</th>
                  <th className="py-2 px-3 text-right">หัก ณ ที่จ่าย</th>
                  <th className="py-2 px-3 text-right">พิมพ์ 50 ทวิ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3">{formatThaiDate(r.payment_date || r.doc_date)}</td>
                    <td className="py-2 px-3 font-mono font-bold">{r.wht_cert_no || r.doc_number}</td>
                    <td className="py-2 px-3">{r.wht_form_type === 'PND3' ? 'ภ.ง.ด. 3' : 'ภ.ง.ด. 53'}</td>
                    <td className="py-2 px-3">{r.vendor_name}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{formatCurrency(r.price_before_vat)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-800">{formatCurrency(r.wht_amount)}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setWhtDoc(r)}
                        className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!loading && tab !== 'pp30' && (
          <PaginationBar
            totalItems={activeRows.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            autoFit
            compact
          />
        )}
      </div>

      {whtDoc && <Wht50TawiPrintModal doc={whtDoc} onClose={() => setWhtDoc(null)} notify={notify} />}
    </div>
  );
}
