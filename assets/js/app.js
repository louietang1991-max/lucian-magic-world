/* =========================================================================
 *  app.js — 共用遊戲邏輯（魔法生果 / 圖鑑 / 提示）
 *  開機流程喺 screen-boot.js
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, $$, clamp } = C;

  /* ------------------------------------------------------------------ 生果 */
  const FRUIT_EMOJI = ['🍎', '🍓', '🍇', '🍊', '🍋', '🥝', '🍒'];

  const Profile = {
    get fruits() { return C.state.progress.fruits; },
    get coins() { return Number(C.state.progress.coins) || 0; },
    refreshFruitBars,
    refreshCoinBars,
    setFruits(n) {
      C.state.progress.fruits = clamp(Math.round(n), 0, 9999);
      C.save();
      refreshFruitBars();
    },
    addFruits(n, silent) {
      const before = C.state.progress.fruits;
      this.setFruits(before + n);
      C.state.progress.fruitsLifetime = (C.state.progress.fruitsLifetime || 0) + Math.max(0, n);
      C.save();
      refreshFruitBars(true);
      if (!silent && n > 0) window.AudioKit.coin();
      return n;
    },
    spendFruits(n) {
      const have = C.state.progress.fruits;
      const use = Math.min(have, n);
      this.setFruits(have - use);
      return use;
    },
    addCoins(n, silent) {
      const delta = Math.max(0, Math.round(n || 0));
      C.state.progress.coins = clamp((Number(C.state.progress.coins) || 0) + delta, 0, 99999);
      C.state.progress.coinsLifetime = (Number(C.state.progress.coinsLifetime) || 0) + delta;
      C.save();
      refreshCoinBars(true);
      if (!silent && delta > 0) window.AudioKit.coin();
      return delta;
    },
    spendCoins(n) {
      const cost = Math.max(0, Math.round(n || 0));
      const have = Number(C.state.progress.coins) || 0;
      if (have < cost) return false;
      C.state.progress.coins = have - cost;
      C.save();
      refreshCoinBars(true);
      return true;
    },
    /** 唔夠生果時，精靈送俾小朋友（唔會卡死） */
    ensureFruits(min) {
      if (C.state.progress.fruits < min) {
        C.state.progress.fruits = min;
        C.save();
        refreshFruitBars();
        return true;
      }
      return false;
    },
    collected(id) { return C.state.progress.collected[id] || null; },
    bondInfo(id) {
      const rec = C.state.progress.collected[id];
      if (window.DietData && window.DietData.calcBond) return window.DietData.calcBond(rec);
      const times = (rec && rec.times) || 0;
      const xp = rec && rec.bondXp != null ? rec.bondXp : times * 2;
      const lv = xp >= 8 ? 3 : xp >= 3 ? 2 : 1;
      return { xp, lv, title: lv === 3 ? '超級死黨' : lv === 2 ? '好朋友' : '新朋友', nextXp: lv === 1 ? 3 : 8, pct: lv === 3 ? 100 : Math.min(100, Math.round((xp / (lv === 1 ? 3 : 8)) * 100)) };
    },
    addBondXp(id, delta) {
      const p = C.state.progress;
      const rec = p.collected[id] || { stars: 0, times: 0, facts: 1, firstAt: Date.now(), bondXp: 0, bondLv: 1 };
      const before = this.bondInfo(id);
      const baseXp = rec.bondXp != null ? Number(rec.bondXp) : ((rec.times || 0) * 2);
      rec.bondXp = Math.max(0, Math.round(baseXp + (Number(delta) || 0)));
      p.collected[id] = rec;
      const after = this.bondInfo(id);
      rec.bondLv = after.lv;
      C.save();
      return { beforeLv: before.lv, afterLv: after.lv, lvUp: after.lv > before.lv, info: after };
    },
    addRainbowMeal(name) {
      const p = C.state.progress;
      p.rainbowMeals = clamp((Number(p.rainbowMeals) || 0) + 1, 0, 99);
      if (name) p.lastMealName = String(name);
      C.save();
      return p.rainbowMeals;
    },
    consumeRainbowMeal() {
      const p = C.state.progress;
      if ((Number(p.rainbowMeals) || 0) <= 0) return false;
      p.rainbowMeals = Number(p.rainbowMeals) - 1;
      C.save();
      return true;
    },
    /** stars: 0-3 ; facts: 已解鎖冷知識數 */
    recordAnimal(id, stars, facts) {
      const p = C.state.progress;
      const rec = p.collected[id] || { stars: 0, times: 0, facts: 1, firstAt: Date.now() };
      const isNew = !p.collected[id];
      rec.times = (rec.times || 0) + 1;
      rec.lastAt = Date.now();
      rec.stars = Math.max(rec.stars || 0, stars);
      rec.facts = Math.max(rec.facts || 1, Math.min(facts, 4));
      if (rec.bondXp == null) rec.bondXp = rec.times * 2;
      rec.bondLv = this.bondInfo(id).lv;
      p.collected[id] = rec;
      p.feedings = (p.feedings || 0) + 1;
      C.save();
      return isNew;
    },
  };

  function refreshCoinBars(bump) {
    const n = Number(C.state.progress.coins) || 0;
    $$('[data-coin-val]').forEach((el) => {
      el.textContent = n;
      if (bump) {
        const pill = el.closest('.coin-pill');
        if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
      }
    });
    const hc = $('#home-coin-val');
    if (hc) hc.textContent = n;
  }

  function refreshFruitBars(bump) {
    const n = C.state.progress.fruits;
    $$('[data-fruit-val]').forEach((el) => {
      el.textContent = n;
      if (bump) {
        const pill = el.closest('.fruit-pill');
        if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
      }
    });
    const hv = $('#home-fruit-val');
    if (hv) hv.textContent = n;
  }

  /* --------------------------------------------------------------- 圖鑑進度 */
  function albumStats() {
    const all = window.ANIMAL_DATA || [];
    const got = Object.keys(C.state.progress.collected || {}).length;
    return { got, total: all.length, pct: Math.round((got / Math.max(1, all.length)) * 100) };
  }

  /* ------------------------------------------------------------------ 提示 */
  let tipEl = null, tipTimer = null;
  function showTip(text, ms) {
    if (!tipEl) tipEl = document.getElementById('global-tip');
    if (!tipEl) return;
    tipEl.textContent = text;
    tipEl.classList.add('show');
    clearTimeout(tipTimer);
    if (ms) tipTimer = setTimeout(() => tipEl.classList.remove('show'), ms);
  }
  function hideTip() {
    if (!tipEl) tipEl = document.getElementById('global-tip');
    if (tipEl) tipEl.classList.remove('show');
  }

  /** 講一句（音檔），key 例如 'p/zh-HK/good' */
  function say(key, opts) {
    const A = window.AudioKit;
    // 容許傳 'hi' 呢類短 key：自動依發音語言揀音檔
    const full = key.indexOf('/') < 0 ? C.phrase(key) : key;
    if (!A.has(full) && opts && opts.fallback) return A.say(opts.fallback, opts);
    return A.play(full, opts);
  }
  function sayText(text, opts) { return window.AudioKit.say(text, opts); }

  /* 分數 → 星 */
  function scoreToStars(score) {
    if (score >= 78) return 3;
    if (score >= 52) return 2;
    if (score >= 26) return 1;
    return 0;
  }
  function starsToFacts(stars) { return clamp(1 + stars, 1, 4); }

  document.addEventListener('DOMContentLoaded', () => {
    // 全局提示層
    if (!document.getElementById('global-tip')) {
      const t = document.createElement('div');
      t.className = 'feed-tip';
      t.id = 'global-tip';
      document.body.appendChild(t);
    }
    tipEl = document.getElementById('global-tip');
  });

  window.Profile = Profile;
  window.Game = {
    refreshFruitBars, refreshCoinBars, albumStats, showTip, hideTip, say, sayText,
    scoreToStars, starsToFacts, FRUIT_EMOJI,
  };
})();
