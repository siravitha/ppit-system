const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const test = require('node:test');
const { parseEnv } = require('node:util');

const hub = process.env.PPIT_HUB_ORIGIN || 'http://localhost:3000';
const workspaces = [
  { key: 'sale', name: 'PPIT Sale', origin: process.env.PPIT_SALE_ORIGIN || 'http://localhost:3001', api: '/api/sale/dashboard' },
  { key: 'egp', name: 'PPIT e-GP', origin: process.env.PPIT_EGP_ORIGIN || 'http://localhost:3003', api: '/api/egp/summary' },
  { key: 'doc', name: 'PPIT Doc', origin: process.env.PPIT_DOC_ORIGIN || 'http://localhost:3002', api: '/api/contracts?page=1&limit=1' }
];
const doc = workspaces.find(({ key }) => key === 'doc');

function get(url, options = {}) {
  return fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), ...options });
}

function post(origin, path, data, cookie, requestOrigin = origin) {
  return get(origin + path, {
    method: 'POST',
    headers: {
      Origin: requestOrigin,
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: JSON.stringify(data)
  });
}

function configuredLogin() {
  const config = parseEnv(fs.readFileSync(process.env.PPIT_PREVIEW_LOGIN_FILE, 'utf8'));
  for (const origin of [hub, ...workspaces.map((item) => item.origin)]) {
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
  }
  return { username: config.PPIT_PREVIEW_USER, password: config.PPIT_PREVIEW_PASSWORD };
}

async function signIn(credentials) {
  const response = await post(hub, '/api/auth/login', credentials);
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie');
  assert.ok(cookie);
  assert.match(cookie, /;\s*HttpOnly/i);
  assert.match(cookie, /;\s*SameSite=Strict/i);
  if (new URL(hub).protocol === 'https:') assert.match(cookie, /;\s*Secure(?:;|$)/i);
  assert.equal((await response.json()).token, undefined);
  return cookie.split(';')[0];
}

test('Hub requires sign-in before the dashboard and admin entry', async () => {
  for (const path of ['/', '/access', '/sale']) {
    const response = await get(hub + path);
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get('location'), hub).pathname, '/login');
  }
  const login = await get(hub + '/login');
  assert.equal(login.status, 200);
  const html = await login.text();
  assert.match(html, /name="ppit-hub-login"/);
  const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
  assert.ok(script);
  assert.equal((await get(new URL(script, hub))).status, 200);
  const passkeys = await get(hub + '/api/auth/passkeys/status');
  assert.equal(passkeys.status, 200);
});

for (const { key, name, origin } of workspaces) {
  test(`${name} sends visitors to PPIT-System and has no local login`, async () => {
    const home = await get(origin);
    assert.equal(home.status, 302);
    assert.equal(home.headers.get('location'), `${hub}/login?next=${key}`);
    const old = await get(`${origin}/${key}/login`);
    assert.equal(old.status, 302);
    assert.equal(old.headers.get('location'), '/');
    for (const endpoint of ['/api/auth/login', '/api/auth/login-card', '/api/auth/passkeys/login/options']) {
      assert.equal((await post(origin, endpoint, {})).status, 403);
    }
  });
}

if (process.env.PPIT_PREVIEW_LOGIN_FILE) {
  test('One Hub session opens all three workspaces and the admin page', async () => {
    const cookie = await signIn(configuredLogin());
    const headers = { Cookie: cookie };
    const home = await get(hub, { headers });
    assert.equal(home.status, 200);
    const html = await home.text();
    for (const { name, origin, api } of workspaces) {
      assert.ok(html.includes(name));
      const page = await get(origin, { headers });
      assert.equal(page.status, 200);
      assert.match(await page.text(), /name="ppit-workspace-ports"/);
      assert.equal((await get(origin + api, { headers })).status, 200);
    }
    const access = await get(hub + '/access', { headers });
    assert.equal(access.status, 307);
    assert.equal(access.headers.get('location'), doc.origin + '/?page=access_admin');

    const rejected = await post(doc.origin, '/api/auth/file-ticket', {}, cookie, hub);
    assert.equal(rejected.status, 403);
    const logout = await post(hub, '/api/auth/logout', {}, cookie);
    assert.equal(logout.status, 303);
    assert.match(logout.headers.get('set-cookie'), /^ppit_hub_session=;/);
  });

  test('A Sale-only employee sees Sale and is denied at Doc and e-GP', async () => {
    const admin = await signIn(configuredLogin());
    const username = `sso-test-${randomUUID()}`;
    const password = randomUUID();
    const created = await post(doc.origin, '/api/users', {
      username, password, full_name: 'Isolated SSO check', role: 'sales',
      permissions: { workspace_sale: true, workspace_doc: false, workspace_egp: false }
    }, admin);
    assert.equal(created.status, 201);
    const { data: { id } } = await created.json();
    try {
      const cookie = await signIn({ username, password });
      const headers = { Cookie: cookie };
      const dashboard = await get(hub, { headers });
      assert.equal(dashboard.status, 200);
      const html = await dashboard.text();
      const links = [...html.matchAll(/<a href="([^"]+)"/g)].map((link) => link[1]);
      assert.deepEqual(links, [workspaces.find(({ key }) => key === 'sale').origin + '/']);
      for (const { key, origin } of workspaces) {
        const me = await get(origin + '/api/auth/me', { headers });
        assert.equal(me.status, key === 'sale' ? 200 : 403);
      }
      const sale = workspaces.find(({ key }) => key === 'sale');
      const changed = await post(sale.origin, '/api/auth/change-password', {
        current_password: password,
        new_password: randomUUID(),
      }, cookie);
      assert.equal(changed.status, 200);
      const refreshedCookie = changed.headers.get('set-cookie')?.split(';')[0];
      assert.ok(refreshedCookie);
      assert.equal((await get(hub, { headers: { Cookie: refreshedCookie } })).status, 200);
      assert.equal((await get(sale.origin + sale.api, { headers: { Cookie: refreshedCookie } })).status, 200);
      assert.equal((await get(sale.origin + sale.api, { headers })).status, 401);
    } finally {
      const removed = await get(doc.origin + `/api/users/${id}`, {
        method: 'DELETE',
        headers: { Cookie: admin, Origin: doc.origin }
      });
      assert.equal(removed.status, 200);
    }
  });
}
