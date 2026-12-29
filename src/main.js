/* =========================================================================
 *  src/main.js — 《Lucian 的魔法世界》v4.0 乾淨 ES-Module 入口
 * ========================================================================= */
import * as Router from './core/router.js';
import * as Store from './core/store.js';
import * as Boot from './screens/boot.js';
import * as Home from './screens/home.js';
import * as ExploreMap from './screens/explore-map.js';
import * as Explore from './screens/explore.js';
import * as Feed from './screens/feed.js';
import * as Island from './screens/island.js';
import * as Learn from './screens/learn.js';
import * as Album from './screens/album.js';
import * as Parent from './screens/parent.js';
import * as Data from './core/data.js';

function renderSleepOverlay() {
  const root = document.getElementById('sleep-root');
  if (!root) return;
  try { window.AudioKit?.stop?.(); } catch {}
  try { window.Music?.stop?.(); } catch {}
  try { window.AudioKit?.lullaby?.(); } catch {}

  root.innerHTML = `
    <div class="sc-sleep" role="dialog" aria-modal="true" aria-label="${Data.ui('晚安時間', '晚安時間')}">
      <div class="sleep-stars" aria-hidden="true"></div>
      <div class="sleep-moon">🌙</div>
      <div class="sleep-animals" aria-hidden="true">
        <span class="sleep-z">😴</span>
        <span class="sleep-z">💤</span>
        <span class="sleep-z">🛌</span>
      </div>
      <h2 class="sleep-title">${Data.ui('天黑啦，動物仔要瞓覺覺！', '天黑了，小動物要睡覺啦！')}</h2>
      <p class="sleep-sub">${Data.ui('Lucian 講拜拜，聽日再一齊玩呀 🌙', 'Lucian 說拜拜，明天再一起玩喔 🌙')}</p>
      <div class="sleep-actions">
        <button type="button" class="candy-btn soft sleep-unlock" id="btn-sleep-unlock">
          🔒 ${Data.ui('家長解鎖（再玩 10 分鐘）', '家長解鎖（再玩 10 分鐘）')}
        </button>
      </div>
    </div>
  `;

  const unlockBtn = root.querySelector('#btn-sleep-unlock');
  Router.bindParentLock(unlockBtn, () => {
    Store.extendSleepTimer(10);
    root.innerHTML = '';
    Router.toast(Data.ui('已延長 10 分鐘遊戲時間 ⏰', '已延長 10 分鐘遊戲時間 ⏰'));
    if (window.Core.state.settings.music) {
      try { window.Music?.start?.(); } catch {}
    }
  }, 1000, Data.ui('長按 1 秒解鎖晚安畫面 🔒', '長按 1 秒解鎖晚安畫面 🔒'));
}

window.LucianSleep = {
  show: () => {
    Store.forceSleepOverlay();
  },
  hide: () => {
    Store.clearSleepActive();
    const root = document.getElementById('sleep-root');
    if (root) root.innerHTML = '';
  },
};

function installIosToddlerGuard() {
  const prevent = (e) => {
    try { e.preventDefault(); } catch {}
  };

  // Block iOS Safari pinch-to-zoom gestures
  document.addEventListener('gesturestart', prevent, { passive: false });
  document.addEventListener('gesturechange', prevent, { passive: false });
  document.addEventListener('gestureend', prevent, { passive: false });

  // Block multi-touch pinch zoom
  const blockMultiTouch = (e) => {
    if (e.touches && e.touches.length > 1) prevent(e);
  };
  document.addEventListener('touchstart', blockMultiTouch, { passive: false });
  document.addEventListener('touchmove', blockMultiTouch, { passive: false });

  // Block double-tap zoom on non-interactive background (keep rapid taps on buttons/eggs/bubbles snappy!)
  let lastBgTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest('button, a, input, select, textarea, label, audio, canvas, .exp-spot, .fx-bubble, .food-btn, .opt-card, .mode-card, .home-card, .map-card, .al-card')) {
      return;
    }
    const now = Date.now();
    if (now - lastBgTouchEnd <= 320) prevent(e);
    lastBgTouchEnd = now;
  }, { passive: false });

  // Block long-press image callout / context menu (allow inside text inputs for parents)
  document.addEventListener('contextmenu', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest('input, textarea')) return;
    prevent(e);
  });

  // Block Ctrl/Cmd + wheel zoom on iPad/desktop trackpads
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey) prevent(e);
  }, { passive: false });
}

function init() {
  installIosToddlerGuard();
  Router.register('boot', Boot);
  Router.register('home', Home);
  Router.register('map', ExploreMap);
  Router.register('explore', Explore);
  Router.register('feed', Feed);
  Router.register('island', Island);
  Router.register('learn', Learn);
  Router.register('album', Album);
  Router.register('parent', Parent);

  try { window.AudioKit?.onFirstGesture?.(); } catch {}
  try { window.AudioKit?.init?.(); } catch {}
  try { window.FamilyDB?.syncCache?.(); } catch {}

  Store.startSleepWatcher(renderSleepOverlay);

  Router.go('boot', {}, { replace: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
