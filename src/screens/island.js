/* =========================================================================
 *  src/screens/island.js — 我的動物島（《Lucian 的魔法世界》v4.0）
 *    · 分頁：⭐ 精選最愛 + 10 個生態（收集數量）
 *    · 地形感知擺位：island.jpg 左下角係池塘，水系統動物只會喺池塘游
 *    · 最多同時顯示 10 隻（🔄 換一批）
 *    · 點動物：絕技動畫 + 講名 + 愛心彩紙
 *    · 6 款互動玩具（泡泡／火車／燈串／滑梯／噴泉／野餐）
 *    · 🛍️ 玩具店 + 🍳 魔法料理機（modal）
 *
 *  · 只用 src/styles/app.css 既有 class，唔會注入任何式樣標籤
 *  · mount() 回傳 cleanup()，清走所有 timer、interval、window listener
 * ========================================================================= */
import * as Data from '../core/data.js';
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';

const C = window.Core;

const ROAM_MS = 3400;
const FX_HEART_COUNT = 6;
const STUNT_MS = 760;

/* 池塘區域（'fav' 分頁嘅 island.jpg：左下角係池塘，x < 38, y > 64） */
const POND = { xMin: 0, xMax: 38, yMin: 64, yMax: 96 };
const POND_ROAM = { xMin: 11, xMax: 33, yMin: 70, yMax: 88 };
const LAND_ROAM = { xMin: 14, xMax: 88, yMin: 36, yMax: 86 };
const BIOME_ROAM = { xMin: 13, xMax: 87, yMin: 34, yMax: 88 };

const AQUATIC_LOCS = ['sea', 'underwater', 'river'];

function maxVisible() {
  return window.innerWidth < 520 ? 7 : 9;
}

function maxPondAquatic() {
  return window.innerWidth < 520 ? 2 : 3;
}

const esc = (s) => C.escapeHtml(s == null ? '' : String(s));
const zh = (s) => C.zh(s == null ? '' : String(s));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function pointInPond(x, y, padX = 4, padY = 3) {
  return x >= POND.xMin - padX && x <= POND.xMax + padX && y >= POND.yMin - padY && y <= POND.yMax + padY;
}

/* 兩點之間嘅線段有冇掂到池塘（百分比座標） */
function segmentHitsPond(x1, y1, x2, y2) {
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (pointInPond(x, y, 4, 3)) return true;
  }
  return false;
}

function ellipticalDist(ax, ay, bx, by, minDx, minDy) {
  return Math.hypot((ax - bx) / minDx, (ay - by) / minDy);
}

/* 在合法區域內挑選與現有動物／玩具保持足夠距離嘅位置 */
function pickSeparatedPos(zone, existingPoints, isFav) {
  const r = zone.roam;
  const minDx = zone.aquatic ? 14 : (window.innerWidth < 520 ? 21 : 17);
  const minDy = zone.aquatic ? 10 : 15;
  let best = null;
  let bestScore = -1;

  for (let i = 0; i < 60; i++) {
    const cx = rand(r.xMin, r.xMax);
    const cy = rand(r.yMin, r.yMax);
    if (!zone.aquatic && isFav && pointInPond(cx, cy, 4, 3)) continue;
    let minRatio = Infinity;
    for (const pt of existingPoints) {
      const rx = pt.isToy ? 12 : minDx;
      const ry = pt.isToy ? 9 : minDy;
      const ratio = ellipticalDist(cx, cy, pt.x, pt.y, rx, ry);
      if (ratio < minRatio) minRatio = ratio;
    }
    if (minRatio >= 1.0) {
      return { x: clamp(cx, r.xMin, r.xMax), y: clamp(cy, r.yMin, r.yMax) };
    }
    if (minRatio > bestScore) {
      bestScore = minRatio;
      best = { x: clamp(cx, r.xMin, r.xMax), y: clamp(cy, r.yMin, r.yMax) };
    }
  }
  return best || { x: clamp((r.xMin + r.xMax) / 2, r.xMin, r.xMax), y: clamp((r.yMin + r.yMax) / 2, r.yMin, r.yMax) };
}

function tokenFor(diet, id) {
  const raw = diet && diet.acc ? diet.acc : '';
  if (raw === 'crown' || raw === 'shades' || raw === 'bow') return raw;
  const all = ['bow', 'shades', 'crown'];
  let h = 0;
  for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return all[h % all.length];
}

const ACC_EMOJI = { crown: '👑', shades: '🕶️', bow: '🎀' };

function safeCloseModal() {
  try { Router.closeModal(); } catch (e) { /* no-op */ }
}

