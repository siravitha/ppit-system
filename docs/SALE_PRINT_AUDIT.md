# ตรวจแบบพิมพ์ PPIT Sale วันที่ 22 ธันวาคม 2569

ตรวจจาก main ที่ a30bc63 และฐานทดสอบใหม่ทั้งแบบรวมและแยก workspace ไม่ได้อ่านฐานจริง จำนวนด้านล่างคือชนิดเอกสารที่มากับโค้ด แต่ละชนิดมีได้หลายแม่แบบ จำนวนแม่แบบที่ผู้ใช้สร้างจริงและสถานะเปิดใช้บน VM ยังไม่ทราบ

## ข้อสรุปสำหรับการตัดสินใจ

เก็บหน้าจัดการแม่แบบและหน้าสร้างรายงานไว้ทั้งคู่ หน้าตั้งค่าและศูนย์เอกสารเปิด [PrintTemplatesManager](../ppit-sale/client/components/PrintTemplatesManager.jsx#L55) ตัวเดียวกัน แก้แม่แบบชุดเดียวผ่าน /api/erp/print-templates ส่วน [AccountingPrintCenter](../ppit-sale/client/components/AccountingPrintCenter.jsx#L75) เลือกแม่แบบที่เปิดใช้ สร้างรายงานและบันทึกสำเนาแยกตามเจ้าของ ควรเปลี่ยนชื่อปุ่มให้เห็นความต่างระหว่าง “จัดการแม่แบบ” กับ “สร้างและพิมพ์รายงาน” ทั้งสองทางเข้าจัดการคงไว้ได้

[รายการเริ่มต้น](../server/db.js#L2366) มีเอกสารธุรกรรม 20 รหัส บัญชีและภาษี 50 รหัส และงานอื่น 49 รหัส หัก JV ที่ใช้ร่วมกันหนึ่งครั้งเหลือ **118 รหัส** ตรงกับ [ศูนย์เอกสาร](../ppit-sale/client/pages/DocumentCenterPage.jsx#L34) ซึ่งแยกเป็น 19 ทางลัดกับ 99 แบบที่สร้างตัวอย่างได้ตามสิทธิ์ CUSTOM เป็นตัวเลือกเพิ่มเติม ไม่ได้สร้างเป็นแม่แบบเริ่มต้น

## จุดที่ควรจัดการก่อน รวมถึงวิธีตรวจซ้ำ

1. **50 ทวิ** เปิดรายการเดียวจาก [ซื้อ](../ppit-sale/client/pages/PurchasePage.jsx#L1374) หรือ [ภาษี](../ppit-sale/client/pages/TaxReportsPage.jsx#L311) จะไม่ได้ส่ง template แต่ [ศูนย์พิมพ์](../ppit-sale/client/components/AccountingPrintCenter.jsx#L282) ส่งทั้ง template และข้อมูลบริษัทที่บันทึกไว้ [ตัวพิมพ์จริง](../ppit-sale/client/components/Wht50TawiPrintModal.jsx#L69) อ่านเฉพาะหัวไทยและหมายเหตุท้ายจากแม่แบบ ควรทดลองตั้งข้อความเฉพาะแล้วเทียบสามทางเข้า แยกการพิมพ์สำเนาเก่าที่ต้องรักษาค่าเดิม
2. **JV** [หน้าบัญชี](../ppit-sale/client/pages/AccountingPage.jsx#L2394) ใช้ PurchaseGrPrintModal รองรับ layout ส่วนศูนย์ใช้ [AccountingPaper](../ppit-sale/client/components/AccountingPaper.jsx#L18) ซึ่งจัดหน้าตารางเอง การย้ายบล็อกในตัวแก้ไขจึงไม่ตามไปทั้งสองทาง ควรเทียบเลขที่เดียวกันทั้งหัวเอกสาร เดบิต เครดิต ช่องเซ็น และหน้าใหม่ ก่อนเลือกตัวพิมพ์หลัก
3. **สิทธิ์จัดการ** ตัวจัดการตรวจ admin หรือ can_write_sale แต่ [API](../ppit-sale/server/routes/erpSettingsRoutes.js#L120) ยอมรับ manage_users ด้วย ควรทดสอบผู้ใช้ที่มีเพียง manage_users ในฐานแยกแล้วตกลงสิทธิ์ที่ต้องการก่อนเปลี่ยน การอ่านรายการแม่แบบต้องเข้าสู่ระบบ ส่วนสิทธิ์อ่านรายงานตรวจแยก
4. **การปิดใช้และลบ** ตัวจัดการเก็บ is_active แต่ไม่มีสวิตช์ในฟอร์มที่ตรวจพบ [API ลบ](../ppit-sale/server/routes/erpSettingsRoutes.js#L248) ไม่กันการลบตัวสุดท้ายหรือเลือกค่าเริ่มต้นใหม่ การเริ่มฐานมี INSERT OR IGNORE สำหรับแบบมาตรฐาน จึงควรทดสอบลบแล้วเริ่มระบบใหม่ในฐานแยก ศูนย์รายงานอาจไม่มีแบบเปิดใช้ ส่วนหน้าธุรกรรมยังมีหัวเอกสารสำรองหรือ CUSTOM
5. **ความหมายของรายงาน** [TB และ TB-ADJ](../ppit-sale/client/utils/accountingReports.mjs#L110) คำนวณชุดเดียวกันจากรายการลงบัญชีแล้ว ต่างที่คำเตือนและช่องกรอก จึงใช้แทนภาพก่อนและหลังปรับปรุงโดยอัตโนมัติไม่ได้ JV/AJV/RJV/CJV อ่านรายการ posted และใช้ตารางเดียวกัน ต่างที่ชื่อและช่องประกอบ ตัวสร้างไม่ได้ตรวจชนิดย่อยตามชื่อแบบ ควรให้ผู้ใช้ตรวจรายการที่เลือก [PJ/SJ](../ppit-sale/client/pages/AccountingPage.jsx#L802) ยังคงเป็นรหัสกรองจริง ส่วน UV/SV เป็นป้ายหน้าจอ ไม่ควรสร้างแม่แบบเพิ่มเพราะชื่อสองชุด
6. **รายงาน ERP** [ปุ่ม A4](../ppit-sale/client/pages/ErpReportsPage.jsx#L178) คัดลอกพื้นที่รายงานตาม mode แต่ปุ่มแบบพิมพ์เพิ่มเติมเลือกจาก section ที่บรรทัด 259 จึงอาจเปิด AR-AGING เมื่อเปลี่ยนแท็บ เช่น คลังหรือกระแสเงินสด ควรทดสอบแต่ละแท็บและจับคู่เฉพาะกรณีที่ข้อมูลตรงกัน

## วิธีอ่านตาราง

[ขาย](../ppit-sale/client/components/SaleDocPrintModal.jsx#L34) และ [ซื้อ/คลัง](../ppit-sale/client/components/PurchaseGrPrintModal.jsx#L38) ขอแบบที่เปิดใช้ตามชนิด เลือกค่าเริ่มต้นตรงชนิดก่อน ตามด้วยแบบตรงชนิดและรายการแรกตามลำดับ API รวม CUSTOM ด้วย ทั้งสองรองรับ A4/A5 และการจัดบล็อกตาม [schema](../ppit-sale/server/printLayout.js) ตัวแก้ไขเสนอ A4/A5 แม้ API รับ 80mm ได้ ตัวพิมพ์สองตัวและ AccountingPaper ใช้ A4 เมื่อไม่ใช่ A5 จึงยังยืนยันการพิมพ์ 80mm จากการบันทึกค่าไม่ได้

### ธุรกรรม 19 รหัสที่มีทางลัดตรง

สิทธิ์เข้าหน้าอิง permissions[page] ของเมนูต้นทาง ตารางแสดงปลายทางตามโค้ดและกลุ่มตัวพิมพ์ตาม schema ไม่ได้ยืนยันการคลิกครบทุกสถานะเอกสาร JV อยู่ในตารางบัญชี

| รหัส | ชื่อ | หน้าต้นทาง | ตัวพิมพ์ | หมายเหตุ |
|---|---|---|---|---|
| QT | ใบเสนอราคา | sale_quotations | ขาย | เลือกเอกสารต้นทาง |
| SO | สัญญาจ้าง / ใบสั่งขาย | sale_orders | ขาย | เลือกเอกสารต้นทาง |
| DO | ใบส่งสินค้า | sale_deliveries | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| BL | ใบวางบิล | sale_billing | ขาย | เลือกเอกสารต้นทาง |
| IV | ใบแจ้งหนี้ | sale_iv | ขาย | เลือกเอกสารต้นทาง |
| TX | ใบกำกับภาษี | sale_invoices | ขาย | POS ด้วย |
| RC | ใบเสร็จรับเงิน | sale_receipts | ขาย | POS ด้วย |
| CN | ใบลดหนี้ขาย | sale_cn | ขาย | เลือกเอกสารต้นทาง |
| DN | ใบเพิ่มหนี้ขาย | sale_dn | ขาย | เลือกเอกสารต้นทาง |
| PR | ใบขอซื้อ / ขอจ้าง | sale_pr | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| PO | ใบสั่งซื้อ | sale_po | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| WO | ใบสั่งจ้างเหมาช่วง | sale_wo | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| GR | ใบรับเข้า / ตรวจรับ | sale_gr | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| ISS | ใบเบิกวัสดุโครงการ | sale_iss | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| EXP | ใบสำคัญบันทึกค่าใช้จ่าย / บิลซื้อ | sale_purchases | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| EXP_CN | ใบลดหนี้ฝั่งซื้อ | sale_purchases | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| PV | ใบสำคัญจ่าย | sale_pv | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| PCV | ใบสำคัญเงินสดย่อย | sale_petty_cash | ซื้อ/คลัง | เลือกเอกสารต้นทาง |
| ADV | ใบเบิก / เคลียร์เงินทดรองหน้างาน | sale_cash_advance | ซื้อ/คลัง | เลือกเอกสารต้นทาง |

### บัญชีและภาษี 50 รหัส

อ้างอิง [ทะเบียน](../ppit-sale/server/accountingForms.js) และ [ตัวสร้าง](../ppit-sale/client/utils/accountingReports.mjs) ช่องสุดท้ายคือช่องประกอบที่กำหนดในทะเบียน ยังเพิ่มช่องจากแม่แบบได้ COA-REQ, COA-EDIT และ FS-NOTE เริ่มด้วยตารางว่างให้กรอก ต้นทุนหมายถึง view_cost_margin เพิ่มจากสิทธิ์หลัก

| รหัส | ชื่อ | กลุ่ม | สิทธิ์อ่านรายงาน | ช่องประกอบ |
|---|---|---|---|---|
| COA | รายงานผังบัญชี | coa | page_accounting | — |
| COA-REQ | ใบขอเปิดรหัสบัญชี | coa | page_accounting | รหัสที่เสนอ · ชื่อบัญชี · หมวดบัญชี · บัญชีแม่ · ด้านปกติ · เหตุผล |
| COA-EDIT | ใบขอแก้ไข / ยกเลิกรหัสบัญชี | coa | page_accounting | รหัสบัญชี · ชื่อบัญชีเดิม · รายการเปลี่ยนแปลง · วันที่มีผล · เหตุผล |
| OB | ยอดยกมาต้นงวด | coa | page_accounting | — |
| FA | ใบขึ้นทะเบียนสินทรัพย์ถาวร | assets | page_accounting | ผู้รับผิดชอบ · เลขที่ใบกำกับภาษี · ผู้จำหน่าย · วันที่เริ่มใช้งาน |
| FA-CARD | บัตรประจำสินทรัพย์ | assets | page_accounting | ผู้รับผิดชอบ · โครงการ · วันสิ้นสุดประกัน |
| FA-REG | ทะเบียนสินทรัพย์ถาวร | assets | page_accounting | — |
| FA-DEP | ค่าเสื่อมราคาประจำเดือน | assets | page_accounting | — |
| FA-DEP-Y | ตารางค่าเสื่อมราคาประจำปี | assets | page_accounting | — |
| FA-TRF | ใบโอนย้ายสินทรัพย์ | assets | page_accounting | สถานที่ปลายทาง · โครงการ · วันที่โอน · ผู้ส่งมอบ · ผู้รับโอน · เหตุผล |
| FA-BOR | ใบยืมและคืนสินทรัพย์ | assets | page_accounting | ผู้ยืม · วันที่ยืม · กำหนดคืน · สภาพก่อนยืม · วันที่คืน · สภาพเมื่อคืน · ผู้รับคืน |
| FA-REP | ใบแจ้งซ่อมสินทรัพย์ | assets | page_accounting | ผู้แจ้ง · อาการเสีย · ผู้รับซ่อม · ค่าใช้จ่ายโดยประมาณ · ผลการซ่อม |
| FA-DIS | ใบขอจำหน่าย / ตัดสินทรัพย์ | assets | page_accounting | เหตุผล · วิธีจำหน่าย · วันที่เสนอจำหน่าย · ราคาจำหน่าย · ผู้รับซื้อ |
| FA-CHK | ใบตรวจนับสินทรัพย์ | assets | page_accounting | วันที่ตรวจนับ · คณะกรรมการ · ผลต่างและข้อสังเกต |
| FA-LBL | ป้ายรหัสสินทรัพย์ | assets | page_accounting | — |
| VAT-S | รายงานภาษีขาย | tax | page_accounting | — |
| VAT-P | รายงานภาษีซื้อ | tax | page_accounting | — |
| PP30 | สรุปข้อมูลประกอบ ภ.พ.30 | tax | page_accounting | — |
| VAT-REC | กระทบยอดภาษีซื้อและขาย | tax | page_accounting | คำอธิบายผลต่าง |
| WHT50 | หนังสือรับรองหัก ณ ที่จ่าย 50 ทวิ | tax | page_accounting | — |
| PND3 | สรุป ภ.ง.ด.3 | tax | page_accounting | — |
| PND3-ATT | ใบแนบ ภ.ง.ด.3 | tax | page_accounting | — |
| PND53 | สรุป ภ.ง.ด.53 | tax | page_accounting | — |
| PND53-ATT | ใบแนบ ภ.ง.ด.53 | tax | page_accounting | — |
| WHT-IN | ทะเบียนภาษีที่ถูกหัก ณ ที่จ่าย | tax | page_accounting | — |
| WHT-OUT | ทะเบียนภาษีหัก ณ ที่จ่ายฝั่งจ่าย | tax | page_accounting | วันที่นำส่ง · เลขที่ใบเสร็จนำส่ง |
| TAX-PAY | ใบขออนุมัติชำระภาษี | tax | page_accounting | ประเภทภาษี · ยอดขออนุมัติ · กำหนดชำระ · วิธีชำระ · เลขอ้างอิง |
| JV | ใบสำคัญการลงบัญชี | journals | page_accounting | — |
| GJ | สมุดรายวันทั่วไป | journals | page_accounting | — |
| SJ | สมุดรายวันขาย | journals | page_accounting | — |
| PJ | สมุดรายวันซื้อ | journals | page_accounting | — |
| CRJ | สมุดรายวันรับเงิน | journals | page_accounting | — |
| CPJ | สมุดรายวันจ่ายเงิน | journals | page_accounting | — |
| GL | บัญชีแยกประเภททั่วไป | journals | page_accounting | — |
| AJV | ใบสำคัญปรับปรุงบัญชี | journals | page_accounting | เหตุผลการปรับปรุง · เอกสารอ้างอิง |
| RJV | ใบสำคัญกลับรายการบัญชี | journals | page_accounting | เลขที่รายการเดิม · เหตุผลการกลับรายการ |
| CJV | ใบสำคัญปิดบัญชี | journals | page_accounting | งวดที่ปิด · บัญชีรับโอน |
| CLOSE | ใบตรวจสอบและอนุมัติปิดงวด | journals | page_accounting | ผลตรวจยอดธนาคาร · ผลตรวจลูกหนี้และเจ้าหนี้ · ผลตรวจภาษี · ผลตรวจค่าเสื่อมราคา · ผลตรวจงบทดลอง · ข้อยกเว้น |
| GL-REC | ใบกระทบยอดบัญชี | journals | page_accounting | แหล่งข้อมูลเทียบยอด · ยอดตามเอกสารภายนอก · รายการปรับปรุง · ผลต่างคงเหลือ |
| TB | งบทดลอง | statements | page_accounting | — |
| TB-ADJ | งบทดลองหลังปรับปรุง | statements | page_accounting | เลขที่ใบปรับปรุงที่บันทึกแล้ว · ผู้ตรวจสอบความครบถ้วน |
| PL | งบกำไรขาดทุน | statements | page_accounting | — |
| BS | งบแสดงฐานะการเงิน | statements | page_accounting | — |
| CF | งบกระแสเงินสด | statements | page_accounting | การจำแนกกิจกรรมและคำอธิบาย |
| EQ | งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ | statements | page_accounting | คำอธิบายรายการเปลี่ยนแปลง |
| PL-COMP | งบกำไรขาดทุนเปรียบเทียบ | statements | page_accounting | — |
| BS-COMP | งบแสดงฐานะการเงินเปรียบเทียบ | statements | page_accounting | — |
| PL-PROJ | กำไรขาดทุนรายโครงการ / สัญญา | statements | page_accounting + ต้นทุน | รายละเอียดค่าวัสดุ · รายละเอียดค่าแรง · รายละเอียดค่าจ้างเหมาช่วง |
| FS-NOTE | หมายเหตุประกอบงบการเงิน | statements | page_accounting | ข้อมูลทั่วไป · นโยบายบัญชี · รายละเอียดประกอบงบ · ภาระผูกพัน · เหตุการณ์ภายหลังรอบบัญชี |
| FS-SUM | สรุปผลประกอบการสำหรับผู้บริหาร | statements | page_accounting | ประเด็นสำคัญ · ข้อเสนอแนะ |

### งานอื่น 49 รหัส

อ้างอิง [ทะเบียน](../ppit-sale/server/operationForms.js) และ [ตัวสร้าง](../ppit-sale/server/operationReports.js) คอลัมน์ source คือชื่อกลุ่มข้อมูลในโค้ด การใช้ source เดียวกันยังสรุปว่ายอดหรือวัตถุประสงค์ซ้ำกันไม่ได้ manual 6 แบบเป็นแบบกรอกเอง การบันทึกสำเนาไม่ทำรายการคลังหรือจ่ายเงิน

| รหัส | ชื่อ | source | สิทธิ์อ่านรายงาน | ช่องประกอบ |
|---|---|---|---|---|
| DASH | สรุปยอดขายและยอดค้าง | dashboard | page_sale_reports | — |
| AR-AGING | รายงานอายุลูกหนี้ | aging | page_sale_reports | — |
| AP-AGING | รายงานอายุเจ้าหนี้ | aging | page_sale_reports | — |
| AR-STMT | ใบแจ้งยอดลูกหนี้รายตัว | aging | page_sale_reports | ผู้ติดต่อ · หมายเหตุ |
| AP-STMT | ใบแจ้งยอดเจ้าหนี้รายตัว | aging | page_sale_reports | ผู้ติดต่อ · หมายเหตุ |
| PROJ-COST | ต้นทุนรายโครงการ | costing | page_sale_reports + ต้นทุน | — |
| PROJ-BUD | งบประมาณเทียบต้นทุนจริง | costing | page_sale_reports + ต้นทุน | — |
| MILE | ติดตามงวดงานและงวดเงิน | milestones | page_sale_reports | — |
| RET | ทะเบียนเงินประกันผลงาน | retention | page_sale_reports | — |
| RET-REQ | หนังสือขอคืนเงินประกันผลงาน | retention | page_sale_reports | เลขที่หนังสือ · เรียน · อ้างถึงสัญญา · วันครบกำหนด · จำนวนเงินที่ขอคืน · บัญชีรับเงิน · สิ่งที่ส่งมาด้วย |
| CASH-FC | ประมาณการรับจ่ายตามกำหนดชำระ | aging | page_sale_reports | — |
| APPROVAL | สรุปผลการอนุมัติเอกสาร | approval | page_sale_reports | หมายเหตุ |
| BOQ | ใบแสดงปริมาณงานและราคา | quote | page_sale | ขอบเขตงาน · ระยะเวลาดำเนินงาน |
| COST | ใบคำนวณต้นทุนก่อนเสนอราคา | quote | page_sale + ต้นทุน | ค่าใช้จ่ายเพิ่มเติม · เงื่อนไขการอนุมัติ |
| JOB | ใบเปิดงานโครงการ | order | page_sale_orders | หัวหน้าโครงการ · ทีมงาน · สถานที่ · วันเริ่ม · กำหนดส่ง · ขอบเขตงาน |
| PLAN | แผนดำเนินงานโครงการ | order | page_sale_orders | ผู้ประสานงาน |
| PROGRESS | รายงานความก้าวหน้างาน | order | page_sale_orders | งวดงาน · ผลสำเร็จ (%) · ปัญหา · แผนงวดถัดไป |
| HANDOVER | หนังสือส่งมอบงาน | order | page_sale_orders | เลขที่หนังสือ · เรียน · งวดที่ส่งมอบ · วันส่งมอบ · สถานที่ · เอกสารแนบ · ผู้รับมอบ |
| ACCEPT | ใบตรวจรับงาน | order | page_sale_orders | วันที่ตรวจรับ · คณะกรรมการ · สรุปผลการตรวจรับ |
| INSTALL | รายงานการติดตั้งอุปกรณ์ | order | page_sale_orders | สถานที่ · ผู้ติดตั้ง · วันที่ติดตั้ง |
| TEST | รายงานผลทดสอบระบบ | order | page_sale_orders | วันที่ทดสอบ · ผู้ทดสอบ · ข้อเสนอแนะ |
| SERIAL | เอกสารแนบหมายเลขเครื่อง | delivery | page_sale_billing | ผู้ส่งมอบ · ผู้รับมอบ |
| WARRANTY | หนังสือรับประกันสินค้าและผลงาน | order | page_sale_orders | วันเริ่มประกัน · สิ้นสุดประกัน · เงื่อนไข · ข้อยกเว้น · ช่องทางแจ้งซ่อม |
| COLLECTION | หนังสือติดตามการชำระเงิน | aging | page_sale_billing | เลขที่หนังสือ · เรียน · กำหนดชำระใหม่ · วิธีชำระ · ผู้ประสานงาน |
| RFQ | ใบขอเสนอราคาจากผู้ขาย | pr | page_purchasing | เรียนผู้ขาย · กำหนดส่งราคา · สถานที่ส่งมอบ · เงื่อนไขเสนอราคา |
| COMPARE | ตารางเปรียบเทียบราคาผู้ขาย | pr | page_purchasing | ผู้ขาย 1 · ผู้ขาย 2 · ผู้ขาย 3 · ผู้ขายที่เสนอเลือก · เหตุผล |
| QC | ใบตรวจคุณภาพสินค้า | receipt | page_purchasing | ผู้ตรวจ · ผลการตรวจ |
| RTV | ใบคืนสินค้าให้ผู้ขาย | receipt | page_purchasing | เหตุผล · ผู้รับคืน |
| RETURN | ใบคืนวัสดุจากโครงการ | manual | page_purchasing | โครงการ · เลขใบเบิก · คลังรับคืน · ผู้คืน |
| TRANSFER | ใบโอนย้ายสินค้าระหว่างคลัง | manual | page_purchasing | ต้นทาง · ปลายทาง · ผู้โอน · ผู้รับ |
| ADJ | ใบขอปรับปรุงยอดสต๊อก | manual | page_purchasing | คลัง · เหตุผล · หลักฐาน |
| COUNT | ใบตรวจนับสินค้าคงคลัง | stock | page_purchasing | ผู้ตรวจนับ · ผู้ร่วมตรวจ |
| STOCK-CARD | บัตรสินค้าคงคลัง | card | page_purchasing | — |
| STOCK-BAL | รายงานสินค้าคงเหลือ | stock | page_purchasing | — |
| STOCK-VAL | มูลค่าสินค้าคงเหลือตามราคาทุน | stock | page_purchasing + ต้นทุน | — |
| STOCK-SN | ทะเบียนหมายเลขเครื่องและการรับประกัน | serial | page_purchasing | — |
| PAY-REQ | ใบขออนุมัติจ่ายเงิน | expense | page_finance | จำนวนที่เสนอจ่าย · วันที่เสนอจ่าย · วิธีจ่าย · เอกสารแนบ |
| RV | ใบสำคัญรับเงิน | receipts | page_finance | ผู้รับเงิน · หลักฐานอ้างอิง |
| PC-REFILL | ใบขอเบิกชดเชยเงินสดย่อย | petty | page_finance | จำนวนขอเบิก · ผู้รับเงิน · หลักฐานแนบ |
| PC-REPORT | รายงานเงินสดย่อยคงเหลือ | funds | page_finance | — |
| ADV-CLR | ใบเคลียร์เงินทดรองจ่าย | advance | page_finance | ผู้เคลียร์ · เอกสารแนบ · หมายเหตุ |
| ADV-BAL | ทะเบียนเงินทดรองค้างเคลียร์ | advances | page_finance | — |
| TRAVEL | ใบเบิกค่าเดินทางและที่พัก | manual | page_finance | ผู้เบิก · โครงการ · วัตถุประสงค์ |
| FUEL | ใบเบิกค่าน้ำมันรถ | manual | page_finance | ผู้เบิก · ทะเบียนรถ · โครงการ |
| LABOUR | ใบเบิกค่าแรงหน้างาน | manual | page_finance | โครงการ · หัวหน้างาน |
| SUB-PAY | ใบขอจ่ายผู้รับเหมาช่วงตามงวด | work | page_finance | งวดที่ · ผลงาน (%) · ยอดขอจ่าย · เงินประกัน · ยอดสุทธิ · หลักฐานการตรวจรับ |
| BANK-REC | งบกระทบยอดธนาคาร | bank | page_finance | ยอดตามบัญชีบริษัท · รายการปรับปรุง · ผลต่างคงเหลือ |
| BANK-BOOK | สมุดเงินฝากธนาคาร | bank | page_finance | — |
| CASH-BOOK | สมุดเงินสด | cash | page_finance | — |

## จุดพิมพ์แยกนอกการนับรหัส

| จุด | ขอบเขต | ข้อเสนอ |
|---|---|---|
| [รายงาน ERP](../ppit-sale/client/pages/ErpReportsPage.jsx#L26) | อายุหนี้และเงินประกัน ต้นทุนโครงการ ยอดขาย จัดซื้อ คลัง กระแสเงินสด | เทียบ AR/AP-AGING, RET, PROJ-COST และ CASH-FC ด้วยงวดและตัวกรองเดียวกันก่อนรวม |
| [รายงานตามงวด](../ppit-sale/client/pages/PeriodicReportPage.jsx#L76) | รายวัน สัปดาห์ เดือน ปี พร้อม Excel แยก endpoint | เก็บไว้จนตรวจยอดรวมกับรายงานกลางได้ |
| [งบการเงิน](../ppit-sale/client/pages/AccountingPage.jsx#L841) | window.print พิมพ์หน้าปัจจุบัน | เทียบ PL/BS ตามงวด ไม่ถือว่าหน้าตาและขอบเขตเท่ากัน |
| [เช็ค](../ppit-sale/client/pages/PurchasePage.jsx#L337) | ฟังก์ชันเดียวจากสองจุดจ่ายเงิน | แยกจากใบสำคัญจ่าย PV |
| [บาร์โค้ด](../ppit-sale/client/components/BarcodeLabelPrintModal.jsx) | ฉลากสินค้า | เก็บกระดาษเฉพาะ แยกจาก FA-LBL ของสินทรัพย์ |
| [บัญชีคู่](../ppit-sale/client/components/DoubleEntryPrintModal.jsx) | เอกสารจาก DoubleEntryPage | เทียบแหล่งรายการกับ JV ก่อนพิจารณารวม |

ไม่พบปุ่มพิมพ์ตรงใน BranchWarehousePage, OpeningBalancesPage และ FlowAccountImportPage จากการไล่จุดพิมพ์ของ 17 หน้าใน ppit-sale/client/pages การมีรายงาน OB ในศูนย์ยังใช้ได้แยกจากหน้ายอดยกมา

## การทดสอบและขอบเขต

[ศูนย์พิมพ์](../ppit-sale/client/components/AccountingPrintCenter.jsx#L273) ให้บันทึกสำเนาเมื่อมี can_write_sale และส่ง Excel เมื่อมี can_export ในโหมด ready ปุ่มพิมพ์ผ่านเบราว์เซอร์แยกจาก Excel ซึ่งส่งแถวข้อมูล ไม่เก็บรูปแบบ PDF [API](../ppit-sale/server/routes/accountingPrintRoutes.js#L58) จำกัดสำเนาตามผู้สร้าง จึงเป็นรายการที่บันทึกเอง ไม่ใช่ประวัติทุกครั้งที่กดพิมพ์

ใช้ Node 24.24.0 และแพ็กเกจ backend ชั่วคราว หลัง Node 22.11.0 ที่เครื่องขาด bcryptjs

- `node tests/run-isolated.js tests/api.test.js tests/accountingPrint.test.js` ผ่าน 34/34
- `node tests/run-isolated.js --split-workspaces tests/api.test.js tests/accountingPrint.test.js` ผ่าน 34/34

[ชุด API](../tests/api.test.js#L3702) ตรวจแม่แบบเริ่มต้น 20 ชนิดและตัวอย่างการแก้ layout [ชุดรายงาน](../tests/accountingPrint.test.js#L58) วนสร้าง 49+50 แบบ ตรวจโครงสร้างแถว ค่าเฉพาะบางรายงาน และสิทธิ์บางกรณี ตรวจสำเนาและ XLSX แบบอ่านกลับสำหรับ COA/PL จำนวน 34 คือจำนวนกรณีทดสอบต่อรอบ ไม่ใช่จำนวนแบบพิมพ์ ยังไม่ได้ตรวจทุกยอดกับบัญชีอิสระ เปิด PDF เทียบหน้าจริง ทดสอบเครื่องพิมพ์ หรือดูแม่แบบผู้ใช้บนระบบจริง
