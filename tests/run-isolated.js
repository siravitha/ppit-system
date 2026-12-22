/**
 * Isolated test runner: starts a throw-away server on a random port with its OWN empty data
 * directory (PPIT_DATA_DIR), runs tests/*.test.js against it, then deletes everything.
 * It never touches data/ppit-doc.db, uploads/ or any production database.
 *
 *   npm test
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForServer(base, timeoutMs = 120000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${base}/api/public/brand`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('test server did not start in time');
}

(async () => {
  if (args[0] === '--local-stack') {
    // The Hub smoke tests only load pages and check navigation.
    const test = spawn(process.execPath, ['--test', 'tests/local-stack.smoke.js'], {
      cwd: ROOT,
      stdio: 'inherit'
    });
    test.on('exit', (code) => process.exit(code ?? 1));
    return;
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppit-doc-test-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;

  const env = {
    ...process.env,
    PORT: String(port),
    PPIT_BIND_HOST: '127.0.0.1',
    PPIT_DATA_DIR: dataDir,
    PPIT_TEST_ISOLATED: '1',
    TEST_BASE_URL: base,
    NODE_ENV: 'test'
  };
  // The print catalog exercises 97 layout round trips and 99 workbooks in one minute.
  if (args.some(arg => arg.endsWith('accountingPrint.test.js'))) {
    env.PPIT_API_RATE_LIMIT ??= '1800';
  }
  delete env.PPIT_WORKSPACE_DB_DIR;
  delete env.PPIT_WORKSPACE_PORTS;

  const split = args[0] === '--split-workspaces';
  if (split) args.shift();
  let server;
  let serverLog = '';
  let code = 1;
  try {
    if (split) {
      const { spawnSync } = require('node:child_process');
      const dir = path.join(dataDir, 'workspaces');
      for (const command of [
        ['-e', "require('./server/db').initDatabase()"],
        ['scripts/split-workspace-databases.js', path.join(dataDir, 'ppit-doc.db'), dir]
      ]) {
        const result = spawnSync(process.execPath, command, { cwd: ROOT, env, stdio: 'inherit' });
        if (result.status !== 0) throw result.error || new Error('Could not prepare split test databases');
      }
      env.PPIT_WORKSPACE_DB_DIR = dir;
    }

    server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    server.stdout.on('data', (d) => (serverLog += d));
    server.stderr.on('data', (d) => (serverLog += d));

    await waitForServer(base);
    const testFiles = args.length ? args : ['tests/api.test.js'];
    code = await new Promise((resolve) => {
      const t = spawn(process.execPath, ['--test', '--test-concurrency=1', ...testFiles], { cwd: ROOT, env, stdio: 'inherit' });
      t.on('exit', (c) => resolve(c ?? 1));
    });
  } catch (err) {
    console.error('[test-runner]', err.message);
    console.error(serverLog.slice(-2000));
  } finally {
    server?.kill();
    await new Promise((r) => setTimeout(r, 500));
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {}
  }
  process.exit(code);
})();
