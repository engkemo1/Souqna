import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;

import '../models/street.dart';
import '../theme.dart';

// «شارع تويست», drawn exactly as on the website (web/src/components/market/StreetScene.jsx). The two pictures were made from the
// website's own drawing: `street-back.webp` is the buildings and the road with empty shops, `street-sprites.webp` holds the goods,
// people, trees and cars. Names, numbers, sale tags and banners are written here because the admin changes them.
// All the numbers below are the website's own drawing units: the street is 3198 wide and 640 high, starting 30 from the top.

const streetFullWidth = 3198.0;
const streetUnits = 640.0;
const _top = 30.0;
const _step = 226.0;
const _shopTops = [168.0, 140.0, 176.0, 150.0, 172.0, 144.0, 164.0, 152.0, 170.0, 142.0, 166.0, 148.0, 174.0, 146.0];
const _spriteScale = 2.0;

/// Left edge of the shop in place [i] (0 is the first one, on the right).
double streetShopX(int i) => streetFullWidth - 40 - 180 - i * _step;
double streetShopTop(int i) => _shopTops[i % _shopTops.length] - _top;

/// Everything left of this is cut: the places of the departments that are hidden now.
double streetCut(int shops) => (streetDepts.length - shops) * _step;

/// Place in the pictures file, and where its corner goes from the point it stands on.
const _sprites = <String, (Rect, Offset)>{
  'balloon': (Rect.fromLTWH(1001, 1116, 36, 119), Offset(85, 461)),
  'bench': (Rect.fromLTWH(222, 1263, 176, 82), Offset(-44, 516)),
  'bin': (Rect.fromLTWH(162, 1263, 56, 88), Offset(-14, 511)),
  'board': (Rect.fromLTWH(529, 1116, 96, 131), Offset(-24, 490.5)),
  'cat': (Rect.fromLTWH(562, 1263, 81, 60), Offset(-14, 524)),
  'g_abaya': (Rect.fromLTWH(94, 708, 104, 220), Offset(38, 330)),
  'g_acc': (Rect.fromLTWH(629, 1116, 176, 127), Offset(20, 371.5)),
  'g_bag': (Rect.fromLTWH(2, 1116, 176, 143), Offset(20, 363.5)),
  'g_bride': (Rect.fromLTWH(730, 708, 149, 202), Offset(28.5, 334)),
  'g_denim': (Rect.fromLTWH(1259, 708, 76, 198), Offset(45, 335)),
  'g_dress': (Rect.fromLTWH(334, 708, 112, 212), Offset(36, 335)),
  'g_groom': (Rect.fromLTWH(538, 708, 84, 212), Offset(43, 333)),
  'g_hijab': (Rect.fromLTWH(2, 708, 88, 222), Offset(42, 329)),
  'g_jalabiya': (Rect.fromLTWH(626, 708, 100, 211), Offset(39, 334.5)),
  'g_kids': (Rect.fromLTWH(128, 934, 102, 175), Offset(47, 352)),
  'g_shoes': (Rect.fromLTWH(809, 1116, 188, 119), Offset(20, 369.5)),
  'g_sport': (Rect.fromLTWH(202, 708, 128, 213), Offset(44, 333)),
  'g_suit': (Rect.fromLTWH(450, 708, 84, 212), Offset(43, 333)),
  'g_under': (Rect.fromLTWH(344, 1116, 181, 135), Offset(20, 371.5)),
  'girl': (Rect.fromLTWH(1186, 934, 60, 149), Offset(-15, 480.5)),
  'lamp': (Rect.fromLTWH(2, 2, 136, 702), Offset(-34, 198)),
  'lampTwist': (Rect.fromLTWH(142, 2, 152, 702), Offset(-38, 198)),
  'mom': (Rect.fromLTWH(482, 2, 126, 249), Offset(-25.5, 433.5)),
  'p0': (Rect.fromLTWH(612, 2, 120, 239), Offset(-24, 438)),
  'p1': (Rect.fromLTWH(984, 2, 120, 231), Offset(-36, 442)),
  'p2': (Rect.fromLTWH(736, 2, 120, 239), Offset(-24, 438)),
  'p3': (Rect.fromLTWH(1108, 2, 96, 231), Offset(-24, 442)),
  'p4': (Rect.fromLTWH(860, 2, 120, 239), Offset(-36, 438)),
  'p5': (Rect.fromLTWH(1208, 2, 120, 231), Offset(-24, 442)),
  'plant': (Rect.fromLTWH(2, 934, 122, 178), Offset(-30, 466)),
  'r_abaya': (Rect.fromLTWH(1201, 1116, 156, 114), Offset(25, 19)),
  'r_bride': (Rect.fromLTWH(162, 1361, 156, 50), Offset(25, 19)),
  'r_denim': (Rect.fromLTWH(2, 1263, 156, 94), Offset(25, 19)),
  'r_dress': (Rect.fromLTWH(647, 1263, 156, 50), Offset(25, 19)),
  'r_groom': (Rect.fromLTWH(322, 1361, 156, 50), Offset(25, 19)),
  'r_hijab': (Rect.fromLTWH(402, 1263, 156, 64), Offset(25, 19)),
  'r_jalabiya': (Rect.fromLTWH(1041, 1116, 156, 115), Offset(25, 19)),
  'r_kids': (Rect.fromLTWH(967, 1263, 156, 50), Offset(25, 19)),
  'r_shoes': (Rect.fromLTWH(1127, 1263, 156, 50), Offset(25, 19)),
  'r_sport': (Rect.fromLTWH(2, 1361, 156, 50), Offset(25, 19)),
  'r_suit': (Rect.fromLTWH(807, 1263, 156, 50), Offset(25, 19)),
  'rack': (Rect.fromLTWH(182, 1116, 158, 140), Offset(-39.5, 484)),
  'scooter0': (Rect.fromLTWH(858, 934, 160, 165), Offset(-6, 574)),
  'scooter1': (Rect.fromLTWH(1022, 934, 160, 165), Offset(-74, 574)),
  'tree': (Rect.fromLTWH(298, 2, 180, 334), Offset(-44, 392)),
  'tuk0': (Rect.fromLTWH(883, 708, 184, 202), Offset(-8, 558)),
  'tuk1': (Rect.fromLTWH(1071, 708, 184, 202), Offset(-84, 558)),
  'van0': (Rect.fromLTWH(234, 934, 308, 167), Offset(-72, 576)),
  'van1': (Rect.fromLTWH(546, 934, 308, 167), Offset(-82, 576)),
};

