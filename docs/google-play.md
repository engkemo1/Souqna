# تنزيل أبلكيشن العملاء على Google Play

## 1. مفتاح التوقيع (مرة واحدة بس)
من فولدر `mobile/android`:

```
keytool -genkey -v -keystore twist-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

هيسألك على كلمة سر: اختارها إنت واحفظها. لو `keytool` مش معروف، استخدمه من فولدر `jbr\bin` جوه Android Studio.

اعمل ملف `mobile/android/key.properties` وفيه 4 سطور:

```
storeFile=twist-upload.jks
storePassword=كلمة السر
keyAlias=upload
keyPassword=كلمة السر
```

**مهم:** الملفين دول مش بيتنزلوا على git. خد منهم نسخة في مكان آمن.

## 2. ابني الملف
من فولدر `mobile`:

```
flutter build appbundle --flavor shopper -t lib/main.dart
```

الملف: `build/app/outputs/bundle/shopperRelease/app-shopper-release.aab`

## 3. ارفعه
1. افتح https://play.google.com/console واعمل حساب مطوّر واعمل أبلكيشن جديد باسم Twist Store.
2. ارفع الملف في Testing الأول، وجرّبه على موبايلك قبل النشر.
3. سياسة الخصوصية: `https://twistegy.com/privacy`
4. في Data safety قول إن الأبلكيشن بياخد: الاسم، رقم الموبايل، العنوان، الطلبات، الصور اللي العميل بيرفعها، نشاط الاستخدام، وأخطاء الأبلكيشن. مش بنبيع بيانات، والعميل يقدر يمسح حسابه من «حسابي».

## 4. الدخول بجوجل
Google Play بيوقّع الأبلكيشن بمفتاح تاني. من Play Console ← App integrity انسخ SHA-1 وSHA-256 وضيفهم لأبلكيشن `com.twist.souqna` في Firebase ← Project settings. من غيرها الدخول بجوجل مش هيشتغل عند العملاء.

## 5. كل تحديث بعد كده
1. زوّد الرقم اللي بعد `+` في `mobile/pubspec.yaml`، ونفس الرقم في `mobile/lib/config/app_config.dart` (`build`).
2. ابني وارفع زي الخطوة 2 و3.
3. بعد ما ينزل فعلًا على المتجر: لوحة الأدمن ← السيرفر والنسخ ← «تحديث أبلكيشن العملاء» واكتب الرقم الجديد. الأبلكيشن هيقول للعملاء يحدّثوا.
