import '../api/api_client.dart';
import '../models/market.dart';
import '../models/media.dart';
import '../models/order.dart';
import '../models/promo.dart';
import '../models/owner.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../models/tracking.dart';
import '../models/visual.dart';

Map<String, dynamic> _map(Object? v) =>
    v is Map<String, dynamic> ? v : <String, dynamic>{};

List<Map<String, dynamic>> _list(Object? v) =>
    v is List ? v.whereType<Map<String, dynamic>>().toList() : <Map<String, dynamic>>[];

/// A page of product cards.
class ProductPage {
  const ProductPage({required this.items, required this.total, required this.page, required this.pages});

  final List<ProductCard> items;
  final int total;
  final int page;
  final int pages;
}

/// Single entry point for every API call. Screens never build URLs themselves.
class Repository {
  Repository(this._api);

  final ApiClient _api;

  // ---------- shopper ----------

  Future<List<Store>> marketplaceStores() async {
    final j = _map(await _api.get('/marketplace'));
    return _list(j['stores']).map(Store.tryFromJson).whereType<Store>().toList();
  }

  /// Home page: stores, departments and the product shelves in one call.
  Future<MarketHome> marketHome() async {
    final j = _map(await _api.get('/marketplace', query: {'q': '', 'category': 'all', 'sort': 'featured'}));
    return MarketHome.fromJson(j);
  }

  /// The running «عرض الساعة», or null.
  Future<HourDeal?> hourDeal() async {
    final j = _map(await _api.get('/growth/hour-deal'));
    return HourDeal.tryFromJson(j['deal']);
  }

  /// Admin-managed banners of the home page: the ads section.
  Future<List<AdBanner>> homepageAds() async {
    final j = _map(await _api.get('/homepage-ads'));
    return _list(j['items']).map(AdBanner.tryFromJson).whereType<AdBanner>().toList();
  }

  /// Admin-managed featured banners for a placement such as `market_top`.
  Future<List<AdBanner>> featured(String placement) async {
    final j = _map(await _api.get('/featured', query: {'placement': placement, 'device': 'mobile'}));
    return _list(j['items']).map(AdBanner.tryFromJson).whereType<AdBanner>().toList();
  }

  /// «تصميم خاص»: a custom-made clothing request. Returns the request number.
  Future<String> sendCustomRequest(Map<String, dynamic> body) async {
    final j = _map(await _api.post('/custom-requests', body));
    return (j['number'] ?? '').toString();
  }

  /// «مش لاقيها؟ نوفرهالك»: ask Twist to source an item. Returns the request number.
  Future<String> sendSourcing(Map<String, String> fields, {List<int>? photo}) async {
    final j = _map(photo == null
        ? await _api.postForm('/sourcing', fields)
        : await _api.postFile('/sourcing', field: 'photo', bytes: photo, filename: 'item.jpg', fields: fields));
    return (j['number'] ?? '').toString();
  }

  /// Find an order by its number and the phone used for it. Returns its private tracking token.
  Future<String> lookupOrderToken(String number, String phone) async {
    final j = _map(await _api.post('/track/lookup', {'number': number, 'phone': phone}));
    return TrackedOrder.fromJson(_map(j['order'])).token;
  }

  /// A photo for each department (slug -> image URL), used for the round pictures.
  Future<Map<String, String>> departmentCovers() async {
    final j = _map(await _api.get('/departments/covers'));
    final out = <String, String>{};
    final covers = j['covers'];
    if (covers is Map) {
      covers.forEach((key, value) {
        final url = MediaImage.fromJson(value)?.url(preferred: 'thumb');
        if (url != null) out[key.toString()] = url;
      });
    }
    return out;
  }

  /// Search across every shop (or one department / one shop).
  Future<ProductPage> search({
    String query = '',
    String? department,
    String? store,
    bool sale = false,
    String sort = 'relevance',
    int page = 1,
    Map<String, String> filters = const {},
  }) async {
    final q = <String, String>{'page': '$page', 'limit': '24', 'sort': sort, ...filters};
    if (query.isNotEmpty) q['q'] = query;
    if (department != null && department.isNotEmpty) q['department'] = department;
    if (store != null && store.isNotEmpty) q['store'] = store;
    if (sale) q['sale'] = '1';
    final j = _map(await _api.get('/search', query: q));
    return ProductPage(
      items: _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList(),
      total: intOf(j['total']),
      page: intOf(j['page']),
      pages: intOf(j['pages']).clamp(1, 1 << 30).toInt(),
    );
  }

  /// Finds products that look like a photo. The server already filters out weak matches.
  Future<VisualResult> visualSearch(List<int> bytes, String filename) async {
    final j = _map(await _api.postFile('/visual-search', field: 'file', bytes: bytes, filename: filename));
    return VisualResult.fromJson(j);
  }

