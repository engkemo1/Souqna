import 'package:flutter/material.dart';

import '../models/market.dart';
import '../theme.dart';
import 'net_image.dart';

/// A round picture for a department: its cover photo, else its own picture, else a soft circle with an icon.
class DeptFace extends StatelessWidget {
  const DeptFace({super.key, required this.department, this.cover, this.size = 64, this.selected = false});

  final Department department;
  final String? cover;
  final double size;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final url = cover ?? department.image?.url(preferred: 'thumb');
    return AnimatedContainer(
      duration: const Duration(milliseconds: 180),
      width: size,
      height: size,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: selected ? kOrange : Colors.transparent, width: 2.5),
      ),
      child: ClipOval(
        child: url != null
            ? NetImage(url: url)
            : DecoratedBox(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(colors: [Color(0xFFEAF0F8), Color(0xFFFFF3EB)]),
                ),
                child: Center(child: Image.asset(dept3dAsset(department.slug), width: size * 0.6, height: size * 0.6, fit: BoxFit.contain)),
              ),
      ),
    );
  }
}

/// A 3D picture (Fluent Emoji, MIT) for a department that has no photo yet.
String dept3dAsset(String slug) {
  final s = slug.toLowerCase();
  if (s.contains('hijab') || s.contains('abaya')) return 'assets/brand/i3d-hijab.png';
  if (s.contains('shoe') || s.contains('slipper') || s.contains('sport')) return 'assets/brand/i3d-running-shoe.png';
  if (s.contains('bag')) return 'assets/brand/i3d-handbag.png';
  if (s.contains('beauty') || s.contains('cosmetic') || s.contains('perfume')) return 'assets/brand/i3d-lipstick.png';
  if (s.contains('access') || s.contains('watch') || s.contains('jewel')) return 'assets/brand/i3d-watch.png';
  if (s.contains('toy')) return 'assets/brand/i3d-teddy-bear.png';
  if (s.startsWith('kids') || s.contains('baby')) return 'assets/brand/i3d-baby-bottle.png';
  if (s.startsWith('men')) return 'assets/brand/i3d-necktie.png';
  if (s.startsWith('women')) return 'assets/brand/i3d-dress.png';
  return 'assets/brand/i3d-shopping-bags.png';
}
