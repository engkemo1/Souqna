import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../data/repository.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../widgets/modern_tile.dart';
import '../../widgets/qr_share_sheet.dart';
import 'change_password_screen.dart';
import 'customers_screen.dart';
import 'owner_analytics_screen.dart';
import 'owner_banners_screen.dart';
import 'owner_categories_screen.dart';
import 'owner_design_screen.dart';
import 'owner_discounts_screen.dart';
import 'owner_messages_screen.dart';
import 'owner_money_screen.dart';
import 'owner_offers_screen.dart';
import 'owner_pos_screen.dart';
import 'owner_promotions_screen.dart';
import 'owner_restock_screen.dart';
import 'owner_services_screen.dart';
import 'owner_staff_screen.dart';
import 'owner_stories_screen.dart';
import 'owner_theme_screen.dart';
import 'owner_questions_screen.dart';
import 'reviews_screen.dart';
import 'store_settings_screen.dart';

/// One screen of the shop's app. [roles] = who may open it: o owner, m manager, r orders staff, c catalog staff.
class _Item {
  const _Item(this.title, this.hint, this.icon, this.page, {this.roles = 'om', this.badge = const []});
  final String title;
  final String hint;
  final IconData icon;
  final Widget page;
  final String roles;

  /// Keys of the «needs you now» list whose counts show on this row.
  final List<String> badge;
}

class _Group {
  const _Group(this.title, this.icon, this.items);
  final String title;
  final IconData icon;
  final List<_Item> items;
}

const _groups = <_Group>[
  _Group('البيع والمخزون', Icons.inventory_2_rounded, [
    _Item('النواقص', 'خلص أو قرّب يخلص، وهات كام', Icons.inventory_rounded, OwnerRestockScreen(), roles: 'omc', badge: ['outSelling', 'low']),
    _Item('الكاشير', 'بيع سريع من الموبايل، ورديات وباركود', Icons.point_of_sale_rounded, OwnerPosScreen()),
    _Item('الأقسام', 'نظّم منتجاتك في أقسام', Icons.category_rounded, OwnerCategoriesScreen(), roles: 'omc'),
  ]),
  _Group('الفلوس والأرقام', Icons.insights_rounded, [
    _Item('حسابي مع تويست', 'المبيعات والعمولة والصافي كل شهر', Icons.account_balance_wallet_rounded, OwnerMoneyScreen()),
    _Item('التحليلات', 'مبيعات، زيارات، أكتر المنتجات والمحافظات', Icons.bar_chart_rounded, OwnerAnalyticsScreen()),
  ]),
  _Group('العملاء', Icons.groups_rounded, [
    _Item('العملاء', 'الأهم، الجداد، واللي بقالهم فترة', Icons.groups_rounded, OwnerCustomersScreen(), roles: 'omr'),
    _Item('التقييمات', 'رد على العملاء أو أخفي تقييم', Icons.star_rounded, OwnerReviewsScreen(), roles: 'omr', badge: ['lowReviews', 'reviews']),
    _Item('أسئلة العملاء', 'سألوا تحت منتج ومستنيين ردك', Icons.question_answer_rounded, OwnerQuestionsScreen(), roles: 'omrc', badge: ['questions']),
    _Item('الرسايل الجاهزة', 'واتساب ورد التقييمات بكلامك', Icons.chat_rounded, OwnerMessagesScreen()),
  ]),
  _Group('العروض والتسويق', Icons.local_offer_rounded, [
    _Item('خصومات على المنتجات', 'اختار منتجات وحط عليها خصم', Icons.percent_rounded, OwnerDiscountsScreen()),
    _Item('العروض والكوبونات', 'كوبون خصم أو شحن مجاني، وجاب كام', Icons.local_offer_rounded, OwnerOffersScreen()),
    _Item('العروض الذكية', 'اشتري 2 والتالت ببلاش، سعر مجموعة، شرائح', Icons.bolt_rounded, OwnerPromotionsScreen()),
    _Item('الستوري', 'انشر ستوري لمدة 24 ساعة', Icons.auto_awesome_motion_rounded, OwnerStoriesScreen()),
    _Item('خدمات من Twist', 'تصوير منتجات، تصميم بنر وغلاف', Icons.photo_camera_rounded, OwnerServicesScreen()),
  ]),
  _Group('شكل المحل', Icons.palette_rounded, [
    _Item('مصمّم المتجر', 'قالب، موسم، ترتيب الأقسام، عدّاد عروض', Icons.dashboard_customize_rounded, OwnerDesignScreen()),
    _Item('شكل المتجر', 'قوالب جاهزة وألوان محلك', Icons.palette_rounded, OwnerThemeScreen()),
    _Item('البانرات', 'صور كبيرة في أول صفحة محلك', Icons.view_carousel_rounded, OwnerBannersScreen()),
  ]),
  _Group('الإعدادات', Icons.settings_rounded, [
    _Item('بيانات المحل', 'الاسم، الأرقام، الشحن، المواعيد', Icons.storefront_rounded, StoreSettingsScreen()),
    _Item('الموظفين', 'ضيف موظفين بصلاحيات محددة', Icons.badge_rounded, OwnerStaffScreen(), roles: 'o'),
    _Item('تغيير الباسورد', 'باسورد حسابك', Icons.lock_rounded, ChangePasswordScreen(), roles: 'omrc'),
  ]),
];

