const { db, logActivity, withImmediateTx } = require('../../../db');
const { authenticate, requirePermission, requireAdmin } = require('../../../auth');
const { reviewProjectWithAi } = require('../projectAiReview');

const PROJECT_ROLES = new Set(['project_manager', 'sales', 'site', 'purchase', 'finance', 'viewer']);
const PROJECT_STATUSES = new Set(['planning', 'active', 'on_hold', 'completed', 'cancelled']);
const COST_TYPES = new Set(['material', 'labor', 'subcontract', 'equipment', 'overhead', 'revenue', 'other']);

function apiError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendError(res, error) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  if (/UNIQUE constraint failed/.test(error.message)) {
    return res.status(409).json({ error: 'ข้อมูลซ้ำกับรายการที่มีอยู่แล้ว' });
  }
  if (/FOREIGN KEY constraint failed|CHECK constraint failed/.test(error.message)) {
    return res.status(400).json({ error: 'ข้อมูลอ้างอิงหรือค่าในฟอร์มไม่ถูกต้อง' });
  }
  console.error('[Project API]', error);
  return res.status(500).json({ error: 'เกิดข้อผิดพลาดในการจัดการข้อมูลโครงการ' });
}

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validateDate(value, label) {
  const date = String(value || '').trim();
  if (!date) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw apiError(`${label} ต้องอยู่ในรูปแบบ YYYY-MM-DD`);
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw apiError(`${label} ไม่ใช่วันที่ที่ถูกต้อง`);
  }
  return date;
}

function validateSatang(value, label, { allowNegative = false } = {}) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || (!allowNegative && amount < 0)) {
    throw apiError(`${label} ต้องเป็นจำนวนเต็มหน่วยสตางค์${allowNegative ? '' : 'และห้ามติดลบ'}`);
  }
  return amount;
}

function hideContractValue(req, record) {
  if (record && !req.user.permissions?.view_contract_values && req.user.role !== 'admin') {
    delete record.contract_value_satang;
  }
  return record;
}

function loadProjectAccess(req, res, next) {
  const projectId = parseId(req.params.id);
  if (!projectId) return res.status(400).json({ error: 'รหัสโครงการไม่ถูกต้อง' });

  const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
  if (!project) return res.status(404).json({ error: 'ไม่พบโครงการ' });

  const member =
    req.user.role === 'admin'
      ? null
      : db
          .prepare(
            `SELECT project_role FROM project_members
             WHERE project_id = ? AND user_id = ? AND is_active = 1`
          )
          .get(projectId, req.user.id);
  if (req.user.role !== 'admin' && !member) {
    return res.status(404).json({ error: 'ไม่พบโครงการ' });
  }

  req.project = project;
  req.projectMember = member || { project_role: 'project_manager' };
  next();
}

function requireProjectRoles(...allowedRoles) {
  return (req, res, next) => {
    if (req.user.role === 'admin' || allowedRoles.includes(req.projectMember?.project_role)) {
      return next();
    }
    return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์ดำเนินการในโครงการนี้' });
  };
}

function requireProjectApproval(req, res, next) {
  const canApprove = req.user.role === 'admin' || req.user.permissions?.can_approve;
  const canApproveProject =
    req.user.role === 'admin' || ['project_manager', 'finance'].includes(req.projectMember?.project_role);
  if (!canApprove || !canApproveProject) {
    return res.status(403).json({ error: 'ต้องมีสิทธิ์อนุมัติและเป็นผู้รับผิดชอบโครงการหรือฝ่ายการเงิน' });
  }
  next();
}

function getBudgetVersion(projectId, versionId) {
  return db
    .prepare(`SELECT * FROM project_budget_versions WHERE id = ? AND project_id = ?`)
    .get(versionId, projectId);
}

function getChangeOrder(projectId, changeOrderId) {
  return db
    .prepare(`SELECT * FROM project_change_orders WHERE id = ? AND project_id = ?`)
    .get(changeOrderId, projectId);
}

function validateBudgetLine(item, lineNo) {
  const itemName = String(item.item_name || '').trim();
  if (!itemName) throw apiError(`รายการงบลำดับ ${lineNo} ต้องระบุชื่อ`);
  const quantity = Number(item.quantity ?? 0);
  if (!Number.isFinite(quantity) || quantity < 0) throw apiError(`จำนวนของรายการงบลำดับ ${lineNo} ไม่ถูกต้อง`);
  const costCodeId = item.cost_code_id == null || item.cost_code_id === '' ? null : parseId(item.cost_code_id);
  if (item.cost_code_id != null && item.cost_code_id !== '' && !costCodeId) {
    throw apiError(`รหัสต้นทุนของรายการงบลำดับ ${lineNo} ไม่ถูกต้อง`);
  }
  if (
    costCodeId &&
    !db.prepare(`SELECT id FROM project_cost_codes WHERE id = ? AND is_active = 1`).get(costCodeId)
  ) {
    throw apiError(`ไม่พบรหัสต้นทุนของรายการงบลำดับ ${lineNo}`);
  }
  return {
    item_name: itemName.slice(0, 300),
    description: String(item.description || '').trim().slice(0, 2000),
    quantity,
    unit: String(item.unit || '').trim().slice(0, 40),
    unit_rate_satang: validateSatang(item.unit_rate_satang ?? 0, `ราคาต่อหน่วยของรายการงบลำดับ ${lineNo}`),
    budget_amount_satang: validateSatang(item.budget_amount_satang ?? 0, `มูลค่างบของรายการลำดับ ${lineNo}`),
    cost_code_id: costCodeId
  };
}

