/* =========================================================================
 *  screen-train.js — Mode F「量詞／短句小火車」（5 題一程）
 *
 *  玩法：小火車 [🚂 車頭] [一] [❓ 空車廂] [🖼️ 圖＋詞]
 *        下面係 2–3 塊彩色「貨物」量詞；小朋友可以「拖」或者「撳」，
 *        啱就閃亮入車廂 → 嘟嘟！成架火車快樂開走 → 讀出完整短句（一輛巴士）
 *        錯：冇紅叉、唔扣分，柔柔搖一搖＋提示正確嗰塊＋講「再試下邊個量詞啱呀？」
 *
 *  對外：window.TrainGame = { start(opts) }
 *  註冊：screen 'train'（leave 清計時器＋停語音）
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, sleep, shuffle, rndInt, clamp, escapeHtml } = C;

  const A = () => window.AudioKit || {};
  const TOTAL_DEFAULT = 5;
  const DEPART_MS = 1250;        // 火車開走動畫時間
  const FEEDBACK_MS = 1250;      // 每題完成到下一題

  /* ---------------------------------------------------------------- 狀態 */
  const T = {
    total: TOTAL_DEFAULT,
    idx: 0,
    locked: false,
    cur: null,          // { pair, vocabItem, optionMw[], attempts }
    queue: [],
    retried: false,     // 今題有冇試錯過
    running: false,     // 有冇進行緊一程（start 之後 / leave 之後重設）
    attempts: 0,
    fruitsEarned: 0,
    coinsEarned: 0,
    correctFirst: 0,
    done: false,
  };
  let timers = [];
  let pid = 0;          // 防止舊一題嘅 async 流程影響新一題

  function later(fn, ms) {
    const id = setTimeout(() => { timers = timers.filter((x) => x !== id); fn(); }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  /* -------------------------------------------------------------- 資料 */
  function pairs() {
    const P = window.DietData && window.DietData.MEASURE_TRAIN_PAIRS;
    return Array.isArray(P) && P.length ? P : [];
  }
  function vocabItem(pair) {
    const V = window.VOCAB || {};
    const topic = V[pair.topicId];
    const it = topic && topic.items && topic.items[pair.index];
    if (!it) return { zh: pair.noun, en: pair.noun, art: 'mw-general', topicId: pair.topicId, index: pair.index };
    return Object.assign({}, it, { topicId: pair.topicId, index: pair.index });
  }
  function measureItem(mw, yueMw) {
    const V = window.VOCAB || {};
    const items = (V.measure && V.measure.items) || [];
    const idx = items.findIndex((x) => x.zh === mw || x.yue === yueMw);
    if (idx >= 0) return Object.assign({}, items[idx], { topicId: 'measure', index: idx });
    return { zh: mw, yue: yueMw, en: '', art: 'mw-general' };
  }
  /** 量詞發音 key（用 measure 題庫音檔，冇就用 TTS） */
  function mwAudioKey(mw) {
    const V = window.VOCAB || {};
    const items = (V.measure && V.measure.items) || [];
    const idx = items.findIndex((x) => x.zh === mw || x.yue === mw);
    if (idx >= 0) return 'v/measure/' + idx + '/' + (C.state.settings.speakLang || 'yue');
    return '';
  }
  function speechLang() {
    const l = C.state.settings.speakLang;
    return l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  }
  function isEn() { return C.state.settings.speakLang === 'en'; }

  /* ------------------------------------------------------ 揀題＋揀選項 */
  function pickRound(total) {
    const all = shuffle(pairs());
    // 盡量唔重複同一個量詞連續出現（例如不要 4 個「隻」連住）
    const out = [];
    const pool = all.slice();
    while (out.length < total && pool.length) {
      let pickI = 0;
      if (out.length) {
        const lastMz = out[out.length - 1].mw;
        const alt = pool.findIndex((p) => p.mw !== lastMz);
        if (alt >= 0) pickI = alt;
      }
      out.push(pool.splice(pickI, 1)[0]);
    }
    return out;
  }

  function roundOptions(pair, adaptive) {
    // 貨物：正確量詞 + distractor（隨機 1 或 2 個）。adaptive=少選項（第一次玩／錯過）
    const correct = pair.mw;
    let d = shuffle((pair.distract || []).filter((x) => x && x !== correct));
    if (!d.length) d = shuffle(['個', '隻', '本', '朵'].filter((x) => x !== correct));
    const take = adaptive ? 1 : rndInt(1, 2);
    const list = [correct].concat(d.slice(0, take));
    return shuffle(list);
  }

  /* ------------------------------------------------------------- 小幫手 */
  function pairItemKey(pair) { return 'measure_train:' + pair.mw + ':' + pair.noun; }
  function seenRight(pair) {
    try {
      const st = C.stats ? C.stats() : null;
      const rec = st && st.items && st.items[pairItemKey(pair)];
      return !!(rec && rec.right > 0);
    } catch (e) { return false; }
  }
  function vocabAudioKey(pair, lang) {
    return 'v/' + pair.topicId + '/' + pair.index + '/' + lang;
  }

  /* ------------------------------------------------------------- 畫面 render */
  function renderDots() {
    const dots = $('#train-dots');
    if (!dots) return;
    dots.innerHTML = '';
    for (let i = 0; i < T.total; i++) {
      const d = document.createElement('i');
      d.className = 'qp-dot' + (i < T.idx ? ' done' : i === T.idx ? ' now' : '');
      dots.appendChild(d);
    }
  }

  function renderRound() {
    const pair = T.cur.pair;
    const vocab = T.cur.vocabItem;
    T.locked = false;
    T.attempts = 0;
    T.retried = false;

    renderDots();

    // 車廂
    const consist = $('#train-consist');
    const stage = $('#train-stage');
    if (stage) stage.classList.remove('departing');
    if (consist) {
      consist.classList.remove('departing', 'arriving');
      consist.dataset.correct = '';
      consist.innerHTML = `
        <div class="train-loco" aria-hidden="true">
          <span class="train-puff"></span>
          <span class="train-loco-emoji">🚂</span>
        </div>
        <div class="train-car train-car-num" aria-label="${escapeHtml(pair.num || '一')}">
          <span class="train-num">${escapeHtml(pair.num || '一')}</span>
        </div>
        <div class="train-car train-slot" id="train-slot" aria-label="量詞車廂">
          <span class="train-slot-q">❓</span>
          <span class="train-slot-dash" aria-hidden="true"></span>
        </div>
        <div class="train-car train-car-noun">
          <span class="train-noun-art">${safeItemArt(vocab)}</span>
          <span class="train-noun-name">${escapeHtml(C.zh(pair.noun))}</span>
        </div>`;
        // 重新觸發入場動畫
      void consist.offsetWidth;
      consist.classList.add('arriving');
    }
    // 清走上一題嘅選項光效
    const choicesEl = $('#train-choices');
    if (choicesEl) { choicesEl.classList.remove('leaving'); }

    // 提示文字
    const hint = $('.train-sky-hint');
    if (hint) hint.textContent = isEn() ? 'Load the right measure-word car!' : '幫小火車裝上正確嘅量詞車廂！';

    // 選項
    const box = $('#train-choices');
    if (box) {
      box.innerHTML = '';
      T.cur.optionMw.forEach((mw, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'train-choice';
        b.dataset.mw = mw;
        b.dataset.idx = String(i);
        b.style.setProperty('--ch-i', i);
        const mi = measureItem(mw, mw);
        b.innerHTML = `<span class="tc-mw">${escapeHtml(C.zh(mw))}</span>${mi.py ? `<span class="tc-py">${escapeHtml(mi.py)}</span>` : ''}`;
        bindChoiceDrag(b);
        box.appendChild(b);
      });
    }

    const fb = $('#train-feedback');
    if (fb) { fb.textContent = ''; fb.classList.remove('show', 'good', 'hint'); }

    // 入場時輕輕讀一次名詞（幫小朋友認識詞語，唔會自動講答案）
    const pidAtStart = pid;
    later(() => {
      if (pid !== pidAtStart || T.locked || !T.cur) return;
      speakNoun(pair);
    }, 620);
  }

  /** 讀出名詞：有本地音檔就用（最自然），否則用 TTS；英文模式連 a/an 一齊講 */
  function speakNoun(pair) {
    const lang = C.state.settings.speakLang || 'yue';
    if (lang === 'en') {
      try { return Promise.resolve(A().say(pair.en || '', { rate: 0.9, lang: 'en-US' })).catch(() => {}); } catch (e) { return Promise.resolve(); }
    }
    const key = vocabAudioKey(pair, lang);
    const noun = lang === 'man' ? (C.zh(pair.noun) || pair.noun) : pair.noun;
    if (A().has && A().has(key)) {
      try { return Promise.resolve(A().play(key, { rate: C.state.settings.rate || 0.9 })).catch(() => {}); } catch (e) {}
    }
    try { return Promise.resolve(A().say(noun, { rate: 0.85, lang: speechLang() })).catch(() => {}); } catch (e) { return Promise.resolve(); }
  }

  function safeItemArt(vocab) {
    try {
      if (window.Art && window.Art.item) return window.Art.item(vocab);
    } catch (e) {}
    return '<span class="train-art-fb">🖼️</span>';
  }

  /* ------------------------------------------------------ 聽提示音／短句 */
  function sayPhrase(pair, done) {
    const lang = C.state.settings.speakLang || 'yue';
    const textEn = pair.en || '';
    if (lang === 'en') {
      const p = A().say(textEn, { rate: 0.9, lang: 'en-US' });
      return Promise.resolve(p).catch(() => {}).then(() => done && done());
    }
    if (lang === 'yue' || lang === 'man') {
      // 粵語：量詞用 yueMw（架／粒／塊），普通話用標準量詞
      const useMw = lang === 'yue' ? (pair.yueMw || pair.mw) : pair.mw;
      const text = (pair.num || '一') + useMw + pair.noun;
      const p = A().say(text, { rate: 0.86, lang: lang === 'man' ? 'zh-CN' : 'zh-HK' });
      return Promise.resolve(p).catch(() => {}).then(() => done && done());
    }
    return Promise.resolve();
  }

  function replayPrompt() {
    if (!T.cur || T.locked) return;
    try { A().tap(); } catch (e) {}
    const spk = $('#train-speaker');
    if (spk) { spk.classList.add('playing'); later(() => spk.classList.remove('playing'), 900); }
    // 撳「聽一次」→ 再讀一次名詞（唔會講答案，小朋友要自己揀量詞）
    speakNoun(T.cur.pair);
  }

  /* ---------------------------------------------------- 拖放＋點擊（pointer） */
  let drag = null;

  function bindChoiceDrag(el) {
    el.addEventListener('pointerdown', (ev) => {
      if (T.locked || T.done) return;
      if (ev.button != null && ev.button !== 0) return;
      if (drag) return;
      const r = el.getBoundingClientRect();
      drag = {
        el,
        startX: ev.clientX,
        startY: ev.clientY,
        offX: ev.clientX - r.left,
        offY: ev.clientY - r.top,
        w: r.width,
        h: r.height,
        pid: ev.pointerId,
        active: false,
        moved: false,
      };
      try { el.setPointerCapture && el.setPointerCapture(ev.pointerId); } catch (e) {}
      window.addEventListener('pointermove', onDragMove, { passive: false });
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragCancel);
    });
    el.addEventListener('click', (ev) => {
      if (drag && drag.moved) { ev.preventDefault(); return; }
      if (T.locked || T.done) return;
      tapChoice(el, ev);
    });
  }

  function onDragMove(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    if (!drag.active) {
      if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < 8) return;
      drag.active = true;
      drag.moved = true;
      const el = drag.el;
      const r = el.getBoundingClientRect();
      drag.offX = drag.startX - r.left;
      drag.offY = drag.startY - r.top;
      drag.w = r.width; drag.h = r.height;
      el.classList.add('dragging');
      el.style.width = drag.w + 'px';
      el.style.height = drag.h + 'px';
      el.style.position = 'fixed';
      el.style.left = '0';
      el.style.top = '0';
      el.style.zIndex = '70';
      el.style.margin = '0';
      document.body.appendChild(el);
      const slot = $('#train-slot');
      if (slot) slot.classList.add('armed');
      try { C.haptic(); } catch (e) {}
      try { A().tap(); } catch (e) {}
    }
    ev.preventDefault();
    drag.el.style.transform = `translate(${ev.clientX - drag.offX}px, ${ev.clientY - drag.offY}px) rotate(-2deg) scale(1.06)`;
    const slot = $('#train-slot');
    if (slot) {
      const sr = slot.getBoundingClientRect();
      const near = ev.clientX > sr.left - 70 && ev.clientX < sr.right + 70 && ev.clientY > sr.top - 90 && ev.clientY < sr.bottom + 90;
      slot.classList.toggle('hover', near);
    }
  }

  function cleanupDrag() {
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragCancel);
  }

  function onDragEnd(ev) {
    if (!drag || ev.pointerId !== drag.pid) return;
    const d = drag;
    drag = null;
    cleanupDrag();
    const slot = $('#train-slot');
    if (slot) slot.classList.remove('armed', 'hover');
    if (!d.active) return; // 冇拖到 → 交返 click 處理
    const sr = slot ? slot.getBoundingClientRect() : null;
    const near = sr && ev.clientX > sr.left - 86 && ev.clientX < sr.right + 86 && ev.clientY > sr.top - 110 && ev.clientY < sr.bottom + 110;
    if (near && !T.locked && !T.done) {
      snapIntoSlot(d.el, d, slot);
    } else {
      d.el.classList.remove('dragging');
      d.el.classList.add('snapback');
      later(() => d.el.classList.remove('snapback'), 320);
    }
  }
  function onDragCancel(ev) {
    if (!drag) return;
    const d = drag;
    drag = null;
    cleanupDrag();
    const slot = $('#train-slot');
    if (slot) slot.classList.remove('armed', 'hover');
    if (d.active) { d.el.classList.remove('dragging'); d.el.classList.add('snapback'); later(() => d.el.classList.remove('snapback'), 320); }
  }

  /** 拖放鬆手：俾個「飛入車廂」過場，再交去 judge */
  function snapIntoSlot(el, d, slot) {
    const er = el.getBoundingClientRect();
    const sr = slot.getBoundingClientRect();
    const tx = sr.left + sr.width / 2 - (er.left + er.width / 2);
    const ty = sr.top + sr.height / 2 - (er.top + er.height / 2);
    el.style.transition = 'transform 0.18s ease-out, opacity 0.18s ease-out';
    el.style.transform = `translate(${er.left + tx}px, ${er.top + ty}px) scale(0.82)`;
    el.style.opacity = '0';
    later(() => { judge(el.dataset.mw, el, true); }, 170);
  }

  function tapChoice(el) {
    try { C.haptic(); } catch (e) {}
    judge(el.dataset.mw, el, false);
  }

  /* ---------------------------------------------------------------- 判斷 */
  function judge(mw, el, viaDrag) {
    const pidAtStart = pid;
    if (T.locked || !T.cur) return;
    const pair = T.cur.pair;
    T.attempts++;
    const right = mw === pair.mw;

    if (!right) {
      // 錯：冇紅叉、冇扣分，柔柔搖一搖＋提示正確嗰塊
      T.retried = true;
      T.cur.attempts = (T.cur.attempts || 0) + 1;
      if (el && el.classList) {
        el.classList.remove('wobble');
        void el.offsetWidth;
        el.classList.add('wobble');
      }
      try { A().wrong(); } catch (e) {}
      const fb = $('#train-feedback');
      if (fb) {
        fb.textContent = '再試下邊個量詞啱呀？';
        fb.className = 'train-feedback show hint';
      }
      // 錯咗一次 → 溫柔提示正確嗰塊（發光）
      const rightEl = $$('#train-choices .train-choice').find((b) => b.dataset.mw === pair.mw);
      if (rightEl && T.cur.attempts >= 1) rightEl.classList.add('hint-glow');
      // 輕輕讀一次正確量詞，幫助小朋友
      later(() => { if (pid !== pidAtStart || T.locked) return; sayMwHint(pair.mw); }, viaDrag ? 420 : 340);
      return;
    }

    // 正中咗！
    T.locked = true;
    const gainedFruits = T.retried ? 1 : 2;
    const gainedCoins = 3;

    const slot = $('#train-slot');
    const fb = $('#train-feedback');
    // 1) 鎖入車廂 + 閃亮薄荷光
    if (slot) {
      slot.classList.add('filled', 'sparkle');
      slot.innerHTML = `<span class="train-slot-mw">${escapeHtml(C.zh(mw))}</span><span class="train-slot-glow" aria-hidden="true"></span>`;
      // 小型星星閃光
      for (let i = 0; i < 6; i++) {
        const s = document.createElement('span');
        s.className = 'train-spark';
        s.textContent = '✨';
        s.style.setProperty('--a', (i * 60) + 'deg');
        s.style.animationDelay = (i * 40) + 'ms';
        slot.appendChild(s);
      }
    }
    // 選項：正確嗰塊變綠薄荷，其他淡出
    $$('#train-choices .train-choice').forEach((b) => {
      if (b.dataset.mw === pair.mw) b.classList.add('correct');
      else b.classList.add('dim');
      b.classList.remove('hint-glow', 'wobble');
    });
    const fbEl = fb;
    if (fbEl) {
      fbEl.textContent = '啱喇！嘟嘟嘟～ 🚂';
      fbEl.className = 'train-feedback show good';
    }

    // 2) 記錄統計
    try { C.recordItem(pairItemKey(pair), true); } catch (e) {}
    try { C.state.progress.modeFCorrect = (Number(C.state.progress.modeFCorrect) || 0) + 1; C.save(); } catch (e) {}
    if (!T.retried) T.correctFirst++;

    // 3) 音效 + 火車嘟嘟
    try { A().correct(); } catch (e) {}
    later(() => { try { A().whistle(); } catch (e) {} }, 160);

    // 4) 獎勵
    try { if (window.Profile) window.Profile.addFruits(gainedFruits, true); } catch (e) {}
    try { if (window.Profile) window.Profile.addCoins(gainedCoins, true); } catch (e) {}
    T.fruitsEarned += gainedFruits;
    T.coinsEarned += gainedCoins;
    popFloat(slot || (el && el.closest ? el : null), '+' + gainedFruits + ' 🍎  +' + gainedCoins + ' 🪙');

    // 5) 成架火車快樂開走（蒸氣咕嘟咕嘟）
    later(() => {
      if (pid !== pidAtStart) return;
      departTrain();
    }, 380);

    // 6) 讀出完整短句（一輛巴士 / a bus）
    later(() => {
      if (pid !== pidAtStart) return;
      sayPhrase(pair);
    }, 560);

    // 7) 下一題／完結（最後一題唔使等火車開走太耐）
    const isLast = T.idx + 1 >= T.total;
    later(() => {
      if (pid !== pidAtStart) return;
      T.idx++;
      if (T.idx >= T.total) finish();
      else { nextRound(); }
    }, isLast ? FEEDBACK_MS : FEEDBACK_MS + DEPART_MS);
  }

  function sayMwHint(mw) {
    const key = mwAudioKey(mw);
    if (key && A().has && A().has(key)) A().play(key, { rate: 0.9 });
    else A().say(mw, { rate: 0.85, lang: speechLang() });
  }

  function departTrain() {
    const consist = $('#train-consist');
    const stage = $('#train-stage');
    if (!consist) return;
    if (stage) stage.classList.add('departing');
    consist.classList.add('departing');
    // 冒煙 puff
    const loco = consist.querySelector('.train-loco');
    for (let i = 0; i < 4; i++) {
      later(() => {
        const p = document.createElement('span');
        p.className = 'smoke-puff';
        p.textContent = '☁️';
        p.style.setProperty('--i', i);
        if (loco) loco.appendChild(p);
        later(() => { try { p.remove(); } catch (e) {} }, 900);
      }, i * 140);
    }
  }

  function popFloat(anchor, text) {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = 'train-float';
    f.textContent = text;
    f.style.left = (r.left + r.width / 2) + 'px';
    f.style.top = (r.top + 4) + 'px';
    document.body.appendChild(f);
    later(() => { try { f.remove(); } catch (e) {} }, 1200);
  }

  /* ---------------------------------------------------------------- 流程 */
  function nextRound() {
    T.retried = false;
    T.attempts = 0;
    const pair = T.queue[T.idx];
    if (!pair) { finish(); return; }
    const vocab = vocabItem(pair);
    const adaptive = T.idx === 0 && !seenRight(pair) ? true : (T.retried || !seenRight(pair));
    const optionMw = roundOptions(pair, adaptive);
    T.cur = { pair, vocabItem: vocab, optionMw, attempts: 0 };
    renderRound();
  }

  function finish() {
    T.done = true;
    T.locked = true;
    T.running = false;
    clearTimers();
    // 音效＋慶祝
    try { A().fanfare(); } catch (e) {}
    later(() => { try { A().play(C.phrase('well-done'), { fallbackText: isEn() ? 'Well done!' : '好叻呀！' }); } catch (e) {} }, 380);
    showCompletion();
  }

  function showCompletion() {
    const stage = $('#train-stage');
    if (!stage) return;
    const stars = T.correctFirst >= 5 ? 3 : T.correctFirst >= 3 ? 2 : 1;
    // 生果／金幣圖示
    let fruitIcons = '';
    for (let i = 0; i < Math.min(10, T.fruitsEarned); i++) {
      fruitIcons += `<span class="tcf-ico" style="animation-delay:${i * 70}ms">${(window.Game && window.Game.FRUIT_EMOJI ? window.Game.FRUIT_EMOJI[i % window.Game.FRUIT_EMOJI.length] : '🍎')}</span>`;
    }
    if (!fruitIcons) fruitIcons = '<span class="tcf-ico">✨</span>';
    const old = $('#train-complete');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.id = 'train-complete';
    wrap.className = 'train-complete';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '小火車到站');
    wrap.innerHTML = `
      <div class="tcf-card">
        <div class="tcf-train" aria-hidden="true">🚂🚃🚃🚃</div>
        <div class="tcf-stars">${C.starsSvg(stars, 3)}</div>
        <h3 class="tcf-title">${stars >= 3 ? '嘩！量詞高手呀！' : stars === 2 ? '好叻呀！' : '完成啦！'}</h3>
        <p class="tcf-sub">小火車安全到站！你答啱咗 ${T.correctFirst} / ${T.total} 題</p>
        <div class="tcf-haul">
          <div class="tcf-haul-row"><span class="tcf-fruits">${fruitIcons}</span><b>+${T.fruitsEarned}</b></div>
          <div class="tcf-haul-row"><span class="tcf-coin">🪙</span><b>+${T.coinsEarned}</b></div>
        </div>
        <div class="tcf-actions">
          <button type="button" class="btn primary big" data-train="again">再搭一次 🚂</button>
          <button type="button" class="btn ghost big" data-train="learn">揀第二個遊戲</button>
          <button type="button" class="btn ghost big" data-train="home">返主頁</button>
        </div>
      </div>`;
    stage.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('in'));
    const btn = wrap.querySelector('[data-train="again"]');
    if (btn) btn.addEventListener('click', () => { try { A().tap(); } catch (e) {} start({}); });
    wrap.querySelectorAll('[data-train="learn"], [data-train="home"]').forEach((b) => {
      b.addEventListener('click', () => {
        try { A().tap(); } catch (e) {}
        C.go(b.dataset.train === 'home' ? 'home' : 'learn');
      });
    });
  }

  function resetTrainVisual() {
    const stage = $('#train-stage');
    const consist = $('#train-consist');
    const old = $('#train-complete');
    if (old) old.remove();
    if (stage) stage.classList.remove('departing');
    if (consist) { consist.classList.remove('departing', 'arriving'); }
    const fb = $('#train-feedback');
    if (fb) { fb.textContent = ''; fb.className = 'train-feedback'; }
  }

  /* ---------------------------------------------------------------- 開始 */
  function start(opts) {
    opts = opts || {};
    clearTimers();
    pid++;
    drag = null;
    T.total = clamp(Number(opts.total) || TOTAL_DEFAULT, 1, 10);
    T.idx = 0;
    T.done = false;
    T.locked = false;
    T.retried = false;
    T.correctFirst = 0;
    T.fruitsEarned = 0;
    T.coinsEarned = 0;
    T.queue = pickRound(T.total);
    T.cur = null;
    T.running = true;
    resetTrainVisual();
    if (C.screen !== 'train') C.go('train');
    try { A().pop(); } catch (e) {}
    // 等畫面入好先出第一題
    later(() => { nextRound(); }, C.screen === 'train' ? 180 : 320);
  }

  /* -------------------------------------------------------- 頂部／離開 */
  function bindOnce() {
    const quit = $('#train-quit');
    if (quit) quit.addEventListener('click', () => {
      clearTimers();
      pid++;
      T.running = false;
      try { A().stop(); } catch (e) {}
      C.go('learn');
    });
    const spk = $('#train-speaker');
    if (spk) spk.addEventListener('click', replayPrompt);
  }

  if (C && typeof C.registerScreen === 'function') {
    C.registerScreen('train', {
      enter() {
        // 如果由 hash 直接入嚟而冇呼叫 start()，自動開一程
        if (!T.running) { start({}); return; }
        const fb = $('#train-feedback');
        if (fb) { fb.textContent = ''; fb.className = 'train-feedback'; }
      },
      leave() {
        T.running = false;
        clearTimers();
        pid++;
        drag = null;
        try { A().stop(); } catch (e) {}
      },
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindOnce, { once: true });
  else bindOnce();

  window.TrainGame = { start };
})();
