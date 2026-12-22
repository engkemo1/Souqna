import '../config/app_config.dart';

/// Order used when a requested rendition is missing.
const _fallbackOrder = ['md', 'lg', 'sm', 'thumb', 'original'];

/// A stored photo. The server's `serializeMedia()` sends `{ base, sizes: [{ name, width }] }`,
/// and each rendition lives at `<base>/<name>.webp` (original is `<base>/original.jpg`).
/// A `urls` map is also accepted for forward compatibility.
class MediaImage {
  const MediaImage(this.urls, {this.colorHex});

  final Map<String, String> urls;

  /// Colour this photo shows (`#RRGGBB`), when the shop tagged it.
  final String? colorHex;

  static MediaImage? fromJson(Object? json) {
    if (json is! Map) return null;
    final urls = <String, String>{};

    final explicit = json['urls'];
    if (explicit is Map) {
      explicit.forEach((key, value) {
        if (value is String && value.isNotEmpty) urls[key.toString()] = value;
      });
    }

    final base = json['base'];
    if (base is String && base.isNotEmpty) {
      final sizes = json['sizes'];
      if (sizes is List) {
        for (final entry in sizes) {
          if (entry is Map && entry['name'] is String) {
            final name = entry['name'] as String;
            urls.putIfAbsent(name, () => '$base/$name.webp');
          }
        }
      }
      urls.putIfAbsent('original', () => '$base/original.jpg');
    }

    final hex = json['colorHex'];
    return urls.isEmpty ? null : MediaImage(urls, colorHex: hex is String && hex.isNotEmpty ? hex : null);
  }

  /// The best rendition for [preferred], falling back through the others.
  String? url({String preferred = 'sm'}) {
    final chain = [preferred, ..._fallbackOrder];
    for (final key in chain) {
      final value = urls[key];
      if (value != null) return resolveMediaUrl(value);
    }
    return resolveMediaUrl(urls.values.first);
  }
}

/// Relative media paths are served by the API host.
String resolveMediaUrl(String url) {
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  final separator = url.startsWith('/') ? '' : '/';
  return '${AppConfig.apiBase}$separator$url';
}
