import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../config/contact.dart';
import '../widgets/personal_shelves.dart' show rememberViewed;
import '../data/repository.dart';
import '../models/product.dart';
import '../state/cart.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/net_image.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';
import '../widgets/similar_shelf.dart';
import '../widgets/watch_tile.dart';
import 'cart_screen.dart';
import 'store_screen.dart';

const _site = 'https://twistegy.com';

/// Product page: big gallery, price, colour and size, trust points, details, reviews,
/// related products, and a sticky buy bar.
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
  Future<ReviewSummary>? _reviews;
  final _scroll = ScrollController();
  final _pickKey = GlobalKey();
  final _reviewsKey = GlobalKey();
  final _gallery = PageController();
  String? _color;
  String? _size;
  int _qty = 1;
  int _photo = 0;
  bool _showErrors = false;
  final _collapsed = ValueNotifier<bool>(false);

  @override
  void initState() {
    super.initState();
    _future = _load();
    _reviews = context.read<Repository>().reviews(widget.storeSlug, widget.productSlug);
    _scroll.addListener(() {
      final v = _scroll.hasClients && _scroll.offset > 330;
      if (v != _collapsed.value) _collapsed.value = v;
    });
  }

  @override
  void dispose() {
    _scroll.dispose();
    _collapsed.dispose();
    _gallery.dispose();
    super.dispose();
  }

  Future<ProductDetail> _load() async {
    final d = await context.read<Repository>().product(widget.storeSlug, widget.productSlug);
    rememberViewed(d.card);
    return d;
  }

  void _retry() => setState(() => _future = _load());

  // ---- selection helpers -------------------------------------------------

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

  String _colorName(ProductDetail p, String value) {
    for (final c in p.card.colors) {
      if (c.hex.toLowerCase() == value.toLowerCase() && (c.name ?? '').isNotEmpty) return c.name!;
    }
    return value.startsWith('#') ? '' : value;
  }

  ProductVariant? _selectedVariant(ProductDetail p) {
    if (p.variants.isEmpty) return null;
    for (final v in p.variants) {
      if ((v.color ?? '') == (_color ?? '') && (v.size ?? '') == (_size ?? '')) return v;
    }
    return null;
  }

  /// Is this size sold out in the colour chosen so far?
  bool _sizeSoldOut(ProductDetail p, String size) {
    if (!p.trackStock || p.variants.isEmpty) return false;
    final matching = p.variants.where((v) => v.size == size && (_color == null || v.color == _color));
    return matching.isNotEmpty && matching.every((v) => v.stock <= 0);
  }

  bool _colorSoldOut(ProductDetail p, String color) {
    if (!p.trackStock || p.variants.isEmpty) return false;
    final matching = p.variants.where((v) => v.color == color);
    return matching.isNotEmpty && matching.every((v) => v.stock <= 0);
  }

  void _scrollTo(GlobalKey key) {
    final ctx = key.currentContext;
    if (ctx != null) {
      Scrollable.ensureVisible(ctx, duration: const Duration(milliseconds: 350), curve: Curves.easeOut, alignment: 0.1);
    }
  }

  void _share(ProductDetail p) {
    Clipboard.setData(ClipboardData(text: '$_site/s/${widget.storeSlug}/p/${widget.productSlug}'));
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(content: Text('اتنسخ رابط المنتج، ابعته لأي حد')));
  }

  /// The shop's photo tagged with this colour (small size), or null.
  String? _colorPhoto(ProductDetail p, String color) {
    for (final m in p.media) {
      if ((m.colorHex ?? '').toUpperCase() == color.toUpperCase()) return m.url(preferred: 'sm');
    }
    return null;
  }

  /// Thumbnail of the photo tagged with [color], for the basket line.
  String? _colorThumb(ProductDetail p, String? color) {
    if (color == null || color.isEmpty) return null;
    for (final m in p.media) {
      if ((m.colorHex ?? '').toUpperCase() == color.toUpperCase()) return m.url(preferred: 'thumb');
    }
    return null;
  }

  /// Slides the gallery to the first photo the shop tagged with this colour.
  void _showColorPhoto(ProductDetail p, String color) {
    final photos = p.media.isNotEmpty ? p.media : [if (p.card.image != null) p.card.image!];
    var index = -1;
    var shown = 0;
    for (final m in photos) {
      if ((m.url(preferred: 'lg') ?? '').isEmpty) continue;
      if ((m.colorHex ?? '').toUpperCase() == color.toUpperCase()) {
        index = shown;
        break;
      }
      shown++;
    }
    if (index >= 0 && _gallery.hasClients) {
      _gallery.animateToPage(index, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    }
  }

  void _openGallery(List<String> urls, int start) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => _FullGallery(urls: urls, start: start)));
  }

  // ---- build -------------------------------------------------------------

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ProductDetail>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return Scaffold(appBar: brandAppBar(title: Text(widget.storeName)), body: const LoadingView());
        }
        if (snapshot.hasError) {
          return Scaffold(
            appBar: brandAppBar(title: Text(widget.storeName)),
            body: ErrorView(message: errorText(snapshot.error), onRetry: _retry),
          );
        }
        return _page(snapshot.requireData);
      },
    );
  }

  Widget _page(ProductDetail p) {
    final colors = _colorOptions(p);
    final sizes = _sizeOptions(p);
    final variant = _selectedVariant(p);
    final needsColor = colors.isNotEmpty;
    final needsSize = sizes.isNotEmpty;
    final selectionOk = (!needsColor || _color != null) && (!needsSize || _size != null);
    final availableStock = variant != null && p.trackStock ? variant.stock : null;
    final soldOut = p.card.isOutOfStock || (availableStock != null && availableStock <= 0 && selectionOk);
    final maxQty = availableStock != null && availableStock > 0
        ? availableStock.clamp(1, CartState.maxQty).toInt()
        : CartState.maxQty;
    final qty = _qty.clamp(1, maxQty).toInt();
    final photos = p.media.isNotEmpty ? p.media : [if (p.card.image != null) p.card.image!];
    final urls = [for (final m in photos) m.url(preferred: 'lg') ?? ''].where((u) => u.isNotEmpty).toList();
    final saved = p.card.compareAt != null ? (p.card.compareAt! - p.card.price) : 0;
    final fav = context.select<FavoritesState, bool>((f) => f.isFavorite(p.card.id));
    final cartCount = context.watch<CartState>().count;
    final top = MediaQuery.of(context).padding.top;

    return Scaffold(
      backgroundColor: kBg,
      body: Stack(
        children: [
          ListView(
            controller: _scroll,
            padding: EdgeInsets.zero,
            children: [
              _gallerySection(p, photos.length, urls),
              Container(
                margin: const EdgeInsets.fromLTRB(12, 12, 12, 0),
                decoration: _cardBox,
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        if (p.card.discount > 0) _Pill('خصم ${p.card.discount}%', kSale, Colors.white),
                        if (p.card.isNew) const _Pill('جديد', kNavy, Colors.white),
                        if (p.categoryName != null && p.categoryName!.isNotEmpty)
                          Text(p.categoryName!, style: const TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w600)),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      p.card.name.pick(),
                      style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, height: 1.35, color: kNavy),
                    ),
                    const SizedBox(height: 6),
                    InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => StoreScreen(slug: widget.storeSlug, fallbackName: widget.storeName),
                        ),
                      ),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
                        child: Row(
                          children: [
                            Container(
                              width: 34,
                              height: 34,
                              decoration: const BoxDecoration(color: kNavy, shape: BoxShape.circle),
                              child: const Icon(LucideIcons.store, size: 17, color: Colors.white),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(widget.storeName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontWeight: FontWeight.w800, fontSize: 14)),
                                  const Text('الشحن والتحصيل من تويست', style: TextStyle(color: kMuted, fontSize: 11.5)),
                                ],
                              ),
                            ),
                            const Text('زيارة المحل', style: TextStyle(color: Color(0xFFB03A00), fontWeight: FontWeight.w700, fontSize: 12.5)),
                            const Icon(LucideIcons.chevronLeft, size: 17, color: Color(0xFFB03A00)),
                          ],
                        ),
                      ),
                    ),
                    if (p.card.rating != null && p.card.ratingCount > 0) ...[
                      const SizedBox(height: 8),
                      InkWell(
                        onTap: () => _scrollTo(_reviewsKey),
                        child: Row(
                          children: [
                            for (var i = 1; i <= 5; i++)
                              Icon(
                                i <= p.card.rating!.round() ? Icons.star_rounded : Icons.star_outline_rounded,
                                color: const Color(0xFFF5A623),
                                size: 20,
                              ),
                            const SizedBox(width: 6),
                            Text(p.card.rating!.toStringAsFixed(1), style: const TextStyle(fontWeight: FontWeight.w800)),
                            Text('  ·  ${p.card.ratingCount} تقييم', style: const TextStyle(color: kMuted, fontSize: 13)),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 14),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          formatEgp(p.card.price),
                          style: TextStyle(
                            fontSize: 26,
                            fontWeight: FontWeight.w900,
                            color: p.card.discount > 0 ? kSale : kNavy,
                          ),
                        ),
                        if (p.card.compareAt != null) ...[
                          const SizedBox(width: 10),
                          Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Text(
                              formatEgp(p.card.compareAt!),
                              style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 15),
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (saved > 0)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text('وفّرت ${formatEgp(saved)}', style: const TextStyle(color: kOk, fontWeight: FontWeight.w700, fontSize: 13)),
                      ),
                  ],
                ),
              ),
              // colour + size + quantity
              Container(
                key: _pickKey,
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                decoration: _cardBox,
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (needsColor) ...[
                      Row(
                        children: [
                          const Text('اللون', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
                          if (_color != null && _colorName(p, _color!).isNotEmpty)
                            Text('  ·  ${_colorName(p, _color!)}', style: const TextStyle(color: kMuted)),
                          if (_showErrors && _color == null)
                            const Text('  ·  اختار لون', style: TextStyle(color: kSale, fontWeight: FontWeight.w700)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 12,
                        runSpacing: 12,
                        children: [
                          for (final c in colors)
                            _ColorOption(
                              value: c,
                              selected: _color == c,
                              soldOut: _colorSoldOut(p, c),
                              photoUrl: _colorPhoto(p, c),
                              onTap: () {
                                setState(() {
                                  _color = c;
                                  if (_size != null && _sizeSoldOut(p, _size!)) _size = null;
                                });
                                _showColorPhoto(p, c);
                              },
                            ),
                        ],
                      ),
                      const SizedBox(height: 18),
                    ],
                    if (needsSize) ...[
                      Row(
                        children: [
                          const Text('المقاس', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
                          if (_size != null) Text('  ·  $_size', style: const TextStyle(color: kMuted)),
                          if (_showErrors && _size == null)
                            const Text('  ·  اختار مقاس', style: TextStyle(color: kSale, fontWeight: FontWeight.w700)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final s in sizes)
                            _SizeOption(
                              label: s,
                              selected: _size == s,
                              soldOut: _sizeSoldOut(p, s),
                              onTap: () => setState(() => _size = s),
                            ),
                        ],
                      ),
                      const SizedBox(height: 6),
                    ],
                    if (availableStock != null && availableStock > 0 && availableStock <= 5)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Row(
                          children: [
                            const Icon(Icons.local_fire_department_rounded, color: Color(0xFFB45309), size: 18),
                            const SizedBox(width: 4),
                            Text(
                              availableStock == 1 ? 'متبقي قطعة واحدة بس' : 'متبقي $availableStock قطع بس',
                              style: const TextStyle(color: Color(0xFFB45309), fontWeight: FontWeight.w800, fontSize: 13),
                            ),
                          ],
                        ),
                      ),
                    if (soldOut)
                      const Padding(
                        padding: EdgeInsets.only(top: 8),
                        child: Text('نفدت الكمية', style: TextStyle(color: kSale, fontWeight: FontWeight.w800)),
                      ),
                  ],
                ),
              ),
              // price-drop / back-in-stock alert
              Container(
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                decoration: _cardBox,
                child: Material(
                  type: MaterialType.transparency,
                  child: WatchTile(productId: p.card.id, soldOut: p.card.isOutOfStock),
                ),
              ),
              // trust points
              Container(
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                decoration: _cardBox,
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    const _Trust(LucideIcons.banknote, 'الدفع عند الاستلام', kOk, Color(0xFFEAF7EF)),
                    const SizedBox(height: 8),
                    const _Trust(LucideIcons.shirt, 'قيس وعاين مع المندوب قبل ما تدفع', kOk, Color(0xFFEAF7EF)),
                    const SizedBox(height: 8),
                    _Trust(
                      p.noReturn ? LucideIcons.ban : LucideIcons.refreshCw,
                      p.noReturn ? 'المنتج ده مش بيرجع' : 'استبدال حسب سياسة المحل',
                      kNavy,
                      kSurface,
                    ),
                    const SizedBox(height: 8),
                    const _Trust(LucideIcons.truck, 'توصيل لباب البيت من تويست', kNavy, kSurface),
                  ],
                ),
              ),
              // details
              Container(
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                decoration: _cardBox,
                clipBehavior: Clip.antiAlias,
                child: Column(
                  children: [
                    if (p.description.pick().trim().isNotEmpty)
                      _Fold(title: 'الوصف', open: true, child: Text(p.description.pick(), style: const TextStyle(height: 1.7))),
                    if ((p.material ?? '').isNotEmpty || (p.care ?? '').isNotEmpty)
                      _Fold(
                        title: 'الخامة والعناية',
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if ((p.material ?? '').isNotEmpty) Text('الخامة: ${p.material}', style: const TextStyle(height: 1.7)),
                            if ((p.care ?? '').isNotEmpty) Text('العناية: ${p.care}', style: const TextStyle(height: 1.7)),
                          ],
                        ),
                      ),
                    _Fold(
                      title: 'التفاصيل',
                      child: Column(
                        children: [
                          if (p.categoryName != null && p.categoryName!.isNotEmpty) _Spec('القسم', p.categoryName!),
                          if (sizes.isNotEmpty) _Spec('المقاسات', sizes.join(' · ')),
                          if (colors.isNotEmpty)
                            _Spec('الألوان', colors.map((c) => _colorName(p, c)).where((n) => n.isNotEmpty).join(' · ')),
                          _Spec('البائع', widget.storeName),
                        ],
                      ),
                    ),
                    const _Fold(
                      title: 'الشحن والدفع',
                      child: Text(
                        'بنوصّلك لحد باب البيت والدفع كاش عند الاستلام بعد ما تجرّب وتعاين المنتج مع المندوب. لو في أي مشكلة كلّمنا على واتساب ونحلها.',
                        style: TextStyle(height: 1.7),
                      ),
                    ),
                  ],
                ),
              ),
              // ask about this product on WhatsApp
              Container(
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                decoration: _cardBox,
                child: InkWell(
                  borderRadius: BorderRadius.circular(20),
                  onTap: () => openAppLink(
                    context,
                    Contact.whatsappLink('أهلاً، عندي سؤال عن المنتج: ${p.card.name.pick()}\n$_site/s/${widget.storeSlug}/p/${widget.productSlug}'),
                    external: true,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      children: [
                        Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(color: const Color(0xFFE8F8EE), borderRadius: BorderRadius.circular(14)),
                          child: const Icon(LucideIcons.messageCircle, color: Color(0xFF128C4A), size: 21),
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('عندك سؤال عن المنتج؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                              Text('اسأل عن المقاس أو الخامة على واتساب', style: TextStyle(color: kMuted, fontSize: 12.5)),
                            ],
                          ),
                        ),
                        const Icon(LucideIcons.chevronLeft, color: kMuted, size: 18),
                      ],
                    ),
                  ),
                ),
              ),
              // reviews
              Container(key: _reviewsKey, margin: const EdgeInsets.fromLTRB(12, 10, 12, 0), decoration: _cardBox, clipBehavior: Clip.antiAlias, child: _reviewsSection()),
              if (p.related.isNotEmpty) ...[
                const SectionHeader(title: 'ممكن يعجبك كمان'),
                SizedBox(
                  height: productTileHeight(context, 150),
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    itemCount: p.related.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 12),
                    itemBuilder: (context, i) => SizedBox(
                      width: 150,
                      child: ProductTile(
                        product: p.related[i],
                        storeSlug: widget.storeSlug,
                        storeName: widget.storeName,
                        onTap: () => openProduct(
                          context,
                          p.related[i],
                          storeSlug: widget.storeSlug,
                          storeName: widget.storeName,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
              SimilarShelf(title: 'منتجات شبهه من محلات تانية', ids: [p.card.id], notStore: widget.storeSlug),
              const SizedBox(height: 28),
            ],
          ),
          // floating round buttons over the photo
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: ValueListenableBuilder<bool>(
              valueListenable: _collapsed,
              builder: (context, collapsed, _) => AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                padding: EdgeInsets.fromLTRB(12, top + 8, 12, 8),
                decoration: BoxDecoration(
                  color: collapsed ? Colors.white : Colors.transparent,
                  boxShadow: collapsed ? const [BoxShadow(color: Color(0x1A03244D), blurRadius: 14, offset: Offset(0, 3))] : null,
                ),
                child: Row(
                  children: [
                    _RoundBtn(icon: LucideIcons.arrowRight, onTap: () => Navigator.of(context).maybePop()),
                    Expanded(
                      child: AnimatedOpacity(
                        duration: const Duration(milliseconds: 200),
                        opacity: collapsed ? 1 : 0,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                          child: Text(p.card.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15)),
                        ),
                      ),
                    ),
                    _RoundBtn(icon: LucideIcons.share2, onTap: () => _share(p)),
                    const SizedBox(width: 8),
                    _RoundBtn(
                      icon: LucideIcons.heart,
                      color: fav ? kSale : kNavy,
                      onTap: () => context.read<FavoritesState>().toggle(p.card, storeSlug: widget.storeSlug, storeName: widget.storeName),
                    ),
                    const SizedBox(width: 8),
                    _RoundBtn(
                      icon: LucideIcons.shoppingBag,
                      badge: cartCount,
                      onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CartScreen())),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: _buyBar(p, variant, selectionOk, soldOut, qty, maxQty, needsColor, needsSize, availableStock),
    );
  }

  Widget _gallerySection(ProductDetail p, int count, List<String> urls) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
        boxShadow: [BoxShadow(color: Color(0x1203244D), blurRadius: 16, offset: Offset(0, 6))],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.62),
            child: AspectRatio(
            aspectRatio: 4 / 5,
            child: urls.isEmpty
                ? const NetImage(url: null)
                : Stack(
                    fit: StackFit.expand,
                    children: [
                      PageView.builder(
                        controller: _gallery,
                        itemCount: urls.length,
                        onPageChanged: (i) => setState(() => _photo = i),
                        itemBuilder: (_, i) => GestureDetector(
                          onTap: () => _openGallery(urls, i),
                          child: NetImage(url: urls[i]),
                        ),
                      ),
                      if (urls.length > 1)
                        Positioned(
                          bottom: 14,
                          left: 0,
                          right: 0,
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              for (var i = 0; i < urls.length && i < 8; i++)
                                AnimatedContainer(
                                  duration: const Duration(milliseconds: 200),
                                  margin: const EdgeInsets.symmetric(horizontal: 3),
                                  width: i == _photo ? 20 : 7,
                                  height: 7,
                                  decoration: BoxDecoration(
                                    color: i == _photo ? kOrange : Colors.white,
                                    borderRadius: BorderRadius.circular(4),
                                    boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 4)],
                                  ),
                                ),
                            ],
                          ),
                        ),
                      if (urls.length > 1)
                        Positioned(
                          bottom: 12,
                          right: 14,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                            decoration: BoxDecoration(color: const Color(0x99000000), borderRadius: BorderRadius.circular(12)),
                            child: Text('${_photo + 1}/${urls.length}', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                          ),
                        ),
                      if (p.card.discount > 0)
                        Positioned(
                          top: MediaQuery.of(context).padding.top + 60,
                          right: 14,
                          child: _Pill('خصم ${p.card.discount}%', kSale, Colors.white),
                        ),
                    ],
                  ),
            ),
          ),
          if (urls.length > 1)
            SizedBox(
              height: 70,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                itemCount: urls.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (_, i) => GestureDetector(
                  onTap: () => _gallery.animateToPage(i, duration: const Duration(milliseconds: 250), curve: Curves.easeOut),
                  child: Container(
                    width: 54,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: i == _photo ? kOrange : kLine, width: i == _photo ? 2 : 1),
                    ),
                    child: ClipRRect(borderRadius: BorderRadius.circular(8), child: NetImage(url: urls[i])),
                  ),
                ),
              ),
            ),
          const SizedBox(height: 6),
        ],
      ),
    );
  }

  Widget _reviewsSection() {
    return FutureBuilder<ReviewSummary>(
      future: _reviews,
      builder: (context, snap) {
        final r = snap.data;
        if (r == null || r.count == 0) {
          return const Padding(
            padding: EdgeInsets.all(16),
            child: Row(
              children: [
                Icon(Icons.star_outline_rounded, color: kMuted),
                SizedBox(width: 8),
                Text('لسه مفيش تقييمات للمنتج ده', style: TextStyle(color: kMuted)),
              ],
            ),
          );
        }
        return Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('تقييمات العملاء', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
              const SizedBox(height: 12),
              Row(
                children: [
                  Column(
                    children: [
                      Text(r.avg.toStringAsFixed(1), style: const TextStyle(fontSize: 38, fontWeight: FontWeight.w900, color: kNavy)),
                      Row(
                        children: [
                          for (var i = 1; i <= 5; i++)
                            Icon(i <= r.avg.round() ? Icons.star_rounded : Icons.star_outline_rounded, color: const Color(0xFFF5A623), size: 16),
                        ],
                      ),
                      Text('${r.count} تقييم', style: const TextStyle(color: kMuted, fontSize: 12)),
                    ],
                  ),
                  const SizedBox(width: 18),
                  Expanded(
                    child: Column(
                      children: [
                        for (var star = 5; star >= 1; star--)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 2),
                            child: Row(
                              children: [
                                Text('$star', style: const TextStyle(fontSize: 12, color: kMuted)),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: ClipRRect(
                                    borderRadius: BorderRadius.circular(4),
                                    child: LinearProgressIndicator(
                                      minHeight: 6,
                                      value: r.count == 0 ? 0 : r.dist[star - 1] / r.count,
                                      backgroundColor: kSurface,
                                      color: const Color(0xFFF5A623),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              for (final rv in r.items.take(4)) _ReviewTile(review: rv),
            ],
          ),
        );
      },
    );
  }

  Widget _buyBar(ProductDetail p, ProductVariant? variant, bool selectionOk, bool soldOut, int qty, int maxQty, bool needsColor, bool needsSize, int? availableStock) {
    Widget step(IconData icon, VoidCallback? onTap) => InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(12),
          child: SizedBox(width: 38, height: 42, child: Icon(icon, size: 18, color: onTap == null ? const Color(0xFFB8C0CC) : kNavy)),
        );
    // what is still to choose, said in plain words, before the shopper even taps
    final missing = <String>[if (needsColor && _color == null) 'اللون', if (needsSize && _size == null) 'المقاس'];
    final unit = p.card.price;
    final lineTotal = unit * qty;
    final lineOld = p.card.compareAt == null ? null : p.card.compareAt! * qty;
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
        boxShadow: [BoxShadow(color: Color(0x1A03244D), blurRadius: 20, offset: Offset(0, -6))],
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (soldOut)
                _barNote(Icons.block_rounded, 'نفدت الكمية دلوقتي', kSale, const Color(0xFFFDECEC))
              else if (missing.isNotEmpty)
                GestureDetector(
                  onTap: () {
                    setState(() => _showErrors = true);
                    _scrollTo(_pickKey);
                  },
                  child: _barNote(
                    Icons.touch_app_rounded,
                    'اختار ${missing.join(' و')} الأول',
                    _showErrors ? kSale : const Color(0xFFB45309),
                    _showErrors ? const Color(0xFFFDECEC) : const Color(0xFFFFF4E5),
                  ),
                )
              else if (availableStock != null && availableStock > 0 && availableStock <= 5)
                _barNote(Icons.local_fire_department_rounded, availableStock == 1 ? 'متبقي قطعة واحدة بس' : 'متبقي $availableStock قطع بس', const Color(0xFFB45309), const Color(0xFFFFF4E5)),
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (lineOld != null)
                          Text(formatEgp(lineOld), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 12, height: 1.2)),
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: AlignmentDirectional.centerStart,
                          child: Text(formatEgp(lineTotal), maxLines: 1, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, height: 1.25, color: p.card.discount > 0 ? kSale : kNavy)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Container(
                    height: 42,
                    decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        step(LucideIcons.minus, !soldOut && qty > 1 ? () => setState(() => _qty = qty - 1) : null),
                        SizedBox(width: 26, child: Text('$qty', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
                        step(LucideIcons.plus, !soldOut && qty < maxQty ? () => setState(() => _qty = qty + 1) : null),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: soldOut ? null : () => _onAdd(p, variant, selectionOk, qty, goToCart: false),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(0, 50),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        side: BorderSide(color: soldOut ? kLine : kNavy, width: 1.5),
                        foregroundColor: kNavy,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      icon: const Icon(LucideIcons.shoppingBag, size: 18),
                      label: const Text('أضف للسلة', maxLines: 1, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: soldOut ? null : () => _onAdd(p, variant, selectionOk, qty, goToCart: true),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 50),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      child: const Text('اطلب الآن', maxLines: 1, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5)),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _barNote(IconData icon, String text, Color color, Color bg) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
        child: Row(
          children: [
            Icon(icon, size: 18, color: color),
            const SizedBox(width: 8),
            Expanded(child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 13))),
          ],
        ),
      );

  Future<void> _onAdd(ProductDetail p, ProductVariant? variant, bool selectionOk, int qty, {required bool goToCart}) async {
    if (!selectionOk) {
      setState(() => _showErrors = true);
      _scrollTo(_pickKey);
      return;
    }
    final cart = context.read<CartState>();
    cart.add(
      storeSlug: widget.storeSlug,
      storeName: widget.storeName,
      product: p.card,
      variantId: variant?.id,
      color: variant?.color ?? _color,
      colorName: (variant?.color ?? _color) == null || _colorName(p, (variant?.color ?? _color)!).isEmpty ? null : _colorName(p, (variant?.color ?? _color)!),
      size: variant?.size ?? _size,
      image: _colorThumb(p, variant?.color ?? _color),
      qty: qty,
    );
    if (!mounted) return;
    if (goToCart) {
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CartScreen()));
      return;
    }
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: const Text('اتضاف للسلة'),
        action: SnackBarAction(
          label: 'افتح السلة',
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CartScreen())),
        ),
      ));
  }
}

