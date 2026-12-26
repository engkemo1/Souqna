import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/street.dart';
import '../theme.dart';
import 'street_art.dart';

/// «شارع تويست»: the same street as the website, with the same shops, people and cars, run by the same admin settings:
/// department names, hiding a department with too few products, the number of products, and the sale and free-delivery campaigns.
/// It pans by itself; swipe along it and tap a shop to open it. A weak phone (slow frames) or "reduce motion" gets it standing still.
class StreetStrip extends StatefulWidget {
  const StreetStrip({super.key, required this.departments, required this.onDepartment, required this.onSearch});

  /// The departments of the home page, with how many products each has.
  final List<Department> departments;

  /// Opens a department by slug.
  final void Function(String slug, String label) onDepartment;

  /// Opens a search for shops that are not one department (shoes).
  final void Function(String query) onSearch;

  @override
  State<StreetStrip> createState() => _StreetStripState();
}

class _StreetStripState extends State<StreetStrip> with TickerProviderStateMixin {
  static StreetInfo _lastInfo = const StreetInfo(); // kept, so coming back to the page does not redraw old names first

  final _scroll = ScrollController();
  final _clock = ValueNotifier<double>(20); // seconds; the cars are already spread along the road
  late final AnimationController _pan = AnimationController(vsync: this, duration: const Duration(seconds: 70));
  late final Ticker _ticker = createTicker((d) => _clock.value = 20 + d.inMicroseconds / 1e6);
  StreetPictures? _pictures = StreetPictures.ready;
  StreetInfo _info = _lastInfo;
  late List<StreetShop> _shops = _info.shops(widget.departments);
  bool _weak = false;
  bool _userTouched = false;
  bool _hint = true;
  Timer? _resume;
  Timer? _measure;
  Timer? _poll;
  final _spans = <int>[];

  @override
  void initState() {
    super.initState();
    if (_pictures == null) _loadPictures();
    _loadInfo();
    _poll = Timer.periodic(const Duration(minutes: 1), (_) => _loadInfo()); // a campaign starts and ends by itself, as on the website
    _pan.addListener(_onPan);
    _pan.repeat(reverse: true);
    _ticker.start();
    // The street opens the page, and the first seconds are always heavy (the app is starting, photos are arriving):
    // measured then, a good phone looked weak and the street stopped moving for good.
    _measure = Timer(const Duration(seconds: 4), () => SchedulerBinding.instance.addTimingsCallback(_onTimings));
  }

  @override
  void didUpdateWidget(StreetStrip old) {
    super.didUpdateWidget(old);
    if (!identical(old.departments, widget.departments)) {
      _shops = _info.shops(widget.departments);
      _loadInfo();
    }
  }

  Future<void> _loadPictures() async {
    try {
      final p = await StreetPictures.load();
      if (mounted) setState(() => _pictures = p);
    } catch (_) {
      // Without the pictures the space stays a plain sky; the rest of the page works.
    }
  }

  Future<void> _loadInfo() async {
    final info = await context.read<Repository>().streetInfo(_lastInfo);
    _lastInfo = info;
    if (!mounted) return;
    setState(() {
      _info = info;
      _shops = info.shops(widget.departments);
    });
  }

  /// Samples frame times: if the street makes the phone drop frames, it stands still for good.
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
    _ticker.stop();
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
    _poll?.cancel();
    SchedulerBinding.instance.removeTimingsCallback(_onTimings);
    _pan.dispose();
    _ticker.dispose();
    _clock.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _openShop(StreetShop s) {
    final search = s.dept.search;
    search != null ? widget.onSearch(search) : widget.onDepartment(s.dept.opens, s.label);
  }

  @override
  Widget build(BuildContext context) {
    final height = MediaQuery.sizeOf(context).width >= 640 ? 440.0 : 250.0; // the website's two heights
    if (_shops.isEmpty) return const SizedBox.shrink();
    if (!_weak && MediaQuery.disableAnimationsOf(context)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && !_weak) _goStill();
      });
    }
    final unit = height / streetUnits;
    final cut = streetCut(_shops.length);
    final width = (streetFullWidth - cut) * unit;
    final pictures = _pictures;
    return SizedBox(
      height: height,
      child: Stack(
        children: [
          Positioned.fill(
            child: Listener(
              onPointerDown: (_) => _touched(),
              child: NotificationListener<ScrollStartNotification>(
                onNotification: (n) {
                  if (_hint && n.dragDetails != null) setState(() => _hint = false);
                  return false;
                },
                child: SingleChildScrollView(
                  controller: _scroll,
                  scrollDirection: Axis.horizontal,
                  physics: const ClampingScrollPhysics(),
                  child: SizedBox(
                    width: width,
                    height: height,
                    child: Stack(
                      children: [
                        Positioned.fill(child: RepaintBoundary(child: CustomPaint(painter: StreetSkyPainter(clock: _clock, shops: _shops.length)))),
                        if (pictures != null) ...[
                          Positioned.fill(
                            child: RepaintBoundary(
                              child: CustomPaint(
                                painter: StreetShopsPainter(pictures: pictures, shops: _shops, sale: _info.sale, shipping: _info.shipping),
                              ),
                            ),
                          ),
                          Positioned.fill(
                            child: RepaintBoundary(
                              child: CustomPaint(
                                painter: StreetTrafficPainter(pictures: pictures, clock: _clock, shops: _shops.length, shipping: _info.shipping),
                              ),
                            ),
                          ),
                        ],
                        for (var i = 0; i < _shops.length; i++)
                          Positioned(
                            left: (streetShopX(i) - cut) * unit,
                            top: streetShopTop(i) * unit,
                            width: 180 * unit,
                            height: (450 - streetShopTop(i)) * unit,
                            child: Semantics(
                              button: true,
                              label: _shops[i].count == null ? _shops[i].label : '${_shops[i].label}، ${_shops[i].count} منتج',
                              child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => _openShop(_shops[i])),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
          // The street melts into the page at its edges, as on the website.
          if (_info.sale == null && _info.shipping == null) // a campaign hangs its banner there
            _fade(Alignment.topCenter, Alignment.bottomCenter, top: 0, left: 0, right: 0, height: height * .26),
          _fade(Alignment.bottomCenter, Alignment.topCenter, bottom: 0, left: 0, right: 0, height: height * .14),
          _fade(Alignment.centerLeft, Alignment.centerRight, top: 0, bottom: 0, left: 0, width: 32),
          _fade(Alignment.centerRight, Alignment.centerLeft, top: 0, bottom: 0, right: 0, width: 32),
          Positioned(
            left: 0,
            right: 0,
            bottom: 12,
            child: IgnorePointer(
              child: AnimatedOpacity(
                opacity: _hint ? 1 : 0,
                duration: const Duration(milliseconds: 500),
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
                    decoration: BoxDecoration(
                      color: const Color(0xF2FFFFFF),
                      borderRadius: BorderRadius.circular(99),
                      boxShadow: const [BoxShadow(color: Color(0x1A03244D), blurRadius: 8, offset: Offset(0, 3))],
                    ),
                    child: const Text('شارع المحلات — اسحب واتمشّى', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFFB03A00))),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _fade(Alignment from, Alignment to, {double? top, double? bottom, double? left, double? right, double? width, double? height}) => Positioned(
        top: top,
        bottom: bottom,
        left: left,
        right: right,
        width: width,
        height: height,
        child: IgnorePointer(
          child: DecoratedBox(
            decoration: BoxDecoration(gradient: LinearGradient(begin: from, end: to, colors: const [kBg, Color(0x00F6F8FB)])),
          ),
        ),
      );
}
