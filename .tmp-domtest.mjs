/* Temporary DOM-shim functional test for src/screens/{learn,album,parent}.js — delete after use. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));

/* ------------------------------------------------------------------ tiny DOM */
const VOID = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);

class ClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...c) { c.forEach((x) => x && this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  contains(c) { return this.set.has(c); }
  toggle(c) { this.set.has(c) ? this.set.delete(c) : this.set.add(c); return this.set.has(c); }
  setFromString(s) { this.set = new Set(String(s || '').split(/\s+/).filter(Boolean)); }
  get value() { return [...this.set].join(' '); }
}

function decodeEnt(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.classList = new ClassList(this);
    this.dataset = {};
    this._attrs = {};
    this._listeners = {};
    this._text = '';
    this.style = { _p: {}, setProperty(k, v) { this._p[k] = v; }, removeProperty(k) { delete this._p[k]; }, getPropertyValue(k) { return this._p[k] || ''; } };
    this.value = '';
    this.files = [];
    this.offsetWidth = 100;
    this.offsetHeight = 40;
  }
  get className() { return this.classList.value; }
  set className(v) { this.classList.setFromString(v); }
  get id() { return this._attrs.id || ''; }
  set id(v) { this._attrs.id = String(v); }
  get src() { return this._attrs.src || ''; }
  set src(v) { this._attrs.src = String(v); }
  setAttribute(k, v) { this._attrs[k] = String(v); if (k === 'class') this.className = v; }
  getAttribute(k) { return this._attrs[k] ?? null; }
  removeAttribute(k) { delete this._attrs[k]; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } }
  addEventListener(evt, fn) { (this._listeners[evt] = this._listeners[evt] || []).push(fn); }
  removeEventListener(evt, fn) { const a = this._listeners[evt] || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
  dispatch(evt, ev = {}) { const a = (this._listeners[evt] || []).slice(); for (const fn of a) fn({ target: this, preventDefault() {}, stopPropagation() {}, ...ev }); }
  click() { this.dispatch('click'); }
  set innerHTML(html) { this.children = []; this._text = ''; parseInto(this, String(html == null ? '' : html)); }
  get innerHTML() { return this._html || ''; }
  get textContent() {
    let out = this._text || '';
    for (const c of this.children) out += c.textContent;
    return out;
  }
  get innerText() { return this.textContent; }
  _walk(out) { out.push(this); for (const c of this.children) c._walk(out); }
  querySelectorAll(sel) {
    const all = []; this._walk(all); all.shift();
    return all.filter((e) => matchSelector(e, sel));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getBoundingClientRect() { return { left: 10, top: 10, width: 80, height: 80, right: 90, bottom: 90 }; }
}

function matchSimple(el, part) {
  // supports tag, .class, [attr], [attr="v"], :not(.x)
  let s = part.trim();
  if (!s) return false;
  const nots = [];
  s = s.replace(/:not\(([^)]*)\)/g, (_, x) => { nots.push(x); return ''; });
  const attrRe = /\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
  const attrs = [];
  s = s.replace(attrRe, (_, k, v) => { attrs.push([k, v]); return ''; });
  const classes = [];
  s = s.replace(/\.([a-zA-Z0-9_-]+)/g, (_, c) => { classes.push(c); return ''; });
  const tag = s.trim();
  if (tag && el.tagName !== tag.toUpperCase()) return false;
  for (const c of classes) if (!el.classList.contains(c)) return false;
  for (const [k, v] of attrs) {
    if (k === 'class') { if (v !== undefined && el.className !== v) return false; continue; }
    const val = k.startsWith('data-') ? el.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase().toUpperCase())] : el._attrs[k];
    if (val === undefined || val === null) return false;
    if (v !== undefined && String(val) !== v) return false;
  }
  for (const n of nots) if (matchSimple(el, n)) return false;
  return true;
}
function matchSelector(el, sel) {
  const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    // descendant parts separated by spaces
    const toks = part.split(/\s+/);
    if (!matchSimple(el, toks[toks.length - 1])) continue;
    let cur = el.parentNode; let i = toks.length - 2;
    while (i >= 0 && cur) {
      if (cur.tagName && matchSimple(cur, toks[i])) i--;
      cur = cur.parentNode;
    }
    if (i < 0) return true;
  }
  return false;
}

function parseInto(root, html) {
  const stack = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  const n = html.length;
  const pushText = (t) => {
    if (!t) return;
    const d = decodeEnt(t);
    if (!d.trim()) return;
    const cur = top();
    if (cur.children.length === 0) cur._text = (cur._text || '') + d;
    else {
      const span = new El('#text'); span._text = d; cur.appendChild(span);
    }
  };
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { pushText(html.slice(i)); break; }
    if (lt > i) pushText(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) { const end = html.indexOf('-->', lt); i = end < 0 ? n : end + 3; continue; }
    const gt = html.indexOf('>', lt);
    if (gt < 0) break;
    let raw = html.slice(lt + 1, gt).trim();
    i = gt + 1;
    if (!raw || raw === '/') continue;
    if (raw[0] === '/') {
      const name = raw.slice(1).trim().toUpperCase();
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tagName === name) { stack.length = k; break; }
      }
      continue;
    }
    const selfClose = raw.endsWith('/');
    if (selfClose) raw = raw.slice(0, -1).trim();
    const sp = raw.search(/\s/);
    const tag = (sp < 0 ? raw : raw.slice(0, sp)).toLowerCase();
    const attrStr = sp < 0 ? '' : raw.slice(sp + 1);
    const el = new El(tag);
    const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let m;
    while ((m = attrRe.exec(attrStr))) {
      const k = m[1]; const v = decodeEnt(m[2] ?? m[3] ?? m[4] ?? '');
      el.setAttribute(k, v);
      if (k.startsWith('data-')) el.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
    }
    top().appendChild(el);
    if (!VOID.has(tag) && !selfClose) stack.push(el);
  }
}

