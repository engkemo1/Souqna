import 'package:flutter/widgets.dart' show IconData;
import 'package:flutter/material.dart' show Icons;

import 'bilingual.dart';
import 'media.dart';
import 'product.dart';
import 'store.dart';

/// A department (women, men, kids, shoes...) from the marketplace.
class Department {
  const Department({required this.slug, required this.name, this.image, this.parent, this.products = 0});

  final String slug;
  final Bilingual name;
  final MediaImage? image;
  final String? parent;
  final int products;

  static Department? tryFromJson(Map<String, dynamic> j) {
    final slug = j['slug'];
    if (slug is! String || slug.isEmpty) return null;
    final count = j['products'];
    return Department(
      slug: slug,
      name: Bilingual.fromJson(j['name']),
      image: MediaImage.fromJson(j['image']),
      parent: j['parent'] is String && (j['parent'] as String).isNotEmpty ? j['parent'] as String : null,
      products: count is num ? count.toInt() : 0,
    );
  }

  /// The brand banner bundled with the app for the main departments, if there is one.
  String? get bannerAsset => departmentBanner(slug);
}

/// Bundled banner for a department slug (matches the website's department pictures).
String? departmentBanner(String slug) {
  final s = slug.toLowerCase();
  if (s.startsWith('women')) return s.contains('hijab') ? 'assets/brand/dept-hijab.webp' : (s.contains('bag') ? 'assets/brand/dept-bags.webp' : 'assets/brand/dept-women.webp');
  if (s.startsWith('men')) return s.contains('bag') ? 'assets/brand/dept-bags.webp' : 'assets/brand/dept-men.webp';
  if (s.startsWith('kids')) return s.contains('shoe') ? 'assets/brand/dept-shoes.webp' : 'assets/brand/dept-kids.webp';
  if (s.contains('shoe') || s.contains('slipper')) return 'assets/brand/dept-shoes.webp';
  if (s.contains('bag')) return 'assets/brand/dept-bags.webp';
  if (s.contains('hijab') || s.contains('abaya')) return 'assets/brand/dept-hijab.webp';
  if (s.contains('beauty') || s.contains('cosmetic') || s.contains('perfume')) return 'assets/brand/dept-beauty.webp';
  if (s.contains('access')) return 'assets/brand/dept-accessories.webp';
  if (s.contains('toy')) return 'assets/brand/dept-toys.webp';
  return null;
}

/// An icon for the round department buttons.
IconData departmentIcon(String slug) {
  final s = slug.toLowerCase();
  if (s.startsWith('women') && !s.contains('hijab') && !s.contains('abaya') && !s.contains('bag')) return Icons.woman;
  if (s.startsWith('men')) return Icons.man;
  if (s.startsWith('kids') || s.contains('baby') || s.contains('toy')) return Icons.child_care;
  if (s.contains('shoe') || s.contains('slipper')) return Icons.directions_walk;
  if (s.contains('bag')) return Icons.shopping_bag_outlined;
  if (s.contains('hijab') || s.contains('abaya')) return Icons.checkroom;
  if (s.contains('beauty') || s.contains('cosmetic') || s.contains('perfume')) return Icons.face_retouching_natural;
  if (s.contains('access') || s.contains('watch') || s.contains('jewel')) return Icons.watch_outlined;
  if (s.contains('sport')) return Icons.fitness_center;
  if (s.contains('home')) return Icons.home_outlined;
  return Icons.category_outlined;
}

/// One shelf on the home page (a title and its products).
class Shelf {
  const Shelf({required this.title, required this.items, this.href = ''});

  final String title;
  final List<ProductCard> items;

  /// Website-style link such as `/search?department=men`; see [SearchTarget.fromHref].
  final String href;
}

/// Where a "see all" link leads inside the app.
class SearchTarget {
  const SearchTarget({this.department, this.query, this.sale = false, this.sort});

  final String? department;
  final String? query;
  final bool sale;
  final String? sort;

