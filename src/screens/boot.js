/* =========================================================================
 *  src/screens/boot.js — 第 1 個畫面：開機封面 (.sc-boot = .screen.sc-boot)
 *  一撳「開始遊戲」：解鎖音效、開始背景音樂、播星星音效、去主頁
 * ========================================================================= */
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';
import * as Data from '../core/data.js';

export function mount(el, params = {}) {
  const C = window.Core;
  const esc = C.escapeHtml;
  const zh = C.zh;

  el.innerHTML = `
    <div class="boot-candles" aria-hidden="true">
      <span class="candle c1"><i></i></span>
      <span class="candle c2"><i></i></span>
      <span class="candle c3"><i></i></span>
      <span class="candle c4"><i></i></span>
    </div>
    <div class="boot-badge"><img src="assets/img/icon.svg" alt="" draggable="false" /></div>
    <div class="boot-crest-label">✦ LUCIAN'S MAGIC ACADEMY ✦</div>
    <h1 class="boot-title">${esc(Data.ui('Lucian 的魔法世界', 'Lucian 的魔法世界', "Lucian's Magic World"))}</h1>
    <p class="boot-sub">${esc(Data.ui('一齊學中英普、探索 10 大生態、餵飽 161 隻動物！', '一起學中英普、探索 10 大生態、餵飽 161 隻動物！', 'Learn words, explore 10 magic biomes & feed 161 animals!'))}</p>
    <button type="button" class="candy-btn primary boot-start" id="btn-boot-start">${esc(Data.ui('開始遊戲 ▶', '開始遊戲 ▶', 'Start Adventure ▶'))}</button>
  `;

  const btn = el.querySelector('#btn-boot-start');
  let leaving = false;

  function onStart(ev) {
    if (leaving) return;
    leaving = true;
    if (ev) ev.preventDefault();
    if (btn) btn.disabled = true;

    try { window.AudioKit?.unlock?.(); } catch (e) {}
    try {
      if (Store.getState().settings.music) window.Music?.start?.();
    } catch (e) {}
    try { Data.sfx('star'); } catch (e) {}
    Router.go('home', {}, { replace: true });
  }

  if (btn) {
    btn.addEventListener('click', onStart);
    btn.addEventListener('pointerdown', onStart, { passive: false });
  }

  return function cleanup() {
    if (btn) {
      btn.removeEventListener('click', onStart);
      btn.removeEventListener('pointerdown', onStart);
    }
  };
}
