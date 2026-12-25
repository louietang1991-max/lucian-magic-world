/* =========================================================================
 *  screen-home.js — v2.0 繪本感魔法探險島視覺主頁
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $ } = C;

  function renderBiomeStrip() {
    const strip = $('#home-biome-strip');
    if (!strip || strip.dataset.ready === '1') return;
    const locs = window.LOCATIONS || [];
    if (!locs.length) return;
    strip.dataset.ready = '1';
    strip.innerHTML = '';
    locs.forEach((l) => {
      const btn = document.createElement('button');
      btn.className = 'biome-dot theme-' + l.theme;
      btn.setAttribute('aria-label', C.placeName(l));
      btn.innerHTML = `<span class="bd-ico">${l.emoji}</span><span class="bd-lbl">${C.escapeHtml(C.placeName(l))}</span>`;
      btn.addEventListener('click', () => {
        C.haptic();
        try { window.AudioKit && window.AudioKit.pop(); } catch (e) {}
        if (window.Explore && window.Explore.enterPlace) window.Explore.enterPlace(l.id);
        else C.go('explore');
      });
      strip.appendChild(btn);
    });
  }

  function applyTimeOfDay() {
    const h = new Date().getHours();
    const cls = h >= 6 && h < 10 ? 'tod-morning' : h >= 10 && h < 17 ? 'tod-day' : h >= 17 && h < 20 ? 'tod-sunset' : 'tod-night';
    ['screen-home', 'screen-island'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('tod-morning', 'tod-day', 'tod-sunset', 'tod-night');
      el.classList.add(cls);
    });
  }

  function refreshHome() {
    applyTimeOfDay();
    const p = C.state.progress;
    const fv = $('#home-fruit-val');
    if (fv) fv.textContent = p.fruits;
    const cv = $('#home-coin-val');
    if (cv) cv.textContent = Number(p.coins) || 0;
    const st = window.Game.albumStats();
    const b = $('#album-badge');
    if (b) b.textContent = st.got + '/' + st.total;
    const ib = $('#island-badge');
    if (ib) ib.textContent = st.got + ' 隻朋友';
    const ap = $('#album-mini-bar');
    if (ap) ap.style.width = st.pct + '%';
    const sb = $('#home-sleep-badge');
    if (sb && window.SleepTimer && window.SleepTimer.getRemainingMs) {
      const rem = window.SleepTimer.getRemainingMs();
      if (C.state.settings.sleepTimerMin > 0 && rem != null && rem > 0) {
        const mins = Math.floor(rem / 60000);
        const secs = Math.floor((rem % 60000) / 1000);
        sb.textContent = '🌙 ' + mins + ':' + String(secs).padStart(2, '0');
        sb.hidden = false;
      } else {
        sb.hidden = true;
      }
    }
    renderBiomeStrip();
  }

  /** 長按齒輪 1 秒先入設定（共用 core.js 鎖，避免繞過） */
  function bindGear() {
    const btn = $('#btn-settings');
    if (btn && C.bindLongPressGear) C.bindLongPressGear(btn);
  }

  function bind() {
    bindGear();
    renderBiomeStrip();
  }

  C.registerScreen('home', {
    enter() {
      refreshHome();
      window.Game.hideTip();
      window.AudioKit.stopAmbient();
    },
    leave() {},
  });

  document.addEventListener('DOMContentLoaded', bind);
  window.refreshHome = refreshHome;
  window.applyTimeOfDay = applyTimeOfDay;
})();
