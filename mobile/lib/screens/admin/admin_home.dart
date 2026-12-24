import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../push/admin_push.dart';
import '../../state/admin_session.dart';
import 'admin_alerts_screen.dart';
import 'admin_guide_screen.dart';
import 'admin_order_sheet.dart';
import 'admin_qr_screen.dart';
import 'admin_couriers_screen.dart';
import 'admin_deliveries_screen.dart';
import 'admin_orders_tab.dart';
import 'admin_product_review_screen.dart';
import 'admin_new_store_screen.dart';
import 'admin_audit_screen.dart';
import 'admin_catalog_health_screen.dart';
import 'admin_insights_screen.dart';
import 'admin_staff_screen.dart';
import 'admin_twila_screen.dart';
import 'admin_system_screen.dart';
import 'admin_visitors_screen.dart';
import 'admin_services_screen.dart';
import 'admin_products_screen.dart';
import 'admin_coupons_screen.dart';
import 'admin_customers_screen.dart';
import 'admin_delivery_rates_screen.dart';
import 'admin_departments_screen.dart';
import 'admin_campaigns_screen.dart';
import 'admin_cashier_screen.dart';
import 'admin_growth_screen.dart';
import 'admin_homepage_ads_screen.dart';
import 'admin_stories_screen.dart';
import 'admin_traffic_screen.dart';
import 'admin_wheel_screen.dart';
import 'admin_overview_tab.dart';
import 'admin_featured_ads_screen.dart';
import 'admin_image_library_screen.dart';
import 'admin_look_review_screen.dart';
import 'admin_reports_screen.dart';
import 'admin_stylist_log_screen.dart';
import 'admin_requests_screen.dart';
import 'admin_notify_screen.dart';
import 'admin_applications_screen.dart';
import 'admin_whatsapp_screen.dart';
import 'admin_zones_screen.dart';
import 'admin_reviews_screen.dart';
import 'admin_subscriptions_screen.dart';
import 'admin_stores_tab.dart';
import '../../data/admin_repository.dart';
import '../../widgets/notification_bell.dart';
import '../../theme.dart';
import '../../widgets/modern_tile.dart';
import '../../widgets/push_banner.dart';
import '../../widgets/app_chrome.dart';

/// Admin area: overview and orders. Alerts that arrive while the app is open show as a banner.
class AdminHome extends StatefulWidget {
  const AdminHome({super.key});

  @override
  State<AdminHome> createState() => _AdminHomeState();
}

