/// «جهاز العروسة»: her list, the choices prepared for it, and what she picked.
class BrideOption {
  const BrideOption({required this.id, required this.title, required this.price, required this.picked, required this.images, this.note = '', this.live = true, this.cost, this.supplier = '', this.supplierPhone = ''});

  final int id;
  final String title;
  final int price;
  final int picked;
  final List<String> images;
  final String note;

  // Admin only: the server never sends these to the bride.
  final bool live;
  final int? cost;
  final String supplier;
  final String supplierPhone;

  static BrideOption fromJson(Map<String, dynamic> j) => BrideOption(
        id: _i(j['id']),
        title: _s(j['title']),
        price: _i(j['price']),
        picked: _i(j['picked']),
        images: j['images'] is List ? (j['images'] as List).map(_s).where((e) => e.isNotEmpty).toList() : const [],
        note: _s(j['note']),
        live: j['live'] != false,
        cost: j['cost'] is num ? (j['cost'] as num).toInt() : null,
        supplier: _s(j['supplier']),
        supplierPhone: _s(j['supplierPhone']),
      );
}

class BrideItem {
  const BrideItem({required this.id, required this.group, required this.name, required this.qty, required this.options, this.note = '', this.moreNote = '', this.bought = false});

  final int id;
  final String group;
  final String name;
  final int qty;
  final List<BrideOption> options;
  final String note;
  final String moreNote;
  final bool bought;

  int get picked => options.fold(0, (s, o) => s + o.picked);

  static BrideItem fromJson(Map<String, dynamic> j) => BrideItem(
        id: _i(j['id']),
        group: brideGroups.containsKey(j['group']) ? _s(j['group']) : 'other',
        name: _s(j['name']),
        qty: _i(j['qty']),
        options: _maps(j['options']).map(BrideOption.fromJson).toList(),
        note: _s(j['note']),
        moreNote: _s(j['moreNote']),
        bought: j['bought'] == true,
      );
}

class BrideRequest {
  const BrideRequest(this.raw, this.items);

  factory BrideRequest.fromJson(Map<String, dynamic> j) => BrideRequest(j, _maps(j['items']).map(BrideItem.fromJson).toList());

  final Map<String, dynamic> raw;
  final List<BrideItem> items;

  int get id => _i(raw['id']);
  String get number => _s(raw['number']);
  String get token => _s(raw['token']);
  String get status => _s(raw['status']);
  bool get open => raw['open'] == true;
  String get firstName => _s(raw['firstName']);
  String get name => _s(raw['name']);
  String get phone => _s(raw['phone']);
  String get weddingDate => _s(raw['weddingDate']);
  int get budget => _i(raw['budget']);
  int get total => _i(raw['total']);
  int get chosen => _i(raw['chosen']);
  int get bought => _i(raw['bought']);
  int get deposit => _i(raw['deposit']);
  int get drafts => _i(raw['drafts']);
  int get profit => _i(raw['profit']);
  int get uncosted => _i(raw['uncosted']);
  String get sizes => _s(raw['sizes']);
  String get notes => _s(raw['notes']);
  List<String> get photos => raw['photos'] is List ? (raw['photos'] as List).map(_s).toList() : const [];
  List<Map<String, dynamic>> get messages => _maps(raw['messages']);

  /// The groups that have something, in the order the lists are written.
  Iterable<MapEntry<String, List<BrideItem>>> get grouped =>
      brideGroups.keys.map((g) => MapEntry(g, items.where((i) => i.group == g).toList())).where((e) => e.value.isNotEmpty);
}

int _i(Object? v) => v is num ? v.toInt() : (int.tryParse('${v ?? ''}') ?? 0);
String _s(Object? v) => v == null ? '' : v.toString();
List<Map<String, dynamic>> _maps(Object? v) => v is List ? v.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList() : const [];

const brideGroups = <String, String>{'home': 'لبس البيت', 'out': 'لبس الخروج', 'linen': 'مفارش وفوط', 'kitchen': 'المطبخ', 'care': 'عناية وزينة', 'other': 'حاجات تانية'};

