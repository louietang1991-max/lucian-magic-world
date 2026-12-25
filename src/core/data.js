/* =========================================================================
 *  src/core/data.js — 161 隻動物、10 大生態、28 食物、6 玩具、16 詞庫、語音封裝
 *  兼顧智慧權重出題（錯題重溫）與純淨語言顯示（粵語模式唔會漏普通話拼音）
 * ========================================================================= */
const C = window.Core;

export function getAnimals() {
  return window.ANIMAL_DATA || [];
}

export function getLocations() {
  return window.LOCATIONS || [];
}

export function getRarity(tier) {
  return (window.RARITY || {})[tier] || { zh: '普通', color: '#58c96c', glow: '#b6ff8a', stars: 1 };
}

export function getAnimal(id) {
  return getAnimals().find((a) => a.id === id) || null;
}

export function getLocation(id) {
  return getLocations().find((l) => l.id === id) || getLocations()[0] || null;
}

export function getAnimalsByLoc(locId) {
  return getAnimals().filter((a) => a.loc === locId);
}

export function getFoods() {
  return window.DietData?.FOODS || {};
}

export function getFood(id) {
  return getFoods()[id] || null;
}

export function getDiet(animalId) {
  if (window.DietData?.getDiet) return window.DietData.getDiet(animalId);
  return { diet: 'herb', fav: 'apple', ok: ['apple', 'leaf', 'carrot'], dislikes: ['chili', 'lemon'], style: 'hand', stunt: 'spin', acc: 'bow' };
}

export function buildFeedTray(animalId) {
  if (window.DietData?.buildTray) return window.DietData.buildTray(animalId);
  return { items: [getFood('apple'), getFood('carrot'), getFood('lemon')].filter(Boolean), diet: getDiet(animalId) };
}

export function getIslandToys() {
  return window.DietData?.ISLAND_TOYS || [];
}

export function getKitchenIngredients() {
  return window.DietData?.KITCHEN_INGREDIENTS || [];
}

export function cookRecipe(idA, idB) {
  if (window.DietData?.cookRecipe) return window.DietData.cookRecipe(idA, idB);
  return { emoji: '🌈', zh: '超級彩虹大餐', en: 'Super Rainbow Feast' };
}

export function getMeasureTrainPairs() {
  return window.DietData?.MEASURE_TRAIN_PAIRS || [];
}

/* ----------------------------------------------------- 資產路徑 (統一管理) */
export const animalCutoutUrl = (id) => `assets/img/animals/cutout-webp/${id}.webp`;
export const animalHeroUrl = (id) => `assets/img/animals/hero-web/${id}_s1.jpg`;
export const sceneUrl = (locId) => `assets/img/scenes/${locId}.jpg`;
export const propUrl = (name) => `assets/img/props/${String(name || '').replace(/\.webp$/i, '')}.webp`;
export const foodUrl = (id) => getFood(id)?.img || `assets/img/foods/${id}.webp`;
export const toyUrl = (id) => {
  const t = getIslandToys().find((x) => x.id === id);
  return t?.img || `assets/img/toys/${id}.webp`;
};

export function vocabImageUrl(item) {
  if (!item) return null;
  if (item.photoDataUrl) return item.photoDataUrl;
  const idx = window.AI_INDEX?.items || {};
  if (item.topicId != null && item.index != null) {
    const hit = idx[`${item.topicId}/${item.index}`];
    if (hit) return hit;
  }
  return null;
}

export function renderVocabArt(item) {
  const url = vocabImageUrl(item);
  if (url) {
    return `<img class="vocab-img" src="${url}" alt="${C.escapeHtml(item.zh || '')}" draggable="false" />`;
  }
  if (item?.art && window.Art?.item) {
    return `<span class="vocab-svg">${window.Art.item(item)}</span>`;
  }
  if (item?.emoji) return `<span class="vocab-emoji">${item.emoji}</span>`;
  return `<span class="vocab-word-art">${C.escapeHtml(C.zh(item?.yue || item?.zh || '?'))}</span>`;
}

/* ----------------------------------------------------- 詞庫主題 (含屋企專屬) */
export function getVocabTopics() {
  const out = [];
  const raw = window.VOCAB || {};
  for (const [topicId, topic] of Object.entries(raw)) {
    const items = (topic.items || []).map((it, index) => ({
      ...it,
      topicId,
      index,
      itemKey: `${topicId}/${index}`,
    }));
    out.push({ id: topicId, zh: topic.zh, en: topic.en, emoji: topic.emoji || '📚', items });
  }
  // 合併本機 IndexedDB 自訂家庭字卡
  if (C.state.settings.familyTopicEnabled && window.FamilyDB?.getCachedCards) {
    const fam = window.FamilyDB.getCachedCards() || [];
    if (fam.length) {
      out.push({
        id: 'family',
        zh: '屋企專屬',
        en: 'Family',
        emoji: '🏠',
        isFamily: true,
        items: fam.map((c, idx) => ({
          id: c.id,
          topicId: 'family',
          index: idx,
          itemKey: `family/${c.id}`,
          zh: c.zh || '屋企字卡',
          yue: c.zh || '屋企字卡',
          py: c.py || '',
          en: c.en || '',
          photoDataUrl: c.photoDataUrl || '',
          audioKey: `fam/${c.id}`,
          isFamily: true,
        })),
      });
    }
  }
  return out;
}

