import 'dart:async';
import 'dart:math';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../theme.dart';
import '../util/journey.dart';
import '../util/format.dart';
import '../util/photo_cache.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/follow_button.dart';
import '../widgets/net_image.dart';
import '../widgets/product_tile.dart';
import '../widgets/scroll_top_button.dart';
import '../widgets/store_about_sheet.dart';
import '../widgets/store_logo.dart';
import 'product_screen.dart';

const _sortLabels = <String, String>{
  'featured': 'الأكثر ملاءمة',
  'newest': 'الأحدث',
  'best': 'الأكثر مبيعاً',
  'price_asc': 'السعر: من الأقل',
  'price_desc': 'السعر: من الأعلى',
};

/// One shop. The cover folds into a slim bar with the shop's logo and name, the search and the sections stay in reach
/// while scrolling, and the best sellers come before the endless product grid.
class StoreScreen extends StatefulWidget {
  const StoreScreen({super.key, required this.slug, this.fallbackName = ''});

  final String slug;
  final String fallbackName;

  @override
  State<StoreScreen> createState() => _StoreScreenState();
}

class _StoreScreenState extends State<StoreScreen> {
  final _scroll = ScrollController();
  final _search = TextEditingController();
  final _folded = ValueNotifier<bool>(false);
  final List<ProductCard> _items = [];
  List<ProductCard> _best = const [];

