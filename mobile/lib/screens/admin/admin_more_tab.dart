import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../data/admin_repository.dart';
import '../../state/admin_session.dart';
import '../../theme.dart';
import '../../widgets/modern_tile.dart';
import 'admin_alerts_screen.dart';
import 'admin_applications_screen.dart';
import 'admin_audit_screen.dart';
import 'admin_campaigns_screen.dart';
import 'admin_cashier_screen.dart';
import 'admin_catalog_health_screen.dart';
import 'admin_coupons_screen.dart';
import 'admin_courier_accounts_screen.dart';
import 'admin_couriers_screen.dart';
import 'admin_customers_screen.dart';
import 'admin_deliveries_screen.dart';
import 'admin_delivery_rates_screen.dart';
import 'admin_departments_screen.dart';
import 'admin_featured_ads_screen.dart';
import 'admin_growth_screen.dart';
import 'admin_guide_screen.dart';
import 'admin_homepage_ads_screen.dart';
import 'admin_image_library_screen.dart';
import 'admin_insights_screen.dart';
import 'admin_limits_screen.dart';
import 'admin_look_review_screen.dart';
import 'admin_new_store_screen.dart';
import 'admin_notify_screen.dart';
import 'admin_products_screen.dart';
import 'admin_qr_screen.dart';
import 'admin_quick_add_screen.dart';
import 'admin_reports_screen.dart';
import 'admin_brides_screen.dart';
import 'admin_requests_screen.dart';
import 'admin_questions_screen.dart';
import 'admin_returns_screen.dart';
import 'admin_reviews_screen.dart';
import 'admin_search_words_screen.dart';
import 'admin_services_screen.dart';
import 'admin_silent_screen.dart';
import 'admin_staff_screen.dart';
import 'admin_stories_screen.dart';
import 'admin_stylist_log_screen.dart';
import 'admin_subscriptions_screen.dart';
import 'admin_system_screen.dart';
import 'admin_traffic_screen.dart';
import 'admin_twila_screen.dart';
import 'admin_visitors_screen.dart';
import 'admin_whatsapp_screen.dart';
import 'admin_wheel_screen.dart';
import 'admin_zones_screen.dart';

/// One screen of the admin app. [section] is the staff permission it needs ('*' = everyone, 'owner' = whoever manages staff);
/// [badge] is a key of the counters that come with the alerts.
class _Item {
  const _Item(this.title, this.hint, this.icon, this.section, this.page, {this.badge});

  final String title;
  final String hint;
  final IconData icon;
  final String section;
  final Widget page;
  final String? badge;
}

class _Group {
  const _Group(this.title, this.icon, this.items);

  final String title;
  final IconData icon;
  final List<_Item> items;
}

