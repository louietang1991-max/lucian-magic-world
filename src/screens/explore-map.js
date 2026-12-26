/* =========================================================================
 *  src/screens/explore-map.js — 第 3 個畫面：探險地圖 (.sc-map = .screen.sc-map)
 *  - 10 大生態（資料來自 Data.getLocations()）
 *  - 每張卡顯示背景、收集進度、玩法小徽章、名稱
 *  - 一撳直入探索
 * ========================================================================= */
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';
import * as Data from '../core/data.js';

/* 每個生態嘅觸感玩法（同 explore.js 嘅 MODE 對應） */
const MECH = {
  beach: () => Data.ui('🏖️ 挖沙', '🏖️ 挖沙', '🏖️ Dig Sand'),
  sea: () => Data.ui('🫧 戳泡', '🫧 戳泡', '🫧 Pop Bubbles'),
  underwater: () => Data.ui('🔦 照燈', '🔦 照燈', '🔦 Flashlight'),
  river: () => Data.ui('🌊 戳泡', '🌊 戳泡', '🌊 Pop Bubbles'),
  forest: () => Data.ui('🌳 搖樹', '🌳 搖樹', '🌳 Shake Tree'),
  grass: () => Data.ui('🌾 搖草', '🌾 搖草', '🌾 Shake Grass'),
  desert: () => Data.ui('🏜️ 挖沙', '🏜️ 挖沙', '🏜️ Dig Sand'),
  snow: () => Data.ui('🧊 破冰', '🧊 破冰', '🧊 Break Ice'),
  dino: () => Data.ui('🥚 孵蛋', '🥚 孵蛋', '🥚 Hatch Egg'),
  farm: () => Data.ui('🧺 搖草', '🧺 搖草', '🧺 Shake Grass'),
};

export function mount(el, params = {}) {
  const C = window.Core;
  const esc = C.escapeHtml;
  const zh = C.zh;
  const locs = Data.getLocations();

  function progressInLoc(locId) {
    const collected = Store.getState().progress.collected || {};
    const list = Data.getAnimalsByLoc(locId);
    const got = list.filter((a) => collected[a.id]).length;
    return { got, total: list.length };
  }

  el.innerHTML = `
    <div class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-circle-btn" id="btn-map-back" aria-label="${esc(Data.ui('返回主頁', '返回主頁', 'Back Home'))}">⬅️</button>
      </div>
      <div class="topbar-center">
        <div class="pill-title">${esc(Data.ui('🗺️ 探險地圖', '🗺️ 探險地圖', '🗺️ Magic Map'))}</div>
      </div>
      <div class="topbar-right"></div>
    </div>

    <div class="map-grid" id="map-grid">
      ${locs.map((loc) => {
        const { got, total } = progressInLoc(loc.id);
        const primary = Data.isEn() ? loc.en : zh(loc.zh);
        const secondary = Data.isEn() ? zh(loc.zh) : loc.en;
        return `
          <button type="button" class="map-card" data-loc="${esc(loc.id)}">
            <img class="mc-bg" src="${esc(Data.sceneUrl(loc.id))}" alt="" draggable="false" />
            <div class="mc-top">
              <span class="mc-badge">${esc(`${got}/${total}`)}</span>
              <span class="mc-badge">${esc(MECH[loc.id] ? MECH[loc.id]() : Data.ui('✨ 探索', '✨ 探索', '✨ Explore'))}</span>
            </div>
            <div class="mc-info">
              <div class="mc-title">${esc(`${loc.emoji} ${primary}`)}</div>
              <div class="mc-sub">${esc(secondary)}</div>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;

  const backBtn = el.querySelector('#btn-map-back');
  function onBack() {
    Router.go('home');
  }
  if (backBtn) backBtn.addEventListener('click', onBack);

  function onGridClick(ev) {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const card = t.closest('.map-card');
    if (!card || !el.contains(card)) return;
    const locId = card.dataset.loc;
    if (!locId) return;
    try { Data.sfx('tap'); } catch (e) {}
    Router.go('explore', { locId });
  }
  const grid = el.querySelector('#map-grid');
  if (grid) grid.addEventListener('click', onGridClick);

  /* 收集進度有變就同步刷新（例如喺探索後返嚟） */
  function refreshBadges() {
    el.querySelectorAll('.map-card').forEach((card) => {
      const locId = card.dataset.loc;
      if (!locId) return;
      const { got, total } = progressInLoc(locId);
      const badge = card.querySelector('.mc-badge');
      if (badge) badge.textContent = `${got}/${total}`;
    });
  }
  const unsub = Store.subscribe(refreshBadges);

  return function cleanup() {
    unsub();
    if (backBtn) backBtn.removeEventListener('click', onBack);
    if (grid) grid.removeEventListener('click', onGridClick);
  };
}
