import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/session.dart';
import '../../data/repository.dart';
import '../../widgets/notification_bell.dart';
import '../../push/push_service.dart';
import '../../theme.dart';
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
import 'owner_theme_screen.dart';
import 'reviews_screen.dart';

/// Owner area: overview, orders, products and a "more" page (reviews, customers, account).
class OwnerHome extends StatefulWidget {
  const OwnerHome({super.key});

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
    final push = context.read<PushService>();
    push.listen((m) {
      if (mounted) showPushBanner(context, m);
    }).then((s) => _disposed ? s?.cancel() : _msgSub = s);
    // Tapping an alert opens the orders tab (new order, order waiting, cancel request).
    push.listenOpened((m) {
      if (mounted) setState(() => _index = 1);
    }).then((s) => _disposed ? s?.cancel() : _openSub = s);
  }

  @override
  void dispose() {
    _disposed = true;
    _msgSub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  static const _titles = ['نظرة عامة', 'الطلبات', 'المنتجات', 'المزيد'];

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final storeName = session.store?.name.pick() ?? 'لوحة المحل';
    return Scaffold(
      appBar: navyAppBar(
        title: _index == 0 ? storeName : _titles[_index],
        subtitle: _index == 0 ? 'لوحة المحل' : storeName,
        actions: [
          NotificationBell(
            load: () => context.read<Repository>().ownerInbox(),
            markRead: () => context.read<Repository>().ownerInboxRead(),
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: [
          const OverviewTab(),
          const OrdersTab(),
          const ProductsTab(),
          _MoreTab(storeName: storeName),
        ],
      ),
      bottomNavigationBar: FloatingNavBar(
        index: _index,
        onTap: (i) => setState(() => _index = i),
        items: const [
          ChromeNavItem('نظرة عامة', Icons.insights_outlined, Icons.insights_rounded),
          ChromeNavItem('الطلبات', Icons.receipt_long_outlined, Icons.receipt_long_rounded),
          ChromeNavItem('المنتجات', Icons.inventory_2_outlined, Icons.inventory_2_rounded),
          ChromeNavItem('المزيد', Icons.grid_view_outlined, Icons.grid_view_rounded),
        ],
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
    Widget tile(IconData icon, String title, String sub, VoidCallback onTap, {Color color = kNavy}) => ListTile(
          leading: Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: color),
          ),
          title: Text(title, style: TextStyle(fontWeight: FontWeight.w700, color: color)),
          subtitle: sub.isEmpty ? null : Text(sub),
          trailing: const Icon(LucideIcons.chevronLeft, color: kMuted),
          onTap: onTap,
        );
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(20)),
          child: Row(
            children: [
              const Icon(Icons.storefront_outlined, color: kOrange, size: 34),
              const SizedBox(width: 12),
              Expanded(child: Text(storeName, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800))),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              tile(Icons.storefront_outlined, 'بيانات المحل', 'الاسم، الأرقام، الشحن، توصيل النهاردة', () => _open(context, const StoreSettingsScreen())),
              const Divider(height: 1),
              tile(Icons.bar_chart_rounded, 'التحليلات', 'مبيعات، زيارات، أكتر المنتجات والمحافظات', () => _open(context, const OwnerAnalyticsScreen())),
              const Divider(height: 1),
              tile(Icons.percent_rounded, 'خصومات على المنتجات', 'اختار منتجات وحط عليها خصم', () => _open(context, const OwnerDiscountsScreen())),
              const Divider(height: 1),
              tile(Icons.local_offer_outlined, 'العروض والكوبونات', 'اعمل كوبون خصم أو شحن مجاني', () => _open(context, const OwnerOffersScreen())),
              const Divider(height: 1),
              tile(Icons.auto_awesome_outlined, 'العروض الذكية', 'اشتري ٢ والتالت ببلاش، سعر مجموعة، شرائح', () => _open(context, const OwnerPromotionsScreen())),
              const Divider(height: 1),
              tile(Icons.palette_outlined, 'شكل المتجر', 'قوالب جاهزة وألوان محلك', () => _open(context, const OwnerThemeScreen())),
              const Divider(height: 1),
              tile(Icons.image_outlined, 'البانرات', 'صور كبيرة في أول صفحة محلك', () => _open(context, const OwnerBannersScreen())),
              const Divider(height: 1),
              tile(Icons.category_outlined, 'الأقسام', 'نظّم منتجاتك في أقسام', () => _open(context, const OwnerCategoriesScreen())),
              const Divider(height: 1),
              tile(Icons.auto_awesome_outlined, 'الستوري', 'انشر ستوري لمدة 24 ساعة', () => _open(context, const OwnerStoriesScreen())),
              const Divider(height: 1),
              tile(Icons.star_outline_rounded, 'التقييمات', 'رد على العملاء أو أخفي تقييم', () => _open(context, const OwnerReviewsScreen())),
              const Divider(height: 1),
              tile(Icons.camera_alt_outlined, 'خدمات من Twist', 'تصوير منتجات، تصميم بنر وغلاف', () => _open(context, const OwnerServicesScreen())),
              const Divider(height: 1),
              tile(Icons.people_outline, 'العملاء', 'مين بيشتري منك وكام', () => _open(context, const OwnerCustomersScreen())),
              const Divider(height: 1),
              tile(Icons.lock_outline, 'تغيير الباسورد', '', () => _open(context, const ChangePasswordScreen())),
              const Divider(height: 1),
              tile(Icons.logout, 'تسجيل الخروج', '', () => context.read<SessionState>().logout(), color: kSale),
            ],
          ),
        ),
      ],
    );
  }
}
