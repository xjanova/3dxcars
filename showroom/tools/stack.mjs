// Starts MySQL and the back office (Laravel) on this PC. Everything it makes stays in .dev/ and server/.env, which are not committed.
// Finds PHP and MySQL in Laragon, or in PHP_BIN and MYSQL_BIN. Listens on this computer only.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '../..'), dev = path.join(root, '.dev'), server = path.join(root, 'server');
export const DB_PORT = 3377, API_PORT = 8377;
const newest = (dir, exe) => { try { return fs.readdirSync(dir).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((d) => path.join(dir, d, exe)).find((f) => fs.existsSync(f)); } catch { return undefined; } };
export const php = process.env.PHP_BIN || newest('C:/laragon/bin/php', 'php.exe'), mysqld = process.env.MYSQL_BIN || newest('C:/laragon/bin/mysql', 'bin/mysqld.exe');

const open = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); ok(true); }); s.once('error', () => ok(false)); });
async function until(port, what, child) { for (let i = 0; i < 240; i++) { if (await open(port)) return; if (child?.exitCode != null) break; await new Promise((r) => setTimeout(r, 250)); } throw new Error(what + ' did not start, see .dev/*.log'); }
export function env() {
  fs.mkdirSync(path.join(dev, 'media'), { recursive: true }); const ini = path.join(dev, 'php.ini');
  if (!fs.existsSync(ini)) fs.writeFileSync(ini, [`extension_dir="${path.join(path.dirname(php), 'ext').replaceAll('\\', '/')}"`, ...['openssl', 'mbstring', 'curl', 'zip', 'fileinfo', 'gd', 'exif', 'pdo_mysql', 'intl'].map((e) => 'extension=' + e), 'memory_limit=512M', 'upload_max_filesize=32M', 'post_max_size=34M', ...['C:/laragon/etc/ssl/cacert.pem'].filter((f) => fs.existsSync(f)).map((f) => `curl.cainfo="${f}"`)].join('\n'));
  return { ...process.env, PHPRC: dev };
}
export function run(args, extra = {}) { const r = spawnSync(php, args, { cwd: server, env: { ...env(), ...extra }, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`php ${args.join(' ')}\n${r.stdout}${r.stderr}`); return r.stdout; }
const log = (n) => fs.openSync(path.join(dev, n), 'a');

export async function database(kids) {
  const data = path.join(dev, 'mysql'), my = (a, o) => spawn(mysqld, [`--datadir=${data}`, ...a], { windowsHide: true, ...o });
  if (!(await open(DB_PORT))) {
    if (!fs.existsSync(path.join(data, 'mysql.ibd'))) { fs.rmSync(data, { recursive: true, force: true }); const r = spawnSync(mysqld, ['--initialize-insecure', `--datadir=${data}`], { encoding: 'utf8' }); if (r.status !== 0) throw new Error('mysqld --initialize: ' + r.stderr); }
    const f = log('mysql.log'), c = my(['--console', `--port=${DB_PORT}`, '--bind-address=127.0.0.1', '--mysqlx=OFF', '--skip-log-bin', '--innodb-buffer-pool-size=64M'], { stdio: ['ignore', f, f] }); kids.push(c); await until(DB_PORT, 'MySQL', c);
  }
  run(['-r', `$p=new PDO('mysql:host=127.0.0.1;port=${DB_PORT}','root','');foreach(['threedx','threedx_test'] as $d)$p->exec("create database if not exists $d character set utf8mb4 collate utf8mb4_unicode_ci");`]);
}

/** @returns children to stop when the dev server stops */
export async function start() {
  if (!php || !mysqld) { console.log('PHP or MySQL not found: the lot opens with sample cars, the back office does not. Install Laragon, or set PHP_BIN and MYSQL_BIN.'); return []; }
  const kids = []; await database(kids); const file = path.join(server, '.env');
  if (!fs.existsSync(path.join(server, 'vendor'))) throw new Error('Run "composer install" in server/ first');
  if (!fs.existsSync(file)) fs.writeFileSync(file, `APP_ENV=local\nAPP_DEBUG=true\nAPP_KEY=base64:${randomBytes(32).toString('base64')}\nDB_CONNECTION=mysql\nDB_PORT=${DB_PORT}\nDB_DATABASE=threedx\nDB_USERNAME=root\nDB_PASSWORD=\nLOG_CHANNEL=single\n`);
  run(['artisan', 'migrate', '--force']); run(['artisan', 'db:seed', '--force']);
  if (!(await open(API_PORT))) { const f = log('php.log'), c = spawn(php, ['-S', `127.0.0.1:${API_PORT}`, '-t', 'public', 'public/index.php'], { cwd: server, env: env(), stdio: ['ignore', f, f], windowsHide: true }); kids.push(c); await until(API_PORT, 'PHP', c); }
  return kids;
}
