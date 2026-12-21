import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme.dart';
import 'brand.dart';

/// Shared sign-in layout for the owner and admin apps, matching the website's sign-in:
/// white page, the Twist logo, a big title, the form, and a small navy preview card.
class AuthShell extends StatelessWidget {
  const AuthShell({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.child,
    this.footer,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final Widget child;
  final String? footer;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 18, 24, 28),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Align(alignment: AlignmentDirectional.centerStart, child: BrandLogo(height: 44)),
                  const SizedBox(height: 34),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: Image.asset('assets/brand/st-login.webp', height: 120, fit: BoxFit.contain),
                  ),
                  const SizedBox(height: 16),
                  Text(title, style: const TextStyle(color: kNavy, fontSize: 28, fontWeight: FontWeight.w900, height: 1.25)),
                  const SizedBox(height: 8),
                  Text(subtitle, style: const TextStyle(color: kMuted, fontSize: 14.5, height: 1.6)),
                  const SizedBox(height: 26),
                  child,
                  if (footer != null) ...[
                    const SizedBox(height: 22),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(LucideIcons.shieldCheck, size: 15, color: kMuted),
                        const SizedBox(width: 6),
                        Flexible(child: Text(footer!, style: const TextStyle(color: kMuted, fontSize: 12))),
                      ],
                    ),
                  ],
                  const SizedBox(height: 26),
                  const _PreviewCard(),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The little navy dashboard teaser the website shows beside its sign-in form.
class _PreviewCard extends StatelessWidget {
  const _PreviewCard();

  @override
  Widget build(BuildContext context) {
    Widget kpi(String v, String l) => Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 10),
            decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(14)),
            child: Column(children: [
              Text(v, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
              Text(l, style: const TextStyle(color: Color(0xFFC2CAD6), fontSize: 11.5)),
            ]),
          ),
        );
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: const LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xFF0A3A75), kNavy]),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('تابع محلك من موبايلك', style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          const Text('طلبات ومنتجات ومبيعات لحظة بلحظة', style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 12.5)),
          const SizedBox(height: 12),
          Row(children: [kpi('48', 'طلب'), const SizedBox(width: 8), kpi('328', 'منتج'), const SizedBox(width: 8), kpi('1,240', 'عميل')]),
        ],
      ),
    );
  }
}

/// Orange-ink error banner used by the sign-in forms.
class AuthError extends StatelessWidget {
  const AuthError(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 14),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: const Color(0xFFFDECEC),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: const Color(0xFFF5C2C2)),
        ),
        child: Row(
          children: [
            const Icon(LucideIcons.circleAlert, size: 17, color: kSale),
            const SizedBox(width: 8),
            Expanded(child: Text(text, style: const TextStyle(color: kSale, fontSize: 13, fontWeight: FontWeight.w600))),
          ],
        ),
      );
}
