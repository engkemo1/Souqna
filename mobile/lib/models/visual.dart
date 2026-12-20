import 'product.dart';

/// One detected piece (shirt, trousers...) with the products that look like it.
class VisualGroup {
  const VisualGroup({required this.label, required this.items, required this.similar});

  final String label;
  final List<ProductCard> items;
  final List<ProductCard> similar;
}

/// Answer of `POST /visual-search`.
class VisualResult {
  const VisualResult({required this.groups, required this.noMatch});

  final List<VisualGroup> groups;
  final bool noMatch;

  static List<ProductCard> _cards(Object? v) => v is List
      ? v.whereType<Map<String, dynamic>>().map(ProductCard.tryFromJson).whereType<ProductCard>().toList()
      : <ProductCard>[];

  factory VisualResult.fromJson(Map<String, dynamic> j) {
    final groups = <VisualGroup>[];
    final raw = j['groups'];
    if (raw is List) {
      for (final g in raw.whereType<Map<String, dynamic>>()) {
        final items = _cards(g['items']);
        final similar = _cards(g['similar']);
        if (items.isEmpty && similar.isEmpty) continue;
        final label = g['label'];
        groups.add(VisualGroup(
          label: label is String && label.isNotEmpty
              ? label
              : (label is Map ? (label['ar'] ?? label['en'] ?? '').toString() : 'نتايج'),
          items: items,
          similar: similar,
        ));
      }
    }
    if (groups.isEmpty) {
      final items = _cards(j['items']);
      if (items.isNotEmpty) groups.add(VisualGroup(label: 'نتايج', items: items, similar: const []));
    }
    return VisualResult(groups: groups, noMatch: groups.isEmpty);
  }
}
