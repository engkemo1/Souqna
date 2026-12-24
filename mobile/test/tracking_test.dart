import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/tracking.dart';

Map<String, dynamic> _payload({String status = 'confirmed', String deliveryBy = 'home'}) => {
      'number': 'TW-1001',
      'token': 'abcdefghijk',
      'status': status,
      'deliveryBy': deliveryBy,
      'createdAt': '2026-12-20 10:00:00',
      'firstName': 'Sara',
      'city': 'بنها',
      'phone': '010•••••123',
      'subtotal': 500,
      'discount': 50,
      'shipping': 0,
      'total': 450,
      'expectedDelivery': '2026-12-21',
      'deliveryDelayed': false,
      'store': {
        'name': {'ar': 'تويست', 'en': 'Twist'},
        'address': {'ar': 'بنها', 'en': 'Banha'},
        'phone': '01000000000',
      },
      'items': [
        {'name': {'ar': 'تيشيرت', 'en': 'Tee'}, 'price': 250, 'qty': 2, 'color': 'أسود', 'size': 'M', 'isGift': false},
      ],
      'events': [
        {'status': 'pending', 'created_at': '2026-12-20 10:00:00'},
        {'status': 'confirmed', 'created_at': '2026-12-20 11:00:00'},
      ],
    };

void main() {
  test('an item can be reviewed only when its product is known', () {
    final known = TrackedItem.fromJson({'name': {'ar': 'تيشيرت'}, 'qty': 1, 'price': 250, 'productId': 77, 'reviewed': true});
    expect(known.productId, 77);
    expect(known.reviewed, true);
    final removed = TrackedItem.fromJson({'name': {'ar': 'تيشيرت'}, 'qty': 1, 'price': 250, 'productId': null});
    expect(removed.productId, isNull);
    expect(removed.reviewed, false);
  });

  test('parses the public track payload', () {
    final o = TrackedOrder.fromJson(_payload());
    expect(o.number, 'TW-1001');
    expect(o.stepIndex, 1);
    expect(o.isPickup, false);
    expect(o.items.single.name, 'تيشيرت');
    expect(o.items.single.qty, 2);
    expect(o.events.length, 2);
    expect(o.storeName, 'تويست');
    expect(o.storePhone, '01000000000');
    expect(o.expectedDelivery, '2026-12-21');
    expect(o.createdAt, isNotNull);
  });

  test('server UTC timestamps are read as the same instant', () {
    final o = TrackedOrder.fromJson(_payload());
    expect(o.createdAt!.toUtc(), DateTime.utc(2026, 12, 20, 10));
  });

  test('pickup orders use the pickup steps', () {
    final o = TrackedOrder.fromJson(_payload(status: 'delivered', deliveryBy: 'pickup'));
    expect(o.steps, ['pending', 'confirmed', 'delivered']);
    expect(o.stepIndex, 2);
  });

  test('cancelled orders are not on the timeline', () {
    final o = TrackedOrder.fromJson(_payload(status: 'cancelled'));
    expect(o.isCancelled, true);
    expect(o.stepIndex, -1);
  });

  test('a missing store or items list does not crash', () {
    final o = TrackedOrder.fromJson({'number': 'TW-2', 'status': 'pending'});
    expect(o.items, isEmpty);
    expect(o.events, isEmpty);
    expect(o.storeName, '');
    expect(o.total, 0);
  });
}
