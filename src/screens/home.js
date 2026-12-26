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
function greetForHour(h, lang) {
  if (lang === 'en') {
    if (h >= 5 && h < 12) return 'Good morning!';
    if (h >= 12 && h < 18) return 'Good afternoon!';
    return 'Good evening!';
  }
  if (lang === 'man') {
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
/* Bespoke gold-filigree Hogwarts-style SVG emblems */
const EMBLEM_VIVARIUM = `<svg viewBox="0 0 64 64" class="hc-svg" aria-hidden="true">
  <defs><linearGradient id="eg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff0b3"/><stop offset="100%" stop-color="#c9932b"/></linearGradient></defs>
  <path d="M26 10 h12 l3 6 H23 z" fill="url(#eg1)"/>
  <path d="M20 18 h24 c3 0 5 2 5 5 v18 c0 6-6 12-17 15 c-11-3-17-9-17-15 V23 c0-3 2-5 5-5 z" fill="rgba(255,244,200,0.18)" stroke="url(#eg1)" stroke-width="3"/>
  <path d="M32 24 c4 6 7 10 7 14 a7 7 0 0 1-14 0 c0-4 3-8 7-14 z" fill="#ffe184"/>
  <path d="M32 30 c2 3 3 5 3 7 a3 3 0 0 1-6 0 c0-2 1-4 3-7 z" fill="#fffaf0"/>
  <path d="M25 57 h14" stroke="url(#eg1)" stroke-width="3" stroke-linecap="round"/>
  <circle cx="32" cy="8" r="2.5" fill="url(#eg1)"/>
</svg>`;

const EMBLEM_MAP = `<svg viewBox="0 0 64 64" class="hc-svg" aria-hidden="true">
  <defs><linearGradient id="eg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8b2635"/><stop offset="100%" stop-color="#5e1520"/></linearGradient></defs>
  <circle cx="32" cy="32" r="24" fill="rgba(251,244,226,0.9)" stroke="#9a6b1e" stroke-width="3.5"/>
  <circle cx="32" cy="32" r="19" fill="none" stroke="#c9932b" stroke-width="1.5" stroke-dasharray="3 3"/>
  <polygon points="32,12 37,32 32,37 27,32" fill="url(#eg2)"/>
  <polygon points="32,52 37,32 32,27 27,32" fill="#8f671e"/>
  <polygon points="12,32 32,27 37,32 32,37" fill="#c9932b" opacity="0.65"/>
  <polygon points="52,32 32,27 27,32 32,37" fill="#c9932b" opacity="0.65"/>
  <circle cx="32" cy="32" r="3.5" fill="#fff2c2" stroke="#5e3d0a" stroke-width="1.5"/>
</svg>`;

const EMBLEM_SPELLBOOK = `<svg viewBox="0 0 64 64" class="hc-svg" aria-hidden="true">
  <defs><linearGradient id="eg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff0b3"/><stop offset="100%" stop-color="#d4a64a"/></linearGradient></defs>
  <path d="M12 18 c8-3 15-2 20 3 c5-5 12-6 20-3 v30 c-8-3-15-2-20 3 c-5-5-12-6-20-3 z" fill="rgba(251,244,226,0.2)" stroke="url(#eg3)" stroke-width="3" stroke-linejoin="round"/>
  <path d="M32 21 v30" stroke="url(#eg3)" stroke-width="2.5"/>
  <path d="M24 38 L46 12" stroke="#f0cc75" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M47 10 l1.8 4.4 4.7.3-3.6 3.1 1.1 4.6-4-2.4-4 2.4 1.1-4.6-3.6-3.1 4.7-.3z" fill="#fff4c4"/>
  <circle cx="20" cy="31" r="2" fill="#ffe694"/>
</svg>`;

const EMBLEM_BESTIARY = `<svg viewBox="0 0 64 64" class="hc-svg" aria-hidden="true">
  <defs><linearGradient id="eg4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff0b3"/><stop offset="100%" stop-color="#d4a64a"/></linearGradient></defs>
  <rect x="14" y="10" width="36" height="44" rx="5" fill="rgba(251,244,226,0.16)" stroke="url(#eg4)" stroke-width="3"/>
  <line x1="21" y1="10" x2="21" y2="54" stroke="url(#eg4)" stroke-width="2.2"/>
  <circle cx="35" cy="29" r="9" fill="none" stroke="url(#eg4)" stroke-width="2.2"/>
  <path d="M35 22 l1.8 4.2 4.6.4-3.5 3 1.1 4.4-4-2.3-4 2.3 1.1-4.4-3.5-3 4.6-.4z" fill="#ffe694"/>
  <line x1="27" y1="44" x2="43" y2="44" stroke="url(#eg4)" stroke-width="2.2" stroke-linecap="round"/>
</svg>`;

  function render() {
    const curLang = Data.lang();
    const isEn = Data.isEn();
    const greet = isEn ? greetForHour(hour, 'en') : zh(greetForHour(hour, curLang));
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
          <div class="lang-switch" role="group" aria-label="${esc(Data.ui('切換語言', '切換語言', 'Switch language'))}">
            <button type="button" class="lang-pill${curLang === 'yue' && !isEn ? ' on' : ''}" data-set-lang="yue" aria-pressed="${curLang === 'yue' && !isEn}">粵</button>
            <button type="button" class="lang-pill${curLang === 'man' && !isEn ? ' on' : ''}" data-set-lang="man" aria-pressed="${curLang === 'man' && !isEn}">普</button>
            <button type="button" class="lang-pill${curLang === 'en' || isEn ? ' on' : ''}" data-set-lang="en" aria-pressed="${curLang === 'en' || isEn}">EN</button>
          </div>
          <button type="button" class="icon-circle-btn" id="btn-home-gear" aria-label="${esc(Data.ui('家長設定', '家長設置', 'Parent Settings'))}" title="${esc(Data.ui('家長設定', '家長設置', 'Parent Settings'))}">⚙️</button>
        </div>
      </div>

      <div class="home-scroll">
        <div class="home-hero">
          <div class="home-logo"><img src="assets/img/icon.svg" alt="" draggable="false" /></div>
          <div class="home-hero-text">
            <h1 class="home-title">${esc(Data.ui('Lucian 的魔法世界', 'Lucian 的魔法世界', "Lucian's Magic World"))}</h1>
            <p class="home-greet">${esc(greet)} ${esc(Data.ui('一齊學中英普、餵飽動物朋友！', '一起學中英普、餵飽動物朋友！', 'Let\'s learn & feed animal friends!'))}</p>
          </div>
        </div>

        <div class="home-grid">
          <button type="button" class="home-card hc-island" data-go="island">
            <span class="hc-emblem">${EMBLEM_VIVARIUM}</span>
            <span class="hc-title">${esc(Data.ui('奇獸動物島', '奇獸動物島', 'Animal Island'))}</span>
            <span class="hc-sub" id="hc-island-sub">${esc(Data.ui(`${got} 隻朋友`, `${got} 位朋友`, `${got} Friends`))}</span>
          </button>
          <button type="button" class="home-card hc-map" data-go="map">
            <span class="hc-emblem">${EMBLEM_MAP}</span>
            <span class="hc-title">${esc(Data.ui('魔法活點地圖', '魔法活點地圖', 'Magic Map'))}</span>
            <span class="hc-sub">${esc(Data.ui('10 大生態尋寶', '10 大生態尋寶', '10 Magic Biomes'))}</span>
          </button>
          <button type="button" class="home-card hc-learn" data-go="learn">
            <span class="hc-emblem">${EMBLEM_SPELLBOOK}</span>
            <span class="hc-title">${esc(Data.ui('魔法咒語課堂', '魔法咒語課堂', 'Magic Class'))}</span>
            <span class="hc-sub">${esc(Data.ui('中英普 A–I + 特快車', '中英普 A–I + 特快車', 'Games A–I & Express'))}</span>
          </button>
          <button type="button" class="home-card hc-album" data-go="album">
            <span class="hc-emblem">${EMBLEM_BESTIARY}</span>
            <span class="hc-title">${esc(Data.ui('奇獸圖鑑大典', '奇獸圖鑑大典', 'Creature Album'))}</span>
            <span class="hc-sub" id="hc-album-sub">${esc(zh(`${got}/${totalAnimals}`))}</span>
            <span class="hc-bar" aria-hidden="true"><i id="hc-album-fill" style="width:${pct}%"></i></span>
          </button>
        </div>

        <div class="home-ribbon-wrap">
          <div class="ribbon-label">${esc(Data.ui('一撳直飛 10 大生態', '一點直飛 10 大生態', 'Fly to 10 Magic Biomes'))}</div>
          <div class="biome-ribbon" id="home-biome-ribbon">
            ${locs.map((loc) => `
              <button type="button" class="biome-chip" data-loc="${esc(loc.id)}">
                <span class="bc-em">${esc(loc.emoji)}</span>
                <span class="bc-zh">${esc(Data.locName(loc))}</span>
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
      if (next && (next !== Data.lang() || (next === 'en' && !Data.isEn()) || (next !== 'en' && Data.isEn()))) {
        Data.sfx('tick');
        Data.setLanguage(next);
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
    if (islandSub) islandSub.textContent = Data.ui(`${n} 隻朋友`, `${n} 位朋友`, `${n} Friends`);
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
