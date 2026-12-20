import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/product.dart';
import '../screens/product_screen.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/format.dart';
import 'net_image.dart';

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

/// A product in a grid or shelf: photo, badges, heart, name, shop and price.
class ProductTile extends StatelessWidget {
  const ProductTile({super.key, required this.product, required this.onTap, this.showStore = true});

  final ProductCard product;
  final VoidCallback onTap;
  final bool showStore;

  @override
  Widget build(BuildContext context) {
    final image = product.image?.url(preferred: 'sm');
    final favorite = context.select<FavoritesState, bool>((f) => f.isFavorite(product.id));
    final store = product.storeName;
    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(
            aspectRatio: 4 / 5,
            child: Stack(
              fit: StackFit.expand,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: NetImage(url: image),
                ),
                if (product.discount > 0)
                  Positioned(top: 8, right: 8, child: _Badge('-${product.discount}%', kSale))
                else if (product.isNew)
                  const Positioned(top: 8, right: 8, child: _Badge('جديد', kOrange)),
                Positioned(
                  top: 6,
                  left: 6,
                  child: Material(
                    color: Colors.white,
                    shape: const CircleBorder(),
                    elevation: 1,
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: () => context.read<FavoritesState>().toggle(product),
                      child: Padding(
                        padding: const EdgeInsets.all(6),
                        child: Icon(
                          favorite ? Icons.favorite : Icons.favorite_border,
                          size: 19,
                          color: favorite ? kSale : kNavy,
                        ),
                      ),
                    ),
                  ),
                ),
                if (product.isOutOfStock)
                  Container(
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: Colors.white70,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: const Text(
                      'نفدت الكمية',
                      style: TextStyle(fontWeight: FontWeight.w700, color: kNavy),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          if (showStore && store != null && store.isNotEmpty)
            Text(
              store,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: kMuted, fontSize: 11.5),
            ),
          Text(
            product.name.pick(),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontWeight: FontWeight.w600, height: 1.3, color: kNavy),
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                formatEgp(product.price),
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  color: product.discount > 0 ? kSale : kNavy,
                ),
              ),
              if (product.compareAt != null)
                Text(
                  formatEgp(product.compareAt!),
                  style: const TextStyle(
                    color: kMuted,
                    decoration: TextDecoration.lineThrough,
                    fontSize: 12,
                  ),
                ),
            ],
          ),
        ],
      ),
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
        child: Text(
          text,
          style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}
