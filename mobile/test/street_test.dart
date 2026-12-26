import 'dart:ui' show Color;

import 'package:flutter_test/flutter_test.dart';
import 'package:souqna_mobile/models/bilingual.dart';
import 'package:souqna_mobile/models/market.dart';
import 'package:souqna_mobile/models/street.dart';

Department _d(String slug, int n) => Department(slug: slug, name: const Bilingual(ar: 'x'), products: n);

void main() {
  test('a department with fewer products than the admin asks for is not on the street', () {
    const info = StreetInfo(names: {'bags': 'شنط ومحافظ'}, minProducts: 6, kids: 494);
    final shops = info.shops([_d('women', 771), _d('men', 140), _d('kids', 445), _d('women_bags', 185), _d('women_hijab', 5)]);
    expect(shops.map((s) => s.dept.key), ['women', 'men', 'kids', 'shoes', 'bags']);
    expect(shops[2].count, 494); // the kids page's own total
    expect(shops[3].count, isNull); // shoes: always there, without a number
    expect(shops[4].label, 'شنط ومحافظ'); // the admin's name
  });

  test('before the home page arrives every shop is there, without numbers', () {
    final shops = const StreetInfo().shops(const []);
    expect(shops.length, streetDepts.length);
    expect(shops.every((s) => s.count == null), isTrue);
  });

  test('a sale campaign: own colours, own text, a percent per department', () {
    final c = StreetCampaign.tryFromJson({'theme': 'twice', 'color2': '#00FF00', 'percent': 10, 'mode': 'stack', 'name': 'رمضان', 'depts': {'women': 20}})!;
    expect(c.c2, const Color(0xFF00FF00));
    expect(c.title, 'رمضان');
    expect(c.sub, 'خصم المحل + 10% إضافية من تويست');
    expect(c.percentFor('women'), 20);
    expect(c.percentFor('men'), 10);
  });

  test('a free-delivery campaign', () {
    expect(StreetCampaign.tryFromJson({'min': 500}, shipping: true)!.sub, 'شحن مجاني من 500 جنيه');
    expect(StreetCampaign.tryFromJson(null), isNull);
  });
}
