import 'media.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _s(Object? v) => v == null ? '' : v.toString();

/// One shop in the platform report (`GET /admin/reports/stores`).
class AdminStoreRow {
  const AdminStoreRow({
    required this.slug,
    required this.name,
    required this.owner,
    required this.phone,
    required this.orders,
    required this.revenue,
    required this.cancelRate,
    required this.overdue,
    required this.owed,
    required this.flags,
    this.confirmMinutes,
    this.status = 'active',
    this.hidden = false,
    this.featured = false,
    this.commissionRate,
  });

  final String slug;
  final String name;
  final String owner;
  final String phone;
  final int orders;
  final num revenue;
  final int cancelRate;
  final int overdue;
  final num owed;
  final int? confirmMinutes;
  final List<String> flags;
  final String status;
  final bool hidden;
  final bool featured;

  /// The shop's own commission %, or null when it follows the general rate.
  final num? commissionRate;

  factory AdminStoreRow.fromJson(Map<String, dynamic> j) => AdminStoreRow(
        slug: _s(j['slug']),
        name: _s(j['name']),
        owner: _s(j['owner']),
        phone: _s(j['phone']),
        orders: _n(j['orders']).toInt(),
        revenue: _n(j['revenue']),
        cancelRate: _n(j['cancelRate']).toInt(),
        overdue: _n(j['overdue']).toInt(),
        owed: _n(j['owed']),
        confirmMinutes: j['confirmMinutes'] is num ? (j['confirmMinutes'] as num).toInt() : null,
        status: _s(j['status']).isEmpty ? 'active' : _s(j['status']),
        hidden: j['hidden'] == true,
        featured: j['featured'] == true,
        commissionRate: j['commissionRate'] is num ? j['commissionRate'] as num : null,
        flags: ((j['flags'] as List?) ?? const []).map((e) => e.toString()).toList(),
      );
}

class AdminStoresReport {
  const AdminStoresReport({required this.days, required this.orders, required this.revenue, required this.cancelRate, required this.needAttention, required this.items});

  final int days;
  final int orders;
  final num revenue;
  final int cancelRate;
  final int needAttention;
  final List<AdminStoreRow> items;

  factory AdminStoresReport.fromJson(Map<String, dynamic> j) {
    final t = j['totals'] is Map ? Map<String, dynamic>.from(j['totals'] as Map) : <String, dynamic>{};
    return AdminStoresReport(
      days: _n(j['days']).toInt(),
      orders: _n(t['orders']).toInt(),
      revenue: _n(t['revenue']),
      cancelRate: _n(t['cancelRate']).toInt(),
      needAttention: _n(t['needAttention']).toInt(),
      items: ((j['items'] as List?) ?? const []).whereType<Map>().map((e) => AdminStoreRow.fromJson(Map<String, dynamic>.from(e))).toList(),
    );
  }
}

/// A review from any shop, for moderation.
class AdminReview {
  const AdminReview({required this.id, required this.name, required this.rating, required this.comment, required this.status, required this.store, required this.product, this.reply, this.createdAt, this.photos = const []});

  final List<MediaImage> photos;
  final int id;
  final String name;
  final int rating;
  final String comment;
  final String status;
  final String store;
  final String product;
  final String? reply;
  final String? createdAt;

  bool get hidden => status == 'hidden';

  factory AdminReview.fromJson(Map<String, dynamic> j) => AdminReview(
        id: _n(j['id']).toInt(),
        name: _s(j['name']),
        rating: _n(j['rating']).toInt(),
        comment: _s(j['comment']),
        status: _s(j['status']),
        store: j['store'] is Map ? _s((j['store'] as Map)['name']) : '',
        product: j['product'] is Map ? _s((j['product'] as Map)['name']) : '',
        reply: j['reply'] is String && (j['reply'] as String).isNotEmpty ? j['reply'] as String : null,
        createdAt: j['createdAt']?.toString(),
        photos: (j['photos'] is List ? j['photos'] as List : const []).map(MediaImage.fromJson).whereType<MediaImage>().toList(),
      );
}

class AdminReviewsPage {
  const AdminReviewsPage({required this.items, required this.page, required this.pages, required this.counts});

  final List<AdminReview> items;
  final int page;
  final int pages;
  final Map<String, int> counts;

  factory AdminReviewsPage.fromJson(Map<String, dynamic> j) {
    final c = j['counts'] is Map ? Map<String, dynamic>.from(j['counts'] as Map) : <String, dynamic>{};
    return AdminReviewsPage(
      items: ((j['items'] as List?) ?? const []).whereType<Map>().map((e) => AdminReview.fromJson(Map<String, dynamic>.from(e))).toList(),
      page: _n(j['page']).toInt(),
      pages: _n(j['pages']).toInt().clamp(1, 100000),
      counts: {for (final e in c.entries) e.key: _n(e.value).toInt()},
    );
  }
}

