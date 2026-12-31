import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
    // Firebase: reads google-services.json (both app ids are in it).
    id("com.google.gms.google-services")
}

// The upload key for Google Play: android/key.properties (never in git, see docs/google-play.md). Without it a release is signed with the debug key,
// which runs on your own phone but Google Play refuses.
val uploadKey = Properties().apply {
    val file = rootProject.file("key.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}
val hasUploadKey = uploadKey.getProperty("storeFile") != null

android {
    // Kept as-is so MainActivity does not have to move. The install id comes from the flavor below.
    namespace = "com.example.souqna_mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        minSdk = maxOf(23, flutter.minSdkVersion) // flutter_secure_storage and Firebase need API 23+
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // Two apps from one codebase:
    //   shopper -> flutter run --flavor shopper -t lib/main.dart       (com.twist.souqna)
    //   owner   -> flutter run --flavor owner   -t lib/main_owner.dart (com.twist.souqna.owner)
    //   admin   -> flutter run --flavor admin   -t lib/main_admin.dart (com.twist.souqna.admin)
    flavorDimensions += "app"
    productFlavors {
        create("shopper") {
            dimension = "app"
            applicationId = "com.twist.souqna"
            manifestPlaceholders["appLabel"] = "Twist Store"
        }
        create("owner") {
            dimension = "app"
            applicationId = "com.twist.souqna.owner"
            manifestPlaceholders["appLabel"] = "Twist Store للمحلات"
        }
        create("admin") {
            dimension = "app"
            applicationId = "com.twist.souqna.admin"
            manifestPlaceholders["appLabel"] = "Twist Admin"
        }
    }

    signingConfigs {
        if (hasUploadKey) {
            create("upload") {
                storeFile = rootProject.file(uploadKey.getProperty("storeFile"))
                storePassword = uploadKey.getProperty("storePassword")
                keyAlias = uploadKey.getProperty("keyAlias")
                keyPassword = uploadKey.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName(if (hasUploadKey) "upload" else "debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
