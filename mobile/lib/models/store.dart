import 'bilingual.dart';

/// Store summary — the fields of `serializeStore()` the app needs.
class Store {
  const Store({
    required this.id,
    required this.slug,
    required this.name,
    required this.tagline,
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
  final String? phone;
  final String? whatsapp;
  final num? rating;
  final int ratingCount;
  final int? productCount;
  final num? shippingFee;
  final num? freeShippingOver;

  factory Store.fromJson(Map<String, dynamic> j) => Store(
        id: (j['id'] as num).toInt(),
        slug: (j['slug'] ?? '').toString(),
        name: Bilingual.fromJson(j['name']),
        tagline: Bilingual.fromJson(j['tagline']),
        phone: j['phone'] as String?,
        whatsapp: j['whatsapp'] as String?,
        rating: j['rating'] as num?,
        ratingCount: (j['ratingCount'] as num?)?.toInt() ?? 0,
        productCount: (j['productCount'] as num?)?.toInt(),
        shippingFee: j['shippingFee'] as num?,
        freeShippingOver: j['freeShippingOver'] as num?,
      );
}