final _cardBox = BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine));

class _RoundBtn extends StatelessWidget {
  const _RoundBtn({required this.icon, required this.onTap, this.color = kNavy, this.badge = 0});

  final IconData icon;
  final VoidCallback onTap;
  final Color color;
  final int badge;

  @override
  Widget build(BuildContext context) {
    Widget child = Icon(icon, color: color, size: 22);
    if (badge > 0) child = Badge(label: Text('$badge'), backgroundColor: kOrange, child: child);
    return Material(
      color: Colors.white.withAlpha(235),
      shape: const CircleBorder(),
      elevation: 2,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: SizedBox(width: 42, height: 42, child: Center(child: child)),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill(this.text, this.bg, this.fg);

  final String text;
  final Color bg;
  final Color fg;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(20)),
      child: Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w800, fontSize: 12)),
    );
  }
}

class _Trust extends StatelessWidget {
  const _Trust(this.icon, this.text, this.fg, this.bg);

  final IconData icon;
  final String text;
  final Color fg;
  final Color bg;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Row(
        children: [
          Icon(icon, color: fg, size: 20),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w700, fontSize: 13.5))),
        ],
      ),
    );
  }
}

class _Fold extends StatelessWidget {
  const _Fold({required this.title, required this.child, this.open = false});

  final String title;
  final Widget child;
  final bool open;

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: Theme.of(context).copyWith(dividerColor: kLine),
      child: ExpansionTile(
        initiallyExpanded: open,
        tilePadding: const EdgeInsets.symmetric(horizontal: 16),
        childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        expandedCrossAxisAlignment: CrossAxisAlignment.start,
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        children: [child],
      ),
    );
  }
}

