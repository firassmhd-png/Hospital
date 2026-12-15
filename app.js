(function () {
'use strict';

/* ========== أيقونات ========== */
var PATHS = {
  home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', cal:'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  inbox:'M4 4h16v16H4zM4 14h5l1 3h4l1-3h5', check:'M5 12l5 5L20 7', users:'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M16 4a4 4 0 010 7M18 14a7 7 0 014 7',
  user:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0', bell:'M6 9a6 6 0 1112 0c0 7 3 7 3 8H3c0-1 3-1 3-8M10 21h4',
  clip:'M8 4h8v3H8zM8 5H5v16h14V5h-3M9 14l2 2 4-4', plus:'M12 5v14M5 12h14', back:'M9 5l7 7-7 7', refresh:'M20 11a8 8 0 10-2 6M20 4v7h-7',
  send:'M21 3L3 10l7 3 3 7zM10 13l5-5', alarm:'M12 8v5l3 2M12 21a8 8 0 100-16 8 8 0 000 16zM4 5l3-2M20 5l-3-2', phone:'M7 2h10v20H7zM11 18h2', cog:'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-1-1-3h-4L9 7 7 8 5 7l-2 4 2 1v0l-2 1 2 4 2-1 2 1 1 3h4l1-3 2-1 2 1 2-4-2-1z'
};
function icon(n) { return '<svg viewBox="0 0 24 24"><path d="' + PATHS[n] + '"/></svg>'; }

/* ========== حالة وأدوات ========== */
var S = { me: null, tab: 'home', token: '', ctx: {}, seq: 0 };
var CFG = window.APP_CONFIG || {};
var SHIFT_SHORT = { D: 'نهاري', N: 'ليلي', F: '24' };
var SHIFT_KEYS = ['D', 'N', 'F'];
var $ = function (q, r) { return (r || document).querySelector(q); };
var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var WD = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var WEEK = [6,0,1,2,3,4,5]; // الأسبوع يبدأ السبت

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function mName(m) { var p = m.split('-'); return MONTHS[p[1] - 1] + ' ' + p[0]; }
function dim(m) { var p = m.split('-'); return new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(); }
function wd(m, d) { var p = m.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, d)).getUTCDay(); }
function shift(m, n) { var p = m.split('-'), d = new Date(Date.UTC(+p[0], p[1] - 1 + n, 1)); return d.toISOString().slice(0, 7); }
function pad(n) { return ('0' + n).slice(-2); }

var store = {
  get: function () { try { return localStorage.getItem('nurse_token') || ''; } catch (e) { return ''; } },
  set: function (t) { try { t ? localStorage.setItem('nurse_token', t) : localStorage.removeItem('nurse_token'); } catch (e) {} }
};

var busy = 0;
function loading(d) { busy += d; $('#bar').classList.toggle('on', busy > 0); }

function call(action, payload) {
  loading(1);
  return new Promise(function (resolve, reject) {
    var done = function (res) {
      loading(-1);
      if (res && res.ok) return resolve(res.data);
      var err = res || { error: 'لا يوجد رد من الخادم' };
      if (err.code === 'AUTH') { store.set(''); S.token = ''; S.me = null; closeSheet(); showLogin(); }
      toast(err.error, 'bad');
      reject(err);
    };
    var lost = function () { done({ ok: false, error: 'تعذر الاتصال، تحقق من الإنترنت' }); };
    // بدون ترويسات مخصصة حتى يبقى الطلب «بسيطاً» ولا يرفضه Apps Script
    fetch(CFG.apiUrl, { method: 'POST', body: JSON.stringify({ action: action, payload: payload || {}, token: S.token }) })
      .then(function (r) { return r.json(); }).then(done, lost);
  });
}

/** يقفل الزر أثناء التنفيذ */
function run(btn, promiseFn) {
  if (btn) btn.classList.add('loading');
  return promiseFn().catch(function (e) { if (e && e.stack) console.error(e); })
    .then(function () { if (btn) btn.classList.remove('loading'); });
}

