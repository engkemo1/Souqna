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
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 6),
      child: InkResponse(
        radius: 26,
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CartScreen())),
        child: Tooltip(
          message: 'السلة',
          child: Container(
            width: 42,
            height: 42,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: light ? const Color(0x24FFFFFF) : const Color(0xFFEAF0F8),
              shape: BoxShape.circle,
            ),
            child: Badge(
              isLabelVisible: count > 0,
              backgroundColor: kOrange,
              textColor: Colors.white,
              label: Text('$count', style: const TextStyle(fontWeight: FontWeight.w800)),
              child: Icon(LucideIcons.shoppingBag, color: light ? Colors.white : kNavy, size: 22),
            ),
          ),
        ),
      ),
    );
  }
}
