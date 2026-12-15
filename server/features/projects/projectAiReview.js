const { db } = require('../../db');
const aiClient = require('../../aiClient');

function createReviewError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function cleanText(value, maxLength = 500) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function cleanList(value, maxItems = 5) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .map((item) => cleanText(item, 400))
    .filter((item) => {
      if (!item || seen.has(item)) return false;
      seen.add(item);
      return true;
    })
    .slice(0, maxItems);
}

function normalizeProjectReview(value, sourceKeys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw createReviewError('Local AI ส่งผลวิเคราะห์ในรูปแบบที่ไม่ถูกต้อง', 502);
  }

  const allowedRiskLevels = new Set(['low', 'medium', 'high', 'unknown']);
  const allowedKeys = new Set(sourceKeys);
  const risks = Array.isArray(value.risks)
    ? value.risks
        .slice(0, 10)
        .map((risk) => {
          const sourceKey = allowedKeys.has(risk?.source_key) ? risk.source_key : '';
          const title = cleanText(risk?.title, 160);
          const detail = cleanText(risk?.detail, 500);
          if (!title || !detail || !sourceKey) return null;
          return {
            level: allowedRiskLevels.has(risk.level) ? risk.level : 'unknown',
            title,
            detail,
            source_key: sourceKey
          };
        })
        .filter(Boolean)
        .slice(0, 6)
    : [];

  return {
    summary: cleanText(value.summary, 1200) || 'ข้อมูลโครงการยังไม่เพียงพอสำหรับสรุป',
    overall_status: ['good', 'watch', 'at_risk', 'unknown'].includes(value.overall_status)
      ? value.overall_status
      : 'unknown',
    risks,
    questions: cleanList(value.questions),
    next_steps: cleanList(value.next_steps)
  };
}

async function reviewProjectWithAi(projectId) {
  const id = Number(projectId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw createReviewError('รหัสโครงการไม่ถูกต้อง', 400);
  }

  const config = aiClient.getAiConfig();
  if (!config.ai_enabled) {
    throw createReviewError('กรุณาเปิดใช้งาน Local AI (MSI DGX) ในหน้าตั้งค่าก่อน', 503);
  }

  const project = db
    .prepare(
      `SELECT p.*, partner.name AS customer_name,
              c.contract_no AS registry_contract_no, c.contract_value AS registry_contract_value,
              c.delivery_date AS registry_delivery_date, c.end_date AS registry_end_date,
              c.warranty_end_date AS registry_warranty_end_date
       FROM projects p
       JOIN partners partner ON partner.id = p.customer_partner_id
       LEFT JOIN contracts c ON c.id = p.registry_contract_id
       WHERE p.id = ?`
    )
    .get(id);
  if (!project) throw createReviewError('ไม่พบโครงการ', 404);

  const milestones = db
    .prepare(
      `SELECT milestone_no, title, due_date, status, planned_amount_satang, billed_doc_id
       FROM project_milestones WHERE project_id = ? ORDER BY milestone_no LIMIT 100`
    )
    .all(id);
  const guarantees = db
    .prepare(
      `SELECT guarantee_type, reference_no, issuer, status, issue_date, expiry_date, amount_satang
       FROM project_guarantees WHERE project_id = ? ORDER BY expiry_date, id LIMIT 100`
    )
    .all(id);
  const budgets = db
    .prepare(
      `SELECT id, version_no, version_type, status, effective_date
       FROM project_budget_versions WHERE project_id = ? ORDER BY version_no DESC LIMIT 10`
    )
    .all(id);
  const budgetLines = budgets.length
    ? db
        .prepare(
          `SELECT pbv.version_no, pbv.status, pbl.item_name, pbl.quantity, pbl.unit,
                  pbl.budget_amount_satang, cc.cost_code, cc.name AS cost_code_name
           FROM project_budget_versions pbv
           JOIN project_budget_lines pbl ON pbl.budget_version_id = pbv.id
           LEFT JOIN project_cost_codes cc ON cc.id = pbl.cost_code_id
           WHERE pbv.project_id = ? ORDER BY pbv.version_no DESC, pbl.line_no ASC LIMIT 200`
        )
        .all(id)
    : [];
  const changeOrders = db
    .prepare(
      `SELECT vo_number, title, status, reason
       FROM project_change_orders WHERE project_id = ? ORDER BY id DESC LIMIT 100`
    )
    .all(id);

  const sources = [
    {
      key: 'project',
      value: JSON.stringify({
        code: project.project_code,
        name: project.project_name,
        status: project.status,
        customer: project.customer_name,
        start_date: project.start_date,
        planned_end_date: project.planned_end_date,
        actual_end_date: project.actual_end_date,
        contract_value_satang: project.contract_value_satang,
        notes: project.notes
      })
    },
    { key: 'contract', value: JSON.stringify({
      contract_no: project.registry_contract_no,
      contract_value: project.registry_contract_value,
      delivery_date: project.registry_delivery_date,
      end_date: project.registry_end_date,
      warranty_end_date: project.registry_warranty_end_date
    }) },
    { key: 'milestones', value: JSON.stringify(milestones) },
    { key: 'guarantees', value: JSON.stringify(guarantees) },
    { key: 'budgets', value: JSON.stringify(budgets) },
    { key: 'budget_lines', value: JSON.stringify(budgetLines) },
    { key: 'change_orders', value: JSON.stringify(changeOrders) }
  ].filter((source) => source.value);

  const system = [
    'คุณเป็นผู้ช่วยตรวจทานสุขภาพโครงการ PPIT เพื่อสรุปความเสี่ยงเท่านั้น',
    'ห้ามอนุมัติ แก้ไข หรือสร้างเอกสารใด ๆ และห้ามคาดเดาข้อผูกพันจากข้อมูลที่ไม่มี',
    'ใช้เฉพาะข้อมูลใน prompt; งบและยอดเงินเป็นหน่วยสตางค์ยกเว้น registry_contract_value ซึ่งเป็นบาท',
    'ตอบเป็น JSON ตาม schema นี้เท่านั้น:',
    '{"overall_status":"good|watch|at_risk|unknown","summary":"","risks":[{"level":"low|medium|high|unknown","title":"","detail":"","source_key":""}],"questions":[],"next_steps":[]}',
    'ระบุ source_key จาก evidence_sources เท่านั้น และตอบภาษาไทย กระชับ ไม่เกิน 6 risk และไม่เกิน 5 ข้อต่อ array',
    'ผลวิเคราะห์นี้เป็นตัวช่วยตรวจทาน ต้องให้เจ้าหน้าที่ยืนยันกับเอกสารต้นฉบับ'
  ].join('\n');

  const prompt = JSON.stringify({
    evidence_sources: sources,
    context: {
      analyzed_at: new Date().toISOString(),
      read_only: true
    }
  }, null, 2);

  const raw = await aiClient.chatWithOllama({
    model: config.ai_text_model,
    system,
    prompt,
    formatJson: true,
    timeoutMs: 90000
  });

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw createReviewError('Local AI ตอบกลับไม่ใช่ JSON ที่ถูกต้อง', 502);
  }

  const sourceKeys = sources.map((source) => source.key);
  return {
    project_id: id,
    analysis: normalizeProjectReview(parsed, sourceKeys),
    model: config.ai_text_model,
    analyzed_at: new Date().toISOString(),
    basis: {
      read_only: true,
      document_contents_reviewed: false,
      milestones_considered: milestones.length,
      guarantees_considered: guarantees.length,
      budgets_considered: budgets.length,
      change_orders_considered: changeOrders.length
    }
  };
}

module.exports = { normalizeProjectReview, reviewProjectWithAi };
