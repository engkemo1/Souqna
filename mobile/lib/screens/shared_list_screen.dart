import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../theme.dart';
import '../util/journey.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/product_tile.dart';

/// «قايمتي» as a friend sees it: the pieces someone wants, ready to buy.
class SharedListScreen extends StatefulWidget {
  const SharedListScreen({super.key, required this.token});

  final String token;

  @override
  State<SharedListScreen> createState() => _SharedListScreenState();
}

class _SharedListScreenState extends State<SharedListScreen> {
  late Future<({String title, String name, List<ProductCard> products})> _future = context.read<Repository>().sharedList(widget.token);

  @override
  void initState() {
    super.initState();
    Journey.page('/list', 'قايمة صاحب');
  }

  void _retry() => setState(() {
        _future = context.read<Repository>().sharedList(widget.token);
      });

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: kBg,
        appBar: brandAppBar(title: const Text('قايمة'), actions: const [CartButton()]),
        body: FutureBuilder<({String title, String name, List<ProductCard> products})>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const LoadingView();
            if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _retry);
            final l = snap.requireData;
            if (l.products.isEmpty) return const EmptyState(icon: Icons.favorite_border_rounded, title: 'القطع دي مش متاحة دلوقتي');
            return CustomScrollView(
              slivers: [
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 14),
                  sliver: SliverToBoxAdapter(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('💝 ${l.title}', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700, color: kNavy)),
                        const SizedBox(height: 4),
                        Text('${l.name.isEmpty ? '' : 'دي اختيارات ${l.name}. '}اختار قطعة واطلبها، ومن صفحة الطلب علّم «ابعتها هدية».', style: const TextStyle(color: kMuted, height: 1.6)),
                      ],
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
                  sliver: SliverLayoutBuilder(
                    builder: (context, box) {
                      final wide = (box.crossAxisExtent - 12) / 2;
                      return SliverGrid.builder(
                        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 12, mainAxisSpacing: 14, mainAxisExtent: productTileHeight(context, wide)),
                        itemCount: l.products.length,
                        itemBuilder: (context, i) => ProductTile(product: l.products[i], onTap: () => openProduct(context, l.products[i])),
                      );
                    },
                  ),
                ),
              ],
            );
          },
        ),
      );
}
