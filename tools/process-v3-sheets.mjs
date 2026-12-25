/* tools/process-v3-sheets.mjs — v3.0 Nano Banana 2x2 貼紙表自動切片、智慧去背、合成場景 Hero 圖、產生 QA 總覽表
 * 用法:
 *   node tools/process-v3-sheets.mjs --manifest=<path-to-json>
 *
 * Manifest JSON 格式:
 * {
 *   "artifactDir": "C:/Users/.../5131e2d7-...",
 *   "scenes": [ { "file": "scene_dino_*.jpg", "dest": "assets/img/scenes/dino.jpg" } ],
 *   "sheets": [
 *     {
 *       "file": "sheet_toys1_*.jpg",
 *       "kind": "toy" | "prop" | "food" | "animal",
 *       "items": [ "tl_id", "tr_id", "bl_id", "br_id" ],   // 可填 null 跳過空象限
 *       "tol": 40
 *     }
 *   ],
 *   "qaDir": "C:/Users/.../scratch/v3-qa",
 *   "composeHeroes": true,
 *   "cleanOldHeroSeeds": true
 * }
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const MANIFEST_PATH = arg('manifest');
if (!MANIFEST_PATH || !fs.existsSync(MANIFEST_PATH)) {
  console.error('Usage: node tools/process-v3-sheets.mjs --manifest=<file.json>');
  process.exit(1);
}
const M = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const ART_DIR = M.artifactDir;

function resolveFile(pattern) {
  if (path.isAbsolute(pattern) && fs.existsSync(pattern)) return pattern;
  const full = path.join(ART_DIR, pattern);
  if (fs.existsSync(full)) return full;
  if (pattern.includes('*')) {
    const [prefix, suffix] = pattern.split('*');
    const files = fs.readdirSync(ART_DIR)
      .filter((f) => f.startsWith(prefix) && f.endsWith(suffix || ''))
      .map((f) => ({ f, t: fs.statSync(path.join(ART_DIR, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    if (files.length) return path.join(ART_DIR, files[0].f);
  }
  return null;
}

/* 載入 161 隻動物 loc 對照 */
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const af of [
  'assets/js/data-animals.js', 'assets/js/animals-beach.js', 'assets/js/animals-sea.js',
  'assets/js/animals-underwater.js', 'assets/js/animals-river.js', 'assets/js/animals-forest.js',
  'assets/js/animals-grass.js', 'assets/js/animals-desert.js', 'assets/js/animals-snow.js',
  'assets/js/animals-dino.js', 'assets/js/animals-farm.js',
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, af), 'utf8'), ctx, { filename: af });
}
const ANIMALS = ctx.window.ANIMAL_DATA;
const LOC_BY_ID = Object.fromEntries(ANIMALS.map((a) => [a.id, a.loc]));

const OUT_DIRS = {
  toy: path.join(ROOT, 'assets/img/toys'),
  prop: path.join(ROOT, 'assets/img/props'),
  food: path.join(ROOT, 'assets/img/foods'),
  animal: path.join(ROOT, 'assets/img/animals/cutout-webp'),
  hero: path.join(ROOT, 'assets/img/animals/hero-web'),
};
for (const d of Object.values(OUT_DIRS)) fs.mkdirSync(d, { recursive: true });
if (M.qaDir) fs.mkdirSync(M.qaDir, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setContent('<!doctype html><html><body></body></html>');

/* 1) 場景優化 (800x960 JPG quality 0.85) */
let sceneOk = 0;
for (const sc of M.scenes || []) {
  const src = resolveFile(sc.file);
  if (!src) { console.warn('[scene missing]', sc.file); continue; }
  const b64 = fs.readFileSync(src).toString('base64');
  const mime = src.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const url = await page.evaluate(async ({ b64, mime, w, h }) => {
    const img = new Image();
    img.src = `data:${mime};base64,${b64}`;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    // cover crop
    const sr = img.naturalWidth / img.naturalHeight;
    const dr = w / h;
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (sr > dr) { sw = Math.round(sh * dr); sx = Math.round((img.naturalWidth - sw) / 2); }
    else { sh = Math.round(sw / dr); sy = Math.round((img.naturalHeight - sh) / 2); }
    g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return cv.toDataURL('image/jpeg', 0.85);
  }, { b64, mime, w: sc.w || 800, h: sc.h || 960 });
  const dest = path.join(ROOT, sc.dest);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.from(url.split(',')[1], 'base64'));
  sceneOk++;
  console.log(`[scene] ${sc.dest} (${(fs.statSync(dest).size / 1024).toFixed(0)} KB)`);
}

