import 'bilingual.dart';
import '../widgets/product_look.dart' show ProductColor;
import 'media.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

/// One product in the shop's own list (`GET /owner/products`).
class OwnerProduct {
  const OwnerProduct({
    required this.id,
    required this.name,
    required this.price,
    this.compareAt,
    this.status = 'active',
    this.stock = 0,
    this.stockStatus = 'in',
    this.trackStock = false,
    this.sold = 0,
    this.variantCount = 0,
    this.image,
    this.slug = '',
    this.adminNote = '',
    this.colors = const [],
    this.photos = const [],
    this.photoCount = 0,
  });

  final List<ProductColor> colors;

  /// The first photos, main one first.
  final List<MediaImage> photos;
  final int photoCount;

  final int id;
  final Bilingual name;
  final num price;
  final num? compareAt;
  final String status;
  final int stock;
  final String stockStatus;
  final bool trackStock;
  final int sold;
  final int variantCount;
  final MediaImage? image;
  final String slug;

  /// What the platform team wrote about this product (empty when nothing).
  final String adminNote;

  bool get active => status == 'active';

  factory OwnerProduct.fromJson(Map<String, dynamic> j) => OwnerProduct(
        id: _n(j['id']).toInt(),
        name: Bilingual.fromJson(j['name']),
        price: _n(j['price']),
        compareAt: j['compareAt'] is num ? j['compareAt'] as num : null,
        status: (j['status'] ?? 'active').toString(),
        stock: _n(j['stock']).toInt(),
        stockStatus: (j['stockStatus'] ?? 'in').toString(),
        trackStock: j['trackStock'] == true,
        sold: _n(j['sold']).toInt(),
        variantCount: _n(j['variantCount']).toInt(),
        image: MediaImage.fromJson(j['image']),
        slug: (j['slug'] ?? '').toString(),
        colors: ProductColor.listFrom(j['colors']),
        photos: (j['photos'] is List ? j['photos'] as List : const []).map(MediaImage.fromJson).whereType<MediaImage>().toList(),
        photoCount: _n(j['photoCount']).toInt(),
        adminNote: [
          (j['adminReviewNote'] ?? '').toString().trim(),
          if (j['adminFlags'] is List) (j['adminFlags'] as List).map((e) => e.toString()).join('، '),
        ].where((x) => x.isNotEmpty).join('\n'),
      );
}

class OwnerProductsPage {
  const OwnerProductsPage({required this.items, required this.page, required this.pages, required this.total, required this.counts});

  final List<OwnerProduct> items;
  final int page;
  final int pages;
  final int total;
  final Map<String, int> counts;

  factory OwnerProductsPage.fromJson(Map<String, dynamic> j) {
    final c = j['counts'] is Map ? Map<String, dynamic>.from(j['counts'] as Map) : <String, dynamic>{};
    return OwnerProductsPage(
      items: ((j['items'] as List?) ?? const []).whereType<Map>().map((e) => OwnerProduct.fromJson(Map<String, dynamic>.from(e))).toList(),
      page: _n(j['page']).toInt(),
      pages: _n(j['pages']).toInt().clamp(1, 100000),
      total: _n(j['total']).toInt(),
      counts: {for (final e in c.entries) e.key: _n(e.value).toInt()},
    );
  }
}

/// A customer review as the shop sees it (can be answered or hidden).
class OwnerReview {
  const OwnerReview({
    required this.id,
    required this.name,
    required this.rating,
    required this.comment,
    required this.status,
    required this.productName,
    this.reply,
    this.createdAt,
    this.photos = const [],
  });

  final List<MediaImage> photos;
  final int id;
  final String name;
  final int rating;
  final String comment;
  final String status;
  final String productName;
  final String? reply;
  final String? createdAt;

  bool get hidden => status == 'hidden';

  factory OwnerReview.fromJson(Map<String, dynamic> j) => OwnerReview(
        id: _n(j['id']).toInt(),
        name: (j['name'] ?? '').toString(),
        rating: _n(j['rating']).toInt(),
        comment: (j['comment'] ?? '').toString(),
        status: (j['status'] ?? 'published').toString(),
        productName: j['product'] is Map ? Bilingual.fromJson((j['product'] as Map)['name']).pick() : '',
        reply: j['reply'] is String && (j['reply'] as String).isNotEmpty ? j['reply'] as String : null,
        createdAt: j['createdAt']?.toString(),
        photos: (j['photos'] is List ? j['photos'] as List : const []).map(MediaImage.fromJson).whereType<MediaImage>().toList(),
      );
}

class OwnerCustomer {
  const OwnerCustomer({required this.id, required this.name, required this.phone, this.city, this.orders = 0, this.spent = 0, this.lastOrderAt, this.note = ''});

  /// The shop's own private note.
  final String note;

  final int id;
  final String name;
  final String phone;
  final String? city;
  final int orders;
  final num spent;
  final String? lastOrderAt;

  factory OwnerCustomer.fromJson(Map<String, dynamic> j) => OwnerCustomer(
        id: _n(j['id']).toInt(),
        name: (j['name'] ?? '').toString(),
        phone: (j['phone'] ?? '').toString(),
        city: j['city']?.toString(),
        orders: _n(j['orders']).toInt(),
        spent: _n(j['spent']),
        lastOrderAt: j['lastOrderAt']?.toString(),
        note: (j['note'] ?? '').toString(),
      );
}

