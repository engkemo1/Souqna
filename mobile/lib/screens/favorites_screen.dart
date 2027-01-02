import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../models/product.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_chrome.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/net_image.dart';
import '../widgets/poll_sheet.dart';
import '../widgets/product_tile.dart';
import '../widgets/share_list_sheet.dart';
import '../widgets/quick_add_sheet.dart';

/// "المفضلة": the products the shopper hearted, one row each, with a quick order button.
class FavoritesScreen extends StatefulWidget {
  const FavoritesScreen({super.key});

  @override
  State<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends State<FavoritesScreen> {
  String _term = '';

  void _open(BuildContext context, ProductCard p) {
    if ((p.storeSlug ?? '').isEmpty) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('المنتج ده محفوظ من نسخة قديمة. افتحه من المحل وحطه في المفضلة تاني.')));
      return;
    }
    openProduct(context, p);
  }

  @override
  Widget build(BuildContext context) {
    final all = context.watch<FavoritesState>().items;
    final items = _term.isEmpty ? all : all.where((p) => '${p.name.pick()} ${p.storeName ?? ''}'.toLowerCase().contains(_term)).toList();
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: Text(all.isEmpty ? 'المفضلة' : 'المفضلة · ${all.length}'), actions: const [CartButton()]),
      body: all.isEmpty
          ? const EmptyState(
              icon: Icons.favorite_border_rounded,
              title: 'لسه مفيش منتجات في المفضلة',
              body: 'اضغط على القلب في أي منتج علشان تحفظه وترجعله بعدين.',
            )
          : Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  child: Row(
                    children: [
                      if (all.length > 1) ...[
                        Expanded(child: OutlinedButton.icon(onPressed: () => showPollSheet(context), icon: const Icon(LucideIcons.users, size: 17), label: const FittedBox(child: Text('خد رأي صحابك')))),
                        const SizedBox(width: 10),
                      ],
                      Expanded(child: OutlinedButton.icon(onPressed: () => showShareListSheet(context), icon: const Icon(LucideIcons.share2, size: 17), label: const FittedBox(child: Text('ابعت قايمتك')))),
                    ],
                  ),
                ),
                if (all.length >= 5)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                    child: TextField(
                      decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر في المفضلة', isDense: true),
                      onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
                    ),
                  ),
                Expanded(
                  child: items.isEmpty
                      ? const Center(child: Text('مفيش نتيجة للبحث ده.', style: TextStyle(color: kMuted)))
                      : ListView.separated(
                          padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
                          itemCount: items.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 12),
                          itemBuilder: (context, i) => _FavRow(
                            product: items[i],
                            onOpen: () => _open(context, items[i]),
                          ),
                        ),
                ),
              ],
            ),
    );
  }
}

class _FavRow extends StatelessWidget {
  const _FavRow({required this.product, required this.onOpen});

  final ProductCard product;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final out = product.isOutOfStock;
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onOpen,
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: kLine),
            boxShadow: const [BoxShadow(color: Color(0x1203244D), blurRadius: 14, offset: Offset(0, 6))],
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: SizedBox(
                  width: 96,
                  height: 128,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      NetImage(url: product.image?.url(preferred: 'sm')),
                      if (product.discount > 0)
                        Positioned(
                          top: 6,
                          right: 6,
                          child: DecoratedBox(
                            decoration: BoxDecoration(color: kSale, borderRadius: BorderRadius.circular(8)),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              child: Text('-${product.discount}%', textDirection: TextDirection.ltr, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)),
                            ),
                          ),
                        ),
                      if (out)
                        Container(
                          color: Colors.white70,
                          alignment: Alignment.center,
                          child: const Text('نفدت', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: SizedBox(
                  height: 128,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if ((product.storeName ?? '').isNotEmpty)
                        Text(product.storeName!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: kMuted, fontWeight: FontWeight.w600)),
                      Text(product.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, height: 1.3, fontSize: 14.5, color: kNavy)),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Text(formatEgp(product.price), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: product.discount > 0 ? kSale : kNavy)),
                          if (product.compareAt != null) ...[
                            const SizedBox(width: 6),
                            Text(formatEgp(product.compareAt!), style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 12)),
                          ],
                        ],
                      ),
                      if (product.sizes.isNotEmpty) ...[
                        const SizedBox(height: 5),
                        Text('المقاسات: ${product.sizes.take(6).join(' · ')}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: kMuted)),
                      ],
                      const Spacer(),
                      Row(
                        children: [
                          Expanded(
                            child: SizedBox(
                              height: 40,
                              child: FilledButton.icon(
                                onPressed: out ? null : () => showQuickAdd(context, product),
                                style: FilledButton.styleFrom(
                                  backgroundColor: kOrange,
                                  foregroundColor: Colors.white,
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(13)),
                                  textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                                ),
                                icon: const Icon(LucideIcons.shoppingBag, size: 17),
                                label: Text(out ? 'نفدت الكمية' : 'اطلب'),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Material(
                            color: const Color(0xFFFDECEC),
                            borderRadius: BorderRadius.circular(13),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(13),
                              onTap: () => context.read<FavoritesState>().toggle(product),
                              child: const SizedBox(width: 40, height: 40, child: Icon(LucideIcons.trash2, size: 18, color: kSale)),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
