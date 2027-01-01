import 'dart:typed_data';

import '../api/api_client.dart';
import '../models/admin_extra.dart';
import '../models/bride.dart';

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
    this.raw = const <String, dynamic>{},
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
        raw: j,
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

  /// The row exactly as the server sent it (delivery group, shipping state, notes...).
  final Map<String, dynamic> raw;

  String get statusLabel => adminStatusLabels[status] ?? status;
}

class AdminOrdersPage {
  AdminOrdersPage({
    required this.items,
    required this.page,
    required this.pages,
    required this.counts,
    this.stats = const <String, num>{},
  });

  final List<AdminOrder> items;
  final int page;
  final int pages;
  final Map<String, int> counts;

  /// Today's numbers: todayOrders, todayCash, todayCancelled, pendingShipping.
  final Map<String, num> stats;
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

  /// Staff sign-in (username + password). Returns the session token, which then rides in x-admin-key.
  Future<String> staffLogin(String username, String password) async {
    final data = _map(await _api.post('/admin/staff/login', {'username': username, 'password': password}));
    final token = data['token'];
    if (token is! String || token.isEmpty) throw ApiException(500, 'bad_response', 'رد غير متوقع من السيرفر.');
    return token;
  }

  /// Who is signed in and what they may do: {role, name, canManageStaff, perms: {section: none|view|edit}}.
  Future<Map<String, dynamic>> adminMe() async => _map(await _api.get('/admin/me'));

  Future<AdminOverview> overview() async =>
      AdminOverview.fromJson(_map(await _api.get('/admin/overview')));

  Future<AdminOrdersPage> orders({String status = 'all', String term = '', int page = 1, String delivery = 'all', String from = '', String to = '', String min = '', String max = '', String store = ''}) async {
    final data = _map(await _api.get('/admin/orders', query: {
      'status': status,
      'page': '$page',
      if (term.isNotEmpty) 'q': term,
      if (delivery != 'all') 'delivery': delivery,
      if (store.isNotEmpty) 'store': store,
      if (from.isNotEmpty) 'from': from,
      if (to.isNotEmpty) 'to': to,
      if (min.isNotEmpty) 'min': min,
      if (max.isNotEmpty) 'max': max,
    }));
    return AdminOrdersPage(
      items: _list(data['items']).map(AdminOrder.fromJson).toList(),
      page: _n(data['page']).toInt(),
      pages: _n(data['pages']).toInt(),
      counts: _map(data['counts']).map((k, v) => MapEntry(k, _n(v).toInt())),
      stats: _map(data['stats']).map((k, v) => MapEntry(k, _n(v))),
    );
  }

  /// Sold-out pieces whose customers still have to choose a replacement, and how many orders this saved.
  Future<Map<String, dynamic>> waitingSwaps() async => _map(await _api.get('/admin/orders/swaps'));

  /// «القطعة خلصت» (true) or «لقيتها» (false) on one line of an open order.
  Future<void> setPieceMissing(int orderId, int itemId, bool missing) async {
    final path = '/admin/orders/$orderId/items/$itemId/missing';
    if (missing) {
      await _api.post(path, <String, dynamic>{});
    } else {
      await _api.delete(path);
    }
  }

  /// One order with its items, totals and notes.
  Future<Map<String, dynamic>> orderDetail(int id) async => _map(await _api.get('/admin/orders/$id'));

  /// Platform-delivered orders only: 'shipped' (out for delivery) or 'delivered'.
  /// Admin override: any status, with a note. Cancelling gives the stock back.
  Future<void> adminSetOrderStatus(int id, String status, {String? note, String? reason}) => _api.patch('/admin/orders/$id/admin-status', {'status': status, if (note != null && note.isNotEmpty) 'note': note, if (reason != null) 'reason': reason});

  /// Moves several orders to one status. Answer: `{done, failed:[{id, message}]}`.
  Future<Map<String, dynamic>> bulkOrders(List<int> ids, String status, {String? note, String? reason}) async =>
      _map(await _api.post('/admin/orders/bulk', {'ids': ids, 'status': status, if (note != null && note.isNotEmpty) 'note': note, if (reason != null) 'reason': reason}));

  /// Generic call under `/admin` for the smaller admin screens (reports, zones...).
  Future<dynamic> adminCall(String method, String path, {Object? body, Map<String, String>? query}) {
    final p = '/admin$path';
    switch (method) {
      case 'POST':
        return _api.post(p, body);
      case 'PUT':
        return _api.put(p, body);
      case 'PATCH':
        return _api.patch(p, body);
      case 'DELETE':
        return _api.delete(p);
      default:
        return _api.get(p, query: query);
    }
  }

  /// Uploads one image file to an admin endpoint (field name `file`).
  Future<dynamic> adminUpload(String path, String fileName, List<int> bytes, {String field = 'file'}) =>
      _api.postFiles('/admin$path', field: field, files: [MapEntry(fileName, bytes)]);

  /// Sets the shipping fee by hand (one fee for the whole basket).
  Future<void> setOrderShipping(int id, int fee) => _api.patch('/admin/orders/$id/shipping', {'fee': fee});

  /// Delays the delivery to [date] (yyyy-MM-dd) with a note, or puts it back to normal when [date] is null.
  Future<void> setOrderEta(int id, String? date, {String? note}) => _api.patch('/admin/orders/$id/eta', {'date': date, if (note != null && note.isNotEmpty) 'note': note});

