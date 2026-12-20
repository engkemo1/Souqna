import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/store.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/brand.dart';
import '../widgets/cart_button.dart';
import '../widgets/department_card.dart';
import '../util/app_links.dart';
import '../models/promo.dart';
import '../widgets/hour_deal_bar.dart';
import '../widgets/net_image.dart';
import '../widgets/promo_banners.dart';
import '../widgets/service_banners.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';
import 'search_screen.dart';
import 'store_screen.dart';
import 'visual_search_screen.dart';

/// Marketplace home, laid out like the website: search, trust strip, offers banner,
/// departments, shops and the product shelves. Store owners use their own app, not this one.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late Future<MarketHome> _future = context.read<Repository>().marketHome();

  Future<void> _reload() async {
    setState(() => _future = context.read<Repository>().marketHome());
    await _future;
  }

  void _openAd(AdBanner b) => openAppLink(context, b.href, external: b.external);

  void _open(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  void _seeAll(String title, String href) {
    final t = SearchTarget.fromHref(href);
    _open(SearchScreen(
      title: title,
      department: t.department,
      query: t.query ?? '',
      sale: t.sale,
      sort: t.sort ?? 'relevance',
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: FutureBuilder<MarketHome>(
          future: _future,
          builder: (context, snap) {
            final loading = snap.connectionState != ConnectionState.done;
            final home = snap.data;
            return RefreshIndicator(
              onRefresh: _reload,
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  const SliverToBoxAdapter(child: _LogoRow()),
                  // The search bar stays on screen while the page scrolls: it is the main way in.
                  SliverAppBar(
                    pinned: true,
                    automaticallyImplyLeading: false,
                    toolbarHeight: 66,
                    titleSpacing: 16,
                    backgroundColor: Colors.white,
                    surfaceTintColor: Colors.transparent,
                    title: _SearchBar(
                      onSearch: () => _open(const SearchScreen(autofocus: true)),
                      onPhoto: () => _open(const VisualSearchScreen()),
                    ),
                  ),
                  if (loading) const SliverToBoxAdapter(child: _HomeSkeleton()),
                  if (!loading && snap.hasError)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: ErrorView(message: errorText(snap.error), onRetry: _reload),
                    ),
                  if (home != null) ..._content(home),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  List<Widget> _content(MarketHome home) {
    return [
      // 1. Quick way into a department: labelled round buttons.
      SliverToBoxAdapter(
        child: _DeptChips(
          list: home.topDepartments,
          onTap: (d) => _open(SearchScreen(title: d.name.pick(), department: d.slug)),
        ),
      ),
      // 2. What is new / on offer today.
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_top', onOpen: _openAd)),
      SliverToBoxAdapter(child: ServiceBanners(onOpen: (href) => openAppLink(context, href))),
      const SliverToBoxAdapter(child: HourDealBar()),
      SliverToBoxAdapter(child: _TrustStrip(products: home.productCount)),
      // 3. Services, departments, shops.
      SliverToBoxAdapter(child: _ServiceTiles(onOpen: (href) => openAppLink(context, href))),
      ..._departments(home),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_hero', onOpen: _openAd)),
      ..._stores(home),
      // 4. Product shelves.
      for (final shelf in home.shelves) ..._shelf(shelf),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_strip', onOpen: _openAd)),
      SliverToBoxAdapter(child: PromoBanners(placement: 'ads', title: 'إعلانات مميزة', onOpen: _openAd)),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_bottom', onOpen: _openAd)),
      const SliverToBoxAdapter(child: SizedBox(height: 24)),
    ];
  }

  List<Widget> _departments(MarketHome home) {
    final list = home.topDepartments;
    if (list.isEmpty) return const [];
    return [
      const SliverToBoxAdapter(child: SectionHeader(title: 'تسوّق حسب القسم')),
      SliverToBoxAdapter(
        child: SizedBox(
          height: 300 / kBannerRatio,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: list.length,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (context, i) {
              final d = list[i];
              return DepartmentCard(
                department: d,
                width: 300,
                onTap: () => _open(SearchScreen(title: d.name.pick(), department: d.slug)),
              );
            },
          ),
        ),
      ),
    ];
  }

  List<Widget> _stores(MarketHome home) {
    if (home.stores.isEmpty) return const [];
    return [
      const SliverToBoxAdapter(child: SectionHeader(title: 'محلات بنها')),
      SliverToBoxAdapter(
        child: SizedBox(
          height: 112,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: home.stores.length,
            separatorBuilder: (_, __) => const SizedBox(width: 14),
            itemBuilder: (context, i) => _StoreBubble(
              store: home.stores[i],
              onTap: () => _open(StoreScreen(
                slug: home.stores[i].slug,
                fallbackName: home.stores[i].name.pick(),
              )),
            ),
          ),
        ),
      ),
    ];
  }

  List<Widget> _shelf(Shelf shelf) {
    return [
      SliverToBoxAdapter(
        child: SectionHeader(
          title: shelf.title,
          onSeeAll: shelf.href.isEmpty ? null : () => _seeAll(shelf.title, shelf.href),
        ),
      ),
      SliverToBoxAdapter(
        child: SizedBox(
          height: 300,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: shelf.items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (context, i) => SizedBox(
              width: 156,
              child: ProductTile(
                product: shelf.items[i],
                onTap: () => openProduct(context, shelf.items[i]),
              ),
            ),
          ),
        ),
      ),
    ];
  }
}

class _LogoRow extends StatelessWidget {
  const _LogoRow();

  @override
  Widget build(BuildContext context) {
    return Container(
      color: Colors.white,
      padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
      child: const Row(
        children: [
          BrandLogo(height: 44),
          Spacer(),
          CartButton(),
        ],
      ),
    );
  }
}

class _SearchBar extends StatelessWidget {
  const _SearchBar({required this.onSearch, required this.onPhoto});

  final VoidCallback onSearch;
  final VoidCallback onPhoto;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: onSearch,
            child: Container(
              height: 48,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              decoration: BoxDecoration(
                color: kSurface,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: kLine),
              ),
              child: const Row(
                children: [
                  Icon(Icons.search, color: kMuted),
                  SizedBox(width: 10),
                  Expanded(child: Text('ابحث عن ملابس، أحذية، شنط...', style: TextStyle(color: kMuted))),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Material(
          color: kNavy,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: onPhoto,
            child: const SizedBox(
              width: 48,
              height: 48,
              child: Icon(Icons.photo_camera_outlined, color: Colors.white),
            ),
          ),
        ),
      ],
    );
  }
}

