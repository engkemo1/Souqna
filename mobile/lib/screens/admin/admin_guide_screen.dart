import 'package:flutter/material.dart';

import '../../theme.dart';
import '../../widgets/app_chrome.dart';

/// «دليل اللوحة»: a plain-language map of the admin app: a daily routine, what each group is for, and what every alert means.
class AdminGuideScreen extends StatelessWidget {
  const AdminGuideScreen({super.key});

  static const _routine = <(String, String)>[
    ('الصبح', 'افتح «التنبيهات»: الطلبات المتأخرة وأي مشكلة تشغيل. بعدها «طلبات الانضمام» لو في محل جديد مستني.'),
    ('على مدار اليوم', 'الطلبات الجديدة بتوصلك إشعار. افتح الطلب مباشرة من الإشعار وراجع المحل والمندوب.'),
    ('المساء', 'راجع «التوصيل والمناديب» (اللي لسه ماتسلّمش) وبعدها «تقارير المحلات» عشان تعرف مين مش بيرد.'),
    ('أسبوعيًا', 'شوف «تحليلات السوق» و«النمو وصحة الكتالوج»، وراجع التقييمات وستوري المحلات.'),
  ];

  static const _groups = <(IconData, String, String)>[
    (Icons.notifications_active_outlined, 'محتاج تصرّف منك', 'التنبيهات، طلبات الانضمام، مراجعة المنتجات واللوك، طلبات العملاء وخدمات المحلات. أي حاجة هنا مستنياك.'),
    (Icons.storefront_outlined, 'المحلات', 'محل جديد، تقارير المحلات، التقييمات، الستوري والمنتجات. من هنا بتتابع جودة كل محل.'),
    (Icons.local_shipping_outlined, 'التوصيل', 'تعيين المندوب، المناديب، رسوم المحافظات ومناطق الاستلام. أي تعديل في الرسوم بيتطبق على الطلبات الجديدة بس.'),
    (Icons.campaign_outlined, 'التسويق والمبيعات', 'بانرات الرئيسية، حملات التخفيض، الكوبونات، عجلة الحظ، QR وروابط، مركز الإشعارات وأدوات النمو.'),
    (Icons.insights_outlined, 'الأرقام والتحليل', 'الزيارات، رحلة الزوار (مين سابح سلته وليه)، تحليلات السوق، والعملاء.'),
    (Icons.auto_fix_high_outlined, 'تويلا والكتالوج', 'المساعدة الذكية، الأقسام (الخصائص وSEO والصورة وشكل التسوق) ومكتبة الصور.'),
    (Icons.settings_outlined, 'النظام', 'ربط الكاشير، الموظفين والصلاحيات، صحة السيرفر والنسخ، سجل الحركات وواتساب.'),
  ];

  static const _alerts = <(String, String)>[
    ('أدمن تويست · طلب جديد', 'طلب نزل على أي محل. اضغط عليه يفتحلك الطلب نفسه.'),
    ('العميل ألغى / عدّل الطلب', 'لازم تتابع مع المحل والمندوب لو الطلب كان اتعيّن.'),
    ('حجز للقياس', 'عميل عايز يقيس قطعة: المحل لازم يأكد خلال ساعتين.'),
    ('طلب توصيل جديد من تويست', 'طلب التوصيل علينا: عيّن له مندوب.'),
    ('محل طلب خدمة', 'تصوير أو تصميم بنر: افتح «خدمات المحلات».'),
  ];

  Widget _card(Widget child) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: child,
      );

  Widget _title(String t) => Padding(
        padding: const EdgeInsets.fromLTRB(2, 16, 2, 8),
        child: Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy)),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'دليل اللوحة', subtitle: 'كل حاجة بتعملها وإمتى'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 40),
        children: [
          _title('روتين اليوم'),
          for (final r in _routine)
            _card(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: kOrange.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
                child: Text(r.$1, style: const TextStyle(color: kOrange, fontWeight: FontWeight.w800, fontSize: 12)),
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(r.$2, style: const TextStyle(height: 1.6))),
            ])),
          _title('الشاشات حسب المجموعة'),
          for (final g in _groups)
            _card(Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(g.$1, color: kNavy),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(g.$2, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                const SizedBox(height: 4),
                Text(g.$3, style: const TextStyle(color: kMuted, height: 1.6, fontSize: 13)),
              ])),
            ])),
          _title('معنى الإشعارات'),
          for (final a in _alerts)
            _card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(a.$1, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              const SizedBox(height: 4),
              Text(a.$2, style: const TextStyle(color: kMuted, height: 1.6, fontSize: 13)),
            ])),
          _title('معلومة مهمة'),
          _card(const Text('إشعارات الأدمن بتبدأ بـ«أدمن تويست ·» وإشعارات المحلات بتبدأ بـ«محلك ·». لو مش جايلك إشعار، افتح التطبيق مرة وإنت متصل بالنت عشان يسجّل جهازك.', style: TextStyle(height: 1.6))),
        ],
      ),
    );
  }
}
