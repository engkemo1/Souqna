import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../api/api_client.dart';
import '../data/admin_repository.dart';
import '../push/admin_push.dart';

/// Admin session: the admin key plus the two-step session proof (valid 4 hours).
/// Both are kept in secure storage (Android Keystore / iOS Keychain), never in plain preferences.
class AdminSession extends ChangeNotifier {
  AdminSession(this._api, this._repo, this._push) {
    // The 4-hour session ended (or the key changed): back to the sign-in screen, key kept so only a new code is needed.
    _api.onUnauthorized = () {
      if (signedIn) _clear(keepKey: true);
    };
  }

  final ApiClient _api;
  final AdminRepository _repo;
  final AdminPush _push;
  static const _storage = FlutterSecureStorage();
  static const _keyName = 'admin_key';
  static const _sessionName = 'admin_session';

  /// False until the saved session was checked, so the app does not flash the wrong screen.
  bool ready = false;
  bool signedIn = false;

  /// Who is signed in: the owner (admin key) or a staff account, and what they may open.
  bool isStaff = false;
  String displayName = '';
  bool canManageStaff = true;
  Map<String, String> perms = {};

  /// True when the signed-in person may open [section] at all (owners and the admin key may open everything).
  bool can(String section) => !isStaff || (perms[section] ?? 'none') != 'none';

  Future<void> _loadMe() async {
    isStaff = _api.extraHeaders['x-admin-key']?.startsWith('staff.') ?? false;
    try {
      final me = await _repo.adminMe();
      displayName = '${me['name'] ?? ''}';
      canManageStaff = me['canManageStaff'] == true;
      final p = me['perms'];
      perms = p is Map ? {for (final e in p.entries) '${e.key}': '${e.value}'} : {};
      if (me['role'] == 'owner') isStaff = false;
    } catch (_) {
      // Keep the defaults: the server still enforces every permission.
    }
  }

  /// The saved admin key, to prefill the sign-in screen after the session expired.
  String savedKey = '';

  void _setHeaders(String key, String? session) {
    _api.extraHeaders
      ..clear()
      ..['x-admin-key'] = key;
    if (session != null && session.isNotEmpty) _api.extraHeaders['x-admin-session'] = session;
  }

  Future<void> restore() async {
    try {
      final key = await _storage.read(key: _keyName);
      final session = await _storage.read(key: _sessionName);
      if (key != null && key.isNotEmpty) {
        savedKey = key.startsWith('staff.') ? '' : key;
        _setHeaders(key, session);
        await _repo.overview(); // proves the saved session is still valid
        await _loadMe();
        signedIn = true;
        if (!isStaff) _push.register();
      }
    } catch (_) {
      // Expired or unreachable: ask for a new code instead of showing a broken admin area.
      _api.extraHeaders.clear();
      signedIn = false;
      try {
        await _storage.delete(key: _sessionName);
      } catch (_) {}
    } finally {
      ready = true;
      notifyListeners();
    }
  }

  /// Throws [ApiException] with the server's code when the key or the code is wrong.
  Future<void> login(String key, String code) async {
    final trimmedKey = key.trim();
    _setHeaders(trimmedKey, null);
    try {
      final session = await _repo.login(code.trim());
      _setHeaders(trimmedKey, session);
      await _storage.write(key: _keyName, value: trimmedKey);
      if (session != null) {
        await _storage.write(key: _sessionName, value: session);
      } else {
        await _storage.delete(key: _sessionName);
      }
      savedKey = trimmedKey;
      signedIn = true;
      notifyListeners();
      _push.register();
    } on ApiException {
      _api.extraHeaders.clear();
      rethrow;
    }
  }

  /// Staff sign-in with a username and password. Throws [ApiException] when they are wrong.
  Future<void> loginStaff(String username, String password) async {
    _api.extraHeaders.clear();
    try {
      final token = await _repo.staffLogin(username.trim().toLowerCase(), password);
      _setHeaders(token, null);
      await _storage.write(key: _keyName, value: token);
      await _storage.delete(key: _sessionName);
      savedKey = '';
      await _loadMe();
      signedIn = true;
      notifyListeners();
    } on ApiException {
      _api.extraHeaders.clear();
      rethrow;
    }
  }

  /// Explicit sign-out: this phone stops getting alerts and the saved key is removed.
  Future<void> logout() async {
    if (!isStaff) await _push.unregister(); // needs the session, so it goes first
    await _clear(keepKey: false);
  }

  Future<void> _clear({required bool keepKey}) async {
    final wasStaff = isStaff;
    _api.extraHeaders.clear();
    signedIn = false;
    isStaff = false;
    perms = {};
    if (!keepKey || wasStaff) savedKey = '';
    try {
      await _storage.delete(key: _sessionName);
      if (!keepKey || wasStaff) await _storage.delete(key: _keyName);
    } catch (_) {
      // The in-memory session is already cleared.
    }
    notifyListeners();
  }
}
