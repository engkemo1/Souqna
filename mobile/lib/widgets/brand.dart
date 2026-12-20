import 'package:flutter/material.dart';

/// The Twist Store logo (same artwork as the website header).
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, this.height = 40});

  final double height;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/brand/twist-logo.webp',
      height: height,
      fit: BoxFit.contain,
      semanticLabel: 'Twist Store',
    );
  }
}

/// The square "T" mark.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 36});

  final double size;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(size * 0.26),
      child: Image.asset('assets/brand/twist-mark.png', width: size, height: size),
    );
  }
}
