import 'package:flutter/material.dart';

/// Brand colours taken from the web app (dark ink + gold accent).
const kInk = Color(0xFF1B1B1B);
const kGold = Color(0xFFC9A24D);
const kBg = Color(0xFFF7F5F2);
const kMuted = Color(0xFF6B6B6B);
const kPlaceholder = Color(0xFFEDEAE4);
const kSale = Color(0xFFB3261E);
const kOk = Color(0xFF2E7D32);

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: kInk, surface: Colors.white);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: kBg,
    appBarTheme: const AppBarTheme(
      backgroundColor: kBg,
      foregroundColor: kInk,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: true,
      surfaceTintColor: Colors.transparent,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: kInk,
        foregroundColor: Colors.white,
        disabledBackgroundColor: const Color(0xFFCFCFCF),
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide.none,
      ),
    ),
  );
}