  /// Pushes the shipping + total to the customer's phone (only when the admin asks).
  Future<Map<String, dynamic>> notifyOrderPrice(int id) async => _map(await _api.post('/admin/orders/$id/notify-price', {}));

  /// Merges several Twist-delivery orders of one customer into a single delivery.
  Future<void> mergeOrders(List<int> ids) => _api.post('/admin/orders/merge', {'ids': ids});

  Future<void> unmergeOrder(int id) => _api.post('/admin/orders/$id/unmerge', {});

  Future<void> reopenOrder(int id, String status, {bool force = false}) => _api.post('/admin/orders/$id/reopen', {'status': status, if (force) 'force': true});

  Future<void> editOrderDetails(int id, Map<String, dynamic> body) => _api.patch('/admin/orders/$id/details', body);

  Future<Map<String, dynamic>> adminReturn(int id, Map<int, int> qtys, {String reason = '', bool restock = true, bool dryRun = false}) async => _map(await _api.post('/admin/orders/$id/returns', {
        'items': [for (final e in qtys.entries) if (e.value > 0) {'itemId': e.key, 'qty': e.value}],
        if (reason.isNotEmpty) 'reason': reason,
        'restock': restock,
        'dryRun': dryRun,
      }));

  Future<void> addOrderNote(int id, String text) => _api.post('/admin/orders/$id/note', {'text': text});

  Future<Map<String, dynamic>> editOrderItems(int id, Map<int, int> qtys) async => _map(await _api.patch('/admin/orders/$id/items', {'items': [for (final e in qtys.entries) {'id': e.key, 'qty': e.value}]}));

  Future<void> deleteOrder(int id) => _api.delete('/admin/orders/$id');

  Future<void> blockCustomer(String phone, bool blocked, {String reason = ''}) => _api.put('/admin/customers/${Uri.encodeComponent(phone)}', {'blocked': blocked, if (blocked && reason.isNotEmpty) 'reason': reason});

  Future<void> setOrderStatus(int id, String status) => _api.patch('/admin/orders/$id/status', {'status': status});

  Future<List<Map<String, dynamic>>> adminStoreList() async => _list(_map(await _api.get('/admin/stores'))['stores']);

  Future<List<Map<String, dynamic>>> storeProducts(String slug) async =>
      _list(_map(await _api.get('/admin/stores/$slug/products'))['products']);

  /// body: any of price, stock, status ('active'|'draft'|'archived'), featured.
  Future<void> updateStoreProduct(String slug, int id, Map<String, dynamic> body) =>
      _api.patch('/admin/stores/$slug/products/$id', body);

  // ---- deliveries, courier accounts, alerts, product review, store editing ----
  Future<Map<String, dynamic>> deliveries() async => _map(await _api.get('/admin/deliveries'));

  Future<List<Map<String, dynamic>>> deliveryPeople() async => _list(_map(await _api.get('/admin/delivery-people'))['items']);

  /// Gives a delivery run to a courier (and what the courier is paid). [customerFee] offers the shopper a fee for a marketplace basket.
  Future<void> assignDelivery({required int orderId, required int? courierCost, required int? personId, int? customerFee}) => _api.patch('/admin/delivery-runs', {
        'orderId': orderId,
        'courierCost': courierCost,
        'deliveryPersonId': personId,
        if (customerFee != null) 'customerFee': customerFee,
      });

  Future<Map<String, dynamic>> couriersOwed() async => _map(await _api.get('/admin/deliveries/owed'));

  Future<void> settleCourier(int id) => _api.post('/admin/deliveries/settle-courier/$id');

  Future<Map<String, dynamic>> alerts() async => _map(await _api.get('/admin/notifications'));

  /// Admin product review: tab = issues | needs_review | unreviewed | approved | flagged | all.
  Future<Map<String, dynamic>> reviewProducts({String tab = 'issues', String term = '', int page = 1, String store = '', String issue = '', String sort = ''}) async =>
      _map(await _api.get('/admin/products', query: {'tab': tab, 'page': '$page', 'limit': '20', if (term.isNotEmpty) 'q': term, if (store.isNotEmpty) 'store': store, if (issue.isNotEmpty) 'issue': issue, if (sort.isNotEmpty) 'sort': sort}));

  /// Full product record for the editor (`GET /admin/products/:id`).
  Future<Map<String, dynamic>> adminProduct(int id) async => _map(_map(await _api.get('/admin/products/$id'))['product']);

  Future<void> patchAdminProduct(int id, Map<String, dynamic> body) => _api.patch('/admin/products/$id', body);

  /// Adds photos to a product as they are (`POST /admin/products/:id/photos`).
  Future<void> addProductPhotos(int id, List<MapEntry<String, List<int>>> files) async {
    await _api.postFiles('/admin/products/$id/photos', field: 'files', files: files);
  }

  Future<Map<String, dynamic>> enhanceProductPhotos(int id) async => _map(await _api.post('/admin/products/$id/enhance-photos'));

  Future<void> smartFixProduct(int id) => _api.post('/admin/products/$id/smart-fix', {'enhance_photos': false, 'approve': false});

  /// Removes the product from the shop (archived when it has past orders).
  Future<void> deleteAdminProduct(int id) => _api.delete('/admin/products/$id');

