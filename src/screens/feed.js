/* =========================================================================
 *  src/screens/feed.js — 餵食四階段流程（《Lucian 的魔法世界》v4.0）
 *    Stage 1 餵食（3 啖：拖去動物或輕撳一下）
 *    Stage 2 摸肚仔（打飽嗝 + 親密度結算）
 *    Stage 3 可選拍手慶祝（先問小朋友，絕唔會自動開始）
 *    Stage 4 獎勵卡（名字／稀有度／親密度／語言／冷知識）
 *
 *  · 生物場景背景全程保留（絕唔會被灰／棕色蓋過）
 *  · 只用 src/styles/app.css 既有 class，唔會注入任何式樣標籤
 *  · mount() 回傳 cleanup()，清走所有 timer、window listener 同拖曳殘留
 * ========================================================================= */
import * as Data from '../core/data.js';
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';

const C = window.Core;
const S = () => Store.getState().settings || {};

const BITE_GOAL = 3;
const BEATS = 8;
const BEAT_MS = 950;
const COUNT_STEP_MS = 850;
const PET_PER_RUB = 7;       // 捽一下加幾多 %
const PET_PER_TAP = 34;      // 撳一次「摸摸肚仔」加幾多 %
const PET_PER_TAP_ANIMAL = 12; // 輕撳一下動物加幾多 %
const RUB_THROTTLE = 110;    // 捽動作節流（毫秒）
const DRAG_THRESHOLD = 12;   // 超過 12px 先當「拖」

const esc = (s) => C.escapeHtml(s == null ? '' : String(s));
const zh = (s) => C.zh(s == null ? '' : String(s));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];

const localized = (item) => {
  if (!item) return '';
  const s = S();
  if (s.textLang === 'en') return item.en || item.zh || '';
  if (s.speakLang === 'yue') return item.yue || item.zh || item.en || '';
  return item.zh || item.yue || item.en || '';
};

const rarityInfo = (animal) => {
  const r = typeof Data.getRarity === 'function' ? Data.getRarity(animal.rarity) : null;
  const stars = clamp(Number(r && r.stars) || Number(animal.rarity) || 1, 1, 4);
  return { stars, zh: (r && r.zh) || '' };
};

const animalName = (animal) => Data.animalDisplayName(animal);

function burstConfetti(x, y, count = 16) {
  try { Router.confetti(x, y, count); } catch (e) { /* no-op */ }
}

function safeCloseModal() {
  try { Router.closeModal(); } catch (e) { /* no-op */ }
}

function speakerLangFor(lang) {
  return lang === 'en' ? 'en-US' : lang === 'man' ? 'zh-CN' : 'zh-HK';
}

function sayTts(text, lang) {
  if (!text) return;
  try {
    if (window.AudioKit && typeof window.AudioKit.say === 'function') {
      window.AudioKit.say(text, { lang: speakerLangFor(lang) });
    }
  } catch (e) { /* no-op */ }
}

