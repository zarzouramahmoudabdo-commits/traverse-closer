#!/usr/bin/env python3
"""تعديلات بسيطة على مشروع أندرويد بعد cap add android:
اسم التطبيق بالعربي + رقم الإصدار. لا تُفشل البناء لو لم تجد النص (تطبع تحذير)."""
import os
import re
import sys

root = sys.argv[1] if len(sys.argv) > 1 else "android"
version_name = sys.argv[2]
version_code = sys.argv[3]
label = "تقفيل الترافيرس"

# 1) اسم التطبيق
p = os.path.join(root, "app/src/main/res/values/strings.xml")
s = open(p, encoding="utf-8").read()
s2 = re.sub(r'(<string name="app_name">)[^<]*(</string>)', r"\g<1>%s\g<2>" % label, s)
s2 = re.sub(r'(<string name="title_activity_main">)[^<]*(</string>)', r"\g<1>%s\g<2>" % label, s2)
if s2 == s:
    print("WARN: لم يتم تغيير اسم التطبيق")
open(p, "w", encoding="utf-8").write(s2)

# 2) رقم الإصدار (لازم يزيد كل بناء عشان التحديث فوق النسخة القديمة)
p = os.path.join(root, "app/build.gradle")
g = open(p, encoding="utf-8").read()
g2 = re.sub(r"versionCode\s+\d+", "versionCode " + version_code, g, count=1)
g2 = re.sub(r'versionName\s+"[^"]*"', 'versionName "%s"' % version_name, g2, count=1)
if g2 == g:
    print("ERROR: لم يتم العثور على versionCode/versionName في build.gradle")
    sys.exit(1)
open(p, "w", encoding="utf-8").write(g2)
print("patched:", label, version_name, version_code)
