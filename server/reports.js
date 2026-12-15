const ExcelJS = require('exceljs');
const { db, getSetting, contractRefSortExpr } = require('./db');
const { authenticate, authenticateDownload, requirePermission } = require('./auth');

function daysBetween(fromIso, toIso) {
  if (!fromIso || !toIso) return null;
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function buildContractWhere(q = {}) {
  const clauses = ['1=1'];
  const params = [];

  if (q.budget_year) {
    clauses.push('budget_year = ?');
    params.push(String(q.budget_year).trim());
  }
  if (q.agency) {
    clauses.push('agency LIKE ?');
    params.push(`%${String(q.agency).trim()}%`);
  }
  if (q.contract_type) {
    clauses.push('contract_type = ?');
    params.push(String(q.contract_type).trim());
  }
  if (q.responsible_person) {
    clauses.push('responsible_person = ?');
    params.push(String(q.responsible_person).trim());
  }
  if (q.date_from) {
    clauses.push("(sign_date = '' OR sign_date >= ?)");
    params.push(String(q.date_from).trim());
  }
  if (q.date_to) {
    clauses.push("(sign_date = '' OR sign_date <= ?)");
    params.push(String(q.date_to).trim());
  }

  return { where: clauses.join(' AND '), params };
}

function generateReportsData(query = {}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const { where, params } = buildContractWhere(query);

  const contracts = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM contract_attachments a WHERE a.contract_id = c.id) AS attachment_count,
        (SELECT COUNT(*) FROM contract_installments i WHERE i.contract_id = c.id) AS installment_count
       FROM contracts c
       WHERE ${where}
       ORDER BY ${contractRefSortExpr('c')} DESC, c.id DESC`
    )
    .all(...params);

  // Facets for global filter dropdowns
  const facets = {
    years: db.prepare(`SELECT DISTINCT budget_year FROM contracts WHERE budget_year != '' ORDER BY budget_year DESC`).all().map((r) => r.budget_year),
    agencies: db.prepare(`SELECT DISTINCT agency FROM contracts WHERE agency != '' ORDER BY agency ASC`).all().map((r) => r.agency),
    types: db.prepare(`SELECT DISTINCT contract_type FROM contracts WHERE contract_type != '' ORDER BY contract_type ASC`).all().map((r) => r.contract_type),
    owners: db.prepare(`SELECT DISTINCT responsible_person FROM contracts WHERE responsible_person != '' AND responsible_person IS NOT NULL ORDER BY responsible_person ASC`).all().map((r) => r.responsible_person)
  };

  // 1. Contracts Overview (by Agency, Type, Budget Year)
  const activeNonCancelled = contracts.filter((c) => c.status !== 'ยกเลิก');
  const byAgencyMap = new Map();
  const byTypeMap = new Map();
  const byYearMap = new Map();

  for (const c of activeNonCancelled) {
    const val = Number(c.contract_value) || 0;
    const ag = c.agency || 'ไม่ระบุ';
    const tp = c.contract_type || 'ไม่ระบุ';
    const yr = c.budget_year || 'ไม่ระบุ';

    if (!byAgencyMap.has(ag)) byAgencyMap.set(ag, { name: ag, count: 0, total_value: 0 });
    byAgencyMap.get(ag).count += 1;
    byAgencyMap.get(ag).total_value += val;

    if (!byTypeMap.has(tp)) byTypeMap.set(tp, { name: tp, count: 0, total_value: 0 });
    byTypeMap.get(tp).count += 1;
    byTypeMap.get(tp).total_value += val;

    if (!byYearMap.has(yr)) byYearMap.set(yr, { name: yr, count: 0, total_value: 0 });
    byYearMap.get(yr).count += 1;
    byYearMap.get(yr).total_value += val;
  }

  const contracts_overview = {
    total_count: contracts.length,
    active_count: activeNonCancelled.length,
    cancelled_count: contracts.length - activeNonCancelled.length,
    total_value: activeNonCancelled.reduce((s, c) => s + (Number(c.contract_value) || 0), 0),
    by_agency: Array.from(byAgencyMap.values()).sort((a, b) => b.count - a.count || b.total_value - a.total_value),
    by_type: Array.from(byTypeMap.values()).sort((a, b) => b.count - a.count),
    by_year: Array.from(byYearMap.values()).sort((a, b) => String(b.name).localeCompare(String(a.name)))
  };

  // 2. Guarantee Control Report
  const withGuarantee = contracts.filter((c) => c.guarantee_type && c.guarantee_type !== 'ไม่มี');
  const guaranteeRows = withGuarantee.map((c) => {
    const readyToReturn =
      c.guarantee_status === 'วางค้ำอยู่' && c.warranty_end_date && c.warranty_end_date <= todayIso;
    return {
      id: c.id,
      ref_no: c.ref_no,
      contract_no: c.contract_no,
      agency: c.agency,
      guarantee_type: c.guarantee_type,
      guarantee_amount: Number(c.guarantee_amount) || 0,
      guarantee_book_no: c.guarantee_book_no || '',
      guarantee_no: c.guarantee_no || '',
      guarantee_bank: c.guarantee_bank || '',
      guarantee_status: c.guarantee_status || 'ไม่มี',
      warranty_end_date: c.warranty_end_date || '',
      guarantee_return_date: c.guarantee_return_date || '',
      ready_to_return: !!readyToReturn
    };
  });

  const guarantee_control = {
    total_count: guaranteeRows.length,
    held_count: guaranteeRows.filter((g) => g.guarantee_status === 'วางค้ำอยู่').length,
    held_amount: guaranteeRows.filter((g) => g.guarantee_status === 'วางค้ำอยู่').reduce((s, g) => s + g.guarantee_amount, 0),
    ready_count: guaranteeRows.filter((g) => g.ready_to_return).length,
    requested_count: guaranteeRows.filter((g) => g.guarantee_status === 'ทำเรื่องขอคืนแล้ว').length,
    returned_amount: guaranteeRows.filter((g) => g.guarantee_status === 'ได้รับคืนแล้ว').reduce((s, g) => s + g.guarantee_amount, 0),
    rows: guaranteeRows
  };

  // 3. Delivery, Inspection & Payment Tracking
  const deliveryRows = activeNonCancelled.map((c) => {
    let stage = 'รอดำเนินการ';
    if (c.payment_status === 'รับเงินครบแล้ว') stage = 'รับเงินครบแล้ว';
    else if (c.inspection_date) stage = 'ตรวจรับแล้ว (รอวางบิล/รับเงิน)';
    else if (c.actual_delivery_date) stage = 'ส่งมอบแล้ว (รอตรวจรับ)';
    else if (c.delivery_date && c.delivery_date < todayIso) stage = 'เลยกำหนดส่งมอบ';
    else if (c.delivery_date) stage = 'รอส่งมอบตามกำหนด';

    return {
      id: c.id,
      ref_no: c.ref_no,
      contract_no: c.contract_no,
      agency: c.agency,
      contract_value: Number(c.contract_value) || 0,
      delivery_date: c.delivery_date || '',
      actual_delivery_date: c.actual_delivery_date || '',
      inspection_date: c.inspection_date || '',
      payment_status: c.payment_status || 'ยังไม่วางบิล',
      stage
    };
  });

  const delivery_payment = {
    total_count: deliveryRows.length,
    overdue_delivery: deliveryRows.filter((r) => r.stage === 'เลยกำหนดส่งมอบ').length,
    pending_inspection: deliveryRows.filter((r) => r.stage === 'ส่งมอบแล้ว (รอตรวจรับ)').length,
    pending_payment_value: deliveryRows
      .filter((r) => r.payment_status !== 'รับเงินครบแล้ว')
      .reduce((s, r) => s + r.contract_value, 0),
    collected_value: deliveryRows
      .filter((r) => r.payment_status === 'รับเงินครบแล้ว')
      .reduce((s, r) => s + r.contract_value, 0),
    rows: deliveryRows
  };

  // 4. Billing / Rental Installments Schedule
  const filteredContractIds = new Set(contracts.map((c) => c.id));
  const allInstallments = db
    .prepare(
      `SELECT i.*, c.ref_no, c.contract_no, c.agency, c.contract_type
       FROM contract_installments i
       JOIN contracts c ON i.contract_id = c.id
       WHERE c.status != 'ยกเลิก'
       ORDER BY i.due_date ASC, i.installment_no ASC`
    )
    .all()
    .filter((i) => filteredContractIds.has(i.contract_id));

  const byMonthMap = new Map();
  for (const inst of allInstallments) {
    const ym = inst.due_date ? inst.due_date.slice(0, 7) : 'ไม่ระบุเดือน';
    if (!byMonthMap.has(ym)) byMonthMap.set(ym, { month: ym, total_amount: 0, paid_amount: 0, pending_amount: 0, count: 0 });
    const entry = byMonthMap.get(ym);
    const amt = Number(inst.amount) || 0;
    entry.count += 1;
    entry.total_amount += amt;
    if (inst.status === 'รับเงินแล้ว') entry.paid_amount += amt;
    else entry.pending_amount += amt;
  }

  const billing_schedule = {
    total_installments: allInstallments.length,
    total_amount: allInstallments.reduce((s, i) => s + (Number(i.amount) || 0), 0),
    paid_amount: allInstallments.filter((i) => i.status === 'รับเงินแล้ว').reduce((s, i) => s + (Number(i.amount) || 0), 0),
    pending_amount: allInstallments.filter((i) => i.status !== 'รับเงินแล้ว').reduce((s, i) => s + (Number(i.amount) || 0), 0),
    by_month: Array.from(byMonthMap.values()),
    rows: allInstallments
  };

  // 5. Sarabun Summary (Incoming + Outgoing)
  let outWhere = '1=1';
  const outParams = [];
  if (query.date_from) {
    outWhere += ' AND doc_date >= ?';
    outParams.push(String(query.date_from).trim());
  }
  if (query.date_to) {
    outWhere += ' AND doc_date <= ?';
    outParams.push(String(query.date_to).trim());
  }
  const outgoingDocs = db.prepare(`SELECT * FROM outgoing_documents WHERE ${outWhere}`).all(...outParams);
  const incomingDocs = db.prepare(`SELECT * FROM incoming_documents`).all();
  const categories = db.prepare(`SELECT code, name FROM outgoing_categories ORDER BY id ASC`).all();

  const byCatMap = new Map();
  for (const cat of categories) {
    byCatMap.set(cat.name, { code: cat.code, category: cat.name, total: 0, approved: 0, pending: 0, voided: 0 });
  }
  for (const d of outgoingDocs) {
    if (!byCatMap.has(d.category)) {
      byCatMap.set(d.category, { code: '-', category: d.category, total: 0, approved: 0, pending: 0, voided: 0 });
    }
    const row = byCatMap.get(d.category);
    row.total += 1;
    if (d.voided_at || d.status === 'ยกเลิก') row.voided += 1;
    else if (d.approval_status === 'อนุมัติแล้ว') row.approved += 1;
    else row.pending += 1;
  }

  const sarabun_summary = {
    outgoing_total: outgoingDocs.length,
    outgoing_approved: outgoingDocs.filter((d) => !d.voided_at && d.approval_status === 'อนุมัติแล้ว').length,
    outgoing_pending: outgoingDocs.filter((d) => !d.voided_at && d.approval_status !== 'อนุมัติแล้ว').length,
    outgoing_voided: outgoingDocs.filter((d) => !!d.voided_at || d.status === 'ยกเลิก').length,
    incoming_total: incomingDocs.length,
    incoming_unreplied: incomingDocs.filter((i) => i.status === 'รับเข้า' || i.status === 'กำลังดำเนินการ').length,
    by_category: Array.from(byCatMap.values()),
    unreplied_incoming: incomingDocs.filter((i) => i.status === 'รับเข้า' || i.status === 'กำลังดำเนินการ')
  };

  // 6. Staff & Signatory Performance
  const employees = db.prepare(`SELECT * FROM employees ORDER BY is_approver DESC, id ASC`).all();
  const ownerStatsMap = new Map();
  for (const c of activeNonCancelled) {
    const owner = c.responsible_person || 'ยังไม่ระบุผู้รับผิดชอบ';
    if (!ownerStatsMap.has(owner)) ownerStatsMap.set(owner, { name: owner, contract_count: 0, contract_value: 0 });
    ownerStatsMap.get(owner).contract_count += 1;
    ownerStatsMap.get(owner).contract_value += Number(c.contract_value) || 0;
  }

  const empStats = employees.map((e) => ({
    id: e.id,
    emp_code: e.emp_code,
    full_name: e.full_name,
    position: e.position,
    is_creator: !!e.is_creator,
    is_approver: !!e.is_approver,
    created_docs: outgoingDocs.filter((d) => d.creator_employee_id === e.id).length,
    approved_docs: outgoingDocs.filter((d) => d.approver_employee_id === e.id && d.approval_status === 'อนุมัติแล้ว').length
  }));

  const staff_performance = {
    by_contract_owner: Array.from(ownerStatsMap.values()).sort((a, b) => b.contract_count - a.contract_count),
    by_employee: empStats
  };

  // 7. Penalty Risk Report (สัญญาที่เสี่ยงหรือเกิดค่าปรับส่งมอบล่าช้า)
  const penaltyRows = [];
  for (const c of activeNonCancelled) {
    if (!c.delivery_date) continue;
    const endCheck = c.actual_delivery_date || todayIso;
    const lateDays = daysBetween(c.delivery_date, endCheck);
    const nearDays = c.actual_delivery_date ? null : daysBetween(todayIso, c.delivery_date);

    if (lateDays > 0 || (nearDays !== null && nearDays <= 14)) {
      const rate = Number(c.penalty_rate) || 0;
      const val = Number(c.contract_value) || 0;
      const dailyPenalty = rate > 0 && val > 0 ? (val * rate) / 100 : 0;
      const estimatedPenalty = lateDays > 0 ? dailyPenalty * lateDays : 0;

      penaltyRows.push({
        id: c.id,
        ref_no: c.ref_no,
        contract_no: c.contract_no,
        agency: c.agency,
        contract_value: val,
        delivery_date: c.delivery_date,
        actual_delivery_date: c.actual_delivery_date || '',
        penalty_rate: rate,
        late_days: lateDays > 0 ? lateDays : 0,
        days_left: nearDays !== null && nearDays >= 0 ? nearDays : 0,
        daily_penalty: dailyPenalty,
        estimated_penalty: estimatedPenalty,
        risk_level: lateDays > 0 ? 'เกิดค่าปรับแล้ว' : nearDays <= 3 ? 'เสี่ยงสูง (<= 3 วัน)' : 'เฝ้าระวัง (<= 14 วัน)'
      });
    }
  }
  penaltyRows.sort((a, b) => b.late_days - a.late_days || a.days_left - b.days_left);

  const penalty_risk = {
    total_at_risk: penaltyRows.length,
    already_late_count: penaltyRows.filter((r) => r.late_days > 0).length,
    total_estimated_penalty: penaltyRows.reduce((s, r) => s + r.estimated_penalty, 0),
    rows: penaltyRows
  };

  // 8. Data & Folder Completeness Audit
  const incompleteRows = [];
  for (const c of contracts) {
    const missing = [];
    if (!c.contract_value || Number(c.contract_value) <= 0) missing.push('มูลค่าสัญญา');
    if (!c.sign_date) missing.push('วันทำสัญญา');
    if (!c.delivery_date) missing.push('วันส่งมอบ');
    if (!c.warranty_end_date) missing.push('วันหมดประกัน');
    if (!c.responsible_person) missing.push('ผู้รับผิดชอบ');
    if (!c.file_path) missing.push('ไฟล์สัญญา PDF');

    if (missing.length > 0) {
      incompleteRows.push({
        id: c.id,
        ref_no: c.ref_no,
        contract_no: c.contract_no,
        agency: c.agency,
        missing_count: missing.length,
        missing_fields: missing
      });
    }
  }

  const completeness_audit = {
    total_contracts: contracts.length,
    complete_count: contracts.length - incompleteRows.length,
    incomplete_count: incompleteRows.length,
    completion_pct: contracts.length ? Math.round(((contracts.length - incompleteRows.length) / contracts.length) * 100) : 100,
    rows: incompleteRows
  };

  // 9. Approval SLA Report (ประสิทธิภาพการอนุมัติเอกสารออก)
  const empNameMap = new Map(employees.map((e) => [e.id, e.full_name]));
  const slaDocs = outgoingDocs.filter(
    (d) => !d.voided_at && d.status !== 'ยกเลิก' && ['รออนุมัติ', 'อนุมัติแล้ว', 'ส่งกลับแก้ไข'].includes(d.approval_status)
  );
  const approverMap = new Map();
  let sumHours = 0;
  let countHours = 0;
  const slaRows = slaDocs.map((d) => {
    const startMs = Date.parse(String(d.created_at || `${d.doc_date || todayIso} 09:00:00`).replace(' ', 'T'));
    const endMs = d.approved_at ? Date.parse(String(d.approved_at).replace(' ', 'T')) : Date.now();
    const diffHours = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, Math.round(((endMs - startMs) / 3600000) * 10) / 10) : 0;
    if (d.approval_status === 'อนุมัติแล้ว' && d.approved_at) {
      sumHours += diffHours;
      countHours += 1;
    }
    const approverName = empNameMap.get(d.approver_employee_id) || d.approver_name || 'ยังไม่ระบุผู้อนุมัติ';
    if (!approverMap.has(approverName)) {
      approverMap.set(approverName, { approver_name: approverName, approved_count: 0, pending_count: 0, rejected_count: 0, total_hours: 0, timed_count: 0 });
    }
    const ap = approverMap.get(approverName);
    if (d.approval_status === 'อนุมัติแล้ว') {
      ap.approved_count += 1;
      ap.total_hours += diffHours;
      ap.timed_count += 1;
    } else if (d.approval_status === 'รออนุมัติ') {
      ap.pending_count += 1;
    } else if (d.approval_status === 'ส่งกลับแก้ไข') {
      ap.rejected_count += 1;
    }
    return {
      id: d.id,
      doc_number: d.doc_number,
      doc_date: d.doc_date,
      subject: d.subject || '',
      recipient: d.recipient || '',
      approver_name: approverName,
      approval_status: d.approval_status,
      elapsed_hours: diffHours,
      elapsed_days: Math.round((diffHours / 24) * 10) / 10
    };
  });
  const approval_sla = {
    total_tracked: slaRows.length,
    approved_count: slaRows.filter((r) => r.approval_status === 'อนุมัติแล้ว').length,
    pending_count: slaRows.filter((r) => r.approval_status === 'รออนุมัติ').length,
    rejected_count: slaRows.filter((r) => r.approval_status === 'ส่งกลับแก้ไข').length,
    avg_hours: countHours > 0 ? Math.round((sumHours / countHours) * 10) / 10 : 0,
    by_approver: Array.from(approverMap.values()).map((a) => ({
      ...a,
      avg_hours: a.timed_count > 0 ? Math.round((a.total_hours / a.timed_count) * 10) / 10 : 0
    })),
    rows: slaRows
  };

  // 10. Partner Activity 360° Report
  const partners = db.prepare(`SELECT id, partner_code, name, sector, partner_role, province FROM partners WHERE is_active = 1 ORDER BY name ASC`).all();
  const partnerRows = partners
    .map((p) => {
      const pContracts = activeNonCancelled.filter((c) => c.partner_id === p.id || (!c.partner_id && c.agency === p.name));
      const pIncoming = incomingDocs.filter((d) => d.partner_id === p.id);
      const pOutgoing = outgoingDocs.filter((d) => d.partner_id === p.id);
      const activeGuarantee = pContracts
        .filter((c) => !c.guarantee_return_date && c.guarantee_status !== 'รับคืนแล้ว')
        .reduce((s, c) => s + (Number(c.guarantee_amount) || 0), 0);
      return {
        id: p.id,
        partner_code: p.partner_code,
        name: p.name,
        sector: p.sector,
        province: p.province || '-',
        contract_count: pContracts.length,
        total_contract_value: pContracts.reduce((s, c) => s + (Number(c.contract_value) || 0), 0),
        incoming_count: pIncoming.length,
        outgoing_count: pOutgoing.length,
        active_guarantee_amount: activeGuarantee
      };
    })
    .filter((r) => r.contract_count > 0 || r.incoming_count > 0 || r.outgoing_count > 0 || r.active_guarantee_amount > 0)
    .sort((a, b) => b.total_contract_value - a.total_contract_value || b.contract_count - a.contract_count);

  const partner_activity = {
    total_active_partners: partnerRows.length,
    total_value: partnerRows.reduce((s, r) => s + r.total_contract_value, 0),
    total_active_guarantee: partnerRows.reduce((s, r) => s + r.active_guarantee_amount, 0),
    rows: partnerRows
  };

  return {
    generated_at: new Date().toISOString(),
    company_name: getSetting('company_name', 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที'),
    facets,
    contracts_overview,
    guarantee_control,
    delivery_payment,
    billing_schedule,
    sarabun_summary,
    staff_performance,
    penalty_risk,
    completeness_audit,
    approval_sla,
    partner_activity
  };
}

async function buildReportExcel(reportKey, query = {}) {
  const data = generateReportsData(query);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PPIT Doc';

  let sheetTitle = 'Report';
  let headers = [];
  let rows = [];

  switch (reportKey) {
    case 'contracts_overview':
      sheetTitle = 'สรุปสัญญาตามหน่วยงาน';
      headers = ['ลำดับ', 'หน่วยงานคู่สัญญา', 'จำนวนสัญญา (ฉบับ)', 'มูลค่าสัญญารวม (บาท)'];
      rows = data.contracts_overview.by_agency.map((r, i) => [i + 1, r.name, r.count, r.total_value]);
      break;
    case 'guarantee_control':
      sheetTitle = 'ทะเบียนคุมหลักประกันสัญญา';
      headers = ['เลขที่ภายใน', 'สัญญาเลขที่', 'หน่วยงาน', 'ประเภทหลักประกัน', 'จำนวนเงิน (บาท)', 'เล่มที่', 'เลขที่ LG/ใบเสร็จ', 'ธนาคาร', 'สถานะหลักประกัน', 'วันหมดรับประกัน', 'วันที่ได้รับคืน'];
      rows = data.guarantee_control.rows.map((r) => [
        r.ref_no, r.contract_no, r.agency, r.guarantee_type, r.guarantee_amount,
        r.guarantee_book_no, r.guarantee_no, r.guarantee_bank, r.guarantee_status, r.warranty_end_date, r.guarantee_return_date
      ]);
      break;
    case 'delivery_payment':
      sheetTitle = 'ติดตามส่งมอบและรับเงิน';
      headers = ['เลขที่ภายใน', 'สัญญาเลขที่', 'หน่วยงาน', 'มูลค่า (บาท)', 'ครบกำหนดส่งมอบ', 'ส่งมอบจริง', 'วันที่ตรวจรับ', 'สถานะการรับเงิน', 'สถานะรวม'];
      rows = data.delivery_payment.rows.map((r) => [
        r.ref_no, r.contract_no, r.agency, r.contract_value, r.delivery_date,
        r.actual_delivery_date, r.inspection_date, r.payment_status, r.stage
      ]);
      break;
    case 'billing_schedule':
      sheetTitle = 'ตารางงวดงานและค่าเช่า';
      headers = ['สัญญาเลขที่', 'หน่วยงาน', 'งวดที่', 'รายละเอียดงวด', 'วันครบกำหนด', 'จำนวนเงิน (บาท)', 'สถานะ', 'วันที่รับเงิน'];
      rows = data.billing_schedule.rows.map((r) => [
        r.contract_no, r.agency, r.installment_no, r.title, r.due_date, Number(r.amount) || 0, r.status, r.paid_date || ''
      ]);
      break;
    case 'sarabun_summary':
      sheetTitle = 'สรุปงานสารบรรณ';
      headers = ['อักษรย่อ', 'หมวดหมู่หนังสือออก', 'ทั้งหมด', 'ลงนามแล้ว', 'รออนุมัติ', 'ยกเลิก (Void)'];
      rows = data.sarabun_summary.by_category.map((r) => [r.code, r.category, r.total, r.approved, r.pending, r.voided]);
      break;
    case 'staff_performance':
      sheetTitle = 'ผลงานผู้รับผิดชอบ';
      headers = ['ชื่อผู้รับผิดชอบ (ห้างฯ)', 'จำนวนสัญญา (ฉบับ)', 'มูลค่าสัญญารวม (บาท)'];
      rows = data.staff_performance.by_contract_owner.map((r) => [r.name, r.contract_count, r.contract_value]);
      break;
    case 'penalty_risk':
      sheetTitle = 'ความเสี่ยงค่าปรับล่าช้า';
      headers = ['เลขที่ภายใน', 'สัญญาเลขที่', 'หน่วยงาน', 'มูลค่า (บาท)', 'กำหนดส่งมอบ', 'ส่งมอบจริง', 'ค่าปรับ (%/วัน)', 'เกินกำหนด (วัน)', 'ค่าปรับประมาณการ (บาท)', 'ระดับความเสี่ยง'];
      rows = data.penalty_risk.rows.map((r) => [
        r.ref_no, r.contract_no, r.agency, r.contract_value, r.delivery_date,
        r.actual_delivery_date, r.penalty_rate, r.late_days, Math.round(r.estimated_penalty * 100) / 100, r.risk_level
      ]);
      break;
    case 'completeness_audit':
      sheetTitle = 'ตรวจสอบความครบถ้วนสัญญา';
      headers = ['เลขที่ภายใน', 'สัญญาเลขที่', 'หน่วยงาน', 'จำนวนข้อมูลที่ขาด', 'รายการที่ยังไม่ครบ'];
      rows = data.completeness_audit.rows.map((r) => [r.ref_no, r.contract_no, r.agency, r.missing_count, r.missing_fields.join(', ')]);
      break;
    case 'approval_sla':
      sheetTitle = 'ประสิทธิภาพการอนุมัติเอกสาร';
      headers = ['เลขที่หนังสือ', 'วันที่', 'เรื่อง', 'ผู้อนุมัติ', 'สถานะอนุมัติ', 'ระยะเวลา (ชั่วโมง)'];
      rows = data.approval_sla.rows.map((r) => [r.doc_number, r.doc_date, r.subject, r.approver_name, r.approval_status, r.elapsed_hours]);
      break;
    case 'partner_activity':
      sheetTitle = 'สรุปประวัติคู่ค้า 360';
      headers = ['รหัส', 'ชื่อคู่ค้า/หน่วยงาน', 'ภาคส่วน', 'จำนวนสัญญา', 'มูลค่าสัญญารวม', 'หนังสือรับ', 'หนังสือออก', 'หลักประกันค้างคืน'];
      rows = data.partner_activity.rows.map((r) => [
        r.partner_code, r.name, r.sector === 'government' ? 'ภาครัฐ' : 'เอกชน',
        r.contract_count, r.total_contract_value, r.incoming_count, r.outgoing_count, r.active_guarantee_amount
      ]);
      break;
    default:
      throw new Error('ไม่พบประเภทรายงานที่ระบุ');
  }

  const ws = wb.addWorksheet(sheetTitle, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(headers);
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  head.height = 28;
  head.alignment = { vertical: 'middle' };

  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((col, i) => {
    const headerLen = String(headers[i] || '').length;
    col.width = Math.min(44, Math.max(14, headerLen + 6));
  });

  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename: `report_${reportKey}_${new Date().toISOString().slice(0, 10)}.xlsx` };
}

module.exports = function registerReports(app) {
  app.get('/api/reports/summary', authenticate, requirePermission('page_reports'), (req, res) => {
    try {
      res.json(generateReportsData(req.query || {}));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/reports/export/:type', authenticateDownload('report'), requirePermission('can_export'), async (req, res) => {
    try {
      const { buffer, filename } = await buildReportExcel(req.params.type, req.query || {});
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
};
