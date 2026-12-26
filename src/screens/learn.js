/* =========================================================================
 *  src/screens/learn.js — 學習小遊戲 Hub + 模式 A–I
 *  統一測驗引擎 (A/B/C/D/E) · 量詞小火車 (F) · 戳泡泡 (G) · 記憶翻牌 (H) · 吹氣球 (I)
 * ========================================================================= */
import * as Data from '../core/data.js';
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';

const C = window.Core;

const MODES = [
  { id: 'A', emoji: '🖼️', title: '睇圖揀字', titleMan: '看圖選字', titleEn: 'Look & Pick', sub: '睇圖認詞彙', subMan: '看圖認詞彙', subEn: 'See picture, pick word' },
  { id: 'B', emoji: '👂', title: '聽聲搵圖', titleMan: '聽聲找圖', titleEn: 'Listen & Find', sub: '聽讀音揀圖', subMan: '聽讀音選圖', subEn: 'Hear word, pick picture' },
  { id: 'C', emoji: '🔤', title: '聽聲揀字', titleMan: '聽聲選字', titleEn: 'Listen & Read', sub: '聽讀音認字', subMan: '聽讀音認字', subEn: 'Hear word, pick text' },
  { id: 'D', emoji: '📖', title: '睇字揀圖', titleMan: '看字找圖', titleEn: 'Read & Find', sub: '睇字搵啱圖', subMan: '看字找對圖', subEn: 'Read word, pick picture' },
  { id: 'E', emoji: '🐾', title: '認識動物', titleMan: '認識動物', titleEn: 'Animal Quiz', sub: '161 隻動物大挑戰', subMan: '161 種動物大挑戰', subEn: '161 animal challenge' },
  { id: 'F', emoji: '🚂', title: '量詞小火車', titleMan: '量詞小火車', titleEn: 'Phrase Express', sub: '一架巴士・一隻貓', subMan: '一輛巴士・一隻貓', subEn: 'a bus · an apple' },
  { id: 'G', emoji: '🫧', title: '戳泡泡認字', titleMan: '戳泡泡認字', titleEn: 'Bubble Pop', sub: '戳中目標彩虹泡', subMan: '戳中目標彩虹泡', subEn: 'Pop the right bubble' },
  { id: 'H', emoji: '🃏', title: '記憶翻牌', titleMan: '記憶翻牌', titleEn: 'Memory Match', sub: '搵出一樣嘅一對', subMan: '找出一樣的一對', subEn: 'Find matching pairs' },
  { id: 'I', emoji: '🎈', title: '開口吹氣球', titleMan: '開口吹氣球', titleEn: 'Balloon Blow', sub: '讀出字詞吹大氣球', subMan: '讀出字詞吹大氣球', subEn: 'Say word to blow it up' },
];

const modeTitle = (m) => Data.ui(m.title, m.titleMan || m.title, m.titleEn || m.title);
const modeSub = (m) => Data.ui(m.sub, m.subMan || m.sub, m.subEn || m.sub);

const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));
const ROUNDS = 5;

