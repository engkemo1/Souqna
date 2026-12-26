import 'dart:convert';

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

const _key = 'custom.requests';

Future<List<MyCustomRequest>> loadMyCustomRequests() async {
  try {
    final raw = (await SharedPreferences.getInstance()).getString(_key);
    final list = raw == null ? const [] : jsonDecode(raw);
    return list is List ? list.map(MyCustomRequest.tryFromJson).whereType<MyCustomRequest>().toList() : const [];
  } catch (_) {
    return const [];
  }
}

Future<void> rememberCustomRequest(MyCustomRequest r) async {
  try {
    final all = [r, ...(await loadMyCustomRequests()).where((x) => x.token != r.token)].take(15);
    await (await SharedPreferences.getInstance()).setString(_key, jsonEncode([for (final x in all) x.toJson()]));
  } catch (_) {
    // the request itself is already with Twist
  }
}
