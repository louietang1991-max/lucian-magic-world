/* =========================================================================
 *  src/screens/explore.js — 第 4 個畫面：生態探索 (.sc-explore = .screen.sc-explore)
 *
 *  10 大生態 → 6 種觸感玩法：
 *    dig        (beach / desert)        用手指撥開沙 → 揭開動物
 *    egg        (dino)                  輕敲恐龍蛋 3 下 → 孵出恐龍
 *    ice        (snow)                  敲碎冰塊 3 下 → 救出動物
 *    shake      (forest / grass / farm) 搖一搖草叢／草堆 2 下 → 彈出動物
 *    flashlight (underwater)            拖動小手電筒照住 → 照夠先揭開
 *    float      (sea / river)           戳破泡泡 → 動物浮上水面
 *
 *  設計原則：
 *   - 4 隻動物放喺 4 個「唔會重疊」嘅固定格，配合 ±3% 微抖動；
 *   - 唔會蓋住 topbar 或底部提示；
 *   - 上層遮擋（沙／冰／蛋／草叢／泡泡／手電筒）同動物用 z-index 分明，
 *     揭開後動物自動去到 z-index 25（高過 canvas），可以即時點擊餵食；
 *   - 所有 listener／timer／rAF 都喺 cleanup 一次過清走。
 * ========================================================================= */
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';
import * as Data from '../core/data.js';

/* ------------------------------------------------------------ 玩法設定 */
const MODE = {
  beach: 'dig',
  desert: 'dig',
  dino: 'egg',
  snow: 'ice',
  forest: 'shake',
  grass: 'shake',
  farm: 'shake',
  underwater: 'flashlight',
  sea: 'float',
  river: 'float',
};

const MODE_HINT = {
  dig: () => Data.ui('用手指撥開沙，見到動物就撳佢！', '用手指撥開沙子，看到小動物就點牠！', 'Wipe the sand to find animals!'),
  egg: () => Data.ui('輕輕敲恐龍蛋 3 下，孵出恐龍朋友！', '輕輕敲恐龍蛋 3 下，孵出恐龍朋友！', 'Tap the dino egg 3 times to hatch!'),
  ice: () => Data.ui('敲冰塊 3 下，救出冰入面嘅朋友！❄️', '敲冰塊 3 下，救出冰裡面的朋友！❄️', 'Tap the ice 3 times to break it! ❄️'),
  shake: () => Data.ui('搖一搖草叢／草堆，睇下邊個匿埋咗！', '搖一搖草叢／草堆，看看誰躲在裡面！', 'Shake the bush to see who hides inside!'),
  flashlight: () => Data.ui('拖動小手電筒照住海底，搵出海洋朋友！🔦', '拖動小手電筒照照海底，找出海洋朋友！🔦', 'Drag the flashlight to spot sea friends! 🔦'),
  float: () => Data.ui('戳破泡泡，叫動物朋友浮上嚟！🫧', '戳破泡泡，叫動物朋友浮上來！🫧', 'Pop bubbles to meet water friends! 🫧'),
};

const MODE_VOICE_KEY = {
  dig: 'dig-hint',
  egg: 'dig-hint',
  ice: 'dig-hint',
  shake: 'peek-grass',
  flashlight: 'peek-water',
  float: 'peek-water',
};

const VOICE_TEXT = {
  'dig-hint': () => Data.ui('用手指撥開沙，見到動物就撳佢！', '用手指撥開沙子，看到小動物就點牠！', 'Wipe the sand to find animals!'),
  'peek-grass': () => Data.ui('搖一搖草叢，睇下邊個匿埋咗！', '搖一搖草叢，看看誰躲在裡面！', 'Shake the bush to peek inside!'),
  'peek-water': () => Data.ui('拖動小手電筒，搵出海洋朋友！', '拖動小手電筒，找出海洋朋友！', 'Find the sea friends!'),
  'found-animal': () => Data.ui('搵到啦！撳佢餵嘢食！', '找到啦！點牠餵東西吃！', 'Found one! Tap to feed!'),
};

/* 三下撳開（蛋／冰）共用設定 */
const TAP_CONFIG = {
  egg: {
    prop: 'dino-egg',
    aria: '敲恐龍蛋',
    labels: ['敲 3 下', '再敲 2 下', '最後 1 下！'],
    labelsEn: ['Tap 3x', 'Tap 2x', 'Last tap!'],
    cracks: ['⚡', '💥', '✨'],
    bursts: [['🥚', '✨'], ['💥', '🥚'], ['🥚', '✨', '🎉']],
    hintDone: () => Data.ui('孵出嚟啦！撳佢餵嘢食！', '孵出來啦！點牠餵東西吃！', 'Hatched! Tap to feed!'),
  },
  ice: {
    prop: 'ice-block',
    aria: '敲冰塊',
    labels: ['破冰 3 下', '再敲 2 下', '最後 1 下！'],
    labelsEn: ['Tap 3x', 'Tap 2x', 'Last tap!'],
    cracks: ['❄️', '💥', '✨'],
    bursts: [['🧊', '❄️'], ['💥', '🧊'], ['🧊', '❄️', '✨']],
    hintDone: () => Data.ui('敲碎咗啦！撳佢餵嘢食！', '敲碎啦！點牠餵東西吃！', 'Cracked! Tap to feed!'),
  },
};

