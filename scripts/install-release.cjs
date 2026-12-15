const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'backend');
const hub = path.join(root, 'hub');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(command, args, cwd, extraEnv = {}) {
  const child = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    shell: process.platform === 'win32' && command === npm,
    stdio: 'inherit'
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (${child.status ?? child.signal})`);
}

try {
  run(npm, ['ci', '--omit=dev'], backend);
  run(npm, ['ci', '--include=dev'], path.join(backend, 'client'));
  run(npm, ['run', 'build'], path.join(backend, 'client'));
  run(npm, ['ci', '--include=dev'], hub);
  run(npm, ['run', 'build'], hub, { NEXT_TELEMETRY_DISABLED: '1' });

  if (process.argv.includes('--test')) {
    run(process.execPath, [
      'tests/run-isolated.js', '--split-workspaces', 'tests/api.test.js',
      'tests/workspaceDatabases.test.js', 'tests/workspaceAccess.test.js', 'tests/accountingPrint.test.js'
    ], backend, { NODE_PATH: '' });
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
