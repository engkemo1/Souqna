/// Egyptian mobiles as people really type them: Arabic digits, spaces, +20 in front, or no leading zero → 01XXXXXXXXX.
/// Same rules as the website and the server.
String cleanPhone(String value) {
  final latin = value.replaceAllMapped(RegExp('[٠-٩۰-۹]'), (m) {
    final c = m[0]!.codeUnitAt(0);
    return String.fromCharCode(0x30 + (c >= 0x06F0 ? c - 0x06F0 : c - 0x0660));
  });
  final d = latin.replaceAll(RegExp(r'\D'), '').replaceFirst(RegExp('^00'), '');
  if (d.length == 12 && d.startsWith('20')) return '0${d.substring(2)}';
  if (d.length == 13 && d.startsWith('200')) return d.substring(2);
  if (d.length == 10 && RegExp('^1[0125]').hasMatch(d)) return '0$d';
  return d;
}

bool isEgMobile(String value) => RegExp(r'^01[0125]\d{8}$').hasMatch(cleanPhone(value));

/// The name a shop signs in with: the shop's name before @twist.com, a full email, or its mobile.
/// Returns the email to send, or null with a [problem] to show.
({String? email, String? problem}) readLoginName(String value) {
  final raw = value.replaceAll(RegExp('[\u200e\u200f\u202a-\u202e]'), '').trim(); // copied from WhatsApp: invisible direction marks
  if (raw.isEmpty || raw == '@twist.com') return (email: null, problem: 'اكتب إيميل المحل أو رقم موبايله');
  final bare = raw.replaceFirst(RegExp(r'@twist\.com$', caseSensitive: false), '');
  if (RegExp(r'^[+\d٠-٩۰-۹\s()-]{8,}$').hasMatch(bare)) {
    return isEgMobile(bare) ? (email: '${cleanPhone(bare)}@twist.com', problem: null) : (email: null, problem: 'رقم الموبايل ناقص أو مش صحيح (11 رقم)');
  }
  final name = bare.contains('@') ? bare : raw;
  final email = (name.contains('@') ? name : '$name@twist.com').toLowerCase();
  if (!RegExp(r'^[\x21-\x3f\x41-\x7e]+@[\x21-\x3f\x41-\x7e]+\.[\x21-\x3f\x41-\x7e]+$').hasMatch(email)) {
    return (email: null, problem: 'الإيميل بيتكتب إنجليزي ومن غير مسافات');
  }
  return (email: email, problem: null);
}
