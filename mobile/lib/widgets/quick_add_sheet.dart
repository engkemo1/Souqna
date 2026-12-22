import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../screens/cart_screen.dart';
import '../screens/product_screen.dart';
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

  String? _pickedColorName(ProductDetail p, ProductVariant? variant) {
    final c = variant?.color ?? _color;
    if (c == null) return null;
    final n = _colorName(p, c);
    return n.isEmpty ? null : n;
  }

  String? _colorThumb(ProductDetail p, String? color) {
    if (color == null || color.isEmpty) return null;
    for (final m in p.media) {
      if ((m.colorHex ?? '').toUpperCase() == color.toUpperCase()) return m.url(preferred: 'thumb');
    }
    return null;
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
    cart.add(
      storeSlug: widget.storeSlug,
      storeName: widget.storeName,
      product: p.card,
      variantId: variant?.id,
      color: variant?.color ?? _color,
      colorName: _pickedColorName(p, variant),
      size: variant?.size ?? _size,
      image: _colorThumb(p, variant?.color ?? _color),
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
      padding: EdgeInsets.fromLTRB(18, 10, 18, 14 + bottom),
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
    final maxH = MediaQuery.of(context).size.height * 0.86;
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: maxH),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: kLine, borderRadius: BorderRadius.circular(5)))),
          const SizedBox(height: 12),
          // Everything the shopper chooses scrolls; the quantity and the button below it never move.
          Flexible(
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: SizedBox(width: 58, height: 72, child: NetImage(url: p.card.image?.url(preferred: 'sm'))),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(p.card.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15, height: 1.3)),
                            if (widget.storeName.isNotEmpty) Text(widget.storeName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
                            const SizedBox(height: 2),
                            Wrap(
                              crossAxisAlignment: WrapCrossAlignment.center,
                              spacing: 8,
                              children: [
                                Text(formatEgp(p.card.price), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, color: p.card.discount > 0 ? kSale : kNavy)),
                                if (p.card.compareAt != null) Text(formatEgp(p.card.compareAt!), style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 12)),
                                if (p.card.discount > 0)
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                    decoration: BoxDecoration(color: kSale, borderRadius: BorderRadius.circular(6)),
                                    child: Text('-${p.card.discount}%', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)),
                                  ),
                              ],
                            ),
                            InkWell(
                              onTap: () {
                                final nav = Navigator.of(context);
                                nav.pop();
                                nav.push(MaterialPageRoute(builder: (_) => ProductScreen(storeSlug: widget.storeSlug, storeName: widget.storeName, productSlug: p.card.slug)));
                              },
                              child: const Padding(
                                padding: EdgeInsets.symmetric(vertical: 4),
                                child: Text('تفاصيل المنتج ›', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 12.5)),
                              ),
                            ),
                          ],
                        ),
                      ),
                      InkResponse(onTap: () => Navigator.pop(context), radius: 22, child: const Padding(padding: EdgeInsets.all(6), child: Icon(LucideIcons.x, color: kMuted, size: 20))),
                    ],
                  ),
                  if (colors.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Row(children: [
                      const Text('اللون', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14)),
                      if (_color != null && _colorName(p, _color!).isNotEmpty) Text('  ·  ${_colorName(p, _color!)}', style: const TextStyle(color: kMuted, fontSize: 13)),
                    ]),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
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
                                width: 36,
                                height: 36,
                                padding: const EdgeInsets.all(3),
                                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _color == c ? kOrange : kLine, width: _color == c ? 2.5 : 1.5)),
                                child: DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: _hex(c) ?? kLine, border: Border.all(color: const Color(0x14000000)))),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                  if (sizes.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Row(children: [
                      const Text('المقاس', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14)),
                      if (_size != null) Text('  ·  $_size', style: const TextStyle(color: kMuted, fontSize: 13)),
                    ]),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        for (final s in sizes)
                          GestureDetector(
                            onTap: _sizeSoldOut(p, s) ? null : () => setState(() => _size = s),
                            child: Container(
                              constraints: const BoxConstraints(minWidth: 44, minHeight: 36),
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: _size == s ? kNavy : Colors.white,
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(color: _size == s ? kNavy : kLine, width: 1.4),
                              ),
                              child: Text(
                                s,
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13.5,
                                  color: _size == s ? Colors.white : (_sizeSoldOut(p, s) ? const Color(0xFFA3ACB9) : kNavy),
                                  decoration: _sizeSoldOut(p, s) ? TextDecoration.lineThrough : null,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 12),
                  _note(p, colors, sizes, variant, soldOutAll),
                ],
              ),
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Container(
                decoration: BoxDecoration(color: kBg, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _QtyButton(icon: LucideIcons.minus, onTap: _qty > 1 ? () => setState(() => _qty--) : null),
                    SizedBox(width: 28, child: Text('$_qty', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
                    _QtyButton(icon: LucideIcons.plus, onTap: _qty < maxQty ? () => setState(() => _qty++) : null),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: SizedBox(
                  height: 52,
                  child: FilledButton(
                    onPressed: soldOutAll ? null : () => _add(p),
                    style: FilledButton.styleFrom(
                      backgroundColor: kOrange,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        const Icon(LucideIcons.shoppingBag, size: 18),
                        const SizedBox(width: 8),
                        Text(soldOutAll ? 'نفدت الكمية' : 'أضف للسلة', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5)),
                        if (!soldOutAll) ...[
                          const SizedBox(width: 8),
                          Text('· ${formatEgp(p.card.price * _qty)}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                        ],
                      ]),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// One clear line above the button: what is missing, how many are left, or that it is sold out.
  Widget _note(ProductDetail p, List<String> colors, List<String> sizes, ProductVariant? variant, bool soldOutAll) {
    String? text;
    var bad = false;
    if (soldOutAll) {
      text = 'المنتج ده خلص';
      bad = true;
    } else if ((colors.isNotEmpty && _color == null) || (sizes.isNotEmpty && _size == null)) {
      final need = [if (colors.isNotEmpty && _color == null) 'اللون', if (sizes.isNotEmpty && _size == null) 'المقاس'].join(' و');
      text = 'اختار $need الأول';
      bad = _showErrors;
    } else if (p.variants.isNotEmpty && variant == null) {
      text = 'الاختيار ده مش متاح، جرّب لون أو مقاس تاني';
      bad = true;
    } else if (variant != null && p.trackStock && variant.stock > 0 && variant.stock <= 5) {
      text = 'متبقي ${variant.stock} قطع بس';
    }
    if (text == null) return const SizedBox.shrink();
    final color = bad ? kSale : kOrangeInk;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 4),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(12)),
      child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 13)),
    );
  }
}

class _QtyButton extends StatelessWidget {
  const _QtyButton({required this.icon, required this.onTap});

  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => InkResponse(
        onTap: onTap,
        radius: 22,
        child: SizedBox(width: 38, height: 52, child: Icon(icon, size: 18, color: onTap == null ? const Color(0xFFB8C0CC) : kNavy)),
      );
}
