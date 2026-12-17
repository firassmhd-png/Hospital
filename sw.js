/* يعمل في خلفية الهاتف حتى والتطبيق مغلق: يثبت التطبيق ويستقبل الإشعارات */
importScripts('config.js');

var CACHE = 'nurse-v6.2';
var SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/logo.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* الشبكة أولاً مع مهلة قصيرة: التحديثات تصل فوراً، وعند ضعف الإنترنت يفتح التطبيق من النسخة المحفوظة دون انتظار */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  var net = fetch(e.request).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return res;
  });
  var timeout = new Promise(function (resolve) {
    setTimeout(function () { caches.match(e.request, { ignoreSearch: true }).then(resolve); }, 2500);
  });
  e.respondWith(Promise.race([net, timeout]).then(function (r) {
    return r || net;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});

function deviceKey() {
  return new Promise(function (resolve) {
    var open = indexedDB.open('nurse-push', 1);
    open.onupgradeneeded = function () { open.result.createObjectStore('kv'); };
    open.onerror = function () { resolve(''); };
    open.onsuccess = function () {
      var get = open.result.transaction('kv').objectStore('kv').get('deviceKey');
      get.onsuccess = function () { resolve(get.result || ''); };
      get.onerror = function () { resolve(''); };
    };
  });
}

/* الإنذار (هاتف القسم): يبقى ظاهراً حتى يُلمس، ويهتز طويلاً، ويوقظ الشاشة.
   باقي الإشعارات: اهتزاز مميز من ثلاث نبضات ويُنبَّه بها حتى لو تكررت.
   نغمة الإشعار نفسها يحددها نظام أندرويد لكل تطبيق (دليل التركيب: «نغمة الإشعارات المميزة»). */
var VIBRATE = {
  alarm: [900, 300, 900, 300, 900, 300, 900, 300, 900, 300, 900],
  other: [300, 120, 300, 120, 600]
};
function show(title, body, tag, type) {
  var alarm = type === 'alarm';
  return self.registration.showNotification(title, {
    body: body, tag: alarm ? 'alarm' : tag, dir: 'rtl', lang: 'ar', requireInteraction: alarm, renotify: true, silent: false,
    icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: alarm ? VIBRATE.alarm : VIBRATE.other,
    data: { type: type || '' }
  });
}

self.addEventListener('push', function (e) {
  e.waitUntil(deviceKey().then(function (key) {
    return fetch(self.APP_CONFIG.apiUrl, { method: 'POST', body: JSON.stringify({ action: 'pushPull', payload: { deviceKey: key } }) })
      .then(function (r) { return r.json(); });
  }).then(function (res) {
    return res && res.ok ? res.data : [];
  }).catch(function () { return []; }).then(function (list) {
    // المتصفح يشترط إظهار إشعار مع كل إشارة
    var shown = list.length
      ? Promise.all(list.map(function (n) { return show(n.title, n.body, n.id, n.type); }))
      : show('مستشفى الطب الوقائي', 'لديك تحديث جديد، افتح التطبيق', 'generic');
    return shown.then(function () { return self.clients.matchAll({ type: 'window' }); })
      .then(function (all) { all.forEach(function (c) { c.postMessage('push'); }); });
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (all) {
    return all.length ? all[0].focus() : self.clients.openWindow('./');
  }));
});
