import 'dart:convert';

import '../state/saved.dart';

/// «مقاسي»: the size the shopper last put in the basket, kept on this phone per group (the server's `sizeGroup`: men, women, men-shoes, women-shoes).
/// Letters and numbers are kept apart: XL for tops does not replace 34 for trousers. Same rules as the website's `mySize.js`.
class MySize {
  MySize({KeyValueStorage? storage}) : _storage = storage ?? PrefsStorage();

  static const _key = 'my_size_v1';
  static final _number = RegExp(r'^\d+(\.5)?$');
  static final _letter = RegExp(r'^(XXS|XS|S|M|L|XL|\dXL)$');
  static final _manyX = RegExp(r'^(X{2,})L$');
  static final _space = RegExp(r'\s');

  final KeyValueStorage _storage;

  /// One spelling per size: «xxl» and «2XL» are the same.
  static String normalize(String size) {
    final s = size.toUpperCase().replaceAll(_space, '');
    final m = _manyX.firstMatch(s);
    return m == null ? s : '${m[1]!.length}XL';
  }

  static String? _slot(String group, String size) {
    if (group.isEmpty) return null;
    if (_number.hasMatch(size)) return '$group:number';
    return _letter.hasMatch(size) ? '$group:letter' : null;
  }

  Future<Map<String, dynamic>> _load() async {
    try {
      final v = jsonDecode(await _storage.read(_key) ?? '{}');
      return v is Map ? Map<String, dynamic>.from(v) : {};
    } catch (_) {
      return {};
    }
  }

  /// The product's own spelling of the remembered size, or null.
  Future<String?> of(String group, List<String> sizes) async {
    if (group.isEmpty || sizes.length < 2) return null;
    final saved = await _load();
    for (final s in sizes) {
      final n = normalize(s);
      final slot = _slot(group, n);
      if (slot != null && saved[slot] == n) return s;
    }
    return null;
  }

  Future<void> remember(String group, List<String> sizes, String? size) async {
    if (size == null || sizes.length < 2) return;
    final n = normalize(size);
    final slot = _slot(group, n);
    if (slot == null) return;
    try {
      await _storage.write(_key, jsonEncode({...await _load(), slot: n}));
    } catch (_) {
      // Best effort: the shopper picks the size again next time.
    }
  }
}

String mySizeNote(String label) => 'اخترنالك $label زي آخر مرة. لو لحد تاني غيّره.';