  /// action: approve | set_status | apply_suggested_department | set_department.
  Future<void> bulkProducts(List<int> ids, String action, {String? status, String? department}) => _api.post('/admin/products/bulk', {
        'ids': ids,
        'action': action,
        if (status != null) 'status': status,
        if (department != null) 'department': department,
      });

  /// `{settings:{defaultRate, subscribedRate}, overrides:[{slug, rate}]}` plus the report numbers.
  Future<Map<String, dynamic>> commission([int days = 30]) async => _map(await _api.get('/admin/commission', query: {'days': '$days'}));

  /// null = follow the general rate.
  Future<void> saveStoreCommission(String slug, num? rate) => _api.put('/admin/commission/stores/$slug', {'rate': rate});

  Future<void> saveCommissionSettings({required num defaultRate, num? subscribedRate}) => _api.put('/admin/commission/settings', {'defaultRate': defaultRate, 'subscribedRate': subscribedRate});

  /// Permanent: removes the store, its products, orders, photos and the owner's account. `confirm` must be the store's slug.
  /// The shop as its own page shows it (logo and cover included) without any owner sign-in.
  Future<Map<String, dynamic>> storeMe(String slug) async => _map(_map(await _api.get('/admin/stores/$slug/me'))['store']);

  Future<Map<String, dynamic>> uploadStoreImage(String slug, String slot, String filename, List<int> bytes) async =>
      _map(await _api.postFile('/admin/stores/$slug/as/store/$slot', field: 'file', bytes: bytes, filename: filename));

  Future<void> deleteStoreImage(String slug, String slot) async {
    await _api.delete('/admin/stores/$slug/as/store/$slot');
  }

  Future<void> pinStoreProduct(String slug, int id, bool pinned) => _api.patch('/admin/stores/$slug/products/$id', {'featured': pinned});

  /// A sign-in token for the shop owner, so the admin can open the shop's own panel without a password.
  Future<String> loginAsStore(String slug) async => (_map(await _api.post('/admin/stores/$slug/login-as', {}))['token'] ?? '').toString();

  Future<void> deleteStore(String slug, String confirm) => _api.deleteWithBody('/admin/stores/$slug', {'confirm': confirm});

  /// action: hide | show | suspend | activate | feature | unfeature | commission (with rate) | whatsapp_on | whatsapp_off | hide_empty.
  Future<Map<String, dynamic>> bulkStores(List<String> slugs, String action, {num? rate}) async =>
      _map(await _api.post('/admin/stores/bulk', {'slugs': slugs, 'action': action, if (action == 'commission') 'rate': rate}));

  Future<void> updateStore(String slug, Map<String, dynamic> body) => _api.patch('/admin/stores/$slug', body);

  Future<Map<String, dynamic>> services({String status = 'all'}) async =>
      _map(await _api.get('/admin/services', query: {'status': status}));

  Future<void> updateService(int id, {String? status, String? note}) => _api.patch('/admin/services/$id', {
        if (status != null) 'status': status,
        if (note != null) 'admin_note': note,
      });

  Future<void> saveCourier({int? id, required String name, required String phone}) async {
    final body = {'name': name, 'phone': phone};
    if (id == null) {
      await _api.post('/admin/delivery-people', body);
    } else {
      await _api.patch('/admin/delivery-people/$id', body);
    }
  }

  Future<void> deleteCourier(int id) => _api.delete('/admin/delivery-people/$id');

  /// New password for the store owner (generated). Returns {slug, email, password, storeUrl, loginUrl}.
  Future<Map<String, dynamic>> resetStorePassword(String slug) async => _map(await _api.post('/admin/stores/$slug/reset-password', {}));

  /// A link (valid 7 days) the owner opens to set their own password. Returns {url, expires}.
  Future<Map<String, dynamic>> storeSetupLink(String slug) async => _map(await _api.post('/admin/stores/$slug/setup-link', {}));

  // ---- shop sign-up requests
  Future<Map<String, dynamic>> applications(String status) async => _map(await _api.get('/admin/applications', query: {'status': status}));

  /// Both answers return the ready WhatsApp message for the owner: {phone, text}.
  Future<Map<String, dynamic>> approveApplication(int id) async => _map(_map(await _api.post('/admin/applications/$id/approve', <String, dynamic>{}))['message']);
  Future<Map<String, dynamic>> rejectApplication(int id, String reason) async => _map(_map(await _api.post('/admin/applications/$id/reject', {'reason': reason}))['message']);

  Future<Map<String, dynamic>> insights(int days) async => _map(await _api.get('/admin/insights', query: {'days': '$days'}));

  Future<Map<String, dynamic>> growth() async => _map(await _api.get('/admin/growth'));

  /// Visitor sessions. range: today|yesterday|7d|30d; filter: all|live|search|zero|error|abandoned|ordered.
  Future<Map<String, dynamic>> visitors({String range = 'today', String filter = 'all', String q = '', int page = 1}) async =>
      _map(await _api.get('/admin/visitors', query: {'range': range, 'filter': filter, 'page': '$page', if (q.isNotEmpty) 'q': q}));

  /// Sends a come-back offer to a visitor (push if possible). Returns {code, text, pushed, phone, expires}.
  /// Which company-number WhatsApp templates are switched on (calm / gift / urgent).
  Future<Map<String, dynamic>> waReady() async => _map(await _api.get('/admin/visitors/wa-ready'));

  Future<Map<String, dynamic>> sendVisitorOffer(String sid, Map<String, dynamic> body) async => _map(await _api.post('/admin/visitors/$sid/offer', body));

