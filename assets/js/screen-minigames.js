/* =========================================================================
 *  screen-minigames.js — v3.0 新小遊戲（Mode G / H / I）
 *
 *   G（bubble） 🫧 戳泡泡認字  ：聽詞語 → 喺 4 個彩虹泡泡入面揀返張圖
 *   H（memory） 🃏 翻翻配對卡   ：2×2（圖 ↔ 圖） → 2×3（圖 ↔ 詞）3D 卡翻配對
 *   I（balloon）🎙️ 開口吹氣球   ：讀字詞 → 麥克風音量（100% 本機）吹大氣球，
 *                                  另外有超大「💨 幫手吹」掣，唔使麥克風都玩得！
 *
 *  對外：window.MiniGames = { start(mode, opts), currentMode }
 *  註冊：screen 'minigame'（leave 清乾淨所有計時器／麥克風）
 *  設計：零紅叉、零扣分、超大觸控目標（≥56px）、全部本機、無外部資源。
 *  樣式：assets/css/v3-visuals.css 第 6 節（class 一套過）。
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, shuffle, clamp } = C;

  const A = () => window.AudioKit || {};

  /* ------------------------------------------------------------------ 狀態 */
  const S = {
    mode: 'G',        // G | H | I
    total: 5,
    idx: 0,
    round: 0,
    locked: false,
    running: false,
    done: false,
    queue: [],
    cur: null,        // 今題嘅資料
    tries: 0,         // 今題錯過幾多次
    correctFirst: 0,
    solved: 0,
    fruitsEarned: 0,
    coinsEarned: 0,
    roundSeq: 0,      // 每題／每關遞增，防止舊 callback 亂入
  };
  let timers = [];
  let token = 0;     // 每次開始／離開都加一，防止舊 async 影響新局

  function later(fn, ms) {
    const id = setTimeout(() => { timers = timers.filter((x) => x !== id); fn(); }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  /* ------------------------------------------------------------------ 工具 */
  const isEnText = () => C.state.settings.textLang === 'en';
  const isEnSpeak = () => C.state.settings.speakLang === 'en';
  function esc(s) { return C.escapeHtml(s == null ? '' : s); }

  /** 顯示用字（跟 textLang：zh / zhs / en） */
  function wordOf(it) {
    if (!it) return '';
    if (isEnText()) return it.en || it.zh || '';
    return C.zh(it.zh || it.yue || '');
  }
  /** 讀音用字（跟 speakLang） */
  function speakTextOf(it) {
    if (!it) return '';
    if (isEnSpeak()) return it.en || it.zh || '';
    if (C.state.settings.speakLang === 'man') return C.zh(it.zh || '');
    return it.yue || it.zh || '';
  }
  /** 發音 key：家庭卡 fam/<id>／動物 a/<id>/<lang>／詞彙 v/<topicId>/<index>/<lang> */
  function audioKey(it, lang) {
    if (!it) return '';
    if (it.familyId) return 'fam/' + it.familyId;
    if (it.art && typeof it.art === 'string' && it.art.indexOf('animal:') === 0) {
      return 'a/' + it.art.slice(7) + '/' + lang;
    }
    if (it.topicId == null || it.index == null) return '';
    return 'v/' + it.topicId + '/' + it.index + '/' + lang;
  }
  function statKeyOf(it) { return it.topicId + ':' + it.index; }

  /** 讀出詞語（跟 speakLang） */
  function playWord(it) {
    if (!it) return Promise.resolve();
    const lang = C.state.settings.speakLang || 'yue';
    const key = audioKey(it, lang);
    const txt = speakTextOf(it);
    if (!key || !txt) return Promise.resolve();
    try {
      const p = A().play(key, { fallbackText: txt, rate: C.state.settings.rate });
      return Promise.resolve(p).catch(() => {});
    } catch (e) { return Promise.resolve(); }
  }

  /** 講一句（跟 textLang／speakLang） */
  function sayZh(text) {
    if (!text) return Promise.resolve();
    const txt = C.zh(text);
    const lang = C.state.settings.speakLang || 'yue';
    const tts = lang === 'en' ? 'en-US' : lang === 'man' ? 'zh-CN' : 'zh-HK';
    try { return Promise.resolve(A().say(txt, { lang: tts, rate: 0.92 })).catch(() => {}); }
    catch (e) { return Promise.resolve(); }
  }

  /** 大圖（家庭相片／AI 圖／手繪 SVG） */
  function picHtml(it) {
    if (it && it.photoDataUrl) {
      return `<img class="mg-photo" src="${esc(it.photoDataUrl)}" alt="${esc(wordOf(it))}" draggable="false" />`;
    }
    try { if (window.Art && window.Art.item) return window.Art.item(it); } catch (e) {}
    return '<span class="mg-art-fb">🖼️</span>';
  }

  /* ------------------------------------------------------------ 題庫（有圖） */
  function topicsForGame() {
    let ts = [];
    try { ts = (window.LearnGame && window.LearnGame.activeTopics ? window.LearnGame.activeTopics() : []) || []; } catch (e) { ts = []; }
    if (!ts.length) {
      try { ts = (window.LearnGame && window.LearnGame.allTopics ? window.LearnGame.allTopics() : []) || []; } catch (e) { ts = []; }
    }
    return ts;
  }
  function flatten(topics) {
    const out = [];
    (topics || []).forEach((t) => {
      if (!t || !Array.isArray(t.items)) return;
      t.items.forEach((it, i) => {
        if (!it || it.zhOnly || t.zhOnly) return; // 量詞等冇圖，跳過
        if (!it.zh && !it.en) return;
        out.push(Object.assign({}, it, { topicId: t.id, topicZh: t.zh, index: i }));
      });
    });
    return out;
  }
  /** 圖片身份：避開「同一張圖唔小心出現兩次」 */
  function picId(it) {
    if (!it) return '';
    return (it.topicId != null ? it.topicId : '?') + '/' + it.index;
  }
  /** 揀 n 個唔重複（同名／同圖）嘅詞 */
  function pickDistinct(pool, n, seed) {
    const out = [];
    const usedWord = new Set();
    const usedPic = new Set();
    const pass = (strict) => {
      for (const it of shuffle(pool)) {
        if (out.length >= n) return;
        const w = wordOf(it).toLowerCase();
        const pid = picId(it);
        if (seed && it.topicId === seed.topicId && it.index === seed.index) continue;
        if (strict && seed && seed.family && it.family && it.family === seed.family) continue;
        if (usedWord.has(w) || usedPic.has(pid)) continue;
        usedWord.add(w);
        usedPic.add(pid);
        out.push(it);
      }
    };
    pass(true);
    if (out.length < n) pass(false);
    return out;
  }
  function nextTarget() {
    if (!S.queue.length) S.queue = shuffle(flatten(topicsForGame()));
    return S.queue.pop() || null;
  }
  /** 為目標詞搵 n 個唔同圖／唔同字嘅干擾項：同主題優先 → 所有題庫 → 動物圖鑑 */
  function distractorsFor(target, n) {
    const topics = topicsForGame();
    const all = flatten(topics);
    const pool = [];
    const push = (arr) => {
      for (const it of arr || []) {
        if (!pool.some((x) => x.topicId === it.topicId && x.index === it.index)) pool.push(it);
      }
    };
    push([target]);
    if (target.topicId && target.topicId !== 'zoo') {
      const same = topics.find((t) => t.id === target.topicId);
      push(shuffle(same ? flatten([same]) : []));
      push(shuffle(all.filter((it) => it.topicId === target.topicId)));
    }
    push(shuffle(all));
    let out = pickDistinct(pool, n, target);
    if (out.length < n) {
      // 題庫極細嘅後備：同主題順序補夠數
      const have = new Set(out.map((x) => x.topicId + ':' + x.index));
      for (const it of shuffle(pool)) {
        if (out.length >= n) break;
        if (have.has(it.topicId + ':' + it.index)) continue;
        have.add(it.topicId + ':' + it.index);
        out.push(it);
      }
    }
    if (out.length < n) {
      let zoo = [];
      try { if (typeof window.buildAnimalTopic === 'function') zoo = flatten([window.buildAnimalTopic()]); } catch (e) { zoo = []; }
      const extra = pickDistinct(zoo.concat(pool), n, target);
      if (extra.length > out.length) out = extra;
    }
    return out;
  }
  /** 4 個選項（目標 + 3 干擾），隨機撈亂 */
  function optionsFor(target, n) {
    const d = distractorsFor(target, n - 1);
    const arr = [target, ...d];
    if (arr.length < n) {
      const more = shuffle(flatten(topicsForGame())).filter((it) => !arr.some((x) => x.topicId === it.topicId && x.index === it.index));
      for (const m of more) { if (arr.length >= n) break; arr.push(m); }
    }
    return shuffle(arr);
  }

  /* ------------------------------------------------------------ 共用 render */
  function setDots(done, total, showNow) {
    const dots = $('#mg-dots');
    if (!dots) return;
    dots.innerHTML = '';
    const n = Math.max(1, total);
    for (let i = 0; i < n; i++) {
      const d = document.createElement('i');
      const isNow = i === done && showNow !== false && done < total;
      d.className = 'qp-dot' + (i < done ? ' done' : isNow ? ' now' : '');
      dots.appendChild(d);
    }
  }
  function stage() { return $('#mg-stage'); }
  function refreshCoinBars() {
    try { if (window.Profile && window.Profile.refreshCoinBars) window.Profile.refreshCoinBars(true); } catch (e) {}
    const n = Number(C.state.progress.coins) || 0;
    $$('[data-coin-val]').forEach((el) => { el.textContent = n; });
  }
  function refreshFruitBars() {
    try { if (window.Profile && window.Profile.refreshFruitBars) window.Profile.refreshFruitBars(true); } catch (e) {}
  }
  function reward(fruit, coin, silent) {
    S.fruitsEarned += fruit || 0;
    S.coinsEarned += coin || 0;
    try { if (window.Profile && window.Profile.addFruits) window.Profile.addFruits(fruit || 0, true); } catch (e) {}
    try { if (window.Profile && window.Profile.addCoins) window.Profile.addCoins(coin || 0, true); } catch (e) {}
    refreshFruitBars();
    refreshCoinBars();
    if (!silent) { try { A().coin(); } catch (e) {} }
  }
  /** 飄出 +🍎 +🪙 */
  function floatScore(x, y, text) {
    const f = document.createElement('div');
    f.className = 'fly-score mg-float';
    f.textContent = text;
    f.style.left = (x == null ? window.innerWidth / 2 : x) + 'px';
    f.style.top = (y == null ? window.innerHeight / 2 : y) + 'px';
    f.style.position = 'fixed';
    document.body.appendChild(f);
    setTimeout(() => { try { f.remove(); } catch (e) {} }, 1150);
  }
  function popFloatAt(anchor, text) {
    if (!anchor || !anchor.getBoundingClientRect) { floatScore(null, null, text); return; }
    const r = anchor.getBoundingClientRect();
    floatScore(r.left + r.width / 2, r.top + 4, text);
  }
  /** 星星／彩紙爆開（零外部圖，全 CSS） */
  function burstStars(host, x, y, count, colors) {
    if (!host) return;
    const layer = document.createElement('div');
    layer.className = 'mg-burst';
    layer.style.left = (x == null ? '50%' : x + 'px');
    layer.style.top = (y == null ? '50%' : y + 'px');
    const n = count || 14;
    const cols = colors || ['#ffd166', '#ff6b9d', '#7c4dff', '#3ddc97', '#4cc9f0', '#ffb703'];
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'mg-burst-p';
      if (i % 3 === 0 || i % 3 === 1) { s.textContent = i % 3 === 0 ? '✨' : '⭐'; s.classList.add('star'); }
      else { s.style.background = cols[i % cols.length]; s.classList.add('dot'); }
      const a = (360 / n) * i + (Math.random() * 18 - 9);
      const dist = 60 + Math.random() * 80;
      s.style.setProperty('--a', a + 'deg');
      s.style.setProperty('--d', dist + 'px');
      s.style.animationDelay = (Math.random() * 70) + 'ms';
      layer.appendChild(s);
    }
    host.appendChild(layer);
    setTimeout(() => { try { layer.remove(); } catch (e) {} }, 1000);
  }
  function setFeedback(text, kind) {
    const fb = $('#mg-feedback');
    if (!fb) return;
    fb.textContent = text || '';
    fb.className = 'mg-feedback' + (text ? ' show ' + (kind || '') : '');
  }
  /** 模式設定：背景色 class + 模式嗰套 */
  function setModeClass(m) {
    const scr = document.getElementById('screen-minigame');
    if (!scr) return;
    scr.classList.remove('mg-mode-g', 'mg-mode-h', 'mg-mode-i');
    scr.classList.add(m === 'H' ? 'mg-mode-h' : m === 'I' ? 'mg-mode-i' : 'mg-mode-g');
    scr.dataset.mode = m;
  }

  /* ========================================================================
   *  Mode G — 🫧 戳泡泡認字
   * ======================================================================== */
  const BUBBLE_COLORS = [
    { a: '#ffd1e8', b: '#ff9ecb', c: '#ff6b9d' },
    { a: '#d4f0ff', b: '#8fd8ff', c: '#4cc9f0' },
    { a: '#e6dcff', b: '#c7a8ff', c: '#9d6bff' },
    { a: '#d9ffe9', b: '#8ef0c0', c: '#3ddc97' },
    { a: '#fff0c2', b: '#ffe07a', c: '#ffb703' },
    { a: '#ffe0cf', b: '#ffb38a', c: '#ff8a4c' },
  ];

  function gStart() {
    S.total = 5;
    S.idx = 0;
    S.queue = [];
    S.mode = 'G';
    setModeClass('G');
    const st = stage();
    if (!st) return;
    st.innerHTML = `
      <div class="mg-head mg-top-bubble">
        <button type="button" class="mg-replay" id="mg-replay" aria-label="再聽一次">
          <span class="mg-replay-ico">🔊</span>
          <span class="mg-replay-txt">聽一聽，戳邊個泡泡？</span>
          <span class="mg-replay-ring"></span>
        </button>
      </div>
      <div class="mg-feedback" id="mg-feedback" aria-live="polite"></div>
      <div class="mg-bubble-field" id="mg-bubbles"></div>`;
    const replay = $('#mg-replay', st);
    if (replay) replay.addEventListener('click', () => gReplay());
    gRound();
  }

  function gRound() {
    if (!S.running || S.done) return;
    const target = nextTarget();
    if (!target) { mgFinish(); return; }
    S.cur = { target, options: [] };
    S.tries = 0;
    S.locked = false;
    setDots(S.idx, S.total);
    const box = $('#mg-bubbles');
    setFeedback('');
    if (!box) return;
    const opts = optionsFor(target, 4);
    S.cur.options = opts;
    const roundId = ++S.roundSeq;
    box.innerHTML = '';
    const cols = shuffle(BUBBLE_COLORS);
    opts.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mg-bubble';
      b.dataset.idx = String(i);
      b.style.setProperty('--bd', (i * 0.55 + 0.2).toFixed(2) + 's');
      b.style.setProperty('--b-a', cols[i % cols.length].a);
      b.style.setProperty('--b-b', cols[i % cols.length].b);
      b.style.setProperty('--b-c', cols[i % cols.length].c);
      b.innerHTML = `<span class="mg-bub-fx" aria-hidden="true"></span>
        <span class="mg-bub-in">
          <span class="mg-bub-art">${picHtml(it)}</span>
          <span class="mg-bubble-label${isEnText() ? ' en' : ''}">${esc(wordOf(it))}</span>
        </span>`;
      b.setAttribute('aria-label', wordOf(it));
      b.addEventListener('click', () => gChoose(b, it, roundId));
      box.appendChild(b);
    });
    // 預載今題語音
    try {
      const keys = opts.map((it) => audioKey(it, C.state.settings.speakLang || 'yue')).filter(Boolean);
      if (A().preload) A().preload(keys, 4);
    } catch (e) {}
    // 等入場動畫先讀
    const tk = token;
    later(() => { if (tk === token && S.cur && S.roundSeq === roundId) gPrompt(true); }, 480);
  }

  function gPrompt(sound) {
    if (!S.cur) return;
    if (sound) playWord(S.cur.target);
    const replay = $('#mg-replay');
    if (replay) {
      replay.classList.remove('playing');
      void replay.offsetWidth;
      replay.classList.add('playing');
      later(() => { if (replay) replay.classList.remove('playing'); }, 1400);
    }
  }
  function gReplay() {
    if (!S.cur || S.locked) return;
    try { A().tap(); } catch (e) {}
    gPrompt(true);
  }

  function gChoose(btn, it, roundId) {
    if (!S.cur || S.roundSeq !== roundId || S.locked) return;
    const target = S.cur.target;
    const right = it.topicId === target.topicId && it.index === target.index && it.zh === target.zh;
    try { C.haptic(); } catch (e) {}
    if (right) {
      S.locked = true;
      const first = S.tries === 0;
      const gained = first ? 2 : 1;
      S.correctFirst += first ? 1 : 0;
      S.solved++;
      try { C.recordItem(statKeyOf(target), true); } catch (e) {}
      try { A().bubblePop(); } catch (e) {}
      try { A().correct(); } catch (e) {}
      $$('#mg-bubbles .mg-bubble').forEach((el) => {
        if (el === btn) el.classList.add('pop', 'correct');
        else if (el.classList.contains('hint-glow')) { el.classList.add('dim'); el.classList.remove('hint-glow'); }
      });
      const host = $('#mg-bubbles') || btn.parentElement;
      const r = btn.getBoundingClientRect();
      const hr = host ? host.getBoundingClientRect() : { left: 0, top: 0 };
      burstStars(host, r.left + r.width / 2 - hr.left, r.top + r.height / 2 - hr.top, 16);
      setFeedback('啱喇！+' + gained + ' 🍎' + (first ? ' +2 🪙' : ''), 'good');
      reward(gained, first ? 2 : 0);
      popFloatAt(btn, '+' + gained + ' 🍎' + (first ? '  +2 🪙' : ''));
      later(() => playWord(target), 280);
      const tk = token;
      later(() => {
        if (tk !== token) return;
        S.idx++;
        if (S.idx >= S.total) mgFinish();
        else gRound();
      }, 900);
      return;
    }
    // 溫柔：唔係呢個喎，再聽一次！（零紅叉）
    S.tries++;
    try { A().wrong(); } catch (e) {}
    btn.classList.remove('wobble');
    void btn.offsetWidth;
    btn.classList.add('wobble');
    later(() => { try { btn.classList.remove('wobble'); } catch (e) {} }, 700);
    setFeedback('唔係呢個喎，再聽一次！', 'hint');
    // 錯過一次：右邊泡泡溫柔發光提示
    if (S.tries >= 1) {
      $$('#mg-bubbles .mg-bubble').forEach((el) => {
        const o = S.cur.options[Number(el.dataset.idx)];
        if (o && o === target) el.classList.add('hint-glow');
      });
    }
    later(() => { if (S.cur && S.roundSeq === roundId && !S.locked) gPrompt(true); }, 420);
  }

  /* ========================================================================
   *  Mode H — 🃏 翻翻配對卡
   * ======================================================================== */
  function hStart() {
    S.mode = 'H';
    S.round = 0;
    S.queue = [];
    S.total = 2;
    setModeClass('H');
    const st = stage();
    if (!st) return;
    st.innerHTML = `
      <div class="mg-head mg-top-memory">
        <div class="mg-mem-head">
          <span class="mg-mem-round" id="mg-mem-round">第 1 關</span>
          <span class="mg-mem-sub" id="mg-mem-sub">2 對圖卡</span>
        </div>
      </div>
      <div class="mg-feedback" id="mg-feedback" aria-live="polite"></div>
      <div class="mg-mem-grid" id="mg-mem-grid"></div>`;
    hRound();
  }

  /** pairMode：'pic'（圖 ↔ 圖）或 'word'（圖 ↔ 詞） */
  function hRound() {
    if (!S.running || S.done) return;
    const pairCount = S.round === 0 ? 2 : 3;
    const pairMode = S.round === 0 ? 'pic' : 'word';
    const cols = S.round === 0 ? 2 : 3;
    S.cur = { cards: [], flipped: [], matched: 0, pairCount, pairMode, _lockFlip: false };
    S.locked = false;
    const roundId = ++S.roundSeq;
    setDots(S.round, S.total);
    setFeedback('');
    const grid = $('#mg-mem-grid');
    const rt = $('#mg-mem-round');
    const rs = $('#mg-mem-sub');
    if (rt) rt.textContent = '第 ' + (S.round + 1) + ' 關';
    if (rs) rs.textContent = pairMode === 'pic' ? (pairCount + ' 對圖卡') : (pairCount + ' 對圖詞卡');
    if (!grid) return;
    // 揀 pairCount 個唔同嘅詞
    const targets = [];
    let guard = 0;
    while (targets.length < pairCount && guard++ < 60) {
      const t = nextTarget();
      if (!t) break;
      if (targets.some((x) => wordOf(x).toLowerCase() === wordOf(t).toLowerCase())) continue;
      if (targets.some((x) => x.topicId === t.topicId && x.index === t.index)) continue;
      targets.push(t);
    }
    if (targets.length < pairCount) {
      // 題庫太細：用動物圖鑑補
      try {
        const zoo = typeof window.buildAnimalTopic === 'function' ? flatten([window.buildAnimalTopic()]) : [];
        for (const z of shuffle(zoo)) {
          if (targets.length >= pairCount) break;
          if (targets.some((x) => x.topicId === z.topicId && x.index === z.index)) continue;
          if (targets.some((x) => wordOf(x).toLowerCase() === wordOf(z).toLowerCase())) continue;
          targets.push(z);
        }
      } catch (e) {}
    }
    const deck = [];
    targets.forEach((t, pi) => {
      deck.push({ pair: pi, item: t, kind: 'pic' });
      deck.push({ pair: pi, item: t, kind: pairMode === 'pic' ? 'pic' : 'word' });
    });
    const cards = shuffle(deck);
    S.cur.cards = cards;
    S.cur.flipped = [];
    S.cur.matched = 0;
    grid.className = 'mg-mem-grid cols-' + cols;
    grid.innerHTML = '';
    cards.forEach((cd, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mg-card';
      b.dataset.i = String(i);
      b.style.setProperty('--ci', (i * 70) + 'ms');
      b.setAttribute('aria-label', cd.kind === 'pic' ? wordOf(cd.item) : '字詞卡');
      let backFace = '';
      if (cd.kind === 'pic') {
        backFace = `<span class="mg-card-back"><span class="mg-card-pic">${picHtml(cd.item)}</span></span>`;
      } else {
        backFace = `<span class="mg-card-back"><span class="mg-card-txt${isEnText() ? ' en' : ''}">${esc(wordOf(cd.item))}</span></span>`;
      }
      b.innerHTML = `<span class="mg-card-inner">
          <span class="mg-card-front"><span class="mg-card-mark" aria-hidden="true">✨</span></span>
          ${backFace}
        </span>`;
      b.addEventListener('click', () => hFlip(b, i));
      grid.appendChild(b);
    });
    // 預載
    try {
      if (A().preload) A().preload(targets.map((it) => audioKey(it, C.state.settings.speakLang || 'yue')).filter(Boolean), 3);
    } catch (e) {}
    void roundId;
  }

  function hFlip(btn, i) {
    if (!S.running || S.done || !S.cur) return;
    if (S.cur._lockFlip) return; // 唔夾嘅兩張卡翻返轉之前，唔畀再翻
    const cards = S.cur.cards;
    if (!cards[i]) return;
    if (btn.classList.contains('flipped') || btn.classList.contains('matched')) return;
    if (S.cur.flipped.length >= 2) return;
    try { A().pop(); } catch (e) {}
    try { C.haptic(); } catch (e) {}
    btn.classList.add('flipped');
    S.cur.flipped.push(i);
    if (S.cur.flipped.length === 2) {
      const [a, b] = S.cur.flipped;
      const ca = cards[a], cb = cards[b];
      if (ca.pair === cb.pair) {
        // 配對成功
        const ia = $$('#mg-mem-grid .mg-card').find((el) => Number(el.dataset.i) === a);
        const ib = $$('#mg-mem-grid .mg-card').find((el) => Number(el.dataset.i) === b);
        S.cur.flipped = [];
        S.cur._lockFlip = true;
        later(() => {
          if (!S.cur) return;
          S.cur._lockFlip = false;
          [ia, ib].forEach((el) => { if (el) el.classList.add('matched'); });
          S.cur.matched++;
          S.solved++;
          try { C.recordItem(statKeyOf(ca.item), true); } catch (e) {}
          try { A().correct(); } catch (e) {}
          reward(2, 3);
          setFeedback('配對成功！+2 🍎 +3 🪙', 'good');
          const host = $('#mg-mem-grid');
          if (host && ia) {
            const hr = host.getBoundingClientRect();
            const ir = ia.getBoundingClientRect();
            burstStars(host, ir.left + ir.width / 2 - hr.left, ir.top + ir.height / 2 - hr.top, 12);
          }
          popFloatAt(ia, '+2 🍎  +3 🪙');
          playWord(ca.item);
          const roundId = S.roundSeq;
          if (S.cur.matched >= S.cur.pairCount) {
            const tk = token;
            later(() => {
              if (tk !== token || !S.cur || S.roundSeq !== roundId) return;
              S.round++;
              if (S.round >= S.total) mgFinish();
              else { try { A().star(); } catch (e) {} hRound(); }
            }, 1000);
          }
        }, 240);
      } else {
        // 唔夾：溫柔搖一搖，等 900ms 慢慢翻返轉
        const fa = $$('#mg-mem-grid .mg-card').find((el) => Number(el.dataset.i) === a);
        const fbEl = $$('#mg-mem-grid .mg-card').find((el) => Number(el.dataset.i) === b);
        [fa, fbEl].forEach((el) => { if (el) el.classList.add('wrong'); });
        setFeedback('差少少，再試下啦！', 'hint');
        const roundId = S.roundSeq;
        const tk = token;
        S.cur.flipped = [];
        S.cur._lockFlip = true;
        later(() => {
          if (tk !== token || !S.cur || S.roundSeq !== roundId) return;
          [fa, fbEl].forEach((el) => { if (el) el.classList.remove('flipped', 'wrong'); });
          S.cur._lockFlip = false;
        }, 900);
      }
    }
  }

  /* ========================================================================
   *  Mode I — 🎙️ 開口吹氣球
   * ======================================================================== */
  const BLOW_MIC = {
    stream: null, src: null, an: null, buf: null, raf: 0,
    active: false, starting: false, denied: false, level: 0,
    ctx: null, ownsCtx: false,
  };

  function micStop() {
    if (BLOW_MIC.raf) { try { cancelAnimationFrame(BLOW_MIC.raf); } catch (e) {} BLOW_MIC.raf = 0; }
    try { if (BLOW_MIC.src) BLOW_MIC.src.disconnect(); } catch (e) {}
    try { if (BLOW_MIC.stream) BLOW_MIC.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
    try { if (BLOW_MIC.ownsCtx && BLOW_MIC.ctx) BLOW_MIC.ctx.close(); } catch (e) {}
    BLOW_MIC.stream = null; BLOW_MIC.src = null; BLOW_MIC.an = null; BLOW_MIC.buf = null;
    BLOW_MIC.active = false; BLOW_MIC.starting = false; BLOW_MIC.level = 0;
    BLOW_MIC.ctx = null; BLOW_MIC.ownsCtx = false;
  }

  function micInit() {
    if (BLOW_MIC.active || BLOW_MIC.starting || BLOW_MIC.denied) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { BLOW_MIC.denied = true; micNote(); return; }
    BLOW_MIC.starting = true;
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      BLOW_MIC.starting = false;
      if (!S.running || S.mode !== 'I' || S.done) { try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} return; }
      let ctx = null, owns = false;
      try {
        const k = A();
        if (k && k.ctx) { ctx = k.ctx; }
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) { ctx = new AC(); owns = true; }
        }
      } catch (e) { ctx = null; }
      if (!ctx) { try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {} micNote(); return; }
      try {
        const src = ctx.createMediaStreamSource(stream);
        const an = ctx.createAnalyser();
        an.fftSize = 512;
        an.smoothingTimeConstant = 0.7;
        src.connect(an);
        BLOW_MIC.stream = stream;
        BLOW_MIC.src = src;
        BLOW_MIC.an = an;
        BLOW_MIC.buf = new Uint8Array(an.frequencyBinCount);
        BLOW_MIC.ctx = ctx;
        BLOW_MIC.ownsCtx = owns;
        BLOW_MIC.active = true;
        micNote();
        micPump();
      } catch (e) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch (err) {}
        micNote();
      }
    }).catch(() => {
      BLOW_MIC.starting = false;
      BLOW_MIC.denied = true;
      micNote();
    });
  }

  /** 讀取麥克風音量 → 0..1（柔和、唔會亂跳） */
  function micSample() {
    const M = BLOW_MIC;
    if (!M.active || !M.an || !M.buf) return 0;
    try {
      M.an.getByteFrequencyData(M.buf);
      let sum = 0;
      const n = M.buf.length;
      for (let i = 0; i < n; i++) sum += M.buf[i];
      const avg = (sum / n) / 255;
      let v = clamp((avg - 0.055) / 0.22, 0, 1);
      if (v > 0.02) v = Math.pow(v, 0.7);
      M.level = M.level * 0.55 + v * 0.45;
      return M.level;
    } catch (e) { return 0; }
  }

  function micPump() {
    if (!BLOW_MIC.active) return;
    const v = micSample();
    if (S.mode === 'I' && S.cur && !S.locked && !S.done && v > 0.12) {
      rememberInflation(0.42 * v); // 大聲少少就慢慢吹大（內部會更新畫面）
    }
    BLOW_MIC.raf = requestAnimationFrame(micPump);
  }

  function micNote() {
    const pill = $('#mg-mic-pill');
    if (!pill) return;
    pill.classList.remove('listening', 'denied');
    if (BLOW_MIC.active) { pill.textContent = '🎙️ 麥克風準備好！大聲啲讀，氣球會漲！'; pill.classList.add('listening'); }
    else if (BLOW_MIC.denied) { pill.textContent = '🎈 麥克風未開都冇問題！撳「幫手吹」就得！'; pill.classList.add('denied'); }
    else if (BLOW_MIC.starting) { pill.textContent = '🎙️ 準備緊麥克風⋯⋯'; }
    else { pill.textContent = '🎈 撳「幫手吹」一樣玩得，唔使麥克風！'; }
  }

  let inflate = 0;          // 0..100
  function rememberInflation(delta) {
    if (S.locked || S.done) return;
    inflate = clamp(inflate + delta, 0, 100);
    if (inflate >= 100) { iBurst(); return; }
    renderBalloon();
  }

  function iStart() {
    S.total = 5;
    S.idx = 0;
    S.queue = [];
    S.mode = 'I';
    setModeClass('I');
    const st = stage();
    if (!st) return;
    st.innerHTML = `
      <div class="mg-head mg-top-blow">
        <div class="mg-blow-card" id="mg-blow-card">
          <div class="mg-blow-art" id="mg-blow-art"></div>
          <div class="mg-blow-words">
            <span class="mg-blow-zh" id="mg-blow-zh"></span>
            <span class="mg-blow-py" id="mg-blow-py"></span>
            <span class="mg-blow-en" id="mg-blow-en"></span>
          </div>
          <button type="button" class="mg-replay small" id="mg-replay" aria-label="再聽一次"><span class="mg-replay-ico">🔊</span></button>
        </div>
      </div>
      <div class="mg-balloon-wrap" id="mg-balloon-wrap">
        <button type="button" class="mg-balloon" id="mg-balloon" aria-label="氣球">
          <span class="mg-balloon-word" id="mg-balloon-word" aria-hidden="true"></span>
          <span class="mg-string" aria-hidden="true"></span>
        </button>
        <div class="mg-confetti" id="mg-confetti" aria-hidden="true"></div>
      </div>
      <div class="mg-air-bar" id="mg-air-bar" aria-label="氣球空氣量">
        <i id="mg-air-fill" style="width:0%"></i>
        <span class="mg-air-label" id="mg-air-label">0%</span>
      </div>
      <div class="mg-mic-pill" id="mg-mic-pill">🎈 撳「幫手吹」一樣玩得，唔使麥克風！</div>
      <div class="mg-feedback" id="mg-feedback" aria-live="polite"></div>
      <div class="mg-blow-bottom">
        <button type="button" class="mg-blow-btn" id="mg-blow-btn">💨 讀完撳一下 / 幫手吹！</button>
      </div>`;
    const replay = $('#mg-replay', st);
    if (replay) replay.addEventListener('click', () => iPrompt(true));
    const blow = $('#mg-blow-btn', st);
    if (blow) blow.addEventListener('click', iBlowTap);
    micInit();
    iRound();
  }

  function iRound() {
    if (!S.running || S.done) return;
    const target = nextTarget();
    if (!target) { mgFinish(); return; }
    S.cur = { target };
    S.roundSeq++;
    S.tries = 0;
    S.locked = false;
    inflate = 0;
    BLOW_MIC.level = 0;
    setDots(S.idx, S.total);
    setFeedback('');
    const art = $('#mg-blow-art');
    if (art) art.innerHTML = picHtml(target);
    const zh = $('#mg-blow-zh');
    if (zh) zh.textContent = wordOf(target);
    const py = $('#mg-blow-py');
    if (py) py.textContent = target.py || '';
    const en = $('#mg-blow-en');
    if (en) en.textContent = isEnText() ? '' : (target.en || '');
    const bw = $('#mg-balloon-word');
    if (bw) bw.textContent = wordOf(target);
    const bal = $('#mg-balloon');
    if (bal) bal.classList.remove('burst', 'popping', 'danger');
    const btn = $('#mg-blow-btn');
    if (btn) btn.classList.remove('hot');
    renderBalloon(true);
    micNote();
    const tk = token;
    const rid = S.roundSeq;
    later(() => { if (tk === token && S.cur && S.roundSeq === rid) iPrompt(false); }, 420);
  }

  function iPrompt(replay) {
    if (!S.cur) return;
    const t = S.cur.target;
    if (replay) { try { A().tap(); } catch (e) {} }
    const replayBtn = $('#mg-replay');
    if (replayBtn) {
      replayBtn.classList.remove('playing'); void replayBtn.offsetWidth; replayBtn.classList.add('playing');
      later(() => { if (replayBtn) replayBtn.classList.remove('playing'); }, 1200);
    }
    // 先講提示句，再讀詞語
    const hint = isEnSpeak() ? (t.en || wordOf(t)) : ('試下讀：' + (t.zh || wordOf(t)));
    sayZh(hint).then(() => { if (S.cur && S.cur.target === t) playWord(t); });
  }

  function iBlowTap() {
    if (!S.running || S.done || S.locked || !S.cur) return;
    try { C.haptic(); } catch (e) {}
    try { A().pop(); } catch (e) {}
    const btn = $('#mg-blow-btn');
    if (btn) { btn.classList.add('blowing'); later(() => { try { btn.classList.remove('blowing'); } catch (e) {} }, 120); }
    inflate = clamp(inflate + 35, 0, 100);
    if (inflate >= 100) { iBurst(); return; }
    renderBalloon();
  }

  function renderBalloon(force) {
    const scale = (0.55 + (inflate / 100) * 1.3).toFixed(3); // CSS: width = 150px * --scale（最大 1.85）
    const bal = $('#mg-balloon');
    if (bal) {
      bal.style.setProperty('--scale', scale);
      bal.classList.toggle('danger', inflate >= 100);
    }
    const fill = $('#mg-air-fill');
    if (fill) fill.style.width = Math.round(inflate) + '%';
    const label = $('#mg-air-label');
    if (label) label.textContent = Math.round(inflate) + '%';
    const bar = $('#mg-air-bar');
    if (bar) bar.classList.toggle('full', inflate >= 100);
    const btn = $('#mg-blow-btn');
    if (btn) btn.classList.toggle('hot', inflate >= 65);
    if (force && bal) {
      const w = bal.closest('.mg-balloon-wrap') || bal;
      w.classList.remove('grow'); void w.offsetWidth; w.classList.add('grow');
      later(() => { try { w.classList.remove('grow'); } catch (e) {} }, 420);
    }
  }

  function iBurst() {
    if (S.locked || S.done) return;
    S.locked = true;
    S.solved++;
    S.correctFirst++;
    const target = S.cur ? S.cur.target : null;
    const bal = $('#mg-balloon');
    const wrap = $('#mg-balloon-wrap') || (bal && bal.closest('.mg-balloon-wrap')) || stage();
    if (bal) { bal.classList.remove('danger'); bal.classList.add('burst'); }
    try { C.recordItem(target ? statKeyOf(target) : '', true); } catch (e) {}
    try { A().bubblePop(); } catch (e) {}
    try { A().fanfare(); } catch (e) {}
    if (wrap) {
      const wr = wrap.getBoundingClientRect();
      burstStars(wrap, wr.width / 2, wr.height / 2, 26);
    }
    reward(2, 3);
    setFeedback('砰！爆咗啦！+2 🍎 +3 🪙', 'good');
    if (bal) popFloatAt(bal, '+2 🍎  +3 🪙');
    if (target) later(() => playWord(target), 360);
    const tk = token;
    later(() => {
      if (tk !== token) return;
      S.idx++;
      if (S.idx >= S.total) mgFinish();
      else iRound();
    }, 1150);
  }

  /* ========================================================================
   *  完成結算
   * ======================================================================== */
  function mgFinish() {
    if (S.done) return;
    S.done = true;
    S.locked = true;
    S.running = false;
    micStop();
    clearTimers();
    setDots(S.total, S.total, false);
    const st = stage();
    if (!st) return;
    try { A().fanfare(); } catch (e) {}
    const stars = S.mode === 'H' ? (S.round >= 2 ? 3 : 2) : (S.solved >= 5 ? 3 : S.solved >= 3 ? 2 : 1);
    let fruitIcons = '';
    const FE = (window.Game && window.Game.FRUIT_EMOJI) || ['🍎', '🍓', '🍇', '🍊', '🍋', '🥝', '🍒'];
    for (let i = 0; i < Math.min(10, S.fruitsEarned); i++) {
      fruitIcons += `<span class="mg-cf-ico" style="animation-delay:${i * 70}ms">${FE[i % FE.length]}</span>`;
    }
    if (!fruitIcons) fruitIcons = '<span class="mg-cf-ico">✨</span>';
    const title = S.mode === 'G' ? '泡泡高手！' : S.mode === 'H' ? '記憶小超人！' : '大力士！';
    const sub = S.mode === 'G' ? '你戳啱咗 ' + S.solved + ' / ' + S.total + ' 個泡泡'
      : S.mode === 'H' ? '你配對咗 ' + S.solved + ' 對卡卡'
      : '你吹爆咗 ' + S.solved + ' / ' + S.total + ' 個氣球';
    const old = $('#mg-complete');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.id = 'mg-complete';
    wrap.className = 'mg-complete';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '完成啦');
    const card = document.createElement('div');
    card.className = 'mg-complete-card';
    card.innerHTML = `
        <div class="mg-complete-emoji" aria-hidden="true">${S.mode === 'G' ? '🫧' : S.mode === 'H' ? '🃏' : '🎈'}</div>
        <div class="mg-complete-stars">${C.starsSvg(stars, 3)}</div>
        <h3 class="mg-complete-title">${esc(C.zh(title))}</h3>
        <p class="mg-complete-sub">${esc(C.zh(sub))}</p>
        <div class="mg-complete-haul">
          <div class="mg-complete-row"><span class="mg-complete-fruits">${fruitIcons}</span><b>+${S.fruitsEarned}</b></div>
          <div class="mg-complete-row"><span class="mg-complete-coin">🪙</span><b>+${S.coinsEarned}</b></div>
        </div>
        <div class="mg-complete-actions">
          <button type="button" class="btn primary" data-mg="again">再玩一次</button>
          <button type="button" class="btn ghost" data-mg="learn">揀其他遊戲</button>
          <button type="button" class="btn ghost" data-mg="home">返主頁</button>
        </div>`;
    wrap.appendChild(card);
    st.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('in'));
    const again = wrap.querySelector('[data-mg="again"]');
    if (again) again.addEventListener('click', () => { try { A().tap(); } catch (e) {} start(S.mode, {}); });
    wrap.querySelectorAll('[data-mg="learn"], [data-mg="home"]').forEach((b) => {
      b.addEventListener('click', () => {
        try { A().tap(); } catch (e) {}
        if (b.dataset.mg === 'home') C.go('home');
        else C.go('learn');
      });
    });
    later(() => { try { A().play(C.phrase('well-done'), { fallbackText: isEnText() ? 'Well done!' : '好叻呀！' }); } catch (e) {} }, 400);
  }

  /* ========================================================================
   *  啟動／清理
   * ======================================================================== */
  function normalizeMode(mode) {
    const m = String(mode || '').toUpperCase();
    if (m === 'G' || m === 'BUBBLE') return 'G';
    if (m === 'H' || m === 'MEMORY') return 'H';
    if (m === 'I' || m === 'BALLOON') return 'I';
    return 'G';
  }

  function cleanup() {
    clearTimers();
    token++;
    S.running = false;
    S.done = false;
    S.locked = true;
    S.cur = null;
    micStop();
    try { A().stop(); } catch (e) {}
    const old = $('#mg-complete');
    if (old) old.remove();
    const st = stage();
    if (st) st.innerHTML = '';
    const dots = $('#mg-dots');
    if (dots) dots.innerHTML = '';
  }

  function start(mode, opts) {
    opts = opts || {};
    const m = normalizeMode(mode != null ? mode : (window.MiniGames && window.MiniGames.currentMode) || 'G');
    cleanup();
    S.mode = m;
    S.running = true;
    S.done = false;
    S.locked = false;
    S.idx = 0;
    S.round = 0;
    S.tries = 0;
    S.solved = 0;
    S.correctFirst = 0;
    S.fruitsEarned = 0;
    S.coinsEarned = 0;
    S.queue = [];
    setModeClass(m);
    window.MiniGames.currentMode = m;
    try { A().pop(); } catch (e) {}
    const goRun = () => {
      if (m === 'H') hStart();
      else if (m === 'I') iStart();
      else gStart();
    };
    if (C.screen !== 'minigame') {
      C.go('minigame');
      later(goRun, 120);
    } else {
      goRun();
    }
  }

  /* ---------------------------------------------------------------- 綁定 */
  let quitBound = false;
  function bindQuit() {
    if (quitBound) return;
    quitBound = true;
    const q = $('#mg-quit');
    if (!q) return;
    q.addEventListener('click', () => {
      try { A().tap(); } catch (e) {}
      cleanup();
      C.go('learn');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindQuit, { once: true });
  else bindQuit();

  C.registerScreen('minigame', {
    enter() {
      bindQuit();
      if (!S.running) {
        // 由 URL hash 直接入嚟：用上次嘅模式（預設 G）
        start(window.MiniGames.currentMode || 'G', {});
      }
    },
    leave() { cleanup(); },
  });

  window.MiniGames = { start, currentMode: 'G' };
})();
