/* =========================================================================
 *  src/screens/home.js — 第 2 個畫面：主頁 (.sc-home = .screen.sc-home)
 *  - 按時間換天色（tod-sunset / tod-evening，其餘晴天），不遮擋任何卡片
 *  - 4 大入口卡片：動物島樂園 / 探險地圖 / 學習小遊戲 / 動物圖鑑
 *  - 底部 10 大生態直飛緞帶
 * ========================================================================= */
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';
import * as Data from '../core/data.js';

/* 聯絡人：按小時揀問候語 */
function greetForHour(h, man) {
  if (man) {
    if (h >= 5 && h < 11) return '早上好！';
    if (h >= 11 && h < 17) return '午安！';
    if (h >= 17 && h < 19) return '傍晚好！';
    return '晚上好！';
  }
  if (h >= 5 && h < 11) return '早晨呀！';
  if (h >= 11 && h < 17) return '午安呀！';
  if (h >= 17 && h < 19) return '黃昏好呀！';
  return '晚上好呀！';
}

function todClassForHour(h) {
  if (h >= 17 && h < 19) return 'tod-sunset';
  if (h >= 19 || h < 6) return 'tod-evening';
  return '';
}

function collectedCount() {
  const col = Store.getState().progress.collected || {};
  return Object.keys(col).length;
}

