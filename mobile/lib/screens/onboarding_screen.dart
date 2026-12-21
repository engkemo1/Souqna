import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../theme.dart';

const _kSeenKey = 'onboarding_done_v1';

class _Slide {
  const _Slide(this.art, this.title, this.sub);

  final String art;
  final String title;
  final String sub;
}

const _slides = <_Slide>[
  _Slide('onb-art-1', 'اشتري من محلات حواليك', 'آلاف المنتجات من محلات قريبة منك'),
  _Slide('onb-art-2', 'ابحث بصورة', 'شفت لبس عجبك؟ ارفع صورته ونلاقيلك أقرب قطع'),
  _Slide('onb-art-3', 'مش لاقيها؟ نوفرهالك', 'ابعت الاسم أو الصورة ونأكد لك السعر'),
  _Slide('onb-art-4', 'بنصمم لك أي لبس', 'يونيفورم، بدل تخرج، أو لبس لبراند معين'),
  _Slide('onb-art-5', 'قابل تويلا، مساعدة الستايل', 'قوّلي المناسبة والميزانية وترشحلك إطلالة كاملة'),
  _Slide('onb-art-6', 'وفّر بالكوبونات', 'لفّ عجلة الحظ واكسب خصم'),
  _Slide('onb-art-7', 'تتبّع طلبك لحد باب بيتك', 'اعرف طلبك وصل فين في أي وقت'),
];

/// Shows the welcome slides once, on the very first launch, then the app.
class OnboardingGate extends StatefulWidget {
  const OnboardingGate({super.key, required this.child});

  final Widget child;

  @override
  State<OnboardingGate> createState() => _OnboardingGateState();
}

class _OnboardingGateState extends State<OnboardingGate> {
  bool? _seen;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    var seen = false;
    try {
      final prefs = await SharedPreferences.getInstance();
      seen = prefs.getBool(_kSeenKey) ?? false;
    } catch (_) {
      seen = true; // never block the app if storage fails
    }
    if (mounted) setState(() => _seen = seen);
  }

  Future<void> _finish() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_kSeenKey, true);
    } catch (_) {}
    if (mounted) setState(() => _seen = true);
  }

  @override
  Widget build(BuildContext context) {
    final seen = _seen;
    if (seen == null) return const ColoredBox(color: kNavy);
    if (seen) return widget.child;
    return OnboardingScreen(onDone: _finish);
  }
}

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key, required this.onDone});

  final VoidCallback onDone;

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _controller = PageController();
  int _index = 0;

  bool get _last => _index == _slides.length - 1;

  void _next() {
    if (_last) {
      widget.onDone();
    } else {
      _controller.nextPage(duration: const Duration(milliseconds: 320), curve: Curves.easeOutCubic);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF264881), Color(0xFF0D2043)]),
        ),
        child: SafeArea(
          child: Column(
            children: [
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(8, 4, 8, 0),
                  child: _last
                      ? const SizedBox(height: 48)
                      : TextButton(
                          onPressed: widget.onDone,
                          style: TextButton.styleFrom(foregroundColor: Colors.white70, minimumSize: const Size(64, 48)),
                          child: const Text('تخطّي', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                        ),
                ),
              ),
              Expanded(
                child: PageView.builder(
                  controller: _controller,
                  itemCount: _slides.length,
                  onPageChanged: (i) => setState(() => _index = i),
                  itemBuilder: (_, i) {
                    final sl = _slides[i];
                    return Column(
                      children: [
                        Expanded(
                          flex: 6,
                          child: ShaderMask(
                            blendMode: BlendMode.dstIn,
                            shaderCallback: (r) => const LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [Colors.transparent, Colors.black, Colors.black, Colors.transparent],
                              stops: [0, 0.12, 0.85, 1],
                            ).createShader(r),
                            child: Image.asset('assets/brand/${sl.art}.webp', fit: BoxFit.cover, width: double.infinity, height: double.infinity, alignment: Alignment.center),
                          ),
                        ),
                        Expanded(
                          flex: 3,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 28),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.start,
                              children: [
                                const SizedBox(height: 6),
                                Text(sl.title, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 27, fontWeight: FontWeight.w900, height: 1.3)),
                                const SizedBox(height: 10),
                                Text(sl.sub, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFC9D3E6), fontSize: 16, height: 1.6)),
                              ],
                            ),
                          ),
                        ),
                      ],
                    );
                  },
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 8, 24, 20),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (var i = 0; i < _slides.length; i++)
                          AnimatedContainer(
                            duration: const Duration(milliseconds: 220),
                            margin: const EdgeInsets.symmetric(horizontal: 3),
                            width: i == _index ? 24 : 8,
                            height: 8,
                            decoration: BoxDecoration(
                              color: i == _index ? kOrange : Colors.white30,
                              borderRadius: BorderRadius.circular(8),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    SizedBox(
                      width: double.infinity,
                      height: 54,
                      child: FilledButton(
                        onPressed: _next,
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFFFF8A3D),
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                          textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                        ),
                        child: Text(_last ? 'يلا نبدأ' : 'التالي'),
                      ),
                    ),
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
