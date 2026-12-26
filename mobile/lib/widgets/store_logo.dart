import 'package:flutter/material.dart';

import '../models/store.dart';
import '../theme.dart';
import 'net_image.dart';

/// `#RRGGBB` to a colour; the Twist navy when it is missing or malformed.
Color storeColor(Store? store) {
  final hex = (store?.logoColor ?? '').replaceFirst('#', '');
  final v = hex.length == 6 ? int.tryParse(hex, radix: 16) : null;
  return v == null ? kNavy : Color(0xFF000000 | v);
}

/// The deep colour behind a shop's front: its own hue at one fixed depth, so white text on it is always readable.
/// The same rule as the website (web/src/lib/shopColor.js): black, white and grey are skipped, a shop without a colour gets charcoal.
Color shopDark(Store store) {
  for (final hex in store.brandColors) {
    final v = hex.length == 7 ? int.tryParse(hex.substring(1), radix: 16) : null;
    if (v == null) continue;
    final rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255]..sort();
    if (rgb.last - rgb.first < 31) continue; // no real colour in it
    final c = HSLColor.fromColor(Color(0xFF000000 | v));
    final muddy = c.hue > 40 && c.hue < 170;
    return HSLColor.fromAHSL(1, c.hue, c.saturation.clamp(0.0, muddy ? .38 : .56), muddy ? .14 : .17).toColor();
  }
  return const Color(0xFF1E2024);
}

/// A shop's logo shown whole: it is fitted inside a white frame and never cut, whatever its shape.
/// A shop without a picture gets its initials on its own colour.
class StoreLogo extends StatelessWidget {
  const StoreLogo({super.key, required this.store, this.size = 56, this.circle = false, this.border = true});

  final Store? store;
  final double size;
  final bool circle;
  final bool border;

  @override
  Widget build(BuildContext context) {
    final logo = store?.logo;
    final radius = BorderRadius.circular(circle ? size / 2 : size * .26);
    final color = storeColor(store);
    final name = store?.name.pick().replaceAll(RegExp(r'\s+'), '') ?? '';
    final initials = (store?.logoInitials ?? '').isNotEmpty ? store!.logoInitials : name.characters.take(2).toString();
    return Container(
      width: size,
      height: size,
      clipBehavior: Clip.antiAlias,
      alignment: Alignment.center,
      // a round frame needs more room, so the corners of a square logo stay inside it
      padding: EdgeInsets.all(logo == null ? 0 : size * (circle ? .13 : .06)),
      decoration: BoxDecoration(color: logo == null ? color : Colors.white, borderRadius: radius, border: border ? Border.all(color: kLine) : null),
      child: logo != null
          ? NetImage.media(logo, fit: BoxFit.contain)
          : initials.isEmpty
              ? Icon(Icons.storefront_rounded, size: size * .45, color: Colors.white)
              : Text(initials, maxLines: 1, textScaler: TextScaler.noScaling, style: TextStyle(color: color.computeLuminance() > .6 ? kNavy : Colors.white, fontWeight: FontWeight.w900, fontSize: size * .34)),
    );
  }
}