  /// Left carts for the admin home: newest first with items, contact and what was already sent.
  Future<Map<String, dynamic>> abandonedCarts({int limit = 5, String range = '7d'}) async =>
      _map(await _api.get('/admin/visitors/abandoned', query: {'range': range, 'limit': '$limit'}));

  Future<Map<String, dynamic>> visitorDetail(String sid) async => _map(await _api.get('/admin/visitors/$sid'));

  /// A CSV export from the web panel (orders, stores, search-gaps…). Returns UTF-8 bytes with a BOM so Excel reads Arabic.
  Future<List<int>> exportCsv(String kind, int days) async {
    final bytes = await _api.getBytes('/admin/export/$kind', query: {'days': '$days'});
    return [0xEF, 0xBB, 0xBF, ...bytes];
  }

  // ---- staff accounts (owner only): {users, sections}
  Future<Map<String, dynamic>> staffUsers() async => _map(await _api.get('/admin/staff'));
  Future<void> createStaff(Map<String, dynamic> body) async {
    await _api.post('/admin/staff', body);
  }

  Future<void> updateStaff(int id, Map<String, dynamic> body) async {
    await _api.patch('/admin/staff/$id', body);
  }

  Future<void> deleteStaff(int id) => _api.delete('/admin/staff/$id');

  // ---- server health and backups
  Future<Map<String, dynamic>> systemStatus() async => _map(await _api.get('/admin/status'));
  Future<Map<String, dynamic>> systemResources() async => _map(await _api.get('/admin/resources'));
  /// A consistent copy of the whole database (every customer and order in it). Returns the file bytes.
  Future<List<int>> downloadDatabase() => _api.getBytes('/admin/backup/db');

  Future<Map<String, dynamic>> runBackup() async => _map(await _api.post('/admin/backup/run'));
  Future<Map<String, dynamic>> runOffsiteBackup() async => _map(await _api.post('/admin/backup/offsite'));

  /// Recent admin actions (method, path, status, actor, at, fields).
  Future<List<Map<String, dynamic>>> auditLog() async => _list(_map(await _api.get('/admin/audit', query: {'limit': '300'}))['items']);

  /// Creates a store and its owner account. Returns {slug, email, password, storeUrl, loginUrl, setup: {url}}.
  Future<Map<String, dynamic>> createStore(Map<String, dynamic> body) async => _map(await _api.post('/admin/stores', body));

  Future<Map<String, dynamic>> inbox() async => _map(await _api.get('/admin/inbox'));
  Future<void> inboxRead() async {
    await _api.post('/admin/inbox/read', {});
  }

  Future<void> registerPush(String token) => _api.post('/admin/push/fcm', {'token': token});

  Future<void> removePush(String token) => _api.post('/admin/push/fcm/remove', {'token': token});

  Future<AdminStoresReport> storesReport({int days = 30}) async =>
      AdminStoresReport.fromJson(_map(await _api.get('/admin/reports/stores', query: {'days': '$days'})));

  Future<AdminReviewsPage> reviews({String status = '', String flag = '', int stars = 0, String term = '', int page = 1}) async =>
      AdminReviewsPage.fromJson(_map(await _api.get('/admin/reviews', query: {
        if (status.isNotEmpty) 'status': status,
        if (flag.isNotEmpty) 'flag': flag,
        if (stars > 0) 'stars': '$stars',
        if (term.isNotEmpty) 'q': term,
        'page': '$page',
      })));

  /// Products to pick for «add a review» / «ask for reviews» (those without reviews come first).
  Future<List<Map<String, dynamic>>> reviewPickProducts(String term) async => _list(_map(await _api.get('/admin/reviews/products', query: {'q': term}))['items']);

  Future<void> addRealReview({required int productId, required String name, required int rating, required String comment, required String source, String fit = ''}) async {
    await _api.post('/admin/reviews', {'productId': productId, 'name': name, 'rating': rating, 'comment': comment, 'source': source, if (fit.isNotEmpty) 'fit': fit, 'consent': true});
  }

  /// `{eligible, app, whatsapp, already, skipped}`
  Future<Map<String, dynamic>> reviewRequestPreview(int productId) async => _map(await _api.get('/admin/reviews/request-preview', query: {'productId': '$productId'}));

  /// `{sent, left}`
  Future<Map<String, dynamic>> sendReviewRequest(int productId) async => _map(await _api.post('/admin/reviews/request', {'productId': productId}));

  Future<void> patchReview(int id, Map<String, dynamic> body) => _api.patch('/admin/reviews/$id', body);

  Future<void> deleteReview(int id) => _api.delete('/admin/reviews/$id');

  /// `show`, `hide`, `delete` or `clear_reply` on many reviews at once.
  Future<void> bulkReviews(List<int> ids, String action) async {
    await _api.post('/admin/reviews/bulk', {'ids': ids, 'action': action});
  }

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

  // ---- «أسئلة العملاء» ----
  Future<Map<String, dynamic>> questions(String status) async => _map(await _api.get('/admin/questions', query: {if (status.isNotEmpty) 'status': status}));
  Future<void> answerQuestion(int id, String text) async => _api.put('/admin/questions/$id', {'answer': text});
  Future<void> hideQuestion(int id, bool hidden) async => _api.put('/admin/questions/$id', {'hidden': hidden});

