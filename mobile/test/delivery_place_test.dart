import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/screens/admin/admin_delivery_rates_screen.dart';
import 'package:souqna_mobile/util/egypt_areas.dart';
import 'package:souqna_mobile/widgets/area_suggestions.dart';
import 'package:souqna_mobile/widgets/ship_to_card.dart';

void main() {
  final areas = <Map<String, dynamic>>[
    {'governorate': 'Qalyubia', 'city': 'كورنيش النيل', 'fee': 30, 'banha': true},
    {'governorate': '*', 'city': 'المحطة', 'fee': 30, 'banha': true},
    {'governorate': '*', 'city': 'شبلنجة', 'fee': 75, 'banha': false},
  ];

  test('a street name that every city has never moves a Cairo shopper to Qalyubia', () {
    for (final name in ['كورنيش النيل', 'المحطة']) {
      expect(GovFollower().follow(name, 'Cairo', banhaZone: isBanhaVillage(areas, name)), 'Cairo', reason: name);
    }
    expect(GovFollower().follow('شبلنجة', 'Cairo', banhaZone: isBanhaVillage(areas, 'شبلنجة')), 'Qalyubia');
  });

  test('Banha neighbourhoods are offered in Qalyubia only', () {
    expect([for (final a in areas) areaCovers(a, 'Qalyubia')], [true, true, true]);
    expect([for (final a in areas) areaCovers(a, 'Monufia')], [false, false, true]);
    expect([for (final a in areas) areaCovers(a, 'Cairo')], [false, false, false]);
  });

  test('«شبرا الخيمة المنشية» typed letter by letter stays in Qalyubia', () {
    const name = 'شبرا الخيمة المنشية';
    final follower = GovFollower();
    var gov = 'Qalyubia';
    for (var i = 1; i <= name.length; i++) {
      gov = follower.follow(name.substring(0, i), gov);
    }
    expect(gov, 'Qalyubia');
  });

  test('the checkout opens on the place chosen in the basket when it is not the last order\'s', () {
    expect(placeDiffers((gov: 'Qalyubia', city: 'شبرا الخيمة'), 'Qalyubia', 'بنها'), isTrue);
    expect(placeDiffers((gov: 'Cairo', city: ''), 'Qalyubia', 'بنها'), isTrue);
    expect(placeDiffers((gov: 'Qalyubia', city: 'بنها'), 'Qalyubia', 'بنها '), isFalse);
    expect(placeDiffers((gov: 'Qalyubia', city: ''), 'Qalyubia', 'بنها'), isFalse);
  });

  test('only a row without a name is the default price', () {
    expect(isDefaultRate({'governorate': '*', 'city': 'شبلنجة'}), isFalse);
    expect(isDefaultRate({'governorate': '*', 'city': '*'}), isTrue);
    expect(isDefaultRate({'governorate': 'Qalyubia', 'city': ''}), isFalse);
  });
}
