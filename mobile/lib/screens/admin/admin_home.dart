import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../push/admin_push.dart';
import '../../state/admin_session.dart';
import 'admin_orders_tab.dart';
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
import 'admin_requests_screen.dart';
import 'admin_reviews_screen.dart';
import 'admin_subscriptions_screen.dart';
import 'admin_stores_tab.dart';
import '../../theme.dart';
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
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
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
    super.dispose();
  }

  void _onMessage(RemoteMessage message) {
    final n = message.notification;
    if (n == null || !mounted) return;
    final text = [n.title, n.body].where((e) => e != null && e.isNotEmpty).join('\n');
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(text), duration: const Duration(seconds: 8)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(
        title: const ['نظرة على المنصة', 'الطلبات', 'المحلات', 'المزيد'][_index],
        subtitle: 'Twist Admin',
        actions: [
          IconButton(
            tooltip: 'تسجيل الخروج',
            icon: const Icon(Icons.logout_rounded, color: Colors.white),
            onPressed: () => context.read<AdminSession>().logout(),
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: const [AdminOverviewTab(), AdminOrdersTab(), AdminStoresTab(), _AdminMore()],
      ),
      bottomNavigationBar: FloatingNavBar(
        index: _index,
        onTap: (i) => setState(() => _index = i),
        items: const [
          ChromeNavItem('نظرة عامة', Icons.insights_outlined, Icons.insights_rounded),
          ChromeNavItem('الطلبات', Icons.receipt_long_outlined, Icons.receipt_long_rounded),
          ChromeNavItem('المحلات', Icons.storefront_outlined, Icons.storefront_rounded),
          ChromeNavItem('المزيد', Icons.grid_view_outlined, Icons.grid_view_rounded),
        ],
      ),
    );
  }
}

class _AdminMore extends StatelessWidget {
  const _AdminMore();

  @override
  Widget build(BuildContext context) {
    Widget tile(IconData icon, String title, String sub, Widget page) => ListTile(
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
        );
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              tile(Icons.rocket_launch_outlined, 'أدوات النمو', 'صفقة الساعة والبحث بالصورة', const AdminGrowthScreen()),
              const Divider(height: 1),
              tile(Icons.campaign_outlined, 'إعلانات الصفحة الرئيسية', 'البانرات الكبيرة فوق السوق', const AdminHomepageAdsScreen()),
              const Divider(height: 1),
              tile(Icons.local_fire_department_outlined, 'حملات التخفيضات', 'شغّل أو أوقف حملة', const AdminCampaignsScreen()),
              const Divider(height: 1),
              tile(Icons.auto_awesome_outlined, 'ستوري المحلات', 'شوف ومسّح أي ستوري', const AdminStoriesScreen()),
              const Divider(height: 1),
              tile(Icons.show_chart_rounded, 'الزيارات', 'كام زيارة النهاردة وجايين منين', const AdminTrafficScreen()),
              const Divider(height: 1),
              tile(Icons.people_outline, 'العملاء', 'كل اللي طلبوا، وحظر الأرقام', const AdminCustomersScreen()),
              const Divider(height: 1),
              tile(Icons.casino_outlined, 'عجلة الحظ', 'شغّلها وتحكّم في الجوايز والتكلفة', const AdminWheelScreen()),
              const Divider(height: 1),
              tile(Icons.category_outlined, 'الأقسام', 'إظهار وإخفاء أقسام المنصة', const AdminDepartmentsScreen()),
              const Divider(height: 1),
              tile(Icons.local_shipping_outlined, 'رسوم التوصيل', 'سعر الشحن لكل محافظة ومدينة', const AdminDeliveryRatesScreen()),
              const Divider(height: 1),
              tile(Icons.inbox_outlined, 'طلبات العملاء', 'تصميم خاص وتصنيع، ومش لاقيها نوفرهالك', const AdminRequestsScreen()),
              const Divider(height: 1),
              tile(Icons.star_outline_rounded, 'التقييمات', 'راجع وأخفي تقييمات كل المحلات', const AdminReviewsScreen()),
              const Divider(height: 1),
              tile(Icons.payments_outlined, 'اشتراكات المحلات', 'مين دفع ومين متأخر، وفكّره على واتساب', const AdminSubscriptionsScreen()),
              const Divider(height: 1),
              tile(Icons.two_wheeler_outlined, 'المناديب', 'مناديب التوصيل وأرقامهم', const AdminCouriersScreen()),
              const Divider(height: 1),
              tile(Icons.local_offer_outlined, 'كوبونات تويست', 'شغّل أو وقّف الكوبونات', const AdminCouponsScreen()),
            ],
          ),
        ),
      ],
    );
  }
}
