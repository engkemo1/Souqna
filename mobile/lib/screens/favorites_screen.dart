import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../state/favorites.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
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
          ? const EmptyView(
              message: 'لسه مفيش منتجات في المفضلة.\nاضغط على القلب في أي منتج علشان تحفظه.',
              icon: Icons.favorite_border,
            )
          : GridView.builder(
              padding: const EdgeInsets.all(12),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 14,
                crossAxisSpacing: 12,
                childAspectRatio: 0.52,
              ),
              itemCount: items.length,
              itemBuilder: (context, i) => ProductTile(
                product: items[i],
                onTap: () => openProduct(context, items[i]),
              ),
            ),
    );
  }
}
