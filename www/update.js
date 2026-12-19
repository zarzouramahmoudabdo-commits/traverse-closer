/* تحديث التطبيق من داخله: يقارن رقم البناء مع آخر Release على GitHub */
(function () {
  'use strict';

  var INFO = window.APP_INFO || {};
  var UI = window.UI;
  var CK = 'trav_update_cache';
  var SEEN = 'trav_update_seen';
  var btn = document.getElementById('updBtn');
  var dot = document.getElementById('updDot');
  var latest = null;
  var checking = false;
  var lastCheck = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* تجاهل */ } }

  function isNewer(l) { return !!(l && INFO.build > 0 && l.build > INFO.build); }
  function paint() { dot.hidden = !isNewer(latest); }

  function readCache() {
    try { var c = JSON.parse(lsGet(CK) || 'null'); if (c && c.build) latest = c; } catch (e) { /* تجاهل */ }
  }

  function fetchLatest() {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);
    return fetch('https://api.github.com/repos/' + INFO.repo + '/releases/latest', {
      headers: { 'Accept': 'application/vnd.github+json' },
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer);
      if (r.status === 404) throw new Error('لسه مفيش إصدار منشور على GitHub');
      if (!r.ok) throw new Error('رد GitHub: ' + r.status);
      return r.json();
    }).then(function (j) {
      var m = /(\d+)\s*$/.exec(j.tag_name || '');
      var build = m ? parseInt(m[1], 10) : 0;
      var asset = null;
      (j.assets || []).forEach(function (a) { if (!asset && /\.apk$/i.test(a.name || '')) asset = a; });
      if (!build || !asset) throw new Error('بيانات الإصدار غير مكتملة');
      return {
        build: build,
        version: String(j.tag_name || '').replace(/^v/, ''),
        url: asset.browser_download_url,
        size: asset.size || 0,
        notes: j.body || ''
      };
    }, function (e) { clearTimeout(timer); throw e; });
  }

  function check(manual) {
    if (checking) return Promise.resolve();
    if (!INFO.repo || !INFO.build) {
      if (manual) UI.dialog({ title: 'التحديث', html: '<p>أنت شغال على نسخة تجريبية (مش من APK مبني على GitHub)، فالتحديث التلقائي غير متاح.</p>' });
      return Promise.resolve();
    }
    checking = true; lastCheck = Date.now();
    return fetchLatest().then(function (l) {
      latest = l; lsSet(CK, JSON.stringify(l)); paint();
      checking = false;
      if (manual) showDialog();
      else if (isNewer(l) && lsGet(SEEN) !== String(l.build)) {
        lsSet(SEEN, String(l.build));
        UI.toast('فيه تحديث جديد (' + l.version + ') — اضغط على أيقونة التحديث', 5000);
      }
    }).catch(function (e) {
      checking = false;
      if (manual) {
        UI.dialog({
          title: 'تعذر فحص التحديث',
          html: '<p>' + esc(e && e.message ? e.message : 'تأكد من اتصال الإنترنت وحاول تاني.') + '</p>'
        });
      }
    });
  }

  function mb(n) { return n ? (n / 1048576).toFixed(1) + ' ميجا' : ''; }

  function showDialog() {
    if (isNewer(latest)) {
      var notes = (latest.notes || '').trim();
      UI.dialog({
        title: 'تحديث جديد متاح',
        html: '<p>الإصدار الحالي: <b dir="ltr">' + esc(INFO.version) + '</b><br>الإصدار الجديد: <b dir="ltr">' + esc(latest.version) + '</b>' +
          (latest.size ? ' · ' + mb(latest.size) : '') + '</p>' +
          (notes ? '<pre>' + esc(notes.slice(0, 600)) + '</pre>' : '') +
          '<p class="note">هيتم تنزيل ملف التحديث، وبعدها افتحه واضغط «تثبيت». بياناتك المحفوظة هتفضل زي ما هي. لو أندرويد طلب السماح بالتثبيت من المتصفح، وافق مرة واحدة.</p>',
        buttons: [
          { t: 'تنزيل وتثبيت التحديث', cls: 'p', fn: function () { window.location.href = latest.url; } },
          { t: 'لاحقًا' }
        ]
      });
    } else {
      UI.dialog({
        title: 'التطبيق محدّث',
        html: '<p>أنت على أحدث إصدار: <b dir="ltr">' + esc(INFO.version) + '</b></p>'
      });
    }
  }

  btn.addEventListener('click', function () {
    if (isNewer(latest) && Date.now() - lastCheck < 600000) { showDialog(); return; }
    UI.toast('جاري فحص التحديث…', 1500);
    check(true);
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - lastCheck > 1800000) check(false);
  });

  readCache(); paint();
  setTimeout(function () { check(false); }, 1500);
})();
