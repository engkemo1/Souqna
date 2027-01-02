import 'bilingual.dart';
import 'product.dart';

List<Map<String, dynamic>> _list(Object? v) => v is List ? v.whereType<Map<String, dynamic>>().toList() : const [];

Map<String, dynamic> _map(Object? v) => v is Map<String, dynamic> ? v : const {};

int _int(Object? v) => v is num ? v.toInt() : 0;

/// One value the shopper can tick (a material, «سادة»…), with how many products have it.
class FilterOption {
  const FilterOption({required this.key, required this.label, this.count = 0});

  final String key;
  final String label;
  final int count;
}

/// An extra filter of the section (fit, pattern, heel…); the admin decides which sections have which.
class AttrFacet {
  const AttrFacet({required this.key, required this.name, required this.options});

  final String key;
  final String name;
  final List<FilterOption> options;
}

/// What the current results can still be narrowed by.
class SearchFacets {
  const SearchFacets({
    this.sizes = const [],
    this.colors = const [],
    this.departments = const {},
    this.materials = const [],
    this.audiences = const [],
    this.attrs = const [],
  });

  /// `group` is letters / num / shoes / age.
  final List<({String size, String group})> sizes;
  final List<ProductColor> colors;

  /// Section slug → number of matching products (parents include their sub-sections).
  final Map<String, int> departments;
  final List<FilterOption> materials;
  final List<FilterOption> audiences;
  final List<AttrFacet> attrs;

  static const _audienceNames = {'men': 'رجالي', 'women': 'حريمي', 'boys': 'ولادي', 'girls': 'بناتي', 'kids': 'أطفال', 'unisex': 'للجنسين'};

  factory SearchFacets.fromJson(Object? raw) {
    final j = _map(raw);
    return SearchFacets(
      sizes: [
        for (final s in _list(j['sizes']))
          if ('${s['size'] ?? ''}'.isNotEmpty) (size: '${s['size']}', group: '${s['grp'] ?? 'letters'}'),
      ],
      colors: _list(j['colors']).map(ProductColor.fromJson).where((c) => c.hex.isNotEmpty).toList(),
      departments: {for (final d in _list(j['departments'])) '${d['slug']}': _int(d['n'])},
      materials: [
        for (final m in _list(j['materials'])) FilterOption(key: '${m['key']}', label: Bilingual.fromJson(m['name']).pick(), count: _int(m['n'])),
      ],
      audiences: [
        for (final a in _list(j['audiences']))
          if (_audienceNames.containsKey(a['key'])) FilterOption(key: '${a['key']}', label: _audienceNames[a['key']]!, count: _int(a['n'])),
      ],
      attrs: [
        for (final a in _list(j['attrs']))
          AttrFacet(
            key: '${a['key']}',
            name: Bilingual.fromJson(a['name']).pick(),
            options: [for (final o in _list(a['options'])) FilterOption(key: '${o['v']}', label: '${o['ar'] ?? o['v']}', count: _int(o['n']))],
          ),
      ],
    );
  }
}

/// One page of search results with everything around them.
class SearchPage {
  const SearchPage({
    required this.items,
    required this.total,
    required this.pages,
    this.facets = const SearchFacets(),
    this.didYouMean,
    this.note,
    this.store,
    this.moved,
  });

  /// The asked section is now a filter of another one («قمصان» → «بلوزات وتيشيرتات وقمصان» + النوع: قميص).
  final ({String department, Map<String, String> attrs, String audience})? moved;

  final List<ProductCard> items;
  final int total;
  final int pages;
  final SearchFacets facets;

  /// A close spelling that does find products.
  final String? didYouMean;

  /// How a typed size or price was understood («بنعرض: مقاس 42 · لحد 500 ج.م»), written by the server.
  final String? note;

  /// The shop whose name was typed.
  final ({String slug, String name})? store;

