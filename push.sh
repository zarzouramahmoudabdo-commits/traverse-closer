#!/usr/bin/env bash
# رفع أي تعديل: bash push.sh "رسالة التعديل"
# كل رفع بيشغّل بناء APK جديد وإصدار جديد، والتطبيق عند المستخدم يظهر له النقطة الحمرا.
set -e
cd "$(dirname "$0")"
MSG="${1:-update}"
node tools/test-calc.js >/dev/null 2>&1 || { echo "!! اختبارات الحسابات فشلت، لن يتم الرفع"; exit 1; }
git add -A
if git diff --cached --quiet; then echo "مفيش تعديلات للرفع."; exit 0; fi
git commit -q -m "$MSG"
git push -q origin main
echo "تم الرفع. تابع البناء: https://github.com/$(git config --get remote.origin.url | sed -E 's#.*github.com[:/]##; s#\.git$##')/actions"
