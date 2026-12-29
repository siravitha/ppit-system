import HeaderActionsDropdown from '../../../client/src/components/HeaderActionsDropdown';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  FileSignature,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  ShoppingCart,
  Boxes,
  Landmark,
  FileSpreadsheet,
  Printer,
  Sparkles,
  X
} from 'lucide-react';
import { apiRequest, buildSecureDownloadUrl } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { hasPerm } from '../../../client/src/utils/permissions';
import { subscribeCentralUpdate } from '../../../client/src/utils/centralData';
import { fetchSaleSettings } from '../../../client/src/utils/centralData';
import ThaiDateInput from '../../../client/src/components/ThaiDateInput';
import PaginationBar, { useAutoFitPageSize, usePageSize } from '../../../client/src/components/PaginationBar';

const REPORT_TABS = [
  { id: 'aging', label: '1. AR/AP Aging & Retention', icon: Clock },
  { id: 'costing', label: '2. Project Costing (BOQ+VO)', icon: BarChart3 },
  { id: 'sales', label: '3. ยอดขาย & อัตราปิดการขาย', icon: TrendingUp },
  { id: 'purchasing', label: '4. จัดซื้อ & ค้างรับ PO/WO', icon: ShoppingCart },
  { id: 'inventory', label: '5. คลังสินค้า & เบิกเข้าโครงการ', icon: Boxes },
  { id: 'cashflow', label: '6. กระแสเงินสด & สภาพคล่อง', icon: Landmark }
];

import { usePagePrint } from '../utils/pagePrint';

