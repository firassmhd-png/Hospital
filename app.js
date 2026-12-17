(function () {
'use strict';

/* ========== أيقونات ========== */
var PATHS = {
  home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', cal:'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  inbox:'M4 4h16v16H4zM4 14h5l1 3h4l1-3h5', check:'M5 12l5 5L20 7', users:'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M16 4a4 4 0 010 7M18 14a7 7 0 014 7',
  user:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0', bell:'M6 9a6 6 0 1112 0c0 7 3 7 3 8H3c0-1 3-1 3-8M10 21h4',
  clip:'M8 4h8v3H8zM8 5H5v16h14V5h-3M9 14l2 2 4-4', plus:'M12 5v14M5 12h14', back:'M9 5l7 7-7 7', refresh:'M20 11a8 8 0 10-2 6M20 4v7h-7',
  send:'M21 3L3 10l7 3 3 7zM10 13l5-5', alarm:'M12 8v5l3 2M12 21a8 8 0 100-16 8 8 0 000 16zM4 5l3-2M20 5l-3-2', phone:'M7 2h10v20H7zM11 18h2', cog:'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-1-1-3h-4L9 7 7 8 5 7l-2 4 2 1v0l-2 1 2 4 2-1 2 1 1 3h4l1-3 2-1 2 1 2-4-2-1z',
  chart:'M4 20V10M10 20V4M16 20v-7M21 20H3', download:'M12 3v12M7 10l5 5 5-5M4 21h16', print:'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
  finger:'M12 11v3a7 7 0 01-1.2 4M8.6 7.6A4.5 4.5 0 0116.5 10v2.5M5.2 15.5A12 12 0 006 11a6 6 0 0111.4-2.6M8.6 19.5A10 10 0 009.5 15v-4a2.5 2.5 0 015 0v1.5M15.6 16.5a15 15 0 01-1.1 4M19 12v1a19 19 0 01-.5 4',
  lock:'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 017 0v3', spark:'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6'
};
function icon(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + PATHS[n] + '"/></svg>'; }

/* ========== حالة وأدوات ========== */
var S = { me: null, tab: 'home', token: '', ctx: {}, seq: 0, rev: 0, meRev: 0, viewKeys: {}, curKeys: null, editing: false, waitNext: false };
var CFG = window.APP_CONFIG || {};
var SHIFT_SHORT = { D: 'نهاري', N: 'ليلي', F: '24' };
var SHIFT_KEYS = ['D', 'N', 'F'];
var $ = function (q, r) { return (r || document).querySelector(q); };
var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var WD = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var WEEK = [6,0,1,2,3,4,5]; // الأسبوع يبدأ السبت
var HOSPITAL = 'مستشفى الطب الوقائي - طرابلس';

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
function loading(d) { busy = Math.max(0, busy + d); $('#bar').classList.toggle('on', busy > 0); }

/* ==========================================================================
   الاتصال بالخادم بسرعة:
   1. كل شاشة تُعرض فوراً من آخر نسخة محفوظة على الهاتف.
   2. القراءات التي تطلبها الشاشة تُجمع في طلب واحد للخادم (بدل 3 أو 4 طلبات).
   3. الخادم يعطي «رقم إصدار» يزيد عند أي تغيير. التطبيق يسأل عنه كل 20 ثانية (طلب خفيف جداً)،
      ولا يعيد جلب البيانات ويحدّث الشاشة إلا إذا تغيّر هذا الرقم.
   ========================================================================== */
var MEMO = {}, INFLIGHT = {}, QUEUE = [], READ_MODE = 'swr', MAX_AGE = 5 * 60000, flushTimer = 0;

/** لا ينتظر أي طلب أكثر من 40 ثانية: يظهر سبب واضح بدل بقاء التحميل للأبد */
function post(action, payload) {
  if (!CFG.apiUrl || /PASTE_DEPLOYMENT_ID/.test(CFG.apiUrl)) {
    return Promise.resolve({ ok: false, code: 'CFG', error: 'رابط الخادم غير مضبوط: ضع رابط /exec الخاص بك داخل الملف web/config.js ثم ارفعه من جديد' });
  }
  var ctl = window.AbortController ? new AbortController() : null, timedOut = false, timer = 0;
  var limit = new Promise(function (resolve, reject) {
    timer = setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); reject(new Error('timeout')); }, 40000);
  });
  var req = fetch(CFG.apiUrl, { method: 'POST', body: JSON.stringify({ action: action, payload: payload || {}, token: S.token }), signal: ctl ? ctl.signal : undefined })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  return Promise.race([req, limit])
    .catch(function (e) {
      return { ok: false, code: 'NET', error: timedOut ? 'الخادم لم يرد خلال 40 ثانية. تحقق من الإنترنت وأعد المحاولة'
        : (e && /HTTP|JSON|Unexpected/.test(String(e.message)) ? 'رد غير صالح من الخادم (تأكد من نشر إصدار جديد في Apps Script)' : 'تعذر الاتصال، تحقق من الإنترنت') };
    })
    .then(function (res) { clearTimeout(timer); return res; })
    .then(function (res) {
      res = res || { ok: false, error: 'لا يوجد رد من الخادم' };
      if (res.rev) noteRev(res.rev);
      return res;
    });
}
var callQuiet = post;   // بدون شريط تحميل ولا رسائل، للفحص الدوري

function noteRev(r) {
  r = Number(r) || 0;
  if (r > S.rev) { S.rev = r; return true; }
  return false;
}

function authLost() {
  store.set(''); S.token = ''; S.me = null; MEMO = {}; clearSaved();
  closeSheet();
  // هاتف القسم لا يعود لشاشة الدخول العادية أبداً: يبقى مقفلاً حتى يُدخَل حساب القسم من جديد
  if (deptDevice()) return kioskAuth();
  showLogin();
}

/** للعمليات (حفظ، اعتماد، رفض...) ولقراءات خاصة لا تُحفظ */
function call(action, payload) {
  loading(1);
  var before = S.rev;
  return post(action, payload).then(function (res) {
    loading(-1);
    if (S.rev > before) S.waitNext = true;   // عملية غيّرت البيانات: الشاشة التالية تنتظر النسخة الجديدة
    if (res.ok) return res.data;
    if (res.code === 'AUTH') authLost();
    toast(res.error, 'bad');
    throw res;
  });
}

function memoKey(a, p) { return a + '|' + JSON.stringify(p || {}); }

/** قراءة بيانات شاشة: فورية من الذاكرة، وتُحدَّث في الخلفية إذا تغيّر شيء في النظام */
function read(action, payload) {
  payload = payload || {};
  var k = memoKey(action, payload), e = MEMO[k];
  if (S.curKeys) S.curKeys[k] = 1;
  if (e) {
    var fresh = e.rev >= S.rev && Date.now() - e.t < MAX_AGE;
    if (fresh) return Promise.resolve(JSON.parse(e.json));
    if (READ_MODE === 'swr') { revalidate(k); return Promise.resolve(JSON.parse(e.json)); }
  }
  return fetchKey(k, action, payload, true);
}

function fetchKey(k, action, payload, visible) {
  if (!INFLIGHT[k]) {
    INFLIGHT[k] = new Promise(function (resolve, reject) {
      QUEUE.push({ k: k, a: action, p: payload, ok: resolve, no: reject, visible: visible });
      if (!flushTimer) flushTimer = setTimeout(flushQueue, 0);
    }).then(function (json) { delete INFLIGHT[k]; return json; }, function (err) { delete INFLIGHT[k]; throw err; });
  }
  return INFLIGHT[k].then(function (json) { return JSON.parse(json); });
}

function flushQueue() {
  flushTimer = 0;
  while (QUEUE.length) sendBatch(QUEUE.splice(0, 12));
}

function sendBatch(items) {
  var visible = items.some(function (i) { return i.visible; });
  if (visible) loading(1);
  var req = items.length === 1 ? post(items[0].a, items[0].p)
    : post('batch', { calls: items.map(function (i) { return [i.a, i.p]; }) });
  req.then(function (res) {
    if (visible) loading(-1);
    if (!res.ok) {
      if (res.code === 'AUTH') authLost();
      else if (visible) toast(res.error, 'bad');
      items.forEach(function (i) { i.no(res); });
      return;
    }
    var list = items.length === 1 ? [res] : res.data, shown = false;
    items.forEach(function (it, i) {
      var r = list[i] || { ok: false, error: 'لا يوجد رد من الخادم' };
      if (r.ok) {
        var json = JSON.stringify(r.data);
        MEMO[it.k] = { a: it.a, p: it.p, json: json, rev: Number(res.rev) || S.rev, t: Date.now() };
        it.ok(json);
      } else {
        if (it.visible && !shown) { shown = true; toast(r.error, 'bad'); }
        it.no(r);
      }
    });
    saveSoon();
  });
}

function revalidate(k) {
  var e = MEMO[k];
  if (!e || INFLIGHT[k]) return;
  var old = e.json;
  fetchKey(k, e.a, e.p, false).then(function () {
    if (MEMO[k] && MEMO[k].json !== old && S.viewKeys[k]) softRepaint();
  }, function () {});
}

/** تحديث صامت لبيانات الشاشة الحالية فقط إذا كانت أقدم من آخر تغيير */
function bgRefresh() {
  Object.keys(S.viewKeys).forEach(function (k) {
    if (MEMO[k] && MEMO[k].rev < S.rev) revalidate(k);
  });
}

function patchMemo(action, payload, fn) {
  var k = memoKey(action, payload);
  if (!MEMO[k]) return;
  var d = JSON.parse(MEMO[k].json);
  fn(d);
  MEMO[k].json = JSON.stringify(d);
}

var repaintTimer = 0;
/** يعيد رسم الشاشة بالبيانات الجديدة دون أن يمسح ما يكتبه المستخدم */
function softRepaint() {
  clearTimeout(repaintTimer);
  repaintTimer = setTimeout(function () {
    if (!S.me || !$('#view')) return;
    if ($('#sheet-root .veil')) { S.pendingRepaint = true; return; }
    if (S.editing) { S.pendingRepaint = true; return showFresh(true); }
    render(true);
  }, 80);
}
function showFresh(on) {
  var b = $('#fresh');
  if (!b) return;
  b.hidden = !on;
}

function pollRev() {
  if (!S.token || !S.me || document.hidden || S.me.user.role === 'dept') return;
  post('rev').then(function (res) {
    if (!res.ok || !S.me) return;
    noteRev(res.data);
    if (S.meRev < S.rev) refreshBadges();
    bgRefresh();
  });
}

/* حفظ آخر نسخة على الهاتف: يفتح التطبيق فوراً في المرة القادمة */
var saveTimer = 0;
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1000); }
function saveNow() {
  if (!S.me || !S.token) return;
  try {
    var data = JSON.stringify({ uid: S.me.user.id, me: S.me, meRev: S.meRev, rev: S.rev, at: Date.now(), memo: MEMO });
    if (data.length > 1800000) data = JSON.stringify({ uid: S.me.user.id, me: S.me, meRev: S.meRev, rev: S.rev, at: Date.now(), memo: {} });
    localStorage.setItem('nurse_cache', data);
  } catch (e) {}
}
function loadSaved() { try { return JSON.parse(localStorage.getItem('nurse_cache') || 'null'); } catch (e) { return null; } }
function clearSaved() { try { localStorage.removeItem('nurse_cache'); } catch (e) {} }

/** يقفل الزر أثناء التنفيذ */
function run(btn, promiseFn) {
  if (btn) btn.classList.add('loading');
  return promiseFn().catch(function (e) { if (e && e.stack) console.error(e); })
    .then(function () { if (btn) btn.classList.remove('loading'); });
}

/* لوحة المفاتيح: الشاشة تتقلص لمساحة ما فوق لوحة المفاتيح، والخانة التي يُكتب فيها تنتقل للوسط دائماً */
(function () {
  var vv = window.visualViewport, root = document.documentElement;
  function fit() { root.style.setProperty('--vvh', Math.round(vv.height) + 'px'); }
  if (vv) { vv.addEventListener('resize', fit); fit(); }
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    [300, 700].forEach(function (ms) {
      setTimeout(function () { if (document.activeElement === t) try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) {} }, ms);
    });
  });
})();

function toast(msg, type) {
  if (!msg) return;
  var t = document.createElement('div');
  t.className = 'toast ' + (type || '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(function () { t.style.opacity = 0; setTimeout(function () { t.remove(); }, 300); }, 3400);
}

/* ==========================================================================
   الأصوات: تُولَّد داخل التطبيق (بدون ملفات خارجية)
   notify = نغمة الإشعارات المميزة (ثلاث نغمات صاعدة مرتين ثم نغمة ختامية عالية)
   alarm  = صفارة إنذار وضع القسم (نغمتان متناوبتان صاعدتان، تُسمع من بعيد)
   ========================================================================== */
var SND = (function () {
  var RATE = 22050, urls = {}, NAMES = { notify: 'nurse-alert.wav', alarm: 'nurse-alarm.wav' };
  /** موجة غنية بالتوافقيات الفردية: أعلى وأوضح بكثير من الموجة الجيبية البسيطة */
  function rich(ph) { return Math.sin(ph) + 0.45 * Math.sin(3 * ph) + 0.25 * Math.sin(5 * ph) + 0.12 * Math.sin(7 * ph); }
  function tone(buf, start, dur, f0, f1, decay) {
    var a = Math.floor(start * RATE), n = Math.floor(dur * RATE), ph = 0;
    for (var i = 0; i < n && a + i < buf.length; i++) {
      var t = i / RATE, f = f0 + (f1 - f0) * (t / dur);
      ph += 2 * Math.PI * f / RATE;
      var env = Math.min(1, t / 0.005) * Math.min(1, (dur - t) / 0.012);
      if (decay) env *= Math.exp(-t * decay);
      buf[a + i] += env * rich(ph);
    }
  }
  function build(kind) {
    var buf;
    if (kind === 'alarm') {
      buf = new Float32Array(Math.round(1.6 * RATE));
      for (var k = 0; k < 4; k++) k % 2 ? tone(buf, k * 0.4, 0.4, 740, 800) : tone(buf, k * 0.4, 0.4, 1046, 1175);
    } else {
      buf = new Float32Array(Math.round(1.6 * RATE));
      [[0, 784], [0.12, 988], [0.24, 1319], [0.46, 784], [0.58, 988], [0.7, 1319]].forEach(function (s) { tone(buf, s[0], 0.17, s[1], s[1], 7); });
      tone(buf, 0.9, 0.65, 1568, 1568, 4);
    }
    // تكبير ثم ضغط ناعم: أعلى صوت ممكن دون تشويه
    var peak = 0, i;
    for (i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]));
    var g = peak ? 1 / peak : 1, k2 = 2.4, norm = Math.tanh(k2);
    for (i = 0; i < buf.length; i++) buf[i] = Math.tanh(k2 * buf[i] * g) / norm * 0.98;
    return wav(buf);
  }
  function wav(buf) {
    var n = buf.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
    var str = function (o, s) { for (var j = 0; j < s.length; j++) v.setUint8(o + j, s.charCodeAt(j)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    for (var j = 0; j < n; j++) v.setInt16(44 + j * 2, Math.max(-1, Math.min(1, buf[j])) * 32767, true);
    return new Blob([ab], { type: 'audio/wav' });
  }
  function url(kind) { return urls[kind] || (urls[kind] = URL.createObjectURL(build(kind))); }
  var last = 0;
  return {
    url: url,
    /** يُشغَّل مرة واحدة (لا يتكرر أكثر من مرة كل ثانيتين) */
    play: function (kind) {
      if (Date.now() - last < 2000) return;
      last = Date.now();
      try { var a = new Audio(url(kind)); a.volume = 1; a.play().catch(function () {}); } catch (e) {}
    },
    /** تنزيل النغمة إلى الهاتف لاختيارها كنغمة إشعارات التطبيق من إعدادات الهاتف */
    download: function (kind) {
      var a = document.createElement('a');
      a.href = url(kind); a.download = NAMES[kind];
      document.body.appendChild(a); a.click(); a.remove();
      toast('تم تنزيل النغمة ' + NAMES[kind], 'ok');
    }
  };
})();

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
  setTimeout(function () {
    v.remove();
    if (S.pendingRepaint && !S.editing && !$('#sheet-root .veil')) { S.pendingRepaint = false; render(true); }
  }, 180);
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
  if (res.dept) {
    // حساب هاتف القسم: يُدخله المدير بنفسه على هاتف القسم، فلا يُرسل لأحد
    openSheet('<h2>بيانات حساب هاتف القسم</h2><p class="mute">' + esc(u.label || u.name) + ' — تظهر مرة واحدة فقط. احتفظ بها لدى الإدارة ولا تعطها لأحد في القسم.</p>' +
      '<label class="f">اسم الدخول</label><div class="creds ltr">' + esc(u.login) + '</div>' +
      '<label class="f">كلمة مرور القسم</label><div class="creds ltr">' + esc(res.password) + '</div>' +
      '<p class="note">سجّل الدخول بهذه البيانات على هاتف القسم، فيعمل وضع القسم فوراً ولا يمكن الخروج منه إلا بكلمة المرور هذه أو من حسابك.</p>' +
      '<div class="actions"><button class="btn soft" data-x>تم، حفظتها</button></div>',
      function (el) { $('[data-x]', el).onclick = function () { closeSheet(); render(true); }; }, true);
    return;
  }
  var text = 'بيانات الدخول إلى نظام جداول التمريض\nاسم الدخول: ' + u.login + '\nكلمة المرور المؤقتة: ' + res.password;
  openSheet('<h2>تم صرف كلمة المرور</h2><p class="mute">' + esc(u.name) + ' — تظهر مرة واحدة فقط، أرسلها الآن.</p>' +
    '<label class="f">اسم الدخول</label><div class="creds">' + esc(u.login) + '</div>' +
    '<label class="f">كلمة المرور المؤقتة</label><div class="creds">' + esc(res.password) + '</div>' +
    '<a class="btn green block" target="_blank" rel="noopener" href="' + esc(waLink(u.login, text)) + '">' + icon('send') + 'إرسال عبر واتساب</a>' +
    '<div class="actions"><button class="btn soft" data-x>تم</button></div>',
    function (el) { $('[data-x]', el).onclick = function () { closeSheet(); render(true); }; }, true);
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
  navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data !== 'push') return;
    if (K.el) return pollKiosk();   // هاتف القسم: الإنذار يُعرض فوراً دون انتظار الفحص التالي
    refreshBadges();                // غيره: يُحدَّث عدد الإشعارات وتُسمع النغمة المميزة
  });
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
  if (!pushOn() && !prefs.get()) html += '<div class="card setup"><div class="row"><div class="avatar warmth">' + icon('bell') + '</div><div class="grow"><b>إشعارات الهاتف غير مفعلة</b><p class="mute">تصلك الجداول والرسائل حتى والتطبيق مغلق.</p></div></div>' +
    '<div class="actions"><button class="btn" data-push>' + icon('bell') + 'تفعيل الإشعارات</button></div></div>';
  return html + installButton('soft');
}
function bindSetup(v) {
  var p = $('[data-push]', v);
  if (p) p.onclick = function () { run(p, enablePush); };
  var i = $('[data-install]', v);
  if (i) i.onclick = install;
}

