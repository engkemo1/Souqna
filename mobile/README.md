# Souqna Mobile

تطبيق Flutter لمنصة Twist Store (المتسوق + صاحب المحل). بيكلّم نفس الـ API بتاع الويب، من غير تغيير في الـ backend.

## المتطلبات
- Flutter 3.24+ (Dart 3.4+)
- الـ backend شغال (`npm run dev` في جذر المشروع، على `:4000`)

## أول تشغيل
```bash
cd mobile
flutter create --platforms=android,ios --project-name souqna_mobile .
flutter pub get
flutter run --dart-define=API_BASE=http://10.0.2.2:4000
```
> `flutter create` بيولّد مجلدات `android/` و `ios/`. الملفات اللي هنا (`lib/`, `pubspec.yaml`, `test/`) مش بتتغيّر.

### إعداد Android
- `flutter_secure_storage` محتاج `minSdk 23` (في `android/app/build.gradle`).
- الـ build الـ release لازم يكون فيه إذن الإنترنت في `android/app/src/main/AndroidManifest.xml`:
  `<uses-permission android:name="android.permission.INTERNET" />`
- لو بتجرّب على جهاز حقيقي مع سيرفر http محلي، فعّل `android:usesCleartextTraffic="true"` في الـ debug فقط.

## البناء للنشر
```bash
flutter build apk --release --dart-define=API_BASE=https://your-domain.com
flutter build appbundle --release --dart-define=API_BASE=https://your-domain.com
flutter build ios --release --dart-define=API_BASE=https://your-domain.com
```

## الاختبارات
```bash
flutter analyze
flutter test
```
الاختبارات بتغطي تحليل الـ models، التنسيق (جنيه، تاريخ، نسبة)، ومعالجة أخطاء الـ API، وكلها بتشتغل من غير سيرفر.

## هيكل المشروع
```
lib/
  main.dart              نقطة الدخول + اختيار الشاشة من الجلسة
  theme.dart             ألوان وثيم العلامة
  config/                عنوان الـ API (dart-define)
  api/api_client.dart    HTTP + تحويل أخطاء السيرفر
  data/repository.dart   كل نداءات الـ API في مكان واحد
  models/                موديلات مطابقة لـ serializers السيرفر
  state/                 السلة (بتحفظ ids بس) والجلسة (توكن في secure storage)
  util/format.dart       جنيه، تاريخ، نسبة
  widgets/               عناصر مشتركة (بطاقات، صور، حالات تحميل/خطأ)
  screens/               المتسوق: home, store, product, cart, checkout, order_done
  screens/owner/         المالك: login, change password, overview, orders, order detail
test/models_test.dart
```

## قواعد مهمة
- **السعر دايماً من السيرفر**: السلة بتبعت ids والكميات بس، و `POST /stores/:slug/quote` هو اللي بيحسب. checkout بيبعت `expectedTotal` عشان لو السعر اتغيّر السيرفر يرفض الطلب ومايتحاسبش مبلغ مختلف.
- **السلة لمحل واحد**: لو المتسوق ضاف منتج من محل تاني، التطبيق بيسأل قبل ما يفضّي السلة.
- **التوكن**: للمالك بس، ومخزّن في secure storage. الـ demo account على السيرفر للقراءة بس.
- **الباسورد المؤقت**: لو `mustChangePassword`، التطبيق بيفتح شاشة تغيير الباسورد قبل أي حاجة تانية.

## حدود معروفة (مش متنفذة دلوقتي)
- تتبع الطلب برابط `trackToken`.
- إدارة المنتجات من الموبايل.
- حفظ السلة بعد قفل التطبيق.
- Push notifications وأيقونة الـ launcher وصفحة Splash مخصصة.
- التوصيل حسب المنطقة (السعر الحالي من `/quote` بس).
