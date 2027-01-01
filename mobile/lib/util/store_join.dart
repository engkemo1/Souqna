/// What a shop tells us when it asks to join: shared by the sign-up form and the «waiting for approval» screen. Same lists as the website (web/src/lib/storeJoin.js).
const joinKinds = ['ملابس حريمي', 'ملابس رجالي', 'ملابس أطفال', 'أحذية', 'شنط وإكسسوار', 'عبايات وحجاب', 'تجميل', 'غير كده'];
const joinCities = {'Banha': 'بنها', 'طوخ': 'طوخ', 'قها': 'قها', 'كفر شكر': 'كفر شكر', 'شبين القناطر': 'شبين القناطر', 'القناطر الخيرية': 'القناطر الخيرية', 'قليوب': 'قليوب', 'الخانكة': 'الخانكة', 'شبرا الخيمة': 'شبرا الخيمة', 'القاهرة': 'القاهرة', 'الجيزة': 'الجيزة', 'الإسكندرية': 'الإسكندرية', 'المنوفية': 'المنوفية', 'الغربية': 'الغربية', 'الشرقية': 'الشرقية', 'الدقهلية': 'الدقهلية', 'البحيرة': 'البحيرة', 'كفر الشيخ': 'كفر الشيخ', 'دمياط': 'دمياط', 'بورسعيد': 'بورسعيد', 'الإسماعيلية': 'الإسماعيلية', 'السويس': 'السويس', 'الفيوم': 'الفيوم', 'بني سويف': 'بني سويف', 'المنيا': 'المنيا', 'أسيوط': 'أسيوط', 'سوهاج': 'سوهاج', 'قنا': 'قنا', 'الأقصر': 'الأقصر', 'أسوان': 'أسوان', 'البحر الأحمر': 'البحر الأحمر', 'مطروح': 'مطروح', 'شمال سيناء': 'شمال سيناء', 'جنوب سيناء': 'جنوب سيناء', 'الوادي الجديد': 'الوادي الجديد', 'أخرى': 'مدينة تانية'};
String joinCityName(String v) => joinCities[v] ?? v;
const joinPieces = {'few': 'أقل من 20', 'some': 'من 20 لـ 100', 'many': 'أكتر من 100'};
const joinSellsFrom = {'street': 'محل', 'home': 'من البيت', 'online': 'صفحة أونلاين'};
const joinDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/// One shop may sell several kinds: they travel as one line, «أحذية، شنط وإكسسوار».
List<String> splitJoinKinds(String v) => v.split('،').map((x) => x.trim()).where((x) => x.isNotEmpty).toList();

/// '14:30' → '2:30 م'.
String joinTime(String v) {
  final parts = v.split(':');
  final h = int.tryParse(parts.first);
  if (h == null || parts.length < 2) return '';
  final m = parts[1] == '00' ? '' : ':${parts[1]}';
  return '${h % 12 == 0 ? 12 : h % 12}$m ${h < 12 ? 'ص' : 'م'}';
}

/// «من 11 ص لـ 10 م، إجازة الجمعة», or nothing.
String joinHours(Object? hours) {
  if (hours is! Map || '${hours['open'] ?? ''}'.isEmpty) return '';
  final off = hours['off'] ?? hours['dayOff'];
  return 'من ${joinTime('${hours['open']}')} لـ ${joinTime('${hours['close']}')}${off is num && off >= 0 && off < 7 ? '، إجازة ${joinDays[off.toInt()]}' : ''}';
}

/// What the server says is still missing from the request, in words.
List<String> joinMissing(Object? missing) => missing is List ? missing.whereType<Map>().map((m) => '${m['label'] ?? ''}').where((x) => x.isNotEmpty).toList() : const [];

/// «من 3 ساعات»: how long ago something was sent.
String agoText(Object? iso) {
  final raw = '${iso ?? ''}'.replaceFirst(' ', 'T');
  final at = DateTime.tryParse(raw.endsWith('Z') ? raw : '${raw}Z');
  if (at == null) return '';
  final m = DateTime.now().difference(at.toLocal()).inMinutes;
  if (m < 1) return 'دلوقتي';
  if (m < 60) return 'من $m دقيقة';
  if (m < 1440) return 'من ${m ~/ 60} ساعة';
  return 'من ${m ~/ 1440} يوم';
}
