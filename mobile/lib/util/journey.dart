import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../config/app_config.dart';

/// «رحلة الزوار» from the app: which pages were opened, searches, basket and order steps, and crashes, so the team sees where shoppers get stuck.
/// Same beacon and same rules as the website's `journey.js`: a random id, never what was typed at the checkout, small batches, and it can never
/// break a screen. Off in debug builds, so testing does not fill the numbers.
class Journey with WidgetsBindingObserver {
  Journey._(this._api);

  static Journey? _on;
  static const _idle = Duration(minutes: 30); // a longer silence is a new visit

  final ApiClient _api;
  final _queue = <Map<String, Object?>>[];
  final _errors = <String>{};
  final _random = Random.secure();
  String _vid = '';
  String _sid = '';
  String _path = '/';
  String _lastSearch = '';
  DateTime _touched = DateTime.now();
  bool _sending = false;

  /// Call once, before the first screen.
  static Future<void> start(ApiClient api) async {
    api.extraHeaders['User-Agent'] = 'TwistApp/${AppConfig.build} (${Platform.isIOS ? 'iPhone' : 'Android'}; Mobile)';
    if (kDebugMode || _on != null) return;
    final j = Journey._(api);
    _on = j;
    j._sid = j._id(18);
    j._catchCrashes();
    WidgetsBinding.instance.addObserver(j);
    Timer.periodic(const Duration(seconds: 10), (_) => j._flush());
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString('journey_vid') ?? '';
      j._vid = saved.isEmpty ? j._id(24) : saved;
      if (saved.isEmpty) await prefs.setString('journey_vid', j._vid);
    } catch (_) {
      j._vid = j._id(24);
    }
  }

  /// A page opened. [path] is the website's address for it, so the admin page reads both the same way.
  static void page(String path, [String? title]) {
    final j = _on;
    if (j == null) return;
    j._path = path;
    j._add('page', label: title);
  }

  static void cart(String slug, String product, num value) => _on?._add('cart', label: product, n: value, path: '/s/$slug');
  static void checkout() => _on?._add('checkout', path: '/market-checkout');
  static void order(Iterable<String> numbers) {
    _on?._add('order', label: numbers.join(', '));
    _on?._flush();
  }

  static void place(String label) => _on?._add('place', label: label, n: 0);

  /// Only whether a checkout field was filled, never its text.
  static void field(String name, {required bool filled}) => _on?._add('field', label: name, n: filled ? 1 : 0, path: '/market-checkout');

  static void search(String text, int results) {
    final j = _on;
    final q = text.trim();
    if (j == null || q.length < 2 || q == j._lastSearch) return;
    j._lastSearch = q;
    j._add('search', label: q, n: results);
  }

  void _add(String type, {String? label, num? n, String? path}) {
    final now = DateTime.now();
    if (now.difference(_touched) > _idle) {
      _flush();
      _sid = _id(18);
      _lastSearch = '';
      _errors.clear();
      if (type != 'page') _queue.add({'t': 'page', 'p': _path, 'ts': now.millisecondsSinceEpoch - 1});
    }
    _touched = now;
    _queue.add({
      't': type,
      'p': path ?? _path,
      'ts': now.millisecondsSinceEpoch,
      if (label != null && label.isNotEmpty) 'l': label.length > 160 ? label.substring(0, 160) : label,
      if (n != null) 'n': n.round(),
    });
    if (_queue.length > 120) _queue.removeAt(0);
  }

  Future<void> _flush() async {
    if (_sending || _queue.isEmpty || _vid.isEmpty) return;
    _sending = true;
    final sid = _sid;
    final batch = _queue.take(40).toList();
    _queue.removeRange(0, batch.length);
    try {
      final view = PlatformDispatcher.instance.views.first;
      await _api.post('/site/journey', {
        'sid': sid,
        'vid': _vid,
        'meta': {'src': 'app', 'lang': 'ar', 'w': (view.physicalSize.width / view.devicePixelRatio).round(), 'h': (view.physicalSize.height / view.devicePixelRatio).round()},
        'events': batch,
      });
    } catch (_) {
      if (sid == _sid && _queue.length < 80) _queue.insertAll(0, batch); // no connection: with the next batch
    } finally {
      _sending = false;
    }
  }

  String _id(int length) => List.generate(length, (_) => 'abcdefghijklmnopqrstuvwxyz0123456789'[_random.nextInt(36)]).join();

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _add('leave');
      _flush();
    } else if (state == AppLifecycleState.resumed) {
      _add('return');
    }
  }

  void _catchCrashes() {
    final show = FlutterError.onError;
    FlutterError.onError = (details) {
      show?.call(details);
      _error(details.exception, details.stack);
    };
    PlatformDispatcher.instance.onError = (error, stack) {
      _error(error, stack);
      return false; // still reported the usual way
    };
  }

  /// One line per different crash: the message and the first line of our own code. No personal data.
  void _error(Object error, StackTrace? stack) {
    if (error is ApiException || error is SocketException || error is TimeoutException || _errors.length >= 8) return; // no internet is not a bug
    final where = '${stack ?? ''}'.split('\n').firstWhere((l) => l.contains('package:souqna_mobile'), orElse: () => '');
    final file = RegExp(r'package:souqna_mobile/([^)\s]+)').firstMatch(where)?.group(1) ?? '';
    final text = '${error.runtimeType} $file ${'$error'.split('\n').first}';
    if (_errors.add(text)) _add('error', label: text);
  }
}
