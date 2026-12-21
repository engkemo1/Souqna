import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/contact.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/store.dart';
import '../models/story.dart';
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
import '../widgets/story_bar.dart';
import '../widgets/street_strip.dart';
import '../state/buyer.dart';
import 'notifications_screen.dart';
import '../widgets/personal_shelves.dart';
import '../widgets/wheel_banner.dart';
import 'twila_screen.dart';
import 'search_screen.dart';
import 'store_screen.dart';
import 'story_viewer.dart';
import 'stores_screen.dart';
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
  late Future<List<StoryGroup>> _stories = _loadStories();
  Future<List<StoryGroup>> _loadStories() async {
    try {
      return await context.read<Repository>().stories();
    } catch (_) {
      return const <StoryGroup>[]; // stories are optional: the page works without them
    }
  }

  Future<void> _reload() async {
    setState(() {
      _future = context.read<Repository>().marketHome();
      _stories = _loadStories();
    });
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
        bottom: false, // the page scrolls behind the floating bottom bar
        child: FutureBuilder<MarketHome>(
          future: _future,
          builder: (context, snap) {
            final loading = snap.connectionState != ConnectionState.done;
            final home = snap.data;
            final buyer = context.watch<BuyerState>();
            final greet = buyer.signedIn ? _greeting(buyer.name) : null;
            return RefreshIndicator(
              onRefresh: _reload,
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  // A deep-blue header with the greeting, the basket and the search box. It slides away while
                  // scrolling down and comes straight back on the first scroll up.
                  SliverAppBar(
                    floating: true,
                    snap: true,
                    automaticallyImplyLeading: false,
                    backgroundColor: Colors.white,
                    surfaceTintColor: Colors.transparent,
                    elevation: 0,
                    scrolledUnderElevation: 0,
                    toolbarHeight: 64,
                    titleSpacing: 16,
                    shape: const Border(bottom: BorderSide(color: kLine)),
                    title: _HeaderRow(onNotifications: () => _open(const NotificationsScreen())),
                    bottom: PreferredSize(
                      preferredSize: Size.fromHeight(greet == null ? 62 : 94),
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (greet != null)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 6),
                                child: Align(
                                  alignment: AlignmentDirectional.centerStart,
                                  child: Text(greet, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 16, fontWeight: FontWeight.w800)),
                                ),
                              ),
                            _SearchBar(
                              onSearch: () => _open(const SearchScreen(autofocus: true)),
                              onPhoto: () => _open(const VisualSearchScreen()),
                            ),
                          ],
                        ),
                      ),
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

  String _greeting(String name) {
    final h = DateTime.now().hour;
    final hello = h < 12 ? 'صباح الخير' : (h < 18 ? 'نهارك سعيد' : 'مساء الخير');
    return '$hello يا $name 👋';
  }

  List<Widget> _content(MarketHome home) {
    return [
      SliverToBoxAdapter(
        child: FutureBuilder<List<StoryGroup>>(
          future: _stories,
          builder: (context, snap) {
            final groups = snap.data ?? const <StoryGroup>[];
            return StoryBar(groups: groups, onOpen: (i) => _open(StoryViewer(groups: groups, start: i)));
          },
        ),
      ),
      // 2. What is new / on offer today.
      SliverToBoxAdapter(child: ServiceBanners(onOpen: (href) => openAppLink(context, href))),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_top', onOpen: _openAd)),
      SliverToBoxAdapter(child: _TwilaBanner(onTap: () => _open(const TwilaScreen()))),
      const SliverToBoxAdapter(child: WheelBanner()),
      SliverToBoxAdapter(child: _Shortcuts(onOpen: (href) => openAppLink(context, href))),
      SliverToBoxAdapter(
        child: StreetStrip(
          onDepartment: (slug, label) => _open(SearchScreen(title: label, department: slug)),
          onSearch: (q) => _open(SearchScreen(title: q, query: q)),
        ),
      ),
      const SliverToBoxAdapter(child: HourDealBar()),
      SliverToBoxAdapter(child: _TrustStrip(products: home.productCount)),
      // 3. Services, departments, shops.
      ..._departments(home),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_hero', onOpen: _openAd)),
      ..._stores(home),
      // 4. Product shelves.
      for (final shelf in home.shelves) ..._shelf(shelf),
      const SliverToBoxAdapter(child: PersonalShelves()),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_strip', onOpen: _openAd)),
      SliverToBoxAdapter(child: PromoBanners(placement: 'ads', title: 'إعلانات مميزة', onOpen: _openAd)),
      SliverToBoxAdapter(child: PromoBanners(placement: 'market_bottom', onOpen: _openAd)),
      SliverToBoxAdapter(child: _Footer(onOpen: (href) => openAppLink(context, href))),
      const SliverToBoxAdapter(child: SizedBox(height: 118)),
    ];
  }

  List<Widget> _departments(MarketHome home) {
    final list = home.topDepartments;
    if (list.isEmpty) return const [];
    return [
      const SliverToBoxAdapter(child: SectionHeader(title: 'تسوّق حسب القسم')),
      SliverToBoxAdapter(
        child: SizedBox(
          height: 250 / kBannerRatio,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: list.length,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (context, i) {
              final d = list[i];
              return DepartmentCard(
                department: d,
                width: 250,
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
      SliverToBoxAdapter(child: SectionHeader(title: 'محلات بنها', onSeeAll: () => _open(const StoresScreen()))),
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
    final deals = shelf.href.contains('sale=1');
    final list = SizedBox(
      height: 300,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: shelf.items.length,
        separatorBuilder: (_, __) => const SizedBox(width: 12),
        itemBuilder: (context, i) => SizedBox(
          width: 150,
          child: ProductTile(
            product: shelf.items[i],
            onTap: () => openProduct(context, shelf.items[i]),
          ),
        ),
      ),
    );
    final header = SectionHeader(
      title: shelf.title,
      onSeeAll: shelf.href.isEmpty ? null : () => _seeAll(shelf.title, shelf.href),
    );
    if (deals) {
      // The offers shelf stands out: a warm band with the flame, so it is the first thing that catches the eye.
      return [
        SliverToBoxAdapter(
          child: Container(
            margin: const EdgeInsets.only(top: 18),
            padding: const EdgeInsets.only(bottom: 16),
            color: const Color(0xFFFFF0E4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: header),
                    Padding(padding: const EdgeInsets.only(left: 16, top: 6), child: Image.asset('assets/brand/i3d-fire.png', width: 36, height: 36)),
                  ],
                ),
                list,
              ],
            ),
          ),
        ),
      ];
    }
    return [
      SliverToBoxAdapter(child: header),
      SliverToBoxAdapter(child: list),
    ];
  }
}