function validateChangeOrderLine(item, lineNo) {
  const itemName = String(item.item_name || '').trim();
  if (!itemName) throw apiError(`รายการ VO ลำดับ ${lineNo} ต้องระบุชื่อ`);
  const lineType = String(item.line_type || '');
  if (!['add', 'omit', 'modify'].includes(lineType)) {
    throw apiError(`ประเภทการเปลี่ยนแปลงของรายการ VO ลำดับ ${lineNo} ไม่ถูกต้อง`);
  }
  const sourceBudgetLineId =
    item.source_budget_line_id == null || item.source_budget_line_id === ''
      ? null
      : parseId(item.source_budget_line_id);
  if (item.source_budget_line_id != null && item.source_budget_line_id !== '' && !sourceBudgetLineId) {
    throw apiError(`รายการงบอ้างอิงของ VO ลำดับ ${lineNo} ไม่ถูกต้อง`);
  }
  if ((lineType === 'add' && sourceBudgetLineId) || (lineType !== 'add' && !sourceBudgetLineId)) {
    throw apiError(`รายการ VO ลำดับ ${lineNo} ต้องระบุรายการงบเดิมให้ตรงกับประเภทการเปลี่ยนแปลง`);
  }
  const quantityDelta = Number(item.quantity_delta ?? 0);
  if (!Number.isFinite(quantityDelta)) throw apiError(`จำนวนเปลี่ยนแปลงของ VO ลำดับ ${lineNo} ไม่ถูกต้อง`);
  const amountDelta = validateSatang(item.amount_delta_satang ?? 0, `มูลค่างบเปลี่ยนแปลงของ VO ลำดับ ${lineNo}`, {
    allowNegative: true
  });
  const unitRate = validateSatang(item.unit_rate_satang ?? 0, `ราคาต่อหน่วยของ VO ลำดับ ${lineNo}`);
  const costCodeId = item.cost_code_id == null || item.cost_code_id === '' ? null : parseId(item.cost_code_id);
  if (item.cost_code_id != null && item.cost_code_id !== '' && !costCodeId) {
    throw apiError(`รหัสต้นทุนของ VO ลำดับ ${lineNo} ไม่ถูกต้อง`);
  }
  if (
    costCodeId &&
    !db.prepare(`SELECT id FROM project_cost_codes WHERE id = ? AND is_active = 1`).get(costCodeId)
  ) {
    throw apiError(`ไม่พบรหัสต้นทุนของ VO ลำดับ ${lineNo}`);
  }
  if (lineType === 'add' && (quantityDelta <= 0 || amountDelta <= 0)) {
    throw apiError(`รายการเพิ่มของ VO ลำดับ ${lineNo} ต้องมีจำนวนและมูลงบมากกว่า 0`);
  }
  if (lineType === 'omit' && (quantityDelta > 0 || amountDelta > 0)) {
    throw apiError(`รายการลดของ VO ลำดับ ${lineNo} ต้องไม่เพิ่มจำนวนหรือมูลงบ`);
  }
  return {
    line_type: lineType,
    source_budget_line_id: sourceBudgetLineId,
    cost_code_id: costCodeId,
    item_name: itemName.slice(0, 300),
    description: String(item.description || '').trim().slice(0, 2000),
    quantity_delta: quantityDelta,
    unit: String(item.unit || '').trim().slice(0, 40),
    unit_rate_satang: unitRate,
    amount_delta_satang: amountDelta
  };
}

