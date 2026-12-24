/// Every governorate of Egypt with its cities, centres and well-known districts.
/// GENERATED from web/src/lib/egyptAreas.js so the app and the website always agree. Change the website's file first, then copy the change here.
library;

/// The 27 governorates: the server's code (what the courier price list uses) and the Arabic name.
const kGovernorates = <(String, String)>[
  ('Qalyubia', 'القليوبية'),
  ('Cairo', 'القاهرة'),
  ('Giza', 'الجيزة'),
  ('Alexandria', 'الإسكندرية'),
  ('Gharbia', 'الغربية'),
  ('Monufia', 'المنوفية'),
  ('Sharqia', 'الشرقية'),
  ('Dakahlia', 'الدقهلية'),
  ('Beheira', 'البحيرة'),
  ('KafrElSheikh', 'كفر الشيخ'),
  ('Damietta', 'دمياط'),
  ('PortSaid', 'بورسعيد'),
  ('Ismailia', 'الإسماعيلية'),
  ('Suez', 'السويس'),
  ('NorthSinai', 'شمال سيناء'),
  ('SouthSinai', 'جنوب سيناء'),
  ('Fayoum', 'الفيوم'),
  ('BeniSuef', 'بني سويف'),
  ('Minya', 'المنيا'),
  ('Assiut', 'أسيوط'),
  ('Sohag', 'سوهاج'),
  ('Qena', 'قنا'),
  ('Luxor', 'الأقصر'),
  ('Aswan', 'أسوان'),
  ('RedSea', 'البحر الأحمر'),
  ('NewValley', 'الوادي الجديد'),
  ('Matrouh', 'مطروح'),
];

