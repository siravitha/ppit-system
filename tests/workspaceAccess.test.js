const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const bcrypt = require('bcryptjs');

assert.equal(process.env.PPIT_TEST_ISOLATED, '1', 'Use tests/run-isolated.js');
const { db } = require('../server/db');
const base = process.env.TEST_BASE_URL;

async function request(path, { method = 'GET', token, body } = {}) {
  return fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

async function login(username, password) {
  const response = await request('/api/auth/login', { method: 'POST', body: { username, password } });
  assert.equal(response.status, 200);
  return (await response.json()).token;
}

test('Executive admins manage staff accounts with independently enforced workspace and function permissions', async () => {
  const password = randomUUID();
  db.prepare(`INSERT INTO users (username, password_hash, full_name, role, is_active, must_change_password)
    VALUES ('workspace_policy_admin', ?, 'Workspace executive', 'admin', 1, 0)`).run(bcrypt.hashSync(password, 10));
  const admin = await login('workspace_policy_admin', password);
  const executive = await request('/api/users', {
    method: 'POST', token: admin,
    body: {
      username: 'workspace_policy_executive', password, full_name: 'Executive', role: 'admin',
      permissions: { workspace_sale: false, workspace_egp: false, workspace_doc: false, can_write_sale: false }
    }
  });
  assert.equal(executive.status, 201);
  const executivePermissions = (await executive.json()).data.permissions;
  assert.ok(Object.values(executivePermissions).every(Boolean));

  const created = await request('/api/users', {
    method: 'POST', token: admin,
    body: {
      username: 'workspace_policy_staff', password, full_name: 'Staff', role: 'staff',
      permissions: { workspace_sale: true, workspace_egp: false, workspace_doc: false, can_write_sale: false }
    }
  });
  assert.equal(created.status, 201);
  const { id } = (await created.json()).data;
  db.prepare('UPDATE users SET must_change_password = 0 WHERE id = ?').run(id);
  const staff = await login('workspace_policy_staff', password);
  assert.equal((await request('/api/users', { token: staff })).status, 403);
  assert.equal((await request('/api/sale/dashboard', { token: staff })).status, 200);
  for (const path of ['/api/egp/summary', '/api/contracts', '/api/outgoing', '/api/reports/summary']) {
    const response = await request(path, { token: staff });
    assert.equal(response.status, 403, path);
    assert.equal((await response.json()).code, 'WORKSPACE_ACCESS_DENIED');
  }
  assert.equal((await request('/api/sale/documents', { method: 'POST', token: staff, body: {} })).status, 403);

  db.prepare("INSERT INTO contracts (contract_no, agency, title, notes) VALUES ('ACL-CONTRACT-TEST', 'Test', 'Work', 'Private note')").run();
  const refs = await request('/api/sale/contract-references', { token: staff });
  assert.equal(refs.status, 200);
  const ref = (await refs.json()).data.find((row) => row.contract_no === 'ACL-CONTRACT-TEST');
  assert.deepEqual(Object.keys(ref).sort(), ['agency', 'contract_no', 'id', 'title']);

  const updated = await request(`/api/users/${id}`, {
    method: 'PUT', token: admin,
    body: { permissions: { workspace_sale: false, workspace_doc: true, workspace_egp: true,
      page_contracts: false, page_egp_reports: false, can_manage_egp: false } }
  });
  assert.equal(updated.status, 200);
  const updatedStaff = await login('workspace_policy_staff', password);
  assert.equal((await request('/api/sale/dashboard', { token: updatedStaff })).status, 403);
  assert.equal((await request('/api/contracts', { token: updatedStaff })).status, 403);
  assert.equal((await request('/api/egp/summary', { token: updatedStaff })).status, 200);
  assert.equal((await request('/api/egp/reports/summary', { token: updatedStaff })).status, 403);
  assert.equal((await request('/api/egp/watchlists', { method: 'POST', token: updatedStaff, body: {} })).status, 403);
});
