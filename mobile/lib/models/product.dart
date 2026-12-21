import 'bilingual.dart';
import 'media.dart';

num _num(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

/// Colour option. `hex` is the value the server matches against (e.g. `#1B1B1B`).
class ProductColor {
  const ProductColor({required this.hex, this.name});

  final String hex;
  final String? name;

  factory ProductColor.fromJson(Map<String, dynamic> j) => ProductColor(
        hex: (j['hex'] ?? '').toString(),
        name: j['name'] is String ? j['name'] as String : null,
      );
}

/// One product in a grid, from `serializeCards()`.
class ProductCard {
  const ProductCard({
    required this.id,
    required this.slug,
    required this.name,
    required this.price,
    this.compareAt,
    this.discount = 0,
    this.image,
    this.hoverImage,
    this.isNew = false,
    this.stock = 'in',
    this.rating,
    this.ratingCount = 0,
    this.colors = const [],
    this.sizes = const [],
    this.sameDay = false,
    this.storeSlug,
    this.storeName,
    this.raw,
  });

  final int id;
  final String slug;
  final Bilingual name;
  final num price;
  final num? compareAt;
  final int discount;
  final MediaImage? image;
  final MediaImage? hoverImage;
  final bool isNew;

  /// 'in' | 'low' | 'out' (see stockStatus() on the server).
  final String stock;
  final num? rating;
  final int ratingCount;
  final List<ProductColor> colors;
  final List<String> sizes;
  final bool sameDay;

  /// The shop that sells it (present in marketplace and search results).
  final String? storeSlug;
  final String? storeName;

  /// The server's own JSON, kept so a favourite can be saved and rebuilt later.
  final Map<String, dynamic>? raw;

  bool get isOutOfStock => stock == 'out';

  static ProductCard? tryFromJson(Map<String, dynamic> j) {
    if (j['id'] == null) return null;
    return ProductCard.fromJson(j);
  }

  factory ProductCard.fromJson(Map<String, dynamic> j) => ProductCard(
        id: _num(j['id']).toInt(),
        slug: (j['slug'] ?? '').toString(),
        name: Bilingual.fromJson(j['name']),
        price: _num(j['price']),
        compareAt: j['compareAt'] is num ? j['compareAt'] as num : null,
        discount: _num(j['discount']).toInt(),
        image: MediaImage.fromJson(j['image']),
        hoverImage: MediaImage.fromJson(j['hoverImage']),
        isNew: j['isNew'] == true,
        stock: (j['stock'] ?? 'in').toString(),
        rating: j['rating'] is num ? j['rating'] as num : null,
        ratingCount: _num(j['ratingCount']).toInt(),
        colors: ((j['colors'] as List?) ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(ProductColor.fromJson)
            .where((c) => c.hex.isNotEmpty)
            .toList(),
        sizes: ((j['sizes'] as List?) ?? const []).map((e) => e.toString()).where((e) => e.isNotEmpty).toList(),
        sameDay: j['sameDay'] == true,
        storeSlug: j['store'] is Map && (j['store'] as Map)['slug'] is String ? (j['store'] as Map)['slug'] as String : null,
        storeName: j['store'] is Map ? Bilingual.fromJson((j['store'] as Map)['name']).pick() : null,
        raw: j,
      );
}

/// A size/colour combination with its own stock (from `variants`).
class ProductVariant {
  const ProductVariant({required this.id, this.color, this.size, this.stock = 0});

  final int id;
  final String? color;
  final String? size;
  final int stock;

  factory ProductVariant.fromJson(Map<String, dynamic> j) => ProductVariant(
        id: _num(j['id']).toInt(),
        color: j['color']?.toString(),
        size: j['size']?.toString(),
        stock: _num(j['stock']).toInt(),
      );
}

/// Full product page, from `serializeProductDetail()`.
class ProductDetail {
  const ProductDetail({
    required this.card,
    required this.description,
    required this.sizes,
    required this.variants,
    required this.media,
    required this.trackStock,
    this.material,
    this.care,
    this.categoryName,
    this.noReturn = false,
    this.related = const [],
  });

  final ProductCard card;
  final Bilingual description;
  final List<String> sizes;
  final List<ProductVariant> variants;
  final List<MediaImage> media;
  final bool trackStock;
  final String? material;
  final String? care;
  final String? categoryName;
  final bool noReturn;
  final List<ProductCard> related;

  factory ProductDetail.fromJson(Map<String, dynamic> j, {List<ProductCard> related = const []}) => ProductDetail(
        card: ProductCard.fromJson(j),
        description: Bilingual.fromJson(j['description']),
        sizes: ((j['sizes'] as List?) ?? const []).map((e) => e.toString()).toList(),
        variants: ((j['variants'] as List?) ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(ProductVariant.fromJson)
            .toList(),
        media: ((j['media'] as List?) ?? const [])
            .map(MediaImage.fromJson)
            .whereType<MediaImage>()
            .toList(),
        trackStock: j['trackStock'] == true,
        material: j['material'] as String?,
        care: j['care'] as String?,
        categoryName: j['category'] is Map ? Bilingual.fromJson((j['category'] as Map)['name']).pick() : null,
        noReturn: j['noReturn'] == true,
        related: related,
      );
}

/// One customer review.
class Review {
  const Review({required this.name, required this.rating, required this.comment, this.verified = false, this.reply, this.createdAt});

  final String name;
  final int rating;
  final String comment;
  final bool verified;
  final String? reply;
  final String? createdAt;

  factory Review.fromJson(Map<String, dynamic> j) => Review(
        name: (j['name'] ?? '').toString(),
        rating: _num(j['rating']).toInt(),
        comment: (j['comment'] ?? '').toString(),
        verified: j['verified'] == true,
        reply: j['reply'] is String && (j['reply'] as String).isNotEmpty ? j['reply'] as String : null,
        createdAt: j['createdAt']?.toString(),
      );
}

/// Average, count, star distribution (index 0 = 1 star) and the first reviews.
class ReviewSummary {
  const ReviewSummary({this.avg = 0, this.count = 0, this.dist = const [0, 0, 0, 0, 0], this.items = const []});

  final num avg;
  final int count;
  final List<int> dist;
  final List<Review> items;

  factory ReviewSummary.fromJson(Map<String, dynamic> j) {
    final s = j['summary'] is Map ? Map<String, dynamic>.from(j['summary'] as Map) : <String, dynamic>{};
    final d = ((s['dist'] as List?) ?? const []).map((e) => _num(e).toInt()).toList();
    while (d.length < 5) {
      d.add(0);
    }
    return ReviewSummary(
      avg: _num(s['avg']),
      count: _num(s['count']).toInt(),
      dist: d,
      items: ((j['items'] as List?) ?? const []).whereType<Map>().map((e) => Review.fromJson(Map<String, dynamic>.from(e))).toList(),
    );
  }
}
