/* =========================================================================
 *  screen-settings.js — 家長設定（有計數鎖）
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, rndInt, shuffle } = C;

  let unlocked = false;

  function makeLock() {
    const a = rndInt(3, 9), b = rndInt(3, 9);
    const ans = a + b;
    const opts = new Set([ans]);
    while (opts.size < 4) opts.add(ans + rndInt(-4, 4) || ans + 1);
    const list = shuffle(Array.from(opts));
    const q = $('#lock-q');
    if (q) q.textContent = `${a} + ${b} = ?`;
    const box = $('#lock-options');
    if (box) {
      box.innerHTML = '';
      list.forEach((n) => {
        const b2 = document.createElement('button');
        b2.textContent = n;
        b2.addEventListener('click', () => {
          if (n === ans) {
            unlocked = true;
            window.AudioKit.correct();
            showContent(true);
          } else {
            window.AudioKit.wrong();
            b2.style.background = '#ffe0e6';
            makeLock();
          }
        });
        box.appendChild(b2);
      });
    }
  }

  function showContent(show) {
    const lock = $('#set-lock');
    const content = $('#set-content');
    if (lock) lock.hidden = show;
    if (content) content.hidden = !show;
    if (show) renderSettings();
  }

  function renderSettings() {
    const s = C.state.settings;
    // 題目庫
    const chips = $('#set-topics');
    if (chips) {
      const all = window.LearnGame.allTopics();
      chips.innerHTML = '';
      all.forEach((t) => {
        const b = document.createElement('button');
        b.className = 'chip' + (s.topics.includes(t.id) ? ' on' : '');
        b.innerHTML = `${t.emoji || ''} ${C.escapeHtml(C.zh(t.zh))}`;
        b.addEventListener('click', () => {
          const on = s.topics.includes(t.id);
          if (on) {
            if (s.topics.length <= 1) { C.toast('最少要揀一個題目庫'); return; }
            s.topics = s.topics.filter((x) => x !== t.id);
          } else s.topics.push(t.id);
          C.save();
          b.classList.toggle('on', !on);
          window.AudioKit.tap();
        });
        chips.appendChild(b);
      });
    }
    // 發音語言
    seg('set-speak', s.speakLang, (v) => { s.speakLang = v; C.save(); window.AudioKit.tap(); });
    seg('set-text', s.textLang, (v) => { s.textLang = v; C.save(); window.AudioKit.tap(); if (window.I18N) window.I18N.applyLang(); });
    // 語速
    const rate = $('#set-rate');
    const rateVal = $('#set-rate-val');
    if (rate) {
      rate.value = s.rate;
      rateVal.textContent = Number(s.rate).toFixed(2) + 'x';
      rate.oninput = () => { rateVal.textContent = Number(rate.value).toFixed(2) + 'x'; };
      rate.onchange = () => { s.rate = Number(rate.value); C.save(); };
    }
    // 節奏
    const tempo = $('#set-tempo');
    const tempoVal = $('#set-tempo-val');
    if (tempo) {
      tempo.value = s.tempo;
      tempoVal.textContent = s.tempo + ' BPM';
      tempo.oninput = () => { tempoVal.textContent = tempo.value + ' BPM'; };
      tempo.onchange = () => { s.tempo = Number(tempo.value); C.save(); };
    }
    // 開關
    bindSwitch('#set-sfx', s.sfx, (v) => { s.sfx = v; C.save(); window.AudioKit.setSfx(v); });
    bindSwitch('#set-autonext', s.autoNext, (v) => { s.autoNext = v; C.save(); });
    bindSwitch('#set-easy', s.easyMode, (v) => { s.easyMode = v; C.save(); });
    bindSwitch('#set-dance', s.celebrationDance !== false, (v) => { s.celebrationDance = v; C.save(); });
    bindSwitch('#set-family-topic', s.familyTopicEnabled !== false, (v) => { s.familyTopicEnabled = v; C.save(); });
    // 動物瞓覺啦計時器
    seg('set-sleep', String(Number(s.sleepTimerMin) || 0), (v) => {
      const mins = Number(v) || 0;
      s.sleepTimerMin = mins;
      C.save();
      window.AudioKit.tap();
      if (window.SleepTimer && window.SleepTimer.setMinutes) window.SleepTimer.setMinutes(mins);
      C.toast(mins ? `已設定 ${mins} 分鐘後動物瞓覺啦 🌙` : '已關閉晚安計時器');
    });
    // 進度
    const note = $('#set-progress-note');
    if (note) {
      const st = window.Game.albumStats();
      const p = C.state.progress;
      note.innerHTML = `魔法生果：🍎 ${p.fruits}（累計 ${p.fruitsLifetime || 0}） · 島嶼金幣：🪙 ${Number(p.coins) || 0}<br>
        圖鑑：${st.got} / ${st.total} 隻動物（${st.pct}%） · 已買玩具：${(p.islandToys || []).length}/6<br>
        餵食次數：${p.feedings || 0}　答題：${p.quizzes || 0} 次　小火車：${p.modeFCorrect || 0} 次`;
    }
    // 背景音樂
    const musicChk = $('#set-music');
    const musicVol = $('#set-music-vol');
    const musicVal = $('#set-music-vol-val');
    const mv = s.musicVol == null ? 0.35 : s.musicVol;
    if (musicChk) musicChk.checked = !!s.music;
    if (musicVol) musicVol.value = Math.round(mv * 100);
    if (musicVal) musicVal.textContent = Math.round(mv * 100) + '%';
    if (musicChk) musicChk.addEventListener('change', () => {
      s.music = musicChk.checked;
      C.save();
      if (s.music) { window.Music && window.Music.start(); } else { window.Music && window.Music.stop(); }
    });
    if (musicVol) musicVol.addEventListener('input', () => {
      s.musicVol = Math.min(1, Math.max(0, Number(musicVol.value) / 100));
      if (musicVal) musicVal.textContent = musicVol.value + '%';
      window.Music && window.Music.setVolume(s.musicVol);
      C.save();
    });

    const rep = $('#set-report');
    if (rep) rep.onclick = () => { C.haptic(); C.go('report'); };
    const fam = $('#set-family');
    if (fam) fam.onclick = () => { C.haptic(); C.go('family'); };
    const cards = $('#set-cards');
    if (cards) cards.onclick = () => {
      C.haptic();
      window.open('字卡.html', '_blank');
    };

    const cc = $('#set-clearcache');
    if (cc) {
      cc.onclick = async () => {
        const note = $('#set-cache-note');
        cc.disabled = true;
        const old = cc.textContent;
        cc.textContent = '🧹 清理中…';
        if (note) note.textContent = '正在清除快取，清完會自動重新載入…';
        C.haptic();
        let r = { sw: 0, cache: 0 };
        try { r = await C.clearAppCache(); } catch (e) { console.warn(e); }
        if (note) note.textContent = '已清除 ' + r.sw + ' 個 Service Worker、' + r.cache + ' 個快取，重新載入中…';
        setTimeout(() => C.hardReload(), 500);
        // 如果 2 秒後都冇 reload，就還原個掣俾家長再試
        setTimeout(() => { cc.disabled = false; cc.textContent = old; }, 2500);
      };
    }
    const reset = $('#set-reset');
    if (reset) {
      reset.onclick = () => {
        const layer = document.getElementById('layer-popup');
        const p = C.popup(`<div class="popup-card">
            <p class="popup-text">確定要清除所有進度？<br><small style="font-size:14px;color:#8d7fab">魔法生果同圖鑑都會冇晒</small></p>
            <div class="popup-actions">
              <button class="btn ghost" data-cancel>唔清除</button>
              <button class="btn danger" data-yes>確定清除</button>
            </div>
          </div>`, { cls: 'center', dismissible: false });
        p.el.querySelector('[data-cancel]').addEventListener('click', () => p.close());
        p.el.querySelector('[data-yes]').addEventListener('click', () => {
          C.state.progress = {
            fruits: 3, fruitsLifetime: 0, collected: {}, quizzes: 0, correct: 0, feedings: 0,
            stats: { items: {}, days: {} }, mistakes: {},
            coins: 20, coinsLifetime: 0, islandToys: [], islandPlaced: {}, islandFavorites: [],
            kitchenUnlockedCount: 0, rainbowMeals: 0, lastMealName: '', modeFCorrect: 0,
          };
          C.saveNow();
          p.close();
          window.Profile.refreshFruitBars();
          if (window.Profile.refreshCoinBars) window.Profile.refreshCoinBars();
          renderSettings();
          C.toast('已清除進度');
        });
      };
    }
  }

  function seg(id, cur, cb) {
    const el = document.getElementById(id);
    if (!el) return;
    $$('button', el).forEach((b) => {
      b.classList.toggle('on', b.dataset.v === cur);
      b.onclick = () => {
        $$('button', el).forEach((x) => x.classList.toggle('on', x === b));
        cb(b.dataset.v);
      };
    });
  }
  function bindSwitch(sel, val, cb) {
    const el = $(sel);
    if (!el) return;
    el.checked = !!val;
    el.onchange = () => cb(el.checked);
  }

  function bind() {
    // 任何 pointer 事件都唔好觸發長按選單
    const lock = $('#set-lock');
    if (lock) lock.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  C.registerScreen('settings', {
    enter() {
      window.Game.hideTip();
      if (!unlocked) { showContent(false); makeLock(); }
      else showContent(true);
      const body = document.getElementById('settings-body');
      if (body) body.scrollTop = 0;
    },
    leave() { /* 離開後重新上鎖 */ unlocked = false; },
  });

  document.addEventListener('DOMContentLoaded', bind);
})();
