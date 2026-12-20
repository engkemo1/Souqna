import '../api/api_client.dart';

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
}
