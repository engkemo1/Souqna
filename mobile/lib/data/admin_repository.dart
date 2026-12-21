import '../api/api_client.dart';
import '../models/admin_extra.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _s(Object? v) => v == null ? '' : v.toString();
Map<String, dynamic> _map(Object? v) => v is Map<String, dynamic> ? v : <String, dynamic>{};
List<Map<String, dynamic>> _list(Object? v) =>
    v is List ? v.whereType<Map<String, dynamic>>().toList() : <Map<String, dynamic>>[];

/// The server stores UTC as `YYYY-MM-DD HH:MM:SS`. Adds the zone so it shows in local time.
String? serverTimeIso(String? value) {
  if (value == null || value.isEmpty) return null;
  final t = value.contains('T') ? value : value.replaceFirst(' ', 'T');
  return RegExp(r'(Z|[+-]\d\d:?\d\d)$').hasMatch(t) ? t : '${t}Z';
}

const adminStatusLabels = <String, String>{
  'all': 'الكل',
  'attention': 'محتاج متابعة',
  'pending': 'جديد',
  'confirmed': 'متأكد',
  'processing': 'بيتجهز',
  'shipped': 'في الطريق',
  'delivered': 'اتسلّم',
  'cancelled': 'ملغي',
};

class AdminOrder {
  AdminOrder({
    required this.id,
    required this.number,
    required this.status,
    required this.total,
    required this.customer,
    required this.phone,
    required this.store,
    required this.address,
    required this.createdAt,
    required this.platformDelivery,
  });

  factory AdminOrder.fromJson(Map<String, dynamic> j) => AdminOrder(
        id: _n(j['id']).toInt(),
        number: _s(j['number']),
        status: _s(j['status']),
        total: _n(j['total']),
        customer: _s(j['customer_name']),
        phone: _s(j['phone']),
        store: _s(j['store_name']),
        address: [j['address'], j['city'], j['governorate']]
            .map(_s)
            .where((e) => e.isNotEmpty)
            .join('، '),
        createdAt: serverTimeIso(_s(j['created_at'])),
        platformDelivery: _s(j['delivery_by']) == 'platform',
      );

  final int id;
  final String number;
  final String status;
  final num total;
  final String customer;
  final String phone;
  final String store;
  final String address;
  final String? createdAt;
  final bool platformDelivery;

  String get statusLabel => adminStatusLabels[status] ?? status;
}

class AdminOrdersPage {
  AdminOrdersPage({
    required this.items,
    required this.page,
    required this.pages,
    required this.counts,
  });

  final List<AdminOrder> items;
  final int page;
  final int pages;
  final Map<String, int> counts;
}

class AdminTopStore {
  AdminTopStore(this.name, this.orders, this.revenue);
  final String name;
  final int orders;
  final num revenue;
}

class AdminOverview {
  AdminOverview({required this.totals, required this.recent, required this.topStores});

  factory AdminOverview.fromJson(Map<String, dynamic> j) => AdminOverview(
        totals: _map(j['totals']).map((k, v) => MapEntry(k, _n(v))),
        recent: _list(j['recent']).map(AdminOrder.fromJson).toList(),
        topStores: _list(j['topStores'])
            .map((s) => AdminTopStore(_s(s['name_ar']), _n(s['orders']).toInt(), _n(s['revenue'])))
            .toList(),
      );

  final Map<String, num> totals;
  final List<AdminOrder> recent;
  final List<AdminTopStore> topStores;

  num total(String key) => totals[key] ?? 0;
}

/// Platform-admin endpoints (/api/admin). Every request carries the admin headers set on the [ApiClient].
class AdminRepository {
  AdminRepository(this._api);

  final ApiClient _api;

  /// Step 2 of sign-in. Returns the session proof, or null when the server has no two-step code configured.
  Future<String?> login(String code) async {
    final data = await _api.post('/admin/login', {if (code.isNotEmpty) 'code': code});
    final session = data is Map<String, dynamic> ? data['session'] : null;
    return session is String && session.isNotEmpty ? session : null;
  }

  Future<AdminOverview> overview() async =>
      AdminOverview.fromJson(_map(await _api.get('/admin/overview')));

