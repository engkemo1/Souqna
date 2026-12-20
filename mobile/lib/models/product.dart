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
  });

  final ProductCard card;
  final Bilingual description;
  final List<String> sizes;
  final List<ProductVariant> variants;
  final List<MediaImage> media;
  final bool trackStock;
  final String? material;
  final String? care;

  factory ProductDetail.fromJson(Map<String, dynamic> j) => ProductDetail(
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
      );
}
