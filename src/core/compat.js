/* =========================================================================
 *  src/core/compat.js — v4.0 同步核心兼容層（載入於 audio/artwork/family-db 之前）
 *  保留 lucian.magicworld.v1 存檔格式與 window.Core 介面，100% 向後相容！
 * ========================================================================= */
(function () {
  'use strict';

  const KEY = 'lucian.magicworld.v1';
  const DEFAULTS = {
    version: 1,
    settings: {
      speakLang: 'yue',         // 'yue' 粵語 / 'man' 普通話 / 'en' English
      textLang: 'zh',           // 'zh' 繁體 / 'zhs' 簡體 / 'en' English
      lastZhTextLang: 'zh',     // 切換返粵語／普通話時還原繁／簡偏好
      rate: 0.9,
      tempo: 88,
      topics: ['animal', 'fruit', 'veg', 'vehicle', 'color', 'shape', 'number', 'body', 'nature', 'adj', 'position', 'people', 'food', 'verb', 'item', 'measure'],
      topicsV: 2,
      music: true,
      musicVol: 0.3,
      sfx: true,
      autoNext: true,
      easyMode: true,
      celebrationDance: true,   // 餵飽後顯示可選「拍手慶祝！」掣
      sleepTimerMin: 0,         // 0 / 10 / 15 / 20
      familyTopicEnabled: true,
    },
    progress: {
      fruits: 3,
      fruitsLifetime: 0,
      collected: {},            // animalId -> { stars, times, facts, firstAt, lastAt, bondXp, bondLv }
      quizzes: 0,
      correct: 0,
      feedings: 0,
      stats: { items: {}, days: {} },
      mistakes: {},
      coins: 20,
      coinsLifetime: 0,
      islandToys: [],
      islandPlaced: {},
      islandFavorites: [],
      animalAcc: {},
      kitchenUnlockedCount: 0,
      rainbowMeals: 0,
      lastMealName: '',
      modeFCorrect: 0,
    },
    flags: {},
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rnd = (min, max) => min + Math.random() * (max - min);
  const rndInt = (min, max) => Math.floor(rnd(min, max + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const escapeHtml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function deepMerge(base, over) {
    if (!over || typeof over !== 'object') return base;
    const out = Array.isArray(base) ? base.slice() : { ...base };
    for (const k of Object.keys(over)) {
      const v = over[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object' && !Array.isArray(base[k])) {
        out[k] = deepMerge(base[k], v);
      } else if (v !== undefined) {
        out[k] = v;
      }
    }
    return out;
  }

  let state = deepMerge(DEFAULTS, {});

  function load() {
    let raw = null;
    try {
      const s = localStorage.getItem(KEY);
      if (s) {
        raw = JSON.parse(s);
        state = deepMerge(DEFAULTS, raw);
      }
    } catch (e) { console.warn('[v4] save load failed', e); }

    const st = state.settings;
    if (!['yue', 'man', 'en'].includes(st.speakLang)) st.speakLang = 'yue';
    if (!['zh', 'zhs', 'en'].includes(st.textLang)) st.textLang = 'zh';
    if (!['zh', 'zhs'].includes(st.lastZhTextLang)) {
      st.lastZhTextLang = st.textLang === 'zhs' ? 'zhs' : 'zh';
    }
    st.rate = clamp(Number(st.rate) || 0.9, 0.6, 1.2);
    st.tempo = clamp(Number(st.tempo) || 88, 60, 120);
    st.sleepTimerMin = [0, 10, 15, 20].includes(Number(st.sleepTimerMin)) ? Number(st.sleepTimerMin) : 0;
    if (st.celebrationDance === undefined) st.celebrationDance = true;
    if (st.familyTopicEnabled === undefined) st.familyTopicEnabled = true;
    if (!Array.isArray(st.topics) || !st.topics.length) st.topics = DEFAULTS.settings.topics.slice();
    if (Number(st.topicsV || 1) < 2) {
      for (const id of DEFAULTS.settings.topics) if (!st.topics.includes(id)) st.topics.push(id);
      st.topicsV = 2;
    }

    const p = state.progress;
    p.fruits = clamp(Number(p.fruits) || 0, 0, 999);
    if (!p.collected || typeof p.collected !== 'object') p.collected = {};
    if (!p.stats || typeof p.stats !== 'object') p.stats = { items: {}, days: {} };
    if (!p.stats.items || typeof p.stats.items !== 'object') p.stats.items = {};
    if (!p.stats.days || typeof p.stats.days !== 'object') p.stats.days = {};
    if (!p.mistakes || typeof p.mistakes !== 'object') p.mistakes = {};
    if (!Array.isArray(p.islandToys)) p.islandToys = [];
    if (!p.islandPlaced || typeof p.islandPlaced !== 'object') p.islandPlaced = {};
    if (!Array.isArray(p.islandFavorites)) p.islandFavorites = [];
    if (!p.animalAcc || typeof p.animalAcc !== 'object') p.animalAcc = {};
    if (raw && raw.progress && raw.progress.coins === undefined) {
      const colN = Object.keys(p.collected).length;
      p.coins = Math.max(20, colN * 3 + (Number(p.feedings) || 0) * 2);
      p.coinsLifetime = p.coins;
    }
    p.coins = clamp(Number(p.coins) || 0, 0, 99999);
    p.rainbowMeals = clamp(Number(p.rainbowMeals) || 0, 0, 99);
    p.modeFCorrect = clamp(Number(p.modeFCorrect) || 0, 0, 99999);
    for (const [k, v] of Object.entries(p.stats.items)) {
      if (v && v.wrong > 0 && !p.mistakes[k]) p.mistakes[k] = v.wrong;
    }
    return state;
  }

  let saveTimer = null;
  function save() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveNow();
    }, 100);
  }
  function saveNow() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function resetAll() {
    state = deepMerge(DEFAULTS, {});
    saveNow();
    bus.emit('state:changed', state);
  }

  function zh(str) {
    const s = String(str == null ? '' : str);
    if (state.settings.textLang !== 'zhs') return s;
    const map = window.ZHS_MAP;
    if (!map) return s;
    let out = '';
    for (const ch of s) out += map[ch] || ch;
    return out;
  }

  const listeners = new Map();
  const bus = {
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
      return () => listeners.get(evt)?.delete(fn);
    },
    emit(evt, data) {
      const set = listeners.get(evt);
      if (!set) return;
      for (const fn of set) {
        try { fn(data); } catch (e) { console.warn('[bus]', evt, e); }
      }
    },
  };

  let toastTimer = null;
  function toast(msg, ms = 2200) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    root.innerHTML = `<div class="toast-pill" role="status">${escapeHtml(zh(msg))}</div>`;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { root.innerHTML = ''; toastTimer = null; }, ms);
  }

  function burst(x, y, count = 16) {
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    const colors = ['#ff6b8b', '#ffd166', '#4dd0a7', '#5cb3ff', '#b57bff', '#ff9f43'];
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-dot';
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = 50 + Math.random() * 110;
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist - 40).toFixed(1) + 'px');
      p.style.setProperty('--rot', (Math.random() * 540 - 270).toFixed(0) + 'deg');
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 950);
  }

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  load();

  window.Core = {
    KEY,
    DEFAULTS,
    get state() { return state; },
    set state(v) { state = v; },
    load,
    save,
    saveNow,
    resetAll,
    $,
    $$,
    sleep,
    rnd,
    rndInt,
    pick,
    clamp,
    shuffle,
    uid,
    escapeHtml,
    zh,
    bus,
    toast,
    burst,
    todayKey,
  };
})();
