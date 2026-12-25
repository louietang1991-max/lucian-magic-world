/* =============================================================================
 *  sw.js — Service Worker（v2.0）：完全離線 PWA 快取（零外部依賴）
 *  策略：
 *   - 導航請求：network-first，失敗時用快取 index.html
 *   - JS / CSS / webmanifest：network-first（改版即時見到），失敗時 ignoreSearch 讀快取
 *   - 語音 mp3：cache-first（immutable，唔會變）
 *   - 其他靜態圖示/背景圖：cache-first + 背景更新（ignoreSearch 保險）
 * ============================================================================= */
const VERSION = 'lucian-magic-v3.0.0-r39i4lk';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/theme.css',
  './assets/css/layout.css',
  './assets/css/games.css',
  './assets/css/feed.css',
  './assets/css/report.css',
  './assets/css/island.css',
  './assets/css/v2-extras.css',
  './assets/css/v3-visuals.css',
  './assets/js/debug-trap.js',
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
  './assets/js/data-vocab.js',
  './assets/js/data-diet.js',
  './assets/js/zhs-map.js',
  './assets/js/ai-index.js',
  './assets/js/core.js',
  './assets/js/artwork.js',
  './assets/js/audio-manifest.js',
  './assets/js/audio.js',
  './assets/js/rhythm.js',
  './assets/js/family-db.js',
  './assets/js/sleep-timer.js',
  './assets/js/kitchen-modal.js',
  './assets/js/screen-home.js',
  './assets/js/screen-settings.js',
  './assets/js/screen-learn.js',
  './assets/js/screen-minigames.js',
  './assets/js/screen-train.js',
  './assets/js/screen-explore.js',
  './assets/js/screen-feed.js',
  './assets/js/screen-island.js',
  './assets/js/screen-album.js',
  './assets/js/screen-family.js',
  './assets/js/app.js',
  './assets/js/i18n.js',
  './assets/js/music.js',
  './assets/js/screen-report.js',
  './assets/js/screen-boot.js',
  './assets/img/logo.svg',
  './assets/img/icon.svg',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/icon-180.png',
  './assets/audio/manifest.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then(async (c) => {
      await Promise.allSettled(
        CORE.map((url) =>
          fetch(url, { cache: 'reload' }).then((res) => {
            if (res.ok) return c.put(url, res);
            console.warn('[sw] precache miss', url, res.status);
          }).catch((err) => {
            console.warn('[sw] precache err', url, err);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'clear') {
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
  }
  if (d.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isAudio(url) { return /\/assets\/audio\/.*\.mp3$/.test(url.pathname); }
function isStatic(url) { return /\.(css|js|mjs|png|svg|jpg|jpeg|webp|webmanifest|json)$/.test(url.pathname); }

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // 語音：cache-first
  if (isAudio(url)) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => new Response('', { status: 404 })))
    );
    return;
  }

  // 導航：network-first（斷網時用快取 index.html）
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html', { ignoreSearch: true }).then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // JS / CSS / webmanifest：network-first，斷網時忽略 ?v= 讀快取
  if (/\.(js|css)$/.test(url.pathname) || url.pathname.endsWith('webmanifest') || url.pathname.endsWith('manifest.json')) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          const baseUrl = url.origin + url.pathname;
          caches.open(VERSION).then((c) => {
            c.put(req, copy.clone()).catch(() => {});
            c.put(baseUrl, copy).catch(() => {});
          }).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // 圖：cache-first 但會背景更新
  if (isStatic(url)) {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => {
        const fetchPromise = fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => hit);
        return hit || fetchPromise;
      })
    );
  }
});
