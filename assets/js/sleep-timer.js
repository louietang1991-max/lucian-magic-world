/* =========================================================================
 *  sleep-timer.js — 「動物瞓覺啦」溫柔防沉迷計時器
 *
 *  · 讀 settings.sleepTimerMin（0 關 / 10 / 15 / 20 分鐘）
 *  · 每秒跳（boot / 已瞓覺期間唔跳），更新 #home-sleep-badge（🌙 14:52，關咗就隱藏）
 *  · 期限記喺 sessionStorage（lucian.sleepDeadline）→ 重新整理都唔可以偷時間
 *  · 夠鐘（或 triggerNow()）：
 *      停音樂／語音 → 慢慢浮現 #sleep-overlay（黃昏到星空）
 *      彎月＋閃星星＋4 隻瞓覺小動物（優先 Lucian 已解鎖動物）蓋好格仔被
 *      打呵欠 🥱 → 瞓覺 💤（錯開節奏）
 *      溫柔蚊蚊歌（AudioKit.lullaby）＋ 講晚安
 *  · 角落細細粒「家長解鎖 🌙」→ 同款算術鎖（a + b = ? 4 選 1）
 *      → 延長 5 分鐘 / 延長 10 分鐘 / 今日休息（重設）
 *
 *  對外：window.SleepTimer = { init, start, stop, reset, setMinutes, triggerNow,
 *                              setRemainingMs, getRemainingMs, extend, isSleeping, openLock }
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, rndInt, shuffle } = C;

  const KEY = 'lucian.sleepDeadline';      // sessionStorage
  const TICK_MS = 1000;
  const FADE_MS = 1400;
  const LULLABY_MS = 6200;                 // lullaby() 大約 6 秒
  const BEDTIME_TEXT = '天黑啦，動物仔要瞓覺覺，Lucian 講拜拜聽日再玩呀！🌙';
  const BEDTIME_SPEAK = '天黑啦，動物仔要瞓覺覺，Lucian 講拜拜聽日再玩呀';
  const QUILT_COLORS = ['#ffb3c6', '#a8dadc', '#ffd6a5', '#b8e0d2', '#cdb4db', '#fde68a', '#fbc4ab', '#a0c4ff'];
  const FALLBACK_ANIMALS = ['rabbit', 'bear', 'fox', 'penguin'];
  const ANIMAL_FALLBACK_EMOJI = { rabbit: '🐰', bear: '🐻', fox: '🦊', penguin: '🐧', cat: '🐱', dog: '🐶', panda: '🐼', koala: '🐨' };

  const S = {
    remainingMs: 0,       // 而家淨返幾多毫秒
    deadline: 0,          // 絕對時間（ms）；0 = 未開
    intervalId: null,
    sleeping: false,
    overlay: null,
    lullTimer: null,
    lullStopped: true,
    announceTimer: null,
    yawning: new Set(),
    lockOpen: false,
    lockEl: null,
    inited: false,
  };

  /* -------------------------------------------------------------- 小工具 */
  function settingsMin() {
    const v = Number(C.state.settings.sleepTimerMin) || 0;
    return [10, 15, 20].includes(v) ? v : 0;
  }
  function now() { return Date.now(); }
  function fmt(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function sfx(name) {
    try { const A = window.AudioKit; if (A && typeof A[name] === 'function') A[name](); } catch (e) {}
  }
  function haptic() {
    try { if (C && C.haptic) C.haptic(); } catch (e) {}
  }
  /** 唔阻住小朋友操作嘅小提示（浮喺 badge 附近） */
  function miniToast(text, ms) {
    let el = document.getElementById('sleep-mini-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sleep-mini-toast';
      el.className = 'sleep-mini-toast';
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), ms || 2600);
  }

  /* ---------------------------------------------------- sessionStorage 存取 */
  function readDeadline() {
    try {
      const raw = sessionStorage.getItem(KEY);
      const n = raw ? Number(raw) : 0;
      return Number.isFinite(n) && n > 0 ? n : 0;
    } catch (e) { return 0; }
  }
  function writeDeadline(ts) {
    try {
      if (ts > 0) sessionStorage.setItem(KEY, String(ts));
      else sessionStorage.removeItem(KEY);
    } catch (e) {}
  }

  /* ------------------------------------------------------------- badge UI */
  function updateBadge() {
    const el = document.getElementById('home-sleep-badge');
    if (!el) return;
    if (!S.deadline || S.sleeping || S.remainingMs <= 0 || settingsMin() <= 0) {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      return;
    }
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    const txt = fmt(S.remainingMs);
    let span = el.querySelector('.hsb-text');
    if (!span) { el.textContent = '🌙 ' + txt; }
    else { span.textContent = txt; }
    el.classList.toggle('soon', S.remainingMs <= 60000);
  }

  /* ------------------------------------------------------ 計時器核心 */
  function clearTick() {
    if (S.intervalId) { clearInterval(S.intervalId); S.intervalId = null; }
  }
  function startTick() {
    if (S.intervalId) return;
    S.intervalId = setInterval(recalc, TICK_MS);
  }
  function stopAnnounce() {
    if (S.announceTimer) { clearTimeout(S.announceTimer); S.announceTimer = null; }
  }

  /** 重算剩返幾多；如果夠鐘就瞓覺 */
  function recalc() {
    if (S.sleeping) { updateBadge(); return; }
    if (!S.deadline) { S.remainingMs = 0; updateBadge(); return; }
    const scr = C.screen;
    if (scr === 'boot' || !scr) { updateBadge(); return; }   // 開機／未入主頁唔計
    S.remainingMs = Math.max(0, S.deadline - now());
    if (S.remainingMs <= 0) {
      S.remainingMs = 0;
      goSleep();
      return;
    }
    updateBadge();
    // 最後 30 秒：輕輕提醒一次「動物仔就嚟要瞓覺覺喇」
    if (S.remainingMs <= 30000 && !S.announceTimer) {
      S.announceTimer = setTimeout(() => {
        S.announceTimer = null;
        if (!S.sleeping && S.deadline && S.remainingMs > 0 && S.remainingMs <= 30000) {
          miniToast('🌙 動物仔就嚟要瞓覺覺喇', 2600);
          sfx('pop');
        }
      }, 0);
    }
  }

  function init() {
    const mins = settingsMin();
    let dl = readDeadline();
    if (mins > 0) {
      if (!dl) dl = now() + mins * 60000;   // 開咗計時但未開始 → 自動開始
      S.deadline = dl;
      writeDeadline(dl);
    } else {
      S.deadline = 0;
      writeDeadline(0);
    }
    S.remainingMs = S.deadline ? Math.max(0, S.deadline - now()) : 0;
    S.inited = true;
    startTick();
    updateBadge();
    // 如果有舊 deadline 已經過咗，等 boot 完先瞓覺
    if (S.deadline && S.remainingMs <= 0 && !S.sleeping) {
      setTimeout(() => {
        const scr = C.screen;
        if (!S.sleeping && S.deadline && (scr === 'boot' || !scr)) { init(); return; }
        if (!S.sleeping && S.deadline) goSleep();
      }, 1700);
    }
    return S;
  }

  /** 由設定切換計時器（分鐘），會即時重設 deadline */
  function setMinutes(min) {
    const m = [10, 15, 20].includes(Number(min)) ? Number(min) : 0;
    C.state.settings.sleepTimerMin = m;
    C.save();
    if (m <= 0) { stopInternal(); return S; }
    S.deadline = now() + m * 60000;
    writeDeadline(S.deadline);
    S.remainingMs = m * 60000;
    S.sleeping = false;
    stopAnnounce();
    stopLullaby();
    hideOverlay(true);
    startTick();
    updateBadge();
    return S;
  }

  function start(min) {
    if (min != null) {
      const m = Number(min) || 0;
      if (![10, 15, 20].includes(m)) {
        // 只接受 10 / 15 / 20；其他值當作關閉
        C.state.settings.sleepTimerMin = 0;
        C.save();
        stopInternal();
        return S;
      }
      C.state.settings.sleepTimerMin = m;
      C.save();
    }
    const m = settingsMin();
    if (m <= 0) { stopInternal(); return S; }
    S.deadline = now() + m * 60000;
    writeDeadline(S.deadline);
    S.remainingMs = m * 60000;
    S.sleeping = false;
    stopAnnounce();
    stopLullaby();
    hideOverlay(true);
    startTick();
    updateBadge();
    return S;
  }

  function stopInternal() {
    S.deadline = 0;
    S.remainingMs = 0;
    S.sleeping = false;
    writeDeadline(0);
    clearTick();
    startTick();
    stopLullaby();
    stopAnnounce();
    updateBadge();
  }

  /** 停止計時（並把 settings.sleepTimerMin 設 0） */
  function stop() {
    C.state.settings.sleepTimerMin = 0;
    C.save();
    stopInternal();
    return S;
  }

  /** 重設：計時器停止並隱藏瞓覺畫面（「今日休息」用） */
  function reset() {
    hideOverlay();
    stopLullaby();
    stopAnnounce();
    C.state.settings.sleepTimerMin = 0;
    C.save();
    S.deadline = 0;
    S.remainingMs = 0;
    S.sleeping = false;
    writeDeadline(0);
    clearTick();
    startTick();
    updateBadge();
    return S;
  }

  /** 續鐘（分鐘）— 瞓覺畫面會慢慢淡出，返去玩 */
  function extend(min) {
    const m = [5, 10, 15, 20].includes(Number(min)) ? Number(min) : 5;
    S.sleeping = false;
    S.deadline = now() + m * 60000;
    writeDeadline(S.deadline);
    S.remainingMs = m * 60000;
    stopLullaby();
    stopAnnounce();
    hideOverlay();
    // 如果設定原本係關閉（0），續鐘後照樣用新 deadline；下次觸發後一樣可以再續
    startTick();
    updateBadge();
    miniToast('🌙 幫你延長咗 ' + m + ' 分鐘', 2400);
    sfx('pop');
    return S;
  }

  function getRemainingMs() {
    if (S.deadline && !S.sleeping) S.remainingMs = Math.max(0, S.deadline - now());
    return Math.max(0, S.remainingMs);
  }
  function setRemainingMs(ms) {
    const v = Math.max(0, Number(ms) || 0);
    S.remainingMs = v;
    if (v <= 0) {
      S.deadline = 0;
      writeDeadline(0);
      if (!S.sleeping && S.inited) goSleep();
      else updateBadge();
      return S;
    }
    S.deadline = now() + v;
    writeDeadline(S.deadline);
    S.sleeping = false;
    startTick();
    updateBadge();
    return S;
  }
  function isSleeping() { return !!S.sleeping; }

  /* ------------------------------------------------------------ 瞓覺流程 */
  function stopLullaby() {
    S.lullStopped = true;
    if (S.lullTimer) { clearTimeout(S.lullTimer); S.lullTimer = null; }
  }

  function pickBedtimeAnimals() {
    const out = [];
    const seen = new Set();
    const data = window.ANIMAL_DATA || [];
    const hasArt = (id) => {
      try { return !!(window.Art && window.Art.animal) && (window.Art.ANIMALS || []).includes(id); } catch (e) { return false; }
    };
    const recOf = (id) => (C.state.progress.collected && C.state.progress.collected[id]) || null;
    const favorites = (C.state.progress.islandFavorites || []).filter((id) => hasArt(id));
    const collected = Object.keys(C.state.progress.collected || {}).filter((id) => hasArt(id));
    // 1) 最愛
    shuffle(favorites).forEach((id) => { if (out.length < 4 && !seen.has(id)) { seen.add(id); out.push(id); } });
    // 2) 已解鎖：最常餵／最多星先瞓覺
    shuffle(collected).sort((a, b) => {
      const ra = recOf(a) || {}, rb = recOf(b) || {};
      return ((rb.times || 0) + (rb.stars || 0)) - ((ra.times || 0) + (ra.stars || 0));
    }).forEach((id) => { if (out.length < 4 && !seen.has(id)) { seen.add(id); out.push(id); } });
    // 3) 預設兔仔、熊、狐狸、企鵝（揀有圖嘅先）
    const presets = FALLBACK_ANIMALS.concat(data.map((a) => a.id));
    for (const id of presets) {
      if (out.length >= 4) break;
      if (seen.has(id) || !hasArt(id)) continue;
      seen.add(id);
      out.push(id);
    }
    while (out.length < 4) out.push(FALLBACK_ANIMALS[out.length % FALLBACK_ANIMALS.length]);
    return out.slice(0, 4);
  }

  function animalArtHtml(id) {
    try {
      if (window.Art && window.Art.animal && (window.Art.ANIMALS || []).includes(id)) return window.Art.animal(id);
    } catch (e) {}
    return `<span class="sleep-art-fb" aria-hidden="true">${ANIMAL_FALLBACK_EMOJI[id] || '🐾'}</span>`;
  }
  function animalLabel(id) {
    const a = (window.ANIMAL_DATA || []).find((x) => x.id === id);
    if (!a) return '';
    try { return C.animalName(a); } catch (e) { return a.zh || ''; }
  }

  function buildOverlay() {
    let ov = document.getElementById('sleep-overlay');
    if (ov) { S.overlay = ov; return ov; }
    ov = document.createElement('div');
    ov.id = 'sleep-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', '動物瞓覺時間');
    ov.hidden = true;
    ov.innerHTML = `
      <div class="sleep-stars" aria-hidden="true"></div>
      <div class="sleep-moon" aria-hidden="true">
        <svg viewBox="0 0 200 200" class="sleep-moon-svg">
          <defs>
            <radialGradient id="slMoonGrad" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stop-color="#fff8d6"/>
              <stop offset="55%" stop-color="#ffe9a8"/>
              <stop offset="100%" stop-color="#f6c860"/>
            </radialGradient>
          </defs>
          <circle cx="100" cy="100" r="94" fill="#ffe9a8" opacity="0.16" class="slm-halo"/>
          <path d="M128 26 A74 74 0 1 0 170 122 A58 58 0 1 1 128 26 Z" fill="url(#slMoonGrad)"/>
        </svg>
      </div>
      <div class="sleep-bed-row" id="sleep-bed-row"></div>
      <p class="sleep-msg">${C.escapeHtml(BEDTIME_TEXT)}</p>
      <button type="button" class="sleep-unlock-btn" id="sleep-unlock-btn">家長解鎖 🌙</button>
    `;
    document.body.appendChild(ov);
    S.overlay = ov;
    const row = ov.querySelector('#sleep-bed-row');
    const animals = pickBedtimeAnimals();
    row.innerHTML = animals.map((id, i) => {
      const q = QUILT_COLORS[(i * 2 + rndInt(0, 2)) % QUILT_COLORS.length];
      const q2 = QUILT_COLORS[(i * 2 + 3) % QUILT_COLORS.length];
      return `<div class="sleep-bed" style="--d:${(i * 0.28).toFixed(2)}s;--q:${q};--q2:${q2};--tilt:${(i % 2 ? 1 : -1) * rndInt(2, 5)}deg" data-id="${id}">
          <span class="sleep-yawning" aria-hidden="true">🥱</span>
          <div class="sleep-animal">${animalArtHtml(id)}</div>
          <div class="sleep-quilt" aria-hidden="true"></div>
          <span class="sleep-zzz" aria-hidden="true">💤</span>
          <span class="sleep-nm">${C.escapeHtml(animalLabel(id))}</span>
        </div>`;
    }).join('');
    const unlock = ov.querySelector('#sleep-unlock-btn');
    if (unlock) unlock.addEventListener('click', () => { sfx('tap'); openLock(); });
    return ov;
  }

  function buildStars(ov) {
    const box = ov.querySelector('.sleep-stars');
    if (!box) return;
    let html = '';
    for (let i = 0; i < 34; i++) {
      const size = 2 + Math.random() * 3.5;
      html += `<i style="left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 60).toFixed(2)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;animation-delay:${(Math.random() * 3).toFixed(2)}s;animation-duration:${(2 + Math.random() * 2.4).toFixed(2)}s"></i>`;
    }
    box.innerHTML = html;
  }

  function showOverlay() {
    const ov = buildOverlay();
    if (!ov) return;
    buildStars(ov);
    // 重新開始錯開嘅「打呵欠 → 瞓覺」節奏
    ov.classList.remove('show', 'sleep-ready');
    $$('.sleep-bed', ov).forEach((b) => b.classList.remove('yawning'));
    ov.hidden = false;
    ov.setAttribute('aria-hidden', 'false');
    void ov.offsetWidth; // 強制 reflow，令淡入一定觸發
    requestAnimationFrame(() => {
      ov.classList.add('show');
      setTimeout(() => ov.classList.add('sleep-ready'), 300);
    });
    // 錯開每隻動物打呵欠
    S.yawning.clear();
    $$('.sleep-bed', ov).forEach((bed, i) => {
      setTimeout(() => {
        if (!S.sleeping) return;
        bed.classList.add('yawning');
        S.yawning.add(i);
      }, 1400 + i * 700);
    });
  }

  function hideOverlay(instant) {
    const ov = S.overlay || document.getElementById('sleep-overlay');
    if (!ov) return;
    ov.classList.remove('show');
    if (instant) {
      ov.hidden = true;
      ov.setAttribute('aria-hidden', 'true');
      ov.classList.remove('sleep-ready');
      return;
    }
    setTimeout(() => {
      if (S.sleeping) return;
      ov.hidden = true;
      ov.setAttribute('aria-hidden', 'true');
      ov.classList.remove('sleep-ready');
    }, FADE_MS + 140);
  }

  function playLullabyLoop() {
    if (S.lullStopped || !S.sleeping) return;
    sfx('lullaby');
    S.lullTimer = setTimeout(() => playLullabyLoop(), LULLABY_MS);
  }

  function goSleep() {
    if (S.sleeping) return;
    S.sleeping = true;
    S.remainingMs = 0;
    updateBadge();
    stopAnnounce();
    // 停音樂＋語音
    try { if (window.Music && window.Music.stop) window.Music.stop(); } catch (e) {}
    try { if (window.AudioKit && window.AudioKit.stop) window.AudioKit.stop(); } catch (e) {}
    try { if (window.AudioKit && window.AudioKit.stopAmbient) window.AudioKit.stopAmbient(); } catch (e) {}
    showOverlay();
    // 蚊蚊歌（循環）＋ 溫柔講晚安
    S.lullStopped = false;
    setTimeout(() => { if (S.sleeping) playLullabyLoop(); }, 900);
    setTimeout(() => {
      if (!S.sleeping) return;
      try { window.AudioKit && window.AudioKit.say && window.AudioKit.say(BEDTIME_SPEAK, { rate: 0.85, lang: 'zh-HK' }); } catch (e) {}
    }, 1900);
  }

  function triggerNow() {
    S.deadline = S.deadline || now();
    if (!S.sleeping) { S.remainingMs = 0; goSleep(); }
    return S;
  }

  /* ---------------------------------------------------------- 家長算術鎖 */
  function makeMathLock() {
    const a = rndInt(3, 9), b = rndInt(3, 9);
    const ans = a + b;
    const opts = new Set([ans]);
    while (opts.size < 4) {
      const v = ans + rndInt(-4, 4);
      if (v > 1) opts.add(v);
    }
    return { q: `${a} + ${b} = ?`, ans, list: shuffle(Array.from(opts)) };
  }

  function renderLock(el) {
    const m = makeMathLock();
    el.innerHTML = `
      <div class="popup-card sl-lock-card">
        <div class="sl-lock-head">
          <span class="sl-lock-ico" aria-hidden="true">🔒🌙</span>
          <h3>家長解鎖</h3>
          <p>請家長答啱呢條數，就可以延長玩嘅時間：</p>
        </div>
        <div class="lock-q sl-lock-q">${m.q}</div>
        <div class="lock-options sl-lock-opts">
          ${m.list.map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}
        </div>
        <button type="button" class="btn ghost sl-lock-cancel" data-cancel>返去瞓覺 🌙</button>
      </div>`;
    el.classList.remove('in');
    requestAnimationFrame(() => el.classList.add('in'));
    el.querySelectorAll('.sl-lock-opts button').forEach((b) => {
      b.addEventListener('click', () => {
        sfx('tap');
        if (Number(b.dataset.n) === m.ans) {
          sfx('correct');
          renderChoices(el);
        } else {
          sfx('wrong');
          b.classList.add('sl-shake');
          setTimeout(() => { if (el.isConnected) renderLock(el); }, 280);
        }
      });
    });
    const cancel = el.querySelector('[data-cancel]');
    if (cancel) cancel.addEventListener('click', () => closeLock());
  }

  function renderChoices(el) {
    el.innerHTML = `
      <div class="popup-card sl-lock-card sl-choice-card">
        <div class="sl-lock-head">
          <span class="sl-lock-ico" aria-hidden="true">🌙✨</span>
          <h3>動物仔瞓多一陣定係今日休息？</h3>
          <p>揀一個選項：</p>
        </div>
        <div class="sl-choice-list">
          <button type="button" class="sl-choice-btn primary" data-ext="5">⏱️ 延長 5 分鐘</button>
          <button type="button" class="sl-choice-btn primary" data-ext="10">⏱️ 延長 10 分鐘</button>
          <button type="button" class="sl-choice-btn rest" data-rest="1">😴 今日休息／重設</button>
        </div>
        <button type="button" class="btn ghost sl-lock-cancel" data-cancel>返去瞓覺 🌙</button>
      </div>`;
    el.querySelectorAll('[data-ext]').forEach((b) => {
      b.addEventListener('click', () => {
        const min = Number(b.dataset.ext) || 5;
        sfx('tap');
        closeLock(true);
        extend(min);
      });
    });
    const rest = el.querySelector('[data-rest]');
    if (rest) rest.addEventListener('click', () => {
      sfx('tap');
      closeLock(true);
      reset();
      miniToast('今日休息，聽日再玩啦 🌙', 2800);
      sfx('pop');
    });
    const cancel = el.querySelector('[data-cancel]');
    if (cancel) cancel.addEventListener('click', () => closeLock());
  }

  function openLock() {
    if (S.lockEl && S.lockEl.isConnected) { renderLock(S.lockEl); return S.lockEl; }
    const el = document.createElement('div');
    el.id = 'sleep-lock';
    el.className = 'sl-lock';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '家長解鎖');
    document.body.appendChild(el);
    S.lockOpen = true;
    S.lockEl = el;
    renderLock(el);
    return el;
  }

  function closeLock() {
    const el = S.lockEl || document.getElementById('sleep-lock');
    if (el) {
      el.classList.remove('in');
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 220);
    }
    S.lockOpen = false;
    S.lockEl = null;
  }

  /* ----------------------------------------------------- 初始化 */
  function boot() {
    // 等 settings load 完先 init
    setTimeout(() => {
      try { init(); } catch (e) { console.warn('[SleepTimer] init failed', e); }
    }, 80);
    window.addEventListener('focus', () => { if (S.inited && !S.sleeping) recalc(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && S.inited && !S.sleeping) recalc();
    });
  }

  window.SleepTimer = {
    init,
    start,
    stop,
    reset,
    setMinutes,
    triggerNow,
    setRemainingMs,
    getRemainingMs,
    extend,
    isSleeping,
    openLock,
    get deadline() { return S.deadline; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
