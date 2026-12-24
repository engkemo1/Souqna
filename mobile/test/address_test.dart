import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/address.dart';
import 'package:souqna_mobile/widgets/area_suggestions.dart';

void main() {
  test('an address survives the trip to the server and back', () {
    final a = BuyerAddress.fromJson({
      'id': 4,
      'label': 'البيت',
      'name': '',
      'phone': '',
      'governorate': 'Gharbia',
      'city': 'طنطا',
      'address': 'شارع البحر',
      'isDefault': false,
    });
    expect(a.id, 4);
    expect(a.title, 'البيت');
    expect(a.toJson()['governorate'], 'Gharbia');
    expect(a.toJson()['isDefault'], false);
    expect(a.toJson(isDefault: true)['isDefault'], true);
    expect(const BuyerAddress(city: 'بنها', address: 'شارع').title, 'بنها');
  });

  test('priced areas are matched in any spelling', () {
    const areas = [
      {'governorate': '*', 'city': 'قويسنا', 'fee': 80},
    ];
    expect(isPricedArea(areas, ' قويسنا '), isTrue);
    expect(isPricedArea(areas, 'طنطا'), isFalse);
    expect(isPricedArea(areas, ''), isFalse);
  });
}