/* ------------------------------------------------------------------ window globals */
const docRoot = new El('body');
const $stage = new El('main'); $stage.id = 'stage'; docRoot.appendChild($stage);
const $modal = new El('div'); $modal.id = 'modal-root'; docRoot.appendChild($modal);
const $toast = new El('div'); $toast.id = 'toast-root'; docRoot.appendChild($toast);
const $sleep = new El('div'); $sleep.id = 'sleep-root'; docRoot.appendChild($sleep);

const storage = new Map();
const ctx = {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  Promise, Math, Date, JSON, Set, Map, Array, Object, RegExp, Uint8Array, Number, String, Boolean,
  Blob: class Blob { constructor(parts, opts) { this.size = (parts || []).reduce((a, p) => a + (p.length || 0), 0); this.type = opts?.type || ''; } },
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
  navigator: { mediaDevices: undefined },
  localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
  document: {
    querySelector: (s) => docRoot.querySelector(s),
    querySelectorAll: (s) => docRoot.querySelectorAll(s),
    getElementById: (id) => [docRoot, ...docRoot.querySelectorAll('*')].find((e) => e.id === id) || null,
    createElement: (t) => new El(t),
    addEventListener() {}, removeEventListener() {}, body: docRoot,
  },
  innerWidth: 390, innerHeight: 844,
  speechSynthesis: undefined,
};
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);

for (const f of ['assets/js/zhs-map.js', 'assets/js/data-animals.js', 'assets/js/animals-beach.js', 'assets/js/animals-sea.js', 'assets/js/animals-underwater.js', 'assets/js/animals-river.js', 'assets/js/animals-forest.js', 'assets/js/animals-grass.js', 'assets/js/animals-desert.js', 'assets/js/animals-snow.js', 'assets/js/animals-dino.js', 'assets/js/animals-farm.js', 'assets/js/data-vocab.js', 'assets/js/data-diet.js', 'assets/js/ai-index.js', 'assets/js/artwork.js', 'assets/js/audio-manifest.js', 'assets/js/family-db.js', 'src/core/compat.js']) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); } catch (e) { console.log('LOAD FAIL', f, e.message); }
}
// stub audio kit (real AudioKit needs fetch/AudioContext)
const sfxCalls = [];
ctx.AudioKit = {
  manifest: {}, ready: true,
  play: async (k, o) => { sfxCalls.push([k, o && o.fallbackText]); },
  say: async (t, o) => { sfxCalls.push(['say:' + t, o && o.lang]); },
  stop() {}, onFirstGesture() {}, init() {},
  ...Object.fromEntries(['tap', 'tick', 'correct', 'wrong', 'star', 'fanfare', 'whistle', 'bubblePop', 'firework', 'whoosh', 'levelUp'].map((n) => [n, () => sfxCalls.push(['sfx:' + n])])),
};
ctx.FamilyDB.getCachedCards = ctx.FamilyDB.getCachedCards; // exists
ctx.LucianSleep = { show: () => { ctx.__sleepShown = true; } };

/* ------------------------------------------------------------------ module loader (raw ESM import via node) */
const { pathToFileURL } = await import('node:url');
// evaluate module source in this realm: imports resolve via a tiny transform
async function loadScreen(file) {
  let src = fs.readFileSync(path.join(ROOT, 'src/screens', file), 'utf8');
  src = src.replace(/import \* as (\w+) from '([^']+)';/g, (_, name, spec) => `const ${name} = __mods['${spec}'];`);
  src = src.replace(/export function (\w+)/g, 'function $1 __export_$1 $1');
  const exported = {};
  src = src.replace(/function (\w+) __export_(\w+) (\w+)/g, 'function $1');
  src += `\nglobalThis.__exports = { ${[...src.matchAll(/export function (\w+)/g)].map((m) => m[1]).join(', ')} };\n`;
  // simpler: strip export keyword and collect names
  let code = fs.readFileSync(path.join(ROOT, 'src/screens', file), 'utf8');
  const names = [...code.matchAll(/export function (\w+)/g)].map((m) => m[1]);
  code = code.replace(/import \* as (\w+) from '([^']+)';/g, (_, name, spec) => `const ${name} = __mods['${spec}'];`);
  code = code.replace(/export function /g, 'function ');
  code += `\n;globalThis.__out = { ${names.join(', ')} };`;
  return code;
}
// build real modules
const mods = {};
// store
const storeSrc = fs.readFileSync(path.join(ROOT, 'src/core/store.js'), 'utf8')
  .replace(/const C = window\.Core;/, 'const C = window.Core;')
  .replace(/export function (\w+)/g, 'function $1') +
  `\n;globalThis.__out = { ${[...fs.readFileSync(path.join(ROOT, 'src/core/store.js'), 'utf8').matchAll(/export function (\w+)/g)].map((m) => m[1]).join(', ')} };`;