/// Round, labelled department buttons right under the search bar (the fastest way to a department).
class _DeptChips extends StatelessWidget {
  const _DeptChips({required this.list, required this.onTap});

  final List<Department> list;
  final void Function(Department) onTap;

  @override
  Widget build(BuildContext context) {
    if (list.isEmpty) return const SizedBox.shrink();
    return Container(
      color: Colors.white,
      padding: const EdgeInsets.only(bottom: 12),
      child: SizedBox(
        height: 92,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16),
          itemCount: list.length,
          separatorBuilder: (_, __) => const SizedBox(width: 14),
          itemBuilder: (context, i) {
            final d = list[i];
            return InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => onTap(d),
              child: SizedBox(
                width: 68,
                child: Column(
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      decoration: const BoxDecoration(color: Color(0xFFEAF0F8), shape: BoxShape.circle),
                      child: Icon(departmentIcon(d.slug), color: kNavy, size: 28),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      d.name.pick(),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: kNavy),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

/// Grey placeholders while the page loads (instead of a lone spinner), so the layout does not jump.
class _HomeSkeleton extends StatelessWidget {
  const _HomeSkeleton();

  Widget _box(double h, {double? w, double r = 16}) => Container(
        height: h,
        width: w,
        decoration: BoxDecoration(color: kPlaceholder, borderRadius: BorderRadius.circular(r)),
      );

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              for (var i = 0; i < 5; i++) ...[
                Column(children: [_box(56, w: 56, r: 28), const SizedBox(height: 6), _box(10, w: 44, r: 4)]),
                const SizedBox(width: 14),
              ],
            ],
          ),
          const SizedBox(height: 16),
          AspectRatio(aspectRatio: 16 / 9, child: _box(double.infinity, r: 20)),
          const SizedBox(height: 20),
          _box(16, w: 140, r: 4),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(child: _box(190)),
              const SizedBox(width: 12),
              Expanded(child: _box(190)),
            ],
          ),
        ],
      ),
    );
  }
}

class _TrustStrip extends StatelessWidget {
  const _TrustStrip({required this.products});

  final int products;

  @override
  Widget build(BuildContext context) {
    final items = <(IconData, String, String)>[
      (Icons.inventory_2_outlined, products > 0 ? '+$products' : 'منتجات', 'منتج'),
      (Icons.payments_outlined, 'عند الاستلام', 'ادفع بعد ما تجرّب'),
      (Icons.local_shipping_outlined, 'نفس اليوم', 'توصيل داخل بنها'),
    ];
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: kLine),
      ),
      child: Row(
        children: [
          for (final it in items)
            Expanded(
              child: Column(
                children: [
                  Icon(it.$1, color: kOrange, size: 22),
                  const SizedBox(height: 4),
                  Text(
                    it.$2,
                    style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 13),
                  ),
                  Text(it.$3, style: const TextStyle(color: kMuted, fontSize: 10.5)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _StoreBubble extends StatelessWidget {
  const _StoreBubble({required this.store, required this.onTap});

  final Store store;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: SizedBox(
        width: 78,
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(2.5),
              decoration: const BoxDecoration(shape: BoxShape.circle, color: kOrange),
              child: Container(
                padding: const EdgeInsets.all(2),
                decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),
                child: ClipOval(
                  child: SizedBox(
                    width: 62,
                    height: 62,
                    child: NetImage(url: store.logo?.url(preferred: 'thumb')),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              store.name.pick(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: kNavy),
            ),
          ],
        ),
      ),
    );
  }
}

/// The four services under the banner (same shortcuts as the website).
class _ServiceTiles extends StatelessWidget {
  const _ServiceTiles({required this.onOpen});

  final void Function(String href) onOpen;

  @override
  Widget build(BuildContext context) {
    final tiles = <(IconData, String, String)>[
      (Icons.photo_camera_outlined, 'بحث بصورة', '/visual'),
      (Icons.manage_search, 'نوفرهالك', '/request'),
      (Icons.checkroom_outlined, 'تصميم خاص', '/custom-design'),
      (Icons.local_shipping_outlined, 'تتبّع طلبي', '/track'),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: Row(
        children: [
          for (final t in tiles)
            Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () => onOpen(t.$3),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Column(
                    children: [
                      Container(
                        width: 54,
                        height: 54,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: kLine),
                        ),
                        child: Icon(t.$1, color: kNavy),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        t.$2,
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: kNavy),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
