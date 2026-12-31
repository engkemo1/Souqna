import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/order.dart';
import '../state/cart.dart';
import '../theme.dart';
import '../util/color_name.dart';
import '../util/format.dart';
import '../util/journey.dart';
import '../util/size_label.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import '../widgets/net_image.dart';
import '../widgets/ship_to_card.dart';
import 'checkout_screen.dart';
import 'store_screen.dart';

/// What the server said about each store in the basket (prices, stock) and which stores it could not price.
class _QuoteSet {
  const _QuoteSet(this.ok, this.failed);

  final Map<String, Quote> ok;
  final Map<String, String> failed;

  num get subtotal => ok.values.fold<num>(0, (s, q) => s + q.subtotal);
  num get discount => ok.values.fold<num>(0, (s, q) => s + q.discount);
  bool get hasProblems => failed.isNotEmpty || ok.values.any((q) => q.hasErrors);
}

Color? _hex(String? v) {
  final h = (v ?? '').replaceAll('#', '').trim();
  if (h.length != 6) return null;
  final n = int.tryParse('FF$h', radix: 16);
  return n == null ? null : Color(n);
}

/// The Twist basket: one basket for every store, grouped by store like the website. One checkout places all the orders.
class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  CartState? _cart;
  Future<_QuoteSet>? _quotes;
  num? _shipFee; // delivery to the place the shopper picked
  num? _freeOver; // Twist-wide free-delivery threshold
  _QuoteSet? _last; // shown while a fresh price check is running, so the page does not blink

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_cart == null) {
      _cart = context.read<CartState>()..addListener(_refresh);
      _refresh();
      Journey.page('/market-cart');
      context.read<Repository>().freeShippingOver().then((v) {
        if (mounted) setState(() => _freeOver = v);
      }).catchError((_) {});
    }
  }

  @override
  void dispose() {
    _cart?.removeListener(_refresh);
    super.dispose();
  }

  void _refresh() {
    if (!mounted) return;
    final cart = _cart!;
    if (cart.isEmpty) {
      setState(() {
        _quotes = null;
        _last = null;
      });
      return;
    }
    final future = _fetch(cart);
    setState(() {
      _quotes = future.then((v) {
          _last = v;
          return v;
        });
    });
  }

  Future<_QuoteSet> _fetch(CartState cart) async {
    final repo = context.read<Repository>();
    final ok = <String, Quote>{};
    final failed = <String, String>{};
    await Future.wait(cart.groups.map((g) async {
      try {
        ok[g.slug] = await repo.quote(g.slug, cart.toQuoteItems(g.slug));
      } catch (e) {
        failed[g.slug] = errorText(e);
      }
    }));
    return _QuoteSet(ok, failed);
  }

  String _problem(String? code) {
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

  Future<void> _confirmClear(CartState cart) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('تفضّي السلة؟'),
        content: const Text('هتتشال كل المنتجات من كل المحلات.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('أيوه، فضّيها')),
        ],
      ),
    );
    if (yes == true) cart.clear();
  }

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartState>();
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: const Text('سلة Twist')),
      body: cart.isEmpty
          ? EmptyState(
              icon: Icons.shopping_bag_outlined,
              title: 'السلة فاضية',
              body: 'ضيف منتجات من أي محل وهتلاقيها هنا كلها مع بعض.',
              actionLabel: 'ابدأ التسوق',
              onAction: () => Navigator.of(context).popUntil((r) => r.isFirst),
            )
          : FutureBuilder<_QuoteSet>(
              future: _quotes,
              builder: (context, snap) {
                final set = snap.data ?? _last;
                final loading = snap.connectionState != ConnectionState.done;
                return Column(
                  children: [
                    Expanded(child: _list(cart, set, loading)),
                    _summary(cart, set, loading),
                  ],
                );
              },
            ),
    );
  }

  Widget _list(CartState cart, _QuoteSet? set, bool loading) {
    final groups = cart.groups;
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 24),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(2, 0, 2, 12),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(14)),
                child: const Icon(LucideIcons.shoppingBag, color: kOrange, size: 21),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('سلة Twist', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy)),
                    Text(
                      groups.length > 1 ? '${cart.count} قطعة من ${shopsText(groups.length)}' : '${cart.count} قطعة من ${groups.first.name}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: kMuted, fontSize: 12.5),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        if (_freeOver != null && set != null) _freeBar(_freeOver!, set.subtotal - set.discount),
        if (groups.length > 1)
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFEAF0F8), borderRadius: BorderRadius.circular(16)),
            child: const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(LucideIcons.truck, size: 20, color: kNavy),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'طلبك من أكتر من محل في طلب واحد. مندوب Twist بيجمّع القطع في شحنة واحدة برسوم توصيل واحدة.',
                    style: TextStyle(color: kNavy, fontSize: 12.5, height: 1.5, fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ),
        for (final g in groups) ...[
          _storeSection(cart, g, set, loading),
          const SizedBox(height: 12),
        ],
        ShipToCard(
          stores: [
            for (final g in groups) {'slug': g.slug, 'items': cart.toQuoteItems(g.slug)},
          ],
          onFee: (v) {
            if (mounted && v != _shipFee) setState(() => _shipFee = v);
          },
        ),
        const SizedBox(height: 4),
        Center(
          child: TextButton.icon(
            onPressed: () => _confirmClear(cart),
            icon: const Icon(LucideIcons.trash2, size: 17, color: kMuted),
            label: const Text('فضّي السلة', style: TextStyle(color: kMuted)),
          ),
        ),
      ],
    );
  }

  Widget _freeBar(num over, num total) {
    final left = over - total;
    final done = left <= 0;
    final pct = (total / over).clamp(0, 1).toDouble();
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: done ? const Color(0xFFE8F6EE) : const Color(0xFFFFF4EA), borderRadius: BorderRadius.circular(16)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.truck, size: 18, color: done ? kOk : kOrange),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  done ? 'التوصيل مجاني على طلبك 🎉' : 'ضيف ${formatEgp(left)} كمان والتوصيل يبقى مجاني',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: done ? kOk : kNavy),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(value: pct, minHeight: 7, backgroundColor: Colors.black12, color: done ? kOk : kOrange),
          ),
        ],
      ),
    );
  }

  Widget _storeSection(CartState cart, CartGroup g, _QuoteSet? set, bool loading) {
    final quote = set?.ok[g.slug];
    final failure = set?.failed[g.slug];
    return Container(
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => StoreScreen(slug: g.slug, fallbackName: g.name))),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: const BoxDecoration(color: kSurface, border: Border(bottom: BorderSide(color: kLine))),
              child: Row(
                children: [
                  Container(
                    width: 30,
                    height: 30,
                    decoration: const BoxDecoration(color: kNavy, shape: BoxShape.circle),
                    child: const Icon(LucideIcons.store, size: 15, color: Colors.white),
                  ),
                  const SizedBox(width: 10),
                  Expanded(child: Text(g.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15))),
                  Text('${g.count} قطعة', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  const SizedBox(width: 2),
                  const Icon(LucideIcons.chevronLeft, size: 16, color: kMuted),
                ],
              ),
            ),
          ),
          if (failure != null)
            Container(
              margin: const EdgeInsets.fromLTRB(14, 12, 14, 0),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
              child: Row(
                children: [
                  const Icon(Icons.error_outline_rounded, color: kSale, size: 20),
                  const SizedBox(width: 8),
                  const Expanded(child: Text('المحل ده مش متاح دلوقتي.', style: TextStyle(color: kSale, fontWeight: FontWeight.w700))),
                  TextButton(onPressed: () => cart.removeStore(g.slug), child: const Text('شيله')),
                ],
              ),
            ),
          for (var i = 0; i < g.lines.length; i++) ...[
            if (i > 0) const Divider(height: 1, indent: 14, endIndent: 14, color: kLine),
            _lineTile(cart, g.lines[i], quote, loading),
          ],
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: const BoxDecoration(color: kSurface, border: Border(top: BorderSide(color: kLine))),
            child: Row(
              children: [
                const Text('مجموع المحل', style: TextStyle(color: kMuted, fontWeight: FontWeight.w600)),
                const Spacer(),
                if (quote != null)
                  Text(formatEgp(quote.subtotal - quote.discount), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15.5))
                else if (loading)
                  const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                else
                  const Text('—', style: TextStyle(color: kMuted)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _lineTile(CartState cart, CartLine line, Quote? quote, bool loading) {
    final match = quote?.lineFor(line.productId, line.variantId);
    final problem = match?.error;
    final cap = match != null && match.available > 0 ? match.available.clamp(1, CartState.maxQty).toInt() : CartState.maxQty;
    final dot = _hex(line.color);
    final colorLabel = (line.colorName ?? '').isNotEmpty ? line.colorName! : ((line.color ?? '').startsWith('#') ? colorNameOf(line.color) : (line.color ?? ''));
    final hasVariant = dot != null || colorLabel.isNotEmpty || line.size != null;
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(width: 72, height: 92, child: NetImage(url: line.image)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: Text(line.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, height: 1.35, color: kNavy))),
                    InkResponse(
                      radius: 20,
                      onTap: () => cart.remove(line.key),
                      child: const Padding(padding: EdgeInsets.fromLTRB(8, 2, 0, 4), child: Icon(LucideIcons.trash2, size: 18, color: kMuted)),
                    ),
                  ],
                ),
                if (hasVariant)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Row(
                      children: [
                        if (dot != null)
                          Container(
                            width: 12,
                            height: 12,
                            margin: const EdgeInsetsDirectional.only(end: 5),
                            decoration: BoxDecoration(shape: BoxShape.circle, color: dot, border: Border.all(color: const Color(0x33000000))),
                          ),
                        Flexible(
                          child: Text(
                            [if (colorLabel.isNotEmpty) colorLabel, if (line.size != null) 'مقاس ${sizeLabel(line.size!)}'].join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: kMuted, fontSize: 12.5),
                          ),
                        ),
                      ],
                    ),
                  ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Container(
                      height: 36,
                      decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          _step(LucideIcons.minus, line.qty > 1 ? () => cart.setQty(line.key, line.qty - 1) : null),
                          SizedBox(width: 24, child: Text('${line.qty}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
                          _step(LucideIcons.plus, line.qty < cap ? () => cart.setQty(line.key, line.qty + 1) : null),
                        ],
                      ),
                    ),
                    const Spacer(),
                    if (match != null && problem == null)
                      Text(formatEgp(match.price * match.qty), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5, color: kNavy))
                    else if (match == null && loading)
                      const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                  ],
                ),
                if (problem != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      children: [
                        const Icon(Icons.error_outline_rounded, size: 16, color: kSale),
                        const SizedBox(width: 5),
                        Expanded(child: Text(_problem(problem), style: const TextStyle(color: kSale, fontSize: 12.5, fontWeight: FontWeight.w700))),
                      ],
                    ),
                  )
                else if (match != null && line.qty >= cap && match.available > 0 && match.available <= CartState.maxQty)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text('وصلت لأقصى كمية متاحة (${match.available})', style: const TextStyle(color: Color(0xFFB45309), fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _step(IconData icon, VoidCallback? onTap) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: SizedBox(width: 34, height: 36, child: Icon(icon, size: 16, color: onTap == null ? const Color(0xFFB8C0CC) : kNavy)),
      );

  Widget _summary(CartState cart, _QuoteSet? set, bool loading) {
    final ready = set != null && !loading;
    final blocked = !ready || set.hasProblems;
    final stores = cart.storeCount;
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
        boxShadow: [BoxShadow(color: Color(0x1A03244D), blurRadius: 20, offset: Offset(0, -6))],
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Text(_shipFee == null ? 'إجمالي المنتجات' : 'الإجمالي بالتوصيل', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                  const Spacer(),
                  if (set != null)
                    Text(formatEgp(set.subtotal - set.discount + (_shipFee ?? 0)), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy))
                  else
                    const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
                ],
              ),
              if (set != null && set.discount > 0)
                Padding(
                  padding: const EdgeInsets.only(top: 3),
                  child: Row(
                    children: [
                      const Text('وفّرت بالعروض', style: TextStyle(color: kOk, fontSize: 12.5, fontWeight: FontWeight.w700)),
                      const Spacer(),
                      Text('− ${formatEgp(set.discount)}', style: const TextStyle(color: kOk, fontSize: 12.5, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Row(
                  children: [
                    const Icon(LucideIcons.banknote, size: 15, color: kOrange),
                    const SizedBox(width: 6),
                    Expanded(child: Text(_shipFee == null ? 'من غير التوصيل · الدفع عند الاستلام' : 'الدفع عند الاستلام', style: const TextStyle(color: kMuted, fontSize: 11.5))),
                  ],
                ),
              ),
              if (set != null && set.hasProblems)
                const Padding(
                  padding: EdgeInsets.only(top: 8),
                  child: Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Text('شيل المنتجات أو المحلات اللي عليها علامة حمراء عشان تكمل.', style: TextStyle(color: kSale, fontSize: 12.5, fontWeight: FontWeight.w600)),
                  ),
                ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  style: FilledButton.styleFrom(minimumSize: const Size(0, 52), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                  onPressed: blocked ? null : () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CheckoutScreen())),
                  child: Text(stores > 1 ? 'كمّل الطلب من ${shopsText(stores)}' : 'كمّل الطلب', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