/// Ordered by how often each thing is opened in a working day.
const _groups = <_Group>[
  _Group('محتاج تصرّف منك', Icons.bolt_rounded, [
    _Item('التنبيهات', 'اللي محتاج تصرّف منك دلوقتي', Icons.notifications_active_rounded, 'home', AdminAlertsScreen()),
    _Item('طلبات الانضمام', 'محلات سجّلت بنفسها: فعّل أو ارفض', Icons.how_to_reg_rounded, 'stores', AdminApplicationsScreen(), badge: 'applications'),
    _Item('الاستبدال والاسترجاع', 'عميل عايز يبدّل أو يرجّع: وافق ورد عليه', Icons.sync_alt_rounded, 'orders', AdminReturnsScreen(), badge: 'returns'),
    _Item('أسئلة العملاء', 'سألوا تحت منتج: رد إنت أو المحل', Icons.question_answer_rounded, 'reviews', AdminQuestionsScreen(), badge: 'questions'),
    _Item('طلبات العملاء', 'تصميم خاص، ومش لاقيها نوفرهالك', Icons.inbox_rounded, 'requests', AdminRequestsScreen(), badge: 'requests'),
    _Item('جهاز العروسة', 'جهّز اختيارات لكل عروسة وانشرها ليها', Icons.diamond_rounded, 'requests', AdminBridesScreen(), badge: 'brides'),
    _Item('خدمات المحلات', 'تصوير وتصميم بنر وغلاف', Icons.handyman_rounded, 'requests', AdminServicesScreen(), badge: 'services'),
    _Item('المنتجات والمعاينة', 'راجع واعتمد وعدّل وأخفي أي منتج', Icons.inventory_2_rounded, 'catalog', AdminProductsScreen(), badge: 'products'),
    _Item('التقييمات', 'راجع ورد وأخفي', Icons.star_rounded, 'reviews', AdminReviewsScreen()),
  ]),
  _Group('الزوار والعملاء', Icons.groups_rounded, [
    _Item('السلات المتروكة', 'مين ساب إيه وبكام، وابعتله عرض', Icons.shopping_cart_rounded, 'analytics', AdminVisitorsScreen(initialTab: 1)),
    _Item('من غير إشعارات', 'ناس دخلت ومفعّلتش: وصّلهم برسالة على الموقع', Icons.notifications_off_rounded, 'analytics', AdminSilentScreen()),
    _Item('رحلة الزوار', 'كل زائر: فتح إيه وبحث عن إيه ووقف فين', Icons.explore_rounded, 'analytics', AdminVisitorsScreen()),
    _Item('العملاء', 'كل اللي طلبوا، وحظر الأرقام', Icons.person_search_rounded, 'customers', AdminCustomersScreen()),
    _Item('مركز الإشعارات', 'ابعت للعملاء أو المحلات بقوالب جاهزة', Icons.notifications_rounded, 'marketing', AdminNotifyScreen()),
    _Item('كلمات البحث', 'بيدوّروا على إيه ومش لاقيينه، وعلّم البحث', Icons.manage_search_rounded, 'analytics', AdminSearchWordsScreen()),
  ]),
  _Group('التوصيل', Icons.local_shipping_rounded, [
    _Item('التوصيل والمناديب', 'عيّن مندوب وشوف المتأخر', Icons.local_shipping_rounded, 'deliveries', AdminDeliveriesScreen(), badge: 'ready'),
    _Item('حساب المناديب', 'حصّلوا كام وسلّموا كام، وسجّل تسليم', Icons.account_balance_wallet_rounded, 'finance', AdminCourierAccountsScreen()),
    _Item('المناديب', 'ضيف وعدّل مناديب التوصيل', Icons.two_wheeler_rounded, 'network', AdminCouriersManageScreen()),
    _Item('رسوم التوصيل', 'سعر الشحن لكل منطقة', Icons.request_quote_rounded, 'network', AdminDeliveryRatesScreen()),
    _Item('مناطق الاستلام والخصم', 'خصم أكتر من منطقة', Icons.map_rounded, 'network', AdminZonesScreen()),
  ]),
  _Group('التسويق والعروض', Icons.campaign_rounded, [
    _Item('حملات التخفيضات', 'خصم أو شحن مجاني على المنصة', Icons.local_fire_department_rounded, 'marketing', AdminCampaignsScreen()),
    _Item('كوبونات تويست', 'اعمل كوبون أو وقّفه', Icons.confirmation_number_rounded, 'marketing', AdminCouponsScreen()),
    _Item('إعلانات الصفحة الرئيسية', 'البانرات الكبيرة فوق السوق', Icons.view_carousel_rounded, 'marketing', AdminHomepageAdsScreen()),
    _Item('الإعلانات والعروض المميزة', 'المحلات والمعلنين الخارجيين', Icons.ads_click_rounded, 'marketing', AdminFeaturedAdsScreen()),
    _Item('عجلة الحظ', 'الجوايز واللفّات والأرقام المحظورة', Icons.casino_rounded, 'marketing', AdminWheelScreen()),
    _Item('أدوات النمو', 'دعوة الأصحاب، الكاش باك، عرض الساعة', Icons.rocket_launch_rounded, 'marketing', AdminGrowthScreen()),
    _Item('QR وروابط', 'QR المنصة وكل محل', Icons.qr_code_2_rounded, 'marketing', AdminQrScreen()),
  ]),
  _Group('المحلات والمنتجات', Icons.store_mall_directory_rounded, [
    _Item('محل جديد', 'افتح حساب وابعت بيانات الدخول', Icons.add_business_rounded, 'stores', AdminNewStoreScreen()),
    _Item('اشتراكات المحلات', 'مين دفع ومين متأخر', Icons.payments_rounded, 'stores', AdminSubscriptionsScreen()),
    _Item('الإضافة السريعة', 'افتحها لمحلات تختارها وشوف وقت المنتج', Icons.flash_on_rounded, 'catalog', AdminQuickAddScreen()),
    _Item('الأقسام', 'إظهار وإخفاء وترتيب', Icons.category_rounded, 'catalog', AdminDepartmentsScreen(), badge: 'depts'),
    _Item('ستوري المحلات', 'شوف وامسح أي ستوري', Icons.auto_awesome_motion_rounded, 'catalog', AdminStoriesScreen()),
    _Item('مكتبة الصور', 'صور الأقسام وأحدث صور المنتجات', Icons.photo_library_rounded, 'catalog', AdminImageLibraryScreen()),
    _Item('ربط الكاشير', 'مفتاح الربط والاشتراك والمزامنة', Icons.point_of_sale_rounded, 'system', AdminCashierScreen()),
  ]),
  _Group('الأرقام والتقارير', Icons.bar_chart_rounded, [
    _Item('الزيارات', 'كام زيارة وجايين منين', Icons.show_chart_rounded, 'analytics', AdminTrafficScreen()),
    _Item('تحليلات السوق', 'الإيراد والعمولة وترتيب المحلات', Icons.insights_rounded, 'analytics', AdminInsightsScreen()),
    _Item('تقارير المحلات', 'مين بيبيع أكتر ومين مش بيرد', Icons.leaderboard_rounded, 'analytics', AdminReportsScreen()),
    _Item('النمو وصحة الكتالوج', 'صاعدة وناقصة بيانات', Icons.trending_up_rounded, 'analytics', AdminCatalogHealthScreen()),
  ]),
  _Group('تويلا', Icons.auto_awesome_rounded, [
    _Item('تويلا (المساعدة الذكية)', 'الدروس ولوك اليوم والملاحظات', Icons.auto_fix_high_rounded, 'ai', AdminTwilaScreen()),
    _Item('أسئلة تويلا وسرعتها', 'اللي اتسألت عنه ومالقتش رد', Icons.forum_rounded, 'ai', AdminStylistLogScreen()),
    _Item('مراجعة اللوك', 'اقبل أو ارفض عشان تتعلم', Icons.checkroom_rounded, 'ai', AdminLookReviewScreen()),
  ]),
  _Group('النظام والإعدادات', Icons.settings_rounded, [
    _Item('الموظفين والصلاحيات', 'حساب لكل موظف ويشوف إيه', Icons.admin_panel_settings_rounded, 'owner', AdminStaffScreen()),
    _Item('واتساب', 'الربط والقوالب ورسالة تجربة', Icons.chat_rounded, 'system', AdminWhatsappScreen()),
    _Item('الحدود والاستهلاك', 'منتجات الواتساب لكل محل، واستهلاك الذكاء', Icons.speed_rounded, 'system', AdminLimitsScreen(), badge: 'waUpgrade'),
    _Item('السيرفر والنسخ', 'الصحة والمساحة والنسخ الاحتياطي', Icons.dns_rounded, 'system', AdminSystemScreen()),
    _Item('سجل الحركات', 'مين عمل إيه وإمتى', Icons.history_rounded, 'system', AdminAuditScreen()),
    _Item('دليل اللوحة', 'شرح كل قسم', Icons.menu_book_rounded, '*', AdminGuideScreen()),
  ]),
];