/// Governorate code → its places.
const kEgyptAreas = <String, List<String>>{
  'Cairo': ['القاهرة', 'مدينة نصر', 'مصر الجديدة', 'هليوبوليس', 'النزهة', 'المطرية', 'عين شمس', 'الزيتون', 'حدائق القبة', 'الزمالك', 'وسط البلد', 'عابدين', 'الأزبكية', 'الموسكي', 'باب الشعرية', 'الجمالية', 'الدرب الأحمر', 'الخليفة', 'السيدة زينب', 'مصر القديمة', 'المعادي', 'دار السلام', 'البساتين', 'طره', 'حلوان', '15 مايو', 'التبين', 'المقطم', 'الأميرية', 'الساحل', 'شبرا', 'روض الفرج', 'الشرابية', 'الوايلي', 'الظاهر', 'السكاكيني', 'الفجالة', 'غمرة', 'العباسية', 'المرج', 'السلام', 'النهضة', 'المرج الجديدة', 'الشروق', 'بدر', 'القاهرة الجديدة', 'التجمع الخامس', 'التجمع الأول', 'التجمع الثالث', 'الرحاب', 'مدينتي', 'العاصمة الإدارية', 'العاصمة الإدارية الجديدة', 'الحي السادس', 'الحي الثامن', 'الحي العاشر', 'الزاوية الحمراء', 'شبرا مصر', 'الألف مسكن', 'مساكن شيراتون', 'ألماظة', 'كوبري القبة', 'الأباجية', 'المنيل', 'جاردن سيتي', 'منشية ناصر', 'الدويقة', 'الأسمرات', 'المعصرة', 'حلوان الجديدة', 'عزبة النخل'],
  'Giza': ['الجيزة', 'الدقي', 'المهندسين', 'العجوزة', 'إمبابة', 'بولاق الدكرور', 'الهرم', 'فيصل', 'العمرانية', 'الطالبية', 'الوراق', 'أوسيم', 'كرداسة', 'منشأة القناطر', 'البدرشين', 'الصف', 'أطفيح', 'العياط', 'الحوامدية', 'أبو النمرس', 'الواحات البحرية', 'الشيخ زايد', 'السادس من أكتوبر', '6 أكتوبر', 'أكتوبر', 'حدائق أكتوبر', 'الحصري', 'الحي المتميز', 'دريم لاند', 'سوميد', 'غرب سوميد', 'الواحات', 'القرية الذكية', 'حدائق الأهرام', 'ناهيا', 'كفر طهرمس', 'المنيب', 'ساقية مكي', 'الجيزة الجديدة', 'ميت عقبة', 'الكيت كات', 'وراق العرب', 'الشيخ زايد الحي', 'بيفرلي هيلز', 'الشيخ زايد بيفرلي', 'أرض اللواء', 'الطوابق', 'المريوطية', 'الرماية', 'نزلة السمان', 'أبو رواش', 'منشأة البكاري', 'برطس', 'كفر غطاطي', 'سقارة', 'ميت رهينة', 'الشيخ زايد الجديدة', 'الصحفيين', 'المحور', 'الجيزة الحي'],
  'Alexandria': ['الإسكندرية', 'المنتزه', 'شرق', 'وسط', 'غرب', 'الجمرك', 'العجمي', 'العامرية', 'برج العرب', 'برج العرب الجديدة', 'سيدي بشر', 'سموحة', 'ميامي', 'العصافرة', 'المندرة', 'أبو قير', 'المعمورة', 'محطة الرمل', 'كليوباترا', 'سيدي جابر', 'الشاطبي', 'كامب شيزار', 'الأزاريطة', 'اللبان', 'كرموز', 'محرم بك', 'الورديان', 'القباري', 'المكس', 'الدخيلة', 'الهانوفيل', 'البيطاش', 'أبيس', 'فيكتوريا', 'لوران', 'جليم', 'سان ستيفانو', 'سبورتنج', 'الإبراهيمية', 'الحضرة', 'الظاهرية', 'ستانلي', 'بحري', 'أبو سليمان', 'سيدي كرير', 'الساحل الشمالي', 'الكينج مريوط', 'مريوط', 'بنجر السكر'],
  'Qalyubia': ['بنها', 'قليوب', 'القناطر الخيرية', 'الخانكة', 'كفر شكر', 'طوخ', 'شبين القناطر', 'الخصوص', 'شبرا الخيمة', 'العبور', 'ميت راضي', 'كفر الجزار', 'الفلل', 'المدينة', 'الشموت', 'السعيدية', 'ميت عاصم', 'ميت السباع', 'منية السباع', 'كفر سعد', 'كفر الأكرم', 'أجهور', 'أجهور الكبرى', 'أجهور الصغرى', 'طحا المرج', 'طنان', 'ناطحة', 'عرب العليقات', 'الجمجمة', 'العدوة', 'ميت كنانة', 'بتمدة', 'كفر الجبل', 'مسطرد', 'أبو زعبل', 'القلج', 'بهتيم', 'عزبة البرنس', 'المرج', 'ترعة الباشا', 'كوم السمن', 'الأحمدية', 'ميت نما', 'مشتهر', 'سندنهور', 'شلقان', 'الجبل الأصفر', 'عزبة السوق', 'عزبة السلام', 'المنشية', 'الفاروقية', 'عطا الله', 'حي الاشتراكيين', 'الاشتراكيين', 'كفر أبو زكري', 'نوى', 'ساقية أبو شعرة', 'ميت أبو الحسين', 'كفر العرب', 'كفر بطا', 'بطا', 'بقيرة', 'كفر مناقر'],
  'Sharqia': ['الزقازيق', 'العاشر من رمضان', 'منيا القمح', 'بلبيس', 'مشتول السوق', 'القنايات', 'أبو حماد', 'القرين', 'ههيا', 'أبو كبير', 'فاقوس', 'الصالحية الجديدة', 'الإبراهيمية', 'ديرب نجم', 'كفر صقر', 'أولاد صقر', 'الحسينية', 'صان الحجر', 'الصالحية', 'أنشاص', 'الأحرار', 'ميت يزيد', 'كفر أبو داود', 'المنشاة الجديدة'],
  'Dakahlia': ['المنصورة', 'طلخا', 'ميت غمر', 'دكرنس', 'أجا', 'منية النصر', 'السنبلاوين', 'الكردي', 'بني عبيد', 'المنزلة', 'تمي الأمديد', 'الجمالية', 'شربين', 'المطرية', 'بلقاس', 'ميت سلسيل', 'جمصة', 'محلة دمنة', 'نبروه', 'الجديدة', 'المنصورة الجديدة', 'دقادوس', 'ميت العز', 'شرنقاش'],
  'Gharbia': ['طنطا', 'المحلة الكبرى', 'كفر الزيات', 'زفتى', 'السنطة', 'قطور', 'بسيون', 'سمنود', 'المحلة', 'الغربية', 'محلة روح', 'سنباط'],
  'Monufia': ['شبين الكوم', 'مدينة السادات', 'منوف', 'أشمون', 'الباجور', 'قويسنا', 'بركة السبع', 'تلا', 'الشهداء', 'السادات', 'سرس الليان', 'ميت خلف', 'كفر المصيلحة'],
  'Beheira': ['دمنهور', 'كفر الدوار', 'رشيد', 'إدكو', 'أبو المطامير', 'أبو حمص', 'الدلنجات', 'المحمودية', 'الرحمانية', 'إيتاي البارود', 'حوش عيسى', 'شبراخيت', 'كوم حمادة', 'بدر', 'وادي النطرون', 'النوبارية الجديدة', 'التحرير', 'مدينة السلام'],
  'KafrElSheikh': ['كفر الشيخ', 'دسوق', 'فوه', 'مطوبس', 'بلطيم', 'مصيف بلطيم', 'الحامول', 'بيلا', 'الرياض', 'سيدي سالم', 'قلين', 'البرلس', 'برج البرلس', 'سيدي غازي'],
  'Damietta': ['دمياط', 'دمياط الجديدة', 'رأس البر', 'فارسكور', 'كفر سعد', 'الزرقا', 'كفر البطيخ', 'عزبة البرج', 'ميت أبو غالب', 'الروضة'],
  'PortSaid': ['بورسعيد', 'بور فؤاد', 'الشرق', 'الغرب', 'العرب', 'المناخ', 'الضواحي', 'الزهور', 'بورفؤاد'],
  'Ismailia': ['الإسماعيلية', 'فايد', 'القنطرة شرق', 'القنطرة غرب', 'التل الكبير', 'أبو صوير', 'القصاصين', 'المحسمة'],
  'Suez': ['السويس', 'الأربعين', 'عتاقة', 'فيصل', 'الجناين', 'عين السخنة', 'السخنة'],
  'NorthSinai': ['العريش', 'الشيخ زويد', 'رفح', 'بئر العبد', 'الحسنة', 'نخل', 'رمانة'],
  'SouthSinai': ['شرم الشيخ', 'دهب', 'نويبع', 'طابا', 'سانت كاترين', 'الطور', 'أبو رديس', 'أبو زنيمة', 'رأس سدر', 'نبق', 'رأس محمد'],
  'Fayoum': ['الفيوم', 'سنورس', 'إطسا', 'طامية', 'إبشواي', 'يوسف الصديق', 'الفيوم الجديدة', 'تونس', 'قارون', 'الحادقة'],
  'BeniSuef': ['بني سويف', 'الواسطى', 'ناصر', 'إهناسيا', 'ببا', 'الفشن', 'سمسطا', 'بني سويف الجديدة'],
  'Minya': ['المنيا', 'العدوة', 'مغاغة', 'بني مزار', 'مطاي', 'سمالوط', 'أبو قرقاص', 'ملوي', 'دير مواس', 'المنيا الجديدة', 'ديرمواس'],
  'Assiut': ['أسيوط', 'ديروط', 'القوصية', 'أبنوب', 'منفلوط', 'أبو تيج', 'الغنايم', 'ساحل سليم', 'البداري', 'صدفا', 'الفتح', 'أسيوط الجديدة'],
  'Sohag': ['سوهاج', 'أخميم', 'البلينا', 'المراغة', 'المنشاة', 'دار السلام', 'جرجا', 'جهينة', 'ساقلتة', 'طما', 'طهطا', 'العسيرات', 'سوهاج الجديدة', 'الكوثر'],
  'Qena': ['قنا', 'أبو تشت', 'نجع حمادي', 'دشنا', 'الوقف', 'قفط', 'نقادة', 'قوص', 'فرشوط', 'قنا الجديدة'],
  'Luxor': ['الأقصر', 'إسنا', 'الطود', 'أرمنت', 'القرنة', 'البياضية', 'الزينية', 'طيبة الجديدة'],
  'Aswan': ['أسوان', 'دراو', 'كوم أمبو', 'نصر النوبة', 'إدفو', 'كلابشة', 'أبو سمبل', 'أسوان الجديدة', 'السباعية', 'توشكى'],
  'RedSea': ['الغردقة', 'رأس غارب', 'سفاجا', 'القصير', 'مرسى علم', 'الشلاتين', 'حلايب', 'سهل حشيش', 'الجونة', 'مكادي', 'الأحياء', 'الدهار'],
  'NewValley': ['الخارجة', 'الداخلة', 'الفرافرة', 'باريس', 'بلاط', 'موط', 'الخارجة الجديدة'],
  'Matrouh': ['مرسى مطروح', 'الحمام', 'العلمين', 'الضبعة', 'النجيلة', 'سيدي براني', 'السلوم', 'سيوة', 'مطروح', 'رأس الحكمة', 'سيدي عبد الرحمن'],
};

