import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/bilingual.dart';
import '../models/media.dart';
import '../models/product.dart';
import '../util/journey.dart';

/// One basket line. Only ids and quantities go to the server; prices come from /quote.
class CartLine {
  CartLine({
    required this.storeSlug,
    required this.storeName,
    required this.productId,
    required this.name,
    this.image,
    this.variantId,
    this.color,
    this.colorName,
    this.size,
    this.price,
    this.qty = 1,
  });

  /// The price when it was added: only for the reminder of a basket left behind, never what is charged.
  final num? price;
  final String storeSlug;
  final String storeName;
  final int productId;
  final String name;
  final String? image;
  final int? variantId;
  final String? color;
  final String? colorName;
  final String? size;
  int qty;

  String get key => '$storeSlug:$productId:${variantId ?? ''}:${color ?? ''}:${size ?? ''}';

  Map<String, dynamic> toQuoteItem() => {
        'productId': productId,
        if (variantId != null) 'variantId': variantId,
        if (color != null) 'color': color,
        if (size != null) 'size': size,
        'qty': qty,
      };

  Map<String, dynamic> toJson() => {
        'storeSlug': storeSlug,
        'storeName': storeName,
        'productId': productId,
        'name': name,
        if (image != null) 'image': image,
        if (variantId != null) 'variantId': variantId,
        if (color != null) 'color': color,
        if (colorName != null) 'colorName': colorName,
        if (size != null) 'size': size,
        if (price != null) 'price': price,
        'qty': qty,
      };

  /// [fallbackSlug] / [fallbackName] carry the store of a basket saved by the older one-store version.
  static CartLine? fromJson(Object? raw, {String? fallbackSlug, String? fallbackName}) {
    if (raw is! Map) return null;
    final id = raw['productId'];
    final name = raw['name'];
    final slug = raw['storeSlug'] is String ? raw['storeSlug'] as String : fallbackSlug;
    if (id is! int || name is! String || slug == null || slug.isEmpty) return null;
    final qty = raw['qty'];
    return CartLine(
      storeSlug: slug,
      storeName: raw['storeName'] is String ? raw['storeName'] as String : (fallbackName ?? slug),
      productId: id,
      name: name,
      image: raw['image'] is String ? raw['image'] as String : null,
      variantId: raw['variantId'] is int ? raw['variantId'] as int : null,
      color: raw['color'] is String ? raw['color'] as String : null,
      colorName: raw['colorName'] is String ? raw['colorName'] as String : null,
      size: raw['size'] is String ? raw['size'] as String : null,
      price: raw['price'] is num ? raw['price'] as num : null,
      qty: qty is int ? qty.clamp(1, CartState.maxQty).toInt() : 1,
    );
  }
}

/// Turns the server's "order again" answer into basket lines. Broken entries are skipped.
List<CartLine> cartLinesFromReorder(Map<String, dynamic> j) {
  final store = j['store'];
  final slug = store is Map && store['slug'] is String ? store['slug'] as String : '';
  final lines = j['lines'];
  if (slug.isEmpty || lines is! List) return const [];
  final storeName = Bilingual.fromJson((store as Map)['name']).pick();
  final out = <CartLine>[];
  for (final l in lines) {
    if (l is! Map || l['productId'] is! num) continue;
    out.add(
      CartLine(
        storeSlug: slug,
        storeName: storeName.isEmpty ? slug : storeName,
        productId: (l['productId'] as num).toInt(),
        name: Bilingual.fromJson(l['name']).pick(),
        image: MediaImage.fromJson(l['image'])?.url(preferred: 'thumb'),
        variantId: l['variantId'] is num ? (l['variantId'] as num).toInt() : null,
        color: l['color'] is String ? l['color'] as String : null,
        size: l['size'] is String ? l['size'] as String : null,
        price: l['price'] is num ? l['price'] as num : null,
        qty: l['qty'] is num ? (l['qty'] as num).toInt().clamp(1, CartState.maxQty).toInt() : 1,
      ),
    );
  }
  return out;
}

/// The lines of one store inside the basket.
class CartGroup {
  CartGroup(this.slug, this.name, this.lines);

  final String slug;
  final String name;
  final List<CartLine> lines;

  int get count => lines.fold(0, (sum, l) => sum + l.qty);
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

/// One basket for the whole marketplace (like the website): lines from any number of stores, grouped by store.
/// Checkout places one order per store in a single go.
class CartState extends ChangeNotifier {
  CartState({CartStorage? storage}) : _storage = storage;

