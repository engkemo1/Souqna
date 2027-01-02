import 'package:flutter/material.dart';

import '../theme.dart';

enum HeroTone { peach, sky, navy }

/// The header of a page: its title beside one of Twist's 3D pictures. One widget for every page, so they look like one app.
/// The same colours and pictures as the website's `PageHero.jsx`.
class PageHero extends StatelessWidget {
  const PageHero({super.key, required this.title, required this.art, this.sub, this.tone = HeroTone.peach, this.child});

  final String title;
  final String? sub;

  /// A file of assets/brand, without its ending.
  final String art;
  final HeroTone tone;
  final Widget? child;

  static const _colors = {
    HeroTone.peach: [Color(0xFFFFF6EF), Color(0xFFFFE9DA), Color(0xFFFFD9BF)],
    HeroTone.sky: [Color(0xFFF4F8FE), Color(0xFFE3EDFB), Color(0xFFCFDFF6)],
    HeroTone.navy: [Color(0xFF284B88), Color(0xFF1A356B), Color(0xFF0E2350)],
  };

  @override
  Widget build(BuildContext context) {
    final navy = tone == HeroTone.navy;
    return Container(
      constraints: const BoxConstraints(minHeight: 140),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: LinearGradient(
          begin: navy ? Alignment.topCenter : AlignmentDirectional.centerStart,
          end: navy ? Alignment.bottomCenter : AlignmentDirectional.centerEnd,
          colors: _colors[tone]!,
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(18, 16, 4, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: TextStyle(color: navy ? Colors.white : kNavy, fontSize: 20, fontWeight: FontWeight.w900, height: 1.35)),
                  if (sub != null) ...[
                    const SizedBox(height: 5),
                    Text(sub!, style: TextStyle(color: navy ? const Color(0xFFDCE5F3) : const Color(0xFF4B5B74), fontSize: 13.5, height: 1.65)),
                  ],
                  if (child != null) ...[const SizedBox(height: 10), child!],
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsetsDirectional.only(end: 8),
            child: Image.asset('assets/brand/$art.webp', width: 122, height: 122, fit: BoxFit.contain),
          ),
        ],
      ),
    );
  }
}
