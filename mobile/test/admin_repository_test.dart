import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/data/admin_repository.dart';

void main() {
  test('server UTC time gets a zone so it shows in local time', () {
    expect(serverTimeIso('2026-12-20 12:30:00'), '2026-12-20T12:30:00Z');
    expect(serverTimeIso('2026-12-20T12:30:00Z'), '2026-12-20T12:30:00Z');
    expect(serverTimeIso('2026-12-20T12:30:00+02:00'), '2026-12-20T12:30:00+02:00');
    expect(serverTimeIso(null), isNull);
    expect(serverTimeIso(''), isNull);
  });

  test('order parses with missing and string-typed fields', () {
    final o = AdminOrder.fromJson({
      'id': 7,
      'number': 'TW-1',
      'status': 'pending',
      'total': '250.5',
      'customer_name': 'Ali',
      'store_name': 'Shop',
      'city': 'Banha',
      'governorate': 'Qalyubia',
      'delivery_by': 'platform',
    });
    expect(o.id, 7);
    expect(o.total, 250.5);
    expect(o.address, 'Banha، Qalyubia');
    expect(o.platformDelivery, isTrue);
    expect(o.statusLabel, 'جديد');
    expect(o.createdAt, isNull);
  });

  test('overview parses totals, recent orders and top stores', () {
    final o = AdminOverview.fromJson({
      'totals': {'ordersToday': 3, 'revenueToday': 1200.0, 'pending': '2'},
      'recent': [
        {'id': 1, 'number': 'A', 'status': 'shipped', 'total': 10},
        'not a map',
      ],
      'topStores': [
        {'name_ar': 'Shop', 'orders': 4, 'revenue': 900},
      ],
    });
    expect(o.total('ordersToday'), 3);
    expect(o.total('pending'), 2);
    expect(o.total('missing'), 0);
    expect(o.recent, hasLength(1));
    expect(o.topStores.single.name, 'Shop');
  });

  test('overview tolerates an empty or wrong-shaped answer', () {
    final o = AdminOverview.fromJson({});
    expect(o.recent, isEmpty);
    expect(o.total('pending'), 0);
  });
}