  Future<StoreHome> storeHome(String slug) async {
    final j = _map(await _api.get('/stores/$slug'));
    final store = Store.tryFromJson(_map(j['store']));
    if (store == null) throw ApiException(404, 'not_found', 'المحل ده مش متاح حالياً.');
    final categories = _list(j['categories']).map(StoreCategory.tryFromJson).whereType<StoreCategory>().toList();
    return StoreHome(store: store, categories: categories);
  }

  Future<ProductPage> products(
    String slug, {
    int page = 1,
    String sort = 'featured',
    String? category,
    String? search,
  }) async {
    final query = <String, String>{'page': '$page', 'limit': '24', 'sort': sort};
    if (category != null && category.isNotEmpty) query['category'] = category;
    if (search != null && search.isNotEmpty) query['q'] = search;
    final j = _map(await _api.get('/stores/$slug/products', query: query));
    return ProductPage(
      items: _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList(),
      total: intOf(j['total']),
      page: intOf(j['page']),
      pages: intOf(j['pages']).clamp(1, 1 << 30).toInt(),
    );
  }

  Future<ProductDetail> product(String storeSlug, String productSlug) async {
    final j = _map(await _api.get('/stores/$storeSlug/products/$productSlug'));
    final related = (j['related'] is List ? j['related'] as List : const [])
        .whereType<Map>()
        .map((e) => ProductCard.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    return ProductDetail.fromJson(_map(j['product']), related: related);
  }

  Future<ReviewSummary> reviews(String storeSlug, String productSlug) async =>
      ReviewSummary.fromJson(_map(await _api.get('/stores/$storeSlug/products/$productSlug/reviews')));

  Future<Quote> quote(String slug, List<Map<String, dynamic>> items, {String? coupon}) async {
    final body = <String, dynamic>{'items': items};
    if (coupon != null && coupon.isNotEmpty) body['coupon'] = coupon;
    return Quote.fromJson(_map(await _api.post('/stores/$slug/quote', body)));
  }

  Future<PlacedOrder> placeOrder(String slug, Map<String, dynamic> body) async {
    final j = _map(await _api.post('/stores/$slug/orders', body));
    return PlacedOrder.fromJson(_map(j['order']));
  }

  /// Public tracking by the private token given at checkout. No login needed.
  Future<TrackedOrder> trackOrder(String token) async {
    final j = _map(await _api.get('/track/$token'));
    return TrackedOrder.fromJson(_map(j['order']));
  }

  /// Several orders at once for "طلباتي". Tokens the server does not know are simply missing from the answer.
  Future<List<TrackedOrder>> trackBatch(List<String> tokens) async {
    final j = _map(await _api.post('/track/batch', {'tokens': tokens}));
    return _list(j['orders']).map(TrackedOrder.fromJson).toList();
  }

  /// Store owner's device token (signed in). New-order alerts go to this device.
  Future<void> registerOwnerPush(String token) async {
    await _api.post('/push/fcm/owner', {'token': token});
  }

  /// Shopper's device token plus the private tokens of the orders placed on this device.
  Future<void> registerShopperPush(String token, List<String> trackTokens) async {
    await _api.post('/push/fcm/shopper', {'token': token, 'trackTokens': trackTokens});
  }

  /// The shopper cancels their own order. Returns the refreshed tracking view.
  Future<TrackedOrder> cancelOrder(String token) async {
    final j = _map(await _api.post('/track/$token/cancel', <String, dynamic>{}));
    return TrackedOrder.fromJson(_map(j['order']));
  }

  // ---------- owner ----------

  Future<OwnerSession> login(String email, String password) async {
    final j = _map(await _api.post('/auth/login', {'email': email, 'password': password}));
    return OwnerSession.fromJson(j);
  }

  Future<OwnerSession> me() async {
    return OwnerSession.fromJson(_map(await _api.get('/auth/me')));
  }

  /// Returns the new token (the old one is revoked by the server).
  Future<String> changePassword(String current, String next) async {
    final j = _map(await _api.post('/auth/change-password', {'current': current, 'password': next}));
    return (j['token'] ?? '').toString();
  }

  Future<OwnerOverview> overview({int range = 7}) async {
    final j = _map(await _api.get('/owner/overview', query: {'range': '$range'}));
    return OwnerOverview.fromJson(j);
  }

  Future<OwnerOrdersPage> ownerOrders({String? status, int page = 1}) async {
    final query = <String, String>{'page': '$page', 'limit': '20'};
    if (status != null && status != 'all') query['status'] = status;
    final j = _map(await _api.get('/owner/orders', query: query));
    return OwnerOrdersPage.fromJson(j);
  }

  Future<OwnerOrderDetail> ownerOrder(int id) async {
    final j = _map(await _api.get('/owner/orders/$id'));
    return OwnerOrderDetail.fromJson(_map(j['order']));
  }

  /// The PATCH answer is not needed by the UI, so callers reload the order afterwards.
  Future<void> setOrderStatus(int id, String status, {String? note}) async {
    await _api.patch('/owner/orders/$id/status', {
      'status': status,
      if (note != null && note.isNotEmpty) 'note': note,
    });
  }
}
