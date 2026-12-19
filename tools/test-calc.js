/* اختبارات محرك الحسابات: node tools/test-calc.js */
var C = require('../www/calc.js');
var fails = 0;
function ok(c, msg) { if (!c) { fails++; console.log('FAIL:', msg); } else console.log('ok  :', msg); }
function near(a, b, e) { return Math.abs(a - b) <= (e || 1e-9); }

/* 1) قراءة الأرقام والزوايا */
ok(C.parseNum('١٢٣٫٤٥') === 123.45, 'أرقام عربية');
ok(C.parseNum('12,5') === 12.5, 'فاصلة عشرية');
ok(isNaN(C.parseNum('12abc')), 'رقم غلط');
ok(isNaN(C.parseNum('')), 'فاضي');
ok(near(C.parseAngle('45 30 36'), 45.51, 1e-12), 'DMS بمسافات');
ok(near(C.parseAngle('45°30\'36"'), 45.51, 1e-12), 'DMS برموز');
ok(near(C.parseAngle('45.51'), 45.51), 'عشري');
ok(near(C.parseAngle('٤٥ ٣٠ ٣٦'), 45.51, 1e-12), 'DMS عربي');
ok(isNaN(C.parseAngle('45 75 10')), 'دقائق > 60');
ok(isNaN(C.parseAngle('abc')), 'حروف');
ok(C.toDMS(45.51) === '45°30′36.0″', 'toDMS ' + C.toDMS(45.51));
ok(C.toDMS(45.3, 0) === '45°18′00″', 'toDMS carry ' + C.toDMS(45.3, 0));

/* 2) مربع 100م مقفول بأخطاء معروفة — بودتش */
var legs = [{ D: 100, az: 90 }, { D: 100, az: 180 }, { D: 100, az: 270 }, { D: 100.04, az: 0.0 }];
var raw = C.forward({ E: 1000, N: 1000 }, legs);
var r = C.adjust(raw, { E: 1000, N: 1000 }, 'bowditch');
ok(near(r.misE, 0, 1e-9) && near(r.misN, 0.04, 1e-9), 'خطأ القفل N=+0.04 : ' + r.misN);
ok(near(r.linear, 0.04, 1e-9), 'الخطأ الخطي');
ok(near(r.total, 400.04, 1e-9), 'مجموع الأطوال');
ok(Math.abs(r.ratio - 400.04 / 0.04) < 1e-6, 'النسبة 1:' + Math.round(r.ratio));
ok(near(r.rows[4].E, 1000) && near(r.rows[4].N, 1000), 'النهاية = البداية بالظبط');
ok(near(r.rows[1].cN, -0.04 * 100 / 400.04, 1e-12), 'تصحيح نقطة 1 تناسبي مع الطول');
var sumCN = r.rows[4].cN; ok(near(sumCN, -0.04, 1e-12), 'مجموع التصحيح = -الخطأ');
ok(r.closed === true, 'مقفول');
ok(r.area > 9990 && r.area < 10010, 'المساحة ~10000: ' + r.area);
ok(r.suspects.length > 0 || r.ratio >= 5000, 'تحليل الأضلاع المشتبه');

/* 3) ترانزيت */
var rt = C.adjust(raw, { E: 1000, N: 1000 }, 'transit');
ok(near(rt.rows[4].N, 1000) && near(rt.rows[4].E, 1000), 'ترانزيت: النهاية مظبوطة');
ok(near(rt.rows[3].cE, 0, 1e-12), 'ترانزيت: خطأ E صفر');

/* 4) بالتساوي */
var re = C.adjust(raw, { E: 1000, N: 1000 }, 'equal');
ok(near(re.rows[2].cN, -0.02, 1e-12), 'بالتساوي: النقطة الوسطى نصف التصحيح');

/* 5) غير مقفول (بين نقطتين معلومتين) */
var raw2 = C.forward({ E: 0, N: 0 }, [{ D: 100, az: 90 }, { D: 100, az: 90 }, { D: 100, az: 90 }]);
var r2 = C.adjust(raw2, { E: 300.03, N: 0 }, 'bowditch');
ok(near(r2.misE, -0.03, 1e-9), 'غير مقفول: خطأ E = ' + r2.misE);
ok(near(r2.rows[3].E, 300.03), 'النهاية = المعلومة');
ok(near(r2.rows[1].E, 100.01, 1e-9), 'توزيع 1/3: ' + r2.rows[1].E);
ok(r2.closed === false && r2.area === null, 'غير مقفول بدون مساحة');

