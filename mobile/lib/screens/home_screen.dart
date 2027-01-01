import 'package:flutter/material.dart';
import '../widgets/fav_button.dart';
import '../widgets/scroll_top_button.dart';
import '../widgets/notif_button.dart';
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
import '../util/app_links.dart';
import '../models/promo.dart';
import '../widgets/hour_deal_bar.dart';
import '../widgets/more_departments.dart';
import '../widgets/promo_banners.dart';
import '../widgets/service_banners.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';
import '../widgets/story_bar.dart';
import '../widgets/street_strip.dart';
import '../state/buyer.dart';
import '../widgets/personal_shelves.dart';
import '../widgets/wheel_banner.dart';
import 'search_screen.dart';
import 'store_screen.dart';
import 'story_viewer.dart';
import 'stores_screen.dart';
import 'visual_search_screen.dart';
import '../widgets/day_looks.dart';
import '../widgets/store_logo.dart';
import '../widgets/worn_strip.dart';

/// Marketplace home. The first screen says what Twist is and where to go: search, the street of shops
/// (the way into the departments), the two services and the offers. Then the banner, what they looked at before, the shelves and the shops. Store owners use their own app, not this one.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _loadCached();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  late Future<MarketHome> _future = context.read<Repository>().marketHome();
  MarketHome? _cached; // the last visit's page: shown at once while the fresh one loads
  late Future<List<StoryGroup>> _stories = _loadStories();
  Future<List<StoryGroup>> _loadStories() async {
    try {
      return await context.read<Repository>().stories();
    } catch (_) {
      return const <StoryGroup>[]; // stories are optional: the page works without them
    }
  }

  Future<void> _reload() async {
    final repo = context.read<Repository>()..forget();
    setState(() {
      _future = repo.marketHome();
      _stories = _loadStories();
    });
    try {
      await _future;
    } catch (_) {
      // The page itself says what went wrong.
    }
  }

  Future<void> _loadCached() async {
    final home = await context.read<Repository>().cachedMarketHome();
    if (home != null && mounted) setState(() => _cached = home);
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
      floatingActionButton: ScrollTopButton(controller: _scroll, bottomInset: 84),
      floatingActionButtonLocation: FloatingActionButtonLocation.startFloat,
      body: SafeArea(
        bottom: false, // the page scrolls behind the floating bottom bar
        child: FutureBuilder<MarketHome>(
          future: _future,
          builder: (context, snap) {
            final loading = snap.connectionState != ConnectionState.done;
            final home = snap.data ?? _cached;
            final buyer = context.watch<BuyerState>();
            final greet = buyer.signedIn ? _greeting(buyer.name) : null;
            return RefreshIndicator(
              onRefresh: _reload,
              child: CustomScrollView(
                controller: _scroll,
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  // The header (logo, heart, bell, basket and the search box) slides away while scrolling down
                  // and comes straight back on the first pull up, so the products get the whole screen.
                  SliverAppBar(
                    floating: true,
                    snap: true,
                    automaticallyImplyLeading: false,
                    backgroundColor: Colors.white,
                    surfaceTintColor: Colors.transparent,
                    elevation: 0,
                    scrolledUnderElevation: 0,
                    toolbarHeight: 60,
                    titleSpacing: 16,
                    shape: const Border(bottom: BorderSide(color: kLine)),
                    title: const _HeaderRow(),
                    bottom: PreferredSize(
                      preferredSize: const Size.fromHeight(60),
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
                        child: _SearchBar(
                          onSearch: () => _open(const SearchScreen(autofocus: true)),
                          onPhoto: () => _open(const VisualSearchScreen()),
                        ),
                      ),
                    ),
                  ),
                  if (greet != null)
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                        child: Text(greet, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kNavy, fontSize: 16, fontWeight: FontWeight.w800)),
                      ),
                    ),
                  if (loading && home == null) const SliverToBoxAdapter(child: _HomeSkeleton()),
                  if (!loading && snap.hasError && home == null)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: ErrorView(message: errorText(snap.error), onRetry: _reload),
                    ),
                  if (!loading && snap.hasError && home != null) SliverToBoxAdapter(child: _StaleNote(onRetry: _reload)),
                  if (home != null) SliverList.list(children: _content(home)),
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

  /// The blocks of the page, top to bottom. The list builds each one only when it comes near the screen.
  List<Widget> _content(MarketHome home) {
    return [
      _Keep(
        key: const ValueKey('stories'),
        child: FutureBuilder<List<StoryGroup>>(
          future: _stories,
          builder: (context, snap) {
            final groups = snap.data ?? const <StoryGroup>[];
            return StoryBar(groups: groups, onOpen: (i) => _open(StoryViewer(groups: groups, start: i)));
          },
        ),
      ),
      // 1. The first screen: the street opens the page (nobody else has it) and leads to the departments, then the two services and the offers.
      // Kept when it scrolls away: drawing all its shops again was a visible stutter on the way back up.
      _Keep(
        key: const ValueKey('street'),
        child: StreetStrip(
          departments: home.departments,
          onDepartment: (slug, label) => _open(SearchScreen(title: label, department: slug)),
          onSearch: (q) => _open(SearchScreen(title: q, query: q)),
        ),
      ),
      _Services(onOpen: (href) => openAppLink(context, href)),
      const _TrustLine(),
      _Keep(key: const ValueKey('market_top'), child: PromoBanners(placement: 'market_top', onOpen: _openAd)),
      const _Keep(key: ValueKey('hour'), child: HourDealBar()),
      for (final shelf in home.shelves.take(1)) ..._shelf(shelf),
      // 2. The banner, what they looked at before, then women, abayas and men.
      ServiceBanners(onOpen: (href) => openAppLink(context, href)),
      const _Keep(key: ValueKey('recent'), child: RecentlyViewed()),
      for (final shelf in home.shelves.skip(1).take(3)) ..._shelf(shelf),
      _Keep(key: const ValueKey('market_hero'), child: PromoBanners(placement: 'market_hero', onOpen: _openAd)),
      // 3. Shops and the rest of the shelves.
      ..._stores(home),
      for (final shelf in home.shelves.skip(4)) ..._shelf(shelf),
      if (home.more.isNotEmpty) MoreDepartments(shelves: home.more, onOpen: (s) => _seeAll(s.title, s.href)),
      const _Keep(key: ValueKey('worn'), child: WornStrip()),
      const _Keep(key: ValueKey('looks'), child: DayLooks()),
      const _Keep(key: ValueKey('personal'), child: PersonalShelves()),
      // 4. The game and the ads sit lower, so they do not push the products down.
      const _Keep(key: ValueKey('wheel'), child: WheelBanner()),
      _Keep(key: const ValueKey('market_strip'), child: PromoBanners(placement: 'market_strip', onOpen: _openAd)),
      _Keep(key: const ValueKey('ads'), child: PromoBanners(placement: 'ads', title: 'إعلانات مميزة', onOpen: _openAd)),
      _Keep(key: const ValueKey('market_bottom'), child: PromoBanners(placement: 'market_bottom', onOpen: _openAd)),
      _Footer(onOpen: (href) => openAppLink(context, href)),
      const SizedBox(height: 118),
    ];
  }

  List<Widget> _stores(MarketHome home) {
    if (home.stores.isEmpty) return const [];
    return [
      SectionHeader(title: 'محلات حواليك', onSeeAll: () => _open(const StoresScreen())),
      SizedBox(
        height: 86 + 26 * MediaQuery.textScalerOf(context).scale(1),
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
    ];
  }

  List<Widget> _shelf(Shelf shelf) {
    final deals = shelf.href.contains('sale=1');
    final list = SizedBox(
      height: productTileHeight(context, 150),
      child: ListView.separated(
        key: PageStorageKey('shelf ${shelf.title}'), // comes back where the shopper left it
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
      // The offers shelf stands out: a warm band with the flame, so it is easy to spot above the departments.
      return [
        Container(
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
      ];
    }
    return [
      header,
      list,
    ];
  }
}

/// A block that loads something of its own stays alive when it scrolls away, so it does not load (and jump) again on the way back.
class _Keep extends StatefulWidget {
  const _Keep({super.key, required this.child});

  final Widget child;

  @override
  State<_Keep> createState() => _KeepState();
}

class _KeepState extends State<_Keep> with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}

class _HeaderRow extends StatelessWidget {
  const _HeaderRow();

  @override
  Widget build(BuildContext context) {
    return const Row(
      children: [
        // the same wordmark as the website header
        BrandLogo(height: 36),
        Spacer(),
        FavButton(),
        NotifButton(),
        CartButton(),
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
          _box(16, w: 140, r: 4),
          const SizedBox(height: 10),
          _box(214, w: double.infinity, r: 22),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(child: _box(148, r: 22)),
              const SizedBox(width: 10),
              Expanded(child: _box(148, r: 22)),
            ],
          ),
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

/// Said when the saved page is on screen because the server could not be reached: its prices may be old.
class _StaleNote extends StatelessWidget {
  const _StaleNote({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
        padding: const EdgeInsetsDirectional.only(start: 14, end: 4),
        decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(14)),
        child: Row(
          children: [
            const Icon(Icons.wifi_off_rounded, size: 18, color: kOrangeInk),
            const SizedBox(width: 10),
            const Expanded(child: Text('مفيش اتصال. دي آخر نسخة عندك والأسعار ممكن تكون اتغيّرت.', style: TextStyle(color: kNavy, fontSize: 12.5, height: 1.5))),
            TextButton(onPressed: onRetry, child: const Text('حدّث')),
          ],
        ),
      );
}

/// One thin line that answers the first worry: when do I pay, and can I try it.
class _TrustLine extends StatelessWidget {
  const _TrustLine();

  @override
  Widget build(BuildContext context) {
    const items = <(IconData, String)>[
      (LucideIcons.banknote, 'الدفع عند الاستلام'),
      (LucideIcons.shirt, 'في بنها: قيس قبل ما تدفع'),
      (LucideIcons.truck, 'توصيل لكل مصر'),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          children: [
            for (var i = 0; i < items.length; i++) ...[
              if (i > 0) const SizedBox(width: 16),
              Icon(items[i].$1, size: 17, color: kOrangeInk),
              const SizedBox(width: 6),
              Text(items[i].$2, style: const TextStyle(color: kNavy, fontSize: 12.5, fontWeight: FontWeight.w700)),
            ],
          ],
        ),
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
                child: StoreLogo(store: store, size: 62, circle: true, border: false),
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

/// The two services that set Twist apart, each with its own artwork. The website's home page has the same two cards.
/// Tracking an order and the other services are in «حسابي».
class _Services extends StatelessWidget {
  const _Services({required this.onOpen});

  final void Function(String href) onOpen;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
      child: Row(
        children: [
          Expanded(
            child: _ServiceArtCard(
              title: 'نوفرهالك',
              line: 'ابعت صورتها ونجيبهالك',
              art: 'assets/brand/duo-request.webp',
              colors: const [Color(0xFFFFF1E6), Color(0xFFFFCFAE)],
              onTap: () => onOpen('/request'),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: _ServiceArtCard(
              title: 'تصميم خاص',
              line: 'من فكرتك لقطعة تلبسها',
              art: 'assets/brand/duo-design.webp',
              colors: const [Color(0xFF0B3C7A), kNavy],
              dark: true,
              onTap: () => onOpen('/custom-design'),
            ),
          ),
        ],
      ),
    );
  }
}

class _ServiceArtCard extends StatelessWidget {
  const _ServiceArtCard({required this.title, required this.line, required this.art, required this.colors, required this.onTap, this.dark = false});

  final String title;
  final String line;
  final String art;
  final List<Color> colors;
  final VoidCallback onTap;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final bigger = (MediaQuery.textScalerOf(context).scale(1) - 1).clamp(0.0, 1.0);
    return Semantics(
      button: true,
      label: '$title، $line',
      excludeSemantics: true,
      onTap: onTap,
      child: Material(
        borderRadius: BorderRadius.circular(22),
        clipBehavior: Clip.antiAlias,
        child: Ink(
          height: 148 + 44 * bigger,
          decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: colors)),
          child: InkWell(
            onTap: onTap,
            child: Stack(
              children: [
                Positioned(left: 2, bottom: 2, child: Image.asset(art, width: 106, height: 90, fit: BoxFit.contain)),
                Positioned(
                  right: 14,
                  bottom: 13,
                  child: Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(color: dark ? kOrange : kNavy, shape: BoxShape.circle),
                    child: Icon(LucideIcons.arrowLeft, size: 18, color: dark ? kNavy : Colors.white),
                  ),
                ),
                Positioned(
                  top: 12,
                  right: 14,
                  left: 10,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: dark ? Colors.white : kNavy, fontSize: 17, height: 1.35, fontWeight: FontWeight.w800)),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(line, style: TextStyle(color: dark ? const Color(0xFFD5E0F0) : kNavy, fontSize: 12.5, height: 1.4, fontWeight: FontWeight.w500)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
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
          const Text('افتح محلك على تويست وابدأ تبيع أونلاين لزباين أكتر.', style: TextStyle(color: Color(0xFFC2CAD6), height: 1.6)),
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