const _defaultPins = ['السلات المتروكة', 'المنتجات والمعاينة', 'التوصيل والمناديب', 'من غير إشعارات'];

/// «المزيد»: pinned shortcuts on top, then short groups that open one at a time, so everything fits without a long scroll.
class AdminMoreTab extends StatefulWidget {
  const AdminMoreTab({super.key});

  @override
  State<AdminMoreTab> createState() => _AdminMoreTabState();
}

class _AdminMoreTabState extends State<AdminMoreTab> {
  static const _pinsKey = 'admin.more.pins';
  static const _maxPins = 8;
  final _search = TextEditingController();
  String _term = '';
  String? _open;
  List<String> _pins = _defaultPins;
  Map<String, int> _counts = const {};

  @override
  void initState() {
    super.initState();
    _restore();
    _loadCounts();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _restore() async {
    try {
      final saved = (await SharedPreferences.getInstance()).getStringList(_pinsKey);
      if (saved != null && mounted) setState(() => _pins = saved);
    } catch (_) {
      // The default shortcuts are fine.
    }
  }

  Future<void> _loadCounts() async {
    final repo = context.read<AdminRepository>();
    final session = context.read<AdminSession>();
    int n(Object? v) => v is num ? v.toInt() : 0;
    final next = <String, int>{};
    try {
      final d = await repo.alerts();
      next.addAll({
        'requests': n(d['sourcingNew']) + n(d['customNew']),
        'brides': n(d['bridesNew']),
        'services': n(d['servicesNew']),
        'returns': n(d['returnsNew']),
        'questions': n(d['questionsNew']),
        'products': n(d['productsIssues']),
        'depts': n(d['deptsPending']),
        'ready': n(d['ready']),
        'waUpgrade': n(d['waUpgradeNew']),
      });
    } catch (_) {
      // The counters are a hint only.
    }
    if (session.can('stores')) {
      try {
        final a = await repo.applications('pending');
        final c = a['counts'];
        if (c is Map) next['applications'] = n(c['pending']);
      } catch (_) {}
    }
    if (mounted) setState(() => _counts = next);
  }

  Future<void> _togglePin(String title) async {
    final pins = [..._pins];
    if (!pins.remove(title)) {
      if (pins.length >= _maxPins) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('أقصى حاجة 8 اختصارات. شيل واحد الأول.')));
        return;
      }
      pins.add(title);
    }
    setState(() => _pins = pins);
    try {
      await (await SharedPreferences.getInstance()).setStringList(_pinsKey, pins);
    } catch (_) {}
  }

  Future<void> _go(_Item i) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => i.page));
    if (mounted) _loadCounts();
  }

  int _count(_Item i) => i.badge == null ? 0 : (_counts[i.badge] ?? 0);

  Widget _badge(int n) => Container(
        constraints: const BoxConstraints(minWidth: 22),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        alignment: Alignment.center,
        decoration: BoxDecoration(color: kSale, borderRadius: BorderRadius.circular(20)),
        child: Text(n > 99 ? '99+' : '$n', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)),
      );

  Widget _row(_Item i, TileAccent a) {
    final n = _count(i);
    final pinned = _pins.contains(i.title);
    return InkWell(
      onTap: () => _go(i),
      child: Padding(
        padding: const EdgeInsetsDirectional.only(start: 14, end: 4),
        child: Row(children: [
          Icon(i.icon, size: 21, color: a.ink),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 9),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(i.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 14)),
                Text(i.hint, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
              ]),
            ),
          ),
          if (n > 0) _badge(n),
          IconButton(
            tooltip: pinned ? 'شيله من الاختصارات' : 'ثبّته في الاختصارات',
            onPressed: () => _togglePin(i.title),
            icon: Icon(pinned ? Icons.push_pin_rounded : Icons.push_pin_outlined, size: 18, color: pinned ? kOrange : const Color(0xFFB4BECC)),
          ),
        ]),
      ),
    );
  }

  Widget _groupCard(_Group g, List<_Item> items, int index) {
    final a = accentForIndex(index);
    final open = _open == g.title;
    final waiting = items.fold<int>(0, (s, i) => s + _count(i));
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: open ? a.tint2 : kLine)),
      child: Material(
        color: Colors.transparent,
        child: Column(children: [
          InkWell(
            onTap: () => setState(() => _open = open ? null : g.title),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Row(children: [
                Container(width: 38, height: 38, decoration: BoxDecoration(color: a.tint, borderRadius: BorderRadius.circular(12)), child: Icon(g.icon, size: 20, color: a.ink)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(g.title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14.5)),
                    if (!open) Text(items.map((i) => i.title).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5)),
                  ]),
                ),
                if (waiting > 0) Padding(padding: const EdgeInsetsDirectional.only(start: 8), child: _badge(waiting)),
                const SizedBox(width: 6),
                AnimatedRotation(turns: open ? 0.5 : 0, duration: const Duration(milliseconds: 180), child: const Icon(Icons.keyboard_arrow_down_rounded, color: kMuted)),
              ]),
            ),
          ),
          AnimatedSize(
            duration: const Duration(milliseconds: 200),
            curve: Curves.easeOut,
            alignment: Alignment.topCenter,
            child: open
                ? Column(children: [
                    for (final i in items) ...[const Divider(height: 1), _row(i, a)],
                  ])
                : const SizedBox(width: double.infinity),
          ),
        ]),
      ),
    );
  }

  Widget _pinned(List<(_Item, int)> pins) => LayoutBuilder(
        builder: (context, box) {
          final w = (box.maxWidth - 8 * 3) / 4;
          return Wrap(spacing: 8, runSpacing: 8, children: [
            for (final p in pins)
              SizedBox(
                width: w,
                child: Material(
                  color: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => _go(p.$1),
                    onLongPress: () => _togglePin(p.$1.title),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(4, 10, 4, 8),
                      child: Column(children: [
                        Badge(
                          isLabelVisible: _count(p.$1) > 0,
                          label: Text('${_count(p.$1)}'),
                          child: Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(color: accentForIndex(p.$2).tint, borderRadius: BorderRadius.circular(13)),
                            child: Icon(p.$1.icon, size: 21, color: accentForIndex(p.$2).ink),
                          ),
                        ),
                        const SizedBox(height: 6),
                        SizedBox(
                          height: 30,
                          child: Text(p.$1.title, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 11, height: 1.3)),
                        ),
                      ]),
                    ),
                  ),
                ),
              ),
          ]);
        },
      );

  @override
  Widget build(BuildContext context) {
    final session = context.watch<AdminSession>();
    bool allowed(_Item i) => i.section == '*' || (i.section == 'owner' ? session.canManageStaff : session.can(i.section));
    final needle = _term.trim();
    bool hit(_Group g, _Item i) => i.title.contains(needle) || i.hint.contains(needle) || g.title.contains(needle);
    final pins = <(_Item, int)>[
      for (final title in _pins)
        for (var g = 0; g < _groups.length; g++)
          for (final i in _groups[g].items)
            if (i.title == title && allowed(i)) (i, g),
    ];
    final found = <(_Item, int)>[
      if (needle.isNotEmpty)
        for (var g = 0; g < _groups.length; g++)
          for (final i in _groups[g].items)
            if (allowed(i) && hit(_groups[g], i)) (i, g),
    ];
    return RefreshIndicator(
      onRefresh: _loadCounts,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          TextField(
            controller: _search,
            decoration: InputDecoration(
              isDense: true,
              prefixIcon: const Icon(Icons.search),
              hintText: 'دوّر على أي شاشة: توصيل، كوبون، إشعار…',
              suffixIcon: _term.isEmpty
                  ? null
                  : IconButton(
                      tooltip: 'امسح',
                      icon: const Icon(Icons.close_rounded, size: 18),
                      onPressed: () {
                        _search.clear();
                        setState(() => _term = '');
                      },
                    ),
            ),
            onChanged: (v) => setState(() => _term = v),
          ),
          const SizedBox(height: 12),
          if (needle.isNotEmpty) ...[
            if (found.isEmpty)
              const Padding(padding: EdgeInsets.all(32), child: Center(child: Text('مفيش شاشة بالاسم ده', style: TextStyle(color: kMuted))))
            else
              Container(
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                child: Material(
                  color: Colors.transparent,
                  child: Column(children: [
                    for (var k = 0; k < found.length; k++) ...[if (k > 0) const Divider(height: 1), _row(found[k].$1, accentForIndex(found[k].$2))],
                  ]),
                ),
              ),
          ] else ...[
            if (pins.isNotEmpty) ...[_pinned(pins), const SizedBox(height: 14)],
            for (var g = 0; g < _groups.length; g++)
              if (_groups[g].items.any(allowed)) _groupCard(_groups[g], _groups[g].items.where(allowed).toList(), g),
          ],
        ],
      ),
    );
  }
}
