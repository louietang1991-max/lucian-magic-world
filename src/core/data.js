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
export function lang() {
  return C.state.settings.speakLang || 'yue';
}

export function isEn() {
  return C.state.settings.textLang === 'en';
}

export function setLanguage(nextLang) {
  const st = C.state.settings;
  const target = ['yue', 'man', 'en'].includes(nextLang) ? nextLang : 'yue';
  if (target === 'en') {
    if (st.textLang === 'zh' || st.textLang === 'zhs') {
      st.lastZhTextLang = st.textLang;
    }
    st.speakLang = 'en';
    st.textLang = 'en';
  } else {
    st.speakLang = target;
    st.textLang = (st.lastZhTextLang === 'zhs' || st.lastZhTextLang === 'zh') ? st.lastZhTextLang : 'zh';
  }
  C.save();
  try { C.bus.emit('state:changed', C.state); } catch {}
  try { window.AudioKit?.preloadCommon?.(); } catch {}
}

export function ui(yueText, manText, enText) {
  if (isEn() && enText != null && enText !== '') return enText;
  if (lang() === 'man') return C.zh(manText != null ? manText : yueText);
  return C.zh(yueText);
}

export function locName(loc) {
  if (!loc) return '';
  return isEn() ? (loc.en || loc.zh || '') : C.zh(loc.zh || '');
}

export function topicName(t) {
  if (!t) return '';
  return isEn() ? (t.en || t.zh || '') : C.zh(t.zh || '');
}

export function toyName(t) {
  if (!t) return '';
  return isEn() ? (t.en || t.zh || '') : C.zh(t.zh || '');
}

export function toyDesc(t) {
  if (!t) return '';
  return ui(t.desc || '', t.descMan || t.desc || '', t.descEn || t.en || '');
}

export function rarityLabel(tier) {
  const n = Number(tier) || 1;
  if (n >= 4) return ui('傳說', '傳說', 'Legend');
  if (n === 3) return ui('稀有', '稀有', 'Rare');
  if (n === 2) return ui('特別', '特別', 'Special');
  return ui('普通', '普通', 'Common');
}

export function bondTitle(lv) {
  const n = Number(lv) || 1;
  if (n >= 3) return ui('超級死黨', '超級好朋友', 'Bestie');
  if (n >= 2) return ui('好朋友', '好朋友', 'Good Pal');
  return ui('新朋友', '新朋友', 'New Pal');
}

export function getAnimalFacts(animal) {
  if (!animal) return [];
  if (lang() === 'man') {
    const man = window.ANIMAL_FACTS_MAN?.[animal.id];
    if (Array.isArray(man) && man.length) return man;
  }
  return Array.isArray(animal.facts) ? animal.facts : [];
}

export function animalPinyin(animal) {
  if (!animal || lang() !== 'man') return '';
  return animal.py || '';
}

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

export function speakAnimal(id, forceLang) {
  const a = getAnimal(id);
  if (!a || !window.AudioKit) return Promise.resolve();
  const l = forceLang || lang();
  const fb = l === 'en' ? a.en : (l === 'yue' ? (a.yue || a.zh) : a.zh);
  const ttsLang = l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  return window.AudioKit.play(`a/${id}/${l}`, { fallbackText: fb, lang: ttsLang });
}

export function speakFact(id, idx = 0, forceLang) {
  const a = getAnimal(id);
  if (!a || !window.AudioKit) return Promise.resolve();
  const l = forceLang || lang();
  if (l === 'man') {
    const manFacts = window.ANIMAL_FACTS_MAN?.[id];
    const text = (Array.isArray(manFacts) && manFacts[idx]) || (a.facts && a.facts[idx]) || '';
    return window.AudioKit.play(`f/${id}/${idx}/man`, { fallbackText: text, lang: 'zh-CN' });
  }
  const text = (a.facts && a.facts[idx]) || '';
  return window.AudioKit.play(`f/${id}/${idx}`, { fallbackText: text, lang: 'zh-HK' });
}

export function speakFood(food, forceLang) {
  if (!food || !window.AudioKit) return Promise.resolve();
  const l = forceLang || lang();
  const fb = l === 'en' ? (food.en || food.zh) : (l === 'yue' ? (food.yue || food.zh) : (food.zh || food.yue));
  const ttsLang = l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  if (food.id && food.id !== 'rainbow') {
    return window.AudioKit.play(`food/${food.id}/${l}`, { fallbackText: fb, lang: ttsLang });
  }
  return window.AudioKit.say(fb, { lang: ttsLang });
}

export function speakTrainPair(pair, pairIndex, forceLang) {
  if (!pair || !window.AudioKit) return Promise.resolve();
  const l = forceLang || lang();
  const mw = l === 'yue' ? (pair.yueMw || pair.mw) : pair.mw;
  const noun = l === 'man' ? (pair.manNoun || pair.noun) : pair.noun;
  const fb = l === 'en' ? (pair.en || `${pair.num || '一'}${mw}${noun}`) : `${pair.num || '一'}${mw}${noun}`;
  const ttsLang = l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  if (pairIndex != null && pairIndex >= 0) {
    return window.AudioKit.play(`train/${pairIndex}/${l}`, { fallbackText: fb, lang: ttsLang });
  }
  return window.AudioKit.say(fb, { lang: ttsLang });
}

export function speakVocab(item, forceLang) {
  if (!item || !window.AudioKit) return Promise.resolve();
  const l = forceLang || lang();
  if (item.audioKey) {
    return window.AudioKit.play(item.audioKey, { fallbackText: item.yue || item.zh, lang: l === 'man' ? 'zh-CN' : l === 'en' ? 'en-US' : 'zh-HK' });
  }
  const fb = l === 'en' ? item.en : (l === 'yue' ? (item.yue || item.zh) : item.zh);
  const ttsLang = l === 'en' ? 'en-US' : l === 'man' ? 'zh-CN' : 'zh-HK';
  return window.AudioKit.play(`v/${item.topicId}/${item.index}/${l}`, { fallbackText: fb, lang: ttsLang });
}

export function speakPhrase(key, fallbackText, forceLang) {
  if (!window.AudioKit) return Promise.resolve();
  const l = forceLang || lang();
  const prefix = l === 'man' ? 'p/zh-CN' : l === 'en' ? 'p/en' : 'p/zh-HK';
  const ttsLang = l === 'man' ? 'zh-CN' : l === 'en' ? 'en-US' : 'zh-HK';
  return window.AudioKit.play(`${prefix}/${key}`, { fallbackText: fallbackText || '', lang: ttsLang });
}

export function speakText(text, ttsLang) {
  if (!window.AudioKit || !text) return Promise.resolve();
  const resolved = ttsLang || (lang() === 'man' ? 'zh-CN' : lang() === 'en' ? 'en-US' : 'zh-HK');
  return window.AudioKit.say(text, { lang: resolved });
}
