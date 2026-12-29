const saleTypes = ['QT', 'SO', 'BL', 'IV', 'TX', 'RC', 'CN', 'DN', 'CUSTOM'];
const purchaseTypes = ['DO', 'PR', 'PO', 'WO', 'GR', 'ISS', 'EXP', 'EXP_CN', 'PV', 'PCV', 'ADV', 'JV'];
const slots = ['full', 'left', 'right'];
const tableAlignments = ['left', 'center', 'right'];
const blocks = [
  { id: 'logo', label: 'โลโก้บริษัท', slot: 'full' },
  { id: 'company', label: 'ข้อมูลบริษัท', slot: 'left' },
  { id: 'title', label: 'หัวเรื่องเอกสาร', slot: 'right' },
  { id: 'customer', label: 'ข้อมูลลูกค้า / คู่ค้า', slot: 'left' },
  { id: 'document', label: 'เลขที่และรายละเอียดเอกสาร', slot: 'right' },
  { id: 'subject', label: 'ชื่อเรื่อง / โครงการ', slot: 'full' },
  { id: 'items', label: 'ตารางรายการ', slot: 'full' },
  { id: 'notes', label: 'หมายเหตุ เงื่อนไข และช่องทางชำระเงิน', slot: 'left' },
  { id: 'totals', label: 'สรุปยอด', slot: 'right' },
  { id: 'extra', label: 'ช่องข้อมูลเพิ่มเติม', slot: 'full' },
  { id: 'signatures', label: 'ลายเซ็นและตราประทับ', slot: 'full' },
  { id: 'footer', label: 'ข้อความท้ายเอกสาร', slot: 'full' }
];
const saleColumns = ['ลำดับ', 'รายการ / รายละเอียด', 'จำนวน', 'หน่วย', 'ราคา/หน่วย', 'ส่วนลด', 'จำนวนเงิน'];
const purchaseColumns = ['ลำดับ', 'รายการ / รายละเอียด', 'จำนวน', 'หน่วย', 'ราคา/หน่วย', 'จำนวนเงิน'];
const columnsByType = {
  DO: ['ลำดับ', 'รายการ / รายละเอียด', 'จำนวนสั่ง', 'จำนวนส่ง', 'หน่วย'],
  GR: ['ลำดับ', 'รายการ / รายละเอียด', 'จำนวนสั่ง', 'จำนวนรับ', 'หน่วย', 'ต้นทุน/หน่วย', 'มูลค่า'],
  PV: ['ลำดับ', 'ใบแจ้งหนี้ / เอกสาร', 'ยอดทั้งสิ้น', 'ยอดชำระ', 'หัก ณ ที่จ่าย'],
  JV: ['ลำดับ', 'รหัสบัญชี', 'ชื่อบัญชี / รายละเอียด', 'เดบิต', 'เครดิต']
};

const reportTypes = [...require('./accountingForms'), ...require('./operationForms')]
  .map(f => f.id).filter(id => !['FA-LBL','WHT50'].includes(id));
const pageTypes = ['ERP-PAGE', 'PERIOD-PAGE', 'FS-PAGE', 'ENTRY-PAGE', 'CHEQUE-PAGE'];
const schema = {
  reportTypes, pageTypes,
  saleTypes, purchaseTypes, slots, tableAlignments, blocks, saleColumns, purchaseColumns, columnsByType,
  saleWidths: [6, 34, 9, 8, 14, 13, 16],
  minTableWidth: 55,
  minColumnWidth: 4
};

