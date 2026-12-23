import 'package:flutter/material.dart';

import 'owner_product_editor_screen.dart';

/// Add a new product. Kept as a thin entry so existing links keep working; the editor itself is shared with editing.
class AddProductScreen extends StatelessWidget {
  const AddProductScreen({super.key});

  @override
  Widget build(BuildContext context) => const OwnerProductEditorScreen();
}