/* ==========================================================================
   البصمة (WebAuthn): البصمة لا تغادر الهاتف. الهاتف يتحقق من الإصبع ويوقّع رقماً من الخادم.
   ========================================================================== */
var bioSupported = !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && window.isSecureContext);
var bioPlatform = null;
function bioAvailable() {
  if (!bioSupported) return Promise.resolve(false);
  if (bioPlatform !== null) return Promise.resolve(bioPlatform);
  var f = PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable;
  return (f ? f.call(PublicKeyCredential) : Promise.resolve(false)).then(function (v) { bioPlatform = !!v; return bioPlatform; }, function () { return false; });
}
function b64uToBytes(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); });
}
function bytesToB64u(buf) {
  var b = new Uint8Array(buf), s = '';
  for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function bioCreate(o) {
  return navigator.credentials.create({ publicKey: {
    rp: { name: o.rpName },
    user: { id: b64uToBytes(o.userHandle), name: o.name, displayName: o.displayName },
    challenge: b64uToBytes(o.challenge),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged', requireResidentKey: false },
    excludeCredentials: (o.exclude || []).map(function (id) { return { type: 'public-key', id: b64uToBytes(id) }; }),
    timeout: 60000, attestation: 'none'
  } }).then(function (c) {
    return { credId: bytesToB64u(c.rawId), clientData: bytesToB64u(c.response.clientDataJSON), attestation: bytesToB64u(c.response.attestationObject) };
  });
}
function bioGet(challenge, ids) {
  return navigator.credentials.get({ publicKey: {
    challenge: b64uToBytes(challenge),
    allowCredentials: ids.map(function (id) { return { type: 'public-key', id: b64uToBytes(id), transports: ['internal'] }; }),
    userVerification: 'required', timeout: 60000
  } }).then(function (a) {
    return { credId: bytesToB64u(a.rawId), clientData: bytesToB64u(a.response.clientDataJSON),
             authData: bytesToB64u(a.response.authenticatorData), signature: bytesToB64u(a.response.signature) };
  });
}
function bioError(e) {
  var n = e && e.name;
  if (n === 'NotAllowedError') return 'أُلغي التحقق بالبصمة أو انتهت مهلته. اضغط مرة أخرى';
  if (n === 'InvalidStateError') return 'هذه البصمة مسجلة مسبقاً على هذا الهاتف';
  if (n === 'NotSupportedError') return 'هذا الهاتف لا يدعم البصمة في المتصفح';
  if (n === 'SecurityError') return 'البصمة تعمل فقط من رابط التطبيق الرسمي (https)';
  return (e && (e.error || e.message)) || 'تعذر التحقق بالبصمة';
}
/** يُجلب رقم التحدي مسبقاً حتى تُطلب البصمة فور لمسة المستخدم (شرط Safari) */
function prefetch(action, payload) {
  var st = { at: Date.now(), res: null };
  st.p = post(action, payload).then(function (r) { st.res = r; return r; });
  return st;
}
function ready(st) { return st && st.res && st.res.ok && Date.now() - st.at < 240000; }

var BIO_KEY = 'nurse_bio_login';
function bioLocal() { try { return JSON.parse(localStorage.getItem(BIO_KEY) || 'null'); } catch (e) { return null; } }
function setBioLocal(v) { try { v ? localStorage.setItem(BIO_KEY, JSON.stringify(v)) : localStorage.removeItem(BIO_KEY); } catch (e) {} }

/* ========== هاتف القسم: تعليم الجهاز، وبصمة محلية لكلمة مرور القسم ========== */
var DEPT_KEY = 'nurse_dept_device', DEPT_PW = 'nurse_dept_pw';
/** يبقى الهاتف «هاتف قسم» حتى يُسجَّل الخروج من لوحته المفتوحة، فلا تظهر عليه شاشة الدخول العادية */
function deptDevice() { try { return JSON.parse(localStorage.getItem(DEPT_KEY) || 'null'); } catch (e) { return null; } }
function setDeptDevice(v) { try { v ? localStorage.setItem(DEPT_KEY, JSON.stringify(v)) : localStorage.removeItem(DEPT_KEY); } catch (e) {} }

function hexOf(buf) { return [].map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
/** PBKDF2: لفتح اللوحة بكلمة مرور القسم حتى لو انقطع الإنترنت. كلمة المرور نفسها لا تُحفظ */
function pwDigest(pw, salt) {
  var enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']).then(function (k) {
    return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256);
  }).then(hexOf);
}
function rememberDeptPw(pw) {
  if (!window.crypto || !crypto.subtle || !pw) return;
  var salt = hexOf(crypto.getRandomValues(new Uint8Array(16)));
  pwDigest(pw, salt).then(function (h) { try { localStorage.setItem(DEPT_PW, JSON.stringify({ s: salt, h: h })); } catch (e) {} }, function () {});
}
function checkDeptPwOffline(pw) {
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(DEPT_PW) || 'null'); } catch (e) {}
  if (!saved || !window.crypto || !crypto.subtle) return Promise.resolve(false);
  return pwDigest(pw, saved.s).then(function (h) { return h === saved.h; }, function () { return false; });
}

/* ========== الدخول ========== */
function loginDone(r, password) {
  S.token = r.token; store.set(r.token);
  MEMO = {}; clearSaved();
  S.meRev = S.rev;
  if (r.me.user.role === 'dept') {
    setDeptDevice({ login: r.me.user.login, name: r.me.user.label || r.me.user.name });
    rememberDeptPw(password);
  }
  try { enter(r.me); }
  catch (e) { console.error(e); toast('خطأ في فتح الحساب: ' + (e && e.message), 'bad'); }
}
/* أي خطأ غير متوقع يظهر للمستخدم برسالة بدل أن يتوقف التطبيق بصمت */
window.addEventListener('error', function (e) { if (e && e.message) toast('خطأ في التطبيق: ' + e.message, 'bad'); });
window.addEventListener('unhandledrejection', function (e) {
  var r = e && e.reason;
  if (r && r.stack) toast('خطأ في التطبيق: ' + r.message, 'bad');
});

function showLogin() {
  clearInterval(S.poll);
  if (deptDevice()) return kioskAuth();
  var local = bioLocal();
  $('#app').innerHTML = '<div class="login"><div class="head"><div class="logo3d"><img src="icons/logo.png" alt="" width="120" height="120"></div><h1>' + HOSPITAL + '</h1><p>جداول التمريض · الإدارة · المشرفون · التمريض</p></div>' +
    '<form><h2 class="login-title">تسجيل الدخول</h2>' +
    (local ? '<button type="button" class="btn bio-btn block" id="bioGo" hidden>' + icon('finger') + '<span>الدخول بالبصمة<small>' + esc(local.name) + '</small></span></button><div class="or" id="bioOr" hidden><span>أو بكلمة المرور</span></div>' : '') +
    '<label class="f">رقم الهاتف أو اسم المستخدم<input name="login" autocomplete="username" required value="' + esc(local ? local.login : '') + '"></label>' +
    '<label class="f">كلمة المرور<input name="password" type="password" autocomplete="current-password" required></label>' +
    '<button class="btn block" style="margin-bottom:10px">تسجيل الدخول</button>' + installButton('soft') + '</form></div>';
  var form = $('form');
  bindSetup(form);
  form.onsubmit = function (e) {
    e.preventDefault();
    var btn = $('button:not([type])', form);
    var pw = form.password.value;
    run(btn, function () {
      return call('login', { login: form.login.value, password: pw }).then(function (r) { loginDone(r, pw); });
    });
  };
  if (!local) return;
  bioAvailable().then(function (ok) {
    var b = $('#bioGo');
    if (!ok || !b) return;
    b.hidden = false; $('#bioOr').hidden = false;
    var st = prefetch('bioLoginStart', { credId: local.credId });
    var forget = function (res) {
      if (res && res.code === 'BIO_UNKNOWN') { setBioLocal(null); toast(res.error, 'bad'); showLogin(); return true; }
    };
    st.p.then(forget);
    b.onclick = function () {
      var go = function (ch) {
        st = null;
        return bioGet(ch, [local.credId]).then(function (a) { return call('bioLogin', a); }).then(loginDone, function (e) {
          if (!e || !e.error) toast(bioError(e), 'bad');
          st = prefetch('bioLoginStart', { credId: local.credId });
          st.p.then(forget);
        });
      };
      if (ready(st)) return run(b, function () { return go(st.res.data.challenge); });
      run(b, function () {
        return post('bioLoginStart', { credId: local.credId }).then(function (res) {
          if (forget(res)) return;
          if (!res.ok) return toast(res.error, 'bad');
          return go(res.data.challenge);
        });
      });
    };
  });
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
  admin:      [['home','الرئيسية','home'], ['requests','الاعتمادات','check'], ['roster','الجداول','cal'], ['reports','التقارير','chart'], ['sups','المشرفون','users'], ['account','المزيد','cog']]
};
var ROLE = { admin: 'الإدارة العامة', supervisor: 'مشرف', nurse: 'تمريض', dept: 'هاتف القسم' };
var SHARED_VIEWS = { alerts: 1, account: 1, reports: 1 };

function enter(me) {
  if (me.user.role === 'dept') return enterDept(me);
  try { localStorage.removeItem('nurse_kiosk'); } catch (e) {}   // وضع القسم القديم داخل حساب المشرف أُلغي
  S.me = me; S.tab = 'home';
  S.ctx = { month: me.window.targetMonth, date: me.window.today, filter: 'wait', seg: 'list', attendSeg: 'day',
    rosterSeg: 'cal', capShift: 'D', reportMonth: me.window.currentMonth,
    rType: 'approved', rMonth: me.window.currentMonth, rSup: '',
    rPeriod: 'month', rFrom: me.window.currentMonth + '-01', rTo: me.window.today, rNurse: '', supSeg: 'list' };
  shell();
  if (me.user.mustChange) { $('#view').innerHTML = ''; return passwordSheet(true); }
  render();
  saveSoon();
  clearInterval(S.poll);
  S.poll = setInterval(pollRev, 20000);
  if (pushOn() && me.pushKey) syncPush().catch(function (e) { console.error(e); });
}

/** حساب القسم: لا واجهة غير وضع القسم */
function enterDept(me) {
  S.me = me;
  clearInterval(S.poll);
  closeSheet();
  $('#app').innerHTML = '';
  setDeptDevice({ login: me.user.login, name: me.user.label || me.user.name });
  saveSoon();
  openKiosk();
  if (pushOn() && me.pushKey) syncPush().catch(function (e) { console.error(e); });
}

function shell() {
  var u = S.me.user;
  $('#app').innerHTML = '<header class="top"><img class="brand" src="icons/logo.png" alt="" width="44" height="44">' +
    '<div class="who"><small class="hosp">' + HOSPITAL + '</small><b>' + esc(u.name) + '</b><small>' + esc(ROLE[u.role]) + (u.label ? ' · ' + esc(u.label) : '') + '</small></div>' +
    '<button class="icon-btn" id="reload" aria-label="تحديث">' + icon('refresh') + '</button>' +
    '<button class="icon-btn" id="bell" aria-label="الإشعارات">' + icon('bell') + '</button></header>' +
    '<main id="view"></main><button id="fresh" class="fresh" hidden>' + icon('refresh') + 'توجد تحديثات جديدة — اضغط للعرض</button><nav class="n' + TABS[u.role].length + '">' + TABS[u.role].map(function (t) {
      return '<button data-tab="' + t[0] + '"><span class="pill">' + icon(t[2]) + '</span>' + t[1] + '</button>';
    }).join('') + '</nav>';
  document.querySelectorAll('nav button').forEach(function (b) { b.onclick = function () { go(b.dataset.tab); }; });
  $('#bell').onclick = function () { go('alerts'); };
  $('#reload').onclick = function () {
    var b = this;
    b.classList.add('spin');
    Object.keys(MEMO).forEach(function (k) { MEMO[k].rev = 0; });
    S.waitNext = true;
    refreshBadges(); render(true);
    setTimeout(function () { b.classList.remove('spin'); }, 700);
  };
  $('#fresh').onclick = function () { S.editing = false; render(true); };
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
  if (S.me.unread && $('#bell')) {
    var html = '<span class="badge">' + S.me.unread + '</span>';
    $('#bell').insertAdjacentHTML('beforeend', html);
    var nb = $('nav [data-tab="alerts"]');
    if (nb) nb.insertAdjacentHTML('beforeend', html);
  }
}

function refreshBadges() {
  if (!S.token || !S.me || S.me.user.role === 'dept') return;
  post('me').then(function (res) {
    if (!S.me) return;
    if (!res.ok) { if (res.code === 'AUTH') authLost(); return; }
    applyMe(res.data, Number(res.rev) || 0);
  });
}

/** يطبق نسخة جديدة من بيانات الحساب دون مقاطعة المستخدم */
function applyMe(me, rev) {
  var old = S.me, more = me.unread > old.unread;
  var who = function (m) { return [m.user.role, m.user.name, m.user.label].join('|'); };
  var winChanged = JSON.stringify(me.window) !== JSON.stringify(old.window) || me.firstTime !== old.firstTime;
  S.me = me; S.meRev = Math.max(S.meRev, rev);
  saveSoon();
  if (who(me) !== who(old)) {
    if (me.user.role !== old.user.role) return enter(me);
    shell(); render(true); return;
  }
  paintNav();
  if (more) { toast('لديك إشعار جديد', 'ok'); SND.play('notify'); }
  if (winChanged) softRepaint();
}