/// The two pictures, read once.
class StreetPictures {
  const StreetPictures(this.back, this.sprites);

  final ui.Image back;
  final ui.Image sprites;

  static StreetPictures? ready;
  static Future<StreetPictures>? _loading;

  static Future<StreetPictures> load() => _loading ??= _load();

  static Future<StreetPictures> _load() async {
    try {
      final both = await Future.wait([_read('assets/brand/street-back.webp'), _read('assets/brand/street-sprites.webp')]);
      return ready = StreetPictures(both[0], both[1]);
    } catch (_) {
      _loading = null; // try again the next time the street is opened
      rethrow;
    }
  }

  static Future<ui.Image> _read(String path) async {
    final data = await rootBundle.load(path);
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes));
    return (await codec.getNextFrame()).image;
  }
}

final _smooth = Paint()..filterQuality = FilterQuality.medium;

void _sprite(Canvas canvas, ui.Image sheet, String name, double x, [double y = 0]) {
  final s = _sprites[name];
  if (s == null) return;
  final (from, at) = s;
  canvas.drawImageRect(sheet, from, Rect.fromLTWH(x + at.dx, y + at.dy, from.width / _spriteScale, from.height / _spriteScale), _smooth);
}

/// Text centred on [x] with its baseline on [y], like SVG text.
void _text(Canvas canvas, String text, double x, double y, double size, Color color, {double? maxWidth}) {
  final p = TextPainter(
    text: TextSpan(text: text, style: TextStyle(fontFamily: kFont, fontSize: size, fontWeight: FontWeight.w700, color: color)),
    textDirection: TextDirection.rtl,
    maxLines: 1,
  )..layout();
  canvas.save();
  canvas.translate(x, y);
  if (maxWidth != null && p.width > maxWidth) canvas.scale(maxWidth / p.width); // a long name is made smaller, never cut
  p.paint(canvas, Offset(-p.width / 2, -p.computeDistanceToActualBaseline(TextBaseline.alphabetic)));
  canvas.restore();
  p.dispose();
}

/// Scales the drawing units to the widget and hides the empty places on the left.
void _enter(Canvas canvas, Size size, int shops) {
  canvas.clipRect(Offset.zero & size);
  canvas.scale(size.height / streetUnits);
  canvas.translate(-streetCut(shops), -_top);
}

/// 0 → 1 → 0, softly, taking [seconds] each way.
double _swing(double t, double seconds, [double shift = 0]) => .5 - .5 * math.cos(math.pi * (t + shift) / seconds);

