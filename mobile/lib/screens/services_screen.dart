import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../config/contact.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../widgets/cart_button.dart';

/// "خدمات تويست": everything Twist does besides a normal purchase, like the website's services page.
class ServicesScreen extends StatelessWidget {
  const ServicesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final items = <_Service>[
      const _Service(
        image: 'assets/brand/card-visual.webp',
        title: 'بحث بصورة',
        body: 'شفت لبس عجبك على إنستجرام أو تيك توك؟ ارفع صورته وهنلاقيلك أقرب قطع ليه من محلات بنها.',
        cta: 'ارفع صورة',
        href: '/visual',
      ),
      const _Service(
        image: 'assets/brand/card-request.webp',
        title: 'مش لاقيها؟ نوفرهالك',
        body: 'ابعت الاسم أو الصورة أو اللينك، ونأكد لك السعر والتوافر قبل أي طلب.',
        cta: 'ابعت طلبك',
        href: '/request',
      ),
      const _Service(
        image: 'assets/brand/card-design.webp',
        title: 'تصميم خاص وتصنيع للغير',
        body: 'فستان أو بدلة بتصميمك، يونيفورم لشركتك أو مطعمك أو مدرستك، لبس مناسبتك، أو أي فكرة تانية. من غير دفع ولا التزام.',
        cta: 'ابعت طلب تصميمك',
        href: '/custom-design',
      ),
      const _Service(
        icon: LucideIcons.truck,
        title: 'تتبّع طلبي',
        body: 'اعرف طلبك وصل فين من رقم الطلب ورقم موبايلك.',
        cta: 'تتبّع الطلب',
        href: '/track',
      ),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('خدمات Twist'), actions: const [CartButton()]),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(20)),
            child: const Row(
              children: [
                Icon(LucideIcons.scissors, color: kOrange, size: 34),
                SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('خدمات Twist', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
                      SizedBox(height: 2),
                      Text(
                        'غير التسوّق العادي: اختار الخدمة اللي محتاجها وابدأ من هنا.',
                        style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 13, height: 1.5),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          for (final s in items) ...[
            _ServiceCard(service: s, onTap: () => openAppLink(context, s.href)),
            const SizedBox(height: 14),
          ],
          Material(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => openAppLink(context, Contact.whatsappLink('أهلاً، محتاج مساعدة في خدمة على Twist'), external: true),
              child: Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: kLine),
                ),
                child: const Row(
                  children: [
                    Icon(LucideIcons.messageCircle, color: Color(0xFF1FA855), size: 30),
                    SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('مش عارف تختار؟', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                          Text('كلّم خدمة العملاء على واتساب.', style: TextStyle(color: kMuted, fontSize: 12.5)),
                        ],
                      ),
                    ),
                    Icon(LucideIcons.chevronLeft, color: kMuted),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),
          Material(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => openAppLink(context, 'https://twistegy.com/join'),
              child: Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: kLine),
                ),
                child: const Row(
                  children: [
                    Icon(LucideIcons.store, color: kOrange, size: 30),
                    SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('عندك محل ملابس؟', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                          Text('افتح متجرك على Twist وابدأ تبيع أونلاين.', style: TextStyle(color: kMuted, fontSize: 12.5)),
                        ],
                      ),
                    ),
                    Icon(LucideIcons.chevronLeft, color: kMuted),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Service {
  const _Service({this.image, this.icon, required this.title, required this.body, required this.cta, required this.href});

  final String? image;
  final IconData? icon;
  final String title;
  final String body;
  final String cta;
  final String href;
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({required this.service, required this.onTap});

  final _Service service;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      borderRadius: BorderRadius.circular(24),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Ink(
          decoration: const BoxDecoration(
            gradient: RadialGradient(
              center: Alignment(-0.7, 0.8),
              radius: 1.5,
              colors: [Color(0xFF274A85), Color(0xFF14305C), Color(0xFF0B1F42)],
              stops: [0, 0.45, 1],
            ),
          ),
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: service.image != null
                    ? Image.asset(service.image!, height: 110, fit: BoxFit.contain)
                    : Container(
                        width: 84,
                        height: 84,
                        decoration: const BoxDecoration(color: Color(0x1AFFFFFF), shape: BoxShape.circle),
                        child: Icon(service.icon, color: const Color(0xFFFFB98A), size: 42),
                      ),
              ),
              const SizedBox(height: 12),
              Text(service.title, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Text(service.body, style: const TextStyle(color: Color(0xBFFFFFFF), fontSize: 13, height: 1.6)),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                decoration: BoxDecoration(color: const Color(0xFFFF8A3D), borderRadius: BorderRadius.circular(12)),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(service.cta, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                    const SizedBox(width: 8),
                    const Icon(LucideIcons.arrowLeft, color: Colors.white, size: 18),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
