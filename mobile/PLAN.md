# Souqna Mobile (Flutter) — الخطة والعقد

## الهدف
تطبيق Flutter واحد (Android + iOS) بيستخدم الـ API الموجود بدون تغيير في الـ backend:
1. **المتسوق**: المحلات → منتجات المحل → تفاصيل المنتج (لون/مقاس) → السلة → إتمام الطلب (الدفع عند الاستلام).
2. **صاحب المحل**: تسجيل دخول → تغيير الباسورد الإجباري → نظرة عامة → الطلبات وتغيير حالتها.

## العقد الحقيقي للـ API (متأكد من الكود)
| Endpoint | الاستخدام | الشكل |
|---|---|---|
| `GET /api/marketplace` | قائمة المحلات | `{ stores: [...] }` |
| `GET /api/stores/:slug` | بيانات المحل | `{ store, categories, allCategories, banners, offers }` |
| `GET /api/stores/:slug/products?page&limit&sort&category&q` | المنتجات | `{ items, total, page, pages, facets }` |
| `GET /api/stores/:slug/products/:pslug` | تفاصيل المنتج | `{ product, related, offers }` |
| `POST /api/stores/:slug/quote` | تسعير السلة (السيرفر هو اللي يحسب) | `{ lines, subtotal, discount, shipping, total, hasErrors, couponError }` |
| `POST /api/stores/:slug/orders` | إنشاء الطلب | body: `name, phone, governorate, city, address, notes, storeNote, coupon, items, expectedTotal, idempotencyKey` → `201 { order: { number, total, trackToken } }` |
| `POST /api/auth/login` | دخول المالك | `{ token, user, store }` |
| `GET /api/auth/me` | تجديد الجلسة | `{ user, store, token }` |
| `POST /api/auth/change-password` | تغيير الباسورد | body `{ current, password }` → `{ ok, token }` |
| `GET /api/owner/overview?range=7` | نظرة عامة | `{ today, kpis, statusCounts, recentOrders, lowStock }` |
| `GET /api/owner/orders?status&page&limit` | قائمة الطلبات | `{ items, total, page, pages, counts }` |
| `GET /api/owner/orders/:id` | تفاصيل طلب | `{ order: { ..., next: [...], items, events } }` |
| `PATCH /api/owner/orders/:id/status` | تغيير الحالة | body `{ status, note? }` |

> تصحيح: الخطة الأولى كتبت `/api/quote` و `/api/orders`. الصح هو تحت `/api/stores/:slug/`.
> الـ cart بيخزّن ids والكميات بس، والسعر دايماً بيجي من `/quote`.

## الحالات
- الطلب: `pending → confirmed → processing → shipped → delivered`، و`cancelled` في أي وقت قبل التسليم. المسموح من السيرفر بيجي في `next`.
- التوصيل `platform` (Twist) بيحدد الحالات `shipped/delivered` تلقائياً، فالمالك مش بيغيّرهم.

## المراحل
- **المرحلة 0 — الأساس**: config، API client، models، cart.
- **المرحلة 1 — المتسوق**: الرئيسية، المحل، المنتج، السلة، checkout، صفحة النجاح.
- **المرحلة 2 — المالك**: دخول، تغيير الباسورد الإجباري، نظرة عامة، الطلبات، تفاصيل الطلب والحالة.
- **المرحلة 3 — الجودة**: اختبارات الـ models والتنسيق، README، تعليمات البناء.

## ما مش متضمن (ومحتاج قرار)
- تتبع الطلب برابط `trackToken` (شاشة منفصلة).
- إدارة المنتجات من الموبايل (الـ API موجود بس الشاشات مش في النطاق دلوقتي).
- Push notifications وأيقونة الـ launcher.
- حفظ السلة بعد قفل التطبيق (حالياً في الذاكرة).
