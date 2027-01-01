import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../config/contact.dart';
import '../data/repository.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../state/cart.dart';
import '../state/favorites.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/color_name.dart';
import '../util/delivery_days.dart';
import '../util/format.dart';
import '../util/journey.dart';
import '../util/my_size.dart';
import '../util/size_label.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/personal_shelves.dart' show rememberViewed;
import '../widgets/product_gallery.dart';
import '../widgets/poll_sheet.dart';
import '../widgets/product_options.dart';
import '../widgets/product_questions.dart';
import '../widgets/product_reviews.dart';
import '../widgets/product_tile.dart';
import '../widgets/reserve_sheet.dart';
import '../widgets/section_header.dart';
import '../widgets/similar_shelf.dart';
import '../widgets/size_chart.dart';
import '../widgets/watch_tile.dart';
import '../widgets/store_logo.dart';
import 'cart_screen.dart';
import 'checkout_screen.dart';
import 'store_screen.dart';

const _site = 'https://twistegy.com';

/// Product page: photos edge to edge, then name and price, colour and size, delivery and guarantees, the shop, the details
/// and the reviews, with a one-line buy bar that is always in reach.
class ProductScreen extends StatefulWidget {
  const ProductScreen({
    super.key,
    required this.storeSlug,
    required this.storeName,
    required this.productSlug,
    this.card,
  });

  final String storeSlug;

  /// Empty when the page was opened from a link; the shop's own name is used once it loads.
  final String storeName;
  final String productSlug;

  /// The card that was tapped: its photo, name and price are on screen at once while the rest loads.
  final ProductCard? card;

  @override
  State<ProductScreen> createState() => _ProductScreenState();
}

class _ProductScreenState extends State<ProductScreen> {
  final _scroll = ScrollController();
  final _gallery = PageController();
  final _sizesKey = GlobalKey();
  final _watchKey = GlobalKey();
  final _reviewsKey = GlobalKey();
  final _collapsed = ValueNotifier<bool>(false);

  ProductDetail? _product;
  Object? _error;
  Store? _store;
  ReviewSummary? _reviews;
  List<({String label, String value})> _specs = const [];

  String? _color;
  String? _size;
  String? _autoSize; // the size they took last time, already picked for them
  int _qty = 1;
  final _photo = ValueNotifier<int>(0); // apart from the page: a swipe must not build the whole page again half way
  bool _askSize = false; // tried to buy without a size: the boxes turn red until one is picked

