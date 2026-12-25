/* =========================================================================
 *  screen-album.js — 動物圖鑑（v3.0）
 *
 *  v3.0 升級：
 *   • 10 個生態區分頁（自動由 window.LOCATIONS 出，包括 恐龍世界 🦕 / 奇趣農場 🏡）
 *   • 篩選列（全部 / 已收集 / 傳說 ★★★★ / 稀有 ★★★）＋「已收集」置前開關
 *   • 已收集卡片顯示 親密度 Lv1/2/3 小徽章
 *   • 詳情頁 3D 全息閃卡（.holo-card + .holo-shine，pointer 傾斜時有彩虹光澤）
 *   • 快捷動作：🍽️ 去餵佢 / 🏝️ 送去動物島
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$ } = C;
  const LOC = window.LOCATIONS || [];
  const ANIMALS = window.ANIMAL_DATA || [];

  /* biome 分頁完全由 LOCATIONS 出（現時 10 個：beach … dino, farm） */
  let filter = 'all';
  let rarityFilter = 'all';   // all | collected | r4 | r3
  let collectedFirst = true;  // 已收集置前

  let sheetPop = null;        // 而家開緊嘅詳情 popup（用嚟安全關閉）

  const FILTER_CHIPS = [
    { id: 'all', zh: '全部', en: 'All' },
    { id: 'collected', zh: '已收集', en: 'Collected' },
    { id: 'r4', zh: '傳說 ★★★★', en: 'Legendary ★★★★' },
    { id: 'r3', zh: '稀有 ★★★', en: 'Rare ★★★' },
  ];

  function photoStars(rec) {
    if (!rec) return 0;
    return C.clamp(1 + (rec.stars || 0) + ((rec.facts || 1) >= 4 ? 1 : 0), 1, 5);
  }

  function collectedMap() {
    const p = C.state && C.state.progress;
    return (p && p.collected) || {};
  }

  function list() {
    let arr = ANIMALS.slice();
    if (filter !== 'all') arr = arr.filter((a) => a.loc === filter);
    const col = collectedMap();
    if (rarityFilter === 'collected') arr = arr.filter((a) => !!col[a.id]);
    else if (rarityFilter === 'r4') arr = arr.filter((a) => a.rarity >= 4);
    else if (rarityFilter === 'r3') arr = arr.filter((a) => a.rarity === 3);
    if (collectedFirst) {
      // 已收集排前（穩定排序：同一組保持原本次序）
      const got = arr.filter((a) => col[a.id]);
      const rest = arr.filter((a) => !col[a.id]);
      arr = got.concat(rest);
    }
    return arr;
  }

  /* ------------------------------------------------------------ 分頁 tabs */
  function renderTabs() {
    const box = $('#album-tabs');
    if (!box) return;
    // 10 個 biome 分頁（LOCATIONS）＋ 全部
    const en = C.state.settings.textLang === 'en';
    const tabs = [{ id: 'all', zh: '全部', en: 'All', emoji: '📚' }].concat(
      LOC.map((l) => ({ id: l.id, zh: l.zh, en: l.en, emoji: l.emoji }))
    );
    box.innerHTML = '';
    tabs.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'album-tab' + (filter === t.id ? ' on' : '');
      b.dataset.tab = t.id;
      b.textContent = `${t.emoji} ${en ? (t.en || t.zh) : C.zh(t.zh)}`;
      b.addEventListener('click', () => {
        filter = t.id;
        try { window.AudioKit.tap(); } catch (e) {}
        render();
        // 望到揀咗嘅分頁
        try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) {}
      });
      box.appendChild(b);
    });
  }

  /* --------------------------------------------------------- 篩選 chip 列 */
  function ensureFilters() {
    let row = $('#album-filters');
    const grid = $('#album-grid');
    if (!row) {
      row = document.createElement('div');
      row.id = 'album-filters';
      row.className = 'album-filters';
      if (grid && grid.parentNode) grid.parentNode.insertBefore(row, grid);
      else {
        const scr = $('#screen-album');
        if (scr) scr.appendChild(row);
      }
    }
    // 只喺未起過嘅時候建 chip（idempotent）
    if (row.dataset.ready !== '1') {
      row.dataset.ready = '1';
      row.innerHTML = '';
      FILTER_CHIPS.forEach((c) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'album-chip';
        b.dataset.filter = c.id;
        b.addEventListener('click', () => {
          rarityFilter = c.id;
          try { window.AudioKit.tap(); } catch (e) {}
          render();
        });
        row.appendChild(b);
      });
      // 已收集置前開關
      const tog = document.createElement('button');
      tog.type = 'button';
      tog.className = 'album-chip album-chip-toggle';
      tog.id = 'album-collected-first';
      tog.addEventListener('click', () => {
        collectedFirst = !collectedFirst;
        try { window.AudioKit.tap(); } catch (e) {}
        render();
      });
      row.appendChild(tog);
    }
    const en = C.state.settings.textLang === 'en';
    // 同步狀態＋文字（跟 textLang，唔會被 i18n 覆蓋）
    $$('#album-filters .album-chip[data-filter]').forEach((b) => {
      const c = FILTER_CHIPS.find((x) => x.id === b.dataset.filter);
      if (c) b.textContent = en ? c.en : C.zh(c.zh);
      b.classList.toggle('on', b.dataset.filter === rarityFilter);
      b.setAttribute('aria-pressed', b.dataset.filter === rarityFilter ? 'true' : 'false');
    });
    const t = $('#album-collected-first');
    if (t) {
      t.textContent = en ? '⭐ Collected first' : C.zh('⭐ 已收集置前');
      t.classList.toggle('on', collectedFirst);
      t.dataset.on = collectedFirst ? '1' : '0';
      t.setAttribute('aria-pressed', collectedFirst ? 'true' : 'false');
    }
    return row;
  }

  /* ------------------------------------------------------------- 卡片 render */
  function bondPill(rec, a) {
    if (!rec) return '';
    let lv = 1;
    try {
      if (window.Profile && window.Profile.bondInfo) lv = window.Profile.bondInfo(a.id).lv;
      else if (rec.bondLv) lv = rec.bondLv;
    } catch (e) { lv = rec.bondLv || 1; }
    lv = C.clamp(Number(lv) || 1, 1, 3);
    return `<span class="ac-bond lv${lv}" aria-label="親密度 Lv${lv}">Lv${lv}</span>`;
  }

  function render() {
    renderTabs();
    ensureFilters();
    const grid = $('#album-grid');
    if (!grid) return;
    const arr = list();
    const collected = collectedMap();
    const got = arr.filter((a) => collected[a.id]).length;
    const prog = $('#album-progress');
    if (prog) {
      const all = window.Game.albumStats();
      const showAll = filter === 'all' && rarityFilter === 'all';
      prog.textContent = (showAll ? all.got : got) + '/' + (showAll ? all.total : arr.length);
    }
    grid.innerHTML = '';
    if (!arr.length) {
      grid.innerHTML = '<div class="album-empty">呢度暫時未有動物</div>';
      return;
    }
    arr.forEach((a) => {
      const rec = collected[a.id];
      const rar = (window.RARITY && window.RARITY[a.rarity]) || window.RARITY[1] || { color: '#7ed957', zh: '普通' };
      const card = document.createElement('div');
      card.className = 'album-card' + (rec ? ' collected' : ' locked');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.dataset.animal = a.id;
      card.style.setProperty('--rar', rar.color);
      card.innerHTML = `
        <span class="ac-rar"></span>
        ${rec ? bondPill(rec, a) : ''}
        <span class="ac-art">${window.Art.animal(a.id, { shadow: !rec })}</span>
        <span class="ac-name">${rec ? C.escapeHtml(C.animalName(a)) : '？？？'}</span>
        <span class="ac-en">${rec ? C.escapeHtml(a.en) : '???'}</span>
        <span class="ac-stars">${rec ? C.starsSvg(photoStars(rec), 5) : ''}</span>
        ${rec ? '' : '<span class="ac-lock">🔒</span>'}`;
      if (rec) {
        card.addEventListener('click', () => openSheet(a, rec));
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(a, rec); }
        });
      }
      grid.appendChild(card);
    });
  }

  /* ---------------------------------------------------- 3D 全息閃卡綁定 */
  /** card：量位置＋收 pointer；target：CSS 用 --rx/--ry 傾斜（.holo-inner，冇就 card 自己）；shine：反光層 */
  function bindHolo(card, target, shine) {
    if (!card || !shine) return;
    if (card.dataset.holoBound === '1') return;
    card.dataset.holoBound = '1';
    const tiltEl = target || card;
    const MAX = 10; // 最多傾斜 ±10 度
    let raf = 0;
    let lastEv = null;
    const apply = (ev) => {
      if (!ev) return;
      const r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = C.clamp((ev.clientX - r.left) / r.width, 0, 1);
      const py = C.clamp((ev.clientY - r.top) / r.height, 0, 1);
      const rx = (0.5 - py) * MAX * 2;   // 上下傾（最多 ±10deg）
      const ry = (px - 0.5) * MAX * 2;   // 左右傾（最多 ±10deg）
      tiltEl.style.setProperty('--rx', rx.toFixed(2) + 'deg');
      tiltEl.style.setProperty('--ry', ry.toFixed(2) + 'deg');
      tiltEl.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      tiltEl.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      card.classList.add('tilting');
    };
    card.addEventListener('pointermove', (ev) => {
      lastEv = ev;
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; apply(lastEv); });
    });
    card.addEventListener('pointerleave', () => {
      tiltEl.style.setProperty('--rx', '0deg');
      tiltEl.style.setProperty('--ry', '0deg');
      tiltEl.style.setProperty('--gx', '50%');
      tiltEl.style.setProperty('--gy', '50%');
      card.classList.remove('tilting');
    });
    card.addEventListener('pointercancel', () => {
      tiltEl.style.setProperty('--rx', '0deg');
      tiltEl.style.setProperty('--ry', '0deg');
      card.classList.remove('tilting');
    });
    // 觸控快速點一下：即刻閃一閃
    card.addEventListener('pointerdown', (ev) => {
      apply(ev);
      card.classList.add('shining');
      later(() => { try { card.classList.remove('shining'); } catch (e) {} }, 600);
    });
  }
  function later(fn, ms) { return setTimeout(fn, ms); }

  /* ------------------------------------------------------------ 詳情 sheet */
  function openSheet(a, rec) {
    try { window.AudioKit.tap(); } catch (e) {}
    const rar = (window.RARITY && window.RARITY[a.rarity]) || window.RARITY[1] || { color: '#7ed957', zh: '普通' };
    const ps = photoStars(rec);
    const facts = rec.facts || 1;
    const bond = (window.Profile && window.Profile.bondInfo) ? window.Profile.bondInfo(a.id) : { lv: 1, title: '新朋友' };
    const rows = (a.facts || []).map((f, i) => {
      const on = i < facts;
      return `<div class="fact-row${on ? '' : ' locked'}"><span class="fr-ico">${on ? '💡' : '🔒'}</span><span>${on ? C.escapeHtml(C.zh(f)) : '未解鎖'}</span></div>`;
    }).join('');
    // 關閉舊 sheet（如有）
    if (sheetPop && sheetPop.close) { try { sheetPop.close(); } catch (e) {} }
    const p = C.popup(`<div class="popup-card animal-sheet" style="max-height:86vh;overflow-y:auto">
        <button class="sheet-close" data-close aria-label="閂">✕</button>
        <div class="as-art">
          <div class="holo-card" id="album-holo-card">
            <div class="holo-inner" id="album-holo-inner">
              <div class="holo-art">${window.Art.animal(a.id)}</div>
              <div class="holo-shine" aria-hidden="true"></div>
            </div>
          </div>
        </div>
        <div class="as-name">${C.escapeHtml(C.animalName(a))}</div>
        <div class="as-en">${C.escapeHtml(a.en)}</div>
        <div class="reveal-rarity" style="position:static;margin-top:2px;background:${rar.color}">${'★'.repeat(a.rarity)} ${C.escapeHtml(rar.zh)}</div>
        <div style="margin-top:6px">${C.starsSvg(ps, 5)}</div>
        <div class="as-bond">親密度 Lv${bond.lv} ${C.escapeHtml(bond.title || '')} ${'❤️'.repeat(bond.lv)} · 餵食 ${rec.times || 1} 次</div>
        <div class="as-quick-row">
          <button type="button" class="asq-btn feed" id="album-feed-btn">🍽️ 去餵佢</button>
          <button type="button" class="asq-btn island" id="album-island-btn">🏝️ 送去動物島</button>
        </div>
        <div class="as-facts">${rows}</div>
        <div class="as-actions">
          <button class="btn ghost" data-say="yue">粵語</button>
          <button class="btn ghost" data-say="man">普通話</button>
          <button class="btn primary" data-say="en">English</button>
        </div>
      </div>`, { cls: 'center' });
    sheetPop = p;

    // 3D 全息閃卡（.holo-card > .holo-inner 做 rotate，.holo-shine 跟 --gx/--gy 閃）
    const holo = p.el.querySelector('#album-holo-card');
    const holoInner = p.el.querySelector('#album-holo-inner');
    const shine = p.el.querySelector('.holo-shine');
    bindHolo(holo, holoInner, shine);

    // 發音
    p.el.querySelectorAll('[data-say]').forEach((b) => {
      b.addEventListener('click', () => {
        try {
          window.AudioKit.play('a/' + a.id + '/' + b.dataset.say, { fallbackText: b.dataset.say === 'en' ? a.en : a.zh });
        } catch (e) {}
      });
    });

    // 🍽️ 去餵佢
    const feedBtn = p.el.querySelector('#album-feed-btn');
    if (feedBtn) {
      feedBtn.addEventListener('click', () => {
        try { window.AudioKit.tap(); } catch (e) {}
        try { C.haptic(); } catch (e) {}
        try { sheetPop && sheetPop.close(); } catch (e) {}
        try { if (window.Game && window.Game.hideTip) window.Game.hideTip(); } catch (e) {}
        try {
          if (window.Feed && typeof window.Feed.start === 'function') window.Feed.start({ animal: a });
        } catch (e) { console.warn('[album] feed', e); }
      });
    }

    // 🏝️ 送去動物島
    const islandBtn = p.el.querySelector('#album-island-btn');
    if (islandBtn) {
      islandBtn.addEventListener('click', () => {
        try { window.AudioKit.tap(); } catch (e) {}
        try { C.haptic(); } catch (e) {}
        try {
          const pr = C.state.progress;
          if (!Array.isArray(pr.islandFavorites)) pr.islandFavorites = [];
          const i = pr.islandFavorites.indexOf(a.id);
          if (i >= 0) pr.islandFavorites.splice(i, 1); // 再放最前
          pr.islandFavorites.unshift(a.id);
          if (pr.islandFavorites.length > 12) pr.islandFavorites.length = 12;
          C.save();
        } catch (e) { console.warn('[album] fav', e); }
        try { C.toast('已送去動物島！🏝️'); } catch (e) {}
        try { sheetPop && sheetPop.close(); } catch (e) {}
        try { window.AudioKit.star(); } catch (e) {}
        C.go('island');
      });
    }

    // 自動讀動物名
    try { window.AudioKit.play('a/' + a.id + '/' + C.state.settings.speakLang); } catch (e) {}
  }

  /* ---------------------------------------------------------------- 註冊 */
  C.registerScreen('album', {
    enter() {
      window.Game.hideTip();
      render();
      const s = window.Game.albumStats();
      const b = $('#album-badge');
      if (b) b.textContent = s.got + '/' + s.total;
    },
    leave() {
      if (sheetPop && sheetPop.close) { try { sheetPop.close(); } catch (e) {} }
      sheetPop = null;
    },
  });

  window.Album = { render };
})();
