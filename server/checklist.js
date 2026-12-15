const CHECKLIST_ITEMS = [
  // ระยะที่ 1: เอกสารเริ่มต้นสัญญา
  { key: 'แจ้งมาลงนามในสัญญาซื้อขายคอมพิวเตอร์', label: 'หนังสือแจ้งมาลงนามในสัญญาซื้อขายคอมพิวเตอร์', phase: 1, required: false },
  { key: 'สัญญา', label: 'สัญญา (สัญญาซื้อขาย / เช่า / จ้าง)', phase: 1, required: true, altKey: 'ใบสั่งซื้อ / ใบสั่งจ้าง (PO)' },
  { key: 'ใบสั่งซื้อ / ใบสั่งจ้าง (PO)', label: 'ใบสั่งซื้อ / ใบสั่งจ้าง (PO)', phase: 1, required: false, altFor: 'สัญญา' },
  { key: 'ใบเสร็จรับเงินค้ำประกัน', label: 'ใบเสร็จรับเงินค้ำประกัน', phase: 1, requiredByGuarantee: 'เงินสด' },
  { key: 'หนังสือค้ำประกัน LG', label: 'หนังสือค้ำประกัน LG', phase: 1, requiredByGuarantee: 'หนังสือค้ำประกัน (LG)' },
  { key: 'เอกสารแนบท้ายสัญญา', label: 'เอกสารแนบท้ายสัญญา / ผนวก', phase: 1, required: true },
  { key: 'ใบเสนอราคา (Quotation)', label: 'ใบเสนอราคา (Quotation)', phase: 1, required: false },
  { key: 'สเปค', label: 'สเปค (Spec / TOR)', phase: 1, required: false },
  { key: 'แคตตาล็อค', label: 'แคตตาล็อค (Catalog / Datasheet)', phase: 1, required: false },
  { key: 'หลักฐานชำระอากรแสตมป์ (อ.ส.4ข)', label: 'หลักฐานชำระอากรแสตมป์ (อ.ส.4ข)', phase: 1, required: false },

  // ระยะที่ 2: เอกสารส่งมอบ ตรวจรับ และการเงิน
  { key: 'ใบส่งของ / ใบส่งมอบงาน', label: 'ใบส่งของ / ใบส่งมอบงาน', phase: 2, required: false },
  { key: 'รูปถ่ายส่งมอบ / ติดตั้งหน้างาน & Serial Number', label: 'รูปถ่ายส่งมอบ / ติดตั้งหน้างาน & Serial Number', phase: 2, required: false },
  { key: 'ใบตรวจรับพัสดุ / ใบตรวจรับงานจ้าง', label: 'ใบตรวจรับพัสดุ / ใบตรวจรับงานจ้าง', phase: 2, required: false },
  { key: 'ใบแจ้งหนี้ / ใบกำกับภาษี / ใบเสร็จรับเงิน', label: 'ใบแจ้งหนี้ / ใบกำกับภาษี / ใบเสร็จรับเงิน', phase: 2, required: false },
  { key: 'หนังสือแก้ไขเพิ่มเติมสัญญา / ขยายเวลาส่งมอบ', label: 'หนังสือแก้ไขเพิ่มเติมสัญญา / ขยายเวลาส่งมอบ', phase: 2, required: false },
  { key: 'หนังสือขอคืนหลักประกัน / หลักฐานรับคืน', label: 'หนังสือขอคืนหลักประกัน / หลักฐานรับคืน', phase: 2, required: false }
];

function parseJsonSafe(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function evaluateContractChecklist(contract = {}, attachments = [], overrideChecklist = null) {
  const saved = overrideChecklist || parseJsonSafe(contract.checklist_json, {});
  const itemsState = saved.items || saved || {};
  const customItems = Array.isArray(saved.customItems) ? saved.customItems : [];
  const sections = parseJsonSafe(contract.doc_sections_json, []);
  const sectionTypes = new Set(sections.map((s) => s.doc_type));
  const attTypes = new Set((attachments || []).map((a) => a.doc_type));

  const resolved = {};
  for (const item of CHECKLIST_ITEMS) {
    const cur = itemsState[item.key] || {};
    let status = cur.status || 'pending';
    if (attTypes.has(item.key)) {
      status = 'uploaded';
    } else if (status === 'pending' && sectionTypes.has(item.key)) {
      status = 'in_main_pdf';
    }
    resolved[item.key] = { status, note: cur.note || '' };
  }

  const isSatisfied = (key) => {
    const st = resolved[key]?.status;
    return st === 'uploaded' || st === 'in_main_pdf' || st === 'na';
  };

  const missingRequired = [];
  const hasContractOrPo = isSatisfied('สัญญา') || isSatisfied('ใบสั่งซื้อ / ใบสั่งจ้าง (PO)');
  if (!hasContractOrPo) missingRequired.push('สัญญา หรือ ใบสั่งซื้อ (PO)');

  if (!isSatisfied('เอกสารแนบท้ายสัญญา')) missingRequired.push('เอกสารแนบท้ายสัญญา');

  if (contract.guarantee_type === 'เงินสด' && !isSatisfied('ใบเสร็จรับเงินค้ำประกัน')) {
    missingRequired.push('ใบเสร็จรับเงินค้ำประกัน');
  }
  if (contract.guarantee_type === 'หนังสือค้ำประกัน (LG)' && !isSatisfied('หนังสือค้ำประกัน LG')) {
    missingRequired.push('หนังสือค้ำประกัน LG');
  }

  const phase1Items = CHECKLIST_ITEMS.filter((i) => i.phase === 1);
  const phase2Items = CHECKLIST_ITEMS.filter((i) => i.phase === 2);
  const phase1Done = phase1Items.filter((i) => isSatisfied(i.key)).length;
  const phase2Done = phase2Items.filter((i) => isSatisfied(i.key)).length;

  const hasCoreFields = Boolean(contract.contract_no && contract.agency && Number(contract.contract_value) > 0 && contract.sign_date);
  const completeness_status = missingRequired.length === 0 && hasCoreFields ? 'สมบูรณ์' : 'ยังไม่สมบูรณ์';

  return {
    completeness_status,
    missingRequired,
    hasCoreFields,
    phase1Done,
    phase1Total: phase1Items.length,
    phase2Done,
    phase2Total: phase2Items.length,
    items: resolved,
    customItems
  };
}

module.exports = {
  CHECKLIST_ITEMS,
  evaluateContractChecklist
};
