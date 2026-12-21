import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../state/favorites.dart';
import '../theme.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/product_tile.dart';

/// "المفضلة": the products the shopper hearted.
class FavoritesScreen extends StatelessWidget {
  const FavoritesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final items = context.watch<FavoritesState>().items;
    return Scaffold(
      appBar: AppBar(title: const Text('المفضلة'), actions: const [CartButton()]),
      body: items.isEmpty
          ? const EmptyState(
              icon: Icons.favorite_border_rounded,
              title: 'لسه مفيش منتجات في المفضلة',
              body: 'اضغط على القلب في أي منتج علشان تحفظه وترجعله بعدين.',
            )
          : CustomScrollView(
              slivers: [
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 4),
                    child: Text('${items.length} منتج محفوظ', style: const TextStyle(color: kMuted, fontWeight: FontWeight.w700)),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 120),
                  sliver: SliverGrid(
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      mainAxisSpacing: 14,
                      crossAxisSpacing: 12,
                      childAspectRatio: 0.58,
                    ),
                    delegate: SliverChildBuilderDelegate(
                      (context, i) => ProductTile(product: items[i], onTap: () => openProduct(context, items[i])),
                      childCount: items.length,
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
