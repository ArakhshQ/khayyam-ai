/* Khayyam's worker: a weak or missing connection hurts less, and nothing private is ever kept.
   - /static files asked for with a version (?v=…), fonts and lesson voices: kept, served from the phone.
   - The ready lessons, the practice page and the "no connection" page: always the network first, the kept copy only when it fails.
   - Everything else (accounts, classes, chats, /api, uploads, anything that is not a plain GET) is not touched at all. */
'use strict';
var STATIC = 'khy-static', PAGES = 'khy-pages', VOICE = 'khy-voice', KEEP = { 'khy-static': 160, 'khy-pages': 40, 'khy-voice': 120 };

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(PAGES).then(function (c) { return c.add(new Request('/offline', { cache: 'reload' })); }).then(function () { return offlineFiles(); }).catch(function () {}).then(function () { return self.skipWaiting(); }));
});
// the styles and font of the "no connection" page, so it never opens bare
function offlineFiles() {
  return caches.match('/offline').then(function (r) { return r.text(); }).then(function (t) {
    var m = t.match(/\/static\/[\w./-]+\?v=\w+/g) || []; m.push('/static/fonts/vazirmatn-var.woff2', '/static/fonts/amiri-arabic-700-normal.woff2');
    return caches.open(STATIC).then(function (c) { return Promise.all(m.map(function (u) { return c.add(u).catch(function () {}); })); });
  });
}
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('khy-') === 0 && !KEEP[k]; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
function put(name, req, res) {
  return caches.open(name).then(function (c) {
    return c.put(req, res).then(function () { return c.keys(); }).then(function (ks) {
      var extra = ks.filter(function (k) { return new URL(k.url).pathname !== '/offline'; }); extra = extra.slice(0, Math.max(0, extra.length - KEEP[name]));
      return Promise.all(extra.map(function (k) { return c.delete(k); }));
    });
  }).catch(function () {});                                    // a full phone must never break the page
}
function keptFirst(e, name) {
  return caches.open(name).then(function (c) { return c.match(e.request); }).then(function (hit) {
    return hit || fetch(e.request).then(function (r) { if (r.status === 200 && r.type === 'basic') e.waitUntil(put(name, e.request, r.clone())); return r; });
  });
}
// a lesson opened for the first time, before this worker was running: keep its page and files now, so it opens later without a connection
self.addEventListener('message', function (e) {
  var d = e.data || {}; if (!d.keep || !/^\/lessons\/[a-z0-9-]+$/.test(d.keep)) return;
  e.waitUntil(fetch(d.keep).then(function (r) {
    if (r.status !== 200) return;
    var page = r.clone();
    return r.text().then(function (t) {
      var urls = (t.match(/"\/static\/[\w./-]+\?v=\w+"/g) || []).map(function (x) { return x.slice(1, -1); }).filter(function (u) { return !/\.(jpg|png)\?/.test(u); });
      return caches.open(STATIC).then(function (c) { return Promise.all(urls.map(function (u) { return c.match(u).then(function (h) { return h || c.add(u).catch(function () {}); }); })); });
    }).then(function () { return put(PAGES, self.location.origin + d.keep, page); });
  }).catch(function () {}));
});
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return;
  var u = new URL(r.url); if (u.origin !== self.location.origin) return;
  var p = u.pathname;
  if (p.indexOf('/static/') === 0) { if (u.searchParams.has('v') || p.indexOf('/static/fonts/') === 0 || p.indexOf('/static/vendor/') === 0) e.respondWith(keptFirst(e, STATIC)); return; }
  if (/^\/lessons\/[a-z0-9-]+\/voice\/\d+\.mp3$/.test(p)) { e.respondWith(keptFirst(e, VOICE)); return; }
  if (r.mode !== 'navigate') return;
  var open = p === '/practice' || p === '/lessons' || /^\/lessons\/[a-z0-9-]+$/.test(p), key = self.location.origin + p;
  e.respondWith(fetch(r).then(function (res) {
    if (open && res.status === 200 && res.type === 'basic') e.waitUntil(put(PAGES, key, res.clone()));
    return res;
  }).catch(function () {
    return (open ? caches.match(key, { cacheName: PAGES }) : Promise.resolve(null)).then(function (hit) { return hit || caches.match('/offline', { cacheName: PAGES }); }).then(function (x) { return x || Response.error(); });
  }));
});
