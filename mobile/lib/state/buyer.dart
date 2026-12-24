import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../api/api_client.dart';
import '../data/repository.dart';

/// The shopper's optional account (the website's «حسابي»). Everything still works without it;
/// signed in, orders are linked to the account and follow the shopper to any phone.
class BuyerState extends ChangeNotifier {
  BuyerState(this._api, this._repo);

  final ApiClient _api;
  final Repository _repo;
  static const _storage = FlutterSecureStorage();
  static const _key = 'buyer_token';

  bool ready = false;
  String name = '';
  String phone = '';

  bool get signedIn => _api.buyerToken != null && name.isNotEmpty;

  Future<void> restore() async {
    try {
      final saved = await _storage.read(key: _key);
      if (saved != null && saved.isNotEmpty) {
        _api.buyerToken = saved;
        _apply(await _repo.buyerMe());
      }
    } catch (e) {
      // Only a rejected token ends the session; no network keeps it for next time.
      if (e is ApiException && e.isUnauthorized) await _forget();
    } finally {
      ready = true;
      notifyListeners();
    }
  }

  void _apply(Map<String, dynamic> buyer) {
    name = (buyer['name'] ?? '').toString();
    final p = (buyer['phone'] ?? '').toString();
    phone = RegExp(r'^0?1[0-9]{9}$').hasMatch(p) ? p : ''; // Google-only accounts hold a placeholder, not a number
  }

  Future<void> _enter(Map<String, dynamic> res) async {
    final token = (res['token'] ?? '').toString();
    if (token.isEmpty) throw ApiException(500, 'no_token', 'تعذّر تسجيل الدخول. حاول تاني.');
    _api.buyerToken = token;
    await _storage.write(key: _key, value: token);
    final b = res['buyer'];
    _apply(b is Map ? Map<String, dynamic>.from(b) : <String, dynamic>{});
    notifyListeners();
  }

  Future<void> login(String phone, String password) async => _enter(await _repo.buyerLogin(phone, password));

  Future<void> register(String name, String phone, String password) async =>
      _enter(await _repo.buyerRegister(name, phone, password));

  /// Which extra routes are on: WhatsApp code and Google (the web client id Google needs to issue an ID token).
  Future<({bool whatsapp, String? google})> options() async {
    try {
      final j = await _repo.buyerAuthOptions();
      final g = j['google'];
      return (whatsapp: j['whatsapp'] == true, google: g is String && g.isNotEmpty ? g : null);
    } catch (_) {
      return (whatsapp: false, google: null);
    }
  }

  Future<Map<String, dynamic>> sendCode(String phone) => _repo.buyerOtpSend(phone);

  /// Returns true when the code was right and the shopper is in, false when a new number still needs a name.
  Future<bool> verifyCode(String phone, String code, {String? name}) async {
    final res = await _repo.buyerOtpVerify(phone, code, name: name);
    if (res['needName'] == true) return false;
    await _enter(res);
    return true;
  }

  /// Google sign-in. Returns false when the shopper closed the Google sheet.
  Future<bool> signInWithGoogle(String webClientId) async {
    final google = GoogleSignIn(scopes: const ['email'], serverClientId: webClientId);
    await google.signOut(); // always show the account chooser
    final account = await google.signIn();
    if (account == null) return false;
    final idToken = (await account.authentication).idToken;
    if (idToken == null || idToken.isEmpty) throw ApiException(0, 'google', 'جوجل ماردّش ببيانات الدخول. حاول تاني.');
    await _enter(await _repo.buyerGoogle(idToken));
    return true;
  }

  Future<void> rename(String value) async {
    await _repo.buyerRename(value);
    name = value;
    notifyListeners();
  }

  /// Signs out on this phone only (like the website). It must not end the shopper's sessions on other devices.
  Future<void> logout() async {
    await _forget();
    notifyListeners();
  }

  /// Deletes the account on the server, then forgets it here. Throws when the server did not delete it.
  Future<void> deleteAccount() async {
    await _repo.buyerDeleteAccount();
    await _forget();
    notifyListeners();
  }

  Future<void> _forget() async {
    _api.buyerToken = null;
    name = '';
    phone = '';
    await _storage.delete(key: _key);
  }
}
