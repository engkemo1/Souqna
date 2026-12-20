import 'bilingual.dart';
import 'media.dart';

num _num(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);

/// Store summary, from `serializeStore()` (and the marketplace list).
class Store {
  const Store({
    required this.id,
    required this.slug,
    required this.name,
    required this.tagline,
    this.logo,
    this.cover,
    this.phone,
    this.whatsapp,
    this.rating,
    this.ratingCount = 0,
    this.productCount,
    this.shippingFee,
    this.freeShippingOver,
  });

  final int id;
  final String slug;
  final Bilingual name;
  final Bilingual tagline;
  final MediaImage? logo;
  final MediaImage? cover;
  final String? phone;
  final String? whatsapp;
  final num? rating;
  final int ratingCount;
  final int? productCount;
  final num? shippingFee;
  final num? freeShippingOver;

  /// Returns null for malformed entries instead of throwing, so one bad store never breaks a list.
  static Store? tryFromJson(Map<String, dynamic> j) {
    if (j['id'] == null || j['slug'] == null) return null;
    return Store.fromJson(j);
  }

  factory Store.fromJson(Map<String, dynamic> j) => Store(
        id: _num(j['id']).toInt(),
        slug: (j['slug'] ?? '').toString(),
        name: Bilingual.fromJson(j['name']),
        tagline: Bilingual.fromJson(j['tagline']),
        logo: MediaImage.fromJson(j['logo']),
        cover: MediaImage.fromJson(j['cover']),
        phone: j['phone'] as String?,
        whatsapp: j['whatsapp'] as String?,
        rating: j['rating'] is num ? j['rating'] as num : null,
        ratingCount: _num(j['ratingCount']).toInt(),
        productCount: j['productCount'] is num ? (j['productCount'] as num).toInt() : null,
        shippingFee: j['shippingFee'] is num ? j['shippingFee'] as num : null,
        freeShippingOver: j['freeShippingOver'] is num ? j['freeShippingOver'] as num : null,
      );
}

/// Top-level store section used for the category chips.
class StoreCategory {
  const StoreCategory({required this.slug, required this.name, required this.count});

  final String slug;
  final Bilingual name;
  final int count;

  static StoreCategory? tryFromJson(Map<String, dynamic> j) {
    final slug = j['slug'];
    if (slug == null || slug.toString().isEmpty) return null;
    return StoreCategory(
      slug: slug.toString(),
      name: Bilingual.fromJson(j['name']),
      count: _num(j['count']).toInt(),
    );
  }
}

/// Everything the store page needs before its products load.
class StoreHome {
  const StoreHome({required this.store, required this.categories});

  final Store store;
  final List<StoreCategory> categories;
}
