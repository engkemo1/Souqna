final _age = RegExp(r'^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s*([YM])$', caseSensitive: false);
final _letters = RegExp(r'^(?=.*[sml])[\dxsml\s/–-]+$', caseSensitive: false);
final _free = RegExp(r'^(free|one) ?size$', caseSensitive: false);

/// «محلين», «5 محلات», «12 محل».
String shopsText(int n) => n == 2 ? 'محلين' : '$n ${n > 10 ? 'محل' : 'محلات'}';

/// Children's sizes are stored in a compact spelling (`3Y`, `2-5Y`, `6-12M`); shoppers see words: «3 سنين», «2–5 سنين», «6–12 شهور».
/// «Free size» reads «فري سايز»; every other size (S, M, 42…) is returned as it is. Same rule as the website's `ageLabel`.
String sizeLabel(String size) {
  if (_free.hasMatch(size.trim())) return 'فري سايز';
  final m = _age.firstMatch(size.trim());
  if (m == null) return _letters.hasMatch(size.trim()) ? size.trim().toUpperCase() : size; // «M-l», «Xl-xxl» as shops type them
  final from = int.parse(m[1]!);
  final to = m[2] == null ? null : int.parse(m[2]!);
  final years = m[3]!.toUpperCase() == 'Y';
  if (to == null && from == 1) return years ? 'سنة' : 'شهر';
  if (to == null && from == 2) return years ? 'سنتين' : 'شهرين';
  final few = (to ?? from) <= 10;
  return '${to == null ? '$from' : '$from–$to'} ${years ? (few ? 'سنين' : 'سنة') : (few ? 'شهور' : 'شهر')}';
}
