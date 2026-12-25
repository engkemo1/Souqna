/// Egyptian pound with thousands separators, e.g. `1,250 ج.م` or `99.50 ج.م`.
String formatEgp(num value) {
  final isWhole = value % 1 == 0;
  final text = isWhole ? value.toInt().toString() : value.toStringAsFixed(2);
  final parts = text.split('.');
  final grouped = parts[0].replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => ',',
  );
  final decimals = parts.length > 1 ? '.${parts[1]}' : '';
  return '$grouped$decimals ج.م';
}

/// Short local date-time for lists, e.g. `20/12 13:45`. Empty when unknown.
/// The server writes UTC without saying so (`YYYY-MM-DD HH:MM:SS`): a time with no zone is read as UTC, or it would show 2-3 hours early.
String formatDateTime(String? iso) {
  var date = iso == null ? null : DateTime.tryParse(iso);
  if (date != null && !date.isUtc && iso!.length > 10) date = DateTime.tryParse('${iso.replaceFirst(' ', 'T')}Z') ?? date;
  if (date == null) return '';
  final local = date.toLocal();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(local.day)}/${two(local.month)} ${two(local.hour)}:${two(local.minute)}';
}

/// Signed percentage for KPI deltas, e.g. `+12%` or `-3%`.
String formatDelta(num delta) {
  final rounded = delta.round();
  return rounded > 0 ? '+$rounded%' : '$rounded%';
}
