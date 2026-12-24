import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import 'product_tile.dart';
import 'section_header.dart';

/// Products from the same sections as [ids]. Hidden when fewer than two are found.
class SimilarShelf extends StatefulWidget {
  const SimilarShelf({super.key, required this.title, required this.ids, this.notStore});

  final String title;
  final List<int> ids;

  /// Leaves this shop's own products out (its page already shows them).
  final String? notStore;

  @override
  State<SimilarShelf> createState() => _SimilarShelfState();
}

class _SimilarShelfState extends State<SimilarShelf> {
  List<ProductCard> _items = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (widget.ids.isEmpty) return;
    try {
      final items = await context.read<Repository>().similar(widget.ids, notStore: widget.notStore);
      if (mounted) setState(() => _items = items);
    } catch (_) {
      // an extra shelf: the page works without it
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_items.length < 2) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(title: widget.title),
        SizedBox(
          height: productTileHeight(context, 150),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (context, i) => SizedBox(width: 150, child: ProductTile(product: _items[i], onTap: () => openProduct(context, _items[i]))),
          ),
        ),
      ],
    );
  }
}