/// A platform coupon funded by Twist. [raw] is kept so a toggle can send the full record back.
class AdminCoupon {
  const AdminCoupon({required this.raw});

  final Map<String, dynamic> raw;

  int get id => _n(raw['id']).toInt();
  String get code => _s(raw['code']);
  String get title => _s(raw['title_ar']);
  String get type => _s(raw['type']);
  num get value => _n(raw['value']);
  bool get active => raw['active'] == true;
  int get uses => _n(raw['orders_count']).toInt();
  num get discountTotal => _n(raw['discount_total']);

  String get label {
    switch (type) {
      case 'percentage':
        return 'خصم ${value.round()}%';
      case 'fixed':
        return 'خصم ${value.round()} ج.م';
      default:
        return 'شحن مجاني';
    }
  }
}

/// A request from a shopper: custom design / manufacturing, or "can't find it, source it for me".
class AdminRequest {
  const AdminRequest({required this.raw, required this.sourcing});

  final Map<String, dynamic> raw;
  final bool sourcing;

  int get id => _n(raw['id']).toInt();
  String get status => _s(raw['status']);
  String get name => _s(raw['name']);
  String get phone => _s(raw['phone']);
  String get note => _s(raw['admin_note']);
  String get createdAt => _s(raw['created_at']);
  String get title => sourcing ? _s(raw['title']) : [customKindLabels[_s(raw['kind'])] ?? _s(raw['kind']), _s(raw['item'])].where((e) => e.isNotEmpty).join(' · ');
  String get details => _s(raw['details']);
  String get budget => _s(raw['budget']);
  String get link => _s(raw['link']);
  String get place => [raw['governorate'], raw['city']].map(_s).where((e) => e.isNotEmpty).join('، ');
  String get extra => sourcing
      ? [
          sourcingKindLabels[_s(raw['kind'])] ?? '',
          sourcingAudienceLabels[_s(raw['audience'])] ?? '',
          _s(raw['brand']),
          if (_s(raw['size']).isNotEmpty) 'مقاس ${_s(raw['size'])}',
          _s(raw['color']),
          if (_n(raw['qty']) > 1) '${_s(raw['qty'])} قطع',
        ].where((e) => e.isNotEmpty).join(' · ')
      : [if (_s(raw['qty']).isNotEmpty) 'كمية ${_s(raw['qty'])}', if (_s(raw['needed_by']).isNotEmpty) 'مطلوب ${_s(raw['needed_by'])}'].join(' · ');
  num? get price => sourcing ? (raw['quote_price'] is num ? raw['quote_price'] as num : null) : (raw['agreed_price'] is num ? raw['agreed_price'] as num : null);

  // ---- what the customer sent and the talk about it ----
  static List<Map<String, dynamic>> _maps(Object? v) => v is List ? v.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList() : const [];

  /// The customer's page. Empty on a server that does not have it yet.
  String get trackPath => _s(raw['track_token']).isEmpty ? '' : '/${sourcing ? 'request' : 'custom'}/${_s(raw['track_token'])}';
  bool get unread => raw['unread'] == true;

  /// His own design (front, back), then his photos.
  List<String> get pictures {
    final p = raw['previews'];
    final photos = raw['photos'];
    return [
      if (p is Map) ...[_s(p['front']), _s(p['back'])],
      if (photos is List) ...photos.map(_s),
    ].where((e) => e.isNotEmpty).toList();
  }

  // ---- «مش لاقيها» only ----
  /// Keys of [sourcingAskLabels] we still do not know.
  List<String> get missing => raw['missing'] is List ? (raw['missing'] as List).map(_s).where(sourcingAskLabels.containsKey).toList() : const [];

  /// What the customer was asked for and has not answered yet.
  List<String> get asks => _maps(raw['asks']).map((e) => _s(e['key'])).where(sourcingAskLabels.containsKey).toList();

  /// The shops that were asked: {id, name, answer, price, note}.
  List<Map<String, dynamic>> get askedShops => _maps(raw['asked']);

  /// The product's photos on links a shop may open. They do not lead to the customer's page.
  List<String> get sharePhotos => raw['sharePhotos'] is List ? (raw['sharePhotos'] as List).map(_s).where((e) => e.isNotEmpty).toList() : const [];
  num? get cost => raw['cost_price'] is num ? raw['cost_price'] as num : null;
  num? get quoteDays => raw['quote_days'] is num ? raw['quote_days'] as num : null;
  String get supplier => _s(raw['supplier']);
  String get teamNote => _s(raw['team_note']);

  List<Map<String, dynamic>> get offers => _maps(raw['offers']);
  List<Map<String, dynamic>> get messages => _maps(raw['messages']);

