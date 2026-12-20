import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import '../data/repository.dart';

/// Runs when a notification arrives while the app is closed. Must be a top-level function.
@pragma('vm:entry-point')
Future<void> _onBackgroundMessage(RemoteMessage message) async {
  await Firebase.initializeApp();
}

/// Firebase Cloud Messaging for both apps. The device token goes to the server,
/// which sends new-order alerts to store owners and order updates to shoppers.
/// Never throws: a missing Firebase config must not stop the app from opening.
class PushService {
  PushService(this._repo);

  final Repository _repo;
  bool _ready = false;

  Future<bool> init() async {
    if (_ready) return true;
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(_onBackgroundMessage);
      _ready = true;
    } catch (e) {
      debugPrint('[push] Firebase is not ready: $e');
    }
    return _ready;
  }

  Future<String?> _token() async {
    final messaging = FirebaseMessaging.instance;
    await messaging.requestPermission(alert: true, badge: true, sound: true);
    return messaging.getToken();
  }

  /// Store owner: this device gets new-order alerts for the owner's store.
  Future<void> registerOwner() async {
    if (!await init()) return;
    try {
      final token = await _token();
      if (token == null) return;
      await _repo.registerOwnerPush(token);
    } catch (e) {
      debugPrint('[push] owner registration failed: $e');
    }
  }

  /// Shopper: this device gets updates for the orders it placed ([trackTokens] are their private tokens).
  Future<void> registerShopper(List<String> trackTokens) async {
    if (!await init()) return;
    try {
      final token = await _token();
      if (token == null) return;
      await _repo.registerShopperPush(token, trackTokens);
    } catch (e) {
      debugPrint('[push] shopper registration failed: $e');
    }
  }
}
