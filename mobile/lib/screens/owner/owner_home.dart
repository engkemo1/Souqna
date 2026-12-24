import 'dart:async';
import 'reviews_screen.dart';
import 'order_detail_screen.dart';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../state/session.dart';
import '../../data/repository.dart';
import '../../widgets/notification_bell.dart';
import '../../push/push_service.dart';
import '../../theme.dart';
import '../../widgets/modern_tile.dart';
import '../../widgets/push_banner.dart';
import '../../widgets/app_chrome.dart';
import 'change_password_screen.dart';
import 'store_settings_screen.dart';
import 'customers_screen.dart';
import 'orders_tab.dart';
import 'overview_tab.dart';
import 'owner_analytics_screen.dart';
import 'owner_banners_screen.dart';
import 'owner_discounts_screen.dart';
import 'owner_categories_screen.dart';
import 'owner_offers_screen.dart';
import 'owner_stories_screen.dart';
import 'owner_promotions_screen.dart';
import 'products_tab.dart';
import 'owner_services_screen.dart';
import '../../widgets/qr_share_sheet.dart';
import 'owner_design_screen.dart';
import 'owner_pos_screen.dart';
import 'owner_staff_screen.dart';
import 'owner_theme_screen.dart';

/// Owner area: overview, orders, products and a "more" page (reviews, customers, account).
class OwnerHome extends StatefulWidget {
  const OwnerHome({super.key, this.embedded = false});

  /// True when the platform admin opened this shop's panel: no push alerts for this phone.
  final bool embedded;

  @override
  State<OwnerHome> createState() => _OwnerHomeState();
}

class _OwnerHomeState extends State<OwnerHome> {
  int _index = 0;
  StreamSubscription<RemoteMessage>? _msgSub;
  StreamSubscription<RemoteMessage>? _openSub;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    if (widget.embedded) return;
    final push = context.read<PushService>();
    push.listen((m) {
      if (mounted) showPushBanner(context, m);
    }).then((s) => _disposed ? s?.cancel() : _msgSub = s);
    // Tapping an alert opens the tab it is about (orders by default).
    push.listenOpened((m) {
      if (!mounted) return;
      if ('${m.data['app'] ?? ''}' == 'admin') return; // a platform-admin alert that reached this phone: not ours to open
      final url = '${m.data['url'] ?? ''}';
      // stock alerts → products, the evening summary / weekly report → overview, everything else (orders, reviews) → orders
      final keys = _tabKeys(context.read<SessionState>().staffPerm);
      final want = url.startsWith('/dashboard/products') ? 'products' : (url == '/dashboard' || url == '/dashboard/') ? 'overview' : 'orders';
      setState(() => _index = keys.contains(want) ? keys.indexOf(want) : 0);
      final id = int.tryParse(RegExp(r'/dashboard/orders/(\d+)').firstMatch('${m.data['url'] ?? ''}')?.group(1) ?? '');
      if (id != null) Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => OrderDetailScreen(orderId: id)));
      if (id == null && '${m.data['url'] ?? ''}'.startsWith('/dashboard/reviews')) Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OwnerReviewsScreen()));
    }).then((s) => _disposed ? s?.cancel() : _openSub = s);
  }

  @override
  void dispose() {
    _disposed = true;
    _msgSub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  /// Tabs this account may open: the overview (sales figures) is for the owner and managers; orders / catalog staff get their own tab only.
  static List<String> _tabKeys(String? perm) => perm == 'orders' ? ['orders', 'more'] : perm == 'catalog' ? ['products', 'more'] : ['overview', 'orders', 'products', 'more'];
  static const _titles = {'overview': 'نظرة عامة', 'orders': 'الطلبات', 'products': 'المنتجات', 'more': 'المزيد'};

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final storeName = session.store?.name.pick() ?? 'لوحة المحل';
    final keys = _tabKeys(session.staffPerm);
    final index = _index < keys.length ? _index : 0;
    final page = <String, Widget>{'overview': const OverviewTab(), 'orders': const OrdersTab(), 'products': const ProductsTab(), 'more': _MoreTab(storeName: storeName)};
    const nav = {
      'overview': ChromeNavItem('نظرة عامة', Icons.insights_outlined, Icons.insights_rounded),
      'orders': ChromeNavItem('الطلبات', Icons.receipt_long_outlined, Icons.receipt_long_rounded),
      'products': ChromeNavItem('المنتجات', Icons.inventory_2_outlined, Icons.inventory_2_rounded),
      'more': ChromeNavItem('المزيد', Icons.grid_view_outlined, Icons.grid_view_rounded),
    };
    return Scaffold(
      appBar: navyAppBar(
        title: keys[index] == 'overview' ? storeName : _titles[keys[index]]!,
        subtitle: keys[index] == 'overview' ? 'لوحة المحل' : storeName,
        actions: [
          NotificationBell(
            load: () => context.read<Repository>().ownerInbox(),
            markRead: () => context.read<Repository>().ownerInboxRead(),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: IndexedStack(
              index: index,
              children: [for (final k in keys) page[k]!],
            ),
          ),
        ],
      ),
      bottomNavigationBar: FloatingNavBar(
        index: index,
        onTap: (i) => setState(() => _index = i),
        items: [for (final k in keys) nav[k]!],
      ),
    );
  }
}

