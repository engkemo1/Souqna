import 'product.dart';

/// One detected piece (shirt, trousers...) with the products that look like it.
class VisualGroup {
  const VisualGroup({required this.label, required this.items, required this.similar, this.type = ''});

  final String type;
  final String label;
  final List<ProductCard> items;
  final List<ProductCard> similar;
}

/// Answer of `POST /visual-search`.
class VisualResult {
  const VisualResult({required this.groups, required this.noMatch});

  final List<VisualGroup> groups;
  final bool noMatch;

  /// Pieces with real matches, best first (the server puts the closest one first).
  List<VisualGroup> get matched => [for (final g in groups) if (g.items.isNotEmpty) g];

  /// Close, but not the same: shown when nothing matched, or under the matches of [group].
  List<ProductCard> similarFor(VisualGroup? group) {
    final seen = <int>{};
    final from = group != null ? group.similar : [for (final g in groups) ...g.similar];
    return [for (final p in from) if (seen.add(p.id)) p].take(12).toList();
  }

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
          type: g['type'] is String ? g['type'] as String : '',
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
