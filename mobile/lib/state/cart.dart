import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/product.dart';

/// One basket line. Only ids and quantities go to the server; prices come from /quote.
class CartLine {
  CartLine({
    required this.productId,
    required this.name,
    this.image,
    this.variantId,
    this.color,
    this.size,
    this.qty = 1,
  });

  final int productId;
  final String name;
  final String? image;
  final int? variantId;
  final String? color;
  final String? size;
  int qty;

  String get key => '$productId:${variantId ?? ''}:${color ?? ''}:${size ?? ''}';

  Map<String, dynamic> toQuoteItem() => {
        'productId': productId,
        if (variantId != null) 'variantId': variantId,
        if (color != null) 'color': color,
        if (size != null) 'size': size,
        'qty': qty,
      };

  Map<String, dynamic> toJson() => {
        'productId': productId,
        'name': name,
        if (image != null) 'image': image,
        if (variantId != null) 'variantId': variantId,
        if (color != null) 'color': color,
        if (size != null) 'size': size,
        'qty': qty,
      };

  static CartLine? fromJson(Object? raw) {
    if (raw is! Map) return null;
    final id = raw['productId'];
    final name = raw['name'];
    if (id is! int || name is! String) return null;
    final qty = raw['qty'];
    return CartLine(
      productId: id,
      name: name,
      image: raw['image'] is String ? raw['image'] as String : null,
      variantId: raw['variantId'] is int ? raw['variantId'] as int : null,
      color: raw['color'] is String ? raw['color'] as String : null,
      size: raw['size'] is String ? raw['size'] as String : null,
      qty: qty is int ? qty.clamp(1, CartState.maxQty).toInt() : 1,
    );
  }
}

/// Where the basket is kept between launches. The app uses [SharedPrefsCartStore]; tests can pass a fake.
abstract class CartStorage {
  Future<String?> read();
  Future<void> write(String json);
}

class SharedPrefsCartStore implements CartStorage {
  static const _key = 'cart_v1';

  @override
  Future<String?> read() async => (await SharedPreferences.getInstance()).getString(_key);

  @override
  Future<void> write(String json) async {
    await (await SharedPreferences.getInstance()).setString(_key, json);
  }
}

/// The basket. It belongs to one store at a time, because checkout is per store.
class CartState extends ChangeNotifier {
  CartState({CartStorage? storage}) : _storage = storage;

  static const maxQty = 20;

  final CartStorage? _storage;
  final Map<String, CartLine> _lines = {};
  String? storeSlug;
  String? storeName;

  List<CartLine> get lines => _lines.values.toList(growable: false);
  bool get isEmpty => _lines.isEmpty;
  int get count => _lines.values.fold(0, (sum, line) => sum + line.qty);

  /// True when [slug] can take a new item without discarding the current basket.
  bool canAddFrom(String slug) => _lines.isEmpty || storeSlug == slug;

  /// Loads the saved basket. A broken saved value is dropped instead of crashing the app.
  Future<void> restore() async {
    final storage = _storage;
    if (storage == null) return;
    try {
      final raw = await storage.read();
      if (raw == null || raw.isEmpty) return;
      final data = jsonDecode(raw);
      if (data is! Map) return;
      final slug = data['storeSlug'];
      final name = data['storeName'];
      final items = data['lines'];
      if (slug is! String || items is! List) return;
      _lines.clear();
      for (final item in items) {
        final line = CartLine.fromJson(item);
        if (line != null) _lines[line.key] = line;
      }
      if (_lines.isEmpty) return;
      storeSlug = slug;
      storeName = name is String ? name : null;
      notifyListeners();
    } catch (_) {
      _lines.clear();
      storeSlug = null;
      storeName = null;
    }
  }

  void _changed() {
    notifyListeners();
    _save();
  }

  void _save() {
    final storage = _storage;
    if (storage == null) return;
    final json = _lines.isEmpty || storeSlug == null
        ? ''
        : jsonEncode({
            'storeSlug': storeSlug,
            'storeName': storeName,
            'lines': _lines.values.map((l) => l.toJson()).toList(),
          });
    // Saving is best effort: the basket still works in memory if the device refuses.
    storage.write(json).catchError((_) {});
  }

  void add({
    required String storeSlug,
    required String storeName,
    required ProductCard product,
    int? variantId,
    String? color,
    String? size,
    int qty = 1,
  }) {
    if (!canAddFrom(storeSlug)) {
      _lines.clear();
    }
    this.storeSlug = storeSlug;
    this.storeName = storeName;
    final line = CartLine(
      productId: product.id,
      name: product.name.pick(),
      image: product.image?.url(preferred: 'thumb'),
      variantId: variantId,
      color: color,
      size: size,
      qty: qty.clamp(1, maxQty).toInt(),
    );
    final existing = _lines[line.key];
    if (existing != null) {
      existing.qty = (existing.qty + line.qty).clamp(1, maxQty).toInt();
    } else {
      _lines[line.key] = line;
    }
    _changed();
  }

  void setQty(String key, int qty) {
    final line = _lines[key];
    if (line == null) return;
    if (qty <= 0) {
      _lines.remove(key);
    } else {
      line.qty = qty.clamp(1, maxQty).toInt();
    }
    if (_lines.isEmpty) {
      storeSlug = null;
      storeName = null;
    }
    _changed();
  }

  void remove(String key) {
    if (_lines.remove(key) == null) return;
    if (_lines.isEmpty) {
      storeSlug = null;
      storeName = null;
    }
    _changed();
  }

  void clear() {
    _lines.clear();
    storeSlug = null;
    storeName = null;
    _changed();
  }

  List<Map<String, dynamic>> toQuoteItems() =>
      _lines.values.map((line) => line.toQuoteItem()).toList(growable: false);
}
