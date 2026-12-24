import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../api/api_client.dart';
import '../data/repository.dart';
import '../models/owner.dart';
import '../models/store.dart';

/// Owner session. The token is kept in secure storage, never in plain preferences.
class SessionState extends ChangeNotifier {
  SessionState(this._api, this._repo, {this.persist = true}) {
    // An expired or revoked owner session signs out, so the owner returns to the login screen.
    _api.onUnauthorized = () {
      if (user != null) logout();
    };
  }

  final ApiClient _api;
  final Repository _repo;

  /// False for an admin looking into a shop: nothing is saved to this phone's secure storage.
  final bool persist;
  static const _storage = FlutterSecureStorage();
  static const _tokenKey = 'owner_token';

  /// False until the saved session was checked, so the app does not flash the wrong screen.
  bool ready = false;
  OwnerUser? user;
  Store? store;

  /// Self-service sign-up: a new shop is 'pending' (hidden from shoppers) until Twist approves it.
  String storeStatus = 'active';
  String? reviewNote;

  bool get isOwner => user != null && _api.token != null;
  bool get mustChangePassword => user?.mustChangePassword ?? false;

  /// null for the store owner; 'orders' | 'catalog' | 'manager' for a staff account.
  String? get staffPerm => user?.staffPerm;

  Future<void> restore() async {
    try {
      final saved = await _storage.read(key: _tokenKey);
      if (saved != null && saved.isNotEmpty) {
        _api.token = saved;
        final session = await _repo.me();
        await _apply(session);
      }
    } catch (_) {
      // Expired or unreachable: start signed out instead of showing a broken owner area.
      await _forget();
    } finally {
      ready = true;
      notifyListeners();
    }
  }

  Future<void> login(String email, String password) async {
    final session = await _repo.login(email, password);
    await _apply(session);
  }

  /// Admin "open this shop's panel": signs in with a token the server minted for the shop owner.
  Future<void> openWithToken(String token) async {
    _api.token = token;
    await _apply(await _repo.me());
    ready = true;
    notifyListeners();
  }

  /// New shop signs up by itself and is signed in right away.
  Future<void> register(Map<String, dynamic> body) async {
    final session = await _repo.registerStore(body);
    await _apply(session);
  }

  /// Quietly re-reads the account (e.g. to notice that the shop was approved).
  Future<void> refreshStatus() async {
    try {
      await _apply(await _repo.me());
    } catch (_) {
      // Keep the current state; the next tick tries again.
    }
  }

  Future<void> changePassword(String current, String next) async {
    final token = await _repo.changePassword(current, next);
    if (token.isEmpty) throw ApiException(500, 'no_token', 'تعذّر تحديث الجلسة. سجّل دخول تاني.');
    _api.token = token;
    if (persist) await _storage.write(key: _tokenKey, value: token);
    final u = user;
    if (u != null) user = u.copyWith(mustChangePassword: false);
    notifyListeners();
  }

  Future<void> logout() async {
    await _forget();
    notifyListeners();
  }

  Future<void> _apply(OwnerSession session) async {
    final token = session.token;
    final owner = session.user;
    if (token == null || token.isEmpty || owner == null) {
      throw ApiException(403, 'not_owner', 'الحساب ده مش لصاحب محل.');
    }
    _api.token = token;
    user = owner;
    store = session.store;
    storeStatus = session.storeStatus;
    reviewNote = session.reviewNote;
    if (persist) await _storage.write(key: _tokenKey, value: token);
    notifyListeners();
  }

  Future<void> _forget() async {
    _api.token = null;
    user = null;
    store = null;
    try {
      if (persist) await _storage.delete(key: _tokenKey);
    } catch (_) {
      // Nothing more to do: the in-memory session is already cleared.
    }
  }
}
