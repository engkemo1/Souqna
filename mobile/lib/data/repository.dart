import '../api/api_client.dart';
import '../models/market.dart';
import '../models/media.dart';
import '../models/order.dart';
import '../models/promo.dart';
import '../models/owner.dart';
import '../models/owner_catalog.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../models/story.dart';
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

  /// Stories of Twist and of the shops (photo and text slides).
  Future<List<StoryGroup>> stories() async {
    final j = _map(await _api.get('/stories'));
    return _list(j['items']).map(StoryGroup.tryFromJson).whereType<StoryGroup>().toList();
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

  /// One courier fee for a whole basket that may hold several stores (same call the website's checkout makes).
  Future<DeliveryFee> marketDeliveryFee({
    required String governorate,
    required String city,
    String? phone,
    String shipments = 'together', // or 'split': one shipment per delivery time
    required List<Map<String, dynamic>> stores,
  }) async {
    final body = <String, dynamic>{
      'governorate': governorate,
      'city': city,
      'shipments': shipments,
      'stores': stores,
      if (phone != null && phone.isNotEmpty) 'phone': phone,
    };
    return DeliveryFee.fromJson(_map(await _api.post('/marketplace/delivery-fee', body)));
  }

  /// Delivery areas the courier price list knows: [{governorate, city}], for the checkout's quick picks.
  Future<List<Map<String, dynamic>>> deliveryAreas() async {
    final j = _map(await _api.get('/marketplace/delivery-areas'));
    return _list(j['areas']);
  }

  /// Places one order per store in a single request (POST /marketplace/orders).
  Future<List<PlacedOrder>> placeMarketOrder(Map<String, dynamic> body) async {
    final j = _map(await _api.post('/marketplace/orders', body));
    return _list(j['orders']).map(PlacedOrder.fromJson).toList();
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

  /// Store owner's notification list (what the phone was told) and its read mark.
  Future<Map<String, dynamic>> ownerInbox() async => _map(await _api.get('/push/inbox'));
  Future<void> ownerInboxRead() async {
    await _api.post('/push/inbox/read', {});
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

  /// A new shop signs up (phone + password + shop name). Hidden from shoppers until Twist approves it.
  Future<OwnerSession> registerStore(Map<String, dynamic> body) async {
    return OwnerSession.fromJson(_map(await _api.post('/auth/register', body)));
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

  // ---- shopper account ----
  Future<Map<String, dynamic>> buyerLogin(String phone, String password) async =>
      _map(await _api.post('/buyer/login', {'phone': phone, 'password': password}));

  Future<Map<String, dynamic>> buyerRegister(String name, String phone, String password) async =>
      _map(await _api.post('/buyer/register', {'name': name, 'phone': phone, 'password': password}));

  /// Which extra sign-in routes the server has: `{whatsapp: bool, google: <web client id>|null}`.
  Future<Map<String, dynamic>> buyerAuthOptions() async => _map(await _api.get('/buyer/otp/available'));

  /// Sends a 6-digit code on WhatsApp. Returns `{sent, isNew, resendIn}`.
  Future<Map<String, dynamic>> buyerOtpSend(String phone) async => _map(await _api.post('/buyer/otp/send', {'phone': phone}));

  /// Checks the code. Returns the session, or `{needName: true}` for a new number (send the name and the same code again).
  Future<Map<String, dynamic>> buyerOtpVerify(String phone, String code, {String? name}) async =>
      _map(await _api.post('/buyer/otp/verify', {'phone': phone, 'code': code, if (name != null && name.isNotEmpty) 'name': name}));

  Future<Map<String, dynamic>> buyerGoogle(String idToken) async => _map(await _api.post('/buyer/google', {'credential': idToken}));

  Future<Map<String, dynamic>> buyerMe() async => _map(_map(await _api.get('/buyer/me'))['buyer']);

  Future<void> buyerRename(String name) async {
    await _api.put('/buyer/me', {'name': name});
  }

  Future<void> buyerLogoutAll() async {
    await _api.post('/buyer/logout-all');
  }

  /// The shop's own profile and settings (`/owner/store`).
  Future<Map<String, dynamic>> ownerStore() async {
    final j = _map(await _api.get('/owner/store'));
    return _map(j['store']);
  }

  /// Saves the storefront colours. Returns the server's report (contrast fixes it applied).
  Future<List<Map<String, dynamic>>> saveOwnerTheme(Map<String, String> colors) async {
    final j = _map(await _api.put('/owner/store/theme', colors));
    return _list(j['report']);
  }

  /// slot = logo | cover. Returns the new media (`media`) the server saved.
  Future<Map<String, dynamic>> uploadStoreImage(String slot, String filename, List<int> bytes) async =>
      _map(await _api.postFile('/owner/store/$slot', field: 'file', bytes: bytes, filename: filename));

  Future<void> deleteStoreImage(String slot) async {
    await _api.delete('/owner/store/$slot');
  }

  Future<void> saveOwnerStore(Map<String, dynamic> body) async {
    await _api.put('/owner/store', body);
  }

  /// «توصيل النهاردة»: switch same-day delivery on for today (it expires by itself).
  Future<void> setSameDay(bool on, {String? until}) async {
    await _api.put('/owner/store/same-day', {'on': on, if (until != null) 'until': until});
  }

  Future<OwnerOrdersPage> ownerOrders({String? status, String term = '', int page = 1}) async {
    final query = <String, String>{'page': '$page', 'limit': '20', if (term.isNotEmpty) 'q': term};
    if (status != null && status != 'all') query['status'] = status;
    final j = _map(await _api.get('/owner/orders', query: query));
    return OwnerOrdersPage.fromJson(j);
  }

  Future<OwnerOrderDetail> ownerOrder(int id) async {
    final j = _map(await _api.get('/owner/orders/$id'));
    return OwnerOrderDetail.fromJson(_map(j['order']));
  }

  /// Records a return. With `dryRun` nothing is saved and the answer holds the refund estimate (`refund`).
  Future<Map<String, dynamic>> returnOrderItems(int id, Map<int, int> qtys, {bool restock = true, bool dryRun = false}) async {
    return _map(await _api.post('/owner/orders/$id/returns', {
      'items': [for (final e in qtys.entries) if (e.value > 0) {'itemId': e.key, 'qty': e.value}],
      'restock': restock,
      'dryRun': dryRun,
    }));
  }

  /// Lowers quantities (0 = remove the line) on an order that has not shipped. Answer holds the new `total`.
  Future<Map<String, dynamic>> editOrderLines(int id, Map<int, int> qtys) async {
    return _map(await _api.patch('/owner/orders/$id/items', {
      'items': [for (final e in qtys.entries) {'id': e.key, 'qty': e.value}],
    }));
  }

  /// Hands the delivery of the order to the platform's couriers.
  Future<void> handOffOrder(int id) async {
    await _api.post('/owner/orders/$id/handoff', {});
  }

  /// Which branch will prepare / hand over the order ('' = none).
  Future<void> setOrderBranch(int id, String branch) async {
    await _api.patch('/owner/orders/$id/branch', {'branch': branch});
  }

  /// The PATCH answer is not needed by the UI, so callers reload the order afterwards.
  Future<void> setOrderStatus(int id, String status, {String? note}) async {
    await _api.patch('/owner/orders/$id/status', {
      'status': status,
      if (note != null && note.isNotEmpty) 'note': note,
    });
  }

  // ---------- owner: products, reviews, customers ----------

  Future<OwnerProductsPage> ownerProducts({String? term, String? status, String? stock, int page = 1}) async {
    final query = <String, String>{'page': '$page', 'limit': '24'};
    if (term != null && term.isNotEmpty) query['q'] = term;
    if (status != null && status != 'all') query['status'] = status;
    if (stock != null && stock.isNotEmpty) query['stock'] = stock;
    return OwnerProductsPage.fromJson(_map(await _api.get('/owner/products', query: query)));
  }

  /// Products from the signed-in shopper's delivered orders that can still be bought.
  Future<List<ProductCard>> buyAgain() async {
    final j = _map(await _api.get('/buyer/buy-again'));
    return _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList();
  }

  /// The prize wheel's public settings: `{enabled, needsLogin, prizes: [{key, label, conditions}]}`.
  Future<Map<String, dynamic>> wheelConfig() async => _map(await _api.get('/wheel'));

  /// One spin (`POST /wheel/spin`). Signed-in shoppers are matched by their account, so `phone` may be empty.
  Future<Map<String, dynamic>> wheelSpin(String phone) async => _map(await _api.post('/wheel/spin', {'phone': phone}));

  /// Starter messages for Twila (editable from the admin): `GET /stylist/prompts` → `{chips: [{ar, en}]}`.
  Future<List<String>> stylistChips() async {
    try {
      final j = _map(await _api.get('/stylist/prompts'));
      return [for (final c in (j['chips'] is List ? j['chips'] as List : const []) ) if (c is Map && (c['ar'] ?? '').toString().isNotEmpty) c['ar'].toString()].take(6).toList();
    } catch (_) {
      return const [];
    }
  }

  /// One Twila turn (`POST /stylist`): the chat so far plus the server-side session she gave back last time.
  Future<Map<String, dynamic>> stylist(List<Map<String, String>> messages, {Map<String, dynamic>? session, Map<String, dynamic>? answers}) async =>
      _map(await _api.post('/stylist', {
        'messages': messages,
        if (session != null) 'session': session,
        if (answers != null) 'answers': answers,
        'lang': 'ar',
      }));

  /// Shopper notifications (`/buyer/notifications`), newest first.
  /// Twist-wide free-delivery threshold (EGP), or null when there is none right now.
  Future<num?> freeShippingOver() async {
    final j = _map(await _api.get('/marketplace/free-shipping'));
    final over = j['over'];
    return (j['enabled'] == true && over is num && over > 0) ? over : null;
  }

  Future<List<Map<String, dynamic>>> buyerNotifications() async {
    final j = _map(await _api.get('/buyer/notifications'));
    final list = j['items'];
    if (list is! List) return const [];
    return [for (final n in list) if (n is Map) Map<String, dynamic>.from(n)];
  }

  Future<void> buyerNotificationsRead() async {
    await _api.post('/buyer/notifications/read');
  }

  /// Uploads product photos (`POST /owner/media`) and returns the new media ids.
  /// [kind] 'banner' keeps a wide picture as it is (the default 'product' cuts a product out on a clean background).
  Future<List<int>> uploadOwnerPhotos(List<MapEntry<String, List<int>>> files, {String? kind}) async {
    final j = _map(await _api.postFiles(kind == null ? '/owner/media' : '/owner/media?kind=$kind', field: 'files', files: files));
    final list = j['media'];
    if (list is! List) return const [];
    return [for (final m in list) if (m is Map && m['id'] is num) (m['id'] as num).toInt()];
  }

  /// action: discount (percent, optional endsAt ms) | clear_discount | status (active|draft). Returns the server answer (`done`, `skipped`).
  Future<Map<String, dynamic>> bulkOwnerProducts(List<int> ids, String action, {int? percent, int? endsAt, String? status}) async =>
      _map(await _api.post('/owner/products/bulk', {'ids': ids, 'action': action, if (percent != null) 'percent': percent, if (endsAt != null) 'endsAt': endsAt, if (status != null) 'status': status}));

  /// Creates a product (`POST /owner/products`).
  Future<void> createOwnerProduct(Map<String, dynamic> body) async {
    await _api.post('/owner/products', body);
  }

  /// Quick edit: any of price, stock, status ('active' | 'draft').
  Future<void> updateOwnerProduct(int id, Map<String, dynamic> changes) async {
    await _api.patch('/owner/products/$id', changes);
  }

  /// The full product as the owner editor sees it (`GET /owner/products/:id`).
  Future<Map<String, dynamic>> ownerProductFull(int id) async {
    final j = _map(await _api.get('/owner/products/$id'));
    return j['product'] is Map ? Map<String, dynamic>.from(j['product'] as Map) : <String, dynamic>{};
  }

  /// Saves the whole product (`PUT /owner/products/:id`).
  Future<void> saveOwnerProductFull(int id, Map<String, dynamic> body) async {
    await _api.put('/owner/products/$id', body);
  }

  /// Audiences and product types the editor offers (`GET /owner/product-types`).
  Future<Map<String, dynamic>> ownerProductTypes() async => _map(await _api.get('/owner/product-types'));

  /// "Delete" in the owner's eyes: the server archives it (status archived), nothing is lost.
  Future<void> archiveOwnerProduct(int id) async {
    await _api.delete('/owner/products/$id');
  }

  Future<List<Map<String, dynamic>>> ownerServices() async => _list(_map(await _api.get('/owner/services'))['items']);

  Future<void> requestPhotoshoot({required String plan, int? items, String? date, String? phone, String? notes}) async {
    await _api.post('/owner/services', {
      'plan': plan,
      if (items != null) 'items_count': items,
      if (date != null && date.isNotEmpty) 'preferred_date': date,
      if (phone != null && phone.isNotEmpty) 'phone': phone,
      if (notes != null && notes.isNotEmpty) 'notes': notes,
    });
  }

  /// what: 'banner' or 'cover'.
  Future<void> requestDesign({required String what, String? notes}) async {
    await _api.post('/owner/services/design', {'what': what, if (notes != null && notes.isNotEmpty) 'notes': notes});
  }

  Future<List<Map<String, dynamic>>> ownerCategories() async => _list(_map(await _api.get('/owner/categories'))['items']);

  Future<void> saveOwnerCategory({int? id, required String name, int? parentId}) async {
    final body = {'name_ar': name, 'name_en': name, if (parentId != null) 'parent_id': parentId};
    if (id == null) {
      await _api.post('/owner/categories', body);
    } else {
      await _api.put('/owner/categories/$id', body);
    }
  }

  Future<void> deleteOwnerCategory(int id) async {
    await _api.delete('/owner/categories/$id');
  }

  Future<Map<String, dynamic>> ownerStories() async => _map(await _api.get('/owner/stories'));

  /// A new story: caption and/or one photo (`POST /owner/stories`).
  Future<void> addOwnerStory({String caption = '', MapEntry<String, List<int>>? photo}) async {
    await _api.postFiles('/owner/stories', field: 'file', files: photo == null ? const [] : [photo], fields: {'caption': caption, 'productIds': '[]'});
  }

  Future<void> deleteOwnerStory(int id) async {
    await _api.delete('/owner/stories/$id');
  }

  Future<List<Map<String, dynamic>>> ownerBanners() async => _list(_map(await _api.get('/owner/banners'))['items']);

  Future<void> createOwnerBanner(Map<String, dynamic> body) async {
    await _api.post('/owner/banners', body);
  }

  Future<void> setOwnerBannerActive(Map<String, dynamic> banner, bool on) async {
    // the server saves the whole banner, so send the current values back with the new switch
    String t(String k) => (banner[k] is Map ? ((banner[k] as Map)['ar'] ?? '') : '').toString();
    String e(String k) => (banner[k] is Map ? ((banner[k] as Map)['en'] ?? '') : '').toString();
    int? mid(String k) => banner[k] is Map && (banner[k] as Map)['id'] is num ? ((banner[k] as Map)['id'] as num).toInt() : null;
    await _api.put('/owner/banners/${banner['id']}', {
      'media_id': mid('image'),
      'mobile_media_id': mid('mobileImage'),
      'eyebrow_ar': t('eyebrow'), 'eyebrow_en': e('eyebrow'),
      'title_ar': t('title'), 'title_en': e('title'),
      'subtitle_ar': t('subtitle'), 'subtitle_en': e('subtitle'),
      'cta_ar': t('cta'), 'cta_en': e('cta'),
      'link': (banner['link'] ?? '/shop').toString(),
      'align': banner['align'] ?? 'start',
      'tone': banner['tone'] ?? 'dark',
      'mirror_rtl': banner['mirrorRtl'] == true,
      'fit': banner['fit'] ?? 'contain',
      'focus': banner['focus'] ?? 'center',
      'height': banner['height'] ?? 'normal',
      'text_color': (banner['textColor'] ?? '').toString(),
      'font': (banner['font'] ?? '').toString(),
      'active': on,
    });
  }

  /// Creates ([id] null) or fully saves a banner; [body] uses the server's snake_case fields.
  Future<void> saveOwnerBanner(Map<String, dynamic> body, {int? id}) async {
    if (id == null) {
      await _api.post('/owner/banners', body);
    } else {
      await _api.put('/owner/banners/$id', body);
    }
  }

  Future<void> reorderOwnerBanners(List<int> ids) async {
    await _api.put('/owner/banners-order', {'ids': ids});
  }

  Future<void> deleteOwnerBanner(int id) async {
    await _api.delete('/owner/banners/$id');
  }

  /// Applies or removes a discount on many products at once (`POST /owner/products/bulk`). Returns how many were changed.
  Future<int> bulkDiscount(List<int> ids, {int? percent, int? days}) async {
    final body = <String, dynamic>{
      'ids': ids,
      'action': percent == null ? 'clear_discount' : 'discount',
      if (percent != null) 'percent': percent,
      if (percent != null && days != null) 'endsAt': DateTime.now().millisecondsSinceEpoch + days * 86400000,
    };
    final j = _map(await _api.post('/owner/products/bulk', body));
    return j['done'] is num ? (j['done'] as num).toInt() : 0;
  }

  /// Store analytics for the last [range] days (7, 30 or 90).
  Future<Map<String, dynamic>> ownerAnalytics({int range = 30}) async => _map(await _api.get('/owner/analytics', query: {'range': '$range'}));

  /// Smart offers (promotions engine) - generic call under `/owner/promotions`.
  Future<dynamic> ownerPromo(String method, String path, {Object? body, Map<String, String>? query}) {
    final p = '/owner/promotions$path';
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

  Future<List<Map<String, dynamic>>> ownerOffers() async => _list(_map(await _api.get('/owner/offers'))['items']);

  Future<void> createOwnerOffer(Map<String, dynamic> body) async {
    await _api.post('/owner/offers', body);
  }

  Future<void> updateOwnerOffer(int id, Map<String, dynamic> body) async {
    await _api.put('/owner/offers/$id', body);
  }

  Future<void> setOwnerOfferActive(int id, bool on) async {
    await _api.patch('/owner/offers/$id', {'active': on});
  }

  Future<void> deleteOwnerOffer(int id) async {
    await _api.delete('/owner/offers/$id');
  }

  Future<List<OwnerReview>> ownerReviews() async {
    final j = _map(await _api.get('/owner/reviews'));
    return _list(j['items']).map(OwnerReview.fromJson).toList();
  }

  /// Answer a review (empty text removes the answer) and/or hide / show it.
  Future<void> updateOwnerReview(int id, {String? reply, String? status}) async {
    await _api.patch('/owner/reviews/$id', {
      if (reply != null) 'reply': reply,
      if (status != null) 'status': status,
    });
  }

  Future<OwnerCustomersPage> ownerCustomers({String? term, String sort = 'recent'}) async {
    final query = <String, String>{'limit': '60', 'sort': sort};
    if (term != null && term.isNotEmpty) query['q'] = term;
    return OwnerCustomersPage.fromJson(_map(await _api.get('/owner/customers', query: query)));
  }

  Future<OwnerCustomerDetail> ownerCustomer(int id) async =>
      OwnerCustomerDetail.fromJson(_map(await _api.get('/owner/customers/$id')));
}