/* 搖兩下設定 */
const SHAKE_PROP = { forest: 'bush', grass: 'grass-tuft', farm: 'haystack' };
const SHAKE_LABELS = {
  forest: ['搖樹 2 下', '再搖 1 下！'],
  grass: ['搖草 2 下', '再搖 1 下！'],
  farm: ['搖草 2 下', '再搖 1 下！'],
};
const SHAKE_LABELS_EN = ['Shake 2x', 'Shake 1 more!'];
const SHAKE_BURST = {
  forest: ['🍃', '🌿', '✨'],
  grass: ['🌿', '🌾', '✨'],
  farm: ['🌾', '🧺', '✨'],
};

/* 4 個唔會重疊嘅正規化位置（%），±3% 微抖動 */
const SLOTS4 = [
  { x: 26, y: 34 },
  { x: 74, y: 34 },
  { x: 26, y: 70 },
  { x: 74, y: 70 },
];
/* 少過 4 隻時用嘅較緊湊位置 */
const SLOTS_FEW = [
  { x: 28, y: 38 },
  { x: 72, y: 38 },
  { x: 28, y: 68 },
  { x: 72, y: 68 },
];

const DIG_SAND = {
  beach: { light: '#fff0c9', base: '#f3cf92', dark: '#dcae63' },
  desert: { light: '#ffdca8', base: '#e8b878', dark: '#c98f4a' },
};

const BATCH_SIZE = 4;

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 扣數：隨時可取消嘅 timeout 管理器 */
function makeTimers() {
  const set = new Set();
  return {
    later(fn, ms) {
      const id = setTimeout(() => { set.delete(id); fn(); }, ms);
      set.add(id);
      return id;
    },
    clearAll() {
      set.forEach((id) => clearTimeout(id));
      set.clear();
    },
  };
}

