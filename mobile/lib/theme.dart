import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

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

/// Shared look: generous radii and one soft shadow, so every card in both apps feels like the same family.
const kRadius = 20.0;
const kRadiusSm = 14.0;
const kShadowSoft = [BoxShadow(color: Color(0x1403244D), blurRadius: 22, offset: Offset(0, 8))];
const kShadowLift = [BoxShadow(color: Color(0x2403244D), blurRadius: 30, offset: Offset(0, 14))];

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: kNavy,
    primary: kNavy,
    secondary: kOrange,
    surface: Colors.white,
    onSurface: const Color(0xFF0F1B33),
    onSurfaceVariant: kMuted,
    outline: kLine,
    outlineVariant: kLine,
    surfaceContainerHighest: kSurface,
    error: kSale,
  );
  return ThemeData(
    useMaterial3: true,
    fontFamily: kFont,
    colorScheme: scheme,
    scaffoldBackgroundColor: kBg,
    dividerColor: kLine,
    visualDensity: VisualDensity.standard,
    pageTransitionsTheme: const PageTransitionsTheme(builders: <TargetPlatform, PageTransitionsBuilder>{
      TargetPlatform.android: ZoomPageTransitionsBuilder(),
      TargetPlatform.iOS: FadeUpwardsPageTransitionsBuilder(),
    }),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      surfaceTintColor: Colors.transparent,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRadius), side: const BorderSide(color: kLine)),
    ),
    popupMenuTheme: PopupMenuThemeData(
      color: Colors.white,
      surfaceTintColor: Colors.transparent,
      elevation: 8,
      shadowColor: const Color(0x3303244D),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRadiusSm)),
      textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w600, color: kNavy),
    ),
    tabBarTheme: const TabBarThemeData(
      labelColor: kNavy,
      unselectedLabelColor: kMuted,
      indicatorColor: kOrange,
      dividerColor: kLine,
      labelStyle: TextStyle(fontFamily: kFont, fontWeight: FontWeight.w800, fontSize: 14),
      unselectedLabelStyle: TextStyle(fontFamily: kFont, fontWeight: FontWeight.w600, fontSize: 14),
    ),
    tooltipTheme: TooltipThemeData(
      decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(10)),
      textStyle: const TextStyle(fontFamily: kFont, color: Colors.white, fontSize: 12),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.white,
      foregroundColor: kNavy,
      elevation: 0,
      scrolledUnderElevation: 0,
      toolbarHeight: 62,
      centerTitle: false,
      titleSpacing: 16,
      surfaceTintColor: Colors.transparent,
      shape: Border(bottom: BorderSide(color: kLine)),
      iconTheme: IconThemeData(color: kNavy),
      actionsIconTheme: IconThemeData(color: kNavy),
      systemOverlayStyle: SystemUiOverlayStyle.dark,
      titleTextStyle: TextStyle(fontFamily: kFont, fontSize: 18.5, fontWeight: FontWeight.w800, color: kNavy),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: kNavy,
        foregroundColor: Colors.white,
        disabledBackgroundColor: const Color(0xFFCBD3DF),
        minimumSize: const Size.fromHeight(52),
        elevation: 0,
        textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w800, fontSize: 16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: kNavy,
        side: const BorderSide(color: kLine),
        minimumSize: const Size(0, 48),
        textStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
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
      hintStyle: const TextStyle(fontFamily: kFont, fontSize: 14.5, fontWeight: FontWeight.w500, color: kMuted),
      labelStyle: const TextStyle(fontFamily: kFont, fontSize: 14, color: kMuted),
      floatingLabelStyle: const TextStyle(fontFamily: kFont, color: kNavy, fontWeight: FontWeight.w600),
      errorStyle: const TextStyle(fontFamily: kFont, fontSize: 12, color: kSale),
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
    textSelectionTheme: const TextSelectionThemeData(cursorColor: kOrange, selectionHandleColor: kOrange),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : const Color(0xFF8A94A6)),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? kOrange : kSurface),
      trackOutlineColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.transparent : kLine),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      titleTextStyle: const TextStyle(fontFamily: kFont, fontSize: 18, fontWeight: FontWeight.w800, color: kNavy),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: kOrange),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? kOrange : Colors.transparent),
      side: const BorderSide(color: kMuted, width: 1.5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
    ),
    radioTheme: RadioThemeData(fillColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? kOrange : kMuted)),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: kOrange,
      foregroundColor: Colors.white,
      elevation: 3,
      extendedTextStyle: const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w800, fontSize: 15),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        textStyle: WidgetStateProperty.all(const TextStyle(fontFamily: kFont, fontWeight: FontWeight.w700, fontSize: 13)),
        backgroundColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? kNavy : Colors.white),
        foregroundColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? Colors.white : kNavy),
        side: WidgetStateProperty.all(const BorderSide(color: kLine)),
      ),
    ),
    listTileTheme: const ListTileThemeData(iconColor: kNavy, textColor: kNavy),
    dividerTheme: const DividerThemeData(color: kLine, thickness: 1),
  );
}
