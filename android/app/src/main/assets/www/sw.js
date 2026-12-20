/* دفتر حساباتي — Service Worker (offline shell + daily reminder) */
var CACHE = 'daftar-v3';
var ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './fonts/IBMPlexSansArabic-Regular.ttf', './fonts/IBMPlexSansArabic-Medium.ttf', './fonts/IBMPlexSansArabic-SemiBold.ttf', './fonts/IBMPlexSansArabic-Bold.ttf'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (r) { return r || caches.match('./'); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});

/* open / focus the app when a notification is tapped */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ('focus' in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});

/* ---------- daily reminder (best effort background) ---------- */
function idbOpen() {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open('daftar-db', 1);
    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}
function idbGetState() {
  return idbOpen().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('kv', 'readonly');
      var r = tx.objectStore('kv').get('state');
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  });
}
function idbSetState(doc) {
  return idbOpen().then(function (db) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(doc, 'state');
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  });
}
function pad2(n) { return String(n).padStart(2, '0'); }
function todayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

function periodicReminder() {
  return idbGetState().then(function (doc) {
    if (!doc || !doc.settings || !doc.settings.reminderEnabled) return;
    var now = new Date();
    var hm = /^(\d{1,2}):(\d{2})$/.exec(String(doc.settings.reminderTime || ''));
    var h = hm ? Math.min(23, +hm[1]) : 20;
    var m = hm ? Math.min(59, +hm[2]) : 0;
    var due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
    var today = todayKey(now);
    if (now.getTime() < due.getTime() || doc.settings.lastReminderDate === today) return;
    doc.settings.lastReminderDate = today;
    return idbSetState(doc).then(function () {
      return self.registration.showNotification('دفتر حساباتي', {
        body: 'لا تنسَ تسجيل حركاتك المالية اليوم.',
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: 'daily-reminder',
        dir: 'rtl',
        lang: 'ar'
      });
    });
  }).catch(function () {});
}

self.addEventListener('periodicsync', function (e) {
  if (e.tag === 'daily-reminder') e.waitUntil(periodicReminder());
});
