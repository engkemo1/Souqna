# Souqna Mobile (Flutter) — الخطة

## الهدف
تطبيق موبايل Flutter (Android + iOS) بيستخدم نفس الـ API بتاع منصة Twist Store (`souqna`) بدون ما نغيّر الـ backend.
نسختين في تطبيق واحد:
1. **المتسوق (Customer)**: تصفح المحلات والمنتجات، المنتج، السلة، checkout (الدفع عند الاستلام).
2. **صاحب المحل (Owner)**: تسجيل دخول، نظرة عامة، الطلبات وتغيير حالتها.

## القرارات
- Flutter + `http` package بسيط (بدون codegen) + `provider` لإدارة الحالة.
- الـ API نفسه: `/api/...` على نفس الدومين. الـ base URL في `lib/config/app_config.dart`.
- الـ Auth: Bearer token (بنستخدم `token` من `/api/auth/login`، مش الـ cookie).
- الدعم العربي RTL من أول يوم (`Directionality` + `Locale('ar')`), والخط IBM Plex Sans Arabic (لاحقاً).
- الأسعار بتتحسب على السيرفر دايماً (`/quote`)، التطبيق بيبعت ids والكميات بس.

## العقد الـ API (متأكد منه من الكود)
| Endpoint | الاستخدام | الشكل |
|---|---|---|
| `POST /api/auth/login` | دخول المالك | `{ token, user:{id,name,email,role,mustChangePassword}, store }` |
| `GET /api/auth/me` | تجديد الجلسة | `{ user, store, token }` |
| `GET /api/stores/:slug` | صفحة المحل | `serializeStore` (name/tagline/logo/cover/theme/hours...) |
| `GET /api/stores/:slug/products` | منتجات المحل | مصفوفة `serializeCards` |
| `GET /api/products/:pslug` | تفاصيل المنتج | `serializeProductDetail` (media, variants, sizes, attrs) |
| `POST /api/quote` | تسعير السلة | يُتحقق من الكود في `server/src/lib/cart.js` قبل الاستخدام |
| `POST /api/orders` | إنشاء طلب | **يحتاج التحقق من الـ body schema في `public.js`** |
| `GET /api/orders/:number` | تتبع الطلب | — |
| `GET /api/owner/overview`, `/orders`, `PATCH /orders/:id/status` | لوحة المالك | Bearer — **يحتاج التحقق من الشكل** |

> ⚠️ `GET /api/marketplace` و `POST /api/orders` وشكل `owner/orders` لسه متفحصوش بالكامل
> (ملف `public.js` حوالي 3000 سطر). دي أول مهمة في المرحلة 1.

## المراحل
**المرحلة 0 — الأساس (تمت الآن):** المشروع + الـ config + الـ models + الـ API client للـ endpoints المتأكدة + الـ cart state.
**المرحلة 1 — المتسوق:** شاشة المحل، المنتجات، تفاصيل المنتج (اختيار لون/مقاس)، السلة، تسعير `/quote`، checkout بعد التحقق من `POST /orders`.
**المرحلة 2 — المالك:** تسجيل الدخول، الـ overview، قائمة الطلبات، تغيير الحالة.
**المرحلة 3 — الجودة والنشر:** اختبارات widget، أيقونة وsplash، بناء APK/IPA، تفعيل الـ push لاحقاً (VAPID موجود في السيرفر).

## ملاحظات أمنية
- الـ demo account للقراءة فقط على السيرفر؛ التطبيق لازم يخزن الـ token في `flutter_secure_storage` (مش SharedPreferences) — مضاف في المرحلة 2.
- مفيش أي secret في التطبيق. الـ `ADMIN_KEY` و الـ TOTP مش للموبايل.
- `must_change_password` لازم يفتح شاشة تغيير الباسورد قبل أي حاجة.

## تشغيل محلي (بعد ما المشروع يتنسخ على الجهاز)
```
cd mobile
flutter create --platforms=android,ios --project-name souqna_mobile .   # يولّد android/ios
flutter pub get
flutter run --dart-define=API_BASE=http://10.0.2.2:4000   # الإيميولاتور
```
