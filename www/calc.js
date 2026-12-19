/* محرك حسابات تقفيل الترافيرس — بدون أي مكتبات خارجية */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TravCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RAD = Math.PI / 180;

  /* ---------- قراءة الأرقام والزوايا ---------- */

  function normDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[\u066B\u060C,]/g, '.')
      .replace(/[\u066C]/g, '')
      .replace(/[\u2212\u2013\u2014]/g, '-')
      .trim();
  }

  function parseNum(s) {
    var t = normDigits(s).replace(/\s+/g, '');
    if (t === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    return Number(t);
  }

  /* يقبل: 45.5 أو 45 30 15 أو 45°30'15" أو 45:30:15 */
  function parseAngle(s) {
    var t = normDigits(s);
    if (t === '') return NaN;
    if (!/^[+-]?[\d.\s\u00B0\u00BA\u02DA'\u2032\u2019"\u2033\u201D:_-]+$/.test(t)) return NaN;
    var neg = t.charAt(0) === '-';
    var parts = t.replace(/^[+-]/, '').split(/[^0-9.]+/).filter(function (x) { return x !== ''; });
    if (!parts.length || parts.length > 3) return NaN;
    var i, nums = [];
    for (i = 0; i < parts.length; i++) {
      if (!/^(\d+\.?\d*|\.\d+)$/.test(parts[i])) return NaN;
      if (i < parts.length - 1 && parts[i].indexOf('.') >= 0) return NaN;
      nums.push(Number(parts[i]));
    }
    if (nums.length > 1 && nums[1] >= 60) return NaN;
    if (nums.length > 2 && nums[2] >= 60) return NaN;
    var deg = nums[0] + (nums[1] || 0) / 60 + (nums[2] || 0) / 3600;
    return neg ? -deg : deg;
  }

  function wrap360(a) { return ((a % 360) + 360) % 360; }

  function toDMS(deg, sd) {
    sd = sd == null ? 1 : sd;
    var sign = deg < 0 ? '-' : '';
    var a = Math.abs(deg);
    var d = Math.floor(a);
    var m = Math.floor((a - d) * 60);
    var s = ((a - d) * 60 - m) * 60;
    var f = Math.pow(10, sd);
    s = Math.round(s * f) / f;
    if (s >= 60) { s -= 60; m += 1; }
    if (m >= 60) { m -= 60; d += 1; }
    return sign + d + '\u00B0' + (m < 10 ? '0' : '') + m + '\u2032' + (s < 10 ? '0' : '') + s.toFixed(sd) + '\u2033';
  }

  /* ---------- هندسة أساسية ---------- */

  function inverse(p, q) {
    var dE = q.E - p.E, dN = q.N - p.N;
    var D = Math.sqrt(dE * dE + dN * dN);
    return { D: D, az: D === 0 ? 0 : wrap360(Math.atan2(dE, dN) / RAD), dE: dE, dN: dN };
  }

  /* من نقطة بداية + أضلاع (طول + أزيموت بالدرجات) إلى إحداثيات خام */
  function forward(start, legs) {
    var pts = [{ E: start.E, N: start.N }];
    for (var i = 0; i < legs.length; i++) {
      var p = pts[i], a = legs[i].az * RAD;
      pts.push({ E: p.E + legs[i].D * Math.sin(a), N: p.N + legs[i].D * Math.cos(a) });
    }
    return pts;
  }

  /* مضلع مقفول: زوايا داخلية + أطوال + أزيموت الضلع الأول → تصحيح الزوايا ثم الأزيموتات */
  function legsFromAngles(o) {
    var n = o.angles.length;
    if (n < 3) throw new Error('المضلع المقفول يحتاج 3 محطات على الأقل');
    if (o.dists.length !== n) throw new Error('عدد الأطوال لازم يساوي عدد الزوايا');
    var i, sum = 0;
    for (i = 0; i < n; i++) sum += o.angles[i];
    var theo = (n - 2) * 180;
    var err = sum - theo;
    var corr = -err / n;
    var adj = o.angles.map(function (a) { return a + corr; });
    var az = [wrap360(o.az12)];
    for (i = 1; i < n; i++) {
      az[i] = o.clockwise ? wrap360(az[i - 1] + 180 - adj[i]) : wrap360(az[i - 1] + 180 + adj[i]);
    }
    var back = o.clockwise ? wrap360(az[n - 1] + 180 - adj[0]) : wrap360(az[n - 1] + 180 + adj[0]);
    var chk = Math.abs(((back - az[0] + 540) % 360) - 180);
    var legs = [];
    for (i = 0; i < n; i++) legs.push({ D: o.dists[i], az: az[i] });
    return {
      legs: legs, angSum: sum, angTheo: theo, angErr: err, angCorr: corr,
      adjAngles: adj, azCheck: chk
    };
  }

  /* ---------- التقفيل وتوزيع الخطأ ---------- */

  function sameXY(a, b) {
    return Math.abs(a.E - b.E) < 1e-9 && Math.abs(a.N - b.N) < 1e-9;
  }

  function grade(ratio) {
    if (!isFinite(ratio)) return { key: 'perfect', label: 'مثالي', cls: 'ok' };
    if (ratio >= 10000) return { key: 'excellent', label: 'ممتازة', cls: 'ok' };
    if (ratio >= 5000) return { key: 'good', label: 'جيدة', cls: 'ok' };
    if (ratio >= 2000) return { key: 'fair', label: 'مقبولة', cls: 'warn' };
    return { key: 'poor', label: 'ضعيفة — راجع القياسات', cls: 'bad' };
  }

  /*
    raw     : إحداثيات خام [{E,N}] — الأولى ثابتة (بداية) والأخيرة نهاية محسوبة
    trueEnd : إحداثيات النهاية الحقيقية (للمقفول = إحداثيات البداية)
    method  : 'bowditch' | 'transit' | 'equal'
  */
  function adjust(raw, trueEnd, method) {
    var n = raw.length - 1;
    if (n < 2) throw new Error('محتاج على الأقل نقطة وسطية واحدة بين البداية والنهاية');
    var i, legsRaw = [], totD = 0, totAE = 0, totAN = 0;
    for (i = 1; i <= n; i++) {
      var iv = inverse(raw[i - 1], raw[i]);
      legsRaw.push(iv);
      totD += iv.D; totAE += Math.abs(iv.dE); totAN += Math.abs(iv.dN);
    }
    if (!(totD > 0)) throw new Error('مجموع الأطوال صفر — راجع الإدخال');

    var misE = raw[n].E - trueEnd.E;
    var misN = raw[n].N - trueEnd.N;
    var lin = Math.sqrt(misE * misE + misN * misN);

    var m = method || 'bowditch';
    if (m === 'transit' && !(totAE > 0 && totAN > 0)) m = 'bowditch';

    var rows = [], cumD = 0, cumAE = 0, cumAN = 0;
    for (i = 0; i <= n; i++) {
      if (i > 0) {
        cumD += legsRaw[i - 1].D;
        cumAE += Math.abs(legsRaw[i - 1].dE);
        cumAN += Math.abs(legsRaw[i - 1].dN);
      }
      var wE, wN;
      if (m === 'equal') { wE = wN = i / n; }
      else if (m === 'transit') { wE = cumAE / totAE; wN = cumAN / totAN; }
      else { wE = wN = cumD / totD; }
      if (i === 0) { wE = 0; wN = 0; }
      if (i === n) { wE = 1; wN = 1; }
      var cE = -misE * wE, cN = -misN * wN;
      var row = { rawE: raw[i].E, rawN: raw[i].N, cE: cE, cN: cN };
      if (i === 0) { row.E = raw[0].E; row.N = raw[0].N; }
      else if (i === n) { row.E = trueEnd.E; row.N = trueEnd.N; }
      else { row.E = raw[i].E + cE; row.N = raw[i].N + cN; }
      rows.push(row);
    }

    var legsAdj = [], perim = 0;
    for (i = 1; i <= n; i++) {
      var ia = inverse(rows[i - 1], rows[i]);
      legsAdj.push({ D: ia.D, az: ia.az, rawD: legsRaw[i - 1].D, rawAz: legsRaw[i - 1].az });
      perim += ia.D;
    }

    var closed = sameXY(raw[0], trueEnd);
    var area = null;
    if (closed && n >= 3) {
      var s = 0;
      for (i = 0; i < n; i++) {
        var a = rows[i], b = rows[(i + 1) % n];
        s += a.E * b.N - b.E * a.N;
      }
      area = Math.abs(s) / 2;
    }

    var ratio = lin > 0 ? totD / lin : Infinity;
    var errAz = lin > 0 ? wrap360(Math.atan2(misE, misN) / RAD) : 0;

    /* أضلاع مشتبه فيها: اتجاهها قريب من اتجاه خط الخطأ */
    var suspects = [];
    if (lin > 0 && ratio < 5000) {
      for (i = 0; i < n; i++) {
        var dd = Math.abs(((legsRaw[i].az - errAz + 540) % 360) - 180);
        if (legsRaw[i].D > 0 && (dd < 10 || dd > 170)) suspects.push(i);
      }
    }

    return {
      method: m, n: n, rows: rows, legs: legsAdj,
      misE: misE, misN: misN, linear: lin, total: totD, perimeter: perim,
      ratio: ratio, errAz: errAz, grade: grade(ratio),
      closed: closed, area: area, suspects: suspects
    };
  }

  return {
    parseNum: parseNum, parseAngle: parseAngle, wrap360: wrap360, toDMS: toDMS,
    inverse: inverse, forward: forward, legsFromAngles: legsFromAngles,
    adjust: adjust, grade: grade
  };
});
