import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../config/contact.dart';
import '../data/repository.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../widgets/app_chrome.dart';
import '../widgets/brand.dart';

/// «من نحن»: the website's about page as a real screen (same words), so it opens at once, even without internet.
class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  static const _why = <(IconData, String, String)>[
    (LucideIcons.store, 'محلات حقيقية', 'كل محل ليه صفحته ومنتجاته، وبتتعامل مع ناس تعرفهم.'),
    (LucideIcons.banknote, 'ادفع عند الاستلام', 'مفيش دفع مقدم. وفي بنها تقيس قدام المندوب وبعدين تدفع.'),
    (LucideIcons.truck, 'توصيل لحد البيت', 'بنوصّل طلبك لحد باب البيت.'),
  ];
  static const _how = <(IconData, String, String)>[
    (LucideIcons.search, 'اختار', 'تصفّح الأقسام أو دوّر بالاسم أو بصورة لبس عجبك.'),
    (LucideIcons.shoppingBag, 'اطلب', 'ضيف للسلة وأكمل الطلب بخطوات بسيطة.'),
    (LucideIcons.package, 'استلم وادفع', 'يوصلك الطلب، تجرّب وتدفع عند الاستلام.'),
  ];

  @override
  Widget build(BuildContext context) {
    Widget button(IconData icon, String label, String href) => Expanded(
          child: OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(0, 48),
              padding: const EdgeInsets.symmetric(horizontal: 6),
              foregroundColor: kNavy,
              side: const BorderSide(color: kLine),
            ),
            onPressed: () => openAppLink(context, href),
            icon: Icon(icon, size: 18),
            label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
          ),
        );
    return Scaffold(
      appBar: brandAppBar(title: const Text('من نحن')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24), boxShadow: kShadowSoft),
            child: const Column(
              children: [
                BrandLogo(height: 52),
                SizedBox(height: 16),
                Text(
                  'تويست سوق أونلاين بيجمع محلات الملابس والإكسسوارات في مكان واحد.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: kNavy, height: 1.6),
                ),
                SizedBox(height: 8),
                Text(
                  'بدل ما تلف على المحلات، بتشوف منتجاتهم كلها من موبايلك، تقارن وتختار، وتطلب. والدفع بيكون عند الاستلام بعد ما تجرّب.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: kMuted, height: 1.8),
                ),
                _ProductCount(),
              ],
            ),
          ),
          const _Heading('ليه تويست؟'),
          for (final w in _why) _Point(icon: w.$1, title: w.$2, text: w.$3, color: kNavy),
          const _Heading('إزاي بتشتغل؟'),
          for (final h in _how) _Point(icon: h.$1, title: h.$2, text: h.$3, color: kOrange),
          const _Heading('تواصل معانا'),
          Row(
            children: [
              button(LucideIcons.messageCircle, 'واتساب', Contact.whatsappLink('أهلاً تويست، عندي سؤال')),
              const SizedBox(width: 8),
              button(LucideIcons.phone, 'اتصل', 'tel:${Contact.phone}'),
              const SizedBox(width: 8),
              button(LucideIcons.mail, 'إيميل', 'mailto:${Contact.email}'),
            ],
          ),
          const SizedBox(height: 14),
          const Text(Contact.address, textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 13)),
        ],
      ),
    );
  }
}

/// The live number of products, taken from the home page already on the phone. Nothing is shown when it is not known.
class _ProductCount extends StatefulWidget {
  const _ProductCount();

  @override
  State<_ProductCount> createState() => _ProductCountState();
}

class _ProductCountState extends State<_ProductCount> {
  int _count = 0;

  @override
  void initState() {
    super.initState();
    context.read<Repository>().cachedMarketHome().then((home) {
      if (mounted && home != null) setState(() => _count = home.productCount);
    });
  }

  @override
  Widget build(BuildContext context) => _count == 0
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(top: 14),
          child: Text('+$_count منتج من محلات حقيقية', style: const TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700)),
        );
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 26, bottom: 12),
        child: Text(text, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: kNavy)),
      );
}

class _Point extends StatelessWidget {
  const _Point({required this.icon, required this.title, required this.text, required this.color});

  final IconData icon;
  final String title;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(14)),
              child: Icon(icon, color: Colors.white, size: 21),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: kNavy)),
                  const SizedBox(height: 2),
                  Text(text, style: const TextStyle(color: kMuted, height: 1.6)),
                ],
              ),
            ),
          ],
        ),
      );
}
