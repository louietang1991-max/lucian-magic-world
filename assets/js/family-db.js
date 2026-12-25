/* =========================================================================
 *  family-db.js — 屋企專屬家庭字卡：100% 本機 IndexedDB 儲存（零上傳）
 *
 *  資料庫：lucian_family_cards_v1 · store: cards (keyPath: 'id')
 *  字卡：{ id, zh, en, py, photoDataUrl, audioBlob, audioMime, createdAt }
 *
 *  對外：window.FamilyDB
 *    open() / list() / get(id) / put(card) / remove(id)
 *    getAudioUrl(id) / compressImage(file, maxSize, quality)
 *    getCachedCards() / buildTopic() / syncCache()
 *  正常情況下讀寫 IndexedDB；如果瀏覽器完全禁止 IndexedDB（例如私密瀏覽
 *  嘅嚴格限制），會自動跌返記憶體暫存，唔會令畫面卡死。
 * ========================================================================= */
(function () {
  'use strict';

  const DB_NAME = 'lucian_family_cards_v1';
  const DB_VERSION = 1;
  const STORE = 'cards';

  let dbPromise = null;          // Promise<IDBDatabase | null>
  let fallbackMode = false;      // 真正用得嘅只有記憶體
  let cache = [];                // 記憶體快照（依 createdAt 新→舊）
  const urlCache = new Map();    // id -> { blob, url }
  const rawBlobCache = new Map(); // id -> audioBlob（用嚟判斷錄音有冇變）
  let syncPromise = null;
  let readyPromise = null;

  /* ------------------------------------------------------------------ 小工具 */
  function core() { return window.Core || null; }
  function makeId() {
    const C = core();
    if (C && C.uid) return 'fam-' + C.uid();
    return 'fam-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function normalizeCard(card) {
    const c = card || {};
    const out = {
      id: c.id || makeId(),
      zh: String(c.zh == null ? '' : c.zh),
      en: String(c.en == null ? '' : c.en),
      py: String(c.py == null ? '' : c.py),
      photoDataUrl: typeof c.photoDataUrl === 'string' ? c.photoDataUrl : '',
      audioBlob: c.audioBlob && typeof c.audioBlob === 'object' ? c.audioBlob : null,
      audioMime: String(c.audioMime || (c.audioBlob && c.audioBlob.type) || 'audio/webm'),
      createdAt: Number(c.createdAt) || Date.now(),
    };
    return out;
  }
  function sortNewestFirst(arr) {
    return arr.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  function emitChanged() {
    try {
      const C = core();
      if (C && C.bus && typeof C.bus.emit === 'function') C.bus.emit('family:changed', cache.slice());
    } catch (e) { /* 冇事件巴士都唔緊要 */ }
  }
  function revokeUrl(id) {
    const hit = urlCache.get(id);
    if (hit && hit.url) {
      try { URL.revokeObjectURL(hit.url); } catch (e) {}
    }
    urlCache.delete(id);
    rawBlobCache.delete(id);
  }
  function clearAllBlobs() {
    for (const id of Array.from(urlCache.keys())) revokeUrl(id);
    rawBlobCache.clear();
  }

  /* -------------------------------------------------------------- IndexedDB */
  function idbAvailable() {
    try { return typeof indexedDB !== 'undefined' && indexedDB !== null; } catch (e) { return false; }
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!idbAvailable()) {
        fallbackMode = true;
        resolve(null);
        return;
      }
      let req;
      try {
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) {
        fallbackMode = true;
        resolve(null);
        return;
      }
      let settled = false;
      const finish = (db) => {
        if (settled) return;
        settled = true;
        if (!db) { fallbackMode = true; dbPromise = null; } // 下次可以再試開
        resolve(db || null);
      };
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            const store = db.createObjectStore(STORE, { keyPath: 'id' });
            try { store.createIndex('createdAt', 'createdAt', { unique: false }); } catch (e) {}
          }
        } catch (e) { console.warn('[FamilyDB] upgrade failed', e); }
      };
      req.onsuccess = () => {
        const db = req.result;
        // 如果之後關咗／連線錯誤 → 下次重新開
        db.onversionchange = () => { try { db.close(); } catch (e) {} dbPromise = null; };
        db.onclose = () => { dbPromise = null; };
        finish(db);
      };
      req.onerror = () => {
        console.warn('[FamilyDB] IndexedDB open failed — 改用記憶體暫存', req.error);
        finish(null);
      };
      req.onblocked = () => {
        console.warn('[FamilyDB] IndexedDB blocked');
        // 唔急住 reject：等其他分頁釋放
      };
    });
    return dbPromise;
  }

  function idbGetAll(db) {
    return new Promise((resolve, reject) => {
      let t;
      try { t = db.transaction(STORE, 'readonly'); } catch (e) { reject(e); return; }
      const req = t.objectStore(STORE).getAll();
      let rows = [];
      req.onsuccess = () => { rows = req.result || []; };
      t.oncomplete = () => resolve(rows);
      t.onerror = () => reject(t.error || req.error || new Error('getAll error'));
      t.onabort = () => reject(t.error || new Error('getAll abort'));
    });
  }
  function idbGet(db, id) {
    return new Promise((resolve, reject) => {
      let t;
      try { t = db.transaction(STORE, 'readonly'); } catch (e) { reject(e); return; }
      const req = t.objectStore(STORE).get(id);
      let row = null;
      req.onsuccess = () => { row = req.result || null; };
      t.oncomplete = () => resolve(row);
      t.onerror = () => reject(t.error || req.error || new Error('get error'));
      t.onabort = () => reject(t.error || new Error('get abort'));
    });
  }
  function idbPut(db, card) {
    return new Promise((resolve, reject) => {
      let t;
      try { t = db.transaction(STORE, 'readwrite'); } catch (e) { reject(e); return; }
      t.objectStore(STORE).put(card);
      t.oncomplete = () => resolve(card);
      t.onerror = () => reject(t.error || new Error('put error'));
      t.onabort = () => reject(t.error || new Error('put abort'));
    });
  }
  function idbDelete(db, id) {
    return new Promise((resolve, reject) => {
      let t;
      try { t = db.transaction(STORE, 'readwrite'); } catch (e) { reject(e); return; }
      t.objectStore(STORE).delete(id);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error || new Error('delete error'));
      t.onabort = () => reject(t.error || new Error('delete abort'));
    });
  }

  /* ---------------------------------------------------------- 公開 API —— 讀寫 */
  function open() {
    return openDb();
  }

  async function list() {
    const db = await openDb();
    if (!db || fallbackMode) return sortNewestFirst(cache.map((c) => ({ ...c })));
    try {
      const rows = await idbGetAll(db);
      return sortNewestFirst((rows || []).map(normalizeCard));
    } catch (e) {
      console.warn('[FamilyDB] list failed', e);
      return sortNewestFirst(cache.map((c) => ({ ...c })));
    }
  }

  async function get(id) {
    if (!id) return null;
    const db = await openDb();
    if (!db || fallbackMode) {
      const hit = cache.find((c) => c.id === id);
      return hit ? { ...hit } : null;
    }
    try {
      const row = await idbGet(db, id);
      return row ? normalizeCard(row) : null;
    } catch (e) {
      console.warn('[FamilyDB] get failed', e);
      const hit = cache.find((c) => c.id === id);
      return hit ? { ...hit } : null;
    }
  }

  async function put(card) {
    const c = normalizeCard(card);
    const db = await openDb();
    if (db && !fallbackMode) {
      try {
        await idbPut(db, c);
      } catch (e) {
        console.warn('[FamilyDB] put failed — 改用記憶體暫存', e);
      }
    }
    const i = cache.findIndex((x) => x.id === c.id);
    if (i >= 0) cache[i] = c; else cache.push(c);
    cache = sortNewestFirst(cache);
    // 錄音有變就清走舊 objectURL，下次重新 create
    const prevBlob = rawBlobCache.get(c.id);
    if (urlCache.has(c.id) && prevBlob !== c.audioBlob) revokeUrl(c.id);
    if (c.audioBlob) rawBlobCache.set(c.id, c.audioBlob);
    emitChanged();
    return { ...c };
  }

  async function remove(id) {
    if (!id) return;
    const db = await openDb();
    if (db && !fallbackMode) {
      try { await idbDelete(db, id); } catch (e) { console.warn('[FamilyDB] remove failed', e); }
    }
    cache = cache.filter((c) => c.id !== id);
    revokeUrl(id);
    emitChanged();
  }

  async function getAudioUrl(id) {
    if (!id) return null;
    let card = cache.find((c) => c.id === id);
    if (!card || card.audioBlob == null) card = await get(id);
    if (!card || !card.audioBlob) return null;
    const cached = urlCache.get(id);
    if (cached && cached.blob === card.audioBlob) return cached.url;
    if (cached) revokeUrl(id);
    let url = null;
    try { url = URL.createObjectURL(card.audioBlob); } catch (e) { return null; }
    rawBlobCache.set(id, card.audioBlob);
    urlCache.set(id, { blob: card.audioBlob, url });
    return url;
  }

  /* -------------------------------------------------------- 圖片壓縮（本機） */
  function compressImage(file, maxSize = 320, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('no file')); return; }
      const finish = (dataUrl) => resolve(dataUrl);
      const fromBitmap = (img, w, h) => {
        try {
          const scale = Math.min(1, maxSize / Math.max(w, h));
          const outW = Math.max(1, Math.round(w * scale));
          const outH = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);
          finish(canvas.toDataURL('image/jpeg', quality));
        } catch (e) {
          reject(e);
        }
      };
      // 現代瀏覽器：用 createImageBitmap（快、自動處理 EXIF 旋轉）
      if (typeof createImageBitmap === 'function' && window.Blob && file instanceof Blob) {
        createImageBitmap(file, { imageOrientation: 'from-image' }).then((bmp) => {
          const w = bmp.width, h = bmp.height;
          fromBitmap(bmp, w, h);
          try { bmp.close && bmp.close(); } catch (e) {}
        }).catch(() => readViaFileReader());
      } else {
        readViaFileReader();
      }
      function readViaFileReader() {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => fromBitmap(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
          img.onerror = () => reject(new Error('image decode failed'));
          img.src = reader.result;
        };
        reader.onerror = () => reject(reader.error || new Error('read failed'));
        reader.readAsDataURL(file);
      }
    });
  }

  /* -------------------------------------------------- 學習遊戲用：同步快照＋主題 */
  function getCachedCards() {
    return cache.slice();
  }

  async function syncCache() {
    if (syncPromise) return syncPromise;
    syncPromise = (async () => {
      const db = await openDb();
      let rows = null;
      if (db && !fallbackMode) {
        try { rows = await idbGetAll(db); } catch (e) {
          console.warn('[FamilyDB] syncCache failed', e);
          rows = null;
        }
      }
      if (rows) {
        // 保留仲喺 objectURL cache 嘅錄音，其他跟 DB 最新狀態
        const next = sortNewestFirst(rows.map(normalizeCard));
        const ids = new Set(next.map((c) => c.id));
        for (const id of Array.from(urlCache.keys())) if (!ids.has(id)) revokeUrl(id);
        for (const c of next) {
          const prevBlob = rawBlobCache.get(c.id);
          if (prevBlob !== c.audioBlob) {
            if (urlCache.has(c.id)) revokeUrl(c.id);
            rawBlobCache.delete(c.id);
          }
          if (c.audioBlob) rawBlobCache.set(c.id, c.audioBlob);
        }
        cache = next;
      }
      emitChanged();
      return cache.slice();
    })();
    try { return await syncPromise; } finally { syncPromise = null; }
  }

  /**
   * 俾學習遊戲（screen-learn.js A/B/C/D）用嘅字卡項目：
   *   familyId  → 發音 key 'fam/<id>'（屏 screen-learn 用嚟播 IndexedDB 錄音）
   *   zh 係「顯示用字」（screen-learn wordHtml 會再 C.zh）、yue 係粵語讀音
   *   photoDataUrl → 題目／答案圖片（有相先有，冇就 Art.item 顯示中文 fallback）
   *   en / py 跟返字卡本身（screen-learn 自己按 textLang 揀顯示）
   */
  function topicItemFor(card, index) {
    return {
      zh: card.zh,
      word: card.zh,
      yue: card.zh,
      en: card.en || card.zh,
      py: card.py || '',
      art: 'family:' + card.id,
      emoji: '🏠',
      zhOnly: false,
      topicId: 'family',
      topicZh: '屋企專屬',
      index,
      familyId: card.id,
      photoDataUrl: card.photoDataUrl || '',
      hasAudio: !!card.audioBlob,
    };
  }

  /**
   * 建立「屋企專屬」主題（同步，讀記憶體快照）。
   * 每個 item 帶齊 zh / word / en / py / familyId / photoDataUrl，
   * 對應 screen-learn.js 嘅 family 題目（圖片用相片，發音用 'fam/<id>' 錄音，
   * 冇錄音就由 AudioKit 自動 fallback 去詞音檔或 TTS）。
   * 冇字卡 → items 為空陣列。
   */
  function buildTopic() {
    const cards = cache.slice();
    const items = [];
    cards.forEach((card, i) => {
      if (!card || !card.zh) return;
      items.push(topicItemFor(card, i));
    });
    return { id: 'family', zh: '屋企專屬', en: 'Family', emoji: '🏠', artType: 'family', items };
  }

  /* --------------------------------------------------------------- 初始化 */
  function init() {
    if (readyPromise) return readyPromise;
    readyPromise = (async () => {
      try { await openDb(); } catch (e) {}
      try { await syncCache(); } catch (e) {}
      return cache.slice();
    })();
    return readyPromise;
  }

  // 快取命中時唔好俾外面改到內部 cache
  window.FamilyDB = {
    DB_NAME,
    STORE,
    get fallback() { return fallbackMode; },
    get ready() { return readyPromise; },
    open,
    list,
    get,
    put,
    remove,
    getAudioUrl,
    compressImage,
    getCachedCards,
    syncCache,
    buildTopic,
    init,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { init(); }, { once: true });
    } else {
      init();
    }
  }
})();
