import 'bilingual.dart';

/// One product card, as returned by `serializeCards()` on the server.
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

  bool get isOutOfStock => stock == 'out';

  factory ProductCard.fromJson(Map<String, dynamic> j) => ProductCard(
        id: (j['id'] as num).toInt(),
        slug: (j['slug'] ?? '').toString(),
        name: Bilingual.fromJson(j['name']),
        price: (j['price'] as num?) ?? 0,
        compareAt: j['compareAt'] as num?,
        discount: (j['discount'] as num?)?.toInt() ?? 0,
        image: MediaImage.fromJsonOrNull(j['image']),
        hoverImage: MediaImage.fromJsonOrNull(j['hoverImage']),
        isNew: j['isNew'] == true,
        stock: (j['stock'] ?? 'in').toString(),
        rating: j['rating'] as num?,
        ratingCount: (j['ratingCount'] as num?)?.toInt() ?? 0,
      );
}

/// A media rendition. The server returns a map of renditions; we keep the
/// raw map so the UI can pick a size (`thumb`, `sm`, `md`, `lg`...).
class MediaImage {
  const MediaImage(this.raw);

  final Map<String, dynamic> raw;

  static MediaImage? fromJsonOrNull(Object? json) =>
      json is Map<String, dynamic> ? MediaImage(json) : null;

  /// Best-effort URL: prefer a mid-size rendition for product grids.
  /// TODO(verify): confirm the exact key names in serializeMedia() (media.js).
  String? urlFor({String preferred = 'sm'}) {
    final v = raw[preferred] ?? raw['url'] ?? raw['src'];
    return v is String ? v : null;
  }
}

/// Full product (detail page) — `serializeProductDetail()`.
class ProductDetail {
  const ProductDetail({
    required this.card,
    required this.description,
    required this.sizes,
    required this.variants,
    required this.media,
  });

  final ProductCard card;
  final Bilingual description;
  final List<String> sizes;
  final List<ProductVariant> variants;
  final List<MediaImage> media;

  factory ProductDetail.fromJson(Map<String, dynamic> j) => ProductDetail(
        card: ProductCard.fromJson(j),
        description: Bilingual.fromJson(j['description']),
        sizes: ((j['sizes'] as List?) ?? const []).map((e) => e.toString()).toList(),
        variants: ((j['variants'] as List?) ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(ProductVariant.fromJson)
            .toList(),
        media: ((j['media'] as List?) ?? const [])
            .map(MediaImage.fromJsonOrNull)
            .whereType<MediaImage>()
            .toList(),
      );
}

class ProductVariant {
  const ProductVariant({
    required this.id,
    this.color,
    this.size,
    this.sku,
    this.stock = 0,
  });

  final int id;
  final String? color;
  final String? size;
  final String? sku;
  final int stock;

  factory ProductVariant.fromJson(Map<String, dynamic> j) => ProductVariant(
        id: (j['id'] as num).toInt(),
        color: j['color'] as String?,
        size: j['size']?.toString(),
        sku: j['sku'] as String?,
        stock: (j['stock'] as num?)?.toInt() ?? 0,
      );
}
