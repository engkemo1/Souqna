import 'package:flutter/material.dart';

import '../theme.dart';

/// Friendly empty page: icon in a soft circle, a title, a hint and an optional button.
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, this.body, this.actionLabel, this.onAction});

  final IconData icon;
  final String title;
  final String? body;
  final String? actionLabel;
  final VoidCallback? onAction;

  /// A 3D picture for the common empty pages (Fluent Emoji, MIT); other icons stay as they are.
  /// The full-size illustration for the common empty pages.
  String? _picture() => {
        Icons.shopping_bag_outlined: 'st-cart',
        Icons.favorite_border_rounded: 'st-favorites',
        Icons.receipt_long_outlined: 'st-orders',
        Icons.search_off_rounded: 'st-search',
        Icons.inventory_2_outlined: 'st-addfirst',
        Icons.inbox_outlined: 'st-owner-orders',
        Icons.notifications_none_rounded: 'st-notifications',
        Icons.storefront_outlined: 'st-owner-orders',
        Icons.location_on_outlined: 'st-address',
        Icons.card_giftcard_rounded: 'st-coupon',
      }[icon];

  Widget? _art() {
    final asset = {
      Icons.favorite_border_rounded: 'i3d-red-heart',
      Icons.receipt_long_outlined: 'i3d-receipt',
      Icons.shopping_bag_outlined: 'i3d-shopping-bags',
      Icons.search_off_rounded: 'i3d-magnifying-glass-tilted-left',
    }[icon];
    if (asset == null) return null;
    return Padding(padding: const EdgeInsets.all(18), child: Image.asset('assets/brand/$asset.png'));
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_picture() != null)
              Image.asset('assets/brand/${_picture()}.webp', width: 210, fit: BoxFit.contain)
            else
              Container(
                width: 92,
                height: 92,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(colors: [Color(0xFFEAF0F8), Color(0xFFFFF3EB)]),
                ),
                child: _art() ?? Icon(icon, size: 42, color: kNavy),
              ),
            const SizedBox(height: 18),
            Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
            if (body != null) ...[
              const SizedBox(height: 8),
              Text(body!, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, height: 1.6)),
            ],
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 20),
              FilledButton(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}
