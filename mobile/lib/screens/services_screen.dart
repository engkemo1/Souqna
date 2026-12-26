import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../config/contact.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../widgets/app_chrome.dart';
import '../widgets/cart_button.dart';
import 'twila_screen.dart';

/// "خدمات تويست": every service is a picture card (the same art as the website) with a real button on top.
class ServicesScreen extends StatelessWidget {
  const ServicesScreen({super.key});

  void _go(BuildContext context, String href) => href == '/twila'
      ? Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TwilaScreen()))
      : openAppLink(context, href);

  @override
  Widget build(BuildContext context) {
    const items = <_Service>[
      _Service(image: 'svc-art-twila', title: 'تويلا', sub: 'مساعدة الستايل بتاعتك', cta: 'ابدأ المحادثة', href: '/twila'),
      _Service(image: 'svc-art-visual', title: 'بحث بصورة', sub: 'ارفع صورة لبس عجبك', cta: 'ارفع صورة', href: '/visual'),
      _Service(image: 'svc-art-request', title: 'مش لاقيها؟', sub: 'نوفرهالك ونأكد السعر', cta: 'ابعت طلبك', href: '/request'),
      _Service(image: 'svc-art-design', title: 'تصميم خاص', sub: 'بنصمم لك أي لبس', cta: 'ابعت تصميمك', href: '/custom-design'),
    ];
    const bride = _Service(image: 'svc-bride', title: 'جهاز العروسة', sub: '', cta: 'اكتبي جهازك', href: '/jihaz');
    final w = MediaQuery.of(context).size.width;
    final cardW = (w - 16 * 2 - 12) / 2;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: const Text('خدماتنا'), actions: const [CartButton()]),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 120),
        children: [
          const Text('اختار الخدمة اللي محتاجها', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: kNavy)),
          const SizedBox(height: 14),
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final s in items) SizedBox(width: cardW, child: _GridCard(service: s, onTap: () => _go(context, s.href))),
            ],
          ),
          const SizedBox(height: 12),
          _ServiceCard(service: bride, onTap: () => _go(context, bride.href)),
          const SizedBox(height: 12),
          _ServiceCard(service: const _Service(image: 'svc-track', title: 'تتبّع طلبي', sub: '', cta: 'تتبّع الطلب', href: '/track'), onTap: () => _go(context, '/track')),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _MiniAction(
                  icon: LucideIcons.messageCircle,
                  color: const Color(0xFF1FA855),
                  title: 'مش عارف تختار؟',
                  sub: 'كلّمنا على واتساب',
                  onTap: () => openAppLink(context, Contact.whatsappLink('أهلاً، محتاج مساعدة في خدمة على Twist'), external: true),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _MiniAction(
                  icon: LucideIcons.store,
                  color: kOrange,
                  title: 'عندك محل؟',
                  sub: 'افتح متجرك معانا',
                  onTap: () => openAppLink(context, 'https://twistegy.com/join'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Service {
  const _Service({required this.image, required this.title, required this.sub, required this.cta, required this.href});

  final String image;
  final String title;
  final String sub;
  final String cta;
  final String href;
}

/// The picture has a calm empty strip at the bottom; the real, tappable button sits there.
class _ServiceCard extends StatefulWidget {
  const _ServiceCard({required this.service, required this.onTap});

  final _Service service;
  final VoidCallback onTap;

  @override
  State<_ServiceCard> createState() => _ServiceCardState();
}

class _ServiceCardState extends State<_ServiceCard> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => setState(() => _down = true),
      onTapCancel: () => setState(() => _down = false),
      onTapUp: (_) => setState(() => _down = false),
      onTap: widget.onTap,
      child: AnimatedScale(
        scale: _down ? 0.98 : 1,
        duration: const Duration(milliseconds: 110),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(26),
            boxShadow: const [BoxShadow(color: Color(0x330B1F42), blurRadius: 20, offset: Offset(0, 10))],
          ),
          clipBehavior: Clip.antiAlias,
          child: AspectRatio(
            aspectRatio: 4 / 3,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.asset('assets/brand/${widget.service.image}.webp', fit: BoxFit.cover),
                Positioned(
                  right: 18,
                  bottom: 16,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFF8A3D),
                      borderRadius: BorderRadius.circular(15),
                      boxShadow: const [BoxShadow(color: Color(0x66F8620A), blurRadius: 14, offset: Offset(0, 6))],
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(widget.service.cta, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 14.5)),
                        const SizedBox(width: 8),
                        const Icon(LucideIcons.arrowLeft, color: Colors.white, size: 17),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Two of these sit side by side: art on top, a real title, a one-line hint and the button.
class _GridCard extends StatelessWidget {
  const _GridCard({required this.service, required this.onTap});

  final _Service service;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(24),
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF264881), Color(0xFF0D2043)]),
            boxShadow: const [BoxShadow(color: Color(0x330B1F42), blurRadius: 16, offset: Offset(0, 8))],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AspectRatio(aspectRatio: 1.05, child: Image.asset('assets/brand/${service.image}.webp', fit: BoxFit.cover)),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(service.title, style: const TextStyle(color: Colors.white, fontSize: 16.5, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 3),
                      Text(service.sub, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFC9D3E6), fontSize: 12.5, height: 1.4)),
                      const SizedBox(height: 10),
                      Container(
                        height: 38,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(color: const Color(0xFFFF8A3D), borderRadius: BorderRadius.circular(12)),
                        child: Text(service.cta, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13.5)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _MiniAction extends StatelessWidget {
  const _MiniAction({required this.icon, required this.color, required this.title, required this.sub, required this.onTap});

  final IconData icon;
  final Color color;
  final String title;
  final String sub;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(13)),
                child: Icon(icon, color: color, size: 21),
              ),
              const SizedBox(height: 10),
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              const SizedBox(height: 2),
              Text(sub, style: const TextStyle(color: kMuted, fontSize: 12.5)),
            ],
          ),
        ),
      ),
    );
  }
}
