import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../models/product.dart';
import '../screens/product_screen.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/format.dart';
import 'net_image.dart';
import 'quick_add_sheet.dart';

/// Opens a product from a list. Products in marketplace results know their shop; others pass [storeSlug].
void openProduct(BuildContext context, ProductCard product, {String? storeSlug, String? storeName}) {
  final slug = storeSlug ?? product.storeSlug;
  if (slug == null || slug.isEmpty) return;
  Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => ProductScreen(
        storeSlug: slug,
        storeName: storeName ?? product.storeName ?? '',
        productSlug: product.slug,
      ),
    ),
  );
}

/// A product card: soft shadow, big rounded photo with sale / new pill and a heart, then name, shop, price and rating.
/// It dips slightly while pressed and the heart pops when it is tapped.
class ProductTile extends StatefulWidget {
  const ProductTile({super.key, required this.product, required this.onTap, this.showStore = true, this.storeSlug, this.storeName});

  final ProductCard product;
  final VoidCallback onTap;
  final bool showStore;
  final String? storeSlug;
  final String? storeName;

  @override
  State<ProductTile> createState() => _ProductTileState();
}

class _ProductTileState extends State<ProductTile> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    final product = widget.product;
    final image = product.image?.url(preferred: 'sm');
    final fav = context.select<FavoritesState, bool>((f) => f.isFavorite(product.id));
    final store = widget.showStore ? (product.storeName ?? '') : '';
    final hasRating = (product.rating ?? 0) > 0 && product.ratingCount > 0;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => setState(() => _down = true),
      onTapCancel: () => setState(() => _down = false),
      onTapUp: (_) => setState(() => _down = false),
      onTap: widget.onTap,
      child: AnimatedScale(
        scale: _down ? 0.97 : 1,
        duration: const Duration(milliseconds: 110),
        curve: Curves.easeOut,
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            boxShadow: const [BoxShadow(color: Color(0x1403244D), blurRadius: 18, offset: Offset(0, 8))],
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: 5 / 6,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    NetImage(url: image),
                    if (product.discount > 0)
                      Positioned(top: 8, right: 8, child: _Badge('-${product.discount}%', kSale))
                    else if (product.isNew)
                      const Positioned(top: 8, right: 8, child: _Badge('جديد', kNavy)),
                    Positioned(
                      top: 6,
                      left: 6,
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => context.read<FavoritesState>().toggle(product, storeSlug: widget.storeSlug, storeName: widget.storeName),
                        child: Padding(
                          padding: const EdgeInsets.all(2),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 180),
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: fav ? kSale : Colors.white.withValues(alpha: 0.92),
                              shape: BoxShape.circle,
                              boxShadow: const [BoxShadow(color: Color(0x26000000), blurRadius: 8)],
                            ),
                            child: Icon(LucideIcons.heart, size: 17, color: fav ? Colors.white : kNavy),
                          ),
                        ),
                      ),
                    ),
                    if (hasRating)
                      Positioned(
                        bottom: 8,
                        right: 8,
                        child: DecoratedBox(
                          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.94), borderRadius: BorderRadius.circular(10)),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                            child: Row(mainAxisSize: MainAxisSize.min, children: [
                              const Icon(Icons.star_rounded, size: 13, color: Color(0xFFF5A623)),
                              const SizedBox(width: 2),
                              Text(product.rating!.toStringAsFixed(1), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: kNavy)),
                            ]),
                          ),
                        ),
                      ),
                    if (!product.isOutOfStock && (widget.storeSlug ?? product.storeSlug ?? '').isNotEmpty)
                      Positioned(
                        bottom: 8,
                        left: 8,
                        child: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () => showQuickAdd(context, product, storeSlug: widget.storeSlug, storeName: widget.storeName),
                          child: Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              color: kOrange,
                              shape: BoxShape.circle,
                              boxShadow: const [BoxShadow(color: Color(0x66F8620A), blurRadius: 10, offset: Offset(0, 4))],
                            ),
                            child: const Icon(LucideIcons.shoppingBag, size: 18, color: Colors.white),
                          ),
                        ),
                      ),
                    if (product.isOutOfStock)
                      Container(
                        alignment: Alignment.center,
                        color: Colors.white70,
                        child: const Text('نفدت الكمية', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (store.isNotEmpty)
                      Text(store, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: kMuted, fontWeight: FontWeight.w600)),
                    Text(product.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, height: 1.25, fontSize: 13, color: kNavy)),
                    const SizedBox(height: 5),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Text(formatEgp(product.price), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: product.discount > 0 ? kSale : kNavy)),
                        if (product.compareAt != null) ...[
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(formatEgp(product.compareAt!), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 11)),
                          ),
                        ],
                      ],
                    ),
                    if (product.colors.isNotEmpty || product.stock == 'low' || product.sameDay) ...[
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          for (final c in product.colors.take(4))
                            Container(
                              width: 13,
                              height: 13,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: _parseHex(c.hex) ?? kLine,
                                border: Border.all(color: const Color(0x22000000)),
                              ),
                            ),
                          if (product.colors.length > 4) Text('+${product.colors.length - 4}', style: const TextStyle(fontSize: 10.5, color: kMuted, fontWeight: FontWeight.w700)),
                          if (product.stock == 'low') const _Tag('آخر القطع', kSale),
                          if (product.sameDay) const _Tag('توصيل النهارده', kOk),
                        ],
                      ),
                    ],
                    if (product.sizes.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 4,
                        runSpacing: 4,
                        children: [
                          for (final z in product.sizes.take(5))
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(borderRadius: BorderRadius.circular(6), border: Border.all(color: kLine)),
                              child: Text(z, style: const TextStyle(fontSize: 10.5, color: kNavy, fontWeight: FontWeight.w700)),
                            ),
                          if (product.sizes.length > 5) Text('+${product.sizes.length - 5}', style: const TextStyle(fontSize: 10.5, color: kMuted, fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

Color? _parseHex(String value) {
  final h = value.replaceAll('#', '').trim();
  if (h.length != 6) return null;
  final v = int.tryParse('FF$h', radix: 16);
  return v == null ? null : Color(v);
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, this.color);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(6)),
      child: Text(text, style: TextStyle(fontSize: 10.5, color: color, fontWeight: FontWeight.w800)),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.text, this.color);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(8)),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        child: Text(text, style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700)),
      ),
    );
  }
}
