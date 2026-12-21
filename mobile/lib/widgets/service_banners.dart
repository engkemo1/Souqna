import 'dart:async';

import 'package:flutter/material.dart';

import '../theme.dart';

class _Slide {
  const _Slide(this.asset, this.href, {this.from, this.until});

  final String asset;
  final String href;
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
    const _Slide('assets/brand/bn-new.webp', '/search'),
    _Slide('assets/brand/bn-winter.webp', '/search?sale=1', until: DateTime(2027, 2, 28)),
    const _Slide('assets/brand/bn-delivery.webp', '/track'),
    const _Slide('assets/brand/banner-shop.webp', '/search'),
    _Slide('assets/brand/seasonal-winter.webp', '/search?sale=1', until: DateTime(2027, 2, 28)),
    _Slide('assets/brand/seasonal-ramadan.webp', '/search', from: DateTime(2027, 1, 25), until: DateTime(2027, 3, 9)),
    _Slide('assets/brand/seasonal-eid.webp', '/search', from: DateTime(2027, 3, 5), until: DateTime(2027, 3, 20)),
    const _Slide('assets/brand/banner-request.webp', '/request'),
    const _Slide('assets/brand/banner-design.webp', '/custom-design'),
    const _Slide('assets/brand/banner-store.webp', '/join'),
  ];

  late final List<_Slide> _slides = _all.where((s) => s.activeAt(DateTime.now())).toList();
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
                  child: Image.asset(_slides[i].asset, fit: BoxFit.cover),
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