  String get _storeName => widget.storeName.isNotEmpty ? widget.storeName : (_store?.name.pick() ?? '');

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() => _collapsed.value = _scroll.hasClients && _scroll.offset > 300);
    _load();
    _loadExtras();
    Journey.page('/s/${widget.storeSlug}/p/${widget.productSlug}', widget.card?.name.pick());
  }

  @override
  void dispose() {
    _scroll.dispose();
    _gallery.dispose();
    _collapsed.dispose();
    _photo.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final repo = context.read<Repository>();
    try {
      final p = await repo.product(widget.storeSlug, widget.productSlug);
      final last = await MySize().of(p.sizeGroup, _sizes(p));
      if (!mounted) return;
      setState(() {
        _product = p;
        _color = _firstColor(p);
        final sizes = _sizes(p);
        _size = sizes.length == 1 && p.canBuy(color: _color, size: sizes.first) ? sizes.first : null;
        _autoSize = last != null && p.canBuy(color: _color, size: last) ? last : null;
        _size ??= _autoSize;
      });
      rememberViewed(p.card);
      if (p.attrs.isEmpty || p.department.isEmpty) return;
      final definitions = await repo.specDefinitions(p.department).catchError((_) => const <Map<String, dynamic>>[]);
      if (!mounted) return;
      setState(() => _specs = productSpecs(p.attrs, definitions, skip: {if ((p.material ?? '').isNotEmpty) 'material', 'age'}));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  /// The shop and the reviews: the page works without them.
  Future<void> _loadExtras() async {
    final repo = context.read<Repository>();
    repo.storeHome(widget.storeSlug).then((h) {
      if (mounted) setState(() => _store = h.store);
    }).ignore();
    repo.reviews(widget.storeSlug, widget.productSlug).then((r) {
      if (mounted) setState(() => _reviews = r);
    }).ignore();
  }

  void _retry() {
    setState(() => _error = null);
    _load();
    _loadExtras();
  }

  // ---- what can be chosen --------------------------------------------------

  List<String> _colors(ProductDetail p) {
    final values = p.variants.isNotEmpty ? p.variants.map((v) => v.color).whereType<String>() : p.card.colors.map((c) => c.hex);
    return values.where((c) => c.isNotEmpty).toSet().toList();
  }

  List<String> _sizes(ProductDetail p) {
    final values = p.variants.isNotEmpty ? p.variants.map((v) => v.size).whereType<String>() : p.sizes;
    return values.where((s) => s.isNotEmpty).toSet().toList();
  }

  /// Like the website: the colour of the first photo, else the first one still available.
  String? _firstColor(ProductDetail p) {
    final colors = _colors(p);
    if (colors.isEmpty) return null;
    final shown = p.media.isEmpty ? '' : (p.media.first.colorHex ?? '').toUpperCase();
    final open = colors.where((c) => p.canBuy(color: c)).toList();
    for (final c in open) {
      if (c.toUpperCase() == shown) return c;
    }
    return open.isEmpty ? colors.first : open.first;
  }

  String _colorName(ProductDetail p, String value) {
    for (final c in p.card.colors) {
      if (c.hex.toUpperCase() == value.toUpperCase() && (c.name ?? '').isNotEmpty) return c.name!;
    }
    return value.startsWith('#') ? colorNameOf(value) : value;
  }

  ProductVariant? _variant(ProductDetail p) {
    for (final v in p.variants) {
      if ((v.color ?? '') == (_color ?? '') && (v.size ?? '') == (_size ?? '')) return v;
    }
    return null;
  }

  /// The shop's photo tagged with this colour, or null.
  String? _colorPhoto(ProductDetail p, String? color, {String size = 'sm'}) {
    if (color == null) return null;
    for (final m in p.media) {
      if ((m.colorHex ?? '').toUpperCase() == color.toUpperCase()) return m.url(preferred: size);
    }
    return null;
  }

  List<String> _photos(ProductDetail p, {String size = 'lg'}) {
    final media = p.media.isNotEmpty ? p.media : [if (p.card.image != null) p.card.image!];
    return media.map((m) => m.url(preferred: size) ?? '').where((u) => u.isNotEmpty).toList();
  }

  void _pickColor(ProductDetail p, String color) {
    HapticFeedback.selectionClick();
    setState(() {
      _color = color;
      if (_size != null && !p.canBuy(color: color, size: _size)) _size = null;
    });
    final photo = _colorPhoto(p, color, size: 'lg');
    final page = photo == null ? -1 : _photos(p).indexOf(photo);
    if (page >= 0 && _gallery.hasClients) {
      _gallery.animateToPage(page, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    }
  }

  // ---- actions -------------------------------------------------------------

  void _scrollTo(GlobalKey key) {
    final target = key.currentContext;
    if (target != null) {
      Scrollable.ensureVisible(target, duration: const Duration(milliseconds: 350), curve: Curves.easeOut, alignment: 0.35);
    }
  }

  String get _link => '$_site/s/${widget.storeSlug}/p/${widget.productSlug}';

  void _share(ProductDetail p) => Share.share('${p.card.name.pick()} بـ ${formatEgp(p.card.price)} على Twist\n$_link', subject: p.card.name.pick());

  void _openStore() => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => StoreScreen(slug: widget.storeSlug, fallbackName: _storeName)));

  void _buy(ProductDetail p, int qty, {required bool now}) {
    if (_sizes(p).isNotEmpty && _size == null) {
      HapticFeedback.mediumImpact();
      setState(() => _askSize = true);
      _scrollTo(_sizesKey);
      return;
    }
    MySize().remember(p.sizeGroup, _sizes(p), _size).ignore();
    final cart = context.read<CartState>();
    final variant = _variant(p);
    final colorName = _color == null ? '' : _colorName(p, _color!);
    // «اطلب الآن» twice (back from the checkout and again) must not double the quantity
    final key = '${widget.storeSlug}:${p.card.id}:${variant?.id ?? ''}:${_color ?? ''}:${_size ?? ''}';
    if (now && cart.lines.any((l) => l.key == key)) {
      cart.setQty(key, qty);
    } else {
      cart.add(
        storeSlug: widget.storeSlug,
        storeName: _storeName,
        product: p.card,
        variantId: variant?.id,
        color: _color,
        colorName: colorName.isEmpty ? null : colorName,
        size: _size,
        image: _colorPhoto(p, _color, size: 'thumb'),
        qty: qty,
      );
    }
    if (now) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CheckoutScreen()));
      return;
    }
    HapticFeedback.lightImpact();
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: const Text('اتضاف للسلة'),
        action: SnackBarAction(label: 'افتح السلة', onPressed: _openCart),
      ));
  }

  void _reserve(ProductDetail p, int qty) {
    final store = _store;
    if (store == null) return;
    if (_sizes(p).isNotEmpty && _size == null) {
      HapticFeedback.mediumImpact();
      setState(() => _askSize = true);
      _scrollTo(_sizesKey);
      return;
    }
    final choice = [if (_color != null) _colorName(p, _color!), if (_size != null) sizeLabel(_size!)].where((s) => s.isNotEmpty).join(' · ');
    showReserveSheet(context, store: store, product: p, variantId: _variant(p)?.id, qty: qty, choice: choice);
  }

  void _openCart() {
    if (mounted) Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CartScreen()));
  }

  // ---- page ----------------------------------------------------------------

  @override
  Widget build(BuildContext context) {
    final p = _product;
    if (p != null) return _page(p);
    final card = widget.card;
    if (card != null && _error == null) return _opening(card);
    return Scaffold(
      appBar: brandAppBar(title: Text(widget.storeName)),
      body: _error == null ? const _PageSkeleton() : ErrorView(message: errorText(_error), onRetry: _retry),
    );
  }

  /// What the tapped card already told us, in the same places as on the finished page.
  Widget _opening(ProductCard card) {
    final photo = card.image?.url(preferred: 'lg');
    return Scaffold(
      backgroundColor: Colors.white,
      body: Stack(
        children: [
          ListView(
            physics: const NeverScrollableScrollPhysics(),
            padding: EdgeInsets.zero,
            children: [
              ProductGallery(urls: [if (photo != null) photo], previews: [card.image?.url(preferred: 'sm') ?? ''], controller: _gallery, index: 0, onChanged: (_) {}),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_storeName, maxLines: 1, style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13.5)),
                    const SizedBox(height: 6),
                    Text(card.name.pick(), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600, height: 1.45, color: kNavy)),
                    const SizedBox(height: 10),
                    Text(formatEgp(card.price), style: const TextStyle(fontSize: 27, height: 1.2, fontWeight: FontWeight.w700, color: kNavy)),
                    const SizedBox(height: 26),
                    const LinearProgressIndicator(minHeight: 2, color: kOrange, backgroundColor: kLine),
                  ],
                ),
              ),
            ],
          ),
          PositionedDirectional(
            top: MediaQuery.paddingOf(context).top + 8,
            start: 12,
            child: _RoundButton(icon: LucideIcons.arrowRight, label: 'رجوع', flat: false, onTap: () => Navigator.of(context).maybePop()),
          ),
        ],
      ),
    );
  }

  Widget _page(ProductDetail p) {
    final variant = _variant(p);
    final soldOut = p.card.isOutOfStock || !p.canBuy(color: _color, size: _size);
    final left = variant != null && p.trackStock ? variant.stock : null;
    final maxQty = left != null && left > 0 && left < CartState.maxQty ? left : CartState.maxQty;
    final qty = _qty.clamp(1, maxQty).toInt();
    final reviews = _reviews;

    return Scaffold(
      backgroundColor: kBg,
      body: Stack(
        children: [
          // a plain column (not a lazy list), so «شوف التقييمات» and «نبّهني» can always scroll to their block
          SingleChildScrollView(
            controller: _scroll,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ValueListenableBuilder<int>(
                  valueListenable: _photo,
                  builder: (_, photo, __) => ProductGallery(urls: _photos(p), previews: _photos(p, size: 'sm'), controller: _gallery, index: photo, onChanged: (i) => _photo.value = i),
                ),
                _Section(top: 0, child: _summary(p)),
                _Section(child: _options(p, soldOut: soldOut, left: left, qty: qty, maxQty: maxQty)),
                _Section(title: 'التوصيل والضمان', child: _promises(p)),
                _Section(child: _seller()),
                if (p.description.pick().trim().isNotEmpty) _Section(title: 'الوصف', child: _LongText(p.description.pick().trim())),
                _Section(title: 'المواصفات', child: _details(p)),
                if (reviews != null && reviews.count > 0)
                  _Section(key: _reviewsKey, title: 'تقييمات العملاء', child: ProductReviews(summary: reviews)),
                _Section(title: 'اسأل عن القطعة', child: ProductQuestions(storeSlug: widget.storeSlug, productSlug: widget.productSlug, storeName: _storeName)),
                _Section(padded: false, child: _help(p)),
                if (p.related.isNotEmpty) ..._related(p),
                SimilarShelf(title: 'منتجات شبهه من محلات تانية', ids: [p.card.id], notStore: widget.storeSlug),
                const SizedBox(height: 28),
              ],
            ),
          ),
          Positioned(top: 0, left: 0, right: 0, child: _topBar(p)),
        ],
      ),
      bottomNavigationBar: _buyBar(p, soldOut: soldOut, qty: qty),
    );
  }

  /// Round buttons over the photo; once it scrolls away they sit on a white bar with the name and price.
  Widget _topBar(ProductDetail p) {
    final fav = context.select<FavoritesState, bool>((f) => f.isFavorite(p.card.id));
    final inCart = context.watch<CartState>().count;
    final top = MediaQuery.paddingOf(context).top;
    return ValueListenableBuilder<bool>(
      valueListenable: _collapsed,
      builder: (context, collapsed, _) => AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        padding: EdgeInsets.fromLTRB(12, top + 8, 12, 8),
        decoration: BoxDecoration(
          color: collapsed ? Colors.white : Colors.white.withAlpha(0),
          boxShadow: collapsed ? const [BoxShadow(color: Color(0x1403244D), blurRadius: 14, offset: Offset(0, 3))] : null,
        ),
        child: Row(
          children: [
            _RoundButton(icon: LucideIcons.arrowRight, label: 'رجوع', flat: collapsed, onTap: () => Navigator.of(context).maybePop()),
            Expanded(
              child: AnimatedOpacity(
                duration: const Duration(milliseconds: 200),
                opacity: collapsed ? 1 : 0,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.card.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.4)),
                      Text(formatEgp(p.card.price), maxLines: 1, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 15, height: 1.3)),
                    ],
                  ),
                ),
              ),
            ),
            _RoundButton(icon: LucideIcons.share2, label: 'مشاركة', flat: collapsed, onTap: () => _share(p)),
            const SizedBox(width: 8),
            _RoundButton(
              icon: fav ? Icons.favorite_rounded : LucideIcons.heart,
              label: fav ? 'شيله من المفضلة' : 'ضيفه للمفضلة',
              color: fav ? kSale : kNavy,
              flat: collapsed,
              onTap: () {
                HapticFeedback.selectionClick();
                context.read<FavoritesState>().toggle(p.card, storeSlug: widget.storeSlug, storeName: _storeName);
              },
            ),
            const SizedBox(width: 8),
            _RoundButton(icon: LucideIcons.shoppingBag, label: 'السلة', badge: inCart, flat: collapsed, onTap: _openCart),
          ],
        ),
      ),
    );
  }

  Widget _summary(ProductDetail p) {
    final card = p.card;
    final old = card.compareAt;
    final facts = [
      if ((p.material ?? '').trim().isNotEmpty && p.material!.trim().length <= 28) (label: 'الخامة', value: p.material!.trim()),
      ..._specs.where((s) => s.value.length <= 28),
    ].take(3);
    final ends = card.discount > 0 ? _endsIn(p.saleEndsAt) : null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: InkWell(
                onTap: _openStore,
                child: Text(_storeName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13.5)),
              ),
            ),
            if (card.isNew) const _Tag('جديد', kNavy),
            if (card.rating != null && card.ratingCount > 0)
              InkWell(
                onTap: () => _scrollTo(_reviewsKey),
                child: Padding(
                  padding: const EdgeInsetsDirectional.only(start: 10),
                  child: Row(
                    children: [
                      const Icon(Icons.star_rounded, color: Color(0xFFF5A623), size: 19),
                      const SizedBox(width: 3),
                      Text(card.rating!.toStringAsFixed(1), style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                      Text(' (${card.ratingCount})', style: const TextStyle(color: kMuted, fontSize: 13)),
                    ],
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 6),
        Text(card.name.pick(), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600, height: 1.45, color: kNavy)),
        const SizedBox(height: 10),
        Wrap(
          spacing: 10,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(formatEgp(card.price), style: const TextStyle(fontSize: 27, height: 1.2, fontWeight: FontWeight.w700, color: kNavy)),
            if (old != null && old > card.price) ...[
              Text(formatEgp(old), style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 15)),
              _Tag('وفّر ${formatEgp(old - card.price)}', kSale),
            ],
          ],
        ),
        if (ends != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: _Notice(icon: Icons.schedule_rounded, text: ends),
          ),
        if (facts.isNotEmpty) ...[
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final f in facts)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(10)),
                  child: Text.rich(
                    TextSpan(
                      text: '${f.label}: ',
                      style: const TextStyle(color: kMuted, fontSize: 12.5),
                      children: [TextSpan(text: f.value, style: const TextStyle(color: kNavy, fontWeight: FontWeight.w600))],
                    ),
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }

  static String? _endsIn(DateTime? end) {
    if (end == null) return null;
    final left = end.difference(DateTime.now());
    if (left.isNegative) return null;
    if (left.inDays > 14) return null; // too far to matter
    if (left.inDays >= 3) return 'العرض بينتهي بعد ${left.inDays} ${left.inDays <= 10 ? 'أيام' : 'يوم'}';
    if (left.inDays >= 1) return left.inDays == 1 ? 'العرض بينتهي بعد يوم' : 'العرض بينتهي بعد يومين';
    return left.inHours >= 1 ? 'آخر يوم في العرض' : 'العرض بينتهي خلال أقل من ساعة';
  }

  Widget _options(ProductDetail p, {required bool soldOut, required int? left, required int qty, required int maxQty}) {
    final colors = _colors(p);
    final sizes = _sizes(p);
    final oneFreeSize = sizes.length == 1 && sizeLabel(sizes.first) == sizeLabel('Free size');
    // photo tiles only when most colours really have their own photo, otherwise every colour is a round swatch
    final withPhoto = colors.where((c) => _colorPhoto(p, c) != null).length;
    final tiles = colors.length > 1 && withPhoto >= 2 && withPhoto * 2 >= colors.length;
    final chosen = _color == null ? '' : _colorName(p, _color!);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (colors.isNotEmpty) ...[
          _ChoiceTitle('اللون', chosen, note: colors.length > 1 ? '${colors.length} ${colors.length <= 10 ? 'ألوان' : 'لون'}' : null),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            runSpacing: 14,
            children: [
              for (final c in colors)
                ColorChoice(
                  value: c,
                  name: _colorName(p, c),
                  photoUrl: tiles ? _colorPhoto(p, c) : null,
                  selected: _color == c,
                  soldOut: !p.canBuy(color: c),
                  onTap: () => _pickColor(p, c),
                ),
            ],
          ),
          const SizedBox(height: 22),
        ],
        if (sizes.isNotEmpty) ...[
          _ChoiceTitle(
            'المقاس',
            _size == null ? '' : sizeLabel(_size!),
            key: _sizesKey,
            error: _askSize && _size == null ? 'اختار مقاسك الأول' : null,
          ),
          if (!oneFreeSize) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 10,
              children: [
                for (final s in sizes)
                  SizeChoice(
                    label: sizeLabel(s),
                    selected: _size == s,
                    soldOut: !p.canBuy(color: _color, size: s),
                    error: _askSize && _size == null,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      setState(() => _size = s);
                    },
                  ),
              ],
            ),
          ],
          SizeChartButton(product: p, sizes: sizes),
          if (_autoSize != null && _size == _autoSize)
            Padding(padding: const EdgeInsets.only(top: 10), child: Text(mySizeNote(sizeLabel(_size!)), style: const TextStyle(color: kMuted, fontSize: 13, height: 1.4))),
          if (p.buyersFit != null) Padding(padding: const EdgeInsets.only(top: 12), child: _Notice(icon: Icons.straighten_rounded, text: p.buyersFit!, calm: true)),
          const SizedBox(height: 22),
        ],
        Row(
          children: [
            const Expanded(child: _ChoiceTitle('الكمية', '')),
            _Stepper(qty: qty, max: soldOut ? 1 : maxQty, onChanged: (v) => setState(() => _qty = v)),
          ],
        ),
        if (!soldOut && left != null && left > 0 && left <= 5)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: _Notice(
              icon: Icons.local_fire_department_rounded,
              text: left == 1 ? 'متبقي قطعة واحدة بس' : (left == 2 ? 'متبقي قطعتين بس' : 'متبقي $left قطع بس'),
            ),
          ),
        if (!soldOut && (_store?.canReserve ?? false))
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: OutlinedButton.icon(
              onPressed: () => _reserve(p, qty),
              icon: const Icon(LucideIcons.store, size: 18),
              label: const Text('أو احجزها وجرّبها في المحل'),
            ),
          ),
      ],
    );
  }

  Widget _promises(ProductDetail p) {
    final store = _store;
    final exchange = store == null ? 'استبدال حسب سياسة المحل' : exchangeLabel(store.returnDays);
    final noExchange = p.noReturn || exchange.isEmpty;
    return Column(
      children: [
        if (store == null)
          const _Promise(LucideIcons.truck, 'توصيل لباب البيت')
        else
          for (final l in storeArrivalLines(deliveryDays: store.deliveryDays, nearBanha: store.nearBanha))
            _Promise(LucideIcons.truck, l.text, lead: l.place),
        const _Promise(LucideIcons.banknote, 'الدفع عند الاستلام'),
        const _Promise(LucideIcons.shirt, 'قيس وعاين مع المندوب قبل ما تدفع'),
        _Promise(noExchange ? LucideIcons.ban : LucideIcons.refreshCw, noExchange ? 'مفيش استبدال للقطعة دي، إلا لو وصلتك بعيب' : exchange, last: true),
      ],
    );
  }

  Widget _seller() {
    final store = _store;
    final count = store?.productCount ?? 0;
    return InkWell(
      onTap: _openStore,
      child: Row(
        children: [
          StoreLogo(store: store, size: 50),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(_storeName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontWeight: FontWeight.w700, fontSize: 15.5)),
                Text(count > 0 ? '$count منتج · الشحن والتحصيل من تويست' : 'الشحن والتحصيل من تويست', style: const TextStyle(color: kMuted, fontSize: 12.5)),
              ],
            ),
          ),
          const Text('زيارة المحل', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13)),
          const Icon(LucideIcons.chevronLeft, size: 18, color: kOrangeInk),
        ],
      ),
    );
  }

  Widget _details(ProductDetail p) {
    final colors = _colors(p).map((c) => _colorName(p, c)).where((n) => n.isNotEmpty).toSet();
    final sizes = _sizes(p);
    final rows = [
      if ((p.material ?? '').trim().isNotEmpty) (label: 'الخامة', value: p.material!.trim()),
      ..._specs,
      if ((p.categoryName ?? '').isNotEmpty) (label: 'القسم', value: p.categoryName!),
      if (sizes.isNotEmpty) (label: 'المقاسات', value: sizes.map(sizeLabel).join(' · ')),
      if (colors.isNotEmpty) (label: 'الألوان', value: colors.join(' · ')),
      if ((p.care ?? '').trim().isNotEmpty) (label: 'العناية', value: p.care!.trim()),
      (label: 'البائع', value: _storeName),
    ];
    return Column(
      children: [
        for (var i = 0; i < rows.length; i++)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 11),
            decoration: BoxDecoration(border: i == rows.length - 1 ? null : const Border(bottom: BorderSide(color: kLine))),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(width: 96, child: Text(rows[i].label, style: const TextStyle(color: kMuted))),
                Expanded(child: Text(rows[i].value, style: const TextStyle(fontWeight: FontWeight.w600, color: kNavy, height: 1.6))),
              ],
            ),
          ),
      ],
    );
  }

  Widget _help(ProductDetail p) => Material(
        color: Colors.white,
        child: Column(
          children: [
            ListTile(
              onTap: () => showPollSheet(context, seed: p.card),
              leading: const Icon(LucideIcons.users, color: kOrange),
              title: const Text('محتار؟ خد رأي صحابك', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15)),
              subtitle: const Text('ابعتلهم كام قطعة ويختاروا بدوسة', style: TextStyle(color: kMuted, fontSize: 12.5)),
              trailing: const Icon(LucideIcons.chevronLeft, color: kMuted, size: 18),
            ),
            const Divider(height: 1, indent: 16, endIndent: 16, color: kLine),
            WatchTile(key: _watchKey, productId: p.card.id, soldOut: p.card.isOutOfStock),
            const Divider(height: 1, indent: 16, endIndent: 16, color: kLine),
            ListTile(
              onTap: () => openAppLink(context, Contact.whatsappLink('أهلاً، عندي سؤال عن المنتج: ${p.card.name.pick()}\n$_link')),
              leading: const Icon(LucideIcons.messageCircle, color: Color(0xFF128C4A)),
              title: const Text('عندك سؤال عن المنتج؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15)),
              subtitle: const Text('اسأل عن المقاس أو الخامة على واتساب', style: TextStyle(color: kMuted, fontSize: 12.5)),
              trailing: const Icon(LucideIcons.chevronLeft, color: kMuted, size: 18),
            ),
          ],
        ),
      );

  List<Widget> _related(ProductDetail p) => [
        SectionHeader(title: 'ممكن يعجبك كمان', onSeeAll: _openStore),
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
                storeName: _storeName,
                onTap: () => openProduct(context, p.related[i], storeSlug: widget.storeSlug, storeName: _storeName),
              ),
            ),
          ),
        ),
      ];

  /// One line: add to the basket, or order right away. Sold out: says what ran out and offers the alert.
  Widget _buyBar(ProductDetail p, {required bool soldOut, required int qty}) {
    final whole = p.card.isOutOfStock || !p.canBuy();
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(16));
    final List<Widget> buttons;
    if (whole) {
      buttons = [
        const Expanded(flex: 4, child: Text('نفدت الكمية دلوقتي', style: TextStyle(color: kSale, fontWeight: FontWeight.w700))),
        Expanded(
          flex: 5,
          child: FilledButton.icon(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 52), padding: const EdgeInsets.symmetric(horizontal: 8), shape: shape),
            onPressed: () => _scrollTo(_watchKey),
            icon: const Icon(Icons.notifications_none_rounded, size: 20),
            label: const Text('نبّهني لما يرجع', maxLines: 1),
          ),
        ),
      ];
    } else {
      buttons = [
        Expanded(
          flex: 4,
          child: OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(0, 52),
              padding: const EdgeInsets.symmetric(horizontal: 6),
              foregroundColor: kNavy,
              side: BorderSide(color: soldOut ? kLine : kNavy, width: 1.4),
              shape: shape,
            ),
            onPressed: soldOut ? null : () => _buy(p, qty, now: false),
            icon: const Icon(LucideIcons.shoppingBag, size: 18),
            label: const Text('أضف للسلة', maxLines: 1, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5)),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          flex: 5,
          child: FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 52), padding: const EdgeInsets.symmetric(horizontal: 6), shape: shape),
            onPressed: soldOut ? null : () => _buy(p, qty, now: true),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                soldOut ? 'الاختيار ده خلص' : (qty > 1 ? 'اطلب الآن · ${formatEgp(p.card.price * qty)}' : 'اطلب الآن'),
                maxLines: 1,
                style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
              ),
            ),
          ),
        ),
      ];
    }
    return DecoratedBox(
      decoration: const BoxDecoration(color: Colors.white, boxShadow: [BoxShadow(color: Color(0x1403244D), blurRadius: 18, offset: Offset(0, -5))]),
      child: SafeArea(top: false, child: Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 10), child: Row(children: buttons))),
    );
  }
}