/// What a list usually holds, with a usual number of each.
const brideSuggestions = <String, List<(String, int)>>{
  'home': [('بيجامات', 6), ('قمصان نوم', 6), ('روب', 2), ('عبايات استقبال', 3), ('جلاليب بيت', 3), ('لبس داخلي', 12), ('شرابات', 12), ('شباشب بيت', 3)],
  'out': [('فساتين خروج', 3), ('فستان سهرة', 1), ('بلوزات', 6), ('بناطيل', 4), ('جيبات', 3), ('عبايات خروج', 2), ('طرح', 10), ('جاكيت أو بالطو', 2), ('شنط', 3), ('أحذية', 4)],
  'linen': [('أطقم ملايات', 6), ('لحاف', 2), ('بطاطين', 2), ('كوفرتة', 2), ('مخدات', 4), ('فوط', 12), ('برانس حمام', 2), ('مفارش سفرة', 2), ('ستاير', 2)],
  'kitchen': [('طقم حلل', 1), ('طقم صيني', 1), ('أطقم كوبايات', 2), ('طقم معالق وشوك', 1), ('طقم توابل', 1), ('فوط مطبخ', 6)],
  'care': [('مكياج', 1), ('برفانات', 3), ('كريمات وعناية', 1), ('أدوات شعر', 1), ('إكسسوارات', 3)],
};

const brideStarter = <(String, String, int)>[('home', 'بيجامات', 6), ('home', 'قمصان نوم', 6), ('home', 'روب', 2), ('home', 'لبس داخلي', 12), ('out', 'فساتين خروج', 3), ('out', 'بلوزات', 6), ('out', 'أحذية', 4), ('linen', 'أطقم ملايات', 6), ('linen', 'فوط', 12), ('linen', 'لحاف', 2)];

const brideStatusForHer = <String, String>{'new': 'وصلنا طلبك', 'preparing': 'بنجهّزلك الاختيارات', 'ready': 'الاختيارات جاهزة، اختاري', 'confirmed': 'وصلتنا اختياراتك', 'buying': 'بنجهّز جهازك', 'delivered': 'جهازك وصل', 'cancelled': 'ملغي'};
const brideStatusForTeam = <String, String>{'new': 'جديد', 'preparing': 'بنجهّز الاختيارات', 'ready': 'بتختار', 'confirmed': 'أكدت اختياراتها', 'buying': 'بنجيب الحاجة', 'delivered': 'اتسلّم', 'cancelled': 'ملغي'};

const _months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/// `2027-06` -> `يونيو 2027`
String brideMonth(String v) {
  final p = v.split('-');
  final m = p.length > 1 ? int.tryParse(p[1]) ?? 0 : 0;
  return m >= 1 && m <= 12 ? '${_months[m - 1]} ${p[0]}' : '';
}

/// A thing on her list: its section, its name, how many, and what did not fit in the name.
typedef BrideLine = ({String group, String name, int qty, String note});

/// What she wrote, as a list: a line (or a comma) for each thing, with its number first if she gave one («6 بيجامات», «لحاف», «- 12 فوطة»).
/// Only a number at the start is a count: «لبس مقاس 40» is one thing. The website reads it the same way (lib/bride.js, readList).
List<BrideLine> readBrideList(String text) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  final latin = text.replaceAllMapped(RegExp('[٠-٩]'), (m) => '${ar.indexOf(m[0]!)}');
  final out = <BrideLine>[];
  for (final raw in latin.split(RegExp(r'[\n،,]+'))) {
    final line = raw.trim().replaceFirst(RegExp(r'^(?:[-•*–]+|\d{1,2}\s*[.)-])\s*'), '');
    final m = RegExp(r'^(\d{1,3})\s*[x×]?\s+(.{2,})$').firstMatch(line);
    final name = (m?[2] ?? line).trim();
    if (name.length < 2) continue;
    final qty = m == null ? 1 : int.parse(m[1]!).clamp(1, 500);
    final short = (name.length > 80 ? name.substring(0, 80) : name).trim();
    final note = name.length > 80 ? name.substring(80, name.length > 280 ? 280 : name.length).trim() : '';
    final same = out.indexWhere((l) => l.name == short);
    if (same >= 0) {
      final old = out[same];
      out[same] = (group: old.group, name: old.name, qty: (old.qty + qty).clamp(1, 500), note: old.note);
    } else {
      final group = brideSuggestions.entries.where((g) => g.value.any((s) => s.$1 == short)).map((g) => g.key).firstOrNull ?? 'other';
      out.add((group: group, name: short, qty: qty, note: note));
    }
  }
  return out.take(120).toList();
}

String writeBrideList(Iterable<(String, int)> lines) => lines.map((l) => l.$2 > 1 ? '${l.$2} ${l.$1}' : l.$1).join('\n');
