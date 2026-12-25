import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme.dart';

/// «شارع تويست»: the illustrated shop street of the website. It pans by itself and little cars drive along
/// the road; swipe along it and tap a shop front to open that department. Like the website, a weak phone
/// (slow frames) or "reduce motion" falls back to the still picture.
class StreetStrip extends StatefulWidget {
  const StreetStrip({super.key, required this.onDepartment, required this.onSearch});

  /// Opens a department by slug.
  final void Function(String slug, String label) onDepartment;

  /// Opens a search for shops that are not one department (shoes).
  final void Function(String query) onSearch;

  static const _height = 214.0;
  static const _ratio = 1600 / 540;

  // x position of each shop front as a fraction of the picture width, its label and where it leads.
  static const _shops = <({double x, String label, String? slug, String? query})>[
    (x: 0.096, label: 'جلاليب', slug: 'men_jalabiya', query: null),
    (x: 0.204, label: 'عبايات', slug: 'women_abaya', query: null),
    (x: 0.333, label: 'طرح وحجاب', slug: 'women_hijab', query: null),
    (x: 0.454, label: 'شنط', slug: 'women_bags', query: null),
    (x: 0.575, label: 'كوتشيات', slug: null, query: 'كوتشي'),
    (x: 0.690, label: 'أطفال', slug: 'kids', query: null),
    (x: 0.812, label: 'رجالي', slug: 'men', query: null),
    (x: 0.933, label: 'حريمي', slug: 'women', query: null),
  ];

  @override
  State<StreetStrip> createState() => _StreetStripState();
}

class _StreetStripState extends State<StreetStrip> with TickerProviderStateMixin {
  final _scroll = ScrollController();
  late final AnimationController _pan = AnimationController(vsync: this, duration: const Duration(seconds: 70));
  late final AnimationController _cars = AnimationController(vsync: this, duration: const Duration(seconds: 16))..repeat();
  bool _weak = false;
  bool _userTouched = false;
  Timer? _resume;
  Timer? _measure;
  final _spans = <int>[];

  @override
  void initState() {
    super.initState();
    _pan.addListener(_onPan);
    _pan.repeat(reverse: true);
    // The street opens the page, and the first seconds are always heavy (the app is starting, photos are arriving):
    // measured then, a good phone looked weak and the street stopped moving for good.
    _measure = Timer(const Duration(seconds: 4), () => SchedulerBinding.instance.addTimingsCallback(_onTimings));
  }

  /// Samples frame times: if the street makes the phone drop frames, switch to the still picture for good.
  void _onTimings(List<ui.FrameTiming> timings) {
    if (_weak || !mounted) return;
    for (final t in timings) {
      _spans.add(t.totalSpan.inMilliseconds);
    }
    if (_spans.length >= 90) {
      final avg = _spans.reduce((a, b) => a + b) / _spans.length;
      if (avg > 22) {
        _goStill();
      } else {
        _spans.clear();
        // a healthy phone: stop measuring after the first clean sample
        SchedulerBinding.instance.removeTimingsCallback(_onTimings);
      }
    }
  }

  void _goStill() {
    _weak = true;
    _pan.stop();
    _cars.stop();
    if (mounted) setState(() {});
  }

  void _onPan() {
    if (_userTouched || !_scroll.hasClients) return;
    final max = _scroll.position.maxScrollExtent;
    if (max > 0) _scroll.jumpTo(max * _pan.value);
  }

  void _touched() {
    _userTouched = true;
    _resume?.cancel();
    _resume = Timer(const Duration(seconds: 5), () {
      if (!mounted || _weak) return;
      // continue from where the shopper left it
      _userTouched = false;
      final max = _scroll.hasClients ? _scroll.position.maxScrollExtent : 0.0;
      if (max > 0) _pan.value = (_scroll.offset / max).clamp(0.0, 1.0);
      _pan.repeat(reverse: true);
    });
  }