class _Spec extends StatelessWidget {
  const _Spec(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 90, child: Text(label, style: const TextStyle(color: kMuted))),
          Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600))),
        ],
      ),
    );
  }
}

class _ReviewTile extends StatelessWidget {
  const _ReviewTile({required this.review});

  final Review review;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              for (var i = 1; i <= 5; i++)
                Icon(i <= review.rating ? Icons.star_rounded : Icons.star_outline_rounded, color: const Color(0xFFF5A623), size: 15),
              const SizedBox(width: 8),
              Expanded(child: Text(review.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
              if (review.verified)
                const Text('اشترى المنتج', style: TextStyle(color: kOk, fontSize: 11.5, fontWeight: FontWeight.w700)),
            ],
          ),
          if (review.comment.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(review.comment, style: const TextStyle(height: 1.6)),
          ],
          if (review.reply != null) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
              child: Text('رد المحل: ${review.reply}', style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
            ),
          ],
        ],
      ),
    );
  }
}

/// Size box. Sold-out sizes are crossed out but still readable.
class _SizeOption extends StatelessWidget {
  const _SizeOption({required this.label, required this.selected, required this.soldOut, required this.onTap});

  final String label;
  final bool selected;
  final bool soldOut;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: soldOut ? null : onTap,
      child: Container(
        constraints: const BoxConstraints(minWidth: 52),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(
          color: selected ? kNavy : Colors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? kNavy : kLine, width: 1.5),
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontWeight: FontWeight.w800,
            color: selected ? Colors.white : (soldOut ? const Color(0xFFA3ACB9) : kNavy),
            decoration: soldOut ? TextDecoration.lineThrough : null,
          ),
        ),
      ),
    );
  }
}