  factory SearchPage.fromJson(Map<String, dynamic> j) {
    final store = _map(j['matchedStore']);
    final fixed = j['didYouMean'];
    final moved = _map(j['moved']);
    return SearchPage(
      items: _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList(),
      total: _int(j['total']),
      pages: _int(j['pages']) < 1 ? 1 : _int(j['pages']),
      facets: SearchFacets.fromJson(j['facets']),
      didYouMean: fixed is String && fixed.isNotEmpty ? fixed : null,
      note: _map(j['searchNote'])['ar'] is String ? _map(j['searchNote'])['ar'] as String : null,
      store: store['slug'] is String ? (slug: store['slug'] as String, name: Bilingual.fromJson(store['name']).pick()) : null,
      moved: moved['department'] is String ? (department: moved['department'] as String, attrs: {for (final e in _map(moved['attrs']).entries) e.key: '${e.value}'}, audience: '${moved['audience'] ?? ''}') : null,
    );
  }
}

/// What to offer while the shopper is still typing.
class SearchSuggestions {
  const SearchSuggestions({this.products = const [], this.departments = const [], this.stores = const [], this.didYouMean});

  final List<String> products;
  final List<({String slug, String name})> departments;
  final List<({String slug, String name})> stores;
  final String? didYouMean;

  factory SearchSuggestions.fromJson(Map<String, dynamic> j) {
    List<({String slug, String name})> named(Object? v) => [for (final x in _list(v)) (slug: '${x['slug']}', name: Bilingual.fromJson(x['name']).pick())];
    final fixed = j['didYouMean'];
    return SearchSuggestions(
      products: [for (final p in _list(j['products'])) Bilingual.fromJson(p['name']).pick()].where((n) => n.isNotEmpty).toList(),
      departments: named(j['departments']),
      stores: named(j['stores']),
      didYouMean: fixed is String && fixed.isNotEmpty ? fixed : null,
    );
  }
}

/// The filters the shopper chose. Immutable: every change makes a new one.
class SearchFilters {
  const SearchFilters({
    this.min = '',
    this.max = '',
    this.discount = 0,
    this.inStock = false,
    this.isNew = false,
    this.rating4 = false,
    this.audience = '',
    this.sizes = const {},
    this.colors = const {},
    this.materials = const {},
    this.attrs = const {},
  });

  final String min;
  final String max;
  final int discount;
  final bool inStock;
  final bool isNew;
  final bool rating4;
  final String audience;
  final Set<String> sizes;

  /// `#RRGGBB`, upper case.
  final Set<String> colors;
  final Set<String> materials;

  /// Extra section filters: attribute key → chosen values.
  final Map<String, Set<String>> attrs;

  bool get hasPrice => min.isNotEmpty || max.isNotEmpty;

  int get count =>
      sizes.length +
      colors.length +
      materials.length +
      attrs.values.fold<int>(0, (n, v) => n + v.length) +
      [hasPrice, discount > 0, inStock, isNew, rating4, audience.isNotEmpty].where((on) => on).length;

  SearchFilters copyWith({
    String? min,
    String? max,
    int? discount,
    bool? inStock,
    bool? isNew,
    bool? rating4,
    String? audience,
    Set<String>? sizes,
    Set<String>? colors,
    Set<String>? materials,
    Map<String, Set<String>>? attrs,
  }) =>
      SearchFilters(
        min: min ?? this.min,
        max: max ?? this.max,
        discount: discount ?? this.discount,
        inStock: inStock ?? this.inStock,
        isNew: isNew ?? this.isNew,
        rating4: rating4 ?? this.rating4,
        audience: audience ?? this.audience,
        sizes: sizes ?? this.sizes,
        colors: colors ?? this.colors,
        materials: materials ?? this.materials,
        attrs: attrs ?? this.attrs,
      );

  Map<String, String> toQuery() => {
        if (min.isNotEmpty) 'min': min,
        if (max.isNotEmpty) 'max': max,
        if (discount > 0) 'discount': '$discount',
        if (inStock) 'in_stock': '1',
        if (isNew) 'new': '1',
        if (rating4) 'rating': '4',
        if (audience.isNotEmpty) 'audience': audience,
        if (sizes.isNotEmpty) 'sizes': sizes.join(','),
        if (colors.isNotEmpty) 'colors': colors.join(','),
        if (materials.isNotEmpty) 'material': materials.join(','),
        for (final a in attrs.entries)
          if (a.value.isNotEmpty) 'a_${a.key}': a.value.join(','),
      };
}