export function getActiveVocabItems({ requireImage = false, allowZhOnly = true } = {}) {
  const enabled = new Set(C.state.settings.topics || []);
  const topics = getVocabTopics().filter((t) => t.isFamily || enabled.has(t.id));
  const pool = topics.length ? topics : getVocabTopics();
  let items = pool.flatMap((t) => t.items);
  if (!allowZhOnly) items = items.filter((it) => !it.zhOnly);
  if (requireImage) {
    items = items.filter((it) => vocabImageUrl(it) || (it.art && window.Art?.ITEMS?.includes(it.art)) || /^n\d+$/.test(it.art || ''));
  }
  return items;
}

/* ----------------------------------------------------- 智慧加權抽題與自適應選項 */
export function getAdaptiveOptionCount(itemKey) {
  const st = C.state.progress.stats?.items?.[itemKey];
  const miss = C.state.progress.mistakes?.[itemKey] || 0;
  if (!st || miss >= 1 || (st.correct || 0) < 1) return 2;
  if ((st.correct || 0) >= 4 && miss === 0) return 4;
  return 3;
}

export function pickWeightedVocab(items, count = 1, excludeKeys = new Set()) {
  const pool = items.filter((it) => !excludeKeys.has(it.itemKey));
  if (!pool.length) return [];
  const chosen = [];
  const avail = pool.slice();
  while (chosen.length < count && avail.length) {
    const weights = avail.map((it) => {
      const miss = C.state.progress.mistakes?.[it.itemKey] || 0;
      const seen = C.state.progress.stats?.items?.[it.itemKey]?.seen || 0;
      const famBonus = it.isFamily ? 1.8 : 1;
      const seenPenalty = seen > 8 ? 0.7 : 1;
      return (1 + miss * 3.2) * famBonus * seenPenalty;
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    let pickIdx = 0;
    for (let i = 0; i < avail.length; i++) {
      r -= weights[i];
      if (r <= 0) { pickIdx = i; break; }
    }
    chosen.push(avail.splice(pickIdx, 1)[0]);
  }
  return chosen;
}

/* ----------------------------------------------------- 純淨語言顯示（零漏拼音！） */
export function formatWord(item, settings = C.state.settings) {
  if (!item) return { main: '', sub: '' };
  const speakLang = settings.speakLang || 'yue';
  const textLang = settings.textLang || 'zh';
  if (textLang === 'en') {
    return { main: item.en || item.zh || '', sub: speakLang === 'man' ? (item.py || '') : '' };
  }
  const zhText = speakLang === 'yue' ? (item.yue || item.zh || '') : (item.zh || '');
  const main = C.zh(zhText);
  // 嚴格規則：只有普通話模式先顯示拼音；粵語／英文絕唔漏出 wèi / gē 拼音！
  if (speakLang === 'man' && item.py) {
    return { main, sub: item.py };
  }
  return { main, sub: item.en && speakLang === 'en' ? item.en : '' };
}

export function animalDisplayName(animal, settings = C.state.settings) {
  if (!animal) return '';
  if (settings.textLang === 'en') return animal.en || animal.zh || '';
  return C.zh(settings.speakLang === 'yue' ? (animal.yue || animal.zh) : animal.zh);
}

/* ----------------------------------------------------- 語音與音效封裝 */
export function sfx(name, arg) {
  if (!C.state.settings.sfx) return;
  try {
    const fn = window.AudioKit?.[name];
    if (typeof fn === 'function') fn.call(window.AudioKit, arg);
  } catch {}
}

export function speakAnimal(id, lang) {
  const a = getAnimal(id);
  if (!a || !window.AudioKit) return Promise.resolve();
  const l = lang || C.state.settings.speakLang || 'yue';
  const fb = l === 'en' ? a.en : (l === 'yue' ? (a.yue || a.zh) : a.zh);
  const ttsLang = l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  return window.AudioKit.play(`a/${id}/${l}`, { fallbackText: fb, lang: ttsLang });
}

export function speakFact(id, idx = 0) {
  const a = getAnimal(id);
  if (!a || !window.AudioKit) return Promise.resolve();
  const text = (a.facts && a.facts[idx]) || '';
  return window.AudioKit.play(`f/${id}/${idx}`, { fallbackText: text, lang: 'zh-HK' });
}

export function speakVocab(item, lang) {
  if (!item || !window.AudioKit) return Promise.resolve();
  const l = lang || C.state.settings.speakLang || 'yue';
  if (item.audioKey) {
    return window.AudioKit.play(item.audioKey, { fallbackText: item.yue || item.zh, lang: 'zh-HK' });
  }
  const fb = l === 'en' ? item.en : (l === 'yue' ? (item.yue || item.zh) : item.zh);
  const ttsLang = l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  return window.AudioKit.play(`v/${item.topicId}/${item.index}/${l}`, { fallbackText: fb, lang: ttsLang });
}

export function speakPhrase(key, fallbackText) {
  if (!window.AudioKit) return Promise.resolve();
  return window.AudioKit.play(`p/zh-HK/${key}`, { fallbackText: fallbackText || '', lang: 'zh-HK' });
}

export function speakText(text, lang = 'zh-HK') {
  if (!window.AudioKit || !text) return Promise.resolve();
  return window.AudioKit.say(text, { lang });
}