/// A place name reduced to how it sounds, so «أسوان» = «اسوان» and «الغردقة» = «الغردقه».
String areaKey(String s) {
  const digits = '٠١٢٣٤٥٦٧٨٩';
  return s
      .toLowerCase()
      .replaceAll(RegExp('[\u064B-\u065F\u0670]'), '')
      .replaceAllMapped(RegExp('[٠-٩]'), (m) => '${digits.indexOf(m[0]!)}')
      .replaceAll(RegExp('[أإآ]'), 'ا')
      .replaceAll('ى', 'ي')
      .replaceAll('ة', 'ه')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

final Map<String, Set<String>> _index = () {
  final out = <String, Set<String>>{};
  kEgyptAreas.forEach((code, names) {
    for (final n in names) {
      out.putIfAbsent(areaKey(n), () => <String>{}).add(code);
    }
  });
  return out;
}();

/// The governorates that contain this exact place, or null when the name is not on the list at all.
List<String>? govCodesOfArea(String name) => _index[areaKey(name)]?.toList(growable: false);

/// The governorate that should go with this area. Keeps the current one whenever it fits or the name is ambiguous.
/// [banhaZone]: the name is on the courier's own price list (all of those sit around Banha).
String govForArea(String name, String current, {bool banhaZone = false}) {
  final codes = govCodesOfArea(name);
  if (codes == null) return banhaZone ? 'Qalyubia' : current;
  if (codes.contains(current)) return current;
  if (codes.length == 1) return codes.first;
  return banhaZone && codes.contains('Qalyubia') ? 'Qalyubia' : current;
}

/// [govForArea] for a field that is still being typed. Each letter can match some place («شرق» on the way to «شرق بنها» is a
/// district of Alexandria), so the answer is always worked out from the governorate the shopper had chosen,
/// never from the last automatic change. Same as `followGov` on the website.
class GovFollower {
  String? _base;
  String? _to;

  String follow(String area, String current, {bool banhaZone = false}) {
    final base = _to == current ? (_base ?? current) : current; // different from what we set = the shopper changed it by hand
    final gov = govForArea(area, base, banhaZone: banhaZone);
    _base = gov == base ? null : base;
    _to = gov == base ? null : gov;
    return gov;
  }

  /// The governorate was just chosen on purpose.
  void reset() {
    _base = null;
    _to = null;
  }
}

/// Arabic name of a governorate code. Anything that is not a code comes back unchanged.
String govName(String code) {
  for (final g in kGovernorates) {
    if (g.$1.toLowerCase() == code.trim().toLowerCase()) return g.$2;
  }
  return code;
}

/// Maps whatever was saved before (an Arabic name in any spelling, or a code) to a governorate code; null when it is neither.
String? govCodeOf(String saved) {
  final v = areaKey(saved);
  if (v.isEmpty) return null;
  for (final g in kGovernorates) {
    if (g.$1.toLowerCase() == v || areaKey(g.$2) == v) return g.$1;
  }
  return null;
}

/// Places anywhere in Egypt whose name contains [typed]; names that start with it come first.
List<({String name, String gov})> placesLike(String typed, {int limit = 6}) {
  final q = areaKey(typed);
  if (q.length < 2) return const [];
  final starts = <({String name, String gov})>[];
  final contains = <({String name, String gov})>[];
  final seen = <String>{};
  kEgyptAreas.forEach((code, names) {
    for (final n in names) {
      final k = areaKey(n);
      if (!k.contains(q) || !seen.add('$code|$k')) continue;
      (k.startsWith(q) ? starts : contains).add((name: n, gov: code));
    }
  });
  return [...starts, ...contains].take(limit).toList(growable: false);
}

/// Does the typed area resemble a place we know? False only means "ask": the shopper may type any real place.
bool looksLikeKnownPlace(String typed) {
  final n = areaKey(typed);
  if (n.length < 2) return false;
  bool match(String k) => k == n || (k.length > 3 && (n.contains(k) || (k.contains(n) && n.length > 3)));
  return _index.keys.any(match) || kGovernorates.any((g) => match(areaKey(g.$2)));
}
