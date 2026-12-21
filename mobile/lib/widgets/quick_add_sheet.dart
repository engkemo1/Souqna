import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../screens/cart_screen.dart';
import '../state/cart.dart';
import '../theme.dart';
import '../util/format.dart';
import 'app_states.dart';
import 'net_image.dart';

Color? _hex(String value) {
  try {
    final h = value.replaceAll('#', '').trim();
    if (h.length != 6) return null;
    return Color(int.parse('FF$h', radix: 16));
  } catch (_) {
    return null;
  }
}

/// Quick order: pick colour and size, then drop the piece in the basket without leaving the list.
Future<void> showQuickAdd(BuildContext context, ProductCard product, {String? storeSlug, String? storeName}) {
  final slug = storeSlug ?? product.storeSlug;
  if (slug == null || slug.isEmpty) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(content: Text('افتح المنتج من صفحة المحل الأول.')));
    return Future.value();
  }
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _QuickAddSheet(product: product, storeSlug: slug, storeName: storeName ?? product.storeName ?? ''),
  );
}

class _QuickAddSheet extends StatefulWidget {
  const _QuickAddSheet({required this.product, required this.storeSlug, required this.storeName});

  final ProductCard product;
  final String storeSlug;
  final String storeName;

  @override
  State<_QuickAddSheet> createState() => _QuickAddSheetState();
}

class _QuickAddSheetState extends State<_QuickAddSheet> {
  late Future<ProductDetail> _future = _load();
  String? _color;
  String? _size;
  int _qty = 1;
  bool _showErrors = false;

  Future<ProductDetail> _load() => context.read<Repository>().product(widget.storeSlug, widget.product.slug);

  List<String> _colors(ProductDetail p) {
    final values = p.variants.isNotEmpty ? p.variants.map((v) => v.color).whereType<String>() : p.card.colors.map((c) => c.hex);
    return values.where((e) => e.isNotEmpty).toSet().toList();
  }

  List<String> _sizes(ProductDetail p) =>
      p.variants.isNotEmpty ? p.variants.map((v) => v.size).whereType<String>().where((e) => e.isNotEmpty).toSet().toList() : p.sizes;

  String _colorName(ProductDetail p, String value) {
    for (final c in p.card.colors) {
      if (c.hex.toLowerCase() == value.toLowerCase() && (c.name ?? '').isNotEmpty) return c.name!;
    }
    return value.startsWith('#') ? '' : value;
  }

  ProductVariant? _variant(ProductDetail p) {
    if (p.variants.isEmpty) return null;
    for (final v in p.variants) {
      if ((v.color ?? '') == (_color ?? '') && (v.size ?? '') == (_size ?? '')) return v;
    }
    return null;
  }

  bool _sizeSoldOut(ProductDetail p, String size) {
    if (!p.trackStock || p.variants.isEmpty) return false;
    final m = p.variants.where((v) => v.size == size && (_color == null || v.color == _color));
    return m.isNotEmpty && m.every((v) => v.stock <= 0);
  }

  bool _colorSoldOut(ProductDetail p, String color) {
    if (!p.trackStock || p.variants.isEmpty) return false;
    final m = p.variants.where((v) => v.color == color);
    return m.isNotEmpty && m.every((v) => v.stock <= 0);
  }