/// A full-width white block; the page colour shows between blocks.
class _Section extends StatelessWidget {
  const _Section({super.key, required this.child, this.title, this.top = 8, this.padded = true});

  final Widget child;
  final String? title;
  final double top;
  final bool padded;

  @override
  Widget build(BuildContext context) {
    final heading = title;
    return Container(
      margin: EdgeInsets.only(top: top),
      width: double.infinity,
      color: Colors.white,
      padding: padded ? EdgeInsets.fromLTRB(16, top == 0 ? 4 : 18, 16, 18) : EdgeInsets.zero,
      child: heading == null
          ? child
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(heading, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: kNavy)),
                const SizedBox(height: 10),
                child,
              ],
            ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({required this.icon, required this.label, required this.onTap, required this.flat, this.color = kNavy, this.badge = 0});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  /// On the white bar the buttons need no shadow of their own.
  final bool flat;
  final Color color;
  final int badge;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: label,
        child: Material(
          color: flat ? kSurface : Colors.white.withAlpha(238),
          shape: const CircleBorder(),
          elevation: flat ? 0 : 1.5,
          shadowColor: const Color(0x5503244D),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 42,
              height: 42,
              child: Center(
                child: Badge(isLabelVisible: badge > 0, label: Text('$badge'), backgroundColor: kOrange, child: Icon(icon, color: color, size: 21)),
              ),
            ),
          ),
        ),
      );
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, this.color);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        decoration: BoxDecoration(color: color.withAlpha(20), borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 12.5)),
      );
}

