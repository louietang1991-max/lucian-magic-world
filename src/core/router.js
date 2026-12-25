/* =========================================================================
 *  src/core/router.js — 單一啟用畫面生命週期管理、Modal、家長鎖、晚安覆蓋層
 * ========================================================================= */
const C = window.Core;
const registry = new Map();
const history = [];
let activeName = null;
let activeCleanup = null;
let modalCleanup = null;

export function register(name, mod) {
  registry.set(name, mod);
}

export function current() {
  return activeName;
}

export function go(name, params = {}, { replace = false } = {}) {
  const mod = registry.get(name);
  if (!mod) {
    console.warn('[router] unknown screen:', name);
    return;
  }
  closeModal();
  if (typeof activeCleanup === 'function') {
    try { activeCleanup(); } catch (e) { console.warn('[cleanup]', activeName, e); }
    activeCleanup = null;
  }
  try { window.AudioKit?.stop?.(); } catch {}

  if (!replace && activeName && activeName !== name) {
    history.push({ name: activeName, params: {} });
    if (history.length > 16) history.shift();
  }
  activeName = name;

  const stage = document.getElementById('stage');
  if (!stage) return;
  stage.innerHTML = '';
  const el = document.createElement('section');
  el.className = `screen sc-${name}`;
  el.setAttribute('data-screen', name);
  stage.appendChild(el);

  const ret = mod.mount(el, params);
  if (typeof ret === 'function') activeCleanup = ret;
  C.bus.emit('route:changed', { name, params });
}

export function back(fallback = 'home') {
  const prev = history.pop();
  if (prev && registry.has(prev.name)) {
    go(prev.name, prev.params, { replace: true });
  } else {
    go(fallback, {}, { replace: true });
  }
}

export function toast(msg, ms = 2200) {
  C.toast(msg, ms);
}

export function confetti(x, y, count = 18) {
  C.burst(x, y, count);
}

export function openModal(renderFn, { closeOnBackdrop = true, className = '' } = {}) {
  closeModal();
  const root = document.getElementById('modal-root');
  if (!root) return () => {};
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const card = document.createElement('div');
  card.className = `modal-card ${className}`.trim();
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  backdrop.appendChild(card);
  root.appendChild(backdrop);

  if (closeOnBackdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
  }
  const ret = renderFn(card, closeModal);
  if (typeof ret === 'function') modalCleanup = ret;
  return closeModal;
}

export function closeModal() {
  if (typeof modalCleanup === 'function') {
    try { modalCleanup(); } catch {}
    modalCleanup = null;
  }
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

/* ------------------------------------------- 家長長按鎖 + 簡易計數題 */
export function openParentGate(onPass) {
  const a = 3 + Math.floor(Math.random() * 6);
  const b = 2 + Math.floor(Math.random() * 6);
  const ans = a + b;
  const opts = C.shuffle([ans, ans + 1, ans - 1, ans + 2]).filter((v) => v > 0);
  openModal((card, close) => {
    card.innerHTML = `
      <div class="gate-box">
        <div class="gate-icon">🔒</div>
        <h3 class="gate-title">${C.escapeHtml(C.zh('家長確認'))}</h3>
        <p class="gate-q">${a} + ${b} = ?</p>
        <div class="gate-opts">
          ${opts.map((v) => `<button type="button" class="candy-btn ghost gate-opt" data-v="${v}">${v}</button>`).join('')}
        </div>
        <button type="button" class="candy-btn soft gate-cancel">${C.escapeHtml(C.zh('返回'))}</button>
      </div>
    `;
    card.querySelector('.gate-cancel').addEventListener('click', close);
    card.querySelectorAll('.gate-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (Number(btn.dataset.v) === ans) {
          close();
          onPass?.();
        } else {
          btn.classList.add('wobble');
          toast('再計一次呀～');
          setTimeout(() => btn.classList.remove('wobble'), 420);
        }
      });
    });
  });
}

export function bindParentLock(btn, onUnlock, holdMs = 1000, holdHint = '長按 1 秒進入家長專區 🔒') {
  if (!btn) return () => {};
  let timer = null;
  let fired = false;
  const hint = btn.querySelector('.lock-ring');

  const clear = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    btn.classList.remove('holding');
    if (hint) hint.style.removeProperty('--hold-ms');
  };
  const onDown = (e) => {
    e.preventDefault();
    fired = false;
    btn.classList.add('holding');
    if (hint) hint.style.setProperty('--hold-ms', `${holdMs}ms`);
    timer = setTimeout(() => {
      fired = true;
      clear();
      try { navigator.vibrate?.(30); } catch {}
      openParentGate(onUnlock);
    }, holdMs);
  };
  const onUp = () => {
    const wasHeld = !!timer;
    clear();
    if (wasHeld && !fired) toast(holdHint, 1800);
  };
  btn.addEventListener('pointerdown', onDown);
  btn.addEventListener('pointerup', onUp);
  btn.addEventListener('pointerleave', clear);
  btn.addEventListener('pointercancel', clear);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return () => {
    clear();
    btn.removeEventListener('pointerdown', onDown);
    btn.removeEventListener('pointerup', onUp);
    btn.removeEventListener('pointerleave', clear);
    btn.removeEventListener('pointercancel', clear);
  };
}
