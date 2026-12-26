import 'dart:ui' show Color;

import 'bilingual.dart';
import 'market.dart';

/// One kind of shop on «شارع تويست». The list and its order are the website's (web/src/components/market/StreetScene.jsx).
class StreetDept {
  const StreetDept(this.key, this.name, this.art, {this.sale = false, this.counts, this.search});

  /// The website's name for the shop: also the department the shop front opens.
  final String key;

  /// Used until the admin's own name for the department arrives.
  final String name;

  /// Which window to draw (`g_…` and `r_…` in the pictures file).
  final String art;

  /// The round «%» badge in the window.
  final bool sale;

  /// The departments whose products are counted for this shop (itself when null).
  final List<String>? counts;

  /// Opens a search instead of a department (shoes are spread over several departments).
  final String? search;

  String get opens => key == 'underwear' ? 'women_lingerie' : key;
}

const streetDepts = <StreetDept>[
  StreetDept('women', 'حريمي', 'dress', sale: true),
  StreetDept('men', 'رجالي', 'suit'),
  StreetDept('kids', 'أطفال', 'kids'),
  StreetDept('shoes', 'أحذية', 'shoes', sale: true, search: 'أحذية'),
  StreetDept('bags', 'شنط', 'bag', counts: ['women_bags', 'men_bags']),
  StreetDept('hijab', 'طرح وحجاب', 'hijab', counts: ['women_hijab']),
  StreetDept('abaya', 'عبايات', 'abaya', sale: true, counts: ['women_abaya']),
  StreetDept('jalabiya', 'جلاليب', 'jalabiya', counts: ['men_jalabiya']),
  StreetDept('denim', 'جينز', 'denim', counts: ['women_pants', 'men_pants']),
  StreetDept('sports', 'رياضي', 'sport', sale: true, counts: ['women_sports', 'men_sports']),
  StreetDept('accessories', 'إكسسوارات', 'acc'),
  StreetDept('underwear', 'ملابس داخلية', 'under', counts: ['women_lingerie', 'men_underwear']),
  StreetDept('wedding_dress', 'فساتين أفراح', 'bride', sale: true, counts: ['women_wedding_dresses']),
  StreetDept('wedding_suit', 'بدل أفراح', 'groom', counts: ['men_wedding_suits']),
];

/// A shop standing on the street now.
class StreetShop {
  const StreetShop({required this.dept, required this.label, this.count});

  final StreetDept dept;
  final String label;

  /// Products inside, or null when it is not known (shoes).
  final int? count;
}

/// A running sale or free-delivery campaign (admin → حملات التخفيضات), as the street shows it.
class StreetCampaign {
  const StreetCampaign({required this.c1, required this.c2, required this.title, required this.sub, this.percent = 0, this.depts = const {}});

  final Color c1;
  final Color c2;
  final String title;
  final String sub;
  final int percent;

  /// Departments with a percent of their own.
  final Map<String, int> depts;

  int percentFor(String dept) => depts[dept] ?? percent;

  /// The two colours of each theme, as on the website (web/src/lib/campaignTheme.js).
  static const _themes = <String, (int, int)>{
    'twice': (0xFF03244D, 0xFFFF8A3D),
    'blackfriday': (0xFF111111, 0xFFF5B301),
    'newyear': (0xFF0B1B3F, 0xFFF4C95D),
    'ramadan': (0xFF2A1458, 0xFFE9B949),
    'eid': (0xFF0B6B4F, 0xFFF2D37A),
    'valentine': (0xFF9B1C3F, 0xFFFF8FAB),
    'summer': (0xFF0E7490, 0xFFFDBA74),
    'sale': (0xFFB91C1C, 0xFFFDE68A),
  };

  static Color _color(Object? v, int fallback) {
    if (v is String && RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(v)) return Color(0xFF000000 | int.parse(v.substring(1), radix: 16));
    return Color(fallback);
  }

  static int _int(Object? v) => v is num ? v.round() : 0;
  static String _text(Object? v) => v is String ? v.trim() : '';

  static StreetCampaign? tryFromJson(Object? json, {bool shipping = false}) {
    if (json is! Map) return null;
    final theme = _themes[json['theme']] ?? _themes['blackfriday']!;
    final headline = _text(json['headline']);
    final c1 = _color(json['color1'], theme.$1);
    final c2 = _color(json['color2'], theme.$2);
    if (shipping) {
      final min = _int(json['min']);
      return StreetCampaign(
        c1: c1,
        c2: c2,
        title: headline.isNotEmpty ? headline : 'الشحن علينا',
        sub: min > 0 ? 'شحن مجاني من $min جنيه' : 'شحن مجاني على كل الطلبات',
      );
    }
    final percent = _int(json['percent']);
    final name = _text(json['name']);
    final sub = _text(json['sub']);
    final stack = json['mode'] == 'stack';
    final depts = json['depts'];
    return StreetCampaign(
      c1: c1,
      c2: c2,
      percent: percent,
      depts: {
        if (depts is Map)
          for (final e in depts.entries)
            if (e.value is num) '${e.key}': (e.value as num).round(),
      },
      title: headline.isNotEmpty ? headline : (name.isNotEmpty ? name : 'تخفيضات'),
      sub: sub.isNotEmpty
          ? sub
          : stack
              ? (percent > 0 ? 'خصم المحل + $percent% إضافية من تويست' : 'خصم المحل + خصم إضافي من تويست')
              : (percent > 0 ? 'خصم $percent% على كل المنتجات' : 'خصومات على كل المنتجات'),
    );
  }
}

/// What the admin controls on the street: department names, the fewest products a department needs to be shown, and campaigns.
class StreetInfo {
  const StreetInfo({this.names = const {}, this.minProducts = 6, this.kids, this.sale, this.shipping});

  final Map<String, String> names;
  final int minProducts;

  /// The kids page also gathers kids' sizes from other departments, so its real total is asked for.
  final int? kids;
  final StreetCampaign? sale;
  final StreetCampaign? shipping;

  static Map<String, String> namesFrom(Object? departments) => {
        if (departments is List)
          for (final d in departments)
            if (d is Map && d['slug'] is String && Bilingual.fromJson(d['name']).pick().isNotEmpty) d['slug'] as String: Bilingual.fromJson(d['name']).pick(),
      };

  static int minFrom(Object? v) => v is num && v > 0 ? v.toInt() : 6;

  /// The shops to draw, first one on the right. A department with fewer products than the admin's limit leaves the street
  /// and comes back by itself when it has enough.
  List<StreetShop> shops(List<Department> departments) {
    final products = {for (final d in departments) d.slug: d.products};
    final out = <StreetShop>[];
    for (final d in streetDepts) {
      int? count;
      if (d.search == null && departments.isNotEmpty) {
        count = d.key == 'kids' && kids != null ? kids : (d.counts ?? [d.key]).fold<int>(0, (n, s) => n + (products[s] ?? 0));
      }
      if (count != null && count < minProducts) continue;
      out.add(StreetShop(dept: d, count: count, label: d.key == 'shoes' ? d.name : (names[d.key] ?? d.name)));
    }
    return out;
  }
}
