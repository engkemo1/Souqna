import 'package:flutter/foundation.dart';

import '../models/product.dart';

/// One cart line. The client only keeps ids + quantities; prices are
/// always re-read on the server through POST /quote.
class CartLine {
  CartLine({
    required this.productId,
    required this.name,
    required this.image,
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

  /// Key used to merge identical lines (same product + variant).
  String get key => '$productId:${variantId ?? ''}:${color ?? ''}:${size ?? ''}';

  /// Shape expected by the server's quote(): `{ productId, variantId, qty, color, size }`.
  Map<String, dynamic> toQuoteItem() => {
        'productId': productId,
        if (variantId != null) 'variantId': variantId,
        if (color != null) 'color': color,
        if (size != null) 'size': size,
        'qty': qty,
      };
}

class CartState extends ChangeNotifier {
  final Map<String, CartLine> _lines = {};

  List<CartLine> get lines => _lines.values.toList(growable: false);
  int get count => _lines.values.fold(0, (s, l) => s + l.qty);
  bool get isEmpty => _lines.isEmpty;

  void add(ProductCard product, {int? variantId, String? color, String? size, int qty = 1}) {
    final candidate = CartLine(
      productId: product.id,
      name: product.name.pick(),
      image: product.image?.urlFor(),
      variantId: variantId,
      color: color,
      size: size,
      qty: qty,
    );
    final existing = _lines[candidate.key];
    if (existing != null) {
      existing.qty += qty;
    } else {
      _lines[candidate.key] = candidate;
    }
    notifyListeners();
  }

  void setQty(String key, int qty) {
    final line = _lines[key];
    if (line == null) return;
    if (qty <= 0) {
      _lines.remove(key);
    } else {
      line.qty = qty.clamp(1, 20);
    }
    notifyListeners();
  }

  void remove(String key) {
    if (_lines.remove(key) != null) notifyListeners();
  }

  void clear() {
    _lines.clear();
    notifyListeners();
  }

  List<Map<String, dynamic>> toQuoteItems() =>
      _lines.values.map((l) => l.toQuoteItem()).toList(growable: false);
}