/* ====================================================================== */
export function mount(el, params = {}) {
  const animals = Data.getAnimals();
  const animal = Data.getAnimal(params.animalId) || animals[0] || null;
  if (!animal) {
    el.innerHTML = `
      <div class="topbar">
        <div class="topbar-left">
          <button type="button" class="icon-circle-btn" id="feed-back" aria-label="${esc(Data.ui('返回', '返回', 'Back'))}">‹</button>
        </div>
        <div class="topbar-center"><span class="pill-title">${esc(Data.ui('餵動物', '餵動物', 'Feed Animal'))}</span></div>
        <div class="topbar-right"></div>
      </div>
      <div class="feed-body">
        <div class="reveal-card"><p class="reveal-name">${esc(Data.ui('搵唔到動物呀～', '找不到小動物喔～', 'Animal not found~'))}</p></div>
      </div>`;
    const back = el.querySelector('#feed-back');
    const goBack = () => Router.go('explore', { locId: params.locId || 'beach' });
    if (back) back.addEventListener('click', goBack);
    return () => { if (back) back.removeEventListener('click', goBack); };
  }

  const locId = params.locId || animal.loc;
  const diet = Data.getDiet(animal.id) || { fav: null, ok: [], dislike: null, acc: 'bow', stunt: 'spin' };
  const maybeNew = !(Store.getState().progress.collected || {})[animal.id];

  /* ---------- 背景：全螢幕 3D 生態場景（所有階段都保留） ---------- */
  el.style.backgroundImage = `url("${Data.sceneUrl(locId)}")`;
  el.style.backgroundColor = '#7cc987';
  el.style.backgroundSize = 'cover';
  el.style.backgroundPosition = 'center';
  el.style.backgroundRepeat = 'no-repeat';

  /* ---------- 頂欄 ---------- */
  el.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-circle-btn" id="feed-back" aria-label="${esc(Data.ui('返回', '返回', 'Back'))}">‹</button>
      </div>
      <div class="topbar-center">
        <span class="pill-title">${esc(Data.ui(`餵 ${animalName(animal)}`, `餵 ${animalName(animal)}`, `Feed ${animalName(animal)}`))}</span>
      </div>
      <div class="topbar-right">
        <span class="stat-pill apple" id="feed-fruits">🍎 ${num(Store.getState().progress.fruits, 0)}</span>
        <span class="stat-pill gold" id="feed-coins">🪙 ${num(Store.getState().progress.coins, 0)}</span>
      </div>
    </header>
    <div class="feed-body" id="feed-body"></div>`;

  const bodyEl = el.querySelector('#feed-body');
  const backBtn = el.querySelector('#feed-back');
  const fruitsEl = el.querySelector('#feed-fruits');
  const coinsEl = el.querySelector('#feed-coins');

  /* ---------- 執行期狀態 ---------- */
  const st = {
    stage: 'boot',        // boot | feed | pet | choice | clap | reveal
    bites: 0,
    bondXp: 0,
    busy: false,          // 動畫／轉場中，唔接受新輸入
    finished: false,      // 摸肚仔已 100%
    petals: 0,            // 摸肚仔進度（0..100）
    lastRubAt: 0,
    rubDown: false,
    rubPid: null,
    choiceSettled: false,
    resultToast: '',
    committed: null,
    factIdx: 0,
    drag: null,
    lastTapAt: 0,
    timers: new Set(),
    intervals: new Set(),
    done: false,
  };

  /* ---------- 小工具 ---------- */
  const bodyRef = () => el.querySelector('#feed-body') || bodyEl;

  function later(fn, ms) {
    const t = setTimeout(() => {
      st.timers.delete(t);
      if (st.done) return;
      try { fn(); } catch (e) { console.warn('[feed]', e); }
    }, ms);
    st.timers.add(t);
    return t;
  }

  function every(fn, ms) {
    const t = setInterval(() => {
      if (st.done) return;
      try { fn(); } catch (e) { console.warn('[feed]', e); }
    }, ms);
    st.intervals.add(t);
    return t;
  }

  function clearTimers() {
    st.timers.forEach((t) => clearTimeout(t));
    st.timers.clear();
    st.intervals.forEach((t) => clearInterval(t));
    st.intervals.clear();
  }

  function refreshStats() {
    const p = Store.getState().progress || {};
    if (fruitsEl) fruitsEl.textContent = `🍎 ${num(p.fruits, 0)}`;
    if (coinsEl) coinsEl.textContent = `🪙 ${num(p.coins, 0)}`;
  }

  function stopAudio() {
    try { window.AudioKit?.stop?.(); } catch (e) { /* no-op */ }
  }

  function setBubble(emoji) {
    const wrap = el.querySelector('.feed-animal-wrap');
    if (!wrap) return;
    let b = wrap.querySelector('.feed-react-bubble');
    if (!b) {
      b = document.createElement('span');
      b.className = 'feed-react-bubble';
      b.setAttribute('aria-hidden', 'true');
      wrap.appendChild(b);
    }
    b.textContent = emoji || '';
    b.style.top = '-12px';
    b.style.right = '-12px';
    b.style.left = 'auto';
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
  }

  function clearBubble() {
    const b = el.querySelector('.feed-react-bubble');
    if (b) b.remove();
  }

  function playAnim(img, cls, ms) {
    if (!img) return;
    img.classList.remove(cls);
    void img.offsetWidth;
    img.classList.add(cls);
    later(() => { if (img) img.classList.remove(cls); }, ms + 60);
  }

  function animalWrap() { return el.querySelector('.feed-animal-wrap'); }
  function animalImg() { return el.querySelector('.feed-animal-img'); }

  function renderAnimalStage() {
    return `
      <div class="feed-animal-wrap" id="feed-animal-wrap">
        <span class="ground-shadow" aria-hidden="true"></span>
        <img class="feed-animal-img living-breath" id="feed-animal-img"
             src="${esc(Data.animalCutoutUrl(animal.id))}"
             alt="${esc(animalName(animal))}" draggable="false" />
      </div>`;
  }

  /* ======================================================================
   *  STAGE 1 — 餵食
   * ====================================================================== */
  function renderFeedStage() {
    st.stage = 'feed';
    st.busy = false;
    const fav = diet.fav;
    later(() => { try { Data.speakAnimal(animal.id); } catch (e) { /* no-op */ } }, 280);
    bodyRef().innerHTML = `
      <div class="feed-thought">
        <span>${esc(Data.ui('想食：', '想吃：', 'Wants: '))}</span>
        ${fav && fav.img
          ? `<img src="${esc(Data.foodUrl(fav.id))}" alt="${esc(localized(fav))}" draggable="false" />`
          : `<span aria-hidden="true">${esc((fav && fav.emoji) || '🍎')}</span>`}
        <span>${esc(localized(fav))}</span>
        <span aria-hidden="true">💖</span>
      </div>
      <div class="feed-stage" id="feed-stage">
        ${renderAnimalStage()}
        <div class="bite-hearts" id="bite-hearts">
          ${Array.from({ length: BITE_GOAL }, () => '<span>🤍</span>').join('')}
        </div>
        <div class="hint-pill" id="feed-hint">${esc(Data.ui('拖去佢嘴邊，或者輕輕撳一下！', '拖到牠嘴邊，或者輕輕點一下！', 'Drag to feed, or tap the food!'))}</div>
      </div>
      <div class="feed-tray" id="feed-tray"></div>`;
    renderHearts();
    renderTray();
    bindPetSurface();
  }

  function renderHearts() {
    const box = el.querySelector('#bite-hearts');
    if (!box) return;
    box.querySelectorAll('span').forEach((s, i) => { s.textContent = i < st.bites ? '❤️' : '🤍'; });
  }

  function setHint(text) {
    const h = el.querySelector('#feed-hint');
    if (h) h.textContent = zh(text);
  }

  function renderTray() {
    const tray = el.querySelector('#feed-tray');
    if (!tray) return;
    const built = Data.buildFeedTray(animal.id) || { items: [] };
    const list = (built.items || []).map((it) => (it ? { ...it } : it)).filter(Boolean);
    // 餐盤入面唔應該有彩虹餐（彩虹餐係額外第 4 格）
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].kind === 'rainbow' || list[i].id === 'rainbow') list.splice(i, 1);
    }
    const meals = num(Store.getState().progress.rainbowMeals, 0);
    if (meals > 0) {
      list.push({ id: 'rainbow', emoji: '🌈', zh: '彩虹大餐', en: 'Rainbow Feast', kind: 'rainbow', noImg: true });
    }
    tray.innerHTML = list.map((food) => {
      const useImg = food.kind !== 'rainbow' && !food.noImg && !!food.img;
      const art = useImg
        ? `<img src="${esc(Data.foodUrl(food.id))}" alt="${esc(localized(food))}" draggable="false" />`
        : `<span aria-hidden="true" style="font-size:44px;line-height:1">${esc(food.emoji || (food.kind === 'rainbow' ? '🌈' : '🍎'))}</span>`;
      return `
        <button type="button" class="food-btn${food.kind === 'rainbow' ? ' rainbow' : ''}"
                data-kind="${esc(food.kind || '')}" data-food-id="${esc(food.id || '')}"
                aria-label="${esc(localized(food))}">
          ${art}
          <span class="fb-name">${esc(localized(food))}</span>
        </button>`;
    }).join('');
    tray.querySelectorAll('.food-btn').forEach((btn, i) => {
      const food = list[i];
      if (!food) return;
      btn.addEventListener('pointerdown', (e) => onFoodDown(e, btn, food));
    });
  }

  /* ---------- 拖曳 + 輕撳（兩個都要得） ---------- */
  function onFoodDown(e, btn, food) {
    if (st.stage !== 'feed' || st.busy || st.done) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (st.drag) return;
    e.preventDefault();
    st.drag = {
      food, btn, pid: e.pointerId,
      sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
      moved: false, ghost: null,
    };
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* no-op */ }
    window.addEventListener('pointermove', onDragMove, { passive: false });
    window.addEventListener('pointerup', onDragUp);
    window.addEventListener('pointercancel', onDragCancel);
  }

  function onDragMove(e) {
    const d = st.drag;
    if (!d || e.pointerId !== d.pid) return;
    if (st.stage !== 'feed' || st.busy) { cancelDrag(); return; }
    const moved = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
    if (!d.moved && moved > DRAG_THRESHOLD) {
      d.moved = true;
      d.btn.classList.add('lifted');
      d.btn.style.opacity = '0.4';
      d.ghost = makeGhost(d.food);
      try { d.btn.releasePointerCapture(e.pointerId); } catch (err) { /* no-op */ }
    }
    d.x = e.clientX;
    d.y = e.clientY;
    if (d.moved) {
      if (d.ghost) {
        d.ghost.style.left = `${e.clientX}px`;
        d.ghost.style.top = `${e.clientY}px`;
      }
      leanAnimal(e.clientX, e.clientY);
    }
  }

  function onDragUp(e) {
    const d = st.drag;
    if (!d || e.pointerId !== d.pid) return;
    const dragged = d.moved;
    const x = d.x;
    const y = d.y;
    const food = d.food;
    const btn = d.btn;
    cancelDrag();
    if (st.stage !== 'feed' || st.busy) return;
    if (!dragged) {
      // 輕撳一下：直接餵，小朋友最容易上手
      feed(food);
      return;
    }
    const wrap = animalWrap();
    const near = wrap ? (() => {
      const r = wrap.getBoundingClientRect();
      const pad = 46;
      return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    })() : false;
    if (near) {
      feed(food);
    } else {
      // 放唔啱位：保留食物，溫柔提示
      setHint(Data.ui('拖去佢身邊，或者輕輕撳一下～', '拖到牠身邊，或者輕輕點一下～', 'Drag closer or tap the food!'));
      if (btn) {
        btn.classList.add('wobble');
        later(() => btn.classList.remove('wobble'), 460);
      }
    }
  }

  function onDragCancel(e) {
    if (!st.drag || (e && e.pointerId !== st.drag.pid)) return;
    cancelDrag();
  }

  function cancelDrag() {
    const d = st.drag;
    st.drag = null;
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragUp);
    window.removeEventListener('pointercancel', onDragCancel);
    if (d) {
      if (d.ghost) { d.ghost.remove(); d.ghost = null; }
      if (d.btn) {
        d.btn.classList.remove('lifted');
        d.btn.style.removeProperty('opacity');
      }
    }
    leanAnimal(null, null);
  }

  function makeGhost(food) {
    const node = document.createElement('div');
    node.className = 'drag-ghost';
    if (food.kind === 'rainbow' || food.noImg || !food.img) {
      node.textContent = food.emoji || '🌈';
      node.style.display = 'flex';
      node.style.alignItems = 'center';
      node.style.justifyContent = 'center';
      node.style.fontSize = '52px';
    } else {
      const img = document.createElement('img');
      img.src = Data.foodUrl(food.id);
      img.alt = '';
      img.draggable = false;
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'contain';
      node.appendChild(img);
    }
    node.style.left = '-999px';
    node.style.top = '-999px';
    el.appendChild(node);
    return node;
  }

  /* 拖住嘢食嘅時候，動物微微傾向手指方向 */
  function leanAnimal(px, py) {
    const img = animalImg();
    const wrap = animalWrap();
    if (!img || !wrap) return;
    if (px == null) {
      img.style.transform = '';
      return;
    }
    const r = wrap.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const ang = clamp((px - cx) / Math.max(1, window.innerWidth / 2), -1, 1);
    img.style.transform = `rotate(${(ang * 9).toFixed(1)}deg) translateX(${(ang * 8).toFixed(1)}px)`;
  }

  /* ---------- 餵食結果（零紅叉、零懲罰） ---------- */
  function feed(food) {
    if (st.stage !== 'feed' || st.busy || st.done) return;
    const wrap = animalWrap();
    const img = animalImg();
    const rect = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const kind = food.kind || 'ok';

    if (kind === 'bad') {
      // 趣味唔啱食：零懲罰，俾小朋友再揀
      Data.sfx('sneeze');
      if (img) playAnim(img, 'funny', 620);
      setBubble(pickOne(['😝', '🤧']));
      Router.toast(Data.ui(`${animalName(animal)}：阿啾！我唔食${localized(food)}㗎～哈哈！`, `${animalName(animal)}：阿嚏！我不吃${localized(food)}呀～哈哈！`, `${animalName(animal)}: Achoo! No ${localized(food)} for me~ haha!`));
      setHint(Data.ui('試下佢至愛嗰樣啦！', '試試牠最愛的那樣吧！', 'Try its favorite food!'));
      later(() => { if (st.stage === 'feed' && !st.busy) clearBubble(); }, 1500);
      return;
    }

    if (kind === 'rainbow') {
      if (!Store.useRainbowMeal()) {
        Router.toast(Data.ui('彩虹大餐食晒啦～', '彩虹大餐吃光啦～', 'No more Rainbow Meals~'));
        renderTray();
        return;
      }
      st.busy = true;
      st.bites = BITE_GOAL;
      st.bondXp += 4;
      renderHearts();
      refreshStats();
      Data.sfx('firework');
      if (img) playAnim(img, 'happy', 660);
      setBubble('😍');
      burstConfetti(cx, cy - rect.height * 0.2, 26);
      later(() => burstConfetti(cx - 64, cy - rect.height * 0.35, 16), 180);
      later(() => burstConfetti(cx + 64, cy - rect.height * 0.35, 16), 340);
      setHint(Data.ui('超級彩虹大餐！食飽晒啦！', '超級彩虹大餐！吃飽飽啦！', 'Super Rainbow Meal! Yummy!'));
      later(() => goPet(), 900);
      return;
    }

    const fav = kind === 'fav';
    st.busy = true;
    st.bites = clamp(st.bites + 1, 0, BITE_GOAL);
    st.bondXp += fav ? 2 : 1;
    renderHearts();

    if (fav) {
      Data.sfx('star');
      if (img) playAnim(img, 'happy', 660);
      setBubble('💖');
      burstConfetti(cx, cy - rect.height * 0.25, 22);
      setHint(Data.ui('佢好鍾意呀！', '牠好喜歡呀！', 'It loves this!'));
    } else {
      Data.sfx('crunch');
      if (img) playAnim(img, 'happy', 660);
      setBubble('😋');
      setHint(Data.ui('佢食得好開心！', '牠吃得好開心！', 'Yum! So tasty!'));
    }

    // 講出食物名（預錄三語 MP3）
    try { Data.speakFood(food); } catch (e) {}

    if (st.bites >= BITE_GOAL) {
      // 等 happy 彈完（660ms）先轉 Stage 2
      later(() => goPet(), 900);
    } else {
      later(() => {
        if (st.stage !== 'feed') return;
        clearBubble();
        renderHearts();
        st.busy = false;
        renderTray();
      }, 700);
    }
  }

  /* ======================================================================
   *  STAGE 2 — 摸肚仔打飽嗝
   * ====================================================================== */
  function goPet() {
    if (st.stage !== 'feed') return;
    st.stage = 'pet';
    st.busy = false;
    st.finished = false;
    st.petals = 0;
    clearBubble();
    stopAudio();
    Data.sfx('burp');
    setBubble('😊');
    setHint(Data.ui('捽下佢個肚仔，摸下佢啦～', '揉揉牠的小肚子，摸摸牠吧～', 'Rub or pat its tummy~'));
    const wrap = animalWrap();
    if (wrap) wrap.classList.remove('busy');

    const tray = el.querySelector('#feed-tray');
    const hint = el.querySelector('#feed-hint');
    if (tray) tray.remove();
    if (hint) hint.remove();

    const panel = document.createElement('div');
    panel.className = 'pet-panel';
    panel.innerHTML = `
      <div class="pet-title" style="font-size:17px;font-weight:900;line-height:1.35">${esc(Data.ui('飽飽啦！捽下佢個肚仔摸摸佢～', '吃飽啦！摸摸牠的小肚子～', 'All full! Pat its tummy~'))}</div>
      <div class="meter-bar"><div class="meter-fill" id="pet-fill" style="width:0%"></div></div>
      <div class="choice-row">
        <button type="button" class="candy-btn pink" id="btn-pet">${esc(Data.ui('摸摸肚仔 🤚', '摸摸小肚子 🤚', 'Pat Tummy 🤚'))}</button>
      </div>`;
    const body = bodyRef();
    if (body) body.appendChild(panel);

    const petBtn = panel.querySelector('#btn-pet');
    if (petBtn) {
      petBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        petTick(PET_PER_TAP, false);
      });
    }
    setPetFill(0);
  }

  function setPetFill(v) {
    const fill = el.querySelector('#pet-fill');
    if (fill) fill.style.width = `${clamp(Math.round(v), 0, 100)}%`;
  }

  function petTick(amount, fromRub) {
    if (st.stage !== 'pet' || st.done || st.finished) return;
    const now = Date.now();
    if (fromRub) {
      if (now - st.lastRubAt < RUB_THROTTLE) return;
      st.lastRubAt = now;
    }
    st.petals = clamp(st.petals + amount, 0, 100);
    setPetFill(st.petals);
    const img = animalImg();
    if (img) playAnim(img, 'happy', 480);
    setBubble(pickOne(['💕', '💖', '😊']));
    spawnHearts();
    if (fromRub) Data.sfx('pop');
    if (st.petals >= 100) finishPet();
  }

  /* 愛心粒子：直接放喺 .feed-stage 入面，唔會撞到 .ground-shadow */
  function spawnHearts() {
    const stage = el.querySelector('#feed-stage');
    if (!stage) return;
    for (let i = 0; i < 3; i++) {
      const h = document.createElement('span');
      h.textContent = i === 0 ? '💕' : (i === 1 ? '💖' : '✨');
      h.setAttribute('aria-hidden', 'true');
      h.style.position = 'absolute';
      h.style.pointerEvents = 'none';
      h.style.zIndex = '7';
      h.style.left = `${randInt(26, 74)}%`;
      h.style.top = `${randInt(28, 62)}%`;
      h.style.fontSize = `${randInt(20, 30)}px`;
      h.style.transition = 'transform 0.95s ease-out, opacity 0.95s ease-out';
      h.style.transform = 'translate(0, 0) scale(0.6)';
      h.style.opacity = '0';
      h.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))';
      stage.appendChild(h);
      requestAnimationFrame(() => {
        h.style.opacity = '1';
        h.style.transform = `translate(${randInt(-28, 28)}px, ${randInt(-100, -44)}px) scale(1.1)`;
      });
      later(() => {
        h.style.opacity = '0';
        later(() => h.remove(), 460);
      }, 640);
    }
  }

  function bindPetSurface() {
    if (st.petBound || st.done) return;
    st.petBound = true;
    window.addEventListener('pointerdown', onPetDown, { passive: false });
    window.addEventListener('pointermove', onPetMove, { passive: true });
    window.addEventListener('pointerup', onPetUp, { passive: true });
    window.addEventListener('pointercancel', onPetUp, { passive: true });
  }

  function overAnimal(x, y) {
    const wrap = animalWrap();
    if (!wrap) return false;
    const r = wrap.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return Math.hypot(x - cx, y - cy) <= Math.max(r.width, r.height) * 0.58;
  }

  function onPetDown(e) {
    if (st.stage !== 'pet' || st.finished || st.done) return;
    if (!overAnimal(e.clientX, e.clientY)) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    st.rubDown = true;
    st.rubPid = e.pointerId;
  }

  function onPetMove(e) {
    if (st.stage !== 'pet' || !st.rubDown || e.pointerId !== st.rubPid) return;
    if (!overAnimal(e.clientX, e.clientY)) return;
    petTick(PET_PER_RUB, true);
  }

  function onPetUp(e) {
    if (!st.rubDown || e.pointerId !== st.rubPid) return;
    const cancelled = e.type === 'pointercancel';
    st.rubDown = false;
    st.rubPid = null;
    if (st.stage !== 'pet' || st.finished) return;
    if (cancelled) return;
    if (overAnimal(e.clientX, e.clientY)) {
      // 輕撳一下動物都當一次摸肚仔（防止只點唔拖嘅小朋友卡住）
      petTick(PET_PER_TAP_ANIMAL, false);
    }
  }

  function finishPet() {
    if (st.finished || st.done) return;
    st.finished = true;
    st.rubDown = false;
    stopAudio();
    Data.sfx('correct');
    const wrap = animalWrap();
    const r = wrap ? wrap.getBoundingClientRect() : null;
    if (r) burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 26);
    setBubble('🥰');

    // 結算：3 星 + 親密度（至愛 +2／普通 +1／彩虹 +4）+ 金幣
    let res = null;
    try {
      res = Store.recordCollect(animal.id, { stars: 3, bondXp: Math.max(2, st.bondXp) });
    } catch (e) { console.warn('[feed] commit', e); }
    st.committed = res || {
      isNew: maybeNew, lvBefore: 1, lvAfter: 1, leveledUp: false,
      bond: { lv: 1, title: '新朋友', pct: 0 },
    };
    try {
      const coins = num(Store.getState().progress.coins, 0);
      if (coins < 10) Store.addCoins(10 - coins);
    } catch (e) { /* no-op */ }
    refreshStats();

    if (res && res.leveledUp) {
      Router.toast(Data.ui(`親密度升到 Lv.${res.lvAfter} ${Data.bondTitle(res.lvAfter)}！`, `親密度升到 Lv.${res.lvAfter} ${Data.bondTitle(res.lvAfter)}！`, `Friendship up! Lv.${res.lvAfter} ${Data.bondTitle(res.lvAfter)}!`), 2600);
      Data.sfx('levelUp');
    }

    const panel = el.querySelector('.pet-panel');
    if (panel) {
      panel.innerHTML = `<div class="pet-title" style="font-size:17px;font-weight:900">${esc(Data.ui('食飽飽啦！好開心呀～', '吃飽飽啦！好開心呀～', 'Full and happy!'))}</div>
        <div class="meter-bar"><div class="meter-fill" style="width:100%"></div></div>`;
    }

    // 自動接落去：開咗慶祝舞 → Stage 3；熄咗 → 直接 Stage 4（絕唔會卡住）
    later(() => {
      if (S().celebrationDance === false) goReveal();
      else goChoice();
    }, 700);
  }

  /* ======================================================================
   *  STAGE 3 — 可選拍手慶祝（先問小朋友，絕唔自動開始）
   * ====================================================================== */
  function goChoice() {
    if (st.stage === 'reveal' || st.done) return;
    st.stage = 'choice';
    st.busy = false;
    st.choiceSettled = false;
    clearBubble();
    const c = st.committed || { lvAfter: 1, bond: { title: '新朋友' } };
    const oldPanel = el.querySelector('.pet-panel');
    if (oldPanel) oldPanel.remove();
    const wrap = animalWrap();
    if (wrap) wrap.classList.add('busy');
    const img = animalImg();
    if (img) {
      img.classList.remove('happy', 'funny');
      img.style.transform = '';
    }
    setHint('');

    const panel = document.createElement('div');
    panel.className = 'clap-choice-panel';
    panel.innerHTML = `
      <div class="pet-title" style="font-size:19px;font-weight:900">${esc(Data.ui(`${animalName(animal)}好開心呀！`, `${animalName(animal)}好開心呀！`, `${animalName(animal)} is so happy!`))}</div>
      <div class="hint-pill">${esc(`Lv.${c.lvAfter || 1} ${Data.bondTitle(c.lvAfter || 1)}`)}</div>
      <div class="choice-row">
        <button type="button" class="candy-btn primary" id="btn-go-clap">👏 ${esc(Data.ui('一齊拍手慶祝！（+15 金幣）', '一起拍手慶祝！（+15 金幣）', 'Clap & Dance! (+15 Coins)'))}</button>
        <button type="button" class="candy-btn mint" id="btn-skip-clap">🎉 ${esc(Data.ui('直接收落圖鑑', '直接收進圖鑑', 'Skip to Album'))}</button>
      </div>`;
    const body = bodyRef();
    if (body) body.appendChild(panel);

    const goBtn = panel.querySelector('#btn-go-clap');
    const skipBtn = panel.querySelector('#btn-skip-clap');
    if (goBtn) goBtn.addEventListener('click', () => {
      if (st.choiceSettled || st.stage !== 'choice') return;
      st.choiceSettled = true;
      Data.sfx('pop');
      goClap();
    });
    if (skipBtn) skipBtn.addEventListener('click', () => {
      if (st.choiceSettled || st.stage !== 'choice') return;
      st.choiceSettled = true;
      Data.sfx('pop');
      goReveal();
    });
  }

  function goClap() {
    if (st.stage === 'reveal' || st.done) return;
    st.stage = 'clap';
    st.resultToast = '';
    clearBubble();
    const oldPanel = el.querySelector('.clap-choice-panel');
    if (oldPanel) oldPanel.remove();
    const img = animalImg();
    if (img) {
      img.classList.remove('happy', 'funny');
      img.style.transform = '';
      img.classList.add('dance');
    }
    setHint('');

    const panel = document.createElement('div');
    panel.className = 'clap-panel';
    panel.innerHTML = `
      <div class="pet-title" id="clap-title" style="font-size:18px;font-weight:900">${esc(Data.ui('準備好未？', '準備好了嗎？', 'Ready!'))}</div>
      <div class="clap-countdown" id="clap-countdown">3</div>
      <div class="clap-dots" id="clap-dots">${Array.from({ length: BEATS }, () => '<span class="clap-dot"></span>').join('')}</div>
      <button type="button" class="clap-big-btn" id="clap-big-btn" disabled>👏<span>${esc(Data.ui('拍！', '拍！', 'Clap!'))}</span></button>`;
    const body = bodyRef();
    if (body) body.appendChild(panel);

    const bigBtn = panel.querySelector('#clap-big-btn');
    if (bigBtn) {
      // 只綁喺大掣，並且 stopPropagation：每一下只計一次
      bigBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        onClapTap(e);
      });
    }

    // 溫柔倒數 3 → 2 → 1 → 拍手！
    let n = 3;
    const tick = () => {
      if (st.stage !== 'clap' || st.done) return;
      const cd = el.querySelector('#clap-countdown');
      if (n >= 1) {
        if (cd) {
          cd.textContent = String(n);
          cd.style.animation = 'none';
          void cd.offsetWidth;
          cd.style.animation = '';
        }
        Data.sfx('countIn', n);
        n--;
        later(tick, COUNT_STEP_MS);
      } else {
        if (cd) cd.textContent = Data.ui('拍手！', '拍手！', 'Clap!');
        Data.sfx('countIn', 0);
        later(startBeats, 320);
      }
    };
    tick();
  }

  function startBeats() {
    if (st.stage !== 'clap' || st.done) return;
    const title = el.querySelector('#clap-title');
    const bigBtn = el.querySelector('#clap-big-btn');
    const cd = el.querySelector('#clap-countdown');
    if (cd) cd.remove();
    if (title) title.textContent = Data.ui('跟住拍子一齊拍手！', '跟著節拍一起拍手！', 'Clap to the beat!');
    if (bigBtn) bigBtn.disabled = false;

    let idx = 0;
    const dots = () => Array.from(el.querySelectorAll('#clap-dots .clap-dot'));

    const beat = () => {
      if (st.stage !== 'clap' || st.done) return;
      if (idx >= BEATS) { finishClap(); return; }
      const myIndex = idx;
      const dotsNow = dots();
      dotsNow.forEach((d, i) => d.classList.toggle('now', i === myIndex));
      // 單一乾淨拍子聲（880 / 660 交替），唔會同第二個合成器撞
      Data.sfx('beat', myIndex % 2 === 0 ? 880 : 660);
      if (bigBtn) {
        bigBtn.classList.remove('beat-pulse');
        void bigBtn.offsetWidth;
        bigBtn.classList.add('beat-pulse');
      }
      idx++;
      later(() => {
        if (st.stage !== 'clap') return;
        if (bigBtn) bigBtn.classList.remove('beat-pulse');
        const d = dots()[myIndex];
        if (d) {
          d.classList.remove('now');
          if (!d.classList.contains('hit')) d.classList.add('miss');
        }
      }, BEAT_MS - 70);
      later(beat, BEAT_MS);
    };
    beat();
  }

  function onClapTap(e) {
    if (st.stage !== 'clap' || st.done) return;
    const now = Date.now();
    if (now - st.lastTapAt < 120) return;
    st.lastTapAt = now;
    Data.sfx('pop');
    const btn = el.querySelector('#clap-big-btn');
    if (btn) {
      const r = btn.getBoundingClientRect();
      burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 5);
    }
    const dotsNow = Array.from(el.querySelectorAll('#clap-dots .clap-dot'));
    const active = dotsNow.findIndex((d) => d.classList.contains('now') && !d.classList.contains('hit'));
    const target = active >= 0 ? dotsNow[active] : dotsNow.find((d) => !d.classList.contains('hit') && !d.classList.contains('miss'));
    if (target) {
      target.classList.remove('miss');
      target.classList.add('hit');
    }
  }

  function clapHits() {
    return el.querySelectorAll('#clap-dots .clap-dot.hit').length;
  }

  function finishClap() {
    if (st.stage !== 'clap' || st.resultToast) return;
    const hits = clapHits();
    const img = animalImg();
    if (img) img.classList.remove('dance');
    const bigBtn = el.querySelector('#clap-big-btn');
    if (bigBtn) bigBtn.disabled = true;
    const title = el.querySelector('#clap-title');
    const panel = el.querySelector('.clap-panel');
    const r = panel ? panel.getBoundingClientRect() : null;

    if (hits >= 3) {
      Data.sfx('firework');
      Store.addCoins(15);
      if (r) burstConfetti(r.left + r.width / 2, r.top + r.height / 2, 26);
      Router.toast(Data.ui('拍得好好！額外獎 +15 金幣 🎉', '拍得好棒！額外獎 +15 金幣 🎉', 'Great clapping! +15 Coins 🎉'), 2400);
      if (title) title.textContent = Data.ui('拍得好好！', '拍得好棒！', 'Great clapping!');
    } else {
      Data.sfx('correct');
      Store.addCoins(5);
      Router.toast(Data.ui('跳得好開心！+5 金幣', '跳得好開心！+5 金幣', 'Fun dance! +5 Coins'), 2000);
      if (title) title.textContent = Data.ui('跳得好開心！', '跳得好開心！', 'Fun dance!');
    }
    setBubble('🎉');
    refreshStats();
    st.resultToast = 'done';
    later(() => { if (st.stage === 'clap') goReveal(); }, 1000);
  }

  /* ======================================================================
   *  STAGE 4 — 獎勵卡
   * ====================================================================== */
  function goReveal() {
    if (st.stage === 'reveal' || st.done) return;
    st.stage = 'reveal';
    st.resultToast = 'done';
    clearBubble();
    const img = animalImg();
    if (img) img.classList.remove('happy', 'funny', 'dance');
    const body = bodyRef();
    if (body) body.innerHTML = `<div class="reveal-card" id="reveal-card"></div>`;
    renderReveal();
    Data.sfx('fanfare');
    later(() => { try { Data.speakAnimal(animal.id); } catch (e) { /* no-op */ } }, 420);
  }

  function renderReveal() {
    const card = el.querySelector('#reveal-card');
    if (!card) return;
    const c = st.committed || { isNew: false, lvAfter: 1, bond: { lv: 1, title: '新朋友' } };
    const rar = rarityInfo(animal);
    const facts = Data.getAnimalFacts(animal);
    if (st.factIdx >= facts.length) st.factIdx = 0;
    const fact = facts[st.factIdx] || '';
    const activeLang = Data.lang();
    const py = Data.animalPinyin(animal);
    card.innerHTML = `
      <div class="reveal-hero">
        <img src="${esc(Data.animalHeroUrl(animal.id))}" alt="${esc(animalName(animal))}" draggable="false" />
      </div>
      <div class="reveal-langs">
        <span class="stat-pill">${'★'.repeat(rar.stars)} ${esc(Data.rarityLabel(animal.rarity))}</span>
        <span class="stat-pill">${esc(`Lv.${c.lvAfter || 1} ${Data.bondTitle(c.lvAfter || 1)}`)}</span>
        ${c.isNew ? `<span class="stat-pill gold">${esc(Data.ui('NEW!', 'NEW!', 'New Friend!'))}</span>` : ''}
      </div>
      <h2 class="reveal-name">${esc(animalName(animal))}</h2>
      ${py ? `<p class="reveal-py">${esc(py)}</p>` : ''}
      <p class="reveal-en">${esc(Data.isEn() ? C.zh(animal.yue || animal.zh || '') : (animal.en || ''))}</p>
      <div class="reveal-langs">
        <button type="button" class="candy-btn purple${activeLang === 'yue' ? ' on' : ''}" data-lang="yue">${esc(zh('粵語'))}</button>
        <button type="button" class="candy-btn sky${activeLang === 'man' ? ' on' : ''}" data-lang="man">${esc(zh('普通話'))}</button>
        <button type="button" class="candy-btn mint${activeLang === 'en' ? ' on' : ''}" data-lang="en">English</button>
      </div>
      <div class="reveal-fact">
        <div id="reveal-fact-text">${esc(zh(fact))}</div>
        <button type="button" class="candy-btn soft" id="btn-fact">🔊 ${esc(Data.ui('聽冷知識', '聽小知識', 'Hear Fun Fact'))}</button>
      </div>
      <div class="reveal-actions">
        <button type="button" class="candy-btn primary" id="btn-to-island">🏝️ ${esc(Data.ui('去動物島', '去動物島', 'Animal Island'))}</button>
        <button type="button" class="candy-btn mint" id="btn-to-explore">🔍 ${esc(Data.ui('繼續尋寶', '繼續尋寶', 'Back to Map'))}</button>
      </div>`;

    card.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.getAttribute('data-lang');
        Data.sfx('pop');
        try { Data.speakAnimal(animal.id, lang); } catch (e) { /* no-op */ }
        card.querySelectorAll('[data-lang]').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
      });
    });
    const factBtn = card.querySelector('#btn-fact');
    if (factBtn) {
      factBtn.addEventListener('click', () => {
        if (!facts.length) { Router.toast(Data.ui('呢隻動物仲未有冷知識～', '這隻動物還沒有小知識～', 'No fun fact yet~')); return; }
        st.factIdx = (st.factIdx + 1) % facts.length;
        const textEl = card.querySelector('#reveal-fact-text');
        if (textEl) textEl.textContent = zh(facts[st.factIdx]);
        Data.sfx('pop');
        try { Data.speakFact(animal.id, st.factIdx); } catch (e) { /* no-op */ }
      });
    }
    const islandBtn = card.querySelector('#btn-to-island');
    if (islandBtn) {
      islandBtn.addEventListener('click', () => { Data.sfx('tap'); Router.go('island'); });
    }
    const exploreBtn = card.querySelector('#btn-to-explore');
    if (exploreBtn) {
      exploreBtn.addEventListener('click', () => { Data.sfx('tap'); Router.go('explore', { locId }); });
    }
  }

  /* ======================================================================
   *  返回
   * ====================================================================== */
  function onBack() {
    Data.sfx('tap');
    cancelDrag();
    Router.go('explore', { locId });
  }

  /* ---------- 啟動 ---------- */
  renderFeedStage();
  if (backBtn) backBtn.addEventListener('click', onBack);

  /* ======================================================================
   *  cleanup：清 timer、window listeners、拖曳 ghost
   * ====================================================================== */
  function cleanup() {
    if (st.done) return;
    st.done = true;
    clearTimers();
    cancelDrag();
    st.petBound = false;
    window.removeEventListener('pointerdown', onPetDown);
    window.removeEventListener('pointermove', onPetMove);
    window.removeEventListener('pointerup', onPetUp);
    window.removeEventListener('pointercancel', onPetUp);
    if (backBtn) backBtn.removeEventListener('click', onBack);
    const ghost = el.querySelector('.drag-ghost');
    if (ghost) ghost.remove();
    const img = animalImg();
    if (img) img.classList.remove('happy', 'funny', 'dance');
    safeCloseModal();
  }

  return cleanup;
}
