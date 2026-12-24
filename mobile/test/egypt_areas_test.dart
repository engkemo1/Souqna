import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/util/egypt_areas.dart';

void main() {
  test('a longer name that starts with a known place does not leave its governorate behind', () {
    // «شرق» alone is a district of Alexandria, «السلام» is in Cairo
    for (final name in ['شرق بنها', 'وسط بنها', 'السلام شارع 5', 'الزهور خلف المستشفى']) {
      final follower = GovFollower();
      var gov = 'Qalyubia';
      for (var i = 1; i <= name.length; i++) {
        gov = follower.follow(name.substring(0, i), gov);
      }
      expect(gov, 'Qalyubia', reason: name);
    }
    final follower = GovFollower();
    expect(follower.follow('طنطا', 'Cairo'), 'Gharbia');
    expect(follower.follow('', 'Gharbia'), 'Cairo'); // erased: back to the shopper's own choice
  });

  test('all 27 governorates have places', () {
    expect(kGovernorates.length, 27);
    for (final g in kGovernorates) {
      expect(kEgyptAreas[g.$1], isNotEmpty, reason: g.$1);
    }
  });

  test('the governorate follows the area', () {
    expect(govForArea('طنطا', 'Cairo'), 'Gharbia');
    expect(govForArea('اسوان', 'Cairo'), 'Aswan'); // other spelling
    expect(govForArea('العجوزة', 'Cairo'), 'Giza');
    expect(govForArea('قويسنا', 'Qalyubia', banhaZone: true), 'Monufia');
  });

  test('an unknown area keeps the governorate, a Banha price-list area goes to Qalyubia', () {
    expect(govForArea('قرية مش موجودة', 'Aswan'), 'Aswan');
    expect(govForArea('قرية مش موجودة', 'Cairo', banhaZone: true), 'Qalyubia');
    expect(govCodesOfArea('قرية مش موجودة'), isNull);
  });

  test('saved governorates are read as a code or an Arabic name', () {
    expect(govCodeOf('Cairo'), 'Cairo');
    expect(govCodeOf('القاهره'), 'Cairo');
    expect(govCodeOf('كلام'), isNull);
    expect(govName('Cairo'), 'القاهرة');
  });

  test('suggestions and the known-place check', () {
    expect(placesLike('طنط').any((p) => p.name == 'طنطا' && p.gov == 'Gharbia'), isTrue);
    expect(placesLike('ط'), isEmpty);
    expect(looksLikeKnownPlace('مدينة نصر'), isTrue);
    expect(looksLikeKnownPlace('اسطنها'), isFalse);
  });
}