/// A short remark in a tinted strip: urgent (amber) by default, or calm.
class _Notice extends StatelessWidget {
  const _Notice({required this.icon, required this.text, this.calm = false});

  final IconData icon;
  final String text;
  final bool calm;

  @override
  Widget build(BuildContext context) {
    final color = calm ? kNavy : const Color(0xFF9A4A07);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(color: calm ? kSurface : const Color(0xFFFFF4E5), borderRadius: BorderRadius.circular(12)),
      child: Row(
        children: [
          Icon(icon, size: 18, color: color),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 13, height: 1.5))),
        ],
      ),
    );
  }
}

class _ChoiceTitle extends StatelessWidget {
  const _ChoiceTitle(this.name, this.chosen, {super.key, this.note, this.error});

  final String name;
  final String chosen;
  final String? note;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final problem = error;
    return Row(
      children: [
        Text(chosen.isEmpty ? name : '$name: ', style: TextStyle(fontSize: 15, fontWeight: chosen.isEmpty ? FontWeight.w700 : FontWeight.w500, color: chosen.isEmpty ? kNavy : kMuted)),
        Expanded(child: Text(chosen, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: kNavy))),
        if (problem != null)
          Text(problem, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700, fontSize: 13))
        else if (note != null)
          Text(note!, style: const TextStyle(color: kMuted, fontSize: 12.5)),
      ],
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.qty, required this.max, required this.onChanged});

  final int qty;
  final int max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget button(IconData icon, String label, VoidCallback? onTap) => IconButton(
          tooltip: label,
          onPressed: onTap,
          constraints: const BoxConstraints.tightFor(width: 44, height: 44),
          icon: Icon(icon, size: 18, color: onTap == null ? const Color(0xFFB8C0CC) : kNavy),
        );
    return Container(
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          button(LucideIcons.minus, 'قلّل', qty > 1 ? () => onChanged(qty - 1) : null),
          SizedBox(width: 28, child: Text('$qty', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: kNavy))),
          button(LucideIcons.plus, 'زوّد', qty < max ? () => onChanged(qty + 1) : null),
        ],
      ),
    );
  }
}