const _defaultPins = ['النواقص', 'حسابي مع تويست', 'العملاء', 'خصومات على المنتجات'];

/// «المزيد»: the shop's link, pinned shortcuts, a search box, then short groups that open one at a time.
class OwnerMoreTab extends StatefulWidget {
  const OwnerMoreTab({super.key, required this.storeName});

  final String storeName;

  @override
  State<OwnerMoreTab> createState() => _OwnerMoreTabState();
}

class _OwnerMoreTabState extends State<OwnerMoreTab> {
  static const _pinsKey = 'owner.more.pins';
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

  String get _role => switch (context.read<SessionState>().staffPerm) { null => 'o', 'manager' => 'm', 'orders' => 'r', _ => 'c' };
  bool _allowed(_Item i) => i.roles.contains(_role);

  Future<void> _restore() async {
    try {
      final saved = (await SharedPreferences.getInstance()).getStringList(_pinsKey);
      if (saved != null && mounted) setState(() => _pins = saved);
    } catch (_) {
      // The default shortcuts are fine.
    }
  }

  Future<void> _loadCounts() async {
    if (!const ['o', 'm'].contains(_role)) return;
    try {
      final d = await context.read<Repository>().ownerDesk();
      final next = {for (final x in (d['todo'] is List ? d['todo'] as List : const []).whereType<Map>()) '${x['key']}': x['count'] is num ? (x['count'] as num).toInt() : 0};
      if (mounted) setState(() => _counts = next);
    } catch (_) {
      // The counters are a hint only.
    }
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

  int _count(_Item i) => i.badge.fold<int>(0, (s, k) => s + (_counts[k] ?? 0));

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

  Widget _header(String slug) {
    final link = 'https://twistegy.com/s/$slug';
    void open(String url) => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), gradient: const LinearGradient(colors: [Color(0xFF03244D), Color(0xFF0A3A75)], begin: Alignment.topRight, end: Alignment.bottomLeft)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(widget.storeName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
        if (slug.isNotEmpty) ...[
          Text(link, maxLines: 1, overflow: TextOverflow.ellipsis, textDirection: TextDirection.ltr, style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 12.5)),
          const SizedBox(height: 10),
          Row(children: [
            _HeaderBtn(Icons.copy_rounded, 'نسخ', () {
              Clipboard.setData(ClipboardData(text: link));
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخ رابط محلك')));
            }),
            const SizedBox(width: 8),
            _HeaderBtn(Icons.share_rounded, 'واتساب', () => open('https://wa.me/?text=${Uri.encodeComponent('تعالى شوف محلنا على تويست: $link')}')),
            const SizedBox(width: 8),
            _HeaderBtn(Icons.qr_code_2_rounded, 'QR', () => showQrShare(context, kind: 'store', url: link, name: widget.storeName)),
            const SizedBox(width: 8),
            _HeaderBtn(Icons.open_in_new_rounded, 'افتح', () => open(link)),
          ]),
        ],
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final needle = _term.trim();
    bool hit(_Group g, _Item i) => i.title.contains(needle) || i.hint.contains(needle) || g.title.contains(needle);
    final pins = <(_Item, int)>[
      for (final title in _pins)
        for (var g = 0; g < _groups.length; g++)
          for (final i in _groups[g].items)
            if (i.title == title && _allowed(i)) (i, g),
    ];
    final found = <(_Item, int)>[
      if (needle.isNotEmpty)
        for (var g = 0; g < _groups.length; g++)
          for (final i in _groups[g].items)
            if (_allowed(i) && hit(_groups[g], i)) (i, g),
    ];
    return RefreshIndicator(
      onRefresh: _loadCounts,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 100),
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          _header(session.store?.slug ?? ''),
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            decoration: InputDecoration(
              isDense: true,
              prefixIcon: const Icon(Icons.search),
              hintText: 'دوّر على أي شاشة: خصم، عملاء، بنر…',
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
              if (_groups[g].items.any(_allowed)) _groupCard(_groups[g], _groups[g].items.where(_allowed).toList(), g),
          ],
          const SizedBox(height: 10),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: kSale, minimumSize: const Size.fromHeight(50)),
            onPressed: () => context.read<SessionState>().logout(),
            icon: const Icon(Icons.logout, size: 18),
            label: const Text('تسجيل الخروج'),
          ),
        ],
      ),
    );
  }
}

class _HeaderBtn extends StatelessWidget {
  const _HeaderBtn(this.icon, this.label, this.onTap);

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Expanded(
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 4),
            decoration: BoxDecoration(color: const Color(0x24FFFFFF), borderRadius: BorderRadius.circular(12)),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(icon, size: 16, color: Colors.white),
                const SizedBox(width: 5),
                Text(label, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
              ]),
            ),
          ),
        ),
      );
}
