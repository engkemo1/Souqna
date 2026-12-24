import 'package:flutter/material.dart';

import '../theme.dart';

/// One accent per group, so each section of a «المزيد» page has its own soft colour.
class TileAccent {
  const TileAccent(this.ink, this.tint, this.tint2);
  final Color ink;
  final Color tint;
  final Color tint2;
}

const _accents = <TileAccent>[
  TileAccent(Color(0xFFE5560A), Color(0xFFFFEDE0), Color(0xFFFFD9BE)), // orange
  TileAccent(Color(0xFF1A56C4), Color(0xFFE6EFFE), Color(0xFFCFE0FD)), // blue
  TileAccent(Color(0xFF0E8A4F), Color(0xFFE2F6EC), Color(0xFFC6EBD6)), // green
  TileAccent(Color(0xFF7A3FE0), Color(0xFFF0E8FF), Color(0xFFE0D0FD)), // purple
  TileAccent(Color(0xFF0B7F86), Color(0xFFE0F5F6), Color(0xFFC2EBEE)), // teal
  TileAccent(Color(0xFFD1357A), Color(0xFFFFE6F0), Color(0xFFFFCDE1)), // pink
  TileAccent(Color(0xFFB27300), Color(0xFFFFF3D6), Color(0xFFFFE6A8)), // amber
];

TileAccent accentForIndex(int i) => _accents[i % _accents.length];

/// Rounded, consistent icons for the known screens. Falls back to the icon given by the page.
IconData tileIcon(String title, IconData fallback) => _icons[title] ?? fallback;

const _icons = <String, IconData>{
  // store-owner app
  'بيانات المحل': Icons.storefront_rounded,
  'الكاشير': Icons.point_of_sale_rounded,
  'مصمّم المتجر': Icons.dashboard_customize_rounded,
  'شكل المتجر': Icons.palette_rounded,
  'البانرات': Icons.view_carousel_rounded,
  'الأقسام': Icons.category_rounded,
  'الستوري': Icons.auto_awesome_motion_rounded,
  'خصومات على المنتجات': Icons.percent_rounded,
  'العروض والكوبونات': Icons.local_offer_rounded,
  'العروض الذكية': Icons.bolt_rounded,
  'خدمات من Twist': Icons.photo_camera_rounded,
  'التحليلات': Icons.bar_chart_rounded,
  'العملاء': Icons.groups_rounded,
  'التقييمات': Icons.star_rounded,
  'تغيير الباسورد': Icons.lock_rounded,
  // admin app
  'التنبيهات': Icons.notifications_active_rounded,
  'طلبات الانضمام': Icons.how_to_reg_rounded,
  'مراجعة المنتجات': Icons.fact_check_rounded,
  'مراجعة اللوك': Icons.checkroom_rounded,
  'طلبات العملاء': Icons.inbox_rounded,
  'خدمات المحلات': Icons.handyman_rounded,
  'محل جديد': Icons.add_business_rounded,
  'اشتراكات المحلات': Icons.payments_rounded,
  'تقارير المحلات': Icons.leaderboard_rounded,
  'ستوري المحلات': Icons.auto_awesome_motion_rounded,
  'المنتجات': Icons.inventory_2_rounded,
  'التوصيل والمناديب': Icons.local_shipping_rounded,
  'المناديب': Icons.two_wheeler_rounded,
  'رسوم التوصيل': Icons.request_quote_rounded,
  'مناطق الاستلام والخصم': Icons.map_rounded,
  'إعلانات الصفحة الرئيسية': Icons.campaign_rounded,
  'حملات التخفيضات': Icons.local_fire_department_rounded,
  'الإعلانات والعروض المميزة': Icons.ads_click_rounded,
  'كوبونات تويست': Icons.confirmation_number_rounded,
  'عجلة الحظ': Icons.casino_rounded,
  'مركز الإشعارات': Icons.notifications_rounded,
  'أدوات النمو': Icons.rocket_launch_rounded,
  'الزيارات': Icons.show_chart_rounded,
  'رحلة الزوار': Icons.explore_rounded,
  'تحليلات السوق': Icons.insights_rounded,
  'النمو وصحة الكتالوج': Icons.trending_up_rounded,
  'تويلا (المساعدة الذكية)': Icons.auto_fix_high_rounded,
  'أسئلة تويلا وسرعتها': Icons.forum_rounded,
  'مكتبة الصور': Icons.photo_library_rounded,
  'الموظفين والصلاحيات': Icons.admin_panel_settings_rounded,
  'السيرفر والنسخ': Icons.dns_rounded,
  'سجل الحركات': Icons.history_rounded,
  'واتساب': Icons.chat_rounded,
  'QR وروابط': Icons.qr_code_2_rounded,
};

const _groupIcons = <String, IconData>{
  'محلك': Icons.storefront_rounded,
  'البيع والتسويق': Icons.local_offer_rounded,
  'العملاء والأرقام': Icons.insights_rounded,
  'حسابك': Icons.person_rounded,
  'محتاج تصرّف منك': Icons.bolt_rounded,
  'المحلات': Icons.store_mall_directory_rounded,
  'التوصيل': Icons.local_shipping_rounded,
  'التسويق والمبيعات': Icons.campaign_rounded,
  'الأرقام والتحليل': Icons.bar_chart_rounded,
  'تويلا والكتالوج': Icons.auto_awesome_rounded,
  'النظام': Icons.settings_rounded,
};

/// Section heading for a group of tiles: coloured chip, name and count.
class TileGroupHeader extends StatelessWidget {
  const TileGroupHeader({super.key, required this.title, required this.accent, this.count});
  final String title;
  final TileAccent accent;
  final int? count;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(2, 20, 2, 10),
        child: Row(children: [
          Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(color: accent.tint, borderRadius: BorderRadius.circular(10)),
            child: Icon(_groupIcons[title] ?? Icons.folder_rounded, size: 17, color: accent.ink),
          ),
          const SizedBox(width: 10),
          Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
          if (count != null) Text('$count', style: const TextStyle(color: kMuted, fontWeight: FontWeight.w700, fontSize: 12.5)),
        ]),
      );
}

/// A modern shortcut card: soft gradient icon, title, one-line hint and a small arrow.
class ModernTile extends StatelessWidget {
  const ModernTile({super.key, required this.width, required this.icon, required this.title, required this.subtitle, required this.accent, required this.onTap});
  final double width;
  final IconData icon;
  final String title;
  final String subtitle;
  final TileAccent accent;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: width,
        child: Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          child: InkWell(
            borderRadius: BorderRadius.circular(20),
            splashColor: accent.tint,
            onTap: onTap,
            child: Container(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 13),
              constraints: const BoxConstraints(minHeight: 124),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine), boxShadow: const [BoxShadow(color: Color(0x0A03244D), blurRadius: 14, offset: Offset(0, 5))]),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(gradient: LinearGradient(colors: [accent.tint, accent.tint2], begin: Alignment.topRight, end: Alignment.bottomLeft), borderRadius: BorderRadius.circular(14)),
                    child: Icon(icon, size: 23, color: accent.ink),
                  ),
                  const Spacer(),
                  Container(width: 26, height: 26, decoration: const BoxDecoration(color: kSurface, shape: BoxShape.circle), child: const Icon(Icons.arrow_outward_rounded, size: 14, color: kMuted)),
                ]),
                const SizedBox(height: 12),
                Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14, height: 1.25)),
                if (subtitle.isNotEmpty) ...[
                  const SizedBox(height: 3),
                  Text(subtitle, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 11.5, height: 1.35)),
                ],
              ]),
            ),
          ),
        ),
      );
}
