// The rules of the owner's quick-add screen, the same as the website's `web/src/lib/quickAdd.js`:
// which questions a section asks, the name it puts together, what is missing, and what is sent to the server.

const _sized = {'clothes', 'abaya', 'kids', 'shoes', 'kids_shoes'};
bool asksSizes(String? kind) => _sized.contains(kind);
bool asksVolume(String? kind) => kind == 'perfume' || kind == 'beauty';

const quickDetails = <String, List<String>>{
  'clothes': ['سادة', 'مشجر', 'مطرز', 'مخطط', 'قطيفة', 'تريكو', 'جينز', 'ستان', 'مبطن فرو', 'واسع', 'شتوي', 'صيفي'],
  'abaya': ['سادة', 'مطرزة', 'مشجرة', 'قطيفة', 'كريب', 'استقبال', 'خليجي', 'مفتوحة', 'مقفولة'],
  'kids': ['سادة', 'برسمة', 'قطيفة', 'تريكو', 'ميلتون', 'مبطن فرو', 'قطعتين', '3 قطع', 'شتوي', 'صيفي'],
  'shoes': ['جلد', 'شمواه', 'رياضي', 'برباط', 'بسوستة', 'بكعب', 'فلات', 'ببطانة فرو'],
  'kids_shoes': ['جلد', 'رياضي', 'برباط', 'بلزق', 'بإضاءة'],
  'one': ['سادة', 'منقوش', 'جلد', 'ستان', 'بفصوص', 'صغير', 'كبير', 'ستانلس'],
};

/// The same colours as the website's `colorPresets.js`.
const quickColors = <(String, String, String)>[
  ('#111111', 'أسود', 'Black'), ('#FFFFFF', 'أبيض', 'White'), ('#F5F5DC', 'أوف وايت', 'Off-white'), ('#D8C3A5', 'بيج', 'Beige'), ('#C19A6B', 'جملي', 'Camel'),
  ('#A0714F', 'هافان', 'Havana'), ('#6B4423', 'بني', 'Brown'), ('#808080', 'رمادي', 'Grey'), ('#1F2A44', 'كحلي', 'Navy'), ('#2980B9', 'أزرق', 'Blue'),
  ('#A7C7E7', 'لبني', 'Light blue'), ('#4A6FA5', 'جينز', 'Denim'), ('#1F5F6B', 'بترولي', 'Petrol'), ('#2E7D32', 'أخضر', 'Green'), ('#556B2F', 'زيتي', 'Olive'),
  ('#A8D8C0', 'مينت', 'Mint'), ('#C0392B', 'أحمر', 'Red'), ('#6D1A36', 'نبيتي', 'Burgundy'), ('#F4A6C0', 'بينك', 'Pink'), ('#E8A0BF', 'روز', 'Rose'),
  ('#8E6BBF', 'بنفسجي', 'Purple'), ('#F1C40F', 'أصفر', 'Yellow'), ('#E67E22', 'برتقالي', 'Orange'), ('#D4AF37', 'ذهبي', 'Gold'), ('#C0C0C0', 'فضي', 'Silver'),
];

String plainArabic(String s) => s
    .toLowerCase()
    .replaceAll(RegExp('[\u064B-\u0652\u0640]'), '')
    .replaceAll(RegExp('[أإآ]'), 'ا')
    .replaceAll('ة', 'ه')
    .replaceAll('ى', 'ي')
    .replaceAll(RegExp(r'\s+'), ' ')
    .trim();

/// Digits only, Arabic ones included.
String quickDigits(String v) {
  final b = StringBuffer();
  for (final r in v.runes) {
    if (r >= 0x30 && r <= 0x39) b.writeCharCode(r);
    if (r >= 0x660 && r <= 0x669) b.writeCharCode(r - 0x660 + 0x30);
  }
  final s = b.toString();
  return s.length > 7 ? s.substring(0, 7) : s;
}

class QuickColor {
  const QuickColor(this.hex, this.nameAr, this.nameEn);

  factory QuickColor.fromJson(Map<dynamic, dynamic> j) => QuickColor('${j['hex'] ?? ''}'.toUpperCase(), '${j['name_ar'] ?? ''}', '${j['name_en'] ?? j['name_ar'] ?? ''}');

  final String hex;
  final String nameAr;
  final String nameEn;

  Map<String, dynamic> toJson() => {'hex': hex, 'name_ar': nameAr, 'name_en': nameEn};
}

class QuickSection {
  const QuickSection({required this.slug, required this.name, this.root = '', this.rootName = '', this.path = '', this.noun = '', this.note = '', this.kind = 'clothes', this.count = 0, this.sizeSets = const [], this.typeKey = '', this.types = const []});