export function mount(el, params = {}) {
  const S = {
    mode: params && params.mode && MODE_BY_ID[params.mode] ? params.mode : null,
    round: 0,
    locked: false,
    dead: false,
    timers: [],
    mic: null,
    micCtx: null,
    micTimer: null,
    current: null,
  };

  /* ------------------------------------------------------------------ helpers */
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      if (!S.dead) fn();
    }, ms);
    S.timers.push(id);
    return id;
  };
  const clearLater = () => {
    while (S.timers.length) clearTimeout(S.timers.pop());
  };
  const stopMic = () => {
    const m = S.mic;
    S.mic = null;
    if (S.micTimer) {
      clearTimeout(S.micTimer);
      S.micTimer = null;
    }
    if (S.micCtx) {
      try { S.micCtx.close(); } catch (e) {}
      S.micCtx = null;
    }
    if (m) {
      try { m.getTracks().forEach((t) => t.stop()); } catch (e) {}
    }
  };

  const confetti = (x, y, count = 16) => {
    try {
      if (x == null || y == null) Router.confetti(window.innerWidth / 2, window.innerHeight * 0.42, count);
      else Router.confetti(x, y, count);
    } catch (e) {}
  };
  const burstFrom = (node, count = 16) => {
    if (!node) { confetti(null, null, count); return; }
    try {
      const r = node.getBoundingClientRect();
      confetti(r.left + r.width / 2, r.top + r.height / 2, count);
    } catch (e) { confetti(null, null, count); }
  };

  const clean = (s) => C.escapeHtml(C.zh(String(s == null ? '' : s)));
  const cleanRaw = (s) => C.escapeHtml(String(s == null ? '' : s));

  const coins = () => Number(C.state.progress.coins) || 0;

  /* ------------------------------------------------------------------ topbar */
  function topbarHtml(title, { showLang = false } = {}) {
    const curLang = Data.lang();
    const isEn = Data.isEn();
    const langHtml = showLang ? `
      <div class="lang-switch" role="group" aria-label="${cleanRaw(Data.ui('切換語言', '切換語言', 'Switch language'))}">
        <button type="button" class="lang-pill${curLang === 'yue' && !isEn ? ' on' : ''}" data-set-lang="yue" aria-pressed="${curLang === 'yue' && !isEn}">粵</button>
        <button type="button" class="lang-pill${curLang === 'man' && !isEn ? ' on' : ''}" data-set-lang="man" aria-pressed="${curLang === 'man' && !isEn}">普</button>
        <button type="button" class="lang-pill${curLang === 'en' || isEn ? ' on' : ''}" data-set-lang="en" aria-pressed="${curLang === 'en' || isEn}">EN</button>
      </div>` : '';
    return `
      <div class="topbar">
        <div class="topbar-left">
          <button type="button" class="icon-circle-btn" data-act="back" aria-label="${cleanRaw(Data.ui('返回', '返回', 'Back'))}">⬅️</button>
        </div>
        <div class="topbar-center"><span class="pill-title">${cleanRaw(title)}</span></div>
        <div class="topbar-right">${langHtml}<span class="stat-pill gold" data-role="coins">🪙 ${coins()}</span></div>
      </div>
    `;
  }
  function refreshCoins() {
    const n = el.querySelector('[data-role="coins"]');
    if (n) n.textContent = `🪙 ${coins()}`;
  }

  function progDotsHtml(total = ROUNDS) {
    let out = '<div class="prog-dots" aria-hidden="true">';
    for (let i = 0; i < total; i++) {
      const cls = i < S.round ? 'done' : (i === S.round ? 'now' : '');
      out += `<span class="prog-dot ${cls}"></span>`;
    }
    return `${out}</div>`;
  }

  /* ------------------------------------------------------------------ artwork */
  function vocabArt(item) {
    if (!item) return '';
    if (item.isAnimal) {
      return `<div class="art-frame"><img src="${Data.animalCutoutUrl(item.id)}" alt="${clean(item.zh)}" draggable="false" /></div>`;
    }
    const inner = Data.vocabImageUrl(item) || item.art ? Data.renderVocabArt(item) : `<span class="vocab-emoji">${item.emoji || '❓'}</span>`;
    return `<div class="art-frame">${inner}</div>`;
  }
  function inlineArt(item) {
    if (!item) return '';
    if (item.isAnimal) {
      return `<img src="${Data.animalCutoutUrl(item.id)}" alt="${clean(item.zh)}" draggable="false" />`;
    }
    const url = Data.vocabImageUrl(item);
    if (url) return `<img src="${url}" alt="${clean(item.zh)}" draggable="false" />`;
    if (item.emoji) return `<span style="font-size:38px;line-height:1">${item.emoji}</span>`;
    return Data.renderVocabArt(item);
  }

  function wordHtml(item, { showSub = true } = {}) {
    const f = Data.formatWord(item);
    let html = `<div class="word-big">${cleanRaw(f.main)}</div>`;
    if (showSub && f.sub) html += `<div class="word-sub">${cleanRaw(f.sub)}</div>`;
    return html;
  }

  function speakTarget(item) {
    try {
      if (item.isAnimal) Data.speakAnimal(item.id, C.state.settings.speakLang);
      else Data.speakVocab(item);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ pool (animals) */
  function animalsAsItems() {
    const locs = Data.getLocations().map((l) => l.id);
    const byLoc = new Map(locs.map((id) => [id, []]));
    Data.getAnimals().forEach((a) => {
      const list = byLoc.get(a.loc) || [];
      list.push(a);
    });
    const picked = [];
    const seenIds = new Set();
    let guard = 0;
    while (picked.length < ROUNDS && guard < 400) {
      guard += 1;
      for (const loc of locs) {
        if (picked.length >= ROUNDS) break;
        const list = byLoc.get(loc) || [];
        if (!list.length) continue;
        const cand = C.pick(list);
        if (cand && !seenIds.has(cand.id)) {
          seenIds.add(cand.id);
          picked.push(cand);
        }
      }
      if (picked.length >= ROUNDS) break;
      const rest = Data.getAnimals().filter((a) => !seenIds.has(a.id));
      if (!rest.length) break;
      const a = C.pick(rest);
      seenIds.add(a.id);
      picked.push(a);
    }
    return picked.map((a) => ({
      ...a,
      isAnimal: true,
      itemKey: `animal/${a.id}`,
      topicId: 'animal',
      topicZh: '動物',
    }));
  }

  /* ------------------------------------------------------------------ state / mount */
  function cleanup() {
    S.dead = true;
    clearLater();
    stopMic();
    el.innerHTML = '';
  }

  function renderHub() {
    S.mode = null;
    clearLater();
    stopMic();
    S.round = 0;
    S.locked = false;
    S.current = null;

    const topics = Data.getVocabTopics();
    const enabled = new Set(C.state.settings.topics || []);
    const isOn = (t) => t.isFamily || enabled.has(t.id);

    el.innerHTML = `
      ${topbarHtml(Data.ui('🎮 學習小遊戲', '🎮 學習小遊戲', '🎮 Games'), { showLang: true })}
      <div class="learn-scroll">
        <div class="mode-grid">
          ${MODES.map((m) => `
            <button type="button" class="mode-card" data-mode="${m.id}" aria-label="${cleanRaw(modeTitle(m))}">
              <span class="mc-em">${m.emoji}</span>
              <span class="mc-t">${cleanRaw(modeTitle(m))}</span>
              <span class="mc-s">${cleanRaw(modeSub(m))}</span>
            </button>
          `).join('')}
        </div>
        <div class="topic-chips" role="group" aria-label="${cleanRaw(Data.ui('題目主題', '題目主題', 'Topics'))}">
          ${topics.map((t) => `
            <button type="button" class="topic-chip ${isOn(t) ? 'on' : ''}" data-topic="${cleanRaw(t.id)}" ${t.isFamily ? 'data-family="1"' : ''} aria-pressed="${isOn(t)}">
              ${t.emoji || '📚'} ${cleanRaw(Data.topicName(t))}${t.isFamily ? ' 🏠' : ''}
            </button>
          `).join('')}
        </div>
      </div>
    `;

    const backBtn = el.querySelector('[data-act="back"]');
    backBtn?.addEventListener('click', () => Router.go('home'));

    el.querySelectorAll('[data-set-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.setLang;
        if (next && (next !== Data.lang() || (next === 'en' && !Data.isEn()) || (next !== 'en' && Data.isEn()))) {
          Data.sfx('tick');
          Data.setLanguage(next);
          renderHub();
          const msg = next === 'man' ? '已切換為普通話 🎙️' : next === 'en' ? 'Switched to English 🎙️' : '已切換為粵語 🎙️';
          Router.toast(msg, 1400);
        }
      });
    });

    el.querySelectorAll('.mode-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mode;
        if (!id || !MODE_BY_ID[id]) return;
        Data.sfx('tap');
        enterMode(id);
      });
    });

    el.querySelectorAll('.topic-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (chip.dataset.family === '1') {
          Router.toast(Data.ui('屋企字卡主題喺家長專區控制 🏠', '家庭字卡主題在家長專區控制 🏠', 'Control Family Cards in Parent Zone 🏠'));
          return;
        }
        const id = chip.dataset.topic;
        const cur = new Set(C.state.settings.topics || []);
        if (cur.has(id)) cur.delete(id); else cur.add(id);
        Store.updateSettings({ topics: Array.from(cur) });
        chip.classList.toggle('on', cur.has(id));
        chip.setAttribute('aria-pressed', String(cur.has(id)));
        Data.sfx('tick');
      });
    });
  }

  function enterMode(id) {
    S.mode = id;
    S.round = 0;
    S.locked = false;
    S.current = null;
    clearLater();
    if (id === 'F') {
      S.trainDeck = null;
      renderTrainRound();
    }
    else if (id === 'G') renderBubbleRound();
    else if (id === 'H') renderMemoryRound(0);
    else if (id === 'I') renderBalloonRound();
    else {
      S.sessionSeen = new Set();
      S.sessionPool = S.mode === 'E'
        ? animalsAsItems()
        : Data.getActiveVocabItems({ requireImage: true }).filter((it) => !it.zhOnly);
      renderQuizRound();
    }
  }

  /* ==================================================================
   *  UNIFIED QUIZ ENGINE — Modes A, B, C, D, E
   * ================================================================== */
  function quizConfig(mode) {
    const map = {
      A: { prompt: 'image', answer: 'word', label: '🖼️ 睇圖揀字' },
      B: { prompt: 'audio', answer: 'image', label: '👂 聽聲搵圖' },
      C: { prompt: 'audio', answer: 'word', label: '🔤 聽聲揀字' },
      D: { prompt: 'word', answer: 'image', label: '📖 睇字揀圖' },
      E: { prompt: 'audio', answer: 'image', label: '🐾 認識動物' },
    };
    return map[mode] || map.A;
  }

  function speakerHtml(label) {
    return `<button type="button" class="candy-btn ghost" data-act="replay" style="min-height:44px;padding:6px 16px;font-size:14px">${clean(label)}</button>`;
  }

  function renderQuizRound() {
    const cfg = quizConfig(S.mode);
    if (!S.sessionSeen) S.sessionSeen = new Set();
    if (!S.sessionPool || !S.sessionPool.length) {
      S.sessionPool = S.mode === 'E'
        ? animalsAsItems()
        : Data.getActiveVocabItems({ requireImage: true }).filter((it) => !it.zhOnly);
    }
    const pool = S.sessionPool;

    if (!pool.length) {
      Router.toast(Data.ui('揀一個主題先開始啦～', '選一個主題再開始吧～', 'Pick a topic to start!'));
      renderHub();
      return;
    }

    // Choose target (avoid repeating same item within one session)
    let target = null;
    let picked = Data.pickWeightedVocab(pool, 1, S.sessionSeen);
    if (!picked.length) {
      S.sessionSeen = new Set();
      picked = Data.pickWeightedVocab(pool, 1, S.sessionSeen);
    }
    target = picked[0];
    if (target) S.sessionSeen.add(target.itemKey);

    // Adaptive option count (2 for new / missed; 3–4 once learned)
    const optCount = Math.max(2, Math.min(4, Data.getAdaptiveOptionCount(target.itemKey)));
    const needDistractors = optCount - 1;

    const answerOf = (it) => (cfg.answer === 'image' ? (it.itemKey || it.id) : Data.formatWord(it).main);
    const targetAnswer = answerOf(target);

    const selected = [];
    const chosenKeys = new Set([target.itemKey || target.id]);
    const sameTopic = pool.filter((it) => (it.itemKey || it.id) !== (target.itemKey || target.id) && it.topicId === target.topicId);
    const otherPool = C.shuffle(pool.filter((it) => (it.itemKey || it.id) !== (target.itemKey || target.id)));

    const tryAdd = (it) => {
      if (!it) return;
      const a = answerOf(it);
      if (a === targetAnswer) return;
      if (selected.some((s) => s.item === it || answerOf(s.item) === a)) return;
      if (chosenKeys.has(it.itemKey || it.id)) return;
      chosenKeys.add(it.itemKey || it.id);
      selected.push({ item: it, answer: a });
    };
    for (const it of C.shuffle(sameTopic)) {
      if (selected.length >= needDistractors) break;
      tryAdd(it);
    }
    for (const it of otherPool) {
      if (selected.length >= needDistractors) break;
      tryAdd(it);
    }
    // Hard fallback if pool is tiny
    for (const it of pool) {
      if (selected.length >= needDistractors) break;
      tryAdd(it);
    }

    const choices = C.shuffle([{ item: target, answer: targetAnswer, correct: true }, ...selected.map((s) => ({ ...s, correct: false }))]);

    S.current = {
      target,
      cfg,
      choices,
      optionCount: choices.length,
    };
    S.locked = false;

    renderQuizView();
    Data.sfx('tick');
    if (cfg.prompt === 'audio') {
      later(() => { if (!S.locked) speakTarget(target); }, 120);
    }
  }

  function renderQuizView() {
    const { target, cfg, choices } = S.current;
    const f = Data.formatWord(target);

    const promptInner = (() => {
      if (cfg.prompt === 'image') return vocabArt(target);
      if (cfg.prompt === 'word') {
        const sub = f.sub ? `<div class="word-sub">${cleanRaw(f.sub)}</div>` : '';
        return `<div class="word-big">${cleanRaw(f.main)}</div>${sub}`;
      }
      // audio prompt
      return `
        <div class="art-frame"><span class="vocab-emoji">${S.mode === 'E' ? '🐾' : '🔊'}</span></div>
        ${speakerHtml(Data.ui('🔊 再聽一次', '🔊 再聽一次', '🔊 Listen Again'))}
      `;
    })();

    const optHtml = choices.map((ch, idx) => {
      const face = cfg.answer === 'image'
        ? vocabArt(ch.item)
        : wordHtml(ch.item, { showSub: Data.lang() === 'man' && !Data.isEn() });
      const aria = cfg.answer === 'image' ? Data.ui('揀圖', '選圖', 'Pick picture') : cleanRaw(Data.formatWord(ch.item).main);
      return `
        <button type="button" class="opt-card" data-idx="${idx}" aria-label="${aria}">
          ${face}
        </button>
      `;
    }).join('');

    el.innerHTML = `
      ${topbarHtml(MODE_BY_ID[S.mode].emoji + ' ' + modeTitle(MODE_BY_ID[S.mode]))}
      <div class="learn-scroll">
        ${progDotsHtml(ROUNDS)}
        <div class="prompt-card" role="group" aria-label="題目">
          ${promptInner}
        </div>
        <div class="opt-grid" data-role="opts" role="group" aria-label="選項">
          ${optHtml}
        </div>
      </div>
    `;

    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); renderHub(); });
    el.querySelectorAll('[data-act="replay"]').forEach((b) => {
      b.addEventListener('click', () => speakTarget(target));
    });
    el.querySelectorAll('.opt-card').forEach((card) => {
      card.addEventListener('click', () => onQuizPick(card));
    });
  }

  function onQuizPick(card) {
    if (S.locked || !S.current) return;
    const { choices, target, cfg } = S.current;
    const idx = Number(card.dataset.idx);
    const choice = choices[idx];
    if (!choice) return;

    if (choice.correct) {
      S.locked = true;
      card.classList.add('correct');
      Data.sfx('correct');
      burstFrom(card, 18);
      speakTarget(target);
      Store.recordQuizResult(target.itemKey, true);
      S.round += 1;
      refreshCoins();
      const dots = el.querySelectorAll('.prog-dot');
      if (dots[S.round - 1]) { dots[S.round - 1].classList.remove('now'); dots[S.round - 1].classList.add('done'); }
      if (S.round >= ROUNDS) {
        later(() => finishQuiz(), 850);
      } else {
        later(() => { S.round = S.round; renderQuizRound(); }, 850);
      }
      return;
    }

    // Wrong — gentle wobble, zero red X, glow the right card, mark the miss
    Store.recordQuizResult(target.itemKey, false);
    card.dataset.fails = String(Number(card.dataset.fails || 0) + 1);
    card.classList.remove('wobble');
    void card.offsetWidth;
    card.classList.add('wobble');
    later(() => card.classList.remove('wobble'), 440);
    Data.sfx('wrong');
    const rightIdx = choices.findIndex((c) => c.correct);
    const rightCard = el.querySelector(`.opt-card[data-idx="${rightIdx}"]`);
    if (rightCard) {
      rightCard.classList.add('hint');
      if (cfg.prompt === 'audio' || cfg.prompt === 'image') later(() => speakTarget(target), 180);
    }
    refreshCoins();
  }

  function finishQuiz() {
    const fruitGain = 1;
    const coinGain = 10;
    Store.addFruits(fruitGain);
    Store.addCoins(coinGain);
    if (S.mode === 'F') {
      C.state.progress.modeFCorrect = (Number(C.state.progress.modeFCorrect) || 0) + 1;
    }
    refreshCoins();
    Data.sfx('fanfare');
    confetti(null, null, 26);

    el.innerHTML = `
      ${topbarHtml(MODE_BY_ID[S.mode].emoji + ' ' + modeTitle(MODE_BY_ID[S.mode]))}
      <div class="learn-scroll">
        ${progDotsHtml(ROUNDS)}
        <div class="prompt-card" role="group" aria-label="${cleanRaw(Data.ui('完成', '完成', 'Done'))}">
          <div class="art-frame"><span class="vocab-emoji">🎉</span></div>
          <div class="word-big">${cleanRaw(Data.ui('好叻呀！完成咗一局！', '好棒呀！完成了一局！', 'Awesome! Round Complete!'))}</div>
          <div class="word-sub">${cleanRaw(modeTitle(MODE_BY_ID[S.mode]))} · 5 / 5</div>
          <div class="word-sub">${cleanRaw(Data.ui(`🍎 +${fruitGain} 水果　🪙 +${coinGain} 金幣`, `🍎 +${fruitGain} 水果　🪙 +${coinGain} 金幣`, `🍎 +${fruitGain} Fruit · 🪙 +${coinGain} Coins`))}</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%">
            <button type="button" class="candy-btn primary" data-act="again">${cleanRaw(Data.ui('🔁 再玩一局', '🔁 再玩一局', '🔁 Play Again'))}</button>
            <button type="button" class="candy-btn soft" data-act="hub">${cleanRaw(Data.ui('🏠 返去揀遊戲', '🏠 回去選遊戲', '🏠 Back to Games'))}</button>
          </div>
        </div>
      </div>
    `;
    el.querySelector('[data-act="back"]')?.addEventListener('click', () => renderHub());
    el.querySelector('[data-act="again"]')?.addEventListener('click', () => { Data.sfx('tap'); enterMode(S.mode); });
    el.querySelector('[data-act="hub"]')?.addEventListener('click', () => { Data.sfx('tap'); renderHub(); });
  }

  /* ==================================================================
   *  MODE F — 量詞小火車 / English Phrase Express
   * ================================================================== */
  function measureInfo(pair) {
    const lang = Data.lang();
    if (Data.isEn() || lang === 'en') {
      const enFull = String(pair.en || '').trim();
      const sliceMatch = enFull.match(/^(a slice of)\s+(.+)$/i);
      if (sliceMatch) {
        return {
          lang: 'en',
          isEnTrain: true,
          num: '',
          mw: sliceMatch[1].toLowerCase(),
          shown: sliceMatch[1].toLowerCase(),
          noun: sliceMatch[2],
          distractPool: ['an', 'two'],
        };
      }
      const artMatch = enFull.match(/^(an|a)\s+(.+)$/i);
      if (artMatch) {
        const mw = artMatch[1].toLowerCase();
        const noun = artMatch[2];
        const other = mw === 'an' ? 'a' : 'an';
        return {
          lang: 'en',
          isEnTrain: true,
          num: '',
          mw,
          shown: mw,
          noun,
          distractPool: [other, 'two'],
        };
      }
    }
    const mw = lang === 'yue' ? (pair.yueMw || pair.mw) : pair.mw;
    const noun = lang === 'man' ? (pair.manNoun || pair.noun) : pair.noun;
    const distractPool = lang === 'yue' ? (pair.yueDistract || pair.distract || []) : (pair.distract || []);
    return { lang, isEnTrain: false, num: pair.num || '一', mw, shown: mw, noun, distractPool };
  }

  function trainNounItem(pair) {
    const raw = (window.VOCAB || {})[pair.topicId];
    const item = raw && raw.items ? raw.items[pair.index] : null;
    return item ? { ...item, topicId: pair.topicId, index: pair.index } : null;
  }

  function speakTrainPhrase(pair) {
    try {
      Data.speakTrainPair(pair, pair._idx);
    } catch (e) {}
  }

  function renderTrainRound() {
    if (!S.trainDeck || !S.trainDeck.length) {
      const pairs = Data.getMeasureTrainPairs().map((p, idx) => ({ ...p, _idx: idx }));
      S.trainDeck = C.shuffle(pairs).slice(0, ROUNDS);
      S.round = 0;
    }
    if (!S.trainDeck.length) {
      Router.toast(Data.ui('量詞題目暫時準備緊…', '量詞題目準備中…', 'Loading train cards…'));
      renderHub();
      return;
    }
    const pair = S.trainDeck[S.round];
    if (!pair) { finishQuiz(); return; }

    const info = measureInfo(pair);
    const nounItem = trainNounItem(pair);
    const distract = info.distractPool.filter((d) => d && d !== info.mw).slice(0, 2);
    const opts = C.shuffle([info.mw, ...distract]);

    S.current = { pair, info, nounItem, opts };
    S.locked = false;

    const thumb = nounItem ? inlineArt(nounItem) : '';
    const nounLabel = info.noun;

    el.innerHTML = `
      ${topbarHtml('🚂 ' + modeTitle(MODE_BY_ID.F))}
      <div class="learn-scroll">
        ${progDotsHtml(ROUNDS)}
        <div class="prompt-card" role="group" aria-label="${cleanRaw(Data.ui('火車題目', '火車題目', 'Train question'))}">
          <div class="word-big" style="font-size:20px">${cleanRaw(Data.ui('幫小火車揀啱量詞！', '幫小火車選對量詞！', 'Pick the right word for the train!'))}</div>
          <div class="train-track">
            <div class="train-row" data-role="train-row">
              <div class="train-car loco">🚂</div>
              ${info.isEnTrain ? '' : `<div class="train-car">${cleanRaw(info.num)}</div>`}
              <div class="train-car slot" data-role="slot">?</div>
              <div class="train-car">${cleanRaw(nounLabel)}${thumb ? `<span class="art-mini" style="width:34px;height:34px;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center">${thumb}</span>` : ''}</div>
            </div>
            <div class="train-rail"></div>
          </div>
          <button type="button" class="candy-btn ghost" data-act="replay" style="min-height:44px;padding:6px 16px;font-size:14px">${cleanRaw(Data.ui('🔊 聽名詞', '🔊 聽名詞', '🔊 Hear Noun'))}</button>
        </div>
        <div class="opt-grid" data-role="opts" role="group" aria-label="${cleanRaw(Data.ui('量詞選擇', '量詞選擇', 'Word choices'))}">
          ${opts.map((mw, i) => `
            <button type="button" class="opt-card" data-idx="${i}" data-mw="${cleanRaw(mw)}" aria-label="${cleanRaw(mw)}">
              <div class="word-big">${cleanRaw(mw)}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); renderHub(); });
    el.querySelector('[data-act="replay"]')?.addEventListener('click', () => {
      if (nounItem) speakTarget(nounItem);
    });
    el.querySelectorAll('.opt-card').forEach((card) => {
      card.addEventListener('click', () => onTrainPick(card, pair, info, nounItem));
    });
  }

  function onTrainPick(card, pair, info, nounItem) {
    if (S.locked || !S.current) return;
    const picked = card.dataset.mw;
    if (picked === info.mw) {
      S.locked = true;
      card.classList.add('correct');
      const slot = el.querySelector('[data-role="slot"]');
      if (slot) {
        slot.textContent = info.mw;
        slot.classList.add('filled');
      }
      Data.sfx('whistle');
      burstFrom(slot || card, 14);
      speakTrainPhrase(pair);
      C.state.progress.modeFCorrect = (Number(C.state.progress.modeFCorrect) || 0) + 1;
      C.save();
      S.round += 1;
      const dots = el.querySelectorAll('.prog-dot');
      if (dots[S.round - 1]) { dots[S.round - 1].classList.remove('now'); dots[S.round - 1].classList.add('done'); }
      const row = el.querySelector('.train-row') || el.querySelector('[data-role="train-row"]');
      later(() => { if (row) row.classList.add('depart'); }, 60);
      if (S.round >= S.trainDeck.length) {
        later(() => finishQuiz(), 1250);
      } else {
        later(() => renderTrainRound(), 1250);
      }
      return;
    }
    // wrong
    card.classList.remove('wobble');
    void card.offsetWidth;
    card.classList.add('wobble');
    later(() => card.classList.remove('wobble'), 440);
    Data.sfx('wrong');
    const rightIdx = S.current.opts.indexOf(info.mw);
    const rightCard = el.querySelector(`.opt-card[data-idx="${rightIdx}"]`);
    if (rightCard) rightCard.classList.add('hint');
    const rightAgain = () => {
      const rc = el.querySelector(`.opt-card[data-idx="${rightIdx}"]`);
      if (rc) rc.classList.add('hint');
    };
    later(rightAgain, 900);
    if (nounItem) later(() => speakTarget(nounItem), 160);
  }

  /* ==================================================================
   *  MODE G — 戳泡泡認字
   * ================================================================== */
  function bubbleItemPool() {
    const items = Data.getActiveVocabItems({ requireImage: true }).filter((it) => !it.zhOnly);
    return items.length ? items : Data.getActiveVocabItems();
  }

  function renderBubbleRound() {
    const pool = bubbleItemPool();
    if (!pool.length) { Router.toast('揀一個主題先開始啦～'); renderHub(); return; }
    if (!S.bubSeen) S.bubSeen = new Set();

    let picked = Data.pickWeightedVocab(pool, 1, S.bubSeen);
    if (!picked.length) { S.bubSeen = new Set(); picked = Data.pickWeightedVocab(pool, 1, S.bubSeen); }
    const target = picked[0];
    if (!target) { Router.toast('揀一個主題先開始啦～'); renderHub(); return; }
    S.bubSeen.add(target.itemKey);

    const sameTopic = pool.filter((it) => it.itemKey !== target.itemKey && it.topicId === target.topicId);
    const others = pool.filter((it) => it.itemKey !== target.itemKey);
    const distractors = [];
    const addD = (it) => {
      if (distractors.length >= 3) return;
      if (!it || it.itemKey === target.itemKey) return;
      if (distractors.includes(it)) return;
      if (Data.formatWord(it).main === Data.formatWord(target).main) return;
      distractors.push(it);
    };
    for (const it of C.shuffle(sameTopic)) addD(it);
    for (const it of C.shuffle(others)) addD(it);

    const choices = C.shuffle([target, ...distractors]).slice(0, 4);
    S.current = { target, choices };
    S.locked = false;

    el.innerHTML = `
      ${topbarHtml('🫧 ' + modeTitle(MODE_BY_ID.G))}
      <div class="learn-scroll">
        ${progDotsHtml(ROUNDS)}
        <div class="prompt-card" role="group" aria-label="${cleanRaw(Data.ui('戳泡泡題目', '戳泡泡題目', 'Bubble prompt'))}">
          <div class="word-big" style="font-size:20px">${cleanRaw(Data.ui(`戳中「${Data.formatWord(target).main}」嘅泡泡！`, `戳中「${Data.formatWord(target).main}」的泡泡！`, `Pop the "${Data.formatWord(target).main}" bubble!`))}</div>
          <button type="button" class="candy-btn ghost" data-act="replay" style="min-height:44px;padding:6px 16px;font-size:14px">${cleanRaw(Data.ui('🔊 再聽一次', '🔊 再聽一次', '🔊 Listen Again'))}</button>
        </div>
        <div class="bubble-field">
          ${choices.map((it, i) => {
            const f = Data.formatWord(it);
            return `
              <button type="button" class="bubble-btn" data-idx="${i}" aria-label="${cleanRaw(f.main)}">
                <span class="bub-art">${inlineArt(it)}</span>
                <span class="bub-lbl">${cleanRaw(f.main)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); renderHub(); });
    el.querySelector('[data-act="replay"]')?.addEventListener('click', () => speakTarget(target));
    el.querySelectorAll('.bubble-btn').forEach((btn) => {
      btn.addEventListener('click', () => onBubblePick(btn, choices));
    });
    later(() => { if (!S.locked) speakTarget(target); }, 200);
  }

  function onBubblePick(btn, choices) {
    if (S.locked || !S.current) return;
    const idx = Number(btn.dataset.idx);
    const it = choices[idx];
    if (!it) return;
    if (it.itemKey === S.current.target.itemKey) {
      S.locked = true;
      btn.classList.add('pop');
      Data.sfx('bubblePop');
      burstFrom(btn, 18);
      speakTarget(S.current.target);
      Store.recordQuizResult(S.current.target.itemKey, true);
      S.round += 1;
      refreshCoins();
      const dots = el.querySelectorAll('.prog-dot');
      if (dots[S.round - 1]) { dots[S.round - 1].classList.remove('now'); dots[S.round - 1].classList.add('done'); }
      if (S.round >= ROUNDS) later(() => finishQuiz(), 700);
      else later(() => renderBubbleRound(), 700);
      return;
    }
    // wrong bubble — wobble + hint on target
    Store.recordQuizResult(S.current.target.itemKey, false);
    btn.classList.remove('wobble');
    void btn.offsetWidth;
    btn.classList.add('wobble');
    later(() => btn.classList.remove('wobble'), 440);
    Data.sfx('wrong');
    const rightIdx = choices.findIndex((c) => c.itemKey === S.current.target.itemKey);
    const right = el.querySelector(`.bubble-btn[data-idx="${rightIdx}"]`);
    if (right) right.classList.add('hint');
    refreshCoins();
  }

  /* ==================================================================
   *  MODE H — 記憶翻牌
   * ================================================================== */
  const MEM_PAIRS = [2, 3, 3];
  const MEM_REWARD_FRUIT = 1;
  const MEM_REWARD_COINS = 12;

  function renderMemoryRound(roundIdx) {
    const round = Math.max(0, Math.min(MEM_PAIRS.length - 1, roundIdx));
    S.memRound = round;
    S.round = round;
    const pairCount = MEM_PAIRS[round];
    const pool = bubbleItemPool();
    if (!pool.length) { Router.toast('揀一個主題先開始啦～'); renderHub(); return; }

    const picked = [];
    const used = new Set();
    let guard = 0;
    while (picked.length < pairCount && guard < 200) {
      guard += 1;
      const it = C.pick(pool);
      if (!it || used.has(it.itemKey)) continue;
      used.add(it.itemKey);
      picked.push(it);
    }
    // Build deck (each item appears twice)
    const deck = [];
    picked.forEach((it, p) => {
      deck.push({ pairId: p, item: it });
      deck.push({ pairId: p, item: it });
    });
    const shuffled = C.shuffle(deck).map((c, i) => ({ ...c, uid: `${round}-${i}` }));

    S.mem = { deck: shuffled, pairCount, flipped: [], matched: 0, lock: false };
    S.locked = false;

    el.innerHTML = `
      ${topbarHtml('🃏 ' + modeTitle(MODE_BY_ID.H))}
      <div class="learn-scroll">
        ${progDotsHtml(MEM_PAIRS.length)}
        <div class="prompt-card" role="group" aria-label="${cleanRaw(modeTitle(MODE_BY_ID.H))}">
          <div class="word-big" style="font-size:19px">${cleanRaw(Data.ui(`第 ${round + 1} 關 · 搵出一樣嘅一對！`, `第 ${round + 1} 關 · 找出一樣的一對！`, `Level ${round + 1} · Find the matching pairs!`))}</div>
          <div class="word-sub">${cleanRaw(Data.ui(`配對 0 / ${pairCount}`, `配對 0 / ${pairCount}`, `Matched 0 / ${pairCount}`))}</div>
        </div>
        <div class="mem-grid cols-${Math.min(3, Math.max(2, pairCount))}" data-role="mem-grid">
          ${shuffled.map((c, i) => `
            <button type="button" class="mem-card" data-idx="${i}" aria-label="翻牌">
              <span class="mem-inner">
                <span class="mem-face mem-front">✨</span>
                <span class="mem-face mem-back">${vocabArt(c.item)}</span>
              </span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); renderHub(); });
    el.querySelectorAll('.mem-card').forEach((card) => {
      card.addEventListener('click', () => onMemFlip(card));
    });
  }

  function onMemFlip(card) {
    const M = S.mem;
    if (!M || M.lock) return;
    const idx = Number(card.dataset.idx);
    const tile = M.deck[idx];
    if (!tile) return;
    if (card.classList.contains('matched') || card.classList.contains('flipped')) return;

    card.classList.add('flipped');
    M.flipped.push({ card, tile });
    Data.sfx('tap');

    if (M.flipped.length < 2) return;

    const [a, b] = M.flipped;
    if (a.tile.pairId === b.tile.pairId) {
      M.lock = true;
      later(() => {
        a.card.classList.add('matched');
        b.card.classList.add('matched');
        Data.sfx('correct');
        burstFrom(b.card, 16);
        M.flipped = [];
        M.matched += 1;
        M.lock = false;
        const prog = el.querySelector('.word-sub');
        if (prog) prog.textContent = Data.ui(`配對 ${M.matched} / ${M.pairCount}`, `配對 ${M.matched} / ${M.pairCount}`, `Matched ${M.matched} / ${M.pairCount}`);
        if (M.matched >= M.pairCount) {
          S.locked = true;
          later(() => memRoundComplete(), 520);
        }
      }, 180);
    } else {
      M.lock = true;
      Data.sfx('wrong');
      [a.card, b.card].forEach((c) => {
        c.classList.remove('wobble');
        void c.offsetWidth;
        c.classList.add('wobble');
      });
      later(() => {
        a.card.classList.remove('flipped', 'wobble');
        b.card.classList.remove('flipped', 'wobble');
        M.flipped = [];
        M.lock = false;
      }, 750);
    }
  }

  function memRoundComplete() {
    const nextRound = S.memRound + 1;
    if (nextRound >= MEM_PAIRS.length) {
      Store.addFruits(MEM_REWARD_FRUIT);
      Store.addCoins(MEM_REWARD_COINS);
      refreshCoins();
      Data.sfx('fanfare');
      confetti(null, null, 26);
      el.innerHTML = `
        ${topbarHtml('🃏 ' + modeTitle(MODE_BY_ID.H))}
        <div class="learn-scroll">
          ${progDotsHtml(MEM_PAIRS.length)}
          <div class="prompt-card" role="group" aria-label="${cleanRaw(Data.ui('完成', '完成', 'Done'))}">
            <div class="art-frame"><span class="vocab-emoji">🎉</span></div>
            <div class="word-big">${cleanRaw(Data.ui('記憶力好叻呀！', '記憶力好棒呀！', 'Great Memory!'))}</div>
            <div class="word-sub">${cleanRaw(Data.ui('全部配對成功！', '全部配對成功！', 'All pairs matched!'))}</div>
            <div class="word-sub">${cleanRaw(Data.ui(`🍎 +${MEM_REWARD_FRUIT} 水果　🪙 +${MEM_REWARD_COINS} 金幣`, `🍎 +${MEM_REWARD_FRUIT} 水果　🪙 +${MEM_REWARD_COINS} 金幣`, `🍎 +${MEM_REWARD_FRUIT} Fruit · 🪙 +${MEM_REWARD_COINS} Coins`))}</div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%">
              <button type="button" class="candy-btn primary" data-act="again">${cleanRaw(Data.ui('🔁 再玩一局', '🔁 再玩一局', '🔁 Play Again'))}</button>
              <button type="button" class="candy-btn soft" data-act="hub">${cleanRaw(Data.ui('🏠 返去揀遊戲', '🏠 回去選遊戲', '🏠 Back to Games'))}</button>
            </div>
          </div>
        </div>
      `;
      el.querySelector('[data-act="back"]')?.addEventListener('click', () => renderHub());
      el.querySelector('[data-act="again"]')?.addEventListener('click', () => { Data.sfx('tap'); enterMode('H'); });
      el.querySelector('[data-act="hub"]')?.addEventListener('click', () => { Data.sfx('tap'); renderHub(); });
      return;
    }
    Data.sfx('star');
    S.round = nextRound;
    renderMemoryRound(nextRound);
  }

  /* ==================================================================
   *  MODE I — 開口吹氣球
   * ================================================================== */
  const BALLOON_STEP = 100 / 3;

  function renderBalloonRound() {
    const pool = bubbleItemPool();
    if (!pool.length) { Router.toast('揀一個主題先開始啦～'); renderHub(); return; }
    if (!S.balSeen) S.balSeen = new Set();

    let picked = Data.pickWeightedVocab(pool, 1, S.balSeen);
    if (!picked.length) { S.balSeen = new Set(); picked = Data.pickWeightedVocab(pool, 1, S.balSeen); }
    const target = picked[0];
    if (!target) { Router.toast('揀一個主題先開始啦～'); renderHub(); return; }
    S.balSeen.add(target.itemKey);

    S.current = { target };
    S.balloon = { pct: 0, popped: false };
    S.locked = false;

    const f = Data.formatWord(target);
    el.innerHTML = `
      ${topbarHtml('🎈 ' + modeTitle(MODE_BY_ID.I))}
      <div class="learn-scroll">
        ${progDotsHtml(ROUNDS)}
        <div class="prompt-card" role="group" aria-label="${cleanRaw(modeTitle(MODE_BY_ID.I))}">
          ${vocabArt(target)}
          <div class="word-big">${cleanRaw(f.main)}</div>
          ${f.sub ? `<div class="word-sub">${cleanRaw(f.sub)}</div>` : ''}
          <button type="button" class="candy-btn ghost" data-act="replay" style="min-height:44px;padding:6px 16px;font-size:14px">${cleanRaw(Data.ui('🔊 再聽一次', '🔊 再聽一次', '🔊 Listen Again'))}</button>
        </div>
        <div class="balloon-stage">
          <div class="balloon-orb" data-role="orb" aria-hidden="true"></div>
          <div class="air-track" data-role="air">
            <div class="air-fill" data-role="fill" style="width:0%"></div>
            <div class="air-pct" data-role="pct">0%</div>
          </div>
          <button type="button" class="candy-btn sky" data-act="blow" style="margin-top:12px;min-height:58px;padding:10px 30px;font-size:19px">${cleanRaw(Data.ui('💨 幫手吹！', '💨 幫忙吹！', '💨 Blow!'))}</button>
        </div>
      </div>
    `;

    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); renderHub(); });
    el.querySelector('[data-act="replay"]')?.addEventListener('click', () => speakTarget(target));
    el.querySelector('[data-act="blow"]')?.addEventListener('click', () => blowBalloon(BALLOON_STEP));
    applyBalloon(0);
    later(() => { if (!S.balloon.popped) speakTarget(target); }, 220);
    // Optional microphone attempt — silently fails if unavailable / denied.
    setupMicBlow();
  }

  function applyBalloon(pct) {
    const p = Math.max(0, Math.min(100, pct));
    const orb = el.querySelector('[data-role="orb"]');
    const fill = el.querySelector('[data-role="fill"]');
    const pctEl = el.querySelector('[data-role="pct"]');
    if (orb) orb.style.setProperty('--bscale', (0.65 + (p / 100) * 0.8).toFixed(3));
    if (fill) fill.style.width = `${p.toFixed(1)}%`;
    if (pctEl) pctEl.textContent = `${Math.round(p)}%`;
  }

  function blowBalloon(amount) {
    const B = S.balloon;
    if (!B || B.popped || S.locked) return;
    Data.sfx('tap');
    B.pct = Math.min(100, B.pct + amount);
    applyBalloon(B.pct);
    if (B.pct >= 100) {
      B.popped = true;
      S.locked = true;
      const orb = el.querySelector('[data-role="orb"]');
      if (orb) orb.classList.add('pop');
      Data.sfx('firework');
      burstFrom(orb || el.querySelector('.balloon-stage'), 22);
      speakTarget(S.current.target);
      Store.recordQuizResult(S.current.target.itemKey, true);
      S.round += 1;
      refreshCoins();
      const dots = el.querySelectorAll('.prog-dot');
      if (dots[S.round - 1]) { dots[S.round - 1].classList.remove('now'); dots[S.round - 1].classList.add('done'); }
      if (S.round >= ROUNDS) later(() => finishQuiz(), 850);
      else later(() => renderBalloonRound(), 850);
    }
  }

  function setupMicBlow() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !AC) return;
      stopMic();
      let aborted = false;
      navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
        if (aborted || S.dead || S.mode !== 'I' || !S.balloon || S.balloon.popped) {
          try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
          return;
        }
        S.mic = stream;
        try {
          S.micCtx = new AC();
          const src = S.micCtx.createMediaStreamSource(stream);
          const an = S.micCtx.createAnalyser();
          an.fftSize = 512;
          src.connect(an);
          const buf = new Uint8Array(an.fftSize);
          let loudTicks = 0;
          const tick = () => {
            if (!S.mic || !S.micCtx || S.dead) return;
            an.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            if (rms > 0.12) {
              loudTicks += 1;
              if (loudTicks >= 3) {
                loudTicks = 0;
                if (S.balloon && !S.balloon.popped && S.mode === 'I') blowBalloon(12);
              }
            } else {
              loudTicks = 0;
            }
            S.micTimer = rafId;
          };
          let rafId = null;
          const loop = () => {
            if (!S.mic || S.dead) return;
            tick();
            rafId = setTimeout(loop, 110);
            S.micTimer = rafId;
          };
          loop();
        } catch (e) {}
      }).catch(() => {});
      aborted = false;
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ boot */
  if (S.mode) enterMode(S.mode);
  else renderHub();

  return cleanup;
}