class _AdminHomeState extends State<AdminHome> {
  int _index = 0;
  StreamSubscription<RemoteMessage>? _sub;
  StreamSubscription<RemoteMessage>? _openSub;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    // Tapping an alert opens the orders tab (the tab list can differ for staff, so only when it exists).
    context.read<AdminPush>().listenOpened(_onOpened).then((s) => _disposed ? s?.cancel() : _openSub = s);
    context.read<AdminPush>().listen(_onMessage).then((sub) {
      if (_disposed) {
        sub?.cancel();
      } else {
        _sub = sub;
      }
    });
  }

  @override
  void dispose() {
    _disposed = true;
    _sub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  /// Tapped an alert: go straight to that order (`/admin/orders/<id>`), otherwise just the orders tab.
  Future<void> _onOpened(RemoteMessage m) async {
    if (!mounted) return;
    if ('${m.data['app'] ?? ''}' == 'owner') return; // a shop alert that reached this phone: not ours to open
    final url = '${m.data['url'] ?? ''}';
    final id = int.tryParse(RegExp(r'/admin/orders/(\d+)').firstMatch(url)?.group(1) ?? '');
    final Widget? screen = url.startsWith('/admin/applications')
        ? const AdminApplicationsScreen()
        : url.startsWith('/admin/deliveries')
            ? const AdminDeliveriesScreen()
            : url.startsWith('/admin/services')
                ? const AdminServicesScreen()
                : url.startsWith('/admin/departments')
                    ? const AdminDepartmentsScreen()
                    : url.startsWith('/admin/reports')
                        ? const AdminReportsScreen()
                        : null;
    if (screen != null) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
      return;
    }
    setState(() => _index = 1);
    if (id == null) return;
    try {
      final d = await context.read<AdminRepository>().orderDetail(id);
      final o = d['order'];
      if (!mounted || o is! Map) return;
      await showAdminOrderSheet(context, AdminOrder.fromJson(Map<String, dynamic>.from(o)));
    } catch (_) {}
  }

  void _onMessage(RemoteMessage message) {
    if (mounted) showPushBanner(context, message);
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<AdminSession>();
    // Tabs a staff member may not open are left out (the server refuses them anyway).
    final tabs = <({String title, String nav, String section, IconData icon, IconData active, Widget page})>[
      (title: 'نظرة على المنصة', nav: 'نظرة عامة', section: 'home', icon: Icons.insights_outlined, active: Icons.insights_rounded, page: const AdminOverviewTab()),
      (title: 'الطلبات', nav: 'الطلبات', section: 'orders', icon: Icons.receipt_long_outlined, active: Icons.receipt_long_rounded, page: const AdminOrdersTab()),
      (title: 'المحلات', nav: 'المحلات', section: 'stores', icon: Icons.storefront_outlined, active: Icons.storefront_rounded, page: const AdminStoresTab()),
      (title: 'المزيد', nav: 'المزيد', section: '*', icon: Icons.grid_view_outlined, active: Icons.grid_view_rounded, page: const _AdminMore()),
    ].where((t) => t.section == '*' || session.can(t.section)).toList();
    final index = _index.clamp(0, tabs.length - 1);
    return Scaffold(
      appBar: navyAppBar(
        title: tabs[index].title,
        subtitle: session.isStaff && session.displayName.isNotEmpty ? 'Twist Admin · ${session.displayName}' : 'Twist Admin',
        actions: [
          NotificationBell(
            load: () => context.read<AdminRepository>().inbox(),
            markRead: () => context.read<AdminRepository>().inboxRead(),
          ),
          IconButton(
            tooltip: 'تسجيل الخروج',
            icon: const Icon(Icons.logout_rounded, color: Colors.white),
            onPressed: () => context.read<AdminSession>().logout(),
          ),
        ],
      ),
      body: IndexedStack(index: index, children: [for (final t in tabs) t.page]),
      bottomNavigationBar: FloatingNavBar(
        index: index,
        onTap: (i) => setState(() => _index = i),
        items: [for (final t in tabs) ChromeNavItem(t.nav, t.icon, t.active)],
      ),
    );
  }
}

/// The permission section each More entry belongs to (staff only see the ones they may open).
const _tileSection = <String, String>{
  'أدوات النمو': 'marketing',
  'مركز الإشعارات': 'marketing',
  'طلبات الانضمام': 'stores',
  'واتساب': 'system',
  'تويلا (المساعدة الذكية)': 'ai',
  'النمو وصحة الكتالوج': 'analytics',
  'الموظفين والصلاحيات': 'owner',
  'السيرفر والنسخ': 'system',
  'رحلة الزوار': 'analytics',
  'تحليلات السوق': 'analytics',
  'سجل الحركات': 'system',
  'محل جديد': 'stores',
  'التنبيهات': 'home',
  'التوصيل والمناديب': 'deliveries',
  'المنتجات': 'catalog',
  'مراجعة المنتجات': 'catalog',
  'إعلانات الصفحة الرئيسية': 'marketing',
  'حملات التخفيضات': 'marketing',
  'ستوري المحلات': 'catalog',
  'الزيارات': 'analytics',
  'العملاء': 'customers',
  'عجلة الحظ': 'marketing',
  'الأقسام': 'catalog',
  'رسوم التوصيل': 'network',
  'طلبات العملاء': 'requests',
  'التقييمات': 'reviews',
  'اشتراكات المحلات': 'stores',
  'المناديب': 'network',
  'خدمات المحلات': 'requests',
  'كوبونات تويست': 'marketing',
  'QR وروابط': 'marketing',
  'دليل اللوحة': 'home',
};

class _AdminMore extends StatefulWidget {
  const _AdminMore();

  @override
  State<_AdminMore> createState() => _AdminMoreState();
}

class _AdminMoreState extends State<_AdminMore> {
  String _term = '';