class OwnerCustomersPage {
  const OwnerCustomersPage({required this.items, required this.total, required this.repeat, this.avg = 0, this.segments = const {}});

  /// How many customers each group has: vip, repeat, new, quiet, noted.
  final Map<String, int> segments;

  final List<OwnerCustomer> items;
  final int total;
  final int repeat;
  final num avg;

  factory OwnerCustomersPage.fromJson(Map<String, dynamic> j) {
    final s = j['summary'] is Map ? Map<String, dynamic>.from(j['summary'] as Map) : <String, dynamic>{};
    return OwnerCustomersPage(
      items: ((j['items'] as List?) ?? const []).whereType<Map>().map((e) => OwnerCustomer.fromJson(Map<String, dynamic>.from(e))).toList(),
      total: _n(s['total'] ?? j['total']).toInt(),
      repeat: _n(s['repeat']).toInt(),
      avg: _n(s['avg']),
      segments: j['segments'] is Map ? {for (final e in (j['segments'] as Map).entries) '${e.key}': _n(e.value).toInt()} : const {},
    );
  }
}

/// One past order of a customer (from `GET /owner/customers/:id`).
class OwnerCustomerOrder {
  const OwnerCustomerOrder({required this.number, required this.status, required this.total, required this.items, this.createdAt});

  final String number;
  final String status;
  final num total;
  final int items;
  final String? createdAt;

  factory OwnerCustomerOrder.fromJson(Map<String, dynamic> j) => OwnerCustomerOrder(
        number: (j['number'] ?? '').toString(),
        status: (j['status'] ?? '').toString(),
        total: _n(j['total']),
        items: _n(j['itemsCount']).toInt(),
        createdAt: j['createdAt']?.toString(),
      );
}

class OwnerCustomerDetail {
  const OwnerCustomerDetail({required this.customer, required this.address, required this.orders, this.sizes = const [], this.colors = const [], this.cancelled = 0, this.avg = 0});

  /// What they usually take, most common first.
  final List<String> sizes;
  final List<String> colors;
  final int cancelled;
  final num avg;

  final OwnerCustomer customer;
  final String address;
  final List<OwnerCustomerOrder> orders;

  factory OwnerCustomerDetail.fromJson(Map<String, dynamic> j) {
    final c = j['customer'] is Map ? Map<String, dynamic>.from(j['customer'] as Map) : <String, dynamic>{};
    return OwnerCustomerDetail(
      customer: OwnerCustomer.fromJson(c),
      sizes: (c['sizes'] is List ? c['sizes'] as List : const []).map((e) => '$e').toList(),
      colors: (c['colors'] is List ? c['colors'] as List : const []).map((e) => '$e').toList(),
      cancelled: _n(c['cancelled']).toInt(),
      avg: _n(c['avg']),
      address: [c['address'], c['city'], c['governorate']].where((e) => e != null && e.toString().isNotEmpty).join('، '),
      orders: ((j['orders'] as List?) ?? const []).whereType<Map>().map((e) => OwnerCustomerOrder.fromJson(Map<String, dynamic>.from(e))).toList(),
    );
  }
}

/// One size / colour of a product on the restock list.
class RestockVariant {
  const RestockVariant({required this.id, required this.stock, this.color, this.colorName = '', this.size = ''});

  final int id;
  final int stock;
  final String? color;
  final String colorName;
  final String size;

  factory RestockVariant.fromJson(Map<String, dynamic> j) => RestockVariant(
        id: _n(j['id']).toInt(),
        stock: _n(j['stock']).toInt(),
        color: j['color']?.toString(),
        colorName: (j['colorName'] ?? '').toString(),
        size: (j['size'] ?? '').toString(),
      );
}

/// A product that ran out, is about to, or lost a size (`GET /owner/products/restock`).
class RestockItem {
  const RestockItem({required this.id, required this.name, required this.stock, required this.state, required this.sold30, required this.suggest, this.sku = '', this.image, this.variants = const []});

  final int id;
  final String name;
  final int stock;

  /// out | low | sizes
  final String state;
  final int sold30;
  final int suggest;
  final String sku;
  final MediaImage? image;
  final List<RestockVariant> variants;

  List<RestockVariant> get missing => variants.where((v) => v.stock <= 0).toList();

  factory RestockItem.fromJson(Map<String, dynamic> j) => RestockItem(
        id: _n(j['id']).toInt(),
        name: Bilingual.fromJson(j['name']).pick(),
        stock: _n(j['stock']).toInt(),
        state: (j['state'] ?? 'low').toString(),
        sold30: _n(j['sold30']).toInt(),
        suggest: _n(j['suggest']).toInt(),
        sku: (j['sku'] ?? '').toString(),
        image: MediaImage.fromJson(j['image']),
        variants: (j['variants'] is List ? j['variants'] as List : const []).whereType<Map>().map((e) => RestockVariant.fromJson(Map<String, dynamic>.from(e))).toList(),
      );
}