/** still = إعادة رسم بدون حركة */
function render(still) {
  var view = $('#view');
  if (!view) return;
  var seq = ++S.seq;
  S.editing = false; S.pendingRepaint = false; showFresh(false);
  view.classList.toggle('still', !!still);
  if (!still) { view.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; view.scrollTop = 0; }
  var key = SHARED_VIEWS[S.tab] ? S.tab : S.me.user.role + '.' + S.tab;
  var keys = S.curKeys = {};
  READ_MODE = still || S.waitNext ? 'wait' : 'swr';
  S.waitNext = false;
  try {
    VIEWS[key](function (html, bind) {
      if (seq !== S.seq || !$('#view')) return;
      view.innerHTML = html;
      if (bind) bind(view);
    });
  } finally {
    READ_MODE = 'swr';
    S.curKeys = null;
  }
  S.viewKeys = keys;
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
function quick(attr, ic, title, sub, cls) {
  return '<button class="quick ' + (cls || '') + '" ' + attr + '><span class="qi">' + icon(ic) + '</span><span class="grow"><b>' + title + '</b>' +
    (sub ? '<small>' + sub + '</small>' : '') + '</span>' + icon('back').replace('M9 5l7 7-7 7', 'M15 5l-7 7 7 7') + '</button>';
}

/* ========== شاشات مشتركة ========== */
var VIEWS = {};

VIEWS.alerts = function (paint) {
  read('notifications').then(function (list) {
    paint('<div class="title-row"><h2>الإشعارات</h2><span class="mute">' + list.length + '</span></div>' + (list.length ? list.map(function (n) {
      var c = n.type === 'reject' ? 'bad' : n.type === 'approve' ? 'ok' : n.type === 'message' ? 'warn' : n.type === 'alarm' ? 'bad' : '';
      return '<div class="card notif ' + (n.read ? '' : 'unread') + '"><div class="between"><b>' + esc(n.title) + '</b>' + (n.read ? '' : '<span class="chip ' + c + '">جديد</span>') +
        '</div><p class="note ' + c + '">' + esc(n.body) + '</p><p class="mute"><span class="ltr">' + esc(n.at.slice(0, 16)) + '</span></p></div>';
    }).join('') : empty('لا توجد إشعارات بعد', 'bell')));
    if (S.me.unread) call('markRead').then(function () {
      S.me.unread = 0; paintNav();
      patchMemo('notifications', {}, function (l) { l.forEach(function (n) { n.read = true; }); });
    });
  });
};

VIEWS.account = function (paint) {
  if (S.me.user.role !== 'nurse') return accountView(paint, '');
  if (S.me.pin) return accountView(paint, S.me.pin);
  call('myPin').then(function (r) { S.me.pin = r.pin; accountView(paint, r.pin); });
};

function accountView(paint, pin) {
  var u = S.me.user, admin = u.role === 'admin', w = S.me.window, local = bioLocal();
  var bioHere = !!(local && local.uid === u.id);
  var html = '<div class="card profile"><div class="row"><div class="avatar big">' + esc(u.name.charAt(0)) + '</div><div class="grow"><b>' + esc(u.name) +
    '</b><p class="mute">' + esc(u.title) + ' · <span class="ltr">' + esc(u.login) + '</span></p>' +
    (S.me.supervisorName ? '<p class="mute">المشرف: ' + esc(S.me.supervisorName) + '</p>' : '') + '</div></div></div>';
  if (pin) html += '<div class="card"><b>رمز إثبات الحضور (PIN)</b><p class="mute">يُطلب منك عند الإثبات المفاجئ للحضور على هاتف القسم. لا تعطه لأحد.</p><div class="creds ltr" style="letter-spacing:.4em">' + esc(pin) + '</div>' +
    (u.proofMode === 'finger' ? '<p class="note ok">' + icon('finger') + ' إثبات حضورك يتم بالبصمة ورمز PIN، دون تصوير الوجه.</p>' : '') + '</div>';
  html += '<div class="card between"><div><b>إشعارات هذا الهاتف</b><p class="mute">' + (pushOn() ? 'مفعلة، وتصل حتى بعد تسجيل الخروج' : 'غير مفعلة') +
    '</p></div><button class="switch ' + (pushOn() ? 'on' : '') + '" id="pushSw" aria-label="إشعارات الهاتف"></button></div>' +
    (pushOn() ? '<button class="btn soft block" id="pushTest" style="margin-bottom:10px">' + icon('bell') + 'إرسال إشعار تجريبي لهذا الهاتف</button>' : '') +
    toneCard() +
    '<div class="card between" id="bioCard" hidden><div><b>' + icon('finger') + ' الدخول بالبصمة</b><p class="mute">' +
    (bioHere ? 'مفعّل على هذا الهاتف. لن تحتاج لكتابة كلمة المرور.' : 'ادخل ببصمة إصبعك بدل كلمة المرور على هذا الهاتف.') +
    '</p></div><button class="switch ' + (bioHere ? 'on' : '') + '" id="bioSw" aria-label="الدخول بالبصمة"></button></div>' + installButton('soft');
  if (admin) {
    html += '<div class="card"><h2>فترة تسجيل التمريض</h2><label class="f" style="margin-top:12px">تفتح قبل نهاية الشهر بعدد أيام' +
      '<input id="wdays" type="number" min="1" max="28" value="' + w.windowDays + '"></label>' +
      '<div class="between"><div><b>فتح استثنائي الآن</b><p class="mute">يبقى حتى نهاية الشهر الحالي</p></div><button class="switch ' + (w.forced ? 'on' : '') + '" id="force" aria-label="فتح استثنائي"></button></div>' +
      '<div class="actions"><button class="btn" id="saveSet">حفظ الإعدادات</button></div></div>' +
      quick('data-go="absences"', 'clip', 'تقرير الغياب', 'غياب الشهر الحالي') +
      quick('data-go="audit"', 'inbox', 'سجل العمليات', 'آخر 120 عملية');
  }
  html += '<button class="btn soft block" id="pw" style="margin:4px 0 10px">' + icon('lock') + 'تغيير كلمة المرور</button>' +
    '<button class="btn danger block" id="out">تسجيل الخروج</button><p class="mute center" style="margin-top:14px">' + HOSPITAL + '</p>';
  paint(html, function (v) {
    $('#pw', v).onclick = function () { passwordSheet(false); };
    $('#pushSw', v).onclick = function () { pushOn() ? disablePush() : enablePush(); };
    var pt = $('#pushTest', v);
    if (pt) pt.onclick = function () { run(pt, testPush); };
    bindTone(v);
    bindSetup(v);
    bindBioLogin(v, bioHere);
    $('#out', v).onclick = function () {
      confirmSheet('تسجيل الخروج', 'هل تريد الخروج من حسابك؟', 'خروج', function () {
        return call('logout').then(function () { S.token = ''; S.me = null; MEMO = {}; clearSaved(); store.set(''); showLogin(); });
      }, true);
    };
    if (!admin) return;
    $('#force', v).onclick = function () { this.classList.toggle('on'); S.editing = true; };
    $('#wdays', v).oninput = function () { S.editing = true; };
    $('#saveSet', v).onclick = function () {
      var b = this;
      run(b, function () {
        return call('saveSettings', { windowDays: Number($('#wdays', v).value), forceOpen: $('#force', v).classList.contains('on') })
          .then(function (win) { S.me.window = win; S.editing = false; toast('تم حفظ الإعدادات', 'ok'); });
      });
    };
    on(v, 'go', function (where) { where === 'audit' ? auditSheet() : absenceSheet(); });
  });
}

/**
 * نغمة الإشعارات المميزة.
 * داخل التطبيق تُسمع تلقائياً مع كل إشعار جديد. وللإشعارات والتطبيق مغلق: أندرويد لا يسمح لأي موقع أو تطبيق ويب
 * بتغيير نغمة إشعاراته برمجياً، لذلك تُنزَّل النغمة إلى الهاتف وتُختار مرة واحدة من إعداداته.
 */
function toneCard() {
  return '<div class="card tone-card"><div class="row"><div class="avatar warmth">' + icon('bell') + '</div><div class="grow"><b>نغمة الإشعارات المميزة</b>' +
    '<p class="mute">نغمة عالية وواضحة تُسمع مع كل إشعار داخل التطبيق.</p></div></div>' +
    '<div class="actions"><button class="btn soft sm" data-tone="play">' + icon('bell') + 'استماع</button>' +
    '<button class="btn sm" data-tone="get">' + icon('download') + 'تنزيلها إلى الهاتف</button></div>' +
    '<details class="howto"><summary>اجعلها نغمة إشعارات التطبيق والهاتف مقفل (مرة واحدة)</summary>' +
    '<p class="note">١. اضغط «تنزيلها إلى الهاتف».<br>٢. انقل الملف <b class="ltr">nurse-alert.wav</b> من «التنزيلات» إلى مجلد <b>Notifications</b> (بتطبيق الملفات).<br>' +
    '٣. الإعدادات ← التطبيقات ← <b>جداول التمريض</b> (أو Chrome) ← الإشعارات ← اضغط نوع الإشعارات ← الصوت ← اختر <b>nurse-alert</b>.<br>' +
    '٤. في نفس الصفحة: اجعل الأهمية «عاجلة / صوت ونافذة منبثقة»، وفعّل «تجاوز وضع عدم الإزعاج» إن وُجد.</p></details></div>';
}
function bindTone(v) {
  on(v, 'tone', function (what) { what === 'get' ? SND.download('notify') : SND.play('notify'); });
}

/** تفعيل أو إيقاف الدخول بالبصمة على هذا الهاتف */
function bindBioLogin(v, bioHere) {
  bioAvailable().then(function (ok) {
    var card = $('#bioCard', v);
    if (!ok || !card) return;
    card.hidden = false;
    var st = bioHere ? null : prefetch('bioRegisterStart', { purpose: 'login' });
    var sw = $('#bioSw', v);
    sw.onclick = function () {
      if (bioHere) {
        return confirmSheet('إيقاف الدخول بالبصمة', 'ستحتاج لكلمة المرور عند الدخول من هذا الهاتف.', 'إيقاف', function () {
          var local = bioLocal();
          return call('bioRemove', { purpose: 'login', credId: local ? local.credId : '' }).then(function () {
            setBioLocal(null); toast('أوقف الدخول بالبصمة', 'ok'); render(true);
          });
        }, true);
      }
      var create = function (opt) {
        return bioCreate(opt).then(function (data) {
          return call('bioRegister', data).then(function (r) {
            setBioLocal({ credId: r.credId, uid: S.me.user.id, name: S.me.user.name, login: S.me.user.login });
            toast('تم تفعيل الدخول بالبصمة على هذا الهاتف', 'ok');
            render(true);
          });
        }, function (e) { toast(bioError(e), 'bad'); st = prefetch('bioRegisterStart', { purpose: 'login' }); });
      };
      if (ready(st)) { var o = st.res.data; st = null; return run(sw, function () { return create(o); }); }
      run(sw, function () { return call('bioRegisterStart', { purpose: 'login' }).then(create); });
    };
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
  read('absences', { month: m }).then(function (list) {
    openSheet('<h2>غياب ' + mName(m) + ' (' + list.length + ')</h2>' + (list.length ? list.map(function (a) {
      return '<div class="note bad"><b>' + esc(a.name) + '</b> · <span class="ltr">' + esc(a.date) + '</span><br>' +
        esc(a.specialty) + ' — المشرف: ' + esc(a.supervisorName) + (a.note ? '<br>' + esc(a.note) : '') + '</div>';
    }).join('') : empty('لا يوجد غياب مسجل', 'check')));
  });
}

/* ========== الممرض ========== */
VIEWS['nurse.home'] = function (paint) {
  var w = S.me.window;
  Promise.all([read('schedules', {}), read('monthReport', { month: w.currentMonth })]).then(function (r) {
    var all = r[0], rep = r[1];
    var next = all.filter(function (s) { return s.month === w.targetMonth; })[0];
    var fix = all.filter(function (s) { return s.status === 'RETURNED' || s.status === 'SUP_REJECTED'; })[0];
    var cur = all.filter(function (s) { return s.month === w.currentMonth && (s.status === 'PUBLISHED'); })[0];
    var first = S.me.firstTime && !all.length, curAny = all.filter(function (s) { return s.month === w.currentMonth; })[0];
    var html = '';
    if (first && !curAny) html += '<div class="card accent"><b>' + icon('spark') + ' جدولك الأول</b><p class="mute">مسموح لك <b>مرة واحدة فقط</b> بإرسال جدولك الأول في أي وقت، لبقية ' + mName(w.currentMonth) +
      ' أو للشهر القادم. بعد إرساله يُقفل الإرسال، ولا يُفتح إلا في آخر ' + w.windowDays + ' أيام من كل شهر للشهر الجديد.</p><div class="actions"><button class="btn" data-month="' + w.currentMonth + '">سجّل أيام هذا الشهر</button></div></div>';
    var open = w.open || first;
    html += '<div class="card hero"><p>' + (open ? 'التسجيل مفتوح لشهر' : 'التسجيل لشهر') + '</p><div class="big">' + mName(w.targetMonth) + '</div><p>' +
      (open ? 'متبقي ' + (w.daysLeft + 1) + ' يوم (شاملاً اليوم)' : icon('lock') + ' مقفل الآن — يفتح بعد ' + w.daysUntilOpen + ' يوم، بتاريخ ' + w.opensDay + ' من هذا الشهر') + '</p>' +
      '<button class="btn" data-month="' + w.targetMonth + '">' + icon('cal') + (next ? 'عرض جدولي' : open ? 'سجّل أيام عملي' : 'استعراض التقويم') + '</button></div>';
    if (fix) html += '<div class="card"><div class="between"><b>يحتاج تعديلاً: ' + mName(fix.month) + '</b>' + chip(fix) + '</div><p class="note bad">' +
      esc(fix.rejectedBy) + ': ' + esc(fix.rejectReason) + '</p><div class="actions"><button class="btn" data-month="' + fix.month + '">تعديل الأيام</button></div></div>';
    if (next && next !== fix) html += '<div class="card"><div class="between"><b>طلب ' + mName(next.month) + '</b>' + chip(next) + '</div>' + steps(next) + '</div>';
    if (curAny && curAny !== fix && curAny !== cur) html += '<div class="card"><div class="between"><b>طلب ' + mName(curAny.month) + '</b>' + chip(curAny) + '</div>' + steps(curAny) + '</div>';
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
  read('monthData', { month: month }).then(function (d) {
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
        S.editing = true;
        if (navigator.vibrate) navigator.vibrate(12);
        draw(v);
      });
    }

    var noCap = SHIFT_KEYS.every(function (k) { return d.capacity[k].every(function (c) { return !c; }); });
    var html = monthSwitch() +
      (s ? '<div class="card"><div class="between"><b>حالة الطلب</b>' + chip(s) + '</div>' + steps(s) +
        (s.rejectReason ? '<p class="note bad">سبب الرفض (' + esc(s.rejectedBy) + '): ' + esc(s.rejectReason) + '</p>' : '') + '</div>' : '') +
      (d.firstTime ? '<p class="note ok" style="margin:0 0 12px">' + icon('spark') + ' جدولك الأول: مسموح بإرساله الآن مرة واحدة. بعد إرساله يُقفل الإرسال حتى آخر ' + (d.windowDays || S.me.window.windowDays) + ' أيام من الشهر للشهر الجديد.</p>' : '') +
      (!d.editable ? '<p class="note warn locked" style="margin:0 0 12px">' + icon('lock') + ' ' + esc(d.lockedReason) + '</p>' : '') +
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
        S.editing = true;
        draw(v);
      });
      var nt = $('#note', v);
      if (nt) nt.oninput = function () { S.editing = true; };
      var send = $('#send', v);
      if (send) send.onclick = function () {
        var days = Object.keys(sel).map(function (x) { return { d: Number(x), s: sel[x] }; });
        if (!days.length) return toast('اختر يوماً واحداً على الأقل', 'bad');
        run(send, function () {
          return call('submitSchedule', { month: month, days: days, note: $('#note', v).value, version: s ? s.version : 0 })
            .then(function () { toast('تم إرسال جدولك إلى المشرف', 'ok'); S.editing = false; refreshBadges(); render(true); },
              function (e) { if (e.code === 'FULL') { S.editing = false; render(true); } });
        });
      };
    });
  });
};

