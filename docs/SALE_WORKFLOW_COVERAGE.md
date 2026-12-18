# PPIT Sale · รายการเมนูและผลเรียก API วันที่ 18 ธันวาคม 2569

[อ่านผลตรวจและวิธีทดสอบ](SALE_WORKFLOW_AUDIT.md) · โค้ด 9db1b19 · ระบบ 20261215-r29

## เส้นทางเมนู 11 กลุ่ม 54 รายการ

เทียบคำประกาศเมนูกับส่วนแสดงผลใน App.jsx ก่อนกรองสิทธิ์และการตั้งค่าซ่อนเมนู ตรวจจากโค้ด ยังไม่ได้กดทุกปุ่มบนเบราว์เซอร์

| กลุ่ม | เมนู | รหัส | หน้าและแท็บที่ส่งให้หน้า | เมนู · ส่วนแสดงผล |
|---|---|---|---|---|
| 1. ภาพรวม & รายงาน | ภาพรวมธุรกิจ (Dashboard) | sale_dashboard | SaleDashboardPage | [L949](../client/src/App.jsx#L949) · [L2035](../client/src/App.jsx#L2035) |
| 1. ภาพรวม & รายงาน | รายงานลูกหนี้ & เจ้าหนี้ (Aging) | sale_ar_ap_report | ErpReportsPage / aging | [L950](../client/src/App.jsx#L950) · [L2038](../client/src/App.jsx#L2038) |
| 1. ภาพรวม & รายงาน | กำไรขาดทุนรายสัญญา | sale_project_costing | ErpReportsPage / costing | [L951](../client/src/App.jsx#L951) · [L2041](../client/src/App.jsx#L2041) |
| 1. ภาพรวม & รายงาน | แผน MILESTONE & RETENTION | sale_retention_schedule | ErpReportsPage / retention | [L952](../client/src/App.jsx#L952) · [L2044](../client/src/App.jsx#L2044) |
| 1. ภาพรวม & รายงาน | อนุมัติเอกสาร (Approvals) | approvals | ApprovalsPage | [L953](../client/src/App.jsx#L953) · [L1954](../client/src/App.jsx#L1954) |
| 2. ขายหน้าร้าน (POS) | ขายสดหน้าร้าน (Quick POS) | sale_quick_pos | QuickPosPage | [L961](../client/src/App.jsx#L961) · [L2057](../client/src/App.jsx#L2057) |
| 3. งานขาย & โครงการ [AR] | ใบเสนอราคา & BOQ (QT) | sale_quotations | SaleDocumentsPage / quotations | [L969](../client/src/App.jsx#L969) · [L2047](../client/src/App.jsx#L2047) |
| 3. งานขาย & โครงการ [AR] | สัญญาจ้าง / ใบสั่งขาย (SO) | sale_orders | SaleOrdersPage | [L970](../client/src/App.jsx#L970) · [L2069](../client/src/App.jsx#L2069) |
| 3. งานขาย & โครงการ [AR] | ใบส่งของ / ส่งมอบงาน (DO) | sale_deliveries | InventoryPage | [L971](../client/src/App.jsx#L971) · [L2072](../client/src/App.jsx#L2072) |
| 3. งานขาย & โครงการ [AR] | ใบแจ้งหนี้ (IV) | sale_iv | SaleDocumentsPage / iv | [L972](../client/src/App.jsx#L972) · [L2075](../client/src/App.jsx#L2075) |
| 3. งานขาย & โครงการ [AR] | ใบวางบิล (BL) | sale_billing | SaleDocumentsPage / bl | [L973](../client/src/App.jsx#L973) · [L2085](../client/src/App.jsx#L2085) |
| 3. งานขาย & โครงการ [AR] | ใบกำกับภาษี (TX) | sale_invoices | SaleDocumentsPage / tx | [L974](../client/src/App.jsx#L974) · [L2095](../client/src/App.jsx#L2095) |
| 3. งานขาย & โครงการ [AR] | ใบเสร็จรับเงิน (RC) | sale_receipts | SaleDocumentsPage / rc | [L975](../client/src/App.jsx#L975) · [L2105](../client/src/App.jsx#L2105) |
| 3. งานขาย & โครงการ [AR] | ใบลดหนี้ (CN) | sale_cn | SaleDocumentsPage / cn | [L976](../client/src/App.jsx#L976) · [L2115](../client/src/App.jsx#L2115) |
| 3. งานขาย & โครงการ [AR] | ใบเพิ่มหนี้ (DN) | sale_dn | SaleDocumentsPage / dn | [L977](../client/src/App.jsx#L977) · [L2125](../client/src/App.jsx#L2125) |
| 4. จัดซื้อ & จ้างเหมา [PO] | ใบขอซื้อ / ขอจ้าง (PR) | sale_pr | PurchasePage / PR | [L985](../client/src/App.jsx#L985) · [L2145](../client/src/App.jsx#L2145) |
| 4. จัดซื้อ & จ้างเหมา [PO] | ใบสั่งซื้อ (PO) | sale_po | PurchasePage / PO | [L986](../client/src/App.jsx#L986) · [L2148](../client/src/App.jsx#L2148) |
| 4. จัดซื้อ & จ้างเหมา [PO] | ใบสั่งจ้างเหมา (WO) | sale_wo | PurchasePage / WO | [L987](../client/src/App.jsx#L987) · [L2151](../client/src/App.jsx#L2151) |
| 5. คลังสินค้า & สต็อก | รับเข้า / ตรวจรับงาน (GR) | sale_gr | InventoryPage / receipts | [L995](../client/src/App.jsx#L995) · [L2154](../client/src/App.jsx#L2154) |
| 5. คลังสินค้า & สต็อก | คลังสินค้า & สต็อกคงเหลือ | sale_inventory | InventoryPage / stock | [L996](../client/src/App.jsx#L996) · [L2157](../client/src/App.jsx#L2157) |
| 5. คลังสินค้า & สต็อก | โอนย้ายคลัง & สต็อกสาขา | sale_warehouses | BranchWarehousePage / warehouses | [L997](../client/src/App.jsx#L997) · [L2060](../client/src/App.jsx#L2060) |
| 5. คลังสินค้า & สต็อก | เบิกวัสดุ / โอนเข้าโครงการ (ISS) | sale_iss | InventoryPage / issues | [L998](../client/src/App.jsx#L998) · [L2160](../client/src/App.jsx#L2160) |
| 6. ค่าใช้จ่าย & การเงิน [AP] | บิลซื้อ / ค่าใช้จ่าย (EXP) | sale_purchases | PurchasePage / EXP | [L1006](../client/src/App.jsx#L1006) · [L2163](../client/src/App.jsx#L2163) |
| 6. ค่าใช้จ่าย & การเงิน [AP] | ใบสำคัญจ่าย (PV) | sale_pv | PurchasePage / PV | [L1007](../client/src/App.jsx#L1007) · [L2166](../client/src/App.jsx#L2166) |
| 6. ค่าใช้จ่าย & การเงิน [AP] | บัญชีธนาคาร & กระทบยอด | sale_finance | FinanceAdvancedPage / bank | [L1008](../client/src/App.jsx#L1008) · [L2172](../client/src/App.jsx#L2172) |
| 6. ค่าใช้จ่าย & การเงิน [AP] | เงินสดย่อย (Petty Cash) | sale_petty_cash | FinanceAdvancedPage / petty_cash | [L1009](../client/src/App.jsx#L1009) · [L2175](../client/src/App.jsx#L2175) |
| 6. ค่าใช้จ่าย & การเงิน [AP] | เงินทดรองจ่าย (Cash Advance) | sale_cash_advance | FinanceAdvancedPage / cash_advance | [L1010](../client/src/App.jsx#L1010) · [L2178](../client/src/App.jsx#L2178) |
| 7. บัญชี & งบการเงิน [GL] | ผังบัญชี (Chart of Accounts) | sale_coa | AccountingPage / coa | [L1018](../client/src/App.jsx#L1018) · [L2190](../client/src/App.jsx#L2190) |
| 7. บัญชี & งบการเงิน [GL] | ตั้งยอดยกมาต้นปี | sale_opening_balances | OpeningBalancesPage | [L1019](../client/src/App.jsx#L1019) · [L2063](../client/src/App.jsx#L2063) |
| 7. บัญชี & งบการเงิน [GL] | สมุดรายวัน (Journals) | sale_accounting | AccountingPage / journals | [L1020](../client/src/App.jsx#L1020) · [L2193](../client/src/App.jsx#L2193) |
| 7. บัญชี & งบการเงิน [GL] | บัญชีแยกประเภท (GL) | sale_gl | AccountingPage / gl | [L1021](../client/src/App.jsx#L1021) · [L2196](../client/src/App.jsx#L2196) |
| 7. บัญชี & งบการเงิน [GL] | ทะเบียนสินทรัพย์ถาวร & ค่าเสื่อม | sale_assets | FinanceAdvancedPage / assets | [L1022](../client/src/App.jsx#L1022) · [L2181](../client/src/App.jsx#L2181) |
| 7. บัญชี & งบการเงิน [GL] | งบทดลอง (Trial Balance) | sale_tb | AccountingPage / tb | [L1023](../client/src/App.jsx#L1023) · [L2199](../client/src/App.jsx#L2199) |
| 7. บัญชี & งบการเงิน [GL] | งบการเงิน (P&L / BS) | sale_statements | AccountingPage / statements | [L1024](../client/src/App.jsx#L1024) · [L2202](../client/src/App.jsx#L2202) |
| 8. ภาษี & ยื่นสรรพากร [Tax] | ภาษีมูลค่าเพิ่ม (ภ.พ.30) | sale_tax | TaxReportsPage / pp30 | [L1032](../client/src/App.jsx#L1032) · [L2184](../client/src/App.jsx#L2184) |
| 8. ภาษี & ยื่นสรรพากร [Tax] | หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ) | sale_wht50 | TaxReportsPage / wht | [L1033](../client/src/App.jsx#L1033) · [L2169](../client/src/App.jsx#L2169) |
| 8. ภาษี & ยื่นสรรพากร [Tax] | หัก ณ ที่จ่าย & ยื่นสรรพากร (RD) | sale_tax_rd | TaxReportsPage / wht | [L1034](../client/src/App.jsx#L1034) · [L2187](../client/src/App.jsx#L2187) |
| 9. ข้อมูลหลัก PPIT Sale | ฐานข้อมูลคู่ค้าและลูกค้า | partners | PartnersPage | [L1042](../client/src/App.jsx#L1042) · [L2015](../client/src/App.jsx#L2015) |
| 9. ข้อมูลหลัก PPIT Sale | สินค้า บริการ และชุด BOQ | products | ProductsPage | [L1043](../client/src/App.jsx#L1043) · [L2032](../client/src/App.jsx#L2032) |
| 9. ข้อมูลหลัก PPIT Sale | พนักงานและผู้มีอำนาจลงนาม | employees | EmployeesPage | [L1044](../client/src/App.jsx#L1044) · [L2029](../client/src/App.jsx#L2029) |
| 9. ข้อมูลหลัก PPIT Sale | สาขา & คลังสินค้า | sale_branches | BranchWarehousePage / branches | [L1045](../client/src/App.jsx#L1045) · [L2066](../client/src/App.jsx#L2066) |
| 10. การตั้งค่าระบบ PPIT Sale | ศูนย์แบบพิมพ์และฟอร์มเอกสาร | sale_print_center | DocumentCenterPage | [L1053](../client/src/App.jsx#L1053) · [L2224](../client/src/App.jsx#L2224) |
| 10. การตั้งค่าระบบ PPIT Sale | ข้อมูลบริษัทที่ใช้งานระบบ | sale_settings_company | UsersSettingsPage / company | [L1054](../client/src/App.jsx#L1054) · [L2236](../client/src/App.jsx#L2236) |
| 10. การตั้งค่าระบบ PPIT Sale | แบบพิมพ์เอกสาร Sale | sale_settings_templates | UsersSettingsPage / templates | [L1055](../client/src/App.jsx#L1055) · [L2245](../client/src/App.jsx#L2245) |
| 10. การตั้งค่าระบบ PPIT Sale | เลขรันเอกสาร Sale | sale_settings_sequences | UsersSettingsPage / sequences | [L1056](../client/src/App.jsx#L1056) · [L2254](../client/src/App.jsx#L2254) |
| 10. การตั้งค่าระบบ PPIT Sale | บัญชีรับเงิน & เงื่อนไขขาย | sale_settings_bank | UsersSettingsPage / sale_bank | [L1057](../client/src/App.jsx#L1057) · [L2263](../client/src/App.jsx#L2263) |
| 10. การตั้งค่าระบบ PPIT Sale | ตั้งค่า Local AI (DGX) | sale_settings_ai | UsersSettingsPage / ai | [L1058](../client/src/App.jsx#L1058) · [L2272](../client/src/App.jsx#L2272) |
| 10. การตั้งค่าระบบ PPIT Sale | เปิด-ปิดหัวข้อเมนู Sale | sale_settings_menus | UsersSettingsPage / menus | [L1059](../client/src/App.jsx#L1059) · [L2281](../client/src/App.jsx#L2281) |
| 10. การตั้งค่าระบบ PPIT Sale | นำเข้าข้อมูลจาก FlowAccount | sale_flowaccount_import | FlowAccountImportPage | [L1060](../client/src/App.jsx#L1060) · [L2290](../client/src/App.jsx#L2290) |
| 10. การตั้งค่าระบบ PPIT Sale | ล้างข้อมูลระบบ Sale | sale_settings_reset | UsersSettingsPage / data_reset | [L1061](../client/src/App.jsx#L1061) · [L2293](../client/src/App.jsx#L2293) |
| 11. รายงานประจำ | รายงานประจำวัน | sale_periodic_daily | PeriodicReportPage / daily | [L1069](../client/src/App.jsx#L1069) · [L2205](../client/src/App.jsx#L2205) |
| 11. รายงานประจำ | รายงานประจำสัปดาห์ | sale_periodic_weekly | PeriodicReportPage / weekly | [L1070](../client/src/App.jsx#L1070) · [L2208](../client/src/App.jsx#L2208) |
| 11. รายงานประจำ | รายงานประจำเดือน | sale_periodic_monthly | PeriodicReportPage / monthly | [L1071](../client/src/App.jsx#L1071) · [L2211](../client/src/App.jsx#L2211) |
| 11. รายงานประจำ | รายงานประจำปี | sale_periodic_yearly | PeriodicReportPage / yearly | [L1072](../client/src/App.jsx#L1072) · [L2214](../client/src/App.jsx#L2214) |

## ผลทดสอบ API ของโมดูลขาย

นับตามวิธีเรียกและรูปแบบ URL ใน ppit-sale/server/routes เท่านั้น เส้นทางส่วนกลาง เช่น ผู้ใช้ โครงการ และระบบยืนยันตัวตนอยู่นอกตัวหารนี้ ช่องว่างแทนด้วยขีด ตัวเลขเป็นรหัส HTTP ที่พบจริงในแต่ละชุด รวมการทดสอบที่ตั้งใจส่งข้อมูลไม่ครบและทดสอบการปฏิเสธรายการซ้ำ

คำว่า 2xx หมายถึงมีคำขออย่างน้อยหนึ่งครั้งที่สำเร็จตาม HTTP ต้องอ่านผลตรวจยอดประกอบ คอลัมน์โค้ดเรียงตามลำดับลงทะเบียน ถ้ามีสองตำแหน่ง คำขอที่ตัวแรกตอบจบจะไม่ถึงตัวหลัง

| วิธีและ URL | ชุดเดิม | ทดสอบเพิ่ม | ผล | โค้ด |
|---|---|---|---|---|
| `GET /api/accounting/accounts` | 200 | 200 | 2xx | [accountingRoutes L482](../ppit-sale/server/routes/accountingRoutes.js#L482) |
| `POST /api/accounting/accounts` | 201 | — | 2xx | [accountingRoutes L614](../ppit-sale/server/routes/accountingRoutes.js#L614) |
| `DELETE /api/accounting/accounts/:id` | 200, 400, 409 | — | 2xx | [accountingRoutes L792](../ppit-sale/server/routes/accountingRoutes.js#L792) |
| `PUT /api/accounting/accounts/:id` | 200, 400 | — | 2xx | [accountingRoutes L669](../ppit-sale/server/routes/accountingRoutes.js#L669) |
| `POST /api/accounting/accounts/import` | 200, 400 | — | 2xx | [accountingRoutes L512](../ppit-sale/server/routes/accountingRoutes.js#L512) |
| `POST /api/accounting/accounts/import/preview` | 200 | — | 2xx | [accountingRoutes L487](../ppit-sale/server/routes/accountingRoutes.js#L487) |
| `GET /api/accounting/ar-ap-aging` | 200 | 200 | 2xx | [accountingRoutes L1420](../ppit-sale/server/routes/accountingRoutes.js#L1420) |
| `POST /api/accounting/backfill` | — | 200 | 2xx | [accountingRoutes L938](../ppit-sale/server/routes/accountingRoutes.js#L938) |
| `GET /api/accounting/balance-sheet` | 200 | 200 | 2xx | [accountingRoutes L1155](../ppit-sale/server/routes/accountingRoutes.js#L1155) |
| `GET /api/accounting/contract-pnl` | 200 | 200 | 2xx | [accountingRoutes L1217](../ppit-sale/server/routes/accountingRoutes.js#L1217) |
| `GET /api/accounting/gl` | 200 | 200 | 2xx | [accountingRoutes L998](../ppit-sale/server/routes/accountingRoutes.js#L998) |
| `GET /api/accounting/journals` | — | 200 | 2xx | [accountingRoutes L817](../ppit-sale/server/routes/accountingRoutes.js#L817) |
| `POST /api/accounting/journals` | 201, 400, 409 | — | 2xx | [accountingRoutes L893](../ppit-sale/server/routes/accountingRoutes.js#L893) |
| `GET /api/accounting/journals/:id` | 200 | — | 2xx | [accountingRoutes L869](../ppit-sale/server/routes/accountingRoutes.js#L869) |
| `POST /api/accounting/journals/:id/void` | — | 200 | 2xx | [accountingRoutes L922](../ppit-sale/server/routes/accountingRoutes.js#L922) |
| `GET /api/accounting/periods` | — | 200 | 2xx | [accountingRoutes L1266](../ppit-sale/server/routes/accountingRoutes.js#L1266) |
| `POST /api/accounting/periods/toggle` | 200 | — | 2xx | [accountingRoutes L1301](../ppit-sale/server/routes/accountingRoutes.js#L1301) |
| `GET /api/accounting/pnl` | 200 | 200 | 2xx | [accountingRoutes L1092](../ppit-sale/server/routes/accountingRoutes.js#L1092) |
| `POST /api/accounting/print/excel` | 200, 403 | — | 2xx | [accountingPrintRoutes L86](../ppit-sale/server/routes/accountingPrintRoutes.js#L86) |
| `GET /api/accounting/print/operations` | 200, 403 | 403 | 2xx | [accountingPrintRoutes L48](../ppit-sale/server/routes/accountingPrintRoutes.js#L48) |
| `GET /api/accounting/print/records` | 200, 403 | 403 | 2xx | [accountingPrintRoutes L58](../ppit-sale/server/routes/accountingPrintRoutes.js#L58) |
| `POST /api/accounting/print/records` | 200, 403 | — | 2xx | [accountingPrintRoutes L70](../ppit-sale/server/routes/accountingPrintRoutes.js#L70) |
| `GET /api/accounting/print/records/:id` | 200, 404 | — | 2xx | [accountingPrintRoutes L63](../ppit-sale/server/routes/accountingPrintRoutes.js#L63) |
| `GET /api/accounting/print/source` | 200 | 400 | 2xx | [accountingPrintRoutes L8](../ppit-sale/server/routes/accountingPrintRoutes.js#L8) |
| `GET /api/accounting/project-costing` | 200 | 200 | 2xx | [accountingRoutes L1559](../ppit-sale/server/routes/accountingRoutes.js#L1559) |
| `GET /api/accounting/reports/cashflow` | 200 | 200 | 2xx | [accountingRoutes L1888](../ppit-sale/server/routes/accountingRoutes.js#L1888) |
| `GET /api/accounting/reports/export/:reportKey` | 200 | — | 2xx | [accountingRoutes L1943](../ppit-sale/server/routes/accountingRoutes.js#L1943) |
| `GET /api/accounting/reports/inventory-usage` | 200 | 200 | 2xx | [accountingRoutes L1797](../ppit-sale/server/routes/accountingRoutes.js#L1797) |
| `GET /api/accounting/reports/milestone-retention` | 200 | 200 | 2xx | [accountingRoutes L1938](../ppit-sale/server/routes/accountingRoutes.js#L1938) |
| `GET /api/accounting/reports/purchasing` | 200 | 200 | 2xx | [accountingRoutes L1730](../ppit-sale/server/routes/accountingRoutes.js#L1730) |
| `GET /api/accounting/reports/sales-conversion` | 200 | 200 | 2xx | [accountingRoutes L1658](../ppit-sale/server/routes/accountingRoutes.js#L1658) |
| `GET /api/accounting/trial-balance` | 200 | 200 | 2xx | [accountingRoutes L1039](../ppit-sale/server/routes/accountingRoutes.js#L1039) |
| `GET /api/approvals/unified` | 200 | 200 | 2xx | [phase5Routes L96](../ppit-sale/server/routes/phase5Routes.js#L96) |
| `GET /api/branches` | — | 200 | 2xx | [branchWarehouseRoutes L41](../ppit-sale/server/routes/branchWarehouseRoutes.js#L41) |
| `POST /api/branches` | — | 201 | 2xx | [branchWarehouseRoutes L57](../ppit-sale/server/routes/branchWarehouseRoutes.js#L57) |
| `PUT /api/branches/:id` | — | 200 | 2xx | [branchWarehouseRoutes L104](../ppit-sale/server/routes/branchWarehouseRoutes.js#L104) |
| `GET /api/erp/cost-codes` | — | 200 | 2xx | [erpSettingsRoutes L74](../ppit-sale/server/routes/erpSettingsRoutes.js#L74) |
| `POST /api/erp/cost-codes` | — | 201 | 2xx | [erpSettingsRoutes L79](../ppit-sale/server/routes/erpSettingsRoutes.js#L79) |
| `GET /api/erp/document-sequences` | — | 200 | 2xx | [erpSettingsRoutes L27](../ppit-sale/server/routes/erpSettingsRoutes.js#L27) |
| `PUT /api/erp/document-sequences/:docType` | — | 200 | 2xx | [erpSettingsRoutes L48](../ppit-sale/server/routes/erpSettingsRoutes.js#L48) |
| `GET /api/erp/document-sequences/:docType/next` | — | 200 | 2xx | [erpSettingsRoutes L37](../ppit-sale/server/routes/erpSettingsRoutes.js#L37) |
| `GET /api/erp/print-templates` | 200 | 200 | 2xx | [erpSettingsRoutes L102](../ppit-sale/server/routes/erpSettingsRoutes.js#L102) |
| `POST /api/erp/print-templates` | 201, 400 | — | 2xx | [erpSettingsRoutes L123](../ppit-sale/server/routes/erpSettingsRoutes.js#L123) |
| `DELETE /api/erp/print-templates/:id` | 200 | — | 2xx | [erpSettingsRoutes L248](../ppit-sale/server/routes/erpSettingsRoutes.js#L248) |
| `PUT /api/erp/print-templates/:id` | 200, 400 | — | 2xx | [erpSettingsRoutes L184](../ppit-sale/server/routes/erpSettingsRoutes.js#L184) |
| `GET /api/finance/ar-alert-preview` | — | 200 | 2xx | [financeAdvancedRoutes L646](../ppit-sale/server/routes/financeAdvancedRoutes.js#L646) |
| `GET /api/finance/assets` | 200 | 200 | 2xx | [financeAdvancedRoutes L501](../ppit-sale/server/routes/financeAdvancedRoutes.js#L501) |
| `POST /api/finance/assets` | 201 | 201 | 2xx | [financeAdvancedRoutes L506](../ppit-sale/server/routes/financeAdvancedRoutes.js#L506) |
| `DELETE /api/finance/assets/:id` | — | 200 | 2xx | [financeAdvancedRoutes L553](../ppit-sale/server/routes/financeAdvancedRoutes.js#L553) |
| `POST /api/finance/assets/run-depreciation` | 200 | — | 2xx | [financeAdvancedRoutes L578](../ppit-sale/server/routes/financeAdvancedRoutes.js#L578) |
| `GET /api/finance/bank-accounts` | 200 | 200 | 2xx | [financeAdvancedRoutes L94](../ppit-sale/server/routes/financeAdvancedRoutes.js#L94) |
| `POST /api/finance/bank-accounts` | 201 | 201 | 2xx | [financeAdvancedRoutes L116](../ppit-sale/server/routes/financeAdvancedRoutes.js#L116) |
| `GET /api/finance/bank-transactions` | 200 | 200 | 2xx | [financeAdvancedRoutes L167](../ppit-sale/server/routes/financeAdvancedRoutes.js#L167) |
| `POST /api/finance/bank-transactions/auto-match` | 200 | — | 2xx | [financeAdvancedRoutes L367](../ppit-sale/server/routes/financeAdvancedRoutes.js#L367) |
| `POST /api/finance/bank-transactions/:id/match` | — | 200 | 2xx | [financeAdvancedRoutes L469](../ppit-sale/server/routes/financeAdvancedRoutes.js#L469) |
| `POST /api/finance/bank-transactions/:id/unmatch` | — | 200 | 2xx | [financeAdvancedRoutes L488](../ppit-sale/server/routes/financeAdvancedRoutes.js#L488) |
| `POST /api/finance/bank-transactions/import` | 201 | 201 | 2xx | [financeAdvancedRoutes L210](../ppit-sale/server/routes/financeAdvancedRoutes.js#L210) |
| `GET /api/finance/cash-advances` | 200 | 200 | 2xx | [financeAdvancedRoutes L776](../ppit-sale/server/routes/financeAdvancedRoutes.js#L776) |
| `POST /api/finance/cash-advances` | 201 | — | 2xx | [financeAdvancedRoutes L802](../ppit-sale/server/routes/financeAdvancedRoutes.js#L802) |
| `POST /api/finance/cash-advances/:id/disburse` | 200 | — | 2xx | [financeAdvancedRoutes L833](../ppit-sale/server/routes/financeAdvancedRoutes.js#L833) |
| `POST /api/finance/cash-advances/:id/settle` | 200 | — | 2xx | [financeAdvancedRoutes L870](../ppit-sale/server/routes/financeAdvancedRoutes.js#L870) |
| `GET /api/finance/petty-cash/funds` | 200 | 200 | 2xx | [financeAdvancedRoutes L663](../ppit-sale/server/routes/financeAdvancedRoutes.js#L663) |
| `POST /api/finance/petty-cash/funds` | 201 | — | 2xx | [financeAdvancedRoutes L675](../ppit-sale/server/routes/financeAdvancedRoutes.js#L675) |
| `GET /api/finance/petty-cash/vouchers` | 200 | 200 | 2xx | [financeAdvancedRoutes L699](../ppit-sale/server/routes/financeAdvancedRoutes.js#L699) |
| `POST /api/finance/petty-cash/vouchers` | 201 | — | 2xx | [financeAdvancedRoutes L721](../ppit-sale/server/routes/financeAdvancedRoutes.js#L721) |
| `POST /api/finance/send-ar-alert` | — | 400 | กรณีปฏิเสธเท่านั้น | [financeAdvancedRoutes L651](../ppit-sale/server/routes/financeAdvancedRoutes.js#L651) |
| `GET /api/inventory/deliveries` | 200 | 200 | 2xx | [inventoryRoutes L1260](../ppit-sale/server/routes/inventoryRoutes.js#L1260) |
| `POST /api/inventory/deliveries` | 201 | 201 | 2xx | [inventoryRoutes L1320](../ppit-sale/server/routes/inventoryRoutes.js#L1320) |
| `GET /api/inventory/deliveries/:id` | — | 200 | 2xx | [inventoryRoutes L1304](../ppit-sale/server/routes/inventoryRoutes.js#L1304) |
| `POST /api/inventory/deliveries/:id/void` | 200 | 200 | 2xx | [inventoryRoutes L1570](../ppit-sale/server/routes/inventoryRoutes.js#L1570) |
| `GET /api/inventory/export` | 200 | 200 | 2xx | [inventoryRoutes L195](../ppit-sale/server/routes/inventoryRoutes.js#L195) |
| `POST /api/inventory/issue` | 201, 409 | — | 2xx | [inventoryRoutes L997](../ppit-sale/server/routes/inventoryRoutes.js#L997) |
| `GET /api/inventory/issues` | 200 | 200 | 2xx | [inventoryRoutes L946](../ppit-sale/server/routes/inventoryRoutes.js#L946) |
| `GET /api/inventory/issues/:id` | 200 | — | 2xx | [inventoryRoutes L978](../ppit-sale/server/routes/inventoryRoutes.js#L978) |
| `GET /api/inventory/movements` | 200 | 200 | 2xx | [inventoryRoutes L906](../ppit-sale/server/routes/inventoryRoutes.js#L906) |
| `GET /api/inventory/next-do-number` | — | 200 | 2xx | [inventoryRoutes L1256](../ppit-sale/server/routes/inventoryRoutes.js#L1256) |
| `GET /api/inventory/next-gr-number` | — | 200 | 2xx | [inventoryRoutes L263](../ppit-sale/server/routes/inventoryRoutes.js#L263) |
| `GET /api/inventory/pending-grs` | — | 200 | 2xx | [inventoryRoutes L309](../ppit-sale/server/routes/inventoryRoutes.js#L309) |
| `GET /api/inventory/pending-pos` | 200 | 200 | 2xx | [inventoryRoutes L267](../ppit-sale/server/routes/inventoryRoutes.js#L267) |
| `GET /api/inventory/receipts` | 200 | 200 | 2xx | [inventoryRoutes L352](../ppit-sale/server/routes/inventoryRoutes.js#L352) |
| `POST /api/inventory/receipts` | 201, 409 | 201, 409 | 2xx | [inventoryRoutes L402](../ppit-sale/server/routes/inventoryRoutes.js#L402) |
| `GET /api/inventory/receipts/:id` | 200 | — | 2xx | [inventoryRoutes L395](../ppit-sale/server/routes/inventoryRoutes.js#L395) |
| `POST /api/inventory/receipts/:id/create-expense` | 201 | 201, 409 | 2xx | [inventoryRoutes L763](../ppit-sale/server/routes/inventoryRoutes.js#L763) |
| `POST /api/inventory/receipts/:id/void` | 200 | 409 | 2xx | [inventoryRoutes L662](../ppit-sale/server/routes/inventoryRoutes.js#L662) |
| `GET /api/inventory/serials` | 200 | 200 | 2xx | [inventoryRoutes L1166](../ppit-sale/server/routes/inventoryRoutes.js#L1166) |
| `PUT /api/inventory/serials/:id` | — | 200 | 2xx | [inventoryRoutes L1201](../ppit-sale/server/routes/inventoryRoutes.js#L1201) |
| `GET /api/inventory/stock` | 200 | 200 | 2xx | [inventoryRoutes L103](../ppit-sale/server/routes/inventoryRoutes.js#L103) |
| `GET /api/inventory/warranty/:serial` | 200 | — | 2xx | [inventoryRoutes L1683](../ppit-sale/server/routes/inventoryRoutes.js#L1683) |
| `POST /api/opening-balances/coa` | — | 500 | พบปัญหา | [branchWarehouseRoutes L314](../ppit-sale/server/routes/branchWarehouseRoutes.js#L314) |
| `POST /api/opening-balances/stock` | — | 200 | 2xx | [branchWarehouseRoutes L370](../ppit-sale/server/routes/branchWarehouseRoutes.js#L370) |
| `GET /api/products` | 200 | 200 | 2xx | [saleRoutes L561](../ppit-sale/server/routes/saleRoutes.js#L561) |
| `POST /api/products` | 201, 409 | 201 | 2xx | [saleRoutes L619](../ppit-sale/server/routes/saleRoutes.js#L619) |
| `POST /api/products/ai-gen-spec` | — | 400 | กรณีปฏิเสธเท่านั้น | [productAdvancedRoutes L196](../ppit-sale/server/routes/productAdvancedRoutes.js#L196) |
| `GET /api/products/by-barcode/:code` | 200, 404 | — | 2xx | [productAdvancedRoutes L222](../ppit-sale/server/routes/productAdvancedRoutes.js#L222) |
| `GET /api/products/excel-template` | 200 | 200 | 2xx | [productAdvancedRoutes L243](../ppit-sale/server/routes/productAdvancedRoutes.js#L243) |
| `GET /api/products/export` | 200 | 200 | 2xx | [productAdvancedRoutes L299](../ppit-sale/server/routes/productAdvancedRoutes.js#L299) |
| `DELETE /api/products/:id` | — | 200 | 2xx | [saleRoutes L837](../ppit-sale/server/routes/saleRoutes.js#L837) |
| `PUT /api/products/:id` | 200 | — | 2xx | [saleRoutes L715](../ppit-sale/server/routes/saleRoutes.js#L715) |
| `PUT /api/products/:id/bundle-items` | 200 | — | 2xx | [productAdvancedRoutes L638](../ppit-sale/server/routes/productAdvancedRoutes.js#L638) |
| `GET /api/products/:id/detail` | 200 | — | 2xx | [productAdvancedRoutes L500](../ppit-sale/server/routes/productAdvancedRoutes.js#L500) |
| `DELETE /api/products/:id/spec-file` | — | 200 | 2xx | [productAdvancedRoutes L597](../ppit-sale/server/routes/productAdvancedRoutes.js#L597) |
| `POST /api/products/:id/spec-file` | — | 200 | 2xx | [productAdvancedRoutes L580](../ppit-sale/server/routes/productAdvancedRoutes.js#L580) |
| `POST /api/products/:id/stock-movements` | 201 | — | 2xx | [productAdvancedRoutes L676](../ppit-sale/server/routes/productAdvancedRoutes.js#L676) |
| `PUT /api/products/:id/vendors` | 200 | — | 2xx | [productAdvancedRoutes L606](../ppit-sale/server/routes/productAdvancedRoutes.js#L606) |
| `POST /api/products/import-excel` | — | 200 | 2xx | [productAdvancedRoutes L363](../ppit-sale/server/routes/productAdvancedRoutes.js#L363) |
| `GET /api/products/master-options` | — | 200 | 2xx | [productAdvancedRoutes L155](../ppit-sale/server/routes/productAdvancedRoutes.js#L155) |
| `PUT /api/products/master-options` | — | 200 | 2xx | [productAdvancedRoutes L159](../ppit-sale/server/routes/productAdvancedRoutes.js#L159) |
| `GET /api/products/next-code` | — | 200 | 2xx | [saleRoutes L549](../ppit-sale/server/routes/saleRoutes.js#L549) |
| `GET /api/products/next-sku` | 200 | 200 | 2xx | [saleRoutes L555](../ppit-sale/server/routes/saleRoutes.js#L555) |
| `POST /api/purchase/ai-ocr` | — | 400 | กรณีปฏิเสธเท่านั้น | [purchaseTaxRoutes L237](../ppit-sale/server/routes/purchaseTaxRoutes.js#L237) |
| `GET /api/purchase/boq-items` | 200 | 400 | 2xx | [purchaseTaxRoutes L203](../ppit-sale/server/routes/purchaseTaxRoutes.js#L203) |
| `GET /api/purchase/documents` | 200 | 200 | 2xx | [purchaseTaxRoutes L267](../ppit-sale/server/routes/purchaseTaxRoutes.js#L267) |
| `POST /api/purchase/documents` | 201 | 201, 409 | 2xx | [purchaseTaxRoutes L356](../ppit-sale/server/routes/purchaseTaxRoutes.js#L356) |
| `DELETE /api/purchase/documents/:id` | 200, 409 | — | 2xx | [purchaseTaxRoutes L1183](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1183) |
| `GET /api/purchase/documents/:id` | 200 | — | 2xx | [purchaseTaxRoutes L349](../ppit-sale/server/routes/purchaseTaxRoutes.js#L349) |
| `PUT /api/purchase/documents/:id` | — | 200 | 2xx | [purchaseTaxRoutes L620](../ppit-sale/server/routes/purchaseTaxRoutes.js#L620) |
| `POST /api/purchase/documents/:id/approve` | 200 | — | 2xx | [phase5Routes L234](../ppit-sale/server/routes/phase5Routes.js#L234) |
| `POST /api/purchase/documents/:id/convert` | 201, 409 | 201, 409 | 2xx | [purchaseTaxRoutes L779](../ppit-sale/server/routes/purchaseTaxRoutes.js#L779) |
| `POST /api/purchase/documents/:id/pay` | 200 | 200 | 2xx | [purchaseTaxRoutes L969](../ppit-sale/server/routes/purchaseTaxRoutes.js#L969) |
| `POST /api/purchase/documents/:id/reject-approval` | 200 | — | 2xx | [phase5Routes L278](../ppit-sale/server/routes/phase5Routes.js#L278) |
| `POST /api/purchase/documents/:id/request-approval` | 200 | — | 2xx | [phase5Routes L210](../ppit-sale/server/routes/phase5Routes.js#L210) |
| `POST /api/purchase/documents/:id/void` | — | 200, 400, 409 | 2xx | [purchaseTaxRoutes L1091](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1091) |
| `GET /api/purchase/next-number` | — | 200 | 2xx | [purchaseTaxRoutes L196](../ppit-sale/server/routes/purchaseTaxRoutes.js#L196) |
| `GET /api/purchase/payment-vouchers` | — | 200 | 2xx | [purchaseTaxRoutes L1239](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1239) |
| `POST /api/purchase/payment-vouchers` | 201 | 201 | 2xx | [purchaseTaxRoutes L1274](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1274) |
| `GET /api/purchase/payment-vouchers/:id` | — | 200 | 2xx | [purchaseTaxRoutes L1267](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1267) |
| `POST /api/purchase/payment-vouchers/:id/void` | 200 | 200 | 2xx | [purchaseTaxRoutes L1443](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1443) |
| `POST /api/sale/ai-draft-qt-items` | — | 500 | กรณีปฏิเสธเท่านั้น | [saleRoutes L1356](../ppit-sale/server/routes/saleRoutes.js#L1356) |
| `POST /api/sale/billing-notes/consolidate` | — | 201, 400 | 2xx | [saleRoutes L2169](../ppit-sale/server/routes/saleRoutes.js#L2169) |
| `GET /api/sale/contract-references` | 200 | 200 | 2xx | [saleRoutes L864](../ppit-sale/server/routes/saleRoutes.js#L864) |
| `GET /api/sale/contract-references/:id/installments` | — | 200 | 2xx | [saleRoutes L870](../ppit-sale/server/routes/saleRoutes.js#L870) |
| `GET /api/sale/dashboard` | 200, 403 | 200 | 2xx | [saleRoutes L880](../ppit-sale/server/routes/saleRoutes.js#L880) |
| `GET /api/sale/documents` | 200 | 200 | 2xx | [saleRoutes L1188](../ppit-sale/server/routes/saleRoutes.js#L1188) |
| `POST /api/sale/documents` | 201, 403 | 201 | 2xx | [saleRoutes L1365](../ppit-sale/server/routes/saleRoutes.js#L1365) |
| `DELETE /api/sale/documents/:id` | 400 | 200 | 2xx | [saleRoutes L3387](../ppit-sale/server/routes/saleRoutes.js#L3387) |
| `GET /api/sale/documents/:id` | 200 | — | 2xx | [saleRoutes L1331](../ppit-sale/server/routes/saleRoutes.js#L1331) |
| `PUT /api/sale/documents/:id` | — | 200 | 2xx | [saleRoutes L1643](../ppit-sale/server/routes/saleRoutes.js#L1643) |
| `POST /api/sale/documents/:id/ai-follow-up-draft` | 400 | — | กรณีปฏิเสธเท่านั้น | [saleRoutes L1338](../ppit-sale/server/routes/saleRoutes.js#L1338) |
| `POST /api/sale/documents/:id/approve` | 200 | 200 | 2xx | [saleRoutes L2391](../ppit-sale/server/routes/saleRoutes.js#L2391) |
| `POST /api/sale/documents/:id/convert` | 201, 409 | 201, 409 | 2xx | [saleRoutes L2428](../ppit-sale/server/routes/saleRoutes.js#L2428) |
| `GET /api/sale/documents/:id/etax-xml` | 200 | — | 2xx | [phase5Routes L68](../ppit-sale/server/routes/phase5Routes.js#L68) |
| `POST /api/sale/documents/:id/payments` | 201 | 201, 400 | 2xx | [saleRoutes L2944](../ppit-sale/server/routes/saleRoutes.js#L2944) |
| `DELETE /api/sale/documents/:id/payments/:payId` | — | 200 | 2xx | [saleRoutes L3180](../ppit-sale/server/routes/saleRoutes.js#L3180) |
| `POST /api/sale/documents/:id/reject-approval` | — | 200 | 2xx | [phase5Routes L190](../ppit-sale/server/routes/phase5Routes.js#L190) |
| `POST /api/sale/documents/:id/request-approval` | 200 | 200 | 2xx | [phase5Routes L167](../ppit-sale/server/routes/phase5Routes.js#L167) |
| `POST /api/sale/documents/:id/schedules/:scheduleId/bill` | — | 201 | 2xx | [saleRoutes L2765](../ppit-sale/server/routes/saleRoutes.js#L2765) |
| `POST /api/sale/documents/:id/status` | — | 200 | 2xx | [saleRoutes L1866](../ppit-sale/server/routes/saleRoutes.js#L1866) |
| `POST /api/sale/documents/:id/void` | 200 | 200, 400, 409 | 2xx | [saleRoutes L3204](../ppit-sale/server/routes/saleRoutes.js#L3204) |
| `GET /api/sale/export` | 200 | 200 | 2xx | [saleRoutes L1068](../ppit-sale/server/routes/saleRoutes.js#L1068) |
| `POST /api/sale/flowaccount/import` | — | 400 | พบปัญหา | [flowaccountImportRoutes L673](../ppit-sale/server/routes/flowaccountImportRoutes.js#L673) |
| `POST /api/sale/flowaccount/preview` | — | 200 | 2xx | [flowaccountImportRoutes L653](../ppit-sale/server/routes/flowaccountImportRoutes.js#L653) |
| `GET /api/sale/next-number` | — | 200 | 2xx | [saleRoutes L849](../ppit-sale/server/routes/saleRoutes.js#L849) |
| `POST /api/sale/orders/:id/ensure-project` | 200 | 200 | 2xx | [saleRoutes L3549](../ppit-sale/server/routes/saleRoutes.js#L3549) |
| `POST /api/sale/orders/:id/retention-release` | — | 201 | 2xx | [saleRoutes L3561](../ppit-sale/server/routes/saleRoutes.js#L3561) |
| `GET /api/sale/orders/:id/workspace` | 200 | 200 | 2xx | [saleRoutes L3479](../ppit-sale/server/routes/saleRoutes.js#L3479) |
| `GET /api/sale/partners` | — | 200 | 2xx | [salePartnerRoutes L181](../ppit-sale/server/routes/salePartnerRoutes.js#L181) · [salePartnersRoutes L21](../ppit-sale/server/routes/salePartnersRoutes.js#L21) |
| `POST /api/sale/partners` | 201 | 201 | 2xx | [salePartnerRoutes L231](../ppit-sale/server/routes/salePartnerRoutes.js#L231) · [salePartnersRoutes L129](../ppit-sale/server/routes/salePartnersRoutes.js#L129) |
| `POST /api/sale/partners/bulk-delete` | — | 200 | 2xx | [salePartnerRoutes L482](../ppit-sale/server/routes/salePartnerRoutes.js#L482) |
| `POST /api/sale/partners/bulk-lookup-tax-id` | — | 400 | กรณีปฏิเสธเท่านั้น | [salePartnerRoutes L118](../ppit-sale/server/routes/salePartnerRoutes.js#L118) |
| `POST /api/sale/partners/copy-from-doc` | — | 200 | 2xx | [salePartnerRoutes L445](../ppit-sale/server/routes/salePartnerRoutes.js#L445) |
| `GET /api/sale/partners/duplicates` | — | 200 | 2xx | [salePartnerRoutes L35](../ppit-sale/server/routes/salePartnerRoutes.js#L35) · [salePartnersRoutes L74](../ppit-sale/server/routes/salePartnersRoutes.js#L74) |
| `DELETE /api/sale/partners/:id` | — | 200 | 2xx | [salePartnerRoutes L508](../ppit-sale/server/routes/salePartnerRoutes.js#L508) · [salePartnersRoutes L265](../ppit-sale/server/routes/salePartnersRoutes.js#L265) |
| `GET /api/sale/partners/:id` | — | 200 | 2xx | [salePartnerRoutes L215](../ppit-sale/server/routes/salePartnerRoutes.js#L215) · [salePartnersRoutes L87](../ppit-sale/server/routes/salePartnersRoutes.js#L87) |
| `PUT /api/sale/partners/:id` | — | 200 | 2xx | [salePartnerRoutes L314](../ppit-sale/server/routes/salePartnerRoutes.js#L314) · [salePartnersRoutes L209](../ppit-sale/server/routes/salePartnersRoutes.js#L209) |
| `POST /api/sale/partners/:id/contacts` | — | 201 | 2xx | [salePartnersRoutes L280](../ppit-sale/server/routes/salePartnersRoutes.js#L280) |
| `DELETE /api/sale/partners/:id/contacts/:cid` | — | 200 | 2xx | [salePartnersRoutes L306](../ppit-sale/server/routes/salePartnersRoutes.js#L306) |
| `POST /api/sale/partners/:id/sync-dbd` | — | 400 | กรณีปฏิเสธเท่านั้น | [salePartnerRoutes L389](../ppit-sale/server/routes/salePartnerRoutes.js#L389) |
| `GET /api/sale/partners/lookup-branches/:taxId` | — | 400 | กรณีปฏิเสธเท่านั้น | [salePartnerRoutes L96](../ppit-sale/server/routes/salePartnerRoutes.js#L96) |
| `GET /api/sale/partners/lookup-tax-id/:taxId` | — | 400 | กรณีปฏิเสธเท่านั้น | [salePartnerRoutes L47](../ppit-sale/server/routes/salePartnerRoutes.js#L47) |
| `GET /api/sale/partners/next-code` | — | 200 | 2xx | [salePartnerRoutes L16](../ppit-sale/server/routes/salePartnerRoutes.js#L16) · [salePartnersRoutes L61](../ppit-sale/server/routes/salePartnersRoutes.js#L61) |
| `GET /api/sale/partners/summary` | — | 200 | 2xx | [salePartnerRoutes L21](../ppit-sale/server/routes/salePartnerRoutes.js#L21) · [salePartnersRoutes L66](../ppit-sale/server/routes/salePartnersRoutes.js#L66) |
| `POST /api/sale/payments/batch` | — | 201, 400 | 2xx | [saleRoutes L1904](../ppit-sale/server/routes/saleRoutes.js#L1904) |
| `GET /api/sale/periodic-report` | — | 200 | 2xx | [periodicReportRoutes L316](../ppit-sale/server/routes/periodicReportRoutes.js#L316) |
| `GET /api/sale/periodic-report/export` | — | 200 | 2xx | [periodicReportRoutes L449](../ppit-sale/server/routes/periodicReportRoutes.js#L449) |
| `POST /api/sale/periodic-report/items` | — | 201 | 2xx | [periodicReportRoutes L357](../ppit-sale/server/routes/periodicReportRoutes.js#L357) |
| `DELETE /api/sale/periodic-report/items/:id` | — | 200 | 2xx | [periodicReportRoutes L443](../ppit-sale/server/routes/periodicReportRoutes.js#L443) |
| `PUT /api/sale/periodic-report/items/:id` | — | 200 | 2xx | [periodicReportRoutes L402](../ppit-sale/server/routes/periodicReportRoutes.js#L402) |
| `POST /api/sale/quick-cash-sale` | — | 500 | พบปัญหา | [branchWarehouseRoutes L428](../ppit-sale/server/routes/branchWarehouseRoutes.js#L428) |
| `GET /api/tax/rd-prep` | 200 | 200 | 2xx | [purchaseTaxRoutes L1597](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1597) |
| `GET /api/tax/vat-export` | 200 | 200 | 2xx | [purchaseTaxRoutes L1626](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1626) |
| `GET /api/tax/vat-report` | 200 | 200 | 2xx | [purchaseTaxRoutes L1589](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1589) |
| `GET /api/tax/wht-report` | 200 | 200 | 2xx | [purchaseTaxRoutes L1593](../ppit-sale/server/routes/purchaseTaxRoutes.js#L1593) |
| `GET /api/warehouses` | — | 200 | 2xx | [branchWarehouseRoutes L138](../ppit-sale/server/routes/branchWarehouseRoutes.js#L138) |
| `POST /api/warehouses` | — | 201 | 2xx | [branchWarehouseRoutes L154](../ppit-sale/server/routes/branchWarehouseRoutes.js#L154) |
| `GET /api/warehouses/stock` | — | 200 | 2xx | [branchWarehouseRoutes L179](../ppit-sale/server/routes/branchWarehouseRoutes.js#L179) |
| `GET /api/warehouses/transfers` | — | 200 | 2xx | [branchWarehouseRoutes L207](../ppit-sale/server/routes/branchWarehouseRoutes.js#L207) |
| `POST /api/warehouses/transfers` | — | 201, 409 | 2xx | [branchWarehouseRoutes L227](../ppit-sale/server/routes/branchWarehouseRoutes.js#L227) |