  Future<AdminOrdersPage> orders({String status = 'all', String term = '', int page = 1}) async {
    final data = _map(await _api.get('/admin/orders', query: {
      'status': status,
      'page': '$page',
      if (term.isNotEmpty) 'q': term,
    }));
    return AdminOrdersPage(
      items: _list(data['items']).map(AdminOrder.fromJson).toList(),
      page: _n(data['page']).toInt(),
      pages: _n(data['pages']).toInt(),
      counts: _map(data['counts']).map((k, v) => MapEntry(k, _n(v).toInt())),
    );
  }

  Future<void> registerPush(String token) => _api.post('/admin/push/fcm', {'token': token});

  Future<void> removePush(String token) => _api.post('/admin/push/fcm/remove', {'token': token});

  Future<AdminStoresReport> storesReport({int days = 30}) async =>
      AdminStoresReport.fromJson(_map(await _api.get('/admin/reports/stores', query: {'days': '$days'})));

  Future<AdminReviewsPage> reviews({String status = '', int page = 1}) async =>
      AdminReviewsPage.fromJson(_map(await _api.get('/admin/reviews', query: {
        if (status.isNotEmpty) 'status': status,
        'page': '$page',
      })));

  Future<void> setReviewStatus(int id, String status) => _api.patch('/admin/reviews/$id', {'status': status});

  Future<List<AdminCoupon>> coupons() async {
    final j = _map(await _api.get('/admin/coupons'));
    return _list(j['items']).map((e) => AdminCoupon(raw: e)).toList();
  }

  /// Turns a coupon on or off. The server validates the whole record, so the rest is sent back unchanged.
  Future<void> setCouponActive(AdminCoupon c, bool active) async {
    final body = <String, dynamic>{
      'code': c.raw['code'],
      'type': c.raw['type'],
      'value': c.raw['value'],
      'max_discount': c.raw['max_discount'],
      'min_subtotal': c.raw['min_subtotal'] ?? 0,
      'first_order_only': c.raw['first_order_only'] == true,
      'per_phone_limit': c.raw['per_phone_limit'] ?? 1,
      'title_ar': c.raw['title_ar'],
      'title_en': c.raw['title_en'],
      'starts_at': c.raw['starts_at'],
      'ends_at': c.raw['ends_at'],
      'usage_limit': c.raw['usage_limit'],
      'promoted': c.raw['promoted'] == true,
      'active': active,
    };
    await _api.put('/admin/coupons/${c.id}', body);
  }

  /// Makes a new Twist-funded coupon.
  Future<void> createCoupon(Map<String, dynamic> body) async {
    await _api.post('/admin/coupons', body);
  }

  /// Shopper requests: custom design ([sourcing] false) or "source it for me" ([sourcing] true).
  Future<List<AdminRequest>> requests({required bool sourcing}) async {
    final j = _map(await _api.get(sourcing ? '/admin/sourcing' : '/admin/custom-requests'));
    return _list(j['items']).map((e) => AdminRequest(raw: e, sourcing: sourcing)).toList();
  }

  Future<void> updateRequest(AdminRequest r, {String? status, String? note, int? price}) async {
    final body = <String, dynamic>{
      if (status != null) 'status': status,
      if (note != null) 'admin_note': note,
      if (price != null) (r.sourcing ? 'quote_price' : 'agreed_price'): price,
    };
    await _api.patch(r.sourcing ? '/admin/sourcing/${r.id}' : '/admin/custom-requests/${r.id}', body);
  }

  Future<AdminSubscriptions> subscriptions() async =>
      AdminSubscriptions.fromJson(_map(await _api.get('/admin/subscriptions')));

  Future<List<AdminCourier>> couriers() async {
    final j = _map(await _api.get('/admin/delivery-people'));
    return _list(j['items']).map(AdminCourier.fromJson).toList();
  }

  // ---- wheel of fortune
  Future<Map<String, dynamic>> wheel() async => _map(await _api.get('/admin/wheel'));

  Future<void> setWheelEnabled(bool on) async {
    await _api.put('/admin/wheel/enabled', {'enabled': on});
  }

  Future<void> setWheelLoginRequired(bool on) async {
    await _api.put('/admin/wheel/login', {'required': on});
  }

  Future<void> setPrizeActive(int id, bool on) async {
    await _api.put('/admin/wheel/prizes/$id', {'active': on});
  }

  Future<void> deletePrize(int id) async {
    await _api.delete('/admin/wheel/prizes/$id');
  }

  // ---- customers (everyone who ordered, with or without an account)
  Future<Map<String, dynamic>> customers({String term = '', String filter = '', int page = 1}) async =>
      _map(await _api.get('/admin/customers', query: {if (term.isNotEmpty) 'q': term, if (filter.isNotEmpty) 'filter': filter, 'page': '$page'}));