export function mount(el, params = {}) {
  const C = window.Core;
  const esc = C.escapeHtml;
  const zh = C.zh;
  const locs = Data.getLocations();
  const totalAnimals = Data.getAnimals().length;

  /* ---- 時間天色 ---- */
  const hour = new Date().getHours();
  const tod = todClassForHour(hour);
  el.classList.remove('tod-sunset', 'tod-evening');
  if (tod) el.classList.add(tod);
  function render() {
    const curLang = Data.lang();
    const isMan = curLang === 'man';
    const greet = zh(greetForHour(hour, isMan));
    const fruits = Number(Store.getState().progress.fruits) || 0;
    const coins = Number(Store.getState().progress.coins) || 0;
    const got = collectedCount();
    const pct = totalAnimals ? Math.round((got / totalAnimals) * 100) : 0;

    el.innerHTML = `
      <div class="topbar">
        <div class="topbar-left">
          <span class="stat-pill apple" id="home-pill-fruits">🍎 ${fruits}</span>
          <span class="stat-pill gold" id="home-pill-coins">🪙 ${coins}</span>
        </div>
        <div class="topbar-right">
          <div class="lang-switch" role="group" aria-label="${esc(Data.ui('切換語言', '切換語言'))}">
            <button type="button" class="lang-pill${curLang === 'yue' ? ' on' : ''}" data-set-lang="yue" aria-pressed="${curLang === 'yue'}">粵</button>
            <button type="button" class="lang-pill${curLang === 'man' ? ' on' : ''}" data-set-lang="man" aria-pressed="${curLang === 'man'}">普</button>
            <button type="button" class="lang-pill${curLang === 'en' ? ' on' : ''}" data-set-lang="en" aria-pressed="${curLang === 'en'}">EN</button>
          </div>
          <button type="button" class="icon-circle-btn" id="btn-home-gear" aria-label="${esc(Data.ui('家長設定', '家長設置'))}" title="${esc(Data.ui('家長設定', '家長設置'))}">⚙️</button>
        </div>
      </div>

      <div class="home-scroll">
        <div class="home-hero">
          <div class="home-logo"><img src="assets/img/icon.svg" alt="" draggable="false" /></div>
          <div class="home-hero-text">
            <h1 class="home-title">${esc(zh('Lucian 的魔法世界'))}</h1>
            <p class="home-greet">${esc(greet)} ${esc(Data.ui('一齊學中英普、餵飽動物朋友！', '一起學中英普、餵飽動物朋友！'))}</p>
          </div>
        </div>

        <div class="home-grid">
          <button type="button" class="home-card hc-island" data-go="island">
            <span class="hc-emoji">🏝️</span>
            <span class="hc-title">${esc(Data.ui('動物島樂園', '動物島樂園'))}</span>
            <span class="hc-sub" id="hc-island-sub">${esc(Data.ui(`${got} 隻朋友`, `${got} 位朋友`))}</span>
          </button>
          <button type="button" class="home-card hc-map" data-go="map">
            <span class="hc-emoji">🗺️</span>
            <span class="hc-title">${esc(Data.ui('探險地圖', '探險地圖'))}</span>
            <span class="hc-sub">${esc(Data.ui('10 大生態尋寶', '10 大生態尋寶'))}</span>
          </button>
          <button type="button" class="home-card hc-learn" data-go="learn">
            <span class="hc-emoji">🎮</span>
            <span class="hc-title">${esc(Data.ui('學習小遊戲', '學習小遊戲'))}</span>
            <span class="hc-sub">${esc(Data.ui('中英普 A–I + 小火車', '中英普 A–I + 小火車'))}</span>
          </button>
          <button type="button" class="home-card hc-album" data-go="album">
            <span class="hc-emoji">📖</span>
            <span class="hc-title">${esc(Data.ui('動物圖鑑', '動物圖鑑'))}</span>
            <span class="hc-sub" id="hc-album-sub">${esc(zh(`${got}/${totalAnimals}`))}</span>
            <span class="hc-bar" aria-hidden="true"><i id="hc-album-fill" style="width:${pct}%"></i></span>
          </button>
        </div>

        <div class="home-ribbon-wrap">
          <div class="ribbon-label">${esc(Data.ui('一撳直飛 10 大生態', '一點直飛 10 大生態'))}</div>
          <div class="biome-ribbon" id="home-biome-ribbon">
            ${locs.map((loc) => `
              <button type="button" class="biome-chip" data-loc="${esc(loc.id)}">
                <span class="bc-em">${esc(loc.emoji)}</span>
                <span class="bc-zh">${esc(zh(loc.zh))}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    /* ---- 家長鎖：長按齒輪 1 秒先入家長設定 ---- */
    if (unbindGear) unbindGear();
    const gearBtn = el.querySelector('#btn-home-gear');
    unbindGear = Router.bindParentLock(gearBtn, () => Router.go('parent'));
  }

  let unbindGear = null;
  render();

  /* ---- 入口掣 + 語言切換（單一委派） ---- */
  function onRootClick(ev) {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const langBtn = t.closest('[data-set-lang]');
    if (langBtn && el.contains(langBtn)) {
      const next = langBtn.dataset.setLang;
      if (next && next !== Data.lang()) {
        Data.sfx('tick');
        Store.updateSettings({ speakLang: next });
        try { window.AudioKit?.preloadCommon?.(); } catch {}
        render();
        const msg = next === 'man' ? '已切換為普通話 🎙️' : next === 'en' ? 'Switched to English 🎙️' : '已切換為粵語 🎙️';
        Router.toast(msg, 1600);
      }
      return;
    }
    const card = t.closest('.home-card');
    if (card && el.contains(card)) {
      const go = card.dataset.go;
      if (go) {
        try { Data.sfx('tap'); } catch (e) {}
        Router.go(go);
      }
      return;
    }
    const chip = t.closest('.biome-chip');
    if (chip && el.contains(chip)) {
      const locId = chip.dataset.loc;
      if (locId) Router.go('explore', { locId });
    }
  }
  el.addEventListener('click', onRootClick);

  /* ---- 狀態訂閱：蘋果／金幣／圖鑑數量即時更新 ---- */
  function refresh() {
    const fruitEl = el.querySelector('#home-pill-fruits');
    const coinEl = el.querySelector('#home-pill-coins');
    const islandSub = el.querySelector('#hc-island-sub');
    const albumSub = el.querySelector('#hc-album-sub');
    const albumFill = el.querySelector('#hc-album-fill');
    const st = Store.getState();
    const f = Number(st.progress.fruits) || 0;
    const c = Number(st.progress.coins) || 0;
    const n = collectedCount();
    const p = totalAnimals ? Math.round((n / totalAnimals) * 100) : 0;
    if (fruitEl) fruitEl.textContent = `🍎 ${f}`;
    if (coinEl) coinEl.textContent = `🪙 ${c}`;
    if (islandSub) islandSub.textContent = Data.ui(`${n} 隻朋友`, `${n} 位朋友`);
    if (albumSub) albumSub.textContent = zh(`${n}/${totalAnimals}`);
    if (albumFill) albumFill.style.width = `${p}%`;
  }

  const unsub = Store.subscribe(refresh);

  return function cleanup() {
    unsub();
    if (unbindGear) unbindGear();
    el.removeEventListener('click', onRootClick);
  };
}