/// Colour swatch when the value is a hex colour, otherwise a text chip.
class _ColorOption extends StatelessWidget {
  const _ColorOption({required this.value, required this.selected, required this.soldOut, required this.onTap, this.photoUrl});

  final String value;
  final bool selected;
  final bool soldOut;
  final VoidCallback onTap;

  /// The shop's photo for this colour, when it tagged one: shown instead of a plain dot.
  final String? photoUrl;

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
      onTap: soldOut ? null : onTap,
      child: Opacity(
        opacity: soldOut ? 0.4 : 1,
        child: photoUrl != null
            ? Container(
                width: 54,
                height: 66,
                padding: const EdgeInsets.all(2),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: selected ? kOrange : kLine, width: selected ? 2.5 : 1),
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(9),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      NetImage(url: photoUrl),
                      if (selected) Container(color: const Color(0x33000000), child: const Icon(Icons.check_rounded, color: Colors.white, size: 22)),
                    ],
                  ),
                ),
              )
            : swatch != null
            ? Container(
                width: 44,
                height: 44,
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: selected ? kOrange : kLine, width: selected ? 2.5 : 1),
                ),
                child: DecoratedBox(
                  decoration: BoxDecoration(color: swatch, shape: BoxShape.circle, border: Border.all(color: Colors.black12)),
                  child: selected
                      ? Icon(Icons.check_rounded, size: 20, color: swatch.computeLuminance() > 0.6 ? kNavy : Colors.white)
                      : null,
                ),
              )
            : Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: selected ? kNavy : Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: selected ? kNavy : kLine, width: 1.5),
                ),
                child: Text(value, style: TextStyle(fontWeight: FontWeight.w700, color: selected ? Colors.white : kNavy)),
              ),
      ),
    );
  }
}