  /// «L × 12، XL × 5», or empty.
  String get sizesText {
    final s = raw['sizes'];
    return s is Map ? _maps(s['totals']).map((e) => '${_s(e['size'])} × ${_s(e['n'])}').join('، ') : '';
  }
}

const customKindLabels = <String, String>{
  'graduation': 'دفعة تخرّج',
  'company': 'شركة',
  'restaurant': 'مطعم / كافيه',
  'team': 'فريق / مدرسة',
  'baby': 'طقم سبوع',
  'dress': 'فستان خاص',
  'suit': 'بدلة',
  'event': 'مناسبة',
  'other': 'تصميم خاص',
};

const customOfferLabels = <String, String>{'sent': 'مستني رد العميل', 'accepted': 'العميل وافق', 'changes': 'العميل طلب تعديل', 'replaced': 'اتبدل بعرض أحدث'};

const customStatusLabels = <String, String>{
  'new': 'جديد',
  'contacted': 'اتكلمنا',
  'quoted': 'اتسعّر',
  'agreed': 'اتفقنا',
  'in_progress': 'بيتنفذ',
  'done': 'خلص',
  'cancelled': 'ملغي',
};

const sourcingKindLabels = <String, String>{'clothes': 'لبس', 'shoes': 'جزمة', 'bags': 'شنطة', 'beauty': 'تجميل', 'accessories': 'إكسسوار', 'other': 'حاجة تانية'};
const sourcingAudienceLabels = <String, String>{'women': 'حريمي', 'men': 'رجالي', 'girls': 'بناتي', 'boys': 'ولادي', 'baby': 'بيبي'};
const sourcingAskLabels = <String, String>{'photo': 'صورة أوضح', 'link': 'لينك المنتج', 'details': 'وصف أكتر', 'brand': 'الماركة', 'size': 'المقاس', 'color': 'اللون', 'audience': 'لمين', 'qty': 'الكمية', 'budget': 'الميزانية'};

const sourcingStatusLabels = <String, String>{
  'new': 'جديد',
  'info': 'مستنيين العميل',
  'quoted': 'اتسعّر',
  'approved': 'العميل وافق',
  'ordered': 'اتطلب',
  'arrived': 'وصل',
  'delivered': 'اتسلّم',
  'cancelled': 'ملغي',
};

/// A shop's subscription to the platform.
class AdminSubscription {
  const AdminSubscription({required this.name, required this.status, required this.fee, this.dueDate, this.coveredThrough, this.phone, this.slug = '', this.feeOverride});

  final String slug;

  /// The shop's own monthly price, or null when it follows the platform price.
  final num? feeOverride;
  final String name;
  final String status; // paid | free | due | overdue | unregistered
  final num fee;
  final String? dueDate;
  final String? coveredThrough;
  final String? phone;

  String get label {
    switch (status) {
      case 'paid':
        return 'مدفوع';
      case 'free':
        return 'مجاني';
      case 'due':
        return 'مستحق النهاردة';
      case 'overdue':
        return 'متأخر';
      default:
        return 'مش مسجّل';
    }
  }

  factory AdminSubscription.fromJson(Map<String, dynamic> j) => AdminSubscription(
        slug: _s(j['slug']),
        feeOverride: j['monthly_fee_override'] is num ? j['monthly_fee_override'] as num : null,
        name: _s(j['name_ar']),
        status: _s(j['status']),
        fee: _n(j['monthlyFee']),
        dueDate: j['dueDate']?.toString(),
        coveredThrough: j['coveredThrough']?.toString(),
        phone: j['reminderPhone']?.toString(),
      );
}

class AdminSubscriptions {
  const AdminSubscriptions({required this.items, required this.template, this.monthlyFee = 0, this.reminderDays = 5});

  final List<AdminSubscription> items;
  final String template;
  final num monthlyFee;
  final int reminderDays;

  factory AdminSubscriptions.fromJson(Map<String, dynamic> j) {
    final st = j['settings'] is Map ? Map<String, dynamic>.from(j['settings'] as Map) : <String, dynamic>{};
    return AdminSubscriptions(
      items: ((j['items'] as List?) ?? const []).whereType<Map>().map((e) => AdminSubscription.fromJson(Map<String, dynamic>.from(e))).toList(),
      template: _s(st['reminderTemplate']),
      monthlyFee: _n(st['monthlyFee']),
      reminderDays: _n(st['reminderDays']).toInt(),
    );
  }
}

class AdminCourier {
  const AdminCourier({required this.name, required this.phone, required this.active});

  final String name;
  final String phone;
  final bool active;

  factory AdminCourier.fromJson(Map<String, dynamic> j) => AdminCourier(name: _s(j['name']), phone: _s(j['phone']), active: j['active'] == 1 || j['active'] == true);
}
