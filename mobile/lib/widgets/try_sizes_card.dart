import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme.dart';
import '../util/size_label.dart';

/// The second size the shopper wants to try: which line, and which variant comes with it.
typedef TryPick = ({String slug, int productId, int variantId, int altVariantId});

/// One piece that can be sent in two sizes, from `/marketplace/try-options`.
class TryOption {
  const TryOption({required this.slug, required this.productId, required this.variantId, required this.mainSize, required this.alts});

  final String slug;
  final int productId;
  final int variantId;
  final String mainSize;
  final List<({int variantId, String size})> alts;

  static TryOption? fromJson(Map<String, dynamic> j) {
    final alts = j['alts'];
    if (j['eligible'] != true || j['productId'] is! num || j['variantId'] is! num || alts is! List) return null;
    return TryOption(
      slug: '${j['slug'] ?? ''}',
      productId: (j['productId'] as num).toInt(),
      variantId: (j['variantId'] as num).toInt(),
      mainSize: '${j['mainSize'] ?? ''}',
      alts: [
        for (final a in alts)
          if (a is Map && a['variantId'] is num) (variantId: (a['variantId'] as num).toInt(), size: '${a['size'] ?? ''}'),
      ],
    );
  }
}

/// «محتار في المقاس؟ ابعتلي مقاسين»: the courier brings two sizes of one piece, the shopper keeps one and pays only for it.
class TrySizesCard extends StatelessWidget {
  const TrySizesCard({super.key, required this.options, required this.nameOf, required this.pick, required this.onPick});

  final List<TryOption> options;
  final String Function(TryOption option) nameOf;
  final TryPick? pick;
  final ValueChanged<TryPick?> onPick;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(LucideIcons.ruler, size: 19, color: kOrange),
              SizedBox(width: 8),
              Expanded(child: Text('محتار في المقاس؟ ابعتلي مقاسين', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
            ],
          ),
          const SizedBox(height: 6),
          const Text('المندوب هيجيبلك المقاسين، تقيس وتاخد المناسب وتدفع حقه بس. لو مفيش مقاس نفع، بتدفع مصاريف التوصيل بس.', style: TextStyle(color: kMuted, fontSize: 13, height: 1.5)),
          for (final o in options) ...[
            const SizedBox(height: 12),
            Text([nameOf(o), if (o.mainSize.isNotEmpty) sizeLabel(o.mainSize)].join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              children: [
                for (final a in o.alts)
                  ChoiceChip(
                    label: Text('ابعتلي ${sizeLabel(a.size)} كمان'),
                    selected: pick != null && pick!.slug == o.slug && pick!.variantId == o.variantId && pick!.altVariantId == a.variantId,
                    onSelected: (on) => onPick(on ? (slug: o.slug, productId: o.productId, variantId: o.variantId, altVariantId: a.variantId) : null),
                  ),
              ],
            ),
          ],
          if (options.length > 1) const Padding(padding: EdgeInsets.only(top: 8), child: Text('قطعة واحدة بس في الطلب بتتبعت بمقاسين.', style: TextStyle(color: kMuted, fontSize: 12.5))),
        ],
      ),
    );
  }
}