  Future<void> setCustomerBlocked(String phone, bool blocked) async {
    await _api.put('/admin/customers/$phone', {'blocked': blocked});
  }

  // ---- delivery fees by area
  Future<Map<String, dynamic>> deliveryRates() async => _map(await _api.get('/admin/delivery-rates'));

  Future<void> saveDeliveryRate({int? id, required String governorate, required String city, required int fee}) async {
    final body = {'governorate': governorate, 'city': city, 'fee': fee};
    if (id == null) {
      await _api.post('/admin/delivery-rates', body);
    } else {
      await _api.patch('/admin/delivery-rates/$id', body);
    }
  }

  Future<void> deleteDeliveryRate(int id) async {
    await _api.delete('/admin/delivery-rates/$id');
  }

  // ---- platform sections (departments)
  Future<List<Map<String, dynamic>>> departments() async => _list(_map(await _api.get('/admin/departments'))['departments']);

  Future<void> setDepartmentActive(int id, bool on) async {
    await _api.patch('/admin/departments/$id', {'active': on});
  }

  Future<Map<String, dynamic>> traffic() async => _map(await _api.get('/admin/traffic'));

  // ---- sale campaigns
  Future<List<Map<String, dynamic>>> saleCampaigns() async => _list(_map(await _api.get('/admin/sale-campaigns'))['campaigns']);

  Future<void> setCampaignStatus(int id, String status) async {
    await _api.post('/admin/sale-campaigns/$id/status', {'status': status});
  }

  // ---- stories of all shops
  Future<List<Map<String, dynamic>>> allStories() async => _list(_map(await _api.get('/admin/stories'))['items']);

  Future<void> deleteStory(int id) async {
    await _api.delete('/admin/stories/$id');
  }

  /// A simple store-wide discount campaign, saved as a draft so it can be reviewed before it goes live.
  Future<void> createSimpleCampaign({required String name, required int percent, required int days, String headline = ''}) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _api.post('/admin/sale-campaigns', {
      'kind': 'discount',
      'name': name,
      'percent': percent,
      'mode': 'best',
      'startsAt': now,
      'endsAt': now + days * 86400000,
      'headline': headline,
      'status': 'draft',
    });
  }

  Future<void> addWheelPrize({required String type, int value = 0, int minSubtotal = 0, int weight = 10, int days = 3}) async {
    await _api.post('/admin/wheel/prizes', {
      'type': type,
      'value': value,
      'min_subtotal': minSubtotal,
      'weight': weight,
      'days': days,
      'active': true,
    });
  }

  // ---- homepage ads (the big banners at the top of the marketplace)
  Future<List<Map<String, dynamic>>> homepageAds() async => _list(_map(await _api.get('/admin/homepage-ads'))['items']);

  Future<void> addHomepageAd({required String fileName, required List<int> bytes, required String title, String subtitle = '', String cta = '', String link = '/search'}) async {
    final up = _map(await _api.postFiles('/admin/homepage-ads/image', field: 'file', files: [MapEntry(fileName, bytes)]));
    final image = _s(up['image']);
    if (image.isEmpty) throw ApiException(0, 'upload_failed', 'الصورة ما اترفعتش، جرّب تاني.');
    await _api.post('/admin/homepage-ads', {
      'image': image,
      'title_ar': title,
      'title_en': title,
      'subtitle_ar': subtitle,
      'subtitle_en': subtitle,
      'cta_ar': cta,
      'cta_en': cta,
      'link': link,
      'active': true,
    });
  }

  Future<void> setHomepageAdActive(int id, bool on) async {
    await _api.patch('/admin/homepage-ads/$id', {'active': on});
  }

  Future<void> deleteHomepageAd(int id) async {
    await _api.delete('/admin/homepage-ads/$id');
  }

  // ---- growth tools and visual search
  Future<Map<String, dynamic>> growthTools() async => _map(await _api.get('/admin/growth-tools'));

  Future<void> setHourDeal(bool on) async {
    await _api.post(on ? '/admin/growth-tools/hour-deal/start' : '/admin/growth-tools/hour-deal/stop');
  }

  Future<Map<String, dynamic>> visualSearchStatus() async => _map(await _api.get('/admin/visual'));

  Future<void> setVisualSearch(bool on) async {
    await _api.put('/admin/visual', {'enabled': on});
  }
}
