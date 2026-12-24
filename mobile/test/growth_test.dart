import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/growth.dart';

void main() {
  test('the invite tool is off unless the server says on', () {
    expect(ReferralConfig.fromJson(null).on, isFalse);
    expect(ReferralConfig.fromJson({'on': false, 'inviteeValue': 50}).inviteeValue, 0);
    final c = ReferralConfig.fromJson({'on': true, 'inviteeValue': 50, 'inviteeMin': 300, 'inviterValue': 30});
    expect(c.on, isTrue);
    expect(c.inviterValue, 30);
  });

  test('a credit without a code is dropped', () {
    expect(Credit.tryFromJson({'kind': 'cashback'}), isNull);
    final c = Credit.tryFromJson({'kind': 'cashback', 'code': 'CB1', 'type': 'fixed', 'value': 20, 'min_subtotal': 300, 'ends_at': null})!;
    expect(c.kindLabel, 'رصيد تويست');
    expect(c.endsAt, '');
  });

  test('a look keeps the picked piece of each part and adds up its price', () {
    Map<String, dynamic> piece(int id, num price) => {'id': id, 'slug': 'p$id', 'name': {'ar': 'قطعة $id'}, 'price': price};
    final look = DayLook.tryFromJson({
      'occasion': 'خروجة',
      'looks': [
        {'label': 'بنطلون', 'pick': 1, 'items': [piece(1, 100), piece(2, 250)]},
        {'label': 'قميص', 'items': [piece(3, 200)]},
        {'label': 'فاضي', 'items': <Object>[]},
      ],
    })!;
    expect(look.title, 'خروجة');
    expect(look.pieces.map((p) => p.product.id), [2, 3]);
    expect(look.total, 450);
    expect(DayLook.tryFromJson({'title': 'من غير قطع', 'looks': <Object>[]}), isNull);
  });
}
