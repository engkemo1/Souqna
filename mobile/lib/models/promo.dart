import 'media.dart';

String _text(Object? v) {
  if (v is String) return v;
  if (v is Map) {
    final ar = v['ar'];
    final en = v['en'];
    if (ar is String && ar.isNotEmpty) return ar;
    if (en is String) return en;
  }
  return '';
}

/// «عرض الساعة»: a coupon code that is live for a short time.
class HourDeal {
  const HourDeal({required this.code, required this.type, required this.value, required this.endsAt, this.left});

  final String code;
  final String type; // 'fixed' or 'percent'
  final num value;
  final int endsAt; // epoch ms
  final int? left;

  String get offText => type == 'fixed' ? '${value.round()} ج.م' : '${value.round()}%';

  static HourDeal? tryFromJson(Object? j) {
    if (j is! Map) return null;
    final code = j['code'];
    final ends = j['endsAt'];
    if (code is! String || code.isEmpty || ends is! num) return null;
    final value = j['value'];
    final left = j['left'];
    return HourDeal(
      code: code,
      type: (j['type'] ?? 'percent').toString(),
      value: value is num ? value : 0,
      endsAt: ends.toInt(),
      left: left is num ? left.toInt() : null,
    );
  }
}

/// An admin-managed banner (homepage ads and featured slots).
class AdBanner {
  const AdBanner({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.cta,
    required this.imageUrl,
    required this.href,
    this.external = false,
    this.noClick = false,
  });

  final String id;
  final String title;
  final String subtitle;
  final String cta;
  final String? imageUrl;
  final String href;
  final bool external;
  final bool noClick;

  static AdBanner? tryFromJson(Object? j) {
    if (j is! Map) return null;
    final image = _imageOf(j['image']);
    final title = _text(j['title']);
    if (image == null && title.isEmpty) return null;
    final link = j['href'] ?? j['link'];
    return AdBanner(
      id: '${j['id'] ?? title}',
      title: title,
      subtitle: _text(j['subtitle']),
      cta: _text(j['cta']),
      imageUrl: image,
      href: link is String ? link : '',
      external: j['external'] == true,
      noClick: j['noClick'] == true,
    );
  }

  static String? _imageOf(Object? v) {
    if (v is String && v.isNotEmpty) return resolveMediaUrl(v);
    if (v is Map) {
      for (final key in const ['mobile', 'desktop']) {
        final s = v[key];
        if (s is String && s.isNotEmpty) return resolveMediaUrl(s);
      }
      return MediaImage.fromJson(v['offer'])?.url(preferred: 'lg');
    }
    return null;
  }
}
