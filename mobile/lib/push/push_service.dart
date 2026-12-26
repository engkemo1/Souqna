import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/widgets.dart';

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
  String _role = ''; // 'owner' | 'shopper': what to re-register when Firebase rotates the token
  List<String> _trackTokens = const [];
  String _lastShopperSig = '';

  Future<bool> init() async {
    if (_ready) return true;
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(_onBackgroundMessage);
      FirebaseMessaging.instance.onTokenRefresh.listen((_) {
        // The token changed: tell the server again, otherwise alerts silently stop.
        if (_role == 'owner') registerOwner();
        if (_role == 'shopper') registerShopper(_trackTokens, force: true);
      });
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
  /// False when it did not work (no internet, for example), so the caller can try again later.
  Future<bool> registerOwner() async {
    _role = 'owner';
    if (!await init()) return false;
    try {
      final token = await _token();
      if (token == null) return false;
      await _repo.registerOwnerPush(token);
      return true;
    } catch (e) {
      debugPrint('[push] owner registration failed: $e');
      return false;
    }
  }

  /// Signing out: this phone stops getting the shop's orders. Call it while the session is still valid.
  Future<void> unregisterOwner() async {
    _role = '';
    if (!_ready) return;
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) await _repo.removeOwnerPush(token);
    } catch (e) {
      debugPrint('[push] owner removal failed: $e');
    }
  }

  /// Shopper: this device gets updates for the orders it placed ([trackTokens] are their private tokens),
  /// and everything for the account when [signedIn] (price drops, back in stock, offers).
  Future<void> registerShopper(List<String> trackTokens, {bool signedIn = false, bool force = false}) async {
    _role = 'shopper';
    _trackTokens = trackTokens;
    final sig = '${trackTokens.join(',')}|$signedIn';
    if (!force && sig == _lastShopperSig) return;
    if (!await init()) return;
    try {
      final token = await _token();
      if (token == null) return;
      await _repo.registerShopperPush(token, trackTokens);
      _lastShopperSig = sig;
    } catch (e) {
      debugPrint('[push] shopper registration failed: $e');
    }
  }

  /// Alerts that arrive while the app is open (the system shows nothing by itself then).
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
