/* =========================================================================
 *  src/core/store.js — 統一狀態讀寫、親密度計算、金幣、晚安計時器
 * ========================================================================= */
const C = window.Core;

export function getState() {
  return C.state;
}

export function subscribe(fn) {
  return C.bus.on('state:changed', fn);
}

function notify() {
  C.save();
  C.bus.emit('state:changed', C.state);
}

export function updateSettings(patch) {
  Object.assign(C.state.settings, patch);
  notify();
  if ('sleepTimerMin' in patch) resetSleepTimer();
  if ('music' in patch && window.Music) {
    try {
      if (C.state.settings.music) window.Music.start?.();
      else window.Music.stop?.();
    } catch {}
  }
}

export function addFruits(n = 1) {
  C.state.progress.fruits = C.clamp((C.state.progress.fruits || 0) + n, 0, 999);
  if (n > 0) C.state.progress.fruitsLifetime = (C.state.progress.fruitsLifetime || 0) + n;
  notify();
  return C.state.progress.fruits;
}

export function spendFruit() {
  if ((C.state.progress.fruits || 0) <= 0) return false;
  C.state.progress.fruits--;
  notify();
  return true;
}

export function addCoins(n = 1) {
  C.state.progress.coins = C.clamp((C.state.progress.coins || 0) + n, 0, 99999);
  if (n > 0) C.state.progress.coinsLifetime = (C.state.progress.coinsLifetime || 0) + n;
  notify();
  return C.state.progress.coins;
}

export function spendCoins(n) {
  if ((C.state.progress.coins || 0) < n) return false;
  C.state.progress.coins -= n;
  notify();
  return true;
}

export function calcBond(rec) {
  if (window.DietData?.calcBond) return window.DietData.calcBond(rec);
  const xp = Math.max(0, Math.round((rec && rec.bondXp != null) ? Number(rec.bondXp) : ((rec?.times || 0) * 2)));
  if (xp >= 8) return { xp, lv: 3, title: '超級死黨', nextXp: 8, pct: 100 };
  if (xp >= 3) return { xp, lv: 2, title: '好朋友', nextXp: 8, pct: Math.min(100, Math.round(((xp - 3) / 5) * 100)) };
  return { xp, lv: 1, title: '新朋友', nextXp: 3, pct: Math.min(100, Math.round((xp / 3) * 100)) };
}

export function recordCollect(animalId, { stars = 3, bondXp = 2 } = {}) {
  const col = C.state.progress.collected;
  const now = Date.now();
  const isNew = !col[animalId];
  const prev = col[animalId] || { stars: 0, times: 0, facts: 0, firstAt: now, lastAt: now, bondXp: 0, bondLv: 1 };
  const lvBefore = calcBond(prev).lv;
  prev.times = (prev.times || 0) + 1;
  prev.stars = Math.max(prev.stars || 0, stars);
  prev.lastAt = now;
  prev.bondXp = (prev.bondXp != null ? prev.bondXp : (prev.times - 1) * 2) + bondXp;
  const after = calcBond(prev);
  prev.bondLv = after.lv;
  col[animalId] = prev;
  C.state.progress.feedings = (C.state.progress.feedings || 0) + 1;
  const day = C.todayKey();
  const days = C.state.progress.stats.days;
  days[day] = days[day] || { quiz: 0, correct: 0, feed: 0 };
  days[day].feed = (days[day].feed || 0) + 1;
  notify();
  return { isNew, lvBefore, lvAfter: after.lv, leveledUp: after.lv > lvBefore, bond: after, rec: prev };
}