  // ---- «الاستبدال والاسترجاع» ----
  Future<Map<String, dynamic>> returns(String status) async => _map(await _api.get('/admin/returns', query: {if (status != 'all') 'status': status}));

  Future<Uint8List> returnPhoto(num id, num file) => _api.getBytes('/admin/returns/$id/file/$file');

  /// Closing a return also records it on the order (money and stock), the same as the order page does.
  Future<void> answerReturn(Map<String, dynamic> r, {required String status, required String shipBy, required String answer}) async {
    if (status == 'done' && r['kind'] == 'return') {
      await _api.post('/admin/orders/${r['orderId']}/returns', {
        'items': [for (final i in _list(r['items'])) {'itemId': i['itemId'], 'qty': i['qty']}],
        'reason': 'طلب العميل',
        'restock': r['reason'] != 'defect',
      });
    }
    await _api.patch('/admin/returns/${r['id']}', {'status': status, 'shipBy': shipBy, 'answer': answer});
  }

  /// One step on a «مش لاقيها» request. The answer is the request as it is now.
  Future<AdminRequest> sourcingCall(int id, String method, String path, [Object? body]) async => AdminRequest(raw: _map(_map(await adminCall(method, '/sourcing/$id$path', body: body))['item']), sourcing: true);

  Future<AdminRequest> sourcingPhoto(int id, List<int> photo) async => AdminRequest(
        raw: _map(_map(await _api.postFiles('/admin/sourcing/$id/message', field: 'photo', files: [MapEntry('photo.jpg', photo)]))['item']),
        sourcing: true,
      );

  // ---- «جهاز العروسة» ----
  static BrideRequest _bride(Object? j) => BrideRequest.fromJson(_map(_map(j)['request']));
  Future<({List<Map<String, dynamic>> items, Map<String, dynamic> counts})> brides(String status) async {
    final j = _map(await _api.get('/admin/brides', query: {'status': status}));
    return (items: _list(j['items']), counts: _map(j['counts']));
  }

  Future<({BrideRequest request, List<Map<String, dynamic>> suppliers})> bride(int id) async {
    final j = _map(await _api.get('/admin/brides/$id', query: {'seen': '1'}));
    return (request: _bride(j), suppliers: _list(j['suppliers']));
  }

  Future<BrideRequest> brideCall(String method, int id, {String path = '', Object? body}) async => _bride(await adminCall(method, '/brides/$id$path', body: body));

  /// A new choice for one thing of her list, with photos taken on the spot.
  Future<BrideRequest> addBrideOption(int id, int item, Map<String, String> fields, List<List<int>> photos) async => _bride(await _api.postFiles(
        '/admin/brides/$id/items/$item/options',
        field: 'photos',
        files: [for (var i = 0; i < photos.length; i++) MapEntry('option-${i + 1}.jpg', photos[i])],
        fields: fields,
      ));

  /// Choices used for other brides before, to use again.
  Future<List<Map<String, dynamic>>> brideLibrary(String term) async => _list(_map(await _api.get('/admin/brides/library', query: {'q': term}))['items']);

  /// Sends the customer a price he can accept from his page. [photo] shows how the piece will look.
  Future<void> sendCustomOffer(int id, {required int price, int? deposit, int? days, String note = '', List<int>? photo}) async {
    await _api.postFiles(
      '/admin/custom-requests/$id/offer',
      field: 'photo',
      files: [if (photo != null) MapEntry('offer.jpg', photo)],
      fields: {'price': '$price', if (deposit != null) 'deposit': '$deposit', if (days != null) 'days': '$days', if (note.isNotEmpty) 'note': note},
    );
  }

  Future<void> replyCustomRequest(int id, String body) async {
    await _api.post('/admin/custom-requests/$id/message', {'body': body});
  }

  Future<void> updateRequest(AdminRequest r, {String? status, String? note, int? price}) async {
    final body = <String, dynamic>{
      if (status != null) 'status': status,
      if (note != null) 'admin_note': note,
      if (price != null) (r.sourcing ? 'quote_price' : 'agreed_price'): price,
    };
    await _api.patch(r.sourcing ? '/admin/sourcing/${r.id}' : '/admin/custom-requests/${r.id}', body);
  }

  Future<void> recordSubscriptionPayment(String slug, int months, String method, {int? amount, String note = ''}) async {
    await _api.post('/admin/subscriptions/$slug/payment', {'months': months, 'method': method, if (amount != null) 'amount': amount, if (note.isNotEmpty) 'note': note});
  }

  Future<void> giveFreeMonths(String slug, int months, String note) async {
    await _api.post('/admin/subscriptions/$slug/free-months', {'months': months, if (note.isNotEmpty) 'note': note});
  }

  /// null = back to the platform price.
  Future<void> setSubscriptionFee(String slug, int? fee) async {
    await _api.put('/admin/subscriptions/$slug/fee', {'monthlyFeeOverride': fee});
  }

  Future<void> saveSubscriptionSettings(int monthlyFee, int reminderDays, String template) async {
    await _api.put('/admin/subscriptions/settings', {'monthlyFee': monthlyFee, 'reminderDays': reminderDays, 'reminderTemplate': template});
  }

  Future<AdminSubscriptions> subscriptions() async =>
      AdminSubscriptions.fromJson(_map(await _api.get('/admin/subscriptions')));

  Future<List<AdminCourier>> couriers() async {
    final j = _map(await _api.get('/admin/delivery-people'));
    return _list(j['items']).map(AdminCourier.fromJson).toList();
  }

