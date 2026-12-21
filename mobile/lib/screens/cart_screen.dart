import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/order.dart';
import '../state/cart.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import '../widgets/net_image.dart';
import 'checkout_screen.dart';

/// Basket: lines with quantities, and totals priced by the server.
class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  CartState? _cart;
  Future<Quote>? _quote;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_cart == null) {
      _cart = context.read<CartState>()..addListener(_refreshQuote);
      _refreshQuote();
    }
  }

  @override
  void dispose() {
    _cart?.removeListener(_refreshQuote);
    super.dispose();
  }

  void _refreshQuote() {
    if (!mounted) return;
    final cart = _cart;
    final slug = cart?.storeSlug;
    if (cart == null || cart.isEmpty || slug == null) {
      setState(() => _quote = null);
      return;
    }
    setState(() {
      _quote = context.read<Repository>().quote(slug, cart.toQuoteItems());
    });
  }

  String _lineProblem(String? code) {
    switch (code) {
      case 'out_of_stock':
        return 'نفدت الكمية';
      case 'insufficient_stock':
        return 'الكمية المتاحة أقل من المطلوب';
      case 'unavailable':
        return 'المنتج مش متاح دلوقتي';
      default:
        return 'فيه مشكلة في المنتج';
    }
  }

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(cart.storeName == null ? 'السلة' : 'السلة · ${cart.storeName}'),
      ),
      body: cart.isEmpty
          ? EmptyState(
              icon: Icons.shopping_bag_outlined,
              title: 'السلة فاضية',
              body: 'ضيف منتجات من المحلات وهتلاقيها هنا.',
              actionLabel: 'ابدأ التسوق',
              onAction: () => Navigator.of(context).popUntil((r) => r.isFirst),
            )
          : Column(
              children: [
                Expanded(
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: cart.lines.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (context, i) => _lineTile(cart, cart.lines[i]),
                  ),
                ),
                _summary(cart),
              ],
            ),
    );
  }

  Widget _lineTile(CartState cart, CartLine line) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      clipBehavior: Clip.antiAlias,
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: kLine),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                width: 70,
                height: 88,
                child: NetImage(url: line.image),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(line.name, maxLines: 2, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w600)),
                  if (line.size != null || line.color != null)
                    Text(
                      [if (line.size != null) 'المقاس ${line.size}', if (line.color != null) line.color!]
                          .join(' · '),
                      style: const TextStyle(color: kMuted, fontSize: 12),
                    ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Container(
                        decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(20)),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              tooltip: 'قلل',
                              onPressed: () => cart.setQty(line.key, line.qty - 1),
                              icon: const Icon(LucideIcons.minus, size: 16, color: kNavy),
                            ),
                            Text('${line.qty}', style: const TextStyle(fontWeight: FontWeight.w800)),
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              tooltip: 'زوّد',
                              onPressed: line.qty < CartState.maxQty ? () => cart.setQty(line.key, line.qty + 1) : null,
                              icon: const Icon(LucideIcons.plus, size: 16, color: kNavy),
                            ),
                          ],
                        ),
                      ),
                      const Spacer(),
                      IconButton(
                        tooltip: 'احذف',
                        onPressed: () => cart.remove(line.key),
                        icon: const Icon(LucideIcons.trash2, size: 19, color: kSale),
                      ),
                    ],
                  ),
                  _linePriceOrProblem(line),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Prices and stock problems come from the quote, which is fetched for the whole basket.
  Widget _linePriceOrProblem(CartLine line) {
    final future = _quote;
    if (future == null) return const SizedBox.shrink();
    return FutureBuilder<Quote>(
      future: future,
      builder: (context, snapshot) {
        if (!snapshot.hasData) return const SizedBox.shrink();
        final match = snapshot.data!.lineFor(line.productId, line.variantId);
        if (match == null) return const SizedBox.shrink();
        if (match.error != null) {
          return Text(_lineProblem(match.error), style: const TextStyle(color: kSale, fontSize: 12));
        }
        return Text(
          formatEgp(match.price * match.qty),
          style: const TextStyle(fontWeight: FontWeight.w700),
        );
      },
    );
  }

  Widget _summary(CartState cart) {
    final future = _quote;
    return Material(
      color: Colors.white,
      elevation: 12,
      shadowColor: const Color(0x33000000),
      borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
          child: future == null
              ? const SizedBox(height: 50, child: Center(child: CircularProgressIndicator()))
              : FutureBuilder<Quote>(
                  future: future,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return const SizedBox(
                        height: 50,
                        child: Center(child: CircularProgressIndicator()),
                      );
                    }
                    if (snapshot.hasError) {
                      return Text(errorText(snapshot.error), style: const TextStyle(color: kSale));
                    }
                    final quote = snapshot.requireData;
                    final blocked = quote.hasErrors || quote.total <= 0;
                    return Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        _row('المجموع الفرعي', formatEgp(quote.subtotal)),
                        if (quote.discount > 0) _row('الخصم', '- ${formatEgp(quote.discount)}'),
                        _row('التوصيل', quote.shipping == 0 ? 'مجاناً' : formatEgp(quote.shipping)),
                        const Padding(
                          padding: EdgeInsets.only(top: 2),
                          child: Row(
                            children: [
                              Icon(LucideIcons.banknote, size: 16, color: kOrange),
                              SizedBox(width: 6),
                              Text('الدفع عند الاستلام', style: TextStyle(color: kMuted, fontSize: 12)),
                            ],
                          ),
                        ),
                        const Divider(height: 20),
                        _row('الإجمالي', formatEgp(quote.total), bold: true),
                        if (quote.hasErrors)
                          const Padding(
                            padding: EdgeInsets.only(top: 6),
                            child: Text(
                              'شيل المنتجات اللي عليها علامة حمراء عشان تكمل',
                              style: TextStyle(color: kSale, fontSize: 12),
                            ),
                          ),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: blocked
                              ? null
                              : () => Navigator.of(context).push(
                                    MaterialPageRoute(
                                      builder: (_) => CheckoutScreen(
                                        storeSlug: cart.storeSlug!,
                                        storeName: cart.storeName ?? '',
                                      ),
                                    ),
                                  ),
                          child: Text('إتمام الطلب · ${formatEgp(quote.total)}'),
                        ),
                      ],
                    );
                  },
                ),
        ),
      ),
    );
  }

  Widget _row(String label, String value, {bool bold = false}) {
    final style = TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500, fontSize: bold ? 16 : 14);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Text(label, style: style),
          const Spacer(),
          Text(value, style: style),
        ],
      ),
    );
  }
}
