# دفتر حساباتي — تطبيق أندرويد (الإصدار 2.0.2)

مشروع Gradle يبني التطبيق كغلاف أندرويد أصلي يشغّل نسخة الويب الكاملة (`../web/`) عبر WebView مع جسر أصلي للبصمة والنسخ اليومي. ملفات Kotlin الأصلية ما زالت في جذر المشروع دون تعديل.

## البناء

```bash
cd android
gradle assembleRelease assembleDebug
```

يتطلب JDK 17+ وAndroid SDK (`compileSdk 35`)؛ المسار مضبوط في `local.properties`.

## المخرجات الجاهزة (`dist/`)

| الملف | النوع | الحجم | الاستخدام |
|---|---|---|---|
| `daftar-2.0.2-universal-release.apk` | release موقّع | ~3.9 MB | **يعمل على جميع الأجهزة** — الملف الموصى به |
| `daftar-2.0.2-arm64-v8a-release.apk` | release موقّع | ~3.9 MB | أجهزة 64-bit ARM |
| `daftar-2.0.2-armeabi-v7a-release.apk` | release موقّع | ~3.9 MB | أجهزة 32-bit ARM |
| `daftar-2.0.2-x86_64-release.apk` | release موقّع | ~3.9 MB | محاكيات 64-bit |
| `daftar-2.0.2-x86-release.apk` | release موقّع | ~3.9 MB | محاكيات 32-bit |
| `daftar-2.0.2-universal-debug.apk` | debug (حزمة `.debug`) | ~4.9 MB | للتجربة والتصحيح |

- **الإصدارات:** Android 8.0 (API 26) حتى Android 15/16 (targetSdk 35).
- **المعرّف:** `com.example.daftar` · الإصدار `2.0.2` (versionCode 4). جميع البني القديمة (1.0.0 و2.0.0 و2.0.1) حُذفت من `dist/` ومن مجلدات الإخراج.
- **التوقيع:** كل ملفات release موقّعة بمخطط v2 بمفتاح `keystore/daftar-release.jks` (كلمة المرور `daftar2026` — استبدلها قبل النشر الرسمي).

## الميزات الأصلية المضافة

- **شاشة ترحيب** عند أول تشغيل فقط، ثم تفتح مباشرة.
- **قفل بالبصمة** عبر `BiometricPrompt` (يُفعّل من الإعدادات، ويعمل مع PIN أو بدونه).
- **نسخ يومي تلقائي**: عند أول تثبيت يُنشأ المجلد `Documents/Daftar` في الذاكرة الرئيسية مع ملف تعريفي، ويُكتب يومياً ملف `daftar-backup-YYYY-MM-DD.json` (عند فتح التطبيق + عبر `WorkManager` كل 24 ساعة). الإعدادات تعرض «النسخ اليومي التلقائي — مفعّل».
- **شريط الحالة**: المحتوى لا يُرسم خلف أيقونات الشبكة/البطارية/الواي فاي — تُطبَّق `WindowInsets` على الجذر، ولون أيقونات شريط الحالة يتبع الوضع الفاتح/الداكن.
- **إعدادات مُنقّاة**: لا عملة افتراضية ولا قسم «حول التطبيق». لا يوجد زر «تسوية الحساب». حقول المبلغ/الملاحظة في بطاقات الحسابات بالرئيسية وفي صفحة الشخص أكبر حجماً وبلونين مختلفين في الوضعين الفاتح والداكن، وبطاقات الحركات ملوّنة.
- **حفظ دائم** في IndexedDB داخل WebView، وجسر `AndroidDaftar` يزامن نسخة JSON إلى الذاكرة الداخلية ويتيح تصدير الملفات واستيرادها.

## البنية

```
android/
├── settings.gradle.kts · build.gradle.kts · gradle.properties · local.properties
├── keystore/daftar-release.jks
├── dist/                       ← APK الجاهزة (2.0.0)
└── app/src/main/
    ├── AndroidManifest.xml     (INTERNET + WRITE_EXTERNAL_STORAGE للإصدارات < 10 + USE_BIOMETRIC)
    ├── assets/www/             ← نسخة الويب كاملة (index.html, sw.js, fonts/, icons/)
    ├── java/com/example/daftar/
    │   ├── MainActivity.kt     (WebView + WebViewAssetLoader + insets + bridge + BiometricPrompt)
    │   ├── BackupHelper.kt     (MediaStore → Documents/Daftar + مرآة JSON)
    │   └── BackupWorker.kt     (WorkManager للنسخ اليومي في الخلفية)
    └── res/                    (أيقونات + ثيم + أسماء)
```

## التحقق

تم تثبيت الإصدار 2.0.0 على محاكٍ (Android 16 / API 36) والتحقق من: شاشة الترحيب، تجاوزها، الشاشة الرئيسية، إضافة حساب وحركة، صفحة الشخص بالألوان الجديدة وبدون زر التسوية، الإعدادات بدون العملة/حول، إنشاء مجلد `Documents/Daftar` وملف النسخ اليومي، بقاء البيانات بعد إعادة تشغيل التطبيق، وعدم وجود أي انهيار في سجل crash. الإصدار 2.0.2 أُعيد بناؤه بالكامل من الصفر بعد تكبير الحقول وتحديث ألوانها، وتم التحقق من توقيع كل APK وبياناتها واحتوائها على أصول الويب المحدّثة.
