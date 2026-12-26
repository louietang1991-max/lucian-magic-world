/* =========================================================================
 *  sw.js — 《Lucian 的魔法世界》v4.0 100% 離線 PWA Service Worker
 * ========================================================================= */
const VERSION = 'lucian-magic-v5.5.0-wand-wardrobe';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/img/icon.svg',
  './assets/img/icon-180.png',
  './assets/img/icon-192.png',
  './assets/audio/manifest.json',
  './src/styles/app.css',
  './src/main.js',
  './src/core/compat.js',
  './src/core/store.js',
  './src/core/router.js',
  './src/core/data.js',
  './src/screens/boot.js',
  './src/screens/home.js',
  './src/screens/explore-map.js',
  './src/screens/explore.js',
  './src/screens/feed.js',
  './src/screens/island.js',
  './src/screens/learn.js',
  './src/screens/album.js',
  './src/screens/parent.js',
  './assets/js/zhs-map.js',
  './assets/js/audio-manifest.js',
  './assets/js/ai-index.js',
  './assets/js/data-animals.js',
  './assets/js/animals-beach.js',
  './assets/js/animals-sea.js',
  './assets/js/animals-underwater.js',
  './assets/js/animals-river.js',
  './assets/js/animals-forest.js',
  './assets/js/animals-grass.js',
  './assets/js/animals-desert.js',
  './assets/js/animals-snow.js',
  './assets/js/animals-dino.js',
  './assets/js/animals-farm.js',
  './assets/js/animals-facts-man.js',
  './assets/js/data-vocab.js',
  './assets/js/data-diet.js',
  './assets/js/artwork.js',
  './assets/js/audio.js',
  './assets/js/music.js',
  './assets/js/family-db.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 導航請求：Network-First（確保更新即時生效，離線仍秒開）
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const cp = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', cp)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // 程式碼與資料檔（HTML/JS/CSS/JSON/webmanifest）：Network-First，離線退回快取
  if (/\.(?:html|js|mjs|css|json|webmanifest)$/i.test(url.pathname)) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const cp = res.clone();
          caches.open(VERSION).then((c) => c.put(req, cp)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // 圖片與音檔（不可變媒體）：Cache-First（ignoreSearch 配合版本戳記）
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const cp = res.clone();
          caches.open(VERSION).then((c) => c.put(req, cp)).catch(() => {});
        }
        return res;
      });
    })
  );
});
