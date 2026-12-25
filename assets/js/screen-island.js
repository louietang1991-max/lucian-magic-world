/* =========================================================================
 *  screen-island.js — 我的動物島（ Living Animal Island ）
 *    · 分頁：⭐ 精選最愛 + 8 個地點
 *    · 最多同時顯示 10 隻動物（效能上限）
 *    · 動物漫遊／休息／Lv2・Lv3 親密度配件
 *    · 摸摸互動 + 絕技動畫 + 動物卡片
 *    · 6 款互動玩具（野餐墊、滑梯、泡泡、燈串、小火車、噴泉）
 *    · 🛍️ 玩具店（用魔法金幣買）
 *    · 🍳 魔法料理機（KitchenModal）
 *  對外：window.Island = { refresh, openShop, openKitchen, triggerToy }
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$ } = C;

  const MAX_VISIBLE = 10;
  const MAX_FAV = 12;
  const Y_MIN = 30;       // 玩耍區上界（%）— 頭頂留俾標題／分頁／卡片
  const Y_MAX = 82;       // 玩耍區下界（%）— 底部留俾工具列
  const X_MIN = 10;
  const X_MAX = 90;
  const TOY_X_MIN = 10, TOY_X_MAX = 90, TOY_Y_MIN = 22, TOY_Y_MAX = 84;

  const HEART_EMO = ['💖', '💕', '✨', '💗', '🌟'];
  const STUNT_MS = { 'stunt-hop': 660, 'stunt-spin': 940, 'stunt-flip': 1000, 'stunt-splash': 1040 };

  /* ------------------------------------------------------------------ state */
  const S = {
    tab: 'fav',
    page: 0,
    active: false,
    built: false,
    lightsOn: false,
    timers: new Set(),     // setTimeout
    intervals: new Set(),  // setInterval
    animals: [],           // 畫面上嘅動物 record
    toys: [],              // 畫面上嘅玩具 record
    cardFor: null,         // 卡片顯示緊嘅 animal id
    cardTimer: null,
    shopPopup: null,
    kitchenPopup: null,
    roster: [],            // 依家顯示嘅動物（最多 MAX_VISIBLE）
  };

  /* ------------------------------------------------------------- small utils */
  function T(txt) { try { return C.zh(txt); } catch (e) { return txt; } }
  function esc(s) { return C.escapeHtml(s == null ? '' : String(s)); }
  function byId(id) { return document.getElementById(id); }
  function sfx(name) {
    try {
      const A = window.AudioKit;
      if (A && typeof A[name] === 'function') A[name]();
    } catch (e) {}
  }
  function later(fn, ms) {
    const t = setTimeout(() => {
      S.timers.delete(t);
      try { fn(); } catch (e) { console.warn('[island]', e); }
    }, ms);
    S.timers.add(t);
    return t;
  }
  function every(fn, ms) {
    const t = setInterval(() => {
      try { fn(); } catch (e) { console.warn('[island]', e); }
    }, ms);
    S.intervals.add(t);
    return t;
  }
  function stopInterval(t) {
    if (!t) return;
    try { clearInterval(t); } catch (e) {}
    S.intervals.delete(t);
  }
  function stopLater(t) {
    if (!t) return;
    try { clearTimeout(t); } catch (e) {}
    S.timers.delete(t);
  }
  function clearAllTimers() {
    S.timers.forEach((t) => { try { clearTimeout(t); } catch (e) {} });
    S.timers.clear();
    S.intervals.forEach((t) => { try { clearInterval(t); } catch (e) {} });
    S.intervals.clear();
    if (S.cardTimer) { clearTimeout(S.cardTimer); S.cardTimer = null; }
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------------------------------------------------------------- progress */
  function prog() {
    const p = C.state.progress;
    if (!Array.isArray(p.islandToys)) p.islandToys = [];
    if (!p.islandPlaced || typeof p.islandPlaced !== 'object') p.islandPlaced = {};
    if (!Array.isArray(p.islandFavorites)) p.islandFavorites = [];
    return p;
  }
  function allAnimals() { return window.ANIMAL_DATA || []; }
  function animalById(id) { return allAnimals().find((a) => a.id === id) || null; }
  function locations() { return window.LOCATIONS || []; }
  function isUnlocked(a) { return !!(a && prog().collected && prog().collected[a.id]); }
  function bondOf(a) {
    try {
      if (window.Profile && typeof window.Profile.bondInfo === 'function') return window.Profile.bondInfo(a.id);
    } catch (e) {}
    return { xp: 0, lv: 1, title: '新朋友', nextXp: 3, pct: 0 };
  }
  function dietOf(a) {
    try {
      if (window.DietData && typeof window.DietData.getDiet === 'function') return window.DietData.getDiet(a.id);
    } catch (e) {}
    return { acc: 'bow', stunt: 'spin' };
  }
  function coinsNow() {
    try {
      if (window.Profile && typeof window.Profile.coins === 'number') return window.Profile.coins;
    } catch (e) {}
    return Number(C.state.progress && C.state.progress.coins) || 0;
  }
  function refreshCoins(bump) {
    const v = coinsNow();
    $$('[data-coin-val]').forEach((el) => { el.textContent = v; });
    if (bump) {
      const pill = $('.island-top .coin-pill');
      if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
    }
  }
  function refreshMealBadge() {
    const n = Number(C.state.progress.rainbowMeals) || 0;
    const badge = byId('island-meal-badge');
    if (badge) { badge.hidden = !(n > 0); badge.textContent = n > 99 ? '99+' : String(n); }
    const kb = byId('btn-island-kitchen');
    if (kb) kb.classList.toggle('ready', (C.state.progress.feedings || 0) >= 3);
  }
  function setLightsVisual() {
    const sc = byId('screen-island');
    if (sc) {
      sc.classList.toggle('lights-on', !!S.lightsOn);
      if (S.lightsOn) sc.setAttribute('data-lights', 'on'); else sc.removeAttribute('data-lights');
    }
  }

  /* ================================================================== *\
   *  TABS
   * ================================================================== */
  function countUnlocked(loc) {
    const p = prog();
    return allAnimals().filter((a) => (!loc || a.loc === loc) && p.collected[a.id]).length;
  }
  function buildTabs() {
    const box = byId('island-tabs');
    if (!box) return;
    const tabs = [{ id: 'fav', emoji: '⭐', zh: '精選最愛' }].concat(locations());
    box.innerHTML = tabs.map((t) => {
      const isFav = t.id === 'fav';
      const n = isFav ? countUnlocked() : countUnlocked(t.id);
      const on = S.tab === t.id;
      return `<button class="island-tab${on ? ' on' : ''}" data-tab="${esc(t.id)}" type="button" aria-pressed="${on}">
        <span class="it-ico" aria-hidden="true">${esc(t.emoji || '🌟')}</span>
        <span class="it-name">${esc(isFav ? T(t.zh) : C.placeName(t))}</span>
        <span class="it-n${n ? '' : ' zero'}">${n}</span>
      </button>`;
    }).join('');
  }
  function bindTabs() {
    const box = byId('island-tabs');
    if (!box || box.dataset.bound) return;
    box.dataset.bound = '1';
    box.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.island-tab');
      if (!b) return;
      const id = b.getAttribute('data-tab');
      if (!id || id === S.tab) return;
      sfx('tap');
      C.haptic();
      switchTab(id);
    });
  }
  function switchTab(id) {
    S.tab = id;
    S.page = 0;
    buildTabs();
    const activeTabEl = $('.island-tab.on');
    if (activeTabEl && activeTabEl.scrollIntoView) {
      try { activeTabEl.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
    applyBackground();
    renderAnimals();
    if (S.active) {
      stopRoaming();
      startRoaming();
    }
  }

  /* ================================================================== *\
   *  BACKGROUND
   * ================================================================== */
  const MEADOW_HTML = `
    <div class="is-sky"></div>
    <div class="is-sun"></div>
    <div class="is-cloud c1"></div>
    <div class="is-cloud c2"></div>
    <div class="is-cloud c3"></div>
    <div class="is-hill h1"></div>
    <div class="is-hill h2"></div>
    <div class="is-hill h3"></div>
    <div class="is-grass"></div>
    <div class="is-pond"></div>
    <div class="is-bush b1"></div>
    <div class="is-bush b2"></div>
    <div class="is-bush b3"></div>
    <div class="is-bush b4"></div>
    <div class="is-flower f1" aria-hidden="true">🌼</div>
    <div class="is-flower f2" aria-hidden="true">🌷</div>
    <div class="is-flower f3" aria-hidden="true">🌸</div>
    <div class="is-flower f4" aria-hidden="true">🌻</div>
    <div class="is-flower f5" aria-hidden="true">🌷</div>
    <div class="is-flower f6" aria-hidden="true">🌼</div>`;

  function applyBackground() {
    const bg = byId('island-bg');
    if (!bg) return;
    if (S.tab === 'fav') {
      bg.className = 'island-bg is-meadow';
      bg.innerHTML = '';
      bg.style.backgroundImage = `linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.02) 55%, rgba(255,255,255,0.12) 100%), url('assets/img/scenes/island.jpg')`;
      bg.style.backgroundSize = 'cover';
      bg.style.backgroundPosition = 'center bottom';
    } else {
      const loc = locations().find((l) => l.id === S.tab);
      const img = (loc && loc.id) ? 'assets/img/scenes/' + loc.id + '.jpg' : '';
      bg.className = 'island-bg is-scene' + (loc ? ' theme-' + loc.id : '');
      bg.innerHTML = '';
      bg.style.backgroundSize = 'cover';
      bg.style.backgroundPosition = 'center bottom';
      bg.style.backgroundImage = img
        ? `linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 48%, rgba(255,255,255,0.22) 100%), url('${img}')`
        : '';
    }
  }

  /* ================================================================== *\
   *  ROSTER — 決定顯示邊 10 隻
   * ================================================================== */
  function buildRoster() {
    const p = prog();
    const unlocked = allAnimals().filter((a) => p.collected[a.id]);
    if (S.tab === 'fav') {
      const favIds = p.islandFavorites.filter((id) => p.collected[id] && animalById(id));
      const favSet = new Set(favIds);
      const rest = unlocked
        .filter((a) => !favSet.has(a.id))
        .map((a) => {
          const rec = p.collected[a.id] || {};
          return { a, xp: bondOf(a).xp || 0, last: rec.lastAt || 0 };
        })
        .sort((x, y) => (y.xp - x.xp) || (y.last - x.last))
        .map((x) => x.a);
      const out = [];
      for (const id of favIds) {
        if (out.length >= MAX_VISIBLE) break;
        const a = animalById(id);
        if (a) out.push(a);
      }
      for (const a of rest) {
        if (out.length >= MAX_VISIBLE) break;
        out.push(a);
      }
      S.roster = out;
      S.page = 0;
    } else {
      const locAnimals = allAnimals().filter((a) => a.loc === S.tab && p.collected[a.id]);
      const pages = Math.max(1, Math.ceil(locAnimals.length / MAX_VISIBLE));
      if (S.page >= pages) S.page = 0;
      S.roster = locAnimals.slice(S.page * MAX_VISIBLE, (S.page + 1) * MAX_VISIBLE);
    }
  }

  /* ================================================================== *\
   *  ANIMALS — render
   * ================================================================== */
  function renderAnimals() {
    buildRoster();
    const layer = byId('island-animals-layer');
    if (!layer) return;
    S.animals.forEach((r) => {
      if (r.walkTimer) stopLater(r.walkTimer);
      if (r.restTimer) stopLater(r.restTimer);
      if (r.zzzTimer) stopLater(r.zzzTimer);
    });
    layer.innerHTML = '';
    S.animals = [];
    hideCard();

    const empty = byId('island-empty');
    if (!S.roster.length) {
      showEmpty();
      return;
    }
    if (empty) empty.hidden = true;

    const n = S.roster.length;
    const cols = Math.min(n, 4);
    const rows = Math.ceil(n / cols);
    S.roster.forEach((a, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = clamp(16 + (col / Math.max(1, cols - 1)) * 68 + C.rnd(-4, 4), X_MIN + 3, X_MAX - 3);
      const y = clamp(Y_MIN + 5 + (row / Math.max(1, rows)) * ((Y_MAX - Y_MIN) - 10) + C.rnd(-3, 3), Y_MIN + 4, Y_MAX - 2);
      layer.appendChild(makeAnimalEl(a, x, y));
    });
  }

  function accessoryHtml(bond, diet) {
    if (bond.lv >= 3) return { acc: '<span class="ia-acc lv3" aria-hidden="true">👑</span>', ring: '<span class="ia-ring" aria-hidden="true"></span>' };
    if (bond.lv === 2) {
      const acc = diet.acc === 'shades' ? 'shades' : 'bow';
      return acc === 'shades'
        ? { acc: '<span class="ia-acc lv2 shades" aria-hidden="true">🕶️</span>', ring: '' }
        : { acc: '<span class="ia-acc lv2" aria-hidden="true">🎀</span>', ring: '' };
    }
    return { acc: '', ring: '' };
  }

  function makeAnimalEl(a, x, y) {
    const bond = bondOf(a);
    const diet = dietOf(a);
    const acc = accessoryHtml(bond, diet);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'island-animal' + (bond.lv >= 3 ? ' lv3' : bond.lv === 2 ? ' lv2' : '');
    el.setAttribute('data-id', a.id);
    el.setAttribute('aria-label', C.animalName(a));
    el.style.left = x.toFixed(2) + '%';
    el.style.top = y.toFixed(2) + '%';
    el.style.setProperty('--bob-dur', C.rnd(2.1, 3.3).toFixed(2) + 's');
    el.style.setProperty('--bob-delay', (-C.rnd(0, 2)).toFixed(2) + 's');
    el.style.setProperty('--face', Math.random() < 0.5 ? '-1' : '1');

    el.innerHTML = `
      ${acc.ring}
      <span class="ia-shadow" aria-hidden="true"></span>
      <span class="ia-body">
        <span class="ia-art living-breath">${window.Art ? window.Art.animal(a.id) : esc(a.emoji || '🐾')}</span>
        <span class="animal-shadow-ground" aria-hidden="true"></span>
        ${acc.acc}
      </span>
      <span class="ia-zzz" aria-hidden="true">💤</span>
      <span class="ia-heart-float" aria-hidden="true">💖</span>`;

    const rec = {
      a, el, x, y, bond, diet,
      resting: false,
      dir: 1,
      walkTimer: null,
      restTimer: null,
      zzzTimer: null,
      firstTimer: null,
      busyUntil: 0,
      lastLv: bond.lv,
    };
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onAnimalTap(rec); });
    S.animals.push(rec);
    return el;
  }

  /* ------------------------------------------------------------- walking */
  function scheduleWalk(rec) {
    if (!S.active) return;
    const delay = C.rnd(3500, 6500);
    rec.walkTimer = later(() => { rec.walkTimer = null; doWalk(rec); }, delay);
  }
  function doWalk(rec) {
    if (!S.active || !rec.el || !rec.el.isConnected) return;
    if (rec.resting || Date.now() < rec.busyUntil) { scheduleWalk(rec); return; }
    let nx = clamp(rec.x + C.rnd(-14, 14), X_MIN, X_MAX);
    let ny = clamp(rec.y + C.rnd(-8, 8), Y_MIN, Y_MAX);
    if (Math.abs(nx - rec.x) < 2 && Math.abs(ny - rec.y) < 2) nx = clamp(rec.x + (Math.random() < 0.5 ? -8 : 8), X_MIN, X_MAX);
    const d = Math.abs(nx - rec.x);
    const dur = clamp(1.6 + d * 0.11, 2.0, 4.2);
    rec.dir = nx >= rec.x ? 1 : -1;
    rec.x = nx; rec.y = ny;
    rec.el.style.setProperty('--walk-dur', dur.toFixed(2) + 's');
    rec.el.style.setProperty('--face', String(rec.dir));
    rec.el.style.left = nx.toFixed(2) + '%';
    rec.el.style.top = ny.toFixed(2) + '%';
    if (Math.random() < 0.28) {
      rec.restTimer = later(() => { rec.restTimer = null; enterRest(rec); }, (dur * 1000) + C.rnd(400, 1100));
    }
    scheduleWalk(rec);
  }
  function enterRest(rec) {
    if (!S.active || !rec.el || !rec.el.isConnected) return;
    if (Date.now() < rec.busyUntil || rec.resting) return;
    rec.resting = true;
    rec.el.classList.add('resting');
    rec.zzzTimer = later(() => { rec.zzzTimer = null; leaveRest(rec); }, C.rnd(2400, 4200));
  }
  function leaveRest(rec) {
    rec.resting = false;
    if (rec.el) rec.el.classList.remove('resting');
  }
  function wake(rec) {
    if (rec.zzzTimer) { stopLater(rec.zzzTimer); rec.zzzTimer = null; }
    if (rec.restTimer) { stopLater(rec.restTimer); rec.restTimer = null; }
    leaveRest(rec);
  }

  function startRoaming() {
    S.animals.forEach((rec, i) => {
      rec.firstTimer = later(() => { rec.firstTimer = null; scheduleWalk(rec); }, 320 + i * 380);
    });
  }
  function stopRoaming() {
    S.animals.forEach((rec) => {
      if (rec.walkTimer) { stopLater(rec.walkTimer); rec.walkTimer = null; }
      if (rec.restTimer) { stopLater(rec.restTimer); rec.restTimer = null; }
      if (rec.zzzTimer) { stopLater(rec.zzzTimer); rec.zzzTimer = null; }
      if (rec.firstTimer) { stopLater(rec.firstTimer); rec.firstTimer = null; }
      leaveRest(rec);
    });
  }

  /* ================================================================== *\
   *  EMPTY STATE
   * ================================================================== */
  function showEmpty() {
    const box = byId('island-empty');
    if (!box) return;
    const loc = locations().find((l) => l.id === S.tab);
    const locName = loc ? C.placeName(loc) : '';
    const title = S.tab === 'fav'
      ? '呢個島仲未有動物住呀～<br>快啲去搵動物返嚟啦！'
      : `${esc(locName)}仲未有動物住喺呢度～<br>快啲去搵佢哋返嚟啦！`;
    box.innerHTML = `
      <span class="ie-emoji" aria-hidden="true">🏝️</span>
      <div class="ie-title">${title}</div>
      <div class="ie-sub">搵到動物就可以帶佢返動物島玩！</div>
      <button class="ie-go" type="button" id="ie-go">去尋找動物 🔭</button>`;
    box.hidden = false;
    const go = box.querySelector('#ie-go');
    if (go) go.addEventListener('click', (e) => { e.stopPropagation(); sfx('tap'); C.haptic(); C.go('explore'); });
  }

  /* ================================================================== *\
   *  PETTING (摸摸互動)
   * ================================================================== */
  function onAnimalTap(rec) {
    if (!S.active) return;
    const now = Date.now();
    if (now < rec.busyUntil) return;
    wake(rec);
    rec.busyUntil = now + 650;
    C.haptic();
    sfx('pop');

    const a = rec.a;
    const bond = bondOf(a);
    rec.bond = bond;
    const diet = rec.diet || dietOf(a);

    // 講動物名
    try {
      const A = window.AudioKit;
      const lang = (C.state.settings && C.state.settings.speakLang) || 'yue';
      if (A && typeof A.play === 'function') {
        A.play('a/' + a.id + '/' + lang, { fallbackText: C.animalName(a) });
      }
    } catch (e) {}

    // 位置（px）for FX
    const rect = rec.el.getBoundingClientRect();
    const sr = stageRect();
    const px = (rect.left - sr.left) + rect.width / 2;
    const py = (rect.top - sr.top) + rect.height / 2;

    // 愛心
    burstHearts(rec.x, rec.y, bond.lv);

    // 絕技
    rec.el.classList.remove('stunt-hop', 'stunt-spin', 'stunt-flip', 'stunt-splash', 'petted');
    void rec.el.offsetWidth;
    rec.el.classList.add('petted');
    let stunt;
    if (bond.lv >= 3) {
      stunt = diet.stunt === 'flip' ? 'stunt-flip' : diet.stunt === 'splash' ? 'stunt-splash' : 'stunt-spin';
      burstSpark(px, py, 'rainbow');
      if (diet.stunt === 'splash') burstDrops(px, py);
    } else if (bond.lv === 2) {
      stunt = 'stunt-spin';
      burstSpark(px, py, 'star');
    } else {
      stunt = 'stunt-hop';
    }
    rec.el.classList.add(stunt);
    later(() => {
      if (rec.el) rec.el.classList.remove(stunt, 'petted');
    }, STUNT_MS[stunt] || 900);

    // 音效
    if (bond.lv >= 3) sfx('fanfare');
    else if (bond.lv === 2) sfx('star');
    else sfx('pop');

    // 升級提示
    if (bond.lv > rec.lastLv && bond.lv >= 2) {
      try {
        C.toast(bond.lv >= 3
          ? `${C.animalName(a)} 升級做「${T('超級死黨')}」👑`
          : `${C.animalName(a)} 升級做「${T('好朋友')}」🎀`, 2000);
      } catch (e) {}
    }
    rec.lastLv = bond.lv;

    // 卡片
    openCard(rec);
  }

  function fxPos(xPct, yPct) {
    const sr = stageRect();
    return { x: (xPct / 100) * sr.width, y: (yPct / 100) * sr.height };
  }
  function burstHearts(xPct, yPct, lv) {
    const layer = byId('island-fx-layer');
    if (!layer) return;
    const count = lv >= 3 ? 8 : lv === 2 ? 6 : 5;
    const p = fxPos(xPct, yPct);
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'fx-item fx-heart';
      el.textContent = HEART_EMO[i % HEART_EMO.length];
      el.style.left = p.x + 'px';
      el.style.top = (p.y - 16) + 'px';
      el.style.setProperty('--dx', C.rnd(-34, 34).toFixed(0) + 'px');
      el.style.fontSize = (18 + Math.random() * 12).toFixed(0) + 'px';
      el.style.animationDelay = (i * 0.06).toFixed(2) + 's';
      layer.appendChild(el);
      later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1400 + i * 70);
    }
  }

  function burstSpark(px, py, kind) {
    const layer = byId('island-fx-layer');
    if (!layer) return;
    const n = kind === 'rainbow' ? 10 : 6;
    const emo = kind === 'rainbow' ? ['🌈', '✨', '🌟', '⭐', '💫'] : ['✨', '⭐', '🌟'];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('span');
      el.className = 'fx-item fx-spark';
      el.textContent = emo[i % emo.length];
      el.style.left = px + 'px';
      el.style.top = py + 'px';
      const ang = (Math.PI * 2 * i) / n + C.rnd(-0.2, 0.2);
      const dist = 34 + Math.random() * 34;
      el.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
      el.style.setProperty('--dy', (Math.sin(ang) * dist - 10).toFixed(0) + 'px');
      el.style.fontSize = (14 + Math.random() * 10).toFixed(0) + 'px';
      layer.appendChild(el);
      later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1000);
    }
  }

  function burstDrops(px, py) {
    const layer = byId('island-fx-layer');
    if (!layer) return;
    for (let i = 0; i < 9; i++) {
      const el = document.createElement('span');
      el.className = 'fx-item fx-drop';
      el.textContent = i % 3 === 0 ? '🌈' : (i % 2 ? '💦' : '💧');
      el.style.left = px + 'px';
      el.style.top = (py - 8) + 'px';
      const ang = (Math.PI * 2 * i) / 9;
      el.style.setProperty('--dx', (Math.cos(ang) * (44 + Math.random() * 26)).toFixed(0) + 'px');
      el.style.setProperty('--dy', (Math.abs(Math.sin(ang)) * 26 + 10).toFixed(0) + 'px');
      el.style.fontSize = (14 + Math.random() * 8).toFixed(0) + 'px';
      layer.appendChild(el);
      later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
    }
  }

  /* ================================================================== *\
   *  ANIMAL CARD (floating speech card)
   * ================================================================== */
  function cardEl() {
    let el = byId('island-card');
    if (!el) {
      el = document.createElement('div');
      el.id = 'island-card';
      el.className = 'island-card';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-live', 'polite');
      const sc = byId('screen-island');
      if (sc) sc.appendChild(el);
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    return el;
  }
  function hideCard() {
    const el = byId('island-card');
    if (el) el.classList.remove('show');
    if (S.cardTimer) { clearTimeout(S.cardTimer); S.cardTimer = null; }
    S.cardFor = null;
  }
  function openCard(rec) {
    const a = rec.a;
    const bond = bondOf(a);
    rec.bond = bond;
    const p = prog();
    const isFav = p.islandFavorites.includes(a.id);
    const el = cardEl();
    el.className = 'island-card show' + (bond.lv >= 3 ? ' lv3' : bond.lv === 2 ? ' lv2' : '');
    el.innerHTML = `
      <div class="ic-top">
        <span class="ic-ava">${window.Art ? window.Art.animal(a.id) : esc(a.emoji || '🐾')}</span>
        <span class="ic-names">
          <span class="ic-name">${esc(C.animalName(a))}</span>
          <span class="ic-en">${esc(a.en || '')}</span>
        </span>
        <button class="ic-close" type="button" data-card-close aria-label="閂">✕</button>
      </div>
      <div class="ic-bond">
        <span class="ic-lv lv${bond.lv}">Lv${bond.lv} ${esc(T(bond.title))}${bond.lv >= 3 ? ' 👑' : bond.lv === 2 ? ' 🎀' : ''}</span>
        <span class="ic-bar"><i style="width:${clamp(bond.pct, 0, 100)}%"></i></span>
      </div>
      <div class="ic-actions">
        <button class="ic-feed" type="button" data-card-feed>去餵佢 🍽️</button>
        <button class="ic-fav${isFav ? ' on' : ''}" type="button" data-card-fav>${isFav ? '★ 已最愛' : '☆ 最愛'}</button>
      </div>`;

    el.querySelector('[data-card-close]').addEventListener('click', (e) => { e.stopPropagation(); sfx('tap'); hideCard(); });
    el.querySelector('[data-card-feed]').addEventListener('click', (e) => {
      e.stopPropagation();
      sfx('tap');
      C.haptic();
      hideCard();
      try {
        if (window.Game && window.Game.hideTip) window.Game.hideTip();
        if (window.Feed && typeof window.Feed.start === 'function') window.Feed.start({ animal: a });
      } catch (err) { console.warn('[island] feed', err); }
    });
    el.querySelector('[data-card-fav]').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(a, e.currentTarget);
    });

    S.cardFor = a.id;
    if (S.cardTimer) clearTimeout(S.cardTimer);
    S.cardTimer = setTimeout(() => { S.cardTimer = null; hideCard(); }, 4500);
  }
  function toggleFavorite(a, btn) {
    const p = prog();
    const i = p.islandFavorites.indexOf(a.id);
    if (i >= 0) {
      p.islandFavorites.splice(i, 1);
      sfx('pop');
      try { C.toast('已取消最愛'); } catch (e) {}
    } else {
      if (p.islandFavorites.length >= MAX_FAV) {
        sfx('wrong');
        try { C.toast(`最多可以揀 ${MAX_FAV} 隻最愛動物呀！`, 1800); } catch (e) {}
        return;
      }
      p.islandFavorites.push(a.id);
      sfx('star');
      try { C.toast(T('加入精選最愛') + ' ⭐'); } catch (e) {}
    }
    C.haptic();
    C.save();
    if (btn) {
      const on = p.islandFavorites.includes(a.id);
      btn.classList.toggle('on', on);
      btn.textContent = on ? '★ 已最愛' : '☆ 最愛';
    }
    buildTabs();
  }

  /* ================================================================== *\
   *  TOYS — layer
   * ================================================================== */
  function allToyDefs() {
    return (window.DietData && Array.isArray(window.DietData.ISLAND_TOYS)) ? window.DietData.ISLAND_TOYS : [];
  }
  function toyDef(id) { return allToyDefs().find((t) => t.id === id) || null; }
  function ownedToyIds() { return prog().islandToys; }
  function toyPos(id) {
    const p = prog();
    const def = toyDef(id);
    const saved = p.islandPlaced[id];
    if (saved && isFinite(saved.x) && isFinite(saved.y)) return { x: Number(saved.x), y: Number(saved.y) };
    return def && def.defaultPos ? { x: def.defaultPos.x, y: def.defaultPos.y } : { x: 50, y: 60 };
  }

  function renderToys() {
    const layer = byId('island-toys-layer');
    if (!layer) return;
    layer.innerHTML = '';
    S.toys = [];
    const owned = ownedToyIds();
    allToyDefs().forEach((t) => {
      if (!owned.includes(t.id)) return;
      const pos = toyPos(t.id);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'island-toy toy-' + t.id + (t.id === 'lights' && S.lightsOn ? ' on' : '');
      el.setAttribute('data-toy', t.id);
      el.setAttribute('aria-label', C.zh(t.zh));
      el.style.left = pos.x + '%';
      el.style.top = pos.y + '%';
      el.innerHTML = `<span class="toy-ico" aria-hidden="true">${t.img ? `<img class="toy-3d-img" src="${esc(t.img)}" alt="${esc(C.zh(t.zh))}" draggable="false" onerror="this.replaceWith(document.createTextNode('${esc(t.emoji)}'))">` : esc(t.emoji)}</span><span class="toy-tag">${esc(C.zh(t.zh))}</span>`;
      bindToyDrag(el, t);
      layer.appendChild(el);
      S.toys.push({ id: t.id, el, t });
    });
  }

  function bindToyDrag(el, t) {
    let down = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      const stage = byId('island-stage');
      if (!stage) return;
      const sr = stage.getBoundingClientRect();
      down = { id: e.pointerId, sx: e.clientX, sy: e.clientY, sr, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    el.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.sx, dy = e.clientY - down.sy;
      if (!down.moved && Math.hypot(dx, dy) > 8) {
        down.moved = true;
        el.classList.add('dragging');
        C.haptic();
      }
      if (down.moved) {
        const x = clamp(((e.clientX - down.sr.left) / down.sr.width) * 100, TOY_X_MIN, TOY_X_MAX);
        const y = clamp(((e.clientY - down.sr.top) / down.sr.height) * 100, TOY_Y_MIN, TOY_Y_MAX);
        el.style.left = x.toFixed(2) + '%';
        el.style.top = y.toFixed(2) + '%';
      }
    });
    const finish = (e, cancelled) => {
      if (!down || e.pointerId !== down.id) return;
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
      const wasDrag = down.moved;
      down = null;
      el.classList.remove('dragging');
      if (wasDrag) {
        if (!cancelled) {
          const x = clamp(parseFloat(el.style.left) || 50, TOY_X_MIN, TOY_X_MAX);
          const y = clamp(parseFloat(el.style.top) || 60, TOY_Y_MIN, TOY_Y_MAX);
          prog().islandPlaced[t.id] = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
          C.save();
          sfx('pop');
        }
      } else if (!cancelled) {
        triggerToy(t.id);
      }
    };
    el.addEventListener('pointerup', (e) => finish(e, false));
    el.addEventListener('pointercancel', (e) => finish(e, true));
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
  }

  /* ================================================================== *\
   *  TOYS — triggers
   * ================================================================== */
  function triggerToy(id) {
    if (!id) return false;
    const toy = S.toys.find((x) => x.id === id);
    if (!toy && !allToyDefs().some((t) => t.id === id)) return false;
    C.haptic();
    if (toy && toy.el) {
      toy.el.classList.remove('toy-pulse');
      void toy.el.offsetWidth;
      toy.el.classList.add('toy-pulse');
      later(() => { if (toy.el) toy.el.classList.remove('toy-pulse'); }, 520);
    }
    switch (id) {
      case 'bubbles': toyBubbles(); return true;
      case 'train': toyTrain(); return true;
      case 'fountain': toyFountain(); return true;
      case 'slide': toySlide(); return true;
      case 'picnic': toyPicnic(); return true;
      case 'lights': toyLights(); return true;
      default: return false;
    }
  }

  function stageRect() {
    const st = byId('island-stage');
    return st ? st.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }

  /* 泡泡：18 個可戳破彩虹泡泡 */
  function toyBubbles() {
    const fx = byId('island-fx-layer');
    if (!fx) return;
    sfx('pop');
    later(() => sfx('star'), 140);
    const cols = 6, rows = 3;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = document.createElement('div');
        b.className = 'fx-bubble';
        const sz = C.rndInt(46, 74);
        const x = clamp(8 + (c / (cols - 1)) * 80 + C.rnd(-5, 5), 4, 90);
        const y = clamp(16 + (r / (rows - 1)) * 50 + C.rnd(-4, 4), 10, 84);
        b.style.left = x.toFixed(2) + '%';
        b.style.top = y.toFixed(2) + '%';
        b.style.setProperty('--sz', sz + 'px');
        b.style.setProperty('--bd', C.rnd(0, 2.2).toFixed(2) + 's');
        b.addEventListener('click', (e) => { e.stopPropagation(); popBubble(b, fx); });
        fx.appendChild(b);
      }
    }
    // 未戳破嘅自動清走（約 9 秒）
    later(() => {
      const fx2 = byId('island-fx-layer');
      if (!fx2) return;
      $$('.fx-bubble', fx2).forEach((b) => {
        if (!b.classList.contains('pop')) {
          b.classList.add('pop');
          later(() => { if (b.parentNode) b.parentNode.removeChild(b); }, 320);
        }
      });
    }, 9000);
  }
  function popBubble(b, fx) {
    if (b.classList.contains('pop')) return;
    b.classList.add('pop');
    sfx('bubblePop');
    C.haptic();
    const sr = stageRect();
    const br = b.getBoundingClientRect();
    const px = br.left - sr.left + br.width / 2;
    const py = br.top - sr.top + br.height / 2;
    burstSpark(px, py, 'rainbow');
    const plus = document.createElement('span');
    plus.className = 'fx-item fx-spark';
    plus.textContent = '✨';
    plus.style.left = px + 'px';
    plus.style.top = py + 'px';
    plus.style.fontSize = '26px';
    fx.appendChild(plus);
    later(() => { if (plus.parentNode) plus.parentNode.removeChild(plus); }, 900);
    later(() => { if (b.parentNode) b.parentNode.removeChild(b); }, 320);
  }

  /* 小火車：🚂🚃🚃 橫過動物島 + 蒸汽 */
  function toyTrain() {
    const fx = byId('island-fx-layer');
    if (!fx) return;
    sfx('whistle');
    const rev = Math.random() < 0.35;
    const dur = C.rnd(5.2, 6.4);
    const tr = document.createElement('div');
    tr.className = 'fx-train' + (rev ? ' rev' : '');
    tr.style.setProperty('--ty', C.rndInt(58, 78) + '%');
    tr.style.setProperty('--dur', dur.toFixed(2) + 's');
    tr.innerHTML = '<span class="ft-wheels" aria-hidden="true">🚂🚃🚃🚃</span>';
    fx.appendChild(tr);
    let puffs = 0;
    const puffTimer = every(() => {
      puffs++;
      if (puffs > 34 || !tr.isConnected) { stopInterval(puffTimer); return; }
      if (!S.active) return;
      const r = tr.getBoundingClientRect();
      const sr = stageRect();
      const s = document.createElement('span');
      s.className = 'fx-item fx-steam';
      s.textContent = '☁️';
      s.style.left = (r.left - sr.left + 18 + C.rnd(-5, 5)) + 'px';
      s.style.top = (r.top - sr.top - 2) + 'px';
      s.style.setProperty('--dx', (rev ? 30 : -30) + 'px');
      s.style.fontSize = (14 + Math.random() * 8).toFixed(0) + 'px';
      fx.appendChild(s);
      later(() => { if (s.parentNode) s.parentNode.removeChild(s); }, 1700);
    }, 170);
    later(() => stopInterval(puffTimer), 7200);
    later(() => { if (tr.parentNode) tr.parentNode.removeChild(tr); }, (dur * 1000) + 400);
    later(() => hopAll(0), 900);
  }

  /* 噴泉：向上噴彩虹水花 + 附近動物彈起 */
  function toyFountain() {
    const fx = byId('island-fx-layer');
    if (!fx) return;
    sfx('whistle');
    const pos = toyPos('fountain');
    const sr = stageRect();
    const cx = (pos.x / 100) * sr.width;
    const cy = (pos.y / 100) * sr.height;
    let wave = 0;
    const doWave = () => {
      if (!S.active) return;
      wave++;
      for (let i = 0; i < 12; i++) {
        const el = document.createElement('span');
        el.className = 'fx-item fx-drop';
        el.textContent = i % 3 === 0 ? '🌈' : (i % 2 ? '💦' : '💧');
        el.style.left = (cx + C.rnd(-8, 8)) + 'px';
        el.style.top = cy + 'px';
        const ang = -Math.PI / 2 + (i - 5.5) * 0.18 + C.rnd(-0.06, 0.06);
        const dist = 70 + Math.random() * 60;
        el.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
        el.style.setProperty('--dy', (Math.sin(ang) * dist - 40).toFixed(0) + 'px');
        el.style.fontSize = (14 + Math.random() * 10).toFixed(0) + 'px';
        fx.appendChild(el);
        later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1700);
      }
      bumpNearbyAnimals(pos.x, pos.y, 46, 'stunt-hop');
      if (wave === 1) sfx('star');
    };
    doWave();
    const iv = every(() => {
      if (wave >= 3) { stopInterval(iv); return; }
      doWave();
    }, 620);
  }

  /* 滑梯：彩虹 chime + 全部動物跳 */
  function toySlide() {
    const pos = toyPos('slide');
    sfx('star');
    later(() => sfx('fanfare'), 380);
    const fx = byId('island-fx-layer');
    const sr = stageRect();
    if (fx) {
      const cx = (pos.x / 100) * sr.width;
      const cy = (pos.y / 100) * sr.height;
      for (let i = 0; i < 8; i++) {
        const el = document.createElement('span');
        el.className = 'fx-item fx-rainbow';
        el.textContent = ['🌈', '✨', '🌟', '⭐'][i % 4];
        el.style.left = (cx + C.rnd(-18, 18)).toFixed(0) + 'px';
        el.style.top = (cy - 20 - i * 6) + 'px';
        el.style.animationDelay = (i * 0.07).toFixed(2) + 's';
        el.style.fontSize = (18 + Math.random() * 10).toFixed(0) + 'px';
        fx.appendChild(el);
        later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1600);
      }
    }
    hopAll(0);
  }

  /* 野餐：零食彈出 + 最多 4 隻動物行近 */
  function toyPicnic() {
    const pos = toyPos('picnic');
    sfx('pop');
    later(() => sfx('correct'), 220);
    const fx = byId('island-fx-layer');
    const sr = stageRect();
    const cx = (pos.x / 100) * sr.width;
    const cy = (pos.y / 100) * sr.height;
    const snacks = ['🍓', '🥪', '🍰', '🍇', '🧁', '🍎', '🍌', '🍯'];
    snacks.forEach((s, i) => {
      const el = document.createElement('span');
      el.className = 'fx-item fx-snack';
      el.textContent = s;
      el.style.left = cx + 'px';
      el.style.top = (cy - 10) + 'px';
      const ang = (Math.PI * 2 * i) / snacks.length;
      el.style.setProperty('--dx', (Math.cos(ang) * 56).toFixed(0) + 'px');
      el.style.setProperty('--dy', (Math.sin(ang) * 40 - 8).toFixed(0) + 'px');
      el.style.fontSize = (20 + Math.random() * 8).toFixed(0) + 'px';
      fx.appendChild(el);
      later(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1700);
    });
    const list = S.animals.slice()
      .sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y))
      .slice(0, 4);
    list.forEach((rec, i) => {
      if (!rec.el || !rec.el.isConnected) return;
      wake(rec);
      const ang = (Math.PI * 2 * i) / Math.max(1, list.length) + 0.4;
      const nx = clamp(pos.x + Math.cos(ang) * 13, X_MIN, X_MAX);
      const ny = clamp(pos.y + Math.sin(ang) * 9, Y_MIN, Y_MAX);
      const dur = C.rnd(1.4, 2.0);
      rec.dir = nx >= rec.x ? 1 : -1;
      rec.x = nx; rec.y = ny;
      rec.el.style.setProperty('--walk-dur', dur.toFixed(2) + 's');
      rec.el.style.setProperty('--face', String(rec.dir));
      rec.el.style.left = nx.toFixed(2) + '%';
      rec.el.style.top = ny.toFixed(2) + '%';
      rec.busyUntil = Date.now() + dur * 1000 + 700;
      later(() => {
        if (rec.el && rec.el.isConnected) {
          rec.el.classList.remove('stunt-hop');
          void rec.el.offsetWidth;
          rec.el.classList.add('stunt-hop');
          later(() => rec.el && rec.el.classList.remove('stunt-hop'), 660);
        }
      }, dur * 1000 + 80);
    });
  }

  /* 燈串：開／關 */
  function toyLights() {
    S.lightsOn = !S.lightsOn;
    try {
      if (!C.state.flags || typeof C.state.flags !== 'object') C.state.flags = {};
      C.state.flags.islandLights = S.lightsOn;
      C.save();
    } catch (e) {}
    setLightsVisual();
    renderLights();
    if (S.lightsOn) { sfx('star'); later(() => sfx('fanfare'), 260); }
    else sfx('pop');
    S.toys.forEach((x) => { if (x.id === 'lights' && x.el) x.el.classList.toggle('on', S.lightsOn); });
    try { C.toast(S.lightsOn ? '星星燈串亮起嚟啦 ✨' : '熄咗星星燈串～', 1500); } catch (e) {}
  }
  function renderLights() {
    const layer = byId('island-lights-layer');
    if (!layer) return;
    layer.innerHTML = '';
    if (!S.lightsOn) return;
    const wire = document.createElement('div');
    wire.className = 'is-light-wire';
    layer.appendChild(wire);
    const cols = ['#ff6b9d', '#ffd75e', '#7ee08a', '#6cc8ff', '#c58bff', '#ff9f6b'];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const l = document.createElement('span');
      l.className = 'is-light';
      const t = i / (n - 1);
      const x = 6 + t * 88;
      const sag = Math.sin(t * Math.PI) * 16;
      l.style.left = x.toFixed(2) + '%';
      l.style.top = 'calc(' + (118 + sag).toFixed(0) + 'px + var(--safe-t))';
      l.style.color = cols[i % cols.length];
      l.style.animationDelay = (i * 0.18).toFixed(2) + 's';
      layer.appendChild(l);
    }
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.className = 'is-spark';
      s.textContent = ['✨', '⭐', '🌟', '💫'][i % 4];
      s.style.left = C.rnd(4, 94).toFixed(1) + '%';
      s.style.top = C.rnd(16, 82).toFixed(1) + '%';
      s.style.animationDelay = C.rnd(0, 3).toFixed(2) + 's';
      layer.appendChild(s);
    }
  }

  /* ------------------------------------------------------------- helpers */
  function hopAll(delayRatio) {
    S.animals.forEach((rec, i) => {
      if (!rec.el || !rec.el.isConnected) return;
      later(() => {
        if (!rec.el || !rec.el.isConnected) return;
        rec.el.classList.remove('stunt-hop');
        void rec.el.offsetWidth;
        rec.el.classList.add('stunt-hop');
        later(() => { if (rec.el) rec.el.classList.remove('stunt-hop'); }, 660);
      }, (delayRatio || 0) * 1000 + i * 70);
    });
  }
  function bumpNearbyAnimals(px, py, radiusPct, cls) {
    S.animals.forEach((rec) => {
      if (!rec.el || !rec.el.isConnected) return;
      if (Math.hypot(rec.x - px, rec.y - py) <= radiusPct) {
        rec.el.classList.remove(cls);
        void rec.el.offsetWidth;
        rec.el.classList.add(cls);
        later(() => { if (rec.el) rec.el.classList.remove(cls); }, STUNT_MS[cls] || 900);
      }
    });
  }

  /* ================================================================== *\
   *  SHOP
   * ================================================================== */
  function shopRowHtml(t) {
    const p = prog();
    const owned = p.islandToys.includes(t.id);
    const have = coinsNow();
    return `<div class="shop-item${owned ? ' owned' : ''}" data-toy-row="${esc(t.id)}">
      <span class="si-ico" aria-hidden="true">${t.img ? `<img class="toy-3d-img" src="${esc(t.img)}" alt="${esc(C.zh(t.zh))}" draggable="false" onerror="this.replaceWith(document.createTextNode('${esc(t.emoji)}'))">` : esc(t.emoji)}</span>
      <span class="si-info">
        <span class="si-name">${esc(C.zh(t.zh))}</span>
        <span class="si-en">${esc(t.en || '')}</span>
        <span class="si-desc">${esc(C.zh(t.desc || ''))}</span>
      </span>
      <span class="si-side">
        ${owned
          ? `<button class="si-btn si-play" type="button" data-shop-play="${esc(t.id)}">即刻玩！</button>
             <button class="si-btn si-reset" type="button" data-shop-reset="${esc(t.id)}">重置位置</button>`
          : `<span class="price-pill">🪙 ${t.cost}</span>
             <button class="si-btn si-buy${have < t.cost ? ' cant' : ''}" type="button" data-shop-buy="${esc(t.id)}">購買並擺放</button>`}
      </span>
    </div>`;
  }
  function openShop() {
    if (S.shopPopup) return S.shopPopup;
    const all = allToyDefs();
    const pop = C.popup(
      `<div class="shop-card" role="dialog" aria-modal="true" aria-label="動物島玩具店">
         <div class="shop-head">
           <span class="si-ico" aria-hidden="true">🛍️</span>
           <div class="shop-title">動物島玩具店</div>
           <span class="price-pill">🪙 <b data-coin-val>${coinsNow()}</b></span>
           <button class="shop-close" type="button" data-close aria-label="閂">✕</button>
         </div>
         <div class="shop-body">${all.map(shopRowHtml).join('')}</div>
       </div>`,
      { cls: 'center' }
    );
    S.shopPopup = pop;
    const root = pop.el;

    root.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const buy = t.closest('[data-shop-buy]');
      if (buy) { buyToy(buy.getAttribute('data-shop-buy')); return; }
      const play = t.closest('[data-shop-play]');
      if (play) {
        const id = play.getAttribute('data-shop-play');
        sfx('tap');
        closeShop();
        later(() => triggerToy(id), 140);
        return;
      }
      const reset = t.closest('[data-shop-reset]');
      if (reset) {
        resetToyPos(reset.getAttribute('data-shop-reset'));
        sfx('pop');
      }
    });

    const origClose = pop.close;
    pop.close = function (r) {
      if (S.shopPopup === pop) S.shopPopup = null;
      try { origClose(r); } catch (err) {}
    };
    return pop;
  }
  function closeShop() {
    if (S.shopPopup) {
      const p = S.shopPopup;
      S.shopPopup = null;
      try { p.close(); } catch (e) {}
    }
  }
  function buyToy(id) {
    const def = toyDef(id);
    if (!def) return;
    const p = prog();
    if (p.islandToys.includes(id)) return;
    if (coinsNow() < def.cost) {
      sfx('wrong');
      try { C.toast('再跳一隻慶祝舞就賺到金幣啦！🪙', 2000); } catch (e) {}
      return;
    }
    try {
      if (window.Profile && typeof window.Profile.spendCoins === 'function') {
        const paid = window.Profile.spendCoins(def.cost);
        if (paid === false) {
          sfx('wrong');
          try { C.toast('再跳一隻慶祝舞就賺到金幣啦！🪙', 2000); } catch (e) {}
          return;
        }
      }
    } catch (e) {}
    p.islandToys.push(id);
    p.islandPlaced[id] = def.defaultPos ? { x: def.defaultPos.x, y: def.defaultPos.y } : { x: 50, y: 60 };
    C.save();
    sfx('coin');
    later(() => sfx('fanfare'), 180);
    try { if (window.Profile && window.Profile.refreshCoinBars) window.Profile.refreshCoinBars(true); } catch (e) {}
    refreshCoins(true);
    // 重新畫商店（換成「即刻玩！」）
    const body = S.shopPopup && S.shopPopup.el && S.shopPopup.el.querySelector('.shop-body');
    if (body) body.innerHTML = allToyDefs().map(shopRowHtml).join('');
    if (S.shopPopup && S.shopPopup.el) $$('[data-coin-val]', S.shopPopup.el).forEach((el) => { el.textContent = coinsNow(); });
    renderToys();
    later(() => triggerToy(id), 300);
    try { C.toast('買到啦！' + C.zh(def.zh) + ' 🎉', 1600); } catch (e) {}
  }
  function resetToyPos(id) {
    const def = toyDef(id);
    if (!def || !def.defaultPos) return;
    prog().islandPlaced[id] = { x: def.defaultPos.x, y: def.defaultPos.y };
    C.save();
    renderToys();
    try { C.toast(C.zh(def.zh) + ' 返咗位置啦'); } catch (e) {}
  }

  /* ================================================================== *\
   *  KITCHEN
   * ================================================================== */
  function openKitchen() {
    if (S.kitchenPopup) return S.kitchenPopup;
    if (!(window.KitchenModal && typeof window.KitchenModal.open === 'function')) {
      try { C.toast('魔法料理機準備緊⋯'); } catch (e) {}
      return null;
    }
    const cardAnimal = S.cardFor ? animalById(S.cardFor) : null;
    const pop = window.KitchenModal.open({
      onFeedNow: () => {
        refreshMealBadge();
        hideCard();
        if (cardAnimal && window.Feed && typeof window.Feed.start === 'function') {
          try { window.Feed.start({ animal: cardAnimal }); return; } catch (e) {}
        }
        try { C.toast('去揀一隻動物餵佢啦！'); } catch (e) {}
        C.go('explore');
      },
      onCooked: () => {
        refreshMealBadge();
        try { C.toast('煮咗一份超級彩虹大餐！🌈 彩虹餐：' + (C.state.progress.rainbowMeals || 0), 1600); } catch (e) {}
      },
    });
    if (pop) {
      S.kitchenPopup = pop;
      const origClose = pop.close;
      pop.close = function (r) {
        if (S.kitchenPopup === pop) S.kitchenPopup = null;
        try { origClose(r); } catch (e) {}
      };
    }
    return pop;
  }

  /* ================================================================== *\
   *  REFRESH
   * ================================================================== */
  function refresh() {
    const p = prog();
    p.islandFavorites = p.islandFavorites.filter((id) => !!animalById(id));
    // 燈串開關：記住上一次嘅狀態
    try {
      if (C.state.flags && typeof C.state.flags.islandLights === 'boolean') S.lightsOn = C.state.flags.islandLights;
    } catch (e) {}
    refreshCoins(false);
    refreshMealBadge();
    buildTabs();
    applyBackground();
    renderToys();
    renderLights();
    setLightsVisual();
  }

  /* ================================================================== *\
   *  LIFECYCLE
   * ================================================================== */
  function shufflePage() {
    if (S.tab === 'fav') {
      renderAnimals();
      if (S.active) { stopRoaming(); startRoaming(); }
      try { C.toast('最愛動物換過位置啦 🔄', 1300); } catch (e) {}
      return;
    }
    const locAnimals = allAnimals().filter((a) => a.loc === S.tab && prog().collected[a.id]);
    const pages = Math.max(1, Math.ceil(locAnimals.length / MAX_VISIBLE));
    if (pages <= 1) {
      renderAnimals();
      if (S.active) { stopRoaming(); startRoaming(); }
      try { C.toast('呢度嘅動物全部出晒場啦！', 1200); } catch (e) {}
      return;
    }
    S.page = (S.page + 1) % pages;
    renderAnimals();
    if (S.active) { stopRoaming(); startRoaming(); }
    try { C.toast(`第 ${S.page + 1} / ${pages} 批動物 🐾`, 1200); } catch (e) {}
  }

  function bindStatic() {
    if (S.built) return;
    S.built = true;
    bindTabs();
    const shopBtn = byId('btn-island-shop');
    if (shopBtn) shopBtn.addEventListener('click', (e) => { e.stopPropagation(); sfx('tap'); C.haptic(); openShop(); });
    const kitBtn = byId('btn-island-kitchen');
    if (kitBtn) kitBtn.addEventListener('click', (e) => { e.stopPropagation(); sfx('tap'); C.haptic(); openKitchen(); });
    const shufBtn = byId('btn-island-shuffle');
    if (shufBtn) shufBtn.addEventListener('click', (e) => { e.stopPropagation(); sfx('pop'); C.haptic(); shufflePage(); });
    // 點外面閂卡片
    const sc = byId('screen-island');
    if (sc) {
      sc.addEventListener('pointerdown', (e) => {
        if (!S.cardFor) return;
        const t = e.target;
        if (t && t.closest && (t.closest('#island-card') || t.closest('.island-animal') ||
          t.closest('.island-bottom-bar') || t.closest('.island-tabs') || t.closest('.island-top'))) return;
        hideCard();
      }, true);
    }
  }

  function enter() {
    bindStatic();
    S.active = true;
    clearAllTimers();
    hideCard();
    try { if (window.Game && window.Game.hideTip) window.Game.hideTip(); } catch (e) {}
    if (!S.tab || (S.tab !== 'fav' && !locations().some((l) => l.id === S.tab))) S.tab = 'fav';
    S.page = 0;
    refresh();
    renderAnimals();
    startRoaming();
    setLightsVisual();
    // 定期更新金幣／徽章
    every(() => {
      refreshCoins(false);
      refreshMealBadge();
    }, 5000);
  }

  function leave() {
    S.active = false;
    stopRoaming();
    clearAllTimers();
    hideCard();
    closeShop();
    if (S.kitchenPopup) { const k = S.kitchenPopup; S.kitchenPopup = null; try { k.close(); } catch (e) {} }
    const fx = byId('island-fx-layer');
    if (fx) fx.innerHTML = '';
    // 停止所有動態玩具 interval（已經喺 clearAllTimers 清咗）
  }

  /* ================================================================== *\
   *  export
   * ================================================================== */
  C.registerScreen('island', { enter, leave });

  window.Island = {
    refresh,
    openShop,
    openKitchen,
    triggerToy,
    enter,
    leave,
    get state() { return { tab: S.tab, page: S.page, visible: S.roster.length, lightsOn: S.lightsOn }; },
  };
})();