/* ====================================================================== */
export function mount(el, params = {}) {
  const st = {
    tab: params.tab || 'fav',
    page: 0,
    lights: false,
    timers: new Set(),
    intervals: new Set(),
    animals: [],      // { a, el, body, zone, x, y, bornAt, busyUntil }
    toys: [],         // { t, el }
    done: false,
  };

  /* ---------- 頂欄 + 分頁 + 世界 + 底欄 ---------- */
  el.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-circle-btn" id="island-back" aria-label="${esc(Data.ui('返回', '返回', 'Back'))}">‹</button>
      </div>
      <div class="topbar-center">
        <span class="pill-title">🏝️ ${esc(Data.ui('我的動物島', '我的動物島', 'Animal Island'))}</span>
      </div>
      <div class="topbar-right">
        <span class="stat-pill gold" id="island-coins">🪙 0</span>
      </div>
    </header>
    <div class="island-tabs" id="island-tabs"></div>
    <div class="island-world" id="island-world">
      <div class="island-fx-layer" id="island-fx-layer"></div>
    </div>
    <div class="island-bar">
      <button type="button" class="candy-btn primary" id="btn-toy-shop">🛍️ ${esc(Data.ui('魔法商店', '魔法商店', 'Toy Shop'))}</button>
      <button type="button" class="candy-btn pink" id="btn-kitchen">🧪 ${esc(Data.ui('魔藥廚房', '魔藥廚房', 'Magic Pot'))}</button>
      <button type="button" class="candy-btn sky" id="btn-shuffle">🔄 ${esc(Data.ui('換一批', '換一批', 'Shuffle'))}</button>
    </div>`;

  const tabsEl = el.querySelector('#island-tabs');
  const worldEl = el.querySelector('#island-world');
  const fxEl = el.querySelector('#island-fx-layer');
  const coinsEl = el.querySelector('#island-coins');
  const backBtn = el.querySelector('#island-back');
  const shopBtn = el.querySelector('#btn-toy-shop');
  const kitchenBtn = el.querySelector('#btn-kitchen');
  const shuffleBtn = el.querySelector('#btn-shuffle');

  /* ---------- 小工具 ---------- */
  function later(fn, ms) {
    const t = setTimeout(() => {
      st.timers.delete(t);
      if (st.done) return;
      try { fn(); } catch (e) { console.warn('[island]', e); }
    }, ms);
    st.timers.add(t);
    return t;
  }

  function every(fn, ms) {
    const t = setInterval(() => {
      if (st.done) return;
      try { fn(); } catch (e) { console.warn('[island]', e); }
    }, ms);
    st.intervals.add(t);
    return t;
  }

  function clearTimers() {
    st.timers.forEach((t) => clearTimeout(t));
    st.timers.clear();
    st.intervals.forEach((t) => clearInterval(t));
    st.intervals.clear();
  }

  const prog = () => {
    const p = Store.getState().progress || {};
    if (!p.collected || typeof p.collected !== 'object') p.collected = {};
    if (!p.islandPlaced || typeof p.islandPlaced !== 'object') p.islandPlaced = {};
    if (!Array.isArray(p.islandToys)) p.islandToys = [];
    return p;
  };

  const refreshCoins = () => {
    if (coinsEl) coinsEl.textContent = `🪙 ${num(prog().coins, 0)}`;
  };

  const animalDisplay = (a) => Data.animalDisplayName(a);
  const bondOf = (a) => {
    const rec = prog().collected[a.id] || {};
    try { return Store.calcBond(rec); } catch (e) { return { lv: 1, title: '新朋友', xp: 0, pct: 0 }; }
  };
  const dietOf = (a) => {
    try { return Data.getDiet(a.id) || {}; } catch (e) { return {}; }
  };

  /* ---------- 背景（全螢幕：fav = island.jpg，其餘 = 生態場景） ---------- */
  function applyBackground() {
    const url = st.tab === 'fav' ? 'assets/img/scenes/island.jpg' : Data.sceneUrl(st.tab);
    el.style.backgroundImage = `url("${url}")`;
    el.style.backgroundColor = '#9be0ff';
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center bottom';
    el.style.backgroundRepeat = 'no-repeat';
  }

  /* ---------- 分頁 ---------- */
  function countFor(locId) {
    const all = Data.getAnimals();
    const col = prog().collected;
    if (!locId || locId === 'fav') return all.filter((a) => col[a.id]).length;
    return all.filter((a) => a.loc === locId && col[a.id]).length;
  }

  function renderTabs() {
    if (!tabsEl) return;
    const locs = Data.getLocations();
    const rows = [{ id: 'fav', label: Data.ui('精選最愛', '精選最愛', 'Favorites'), emoji: '⭐' }, ...locs.map((l) => ({
      id: l.id, label: Data.locName(l), emoji: l.emoji || '🌟',
    }))];
    tabsEl.innerHTML = rows.map((r) => {
      const on = st.tab === r.id;
      const n = countFor(r.id);
      return `<button type="button" class="it-btn${on ? ' on' : ''}" data-tab="${esc(r.id)}" aria-pressed="${on}">
        <span aria-hidden="true">${esc(r.emoji)}</span>
        <span>${esc(r.label)}</span>
        <span>${n}</span>
      </button>`;
    }).join('');
    tabsEl.querySelectorAll('.it-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-tab');
        if (!id || id === st.tab) return;
        Data.sfx('tap');
        switchTab(id);
      });
    });
    const active = tabsEl.querySelector('.it-btn.on');
    if (active && active.scrollIntoView) {
      try { active.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) { /* no-op */ }
    }
  }

  function switchTab(id) {
    st.tab = id;
    st.page = 0;
    applyBackground();
    renderTabs();
    renderWorld();
  }

  /* ---------- 名單（最多 10 隻，換一批就轉下一個 pool） ---------- */
  function poolForTab() {
    const col = prog().collected;
    const all = Data.getAnimals().filter((a) => col[a.id]);
    if (st.tab === 'fav') return all;
    return all.filter((a) => a.loc === st.tab);
  }

  function rosterForTab() {
    const pool = poolForTab();
    if (!pool.length) return [];
    const vis = maxVisible();
    const pages = Math.max(1, Math.ceil(pool.length / vis));
    if (st.page >= pages) st.page = 0;
    const start = st.page * vis;
    let slice = pool.slice(start, start + vis);

    if (st.tab === 'fav') {
      const aqCap = maxPondAquatic();
      const aqList = slice.filter((a) => AQUATIC_LOCS.includes(a.loc));
      if (aqList.length > aqCap) {
        const landPicked = slice.filter((a) => !AQUATIC_LOCS.includes(a.loc));
        const usedIds = new Set([...landPicked.map((a) => a.id), ...aqList.slice(0, aqCap).map((a) => a.id)]);
        const extraLand = pool.filter((a) => !AQUATIC_LOCS.includes(a.loc) && !usedIds.has(a.id));
        const balanced = [...landPicked, ...aqList.slice(0, aqCap)];
        for (const cand of extraLand) {
          if (balanced.length >= vis) break;
          balanced.push(cand);
        }
        slice = balanced;
      }
    }
    return slice;
  }

  /* ---------- 地形分區 ---------- */
  function zoneFor(a) {
    if (st.tab === 'fav') {
      const aquatic = AQUATIC_LOCS.includes(a.loc);
      return {
        aquatic,
        roam: aquatic ? POND_ROAM : LAND_ROAM,
      };
    }
    return { aquatic: false, roam: BIOME_ROAM };
  }

  /* ---------- 世界：空狀態 / 動物 / 玩具 ---------- */
  function clearAnimals() {
    st.animals.forEach((rec) => {
      if (rec.walkTimer) { clearTimeout(rec.walkTimer); st.timers.delete(rec.walkTimer); }
    });
    st.animals = [];
  }

  function clearToys() {
    st.toys.forEach((rec) => { if (rec.el) rec.el.remove(); });
    st.toys = [];
  }

  function renderWorld() {
    clearAnimals();
    clearToys();
    // 清走世界層入面嘅動物／玩具／空狀態，保留 fx layer
    Array.from(worldEl.children).forEach((c) => {
      if (c !== fxEl) c.remove();
    });
    fxEl.innerHTML = '';

    if (!poolForTab().length) {
      renderEmpty();
      return;
    }
    renderAnimals();
    renderToys();
    renderLightsBar();
    startRoaming();
  }

  function renderEmpty() {
    const card = document.createElement('div');
    card.className = 'island-empty-card';
    card.innerHTML = `
      <div style="font-size:52px;line-height:1" aria-hidden="true">🏝️</div>
      <div style="font-size:17px;font-weight:900">${esc(Data.ui('仲未有動物住喺呢度呀～', '還沒有小動物住在這裡喔～', 'No animals live here yet~'))}</div>
      <button type="button" class="candy-btn primary" id="btn-find-animals">🔍 ${esc(Data.ui('去尋找動物', '去尋找動物', 'Find Animals'))}</button>`;
    worldEl.appendChild(card);
    const go = card.querySelector('#btn-find-animals');
    if (go) {
      go.addEventListener('click', () => {
        Data.sfx('tap');
        const locs = Data.getLocations();
        const locId = st.tab === 'fav' ? ((locs[0] && locs[0].id) || 'beach') : st.tab;
        Router.go('explore', { locId });
      });
    }
  }

  function renderAnimals() {
    const roster = rosterForTab();
    const placedPoints = [];
    const placed = prog().islandPlaced || {};
    Data.getIslandToys().forEach((t) => {
      if (!placed[t.id]) return;
      const pos = placed[t.id];
      placedPoints.push({ x: clamp(num(pos.x, 50), 8, 92), y: clamp(num(pos.y, 60), 26, 82), isToy: true });
    });

    roster.forEach((a) => {
      const zone = zoneFor(a);
      const bond = bondOf(a);
      const diet = dietOf(a);
      const lv = clamp(num(bond.lv, 1), 1, 3);
      const acc = lv >= 2 ? ACC_EMOJI[tokenFor(diet, a.id)] : '';
      const pos = pickSeparatedPos(zone, placedPoints, st.tab === 'fav');
      const ex = pos.x;
      const ey = pos.y;
      placedPoints.push({ x: ex, y: ey, isToy: false });

      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'isl-animal';
      node.setAttribute('data-id', a.id);
      node.setAttribute('aria-label', animalDisplay(a));
      node.style.left = `${ex.toFixed(2)}%`;
      node.style.top = `${ey.toFixed(2)}%`;
      node.style.zIndex = String(12 + Math.round(ey));
      node.innerHTML = `
        <span class="isl-shadow" aria-hidden="true"></span>
        <span class="isl-body">
          <img src="${esc(Data.animalCutoutUrl(a.id))}" alt="${esc(animalDisplay(a))}" draggable="false" />
          ${acc ? `<span class="isl-acc" aria-hidden="true">${acc}</span>` : ''}
        </span>
        <span class="isl-lv">Lv${lv}</span>`;

      const body = node.querySelector('.isl-body');
      const rec = { a, el: node, body, zone, x: ex, y: ey, bornAt: Date.now(), busyUntil: 0 };
      node.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onAnimalTap(rec);
      });
      worldEl.appendChild(node);
      st.animals.push(rec);
    });
  }

  /* ---------- 漫遊：每 3.4 秒喺各自嘅合法區域郁一下（避開池塘同其他動物） ---------- */
  function startRoaming() {
    const tick = () => {
      if (st.done) return;
      const now = Date.now();
      st.animals.forEach((rec) => {
        if (!rec.el || !rec.el.isConnected) return;
        if (now < rec.busyUntil) return;
        if (now - rec.bornAt < 1500) return;
        const r = rec.zone.roam;
        const minDx = rec.zone.aquatic ? 14 : (window.innerWidth < 520 ? 20 : 16);
        const minDy = rec.zone.aquatic ? 10 : 14;
        let nx = 0;
        let ny = 0;
        let ok = false;
        for (let tries = 0; tries < 14; tries++) {
          nx = clamp(rec.x + rand(-16, 16), r.xMin, r.xMax);
          ny = clamp(rec.y + rand(-9, 9), r.yMin, r.yMax);
          if (!rec.zone.aquatic && st.tab === 'fav' && (pointInPond(nx, ny, 4, 3) || segmentHitsPond(rec.x, rec.y, nx, ny))) continue;
          if (dist(rec.x, rec.y, nx, ny) < 3.0) continue;
          const hitsOther = st.animals.some((other) => (
            other !== rec && other.el && other.el.isConnected
            && ellipticalDist(nx, ny, other.x, other.y, minDx, minDy) < 0.92
          ));
          if (hitsOther) continue;
          ok = true;
          break;
        }
        if (!ok) return;
        rec.x = nx;
        rec.y = ny;
        rec.el.style.left = `${nx.toFixed(2)}%`;
        rec.el.style.top = `${ny.toFixed(2)}%`;
        rec.el.style.zIndex = String(12 + Math.round(ny));
      });
    };
    every(tick, ROAM_MS);
  }

  /* ---------- 點動物：絕技 + 講名 + 愛心 ---------- */
  function onAnimalTap(rec) {
    if (st.done) return;
    const now = Date.now();
    if (now < rec.busyUntil) return;
    rec.busyUntil = now + STUNT_MS + 250;

    Data.sfx('pop');
    try { Data.speakAnimal(rec.a.id); } catch (e) { /* no-op */ }

    const diet = dietOf(rec.a);
    let stunt = pickOne(['hop', 'spin', 'flip']);
    if (diet && diet.stunt === 'flip') stunt = 'flip';
    else if (diet && diet.stunt === 'spin') stunt = 'spin';

    const body = rec.body;
    if (body) {
      body.classList.remove('hop', 'spin', 'flip');
      void body.offsetWidth;
      body.classList.add(stunt);
      later(() => {
        if (body) body.classList.remove(stunt);
        rec.busyUntil = 0;
      }, STUNT_MS);
    }

    // 愛心 + 小彩紙（唔擋手，純觀感）
    const pieces = FX_HEART_COUNT;
    for (let i = 0; i < pieces; i++) {
      const h = document.createElement('span');
      h.textContent = pickOne(['💖', '💕', '✨', '💗', '🌟', '🌈']);
      h.setAttribute('aria-hidden', 'true');
      h.style.position = 'absolute';
      h.style.left = `${rec.x}%`;
      h.style.top = `${rec.y}%`;
      h.style.fontSize = `${randInt(16, 26)}px`;
      h.style.pointerEvents = 'none';
      h.style.transform = 'translate(-50%, -50%)';
      h.style.transition = 'transform 0.95s ease-out, opacity 0.95s ease-out';
      h.style.opacity = '1';
      fxEl.appendChild(h);
      requestAnimationFrame(() => {
        h.style.transform = `translate(calc(-50% + ${randInt(-44, 44)}px), calc(-50% + ${randInt(-96, -42)}px)) scale(1.2) rotate(${randInt(-40, 40)}deg)`;
        h.style.opacity = '0';
      });
      later(() => h.remove(), 1020);
    }

    const cheer = Data.isEn()
      ? pickOne(['is so happy!', 'is dancing!', '❤️'])
      : pickOne(['好開心！', '跳舞啦！', '❤️']);
    Router.toast(`${animalDisplay(rec.a)} ${cheer}`, 1200);
  }

  /* ======================================================================
   *  玩具
   * ====================================================================== */
  function renderToys() {
    clearToys();
    const placed = prog().islandPlaced || {};
    Data.getIslandToys().forEach((t) => {
      if (!placed[t.id]) return;
      const pos = placed[t.id];
      const x = clamp(num(pos.x, 50), 8, 92);
      const y = clamp(num(pos.y, 60), 26, 82);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'isl-toy';
      btn.setAttribute('data-toy', t.id);
      btn.setAttribute('aria-label', Data.toyName(t));
      btn.style.left = `${x}%`;
      btn.style.top = `${y}%`;
      btn.innerHTML = `<img src="${esc(Data.toyUrl(t.id))}" alt="${esc(Data.toyName(t))}" draggable="false" />`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerToy(t.id);
      });
      worldEl.appendChild(btn);
      st.toys.push({ t, el: btn });
    });
  }

  function shakeToy(id) {
    const rec = st.toys.find((x) => x.t.id === id);
    if (!rec || !rec.el) return;
    rec.el.classList.remove('playing');
    void rec.el.offsetWidth;
    rec.el.classList.add('playing');
    later(() => { if (rec.el) rec.el.classList.remove('playing'); }, 1300);
  }

  function hopNearby(cxPct, cyPct, radiusPct) {
    st.animals.forEach((rec) => {
      if (!rec.body || !rec.body.isConnected) return;
      if (dist(rec.x, rec.y, cxPct, cyPct) > radiusPct) return;
      if (Date.now() < rec.busyUntil) return;
      rec.busyUntil = Date.now() + STUNT_MS + 150;
      rec.body.classList.remove('hop', 'spin', 'flip');
      void rec.body.offsetWidth;
      rec.body.classList.add('hop');
      later(() => { if (rec.body) rec.body.classList.remove('hop'); rec.busyUntil = 0; }, STUNT_MS);
    });
  }

  function hopAll() {
    st.animals.forEach((rec, i) => {
      later(() => {
        if (!rec.body || !rec.body.isConnected) return;
        rec.body.classList.remove('hop');
        void rec.body.offsetWidth;
        rec.body.classList.add('hop');
        later(() => { if (rec.body) rec.body.classList.remove('hop'); }, STUNT_MS);
      }, i * 70);
    });
  }

  function toyPos(id) {
    const p = prog().islandPlaced[id];
    if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
      return { x: num(p.x, 50), y: num(p.y, 60) };
    }
    const def = Data.getIslandToys().find((t) => t.id === id);
    return def && def.defaultPos ? { x: def.defaultPos.x, y: def.defaultPos.y } : { x: 50, y: 60 };
  }

  function triggerToy(id) {
    if (st.done) return;
    shakeToy(id);
    switch (id) {
      case 'bubbles': toyBubbles(); break;
      case 'train': toyTrain(); break;
      case 'lights': toyLights(); break;
      case 'slide': toySlide(); break;
      case 'fountain': toyFountain(); break;
      case 'picnic': toyPicnic(); break;
      default: Data.sfx('pop');
    }
  }

  /* 泡泡：14 個可戳破嘅泡泡 */
  function toyBubbles() {
    Data.sfx('pop');
    later(() => Data.sfx('star'), 140);
    for (let i = 0; i < 14; i++) {
      const b = document.createElement('div');
      b.className = 'fx-bubble';
      b.style.left = `${clamp(rand(6, 86), 4, 88).toFixed(2)}%`;
      b.style.bottom = `${clamp(rand(4, 22), 2, 26).toFixed(2)}%`;
      b.style.animationDelay = `${(i * 0.09).toFixed(2)}s`;
      b.style.pointerEvents = 'auto';
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (b.classList.contains('popped')) return;
        b.classList.add('popped');
        Data.sfx('bubblePop');
        b.style.pointerEvents = 'none';
        b.style.transition = 'transform 0.22s ease-out, opacity 0.22s ease-out';
        b.style.transform = 'scale(1.5)';
        b.style.opacity = '0';
        later(() => b.remove(), 280);
      });
      fxEl.appendChild(b);
    }
    later(() => {
      if (!fxEl) return;
      fxEl.querySelectorAll('.fx-bubble').forEach((b) => {
        if (!b.classList.contains('popped')) b.remove();
      });
    }, 5200);
  }

  /* 小火車：🚂🚃🚃 橫過島 */
  function toyTrain() {
    Data.sfx('whistle');
    const tr = document.createElement('div');
    tr.className = 'fx-train-run';
    tr.setAttribute('aria-hidden', 'true');
    tr.textContent = '🚂🚃🚃';
    tr.style.bottom = `${randInt(14, 26)}%`;
    fxEl.appendChild(tr);
    later(() => { if (tr.isConnected) tr.remove(); }, 4200);
    later(() => hopAll(), 900);
  }

  /* 星星燈串：開／關 */
  function renderLightsBar() {
    const existing = fxEl.querySelector('.fx-lights-bar');
    const placed = !!(prog().islandPlaced || {}).lights;
    if (st.lights && placed) {
      if (!existing) {
        const bar = document.createElement('div');
        bar.className = 'fx-lights-bar';
        bar.setAttribute('aria-hidden', 'true');
        bar.textContent = '✨💡⭐🌟✨💡⭐🌟';
        fxEl.appendChild(bar);
      }
    } else if (existing) {
      existing.remove();
    }
  }

  function toyLights() {
    st.lights = !st.lights;
    renderLightsBar();
    if (st.lights) {
      Data.sfx('star');
      later(() => Data.sfx('fanfare'), 240);
      Router.toast(Data.ui('星星燈串亮起嚟啦 ✨', '星星燈串亮起來啦 ✨', 'Starry lights are on! ✨'), 1500);
    } else {
      Data.sfx('pop');
      Router.toast(Data.ui('熄咗星星燈串～', '關掉星星燈串～', 'Starry lights turned off~'), 1400);
    }
  }

  /* 滑梯：彩虹 + 全部動物跳 */
  function toySlide() {
    Data.sfx('star');
    later(() => Data.sfx('fanfare'), 300);
    const pos = toyPos('slide');
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.textContent = pickOne(['🌈', '✨', '🌟', '⭐']);
      s.setAttribute('aria-hidden', 'true');
      s.style.position = 'absolute';
      s.style.left = `${clamp(pos.x + rand(-12, 12), 4, 96)}%`;
      s.style.top = `${clamp(pos.y - rand(4, 22), 8, 92)}%`;
      s.style.fontSize = `${randInt(16, 26)}px`;
      s.style.pointerEvents = 'none';
      s.style.transition = 'transform 1s ease-out, opacity 1s ease-out';
      fxEl.appendChild(s);
      requestAnimationFrame(() => {
        s.style.transform = `translate(${randInt(-30, 30)}px, ${randInt(-50, -10)}px)`;
        s.style.opacity = '0';
      });
      later(() => s.remove(), 1050);
    }
    hopNearby(pos.x, pos.y, 60);
    hopAll();
  }

  /* 噴泉：彩虹水花 + 附近動物彈 */
  function toyFountain() {
    Data.sfx('whistle');
    const pos = toyPos('fountain');
    let wave = 0;
    const doWave = () => {
      if (st.done || wave >= 3) return;
      wave++;
      for (let i = 0; i < 12; i++) {
        const d = document.createElement('span');
        d.textContent = i % 3 === 0 ? '🌈' : (i % 2 ? '💦' : '💧');
        d.setAttribute('aria-hidden', 'true');
        d.style.position = 'absolute';
        d.style.left = `${pos.x}%`;
        d.style.top = `${pos.y}%`;
        d.style.fontSize = `${randInt(14, 24)}px`;
        d.style.pointerEvents = 'none';
        d.style.transition = 'transform 1.2s ease-out, opacity 1.2s ease-out';
        fxEl.appendChild(d);
        const ang = -Math.PI / 2 + (i - 5.5) * 0.2;
        requestAnimationFrame(() => {
          d.style.transform = `translate(${(Math.cos(ang) * (70 + Math.random() * 50)).toFixed(0)}px, ${(Math.sin(ang) * 90 - 30).toFixed(0)}px)`;
          d.style.opacity = '0';
        });
        later(() => d.remove(), 1300);
      }
      hopNearby(pos.x, pos.y, 48);
      if (wave === 1) Data.sfx('star');
      later(doWave, 620);
    };
    doWave();
  }

  /* 野餐：零食彈出 + 附近動物跳 */
  function toyPicnic() {
    Data.sfx('pop');
    later(() => Data.sfx('correct'), 220);
    const pos = toyPos('picnic');
    const snacks = ['🍓', '🥪', '🍰', '🍇', '🧁', '🍎', '🍌', '🍯'];
    snacks.forEach((s, i) => {
      const d = document.createElement('span');
      d.textContent = s;
      d.setAttribute('aria-hidden', 'true');
      d.style.position = 'absolute';
      d.style.left = `${pos.x}%`;
      d.style.top = `${pos.y}%`;
      d.style.fontSize = `${randInt(18, 26)}px`;
      d.style.pointerEvents = 'none';
      d.style.transition = 'transform 1.1s ease-out, opacity 1.1s ease-out';
      const ang = (Math.PI * 2 * i) / snacks.length;
      fxEl.appendChild(d);
      requestAnimationFrame(() => {
        d.style.transform = `translate(${(Math.cos(ang) * 60).toFixed(0)}px, ${(Math.sin(ang) * 44 - 10).toFixed(0)}px)`;
        d.style.opacity = '0';
      });
      later(() => d.remove(), 1200);
    });
    hopNearby(pos.x, pos.y, 52);
    // 最多 3 隻動物行近野餐墊（水系統動物照留喺池塘）
    const near = st.animals.slice()
      .sort((x, y) => dist(x.x, x.y, pos.x, pos.y) - dist(y.x, y.y, pos.x, pos.y))
      .slice(0, 3);
    near.forEach((rec, i) => {
      if (!rec.el || !rec.el.isConnected || rec.zone.aquatic) return;
      const r = rec.zone.roam;
      const ang = (Math.PI * 2 * i) / Math.max(1, near.length) + 0.5;
      const nx = clamp(pos.x + Math.cos(ang) * 18, r.xMin, r.xMax);
      const ny = clamp(pos.y + Math.sin(ang) * 11, r.yMin, r.yMax);
      if (st.tab === 'fav' && (pointInPond(nx, ny, 4, 3) || segmentHitsPond(rec.x, rec.y, nx, ny))) return;
      const hitsOther = st.animals.some((other) => (
        other !== rec && other.el && other.el.isConnected && dist(nx, ny, other.x, other.y) < 14
      ));
      if (hitsOther) return;
      rec.x = nx;
      rec.y = ny;
      rec.el.style.left = `${nx.toFixed(2)}%`;
      rec.el.style.top = `${ny.toFixed(2)}%`;
      rec.el.style.zIndex = String(12 + Math.round(ny));
    });
  }

  /* ======================================================================
   *  玩具店 modal
   * ====================================================================== */
  function openShop() {
    if (st.done) return;
    Data.sfx('tap');
    Router.openModal((card, close) => {
      const render = () => {
        const p = prog();
        const owned = p.islandToys;
        card.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
            <span class="pill-title">🛍️ ${esc(Data.ui('動物島玩具店', '動物島玩具店', 'Island Toy Shop'))}</span>
            <span class="stat-pill gold">🪙 ${num(p.coins, 0)}</span>
            <button type="button" class="icon-circle-btn" data-shop-close aria-label="${esc(Data.ui('閂', '關', 'Close'))}">✕</button>
          </div>
          <div class="shop-grid">
            ${Data.getIslandToys().map((t) => {
              const has = owned.includes(t.id);
              const placed = !!p.islandPlaced[t.id];
              const can = num(p.coins, 0) >= num(t.cost, 0);
              const btnHtml = has
                ? `<button type="button" class="candy-btn ${placed ? 'soft' : 'mint'}" data-toy-toggle="${esc(t.id)}">${esc(placed ? Data.ui('收起', '收起', 'Hide') : Data.ui('擺出', '擺出', 'Place'))}</button>`
                : `<button type="button" class="candy-btn primary" data-toy-buy="${esc(t.id)}" ${can ? '' : 'disabled'}>🪙 ${num(t.cost, 0)}</button>`;
              return `
                <div class="shop-card">
                  <img src="${esc(Data.toyUrl(t.id))}" alt="${esc(Data.toyName(t))}" draggable="false" />
                  <div class="sc-name">${esc(Data.toyName(t))}</div>
                  <div class="sc-desc">${esc(Data.toyDesc(t))}</div>
                  ${btnHtml}
                </div>`;
            }).join('')}
          </div>`;
        card.querySelectorAll('[data-shop-close]').forEach((b) => b.addEventListener('click', close));
        card.querySelectorAll('[data-toy-buy]').forEach((b) => {
          b.addEventListener('click', () => buyToy(b.getAttribute('data-toy-buy')));
        });
        card.querySelectorAll('[data-toy-toggle]').forEach((b) => {
          b.addEventListener('click', () => toggleToy(b.getAttribute('data-toy-toggle')));
        });
      };

      const buyToy = (id) => {
        const t = Data.getIslandToys().find((x) => x.id === id);
        if (!t) return;
        const p = prog();
        if (p.islandToys.includes(id)) return;
        const ok = Store.buyToy(id, num(t.cost, 0), t.defaultPos || { x: 50, y: 60 });
        if (!ok) {
          Data.sfx('wrong');
          Router.toast(Data.ui('金幣唔夠呀～去餵多啲動物同拍手跳舞賺金幣啦！🪙', '金幣不夠喔～去餵更多動物賺金幣吧！🪙', 'Not enough coins! Feed animals & play games to earn more! 🪙'), 2000);
          return;
        }
        Data.sfx('coin');
        later(() => Data.sfx('fanfare'), 180);
        refreshCoins();
        renderToys();
        Router.toast(Data.ui(`買到啦！${Data.toyName(t)} 🎉`, `買到啦！${Data.toyName(t)} 🎉`, `Bought ${Data.toyName(t)}! 🎉`), 1600);
        render();
      };

      const toggleToy = (id) => {
        const t = Data.getIslandToys().find((x) => x.id === id);
        if (!t) return;
        const placed = Store.togglePlaceToy(id, t.defaultPos || { x: 50, y: 60 });
        Data.sfx(placed ? 'pop' : 'tap');
        refreshCoins();
        renderToys();
        renderLightsBar();
        render();
      };

      render();
      return () => {};
    }, { className: 'shop-modal' });
  }

  /* ======================================================================
   *  魔法料理機 modal
   * ====================================================================== */
  function openKitchen() {
    if (st.done) return;
    Data.sfx('tap');
    Router.openModal((card, close) => {
      const ings = Data.getKitchenIngredients();
      const picked = new Set();
      let cooking = false;

      const render = (result) => {
        const nameOf = (it) => Data.ui(it.yue || it.zh || '', it.zh || it.yue || '', it.en || it.zh || '');
        const potEmoji = result
          ? `${result.emoji || '🌈'} ${nameOf(result)}`
          : (picked.size
            ? Array.from(picked).map((id) => {
              const it = ings.find((x) => x.id === id);
              return it ? it.emoji : '';
            }).join(' ')
            : '🥣');
        card.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
            <span class="pill-title">🧪 ${esc(Data.ui('魔法料理鍋', '魔法料理鍋', 'Magic Pot'))}</span>
            <button type="button" class="icon-circle-btn" data-kitchen-close aria-label="${esc(Data.ui('閂', '關', 'Close'))}">✕</button>
          </div>
          <div class="kit-pot" id="kit-pot" aria-live="polite">${esc(potEmoji)}</div>
          <p style="margin:0 0 6px;text-align:center;font-size:13px;font-weight:800;color:var(--ink-soft)">${esc(Data.ui('揀 2 樣食材一齊攪拌！', '選 2 種食材一起攪拌！', 'Pick 2 ingredients to mix!'))}</p>
          <div class="kitchen-grid">
            ${ings.map((it) => `
              <button type="button" class="kit-ing${picked.has(it.id) ? ' sel' : ''}" data-ing="${esc(it.id)}">
                <span class="ki-em" aria-hidden="true">${esc(it.emoji)}</span>
                <span>${esc(nameOf(it))}</span>
              </button>`).join('')}
          </div>
          <div class="choice-row">
            <button type="button" class="candy-btn pink" id="btn-cook" ${picked.size === 2 && !cooking ? '' : 'disabled'}>
              ${esc(cooking ? Data.ui('攪拌中…', '攪拌中…', 'Mixing…') : Data.ui('攪拌合成！', '攪拌合成！', 'Mix & Cook!'))}
            </button>
          </div>`;

        card.querySelectorAll('[data-kitchen-close]').forEach((b) => b.addEventListener('click', close));
        card.querySelectorAll('.kit-ing').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (cooking) return;
            const id = btn.getAttribute('data-ing');
            if (picked.has(id)) picked.delete(id);
            else {
              if (picked.size >= 2) picked.delete(picked.values().next().value);
              picked.add(id);
            }
            Data.sfx('tap');
            render(null);
          });
        });
        const cookBtn = card.querySelector('#btn-cook');
        if (cookBtn) cookBtn.addEventListener('click', () => {
          if (picked.size !== 2 || cooking) return;
          cook();
        });
      };

      const cook = () => {
        cooking = true;
        const [a, b] = Array.from(picked);
        const pot = card.querySelector('#kit-pot');
        const btn = card.querySelector('#btn-cook');
        if (pot) pot.classList.add('shake');
        if (btn) btn.disabled = true;
        Data.sfx('blender');
        later(() => {
          cooking = false;
          if (pot) pot.classList.remove('shake');
          if (st.done) return;
          const recipe = Data.cookRecipe(a, b) || { emoji: '🌈', zh: '超級彩虹大餐', yue: '超級彩虹大餐', en: 'Super Rainbow Feast' };
          const rName = Data.ui(recipe.yue || recipe.zh, recipe.zh || recipe.yue, recipe.en || recipe.zh);
          Store.cookRainbowMeal(rName);
          const total = num(Store.getState().progress.rainbowMeals, 0);
          Data.sfx('fanfare');
          render(recipe);
          refreshCoins();
          Router.toast(Data.ui(`煮好咗 ${rName} ${recipe.emoji || '🌈'}！彩虹大餐 ×${total}`, `做好了 ${rName} ${recipe.emoji || '🌈'}！彩虹大餐 ×${total}`, `Cooked ${rName} ${recipe.emoji || '🌈'}! Rainbow Meals ×${total}`), 2000);
        }, 900);
      };

      render(null);
      return () => { cooking = false; };
    }, { className: 'kitchen-modal' });
  }

  /* ---------- 換一批 ---------- */
  function shuffleBatch() {
    if (st.done) return;
    Data.sfx('pop');
    const pool = poolForTab();
    if (!pool.length) {
      Router.toast(Data.ui('呢度仲未有動物呀～', '這裡還沒有小動物喔～', 'No animals here yet~'));
      return;
    }
    const pages = Math.max(1, Math.ceil(pool.length / maxVisible()));
    if (pages <= 1) {
      renderWorld();
      Router.toast(Data.ui('動物仔換咗位置啦 🔄', '小動物換位置啦 🔄', 'Animals shuffled! 🔄'), 1200);
      return;
    }
    st.page = (st.page + 1) % pages;
    renderWorld();
    Router.toast(Data.ui(`第 ${st.page + 1} / ${pages} 批動物 🐾`, `第 ${st.page + 1} / ${pages} 批動物 🐾`, `Group ${st.page + 1} / ${pages} 🐾`), 1200);
  }

  /* ---------- 事件 ---------- */
  function onBack() {
    Data.sfx('tap');
    Router.go('home');
  }
  function onShop() { openShop(); }
  function onKitchen() { openKitchen(); }
  function onShuffle() { shuffleBatch(); }

  if (backBtn) backBtn.addEventListener('click', onBack);
  if (shopBtn) shopBtn.addEventListener('click', onShop);
  if (kitchenBtn) kitchenBtn.addEventListener('click', onKitchen);
  if (shuffleBtn) shuffleBtn.addEventListener('click', onShuffle);

  /* ---------- 啟動 ---------- */
  applyBackground();
  renderTabs();
  refreshCoins();
  renderWorld();
  every(refreshCoins, 4000);

  /* ======================================================================
   *  cleanup
   * ====================================================================== */
  function cleanup() {
    if (st.done) return;
    st.done = true;
    clearTimers();
    clearAnimals();
    clearToys();
    if (backBtn) backBtn.removeEventListener('click', onBack);
    if (shopBtn) shopBtn.removeEventListener('click', onShop);
    if (kitchenBtn) kitchenBtn.removeEventListener('click', onKitchen);
    if (shuffleBtn) shuffleBtn.removeEventListener('click', onShuffle);
    if (fxEl) fxEl.innerHTML = '';
    safeCloseModal();
  }

  return cleanup;
}