export function recordQuizResult(itemKey, isCorrect) {
  const p = C.state.progress;
  p.quizzes = (p.quizzes || 0) + 1;
  if (isCorrect) p.correct = (p.correct || 0) + 1;
  const items = p.stats.items;
  const rec = items[itemKey] || { seen: 0, correct: 0, wrong: 0, lastAt: 0 };
  rec.seen++;
  if (isCorrect) {
    rec.correct++;
    if (p.mistakes[itemKey]) {
      p.mistakes[itemKey] = Math.max(0, p.mistakes[itemKey] - 1);
      if (!p.mistakes[itemKey]) delete p.mistakes[itemKey];
    }
  } else {
    rec.wrong++;
    p.mistakes[itemKey] = (p.mistakes[itemKey] || 0) + 1;
  }
  rec.lastAt = Date.now();
  items[itemKey] = rec;

  const day = C.todayKey();
  const days = p.stats.days;
  days[day] = days[day] || { quiz: 0, correct: 0, feed: 0 };
  days[day].quiz = (days[day].quiz || 0) + 1;
  if (isCorrect) days[day].correct = (days[day].correct || 0) + 1;
  notify();
}

export function buyToy(toyId, cost, defaultPos) {
  const p = C.state.progress;
  if (p.islandToys.includes(toyId)) return true;
  if (!spendCoins(cost)) return false;
  p.islandToys.push(toyId);
  if (defaultPos) p.islandPlaced[toyId] = { x: defaultPos.x, y: defaultPos.y };
  notify();
  return true;
}

export function togglePlaceToy(toyId, defaultPos) {
  const p = C.state.progress;
  if (!p.islandToys.includes(toyId)) return false;
  if (p.islandPlaced[toyId]) {
    delete p.islandPlaced[toyId];
  } else {
    p.islandPlaced[toyId] = defaultPos ? { ...defaultPos } : { x: 50, y: 60 };
  }
  notify();
  return !!p.islandPlaced[toyId];
}

export function setAnimalAcc(animalId, accId) {
  if (!animalId) return;
  const p = C.state.progress;
  if (!p.animalAcc || typeof p.animalAcc !== 'object') p.animalAcc = {};
  p.animalAcc[animalId] = accId || 'none';
  notify();
}

export function cookRainbowMeal(name) {
  const p = C.state.progress;
  p.rainbowMeals = C.clamp((p.rainbowMeals || 0) + 1, 0, 99);
  p.lastMealName = name || '超級彩虹大餐';
  p.kitchenUnlockedCount = (p.kitchenUnlockedCount || 0) + 1;
  notify();
  return p.rainbowMeals;
}

export function useRainbowMeal() {
  const p = C.state.progress;
  if ((p.rainbowMeals || 0) <= 0) return false;
  p.rainbowMeals--;
  notify();
  return true;
}

export function resetProgress() {
  C.resetAll();
  resetSleepTimer();
}

/* ----------------------------------------------------- 動物瞓覺啦計時器 */
let sleepStartedAt = Date.now();
let sleepSnoozedUntil = 0;
let sleepActive = false;
let sleepWatcher = null;
let onSleepTrigger = null;

export function resetSleepTimer() {
  sleepStartedAt = Date.now();
  sleepSnoozedUntil = 0;
  sleepActive = false;
}

export function extendSleepTimer(min = 10) {
  sleepSnoozedUntil = Date.now() + min * 60 * 1000;
  sleepActive = false;
}

export function startSleepWatcher(cb) {
  onSleepTrigger = cb;
  if (sleepWatcher) clearInterval(sleepWatcher);
  sleepWatcher = setInterval(() => {
    const limitMin = Number(C.state.settings.sleepTimerMin || 0);
    if (!limitMin || sleepActive) return;
    const now = Date.now();
    if (sleepSnoozedUntil && now < sleepSnoozedUntil) return;
    const elapsedMin = (now - sleepStartedAt) / 60000;
    if (elapsedMin >= limitMin) {
      sleepActive = true;
      onSleepTrigger?.();
    }
  }, 5000);
}

export function forceSleepOverlay() {
  sleepActive = true;
  onSleepTrigger?.();
}

export function isSleepActive() {
  return sleepActive;
}

export function clearSleepActive() {
  sleepActive = false;
}