class _MoreTab extends StatelessWidget {
  const _MoreTab({required this.storeName});

  final String storeName;

  void _open(BuildContext context, Widget page) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));

  @override
  Widget build(BuildContext context) {
    final all = <(String, IconData, String, String, VoidCallback)>[
        ('محلك', Icons.storefront_outlined, 'بيانات المحل', 'الاسم، الأرقام، الشحن، توصيل النهاردة', () => _open(context, const StoreSettingsScreen())),
        ('محلك', Icons.point_of_sale, 'الكاشير', 'بيع سريع من الموبايل، ورديات وباركود', () => _open(context, const OwnerPosScreen())),
        ('محلك', Icons.dashboard_customize_outlined, 'مصمّم المتجر', 'قالب، موسم، ترتيب الأقسام، عدّاد عروض', () => _open(context, const OwnerDesignScreen())),
        ('محلك', Icons.palette_outlined, 'شكل المتجر', 'قوالب جاهزة وألوان محلك', () => _open(context, const OwnerThemeScreen())),
        ('محلك', Icons.image_outlined, 'البانرات', 'صور كبيرة في أول صفحة محلك', () => _open(context, const OwnerBannersScreen())),
        ('محلك', Icons.category_outlined, 'الأقسام', 'نظّم منتجاتك في أقسام', () => _open(context, const OwnerCategoriesScreen())),
        ('محلك', Icons.auto_awesome_outlined, 'الستوري', 'انشر ستوري لمدة 24 ساعة', () => _open(context, const OwnerStoriesScreen())),
        ('البيع والتسويق', Icons.percent_rounded, 'خصومات على المنتجات', 'اختار منتجات وحط عليها خصم', () => _open(context, const OwnerDiscountsScreen())),
        ('البيع والتسويق', Icons.local_offer_outlined, 'العروض والكوبونات', 'اعمل كوبون خصم أو شحن مجاني', () => _open(context, const OwnerOffersScreen())),
        ('البيع والتسويق', Icons.auto_awesome_outlined, 'العروض الذكية', 'اشتري ٢ والتالت ببلاش، سعر مجموعة، شرائح', () => _open(context, const OwnerPromotionsScreen())),
        ('البيع والتسويق', Icons.camera_alt_outlined, 'خدمات من Twist', 'تصوير منتجات، تصميم بنر وغلاف', () => _open(context, const OwnerServicesScreen())),
        ('العملاء والأرقام', Icons.bar_chart_rounded, 'التحليلات', 'مبيعات، زيارات، أكتر المنتجات والمحافظات', () => _open(context, const OwnerAnalyticsScreen())),
        ('العملاء والأرقام', Icons.people_outline, 'العملاء', 'مين بيشتري منك وكام', () => _open(context, const OwnerCustomersScreen())),
        ('العملاء والأرقام', Icons.star_outline_rounded, 'التقييمات', 'رد على العملاء أو أخفي تقييم', () => _open(context, const OwnerReviewsScreen())),
        ('حسابك', Icons.lock_outline, 'تغيير الباسورد', '', () => _open(context, const ChangePasswordScreen())),
    ];
    final perm = context.watch<SessionState>().staffPerm;
    // The owner also manages staff; staff only see the tiles their role can open.
    if (perm == null) all.insert(all.length - 1, ('حسابك', Icons.badge_outlined, 'الموظفين', 'ضيف موظفين بصلاحيات محددة', () => _open(context, const OwnerStaffScreen())));
    if (perm == 'orders') all.removeWhere((t) => !const {'العملاء', 'التقييمات', 'تغيير الباسورد'}.contains(t.$3));
    if (perm == 'catalog') all.removeWhere((t) => !const {'الأقسام', 'تغيير الباسورد'}.contains(t.$3));
    if (perm == 'manager') all.removeWhere((t) => t.$3 == 'الموظفين');
    final session = context.watch<SessionState>();
    final slug = session.store?.slug ?? '';
    final link = 'https://twistegy.com/s/$slug';
    final width = (MediaQuery.sizeOf(context).width - 32 - 10) / 2;
    final groupNames = <String>[for (final t in all) if (all.indexWhere((x) => x.$1 == t.$1) == all.indexOf(t)) t.$1];

    Widget card((String, IconData, String, String, VoidCallback) t, TileAccent a) => ModernTile(width: width, icon: tileIcon(t.$3, t.$2), title: t.$3, subtitle: t.$4, accent: a, onTap: t.$5);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            gradient: const LinearGradient(colors: [Color(0xFF03244D), Color(0xFF0A3A75)], begin: Alignment.topRight, end: Alignment.bottomLeft),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(children: [
                const Icon(Icons.storefront_outlined, color: kOrange, size: 30),
                const SizedBox(width: 10),
                Expanded(child: Text(storeName, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800))),
              ]),
              if (slug.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(link, textDirection: TextDirection.ltr, style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 12.5)),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: _HeaderBtn(Icons.copy_rounded, 'نسخ الرابط', () {
                    Clipboard.setData(ClipboardData(text: link));
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخ رابط محلك')));
                  })),
                  const SizedBox(width: 8),
                  Expanded(child: _HeaderBtn(Icons.share_rounded, 'واتساب', () => launchUrl(Uri.parse('https://wa.me/?text=${Uri.encodeComponent('تعالى شوف محلنا على تويست: $link')}'), mode: LaunchMode.externalApplication))),
                  const SizedBox(width: 8),
                  Expanded(child: _HeaderBtn(Icons.qr_code_2_rounded, 'QR', () => showQrShare(context, kind: 'store', url: link, name: storeName))),
                  const SizedBox(width: 8),
                  Expanded(child: _HeaderBtn(Icons.open_in_new_rounded, 'افتح', () => launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication))),
                ]),
              ],
            ],
          ),
        ),
        for (var gi = 0; gi < groupNames.length; gi++) ...[
          TileGroupHeader(title: groupNames[gi], accent: accentForIndex(gi), count: all.where((x) => x.$1 == groupNames[gi]).length),
          Wrap(spacing: 10, runSpacing: 10, children: [for (final t in all.where((x) => x.$1 == groupNames[gi])) card(t, accentForIndex(gi))]),
        ],
        const SizedBox(height: 18),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: kSale, minimumSize: const Size.fromHeight(50)),
          onPressed: () => context.read<SessionState>().logout(),
          icon: const Icon(Icons.logout, size: 18),
          label: const Text('تسجيل الخروج'),
        ),
      ],
    );
  }
}

class _HeaderBtn extends StatelessWidget {
  const _HeaderBtn(this.icon, this.label, this.onTap);

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(color: const Color(0x24FFFFFF), borderRadius: BorderRadius.circular(12)),
          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(icon, size: 16, color: Colors.white), const SizedBox(width: 6), Text(label, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700))]),
        ),
      );
}