/* ------------------------------------------------------------ mount */
export function mount(el, params = {}) {
  const C = window.Core;
  const esc = C.escapeHtml;
  const zh = C.zh;

  const locId = params && params.locId ? String(params.locId) : 'beach';
  const loc = Data.getLocation(locId) || Data.getLocation('beach') || { id: 'beach', zh: '沙灘', en: 'Beach', emoji: '🏖️' };
  const mode = MODE[loc.id] || 'dig';

  const timers = makeTimers();
  const cleanupsPrev = [];   /* 上一批嘅 overlay（canvas／listeners） */
  let alive = true;
  let leaving = false;

  let field = null;
  let spotsLayer = null;
  let hintPill = null;
  let countPill = null;

  let spots = [];
  let foundCount = 0;
  let pendingFeed = 0;
  let batch = [];

  /* -------------------------------------------------- 基礎工具 */
  function sfx(name) {
    try { Data.sfx(name); } catch (e) {}
  }

  function setHint(text) {
    const val = typeof text === 'function' ? text() : text;
    if (hintPill) hintPill.textContent = zh(val);
  }

  function updateCount() {
    if (countPill) countPill.textContent = `${foundCount}/${BATCH_SIZE}`;
  }

  function speakPhrase(key) {
    if (!key) return;
    try {
      const fb = typeof VOICE_TEXT[key] === 'function' ? VOICE_TEXT[key]() : (VOICE_TEXT[key] || '');
      Data.speakPhrase(key, fb);
    } catch (e) {}
  }

  /* 畫面座標爆彩紙（Router.confetti 用 display 座標） */
  function burstAt(spot, count = 14) {
    if (!spot || !spot.el) return;
    const r = spot.el.getBoundingClientRect();
    try { Router.confetti(r.left + r.width / 2, r.top + r.height / 2, count); } catch (e) {}
  }

  /* 輕量 emoji 粒子（Web Animations API，零 <style>） */
  function burstEmoji(spot, list) {
    if (!spot || !spot.el) return;
    const base = list && list.length ? list : ['✨'];
    const host = document.createElement('span');
    host.setAttribute('aria-hidden', 'true');
    host.style.position = 'absolute';
    host.style.inset = '0';
    host.style.pointerEvents = 'none';
    const n = 5;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.textContent = base[i % base.length];
      s.style.position = 'absolute';
      s.style.left = '50%';
      s.style.top = '50%';
      s.style.fontSize = '22px';
      s.style.lineHeight = '1';
      s.style.pointerEvents = 'none';
      s.style.zIndex = '40';
      s.style.transform = 'translate(-50%, -50%)';
      host.appendChild(s);
      const ang = (i / n) * Math.PI * 2 + rnd(-0.3, 0.3);
      const dist = 34 + Math.random() * 44;
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist - 26;
      if (typeof s.animate === 'function') {
        const anim = s.animate(
          [
            { transform: 'translate(-50%, -50%) scale(0.5) rotate(0deg)', opacity: 1 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.05) rotate(${Math.round(rnd(-120, 120))}deg)`, opacity: 0 },
          ],
          { duration: 620 + Math.random() * 220, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' }
        );
        if (anim && anim.finished && anim.finished.then) anim.finished.then(() => s.remove()).catch(() => {});
      } else {
        timers.later(() => s.remove(), 700);
      }
    }
    spot.el.appendChild(host);
    timers.later(() => { try { host.remove(); } catch (e) {} }, 1100);
  }

  /* -------------------------------------------------- 選動物：優先未收集 */
  function pickBatch() {
    const collected = Store.getState().progress.collected || {};
    const all = Data.getAnimalsByLoc(loc.id);
    if (!all.length) return [];
    const fresh = all.filter((a) => !collected[a.id]);
    const done = all.filter((a) => collected[a.id]);
    const pickSome = (arr, n) => {
      const copy = arr.slice();
      const out = [];
      while (out.length < n && copy.length) {
        const i = Math.floor(Math.random() * copy.length);
        out.push(copy.splice(i, 1)[0]);
      }
      return out;
    };
    const chosen = pickSome(fresh, BATCH_SIZE);
    if (chosen.length < BATCH_SIZE) chosen.push(...pickSome(done, BATCH_SIZE - chosen.length));
    /* 打亂位置：未收集嘅唔一定成日放同一個格 */
    for (let i = chosen.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
    }
    return chosen;
  }

  /* -------------------------------------------------- 4 個格（含微抖動） */
  function makeSlots(n) {
    const src = n >= BATCH_SIZE ? SLOTS4 : SLOTS_FEW;
    return src.slice(0, n).map((s) => ({
      x: clamp(s.x + rnd(-3, 3), 8, 92),
      y: clamp(s.y + rnd(-3, 3), 12, 88),
    }));
  }

  /* -------------------------------------------------- 建立畫面骨架 */
  el.innerHTML = `
    <div class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-circle-btn" id="btn-explore-back" aria-label="${esc(Data.ui('返回地圖', '返回地圖', 'Back to Map'))}">⬅️</button>
      </div>
      <div class="topbar-center">
        <div class="pill-title">${esc(`${loc.emoji} ${Data.locName(loc)}`)}</div>
      </div>
      <div class="topbar-right">
        <span class="stat-pill" id="explore-count">0/${BATCH_SIZE}</span>
        <button type="button" class="icon-circle-btn" id="btn-explore-refresh" aria-label="${esc(Data.ui('換一批動物', '換一批動物', 'Next'))}">🔄</button>
      </div>
    </div>

    <div class="explore-field" id="explore-field" style="background-image:url('${esc(Data.sceneUrl(loc.id))}')">
      <div class="explore-spots" id="explore-spots"></div>
    </div>

    <div class="hint-bar">
      <div class="hint-pill" id="explore-hint">${esc(MODE_HINT[mode] ? MODE_HINT[mode]() : Data.ui('搵下動物朋友啦！', '找找動物朋友吧！', 'Find animal friends!'))}</div>
    </div>
  `;

  field = el.querySelector('#explore-field');
  spotsLayer = el.querySelector('#explore-spots');
  hintPill = el.querySelector('#explore-hint');
  countPill = el.querySelector('#explore-count');

  /* -------------------------------------------------- topbar 掣 */
  const backBtn = el.querySelector('#btn-explore-back');
  function onBack() {
    Router.go('map');
  }
  backBtn.addEventListener('click', onBack);

  const refreshBtn = el.querySelector('#btn-explore-refresh');
  function onRefresh() {
    if (leaving || pendingFeed) return;
    loadBatch();
  }
  refreshBtn.addEventListener('click', onRefresh);

  /* -------------------------------------------------- 每次載入一批 */
  function disposeBatch() {
    timers.clearAll();
    cleanupsPrev.forEach((fn) => { try { fn(); } catch (e) {} });
    cleanupsPrev.length = 0;
    spots.forEach((s) => {
      if (s.el && s.el.parentNode) s.el.parentNode.removeChild(s.el);
    });
    spots = [];
    foundCount = 0;
    pendingFeed = 0;
    spotsLayer.innerHTML = '';
    updateCount();
  }

  function loadBatch() {
    disposeBatch();
    batch = pickBatch();
    if (refreshBtn) refreshBtn.disabled = false;
    setHint(MODE_HINT[mode] || '搵下動物朋友啦！');
    spawnField();
  }

  function spawnField() {
    const n = batch.length;
    if (!n) {
      setHint('呢度未有動物朋友，試下返去地圖！');
      return;
    }
    const slots = makeSlots(n);
    const collected = Store.getState().progress.collected || {};

    spots = batch.map((a, i) => {
      const slot = slots[i];
      const isNew = !collected[a.id];
      const spotEl = document.createElement('div');
      spotEl.className = 'exp-spot hidden-animal';
      spotEl.dataset.animal = a.id;
      spotEl.style.left = `${slot.x}%`;
      spotEl.style.top = `${slot.y}%`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exp-animal-btn';
      btn.setAttribute('aria-label', Data.animalDisplayName(a));
      btn.innerHTML = `
        <img src="${esc(Data.animalCutoutUrl(a.id))}" alt="${esc(Data.animalDisplayName(a))}" draggable="false" decoding="async" />
        ${isNew ? `<span class="exp-new-tag">${esc(Data.ui('NEW', 'NEW', 'NEW'))}</span>` : ''}
      `;

      const spot = {
        animal: a,
        index: i,
        x: slot.x,
        y: slot.y,
        el: spotEl,
        btn,
        revealed: false,
        found: false,
        /* dig */
        digHintEl: null,
        /* 撳／搖 prop */
        propBtn: null,
        tapLabel: null,
        crackEl: null,
        taps: 0,
        /* flashlight */
        lightMs: 0,
      };

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onAnimalTap(spot);
      });
      spotEl.appendChild(btn);
      spotsLayer.appendChild(spotEl);
      return spot;
    });

    /* 每個玩法嘅初始遮擋 */
    if (mode === 'dig') setupDig();
    else if (mode === 'egg' || mode === 'ice') setupTapReveal(mode);
    else if (mode === 'shake') setupShake();
    else if (mode === 'flashlight') setupFlashlight();
    else if (mode === 'float') setupFloat();

    /* 溫柔語音提示 */
    timers.later(() => { if (alive) speakPhrase(MODE_VOICE_KEY[mode] || ''); }, 650);
  }

  /* ============================================================ 共用：揭開 / 點擊餵食 ============================================================ */
  function revealSpot(spot, opts = {}) {
    if (!spot || spot.revealed) return;
    spot.revealed = true;

    if (spot.propBtn && spot.propBtn.parentNode) spot.propBtn.remove();
    spot.propBtn = null;
    if (spot.digHintEl && spot.digHintEl.parentNode) spot.digHintEl.remove();
    spot.digHintEl = null;

    spot.el.classList.remove('hidden-animal');
    spot.el.classList.add('revealed');
    /* 動物要高過 canvas 先點得到 */
    spot.el.style.zIndex = '25';

    burstEmoji(spot, opts.burst || ['✨', '⭐']);
    burstAt(spot, opts.confetti == null ? 14 : opts.confetti);
    sfx(opts.sfx || 'star');
    if (!opts.silentHint) setHint(Data.ui('搵到啦！撳佢餵嘢食！', '找到啦！點牠餵東西吃！', 'Found one! Tap to feed!'));
  }

  function onAnimalTap(spot) {
    if (!spot || spot.found || leaving) return;
    if (!spot.revealed) {
      /* 未揭開：俾個溫柔提示（例如盲撳） */
      sfx('tick');
      setHint(MODE_HINT[mode] ? MODE_HINT[mode]() : Data.ui('搵下動物朋友啦！', '找找動物朋友吧！', 'Find animal friends!'));
      return;
    }
    spot.found = true;
    foundCount++;
    updateCount();
    spot.el.classList.add('found');
    spot.el.style.pointerEvents = 'none';

    sfx('star');
    try { Data.speakAnimal(spot.animal.id); } catch (e) {}
    burstAt(spot, 18);
    setHint(Data.ui('餵飽佢啦！', '餵飽牠吧！', 'Let\'s feed it!'));

    if (pendingFeed) clearTimeout(pendingFeed);
    pendingFeed = timers.later(() => {
      pendingFeed = 0;
      if (!alive || leaving) return;
      Router.go('feed', { animalId: spot.animal.id, locId: loc.id });
    }, 380);
  }

  /* ============================================================ 1. DIG（beach / desert） ============================================================ */
  function setupDig() {
    const sand = DIG_SAND[loc.id] || DIG_SAND.beach;

    /* 每個格一個貝殼沙堆提示，掛喺沙層 canvas 之上（z-index: 22），撳／掃到就會淡走 */
    const hintsLayer = document.createElement('div');
    hintsLayer.style.cssText = 'position:absolute;inset:0;z-index:22;pointer-events:none;';
    field.appendChild(hintsLayer);
    spots.forEach((spot) => {
      const hintEl = document.createElement('div');
      hintEl.className = 'exp-dig-hint';
      hintEl.style.cssText = `left:${spot.x}%;top:${spot.y}%;width:clamp(112px,28vw,152px);height:clamp(112px,28vw,152px);right:auto;bottom:auto;transform:translate(-50%,-50%);`;
      hintEl.innerHTML = `<img src="${esc(Data.propUrl('shell-mound'))}" alt="" draggable="false" decoding="async" />`;
      hintsLayer.appendChild(hintEl);
      spot.digHintEl = hintEl;
    });

    const cv = document.createElement('canvas');
    cv.className = 'explore-overlay-canvas dig-canvas';
    cv.setAttribute('aria-hidden', 'true');
    cv.style.pointerEvents = 'auto';
    cv.style.touchAction = 'none';
    field.appendChild(cv);

    const rect = field.getBoundingClientRect();
    const W = Math.max(1, Math.round(rect.width || field.clientWidth || window.innerWidth));
    const H = Math.max(1, Math.round(rect.height || field.clientHeight || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.floor(W * dpr));
    cv.height = Math.max(1, Math.floor(H * dpr));
    cv.style.width = '100%';
    cv.style.height = '100%';

    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const toLocal = (e) => {
      const r = cv.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / (r.width || 1)) * W,
        y: ((e.clientY - r.top) / (r.height || 1)) * H,
      };
    };

    /* 暖色沙底 + 沙粒 + 沙浪紋（先畫去離屏 canvas 一次，再貼上主 canvas，快好多） */
    function paintSand() {
      const off = document.createElement('canvas');
      off.width = cv.width;
      off.height = cv.height;
      const c = off.getContext('2d');
      if (!c) return false;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = c.createLinearGradient(0, 0, W * 0.3, H);
      g.addColorStop(0, sand.light);
      g.addColorStop(0.35, sand.base);
      g.addColorStop(1, sand.dark);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);

      const dots = Math.max(300, Math.floor((W * H) / 900));
      for (let i = 0; i < dots; i++) {
        const x = Math.random() * W;
        const y = Math.random() * H;
        const r = 0.6 + Math.random() * 1.6;
        c.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.28)' : 'rgba(160,110,50,0.20)';
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
      c.strokeStyle = 'rgba(160,110,50,0.16)';
      c.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const y0 = (i / 7) * H + rnd(-10, 10);
        c.beginPath();
        for (let x = 0; x <= W; x += 18) {
          const y = y0 + Math.sin((x / W) * Math.PI * 2 + i) * 10;
          if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(off, 0, 0);
      ctx.restore();
      return true;
    }

    if (!paintSand()) {
      /* 後備：直接喺主 canvas 畫底色 */
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = sand.base;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    let drawing = false;
    let last = null;
    let pointerId = null;
    let checkRaf = 0;

    function eraseAt(x, y, radius) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      /* 柔和邊，避免生硬圓邊 */
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.arc(x, y, radius + 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* 取樣：格仔範圍內嘅透明比例（>= 36% 就揭開） */
    function coverageOf(spot) {
      const px = (spot.x / 100) * W;
      const py = (spot.y / 100) * H;
      const half = Math.min(W, H) * 0.09;
      const x0 = Math.max(0, Math.round((px - half) * dpr));
      const y0 = Math.max(0, Math.round((py - half) * dpr));
      const cw = Math.min(cv.width - x0, Math.max(1, Math.round(half * 2 * dpr)));
      const ch = Math.min(cv.height - y0, Math.max(1, Math.round(half * 2 * dpr)));
      if (cw <= 0 || ch <= 0) return 0;
      let data;
      try { data = ctx.getImageData(x0, y0, cw, ch).data; } catch (e) { return 0; }
      const gx = 5;
      const gy = 5;
      let clear = 0;
      let total = 0;
      for (let iy = 0; iy < gy; iy++) {
        for (let ix = 0; ix < gx; ix++) {
          const sx = Math.min(cw - 1, Math.floor(((ix + 0.5) / gx) * cw));
          const sy = Math.min(ch - 1, Math.floor(((iy + 0.5) / gy) * ch));
          const a = data[(sy * cw + sx) * 4 + 3];
          total++;
          if (a < 40) clear++;
        }
      }
      return total ? clear / total : 0;
    }

    function checkSpots() {
      let all = true;
      spots.forEach((spot) => {
        if (spot.found) return;
        if (!spot.revealed) {
          const cov = coverageOf(spot);
          if (cov >= 0.36) {
            revealSpot(spot, { burst: ['✨', '⭐', '🐚'], sfx: 'pop', silentHint: true });
            setHint(Data.ui('搵到啦！撳佢餵嘢食！', '找到啦！點牠餵東西吃！'));
          }
        }
        if (!spot.revealed && !spot.found) all = false;
      });
      if (all && !cv.classList.contains('cleared')) {
        cv.classList.add('cleared');
        cv.style.pointerEvents = 'none';
      }
    }

    function queueCheck() {
      if (checkRaf) return;
      checkRaf = requestAnimationFrame(() => {
        checkRaf = 0;
        if (!alive) return;
        checkSpots();
      });
    }

    function onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      drawing = true;
      pointerId = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      const p = toLocal(e);
      last = p;
      /* 一撳即刻挖大圓：細路淨係 tap 都見到進度！ */
      eraseAt(p.x, p.y, 54);
      sfx('pop');
      try { Router.confetti(e.clientX, e.clientY, 8); } catch (err) {}
      queueCheck();
    }

    function onMove(e) {
      if (!drawing || e.pointerId !== pointerId) return;
      e.preventDefault();
      const p = toLocal(e);
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.floor(dist / 12));
      for (let i = 1; i <= steps; i++) {
        eraseAt(last.x + (dx * i) / steps, last.y + (dy * i) / steps, 48);
      }
      last = p;
      queueCheck();
    }

    function onUp(e) {
      if (e.pointerId !== pointerId) return;
      /* 手指／滑鼠一離開就喺末端補一個大圓：tap-and-drag 都容易挖到 36% */
      if (drawing && last) eraseAt(last.x, last.y, 54);
      drawing = false;
      pointerId = null;
      try { cv.releasePointerCapture(e.pointerId); } catch (err) {}
      queueCheck();
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);

    cleanupsPrev.push(() => {
      drawing = false;
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      if (checkRaf) { cancelAnimationFrame(checkRaf); checkRaf = 0; }
      if (cv.parentNode) cv.parentNode.removeChild(cv);
      if (hintsLayer.parentNode) hintsLayer.parentNode.removeChild(hintsLayer);
    });
  }

  /* ============================================================ 2. EGG / 3. ICE（3 下撳） ============================================================ */
  function setupTapReveal(kind) {
    const cfg = TAP_CONFIG[kind] || TAP_CONFIG.egg;
    const lbls = Data.isEn() && cfg.labelsEn ? cfg.labelsEn : cfg.labels;
    spots.forEach((spot) => {
      const propBtn = document.createElement('button');
      propBtn.type = 'button';
      propBtn.className = 'exp-prop-btn';
      propBtn.setAttribute('aria-label', Data.isEn() ? lbls[0] : zh(cfg.aria));
      propBtn.innerHTML = `
        <img src="${esc(Data.propUrl(`${cfg.prop}.webp`))}" alt="" draggable="false" decoding="async" />
        <span class="exp-prop-crack" aria-hidden="true"></span>
        <span class="exp-tap-count">${esc(Data.isEn() ? lbls[0] : zh(lbls[0]))}</span>
      `;
      propBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onTapProp(spot, cfg);
      });
      spot.el.appendChild(propBtn);
      spot.propBtn = propBtn;
      spot.tapLabel = propBtn.querySelector('.exp-tap-count');
      spot.crackEl = propBtn.querySelector('.exp-prop-crack');
      spot.taps = 0;
    });
  }

  function onTapProp(spot, cfg) {
    if (!spot || spot.revealed || leaving) return;
    spot.taps++;
    const btn = spot.propBtn;
    if (!btn) return;
    const lbls = Data.isEn() && cfg.labelsEn ? cfg.labelsEn : cfg.labels;

    if (spot.taps < 3) {
      btn.classList.remove('crack-1', 'crack-2');
      btn.classList.add(`crack-${spot.taps}`);
      if (spot.crackEl) spot.crackEl.textContent = cfg.cracks[spot.taps - 1] || '';
      if (spot.tapLabel) spot.tapLabel.textContent = Data.isEn() ? lbls[spot.taps] : zh(lbls[spot.taps]);
      sfx('crunch');
      burstEmoji(spot, cfg.bursts[spot.taps - 1] || ['✨']);
      setHint(spot.taps === 1
        ? Data.ui('好叻呀！再撳多兩下！', '好棒呀！再點兩下！', 'Nice! Tap 2 more times!')
        : Data.ui('差少少咋！最後一下！', '差一點點！最後一下！', 'Almost! One last tap!'));
      return;
    }

    /* 第 3 下：搞掂 */
    if (spot.crackEl) spot.crackEl.textContent = cfg.cracks[2] || '✨';
    if (spot.tapLabel) spot.tapLabel.textContent = Data.ui('啪啪！', '啪啪！', 'Pop!');
    revealSpot(spot, { burst: cfg.bursts[2], sfx: 'star', silentHint: true });
    setHint(cfg.hintDone);
  }

  /* ============================================================ 4. SHAKE（forest / grass / farm） ============================================================ */
  function setupShake() {
    const prop = SHAKE_PROP[loc.id] || 'bush';
    const labels = Data.isEn() ? SHAKE_LABELS_EN : (SHAKE_LABELS[loc.id] || SHAKE_LABELS.grass);
    spots.forEach((spot) => {
      const propBtn = document.createElement('button');
      propBtn.type = 'button';
      propBtn.className = 'exp-prop-btn';
      propBtn.setAttribute('aria-label', Data.ui('搖一搖', '搖一搖', 'Shake'));
      propBtn.innerHTML = `
        <img src="${esc(Data.propUrl(`${prop}.webp`))}" alt="" draggable="false" decoding="async" />
        <span class="exp-tap-count">${esc(Data.isEn() ? labels[0] : zh(labels[0]))}</span>
      `;
      let isDown = false;
      let swiped = false;
      let downX = 0;
      const swipedAt = { t: 0 };
      const onDown = (ev) => { isDown = true; downX = ev.clientX; swiped = false; };
      const onUp = () => { isDown = false; };
      const onMove = (ev) => {
        if (!isDown || swiped || spot.revealed || !spot.propBtn) return;
        if (Math.abs(ev.clientX - downX) > 26) {
          swiped = true;
          swipedAt.t = Date.now();
          onShakeTap(spot, labels);
        }
      };
      propBtn.addEventListener('pointerdown', onDown);
      propBtn.addEventListener('pointermove', onMove);
      propBtn.addEventListener('pointerup', onUp);
      propBtn.addEventListener('pointercancel', onUp);
      propBtn.addEventListener('pointerleave', onUp);
      propBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        /* 啱啱已經喺 pointermove 搖咗一下，唔好即刻重複計 */
        if (Date.now() - swipedAt.t < 450) return;
        onShakeTap(spot, labels);
      });
      spot.el.appendChild(propBtn);
      spot.propBtn = propBtn;
      spot.tapLabel = propBtn.querySelector('.exp-tap-count');
      spot.taps = 0;
    });
  }

  function onShakeTap(spot, labels) {
    if (!spot || spot.revealed || leaving) return;
    spot.taps++;
    const btn = spot.propBtn;
    if (!btn) return;
    sfx('whoosh');
    burstEmoji(spot, SHAKE_BURST[loc.id] || ['🍃', '✨']);
    if (spot.tapLabel) spot.tapLabel.textContent = Data.isEn() ? labels[Math.min(spot.taps, labels.length - 1)] : zh(labels[Math.min(spot.taps, labels.length - 1)]);

    if (typeof btn.animate === 'function') {
      try {
        btn.animate(
          [
            { transform: 'rotate(0deg)' },
            { transform: 'rotate(-7deg)' },
            { transform: 'rotate(7deg)' },
            { transform: 'rotate(-4deg)' },
            { transform: 'rotate(0deg)' },
          ],
          { duration: 380, easing: 'ease-in-out' }
        );
      } catch (e) {}
    }

    if (spot.taps < 2) {
      setHint(Data.ui('再搖多一下，睇下有咩彈出嚟！', '再搖一下，看看有什麼跳出來！', 'Shake one more time!'));
      return;
    }
    revealSpot(spot, { burst: SHAKE_BURST[loc.id] || ['🍃', '✨'], sfx: 'pop', silentHint: true });
    setHint(Data.ui('彈出嚟啦！撳佢餵嘢食！', '跳出來啦！點牠餵東西吃！', 'Peek-a-boo! Tap to feed!'));
  }

  /* ============================================================ 5. FLASHLIGHT（underwater） ============================================================ */
  function setupFlashlight() {
    const cv = document.createElement('canvas');
    cv.className = 'explore-overlay-canvas light-canvas';
    cv.setAttribute('aria-hidden', 'true');
    cv.style.pointerEvents = 'auto';
    cv.style.touchAction = 'none';
    field.appendChild(cv);

    const DPR = Math.min(2, window.devicePixelRatio || 1);
    let W = 1;
    let H = 1;
    let dpr = DPR;

    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const LIGHT_R = 105;
    const HIT_R = 85;
    const HOLD_MS = 300;

    let lx = 0;
    let ly = 0;
    let pointerDown = false;
    let pointerId = null;
    let lastTick = performance.now();
    let rafId = 0;

    function measure() {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width || field.clientWidth || window.innerWidth));
      H = Math.max(1, Math.round(r.height || field.clientHeight || window.innerHeight));
      dpr = DPR;
      cv.width = Math.max(1, Math.floor(W * dpr));
      cv.height = Math.max(1, Math.floor(H * dpr));
      cv.style.width = '100%';
      cv.style.height = '100%';
    }

    function draw() {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      /* 深海暗幕 */
      ctx.fillStyle = 'rgba(6, 22, 48, 0.88)';
      ctx.fillRect(0, 0, W, H);
      /* 用 destination-out 挖走一個柔邊光圈 */
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, LIGHT_R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.72, 'rgba(0,0,0,0.88)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, LIGHT_R, 0, Math.PI * 2);
      ctx.fill();
      /* 微微暖光 */
      ctx.globalCompositeOperation = 'source-over';
      const gg = ctx.createRadialGradient(lx, ly, 0, lx, ly, LIGHT_R * 1.5);
      gg.addColorStop(0, 'rgba(255, 250, 210, 0.10)');
      gg.addColorStop(0.6, 'rgba(180, 235, 255, 0.05)');
      gg.addColorStop(1, 'rgba(180, 235, 255, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(lx, ly, LIGHT_R * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function tick(now) {
      rafId = 0;
      if (!alive) return;
      const dt = Math.min(80, Math.max(0, now - lastTick));
      lastTick = now;
      if (!document.hidden) {
        /* 畫布尺寸過期（例如剛完成版面）就重新量度 */
        const r = cv.getBoundingClientRect();
        if (Math.abs(r.width - W) > 4 || Math.abs(r.height - H) > 4) {
          measure();
          draw();
        }
        let changed = false;
        spots.forEach((spot) => {
          if (spot.revealed || spot.found) return;
          const sx = (spot.x / 100) * W;
          const sy = (spot.y / 100) * H;
          if (Math.hypot(lx - sx, ly - sy) <= HIT_R) {
            spot.lightMs += dt;
            if (spot.lightMs >= HOLD_MS) {
              revealSpot(spot, { burst: ['🔦', '✨', '🐠'], sfx: 'star', silentHint: true });
              setHint(Data.ui('照到啦！撳佢餵嘢食！', '照到啦！點牠餵東西吃！'));
              changed = true;
            }
          }
        });
        if (changed) {
          const all = spots.every((s2) => s2.revealed || s2.found);
          if (all && !cv.classList.contains('cleared')) {
            cv.classList.add('cleared');
            cv.style.pointerEvents = 'none';
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    }

    const toLocal = (e) => {
      const r = cv.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / (r.width || 1)) * W,
        y: ((e.clientY - r.top) / (r.height || 1)) * H,
      };
    };

    function moveLight(e) {
      const p = toLocal(e);
      lx = p.x;
      ly = p.y;
      draw();
    }

    function onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      pointerDown = true;
      pointerId = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      moveLight(e);
    }

    function onMove(e) {
      /* 拖住一定要跟；滑鼠／觸控筆無按住都跟（大屏試玩時方便） */
      if (e.pointerType === 'mouse' && !pointerDown) {
        moveLight(e);
        return;
      }
      if (!pointerDown || e.pointerId !== pointerId) return;
      e.preventDefault();
      moveLight(e);
    }

    function onUp(e) {
      if (e.pointerId !== pointerId) return;
      pointerDown = false;
      pointerId = null;
      try { cv.releasePointerCapture(e.pointerId); } catch (err) {}
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);

    /* 先量度、畫一幀，唔會白等 */
    measure();
    lx = W * 0.5;
    ly = H * 0.55;
    draw();
    rafId = requestAnimationFrame(tick);

    cleanupsPrev.push(() => {
      pointerDown = false;
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (cv.parentNode) cv.parentNode.removeChild(cv);
    });
  }

  /* ============================================================ 6. FLOAT（sea / river） ============================================================ */
  function setupFloat() {
    spots.forEach((spot) => {
      const bub = document.createElement('button');
      bub.type = 'button';
      bub.className = 'exp-bubble-btn';
      bub.setAttribute('aria-label', zh('戳破泡泡'));
      bub.innerHTML = '<span aria-hidden="true">🫧</span>';
      bub.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (spot.revealed || leaving) return;
        sfx('bubblePop');
        burstEmoji(spot, ['🫧', '✨', '💦']);
        burstAt(spot, 12);
        revealSpot(spot, { burst: ['✨', '💦'], sfx: 'pop', silentHint: true });
        setHint(Data.ui('佢浮上嚟啦！撳佢餵嘢食！', '牠浮上來啦！點牠餵東西吃！'));
      });
      spot.el.appendChild(bub);
      spot.propBtn = bub;
    });
  }

  /* -------------------------------------------------- 開始 */
  loadBatch();

  /* resize：未有人撳過先重建（dig canvas 最需要重新量度） */
  let onResizeTimer = 0;
  function onResize() {
    if (onResizeTimer) clearTimeout(onResizeTimer);
    onResizeTimer = setTimeout(() => {
      onResizeTimer = 0;
      if (!alive || leaving) return;
      if (foundCount === 0) loadBatch();
    }, 220);
  }
  window.addEventListener('resize', onResize);

  /* -------------------------------------------------- cleanup */
  return function cleanup() {
    alive = false;
    leaving = true;
    timers.clearAll();
    if (onResizeTimer) { clearTimeout(onResizeTimer); onResizeTimer = 0; }
    window.removeEventListener('resize', onResize);
    backBtn.removeEventListener('click', onBack);
    refreshBtn.removeEventListener('click', onRefresh);
    cleanupsPrev.forEach((fn) => { try { fn(); } catch (e) {} });
    cleanupsPrev.length = 0;
    spots = [];
  };
}