export default function ErpReportsPage({ section = 'aging', currentUser, notify }) {
  const canViewCost = currentUser?.role === 'admin' || hasPerm(currentUser, 'view_cost_margin');
  const canViewContractValues = currentUser?.role === 'admin' || hasPerm(currentUser, 'view_contract_values');
  const canUseProjectAi =
    currentUser?.role === 'admin' ||
    (hasPerm(currentUser, 'page_contracts') && canViewCost && canViewContractValues);
  const canExport = currentUser?.role === 'admin' || hasPerm(currentUser, 'can_export');

  const [mode, setMode] = useState(section === 'costing' ? 'costing' : 'aging');
  const [agingSubTab, setAgingSubTab] = useState('ar'); // 'ar' | 'ap' | 'retention'
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [agingData, setAgingData] = useState(null);
  const [costingData, setCostingData] = useState({ data: [], summary: {} });
  const [salesData, setSalesData] = useState(null);
  const [purchasingData, setPurchasingData] = useState(null);
  const [inventoryData, setInventoryData] = useState(null);
  const [cashflowData, setCashflowData] = useState(null);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReview, setAiReview] = useState(null);
  const [aiError, setAiError] = useState('');
  const [aiProject, setAiProject] = useState(null);
  const printAreaRef = useRef(null);
  const tableRef = useRef(null);
  const [page, setPage] = useState(1);
  const [subPages, setSubPages] = useState({});
  const [subPageSize, setSubPageSize] = usePageSize('erp_reports_sub', 10);

  const autoPageSize = useAutoFitPageSize(tableRef, {
    rowHeight: 52,
    headerHeight: 36,
    minRows: 5,
    watch: `${mode}:${agingSubTab}:${loading}`
  });

  useEffect(() => {
    setPage(1);
    setSubPages({});
  }, [mode, agingSubTab, asOf, dateFrom, dateTo]);

  function getSubPage(key) {
    return subPages[key] || 1;
  }

  function setSubPage(key, nextPage) {
    setSubPages((prev) => ({ ...prev, [key]: nextPage }));
  }

  function paginateRows(rows, currentPage, size) {
    const list = Array.isArray(rows) ? rows : [];
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const safe = Math.min(Math.max(1, currentPage), totalPages);
    const start = (safe - 1) * size;
    return {
      rows: list.slice(start, start + size),
      total: list.length,
      page: safe
    };
  }

  useEffect(() => {
    setMode(section === 'costing' ? 'costing' : 'aging');
  }, [section]);

  useEffect(() => {
    fetchSaleSettings().then((s) => s && setSettings(s)).catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const rangeQs = new URLSearchParams();
      if (dateFrom) rangeQs.set('date_from', dateFrom);
      if (dateTo) rangeQs.set('date_to', dateTo);
      const qsStr = rangeQs.toString() ? `?${rangeQs.toString()}` : '';

      if (mode === 'aging') {
        const res = await apiRequest(`/api/accounting/ar-ap-aging?as_of=${encodeURIComponent(asOf)}`);
        setAgingData(res);
      } else if (mode === 'costing') {
        const res = await apiRequest('/api/accounting/project-costing');
        setCostingData({ data: res.data || [], summary: res.summary || {} });
      } else if (mode === 'sales') {
        const res = await apiRequest(`/api/accounting/reports/sales-conversion${qsStr}`);
        setSalesData(res);
      } else if (mode === 'purchasing') {
        const res = await apiRequest(`/api/accounting/reports/purchasing${qsStr}`);
        setPurchasingData(res);
      } else if (mode === 'inventory') {
        const res = await apiRequest(`/api/accounting/reports/inventory-usage${qsStr}`);
        setInventoryData(res);
      } else if (mode === 'cashflow') {
        const res = await apiRequest(`/api/accounting/reports/cashflow${qsStr}`);
        setCashflowData(res);
      }
    } catch (err) {
      notify?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [mode, asOf, dateFrom, dateTo, notify]);

  useEffect(() => {
    loadData();
    return subscribeCentralUpdate('SALE_DOCS', loadData);
  }, [loadData]);

  async function handleProjectAiReview(row) {
    setAiProject(row);
    setAiReview(null);
    setAiError('');
    setAiLoading(true);
    try {
      const result = await apiRequest(`/api/projects/${row.project_id}/ai-review`, { method: 'POST' });
      setAiReview(result);
    } catch (err) {
      setAiError(err.message || 'ไม่สามารถวิเคราะห์โครงการด้วย Local AI ได้');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleExportExcel() {
    let key = 'sales_conversion';
    if (mode === 'aging') key = agingSubTab === 'retention' ? 'retention' : agingSubTab === 'ap' ? 'ap_aging' : 'ar_aging';
    else if (mode === 'costing') key = 'project_costing';
    else if (mode === 'sales') key = 'sales_conversion';
    else if (mode === 'purchasing') key = 'purchasing';
    else if (mode === 'inventory') key = 'inventory_usage';
    else if (mode === 'cashflow') key = 'cashflow';

    const params = new URLSearchParams();
    if (asOf) params.set('as_of', asOf);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    const url = await buildSecureDownloadUrl(`/api/accounting/reports/export/${key}?${params.toString()}`, 'report');
    window.open(url, '_blank');
  }

  const pagePrint = usePagePrint('ERP-PAGE');
  function handlePrintA4() {
    if (!pagePrint.ready()) return;
    const title = REPORT_TABS.find((t) => t.id === mode)?.label || 'รายงาน ERP';
    const companyName = settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
    const bodyHtml = printAreaRef.current?.innerHTML || '';
    const win = window.open('', '_blank', 'width=1024,height=760');
    if (!win) {
      notify?.('เบราว์เซอร์บล็อก Pop-up กรุณาอนุญาตเพื่อพิมพ์รายงาน', 'error');
      return;
    }
    win.document.open();
    win.document.write(pagePrint.decorate(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${title} — PPIT Sale</title>
  <style>
    @page { size: A4 landscape; margin: 22mm 10mm 9mm; }
    body { font-family: "Sarabun", "Tahoma", sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
    .print-hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #065f46; padding-bottom: 8px; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    thead { display: table-header-group; }
    tfoot { display: table-row-group; }
    tr, .sigs { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-mono { font-family: ui-monospace, monospace; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 26px; text-align: center; }
    .sig-line { border-bottom: 1px dotted #475569; height: 34px; width: 220px; margin: 0 auto 6px; }
  </style>
</head>
<body>
  <div class="print-hdr">
    <div>
      <div style="font-size:15px;font-weight:700;">${companyName}</div>
      <div style="font-size:12px;color:#065f46;font-weight:700;margin-top:2px;">PPIT Sale — ${title}</div>
    </div>
    <div style="text-align:right;font-size:11px;">
      <div>พิมพ์วันที่: ${formatThaiDate(new Date().toISOString().slice(0, 10))}</div>
      ${dateFrom || dateTo ? `<div>ช่วงวันที่: ${dateFrom ? formatThaiDate(dateFrom) : '-'} ถึง ${dateTo ? formatThaiDate(dateTo) : '-'}</div>` : ''}
    </div>
  </div>
  ${bodyHtml}
  <div class="sigs">
    <div><div class="sig-line"></div><div>ผู้จัดทำรายงาน</div></div>
    <div><div class="sig-line"></div><div>ผู้อนุมัติ / ผู้บริหาร</div></div>
  </div>
  <script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>
</body>
</html>`));
    win.document.close();
  }

  const arSum = agingData?.ar?.summary || {};
  const apSum = agingData?.ap?.summary || {};
  const retInfo = agingData?.retention || {};
  const costSum = costingData?.summary || {};

  const agingRows = agingSubTab === 'ar' ? agingData?.ar?.rows || [] : agingData?.ap?.rows || [];
  const agingPaged = paginateRows(agingRows, page, autoPageSize);
  const retArPaged = paginateRows(retInfo.ar_receivable || [], getSubPage('ret_ar'), subPageSize);
  const retApPaged = paginateRows(retInfo.ap_payable || [], getSubPage('ret_ap'), subPageSize);
  const costingPaged = paginateRows(costingData.data || [], page, autoPageSize);
  const salesCustomerPaged = paginateRows(salesData?.by_customer || [], getSubPage('sales_customer'), subPageSize);
  const salesMonthPaged = paginateRows(salesData?.by_month || [], getSubPage('sales_month'), subPageSize);
  const purchasingPaged = paginateRows(purchasingData?.open_orders || [], page, autoPageSize);
  const invLowPaged = paginateRows(inventoryData?.low_stock || [], getSubPage('inv_low'), subPageSize);
  const invProjPaged = paginateRows(inventoryData?.by_project || [], getSubPage('inv_proj'), subPageSize);
  const cfMonthPaged = paginateRows(cashflowData?.by_month || [], getSubPage('cf_month'), subPageSize);
  const cfLiquidityAll = [
    ...(cashflowData?.liquidity?.bank_accounts || []).map((b) => ({ ...b, _kind: 'bank' })),
    ...(cashflowData?.liquidity?.petty_cash_funds || []).map((f) => ({ ...f, _kind: 'petty' }))
  ];
  const cfLiquidityPaged = paginateRows(cfLiquidityAll, getSubPage('cf_liq'), subPageSize);

  return (
    <div className="page-fit-hd">
      <div className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600" />
            ศูนย์รายงานวิเคราะห์ธุรกิจ ERP (PPIT Sale Report Center)
          </h1>
          <p className="text-xs text-slate-500">
            รายงานลูกหนี้-เจ้าหนี้, ต้นทุนโครงการ BOQ+VO, ยอดขาย/ปิดการขาย, จัดซื้อ PO/WO, คลังสินค้า และกระแสเงินสด (พ.ศ.)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {mode === 'aging' ? (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">ณ วันที่:</span>
              <ThaiDateInput value={asOf} onChange={(e) => setAsOf(e.target.value)} className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : mode !== 'costing' ? (
            <div className="flex items-center gap-1.5">
              <ThaiDateInput value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <span className="text-slate-400">ถึง</span>
              <ThaiDateInput value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : null}

          <HeaderActionsDropdown
            label="รายงาน / ส่งออก"
            printCenter={
              mode !== 'costing' || canViewCost
                ? {
                    currentUser,
                    initial:
                      mode === 'aging'
                        ? { ar: 'AR-AGING', ap: 'AP-AGING', retention: 'RET' }[agingSubTab]
                        : { costing: 'PROJ-COST', sales: 'DASH', purchasing: 'RFQ', inventory: 'STOCK-BAL', cashflow: 'CASH-FC' }[mode],
                    from: dateFrom,
                    to: mode === 'aging' ? asOf : dateTo
                  }
                : null
            }
            items={[
              {
                id: 'refresh',
                label: 'รีเฟรช',
                icon: RefreshCw,
                onClick: loadData
              },
              {
                id: 'export_excel',
                label: 'ส่งออก Excel',
                icon: FileSpreadsheet,
                iconClassName: 'text-emerald-600',
                hidden: !canExport,
                onClick: handleExportExcel
              },
              {
                id: 'print_a4',
                label: 'พิมพ์ A4',
                icon: Printer,
                variant: 'primary',
                onClick: handlePrintA4
              }
            ]}
          />
        </div>
      </div>

      {/* 6 Report Tabs */}
      <div className="shrink-0 flex flex-wrap gap-1 bg-white p-1 rounded-2xl border border-slate-200 text-xs font-semibold">
        {REPORT_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl cursor-pointer transition ${
                mode === t.id ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      <div ref={printAreaRef} className="flex-1 flex flex-col min-h-0 gap-2.5 overflow-hidden">
        {mode === 'aging' && (
          <>
            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ลูกหนี้การค้าค้างรับ (AR)</div>
                <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums">฿{formatCurrency(arSum.total || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">AR เกินกำหนด (&gt;90 วัน)</div>
                <div className="text-lg font-bold text-rose-700 font-mono tabular-nums">฿{formatCurrency(arSum.d90_plus || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">เจ้าหนี้การค้าค้างจ่าย (AP)</div>
                <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">฿{formatCurrency(apSum.total || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">เงินประกันผลงานคงเหลือ (AR / AP)</div>
                <div className="text-sm font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                  ฿{formatCurrency(retInfo.ar_total_balance || 0)} <span className="text-slate-400">/</span>{' '}
                  <span className="text-rose-700">฿{formatCurrency(retInfo.ap_total_balance || 0)}</span>
                </div>
              </div>
            </div>

            <div className="card-fit-hd">
              <div className="shrink-0 px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAgingSubTab('ar')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${agingSubTab === 'ar' ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}
                  >
                    อายุลูกหนี้ (AR Aging — {(agingData?.ar?.rows || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgingSubTab('ap')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${agingSubTab === 'ap' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}
                  >
                    อายุเจ้าหนี้ (AP Aging — {(agingData?.ap?.rows || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgingSubTab('retention')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${agingSubTab === 'retention' ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}
                  >
                    ทะเบียนเงินประกันผลงาน (Retention)
                  </button>
                </div>
              </div>

              <div ref={tableRef} className={`table-fit-hd ${agingSubTab === 'retention' ? 'overflow-y-auto!' : ''}`}>
                {loading ? (
                  <div className="py-12 text-center text-xs text-slate-400">กำลังคำนวณรายงาน...</div>
                ) : agingSubTab === 'retention' ? (
                  <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs items-start">
                    <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                      <div className="px-3.5 py-2 bg-emerald-50/80 border-b border-slate-200 font-bold text-emerald-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" /> เงินประกันผลงานรอรับคืน (AR Retention)
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 px-3">โครงการ / ลูกค้า</th>
                              <th className="py-2 px-3 text-right">ถูกหักสะสม</th>
                              <th className="py-2 px-3 text-right">รับคืนแล้ว</th>
                              <th className="py-2 px-3 text-right">คงเหลือรอรับ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {retArPaged.total === 0 ? (
                              <tr><td colSpan={4} className="py-8 text-center text-slate-400">ยังไม่มีรายการเงินประกันผลงาน</td></tr>
                            ) : (
                              retArPaged.rows.map((r) => (
                                <tr key={r.project_id}>
                                  <td className="py-2 px-3">
                                    <div className="font-semibold text-slate-900">{r.project_code} — {r.project_name}</div>
                                    <div className="text-[10px] text-slate-500">{r.customer_name}</div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(r.withheld)}</td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">฿{formatCurrency(r.released)}</td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-700">฿{formatCurrency(r.balance)}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar
                        totalItems={retArPaged.total}
                        currentPage={retArPaged.page}
                        pageSize={subPageSize}
                        onPageChange={(p) => setSubPage('ret_ar', p)}
                        onPageSizeChange={setSubPageSize}
                        compact
                      />
                    </div>

                    <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                      <div className="px-3.5 py-2 bg-amber-50/80 border-b border-slate-200 font-bold text-amber-900 flex items-center gap-1.5">
                        <FileSignature className="w-4 h-4" /> เงินประกันผลงานผู้รับเหมาช่วง (AP Retention)
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 px-3">เลขที่บิล / ผู้รับเหมา</th>
                              <th className="py-2 px-3 text-right">อัตรา %</th>
                              <th className="py-2 px-3 text-right">ยอดประกันผลงาน</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {retApPaged.total === 0 ? (
                              <tr><td colSpan={3} className="py-8 text-center text-slate-400">ยังไม่มีรายการหักประกันผลงานผู้รับเหมาช่วง</td></tr>
                            ) : (
                              retApPaged.rows.map((r) => (
                                <tr key={r.id}>
                                  <td className="py-2 px-3">
                                    <div className="font-mono font-bold text-slate-900">{r.doc_number}</div>
                                    <div className="text-[10px] text-slate-500">{r.vendor_name}</div>
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">{r.retention_rate || 0}%</td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">฿{formatCurrency(r.retention_amount)}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar
                        totalItems={retApPaged.total}
                        currentPage={retApPaged.page}
                        pageSize={subPageSize}
                        onPageChange={(p) => setSubPage('ret_ap', p)}
                        onPageSizeChange={setSubPageSize}
                        compact
                      />
                    </div>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2 px-3">เลขที่เอกสาร / ครบกำหนด</th>
                        <th className="py-2 px-3">{agingSubTab === 'ar' ? 'ลูกค้า / สัญญา' : 'ผู้ขาย / สัญญา'}</th>
                        <th className="py-2 px-3 text-right">ยังไม่ครบกำหนด</th>
                        <th className="py-2 px-3 text-right">1-30 วัน</th>
                        <th className="py-2 px-3 text-right">31-60 วัน</th>
                        <th className="py-2 px-3 text-right">61-90 วัน</th>
                        <th className="py-2 px-3 text-right">&gt; 90 วัน</th>
                        <th className="py-2 px-3 text-right">รวมค้าง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {agingPaged.total === 0 ? (
                        <tr><td colSpan={8} className="py-10 text-center text-slate-400">ไม่มีรายการค้างชำระ</td></tr>
                      ) : (
                        agingPaged.rows.map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3">
                              <div className="font-mono font-bold text-slate-900">{r.doc_number}</div>
                              <div className="text-[10px] text-slate-400">
                                ครบกำหนด {formatThaiDate(r.due_date || r.doc_date)} {r.days_overdue > 0 ? `(เกิน ${r.days_overdue} วัน)` : ''}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-800">{agingSubTab === 'ar' ? r.customer_name : r.vendor_name}</div>
                              {r.contract_no && <div className="text-[10px] text-indigo-700 font-mono">{r.contract_no}</div>}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{r.current > 0 ? `฿${formatCurrency(r.current)}` : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">{r.d1_30 > 0 ? `฿${formatCurrency(r.d1_30)}` : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-orange-700">{r.d31_60 > 0 ? `฿${formatCurrency(r.d31_60)}` : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600">{r.d61_90 > 0 ? `฿${formatCurrency(r.d61_90)}` : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">{r.d90_plus > 0 ? `฿${formatCurrency(r.d90_plus)}` : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900">฿{formatCurrency(r.balance_due)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
              {agingSubTab !== 'retention' && !loading && (
                <PaginationBar
                  totalItems={agingPaged.total}
                  currentPage={agingPaged.page}
                  pageSize={autoPageSize}
                  onPageChange={setPage}
                  autoFit
                  compact
                />
              )}
            </div>
          </>
        )}

        {mode === 'costing' && (
          <>
            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">มูลค่าสัญญา + VO</div>
                <div className="text-lg font-bold text-slate-900 font-mono tabular-nums">฿{formatCurrency(costSum.contract_value || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">งบประมาณ (BOQ+VO)</div>
                <div className="text-lg font-bold text-indigo-700 font-mono tabular-nums">
                  {canViewCost ? `฿${formatCurrency(costSum.total_budget || 0)}` : 'จำกัดสิทธิ์'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ยอดผูกพัน PO/WO</div>
                <div className="text-lg font-bold text-amber-700 font-mono tabular-nums">฿{formatCurrency(costSum.committed_po || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ต้นทุนจริงรวม</div>
                <div className="text-lg font-bold text-rose-700 font-mono tabular-nums">
                  {canViewCost ? `฿${formatCurrency(costSum.total_actual_cost || 0)}` : 'จำกัดสิทธิ์'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">กำไรขั้นต้น (จากบิลขาย)</div>
                <div className={`text-lg font-bold font-mono tabular-nums ${(costSum.gross_profit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {canViewCost ? `฿${formatCurrency(costSum.gross_profit || 0)}` : 'จำกัดสิทธิ์'}
                </div>
              </div>
            </div>

            <div className="card-fit-hd">
              <div ref={tableRef} className="table-fit-hd">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 px-3.5">โครงการ / ลูกค้า</th>
                      {canViewCost && <th className="py-2 px-3 text-right">งบ BOQ+VO</th>}
                      <th className="py-2 px-3 text-right">ผูกพัน PO/WO</th>
                      {canViewCost && <th className="py-2 px-3 text-right">ต้นทุนจริง (บิล+คลัง+สด)</th>}
                      {canViewCost && <th className="py-2 px-3 text-right">ส่วนต่างงบ</th>}
                      <th className="py-2 px-3 text-right">รายได้ที่วางบิล</th>
                      {canViewCost && <th className="py-2 px-3 text-right">กำไร / Margin</th>}
                      {canUseProjectAi && <th className="py-2 px-3 text-center">AI</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan={8} className="py-10 text-center text-slate-400">กำลังคำนวณต้นทุนโครงการ...</td></tr>
                    ) : costingPaged.total === 0 ? (
                      <tr><td colSpan={8} className="py-10 text-center text-slate-400">ยังไม่มีแฟ้มโครงการ</td></tr>
                    ) : (
                      costingPaged.rows.map((r) => (
                        <tr key={r.project_id} className="hover:bg-indigo-50/30">
                          <td className="py-2 px-3.5">
                            <div className="font-bold text-slate-900">
                              <span className="font-mono text-indigo-700">{r.project_code}</span> — {r.project_name}
                            </div>
                            <div className="text-[10px] text-slate-500">{r.customer_name} {r.contract_no ? `• สัญญา ${r.contract_no}` : ''}</div>
                          </td>
                          {canViewCost && (
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              <div className="font-semibold">฿{formatCurrency(r.total_budget || 0)}</div>
                              {Number(r.vo_budget) > 0 && <div className="text-[10px] text-indigo-600">VO +฿{formatCurrency(r.vo_budget)}</div>}
                            </td>
                          )}
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">฿{formatCurrency(r.committed_po)}</td>
                          {canViewCost && (
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              <div className="font-semibold text-rose-700">฿{formatCurrency(r.total_actual_cost || 0)}</div>
                              <div className="text-[10px] text-slate-400">ซื้อ ฿{formatCurrency(r.actual_purchase || 0)} / เบิก ฿{formatCurrency(r.actual_stock_issue || 0)}</div>
                            </td>
                          )}
                          {canViewCost && (
                            <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${(r.budget_variance || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {(r.budget_variance || 0) >= 0 ? '+' : ''}฿{formatCurrency(r.budget_variance || 0)}
                            </td>
                          )}
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">฿{formatCurrency(r.billed_revenue)}</td>
                          {canViewCost && (
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              <div className={`font-bold ${(r.gross_profit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>฿{formatCurrency(r.gross_profit || 0)}</div>
                              <div className="text-[10px] text-slate-500">{r.margin_percent}%</div>
                            </td>
                          )}
                          {canUseProjectAi && (
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleProjectAiReview(r)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                              >
                                <Sparkles className="h-3 w-3" />
                                ตรวจทาน
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {!loading && (
                <PaginationBar
                  totalItems={costingPaged.total}
                  currentPage={costingPaged.page}
                  pageSize={autoPageSize}
                  onPageChange={setPage}
                  autoFit
                  compact
                />
              )}
            </div>
            {aiProject && (
              <div className="fixed inset-0 z-[80] flex items-start justify-center pt-3 sm:pt-6 overflow-y-auto bg-slate-950/30 p-4" onMouseDown={(event) => {
                if (event.target === event.currentTarget) setAiProject(null);
              }}>
                <div className="max-h-[82vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
                  <div className="sticky top-0 flex items-start justify-between border-b border-slate-200 bg-white px-5 py-4">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                        ผู้ช่วยตรวจทานโครงการ (Local AI)
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        <span className="font-mono font-bold text-indigo-700">{aiProject.project_code}</span> — {aiProject.project_name}
                      </div>
                    </div>
                    <button type="button" onClick={() => setAiProject(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-4 px-5 py-4">
                    {aiLoading ? (
                      <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-8 text-center text-xs font-semibold text-indigo-700">
                        กำลังวิเคราะห์โครงการและรวบรวมหลักฐานจากฐานข้อมูล...
                      </div>
                    ) : aiError ? (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                        {aiError}
                      </div>
                    ) : aiReview?.analysis ? (
                      <>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                          <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">สรุปสถานะโครงการ</div>
                          <div className="text-sm font-semibold text-slate-900">{aiReview.analysis.summary}</div>
                        </div>

                        <div className="space-y-2">
                          {(aiReview.analysis.risks || []).map((risk, index) => (
                            <div key={`${risk.source_key}-${index}`} className={`rounded-xl border px-4 py-3 ${
                              risk.level === 'high' ? 'border-rose-200 bg-rose-50' :
                              risk.level === 'medium' ? 'border-amber-200 bg-amber-50' :
                              'border-slate-200 bg-white'
                            }`}>
                              <div className="text-xs font-bold text-slate-900">{risk.title}</div>
                              <div className="mt-1 text-xs leading-relaxed text-slate-600">{risk.detail}</div>
                              <div className="mt-2 font-mono text-[10px] text-slate-400">หลักฐาน: {risk.source_key}</div>
                            </div>
                          ))}
                        </div>

                        {aiReview.analysis.questions?.length > 0 && (
                          <div>
                            <div className="mb-2 text-xs font-bold text-slate-800">คำถามที่ควรยืนยัน</div>
                            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
                              {aiReview.analysis.questions.map((item, index) => <li key={index}>{item}</li>)}
                            </ul>
                          </div>
                        )}

                        {aiReview.analysis.next_steps?.length > 0 && (
                          <div>
                            <div className="mb-2 text-xs font-bold text-slate-800">ขั้นตอนแนะนำ (ยังไม่ดำเนินการอัตโนมัติ)</div>
                            <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-600">
                              {aiReview.analysis.next_steps.map((item, index) => <li key={index}>{item}</li>)}
                            </ol>
                          </div>
                        )}

                        <div className="border-t border-slate-100 pt-3 text-[10px] text-slate-400">
                          Model: {aiReview.model} • ผู้ใช้ควรตรวจเอกสารต้นฉบับก่อนดำเนินการ
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {mode === 'sales' && (
          <>
            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ใบเสนอราคา (QT)</div>
                <div className="text-lg font-bold text-slate-900 font-mono">{salesData?.funnel?.qt_count || 0} ใบ (฿{formatCurrency(salesData?.funnel?.qt_amount || 0)})</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ใบสั่งขาย / สัญญา (SO)</div>
                <div className="text-lg font-bold text-indigo-700 font-mono">{salesData?.funnel?.so_count || 0} ใบ ({salesData?.funnel?.qt_to_so_rate || 0}%)</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ออกบิลขาย (IV/BL/TX)</div>
                <div className="text-lg font-bold text-amber-700 font-mono">฿{formatCurrency(salesData?.funnel?.invoice_amount || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">รับเงินแล้ว (RC / อัตราปิดการขาย)</div>
                <div className="text-lg font-bold text-emerald-700 font-mono">฿{formatCurrency(salesData?.funnel?.rc_amount || 0)} ({salesData?.funnel?.qt_to_paid_rate || 0}%)</div>
              </div>
            </div>

            <div className="card-fit-hd p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-y-auto text-xs items-start">
              <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">ยอดขายแยกตามลูกค้า</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr><th className="py-2 px-3">ลูกค้า</th><th className="py-2 px-3 text-center">บิล</th><th className="py-2 px-3 text-right">ยอดขายสุทธิ</th><th className="py-2 px-3 text-right">คงค้าง</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {salesCustomerPaged.total === 0 ? (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">ยังไม่มีข้อมูลยอดขาย</td></tr>
                      ) : (
                        salesCustomerPaged.rows.map((c, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-semibold text-slate-900">{c.customer_name}</td>
                            <td className="py-2 px-3 text-center font-mono">{c.doc_count}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">฿{formatCurrency(c.net_sales)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-600">฿{formatCurrency(c.balance_due)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={salesCustomerPaged.total}
                  currentPage={salesCustomerPaged.page}
                  pageSize={subPageSize}
                  onPageChange={(p) => setSubPage('sales_customer', p)}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">ยอดขายรายเดือน (พ.ศ.)</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr><th className="py-2 px-3">เดือน (ค.ศ./พ.ศ.)</th><th className="py-2 px-3 text-center">จำนวนบิล</th><th className="py-2 px-3 text-right">ก่อน VAT</th><th className="py-2 px-3 text-right">รวมทั้งสิ้น</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {salesMonthPaged.total === 0 ? (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">ยังไม่มีข้อมูลรายเดือน</td></tr>
                      ) : (
                        salesMonthPaged.rows.map((m) => (
                          <tr key={m.month}>
                            <td className="py-2 px-3 font-mono font-semibold">{formatThaiDate(`${m.month}-01`).slice(3)}</td>
                            <td className="py-2 px-3 text-center font-mono">{m.doc_count}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">฿{formatCurrency(m.price_before_vat)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-700">฿{formatCurrency(m.grand_total)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={salesMonthPaged.total}
                  currentPage={salesMonthPaged.page}
                  pageSize={subPageSize}
                  onPageChange={(p) => setSubPage('sales_month', p)}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>
            </div>
          </>
        )}

        {mode === 'purchasing' && (
          <>
            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">PR ค้างออก PO/WO</div>
                <div className="text-lg font-bold text-slate-900 font-mono">{purchasingData?.summary?.open_pr_count || 0} ฉบับ</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">PO / WO ค้างรับเข้า</div>
                <div className="text-lg font-bold text-amber-700 font-mono">{purchasingData?.summary?.open_po_wo_count || 0} ฉบับ (฿{formatCurrency(purchasingData?.summary?.open_po_wo_amount || 0)})</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">ยอดบิลซื้อ & ค่าใช้จ่ายรวม</div>
                <div className="text-lg font-bold text-indigo-700 font-mono">฿{formatCurrency(purchasingData?.summary?.total_exp_amount || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">เจ้าหนี้ค้างจ่าย (AP)</div>
                <div className="text-lg font-bold text-rose-700 font-mono">฿{formatCurrency(purchasingData?.summary?.ap_balance || 0)}</div>
              </div>
            </div>

            <div className="card-fit-hd">
              <div ref={tableRef} className="table-fit-hd">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 px-3.5">เลขที่ / วันที่</th>
                      <th className="py-2 px-3">ผู้ขาย / ผู้รับเหมาช่วง</th>
                      <th className="py-2 px-3">โครงการ</th>
                      <th className="py-2 px-3 text-center">รับแล้ว / สั่ง</th>
                      <th className="py-2 px-3 text-center">สถานะ</th>
                      <th className="py-2 px-3.5 text-right">มูลค่ารวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchasingPaged.total === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-400">ไม่มีใบขอซื้อหรือใบสั่งซื้อค้างดำเนินการ</td></tr>
                    ) : (
                      purchasingPaged.rows.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3.5"><div className="font-mono font-bold">{o.doc_number}</div><div className="text-[10px] text-slate-400">{formatThaiDate(o.doc_date)}</div></td>
                          <td className="py-2 px-3 font-semibold text-slate-900">{o.vendor_name}</td>
                          <td className="py-2 px-3 font-mono text-indigo-700">{o.project_code || '—'}</td>
                          <td className="py-2 px-3 text-center font-mono">{o.received_qty} / {o.ordered_qty}</td>
                          <td className="py-2 px-3 text-center"><span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800">{o.status}</span></td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums font-bold">฿{formatCurrency(o.grand_total)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {!loading && (
                <PaginationBar
                  totalItems={purchasingPaged.total}
                  currentPage={purchasingPaged.page}
                  pageSize={autoPageSize}
                  onPageChange={setPage}
                  autoFit
                  compact
                />
              )}
            </div>
          </>
        )}

        {mode === 'inventory' && (
          <>
            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">รายการสินค้าในคลัง</div>
                <div className="text-lg font-bold text-slate-900 font-mono">{inventoryData?.summary?.total_skus || 0} รายการ</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">สินค้าต่ำกว่าจุดสั่งซื้อ (Low Stock)</div>
                <div className="text-lg font-bold text-rose-700 font-mono">{inventoryData?.summary?.low_stock_count || 0} รายการ</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">มูลค่าสินค้าคงเหลือรวม</div>
                <div className="text-lg font-bold text-emerald-700 font-mono">
                  {canViewCost ? `฿${formatCurrency(inventoryData?.summary?.total_stock_value || 0)}` : 'จำกัดสิทธิ์'}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">มูลค่าเบิกวัสดุเข้าโครงการ</div>
                <div className="text-lg font-bold text-indigo-700 font-mono">
                  {canViewCost ? `฿${formatCurrency(inventoryData?.summary?.total_issued_cost || 0)}` : 'จำกัดสิทธิ์'}
                </div>
              </div>
            </div>

            <div className="card-fit-hd p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-y-auto text-xs items-start">
              <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-rose-50/70 border-b border-slate-200 font-bold text-rose-900">สินค้าถึงจุดสั่งซื้อ (Reorder Point)</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr><th className="py-2 px-3">SKU / สินค้า</th><th className="py-2 px-3 text-right">คงเหลือ</th><th className="py-2 px-3 text-right">ขั้นต่ำ</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invLowPaged.total === 0 ? (
                        <tr><td colSpan={3} className="py-8 text-center text-slate-400">สต๊อคทุกรายการอยู่ในเกณฑ์ปกติ</td></tr>
                      ) : (
                        invLowPaged.rows.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3"><span className="font-mono text-indigo-700 mr-1.5">{p.sku}</span><span className="font-semibold">{p.name}</span></td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">{p.stock_qty} {p.unit}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">{p.min_stock_qty} {p.unit}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={invLowPaged.total}
                  currentPage={invLowPaged.page}
                  pageSize={subPageSize}
                  onPageChange={(p) => setSubPage('inv_low', p)}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">สรุปเบิกใช้วัสดุแยกตามโครงการ (ISS)</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr><th className="py-2 px-3">โครงการ</th><th className="py-2 px-3 text-right">ใบเบิก</th><th className="py-2 px-3 text-right">จำนวน</th>{canViewCost && <th className="py-2 px-3 text-right">ต้นทุนรวม</th>}</tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invProjPaged.total === 0 ? (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">ยังไม่มีรายการเบิกวัสดุ</td></tr>
                      ) : (
                        invProjPaged.rows.map((r, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-semibold text-slate-900">{r.project_code} — {r.project_name}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{r.issue_count}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">{r.total_qty}</td>
                            {canViewCost && <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-rose-700">฿{formatCurrency(r.total_cost || 0)}</td>}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={invProjPaged.total}
                  currentPage={invProjPaged.page}
                  pageSize={subPageSize}
                  onPageChange={(p) => setSubPage('inv_proj', p)}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>
            </div>
          </>
        )}

        {mode === 'cashflow' && (
          <>
            <div className="shrink-0 grid grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">กระแสเงินรับเข้า</div>
                <div className="text-lg font-bold text-emerald-700 font-mono">฿{formatCurrency(cashflowData?.summary?.total_inflow || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">กระแสเงินจ่ายออก</div>
                <div className="text-lg font-bold text-rose-700 font-mono">฿{formatCurrency(cashflowData?.summary?.total_outflow || 0)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">กระแสเงินสดสุทธิ</div>
                <div className={`text-lg font-bold font-mono ${(cashflowData?.summary?.net_cashflow || 0) >= 0 ? 'text-indigo-700' : 'text-rose-700'}`}>
                  ฿{formatCurrency(cashflowData?.summary?.net_cashflow || 0)}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">เงินฝากธนาคาร + สดย่อย</div>
                <div className="text-lg font-bold text-slate-900 font-mono">
                  ฿{formatCurrency((cashflowData?.summary?.bank_balance_total || 0) + (cashflowData?.summary?.petty_cash_total || 0))}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2 shadow-2xs">
                <div className="text-[11px] text-slate-500">เงินทดรองหน้างานค้างเคลียร์</div>
                <div className="text-lg font-bold text-amber-700 font-mono">฿{formatCurrency(cashflowData?.summary?.open_advance_total || 0)}</div>
              </div>
            </div>

            <div className="card-fit-hd p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-y-auto text-xs items-start">
              <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">กระแสเงินสดรับ-จ่าย รายเดือน</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr><th className="py-2 px-3">เดือน</th><th className="py-2 px-3 text-right">รับเข้า (+)</th><th className="py-2 px-3 text-right">จ่ายออก (-)</th><th className="py-2 px-3 text-right">สุทธิ</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cfMonthPaged.total === 0 ? (
                        <tr><td colSpan={4} className="py-8 text-center text-slate-400">ยังไม่มีรายการรับ-จ่ายเงิน</td></tr>
                      ) : (
                        cfMonthPaged.rows.map((m) => (
                          <tr key={m.month}>
                            <td className="py-2 px-3 font-mono font-semibold">{formatThaiDate(`${m.month}-01`).slice(3)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">฿{formatCurrency(m.inflow)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-700">฿{formatCurrency(m.outflow)}</td>
                            <td className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${m.net >= 0 ? 'text-indigo-700' : 'text-rose-700'}`}>฿{formatCurrency(m.net)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={cfMonthPaged.total}
                  currentPage={cfMonthPaged.page}
                  pageSize={subPageSize}
                  onPageChange={(p) => setSubPage('cf_month', p)}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">ยอดคงเหลือสภาพคล่อง (ธนาคาร & เงินสดย่อย)</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                      <tr><th className="py-2 px-3">บัญชี / วงเงิน</th><th className="py-2 px-3">เลขบัญชี / รหัส</th><th className="py-2 px-3 text-right">คงเหลือ</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cfLiquidityPaged.total === 0 ? (
                        <tr><td colSpan={3} className="py-8 text-center text-slate-400">ยังไม่มีบัญชีธนาคารหรือวงเงินสดย่อย</td></tr>
                      ) : (
                        cfLiquidityPaged.rows.map((item) =>
                          item._kind === 'bank' ? (
                            <tr key={`ba-${item.id}`}>
                              <td className="py-2 px-3 font-semibold">{item.bank_name} — {item.account_name}</td>
                              <td className="py-2 px-3 font-mono text-slate-500">{item.account_no}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-700">฿{formatCurrency(item.computed_balance)}</td>
                            </tr>
                          ) : (
                            <tr key={`pf-${item.id}`}>
                              <td className="py-2 px-3 font-semibold text-emerald-800">[สดย่อย] {item.fund_name}</td>
                              <td className="py-2 px-3 font-mono text-slate-500">{item.fund_code}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">฿{formatCurrency(item.current_balance)}</td>
                            </tr>
                          )
                        )
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={cfLiquidityPaged.total}
                  currentPage={cfLiquidityPaged.page}
                  pageSize={subPageSize}
                  onPageChange={(p) => setSubPage('cf_liq', p)}
                  onPageSizeChange={setSubPageSize}
                  compact
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