function toast(msg, type) {
  var t = document.createElement('div');
  t.className = 'toast ' + (type || '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(function () { t.style.opacity = 0; setTimeout(function () { t.remove(); }, 300); }, 3200);
}

/* ========== النوافذ السفلية ========== */
function openSheet(html, bind, locked) {
  var root = $('#sheet-root');
  root.innerHTML = '<div class="veil"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div></div>';
  var veil = root.firstChild;
  if (!locked) veil.addEventListener('click', function (e) { if (e.target === veil) closeSheet(); });
  if (bind) bind(veil);
}
function closeSheet() {
  var v = $('#sheet-root .veil');
  if (!v) return;
  v.classList.add('out');
  setTimeout(function () { v.remove(); }, 180);
}
function confirmSheet(title, text, okLabel, onOk, danger) {
  openSheet('<h2>' + esc(title) + '</h2><p class="mute">' + esc(text) + '</p><div class="actions">' +
    '<button class="btn soft" data-x>تراجع</button><button class="btn ' + (danger ? 'danger' : '') + '" data-ok>' + esc(okLabel) + '</button></div>',
    function (el) {
      $('[data-x]', el).onclick = closeSheet;
      $('[data-ok]', el).onclick = function () { run(this, function () { return onOk().then(closeSheet); }); };
    });
}
function reasonSheet(title, label, required, onSend) {
  openSheet('<h2>' + esc(title) + '</h2><form><label class="f">' + esc(label) +
    '<textarea name="r" rows="3" maxlength="300"' + (required ? ' required minlength="3"' : '') + '></textarea></label>' +
    '<button class="btn block">إرسال</button></form>', function (el) {
    $('form', el).onsubmit = function (e) {
      e.preventDefault();
      var v = this.r.value.trim();
      run($('button', this), function () { return onSend(v); });
    };
  });
}

function waLink(phone, text) {
  var n = String(phone).replace(/\D/g, '');
  if (n.indexOf('00') === 0) n = n.slice(2);
  else if (n.charAt(0) === '0') n = S.me.countryCode + n.slice(1);
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(text);
}

function credsSheet(res) {
  var u = res.user;
  var text = 'بيانات الدخول إلى نظام جداول التمريض\nاسم الدخول: ' + u.login + '\nكلمة المرور المؤقتة: ' + res.password;
  openSheet('<h2>تم صرف كلمة المرور</h2><p class="mute">' + esc(u.name) + ' — تظهر مرة واحدة فقط، أرسلها الآن.</p>' +
    '<label class="f">اسم الدخول</label><div class="creds">' + esc(u.login) + '</div>' +
    '<label class="f">كلمة المرور المؤقتة</label><div class="creds">' + esc(res.password) + '</div>' +
    '<a class="btn green block" target="_blank" rel="noopener" href="' + esc(waLink(u.login, text)) + '">' + icon('send') + 'إرسال عبر واتساب</a>' +
    '<div class="actions"><button class="btn soft" data-x>تم</button></div>',
    function (el) { $('[data-x]', el).onclick = function () { closeSheet(); render(); }; }, true);
}

/* ========== تثبيت التطبيق وإشعارات الهاتف ========== */
var installEvent = null;
var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installed() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvent = e; });
window.addEventListener('appinstalled', function () {
  installEvent = null; toast('تم تثبيت التطبيق', 'ok');
  document.querySelectorAll('[data-install]').forEach(function (b) { b.remove(); });
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(function (e) { console.error(e); });
  navigator.serviceWorker.addEventListener('message', function (e) { if (e.data === 'push') { refreshBadges(); if (K.el && K.ctx) pollKiosk(); } });
}

function install() {
  if (installEvent) {
    var ev = installEvent; installEvent = null;
    ev.prompt();
    return;
  }
  openSheet('<h2>تثبيت التطبيق على الهاتف</h2>' + (isIOS
    ? '<p class="note">١. افتح الرابط في متصفح Safari.</p><p class="note">٢. اضغط زر المشاركة (المربع والسهم).</p><p class="note">٣. اختر «إضافة إلى الشاشة الرئيسية».</p><p class="mute" style="margin-top:10px">في iPhone لا تعمل الإشعارات إلا بعد التثبيت.</p>'
    : '<p class="note">١. افتح الرابط في متصفح Chrome.</p><p class="note">٢. اضغط قائمة المتصفح (⋮).</p><p class="note">٣. اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</p>'));
}
function installButton(cls) {
  return installed() ? '' : '<button type="button" class="btn ' + cls + ' block" data-install style="margin-bottom:10px">' + icon('phone') + 'تثبيت التطبيق على الهاتف</button>';
}

var pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
var prefs = {
  get: function () { try { return localStorage.getItem('push_off') === '1'; } catch (e) { return false; } },
  set: function (off) { try { off ? localStorage.setItem('push_off', '1') : localStorage.removeItem('push_off'); } catch (e) {} }
};
function pushOn() { return pushSupported && Notification.permission === 'granted' && !prefs.get(); }

/** مفتاح خاص بهذا الهاتف يقرأه sw.js ليجلب الإشعارات والحساب مغلق */
function deviceKey() {
  return new Promise(function (resolve, reject) {
    var open = indexedDB.open('nurse-push', 1);
    open.onupgradeneeded = function () { open.result.createObjectStore('kv'); };
    open.onerror = function () { reject(open.error); };
    open.onsuccess = function () {
      var store_ = open.result.transaction('kv', 'readwrite').objectStore('kv'), get = store_.get('deviceKey');
      get.onerror = function () { reject(get.error); };
      get.onsuccess = function () {
        if (get.result) return resolve(get.result);
        var key = [].map.call(crypto.getRandomValues(new Uint8Array(32)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        store_.put(key, 'deviceKey');
        resolve(key);
      };
    };
  });
}
function keyBytes(b64) {
  var raw = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
}
function syncPush() {
  var appKey = keyBytes(S.me.pushKey);
  return navigator.serviceWorker.ready.then(function (reg) {
    return reg.pushManager.getSubscription().then(function (sub) {
      var same = sub && sub.options.applicationServerKey &&
        String(new Uint8Array(sub.options.applicationServerKey)) === String(appKey);
      if (same) return sub;
      return (sub ? sub.unsubscribe() : Promise.resolve()).then(function () {
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
      });
    });
  }).then(function (sub) {
    return deviceKey().then(function (key) { return call('pushSubscribe', { endpoint: sub.endpoint, deviceKey: key }); });
  });
}
function enablePush() {
  if (!pushSupported) {
    if (isIOS && !installed()) return Promise.resolve(install());
    return Promise.resolve(toast('هذا المتصفح لا يدعم الإشعارات', 'bad'));
  }
  if (!S.me.pushKey) return Promise.resolve(toast('شغّل setup في Apps Script لتفعيل الإشعارات', 'bad'));
  return Notification.requestPermission().then(function (p) {
    if (p !== 'granted') return toast('لم تسمح بالإشعارات. فعّلها من إعدادات المتصفح', 'bad');
    prefs.set(false);
    return syncPush().then(function () { toast('تم تفعيل إشعارات الهاتف', 'ok'); render(true); });
  });
}
function disablePush() {
  prefs.set(true);
  return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
    if (sub) return call('pushUnsubscribe', { endpoint: sub.endpoint });
  }).then(function () { toast('أوقفت إشعارات هذا الهاتف', 'ok'); render(true); });
}
/** يتحقق من سلامة سلسلة الإشعارات كاملة ويعرض السبب الحقيقي عند الفشل */
function testPush() {
  return syncPush().then(function () { return call('pushTest'); }).then(function (r) {
    var bad = r.results.filter(function (x) { return x.code < 200 || x.code >= 300; })[0];
    if (!bad) return toast('أُرسل الإشعار بنجاح. يجب أن يظهر خلال ثوانٍ، جرّب أيضاً بعد إغلاق التطبيق', 'ok');
    var why = bad.code === 403 ? 'رفضت الخدمة مفتاح الإرسال (تحقق من PUSH_CONTACT ثم أعد تفعيل الإشعارات)' : bad.code === 0 ? bad.text : 'رمز الخطأ ' + bad.code + ' ' + bad.text;
    toast(why, 'bad');
  }).catch(function (e) { console.error(e); });
}
function setupCards() {
  var html = '';
  if (!pushOn() && !prefs.get()) html += '<div class="card"><b>إشعارات الهاتف غير مفعلة</b><p class="mute">تصلك الجداول والرسائل حتى والتطبيق مغلق.</p>' +
    '<div class="actions"><button class="btn" data-push>' + icon('bell') + 'تفعيل الإشعارات</button></div></div>';
  return html + installButton('soft');
}
function bindSetup(v) {
  var p = $('[data-push]', v);
  if (p) p.onclick = function () { run(p, enablePush); };
  var i = $('[data-install]', v);
  if (i) i.onclick = install;
}

/* ========== الدخول ========== */
function showLogin() {
  clearInterval(S.poll);
  $('#app').innerHTML = '<div class="login"><div class="head"><div class="logo3d"><img src="icons/logo.png" alt="" width="120" height="120"></div><h1>مستشفى الطب الوقائي - طرابلس</h1><p>جداول التمريض · الإدارة · المشرفون · التمريض</p></div>' +
    '<form><label class="f">رقم الهاتف أو اسم المستخدم<input name="login" autocomplete="username" required></label>' +
    '<label class="f">كلمة المرور<input name="password" type="password" autocomplete="current-password" required></label>' +
    '<button class="btn block" style="margin-bottom:10px">تسجيل الدخول</button>' + installButton('soft') + '</form></div>';
  var form = $('form');
  bindSetup(form);
  form.onsubmit = function (e) {
    e.preventDefault();
    var btn = $('button', form);
    run(btn, function () {
      return call('login', { login: form.login.value, password: form.password.value }).then(function (r) {
        S.token = r.token; store.set(r.token); enter(r.me);
      });
    });
  };
}

function passwordSheet(forced) {
  openSheet('<h2>' + (forced ? 'اختر كلمة مرور خاصة بك' : 'تغيير كلمة المرور') + '</h2><form>' +
    '<label class="f">' + (forced ? 'كلمة المرور المؤقتة' : 'كلمة المرور الحالية') + '<input type="password" name="o" required></label>' +
    '<label class="f">كلمة المرور الجديدة (6 خانات على الأقل)<input type="password" name="n" minlength="6" required></label>' +
    '<label class="f">تأكيد الجديدة<input type="password" name="c" required></label>' +
    '<button class="btn block">حفظ</button></form>', function (el) {
    $('form', el).onsubmit = function (e) {
      e.preventDefault();
      var f = this;
      if (f.n.value !== f.c.value) return toast('التأكيد غير مطابق', 'bad');
      run($('button', f), function () {
        return call('changePassword', { oldPassword: f.o.value, newPassword: f.n.value }).then(function (me) {
          S.me = me; closeSheet(); toast('تم تغيير كلمة المرور', 'ok'); if (forced) enter(me);
        });
      });
    };
  }, forced);
}

/* ========== الهيكل والتنقل ========== */
var TABS = {
  nurse:      [['home','الرئيسية','home'], ['mine','جدولي','cal'], ['alerts','الإشعارات','bell'], ['account','حسابي','user']],
  supervisor: [['home','الرئيسية','home'], ['requests','الطلبات','inbox'], ['attend','الحضور','clip'], ['team','فريقي','users'], ['account','حسابي','user']],
  admin:      [['home','الرئيسية','home'], ['requests','الاعتمادات','check'], ['roster','الجداول','cal'], ['sups','المشرفون','users'], ['account','المزيد','cog']]
};
var ROLE = { admin: 'الإدارة العامة', supervisor: 'مشرف', nurse: 'تمريض' };

function enter(me) {
  S.me = me; S.tab = 'home';
  S.ctx = { month: me.window.targetMonth, date: me.window.today, filter: 'wait', seg: 'list', attendSeg: 'day',
    rosterSeg: 'cal', capShift: 'D', reportMonth: me.window.currentMonth };
  shell();
  if (me.user.mustChange) { $('#view').innerHTML = ''; return passwordSheet(true); }
  render();
  clearInterval(S.poll);
  S.poll = setInterval(refreshBadges, 90000);
  if (pushOn() && me.pushKey) syncPush().catch(function (e) { console.error(e); });
  if (me.user.role === 'supervisor' && kioskFlag()) openKiosk();
}

function shell() {
  var u = S.me.user;
  $('#app').innerHTML = '<header class="top"><img class="brand" src="icons/logo.png" alt="" width="44" height="44">' +
    '<div class="who"><small class="hosp">مستشفى الطب الوقائي - طرابلس</small><b>' + esc(u.name) + '</b><small>' + esc(ROLE[u.role]) + (u.label ? ' · ' + esc(u.label) : '') + '</small></div>' +
    '<button class="icon-btn" id="reload" aria-label="تحديث">' + icon('refresh') + '</button>' +
    '<button class="icon-btn" id="bell" aria-label="الإشعارات">' + icon('bell') + '</button></header>' +
    '<main id="view"></main><nav>' + TABS[u.role].map(function (t) {
      return '<button data-tab="' + t[0] + '"><span class="pill">' + icon(t[2]) + '</span>' + t[1] + '</button>';
    }).join('') + '</nav>';
  document.querySelectorAll('nav button').forEach(function (b) { b.onclick = function () { go(b.dataset.tab); }; });
  $('#bell').onclick = function () { go('alerts'); };
  $('#reload').onclick = function () { refreshBadges(); render(); };
  paintNav();
}

function go(tab) { S.tab = tab; paintNav(); render(); }

function paintNav() {
  document.querySelectorAll('nav button').forEach(function (b) {
    b.classList.toggle('on', b.dataset.tab === S.tab);
    if (b.dataset.tab === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  var old = document.querySelectorAll('.top .badge, nav .badge');
  old.forEach(function (x) { x.remove(); });
  if (S.me.unread) {
    var html = '<span class="badge">' + S.me.unread + '</span>';
    $('#bell').insertAdjacentHTML('beforeend', html);
    var nb = $('nav [data-tab="alerts"]');
    if (nb) nb.insertAdjacentHTML('beforeend', html);
  }
}

function refreshBadges() {
  if (!S.token || !S.me) return;
  call('me').then(function (me) {
    var more = me.unread > S.me.unread;
    S.me = me; paintNav();
    if (more) toast('لديك إشعار جديد', 'ok');
  }, function () {});
}

/** still = إعادة رسم بدون حركة */
function render(still) {
  var view = $('#view');
  if (!view) return;
  var seq = ++S.seq;
  view.classList.toggle('still', !!still);
  if (!still) { view.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; view.scrollTop = 0; }
  var key = S.tab === 'alerts' || S.tab === 'account' ? S.tab : S.me.user.role + '.' + S.tab;
  VIEWS[key](function (html, bind) {
    if (seq !== S.seq || !$('#view')) return;
    view.innerHTML = html;
    if (bind) bind(view);
  });
}

function on(root, attr, fn) {
  root.querySelectorAll('[data-' + attr + ']').forEach(function (el) {
    el.onclick = function () { fn(el.getAttribute('data-' + attr), el); };
  });
}
function empty(text, ic) { return '<div class="empty">' + icon(ic || 'inbox') + '<p>' + esc(text) + '</p></div>'; }
function seg(items, current) {
  return '<div class="seg">' + items.map(function (i) {
    return '<button data-seg="' + i[0] + '" class="' + (i[0] === current ? 'on' : '') + '">' + i[1] + '</button>';
  }).join('') + '</div>';
}
function monthSwitch() {
  var t = S.me.window.targetMonth;
  return seg([[S.me.window.currentMonth, 'الحالي: ' + mName(S.me.window.currentMonth)], [t, 'القادم: ' + mName(t)]], S.ctx.month);
}
function chip(s) {
  var c = { PENDING_SUP:'warn', PENDING_ADMIN:'', APPROVED:'ok', PUBLISHED:'ok', SUP_REJECTED:'bad', ADMIN_REJECTED:'bad', RETURNED:'bad' }[s.status];
  return '<span class="chip ' + c + '">' + esc(s.status === 'PUBLISHED' ? 'معتمد' : s.statusLabel.split(' - ')[0]) + '</span>';
}
function steps(s) {
  var at = { PENDING_SUP:1, SUP_REJECTED:1, PENDING_ADMIN:2, ADMIN_REJECTED:2, RETURNED:2, APPROVED:3, PUBLISHED:4 }[s.status];
  var bad = /REJECTED|RETURNED/.test(s.status);
  return '<div class="steps">' + ['الإرسال','المشرف','الإدارة','الإشعار'].map(function (l, i) {
    var c = i < at ? 'done' : i === at ? (bad ? 'err' : 'now') : '';
    return '<div class="' + c + '"><i>' + (c === 'done' ? '✓' : c === 'err' ? '✕' : i + 1) + '</i>' + l + '</div>';
  }).join('') + '</div>';
}
function dayTags(s) {
  return '<div class="days">' + s.days.map(function (d) {
    var k = s.shifts[d];
    return '<span class="sh-' + k + '">' + WD[wd(s.month, d)] + ' <b>' + d + '</b> · ' + SHIFT_SHORT[k] + '</span>';
  }).join('') + '</div>';
}
function shiftChip(k) { return '<span class="chip sh-' + k + '">' + esc(S.me.shifts[k] || k) + '</span>'; }

/* ========== شاشات مشتركة ========== */
var VIEWS = {};

VIEWS.alerts = function (paint) {
  call('notifications').then(function (list) {
    paint('<div class="title-row"><h2>الإشعارات</h2></div>' + (list.length ? list.map(function (n) {
      var c = n.type === 'reject' ? 'bad' : n.type === 'approve' ? 'ok' : n.type === 'message' ? 'warn' : '';
      return '<div class="card"><div class="between"><b>' + esc(n.title) + '</b>' + (n.read ? '' : '<span class="chip ' + c + '">جديد</span>') +
        '</div><p class="note ' + c + '">' + esc(n.body) + '</p><p class="mute"><span class="ltr">' + esc(n.at.slice(0, 16)) + '</span></p></div>';
    }).join('') : empty('لا توجد إشعارات بعد', 'bell')));
    if (S.me.unread) call('markRead').then(function () { S.me.unread = 0; paintNav(); });
  });
};

VIEWS.account = function (paint) {
  if (S.me.user.role !== 'nurse') return accountView(paint, '');
  call('myPin').then(function (r) { accountView(paint, r.pin); });
};

function accountView(paint, pin) {
  var u = S.me.user, admin = u.role === 'admin', w = S.me.window;
  var html = '<div class="card row"><div class="avatar">' + esc(u.name.charAt(0)) + '</div><div class="grow"><b>' + esc(u.name) +
    '</b><p class="mute">' + esc(u.title) + ' · <span class="ltr">' + esc(u.login) + '</span></p>' +
    (S.me.supervisorName ? '<p class="mute">المشرف: ' + esc(S.me.supervisorName) + '</p>' : '') + '</div></div>';
  if (pin) html += '<div class="card"><b>رمز إثبات الحضور (PIN)</b><p class="mute">يُطلب منك عند الإثبات المفاجئ للحضور على هاتف القسم. لا تعطه لأحد.</p><div class="creds ltr" style="letter-spacing:.4em">' + esc(pin) + '</div></div>';
  html += '<div class="card between"><div><b>إشعارات هذا الهاتف</b><p class="mute">' + (pushOn() ? 'مفعلة، وتصل حتى بعد تسجيل الخروج' : 'غير مفعلة') +
    '</p></div><button class="switch ' + (pushOn() ? 'on' : '') + '" id="pushSw" aria-label="إشعارات الهاتف"></button></div>' +
    (pushOn() ? '<button class="btn soft block" id="pushTest" style="margin-bottom:10px">' + icon('bell') + 'إرسال إشعار تجريبي لهذا الهاتف</button>' : '') + installButton('soft');
  if (admin) {
    html += '<div class="card"><h2>فترة تسجيل التمريض</h2><label class="f" style="margin-top:12px">تفتح قبل نهاية الشهر بعدد أيام' +
      '<input id="wdays" type="number" min="1" max="28" value="' + w.windowDays + '"></label>' +
      '<div class="between"><div><b>فتح استثنائي الآن</b><p class="mute">يبقى حتى نهاية الشهر الحالي</p></div><button class="switch ' + (w.forced ? 'on' : '') + '" id="force" aria-label="فتح استثنائي"></button></div>' +
      '<div class="actions"><button class="btn" id="saveSet">حفظ الإعدادات</button></div></div>' +
      '<button class="btn soft block" data-go="absences" style="margin-bottom:10px">' + icon('clip') + 'تقرير الغياب</button>' +
      '<button class="btn soft block" data-go="audit" style="margin-bottom:10px">' + icon('inbox') + 'سجل العمليات</button>';
  }
  html += '<button class="btn soft block" id="pw" style="margin-bottom:10px">تغيير كلمة المرور</button>' +
    '<button class="btn danger block" id="out">تسجيل الخروج</button>';
  paint(html, function (v) {
    $('#pw', v).onclick = function () { passwordSheet(false); };
    $('#pushSw', v).onclick = function () { pushOn() ? disablePush() : enablePush(); };
    var pt = $('#pushTest', v);
    if (pt) pt.onclick = function () { run(pt, testPush); };
    bindSetup(v);
    $('#out', v).onclick = function () {
      confirmSheet('تسجيل الخروج', 'هل تريد الخروج من حسابك؟', 'خروج', function () {
        return call('logout').then(function () { S.token = ''; S.me = null; store.set(''); showLogin(); });
      }, true);
    };
    if (!admin) return;
    $('#force', v).onclick = function () { this.classList.toggle('on'); };
    $('#saveSet', v).onclick = function () {
      var b = this;
      run(b, function () {
        return call('saveSettings', { windowDays: Number($('#wdays', v).value), forceOpen: $('#force', v).classList.contains('on') })
          .then(function (win) { S.me.window = win; toast('تم حفظ الإعدادات', 'ok'); });
      });
    };
    on(v, 'go', function (where) { where === 'audit' ? auditSheet() : absenceSheet(); });
  });
}

function auditSheet() {
  call('auditLog').then(function (list) {
    openSheet('<h2>سجل العمليات</h2>' + list.map(function (a) {
      return '<div class="note"><b>' + esc(a.action) + '</b> — ' + esc(a.name) + '<br>' + esc(a.details) +
        '<div class="mute ltr">' + esc(a.at) + '</div></div>';
    }).join(''));
  });
}
function absenceSheet() {
  var m = S.me.window.currentMonth;
  call('absences', { month: m }).then(function (list) {
    openSheet('<h2>غياب ' + mName(m) + ' (' + list.length + ')</h2>' + (list.length ? list.map(function (a) {
      return '<div class="note bad"><b>' + esc(a.name) + '</b> · <span class="ltr">' + esc(a.date) + '</span><br>' +
        esc(a.specialty) + ' — المشرف: ' + esc(a.supervisorName) + (a.note ? '<br>' + esc(a.note) : '') + '</div>';
    }).join('') : empty('لا يوجد غياب مسجل', 'check')));
  });
}

/* ========== الممرض ========== */
VIEWS['nurse.home'] = function (paint) {
  var w = S.me.window;
  Promise.all([call('schedules', {}), call('monthReport', { month: w.currentMonth })]).then(function (r) {
    var all = r[0], rep = r[1];
    var next = all.filter(function (s) { return s.month === w.targetMonth; })[0];
    var fix = all.filter(function (s) { return s.status === 'RETURNED' || s.status === 'SUP_REJECTED'; })[0];
    var cur = all.filter(function (s) { return s.month === w.currentMonth && (s.status === 'PUBLISHED'); })[0];
    var first = S.me.firstTime, curAny = all.filter(function (s) { return s.month === w.currentMonth; })[0];
    var html = '';
    if (first && !curAny) html += '<div class="card"><b>تسجيلك الأول</b><p class="mute">يمكنك تسجيل أيام عملك لبقية ' + mName(w.currentMonth) +
      ' والشهر القادم دون انتظار، حتى نهاية هذا الشهر.</p><div class="actions"><button class="btn" data-month="' + w.currentMonth + '">سجّل أيام هذا الشهر</button></div></div>';
    var open = w.open || first;
    html += '<div class="card hero"><p>' + (open ? 'التسجيل مفتوح لشهر' : 'التسجيل لشهر') + '</p><div class="big">' + mName(w.targetMonth) + '</div><p>' +
      (open ? 'متبقي ' + (w.daysLeft + 1) + ' يوم (شاملاً اليوم)' : 'يفتح بعد ' + w.daysUntilOpen + ' يوم، بتاريخ ' + w.opensDay + ' من هذا الشهر') + '</p>' +
      '<button class="btn" data-month="' + w.targetMonth + '">' + icon('cal') + (next ? 'عرض جدولي' : open ? 'سجّل أيام عملي' : 'استعراض التقويم') + '</button></div>';
    if (fix) html += '<div class="card"><div class="between"><b>يحتاج تعديلاً: ' + mName(fix.month) + '</b>' + chip(fix) + '</div><p class="note bad">' +
      esc(fix.rejectedBy) + ': ' + esc(fix.rejectReason) + '</p><div class="actions"><button class="btn" data-month="' + fix.month + '">تعديل الأيام</button></div></div>';
    if (next && next !== fix) html += '<div class="card"><div class="between"><b>طلب ' + mName(next.month) + '</b>' + chip(next) + '</div>' + steps(next) + '</div>';
    if (cur) {
      var t = Number(w.today.slice(8));
      var up = cur.days.filter(function (d) { return d >= t; });
      html += '<div class="stats"><div class="stat"><b>' + cur.days.length + '</b><span>أيام هذا الشهر</span></div><div class="stat"><b>' + up.length +
        '</b><span>المتبقية</span></div><div class="stat"><b>' + (up[0] || '—') + '</b><span>دوامك القادم</span></div></div>' +
        '<div class="card"><b>دوامي في ' + mName(cur.month) + '</b>' + dayTags(cur) + '</div>';
    }
    var extra = [];
    rep.forEach(function (x) { x.items.forEach(function (i) { if (i.kind === 'extra') extra.push(i); }); });
    if (extra.length) html += '<div class="card"><b>عمل خارج جدولي هذا الشهر (' + extra.length + ')</b>' + itemTags(extra) + '</div>';
    paint(setupCards() + html, function (v) { bindSetup(v); on(v, 'month', function (m) { S.ctx.month = m; go('mine'); }); });
  });
};

VIEWS['nurse.mine'] = function (paint) {
  var month = S.ctx.month;
  call('monthData', { month: month }).then(function (d) {
    var s = d.schedule, sel = {}, saved = {}, note = s ? s.nurseNote : '', brush = '';
    if (s) s.days.forEach(function (x) { sel[x] = saved[x] = s.shifts[x]; });
    var today = S.me.window.today;

    function left(day, k) { return d.capacity[k][wd(month, day)] - (d.used[day + ':' + k] || 0); }
    function draw(v) {
      var count = Object.keys(sel).length, per = { D: 0, N: 0, F: 0 };
      var cells = WEEK.map(function (i) { return '<div class="h">' + WD[i].replace('ال', '') + '</div>'; }).join('');
      for (var b = 0; b < WEEK.indexOf(wd(month, 1)); b++) cells += '<span></span>';
      for (var day = 1; day <= dim(month); day++) {
        var k = sel[day], past = day < d.minDay, label = '', cls = '';
        if (k) { per[k]++; cls = 'sel sh-' + k; label = SHIFT_SHORT[k]; }
        else if (d.editable && brush && !past) {
          if (left(day, brush) <= 0) { cls = 'full'; label = 'مكتمل'; } else label = 'متاح ' + left(day, brush);
        }
        cells += '<button data-day="' + day + '" class="' + cls + (month + '-' + pad(day) === today ? ' today' : '') + '"' +
          (d.editable && !past ? '' : ' disabled') + (past ? ' style="opacity:.45"' : '') + '>' + day + '<small>' + label + '</small></button>';
      }
      $('#cal', v).innerHTML = cells;
      var c = $('#count', v); if (c) c.textContent = count;
      $('#sum', v).innerHTML = SHIFT_KEYS.filter(function (k) { return per[k]; }).map(function (k) {
        return shiftChip(k) + ' <b>' + per[k] + '</b>';
      }).join(' &nbsp; ');
      v.querySelectorAll('[data-brush]').forEach(function (b) { b.classList.toggle('on', b.dataset.brush === brush); });
      on($('#cal', v), 'day', function (x) {
        x = Number(x);
        if (!d.editable || x < d.minDay) return;
        if (sel[x] && (!brush || sel[x] === brush)) delete sel[x];
        else if (!brush) return toast('اختر المناوبة أولاً: نهاري أو ليلي أو 24', 'bad');
        else if (left(x, brush) <= 0) return toast('اكتمل العدد في مناوبة ' + S.me.shifts[brush] + ' لهذا اليوم', 'bad');
        else sel[x] = brush;
        if (navigator.vibrate) navigator.vibrate(12);
        draw(v);
      });
    }

    var noCap = SHIFT_KEYS.every(function (k) { return d.capacity[k].every(function (c) { return !c; }); });
    var html = monthSwitch() +
      (s ? '<div class="card"><div class="between"><b>حالة الطلب</b>' + chip(s) + '</div>' + steps(s) +
        (s.rejectReason ? '<p class="note bad">سبب الرفض (' + esc(s.rejectedBy) + '): ' + esc(s.rejectReason) + '</p>' : '') + '</div>' : '') +
      (d.firstTime ? '<p class="note ok" style="margin:0 0 12px">تسجيلك الأول: القفل لا ينطبق عليك حتى نهاية هذا الشهر.</p>' : '') +
      (!d.editable ? '<p class="note warn" style="margin:0 0 12px">' + esc(d.lockedReason) + '</p>' : '') +
      (noCap ? '<p class="note warn" style="margin:0 0 12px">لم يحدد المشرف أعداد التمريض المطلوبة بعد.</p>' : '') +
      '<div class="card">' + (d.editable ? '<p class="mute" style="margin-bottom:8px">١. اختر المناوبة</p><div class="seg">' +
        SHIFT_KEYS.map(function (k) { return '<button data-brush="' + k + '">' + S.me.shifts[k] + '</button>'; }).join('') + '</div>' +
        '<p class="mute" style="margin-bottom:8px">٢. اضغط الأيام، أو اختر يوماً أسبوعياً لكل الشهر:</p><div class="week">' +
        WEEK.map(function (i) { return '<button data-wd="' + i + '">كل ' + WD[i] + '</button>'; }).join('') + '</div>' : '') +
      '<div class="cal" id="cal"></div><div id="sum" style="margin-top:10px"></div></div>' +
      (s ? '<div class="card"><b>أيامي المسجلة</b>' + dayTags(s) + '</div>' : '') +
      (d.editable ? '<label class="f">ملاحظة للمشرف (اختياري)<textarea id="note" rows="2" maxlength="300">' + esc(note) + '</textarea></label>' +
        '<div class="sticky"><button class="btn block" id="send">' + icon('send') + 'إرسال للمشرف — <span id="count">0</span> يوم</button></div>' : '');

    paint(html, function (v) {
      draw(v);
      on(v, 'seg', function (m) { S.ctx.month = m; render(); });
      on(v, 'brush', function (k) { brush = k; draw(v); });
      on(v, 'wd', function (i) {
        if (!brush) return toast('اختر المناوبة أولاً: نهاري أو ليلي أو 24', 'bad');
        var list = [];
        for (var day = d.minDay; day <= dim(month); day++) if (wd(month, day) === Number(i)) list.push(day);
        var open = function (x) { return sel[x] === brush || left(x, brush) > 0; };
        var allOn = list.every(function (x) { return sel[x] === brush || !open(x); });
        list.forEach(function (x) { if (allOn) { if (sel[x] === brush) delete sel[x]; } else if (open(x)) sel[x] = brush; });
        draw(v);
      });
      var send = $('#send', v);
      if (send) send.onclick = function () {
        var days = Object.keys(sel).map(function (x) { return { d: Number(x), s: sel[x] }; });
        if (!days.length) return toast('اختر يوماً واحداً على الأقل', 'bad');
        run(send, function () {
          return call('submitSchedule', { month: month, days: days, note: $('#note', v).value, version: s ? s.version : 0 })
            .then(function () { toast('تم إرسال جدولك إلى المشرف', 'ok'); render(); }, function (e) { if (e.code === 'FULL') render(true); });
        });
      };
    });
  });
};

/* ========== المشرف ========== */
VIEWS['supervisor.home'] = function (paint) {
  var w = S.me.window;
  Promise.all([call('schedules', {}), call('dayAttendance', { date: w.today }), call('getCapacity'), call('team')]).then(function (r) {
    var all = r[0], att = r[1], caps = r[2], team = r[3];
    var n = function (st) { return all.filter(function (s) { return st.indexOf(s.status) > -1; }).length; };
    var per = SHIFT_KEYS.map(function (k) { return S.me.shifts[k] + ': ' + att.list.filter(function (a) { return a.shift === k; }).length; }).join(' · ');
    var html = '<div class="card hero"><p>دوام اليوم — ' + WD[wd(w.currentMonth, Number(w.today.slice(8)))] + '</p><div class="big">' + att.list.length +
      ' ممرض</div><p>' + per + '</p><p>' + att.list.filter(function (a) { return a.absent; }).length + ' غياب · ' + att.extras.length + ' عمل خارج الجدول</p><button class="btn" data-go="attend">' + icon('clip') + 'تسجيل الحضور</button></div>' +
      '<div class="stats"><button class="stat" data-f="wait"><b>' + n(['PENDING_SUP']) + '</b><span>بانتظارك</span></button>' +
      '<button class="stat" data-f="notify"><b>' + n(['APPROVED','ADMIN_REJECTED']) + '</b><span>أبلغ الممرض</span></button>' +
      '<button class="stat" data-f="all"><b>' + n(['PENDING_ADMIN']) + '</b><span>لدى الإدارة</span></button></div>';
    html += '<button class="btn block" data-kiosk style="margin-bottom:12px">' + icon('alarm') + 'تشغيل وضع القسم (هاتف إثبات الحضور)</button>';
    html += '<button class="btn soft block" data-msg style="margin-bottom:12px">' + icon('send') + 'إرسال رسالة</button>';
    if (SHIFT_KEYS.every(function (k) { return caps[k].every(function (c) { return !c; }); })) html += '<div class="card"><b>حدد أعداد التمريض أولاً</b><p class="mute">لن يستطيع الممرضون التسجيل قبل تحديد السعة.</p><div class="actions"><button class="btn" data-go="cap">تحديد السعة</button></div></div>';
    var sent = all.filter(function (s) { return s.month === w.targetMonth; }).map(function (s) { return s.nurseId; });
    var missing = team.filter(function (t) { return t.active && sent.indexOf(t.id) === -1; });
    if (missing.length) html += '<div class="card"><b>لم يسجلوا لشهر ' + mName(w.targetMonth) + ' (' + missing.length + ')</b><div class="days">' +
      missing.map(function (m) { return '<span>' + esc(m.name) + '</span>'; }).join('') + '</div></div>';
    paint(setupCards() + html, function (v) {
      bindSetup(v);
      $('[data-kiosk]', v).onclick = startKiosk;
      $('[data-msg]', v).onclick = function () {
        messageSheet([['team', 'كل فريقي'], ['admins', 'الإدارة']].concat(team.filter(function (t) { return t.active; }).map(function (t) { return [t.id, t.name]; })));
      };
      on(v, 'go', function (x) { if (x === 'cap') { S.ctx.seg = 'cap'; go('team'); } else go(x); });
      on(v, 'f', function (f) {
        S.ctx.filter = f;
        var hit = all.filter(function (s) { return f === 'wait' ? s.status === 'PENDING_SUP' : f === 'notify' ? /^(APPROVED|ADMIN_REJECTED)$/.test(s.status) : s.status === 'PENDING_ADMIN'; })[0];
        if (hit) S.ctx.month = hit.month;
        go('requests');
      });
    });
  });
};

function requestCard(s, buttons) {
  return '<div class="card"><div class="row"><div class="avatar">' + esc(s.nurseName.charAt(0)) + '</div><div class="grow"><b>' + esc(s.nurseName) +
    '</b><p class="mute">' + esc(s.title) + (S.me.user.role === 'admin' ? ' · ' + esc(s.specialty) + ' · ' + esc(s.supervisorName) : '') +
    ' · ' + s.days.length + ' يوم</p></div>' + chip(s) + '</div>' + dayTags(s) +
    (s.nurseNote ? '<p class="note">ملاحظة: ' + esc(s.nurseNote) + '</p>' : '') +
    (s.rejectReason ? '<p class="note bad">سبب الرفض (' + esc(s.rejectedBy) + '): ' + esc(s.rejectReason) + '</p>' : '') +
    (buttons ? '<div class="actions">' + buttons + '</div>' : '') + '</div>';
}

function requestsView(paint, isAdmin) {
  var month = S.ctx.month, waiting = isAdmin ? 'PENDING_ADMIN' : 'PENDING_SUP';
  call('schedules', { month: month }).then(function (all) {
    var f = S.ctx.filter;
    if (isAdmin && f === 'notify') f = 'wait';
    var list = all.filter(function (s) {
      return f === 'all' || (f === 'wait' ? s.status === waiting : /^(APPROVED|ADMIN_REJECTED)$/.test(s.status));
    });
    var count = all.filter(function (s) { return s.status === waiting; }).length;
    var tabs = [['wait', 'بانتظاري (' + count + ')']];
    if (!isAdmin) tabs.push(['notify', 'للإبلاغ']);
    tabs.push(['all', 'الكل']);
    var html = monthSwitch() + seg(tabs, f).replace(/data-seg/g, 'data-flt') +
      (f === 'wait' && count > 1 ? '<button class="btn green block" id="allOk" style="margin-bottom:12px">' + icon('check') + 'اعتماد الكل (' + count + ')</button>' : '') +
      (list.length ? list.map(function (s) {
        var b = '';
        if (s.status === waiting) b = '<button class="btn green sm" data-ok="' + s.id + '">قبول</button><button class="btn danger sm" data-no="' + s.id + '">رفض</button>';
        else if (!isAdmin && /^(APPROVED|ADMIN_REJECTED)$/.test(s.status)) b = '<button class="btn sm" data-tell="' + s.id + '">' + icon('bell') +
          (s.status === 'APPROVED' ? 'إشعار الممرض بالقبول' : 'إشعار الممرض بالرفض') + '</button>';
        return requestCard(s, b);
      }).join('') : empty('لا توجد طلبات هنا'));

    paint(html, function (v) {
      var byId = function (id) { return all.filter(function (s) { return s.id === id; })[0]; };
      var action = isAdmin ? 'adminReview' : 'supReview';
      var after = function (msg) { closeSheet(); toast(msg, 'ok'); render(true); refreshBadges(); };
      on(v, 'seg', function (m) { S.ctx.month = m; render(); });
      on(v, 'flt', function (x) { S.ctx.filter = x; render(); });
      on(v, 'ok', function (id, btn) {
        var s = byId(id);
        run(btn, function () {
          return call(action, { id: id, version: s.version, decision: 'approve' })
            .then(function () { after(isAdmin ? 'تم الاعتماد وإشعار المشرف' : 'تم القبول وإرساله للإدارة'); }, function () { render(true); });
        });
      });
      on(v, 'no', function (id) {
        var s = byId(id);
        reasonSheet('رفض جدول ' + s.nurseName, 'سبب الرفض (إلزامي)', true, function (reason) {
          return call(action, { id: id, version: s.version, decision: 'reject', reason: reason }).then(function () { after('تم إرسال الرفض'); });
        });
      });
      on(v, 'tell', function (id) {
        var s = byId(id);
        reasonSheet('إشعار ' + s.nurseName, 'ملاحظة إضافية (اختياري)', false, function (note) {
          return call('supNotify', { id: id, version: s.version, note: note }).then(function (r) {
            render(true);
            openSheet('<h2>تم إشعار الممرض داخل التطبيق</h2><p class="note">' + esc(r.message) + '</p><div class="actions">' +
              '<a class="btn green" target="_blank" rel="noopener" href="' + esc(waLink(r.phone, r.message)) + '">' + icon('send') + 'أرسل واتساب أيضاً</a></div>');
          });
        });
      });
      var bulk = $('#allOk', v);
      if (bulk) bulk.onclick = function () {
        confirmSheet('اعتماد الكل', 'سيتم قبول ' + count + ' طلبات لشهر ' + mName(month), 'اعتماد', function () {
          return call(isAdmin ? 'adminApproveAll' : 'supApproveAll', { month: month }).then(function (r) {
            toast('تم اعتماد ' + r.done, 'ok');
            if (r.skipped && r.skipped.length) toast('تجاوز السعة: ' + r.skipped.join('، '), 'bad');
            render(true); refreshBadges();
          });
        });
      };
    });
  });
}
VIEWS['supervisor.requests'] = function (p) { requestsView(p, false); };
VIEWS['admin.requests'] = function (p) { requestsView(p, true); };

var ATTEND_TABS = [['day', 'تسجيل الحضور'], ['report', 'التقرير الشهري']];

VIEWS['supervisor.attend'] = function (paint) {
  var bindTabs = function (v) { on(v, 'seg', function (x) { S.ctx.attendSeg = x; render(); }); };
  if (S.ctx.attendSeg === 'report') return reportView(paint, seg(ATTEND_TABS, 'report'), bindTabs);
  var date = S.ctx.date;
  call('dayAttendance', { date: date }).then(function (d) {
    var month = date.slice(0, 7);
    var waiting = d.list.filter(function (n) { return !n.recorded; });
    var html = seg(ATTEND_TABS, 'day') + '<div class="card"><label class="f" style="margin:0">التاريخ<input type="date" id="date" value="' + date + '"></label>' +
      '<div class="between" style="margin-top:10px"><h2>' + WD[wd(month, Number(date.slice(8)))] + '</h2>' +
      '<span class="chip ' + (d.list.length && !waiting.length ? 'ok' : 'warn') + '">سُجل ' + (d.list.length - waiting.length) + ' من ' + d.list.length + '</span></div></div>' +
      (!d.canEdit ? '<p class="note warn" style="margin-bottom:12px">يمكن تسجيل الحضور عند حلول اليوم فقط.</p>' : '') +
      (d.canEdit ? '<button class="btn soft block" id="extra" style="margin-bottom:12px">' + icon('plus') + 'تسجيل عمل خارج الجدول</button>' : '') +
      (d.list.length ? '<div class="title-row"><h2>المناوبون (' + d.list.length + ')</h2><span class="mute">التسجيل مرة واحدة</span></div>' +
        SHIFT_KEYS.map(function (k) {
          return d.list.filter(function (n) { return n.shift === k; }).map(function (n) {
            return '<div class="card" data-n="' + n.nurseId + '"><div class="row"><div class="avatar">' + esc(n.name.charAt(0)) + '</div><div class="grow"><b>' + esc(n.name) +
              '</b><p class="mute">' + esc(n.title) + ' · <span class="ltr">' + esc(n.phone) + '</span></p></div>' + shiftChip(n.shift) + '</div>' +
              (n.recorded ? '<p class="note ' + (n.absent ? 'bad' : 'ok') + '">' + (n.absent ? 'غائب' : 'حاضر') + (n.note ? ' — ' + esc(n.note) : '') +
                ' · مسجل <span class="ltr">' + esc(n.at.slice(0, 16)) + '</span></p>'
                : d.canEdit ? '<div class="actions"><button class="btn green sm" data-in="' + n.nurseId + '">حاضر</button><button class="btn danger sm" data-out="' + n.nurseId + '">غائب</button></div>' : '') +
              '</div>';
          }).join('');
        }).join('') + (d.canEdit && waiting.length > 1 ? '<button class="btn block" id="allIn" style="margin-bottom:12px">' + icon('check') + 'تسجيل الباقين حضوراً (' + waiting.length + ')</button>' : '')
        : empty('لا يوجد ممرضون معتمدون في هذا اليوم', 'clip')) +
      (d.extras.length ? '<div class="title-row"><h2>خارج الجدول (' + d.extras.length + ')</h2></div>' + d.extras.map(function (x) {
        return '<div class="card"><div class="between"><div><b>' + esc(x.name) + '</b><p class="mute">' + esc(x.title) + (x.note ? ' — ' + esc(x.note) : '') + '</p></div>' + shiftChip(x.shift) + '</div></div>';
      }).join('') : '');
    paint(html, function (v) {
      bindTabs(v);
      $('#date', v).onchange = function () { if (this.value) { S.ctx.date = this.value; render(); } };
      var saveMarks = function (marks) {
        return call('saveAttendance', { date: date, marks: marks })
          .then(function () { toast('تم الحفظ', 'ok'); render(true); }, function (e) { render(true); throw e; });
      };
      var nameOf = function (id) { return d.list.filter(function (n) { return n.nurseId === id; })[0].name; };
      on(v, 'in', function (id) {
        confirmSheet('تسجيل حضور', nameOf(id) + ' — حاضر. لا يمكن التعديل بعد الحفظ.', 'حفظ', function () { return saveMarks([{ nurseId: id, absent: false }]); });
      });
      on(v, 'out', function (id) {
        reasonSheet('تسجيل غياب ' + nameOf(id), 'سبب الغياب (اختياري) — لا يمكن التعديل بعد الحفظ', false, function (note) {
          return saveMarks([{ nurseId: id, absent: true, note: note }]).then(closeSheet);
        });
      });
      var all = $('#allIn', v);
      if (all) all.onclick = function () {
        confirmSheet('تسجيل الباقين', 'سيُسجل ' + waiting.length + ' حضوراً. لا يمكن التعديل بعد الحفظ.', 'حفظ', function () {
          return saveMarks(waiting.map(function (n) { return { nurseId: n.nurseId, absent: false }; }));
        });
      };
      var extra = $('#extra', v);
      if (extra) extra.onclick = function () { extraSheet(d); };
    });
  });
};

function extraSheet(d) {
  if (!d.candidates.length) return toast('لا يوجد من يمكن إضافته لهذا اليوم', 'bad');
  openSheet('<h2>عمل خارج الجدول</h2><p class="mute" style="margin-bottom:12px">بتاريخ <span class="ltr">' + esc(d.date) + '</span></p><form>' +
    '<label class="f">التمريض<select name="who" required><option value="">اختر…</option>' + d.candidates.map(function (c) {
      return '<option value="' + c.nurseId + '">' + esc(c.name) + ' — ' + esc(c.title) + '</option>';
    }).join('') + '</select></label><label class="f">المناوبة<select name="shift" required></select></label>' +
    '<label class="f">ملاحظة (اختياري)<input name="note" maxlength="200"></label><button class="btn block">حفظ</button></form>', function (el) {
    var f = $('form', el);
    var fill = function () {
      var c = d.candidates.filter(function (x) { return x.nurseId === f.who.value; })[0];
      f.shift.innerHTML = '<option value="">اختر…</option>' + (c ? c.shifts : SHIFT_KEYS).map(function (k) { return '<option value="' + k + '">' + S.me.shifts[k] + '</option>'; }).join('');
    };
    fill();
    f.who.onchange = fill;
    f.onsubmit = function (e) {
      e.preventDefault();
      run($('button', f), function () {
        return call('recordExtra', { date: d.date, nurseId: f.who.value, shift: f.shift.value, note: f.note.value })
          .then(function () { closeSheet(); toast('تم تسجيل العمل الإضافي', 'ok'); render(true); });
      });
    };
  });
}

function itemTags(items) {
  return '<div class="days">' + items.map(function (i) {
    var mark = i.status === 'غائب' ? ' ✕' : i.status === 'حاضر' ? ' ✓' : '';
    return '<span class="' + (i.status === 'غائب' ? 'absent' : i.kind === 'extra' ? 'extra' : 'sh-' + i.shift) + '">' +
      (i.kind === 'extra' ? '+ ' : '') + WD[wd(i.date.slice(0, 7), Number(i.date.slice(8)))] + ' <b>' + Number(i.date.slice(8)) + '</b> · ' + SHIFT_SHORT[i.shift] + mark + '</span>';
  }).join('') + '</div>';
}

function reportView(paint, tabs, bindTabs) {
  var w = S.me.window, month = S.ctx.reportMonth;
  call('monthReport', { month: month }).then(function (rows) {
    var months = [shift(w.currentMonth, -1), w.currentMonth, w.targetMonth];
    var html = tabs + seg(months.map(function (m) { return [m, mName(m)]; }), month).replace(/data-seg/g, 'data-rm') +
      '<p class="mute" style="margin-bottom:10px">✓ حضور · ✕ غياب · + عمل خارج الجدول</p>' +
      (rows.length ? rows.map(function (r) {
        return '<div class="card"><b>' + esc(r.name) + '</b><p class="mute">' + esc(r.title) +
          (S.me.user.role === 'admin' ? ' · ' + esc(r.section) + ' · ' + esc(r.supervisorName) : '') + '</p>' +
          '<p style="margin-top:8px"><span class="chip">مجدول ' + r.scheduled + '</span> <span class="chip ok">حضور ' + r.present + '</span> <span class="chip bad">غياب ' + r.absent +
          '</span> <span class="chip warn">إضافي ' + r.extra + '</span></p>' + itemTags(r.items) +
          r.items.filter(function (i) { return i.note; }).map(function (i) { return '<p class="note"><span class="ltr">' + esc(i.date) + '</span> — ' + esc(i.note) + '</p>'; }).join('') + '</div>';
      }).join('') : empty('لا توجد بيانات لهذا الشهر', 'clip'));
    paint(html, function (v) {
      bindTabs(v);
      on(v, 'rm', function (m) { S.ctx.reportMonth = m; render(); });
    });
  });
}

function messageSheet(targets) {
  openSheet('<h2>إرسال رسالة</h2><form><label class="f">إلى<select name="to">' + targets.map(function (t) {
    return '<option value="' + t[0] + '">' + esc(t[1]) + '</option>';
  }).join('') + '</select></label><label class="f">الرسالة<textarea name="text" rows="4" maxlength="500" required></textarea></label>' +
    '<button class="btn block">' + icon('send') + 'إرسال</button></form>', function (el) {
    var f = $('form', el);
    f.onsubmit = function (e) {
      e.preventDefault();
      run($('button', f), function () {
        return call('sendMessage', { to: f.to.value, text: f.text.value })
          .then(function (r) { closeSheet(); toast('أرسلت إلى ' + r.sent, 'ok'); });
      });
    };
  });
}

function options(list, current) {
  return '<option value="">اختر…</option>' + list.map(function (t) {
    return '<option' + (t === current ? ' selected' : '') + '>' + esc(t) + '</option>';
  }).join('');
}

function memberForm(kind, u) {
  var isSup = kind === 'supervisor';
  var sections = S.me.sections;
  openSheet('<h2>' + (u ? 'تعديل البيانات' : isSup ? 'مشرف جديد' : 'ممرض جديد') + '</h2><form>' +
    '<label class="f">الاسم الكامل<input name="nm" required maxlength="80" value="' + esc(u && u.name) + '"></label>' +
    '<label class="f">رقم الهاتف (هو اسم الدخول)<input name="ph" type="tel" inputmode="tel" required value="' + esc(u && u.login) + '"></label>' +
    (isSup
      ? '<label class="f">الصفة<input name="tt" list="titles" required value="' + esc(u ? u.title : 'مشرف تمريض') + '"><datalist id="titles"><option value="مشرف تمريض"><option value="رئيس قسم"><option value="مشرف مناوبة"></datalist></label>' +
        '<label class="f">مشرف قسم<select name="sp" required>' + options(sections.map(function (x) { return x.name; }), u && u.specialty) + '</select></label><div id="subs"></div>'
      : '<label class="f">تخصص التمريض<select name="tt" required>' + options(S.me.titles, u && u.title) + '</select></label>') +
    '<button class="btn block">' + (u ? 'حفظ' : 'إضافة وصرف كلمة مرور') + '</button></form>' +
    (u ? '<div class="actions"><button class="btn soft" data-reset>كلمة مرور جديدة</button><button class="btn ' + (u.active ? 'danger' : 'green') + '" data-toggle>' +
      (u.active ? 'إيقاف الحساب' : 'تفعيل الحساب') + '</button></div>' : ''),
    function (el) {
      var f = $('form', el), ticket = 0;
      // الأقسام الفرعية غير المرتبطة بمشرف آخر
      function loadSubs() {
        var box = $('#subs', el), name = f.sp.value, mine = ++ticket;
        box.innerHTML = '';
        var sec = sections.filter(function (s) { return s.name === name; })[0];
        if (!sec || !sec.subs) return;
        call('subunitOptions', { section: name, id: u ? u.id : '' }).then(function (r) {
          if (mine !== ticket) return;
          box.innerHTML = '<label class="f">الأقسام الفرعية المرتبطة بهذا المشرف</label>' + (r.subs.length
            ? '<div class="checks">' + r.subs.map(function (x) {
              var checked = u && u.specialty === name && u.subunits.indexOf(x) > -1;
              return '<label><input type="checkbox" name="sub" value="' + esc(x) + '"' + (checked ? ' checked' : '') + '><span>' + esc(x) + '</span></label>';
            }).join('') + '</div>'
            : '<p class="note warn">كل الأقسام الفرعية هنا مرتبطة بمشرفين آخرين.</p>');
        });
      }
      if (isSup) { f.sp.onchange = loadSubs; loadSubs(); }
      f.onsubmit = function (e) {
        e.preventDefault();
        var subs = [].map.call(f.querySelectorAll('[name="sub"]:checked'), function (x) { return x.value; });
        run($('button', f), function () {
          return call(isSup ? 'saveSupervisor' : 'saveNurse', { id: u ? u.id : '', name: f.nm.value, phone: f.ph.value, title: f.tt.value,
            specialty: isSup ? f.sp.value : '', subunits: subs })
            .then(function (r) { if (r.password) credsSheet(r); else { closeSheet(); toast('تم الحفظ', 'ok'); render(true); } });
        });
      };
      if (!u) return;
      $('[data-reset]', el).onclick = function () { run(this, function () { return call('resetPassword', { userId: u.id }).then(credsSheet); }); };
      $('[data-toggle]', el).onclick = function () {
        run(this, function () { return call('toggleUser', { userId: u.id }).then(function () { closeSheet(); toast('تم التحديث', 'ok'); render(true); }); });
      };
    });
}

function memberList(list, kind, v) {
  var html = list.map(function (u) {
    return '<button class="card row tile" data-u="' + u.id + '" style="width:100%;text-align:right"><div class="avatar">' + esc(u.name.charAt(0)) +
      '</div><div class="grow"><b>' + esc(u.name) + '</b><p class="mute">' + esc(u.title) + (kind === 'supervisor' ? ' · ' + esc(u.label) + ' · ' + u.nurses + ' ممرض' : '') +
      '<br><span class="ltr">' + esc(u.login) + '</span></p></div>' + (u.active ? icon('back').replace('M9 5l7 7-7 7', 'M15 5l-7 7 7 7') : '<span class="chip bad">موقوف</span>') + '</button>';
  }).join('');
  return html || empty(kind === 'supervisor' ? 'لم تتم إضافة مشرفين بعد' : 'أضف ممرضي فريقك', 'users');
}
function bindMembers(v, list, kind) {
  var add = $('#add', v);
  if (add) add.onclick = function () { memberForm(kind); };
  on(v, 'u', function (id) { memberForm(kind, list.filter(function (u) { return u.id === id; })[0]); });
}

VIEWS['supervisor.team'] = function (paint) {
  var tabs = [['list', 'الممرضون'], ['cap', 'سعة أيام الأسبوع']];
  var bindSeg = function (v) { on(v, 'seg', function (x) { S.ctx.seg = x; render(); }); };
  if (S.ctx.seg === 'cap') {
    call('getCapacity').then(function (caps) {
      var draw = function (v) {
        var k = S.ctx.capShift;
        $('#rows', v).innerHTML = WEEK.map(function (i) {
          return '<div class="between" style="padding:10px 0;border-bottom:1px solid var(--line)"><b>' + WD[i] + '</b><div class="stepper" data-i="' + i +
            '"><button data-d="1" aria-label="زيادة">+</button><output>' + caps[k][i] + '</output><button data-d="-1" aria-label="إنقاص">−</button></div></div>';
        }).join('');
        v.querySelectorAll('[data-cs]').forEach(function (b) { b.classList.toggle('on', b.dataset.cs === k); });
        v.querySelectorAll('.stepper').forEach(function (st) {
          on(st, 'd', function (delta) {
            var i = st.dataset.i;
            caps[k][i] = Math.max(0, Math.min(200, caps[k][i] + Number(delta)));
            $('output', st).textContent = caps[k][i];
          });
        });
      };
      var html = seg(tabs, 'cap') + '<div class="card"><p class="mute" style="margin-bottom:8px">العدد المطلوب لكل يوم، لكل مناوبة على حدة</p><div class="seg">' +
        SHIFT_KEYS.map(function (k) { return '<button data-cs="' + k + '">' + S.me.shifts[k] + '</button>'; }).join('') +
        '</div><div id="rows"></div><div class="actions"><button class="btn" id="saveCap">حفظ كل المناوبات</button></div></div>';
      paint(html, function (v) {
        bindSeg(v);
        draw(v);
        on(v, 'cs', function (k) { S.ctx.capShift = k; draw(v); });
        $('#saveCap', v).onclick = function () {
          run(this, function () { return call('saveCapacity', { caps: caps }).then(function () { toast('تم حفظ السعة', 'ok'); }); });
        };
      });
    });
    return;
  }
  call('team').then(function (list) {
    paint(seg(tabs, 'list') + '<button class="btn block" id="add" style="margin-bottom:12px">' + icon('plus') + 'إضافة ممرض</button><div>' + memberList(list, 'nurse') + '</div>',
      function (v) { bindSeg(v); bindMembers(v, list, 'nurse'); });
  });
};

/* ========== الإدارة ========== */
VIEWS['admin.home'] = function (paint) {
  var w = S.me.window;
  Promise.all([call('schedules', {}), call('supervisors'), call('absences', { month: w.currentMonth })]).then(function (r) {
    var all = r[0], sups = r[1], abs = r[2];
    var pending = all.filter(function (s) { return s.status === 'PENDING_ADMIN'; });
    var nurses = sups.reduce(function (a, s) { return a + s.nurses; }, 0);
    var html = '<div class="card hero"><p>بانتظار اعتمادك</p><div class="big">' + pending.length + ' جدول</div><p>التسجيل ' + (w.open ? 'مفتوح' : 'مغلق') + ' لشهر ' + mName(w.targetMonth) +
      '</p><button class="btn" id="review">' + icon('check') + 'مراجعة الاعتمادات</button></div>' +
      '<div class="stats"><div class="stat"><b>' + sups.length + '</b><span>مشرف</span></div><div class="stat"><b>' + nurses + '</b><span>ممرض</span></div>' +
      '<div class="stat"><b>' + abs.length + '</b><span>غياب الشهر</span></div></div>' +
      '<button class="btn block" data-presence style="margin-bottom:12px">' + icon('alarm') + 'إثبات حضور مفاجئ</button>' +
      '<button class="btn soft block" data-msg style="margin-bottom:12px">' + icon('send') + 'إرسال رسالة</button>' +
      sups.map(function (sp) {
        var mine = all.filter(function (s) { return s.supervisorId === sp.id && s.month === w.targetMonth; });
        var ok = mine.filter(function (s) { return /^(APPROVED|PUBLISHED)$/.test(s.status); }).length;
        var pct = sp.nurses ? Math.min(100, Math.round(ok / sp.nurses * 100)) : 0;
        return '<div class="card"><div class="between"><b>' + esc(sp.label) + '</b><span class="mute">' + esc(sp.name) + '</span></div>' +
          '<div style="height:8px;background:var(--line);border-radius:8px;margin:10px 0 6px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:var(--p2)"></div></div>' +
          '<p class="mute">' + mName(w.targetMonth) + ': اعتُمد ' + ok + ' من ' + sp.nurses + ' · أرسل ' + mine.length + '</p></div>';
      }).join('');
    paint(setupCards() + html, function (v) {
      bindSetup(v);
      $('[data-msg]', v).onclick = function () {
        messageSheet([['all', 'الجميع'], ['supervisors', 'كل المشرفين'], ['nurses', 'كل التمريض']].concat(
          sups.filter(function (x) { return x.active; }).map(function (x) { return [x.id, x.name + ' — ' + x.label]; })));
      };
      $('[data-presence]', v).onclick = presenceSheet;
      $('#review', v).onclick = function () { S.ctx.filter = 'wait'; if (pending[0]) S.ctx.month = pending[0].month; go('requests'); };
    });
  });
};

VIEWS['admin.roster'] = function (paint) {
  var month = S.ctx.month;
  var tabs = [['cal', 'التقويم'], ['report', 'التقرير الشهري']];
  var bindTabs = function (v) { on(v, 'rs', function (x) { S.ctx.rosterSeg = x; render(); }); };
  var tabsHtml = seg(tabs, S.ctx.rosterSeg).replace(/data-seg/g, 'data-rs');
  if (S.ctx.rosterSeg === 'report') return reportView(paint, tabsHtml, bindTabs);
  Promise.all([call('schedules', { month: month }), call('monthReport', { month: month })]).then(function (res) {
    var all = res[0], rep = res[1];
    var today = S.me.window.today;
    var day = S.ctx.day || (month === today.slice(0, 7) ? Number(today.slice(8)) : 1);
    day = Math.min(day, dim(month));
    var on_ = all.filter(function (s) { return s.days.indexOf(day) > -1; });
    var groups = {};
    on_.forEach(function (s) { (groups[s.specialty + ' — ' + s.supervisorName] = groups[s.specialty + ' — ' + s.supervisorName] || []).push(s); });
    var cells = WEEK.map(function (i) { return '<div class="h">' + WD[i].replace('ال', '') + '</div>'; }).join('');
    for (var b = 0; b < WEEK.indexOf(wd(month, 1)); b++) cells += '<span></span>';
    for (var d = 1; d <= dim(month); d++) {
      var c = all.filter(function (s) { return s.days.indexOf(d) > -1; }).length;
      cells += '<button data-day="' + d + '" class="' + (d === day ? 'sel' : '') + '">' + d + '<small>' + (c || '·') + '</small></button>';
    }
    var date = month + '-' + pad(day), extras = [];
    rep.forEach(function (r) { r.items.forEach(function (i) { if (i.kind === 'extra' && i.date === date) extras.push({ r: r, i: i }); }); });
    var html = tabsHtml + monthSwitch() + '<div class="card"><div class="cal">' + cells + '</div></div>' +
      '<div class="title-row"><h2>' + WD[wd(month, day)] + ' ' + day + '</h2><span class="mute">' + on_.length + ' في الجدول</span></div>' +
      (on_.length ? Object.keys(groups).map(function (g) {
        return '<div class="card"><b>' + esc(g) + '</b>' + groups[g].map(function (s) {
          return '<div class="between" style="padding-top:10px"><span>' + esc(s.nurseName) + ' <span class="mute">' + esc(s.title) + '</span></span><span>' +
            shiftChip(s.shifts[day]) + ' ' + chip(s) + '</span></div>';
        }).join('') + '</div>';
      }).join('') : empty('لا أحد مسجل في هذا اليوم', 'cal')) +
      (extras.length ? '<div class="card"><b>عمل خارج الجدول</b>' + extras.map(function (x) {
        return '<div class="between" style="padding-top:10px"><span>' + esc(x.r.name) + ' <span class="mute">' + esc(x.r.supervisorName) + '</span></span>' + shiftChip(x.i.shift) + '</div>';
      }).join('') + '</div>' : '');
    paint(html, function (v) {
      bindTabs(v);
      on(v, 'seg', function (m) { S.ctx.month = m; S.ctx.day = 0; render(); });
      on(v, 'day', function (x) { S.ctx.day = Number(x); render(true); });
    });
  });
};

VIEWS['admin.sups'] = function (paint) {
  call('supervisors').then(function (list) {
    paint('<button class="btn block" id="add" style="margin-bottom:12px">' + icon('plus') + 'إضافة مشرف</button><div>' + memberList(list, 'supervisor') + '</div>',
      function (v) { bindMembers(v, list, 'supervisor'); });
  });
};

/* ========== إثبات الحضور المفاجئ ========== */

/** نداء بدون شريط تحميل ولا رسائل، للفحص الدوري */
function callQuiet(action, payload) {
  return fetch(CFG.apiUrl, { method: 'POST', body: JSON.stringify({ action: action, payload: payload || {}, token: S.token }) })
    .then(function (r) { return r.json(); })
    .catch(function () { return { ok: false, error: 'تعذر الاتصال، تحقق من الإنترنت' }; });
}

var PROOF_CHIP = { present: ['ok', 'أثبت الحضور'], waiting: ['warn', 'بانتظار الإثبات'], missed: ['bad', 'لم يثبت'], rejected: ['bad', 'صورة مرفوضة'] };
var PHOTOS = {};

/* ----- الإدارة: إنشاء جولة ومتابعتها ----- */
function presenceSheet() {
  call('presenceHome').then(function (h) {
    var opts = h.departments.map(function (d) {
      return '<option value="' + d.id + '"' + (d.today ? '' : ' disabled') + '>' + esc(d.label) + ' — ' + esc(d.name) + ' (' + d.today + ' مجدول اليوم)</option>';
    }).join('');
    var recent = h.recent.map(function (r) {
      return '<button class="card between" style="width:100%;text-align:right" data-round="' + r.id + '"><div><b>' + esc(r.department) + '</b>' +
        '<p class="mute">' + esc(r.startedAt.slice(0, 16)) + ' · ' + r.minutes + ' د</p></div>' +
        '<span class="chip ' + (r.open ? 'warn' : r.present === r.expected ? 'ok' : 'bad') + '">' + (r.open ? 'جارية' : '') + ' ' + r.present + '/' + r.expected + '</span></button>';
    }).join('');
    openSheet('<h2>إثبات حضور مفاجئ</h2><p class="mute" style="margin-bottom:12px">يرن هاتف القسم، ويُطلب فقط من المجدولين اليوم إثبات حضورهم.</p>' +
      '<form><label class="f">القسم<select name="sup" required>' + opts + '</select></label>' +
      '<label class="f">مدة القبول بالدقائق<input name="min" type="number" inputmode="numeric" min="2" max="120" value="' + h.defaultMinutes + '" required></label>' +
      '<button class="btn block">' + icon('alarm') + 'إرسال الإنذار الآن</button></form>' +
      (recent ? '<div class="title-row" style="margin-top:18px"><h2>آخر الجولات</h2></div>' + recent : ''),
      function (el) {
        $('form', el).onsubmit = function (e) {
          e.preventDefault();
          var f = this;
          run($('button', f), function () {
            return call('startRound', { supervisorId: f.sup.value, minutes: Number(f.min.value) }).then(function (r) { roundSheet(r.id); });
          });
        };
        on(el, 'round', function (id) { roundSheet(id); });
      });
  });
}

function roundSheet(id) {
  clearInterval(S.roundTimer);
  var veil;
  function paint(d) {
    var r = d.round, box = $('#rr');
    if (!box) return;
    var present = d.rows.filter(function (x) { return x.state === 'present'; }).length;
    box.innerHTML = '<div class="between"><div><h2>' + esc(r.department) + '</h2><p class="mute">' + esc(r.supervisorName) + ' · ' + esc(r.startedAt.slice(11, 16)) + ' · ' + r.minutes + ' دقيقة</p></div>' +
      '<span class="chip ' + (r.open ? 'warn' : 'info') + '">' + (r.open ? 'متبقي ' + Math.floor(r.secondsLeft / 60) + ':' + pad(r.secondsLeft % 60) : r.cancelled ? 'أُلغيت' : 'انتهت') + '</span></div>' +
      '<div class="stats" style="margin:12px 0"><div class="stat"><b>' + present + '</b><span>أثبتوا</span></div><div class="stat"><b>' +
      d.rows.filter(function (x) { return x.state === 'waiting' || x.state === 'missed'; }).length + '</b><span>' + (r.open ? 'بانتظار' : 'لم يثبتوا') + '</span></div><div class="stat"><b>' + d.rows.length + '</b><span>المطلوبون</span></div></div>' +
      d.rows.map(function (x) {
        var c = PROOF_CHIP[x.state];
        return '<div class="card row" style="align-items:center;gap:12px">' +
          (x.proofId ? '<button class="pphoto" data-photo="' + x.proofId + '" aria-label="عرض الصورة"><img alt="" ' + (PHOTOS[x.proofId] ? 'src="' + PHOTOS[x.proofId] + '"' : '') + '></button>' : '<div class="pphoto empty-ph"></div>') +
          '<div class="grow"><b>' + esc(x.name) + '</b><p class="mute">' + esc(x.title) + ' · ' + esc(S.me.shifts[x.shift] || '') + (x.at ? ' · <span class="ltr">' + esc(x.at.slice(11, 19)) + '</span>' : '') + '</p>' +
          (x.note ? '<p class="note bad">' + esc(x.note) + '</p>' : '') + '</div><span class="chip ' + c[0] + '">' + c[1] + '</span></div>';
      }).join('') +
      (r.open ? '<div class="actions"><button class="btn danger" data-cancel>إلغاء الجولة</button></div>' : '');
    // الصور تُجلب مرة واحدة لكل سجل
    d.rows.forEach(function (x) {
      if (x.proofId && !PHOTOS[x.proofId]) {
        PHOTOS[x.proofId] = 'loading';
        callQuiet('proofPhoto', { proofId: x.proofId }).then(function (res) {
          PHOTOS[x.proofId] = res.ok && res.data.photo ? res.data.photo : '';
          var img = $('[data-photo="' + x.proofId + '"] img');
          if (img && PHOTOS[x.proofId]) img.src = PHOTOS[x.proofId];
        });
      } else if (PHOTOS[x.proofId] && PHOTOS[x.proofId] !== 'loading') {
        var img = $('[data-photo="' + x.proofId + '"] img');
        if (img && !img.getAttribute('src')) img.src = PHOTOS[x.proofId];
      }
    });
    on(box, 'photo', function (pid) {
      var src = PHOTOS[pid];
      if (!src || src === 'loading') return toast('الصورة قيد التحميل', 'warn');
      var who = d.rows.filter(function (x) { return x.proofId === pid; })[0];
      openSheet('<h2>' + esc(who.name) + '</h2><img class="bigphoto" alt="" src="' + src + '">' +
        '<div class="actions"><button class="btn soft" data-back>رجوع</button>' +
        (who.state === 'present' ? '<button class="btn danger" data-bad>صورة غير مطابقة</button>' : '') + '</div>',
        function (el2) {
          $('[data-back]', el2).onclick = function () { roundSheet(id); };
          var bad = $('[data-bad]', el2);
          if (bad) bad.onclick = function () {
            run(bad, function () { return call('rejectProof', { proofId: pid, reason: 'صورة غير مطابقة' }).then(function () { toast('تم الرفض', 'ok'); roundSheet(id); }); });
          };
        });
    });
    var cn = $('[data-cancel]', box);
    if (cn) cn.onclick = function () {
      run(cn, function () { return call('cancelRound', { roundId: id }).then(function () { toast('أُلغيت الجولة', 'ok'); tick(); }); });
    };
  }
  function tick() {
    if (!document.body.contains(veil)) return clearInterval(S.roundTimer);
    callQuiet('roundResults', { roundId: id }).then(function (res) { if (res.ok) paint(res.data); });
  }
  openSheet('<div id="rr"><div class="skel"></div><div class="skel"></div></div><div class="actions"><button class="btn soft" data-close>إغلاق</button></div>', function (el) {
    veil = el;
    $('[data-close]', el).onclick = function () { clearInterval(S.roundTimer); closeSheet(); };
    tick();
    S.roundTimer = setInterval(tick, 6000);
  });
}

/* ----- هاتف القسم (وضع القسم) ----- */
var K = { el: null, timer: 0, clock: 0, ring: 0, ctx: null, wake: null, round: null, muted: false, ringFor: '', stream: null,
          pick: null, pin: '', busy: false, idleTimer: 0, exitArm: 0 };
function kioskFlag() { try { return localStorage.getItem('nurse_kiosk') === '1'; } catch (e) { return false; } }
function setKioskFlag(v) { try { v ? localStorage.setItem('nurse_kiosk', '1') : localStorage.removeItem('nurse_kiosk'); } catch (e) {} }

function startKiosk() {
  setKioskFlag(true);
  openKiosk();
}

function openKiosk() {
  if (K.el) return;
  K.el = document.createElement('div');
  K.el.id = 'kiosk';
  document.body.appendChild(K.el);
  kioskGate();
}

/** المتصفح يشترط لمسة قبل تشغيل الصوت أو الكاميرا، لذلك تظهر هذه الشاشة بعد كل فتح للتطبيق */
function kioskGate() {
  K.el.className = 'idle';
  K.el.innerHTML = '<img src="icons/logo.png" alt="" width="96" height="96"><h1>' + esc(S.me.user.label || S.me.user.name) + '</h1>' +
    '<p>وضع القسم لإثبات الحضور المفاجئ</p><ul><li>ضع الهاتف على الشاحن</li><li>ارفع صوت الرنين ولا تضعه على الصامت</li><li>اسمح بالكاميرا عند الطلب</li></ul>' +
    '<button class="btn block" id="kgo">' + icon('alarm') + 'تفعيل وضع القسم</button><button class="kx" id="kout">خروج</button>';
  $('#kgo', K.el).onclick = function () {
    try {
      K.ctx = K.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (K.ctx.resume) K.ctx.resume();
    } catch (e) { console.error(e); }
    keepAwake();
    // طلب إذن الكاميرا الآن حتى لا يظهر السؤال لأول موظف أثناء الجولة
    (navigator.mediaDevices && navigator.mediaDevices.getUserMedia
      ? navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(function (s) { s.getTracks().forEach(function (t) { t.stop(); }); }, function () { toast('لم يُسمح بالكاميرا، لن يستطيع الموظفون الإثبات', 'bad'); })
      : Promise.resolve()).then(function () { kioskIdle(); startPolling(); });
  };
  $('#kout', K.el).onclick = function () { leaveKiosk(); };
}

function keepAwake() {
  if (!('wakeLock' in navigator)) return;
  navigator.wakeLock.request('screen').then(function (l) { K.wake = l; }, function () {});
}
document.addEventListener('visibilitychange', function () { if (K.el && !document.hidden) { keepAwake(); pollKiosk(); } });

function leaveKiosk(force) {
  if (!force && !K.exitArm) {
    K.exitArm = setTimeout(function () { K.exitArm = 0; var b = $('#kout', K.el); if (b) b.textContent = 'خروج'; }, 4000);
    var b = $('#kout', K.el);
    if (b) b.textContent = 'اضغط مرة أخرى للتأكيد';
    return;
  }
  clearTimeout(K.exitArm); K.exitArm = 0;
  stopRing(); stopCamera(); clearInterval(K.timer); clearInterval(K.clock);
  if (K.wake && K.wake.release) K.wake.release();
  setKioskFlag(false);
  K.el.remove(); K.el = null; K.round = null; K.ringFor = '';
}

function startPolling() {
  clearInterval(K.timer);
  pollKiosk();
  K.timer = setInterval(pollKiosk, 10000);
}

function pollKiosk() {
  if (!K.el || K.busy) return;
  callQuiet('kioskPoll').then(function (res) {
    if (!K.el) return;
    if (!res.ok) {
      if (res.code === 'AUTH') { leaveKiosk(true); store.set(''); S.token = ''; S.me = null; return showLogin(); }
      return kioskStatus('انقطع الاتصال، تتم إعادة المحاولة…');
    }
    var d = res.data;
    if (!d.active) {
      if (K.round) { K.round = null; stopRing(); stopCamera(); kioskIdle(); }
      return kioskStatus('');
    }
    var isNew = !K.round || K.round.id !== d.id;
    K.round = d; d.until = Date.now() + d.secondsLeft * 1000;
    if (isNew) { K.muted = false; K.pick = null; }
    if (K.pick) return;               // موظف في منتصف الإثبات، لا نقاطعه
    kioskAlarm();
    if (!K.muted) startRing(d.id);
  });
}

function kioskStatus(msg) {
  var s = $('#kstat', K.el);
  if (s) s.textContent = msg;
}

function kioskIdle() {
  clearInterval(K.clock);
  K.el.className = 'idle ready';
  K.el.innerHTML = '<img src="icons/logo.png" alt="" width="96" height="96"><h1>' + esc(S.me.user.label || S.me.user.name) + '</h1>' +
    '<div class="clock" id="kclock"></div><p>وضع القسم جاهز، بانتظار طلب الإدارة</p><p class="mute" id="kstat"></p>' +
    '<button class="kx" id="kout">خروج من وضع القسم</button>';
  $('#kout', K.el).onclick = function () { leaveKiosk(); };
  var tickClock = function () { var c = $('#kclock', K.el); if (c) c.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  tickClock();
  K.clock = setInterval(tickClock, 15000);
}

/* قائمة الأسماء أثناء الإنذار */
function kioskAlarm() {
  clearInterval(K.clock);
  var d = K.round;
  K.el.className = 'alarm';
  K.el.innerHTML = '<div class="khead"><h1>إثبات حضور مفاجئ</h1><div class="count" id="kleft"></div><p id="kprog"></p>' +
    '<button class="kx" id="kmute">كتم الجرس</button></div><div class="kgrid" id="kgrid"></div><p class="kfoot">اختر اسمك، اكتب رمز PIN، وستُلتقط لك صورة للتأكيد</p>';
  $('#kmute', K.el).onclick = function () { K.muted = true; stopRing(); this.remove(); };
  var paintList = function () {
    var left = Math.max(0, Math.round((d.until - Date.now()) / 1000));
    var lb = $('#kleft', K.el);
    if (!lb) return clearInterval(K.clock);
    lb.textContent = pad(Math.floor(left / 60)) + ':' + pad(left % 60);
    if (left <= 0) { clearInterval(K.clock); K.round = null; stopRing(); kioskIdle(); }
  };
  var done = d.done || [];
  $('#kprog', K.el).textContent = 'أثبت ' + done.length + ' من ' + d.people.length;
  $('#kgrid', K.el).innerHTML = d.people.map(function (p) {
    var ok = done.indexOf(p.id) > -1;
    return '<button class="kn' + (ok ? ' ok' : '') + '" data-id="' + p.id + '"' + (ok ? ' disabled' : '') + '><b>' + esc(p.name) + '</b><small>' + (ok ? '✓ تم الإثبات' : esc(p.title)) + '</small></button>';
  }).join('');
  on($('#kgrid', K.el), 'id', function (id) { kioskPin(id); });
  paintList();
  K.clock = setInterval(paintList, 1000);
  if (done.length >= d.people.length) stopRing();
}

/* الجرس: نغمتان متكررتان بصوت عالٍ مع اهتزاز */
function bell() {
  if (!K.ctx) return;
  var t = K.ctx.currentTime;
  [[880, 0], [1318, 0.0], [880, 0.5], [1318, 0.5]].forEach(function (n) {
    var o = K.ctx.createOscillator(), g = K.ctx.createGain();
    o.type = 'sine'; o.frequency.value = n[0];
    g.gain.setValueAtTime(0.0001, t + n[1]);
    g.gain.exponentialRampToValueAtTime(0.9, t + n[1] + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.9);
    o.connect(g); g.connect(K.ctx.destination);
    o.start(t + n[1]); o.stop(t + n[1] + 1);
  });
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}
function startRing(id) {
  if (K.ringFor === id && K.ring) return;
  stopRing();
  K.ringFor = id;
  if (K.ctx && K.ctx.resume) K.ctx.resume();
  bell();
  K.ring = setInterval(bell, 2200);
}
function stopRing() { clearInterval(K.ring); K.ring = 0; }

/* ----- الإثبات: PIN ثم صورة صامتة ----- */
function stopCamera() {
  if (K.stream) { K.stream.getTracks().forEach(function (t) { t.stop(); }); K.stream = null; }
  clearTimeout(K.idleTimer);
}

function kioskPin(id) {
  var person = K.round.people.filter(function (p) { return p.id === id; })[0];
  K.pick = id; K.pin = '';
  stopRing();
  K.el.className = 'pin';
  K.el.innerHTML = '<div class="khead"><h1>' + esc(person.name) + '</h1><p>اكتب رمز PIN الخاص بك</p></div>' +
    '<div class="dots" id="kdots"></div><p class="kerr" id="kerr"></p>' +
    '<div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(function (n) {
      return n === '' ? '<span></span>' : '<button data-k="' + n + '">' + n + '</button>';
    }).join('') + '</div><div class="kcam"><video id="kvid" autoplay playsinline muted></video><small>تُلتقط صورتك عند التأكيد وتُحفظ للإدارة</small></div>' +
    '<button class="kx" id="kback">رجوع</button>';
  var dots = function () { $('#kdots', K.el).innerHTML = [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < K.pin.length ? 'on' : '') + '"></i>'; }).join(''); };
  dots();
  startCamera();
  K.idleTimer = setTimeout(kioskBack, 45000);
  $('#kback', K.el).onclick = kioskBack;
  on(K.el, 'k', function (k) {
    if (K.busy) return;
    $('#kerr', K.el).textContent = '';
    if (k === '⌫') K.pin = K.pin.slice(0, -1);
    else if (K.pin.length < 4) K.pin += k;
    dots();
    if (K.pin.length === 4) submitPin(id);
  });
}

function kioskBack() {
  stopCamera(); K.pick = null; K.pin = ''; K.busy = false;
  if (K.round && K.round.until > Date.now()) { kioskAlarm(); } else { K.round = null; kioskIdle(); }
  pollKiosk();
}

function startCamera() {
  K.camErr = '';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { K.camErr = 'هذا المتصفح لا يدعم الكاميرا'; return; }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 } }, audio: false }).then(function (s) {
    if (!K.el || !K.pick) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
    K.stream = s;
    var v = $('#kvid', K.el);
    if (v) v.srcObject = s;
  }, function () { K.camErr = 'اسمح للتطبيق باستخدام الكاميرا ثم أعد المحاولة'; });
}