  static const maxQty = 20;

  final CartStorage? _storage;
  final Map<String, CartLine> _lines = {}; // insertion order = the order things were added

  List<CartLine> get lines => _lines.values.toList(growable: false);
  bool get isEmpty => _lines.isEmpty;
  int get count => _lines.values.fold(0, (sum, line) => sum + line.qty);

  /// The lines grouped by store, stores in the order their first item was added.
  List<CartGroup> get groups {
    final map = <String, CartGroup>{};
    for (final line in _lines.values) {
      map.putIfAbsent(line.storeSlug, () => CartGroup(line.storeSlug, line.storeName, [])).lines.add(line);
    }
    return map.values.toList(growable: false);
  }

  int get storeCount => _lines.values.map((l) => l.storeSlug).toSet().length;

  List<CartLine> linesOf(String slug) => _lines.values.where((l) => l.storeSlug == slug).toList(growable: false);

  /// A basket can hold any store now; kept so older call sites keep working.
  bool canAddFrom(String slug) => true;

  /// Loads the saved basket (also the old one-store format). A broken saved value is dropped instead of crashing the app.
  Future<void> restore() async {
    final storage = _storage;
    if (storage == null) return;
    try {
      final raw = await storage.read();
      if (raw == null || raw.isEmpty) return;
      final data = jsonDecode(raw);
      if (data is! Map) return;
      final items = data['lines'];
      if (items is! List) return;
      final oldSlug = data['storeSlug'] is String ? data['storeSlug'] as String : null;
      final oldName = data['storeName'] is String ? data['storeName'] as String : null;
      _lines.clear();
      for (final item in items) {
        final line = CartLine.fromJson(item, fallbackSlug: oldSlug, fallbackName: oldName);
        if (line != null) _lines[line.key] = line;
      }
      if (_lines.isEmpty) return;
      notifyListeners();
    } catch (_) {
      _lines.clear();
    }
  }

  void _changed() {
    notifyListeners();
    _save();
  }

  void _save() {
    final storage = _storage;
    if (storage == null) return;
    final json = _lines.isEmpty ? '' : jsonEncode({'version': 2, 'lines': _lines.values.map((l) => l.toJson()).toList()});
    // Saving is best effort: the basket still works in memory if the device refuses.
    storage.write(json).catchError((_) {});
  }

  void add({
    required String storeSlug,
    required String storeName,
    required ProductCard product,
    int? variantId,
    String? color,
    String? colorName,
    String? size,
    String? image, // photo of the chosen colour; falls back to the product's main photo
    int qty = 1,
  }) {
    final line = CartLine(
      storeSlug: storeSlug,
      storeName: storeName.isEmpty ? storeSlug : storeName,
      productId: product.id,
      name: product.name.pick(),
      image: image ?? product.image?.url(preferred: 'thumb'),
      variantId: variantId,
      color: color,
      colorName: colorName,
      size: size,
      price: product.price,
      qty: qty.clamp(1, maxQty).toInt(),
    );
    _merge(line);
    Journey.cart(storeSlug, line.name, product.price * line.qty);
    _changed();
  }

  /// Adds ready-made lines at once ("order again").
  void addLines(Iterable<CartLine> lines) {
    for (final line in lines) {
      _merge(line);
    }
    _changed();
  }

  void _merge(CartLine line) {
    final existing = _lines[line.key];
    if (existing != null) {
      existing.qty = (existing.qty + line.qty).clamp(1, maxQty).toInt();
    } else {
      _lines[line.key] = line;
    }
  }

  void setQty(String key, int qty) {
    final line = _lines[key];
    if (line == null) return;
    if (qty <= 0) {
      _lines.remove(key);
    } else {
      line.qty = qty.clamp(1, maxQty).toInt();
    }
    _changed();
  }

  void remove(String key) {
    if (_lines.remove(key) == null) return;
    _changed();
  }

  /// Takes one store's lines out of the basket (a closed shop, or the shopper's choice).
  void removeStore(String slug) {
    _lines.removeWhere((_, l) => l.storeSlug == slug);
    _changed();
  }

  void clear() {
    _lines.clear();
    _changed();
  }

  List<Map<String, dynamic>> toQuoteItems(String slug) =>
      _lines.values.where((l) => l.storeSlug == slug).map((line) => line.toQuoteItem()).toList(growable: false);
}
