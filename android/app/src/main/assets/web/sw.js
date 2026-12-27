const CACHE = 'stv-v42';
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
  './sprites/snow_tile.webp',
  './sprites/sea_tile.webp',
  './sprites/animal_deer_sheet.webp',
  './sprites/animal_boar_sheet.webp',
  './sprites/pet_fox_sheet.webp',
  './sprites/pet_bear_sheet.webp',
  './sprites/shell_crab_sheet.webp',
  './sprites/shell_clam_sheet.webp',
  './sprites/sea_fish_sheet.webp',
  './sprites/pet_poodle_sheet.webp',
  './sprites/hero_combat_sheet.webp',
  './sprites/hero_sheet.webp',
  './sprites/hero_idle.webp',
  './sprites/hero_walk.webp',
  './sprites/hero_attack.webp',
  './sprites/pine.webp',
  './sprites/worldtree.webp',
  './sprites/bld_furnace.webp',
  './sprites/bld_market.webp',
  './sprites/bld_lumber.webp',
  './sprites/bld_kitchen.webp',
  './sprites/bld_housing.webp',
  './sprites/bld_mine.webp',
  './sprites/bld_powerplant.webp',
  './sprites/bld_weapon_factory.webp',
  './sprites/bld_barracks.webp',
  './sprites/bld_turret_sheet.webp',
  './sprites/crop_canola.webp',
  './sprites/crop_potato.webp',
  './sprites/crop_strawberry.webp',
  './sprites/crop_sweetpotato.webp',
  './sprites/wpn_wood_spear.webp',
  './sprites/wpn_steel_axe.webp',
  './sprites/wpn_fire_arrow.webp',
  './sprites/wpn_frost_spear.webp',
  './sprites/guard_sheet.webp',
  './sprites/militia_sheet.webp',
  './sprites/icon_sick.webp',
  './sprites/animal_deer.webp',
  './sprites/animal_boar.webp',
  './sprites/pet_fox.webp',
  './sprites/pet_bear.webp',
  './sprites/item_wood.webp',
  './sprites/item_meat.webp',
  './sprites/item_crop.webp',
  './sprites/item_fish.webp',
  './sprites/item_shell.webp',
  './sprites/item_gold.webp',
  './sprites/item_ore.webp',
  './sprites/item_essence.webp',
  './sprites/ore_node.webp',
  './sprites/rock_snow.webp',
  './sprites/stump.webp',
  './sprites/greenhouse.webp',
  './sprites/crop_sprout.webp',
  './sprites/crop_mid.webp',
  './sprites/crop_ripe.webp',
  './sprites/ice_fishing.webp',
  './sprites/shell_clam.webp',
  './sprites/shell_crab.webp',
  './sprites/worker_sheet.webp',
  './sprites/worker.webp',
  './sprites/snowman.webp',
  './sprites/lantern.webp',
  './sprites/ice_statue.webp',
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

  const isAsset = /\.(png|jpg|jpeg|webp|svg|webmanifest)$/i.test(url.pathname) || url.pathname.includes('/sprites/') || url.pathname.includes('/icons/');
  if (isAsset) {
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