/// Full-screen photos: swipe, pinch or double-tap to zoom, with a counter.
class _FullGallery extends StatefulWidget {
  const _FullGallery({required this.urls, required this.start});

  final List<String> urls;
  final int start;

  @override
  State<_FullGallery> createState() => _FullGalleryState();
}

class _FullGalleryState extends State<_FullGallery> {
  late final _page = PageController(initialPage: widget.start);
  late int _i = widget.start;

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        elevation: 0,
        title: widget.urls.length > 1 ? Text('${_i + 1} / ${widget.urls.length}', style: const TextStyle(fontSize: 15)) : null,
      ),
      body: PageView.builder(
        controller: _page,
        itemCount: widget.urls.length,
        onPageChanged: (i) => setState(() => _i = i),
        itemBuilder: (_, i) => _ZoomPhoto(url: widget.urls[i]),
      ),
    );
  }
}

class _ZoomPhoto extends StatefulWidget {
  const _ZoomPhoto({required this.url});

  final String url;

  @override
  State<_ZoomPhoto> createState() => _ZoomPhotoState();
}

class _ZoomPhotoState extends State<_ZoomPhoto> {
  final _controller = TransformationController();
  Offset _tap = Offset.zero;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _toggleZoom() {
    if (_controller.value.getMaxScaleOnAxis() > 1.05) {
      _controller.value = Matrix4.identity();
    } else {
      const scale = 2.5;
      final x = -_tap.dx * (scale - 1);
      final y = -_tap.dy * (scale - 1);
      _controller.value = Matrix4.identity()
        ..translateByDouble(x, y, 0, 1)
        ..scaleByDouble(scale, scale, scale, 1);
    }
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onDoubleTapDown: (d) => _tap = d.localPosition,
      onDoubleTap: _toggleZoom,
      child: InteractiveViewer(
        transformationController: _controller,
        minScale: 1,
        maxScale: 4,
        child: Center(child: NetImage(url: widget.url, fit: BoxFit.contain)),
      ),
    );
  }
}
