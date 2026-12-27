import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import cars, { allowed } from './tools/cars-plugin.mjs';

/** Dev only: lets a page save a canvas picture to .shots/ for visual checks. */
const dir = path.join(import.meta.dirname, '.shots');
const shots = {
  name: 'shots',
  apply: 'serve',
  configureServer(s) {
    s.middlewares.use('/__shot', (req, res) => {
      if (!allowed(req)) { res.statusCode = 403; res.end(); return; }
      const name = (new URL(req.url, 'http://x').searchParams.get('n') || 'a').replace(/[^\w-]/g, '');
      const parts = [];
      req.on('data', (d) => parts.push(d));
      req.on('end', () => {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.concat(parts));
        res.end('ok');
      });
    });
  },
};

/** The version people see in the help box, and /version.json to check what is live. */
const { version } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'package.json'), 'utf8'));
const stamp = {
  name: 'stamp',
  apply: 'build',
  generateBundle() {
    let commit = ''; try { commit = execSync('git rev-parse --short HEAD', { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* not a git checkout */ }
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version, commit }) });
  },
};

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  base: './',
  root: import.meta.dirname,
  plugins: [shots, stamp, cars(import.meta.dirname)],
  server: { watch: { ignored: ['**/.shots/**', '**/.removed-cars/**', '**/tools/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
