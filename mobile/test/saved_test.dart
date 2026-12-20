import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/state/saved.dart';

class _MemoryKv implements KeyValueStorage {
  final Map<String, String> data = {};

  @override
  Future<String?> read(String key) async => data[key];

  @override
  Future<void> write(String key, String value) async {
    data[key] = value;
  }
}

void main() {
  test('remembers orders newest first and does not duplicate a token', () async {
    final state = SavedState(storage: _MemoryKv());
    await state.remember(token: 'tokenAAAAAA', number: 'TW-1', storeName: 'A');
    await state.remember(token: 'tokenBBBBBB', number: 'TW-2', storeName: 'B');
    await state.remember(token: 'tokenAAAAAA', number: 'TW-1', storeName: 'A');
    expect(state.tokens, ['tokenAAAAAA', 'tokenBBBBBB']);
  });

  test('keeps only the newest orders', () async {
    final state = SavedState(storage: _MemoryKv());
    for (var i = 0; i < SavedState.maxOrders + 5; i++) {
      await state.remember(token: 'token$i-XXXX', number: 'TW-$i', storeName: 'S');
    }
    expect(state.orders.length, SavedState.maxOrders);
    expect(state.orders.first.number, 'TW-${SavedState.maxOrders + 4}');
  });

  test('orders survive a restart', () async {
    final kv = _MemoryKv();
    final first = SavedState(storage: kv);
    await first.remember(token: 'tokenCCCCCC', number: 'TW-9', storeName: 'Twist');

    final second = SavedState(storage: kv);
    await second.restore();
    expect(second.orders.single.number, 'TW-9');
    expect(second.orders.single.storeName, 'Twist');
  });

  test('forgetTokens removes only those tokens', () async {
    final state = SavedState(storage: _MemoryKv());
    await state.remember(token: 'tokenDDDDDD', number: 'TW-3', storeName: 'S');
    await state.remember(token: 'tokenEEEEEE', number: 'TW-4', storeName: 'S');
    await state.forgetTokens(['tokenDDDDDD']);
    expect(state.tokens, ['tokenEEEEEE']);
  });

  test('customer details are saved and restored', () async {
    final kv = _MemoryKv();
    await SavedState(storage: kv).saveCustomer(const CustomerDetails(
      name: 'Sara',
      phone: '01012345678',
      governorate: 'القليوبية',
      city: 'بنها',
      address: 'شارع الجمهورية',
    ));
    final again = SavedState(storage: kv);
    await again.restore();
    expect(again.customer!.name, 'Sara');
    expect(again.customer!.address, 'شارع الجمهورية');
  });

  test('broken saved values are ignored, not a crash', () async {
    final kv = _MemoryKv()
      ..data['my_orders_v1'] = '{broken'
      ..data['customer_v1'] = jsonEncode('not a map');
    final state = SavedState(storage: kv);
    await state.restore();
    expect(state.orders, isEmpty);
    expect(state.customer, isNull);
  });

  test('bad order entries are skipped, good ones kept', () async {
    final kv = _MemoryKv()
      ..data['my_orders_v1'] = jsonEncode([
        {'token': 'tokenFFFFFF', 'number': 'TW-5', 'storeName': 'S'},
        {'number': 'no token'},
        'junk',
      ]);
    final state = SavedState(storage: kv);
    await state.restore();
    expect(state.tokens, ['tokenFFFFFF']);
  });
}
