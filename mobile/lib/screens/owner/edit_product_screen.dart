import 'package:flutter/material.dart';

import 'owner_product_editor_screen.dart';

/// Change a product. Same editor as adding one, loaded with the saved product.
class EditProductScreen extends StatelessWidget {
  const EditProductScreen({super.key, required this.productId});

  final int productId;

  @override
  Widget build(BuildContext context) => OwnerProductEditorScreen(productId: productId);
}
