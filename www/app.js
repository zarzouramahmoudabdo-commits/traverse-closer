/* واجهة تطبيق تقفيل الترافيرس */
(function () {
  'use strict';

  var C = window.TravCalc;
  var INFO = window.APP_INFO || {};
  var KEY = 'trav_state_v1';

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nameAt(i) {
    var L = String.fromCharCode(65 + (i % 26));
    return i >= 26 ? L + Math.floor(i / 26) : L;
  }

  /* ---------- الحالة ---------- */
  function bp(n) { return { n: n, E: '', N: '' }; }
  function bl(n) { return { n: n, az: '', D: '' }; }
  function br(n) { return { n: n, ang: '', D: '' }; }

  function defaults() {
    return {
      mode: 'pts', method: 'bowditch', dec: 3, closed: true,
      pts: [bp('A'), bp('B'), bp('C'), bp('D'), bp('A')],
      trueEnd: { E: '', N: '' },
      start: { n: 'A', E: '', N: '' },
      legs: [bl('B'), bl('C'), bl('D'), bl('E'), bl('A')],
      poly: { E: '', N: '', az: '', cw: true, rows: [br('A'), br('B'), br('C'), br('D'), br('E')] }
    };
  }

  var SAMPLES = {
    pts: {
      pts: [
        { n: 'A', E: '1000.000', N: '1000.000' }, { n: 'B', E: '1152.340', N: '1010.120' },
        { n: 'C', E: '1175.880', N: '1130.450' }, { n: 'D', E: '1040.210', N: '1155.730' },
        { n: 'A', E: '1000.043', N: '999.971' }
      ]
    },
    legs: {
      start: { n: 'A', E: '500.000', N: '500.000' },
      legs: [
        { n: 'B', az: '54 47 24', D: '104.416' }, { n: 'C', az: '141 23 20', D: '88.933' },
        { n: 'D', az: '200 51 26', D: '85.409' }, { n: 'E', az: '258 52 02', D: '81.320' },
        { n: 'A', az: '343 43 28', D: '109.185' }
      ]
    },
    poly: {
      poly: {
        E: '500.000', N: '500.000', az: '54 47 16', cw: true,
        rows: [
          { n: 'A', ang: '108 56 19', D: '104.416' }, { n: 'B', ang: '93 23 43', D: '88.933' },
          { n: 'C', ang: '120 32 19', D: '85.409' }, { n: 'D', ang: '121 58 51', D: '81.320' },
          { n: 'E', ang: '95 08 54', D: '109.185' }
        ]
      }
    }
  };

  var S = load();
  var lastText = '';

  function load() {
    var d = defaults();
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        ['mode', 'method', 'dec', 'closed'].forEach(function (k) { if (s[k] !== undefined) d[k] = s[k]; });
        if (Array.isArray(s.pts) && s.pts.length >= 3) d.pts = s.pts;
        if (s.trueEnd) d.trueEnd = s.trueEnd;
        if (s.start) d.start = s.start;
        if (Array.isArray(s.legs) && s.legs.length >= 2) d.legs = s.legs;
        if (s.poly && Array.isArray(s.poly.rows) && s.poly.rows.length >= 3) d.poly = s.poly;
      }
    } catch (e) { /* تجاهل */ }
    if (['pts', 'legs', 'poly'].indexOf(d.mode) < 0) d.mode = 'pts';
    if (['bowditch', 'transit', 'equal'].indexOf(d.method) < 0) d.method = 'bowditch';
    d.dec = [2, 3, 4, 5].indexOf(Number(d.dec)) < 0 ? 3 : Number(d.dec);
    return d;
  }
  var saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* تجاهل */ }
    }, 250);
  }

  function getP(path) {
    var p = path.split('.'), o = S;
    for (var i = 0; i < p.length; i++) { if (o == null) return ''; o = o[p[i]]; }
    return o;
  }
  function setP(path, v) {
    var p = path.split('.'), o = S;
    for (var i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = v;
  }

  /* ---------- نافذة وتنبيه ---------- */
  var UI = {
    toast: function (msg, ms) {
      var t = $('#toast');
      t.textContent = msg; t.hidden = false;
      clearTimeout(UI._tt);
      UI._tt = setTimeout(function () { t.hidden = true; }, ms || 2600);
    },
    close: function () { $('#modal').hidden = true; },
    dialog: function (o) {
      $('#toast').hidden = true;
      $('#mTitle').textContent = o.title || '';
      $('#mBody').innerHTML = o.html || '';
      var b = $('#mBtns'); b.innerHTML = '';
      (o.buttons || [{ t: 'تمام' }]).forEach(function (x) {
        var el = document.createElement('button');
        el.type = 'button'; el.textContent = x.t; if (x.cls) el.className = x.cls;
        el.onclick = function () { UI.close(); if (x.fn) x.fn(); };
        b.appendChild(el);
      });
      $('#modal').hidden = false;
    }
  };
  window.UI = UI;
  $('#modal').addEventListener('click', function (e) { if (e.target === this) UI.close(); });

  /* ---------- رسم المدخلات ---------- */
  var HINTS = {
    pts: 'أدخل نقطة البداية ثم النقاط الوسطية ثم نقطة النهاية (إحداثياتها المحسوبة قبل التقفيل). البرنامج يحسب خطأ القفل ويوزعه على النقاط الوسطية.',
    legs: 'أدخل إحداثيات البداية، ثم لكل ضلع: الأزيموت والطول. الزاوية تُكتب عشرية (54.79) أو درجة دقيقة ثانية (54 47 24).',
    poly: 'مضلع مقفول: أدخل الزوايا الداخلية المقاسة عند كل محطة وطول الضلع الخارج منها. البرنامج يوزع خطأ الزوايا أولًا ثم خطأ الأطوال.'
  };

  function inp(path, ph, kind, extra) {
    var v = getP(path);
    var cls = 'in' + (kind === 'name' ? ' name' : '');
    var im = kind === 'num' ? 'decimal' : 'text';
    return '<input class="' + cls + '" data-p="' + path + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '"' +
      ' inputmode="' + im + '" autocomplete="off" autocapitalize="off" spellcheck="false"' +
      (kind === 'name' ? ' dir="auto"' : ' dir="ltr"') + (extra || '') + '>';
  }
  function cell(cap, html) { return '<div><span class="cap">' + cap + '</span>' + html + '</div>'; }
  function del(act) { return '<button type="button" class="del" data-act="' + act + '" aria-label="حذف">×</button>'; }
  function delPh() { return '<button type="button" class="del ph" tabindex="-1" aria-hidden="true">×</button>'; }

  function trueEndBlock() {
    if (S.closed) return '';
    return '<div class="sub">إحداثيات نقطة النهاية الحقيقية (المعلومة)</div>' +
      '<div class="r r3">' + cell('الاسم', '<div class="in name" style="display:flex;align-items:center;color:var(--mute)">نهاية</div>') +
      cell('E (شرق)', inp('trueEnd.E', '0.000', 'num')) + cell('N (شمال)', inp('trueEnd.N', '0.000', 'num')) + delPh() + '</div>';
  }

  function renderInputs() {
    var h = '', i;
    if (S.mode === 'pts') {
      h += '<div class="rows">';
      S.pts.forEach(function (p, k) {
        var last = k === S.pts.length - 1;
        var role = k === 0 ? '<span class="role s">بداية</span>' : last ? '<span class="role e">نهاية</span>' : '<span class="role">وسطية</span>';
        h += '<div class="r r3">' +
          '<div>' + role + inp('pts.' + k + '.n', nameAt(k), 'name') + '</div>' +
          cell('E (شرق)', inp('pts.' + k + '.E', '0.000', 'num')) +
          cell('N (شمال)', inp('pts.' + k + '.N', '0.000', 'num')) +
          ((k === 0 || last) ? delPh() : del('delPt:' + k)) + '</div>';
      });
      h += '</div><button type="button" class="add" data-act="addPt">+ إضافة نقطة وسطية</button>' + trueEndBlock();
    } else if (S.mode === 'legs') {
      h += '<div class="r r3"><div><span class="role s">بداية</span>' + inp('start.n', 'A', 'name') + '</div>' +
        cell('E (شرق)', inp('start.E', '0.000', 'num')) + cell('N (شمال)', inp('start.N', '0.000', 'num')) + delPh() + '</div>';
      h += '<div class="sub">الأضلاع (من النقطة السابقة إلى...)</div><div class="rows">';
      S.legs.forEach(function (l, k) {
        var last = k === S.legs.length - 1;
        h += '<div class="r r3">' +
          '<div>' + (last ? '<span class="role e">نهاية</span>' : '<span class="role">إلى</span>') + inp('legs.' + k + '.n', nameAt(k + 1), 'name') + '</div>' +
          cell('الأزيموت', inp('legs.' + k + '.az', '54 47 24', 'text')) +
          cell('الطول (م)', inp('legs.' + k + '.D', '0.000', 'num')) +
          (S.legs.length > 2 ? del('delLeg:' + k) : delPh()) + '</div>';
      });
      h += '</div><button type="button" class="add" data-act="addLeg">+ إضافة ضلع</button>' + trueEndBlock();
    } else {
      h += '<div class="r r3"><div><span class="role s">البداية</span>' + inp('poly.rows.0.n', 'A', 'name') + '</div>' +
        cell('E (شرق)', inp('poly.E', '0.000', 'num')) + cell('N (شمال)', inp('poly.N', '0.000', 'num')) + delPh() + '</div>';
      h += '<div class="row2" style="margin-top:10px">' +
        '<div><span class="cap">أزيموت الضلع الأول</span>' + inp('poly.az', '54 47 16', 'text') + '</div>' +
        '<div><span class="cap">اتجاه السير</span><select data-p="poly.cw" data-bool="1">' +
        '<option value="1"' + (S.poly.cw ? ' selected' : '') + '>مع عقارب الساعة</option>' +
        '<option value="0"' + (!S.poly.cw ? ' selected' : '') + '>عكس عقارب الساعة</option></select></div></div>';
      h += '<div class="sub">المحطات (الزاوية الداخلية + طول الضلع الخارج منها)</div><div class="rows">';
      S.poly.rows.forEach(function (r, k) {
        h += '<div class="r r3">' +
          '<div>' + (k === 0 ? '' : '<span class="role">محطة</span>') + (k === 0 ? '<span class="role s">بداية</span><div class="in name" style="display:flex;align-items:center;color:var(--mute)">' + esc(r.n || nameAt(0)) + '</div>' : inp('poly.rows.' + k + '.n', nameAt(k), 'name')) + '</div>' +
          cell('الزاوية الداخلية', inp('poly.rows.' + k + '.ang', '95 08 54', 'text')) +
          cell('الطول (م)', inp('poly.rows.' + k + '.D', '0.000', 'num')) +
          (S.poly.rows.length > 3 ? del('delRow:' + k) : delPh()) + '</div>';
      });
      h += '</div><button type="button" class="add" data-act="addRow">+ إضافة محطة</button>';
    }
    $('#inputs').innerHTML = h;
  }

  function syncTop() {
    Array.prototype.forEach.call(document.querySelectorAll('#modeSeg button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-mode') === S.mode);
    });
    $('#modeHint').textContent = HINTS[S.mode];
    $('#method').value = S.method;
    $('#dec').value = String(S.dec);
    var poly = S.mode === 'poly';
    $('#closed').checked = poly ? true : !!S.closed;
    $('#closed').disabled = poly;
    $('#closedWrap').classList.toggle('off', poly);
  }

  function renderAll() { syncTop(); renderInputs(); }

  /* ---------- أحداث الإدخال ---------- */
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t.getAttribute) return;
    var p = t.getAttribute('data-p');
    if (!p) return;
    setP(p, t.value);
    t.classList.remove('bad');
    save();
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-bool')) {
      setP(t.getAttribute('data-p'), t.value === '1');
      save();
    }
  });

  $('#inputs').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    var a = b.getAttribute('data-act').split(':'), k = Number(a[1]);
    if (a[0] === 'addPt') { S.pts.splice(S.pts.length - 1, 0, bp(nameAt(S.pts.length - 1))); }
    else if (a[0] === 'delPt') { if (S.pts.length > 3) S.pts.splice(k, 1); }
    else if (a[0] === 'addLeg') { S.legs.push(bl(nameAt(S.legs.length + 1))); }
    else if (a[0] === 'delLeg') { if (S.legs.length > 2) S.legs.splice(k, 1); }
    else if (a[0] === 'addRow') { S.poly.rows.push(br(nameAt(S.poly.rows.length))); }
    else if (a[0] === 'delRow') { if (S.poly.rows.length > 3) S.poly.rows.splice(k, 1); }
    save(); renderInputs();
  });

  $('#modeSeg').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-mode]') : null;
    if (!b) return;
    S.mode = b.getAttribute('data-mode');
    save(); $('#out').innerHTML = ''; renderAll();
  });
  $('#method').addEventListener('change', function () { S.method = this.value; save(); rerunIfShown(); });
  $('#dec').addEventListener('change', function () { S.dec = Number(this.value); save(); rerunIfShown(); });
  $('#closed').addEventListener('change', function () {
    S.closed = this.checked; save(); renderInputs(); $('#out').innerHTML = '';
  });

  var shown = false;
  function rerunIfShown() { if (shown) run(false); }

  $('#sample').addEventListener('click', function () {
    var m = S.mode, smp = SAMPLES[m];
    if (m === 'pts') S.pts = JSON.parse(JSON.stringify(smp.pts));
    if (m === 'legs') { S.start = JSON.parse(JSON.stringify(smp.start)); S.legs = JSON.parse(JSON.stringify(smp.legs)); }
    if (m === 'poly') S.poly = JSON.parse(JSON.stringify(smp.poly));
    if (m !== 'poly') S.closed = true;
    save(); renderAll(); run(true);
  });

  $('#clear').addEventListener('click', function () {
    UI.dialog({
      title: 'مسح البيانات؟',
      html: '<p>هيتم مسح كل المدخلات في الوضع الحالي.</p>',
      buttons: [
        { t: 'نعم، امسح', cls: 'd', fn: function () {
          var d = defaults();
          if (S.mode === 'pts') { S.pts = d.pts; S.trueEnd = d.trueEnd; }
          if (S.mode === 'legs') { S.start = d.start; S.legs = d.legs; S.trueEnd = d.trueEnd; }
          if (S.mode === 'poly') S.poly = d.poly;
          save(); $('#out').innerHTML = ''; shown = false; renderAll();
        } },
        { t: 'إلغاء' }
      ]
    });
  });

  $('#calc').addEventListener('click', function () { run(true); });

  /* ---------- جمع المدخلات والحساب ---------- */
  function collect() {
    var errs = [], bad = [];
    function num(path, label) {
      var v = C.parseNum(getP(path));
      if (!isFinite(v)) { errs.push(label); bad.push(path); }
      return v;
    }
    function ang(path, label) {
      var v = C.parseAngle(getP(path));
      if (!isFinite(v)) { errs.push(label); bad.push(path); }
      return v;
    }
    function pos(path, label) {
      var v = num(path, label + ' (رقم غير صحيح)');
      if (isFinite(v) && v <= 0) { errs.push(label + ' لازم يكون أكبر من صفر'); bad.push(path); }
      return v;
    }
    var mode = S.mode, closed = mode === 'poly' ? true : !!S.closed;
    var raw, names, trueEnd, extra = null, i, n;

    function endTrue(start) {
      if (closed) return { E: start.E, N: start.N };
      return { E: num('trueEnd.E', 'E لنقطة النهاية الحقيقية'), N: num('trueEnd.N', 'N لنقطة النهاية الحقيقية') };
    }

    if (mode === 'pts') {
      n = S.pts.length; raw = []; names = [];
      if (n < 3) errs.push('لازم بداية + نقطة وسطية واحدة على الأقل + نهاية');
      if (closed && n < 4) errs.push('الترافيرس المقفول محتاج نقطتين وسطيتين على الأقل');
      for (i = 0; i < n; i++) {
        var nm = S.pts[i].n || nameAt(i);
        names.push(nm);
        raw.push({ E: num('pts.' + i + '.E', 'E للنقطة ' + nm), N: num('pts.' + i + '.N', 'N للنقطة ' + nm) });
      }
      trueEnd = endTrue(raw[0]);
    } else if (mode === 'legs') {
      n = S.legs.length;
      var st = { E: num('start.E', 'E لنقطة البداية'), N: num('start.N', 'N لنقطة البداية') };
      names = [S.start.n || nameAt(0)];
      var legs = [];
      if (n < 2) errs.push('لازم ضلعين على الأقل');
      if (closed && n < 3) errs.push('الترافيرس المقفول محتاج 3 أضلاع على الأقل');
      for (i = 0; i < n; i++) {
        var nl = S.legs[i].n || nameAt(i + 1);
        names.push(nl);
        legs.push({ az: ang('legs.' + i + '.az', 'أزيموت الضلع إلى ' + nl), D: pos('legs.' + i + '.D', 'طول الضلع إلى ' + nl) });
      }
      trueEnd = endTrue(st);
      if (!errs.length) raw = C.forward(st, legs);
    } else {
      var rows = S.poly.rows; n = rows.length;
      var s0 = { E: num('poly.E', 'E لنقطة البداية'), N: num('poly.N', 'N لنقطة البداية') };
      var az12 = ang('poly.az', 'أزيموت الضلع الأول');
      var angles = [], dists = []; names = [];
      for (i = 0; i < n; i++) {
        var ns = rows[i].n || nameAt(i);
        names.push(ns);
        var a = ang('poly.rows.' + i + '.ang', 'زاوية المحطة ' + ns);
        if (isFinite(a) && (a <= 0 || a >= 360)) { errs.push('زاوية المحطة ' + ns + ' لازم تكون بين 0 و 360'); bad.push('poly.rows.' + i + '.ang'); }
        angles.push(a);
        dists.push(pos('poly.rows.' + i + '.D', 'طول الضلع من ' + ns));
      }
      names.push(names[0]);
      trueEnd = s0;
      if (!errs.length) {
        var LA = C.legsFromAngles({ az12: az12, angles: angles, dists: dists, clockwise: !!S.poly.cw });
        raw = C.forward(s0, LA.legs);
        extra = { LA: LA };
      }
    }

    if (errs.length) return { errs: errs, bad: bad };
    return { mode: mode, closed: closed, raw: raw, trueEnd: trueEnd, names: names, extra: extra, errs: [], bad: [] };
  }

  /* ---------- التنسيق ---------- */
  function fx(v, d) {
    d = d == null ? S.dec : d;
    var s = Number(v).toFixed(d);
    if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
    return s;
  }
  function fxs(v, d) { var s = fx(v, d); return (Number(s) > 0 ? '+' : '') + s; }
  function fratio(r) { return isFinite(r) ? '1 : ' + Math.round(r).toLocaleString('en-US') : 'مثالية'; }
  var METHOD_NAME = { bowditch: 'بودتش', transit: 'ترانزيت', equal: 'بالتساوي' };

  function stat(label, val) { return '<div class="stat"><span>' + label + '</span><b>' + val + '</b></div>'; }

  /* ---------- التشغيل وعرض النتائج ---------- */
  function run(scroll) {
    var out = $('#out');
    Array.prototype.forEach.call(document.querySelectorAll('.in.bad'), function (el) { el.classList.remove('bad'); });
    var R;
    try { R = collect(); } catch (e) { R = { errs: [String(e.message || e)], bad: [] }; }
    if (R.errs.length) {
      shown = false;
      R.bad.forEach(function (p) {
        var el = document.querySelector('[data-p="' + p + '"]'); if (el) el.classList.add('bad');
      });
      out.innerHTML = '<div class="alert bad"><b>راجع المدخلات:</b><ul>' + R.errs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      if (scroll) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    var res;
    try { res = C.adjust(R.raw, R.trueEnd, S.method); }
    catch (e) {
      shown = false;
      out.innerHTML = '<div class="alert bad">' + esc(e.message || e) + '</div>';
      return;
    }
    shown = true;
    render(res, R);
    if (scroll) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render(res, R) {
    var names = R.names, h = '', i, LA = R.extra && R.extra.LA;
    var g = res.grade;

    h += '<div class="badge ' + g.cls + '"><div><small>دقة القفل</small><b class="big">' + fratio(res.ratio) + '</b></div>' +
      '<div style="text-align:end"><small>جودة القفل</small><b>' + esc(g.label) + '</b></div></div>';

    if (g.cls === 'bad') {
      h += '<div class="alert bad">دقة القفل أقل من 1 : 2000 — غالبًا فيه غلطة في قياس أو إدخال، مش مجرد خطأ عشوائي. راجع المدخلات الأول قبل ما تعتمد النتيجة.';
      if (res.suspects.length) {
        h += '<br>الأضلاع اللي اتجاهها قريب من اتجاه الخطأ (احتمال غلطة في الطول): <b>' +
          res.suspects.map(function (k) { return esc(names[k]) + '←' + esc(names[k + 1]); }).join('، ') + '</b>';
      }
      h += '</div>';
    } else if (g.cls === 'warn') {
      h += '<div class="alert warn">الدقة مقبولة بس مش عالية. لو الشغل يحتاج دقة أعلى راجع القياسات.</div>';
    }

    h += '<div class="grid">' +
      stat('مجموع الأطوال (م)', fx(res.total)) +
      stat('الخطأ الخطي (م)', fx(res.linear, Math.max(S.dec, 3))) +
      stat('خطأ القفل ΔE (م)', fxs(res.misE, Math.max(S.dec, 3))) +
      stat('خطأ القفل ΔN (م)', fxs(res.misN, Math.max(S.dec, 3))) +
      (res.linear > 0 ? stat('اتجاه الخطأ (أزيموت)', C.toDMS(res.errAz, 0)) : '') +
      stat('طريقة التوزيع', METHOD_NAME[res.method] + (res.method !== S.method ? ' (بدل ' + METHOD_NAME[S.method] + ')' : ''));
    if (res.closed && res.area != null) {
      h += stat('المساحة (م²)', fx(res.area, 2)) + stat('المحيط بعد التقفيل (م)', fx(res.perimeter));
    }
    if (LA) {
      h += stat('مجموع الزوايا المقاسة', C.toDMS(LA.angSum, 0)) +
        stat('المجموع النظري', C.toDMS(LA.angTheo, 0)) +
        stat('خطأ الزوايا (ثانية)', fxs(LA.angErr * 3600, 1)) +
        stat('تصحيح كل زاوية (ثانية)', fxs(LA.angCorr * 3600, 2));
    }
    h += '</div>';
    h += '<p class="hint" style="margin-top:-4px">خطأ القفل = المحسوب − الحقيقي، والتصحيح بعكس إشارته. المرجع: الأطوال والأزيموتات بعد التقفيل محسوبة من الإحداثيات النهائية.</p>';

    if (LA) {
      h += '<div class="outh">تصحيح الزوايا</div><div class="wrap"><table><thead><tr><th>المحطة</th><th>المقاسة</th><th>التصحيح ″</th><th>بعد التصحيح</th></tr></thead><tbody>';
      for (i = 0; i < LA.adjAngles.length; i++) {
        var meas = LA.adjAngles[i] - LA.angCorr;
        h += '<tr><td class="n">' + esc(names[i]) + '</td><td class="l">' + C.toDMS(meas, 1) + '</td><td class="l">' + fxs(LA.angCorr * 3600, 2) +
          '</td><td class="l fin">' + C.toDMS(LA.adjAngles[i], 1) + '</td></tr>';
      }
      h += '</tbody></table></div>';
    }

    h += '<div class="outh">الإحداثيات بعد التقفيل</div><div class="wrap"><table><thead><tr><th>النقطة</th><th>E قبل</th><th>N قبل</th><th>تصحيح E</th><th>تصحيح N</th><th>E بعد</th><th>N بعد</th></tr></thead><tbody>';
    res.rows.forEach(function (r, k) {
      h += '<tr><td class="n">' + esc(names[k]) + '</td><td class="l">' + fx(r.rawE) + '</td><td class="l">' + fx(r.rawN) + '</td>' +
        '<td class="l">' + fxs(r.cE, Math.max(S.dec, 3)) + '</td><td class="l">' + fxs(r.cN, Math.max(S.dec, 3)) + '</td>' +
        '<td class="l fin">' + fx(r.E) + '</td><td class="l fin">' + fx(r.N) + '</td></tr>';
    });
    h += '</tbody></table></div>';

    h += '<div class="outh">الأضلاع بعد التقفيل</div><div class="wrap"><table><thead><tr><th>الضلع</th><th>الطول قبل</th><th>الطول بعد</th><th>الأزيموت قبل</th><th>الأزيموت بعد</th></tr></thead><tbody>';
    res.legs.forEach(function (l, k) {
      h += '<tr><td class="n">' + esc(names[k]) + ' ← ' + esc(names[k + 1]) + '</td><td class="l">' + fx(l.rawD) + '</td><td class="l fin">' + fx(l.D) + '</td>' +
        '<td class="l">' + C.toDMS(l.rawAz, 1) + '</td><td class="l fin">' + C.toDMS(l.az, 1) + '</td></tr>';
    });
    h += '</tbody></table></div>';

    h += '<div class="outbtns"><button type="button" class="ghost" id="cpy" style="padding:12px">نسخ النتائج</button>' +
      '<button type="button" class="ghost" id="shr" style="padding:12px">مشاركة</button></div>';

    $('#out').innerHTML = h;
    lastText = buildText(res, R);
    $('#cpy').onclick = function () { copyText(lastText); };
    $('#shr').onclick = function () {
      if (navigator.share) { navigator.share({ title: 'نتائج تقفيل الترافيرس', text: lastText }).catch(function () {}); }
      else copyText(lastText);
    };
  }

  function buildText(res, R) {
    var L = [], names = R.names, LA = R.extra && R.extra.LA, i;
    L.push('تقفيل الترافيرس — طريقة ' + METHOD_NAME[res.method]);
    L.push('مجموع الأطوال: ' + fx(res.total) + ' م');
    L.push('خطأ القفل: dE=' + fxs(res.misE, 4) + '  dN=' + fxs(res.misN, 4) + '  الخطي=' + fx(res.linear, 4) + ' م');
    L.push('الدقة: ' + fratio(res.ratio) + ' (' + res.grade.label + ')');
    if (LA) L.push('خطأ الزوايا: ' + fxs(LA.angErr * 3600, 1) + '″ — التصحيح لكل زاوية: ' + fxs(LA.angCorr * 3600, 2) + '″');
    if (res.area != null) L.push('المساحة: ' + fx(res.area, 2) + ' م²');
    L.push('');
    L.push('النقطة\tE\tN');
    for (i = 0; i < res.rows.length; i++) L.push(names[i] + '\t' + fx(res.rows[i].E) + '\t' + fx(res.rows[i].N));
    L.push('');
    L.push('الضلع\tالطول\tالأزيموت');
    for (i = 0; i < res.legs.length; i++) L.push(names[i] + '-' + names[i + 1] + '\t' + fx(res.legs[i].D) + '\t' + C.toDMS(res.legs[i].az, 1));
    return L.join('\n');
  }

  function copyText(t) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;opacity:0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
        var ok = document.execCommand('copy'); document.body.removeChild(ta);
        UI.toast(ok ? 'تم النسخ' : 'تعذر النسخ');
      } catch (e) { UI.toast('تعذر النسخ'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { UI.toast('تم النسخ'); }, fallback);
    } else fallback();
  }

  /* ---------- تشغيل ---------- */
  $('#ver').textContent = INFO.version || '—';
  renderAll();
})();
