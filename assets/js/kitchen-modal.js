/* =========================================================================
 *  kitchen-modal.js — 小小魔法料理機（KitchenModal）
 *  揀 2 樣食材 → 攪拌 → 生成超級彩虹大餐 → 即刻餵佢食／再煮多份
 *  對外：window.KitchenModal = { open(opts) }
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $ } = C;

  const RAINBOW_STARS = ['⭐', '✨', '🌈', '💫', '🌟', '💖', '🍬', '✨'];

  function ingredients() {
    const d = window.DietData;
    return (d && Array.isArray(d.KITCHEN_INGREDIENTS)) ? d.KITCHEN_INGREDIENTS : [];
  }

  function ac() {
    return (window.AudioKit && typeof window.AudioKit.play === 'function') ? window.AudioKit : null;
  }

  function open(opts) {
    opts = opts || {};
    const ing = ingredients();
    const pop = C.popup(
      `<div class="km-card" role="dialog" aria-modal="true" aria-label="小小魔法料理機">
         <div class="km-head">
           <span class="km-head-em" aria-hidden="true">🍳</span>
           <div class="km-title">小小魔法料理機</div>
           <div class="km-sub">揀 2 樣食材，再攪拌成彩虹大餐！</div>
           <button class="km-close" data-close aria-label="閂">✕</button>
         </div>

         <div class="km-blender" id="km-blender">
           <div class="km-burst" id="km-burst" aria-hidden="true"></div>
           <div class="km-blender-lid"></div>
           <div class="km-jar" id="km-jar">
             <div class="km-slot" data-slot="0" role="button" tabindex="0" aria-label="食材格 1"><span class="km-plus">＋</span></div>
             <div class="km-slot" data-slot="1" role="button" tabindex="0" aria-label="食材格 2"><span class="km-plus">＋</span></div>
           </div>
           <div class="km-blender-base" aria-hidden="true">🌀</div>
         </div>

         <div class="km-status" id="km-status">揀 2 樣食材啦！</div>

         <div class="km-pick-wrap">
           <div class="km-grid" id="km-grid">${ing.map((it, i) => `
             <button class="km-ing" data-ing="${i}" type="button">
               <span class="ki-em" aria-hidden="true">${C.escapeHtml(it.emoji)}</span>
               <span class="ki-zh">${C.escapeHtml(C.zh(it.zh))}</span>
             </button>`).join('')}
           </div>
           <div class="km-actions km-actions-pick">
             <button class="km-blend" id="km-blend" type="button" disabled>開始攪拌！🌀</button>
           </div>
         </div>

         <div class="km-result" id="km-result" aria-live="polite">
           <div class="km-dish">
             <span class="km-spark s1" aria-hidden="true">✨</span>
             <span class="km-spark s2" aria-hidden="true">✨</span>
             <span class="km-spark s3" aria-hidden="true">🌟</span>
             <span class="km-spark s4" aria-hidden="true">💫</span>
             <span class="km-dish-em" id="km-dish-em">🍽️</span>
           </div>
           <div class="km-badge">超級彩虹大餐 · 雙倍愛心！</div>
           <div class="km-dish-name" id="km-dish-name"></div>
           <div class="km-dish-en" id="km-dish-en"></div>
           <div class="km-actions">
             ${(opts.onFeedNow || opts.animal) ? '<button class="btn primary big" id="km-feed-now" data-km-feed>即刻餵佢食！</button>' : ''}
             <button class="btn ghost big" id="km-again" data-km-again>再煮多份</button>
             <button class="btn ghost big" data-close>留返下次餵</button>
           </div>
       </div>`,
      { cls: 'center' }
    );

    const root = pop.el;
    const card = root.querySelector('.km-card');
    const jar = root.querySelector('#km-jar');
    const blender = root.querySelector('#km-blender');
    const burst = root.querySelector('#km-burst');
    const grid = root.querySelector('#km-grid');
    const statusEl = root.querySelector('#km-status');
    const blendBtn = root.querySelector('#km-blend');
    const slots = Array.from(root.querySelectorAll('.km-slot')).map((el) => el);
    const pickWrap = root.querySelector('.km-pick-wrap');

    let picked = [];        // [{ id, emoji, zh }]
    let busy = false;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

    function clearTimers() {
      while (timers.length) { try { clearTimeout(timers.pop()); } catch (e) {} }
    }

    function tapSound() {
      try { const A = window.AudioKit; if (A && A.tap) A.tap(); } catch (e) {}
    }

    function paintSlots() {
      slots.forEach((slot, i) => {
        const it = picked[i];
        if (it) {
          slot.classList.add('filled');
          slot.innerHTML = `<span aria-hidden="true">${C.escapeHtml(it.emoji)}</span><span class="km-slot-x" aria-hidden="true">×</span>`;
          slot.setAttribute('aria-label', C.zh(it.zh) + '（撳一下換走）');
        } else {
          slot.classList.remove('filled');
          slot.innerHTML = '<span class="km-plus">＋</span>';
          slot.setAttribute('aria-label', '食材格 ' + (i + 1));
        }
      });
      const ready = picked.length === 2;
      jar.classList.toggle('ready', ready);
      blendBtn.disabled = !ready || busy;
      blendBtn.classList.toggle('ready', ready && !busy);
      if (!busy) {
        if (picked.length === 0) statusEl.textContent = '揀 2 樣食材啦！';
        else if (picked.length === 1) statusEl.textContent = '仲差 1 樣食材咋～';
        else statusEl.textContent = '準備好喇！撳「開始攪拌！」🌀';
        statusEl.classList.toggle('pick', ready);
      }
      // 食材格著色
      Array.from(grid.children).forEach((b) => {
        const i = Number(b.getAttribute('data-ing'));
        const on = picked.some((p) => p.idx === i);
        b.classList.toggle('picked', on);
      });
    }

    function addIng(idx) {
      if (busy) return;
      const it = ing[idx];
      if (!it) return;
      const at = picked.findIndex((p) => p.idx === idx);
      if (at >= 0) {          // 再撳一次 = 換走
        picked.splice(at, 1);
        tapSound();
        C.haptic();
        paintSlots();
        return;
      }
      if (picked.length >= 2) {
        // 兩個位滿咗：換走第一個，放入新食材
        picked.shift();
      }
      picked.push({ idx: idx, id: it.id, emoji: it.emoji, zh: it.zh, en: it.en });
      tapSound();
      C.haptic();
      paintSlots();
    }

    function removeSlot(i) {
      if (busy) return;
      if (!picked[i]) return;
      picked.splice(i, 1);
      try { if (window.AudioKit && window.AudioKit.pop) window.AudioKit.pop(); } catch (e) {}
      C.haptic();
      paintSlots();
    }

    function reset() {
      clearTimers();
      busy = false;
      picked = [];
      card.classList.remove('is-result');
      blender.classList.remove('buzzing');
      burst.innerHTML = '';
      grid.querySelectorAll('.km-ing').forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      pickWrap.hidden = false;
      paintSlots();
    }

    function spawnBurst() {
      burst.innerHTML = '';
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 16; i++) {
        const s = document.createElement('span');
        s.className = 'km-star';
        const ang = (Math.PI * 2 * i) / 16 + (Math.random() * 0.5 - 0.25);
        const dist = 60 + Math.random() * 70;
        s.textContent = RAINBOW_STARS[i % RAINBOW_STARS.length];
        s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
        s.style.setProperty('--dy', (Math.sin(ang) * dist - 14) + 'px');
        s.style.setProperty('--sz', (13 + Math.random() * 14) + 'px');
        s.style.setProperty('--dur', (0.9 + Math.random() * 0.6) + 's');
        s.style.setProperty('--delay', (Math.random() * 0.45) + 's');
        frag.appendChild(s);
      }
      burst.appendChild(frag);
    }

    function blend() {
      if (busy || picked.length < 2) return;
      busy = true;
      C.haptic();
      blendBtn.disabled = true;
      blendBtn.classList.remove('ready');
      blender.classList.add('buzzing');
      statusEl.textContent = '攪拌緊⋯吱吱吱！🌀';
      statusEl.classList.add('oven');
      statusEl.classList.remove('pick');
      grid.querySelectorAll('.km-ing').forEach((b) => { b.disabled = true; });
      try { const A = window.AudioKit; if (A && A.blender) A.blender(); } catch (e) {}
      spawnBurst();
      later(() => spawnBurst(), 520);
      later(() => spawnBurst(), 900);

      const idA = picked[0].id, idB = picked[1].id;
      later(() => {
        blender.classList.remove('buzzing');
        let meal = { emoji: '🌈', zh: '超級彩虹大餐', en: 'Super Rainbow Feast' };
        try {
          if (window.DietData && typeof window.DietData.cookRecipe === 'function') {
            meal = window.DietData.cookRecipe(idA, idB) || meal;
          }
        } catch (e) {}
        try {
          if (window.Profile && typeof window.Profile.addRainbowMeal === 'function') {
            window.Profile.addRainbowMeal(meal.zh);
          }
        } catch (e) {}
        card.classList.add('is-result');
        pickWrap.hidden = true;
        root.querySelector('#km-dish-em').textContent = meal.emoji;
        root.querySelector('#km-dish-name').textContent = C.zh(meal.zh);
        root.querySelector('#km-dish-en').textContent = meal.en || '';
        statusEl.textContent = '煮好啦！好好味呀！🎉';
        statusEl.classList.remove('oven', 'pick');
        const feedBtn = root.querySelector('#km-feed-now');
        if (feedBtn) feedBtn.onclick = () => { doFeed(meal); };
        try { const A = window.AudioKit; if (A && A.fanfare) A.fanfare(); } catch (e) {}
        busy = false;
      }, 1500);
    }

    function doFeed(meal) {
      if (busy) return;
      busy = true;
      clearTimers();
      try { if (window.Game && window.Game.hideTip) window.Game.hideTip(); } catch (e) {}
      pop.close(true);
      setTimeout(() => {
        try {
          if (typeof opts.onFeedNow === 'function') {
            opts.onFeedNow(meal);
          } else if (window.Feed && typeof window.Feed.start === 'function') {
            window.Feed.start({ animal: opts.animal });
          }
        } catch (e) { console.warn('[kitchen] feed failed', e); }
      }, 60);
    }

    // 綁定
    grid.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.km-ing');
      if (!b) return;
      addIng(Number(b.getAttribute('data-ing')));
    });
    slots.forEach((s, i) => {
      s.addEventListener('click', () => removeSlot(i));
      s.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); removeSlot(i); } });
    });
    blendBtn.addEventListener('click', blend);
    const again = root.querySelector('#km-again');
    if (again) again.addEventListener('click', () => { tapSound(); reset(); });
    // 撳任何 [data-close]（包括 Core.popup 自帶嘅關閉）之前先清 timer
    root.addEventListener('click', (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('[data-close]')) { clearTimers(); busy = true; }
    }, true);

    // 清理：關閉時清走所有 timer
    const origClose = pop.close;
    pop.close = function (result) {
      clearTimers();
      busy = true;
      try { origClose(result); } catch (e) {}
    };

    paintSlots();
    return pop;
  }

  window.KitchenModal = { open };
})();