/// The sky: the sun, clouds and birds behind the buildings.
class StreetSkyPainter extends CustomPainter {
  StreetSkyPainter({required this.clock, required this.shops}) : super(repaint: clock);

  final ValueNotifier<double> clock;
  final int shops;

  static const _birds = [(260.0, 110.0, 70.0, -14.0, 14.0, 24.0), (1010.0, 92.0, 60.0, 14.0, 17.0, 20.0), (1330.0, 126.0, 50.0, -12.0, 12.0, 16.0)];

  @override
  void paint(Canvas canvas, Size size) {
    final t = clock.value;
    canvas.drawRect(
      Offset.zero & size,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFFF6F9FD), Color(0xFFEEF3FA), Color(0xFFF4F7FB)],
        ).createShader(Offset.zero & size),
    );
    canvas.save();
    _enter(canvas, size, shops);
    final breath = 1 + .1 * _swing(t, 6);
    const sun = Offset(streetFullWidth - 190, 130);
    canvas.drawCircle(sun, 86 * breath, Paint()..color = const Color(0x47FFD2A8));
    canvas.drawCircle(sun, 46 * breath, Paint()..color = const Color(0xD9FFC592));
    final cloud = Paint()..color = const Color(0xD9FFFFFF);
    for (var i = 0; i * 520 < streetFullWidth; i++) {
      final x = 120.0 + i * 520 + (i * 97) % 120 + (i.isOdd ? -60 : 60) * _swing(t, 30.0 + (i * 7) % 20, i * 5.0);
      final y = 62.0 + (i * 41) % 36;
      canvas.drawOval(Rect.fromCenter(center: Offset(x, y + 20), width: 124, height: 28), cloud);
      canvas.drawOval(Rect.fromCenter(center: Offset(x + 36, y + 8), width: 72, height: 28), cloud);
    }
    final wing = Paint()
      ..color = const Color(0x8C03244D)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.8
      ..strokeCap = StrokeCap.round;
    for (final dx in const [0.0, 1100.0, 2200.0]) {
      for (var k = 0; k < _birds.length; k++) {
        final (x, y, mx, my, seconds, w) = _birds[k];
        final p = _swing(t, seconds, k * 3.0);
        canvas.drawPath(
          Path()
            ..moveTo(x + dx + mx * p, y + my * p)
            ..relativeQuadraticBezierTo(w / 4, -7, w / 2, 0)
            ..relativeQuadraticBezierTo(w / 4, -7, w / 2, 0),
          wing,
        );
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(StreetSkyPainter old) => old.shops != shops || old.clock != clock;
}

/// The street itself: buildings, shop names, goods, sale tags, trees. Painted once, and again only when the admin's data changes.
class StreetShopsPainter extends CustomPainter {
  StreetShopsPainter({required this.pictures, required this.shops, this.sale, this.shipping});

  final StreetPictures pictures;
  final List<StreetShop> shops;
  final StreetCampaign? sale;
  final StreetCampaign? shipping;

  static const _white = Color(0xFFFFFFFF);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    _enter(canvas, size, shops.length);
    final art = pictures.sprites;
    canvas.drawImageRect(
      pictures.back,
      Rect.fromLTWH(0, 0, pictures.back.width.toDouble(), pictures.back.height.toDouble()),
      const Rect.fromLTWH(0, _top, streetFullWidth, streetUnits),
      _smooth,
    );
    for (var i = 0; i < shops.length; i++) {
      _shop(canvas, art, i);
    }
    _bunting(canvas);
    final s = sale;
    final d = shipping;
    if (s != null) _banners(canvas, s, 380, 250);
    if (d != null) _banners(canvas, d, s != null ? 930 : 380, 230);

    // the pavement
    for (var i = 0; i < shops.length - 1; i++) {
      _sprite(canvas, art, i.isEven ? 'tree' : (i == 3 ? 'lampTwist' : 'lamp'), streetShopX(i) - 23);
    }
    _sprite(canvas, art, 'plant', streetFullWidth - 16);
    _sprite(canvas, art, 'plant', 16);
    void put(String name, int shop, double dx) {
      if (shop < shops.length) _sprite(canvas, art, name, streetShopX(shop) + dx);
    }

    put('plant', 2, 150);
    put('plant', 6, 150);
    put('plant', 10, 150);
    put('rack', 0, 92);
    put('board', 3, 92);
    put('board', 9, 92);
    put('bench', 7, 100);
    put('bin', 10, 96);
    put('cat', 4, 104);
    canvas.restore();
  }

  void _shop(Canvas canvas, ui.Image art, int i) {
    final shop = shops[i];
    final top = _shopTops[i % _shopTops.length];
    final wy = top + 140;
    canvas.save();
    canvas.translate(streetShopX(i), 0);
    _text(canvas, shop.label, 90, top + 51, shop.label.length > 9 ? 17 : 22, _white, maxWidth: 114);
    // the window: rail, goods, then the glass and its frame
    _sprite(canvas, art, 'r_${shop.dept.art}', 0, wy);
    _sprite(canvas, art, 'g_${shop.dept.art}', 0);
    final glass = RRect.fromRectAndRadius(Rect.fromLTWH(14, wy, 100, 440 - wy), const Radius.circular(5));
    canvas.drawPath(_shine(24, 58, 30, 24, wy), Paint()..color = const Color(0x47FFFFFF));
    canvas.drawPath(_shine(66, 78, 50, 38, wy), Paint()..color = const Color(0x33FFFFFF));
    canvas.drawRRect(
      glass,
      Paint()
        ..color = kNavy
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4,
    );
    if (shop.dept.sale) {
      canvas.drawCircle(Offset(98, wy + 22), 11, Paint()..color = kOrange);
      _text(canvas, '%', 98, wy + 26, 12, _white);
    }
    final count = shop.count;
    if (count != null) {
      canvas.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(26, 451, 76, 18), const Radius.circular(9)), Paint()..color = kOrange);
      _text(canvas, '${_grouped(count)} منتج', 64, 464.5, 11, _white, maxWidth: 70);
    }
    final s = sale;
    if (s != null) _saleTag(canvas, s, s.percentFor(shop.dept.key), 160, top + 20);
    canvas.restore();
  }

  static String _grouped(int n) => '$n'.replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');

  static Path _shine(double a, double b, double c, double d, double wy) => Path()
    ..moveTo(a, wy + 6)
    ..lineTo(b, wy + 6)
    ..lineTo(c, wy + 90)
    ..lineTo(d, wy + 90)
    ..close();

  /// The discount star pinned on a shop's sign while a sale runs.
  void _saleTag(Canvas canvas, StreetCampaign s, int percent, double x, double y) {
    canvas.save();
    canvas.translate(x, y);
    canvas.rotate(-9 * math.pi / 180);
    final star = Path();
    for (var i = 0; i < 28; i++) {
      final a = math.pi * i / 14 - math.pi / 2;
      final r = i.isOdd ? 22.0 : 27.0;
      final p = Offset(math.cos(a) * r, math.sin(a) * r);
      i == 0 ? star.moveTo(p.dx, p.dy) : star.lineTo(p.dx, p.dy);
    }
    star.close();
    canvas.drawPath(star, Paint()..color = s.c2);
    canvas.drawPath(
      star,
      Paint()
        ..color = _white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
    const ink = Color(0xFF111111);
    _text(canvas, 'خصم', 0, percent > 0 ? -6 : 1, 8.5, ink);
    if (percent > 0) _text(canvas, '\u200E$percent%', 0, 11, 17, ink);
    canvas.restore();
  }

  /// The little flags over the street; they take the campaign's colours while a sale runs.
  void _bunting(Canvas canvas) {
    final s = sale;
    final colors = s != null ? [s.c2, s.c1, _white] : const [kOrange, kNavy, Color(0xFFFFC9A3)];
    final n = ((streetFullWidth + 20) / 540).ceil();
    final length = (streetFullWidth + 20) / n;
    final rope = Paint()
      ..color = const Color(0x7303244D)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6;
    for (var k = 0; k < n; k++) {
      final x0 = -10 + k * length;
      canvas.drawPath(
        Path()
          ..moveTo(x0, 92)
          ..quadraticBezierTo(x0 + length / 2, 92 + 68, x0 + length, 92),
        rope,
      );
      for (var i = 0; i < 17; i++) {
        final t = (i + .5) / 17;
        final x = x0 + length * t;
        final y = 92 + 68 * t * (1 - t);
        canvas.drawPath(
          Path()
            ..moveTo(x - 9, y)
            ..lineTo(x + 9, y)
            ..lineTo(x, y + 24)
            ..close(),
          Paint()..color = colors[i % 3],
        );
      }
    }
  }

  /// The campaign's banner, hung across the street every 1100 units.
  void _banners(Canvas canvas, StreetCampaign c, double first, double w) {
    const y = 44.0;
    for (var cx = first; cx < streetFullWidth - 140; cx += 1100) {
      final x = cx - w / 2;
      canvas.drawPath(
        Path()
          ..moveTo(x + 24, y + 2)
          ..lineTo(x + 6, 92)
          ..moveTo(x + w - 24, y + 2)
          ..lineTo(x + w - 6, 92),
        Paint()
          ..color = const Color(0x8003244D)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.4,
      );
      final board = RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, 42), const Radius.circular(10));
      canvas.drawRRect(board, Paint()..color = c.c1);
      canvas.drawRRect(
        board,
        Paint()
          ..color = c.c2
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5,
      );
      _text(canvas, c.title, cx, y + 19, 17, _white, maxWidth: w - 24);
      _text(canvas, c.sub, cx, y + 34, 11, c.c2, maxWidth: w - 24);
    }
  }

  @override
  bool shouldRepaint(StreetShopsPainter old) =>
      old.pictures != pictures || old.shops != shops || old.sale != sale || old.shipping != shipping;
}