  StoreHome? _home;
  String? _error;
  bool _loading = true;
  bool _loadingMore = false;
  bool _hasMore = true;
  int _page = 0;
  int _total = 0;
  int _gen = 0; // a newer filter makes older answers irrelevant
  double _foldAt = 120;
  String? _category;
  String _sort = 'featured';
  String _query = '';
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _bootstrap();
    Journey.page('/s/${widget.slug}', widget.fallbackName);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _scroll.dispose();
    _search.dispose();
    _folded.dispose();
    super.dispose();
  }

  Repository get _repo => context.read<Repository>();
  String get _name => _home?.store.name.pick() ?? widget.fallbackName;
  bool get _filtered => _category != null || _query.isNotEmpty || _sort != 'featured';

  Future<void> _bootstrap() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final home = await _repo.storeHome(widget.slug);
      if (!mounted) return;
      setState(() => _home = home);
      if ((home.store.productCount ?? 0) >= 12) _loadBest();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = errorText(e);
      });
      return;
    }
    await _fetch(reset: true);
  }

  /// The best sellers strip is an extra: when it fails the page is simply shorter.
  Future<void> _loadBest() async {
    try {
      final r = await _repo.products(widget.slug, sort: 'best');
      if (mounted) setState(() => _best = r.items.where((p) => !p.isOutOfStock && p.image != null).take(10).toList());
    } catch (_) {}
  }

  void _onScroll() {
    if (!_scroll.hasClients) return;
    _folded.value = _scroll.offset > _foldAt;
    if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 900 && _error == null) _fetch(reset: false);
  }

  Future<void> _fetch({required bool reset}) async {
    if (!reset && (!_hasMore || _loadingMore || _loading)) return;
    final gen = ++_gen;
    final nextPage = reset ? 1 : _page + 1;
    setState(() {
      if (reset) {
        _loading = true;
        _loadingMore = false;
      } else {
        _loadingMore = true;
      }
      _error = null;
    });
    try {
      final result = await _repo.products(widget.slug, page: nextPage, sort: _sort, category: _category, search: _query);
      if (!mounted || gen != _gen) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(result.items);
        _total = result.total;
        _page = nextPage;
        _hasMore = nextPage < result.pages;
        _loading = false;
        _loadingMore = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        if (reset) _items.clear();
        _loading = false;
        _loadingMore = false;
        _error = errorText(e);
      });
    }
  }

  /// A new filter starts from the top of the products, not from the middle of the old list.
  void _refilter(VoidCallback change) {
    setState(change);
    if (_scroll.hasClients && _scroll.offset > _foldAt + 60) _scroll.jumpTo(_foldAt + 60);
    _fetch(reset: true);
  }

  void _onSearch(String value) {
    setState(() {}); // the clear button follows the text
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 500), () => _submitSearch(value));
  }

  void _submitSearch(String value) {
    _debounce?.cancel();
    final term = value.trim();
    if (!mounted || term == _query) return;
    _refilter(() => _query = term);
  }

  Future<void> _pickSort() async {
    final pick = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (s) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Padding(padding: EdgeInsets.only(bottom: 6), child: Text('رتّب المنتجات', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
          for (final e in _sortLabels.entries)
            ListTile(
              title: Text(e.value, style: TextStyle(fontWeight: e.key == _sort ? FontWeight.w800 : FontWeight.w500, color: kNavy)),
              trailing: e.key == _sort ? const Icon(LucideIcons.check, color: kOrange, size: 20) : null,
              onTap: () => Navigator.pop(s, e.key),
            ),
        ]),
      ),
    );
    if (pick != null && pick != _sort && mounted) _refilter(() => _sort = pick);
  }

  void _openProduct(ProductCard product) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => ProductScreen(storeSlug: widget.slug, storeName: _name, productSlug: product.slug)));
  }

  Future<void> _launch(String url) async {
    final messenger = ScaffoldMessenger.of(context);
    final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    if (!ok) messenger.showSnackBar(const SnackBar(content: Text('مش قادر أفتح الرابط')));
  }

  void _share() => Share.share('$_name على Twist\nhttps://twistegy.com/s/${widget.slug}');

  /// WhatsApp wants the number in international form without a plus sign.
  String? _wa(Store store) {
    final digits = (store.whatsapp ?? store.phone ?? '').replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length < 8) return null;
    return digits.startsWith('0') ? '2$digits' : digits;
  }

  @override
  Widget build(BuildContext context) {
    final home = _home;
    if (home == null) {
      return Scaffold(appBar: AppBar(title: Text(widget.fallbackName)), body: _error != null ? ErrorView(message: _error!, onRetry: _bootstrap) : const _StoreSkeleton());
    }
    final top = MediaQuery.paddingOf(context).top;
    final width = MediaQuery.sizeOf(context).width;
    final ratio = home.store.cover?.ratio ?? 2.0;
    // a wide cover is shown whole; a tall one is limited so the products are not pushed off the first screen
    final photo = (width / ratio).clamp(width * .40, width * .58).toDouble();
    _foldAt = max(40, photo - kToolbarHeight - 24);
    final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
    final pinned = 62.0 + (home.categories.isEmpty ? 0 : 34 + 18 * scale);
    return Scaffold(
      backgroundColor: Colors.white,
      floatingActionButton: ScrollTopButton(controller: _scroll),
      floatingActionButtonLocation: FloatingActionButtonLocation.startFloat,
      body: RefreshIndicator(
        edgeOffset: top + kToolbarHeight,
        onRefresh: _bootstrap,
        child: CustomScrollView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            _bar(home.store, photo),
            SliverToBoxAdapter(child: _info(home.store)),
            SliverPersistentHeader(pinned: true, delegate: _PinnedBar(height: pinned, child: _tools(home.categories))),
            if (_best.length >= 4 && !_filtered) SliverToBoxAdapter(child: _bestStrip()),
            SliverToBoxAdapter(child: _gridHead()),
            ..._products(width),
          ],
        ),
      ),
    );
  }

  /* ------------------------------------------------------------ the cover */

  Widget _circle(IconData icon, String tip, VoidCallback onTap) => Center(
        child: Tooltip(
          message: tip,
          child: Material(
            color: const Color(0xFFEAF0F8),
            shape: const CircleBorder(),
            child: InkWell(customBorder: const CircleBorder(), onTap: onTap, child: SizedBox(width: 42, height: 42, child: Icon(icon, size: 20, color: kNavy))),
          ),
        ),
      );

  Widget _bar(Store store, double photo) => ValueListenableBuilder<bool>(
        valueListenable: _folded,
        builder: (context, folded, _) => SliverAppBar(
          pinned: true,
          expandedHeight: photo,
          toolbarHeight: kToolbarHeight,
          backgroundColor: folded ? Colors.white : shopDark(store),
          surfaceTintColor: Colors.transparent,
          shape: folded ? const Border(bottom: BorderSide(color: kLine)) : const Border(),
          systemOverlayStyle: folded ? SystemUiOverlayStyle.dark : SystemUiOverlayStyle.light,
          automaticallyImplyLeading: false,
          leadingWidth: 60,
          leading: Navigator.of(context).canPop() ? _circle(LucideIcons.arrowRight, 'رجوع', () => Navigator.of(context).maybePop()) : null,
          titleSpacing: 4,
          title: AnimatedOpacity(
            opacity: folded ? 1 : 0,
            duration: const Duration(milliseconds: 160),
            child: Row(children: [
              StoreLogo(store: store, size: 34),
              const SizedBox(width: 9),
              Expanded(child: Text(_name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: kNavy))),
            ]),
          ),
          actions: [_circle(LucideIcons.share2, 'شارك المحل', _share), const SizedBox(width: 8), const Center(child: CartButton()), const SizedBox(width: 8)],
          flexibleSpace: ClipRect(
            child: Stack(fit: StackFit.expand, children: [
              _cover(store),
              const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.center, colors: [Color(0x59000000), Color(0x00000000)]))),
              // the photo melts into the shop's own colour, which carries on under it
              Align(
                alignment: Alignment.bottomCenter,
                child: FractionallySizedBox(
                  heightFactor: .5,
                  widthFactor: 1,
                  child: DecoratedBox(
                    decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [shopDark(store), shopDark(store).withValues(alpha: 0)])),
                  ),
                ),
              ),
              AnimatedOpacity(opacity: folded ? 1 : 0, duration: const Duration(milliseconds: 160), child: const ColoredBox(color: Colors.white)),
            ]),
          ),
        ),
      );

  Widget _cover(Store store) {
    final cover = store.cover;
    final color = storeColor(store);
    if (cover == null) {
      final dark = Color.lerp(color, Colors.black, .45)!;
      return DecoratedBox(
        decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [color, dark])),
        child: Align(alignment: const Alignment(-.8, .2), child: Icon(Icons.storefront_rounded, size: 120, color: Colors.white.withValues(alpha: .10))),
      );
    }
    if ((cover.ratio ?? 2) < 1.7) return NetImage.media(cover);
    // a banner with words on it: the whole picture, and its own blurred colours behind the status bar
    return Stack(fit: StackFit.expand, children: [
      // read at 20 pixels and stretched, it is already a blur; a real blur filter was worked out again on every step of the scroll
      if ((cover.url(preferred: 'thumb') ?? '').isNotEmpty)
        Image(
          image: ResizeImage(CachedNetworkImageProvider(cover.url(preferred: 'thumb')!, cacheManager: photoCache), width: 20),
          fit: BoxFit.cover,
          filterQuality: FilterQuality.high,
          errorBuilder: (_, __, ___) => const SizedBox.shrink(),
        ),
      Align(alignment: Alignment.bottomCenter, child: Padding(padding: const EdgeInsets.only(bottom: 14), child: AspectRatio(aspectRatio: cover.ratio ?? 2, child: NetImage.media(cover, fit: BoxFit.contain)))),
    ]);
  }

  /* ------------------------------------------------------------- the shop */

  Widget _info(Store store) {
    final tagline = store.tagline.pick();
    final hours = store.hours?.at(DateTime.now());
    final wa = _wa(store);
    final phone = store.phone ?? '';
    final facts = <(IconData, Color, String, String)>[
      if (store.rating != null && store.ratingCount > 0) (Icons.star_rounded, const Color(0xFFF5A300), store.rating!.toStringAsFixed(1), '${store.ratingCount} تقييم'),
      if ((store.productCount ?? 0) > 0) (LucideIcons.package, Colors.white, '${store.productCount}', 'منتج'),
      if (store.shippingFee != null) (LucideIcons.truck, Colors.white, store.shippingFee == 0 ? 'مجاني' : formatEgp(store.shippingFee!), 'التوصيل'),
      if (store.freeShippingOver != null && store.shippingFee != 0) (LucideIcons.gift, const Color(0xFFFFB27A), formatEgp(store.freeShippingOver!), 'توصيل مجاني فوق'),
    ];
    final notes = <(IconData, String)>[
      if (store.offerBadge.isNotEmpty) (LucideIcons.ticketPercent, store.offerBadge),
      if (store.sameDay) (LucideIcons.truck, store.sameDayUntil.isEmpty ? 'توصيل النهاردة' : 'اطلب قبل ${store.sameDayUntil} يوصلك النهاردة'),
    ];
    const soft = Color(0xD1FFFFFF);
    return Container(
      color: shopDark(store),
      padding: const EdgeInsets.fromLTRB(16, 2, 16, 18),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          StoreLogo(store: store, size: 72),
          const SizedBox(width: 13),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 23, fontWeight: FontWeight.w900, color: Colors.white, height: 1.3)),
              if (tagline.isNotEmpty) Text(tagline, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: soft, fontSize: 13, height: 1.5)),
              if (hours != null)
                Padding(
                  padding: const EdgeInsets.only(top: 3),
                  child: Row(children: [
                    Container(width: 7, height: 7, decoration: BoxDecoration(color: hours.$1 ? const Color(0xFF34D399) : const Color(0xFFF87171), shape: BoxShape.circle)),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        hours.$1 ? 'مفتوح دلوقتي · لحد ${StoreHours.clock(hours.$2!)}' : (hours.$2 == null ? 'مقفول دلوقتي · اطلب ويتجهزلك' : 'مقفول دلوقتي · بيفتح ${StoreHours.clock(hours.$2!)}'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ]),
                ),
            ]),
          ),
        ]),
        if (facts.isNotEmpty) ...[
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.symmetric(vertical: 11),
            decoration: BoxDecoration(color: const Color(0x1FFFFFFF), borderRadius: BorderRadius.circular(18)),
            child: IntrinsicHeight(
              child: Row(children: [
                for (var i = 0; i < facts.length; i++) ...[
                  if (i > 0) const VerticalDivider(width: 1, color: Color(0x33FFFFFF)),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: Column(children: [
                        Icon(facts[i].$1, size: 18, color: facts[i].$2),
                        const SizedBox(height: 3),
                        FittedBox(child: Text(facts[i].$3, style: const TextStyle(fontWeight: FontWeight.w900, color: Colors.white, fontSize: 13.5))),
                        FittedBox(child: Text(facts[i].$4, style: const TextStyle(color: soft, fontSize: 11))),
                      ]),
                    ),
                  ),
                ],
              ]),
            ),
          ),
        ],
        for (final n in notes)
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(14)),
            child: Row(children: [Icon(n.$1, size: 18, color: kOrangeInk), const SizedBox(width: 8), Expanded(child: Text(n.$2, style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 13)))]),
          ),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: FollowButton(slug: widget.slug, onDark: true)),
          if (wa != null) _square(LucideIcons.messageCircle, 'واتساب', () => _launch('https://wa.me/$wa')),
          if (phone.isNotEmpty) _square(LucideIcons.phone, 'اتصل بالمحل', () => _launch('tel:$phone')),
          _square(LucideIcons.info, 'عن المحل', () => showStoreAbout(context, store)),
        ]),
      ]),
    );
  }

  Widget _square(IconData icon, String tip, VoidCallback onTap) => Padding(
        padding: const EdgeInsetsDirectional.only(start: 8),
        child: Tooltip(
          message: tip,
          child: Material(
            color: const Color(0x24FFFFFF),
            borderRadius: BorderRadius.circular(16),
            child: InkWell(borderRadius: BorderRadius.circular(16), onTap: onTap, child: SizedBox(width: 50, height: 50, child: Icon(icon, size: 20, color: Colors.white))),
          ),
        ),
      );

  /* ------------------------------------------------- search and sections */

  Widget _tools(List<StoreCategory> categories) => Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 6),
          child: Row(children: [
            Expanded(
              child: SizedBox(
                height: 46,
                child: TextField(
                  controller: _search,
                  textInputAction: TextInputAction.search,
                  onChanged: _onSearch,
                  onSubmitted: _submitSearch,
                  textAlignVertical: TextAlignVertical.center,
                  style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: kNavy),
                  decoration: InputDecoration(
                    hintText: 'ابحث في المحل',
                    hintStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: kMuted),
                    filled: true,
                    fillColor: kSurface,
                    contentPadding: EdgeInsets.zero,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(15), borderSide: BorderSide.none),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(15), borderSide: BorderSide.none),
                    prefixIcon: const Icon(LucideIcons.search, size: 19, color: kMuted),
                    suffixIcon: _search.text.isEmpty
                        ? null
                        : IconButton(
                            tooltip: 'امسح البحث',
                            icon: const Icon(LucideIcons.x, size: 17, color: kMuted),
                            onPressed: () {
                              _search.clear();
                              _submitSearch('');
                              setState(() {});
                            },
                          ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            Tooltip(
              message: 'الترتيب',
              child: Material(
                color: _sort == 'featured' ? kSurface : kNavy,
                borderRadius: BorderRadius.circular(15),
                child: InkWell(borderRadius: BorderRadius.circular(15), onTap: _pickSort, child: SizedBox(width: 46, height: 46, child: Icon(Icons.swap_vert_rounded, size: 22, color: _sort == 'featured' ? kNavy : Colors.white))),
              ),
            ),
          ]),
        ),
        if (categories.isNotEmpty)
          Expanded(
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(16, 2, 16, 8),
              children: [
                _tab('الكل', _category == null, () => _refilter(() => _category = null)),
                for (final c in categories) _tab(c.name.pick(), _category == c.slug, () => _refilter(() => _category = c.slug), count: c.count),
              ],
            ),
          ),
      ]);

  Widget _tab(String label, bool on, VoidCallback onTap, {int count = 0}) => Padding(
        padding: const EdgeInsetsDirectional.only(end: 8),
        child: Semantics(
          selected: on,
          button: true,
          child: Material(
            color: on ? kNavy : Colors.white,
            shape: StadiumBorder(side: BorderSide(color: on ? kNavy : kLine)),
            child: InkWell(
              customBorder: const StadiumBorder(),
              onTap: on ? null : onTap,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 15),
                child: Center(
                  child: Text.rich(
                    TextSpan(text: label, children: [if (count > 0) TextSpan(text: '  $count', style: TextStyle(fontSize: 11, color: on ? Colors.white70 : kMuted))]),
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: on ? Colors.white : kNavy),
                  ),
                ),
              ),
            ),
          ),
        ),
      );

  /* --------------------------------------------------------- the products */

  Widget _bestStrip() {
    final h = 134.0 * 1.2 + 52 * MediaQuery.textScalerOf(context).scale(1);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Padding(padding: EdgeInsets.fromLTRB(16, 12, 16, 10), child: Text('الأكثر مبيعاً في المحل', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, color: kNavy))),
      SizedBox(
        height: h,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          itemCount: _best.length,
          separatorBuilder: (_, __) => const SizedBox(width: 10),
          itemBuilder: (_, i) {
            final p = _best[i];
            return SizedBox(
              width: 134,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => _openProduct(p),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(16), child: SizedBox(width: 134, child: NetImage.media(p.image)))),
                  const SizedBox(height: 6),
                  Text(p.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: kNavy)),
                  Row(children: [
                    Flexible(child: Text(formatEgp(p.price), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900, color: p.discount > 0 ? kSale : kNavy))),
                    if (p.discount > 0) Text('-${p.discount}%  ', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: kSale)),
                  ]),
                ]),
              ),
            );
          },
        ),
      ),
    ]);
  }

  Widget _gridHead() {
    String? section;
    for (final c in _home?.categories ?? const <StoreCategory>[]) {
      if (c.slug == _category) section = c.name.pick();
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 2),
      child: Row(children: [
        Expanded(child: Text(_query.isNotEmpty ? 'نتايج «$_query»' : (section ?? 'كل المنتجات'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5, color: kNavy))),
        if (_loading)
          const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: kOrange))
        else if (_total > 0)
          Text(_sort == 'featured' ? '$_total منتج' : '$_total منتج · ${_sortLabels[_sort]}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
      ]),
    );
  }

  List<Widget> _products(double width) {
    final grid = SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 14, crossAxisSpacing: 12, mainAxisExtent: productTileHeight(context, (width - 36) / 2));
    if (_items.isEmpty) {
      if (_loading) {
        return [
          SliverPadding(
            padding: const EdgeInsets.all(12),
            sliver: SliverGrid(gridDelegate: grid, delegate: SliverChildBuilderDelegate((_, __) => const _Box(radius: 20), childCount: 4)),
          ),
        ];
      }
      if (_error != null) return [SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.symmetric(vertical: 40), child: ErrorView(message: _error!, onRetry: () => _fetch(reset: true))))];
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 44),
            child: Column(children: [
              const EmptyView(message: 'مفيش منتجات مطابقة', icon: Icons.search_off),
              if (_filtered)
                TextButton(
                  onPressed: () {
                    _search.clear();
                    _refilter(() {
                      _query = '';
                      _category = null;
                      _sort = 'featured';
                    });
                  },
                  child: const Text('اعرض كل المنتجات'),
                ),
            ]),
          ),
        ),
      ];
    }
    return [
      SliverPadding(
        padding: const EdgeInsets.all(12),
        sliver: SliverGrid(
          gridDelegate: grid,
          delegate: SliverChildBuilderDelegate(
            (context, i) => ProductTile(product: _items[i], storeSlug: widget.slug, storeName: _name, showStore: false, onTap: () => _openProduct(_items[i])),
            childCount: _items.length,
          ),
        ),
      ),
      SliverToBoxAdapter(
        child: Padding(
          padding: EdgeInsets.fromLTRB(16, 8, 16, 28 + MediaQuery.paddingOf(context).bottom),
          child: Center(
            child: _loadingMore
                ? const CircularProgressIndicator()
                : _error != null
                    ? TextButton.icon(onPressed: () => _fetch(reset: false), icon: const Icon(LucideIcons.refreshCw, size: 17), label: const Text('مكملش التحميل، جرّب تاني'))
                    : const SizedBox.shrink(),
          ),
        ),
      ),
    ];
  }
}

