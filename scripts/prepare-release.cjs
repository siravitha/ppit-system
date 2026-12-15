const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const rawArgs = process.argv.slice(2);
const defaultHub = path.join(root, 'hub');
const [hubArgument, outputArgument] = rawArgs.length === 1 && fs.existsSync(defaultHub)
  ? [defaultHub, rawArgs[0]]
  : rawArgs;

function stage(source, destination, entries) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of entries) {
    fs.cpSync(path.join(source, entry), path.join(destination, entry), {
      recursive: true,
      filter(from) {
        const name = path.basename(from);
        if (/^(\.env(?:\.|$)|\.npmrc$|\.git$|node_modules$|\.next$|uploads$)|\.(pem|key|pfx|sqlite|db)$/i.test(name)) {
          return false;
        }
        if (fs.lstatSync(from).isSymbolicLink()) throw new Error(`Unexpected symlink: ${from}`);
        return true;
      }
    });
  }
}

async function prepare() {
  if (!hubArgument || !outputArgument) {
    throw new Error('Usage: node scripts/prepare-release.cjs <ppit-frontend source> <new output directory>');
  }
  const hub = fs.realpathSync(hubArgument);
  const output = path.resolve(outputArgument);
  fs.mkdirSync(output);
  const source = path.join(output, 'ppit-release');
  const backend = path.join(source, 'backend');
  stage(root, backend, ['server', 'ppit-sale', 'ppit-egp', 'ppit-doc', 'tests', 'tools', 'scripts/split-workspace-databases.js']);
  stage(path.join(root, 'client'), path.join(backend, 'client'), [
    'src', 'public', 'index.html', 'vite.config.js', 'package.json', 'package-lock.json'
  ]);
  stage(path.join(root, 'deploy/backend'), backend, ['package.json', 'package-lock.json']);
  const optionalHubDirs = ['components', 'hooks'].filter((entry) => fs.existsSync(path.join(hub, entry)));
  stage(hub, path.join(source, 'hub'), [
    'app', 'lib', 'public', ...optionalHubDirs, 'package.json', 'package-lock.json',
    'next.config.mjs', 'postcss.config.cjs', 'tailwind.config.ts', 'tsconfig.json'
  ]);
  stage(root, source, ['scripts/install-release.cjs', 'deploy/linux', 'docs/DEPLOYMENT.md', 'docs/WORKSPACE_DATABASES.md']);

  const archive = path.join(output, 'ppit-release.tar.gz');
  const tar = spawnSync('tar', ['-czf', archive, '-C', output, 'ppit-release'], { stdio: 'inherit' });
  if (tar.error) throw tar.error;
  if (tar.status !== 0) throw new Error('Could not create the release archive');
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(archive)) hash.update(chunk);
  fs.writeFileSync(`${archive}.sha256`, `${hash.digest('hex')}  ${path.basename(archive)}\n`, { flag: 'wx' });
  console.log(archive);
}

prepare().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