/// The people on the pavement and the Twist tuk-tuks, scooters and vans on the road.
class StreetTrafficPainter extends CustomPainter {
  StreetTrafficPainter({required this.pictures, required this.clock, required this.shops, this.shipping}) : super(repaint: clock);

  final StreetPictures pictures;
  final ValueNotifier<double> clock;
  final int shops;
  final StreetCampaign? shipping;

  /// kind, drives to the right, seconds for the whole street, where it starts
  static const _cars = [
    ('tuk', false, 46.0, .1),
    ('scooter', false, 30.0, .55),
    ('tuk', true, 52.0, .35),
    ('scooter', true, 34.0, .8),
    ('tuk', false, 58.0, .7),
    ('van', false, 50.0, .3),
    ('van', true, 64.0, .62),
  ];
  static const _signX = {'tuk': 38.0, 'scooter': 28.0, 'van': 4.0};

  @override
  void paint(Canvas canvas, Size size) {
    final t = clock.value;
    canvas.save();
    _enter(canvas, size, shops);
    for (var i = 0; i < shops; i++) {
      if (i % 3 == 2) continue;
      _person(canvas, 'p${i % 6}', streetShopX(i) + (i.isOdd ? 122 : 150), .98 + (i * 3 % 5) * .03, t);
    }
    // a mother, her girl and the balloon
    final third = streetShopX(math.min(2, shops - 1));
    final walk = -28 + 56 * _swing(t, 13, 3);
    _sprite(canvas, pictures.sprites, 'mom', third + 128 + walk, -2.5 * _swing(t, .55));
    _sprite(canvas, pictures.sprites, 'girl', third + 80 + walk, -2.5 * _swing(t, .55, .3));
    _sprite(canvas, pictures.sprites, 'balloon', third + walk, -4 * _swing(t, 3));

    const from = -260.0;
    const to = streetFullWidth + 160;
    for (var i = 0; i < _cars.length; i++) {
      final (kind, right, seconds, start) = _cars[i];
      final p = (t / seconds + start) % 1.0;
      final x = right ? from + (to - from) * p : to - (to - from) * p;
      final y = -1.2 * _swing(t, .3, i * .07);
      final mirrored = kind == 'scooter' ? !right : right;
      _sprite(canvas, pictures.sprites, '$kind${mirrored ? 1 : 0}', x, y);
      final s = shipping;
      if (s != null) _shipSign(canvas, s, x + (mirrored ? -1 : 1) * _signX[kind]!, 652 + y);
    }
    canvas.restore();
  }