/* 6) مضلع بزوايا: مربع باتجاه عقارب الساعة، زوايا فيها أخطاء */
var a = C.legsFromAngles({
  az12: 90, clockwise: true,
  angles: [90 + 10 / 3600, 90 - 5 / 3600, 90 + 20 / 3600, 90 + 15 / 3600],
  dists: [100, 100, 100, 100]
});
ok(near(a.angErr * 3600, 40, 1e-6), 'خطأ الزوايا 40" : ' + (a.angErr * 3600));
ok(near(a.adjAngles.reduce(function (x, y) { return x + y; }, 0), 360, 1e-12), 'مجموع الزوايا بعد التصحيح = 360');
ok(near(a.legs[1].az, 180, 0.01) && near(a.legs[2].az, 270, 0.01), 'الأزيموتات قريبة من الحقيقة (انحراف ثواني فقط): ' + a.legs.map(function (l) { return l.az.toFixed(5); }).join(','));
ok(a.azCheck < 1e-9, 'قفل الأزيموت الأول: ' + a.azCheck);
var rawA = C.forward({ E: 500, N: 500 }, a.legs);
var rA = C.adjust(rawA, { E: 500, N: 500 }, 'bowditch');
ok(rA.linear < 0.02, 'أخطاء زوايا بالثواني تعطي خطأ خطي صغير: ' + rA.linear.toFixed(4));
var aOk = C.legsFromAngles({ az12: 90, clockwise: true, angles: [90, 90, 90, 90], dists: [100, 100, 100, 100] });
var rOk = C.adjust(C.forward({ E: 500, N: 500 }, aOk.legs), { E: 500, N: 500 }, 'bowditch');
ok(rOk.linear < 1e-9 && near(aOk.angErr, 0, 1e-12), 'زوايا وأطوال مظبوطة = خطأ صفر: ' + rOk.linear);

/* عكس عقارب الساعة */
var b = C.legsFromAngles({ az12: 90, clockwise: false, angles: [90, 90, 90, 90], dists: [100, 100, 100, 100] });
ok(near(b.legs[1].az, 0, 1e-9) || near(b.legs[1].az, 360, 1e-9), 'عكس العقارب: ' + b.legs[1].az);

/* 7) اختبار عشوائي: التقفيل يقلل الخطأ ويحافظ على الثوابت */
function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
var rand = rng(12345), better = 0, trials = 200;
for (var t = 0; t < trials; t++) {
  var n = 5 + Math.floor(rand() * 8), pts = [], ang = 0, i;
  for (i = 0; i < n; i++) { var th = (i / n) * 2 * Math.PI; var rad = 300 + rand() * 200; pts.push({ E: 5000 + rad * Math.cos(th), N: 5000 + rad * Math.sin(th) }); }
  var tl = [];
  for (i = 0; i < n; i++) tl.push(C.inverse(pts[i], pts[(i + 1) % n]));
  var noisy = tl.map(function (l) { return { D: l.D * (1 + (rand() - 0.5) * 4e-4), az: l.az + (rand() - 0.5) * 0.004 }; });
  var rw = C.forward(pts[0], noisy);
  var rr = C.adjust(rw, { E: pts[0].E, N: pts[0].N }, 'bowditch');
  var eRaw = 0, eAdj = 0;
  for (i = 1; i < n; i++) {
    eRaw += Math.pow(rw[i].E - pts[i].E, 2) + Math.pow(rw[i].N - pts[i].N, 2);
    eAdj += Math.pow(rr.rows[i].E - pts[i].E, 2) + Math.pow(rr.rows[i].N - pts[i].N, 2);
  }
  if (eAdj < eRaw) better++;
  var sumLegE = 0, sumLegN = 0;
  for (i = 0; i < n; i++) { sumLegE += rr.rows[i + 1].E - rr.rows[i].E; sumLegN += rr.rows[i + 1].N - rr.rows[i].N; }
  if (Math.abs(sumLegE) > 1e-7 || Math.abs(sumLegN) > 1e-7) { fails++; console.log('FAIL: المضلع بعد التقفيل مش مقفول', sumLegE, sumLegN); }
}
ok(better / trials > 0.7, 'التقفيل قرّب النقاط من الحقيقة في ' + better + '/' + trials + ' حالة');

/* 8) حالات خطأ */
var threw = false; try { C.adjust([{ E: 0, N: 0 }, { E: 1, N: 1 }], { E: 0, N: 0 }); } catch (e) { threw = true; }
ok(threw, 'رفض ترافيرس بدون نقطة وسطية');
threw = false; try { C.legsFromAngles({ az12: 0, clockwise: true, angles: [90, 90], dists: [1, 1] }); } catch (e) { threw = true; }
ok(threw, 'رفض مضلع أقل من 3 محطات');
var zero = C.adjust(C.forward({ E: 0, N: 0 }, [{ D: 10, az: 90 }, { D: 10, az: 180 }, { D: 10, az: 270 }, { D: 10, az: 0 }]), { E: 0, N: 0 });
ok(zero.linear < 1e-9 && zero.ratio > 1e8, 'خطأ صفر = دقة عالية جدًا');

console.log(fails === 0 ? '\nكل الاختبارات نجحت' : '\nفشل ' + fails + ' اختبار');
process.exit(fails === 0 ? 0 : 1);
