// Dev server only: lets add.html on this computer save filmed cars into public/cars.
// Nothing here is part of the built site.
import fs from 'node:fs';
import path from 'node:path';
import { ID, FILE, MAX_CARS, clean, files } from '../src/photo/schema.js';

const MAX = 14 * 1024 * 1024;
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** Only this computer, only this site's own pages. The custom header makes a browser ask first for any other origin. */
export function allowed(req) {
  if (!LOCAL.has(req.socket.remoteAddress) || req.headers['x-3dx'] !== '1') return false;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return false;
  const o = req.headers.origin; return !o || o === 'http://' + req.headers.host;
}
export function body(req, max = MAX) {
  return new Promise((ok, no) => { const l = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max * 4) req.destroy(); else if (n > max) l.length = 0; else l.push(d); }); req.on('end', () => (n > max ? no(Object.assign(new Error('too big'), { code: 413 })) : ok(Buffer.concat(l)))); req.on('error', no); });
}
const picture = (b, ext) => (ext === 'webp' ? b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff);

export default function cars(root) {
  const dir = path.join(root, 'public', 'cars'), bin = path.join(root, '.removed-cars'), read = (id) => { try { return clean(JSON.parse(fs.readFileSync(path.join(dir, id, 'car.json'), 'utf8'))); } catch { return null; } };
  const all = () => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && ID.test(d.name)).map((d) => read(d.name)).filter(Boolean) : []);
  const write = (f, s) => { fs.writeFileSync(f + '.tmp', s); fs.renameSync(f + '.tmp', f); };
  /** the sample car steps aside once a real car is in the lot */
  const index = () => { const l = all(), real = l.filter((c) => !c.sample).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)); fs.mkdirSync(dir, { recursive: true }); write(path.join(dir, 'index.json'), JSON.stringify({ cars: (real.length ? real : l).slice(0, MAX_CARS).map((c) => c.id) }) + '\n'); };
  const handle = async (req, res) => {
    const [id, name] = decodeURIComponent(new URL(req.url, 'http://x').pathname).split('/').filter(Boolean), say = (code, o) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    if (!allowed(req)) return say(403, { error: 'forbidden' });
    if (req.method === 'GET' && !id) return say(200, { cars: all(), max: MAX_CARS });
    if (!ID.test(id || '')) return say(400, { error: 'bad id' }); const home = path.join(dir, id);
    if (req.method === 'PUT' && FILE.test(name || '')) { const b = await body(req); if (!picture(b, name.split('.').pop())) return say(415, { error: 'not a picture' }); fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(path.join(home, name), b); return say(200, { ok: true }); }
    if (req.method === 'PUT' && name === 'car.json') {
      const c = clean({ ...JSON.parse((await body(req, 1e6)).toString('utf8')), id }); if (!c.sample && !all().some((q) => q.id === id) && all().filter((q) => !q.sample).length >= MAX_CARS) return say(409, { error: 'full' });
      const need = files(c), missing = need.filter((f) => !fs.existsSync(path.join(home, f))); if (missing.length) return say(400, { error: 'missing', missing: missing.slice(0, 5) });
      write(path.join(home, 'car.json'), JSON.stringify(c, null, 1) + '\n'); index(); const keep = new Set([...need, 'car.json']); for (const f of fs.readdirSync(home)) if (!keep.has(f)) fs.rmSync(path.join(home, f), { force: true }); return say(200, { ok: true, id });
    }
    if (req.method === 'DELETE' && !name) { if (!fs.existsSync(home)) return say(404, { error: 'gone' }); const to = path.join(bin, `${id}-${Date.now()}`); fs.cpSync(home, to, { recursive: true }); for (const f of fs.readdirSync(home)) fs.rmSync(path.join(home, f), { force: true, recursive: true }); try { fs.rmdirSync(home); } catch { /* Windows may still watch the empty folder */ } index(); return say(200, { ok: true }); }
    return say(405, { error: 'no' });
  };
  return { name: 'filmed-cars', apply: 'serve', configureServer(s) { s.middlewares.use('/__cars', (req, res) => { handle(req, res).catch((e) => { if (res.headersSent || res.destroyed) return; res.statusCode = e.code === 413 ? 413 : 400; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ error: e.code === 413 ? 'too big' : 'bad request' })); }); }); } };
}