/* ========== المشرف ========== */
VIEWS['supervisor.home'] = function (paint) {
  var w = S.me.window;
  Promise.all([read('schedules', {}), read('dayAttendance', { date: w.today }), read('getCapacity'), read('team')]).then(function (r) {
    var all = r[0], att = r[1], caps = r[2], team = r[3];
    var n = function (st) { return all.filter(function (s) { return st.indexOf(s.status) > -1; }).length; };
    var per = SHIFT_KEYS.map(function (k) { return S.me.shifts[k] + ': ' + att.list.filter(function (a) { return a.shift === k; }).length; }).join(' · ');
    var html = '<div class="card hero"><p>دوام اليوم — ' + WD[wd(w.currentMonth, Number(w.today.slice(8)))] + '</p><div class="big">' + att.list.length +
      ' ممرض</div><p>' + per + '</p><p>' + att.list.filter(function (a) { return a.absent; }).length + ' غياب · ' + att.extras.length + ' عمل خارج الجدول</p><button class="btn" data-go="attend">' + icon('clip') + 'تسجيل الحضور</button></div>' +
      '<div class="stats"><button class="stat" data-f="wait"><b>' + n(['PENDING_SUP']) + '</b><span>بانتظارك</span></button>' +
      '<button class="stat" data-f="notify"><b>' + n(['APPROVED','ADMIN_REJECTED']) + '</b><span>أبلغ الممرض</span></button>' +
      '<button class="stat" data-f="all"><b>' + n(['PENDING_ADMIN']) + '</b><span>لدى الإدارة</span></button></div>';
    html += quick('data-msg', 'send', 'إرسال رسالة', 'لفريقك أو للإدارة');
    if (SHIFT_KEYS.every(function (k) { return caps[k].every(function (c) { return !c; }); })) html += '<div class="card"><b>حدد أعداد التمريض أولاً</b><p class="mute">لن يستطيع الممرضون التسجيل قبل تحديد السعة.</p><div class="actions"><button class="btn" data-go="cap">تحديد السعة</button></div></div>';
    var sent = all.filter(function (s) { return s.month === w.targetMonth; }).map(function (s) { return s.nurseId; });
    var missing = team.filter(function (t) { return t.active && sent.indexOf(t.id) === -1; });
    if (missing.length) html += '<div class="card"><b>لم يسجلوا لشهر ' + mName(w.targetMonth) + ' (' + missing.length + ')</b><div class="days">' +
      missing.map(function (m) { return '<span>' + esc(m.name) + '</span>'; }).join('') + '</div></div>';
    paint(setupCards() + html, function (v) {
      bindSetup(v);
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
  read('schedules', { month: month }).then(function (all) {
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
      on(v, 'flt', function (x) { S.ctx.filter = x; render(true); });
      on(v, 'ok', function (id, btn) {
        var s = byId(id);
        run(btn, function () {
          return call(action, { id: id, version: s.version, decision: 'approve' })
            .then(function () { after(isAdmin ? 'تم الاعتماد وإشعار المشرف' : 'تم القبول وإرساله للإدارة'); }, function () { S.waitNext = true; render(true); });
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

/* التقارير (ومنها التقرير الشهري للحضور) للإدارة فقط؛ المشرف يسجّل الحضور يوماً بيوم */
VIEWS['supervisor.attend'] = function (paint) {
  var date = S.ctx.date;
  read('dayAttendance', { date: date }).then(function (d) {
    var month = date.slice(0, 7);
    var waiting = d.list.filter(function (n) { return !n.recorded; });
    var html = '<div class="card"><label class="f" style="margin:0">التاريخ<input type="date" id="date" value="' + date + '"></label>' +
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
      $('#date', v).onchange = function () { if (this.value) { S.ctx.date = this.value; render(); } };
      var saveMarks = function (marks) {
        return call('saveAttendance', { date: date, marks: marks })
          .then(function () { toast('تم الحفظ', 'ok'); render(true); }, function (e) { S.waitNext = true; render(true); throw e; });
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
  read('monthReport', { month: month }).then(function (rows) {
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
      on(v, 'rm', function (m) { S.ctx.reportMonth = m; render(true); });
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
  var finger = !isSup && u && u.proofMode === 'finger';
  openSheet('<h2>' + (u ? 'تعديل البيانات' : isSup ? 'مشرف جديد' : 'ممرض جديد') + '</h2><form>' +
    '<label class="f">الاسم الكامل<input name="nm" required maxlength="80" value="' + esc(u && u.name) + '"></label>' +
    '<label class="f">رقم الهاتف (هو اسم الدخول)<input name="ph" type="tel" inputmode="tel" required value="' + esc(u && u.login) + '"></label>' +
    (isSup
      ? '<label class="f">الصفة<input name="tt" list="titles" required value="' + esc(u ? u.title : 'مشرف تمريض') + '"><datalist id="titles"><option value="مشرف تمريض"><option value="رئيس قسم"><option value="مشرف مناوبة"></datalist></label>' +
        '<label class="f">مشرف قسم<select name="sp" required>' + options(sections.map(function (x) { return x.name; }), u && u.specialty) + '</select></label><div id="subs"></div>'
      : '<label class="f">تخصص التمريض<select name="tt" required>' + options(S.me.titles, u && u.title) + '</select></label>' +
        '<label class="f">طريقة إثبات الحضور المفاجئ<select name="pm">' +
        '<option value="photo"' + (finger ? '' : ' selected') + '>رمز PIN + صورة الوجه</option>' +
        '<option value="finger"' + (finger ? ' selected' : '') + '>رمز PIN + بصمة الإصبع (بدون تصوير الوجه)</option></select></label>' +
        '<p class="mute" style="margin:-4px 0 12px">البصمة لمن لا ترغب بتصوير وجهها. حتى 5 موظفين في القسم (سعة بصمات الهاتف).</p>') +
    '<button class="btn block">' + (u ? 'حفظ' : 'إضافة وصرف كلمة مرور') + '</button></form>' +
    (finger ? '<div class="card bio-box" id="bioBox"><div class="row"><div class="avatar">' + icon('finger') + '</div><div class="grow"><b>بصمة إثبات الحضور</b><p class="mute">' +
      (u.bioEnrolled ? '✓ مسجلة على هاتف القسم' : 'لم تُسجَّل بعد على هاتف القسم') + '</p></div></div>' +
      '<p class="note">تُسجَّل البصمة على <b>هاتف القسم نفسه</b>:<br>١. أضف بصمة الموظفة في إعدادات هاتف القسم (الأمان ← بصمة الإصبع).<br>' +
      '٢. في وضع القسم اضغط زر القفل ' + icon('lock') + ' ← كلمة مرور القسم ← «بصمات الموظفات» ← اسمها ← تضع إصبعها.</p>' +
      (u.bioEnrolled ? '<div class="actions"><button type="button" class="btn danger" data-unenroll>حذف البصمة المسجلة</button></div>' : '') + '</div>' : '') +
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
            specialty: isSup ? f.sp.value : '', subunits: subs, proofMode: isSup ? '' : f.pm.value })
            .then(function (r) {
              if (r.password) return credsSheet(r);
              closeSheet(); toast('تم الحفظ', 'ok'); render(true);
              if (!isSup && f.pm.value === 'finger' && !(u && u.proofMode === 'finger')) {
                toast('سجّل بصمتها الآن من هاتف القسم: زر القفل ← بصمات الموظفات', 'ok');
              }
            });
        });
      };
      var del = $('[data-unenroll]', el);
      if (del) del.onclick = function () {
        run(del, function () {
          return call('bioRemove', { purpose: 'presence', nurseId: u.id }).then(function () { closeSheet(); toast('حُذفت البصمة', 'ok'); render(true); });
        });
      };
      if (!u) return;
      $('[data-reset]', el).onclick = function () { run(this, function () { return call('resetPassword', { userId: u.id }).then(credsSheet); }); };
      $('[data-toggle]', el).onclick = function () {
        run(this, function () { return call('toggleUser', { userId: u.id }).then(function () { closeSheet(); toast('تم التحديث', 'ok'); render(true); }); });
      };
    });
}

function memberList(list, kind) {
  var html = list.map(function (u) {
    return '<button class="card row tile" data-u="' + u.id + '" style="width:100%;text-align:right"><div class="avatar">' + esc(u.name.charAt(0)) +
      '</div><div class="grow"><b>' + esc(u.name) + '</b><p class="mute">' + esc(u.title) + (kind === 'supervisor' ? ' · ' + esc(u.label) + ' · ' + u.nurses + ' ممرض' : '') +
      '<br><span class="ltr">' + esc(u.login) + '</span></p>' +
      (kind === 'nurse' && u.proofMode === 'finger' ? '<span class="chip ' + (u.bioEnrolled ? 'ok' : 'warn') + ' fchip">' + icon('finger') + (u.bioEnrolled ? 'بصمة مسجلة' : 'بصمة غير مسجلة') + '</span>' : '') +
      '</div>' + (u.active ? icon('back').replace('M9 5l7 7-7 7', 'M15 5l-7 7 7 7') : '<span class="chip bad">موقوف</span>') + '</button>';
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
    read('getCapacity').then(function (caps) {
      var draw = function (v) {
        var k = S.ctx.capShift;
        $('#rows', v).innerHTML = WEEK.map(function (i) {
          return '<div class="between cap-row"><b>' + WD[i] + '</b><div class="stepper" data-i="' + i +
            '"><button data-d="1" aria-label="زيادة">+</button><output>' + caps[k][i] + '</output><button data-d="-1" aria-label="إنقاص">−</button></div></div>';
        }).join('');
        v.querySelectorAll('[data-cs]').forEach(function (b) { b.classList.toggle('on', b.dataset.cs === k); });
        v.querySelectorAll('.stepper').forEach(function (st) {
          on(st, 'd', function (delta) {
            var i = st.dataset.i;
            caps[k][i] = Math.max(0, Math.min(200, caps[k][i] + Number(delta)));
            $('output', st).textContent = caps[k][i];
            S.editing = true;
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
          run(this, function () { return call('saveCapacity', { caps: caps }).then(function () { S.editing = false; toast('تم حفظ السعة', 'ok'); }); });
        };
      });
    });
    return;
  }
  read('team').then(function (list) {
    var fingers = list.filter(function (u) { return u.active && u.proofMode === 'finger'; }).length;
    paint(seg(tabs, 'list') + '<button class="btn block" id="add" style="margin-bottom:12px">' + icon('plus') + 'إضافة ممرض</button>' +
      (fingers ? '<p class="mute" style="margin:0 2px 10px">' + icon('finger') + ' إثبات الحضور بالبصمة: ' + fingers + ' من 5</p>' : '') +
      '<div>' + memberList(list, 'nurse') + '</div>',
      function (v) { bindSeg(v); bindMembers(v, list, 'nurse'); });
  });
};

/* ========== الإدارة ========== */
VIEWS['admin.home'] = function (paint) {
  var w = S.me.window;
  Promise.all([read('schedules', {}), read('supervisors'), read('absences', { month: w.currentMonth }), read('depts')]).then(function (r) {
    var all = r[0], sups = r[1], abs = r[2], phones = r[3].list.filter(function (d) { return d.active; });
    var ready = phones.filter(function (d) { return d.status.online && d.status.armed; }).length;
    var phoneSub = phones.length ? ready + ' جاهز من ' + phones.length + (ready < phones.length ? ' — يوجد هاتف غير متصل أو صوته غير مفعّل' : ' — كلها متصلة') +
      (r[3].missing.length ? ' · ' + r[3].missing.length + ' قسم بلا هاتف' : '') : 'لم يُنشأ أي حساب هاتف قسم بعد';
    var pending = all.filter(function (s) { return s.status === 'PENDING_ADMIN'; });
    var nurses = sups.reduce(function (a, s) { return a + s.nurses; }, 0);
    var html = '<div class="card hero"><p>بانتظار اعتمادك</p><div class="big">' + pending.length + ' جدول</div><p>التسجيل ' + (w.open ? 'مفتوح' : 'مغلق') + ' لشهر ' + mName(w.targetMonth) +
      '</p><button class="btn" id="review">' + icon('check') + 'مراجعة الاعتمادات</button></div>' +
      '<div class="stats"><div class="stat"><b>' + sups.length + '</b><span>مشرف</span></div><div class="stat"><b>' + nurses + '</b><span>ممرض</span></div>' +
      '<div class="stat"><b>' + abs.length + '</b><span>غياب الشهر</span></div></div>' +
      '<button class="btn block kiosk-btn" data-presence style="margin-bottom:12px">' + icon('alarm') + 'إثبات حضور مفاجئ</button>' +
      quick('data-phones', 'phone', 'هواتف الأقسام', esc(phoneSub), phones.length && ready === phones.length && !r[3].missing.length ? '' : 'warnq') +
      quick('data-msg', 'send', 'إرسال رسالة', 'للجميع أو للمشرفين أو لقسم') +
      quick('data-go="reports"', 'chart', 'التقارير', 'سجل بصمات كل موظف · معتمدة · مرفوضة · الحضور · تصدير Excel') +
      '<div class="title-row"><h2>الأقسام — ' + mName(w.targetMonth) + '</h2></div>' +
      sups.map(function (sp) {
        var mine = all.filter(function (s) { return s.supervisorId === sp.id && s.month === w.targetMonth; });
        var ok = mine.filter(function (s) { return /^(APPROVED|PUBLISHED)$/.test(s.status); }).length;
        var pct = sp.nurses ? Math.min(100, Math.round(ok / sp.nurses * 100)) : 0;
        return '<div class="card"><div class="between"><b>' + esc(sp.label) + '</b><span class="mute">' + esc(sp.name) + '</span></div>' +
          '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
          '<p class="mute">اعتُمد ' + ok + ' من ' + sp.nurses + ' · أرسل ' + mine.length + '</p></div>';
      }).join('');
    paint(setupCards() + html, function (v) {
      bindSetup(v);
      $('[data-msg]', v).onclick = function () {
        messageSheet([['all', 'الجميع'], ['supervisors', 'كل المشرفين'], ['nurses', 'كل التمريض']].concat(
          sups.filter(function (x) { return x.active; }).map(function (x) { return [x.id, x.name + ' — ' + x.label]; })));
      };
      $('[data-presence]', v).onclick = presenceSheet;
      $('[data-phones]', v).onclick = function () { S.ctx.supSeg = 'phones'; go('sups'); };
      on(v, 'go', function (x) { go(x); });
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
  Promise.all([read('schedules', { month: month }), read('monthReport', { month: month })]).then(function (res) {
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
  clearInterval(S.deptTimer);
  var tabs = seg([['list', 'المشرفون'], ['phones', 'هواتف الأقسام']], S.ctx.supSeg).replace(/data-seg/g, 'data-ss');
  var bindTabs = function (v) { on(v, 'ss', function (x) { S.ctx.supSeg = x; render(); }); };
  if (S.ctx.supSeg === 'phones') return deptPhonesView(paint, tabs, bindTabs);
  read('supervisors').then(function (list) {
    paint(tabs + '<button class="btn block" id="add" style="margin-bottom:12px">' + icon('plus') + 'إضافة مشرف</button><div>' + memberList(list, 'supervisor') + '</div>',
      function (v) { bindTabs(v); bindMembers(v, list, 'supervisor'); });
  });
};

/* ==========================================================================
   هواتف الأقسام (للإدارة): حساب مستقل لكل قسم، وحالته المباشرة، وفتحه عن بعد
   ========================================================================== */
function agoText(s) {
  if (s === null || s === undefined) return '';
  if (s < 90) return s + ' ثانية';
  if (s < 5400) return Math.round(s / 60) + ' دقيقة';
  if (s < 172800) return Math.round(s / 3600) + ' ساعة';
  return Math.round(s / 86400) + ' يوم';
}
/** [لون، نص] لحالة هاتف القسم */
function phoneState(st) {
  if (!st || st.has === false) return ['bad', 'لا يوجد حساب هاتف لهذا القسم'];
  if (!st.seen) return ['bad', 'لم يُسجَّل الدخول به على أي هاتف بعد'];
  if (!st.online) return ['bad', 'غير متصل منذ ' + agoText(st.ago)];
  if (!st.armed) return ['warn', 'متصل، لكن الصوت غير مفعّل (يحتاج لمسة على الشاشة)'];
  return ['ok', st.ringing ? 'متصل ويرن الآن' : 'متصل وجاهز، الصوت مفعّل'];
}
function phoneExtra(st) {
  if (!st || !st.online) return '';
  var out = [];
  if (st.battery !== null && st.battery !== undefined) out.push('البطارية ' + st.battery + '%' + (st.charging ? ' (على الشاحن)' : st.charging === false ? ' (ليس على الشاحن!)' : ''));
  if (st.visible === false) out.push('الشاشة مطفأة');
  return out.join(' · ');
}

function deptPhonesView(paint, tabs, bindTabs) {
  Promise.all([read('depts'), read('supervisors')]).then(function (r) {
    var data = r[0], sups = r[1];
    var html = tabs + '<button class="btn block" id="addDept" style="margin-bottom:12px">' + icon('plus') + 'إنشاء حساب هاتف قسم</button>' +
      '<p class="mute" style="margin:0 2px 12px">هاتف القسم يُسجَّل بحسابه الخاص فيعمل على وضع القسم فقط، ولا يُفتح أو يُغلق إلا بكلمة مرور القسم أو من هنا.</p>' +
      (data.missing.length ? '<div class="card"><b>أقسام بلا هاتف (' + data.missing.length + ')</b><p class="mute">لا يمكن إرسال إثبات حضور مفاجئ لها قبل إنشاء حساب هاتفها.</p><div class="days">' +
        data.missing.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div></div>' : '') +
      (data.list.length ? data.list.map(function (d) {
        var ps = phoneState(d.status), extra = phoneExtra(d.status);
        return '<div class="card dept-card"><div class="row"><div class="avatar">' + icon('phone') + '</div><div class="grow"><b>' + esc(d.label) + '</b>' +
          '<p class="mute">' + esc(d.supervisorName) + ' · <span class="ltr">' + esc(d.login) + '</span></p></div>' +
          (d.active ? '' : '<span class="chip bad">موقوف</span>') + '</div>' +
          (d.active ? '<p class="note ' + ps[0] + '">' + (ps[0] === 'ok' ? '● ' : '▲ ') + esc(ps[1]) + (extra ? '<br><small>' + esc(extra) + '</small>' : '') + '</p>' : '') +
          '<div class="actions">' + (d.active ? '<button class="btn sm" data-unlock="' + d.id + '">' + icon('lock') + 'فتح عن بعد</button>' +
          '<button class="btn soft sm" data-test="' + d.id + '">' + icon('alarm') + 'اختبار الجرس</button>' : '') +
          '<button class="btn soft sm" data-edit="' + d.id + '">' + icon('cog') + 'إدارة الحساب</button></div></div>';
      }).join('') : empty('لم يُنشأ أي حساب هاتف قسم بعد', 'phone'));
    paint(html, function (v) {
      bindTabs(v);
      var byId = function (id) { return data.list.filter(function (d) { return d.id === id; })[0]; };
      $('#addDept', v).onclick = function () { deptForm(null, sups); };
      on(v, 'edit', function (id) { deptForm(byId(id), sups); });
      on(v, 'unlock', function (id) { remoteUnlock(byId(id)); });
      on(v, 'test', function (id, btn) {
        run(btn, function () {
          return call('deptCommand', { deptId: id, cmd: 'test' }).then(function (r) {
            toast(r.status.online ? 'سيرن هاتف القسم 6 ثوانٍ خلال لحظات' : 'هاتف القسم غير متصل الآن، سيرن عند اتصاله خلال 3 دقائق', r.status.online ? 'ok' : 'bad');
          });
        });
      });
    });
    // الحالة المباشرة تتحدث كل 15 ثانية ما دامت الشاشة مفتوحة
    S.deptTimer = setInterval(function () {
      if (S.tab !== 'sups' || S.ctx.supSeg !== 'phones' || !$('#addDept')) return clearInterval(S.deptTimer);
      if (document.hidden || $('#sheet-root .veil')) return;
      delete MEMO[memoKey('depts', {})];
      render(true);
    }, 15000);
  });
}

function deptForm(d, sups) {
  var active = sups.filter(function (s) { return s.active || (d && s.id === d.supervisorId); });
  openSheet('<h2>' + (d ? 'حساب هاتف القسم' : 'حساب هاتف قسم جديد') + '</h2><form>' +
    '<label class="f">القسم (المشرف)<select name="sup" required><option value="">اختر…</option>' + active.map(function (s) {
      return '<option value="' + s.id + '"' + (d && d.supervisorId === s.id ? ' selected' : '') + '>' + esc((s.label || '—') + ' — ' + s.name) + '</option>';
    }).join('') + '</select></label>' +
    '<label class="f">اسم الدخول (حروف إنجليزية أو أرقام، بدون مسافات)<input name="lg" required dir="ltr" autocapitalize="off" autocomplete="off" pattern="[A-Za-z0-9_.]{3,30}" value="' + esc(d ? d.login : '') + '" placeholder="surgery"></label>' +
    '<label class="f">اسم يظهر على الهاتف (اختياري)<input name="nm" maxlength="80" value="' + esc(d ? d.name : '') + '"></label>' +
    '<button class="btn block">' + (d ? 'حفظ' : 'إنشاء الحساب وصرف كلمة المرور') + '</button></form>' +
    (d ? '<div class="actions"><button class="btn soft" data-reset>كلمة مرور جديدة</button><button class="btn ' + (d.active ? 'danger' : 'green') + '" data-toggle>' +
      (d.active ? 'إيقاف الحساب' : 'تفعيل الحساب') + '</button></div>' +
      '<p class="mute" style="margin-top:10px">كلمة المرور الجديدة أو الإيقاف يُخرج هاتف القسم فوراً إلى شاشة «تسجيل دخول القسم» المقفلة (لا يخرج من وضع القسم).</p>' : ''),
    function (el) {
      var f = $('form', el);
      f.onsubmit = function (e) {
        e.preventDefault();
        run($('button', f), function () {
          return call('saveDept', { id: d ? d.id : '', supervisorId: f.sup.value, login: f.lg.value, name: f.nm.value }).then(function (r) {
            if (r.password) return credsSheet(r);
            closeSheet(); toast('تم الحفظ', 'ok'); render(true);
          });
        });
      };
      if (!d) return;
      $('[data-reset]', el).onclick = function () {
        var b = this;
        run(b, function () { return call('resetPassword', { userId: d.id }).then(credsSheet); });
      };
      $('[data-toggle]', el).onclick = function () {
        run(this, function () { return call('toggleUser', { userId: d.id }).then(function () { closeSheet(); toast('تم التحديث', 'ok'); render(true); }); });
      };
    });
}

/** فتح لوحة هاتف القسم عن بعد: بعد التحقق من بصمة المدير على هاتفه هو، أو كلمة مروره */
function remoteUnlock(d) {
  var local = bioLocal(), mine = !!(local && local.uid === S.me.user.id);
  var send = function (extra) {
    var body = { deptId: d.id, cmd: 'unlock' };
    Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    return call('deptCommand', body).then(function (r) {
      closeSheet();
      toast(r.status.online ? 'تم. ستُفتح لوحة هاتف القسم خلال ثوانٍ لمدة 5 دقائق' : 'أُرسل الأمر، لكن هاتف القسم غير متصل الآن. يُنفَّذ إن اتصل خلال 3 دقائق', r.status.online ? 'ok' : 'bad');
    });
  };
  openSheet('<h2>فتح هاتف القسم عن بعد</h2><p class="mute" style="margin-bottom:12px">' + esc(d.label) +
    ' — تظهر لوحة هاتف القسم على الهاتف (للخروج من وضع القسم أو تسجيل البصمات أو الإعدادات) لمدة 5 دقائق، ثم تُقفل تلقائياً. يُسجَّل ذلك باسمك في سجل العمليات.</p>' +
    (mine ? '<button type="button" class="btn bio-btn block" id="stepBio" hidden>' + icon('finger') + '<span>تأكيد ببصمتي<small>' + esc(S.me.user.name) + '</small></span></button>' +
      '<div class="or" id="stepOr" hidden><span>أو بكلمة المرور</span></div>' : '') +
    '<form><label class="f">كلمة مرور حسابك<input type="password" name="pw" required autocomplete="current-password"></label>' +
    '<button class="btn block">' + icon('lock') + 'فتح هاتف القسم</button></form>', function (el) {
    var f = $('form', el);
    f.onsubmit = function (e) {
      e.preventDefault();
      run($('button', f), function () { return send({ password: f.pw.value }); });
    };
    if (!mine) return;
    bioAvailable().then(function (ok) {
      var b = $('#stepBio', el);
      if (!ok || !b) return;
      b.hidden = false; $('#stepOr', el).hidden = false;
      var st = prefetch('stepUpStart', { credId: local.credId });
      b.onclick = function () {
        var go = function (ch) {
          st = null;
          return bioGet(ch, [local.credId]).then(function (a) { return send({ bio: a }); }, function (e) {
            if (!e || !e.error) toast(bioError(e), 'bad');
            st = prefetch('stepUpStart', { credId: local.credId });
          });
        };
        if (ready(st)) return run(b, function () { return go(st.res.data.challenge); });
        run(b, function () { return call('stepUpStart', { credId: local.credId }).then(function (r) { return go(r.challenge); }); });
      };
    });
  });
}

/* ==========================================================================
   التقارير (للإدارة فقط): عرض، تصدير Excel، طباعة / PDF
   تقارير البصمات تقبل شهراً أو فترة محددة (من / إلى)، وتقرير الموظف الواحد يُختار له الموظف
   ========================================================================== */
function reportMonths() {
  var out = [], m = S.me.window.targetMonth;
  for (var i = 0; i < 15; i++) { out.push(m); m = shift(m, -1); }
  return out;
}

VIEWS.reports = function (paint) {
  var c = S.ctx, types = S.me.reports || [];
  if (S.me.user.role !== 'admin' || !types.length) return paint(empty('التقارير متاحة للإدارة فقط', 'chart'));
  var def = types.filter(function (t) { return t[0] === c.rType; })[0] || types[0];
  c.rType = def[0];
  var flags = def[2] || '', period = flags.indexOf('period') > -1, person = flags.indexOf('person') > -1;
  var range = period && c.rPeriod === 'range';
  if (range && c.rFrom > c.rTo) { var tmp = c.rFrom; c.rFrom = c.rTo; c.rTo = tmp; }
  var q = { type: c.rType, month: c.rMonth, supervisorId: c.rSup };
  if (range) { q.from = c.rFrom; q.to = c.rTo; }
  if (person) q.nurseId = c.rNurse;

  // كل القراءات تُطلب الآن معاً (طلب واحد للخادم) حتى يتابع التطبيق تحديثها في الخلفية
  var repP = read('report', q);
  repP.catch(function () {});   // يُعالَج أدناه
  Promise.all([read('supervisors'), person ? read('nurseOptions', { supervisorId: c.rSup }) : Promise.resolve([])]).then(function (r) {
    var sups = r[0], nurses = r[1];
    var known = !c.rNurse || nurses.some(function (n) { return n.id === c.rNurse; });
    var controls = '<div class="card rpt-controls">' +
      '<label class="f">نوع التقرير<select id="rType">' + types.map(function (t) {
        return '<option value="' + t[0] + '"' + (t[0] === c.rType ? ' selected' : '') + '>' + esc(t[1]) + '</option>';
      }).join('') + '</select></label>' +
      (period ? seg([['month', 'شهر كامل'], ['range', 'فترة محددة']], range ? 'range' : 'month').replace(/data-seg/g, 'data-pm') : '') +
      '<div class="grid2">' +
      (range
        ? '<label class="f">من تاريخ<input type="date" id="rFrom" value="' + esc(c.rFrom) + '" max="' + esc(S.me.window.today) + '"></label>' +
          '<label class="f">إلى تاريخ<input type="date" id="rTo" value="' + esc(c.rTo) + '"></label>'
        : '<label class="f">الشهر<select id="rMonth">' + reportMonths().map(function (m) {
            return '<option value="' + m + '"' + (m === c.rMonth ? ' selected' : '') + '>' + mName(m) + '</option>';
          }).join('') + '</select></label>') +
      '<label class="f">القسم<select id="rSup"><option value="">كل الأقسام</option>' + sups.map(function (s) {
        return '<option value="' + s.id + '"' + (s.id === c.rSup ? ' selected' : '') + '>' + esc((s.label || '—') + ' — ' + s.name) + '</option>';
      }).join('') + '</select></label></div>' +
      (person ? '<label class="f">الموظف<select id="rNurse"><option value="">اختر الموظف…</option>' +
        (known ? '' : '<option value="' + esc(c.rNurse) + '" selected>الموظف المحدد (من قسم آخر)</option>') + nurses.map(function (n) {
        return '<option value="' + n.id + '"' + (n.id === c.rNurse ? ' selected' : '') + '>' + esc(n.name + ' — ' + n.label + (n.proofMode === 'finger' ? ' · بصمة' : '') + (n.active ? '' : ' (موقوف)')) + '</option>';
      }).join('') + '</select></label>' : '') +
      '<div class="actions"><button class="btn soft" id="rCsv">' + icon('download') + 'تصدير Excel</button><button class="btn soft" id="rPrint">' + icon('print') + 'طباعة / PDF</button></div></div>';

    var bindControls = function (v, rep) {
      var again = function () { render(true); };
      $('#rType', v).onchange = function () { c.rType = this.value; again(); };
      on(v, 'pm', function (x) { c.rPeriod = x; again(); });
      var rm = $('#rMonth', v); if (rm) rm.onchange = function () { c.rMonth = this.value; again(); };
      var rf = $('#rFrom', v); if (rf) rf.onchange = function () { if (this.value) { c.rFrom = this.value; again(); } };
      var rt = $('#rTo', v); if (rt) rt.onchange = function () { if (this.value) { c.rTo = this.value; again(); } };
      $('#rSup', v).onchange = function () { c.rSup = this.value; if (person) c.rNurse = ''; again(); };
      var rn = $('#rNurse', v); if (rn) rn.onchange = function () { c.rNurse = this.value; again(); };
      $('#rCsv', v).onclick = function () { if (rep) reportCsv(rep); };
      $('#rPrint', v).onclick = function () { if (rep) printReport(rep); };
      // الضغط على موظف في الملخص يفتح سجل بصماته المفصّل بنفس الفترة
      v.querySelectorAll('tr[data-rid]').forEach(function (tr) {
        tr.onclick = function () { c.rType = 'proofPerson'; c.rNurse = tr.getAttribute('data-rid'); render(); };
      });
    };
    repP.then(function (rep) {
      paint(controls + reportHtml(rep), function (v) { bindControls(v, rep); });
    }, function () {
      paint(controls + empty('تعذر عرض التقرير، غيّر الاختيارات أو أعد المحاولة', 'chart'), function (v) { bindControls(v, null); });
    });
  });
};

function reportCell(rep, i, v) {
  if (rep.type !== 'roster' || i < rep.firstCols || i >= rep.cols.length - 2) return '';
  return v === 'ن' ? ' class="sh-D"' : v === 'ل' ? ' class="sh-N"' : v === '24' ? ' class="sh-F"' : '';
}

function reportHtml(rep) {
  var ids = rep.rowIds || null;
  return '<div class="rpt"><div class="rpt-head"><div><h2>' + esc(rep.title) + '</h2><p class="mute">' + esc(rep.period || mName(rep.month)) + ' · ' + esc(rep.scope) + '</p></div>' +
    '<span class="chip">' + rep.rows.length + ' صف</span></div>' +
    (rep.summary && rep.summary.length ? '<div class="rpt-sum">' + rep.summary.map(function (s) {
      return '<div><b>' + esc(s[1]) + '</b><span>' + esc(s[0]) + '</span></div>';
    }).join('') + '</div>' : '') +
    (rep.legend ? '<p class="mute rpt-legend">' + esc(rep.legend) + '</p>' : '') +
    (rep.rows.length ? '<div class="tbl-wrap"><table class="tbl' + (rep.wide ? ' wide' : '') + '"><thead><tr>' + rep.cols.map(function (c) {
      return '<th>' + esc(c) + '</th>';
    }).join('') + '</tr></thead><tbody>' + rep.rows.map(function (row, r) {
      return '<tr' + (ids && ids[r] ? ' data-rid="' + esc(ids[r]) + '" class="link"' : '') + '>' +
        row.map(function (val, i) { return '<td' + reportCell(rep, i, val) + '>' + esc(val) + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>' : empty(rep.needPerson ? 'اختر الموظف من القائمة أعلاه لعرض سجل بصماته' : 'لا توجد بيانات لهذا التقرير في هذه الفترة', 'chart')) + '</div>';
}

function csvCell(v) {
  v = String(v == null ? '' : v);
  if (/^0\d{6,}$/.test(v)) return '="' + v + '"';           // الهاتف يبقى بصفره الأول في Excel
  if (/^[=+\-@]/.test(v)) v = "'" + v;                        // يمنع تنفيذ معادلات من نصوص المستخدمين
  return /[",\r\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

function reportCsv(rep) {
  var lines = [[rep.title], [(rep.period || mName(rep.month)) + ' — ' + rep.scope], []].concat([rep.cols], rep.rows);
  if (rep.summary && rep.summary.length) lines = lines.concat([[]], rep.summary);
  if (rep.legend) lines.push([rep.legend]);
  lines.push([HOSPITAL + ' — ' + rep.generatedAt]);
  var text = '﻿' + lines.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  var name = rep.title.replace(/[\\\/:*?"<>|()]/g, '').replace(/\s+/g, '-') + '-' + (rep.fileKey || rep.month) + '.csv';
  var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  var file = null;
  try { file = new File([blob], name, { type: 'text/csv' }); } catch (e) {}
  if (file && navigator.canShare && navigator.maxTouchPoints > 0 && navigator.canShare({ files: [file] })) {
    return navigator.share({ files: [file], title: rep.title }).catch(function () {});
  }
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast('تم تنزيل الملف، افتحه ببرنامج Excel', 'ok');
}

function printReport(rep) {
  var old = $('#print');
  if (old) old.remove();
  var box = document.createElement('div');
  box.id = 'print';
  box.innerHTML = '<div class="p-head"><img src="icons/logo.png" alt=""><div><b>' + HOSPITAL + '</b><span>نظام جداول التمريض</span></div></div>' +
    reportHtml(rep) + '<p class="p-foot">أعدّه: ' + esc(rep.generatedBy) + ' — ' + esc(rep.generatedAt) + '</p>';
  document.body.appendChild(box);
  document.body.classList.add('printing');
  var done = function () { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(function () { window.print(); }, 50);
}

/* ========== إثبات الحضور المفاجئ ========== */

var PROOF_CHIP = { present: ['ok', 'أثبت الحضور'], waiting: ['warn', 'بانتظار الإثبات'], missed: ['bad', 'لم يثبت'], rejected: ['bad', 'صورة مرفوضة'],
                   cancelled: ['info', 'أُلغيت الجولة'] };
var PHOTOS = {};

/* ----- الإدارة: إنشاء جولة ومتابعتها ----- */
function presenceSheet() {
  call('presenceHome').then(function (h) {
    var opts = h.departments.map(function (d) {
      var ph = d.phone || {}, tag = !ph.has ? ' ✕ بلا هاتف قسم' : ph.online ? (ph.armed ? ' ● الهاتف جاهز' : ' ▲ الهاتف صوته غير مفعّل') : ' ▲ الهاتف غير متصل';
      return '<option value="' + d.id + '"' + (d.today && ph.has ? '' : ' disabled') + '>' + esc(d.label) + ' — ' + esc(d.name) + ' (' + d.today + ' مجدول)' + tag + '</option>';
    }).join('');
    var recent = h.recent.map(function (r) {
      return '<button class="card between" style="width:100%;text-align:right" data-round="' + r.id + '"><div><b>' + esc(r.department) + '</b>' +
        '<p class="mute">' + esc(r.startedAt.slice(0, 16)) + ' · ' + r.minutes + ' د</p></div>' +
        '<span class="chip ' + (r.open ? 'warn' : r.cancelled ? 'info' : r.present === r.expected ? 'ok' : 'bad') + '">' + (r.open ? 'جارية' : r.cancelled ? 'أُلغيت' : '') + ' ' + r.present + '/' + r.expected + '</span></button>';
    }).join('');
    openSheet('<h2>إثبات حضور مفاجئ</h2><p class="mute" style="margin-bottom:12px">يرن هاتف القسم بصفارة عالية لا يمكن كتمها، ويُطلب فقط من المجدولين اليوم إثبات حضورهم (بالصورة، أو بالبصمة لمن اختارتها). يسكت الجرس تلقائياً بعد إثبات آخر شخص.</p>' +
      '<form><label class="f">القسم<select name="sup" required>' + opts + '</select></label>' +
      '<label class="f">مدة القبول بالدقائق<input name="min" type="number" inputmode="numeric" min="2" max="120" value="' + h.defaultMinutes + '" required></label>' +
      '<button class="btn block">' + icon('alarm') + 'إرسال الإنذار الآن</button></form>' +
      (recent ? '<div class="title-row" style="margin-top:18px"><h2>آخر الجولات</h2></div>' + recent : ''),
      function (el) {
        $('form', el).onsubmit = function (e) {
          e.preventDefault();
          var f = this;
          run($('button', f), function () {
            return call('startRound', { supervisorId: f.sup.value, minutes: Number(f.min.value) }).then(function (r) {
              var ps = phoneState(r.phone);
              if (ps[0] !== 'ok') toast('تنبيه — هاتف القسم: ' + ps[1], 'bad');
              roundSheet(r.id);
            });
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
      (function () {
        // دليل وصول الإنذار: متى رنّ هاتف القسم، وحالته الآن
        var ps = phoneState(d.phone);
        return '<p class="note ' + (r.ackAt ? 'ok' : r.open ? 'warn' : 'bad') + '" style="margin-top:10px">' + icon('phone') + ' ' +
          (r.ackAt ? 'وصل الإنذار لهاتف القسم ورنّ الساعة <span class="ltr">' + esc(r.ackAt.slice(11, 19)) + '</span>' : r.open ? 'بانتظار تأكيد هاتف القسم لوصول الإنذار…' : 'لم يؤكد هاتف القسم وصول الإنذار') +
          (r.open ? '<br><small>الهاتف الآن: ' + esc(ps[1]) + '</small>' : '') + '</p>';
      })() +
      '<div class="stats" style="margin:12px 0"><div class="stat"><b>' + present + '</b><span>أثبتوا</span></div><div class="stat"><b>' +
      d.rows.filter(function (x) { return x.state === 'waiting' || x.state === 'missed'; }).length + '</b><span>' + (r.open ? 'بانتظار' : 'لم يثبتوا') + '</span></div><div class="stat"><b>' + d.rows.length + '</b><span>المطلوبون</span></div></div>' +
      d.rows.map(function (x) {
        var c = PROOF_CHIP[x.state], fingerDone = x.proofId && x.method === 'finger';
        var label = x.state === 'present' && fingerDone ? 'أثبت بالبصمة' : c[1];
        return '<div class="card row" style="align-items:center;gap:12px">' +
          (fingerDone ? '<div class="pphoto finger-ph" title="بالبصمة">' + icon('finger') + '</div>'
            : x.proofId ? '<button class="pphoto" data-photo="' + x.proofId + '" aria-label="عرض الصورة"><img alt="" ' + (PHOTOS[x.proofId] && PHOTOS[x.proofId] !== 'loading' ? 'src="' + PHOTOS[x.proofId] + '"' : '') + '></button>'
            : '<div class="pphoto empty-ph">' + (x.method === 'finger' ? icon('finger') : '') + '</div>') +
          '<div class="grow"><b>' + esc(x.name) + '</b><p class="mute">' + esc(x.title) + ' · ' + esc(S.me.shifts[x.shift] || '') + (x.method === 'finger' ? ' · بصمة' : '') + (x.at ? ' · <span class="ltr">' + esc(x.at.slice(11, 19)) + '</span>' : '') + '</p>' +
          (x.note && x.note !== 'بالبصمة' ? '<p class="note bad">' + esc(x.note) + '</p>' : '') + '</div><span class="chip ' + c[0] + '">' + label + '</span></div>';
      }).join('') +
      (r.open ? '<div class="actions"><button class="btn danger" data-cancel>إلغاء الجولة</button></div>' : '');
    // الصور تُجلب مرة واحدة لكل سجل (لا صور لمن أثبت بالبصمة)
    d.rows.forEach(function (x) {
      if (!x.proofId || x.method === 'finger') return;
      if (!PHOTOS[x.proofId]) {
        PHOTOS[x.proofId] = 'loading';
        callQuiet('proofPhoto', { proofId: x.proofId }).then(function (res) {
          PHOTOS[x.proofId] = res.ok && res.data.photo ? res.data.photo : '';
          var img = $('[data-photo="' + x.proofId + '"] img');
          if (img && PHOTOS[x.proofId]) img.src = PHOTOS[x.proofId];
        });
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

/* ==========================================================================
   هاتف القسم — وضع القسم المقفل (حساب القسم فقط)
   • لا زر خروج ولا كتم: الجرس يسكت وحده بعد إثبات آخر شخص، أو بانتهاء الجولة أو إلغائها.
   • زر الرجوع محجوز، الشاشة تبقى مضاءة، وأي إعادة تشغيل للتطبيق تعود لوضع القسم مباشرة.
   • «لوحة هاتف القسم» (الخروج، البصمات، الإعدادات) لا تُفتح إلا بكلمة مرور القسم أو من حساب الإدارة عن بعد.
   • مع «تثبيت الشاشة» في أندرويد لا يمكن مغادرة التطبيق إطلاقاً (دليل التركيب).
   ========================================================================== */
var K = { el: null, timer: 0, clock: 0, round: null, pick: null, pin: '', busy: false, idleTimer: 0, bio: null, stream: null, camErr: '',
          ackFor: '', doneFor: '', doneTimer: 0, lastDone: '', panel: null, panelTimer: 0, wake: null, alarmOn: false, vib: 0,
          testTimer: 0, polling: false, net: true, guard: false, locked: false, mode: '', allowUnload: false };
var ALARM = { el: null, ok: false };
var BAT = null;

function deptTitle() { return (S.me && S.me.user && (S.me.user.label || S.me.user.name)) || (deptDevice() || {}).name || 'هاتف القسم'; }

function kioskEl() {
  if (!K.el) {
    K.el = document.createElement('div');
    K.el.id = 'kiosk';
    document.body.appendChild(K.el);
  }
  return K.el;
}

function openKiosk() {
  kioskEl();
  lockdown(true);
  K.panel = null;
  kioskIdle();
  startPolling();
  keepAwake();
  armAudio();   // التطبيق المثبت يسمح بالصوت تلقائياً، وإلا يُفعَّل بأول لمسة للشاشة
  if (!BAT && navigator.getBattery) navigator.getBattery().then(function (b) { BAT = b; }, function () {});
}

/* ----- القفل: الرجوع، القائمة، مغادرة الصفحة، ملء الشاشة -----
   زر الرجوع: يحتفظ التطبيق دائماً بثلاث «خطوات رجوع» احتياطية تُجدَّد مع كل لمسة للشاشة،
   فلا يصل الرجوع المتكرر إلى خارج التطبيق. ومتصفح Chrome الحديث يلغي الرجوع نفسه (Navigation API). */
var GUARD = 3;
function guardLevel() { return (history.state && history.state.kg) || 0; }
function fillGuard() {
  for (var i = guardLevel() + 1; i <= GUARD; i++) history.pushState({ kiosk: 1, kg: i }, '');
}
function lockdown(on) {
  document.body.classList.toggle('kiosk-on', on);
  if (on && !K.locked) {
    K.locked = true;
    if (!guardLevel()) history.replaceState({ kiosk: 1, kg: 0 }, '');
    fillGuard();
    window.addEventListener('popstate', onKioskBack);
    document.addEventListener('pointerdown', onKioskTouch, true);
    document.addEventListener('contextmenu', noMenu, true);
    window.addEventListener('beforeunload', onKioskUnload);
    if (window.navigation && navigation.addEventListener) navigation.addEventListener('navigate', onKioskNavigate);
  } else if (!on && K.locked) {
    K.locked = false;
    window.removeEventListener('popstate', onKioskBack);
    document.removeEventListener('pointerdown', onKioskTouch, true);
    document.removeEventListener('contextmenu', noMenu, true);
    window.removeEventListener('beforeunload', onKioskUnload);
    if (window.navigation && navigation.removeEventListener) navigation.removeEventListener('navigate', onKioskNavigate);
  }
}
function onKioskNavigate(e) {
  if (!K.locked || K.allowUnload || e.navigationType !== 'traverse' || !e.cancelable) return;
  e.preventDefault();
  backPressed();
}
function onKioskBack() {
  if (guardLevel() < 1) history.pushState({ kiosk: 1, kg: 1 }, '');
  backPressed();
}
function backPressed() {
  if (K.mode === 'pin') return kioskBack();
  toast('وضع القسم مقفل — لا يمكن الخروج منه', 'bad');
}
/** كل لمسة: تجدد حماية زر الرجوع، وتفعّل إذن الصوت مرة واحدة (بلا أي صوت)، وتعيد ملء الشاشة */
function onKioskTouch() {
  fillGuard();
  if (K.mode === 'idle') saverArm();   // اللمسة توقظ الشاشة الخافتة
  if (K.mode !== 'auth' && (!ALARM.ok || (K.alarmOn && ALARM.el && ALARM.el.paused))) armAudio();
  if (document.fullscreenElement === null && document.documentElement.requestFullscreen && K.mode !== 'auth' && !$('#sheet-root .veil')) {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(function () {});
  }
  if (K.panel) panelActivity();
}
function noMenu(e) { e.preventDefault(); }
function onKioskUnload(e) { if (K.allowUnload) return; e.preventDefault(); e.returnValue = ''; }

function keepAwake() {
  if (!('wakeLock' in navigator) || document.hidden) return;
  navigator.wakeLock.request('screen').then(function (l) { K.wake = l; }, function () {});
}
document.addEventListener('visibilitychange', function () {
  if (document.hidden) return;
  if (K.el) {
    keepAwake();
    if (K.mode !== 'auth') { if (!ALARM.ok || K.alarmOn) armAudio(); pollKiosk(); }
  }
  pollRev();
});

/* ----- الصوت -----
   لا يصدر أي صوت إطلاقاً خارج الإنذار. عند أول لمسة للشاشة يُفتح «إذن الصوت» بتشغيل لحظي بمستوى صفر
   ثم إيقاف فوري، فيرن الجرس لاحقاً بأعلى صوت دون الحاجة للمس الشاشة. */
function alarmEl() {
  if (ALARM.el) return ALARM.el;
  var a = new Audio(SND.url('alarm'));
  a.loop = true; a.preload = 'auto';
  a.setAttribute('playsinline', '');
  // أثناء الإنذار فقط: لا شيء من خارج التطبيق يوقف الجرس (أزرار الوسائط، الإشعار، سماعة بلوتوث)
  a.addEventListener('pause', function () {
    if (!K.alarmOn || !K.el) return;
    setTimeout(function () { if (K.alarmOn && a.paused) a.play().catch(audioBlocked); }, 250);
  });
  ALARM.el = a;
  if ('mediaSession' in navigator) {
    ['pause', 'stop'].forEach(function (x) {
      try { navigator.mediaSession.setActionHandler(x, function () { if (K.alarmOn) a.play().catch(audioBlocked); }); } catch (e) {}
    });
  }
  return a;
}
function audioBlocked() { ALARM.ok = false; kioskBadges(); }
function armAudio() {
  if (K.mode === 'auth') return Promise.resolve(false);
  var a = alarmEl();
  if (K.alarmOn) {
    a.muted = false; a.volume = 1;
    return a.play().then(function () { ALARM.ok = true; kioskBadges(); return true; }, function () { audioBlocked(); return false; });
  }
  if (ALARM.ok || ALARM.arming) return Promise.resolve(ALARM.ok);
  ALARM.arming = true;
  a.volume = 0;
  if (isIOS) a.muted = true;   // iPhone يتجاهل مستوى الصوت
  return a.play().then(function () {
    ALARM.arming = false;
    if (!K.alarmOn) { a.pause(); try { a.currentTime = 0; } catch (e) {} }
    a.volume = 1; a.muted = false;
    ALARM.ok = true; kioskBadges();
    return true;
  }, function () {
    ALARM.arming = false; a.volume = 1; a.muted = false;
    audioBlocked();
    return false;
  });
}
function ringOn() {
  if (K.alarmOn) return;
  K.alarmOn = true;
  var a = alarmEl();
  try { a.currentTime = 0; } catch (e) {}
  a.muted = false; a.volume = 1;
  a.play().then(function () { ALARM.ok = true; kioskBadges(); }, audioBlocked);
  clearInterval(K.vib);
  var buzz = function () { if (navigator.vibrate) try { navigator.vibrate([700, 250, 700, 250]); } catch (e) {} };
  buzz();
  K.vib = setInterval(buzz, 2000);
  fullyAlarm();
  kioskBadges();
}
function ringOff() {
  clearTimeout(K.testTimer);
  if (!K.alarmOn) return;
  K.alarmOn = false;
  if (ALARM.el) { ALARM.el.pause(); try { ALARM.el.currentTime = 0; } catch (e) {} }
  clearInterval(K.vib); K.vib = 0;
  if (navigator.vibrate) try { navigator.vibrate(0); } catch (e) {}
  kioskBadges();
}
/** هل الجولة الحالية ما زالت تحتاج الجرس */
function roundLive() {
  var d = K.round;
  return !!(d && d.until > Date.now() && (d.done || []).length < d.people.length);
}
/** Fully Kiosk Browser (اختياري): يضيء الشاشة ويرفع صوت الوسائط لأقصى حد ويجلب التطبيق للأمام */
function fullyAlarm() {
  var f = window.fully;
  if (!f) return;
  try { f.turnScreenOn(); } catch (e) {}
  try { f.bringToForeground(); } catch (e) {}
  try { f.setAudioVolume(100, 3); } catch (e) {}
}

/* ----- الاتصال بالخادم: كل 6 ثوانٍ، ومعه «نبض» الهاتف للإدارة ----- */
function startPolling() {
  clearInterval(K.timer);
  pollKiosk();
  K.timer = setInterval(pollKiosk, 6000);
}
function kioskState() {
  return { armed: !!ALARM.ok, vis: !document.hidden, ring: K.alarmOn,
           bat: BAT ? BAT.level : null, chg: BAT ? BAT.charging : null };
}
function pollKiosk() {
  if (!K.el || K.polling || K.mode === 'auth' || !S.token) return;
  K.polling = true;
  callQuiet('kioskPoll', { state: kioskState() }).then(function (res) {
    K.polling = false;
    if (!K.el || K.mode === 'auth') return;
    if (!res.ok) {
      if (res.code === 'AUTH') return authLost();
      K.net = false;
      return kioskBadges();
    }
    K.net = true;
    var d = res.data;
    if (d.cmd) setTimeout(function () { if (K.el && K.mode !== 'auth') kioskCommand(d.cmd); }, 0);   // بعد تحديث حالة الجولة
    // انتهت مهلة فتح اللوحة في الخادم (5 دقائق) فتُقفل هنا أيضاً
    if (K.panel && K.panel.how !== 'offline' && !d.unlocked && Date.now() - K.panel.at > 15000) closePanel();
    if (!d.active) {
      if (K.round) {
        K.round = null; ringOff(); stopCamera(); K.pick = null;
        clearTimeout(K.doneTimer); K.doneTimer = 0;
        if (!K.panel) kioskIdle();
      } else kioskBadges();
      return;
    }
    var isNew = !K.round || K.round.id !== d.id;
    d.until = Date.now() + d.secondsLeft * 1000;
    K.round = d;
    if (isNew) {
      K.pick = null; K.doneFor = ''; clearTimeout(K.doneTimer); K.doneTimer = 0;
      stopCamera();
      if (K.ackFor !== d.id) {
        K.ackFor = d.id;
        callQuiet('kioskAck', { roundId: d.id }).then(function (r) { if (!r.ok) K.ackFor = ''; });
      }
      if (K.panel) closePanel(true);   // الإنذار له الأولوية
    }
    var complete = (d.done || []).length >= d.people.length;
    if (complete) ringOff(); else ringOn();
    if (K.panel || K.pick) return;                    // اللوحة مفتوحة أو موظف في منتصف الإثبات
    if (complete && K.doneFor === d.id) return;       // عُرض الاكتمال وعادت الشاشة للانتظار
    kioskAlarm();
  });
}

/** أوامر الإدارة عن بعد */
function kioskCommand(c) {
  if (c.cmd === 'unlock') return openPanel('remote', c.by);
  if (c.cmd === 'test') {
    toast('اختبار الجرس من الإدارة', 'ok');
    testRing(6000);
  }
}
function testRing(ms) {
  ringOn();
  clearTimeout(K.testTimer);
  K.testTimer = setTimeout(function () { if (!roundLive()) ringOff(); }, ms);
}

/* ----- الشاشات ----- */
function kioskBadges() {
  var box = K.el && $('#kbadges', K.el);
  if (!box) return;
  var out = [];
  out.push(K.net ? ['ok', 'متصل بالنظام'] : ['bad', 'لا يوجد اتصال بالإنترنت — تتم إعادة المحاولة']);
  out.push(ALARM.ok ? ['ok', 'الصوت جاهز للإنذار'] : ['bad', 'المس الشاشة لتفعيل الصوت']);
  if (BAT) out.push(BAT.charging ? ['ok', 'على الشاحن ' + Math.round(BAT.level * 100) + '%'] : [BAT.level < 0.3 ? 'bad' : 'warn', 'ليس على الشاحن ' + Math.round(BAT.level * 100) + '%']);
  box.innerHTML = out.map(function (b) { return '<span class="kb ' + b[0] + '">' + esc(b[1]) + '</span>'; }).join('');
}

function lockButton() { return '<button class="klock" id="klock" aria-label="لوحة هاتف القسم">' + icon('lock') + '</button>'; }

function kioskIdle() {
  if (!K.el) return;
  K.mode = 'idle';
  clearInterval(K.clock);
  K.el.className = 'idle ready';
  K.el.innerHTML = lockButton() + '<div class="kmove"><img src="icons/logo.png" alt="" width="96" height="96"><h1>' + esc(deptTitle()) + '</h1>' +
    '<div class="clock" id="kclock"></div><p>وضع القسم يعمل — بانتظار طلب الإدارة</p>' +
    '<div class="kbadges" id="kbadges"></div>' + (K.lastDone ? '<p class="mute">' + esc(K.lastDone) + '</p>' : '') + '</div>';
  $('#klock', K.el).onclick = kioskUnlock;
  var tickClock = function () { var c = $('#kclock', K.el); if (c) c.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  tickClock();
  K.clock = setInterval(tickClock, 15000);
  kioskBadges();
  saverArm();
}

/* ----- حماية الشاشة من الاحتراق (وضع الانتظار فقط) -----
   بعد دقيقة دون لمس: خلفية سوداء ومحتوى خافت يتحرك موضعه كل دقيقة، فلا تبقى صورة ثابتة على الشاشة.
   أي لمسة أو إنذار يعيد الشاشة كاملة فوراً. */
var SAVER_AFTER = 60000;
function saverArm() {
  clearTimeout(K.saverTimer);
  saverOff();
  if (K.mode === 'idle') K.saverTimer = setTimeout(saverOn, SAVER_AFTER);
}
function saverOn() {
  if (!K.el || K.mode !== 'idle' || $('#sheet-root .veil')) return saverArm();
  K.el.classList.add('saver');
  saverShift();
  clearInterval(K.shiftTimer);
  K.shiftTimer = setInterval(saverShift, 60000);
}
function saverShift() {
  if (!K.el || K.mode !== 'idle') return saverOff();
  var r = function (n) { return Math.round(Math.random() * 2 * n - n) + 'px'; };
  K.el.style.setProperty('--sx', r(Math.min(40, innerWidth * 0.08)));
  K.el.style.setProperty('--sy', r(Math.min(160, innerHeight * 0.18)));
}
function saverOff() {
  clearInterval(K.shiftTimer); K.shiftTimer = 0;
  if (K.el && K.el.classList.contains('saver')) { K.el.classList.remove('saver'); K.wokeAt = Date.now(); }
}

/* قائمة الأسماء أثناء الإنذار */
function kioskAlarm() {
  if (!K.el || !K.round) return;
  clearTimeout(K.saverTimer); saverOff();
  K.mode = 'alarm';
  clearInterval(K.clock);
  var d = K.round, done = d.done || [], complete = done.length >= d.people.length;
  K.el.className = complete ? 'alarm complete' : 'alarm';
  K.el.innerHTML = lockButton() + '<div class="khead"><h1>' + (complete ? '✓ اكتمل إثبات حضور الجميع' : 'إثبات حضور مفاجئ') + '</h1>' +
    '<div class="count" id="kleft"></div><p id="kprog">أثبت ' + done.length + ' من ' + d.people.length + '</p><div class="kbadges" id="kbadges"></div></div>' +
    '<div class="kgrid" id="kgrid"></div><p class="kfoot">' + (complete ? 'سكت الجرس تلقائياً بعد إثبات آخر شخص'
      : 'اختر اسمك واكتب رمز PIN، ثم تُلتقط صورتك أو تُطلب بصمتك. الجرس يسكت تلقائياً بعد إثبات الجميع') + '</p>';
  $('#klock', K.el).onclick = kioskUnlock;
  $('#kgrid', K.el).innerHTML = d.people.map(function (p) {
    var ok = done.indexOf(p.id) > -1;
    return '<button class="kn' + (ok ? ' ok' : '') + '" data-id="' + p.id + '"' + (ok ? ' disabled' : '') + '><b>' + esc(p.name) + '</b><small>' +
      (ok ? '✓ تم الإثبات' : esc(p.title) + (p.mode === 'finger' ? ' · بصمة' : '')) + '</small></button>';
  }).join('');
  on($('#kgrid', K.el), 'id', function (id) { kioskPin(id); });
  var paintLeft = function () {
    var left = Math.max(0, Math.round((d.until - Date.now()) / 1000));
    var lb = $('#kleft', K.el);
    if (!lb) return clearInterval(K.clock);
    lb.textContent = pad(Math.floor(left / 60)) + ':' + pad(left % 60);
    if (left <= 0) { clearInterval(K.clock); K.round = null; ringOff(); kioskIdle(); }
  };
  paintLeft();
  K.clock = setInterval(paintLeft, 1000);
  if (complete) {
    ringOff();
    if (K.doneFor !== d.id && !K.doneTimer) {
      K.doneTimer = setTimeout(function () {
        K.doneTimer = 0; K.doneFor = d.id;
        K.lastDone = 'آخر جولة (' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '): أثبت الجميع حضورهم ✓';
        if (K.mode === 'alarm') kioskIdle();
      }, 45000);
    }
  }
  kioskBadges();
}

/* ----- لوحة هاتف القسم (مقفلة) ----- */
function kioskUnlock() {
  if (K.panel || $('#sheet-root .veil')) return;
  if (Date.now() - (K.wokeAt || 0) < 600) return;   // اللمسة التي أيقظت الشاشة لا تفتح النافذة
  openSheet('<h2>لوحة هاتف القسم</h2><p class="mute" style="margin-bottom:12px">للمسؤول فقط. أدخل كلمة مرور حساب القسم، أو تفتحها الإدارة عن بعد من حسابها.</p>' +
    '<form autocomplete="off"><label class="f">كلمة مرور القسم<input type="password" name="pw" required autocomplete="off"></label>' +
    '<div class="actions"><button type="button" class="btn soft" data-x>إلغاء</button><button class="btn">' + icon('lock') + 'فتح</button></div></form>', function (el) {
    var f = $('form', el), auto = setTimeout(closeSheet, 60000);
    $('[data-x]', el).onclick = function () { clearTimeout(auto); closeSheet(); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var pw = f.pw.value, btn = $('button:not([type])', f);
      run(btn, function () {
        return post('deptUnlock', { password: pw }).then(function (res) {
          if (res.ok) { clearTimeout(auto); rememberDeptPw(pw); return openPanel('password'); }
          if (res.code === 'NET') {
            return checkDeptPwOffline(pw).then(function (ok) {
              if (ok) { clearTimeout(auto); openPanel('offline'); }
              else toast('لا يوجد اتصال، وكلمة المرور لا تطابق آخر كلمة محفوظة على الهاتف', 'bad');
            });
          }
          if (res.code === 'AUTH') { clearTimeout(auto); closeSheet(); return authLost(); }
          f.pw.value = '';
          toast(res.error, 'bad');
        });
      });
    };
    setTimeout(function () { try { f.pw.focus(); } catch (e) {} }, 200);
  });
}

function kbtn(k, ic, title, sub, cls) {
  return '<button class="kpbtn ' + (cls || '') + '" data-kp="' + k + '">' + icon(ic) + '<span><b>' + title + '</b><small>' + sub + '</small></span></button>';
}

function openPanel(how, by) {
  closeSheet();
  stopCamera(); K.pick = null; K.pin = ''; K.busy = false;
  K.panel = { how: how, by: by || '', at: Date.now() };
  K.mode = 'panel';
  clearInterval(K.clock);
  panelActivity();
  K.el.className = 'panel';
  K.el.innerHTML = '<div class="khead"><div class="kpanel-ico">' + icon('lock') + '</div><h1>لوحة هاتف القسم</h1><p>' + esc(deptTitle()) + '</p>' +
    '<p class="mute">' + (how === 'remote' ? 'فُتحت عن بعد بواسطة ' + esc(by) : how === 'offline' ? 'فُتحت بدون إنترنت — الخيارات التي تحتاج الخادم لن تعمل' : 'فُتحت بكلمة مرور القسم') +
    ' · تُقفل تلقائياً بعد دقيقتين دون استخدام</p></div>' +
    (K.alarmOn ? '<p class="note bad kpnote">جولة إثبات حضور جارية — الجرس يستمر حتى يثبت الجميع</p>' : '') +
    '<div class="kpanel">' +
      kbtn('fingers', 'finger', 'بصمات الموظفات', 'تسجيل بصمة إثبات الحضور على هذا الهاتف') +
      kbtn('test', 'alarm', 'اختبار الجرس', 'يرن 5 ثوانٍ بأعلى صوت') +
      kbtn('push', 'bell', pushOn() ? 'الإشعارات مفعّلة — إرسال تجريبي' : 'تفعيل إشعارات الهاتف', 'توقظ الهاتف بالإنذار حتى لو كانت الشاشة مطفأة') +
      kbtn('setup', 'cog', 'تعليمات قفل الهاتف', 'تثبيت الشاشة، البطارية، الصوت') +
      kbtn('reload', 'refresh', 'تحديث التطبيق', 'يعيد التحميل ويعود لوضع القسم مباشرة') +
      kbtn('logout', 'back', 'الخروج من حساب القسم', 'يُنهي وضع القسم على هذا الهاتف', 'danger') +
    '</div><button class="btn block" id="kclose">' + icon('lock') + 'إقفال والعودة لوضع القسم</button>';
  $('#kclose', K.el).onclick = function () { closePanel(); };
  on(K.el, 'kp', function (k, btn) {
    panelActivity();
    if (k === 'fingers') return panelFingers();
    if (k === 'test') { testRing(5000); return toast('اختبار الجرس 5 ثوانٍ', 'ok'); }
    if (k === 'push') return run(btn, function () { return pushOn() ? testPush() : enablePush().then(function () { if (K.panel) openPanel(K.panel.how, K.panel.by); }); });
    if (k === 'setup') return setupGuideSheet();
    if (k === 'reload') { K.allowUnload = true; return location.reload(); }
    if (k === 'logout') {
      return confirmSheet('الخروج من حساب القسم', 'سيتوقف وضع القسم على هذا الهاتف ولن يرن عند طلب الإدارة حتى يُسجَّل الدخول بحساب القسم من جديد.', 'خروج', function () {
        if (K.panel && K.panel.how === 'offline') { exitDept(); return Promise.resolve(); }
        return call('logout').then(exitDept);
      }, true);
    }
  });
  toast('فُتحت لوحة هاتف القسم', 'ok');
}
function panelActivity() {
  clearTimeout(K.panelTimer);
  K.panelTimer = setTimeout(function () { closePanel(); }, 120000);
}
function closePanel(silent) {
  if (!K.panel) return;
  K.panel = null;
  clearTimeout(K.panelTimer);
  closeSheet();
  if (S.token) callQuiet('deptLock');
  if (K.round && K.round.until > Date.now()) kioskAlarm(); else kioskIdle();
  if (!silent) toast('أُقفلت لوحة هاتف القسم', 'ok');
}

/** إنهاء وضع القسم على هذا الهاتف (من اللوحة المفتوحة فقط) */
function exitDept() {
  setDeptDevice(null);
  try { localStorage.removeItem(DEPT_PW); } catch (e) {}
  var el = K.el;
  K.el = null; K.panel = null; K.round = null; K.pick = null; K.mode = '';
  ringOff(); stopCamera();
  clearInterval(K.timer); clearInterval(K.clock); clearTimeout(K.panelTimer); clearTimeout(K.doneTimer);
  if (ALARM.el) { ALARM.ok = false; ALARM.el.pause(); }
  if (K.wake && K.wake.release) K.wake.release();
  lockdown(false);
  if (el) el.remove();
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  closeSheet();
  S.token = ''; S.me = null; MEMO = {}; clearSaved(); store.set('');
  showLogin();
  toast('تم الخروج من حساب القسم', 'ok');
}

/** تسجيل بصمات الموظفات (اللاتي اخترن البصمة) على هذا الهاتف */
function panelFingers() {
  call('deptTeam').then(function (list) {
    openSheet('<h2>' + icon('finger') + ' بصمات الموظفات</h2>' +
      '<p class="note">١. أضف بصمة الموظفة أولاً في إعدادات هذا الهاتف (الأمان ← بصمة الإصبع). يتسع الهاتف عادةً لـ 5 بصمات.<br>٢. اضغط «تسجيل» بجانب اسمها، ثم تضع إصبعها على المستشعر.</p>' +
      '<p class="mute" style="margin:0 0 10px">تظهر هنا فقط من اختار لها المشرف «إثبات الحضور بالبصمة».</p>' +
      (list.length ? list.map(function (n) {
        return '<div class="card between"><div><b>' + esc(n.name) + '</b><p class="mute">' + esc(n.title) + ' · ' +
          (n.enrolled ? '<span class="okt">✓ مسجلة</span>' : '<span class="badt">لم تُسجَّل بعد</span>') + '</p></div><div class="actions" style="margin:0">' +
          '<button class="btn sm" data-enroll="' + n.id + '">' + (n.enrolled ? 'إعادة' : 'تسجيل') + '</button>' +
          (n.enrolled ? '<button class="btn danger sm" data-unenroll="' + n.id + '">حذف</button>' : '') + '</div></div>';
      }).join('') : empty('لا يوجد موظفون بإثبات البصمة في هذا القسم', 'finger')), function (el) {
      el.addEventListener('pointerup', panelActivity);
      var nameOf = function (id) { return (list.filter(function (n) { return n.id === id; })[0] || {}).name || ''; };
      on(el, 'unenroll', function (id, btn) {
        run(btn, function () { return call('bioRemove', { purpose: 'presence', nurseId: id }).then(function () { toast('حُذفت البصمة', 'ok'); panelFingers(); }); });
      });
      bioAvailable().then(function (ok) {
        if (!ok) {
          el.querySelectorAll('[data-enroll]').forEach(function (b) { b.disabled = true; });
          return toast('هذا الهاتف أو المتصفح لا يدعم البصمة. استخدم هاتف أندرويد ببصمة إصبع والتطبيق مثبت من Chrome', 'bad');
        }
        on(el, 'enroll', function (id, btn) {
          run(btn, function () {
            return call('bioRegisterStart', { purpose: 'presence', nurseId: id }).then(function (opt) {
              return bioCreate(opt).then(function (data) {
                return call('bioRegister', data).then(function () { toast('تم تسجيل بصمة ' + nameOf(id), 'ok'); panelFingers(); });
              }, function (e) { toast(bioError(e), 'bad'); });
            });
          });
        });
      });
    });
  });
}

function setupGuideSheet() {
  openSheet('<h2>' + icon('cog') + ' قفل هاتف القسم بالكامل</h2>' +
    '<p class="mute" style="margin-bottom:10px">التطبيق نفسه لا يخرج من وضع القسم أبداً. لكن زر الشاشة الرئيسية وقائمة التطبيقات الأخيرة يتحكم بهما نظام أندرويد، ويُقفلان بميزة «تثبيت الشاشة» المدمجة:</p>' +
    '<p class="note"><b>١. تفعيل تثبيت الشاشة (مرة واحدة):</b><br>الإعدادات ← الأمان (أو: الأمان والخصوصية ← إعدادات أمان أخرى) ← <b>تثبيت التطبيق / Pin app</b> ← تشغيل، وفعّل <b>«طلب رمز PIN قبل إلغاء التثبيت»</b>.</p>' +
    '<p class="note"><b>٢. تثبيت التطبيق:</b><br>افتح التطبيق ← زر التطبيقات الأخيرة (▢) ← اضغط أيقونة التطبيق أعلى نافذته ← <b>تثبيت</b>. لا يُلغى إلا برمز قفل الهاتف، فلا تعطه لأحد.</p>' +
    '<p class="note"><b>٣. الطاقة والصوت:</b><br>الهاتف على الشاحن دائماً · صوت الوسائط على الأعلى · الإعدادات ← التطبيقات ← جداول التمريض (و Chrome) ← البطارية ← <b>غير مقيد</b> · مهلة إطفاء الشاشة أطول مدة.</p>' +
    '<p class="note warn"><b>للعلم:</b> زر الطاقة يطفئ الشاشة فقط ولا يوقف وضع القسم؛ الإنذار يوقظ الهاتف بإشعار عاجل، ويستمر الصوت. أزرار رفع وخفض الصوت يتحكم بها النظام ولا يستطيع أي تطبيق ويب منعها — لذلك يظهر للإدارة دائماً أن الإنذار وصل للهاتف ورنّ، ووقت ذلك.</p>' +
    '<div class="actions"><button class="btn" data-x>تم</button></div>', function (el) {
    $('[data-x]', el).onclick = closeSheet;
    el.addEventListener('pointerup', panelActivity);
  });
}

/** شاشة «تسجيل دخول حساب القسم» المقفلة: تظهر على هاتف القسم إن أُلغيت جلسته (كلمة مرور جديدة، إيقاف…) */
function kioskAuth() {
  var dev = deptDevice() || {};
  kioskEl();
  lockdown(true);
  ringOff(); stopCamera();
  clearInterval(K.timer); clearInterval(K.clock); clearTimeout(K.panelTimer);
  K.round = null; K.pick = null; K.panel = null; K.mode = 'auth';
  K.el.className = 'idle auth';
  K.el.innerHTML = '<img src="icons/logo.png" alt="" width="88" height="88"><h1>' + esc(dev.name || 'هاتف القسم') + '</h1>' +
    '<p>هذا الهاتف مخصص لوضع القسم.<br>يلزم تسجيل دخول حساب القسم (لدى الإدارة) لتشغيله.</p>' +
    '<form class="kauth" autocomplete="off"><input name="login" dir="ltr" autocapitalize="off" required placeholder="اسم دخول القسم" value="' + esc(dev.login || '') + '">' +
    '<input name="password" type="password" required placeholder="كلمة مرور القسم" autocomplete="off">' +
    '<button class="btn block">' + icon('lock') + 'تشغيل وضع القسم</button></form>';
  var f = $('form', K.el);
  f.onsubmit = function (e) {
    e.preventDefault();
    var pw = f.password.value;
    run($('button', f), function () {
      return post('login', { login: f.login.value, password: pw, deptOnly: true }).then(function (res) {
        if (!res.ok) { f.password.value = ''; return toast(res.error, 'bad'); }
        loginDone(res.data, pw);
      });
    });
  };
}

/* ----- الإثبات: PIN ثم صورة صامتة، أو PIN ثم البصمة (بدون أي تصوير) ----- */
function stopCamera() {
  if (K.stream) { K.stream.getTracks().forEach(function (t) { t.stop(); }); K.stream = null; }
  clearTimeout(K.idleTimer);
}

function kioskPin(id) {
  var person = K.round && K.round.people.filter(function (p) { return p.id === id; })[0];
  if (!person) return;
  var finger = person.mode === 'finger';
  K.pick = id; K.pin = ''; K.bio = null; K.camErr = '';
  K.mode = 'pin';
  clearInterval(K.clock);
  K.el.className = 'pin';   // الجرس يستمر: قد يكون غيرها لم يسمع بعد
  K.el.innerHTML = '<div class="khead"><h1>' + esc(person.name) + '</h1><p>اكتب رمز PIN الخاص بك</p></div>' +
    '<div class="dots" id="kdots"></div><p class="kerr" id="kerr"></p>' +
    '<div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(function (n) {
      return n === '' ? '<span></span>' : '<button data-k="' + n + '">' + n + '</button>';
    }).join('') + '</div>' +
    (finger
      ? '<div class="kbio">' + icon('finger') + '<small>إثبات بالبصمة — لا يتم تصوير الوجه</small><button class="btn" id="kbiogo" hidden>' + icon('finger') + 'التحقق بالبصمة</button></div>'
      : '<div class="kcam"><video id="kvid" autoplay playsinline muted></video><small>تُلتقط صورتك عند التأكيد وتُحفظ للإدارة</small></div>') +
    '<button class="kx" id="kback">رجوع</button>';
  var dots = function () { $('#kdots', K.el).innerHTML = [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < K.pin.length ? 'on' : '') + '"></i>'; }).join(''); };
  dots();
  if (finger) prefetchBio(id); else startCamera();
  K.idleTimer = setTimeout(kioskBack, 60000);
  $('#kback', K.el).onclick = kioskBack;
  var go = $('#kbiogo', K.el);
  if (go) go.onclick = function () {
    if (K.pin.length < 4) return ($('#kerr', K.el).textContent = 'اكتب رمز PIN أولاً');
    submitFinger(id);
  };
  on(K.el, 'k', function (k) {
    if (K.busy) return;
    $('#kerr', K.el).textContent = '';
    if (k === '⌫') K.pin = K.pin.slice(0, -1);
    else if (K.pin.length < 4) K.pin += k;
    dots();
    if (K.pin.length === 4) finger ? submitFinger(id) : submitPin(id);
  });
}

function kioskBack() {
  stopCamera(); K.pick = null; K.pin = ''; K.busy = false; K.bio = null;
  if (K.panel || !K.el) return;
  if (K.round && K.round.until > Date.now()) { kioskAlarm(); } else { K.round = null; ringOff(); kioskIdle(); }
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

function proofResult(id, res) {
  K.busy = false;
  if (!K.el) return;
  if (res.ok) {
    stopCamera();
    if (K.round && (K.round.done || []).indexOf(id) === -1) K.round.done = (K.round.done || []).concat([id]);
    // بعد إثبات آخر شخص يسكت الجرس تلقائياً
    if (!roundLive()) ringOff();
    if (K.panel || K.pick !== id) return;
    K.mode = 'ok';
    K.el.className = 'okscreen';
    K.el.innerHTML = '<div class="tick">✓</div><h1>تم تسجيل حضورك</h1><p>' + esc(res.data.name) + '</p><p class="mute"><span class="ltr">' + esc(res.data.at.slice(11, 19)) + '</span></p>';
    return setTimeout(function () {
      if (K.pick !== id) return;
      K.pick = null;
      if (K.panel) return;
      if (K.round && K.round.until > Date.now()) kioskAlarm(); else { K.round = null; kioskIdle(); }
      pollKiosk();
    }, 2200);
  }
  if (K.pick !== id || !$('#kerr', K.el)) return;
  K.pin = ''; repaintDots();
  $('#kerr', K.el).textContent = res.error || 'تعذر التسجيل';
  if (/انتهت مدة|أُلغيت|سبق/.test(res.error || '')) setTimeout(kioskBack, 2000);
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
    callQuiet('submitProof', { roundId: K.round.id, nurseId: id, pin: K.pin, photo: photo }).then(function (res) { proofResult(id, res); });
  })();
}

/** رقم التحدي يُجلب لحظة اختيار الاسم، فتظهر نافذة البصمة فور كتابة آخر رقم */
function prefetchBio(id) {
  var mine = { at: Date.now(), res: null };
  K.bio = mine;
  callQuiet('bioPresenceStart', { roundId: K.round.id, nurseId: id }).then(function (res) {
    mine.res = res;
    if (!res.ok && K.bio === mine && K.pick === id && K.el) {
      $('#kerr', K.el).textContent = res.error;
      if (res.code !== 'BIO_NONE') { var b = $('#kbiogo', K.el); if (b) b.hidden = false; }
    }
  });
}

function submitFinger(id) {
  var b = K.bio, go = $('#kbiogo', K.el), err = $('#kerr', K.el);
  if (!bioSupported) { err.textContent = 'هذا الهاتف لا يدعم البصمة في المتصفح'; return; }
  if (!b || !b.res || Date.now() - b.at > 240000) {
    err.textContent = 'جاري التجهيز… ثم اضغط «التحقق بالبصمة»';
    if (go) go.hidden = false;
    if (!b || (b.res && Date.now() - b.at > 240000)) prefetchBio(id);
    return;
  }
  if (!b.res.ok) {
    err.textContent = b.res.error;
    if (b.res.code !== 'BIO_NONE') { prefetchBio(id); if (go) go.hidden = false; }
    return;
  }
  var ch = b.res.data;
  K.bio = null;
  K.busy = true;
  clearTimeout(K.idleTimer);
  if (go) go.hidden = true;
  err.textContent = 'ضع إصبعك على مستشعر البصمة…';
  bioGet(ch.challenge, ch.creds).then(function (a) {
    if (K.el) $('#kerr', K.el).textContent = 'جاري التسجيل…';
    return callQuiet('submitProof', { roundId: K.round.id, nurseId: id, pin: K.pin, bio: a }).then(function (res) {
      // عند الخطأ يُمسح PIN، وكتابته من جديد تطلب البصمة تلقائياً برقم تحدٍ جديد
      if (!res.ok && K.el && K.pick === id) { prefetchBio(id); K.idleTimer = setTimeout(kioskBack, 60000); }
      proofResult(id, res);
    });
  }, function (e) {
    // أُلغيت نافذة البصمة: يبقى PIN مكتوباً وزر «التحقق بالبصمة» يعيد المحاولة
    K.busy = false;
    if (!K.el || K.pick !== id) return;
    $('#kerr', K.el).textContent = bioError(e);
    var g = $('#kbiogo', K.el);
    if (g) g.hidden = false;
    prefetchBio(id);
    K.idleTimer = setTimeout(kioskBack, 60000);
  });
}
function repaintDots() { var d = $('#kdots', K.el); if (d) d.innerHTML = '<i></i><i></i><i></i><i></i>'; }

/* ========== البداية ========== */
function hideSplash() { $('#splash').classList.add('gone'); }
window.addEventListener('load', function () {
  S.token = store.get();
  if (!S.token) return setTimeout(function () { showLogin(); hideSplash(); }, 500);
  // فتح فوري من آخر نسخة محفوظة (من اليوم نفسه)، ثم التحديث من الخادم في الخلفية
  var saved = loadSaved();
  if (saved && saved.me && saved.me.user && !saved.me.user.mustChange && Date.now() - saved.at < 12 * 3600000 &&
      new Date(saved.at).toDateString() === new Date().toDateString()) {
    MEMO = saved.memo || {};
    S.rev = Number(saved.rev) || 0;
    S.meRev = Number(saved.meRev) || 0;
    enter(saved.me);
    setTimeout(hideSplash, 250);
    S.meRev = 0;
    refreshBadges();
    pollRev();
    return;
  }
  var min = new Promise(function (r) { setTimeout(r, 700); });
  Promise.all([post('me'), min]).then(function (r) {
    var res = r[0];
    if (res.ok) { S.meRev = Number(res.rev) || 0; enter(res.data); }
    else { if (res.code === 'AUTH') { store.set(''); clearSaved(); } S.token = res.code === 'AUTH' ? '' : S.token; if (res.code !== 'AUTH') toast(res.error, 'bad'); showLogin(); }
    hideSplash();
  });
});
})();
