import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/state/cart.dart';

class _MemoryStorage implements CartStorage {
  _MemoryStorage([this.value]);

  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String json) async => value = json;
}

void main() {
  test('order again fills the basket and merges with what is already there', () {
    final lines = cartLinesFromReorder({
      'store': {'slug': 'twist', 'name': {'ar': 'تويست', 'en': 'Twist'}},
      'lines': [
        {'productId': 7, 'variantId': 3, 'name': {'ar': 'تيشيرت'}, 'color': '#1B1B1B', 'size': 'M', 'qty': 2, 'image': null},
        {'name': {'ar': 'من غير رقم'}},
      ],
      'skipped': [],
    });
    expect(lines.length, 1);
    final cart = CartState()
      ..addLines(lines)
      ..addLines(cartLinesFromReorder({
        'store': {'slug': 'twist', 'name': {'ar': 'تويست'}},
        'lines': [
          {'productId': 7, 'variantId': 3, 'name': {'ar': 'تيشيرت'}, 'color': '#1B1B1B', 'size': 'M', 'qty': 1},
        ],
      }));
    expect(cart.lines.length, 1);
    expect(cart.count, 3);
    expect(cart.groups.single.name, 'تويست');
    expect(cartLinesFromReorder(const {}), isEmpty);
  });

  test('restores a basket saved by the older one-store version', () async {
    final saved = jsonEncode({
      'storeSlug': 'twist',
      'storeName': 'Twist',
      'lines': [
        {'productId': 7, 'name': 'تيشيرت', 'variantId': 3, 'color': 'أسود', 'size': 'M', 'qty': 2},
        {'productId': 9, 'name': 'جاكيت', 'qty': 1},
      ],
    });
    final cart = CartState(storage: _MemoryStorage(saved));
    await cart.restore();
    expect(cart.count, 3);
    expect(cart.storeCount, 1);
    expect(cart.groups.single.slug, 'twist');
    expect(cart.groups.single.name, 'Twist');
    expect(cart.lines.first.key, 'twist:7:3:أسود:M');
    expect(cart.toQuoteItems('twist').first['qty'], 2);
  });

  test('restores a basket with lines from several stores, grouped by store', () async {
    final saved = jsonEncode({
      'version': 2,
      'lines': [
        {'storeSlug': 'a', 'storeName': 'A', 'productId': 1, 'name': 'x', 'qty': 1},
        {'storeSlug': 'b', 'storeName': 'B', 'productId': 2, 'name': 'y', 'qty': 2},
        {'storeSlug': 'a', 'storeName': 'A', 'productId': 3, 'name': 'z', 'qty': 1},
      ],
    });
    final cart = CartState(storage: _MemoryStorage(saved));
    await cart.restore();
    expect(cart.storeCount, 2);
    expect(cart.groups.map((g) => g.slug).toList(), ['a', 'b']);
    expect(cart.linesOf('a').length, 2);
    expect(cart.count, 4);
  });

  test('a broken saved basket is dropped, not a crash', () async {
    final cart = CartState(storage: _MemoryStorage('{not json'));
    await cart.restore();
    expect(cart.isEmpty, true);
  });

  test('a saved basket with no valid lines stays empty', () async {
    final cart = CartState(storage: _MemoryStorage(jsonEncode({'storeSlug': 'twist', 'lines': [{'bad': true}]})));
    await cart.restore();
    expect(cart.isEmpty, true);
  });

  test('saved quantities are clamped to the cart limit', () {
    final line = CartLine.fromJson({'storeSlug': 'a', 'productId': 1, 'name': 'x', 'qty': 999});
    expect(line!.qty, CartState.maxQty);
  });
}