  Future<void> _add(ProductDetail p) async {
    final colors = _colors(p);
    final sizes = _sizes(p);
    final ok = (colors.isEmpty || _color != null) && (sizes.isEmpty || _size != null);
    if (!ok) {
      setState(() => _showErrors = true);
      return;
    }
    final variant = _variant(p);
    if (p.variants.isNotEmpty && variant == null) {
      setState(() => _showErrors = true);
      return;
    }
    final cart = context.read<CartState>();
    if (!cart.canAddFrom(widget.storeSlug)) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: const Text('سلة مختلفة'),
          content: const Text('السلة فيها منتجات من محل تاني. نفضّيها ونضيف المنتج ده؟'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
            FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('تأكيد')),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }
    cart.add(
      storeSlug: widget.storeSlug,
      storeName: widget.storeName,
      product: p.card,
      variantId: variant?.id,
      color: variant?.color ?? _color,
      size: variant?.size ?? _size,
      qty: _qty,
    );
    if (!mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    nav.pop();
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: const Text('اتضاف للسلة'),
        action: SnackBarAction(label: 'افتح السلة', onPressed: () => nav.push(MaterialPageRoute(builder: (_) => const CartScreen()))),
      ));
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom + MediaQuery.of(context).padding.bottom;
    return Container(
      decoration: const BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      padding: EdgeInsets.fromLTRB(20, 10, 20, 16 + bottom),
      child: FutureBuilder<ProductDetail>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) {
            return const SizedBox(height: 220, child: LoadingView());
          }
          if (snap.hasError) {
            return SizedBox(height: 300, child: ErrorView(message: errorText(snap.error), onRetry: () => setState(() => _future = _load())));
          }
          return _body(snap.requireData);
        },
      ),
    );
  }

  Widget _body(ProductDetail p) {
    final colors = _colors(p);
    final sizes = _sizes(p);
    final variant = _variant(p);
    final soldOutAll = p.trackStock && p.variants.isNotEmpty && p.variants.every((v) => v.stock <= 0);
    final maxQty = variant != null && p.trackStock ? variant.stock.clamp(1, CartState.maxQty).toInt() : CartState.maxQty;
    if (_qty > maxQty) _qty = maxQty;
    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: kLine, borderRadius: BorderRadius.circular(5)))),
          const SizedBox(height: 16),
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: SizedBox(width: 66, height: 80, child: NetImage(url: p.card.image?.url(preferred: 'sm'))),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.card.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5, height: 1.3)),
                    const SizedBox(height: 4),
                    Text(formatEgp(p.card.price), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: p.card.discount > 0 ? kSale : kNavy)),
                  ],
                ),
              ),
              IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(LucideIcons.x, color: kMuted)),
            ],
          ),
          if (colors.isNotEmpty) ...[
            const SizedBox(height: 18),
            Row(children: [
              const Text('اللون', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              if (_color != null && _colorName(p, _color!).isNotEmpty) Text('  ·  ${_colorName(p, _color!)}', style: const TextStyle(color: kMuted)),
              if (_showErrors && _color == null) const Text('  اختار لون', style: TextStyle(color: kSale, fontSize: 12.5, fontWeight: FontWeight.w700)),
            ]),
            const SizedBox(height: 10),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                for (final c in colors)
                  GestureDetector(
                    onTap: _colorSoldOut(p, c)
                        ? null
                        : () => setState(() {
                              _color = c;
                              if (_size != null && _sizeSoldOut(p, _size!)) _size = null;
                            }),
                    child: Opacity(
                      opacity: _colorSoldOut(p, c) ? 0.35 : 1,
                      child: Container(
                        width: 40,
                        height: 40,
                        padding: const EdgeInsets.all(3),
                        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _color == c ? kOrange : kLine, width: _color == c ? 2.5 : 1.5)),
                        child: DecoratedBox(
                          decoration: BoxDecoration(shape: BoxShape.circle, color: _hex(c) ?? kLine, border: Border.all(color: const Color(0x14000000))),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ],
          if (sizes.isNotEmpty) ...[
            const SizedBox(height: 18),
            Row(children: [
              const Text('المقاس', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              if (_size != null) Text('  ·  $_size', style: const TextStyle(color: kMuted)),
              if (_showErrors && _size == null) const Text('  اختار مقاس', style: TextStyle(color: kSale, fontSize: 12.5, fontWeight: FontWeight.w700)),
            ]),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in sizes)
                  GestureDetector(
                    onTap: _sizeSoldOut(p, s) ? null : () => setState(() => _size = s),
                    child: Container(
                      constraints: const BoxConstraints(minWidth: 50),
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: _size == s ? kNavy : Colors.white,
                        borderRadius: BorderRadius.circular(13),
                        border: Border.all(color: _size == s ? kNavy : kLine, width: 1.5),
                      ),
                      child: Text(
                        s,
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          color: _size == s ? Colors.white : (_sizeSoldOut(p, s) ? const Color(0xFFA3ACB9) : kNavy),
                          decoration: _sizeSoldOut(p, s) ? TextDecoration.lineThrough : null,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 18),
          Row(
            children: [
              Container(
                decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14)),
                child: Row(
                  children: [
                    IconButton(onPressed: _qty > 1 ? () => setState(() => _qty--) : null, icon: const Icon(LucideIcons.minus, size: 18, color: kNavy)),
                    SizedBox(width: 26, child: Text('$_qty', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
                    IconButton(onPressed: _qty < maxQty ? () => setState(() => _qty++) : null, icon: const Icon(LucideIcons.plus, size: 18, color: kNavy)),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: SizedBox(
                  height: 54,
                  child: FilledButton.icon(
                    onPressed: soldOutAll ? null : () => _add(p),
                    style: FilledButton.styleFrom(
                      backgroundColor: kOrange,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      textStyle: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
                    ),
                    icon: const Icon(LucideIcons.shoppingBag, size: 19),
                    label: Text(soldOutAll ? 'نفدت الكمية' : 'أضف للسلة'),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