const storeNs = {};
const storeSandbox = { window: ctx, console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, Number, Array, Object, JSON, Set, Promise, __out: null };
storeSandbox.globalThis = storeSandbox;
vm.createContext(storeSandbox);
vm.runInContext(storeSrc, storeSandbox, { filename: 'store.js' });
Object.assign(storeNs, storeSandbox.__out);
mods['../core/store.js'] = storeNs;

// data
const dataRaw = fs.readFileSync(path.join(ROOT, 'src/core/data.js'), 'utf8');
const dataNames = [...dataRaw.matchAll(/export function (\w+)|export const (\w+)/g)].map((m) => m[1] || m[2]);
let dataSrc = dataRaw.replace(/const C = window\.Core;/, 'const C = window.Core;').replace(/export function /g, 'function ').replace(/export const /g, 'const ');
dataSrc += `\n;globalThis.__out = { ${dataNames.join(', ')} };`;
const dataSandbox = { window: ctx, console, setTimeout, clearTimeout, Date, Math, Number, Array, Object, JSON, Set, Map, Promise, document: ctx.document, __out: null };
dataSandbox.globalThis = dataSandbox;
vm.createContext(dataSandbox);
vm.runInContext(dataSrc, dataSandbox, { filename: 'data.js' });
mods['../core/data.js'] = dataSandbox.__out;

// router
const routerRaw = fs.readFileSync(path.join(ROOT, 'src/core/router.js'), 'utf8');
const routerNames = [...routerRaw.matchAll(/export function (\w+)/g)].map((m) => m[1]);
let routerSrc = routerRaw.replace(/export function /g, 'function ');
routerSrc += `\n;globalThis.__out = { ${routerNames.join(', ')} };`;
const routerSandbox = { window: ctx, console, setTimeout, clearTimeout, document: ctx.document, __out: null };
routerSandbox.globalThis = routerSandbox;
vm.createContext(routerSandbox);
vm.runInContext(routerSrc, routerSandbox, { filename: 'router.js' });
const routerMod = { __out: routerSandbox.__out };
mods['../core/router.js'] = routerMod.__out;
// register screens so router embeds them
const screenEl = new El('section'); screenEl.className = 'screen';
$stage.appendChild(screenEl);

const learnMod = await loadAndRun('learn.js');
const albumMod = await loadAndRun('album.js');
const parentMod = await loadAndRun('parent.js');
async function loadAndRun(file) {
  const code = await loadScreen(file);
  const sandbox = { window: ctx, console, setTimeout, clearTimeout, requestAnimationFrame: () => 0, document: ctx.document, __mods: mods };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: file });
  return sandbox.__out;
}

routerMod.__out.register('learn', learnMod);
routerMod.__out.register('album', albumMod);
routerMod.__out.register('parent', parentMod);
routerMod.__out.register('home', { mount: (el) => { el.innerHTML = '<div class="home"></div>'; return () => {}; } });
routerMod.__out.register('feed', { mount: (el, p) => { ctx.__feedParams = p; el.innerHTML = '<div class="feed"></div>'; return () => {}; } });
routerMod.__out.register('island', { mount: (el, p) => { ctx.__islandParams = p; el.innerHTML = '<div class="island"></div>'; return () => {}; } });