function registerProjectRoutes(app) {
  const projectRead = [authenticate, requirePermission('page_contracts')];
  const projectWrite = [authenticate, requirePermission('page_contracts'), requirePermission('can_write_docs')];
  const projectAccess = [...projectRead, loadProjectAccess];
  const projectCostRead = [...projectAccess, requirePermission('view_cost_margin')];
  const projectManagerWrite = [...projectWrite, loadProjectAccess, requireProjectRoles('project_manager')];
  const projectTeamWrite = [
    ...projectWrite,
    loadProjectAccess,
    requireProjectRoles('project_manager', 'sales', 'site')
  ];

  app.get('/api/project-cost-codes', ...projectRead, (req, res) => {
    const activeOnly = String(req.query.active_only || '1') !== '0';
    const where = activeOnly ? 'WHERE is_active = 1' : '';
    const data = db.prepare(`SELECT * FROM project_cost_codes ${where} ORDER BY display_order, cost_code`).all();
    res.json({ data });
  });

  app.post('/api/project-cost-codes', authenticate, requireAdmin, (req, res) => {
    const body = req.body || {};
    const costCode = String(body.cost_code || '').trim();
    const name = String(body.name || '').trim();
    const costType = String(body.cost_type || '');
    if (!costCode || costCode.length > 40 || !name || name.length > 200 || !COST_TYPES.has(costType)) {
      return res.status(400).json({ error: 'รหัส ชื่อ หรือประเภทต้นทุนไม่ถูกต้อง' });
    }
    try {
      const result = db
        .prepare(
          `INSERT INTO project_cost_codes (cost_code, name, cost_type, display_order)
           VALUES (?, ?, ?, ?)`
        )
        .run(costCode, name, costType, Number.isInteger(Number(body.display_order)) ? Number(body.display_order) : 0);
      const id = Number(result.lastInsertRowid);
      logActivity(req.user, 'CREATE', 'project_cost_codes', id, `เพิ่มรหัสต้นทุน ${costCode}`, req);
      res.status(201).json({ data: db.prepare(`SELECT * FROM project_cost_codes WHERE id = ?`).get(id) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects', ...projectRead, (req, res) => {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const params = [];
    let where = ' WHERE 1 = 1';
    if (req.user.role !== 'admin') {
      where += ` AND EXISTS (
        SELECT 1 FROM project_members pm
        WHERE pm.project_id = p.id AND pm.user_id = ? AND pm.is_active = 1
      )`;
      params.push(req.user.id);
    }
    if (q) {
      where += ` AND (p.project_code LIKE ? OR p.project_name LIKE ? OR partner.name LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (status) {
      if (!PROJECT_STATUSES.has(status)) return res.status(400).json({ error: 'สถานะโครงการไม่ถูกต้อง' });
      where += ' AND p.status = ?';
      params.push(status);
    }
    const rows = db
      .prepare(
        `SELECT p.id, p.project_code, p.project_name, p.customer_partner_id, partner.name AS customer_name,
                p.registry_contract_id, p.project_manager_user_id, p.status, p.start_date,
                p.planned_end_date, p.actual_end_date, p.contract_value_satang, p.created_at, p.updated_at
         FROM projects p
         JOIN partners partner ON partner.id = p.customer_partner_id
         ${where}
         ORDER BY p.updated_at DESC, p.id DESC
         LIMIT 200`
      )
      .all(...params);
    res.json({ data: rows.map((project) => hideContractValue(req, project)) });
  });

  app.post('/api/projects', ...projectWrite, (req, res) => {
    try {
      const body = req.body || {};
      const projectCode = String(body.project_code || '').trim();
      const projectName = String(body.project_name || '').trim();
      const customerPartnerId = parseId(body.customer_partner_id);
      if (!projectCode || projectCode.length > 80 || !projectName || projectName.length > 300 || !customerPartnerId) {
        return res.status(400).json({ error: 'กรุณาระบุรหัสโครงการ ชื่อโครงการ และลูกค้าให้ถูกต้อง' });
      }
      if (!db.prepare(`SELECT id FROM partners WHERE id = ? AND is_active = 1`).get(customerPartnerId)) {
        return res.status(400).json({ error: 'ไม่พบลูกค้าที่ใช้งานอยู่' });
      }
      const registryContractId = body.registry_contract_id ? parseId(body.registry_contract_id) : null;
      if (body.registry_contract_id && !registryContractId) {
        return res.status(400).json({ error: 'รหัสสัญญาอ้างอิงไม่ถูกต้อง' });
      }
      if (registryContractId) {
        const contract = db.prepare(`SELECT id, partner_id FROM contracts WHERE id = ?`).get(registryContractId);
        if (!contract) return res.status(400).json({ error: 'ไม่พบสัญญาอ้างอิง' });
        if (contract.partner_id && contract.partner_id !== customerPartnerId) {
          return res.status(400).json({ error: 'ลูกค้าของโครงการไม่ตรงกับคู่ค้าในสัญญาอ้างอิง' });
        }
      }
      const startDate = validateDate(body.start_date, 'วันเริ่มโครงการ');
      const plannedEndDate = validateDate(body.planned_end_date, 'วันสิ้นสุดตามแผน');
      if (startDate && plannedEndDate && plannedEndDate < startDate) {
        return res.status(400).json({ error: 'วันสิ้นสุดตามแผนต้องไม่ก่อนวันเริ่มโครงการ' });
      }
      const contractValue = validateSatang(body.contract_value_satang ?? 0, 'มูลค่าสัญญา');
      const projectId = withImmediateTx(() => {
        const result = db
          .prepare(
            `INSERT INTO projects
               (project_code, project_name, customer_partner_id, registry_contract_id, project_manager_user_id,
                start_date, planned_end_date, contract_value_satang, notes, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            projectCode,
            projectName,
            customerPartnerId,
            registryContractId,
            req.user.id,
            startDate,
            plannedEndDate,
            contractValue,
            String(body.notes || '').trim().slice(0, 4000),
            req.user.id
          );
        const id = Number(result.lastInsertRowid);
        db.prepare(
          `INSERT INTO project_members (project_id, user_id, project_role, assigned_by)
           VALUES (?, ?, 'project_manager', ?)`
        ).run(id, req.user.id, req.user.id);
        return id;
      });
      const project = db
        .prepare(
          `SELECT p.*, partner.name AS customer_name
           FROM projects p JOIN partners partner ON partner.id = p.customer_partner_id
           WHERE p.id = ?`
        )
        .get(projectId);
      logActivity(req.user, 'CREATE', 'projects', projectId, `สร้างโครงการ ${projectCode}: ${projectName}`, req);
      res.status(201).json({ data: hideContractValue(req, project) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects/:id', ...projectAccess, (req, res) => {
    const project = db
      .prepare(
        `SELECT p.*, partner.name AS customer_name, c.contract_no AS registry_contract_no
         FROM projects p
         JOIN partners partner ON partner.id = p.customer_partner_id
         LEFT JOIN contracts c ON c.id = p.registry_contract_id
         WHERE p.id = ?`
      )
      .get(req.project.id);
    res.json({ data: hideContractValue(req, project), member_role: req.projectMember.project_role });
  });

  app.post('/api/projects/:id/ai-review', ...projectCostRead, requirePermission('view_contract_values'), async (req, res) => {
    try {
      const result = await reviewProjectWithAi(req.project.id);
      logActivity(
        req.user,
        'AI_PROJECT_REVIEW',
        'projects',
        req.project.id,
        `ตรวจทานสุขภาพโครงการ ${req.project.project_code} ด้วย Local AI`,
        req
      );
      res.json({ ok: true, ...result });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      res.status(502).json({ error: error.message || 'ไม่สามารถตรวจทานโครงการด้วย Local AI ได้' });
    }
  });

  app.patch('/api/projects/:id', ...projectManagerWrite, (req, res) => {
    try {
      const body = req.body || {};
      const projectName =
        body.project_name === undefined ? req.project.project_name : String(body.project_name || '').trim();
      const status = body.status === undefined ? req.project.status : String(body.status);
      const startDate = body.start_date === undefined ? req.project.start_date : validateDate(body.start_date, 'วันเริ่มโครงการ');
      const plannedEndDate =
        body.planned_end_date === undefined
          ? req.project.planned_end_date
          : validateDate(body.planned_end_date, 'วันสิ้นสุดตามแผน');
      const actualEndDate =
        body.actual_end_date === undefined
          ? req.project.actual_end_date
          : validateDate(body.actual_end_date, 'วันสิ้นสุดจริง');
      if (!projectName || projectName.length > 300 || !PROJECT_STATUSES.has(status)) {
        return res.status(400).json({ error: 'ชื่อหรือสถานะโครงการไม่ถูกต้อง' });
      }
      if (startDate && plannedEndDate && plannedEndDate < startDate) {
        return res.status(400).json({ error: 'วันสิ้นสุดตามแผนต้องไม่ก่อนวันเริ่มโครงการ' });
      }
      const contractValue =
        body.contract_value_satang === undefined
          ? req.project.contract_value_satang
          : validateSatang(body.contract_value_satang, 'มูลค่าสัญญา');
      if (body.contract_value_satang !== undefined && !req.user.permissions?.view_contract_values && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'บัญชีของคุณไม่มีสิทธิ์แก้ไขมูลค่าสัญญา' });
      }
      db.prepare(
        `UPDATE projects
         SET project_name = ?, status = ?, start_date = ?, planned_end_date = ?, actual_end_date = ?,
             contract_value_satang = ?, notes = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        projectName,
        status,
        startDate,
        plannedEndDate,
        actualEndDate,
        contractValue,
        body.notes === undefined ? req.project.notes : String(body.notes || '').trim().slice(0, 4000),
        req.project.id
      );
      logActivity(req.user, 'UPDATE', 'projects', req.project.id, `แก้ไขโครงการ ${req.project.project_code}`, req);
      res.json({ data: hideContractValue(req, db.prepare(`SELECT * FROM projects WHERE id = ?`).get(req.project.id)) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects/:id/members', ...projectAccess, (req, res) => {
    const data = db
      .prepare(
        `SELECT pm.user_id, u.username, u.full_name, pm.project_role, pm.is_active, pm.assigned_at
         FROM project_members pm JOIN users u ON u.id = pm.user_id
         WHERE pm.project_id = ? ORDER BY pm.project_role, u.full_name`
      )
      .all(req.project.id);
    res.json({ data });
  });

  app.post('/api/projects/:id/members', authenticate, requireAdmin, (req, res) => {
    const projectId = parseId(req.params.id);
    const userId = parseId(req.body?.user_id);
    const projectRole = String(req.body?.project_role || '');
    if (!projectId || !userId || !PROJECT_ROLES.has(projectRole)) {
      return res.status(400).json({ error: 'รหัสผู้ใช้หรือบทบาทโครงการไม่ถูกต้อง' });
    }
    if (!db.prepare(`SELECT id FROM projects WHERE id = ?`).get(projectId)) {
      return res.status(404).json({ error: 'ไม่พบโครงการ' });
    }
    if (!db.prepare(`SELECT id FROM users WHERE id = ? AND is_active = 1`).get(userId)) {
      return res.status(400).json({ error: 'ไม่พบผู้ใช้ที่เปิดใช้งาน' });
    }
    try {
      db.prepare(
        `INSERT INTO project_members (project_id, user_id, project_role, assigned_by)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(project_id, user_id) DO UPDATE SET
           project_role = excluded.project_role, is_active = 1,
           assigned_by = excluded.assigned_by, assigned_at = datetime('now', 'localtime')`
      ).run(projectId, userId, projectRole, req.user.id);
      logActivity(req.user, 'ASSIGN', 'project_members', userId, `กำหนดบทบาท ${projectRole} ในโครงการ #${projectId}`, req);
      res.status(200).json({
        data: db.prepare(`SELECT project_id, user_id, project_role, is_active FROM project_members WHERE project_id = ? AND user_id = ?`).get(projectId, userId)
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects/:id/budget-versions', ...projectCostRead, (req, res) => {
    const versions = db
      .prepare(`SELECT * FROM project_budget_versions WHERE project_id = ? ORDER BY version_no DESC`)
      .all(req.project.id);
    const getLines = db.prepare(
      `SELECT l.*, cc.cost_code, cc.name AS cost_code_name, cc.cost_type
       FROM project_budget_lines l
       LEFT JOIN project_cost_codes cc ON cc.id = l.cost_code_id
       WHERE l.budget_version_id = ? ORDER BY l.line_no`
    );
    res.json({ data: versions.map((version) => ({ ...version, lines: getLines.all(version.id) })) });
  });

  app.post('/api/projects/:id/budget-versions', ...projectManagerWrite, (req, res) => {
    try {
      const versionType = String(req.body?.version_type || '');
      if (!['baseline', 'reforecast'].includes(versionType)) {
        return res.status(400).json({ error: 'รุ่นงบต้องเป็น baseline หรือ reforecast; งบ VO สร้างจากการอนุมัติ VO' });
      }
      const versionId = withImmediateTx(() => {
        const latestVersion = db
          .prepare(`SELECT id, version_no FROM project_budget_versions WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`)
          .get(req.project.id);
        const latestApproved = db
          .prepare(`SELECT id FROM project_budget_versions WHERE project_id = ? AND status = 'approved' ORDER BY version_no DESC LIMIT 1`)
          .get(req.project.id);
        if (versionType === 'baseline' && latestVersion) throw apiError('โครงการนี้มีรุ่นงบแล้ว', 409);
        if (versionType === 'reforecast' && !latestApproved) {
          throw apiError('ต้องมีรุ่นงบที่อนุมัติแล้วก่อนสร้าง reforecast', 409);
        }
        const versionNo = (latestVersion?.version_no || 0) + 1;
        const result = db
          .prepare(
            `INSERT INTO project_budget_versions
               (project_id, version_no, version_type, status, effective_date, created_by)
             VALUES (?, ?, ?, 'draft', ?, ?)`
          )
          .run(req.project.id, versionNo, versionType, validateDate(req.body?.effective_date, 'วันที่มีผล'), req.user.id);
        const id = Number(result.lastInsertRowid);
        if (versionType === 'reforecast') {
          db.prepare(
            `INSERT INTO project_budget_lines
               (budget_version_id, line_no, cost_code_id, item_name, description, quantity, unit, unit_rate_satang, budget_amount_satang)
             SELECT ?, line_no, cost_code_id, item_name, description, quantity, unit, unit_rate_satang, budget_amount_satang
             FROM project_budget_lines WHERE budget_version_id = ? ORDER BY line_no`
          ).run(id, latestApproved.id);
        }
        return id;
      });
      logActivity(req.user, 'CREATE', 'project_budget_versions', versionId, `สร้างรุ่นงบ ${versionType} ของ ${req.project.project_code}`, req);
      res.status(201).json({ data: db.prepare(`SELECT * FROM project_budget_versions WHERE id = ?`).get(versionId) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/projects/:id/budget-versions/:versionId/lines', ...projectTeamWrite, (req, res) => {
    try {
      const versionId = parseId(req.params.versionId);
      const version = versionId && getBudgetVersion(req.project.id, versionId);
      if (!version) return res.status(404).json({ error: 'ไม่พบรุ่นงบ' });
      if (version.status !== 'draft') return res.status(409).json({ error: 'แก้ไขรายการได้เฉพาะรุ่นงบฉบับร่าง' });
      const items = req.body?.items;
      if (!Array.isArray(items) || items.length === 0 || items.length > 500) {
        return res.status(400).json({ error: 'กรุณาส่งรายการงบ 1–500 รายการ' });
      }
      const lines = items.map((item, index) => validateBudgetLine(item || {}, index + 1));
      const inserted = withImmediateTx(() => {
        let lineNo = db
          .prepare(`SELECT COALESCE(MAX(line_no), 0) AS max_line FROM project_budget_lines WHERE budget_version_id = ?`)
          .get(versionId).max_line;
        const insert = db.prepare(
          `INSERT INTO project_budget_lines
             (budget_version_id, line_no, cost_code_id, item_name, description, quantity, unit, unit_rate_satang, budget_amount_satang)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        return lines.map((line) => {
          lineNo += 1;
          const result = insert.run(
            versionId,
            lineNo,
            line.cost_code_id,
            line.item_name,
            line.description,
            line.quantity,
            line.unit,
            line.unit_rate_satang,
            line.budget_amount_satang
          );
          return Number(result.lastInsertRowid);
        });
      });
      logActivity(req.user, 'CREATE', 'project_budget_lines', versionId, `เพิ่มรายการงบ ${lines.length} รายการ`, req);
      res.status(201).json({ data: inserted.map((id) => db.prepare(`SELECT * FROM project_budget_lines WHERE id = ?`).get(id)) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/projects/:id/budget-versions/:versionId/submit', ...projectManagerWrite, (req, res) => {
    try {
      const versionId = parseId(req.params.versionId);
      if (!versionId) return res.status(400).json({ error: 'รหัสรุ่นงบไม่ถูกต้อง' });
      withImmediateTx(() => {
        const version = getBudgetVersion(req.project.id, versionId);
        if (!version) throw apiError('ไม่พบรุ่นงบ', 404);
        if (version.status !== 'draft') throw apiError('ส่งอนุมัติได้เฉพาะรุ่นงบฉบับร่าง', 409);
        const count = db
          .prepare(`SELECT COUNT(*) AS count FROM project_budget_lines WHERE budget_version_id = ?`)
          .get(versionId).count;
        if (!count) throw apiError('รุ่นงบต้องมีรายการอย่างน้อย 1 รายการ');
        db.prepare(`UPDATE project_budget_versions SET status = 'pending_approval' WHERE id = ?`).run(versionId);
      });
      logActivity(req.user, 'SUBMIT', 'project_budget_versions', versionId, 'ส่งรุ่นงบเพื่ออนุมัติ', req);
      res.json({ data: db.prepare(`SELECT * FROM project_budget_versions WHERE id = ?`).get(versionId) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/projects/:id/budget-versions/:versionId/approve', ...projectAccess, requireProjectApproval, (req, res) => {
    try {
      const versionId = parseId(req.params.versionId);
      if (!versionId) return res.status(400).json({ error: 'รหัสรุ่นงบไม่ถูกต้อง' });
      withImmediateTx(() => {
        const version = getBudgetVersion(req.project.id, versionId);
        if (!version) throw apiError('ไม่พบรุ่นงบ', 404);
        if (version.status !== 'pending_approval') throw apiError('อนุมัติได้เฉพาะรุ่นงบที่รออนุมัติ', 409);
        if (version.version_type === 'reforecast') {
          const previous = db
            .prepare(
              `SELECT id FROM project_budget_versions
               WHERE project_id = ? AND status = 'approved' AND id != ?
               ORDER BY version_no DESC LIMIT 1`
            )
            .get(req.project.id, versionId);
          if (!previous) throw apiError('ไม่พบรุ่นงบเดิมที่อนุมัติแล้ว', 409);
          db.prepare(`UPDATE project_budget_versions SET status = 'superseded' WHERE id = ?`).run(previous.id);
        }
        db.prepare(
          `UPDATE project_budget_versions
           SET status = 'approved', approved_at = datetime('now', 'localtime'), approved_by_user_id = ?
           WHERE id = ?`
        ).run(req.user.id, versionId);
      });
      logActivity(req.user, 'APPROVE', 'project_budget_versions', versionId, 'อนุมัติรุ่นงบ', req);
      res.json({ data: db.prepare(`SELECT * FROM project_budget_versions WHERE id = ?`).get(versionId) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/projects/:id/change-orders', ...projectTeamWrite, (req, res) => {
    const voNumber = String(req.body?.vo_number || '').trim();
    const title = String(req.body?.title || '').trim();
    if (!voNumber || voNumber.length > 80 || !title || title.length > 300) {
      return res.status(400).json({ error: 'กรุณาระบุเลขที่ VO และชื่อรายการให้ถูกต้อง' });
    }
    try {
      const result = db
        .prepare(
          `INSERT INTO project_change_orders (project_id, vo_number, title, reason, created_by)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(req.project.id, voNumber, title, String(req.body?.reason || '').trim().slice(0, 4000), req.user.id);
      const id = Number(result.lastInsertRowid);
      logActivity(req.user, 'CREATE', 'project_change_orders', id, `สร้าง VO ${voNumber}`, req);
      res.status(201).json({ data: getChangeOrder(req.project.id, id) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/projects/:id/change-orders/:changeOrderId/lines', ...projectTeamWrite, (req, res) => {
    try {
      const changeOrderId = parseId(req.params.changeOrderId);
      const changeOrder = changeOrderId && getChangeOrder(req.project.id, changeOrderId);
      if (!changeOrder) return res.status(404).json({ error: 'ไม่พบ VO' });
      if (changeOrder.status !== 'draft') return res.status(409).json({ error: 'แก้ไขรายการได้เฉพาะ VO ฉบับร่าง' });
      const items = req.body?.items;
      if (!Array.isArray(items) || items.length === 0 || items.length > 500) {
        return res.status(400).json({ error: 'กรุณาส่งรายการ VO 1–500 รายการ' });
      }
      const lines = items.map((item, index) => validateChangeOrderLine(item || {}, index + 1));
      const inserted = withImmediateTx(() => {
        let lineNo = db
          .prepare(`SELECT COALESCE(MAX(line_no), 0) AS max_line FROM project_change_order_lines WHERE change_order_id = ?`)
          .get(changeOrderId).max_line;
        const insert = db.prepare(
          `INSERT INTO project_change_order_lines
             (change_order_id, line_no, source_budget_line_id, cost_code_id, line_type, item_name, description,
              quantity_delta, unit, unit_rate_satang, amount_delta_satang)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        return lines.map((line) => {
          lineNo += 1;
          const result = insert.run(
            changeOrderId,
            lineNo,
            line.source_budget_line_id,
            line.cost_code_id,
            line.line_type,
            line.item_name,
            line.description,
            line.quantity_delta,
            line.unit,
            line.unit_rate_satang,
            line.amount_delta_satang
          );
          return Number(result.lastInsertRowid);
        });
      });
      res.status(201).json({ data: inserted.map((id) => db.prepare(`SELECT * FROM project_change_order_lines WHERE id = ?`).get(id)) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects/:id/change-orders', ...projectCostRead, (req, res) => {
    const changeOrders = db
      .prepare(`SELECT * FROM project_change_orders WHERE project_id = ? ORDER BY id DESC`)
      .all(req.project.id);
    const getLines = db.prepare(
      `SELECT * FROM project_change_order_lines WHERE change_order_id = ? ORDER BY line_no`
    );
    res.json({ data: changeOrders.map((changeOrder) => ({ ...changeOrder, lines: getLines.all(changeOrder.id) })) });
  });

  app.post('/api/projects/:id/change-orders/:changeOrderId/submit', ...projectManagerWrite, (req, res) => {
    try {
      const changeOrderId = parseId(req.params.changeOrderId);
      if (!changeOrderId) return res.status(400).json({ error: 'รหัส VO ไม่ถูกต้อง' });
      const changeOrder = withImmediateTx(() => {
        const current = getChangeOrder(req.project.id, changeOrderId);
        if (!current) throw apiError('ไม่พบ VO', 404);
        if (current.status !== 'draft') throw apiError('ส่งอนุมัติได้เฉพาะ VO ฉบับร่าง', 409);
        const approvedVersion = db
          .prepare(`SELECT id FROM project_budget_versions WHERE project_id = ? AND status = 'approved' ORDER BY version_no DESC LIMIT 1`)
          .get(req.project.id);
        if (!approvedVersion) throw apiError('ต้องมีรุ่นงบที่อนุมัติแล้วก่อนส่ง VO', 409);
        const lines = db
          .prepare(`SELECT * FROM project_change_order_lines WHERE change_order_id = ? ORDER BY line_no`)
          .all(changeOrderId);
        if (!lines.length) throw apiError('VO ต้องมีรายการอย่างน้อย 1 รายการ');
        const sourceIds = new Set();
        for (const line of lines) {
          if (line.line_type === 'add') continue;
          if (sourceIds.has(line.source_budget_line_id)) {
            throw apiError('ห้ามเปลี่ยนรายการ BOQ เดิมซ้ำใน VO ฉบับเดียวกัน');
          }
          sourceIds.add(line.source_budget_line_id);
          const source = db
            .prepare(`SELECT id FROM project_budget_lines WHERE id = ? AND budget_version_id = ?`)
            .get(line.source_budget_line_id, approvedVersion.id);
          if (!source) throw apiError('VO อ้างอิงรายการที่ไม่อยู่ในรุ่นงบปัจจุบัน');
        }
        db.prepare(
          `UPDATE project_change_orders
           SET status = 'pending_approval', submitted_at = datetime('now', 'localtime'), updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(changeOrderId);
        return current;
      });
      logActivity(req.user, 'SUBMIT', 'project_change_orders', changeOrderId, `ส่ง VO ${changeOrder.vo_number} เพื่ออนุมัติ`, req);
      res.json({ data: getChangeOrder(req.project.id, changeOrderId) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post('/api/projects/:id/change-orders/:changeOrderId/approve', ...projectAccess, requireProjectApproval, (req, res) => {
    try {
      const changeOrderId = parseId(req.params.changeOrderId);
      if (!changeOrderId) return res.status(400).json({ error: 'รหัส VO ไม่ถูกต้อง' });
      const versionId = withImmediateTx(() => {
        const changeOrder = getChangeOrder(req.project.id, changeOrderId);
        if (!changeOrder) throw apiError('ไม่พบ VO', 404);
        if (changeOrder.status !== 'pending_approval') throw apiError('อนุมัติได้เฉพาะ VO ที่รออนุมัติ', 409);
        const currentVersion = db
          .prepare(`SELECT * FROM project_budget_versions WHERE project_id = ? AND status = 'approved' ORDER BY version_no DESC LIMIT 1`)
          .get(req.project.id);
        if (!currentVersion) throw apiError('ไม่พบรุ่นงบที่อนุมัติแล้ว', 409);
        const lines = db
          .prepare(`SELECT * FROM project_change_order_lines WHERE change_order_id = ? ORDER BY line_no`)
          .all(changeOrderId);
        if (!lines.length) throw apiError('VO ต้องมีรายการอย่างน้อย 1 รายการ', 400);
        const currentLines = db
          .prepare(`SELECT * FROM project_budget_lines WHERE budget_version_id = ? ORDER BY line_no`)
          .all(currentVersion.id);
        const currentById = new Map(currentLines.map((line) => [line.id, line]));
        const sourceIds = new Set();
        for (const line of lines) {
          if (line.line_type === 'add') continue;
          if (sourceIds.has(line.source_budget_line_id)) throw apiError('ห้ามเปลี่ยนรายการ BOQ เดิมซ้ำใน VO ฉบับเดียวกัน');
          sourceIds.add(line.source_budget_line_id);
          const source = currentById.get(line.source_budget_line_id);
          if (!source) throw apiError('VO อ้างอิงรายการที่ไม่อยู่ในรุ่นงบปัจจุบัน', 409);
          if (
            (line.line_type === 'omit' && (line.quantity_delta > 0 || line.amount_delta_satang > 0)) ||
            (source.quantity + line.quantity_delta < 0 ||
              source.budget_amount_satang + line.amount_delta_satang < 0)
          ) {
            throw apiError(`รายการ VO "${line.item_name}" ทำให้จำนวนหรือมูลงบไม่ถูกต้อง`);
          }
        }
        const nextVersionNo = currentVersion.version_no + 1;
        const insertedVersion = db
          .prepare(
            `INSERT INTO project_budget_versions
               (project_id, version_no, version_type, status, source_change_order_id, effective_date,
                approved_at, approved_by_user_id, created_by)
             VALUES (?, ?, 'variation', 'approved', ?, date('now', 'localtime'), datetime('now', 'localtime'), ?, ?)`
          )
          .run(req.project.id, nextVersionNo, changeOrderId, req.user.id, req.user.id);
        const newVersionId = Number(insertedVersion.lastInsertRowid);
        const insertBudgetLine = db.prepare(
          `INSERT INTO project_budget_lines
             (budget_version_id, line_no, cost_code_id, item_name, description, quantity, unit, unit_rate_satang, budget_amount_satang)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        const clonedLines = new Map();
        let lineNo = 0;
        for (const source of currentLines) {
          lineNo += 1;
          const result = insertBudgetLine.run(
            newVersionId,
            lineNo,
            source.cost_code_id,
            source.item_name,
            source.description,
            source.quantity,
            source.unit,
            source.unit_rate_satang,
            source.budget_amount_satang
          );
          clonedLines.set(source.id, Number(result.lastInsertRowid));
        }
        for (const line of lines) {
          if (line.line_type === 'add') {
            lineNo += 1;
            insertBudgetLine.run(
              newVersionId,
              lineNo,
              line.cost_code_id,
              line.item_name,
              line.description,
              line.quantity_delta,
              line.unit,
              line.unit_rate_satang,
              line.amount_delta_satang
            );
            continue;
          }
          const clonedId = clonedLines.get(line.source_budget_line_id);
          const source = currentById.get(line.source_budget_line_id);
          db.prepare(
            `UPDATE project_budget_lines
             SET quantity = ?, unit_rate_satang = ?, budget_amount_satang = ?,
                 cost_code_id = COALESCE(?, cost_code_id), item_name = ?, description = ?, unit = ?
             WHERE id = ?`
          ).run(
            source.quantity + line.quantity_delta,
            line.unit_rate_satang || source.unit_rate_satang,
            source.budget_amount_satang + line.amount_delta_satang,
            line.cost_code_id,
            line.item_name,
            line.description || source.description,
            line.unit || source.unit,
            clonedId
          );
        }
        db.prepare(`UPDATE project_budget_versions SET status = 'superseded' WHERE id = ?`).run(currentVersion.id);
        db.prepare(
          `UPDATE project_change_orders
           SET status = 'approved', approved_at = datetime('now', 'localtime'), approved_by_user_id = ?,
               updated_at = datetime('now', 'localtime')
           WHERE id = ?`
        ).run(req.user.id, changeOrderId);
        return newVersionId;
      });
      logActivity(req.user, 'APPROVE', 'project_change_orders', changeOrderId, `อนุมัติ VO และสร้างรุ่นงบใหม่ #${versionId}`, req);
      res.json({
        data: {
          change_order: getChangeOrder(req.project.id, changeOrderId),
          budget_version: db.prepare(`SELECT * FROM project_budget_versions WHERE id = ?`).get(versionId)
        }
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects/:id/milestones', ...projectAccess, (req, res) => {
    const data = db
      .prepare(`SELECT * FROM project_milestones WHERE project_id = ? ORDER BY milestone_no`)
      .all(req.project.id);
    if (!req.user.permissions?.view_contract_values && req.user.role !== 'admin') {
      for (const milestone of data) delete milestone.planned_amount_satang;
    }
    res.json({ data });
  });

  app.post('/api/projects/:id/milestones', ...projectTeamWrite, (req, res) => {
    const title = String(req.body?.title || '').trim();
    const dueDate = validateDate(req.body?.due_date, 'วันครบกำหนด');
    const amount = validateSatang(req.body?.planned_amount_satang ?? 0, 'มูลค่างวด');
    if (!title || title.length > 300) return res.status(400).json({ error: 'กรุณาระบุชื่องวดงาน' });
    try {
      const milestoneId = withImmediateTx(() => {
        const milestoneNo =
          db.prepare(`SELECT COALESCE(MAX(milestone_no), 0) AS max_no FROM project_milestones WHERE project_id = ?`).get(req.project.id)
            .max_no + 1;
        const result = db
          .prepare(
            `INSERT INTO project_milestones
               (project_id, milestone_no, title, due_date, planned_amount_satang, notes, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(req.project.id, milestoneNo, title, dueDate, amount, String(req.body?.notes || '').trim().slice(0, 2000), req.user.id);
        return Number(result.lastInsertRowid);
      });
      logActivity(req.user, 'CREATE', 'project_milestones', milestoneId, `เพิ่มงวดงาน ${title}`, req);
      const milestone = db.prepare(`SELECT * FROM project_milestones WHERE id = ?`).get(milestoneId);
      if (!req.user.permissions?.view_contract_values && req.user.role !== 'admin') {
        delete milestone.planned_amount_satang;
      }
      res.status(201).json({ data: milestone });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get('/api/projects/:id/guarantees', ...projectAccess, requirePermission('view_contract_values'), (req, res) => {
    const data = db
      .prepare(`SELECT * FROM project_guarantees WHERE project_id = ? ORDER BY expiry_date, id`)
      .all(req.project.id);
    res.json({ data });
  });

  app.post(
    '/api/projects/:id/guarantees',
    ...projectWrite,
    loadProjectAccess,
    requireProjectRoles('project_manager', 'finance'),
    requirePermission('view_contract_values'),
    (req, res) => {
    const body = req.body || {};
    const guaranteeType = String(body.guarantee_type || '');
    const referenceNo = String(body.reference_no || '').trim();
    if (!['bid', 'performance', 'advance', 'warranty'].includes(guaranteeType) || !referenceNo) {
      return res.status(400).json({ error: 'ประเภทหรือเลขที่หลักประกันไม่ถูกต้อง' });
    }
    try {
      const result = db
        .prepare(
          `INSERT INTO project_guarantees
             (project_id, guarantee_type, reference_no, issuer, beneficiary, amount_satang,
              issue_date, expiry_date, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.project.id,
          guaranteeType,
          referenceNo.slice(0, 120),
          String(body.issuer || '').trim().slice(0, 300),
          String(body.beneficiary || '').trim().slice(0, 300),
          validateSatang(body.amount_satang ?? 0, 'มูลค่าหลักประกัน'),
          validateDate(body.issue_date, 'วันที่ออกหลักประกัน'),
          validateDate(body.expiry_date, 'วันหมดอายุหลักประกัน'),
          String(body.notes || '').trim().slice(0, 2000),
          req.user.id
        );
      const id = Number(result.lastInsertRowid);
      logActivity(req.user, 'CREATE', 'project_guarantees', id, `บันทึกหลักประกัน ${referenceNo}`, req);
      res.status(201).json({ data: db.prepare(`SELECT * FROM project_guarantees WHERE id = ?`).get(id) });
    } catch (error) {
      sendError(res, error);
    }
    }
  );
}

module.exports = { registerProjectRoutes };
