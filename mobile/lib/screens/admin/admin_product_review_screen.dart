import 'package:flutter/material.dart';

import 'admin_products_screen.dart';

/// The «فيها مشاكل» view of the one products screen. Kept as its own name because alerts and links open it directly.
class AdminProductReviewScreen extends StatelessWidget {
  const AdminProductReviewScreen({super.key});

  @override
  Widget build(BuildContext context) => const AdminProductsScreen(initialTab: 'issues');
}
