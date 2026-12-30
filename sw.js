// Service worker: aplikace funguje i offline (síť má přednost, záloha z mezipaměti).
const CACHE = 'atlet-v9';
const PHOTOS = 'atlet-img-1'; // fotky potravin se nemění, stačí je stáhnout jednou
const SHELL = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/logo-192.png', 'icons/logo-touch-180.png', 'icons/favicon-32.png',
  'js/app.js', 'js/store.js', 'js/calc.js', 'js/ui.js', 'js/sensors.js', 'js/services.js', 'js/workout.js',
  'js/map.js', 'js/foods.js', 'js/basic.js', 'js/basic-extra.js', 'js/photo-credits.js', 'js/norm.js', 'js/demo.js',
  'js/screens/overview.js', 'js/screens/train.js', 'js/screens/live.js', 'js/screens/food.js',
  'js/screens/recovery.js', 'js/screens/profile.js', 'js/screens/watch.js',
  'js/screens/targets.js', 'js/screens/diet.js', 'js/screens/history.js', 'js/goals.js', 'js/units.js', 'js/scanner.js', 'js/health.js', 'js/garmin.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && !k.startsWith('atlet-db-') && k !== PHOTOS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // databázi potravin (db/) si do mezipaměti ukládá js/foods.js sám
  if (url.origin === location.origin && url.pathname.includes('/db/')) return;
  if (url.origin === location.origin && url.pathname.includes('/img/food/')) {
    e.respondWith(caches.open(PHOTOS).then(async c => (await c.match(req)) || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; })));
    return;
  }
  // mapové dlaždice a databáze potravin necháváme jen na síti
  if (url.hostname.includes('tile.openstreetmap.org') || url.hostname.includes('openfoodfacts.org')) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok && (url.origin === location.origin || url.hostname.includes('unpkg.com') || url.hostname.includes('cdn.jsdelivr.net') || url.hostname.includes('fastly.jsdelivr.net') || url.hostname.includes('fonts.'))) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