  @override
  void dispose() {
    _resume?.cancel();
    _measure?.cancel();
    SchedulerBinding.instance.removeTimingsCallback(_onTimings);
    _pan.dispose();
    _cars.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const width = StreetStrip._height * StreetStrip._ratio;
    const height = StreetStrip._height;
    final still = _weak || MediaQuery.of(context).disableAnimations;
    if (still && _cars.isAnimating) {
      WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _goStill(); });
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 20, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: Text('تسوّق من الشارع', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
              ),
              Icon(LucideIcons.moveHorizontal, size: 18, color: kMuted),
              SizedBox(width: 4),
              Text('اسحب واضغط على المحل', style: TextStyle(fontSize: 12, color: kMuted)),
            ],
          ),
        ),
        SizedBox(
          height: height,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(22),
            child: Listener(
              onPointerDown: (_) => _touched(),
              child: SingleChildScrollView(
              controller: _scroll,
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              child: SizedBox(
                width: width,
                height: height,
                child: Stack(
                  children: [
                    Positioned.fill(child: Image.asset('assets/brand/street.webp', fit: BoxFit.fill)),
                    if (!still)
                      Positioned.fill(
                        child: IgnorePointer(
                          child: RepaintBoundary(
                            child: CustomPaint(painter: _CarsPainter(_cars)),
                          ),
                        ),
                      ),
                    for (final s in StreetStrip._shops)
                      Positioned(
                        left: s.x * width - 48,
                        top: 18,
                        width: 96,
                        height: height * 0.62,
                        child: Semantics(
                          button: true,
                          label: s.label,
                          child: GestureDetector(
                            behavior: HitTestBehavior.translucent,
                            onTap: () => s.slug != null ? widget.onDepartment(s.slug!, s.label) : widget.onSearch(s.query!),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Three little cars that drive along the road at the bottom of the picture.
class _CarsPainter extends CustomPainter {
  _CarsPainter(this.t) : super(repaint: t);

  final Animation<double> t;

  static const _colors = [kOrange, kNavy, Color(0xFFFFFFFF), Color(0xFF8FA3BF)];

  @override
  void paint(Canvas canvas, Size size) {
    final laneY = size.height * 0.915;
    final carW = size.height * 0.2;
    final carH = carW * 0.42;
    const cars = [(0.00, 0), (0.37, 1), (0.68, 2)];
    for (final c in cars) {
      final p = (t.value + c.$1) % 1.0;
      final x = -carW + p * (size.width + carW * 2);
      _car(canvas, Offset(x, laneY), carW, carH, _colors[c.$2 % _colors.length]);
    }
  }

  void _car(Canvas canvas, Offset o, double w, double h, Color body) {
    final fill = Paint()..color = body;
    final dark = Paint()..color = const Color(0xFF1B2B45);
    final glass = Paint()..color = const Color(0xCCDDEBFA);
    // shadow
    canvas.drawOval(Rect.fromLTWH(o.dx + w * .05, o.dy + h * .02, w * .9, h * .22), Paint()..color = const Color(0x22000000));
    // body and cabin (driving to the right)
    final base = RRect.fromRectAndRadius(Rect.fromLTWH(o.dx, o.dy - h * .62, w, h * .55), Radius.circular(h * .22));
    final cabin = Path()
      ..moveTo(o.dx + w * .24, o.dy - h * .62)
      ..lineTo(o.dx + w * .36, o.dy - h * 1.02)
      ..lineTo(o.dx + w * .70, o.dy - h * 1.02)
      ..lineTo(o.dx + w * .82, o.dy - h * .62)
      ..close();
    canvas.drawPath(cabin, fill);
    canvas.drawRRect(base, fill);
    // windows
    canvas.drawPath(
      Path()
        ..moveTo(o.dx + w * .29, o.dy - h * .66)
        ..lineTo(o.dx + w * .38, o.dy - h * .95)
        ..lineTo(o.dx + w * .52, o.dy - h * .95)
        ..lineTo(o.dx + w * .52, o.dy - h * .66)
        ..close(),
      glass,
    );
    canvas.drawPath(
      Path()
        ..moveTo(o.dx + w * .56, o.dy - h * .66)
        ..lineTo(o.dx + w * .56, o.dy - h * .95)
        ..lineTo(o.dx + w * .68, o.dy - h * .95)
        ..lineTo(o.dx + w * .77, o.dy - h * .66)
        ..close(),
      glass,
    );
    // headlight
    canvas.drawCircle(Offset(o.dx + w * .96, o.dy - h * .38), h * .07, Paint()..color = const Color(0xFFFFD25E));
    // wheels
    for (final wx in [.24, .74]) {
      canvas.drawCircle(Offset(o.dx + w * wx, o.dy - h * .1), h * .21, dark);
      canvas.drawCircle(Offset(o.dx + w * wx, o.dy - h * .1), h * .09, Paint()..color = const Color(0xFFB8C4D6));
    }
  }

  @override
  bool shouldRepaint(_CarsPainter old) => false;
}
