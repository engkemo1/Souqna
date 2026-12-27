/// What a shop tells us when it asks to join: shared by the sign-up form and the «waiting for approval» screen. Same lists as the website.
const joinKinds = ['ملابس حريمي', 'ملابس رجالي', 'ملابس أطفال', 'أحذية', 'شنط وإكسسوار', 'عبايات وحجاب', 'تجميل', 'غير كده'];
const joinCities = {'Banha': 'بنها', 'طوخ': 'طوخ', 'قليوب': 'قليوب', 'شبرا الخيمة': 'شبرا الخيمة', 'القاهرة': 'القاهرة', 'أخرى': 'مدينة تانية'};
String joinCityName(String v) => joinCities[v] ?? v;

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
