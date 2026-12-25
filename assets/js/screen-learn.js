/* =========================================================================
 *  screen-learn.js — 第一部分：三個學習小遊戲 + 結算
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, sleep, shuffle, clamp } = C;
  const A = () => window.AudioKit;

  const MODES = {
    A: { id: 'A', name: '聽聲音，揀圖案', answerKind: 'picture' },
    B: { id: 'B', name: '睇圖案，揀字詞', answerKind: 'word' },
    C: { id: 'C', name: '睇字詞，揀圖案', answerKind: 'picture' },
    D: { id: 'D', name: '聽粵語，揀字詞', answerKind: 'word' },
    F: { id: 'F', name: '量詞小火車', answerKind: 'train' },
    G: { id: 'G', name: '戳泡泡認字', answerKind: 'minigame' },
    H: { id: 'H', name: '翻翻配對卡', answerKind: 'minigame' },
    I: { id: 'I', name: '開口吹氣球', answerKind: 'minigame' },
  };

  /** 呢個 mode 用唔用有圖嘅題目 */
  function itemOk(it, mode) {
    if (mode === 'D') {
      // 聽聲揀字：全部字都用得；英文模式跳過量詞（英文難對應）
      if (C.state.settings.textLang === 'en' && it.zhOnly) return false;
      return true;
    }
    if (it.zhOnly) return false; // 量詞冇圖，只喺 D / F 出現
    return true;
  }

  const Q = {
    mode: 'A',
    total: 5,
    idx: 0,
    score: 0,          // 每題 2 分（答啱第一次 2 / 第二次 1）
    correctCount: 0,
    attempts: 0,
    locked: false,
    cur: null,
    fruits: 0,
    queue: [],
    _gen: 0,
  };

  /* --------------------------------------------------------------- 題庫選擇 */
  function allTopics() {
    const list = [];
    for (const [id, t] of Object.entries(window.VOCAB)) {
      list.push({ id, zh: t.zh, en: t.en, emoji: t.emoji, items: t.items, artType: t.artType, zhOnly: !!t.zhOnly });
    }
    const at = window.buildAnimalTopic();
    list.push({ id: 'zoo', zh: at.zh, en: at.en, emoji: at.emoji, items: at.items, artType: 'animal' });
    // v2.0 屋企專屬自訂字卡主題（100% 本機 IndexedDB）
    if (C.state.settings.familyTopicEnabled !== false && window.FamilyDB && window.FamilyDB.buildTopic) {
      const ft = window.FamilyDB.buildTopic();
      if (ft && ft.items && ft.items.length) list.push(ft);
    }
    return list;
  }

  function activeTopics() {
    const ids = C.state.settings.topics || [];
    const list = allTopics().filter((t) => ids.includes(t.id));
    // 屋企專屬主題只要開啟且有字卡，自動加入遊戲
    const ft = allTopics().find((t) => t.id === 'family');
    if (ft && !list.find((t) => t.id === 'family')) list.push(ft);
    return list;
  }

  function pickTopics() {
    let ts = activeTopics();
    if (!ts.length) ts = allTopics();
    return ts;
  }

  /* ------------------------------------------------------------------ 發音 */
  function audioKey(item, lang) {
    if (item.topicId === 'family' && item.familyId) return 'fam/' + item.familyId;
    if (item.art && item.art.startsWith('animal:')) {
      return 'a/' + item.art.slice(7) + '/' + lang;
    }
    return 'v/' + item.topicId + '/' + item.index + '/' + lang;
  }
  function playWord(item) {
    const lang = C.state.settings.speakLang;
    const key = audioKey(item, lang);
    return A().play(key, { fallbackText: C.state.settings.textLang === 'en' ? item.en : item.zh, rate: C.state.settings.rate });
  }

  /* -------------------------------------------------------------- 字／圖 render */
  function picHtml(item) {
    if (item.photoDataUrl) {
      return `<div class="ans-pic"><img class="ai-item fam-quiz-img" src="${item.photoDataUrl}" alt="${C.escapeHtml(item.zh || '')}" /></div>`;
    }
    return `<div class="ans-pic">${window.Art.item(item)}</div>`;
  }
  function wordHtml(item) {
    const lang = C.state.settings.textLang;
    if (lang === 'en') return `<div class="ans-word"><span class="ans-en">${C.escapeHtml(item.en)}</span></div>`;
    return `<div class="ans-word"><span class="ans-han">${C.escapeHtml(C.zh(item.word || item.zh))}</span>${item.py ? `<span class="ans-py">${C.escapeHtml(item.py)}</span>` : ''}</div>`;
  }
  function bigWordHtml(item) {
    if (C.state.settings.textLang === 'en') {
      return `<span class="prompt-text"><span style="font-size:clamp(30px,9vw,52px);font-weight:900;color:#2a5fa8">${C.escapeHtml(item.en)}</span></span>`;
    }
    return `<span class="prompt-text"><span class="han-big">${C.escapeHtml(C.zh(item.word || item.zh))}</span></span>
            <span class="prompt-sub">${C.escapeHtml(item.py || '')}</span>`;
  }

  /* --------------------------------------------------- v2.0 記憶曲線智慧權重 */
  function itemStat(key) {
    const items = (C.state.progress.stats && C.state.progress.stats.items) || {};
    const rec = items[key] || { seen: 0, right: 0, wrong: 0, lastAt: 0 };
    const mistakes = C.state.progress.mistakes || {};
    if (mistakes[key] && mistakes[key] > rec.wrong) {
      return { ...rec, wrong: Number(mistakes[key]) || rec.wrong };
    }
    return rec;
  }
  function itemWeight(item) {
    const key = item.topicId + ':' + item.index;
    const st = itemStat(key);
    if (!st.seen) return item.topicId === 'family' ? 3.5 : 2.0; // 新字／屋企字優先
    const acc = st.right / Math.max(1, st.seen);
    const hours = (Date.now() - (st.lastAt || 0)) / 3600000;
    let w = 1.0;
    if (st.wrong > 0) w += st.wrong * 2.5 + (acc < 0.6 ? 2.0 : 0.6);
    if (hours > 12) w += 1.4;
    if (st.right >= 3 && st.wrong === 0) w = Math.max(0.55, w * 0.5);
    return Math.max(0.5, Math.min(18, w));
  }
  /** 自適應選項數：新手／剛錯 2 選 1，進步中 3 選 1，熟練 4 選 1 */
  function adaptiveOptionCount(target) {
    const st = itemStat(target.topicId + ':' + target.index);
    const totalQ = Number(C.state.progress.quizzes) || 0;
    if (st.wrong > st.right || (st.seen === 0 && totalQ < 3)) return 2;
    if (st.right >= 3 && st.right > st.wrong * 2) return 4;
    if (st.wrong > 0 || st.seen <= 1) return 3;
    return 4;
  }
  function weightedPickOrder(pool) {
    const remaining = pool.slice();
    const out = [];
    while (remaining.length) {
      let sum = 0;
      const ws = remaining.map((it) => { const w = itemWeight(it); sum += w; return w; });
      let r = Math.random() * sum;
      let idx = 0;
      for (let i = 0; i < ws.length; i++) {
        r -= ws[i];
        if (r <= 0) { idx = i; break; }
      }
      out.push(remaining.splice(idx, 1)[0]);
    }
    return out;
  }

  /* ------------------------------------------------------------------ 出題 */
  function buildQueue(mode) {
    const m = mode || Q.mode;
    const topics = pickTopics();
    const pool = [];
    const push = (list, tid, tidZh, zhOnly) => {
      list.forEach((it, i) => {
        const item = { ...it, topicId: tid, topicZh: tidZh, index: i, zhOnly: !!zhOnly || !!it.zhOnly };
        if (itemOk(item, m)) pool.push(item);
      });
    };
    for (const tp of topics) push(tp.items, tp.id, tp.zh, tp.zhOnly);
    if (!pool.length) for (const tp of allTopics()) push(tp.items, tp.id, tp.zh, tp.zhOnly);
    // 記憶曲線：高權重題目排入 queue 尾端（pop() 先抽到！）
    return weightedPickOrder(pool).reverse();
  }

  function flatten(topicList) {
    const out = [];
    for (const t of topicList) t.items.forEach((it, i) => out.push({ ...it, topicId: t.id, topicZh: t.zh, index: i, zhOnly: !!t.zhOnly || !!it.zhOnly }));
    return out.filter((it) => itemOk(it, Q.mode));
  }

  function nextQuestion() {
    if (!Q.queue.length) Q.queue = buildQueue(Q.mode);
    const target = Q.queue.pop();
    const optCount = adaptiveOptionCount(target);
    const needDistractors = Math.max(1, optCount - 1);
    const topics = pickTopics();
    const sameTopic = topics.find((t) => t.id === target.topicId);
    const isTarget = (it) => it.index === target.index && it.topicId === target.topicId;
    const usedArt = new Set([target.art]);
    const usedWord = new Set([target.zh + '|' + target.en]);
    const distractors = [];
    const take = (pool) => {
      for (const it of shuffle(pool)) {
        if (distractors.length >= needDistractors) return;
        if (isTarget(it)) continue;
        // 唔好用同一個 family（例如狐狸 vs 耳郭狐）
        if (target.family && it.family === target.family) continue;
        if (usedArt.has(it.art) || usedWord.has(it.zh + '|' + it.en)) continue;
        usedArt.add(it.art);
        usedWord.add(it.zh + '|' + it.en);
        distractors.push(it);
      }
    };
    // 1) 同一個題目庫
    if (sameTopic) take(sameTopic.items.map((it, i) => ({ ...it, topicId: sameTopic.id, index: i })));
    // 2) 其他已選題目庫
    if (distractors.length < needDistractors) take(flatten(topics));
    // 3) 所有題目庫（保證夠選項）
    if (distractors.length < needDistractors) take(flatten(allTopics()));
    while (distractors.length < needDistractors) {
      const all = flatten(allTopics()).filter((it) => !isTarget(it));
      const it = C.pick(all);
      if (it) distractors.push(it); else break;
    }
    const options = shuffle([target, ...distractors]);
    Q.cur = { target, options, optCount, attempt: 0, answered: false };
    renderQuestion();
  }

  function renderQuestion() {
    const { target, options } = Q.cur;
    Q.locked = false;
    Q.attempts = 0;

    // 進度點
    const dots = $('#quiz-dots');
    if (dots) {
      dots.innerHTML = '';
      for (let i = 0; i < Q.total; i++) {
        const d = document.createElement('i');
        d.className = 'qp-dot' + (i < Q.idx ? ' done' : i === Q.idx ? ' now' : '');
        dots.appendChild(d);
      }
    }

    // 題目提示
    const prompt = $('#quiz-prompt');
    const showSpeaker = Q.mode === 'A' || Q.mode === 'D';
    const speaker = $('#quiz-speaker');
    if (speaker) speaker.style.display = showSpeaker ? 'grid' : 'none';
    const pt = $('#quiz-prompt-text');
    const ps = $('#quiz-prompt-sub');
    if (Q.mode === 'D') {
      pt.innerHTML = '';
      ps.textContent = C.state.settings.textLang === 'en' ? 'Listen! Which word?' : '聽下係邊個字？';
      $('#quiz-speaker').classList.add('playing');
      playWord(target).then(() => { const s = $('#quiz-speaker'); if (s) s.classList.remove('playing'); });
    } else if (Q.mode === 'A') {
      pt.innerHTML = '';
      ps.textContent = '聽下係咩？揀正確嘅圖案！';
      $('#quiz-speaker').classList.add('playing');
      playWord(target).then(() => { const s = $('#quiz-speaker'); if (s) s.classList.remove('playing'); });
    } else if (Q.mode === 'B') {
      pt.innerHTML = target.photoDataUrl
        ? `<span class="prompt-pic"><img class="ai-item fam-quiz-img" src="${target.photoDataUrl}" alt="${C.escapeHtml(target.zh || '')}" /></span>`
        : `<span class="prompt-pic">${window.Art.item(target)}</span>`;
      ps.textContent = C.state.settings.textLang === 'en' ? 'Which word?' : '邊個字詞係啱嘅？';
      if (C.state.settings.speakLang) A().play(audioKey(target, C.state.settings.speakLang));
    } else {
      pt.innerHTML = bigWordHtml(target);
      ps.textContent = C.state.settings.textLang === 'en' ? 'Which picture?' : '邊幅圖係啱嘅？';
      A().play(audioKey(target, C.state.settings.speakLang));
    }

    // 預載今題會用到嘅音檔（減少第一次播放嘅等待）
    try {
      const keys = [];
      for (const it of options) {
        keys.push(audioKey(it, C.state.settings.speakLang));
        keys.push(audioKey(it, 'yue'));
      }
      window.AudioKit.preload(keys, 4);
    } catch (e) {}

    // 答案（支援自適應 2 / 3 / 4 個選項）
    const ansEl = $('#quiz-answers');
    const picAnswers = Q.mode === 'A' || Q.mode === 'C';
    const nOpt = options.length;
    if (picAnswers) {
      ansEl.className = 'answers ' + (nOpt === 2 ? 'cols-2-one' : nOpt === 3 ? 'cols-3-smart' : 'cols-2');
    } else {
      ansEl.className = 'answers ' + (C.state.settings.textLang === 'en' ? 'cols-1' : (nOpt === 2 ? 'cols-2-one' : nOpt === 3 ? 'cols-3-smart' : 'cols-2'));
    }
    ansEl.innerHTML = '';
    ansEl.classList.add('q-hide');
    options.forEach((it) => {
      const btn = document.createElement('button');
      btn.className = 'answer';
      btn.dataset.id = it.topicId + ':' + it.index;
      btn.innerHTML = picAnswers ? picHtml(it) : wordHtml(it);
      btn.addEventListener('click', () => choose(btn, it));
      ansEl.appendChild(btn);
    });
    // 等語音準備好（最多 2 秒）才顯示四個答案
    {
      const token = (Q.renderToken = (Q.renderToken || 0) + 1);
      const key = C.speakKeyOf(target, 'audio');
      const reveal = () => {
        if (token !== Q.renderToken) return;
        ansEl.classList.remove('q-hide');
        try { window.AudioKit.preload(options.map((it) => audioKey(it, C.state.settings.speakLang)), 4); } catch (e) {}
      };
      const played = (Q.mode === 'A' || Q.mode === 'D') ? playWord(target) : Promise.resolve();
      Promise.race([
        Promise.resolve(played).catch(() => {}),
        new Promise((r) => setTimeout(r, 2000)),
      ]).then(reveal);
    }
  }

  /* ------------------------------------------------------------------ 作答 */
  async function choose(btn, item) {
    if (Q.locked) return;
    const { target } = Q.cur;
    const isRight = item.topicId === target.topicId && item.index === target.index;
    try { C.recordItem(target.topicId + ':' + target.index, isRight); } catch (e) {}
    C.haptic();
    if (isRight) {
      Q.locked = true;
      btn.classList.add('correct');
      $$('#quiz-answers .answer').forEach((el) => { if (el !== btn) el.classList.add('dim'); });
      const gained = Q.attempts === 0 ? 2 : Q.attempts === 1 ? 1 : 0;
      Q.score += gained;
      Q.correctCount++;
      Q.fruits += gained;
      C.state.progress.quizzes = (C.state.progress.quizzes || 0) + 1;
      C.state.progress.correct = (C.state.progress.correct || 0) + 1;
      C.save();
      A().correct();
      feedback('👍');
      // 顯示生果
      if (gained > 0) {
        const f = document.createElement('div');
        f.className = 'fly-score';
        f.textContent = '+' + gained + ' 🍎';
        f.style.left = btn.getBoundingClientRect().left + btn.offsetWidth / 2 + 'px';
        f.style.top = btn.getBoundingClientRect().top + 10 + 'px';
        f.style.position = 'fixed';
        document.body.appendChild(f);
        setTimeout(() => f.remove(), 1100);
      }
      // 播正確答案嘅讀音
      setTimeout(() => A().play(audioKey(target, C.state.settings.speakLang), {}), 260);
      await sleep(C.state.settings.autoNext ? 1250 : 900);
      Q.idx++;
      if (Q.idx >= Q.total) finish();
      else nextQuestion();
    } else {
      Q.attempts++;
      // v2.0 溫柔回饋：零紅叉，輕微搖晃＋輕微發光提示正確答案
      btn.classList.add('gentle-wrong');
      A().wrong();
      if (C.state.settings.easyMode) {
        feedback('🌟');
        setTimeout(() => btn.classList.remove('gentle-wrong'), 650);
        // 溫柔發光提示正確答案（唔挫敗！）
        const rightBtn = $$('#quiz-answers .answer').find((el) => el.dataset.id === target.topicId + ':' + target.index);
        if (rightBtn) rightBtn.classList.add('gentle-hint');
        setTimeout(() => A().play(C.phrase('try-again')), 240);
        if (Q.mode === 'A' || Q.mode === 'D') setTimeout(() => playWord(target), 1400);
        else if (Q.mode === 'C') setTimeout(() => A().play(audioKey(target, C.state.settings.speakLang)), 1400);
      } else {
        Q.locked = true;
        const rightBtn = $$('#quiz-answers .answer').find((el) => el.dataset.id === target.topicId + ':' + target.index);
        if (rightBtn) rightBtn.classList.add('correct');
        btn.classList.remove('gentle-wrong');
        btn.classList.add('dim');
        feedback('💪');
        await sleep(1400);
        Q.idx++;
        if (Q.idx >= Q.total) finish();
        else nextQuestion();
      }
    }
  }

  function feedback(txt) {
    const el = $('#quiz-feedback');
    if (!el) return;
    el.textContent = txt;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 900);
  }

  /* ------------------------------------------------------------------ 結算 */
  function finish() {
    const stars = Q.score >= 9 ? 3 : Q.score >= 6 ? 2 : Q.score >= 3 ? 1 : 0;
    const p = C.state.progress;
    p.fruits += Q.fruits;
    p.fruitsLifetime = (p.fruitsLifetime || 0) + Q.fruits;
    const coinsBonus = Math.max(3, stars * 3 + 2);
    if (window.Profile && window.Profile.addCoins) window.Profile.addCoins(coinsBonus, true);
    C.save();
    window.Profile.refreshFruitBars(true);
    if (window.Profile.refreshCoinBars) window.Profile.refreshCoinBars(true);

    // 結算畫面
    const st = $('#result-stars');
    if (st) {
      st.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        st.insertAdjacentHTML('beforeend', `<svg class="star ${i < stars ? 'on' : 'off'}" viewBox="0 0 24 24"><path d="M12 2.4l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6L2.4 9.4l6.7-.9z"/></svg>`);
      }
    }
    const title = $('#result-title');
    if (title) title.textContent = stars >= 3 ? '嘩！好犀利呀！' : stars === 2 ? '好叻呀！' : stars === 1 ? '做得好好！' : '多謝你陪我玩！';
    const sub = $('#result-sub');
    if (sub) sub.textContent = `你答啱咗 ${Q.correctCount} / ${Q.total} 題`;
    const fh = $('#result-fruits');
    if (fh) {
      fh.innerHTML = '';
      for (let i = 0; i < Q.fruits; i++) {
        const s = document.createElement('span');
        s.className = 'fh-ico';
        s.textContent = window.Game.FRUIT_EMOJI[i % window.Game.FRUIT_EMOJI.length];
        s.style.animationDelay = i * 0.08 + 's';
        fh.appendChild(s);
      }
      if (!Q.fruits) fh.innerHTML = '<span class="fh-ico">✨</span>';
    }
    C.go('result');
    A().star();
    setTimeout(() => A().play(C.phrase('all-done')), 400);
    setTimeout(() => A().play(C.phrase('fruits-earned')), 2100);
  }

  /* ------------------------------------------------------------------ 開始 */
  function startGame(mode, opts) {
    if (mode === 'F') {
      if (window.TrainGame && window.TrainGame.start) window.TrainGame.start(opts);
      return;
    }
    if (mode === 'G' || mode === 'H' || mode === 'I') {
      if (window.MiniGames && window.MiniGames.start) window.MiniGames.start(mode, opts);
      return;
    }
    opts = opts || {};
    Q.mode = mode;
    Q.total = opts.total || 5;
    Q.idx = 0;
    Q.score = 0;
    Q.correctCount = 0;
    Q.attempts = 0;
    Q.fruits = 0;
    Q.queue = buildQueue(mode);
    C.go('quiz');
    A().pop();
    setTimeout(() => {
      nextQuestion();
      const titles = { A: 'game-a-title', B: 'game-b-title', C: 'game-c-title' };
      A().play(C.phrase(titles[mode]));
    }, 260);
  }

  /* --------------------------------------------------------------- 學習選單 */
  function renderLearnMenu() {
    const prev = $('#learn-topics');
    if (!prev) return;
    const ts = pickTopics();
    prev.innerHTML = '<div class="tp-title">今次嘅題目庫</div><div class="topic-chips">' +
      ts.map((t) => `<span class="topic-chip"><span class="tc-e">${t.emoji || ''}</span>${C.escapeHtml(C.zh(t.zh))}</span>`).join('') +
      '</div>';
  }

  function bind() {
    $$('#screen-learn [data-quiz]').forEach((el) => {
      el.addEventListener('click', () => {
        C.haptic();
        startGame(el.dataset.quiz);
      });
    });
    const speaker = $('#quiz-speaker');
    if (speaker) {
      speaker.addEventListener('click', () => {
        if (!Q.cur) return;
        A().tap();
        A().play(audioKey(Q.cur.target, C.state.settings.speakLang));
      });
    }
    const quit = $('[data-quiz-quit]');
    if (quit) quit.addEventListener('click', () => { A().stop(); C.back('learn'); });
    const again = $('#result-again');
    if (again) again.addEventListener('click', () => startGame(Q.mode));
  }

  C.registerScreen('learn', { enter() { renderLearnMenu(); window.Game.hideTip(); } });
  C.registerScreen('quiz', { enter() {}, leave() { A().stop(); } });
  C.registerScreen('result', { enter() {}, leave() { A().stop(); } });

  document.addEventListener('DOMContentLoaded', bind);

  window.LearnGame = { startGame, allTopics, activeTopics, adaptiveOptionCount, itemWeight };
})();
