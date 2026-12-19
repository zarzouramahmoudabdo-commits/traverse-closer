#!/usr/bin/env python3
"""يولّد أيقونات التطبيق (قديمة + Adaptive) داخل android/app/src/main/res
الاستخدام: python3 tools/make_icons.py android/app/src/main/res
"""
import os
import sys
from PIL import Image, ImageDraw

BG1 = (11, 58, 99)
BG2 = (18, 79, 134)
WHITE = (255, 255, 255, 255)
TEAL = (46, 196, 182, 255)
RED = (255, 59, 48, 255)

# نقاط المضلع (نسب من 0 إلى 1) — ترافيرس مقفول
POLY = [(0.10, 0.74), (0.30, 0.20), (0.74, 0.12), (0.90, 0.62)]
CLOSE = (0.10, 0.74)


def art(size, box):
    """يرسم الرسمة في مربع box (نسبة من الحجم) على طبقة شفافة."""
    S = 4
    big = size * S
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    off = (1 - box) / 2

    def P(p):
        return ((off + p[0] * box) * big, (off + p[1] * box) * big)

    pts = [P(p) for p in POLY]
    w = max(2, int(big * box * 0.045))
    # الأضلاع
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=WHITE, width=w)
    # ضلع الإقفال (متقطع باللون الأخضر المائي)
    a, b = pts[-1], P(CLOSE)
    n = 9
    for i in range(0, n, 2):
        t0, t1 = i / n, (i + 1) / n
        d.line([(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0),
                (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)], fill=TEAL, width=w)
    r = big * box * 0.065
    for i, p in enumerate(pts):
        col = TEAL if i == 0 else WHITE
        rr = r * (1.25 if i == 0 else 1.0)
        d.ellipse([p[0] - rr, p[1] - rr, p[0] + rr, p[1] + rr], fill=col)
    # نقطة حمراء صغيرة = الخطأ
    e = P((0.90, 0.62))
    rr = r * 0.55
    d.ellipse([e[0] - rr, e[1] - rr, e[0] + rr, e[1] + rr], fill=RED)
    return img.resize((size, size), Image.LANCZOS)


def gradient(size):
    img = Image.new("RGBA", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2.0 * size)
            px[x, y] = tuple(int(BG1[i] + (BG2[i] - BG1[i]) * t) for i in range(3)) + (255,)
    return img


def legacy(size, rounded):
    bg = gradient(size)
    bg.alpha_composite(art(size, 0.74))
    mask = Image.new("L", (size * 4, size * 4), 0)
    m = ImageDraw.Draw(mask)
    if rounded == "circle":
        m.ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
    else:
        m.rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=int(size * 4 * 0.22), fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out


def foreground(size):
    # منطقة آمنة 66/108 = 0.61 من اللوحة
    return art(size, 0.56)


def main(res):
    dens = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
    for name, k in dens.items():
        d = os.path.join(res, "mipmap-" + name)
        os.makedirs(d, exist_ok=True)
        legacy(int(48 * k), "square").save(os.path.join(d, "ic_launcher.png"))
        legacy(int(48 * k), "circle").save(os.path.join(d, "ic_launcher_round.png"))
        foreground(int(108 * k)).save(os.path.join(d, "ic_launcher_foreground.png"))
    vals = os.path.join(res, "values")
    os.makedirs(vals, exist_ok=True)
    with open(os.path.join(vals, "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
                '    <color name="ic_launcher_background">#0B3A63</color>\n</resources>\n')
    # نضمن إن الأيقونة التكيّفية تشير لملفاتنا (وليس لأيقونة Capacitor الافتراضية)
    any26 = os.path.join(res, "mipmap-anydpi-v26")
    os.makedirs(any26, exist_ok=True)
    xml = ('<?xml version="1.0" encoding="utf-8"?>\n'
           '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
           '    <background android:drawable="@color/ic_launcher_background"/>\n'
           '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
           '</adaptive-icon>\n')
    for fn in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(any26, fn), "w", encoding="utf-8") as f:
            f.write(xml)
    print("icons written to", res)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "android/app/src/main/res")
