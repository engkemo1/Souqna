import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// A «تصميم خاص» request this phone sent. Its token opens the private page: price offer, messages and sizes.
class MyCustomRequest {
  const MyCustomRequest({required this.number, required this.token, required this.title, this.status = ''});

  final String number;
  final String token;
  final String title;
  final String status;

  String get link => '/custom/$token';

  static MyCustomRequest? tryFromJson(Object? j) {
    if (j is! Map) return null;
    final token = (j['token'] ?? '').toString();
    if (token.isEmpty) return null;
    final item = (j['item'] ?? '').toString();
    return MyCustomRequest(
      number: (j['number'] ?? '').toString(),
      token: token,
      title: (j['title'] ?? '').toString().isNotEmpty ? j['title'].toString() : (item.isEmpty ? 'تصميم خاص' : item),
      status: (j['status'] ?? '').toString(),
    );
  }

  Map<String, String> toJson() => {'number': number, 'token': token, 'title': title};
}

const customStepLabels = <String, String>{
  'new': 'وصلنا طلبك',
  'contacted': 'بنتفق على التفاصيل',
  'quoted': 'عرض السعر جاهز',
  'agreed': 'اتفقنا',
  'in_progress': 'بيتنفّذ',
  'done': 'جاهز',
  'cancelled': 'ملغي',
};

const _customKey = 'custom.requests';
const _brideKey = 'bride.requests';
const _sourcingKey = 'sourcing.requests';
const _draftKey = 'bride.draft';

/// The tokens of these private pages. The phone registers them with its orders, so their alerts reach it without an account.
final privateTokens = ValueNotifier<List<String>>(const []);

Future<void> loadPrivateTokens() async {
  final all = [...await _load(_brideKey), ...await _load(_customKey), ...await _load(_sourcingKey)];
  privateTokens.value = [for (final r in all) r.token];
}

Future<List<MyCustomRequest>> _load(String key) async {
  try {
    final raw = (await SharedPreferences.getInstance()).getString(key);
    final list = raw == null ? const [] : jsonDecode(raw);
    return list is List ? list.map(MyCustomRequest.tryFromJson).whereType<MyCustomRequest>().toList() : const [];
  } catch (_) {
    return const [];
  }
}

Future<void> _remember(String key, MyCustomRequest r) async {
  try {
    final all = [r, ...(await _load(key)).where((x) => x.token != r.token)].take(15);
    await (await SharedPreferences.getInstance()).setString(key, jsonEncode([for (final x in all) x.toJson()]));
    if (!privateTokens.value.contains(r.token)) privateTokens.value = [r.token, ...privateTokens.value];
  } catch (_) {
    // the request itself is already with Twist
  }
}

Future<List<MyCustomRequest>> loadMyCustomRequests() => _load(_customKey);
Future<void> rememberCustomRequest(MyCustomRequest r) => _remember(_customKey, r);

/// «جهاز العروسة»: the same, for the bride's page.
Future<List<MyCustomRequest>> loadMyBrides() => _load(_brideKey);
Future<void> rememberBride({required String number, required String token}) => _remember(_brideKey, MyCustomRequest(number: number, token: token, title: 'جهاز العروسة'));

/// «مش لاقيها؟ نوفرهالك»: the page where the price arrives and missing details are completed.
Future<List<MyCustomRequest>> loadMySourcing() => _load(_sourcingKey);
Future<void> rememberSourcing(MyCustomRequest r) => _remember(_sourcingKey, r);

/// A list like this is written over days: what she typed waits for her on the phone. Null clears it.
Future<void> saveBrideDraft(Map<String, dynamic>? draft) async {
  try {
    final prefs = await SharedPreferences.getInstance();
    draft == null ? await prefs.remove(_draftKey) : await prefs.setString(_draftKey, jsonEncode(draft));
  } catch (_) {
    // the form keeps working without a saved copy
  }
}

Future<Map<String, dynamic>?> loadBrideDraft() async {
  try {
    final raw = (await SharedPreferences.getInstance()).getString(_draftKey);
    final j = raw == null ? null : jsonDecode(raw);
    return j is Map<String, dynamic> ? j : null;
  } catch (_) {
    return null;
  }
}
