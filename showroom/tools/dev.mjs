// npm run dev: the database and back office first, then the lot on http://localhost:5273
import path from 'node:path';
import { createServer } from 'vite';
import { start } from './stack.mjs';

let kids = []; try { kids = await start(); } catch (e) { console.error('Back office is off: ' + e.message); }
const stop = () => { for (const k of kids) k.kill(); process.exit(0); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, stop);
process.on('exit', () => { for (const k of kids) k.kill(); });
const v = await createServer({ configFile: path.resolve(import.meta.dirname, '../vite.config.js'), server: { port: 5273, strictPort: true } }); await v.listen(); v.printUrls();