function normalizeStyleExtras(value) {
  const out = {};
  if (value.margins != null) {
    if (typeof value.margins !== 'object' || Array.isArray(value.margins)) {
      throw new Error('ข้อมูลระยะขอบกระดาษไม่ถูกต้อง');
    }
    const m = {};
    for (const k of ['top', 'bottom', 'left', 'right']) {
      const n = Number(value.margins[k]);
      if (!Number.isFinite(n) || n < 0 || n > 60) {
        throw new Error('ระยะขอบกระดาษต้องอยู่ระหว่าง 0 - 60 มม.');
      }
      m[k] = Math.round(n * 10) / 10;
    }
    out.margins = m;
  }
  if (value.typography != null) {
    if (typeof value.typography !== 'object' || Array.isArray(value.typography)) {
      throw new Error('ข้อมูลรูปแบบตัวอักษรไม่ถูกต้อง');
    }
    const t = {};
    if (value.typography.fontSize != null && value.typography.fontSize !== '') {
      const fs = Number(value.typography.fontSize);
      if (!Number.isFinite(fs) || fs < 8 || fs > 22) {
        throw new Error('ขนาดตัวอักษรต้องอยู่ระหว่าง 8 - 22 px');
      }
      t.fontSize = Math.round(fs * 10) / 10;
    }
    if (value.typography.lineHeight != null && value.typography.lineHeight !== '') {
      const lh = Number(value.typography.lineHeight);
      if (!Number.isFinite(lh) || lh < 1.0 || lh > 2.4) {
        throw new Error('ระยะห่างบรรทัดต้องอยู่ระหว่าง 1.0 - 2.4');
      }
      t.lineHeight = Math.round(lh * 100) / 100;
    }
    if (Object.keys(t).length > 0) out.typography = t;
  }
  return out;
}

function normalizePrintLayout(value, docType, paperSize) {
  if (value == null) return null;
  if (!['A4', 'A5'].includes(paperSize)) {
    throw new Error('การปรับผังหน้าพิมพ์รองรับกระดาษ A4 และ A5');
  }
  const extras = typeof value === 'object' && !Array.isArray(value) ? normalizeStyleExtras(value) : {};
  if (pageTypes.includes(docType)) {
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('ข้อมูลผังหน้าพิมพ์ไม่ถูกต้อง');
    if (Object.keys(extras).length === 0) return null;
    return { version: 3, ...extras };
  }
  let report;
  if (reportTypes.includes(docType) && (docType !== 'JV' || value.report)) {
    const { orientation, titleSide, fieldsAt, density } = value.report || {};
    if (!['auto','portrait','landscape'].includes(orientation) ||
        !['left','right'].includes(titleSide) || !['top','bottom'].includes(fieldsAt) ||
        !['compact','normal','roomy'].includes(density) || value.version !== (docType === 'JV' ? 1 : 2)) {
      throw new Error('ข้อมูลผังรายงานไม่ถูกต้อง');
    }
    report = { orientation, titleSide, fieldsAt, density };
    if (docType !== 'JV') return { version: 2, report, ...extras };
  }
  if (!saleTypes.includes(docType) && !purchaseTypes.includes(docType)) {
    throw new Error('ประเภทเอกสารนี้ยังไม่รองรับการปรับผังหน้าพิมพ์');
  }
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('ข้อมูลผังหน้าพิมพ์ไม่ถูกต้อง');
  // Allow saving margins/typography alone without custom block layout
  if (!value.blocks && Object.keys(extras).length > 0 && (value.version === 1 || value.version === 3)) {
    return { version: 3, ...extras };
  }
  const invalid = () => new Error('ข้อมูลผังหน้าพิมพ์ไม่ถูกต้อง');
  if (value.version !== 1) throw invalid();
  if (!Array.isArray(value.blocks) || value.blocks.length !== blocks.length) throw invalid();
  const ids = new Set();
  for (const block of value.blocks) {
    if (!block || !blocks.some(({ id }) => id === block.id) || ids.has(block.id) ||
        !slots.includes(block.slot) || (block.id === 'items' && block.slot !== 'full')) throw invalid();
    ids.add(block.id);
  }
  if (!Number.isInteger(value.tableWidth) || value.tableWidth < schema.minTableWidth ||
      value.tableWidth > 100 || !tableAlignments.includes(value.tableAlign)) throw invalid();
  const { columns } = value;
  const expected = (columnsByType[docType] || (saleTypes.includes(docType) ? saleColumns : purchaseColumns)).length;
  if (!Array.isArray(columns) || columns.length !== expected ||
      !columns.every((width) => Number.isInteger(width) && width >= schema.minColumnWidth) ||
      columns.reduce((sum, width) => sum + width, 0) !== 100) throw invalid();
  return {
    version: 1,
    ...(report ? { report } : {}),
    ...extras,
    blocks: value.blocks.map(({ id, slot }) => ({ id, slot })),
    tableWidth: value.tableWidth,
    tableAlign: value.tableAlign,
    columns: [...columns]
  };
}

module.exports = { schema, normalizePrintLayout };