/* ------------------------------------------------------------------ test runner */
const fails = [];
const ok = (c, m) => { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) fails.push(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = routerMod.__out;
const store = mods['../core/store.js'];
const data = mods['../core/data.js'];
const stage = () => $stage.querySelector('.screen') || screenEl;
const scr = () => $stage.querySelector('.screen');
const freshScreen = (name, params) => {
  $stage.children = [];
  $modal.children = [];
  $toast.children = [];
  const el = new El('section'); el.className = 'screen sc-' + name; $stage.appendChild(el);
  const cleanup = ({ learn: learnMod, album: albumMod, parent: parentMod })[name].mount(el, params || {});
  return { el, cleanup };
};

/* ---------------- LEARN hub ---------------- */
console.log('\n== learn hub ==');
let sc = freshScreen('learn');
let el = sc.el;
ok(el.querySelectorAll('.mode-card').length === 9, '9 mode cards rendered');
ok(el.querySelector('.pill-title').textContent.includes('學習小遊戲'), 'hub title');
ok(el.querySelectorAll('.topic-chip').length === 16, 'topic chips = 16');
ok(el.querySelectorAll('.topic-chip.on').length > 0, 'topic chips active');
// toggle a topic off & on
const chip0 = el.querySelector('.topic-chip[data-topic="fruit"]');
chip0.click();
ok(!(ctx.Core.state.settings.topics || []).includes('fruit'), 'topic toggled off -> settings updated');
ok(el.querySelector('.topic-chip[data-topic="fruit"]').classList.contains('on') === false, 'chip visually off');
el.querySelector('.topic-chip[data-topic="fruit"]').click();
ok(ctx.Core.state.settings.topics.includes('fruit'), 'topic toggled back on');
// family chip present? simulate
ctx.Core.state.settings.familyTopicEnabled = true;
await ctx.FamilyDB.put({ id: 'fam-test1', zh: '婆婆', en: 'Grandma', photoDataUrl: '', audioBlob: null });
sc.cleanup();
sc = freshScreen('learn');
el = sc.el;
const chipFam = el.querySelector('.topic-chip[data-family="1"]');
ok(!!chipFam, 'family chip present when family cards exist');
ok(!!chipFam && chipFam.textContent.includes('屋企專屬'), 'family chip label 屋企專屬');
await ctx.FamilyDB.remove('fam-test1');
sc.cleanup();
ok(el.children.length === 0, 'cleanup clears el');

/* ---------------- Modes A / B / C / D ---------------- */
const solveQuiz = async (el) => {
  for (let r = 0; r < 6; r++) {
    if (el.querySelector('[data-act="again"]') || el.querySelector('[data-act="hub"]')) return true;
    const cards = el.querySelectorAll('.opt-card');
    if (!cards.length) { await sleep(150); continue; }
    let solved = false;
    for (let i = 0; i < cards.length && !solved; i++) {
      const c = el.querySelectorAll('.opt-card')[i];
      if (c.classList.contains('hint')) { c.click(); solved = true; break; }
      c.click();
      await sleep(30);
      solved = !!el.querySelector('.opt-card.correct');
      if (!solved) await sleep(520);
    }
    if (!solved) return false;
    await sleep(980);
  }
  return !!(el.querySelector('[data-act="again"]'));
};

for (const mode of ['A', 'B', 'C', 'D', 'E']) {
  console.log('\n== learn mode ' + mode + ' ==');
  ctx.Core.state.settings.speakLang = 'yue';
  ctx.Core.state.settings.textLang = 'zh';
  ctx.Core.state.progress.coins = 0;
  ctx.Core.state.progress.fruits = 0;
  sc = freshScreen('learn', { mode });
  el = sc.el;
  ok(el.querySelectorAll('.prog-dot').length === 5, mode + ' prog dots x5');
  ok(el.querySelectorAll('.opt-card').length >= 2, mode + ' >=2 options: ' + el.querySelectorAll('.opt-card').length);
  if (mode === 'E') ok(el.querySelectorAll('.opt-card .art-frame img').length >= 2, 'E animal cutouts in .art-frame');
  if (mode === 'A') ok(!!el.querySelector('.prompt-card .art-frame'), mode + ' prompt art-frame');
  if (mode === 'D') ok(!!el.querySelector('.prompt-card .word-big'), mode + ' prompt word-big');
  if (mode === 'B' || mode === 'C') ok(!!el.querySelector('.prompt-card [data-act="replay"]'), mode + ' replay button');
  // pinyin leak check
  ok(!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(el.innerText || el.textContent), mode + ' no pinyin leak in yue');
  // wrong click -> wobble + hint, no "✗"
  const firstOpts = el.querySelectorAll('.opt-card');
  if (firstOpts.length >= 2) {
    const wrongIdx = firstOpts.findIndex((c) => false);
    let tried = false;
    for (let i = 0; i < firstOpts.length; i++) {
      const c = el.querySelectorAll('.opt-card')[i];
      c.click();
      await sleep(30);
      if (el.querySelector('.opt-card.correct')) { ok(true, mode + ' found correct'); tried = true; break; }
      const wok = el.querySelector('.opt-card.wobble') && el.querySelector('.opt-card.hint');
      ok(!!wok, mode + ' wrong -> wobble + hint');
      ok(!/✗|❌/.test(el.textContent), mode + ' no red X');
      const right = el.querySelector('.opt-card.hint');
      await sleep(500);
      right.click();
      ok(!!el.querySelector('.opt-card.correct'), mode + ' right -> .correct');
      tried = true;
      break;
    }
    ok(tried, mode + ' interaction done');
    await sleep(1000);
  }
  const done = await solveQuiz(el);
  ok(done, mode + ' finished 5 rounds');
  ok(ctx.Core.state.progress.coins === 10, mode + ' coins +10 (got ' + ctx.Core.state.progress.coins + ')');
  ok(ctx.Core.state.progress.fruits === 1, mode + ' fruit +1 (got ' + ctx.Core.state.progress.fruits + ')');
  ok(el.querySelector('[data-act="again"]') && el.querySelector('[data-act="hub"]'), mode + ' finish buttons');
  ok(/🍎 \+1/.test(el.textContent) && /🪙 \+10/.test(el.textContent), mode + ' finish card rewards text');
  // play again
  el.querySelector('[data-act="hub"]').click();
  ok(el.querySelectorAll('.mode-card').length === 9, mode + ' hub after finish');
  sc.cleanup();
}

/* ---------------- Mode F ---------------- */
console.log('\n== learn mode F ==');
sc = freshScreen('learn', { mode: 'F' });
el = sc.el;
ok(!!el.querySelector('.train-track .train-row'), 'F train track/row');
ok(!!el.querySelector('.train-car.loco') && el.querySelector('.train-car.loco').textContent.includes('🚂'), 'F loco');
ok([...el.querySelectorAll('.train-car')].some((c) => c.textContent.trim() === '一'), 'F 一 car');
ok(!!el.querySelector('.train-car.slot') && el.querySelector('.train-car.slot').textContent === '?', 'F slot ?');
ok(!!el.querySelector('.train-rail'), 'F rail');
ok(el.querySelectorAll('.opt-card').length === 3, 'F 3 options');
const fMode = ctx.Core.state.settings.speakLang;
ok(fMode === 'yue', 'F yue mode');
let fSolves = 0;
for (let round = 0; round < 5; round++) {
  if (el.querySelector('[data-act="again"]')) break;
  const cards = el.querySelectorAll('.opt-card');
  let solved = false;
  for (let i = 0; i < cards.length && !solved; i++) {
    const c = el.querySelectorAll('.opt-card')[i];
    c.click();
    await sleep(40);
    if (el.querySelector('.train-car.slot.filled')) { solved = true; break; }
    ok(!!el.querySelector('.opt-card.hint'), 'F wrong -> hint');
    await sleep(460);
  }
  if (!solved) break;
  fSolves++;
  const filledMw = el.querySelector('.train-car.slot').textContent;
  ok(!['輛'].includes(filledMw), 'F yue mw is not Mandarin 輛 (' + filledMw + ')');
  await sleep(300);
  const depart = el.querySelector('.train-row').classList.contains('depart');
  ok(depart, 'F depart class applied');
  ok(sfxCalls.some((c) => c[0] === 'sfx:whistle'), 'F whistle sfx fired');
  await sleep(1000);
}
ok(fSolves === 5, 'F solved 5 rounds (got ' + fSolves + ')');
ok(!!el.querySelector('[data-act="again"]'), 'F finish card');
ok(ctx.Core.state.progress.modeFCorrect >= 5, 'F modeFCorrect incremented by 5: ' + ctx.Core.state.progress.modeFCorrect);
ok(ctx.Core.state.progress.coins === 10 && ctx.Core.state.progress.fruits === 1, 'F rewards coins=' + ctx.Core.state.progress.coins + ' fruits=' + ctx.Core.state.progress.fruits);
sc.cleanup();

/* ---------------- Mode G ---------------- */
console.log('\n== learn mode G ==');
sc = freshScreen('learn', { mode: 'G' });
el = sc.el;
ok(el.querySelectorAll('.bubble-btn').length === 4, 'G 4 bubbles');
ok(el.querySelectorAll('.bubble-btn .bub-art').length === 4 && el.querySelectorAll('.bubble-btn .bub-lbl').length === 4, 'G bub-art & bub-lbl');
ok(!!el.querySelector('[data-act="replay"]') && el.querySelector('[data-act="replay"]').textContent.includes('🔊 再聽一次'), 'G replay btn');
let gSolves = 0;
for (let round = 0; round < 5; round++) {
  if (el.querySelector('[data-act="again"]')) break;
  const promptTxt = (el.querySelector('.prompt-card .word-big')?.textContent || '').replace(/戳中「|」嘅泡泡！/g, '');
  const btns = el.querySelectorAll('.bubble-btn');
  const target = btns.find((b) => (b.querySelector('.bub-lbl')?.textContent || '').trim() === promptTxt.trim());
  if (!target) { ok(false, 'G target bubble found for ' + promptTxt); break; }
  target.click();
  ok(target.classList.contains('pop'), 'G target pops');
  gSolves++;
  await sleep(900);
}
ok(gSolves === 5, 'G 5 rounds (got ' + gSolves + ')');
ok(!!el.querySelector('[data-act="again"]'), 'G finish');
sc.cleanup();

/* ---------------- Mode H ---------------- */
console.log('\n== learn mode H ==');
ctx.Core.state.progress.coins = 0; ctx.Core.state.progress.fruits = 0;
sc = freshScreen('learn', { mode: 'H' });
el = sc.el;
const solveMemory = async (el) => {
  let guard = 0;
  while (guard < 400) {
    guard++;
    if (el.querySelector('[data-act="again"]')) return true;
    const grid = el.querySelector('.mem-grid');
    if (!grid) { await sleep(100); continue; }
    const c = grid.className;
    if (!seenGrids.includes(c)) seenGrids.push(c);
    const unmatched = grid.querySelectorAll('.mem-card').filter((c) => !c.classList.contains('matched'));
    if (!unmatched.length) { await sleep(600); continue; }
    // pair by text of mem-back
    let pair = null;
    for (let i = 0; i < unmatched.length && !pair; i++) {
      for (let j = i + 1; j < unmatched.length; j++) {
        if (unmatched[i].querySelector('.mem-back').textContent === unmatched[j].querySelector('.mem-back').textContent) { pair = [unmatched[i], unmatched[j]]; break; }
      }
    }
    if (!pair) return false;
    pair[0].click(); await sleep(20); pair[1].click();
    await sleep(560);
  }
  return !!el.querySelector('[data-act="again"]');
};
ok(el.querySelector('.mem-grid').classList.contains('cols-2') && el.querySelectorAll('.mem-card').length === 4, 'H round 1: 2 pairs cols-2');
ok(!!el.querySelector('.mem-card .mem-inner .mem-front') && !!el.querySelector('.mem-card .mem-inner .mem-back'), 'H mem-inner structure');
const hRoundCls = () => el.querySelector('.mem-grid')?.className || '';
ok(/mem-grid cols-2/.test(hRoundCls()), 'H round1 grid cols-2');
// track grids across rounds
const seenGrids = [hRoundCls()];
// mismatch test: flip two non-matching
const mcards = el.querySelectorAll('.mem-card');
let mi = -1, mj = -1;
for (let i = 0; i < mcards.length && mi < 0; i++) for (let j = i + 1; j < mcards.length; j++) if (mcards[i].querySelector('.mem-back').textContent !== mcards[j].querySelector('.mem-back').textContent) { mi = i; mj = j; break; }
mcards[mi].click(); await sleep(20); mcards[mj].click();
ok(!!el.querySelector('.mem-card.wobble'), 'H mismatch wobbles');
await sleep(800);
ok(el.querySelectorAll('.mem-card.flipped').length === 0 && el.querySelectorAll('.mem-card.matched').length === 0, 'H mismatch flips back after 750ms');
ok(await solveMemory(el), 'H all rounds completed');
ok(seenGrids.length === 3 && seenGrids[0] === 'mem-grid cols-2' && seenGrids[1] === 'mem-grid cols-3' && seenGrids[2] === 'mem-grid cols-3', 'H rounds = 2 pairs / 3 pairs / 3 pairs: ' + JSON.stringify(seenGrids));
ok(sfxCalls.filter((c) => c[0] === 'sfx:correct').length >= 8, 'H correct sfx fired for matches');
ok(!!el.querySelector('[data-act="again"]'), 'H finish card (reward +1 fruit +12 coins)');
ok(ctx.Core.state.progress.fruits === 1 && ctx.Core.state.progress.coins === 12, 'H rewards fruit=' + ctx.Core.state.progress.fruits + ' coins=' + ctx.Core.state.progress.coins);
sc.cleanup();

/* ---------------- Mode I ---------------- */
console.log('\n== learn mode I ==');
ctx.Core.state.progress.coins = 0; ctx.Core.state.progress.fruits = 0;
sc = freshScreen('learn', { mode: 'I' });
el = sc.el;
ok(!!el.querySelector('.balloon-stage > .balloon-orb'), 'I balloon orb');
ok(!!el.querySelector('.air-track > .air-fill') && !!el.querySelector('.air-pct'), 'I air track/fill/pct');
ok(el.querySelector('.air-pct').textContent === '0%', 'I pct starts 0%');
ok(!!el.querySelector('.prompt-card .art-frame') && !!el.querySelector('.prompt-card [data-act="replay"]'), 'I prompt art + replay');
const blowBtn = el.querySelector('.candy-btn.sky');
ok(blowBtn && blowBtn.textContent.trim() === '💨 幫手吹！', 'I blow button');
const bscale = () => el.querySelector('.balloon-orb').style.getPropertyValue('--bscale');
ok(Math.abs(parseFloat(bscale()) - 0.65) < 0.001, 'I initial --bscale 0.65: ' + bscale());
blowBtn.click();
ok(el.querySelector('.air-pct').textContent === '33%', 'I 33% after 1 tap: ' + el.querySelector('.air-pct').textContent);
const s1 = parseFloat(bscale());
ok(s1 > 0.65 && s1 < 1.0, 'I --bscale grows 1st: ' + s1);
el.querySelector('.candy-btn.sky').click();
ok(el.querySelector('.air-pct').textContent === '67%', 'I 67% after 2 taps: ' + el.querySelector('.air-pct').textContent);
const s2 = parseFloat(bscale());
ok(s2 > s1, 'I --bscale grows 2nd: ' + s2);
el.querySelector('.candy-btn.sky').click();
ok(el.querySelector('.air-pct').textContent === '100%', 'I 100% after 3 taps');
const s3 = parseFloat(bscale());
ok(s3 > s2 && s3 <= 1.45, 'I --bscale grows 3rd: ' + s3);
ok(sfxCalls.some((c) => c[0] === 'sfx:firework'), 'I firework sfx at 100%');
ok(el.querySelector('.balloon-orb').classList.contains('pop'), 'I orb .pop at 100%');
await sleep(1000);
ok(el.querySelectorAll('.prog-dot.done').length >= 1, 'I advanced');
let iRounds = 1;
for (let r = 0; r < 4; r++) {
  if (el.querySelector('[data-act="again"]')) break;
  for (let t = 0; t < 3; t++) { const b = el.querySelector('.candy-btn.sky'); if (b) b.click(); await sleep(30); }
  iRounds++;
  await sleep(1000);
}
ok(!!el.querySelector('[data-act="again"]'), 'I finish after 5 rounds (rounds=' + iRounds + ')');
ok(ctx.Core.state.progress.fruits === 1 && ctx.Core.state.progress.coins === 10, 'I rewards');
sc.cleanup();

/* ---------------- Album ---------------- */
console.log('\n== album ==');
ctx.Core.state.settings.speakLang = 'yue';
ctx.Core.state.settings.textLang = 'zh';
ctx.Core.state.progress.collected = { crab: { stars: 3, times: 2, bondXp: 4, facts: 0 } };
sc = freshScreen('album');
el = sc.el;
ok(!!el.querySelector('.pill-title') && el.querySelector('.pill-title').textContent.includes('動物圖鑑'), 'album title');
ok(el.querySelector('[data-role="count"]').textContent.trim() === '1/161', 'album count 1/161: ' + el.querySelector('[data-role="count"]').textContent);
ok(el.querySelectorAll('.album-tabs').length === 2, 'album 2 tab rows');
ok(el.querySelectorAll('.album-tabs')[0].querySelectorAll('.al-tab').length === 11, 'album row1 = all + 10 biomes');
ok(el.querySelectorAll('.album-tabs')[1].querySelectorAll('.al-tab').length === 5, 'album row2 = 5 filter chips');
ok(el.querySelectorAll('.album-tabs')[0].querySelectorAll('.al-tab')[1].textContent.includes('沙灘') && el.querySelectorAll('.album-tabs')[0].querySelectorAll('.al-tab')[1].textContent.includes('🏖️'), 'biome tab has emoji + zh');
ok(el.querySelectorAll('.al-card').length === 161, 'album 161 cards');
ok(el.querySelectorAll('.al-card.locked').length === 160, 'album 160 locked');
const colCard = el.querySelector('.al-card[data-id="crab"]');
ok(!colCard.classList.contains('locked'), 'crab unlocked');
ok(!!colCard.querySelector('.al-lv') && colCard.querySelector('.al-lv').textContent === 'Lv.2', 'crab Lv badge Lv.2: ' + colCard.querySelector('.al-lv')?.textContent);
ok(!!colCard.querySelector('img') && colCard.getAttribute('style').includes('--rc'), 'crab img + --rc');
const lockCard = el.querySelector('.al-card.locked');
ok(lockCard.querySelector('.al-name').textContent === '？？？' && !!lockCard.querySelector('.al-lock'), 'locked card shows ？？？ + 🔒');
// reopen detail after filter changes
el.querySelector('.album-tabs')[1].querySelector('[data-filter="collected"]').click();
ok(el.querySelectorAll('.al-card').length === 1, 'filter collected -> 1 card');
el.querySelector('.album-tabs')[1].querySelector('[data-filter="all"]').click();
el.querySelector('.album-tabs')[0].querySelector('[data-loc="beach"]').click();
ok(el.querySelectorAll('.al-card').length === Data_BeachCount(), 'biome beach filter count');
// legend + rare + sort
el.querySelector('.album-tabs')[0].querySelector('[data-loc="all"]').click();
el.querySelector('.album-tabs')[1].querySelector('[data-filter="legend"]').click();
ok(el.querySelectorAll('.al-card').length === ctx.ANIMAL_DATA.filter((a) => a.rarity === 4).length, 'filter legend count');
el.querySelector('.album-tabs')[1].querySelector('[data-filter="rare"]').click();
ok(el.querySelectorAll('.al-card').length === ctx.ANIMAL_DATA.filter((a) => a.rarity === 3).length, 'filter rare count');
el.querySelector('.album-tabs')[1].querySelector('[data-filter="sort"]').click();
ok(el.querySelectorAll('.al-card')[0].dataset.id === 'crab', 'sort collected first -> crab first');
el.querySelector('.album-tabs')[1].querySelector('[data-filter="all"]').click();
ok(el.querySelectorAll('.al-card').length === 161, 'back to all 161');
function Data_BeachCount() { return ctx.ANIMAL_DATA.filter((a) => a.loc === 'beach').length; }
// detail modal
el.querySelector('.al-card[data-id="crab"]').click();
await sleep(20);
const modalCard = $modal.querySelector('.modal-card');
ok(!!modalCard && !!modalCard.querySelector('.al-detail .ad-hero img'), 'detail modal opened with hero');
ok(modalCard.querySelectorAll('.ad-voices .candy-btn').length === 3, '3 voice buttons');
ok(modalCard.querySelectorAll('.ad-actions .candy-btn').length === 3, '3 action buttons');
ok(modalCard.querySelector('.ad-name').textContent.trim() === '蟹', 'ad-name 蟹');
ok(modalCard.querySelector('.ad-en').textContent.trim() === 'Crab', 'ad-en Crab');
ok(!!modalCard.querySelector('.ad-fact'), 'ad-fact');
sfxCalls.length = 0;
modalCard.querySelector('.ad-fact').click();
modalCard.querySelector('[data-voice="yue"]').click();
modalCard.querySelector('[data-voice="man"]').click();
modalCard.querySelector('[data-voice="en"]').click();
await sleep(20);
ok(sfxCalls.some((c) => String(c[0]).startsWith('f/crab/')), 'fact spoken via speakFact');
ok(sfxCalls.filter((c) => String(c[0]).startsWith('a/crab/')).length === 3, '3 voices spoken via speakAnimal');
modalCard.querySelector('[data-act="feed"]').click();
await sleep(20);
ok(ctx.__feedParams && ctx.__feedParams.animalId === 'crab' && ctx.__feedParams.locId === 'beach', 'feed action params: ' + JSON.stringify(ctx.__feedParams));
// reopen -> island
sc = freshScreen('album');
el = sc.el;
el.querySelector('.al-card[data-id="crab"]').click();
await sleep(20);
$modal.querySelector('.modal-card [data-act="island"]').click();
await sleep(20);
ok(ctx.__islandParams && ctx.__islandParams.tab === 'beach', 'island action params: ' + JSON.stringify(ctx.__islandParams));
sc.cleanup();

/* ---------------- Parent ---------------- */
console.log('\n== parent ==');
ctx.Core.state.settings = ctx.Core.DEFAULTS.settings ? JSON.parse(JSON.stringify(ctx.Core.DEFAULTS.settings)) : ctx.Core.state.settings;
ctx.Core.resetAll();
ctx.Core.state.progress.collected = { crab: { stars: 3, times: 2, bondXp: 4 } };
ctx.Core.state.progress.feedings = 7;
ctx.Core.state.progress.quizzes = 10;
ctx.Core.state.progress.correct = 8;
ctx.Core.state.progress.mistakes = { 'fruit/0': 3, 'animal/1': 1, 'family/fam-x': 2 };
sc = freshScreen('parent');
el = sc.el;
ok(el.querySelector('.pill-title').textContent.includes('家長專區'), 'parent title');
ok(el.querySelectorAll('.par-tab').length === 3, 'parent 3 tabs');
ok(!!el.querySelector('.par-input'), 'settings tab first (has inputs? no)');
// settings
el.querySelector('.seg-btn[data-group="speakLang"][data-v="man"]').click();
ok(ctx.Core.state.settings.speakLang === 'man', 'speakLang -> man');
el.querySelector('.seg-btn[data-group="textLang"][data-v="zhs"]').click();
ok(ctx.Core.state.settings.textLang === 'zhs', 'textLang -> zhs');
el.querySelector('[data-toggle="music"]').click();
ok(ctx.Core.state.settings.music === false, 'music toggle');
el.querySelector('[data-toggle="celebrationDance"]').click();
ok(ctx.Core.state.settings.celebrationDance === false, 'celebrationDance toggle');
el.querySelector('.seg-btn[data-group="sleep"][data-v="20"]').click();
ok(Number(ctx.Core.state.settings.sleepTimerMin) === 20, 'sleep 20');
el.querySelector('[data-act="try-sleep"]').click();
ok(ctx.__sleepShown === true, 'LucianSleep.show called');
ok(!!el.querySelector('a[href="字卡.html"]') && el.querySelector('a[href="字卡.html"]').getAttribute('target') === '_blank', 'print cards link');
el.querySelector('[data-act="reset"]').click();
await sleep(20);
ok(!!$modal.querySelector('.gate-box'), 'reset confirm dialog');
$modal.querySelector('[data-act="no"]').click();
ok(ctx.Core.state.progress.quizzes === 10, 'cancel keeps progress');
el.querySelector('[data-act="reset"]').click();
await sleep(20);
$modal.querySelector('[data-act="yes"]').click();
ok(ctx.Core.state.progress.quizzes === 0 && Object.keys(ctx.Core.state.progress.collected).length === 0, 'reset clears progress');
// report
el.querySelector('.par-tab[data-tab="report"]').click();
ok(el.querySelectorAll('.stat-box').length === 4, 'report 4 stat boxes');
ok(el.querySelector('.stat-box .sb-v').textContent === '0/161', 'report collected 0/161: ' + el.querySelector('.stat-box .sb-v').textContent);
// set stats again for report contents
ctx.Core.state.settings.textLang = 'zh'; ctx.Core.state.settings.speakLang = 'yue';
ctx.Core.state.progress.collected = { crab: {} };
ctx.Core.state.progress.feedings = 7; ctx.Core.state.progress.quizzes = 10; ctx.Core.state.progress.correct = 8;
ctx.Core.state.progress.mistakes = { 'fruit/0': 3, 'animal/1': 1, 'family/fam-x': 2 };
const today = ctx.Core.todayKey();
ctx.Core.state.progress.stats.days[today] = { quiz: 5, correct: 4, feed: 2 };
el.querySelector('.par-tab[data-tab="report"]').click();
ok(el.querySelector('.stat-box .sb-v').textContent === '1/161', 'report 1/161');
const sb = el.querySelectorAll('.stat-box .sb-v').map((x) => x.textContent);
ok(sb[1] === '7' && sb[2] === '10' && sb[3] === '80%', 'report stats values: ' + sb.join(','));
const repTxt = el.textContent;
ok(repTxt.includes('屋企字卡'), 'report includes family mistake label');
ok([...el.querySelectorAll('.fam-item .fam-meta')].length === 3, 'report top tricky words (3)');
ok(el.querySelectorAll('.fam-item .fam-meta')[0].textContent.trim() === mods['../core/data.js'].formatWord({ ...ctx.VOCAB.fruit.items[0], topicId: 'fruit', index: 0 }).main, 'report top mistake is fruit/0');
ok(repTxt.includes('近 7 日活動'), '7-day summary present');
// family
el.querySelector('.par-tab[data-tab="family"]').click();
ok(!!el.querySelector('[data-toggle="familyTopicEnabled"]'), 'family toggle present');
ok(!!el.querySelector('[data-field="zh"]') && !!el.querySelector('[data-field="en"]') && !!el.querySelector('[data-field="photo"]'), 'family form fields');
el.querySelector('[data-toggle="familyTopicEnabled"]').click();
ok(ctx.Core.state.settings.familyTopicEnabled === false, 'familyTopicEnabled toggled off');
el.querySelector('[data-toggle="familyTopicEnabled"]').click();
ok(ctx.Core.state.settings.familyTopicEnabled === true, 'familyTopicEnabled toggled on');
// save card
el.querySelector('[data-field="zh"]').value = '婆婆';
el.querySelector('[data-field="en"]').value = 'Grandma';
el.querySelector('[data-act="save-card"]').click();
await sleep(120);
ok(ctx.FamilyDB.getCachedCards().some((c) => c.zh === '婆婆'), 'family card saved via FamilyDB');
ok((el.querySelector('.fam-list')?.textContent || '').includes('婆婆'), 'family list renders card');
ok(!!el.querySelector('.fam-item [data-act="play-audio"]') && !!el.querySelector('.fam-item [data-act="delete"]'), 'family item play/delete buttons');
el.querySelector('.fam-item [data-act="play-audio"]').click();
await sleep(20);
ok(sfxCalls.some((c) => String(c[0]).startsWith('fam/')), 'family play audio via AudioKit fam/<id>');
el.querySelector('.fam-item [data-act="delete"]').click();
await sleep(120);
ok(ctx.FamilyDB.getCachedCards().length === 0, 'family card deleted');
sc.cleanup();
ok(el.children.length === 0, 'parent cleanup clears el');

console.log('\n=== FAILS:', fails.length);
fails.forEach((f) => console.log('  - ' + f));
process.exit(fails.length ? 1 : 0);
