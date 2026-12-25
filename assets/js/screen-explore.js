/* =========================================================================
 *  screen-explore.js — 第二部分：地點地圖 + 互動探索（v3.0）
 *
 *  10 個生態，6 種觸感玩法（跟地點）：
 *   dig        沙灘 / 沙漠            → 用手指刮走沙，見到影子就撳佢
 *   ice        雪地                 → 連敲 3 下冰塊，敲碎救動物
 *   flashlight 海底                 → 拖拉小手電筒照海底，搵海洋朋友
 *   shake      森林 / 草原 / 農場     → 搖一搖草叢／草堆，睇下邊個匿埋咗
 *   egg        恐龍世界              → 輕輕敲恐龍蛋 3 下，孵出恐龍
 *   float      海面 / 河流            → 影子浮上水面先撳到（撳泡泡叫佢上嚟）
 *
 *  設計原則：3.5–4 歲細路 → 冇紅叉、冇懲罰，所有提示都係溫柔鼓勵。
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;
  const { $, rnd, rndInt, pick, clamp, shuffle } = C;
  const A = () => window.AudioKit;

  const LOC = window.LOCATIONS || [];
  const ANIMALS = window.ANIMAL_DATA || [];
  const esc = (s) => C.escapeHtml(s == null ? '' : String(s));
  const zhText = (s) => (C.zh ? C.zh(s) : s);

  /* ------------------------------------------------------------ 地點 → 玩法 */
  const MODE = {
    beach: 'dig',
    desert: 'dig',
    snow: 'ice',
    underwater: 'flashlight',
    forest: 'shake',
    grass: 'shake',
    farm: 'shake',
    dino: 'egg',
    sea: 'float',
    river: 'float',
  };

  /* 每種玩法嘅友善廣東話提示 */
  const MODE_HINT = {
    dig: '用手指撥開啲沙，見到影子就撳佢！',
    ice: '連撳冰塊 3 下，幫動物敲碎佢啦！❄️',
    flashlight: '拖動小手電筒照海底，搵出海洋朋友！🔦',
    shake: '搖一搖草叢／草堆，睇下邊個匿埋咗！🌿',
    egg: '輕輕敲恐龍蛋 3 下，孵出恐龍朋友！🥚',
    float: '等影子浮上水面撳佢，或者撳泡泡叫佢上嚟！🫧',
  };

  /* 每種玩法對應嘅語音 key（冇就用通用提示） */
  const MODE_VOICE_KEY = {
    dig: 'dig-hint', ice: 'dig-hint', flashlight: 'peek-water',
    shake: 'peek-grass', egg: 'dig-hint', float: 'peek-water',
  };
  const modeVoice = (mode) => {
    try { return C.phrase(MODE_VOICE_KEY[mode] || 'dig-hint'); } catch (e) { return ''; }
  };

  /* ------------------------------------------------------------ 3D 道具素材 */
  const PROPS = 'assets/img/props/';
  const FALLBACK_EMOJI = {
    'shell-mound': '🐚', 'ice-block': '🧊', bush: '🌳', 'grass-tuft': '🌾',
    haystack: '🧺', 'dino-egg': '🥚', coral: '🪸', seaweed: '🌿',
  };
  /* emoji 後備（onerror 時換上） */
  function emojiFallback(img) {
    try {
      const span = document.createElement('span');
      span.className = (img.className || '') + ' prop-em';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = FALLBACK_EMOJI[img.dataset.prop || ''] || '✨';
      img.replaceWith(span);
    } catch (e) {}
  }
  /* 產出 3D 道具 <img>（永遠帶 onerror emoji 後備） */
  function propImg(name, cls, alt) {
    return '<img class="' + esc(cls || '') + '" src="' + PROPS + esc(name) + '" alt="' + esc(alt || '') +
      '" data-prop="' + esc(name.replace(/\.webp$/, '')) + '" draggable="false" decoding="async" ' +
      'onerror="window.ExplorePropFail&&window.ExplorePropFail(this)">';
  }

  /* ------------------------------------------------------------ 主題背景／漸變 */
  const THEME_BG = {
    beach: 'linear-gradient(180deg,#ffe9b0 0%,#ffd27a 38%,#f7b24d 55%,#e89a3c 78%,#d98730 100%)',
    sea: 'linear-gradient(180deg,#9be8ff 0%,#5cc6f0 26%,#2a9dd8 48%,#1565a8 100%)',
    underwater: 'linear-gradient(180deg,#7fd8ff 0%,#33a6e0 24%,#1460b8 58%,#0a3f86 100%)',
    river: 'linear-gradient(180deg,#d6f3ff 0%,#9adcc4 26%,#57b56a 50%,#2f7d38 100%)',
    forest: 'linear-gradient(180deg,#c9e9ae 0%,#7fc57f 28%,#3e8e41 58%,#1e4e26 100%)',
    grass: 'linear-gradient(180deg,#d6f1ff 0%,#ffe9a8 34%,#e0cf5e 48%,#c4b23f 64%,#9c8b25 100%)',
    desert: 'linear-gradient(180deg,#ffd08a 0%,#ffb35c 30%,#e8904a 54%,#c96f2e 78%,#a85a24 100%)',
    snow: 'linear-gradient(180deg,#bfe0f4 0%,#e2f4ff 36%,#f6fcff 60%,#dcedf8 100%)',
    dino: 'linear-gradient(180deg,#b7e2c4 0%,#7fc79b 30%,#4c9a6a 58%,#2a6a48 100%)',
    farm: 'linear-gradient(180deg,#bfe8ff 0%,#ffe8a8 34%,#d9b95e 52%,#a8a052 68%,#7c8a3a 100%)',
  };
  const SMALL_SCENE_IDS = {}; // 冇 scenes/<id>.jpg 嘅就靠漸變＋裝飾

  /* ------------------------------------------------------------ 狀態 */
  const Explore = {
    location: null,
    session: null,
    mode: 'dig',
  };
  window.ExplorePropFail = emojiFallback;

  /* ------------------------------------------------------------ 注入原地樣式
   * 呢個檔案係唯一可修改嘅檔案，所以 v3.0 玩法需要嘅樣式（冰塊／蛋／草叢遮擋、
   * 手電筒遮罩、貝殼貼紙、粒子爆發、地形裝飾）全部由呢度一次過注入，
   * 並且只作用喺 #screen-place / #screen-explore 之內，唔會影響其他畫面。 */
  function injectStyle() {
    if (document.getElementById('explore-v3-style')) return;
    const st = document.createElement('style');
    st.id = 'explore-v3-style';
    st.textContent = `
/* ===== 探索 v3.0：10 生態背景 ＋ 6 種玩法（全部 scope 喺 #screen-place / #screen-explore） ===== */
.scene.theme-dino { background-image: url('../img/scenes/dino.jpg'); background-size: cover; background-position: center bottom; background-repeat: no-repeat; }
.scene.theme-farm { background-image: url('../img/scenes/farm.jpg'); background-size: cover; background-position: center bottom; background-repeat: no-repeat; }
.scene .scene-deco .deco { display: none !important; }
#screen-place .place-root { position: absolute; inset: 0; pointer-events: none; }

/* 地圖 10 生態卡底色 */
#screen-explore .map-node.theme-dino { background: linear-gradient(165deg, #a8e6b0, #4fae6a 55%, #2a7a48); }
#screen-explore .map-node.theme-farm { background: linear-gradient(165deg, #ffe9a8, #e0b65a 55%, #b07f2e); }

/* 新舊生態地形裝飾（用原型圖時會被 .deco display:none 蓋過） */
#screen-place .dino-ground { position: absolute; left: 0; right: 0; bottom: 0; height: 34%; background: linear-gradient(180deg, #6aa566, #3d6a40); }
#screen-place .dino-volcano { position: absolute; width: 26%; height: 30%; background: linear-gradient(180deg, #7a5a52, #4e3a38); clip-path: polygon(50% 0, 100% 100%, 0 100%); border-radius: 8px 8px 0 0; }
#screen-place .dino-fern { position: absolute; font-size: 28px; line-height: 1; animation: fernSway 2.4s ease-in-out infinite alternate; }
#screen-place .dino-rock { position: absolute; font-size: 22px; opacity: 0.75; }
@keyframes fernSway { from { transform: rotate(-5deg); } to { transform: rotate(6deg); } }
@keyframes spinSlowV3 { to { transform: rotate(360deg); } }
#screen-place .farm-sky { position: absolute; left: 0; right: 0; top: 0; height: 44%; background: linear-gradient(180deg, #bfe8ff, #e9f7ff); }
#screen-place .farm-sun { position: absolute; right: 12%; top: 7%; width: 74px; height: 74px; border-radius: 50%; background: radial-gradient(circle at 38% 34%, #fff9c4, #ffd166 62%, #ffb347); box-shadow: 0 0 40px 14px rgba(255, 209, 102, 0.45); }
#screen-place .farm-hill { position: absolute; left: -10%; right: -10%; height: 20%; background: radial-gradient(60% 100% at 40% 100%, #9ed47f, #6cb060); border-radius: 50% 50% 0 0; }
#screen-place .farm-field { position: absolute; left: 0; right: 0; bottom: 0; height: 40%; background: repeating-linear-gradient(90deg, #d8c25e 0 14px, #b7a23c 14px 28px); }
#screen-place .farm-barn { position: absolute; width: 96px; height: 74px; background: #c94f3d; border-radius: 6px 6px 4px 4px; box-shadow: 0 4px 0 rgba(0,0,0,0.16); }
#screen-place .farm-barn::before { content: ""; position: absolute; left: -8px; right: -8px; top: -30px; height: 34px; background: #8a3629; clip-path: polygon(50% 0, 100% 100%, 0 100%); }
#screen-place .farm-barn::after { content: ""; position: absolute; left: 34px; top: 26px; width: 28px; height: 34px; background: #f4d9a0; border-radius: 14px 14px 0 0; }
#screen-place .farm-fence { position: absolute; width: 26px; height: 32px; transform: translateX(-50%); }
#screen-place .farm-fence i, #screen-place .farm-fence b { position: absolute; display: block; background: #b98b52; opacity: 0.9; }
#screen-place .farm-fence i { left: 11px; top: 0; width: 5px; height: 32px; border-radius: 3px; }
#screen-place .farm-fence b { left: 0; top: 9px; width: 26px; height: 5px; border-radius: 3px; }
#screen-place .farm-windmill { position: absolute; width: 46px; height: 62px; }
#screen-place .farm-windmill i { position: absolute; left: 17px; bottom: 0; width: 12px; height: 44px; background: #e2d7c3; border-radius: 4px; }
#screen-place .farm-windmill::before { content: ""; position: absolute; left: 0; top: 0; width: 46px; height: 46px; border-radius: 50%; background: conic-gradient(from 0deg, #fff 0 25%, #f3f3f3 0 50%, #fff 0 75%, #f3f3f3 0); box-shadow: 0 0 0 4px #d8c8a8 inset; animation: spinSlowV3 6s linear infinite; }

/* ===== 共用：粒子爆發 ===== */
#screen-place .spot-wrap .burst-shard { position: absolute; left: 50%; top: 50%; pointer-events: none; z-index: 30; line-height: 1; transform: translate(-50%, -50%); animation: shardFly 0.86s cubic-bezier(0.2, 0.7, 0.3, 1) forwards; animation-delay: var(--sd, 0s); text-shadow: 0 3px 6px rgba(0, 0, 0, 0.2); }
@keyframes shardFly { 0% { transform: translate(-50%, -50%) scale(0.4) rotate(0deg); opacity: 1; } 60% { opacity: 1; } 100% { transform: translate(calc(-50% + var(--sx, 50px)), calc(-50% + var(--sy, -40px))) scale(1) rotate(var(--sr, 90deg)); opacity: 0; } }

/* ===== dig：貝殼貼紙 ===== */
#screen-place .spot-wrap.mode-dig .shell-badge { position: absolute; left: 50%; top: 50%; width: 44%; min-width: 34px; max-width: 62px; transform: translate(-50%, -50%) rotate(-8deg); pointer-events: none; z-index: 3; opacity: 0.95; animation: shellPulse 2s ease-in-out infinite; }
#screen-place .spot-wrap.mode-dig .shell-badge img, #screen-place .spot-wrap.mode-dig .shell-badge .prop-em { width: 100%; height: auto; display: block; filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.28)); }
#screen-place .spot-wrap.mode-dig .shell-badge.gone { opacity: 0; transform: translate(-50%, -70%) scale(0.5); transition: all 0.5s ease; }
#screen-place .spot-wrap.shell-bead { position: absolute; z-index: 8; pointer-events: none; }
#screen-place .spot-wrap.shell-bead .shell-badge { left: 50%; top: 50%; width: 100%; }
#screen-place .spot-wrap.shell-bead.gone { opacity: 0; transform: translate(-50%, -70%) scale(0.5); transition: all 0.45s ease; }
#screen-place .spot-wrap.shell-bead.gone .shell-badge { opacity: 0; }
@keyframes shellPulse { 0%, 100% { transform: translate(-50%, -50%) rotate(-8deg) scale(1); } 50% { transform: translate(-50%, -52%) rotate(-4deg) scale(1.09); } }
#screen-place .spot-wrap.mode-dig.revealed .shell-badge { opacity: 0; transition: opacity 0.2s; }

/* ===== ice：冰塊 ===== */
#screen-place .spot-wrap .ice-cover { position: absolute; inset: -10%; width: 120%; height: 120%; border: 0; background: none; cursor: pointer; z-index: 4; pointer-events: auto; display: grid; place-items: center; padding: 0; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
#screen-place .spot-wrap .ice-cover .ice-block-img, #screen-place .spot-wrap .ice-cover .prop-em { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; filter: drop-shadow(0 12px 14px rgba(20, 70, 120, 0.35)) drop-shadow(0 0 10px rgba(180, 235, 255, 0.55)); animation: iceFloat 3s ease-in-out infinite; }
#screen-place .spot-wrap .ice-cover .prop-em { font-size: 74px; display: grid; place-items: center; }
@keyframes iceFloat { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-6px) scale(1.02); } }
#screen-place .spot-wrap .ice-cover .crack-lines { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.2s; }
#screen-place .spot-wrap .ice-cover .crack-lines i { position: absolute; display: block; background: rgba(255, 255, 255, 0.92); border-radius: 2px; filter: drop-shadow(0 0 4px rgba(160, 225, 255, 0.9)); transform-origin: center; }
#screen-place .spot-wrap .ice-cover .crack-lines i:nth-child(1) { left: 46%; top: 18%; width: 3px; height: 30%; transform: rotate(32deg); }
#screen-place .spot-wrap .ice-cover .crack-lines i:nth-child(2) { left: 40%; top: 44%; width: 3px; height: 26%; transform: rotate(-44deg); }
#screen-place .spot-wrap .ice-cover .crack-lines i:nth-child(3) { left: 52%; top: 54%; width: 3px; height: 24%; transform: rotate(20deg); }
#screen-place .spot-wrap .ice-cover.crack-1 .crack-lines { opacity: 0.75; }
#screen-place .spot-wrap .ice-cover.crack-1 .crack-lines i:nth-child(1) { opacity: 1; }
#screen-place .spot-wrap .ice-cover.crack-1 .crack-lines i:nth-child(2), #screen-place .spot-wrap .ice-cover.crack-1 .crack-lines i:nth-child(3) { opacity: 0; }
#screen-place .spot-wrap .ice-cover.crack-2 .crack-lines { opacity: 0.9; }
#screen-place .spot-wrap .ice-cover.crack-2 .crack-lines i:nth-child(3) { opacity: 0; }
#screen-place .spot-wrap .ice-cover.crack-3 .crack-lines { opacity: 1; }
#screen-place .spot-wrap .ice-cover.hit-now { animation: iceShake 0.24s; }
@keyframes iceShake { 0%, 100% { transform: translate(0, 0) rotate(0deg); } 25% { transform: translate(-4%, 0) rotate(-3deg); } 50% { transform: translate(4%, 0) rotate(3deg); } 75% { transform: translate(-3%, 0) rotate(-2deg); } }
#screen-place .spot-wrap.freezing .shadow-spot { opacity: 1; }
#screen-place .spot-wrap.revealed .ice-cover { display: none; }
#screen-place .spot-wrap.mode-ice .shadow-spot { opacity: 0.85; }
#screen-place .spot-wrap.mode-ice.revealed .shadow-spot { opacity: 1; }

/* ===== egg：恐龍蛋 ===== */
#screen-place .spot-wrap .egg-cover { position: absolute; inset: -8%; width: 116%; height: 116%; border: 0; background: none; cursor: pointer; z-index: 4; pointer-events: auto; display: grid; place-items: center; padding: 0; -webkit-tap-highlight-color: transparent; touch-action: manipulation; animation: eggIdle 2.6s ease-in-out infinite; transform-origin: 50% 90%; }
#screen-place .spot-wrap .egg-cover .egg-img, #screen-place .spot-wrap .egg-cover .prop-em { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; filter: drop-shadow(0 10px 14px rgba(70, 40, 10, 0.35)); }
#screen-place .spot-wrap .egg-cover .prop-em { font-size: 78px; display: grid; place-items: center; }
@keyframes eggIdle { 0%, 100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg); } }
#screen-place .spot-wrap .egg-cover .egg-cracks { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.2s; }
#screen-place .spot-wrap .egg-cover .egg-cracks i { position: absolute; display: block; width: 3px; background: rgba(70, 40, 20, 0.85); border-radius: 2px; }
#screen-place .spot-wrap .egg-cover .egg-cracks i:nth-child(1) { left: 47%; top: 30%; height: 22%; transform: rotate(28deg); }
#screen-place .spot-wrap .egg-cover .egg-cracks i:nth-child(2) { left: 42%; top: 50%; height: 20%; transform: rotate(-38deg); }
#screen-place .spot-wrap .egg-cover .egg-cracks i:nth-child(3) { left: 53%; top: 58%; height: 18%; transform: rotate(16deg); }
#screen-place .spot-wrap .egg-cover.wobble-1 { animation: eggWobble 0.5s ease-in-out 1; }
#screen-place .spot-wrap .egg-cover.wobble-1 .egg-cracks { opacity: 0.7; }
#screen-place .spot-wrap .egg-cover.wobble-1 .egg-cracks i:nth-child(1) { opacity: 1; }
#screen-place .spot-wrap .egg-cover.wobble-1 .egg-cracks i:nth-child(2), #screen-place .spot-wrap .egg-cover.wobble-1 .egg-cracks i:nth-child(3) { opacity: 0; }
#screen-place .spot-wrap .egg-cover.wobble-2 { animation: eggWobble 0.32s ease-in-out infinite; }
#screen-place .spot-wrap .egg-cover.wobble-2 .egg-cracks { opacity: 0.9; }
#screen-place .spot-wrap .egg-cover.wobble-2 .egg-cracks i:nth-child(3) { opacity: 0; }
#screen-place .spot-wrap .egg-cover.wobble-3 { animation: eggWobble 0.2s ease-in-out infinite; }
#screen-place .spot-wrap .egg-cover.wobble-3 .egg-cracks { opacity: 1; }
@keyframes eggWobble { 0%, 100% { transform: rotate(-6deg); } 25% { transform: rotate(6deg); } 50% { transform: rotate(-5deg); } 75% { transform: rotate(5deg); } }
#screen-place .spot-wrap.mode-egg:not(.revealed) .shadow-spot { opacity: 0; }
#screen-place .spot-wrap.mode-egg.revealed .shadow-spot { opacity: 1; }
#screen-place .spot-wrap.revealed .egg-cover { display: none; }

/* ===== shake：草叢／草堆遮擋 ===== */
#screen-place .spot-wrap .shake-prop { position: absolute; left: 50%; bottom: -6%; width: 128%; height: 96%; transform: translateX(-50%); border: 0; background: none; cursor: pointer; z-index: 4; display: grid; place-items: end center; padding: 0; pointer-events: auto; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
#screen-place .spot-wrap .shake-prop .shake-prop-img, #screen-place .spot-wrap .shake-prop .prop-em { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none; filter: drop-shadow(0 -4px 8px rgba(0, 0, 0, 0.25)); }
#screen-place .spot-wrap .shake-prop .prop-em { font-size: 76px; display: grid; place-items: center; }
#screen-place .spot-wrap .shake-prop.shaking { animation: propShake 0.46s; }
@keyframes propShake { 0%, 100% { transform: translateX(-50%) rotate(0deg); } 18% { transform: translateX(-52%) rotate(-5deg); } 36% { transform: translateX(-48%) rotate(5deg); } 54% { transform: translateX(-51%) rotate(-4deg); } 72% { transform: translateX(-49%) rotate(3deg); } }
#screen-place .spot-wrap .shake-prop.popping { animation: propPop 0.22s ease-in forwards; }
@keyframes propPop { to { transform: translateX(-50%) scale(0.4); opacity: 0; } }
#screen-place .spot-wrap.mode-shake .shadow-spot { transform: translateY(14%) scale(0.94) rotate(var(--rot, 0deg)); opacity: 0.42; }
#screen-place .spot-wrap.mode-shake .shadow-spot::before { opacity: 0.18; }
#screen-place .spot-wrap.mode-shake.revealed .shadow-spot { transform: translateY(0) scale(1.02) rotate(var(--rot, 0deg)); opacity: 1; }
#screen-place .spot-wrap.mode-shake.revealed .shadow-spot::before { opacity: 0.95; }
#screen-place .spot-wrap.mode-shake.revealed .sp-badge { opacity: 1; }

/* ===== flashlight：海底手電筒 ===== */
#screen-place .flashlight-mask { position: absolute; inset: 0; z-index: 12; pointer-events: none; transition: opacity 0.3s; background: radial-gradient(circle 135px at var(--fx, 50%) var(--fy, 60%), rgba(4, 28, 62, 0) 0%, rgba(4, 28, 62, 0.1) 55%, rgba(6, 26, 58, 0.72) 74%, rgba(4, 20, 46, 0.9) 100%); }
#screen-place .flashlight-glow { position: absolute; width: 270px; height: 270px; margin: -135px 0 0 -135px; border-radius: 50%; pointer-events: none; z-index: 11; background: radial-gradient(circle, rgba(255, 245, 200, 0.35) 0%, rgba(255, 245, 200, 0.14) 40%, rgba(255, 245, 200, 0) 70%); mix-blend-mode: screen; }
#screen-place .spot-wrap.mode-flashlight .shadow-spot { opacity: 0.62; transform: translateY(0) scale(1) rotate(var(--rot, 0deg)); }
#screen-place .spot-wrap.mode-flashlight.lit .shadow-spot { opacity: 1; transform: scale(1.06) rotate(var(--rot, 0deg)); }
#screen-place .spot-wrap.mode-flashlight.lit .shadow-spot::before { opacity: 0.95; border-style: solid; }
#screen-place .spot-wrap.mode-flashlight.lit .sp-badge { opacity: 1; }
#screen-place .spot-wrap.mode-flashlight .shadow-spot::after { content: ""; position: absolute; inset: -12px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 245, 190, 0.34), rgba(180, 235, 255, 0.18) 55%, transparent 72%); opacity: 0; transition: opacity 0.3s; pointer-events: none; }
#screen-place .spot-wrap.mode-flashlight.lit .shadow-spot::after { opacity: 1; animation: litShimmer 1.6s ease-in-out infinite; }
@keyframes litShimmer { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
#screen-place .spot-wrap.lit-pop { animation: spotShakeV3 0.42s; }
#screen-place .spot-wrap.shake-hint { animation: spotShakeV3 0.42s; }
@keyframes spotShakeV3 { 0%, 100% { transform: translate(-50%, -50%) rotate(0deg); } 20% { transform: translate(-52%, -50%) rotate(-3deg); } 40% { transform: translate(-48%, -50%) rotate(3deg); } 60% { transform: translate(-51%, -50%) rotate(-2deg); } 80% { transform: translate(-49%, -50%) rotate(2deg); } }
#screen-place .spot-bubble { position: absolute; z-index: 13; transform: translate(-50%, -50%); font-size: 22px; line-height: 1; pointer-events: none; opacity: 0.75; animation: bubbleHint 2.6s ease-in-out infinite; animation-delay: var(--bdelay, 0s); }
#screen-place .spot-bubble.pop { animation: bubblePop 0.5s ease-out; }
@keyframes bubbleHint { 0%, 100% { transform: translate(-50%, -40%) scale(0.9); opacity: 0.4; } 50% { transform: translate(-50%, -95%) scale(1.12); opacity: 0.95; } }
@keyframes bubblePop { 0% { transform: translate(-50%, -50%) scale(1); opacity: 1; } 100% { transform: translate(-50%, -120%) scale(1.6); opacity: 0; } }

/* ===== float：沿用 games.css 原本嘅浮水樣式，呢度只補 ripple keyframe 參照 ===== */
@keyframes rippleOut { 0% { transform: translateX(-50%) scale(0.5); opacity: 0; } 25% { opacity: 0.8; } 100% { transform: translateX(-50%) scale(1.25); opacity: 0; } }

/* ===== 玩法控制列 ===== */
#screen-place .place-controls { position: absolute; left: 50%; bottom: calc(96px + var(--safe-b)); transform: translateX(-50%); z-index: 8; pointer-events: none; }
#screen-place .place-controls .pc-badge { display: inline-block; background: rgba(20, 12, 40, 0.5); color: #fff; font-size: 13px; font-weight: 800; padding: 6px 14px; border-radius: 999px; backdrop-filter: blur(6px); white-space: nowrap; }
`;
    (document.head || document.documentElement).appendChild(st);
  }
  injectStyle();

  /* 每局嘅動態清理（listeners、timers、root 節點） */
  let cleanupFns = [];

  function addCleanup(fn) { cleanupFns.push(fn); }
  function runCleanup() {
    cleanupFns.forEach((fn) => { try { fn(); } catch (e) {} });
    cleanupFns = [];
  }
  /* 全域追蹤嘅 timeout（離場一次清晒） */
  let pendingTimers = [];
  function trackTimer(id) { pendingTimers.push(id); return id; }
  function clearTimers() {
    pendingTimers.forEach((id) => { clearTimeout(id); clearInterval(id); });
    pendingTimers = [];
  }
  function setTimer(fn, ms) { return trackTimer(setTimeout(fn, ms)); }

  /* 清理某個 spot 自己嘅 timeout */
  function clearSpotTimers(spot) {
    if (!spot) return;
    (spot._timers || []).forEach((t) => { clearTimeout(t); clearInterval(t); });
    spot._timers = [];
  }
  function later(spot, fn, ms) {
    const t = setTimeout(fn, ms);
    (spot._timers = spot._timers || []).push(t);
    return t;
  }
  /* 留底：之後有需要喺 spot 層面加延時先用 */

  /* 移除節點（Element.remove() 喺舊瀏覽器可能冇 → fallback） */
  function removeEl(el) {
    if (!el) return;
    try {
      if (el.parentNode) el.parentNode.removeChild(el);
      else if (el.remove) el.remove();
    } catch (e) {}
  }
  /* 撳一下嘅震動回饋（唔會 throw） */
  function haptic() { try { C.haptic(); } catch (e) {} }
  function play(key) {
    if (!key) return;
    try { const a = A(); if (a && a.play) a.play(key); } catch (e) {}
  }
  function sfx(name) {
    try { const a = A(); if (a && typeof a[name] === 'function') a[name](); } catch (e) {}
  }
  function setHint(text) {
    const h = $('#place-hint');
    if (h) h.textContent = zhText(text);
  }

  /* ------------------------------------------------------------ 地圖 */
  function renderMap() {
    const grid = $('#map-grid');
    if (!grid) return;
    grid.className = 'map-path-wrap';
    grid.innerHTML = '';
    // 繪本感蜿蜒小徑 SVG（視覺導引 10 大生態）
    const trail = document.createElement('div');
    trail.className = 'map-trail-bg';
    trail.innerHTML = `<svg viewBox="0 0 360 720" preserveAspectRatio="none" class="map-trail-svg" aria-hidden="true">
      <path class="trail-line" d="M84 48 C 268 96, 300 168, 252 236 S 70 316, 92 392 S 286 470, 240 548 S 70 632, 258 694" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="10" stroke-dasharray="12 14" stroke-linecap="round"/>
    </svg>`;
    grid.appendChild(trail);
    const listWrap = document.createElement('div');
    listWrap.className = 'map-grid map-nodes';
    LOC.forEach((l, idx) => {
      const list = ANIMALS.filter((a) => a.loc === l.id);
      const got = list.filter((a) => C.state.progress.collected[a.id]).length;
      const doneAll = list.length > 0 && got === list.length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-card map-node theme-' + l.theme + (idx % 2 === 1 ? ' offset-r' : '');
      btn.innerHTML = `
        <span class="mc-emoji">${esc(l.emoji || '📍')}</span>
        <span class="mc-zh">${esc(C.placeName(l))}</span>
        <span class="mc-en">${esc(C.zh(l.en || ''))}</span>
        <div class="mc-count">${got}/${list.length}</div>
        <div class="mc-prog"><i style="width:${Math.round((got / Math.max(1, list.length)) * 100)}%"></i></div>
        ${doneAll ? '<span class="mc-done">🌟</span>' : ''}`;
      btn.addEventListener('click', () => {
        haptic();
        sfx('pop');
        enterPlace(l.id);
      });
      listWrap.appendChild(btn);
    });
    grid.appendChild(listWrap);
  }

  /* ------------------------------------------------------------ 生態氛圍粒子 */
  function buildBiomeFx(theme) {
    const fx = document.createElement('div');
    fx.className = 'biome-fx biome-fx-' + theme;
    fx.setAttribute('aria-hidden', 'true');
    const count = theme === 'snow' || theme === 'underwater' ? 14 : 10;
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      const left = rndInt(3, 96);
      const dur = rnd(4.5, 9.5).toFixed(2);
      const delay = rnd(0, 4.5).toFixed(2);
      s.style.left = left + '%';
      s.style.animationDuration = dur + 's';
      s.style.animationDelay = delay + 's';
      s.style.setProperty('--d', dur + 's');
      s.style.setProperty('--dl', delay + 's');
      if (theme === 'snow') {
        s.className = 'fx-snow';
        s.textContent = i % 3 === 0 ? '❄' : '•';
      } else if (theme === 'underwater' || theme === 'sea' || theme === 'river') {
        s.className = 'fx-bubble';
        const sz = rndInt(8, 20);
        s.style.width = sz + 'px';
        s.style.height = sz + 'px';
      } else if (theme === 'forest' || theme === 'grass' || theme === 'farm' || theme === 'dino') {
        s.className = i % 2 === 0 ? 'fx-leaf' : 'fx-spark';
        if (i % 2 === 0) {
          s.textContent = theme === 'forest' ? '🍃' : theme === 'grass' ? '🌾' : theme === 'farm' ? '🌾' : '🌿';
        }
      } else {
        s.className = 'fx-spark';
        s.style.top = rndInt(8, 72) + '%';
      }
      fx.appendChild(s);
    }
    return fx;
  }

  /* ------------------------------------------------------------ 場景裝飾 */
  function decoFor(loc) {
    const d = document.createElement('div');
    d.className = 'deco ' + loc.theme;
    const add = (html) => { d.insertAdjacentHTML('beforeend', html); };
    switch (loc.id) {
      case 'beach':
        add('<div class="beach-sky"></div><div class="beach-sun"></div><div class="beach-sea"></div><div class="beach-sand"></div>');
        add('<div class="palm" style="left:6%;bottom:46%"></div>');
        add('<div class="palm" style="right:9%;bottom:48%;transform:scale(.8) rotate(8deg)"></div>');
        break;
      case 'sea':
        add('<div class="sea-sun"></div>');
        for (let i = 0; i < 5; i++) add(`<div class="sea-wave" style="top:${18 + i * 15}%;opacity:${0.12 + i * 0.04}"></div>`);
        add('<div class="sea-boat" style="left:auto;right:10%;bottom:62%;transform:scale(.8)">' + svgBoat() + '</div>');
        break;
      case 'underwater':
        for (let i = 0; i < 4; i++) add(`<div class="uw-ray" style="left:${10 + i * 24}%;animation-delay:${i * 0.7}s"></div>`);
        add('<div class="uw-sand"></div>');
        for (let i = 0; i < 7; i++) add(`<div class="uw-bubble" style="left:${rndInt(5, 92)}%;bottom:${rndInt(5, 30)}%;width:${rndInt(7, 16)}px;height:${rndInt(7, 16)}px;animation-duration:${rnd(5, 10)}s;animation-delay:${rnd(0, 5)}s"></div>`);
        for (let i = 0; i < 5; i++) add(`<div class="uw-weed" style="left:${5 + i * 22}%;animation-delay:${i * 0.4}s"></div>`);
        break;
      case 'river':
        add('<div class="river-water"></div><div class="river-bank"></div>');
        add('<div class="river-tree" style="left:6%;bottom:14%"><i></i><b></b></div>');
        add('<div class="river-tree" style="right:8%;bottom:15%;transform:scale(.8)"><i></i><b></b></div>');
        for (let i = 0; i < 7; i++) add(`<div class="reed" style="left:${rndInt(4, 92)}%;height:${rndInt(60, 110)}px;animation-delay:${rnd(0, 2)}s"></div>`);
        break;
      case 'forest':
        add('<div class="forest-ground"></div>');
        for (let i = 0; i < 5; i++) add(`<div class="forest-tree" style="left:${-4 + i * 24}%;bottom:${rndInt(8, 16)}%;transform:scale(${rnd(0.7, 1.15)})"><i></i><b></b><b></b><b></b></div>`);
        for (let i = 0; i < 9; i++) add(`<div class="firefly" style="left:${rndInt(5, 92)}%;top:${rndInt(10, 70)}%;animation-delay:${rnd(0, 4)}s"></div>`);
        break;
      case 'grass':
        add('<div class="grass-sun"></div>');
        add('<div class="grass-hill" style="bottom:26%;height:22%"></div>');
        add('<div class="grass-hill" style="bottom:0;height:24%;background:#a8991f"></div>');
        add('<div class="acacia" style="left:8%"><i></i><b></b></div>');
        add('<div class="acacia" style="right:10%;transform:scale(.75)"><i></i><b></b></div>');
        break;
      case 'desert':
        add('<div class="desert-sun"></div>');
        add('<div class="dune" style="bottom:24%"></div>');
        add('<div class="dune" style="bottom:0;background:linear-gradient(180deg,#e8a45c,#c9762e)"></div>');
        add('<div class="cactus" style="left:12%;bottom:24%"></div>');
        add('<div class="cactus" style="right:16%;bottom:20%;transform:scale(.7)"></div>');
        break;
      case 'snow':
        add('<div class="aurora"></div>');
        for (let i = 0; i < 8; i++) add(`<div class="snow-star" style="left:${rndInt(4, 94)}%;top:${rndInt(4, 50)}%;animation-delay:${rnd(0, 3)}s">✦</div>`);
        add('<div class="snow-hill" style="bottom:22%"></div>');
        add('<div class="snow-hill" style="bottom:0;background:linear-gradient(180deg,#fff,#e6f2fa)"></div>');
        add('<div class="snow-pine" style="left:10%;bottom:20%"><i></i><b></b><b></b></div>');
        add('<div class="snow-pine" style="right:12%;bottom:22%;transform:scale(.8)"><i></i><b></b><b></b></div>');
        break;
      case 'dino':
        add('<div class="dino-ground"></div>');
        add('<div class="dino-volcano" style="left:62%;bottom:24%"></div>');
        for (let i = 0; i < 4; i++) add(`<div class="dino-fern" style="left:${rndInt(4, 86)}%;bottom:${rndInt(10, 26)}%;transform:scale(${rnd(0.7, 1.1)});animation-delay:${rnd(0, 2)}s">🌿</div>`);
        for (let i = 0; i < 3; i++) add(`<div class="dino-rock" style="left:${rndInt(8, 84)}%;bottom:${rndInt(6, 18)}%">🪨</div>`);
        break;
      case 'farm':
        add('<div class="farm-sky"></div><div class="farm-sun"></div>');
        add('<div class="farm-hill" style="bottom:26%;height:20%"></div>');
        add('<div class="farm-field" style="bottom:0"></div>');
        add('<div class="farm-barn" style="left:6%;bottom:20%"></div>');
        for (let i = 0; i < 5; i++) add(`<div class="farm-fence" style="left:${52 + i * 10}%;bottom:22%"><i></i><b></b></div>`);
        add('<div class="farm-windmill" style="right:10%;bottom:26%"><i></i></div>');
        break;
    }
    return d;
  }

  function svgBoat() {
    return `<svg width="110" height="80" viewBox="0 0 110 80" aria-hidden="true"><path d="M10 52 h90 l-12 22 q-4 6 -12 6 h-42 q-8 0 -12 -6 Z" fill="#ff6b35"/><rect x="52" y="6" width="6" height="46" fill="#8a5a2b"/><path d="M58 10 l34 42 h-34 Z" fill="#fff8e7"/><path d="M50 10 l-30 42 h30 Z" fill="#aaccff"/></svg>`;
  }

  /* ------------------------------------------------------------ 玩樂點佈局 */
  function shadowSlots(n, mode) {
    const common = {
      3: [[24, 62], [76, 64], [50, 82]],
      4: [[23, 60], [77, 62], [27, 80], [73, 82]],
      5: [[20, 58], [50, 56], [80, 58], [31, 78], [69, 80]],
    };
    const layouts = {
      dig: common,
      ice: common,
      shake: {
        3: [[26, 60], [74, 62], [50, 80]],
        4: [[24, 58], [76, 60], [28, 78], [72, 80]],
        5: [[20, 56], [50, 54], [80, 57], [31, 78], [69, 80]],
      },
      egg: {
        3: [[24, 64], [76, 65], [50, 82]],
        4: [[23, 62], [77, 64], [27, 80], [73, 82]],
        5: [[20, 60], [50, 57], [80, 60], [31, 79], [69, 81]],
      },
      flashlight: {
        3: [[25, 54], [75, 56], [50, 74]],
        4: [[24, 52], [76, 54], [27, 72], [73, 74]],
        5: [[20, 50], [50, 46], [80, 52], [31, 72], [69, 74]],
      },
      float: {
        3: [[25, 50], [75, 53], [50, 68]],
        4: [[24, 48], [76, 51], [27, 67], [73, 69]],
        5: [[20, 47], [50, 45], [80, 48], [31, 66], [69, 68]],
      },
    };
    const set = (layouts[mode] || layouts.dig)[n] || (layouts[mode] || layouts.dig)[4];
    return set.map(([x, y]) => {
      const jx = rnd(-3, 3), jy = rnd(-2.5, 2.5);
      return { x: clamp(x + jx, 14, 86), y: clamp(y + jy, 40, 84) };
    });
  }

  function spawnSpots(loc) {
    const pool = ANIMALS.filter((a) => a.loc === loc.id);
    if (!pool.length) return [];
    const count = clamp(rndInt(3, 5), 3, Math.max(3, pool.length));
    const weighted = [];
    pool.forEach((a) => {
      const w = a.rarity === 4 ? 1 : a.rarity === 3 ? 2 : a.rarity === 2 ? 4 : 6;
      for (let i = 0; i < w; i++) weighted.push(a);
    });
    const chosen = [];
    let guard = 0;
    while (chosen.length < count && guard++ < 200) {
      const a = pick(weighted);
      if (!chosen.find((x) => x.id === a.id)) chosen.push(a);
    }
    while (chosen.length < count && guard++ < 400) {
      const a = pick(pool);
      if (!chosen.find((x) => x.id === a.id)) chosen.push(a);
    }
    const mode = MODE[loc.id] || 'dig';
    const slots = shuffle(shadowSlots(chosen.length, mode));
    return chosen.map((a, i) => ({
      animal: a,
      found: false,
      visited: false,
      peeking: false,
      revealed: false,
      x: slots[i].x,
      y: slots[i].y,
      size: clamp(92 + a.size * 54, 100, 178),
      rot: rndInt(-8, 8),
      _timers: [],
    }));
  }

  function enterPlace(locId) {
    const loc = LOC.find((l) => l.id === locId);
    if (!loc) return;
    clearTimers();
    runCleanup();
    clearAllTimers();
    Explore.location = loc;
    Explore.mode = MODE[loc.id] || 'dig';
    Explore.session = { spots: spawnSpots(loc), foundCount: 0, total: 0 };
    Explore.session.total = Explore.session.spots.length;
    C.go('place');
  }

  /* ------------------------------------------------------------ 畫面 */
  let wipe = null;        // dig 用嘅刮刮卡
  let flashlight = null;  // flashlight 用嘅遮罩
  let placeRoot = null;   // 每局場景根容器（之後 remove 清走）
  let modeControls = null; // 底部玩法控制（例如敲冰／敲蛋提示）

  function ensurePlaceRoot(scene) {
    const old = scene.querySelector('.place-root');
    if (old) removeEl(old);
    const root = document.createElement('div');
    root.className = 'place-root';
    scene.appendChild(root);
    placeRoot = root;
    addCleanup(() => removeEl(root));
    return root;
  }

  /* 場景背景：真背景圖（有就用）＋ 漸變 fallback */
  function applySceneBg(scene, loc) {
    scene.style.background = THEME_BG[loc.theme] || THEME_BG.beach;
    if (!SMALL_SCENE_IDS[loc.id]) {
      const url = 'assets/img/scenes/' + loc.id + '.jpg';
      const probe = new Image();
      probe.onload = () => {
        if (Explore.location === loc && scene) {
          scene.style.backgroundImage = "url('" + url + "')";
          scene.style.backgroundSize = 'cover';
          scene.style.backgroundPosition = 'center bottom';
          scene.style.backgroundRepeat = 'no-repeat';
        }
      };
      probe.src = url;
    }
  }

  function renderPlace() {
    const loc = Explore.location;
    if (!loc) return;
    const scene = $('#place-scene');
    if (!scene) return;
    scene.className = 'scene theme-' + loc.theme;
    scene.style.position = 'absolute';
    clearTimers();
    runCleanup();
    if (wipe) { wipe.destroy(); wipe = null; }
    if (flashlight) { flashlight.destroy(); flashlight = null; }

    applySceneBg(scene, loc);

    // 背景 + 輕量 CSS 氛圍粒子
    const deco = $('#place-deco');
    if (deco) {
      deco.innerHTML = '';
      deco.appendChild(decoFor(loc));
      deco.appendChild(buildBiomeFx(loc.theme));
    }
    const nameEl = $('#place-name');
    if (nameEl) nameEl.textContent = C.placeName(loc);
    updatePlaceCount();

    const mode = Explore.mode;
    const session = Explore.session;
    const allDone = session.spots.length > 0 && session.spots.every((s) => s.visited);

    // 影子層
    const layer = $('#place-shadows');
    if (!layer) return;
    layer.innerHTML = '';
    layer.className = 'scene-shadows mode-' + mode;

    // 前景層（水面／遮罩／玩法控制）
    let fg = $('#place-fg');
    if (!fg) {
      fg = document.createElement('div');
      fg.id = 'place-fg';
      fg.className = 'scene-fg';
      scene.appendChild(fg);
    }
    fg.innerHTML = '';
    fg.className = 'scene-fg mode-' + mode;

    ensurePlaceRoot(scene);

    // 清理舊嘅玩法控制
    if (modeControls) { removeEl(modeControls); modeControls = null; }

    if (allDone) {
      renderVisitedOnly(layer);
      setHint('呢度嘅動物都搵晒啦！');
      setTimer(showPlaceDone, 700);
      return;
    }

    if (mode === 'float') {
      const wl = document.createElement('div');
      wl.className = 'water-front';
      fg.appendChild(wl);
    }

    // 建立每個位
    session.spots.forEach((spot) => {
      if (spot.visited) {
        renderVisitedSpot(layer, spot);
        return;
      }
      buildSpot(layer, spot, mode, loc);
    });

    // 玩法初始化
    if (mode === 'dig') {
      makeWipe(Explore.session.spots);
      mountShellBadges(Explore.session.spots);
      setHint(MODE_HINT.dig);
    } else if (mode === 'ice') {
      setHint(MODE_HINT.ice);
      buildModeControls('ice');
    } else if (mode === 'flashlight') {
      startFlashlight(fg, loc, Explore.session.spots);
      setHint(MODE_HINT.flashlight);
    } else if (mode === 'shake') {
      setHint(MODE_HINT.shake);
    } else if (mode === 'egg') {
      setHint(MODE_HINT.egg);
    } else if (mode === 'float') {
      setHint(MODE_HINT.float);
    } else {
      setHint(MODE_HINT[mode] || '');
    }

    setTimer(() => {
      play(C.phrase('find-shadow'));
      setTimer(() => play(modeVoice(mode)), 1500);
    }, 350);
    try { if (A().ambient) A().ambient(loc.theme); } catch (e) {}
  }

  /* 底部玩法控制列（例如冰塊／蛋嘅敲擊提示） */
  function buildModeControls(mode) {
    const scene = $('#place-scene');
    if (!scene) return;
    const bar = document.createElement('div');
    bar.className = 'place-controls mode-' + mode;
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = mode === 'ice'
      ? '<span class="pc-badge">🧊 敲冰塊</span>'
      : mode === 'egg'
        ? '<span class="pc-badge">🥚 敲恐龍蛋</span>'
        : '';
    scene.appendChild(bar);
    modeControls = bar;
    addCleanup(() => removeEl(bar));
  }

  /* 已餵過嘅動物：彩色留低 */
  function renderVisitedSpot(layer, spot) {
    const done = document.createElement('div');
    done.className = 'shadow-spot visited r' + spot.animal.rarity;
    done.style.left = spot.x + '%';
    done.style.top = spot.y + '%';
    done.style.setProperty('--sz', spot.size + 'px');
    done.style.setProperty('--rot', spot.rot + 'deg');
    done.innerHTML = '<span class="sp-art">' + window.Art.animal(spot.animal.id) + '</span>' +
      '<span class="sp-badge visited-badge">💕 ' + esc(C.animalName(spot.animal)) + '</span>';
    layer.appendChild(done);
    spot.el = done;
  }

  function renderVisitedOnly(layer) {
    Explore.session.spots.forEach((spot) => renderVisitedSpot(layer, spot));
  }

  /* 建立一個未有動物嘅位（影子 + 遮擋物） */
  function buildSpot(layer, spot, mode, loc) {
    const wrap = document.createElement('div');
    wrap.className = 'spot-wrap mode-' + mode + ' r' + spot.animal.rarity;
    wrap.style.left = spot.x + '%';
    wrap.style.top = spot.y + '%';
    wrap.style.setProperty('--sz', spot.size + 'px');
    wrap.style.setProperty('--rot', spot.rot + 'deg');

    const spotEl = document.createElement('button');
    spotEl.type = 'button';
    spotEl.className = 'shadow-spot r' + spot.animal.rarity + (mode === 'float' ? ' float' : '');
    spotEl.setAttribute('aria-label', '影子');
    spotEl.innerHTML = '<span class="sp-art">' + window.Art.animal(spot.animal.id, { shadow: true }) + '</span>' +
      (C.state.progress.collected[spot.animal.id] ? '' : '<span class="sp-badge new">NEW</span>');
    spotEl.addEventListener('click', (e) => {
      e.preventDefault();
      onSpotTap(spot);
    });
    wrap.appendChild(spotEl);

    if (mode === 'float') {
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      wrap.appendChild(ripple);
    }

    layer.appendChild(wrap);
    spot.el = spotEl;
    spot.wrap = wrap;

    if (mode === 'dig') {
      spotEl.classList.add('hidden-under');
      addShellBadge(wrap, spot);
    } else if (mode === 'ice') {
      addIceCover(wrap, spot);
    } else if (mode === 'shake') {
      addShakeProp(wrap, spot, loc);
    } else if (mode === 'egg') {
      addEggCover(wrap, spot);
    } else if (mode === 'float') {
      startFloatCycle(spot);
    }
  }

  /* ================================================================ dig */
  /* 沙堆上嘅閃亮貝殼貼紙（提示細路大力撥） */
  function addShellBadge(wrap, spot) {
    const badge = document.createElement('span');
    badge.className = 'shell-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.innerHTML = propImg('shell-mound.webp', 'shell-badge-img', '貝殼');
    wrap.appendChild(badge);
    spot.shellBadge = badge;
  }

  /* 貝殼貼紙要浮喺刮刮卡（canvas, z-index 7）上面先睇到 → 投影到 place-root */
  function mountShellBadges(spots) {
    const root = placeRoot;
    if (!root) return;
    (spots || []).forEach((spot, i) => {
      if (spot.visited || spot.found || !spot.shellBadge) return;
      const proj = document.createElement('div');
      proj.className = 'spot-wrap shell-bead mode-dig';
      proj.style.left = spot.x + '%';
      proj.style.top = spot.y + '%';
      proj.style.width = 'min(74px, 26vw)';
      proj.style.height = 'min(74px, 26vw)';
      proj.style.zIndex = '8';
      proj.style.pointerEvents = 'none';
      proj.setAttribute('aria-hidden', 'true');
      const badge = spot.shellBadge.cloneNode(true);
      badge.removeAttribute('aria-hidden');
      proj.appendChild(badge);
      root.appendChild(proj);
      spot.shellProj = proj;
      setTimer(() => { try { proj.classList.add('settle'); } catch (e) {} }, 900 + i * 120);
    });
  }

  function hideShellBadge(spot) {
    if (spot.shellBadge) {
      spot.shellBadge.classList.add('gone');
      const el = spot.shellBadge;
      setTimer(() => removeEl(el), 500);
      spot.shellBadge = null;
    }
    if (spot.shellProj) {
      const p = spot.shellProj;
      p.classList.add('gone');
      setTimer(() => removeEl(p), 460);
      spot.shellProj = null;
    }
  }

  /* ================================================================ ice */
  function addIceCover(wrap, spot) {
    const cover = document.createElement('button');
    cover.type = 'button';
    cover.className = 'ice-cover';
    cover.dataset.hp = '3';
    cover.setAttribute('aria-label', '冰塊');
    cover.innerHTML = propImg('ice-block.webp', 'ice-block-img', '冰塊') +
      '<span class="crack-lines"><i></i><i></i><i></i></span>';
    cover.addEventListener('click', (e) => {
      e.preventDefault();
      tapIce(spot);
    });
    wrap.appendChild(cover);
    spot.cover = cover;
    spot.hp = 3;
  }

  function tapIce(spot) {
    if (spot.found || spot.revealed || !spot.cover) return;
    const cover = spot.cover;
    spot.hp = Math.max(0, (spot.hp || 3) - 1);
    cover.dataset.hp = String(spot.hp);
    cover.classList.remove('crack-1', 'crack-2', 'crack-3');
    cover.classList.add('hit-now');
    setTimer(() => { try { cover.classList.remove('hit-now'); } catch (e) {} }, 240);
    haptic();
    if (spot.hp > 0) {
      cover.classList.add('crack-' + (3 - spot.hp));
      burstShards(spot, ['❄️', '✨', '🧊']);
      sfx('pop');
      return;
    }
    // 第 3 下：敲碎
    cover.classList.add('crack-3');
    sfx('star');
    burstShards(spot, ['❄️', '✨', '🧊', '⭐']);
    spot.wrap && spot.wrap.classList.add('freezing');
    setTimer(() => {
      spot.revealed = true;
      removeEl(cover);
      spot.cover = null;
      spot.wrap && spot.wrap.classList.remove('freezing');
      spot.wrap && spot.wrap.classList.add('revealed');
      spot.el && spot.el.classList.add('revealed');
      setHint('撳個影子，餵動物食嘢！');
      sfx('pop');
    }, 220);
  }

  /* ================================================================ egg */
  function addEggCover(wrap, spot) {
    const cover = document.createElement('button');
    cover.type = 'button';
    cover.className = 'egg-cover';
    cover.dataset.hp = '3';
    cover.setAttribute('aria-label', '恐龍蛋');
    cover.innerHTML = propImg('dino-egg.webp', 'egg-img', '恐龍蛋') +
      '<span class="egg-cracks"><i></i><i></i><i></i></span>';
    cover.addEventListener('click', (e) => {
      e.preventDefault();
      tapEgg(spot);
    });
    wrap.appendChild(cover);
    spot.cover = cover;
    spot.hp = 3;
  }

  function tapEgg(spot) {
    if (spot.found || spot.revealed || !spot.cover) return;
    const cover = spot.cover;
    spot.hp = Math.max(0, (spot.hp || 3) - 1);
    cover.dataset.hp = String(spot.hp);
    cover.classList.remove('wobble-1', 'wobble-2', 'wobble-3');
    cover.classList.add('wobble-now');
    setTimer(() => { try { cover.classList.remove('wobble-now'); } catch (e) {} }, 300);
    haptic();
    if (spot.hp > 0) {
      cover.classList.add('wobble-' + (3 - spot.hp));
      sfx('pop');
      burstShards(spot, ['🥚', '✨']);
      return;
    }
    // 第 3 下：孵出恐龍
    cover.classList.add('wobble-3');
    sfx('fanfare');
    burstShards(spot, ['🥚', '✨', '🎉', '⭐']);
    spot.wrap && spot.wrap.classList.add('hatching');
    setTimer(() => {
      spot.revealed = true;
      removeEl(cover);
      spot.cover = null;
      spot.wrap && spot.wrap.classList.remove('hatching');
      spot.wrap && spot.wrap.classList.add('revealed', 'peeking');
      spot.el && spot.el.classList.add('revealed', 'peeking');
      setHint('恐龍出嚟啦！撳佢餵嘢食啦！');
      sfx('star');
    }, 260);
  }

  /* ================================================================ shake */
  const SHAKE_PROP = {
    forest: { img: 'bush.webp', emoji: '🌳' },
    grass: { img: 'grass-tuft.webp', emoji: '🌾' },
    farm: { img: 'haystack.webp', emoji: '🧺' },
  };
  const SHAKE_SCATTER = {
    forest: ['🍃', '✨'],
    grass: ['🌾', '✨'],
    farm: ['🌾', '✨', '🐤'],
  };

  function addShakeProp(wrap, spot, loc) {
    const entry = SHAKE_PROP[loc.id] || SHAKE_PROP.forest;
    const prop = document.createElement('button');
    prop.type = 'button';
    prop.className = 'shake-prop';
    prop.setAttribute('aria-label', zhText(MODE_HINT.shake));
    prop.innerHTML = propImg(entry.img, 'shake-prop-img', entry.emoji);
    prop.addEventListener('click', (e) => {
      e.preventDefault();
      tapShakeProp(spot);
    });
    wrap.appendChild(prop);
    spot.prop = prop;
    spot.shakeCount = 0;
  }

  function tapShakeProp(spot) {
    if (spot.found || spot.revealed || !spot.prop) return;
    spot.shakeCount = (spot.shakeCount || 0) + 1;
    haptic();
    sfx('whoosh');
    sfx('pop');
    const prop = spot.prop;
    prop.classList.remove('shaking');
    void prop.offsetWidth; // reflow 重播動畫
    prop.classList.add('shaking');
    setTimer(() => { try { prop.classList.remove('shaking'); } catch (e) {} }, 460);
    const loc = Explore.location || {};
    burstShards(spot, SHAKE_SCATTER[loc.id] || ['🍃', '✨']);
    if (spot.shakeCount >= 2) {
      // 2 下：遮擋物完全消失，動物出現
      spot.revealed = true;
      prop.classList.add('popping');
      setTimer(() => {
        removeEl(prop);
        spot.prop = null;
        spot.wrap && spot.wrap.classList.add('revealed');
        spot.el && spot.el.classList.add('revealed');
        setHint('搵到喇！撳佢餵動物食嘢！');
        sfx('star');
      }, 200);
    }
  }

  /* ================================================================ float */
  function startFloatCycle(spot) {
    clearSpotTimers(spot);
    spot._cycle = setTimeout(() => comeUp(spot, true), rndInt(600, 1600));
    (spot._timers = spot._timers || []).push(spot._cycle);
  }

  function comeUp(spot, isFloat, fromTap) {
    if (!spot || spot.visited || spot.found || !spot.el) return;
    if (spot.peeking) return;
    spot.peeking = true;
    spot.el.classList.add('peeking');
    if (spot.wrap) spot.wrap.classList.add('peeking');
    if (fromTap) {
      sfx('bubblePop');
      burstShards(spot, ['🫧', '🫧', '✨']);
    } else if (Math.random() < 0.45) {
      sfx('tick');
    }
    spot._cycle = setTimeout(() => goDown(spot, isFloat), rndInt(1700, 2600));
    (spot._timers = spot._timers || []).push(spot._cycle);
  }

  function goDown(spot, isFloat) {
    if (!spot || spot.visited || spot.found || !spot.el) return;
    spot.peeking = false;
    spot.el.classList.remove('peeking');
    if (spot.wrap) spot.wrap.classList.remove('peeking');
    spot._cycle = setTimeout(() => comeUp(spot, isFloat), rndInt(900, 1700));
    (spot._timers = spot._timers || []).push(spot._cycle);
  }

  /* ================================================================ flashlight */
  function startFlashlight(fg, loc, spots) {
    // 可愛微弱泡泡，浮喺每個未搵到嘅位上面
    spots.forEach((spot) => {
      if (spot.visited || spot.found) return;
      const hintBubble = document.createElement('span');
      hintBubble.className = 'spot-bubble';
      hintBubble.setAttribute('aria-hidden', 'true');
      hintBubble.style.left = spot.x + '%';
      hintBubble.style.top = spot.y + '%';
      hintBubble.style.setProperty('--bdelay', rnd(0, 2.4).toFixed(2) + 's');
      hintBubble.textContent = '🫧';
      fg.appendChild(hintBubble);
      spot.bubbleEl = hintBubble;
      addCleanup(() => removeEl(hintBubble));
    });

    // 遮罩本體（CSS radial-gradient，用 --fx / --fy 控制 spotlight）
    const mask = document.createElement('div');
    mask.id = 'place-flashlight-mask';
    mask.className = 'flashlight-mask';
    mask.style.setProperty('--fx', '50%');
    mask.style.setProperty('--fy', '60%');
    fg.appendChild(mask);

    // 暖色光暈（跟住游標）
    const glow = document.createElement('div');
    glow.className = 'flashlight-glow';
    glow.style.left = '50%';
    glow.style.top = '60%';
    fg.appendChild(glow);

    // 手指／滑鼠拖動：整個場景都可控制，唔怕遮住點擊
    const scene = $('#place-scene');
    const rect = () => (scene ? scene.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
    let dragging = false;

    const moveSpotlight = (clientX, clientY) => {
      const r = rect();
      const W = r.width || 1, H = r.height || 1;
      const x = clamp(clientX - r.left, 0, W);
      const y = clamp(clientY - r.top, 0, H);
      const px = (x / W) * 100;
      const py = (y / H) * 100;
      mask.style.setProperty('--fx', px.toFixed(2) + '%');
      mask.style.setProperty('--fy', py.toFixed(2) + '%');
      glow.style.left = x + 'px';
      glow.style.top = y + 'px';
      // 照亮附近嘅位
      (spots || []).forEach((spot) => {
        if (spot.visited || spot.found || !spot.el) return;
        const sx = (spot.x / 100) * W;
        const sy = (spot.y / 100) * H;
        const d = Math.hypot(x - sx, y - sy);
        if (d <= 115 && !spot.lit) {
          spot.lit = true;
          spot.el.classList.add('lit');
          if (spot.wrap) spot.wrap.classList.add('lit');
          sfx('bubblePop');
          hintFlashing(spot);
        }
      });
    };

    const onDown = (e) => {
      if (e.target && e.target.closest && e.target.closest('.spot-wrap')) {
        // 撳落位上面：唔拖光筒，但即刻照亮呢個位（細路一撳就見到）
        const w = e.target.closest('.spot-wrap');
        const r = rect();
        let sx = NaN, sy = NaN;
        const wr = w && w.getBoundingClientRect ? w.getBoundingClientRect() : null;
        if (wr && (wr.width || wr.height)) {
          sx = wr.left + wr.width / 2;
          sy = wr.top + wr.height / 2;
        }
        if (isNaN(sx) || isNaN(sy)) {
          sx = r.left + (parseFloat(w.style.left) / 100) * r.width;
          sy = r.top + (parseFloat(w.style.top) / 100) * r.height;
        }
        if (!isNaN(sx) && !isNaN(sy)) moveSpotlight(sx, sy);
        return;
      }
      dragging = true;
      moveSpotlight(e.clientX, e.clientY);
    };
    const onMove = (e) => {
      if (!dragging) {
        if (e.pointerType === 'mouse') moveSpotlight(e.clientX, e.clientY);
        return;
      }
      moveSpotlight(e.clientX, e.clientY);
      if (e.cancelable) e.preventDefault();
    };
    const onUp = () => { dragging = false; };

    const host = scene || fg;
    host.addEventListener('pointerdown', onDown);
    host.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    // 初始化：照中間偏下（統一由 rect() 計）
    const flash = () => {
      const r = rect();
      moveSpotlight(r.left + r.width * 0.5, r.top + r.height * 0.6);
    };
    setTimer(flash, 30);

    flashlight = {
      mask,
      glow,
      moveSpotlight,
      destroy() {
        host.removeEventListener('pointerdown', onDown);
        host.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        removeEl(mask);
        removeEl(glow);
      },
    };
    addCleanup(() => { if (flashlight) { flashlight.destroy(); flashlight = null; } });
  }

  function hintFlashing(spot) {
    if (!spot) return;
    if (spot.wrap) {
      spot.wrap.classList.add('lit-pop');
      setTimer(() => { try { spot.wrap && spot.wrap.classList.remove('lit-pop'); } catch (e) {} }, 700);
    }
    setHint('照到啦！撳佢餵動物食嘢！');
  }

  /* ------------------------------------------------------------ 通用小幫手 */
  function burstShards(spot, emojis) {
    const wrap = spot && spot.wrap;
    if (!wrap) return;
    const list = emojis && emojis.length ? emojis : ['✨'];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'burst-shard';
      s.textContent = list[i % list.length];
      const ang = (i / n) * Math.PI * 2 + rnd(-0.3, 0.3);
      s.style.setProperty('--sx', (Math.cos(ang) * rnd(40, 78)).toFixed(0) + 'px');
      s.style.setProperty('--sy', (Math.sin(ang) * rnd(40, 70) - 10).toFixed(0) + 'px');
      s.style.setProperty('--sr', rnd(-120, 120).toFixed(0) + 'deg');
      s.style.setProperty('--sd', rnd(0, 0.08).toFixed(2) + 's');
      s.style.fontSize = rndInt(14, 24) + 'px';
      wrap.appendChild(s);
      setTimeout(() => removeEl(s), 900);
    }
  }

  /* ------------------------------------------------------------ 撳點處理 */
  function onSpotTap(spot) {
    if (!spot || spot.found || spot.visited) return;
    const mode = Explore.mode;

    if (mode === 'float') {
      if (!spot.peeking) {
        // 溫柔提示：泡泡叫佢浮上嚟
        haptic();
        sfx('bubblePop');
        if (spot.bubbleEl) {
          spot.bubbleEl.classList.add('pop');
          setTimer(() => { try { spot.bubbleEl && spot.bubbleEl.classList.remove('pop'); } catch (e) {} }, 500);
        }
        burstShards(spot, ['🫧', '🫧', '✨']);
        comeUp(spot, true, true);
        setHint('吹泡泡叫佢浮上嚟！');
        return;
      }
      found(spot);
      return;
    }

    if (mode === 'ice' || mode === 'egg' || mode === 'shake') {
      if (!spot.revealed) {
        // 仲未揭開：溫柔提示（唔係懲罰）
        haptic();
        sfx('pop');
        const w = spot.wrap;
        if (w) {
          w.classList.remove('shake-hint');
          void w.offsetWidth;
          w.classList.add('shake-hint');
          setTimer(() => { try { w.classList.remove('shake-hint'); } catch (e) {} }, 460);
        }
        setHint(MODE_HINT[mode] || '');
        return;
      }
      found(spot);
      return;
    }

    if (mode === 'flashlight') {
      const scene = $('#place-scene');
      if (!spot.lit) {
        if (flashlight && scene) {
          const r = scene.getBoundingClientRect();
          flashlight.moveSpotlight(r.left + (spot.x / 100) * r.width, r.top + (spot.y / 100) * r.height);
        }
        haptic();
        sfx('bubblePop');
        setHint('照住個影子再撳佢啦！');
        return;
      }
      found(spot);
      return;
    }

    if (mode === 'dig') {
      if (spot.revealedWipe || spot.revealed) found(spot);
      return;
    }

    found(spot);
  }

  /* ------------------------------------------------------------ 搵到動物 */
  function found(spot) {
    if (!spot || spot.found) return;
    spot.found = true;
    spot.revealed = true;
    haptic();
    sfx('pop');
    if (spot.el) spot.el.classList.add('found');
    if (spot.wrap) spot.wrap.classList.add('found');
    setTimer(() => removeEl(spot.wrap), 640);
    if (Explore.session) {
      Explore.session.foundCount++;
      updatePlaceCount();
    }
    clearSpotTimers(spot);
    if (spot._cycle) { clearTimeout(spot._cycle); spot._cycle = null; }
    if (spot.bubbleEl) { removeEl(spot.bubbleEl); spot.bubbleEl = null; }
    setTimer(() => {
      if (window.Feed && window.Feed.start) window.Feed.start({ animal: spot.animal });
      else C.go('feed', { spot });
    }, 520);
  }

  function updatePlaceCount() {
    const s = Explore.session;
    if (!s) return;
    const el = $('#place-count');
    if (el) el.textContent = s.foundCount + '/' + s.total;
  }

  function clearAllTimers() {
    if (!Explore.session) return;
    (Explore.session.spots || []).forEach((s) => clearSpotTimers(s));
  }

  /* ------------------------------------------------- 刮刮卡：撥開沙 */
  function makeWipe(spots) {
    if (wipe) { wipe.destroy(); wipe = null; }
    const layer = $('#place-shadows');
    const scene = $('#place-scene');
    if (!layer || !scene) return;
    const cv = document.createElement('canvas');
    cv.className = 'wipe-layer';
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:7;touch-action:none;transition:opacity .55s;cursor:grab;';
    (placeRoot || scene).appendChild(cv);
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    layer.style.zIndex = '5';
    layer.style.pointerEvents = 'none';

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = scene.clientWidth || window.innerWidth;
    const H = scene.clientHeight || window.innerHeight;
    cv.width = Math.floor(W * dpr);
    cv.height = Math.floor(H * dpr);
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    drawTexture(ctx, W, H, 'sand');
    drawMounds(ctx, spots, W, H);

    const boxes = (spots || []).map((s) => ({
      s,
      x: (s.x / 100) * W,
      y: (s.y / 100) * H,
      r: (s.size || 130) * 0.6,
    }));

    let drawing = false, lastX = 0, lastY = 0, checks = 0, allClearDone = false;
    const BRUSH = 52;
    const clear = (x, y) => {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x, y, BRUSH, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    const regionCover = (cx, cy, r) => {
      const x0 = Math.max(0, Math.floor((cx - r) * dpr));
      const y0 = Math.max(0, Math.floor((cy - r) * dpr));
      const w = Math.min(cv.width - x0, Math.floor(r * 2 * dpr));
      const h = Math.min(cv.height - y0, Math.floor(r * 2 * dpr));
      if (w <= 0 || h <= 0) return 0;
      let img;
      try { img = ctx.getImageData(x0, y0, w, h).data; } catch (e) { return 1; }
      let clearN = 0, total = 0;
      const step = Math.max(2, Math.floor(Math.sqrt((w * h) / 240)));
      for (let yy = 0; yy < h; yy += step) {
        for (let xx = 0; xx < w; xx += step) {
          total++;
          if (img[(yy * w + xx) * 4 + 3] < 40) clearN++;
        }
      }
      return total ? clearN / total : 0;
    };
    const totalCover = () => {
      let img;
      try { img = ctx.getImageData(0, 0, cv.width, cv.height).data; } catch (e) { return 0; }
      let clearN = 0, total = 0;
      const step = Math.max(6, Math.floor(Math.sqrt((cv.width * cv.height) / 900)));
      for (let yy = 0; yy < cv.height; yy += step) {
        for (let xx = 0; xx < cv.width; xx += step) {
          total++;
          if (img[(yy * cv.width + xx) * 4 + 3] < 40) clearN++;
        }
      }
      return total ? clearN / total : 0;
    };

    // 逐隻影子揭開（唔會一隻開哂全部）
    const checkSpots = () => {
      let changed = false;
      boxes.forEach((b) => {
        if (b.s.revealedWipe || b.s.found) return;
        if (regionCover(b.x, b.y, b.r) > 0.14) {
          b.s.revealedWipe = true;
          b.s.revealed = true;
          changed = true;
          if (b.s.el) {
            b.s.el.style.pointerEvents = 'auto';
            b.s.el.classList.remove('hidden-under');
            b.s.el.classList.add('revealed');
          }
          if (b.s.wrap) {
            b.s.wrap.classList.add('revealed');
            b.s.wrap.classList.add('revealed-pop');
            const w = b.s.wrap;
            setTimer(() => { try { w.classList.remove('revealed-pop'); } catch (e) {} }, 700);
          }
          hideShellBadge(b.s);
          sfx('pop');
          haptic();
          setHint('撳個影子，餵動物食嘢！');
        }
      });
      if (changed) {
        const allRevealed = boxes.every((b) => b.s.revealedWipe || b.s.found || b.s.visited);
        if (allRevealed) fadeSand();
      }
      return changed;
    };
    function fadeSand() {
      if (allClearDone) return;
      allClearDone = true;
      sfx('whoosh');
      play(C.phrase('found-animal'));
      cv.style.opacity = '0';
      cv.style.pointerEvents = 'none';
      setTimeout(() => removeEl(cv), 620);
      setHint('撳個影子，餵動物食嘢！');
    }

    /* 撳已揭開嘅影子（沙未刮完都可以撳） */
    const spotAt = (x, y) => {
      for (const b of boxes) {
        if (!b.s.revealedWipe || b.s.found) continue;
        const dx = x - b.x, dy = y - b.y;
        if (Math.hypot(dx, dy) <= Math.max(b.r * 1.5, 78)) return b;
      }
      return null;
    };
    let downX = 0, downY = 0, moved = 0;
    const onDown = (e) => {
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      downX = lastX = x; downY = lastY = y; moved = 0;
      const b = spotAt(x, y);
      if (b) {
        if (b.s.el) b.s.el.click();
        drawing = false;
        e.preventDefault();
        return;
      }
      drawing = true;
      clear(lastX, lastY);
      e.preventDefault();
    };
    const onMove = (e) => {
      if (!drawing) return;
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const dx = x - lastX, dy = y - lastY;
      const dist = Math.hypot(dx, dy);
      moved += dist;
      const steps = Math.max(1, Math.floor(dist / 14));
      for (let i = 1; i <= steps; i++) clear(lastX + (dx * i) / steps, lastY + (dy * i) / steps);
      lastX = x; lastY = y;
      checks++;
      if (checks % 2 === 0) {
        checkSpots();
        if (!allClearDone && totalCover() > 0.55) {
          boxes.forEach((b) => {
            if (b.s.el) { b.s.el.style.pointerEvents = 'auto'; b.s.el.classList.remove('hidden-under'); b.s.el.classList.add('revealed'); }
            hideShellBadge(b.s);
            b.s.revealed = true;
            b.s.revealedWipe = true;
          });
          fadeSand();
        }
      }
      e.preventDefault();
    };
    const onUp = (e) => {
      const wasDrawing = drawing;
      drawing = false;
      checkSpots();
      if (!wasDrawing) return;
      const r = cv.getBoundingClientRect();
      const x = (e && e.clientX != null ? e.clientX - r.left : downX);
      const y = (e && e.clientY != null ? e.clientY - r.top : downY);
      if (moved < 22) {
        const b = spotAt(x, y) || spotAt(downX, downY);
        if (b && b.s.el) b.s.el.click();
      }
    };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    wipe = {
      destroy() {
        cv.removeEventListener('pointerdown', onDown);
        cv.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        removeEl(cv);
      },
    };
  }

  function drawTexture(ctx, W, H, type) {
    ctx.clearRect(0, 0, W, H);
    const coverTop = { sand: 0.42, snow: 0.34 }[type] || 0.4;
    const grad = (() => {
      switch (type) {
        case 'sand': return ['#f0d69c', '#dcb96f'];
        case 'snow': return ['#f2fbff', '#cfe6f5'];
        case 'leaf': return ['#4c9a4a', '#2c6b32'];
        default: return ['#dddddd', '#aaaaaa'];
      }
    })();
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, grad[0]);
    g.addColorStop(1, grad[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (type === 'sand') {
      ctx.fillStyle = 'rgba(180,140,80,0.22)';
      for (let i = 0; i < 1400; i++) {
        const x = Math.random() * W, y = Math.random() * H, r = Math.random() * 2 + 0.6;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      for (let i = 0; i < 12; i++) {
        ctx.font = '18px serif';
        ctx.globalAlpha = 0.5;
        ctx.fillText(['🐚', '✨', '🪨'][i % 3], Math.random() * W, Math.random() * H);
        ctx.globalAlpha = 1;
      }
    } else if (type === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 350; i++) {
        const x = Math.random() * W, y = Math.random() * H, r = Math.random() * 4 + 1;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(180,215,240,0.35)';
      for (let i = 0; i < 30; i++) {
        ctx.font = '20px serif';
        ctx.fillText('❄', Math.random() * W, Math.random() * H);
      }
    } else if (type === 'leaf') {
      ctx.fillStyle = 'rgba(120,200,90,0.5)';
      for (let i = 0; i < 140; i++) {
        const x = Math.random() * W, y = Math.random() * H;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.random() * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(0, 0, 12 + Math.random() * 12, 6 + Math.random() * 6, 0, 0, 7);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(60,140,60,0.35)';
      for (let i = 0; i < 100; i++) {
        ctx.fillRect(Math.random() * W, Math.random() * H, 3, 16);
      }
    }
    // 只保留「地下」部分
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const maskTop = H * (coverTop - 0.10);
    const maskFull = H * coverTop;
    const mg = ctx.createLinearGradient(0, maskTop, 0, maskFull);
    mg.addColorStop(0, 'rgba(0,0,0,0)');
    mg.addColorStop(0.55, 'rgba(0,0,0,0.85)');
    mg.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawMounds(ctx, spots, W, H) {
    (spots || []).forEach((s) => {
      if (s.visited) return;
      const x = (s.x / 100) * W, y = (s.y / 100) * H;
      const r = (s.size || 130) * 0.62;
      const rg = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
      rg.addColorStop(0, 'rgba(255,255,255,0.42)');
      rg.addColorStop(0.65, 'rgba(255,248,220,0.18)');
      rg.addColorStop(1, 'rgba(180,140,80,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + s.rot * 0.1;
        ctx.beginPath();
        ctx.arc(x + Math.cos(ang) * r * 0.55, y + Math.sin(ang) * r * 0.45, 2.4, 0, 7);
        ctx.fill();
      }
    });
  }

  /* ------------------------------------------------------------ 完成 */
  function showPlaceDone() {
    const s = Explore.session;
    const loc = Explore.location;
    if (!s || !loc) return;
    const got = s.spots.filter((x) => C.state.progress.collected[x.animal.id]).length;
    const p = C.popup(`<div class="popup-card">
        <div style="font-size:52px">🎉</div>
        <p class="popup-text">你搵晒${esc(C.placeName(loc))}嘅動物啦！<br><small style="font-size:14px;color:#8d7fab">呢度有 ${got} 位動物朋友</small></p>
        <div class="popup-actions">
          <button class="btn ghost" data-again>再玩呢度</button>
          <button class="btn primary" data-next>去另一個地方</button>
        </div>
      </div>`, { cls: 'center', dismissible: false });
    p.el.querySelector('[data-again]').addEventListener('click', () => {
      p.close();
      Explore.session = { spots: spawnSpots(loc), foundCount: 0, total: 0 };
      Explore.session.total = Explore.session.spots.length;
      renderPlace();
    });
    p.el.querySelector('[data-next]').addEventListener('click', () => {
      p.close();
      C.go('explore');
    });
    play(C.phrase('no-more'));
  }

  /* ------------------------------------------------------------ 綁定 */
  function bind() {
    const q = $('[data-back="explore"]');
    if (q) q.addEventListener('click', () => { try { A().stopAmbient(); A().stop(); } catch (e) {} });
    let to = null;
    window.addEventListener('resize', () => {
      if (C.screen !== 'place' || !Explore.location) return;
      clearTimeout(to);
      to = setTimeout(() => {
        if (Explore.mode === 'dig' && Explore.session && Explore.session.foundCount === 0) {
          renderPlace();
        }
      }, 400);
    });
    window.addEventListener('pagehide', () => { runCleanup(); clearTimers(); });
  }

  C.registerScreen('explore', {
    enter() { renderMap(); if (window.Game && window.Game.hideTip) window.Game.hideTip(); try { A().stopAmbient(); } catch (e) {} },
  });
  C.registerScreen('place', {
    enter() { renderPlace(); if (window.Game && window.Game.hideTip) window.Game.hideTip(); },
    leave() {
      try { A().stopAmbient(); A().stop(); } catch (e) {}
      clearTimers();
      runCleanup();
      if (wipe) { wipe.destroy(); wipe = null; }
      if (flashlight) { flashlight.destroy(); flashlight = null; }
      clearAllTimers();
    },
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  window.Explore = {
    enterPlace,
    get state() { return Explore; },
    get mode() { return Explore.mode; },
  };
})();