  @override
  Widget build(BuildContext context) {
    final session = context.watch<AdminSession>();
    final all = <(String, IconData, String, String, Widget)>[
      ('محتاج تصرّف منك', Icons.notifications_active_outlined, 'التنبيهات', 'اللي محتاج تصرّف منك دلوقتي', const AdminAlertsScreen()),
      ('محتاج تصرّف منك', Icons.how_to_reg_outlined, 'طلبات الانضمام', 'محلات سجّلت بنفسها: راجع وفعّل أو ارفض', const AdminApplicationsScreen()),
      ('محتاج تصرّف منك', Icons.fact_check_outlined, 'مراجعة المنتجات', 'قسم غلط وصور ضعيفة وبيانات ناقصة', const AdminProductReviewScreen()),
      ('محتاج تصرّف منك', Icons.rate_review_outlined, 'مراجعة اللوك', 'اقبل أو ارفض تنسيقات تويلا عشان تتعلم', const AdminLookReviewScreen()),
      ('محتاج تصرّف منك', Icons.inbox_outlined, 'طلبات العملاء', 'تصميم خاص وتصنيع، ومش لاقيها نوفرهالك', const AdminRequestsScreen()),
      ('محتاج تصرّف منك', Icons.build_outlined, 'خدمات المحلات', 'تصوير وتصميم بنر وغلاف', const AdminServicesScreen()),
      ('المحلات', Icons.add_business_outlined, 'محل جديد', 'افتح حساب لمحل وابعتله بيانات الدخول', const AdminNewStoreScreen()),
      ('المحلات', Icons.payments_outlined, 'اشتراكات المحلات', 'مين دفع ومين متأخر، وفكّره على واتساب', const AdminSubscriptionsScreen()),
      ('المحلات', Icons.bar_chart_rounded, 'تقارير المحلات', 'مين بيبيع أكتر ومين مش بيرد ووقت التجهيز', const AdminReportsScreen()),
      ('المحلات', Icons.star_outline_rounded, 'التقييمات', 'راجع وأخفي تقييمات كل المحلات', const AdminReviewsScreen()),
      ('المحلات', Icons.auto_awesome_outlined, 'ستوري المحلات', 'شوف ومسّح أي ستوري', const AdminStoriesScreen()),
      ('المحلات', Icons.inventory_2_outlined, 'المنتجات', 'راجع وعدّل السعر والمخزون والحالة', const AdminProductsScreen()),
      ('التوصيل', Icons.local_shipping_outlined, 'التوصيل والمناديب', 'عيّن مندوب، المتأخر، وحساب كل مندوب', const AdminDeliveriesScreen()),
      ('التوصيل', Icons.two_wheeler_outlined, 'المناديب', 'ضيف وعدّل مناديب التوصيل', const AdminCouriersManageScreen()),
      ('التوصيل', Icons.local_shipping_outlined, 'رسوم التوصيل', 'سعر الشحن لكل محافظة ومدينة', const AdminDeliveryRatesScreen()),
      ('التوصيل', Icons.map_outlined, 'مناطق الاستلام والخصم', 'سعر الدليفري لكل منطقة وخصم أكتر من منطقة', const AdminZonesScreen()),
      ('التسويق والمبيعات', Icons.campaign_outlined, 'إعلانات الصفحة الرئيسية', 'البانرات الكبيرة فوق السوق', const AdminHomepageAdsScreen()),
      ('التسويق والمبيعات', Icons.local_fire_department_outlined, 'حملات التخفيضات', 'شغّل أو أوقف حملة', const AdminCampaignsScreen()),
      ('التسويق والمبيعات', Icons.ads_click_outlined, 'الإعلانات والعروض المميزة', 'حملات الصفحة الرئيسية والمحلات والمعلنين الخارجيين', const AdminFeaturedAdsScreen()),
      ('التسويق والمبيعات', Icons.local_offer_outlined, 'كوبونات تويست', 'شغّل أو وقّف الكوبونات', const AdminCouponsScreen()),
      ('التسويق والمبيعات', Icons.casino_outlined, 'عجلة الحظ', 'شغّلها وتحكّم في الجوايز والتكلفة', const AdminWheelScreen()),
      ('التسويق والمبيعات', Icons.qr_code_2, 'QR وروابط', 'QR المنصة وكل محل: مشاركة وطباعة ولينك', const AdminQrScreen()),
      ('التسويق والمبيعات', Icons.campaign_rounded, 'مركز الإشعارات', 'ابعت إشعار للعملاء أو المحلات: الكل أو مجموعة أو واحد، بقوالب جاهزة', const AdminNotifyScreen()),
      ('التسويق والمبيعات', Icons.rocket_launch_outlined, 'أدوات النمو', 'صفقة الساعة والبحث بالصورة', const AdminGrowthScreen()),
      ('الأرقام والتحليل', Icons.show_chart_rounded, 'الزيارات', 'كام زيارة النهاردة وجايين منين', const AdminTrafficScreen()),
      ('الأرقام والتحليل', Icons.explore_outlined, 'رحلة الزوار', 'كل زائر: فتح إيه، بحث عن إيه، وإيه اللي وقّفه', const AdminVisitorsScreen()),
      ('الأرقام والتحليل', Icons.insights_rounded, 'تحليلات السوق', 'الإيراد والعمولة ورحلة الشراء وترتيب المحلات', const AdminInsightsScreen()),
      ('الأرقام والتحليل', Icons.trending_up_rounded, 'النمو وصحة الكتالوج', 'منتجات صاعدة، منتجات ناقصة بيانات، ومحلات تقييمها ضعيف', const AdminCatalogHealthScreen()),
      ('الأرقام والتحليل', Icons.people_outline, 'العملاء', 'كل اللي طلبوا، وحظر الأرقام', const AdminCustomersScreen()),
      ('تويلا والكتالوج', Icons.auto_fix_high_outlined, 'تويلا (المساعدة الذكية)', 'ملاحظات العملاء، الدروس، ولوك اليوم', const AdminTwilaScreen()),
      ('تويلا والكتالوج', Icons.forum_outlined, 'أسئلة تويلا وسرعتها', 'اللي العملاء سألوه واللي ملقتش له رد', const AdminStylistLogScreen()),
      ('تويلا والكتالوج', Icons.category_outlined, 'الأقسام', 'إظهار وإخفاء أقسام المنصة', const AdminDepartmentsScreen()),
      ('تويلا والكتالوج', Icons.photo_library_outlined, 'مكتبة الصور', 'صور الأقسام والمكتبة وأحدث صور المنتجات', const AdminImageLibraryScreen()),
      ('النظام', Icons.point_of_sale_rounded, 'ربط الكاشير', 'مفتاح الربط واشتراك الكاشير وسجل المزامنة لكل محل', const AdminCashierScreen()),
      ('النظام', Icons.admin_panel_settings_outlined, 'الموظفين والصلاحيات', 'حساب لكل موظف وتحدد يشوف إيه ويعدّل إيه', const AdminStaffScreen()),
      ('النظام', Icons.dns_outlined, 'السيرفر والنسخ', 'صحة السيرفر والمساحة والنسخ الاحتياطي', const AdminSystemScreen()),
      ('النظام', Icons.history_rounded, 'سجل الحركات', 'كل تعديل اتعمل من الأدمن ومين عمله', const AdminAuditScreen()),
      ('النظام', Icons.menu_book_outlined, 'دليل اللوحة', 'شرح كل قسم وروتين اليوم ومعنى الإشعارات', const AdminGuideScreen()),
      ('النظام', Icons.chat_outlined, 'واتساب', 'الربط والقوالب وتكلفة الرسائل ورسالة تجربة', const AdminWhatsappScreen()),
    ];
    bool allowed(String title) {
      final section = _tileSection[title] ?? 'system';
      return section == 'owner' ? session.canManageStaff : session.can(section);
    }

    final needle = _term.trim();
    final shown = [for (final t in all) if (allowed(t.$3) && (needle.isEmpty || t.$3.contains(needle) || t.$4.contains(needle))) t];
    final groups = <String>[for (final t in shown) if (!_seen(shown, t)) t.$1];
    final width = (MediaQuery.sizeOf(context).width - 32 - 10) / 2;

    Widget card((String, IconData, String, String, Widget) t, TileAccent a) => ModernTile(
          width: width,
          icon: tileIcon(t.$3, t.$2),
          title: t.$3,
          subtitle: t.$4,
          accent: a,
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => t.$5)),
        );

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      children: [
        TextField(
          decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر على أي شاشة: توصيل، كوبون، إشعار…'),
          onChanged: (v) => setState(() => _term = v),
        ),
        const SizedBox(height: 6),
        if (shown.isEmpty) const Padding(padding: EdgeInsets.all(32), child: Center(child: Text('مفيش شاشة بالاسم ده', style: TextStyle(color: kMuted)))),
        for (var gi = 0; gi < groups.length; gi++) ...[
          TileGroupHeader(title: groups[gi], accent: accentForIndex(gi), count: shown.where((x) => x.$1 == groups[gi]).length),
          Wrap(spacing: 10, runSpacing: 10, children: [for (final t in shown.where((x) => x.$1 == groups[gi])) card(t, accentForIndex(gi))]),
        ],
      ],
    );
  }

  bool _seen(List<(String, IconData, String, String, Widget)> list, (String, IconData, String, String, Widget) t) => list.indexWhere((x) => x.$1 == t.$1) != list.indexOf(t);
}
