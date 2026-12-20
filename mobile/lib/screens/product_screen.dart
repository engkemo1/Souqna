import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../state/cart.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/net_image.dart';
import 'store_screen.dart';

/// Product page: photos, colour and size choice, quantity, add to basket.
class ProductScreen extends StatefulWidget {
  const ProductScreen({
    super.key,
    required this.storeSlug,
    required this.storeName,
    required this.productSlug,
  });

  final String storeSlug;
  final String storeName;
  final String productSlug;

  @override
  State<ProductScreen> createState() => _ProductScreenState();
}

class _ProductScreenState extends State<ProductScreen> {
  late Future<ProductDetail> _future;
  String? _color;
  String? _size;
  int _qty = 1;
  int _photo = 0;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<ProductDetail> _load() =>
      context.read<Repository>().product(widget.storeSlug, widget.productSlug);

  void _retry() => setState(() => _future = _load());

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.storeName), actions: [
        FutureBuilder<ProductDetail>(
          future: _future,
          builder: (context, snap) {
            if (!snap.hasData) return const SizedBox.shrink();
            final card = snap.data!.card;
            final fav = context.select<FavoritesState, bool>((f) => f.isFavorite(card.id));
            return IconButton(
              tooltip: 'المفضلة',
              onPressed: () => context.read<FavoritesState>().toggle(card),
              icon: Icon(fav ? Icons.favorite : Icons.favorite_border, color: fav ? kSale : null),
            );
          },
        ),
        const CartButton(),
      ]),
      body: FutureBuilder<ProductDetail>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) return const LoadingView();
          if (snapshot.hasError) {
            return ErrorView(message: errorText(snapshot.error), onRetry: _retry);
          }
          return _body(snapshot.requireData);
        },
      ),
    );
  }

  List<String> _colorOptions(ProductDetail p) {
    final values = p.variants.isNotEmpty
        ? p.variants.map((v) => v.color).whereType<String>()
        : p.card.colors.map((c) => c.hex);
    return values.toSet().toList();
  }

  List<String> _sizeOptions(ProductDetail p) {
    if (p.variants.isNotEmpty) {
      return p.variants.map((v) => v.size).whereType<String>().toSet().toList();
    }
    return p.sizes;
  }

  /// The variant matching the chosen colour and size, if the product has variants.
  ProductVariant? _selectedVariant(ProductDetail p) {
    if (p.variants.isEmpty) return null;
    for (final v in p.variants) {
      if ((v.color ?? '') == (_color ?? '') && (v.size ?? '') == (_size ?? '')) return v;
    }
    return null;
  }

  Widget _body(ProductDetail p) {
    final colors = _colorOptions(p);
    final sizes = _sizeOptions(p);
    final variant = _selectedVariant(p);
    final needsColor = colors.isNotEmpty;
    final needsSize = sizes.isNotEmpty;
    final selectionOk = (!needsColor || _color != null) && (!needsSize || _size != null);
    final availableStock = variant != null && p.trackStock ? variant.stock : null;
    final soldOut = p.card.isOutOfStock || (availableStock != null && availableStock <= 0);
    final maxQty = availableStock != null
        ? availableStock.clamp(1, CartState.maxQty).toInt()
        : CartState.maxQty;
    final canAdd = selectionOk && !soldOut && _qty <= maxQty;

    final photos = p.media.isNotEmpty
        ? p.media
        : [if (p.card.image != null) p.card.image!];

    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: EdgeInsets.zero,
            children: [
              AspectRatio(
                aspectRatio: 4 / 5,
                child: photos.isEmpty
                    ? const NetImage(url: null)
                    : Stack(
                        children: [
                          PageView.builder(
                            itemCount: photos.length,
                            onPageChanged: (i) => setState(() => _photo = i),
                            itemBuilder: (_, i) => NetImage(url: photos[i].url(preferred: 'lg')),
                          ),
                          if (photos.length > 1)
                            Positioned(
                              bottom: 10,
                              left: 0,
                              right: 0,
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  for (var i = 0; i < photos.length; i++)
                                    Container(
                                      width: 7,
                                      height: 7,
                                      margin: const EdgeInsets.symmetric(horizontal: 3),
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: i == _photo ? kOrange : Colors.white70,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                        ],
                      ),
              ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      p.card.name.pick(),
                      style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          formatEgp(p.card.price),
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                        ),
                        if (p.card.compareAt != null)
                          Text(
                            formatEgp(p.card.compareAt!),
                            style: const TextStyle(
                              color: kMuted,
                              decoration: TextDecoration.lineThrough,
                            ),
                          ),
                        if (p.card.discount > 0)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(color: kSale, borderRadius: BorderRadius.circular(8)),
                            child: Text(
                              '-${p.card.discount}%',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12),
                            ),
                          ),
                      ],
                    ),
                    if (p.card.rating != null && p.card.ratingCount > 0) ...[
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          const Icon(Icons.star_rounded, color: kOrange, size: 18),
                          const SizedBox(width: 2),
                          Text(
                            '${p.card.rating!.toStringAsFixed(1)} (${p.card.ratingCount})',
                            style: const TextStyle(color: kMuted, fontSize: 13),
                          ),
                        ],
                      ),
                    ],
                    const SizedBox(height: 12),
                    InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => StoreScreen(slug: widget.storeSlug, fallbackName: widget.storeName),
                        ),
                      ),
                      child: Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: kLine),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.storefront_outlined, color: kOrange),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                'بيع وتوصيل: ${widget.storeName}',
                                style: const TextStyle(fontWeight: FontWeight.w600, color: kNavy),
                              ),
                            ),
                            const Icon(Icons.chevron_left, color: kMuted),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: const [
                        Icon(Icons.payments_outlined, size: 18, color: kMuted),
                        SizedBox(width: 6),
                        Text('الدفع عند الاستلام · ادفع بعد ما تجرّب', style: TextStyle(color: kMuted, fontSize: 12.5)),
                      ],
                    ),
                    if (soldOut) ...[
                      const SizedBox(height: 8),
                      const Text('نفدت الكمية', style: TextStyle(color: kSale)),
                    ],
                    if (colors.isNotEmpty) ...[
                      const SizedBox(height: 20),
                      const Text('اللون', style: TextStyle(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          for (final c in colors)
                            _ColorOption(
                              value: c,
                              selected: _color == c,
                              onTap: () => setState(() => _color = c),
                            ),
                        ],
                      ),
                    ],
                    if (sizes.isNotEmpty) ...[
                      const SizedBox(height: 20),
                      const Text('المقاس', style: TextStyle(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final s in sizes)
                            ChoiceChip(
                              label: Text(s),
                              selected: _size == s,
                              selectedColor: kInk,
                              labelStyle: TextStyle(color: _size == s ? Colors.white : kInk),
                              backgroundColor: Colors.white,
                              side: const BorderSide(color: kLine),
                              onSelected: (_) => setState(() => _size = s),
                            ),
                        ],
                      ),
                    ],
                    const SizedBox(height: 20),
                    Row(
                      children: [
                        const Text('الكمية', style: TextStyle(fontWeight: FontWeight.w700)),
                        const Spacer(),
                        IconButton(
                          tooltip: 'قلل',
                          onPressed: _qty > 1 ? () => setState(() => _qty--) : null,
                          icon: const Icon(Icons.remove_circle_outline),
                        ),
                        Text('$_qty', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                        IconButton(
                          tooltip: 'زوّد',
                          onPressed: _qty < maxQty ? () => setState(() => _qty++) : null,
                          icon: const Icon(Icons.add_circle_outline),
                        ),
                      ],
                    ),
                    if (p.description.pick().isNotEmpty) ...[
                      const SizedBox(height: 16),
                      Text(p.description.pick(), style: const TextStyle(height: 1.5)),
                    ],
                    if (p.material != null && p.material!.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Text('الخامة: ${p.material}', style: const TextStyle(color: kMuted)),
                    ],
                    if (p.care != null && p.care!.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text('العناية: ${p.care}', style: const TextStyle(color: kMuted)),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        Material(
          color: Colors.white,
          elevation: 10,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
              child: Row(
                children: [
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('السعر', style: TextStyle(color: kMuted, fontSize: 12)),
                      Text(
                        formatEgp(p.card.price * _qty),
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy),
                      ),
                    ],
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: FilledButton(
                      onPressed: canAdd ? () => _add(p, variant) : null,
                      child: Text(_buttonLabel(soldOut, selectionOk, needsColor, needsSize)),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  String _buttonLabel(bool soldOut, bool selectionOk, bool needsColor, bool needsSize) {
    if (soldOut) return 'نفدت الكمية';
    if (!selectionOk) {
      if (needsColor && _color == null) return 'اختار اللون';
      return 'اختار المقاس';
    }
    return 'أضف للسلة';
  }

  Future<void> _add(ProductDetail p, ProductVariant? variant) async {
    final cart = context.read<CartState>();
    if (!cart.canAddFrom(widget.storeSlug)) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('سلة مختلفة'),
          content: const Text('السلة فيها منتجات من محل تاني. نفضّيها ونضيف المنتج ده؟'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('لا'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('تأكيد'),
            ),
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
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(content: Text('اتضاف للسلة')));
  }
}

/// Colour swatch when the value is a hex colour, otherwise a text chip.
class _ColorOption extends StatelessWidget {
  const _ColorOption({required this.value, required this.selected, required this.onTap});

  final String value;
  final bool selected;
  final VoidCallback onTap;

  Color? get _swatch {
    final hex = value.replaceFirst('#', '');
    if (hex.length != 6) return null;
    final parsed = int.tryParse(hex, radix: 16);
    return parsed == null ? null : Color(0xFF000000 | parsed);
  }

  @override
  Widget build(BuildContext context) {
    final swatch = _swatch;
    return GestureDetector(
      onTap: onTap,
      child: swatch != null
          ? Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: swatch,
                shape: BoxShape.circle,
                border: Border.all(
                  color: selected ? kOrange : Colors.black12,
                  width: selected ? 3 : 1,
                ),
              ),
            )
          : Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: selected ? kInk : Colors.white,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                value,
                style: TextStyle(color: selected ? Colors.white : kInk),
              ),
            ),
    );
  }
}
