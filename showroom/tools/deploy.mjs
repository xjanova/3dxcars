// Puts one tagged version on the web server:  npm run deploy
// Settings come from showroom/.env.deploy (never committed): DEPLOY_SSH=user@host, DEPLOY_KEY=path, DEPLOY_DIR=/path/of/site, DEPLOY_URL=https://...
// Optional: DEPLOY_PHP=/path/to/php (8.3 or newer), DEPLOY_COMPOSER=/path/to/composer
//
// On the server:  releases/v0.2.0/web  the pages   } a new pair for every version, public_html is a link to the live web/
//                 releases/v0.2.0/app  the back office }
//                 shared/.env          database password and keys (made once by hand, see server/.env.example)
//                 shared/media         pictures of the cars, shared/storage = logs and cache; kept between versions
// Go back to an older version:  npm run deploy -- --use v0.1.0   (pages and code only; the database stays as it is)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), stop = (m) => { console.error(m); process.exit(1); };
const file = path.join(root, '.env.deploy');
if (!fs.existsSync(file)) stop('Missing showroom/.env.deploy');
const env = Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
for (const k of ['DEPLOY_SSH', 'DEPLOY_KEY', 'DEPLOY_DIR', 'DEPLOY_URL']) if (!env[k]) stop('Missing ' + k);
const php = env.DEPLOY_PHP || 'php', composer = env.DEPLOY_COMPOSER || '/usr/local/bin/composer';
for (const p of [env.DEPLOY_DIR, composer, ...(env.DEPLOY_PHP ? [php] : [])]) if (!/^\/[\w./-]+$/.test(p)) stop('Odd characters in ' + p);

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const ssh = (cmd, input) => {
  const r = spawnSync('ssh', ['-i', env.DEPLOY_KEY, '-o', 'BatchMode=yes', env.DEPLOY_SSH, cmd], { input, maxBuffer: 1 << 28 });
  if (r.status !== 0) stop('ssh failed: ' + r.stderr);
  return r.stdout.toString().trim();
};

const at = process.argv.indexOf('--use'), back = at > 0;
const tag = back ? process.argv[at + 1] : 'v' + JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
if (!/^v\d+\.\d+\.\d+$/.test(tag || '')) stop('Version must look like v1.2.3');
const dir = env.DEPLOY_DIR, rel = `${dir}/releases/${tag}`, repo = path.resolve(root, '..');

if (!back) {
  if (git('status', '--porcelain')) stop('Commit your changes first');
  if (git('tag', '--points-at', 'HEAD').split('\n').indexOf(tag) < 0) stop(`The current commit is not tagged ${tag}`);
  if (ssh(`test -e ${rel} && echo yes || echo no`) === 'yes') stop(`${tag} is already on the server. Raise the version, or use --use ${tag}`);
  if (ssh(`test -s ${dir}/shared/.env && echo yes || echo no`) !== 'yes') stop(`${dir}/shared/.env is missing. Make the database, then write that file (see server/.env.example)`);
  execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: root, stdio: 'inherit' });
  // The code of the back office as it was committed, without its tests.
  const pack = (args, cwd) => { const t = spawnSync(args[0], args.slice(1), { cwd, maxBuffer: 1 << 28 }); if (t.status !== 0) stop(args[0] + ' failed: ' + t.stderr); return t.stdout; };
  const web = pack(['tar', '-czf', '-', '-C', 'dist', '.'], root), app = pack(['git', 'archive', '--format=tar.gz', 'HEAD:server', '.', ':(exclude)tests', ':(exclude)phpunit.xml'], repo), part = rel + '.part';
  // Unpack beside the final name, so a broken upload never looks like a finished version.
  ssh(`set -e; rm -rf ${part}; mkdir -p ${part}/web ${part}/app; tar -xzf - -C ${part}/web; test -s ${part}/web/index.html; test -s ${part}/web/admin.html`, web);
  ssh(`set -e; tar -xzf - -C ${part}/app; test -s ${part}/app/artisan`, app);
  ssh(`set -e; cd ${dir}; umask 022; mkdir -p shared/media shared/storage/app shared/storage/logs shared/storage/framework/cache/data shared/storage/framework/sessions shared/storage/framework/views; chmod 700 shared/storage; chmod 600 shared/.env
    cd ${part}; find . -type d -exec chmod 755 {} +; find . -type f -exec chmod 644 {} +
    rm -rf app/storage web/media; ln -s ../../../shared/storage app/storage; ln -s ../../../shared/.env app/.env; ln -s ../../../shared/media web/media; mkdir -p app/bootstrap/cache
    cd app; ${php} ${composer} install --no-dev --no-interaction --no-progress --classmap-authoritative 2>&1 | tail -5; test -s vendor/autoload.php
    cd ${dir}; mv ${part} ${rel}`);
  // Tables first: every migration only adds, so the version that is live keeps working meanwhile.
  console.log(ssh(`set -e; cd ${rel}/app; ${php} artisan config:cache; ${php} artisan route:cache; ${php} artisan migrate --force; ${php} artisan db:seed --force`));
} else if (ssh(`test -s ${rel}/web/index.html -o -s ${rel}/index.html && echo yes || echo no`) !== 'yes') stop(`${tag} is not on the server. It has: ` + ssh(`ls ${dir}/releases`).split('\n').join(', '));
// 0.1.0 had pages only, straight in its folder
ssh(`set -e; cd ${dir}; to=releases/${tag}; test ! -d $to/web || to=$to/web; test -s $to/index.html; test ! -e public_html -o -L public_html; ln -sfn $to public_html.next; mv -T public_html.next public_html`);

const live = await (await fetch(env.DEPLOY_URL + '/version.json?' + Date.now())).json().catch(() => ({}));
if (live.version !== tag.slice(1)) stop(`The site answers version ${live.version || 'unknown'}, not ${tag}`);
if (live.version !== '0.1.0') { const r = await fetch(env.DEPLOY_URL + '/api/lot').catch(() => null), j = await r?.json().catch(() => null); if (j?.v !== 1) stop(`The pages are live but the back office does not answer (${r?.status || 'no reply'}). Visitors see the last good list of cars. Look in shared/storage/logs, or go back with --use`); }
console.log(`${env.DEPLOY_URL} is now ${tag} (${live.commit})`);