  // ---- «إضافة سريعة»: which shops see it, how long adding takes, and the state of the sections
  Future<Map<String, dynamic>> quickAdd() async => _map(await _api.get('/admin/products/quick-add'));

  /// [mode]: off / some / all. Returns the fresh report.
  Future<Map<String, dynamic>> saveQuickAdd(String mode, List<int> stores) async => _map(await _api.put('/admin/products/quick-add', {'mode': mode, 'stores': stores}));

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
  Future<Map<String, dynamic>> customers({String term = '', String filter = '', String sort = '', int page = 1}) async =>
      _map(await _api.get('/admin/customers', query: {if (term.isNotEmpty) 'q': term, if (filter.isNotEmpty) 'filter': filter, if (sort.isNotEmpty) 'sort': sort, 'page': '$page'}));

  Future<Map<String, dynamic>> customerDetail(String phone) async => _map(await _api.get('/admin/customers/${Uri.encodeComponent(phone)}'));

  /// Team note and / or block with a reason, for a mobile number.
  Future<void> saveCustomerFlag(String phone, {bool? blocked, String? reason, String? note}) async {
    await _api.put('/admin/customers/${Uri.encodeComponent(phone)}', {if (blocked != null) 'blocked': blocked, if (reason != null && reason.isNotEmpty) 'reason': reason, if (note != null) 'note': note});
  }

  /// Shopper accounts (Google / WhatsApp / password sign-ups).
  Future<Map<String, dynamic>> buyers({String term = '', String via = '', String sort = '', int page = 1}) async =>
      _map(await _api.get('/admin/buyers', query: {if (term.isNotEmpty) 'q': term, if (via.isNotEmpty) 'via': via, if (sort.isNotEmpty) 'sort': sort, 'page': '$page'}));

  Future<void> blockBuyer(int id, bool blocked, {String reason = ''}) async {
    await _api.put('/admin/buyers/$id/block', {'blocked': blocked, if (blocked && reason.isNotEmpty) 'reason': reason});
  }

  /// A one-time temporary password (shown once).
  Future<String> resetBuyerPassword(int id) async => '${_map(await _api.post('/admin/buyers/$id/reset-password', {}))['password'] ?? ''}';

  Future<void> setCustomerBlocked(String phone, bool blocked) async {
    await _api.put('/admin/customers/$phone', {'blocked': blocked});
  }

  // ---- delivery fees by area
  Future<Map<String, dynamic>> deliveryRates() async => _map(await _api.get('/admin/delivery-rates'));

  Future<void> saveDeliveryRate({int? id, required String governorate, required String city, int? fee, num? distanceKm}) async {
    final body = {'governorate': governorate, 'city': city, if (fee != null) 'fee': fee, 'distanceKm': distanceKm};
    if (id == null) {
      await _api.post('/admin/delivery-rates', body);
    } else {
      await _api.patch('/admin/delivery-rates/$id', body);
    }
  }

  Future<Map<String, dynamic>> platformFreeShipping() async => _map(await _api.get('/admin/free-shipping'));

  Future<void> savePlatformFreeShipping({required bool enabled, required int over}) => _api.put('/admin/free-shipping', {'enabled': enabled, 'over': over});

  /// Switches store-level free shipping off for every shop; returns how many were closed.
  Future<int> closeAllFreeShipping() async => (_map(await _api.post('/admin/free-shipping/close-all'))['closed'] as num?)?.toInt() ?? 0;

  Future<void> saveDeliveryPricing({required int baseFee, required num includedKm, required int perKm, required int extraPickupStopFee, required int extraPickupZoneFee}) =>
      _api.put('/admin/delivery-rates/pricing', {'baseFee': baseFee, 'includedKm': includedKm, 'perKm': perKm, 'extraPickupStopFee': extraPickupStopFee, 'extraPickupZoneFee': extraPickupZoneFee});

  Future<void> saveMultiStoreRule({required int extraFee, required int farExtraFee, required num sameZoneKm, required num farKm}) =>
      _api.put('/admin/delivery-rates/multi-store', {'extraFee': extraFee, 'farExtraFee': farExtraFee, 'sameZoneKm': sameZoneKm, 'farKm': farKm});

  /// One fixed price per governorate (0 = no price) for every area that is not on the list.
  Future<void> saveGovernorateFees(Map<String, int> fees) => _api.put('/admin/delivery-rates/governorates', {'fees': fees});

  Future<void> deleteDeliveryRate(int id) async {
    await _api.delete('/admin/delivery-rates/$id');
  }

  // ---- platform sections (departments)
  Future<List<Map<String, dynamic>>> departments() async => _list(_map(await _api.get('/admin/departments'))['departments']);

  Future<void> setDepartmentActive(int id, bool on) async {
    await _api.patch('/admin/departments/$id', {'active': on});
  }

  /// Create (`id == null`) or update a section. Returns the fresh full list.
  Future<List<Map<String, dynamic>>> saveDepartment(int? id, Map<String, dynamic> body) async {
    final r = id == null ? await _api.post('/admin/departments', body) : await _api.patch('/admin/departments/$id', body);
    return _list(_map(r)['departments']);
  }

  /// Uploads (or replaces) a section's picture. Returns the fresh full list.
  Future<List<Map<String, dynamic>>> uploadDepartmentImage(int id, List<int> bytes, String filename) async {
    final r = await _api.postFile('/admin/departments/$id/image', field: 'file', bytes: bytes, filename: filename, timeout: const Duration(seconds: 90));
    return _list(_map(r)['departments']);
  }