  void _person(Canvas canvas, String name, double x, double scale, double t) {
    canvas.save();
    canvas.translate(x - 28 + 56 * _swing(t, 9 + x % 6, x % 11), 550);
    canvas.scale(scale);
    canvas.translate(0, -550);
    _sprite(canvas, pictures.sprites, name, 0, -2.5 * _swing(t, .55, x % 7 * .08));
    canvas.restore();
  }

  /// «شحن مجاني» over every vehicle while a free-delivery campaign runs.
  void _shipSign(Canvas canvas, StreetCampaign s, double x, double y) {
    canvas.drawRect(Rect.fromLTWH(x - .8, y - 96, 1.6, 18), Paint()..color = kNavy);
    final sign = RRect.fromRectAndRadius(Rect.fromLTWH(x - 42, y - 114, 84, 20), const Radius.circular(10));
    canvas.drawRRect(sign, Paint()..color = s.c2);
    canvas.drawRRect(
      sign,
      Paint()
        ..color = const Color(0xFFFFFFFF)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6,
    );
    _text(canvas, 'شحن مجاني', x, y - 100, 10.5, s.c1);
  }

  @override
  bool shouldRepaint(StreetTrafficPainter old) =>
      old.pictures != pictures || old.shops != shops || old.shipping != shipping || old.clock != clock;
}
