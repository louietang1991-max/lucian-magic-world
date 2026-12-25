/* =========================================================================
 *  screen-feed.js — 餵食 v2：五段流程
 *   stage-feed（至愛餐盤 + 兩種餵食手感）
 *   → stage-full（摸肚仔打飽嗝）
 *   → stage-dance（可選開飯慶祝舞）
 *   → reveal（獎勵卡 + 親密度）
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, clamp, rnd, rndInt, pick } = C;
  const A = () => window.AudioKit;

  /* 節拍模式：保留原本三段拍子 */
  const PATTERNS = [
    { id: 'steady', zh: '平均四拍', bpm: 88, beats: 4, active: [0, 1, 2, 3] },
    { id: 'skip', zh: '停一拍（1·2·_·4）', bpm: 84, beats: 4, active: [0, 1, 3] },
    { id: 'waltz', zh: '三拍（1·2·3）', bpm: 96, beats: 3, active: [0, 1, 2] },
  ];
  function pickPattern() {
    const base = Number((C.state && C.state.settings && C.state.settings.tempo) || 88);
    const p = PATTERNS[Math.floor(Math.random() * PATTERNS.length)];
    return { ...p, bpm: Math.round(Math.max(60, Math.min(120, base + (p.bpm - 88)))) };
  }

  const BITE_GOAL = 3;
  const RAINBOW_EMOJI = '🌈';
  const FAV_EMOJI = '💖';

  /* ================================================================== 狀態 */
  const F = {
    animal: null,
    stage: 'idle',          // idle → feed → full → dance → done
    tray: [],
    bites: 0,
    favHits: 0,
    rainbowUsed: false,
    bond: { xp: 0, lv: 1, title: '新朋友', nextXp: 3, pct: 0 },
    bondPending: 0,
    bondBefore: 1,
    bondAfter: 1,
    lvUp: false,
    lvUpToast: '',
    rubs: 0,
    rubBonus: 0,
    fullPct: 0,
    danceHits: 0,
    danceBonus: 0,
    coins: 0,
    pattern: PATTERNS[0],
    geo: null,
    timers: [],
    drag: null,
    token: 0,
  };

  function later(fn, ms) {
    const t = setTimeout(() => {
      const i = F.timers.indexOf(t);
      if (i >= 0) F.timers.splice(i, 1);
      fn();
    }, ms);
    F.timers.push(t);
    return t;
  }
  function clearTimers() {
    F.timers.forEach(clearTimeout);
    F.timers = [];
  }

  /* ================================================================== 工具 */
  function screenEl() { return document.getElementById('screen-feed'); }
  function rectOf(el) { return el ? el.getBoundingClientRect() : null; }

  /* 音效安全呼叫：v2 audio.js 有 burp / sneeze / firework；舊版就用相近音效頂住 */
  const SFX_ALIAS = {
    burp: 'pop',
    sneeze: 'pop',
    firework: 'fanfare',
  };
  function sfx(name, arg) {
    try {
      const a = A();
      if (!a) return;
      if (typeof a[name] === 'function') { a[name](arg); return; }
      const alias = SFX_ALIAS[name];
      if (alias && typeof a[alias] === 'function') a[alias](arg);
    } catch (e) {}
  }
  function sayText(text, opts) {
    try {
      const a = A();
      if (a && typeof a.say === 'function') {
        const p = a.say(text, opts);
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) {}
  }
  function stopAudio() {
    try { if (A()) A().stop(); } catch (e) {}
    try { if (window.Metro) window.Metro.stop(); } catch (e) {}
  }
  function haptic() { try { C.haptic(); } catch (e) {} }

  /* ============================================================ v2 UI 建構 */
  function ensureCanvas() {
    const s = screenEl();
    if (!s || document.getElementById('feed-arc-svg')) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('id', 'feed-arc-svg');
    svg.setAttribute('class', 'feed-arc-svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<path id="feed-arc-path" d="" stroke-dasharray="2 14" stroke-linecap="round"></path>' +
      '<circle id="feed-arc-dot" cx="0" cy="0" r="9"></circle>';
    s.appendChild(svg);
  }

  function ensureUi() {
    const s = screenEl();
    if (!s) return;
    ensureCanvas();

    /* 思想泡泡 */
    if (!document.getElementById('feed-thought')) {
      const th = document.createElement('div');
      th.id = 'feed-thought';
      th.className = 'feed-thought';
      th.innerHTML =
        '<span class="ft-heart">' + FAV_EMOJI + '</span>' +
        '<span class="ft-food" id="ft-food"></span>' +
        '<span class="ft-txt" id="ft-txt"></span>';
      s.appendChild(th);
    }

    /* 飽肚心心 */
    if (!document.getElementById('feed-fullness')) {
      const fl = document.createElement('div');
      fl.id = 'feed-fullness';
      fl.className = 'feed-fullness';
      fl.innerHTML = '<i></i><i></i><i></i>';
      s.appendChild(fl);
    }

    /* 模式提示 */
    if (!document.getElementById('feed-mode-pill')) {
      const mp = document.createElement('div');
      mp.id = 'feed-mode-pill';
      mp.className = 'feed-mode-pill';
      s.appendChild(mp);
    }

    /* 餐盤 */
    if (!document.getElementById('feed-tray')) {
      const tr = document.createElement('div');
      tr.id = 'feed-tray';
      tr.className = 'feed-tray';
      s.appendChild(tr);
    }

    /* 摸肚 UI */
    if (!document.getElementById('feed-full-ui')) {
      const fu = document.createElement('div');
      fu.id = 'feed-full-ui';
      fu.className = 'feed-full-ui hide';
      fu.innerHTML =
        '<div class="ffu-prompt">摸摸佢個肚仔或頭仔啦！</div>' +
        '<div class="ffu-bar"><i id="ffu-fill"></i></div>' +
        '<div class="ffu-actions">' +
          '<button class="btn ghost" id="ffu-skip" type="button">繼續 ▸</button>' +
        '</div>';
      s.appendChild(fu);
    }

    /* 舞蹈 UI */
    if (!document.getElementById('feed-dance-ui')) {
      const du = document.createElement('div');
      du.id = 'feed-dance-ui';
      du.className = 'feed-dance-ui hide';
      du.innerHTML =
        '<div class="fdu-title">開飯慶祝舞！</div>' +
        '<div class="fdu-pattern" id="fdu-pattern"></div>' +
        '<div class="fdu-dots" id="fdu-dots"></div>' +
        '<div class="fdu-hands" id="fdu-hands"><span>👏</span><span>👏</span></div>' +
        '<div class="fdu-actions">' +
          '<button class="btn primary" id="feed-dance-btn" type="button">拍手跳舞！</button>' +
          '<button class="btn ghost" id="feed-dance-skip" type="button">跳過 ▸</button>' +
        '</div>';
      s.appendChild(du);
    }

    /* 廚房解鎖掣 */
    if (!document.getElementById('feed-kitchen-btn')) {
      const kb = document.createElement('button');
      kb.id = 'feed-kitchen-btn';
      kb.type = 'button';
      kb.className = 'feed-kitchen-btn hide';
      kb.textContent = '🍳 魔法料理機';
      s.appendChild(kb);
    }

    /* 動物反應層 */
    if (!document.getElementById('feed-reaction')) {
      const an = $('#feed-animal');
      if (an) {
        const r = document.createElement('div');
        r.id = 'feed-reaction';
        r.className = 'animal-reaction';
        an.appendChild(r);
      }
    }
    /* 刪除殘留嘅舊節奏介面 */
    ['rhythm-ready', 'beat-hands', 'beat-hit', 'count-pop'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
  }

  /* ================================================================ 幾何 */
  function computeGeo() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const g = {
      W, H,
      animal: { x: W * 0.5, y: Math.max(H * 0.36, 280), s: Math.min(W * 0.62, H * 0.32) },
      circle: { x: W * 0.5, y: H * 0.6, r: Math.min(W * 0.27, H * 0.13, 140) },
      thought: { x: Math.min(W - 110, W * 0.78), y: Math.max(150, H * 0.22) },
    };
    F.geo = g;
    return g;
  }

  function applyGeo() {
    const g = computeGeo();
    const s = screenEl();
    if (!s) return;
    const animal = $('#feed-animal');
    if (animal) {
      animal.style.left = g.animal.x + 'px';
      animal.style.top = g.animal.y + 'px';
      animal.style.width = g.animal.s + 'px';
      animal.style.height = g.animal.s + 'px';
    }
    const circle = $('#feed-circle');
    if (circle) {
      circle.style.width = g.circle.r * 2 + 'px';
      circle.style.height = g.circle.r * 2 + 'px';
      circle.style.left = g.circle.x - g.circle.r + 'px';
      circle.style.top = g.circle.y - g.circle.r + 'px';
    }
    const tray = $('#feed-tray');
    if (tray) {
      tray.style.left = '50%';
      tray.style.bottom = 'calc(46px + var(--safe-b))';
      tray.style.top = 'auto';
    }
    const th = $('#feed-thought');
    if (th) {
      if (g.W <= 540) {
        th.style.left = 'auto';
        th.style.right = '12px';
      } else {
        const tw = Math.max(180, th.offsetWidth || 180);
        th.style.right = 'auto';
        th.style.left = clamp(g.animal.x + g.animal.s * 0.14, 12, Math.max(12, g.W - tw - 16)) + 'px';
      }
      th.style.top = Math.max(114, g.animal.y - g.animal.s * 0.56 - 60) + 'px';
    }
    const kb = $('#feed-kitchen-btn');
    if (kb) {
      kb.style.left = '14px';
      kb.style.right = 'auto';
      kb.style.top = 'calc(68px + var(--safe-t))';
    }
    const fl = $('#feed-fullness');
    if (fl) {
      fl.style.left = (g.animal.x + g.animal.s * 0.24) + 'px';
      fl.style.top = (g.animal.y - g.animal.s * 0.46) + 'px';
    }
    const mp = $('#feed-mode-pill');
    if (mp) mp.style.top = Math.max(118, g.animal.y + g.animal.s * 0.5 + 8) + 'px';
  }

  /* ================================================================ 階段 */
  function setStage(name) {
    F.stage = name;
    const s = screenEl();
    if (!s) return;
    s.classList.remove('stage-feed', 'stage-full', 'stage-dance', 'stage-done');
    s.classList.add('stage-' + name);
  }

  function show(el, on) {
    if (!el) return;
    if (on) el.classList.remove('hide');
    else el.classList.add('hide');
  }

  /* ============================================================== 開始 */
  function start(spot) {
    const a = spot && spot.animal ? spot.animal : F.animal;
    if (a) F.animal = a;
    F.token++;
    clearTimers();
    cleanupDrag();
    stopDanceTimers();
    stopAudio();
    F.fullDone = false;
    F.fullStart = 0;
    F.danceEnded = false;
    F.bites = 0;
    F.favHits = 0;
    F.rainbowUsed = false;
    F.bondPending = 0;
    F.bondBefore = 1;
    F.bondAfter = 1;
    try {
      if (a && window.Profile && window.Profile.bondInfo) {
        const info = window.Profile.bondInfo(a.id);
        if (info) { F.bond = info; F.bondBefore = info.lv || 1; F.bondAfter = info.lv || 1; }
      }
    } catch (e) {}
    F.lvUp = false;
    F.lvUpToast = '';
    F.rubs = 0;
    F.rubBonus = 0;
    F.fullPct = 0;
    F.danceHits = 0;
    F.danceBonus = 0;
    F.danceBonusCoins = 0;
    F.coins = 0;

    ensureUi();
    try { window.Profile.ensureFruits(BITE_GOAL); } catch (e) {}
    C.go('feed');
    later(() => {
      if (!F.animal) return;
      applyGeo();
      setupScreenTheme();
      resetAnimal();
      buildTray();
      renderAnimal();
      renderThought();
      renderFullness();
      renderTitle();
      setStage('feed');
      show($('#feed-full-ui'), false);
      show($('#feed-dance-ui'), false);
      show($('#feed-tray'), true);
      show($('#feed-thought'), true);
      show($('#feed-fullness'), true);
      updateKitchenBtn();
      const tipEl = $('#feed-tip');
      if (tipEl) tipEl.classList.remove('show');
      renderModePill();
      // 開場：動物由暖色浮現
      const an = $('#feed-animal');
      if (an) {
        an.classList.remove('revealed');
        requestAnimationFrame(() => {
          an.classList.add('revealed');
          an.classList.remove('anim-hop');
          void an.offsetWidth;
          an.classList.add('anim-hop');
          later(() => an.classList.remove('anim-hop'), 700);
        });
      }
      setHint('揀一樣佢最鍾意食嘅嘢！');
      sfx('pop');
      sayText(F.animal ? (C.animalName(F.animal) + '肚餓啦！') : '肚餓啦！', { rate: 0.95 });
    }, 90);
  }

  function setupScreenTheme() {
    const s = screenEl();
    if (!s) return;
    s.classList.remove('stage-feed', 'stage-full', 'stage-dance', 'stage-done');
    s.classList.remove(
      'feed-beach', 'feed-sea', 'feed-underwater', 'feed-river',
      'feed-forest', 'feed-grass', 'feed-desert', 'feed-snow',
      'feed-dino', 'feed-farm'
    );
    const themeName =
      (F.animal && F.animal.loc) ||
      (window.Explore && window.Explore.state && window.Explore.state.location &&
        window.Explore.state.location.theme) || 'forest';
    s.classList.add('feed-' + themeName);
  }

  function resetAnimal() {
    const an = $('#feed-animal');
    if (!an) return;
    an.classList.remove(
      'anim-eat', 'anim-hop', 'anim-spin', 'anim-bounce', 'anim-tongue',
      'anim-sneeze', 'anim-laugh', 'anim-squint', 'anim-burp', 'anim-sway', 'anim-leap'
    );
    an.classList.remove('zones');
    const r = $('#feed-reaction');
    if (r) r.classList.remove('on');
  }

  function renderAnimal() {
    const box = $('#feed-animal-art');
    const nm = $('#feed-animal-name');
    const wrap = $('#feed-animal');
    if (!box || !F.animal) return;
    box.innerHTML = window.Art.animal(F.animal.id);
    if (nm) nm.textContent = '';
    if (wrap) wrap.classList.remove('revealed');
  }

  function renderTitle() {
    const t = $('#feed-title');
    if (!t) return;
    t.textContent = '餵 ' + (F.animal ? C.animalName(F.animal) : '動物');
  }

  function renderHint() {
    if (F.stage !== 'feed') return;
    const left = Math.max(0, BITE_GOAL - F.bites);
    setHint(left > 0 ? ('仲差 ' + left + ' 啖！') : '食飽飽啦！');
  }

  function setHint(text) {
    const hint = $('#feed-hint');
    if (hint) hint.textContent = text;
  }

  /* ============================================================ 思想泡泡 */
  function renderThought() {
    const th = $('#feed-thought');
    if (!th || !F.animal) return;
    const d = window.DietData && window.DietData.getDiet
      ? window.DietData.getDiet(F.animal.id)
      : null;
    const fav = d && d.fav ? d.fav : { emoji: '🍎', zh: '蘋果', en: 'Apple' };
    const food = $('#ft-food');
    const txt = $('#ft-txt');
    if (food) {
      food.innerHTML = fav.img
        ? `<img class="food-3d-img" src="${C.escapeHtml(fav.img)}" alt="${C.escapeHtml(C.zh(fav.zh || ''))}" draggable="false" onerror="this.replaceWith(document.createTextNode('${fav.emoji}'))">`
        : fav.emoji;
    }
    if (txt) {
      txt.innerHTML = '至愛食物<small>' + C.escapeHtml(C.zh(fav.zh || fav.en || '')) + '</small>';
    }
    th.classList.remove('hide', 'pulse');
  }

  function pulseThought() {
    const th = $('#feed-thought');
    if (!th) return;
    th.classList.remove('pulse');
    void th.offsetWidth;
    th.classList.add('pulse');
    later(() => th.classList.remove('pulse'), 650);
  }

  /* ============================================================ 飽肚心心 */
  function renderFullness() {
    const fl = $('#feed-fullness');
    if (!fl) return;
    const hearts = $$('i', fl);
    hearts.forEach((h, i) => {
      h.classList.toggle('on', i < F.bites);
      if (i < F.bites) h.textContent = pick(['💗', '💖', '❤️']);
      else h.textContent = '🤍';
    });
  }

  /* ============================================================ 模式提示 */
  function renderModePill() {
    const mp = $('#feed-mode-pill');
    if (!mp) return;
    const d = F.diet || (F.animal && window.DietData ? window.DietData.getDiet(F.animal.id) : null);
    const style = d && d.style === 'toss' ? 'toss' : 'hand';
    mp.textContent = style === 'toss'
      ? '拉高拋物線掟俾佢接，或者撳一下！'
      : '親手拖到佢嘴邊，或者輕輕撳一下！';
  }

  /* ================================================================ 餐盤 */
  function buildTray() {
    const tray = $('#feed-tray');
    if (!tray || !F.animal) return;
    const data = window.DietData && window.DietData.buildTray
      ? window.DietData.buildTray(F.animal.id)
      : { items: [], diet: { style: 'hand', fav: { emoji: '🍎', zh: '蘋果', en: 'Apple' } } };
    F.diet = data.diet || null;
    const items = (data.items || []).map((it) => ({ ...it }));
    const list = items.slice();
    // 彩虹大餐（如有）
    if (C.state && C.state.progress && Number(C.state.progress.rainbowMeals) > 0) {
      list.push({
        id: 'rainbow', emoji: RAINBOW_EMOJI, zh: '超級彩虹大餐', en: 'Rainbow Feast', kind: 'rainbow',
      });
    }
    F.tray = list;
    tray.innerHTML = '';
    list.forEach((food) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'food-card';
      card.setAttribute('data-kind', food.kind);
      card.setAttribute('data-food-id', food.id);
      let html = '';
      if (food.kind === 'rainbow') html += '<span class="spark">✨</span>';
      html +=
        '<span class="fc-emoji">' + (food.img
          ? `<img class="food-3d-img" src="${C.escapeHtml(food.img)}" alt="${C.escapeHtml(C.zh(food.zh || ''))}" draggable="false" onerror="this.replaceWith(document.createTextNode('${food.emoji}'))">`
          : food.emoji) + '</span>' +
        '<span class="fc-name">' + C.escapeHtml(C.zh(food.zh || food.en || '')) + '</span>' +
        '<span class="fc-en">' + C.escapeHtml(food.en || '') + '</span>';
      card.innerHTML = html;
      card.addEventListener('pointerdown', (e) => {
        F._lastPointerFeed = Date.now();
        onCardDown(e, card, food);
      });
      card.addEventListener('click', (e) => {
        // 支援鍵盤／無障礙／純 click 觸發（唔會同 pointerdown 重複觸發）
        if (F.stage !== 'feed' || card.classList.contains('eaten')) return;
        if (Date.now() - (F._lastPointerFeed || 0) < 350) return;
        e.preventDefault();
        feedFood(food, card, { tap: true, x: F.geo ? F.geo.cx : 195, y: F.geo ? F.geo.H - 120 : 700 });
      });
      tray.appendChild(card);
    });
  }

  function cardFor(food) {
    const id = food && food.id ? food.id : '';
    return document.querySelector('#feed-tray .food-card[data-food-id="' + String(id).replace(/"/g, '\\"') + '"]');
  }
  function setCardState(food, state) {
    const card = cardFor(food);
    if (!card) return;
    card.classList.remove('lifted', 'eaten', 'tap-hint');
    if (state) card.classList.add(state);
  }

  /* ======================================================= 拖曳／拋接手感 */
  function onCardDown(e, card, food) {
    if (F.stage !== 'feed') return;
    if (card.classList.contains('eaten')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const r = rectOf(card);
    const d = {
      food, card,
      sx: e.clientX, sy: e.clientY,
      x: e.clientX, y: e.clientY,
      moved: false,
      clone: null,
    };
    F.drag = d;
    try { card.setPointerCapture(e.pointerId); } catch (err) {}
    bindDragListeners();
    makeClone(d);
  }

  function bindDragListeners() {
    window.addEventListener('pointermove', onDragMove, { passive: false });
    window.addEventListener('pointerup', onDragUp);
    window.addEventListener('pointercancel', onDragUp);
  }
  function unbindDragListeners() {
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragUp);
    window.removeEventListener('pointercancel', onDragUp);
  }

  function makeClone(d) {
    const c = document.createElement('div');
    c.className = 'feed-drag';
    if (d.food.img) {
      c.innerHTML = `<img class="food-3d-img" src="${C.escapeHtml(d.food.img)}" alt="" draggable="false" onerror="this.replaceWith(document.createTextNode('${d.food.emoji || '🍎'}'))">`;
    } else {
      c.textContent = d.food.emoji || '🍎';
    }
    c.style.setProperty('--dx', (d.x - 28) + 'px');
    c.style.setProperty('--dy', (d.y - 34) + 'px');
    c.style.setProperty('--sc', '0.85');
    document.body.appendChild(c);
    d.clone = c;
  }

  function onDragMove(e) {
    const d = F.drag;
    if (!d) return;
    if (F.stage !== 'feed') { cancelDrag(false); return; }
    e.preventDefault();
    const now = performance.now();
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 9) {
      d.moved = true;
      setCardState(d.food, 'lifted');
    }
    d.x = e.clientX; d.y = e.clientY;
    if (d.clone) {
      const bob = Math.sin(now / 90) * 3;
      d.clone.style.setProperty('--dx', (d.x - 28) + 'px');
      d.clone.style.setProperty('--dy', (d.y - 34 + bob) + 'px');
      d.clone.style.setProperty('--sc', '1.05');
      d.clone.style.setProperty('--rot', Math.sin(now / 120) * 12 + 'deg');
    }
    if (d.moved) updateLook(d.x, d.y, true);
    updateAim(d);
  }

  function updateAim(d) {
    const g = F.geo;
    if (!g) return;
    const style = F.diet && F.diet.style === 'toss' ? 'toss' : 'hand';
    if (style !== 'toss') return;
    const svg = $('#feed-arc-svg');
    const path = $('#feed-arc-path');
    const dot = $('#feed-arc-dot');
    if (!svg || !path) return;
    const up = d.sy - d.y;
    if (!d.moved || up < 34) {
      svg.classList.remove('show');
      return;
    }
    const from = { x: d.x, y: d.y };
    const to = { x: g.animal.x, y: g.animal.y - g.animal.s * 0.18 };
    const arc = clamp(up * 1.15 + 60, 70, Math.max(140, g.H * 0.34));
    const midX = (from.x + to.x) / 2;
    const midY = Math.min(from.y, to.y) - arc;
    path.setAttribute('d', 'M ' + from.x + ' ' + from.y + ' Q ' + midX + ' ' + midY + ' ' + to.x + ' ' + to.y);
    if (dot) { dot.setAttribute('cx', to.x); dot.setAttribute('cy', to.y); }
    svg.classList.add('show');
  }

  function updateLook(px, py, active) {
    const an = $('#feed-animal');
    if (!an) return;
    const g = F.geo;
    if (!g) return;
    if (!active) {
      an.classList.remove('looking');
      an.style.setProperty('--look-x', 0);
      an.style.setProperty('--look-y', 0);
      an.style.setProperty('--animal-dx', '0px');
      an.style.setProperty('--animal-dy', '0px');
      an.style.setProperty('--animal-rot', '0deg');
      if (F.lookActive) {
        F.lookActive = false;
        const r = $('#feed-reaction');
        if (r && r.textContent === '😮') r.classList.remove('on');
      }
      return;
    }
    const nx = clamp((px - g.animal.x) / (g.W * 0.5), -1, 1);
    const ny = clamp((py - g.animal.y) / (g.H * 0.5), -1, 1);
    an.style.setProperty('--look-x', nx.toFixed(3));
    an.style.setProperty('--look-y', ny.toFixed(3));
    an.style.setProperty('--animal-dx', (nx * 10).toFixed(1) + 'px');
    an.style.setProperty('--animal-dy', (ny * 6 - 4).toFixed(1) + 'px');
    an.style.setProperty('--animal-rot', (nx * 7).toFixed(1) + 'deg');
    an.classList.add('looking');
    if (F.drag) showReaction('😮', 0);
    F.lookActive = true;
  }

  function onDragUp(e) {
    const d = F.drag;
    if (!d) return;
    const moved = d.moved;
    const up = d.sy - d.y;
    cancelDrag(true);
    if (F.stage !== 'feed') return;
    if (!moved) {
      // 撳一下：小朋友後備操作，直接餵
      feedFood(d.food, d.card, { tap: true, x: d.sx, y: d.sy });
      return;
    }
    const style = F.diet && F.diet.style === 'toss' ? 'toss' : 'hand';
    const g = F.geo;
    if (!g) return;
    const near = Math.hypot(d.x - g.animal.x, d.y - g.animal.y);
    if (style === 'hand' || near < g.animal.s * 0.78) {
      feedFood(d.food, d.card, { tap: false, x: d.x, y: d.y });
    } else if (up > 30) {
      // 拋物線飛去動物
      feedFood(d.food, d.card, { tap: false, x: d.x, y: d.y, arc: true });
    } else {
      sayText('拉近啲俾佢食啦！', { rate: 0.95 });
    }
  }

  function cancelDrag(keepFood) {
    const d = F.drag;
    F.drag = null;
    unbindDragListeners();
    if (!d) return;
    if (d.clone) { try { d.clone.remove(); } catch (e) {} }
    if (d.card && !keepFood) d.card.classList.remove('lifted');
    const svg = $('#feed-arc-svg');
    if (svg) svg.classList.remove('show');
    updateLook(0, 0, false);
  }

  function cleanupDrag() {
    cancelDrag(false);
    document.querySelectorAll('.feed-drag').forEach((el) => el.remove());
    const svg = $('#feed-arc-svg');
    if (svg) svg.classList.remove('show');
  }

  function unbindRub() {
    window.removeEventListener('pointermove', onRub);
    window.removeEventListener('pointerdown', onRubTap);
  }

  /* 手指／滑鼠喺動物附近移動：跟蹤目光 */
  function onLookMove(e) {
    if (F.stage !== 'feed' || F.drag) return;
    const g = F.geo;
    if (!g) return;
    const an = $('#feed-animal');
    if (!an) return;
    const near = Math.hypot(e.clientX - g.animal.x, e.clientY - g.animal.y) < g.animal.s * 1.1;
    if (near) updateLook(e.clientX, e.clientY, true);
    else if (an.classList.contains('looking')) updateLook(0, 0, false);
  }

  /* ============================================================== 餵食 */
  function feedFood(food, card, opts) {
    opts = opts || {};
    if (F.stage !== 'feed') return;
    if (card && card.classList.contains('eaten')) return;
    if (card) card.classList.remove('tap-hint', 'lifted');
    const g = F.geo;
    if (!g) return;

    const goEat = () => {
      if (F.stage !== 'feed') return;
      if (food.yue || food.zh) sayText(food.yue || food.zh, { rate: 0.95 });
      sfx('whoosh');
      haptic();
      const kind = food.kind || 'ok';
      if (kind === 'bad') doBad(food, card);
      else if (kind === 'rainbow') doRainbow(food, card, opts);
      else doGood(food, card, kind);
    };

    if (opts.tap) {
      // 小朋友直接撳一下：即刻餵，唔使拖
      setHint('好嘢！');
      goEat();
      return;
    }

    // 拖住放低：用短短嘅弧線飛去嘴邊
    const svg = $('#feed-arc-svg');
    if (svg) svg.classList.remove('show');
    const fly = document.createElement('div');
    fly.className = 'feed-drag';
    if (food.img) {
      fly.innerHTML = `<img class="food-3d-img" src="${C.escapeHtml(food.img)}" alt="" draggable="false" onerror="this.replaceWith(document.createTextNode('${food.emoji || '🍎'}'))">`;
    } else {
      fly.textContent = food.emoji || '🍎';
    }
    const sx = opts.x - 28, sy = opts.y - 34;
    const ex = g.animal.x - 28, ey = g.animal.y - g.animal.s * 0.14 - 34;
    const arc = clamp(Math.abs(sy - ey) * 0.45 + 30, 30, 150);
    fly.style.setProperty('--dx', sx + 'px');
    fly.style.setProperty('--dy', sy + 'px');
    document.body.appendChild(fly);
    const dur = 320;
    const t0 = performance.now();
    const step = (ts) => {
      const k = clamp((ts - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      const x = sx + (ex - sx) * e;
      const y = sy + (ey - sy) * e - Math.sin(e * Math.PI) * arc;
      fly.style.setProperty('--dx', x + 'px');
      fly.style.setProperty('--dy', y + 'px');
      fly.style.setProperty('--rot', (e * 160) + 'deg');
      if (k < 1) requestAnimationFrame(step);
      else { try { fly.remove(); } catch (err) {} }
    };
    requestAnimationFrame(step);
    setCardState(food, 'lifted');
    later(goEat, dur - 40);
  }

  /* ---------- 好食：至愛 / 普通 ---------- */
  function doGood(food, card, kind) {
    const g = F.geo;
    const an = $('#feed-animal');
    const fav = kind === 'fav';
    F.bites++;
    if (fav) F.favHits++;
    if (F.bites > BITE_GOAL) F.bites = BITE_GOAL;
    renderFullness();
    if (card) {
      card.classList.remove('lifted');
      card.classList.add('eaten');
    }
    if (an) {
      an.classList.remove('anim-eat', 'anim-hop', 'anim-spin', 'anim-bounce', 'anim-leap');
      void an.offsetWidth;
      an.classList.add('anim-eat');
      if (fav) an.classList.add(pick(['anim-spin', 'anim-hop']));
      else an.classList.add('anim-bounce');
      later(() => an.classList.remove('anim-eat', 'anim-hop', 'anim-spin', 'anim-bounce', 'anim-leap'), 900);
    }
    showReaction(fav ? '💖💖' : '😊', fav ? 700 : 550);
    sfx('crunch');
    if (fav) later(() => sfx('star'), 120);
    haptic();
    if (fav) {
      burst(g.animal.x, g.animal.y - g.animal.s * 0.1, ['⭐', '🌟', '✨']);
      flyScore(g.animal.x, g.animal.y - g.animal.s * 0.5, '+2 親密度', '#ffe066');
      addBond(2);
    } else {
      burst(g.animal.x, g.animal.y - g.animal.s * 0.1, ['✨', '💫']);
      flyScore(g.animal.x, g.animal.y - g.animal.s * 0.5, '+1 親密度', '#fff');
      addBond(1);
    }
    crumbBurst(g.animal.x, g.animal.y - g.animal.s * 0.12);
    if (fav) pulseThought();
    setHint(fav ? '佢好鍾意呀！' : '佢食得好開心！');
    later(() => {
      if (F.stage !== 'feed') return;
      if (F.bites >= BITE_GOAL) {
        show($('#feed-tray'), false);
        show($('#feed-thought'), false);
        show($('#feed-mode-pill'), false);
        goFullStage();
      } else {
        buildTray();
        renderHint();
      }
    }, 620);
  }

  /* ---------- 趣味唔啱食（零扣分、無紅叉） ---------- */
  function doBad(food, card) {
    const g = F.geo;
    const an = $('#feed-animal');
    if (card) card.classList.remove('lifted');
    const mode = pick(['tongue', 'sneeze', 'laugh']);
    if (an) {
      an.classList.remove('anim-tongue', 'anim-sneeze', 'anim-laugh');
      void an.offsetWidth;
      an.classList.add('anim-' + mode);
      later(() => an.classList.remove('anim-' + mode), 1000);
    }
    if (mode === 'tongue') {
      showReaction('😛', 900);
      flyScore(g.animal.x, g.animal.y - g.animal.s * 0.52, '唔啱食要舔舔脷～', '#e8d7ff');
    } else if (mode === 'sneeze') {
      showReaction('🤧', 900);
      reactionBubble(g.animal.x + rnd(-12, 12), g.animal.y - g.animal.s * 0.52, '阿啾！');
      windPuffBurst(g.animal.x, g.animal.y - g.animal.s * 0.1);
      sfx('sneeze');
    } else {
      showReaction('🤣', 900);
      reactionBubble(g.animal.x, g.animal.y - g.animal.s * 0.52, '哈哈唔係呢個！');
      sfx('tick');
    }
    haptic();
    pulseThought();
    setHint('試下佢至愛嗰樣啦！');
    // 溫柔重選：陸續恢復
    setTimeout(() => {
      if (F.stage !== 'feed') return;
      $$('#feed-tray .food-card').forEach((c) => c.classList.remove('eaten', 'lifted'));
      setHint('再揀一樣啦！');
    }, 900);
  }

  /* ---------- 超級彩虹大餐 ---------- */
  function doRainbow(food, card) {
    const g = F.geo;
    let consumed = false;
    try {
      if (window.Profile && typeof window.Profile.consumeRainbowMeal === 'function') {
        consumed = window.Profile.consumeRainbowMeal();
      }
    } catch (e) {}
    if (!consumed && C.state && C.state.progress) {
      const n = Number(C.state.progress.rainbowMeals) || 0;
      if (n > 0) {
        C.state.progress.rainbowMeals = n - 1;
        try { C.save(); } catch (e) {}
        consumed = true;
      }
    }
    F.rainbowUsed = true;
    F.bites = BITE_GOAL;
    renderFullness();
    if (card) {
      card.classList.remove('lifted');
      card.classList.add('eaten');
    }
    const an = $('#feed-animal');
    if (an) {
      an.classList.remove('anim-eat', 'anim-spin', 'anim-hop');
      void an.offsetWidth;
      an.classList.add('anim-eat', 'anim-spin');
      later(() => an.classList.remove('anim-eat', 'anim-spin'), 1100);
    }
    showReaction('🌈💖', 900);
    rainbowConfetti();
    const s = screenEl();
    if (s) {
      const f = document.createElement('div');
      f.className = 'rainbow-flash';
      s.appendChild(f);
      setTimeout(() => f.remove(), 1200);
    }
    sfx('fanfare');
    later(() => sfx('star'), 200);
    haptic();
    addBond(4);
    flyScore(g.animal.x, g.animal.y - g.animal.s * 0.5, '+4 親密度', '#ffe066');
    setHint('超級彩虹大餐！飽晒啦！');
    later(() => {
      if (F.stage !== 'feed') return;
      show($('#feed-tray'), false);
      show($('#feed-thought'), false);
      show($('#feed-mode-pill'), false);
      goFullStage();
    }, 1000);
  }

  function addBond(n) { F.bondPending += n; }

  /* ============================================================ 視覺特效 */
  function burst(x, y, emojis) {
    const s = screenEl();
    if (!s) return;
    for (let i = 0; i < 7; i++) {
      const e = document.createElement('div');
      e.className = 'burst';
      e.textContent = pick(emojis);
      e.style.left = x + 'px';
      e.style.top = y + 'px';
      e.style.setProperty('--dx', rnd(-100, 100) + 'px');
      e.style.setProperty('--dy', rnd(-140, -20) + 'px');
      s.appendChild(e);
      setTimeout(() => e.remove(), 1000);
    }
  }

  function crumbBurst(x, y) {
    const s = screenEl();
    if (!s) return;
    for (let i = 0; i < 8; i++) {
      const e = document.createElement('div');
      e.className = 'food-crumb';
      e.textContent = pick(['✨', '·', '✧', '⭐', '🍃']);
      e.style.left = x + 'px';
      e.style.top = y + 'px';
      e.style.setProperty('--dx', rnd(-80, 80) + 'px');
      e.style.setProperty('--dy', rnd(-70, 10) + 'px');
      s.appendChild(e);
      setTimeout(() => e.remove(), 850);
    }
  }

  function windPuffBurst(x, y) {
    const s = screenEl();
    if (!s) return;
    for (let i = 0; i < 6; i++) {
      const e = document.createElement('div');
      e.className = 'wind-puff';
      e.style.left = x + 'px';
      e.style.top = y + 'px';
      e.style.setProperty('--dx', (i < 3 ? -1 : 1) * rnd(40, 110) + 'px');
      e.style.setProperty('--dy', rnd(-70, -10) + 'px');
      s.appendChild(e);
      setTimeout(() => e.remove(), 750);
    }
  }

  function rainbowConfetti() {
    const s = screenEl();
    if (!s) return;
    for (let i = 0; i < 22; i++) {
      const e = document.createElement('div');
      e.className = 'firework';
      e.textContent = pick(['🌈', '✨', '🎉', '⭐', '💖', '🎈']);
      e.style.left = rnd(10, 90) + '%';
      e.style.top = rnd(12, 45) + '%';
      e.style.setProperty('--dx', rnd(-120, 120) + 'px');
      e.style.setProperty('--dy', rnd(-40, 160) + 'px');
      e.style.animationDelay = (i * 0.02) + 's';
      s.appendChild(e);
      setTimeout(() => e.remove(), 1100);
    }
  }

  function flyScore(x, y, text, color) {
    const s = screenEl();
    if (!s) return;
    const el = document.createElement('div');
    el.className = 'fly-score';
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.color = color || '#fff';
    s.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  function reactionBubble(x, y, text) {
    const s = screenEl();
    if (!s) return;
    const el = document.createElement('div');
    el.className = 'reaction-bubble';
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    s.appendChild(el);
    setTimeout(() => el.remove(), 1250);
  }

  function showReaction(emoji, ms) {
    const r = $('#feed-reaction');
    if (!r) return;
    r.textContent = emoji;
    r.classList.add('on');
    r.classList.remove('big');
    if (F.reactionTimer) clearTimeout(F.reactionTimer);
    if (ms) {
      F.reactionTimer = setTimeout(() => r.classList.remove('on'), ms);
    }
  }

  function spawnHeart(x, y) {
    const s = screenEl();
    if (!s) return;
    const h = document.createElement('div');
    h.className = 'heart-pop';
    h.textContent = pick(['💕', '❤️', '💖', '✨', '💗']);
    h.style.left = x + 'px';
    h.style.top = y + 'px';
    h.style.setProperty('--hx', rnd(-40, 40) + 'px');
    h.style.setProperty('--fly-y', rnd(-150, -90) + 'px');
    s.appendChild(h);
    setTimeout(() => h.remove(), 1550);
  }

  /* ============================================================== 摸肚仔 */
  function goFullStage() {
    if (F.stage !== 'feed' && F.stage !== 'full') return;
    if (F.fullDone) return;
    setStage('full');
    const an = $('#feed-animal');
    if (an) {
      an.classList.add('zones');
      an.classList.remove('anim-burp');
      void an.offsetWidth;
      an.classList.add('anim-burp');
      later(() => an.classList.remove('anim-burp'), 950);
    }
    reactionBubble(F.geo.animal.x + rnd(-10, 10), F.geo.animal.y - F.geo.animal.s * 0.52, '嗝～ 😊');
    sfx('burp');
    haptic();
    const fu = $('#feed-full-ui');
    if (fu) {
      show(fu, true);
      fu.classList.remove('in');
      void fu.offsetWidth;
      fu.classList.add('in');
    }
    F.fullPct = 0;
    updateFullBar();
    setHint('摸摸佢個肚仔啦！');
    window.addEventListener('pointermove', onRub, { passive: true });
    window.addEventListener('pointerdown', onRubTap, { passive: true });
    F.fullTimer = later(() => finishFull(false), 3200);
  }

  let lastRubT = 0;
  function onRub(e) {
    if (F.stage !== 'full') return;
    const g = F.geo;
    if (!g) return;
    const dx = e.clientX - g.animal.x;
    const dy = e.clientY - g.animal.y;
    const rr = g.animal.s * 0.5;
    if (dx * dx + dy * dy > rr * rr) return;
    const now = performance.now();
    if (now - lastRubT < 110) return;
    lastRubT = now;
    rubTick();
  }
  /* 撳動物本身（唔係背景／UI）先當摸；其他撳法全由 pointermove 處理 */
  function onRubTap(e) {
    if (F.stage !== 'full') return;
    const t = e.target;
    if (!t || !t.closest || !t.closest('#feed-animal')) return;
    rubTick();
  }

  function rubTick() {
    if (F.stage !== 'full' || F.fullDone) return;
    F.rubs++;
    F.fullPct = clamp(F.fullPct + 7 + Math.random() * 5, 0, 100);
    if (F.rubBonus === 0 && F.fullPct >= 30) {
      F.rubBonus = 1;
      addBond(1);
      flyScore(F.geo.animal.x + rnd(-30, 30), F.geo.animal.y - F.geo.animal.s * 0.4, '+1 親密度', '#ffe066');
    } else if (F.rubBonus === 1 && F.fullPct >= 70) {
      F.rubBonus = 2;
      addBond(1);
      flyScore(F.geo.animal.x + rnd(-30, 30), F.geo.animal.y - F.geo.animal.s * 0.42, '+1 親密度', '#ffe066');
    }
    updateFullBar();
    const an = $('#feed-animal');
    if (an) {
      an.classList.remove('anim-squint');
      void an.offsetWidth;
      an.classList.add('anim-squint');
      later(() => an.classList.remove('anim-squint'), 700);
    }
    showReaction('^ ^', 700);
    spawnHeart(F.geo.animal.x + rnd(-40, 40), F.geo.animal.y + rnd(-10, 30));
    if (F.rubs % 2 === 0) sfx('pop');
    haptic();
    if (F.fullPct >= 100) finishFull(false);
  }

  function updateFullBar() {
    const fill = $('#ffu-fill');
    if (fill) fill.style.width = Math.round(F.fullPct) + '%';
  }

  function finishFull(force) {
    if (F.stage !== 'full' || F.fullDone) return;
    if (force === false) return; // 計時器只係 fallback，唔會自動完結
    F.fullDone = true;
    if (F.fullTimer) { clearTimeout(F.fullTimer); F.fullTimer = null; }
    unbindRub();
    const an = $('#feed-animal');
    if (an) an.classList.remove('zones');
    show($('#feed-full-ui'), false);
    const fu = $('#feed-full-ui');
    if (fu) fu.classList.remove('in');

    commitBond();
    setHint(F.lvUp ? '親密度升級啦！' : '食飽飽好開心！');
    later(() => {
      if (F.stage === 'done') return;
      const settings = (C.state && C.state.settings) || {};
      if (settings.celebrationDance !== false) {
        goDanceStage();
      } else {
        // 唔跳舞：直接獎勵
        const coins = 3;
        F.coins += coins;
        try { window.Profile.addCoins(coins, true); } catch (e) {}
        sfx('coin');
        flyScore(F.geo.animal.x, F.geo.animal.y - F.geo.animal.s * 0.45, '+' + coins + ' 🪙', '#ffe066');
        later(goReveal, 700);
      }
    }, 520);
  }

  /* 積壓親密度一次過結算 */
  function commitBond() {
    const an = F.animal;
    if (!an) return;
    let info = null;
    try {
      info = window.Profile && window.Profile.bondInfo ? window.Profile.bondInfo(an.id) : null;
    } catch (e) {}
    F.bond = info || { xp: 0, lv: 1, title: '新朋友', nextXp: 3, pct: 0 };
    F.bondBefore = F.bond.lv;
    const delta = F.bondPending;
    let res = null;
    try {
      if (window.Profile && typeof window.Profile.addBondXp === 'function' && delta > 0) {
        res = window.Profile.addBondXp(an.id, delta);
      }
    } catch (e) {}
    if (res && res.info) F.bond = res.info;
    else F.bond = simulateBond((F.bond.xp || 0) + delta);
    F.bondAfter = F.bond.lv;
    F.lvUp = !!(res && res.lvUp) || (F.bondAfter > F.bondBefore);
    if (F.lvUp) {
      F.lvUpToast = '親密度升到 Lv' + F.bondAfter + ' ' + (F.bond.title || '') + '！解鎖新配件同絕技！';
      sfx('levelUp');
      try { C.toast(F.lvUpToast, 2600); } catch (e) {}
    }
  }

  function simulateBond(xp) {
    xp = Math.max(0, Math.round(xp));
    let lv = 1, title = '新朋友', nextXp = 3, pct = Math.min(100, Math.round((xp / 3) * 100));
    if (xp >= 8) { lv = 3; title = '超級死黨'; nextXp = 8; pct = 100; }
    else if (xp >= 3) { lv = 2; title = '好朋友'; nextXp = 8; pct = Math.min(100, Math.round(((xp - 3) / 5) * 100)); }
    return { xp, lv, title, nextXp, pct };
  }

  /* =========================================================== 開飯慶祝舞 */
  function stopDanceTimers() {
    if (F.interval) { clearInterval(F.interval); F.interval = null; }
    if (F.danceEndTimer) { clearTimeout(F.danceEndTimer); F.danceEndTimer = null; }
    try { if (window.Metro) window.Metro.stop(); } catch (e) {}
  }

  function goDanceStage() {
    if (F.stage === 'dance' || F.stage === 'done') return;
    setStage('dance');
    F.danceHits = 0;
    F.danceBonus = 0;
    F.danceBonusCoins = 0;
    F.danceEnded = false;
    F.pattern = pickPattern();
    const p = F.pattern;
    const label = $('#fc-label');
    if (label) { label.textContent = '拍'; label.classList.add('on'); }
    const circle = $('#feed-circle');
    if (circle) circle.classList.add('tap-glow');
    const an = $('#feed-animal');
    if (an) {
      an.classList.remove('zones', 'anim-burp');
      an.classList.add('anim-sway');
    }
    const dui = $('#feed-dance-ui');
    if (dui) {
      show(dui, true);
      dui.classList.remove('in');
      void dui.offsetWidth;
      dui.classList.add('in');
      const pat = $('#fdu-pattern');
      if (pat) pat.textContent = p.zh + '　·　' + p.bpm + ' BPM';
      renderDanceDots();
    }
    setHint('跟住拍子拍手跳舞！');
    const spb = 60 / p.bpm;
    const total = p.beats * 2;
    let ok = false;
    try {
      ok = window.Metro.start({
        bpm: p.bpm,
        countIn: 0,
        beats: total,
        window: 0.36,
        onBeat: (i) => onDanceBeat(i),
        onEnd: () => onDanceEnd(),
      });
    } catch (e) { ok = false; }
    if (!ok) {
      // 安全後備：setInterval（headless / 靜音環境都行得完）
      let i = 0;
      const step = () => {
        if (F.stage !== 'dance' || F.danceEnded) return;
        onDanceBeat(i);
        i++;
        if (i >= total) {
          if (F.interval) { clearInterval(F.interval); F.interval = null; }
          onDanceEnd();
        }
      };
      later(step, 240);
      F.interval = setInterval(step, spb * 1000);
    }
  }

  function renderDanceDots() {
    const dots = $('#fdu-dots');
    if (!dots) return;
    const p = F.pattern || PATTERNS[0];
    dots.innerHTML = '';
    for (let i = 0; i < p.beats; i++) {
      const d = document.createElement('i');
      d.className = 'beat-dot' + (p.active.includes(i) ? ' on' : ' rest');
      dots.appendChild(d);
    }
  }

  function onDanceBeat(i) {
    if (F.stage !== 'dance' || F.danceEnded) return;
    const p = F.pattern;
    const beat = ((i % p.beats) + p.beats) % p.beats;
    const active = p.active.includes(beat);
    const dots = $$('#fdu-dots .beat-dot');
    dots.forEach((d, idx) => { d.classList.toggle('now', idx === beat); });
    if (active) { sfx('beat', beat === 0 ? 1400 : 1200); dancePulse(); }
    else sfx('tick');
    const an = $('#feed-animal');
    if (an) {
      an.classList.remove('anim-sway');
      void an.offsetWidth;
      an.classList.add('anim-sway');
    }
    const g = F.geo;
    if (g) {
      const s = screenEl();
      if (s) {
        const note = document.createElement('div');
        note.className = 'dance-note';
        note.textContent = pick(['🎵', '🎶', '🎵']);
        note.style.left = (g.animal.x + rnd(-g.animal.s * 0.3, g.animal.s * 0.3)) + 'px';
        note.style.top = (g.animal.y + rnd(-10, 20)) + 'px';
        note.style.setProperty('--hx', rnd(-40, 40) + 'px');
        note.style.setProperty('--fly-y', rnd(-150, -90) + 'px');
        s.appendChild(note);
        setTimeout(() => note.remove(), 1250);
      }
    }
  }

  function dancePulse() {
    const circle = $('#feed-circle');
    if (circle) {
      circle.classList.remove('pulse');
      void circle.offsetWidth;
      circle.classList.add('pulse');
    }
  }

  function slamDanceHands() {
    const h = $('#fdu-hands');
    if (!h) return;
    h.classList.remove('slam');
    void h.offsetWidth;
    h.classList.add('slam');
  }

  function onDanceTap(e) {
    if (F.stage !== 'dance') return;
    if (e) e.preventDefault();
    F.danceHits++;
    dancePulse();
    slamDanceHands();
    sfx('tap');
    haptic();
    const g = F.geo;
    const s = screenEl();
    if (g && s) {
      const star = document.createElement('div');
      star.className = 'rhythm-ball';
      star.textContent = pick(['✨', '⭐', '🌟']);
      star.style.left = (g.circle.x - 14) + 'px';
      star.style.top = (g.circle.y - 14) + 'px';
      star.style.setProperty('--tx', (g.animal.x - g.circle.x + rnd(-30, 30)) + 'px');
      star.style.setProperty('--ty', (g.animal.y - g.circle.y + rnd(-20, 20)) + 'px');
      s.appendChild(star);
      setTimeout(() => star.remove(), 750);
      flyScore(g.circle.x + rnd(-40, 40), g.circle.y - g.circle.r - 16,
        F.danceHits >= 3 ? '好叻！' : '✅', '#ffe066');
    }
    if (F.danceHits >= 3) {
      sfx('star');
      fireworks();
      F.danceBonus = 1;
    }
  }

  function onDanceEnd() {
    if (F.stage !== 'dance' || F.danceEnded) return;
    F.danceEnded = true;
    stopDanceTimers();
    let coins;
    if (F.danceHits >= 3) {
      coins = rndInt(10, 15);
      fireworks();
      sfx('firework');
    } else {
      coins = 5;
      sfx('coin');
    }
    F.danceBonusCoins = coins;
    F.coins += coins;
    try { window.Profile.addCoins(coins, true); } catch (e) {}
    const g = F.geo;
    if (g) flyScore(g.circle.x, g.circle.y - g.circle.r - 16, '+' + coins + ' 🪙', '#ffe066');
    setHint(F.danceHits >= 3 ? '跳舞跳得好靚！' : '多謝一齊跳舞！');
    const dui = $('#feed-dance-ui');
    if (dui) { show(dui, false); dui.classList.remove('in'); }
    const an = $('#feed-animal');
    if (an) an.classList.remove('anim-sway');
    F.danceEndTimer = later(goReveal, 950);
  }

  function skipDance() {
    if (F.stage !== 'dance' || F.danceEnded) return;
    F.danceEnded = true;
    stopDanceTimers();
    const dui = $('#feed-dance-ui');
    if (dui) { show(dui, false); dui.classList.remove('in'); }
    const an = $('#feed-animal');
    if (an) an.classList.remove('anim-sway');
    setHint('好呀，去睇獎勵卡！');
    later(goReveal, 120);
  }

  function fireworks() {
    const s = screenEl();
    if (!s) return;
    for (let i = 0; i < 16; i++) {
      const e = document.createElement('div');
      e.className = 'firework';
      e.textContent = pick(['🎆', '🎇', '✨', '⭐', '💫']);
      e.style.left = rnd(12, 88) + '%';
      e.style.top = rnd(18, 52) + '%';
      e.style.setProperty('--dx', rnd(-100, 100) + 'px');
      e.style.setProperty('--dy', rnd(-40, 120) + 'px');
      e.style.animationDelay = (i * 0.025) + 's';
      s.appendChild(e);
      setTimeout(() => e.remove(), 1150);
    }
  }

  /* ================================================================ 獎勵卡 */
  function goReveal() {
    if (F.stage === 'done') return;
    F.stage = 'done';
    clearTimers();
    stopDanceTimers();
    cleanupDrag();
    // 收拾餵食畫面殘留嘅提示／UI
    const tray = $('#feed-tray'); if (tray) tray.classList.add('hide');
    const thought = $('#feed-thought'); if (thought) thought.classList.add('hide');
    const fullUi = $('#feed-full-ui'); if (fullUi) fullUi.classList.add('hide');
    const danceUi = $('#feed-dance-ui'); if (danceUi) danceUi.classList.add('hide');
    const a = F.animal;
    if (!a) { C.go('explore'); return; }

    let danceBonusVal = 0;
    if (F.danceHits >= 3) danceBonusVal = 10;
    else if (F.danceHits > 0) danceBonusVal = 4;
    const total = clamp(Math.round(50 + F.favHits * 15 + (F.rainbowUsed ? 20 : 0) + danceBonusVal), 0, 100);
    const stars = clamp(window.Game.scoreToStars(total), 0, 3);
    const facts = window.Game.starsToFacts(stars);
    const isNew = window.Profile.recordAnimal(a.id, stars, facts);
    try { C.recordFeeding(); } catch (e) {}
    try {
      const sess = window.Explore && window.Explore.state && window.Explore.state.session;
      if (sess) {
        const sp = sess.spots.find((x) => x.animal.id === a.id);
        if (sp) sp.visited = true;
      }
    } catch (e) {}
    try { window.Profile.spendFruits(Math.min(BITE_GOAL, window.Profile.fruits)); } catch (e) {}
    try { window.Profile.refreshFruitBars(true); } catch (e) {}

    const rar = (window.RARITY && (window.RARITY[a.rarity] || window.RARITY[1])) || { color: '#7ed957', zh: '常見' };
    const bg = $('#reveal-bg');
    if (bg) bg.style.background = `radial-gradient(120% 90% at 50% 26%, ${rar.color}66 0%, #2f2055 55%, #150e28 100%)`;
    const rb = $('#reveal-rarity');
    if (rb) {
      rb.textContent = '★'.repeat(a.rarity) + ' ' + rar.zh;
      rb.style.background = rar.color;
      rb.classList.toggle('legend', a.rarity >= 3);
    }
    const art = $('#reveal-art');
    if (art) art.innerHTML = window.Art.animal(a.id, { kind: 'hero' });
    const nm = $('#reveal-name');
    if (nm) nm.textContent = C.animalName(a);
    const en = $('#reveal-en');
    if (en) en.textContent = a.en || '';
    const st = $('#reveal-stars');
    if (st) st.innerHTML = C.starsSvg(stars, 3);

    // 分數摘要：至愛 + 親密度 + 金幣
    const sc = $('#reveal-score');
    if (sc) {
      const parts = ['至愛 x' + F.favHits];
      parts.push('親密度 Lv' + (F.bondAfter || 1));
      parts.push('🪙 +' + F.coins);
      sc.textContent = `得分 ${total} 分　·　` + parts.join('　·　');
    }

    renderRevealBond();
    renderRevealKitchen(a);

    // 冷知識
    const fl = $('#reveal-facts');
    if (fl) {
      fl.innerHTML = '';
      a.facts.forEach((f, i) => {
        const unlocked = i < facts;
        const row = document.createElement('div');
        row.className = 'fact-row' + (unlocked ? '' : ' locked');
        row.style.animationDelay = (0.15 + i * 0.12) + 's';
        row.innerHTML = `<span class="fr-ico">${unlocked ? '💡' : '🔒'}</span><span>${unlocked ? C.escapeHtml(C.zh(f)) : '再餵多幾次，解鎖更多冷知識…'}</span>`;
        fl.appendChild(row);
      });
    }

    // NEW 標籤
    let tag = $('#reveal-card-new');
    if (tag) tag.remove();
    if (isNew) {
      tag = document.createElement('div');
      tag.id = 'reveal-card-new';
      tag.className = 'reveal-newtag';
      tag.textContent = 'NEW!';
      const card = $('.reveal-card');
      if (card) card.appendChild(tag);
    }

    C.go('reveal');
    sfx('fanfare');
    later(() => { if (C.screen === 'reveal') sayText(C.animalName(a) + '！', { rate: 0.95 }); }, 700);
  }

  function renderRevealBond() {
    const card = $('.reveal-card');
    if (!card) return;
    let strip = document.getElementById('reveal-bond');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'reveal-bond';
      strip.className = 'reveal-bond';
      const score = $('#reveal-score');
      if (score && score.parentNode) score.parentNode.insertBefore(strip, score.nextSibling);
      else card.appendChild(strip);
    }
    const lv = F.bondAfter || (F.bond && F.bond.lv) || 1;
    const title = (F.bond && F.bond.title) || '新朋友';
    const pct = clamp((F.bond && F.bond.pct) || 0, 0, 100);
    strip.innerHTML =
      '<div class="rb-head">' +
        '<span class="rb-lv">親密度 Lv' + lv + ' ' + C.escapeHtml(title) + '</span>' +
        '<span class="rb-coins">🪙 +' + (F.coins || 0) + ' 島嶼金幣</span>' +
      '</div>' +
      '<div class="rb-bar"><i style="width:' + pct + '%"></i></div>' +
      (F.lvUp ? '<div class="rb-up">🎉 升級解鎖動物島新配件與絕技！</div>' : '');
  }

  function renderRevealKitchen(a) {
    const card = $('.reveal-card');
    if (!card) return;
    const pr = (C.state && C.state.progress) || {};
    const feedings = Number(pr.feedings) || 0;
    let btn = document.getElementById('reveal-kitchen');
    if (feedings >= 3) {
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'reveal-kitchen';
        btn.type = 'button';
        btn.className = 'btn ghost reveal-kitchen';
        btn.textContent = '🍳 打開魔法料理機';
        btn.addEventListener('click', () => {
          haptic();
          try {
            if (window.KitchenModal && typeof window.KitchenModal.open === 'function') {
              window.KitchenModal.open({
                animal: a,
                onFeedNow: () => { start({ animal: a }); },
              });
            } else {
              try { C.toast('魔法料理機快將推出！', 1800); } catch (e) {}
            }
          } catch (e) { console.warn(e); }
        });
        const actions = card.querySelector('.reveal-actions');
        if (actions && actions.parentNode) actions.parentNode.insertBefore(btn, actions);
        else card.appendChild(btn);
      }
    } else if (btn) {
      btn.remove();
    }
  }

  function updateKitchenBtn() {
    const kb = $('#feed-kitchen-btn');
    if (!kb) return;
    const feedings = Number((C.state && C.state.progress && C.state.progress.feedings) || 0);
    show(kb, feedings >= 3);
  }

  /* ================================================================ 綁定 */
  let bound = false;
  function bind() {
    if (bound) return;
    bound = true;

    window.addEventListener('pointermove', onLookMove, { passive: true });

    // 大按鈕：舞蹈階段 = 拍手
    const circle = $('#feed-circle');
    if (circle) {
      circle.addEventListener('pointerdown', (e) => {
        if (F.stage === 'dance') onDanceTap(e);
      }, { passive: false });
    }
    // 背景撳：舞蹈階段大範圍都當拍手
    const screen = screenEl();
    if (screen) {
      screen.addEventListener('pointerdown', (e) => {
        if (F.stage !== 'dance') return;
        const t = e.target;
        if (!t) return;
        if (t.closest && (t.closest('#feed-dance-skip') || t.closest('.feed-dance-ui .btn'))) return;
        onDanceTap(e);
      }, { passive: false });
    }
    const db = $('#feed-dance-btn');
    if (db) db.addEventListener('pointerdown', (e) => { e.preventDefault(); onDanceTap(e); }, { passive: false });
    const ds = $('#feed-dance-skip');
    if (ds) ds.addEventListener('click', (e) => { e.preventDefault(); skipDance(); });
    const fsk = $('#ffu-skip');
    if (fsk) fsk.addEventListener('click', (e) => { e.preventDefault(); finishFull(); });

    // 廚房掣
    const kb = $('#feed-kitchen-btn');
    if (kb) kb.addEventListener('click', (e) => {
      e.preventDefault();
      haptic();
      try {
        if (window.KitchenModal && typeof window.KitchenModal.open === 'function') {
          window.KitchenModal.open({
            animal: F.animal,
            onFeedNow: () => { if (F.animal) start({ animal: F.animal }); },
          });
        } else {
          try { C.toast('魔法料理機快將推出！', 1800); } catch (err) {}
        }
      } catch (err) { console.warn(err); }
    });

    // 退出
    const quit = $('#feed-quit');
    if (quit) quit.addEventListener('click', () => {
      stopAudio();
      clearTimers();
      cleanupDrag();
      stopDanceTimers();
      unbindRub();
      C.go('place');
    });

    // 獎勵卡掣
    const next = $('#reveal-next');
    if (next) next.addEventListener('click', () => {
      try { window.AudioKit.stop(); } catch (e) {}
      sfx('tap');
      C.go('place');
    });
    const again = $('#reveal-again');
    if (again) again.addEventListener('click', () => {
      try { window.AudioKit.stop(); } catch (e) {}
      if (F.animal) start({ animal: F.animal });
    });

    window.addEventListener('resize', () => {
      if (C.screen === 'feed') applyGeo();
    });
  }

  /* ================================================================ 註冊 */
  C.registerScreen('feed', {
    enter() {
      try { window.Game.hideTip(); } catch (e) {}
      ensureUi();
      applyGeo();
    },
    leave() {
      F.token++;
      clearTimers();
      stopDanceTimers();
      cleanupDrag();
      unbindRub();
      try { window.Metro.stop(); } catch (e) {}
      try { window.AudioKit.stop(); } catch (e) {}
      const t = $('#feed-tip');
      if (t) t.classList.remove('show');
      const s = screenEl();
      if (s) s.classList.remove('stage-feed', 'stage-full', 'stage-dance', 'stage-done');
      ['feed-full-ui', 'feed-dance-ui', 'feed-tray', 'feed-thought', 'feed-mode-pill', 'feed-fullness'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hide');
      });
      const fu = $('#feed-full-ui');
      if (fu) fu.classList.remove('in');
      const dui = $('#feed-dance-ui');
      if (dui) dui.classList.remove('in');
      $$('.food-card').forEach((c) => c.classList.remove('eaten', 'lifted', 'tap-hint'));
      document.querySelectorAll('.feed-drag, .feed-arc-svg').forEach((el) => el.remove());
      const circle = $('#feed-circle');
      if (circle) circle.classList.remove('tap-glow', 'pulse');
      const an = $('#feed-animal');
      if (an) {
        an.classList.remove('zones', 'looking');
        an.classList.remove(
          'anim-eat', 'anim-hop', 'anim-spin', 'anim-bounce', 'anim-tongue',
          'anim-sneeze', 'anim-laugh', 'anim-squint', 'anim-burp', 'anim-sway', 'anim-leap'
        );
      }
      const r = $('#feed-reaction');
      if (r) r.classList.remove('on');
      stopAudio();
    },
  });

  C.registerScreen('reveal', {
    enter() {
      try { window.Game.hideTip(); } catch (e) {}
    },
    leave() {
      try { window.AudioKit.stop(); } catch (e) {}
    },
  });

  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    ensureUi();
    bind();
    applyGeo();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* ================================================================ 匯出 */
  window.Feed = { start, F };
})();
