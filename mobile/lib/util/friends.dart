import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

/// Small private keys kept on this phone: who asked a question, who voted, and which shared links are mine.
/// Nothing in them says who the person is.
class FriendKeys {
  FriendKeys._();

  static const _shared = 'friend_links';
  static const _list = 'friend_my_list';
  static const _name = 'friend_name';

  static String _random() {
    final r = Random.secure();
    return [for (var i = 0; i < 12; i++) r.nextInt(256).toRadixString(16).padLeft(2, '0')].join();
  }

  static Future<String> _device(String key) async {
    final p = await SharedPreferences.getInstance();
    final have = p.getString(key) ?? '';
    if (have.length == 24) return have;
    final made = _random();
    await p.setString(key, made);
    return made;
  }

  static Future<String> voter() => _device('friend_voter');
  static Future<String> asker() => _device('friend_asker');

  static Future<Map<String, String>> _owned() async {
    try {
      final v = jsonDecode((await SharedPreferences.getInstance()).getString(_shared) ?? '{}');
      return v is Map ? v.map((k, x) => MapEntry('$k', '$x')) : <String, String>{};
    } catch (_) {
      return <String, String>{};
    }
  }

  static Future<String?> ownerKey(String token) async => (await _owned())[token];

  static Future<void> own(String token, String key) async {
    final all = (await _owned())..[token] = key;
    while (all.length > 30) {
      all.remove(all.keys.first);
    }
    await (await SharedPreferences.getInstance()).setString(_shared, jsonEncode(all));
  }

  static Future<String?> myList() async => (await SharedPreferences.getInstance()).getString(_list);
  static Future<void> setMyList(String token) async => (await SharedPreferences.getInstance()).setString(_list, token);

  static Future<String> name() async => (await SharedPreferences.getInstance()).getString(_name) ?? '';
  static Future<void> saveName(String v) async => (await SharedPreferences.getInstance()).setString(_name, v.trim());
}
