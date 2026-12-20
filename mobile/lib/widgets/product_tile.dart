import 'package:flutter/material.dart';

import '../models/product.dart';
import '../theme.dart';
import '../util/format.dart';
import 'net_image.dart';

/// A product in a grid: photo, badges, name and price.
class ProductTile extends StatelessWidget {
  const ProductTile({super.key, required this.product, required this.onTap});

  final ProductCard product;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final image = product.image?.url(preferred: 'sm');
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
                  Positioned(top: 8, right: 8, child: _Badge('-${product.discount}%', kSale)),
                if (product.isNew && product.discount == 0)
                  const Positioned(top: 8, right: 8, child: _Badge('جديد', kInk)),
                if (product.isOutOfStock)
                  Container(
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: Colors.white70,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: const Text(
                      'نفدت الكمية',
                      style: TextStyle(fontWeight: FontWeight.w700, color: kInk),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Text(
            product.name.pick(),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontWeight: FontWeight.w600, height: 1.25),
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(formatEgp(product.price), style: const TextStyle(fontWeight: FontWeight.w700)),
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
