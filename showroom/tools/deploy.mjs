// Puts one tagged version on the web server:  npm run deploy
// Settings come from showroom/.env.deploy (never committed): DEPLOY_SSH=user@host, DEPLOY_KEY=path, DEPLOY_DIR=/path/of/site, DEPLOY_URL=https://...
// Each version keeps its own folder in releases/, and public_html is a link to the live one.
// Go back to an older version:  npm run deploy -- --use v0.1.0
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), stop = (m) => { console.error(m); process.exit(1); };
const file = path.join(root, '.env.deploy');
if (!fs.existsSync(file)) stop('Missing showroom/.env.deploy');
const env = Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
for (const k of ['DEPLOY_SSH', 'DEPLOY_KEY', 'DEPLOY_DIR', 'DEPLOY_URL']) if (!env[k]) stop('Missing ' + k);
if (!/^\/[\w./-]+$/.test(env.DEPLOY_DIR)) stop('DEPLOY_DIR has odd characters');

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const ssh = (cmd, input) => {
  const r = spawnSync('ssh', ['-i', env.DEPLOY_KEY, '-o', 'BatchMode=yes', env.DEPLOY_SSH, cmd], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) stop('ssh failed: ' + r.stderr);
  return r.stdout.toString().trim();
};

const at = process.argv.indexOf('--use'), back = at > 0;
const tag = back ? process.argv[at + 1] : 'v' + JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
if (!/^v\d+\.\d+\.\d+$/.test(tag || '')) stop('Version must look like v1.2.3');
const rel = `${env.DEPLOY_DIR}/releases/${tag}`;

if (!back) {
  if (git('status', '--porcelain')) stop('Commit your changes first');
  if (git('tag', '--points-at', 'HEAD').split('\n').indexOf(tag) < 0) stop(`The current commit is not tagged ${tag}`);
  if (ssh(`test -e ${rel} && echo yes || echo no`) === 'yes') stop(`${tag} is already on the server. Raise the version, or use --use ${tag}`);
  execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: root, stdio: 'inherit' });
  const tar = spawnSync('tar', ['-czf', '-', '-C', 'dist', '.'], { cwd: root, maxBuffer: 1 << 28 });
  if (tar.status !== 0) stop('tar failed: ' + tar.stderr);
  // Unpack beside the final name, so a broken upload never looks like a finished version.
  ssh(`set -e; mkdir -p ${rel}.part; tar -xzf - -C ${rel}.part; find ${rel}.part -type d -exec chmod 755 {} +; find ${rel}.part -type f -exec chmod 644 {} +; test -s ${rel}.part/index.html; mv ${rel}.part ${rel}`, tar.stdout);
} else if (ssh(`test -s ${rel}/index.html && echo yes || echo no`) !== 'yes') stop(`${tag} is not on the server. It has: ` + ssh(`ls ${env.DEPLOY_DIR}/releases`).split('\n').join(', '));
ssh(`set -e; test -s ${rel}/index.html; cd ${env.DEPLOY_DIR}; test ! -e public_html -o -L public_html; ln -sfn releases/${tag} public_html.next; mv -T public_html.next public_html`);

const live = await (await fetch(env.DEPLOY_URL + '/version.json?' + Date.now())).json().catch(() => ({}));
if (live.version !== tag.slice(1)) stop(`The site answers version ${live.version || 'unknown'}, not ${tag}`);
console.log(`${env.DEPLOY_URL} is now ${tag} (${live.commit})`);