  factory QuickSection.fromJson(Map<dynamic, dynamic> j) => QuickSection(
        slug: '${j['slug'] ?? ''}',
        name: '${j['name'] ?? ''}',
        root: '${j['root'] ?? ''}',
        rootName: '${j['rootName'] ?? ''}',
        path: '${j['path'] ?? ''}',
        noun: '${j['noun'] ?? ''}',
        note: '${j['note'] ?? ''}',
        kind: '${j['kind'] ?? 'clothes'}',
        count: j['n'] is num ? (j['n'] as num).toInt() : 0,
        sizeSets: quickSizeSets(j['sizeSets']),
        typeKey: j['types'] is Map ? '${(j['types'] as Map)['key'] ?? ''}' : '',
        types: [
          if (j['types'] is Map && (j['types'] as Map)['options'] is List)
            for (final o in (j['types'] as Map)['options'] as List)
              if (o is Map) QuickType('${o['v'] ?? ''}', '${o['ar'] ?? ''}', '${o['one'] ?? ''}'),
        ],
      );

  final String slug;
  final String name;
  final String root;
  final String rootName;
  final String path;
  final String noun;

  /// Which main section, when two of the shop's sections have the same name.
  final String note;
  final String kind;

  /// Products in it now, in all shops.
  final int count;
  final List<List<String>> sizeSets;

  /// The kinds inside the section («بلوزات وتيشيرتات وقمصان»: بلوزة / تيشيرت / قميص) and the filter they are saved under.
  final String typeKey;
  final List<QuickType> types;
}

class QuickType {
  const QuickType(this.v, this.name, this.one);

  final String v;
  final String name;

  /// The word a product of this kind starts with; empty when the kind does not name it («شتوي»).
  final String one;
}

List<List<String>> quickSizeSets(Object? v) => [
      if (v is List)
        for (final s in v)
          if (s is List && s.isNotEmpty) [for (final z in s) '$z'],
    ];

class QuickPhoto {
  QuickPhoto({required this.id, required this.base, this.colorHex});

  final int id;
  final String base;
  String? colorHex;

  Map<String, dynamic> toJson() => {'id': id, 'base': base, 'colorHex': colorHex};
}

/// Everything typed on the screen.
class QuickDraft {
  List<QuickPhoto> photos = [];
  String section = '';
  String name = '';

  /// The name was typed by hand (it is no longer put together from the picks).
  bool named = false;
  List<String> details = [];
  String desc = '';
  String brand = '';

  /// The kind inside the section (قميص / تيشيرت…).
  String type = '';
  String price = '';
  String was = '';
  List<QuickColor> colors = [];
  List<String> sizes = [];

  /// Pieces are counted; false = «متوفر».
  bool count = false;
  String qty = '';
  Map<String, String> grid = {};
  bool noReturn = false;

  bool get isEmpty => photos.isEmpty && section.isEmpty && price.isEmpty && !named;

  Map<String, dynamic> toJson() => {
        'photos': [for (final p in photos) p.toJson()],
        'section': section, 'name': name, 'named': named, 'details': details, 'desc': desc, 'brand': brand, 'type': type, 'price': price, 'was': was,
        'colors': [for (final c in colors) c.toJson()],
        'sizes': sizes, 'count': count, 'qty': qty, 'grid': grid, 'noReturn': noReturn,
      };

  static QuickDraft fromJson(Map<dynamic, dynamic> j) {
    List<String> strings(Object? v) => [if (v is List) for (final x in v) '$x'];
    return QuickDraft()
      ..photos = [
        if (j['photos'] is List)
          for (final p in j['photos'] as List)
            if (p is Map && p['id'] is num) QuickPhoto(id: (p['id'] as num).toInt(), base: '${p['base'] ?? ''}', colorHex: p['colorHex'] as String?),
      ]
      ..section = '${j['section'] ?? ''}'
      ..name = '${j['name'] ?? ''}'
      ..named = j['named'] == true
      ..details = strings(j['details'])
      ..desc = '${j['desc'] ?? ''}'
      ..brand = '${j['brand'] ?? ''}'
      ..type = '${j['type'] ?? ''}'
      ..price = '${j['price'] ?? ''}'
      ..was = '${j['was'] ?? ''}'
      ..colors = [
        if (j['colors'] is List)
          for (final c in j['colors'] as List)
            if (c is Map) QuickColor.fromJson(c),
      ]
      ..sizes = strings(j['sizes'])
      ..count = j['count'] == true
      ..qty = '${j['qty'] ?? ''}'
      ..grid = {if (j['grid'] is Map) for (final e in (j['grid'] as Map).entries) '${e.key}': '${e.value}'}
      ..noReturn = j['noReturn'] == true;
  }
}

