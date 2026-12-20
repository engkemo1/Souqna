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
                child: Center(child: Icon(departmentIcon(department.slug), color: kNavy, size: size * 0.45)),
              ),
      ),
    );
  }
}