  Future<List<Map<String, dynamic>>> deleteDepartmentImage(int id) async => _list(_map(await _api.delete('/admin/departments/$id/image'))['departments']);

  Future<List<Map<String, dynamic>>> reorderDepartments(List<int> ids) async => _list(_map(await _api.post('/admin/departments/reorder', {'order': ids}))['departments']);

  /// Pending shop-owner section requests.
  Future<List<Map<String, dynamic>>> categoryRequests() async => _list(_map(await _api.get('/admin/category-requests?status=pending'))['requests']);

  Future<void> approveCategoryRequest(int id, String? parent) async {
    await _api.post('/admin/category-requests/$id/approve', {'parent': parent});
  }

  Future<void> rejectCategoryRequest(int id, String reason) async {
    await _api.post('/admin/category-requests/$id/reject', {'reason': reason});
  }

  Future<void> decideDepartment(int id, bool approve) async {
    await _api.post('/admin/departments/$id/${approve ? 'approve' : 'reject'}', {});
  }

  /// Delete a section; when it holds products they move to [reassignTo]. Returns how many moved.
  Future<int> deleteDepartment(int id, {String? reassignTo}) async {
    final r = await _api.delete('/admin/departments/$id${reassignTo == null ? '' : '?reassign_to=$reassignTo'}');
    final m = r is Map ? r['moved'] : null;
    return m is num ? m.toInt() : 0;
  }

  Future<Map<String, dynamic>> traffic() async => _map(await _api.get('/admin/traffic'));

  // ---- sale campaigns
  Future<List<Map<String, dynamic>>> saleCampaigns() async => _list(_map(await _api.get('/admin/sale-campaigns'))['campaigns']);

  /// Campaigns plus the lists the editor needs: `{campaigns, stores:[{id,name}], departments:[{slug,name}]}`.
  Future<Map<String, dynamic>> campaignOptions() async => _map(await _api.get('/admin/sale-campaigns'));

  /// Creates (no [id]) or updates a campaign; fields left out keep their saved value.
  Future<void> saveCampaign(Map<String, dynamic> body, {int? id}) async {
    if (id == null) {
      await _api.post('/admin/sale-campaigns', body);
    } else {
      await _api.put('/admin/sale-campaigns/$id', body);
    }
  }

  Future<Map<String, dynamic>> estimateCampaign(Map<String, dynamic> body) async => _map(await _api.post('/admin/sale-campaigns/estimate', body));

  Future<Map<String, dynamic>> campaignReport(int id) async => _map(await _api.get('/admin/sale-campaigns/$id/report'));

  Future<void> setCampaignStatus(int id, String status) async {
    await _api.post('/admin/sale-campaigns/$id/status', {'status': status});
  }

  // ---- Twila (the AI stylist): training, customer feedback, look of the day
  Future<Map<String, dynamic>> stylistTraining() async => _map(await _api.get('/admin/stylist/training'));
  Future<void> saveStylistGuidance(String text) async {
    await _api.put('/admin/stylist/training', {'guidance': text});
  }

  Future<void> approveStylistLesson(String id) async {
    await _api.post('/admin/stylist/training/lessons/$id/approve');
  }

  Future<void> deleteStylistLesson(String id) async {
    await _api.delete('/admin/stylist/training/lessons/$id');
  }

  Future<List<Map<String, dynamic>>> stylistFeedback() async => _list(_map(await _api.get('/admin/stylist/feedback'))['items']);
  Future<void> deleteStylistFeedback(String id) async {
    await _api.delete('/admin/stylist/feedback/$id');
  }

  /// Turns a customer's complaint into a draft lesson with the answer Twila should give.
  Future<void> teachStylistFromFeedback(String id, String answer) async {
    await _api.post('/admin/stylist/feedback/$id/lesson', {'answer': answer});
  }

  Future<Map<String, dynamic>> lookOfDay() async => _map(await _api.get('/admin/look-of-day'));
  Future<void> setLookOfDayMode(String mode) async {
    await _api.put('/admin/look-of-day', {'mode': mode});
  }

  Future<void> generateLookProposal() async {
    await _api.post('/admin/look-of-day/ai-proposal');
  }

  Future<void> approveLookProposal() async {
    await _api.post('/admin/look-of-day/approve-ai');
  }

  Future<void> discardLookProposal() async {
    await _api.delete('/admin/look-of-day/ai-proposal');
  }

  // ---- stories of all shops
  Future<List<Map<String, dynamic>>> allStories() async => _list(_map(await _api.get('/admin/stories'))['items']);

  /// `{stores:[{slug,name:{ar},enabled,active}], items:[...live stories], platform:{...}}`
  Future<Map<String, dynamic>> storiesOverview() async => _map(await _api.get('/admin/stories'));

  Future<List<Map<String, dynamic>>> searchStoryProducts(String q) async => _list(_map(await _api.get('/admin/stories/products', query: {'q': q}))['items']);