String quickKey(String? hex, String? size) => '${hex ?? ''}|${size ?? ''}';

/// Every colour and size together: (colour hex, size).
List<(String?, String?)> quickPairs(QuickDraft d) => [
      for (final c in d.colors.isEmpty ? <QuickColor?>[null] : d.colors)
        for (final s in d.sizes.isEmpty ? <String?>[null] : d.sizes) (c?.hex, s),
    ];

int quickTotal(QuickDraft d) {
  if (d.colors.isEmpty && d.sizes.isEmpty) return int.tryParse(d.qty) ?? 0;
  var n = 0;
  for (final (c, s) in quickPairs(d)) {
    n += int.tryParse(d.grid[quickKey(c, s)] ?? '') ?? 0;
  }
  return n;
}

const _who = {'women': 'حريمي', 'men': 'رجالي'};

/// «جاكيت حريمي مشجر أسود»: the section's word, who it is for, what sets it apart, and the colour when there is only one.
String quickName(QuickSection? section, {List<String> details = const [], List<QuickColor> colors = const [], String type = ''}) {
  if (section == null || asksVolume(section.kind)) return '';
  // a section of several kinds cannot name the product until its kind is picked
  final picked = section.types.where((t) => t.v == type).firstOrNull;
  if (picked == null && section.types.any((t) => t.one.isNotEmpty)) return '';
  final noun = picked != null && picked.one.isNotEmpty ? picked.one : section.noun.trim();
  final who = _who[section.root];
  final forWomenOnly = section.root == 'women' && RegExp('فستان|عباي|إسدال|اسدال|طرح|لانجيري|جيب|بلوز').hasMatch(noun);
  final name = [
    noun,
    if (who != null && !noun.contains(who) && !forWomenOnly) who,
    ...details,
    if (colors.length == 1) colors.first.nameAr,
  ].where((x) => x.isNotEmpty).join(' ');
  return name.length > 120 ? name.substring(0, 120) : name;
}

/// What is still missing before it can be published, in the order of the screen.
Map<String, String> quickMissing(QuickDraft d, QuickSection? section, String name) {
  final price = int.tryParse(d.price) ?? 0;
  final was = int.tryParse(d.was) ?? 0;
  return {
    if (d.photos.isEmpty) 'media': 'ضيف صورة واحدة على الأقل',
    if (section == null) 'section': 'اختار القسم',
    if (price == 0) 'price': 'اكتب السعر',
    if (price > 0 && d.was.isNotEmpty && was <= price) 'price': 'السعر قبل الخصم لازم يكون أكبر من سعر البيع',
    if (d.count && quickTotal(d) == 0) 'qty': 'اكتب عندك كام قطعة، أو اختار «متوفر»',
    if (name.trim().length < 2) 'name': 'اكتب اسم المنتج',
  };
}

/// The body of `POST /owner/products`.
Map<String, dynamic> quickBody(QuickDraft d, QuickSection? section, String name, {bool draft = false}) {
  final hexes = {for (final c in d.colors) c.hex};
  final variants = [
    if (d.colors.isNotEmpty || d.sizes.isNotEmpty)
      for (final (c, s) in quickPairs(d)) {'color': c, 'size': s, 'stock': d.count ? int.tryParse(d.grid[quickKey(c, s)] ?? '') ?? 0 : 0},
  ];
  return {
    'name_ar': name.trim(),
    'description_ar': d.desc.trim(),
    'price': int.tryParse(d.price) ?? 0,
    'compare_at_price': int.tryParse(d.was),
    if (section != null) 'department': section.slug,
    if (section != null && _who.containsKey(section.root)) 'audience': section.root,
    if (section != null)
      'attrs': {
        if (d.brand.trim().isNotEmpty && asksVolume(section.kind)) 'brand': d.brand.trim(),
        if (section.types.any((t) => t.v == d.type)) section.typeKey: d.type,
      },
    'colors': [for (final c in d.colors) c.toJson()],
    'sizes': d.sizes,
    'variants': variants,
    'track_stock': d.count,
    'stock': d.count && variants.isEmpty ? int.tryParse(d.qty) ?? 0 : 0,
    'no_return': d.noReturn,
    'media': [for (final p in d.photos) p.id],
    'primary_media_id': d.photos.isEmpty ? null : d.photos.first.id,
    'media_colors': {for (final p in d.photos) '${p.id}': hexes.contains(p.colorHex) ? p.colorHex : (d.colors.length == 1 ? d.colors.first.hex : null)},
    'status': draft ? 'draft' : 'active',
  };
}
