import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../screens/cart_screen.dart';
import '../state/cart.dart';
import '../theme.dart';

/// App-bar cart icon with a live item count.
class CartButton extends StatelessWidget {
  const CartButton({super.key, this.light = false});

  /// White icon, for the dark home header.
  final bool light;

  @override
  Widget build(BuildContext context) {
    final count = context.watch<CartState>().count;
    return IconButton(
      tooltip: 'السلة',
      onPressed: () => Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => const CartScreen()),
      ),
      icon: Badge(
        isLabelVisible: count > 0,
        label: Text('$count'),
        child: Icon(LucideIcons.shoppingBag, color: light ? Colors.white : kNavy, size: 22),
      ),
    );
  }
}
