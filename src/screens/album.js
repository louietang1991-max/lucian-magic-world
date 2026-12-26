/* =========================================================================
 *  src/screens/album.js — 動物圖鑑（161 隻動物收集冊）
 *  Biome tabs · rarity/filter chips · collected/locked cards · detail modal
 * ========================================================================= */
import * as Data from '../core/data.js';
import * as Router from '../core/router.js';
import * as Store from '../core/store.js';

const C = window.Core;

const FILTERS = [
  { id: 'all', label: () => Data.ui('全部', '全部', 'All') },
  { id: 'collected', label: () => Data.ui('已收集', '已收集', 'Collected') },
  { id: 'legend', label: () => Data.ui('傳說 ★★★★', '傳說 ★★★★', 'Legend ★★★★') },
  { id: 'rare', label: () => Data.ui('稀有 ★★★', '稀有 ★★★', 'Rare ★★★') },
  { id: 'sort', label: () => Data.ui('已收集置前', '已收集置前', 'Collected First') },
];

export function mount(el, params = {}) {
  const S = {
    loc: params && params.loc ? params.loc : 'all',
    filter: 'all',
    gridTimer: null,
    dead: false,
  };

  const clean = (s) => C.escapeHtml(C.zh(String(s == null ? '' : s)));
  const cleanRaw = (s) => C.escapeHtml(String(s == null ? '' : s));
  const collectedMap = () => C.state.progress.collected || {};

  function animalZh(a) {
    const settings = C.state.settings;
    if (settings.textLang === 'en') return a.en || a.zh || '';
    return C.zh(settings.speakLang === 'yue' ? (a.yue || a.zh) : a.zh);
  }

  function topbarHtml() {
    const animals = Data.getAnimals();
    const total = animals.length;
    const collectedCount = animals.filter((a) => collectedMap()[a.id]).length;
    return `
      <div class="topbar">
        <div class="topbar-left">
          <button type="button" class="icon-circle-btn" data-act="back" aria-label="${cleanRaw(Data.ui('返回', '返回', 'Back'))}">⬅️</button>
        </div>
        <div class="topbar-center"><span class="pill-title">${cleanRaw(Data.ui('📖 動物圖鑑', '📖 動物圖鑑', '📖 Creature Album'))}</span></div>
        <div class="topbar-right"><span class="stat-pill" data-role="count">${collectedCount}/${total}</span></div>
      </div>
    `;
  }

  function biomeTabsHtml() {
    const locs = Data.getLocations();
    return `
      <div class="album-tabs" role="tablist" aria-label="${cleanRaw(Data.ui('生態地區', '生態地區', 'Biomes'))}">
        <button type="button" class="al-tab ${S.loc === 'all' ? 'on' : ''}" data-loc="all" role="tab" aria-selected="${S.loc === 'all'}">${cleanRaw(Data.ui('全部', '全部', 'All'))}</button>
        ${locs.map((l) => `
          <button type="button" class="al-tab ${S.loc === l.id ? 'on' : ''}" data-loc="${cleanRaw(l.id)}" role="tab" aria-selected="${S.loc === l.id}">
            ${l.emoji || '🏝️'} ${cleanRaw(Data.locName(l))}
          </button>
        `).join('')}
      </div>
    `;
  }

  function filterTabsHtml() {
    return `
      <div class="album-tabs" role="group" aria-label="${cleanRaw(Data.ui('篩選', '篩選', 'Filter'))}">
        ${FILTERS.map((f) => `
          <button type="button" class="al-tab ${S.filter === f.id ? 'on' : ''}" data-filter="${f.id}" aria-pressed="${S.filter === f.id}">${cleanRaw(f.label())}</button>
        `).join('')}
      </div>
    `;
  }

  function visibleAnimals() {
    const all = Data.getAnimals();
    const col = collectedMap();
    let list = all.filter((a) => S.loc === 'all' || a.loc === S.loc);
    if (S.filter === 'collected') list = list.filter((a) => col[a.id]);
    else if (S.filter === 'legend') list = list.filter((a) => Number(a.rarity) === 4);
    else if (S.filter === 'rare') list = list.filter((a) => Number(a.rarity) === 3);
    if (S.filter === 'sort') {
      const rank = (a) => (col[a.id] ? 0 : 1);
      list = list.slice().sort((a, b) => rank(a) - rank(b) || (col[b.id]?.times || 0) - (col[a.id]?.times || 0));
    }
    return list;
  }

  function cardHtml(a) {
    const col = collectedMap();
    const rec = col[a.id];
    const rar = Data.getRarity(a.rarity);
    const has = !!rec;
    const lv = has ? (Store.calcBond(rec).lv || 1) : 1;
    const name = animalZh(a);
    return `
      <button type="button" class="al-card ${has ? '' : 'locked'}" data-id="${cleanRaw(a.id)}" style="--rc:${cleanRaw(rar.color || '#d8d0ec')}" aria-label="${has ? clean(name) : '未解鎖動物'}">
        ${has ? `<span class="al-lv">Lv.${lv}</span>` : ''}
        <img src="${Data.animalCutoutUrl(a.id)}" alt="${clean(name)}" loading="lazy" draggable="false" />
        ${has ? '' : '<span class="al-lock">🔒</span>'}
        <span class="al-name">${has ? clean(name) : '？？？'}</span>
        <span class="al-en">${has ? cleanRaw(a.en || '') : '？？？'}</span>
      </button>
    `;
  }

  function renderGrid() {
    const grid = el.querySelector('[data-role="grid"]');
    if (!grid) return;
    const list = visibleAnimals();
    if (!list.length) {
      grid.innerHTML = `
        <div class="prompt-card" style="grid-column:1/-1;margin:24px auto">
          <div class="word-big" style="font-size:20px">${cleanRaw(Data.ui('呢度暫時未有動物', '這裡暫時沒有動物', 'No animals here yet'))}</div>
          <div class="word-sub">${cleanRaw(Data.ui('試下揀第個地區或者篩選啦～', '試試選別的地區或篩選吧～', 'Try another biome or filter!'))}</div>
        </div>
      `;
      return;
    }
    grid.innerHTML = list.map(cardHtml).join('');
    grid.querySelectorAll('.al-card').forEach((card) => {
      card.addEventListener('click', () => onCardClick(card.dataset.id, card));
    });
  }

  function render() {
    el.innerHTML = `
      ${topbarHtml()}
      ${biomeTabsHtml()}
      ${filterTabsHtml()}
      <div class="album-grid" data-role="grid" role="list"></div>
    `;

    el.querySelector('[data-act="back"]')?.addEventListener('click', () => { Data.sfx('tick'); Router.go('home'); });

    el.querySelectorAll('[data-loc]').forEach((tab) => {
      tab.addEventListener('click', () => {
        S.loc = tab.dataset.loc || 'all';
        Data.sfx('tick');
        render();
      });
    });
    el.querySelectorAll('[data-filter]').forEach((tab) => {
      tab.addEventListener('click', () => {
        S.filter = tab.dataset.filter || 'all';
        Data.sfx('tick');
        render();
      });
    });

    renderGrid();
  }

  function onCardClick(id, card) {
    const a = Data.getAnimal(id);
    if (!a) return;
    const rec = collectedMap()[id];
    if (!rec) {
      Data.sfx('wrong');
      if (card) {
        card.classList.remove('wobble');
        void card.offsetWidth;
        card.classList.add('wobble');
        setTimeout(() => card.classList.remove('wobble'), 440);
      }
      Router.toast(Data.ui('去探險餵飽佢就會解鎖啦 🔒', '去探險餵飽牠就會解鎖啦 🔒', 'Explore & feed to unlock! 🔒'));
      return;
    }
    Data.sfx('tap');
    openDetail(a, rec);
  }

  /* ------------------------------------------------------------------ detail modal */
  function openDetail(a, rec) {
    const rar = Data.getRarity(a.rarity);
    const stars = rar.stars || Number(a.rarity) || 1;
    const bond = Store.calcBond(rec);
    const facts = Data.getAnimalFacts(a);
    const factIdx = Math.max(0, Math.min(facts.length - 1, (rec.facts || 0) % Math.max(1, facts.length)));
    const factRaw = facts[factIdx] || Data.ui('呢隻動物好有趣呀！', '這隻動物好有趣呀！');
    const loc = Data.getLocation(a.loc);
    const name = animalZh(a);
    const py = Data.animalPinyin(a);
    const activeLang = Data.lang();

    Router.openModal((card, close) => {
      card.innerHTML = `
        <div class="al-detail">
          <div class="ad-hero">
            <img src="${Data.animalHeroUrl(a.id)}" alt="${cleanRaw(name)}" draggable="false" />
          </div>
          <div class="row" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center">
            <span class="stat-pill" style="background:linear-gradient(180deg,#fff3c2,#ffe07a);color:#6e4500">
              ${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 4 - stars))} ${cleanRaw(Data.rarityLabel(a.rarity))}
            </span>
            <span class="stat-pill">💖 ${cleanRaw(Data.bondTitle(bond.lv))} Lv.${bond.lv}</span>
          </div>
          <div class="bond-bar" style="width:100%;height:12px;border-radius:999px;background:#ece6fa;overflow:hidden" aria-hidden="true">
            <div style="height:100%;width:${Math.max(0, Math.min(100, bond.pct || 0))}%;border-radius:999px;background:linear-gradient(90deg,#ff7eb3,#ffc93c,#49d89c)"></div>
          </div>
          <h3 class="ad-name">${cleanRaw(name)}</h3>
          ${py ? `<p class="ad-py">${cleanRaw(py)}</p>` : ''}
          <p class="ad-en">${cleanRaw(Data.isEn() ? C.zh(a.yue || a.zh || '') : (a.en || ''))}</p>
          <button type="button" class="ad-fact" style="border:0;cursor:pointer;color:var(--ink)" data-act="fact" aria-label="${cleanRaw(Data.ui('聽小知識', '聽小知識', 'Hear Fun Fact'))}">
            🍬 ${cleanRaw(Data.isEn() ? (a.yue || a.zh || '') + ' · ' + factRaw : factRaw)} <span style="white-space:nowrap">🔊 ${cleanRaw(Data.ui('聽一聽', '聽一聽', 'Listen'))}</span>
          </button>
          <div class="ad-voices">
            <button type="button" class="candy-btn ghost${activeLang === 'yue' ? ' on' : ''}" data-voice="yue">粵語</button>
            <button type="button" class="candy-btn ghost${activeLang === 'man' ? ' on' : ''}" data-voice="man">普通話</button>
            <button type="button" class="candy-btn ghost${activeLang === 'en' ? ' on' : ''}" data-voice="en">English</button>
          </div>
          <div class="ad-actions">
            <button type="button" class="candy-btn primary" data-act="feed">${cleanRaw(Data.ui('🍎 去餵佢', '🍎 去餵牠', '🍎 Feed'))}</button>
            <button type="button" class="candy-btn sky" data-act="island">${cleanRaw(Data.ui('🏝️ 動物島', '🏝️ 動物島', '🏝️ Island'))}</button>
            <button type="button" class="candy-btn soft" data-act="close">${cleanRaw(Data.ui('關閉', '關閉', 'Close'))}</button>
          </div>
        </div>
      `;

      card.querySelector('[data-act="fact"]')?.addEventListener('click', () => {
        Data.sfx('tap');
        try { Data.speakFact(a.id, factIdx); } catch (e) {}
      });

      card.querySelectorAll('[data-voice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Data.sfx('tap');
          try { Data.speakAnimal(a.id, btn.dataset.voice); } catch (e) {}
        });
      });

      card.querySelector('[data-act="feed"]')?.addEventListener('click', () => {
        Data.sfx('tap');
        close();
        Router.go('feed', { animalId: a.id, locId: a.loc });
      });
      card.querySelector('[data-act="island"]')?.addEventListener('click', () => {
        Data.sfx('tap');
        close();
        Router.go('island', { tab: a.loc });
      });
      card.querySelector('[data-act="close"]')?.addEventListener('click', () => {
        Data.sfx('tap');
        close();
      });

      return () => {};
    });
  }

  /* ------------------------------------------------------------------ boot */
  render();

  return () => {
    S.dead = true;
    if (S.gridTimer) clearTimeout(S.gridTimer);
    try { Router.closeModal(); } catch (e) {}
  };
}
