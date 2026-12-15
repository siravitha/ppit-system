// Stable codes shared by the template manager, forms and report selector.
const groups = {
  coa: 'ผังบัญชี', assets: 'สินทรัพย์ถาวร', tax: 'ภาษี',
  journals: 'สมุดรายวันและบัญชีคู่', statements: 'งบการเงิน'
};
const catalog = {
  coa: [
    ['COA','รายงานผังบัญชี','Chart of Accounts'],
    ['COA-REQ','ใบขอเปิดรหัสบัญชี','New Account Request','รหัสที่เสนอ|ชื่อบัญชี|หมวดบัญชี|บัญชีแม่|ด้านปกติ|เหตุผล'],
    ['COA-EDIT','ใบขอแก้ไข / ยกเลิกรหัสบัญชี','Account Change Request','รหัสบัญชี|ชื่อบัญชีเดิม|รายการเปลี่ยนแปลง|วันที่มีผล|เหตุผล'],
    ['OB','ยอดยกมาต้นงวด','Opening Balances']
  ],
  assets: [
    ['FA','ใบขึ้นทะเบียนสินทรัพย์ถาวร','Asset Registration','ผู้รับผิดชอบ|เลขที่ใบกำกับภาษี|ผู้จำหน่าย|วันที่เริ่มใช้งาน'],
    ['FA-CARD','บัตรประจำสินทรัพย์','Asset Card','ผู้รับผิดชอบ|โครงการ|วันสิ้นสุดประกัน'],
    ['FA-REG','ทะเบียนสินทรัพย์ถาวร','Fixed Asset Register'],
    ['FA-DEP','ค่าเสื่อมราคาประจำเดือน','Monthly Depreciation'],
    ['FA-DEP-Y','ตารางค่าเสื่อมราคาประจำปี','Annual Depreciation'],
    ['FA-TRF','ใบโอนย้ายสินทรัพย์','Asset Transfer','สถานที่ปลายทาง|โครงการ|วันที่โอน|ผู้ส่งมอบ|ผู้รับโอน|เหตุผล'],
    ['FA-BOR','ใบยืมและคืนสินทรัพย์','Asset Loan and Return','ผู้ยืม|วันที่ยืม|กำหนดคืน|สภาพก่อนยืม|วันที่คืน|สภาพเมื่อคืน|ผู้รับคืน'],
    ['FA-REP','ใบแจ้งซ่อมสินทรัพย์','Repair Request','ผู้แจ้ง|อาการเสีย|ผู้รับซ่อม|ค่าใช้จ่ายโดยประมาณ|ผลการซ่อม'],
    ['FA-DIS','ใบขอจำหน่าย / ตัดสินทรัพย์','Asset Disposal Request','เหตุผล|วิธีจำหน่าย|วันที่เสนอจำหน่าย|ราคาจำหน่าย|ผู้รับซื้อ'],
    ['FA-CHK','ใบตรวจนับสินทรัพย์','Physical Inventory','วันที่ตรวจนับ|คณะกรรมการ|ผลต่างและข้อสังเกต'],
    ['FA-LBL','ป้ายรหัสสินทรัพย์','Asset Label']
  ],
  tax: [
    ['VAT-S','รายงานภาษีขาย','Output VAT'],['VAT-P','รายงานภาษีซื้อ','Input VAT'],
    ['PP30','สรุปข้อมูลประกอบ ภ.พ.30','VAT Summary'],
    ['VAT-REC','กระทบยอดภาษีซื้อและขาย','VAT Reconciliation','คำอธิบายผลต่าง'],
    ['WHT50','หนังสือรับรองหัก ณ ที่จ่าย 50 ทวิ','Withholding Tax Certificate'],
    ['PND3','สรุป ภ.ง.ด.3','PND 3 Summary'],['PND3-ATT','ใบแนบ ภ.ง.ด.3','PND 3 Details'],
    ['PND53','สรุป ภ.ง.ด.53','PND 53 Summary'],['PND53-ATT','ใบแนบ ภ.ง.ด.53','PND 53 Details'],
    ['WHT-IN','ทะเบียนภาษีที่ถูกหัก ณ ที่จ่าย','Withholding Tax Receivable'],
    ['WHT-OUT','ทะเบียนภาษีหัก ณ ที่จ่ายฝั่งจ่าย','Withholding Tax Payable','วันที่นำส่ง|เลขที่ใบเสร็จนำส่ง'],
    ['TAX-PAY','ใบขออนุมัติชำระภาษี','Tax Payment Request','ประเภทภาษี|ยอดขออนุมัติ|กำหนดชำระ|วิธีชำระ|เลขอ้างอิง']
  ],
  journals: [
    ['JV','ใบสำคัญการลงบัญชี','Journal Voucher'],
    ['GJ','สมุดรายวันทั่วไป','General Journal'],['SJ','สมุดรายวันขาย','Sales Journal'],
    ['PJ','สมุดรายวันซื้อ','Purchase Journal'],['CRJ','สมุดรายวันรับเงิน','Cash Receipts'],
    ['CPJ','สมุดรายวันจ่ายเงิน','Cash Payments'],['GL','บัญชีแยกประเภททั่วไป','General Ledger'],
    ['AJV','ใบสำคัญปรับปรุงบัญชี','Adjusting Entry','เหตุผลการปรับปรุง|เอกสารอ้างอิง'],
    ['RJV','ใบสำคัญกลับรายการบัญชี','Reversing Entry','เลขที่รายการเดิม|เหตุผลการกลับรายการ'],
    ['CJV','ใบสำคัญปิดบัญชี','Closing Entry','งวดที่ปิด|บัญชีรับโอน'],
    ['CLOSE','ใบตรวจสอบและอนุมัติปิดงวด','Period Close Checklist','ผลตรวจยอดธนาคาร|ผลตรวจลูกหนี้และเจ้าหนี้|ผลตรวจภาษี|ผลตรวจค่าเสื่อมราคา|ผลตรวจงบทดลอง|ข้อยกเว้น'],
    ['GL-REC','ใบกระทบยอดบัญชี','Account Reconciliation','แหล่งข้อมูลเทียบยอด|ยอดตามเอกสารภายนอก|รายการปรับปรุง|ผลต่างคงเหลือ']
  ],
  statements: [
    ['TB','งบทดลอง','Trial Balance'],['TB-ADJ','งบทดลองหลังปรับปรุง','Adjusted Trial Balance','เลขที่ใบปรับปรุงที่บันทึกแล้ว|ผู้ตรวจสอบความครบถ้วน'],
    ['PL','งบกำไรขาดทุน','Profit and Loss'],['BS','งบแสดงฐานะการเงิน','Balance Sheet'],
    ['CF','งบกระแสเงินสด','Cash Flows','การจำแนกกิจกรรมและคำอธิบาย'],
    ['EQ','งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ','Changes in Equity','คำอธิบายรายการเปลี่ยนแปลง'],
    ['PL-COMP','งบกำไรขาดทุนเปรียบเทียบ','Comparative Profit and Loss'],
    ['BS-COMP','งบแสดงฐานะการเงินเปรียบเทียบ','Comparative Balance Sheet'],
    ['PL-PROJ','กำไรขาดทุนรายโครงการ / สัญญา','Project and Contract Profit and Loss','รายละเอียดค่าวัสดุ|รายละเอียดค่าแรง|รายละเอียดค่าจ้างเหมาช่วง'],
    ['FS-NOTE','หมายเหตุประกอบงบการเงิน','Notes to Financial Statements','ข้อมูลทั่วไป|นโยบายบัญชี|รายละเอียดประกอบงบ|ภาระผูกพัน|เหตุการณ์ภายหลังรอบบัญชี'],
    ['FS-SUM','สรุปผลประกอบการสำหรับผู้บริหาร','Executive Summary','ประเด็นสำคัญ|ข้อเสนอแนะ']
  ]
};
module.exports = Object.entries(catalog).flatMap(([group, rows]) =>
  rows.map(([id, title, en, fields]) => ({
    id, title, en, group, category: groups[group], fields: fields ? fields.split('|') : []
  }))
);
