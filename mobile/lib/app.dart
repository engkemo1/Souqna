import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'theme.dart';

/// The shared app shell (Arabic RTL, theme). Each app (shopper, owner) passes its own [home].
class SouqnaApp extends StatelessWidget {
  const SouqnaApp({super.key, required this.title, required this.home});

  final String title;
  final Widget home;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: title,
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      scrollBehavior: const _SmoothScroll(),
      locale: const Locale('ar'),
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      builder: (context, child) {
        final mq = MediaQuery.of(context);
        // Keep very large system fonts from breaking layouts, and keep the phone layout centred on tablets / foldables / web.
        return MediaQuery(
          data: mq.copyWith(textScaler: mq.textScaler.clamp(minScaleFactor: 0.9, maxScaleFactor: 1.15)),
          child: ColoredBox(
            color: kBg,
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 640),
                child: child ?? const SizedBox.shrink(),
              ),
            ),
          ),
        );
      },
      home: home,
    );
  }
}

/// Soft, bouncy scrolling on every list (no Android glow), so the whole app feels smooth.
class _SmoothScroll extends MaterialScrollBehavior {
  const _SmoothScroll();

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) => const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics());

  @override
  Widget buildOverscrollIndicator(BuildContext context, Widget child, ScrollableDetails details) => child;
}