  /// Twist's own official story: photo / video / text, up to 4 products, optional button.
  Future<void> addPlatformStory({String caption = '', MapEntry<String, List<int>>? file, String? bg, List<int> productIds = const [], String? ctaHref, String? ctaLabel, int hours = 24, bool video = false}) async {
    await _api.postFiles(
      '/admin/stories/platform',
      field: 'file',
      files: file == null ? const [] : [file],
      timeout: Duration(seconds: video ? 300 : 120),
      fields: {
        'caption': caption,
        if (bg != null) 'bg': bg,
        'hours': '$hours',
        'productIds': '[${productIds.join(',')}]',
        if (ctaHref != null && ctaHref.isNotEmpty) 'ctaHref': ctaHref,
        if (ctaHref != null && ctaHref.isNotEmpty && ctaLabel != null) 'ctaLabel': ctaLabel,
      },
    );
  }

  /// Let one shop post stories (or stop it).
  Future<void> setStoryStore(String slug, bool enabled) async {
    await _api.put('/admin/stories/stores/$slug', {'enabled': enabled});
  }

  Future<void> setAllStoryStores(bool enabled) async {
    await _api.put('/admin/stories/stores', {'enabled': enabled});
  }

  Future<void> deleteStory(int id) async {
    await _api.delete('/admin/stories/$id');
  }

  /// A simple store-wide discount campaign, saved as a draft so it can be reviewed before it goes live.
  Future<void> deleteCampaign(int id) => _api.delete('/admin/sale-campaigns/$id');

  /// kind 'discount' (percent off everything) or 'shipping' (free delivery above [minSubtotal]).
  Future<void> createSimpleCampaign({required String name, required int percent, required int days, String headline = '', String kind = 'discount', int minSubtotal = 0}) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _api.post('/admin/sale-campaigns', {
      'kind': kind,
      'name': name,
      if (kind == 'shipping') 'minSubtotal': minSubtotal,
      if (kind == 'discount') 'percent': percent,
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

  /// Save one tool's numbers / switch (`referral`, `cashback`, `hourDeal`, `dormant`, `rooms`). Returns the fresh view.
  Future<Map<String, dynamic>> saveGrowthSection(String section, Map<String, dynamic> body) async => _map(await _api.put('/admin/growth-tools/$section', body));

  Future<Map<String, dynamic>> startHourDeal() async => _map(await _api.post('/admin/growth-tools/hour-deal/start', {}));

  Future<Map<String, dynamic>> stopHourDeal() async => _map(await _api.post('/admin/growth-tools/hour-deal/stop', {}));

  Future<int> runDormantNow() async {
    final r = _map(await _api.post('/admin/growth-tools/dormant/run', {}));
    final v = r['sent'];
    return v is num ? v.toInt() : 0;
  }

  Future<List<Map<String, dynamic>>> growthInvites() async => _list(_map(await _api.get('/admin/growth-tools/invites'))['items']);

  Future<void> voidGrowthInvite(int id) async {
    await _api.post('/admin/growth-tools/invites/$id/void', {});
  }

  // ---- cashier link (per shop)
  Future<Map<String, dynamic>> cashierOverview() async => _map(await _api.get('/admin/cashier-sync'));

  Future<Map<String, dynamic>> setCashierRollout(bool on) async => _map(await _api.put('/admin/cashier-sync', {'enabled': on}));

  Future<Map<String, dynamic>> saveCashierLink(String slug, Map<String, dynamic> body) async => _map(await _api.put('/admin/cashier-sync/stores/$slug', body));

  Future<Map<String, dynamic>> cashierTools(String slug) async => _map(await _api.get('/admin/cashier-sync/stores/$slug/tools'));

  Future<Map<String, dynamic>> cashierLogDetails(String slug, int id) async => _map(await _api.get('/admin/cashier-sync/stores/$slug/log/$id'));

  /// A new API key (shown once). Replaces the old one.
  Future<String> createCashierKey(String slug) async => '${_map(await _api.post('/admin/cashier-sync/stores/$slug/key', {}))['key'] ?? ''}';

  Future<void> revokeCashierKey(String slug) async {
    await _api.delete('/admin/cashier-sync/stores/$slug/key');
  }

  Future<void> extendCashier(String slug, {required int months, int amount = 0, String note = ''}) async {
    await _api.post('/admin/cashier-sync/stores/$slug/extend', {'months': months, 'amount': amount, 'note': note});
  }

  Future<Map<String, dynamic>> visualSearchStatus() async => _map(await _api.get('/admin/visual'));

  Future<void> setVisualSearch(bool on) async {
    await _api.put('/admin/visual', {'enabled': on});
  }

  // ---- WhatsApp
  Future<Map<String, dynamic>> waSettingsMap() async => _map(await _api.get('/admin/whatsapp'));

  /// Settings (index 0) and usage (index 1) as maps, for the WhatsApp screen.
  Future<Map<String, dynamic>> waSettings() => waSettingsMap();

  Future<Map<String, dynamic>> waUsage(int days) async => _map(await _api.get('/admin/whatsapp/usage', query: {'days': '$days'}));

  /// Come-back offers: sent, used, revenue (last [days] days).
  Future<Map<String, dynamic>> recoveryStats({int days = 30}) async => _map(await _api.get('/admin/visitors/recovery-stats?days=$days'));

  /// Save the per-message prices typed from Meta's invoice (USD) + the dollar rate, and return the fresh usage.
  Future<Map<String, dynamic>> waSaveRates(Map<String, dynamic> body, {int days = 30}) async => _map(await _api.put('/admin/whatsapp/rates?days=$days', body));

  Future<void> waTest(String to) => _api.post('/admin/whatsapp/test', {'to': to});
}
