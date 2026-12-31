import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../theme.dart';

enum CropPart { move, topLeft, topRight, bottomLeft, bottomRight }

/// The frame never gets smaller than this share of the photo.
const kCropMin = 0.12;
const kCropStart = Rect.fromLTRB(0.1, 0.1, 0.9, 0.9);

/// The new frame (fractions of the photo) after dragging [part] by [dx], [dy].
Rect moveCrop(Rect box, CropPart part, double dx, double dy) {
  if (part == CropPart.move) {
    final x = dx.clamp(-box.left, 1 - box.right).toDouble();
    final y = dy.clamp(-box.top, 1 - box.bottom).toDouble();
    return box.translate(x, y);
  }
  final left = part == CropPart.topLeft || part == CropPart.bottomLeft;
  final top = part == CropPart.topLeft || part == CropPart.topRight;
  return Rect.fromLTRB(
    left ? (box.left + dx).clamp(0.0, box.right - kCropMin).toDouble() : box.left,
    top ? (box.top + dy).clamp(0.0, box.bottom - kCropMin).toDouble() : box.top,
    left ? box.right : (box.right + dx).clamp(box.left + kCropMin, 1.0).toDouble(),
    top ? box.bottom : (box.bottom + dy).clamp(box.top + kCropMin, 1.0).toDouble(),
  );
}

/// How the server reads the frame.
String cropParam(Rect box) => [box.left, box.top, box.right, box.bottom].map((v) => v.clamp(0.0, 1.0).toStringAsFixed(4)).join(',');

/// «حدّد القطعة»: a frame around the one piece the shopper wants. Pops with the frame (a [Rect] of fractions), or null when closed.
class PhotoCropScreen extends StatefulWidget {
  const PhotoCropScreen({super.key, required this.photo, this.initial});

  final Uint8List photo;
  final Rect? initial;

  @override
  State<PhotoCropScreen> createState() => _PhotoCropScreenState();
}

class _PhotoCropScreenState extends State<PhotoCropScreen> {
  static const _pad = 24.0; // room for the corner handles outside the photo
  late Rect _box = widget.initial ?? kCropStart;
  double? _ratio;

  @override
  void initState() {
    super.initState();
    _measure();
  }

  Future<void> _measure() async {
    try {
      final ui.Image img = await decodeImageFromList(widget.photo);
      final r = img.width / img.height;
      img.dispose();
      if (mounted) setState(() => _ratio = r);
    } catch (_) {
      if (mounted) Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF031226),
      appBar: AppBar(
        backgroundColor: const Color(0xFF031226),
        foregroundColor: Colors.white,
        title: const Text('حدّد القطعة اللي عايزها', style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700)),
      ),
      body: SafeArea(
        child: Column(
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 4, 20, 8),
              child: Text(
                'حرّك الإطار، واسحب من الأركان لحد ما يبقى حوالين القطعة بس.',
                textAlign: TextAlign.center,
                style: TextStyle(color: Color(0xFFC9D5E6), fontSize: 13.5, height: 1.5),
              ),
            ),
            Expanded(
              child: _ratio == null
                  ? const Center(child: CircularProgressIndicator(color: kOrange))
                  : LayoutBuilder(builder: (context, room) => Center(child: _editor(room))),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: kOrange, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(54)),
                onPressed: _ratio == null ? null : () => Navigator.of(context).pop(_box),
                icon: const Icon(Icons.search_rounded, size: 20),
                label: const Text('دوّر على اللي جوه الإطار'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _editor(BoxConstraints room) {
    final maxW = room.maxWidth - _pad * 2;
    final maxH = room.maxHeight - _pad * 2;
    var w = maxW;
    var h = w / _ratio!;
    if (h > maxH) {
      h = maxH;
      w = h * _ratio!;
    }
    final frame = Rect.fromLTRB(_box.left * w, _box.top * h, _box.right * w, _box.bottom * h).shift(const Offset(_pad, _pad));
    void drag(CropPart part, DragUpdateDetails d) => setState(() => _box = moveCrop(_box, part, d.delta.dx / w, d.delta.dy / h));

    Widget corner(CropPart part, Offset at) {
      return Positioned(
        left: at.dx - _pad,
        top: at.dy - _pad,
        width: _pad * 2,
        height: _pad * 2,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onPanUpdate: (d) => drag(part, d),
          child: Center(
            child: Container(
              width: 24,
              height: 24,
              decoration: BoxDecoration(color: kOrange, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2.5)),
            ),
          ),
        ),
      );
    }

    return SizedBox(
      width: w + _pad * 2,
      height: h + _pad * 2,
      child: Stack(
        children: [
          Positioned(left: _pad, top: _pad, width: w, height: h, child: Image.memory(widget.photo, fit: BoxFit.fill, gaplessPlayback: true)),
          Positioned.fill(child: IgnorePointer(child: CustomPaint(painter: _Shade(frame, Rect.fromLTWH(_pad, _pad, w, h))))),
          Positioned.fromRect(
            rect: frame,
            child: Semantics(
              label: 'إطار القطعة',
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onPanUpdate: (d) => drag(CropPart.move, d),
                child: DecoratedBox(decoration: BoxDecoration(border: Border.all(color: Colors.white, width: 2), borderRadius: BorderRadius.circular(8))),
              ),
            ),
          ),
          corner(CropPart.topLeft, frame.topLeft),
          corner(CropPart.topRight, frame.topRight),
          corner(CropPart.bottomLeft, frame.bottomLeft),
          corner(CropPart.bottomRight, frame.bottomRight),
        ],
      ),
    );
  }
}

/// Darkens the photo outside the frame.
class _Shade extends CustomPainter {
  const _Shade(this.frame, this.photo);

  final Rect frame;
  final Rect photo;

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..fillType = PathFillType.evenOdd
      ..addRect(photo)
      ..addRRect(RRect.fromRectAndRadius(frame, const Radius.circular(8)));
    canvas.drawPath(path, Paint()..color = const Color(0x99031228));
  }

  @override
  bool shouldRepaint(_Shade old) => old.frame != frame || old.photo != photo;
}
