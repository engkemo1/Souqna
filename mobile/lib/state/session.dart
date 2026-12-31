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
      if (user != null) _end('session_expired');
    };
  }

  final ApiClient _api;
  final Repository _repo;

  /// False for an admin looking into a shop: nothing is saved to this phone's secure storage.
  final bool persist;
  static const _storage = FlutterSecureStorage();
  static const _tokenKey = 'owner_token';
  static const _emailKey = 'owner_last_login';

  /// Runs before a sign-out the person asked for, while the session still works (stops this phone's alerts).
  Future<void> Function()? beforeLogout;

  /// A session is saved on this phone but the server could not be reached: neither signed in nor signed out.
  bool offline = false;

  /// Why the person is back on the sign-in screen, in the server's codes. Null after a normal sign-out.
  String? notice;

  /// What was typed at the last sign-in, so only the password is needed next time.
  String lastLogin = '';
  DateTime _checkedAt = DateTime.now();

  /// False until the saved session was checked, so the app does not flash the wrong screen.
  bool ready = false;
  OwnerUser? user;
  Store? store;

  /// Self-service sign-up: a new shop is 'pending' (hidden from shoppers, adds nothing) until Twist approves it.
  String storeStatus = 'active';
  String? reviewNote;

  /// The join request is not approved yet: the shop sees its request, not its panel.
  bool get waiting => storeStatus == 'pending' || storeStatus == 'rejected';

  bool get isOwner => user != null && _api.token != null;
  bool get mustChangePassword => user?.mustChangePassword ?? false;

  /// null for the store owner; 'orders' | 'catalog' | 'manager' for a staff account.
  String? get staffPerm => user?.staffPerm;

  Future<void> restore() async {
    String? saved;
    try {
      lastLogin = await _storage.read(key: _emailKey) ?? '';
      saved = await _storage.read(key: _tokenKey);
    } catch (_) {
      // Storage that cannot be read any more (a restored backup, a new screen lock): start clean instead of failing on every launch.
      try {
        await _storage.deleteAll();
      } catch (_) {}
    }
    if (saved != null && saved.isNotEmpty) {
      _api.token = saved;
      await _check();
    }
    ready = true;
    notifyListeners();
  }

  /// Asks the server who this session belongs to. Only its «no» signs out: no internet keeps the session for the next try.
  Future<void> _check() async {
    final used = _api.token;
    try {
      final session = await _repo.me();
      if (_api.token != used) return; // signed out, or the password changed, while this was on its way
      await _apply(session);
    } on ApiException catch (e) {
      if (_api.token != used) return;
      if (e.statusCode == 401 || e.statusCode == 403) {
        await _end(e.statusCode == 401 ? 'session_expired' : e.code);
      } else {
        offline = user == null;
      }
    } catch (_) {
      offline = user == null;
    }
  }

  /// «جرّب تاني» on the no-connection screen.
  Future<void> retry() async {
    await _check();
    notifyListeners();
  }

  Future<void> login(String email, String password) async {
    final session = await _repo.login(email, password);
    await _apply(session);
    lastLogin = email.replaceFirst(RegExp(r'@twist\.com$'), '');
    try {
      if (persist) await _storage.write(key: _emailKey, value: lastLogin);
    } catch (_) {}
  }

  /// «نسيت الباسورد»: the code from WhatsApp and a new password sign in straight away.
  Future<void> resetPassword(String email, String code, String password) async {
    final session = await _repo.resetOwnerPassword(email, code, password);
    await _apply(session);
    lastLogin = (session.user?.email ?? email).replaceFirst(RegExp(r'@twist\.com$'), '');
    try {
      if (persist) await _storage.write(key: _emailKey, value: lastLogin);
    } catch (_) {}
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
    lastLogin = '${body['email'] ?? body['phone'] ?? ''}'; // the next sign-in asks for the password only
    try {
      if (persist) await _storage.write(key: _emailKey, value: lastLogin);
    } catch (_) {}
  }

  /// Quietly re-reads the account: renews the session and notices that the shop was approved, or the role changed.
  Future<void> refreshStatus() async {
    if (_api.token == null) return;
    await _check();
    notifyListeners();
  }

  /// The app came back to the screen: renew at most every 10 minutes.
  Future<void> onResume() async {
    if (offline || DateTime.now().difference(_checkedAt).inMinutes >= 10) await refreshStatus();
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

  /// The person pressed «تسجيل الخروج».
  Future<void> logout() async {
    try {
      await beforeLogout?.call().timeout(const Duration(seconds: 4));
    } catch (_) {
      // Signing out never waits for the network.
    }
    await _end(null);
  }

  /// Every phone and browser is signed out, this one included.
  Future<void> logoutEverywhere() async {
    try {
      await beforeLogout?.call().timeout(const Duration(seconds: 4));
    } catch (_) {}
    await _repo.logoutEverywhere();
    await _end(null);
  }

  Future<void> _end(String? why) async {
    notice = why;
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
    offline = false;
    notice = null;
    _checkedAt = DateTime.now();
    try {
      if (persist) await _storage.write(key: _tokenKey, value: token);
    } catch (_) {
      // Signed in all the same; it will only ask again after the app is closed.
    }
    notifyListeners();
  }

  Future<void> _forget() async {
    _api.token = null;
    offline = false;
    user = null;
    store = null;
    try {
      if (persist) await _storage.delete(key: _tokenKey);
    } catch (_) {
      // Nothing more to do: the in-memory session is already cleared.
    }
  }
}
