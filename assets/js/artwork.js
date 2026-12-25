/* =========================================================================
 *  artwork.js — 全部圖案都係手寫 SVG（向量、可做剪影、無外部檔案）
 *  Art.animal(id, {shadow}) / Art.item(item) / Art.locIcon(id)
 * ========================================================================= */
(function () {
  'use strict';
  const C = window.Core;

  const S = { shadow: false };
  const st = () => S.shadow;

  /* ---- 顏色工具 ---- */
  function shade(hex, amt) {
    if (!hex || hex[0] !== '#') return hex;
    let h = hex.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(C.clamp(r + amt * 255, 0, 255));
    g = Math.round(C.clamp(g + amt * 255, 0, 255));
    b = Math.round(C.clamp(b + amt * 255, 0, 255));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  const SH = '#2b2438';             // 剪影色
  const ink = '#3a2f4a';
  const pink = '#ff9ab8';

  /* ---- 基本形 ---- */
  const g = (parts, attrs) => `<g ${attrs || ''}>${parts}</g>`;
  function ellipse(cx, cy, rx, ry, fill, extra) {
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra || ''}/>`;
  }
  function circle(cx, cy, r, fill, extra) {
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra || ''}/>`;
  }
  function rrect(x, y, w, h, r, fill, extra) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="${fill}" ${extra || ''}/>`;
  }
  function path(d, fill, extra) {
    return `<path d="${d}" fill="${fill}" ${extra || ''}/>`;
  }
  function stroke(d, color, w, extra) {
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}/>`;
  }

  /* =======================================================================
   *  物品圖案（第一部分題目圖）
   *  註：v3.0 全部 161 隻動物均已轉用 3D AI 貼紙圖，舊手寫 SVG 動物畫法已移除以瘦身
   * ======================================================================= */
  const ITEMS = {
    /* 生果 */
    apple: () => {
      const c = '#ff5a5a';
      return `<path d="M100 58 q10 -12 22 -4 q-4 10 -16 10 Z" fill="#59c25a"/>${stroke('M100 60 q2 -10 -2 -16', '#7a4a1f', 5)}${path('M100 66 q22 -6 32 14 q14 26 -4 54 q-12 20 -28 20 q-8 0 -16 -4 q-8 4 -16 4 q-16 0 -28 -20 q-18 -28 -4 -54 q10 -20 32 -14 q10 4 16 0 q6 4 16 0 Z', c)}${path('M78 92 q-8 10 -6 26', '#ff9a9a', 'stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"')}`;
    },
    banana: () => `${path('M40 138 q12 -66 82 -78 q16 -2 16 10 q0 10 -14 14 q-52 12 -62 62 q-2 10 -12 10 q-10 -2 -10 -18 Z', '#ffd93d')}${path('M44 138 q14 -56 74 -70', '#ffe98a', 'stroke-width="8" fill="none" stroke-linecap="round"')}${circle(126, 64, 7, '#8a6b1f')}`,
    orange: () => `${circle(100, 112, 48, '#ff9f1c')}${circle(100, 112, 40, '#ffb347')}${path('M100 64 q-6 -12 6 -16 q4 8 -2 16', '#59c25a')}${st() ? '' : circle(84, 98, 8, '#ffd9a0', 'opacity=".6"')}`,
    watermelon: () => {
      const c = '#43aa8b';
      return `${path('M100 40 q56 0 56 52 q0 32 -56 70 q-56 -38 -56 -70 q0 -52 56 -52 Z', '#2a7a5f')}${path('M100 52 q44 0 44 40 q0 26 -44 58 q-44 -32 -44 -58 q0 -40 44 -40 Z', '#ff5d8f')}${[[80, 76], [112, 72], [96, 96], [124, 96], [70, 104], [100, 122], [134, 116], [86, 138]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="7" fill="#2b2438" transform="rotate(${(x - 100) * 0.8} ${x} ${y})"/>`).join('')}`;
    },
    grapes: () => {
      const list = [[78, 76], [104, 72], [126, 84], [88, 98], [112, 100], [76, 120], [100, 122], [124, 120], [88, 142], [112, 144]];
      return `${stroke('M100 66 q2 -18 14 -22', '#5c8a3a', 6)}${path('M104 48 q16 -10 26 0 q-10 10 -24 8 Z', '#59c25a')}${list.map(([x, y]) => circle(x, y, 15, '#9d4edd') + circle(x - 4, y - 4, 4, '#c77dff', 'opacity=".8"')).join('')}`;
    },
    strawberry: () => `${path('M100 62 q40 0 40 34 q0 40 -40 68 q-40 -28 -40 -68 q0 -34 40 -34 Z', '#ff4d6d')}${[[84, 90], [112, 90], [98, 108], [122, 110], [76, 112], [100, 132], [88, 148]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="5" fill="#ffe9a8"/>`).join('')}${path('M70 62 q14 -16 30 -4 q14 -12 30 4 q-14 10 -30 4 q-16 6 -30 -4 Z', '#59c25a')}${stroke('M100 58 l0 -16', '#5c8a3a', 6)}`,
    pear: () => `${path('M100 60 q14 -12 22 -2 q-6 10 -16 10 Z', '#59c25a')}${stroke('M98 62 q-2 -14 -6 -18', '#7a4a1f', 5)}${path('M100 60 q18 4 22 30 q4 24 16 36 q16 18 2 36 q-16 18 -40 18 q-24 0 -40 -18 q-14 -18 2 -36 q12 -12 16 -36 q4 -26 22 -30 Z', '#c8e04a')}${path('M82 100 q-6 16 0 30', '#e6f59a', 'stroke-width="8" fill="none" stroke-linecap="round" opacity=".8"')}`,
    lemon: () => `${path('M100 52 q10 -8 16 2 q30 4 32 32 q2 26 -10 44 q-10 16 -22 20 q-4 4 -8 0 q-4 -6 -10 -8 q-14 -8 -22 -24 q-10 -20 -4 -42 q6 -22 28 -24 Z', '#ffe14d')}${stroke('M100 52 q-10 0 -14 -12', '#d9c400', 5)}${stroke('M138 148 q8 4 6 14', '#d9c400', 5)}${st() ? '' : path('M84 86 q-8 22 0 40', '#fff6b0', 'stroke-width="9" fill="none" stroke-linecap="round" opacity=".95"')}${[[92, 118], [110, 108], [104, 132], [120, 124]].map(([x, y]) => circle(x, y, 1.8, '#e8d24a', 'opacity=".7"')).join('')}`,
    pineapple: () => `${ellipse(100, 118, 44, 56, '#ffc300')}${[[100, 80], [78, 100], [122, 100], [100, 118], [78, 136], [122, 136], [100, 154]].map(([x, y]) => `<path d="M${x - 9} ${y} l9 -10 l9 10 l-9 10 Z" fill="none" stroke="#e08a00" stroke-width="2.5"/>`).join('')}${path('M100 66 q-24 -22 -34 -16 q2 26 26 34 Z', '#2a9d4a')}${path('M100 66 q24 -22 34 -16 q-2 26 -26 34 Z', '#43aa8b')}${path('M100 62 q-4 -30 4 -34 q8 6 4 32 Z', '#59c25a')}`,
    mango: () => `${path('M96 60 q18 -14 34 4 q-6 10 -18 10 q-10 0 -16 -14 Z', '#59c25a')}${stroke('M104 62 q8 -14 18 -16', '#7a4a1f', 5)}${path('M88 74 q22 -18 44 -2 q22 16 14 46 q-8 30 -36 34 q-28 4 -38 -22 q-10 -26 2 -42 q6 -8 14 -14 Z', '#ffb703')}${path('M86 96 q14 -10 30 -2 q14 8 10 26', '#ffc300', 'stroke-width="12" fill="none" stroke-linecap="round" opacity=".65"')}${path('M118 78 q10 4 12 16', '#ffe08a', 'stroke-width="9" fill="none" stroke-linecap="round" opacity=".85"')}${ellipse(150, 96, 7, 10, '#e07a00', 'opacity=".35"')}`,
    /* 蔬菜 */
    carrot: () => `${path('M100 148 q-8 -6 -12 -30 q-6 -30 6 -52 q8 -14 20 -14 q12 0 20 14 q12 22 6 52 q-4 24 -12 30 q-14 8 -28 0 Z', '#ff7b00')}${[[92, 84], [108, 100], [94, 116], [110, 128]].map(([x, y]) => stroke(`M${x} ${y} l10 4`, '#e06300', 3)).join('')}${path('M100 54 q-10 -30 -26 -32 q-2 20 10 30 Z', '#43aa8b')}${path('M100 54 q10 -30 26 -32 q2 20 -10 30 Z', '#59c25a')}${path('M100 50 q-2 -26 2 -34 q8 8 6 32 Z', '#43aa8b')}`,
    tomato: () => `${circle(100, 116, 48, '#ff3b3b')}${circle(92, 104, 8, '#ff8a8a', 'opacity=".6"')}${path('M100 68 q-14 -20 -30 -14 q6 18 22 20 q-18 6 -14 22 q18 -2 22 -18 q4 16 22 18 q4 -16 -14 -22 q16 -2 22 -20 q-16 -6 -30 14 Z', '#43aa8b')}${stroke('M100 66 l0 -12', '#2a7a3a', 5)}`,
    corn: () => `${path('M100 46 q28 0 30 34 q2 40 -6 62 q-6 16 -24 16 q-18 0 -24 -16 q-8 -22 -6 -62 q2 -34 30 -34 Z', '#ffd60a')}${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3].map((c) => circle(86 + c * 10, 66 + r * 16, 4.2, '#f2b900', 'opacity=".85"')).join('')).join('')}${path('M74 66 q-26 8 -30 34 q-2 18 10 26 q10 -30 26 -44 Z', '#2a9d8f')}${path('M126 66 q26 8 30 34 q2 18 -10 26 q-10 -30 -26 -44 Z', '#43aa8b')}${path('M76 128 q-18 4 -24 18 q18 6 30 -4 Z', '#43aa8b')}${path('M124 128 q18 4 24 18 q-18 6 -30 -4 Z', '#2a9d8f')}`,
    cucumber: () => `<g transform="rotate(-24 100 110)">${rrect(62, 74, 76, 72, 34, '#5aa82a')}${rrect(72, 84, 56, 52, 26, '#8fd14f')}${[[86, 96], [104, 94], [96, 110], [114, 108], [88, 118]].map(([x, y]) => circle(x, y, 4, '#d8f5a2', 'opacity=".8"')).join('')}</g>`,
    mushroom: () => `${rrect(86, 116, 28, 46, 12, '#f2e9e4')}${path('M100 46 q52 0 58 40 q2 18 -14 18 l-88 0 q-16 0 -14 -18 q6 -40 58 -40 Z', '#e07a5f')}${[[74, 84], [104, 74], [124, 92], [88, 106]].map(([x, y]) => circle(x, y, 7, '#f7e0d5')).join('')}`,
    broccoli: () => `${rrect(88, 120, 24, 42, 10, '#8fd14f')}${circle(100, 88, 34, '#2a9d4a')}${circle(74, 102, 22, '#2a9d4a')}${circle(126, 102, 22, '#2a9d4a')}${circle(100, 78, 18, '#63c26b')}${circle(78, 96, 12, '#63c26b')}${circle(122, 96, 12, '#63c26b')}`,
    potato: () => `${path('M100 56 q36 0 44 30 q10 32 -10 54 q-18 20 -44 20 q-26 0 -42 -20 q-20 -22 -10 -54 q8 -30 42 -30 Z', '#c98c3f')}${[[82, 84], [116, 96], [96, 116], [120, 130], [78, 126]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="6" fill="#a06a26"/>`).join('')}`,
    onion: () => `${path('M100 52 q34 0 44 32 q12 34 -8 56 q-16 18 -36 18 q-20 0 -36 -18 q-20 -22 -8 -56 q10 -32 44 -32 Z', '#c9a3d6')}${path('M100 56 q-12 40 0 96', '#efe0f5', 'stroke-width="5" fill="none" opacity=".8"')}${path('M100 52 q-8 -20 0 -26 q8 6 0 26 Z', '#8f6f9d')}${path('M96 52 q-14 -14 -20 -10 q4 12 16 16 Z', '#a884b8')}`,
    /* 交通工具 */
    car: () => `${rrect(24, 108, 152, 44, 20, '#ff5a5a')}${path('M52 108 q10 -34 30 -34 l36 0 q20 0 30 34 Z', '#8ecae6')}${rrect(24, 132, 152, 20, 12, '#e04848')}${circle(64, 152, 20, '#3a2f4a')}${circle(64, 152, 9, '#cfd8e3')}${circle(136, 152, 20, '#3a2f4a')}${circle(136, 152, 9, '#cfd8e3')}${rrect(28, 120, 16, 10, 5, '#ffe9a8')}${rrect(156, 120, 16, 10, 5, '#ffe9a8')}`,
    bus: () => `${rrect(22, 70, 156, 88, 18, '#ffcf3f')}${rrect(22, 70, 156, 22, 16, '#3d5a80')}${[38, 76, 114].map((x) => rrect(x, 100, 30, 26, 6, '#bfe6ff')).join('')}${rrect(158, 100, 18, 26, 6, '#bfe6ff')}${circle(58, 158, 18, '#3a2f4a')}${circle(58, 158, 8, '#cfd8e3')}${circle(142, 158, 18, '#3a2f4a')}${circle(142, 158, 8, '#cfd8e3')}`,
    plane: () => `${path('M100 34 q14 0 16 24 l4 44 l52 26 q10 6 10 12 q0 6 -10 4 l-54 -12 l2 26 l18 12 q6 4 6 8 q0 6 -8 4 l-34 -8 l-34 8 q-8 2 -8 -4 q0 -4 6 -8 l18 -12 l2 -26 l-54 12 q-10 2 -10 -4 q0 -6 10 -12 l52 -26 l4 -44 q2 -24 16 -24 Z', '#dfe9f3')}${path('M84 102 l16 -14 l16 14 l-16 8 Z', '#3a86ff')}${circle(100, 52, 6, '#8ecae6')}`,
    train: () => `${rrect(20, 96, 160, 52, 14, '#2a9d8f')}${path('M56 96 q6 -42 44 -42 q38 0 44 42 Z', '#264653')}${rrect(64, 64, 72, 24, 8, '#bfe6ff')}${rrect(20, 122, 160, 10, 4, '#ffd166')}${circle(50, 152, 16, '#3a2f4a')}${circle(50, 152, 7, '#cfd8e3')}${circle(96, 152, 16, '#3a2f4a')}${circle(96, 152, 7, '#cfd8e3')}${circle(142, 152, 16, '#3a2f4a')}${circle(142, 152, 7, '#cfd8e3')}${rrect(24, 60, 18, 26, 6, '#ffd166')}${circle(33, 52, 10, '#e9ecf2', 'opacity=".8"')}`,
    boat: () => `${path('M30 122 l140 0 l-18 36 q-6 10 -18 10 l-68 0 q-12 0 -18 -10 Z', '#ff6b35')}${rrect(84, 40, 8, 82, 4, '#8a5a2b')}${path('M92 46 l52 70 l-52 0 Z', '#aaccff')}${path('M88 46 l-46 70 l46 0 Z', '#ffe9a8')}${path('M20 118 q30 10 80 0 q50 -10 80 0 l0 6 l-160 0 Z', '#3a86ff')}`,
    bike: () => `${circle(58, 132, 34, 'none', 'stroke="#3a0ca3" stroke-width="9"')}${circle(142, 132, 34, 'none', 'stroke="#3a0ca3" stroke-width="9"')}${stroke('M58 132 L88 84 L124 84 M88 84 L110 132 L142 132 M124 84 L142 132', '#ff006e', 9)}${stroke('M80 74 l18 0', '#3a0ca3', 9)}${stroke('M110 74 l18 0', '#3a0ca3', 9)}${rrect(70, 66, 24, 8, 4, '#3a2f4a')}`,
    heli: () => `${stroke('M42 54 l116 0', '#3a2f4a', 8)}${stroke('M100 54 l0 18', '#3a2f4a', 7)}${path('M62 96 q0 -26 38 -26 q38 0 38 26 l0 22 q0 16 -16 16 l-44 0 q-16 0 -16 -16 Z', '#4cc9f0')}${path('M112 74 l58 0 q12 0 12 12 l0 6 q0 8 -10 8 l-60 0 Z', '#4cc9f0')}${path('M124 96 l40 0 l0 20 l-40 0 Z', '#a8e6ff')}${stroke('M78 134 l-22 22 M122 134 l22 22', '#3a2f4a', 7)}${circle(78, 72, 14, '#bfeaff', 'opacity=".9"')}${stroke('M56 116 l0 14 M144 116 l0 14', '#f72585', 6)}`,
    firetruck: () => `${rrect(18, 88, 118, 56, 12, '#e63946')}${path('M136 104 q26 0 34 20 l0 20 l-34 0 Z', '#e63946')}${rrect(146, 108, 18, 16, 4, '#bfe6ff')}${rrect(18, 118, 118, 12, 4, '#ffd60a')}${rrect(30, 96, 40, 16, 4, '#bfe6ff')}${stroke('M96 40 l0 48', '#8a8f9c', 5)}${rrect(78, 88, 36, 20, 6, '#cfd8e3')}${circle(52, 152, 18, '#3a2f4a')}${circle(52, 152, 8, '#cfd8e3')}${circle(140, 152, 18, '#3a2f4a')}${circle(140, 152, 8, '#cfd8e3')}${stroke('M62 44 l46 -14', '#c9ced8', 7)}${stroke('M70 52 l46 -14', '#c9ced8', 5)}${stroke('M62 44 l8 8 M84 38 l8 8 M106 32 l8 8', '#aeb5c0', 4)}`,
    /* 顏色 → 顏色球 */
    swatch: (it) => `${circle(100, 106, 64, it.c)}${circle(100, 106, 64, 'none', 'stroke="rgba(0,0,0,.10)" stroke-width="7"')}${ellipse(74, 78, 22, 14, '#ffffff', 'opacity=".28" transform="rotate(-28 74 78)"')}`,
    /* 形狀 */
    circle: (it) => `${circle(100, 108, 60, it.c || '#ff595e')}${circle(80, 86, 16, '#ffffff', 'opacity=".3"')}`,
    square: (it) => `${rrect(44, 52, 112, 112, 18, it.c || '#1982c4')}${rrect(62, 70, 32, 20, 8, '#ffffff', 'opacity=".25"')}`,
    triangle: (it) => `${path('M100 46 L164 160 L36 160 Z', it.c || '#8ac926', 'stroke-linejoin="round"')}`,
    star: (it) => {
      let d = '';
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 64 : 26;
        d += (i ? 'L' : 'M') + (100 + Math.cos(a) * r).toFixed(1) + ' ' + (108 + Math.sin(a) * r).toFixed(1);
      }
      return path(d + ' Z', it.c || '#ffca3a', 'stroke-linejoin="round"');
    },
    heart: () => path('M100 164 q-64 -40 -64 -80 q0 -36 32 -36 q20 0 32 22 q12 -22 32 -22 q32 0 32 36 q0 40 -64 80 Z', '#ff5d8f'),
    oval: () => ellipse(100, 108, 68, 44, '#6a4c93'),
    rectangle: () => rrect(30, 64, 140, 88, 16, '#ff924c'),
    /* 身體部位：用「大頭臉 + 突出部位」嘅畫法，一眼睇得出係邊個部位 */
    eyes: () => {
      const base = circle(100, 112, 62, "#ffe0b2") + path("M38 96 q0 -46 62 -46 q62 0 62 46 q0 10 -8 10 q-8 0 -10 -10 q-6 -26 -44 -26 q-38 0 -44 26 q-2 10 -10 10 q-8 0 -8 -10 Z", "#4a2c1a");
      const feat = ellipse(74, 110, 22, 26, "#fff", 'stroke="#3a2f4a" stroke-width="3.5"') + ellipse(126, 110, 22, 26, "#fff", 'stroke="#3a2f4a" stroke-width="3.5"') + circle(74, 114, 12, "#3a2f4a") + circle(126, 114, 12, "#3a2f4a") + circle(68, 106, 5, "#fff") + circle(120, 106, 5, "#fff") + circle(78, 120, 2.5, "#fff") + circle(130, 120, 2.5, "#fff");
      const ring = `<circle cx="74" cy="110" r="34" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/><circle cx="126" cy="110" r="34" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return base + path("M78 148 q22 16 44 0", "#d4736b", 'stroke-width="5" fill="none" stroke-linecap="round"') + feat + ring;
    },
    ears: () => {
      const base = circle(100, 112, 58, "#ffe0b2") + path("M38 96 q0 -44 62 -44 q62 0 62 44 q0 10 -8 10 q-8 0 -10 -10 q-6 -26 -44 -26 q-38 0 -44 26 q-2 10 -10 10 q-8 0 -8 -10 Z", "#4a2c1a");
      const ears = path("M52 92 q-34 -30 -10 -46 q26 -14 44 24 Z", "#ffcf9e") + path("M148 92 q34 -30 10 -46 q-26 -14 -44 24 Z", "#ffcf9e") + path("M56 86 q-18 -22 -2 -30 q16 -4 22 20 Z", "#ffb3c1") + path("M144 86 q18 -22 2 -30 q-16 -4 -22 20 Z", "#ffb3c1");
      const feat = circle(78, 112, 8, "#3a2f4a") + circle(122, 112, 8, "#3a2f4a") + path("M86 138 q14 12 28 0", "#d4736b", 'stroke-width="5" fill="none" stroke-linecap="round"');
      const ring = `<circle cx="44" cy="70" r="34" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/><circle cx="156" cy="70" r="34" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return ears + base + feat + ring;
    },
    nose: () => {
      const base = circle(100, 112, 60, "#ffe0b2") + path("M38 96 q0 -46 62 -46 q62 0 62 46 q0 10 -8 10 q-8 0 -10 -10 q-6 -26 -44 -26 q-38 0 -44 26 q-2 10 -10 10 q-8 0 -8 -10 Z", "#4a2c1a");
      const feat = path("M100 84 q26 20 19 38 q-5 15 -19 15 q-14 0 -19 -15 q-7 -18 19 -38 Z", "#ffb38a") + ellipse(92, 110, 6, 8, "#c97b5a") + ellipse(108, 110, 6, 8, "#c97b5a");
      const ring = `<circle cx="100" cy="110" r="36" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return base + circle(76, 118, 10, "#ff9ab8", 'opacity=".5"') + circle(124, 118, 10, "#ff9ab8", 'opacity=".5"') + path("M86 146 q14 8 28 0", "#d4736b", 'stroke-width="5" fill="none" stroke-linecap="round"') + feat + ring;
    },
    mouth: () => {
      const base = circle(100, 106, 62, "#ffe0b2") + path("M38 90 q0 -46 62 -46 q62 0 62 46 q0 10 -8 10 q-8 0 -10 -10 q-6 -26 -44 -26 q-38 0 -44 26 q-2 10 -10 10 q-8 0 -8 -10 Z", "#4a2c1a");
      const feat = path("M58 116 q42 52 84 0 q-42 18 -84 0 Z", "#e05a72") + path("M70 120 q30 10 60 0", "#fff", 'stroke-width="9" fill="none" stroke-linecap="round"') + path("M88 150 q12 -6 24 0 q-12 8 -24 0 Z", "#c94a63");
      const ring = `<ellipse cx="100" cy="130" rx="52" ry="34" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return base + circle(76, 92, 7, "#3a2f4a") + circle(124, 92, 7, "#3a2f4a") + feat + ring;
    },
    hand: () => {
      const palm = path("M64 176 q-22 0 -22 -24 l0 -46 q0 -11 11 -11 q11 0 11 11 l0 -22 q0 -11 11 -11 q11 0 11 11 l0 -10 q0 -11 11 -11 q11 0 11 11 l0 14 q0 -11 11 -11 q11 0 11 11 l0 58 q0 26 -24 26 Z", "#ffcf9e");
      const lines = stroke("M75 104 l0 32 M97 100 l0 36 M119 108 l0 28", "#e8b184", 3);
      const ring = `<circle cx="96" cy="120" r="62" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return palm + lines + ring;
    },
    foot: () => {
      const foot = path("M84 128 q-32 0 -36 -26 q-4 -24 13 -36 q32 -24 66 0 q17 12 13 36 q-4 26 -36 26 Z", "#ffcf9e") + [0,1,2,3,4].map((i) => circle(70 + i * 15, 138, 12, "#ffcf9e")).join("") + [0,1,2,3,4].map((i) => circle(70 + i * 15, 140, 7, "#ffb38a", 'opacity=".55"')).join("");
      const ring = `<ellipse cx="100" cy="120" rx="70" ry="52" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return foot + ring;
    },
    hair: () => {
      const base = circle(100, 118, 58, "#ffe0b2");
      const feat = path("M40 106 q0 -66 60 -66 q60 0 60 66 q-8 -32 -24 -34 q-10 14 -36 14 q-26 0 -36 -14 q-16 2 -24 34 Z", "#4a2c1a") + path("M60 58 q10 -14 26 -8 q-8 12 -26 8 Z", "#6b4423") + path("M140 58 q-10 -14 -26 -8 q8 12 26 8 Z", "#6b4423");
      const ring = `<ellipse cx="100" cy="72" rx="66" ry="42" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return base + feat + circle(78, 122, 7, "#3a2f4a") + circle(122, 122, 7, "#3a2f4a") + path("M86 146 q14 10 28 0", "#d4736b", 'stroke-width="5" fill="none" stroke-linecap="round"') + ring;
    },
    teeth: () => {
      const mouth = path("M40 84 q60 -26 120 0 q0 66 -60 66 q-60 0 -60 -66 Z", "#ff7f9c");
      const teeth = rrect(62, 88, 26, 24, 6, "#fff") + rrect(92, 84, 26, 26, 6, "#fff") + rrect(122, 88, 26, 24, 6, "#fff") + rrect(82, 122, 36, 26, 7, "#fff");
      const ring = `<circle cx="100" cy="112" r="64" fill="none" stroke="#ff3b6b" stroke-width="5" stroke-dasharray="10 7"/>`;
      return mouth + teeth + path("M40 84 q60 22 120 0 l0 10 q-60 22 -120 0 Z", "#e0708c", 'opacity=".55"') + ring;
    },
    /* 屋企 */
    door: () => `${rrect(58, 40, 84, 132, 10, '#8a5a2b')}${rrect(68, 52, 64, 52, 6, '#a8763f')}${rrect(68, 114, 64, 46, 6, '#a8763f')}${circle(128, 112, 7, '#ffd166')}${rrect(48, 168, 104, 12, 6, '#6b4423')}`,
    window: () => `${rrect(42, 42, 116, 116, 10, '#8a5a2b')}${rrect(54, 54, 92, 92, 4, '#bfe6ff')}${path('M100 54 l0 92 M54 100 l92 0', '#8a5a2b', 'stroke-width="8"')}${path('M54 100 q30 -26 60 0 q30 26 48 46 l0 0', '#a8dcff')}${circle(128, 74, 12, '#ffe9a8')}`,
    bed: () => `${rrect(24, 96, 152, 56, 12, '#6a89cc')}${rrect(24, 72, 34, 80, 10, '#4a69bd')}${rrect(52, 84, 46, 30, 12, '#fff')}${rrect(100, 92, 72, 22, 10, '#ff9ab8')}${rrect(30, 148, 14, 20, 5, '#4a69bd')}${rrect(156, 148, 14, 20, 5, '#4a69bd')}`,
    cup: () => `${path('M62 56 l76 0 l-8 88 q-2 20 -22 20 l-16 0 q-20 0 -22 -20 Z', '#ff9f1c')}${rrect(56, 46, 88, 16, 8, '#ffd166')}${path('M86 78 q-4 40 0 60', '#ffe9a8', 'stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"')}`,
    spoon: () => `${ellipse(100, 72, 30, 40, '#cfd8e3')}${rrect(90, 104, 20, 78, 10, '#cfd8e3')}${ellipse(100, 72, 20, 28, '#e9eef5')}`,
    book: () => `${path('M34 50 l64 12 l0 100 l-64 -12 Z', '#3a86ff')}${path('M166 50 l-64 12 l0 100 l64 -12 Z', '#4aa8e0')}${rrect(96, 56, 8, 108, 2, '#2a5fa8')}${[0, 1, 2].map((i) => rrect(46, 74 + i * 18, 38, 6, 3, '#ffffff', 'opacity=".7"')).join('')}${[0, 1, 2].map((i) => rrect(116, 74 + i * 18, 38, 6, 3, '#ffffff', 'opacity=".7"')).join('')}`,
    clock: () => `${circle(100, 108, 62, '#ffd166')}${circle(100, 108, 52, '#fff9e8')}${stroke('M100 108 l0 -34', '#3a2f4a', 7)}${stroke('M100 108 l26 14', '#3a2f4a', 7)}${circle(100, 108, 6, '#3a2f4a')}${[0, 1, 2, 3].map((i) => `<circle cx="${100 + Math.cos((i * Math.PI) / 2) * 42}" cy="${108 + Math.sin((i * Math.PI) / 2) * 42}" r="4" fill="#c9a227"/>`).join('')}`,
    chair: () => `${rrect(54, 40, 92, 76, 12, '#e09f3e')}${rrect(64, 52, 72, 54, 8, '#f0b95e')}${rrect(44, 112, 112, 20, 8, '#c98c3f')}${rrect(52, 130, 14, 50, 6, '#a8763f')}${rrect(134, 130, 14, 50, 6, '#a8763f')}`,
  };

  /* ======================================================================= *
   *  對外 API
   * ======================================================================= */
  const locIndex = {};
  (window.LOCATIONS || []).forEach((l) => (locIndex[l.id] = l));

  /* ===== AI 圖（P4 風格）：有圖就用圖，冇就用 SVG ===== */
  const AI = window.AI_INDEX || { heroes: {}, cutouts: [], items: {} };
  const aiCut = new Set((AI.cutouts || []).map(String));

  function aiHeroSrc(id) {
    const arr = (AI.heroes || {})[id];
    if (!arr || !arr.length) return null;
    return arr[0]; // 預設用 seed 1
  }
  function aiCutoutSrc(id) {
    if (!aiCut.has(id)) return null;
    return 'assets/img/animals/cutout-webp/' + id + '.webp';
  }
  function aiVer() { return AI.version ? '?v=' + AI.version : ''; }
  function aiImg(src, cls, alt) {
    return '<img class="art ' + (cls || '') + '" src="' + src + aiVer() + '" alt="' + (alt || '') + '" draggable="false" loading="lazy">';
  }

  function animal(id, opts) {
    opts = opts || {};
    // 1) 要求 AI 圖
    if (opts.kind === 'hero') {
      const src = aiHeroSrc(id);
      if (src) return aiImg(src, 'ai-hero', id);
    } else {
      const src = aiCutoutSrc(id);
      if (src) return aiImg(src, 'ai-cutout' + (opts.shadow ? ' ai-shadow' : ''), id);
    }
    /* v3.0 兜底：冇 AI 圖時用 emoji 或剪影 */
    const a = (window.ANIMAL_DATA || []).find((x) => x.id === id);
    const em = (a && a.emoji) || '🐾';
    if (opts.shadow) return '<span class="art animal-art animal-generic-shadow" aria-hidden="true"></span>';
    return `<span class="art animal-art animal-emoji" aria-hidden="true">${em}</span>`;
  }

  function item(it, opts) {
    opts = opts || {};
    if (!it) return '';
    if (it.art && it.art.startsWith('animal:')) {
      return animal(it.art.slice(7), Object.assign({ kind: 'hero' }, opts));
    }
    // 題目圖：有 AI 圖就用（key = topic/index）
    if (it.topicId != null && it.index != null && AI.items) {
      const k = it.topicId + '/' + it.index;
      if (AI.items[k]) return aiImg(AI.items[k], 'ai-item', it.en || it.zh);
    }
    if (it._aiKey && AI.items && AI.items[it._aiKey]) {
      return aiImg(AI.items[it._aiKey], 'ai-item', it.en || it.zh);
    }
    if (it.art && /^n\d+$/.test(it.art)) {
      // 數字：大大個數字 + 小圓點
      const n = it.n || parseInt(it.art.slice(1), 10);
      const dots = [];
      for (let i = 0; i < n; i++) {
        const col = i % 5, row = Math.floor(i / 5);
        dots.push(circle(38 + col * 31, 138 + row * 30, 11, '#ffd166'));
      }
      return `<svg class="art item-art" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><text x="100" y="96" text-anchor="middle" font-size="72" font-weight="900" fill="${opts.color || '#3a86ff'}" font-family="system-ui,sans-serif">${n}</text>${dots.join('')}</svg>`;
    }
    const fn = ITEMS[it.art];
    if (!fn) {
      // 冇圖（例如量詞）：顯示大字
      const txt = window.Core && window.Core.zh ? window.Core.zh(it.zh) : it.zh;
      const esc = (window.Core && window.Core.escapeHtml) ? window.Core.escapeHtml(txt) : txt;
      return `<div class="art item-art art-word-fallback" aria-hidden="true">${esc}</div>`;
    }
    let inner;
    try { inner = fn(it); } catch (e) { console.warn('item draw fail', it.art, e); inner = ITEMS.apple(it); }
    return `<svg class="art item-art" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;
  }

  function rarityRing(id, size) {
    const a = (window.ANIMAL_DATA || []).find((x) => x.id === id);
    const r = (window.RARITY || {})[a ? a.rarity : 1] || { color: '#7ed957', glow: '#b6ff8a' };
    return r;
  }

  window.Art = { animal, item, shade, rarityRing, ANIMALS: (AI.cutouts || []).slice(), ITEMS: Object.keys(ITEMS), locIndex };
})();
