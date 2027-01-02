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
        card: product,
      ),
    ),
  );
}

/// The height a [ProductTile] needs at [width]: the photo plus the text block (which grows with the phone's font size).
double productTileHeight(BuildContext context, double width) => width * 1.1 + 134 * MediaQuery.textScalerOf(context).scale(1);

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
    final fav = context.select<FavoritesState, bool>((f) => f.isFavorite(product.id));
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
              Expanded(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    product.image == null ? const NetImage(url: null) : NetImage.media(product.image),
                    if (product.isNew && product.discount <= 0)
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
                    if (product.stock == 'low' && !product.isOutOfStock)
                      Positioned(
                        bottom: 8,
                        right: 8,
                        child: DecoratedBox(
                          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.94), borderRadius: BorderRadius.circular(8)),
                          child: const Padding(
                            padding: EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                            child: Text('آخر القطع', style: TextStyle(fontSize: 11, height: 1.1, color: kSale, fontWeight: FontWeight.w800)),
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
                            decoration: const BoxDecoration(
                              color: kOrange,
                              shape: BoxShape.circle,
                              boxShadow: [BoxShadow(color: Color(0x66F8620A), blurRadius: 10, offset: Offset(0, 4))],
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
                padding: const EdgeInsets.fromLTRB(9, 8, 9, 10),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // name: two lines
                    SizedBox(
                      height: 36,
                      child: Text(product.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w400, height: 1.3, fontSize: 13.5, color: kInk)),
                    ),
                    const SizedBox(height: 3),
                    // price, big
                    SizedBox(
                      height: 24,
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: AlignmentDirectional.centerStart,
                        child: Text(formatEgp(product.price), maxLines: 1, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 18, height: 1.3, color: kInk)),
                      ),
                    ),
                    const SizedBox(height: 4),
                    // old price and the discount pill
                    SizedBox(
                      height: 20,
                      child: product.compareAt != null
                          ? Row(
                              children: [
                                Flexible(child: Text(formatEgp(product.compareAt!), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 12, height: 1.3))),
                                if (product.discount > 0) ...[
                                  const SizedBox(width: 10),
                                  _Badge('-${product.discount}%', kSale),
                                ],
                              ],
                            )
                          : null,
                    ),
                    const SizedBox(height: 3),
                    // stars with the number of ratings, colour dots at the end
                    SizedBox(
                      height: 16,
                      child: Row(
                        children: [
                          // one star and the number: five stars and four colour dots do not fit a narrow card
                          Expanded(
                            child: hasRating
                                ? FittedBox(
                                    fit: BoxFit.scaleDown,
                                    alignment: AlignmentDirectional.centerStart,
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        const Icon(Icons.star_rounded, size: 15, color: Color(0xFFF5A623)),
                                        const SizedBox(width: 2),
                                        Text(product.rating!.toStringAsFixed(1), style: const TextStyle(fontSize: 12, height: 1.2, fontWeight: FontWeight.w700, color: kInk)),
                                        const SizedBox(width: 3),
                                        Text('(${product.ratingCount})', style: const TextStyle(fontSize: 11.5, height: 1.2, color: kMuted)),
                                      ],
                                    ),
                                  )
                                : const SizedBox.shrink(),
                          ),
                          for (final c in product.colors.take(4))
                            Container(
                              width: 11,
                              height: 11,
                              margin: const EdgeInsetsDirectional.only(start: 3),
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: _parseHex(c.hex) ?? kLine,
                                border: Border.all(color: const Color(0x26000000)),
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (product.sizes.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 3),
                        child: Text(product.sizes.take(6).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, height: 1.2, color: kMuted)),
                      ),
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
        child: Text(text, textDirection: text.startsWith('-') ? TextDirection.ltr : null, style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700)),
      ),
    );
  }
}
