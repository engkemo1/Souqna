import 'dart:async';

import 'package:flutter/material.dart';

import '../theme.dart';

class _Slide {
  const _Slide(this.asset, this.href, {this.from, this.until, this.title, this.sub, this.cta, this.color, this.gift = false});

  final String asset;
  final String href;
  final String? title;
  final String? sub;
  final String? cta;
  final Color? color;
  final bool gift;
  final DateTime? from;
  final DateTime? until;

  bool activeAt(DateTime now) =>
      (from == null || !now.isBefore(from!)) && (until == null || now.isBefore(until!.add(const Duration(days: 1))));
}

/// The rotating banner of the home page (same slides as the website): shop, seasonal offers,
/// "can't find it", custom design and "open your store". Swipe or wait; tap to open.
class ServiceBanners extends StatefulWidget {
  const ServiceBanners({super.key, required this.onOpen});

  final void Function(String href) onOpen;

  @override
  State<ServiceBanners> createState() => _ServiceBannersState();
}

class _ServiceBannersState extends State<ServiceBanners> {
  static final _all = <_Slide>[
    _Slide('assets/brand/seasonal-ramadan.webp', '/ramadan', from: DateTime(2027, 1, 8), until: DateTime(2027, 2, 19)),
    _Slide('assets/brand/seasonal-eid.webp', '/eid', from: DateTime(2027, 2, 20), until: DateTime(2027, 3, 12)),
    const _Slide('assets/brand/bn-new.webp', '/search'),
    _Slide('assets/brand/bn-winter.webp', '/search?sale=1', until: DateTime(2027, 2, 28)),
    const _Slide('assets/brand/bn-delivery.webp', '/track'),
    const _Slide('assets/brand/bn-shop.webp', '/search'),
    // one gift slide at a time: the occasion's own while it lasts, the general one the rest of the year
    _Slide('assets/brand/bn-love.webp', '/search', gift: true, from: DateTime(2027, 2, 1), until: DateTime(2027, 2, 14)),
    _Slide('assets/brand/bn-mom.webp', '/search', gift: true, from: DateTime(2027, 3, 10), until: DateTime(2027, 3, 21)),
    const _Slide('assets/brand/bn-gift.webp', '/search', gift: true),
    const _Slide('assets/brand/bn-near.webp', '/near'),
    const _Slide('assets/brand/banner-request.webp', '/request', title: 'مش لاقيها؟ نوفرهالك', sub: 'ابعت صورة أو وصف ونوفرهالك', cta: 'ابعت طلبك', color: Color(0xFF8E3406)),
    const _Slide('assets/brand/banner-design.webp', '/custom-design', title: 'صمّم لبسك بنفسك', sub: 'فساتين، بدل، تيشيرتات، يونيفورم', cta: 'ابعت تصميمك', color: Color(0xFF022240)),
    const _Slide('assets/brand/bn-bride.webp', '/jihaz'),
    const _Slide('assets/brand/bn-store.webp', '/join'),
  ];

  late final List<_Slide> _slides = _liveSlides();

  static List<_Slide> _liveSlides() {
    final live = _all.where((s) => s.activeAt(DateTime.now())).toList();
    final firstGift = live.indexWhere((s) => s.gift);
    return [
      for (var i = 0; i < live.length; i++)
        if (!live[i].gift || i == firstGift) live[i],
    ];
  }

  final _controller = PageController();
  Timer? _timer;
  int _index = 0;

  @override
  void initState() {
    super.initState();
    _restart();
  }

  void _restart() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted || !_controller.hasClients || _slides.length < 2) return;
      _controller.animateToPage(
        (_index + 1) % _slides.length,
        duration: const Duration(milliseconds: 500),
        curve: Curves.easeOut,
      );
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
      child: Column(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(20),
            child: AspectRatio(
              aspectRatio: 2.1,
              child: PageView.builder(
                controller: _controller,
                itemCount: _slides.length,
                onPageChanged: (i) {
                  setState(() => _index = i);
                  _restart();
                },
                itemBuilder: (context, i) => GestureDetector(
                  onTap: () => widget.onOpen(_slides[i].href),
                  child: _SlideView(slide: _slides[i]),
                ),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var i = 0; i < _slides.length; i++)
                AnimatedContainer(
                  duration: const Duration(milliseconds: 250),
                  width: i == _index ? 18 : 7,
                  height: 7,
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  decoration: BoxDecoration(
                    color: i == _index ? kOrange : const Color(0xFFCBD3DF),
                    borderRadius: BorderRadius.circular(8),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// A photo slide. When it has its own title, the old small baked-in text is hidden under a colour
/// fade and the text is drawn here, big and crisp.
class _SlideView extends StatelessWidget {
  const _SlideView({required this.slide});

  final _Slide slide;

  @override
  Widget build(BuildContext context) {
    final color = slide.color;
    if (slide.title == null || color == null) {
      return Image.asset(slide.asset, fit: BoxFit.cover);
    }
    return Stack(
      fit: StackFit.expand,
      children: [
        Image.asset(slide.asset, fit: BoxFit.cover),
        Positioned.fill(
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.centerLeft,
                end: Alignment.centerRight,
                colors: [color, color, color.withValues(alpha: 0)],
                stops: const [0, 0.56, 0.68],
              ),
            ),
          ),
        ),
        Positioned(
          left: 14,
          top: 0,
          bottom: 0,
          width: MediaQuery.of(context).size.width * 0.5,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(slide.title!, maxLines: 2, style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w900, height: 1.25)),
              const SizedBox(height: 5),
              Text(slide.sub ?? '', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFE8EDF5), fontSize: 12.5, height: 1.4)),
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(color: const Color(0xFFFF8A3D), borderRadius: BorderRadius.circular(12)),
                child: Text(slide.cta ?? '', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13)),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