/* 2) 2x2 切片 + 智慧洪水填充去背 + 裁切轉 WebP */
const cutResults = [];
for (const sh of M.sheets || []) {
  const src = resolveFile(sh.file);
  if (!src) { console.warn('[sheet missing]', sh.file); continue; }
  const b64 = fs.readFileSync(src).toString('base64');
  const mime = src.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const outSize = sh.kind === 'animal' ? 360 : 256;
  const tol = sh.tol || (sh.kind === 'food' ? 38 : 42);
  const solo = sh.items.length === 1;

  const resList = await page.evaluate(async ({ b64, mime, items, outSize, tol, solo }) => {
    const img = new Image();
    img.src = `data:${mime};base64,${b64}`;
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const outs = [];
    for (let idx = 0; idx < items.length; idx++) {
      const id = items[idx];
      if (!id) continue;
      let qx = 0, qy = 0, qw = W, qh = H;
      if (!solo) {
        const col = idx % 2, row = Math.floor(idx / 2);
        const hw = Math.floor(W / 2), hh = Math.floor(H / 2);
        const padX = Math.round(hw * 0.025), padY = Math.round(hh * 0.025);
        qx = col * hw + padX;
        qy = row * hh + padY;
        qw = hw - padX * 2;
        qh = hh - padY * 2;
      }
      const cv = document.createElement('canvas');
      cv.width = qw; cv.height = qh;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, qx, qy, qw, qh, 0, 0, qw, qh);
      const im = g.getImageData(0, 0, qw, qh);
      const d = im.data;
      // 背景色 = 四角 + 四邊中點 8 個樣本之中位數（抗雜訊）
      const pts = [[3,3],[qw-4,3],[3,qh-4],[qw-4,qh-4],[qw>>1,3],[qw>>1,qh-4],[3,qh>>1],[qw-4,qh>>1]];
      const rs = [], gs = [], bs = [];
      for (const [x, y] of pts) { const i = (y * qw + x) * 4; rs.push(d[i]); gs.push(d[i+1]); bs.push(d[i+2]); }
      const med = (arr) => arr.slice().sort((a,b)=>a-b)[arr.length>>1];
      const R = med(rs), G = med(gs), B = med(bs);
      const tol2 = tol * tol;
      const isBg = (p) => {
        const i = p * 4;
        const dr = d[i] - R, dg = d[i+1] - G, db = d[i+2] - B;
        return (dr*dr + dg*dg + db*db) <= tol2;
      };
      const removed = new Uint8Array(qw * qh);
      const stack = [];
      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= qw || y >= qh) return;
        const p = y * qw + x;
        if (removed[p] || !isBg(p)) return;
        removed[p] = 1;
        stack.push(p);
      };
      for (let x = 0; x < qw; x++) { push(x, 0); push(x, qh - 1); }
      for (let y = 0; y < qh; y++) { push(0, y); push(qw - 1, y); }
      while (stack.length) {
        const p = stack.pop();
        const px = p % qw, py = (p - px) / qw;
        push(px+1, py); push(px-1, py); push(px, py+1); push(px, py-1);
      }
      // 柔和邊緣羽化 + despill
      let remCount = 0;
      for (let y = 0; y < qh; y++) {
        for (let x = 0; x < qw; x++) {
          const p = y * qw + x;
          const i = p * 4;
          if (removed[p]) { d[i+3] = 0; remCount++; continue; }
          let nRem = 0;
          if (x > 0 && removed[p-1]) nRem++;
          if (x < qw-1 && removed[p+1]) nRem++;
          if (y > 0 && removed[p-qw]) nRem++;
          if (y < qh-1 && removed[p+qw]) nRem++;
          if (nRem > 0) {
            const dr = d[i] - R, dg = d[i+1] - G, db = d[i+2] - B;
            const dist = Math.sqrt(dr*dr + dg*dg + db*db);
            if (dist < tol * 1.45) {
              d[i+3] = Math.round(Math.max(40, Math.min(220, ((dist - tol*0.6) / (tol*0.85)) * 220)));
            }
          }
        }
      }
      g.putImageData(im, 0, 0);
      // 尋找主體 bounding box
      let minX = qw, minY = qh, maxX = 0, maxY = 0;
      for (let y = 0; y < qh; y++) {
        for (let x = 0; x < qw; x++) {
          if (d[(y * qw + x) * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) { outs.push({ id, ok: false, reason: 'empty' }); continue; }
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      const pad = Math.round(outSize * 0.055);
      const scale = Math.min((outSize - pad * 2) / bw, (outSize - pad * 2) / bh);
      const dw = Math.round(bw * scale), dh = Math.round(bh * scale);
      const c2 = document.createElement('canvas');
      c2.width = outSize; c2.height = outSize;
      const g2 = c2.getContext('2d');
      g2.imageSmoothingQuality = 'high';
      g2.drawImage(cv, minX, minY, bw, bh, Math.round((outSize - dw) / 2), Math.round((outSize - dh) / 2), dw, dh);
      outs.push({ id, ok: true, pctRemoved: Math.round((remCount / (qw * qh)) * 100), bg: [R, G, B], url: c2.toDataURL('image/webp', 0.90) });
    }
    return outs;
  }, { b64, mime, items: sh.items, outSize, tol, solo });

  for (const r of resList) {
    if (!r.ok) { console.warn('[cut fail]', sh.kind, r.id, r.reason); continue; }
    const dest = path.join(OUT_DIRS[sh.kind], `${r.id}.webp`);
    fs.writeFileSync(dest, Buffer.from(r.url.split(',')[1], 'base64'));
    cutResults.push({ kind: sh.kind, id: r.id, dest, pctRemoved: r.pctRemoved });
  }
  console.log(`[sheet] ${sh.kind} ${path.basename(src)} -> ${resList.filter((r) => r.ok).map((r) => `${r.id}(${r.pctRemoved}%)`).join(', ')}`);
}

