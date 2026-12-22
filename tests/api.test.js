const test = require('node:test');
const assert = require('node:assert/strict');

// Safety guard: these tests create (and Void, which cannot be undone) real records and write
// straight to the database file. They must only ever run through `npm test`, which starts a
// throw-away server with its own temporary data directory.
if (process.env.PPIT_TEST_ISOLATED !== '1') {
  console.error(
    'REFUSING TO RUN: use `npm test` (tests/run-isolated.js). Running this file directly would write test ' +
      'records into the live database (outgoing numbers cannot be reused once Voided).'
  );
  process.exit(1);
}

const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const { db, getSetting, initDatabase, setSetting } = require('../server/db');
const aiClient = require('../server/aiClient');
const { normalizeProjectReview } = require('../server/features/projects/projectAiReview');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:3000';
const TEMP_USER = '__test_suite_admin';
const TEMP_PWD = 'TestSuite#2026!';

test('Project AI review normalizes evidence and rejects unknown source keys', () => {
  const result = normalizeProjectReview(
    {
      overall_status: 'watch',
      summary: 'โครงการมีงวดงานและหลักประกันที่ต้องติดตาม',
      risks: [
        { level: 'high', title: 'หลักประกันใกล้หมดอายุ', detail: 'ควรตรวจเอกสารฉบับจริง', source_key: 'guarantees' },
        { level: 'medium', title: 'หลักฐานไม่ได้อนุญาต', detail: 'ข้อมูลไม่ควรใช้', source_key: 'outside' }
      ],
      questions: ['ยืนยันวันส่งมอบจริง'],
      next_steps: ['ให้เจ้าหน้าที่ตรวจเอกสารต้นฉบับ']
    },
    ['project', 'contract', 'milestones', 'guarantees', 'budgets', 'budget_lines', 'change_orders']
  );
  assert.equal(result.overall_status, 'watch');
  assert.equal(result.risks.length, 1);
  assert.equal(result.risks[0].source_key, 'guarantees');
});

