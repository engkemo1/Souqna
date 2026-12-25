import 'dart:convert';
import 'dart:io';
import 'dart:isolate';

/// The last home page the server sent, kept in the app's cache folder, so the app opens on products at once
/// (and still shows something without internet) while the fresh page loads.
/// The page is big, so it is read and written away from the screen's thread.
class HomeCache {
  static const _maxAge = Duration(days: 3);
  static const _saveEvery = Duration(minutes: 5);
  static DateTime? _saved;

  static String get _path => '${Directory.systemTemp.path}/twist_home_v1.json';

  static Future<void> save(Map<String, dynamic> home) async {
    final now = DateTime.now();
    if (_saved != null && now.difference(_saved!) < _saveEvery) return;
    _saved = now;
    final path = _path;
    final page = {'at': now.millisecondsSinceEpoch, 'home': home};
    try {
      await Isolate.run(() => File(path).writeAsStringSync(jsonEncode(page)));
    } catch (_) {
      // Best effort: without it the page just loads from the server.
    }
  }

  static Future<Map<String, dynamic>?> read() async {
    final path = _path;
    try {
      final j = await Isolate.run(() => jsonDecode(File(path).readAsStringSync()));
      if (j is! Map || j['at'] is! int || j['home'] is! Map<String, dynamic>) return null;
      final age = DateTime.now().millisecondsSinceEpoch - (j['at'] as int);
      return age < 0 || age > _maxAge.inMilliseconds ? null : j['home'] as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }
}