class _PinnedBar extends SliverPersistentHeaderDelegate {
  const _PinnedBar({required this.height, required this.child});

  final double height;
  final Widget child;

  @override
  double get minExtent => height;

  @override
  double get maxExtent => height;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) => SizedBox.expand(
        child: DecoratedBox(
          decoration: BoxDecoration(color: Colors.white, border: Border(bottom: BorderSide(color: overlapsContent ? kLine : Colors.white))),
          child: Material(color: Colors.transparent, child: child),
        ),
      );

  @override
  bool shouldRebuild(_PinnedBar old) => true; // the search text and the chosen section live in the page
}

class _Box extends StatelessWidget {
  const _Box({this.width, this.height, this.radius = 14});

  final double? width;
  final double? height;
  final double radius;

  @override
  Widget build(BuildContext context) => Container(width: width, height: height, decoration: BoxDecoration(color: kPlaceholder, borderRadius: BorderRadius.circular(radius)));
}

/// The shape of the page while the shop loads, instead of a bare spinner.
class _StoreSkeleton extends StatelessWidget {
  const _StoreSkeleton();

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'بيحمّل المحل',
        child: ListView(
          physics: const NeverScrollableScrollPhysics(),
          children: const [
            _Box(height: 170, radius: 0),
            Padding(
              padding: EdgeInsets.all(16),
              child: Column(children: [
                Row(children: [
                  _Box(width: 72, height: 72, radius: 19),
                  SizedBox(width: 13),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [_Box(width: 150, height: 18), SizedBox(height: 9), _Box(width: 210, height: 13)])),
                ]),
                SizedBox(height: 16),
                _Box(height: 70, width: double.infinity, radius: 18),
                SizedBox(height: 12),
                _Box(height: 48, width: double.infinity),
                SizedBox(height: 16),
                Row(children: [Expanded(child: _Box(height: 230, radius: 20)), SizedBox(width: 12), Expanded(child: _Box(height: 230, radius: 20))]),
              ]),
            ),
          ],
        ),
      );
}
