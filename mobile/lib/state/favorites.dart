import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../models/product.dart';
import 'saved.dart';

/// Products the shopper hearted. Kept on the device as the server's own card JSON.
class FavoritesState extends ChangeNotifier {
  FavoritesState({KeyValueStorage? storage}) : _storage = storage;

  static const maxItems = 200;
  static const _key = 'favorites_v1';

  final KeyValueStorage? _storage;
  List<ProductCard> _items = [];

  List<ProductCard> get items => List.unmodifiable(_items);
  int get count => _items.length;

  bool isFavorite(int id) => _items.any((p) => p.id == id);

  Future<void> restore() async {
    final storage = _storage;
    if (storage == null) return;
    try {
      final raw = await storage.read(_key);
      if (raw != null && raw.isNotEmpty) {
        final list = jsonDecode(raw);
        if (list is List) {
          _items = list
              .whereType<Map>()
              .map((m) => ProductCard.tryFromJson(Map<String, dynamic>.from(m)))
              .whereType<ProductCard>()
              .take(maxItems)
              .toList();
        }
      }
    } catch (_) {
      _items = [];
    }
    notifyListeners();
  }

  /// Adds the product at the top, or removes it if it is already there.
  Future<void> toggle(ProductCard product, {String? storeSlug, String? storeName}) async {
    if (isFavorite(product.id)) {
      _items = _items.where((p) => p.id != product.id).toList();
    } else {
      var card = product;
      final raw = product.raw;
      // Cards from a shop page do not say which shop they belong to; remember it so the product can be opened later.
      if (raw != null && (product.storeSlug == null || product.storeSlug!.isEmpty) && storeSlug != null && storeSlug.isNotEmpty) {
        final withStore = Map<String, dynamic>.from(raw)
          ..['store'] = {
            'slug': storeSlug,
            'name': {'ar': storeName ?? '', 'en': storeName ?? ''},
          };
        card = ProductCard.tryFromJson(withStore) ?? product;
      }
      _items = [card, ..._items].take(maxItems).toList();
    }
    notifyListeners();
    final storage = _storage;
    if (storage == null) return;
    try {
      final json = _items.map((p) => p.raw).whereType<Map<String, dynamic>>().toList();
      await storage.write(_key, jsonEncode(json));
    } catch (_) {
      // Best effort: favourites stay in memory if the device refuses the write.
    }
  }
}
