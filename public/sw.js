const CACHE = 'stv-v10';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/data.js',
  './js/world.js',
  './js/sprites.js',
  './js/audio.js',
  './js/icons.js',
  './js/api.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './sprites/hero_idle.png',
  './sprites/hero_walk.png',
  './sprites/hero_attack.png',
  './sprites/pine.png',
  './sprites/worldtree.png',
  './sprites/bld_furnace.png',
  './sprites/bld_market.png',
  './sprites/bld_lumber.png',
  './sprites/bld_kitchen.png',
  './sprites/bld_housing.png',
  './sprites/bld_mine.png',
  './sprites/animal_deer.png',
  './sprites/item_wood.png',
  './sprites/item_meat.png',
  './sprites/item_crop.png',
  './sprites/item_fish.png',
  './sprites/item_shell.png',
  './sprites/item_gold.png',
  './sprites/item_ore.png',
  './sprites/item_essence.png',
  './sprites/ore_node.png',
  './sprites/rock_snow.png',
  './sprites/stump.png',
  './sprites/greenhouse.png',
  './sprites/crop_sprout.png',
  './sprites/crop_mid.png',
  './sprites/crop_ripe.png',
  './sprites/ice_fishing.png',
  './sprites/shell_clam.png',
  './sprites/shell_crab.png',
  './sprites/worker.png',
  './sprites/snowman.png',
  './sprites/lantern.png',
  './sprites/ice_statue.png',
  './sprites/animal_boar.png',
  './sprites/pet_fox.png',
  './sprites/pet_bear.png',
  './audio/bgm.mp3',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  if (url.origin !== location.origin) return;

  const isAsset = /\.(png|jpg|jpeg|svg|webp|webmanifest)$/i.test(url.pathname) || url.pathname.includes('/sprites/') || url.pathname.includes('/icons/');
  if (isAsset) {
    // 이미지·아이콘: cache-first
    e.respondWith(
      caches.match(e.request).then((cached) => cached || fetch(e.request).then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      }))
    );
  } else {
    // HTML·JS·CSS: network-first (실패 시 캐시)
    e.respondWith(
      fetch(e.request).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      }).catch(() => caches.match(e.request))
    );
  }
});
