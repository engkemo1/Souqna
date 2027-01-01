import 'dart:async';

import '../api/api_client.dart';
import '../models/bride.dart';
import '../models/address.dart';
import '../models/bilingual.dart';
import '../models/growth.dart';
import '../models/market.dart';
import '../models/media.dart';
import '../models/order.dart';
import '../models/promo.dart';
import '../models/owner.dart';
import '../models/owner_catalog.dart';
import '../models/product.dart';
import '../models/search.dart';
import '../models/store.dart';
import '../models/story.dart';
import '../models/street.dart';
import '../models/tracking.dart';
import '../models/visual.dart';
import '../util/friends.dart';
import '../util/home_cache.dart';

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

  final _kept = <String, ({DateTime until, Future<dynamic> answer})>{};

  /// A public page of data that several screens ask for, or that the shopper comes back to: answered from memory for [keep],
  /// and two screens asking at the same moment share one request. Prices and stock are checked again by the server at checkout.
  Future<Map<String, dynamic>> _keptGet(String path, {Map<String, String>? query, Duration keep = const Duration(minutes: 2)}) {
    final key = '$path?${query ?? ''}';
    final now = DateTime.now();
    final hit = _kept[key];
    if (hit != null && hit.until.isAfter(now)) return hit.answer.then(_map);
    if (_kept.length >= 60) {
      _kept.removeWhere((_, v) => !v.until.isAfter(now));
      if (_kept.length >= 60) _kept.remove(_kept.keys.first);
    }
    final answer = _api.get(path, query: query);
    _kept[key] = (until: now.add(keep), answer: answer);
    answer.then<void>((_) {}, onError: (Object _) {
      if (identical(_kept[key]?.answer, answer)) _kept.remove(key); // a failure is never remembered
    });
    return answer.then(_map);
  }

  /// Pull to refresh, a new order or a review: the next request goes to the server.
  void forget() => _kept.clear();

  // ---------- shopper ----------

  Future<List<Store>> marketplaceStores() async {
    final j = await _keptGet('/marketplace');
    return _list(j['stores']).map(Store.tryFromJson).whereType<Store>().toList();
  }

  /// Home page: stores, departments and the product shelves in one call.
  Future<MarketHome> marketHome() async {
    final j = await _keptGet('/marketplace', query: {'q': '', 'category': 'all', 'sort': 'featured'});
    final home = MarketHome.fromJson(j);
    if (home.shelves.isNotEmpty) unawaited(HomeCache.save(j));
    return home;
  }

  /// The home page of the last visit (kept on the phone), or null.
  Future<MarketHome?> cachedMarketHome() async {
    final j = await HomeCache.read();
    if (j == null) return null;
    try {
      return MarketHome.fromJson(j);
    } catch (_) {
      return null; // saved by another version of the app
    }
  }

  /// Every section shoppers can open (`GET /departments`).
  Future<List<Department>> departments() async =>
      _list((await _keptGet('/departments', keep: const Duration(minutes: 10)))['departments']).map(Department.tryFromJson).whereType<Department>().toList();

  /// What the admin sets on the street of shops. Each part that does not arrive keeps its [last] value: the street always shows.
  Future<StreetInfo> streetInfo(StreetInfo last) async {
    Future<Map<String, dynamic>?> soft(Future<Map<String, dynamic>> ask) async {
      try {
        return await ask;
      } catch (_) {
        return null;
      }
    }

    final (departments, kids, campaigns) = await (
      soft(_keptGet('/departments', keep: const Duration(minutes: 10))),
      soft(_keptGet('/search', query: {'department': 'kids', 'limit': '1'}, keep: const Duration(minutes: 10))),
      soft(_api.get('/campaigns/active').then(_map)),
    ).wait;
    return StreetInfo(
      names: departments == null ? last.names : StreetInfo.namesFrom(departments['departments']),
      minProducts: departments == null ? last.minProducts : StreetInfo.minFrom(departments['min_products']),
      kids: kids != null && kids['total'] is num ? (kids['total'] as num).toInt() : last.kids,
      sale: campaigns == null ? last.sale : StreetCampaign.tryFromJson(campaigns['discount']),
      shipping: campaigns == null ? last.shipping : StreetCampaign.tryFromJson(campaigns['shipping'], shipping: true),
    );
  }

  /// Names, sections and shops for a half-typed word.
  Future<SearchSuggestions> searchSuggestions(String term) async =>
      SearchSuggestions.fromJson(_map(await _api.get('/search/suggest', query: {'q': term})));

  /// What people searched for most in the last two weeks.
  Future<List<String>> popularSearches() async {
    final items = (await _keptGet('/search/popular', keep: const Duration(minutes: 10)))['items'];
    return items is List ? items.whereType<String>().toList() : const [];
  }

  /// The search page: results plus the filters they can be narrowed by, spelling help and the matching shop.
  Future<SearchPage> searchPage({
    String query = '',
    String? department,
    bool sale = false,
    String sort = 'relevance',
    int page = 1,
    SearchFilters filters = const SearchFilters(),
    bool prefix = false,
    String kind = '',
  }) async =>
      SearchPage.fromJson(await _keptGet('/search', query: {
        'page': '$page',
        'limit': '24',
        'sort': sort,
        if (query.isNotEmpty) 'q': query,
        if (department != null && department.isNotEmpty) 'department': department,
        if (sale) 'sale': '1',
        if (prefix) 'prefix': '1',
        if (kind.isNotEmpty) 'kind': kind,
        ...filters.toQuery(),
      }));

  /// The running «عرض الساعة», or null.
  Future<HourDeal?> hourDeal() async {
    final j = _map(await _api.get('/growth/hour-deal'));
    return HourDeal.tryFromJson(j['deal']);
  }

  // ---- invite a friend, credits, looks, similar products

  Future<ReferralConfig> referralConfig() async => ReferralConfig.fromJson(_map(await _api.get('/growth/config'))['referral']);

  /// The signed-in shopper's own invite code (it never changes) and the private token that shows its rewards.
  Future<({String code, String token})> referralJoin() async {
    final j = _map(await _api.post('/growth/referral/join'));
    return (code: '${j['code'] ?? ''}', token: '${j['token'] ?? ''}');
  }

  Future<ReferralStatus> referralStatus(String token) async =>
      ReferralStatus.fromJson(_map(await _api.get('/growth/referral/status', query: {'token': token})));

  /// Records that a friend's link was opened. Returns the proof [referralClaim] needs; pass the [known] one to reuse it.
  Future<String> referralVisit(String code, String? known) async {
    final j = _map(await _api.post('/growth/referral/visit', {'code': code, if (known != null) 'vt': known}));
    return '${j['vt'] ?? ''}';
  }

  /// Takes the friend's gift. Returns the coupon, or '' when only the inviter is rewarded.
  Future<String> referralClaim(String code, String visit) async {
    final j = _map(await _api.post('/growth/referral/claim', {'code': code, 'vt': visit}));
    return '${j['code'] ?? ''}';
  }

  /// The signed-in shopper's unused personal coupons.
  Future<List<Credit>> myCredits() async =>
      _list(_map(await _api.get('/growth/my-credits'))['items']).map(Credit.tryFromJson).whereType<Credit>().toList();

  /// Today's complete outfits (empty when the admin has none).
  Future<List<DayLook>> dayLooks() async =>
      _list((await _keptGet('/look-of-day', keep: const Duration(minutes: 10)))['entries']).map(DayLook.tryFromJson).whereType<DayLook>().toList();

  /// Products from the same sections as [ids].
  Future<List<ProductCard>> similar(List<int> ids, {String? notStore}) async {
    final j = await _keptGet('/similar', query: {'ids': ids.take(10).join(','), if (notStore != null) 'notStore': notStore}, keep: const Duration(minutes: 5));
    return _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList();
  }

  /// Stories of Twist and of the shops (photo and text slides).
  Future<List<StoryGroup>> stories() async {
    final j = await _keptGet('/stories');
    return _list(j['items']).map(StoryGroup.tryFromJson).whereType<StoryGroup>().toList();
  }

  /// Admin-managed banners of the home page: the ads section.
  Future<List<AdBanner>> homepageAds() async {
    final j = await _keptGet('/homepage-ads', keep: const Duration(minutes: 5));
    return _list(j['items']).map(AdBanner.tryFromJson).whereType<AdBanner>().toList();
  }

  /// Admin-managed featured banners for a placement such as `market_top`.
  Future<List<AdBanner>> featured(String placement) async {
    final j = await _keptGet('/featured', query: {'placement': placement, 'device': 'mobile'}, keep: const Duration(minutes: 5));
    return _list(j['items']).map(AdBanner.tryFromJson).whereType<AdBanner>().toList();
  }

  /// «تصميم خاص»: a custom-made clothing request, with up to 5 photos. Returns its number and the token of its private page.
  Future<({String number, String token})> sendCustomRequest(Map<String, String> fields, {List<List<int>> photos = const []}) async {
    final j = _map(await _api.postFiles('/custom-requests', field: 'photos', files: [for (var i = 0; i < photos.length; i++) MapEntry('photo-${i + 1}.jpg', photos[i])], fields: fields));
    return (number: (j['number'] ?? '').toString(), token: (j['token'] ?? '').toString());
  }

  /// The custom requests of the signed-in shopper (empty for a guest).
  Future<List<Map<String, dynamic>>> customRequests() async => _list(_map(await _api.get('/custom-mine'))['items']);

  /// «جهاز العروسة»: her list, budget and photos. Returns the number and the token of her page.
  Future<({String number, String token})> createBride(Map<String, String> fields, {List<List<int>> photos = const []}) async {
    final j = _map(await _api.postFiles('/brides', field: 'photos', files: [for (var i = 0; i < photos.length; i++) MapEntry('photo-${i + 1}.jpg', photos[i])], fields: fields));
    return (number: (j['number'] ?? '').toString(), token: (j['token'] ?? '').toString());
  }

  Future<List<Map<String, dynamic>>> myBrides() async => _list(_map(await _api.get('/bride-mine'))['items']);
  static BrideRequest _bride(Object? j) => BrideRequest.fromJson(_map(_map(j)['request']));
  Future<BrideRequest> bride(String token) async => _bride(await _api.get('/bride/$token'));

  /// How many she wants of one choice; 0 = not this one.
  Future<BrideRequest> bridePick(String token, int option, int qty) async => _bride(await _api.post('/bride/$token/pick', {'option': option, 'qty': qty}));
  Future<BrideRequest> brideMore(String token, int item, String note) async => _bride(await _api.post('/bride/$token/items/$item/more', {'note': note}));
  Future<BrideRequest> brideConfirm(String token) async => _bride(await _api.post('/bride/$token/confirm'));
  Future<BrideRequest> brideMessage(String token, String body) async => _bride(await _api.post('/bride/$token/message', {'body': body}));
  Future<BrideRequest> brideAddItem(String token, Map<String, dynamic> item) async => _bride(await _api.post('/bride/$token/items', item));
  Future<BrideRequest> brideEditItem(String token, int id, Map<String, dynamic> body) async => _bride(await _api.patch('/bride/$token/items/$id', body));
  Future<BrideRequest> brideRemoveItem(String token, int id) async => _bride(await _api.delete('/bride/$token/items/$id'));

  /// «مش لاقيها؟ نوفرهالك»: ask Twist to source an item. Returns the request number.
  Future<({String number, String token})> sendSourcing(Map<String, String> fields, {List<List<int>> photos = const []}) async {
    final j = _map(photos.isEmpty
        ? await _api.postForm('/sourcing', fields)
        : await _api.postFiles('/sourcing', field: 'photos', files: [for (final (i, p) in photos.indexed) MapEntry('item$i.jpg', p)], fields: fields));
    return (number: (j['number'] ?? '').toString(), token: (j['token'] ?? '').toString());
  }

  /// Find an order by its number and the phone used for it. Returns its private tracking token.
  Future<String> lookupOrderToken(String number, String phone) async {
    final j = _map(await _api.post('/track/lookup', {'number': number, 'phone': phone}));
    return TrackedOrder.fromJson(_map(j['order'])).token;
  }

  /// A photo for each department (slug -> image URL), used for the round pictures.
  Future<Map<String, String>> departmentCovers() async {
    final j = await _keptGet('/departments/covers', keep: const Duration(minutes: 10));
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
    final j = await _keptGet('/search', query: q);
    return ProductPage(
      items: _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList(),
      total: intOf(j['total']),
      page: intOf(j['page']),
      pages: intOf(j['pages']).clamp(1, 1 << 30).toInt(),
    );
  }

  /// Finds products that look like a photo. The server already filters out weak matches.
  /// [box]: the part of the photo to search, as "left,top,right,bottom" fractions (empty = all of it).
  Future<VisualResult> visualSearch(List<int> bytes, String filename, {String box = ''}) async {
    final j = _map(await _api.postFile('/visual-search', field: 'file', bytes: bytes, filename: filename, fields: {if (box.isNotEmpty) 'box': box}));
    return VisualResult.fromJson(j);
  }

  /// Tells the server the photo search is about to be used, so the first answer is quick.
  Future<void> warmVisualSearch() async {
    try {
      await _api.get('/visual-search/types');
    } catch (_) {/* only a head start */}
  }

  Future<StoreHome> storeHome(String slug) async {
    final j = await _keptGet('/stores/$slug', keep: const Duration(minutes: 5));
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
    final j = await _keptGet('/stores/$slug/products', query: query);
    return ProductPage(
      items: _list(j['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList(),
      total: intOf(j['total']),
      page: intOf(j['page']),
      pages: intOf(j['pages']).clamp(1, 1 << 30).toInt(),
    );
  }

  Future<ProductDetail> product(String storeSlug, String productSlug) async {
    final j = await _keptGet('/stores/$storeSlug/products/$productSlug', keep: const Duration(minutes: 1));
    final related = (j['related'] is List ? j['related'] as List : const [])
        .whereType<Map>()
        .map((e) => ProductCard.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    return ProductDetail.fromJson(_map(j['product']), related: related);
  }

  Future<List<Map<String, dynamic>>>? _sections; // big and rarely changes: asked for once while the app is open

  /// How the details of a section's products are called («القصّة», «المناسبة»…).
  Future<List<Map<String, dynamic>>> specDefinitions(String department) async {
    try {
      final all = await (_sections ??= departmentsWithAttrs());
      return [
        for (final d in all)
          if (d['slug'] == department) ..._list(d['attrs']),
      ];
    } catch (_) {
      _sections = null; // try again with the next product
      rethrow;
    }
  }

  Future<ReviewSummary> reviews(String storeSlug, String productSlug) async =>
      ReviewSummary.fromJson(await _keptGet('/stores/$storeSlug/products/$productSlug/reviews'));

  Future<Quote> quote(String slug, List<Map<String, dynamic>> items, {String? coupon}) async {
    final body = <String, dynamic>{'items': items};
    if (coupon != null && coupon.isNotEmpty) body['coupon'] = coupon;
    return Quote.fromJson(_map(await _ask('/stores/$slug/quote', body)));
  }

  Future<PlacedOrder> placeOrder(String slug, Map<String, dynamic> body) async {
    final j = _map(await _api.post('/stores/$slug/orders', body));
    forget(); // the stock changed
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
    return DeliveryFee.fromJson(_map(await _ask('/marketplace/delivery-fee', body)));
  }

  /// Delivery areas the courier price list knows: [{governorate, city}], for the checkout's quick picks.
  /// A price the shopper is waiting on: an answer that does not come is asked for again after a few seconds, instead of leaving the checkout
  /// on «بنحسب التوصيل…» with a dead button. Only for requests that change nothing on the server.
  Future<dynamic> _ask(String path, Map<String, dynamic> body, {int tries = 4}) async {
    for (var i = 1;; i++) {
      try {
        return await _api.post(path, body).timeout(const Duration(seconds: 7));
      } on ApiException catch (e) {
        if (i >= tries || (e.statusCode >= 400 && e.statusCode < 500)) rethrow; // a real answer: asking again will not change it
      } on TimeoutException {
        if (i >= tries) throw ApiException(0, 'timeout', 'السيرفر بطيء حالياً. حاول تاني.');
      }
      await Future<void>.delayed(Duration(milliseconds: 400 * i));
    }
  }

  /// The areas with a price, and the governorates with one fixed price (when the admin set one).
  Future<({List<Map<String, dynamic>> areas, Map<String, num> governorates})> deliveryPrices() async {
    final j = _map(await _api.get('/marketplace/delivery-areas'));
    final g = j['governorates'];
    return (
      areas: _list(j['areas']),
      governorates: <String, num>{
        if (g is Map)
          for (final e in g.entries)
            if (e.value is num) '${e.key}': e.value as num,
      },
    );
  }

  Future<List<Map<String, dynamic>>> deliveryAreas() async {
    final j = _map(await _api.get('/marketplace/delivery-areas'));
    return _list(j['areas']);
  }

  /// Is the typed area a real place? null when the server could not tell (or could not be reached): never a reason to stop an order.
  Future<bool?> areaIsReal(String city, String governorate) async {
    try {
      final real = _map(await _api.post('/marketplace/check-area', {'city': city, 'governorate': governorate}))['real'];
      return real is bool ? real : null;
    } catch (_) {
      return null;
    }
  }

  /// Places one order per store in a single request (POST /marketplace/orders).
  Future<List<PlacedOrder>> placeMarketOrder(Map<String, dynamic> body) async {
    final j = _map(await _api.post('/marketplace/orders', body));
    forget(); // the stock changed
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

  /// Signing out: this phone stops getting the shop's alerts.
  Future<void> removeOwnerPush(String token) async {
    await _api.post('/push/fcm/owner/remove', {'token': token});
  }

  /// Every phone and browser signed in to this account is signed out.
  Future<void> logoutEverywhere() async {
    await _api.post('/auth/logout-all');
  }

  /// Shopper's device token plus the private tokens of the orders placed on this device.
  Future<void> registerShopperPush(String token, List<String> trackTokens) async {
    await _api.post('/push/fcm/shopper', {'token': token, 'trackTokens': trackTokens});
  }

  /// «أكّد طلبي»: the shopper really wants this order (the whole basket). Returns the refreshed tracking view.
  Future<TrackedOrder> confirmOrder(String token) async {
    final j = _map(await _api.post('/track/$token/confirm', <String, dynamic>{}));
    return TrackedOrder.fromJson(_map(j['order']));
  }

  /// The shopper's answer about a sold-out piece: [option] = take it instead, null = carry on without the piece.
  Future<TrackedOrder> answerSwap(String token, int swapId, {SwapOption? option}) async {
    final j = _map(await _api.post('/track/$token/swap', <String, dynamic>{
      'swapId': swapId,
      'action': option == null ? 'remove' : 'swap',
      if (option != null) ...{'productId': option.productId, 'variantId': option.variantId, 'expectedTotal': option.total},
    }));
    return TrackedOrder.fromJson(_map(j['order']));
  }

  /// «المقاس طلع إيه؟»: small | true | large.
  Future<void> sendFit(String token, int productId, String fit) async {
    await _api.post('/track/$token/fit', <String, dynamic>{'productId': productId, 'fit': fit});
  }

  /// The shopper cancels their own order. Returns the refreshed tracking view.
  Future<TrackedOrder> cancelOrder(String token, {String? reason}) async {
    final j = _map(await _api.post('/track/$token/cancel', <String, dynamic>{if (reason != null) 'reason': reason}));
    return TrackedOrder.fromJson(_map(j['order']));
  }

  /// The shopper reviews one item of a delivered order (optionally with photos). One review per item per order.
  /// Returns the thank-you coupon when the review carried a photo and the offer is on: {code, value, min, days}.
  Future<Map<String, dynamic>?> submitReview(
    String token, {
    required int productId,
    required int rating,
    String comment = '',
    String? fit,
    List<List<int>> photos = const [],
  }) async {
    final j = _map(await _api.postFiles(
      '/track/$token/review',
      field: 'photos',
      files: [for (var i = 0; i < photos.length; i++) MapEntry('review-${i + 1}.jpg', photos[i])],
      fields: {'productId': '$productId', 'rating': '$rating', 'comment': comment, if (fit != null) 'fit': fit},
    ));
    forget();
    final reward = j['reward'];
    return reward is Map<String, dynamic> ? reward : null;
  }

  // ---- after delivery: «عايز أبدّل أو أرجّع» ----

  Future<Map<String, dynamic>> orderReturns(String token) async => _map(await _api.get('/track/$token/returns'));

  Future<Map<String, dynamic>> askReturn(String token, {required String kind, required String reason, required String note, required String itemsJson, List<List<int>> photos = const []}) async => _map(await _api.postFiles(
        '/track/$token/returns',
        field: 'photos',
        files: [for (var i = 0; i < photos.length; i++) MapEntry('return-${i + 1}.jpg', photos[i])],
        fields: {'kind': kind, 'reason': reason, 'items': itemsJson, if (note.isNotEmpty) 'note': note},
      ));

  Future<Map<String, dynamic>> cancelReturn(String token, int id) async => _map(await _api.post('/track/$token/returns/$id/cancel'));

  // ---- «اسأل عن القطعة» ----

  Future<List<Map<String, dynamic>>> questions(String slug, String product, String askKey) async =>
      _list(_map(await _api.get('/stores/$slug/products/${Uri.encodeComponent(product)}/questions', query: {'mine': askKey}))['items']);

  Future<List<Map<String, dynamic>>> askQuestion(String slug, String product, {required String text, required String name, required String key}) async =>
      _list(_map(await _api.post('/stores/$slug/products/${Uri.encodeComponent(product)}/questions', {'text': text, if (name.isNotEmpty) 'name': name, 'key': key}))['items']);

  Future<Map<String, dynamic>> ownerQuestions(String status) async => _map(await _api.get('/owner/questions', query: {if (status.isNotEmpty) 'status': status}));
  Future<void> answerOwnerQuestion(int id, String text) async => _api.put('/owner/questions/$id', {'answer': text});

  // ---- links for friends: «رأي صحابي» and «قايمتي» ----

  Future<({String token, String key})> createPoll(List<int> products, {String name = ''}) async {
    final j = _map(await _api.post('/polls', {'productIds': products, if (name.isNotEmpty) 'name': name}));
    return (token: '${j['token'] ?? ''}', key: '${j['key'] ?? ''}');
  }

  Future<Map<String, dynamic>> poll(String token, {required String voter, String? ownerKey}) async => _map(await _api.get('/polls/$token', query: {'voter': voter}, headers: {if (ownerKey != null) 'x-owner-key': ownerKey}));
  Future<Map<String, dynamic>> votePoll(String token, {required String voter, required int productId}) async => _map(await _api.post('/polls/$token/vote', {'voter': voter, 'productId': productId}));

  /// One list per phone: sending it again keeps the same link and puts in it what is in the favourites now.
  Future<String> saveMyList(List<int> products, {required String title, String name = ''}) async {
    final mine = await FriendKeys.myList();
    final key = mine == null ? null : await FriendKeys.ownerKey(mine);
    if (mine != null && key != null) {
      try {
        await _api.put('/lists/$mine', {'productIds': products, 'title': title}, {'x-owner-key': key});
        return mine;
      } on ApiException catch (e) {
        if (e.statusCode != 403 && e.statusCode != 404) rethrow;
      }
    }
    final j = _map(await _api.post('/lists', {'productIds': products, 'title': title, if (name.isNotEmpty) 'name': name}));
    final token = '${j['token'] ?? ''}';
    await FriendKeys.own(token, '${j['key'] ?? ''}');
    await FriendKeys.setMyList(token);
    return token;
  }

  Future<({String title, String name, List<ProductCard> products})> sharedList(String token) async {
    final j = _map(await _api.get('/lists/$token'));
    return (title: '${j['title'] ?? 'قايمة'}', name: '${j['name'] ?? ''}', products: _list(j['products']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList());
  }

  /// «لبس رمضان» / «لبس العيد»: the rows of the page, all within [max] pounds when it is given.
  Future<({String name, String intro, List<int> budgets, List<({String title, String href, List<ProductCard> items})> rows})> occasion(String which, {int max = 0}) async {
    final j = await _keptGet('/occasions/$which', query: {if (max > 0) 'max': '$max'});
    return (
      name: '${j['name'] ?? ''}',
      intro: '${j['intro'] ?? ''}',
      budgets: j['budgets'] is List ? (j['budgets'] as List).whereType<num>().map((n) => n.toInt()).toList() : const <int>[],
      rows: [for (final r in _list(j['rows'])) (title: '${r['title'] ?? ''}', href: '${r['href'] ?? ''}', items: _list(r['items']).map(ProductCard.tryFromJson).whereType<ProductCard>().toList())],
    );
  }

  // ---- «قريب منك» and «لابسينها» ----

  /// How many shops have a place on the map: the page is offered only when there are a few.
  Future<int> locatedShops() async {
    final n = (await _keptGet('/near-stores', keep: const Duration(minutes: 10)))['located'];
    return n is num ? n.toInt() : 0;
  }

  Future<List<Map<String, dynamic>>> nearStores(num lat, num lng) async => _list(_map(await _api.get('/near-stores', query: {'lat': '$lat', 'lng': '$lng'}))['items']);

  Future<List<({String name, int rating, MediaImage photo, ProductCard product})>> worn() async {
    final out = <({String name, int rating, MediaImage photo, ProductCard product})>[];
    for (final x in _list((await _keptGet('/worn', keep: const Duration(minutes: 10)))['items'])) {
      final photo = MediaImage.fromJson(x['photo']);
      final product = x['product'] is Map<String, dynamic> ? ProductCard.tryFromJson(x['product'] as Map<String, dynamic>) : null;
      if (photo != null && product != null) out.add((name: '${x['name'] ?? ''}', rating: x['rating'] is num ? (x['rating'] as num).toInt().clamp(0, 5) : 0, photo: photo, product: product));
    }
    return out;
  }

  /// «احجزها وجرّبها في المحل»: the private token and the number of the reservation.
  Future<({String token, String number})> reserve(String slug, {required String name, required String phone, required int productId, int? variantId, int qty = 1, String branch = ''}) async {
    final r = _map(_map(await _api.post('/stores/$slug/reserve', {
      'name': name,
      'phone': phone,
      'items': [
        {'productId': productId, 'variantId': variantId, 'qty': qty},
      ],
      if (branch.isNotEmpty) 'branch': branch,
    }))['reservation']);
    forget(); // the stock changed
    return (token: '${r['trackToken'] ?? ''}', number: '${r['number'] ?? ''}');
  }

  /// Which pieces of the basket can be sent in two sizes.
  Future<List<Map<String, dynamic>>> tryOptions(List<Map<String, dynamic>> items, {String? phone}) async {
    final j = _map(await _api.post('/marketplace/try-options', {'items': items, if (phone != null) 'phone': phone}));
    return j['blockedUntil'] == null ? _list(j['items']) : const [];
  }

  /// The signed-in shopper's basket in a few words, for the reminder when it is left behind. Empty = nothing to remind of.
  Future<void> saveCartSnapshot(List<Map<String, dynamic>> lines) => _api.put('/buyer/cart-snapshot', {'lines': lines});

  /// The version on the store (0 = not published yet).
  Future<({int latest, int min, String url})> appRelease() async {
    final j = _map(await _api.get('/app/release'));
    int n(Object? v) => v is num ? v.toInt() : 0;
    return (latest: n(j['latest']), min: n(j['min']), url: '${j['url'] ?? ''}');
  }

  // ---------- owner ----------

  Future<OwnerSession> login(String email, String password) async {
    final j = _map(await _api.post('/auth/login', {'email': email, 'password': password}));
    return OwnerSession.fromJson(j);
  }

  /// «نسيت الباسورد»: a code to the shop owner's own WhatsApp. Returns {to: last 3 digits, resendIn}.
  Future<Map<String, dynamic>> sendOwnerReset(String email) async => _map(await _api.post('/auth/reset/send', {'email': email}));

  Future<OwnerSession> resetOwnerPassword(String email, String code, String password) async =>
      OwnerSession.fromJson(_map(await _api.post('/auth/reset', {'email': email, 'code': code, 'password': password})));

  /// «كمّل محلك»: what a new shop still lacks. Null = nothing to show.
  Future<Map<String, dynamic>?> shopSetup() async => _setup(await _api.get('/owner/setup-list'));
  Future<Map<String, dynamic>?> saveShopSetup(Map<String, dynamic> body) async => _setup(await _api.put('/owner/setup-list', body));
  static Map<String, dynamic>? _setup(Object? j) => j is Map && j['setup'] is Map ? Map<String, dynamic>.from(j['setup'] as Map) : null;

  /// The shop's join request while it waits for Twist: its details and the answer.
  Future<Map<String, dynamic>> ownerApplication() async => _map(await _api.get('/owner/application'));

  /// Completes the request; after a rejection it also sends it again.
  Future<Map<String, dynamic>> sendOwnerApplication(Map<String, dynamic> body) async => _map(await _api.put('/owner/application', body));

  /// The logo, or a photo of the shop's front, while the request waits. Returns the request.
  Future<Map<String, dynamic>> sendApplicationLogo(String filename, List<int> bytes) async =>
      _map(await _api.postFile('/owner/application/logo', field: 'file', bytes: bytes, filename: filename));

  /// A new shop signs up (phone + password + shop name). It adds nothing and shoppers do not see it until Twist approves it.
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

  Future<Map<String, dynamic>> overviewRaw({int range = 7}) async => _map(await _api.get('/owner/overview', query: {'range': '$range'}));

  Future<Map<String, dynamic>> ownerWeeklyReport({bool refresh = false}) async => _map(await _api.get('/owner/report/weekly', query: {if (refresh) 'refresh': '1'}));

  Future<Map<String, dynamic>> ownerVisualDemand() async => _map(await _api.get('/owner/visual-demand'));

  Future<Map<String, dynamic>> ownerBenchmark() async => _map(await _api.get('/owner/benchmark'));

  Future<Map<String, dynamic>> ownerStoreHealth() async => _map(await _api.get('/owner/store-health'));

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

  /// Permanently deletes the shopper's account. The shops keep their order records, no longer linked to it.
  Future<void> buyerDeleteAccount() async {
    await _api.post('/buyer/delete-account');
  }

  /// "Order again": an old order's pieces, re-priced and re-checked against today's stock.
  /// Returns `{store: {slug, name}, lines: [...], skipped: [...]}`. Only for orders linked to the signed-in account.
  Future<Map<String, dynamic>> buyerReorder(String number) async =>
      _map(await _api.post('/buyer/orders/${Uri.encodeComponent(number)}/reorder'));

  List<BuyerAddress> _addresses(Object? j) => _list(_map(j)['items']).map(BuyerAddress.fromJson).toList();

  /// The shopper's saved delivery addresses, the default one first.
  Future<List<BuyerAddress>> buyerAddresses() async => _addresses(await _api.get('/buyer/addresses'));

  /// Adds the address, or updates it when it already has an id. Returns the refreshed list.
  Future<List<BuyerAddress>> saveBuyerAddress(BuyerAddress a, {bool? makeDefault}) async {
    final body = a.toJson(isDefault: makeDefault);
    return _addresses(a.id == null ? await _api.post('/buyer/addresses', body) : await _api.put('/buyer/addresses/${a.id}', body));
  }

  Future<List<BuyerAddress>> deleteBuyerAddress(int id) async => _addresses(await _api.delete('/buyer/addresses/$id'));

  /// Shops the shopper follows.
  Future<List<({String slug, String name})>> buyerFollows() async {
    final j = _map(await _api.get('/buyer/follows'));
    return [
      for (final s in _list(j['stores']))
        if (s['slug'] is String) (slug: s['slug'] as String, name: Bilingual.fromJson(s['name']).pick()),
    ];
  }

  Future<void> setBuyerFollow(String slug, bool on) async {
    if (on) {
      await _api.post('/buyer/follows', {'slug': slug});
    } else {
      await _api.delete('/buyer/follows/$slug');
    }
  }

  /// Products the shopper asked to be alerted about (price drop / back in stock).
  Future<Set<int>> buyerWatches() async {
    final ids = _map(await _api.get('/buyer/watches'))['productIds'];
    return ids is List ? ids.whereType<num>().map((n) => n.toInt()).toSet() : <int>{};
  }

  Future<void> setBuyerWatch(int productId, bool on) async {
    if (on) {
      await _api.post('/buyer/watches', {'productId': productId});
    } else {
      await _api.delete('/buyer/watches/$productId');
    }
  }

  /// Private tracking tokens of the orders linked to the signed-in account (newest first, up to 50), whichever phone placed them.
  Future<List<String>> buyerOrderTokens() async {
    final j = _map(await _api.get('/buyer/orders'));
    return _list(j['items']).map((o) => o['token']).whereType<String>().where((t) => t.isNotEmpty).toList();
  }

  /// The shop's own profile and settings (`/owner/store`).
  Future<Map<String, dynamic>> ownerStore() async {
    final j = _map(await _api.get('/owner/store'));
    return _map(j['store']);
  }

  /// Cashier (same API as the web register).
  Future<Map<String, dynamic>> posBootstrap() async => _map(await _api.get('/pos/bootstrap'));

  Future<Map<String, dynamic>> posResolveRegister(String deviceKey) async => _map(await _api.post('/pos/registers/resolve', {'deviceKey': deviceKey, 'name': 'كاشير الموبايل'}));

  Future<Map<String, dynamic>> posOpenShift(int registerId, int openingCash) async => _map(await _api.post('/pos/shifts/open', {'registerId': registerId, 'openingCash': openingCash}));

  Future<void> posCloseShift(int shiftId, int countedCash, String note) async {
    await _api.post('/pos/shifts/$shiftId/close', {'countedCash': countedCash, 'note': note});
  }

  Future<Map<String, dynamic>> posMovement(int shiftId, String kind, int amount, String reason) async =>
      _map(await _api.post('/pos/shifts/$shiftId/movements', {'kind': kind, 'amount': amount, 'reason': reason}));

  Future<Map<String, dynamic>> posSale(Map<String, dynamic> body) async => _map(await _api.post('/pos/sales', body));

  /// Store designer: template, season, look overrides, offer countdown and smart WhatsApp (`PUT /owner/store/design`).
  Future<void> saveOwnerDesign({required Map<String, dynamic> design, required Map<String, dynamic> flash, required Map<String, dynamic> whatsapp}) async {
    await _api.put('/owner/store/design', {'design': design, 'flash': flash, 'whatsapp': whatsapp});
  }

  /// Order and visibility of the home sections (`PUT /owner/store/customization`).
  Future<void> saveOwnerLayout(List<String> order, List<String> hidden) async {
    await _api.put('/owner/store/customization', {'sectionsOrder': order, 'hiddenSections': hidden});
  }

  /// Colour suggestions made from the logo (`/owner/store/brand-palette`).
  Future<Map<String, dynamic>> brandPalette() async => _map(_map(await _api.get('/owner/store/brand-palette'))['brand']);

  Future<void> applyBrandPalette(String variant) async {
    await _api.post('/owner/store/brand-palette/apply', {'variant': variant});
  }

  Future<void> dismissBrandPalette() async {
    await _api.post('/owner/store/brand-palette/dismiss');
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

  Future<OwnerOrdersPage> ownerOrders({String? status, String term = '', int page = 1, String? from, String? to, String? delivery, String? sort}) async {
    final query = <String, String>{'page': '$page', 'limit': '20', if (term.isNotEmpty) 'q': term};
    if (status == 'late') {
      query['late'] = '1';
      query['sort'] = 'oldest';
    } else if (status != null && status != 'all') {
      query['status'] = status;
    }
    if (from != null) query['from'] = from;
    if (to != null) query['to'] = to;
    if (delivery != null && delivery.isNotEmpty) query['delivery'] = delivery;
    if (sort != null) query['sort'] = sort;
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

  /// «القطعة خلصت» (true) or «لقيتها» (false). The shopper chooses the replacement on their order page.
  Future<void> setPieceMissing(int orderId, int itemId, bool missing) async {
    final path = '/owner/orders/$orderId/items/$itemId/missing';
    if (missing) {
      await _api.post(path, <String, dynamic>{});
    } else {
      await _api.delete(path);
    }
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
  Future<void> setOrderStatus(int id, String status, {String? note, String? reason}) async {
    await _api.patch('/owner/orders/$id/status', {
      'status': status,
      if (note != null && note.isNotEmpty) 'note': note,
      if (reason != null) 'reason': reason,
    });
  }

  // ---------- owner: products, reviews, customers ----------

  Future<OwnerProductsPage> ownerProducts({String? term, String? status, String? stock, String? sort, int? category, String? special, int page = 1}) async {
    final query = <String, String>{'page': '$page', 'limit': '24'};
    if (term != null && term.isNotEmpty) query['q'] = term;
    if (status != null && status != 'all') query['status'] = status;
    if (stock != null && stock.isNotEmpty) query['stock'] = stock;
    if (sort != null && sort.isNotEmpty && sort != 'newest') query['sort'] = sort;
    if (category != null) query['category'] = '$category';
    if (special == 'weak') query['photo'] = 'weak';
    if (special == 'flagged') query['admin'] = 'flagged';
    return OwnerProductsPage.fromJson(_map(await _api.get('/owner/products', query: query)));
  }

  /// Adds [productIds] to the chosen offers, and optionally makes a new "% off" offer for them (`/owner/promotions/bulk-assign`).
  Future<void> bulkAddToOffers(List<int> productIds, List<int> offerIds, {int? newPercent, String newName = ''}) async {
    if (newPercent != null) {
      await _api.post('/owner/promotions', {
        'name_ar': newName.trim().isEmpty ? 'خصم $newPercent%' : newName.trim(),
        'type': 'percentage',
        'status': 'active',
        'def': {
          'v': 1,
          'qualify': {'all': false, 'products': productIds, 'categories': <int>[]},
          'effect': {'kind': 'percent_off', 'percent': newPercent, 'apply_to': 'all'},
        },
      });
    }
    if (offerIds.isNotEmpty) await _api.post('/owner/promotions/bulk-assign', {'promotionIds': offerIds, 'productIds': productIds, 'mode': 'add'});
  }

  /// Records one piece sold in the shop (takes it off the stock).
  Future<void> sellOwnerProduct(int id, {int? variantId}) async {
    await _api.post('/owner/products/$id/sell', {if (variantId != null) 'variantId': variantId});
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

  // ---- store staff (owner only)
  Future<List<Map<String, dynamic>>> staffList() async => _list(_map(await _api.get('/owner/staff'))['items']);
  Future<void> addStaff(Map<String, dynamic> body) async {
    await _api.post('/owner/staff', body);
  }

  Future<void> updateStaff(int id, Map<String, dynamic> body) async {
    await _api.put('/owner/staff/$id', body);
  }

  Future<void> deleteStaff(int id) async {
    await _api.delete('/owner/staff/$id');
  }

  /// «استلم العروض»: false = the shopper asked to stop offers and cart reminders.
  Future<bool> buyerMarketing() async => _map(await _api.get('/buyer/prefs'))['marketing'] != false;

  Future<void> setBuyerMarketing(bool on) async {
    await _api.put('/buyer/prefs', {'marketing': on});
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

  // ---- «إضافة سريعة»: off unless the platform opened it for this shop ----

  /// Asked once by the owner's home and products tabs; while false every «add product» button opens the full editor as always.
  bool quickAddOn = false;
  Future<void> loadQuickAddOn() async {
    try {
      quickAddOn = _map(await _api.get('/owner/products/quick-add/on'))['enabled'] == true;
    } catch (_) {
      quickAddOn = false;
    }
  }

  /// The shop's own sections, size sets and colours (`GET /owner/products/quick-add`).
  Future<Map<String, dynamic>> ownerQuickAdd() async => _map(await _api.get('/owner/products/quick-add'));

  /// `better`: the section the name fits more, or null. `taken`: another product has this name.
  Future<Map<String, dynamic>> ownerQuickAddCheck(String name, String department) async =>
      _map(await _api.get('/owner/products/quick-add/check', query: {'name': name, 'department': department}));

  Future<List<Map<String, dynamic>>> ownerQuickAddRecent() async => _list(_map(await _api.get('/owner/products/quick-add/recent'))['items']);

  Future<void> ownerQuickAddOpened() async {
    try {
      await _api.post('/owner/products/quick-add/opened');
    } catch (_) {/* only a counter */}
  }

  /// How long adding it took, and that this shop uses the section.
  Future<void> ownerQuickAddDone(int id, {required int seconds, required int photos, String? department}) async {
    try {
      await _api.post('/owner/products/quick-add/done', {'productId': id, 'seconds': seconds, 'photos': photos});
      if (department != null) await _api.post('/owner/category-usage', {'department': department});
    } catch (_) {/* only a counter */}
  }

  Future<void> ownerQuickAddSoldOut(int id, bool out) async {
    await _api.post('/owner/products/quick-add/$id/sold-out', {'out': out});
  }

  /// A section the shop could not find: goes to the platform to review.
  Future<void> requestOwnerSection(String name) async {
    await _api.post('/owner/category-requests', {'name_ar': name.length > 40 ? name.substring(0, 40) : name, 'note': 'من الإضافة السريعة'});
  }

  /// One product photo; returns the stored photo (`id`, `base`…).
  Future<Map<String, dynamic>> uploadQuickPhoto(String filename, List<int> bytes) async {
    final j = _map(await _api.postFiles('/owner/media?kind=product', field: 'files', files: [MapEntry(filename, bytes)]));
    final list = _list(j['media']);
    if (list.isEmpty) throw const FormatException('no photo in the answer');
    return list.first;
  }

  /// Creates a product (`POST /owner/products`).
  Future<int?> createOwnerProduct(Map<String, dynamic> body) async {
    final j = _map(await _api.post('/owner/products', body));
    final id = _map(j['product'])['id'];
    return id is num ? id.toInt() : null;
  }

  /// Name and colour suggestions from the first photo (`POST /owner/ai/product`).
  Future<Map<String, dynamic>> aiProductSuggest(int mediaId, {String hint = ''}) async =>
      _map(_map(await _api.post('/owner/ai/product', {'mediaId': mediaId, if (hint.isNotEmpty) 'hint': hint}))['suggestion']);

  /// The shop's offers that can take a product (`GET /owner/promotions`).
  Future<List<Map<String, dynamic>>> ownerPromotionList() async => _list(_map(await _api.get('/owner/promotions'))['items']);

  Future<void> addProductToOffers(int productId, List<int> offerIds) async {
    await _api.put('/owner/promotions/for-product/$productId', {'add': offerIds});
  }

  /// One-product "percent off" offer, live at once (ends after [days], or never when null).
  Future<void> createQuickOffer(int productId, int percent, int? days, String nameHint) async {
    String? endsAt;
    if (days != null) {
      final t = DateTime.now().toUtc().add(Duration(days: days, hours: 2)); // Cairo wall-clock (UTC+2)
      String p2(int v) => v.toString().padLeft(2, '0');
      endsAt = '${t.year}-${p2(t.month)}-${p2(t.day)}T${p2(t.hour)}:${p2(t.minute)}';
    }
    final base = 'خصم $percent%';
    final name = (nameHint.isEmpty ? base : '$base — $nameHint');
    await _api.post('/owner/promotions', {
      'name_ar': name.length > 80 ? name.substring(0, 80) : name,
      'name_en': null,
      'description_ar': null,
      'description_en': null,
      'type': 'percentage',
      'status': 'active',
      'priority': 0,
      'stacking': 'per_product',
      'stack_with_coupons': true,
      'image_media_id': null,
      'template_key': 'percentage',
      'image_mode': 'auto',
      'image_category': null,
      'display': {'fit': 'cover', 'focus': 'center', 'ratio': 'default', 'text_position': 'bottom-start', 'banner_url': '', 'text_color': '', 'font': ''},
      'starts_at': null,
      'ends_at': endsAt,
      'daily_from': null,
      'daily_to': null,
      'days_mask': 127,
      'usage_limit': null,
      'per_customer_limit': null,
      'audience': 'all',
      'audience_phones': <String>[],
      'def': {
        'v': 1,
        'qualify': {'all': false, 'products': [productId], 'categories': <int>[]},
        'reward': null,
        'exclude': {'all': false, 'products': <int>[], 'categories': <int>[]},
        'when': null,
        'effect': {'kind': 'percent_off', 'percent': percent, 'apply_to': 'all'},
        'max_applications': null,
        'max_discount': null,
      },
    });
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

  /// Store sections the product can be filed in, with suggestions for [name] (`GET /owner/category-picker`).
  Future<Map<String, dynamic>> ownerCategoryPicker({String name = ''}) async =>
      _map(await _api.get('/owner/category-picker', query: name.trim().isEmpty ? null : {'name': name.trim()}));

  /// Every department with its extra product fields (material, fit...) (`GET /departments?all=1&attrs=1`).
  Future<List<Map<String, dynamic>>> departmentsWithAttrs() async =>
      _list(_map(await _api.get('/departments', query: {'all': '1', 'attrs': '1'}))['departments']);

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

  /// [mediaId]: a media id to set, -1 to remove the picture, null to leave it as it is.
  Future<void> saveOwnerCategory({int? id, required String name, String? nameEn, int? parentId, int? mediaId}) async {
    final body = {
      'name_ar': name,
      'name_en': (nameEn == null || nameEn.trim().isEmpty) ? name : nameEn.trim(),
      if (parentId != null) 'parent_id': parentId,
      if (mediaId != null) 'media_id': mediaId < 0 ? null : mediaId,
    };
    if (id == null) {
      await _api.post('/owner/categories', body);
    } else {
      await _api.put('/owner/categories/$id', body);
    }
  }

  /// Requests for new platform sections made by this shop (`/owner/category-requests`).
  Future<List<Map<String, dynamic>>> categoryRequests() async => _list(_map(await _api.get('/owner/category-requests'))['requests']);

  Future<void> requestCategory(String nameAr, String nameEn, String note) async {
    await _api.post('/owner/category-requests', {'name_ar': nameAr, if (nameEn.trim().isNotEmpty) 'name_en': nameEn.trim(), if (note.trim().isNotEmpty) 'note': note.trim()});
  }

  Future<void> reorderOwnerCategories(List<int> ids) async {
    await _api.put('/owner/categories-order', {'ids': ids});
  }

  Future<void> deleteOwnerCategory(int id) async {
    await _api.delete('/owner/categories/$id');
  }

  Future<Map<String, dynamic>> ownerStories() async => _map(await _api.get('/owner/stories'));

  /// A new story: caption and/or one photo (`POST /owner/stories`).
  /// [file] is a photo or a short video (the server tells them apart); with no file it is a text-only story using [bg].
  Future<void> addOwnerStory({String caption = '', MapEntry<String, List<int>>? file, String? bg, List<int> productIds = const [], String? ctaKind, String? ctaCategory, String? ctaLabel, bool slow = false}) async {
    await _api.postFiles(
      '/owner/stories',
      field: 'file',
      files: file == null ? const [] : [file],
      timeout: Duration(seconds: slow ? 300 : 120),
      fields: {
        if (caption.isNotEmpty) 'caption': caption,
        if (bg != null) 'bg': bg,
        'productIds': '[${productIds.join(',')}]',
        if (ctaKind != null) 'ctaKind': ctaKind,
        if (ctaCategory != null && ctaCategory.isNotEmpty) 'ctaCategory': ctaCategory,
        if (ctaLabel != null && ctaLabel.isNotEmpty) 'ctaLabel': ctaLabel,
      },
    );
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

  Future<OwnerCustomersPage> ownerCustomers({String? term, String sort = 'recent', String? segment}) async {
    final query = <String, String>{'limit': '60', 'sort': sort};
    if (term != null && term.isNotEmpty) query['q'] = term;
    if (segment != null && segment != 'all') query['segment'] = segment;
    return OwnerCustomersPage.fromJson(_map(await _api.get('/owner/customers', query: query)));
  }

  Future<OwnerCustomerDetail> ownerCustomer(int id) async =>
      OwnerCustomerDetail.fromJson(_map(await _api.get('/owner/customers/$id')));

  // ---------- owner: the desk (what needs me now), notes, ready messages, restock, money ----------

  Future<Map<String, dynamic>> ownerDesk() async => _map(await _api.get('/owner/desk'));

  /// The month's sales goal (0 removes it).
  Future<void> saveOwnerGoal(int target) async {
    await _api.put('/owner/desk/goal', {'target': target});
  }

  /// Moves several orders to [status]; answer: `done`, and `skipped` with the reason of each one that could not move.
  Future<Map<String, dynamic>> bulkOrderStatus(List<int> ids, String status) async => _map(await _api.post('/owner/orders/bulk-status', {'ids': ids, 'status': status}));

  Future<void> saveOrderNote(int id, String note) async {
    await _api.put('/owner/orders/$id/note', {'note': note});
  }

  Future<void> saveCustomerNote(int id, String note) async {
    await _api.put('/owner/customers/$id/note', {'note': note});
  }

  static Map<String, List<QuickMessage>> _messages(Map<String, dynamic> j) => {
        for (final e in j.entries) e.key: [for (final m in _list(e.value)) QuickMessage('${m['title'] ?? ''}', '${m['text'] ?? ''}')],
      };

  /// Ready messages by kind: order, customer, review.
  Future<Map<String, List<QuickMessage>>> quickMessages() async => _messages(_map(await _api.get('/owner/quick-messages')));

  /// Saves the messages of one kind; null goes back to the original ones.
  Future<Map<String, List<QuickMessage>>> saveQuickMessages(String kind, List<QuickMessage>? list) async => _messages(_map(await _api.put('/owner/quick-messages', {
        kind: list == null ? null : [for (final m in list) {'title': m.title, 'text': m.text}],
      })));

  Future<List<RestockItem>> ownerRestock() async => _list(_map(await _api.get('/owner/products/restock'))['items']).map(RestockItem.fromJson).toList();

  Future<void> setVariantStock(int variantId, int stock) async {
    await _api.patch('/owner/variants/$variantId', {'stock': stock});
  }

  /// One month (`YYYY-MM`) of the account with Twist.
  Future<Map<String, dynamic>> ownerMoney(String month) async => _map(await _api.get('/owner/money', query: {'month': month}));

  /// A spreadsheet the server prepares: its file name and text.
  Future<({String name, String csv, int rows})> ownerExport(String path, [Map<String, String> query = const {}]) async {
    final j = _map(await _api.get(path, query: query));
    return (name: '${j['name'] ?? 'twist.csv'}', csv: '${j['csv'] ?? ''}', rows: j['rows'] is num ? (j['rows'] as num).toInt() : 0);
  }
}

/// One ready message: a short title and the text, with words like {name} filled in when it is used.
class QuickMessage {
  const QuickMessage(this.title, this.text);

  final String title;
  final String text;
}
