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
///
/// It is the only thing on the page that never stops moving, so it is kept cheap: about 25 pictures a second instead of the screen's 60-120
/// (it moves 13 points a second: nobody can see the difference), and none at all while the page scrolls, when it is out of sight,
/// behind another page, or when the app is in the background. The phone then has all its power for what the shopper is doing.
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

class _StreetStripState extends State<StreetStrip> with WidgetsBindingObserver {
  static StreetInfo _lastInfo = const StreetInfo(); // kept, so coming back to the page does not redraw old names first

  final _scroll = ScrollController();
  final _clock = ValueNotifier<double>(20); // seconds; the cars are already spread along the road
  static const _beat = Duration(milliseconds: 40);
  static const _panSeconds = 70.0; // one way along the street
  double _pan = 0; // 0 → 1 → 2 (= back at the start)
  Timer? _motion;
  ScrollPosition? _page; // the page the street is in
  bool _pageMoving = false;
  bool _shown = true; // this page is the one on the screen
  bool _awake = true; // the app is in front
  StreetPictures? _pictures = StreetPictures.ready;
  StreetInfo _info = _lastInfo;
  late List<StreetShop> _shops = _info.shops(widget.departments);
  bool _weak = false;
  bool _measuring = false;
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
    _poll = Timer.periodic(const Duration(minutes: 1), (_) {
      if (_shown && _awake) _loadInfo();
    }); // a campaign starts and ends by itself, as on the website
    WidgetsBinding.instance.addObserver(this);
    // The street opens the page, and the first seconds are always heavy (the app is starting, photos are arriving):
    // measured then, a good phone looked weak and the street stopped moving for good.
    _measure = Timer(const Duration(seconds: 4), () {
      _measuring = true;
      SchedulerBinding.instance.addTimingsCallback(_onTimings);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // false behind another tab or page, and from the moment another page starts to open over this one
    _shown = TickerMode.valuesOf(context).enabled && (ModalRoute.of(context)?.isCurrent ?? true);
    final page = Scrollable.maybeOf(context)?.position;
    if (!identical(page, _page)) {
      _leavePage();
      _page = page;
      page?.isScrollingNotifier.addListener(_onPageMoving);
      page?.addListener(_onPageOffset);
      _pageMoving = page?.isScrollingNotifier.value ?? false;
    }
    _setMotion();
  }

  void _leavePage() {
    _page?.isScrollingNotifier.removeListener(_onPageMoving);
    _page?.removeListener(_onPageOffset);
  }

  void _onPageMoving() {
    _pageMoving = _page?.isScrollingNotifier.value ?? false;
    _setMotion();
  }

  void _onPageOffset() {
    if (!_pageMoving) _setMotion(); // a jump to another place without a scroll
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _awake = state == AppLifecycleState.resumed;
    _setMotion();
  }

  /// The street sits at the top of the page: further down than this it cannot be seen.
  bool get _inSight {
    final page = _page;
    return page == null || !page.hasPixels || page.pixels < 700;
  }

  void _setMotion() {
    final move = !_weak && _shown && _awake && !_pageMoving && _inSight;
    if (move == (_motion != null)) return;
    _motion?.cancel();
    _motion = move ? Timer.periodic(_beat, (_) => _step()) : null;
  }

  void _step() {
    final seconds = _beat.inMilliseconds / 1000;
    _clock.value += seconds;
    if (_userTouched || !_scroll.hasClients) return;
    final max = _scroll.position.maxScrollExtent;
    if (max <= 0) return;
    _pan = (_pan + seconds / _panSeconds) % 2;
    _scroll.jumpTo(max * (_pan > 1 ? 2 - _pan : _pan));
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

  /// Samples the work each frame takes, as long as the street moves: if the phone cannot keep up, it stands still for good.
  void _onTimings(List<ui.FrameTiming> timings) {
    if (_weak || !mounted || _motion == null) return; // while the page scrolls, the frames are not the street's
    for (final t in timings) {
      _spans.add((t.buildDuration + t.rasterDuration).inMicroseconds);
    }
    if (_spans.length >= 90) {
      final avg = _spans.reduce((a, b) => a + b) / _spans.length;
      _spans.clear();
      if (avg > 14000) _goStill();
    }
  }

  void _stopMeasuring() {
    _measure?.cancel();
    if (_measuring) SchedulerBinding.instance.removeTimingsCallback(_onTimings);
    _measuring = false;
  }

  void _goStill() {
    _weak = true;
    _setMotion();
    _stopMeasuring();
    if (mounted) setState(() {});
  }

  void _touched() {
    _userTouched = true;
    _resume?.cancel();
    _resume = Timer(const Duration(seconds: 5), () {
      if (!mounted || _weak) return;
      // continue from where the shopper left it
      _userTouched = false;
      final max = _scroll.hasClients ? _scroll.position.maxScrollExtent : 0.0;
      if (max > 0) _pan = (_scroll.offset / max).clamp(0.0, 1.0);
    });
  }

  @override
  void dispose() {
    _resume?.cancel();
    _poll?.cancel();
    _motion?.cancel();
    _leavePage();
    WidgetsBinding.instance.removeObserver(this);
    _stopMeasuring();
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
