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


ctx.Core.state.settings.familyTopicEnabled = true;
await ctx.FamilyDB.put({ id: 'fam-test1', zh: '婆婆', en: 'Grandma', photoDataUrl: '', audioBlob: null });
const topics = data.getVocabTopics();
console.log('topics ids:', topics.map(t=>t.id).join(','));
console.log('family topic:', JSON.stringify(topics.find(t=>t.id==='family'))?.slice(0,200));
const sc = freshScreen('learn');
const chips = sc.el.querySelectorAll('.topic-chip');
console.log('chip count', chips.length);
console.log('chips with family data', chips.filter(c=>c.dataset.family === '1').length, chips.slice(-2).map(c=>c.getAttribute('data-family')+'|'+c.getAttribute('data-topic')));
process.exit(0);