  factory SearchTarget.fromHref(String href) {
    final uri = Uri.tryParse(href);
    final p = uri?.queryParameters ?? const <String, String>{};
    return SearchTarget(
      department: p['department'],
      query: p['q'],
      sale: p['sale'] == '1',
      sort: p['sort'],
    );
  }
}

/// Everything the home page needs, from `GET /marketplace`.
class MarketHome {
  const MarketHome({
    required this.stores,
    required this.departments,
    required this.shelves,
    required this.productCount,
    this.more = const [],
    this.photoSearch = true,
  });

  final List<Store> stores;
  final List<Department> departments;
  final List<Shelf> shelves;

  /// The other departments: shown as small tiles, not as shelves. The website shows the same five shelves.
  final List<Shelf> more;
  static const _deptShelves = 5;

  final int productCount;

  /// Twila (the stylist behind the photo search banner) is on, same switch as the website.
  final bool photoSearch;

  List<Department> get topDepartments =>
      departments.where((d) => d.parent == null && d.products > 0).toList();

  /// [slug] is [top] or a section somewhere inside it.
  bool _isUnder(String? slug, String top) {
    for (var step = 0; slug != null && step < 8; step++) {
      if (slug == top) return true;
      final here = slug;
      final at = departments.indexWhere((d) => d.slug == here);
      slug = at < 0 ? null : departments[at].parent;
    }
    return false;
  }

  /// A picture for a department that has none of its own: the first product of its shelf, or of a shelf inside it (women's bags for bags).
  String? coverOf(Department d) {
    if (d.image != null) return null;
    for (final s in [...shelves, ...more]) {
      if (s.items.isNotEmpty && _isUnder(SearchTarget.fromHref(s.href).department, d.slug)) return s.items.first.image?.url(preferred: 'thumb');
    }
    return null;
  }

  static List<Map<String, dynamic>> _list(Object? v) =>
      v is List ? v.whereType<Map<String, dynamic>>().toList() : <Map<String, dynamic>>[];

  static List<ProductCard> _cards(Object? v) =>
      _list(v).map(ProductCard.tryFromJson).whereType<ProductCard>().toList();

  factory MarketHome.fromJson(Map<String, dynamic> j) {
    final shelves = <Shelf>[];
    final more = <Shelf>[];
    for (final r in _list(j['deptRails'])) {
      final items = _cards(r['items']);
      if (items.isEmpty) continue;
      final name = Bilingual.fromJson(r['name']).pick();
      final best = r['bestSellers'] == true;
      if (shelves.length >= _deptShelves) {
        more.add(Shelf(title: name, items: items, href: (r['href'] ?? '').toString()));
        continue;
      }
      shelves.add(Shelf(
        title: best ? 'الأكثر طلباً في $name' : name,
        items: items,
        href: (r['href'] ?? '').toString(),
      ));
    }
    final deals = _cards(j['deals']);
    final trending = _cards(j['trending']);
    final newest = _cards(j['newest']);
    // Offers first (they are for everyone), then the departments, best sellers and new arrivals. Same order as the website.
    final all = <Shelf>[
      if (deals.isNotEmpty) Shelf(title: 'عروض وتخفيضات', items: deals, href: '/search?sale=1'),
      ...shelves,
      if (trending.length >= 4) Shelf(title: 'الأكثر مبيعاً', items: trending, href: '/search?sort=best'),
      if (newest.isNotEmpty) Shelf(title: 'وصل حديثاً', items: newest, href: '/search?sort=newest'),
    ];
    final stats = j['stats'];
    final products = stats is Map && stats['products'] is num ? (stats['products'] as num).toInt() : 0;
    return MarketHome(
      stores: _list(j['stores']).map(Store.tryFromJson).whereType<Store>().toList(),
      departments: _list(j['departments']).map(Department.tryFromJson).whereType<Department>().toList(),
      shelves: all,
      more: more,
      productCount: products,
      photoSearch: !(j['features'] is Map && (j['features'] as Map)['stylist'] == false),
    );
  }
}