/** يلتقط إطاراً صغيراً بصيغة JPEG ويضبط جودته ليبقى تحت حد الخادم */
function snapshot() {
  var v = $('#kvid', K.el);
  if (!v || !v.videoWidth) return '';
  var w = 240, h = Math.round(v.videoHeight * w / v.videoWidth);
  var c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(v, 0, 0, w, h);
  var q = 0.6, out = c.toDataURL('image/jpeg', q);
  while (out.length > 42000 && q > 0.25) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
  return out;
}

function submitPin(id) {
  if (K.camErr) { K.pin = ''; $('#kerr', K.el).textContent = K.camErr; return startCamera(), repaintDots(); }
  K.busy = true;
  var tries = 0;
  (function grab() {
    var photo = snapshot();
    if (!photo && tries++ < 12) return setTimeout(grab, 250);
    if (!photo) { K.busy = false; K.pin = ''; repaintDots(); return $('#kerr', K.el).textContent = 'تعذر تشغيل الكاميرا، أعد المحاولة'; }
    $('#kerr', K.el).textContent = 'جاري التسجيل…';
    callQuiet('submitProof', { roundId: K.round.id, nurseId: id, pin: K.pin, photo: photo }).then(function (res) {
      K.busy = false;
      if (!K.el) return;
      if (res.ok) {
        stopCamera();
        K.round.done = (K.round.done || []).concat([id]);
        K.el.className = 'okscreen';
        K.el.innerHTML = '<div class="tick">✓</div><h1>تم تسجيل حضورك</h1><p>' + esc(res.data.name) + '</p><p class="mute"><span class="ltr">' + esc(res.data.at.slice(11, 19)) + '</span></p>';
        return setTimeout(function () { K.pick = null; if (K.round && K.round.until > Date.now()) { kioskAlarm(); if (!K.muted && (K.round.done || []).length < K.round.people.length) startRing(K.round.id); } else kioskIdle(); pollKiosk(); }, 2200);
      }
      K.pin = ''; repaintDots();
      $('#kerr', K.el).textContent = res.error || 'تعذر التسجيل';
      if (/انتهت|أُلغيت|سبق/.test(res.error || '')) setTimeout(kioskBack, 2000);
    });
  })();
}
function repaintDots() { var d = $('#kdots', K.el); if (d) d.innerHTML = '<i></i><i></i><i></i><i></i>'; }

/* ========== البداية ========== */
function hideSplash() { $('#splash').classList.add('gone'); }
window.addEventListener('load', function () {
  S.token = store.get();
  var min = new Promise(function (r) { setTimeout(r, 900); });
  if (!S.token) return min.then(function () { showLogin(); hideSplash(); });
  Promise.all([call('me').then(function (m) { return m; }, function () { return null; }), min]).then(function (r) {
    if (r[0]) enter(r[0]); else { S.token = ''; showLogin(); }
    hideSplash();
  });
});
})();