test('PPIT Doc Integration Suite (Phases 1-3)', async (t) => {
  let adminToken = '';
  let testOutgoingId = null;
  let testIncomingId = null;

  // Create isolated temporary admin account for tests (does not touch user passwords)
  db.prepare(`DELETE FROM users WHERE username = ?`).run(TEMP_USER);
  db.prepare(
    `INSERT INTO users (username, password_hash, full_name, role, department, is_active, must_change_password)
     VALUES (?, ?, 'Test Runner Admin', 'admin', 'QA', 1, 0)`
  ).run(TEMP_USER, bcrypt.hashSync(TEMP_PWD, 10));

  t.after(() => {
    db.prepare(`DELETE FROM users WHERE username = ?`).run(TEMP_USER);
  });

  await t.test('Project budget, variation, milestone, guarantee, and retention schema', () => {
    db.exec('SAVEPOINT project_schema_test');
    try {
      const partnerId = Number(
        db.prepare(`INSERT INTO partners (partner_code, name) VALUES ('__PROJECT_SCHEMA_TEST__', 'ทดสอบโครงการ')`)
          .run().lastInsertRowid
      );
      const projectId = Number(
        db.prepare(
          `INSERT INTO projects (project_code, project_name, customer_partner_id)
           VALUES ('__PROJECT_SCHEMA_TEST__', 'ทดสอบโครงการ', ?)`
        ).run(partnerId).lastInsertRowid
      );
      const costCodeId = Number(
        db.prepare(
          `INSERT INTO project_cost_codes (cost_code, name, cost_type)
           VALUES ('__PROJECT_SCHEMA_TEST__', 'วัสดุทดสอบ', 'material')`
        ).run().lastInsertRowid
      );
      const budgetVersionId = Number(
        db.prepare(
          `INSERT INTO project_budget_versions (project_id, version_no, version_type, status)
           VALUES (?, 1, 'baseline', 'approved')`
        ).run(projectId).lastInsertRowid
      );
      const budgetLineId = Number(
        db.prepare(
          `INSERT INTO project_budget_lines
             (budget_version_id, line_no, cost_code_id, item_name, quantity, unit, unit_rate_satang, budget_amount_satang)
           VALUES (?, 1, ?, 'อุปกรณ์ทดสอบ', 2, 'ชิ้น', 50000, 100000)`
        ).run(budgetVersionId, costCodeId).lastInsertRowid
      );
      const changeOrderId = Number(
        db.prepare(
          `INSERT INTO project_change_orders (project_id, vo_number, title, status)
           VALUES (?, 'VO-TEST-01', 'เพิ่มอุปกรณ์', 'approved')`
        ).run(projectId).lastInsertRowid
      );
      db.prepare(
        `INSERT INTO project_change_order_lines
           (change_order_id, line_no, source_budget_line_id, cost_code_id, line_type, item_name,
            quantity_delta, unit, unit_rate_satang, amount_delta_satang)
         VALUES (?, 1, ?, ?, 'add', 'อุปกรณ์เพิ่ม', 1, 'ชิ้น', 50000, 50000)`
      ).run(changeOrderId, budgetLineId, costCodeId);

      db.prepare(
        `INSERT INTO project_budget_versions (project_id, version_no, version_type, status, source_change_order_id)
         VALUES (?, 2, 'variation', 'approved', ?)`
      ).run(projectId, changeOrderId);
      db.prepare(
        `INSERT INTO project_milestones (project_id, milestone_no, title, planned_amount_satang)
         VALUES (?, 1, 'ส่งมอบงานทดสอบ', 100000)`
      ).run(projectId);
      db.prepare(
        `INSERT INTO project_guarantees
           (project_id, guarantee_type, reference_no, amount_satang, expiry_date)
         VALUES (?, 'performance', 'BG-TEST-01', 10000, '2027-12-31')`
      ).run(projectId);

      const saleDocId = Number(
        db.prepare(
          `INSERT INTO sale_documents (doc_type, doc_number, doc_date, customer_name)
           VALUES ('TX', '__PROJECT_SCHEMA_TEST_TX__', '2026-12-09', 'ทดสอบโครงการ')`
        ).run().lastInsertRowid
      );
      db.prepare(
        `INSERT INTO project_retention_transactions
           (project_id, sale_doc_id, transaction_type, amount_satang, transaction_date)
         VALUES (?, ?, 'withheld', 5000, '2026-12-09')`
      ).run(projectId, saleDocId);

      assert.equal(
        db.prepare(`SELECT COUNT(*) AS count FROM project_budget_lines WHERE budget_version_id = ?`)
          .get(budgetVersionId).count,
        1
      );
      assert.throws(
        () =>
          db.prepare(
            `INSERT INTO project_budget_versions (project_id, version_no, version_type)
             VALUES (?, 3, 'baseline')`
          ).run(projectId),
        /UNIQUE constraint failed/
      );
      assert.throws(
        () =>
          db.prepare(
            `INSERT INTO project_retention_transactions
               (project_id, transaction_type, amount_satang, transaction_date)
             VALUES (?, 'released', 100, '2026-12-09')`
          ).run(projectId),
        /CHECK constraint failed/
      );
    } finally {
      db.exec('ROLLBACK TO project_schema_test');
      db.exec('RELEASE project_schema_test');
    }
  });

  await t.test('Project API enforces project membership and versioned VO approval', async () => {
    const adminLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: TEMP_PWD })
    });
    assert.equal(adminLogin.status, 200);
    const projectAdminToken = (await adminLogin.json()).token;
    const adminHeaders = { Authorization: `Bearer ${projectAdminToken}`, 'Content-Type': 'application/json' };
    const suffix = String(Date.now());
    const partnerCode = `__PROJECT_API_${suffix}__`;
    const projectCode = `PROJECT_API_${suffix}`;
    const staffUsername = `__project_staff_${suffix}`;
    const staffPassword = 'ProjectStaff#2026!';
    let projectId = null;
    let costCodeId = null;
    let staffId = null;

    try {
      const partnerResult = db
        .prepare(`INSERT INTO partners (partner_code, name) VALUES (?, 'ลูกค้าทดสอบ API โครงการ')`)
        .run(partnerCode);
      const partnerId = Number(partnerResult.lastInsertRowid);
      const userResult = db
        .prepare(
          `INSERT INTO users (username, password_hash, full_name, role, department, is_active, must_change_password)
           VALUES (?, ?, 'เจ้าหน้าที่ทดสอบโครงการ', 'staff', 'Project QA', 1, 0)`
        )
        .run(staffUsername, bcrypt.hashSync(staffPassword, 10));
      staffId = Number(userResult.lastInsertRowid);

      const projectResponse = await fetch(`${BASE}/api/projects`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          project_code: projectCode,
          project_name: 'ทดสอบ API โครงการ',
          customer_partner_id: partnerId
        })
      });
      assert.equal(projectResponse.status, 201);
      const project = (await projectResponse.json()).data;
      projectId = project.id;

      const previousAiEnabled = getSetting('ai_enabled', '1');
      setSetting('ai_enabled', '0');
      try {
        const aiReviewDisabled = await fetch(`${BASE}/api/projects/${projectId}/ai-review`, {
          method: 'POST',
          headers: adminHeaders
        });
        assert.equal(aiReviewDisabled.status, 503);
      } finally {
        setSetting('ai_enabled', previousAiEnabled);
      }

      const staffLogin = await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: staffUsername, password: staffPassword })
      });
      assert.equal(staffLogin.status, 200);
      const staffToken = (await staffLogin.json()).token;
      const staffHeaders = { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' };

      const hiddenList = await fetch(`${BASE}/api/projects`, { headers: staffHeaders });
      assert.deepEqual((await hiddenList.json()).data, []);
      const hiddenProject = await fetch(`${BASE}/api/projects/${projectId}`, { headers: staffHeaders });
      assert.equal(hiddenProject.status, 404);

      const costCodeResponse = await fetch(`${BASE}/api/project-cost-codes`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ cost_code: `MAT-${suffix}`, name: 'วัสดุทดสอบ', cost_type: 'material' })
      });
      assert.equal(costCodeResponse.status, 201);
      costCodeId = (await costCodeResponse.json()).data.id;

      const baselineResponse = await fetch(`${BASE}/api/projects/${projectId}/budget-versions`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ version_type: 'baseline' })
      });
      assert.equal(baselineResponse.status, 201);
      const baselineId = (await baselineResponse.json()).data.id;
      const addBudgetLines = await fetch(`${BASE}/api/projects/${projectId}/budget-versions/${baselineId}/lines`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          items: [
            {
              item_name: 'วัสดุตั้งต้น',
              quantity: 2,
              unit: 'ชิ้น',
              unit_rate_satang: 500,
              budget_amount_satang: 1000,
              cost_code_id: costCodeId
            }
          ]
        })
      });
      assert.equal(addBudgetLines.status, 201);
      const submitBaseline = await fetch(`${BASE}/api/projects/${projectId}/budget-versions/${baselineId}/submit`, {
        method: 'POST',
        headers: adminHeaders
      });
      assert.equal(submitBaseline.status, 200);
      const approveBaseline = await fetch(`${BASE}/api/projects/${projectId}/budget-versions/${baselineId}/approve`, {
        method: 'POST',
        headers: adminHeaders
      });
      assert.equal(approveBaseline.status, 200);

      const addMember = await fetch(`${BASE}/api/projects/${projectId}/members`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ user_id: staffId, project_role: 'site' })
      });
      assert.equal(addMember.status, 200);
      const visibleProject = await fetch(`${BASE}/api/projects/${projectId}`, { headers: staffHeaders });
      assert.equal(visibleProject.status, 200);

      const changeOrderResponse = await fetch(`${BASE}/api/projects/${projectId}/change-orders`, {
        method: 'POST',
        headers: staffHeaders,
        body: JSON.stringify({ vo_number: `VO-${suffix}`, title: 'เพิ่มวัสดุทดสอบ' })
      });
      assert.equal(changeOrderResponse.status, 201);
      const changeOrderId = (await changeOrderResponse.json()).data.id;
      const addChangeOrderLines = await fetch(
        `${BASE}/api/projects/${projectId}/change-orders/${changeOrderId}/lines`,
        {
          method: 'POST',
          headers: staffHeaders,
          body: JSON.stringify({
            items: [
              {
                line_type: 'add',
                item_name: 'วัสดุเพิ่ม',
                quantity_delta: 1,
                unit: 'ชิ้น',
                unit_rate_satang: 2500,
                amount_delta_satang: 2500,
                cost_code_id: costCodeId
              }
            ]
          })
        }
      );
      assert.equal(addChangeOrderLines.status, 201);

      const unauthorizedSubmit = await fetch(
        `${BASE}/api/projects/${projectId}/change-orders/${changeOrderId}/submit`,
        { method: 'POST', headers: staffHeaders }
      );
      assert.equal(unauthorizedSubmit.status, 403);
      const submitChangeOrder = await fetch(
        `${BASE}/api/projects/${projectId}/change-orders/${changeOrderId}/submit`,
        { method: 'POST', headers: adminHeaders }
      );
      assert.equal(submitChangeOrder.status, 200);
      const unauthorizedApproval = await fetch(
        `${BASE}/api/projects/${projectId}/change-orders/${changeOrderId}/approve`,
        { method: 'POST', headers: staffHeaders }
      );
      assert.equal(unauthorizedApproval.status, 403);

      const approveChangeOrder = await fetch(
        `${BASE}/api/projects/${projectId}/change-orders/${changeOrderId}/approve`,
        { method: 'POST', headers: adminHeaders }
      );
      assert.equal(approveChangeOrder.status, 200);
      const budgetVersions = await fetch(`${BASE}/api/projects/${projectId}/budget-versions`, {
        headers: adminHeaders
      });
      const versions = (await budgetVersions.json()).data;
      assert.equal(versions.length, 2);
      assert.equal(versions[0].status, 'approved');
      assert.equal(
        versions[0].lines.reduce((total, line) => total + line.budget_amount_satang, 0),
        3500
      );
    } finally {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (projectId) {
          db.prepare(`DELETE FROM project_retention_transactions WHERE project_id = ?`).run(projectId);
          db.prepare(`DELETE FROM project_guarantees WHERE project_id = ?`).run(projectId);
          db.prepare(`DELETE FROM project_milestones WHERE project_id = ?`).run(projectId);
          db.prepare(
            `DELETE FROM project_change_order_lines
             WHERE change_order_id IN (SELECT id FROM project_change_orders WHERE project_id = ?)`
          ).run(projectId);
          db.prepare(
            `DELETE FROM project_budget_lines
             WHERE budget_version_id IN (SELECT id FROM project_budget_versions WHERE project_id = ?)`
          ).run(projectId);
          db.prepare(`DELETE FROM project_budget_versions WHERE project_id = ?`).run(projectId);
          db.prepare(`DELETE FROM project_change_orders WHERE project_id = ?`).run(projectId);
          db.prepare(`DELETE FROM project_members WHERE project_id = ?`).run(projectId);
          db.prepare(`DELETE FROM projects WHERE id = ?`).run(projectId);
        }
        if (costCodeId) db.prepare(`DELETE FROM project_cost_codes WHERE id = ?`).run(costCodeId);
        if (staffId) db.prepare(`DELETE FROM users WHERE id = ?`).run(staffId);
        db.prepare(`DELETE FROM partners WHERE partner_code = ?`).run(partnerCode);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  });

  await t.test('1. Public endpoints & offline Thai font assets', async () => {
    const [brandRes, fontRes, htmlRes] = await Promise.all([
      fetch(`${BASE}/api/public/brand`),
      fetch(`${BASE}/fonts/fonts.css`),
      fetch(`${BASE}/`)
    ]);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(fontRes.status, 200);
    const etag = brandRes.headers.get('etag');
    assert.ok(etag);
    const brand304 = await fetch(`${BASE}/api/public/brand`, { headers: { 'If-None-Match': etag } });
    assert.equal(brand304.status, 304);
    const missingAsset = await fetch(`${BASE}/assets/non-existent-chunk.js`);
    assert.equal(missingAsset.status, 404);
    const brand = await brandRes.json();
    assert.ok(brand.company_name.includes('แปซิฟิก'));
  });

  await t.test('2. Auth login, forced password change check, and file-ticket issuance', async () => {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: TEMP_PWD })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.token);
    adminToken = data.token;
  });

  await t.test('3. Incoming document registry (PPIT-RC) + Reply linkage', async () => {
    const h = { Authorization: `Bearer ${adminToken}` };
    const nextRes = await fetch(`${BASE}/api/incoming/next-number`, { headers: h });
    if (nextRes.status === 403) return; // Skip remaining if default password enforcement is active
    assert.equal(nextRes.status, 200);
    const nextData = await nextRes.json();
    assert.ok(nextData.doc_number.startsWith('PPIT-RC'));

    const form = new FormData();
    form.set('doc_date', '2026-11-28');
    form.set('received_date', '2026-11-28');
    form.set('sender_org', 'รพ.อุดรธานี');
    form.set('subject', 'ทดสอบหนังสือรับอัตโนมัติ');
    const fixture = 'PPIT isolated incoming attachment';
    form.set('file', new Blob([fixture], { type: 'text/plain' }), 'incoming-fixture.txt');
    const createdRes = await fetch(`${BASE}/api/incoming`, { method: 'POST', headers: h, body: form });
    assert.equal(createdRes.status, 201);
    const created = await createdRes.json();
    testIncomingId = created.data.id;
    const filePath = created.data.file_path;
    assert.match(filePath, /^uploads\/incoming\/[\d-]+_incoming-fixture\.txt$/);
    const fs = require('node:fs');
    const path = require('node:path');
    t.after(() => fs.rmSync(path.resolve(__dirname, '..', filePath), { force: true }));
    const attachment = await fetch(`${BASE}/api/files?path=${encodeURIComponent(filePath)}`, { headers: h });
    assert.equal(attachment.status, 200);
    assert.equal(await attachment.text(), fixture);
  });

  await t.test('4. Outgoing doc: BEGIN IMMEDIATE numbering, Digital Sign, Lock, Verify, Void', async () => {
    if (!testIncomingId) return;
    const h = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };
    const emps = await (await fetch(`${BASE}/api/employees`, { headers: h })).json();
    const approver = emps.data.find((e) => e.is_approver);
    assert.ok(approver);

    const outRes = await fetch(`${BASE}/api/outgoing`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        category: 'หนังสือราชการ',
        category_code: 'OF',
        doc_date: '2026-11-28',
        subject: 'ทดสอบลงนามและล็อกเอกสาร',
        recipient: 'รพ.อุดรธานี',
        reference_incoming_id: testIncomingId,
        approver_employee_id: approver.id,
        body_content: 'ทดสอบเนื้อหาหนังสือ'
      })
    });
    assert.equal(outRes.status, 201);
    const outDoc = (await outRes.json()).data;
    testOutgoingId = outDoc.id;

    // Delete must be blocked (405 Method Not Allowed)
    const delRes = await fetch(`${BASE}/api/outgoing/${testOutgoingId}`, { method: 'DELETE', headers: h });
    assert.equal(delRes.status, 405);

    // Approve with digital signature
    const sig = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const appRes = await fetch(`${BASE}/api/outgoing/${testOutgoingId}/approve`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ approver_employee_id: approver.id, signature_override: sig })
    });
    assert.equal(appRes.status, 200);
    const appData = await appRes.json();
    assert.ok(appData.verify_code);

    // Edit after approval must be locked (409 Conflict)
    const lockRes = await fetch(`${BASE}/api/outgoing/${testOutgoingId}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ subject: 'แอบแก้หลังลงนาม' })
    });
    assert.equal(lockRes.status, 409);

    // Public verification must succeed
    const verRes = await fetch(
      `${BASE}/api/public/verify?no=${encodeURIComponent(outDoc.doc_number)}&code=${encodeURIComponent(appData.verify_code)}`
    );
    const verData = await verRes.json();
    assert.equal(verData.valid, true);

    // Void document (preserves number)
    const voidRes = await fetch(`${BASE}/api/outgoing/${testOutgoingId}/void`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ reason: 'ทดสอบยกเลิกเอกสาร' })
    });
    assert.equal(voidRes.status, 200);
  });

  await t.test('5. Cleanup test incoming doc & check server pagination + ticket', async (step) => {
    if (!testIncomingId) return;
    const h = { Authorization: `Bearer ${adminToken}` };
    await fetch(`${BASE}/api/incoming/${testIncomingId}`, { method: 'DELETE', headers: h });

    const insert = db.prepare("INSERT INTO contracts (contract_no, title, agency) VALUES (?, ?, 'Pagination fixture')");
    const ids = Array.from({ length: 12 }, (_, index) =>
      insert.run(`__PAGINATION_${index}`, '__PAGINATION_FIXTURE__').lastInsertRowid
    );
    step.after(() => {
      const remove = db.prepare('DELETE FROM contracts WHERE id = ?');
      for (const id of ids) remove.run(id);
    });
    const url = `${BASE}/api/contracts?q=__PAGINATION_FIXTURE__&limit=10`;
    const pageRes = await fetch(`${url}&page=1`, { headers: h });
    const pageData = await pageRes.json();
    assert.equal(pageData.data.length, 10);
    assert.equal(pageData.pagination.total, 12);
    const secondPage = await (await fetch(`${url}&page=2`, { headers: h })).json();
    assert.equal(secondPage.data.length, 2);

    const tRes = await fetch(`${BASE}/api/auth/file-ticket`, { method: 'POST', headers: h });
    const tData = await tRes.json();
    assert.ok(tData.ticket);
  });

  await t.test('6. Partners Registry (Government & Private CRUD, Contacts & Summary)', async () => {
    const h = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };

    const sumRes = await fetch(`${BASE}/api/partners/summary`, { headers: h });
    assert.equal(sumRes.status, 200);
    const sumData = await sumRes.json();
    assert.ok(sumData.summary.total >= 1);

    const createRes = await fetch(`${BASE}/api/partners`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        sector: 'private',
        org_type: 'บริษัทจำกัด',
        partner_role: 'vendor',
        name: 'บริษัท ทดสอบระบบ จำกัด',
        short_name: 'ทดสอบระบบ',
        tax_id: '0105559999999',
        province: 'อุดรธานี',
        contact_name: 'สมชาย ทดสอบ',
        contact_phone: '0812345678',
        contacts: [
          { full_name: 'สมหญิง ฝ่ายบัญชี', position: 'นักบัญชี', phone: '0899998888', email: 'acc@test.co.th' }
        ]
      })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).data;
    assert.ok(created.partner_code.startsWith('PRV-'));

    const listRes = await fetch(`${BASE}/api/partners?sector=private&search=${encodeURIComponent('0105559999999')}`, { headers: h });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.data.some((p) => p.id === created.id));

    const detailRes = await fetch(`${BASE}/api/partners/${created.id}`, { headers: h });
    assert.equal(detailRes.status, 200);
    const detailData = await detailRes.json();
    assert.equal(detailData.data.contacts.length, 1);

    const updRes = await fetch(`${BASE}/api/partners/${created.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ partner_role: 'both', credit_term_days: 45 })
    });
    assert.equal(updRes.status, 200);
    const updData = await updRes.json();
    assert.equal(updData.data.partner_role, 'both');
    assert.equal(updData.data.credit_term_days, 45);

    const delRes = await fetch(`${BASE}/api/partners/${created.id}`, { method: 'DELETE', headers: h });
    assert.equal(delRes.status, 200);
  });

  await t.test('7. Contract→partner linking by ID, alias merge & duplicate detection', async () => {
    const h = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };
    const mkPartner = async (name) => {
      const r = await fetch(`${BASE}/api/partners`, {
        method: 'POST',
        headers: h,
        body: JSON.stringify({ sector: 'government', org_type: 'โรงพยาบาลรัฐ', name, short_name: name, contact_name: name === 'รพ.ทดสอบสระบรี' ? 'ผู้ติดต่อเดิม' : '' })
      });
      assert.equal(r.status, 201);
      return (await r.json()).data;
    };
    const mkContract = async (agency, no) => {
      const r = await fetch(`${BASE}/api/contracts`, { method: 'POST', headers: h, body: JSON.stringify({ contract_no: no, agency }) });
      assert.equal(r.status, 201);
      return (await r.json()).data;
    };

    const A = await mkPartner('รพ.ทดสอบสระบุรี');
    const B = await mkPartner('รพ.ทดสอบสระบรี'); // misspelt duplicate of A

    const cA = await mkContract(A.name, 'LNK-A-1');
    const cB = await mkContract(B.name, 'LNK-B-1');
    const cX = await mkContract('หน่วยงานที่ไม่มีในฐานข้อมูล-xyz', 'LNK-X-1');
    assert.equal(cA.partner_id, A.id);
    assert.equal(cB.partner_id, B.id);
    assert.equal(cX.partner_id, null);

    // duplicate detection finds the typo pair
    const dup = await (await fetch(`${BASE}/api/partners/duplicates`, { headers: h })).json();
    const wanted = [A.id, B.id].sort().join();
    assert.ok(dup.data.some((p) => [p.a.id, p.b.id].sort().join() === wanted));

    // staff cannot merge
    const STAFF = '__test_suite_staff';
    db.prepare(`DELETE FROM users WHERE username = ?`).run(STAFF);
    db.prepare(
      `INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password) VALUES (?, ?, 'Test Staff', 'staff', 1, 0)`
    ).run(STAFF, bcrypt.hashSync(TEMP_PWD, 10));
    const staffLogin = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: STAFF, password: TEMP_PWD })
      })
    ).json();
    const denied = await fetch(`${BASE}/api/partners/${A.id}/merge`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffLogin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ drop_id: B.id })
    });
    assert.equal(denied.status, 403);

    // admin merge B -> A
    const m = await fetch(`${BASE}/api/partners/${A.id}/merge`, { method: 'POST', headers: h, body: JSON.stringify({ drop_id: B.id }) });
    assert.equal(m.status, 200);
    const mj = await m.json();
    assert.equal(mj.contracts_moved, 1);
    const moved = db.prepare(`SELECT partner_id FROM contracts WHERE id IN (?, ?)`).all(cA.id, cB.id);
    assert.ok(moved.every((r) => r.partner_id === A.id));
    assert.equal((await fetch(`${BASE}/api/partners/${B.id}`, { headers: h })).status, 404);
    const merged = (await (await fetch(`${BASE}/api/partners/${A.id}`, { headers: h })).json()).data;
    assert.ok(merged.aliases.includes('รพ.ทดสอบสระบรี'));
    assert.equal(merged.contact_name, 'ผู้ติดต่อเดิม'); // empty field filled from the merged partner

    // old spelling still links to the kept partner; changing agency re-links
    const cB2 = await mkContract(B.name, 'LNK-B-2');
    assert.equal(cB2.partner_id, A.id);
    const put = await fetch(`${BASE}/api/contracts/${cX.id}`, { method: 'PUT', headers: h, body: JSON.stringify({ agency: A.name }) });
    assert.equal(put.status, 200);
    assert.equal(db.prepare(`SELECT partner_id FROM contracts WHERE id = ?`).get(cX.id).partner_id, A.id);

    // merging a partner with itself is rejected
    const self = await fetch(`${BASE}/api/partners/${A.id}/merge`, { method: 'POST', headers: h, body: JSON.stringify({ drop_id: A.id }) });
    assert.equal(self.status, 400);

    for (const c of [cA, cB, cB2, cX]) {
      await fetch(`${BASE}/api/contracts/${c.id}`, { method: 'DELETE', headers: h });
    }
    await fetch(`${BASE}/api/partners/${A.id}`, { method: 'DELETE', headers: h });
    db.prepare(`DELETE FROM users WHERE username = ?`).run(STAFF);
  });

  await t.test('8. Bulk PDF upload: filename parsing, duplicate skip, non-PDF skip, partner auto-create', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { PDFDocument } = require('pdf-lib');

    const pdf = await PDFDocument.create();
    pdf.addPage().drawText(`bulk upload test ${Date.now()} ${Math.random()}`);
    const bytes = await pdf.save();
    const fname =
      'สัญญาตัวจริง เลขที่ 9001 สัญญาประเภทซื้อขายคอมพิวเตอร์ สัญญาเลขที่ TEST-9001-2568 หน่วยงาน ทดสอบอัปโหลดสัญญา.pdf';

    const send = () => {
      const fd = new FormData();
      fd.append('files', new Blob([bytes], { type: 'application/pdf' }), fname);
      fd.append('files', new Blob(['not a pdf'], { type: 'text/plain' }), 'note.txt');
      return fetch(`${BASE}/api/contracts/bulk-upload`, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: fd });
    };

    const r1 = await send();
    assert.equal(r1.status, 201);
    const j1 = await r1.json();
    assert.equal(j1.imported, 1);
    assert.equal(j1.skipped, 1);
    const item = j1.items.find((i) => i.status === 'imported');
    assert.ok(item);
    assert.equal(item.contract_no, 'TEST-9001-2568');
    assert.equal(item.page_count, 1);

    const row = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(item.id);
    assert.equal(row.ref_no, '9001');
    assert.equal(row.contract_type, 'ซื้อขายคอมพิวเตอร์');
    assert.equal(row.budget_year, '2568');
    assert.equal(row.agency, 'ทดสอบอัปโหลดสัญญา');
    assert.equal(row.file_hash.length, 64);
    assert.equal(row.needs_review, 1);
    assert.ok(row.partner_id, 'contract should be linked to an auto-created partner');
    assert.equal(db.prepare(`SELECT name FROM partners WHERE id = ?`).get(row.partner_id).name, 'ทดสอบอัปโหลดสัญญา');
    const absFile = path.join(__dirname, '..', row.file_path);
    assert.ok(fs.existsSync(absFile));
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM contract_installments WHERE contract_id = ?`).get(row.id).c, 1);

    const r2 = await send();
    const j2 = await r2.json();
    assert.equal(j2.imported, 0);
    assert.equal(j2.skipped, 2);
    assert.ok(j2.items.some((i) => String(i.reason || '').includes('ซ้ำ')));

    // cleanup of everything this test created
    try { fs.unlinkSync(absFile); } catch {}
    db.prepare(`DELETE FROM contracts WHERE id = ?`).run(row.id);
    db.prepare(`DELETE FROM partners WHERE id = ?`).run(row.partner_id);
  });

  await t.test('9. Token revocation, login lockout per client IP behind a trusted proxy, PFX passphrase source', async () => {
    const jsonH = { 'Content-Type': 'application/json' };
    const login = (username, password, extra = {}) =>
      fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { ...jsonH, ...extra }, body: JSON.stringify({ username, password }) });

    // role change revokes the old token (DB trigger bumps token_version)
    const STAFF2 = '__test_suite_staff2';
    db.prepare(`DELETE FROM users WHERE username = ?`).run(STAFF2);
    db.prepare(
      `INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password) VALUES (?, ?, 'Test Staff 2', 'staff', 1, 0)`
    ).run(STAFF2, bcrypt.hashSync(TEMP_PWD, 10));
    const sTok = (await (await login(STAFF2, TEMP_PWD)).json()).token;
    assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${sTok}` } })).status, 200);
    db.prepare(`UPDATE users SET role = 'admin' WHERE username = ?`).run(STAFF2);
    assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${sTok}` } })).status, 401);
    db.prepare(`DELETE FROM users WHERE username = ?`).run(STAFF2);

    // login lockout is keyed on the real client IP (X-Forwarded-For honoured from loopback proxy only)
    const attacker = { 'X-Forwarded-For': '203.0.113.50' };
    for (let i = 0; i < 5; i++) {
      assert.equal((await login('__lock_probe', 'wrong-pass', attacker)).status, 401);
    }
    assert.equal((await login('__lock_probe', 'wrong-pass', attacker)).status, 429);
    // a different client (no XFF → 127.0.0.1) is NOT locked out by the attacker's failures
    assert.equal((await login('__lock_probe', 'wrong-pass')).status, 401);
    const logged = db.prepare(`SELECT detail FROM activity_logs WHERE action = 'LOGIN_FAIL' AND detail LIKE '%203.0.113.50%' LIMIT 1`).get();
    assert.ok(logged, 'audit log should record the forwarded client IP');

    // password change revokes older tokens and returns a fresh one
    const tokenA = (await (await login(TEMP_USER, TEMP_PWD)).json()).token;
    const NEW_PWD = 'TestSuite#2027!';
    const cp = await fetch(`${BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: { ...jsonH, Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ current_password: TEMP_PWD, new_password: NEW_PWD })
    });
    assert.equal(cp.status, 200);
    const tokenB = (await cp.json()).token;
    assert.ok(tokenB);
    assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${tokenA}` } })).status, 401);
    assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${tokenB}` } })).status, 200);

    // PFX passphrase: env wins, otherwise falls back to the (warned) legacy default
    const { resolvePassphrase } = require('../server/httpsServer');
    const prev = process.env.PPIT_PFX_PASSPHRASE;
    process.env.PPIT_PFX_PASSPHRASE = 'from-env';
    assert.deepEqual(resolvePassphrase(), { value: 'from-env', legacy: false });
    delete process.env.PPIT_PFX_PASSPHRASE;
    assert.equal(resolvePassphrase().legacy, true);
    if (prev !== undefined) process.env.PPIT_PFX_PASSPHRASE = prev;
  });

  await t.test('Workspace mode leaves HTTPS to the reverse proxy even with a legacy certificate', (testContext) => {
    const fs = require('node:fs');
    const path = require('node:path');
    const { startHttpsServer } = require('../server/httpsServer');
    const { DATA_DIR } = require('../server/db');
    const certificate = path.join(DATA_DIR, 'ssl', 'ppit-doc.pfx');
    const existsSync = fs.existsSync;
    const previousPorts = process.env.PPIT_WORKSPACE_PORTS;
    process.env.PPIT_WORKSPACE_PORTS = '1';
    testContext.after(() => {
      if (previousPorts === undefined) delete process.env.PPIT_WORKSPACE_PORTS;
      else process.env.PPIT_WORKSPACE_PORTS = previousPorts;
    });
    testContext.mock.method(fs, 'existsSync', (file) => file === certificate || existsSync(file));
    const readCertificate = testContext.mock.method(fs, 'readFileSync', fs.readFileSync);

    assert.equal(startHttpsServer({}), null);
    assert.ok(readCertificate.mock.calls.every(({ arguments: [file] }) => file !== certificate));
  });

  await t.test('10. 4-Role RBAC, granular permissions, Remember Me, Force Logout & Passkeys API', async () => {
    const VIEWER = '__test_suite_viewer';
    const APPROVER = '__test_suite_approver';
    const PASS = 'RbacPass#2026!';
    db.prepare(`DELETE FROM users WHERE username IN (?, ?)`).run(VIEWER, APPROVER);

    // Note: adminToken had password rotated to TestSuite#2027! in test 9; login cleanly for admin
    const adminLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
    });
    assert.equal(adminLoginRes.status, 200);
    const freshAdminToken = (await adminLoginRes.json()).token;
    const adminH = { Authorization: `Bearer ${freshAdminToken}`, 'Content-Type': 'application/json' };

    // Create viewer & approver users (verifies 4-role CHECK constraint)
    const vCreate = await fetch(`${BASE}/api/users`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ username: VIEWER, password: PASS, full_name: 'Viewer User', role: 'viewer', department: 'Audit' })
    });
    assert.equal(vCreate.status, 201);
    const viewerUser = (await vCreate.json()).data;
    assert.equal(viewerUser.role, 'viewer');

    const aCreate = await fetch(`${BASE}/api/users`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ username: APPROVER, password: PASS, full_name: 'Executive Approver', role: 'approver', department: 'Exec' })
    });
    assert.equal(aCreate.status, 201);
    assert.equal((await aCreate.json()).data.role, 'approver');

    // Viewer logs in with temp password, changes password, then logs in with remember_me: true
    const initLogin = await (await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: VIEWER, password: PASS })
    })).json();
    assert.equal(initLogin.user.must_change_password, true);

    const VIEWER_PASS2 = 'ViewerNewPass#2026!';
    const cpViewer = await fetch(`${BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${initLogin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ current_password: PASS, new_password: VIEWER_PASS2 })
    });
    assert.equal(cpViewer.status, 200);

    // Login as viewer with remember_me: true
    const vLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: VIEWER, password: VIEWER_PASS2, remember_me: true })
    });
    assert.equal(vLoginRes.status, 200);
    const vLoginData = await vLoginRes.json();
    assert.equal(vLoginData.user.role, 'viewer');
    assert.equal(vLoginData.user.permissions.can_write_docs, false);
    assert.equal(vLoginData.user.permissions.view_contract_values, false);
    assert.ok(vLoginData.user.last_login_at, 'last_login_at should be set on login');

    const viewerH = { Authorization: `Bearer ${vLoginData.token}`, 'Content-Type': 'application/json' };
    assert.equal((await fetch(`${BASE}/api/partners`, { method: 'POST', headers: viewerH, body: JSON.stringify({ name: 'Should Block' }) })).status, 403);
    assert.equal((await fetch(`${BASE}/api/reports/summary`, { headers: viewerH })).status, 403);
    assert.equal((await fetch(`${BASE}/api/export/contracts`, { headers: viewerH })).status, 403);

    // Create a temp contract as admin and check viewer sees masked contract_value === null
    const cRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ contract_no: '__RBAC-MASK-01', agency: 'หน่วยงานทดสอบ', contract_value: 55000 })
    });
    assert.equal(cRes.status, 201);
    const cId = (await cRes.json()).data.id;

    const vList = await (await fetch(`${BASE}/api/contracts?q=__RBAC-MASK-01`, { headers: viewerH })).json();
    const maskedRow = (vList.data || []).find((c) => c.id === cId);
    assert.ok(maskedRow);
    assert.equal(maskedRow.contract_value, null);
    await fetch(`${BASE}/api/contracts/${cId}`, { method: 'DELETE', headers: adminH });

    // Override view_contract_values via PUT /api/users/:id -> must revoke existing token immediately
    const uUpd = await fetch(`${BASE}/api/users/${viewerUser.id}`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ permissions: { view_contract_values: true } })
    });
    assert.equal(uUpd.status, 200);
    assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: viewerH })).status, 401);

    // Re-login & verify override + admin force-logout
    const vTok2 = (await (await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: VIEWER, password: VIEWER_PASS2 })
    })).json()).token;
    const me2 = await (await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${vTok2}` } })).json();
    assert.equal(me2.user.permissions.view_contract_values, true);

    assert.equal((await fetch(`${BASE}/api/users/${viewerUser.id}/force-logout`, { method: 'POST', headers: adminH })).status, 200);
    assert.equal((await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${vTok2}` } })).status, 401);

    // Passkeys API checks (use X-Forwarded-Host because Fetch blocks overriding Host header)
    const stLocal = await (
      await fetch(`${BASE}/api/auth/passkeys/status`, { headers: { 'X-Forwarded-Host': 'localhost:3000' } })
    ).json();
    assert.equal(stLocal.supported, true);
    assert.equal(stLocal.rpId, 'localhost');

    const stIp = await (
      await fetch(`${BASE}/api/auth/passkeys/status`, { headers: { 'X-Forwarded-Host': '183.89.207.216:3443' } })
    ).json();
    assert.equal(stIp.supported, false);
    assert.equal(stIp.reason, 'IP_ADDRESS_NOT_SUPPORTED');

    const regOptRes = await fetch(`${BASE}/api/auth/passkeys/register/options`, {
      method: 'POST',
      headers: { ...adminH, 'X-Forwarded-Host': 'localhost:3000', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ promotion: false })
    });
    assert.equal(regOptRes.status, 200);
    const regOptData = await regOptRes.json();
    assert.equal(regOptData.options.rp.id, 'localhost');
    assert.match(regOptData.options.user.id, /^[A-Za-z0-9_-]+$/);
    assert.notEqual(regOptData.options.user.id.length % 4, 1);

    const loginOptRes = await fetch(`${BASE}/api/auth/passkeys/login/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-Host': 'localhost:3000', Origin: 'http://localhost:3000' }
    });
    assert.equal(loginOptRes.status, 200);
    const loginOptData = await loginOptRes.json();
    assert.deepEqual(loginOptData.options.allowCredentials, []);
    assert.ok(loginOptData.challengeToken);

    const unknownVerify = await fetch(`${BASE}/api/auth/passkeys/login/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-Host': 'localhost:3000', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ response: { id: 'dGVzdC11bmtub3duLWNyZWQ' }, challengeToken: loginOptData.challengeToken })
    });
    assert.equal(unknownVerify.status, 404);
    assert.equal((await unknownVerify.json()).code, 'CREDENTIAL_NOT_FOUND');

    // Contract Control Code (PPIT-CTXXXX) auto-numbering & duplicate protection
    const nextRefData = await (await fetch(`${BASE}/api/contracts/next-ref-no`, { headers: adminH })).json();
    assert.match(nextRefData.ref_no, /^PPIT-CT-?\d{4}$/);

    const ctRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        contract_no: '__CT-CTRL-01',
        agency: 'หน่วยงานทดสอบรหัสคุม',
        guarantee_type: 'เงินสด',
        guarantee_book_no: 'BK-TEST-99',
        guarantee_no: '1234'
      })
    });
    assert.equal(ctRes.status, 201);
    const ctCreated = (await ctRes.json()).data;
    assert.match(ctCreated.ref_no, /^PPIT-CT-?\d{4}$/);
    assert.equal(ctCreated.guarantee_book_no, 'BK-TEST-99');
    assert.equal(ctCreated.guarantee_no, '1234');

    const bookSearchRes = await fetch(`${BASE}/api/contracts?q=BK-TEST-99`, { headers: adminH });
    assert.equal(bookSearchRes.status, 200);
    const bookSearchList = (await bookSearchRes.json()).data || [];
    assert.ok(bookSearchList.some((c) => c.id === ctCreated.id), 'should find contract by guarantee_book_no');

    const bookPutRes = await fetch(`${BASE}/api/contracts/${ctCreated.id}`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ guarantee_book_no: 'BK-TEST-100' })
    });
    assert.equal(bookPutRes.status, 200);
    assert.equal((await bookPutRes.json()).data.guarantee_book_no, 'BK-TEST-100');

    const dupCtRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ ref_no: ctCreated.ref_no, contract_no: '__CT-CTRL-02', agency: 'หน่วยงานซ้ำ' })
    });
    assert.equal(dupCtRes.status, 409);

    await fetch(`${BASE}/api/contracts/${ctCreated.id}`, { method: 'DELETE', headers: adminH });

    // Contract Storage Folder Explorer API & path traversal protection
    const stListRes = await fetch(`${BASE}/api/contracts/storage/list?root=uploads`, { headers: adminH });
    assert.equal(stListRes.status, 200);
    const stList = await stListRes.json();
    assert.ok(Array.isArray(stList.roots));
    assert.ok(Array.isArray(stList.folders));
    assert.ok(Array.isArray(stList.files));

    const travRes = await fetch(`${BASE}/api/contracts/storage/list?root=uploads&path=../../server`, { headers: adminH });
    assert.equal(travRes.status, 400);

    const vTok3 = (await (await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: VIEWER, password: VIEWER_PASS2 })
    })).json()).token;
    const mkdirBlocked = await fetch(`${BASE}/api/contracts/storage/mkdir`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${vTok3}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ root: 'uploads', name: '__test_storage_dir' })
    });
    assert.equal(mkdirBlocked.status, 403);

    const mkdirOk = await fetch(`${BASE}/api/contracts/storage/mkdir`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ root: 'uploads', name: '__test_storage_dir' })
    });
    assert.equal(mkdirOk.status, 201);

    const stList2 = await (await fetch(`${BASE}/api/contracts/storage/list?root=uploads`, { headers: adminH })).json();
    assert.ok(stList2.folders.some((f) => f.name === '__test_storage_dir'));

    const delDir = await fetch(`${BASE}/api/contracts/storage/item`, {
      method: 'DELETE',
      headers: adminH,
      body: JSON.stringify({ root: 'uploads', path: '__test_storage_dir' })
    });
    assert.equal(delDir.status, 200);

    // Public URL setting inside admin notify-settings (default + validation + trailing slash normalization)
    const notifyGet1 = await (await fetch(`${BASE}/api/admin/notify-settings`, { headers: adminH })).json();
    assert.equal(notifyGet1.app_public_url, 'https://183.89.207.216:3443');

    const badUrlRes = await fetch(`${BASE}/api/admin/notify-settings`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ app_public_url: 'ftp://bad' })
    });
    assert.equal(badUrlRes.status, 400);

    const goodUrlRes = await fetch(`${BASE}/api/admin/notify-settings`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ app_public_url: 'https://183.89.207.216:3443/' })
    });
    assert.equal(goodUrlRes.status, 200);

    const notifyGet2 = await (await fetch(`${BASE}/api/admin/notify-settings`, { headers: adminH })).json();
    assert.equal(notifyGet2.app_public_url, 'https://183.89.207.216:3443');

    // AI Assistant status endpoint (non-admin authenticated access) + RBAC / keyword / partner context checks
    const aiStatusAdminRes = await fetch(`${BASE}/api/ai/status`, { headers: adminH });
    assert.equal(aiStatusAdminRes.status, 200);
    const aiStatusAdmin = await aiStatusAdminRes.json();
    assert.equal(aiStatusAdmin.ok, true);
    assert.ok(aiStatusAdmin.model);
    assert.equal(typeof aiStatusAdmin.indexedContracts, 'number');
    assert.equal(typeof aiStatusAdmin.totalContracts, 'number');

    const aiStatusViewerRes = await fetch(`${BASE}/api/ai/status`, { headers: { Authorization: `Bearer ${vTok3}` } });
    assert.equal(aiStatusViewerRes.status, 200);

    const kws = aiClient.extractSearchKeywords('ช่วยดูสัญญา รพ.อุดรธานี หน่อยครับ');
    assert.ok(!kws.includes('ช่วย'));
    assert.ok(kws.includes('อุดรธานี') || kws.includes('รพ.อุดรธานี'));

    const viewerNoPerm = { id: 999, role: 'viewer', permissions: { page_contracts: true, page_partners: true, page_approvals: false, view_contract_values: false } };
    const adminActor = { id: 1, role: 'admin' };
    assert.equal(aiClient.detectVoiceAction('เปิดหน้าคู่ค้า', viewerNoPerm)?.page, 'partners');
    assert.equal(aiClient.detectVoiceAction('เปิดหน้าอนุมัติออนไลน์', viewerNoPerm), null);
    assert.equal(aiClient.detectVoiceAction('เปิดหน้าอนุมัติออนไลน์', adminActor)?.page, 'approvals');

    const aiCtRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        contract_no: '__AI-CTX-01',
        agency: 'โรงพยาบาลทดสอบ AI',
        contract_value: 987654,
        delivery_date: '0000-00-00',
        status: 'ดำเนินการ'
      })
    });
    assert.equal(aiCtRes.status, 201);
    const aiCt = (await aiCtRes.json()).data;

    const ctxViewer = await aiClient.buildAiContext({ message: `${aiCt.ref_no} คู่ค้า`, user: viewerNoPerm });
    assert.equal(ctxViewer.canViewValues, false);
    assert.ok(ctxViewer.contextBlock.includes(aiCt.ref_no));
    assert.ok(ctxViewer.contextBlock.includes('ฐานข้อมูลคู่ค้า/ลูกค้า'));
    assert.ok(!ctxViewer.contextBlock.includes('987654'));
    assert.ok(!ctxViewer.contextBlock.includes('0000-00-00'));

    const ctxAdmin = await aiClient.buildAiContext({ message: `${aiCt.ref_no}`, user: adminActor });
    assert.equal(ctxAdmin.canViewValues, true);
    assert.ok(ctxAdmin.contextBlock.includes('987654'));

    await fetch(`${BASE}/api/contracts/${aiCt.id}`, { method: 'DELETE', headers: adminH });

    // Structured Thai address fields for Organization Settings & Partners
    const addrSettingsPut = await fetch(`${BASE}/api/settings`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({
        company_address: '125/83 อาคารเอ หมู่ที่ 5 ซ.ลาดพร้าว 15 ถ.ศรีชมชื่น ต.หมากแข้ง\nอ.เมืองอุดรธานี จ.อุดรธานี 41000',
        company_address_line: '125/83 อาคารเอ ซ.ลาดพร้าว 15 ถ.ศรีชมชื่น',
        company_address_no: '125/83',
        company_address_building: 'อาคารเอ',
        company_address_moo: '5',
        company_address_soi: 'ลาดพร้าว 15',
        company_address_road: 'ศรีชมชื่น',
        company_address_subdistrict: 'หมากแข้ง',
        company_address_district: 'เมืองอุดรธานี',
        company_address_province: 'อุดรธานี',
        company_address_postal_code: '41000'
      })
    });
    assert.equal(addrSettingsPut.status, 200);
    const addrSettingsGet = await (await fetch(`${BASE}/api/settings`, { headers: adminH })).json();
    assert.equal(addrSettingsGet.settings.company_address_no, '125/83');
    assert.equal(addrSettingsGet.settings.company_address_building, 'อาคารเอ');
    assert.equal(addrSettingsGet.settings.company_address_moo, '5');
    assert.equal(addrSettingsGet.settings.company_address_soi, 'ลาดพร้าว 15');
    assert.equal(addrSettingsGet.settings.company_address_road, 'ศรีชมชื่น');
    assert.equal(addrSettingsGet.settings.company_address_subdistrict, 'หมากแข้ง');
    assert.equal(addrSettingsGet.settings.company_address_district, 'เมืองอุดรธานี');
    assert.equal(addrSettingsGet.settings.company_address_province, 'อุดรธานี');
    assert.equal(addrSettingsGet.settings.company_address_postal_code, '41000');

    const partnerAddrRes = await fetch(`${BASE}/api/partners`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        name: '__รพ.ทดสอบที่อยู่',
        sector: 'government',
        address_no: '99/1',
        address_building: 'อาคารบี ชั้น 3',
        address_moo: '2',
        address_soi: 'ซ.สุขุมวิท 24',
        address_road: 'ถ.ราชดำเนิน',
        address_subdistrict: 'คลองเตย',
        address_district: 'คลองเตย',
        province: 'กรุงเทพมหานคร',
        postal_code: '10110'
      })
    });
    assert.equal(partnerAddrRes.status, 201);
    const partnerAddr = (await partnerAddrRes.json()).data;
    assert.equal(partnerAddr.address_no, '99/1');
    assert.equal(partnerAddr.address_building, 'อาคารบี ชั้น 3');
    assert.equal(partnerAddr.address_moo, '2');
    assert.equal(partnerAddr.address_soi, 'ซ.สุขุมวิท 24');
    assert.equal(partnerAddr.address_road, 'ถ.ราชดำเนิน');
    assert.ok(partnerAddr.address_line.includes('99/1'));
    assert.ok(partnerAddr.address_line.includes('ซ.สุขุมวิท 24'));
    assert.ok(partnerAddr.address_line.includes('ถ.ราชดำเนิน'));
    assert.equal(partnerAddr.address_subdistrict, 'คลองเตย');
    assert.equal(partnerAddr.address_district, 'คลองเตย');
    assert.equal(partnerAddr.postal_code, '10110');
    assert.ok(partnerAddr.address.includes('99/1 อาคารบี ชั้น 3 หมู่ที่ 2 ซ.สุขุมวิท 24 ถ.ราชดำเนิน'));
    assert.ok(partnerAddr.address.includes('แขวงคลองเตย'));
    assert.ok(partnerAddr.address.includes('เขตคลองเตย'));
    assert.ok(partnerAddr.address.includes('10110'));

    const partnerAddrUpd = await fetch(`${BASE}/api/partners/${partnerAddr.id}`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({
        address_no: '88/1',
        address_building: 'ตึกซี',
        address_moo: '7',
        address_soi: '12',
        address_road: 'มิตรภาพ',
        address_subdistrict: 'ในเมือง',
        address_district: 'เมืองขอนแก่น',
        province: 'ขอนแก่น',
        postal_code: '40000'
      })
    });
    assert.equal(partnerAddrUpd.status, 200);
    const partnerAddr2 = (await partnerAddrUpd.json()).data;
    assert.equal(partnerAddr2.address_no, '88/1');
    assert.equal(partnerAddr2.address_building, 'ตึกซี');
    assert.equal(partnerAddr2.address_soi, '12');
    assert.equal(partnerAddr2.address_road, 'มิตรภาพ');
    assert.ok(partnerAddr2.address_line.includes('88/1 ตึกซี ซ.12 ถ.มิตรภาพ'));
    assert.ok(partnerAddr2.address.includes('ซ.12 ถ.มิตรภาพ'));
    assert.ok(partnerAddr2.address.includes('ต.ในเมือง'));
    assert.ok(partnerAddr2.address.includes('อ.เมืองขอนแก่น'));
    assert.equal(partnerAddr2.postal_code, '40000');

    // Thai postal code lookup API (all 77 provinces)
    const zip41000Res = await fetch(`${BASE}/api/thai-address/postal/41000`, { headers: adminH });
    assert.equal(zip41000Res.status, 200);
    const zip41000 = await zip41000Res.json();
    assert.equal(zip41000.found, true);
    assert.ok(zip41000.provinces.includes('อุดรธานี'));
    assert.ok(zip41000.districts.includes('เมืองอุดรธานี'));
    assert.ok(
      zip41000.entries.some(
        (e) => e.province === 'อุดรธานี' && e.district === 'เมืองอุดรธานี' && e.subdistrict === 'หมากแข้ง'
      )
    );

    const zip10110 = await (await fetch(`${BASE}/api/thai-address/postal/10110`, { headers: adminH })).json();
    assert.equal(zip10110.found, true);
    assert.ok(zip10110.provinces.includes('กรุงเทพมหานคร'));
    assert.ok(zip10110.districts.includes('คลองเตย'));
    assert.ok(zip10110.districts.includes('วัฒนา'));

    const zip99999 = await (await fetch(`${BASE}/api/thai-address/postal/99999`, { headers: adminH })).json();
    assert.equal(zip99999.found, false);
    assert.equal(zip99999.entries.length, 0);

    const zipBadRes = await fetch(`${BASE}/api/thai-address/postal/123`, { headers: adminH });
    assert.equal(zipBadRes.status, 400);

    // Reverse postal lookup + DBD Tax ID lookup unit & API tests
    const { findPostalCode } = require('../server/thaiAddress');
    const { parseDbdJuristicResponse, lookupDbdByTaxId } = require('../server/dbdLookup');

    assert.equal(
      findPostalCode({ province: 'กรุงเทพมหานคร', district: 'เขตบางรัก', subdistrict: 'สีลม' }),
      '10500'
    );
    assert.equal(
      findPostalCode({ province: 'จ.อุดรธานี', district: 'อ.เมืองอุดรธานี', subdistrict: 'ต.หมากแข้ง' }),
      '41000'
    );

    const parsedDbd = parseDbdJuristicResponse({
      status: { code: '1000', description: 'Success' },
      data: [
        {
          'cd:OrganizationJuristicPerson': {
            'cd:OrganizationJuristicID': '0107536000374',
            'cd:OrganizationJuristicNameTH': 'บริษัท ธนาคารกรุงเทพ จำกัด (มหาชน)',
            'cd:OrganizationJuristicNameEN': 'BANGKOK BANK PUBLIC COMPANY LIMITED',
            'cd:OrganizationJuristicType': 'บริษัทมหาชนจำกัด',
            'cd:OrganizationJuristicRegisterDate': '19930520',
            'cd:OrganizationJuristicStatus': 'ยังดำเนินกิจการอยู่',
            'cd:OrganizationJuristicObjective': {
              'td:JuristicObjective': {
                'td:JuristicObjectiveCode': '64191',
                'td:JuristicObjectiveTextTH': 'ธนาคารพาณิชย์',
                'td:JuristicObjectiveTextEN': 'Commercial banks'
              }
            },
            'cd:OrganizationJuristicRegisterCapital': '40000000000.0',
            'cd:OrganizationJuristicPaidUpCapital': '19088428940.00',
            'cd:OrganizationJuristicBranchName': 'สำนักงานใหญ่',
            'cd:OrganizationJuristicAddress': {
              'cr:AddressType': {
                'cd:AddressNo': '333',
                'cd:Building': 'อาคารสีลม',
                'cd:Floor': '5',
                'cd:Moo': null,
                'cd:Soi': 'ซ.พิพัฒน์',
                'cd:Road': 'สีลม',
                'cd:CitySubDivision': { 'cr:CitySubDivisionTextTH': 'สีลม' },
                'cd:City': { 'cr:CityTextTH': 'เขตบางรัก' },
                'cd:CountrySubDivision': { 'cr:CountrySubDivisionTextTH': 'กรุงเทพมหานคร' }
              }
            }
          }
        }
      ]
    });
    assert.ok(parsedDbd);
    assert.equal(parsedDbd.data.tax_id, '0107536000374');
    assert.equal(parsedDbd.data.org_type, 'บริษัทมหาชนจำกัด');
    assert.equal(parsedDbd.data.address_no, '333');
    assert.equal(parsedDbd.data.address_building, 'อาคารสีลม ชั้น 5');
    assert.equal(parsedDbd.data.address_soi, 'พิพัฒน์');
    assert.equal(parsedDbd.data.address_road, 'สีลม');
    assert.equal(parsedDbd.data.address_subdistrict, 'สีลม');
    assert.equal(parsedDbd.data.address_district, 'บางรัก');
    assert.equal(parsedDbd.data.province, 'กรุงเทพมหานคร');
    assert.equal(parsedDbd.data.postal_code, '10500');
    assert.equal(parsedDbd.data.register_date, '1993-05-20');
    assert.equal(parsedDbd.data.register_capital, 40000000000);
    assert.equal(parsedDbd.data.paid_up_capital, 19088428940);
    assert.equal(parsedDbd.data.tsic_code, '64191');
    assert.equal(parsedDbd.data.business_objective, 'ธนาคารพาณิชย์');
    assert.equal(parsedDbd.meta.is_active_juristic, true);

    const mockNotFound = await lookupDbdByTaxId('0105599999999', {
      fetchImpl: async () => ({
        ok: true,
        text: async () => JSON.stringify({ status: { code: '1004', description: 'No data available' }, data: [] })
      })
    });
    assert.equal(mockNotFound.found, false);
    assert.equal(mockNotFound.upstream_unavailable, undefined);

    const mockWaf403 = await lookupDbdByTaxId('0105599999998', {
      fetchImpl: async () => ({
        ok: false,
        status: 403,
        text: async () => '<html><body>Blocked by WAF</body></html>'
      })
    });
    assert.equal(mockWaf403.found, false);
    assert.equal(mockWaf403.upstream_unavailable, true);

    const taxBadRes = await fetch(`${BASE}/api/partners/lookup-tax-id/12345`, { headers: adminH });
    assert.equal(taxBadRes.status, 400);

    const taxGovRes = await fetch(`${BASE}/api/partners/lookup-tax-id/0994000160259`, { headers: adminH });
    assert.equal(taxGovRes.status, 200);
    const taxGov = await taxGovRes.json();
    assert.equal(taxGov.found, false);
    assert.equal(taxGov.is_government_tax_id, true);

    const dupTaxPartnerRes = await fetch(`${BASE}/api/partners`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        name: '__บจก.ทดสอบค้นหาเลขภาษี',
        name_en: 'TEST TAX CO., LTD.',
        sector: 'private',
        tax_id: '0105551234567',
        dbd_status: 'ยังดำเนินกิจการอยู่',
        register_date: '2008-01-15',
        register_capital: 5000000,
        paid_up_capital: 5000000,
        tsic_code: '46510',
        business_objective: 'ขายส่งคอมพิวเตอร์และซอฟต์แวร์'
      })
    });
    assert.equal(dupTaxPartnerRes.status, 201);
    const dupTaxPartner = (await dupTaxPartnerRes.json()).data;
    assert.equal(dupTaxPartner.name_en, 'TEST TAX CO., LTD.');
    assert.equal(dupTaxPartner.dbd_status, 'ยังดำเนินกิจการอยู่');
    assert.equal(dupTaxPartner.register_date, '2008-01-15');
    assert.equal(dupTaxPartner.register_capital, 5000000);
    assert.equal(dupTaxPartner.paid_up_capital, 5000000);
    assert.equal(dupTaxPartner.tsic_code, '46510');
    assert.equal(dupTaxPartner.business_objective, 'ขายส่งคอมพิวเตอร์และซอฟต์แวร์');
    assert.ok(dupTaxPartner.dbd_synced_at);

    const taxLocalDupRes = await fetch(
      `${BASE}/api/partners/lookup-tax-id/0105551234567?skip_external=1`,
      { headers: adminH }
    );
    assert.equal(taxLocalDupRes.status, 200);
    const taxLocalDup = await taxLocalDupRes.json();
    assert.equal(taxLocalDup.existing.length, 1);
    assert.equal(taxLocalDup.existing[0].id, dupTaxPartner.id);

    const taxExcludeRes = await fetch(
      `${BASE}/api/partners/lookup-tax-id/0105551234567?skip_external=1&exclude_id=${dupTaxPartner.id}`,
      { headers: adminH }
    );
    assert.equal(taxExcludeRes.status, 200);
    const taxExclude = await taxExcludeRes.json();
    assert.equal(taxExclude.existing.length, 0);

    const noTaxSyncRes = await fetch(`${BASE}/api/partners/${partnerAddr.id}/sync-dbd`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({})
    });
    assert.equal(noTaxSyncRes.status, 400);

    await fetch(`${BASE}/api/partners/${partnerAddr.id}`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ tax_id: '0994000160259' })
    });
    const govSyncRes = await fetch(`${BASE}/api/partners/${partnerAddr.id}/sync-dbd`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({})
    });
    assert.equal(govSyncRes.status, 200);
    const govSync = await govSyncRes.json();
    assert.equal(govSync.ok, false);
    assert.equal(govSync.is_government_tax_id, true);

    await fetch(`${BASE}/api/partners/${dupTaxPartner.id}`, { method: 'DELETE', headers: adminH });

    // Cross-module Partner Linkage (Contracts, Incoming, Outgoing + 360° Partner History)
    const linkCtRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        contract_no: '__LINK-CT-01',
        agency: partnerAddr.name,
        partner_id: partnerAddr.id
      })
    });
    assert.equal(linkCtRes.status, 201);
    const linkCt = (await linkCtRes.json()).data;
    assert.equal(linkCt.partner_id, partnerAddr.id);

    const ctDetailRes = await (await fetch(`${BASE}/api/contracts/${linkCt.id}`, { headers: adminH })).json();
    assert.equal(ctDetailRes.partner?.id, partnerAddr.id);
    assert.equal(ctDetailRes.partner?.postal_code, '40000');

    const linkIncRes = await fetch(`${BASE}/api/incoming`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        sender_org: partnerAddr.name,
        partner_id: partnerAddr.id,
        subject: 'ทดสอบเชื่อมคู่ค้าหนังสือรับ',
        reference_contract_id: linkCt.id
      })
    });
    assert.equal(linkIncRes.status, 201);
    const linkInc = (await linkIncRes.json()).data;
    assert.equal(linkInc.partner_id, partnerAddr.id);

    const incList = await (await fetch(`${BASE}/api/incoming?q=${encodeURIComponent(partnerAddr.partner_code)}`, { headers: adminH })).json();
    assert.ok(incList.data.some((r) => r.id === linkInc.id && r.partner_code === partnerAddr.partner_code && r.partner_postal_code === '40000'));

    const linkOutRes = await fetch(`${BASE}/api/outgoing`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        subject: 'ทดสอบเชื่อมคู่ค้าหนังสือออกสำหรับจ่าหน้าซอง',
        recipient: `ผู้อำนวยการ${partnerAddr.name}`,
        partner_id: partnerAddr.id,
        reference_contract_id: linkCt.id
      })
    });
    assert.equal(linkOutRes.status, 201);
    const linkOut = (await linkOutRes.json()).data;
    assert.equal(linkOut.partner_id, partnerAddr.id);

    const outList = await (await fetch(`${BASE}/api/outgoing?q=${encodeURIComponent(partnerAddr.partner_code)}`, { headers: adminH })).json();
    const matchedOut = outList.data.find((r) => r.id === linkOut.id);
    assert.ok(matchedOut);
    assert.equal(matchedOut.resolved_partner_id, partnerAddr.id);
    assert.equal(matchedOut.partner_postal_code, '40000');
    assert.equal(matchedOut.partner_address_subdistrict, 'ในเมือง');

    const partner360 = await (await fetch(`${BASE}/api/partners/${partnerAddr.id}`, { headers: adminH })).json();
    assert.ok(partner360.data.contracts.some((c) => c.id === linkCt.id));
    assert.ok(partner360.data.incoming.some((i) => i.id === linkInc.id));
    assert.ok(partner360.data.outgoing.some((o) => o.id === linkOut.id));

    // Data Reset API (admin-only, per-category + all, automatic pre-reset safety backup, sequence resets)
    const rstDenyRes = await fetch(`${BASE}/api/admin/data-reset/summary`, {
      headers: { Authorization: `Bearer ${vTok3}` }
    });
    assert.equal(rstDenyRes.status, 403);

    const rstSumRes = await fetch(`${BASE}/api/admin/data-reset/summary`, { headers: adminH });
    assert.equal(rstSumRes.status, 200);
    const rstSum = await rstSumRes.json();
    assert.equal(rstSum.ok, true);
    assert.equal(rstSum.categories.length, 17);

    const rstBadConfirm = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ targets: ['contracts'], confirm: 'NOPE' })
    });
    assert.equal(rstBadConfirm.status, 400);

    const rstBadTarget = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ targets: ['invalid_key'], confirm: 'RESET' })
    });
    assert.equal(rstBadTarget.status, 400);

    // Ensure at least 1 contract and 1 outgoing doc exist before selective reset
    await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ contract_no: '__RST-CT-01', agency: 'หน่วยงานทดสอบล้างข้อมูล' })
    });
    const outBeforeCount = db.prepare(`SELECT COUNT(*) AS c FROM outgoing_documents`).get().c;
    assert.ok(outBeforeCount >= 1);

    const rstCtRes = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ targets: ['contracts'], confirm: 'RESET' })
    });
    assert.equal(rstCtRes.status, 200);
    const rstCtData = await rstCtRes.json();
    assert.equal(rstCtData.ok, true);
    assert.match(rstCtData.safety_backup, /^pre-reset_\d{4}-\d{2}-\d{2}_\d{6}\.db$/);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM contracts`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM outgoing_documents`).get().c, outBeforeCount);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c >= 2);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM settings`).get().c >= 1);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM outgoing_categories`).get().c >= 1);

    // Confirm pre-reset safety backup appears in backups listing
    const bkAfterRst = await (await fetch(`${BASE}/api/admin/backups`, { headers: adminH })).json();
    assert.ok(bkAfterRst.backups.some((b) => b.name === rstCtData.safety_backup && b.kind === 'pre-reset'));

    // Full reset clears all business tables and resets outgoing_categories.next_seq = 1 while keeping users/settings
    const rstAllRes = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({ targets: ['all'], confirm: 'RESET' })
    });
    assert.equal(rstAllRes.status, 200);
    const rstAllData = await rstAllRes.json();
    assert.equal(rstAllData.ok, true);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM outgoing_documents`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM incoming_documents`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM partners`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM employees`).get().c, 0);
    const maxNextSeq = db.prepare(`SELECT MAX(next_seq) AS m FROM outgoing_categories`).get().m;
    assert.equal(maxNextSeq, 1);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c >= 2);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM settings`).get().c >= 1);

    db.prepare(`DELETE FROM users WHERE username IN (?, ?)`).run(VIEWER, APPROVER);
  });

  await t.test('11. Internal MFA: NFC & Thai ID Cards (HMAC storage), Passkey Step-Up, Policy Enforcement & Agent Download', async () => {
    const { validateThaiCidChecksum } = require('../server/routes/authCardRoutes');
    assert.equal(validateThaiCidChecksum('1100701234561'), true);
    assert.equal(validateThaiCidChecksum('1100701234569'), false);

    const adminLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
    });
    assert.equal(adminLoginRes.status, 200);
    const freshAdminToken = (await adminLoginRes.json()).token;
    const adminH = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${freshAdminToken}`
    };

    const MFA_USER = '__mfa_approver';
    await fetch(`${BASE}/api/users`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        username: MFA_USER,
        password: 'MfaUser!2026',
        full_name: 'ผู้อนุมัติ MFA ทดสอบ',
        role: 'approver',
        department: 'บริหาร'
      })
    });
    const mfaRow = db.prepare(`SELECT id FROM users WHERE username = ?`).get(MFA_USER);
    db.prepare(`UPDATE users SET must_change_password = 0 WHERE id = ?`).run(mfaRow.id);

    const mfaLogin = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: MFA_USER, password: 'MfaUser!2026' })
      })
    ).json();
    const mfaH = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${mfaLogin.token}`
    };

    const rawNfcUid = 'A1B2C3D499';
    const rawThaiCid = '1100701234561';

    // Register NFC + Thai ID cards
    const addNfcRes = await fetch(`${BASE}/api/auth/cards`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid, card_label: 'บัตร NFC ทดสอบ' })
    });
    assert.equal(addNfcRes.status, 201);
    const nfcCard = (await addNfcRes.json()).data;
    assert.equal(nfcCard.last4_masked, '••••D499');

    const dupNfcRes = await fetch(`${BASE}/api/auth/cards`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid })
    });
    assert.equal(dupNfcRes.status, 409);

    const badCidRes = await fetch(`${BASE}/api/auth/cards`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ card_type: 'thai_id', card_uid: '1100701234569' })
    });
    assert.equal(badCidRes.status, 400);

    const addCidRes = await fetch(`${BASE}/api/auth/cards`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ card_type: 'thai_id', card_uid: rawThaiCid, card_label: 'บัตร ปชช. ทดสอบ' })
    });
    assert.equal(addCidRes.status, 201);

    // Ensure DB NEVER stores raw NFC UID or raw 13-digit CID anywhere in user_auth_cards
    const storedCards = db.prepare(`SELECT card_hash, card_label, last4_masked FROM user_auth_cards WHERE user_id = ?`).all(mfaRow.id);
    assert.equal(storedCards.length, 2);
    for (const sc of storedCards) {
      assert.match(sc.card_hash, /^[a-f0-9]{64}$/);
      assert.ok(!sc.card_hash.includes(rawThaiCid));
      assert.ok(!sc.card_label.includes(rawThaiCid));
      assert.ok(!sc.last4_masked.includes('11007'));
    }

    // Card login before PIN is set -> 400
    const noPinLoginRes = await fetch(`${BASE}/api/auth/login-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid, pin: '246810' })
    });
    assert.equal(noPinLoginRes.status, 400);

    // Set 6-digit approval PIN
    const setPinRes = await fetch(`${BASE}/api/auth/approval-pin`, {
      method: 'PUT',
      headers: mfaH,
      body: JSON.stringify({ pin: '246810' })
    });
    assert.equal(setPinRes.status, 200);

    // Wrong PIN -> 401
    const wrongPinRes = await fetch(`${BASE}/api/auth/login-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid, pin: '999999' })
    });
    assert.equal(wrongPinRes.status, 401);

    // Valid NFC + PIN & Thai ID + PIN login
    const nfcLoginRes = await fetch(`${BASE}/api/auth/login-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid, pin: '246810' })
    });
    assert.equal(nfcLoginRes.status, 200);
    const nfcLoginData = await nfcLoginRes.json();
    assert.equal(nfcLoginData.user.username, MFA_USER);

    const cidLoginRes = await fetch(`${BASE}/api/auth/login-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_type: 'thai_id', card_uid: rawThaiCid, pin: '246810' })
    });
    assert.equal(cidLoginRes.status, 200);

    // Suspend NFC card -> 401, then re-enable -> 200
    await fetch(`${BASE}/api/auth/cards/${nfcCard.id}/toggle`, { method: 'PATCH', headers: mfaH });
    const suspendedLogin = await fetch(`${BASE}/api/auth/login-card`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid, pin: '246810' })
    });
    assert.equal(suspendedLogin.status, 401);
    await fetch(`${BASE}/api/auth/cards/${nfcCard.id}/toggle`, { method: 'PATCH', headers: mfaH });

    // Create signatory employee linked to mfa user & enforce card_or_passkey policy
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const empRes = await fetch(`${BASE}/api/employees`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        full_name: 'ผู้ลงนาม MFA ทดสอบ',
        position: 'ผู้อำนวยการ',
        is_approver: true,
        user_id: mfaRow.id,
        signature_data: tinyPng
      })
    });
    assert.equal(empRes.status, 201);
    const empId = (await empRes.json()).data.id;
    db.prepare(`UPDATE employees SET user_id = ? WHERE id = ?`).run(mfaRow.id, empId);

    await fetch(`${BASE}/api/settings`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ approval_require_mfa: 'card_or_passkey' })
    });

    const out1Res = await fetch(`${BASE}/api/outgoing`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        category: 'หนังสือราชการ',
        category_code: 'OF',
        doc_date: '2026-12-09',
        subject: '__MFA_TEST_DOC_1',
        recipient: 'หน่วยงานทดสอบ',
        approver_employee_id: empId
      })
    });
    assert.equal(out1Res.status, 201);
    const out1 = (await out1Res.json()).data;

    // Approve without MFA under strict policy -> 403 requireMfa
    const strictBlocked = await fetch(`${BASE}/api/outgoing/${out1.id}/approve`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ approver_employee_id: empId, pin: '246810' })
    });
    assert.equal(strictBlocked.status, 403);
    assert.equal((await strictBlocked.json()).requireMfa, true);

    // Verify step-up with NFC + PIN and approve using step_up_token
    const stepUpRes = await fetch(`${BASE}/api/auth/cards/verify-stepup`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ card_type: 'nfc', card_uid: rawNfcUid, pin: '246810' })
    });
    assert.equal(stepUpRes.status, 200);
    const stepUpData = await stepUpRes.json();
    assert.ok(stepUpData.stepUpToken);

    const approve1 = await fetch(`${BASE}/api/outgoing/${out1.id}/approve`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({ approver_employee_id: empId, step_up_token: stepUpData.stepUpToken })
    });
    assert.equal(approve1.status, 200);
    const approve1Data = await approve1.json();
    assert.equal(approve1Data.auth_method, 'NFC + PIN');
    assert.equal(db.prepare(`SELECT approval_auth_method FROM outgoing_documents WHERE id = ?`).get(out1.id).approval_auth_method, 'NFC + PIN');

    // Direct Thai ID + PIN approval
    const out2Res = await fetch(`${BASE}/api/outgoing`, {
      method: 'POST',
      headers: adminH,
      body: JSON.stringify({
        category: 'หนังสือราชการ',
        category_code: 'OF',
        doc_date: '2026-12-09',
        subject: '__MFA_TEST_DOC_2',
        recipient: 'หน่วยงานทดสอบ',
        approver_employee_id: empId
      })
    });
    assert.equal(out2Res.status, 201);
    const out2 = (await out2Res.json()).data;
    const approve2 = await fetch(`${BASE}/api/outgoing/${out2.id}/approve`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({
        approver_employee_id: empId,
        card_type: 'thai_id',
        card_uid: rawThaiCid,
        pin: '246810'
      })
    });
    assert.equal(approve2.status, 200);
    assert.equal((await approve2.json()).auth_method, 'THAI_ID + PIN');

    // Passkey step-up options cleanly rejects when user has no passkeys
    const pkStepOptRes = await fetch(`${BASE}/api/auth/passkeys/stepup/options`, {
      method: 'POST',
      headers: mfaH,
      body: JSON.stringify({})
    });
    assert.equal(pkStepOptRes.status, 400);

    // Downloadable Windows Smart Card Agent endpoint
    const agentDlRes = await fetch(`${BASE}/api/auth/cards/agent-download/ppit-card-agent.ps1`, {
      headers: adminH
    });
    assert.equal(agentDlRes.status, 200);
    const agentBody = await agentDlRes.text();
    assert.ok(agentBody.includes('PpitThaiIdReader'));

    // Cleanup test MFA user, cards, employee, docs & reset policy
    await fetch(`${BASE}/api/settings`, {
      method: 'PUT',
      headers: adminH,
      body: JSON.stringify({ approval_require_mfa: 'optional' })
    });
    db.prepare(`DELETE FROM outgoing_documents WHERE id IN (?, ?)`).run(out1.id, out2.id);
    db.prepare(`DELETE FROM employees WHERE id = ?`).run(empId);
    db.prepare(`DELETE FROM users WHERE id = ?`).run(mfaRow.id);
  });

  await t.test('12. PPIT Sale Phase 1: Products, QT/BOQ math, Convert, Payment -> Auto RC & Contract sync, Void & RBAC', async () => {
    const freshLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
    });
    assert.equal(freshLogin.status, 200);
    const freshToken = (await freshLogin.json()).token;
    const h = { Authorization: `Bearer ${freshToken}`, 'Content-Type': 'application/json' };

    // 1. Products CRUD + Auto SKU
    const skuRes = await fetch(`${BASE}/api/products/next-sku?item_type=product`, { headers: h });
    assert.equal(skuRes.status, 200);
    const skuData = await skuRes.json();
    assert.ok(skuData.sku.startsWith('PRD-'));

    const prodRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        item_type: 'product',
        category: 'คอมพิวเตอร์',
        name: '__TEST_PC_ALLINONE',
        unit: 'เครื่อง',
        cost_price: 15000,
        sale_price: 20000,
        vat_mode: 'vat7'
      })
    });
    assert.equal(prodRes.status, 201);
    const prod = (await prodRes.json()).data;
    assert.equal(prod.cost_price, 15000);
    assert.equal(prod.sale_price, 20000);

    // 2. Contract + Installment fixture
    const ctRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        contract_no: '__SALE_TEST_CT01',
        contract_type: 'ซื้อขายคอมพิวเตอร์',
        agency: 'โรงพยาบาลทดสอบ PPIT Sale',
        title: 'จัดซื้อเครื่องคอมพิวเตอร์ทดลอง',
        contract_value: 205440
      })
    });
    assert.equal(ctRes.status, 201);
    const ctId = (await ctRes.json()).data.id;

    const instRes = await fetch(`${BASE}/api/contracts/${ctId}/installments`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        title: 'งวดที่ 1 ส่งมอบครบถ้วน',
        due_date: '2026-12-31',
        amount: 205440
      })
    });
    assert.equal(instRes.status, 201);
    const instId = (await instRes.json()).data.id;

    // 3. Create QT with BOQ cost, 4% discount, VAT 7% exclusive, WHT 3%, Retention 5%, Penalty 500
    // Items: qty 10 * 20,000 = 200,000; cost = 10 * 15,000 = 150,000
    // Discount 4% = 8,000 -> price_before_vat = 192,000; vat 7% = 13,440; grand_total = 205,440
    // WHT 3% of 192,000 = 5,760; Retention 5% of 205,440 = 10,272; Penalty = 500
    // Net Receivable = 205,440 - 5,760 - 10,272 - 500 = 188,908
    // Gross Profit = 192,000 - 150,000 = 42,000; Margin = 42,000 / 192,000 * 100 = 21.88%
    const qtRes = await fetch(`${BASE}/api/sale/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'QT',
        doc_date: '2026-12-09',
        customer_name: 'โรงพยาบาลทดสอบ PPIT Sale',
        customer_tax_id: '0994000123456',
        contract_id: ctId,
        installment_id: instId,
        subject: 'โครงการคอมพิวเตอร์ PPIT Sale',
        vat_mode: 'exclusive',
        vat_rate: 7,
        discount_type: 'percent',
        discount_value: 4,
        wht_rate: 3,
        retention_rate: 5,
        penalty_amount: 500,
        items: [
          {
            product_id: prod.id,
            sku: prod.sku,
            item_name: prod.name,
            qty: 10,
            unit: 'เครื่อง',
            unit_price: 20000,
            cost_unit: 15000
          }
        ]
      })
    });
    assert.equal(qtRes.status, 201);
    const qt = (await qtRes.json()).data;
    assert.ok(qt.doc_number.includes('-QT-'));
    assert.equal(qt.subtotal, 200000);
    assert.equal(qt.discount_amount, 8000);
    assert.equal(qt.price_before_vat, 192000);
    assert.equal(qt.vat_amount, 13440);
    assert.equal(qt.grand_total, 205440);
    assert.equal(qt.wht_amount, 5760);
    assert.equal(qt.retention_amount, 10272);
    assert.equal(qt.net_receivable, 188908);
    assert.equal(qt.total_cost, 150000);
    assert.equal(qt.gross_profit, 42000);
    assert.equal(qt.margin_percent, 21.88);

    // 4. QT Approval Lock: Draft QT cannot convert (409) until Approved, then Convert QT -> IV (201)
    const blockedConv = await fetch(`${BASE}/api/sale/documents/${qt.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'IV', doc_date: '2026-12-09' })
    });
    assert.equal(blockedConv.status, 409);

    const reqAppQt = await fetch(`${BASE}/api/sale/documents/${qt.id}/request-approval`, { method: 'POST', headers: h });
    assert.equal(reqAppQt.status, 200);
    const appQtRes = await fetch(`${BASE}/api/sale/documents/${qt.id}/approve`, { method: 'POST', headers: h, body: JSON.stringify({}) });
    assert.equal(appQtRes.status, 200);

    // Also test converting Approved QT -> SO + Project Workspace + Retention Release & Cash Sale QT -> RC
    const soConvRes = await fetch(`${BASE}/api/sale/documents/${qt.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'SO', doc_date: '2026-12-09' })
    });
    assert.equal(soConvRes.status, 201);
    const soDoc = (await soConvRes.json()).data;
    assert.ok(soDoc.doc_number.includes('-SO-'));
    const ensureProjRes = await fetch(`${BASE}/api/sale/orders/${soDoc.id}/ensure-project`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({})
    });
    assert.equal(ensureProjRes.status, 200);
    const wsRes = await fetch(`${BASE}/api/sale/orders/${soDoc.id}/workspace`, { headers: h });
    assert.equal(wsRes.status, 200);
    assert.ok((await wsRes.json()).project?.id);

    const convResJson = await fetch(`${BASE}/api/sale/documents/${qt.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'IV', doc_date: '2026-12-09' })
    });
    assert.equal(convResJson.status, 201);
    const iv = (await convResJson.json()).data;
    assert.ok(iv.doc_number.includes('-IV-'));
    assert.equal(iv.source_doc_id, qt.id);
    assert.equal(iv.balance_due, 188908);

    const qtAfter = (await (await fetch(`${BASE}/api/sale/documents/${qt.id}`, { headers: h })).json()).data;
    assert.equal(qtAfter.status, 'แปลงเอกสารแล้ว');
    assert.equal(
      db.prepare(`SELECT status FROM contract_installments WHERE id = ?`).get(instId).status,
      'วางบิลแล้ว'
    );

    // Delete on issued IV must be rejected (Void instead)
    const delIvRes = await fetch(`${BASE}/api/sale/documents/${iv.id}`, { method: 'DELETE', headers: h });
    assert.equal(delIvRes.status, 400);

    // 5. Partial payment then final payment with create_receipt=true -> auto RC & installment รับเงินแล้ว
    const pay1Res = await fetch(`${BASE}/api/sale/documents/${iv.id}/payments`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        payment_date: '2026-12-10',
        amount: 88908,
        payment_method: 'โอนเงินธนาคาร',
        create_receipt: false
      })
    });
    assert.equal(pay1Res.status, 201);
    const ivMid = (await pay1Res.json()).data;
    assert.equal(ivMid.status, 'รับชำระบางส่วน');
    assert.equal(ivMid.balance_due, 100000);

    const pay2Res = await fetch(`${BASE}/api/sale/documents/${iv.id}/payments`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        payment_date: '2026-12-12',
        amount: 100000,
        payment_method: 'กรมบัญชีกลาง (GFMIS)',
        create_receipt: true
      })
    });
    assert.equal(pay2Res.status, 201);
    const pay2Json = await pay2Res.json();
    assert.equal(pay2Json.data.status, 'รับชำระครบแล้ว');
    assert.equal(pay2Json.data.balance_due, 0);
    assert.ok(pay2Json.receipt && pay2Json.receipt.doc_type === 'RC');
    assert.equal(
      db.prepare(`SELECT status FROM contract_installments WHERE id = ?`).get(instId).status,
      'รับเงินแล้ว'
    );

    // 6. Convert IV -> CN + Void CN
    const cnRes = await fetch(`${BASE}/api/sale/documents/${iv.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'CN', doc_date: '2026-12-12', reason_text: 'ทดสอบลดหนี้' })
    });
    assert.equal(cnRes.status, 201);
    const cn = (await cnRes.json()).data;
    const voidRes = await fetch(`${BASE}/api/sale/documents/${cn.id}/void`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ reason_text: 'ออกใบลดหนี้ผิดรายการ' })
    });
    assert.equal(voidRes.status, 200);
    assert.equal((await voidRes.json()).data.status, 'ยกเลิก');

    // 7. Dashboard & Excel Export
    const dashRes = await fetch(`${BASE}/api/sale/dashboard`, { headers: h });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(dash.kpis && dash.aging && Array.isArray(dash.monthly_trend));

    const expRes = await fetch(`${BASE}/api/sale/export`, { headers: h });
    assert.equal(expRes.status, 200);

    // 8. Viewer role RBAC: cannot see cost/margin and cannot write sale documents
    const viewerUname = '__test_sale_viewer';
    db.prepare(`DELETE FROM users WHERE username = ?`).run(viewerUname);
    db.prepare(
      `INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password)
       VALUES (?, ?, 'Sale Viewer', 'viewer', 1, 0)`
    ).run(viewerUname, bcrypt.hashSync('ViewerPass#2026!', 10));
    const vLogin = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: viewerUname, password: 'ViewerPass#2026!' })
      })
    ).json();
    const vH = { Authorization: `Bearer ${vLogin.token}`, 'Content-Type': 'application/json' };

    const vProdRes = await fetch(`${BASE}/api/products`, { headers: vH });
    assert.equal(vProdRes.status, 200);
    const vProdRow = (await vProdRes.json()).data.find((x) => x.id === prod.id);
    assert.equal(vProdRow.cost_price, undefined);

    const vQtRes = await fetch(`${BASE}/api/sale/documents/${qt.id}`, { headers: vH });
    assert.equal(vQtRes.status, 200);
    const vQtData = (await vQtRes.json()).data;
    assert.equal(vQtData.total_cost, undefined);
    assert.equal(vQtData.margin_percent, undefined);
    assert.equal(vQtData.items[0].cost_unit, undefined);

    const vWriteBlock = await fetch(`${BASE}/api/sale/documents`, {
      method: 'POST',
      headers: vH,
      body: JSON.stringify({ doc_type: 'QT', customer_name: 'Test', items: [{ item_name: 'X', qty: 1, unit_price: 10 }] })
    });
    assert.equal(vWriteBlock.status, 403);

    // Cleanup all test fixtures & their auto journals
    db.prepare(`DELETE FROM journal_entries WHERE source_type IN ('sale_document', 'sale_payment') AND contract_id = ?`).run(ctId);
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'sale_document' AND source_id IN (?, ?, ?, ?)`).run(
      qt.id,
      iv.id,
      pay2Json.receipt.id,
      cn.id
    );
    db.prepare(`DELETE FROM sale_documents WHERE id IN (?, ?, ?, ?)`).run(
      qt.id,
      iv.id,
      pay2Json.receipt.id,
      cn.id
    );
    db.prepare(`DELETE FROM contracts WHERE id = ?`).run(ctId);
    db.prepare(`DELETE FROM products WHERE id = ?`).run(prod.id);
    db.prepare(`DELETE FROM users WHERE username = ?`).run(viewerUname);
  });

  await t.test('13. Phase 1.5: Extended Products, Vendors, Bundle BOQ, Stock Movements, Price History & Excel', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    const partnerRes = await fetch(`${BASE}/api/partners`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ sector: 'private', partner_role: 'vendor', name: '__TEST_VENDOR_SYN' })
    });
    assert.equal(partnerRes.status, 201);
    const vendorId = (await partnerRes.json()).data.id;

    const p1Res = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        item_type: 'product',
        brand: 'HP',
        model: 'ProOne 440 G9',
        part_number: '9U001',
        barcode: '8859001234561',
        name: '__TEST_HP_AIO',
        cost_price: 18000,
        sale_price: 23000,
        gov_price: 22500,
        wholesale_price: 21000,
        gov_ref_price: 24000,
        warranty_months: 36,
        track_stock: true,
        stock_qty: 5
      })
    });
    assert.equal(p1Res.status, 201);
    const p1 = (await p1Res.json()).data;
    assert.equal(p1.brand, 'HP');
    assert.equal(p1.gov_price, 22500);
    assert.equal(p1.barcode, '8859001234561');
    assert.ok(p1.product_code.startsWith('PRD-'));
    assert.equal(p1.sku, '');

    // Second product without manual SKU succeeds with unique auto product_code
    const pNoSkuRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ item_type: 'product', name: '__TEST_NO_SKU_2' })
    });
    assert.equal(pNoSkuRes.status, 201);
    const pNoSku = (await pNoSkuRes.json()).data;
    assert.ok(pNoSku.product_code.startsWith('PRD-'));
    assert.notEqual(pNoSku.product_code, p1.product_code);
    assert.equal(pNoSku.sku, '');

    // Third product with manual SKU + duplicate SKU check
    const pWithSkuRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ item_type: 'product', sku: 'HP-440G9-CUSTOM', name: '__TEST_WITH_MANUAL_SKU' })
    });
    assert.equal(pWithSkuRes.status, 201);
    const pWithSku = (await pWithSkuRes.json()).data;
    assert.equal(pWithSku.sku, 'HP-440G9-CUSTOM');
    assert.ok(pWithSku.product_code.startsWith('PRD-'));

    const dupManualSkuRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ item_type: 'product', sku: 'HP-440G9-CUSTOM', name: '__TEST_DUP_MANUAL_SKU' })
    });
    assert.equal(dupManualSkuRes.status, 409);

    // Duplicate barcode rejected (409)
    const dupBarcodeRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ item_type: 'product', barcode: '8859001234561', name: '__TEST_DUP_BARCODE' })
    });
    assert.equal(dupBarcodeRes.status, 409);

    // Lookup by exact barcode, product_code & manual SKU
    const byBcRes = await fetch(`${BASE}/api/products/by-barcode/8859001234561`, { headers: h });
    assert.equal(byBcRes.status, 200);
    assert.equal((await byBcRes.json()).data.id, p1.id);

    const byCodeRes = await fetch(`${BASE}/api/products/by-barcode/${encodeURIComponent(p1.product_code)}`, { headers: h });
    assert.equal(byCodeRes.status, 200);
    assert.equal((await byCodeRes.json()).data.id, p1.id);

    const bySkuRes = await fetch(`${BASE}/api/products/by-barcode/HP-440G9-CUSTOM`, { headers: h });
    assert.equal(bySkuRes.status, 200);
    assert.equal((await bySkuRes.json()).data.id, pWithSku.id);

    const byMissRes = await fetch(`${BASE}/api/products/by-barcode/NO-SUCH-CODE-999`, { headers: h });
    assert.equal(byMissRes.status, 404);

    // Update price -> records price_history
    const p1Upd = await fetch(`${BASE}/api/products/${p1.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ cost_price: 17500, sale_price: 22800 })
    });
    assert.equal(p1Upd.status, 200);

    // Attach Vendor
    const vPut = await fetch(`${BASE}/api/products/${p1.id}/vendors`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ vendors: [{ partner_id: vendorId, vendor_sku: 'SYN-HP-01', cost_price: 17200, lead_time_days: 2, is_preferred: true }] })
    });
    assert.equal(vPut.status, 200);

    // Create Bundle BOQ
    const bRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ item_type: 'bundle', name: '__TEST_OFFICE_BUNDLE' })
    });
    const bProd = (await bRes.json()).data;
    const bItemsPut = await fetch(`${BASE}/api/products/${bProd.id}/bundle-items`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ items: [{ child_product_id: p1.id, qty: 2 }], recalculate_bundle_price: true })
    });
    assert.equal(bItemsPut.status, 200);

    // Stock Movement IN + OUT
    const smIn = await fetch(`${BASE}/api/products/${p1.id}/stock-movements`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ movement_type: 'IN', qty: 3, notes: 'รับเพิ่มทดสอบ' })
    });
    assert.equal(smIn.status, 201);
    assert.equal((await smIn.json()).balance_after, 8);

    const detail = (await (await fetch(`${BASE}/api/products/${p1.id}/detail`, { headers: h })).json()).data;
    assert.equal(detail.vendors.length, 1);
    assert.equal(detail.price_history.length, 1);
    assert.equal(detail.stock_movements.length, 1);

    const expRes = await fetch(`${BASE}/api/products/export`, { headers: h });
    assert.equal(expRes.status, 200);
    const tplRes = await fetch(`${BASE}/api/products/excel-template`, { headers: h });
    assert.equal(tplRes.status, 200);

    const ExcelJS = require('exceljs');
    const expWb = new ExcelJS.Workbook();
    await expWb.xlsx.load(Buffer.from(await expRes.arrayBuffer()));
    const expHeaders = [];
    expWb.worksheets[0].getRow(1).eachCell((cell) => expHeaders.push(String(cell.value || '')));
    assert.ok(expHeaders.includes('รหัสสินค้า'));
    assert.ok(expHeaders.includes('SKU'));
    assert.ok(expHeaders.includes('บาร์โค้ด'));

    const tplWb = new ExcelJS.Workbook();
    await tplWb.xlsx.load(Buffer.from(await tplRes.arrayBuffer()));
    const tplHeaders = [];
    tplWb.worksheets[0].getRow(1).eachCell((cell) => tplHeaders.push(String(cell.value || '')));
    assert.ok(tplHeaders.includes('product_code'));
    assert.ok(tplHeaders.includes('sku'));
    assert.ok(tplHeaders.includes('barcode'));

    db.prepare(`DELETE FROM products WHERE id IN (?, ?, ?, ?)`).run(p1.id, pNoSku.id, pWithSku.id, bProd.id);
    db.prepare(`DELETE FROM partners WHERE id = ?`).run(vendorId);
  });

  await t.test('14. Phase 2: Purchasing (PO -> EXP), WHT 50 Tawi, PP30 VAT Report & RD Prep', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    const ctRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ contract_no: '__PUR_CT_01', agency: 'หน่วยงานซื้อทดสอบ', contract_value: 50000 })
    });
    const ctId = (await ctRes.json()).data.id;

    // 1. Create PO
    const poRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'PO',
        doc_date: '2026-12-05',
        vendor_name: 'บริษัท ซัพพลายเออร์ ทดสอบ จำกัด',
        vendor_tax_id: '0105555123456',
        contract_id: ctId,
        vat_mode: 'exclusive',
        wht_rate: 3,
        wht_form_type: 'PND53',
        items: [{ item_name: 'ค่าติดตั้งระบบเครือข่าย', qty: 1, unit: 'งาน', unit_price: 10000 }]
      })
    });
    assert.equal(poRes.status, 201);
    const po = (await poRes.json()).data;
    assert.equal(po.price_before_vat, 10000);
    assert.equal(po.vat_amount, 700);
    assert.equal(po.grand_total, 10700);
    assert.equal(po.wht_amount, 300);
    assert.equal(po.net_payable, 10400);

    const draftPoRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'PO',
        doc_date: '2026-12-05',
        status: 'ร่าง',
        vendor_name: 'ผู้ขายทดสอบสำหรับลบร่าง',
        items: [{ item_name: 'สินค้าทดสอบ', qty: 1, unit_price: 100 }]
      })
    });
    assert.equal(draftPoRes.status, 201);
    const draftPo = (await draftPoRes.json()).data;
    const deleteDraftPoRes = await fetch(`${BASE}/api/purchase/documents/${draftPo.id}`, {
      method: 'DELETE',
      headers: h
    });
    assert.equal(deleteDraftPoRes.status, 200);

    // 2. Convert PO -> EXP (records input VAT + AP + PJ journal)
    const expRes = await fetch(`${BASE}/api/purchase/documents/${po.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'EXP', doc_date: '2026-12-06', tax_invoice_no: 'TAX-9988' })
    });
    assert.equal(expRes.status, 201);
    const exp = (await expRes.json()).data;
    assert.equal(exp.balance_due, 10400);

    const deleteProcessedPoRes = await fetch(`${BASE}/api/purchase/documents/${po.id}`, {
      method: 'DELETE',
      headers: h
    });
    assert.equal(deleteProcessedPoRes.status, 409);
    assert.ok(db.prepare(`SELECT id FROM purchase_documents WHERE id = ?`).get(po.id));

    // 3. Pay EXP -> auto-generates 50 Tawi cert no + PV journal
    const payRes = await fetch(`${BASE}/api/purchase/documents/${exp.id}/pay`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ payment_date: '2026-12-06', amount: 10400, payment_method: 'โอนเงินธนาคาร' })
    });
    assert.equal(payRes.status, 200);
    const paidExp = (await payRes.json()).data;
    assert.equal(paidExp.status, 'ชำระแล้ว');
    assert.ok(paidExp.wht_cert_no.startsWith('WHT-'));

    // 4. VAT PP30, WHT PND53, RD Prep & Excel Tax Export
    const noTaxExpRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'EXP',
        doc_date: '2026-12-06',
        vendor_name: 'ร้านค้าไม่มีใบกำกับภาษี',
        vat_mode: 'exclude',
        vat_rate: 7,
        tax_invoice_no: '',
        items: [{ item_name: 'วัสดุเบ็ดเตล็ด', qty: 1, unit_price: 1000 }]
      })
    });
    assert.equal(noTaxExpRes.status, 201);
    const noTaxExp = (await noTaxExpRes.json()).data;

    const vatRep = await (await fetch(`${BASE}/api/tax/vat-report?period=2026-12`, { headers: h })).json();
    assert.ok(vatRep.pp30.input_vat >= 700);
    assert.equal((vatRep.sales_vat || []).some((r) => r.doc_type === 'IV'), false, 'IV must not be included in PP30 Output VAT');
    assert.equal((vatRep.purchase_vat || []).some((r) => r.id === noTaxExp.id), false, 'EXP without tax_invoice_no must not be included in PP30 Input VAT');
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'purchase_document' AND source_id = ?`).run(noTaxExp.id);
    db.prepare(`DELETE FROM purchase_document_items WHERE doc_id = ?`).run(noTaxExp.id);
    db.prepare(`DELETE FROM purchase_documents WHERE id = ?`).run(noTaxExp.id);

    const whtRep = await (await fetch(`${BASE}/api/tax/wht-report?period=2026-12&form=PND53`, { headers: h })).json();
    assert.ok(whtRep.summary.pnd53_wht >= 300);

    const rdRes = await fetch(`${BASE}/api/tax/rd-prep?period=2026-12&form=PND53`, { headers: h });
    assert.equal(rdRes.status, 200);
    const rdTxt = await rdRes.text();
    assert.ok(rdTxt.includes('0105555123456') && rdTxt.includes('300.00'));

    const vatXl = await fetch(`${BASE}/api/tax/vat-export?period=2026-12`, { headers: h });
    assert.equal(vatXl.status, 200);

    // 5. Auto-create central products/services & BOQ bundle from EXP bill items
    const autoExpRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'EXP',
        doc_date: '2026-12-06',
        vendor_name: 'ร้านค้า OCR ทดสอบ',
        tax_invoice_no: 'OCR-TAX-001',
        vat_mode: 'exclusive',
        auto_create_products: true,
        auto_create_boq_bundle: true,
        boq_bundle_name: 'ชุดกล้องวงจรปิด OCR ทดสอบ',
        items: [
          { item_name: 'กล้อง IP Camera OCR', qty: 2, unit: 'ตัว', unit_price: 2500, item_type: 'product' },
          { item_name: 'ค่าติดตั้งเดินสาย OCR', qty: 1, unit: 'งาน', unit_price: 1500, item_type: 'service' }
        ]
      })
    });
    assert.equal(autoExpRes.status, 201);
    const autoExpJson = await autoExpRes.json();
    assert.equal(autoExpJson.created_products.length, 2);
    assert.equal(autoExpJson.created_products[0].item_type, 'product');
    assert.equal(autoExpJson.created_products[1].item_type, 'service');
    assert.ok(autoExpJson.created_bundle?.id);
    assert.equal(autoExpJson.created_bundle.item_type, 'bundle');
    assert.equal(autoExpJson.created_bundle.items_count, 2);
    const bundleChildren = db
      .prepare(`SELECT * FROM product_bundle_items WHERE bundle_product_id = ?`)
      .all(autoExpJson.created_bundle.id);
    assert.equal(bundleChildren.length, 2);

    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'purchase_document' AND source_id = ?`).run(autoExpJson.data.id);
    db.prepare(`DELETE FROM purchase_document_items WHERE doc_id = ?`).run(autoExpJson.data.id);
    db.prepare(`DELETE FROM purchase_documents WHERE id = ?`).run(autoExpJson.data.id);
    db.prepare(`DELETE FROM product_bundle_items WHERE bundle_product_id = ?`).run(autoExpJson.created_bundle.id);
    db.prepare(`DELETE FROM products WHERE id IN (?, ?, ?)`).run(
      autoExpJson.created_products[0].id,
      autoExpJson.created_products[1].id,
      autoExpJson.created_bundle.id
    );

    db.prepare(`DELETE FROM journal_entries WHERE contract_id = ?`).run(ctId);
    db.prepare(`DELETE FROM journal_entries WHERE source_type IN ('purchase_document','purchase_payment') AND source_id IN (?, ?)`).run(po.id, exp.id);
    db.prepare(`DELETE FROM purchase_documents WHERE id IN (?, ?)`).run(exp.id, po.id);
    db.prepare(`DELETE FROM contracts WHERE id = ?`).run(ctId);
  });

  await t.test('15. Phase 3: Double-Entry Journals, Trial Balance, P&L, Balance Sheet, Contract P&L & Period Lock', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    const ctRes = await fetch(`${BASE}/api/contracts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ contract_no: '__ACC_CT_01', agency: 'หน่วยงานบัญชีทดสอบ', contract_value: 100000 })
    });
    const ctId = (await ctRes.json()).data.id;

    // Issue IV (10,000 + 700 VAT) + EXP (6,000 + 420 VAT) -> Profit = 4,000
    const ivRes = await fetch(`${BASE}/api/sale/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'IV',
        doc_date: '2026-11-15',
        customer_name: 'หน่วยงานบัญชีทดสอบ',
        contract_id: ctId,
        vat_mode: 'exclusive',
        items: [{ item_name: 'ซอฟต์แวร์ระบบ', qty: 1, unit_price: 10000 }]
      })
    });
    const iv = (await ivRes.json()).data;

    const expRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'EXP',
        doc_date: '2026-11-16',
        vendor_name: 'ซัพพลายเออร์บัญชี',
        contract_id: ctId,
        vat_mode: 'exclusive',
        items: [{ item_name: 'ลิขสิทธิ์ซอฟต์แวร์ต้นทุน', qty: 1, unit_price: 6000 }]
      })
    });
    const exp = (await expRes.json()).data;

    // Reject unbalanced manual JV
    const badJv = await fetch(`${BASE}/api/accounting/journals`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        entry_date: '2026-11-20',
        description: 'Unbalanced',
        lines: [
          { account_code: '1101', debit: 500, credit: 0 },
          { account_code: '3101', debit: 0, credit: 400 }
        ]
      })
    });
    assert.equal(badJv.status, 400);

    // Valid Trial Balance & Balance Sheet balanced checks
    const tb = await (await fetch(`${BASE}/api/accounting/trial-balance`, { headers: h })).json();
    assert.equal(tb.totals.is_balanced, true);

    const bs = await (await fetch(`${BASE}/api/accounting/balance-sheet?as_of=2026-11-30`, { headers: h })).json();
    assert.equal(bs.totals.is_balanced, true);

    const cpnl = await (await fetch(`${BASE}/api/accounting/contract-pnl`, { headers: h })).json();
    const row = cpnl.data.find((x) => x.id === ctId);
    assert.equal(row.billed_revenue, 10000);
    assert.equal(row.direct_expense, 6000);
    assert.equal(row.net_profit, 4000);

    // Close period 2026-11 -> posting into 2026-11 must fail 409
    const closeRes = await fetch(`${BASE}/api/accounting/periods/toggle`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ period_key: '2026-11', close: true })
    });
    assert.equal(closeRes.status, 200);

    const lockedJv = await fetch(`${BASE}/api/accounting/journals`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        entry_date: '2026-11-25',
        description: 'Blocked',
        lines: [
          { account_code: '1101', debit: 100, credit: 0 },
          { account_code: '3101', debit: 0, credit: 100 }
        ]
      })
    });
    assert.equal(lockedJv.status, 409);

    // Reopen period & cleanup
    await fetch(`${BASE}/api/accounting/periods/toggle`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ period_key: '2026-11', close: false })
    });
    db.prepare(`DELETE FROM journal_entries WHERE contract_id = ?`).run(ctId);
    db.prepare(`DELETE FROM sale_documents WHERE id = ?`).run(iv.id);
    db.prepare(`DELETE FROM purchase_documents WHERE id = ?`).run(exp.id);
    db.prepare(`DELETE FROM contracts WHERE id = ?`).run(ctId);
  });

  await t.test('16. Phase 4: Bank Reconciliation Auto-Match, Fixed Asset Depreciation & AR Overdue Notifier', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };
    const notifier = require('../server/notifier');

    // Create overdue IV + pay one IV to test Auto-Match & AR Notifier
    const overdueRes = await fetch(`${BASE}/api/sale/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'IV',
        doc_date: '2026-11-01',
        due_date: '2026-11-15',
        customer_name: 'ลูกค้าค้างชำระทดสอบ',
        vat_mode: 'none',
        items: [{ item_name: 'บริการรายเดือน', qty: 1, unit_price: 5000 }]
      })
    });
    const overdueIv = (await overdueRes.json()).data;

    const arMsg = notifier.buildArOverdueMessage();
    assert.ok(arMsg && arMsg.count >= 1 && arMsg.text.includes('ลูกค้าค้างชำระทดสอบ'));

    const paidIvRes = await fetch(`${BASE}/api/sale/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'IV',
        doc_date: '2026-12-08',
        customer_name: 'ลูกค้าโอนเงิน',
        vat_mode: 'none',
        items: [{ item_name: 'อุปกรณ์เน็ตเวิร์ก', qty: 1, unit_price: 12345 }]
      })
    });
    const paidIv = (await paidIvRes.json()).data;
    await fetch(`${BASE}/api/sale/documents/${paidIv.id}/payments`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ payment_date: '2026-12-09', amount: 12345, payment_method: 'โอนเงินธนาคาร' })
    });

    // Bank Account + Statement Import + Auto-Match
    const bankRes = await fetch(`${BASE}/api/finance/bank-accounts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ bank_name: 'ธนาคารกรุงไทย', account_no: '999-0-12345-6', account_name: 'PPIT Main' })
    });
    assert.equal(bankRes.status, 201);
    const bankId = (await bankRes.json()).data.id;

    const impRes = await fetch(`${BASE}/api/finance/bank-transactions/import`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        bank_account_id: bankId,
        transactions: [{ tx_date: '2026-12-09', description: 'รับโอนเงินลูกค้า', deposit: 12345, withdrawal: 0 }]
      })
    });
    assert.equal(impRes.status, 201);

    const matchRes = await fetch(`${BASE}/api/finance/bank-transactions/auto-match`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({})
    });
    assert.equal(matchRes.status, 200);
    assert.equal((await matchRes.json()).matched >= 1, true);

    // Fixed Asset + Idempotent Monthly Depreciation
    const assetRes = await fetch(`${BASE}/api/finance/assets`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        name: '__TEST_SERVER_DGX',
        purchase_date: '2026-12-01',
        purchase_cost: 60001,
        salvage_value: 1,
        useful_life_years: 5
      })
    });
    assert.equal(assetRes.status, 201);
    const asset = (await assetRes.json()).data;
    // Monthly straight line = (60001 - 1) / (5*12) = 1000.00
    const depRes = await fetch(`${BASE}/api/finance/assets/run-depreciation`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ period_key: '2026-12' })
    });
    assert.equal(depRes.status, 200);
    const dep1 = await depRes.json();
    assert.equal(dep1.processed, 1);
    assert.equal(dep1.total_depreciation, 1000);

    // Second run same period -> 0 processed (idempotent)
    const depRes2 = await fetch(`${BASE}/api/finance/assets/run-depreciation`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ period_key: '2026-12' })
    });
    assert.equal((await depRes2.json()).processed, 0);

    // Cleanup Phase 4 fixtures
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'asset_depreciation' AND source_id = ?`).run(asset.id);
    db.prepare(`DELETE FROM fixed_assets WHERE id = ?`).run(asset.id);
    db.prepare(`DELETE FROM bank_accounts WHERE id = ?`).run(bankId);
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'sale_document' AND source_id IN (?, ?)`).run(overdueIv.id, paidIv.id);
    const spRow = db.prepare(`SELECT id FROM sale_payments WHERE doc_id = ?`).get(paidIv.id);
    if (spRow) db.prepare(`DELETE FROM journal_entries WHERE source_type = 'sale_payment' AND source_id = ?`).run(spRow.id);
    db.prepare(`DELETE FROM sale_documents WHERE id IN (?, ?)`).run(overdueIv.id, paidIv.id);
  });

  await t.test('17. Phase 5: PO -> Partial/Full Goods Receipt (GR), Avg Cost, Serial Tracking, Issue, GR->EXP & Void', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    // 1. Create tracked product (stock=2, cost=10000)
    const prodRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        item_type: 'product',
        name: '__TEST_INV_SWITCH',
        cost_price: 10000,
        sale_price: 15000,
        warranty_months: 24,
        track_stock: true,
        stock_qty: 2,
        min_stock_qty: 5
      })
    });
    assert.equal(prodRes.status, 201);
    const prod = (await prodRes.json()).data;

    // 2. Create PO for qty 5 @ 12000
    const poRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'PO',
        doc_date: '2026-12-08',
        vendor_name: 'บริษัท เน็ตเวิร์ก ซัพพลาย จำกัด',
        items: [{ product_id: prod.id, sku: prod.sku, item_name: prod.name, qty: 5, unit: 'เครื่อง', unit_price: 12000 }]
      })
    });
    assert.equal(poRes.status, 201);
    const po = (await poRes.json()).data;
    const poItemId = po.items[0].id;

    // Appears in pending POs with remaining_qty = 5
    const pendingRes = await fetch(`${BASE}/api/inventory/pending-pos`, { headers: h });
    assert.equal(pendingRes.status, 200);
    const pendingPo = (await pendingRes.json()).data.find((x) => x.id === po.id);
    assert.ok(pendingPo);
    assert.equal(pendingPo.items[0].remaining_qty, 5);

    // 3. Partial GR #1: receive 3 @ 12000 with 3 Serials -> stock = 5, avg cost = (2*10000 + 3*12000)/5 = 11200
    const gr1Res = await fetch(`${BASE}/api/inventory/receipts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        gr_date: '2026-12-09',
        purchase_doc_id: po.id,
        delivery_note_no: 'DN-8801',
        warehouse_location: 'คลังหลัก A1',
        update_avg_cost: true,
        items: [
          {
            po_item_id: poItemId,
            product_id: prod.id,
            sku: prod.sku,
            item_name: prod.name,
            qty_ordered: 5,
            qty_received: 3,
            unit: 'เครื่อง',
            unit_cost: 12000,
            serial_numbers: 'SN-SW-001\nSN-SW-002\nSN-SW-003'
          }
        ]
      })
    });
    assert.equal(gr1Res.status, 201);
    const gr1 = (await gr1Res.json()).data;
    assert.equal(gr1.serials.length, 3);
    assert.equal(gr1.serials[0].warranty_expiry, '2028-12-09');

    const prodAfter1 = db.prepare(`SELECT stock_qty, cost_price FROM products WHERE id = ?`).get(prod.id);
    assert.equal(prodAfter1.stock_qty, 5);
    assert.equal(prodAfter1.cost_price, 11200);
    assert.equal(db.prepare(`SELECT status FROM purchase_documents WHERE id = ?`).get(po.id).status, 'รับบางส่วน');

    // 4. Final GR #2: receive remaining 2 -> stock = 7, PO = รับครบแล้ว
    const gr2Res = await fetch(`${BASE}/api/inventory/receipts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        gr_date: '2026-12-09',
        purchase_doc_id: po.id,
        update_avg_cost: false,
        items: [{ po_item_id: poItemId, product_id: prod.id, sku: prod.sku, item_name: prod.name, qty_ordered: 5, qty_received: 2, unit: 'เครื่อง', unit_cost: 12000 }]
      })
    });
    assert.equal(gr2Res.status, 201);
    const gr2 = (await gr2Res.json()).data;
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 7);
    assert.equal(db.prepare(`SELECT status FROM purchase_documents WHERE id = ?`).get(po.id).status, 'รับครบแล้ว');

    // 5. Issue 1 unit + mark SN-SW-001 as issued
    const issueRes = await fetch(`${BASE}/api/inventory/issue`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        movement_type: 'OUT',
        ref_doc_no: 'DO-TEST-01',
        items: [{ product_id: prod.id, qty: 1, serial_nos: 'SN-SW-001' }]
      })
    });
    assert.equal(issueRes.status, 201);
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 6);
    assert.equal(db.prepare(`SELECT status FROM product_serials WHERE serial_no = 'SN-SW-001'`).get().status, 'issued');

    // Reject over-issuing atomically, including earlier valid lines in the same request.
    const movementCountBeforeOverIssue = db
      .prepare(`SELECT COUNT(*) AS count FROM product_stock_movements WHERE product_id = ?`)
      .get(prod.id).count;
    const overIssueRes = await fetch(`${BASE}/api/inventory/issue`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        movement_type: 'OUT',
        ref_doc_no: 'DO-TEST-OVERISSUE',
        items: [
          { product_id: prod.id, qty: 1 },
          { product_id: prod.id, qty: 6 }
        ]
      })
    });
    assert.equal(overIssueRes.status, 409);
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 6);
    assert.equal(
      db.prepare(`SELECT COUNT(*) AS count FROM product_stock_movements WHERE product_id = ?`).get(prod.id).count,
      movementCountBeforeOverIssue
    );

    // 6. Create EXP bill directly from GR #1 -> auto-posts journal
    const expFromGrRes = await fetch(`${BASE}/api/inventory/receipts/${gr1.id}/create-expense`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ doc_date: '2026-12-09', vat_mode: 'exclusive' })
    });
    assert.equal(expFromGrRes.status, 201);
    const expDoc = (await expFromGrRes.json()).data;
    assert.equal(expDoc.price_before_vat, 36000);
    assert.equal(expDoc.vat_amount, 2520);

    // 7. Void GR #2 -> reverses stock (6 - 2 = 4) and reverts PO status to รับบางส่วน
    const voidGrRes = await fetch(`${BASE}/api/inventory/receipts/${gr2.id}/void`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ reason_text: 'ทดสอบยกเลิก GR' })
    });
    assert.equal(voidGrRes.status, 200);
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 4);
    assert.equal(db.prepare(`SELECT status FROM purchase_documents WHERE id = ?`).get(po.id).status, 'รับบางส่วน');

    // 8. Check overview, movements, serials, Excel export
    assert.equal((await fetch(`${BASE}/api/inventory/stock`, { headers: h })).status, 200);
    assert.equal((await fetch(`${BASE}/api/inventory/movements?product_id=${prod.id}`, { headers: h })).status, 200);
    assert.equal((await fetch(`${BASE}/api/inventory/serials?product_id=${prod.id}`, { headers: h })).status, 200);
    assert.equal((await fetch(`${BASE}/api/inventory/export`, { headers: h })).status, 200);

    // Cleanup Phase 5 fixtures
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'purchase_document' AND source_id IN (?, ?)`).run(po.id, expDoc.id);
    db.prepare(`DELETE FROM product_serials WHERE product_id = ?`).run(prod.id);
    db.prepare(`DELETE FROM goods_receipts WHERE id IN (?, ?)`).run(gr1.id, gr2.id);
    db.prepare(`DELETE FROM purchase_documents WHERE id IN (?, ?)`).run(po.id, expDoc.id);
    db.prepare(`DELETE FROM products WHERE id = ?`).run(prod.id);
  });

  await t.test('18. Phase 5+: Delivery Order (DO) + Auto COGS, S/N Warranty Lookup, Unified QT/PO Approval & ETDA e-Tax XML', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    // 1. Setup tracked product (stock=4, cost=10000) + receive 1 S/N via GR -> stock=5
    const prod = (
      await (
        await fetch(`${BASE}/api/products`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            item_type: 'product',
            name: '__TEST_DO_FIREWALL',
            cost_price: 10000,
            sale_price: 18000,
            warranty_months: 12,
            track_stock: true,
            stock_qty: 4
          })
        })
      ).json()
    ).data;

    const gr = (
      await (
        await fetch(`${BASE}/api/inventory/receipts`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            gr_date: '2026-12-08',
            update_avg_cost: false,
            items: [{ product_id: prod.id, sku: prod.sku, item_name: prod.name, qty_received: 1, unit_cost: 10000, serial_numbers: 'SN-WARRANTY-999' }]
          })
        })
      ).json()
    ).data;
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 5);

    // 2. QT Unified Approval
    const qt = (
      await (
        await fetch(`${BASE}/api/sale/documents`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            doc_type: 'QT',
            doc_date: '2026-12-09',
            status: 'ร่าง',
            customer_name: 'โรงพยาบาลทดสอบ จำกัด',
            customer_tax_id: '0105559998887',
            items: [{ product_id: prod.id, sku: prod.sku, item_name: prod.name, qty: 2, unit: 'เครื่อง', unit_price: 18000, cost_unit: 10000 }]
          })
        })
      ).json()
    ).data;

    const reqQtRes = await fetch(`${BASE}/api/sale/documents/${qt.id}/request-approval`, { method: 'POST', headers: h });
    assert.equal(reqQtRes.status, 200);

    // 3. PO Unified Approval + Reject
    const po1 = (
      await (
        await fetch(`${BASE}/api/purchase/documents`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            doc_type: 'PO',
            doc_date: '2026-12-09',
            status: 'ร่าง',
            vendor_name: 'ซัพพลายเออร์ A',
            items: [{ product_id: prod.id, item_name: prod.name, qty: 1, unit_price: 10000 }]
          })
        })
      ).json()
    ).data;
    const po2 = (
      await (
        await fetch(`${BASE}/api/purchase/documents`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({
            doc_type: 'PO',
            doc_date: '2026-12-09',
            status: 'ร่าง',
            vendor_name: 'ซัพพลายเออร์ B',
            items: [{ product_id: prod.id, item_name: prod.name, qty: 1, unit_price: 10000 }]
          })
        })
      ).json()
    ).data;

    await fetch(`${BASE}/api/purchase/documents/${po1.id}/request-approval`, { method: 'POST', headers: h });
    await fetch(`${BASE}/api/purchase/documents/${po2.id}/request-approval`, { method: 'POST', headers: h });

    const uni = await (await fetch(`${BASE}/api/approvals/unified`, { headers: h })).json();
    assert.ok(uni.quotations.some((q) => q.id === qt.id));
    assert.ok(uni.purchase_orders.some((p) => p.id === po1.id));

    const appQt = await fetch(`${BASE}/api/sale/documents/${qt.id}/approve`, { method: 'POST', headers: h, body: JSON.stringify({}) });
    assert.equal(appQt.status, 200);
    assert.equal((await appQt.json()).data.status, 'อนุมัติแล้ว');

    const appPo = await fetch(`${BASE}/api/purchase/documents/${po1.id}/approve`, { method: 'POST', headers: h, body: JSON.stringify({}) });
    assert.equal(appPo.status, 200);
    assert.equal((await appPo.json()).data.status, 'อนุมัติสั่งซื้อ');

    const rejPo = await fetch(`${BASE}/api/purchase/documents/${po2.id}/reject-approval`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ reason: 'ขอส่วนลดเพิ่ม' })
    });
    assert.equal(rejPo.status, 200);
    assert.equal(db.prepare(`SELECT status, rejection_reason FROM purchase_documents WHERE id = ?`).get(po2.id).status, 'ส่งกลับแก้ไข');

    // 4. Delivery Order (DO) -> stock 5 -> 3, Auto COGS Dr 5101 / Cr 1140 = 20000, Warranty check
    const doRes = await fetch(`${BASE}/api/inventory/deliveries`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        do_date: '2026-12-09',
        sale_doc_id: qt.id,
        customer_name: qt.customer_name,
        tracking_no: 'KERRY-9988',
        items: [{ product_id: prod.id, sku: prod.sku, item_name: prod.name, qty_delivered: 2, unit_cost: 10000, serial_numbers: 'SN-WARRANTY-999\nSN-WARRANTY-NEW' }]
      })
    });
    assert.equal(doRes.status, 201);
    const doDoc = (await doRes.json()).data;
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 3);
    assert.equal(doDoc.total_cogs, 20000);

    const cogsJournal = db
      .prepare(`SELECT * FROM journal_entries WHERE source_type = 'delivery_order' AND source_id = ? AND status = 'posted'`)
      .get(doDoc.id);
    assert.ok(cogsJournal);
    assert.equal(cogsJournal.total_debit, 20000);
    assert.equal(cogsJournal.total_credit, 20000);

    // Warranty lookup
    const warRes = await fetch(`${BASE}/api/inventory/warranty/SN-WARRANTY-999`, { headers: h });
    assert.equal(warRes.status, 200);
    const war = (await warRes.json()).data;
    assert.equal(war.status, 'issued');
    assert.equal(war.do_number, doDoc.do_number);
    assert.equal(war.is_under_warranty, true);

    // Void DO -> restores stock 3->5, restores serial, voids COGS journal
    const voidDo = await fetch(`${BASE}/api/inventory/deliveries/${doDoc.id}/void`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ reason_text: 'ทดสอบยกเลิก DO' })
    });
    assert.equal(voidDo.status, 200);
    assert.equal(db.prepare(`SELECT stock_qty FROM products WHERE id = ?`).get(prod.id).stock_qty, 5);
    assert.equal(db.prepare(`SELECT status FROM product_serials WHERE serial_no = 'SN-WARRANTY-999'`).get().status, 'in_stock');
    assert.equal(db.prepare(`SELECT status FROM journal_entries WHERE id = ?`).get(cogsJournal.id).status, 'void');

    // 5. Convert QT -> TX & export ETDA e-Tax XML
    const tx = (
      await (
        await fetch(`${BASE}/api/sale/documents/${qt.id}/convert`, {
          method: 'POST',
          headers: h,
          body: JSON.stringify({ target_type: 'TX', doc_date: '2026-12-09' })
        })
      ).json()
    ).data;
    const etaxRes = await fetch(`${BASE}/api/sale/documents/${tx.id}/etax-xml`, { headers: h });
    assert.equal(etaxRes.status, 200);
    assert.ok(String(etaxRes.headers.get('content-type') || '').includes('xml'));
    const etaxXml = await etaxRes.text();
    assert.ok(etaxXml.includes('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(etaxXml.includes('ER3-2560'));
    assert.ok(etaxXml.includes('<ram:TypeCode>388</ram:TypeCode>'));
    assert.ok(etaxXml.includes(tx.doc_number));

    // 6. TX -> RC convert sends draft RC job without settling TX until payment in RC
    const txToRcRes = await fetch(`${BASE}/api/sale/documents/${tx.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'RC', doc_date: '2026-12-09' })
    });
    assert.equal(txToRcRes.status, 201);
    const draftRc = (await txToRcRes.json()).data;
    assert.equal(draftRc.doc_type, 'RC');
    assert.equal(draftRc.status, 'ร่าง');
    assert.equal(Number(draftRc.paid_amount), 0);
    const txUnchanged = (await (await fetch(`${BASE}/api/sale/documents/${tx.id}`, { headers: h })).json()).data;
    assert.equal(txUnchanged.status, 'รอรับชำระ');
    assert.equal(Number(txUnchanged.balance_due), Number(tx.balance_due));
    assert.equal(Number(txUnchanged.paid_amount), 0);

    const dupDraftRcRes = await fetch(`${BASE}/api/sale/documents/${tx.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'RC', doc_date: '2026-12-09' })
    });
    assert.equal(dupDraftRcRes.status, 409);

    const settleDraftRcRes = await fetch(`${BASE}/api/sale/documents/${tx.id}/payments`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        payment_date: '2026-12-09',
        amount: Number(tx.balance_due),
        payment_method: 'โอนเงินธนาคาร',
        create_receipt: true,
        draft_receipt_id: draftRc.id
      })
    });
    assert.equal(settleDraftRcRes.status, 201);
    const settledJson = await settleDraftRcRes.json();
    assert.equal(settledJson.receipt.id, draftRc.id);
    assert.equal(settledJson.receipt.doc_number, draftRc.doc_number);
    assert.equal(settledJson.receipt.status, 'รับชำระครบแล้ว');
    assert.equal(settledJson.data.status, 'รับชำระครบแล้ว');

    // Cleanup Phase 5+ fixtures
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'sale_payment' AND source_id IN (SELECT id FROM sale_payments WHERE doc_id = ?)`).run(tx.id);
    db.prepare(`DELETE FROM sale_payments WHERE doc_id = ?`).run(tx.id);
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'delivery_order' AND source_id = ?`).run(doDoc.id);
    db.prepare(`DELETE FROM journal_entries WHERE source_type = 'sale_document' AND source_id IN (?, ?, ?)`).run(qt.id, tx.id, draftRc.id);
    db.prepare(`DELETE FROM delivery_orders WHERE id = ?`).run(doDoc.id);
    db.prepare(`DELETE FROM product_serials WHERE product_id = ?`).run(prod.id);
    db.prepare(`DELETE FROM goods_receipts WHERE id = ?`).run(gr.id);
    db.prepare(`DELETE FROM purchase_documents WHERE id IN (?, ?)`).run(po1.id, po2.id);
    db.prepare(`DELETE FROM sale_documents WHERE id IN (?, ?, ?)`).run(qt.id, tx.id, draftRc.id);
    db.prepare(`DELETE FROM products WHERE id = ?`).run(prod.id);
  });

  await t.test('19. e-GP Daily RSS Tracker: watchlists, Windows-874 decode, deduplication, keyword match & settings', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };
    const { fetchEgpRssFeed, syncWatchlist } = require('../ppit-egp/server/egpRssService');
    const { normalizeEgpTriageResult } = require('../ppit-egp/server/egpOpportunityTriage');

    const normalizedTriage = normalizeEgpTriageResult(
      {
        suitability: 'not-a-valid-level',
        score: 140,
        summary: 'ตรงกับสินค้าในระบบ',
        reasons: ['มีสินค้าในหมวดคอมพิวเตอร์', 'มีสินค้าในหมวดคอมพิวเตอร์'],
        product_matches: [
          { id: 17, reason: 'รายการสินค้าอ้างอิงได้' },
          { id: 999, reason: 'AI สร้างรหัสสินค้าเอง' }
        ],
        contract_matches: [{ id: 29, reason: 'มีชื่อสัญญาที่ใกล้เคียง' }]
      },
      [{ id: 17, product_code: 'PC-01', name: 'คอมพิวเตอร์' }],
      [{ id: 29, contract_no: 'CT-01', title: 'ซื้อเครื่องคอมพิวเตอร์' }]
    );
    assert.equal(normalizedTriage.suitability, 'unclear');
    assert.equal(normalizedTriage.score, 100);
    assert.deepEqual(normalizedTriage.reasons, ['มีสินค้าในหมวดคอมพิวเตอร์']);
    assert.deepEqual(normalizedTriage.product_matches, [
      { id: 17, label: 'PC-01 — คอมพิวเตอร์', reason: 'รายการสินค้าอ้างอิงได้' }
    ]);
    assert.throws(() => normalizeEgpTriageResult('not-json', [], []), /รูปแบบที่ไม่ถูกต้อง/);

    const invalidTriageIdRes = await fetch(`${BASE}/api/egp/announcements/not-an-id/ai-triage`, {
      method: 'POST',
      headers: h
    });
    assert.equal(invalidTriageIdRes.status, 400);

    // Test 10's full reset cleared egp_watchlists; re-run idempotent initDatabase() to verify default seeding
    require('../server/db').initDatabase();
    const wlRes = await fetch(`${BASE}/api/egp/watchlists`, { headers: h });
    const wlBody = await wlRes.json().catch(() => ({}));
    assert.equal(wlRes.status, 200, `watchlists status ${wlRes.status}: ${JSON.stringify(wlBody)}`);
    const wlList = wlBody.data || [];
    assert.ok(wlList.length >= 2, 'should seed default watchlists');

    const createRes = await fetch(`${BASE}/api/egp/watchlists`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        name: '__TEST e-GP Feed',
        dept_id: '0205',
        announce_type: 'D0',
        keywords: 'คอมพิวเตอร์'
      })
    });
    assert.equal(createRes.status, 201);
    const wl = (await createRes.json()).data;

    const putWl = await fetch(`${BASE}/api/egp/watchlists/${wl.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ keywords: 'คอมพิวเตอร์, เซิร์ฟเวอร์' })
    });
    assert.equal(putWl.status, 200);
    const wlUpdated = (await putWl.json()).data;

    function encodeWindows874(str) {
      const out = [];
      for (let i = 0; i < str.length; i += 1) {
        const c = str.charCodeAt(i);
        if (c < 0x80) out.push(c);
        else if (c >= 0x0e01 && c <= 0x0e5b) out.push(c - 0x0e00 + 0xa0);
        else out.push(0x3f);
      }
      return Uint8Array.from(out).buffer;
    }

    const mockXml = `<?xml version="1.0" encoding="Windows-874" ?>
<rss version="2.0"><channel>
  <lastBuildDate>Wed, 09 Dec 2026 06:00:00 ICT</lastBuildDate>
  <countbyday>42</countbyday>
  <item>
    <title>ประกวดราคาซื้อเครื่องคอมพิวเตอร์แม่ข่าย จำนวน 2 ชุด</title>
    <link>https://process.gprocurement.go.th/egp/test-1</link>
    <description>69129990001, ประกวดราคาอิเล็กทรอนิกส์ (e-bidding), ประกาศเชิญชวน</description>
    <pubDate>2026-12-09</pubDate>
  </item>
  <item>
    <title>จ้างทำความสะอาดอาคารสำนักงาน</title>
    <link>https://process.gprocurement.go.th/egp/test-2</link>
    <description>69129990002, เฉพาะเจาะจง, ประกาศเชิญชวน</description>
    <pubDate>2026-12-09</pubDate>
  </item>
</channel></rss>`;

    const mockFetch = async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => encodeWindows874(mockXml)
    });

    let retryFetchCalls = 0;
    const retryMockFetch = async () => {
      retryFetchCalls += 1;
      if (retryFetchCalls === 1) {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => encodeWindows874(mockXml)
      };
    };
    const retriedFeed = await fetchEgpRssFeed({ announce_type: 'D0' }, { fetchImpl: retryMockFetch });
    assert.equal(retryFetchCalls, 2);
    assert.equal(retriedFeed.items.length, 2);

    const sync1 = await syncWatchlist(wlUpdated, { fetchImpl: mockFetch });
    assert.equal(sync1.fetched, 2);
    assert.equal(sync1.inserted, 2);
    assert.equal(sync1.matchedNewItems.length, 1);
    assert.equal(sync1.countByDay, 42);

    const sync2 = await syncWatchlist(wlUpdated, { fetchImpl: mockFetch });
    assert.equal(sync2.fetched, 2);
    assert.equal(sync2.inserted, 0, 'duplicate items must be ignored');

    const matchedRes = await fetch(`${BASE}/api/egp/announcements?matched_only=1&q=69129990001`, { headers: h });
    assert.equal(matchedRes.status, 200);
    const matchedRows = (await matchedRes.json()).data || [];
    assert.equal(matchedRows.length, 1);
    assert.equal(matchedRows[0].matched_keywords, 'คอมพิวเตอร์');

    let triageProductId;
    let triageContractId;
    const originalChatWithOllama = aiClient.chatWithOllama;
    try {
      triageProductId = Number(
        db.prepare(
          `INSERT INTO products (product_code, category, name, description, is_active)
           VALUES ('__EGP_TRIAGE_TEST__', 'คอมพิวเตอร์', 'คอมพิวเตอร์ทดสอบ e-GP', 'อุปกรณ์สำหรับทดสอบ AI triage', 1)`
        ).run().lastInsertRowid
      );
      triageContractId = Number(
        db.prepare(
          `INSERT INTO contracts (contract_no, agency, contract_type, title)
           VALUES ('__EGP_TRIAGE_TEST__', 'หน่วยงานทดสอบ', 'ซื้อขาย', 'จัดซื้อคอมพิวเตอร์ทดสอบ')`
        ).run().lastInsertRowid
      );
      aiClient.chatWithOllama = async ({ prompt }) => {
        const promptData = JSON.parse(prompt);
        assert.equal(promptData.announcement.project_id, '69129990001');
        return JSON.stringify({
          suitability: 'possible',
          score: 74,
          summary: 'มีชื่อโครงการใกล้กับสินค้าในระบบ แต่ต้องตรวจ TOR ฉบับเต็ม',
          reasons: ['ชื่อประกาศตรงกับหมวดสินค้า'],
          concerns: [],
          questions: ['ตรวจคุณสมบัติขั้นต่ำใน TOR'],
          product_matches: [
            { id: triageProductId, reason: 'รายการสินค้าอ้างอิงได้' },
            { id: 999999, reason: 'รหัสที่ไม่มีในระบบ' }
          ],
          contract_matches: [{ id: triageContractId, reason: 'ชื่อสัญญาใกล้เคียง' }]
        });
      };

      const { triageEgpAnnouncement } = require('../ppit-egp/server/egpOpportunityTriage');
      const aiTriage = await triageEgpAnnouncement(matchedRows[0].id);
      assert.equal(aiTriage.analysis.score, 74);
      assert.equal(aiTriage.analysis.product_matches.length, 1);
      assert.equal(aiTriage.analysis.product_matches[0].id, triageProductId);
      assert.equal(aiTriage.analysis.contract_matches[0].id, triageContractId);
      assert.equal(aiTriage.basis.full_tor_reviewed, false);
    } finally {
      aiClient.chatWithOllama = originalChatWithOllama;
      if (triageProductId) db.prepare(`DELETE FROM products WHERE id = ?`).run(triageProductId);
      if (triageContractId) db.prepare(`DELETE FROM contracts WHERE id = ?`).run(triageContractId);
    }

    const patchRes = await fetch(`${BASE}/api/egp/announcements/${matchedRows[0].id}`, {
      method: 'PATCH',
      headers: h,
      body: JSON.stringify({ is_starred: 1, status: 'สนใจ', notes: 'เตรียมทำ BOQ' })
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()).data;
    assert.equal(patched.is_starred, 1);
    assert.equal(patched.status, 'สนใจ');
    assert.equal(patched.notes, 'เตรียมทำ BOQ');

    const setRes = await fetch(`${BASE}/api/egp/settings`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({
        egp_auto_sync_enabled: '1',
        egp_sync_interval_hours: '0.25',
        egp_global_keywords: 'UPS, เครือข่าย',
        egp_notify_enabled: '0'
      })
    });
    assert.equal(setRes.status, 200);
    assert.equal((await setRes.json()).settings.egp_sync_interval_hours, '0.25');

    const sumRes = await fetch(`${BASE}/api/egp/summary`, { headers: h });
    assert.equal(sumRes.status, 200);
    const sumJson = await sumRes.json();
    assert.ok(sumJson.total >= 2);
    assert.ok(sumJson.starred_count >= 1);

    db.prepare(`DELETE FROM egp_announcements WHERE watchlist_id = ?`).run(wl.id);
    await fetch(`${BASE}/api/egp/watchlists/${wl.id}`, { method: 'DELETE', headers: h });
  });

  await t.test('20. Contract Local AI review is evidence-bound and read-only', async () => {
    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
    });
    const login = await loginRes.json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };
    const invalidRes = await fetch(`${BASE}/api/contracts/not-an-id/ai-review`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({})
    });
    assert.equal(invalidRes.status, 400);

    const { normalizeContractAiReview } = require('../ppit-doc/server/contractAiReview');
    const normalized = normalizeContractAiReview(
      {
        summary: 'ควรตรวจสอบวันส่งมอบ',
        attention_points: [
          { title: 'กำหนดส่งมอบ', detail: 'ตรวจวันส่งมอบกับเอกสารจริง', source_key: 'contract.delivery_date' },
          { title: 'ข้อมูลสร้างขึ้น', detail: 'ไม่มีหลักฐาน', source_key: 'unknown.source' }
        ],
        questions: ['ยืนยันวันส่งมอบกับผู้รับผิดชอบ'],
        next_steps: []
      },
      [{ key: 'contract.delivery_date', label: 'กำหนดส่งมอบในทะเบียน', value: '2026-12-20' }]
    );
    assert.equal(normalized.attention_points.length, 1);
    assert.equal(normalized.attention_points[0].source_label, 'กำหนดส่งมอบในทะเบียน');
    assert.throws(() => normalizeContractAiReview('not-json', []), /รูปแบบที่ไม่ถูกต้อง/);

    let contractId;
    const originalGetAiConfig = aiClient.getAiConfig;
    const originalChatWithOllama = aiClient.chatWithOllama;
    try {
      contractId = Number(
        db.prepare(
          `INSERT INTO contracts
            (contract_no, contract_type, agency, title, delivery_date, notes)
           VALUES ('__DOC_AI_REVIEW_TEST__', 'ซื้อขาย', 'หน่วยงานทดสอบ', 'สัญญาทดสอบ', '2026-12-20', 'บันทึกทดสอบ')`
        ).run().lastInsertRowid
      );
      db.prepare(
        `INSERT INTO contract_installments (contract_id, installment_no, title, due_date, status)
         VALUES (?, 1, 'งวดทดสอบ', '2026-12-20', 'รอดำเนินการ')`
      ).run(contractId);
      db.prepare(
        `INSERT INTO contract_attachments (contract_id, doc_type, file_path, file_name)
         VALUES (?, 'สัญญา', 'uploads/contracts/doc-ai-test.pdf', 'doc-ai-test.pdf')`
      ).run(contractId);

      aiClient.getAiConfig = () => ({ ai_enabled: true, ai_text_model: 'test-contract-review' });
      aiClient.chatWithOllama = async ({ prompt, system, formatJson }) => {
        const promptData = JSON.parse(prompt);
        assert.equal(promptData.contract_record.contract_no, '__DOC_AI_REVIEW_TEST__');
        assert.equal(promptData.installments[0].title, 'งวดทดสอบ');
        assert.equal(promptData.attachments[0].file_name, 'doc-ai-test.pdf');
        assert.match(system, /ไม่น่าเชื่อถือ/);
        assert.equal(formatJson, true);
        return JSON.stringify({
          summary: 'มีข้อมูลทะเบียนและงวดงานให้ตรวจสอบ',
          attention_points: [
            { title: 'กำหนดส่งมอบ', detail: 'ตรวจสอบกับสัญญาต้นฉบับ', source_key: 'contract.delivery_date' },
            { title: 'AI สร้างแหล่งอ้างอิง', detail: 'ต้องไม่แสดง', source_key: 'invented.source' }
          ],
          questions: ['ยืนยันกำหนดส่งมอบ'],
          next_steps: ['ตรวจเอกสารต้นฉบับ']
        });
      };

      const { reviewContractWithAi } = require('../ppit-doc/server/contractAiReview');
      const reviewBody = await reviewContractWithAi(contractId);
      assert.equal(reviewBody.analysis.attention_points.length, 1);
      assert.equal(reviewBody.analysis.attention_points[0].source_key, 'contract.delivery_date');
      assert.equal(reviewBody.basis.full_contract_reviewed, false);
      assert.equal(reviewBody.basis.attachment_contents_reviewed, false);
    } finally {
      aiClient.getAiConfig = originalGetAiConfig;
      aiClient.chatWithOllama = originalChatWithOllama;
      if (contractId) db.prepare(`DELETE FROM contracts WHERE id = ?`).run(contractId);
    }
  });

  await t.test('21. Sale AI follow-up draft does not expose costs or update quotations', async () => {
    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
    });
    const login = await loginRes.json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };
    const invalidRes = await fetch(`${BASE}/api/sale/documents/not-an-id/ai-follow-up-draft`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({})
    });
    assert.equal(invalidRes.status, 400);

    const { normalizeSaleFollowUpDraft } = require('../ppit-sale/server/saleAiFollowUp');
    assert.throws(() => normalizeSaleFollowUpDraft({ subject: '', message: '' }), /สร้างร่างข้อความไม่ครบ/);

    let documentId;
    const originalGetAiConfig = aiClient.getAiConfig;
    const originalChatWithOllama = aiClient.chatWithOllama;
    try {
      documentId = Number(
        db.prepare(
          `INSERT INTO sale_documents
            (doc_type, doc_number, doc_date, status, customer_name, subject)
           VALUES ('QT', '__SALE_AI_DRAFT_TEST__', '2026-12-09', 'ร่าง', 'ลูกค้าทดสอบ', 'เสนออุปกรณ์สำนักงาน')`
        ).run().lastInsertRowid
      );
      db.prepare(
        `INSERT INTO sale_document_items
          (doc_id, line_no, sku, item_name, description, qty, unit, unit_price, cost_unit, line_total)
         VALUES (?, 1, 'SKU-AI-TEST', 'อุปกรณ์ทดสอบ', 'รายการสำหรับทดสอบ', 2, 'ชุด', 500, 300, 1000)`
      ).run(documentId);

      aiClient.getAiConfig = () => ({ ai_enabled: true, ai_text_model: 'test-sale-follow-up' });
      aiClient.chatWithOllama = async ({ prompt, system, formatJson }) => {
        const promptData = JSON.parse(prompt);
        assert.equal(promptData.quotation.doc_number, '__SALE_AI_DRAFT_TEST__');
        assert.equal(promptData.items[0].item_name, 'อุปกรณ์ทดสอบ');
        assert.equal(Object.prototype.hasOwnProperty.call(promptData.items[0], 'unit_price'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(promptData.items[0], 'cost_unit'), false);
        assert.match(system, /ห้ามส่งข้อความ/);
        assert.equal(formatJson, true);
        return JSON.stringify({
          subject: 'ติดตามใบเสนอราคา',
          message: 'เรียนลูกค้า ขออนุญาตติดตามใบเสนอราคาที่จัดส่งให้พิจารณา',
          questions_to_confirm: ['ยืนยันผู้รับข้อความก่อนส่ง']
        });
      };

      const { draftSaleFollowUpWithAi } = require('../ppit-sale/server/saleAiFollowUp');
      const result = await draftSaleFollowUpWithAi(documentId);
      assert.equal(result.draft.subject, 'ติดตามใบเสนอราคา');
      assert.equal(result.basis.cost_data_included, false);
      assert.equal(result.basis.message_sent, false);
      assert.equal(result.basis.document_updated, false);
      assert.equal(
        db.prepare(`SELECT status FROM sale_documents WHERE id = ?`).get(documentId).status,
        'ร่าง'
      );
    } finally {
      aiClient.getAiConfig = originalGetAiConfig;
      aiClient.chatWithOllama = originalChatWithOllama;
      if (documentId) db.prepare(`DELETE FROM sale_documents WHERE id = ?`).run(documentId);
    }
  });

  await t.test('22. PPIT Sale Module 3: PR -> WO Approval Lock -> EXP, BOQ Pull & Stock Issue to Project', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    const proj = db.prepare(`SELECT id FROM projects ORDER BY id DESC LIMIT 1`).get();
    assert.ok(proj?.id);

    // 1. Pull BOQ items for project
    const boqRes = await fetch(`${BASE}/api/purchase/boq-items?project_id=${proj.id}`, { headers: h });
    assert.equal(boqRes.status, 200);
    const boqData = await boqRes.json();
    assert.ok(Array.isArray(boqData.data));

    // 2. Create PR without vendor (internal request)
    const prRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'PR',
        doc_date: '2026-12-10',
        project_id: proj.id,
        subject: 'ขอจ้างเหมาติดตั้งระบบโครงการ',
        retention_rate: 5,
        wht_rate: 3,
        items: [{ item_name: 'ค่าแรงติดตั้งระบบเครือข่าย', qty: 1, unit: 'งาน', unit_price: 10000 }]
      })
    });
    assert.equal(prRes.status, 201);
    const pr = (await prRes.json()).data;
    assert.ok(pr.doc_number.includes('-PR-'));
    assert.equal(pr.approval_status, 'draft');

    // 3. Convert PR -> WO (Sub-contract, starts as Draft)
    const woConvRes = await fetch(`${BASE}/api/purchase/documents/${pr.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        target_type: 'WO',
        doc_date: '2026-12-10',
        vendor_name: 'หจก. ผู้รับเหมาช่วง ทดสอบ'
      })
    });
    assert.equal(woConvRes.status, 201);
    const wo = (await woConvRes.json()).data;
    assert.ok(wo.doc_number.includes('-WO-'));
    assert.equal(wo.status, 'ร่าง');
    assert.equal(wo.approval_status, 'draft');
    assert.equal(wo.retention_amount, 535);

    // 4. Draft WO is locked from GR and EXP conversion (409)
    const blockedGrRes = await fetch(`${BASE}/api/inventory/receipts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        gr_date: '2026-12-10',
        purchase_doc_id: wo.id,
        items: [{ po_item_id: wo.items[0].id, item_name: wo.items[0].item_name, qty_ordered: 1, qty_received: 1, unit_cost: 10000 }]
      })
    });
    assert.equal(blockedGrRes.status, 409);

    const blockedExpRes = await fetch(`${BASE}/api/purchase/documents/${wo.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'EXP', doc_date: '2026-12-10' })
    });
    assert.equal(blockedExpRes.status, 409);

    // 5. Request approval & Approve WO -> then convert WO -> EXP
    const reqAppWo = await fetch(`${BASE}/api/purchase/documents/${wo.id}/request-approval`, { method: 'POST', headers: h });
    assert.equal(reqAppWo.status, 200);
    const appWo = await fetch(`${BASE}/api/purchase/documents/${wo.id}/approve`, { method: 'POST', headers: h, body: JSON.stringify({}) });
    assert.equal(appWo.status, 200);

    const expRes = await fetch(`${BASE}/api/purchase/documents/${wo.id}/convert`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target_type: 'EXP', doc_date: '2026-12-10', tax_invoice_no: 'WO-TAX-001' })
    });
    assert.equal(expRes.status, 201);

    // 6. Stock Issue to Project writes formal stock_issues record
    const prodRes = await fetch(`${BASE}/api/products`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ item_type: 'product', name: '__MOD3_MAT_01', cost_price: 500, sale_price: 800, track_stock: true, stock_qty: 10 })
    });
    assert.equal(prodRes.status, 201);
    const matProd = (await prodRes.json()).data;

    const issueRes = await fetch(`${BASE}/api/inventory/issue`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        movement_type: 'OUT',
        project_id: proj.id,
        issue_date: '2026-12-10',
        notes: 'เบิกวัสดุเข้าโครงการ Module 3',
        items: [{ product_id: matProd.id, qty: 3 }]
      })
    });
    assert.equal(issueRes.status, 201);
    const issueBody = await issueRes.json();
    assert.ok(issueBody.issue_id > 0);
    assert.ok(issueBody.ref_doc_no.includes('-ISS-'));

    const issuesListRes = await fetch(`${BASE}/api/inventory/issues?project_id=${proj.id}`, { headers: h });
    assert.equal(issuesListRes.status, 200);
    const issuesList = (await issuesListRes.json()).data;
    assert.ok(issuesList.some((x) => x.id === issueBody.issue_id && x.total_cost === 1500));
  });

  await t.test('23. PPIT Sale Module 4: EXP_CN, Multi-Bill Payment Voucher (PV), Petty Cash & Cash Advance', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    // 1. Create 2 unpaid EXP bills + 1 EXP_CN (Purchase Credit Note)
    const exp1Res = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'EXP',
        doc_date: '2026-12-10',
        vendor_name: 'บริษัท คู่ค้า PV ทดสอบ จำกัด',
        vendor_tax_id: '0105559998887',
        vat_mode: 'exclusive',
        items: [{ item_name: 'ค่าวัสดุโครงการ 1', qty: 1, unit: 'งาน', unit_price: 5000 }]
      })
    });
    assert.equal(exp1Res.status, 201);
    const exp1 = (await exp1Res.json()).data;

    const exp2Res = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'EXP',
        doc_date: '2026-12-10',
        vendor_name: 'บริษัท คู่ค้า PV ทดสอบ จำกัด',
        vendor_tax_id: '0105559998887',
        vat_mode: 'exclusive',
        items: [{ item_name: 'ค่าวัสดุโครงการ 2', qty: 1, unit: 'งาน', unit_price: 3000 }]
      })
    });
    assert.equal(exp2Res.status, 201);
    const exp2 = (await exp2Res.json()).data;

    const cnRes = await fetch(`${BASE}/api/purchase/documents`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        doc_type: 'EXP_CN',
        doc_date: '2026-12-10',
        vendor_name: 'บริษัท คู่ค้า PV ทดสอบ จำกัด',
        vat_mode: 'exclusive',
        items: [{ item_name: 'ส่งคืนสินค้าชำรุด', qty: 1, unit: 'ชิ้น', unit_price: 1000 }]
      })
    });
    assert.equal(cnRes.status, 201);
    const expCn = (await cnRes.json()).data;
    assert.ok(expCn.doc_number.includes('-ECN-') || expCn.doc_type === 'EXP_CN');

    // 2. Multi-bill PV paying exp1 + exp2 with WHT deduction -> auto 50 Tawi + PV journal
    const pvRes = await fetch(`${BASE}/api/purchase/payment-vouchers`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        pv_date: '2026-12-10',
        payment_method: 'โอนเงินธนาคาร',
        payment_ref: 'SLIP-PV-001',
        allocations: [
          { purchase_doc_id: exp1.id, allocated_amount: exp1.balance_due, wht_deducted: 150 },
          { purchase_doc_id: exp2.id, allocated_amount: exp2.balance_due, wht_deducted: 90 }
        ]
      })
    });
    assert.equal(pvRes.status, 201);
    const pv = (await pvRes.json()).data;
    assert.ok(pv.pv_number.includes('-PV-'));
    assert.equal(pv.wht_amount, 240);
    assert.ok(pv.wht_cert_no.startsWith('WHT-'));
    assert.equal(pv.allocations.length, 2);

    const exp1After = await (await fetch(`${BASE}/api/purchase/documents/${exp1.id}`, { headers: h })).json();
    assert.equal(exp1After.data.status, 'ชำระแล้ว');
    assert.equal(exp1After.data.balance_due, 0);

    // Void PV restores bill balance
    const voidPvRes = await fetch(`${BASE}/api/purchase/payment-vouchers/${pv.id}/void`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ reason_text: 'ทดสอบยกเลิก PV' })
    });
    assert.equal(voidPvRes.status, 200);
    const exp1Restored = await (await fetch(`${BASE}/api/purchase/documents/${exp1.id}`, { headers: h })).json();
    assert.equal(exp1Restored.data.status, 'รอชำระ');
    assert.equal(exp1Restored.data.balance_due, exp1.net_payable);

    // 3. Petty Cash Fund + Expense Voucher
    const pfRes = await fetch(`${BASE}/api/finance/petty-cash/funds`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ fund_name: 'เงินสดย่อยหน้างานทดสอบ', limit_amount: 10000 })
    });
    assert.equal(pfRes.status, 201);
    const fund = (await pfRes.json()).data;

    const pcvRes = await fetch(`${BASE}/api/finance/petty-cash/vouchers`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        fund_id: fund.id,
        voucher_date: '2026-12-10',
        voucher_type: 'expense',
        description: 'ค่าส่งเอกสารด่วน',
        amount: 350,
        vat_amount: 0
      })
    });
    assert.equal(pcvRes.status, 201);
    const fundsAfter = (await (await fetch(`${BASE}/api/finance/petty-cash/funds`, { headers: h })).json()).data;
    assert.equal(fundsAfter.find((f) => f.id === fund.id).current_balance, 9650);

    // 4. Cash Advance: Request -> Disburse -> Settle
    const caRes = await fetch(`${BASE}/api/finance/cash-advances`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        advance_date: '2026-12-10',
        requester_name: 'วิศวกรทดสอบ',
        purpose: 'สำรองจ่ายค่าเดินทางติดตั้งหน้างาน',
        amount_requested: 5000
      })
    });
    assert.equal(caRes.status, 201);
    const ca = (await caRes.json()).data;
    assert.ok(ca.advance_no.includes('-ADV-'));

    const disbRes = await fetch(`${BASE}/api/finance/cash-advances/${ca.id}/disburse`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ disburse_date: '2026-12-10' })
    });
    assert.equal(disbRes.status, 200);
    assert.equal((await disbRes.json()).data.status, 'จ่ายเงินแล้ว');

    const settleRes = await fetch(`${BASE}/api/finance/cash-advances/${ca.id}/settle`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ clear_date: '2026-12-10', amount_cleared: 4200, amount_returned: 800 })
    });
    assert.equal(settleRes.status, 200);
    assert.equal((await settleRes.json()).data.status, 'เคลียร์แล้ว');
  });

  await t.test('24. PPIT Sale Module 5: AR/AP Aging & Retention Report + Project Costing (BOQ+VO vs Actual)', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    const agingRes = await fetch(`${BASE}/api/accounting/ar-ap-aging?as_of=2026-12-31`, { headers: h });
    assert.equal(agingRes.status, 200);
    const aging = await agingRes.json();
    assert.equal(aging.ok, true);
    assert.ok(typeof aging.ar?.summary?.total === 'number');
    assert.ok(typeof aging.ap?.summary?.total === 'number');
    assert.ok(Array.isArray(aging.retention?.ar_receivable));
    assert.ok(Array.isArray(aging.retention?.ap_payable));

    const costingRes = await fetch(`${BASE}/api/accounting/project-costing`, { headers: h });
    assert.equal(costingRes.status, 200);
    const costing = await costingRes.json();
    assert.equal(costing.ok, true);
    assert.ok(Array.isArray(costing.data) && costing.data.length > 0);
    const firstProj = costing.data[0];
    assert.ok(typeof firstProj.total_budget === 'number');
    assert.ok(typeof firstProj.total_actual_cost === 'number');
    assert.ok(typeof firstProj.budget_variance === 'number');
    assert.ok(typeof firstProj.gross_profit === 'number');
  });

  await t.test('25. Print Templates & Custom Forms CRUD + ISS Print Detail API', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    const listRes = await fetch(`${BASE}/api/erp/print-templates`, { headers: h });
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()).data;
    const { schema } = require('../ppit-sale/server/printLayout');
    for (const type of 'QT SO DO BL IV TX RC CN DN PR PO WO GR ISS EXP EXP_CN PV PCV ADV JV'.split(' ')) {
      const defaults = listData.filter(t => t.doc_type === type && t.is_active && t.is_default);
      assert.equal(defaults.length, 1, type);
      assert.equal(defaults[0].paper_size, 'A4');
      assert.equal(defaults[0].layout, null);
      if (type === 'JV') {
        for (const [method, body] of [['DELETE'], ['PUT',{is_active:false}], ['PUT',{doc_type:'QT'}]]) {
          const guard = await fetch(`${BASE}/api/erp/print-templates/${defaults[0].id}`, {method, headers:h, body:JSON.stringify(body)});
          assert.equal(guard.status,409);
        }
      }
    }

    const layout = {
      version: 1,
      blocks: schema.blocks.map(({ id, slot }) => ({ id, slot })).reverse(),
      tableWidth: 85,
      tableAlign: 'right',
      columns: [6, 28, 10, 9, 15, 14, 18]
    };
    // Create custom print template/form
    const createRes = await fetch(`${BASE}/api/erp/print-templates`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        template_code: 'TPL-QT-GOV',
        template_name: 'แบบฟอร์มเสนอราคาหน่วยงานรัฐ',
        doc_type: 'QT',
        header_title_th: 'ใบเสนอราคา (e-GP)',
        header_title_en: 'GOVERNMENT QUOTATION',
        accent_color: '#059669',
        paper_size: 'A5',
        is_default: false,
        layout,
        custom_fields: [{ label: 'เลขที่โครงการ e-GP', default_value: '' }]
      })
    });
    assert.equal(createRes.status, 201);
    const tpl = (await createRes.json()).data;
    assert.equal(tpl.custom_fields.length, 1);
    assert.deepEqual(tpl.layout, layout);

    // Edit custom template
    const updRes = await fetch(`${BASE}/api/erp/print-templates/${tpl.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({
        template_name: 'แบบฟอร์มเสนอราคา e-GP (ปรับปรุง)',
        terms_text: 'ยืนราคา 90 วัน'
      })
    });
    assert.equal(updRes.status, 200);
    const updTpl = (await updRes.json()).data;
    assert.equal(updTpl.terms_text, 'ยืนราคา 90 วัน');
    assert.deepEqual(updTpl.layout, layout);
    const invalidLayout = await fetch(`${BASE}/api/erp/print-templates/${tpl.id}`, {
      method: 'PUT', headers: h, body: JSON.stringify({ is_default: true, layout: { ...layout, columns: [100] } })
    });
    assert.equal(invalidLayout.status, 400);
    const duplicateDefault = await fetch(`${BASE}/api/erp/print-templates`, {
      method: 'POST', headers: h, body: JSON.stringify({ ...tpl, is_default: true })
    });
    assert.equal(duplicateDefault.status, 400);
    const activeRes = await fetch(`${BASE}/api/erp/print-templates?doc_type=QT&active_only=1`, { headers: h });
    const activeTemplates = (await activeRes.json()).data;
    assert.equal(activeTemplates.find((t) => t.doc_type === 'QT' && t.is_default).id,
      listData.find((t) => t.doc_type === 'QT' && t.is_default).id);
    assert.deepEqual(activeTemplates.find((t) => t.id === tpl.id).layout, layout);
    const layoutUpdate = await fetch(`${BASE}/api/erp/print-templates/${tpl.id}`, {
      method: 'PUT', headers: h, body: JSON.stringify({ layout: { ...layout, tableWidth: 65 } })
    });
    assert.equal(layoutUpdate.status, 200);
    assert.equal((await layoutUpdate.json()).data.layout.tableWidth, 65);
    const resetLayout = await fetch(`${BASE}/api/erp/print-templates/${tpl.id}`, {
      method: 'PUT', headers: h, body: JSON.stringify({ layout: null })
    });
    assert.equal(resetLayout.status, 200);
    assert.equal((await resetLayout.json()).data.layout, null);

    // Delete custom template
    const delRes = await fetch(`${BASE}/api/erp/print-templates/${tpl.id}`, { method: 'DELETE', headers: h });
    assert.equal(delRes.status, 200);

    // Verify ISS detail API for print modal
    const issRow = db.prepare(`SELECT id FROM stock_issues ORDER BY id DESC LIMIT 1`).get();
    assert.ok(issRow?.id);
    const issDetailRes = await fetch(`${BASE}/api/inventory/issues/${issRow.id}`, { headers: h });
    assert.equal(issDetailRes.status, 200);
    const issDetail = (await issDetailRes.json()).data;
    assert.ok(Array.isArray(issDetail.items) && issDetail.items.length > 0);
  });

  await t.test('26. Unified Reports across PPIT Sale, PPIT e-GP, and PPIT Doc (Approval SLA & Partner 360)', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    // 1. PPIT Sale ERP Reports + Excel Export
    for (const ep of ['sales-conversion', 'purchasing', 'inventory-usage', 'cashflow']) {
      const r = await fetch(`${BASE}/api/accounting/reports/${ep}`, { headers: h });
      assert.equal(r.status, 200);
      assert.equal((await r.json()).ok, true);
    }
    const saleXl = await fetch(`${BASE}/api/accounting/reports/export/sales_conversion`, { headers: h });
    assert.equal(saleXl.status, 200);
    assert.ok(saleXl.headers.get('content-type').includes('spreadsheetml'));

    // 2. PPIT e-GP Reports + Excel Export
    const egpRepRes = await fetch(`${BASE}/api/egp/reports/summary`, { headers: h });
    assert.equal(egpRepRes.status, 200);
    const egpRep = await egpRepRes.json();
    assert.equal(egpRep.ok, true);
    assert.ok(Array.isArray(egpRep.by_type) && Array.isArray(egpRep.by_watchlist) && Array.isArray(egpRep.winners));

    const egpXl = await fetch(`${BASE}/api/egp/reports/export`, { headers: h });
    assert.equal(egpXl.status, 200);

    // 3. PPIT Doc Reports (Approval SLA & Partner 360)
    const docRepRes = await fetch(`${BASE}/api/reports/summary`, { headers: h });
    assert.equal(docRepRes.status, 200);
    const docRep = await docRepRes.json();
    assert.ok(typeof docRep.approval_sla?.total_tracked === 'number');
    assert.ok(Array.isArray(docRep.partner_activity?.rows));

    const slaXl = await fetch(`${BASE}/api/reports/export/approval_sla`, { headers: h });
    assert.equal(slaXl.status, 200);
    const p360Xl = await fetch(`${BASE}/api/reports/export/partner_activity`, { headers: h });
    assert.equal(p360Xl.status, 200);
  });

  await t.test('27. System Data Reset (All 17 categories: single, Sale-all & full reset without FK errors)', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    // 1. Summary returns all 17 categories with group metadata
    const sumRes = await fetch(`${BASE}/api/admin/data-reset/summary`, { headers: h });
    assert.equal(sumRes.status, 200);
    const sum = await sumRes.json();
    assert.equal(sum.ok, true);
    assert.equal(sum.categories.length, 17);
    for (const reqKey of ['sale_documents', 'projects', 'purchase_documents', 'inventory', 'finance', 'accounting', 'egp', 'products', 'sale_branches_templates', 'sale_partners']) {
      const cat = sum.categories.find((c) => c.key === reqKey);
      assert.ok(cat && cat.group, `Missing category or group for ${reqKey}`);
    }

    // 2. Partial reset on e-GP only
    const egpResetRes = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ targets: ['egp'], confirm: 'RESET' })
    });
    assert.equal(egpResetRes.status, 200);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM egp_announcements`).get().c, 0);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM print_templates`).get().c > 0);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c > 0);

    // 3. Full reset ('all') clears all 14 transactional/master groups cleanly without FK errors
    const fullResetRes = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ targets: ['all'], confirm: 'RESET' })
    });
    const fullBody = await fullResetRes.json();
    assert.equal(fullResetRes.status, 200, JSON.stringify(fullBody));
    assert.equal(fullBody.ok, true);
    assert.ok(fullBody.safety_backup.startsWith('pre-reset_'));
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM sale_documents`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM projects`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM purchase_documents`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM journal_entries`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM products`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM partners`).get().c, 0);
    assert.equal(db.prepare(`SELECT next_seq FROM document_sequences WHERE doc_type = 'QT'`).get().next_seq, 1);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM print_templates`).get().c > 0);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM chart_of_accounts`).get().c > 0);

    // 4. PPIT Sale full reset ('all_sale') clears Sale partners, branches, warehouses, cost codes & custom templates without touching chart_of_accounts or Doc partners
    const copyBlockRes = await fetch(`${BASE}/api/sale/partners/copy-from-doc`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({})
    });
    assert.equal(copyBlockRes.status, 403);

    const saleSetPut = await fetch(`${BASE}/api/sale/settings`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ company_name: 'Sale Isolated Co.', sale_prefix: 'SALE' })
    });
    assert.equal(saleSetPut.status, 200);
    const saleEmpRes = await fetch(`${BASE}/api/sale/employees`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ full_name: 'Sale Isolated Staff', position: 'Sale' })
    });
    assert.equal(saleEmpRes.status, 201);

    const spRes = await fetch(`${BASE}/api/sale/partners`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ name: 'Sale Isolated Vendor Co.', sector: 'private', partner_role: 'vendor' })
    });
    assert.equal(spRes.status, 201);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM sale_partners`).get().c >= 1);

    const saleAllRes = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ targets: ['all_sale'], confirm: 'RESET' })
    });
    const saleAllBody = await saleAllRes.json();
    assert.equal(saleAllRes.status, 200, JSON.stringify(saleAllBody));
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM sale_partners`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM project_cost_codes`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM branches`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM warehouses`).get().c, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM print_templates WHERE COALESCE(is_default, 0) = 0`).get().c, 0);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM print_templates WHERE COALESCE(is_default, 0) = 1`).get().c > 0);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM chart_of_accounts`).get().c > 0);
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c > 0);

    // 5. Sale Factory Reset ('sale_factory_reset') requires RESET SALE confirmation and clears Sale settings too
    const saleFactoryDeny = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ targets: ['sale_factory_reset'], confirm: 'RESET' })
    });
    assert.equal(saleFactoryDeny.status, 400);
    const saleFactoryOk = await fetch(`${BASE}/api/admin/data-reset`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ targets: ['sale_factory_reset'], confirm: 'RESET SALE' })
    });
    assert.equal(saleFactoryOk.status, 200);
    assert.equal(db.prepare(`SELECT value FROM sale_settings WHERE key = 'company_bank_accounts'`).get().value, '[]');
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM sale_employees`).get().c, 0);
    assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'company_bank_accounts'`).get().value, '[]');
    assert.ok(db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c > 0);
  });

  await t.test('28. PPIT Sale 5-Digit DBD Tree COA, Control Account guards, Roll-up balances & A4 Print Templates', async () => {
    const login = await (
      await fetch(`${BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TEMP_USER, password: 'TestSuite#2027!' })
      })
    ).json();
    const h = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };

    // 1. Verify 5-digit DBD Tree COA seeded (root folders 10000..50000 + leaf accounts)
    const listRes = await fetch(`${BASE}/api/accounting/accounts`, { headers: h });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.ok(listBody.data.length >= 100);
    assert.ok(listBody.summary && listBody.summary.control_count >= 50);
    assert.ok(listBody.summary.postable_count >= 30);

    const rootAsset = listBody.data.find((a) => a.code === '10000');
    assert.ok(rootAsset && rootAsset.is_control === 1 && rootAsset.parent_code === '');
    const sysCash = listBody.data.find((a) => a.code === '11101');
    assert.ok(sysCash && sysCash.is_system === 1 && sysCash.is_control === 0 && sysCash.parent_code === '11100');

    // 2. Control Account guard: posting JV directly to control folder 11000 must fail with 400
    const ctrlJvRes = await fetch(`${BASE}/api/accounting/journals`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        entry_date: '2026-12-10',
        journal_type: 'JV',
        description: 'ห้ามลงรายการเข้าบัญชีคุมโดยตรง',
        lines: [
          { account_code: '11000', debit: 1000, credit: 0 },
          { account_code: '11101', debit: 0, credit: 1000 }
        ]
      })
    });
    assert.equal(ctrlJvRes.status, 400);

    // 3. System accounts cannot be deactivated or deleted
    const sysDeactRes = await fetch(`${BASE}/api/accounting/accounts/${sysCash.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ is_active: false })
    });
    assert.equal(sysDeactRes.status, 400);

    const sysDelRes = await fetch(`${BASE}/api/accounting/accounts/${sysCash.id}`, {
      method: 'DELETE',
      headers: h
    });
    assert.equal(sysDelRes.status, 400);

    // 4. Create custom 5-digit child COA account under control folder 52010
    const createRes = await fetch(`${BASE}/api/accounting/accounts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        code: '52012',
        parent_code: '52010',
        name: 'ค่าทางด่วนและที่จอดรถ',
        name_en: 'Expressway & Parking',
        account_type: 'expense',
        sub_type: 'opex',
        is_control: false,
        notes: 'ทดสอบเพิ่มบัญชีย่อย 5 หลักภายใต้ 52010'
      })
    });
    assert.equal(createRes.status, 201);
    const customAcc = (await createRes.json()).data;
    assert.equal(customAcc.code, '52012');
    assert.equal(customAcc.parent_code, '52010');
    assert.equal(customAcc.normal_side, 'debit');
    assert.equal(customAcc.is_control, 0);

    // 5. Deactivate custom account -> JV posting to deactivated account must fail with 400
    const deactRes = await fetch(`${BASE}/api/accounting/accounts/${customAcc.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ name: 'ค่าทางด่วนและที่จอดรถหน้างาน', is_active: false })
    });
    assert.equal(deactRes.status, 200);
    assert.equal((await deactRes.json()).data.is_active, 0);

    const blockedJvRes = await fetch(`${BASE}/api/accounting/journals`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        entry_date: '2026-12-10',
        journal_type: 'JV',
        description: 'ทดลองลงบัญชีที่ปิดใช้งาน',
        lines: [
          { account_code: '52012', debit: 1500, credit: 0 },
          { account_code: '11101', debit: 0, credit: 1500 }
        ]
      })
    });
    assert.equal(blockedJvRes.status, 400);

    // 6. Re-activate -> post valid JV -> verify Roll-up Balance bubbles up 52012 -> 52010 -> 52000 -> 50000
    const reactRes = await fetch(`${BASE}/api/accounting/accounts/${customAcc.id}`, {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ is_active: true })
    });
    assert.equal(reactRes.status, 200);

    const okJvRes = await fetch(`${BASE}/api/accounting/journals`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        entry_date: '2026-12-10',
        journal_type: 'JV',
        description: 'บันทึกค่าทางด่วนหน้างาน',
        lines: [
          { account_code: '52012', debit: 2500, credit: 0 },
          { account_code: '11101', debit: 0, credit: 2500 }
        ]
      })
    });
    assert.equal(okJvRes.status, 201);
    const createdJv = (await okJvRes.json()).data;

    // Verify JV A4 print detail endpoint works
    const jvDetailRes = await fetch(`${BASE}/api/accounting/journals/${createdJv.id}`, { headers: h });
    assert.equal(jvDetailRes.status, 200);
    assert.equal((await jvDetailRes.json()).data.lines.length, 2);

    const afterJvList = await (await fetch(`${BASE}/api/accounting/accounts`, { headers: h })).json();
    const updated52012 = afterJvList.data.find((a) => a.code === '52012');
    const folder52010 = afterJvList.data.find((a) => a.code === '52010');
    const folder52000 = afterJvList.data.find((a) => a.code === '52000');
    const root50000 = afterJvList.data.find((a) => a.code === '50000');
    assert.equal(updated52012.tx_count, 1);
    assert.equal(updated52012.balance, 2500);
    assert.ok(folder52010.rollup_balance >= 2500);
    assert.ok(folder52000.rollup_balance >= 2500);
    assert.ok(root50000.rollup_balance >= 2500);

    // Used account cannot be deleted (409)
    const usedDelRes = await fetch(`${BASE}/api/accounting/accounts/${customAcc.id}`, {
      method: 'DELETE',
      headers: h
    });
    assert.equal(usedDelRes.status, 409);

    // 7. Custom Control Folder with child cannot be deleted until child is deleted
    const ctrlCreate = await fetch(`${BASE}/api/accounting/accounts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        code: '59100',
        parent_code: '59000',
        name: 'กลุ่มค่าใช้จ่ายพิเศษ',
        account_type: 'expense',
        is_control: true
      })
    });
    assert.equal(ctrlCreate.status, 201);
    const customCtrl = (await ctrlCreate.json()).data;

    const childCreate = await fetch(`${BASE}/api/accounting/accounts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        code: '59101',
        parent_code: '59100',
        name: 'ค่าใช้จ่ายพิเศษย่อย',
        account_type: 'expense',
        is_control: false
      })
    });
    assert.equal(childCreate.status, 201);
    const customChild = (await childCreate.json()).data;

    const blockedCtrlDel = await fetch(`${BASE}/api/accounting/accounts/${customCtrl.id}`, {
      method: 'DELETE',
      headers: h
    });
    assert.equal(blockedCtrlDel.status, 409);

    assert.equal((await fetch(`${BASE}/api/accounting/accounts/${customChild.id}`, { method: 'DELETE', headers: h })).status, 200);
    assert.equal((await fetch(`${BASE}/api/accounting/accounts/${customCtrl.id}`, { method: 'DELETE', headers: h })).status, 200);

    // 8. Verify A4 Print Templates seeded for EXP, EXP_CN, PCV, ADV, JV & Excel export works
    for (const dt of ['EXP', 'EXP_CN', 'PCV', 'ADV', 'JV']) {
      const tplRes = await fetch(`${BASE}/api/erp/print-templates?doc_type=${dt}&active_only=1`, { headers: h });
      assert.equal(tplRes.status, 200);
      const tplList = (await tplRes.json()).data;
      assert.ok(tplList.some((t) => t.doc_type === dt), `Missing default A4 print template for ${dt}`);
    }

    const xlsxRes = await fetch(`${BASE}/api/accounting/reports/export/chart_of_accounts`, { headers: h });
    assert.equal(xlsxRes.status, 200);
    assert.match(xlsxRes.headers.get('content-type') || '', /spreadsheetml/);
    const buf = Buffer.from(await xlsxRes.arrayBuffer());
    assert.equal(buf[0], 0x50);
    assert.equal(buf[1], 0x4b);

    const orphanRes = await fetch(`${BASE}/api/accounting/accounts`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({
        code: '51113',
        parent_code: '',
        name: 'ส่งคืน',
        account_type: 'expense',
        normal_side: 'debit',
        is_control: false
      })
    });
    assert.equal(orphanRes.status, 201);

    const buildCoaUpload = async (rows) => {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Chart of Accounts');
      worksheet.addRow([
        'รหัสบัญชี (5 หลัก)',
        'รหัสบัญชีแม่',
        'ชื่อบัญชี (ไทย)',
        'ชื่อบัญชี (อังกฤษ)',
        'รูปแบบบัญชี',
        'หมวดบัญชีหลัก',
        'ประเภทย่อย',
        'ด้านบัญชีปกติ',
        'สถานะ'
      ]);
      rows.forEach((row) => worksheet.addRow(row));
      const formData = new FormData();
      formData.append(
        'file',
        new Blob([await workbook.xlsx.writeBuffer()], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }),
        'chart-of-accounts.xlsx'
      );
      return formData;
    };

    const importRows = [
      ['50000', '-', 'ค่าใช้จ่าย', 'Expenses', 'บัญชีคุม (Folder)', '50000 - ค่าใช้จ่าย', '', 'Dr (เดบิต)', 'ใช้งาน'],
      ['51110', '51100', 'ส่วนเปลี่ยนแปลงของสินค้าสำเร็จรูป', '', 'บัญชีคุม (Folder)', '50000 - ค่าใช้จ่าย', '', 'Dr (เดบิต)', 'ใช้งาน'],
      ['51113', '-', 'ส่งคืน', '', 'บัญชีย่อย (Postable)', '50000 - ค่าใช้จ่าย', '', 'Dr (เดบิต)', 'ใช้งาน'],
      ['51114', '-', 'ส่วนลดรับ', '', 'บัญชีย่อย (Postable)', '50000 - ค่าใช้จ่าย', '', 'Dr (เดบิต)', 'ใช้งาน'],
      ['51118', '-', 'ต้นทุนขายสินค้าสำเร็จรูป', '', 'บัญชีย่อย (Postable)', '50000 - ค่าใช้จ่าย', '', 'Dr (เดบิต)', 'ใช้งาน']
    ];
    const previewRes = await fetch(`${BASE}/api/accounting/accounts/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
      body: await buildCoaUpload(importRows)
    });
    assert.equal(previewRes.status, 200);
    const preview = (await previewRes.json()).data;
    assert.equal(preview.valid, true);
    assert.equal(preview.create_count, 2);
    assert.equal(preview.reparent_count, 1);
    assert.equal(preview.skip_count, 2);
    assert.equal(preview.rows.find(row => row.code === '50000').action, 'skip');
    assert.equal(preview.rows.find(row => row.code === '51110').action, 'skip');
    const beforeImportName = db.prepare("SELECT name_en FROM chart_of_accounts WHERE code='51110'").get().name_en;
    assert.equal(preview.corrected_parent_count, 3);
    assert.equal(preview.rows.find((row) => row.code === '51113').parent_code, '51110');

    const importRes = await fetch(`${BASE}/api/accounting/accounts/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
      body: await buildCoaUpload(importRows)
    });
    assert.equal(importRes.status, 200);
    assert.deepEqual(await importRes.json(), { created: 2, reparented: 1, updated: 0, skipped: 2 });
    assert.equal(db.prepare("SELECT name_en FROM chart_of_accounts WHERE code='51110'").get().name_en, beforeImportName);
    assert.equal(db.prepare(`SELECT parent_code FROM chart_of_accounts WHERE code = '51113'`).get().parent_code, '51110');

    const invalidRows = [
      ['59991', '99999', 'บัญชีทดสอบ', '', 'บัญชีย่อย (Postable)', '50000 - ค่าใช้จ่าย', '', 'Dr (เดบิต)', 'ใช้งาน']
    ];
    const invalidPreviewRes = await fetch(`${BASE}/api/accounting/accounts/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
      body: await buildCoaUpload(invalidRows)
    });
    const invalidPreview = (await invalidPreviewRes.json()).data;
    assert.equal(invalidPreview.valid, false);
    assert.match(invalidPreview.errors[0].message, /ไม่พบบัญชีแม่/);
    const invalidImportRes = await fetch(`${BASE}/api/accounting/accounts/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
      body: await buildCoaUpload(invalidRows)
    });
    assert.equal(invalidImportRes.status, 400);
    assert.equal(db.prepare(`SELECT COUNT(*) AS c FROM chart_of_accounts WHERE code = '59991'`).get().c, 0);

    const exportWorkbook = new ExcelJS.Workbook();
    const exportSheet = exportWorkbook.addWorksheet('Chart of Accounts');
    exportSheet.addRow(['ห้างหุ้นส่วนจำกัด ทดสอบ']);
    exportSheet.addRow(['ผังบัญชี / Chart of Account']);
    exportSheet.addRow(['Export Date: 2026-12-10']);
    exportSheet.addRow(['Exported by: QA']);
    exportSheet.addRow([]);
    exportSheet.addRow(['Code', 'ชื่อบัญชี', 'Account Name', 'ประเภท', 'Category', 'ประเภทบัญชี', 'Account Type']);
    [
      ['10000', 'สินทรัพย์', 'Assets', 'สินทรัพย์', 'Assets', 'บัญชีคุม', 'Control Account'],
      ['18000', 'ค่าเสื่อมราคาและด้อยค่า', 'Depreciation and impairment', 'สินทรัพย์', 'Assets', 'บัญชีคุม', 'Control Account'],
      ['18600', 'ค่าเสื่อมราคาอุปกรณ์', 'Depreciation - equipment', 'สินทรัพย์', 'Assets', 'บัญชีคุม', 'Control Account'],
      ['18610', 'ค่าเสื่อมราคาสะสม', 'Accumulated depreciation', 'สินทรัพย์', 'Assets', 'บัญชีคุม', 'Control Account'],
      ['18612', 'ค่าเสื่อมราคาสะสมคอมพิวเตอร์', 'Accumulated depreciation - computers', 'สินทรัพย์', 'Assets', 'บัญชีย่อย', 'Sub-Account'],
      ['40000', 'รายได้', 'Revenue', 'รายได้', 'Revenue', 'บัญชีคุม', 'Control Account'],
      ['41000', 'รายได้สุทธิ', 'Net Sales', 'รายได้', 'Revenue', 'บัญชีคุม', 'Control Account'],
      ['41300', 'รับคืน', 'Sales Returns', 'รายได้', 'Revenue', 'บัญชีย่อย', 'Sub-Account'],
      ['50000', 'ค่าใช้จ่าย', 'Expenses', 'ค่าใช้จ่าย', 'Expenses', 'บัญชีคุม', 'Control Account'],
      ['51111', 'ซื้อสินค้า', 'Purchases', 'ค่าใช้จ่าย', 'Expenses', 'บัญชีคุม', 'Control Account'],
      ['51111.99', 'ซื้อสินค้า - ทดสอบ', 'Purchases - test', 'ค่าใช้จ่าย', 'Expenses', 'บัญชีย่อย', 'Sub-Account']
    ].forEach((row) => exportSheet.addRow(row));

    const exportUpload = new FormData();
    exportUpload.append(
      'file',
      new Blob([await exportWorkbook.xlsx.writeBuffer()], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }),
      'accounting-export.xlsx'
    );
    const exportPreviewRes = await fetch(`${BASE}/api/accounting/accounts/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
      body: exportUpload
    });
    assert.equal(exportPreviewRes.status, 200);
    const exportPreview = (await exportPreviewRes.json()).data;
    assert.equal(exportPreview.valid, true);
    assert.equal(exportPreview.source_format, 'accounting-export');
    assert.equal(exportPreview.alias_count, 1);
    assert.equal(exportPreview.aliases[0].source_code, '51111');
    assert.equal(exportPreview.aliases[0].code, '51111-GRP');
    assert.equal(exportPreview.rows.find((row) => row.code === '51111.99').parent_code, '51111-GRP');
    assert.equal(exportPreview.rows.find((row) => row.code === '18612').normal_side, 'credit');
    assert.equal(exportPreview.rows.find((row) => row.code === '41300').normal_side, 'debit');

    const exportImport = new FormData();
    exportImport.append(
      'file',
      new Blob([await exportWorkbook.xlsx.writeBuffer()], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }),
      'accounting-export.xlsx'
    );
    const exportImportRes = await fetch(`${BASE}/api/accounting/accounts/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
      body: exportImport
    });
    assert.equal(exportImportRes.status, 200);
    assert.equal(db.prepare(`SELECT is_control FROM chart_of_accounts WHERE code = '51111'`).get().is_control, 0);
    assert.equal(db.prepare(`SELECT parent_code FROM chart_of_accounts WHERE code = '51111.99'`).get().parent_code, '51111-GRP');
    assert.match(db.prepare(`SELECT notes FROM chart_of_accounts WHERE code = '51111-GRP'`).get().notes, /คงบัญชีระบบเดิม/);

    db.prepare(`DELETE FROM chart_of_accounts`).run();
    setSetting('coa_seed_defaults', '0');
    initDatabase();
    assert.equal(getSetting('coa_seed_defaults'), '0');
    assert.equal(db.prepare(`SELECT is_control FROM chart_of_accounts WHERE code = '51111'`).get().is_control, 0);
    assert.equal(db.prepare(`SELECT is_control FROM chart_of_accounts WHERE code = '17101'`).get().is_control, 0);
  });
});
