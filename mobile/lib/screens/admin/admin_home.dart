import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../push/admin_push.dart';
import '../../state/admin_session.dart';
import 'admin_alerts_screen.dart';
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
import 'admin_zones_screen.dart';
import 'admin_reviews_screen.dart';
import 'admin_subscriptions_screen.dart';
import 'admin_stores_tab.dart';
import '../../data/admin_repository.dart';
import '../../widgets/notification_bell.dart';
import '../../theme.dart';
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
    context.read<AdminPush>().listenOpened((m) {
      if (mounted) setState(() => _index = 1);
    }).then((s) => _disposed ? s?.cancel() : _openSub = s);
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
};

class _AdminMore extends StatelessWidget {
  const _AdminMore();

  @override
  Widget build(BuildContext context) {
    final session = context.watch<AdminSession>();
    Widget tile(IconData icon, String title, String sub, Widget page) {
      final section = _tileSection[title] ?? 'system';
      final allowed = section == 'owner' ? session.canManageStaff : session.can(section);
      if (!allowed) return const SizedBox.shrink();
      return Column(children: [
        ListTile(
          leading: Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: kOrange),
          ),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
          subtitle: Text(sub),
          trailing: const Icon(LucideIcons.chevronLeft, color: kMuted),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => page)),
        ),
        const Divider(height: 1),
      ]);
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              tile(Icons.auto_fix_high_outlined, 'تويلا (المساعدة الذكية)', 'ملاحظات العملاء، الدروس، ولوك اليوم', const AdminTwilaScreen()),
              tile(Icons.rocket_launch_outlined, 'أدوات النمو', 'صفقة الساعة والبحث بالصورة', const AdminGrowthScreen()),
              tile(Icons.trending_up_rounded, 'النمو وصحة الكتالوج', 'منتجات صاعدة، منتجات ناقصة بيانات، ومحلات تقييمها ضعيف', const AdminCatalogHealthScreen()),
              tile(Icons.admin_panel_settings_outlined, 'الموظفين والصلاحيات', 'حساب لكل موظف وتحدد يشوف إيه ويعدّل إيه', const AdminStaffScreen()),
              tile(Icons.dns_outlined, 'السيرفر والنسخ', 'صحة السيرفر والمساحة والنسخ الاحتياطي', const AdminSystemScreen()),
              tile(Icons.explore_outlined, 'رحلة الزوار', 'كل زائر: فتح إيه، بحث عن إيه، وإيه اللي وقّفه', const AdminVisitorsScreen()),
              tile(Icons.insights_rounded, 'تحليلات السوق', 'الإيراد والعمولة ورحلة الشراء وترتيب المحلات', const AdminInsightsScreen()),
              tile(Icons.history_rounded, 'سجل الحركات', 'كل تعديل اتعمل من الأدمن ومين عمله', const AdminAuditScreen()),
              tile(Icons.add_business_outlined, 'محل جديد', 'افتح حساب لمحل وابعتله بيانات الدخول', const AdminNewStoreScreen()),
              tile(Icons.notifications_active_outlined, 'التنبيهات', 'اللي محتاج تصرّف منك دلوقتي', const AdminAlertsScreen()),
              tile(Icons.local_shipping_outlined, 'التوصيل والمناديب', 'عيّن مندوب، المتأخر، وحساب كل مندوب', const AdminDeliveriesScreen()),
              tile(Icons.inventory_2_outlined, 'المنتجات', 'راجع وعدّل السعر والمخزون والحالة', const AdminProductsScreen()),
              tile(Icons.fact_check_outlined, 'مراجعة المنتجات', 'قسم غلط وصور ضعيفة وبيانات ناقصة', const AdminProductReviewScreen()),
              tile(Icons.campaign_outlined, 'إعلانات الصفحة الرئيسية', 'البانرات الكبيرة فوق السوق', const AdminHomepageAdsScreen()),
              tile(Icons.local_fire_department_outlined, 'حملات التخفيضات', 'شغّل أو أوقف حملة', const AdminCampaignsScreen()),
              tile(Icons.auto_awesome_outlined, 'ستوري المحلات', 'شوف ومسّح أي ستوري', const AdminStoriesScreen()),
              tile(Icons.show_chart_rounded, 'الزيارات', 'كام زيارة النهاردة وجايين منين', const AdminTrafficScreen()),
              tile(Icons.people_outline, 'العملاء', 'كل اللي طلبوا، وحظر الأرقام', const AdminCustomersScreen()),
              tile(Icons.casino_outlined, 'عجلة الحظ', 'شغّلها وتحكّم في الجوايز والتكلفة', const AdminWheelScreen()),
              tile(Icons.category_outlined, 'الأقسام', 'إظهار وإخفاء أقسام المنصة', const AdminDepartmentsScreen()),
              tile(Icons.local_shipping_outlined, 'رسوم التوصيل', 'سعر الشحن لكل محافظة ومدينة', const AdminDeliveryRatesScreen()),
              tile(Icons.photo_library_outlined, 'مكتبة الصور', 'صور الأقسام والمكتبة وأحدث صور المنتجات', const AdminImageLibraryScreen()),
              tile(Icons.forum_outlined, 'أسئلة تويلا وسرعتها', 'اللي العملاء سألوه واللي ملقتش له رد', const AdminStylistLogScreen()),
              tile(Icons.ads_click_outlined, 'الإعلانات والعروض المميزة', 'حملات الصفحة الرئيسية والمحلات والمعلنين الخارجيين', const AdminFeaturedAdsScreen()),
              tile(Icons.how_to_reg_outlined, 'طلبات الانضمام', 'محلات سجّلت بنفسها: راجع وفعّل أو ارفض', const AdminApplicationsScreen()),
              tile(Icons.campaign_rounded, 'مركز الإشعارات', 'ابعت إشعار للعملاء أو المحلات: الكل أو مجموعة أو واحد، بقوالب جاهزة', const AdminNotifyScreen()),
              tile(Icons.rate_review_outlined, 'مراجعة اللوك', 'اقبل أو ارفض تنسيقات تويلا عشان تتعلم', const AdminLookReviewScreen()),
              tile(Icons.bar_chart_rounded, 'تقارير المحلات', 'مين بيبيع أكتر ومين مش بيرد ووقت التجهيز', const AdminReportsScreen()),
              tile(Icons.map_outlined, 'مناطق الاستلام والخصم', 'سعر الدليفري لكل منطقة وخصم أكتر من منطقة', const AdminZonesScreen()),
              tile(Icons.inbox_outlined, 'طلبات العملاء', 'تصميم خاص وتصنيع، ومش لاقيها نوفرهالك', const AdminRequestsScreen()),
              tile(Icons.star_outline_rounded, 'التقييمات', 'راجع وأخفي تقييمات كل المحلات', const AdminReviewsScreen()),
              tile(Icons.payments_outlined, 'اشتراكات المحلات', 'مين دفع ومين متأخر، وفكّره على واتساب', const AdminSubscriptionsScreen()),
              tile(Icons.two_wheeler_outlined, 'المناديب', 'ضيف وعدّل مناديب التوصيل', const AdminCouriersManageScreen()),
              tile(Icons.build_outlined, 'خدمات المحلات', 'تصوير وتصميم بنر وغلاف', const AdminServicesScreen()),
              tile(Icons.local_offer_outlined, 'كوبونات تويست', 'شغّل أو وقّف الكوبونات', const AdminCouponsScreen()),
            ],
          ),
        ),
      ],
    );
  }
}
