import 'bilingual.dart';
import 'media.dart';

String? _imageUrl(Object? v, {String preferred = 'md'}) {
  if (v is String && v.isNotEmpty) return resolveMediaUrl(v);
  return MediaImage.fromJson(v)?.url(preferred: preferred);
}

/// One story slide: a photo (or a coloured text card) with a caption and an optional button.
class StoryItem {
  const StoryItem({required this.id, this.image, this.caption = '', this.bg, this.ctaLabel, this.ctaHref});

  final int id;
  final String? image;
  final String caption;
  final String? bg;
  final String? ctaLabel;
  final String? ctaHref;

  factory StoryItem.fromJson(Map<String, dynamic> j) {
    final cta = j['cta'] is Map ? Map<String, dynamic>.from(j['cta'] as Map) : null;
    return StoryItem(
      id: (j['id'] is num) ? (j['id'] as num).toInt() : 0,
      image: _imageUrl(j['image'], preferred: 'lg'),
      caption: (j['caption'] ?? '').toString(),
      bg: j['bg']?.toString(),
      ctaLabel: cta?['label']?.toString(),
      ctaHref: cta?['href']?.toString(),
    );
  }
}

/// A shop's (or Twist's) stories, shown as one round ring on the home page.
class StoryGroup {
  const StoryGroup({required this.slug, required this.name, required this.items, this.logo, this.platform = false});

  final String slug;
  final String name;
  final String? logo;
  final bool platform;
  final List<StoryItem> items;

  static StoryGroup? tryFromJson(Map<String, dynamic> j) {
    final store = j['store'] is Map ? Map<String, dynamic>.from(j['store'] as Map) : <String, dynamic>{};
    final items = ((j['items'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => StoryItem.fromJson(Map<String, dynamic>.from(e)))
        // Video-only slides have no still picture: the app shows photo and text stories.
        .where((i) => i.image != null || i.caption.isNotEmpty)
        .toList();
    if (items.isEmpty) return null;
    return StoryGroup(
      slug: (store['slug'] ?? '').toString(),
      name: Bilingual.fromJson(store['name']).pick(),
      logo: _imageUrl(store['logo'], preferred: 'thumb'),
      platform: j['platform'] == true,
      items: items,
    );
  }
}