class _Promise extends StatelessWidget {
  const _Promise(this.icon, this.text, {this.lead = '', this.last = false});

  final IconData icon;
  final String text;

  /// Where it applies («داخل بنها»).
  final String lead;
  final bool last;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.only(bottom: last ? 0 : 14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 20, color: kOk),
            const SizedBox(width: 12),
            Expanded(
              child: Text.rich(
                TextSpan(
                  text: lead.isEmpty ? '' : '$lead: ',
                  style: const TextStyle(color: kMuted, fontSize: 14, height: 1.5),
                  children: [TextSpan(text: text, style: const TextStyle(color: kNavy, fontWeight: FontWeight.w600))],
                ),
              ),
            ),
          ],
        ),
      );
}

/// Long descriptions start folded, so the rest of the page stays one flick away.
class _LongText extends StatefulWidget {
  const _LongText(this.text);

  final String text;

  @override
  State<_LongText> createState() => _LongTextState();
}

class _LongTextState extends State<_LongText> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    const style = TextStyle(height: 1.8, color: Color(0xFF26334B), fontSize: 14.5);
    final long = widget.text.length > 240 || '\n'.allMatches(widget.text).length > 5;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.text, maxLines: long && !_open ? 5 : null, overflow: long && !_open ? TextOverflow.fade : null, style: style),
        if (long)
          TextButton(
            style: TextButton.styleFrom(padding: EdgeInsets.zero),
            onPressed: () => setState(() => _open = !_open),
            child: Text(_open ? 'عرض أقل' : 'اقرأ الكل'),
          ),
      ],
    );
  }
}

/// Grey shapes in the places of the photo, the name and the choices while the product loads.
class _PageSkeleton extends StatelessWidget {
  const _PageSkeleton();

  @override
  Widget build(BuildContext context) {
    Widget bar(double width, double height) => Container(
          width: width,
          height: height,
          margin: const EdgeInsets.fromLTRB(16, 14, 16, 0),
          decoration: BoxDecoration(color: kPlaceholder, borderRadius: BorderRadius.circular(8)),
        );
    return ListView(
      physics: const NeverScrollableScrollPhysics(),
      children: [
        Container(height: MediaQuery.sizeOf(context).height * 0.48, color: kPlaceholder),
        Align(alignment: AlignmentDirectional.centerStart, child: bar(110, 14)),
        Align(alignment: AlignmentDirectional.centerStart, child: bar(260, 20)),
        Align(alignment: AlignmentDirectional.centerStart, child: bar(140, 28)),
        Row(children: [for (var i = 0; i < 4; i++) Container(width: 46, height: 46, margin: const EdgeInsetsDirectional.only(start: 16, top: 26), decoration: const BoxDecoration(color: kPlaceholder, shape: BoxShape.circle))]),
      ],
    );
  }
}
