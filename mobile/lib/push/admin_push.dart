import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import '../data/admin_repository.dart';

/// Runs when a notification arrives while the app is closed. Must be a top-level function.
@pragma('vm:entry-point')
Future<void> _onAdminBackgroundMessage(RemoteMessage message) async {
  await Firebase.initializeApp();
}

/// Firebase Cloud Messaging for the admin app: new orders, late orders, new stores, server alerts.
/// Never throws: a missing Firebase config must not stop the app from opening.
class AdminPush {
  AdminPush(this._repo);

  final AdminRepository _repo;
  bool _ready = false;

  Future<bool> init() async {
    if (_ready) return true;
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(_onAdminBackgroundMessage);
      _ready = true;
    } catch (e) {
      debugPrint('[admin push] Firebase is not ready: $e');
    }
    return _ready;
  }

  /// This phone starts getting the team alerts. Call after a successful admin sign-in.
  Future<void> register() async {
    if (!await init()) return;
    try {
      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(alert: true, badge: true, sound: true);
      final token = await messaging.getToken();
      if (token != null) await _repo.registerPush(token);
    } catch (e) {
      debugPrint('[admin push] registration failed: $e');
    }
  }

  /// This phone stops getting alerts. Call on an explicit sign-out, while the session is still valid.
  Future<void> unregister() async {
    if (!await init()) return;
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) await _repo.removePush(token);
    } catch (e) {
      debugPrint('[admin push] removal failed: $e');
    }
  }

  /// Alerts that arrive while the app is open (Android shows nothing by itself then).
  Future<StreamSubscription<RemoteMessage>?> listen(void Function(RemoteMessage) onMessage) async {
    if (!await init()) return null;
    return FirebaseMessaging.onMessage.listen(onMessage);
  }

  /// The person tapped an alert (app in the background, or the tap that launched it).
  Future<StreamSubscription<RemoteMessage>?> listenOpened(void Function(RemoteMessage) onOpen) async {
    if (!await init()) return null;
    final first = await FirebaseMessaging.instance.getInitialMessage();
    if (first != null) WidgetsBinding.instance.addPostFrameCallback((_) => onOpen(first));
    return FirebaseMessaging.onMessageOpenedApp.listen(onOpen);
  }
}
