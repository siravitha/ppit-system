const { db, getSetting, setSetting, logActivity } = require('./db');
const { authenticate } = require('./auth');

const DEFAULT_SYSTEM_OPTIONS = {
  units: ['เครื่อง', 'ชุด', 'ชิ้น', 'อัน', 'กล่อง', 'แพ็ก', 'งาน', 'เดือน', 'ปี', 'License', 'User', 'เมตร', 'จุด'],
  sale_terms: [
    'ชำระเงินสด 100% ก่อนส่งมอบสินค้า/บริการ',
    'เครดิต 30 วัน นับจากวันที่ส่งมอบและวางบิลเรียบร้อย',
    'มัดจำ 50% เมื่อสั่งซื้อ และชำระส่วนที่เหลือ 50% เมื่อส่งมอบงาน',
    'ชำระค่าบริการรายเดือนภายใน 15 วัน หลังได้รับใบแจ้งหนี้'
  ],
  delivery_methods: [
    'รถบริษัทจัดส่ง',
    'ขนส่งเอกชน (Kerry / Flash / J&T / Nim)',
    'ลูกค้ารับสินค้าเองที่สำนักงานใหญ่',
    'ส่งมอบและติดตั้งหน้างาน'
  ],
  expense_categories: [
    'ค่าซื้อสินค้าเพื่อขาย',
    'ค่าจ้างเหมาช่วง / Subcontract',
    'ค่าขนส่ง / ไปรษณีย์',
    'ค่าน้ำมัน / ค่าเดินทาง',
    'ค่าสาธารณูปโภค (ไฟฟ้า/น้ำ/อินเทอร์เน็ต)',
    'ค่าเช่าสำนักงาน / อุปกรณ์',
    'ค่าซ่อมบำรุง',
    'ค่าบริการคลาวด์ / ซอฟต์แวร์'
  ],
  payment_methods: ['โอนเข้าบัญชีเจ้าหนี้', 'เงินสด', 'เช็คสั่งจ่าย', 'บัตรเครดิต', 'เงินสดย่อย'],
  stock_reasons: [
    'เบิกใช้งานโครงการ',
    'ส่งซ่อม / เคลมสินค้า',
    'สินค้าชำรุด / สูญหาย',
    'ปรับยอดตรวจนับประจำปี',
    'โอนย้ายระหว่างสาขา/คลัง'
  ],
  bank_names: [
    'ธนาคารกสิกรไทย (KBANK)',
    'ธนาคารไทยพาณิชย์ (SCB)',
    'ธนาคารกรุงเทพ (BBL)',
    'ธนาคารกรุงไทย (KTB)',
    'ธนาคารทหารไทยธนชาต (TTB)',
    'ธนาคารกรุงศรีอยุธยา (BAY)'
  ],
  asset_categories: [
    'คอมพิวเตอร์และอุปกรณ์ไอที',
    'เครื่องใช้สำนักงาน',
    'ยานพาหนะ',
    'เครื่องมือช่าง / อุปกรณ์สนาม',
    'ซอฟต์แวร์และลิขสิทธิ์'
  ],
  petty_cash_categories: [
    'ค่าทางด่วน / ที่จอดรถ',
    'ค่าน้ำมัน / เดินทาง',
    'ค่าส่งเอกสาร / ไปรษณีย์',
    'วัสดุสิ้นเปลืองหน้างาน',
    'ค่ารับรอง / อาหาร'
  ],
  employee_positions: [
    'กรรมการผู้จัดการ',
    'ผู้จัดการโครงการ',
    'วิศวกรระบบ',
    'เจ้าหน้าที่ฝ่ายขาย',
    'เจ้าหน้าที่จัดซื้อ',
    'นักบัญชี',
    'ช่างเทคนิค',
    'ธุรการ'
  ],
  employee_departments: [
    'ฝ่ายบริหาร',
    'ฝ่ายขายและการตลาด',
    'ฝ่ายเทคนิค / วิศวกรรม',
    'ฝ่ายจัดซื้อและคลังสินค้า',
    'ฝ่ายบัญชีและการเงิน',
    'ฝ่ายธุรการ / เอกสาร'
  ],
  contract_types: [
    'สัญญาซื้อขาย',
    'สัญญาจ้างเหมา',
    'สัญญาเช่าอุปกรณ์ / ซอฟต์แวร์',
    'สัญญาบำรุงรักษา (MA)',
    'MOU / ข้อตกลงความร่วมมือ'
  ],
  guarantee_types: ['หนังสือค้ำประกันธนาคาร (LG)', 'แคชเชียร์เช็ค', 'เงินสด', 'พันธบัตรรัฐบาล'],
  incoming_channels: [
    'ไปรษณีย์ลงทะเบียน',
    'EMS / ขนส่งเอกชน',
    'อีเมล (Email)',
    'ยื่นส่งด้วยตนเอง',
    'ระบบสารบรรณอิเล็กทรอนิกส์',
    'Line / แชต'
  ]
};

function cleanList(arr) {
  return Array.from(new Set((Array.isArray(arr) ? arr : []).map((v) => String(v || '').trim()).filter(Boolean)));
}

function loadSystemMasterOptions() {
  let saved = {};
  try {
    const raw = getSetting('system_master_options', '');
    if (raw) saved = JSON.parse(raw) || {};
  } catch {
    saved = {};
  }
  const out = {};
  for (const [key, defaults] of Object.entries(DEFAULT_SYSTEM_OPTIONS)) {
    out[key] = cleanList(Array.isArray(saved[key]) ? saved[key] : defaults);
  }
  return out;
}

function registerMasterOptionsRoutes(app) {
  app.get('/api/master-options', authenticate, (req, res) => {
    res.json({ ok: true, options: loadSystemMasterOptions() });
  });

  app.put('/api/master-options/:groupKey', authenticate, (req, res) => {
    const user = req.user;
    const canWrite = Boolean(
      user && (user.role === 'admin' || user.permissions?.can_write_sale || user.permissions?.can_write)
    );
    if (!canWrite) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์แก้ไขตัวเลือกระบบ' });
    }
    const groupKey = String(req.params.groupKey || '').trim();
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SYSTEM_OPTIONS, groupKey)) {
      return res.status(400).json({ error: `ไม่พบหมวดตัวเลือก: ${groupKey}` });
    }
    const items = cleanList(req.body?.items);
    const current = loadSystemMasterOptions();
    const next = { ...current, [groupKey]: items };
    setSetting('system_master_options', JSON.stringify(next));
    logActivity(user, 'UPDATE', 'settings', null, `อัปเดตตัวเลือก dropdown (${groupKey})`, req);
    res.json({ ok: true, groupKey, items, options: next });
  });
}

module.exports = {
  DEFAULT_SYSTEM_OPTIONS,
  loadSystemMasterOptions,
  registerMasterOptionsRoutes
};
