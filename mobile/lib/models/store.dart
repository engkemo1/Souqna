import 'bilingual.dart';
import 'media.dart';

num _num(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

/// Store summary, from `serializeStore()` (and the marketplace list).
class Store {
  const Store({
    required this.id,
    required this.slug,
    required this.name,
    required this.tagline,
    this.logo,
    this.cover,
    this.phone,
    this.whatsapp,
    this.rating,
    this.ratingCount = 0,
    this.productCount,
    this.shippingFee,
    this.freeShippingOver,
    this.returnDays = 3,
    this.deliveryDays = 1,
    this.nearBanha = true,
    this.reserveHours = 24,
    this.branches = const [],
    this.logoInitials = '',
    this.logoColor = '',
    this.brandColors = const [],
    this.description = const Bilingual(ar: '', en: ''),
    this.address = const Bilingual(ar: '', en: ''),
    this.offerBadge = '',
    this.mapUrl = '',
    this.instagram = '',
    this.facebook = '',
    this.tiktok = '',
    this.sameDay = false,
    this.sameDayUntil = '',
    this.hours,
  });

  final int id;
  final String slug;
  final Bilingual name;
  final Bilingual tagline;
  final MediaImage? logo;
  final MediaImage? cover;
  final String? phone;
  final String? whatsapp;
  final num? rating;
  final int ratingCount;
  final int? productCount;
  final num? shippingFee;
  final num? freeShippingOver;

  /// The shop's own exchange period in days (0 = no exchange) and promised delivery time.
  final int returnDays;
  final int deliveryDays;
  final bool nearBanha;

  /// How long the shop keeps a piece for «احجزها وجرّبها في المحل» (0 = it does not), and its other branches.
  final int reserveHours;
  final List<({String name, String address})> branches;

  /// There is somewhere to go and the shop takes reservations.
  bool get canReserve => reserveHours > 0 && (address.pick().trim().isNotEmpty || mapUrl.isNotEmpty);

  /// Shown on [logoColor] (`#RRGGBB`) when the shop has no logo picture.
  final String logoInitials;
  final String logoColor;

  /// The shop's own colours (`#RRGGBB`), the strongest first: its logo's palette, then its logo and cover pictures.
  final List<String> brandColors;

  static List<String> _brandColors(Map<String, dynamic> j) {
    final custom = j['customization'];
    final brand = custom is Map ? custom['brand'] : null;
    final swatches = brand is Map ? brand['swatches'] : null;
    return [
      if (swatches is List)
        for (final s in swatches)
          if (s is Map && s['hex'] is String) s['hex'] as String,
      for (final m in [j['logo'], j['cover']])
        if (m is Map && m['color'] is String) m['color'] as String,
    ];
  }

  final Bilingual description;
  final Bilingual address;
  final String offerBadge;
  final String mapUrl;
  final String instagram;
  final String facebook;
  final String tiktok;

  /// The shop delivers today for orders placed before [sameDayUntil] (`HH:MM`).
  final bool sameDay;
  final String sameDayUntil;
  final StoreHours? hours;

  /// Returns null for malformed entries instead of throwing, so one bad store never breaks a list.
  static Store? tryFromJson(Map<String, dynamic> j) {
    if (j['id'] == null || j['slug'] == null) return null;
    return Store.fromJson(j);
  }

  factory Store.fromJson(Map<String, dynamic> j) => Store(
        id: _num(j['id']).toInt(),
        slug: (j['slug'] ?? '').toString(),
        name: Bilingual.fromJson(j['name']),
        tagline: Bilingual.fromJson(j['tagline']),
        logo: MediaImage.fromJson(j['logo']),
        cover: MediaImage.fromJson(j['cover']),
        phone: j['phone'] as String?,
        whatsapp: j['whatsapp'] as String?,
        rating: j['rating'] is num ? j['rating'] as num : null,
        ratingCount: _num(j['ratingCount']).toInt(),
        productCount: j['productCount'] is num ? (j['productCount'] as num).toInt() : null,
        shippingFee: j['shippingFee'] is num ? j['shippingFee'] as num : null,
        freeShippingOver: j['freeShippingOver'] is num ? j['freeShippingOver'] as num : null,
        returnDays: j['returnDays'] is num ? (j['returnDays'] as num).toInt() : 3,
        deliveryDays: j['deliveryDays'] is num ? (j['deliveryDays'] as num).toInt() : 1,
        nearBanha: j['nearBanha'] != false,
        reserveHours: j['reserveHours'] is num ? (j['reserveHours'] as num).toInt() : 24,
        branches: [
          if (j['branches'] is List)
            for (final b in j['branches'] as List)
              if (b is Map && '${b['name'] ?? ''}'.isNotEmpty) (name: '${b['name']}', address: '${b['address'] ?? ''}'),
        ],
        logoInitials: (j['logoInitials'] ?? '').toString(),
        brandColors: _brandColors(j),
      logoColor: (j['logoColor'] ?? '').toString(),
        description: Bilingual.fromJson(j['description']),
        address: Bilingual.fromJson(j['address']),
        offerBadge: j['offerBadge'] == null ? '' : Bilingual.fromJson(j['offerBadge']).pick(),
        mapUrl: (j['mapUrl'] ?? '').toString(),
        instagram: (j['instagram'] ?? '').toString(),
        facebook: (j['facebook'] ?? '').toString(),
        tiktok: (j['tiktok'] ?? '').toString(),
        sameDay: j['sameDay'] == true,
        sameDayUntil: (j['sameDayUntil'] ?? '').toString(),
        hours: StoreHours.fromJson(j['hours']),
      );
}

/// The shop's weekly opening times (for information only: ordering is always possible).
class StoreHours {
  const StoreHours(this.days, this.holidays);

  /// Sunday first; an empty list is a day off. Each shift is minutes from midnight, and one that ends before it starts runs past midnight.
  final List<List<(int, int)>> days;

  /// Closed date ranges, `YYYY-MM-DD` both ends included.
  final List<(String, String)> holidays;

  static int? _minutes(Object? v) {
    final m = RegExp(r'^(\d{1,2}):(\d{2})$').firstMatch('${v ?? ''}');
    return m == null ? null : int.parse(m[1]!) * 60 + int.parse(m[2]!);
  }

  static StoreHours? fromJson(Object? json) {
    if (json is! Map) return null;
    final list = json['days'];
    if (list is List && list.length == 7) {
      final days = <List<(int, int)>>[];
      for (final d in list) {
        final shifts = <(int, int)>[];
        if (d is Map && d['closed'] != true && d['shifts'] is List) {
          for (final s in d['shifts'] as List) {
            final a = s is Map ? _minutes(s['open']) : null;
            final b = s is Map ? _minutes(s['close']) : null;
            if (a != null && b != null) shifts.add((a, b));
          }
        }
        days.add(shifts);
      }
      final off = json['holidays'];
      return StoreHours(days, [if (off is List) for (final h in off) if (h is Map) ('${h['from'] ?? ''}', '${h['to'] ?? ''}')]);
    }
    final a = _minutes(json['open']);
    final b = _minutes(json['close']);
    if (a == null || b == null) return null;
    return StoreHours([for (var i = 0; i < 7; i++) json['dayOff'] == i ? const <(int, int)>[] : [(a, b)]], const []);
  }

  bool _off(DateTime d) {
    final day = '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
    return holidays.any((h) => day.compareTo(h.$1) >= 0 && day.compareTo(h.$2) <= 0);
  }

  List<(int, int)> shiftsOn(DateTime d) => _off(d) ? const [] : days[d.weekday % 7];

  /// Open now, and the minute of the day it closes (when open) or opens again today (when closed).
  (bool, int?) at(DateTime now) {
    final m = now.hour * 60 + now.minute;
    for (final s in shiftsOn(now)) {
      if (s.$2 > s.$1 ? m >= s.$1 && m < s.$2 : m >= s.$1) return (true, s.$2);
    }
    for (final s in shiftsOn(DateTime(now.year, now.month, now.day - 1))) {
      if (s.$2 <= s.$1 && m < s.$2) return (true, s.$2);
    }
    final later = [for (final s in shiftsOn(now)) if (s.$1 > m) s.$1]..sort();
    return (false, later.isEmpty ? null : later.first);
  }

  /// `9:30 ص`
  static String clock(int minutes) {
    final h = (minutes ~/ 60) % 24;
    final m = minutes % 60;
    return '${h % 12 == 0 ? 12 : h % 12}${m == 0 ? '' : ':${m.toString().padLeft(2, '0')}'} ${h < 12 ? 'ص' : 'م'}';
  }
}

/// Top-level store section used for the category chips.
class StoreCategory {
  const StoreCategory({required this.slug, required this.name, required this.count});

  final String slug;
  final Bilingual name;
  final int count;

  static StoreCategory? tryFromJson(Map<String, dynamic> j) {
    final slug = j['slug'];
    if (slug == null || slug.toString().isEmpty) return null;
    return StoreCategory(
      slug: slug.toString(),
      name: Bilingual.fromJson(j['name']),
      count: _num(j['count']).toInt(),
    );
  }
}

/// Everything the store page needs before its products load.
class StoreHome {
  const StoreHome({required this.store, required this.categories});

  final Store store;
  final List<StoreCategory> categories;
}
