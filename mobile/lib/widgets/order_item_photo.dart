import 'package:flutter/material.dart';

import '../models/media.dart';
import '../theme.dart';
import '../util/color_name.dart';
import 'net_image.dart';

/// Phone number (Egyptian style, with or without 0 / 20) -> wa.me link.
String whatsappLink(String phone) {
  var d = phone.replaceAll(RegExp(r'[^0-9]'), '');
  if (d.startsWith('00')) d = d.substring(2);
  if (d.startsWith('0')) d = '2$d';
  return 'https://wa.me/$d';
}

final _hexRe = RegExp(r'^#?[0-9a-fA-F]{6}$');

/// Colour of an order line: a dot plus the name. [color] may be `#RRGGBB` or a plain name; [name] wins when present.
String? orderColorText(String? color, String? name) {
  if (name != null && name.trim().isNotEmpty) return name.trim();
  if (color == null || color.trim().isEmpty) return null;
  if (!_hexRe.hasMatch(color.trim())) return color.trim();
  final known = colorNameOf(color);
  return known.isEmpty ? null : known;
}

Color? orderColorValue(String? color) {
  if (color == null || !_hexRe.hasMatch(color.trim())) return null;
  final h = color.trim().replaceFirst('#', '');
  return Color(int.parse('FF$h', radix: 16));
}

/// Small coloured circle for a hex colour; nothing for a name-only colour.
class OrderColorDot extends StatelessWidget {
  const OrderColorDot(this.color, {super.key, this.size = 12});

  final String? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = orderColorValue(color);
    if (c == null) return const SizedBox.shrink();
    return Container(
      width: size,
      height: size,
      margin: const EdgeInsetsDirectional.only(end: 5),
      decoration: BoxDecoration(color: c, shape: BoxShape.circle, border: Border.all(color: kLine)),
    );
  }
}

/// "● أسود · XL" under a product name.
class OrderVariantLine extends StatelessWidget {
  const OrderVariantLine({super.key, this.color, this.colorName, this.size, this.extra = const []});

  final String? color;
  final String? colorName;
  final String? size;
  final List<String> extra;

  @override
  Widget build(BuildContext context) {
    final text = [
      if (orderColorText(color, colorName) != null) orderColorText(color, colorName)!,
      if (size != null && size!.trim().isNotEmpty) 'مقاس ${size!.trim()}',
      ...extra,
    ].join(' · ');
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        OrderColorDot(color),
        Flexible(child: Text(text, style: const TextStyle(color: kMuted, fontSize: 12))),
      ],
    );
  }
}

/// Product thumbnail of an order line. Tap to see it full screen (pinch to zoom).
class OrderItemPhoto extends StatelessWidget {
  const OrderItemPhoto({super.key, required this.image, this.size = 54});

  final MediaImage? image;
  final double size;

  @override
  Widget build(BuildContext context) {
    final img = image;
    final thumb = ClipRRect(
      borderRadius: BorderRadius.circular(10),
      child: SizedBox(width: size, height: size, child: NetImage(url: img?.url(preferred: 'thumb'))),
    );
    if (img == null) return thumb;
    return GestureDetector(
      onTap: () => showDialog<void>(
        context: context,
        barrierColor: Colors.black87,
        builder: (ctx) => Dialog.fullscreen(
          backgroundColor: Colors.black,
          child: Stack(
            children: [
              Positioned.fill(
                child: InteractiveViewer(
                  minScale: 1,
                  maxScale: 5,
                  child: Center(child: NetImage(url: img.url(preferred: 'lg'), preview: img.url(preferred: 'thumb'), fit: BoxFit.contain, fullSize: true)),
                ),
              ),
              PositionedDirectional(
                top: 12,
                end: 12,
                child: SafeArea(
                  child: IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: Colors.white24),
                    onPressed: () => Navigator.of(ctx).pop(),
                    icon: const Icon(Icons.close, color: Colors.white),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
      child: thumb,
    );
  }
}
