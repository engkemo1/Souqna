/// Mirrors the server's `bi()` helper: `{ ar: string, en: string }`.
class Bilingual {
  const Bilingual({this.ar = '', this.en = ''});

  final String ar;
  final String en;

  factory Bilingual.fromJson(Object? json) {
    if (json is Map<String, dynamic>) {
      return Bilingual(
        ar: (json['ar'] ?? '').toString(),
        en: (json['en'] ?? '').toString(),
      );
    }
    return const Bilingual();
  }

  /// Arabic first (the app is Arabic-first), English as fallback.
  String pick({bool arabic = true}) {
    if (arabic) return ar.isNotEmpty ? ar : en;
    return en.isNotEmpty ? en : ar;
  }
}