/* 3) 為動物合成場景 Hero 圖 (416x512 JPG) */
if (M.composeHeroes) {
  const animalIds = cutResults.filter((r) => r.kind === 'animal').map((r) => r.id);
  const targetIds = animalIds.length ? animalIds : (M.heroAll ? ANIMALS.map((a) => a.id) : []);
  const sceneCache = {};
  const loadSceneB64 = (loc) => {
    if (sceneCache[loc]) return sceneCache[loc];
    const p = path.join(ROOT, 'assets/img/scenes', `${loc}.jpg`);
    if (!fs.existsSync(p)) return null;
    return (sceneCache[loc] = fs.readFileSync(p).toString('base64'));
  };
  let heroOk = 0;
  for (const id of targetIds) {
    const loc = LOC_BY_ID[id];
    const cutP = path.join(OUT_DIRS.animal, `${id}.webp`);
    const scB64 = loc ? loadSceneB64(loc) : null;
    if (!scB64 || !fs.existsSync(cutP)) continue;
    const cutB64 = fs.readFileSync(cutP).toString('base64');
    const url = await page.evaluate(async ({ scB64, cutB64 }) => {
      const W = 416, H = 512;
      const bg = new Image(); bg.src = 'data:image/jpeg;base64,' + scB64; await bg.decode();
      const fg = new Image(); fg.src = 'data:image/webp;base64,' + cutB64; await fg.decode();
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.save();
      g.filter = 'blur(1.5px) brightness(1.03)';
      const sr = bg.naturalWidth / bg.naturalHeight, dr = W / H;
      let sx = 0, sy = 0, sw = bg.naturalWidth, sh = bg.naturalHeight;
      if (sr > dr) { sw = Math.round(sh * dr); sx = Math.round((bg.naturalWidth - sw) / 2); }
      else { sh = Math.round(sw / dr); sy = Math.round((bg.naturalHeight - sh) / 2); }
      g.drawImage(bg, sx, sy, sw, sh, -6, -6, W + 12, H + 12);
      g.restore();
      // 柔和接地陰影
      const sg = g.createRadialGradient(W / 2, H * 0.80, 12, W / 2, H * 0.80, W * 0.34);
      sg.addColorStop(0, 'rgba(30, 22, 48, 0.30)');
      sg.addColorStop(1, 'rgba(30, 22, 48, 0)');
      g.fillStyle = sg;
      g.beginPath(); g.ellipse(W / 2, H * 0.80, W * 0.32, 22, 0, 0, Math.PI * 2); g.fill();
      // 置中繪製 3D 動物
      const fw = 356, fh = 356;
      g.drawImage(fg, (W - fw) / 2, H * 0.14, fw, fh);
      return cv.toDataURL('image/jpeg', 0.86);
    }, { scB64, cutB64 });
    // 清走舊 _s2/_s3
    if (M.cleanOldHeroSeeds) {
      for (const s of [2, 3]) {
        const old = path.join(OUT_DIRS.hero, `${id}_s${s}.jpg`);
        if (fs.existsSync(old)) fs.unlinkSync(old);
      }
    }
    fs.writeFileSync(path.join(OUT_DIRS.hero, `${id}_s1.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    heroOk++;
  }
  console.log(`[hero] composed ${heroOk} hero cards`);
}

/* 4) 產生 QA 總覽拼圖 (聯絡表) */
if (M.qaDir && M.qaGroups) {
  for (const grp of M.qaGroups) {
    const entries = grp.items.map((it) => {
      const p = path.join(ROOT, it.path);
      if (!fs.existsSync(p)) return { label: it.label, b64: null };
      const ext = p.endsWith('.webp') ? 'webp' : p.endsWith('.png') ? 'png' : 'jpeg';
      return { label: it.label, mime: `image/${ext}`, b64: fs.readFileSync(p).toString('base64') };
    });
    const url = await page.evaluate(async ({ entries, cols, title }) => {
      const cw = 200, ch = 220, rows = Math.ceil(entries.length / cols);
      const cv = document.createElement('canvas');
      cv.width = cols * cw; cv.height = 40 + rows * ch;
      const g = cv.getContext('2d');
      g.fillStyle = '#241a40'; g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.fillText(title, 14, 27);
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i], x = (i % cols) * cw, y = 40 + Math.floor(i / cols) * ch;
        // 棋盤底方便睇去背有冇穿窿
        g.fillStyle = '#f2eef9'; g.fillRect(x + 6, y + 6, cw - 12, cw - 12);
        g.fillStyle = '#dcd5eb';
        for (let cy = 0; cy < 6; cy++) for (let cx = 0; cx < 6; cx++) if ((cx + cy) % 2) g.fillRect(x + 6 + cx * 31.3, y + 6 + cy * 31.3, 31.3, 31.3);
        if (e.b64) {
          const im = new Image(); im.src = `data:${e.mime};base64,${e.b64}`; await im.decode();
          const s = Math.min((cw - 16) / im.naturalWidth, (cw - 16) / im.naturalHeight);
          const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
          g.drawImage(im, x + (cw - dw) / 2, y + (cw - dh) / 2, dw, dh);
        } else {
          g.fillStyle = '#e63946'; g.font = 'bold 14px sans-serif'; g.fillText('MISSING', x + 60, y + 100);
        }
        g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.fillText(e.label, x + 8, y + ch - 8);
      }
      return cv.toDataURL('image/jpeg', 0.85);
    }, { entries, cols: grp.cols || 4, title: grp.name });
    const outP = path.join(M.qaDir, `${grp.name}.jpg`);
    fs.writeFileSync(outP, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`[qa] ${outP}`);
  }
}

await browser.close();
console.log(`[done] scenes=${sceneOk} cutouts=${cutResults.length}`);
