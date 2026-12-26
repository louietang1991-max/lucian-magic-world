/* =============================================================================
 *  build.mjs — v4.0 Cloudflare Workers 乾淨打包腳本
 *  只複製執行期需要嘅檔案到 dist/（略過原始大圖及舊版 CSS/screen-*.js）。
 * ============================================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');

const ROOT_FILES = [
  'index.html',
  '字卡.html',
  'voice-audition.html',
  'sw.js',
  'manifest.webmanifest',
  '_headers',
  '.nojekyll',
  'favicon.ico',
  'robots.txt',
];

const DIRS = ['assets', 'src'];

const SKIP_DIRS = new Set([
  'assets/img/animals/hero',
  'assets/img/animals/cutout',
  'assets/img/animals/cutout-final',
  'assets/img/animals/cutout-web',
  'assets/img/items-raw',
  'assets/img/scenes-raw',
  'assets/css',
]);

const SKIP_FILES = new Set([
  'assets/js/app.js',
  'assets/js/core.js',
  'assets/js/i18n.js',
  'assets/js/rhythm.js',
  'assets/js/screen-album.js',
  'assets/js/screen-boot.js',
  'assets/js/screen-explore.js',
  'assets/js/screen-family.js',
  'assets/js/screen-feed.js',
  'assets/js/screen-home.js',
  'assets/js/screen-island.js',
  'assets/js/screen-learn.js',
  'assets/js/screen-minigames.js',
  'assets/js/screen-report.js',
  'assets/js/screen-train.js',
]);

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

let files = 0;
let bytes = 0;

function copyFile(rel) {
  const src = path.join(ROOT, rel);
  const dest = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  files++;
  bytes += fs.statSync(dest).size;
}

function walk(rel) {
  const full = path.join(ROOT, rel);
  for (const name of fs.readdirSync(full)) {
    const childRel = rel + '/' + name;
    if (SKIP_DIRS.has(childRel) || SKIP_FILES.has(childRel)) continue;
    const st = fs.statSync(path.join(ROOT, childRel));
    if (st.isDirectory()) walk(childRel);
    else copyFile(childRel);
  }
}

for (const f of ROOT_FILES) {
  if (fs.existsSync(path.join(ROOT, f))) copyFile(f);
}
for (const d of DIRS) {
  if (fs.existsSync(path.join(ROOT, d))) walk(d);
}

console.log(`[build] dist/ ready: ${files} files, ${(bytes / 1048576).toFixed(2)} MB`);