class _HeaderRow extends StatelessWidget {
  const _HeaderRow({required this.onNotifications});

  final VoidCallback onNotifications;

  Widget _round(Widget child) => Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(
          color: kSurface,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(color: kLine),
        ),
        child: child,
      );

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        // the same wordmark as the website header
        const BrandLogo(height: 40),
        const Spacer(),
        _round(IconButton(tooltip: 'الإشعارات', onPressed: onNotifications, icon: const Icon(LucideIcons.bell, color: kNavy, size: 21))),
        const SizedBox(width: 8),
        _round(const CartButton()),
      ],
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
            borderRadius: BorderRadius.circular(16),
            onTap: onSearch,
            child: Container(
              height: 48,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              decoration: BoxDecoration(
                color: kSurface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: kLine),
              ),
              child: const Row(
                children: [
                  Icon(LucideIcons.search, color: kOrange, size: 20),
                  SizedBox(width: 10),
                  Expanded(child: Text('ابحث عن منتج أو محل', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, color: kMuted))),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Material(
          color: kOrange,
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: onPhoto,
            child: const SizedBox(
              width: 48,
              height: 48,
              child: Icon(LucideIcons.camera, color: Colors.white, size: 22),
            ),
          ),
        ),
      ],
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
    final items = <(String, String, String)>[
      ('assets/brand/i3d-package.png', products > 0 ? '+$products' : 'منتجات', 'منتج'),
      ('assets/brand/i3d-money-bag.png', 'عند الاستلام', 'ادفع بعد ما تجرّب'),
      ('assets/brand/i3d-delivery-truck.png', 'نفس اليوم', 'توصيل داخل بنها'),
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
                  Image.asset(it.$1, width: 34, height: 34),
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

/// Quick ways into the services, with the same 3D pictures used elsewhere in the app.
class _Shortcuts extends StatelessWidget {
  const _Shortcuts({required this.onOpen});

  final void Function(String href) onOpen;

  @override
  Widget build(BuildContext context) {
    const items = <(String, String, String)>[
      ('assets/brand/i3d-camera.png', 'بحث بصورة', '/visual'),
      ('assets/brand/i3d-magnifying-glass-tilted-left.png', 'نوفرهالك', '/request'),
      ('assets/brand/i3d-scissors.png', 'تصميم خاص', '/custom-design'),
      ('assets/brand/i3d-delivery-truck.png', 'تتبّع طلبك', '/track'),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: Row(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => onOpen(items[i].$3),
                child: Container(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                  child: Column(
                    children: [
                      Image.asset(items[i].$1, width: 40, height: 40),
                      const SizedBox(height: 4),
                      Text(items[i].$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: kNavy)),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Entry to Twila, the shopping stylist.
class _TwilaBanner extends StatelessWidget {
  const _TwilaBanner({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: InkWell(
        borderRadius: BorderRadius.circular(22),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xFF0A3A75), kNavy]),
            boxShadow: const [BoxShadow(color: Color(0x2603244D), blurRadius: 16, offset: Offset(0, 8))],
          ),
          child: Row(
            children: [
              Container(
                width: 62,
                height: 62,
                padding: const EdgeInsets.all(2),
                decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle),
                child: ClipOval(child: Image.asset('assets/brand/twila.webp', fit: BoxFit.cover, alignment: Alignment.topCenter)),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('اسأل تويلا', style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
                    SizedBox(height: 2),
                    Text('مساعدة الستايل: قولّي المناسبة والميزانية وترشحلك إطلالة كاملة', style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 12.5, height: 1.4)),
                  ],
                ),
              ),
              const Icon(LucideIcons.chevronLeft, color: Colors.white, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}

/// End of the page: an invitation to open a shop, and a way to reach Twist.
class _Footer extends StatelessWidget {
  const _Footer({required this.onOpen});

  final void Function(String href) onOpen;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 24, 16, 0),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(22)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Image.asset('assets/brand/i3d-shopping-bags.png', width: 44, height: 44),
              const SizedBox(width: 12),
              const Expanded(
                child: Text('عندك محل ملابس؟', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
              ),
            ],
          ),
          const SizedBox(height: 6),
          const Text('افتح محلك على تويست وابدأ تبيع أونلاين لأهل بنها وكل مصر.', style: TextStyle(color: Color(0xFFC2CAD6), height: 1.6)),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(46)),
                  onPressed: () => onOpen('/join'),
                  child: const Text('افتح محلك'),
                ),
              ),
              const SizedBox(width: 10),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Color(0x55FFFFFF))),
                onPressed: () => launchUrl(Uri.parse(Contact.whatsappLink('أهلاً تويست، محتاج مساعدة')), mode: LaunchMode.externalApplication),
                icon: const Icon(LucideIcons.messageCircle, size: 18),
                label: const Text('كلمنا'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
