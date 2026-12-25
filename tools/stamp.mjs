/* tools/stamp.mjs — v4.0 版本戳記（同步更新 index.html / 字卡.html 及 sw.js） */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VER = Date.now().toString(36).slice(-6);

const FILES = ['index.html', '字卡.html'];
let changed = 0;
for (const rel of FILES) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  let t = fs.readFileSync(p, 'utf8');
  const before = t;
  t = t.replace(/src="((?:assets|src)\/[^"?]+\.js)(\?v=[^"]*)?"/g, `src="$1?v=${VER}"`);
  t = t.replace(/href="((?:assets|src)\/[^"?]+\.css)(\?v=[^"]*)?"/g, `href="$1?v=${VER}"`);
  if (t !== before) {
    fs.writeFileSync(p, t);
    changed++;
  }
}
console.log('[stamp] version', VER, 'files', changed);

const swPath = path.join(ROOT, 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
const m = sw.match(/const VERSION = 'lucian-magic-v([^']+)'/);
if (m) {
  const base = m[1].split('-r')[0];
  const next = base + '-r' + VER;
  sw = sw.replace(m[0], `const VERSION = 'lucian-magic-v${next}'`);
  fs.writeFileSync(swPath, sw);
  console.log('[stamp] sw version →', next);
}
