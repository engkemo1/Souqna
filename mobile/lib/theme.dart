import 'package:flutter/material.dart';

/// Twist brand tokens, copied from the website (styles/index.css): navy, orange and white.
const kNavy = Color(0xFF03244D);
const kOrange = Color(0xFFF8620A);
const kOrangeInk = Color(0xFFB03A00); // orange text on white
const kBg = Color(0xFFF6F8FB);
const kSurface = Color(0xFFF1F4F9);
const kLine = Color(0xFFE2E8F0);
const kMuted = Color(0xFF5B6577);
const kSale = Color(0xFFC62828);
const kOk = Color(0xFF157337);
const kPlaceholder = Color(0xFFECEFF4);

// Names the older screens already use.
const kInk = kNavy;
const kGold = kOrange;

const kFont = 'IBMPlexSansArabic';

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: kNavy,
    primary: kNavy,
    secondary: kOrange,
    surface: Colors.white,
  );
  return ThemeData(
    useMaterial3: true,
    fontFamily: kFont,
    colorScheme: scheme,
    scaffoldBackgroundColor: kBg,
    dividerColor: kLine,
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.white,
      foregroundColor: kNavy,
      elevation: 0,
      scrolledUnderElevation: 0.5,
      centerTitle: true,
      surfaceTintColor: Colors.transparent,
      titleTextStyle: TextStyle(fontFamily: kFont, fontSize: 18, fontWeight: FontWeight.w700, color: kNavy),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: kNavy,
        foregroundColor: Colors.white,
        disabledBackgroundColor: const Color(0xFFCBD3DF),
        minimumSize: const Size.fromHeight(50),
        textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w700, fontSize: 16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: kNavy,
        side: const BorderSide(color: kLine),
        minimumSize: const Size(0, 46),
        textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: kOrangeInk,
        textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w600),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      hintStyle: const TextStyle(color: kMuted),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: kLine),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: kLine),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: kOrange, width: 1.6),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: Colors.white,
      selectedColor: kNavy,
      side: const BorderSide(color: kLine),
      labelStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w600, color: kNavy),
      secondaryLabelStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w600, color: Colors.white),
      checkmarkColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      elevation: 8,
      height: 68,
      indicatorColor: const Color(0xFFEAF0F8),
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(color: s.contains(WidgetState.selected) ? kNavy : kMuted, size: 24),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => TextStyle(
          fontFamily: kFont,
          fontSize: 11.5,
          fontWeight: FontWeight.w600,
          color: s.contains(WidgetState.selected) ? kNavy : kMuted,
        ),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: kNavy,
      contentTextStyle: const TextStyle(fontFamily: kFont, color: Colors.white),
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: kOrange),
  );
}
