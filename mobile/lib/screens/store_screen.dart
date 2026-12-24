import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/follow_button.dart';
import '../widgets/net_image.dart';
import '../util/format.dart';
import '../widgets/product_tile.dart';
import '../widgets/scroll_top_button.dart';
import 'product_screen.dart';

const _sortLabels = <String, String>{
  'featured': 'الأكثر ملاءمة',
  'newest': 'الأحدث',
  'best': 'الأكثر مبيعاً',
  'price_asc': 'السعر: من الأقل',
  'price_desc': 'السعر: من الأعلى',
};

/// One shop: search, category chips, sort, and an endless product grid.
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
  final List<ProductCard> _items = [];

  StoreHome? _home;
  String? _error;
  bool _loading = true;
  bool _loadingMore = false;
  bool _hasMore = true;
  int _page = 0;
  String? _category;
  String _sort = 'featured';
  String _query = '';

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _bootstrap();
  }

  @override
  void dispose() {
    _scroll.dispose();
    _search.dispose();
    super.dispose();
  }

  Repository get _repo => context.read<Repository>();

  Future<void> _bootstrap() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final home = await _repo.storeHome(widget.slug);
      if (!mounted) return;
      _home = home;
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

  void _onScroll() {
    if (!_scroll.hasClients) return;
    if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 400) {
      _fetch(reset: false);
    }
  }

  Future<void> _fetch({required bool reset}) async {
    if (!reset && (!_hasMore || _loadingMore || _loading)) return;
    final nextPage = reset ? 1 : _page + 1;
    setState(() {
      if (reset) {
        _loading = true;
      } else {
        _loadingMore = true;
      }
      _error = null;
    });
    try {
      final result = await _repo.products(
        widget.slug,
        page: nextPage,
        sort: _sort,
        category: _category,
        search: _query,
      );
      if (!mounted) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(result.items);
        _page = nextPage;
        _hasMore = nextPage < result.pages;
        _loading = false;
        _loadingMore = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = errorText(e);
      });
    }
  }

  void _setCategory(String? slug) {
    setState(() => _category = slug);
    _fetch(reset: true);
  }

  void _setSort(String sort) {
    setState(() => _sort = sort);
    _fetch(reset: true);
  }

  void _submitSearch(String value) {
    final term = value.trim();
    if (term == _query) return;
    setState(() => _query = term);
    _fetch(reset: true);
  }

  void _openProduct(ProductCard product) {
    final home = _home;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ProductScreen(
          storeSlug: widget.slug,
          storeName: home?.store.name.pick() ?? widget.fallbackName,
          productSlug: product.slug,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _home?.store.name.pick() ?? widget.fallbackName;
    return Scaffold(
      floatingActionButton: ScrollTopButton(controller: _scroll),
      floatingActionButtonLocation: FloatingActionButtonLocation.startFloat,
      appBar: brandAppBar(title: Text(title), actions: const [CartButton()]),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading && _items.isEmpty && _error == null) return const LoadingView();
    if (_error != null && _items.isEmpty) {
      return ErrorView(message: _error!, onRetry: _bootstrap);
    }
    final categories = _home?.categories ?? const <StoreCategory>[];
    return RefreshIndicator(
      onRefresh: () => _fetch(reset: true),
      child: CustomScrollView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (_home != null) SliverToBoxAdapter(child: _hero(_home!.store)),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
              child: TextField(
                controller: _search,
                textInputAction: TextInputAction.search,
                onSubmitted: _submitSearch,
                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: kNavy),
                decoration: const InputDecoration(
                  hintText: 'ابحث في المحل',
                  hintStyle: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, color: kMuted),
                  filled: true,
                  fillColor: kSurface,
                  prefixIcon: Icon(LucideIcons.search, size: 20, color: kMuted),
                ),
              ),
            ),
          ),
          if (categories.isNotEmpty)
            SliverToBoxAdapter(
              child: SizedBox(
                height: 52,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  children: [
                    _chip('الكل', _category == null, () => _setCategory(null)),
                    for (final c in categories)
                      _chip(
                        '${c.name.pick()} (${c.count})',
                        _category == c.slug,
                        () => _setCategory(c.slug),
                      ),
                  ],
                ),
              ),
            ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              child: Row(
                children: [
                  const Text('ترتيب:', style: TextStyle(color: kMuted)),
                  const SizedBox(width: 8),
                  DropdownButton<String>(
                    value: _sort,
                    underline: const SizedBox.shrink(),
                    items: [
                      for (final entry in _sortLabels.entries)
                        DropdownMenuItem(value: entry.key, child: Text(entry.value)),
                    ],
                    onChanged: (value) {
                      if (value != null) _setSort(value);
                    },
                  ),
                ],
              ),
            ),
          ),
          if (_items.isEmpty)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: EmptyView(message: 'مفيش منتجات مطابقة', icon: Icons.search_off),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.all(12),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 14,
                  crossAxisSpacing: 12,
                  mainAxisExtent: productTileHeight(context, (MediaQuery.sizeOf(context).width - 36) / 2),
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, i) => ProductTile(
                    product: _items[i],
                    storeSlug: widget.slug,
                    storeName: _home?.store.name.pick() ?? widget.fallbackName,
                    onTap: () => _openProduct(_items[i]),
                  ),
                  childCount: _items.length,
                ),
              ),
            ),
          if (_loadingMore)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Center(child: CircularProgressIndicator()),
              ),
            ),
        ],
      ),
    );
  }

  Widget _hero(Store store) {
    final tagline = store.tagline.pick();
    final facts = <(IconData, String)>[
      if (store.rating != null && store.ratingCount > 0) (Icons.star_rounded, '${store.rating!.toStringAsFixed(1)} (${store.ratingCount})'),
      if (store.productCount != null) (LucideIcons.packageCheck, '${store.productCount} منتج'),
      if (store.shippingFee != null) (LucideIcons.truck, store.shippingFee == 0 ? 'توصيل مجاني' : 'توصيل ${formatEgp(store.shippingFee!)}'),
      if (store.freeShippingOver != null) (LucideIcons.gift, 'مجاني فوق ${formatEgp(store.freeShippingOver!)}'),
    ];
    return Column(
      children: [
        Stack(
          clipBehavior: Clip.none,
          children: [
            SizedBox(
              height: 150,
              width: double.infinity,
              child: NetImage(url: store.cover?.url(preferred: 'md')),
            ),
            Positioned(
              right: 16,
              bottom: -30,
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                child: ClipOval(
                  child: SizedBox(width: 64, height: 64, child: NetImage(url: store.logo?.url(preferred: 'thumb'))),
                ),
              ),
            ),
          ],
        ),
        Container(
          width: double.infinity,
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(16, 38, 16, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(store.name.pick(), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy)),
              if (tagline.isNotEmpty) Text(tagline, style: const TextStyle(color: kMuted)),
              if (facts.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 14,
                  runSpacing: 6,
                  children: [
                    for (final f in facts)
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(f.$1, size: 16, color: kOrange),
                          const SizedBox(width: 4),
                          Text(f.$2, style: const TextStyle(fontSize: 12.5, color: kMuted)),
                        ],
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 14),
              SizedBox(width: double.infinity, child: FollowButton(slug: widget.slug)),
              const SizedBox(height: 8),
              Row(
                children: [
                  if ((store.phone ?? '').isNotEmpty) ...[
                    Expanded(child: _action(LucideIcons.phone, 'اتصل', () => _launch('tel:${store.phone}'))),
                    const SizedBox(width: 8),
                  ],
                  if (_wa(store) != null) ...[
                    Expanded(child: _action(LucideIcons.messageCircle, 'واتساب', () => _launch('https://wa.me/${_wa(store)}'), color: const Color(0xFF1FA855))),
                    const SizedBox(width: 8),
                  ],
                  Expanded(
                    child: _action(LucideIcons.share2, 'شارك', () {
                      Clipboard.setData(ClipboardData(text: 'https://twistegy.com/s/${store.slug}'));
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخ رابط المحل')));
                    }),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  /// WhatsApp wants the number in international form without a plus sign.
  String? _wa(Store store) {
    final digits = (store.whatsapp ?? store.phone ?? '').replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length < 8) return null;
    return digits.startsWith('0') ? '2$digits' : digits;
  }

  Future<void> _launch(String url) async {
    final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    if (!ok && mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('مش قادر أفتح الرابط')));
  }

  Widget _action(IconData icon, String label, VoidCallback onTap, {Color color = kNavy}) {
    return OutlinedButton.icon(
      onPressed: onTap,
      icon: Icon(icon, size: 17, color: color),
      label: Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w700)),
      style: OutlinedButton.styleFrom(side: const BorderSide(color: kLine), padding: const EdgeInsets.symmetric(vertical: 10), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
    );
  }

  Widget _chip(String label, bool selected, VoidCallback onTap) {
    return Padding(
      padding: const EdgeInsets.only(left: 8),
      child: ChoiceChip(
        label: Text(label),
        selected: selected,
        onSelected: (_) => onTap(),
        selectedColor: kNavy,
        labelStyle: TextStyle(color: selected ? Colors.white : kNavy, fontWeight: FontWeight.w600),
        backgroundColor: Colors.white,
        side: const BorderSide(color: kLine),
        showCheckmark: false,
      ),
    );
  }
}
