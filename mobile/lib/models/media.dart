import '../config/app_config.dart';

/// Order used when a requested rendition is missing.
const _fallbackOrder = ['md', 'lg', 'sm', 'thumb', 'original'];

const _widths = {'thumb': 160, 'sm': 400, 'md': 800, 'lg': 1400};

/// A stored photo. The server's `serializeMedia()` sends `{ base, sizes: [{ name, width }] }`,
/// and each rendition lives at `<base>/<name>.webp` (original is `<base>/original.jpg`).
/// A `urls` map is also accepted for forward compatibility.
class MediaImage {
  const MediaImage(this.urls, {this.colorHex, this.ratio});

  final Map<String, String> urls;

  /// Colour this photo shows (`#RRGGBB`), when the shop tagged it.
  final String? colorHex;

  /// Width divided by height of the photo, when the server knows it.
  final double? ratio;

  static MediaImage? fromJson(Object? json) {
    // departments send their picture as one plain link (it was dropped, so they showed an icon instead of their photo)
    if (json is String && json.isNotEmpty) return MediaImage({'md': json});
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
    final w = json['w'];
    final h = json['h'];
    return urls.isEmpty ? null : MediaImage(urls, colorHex: hex is String && hex.isNotEmpty ? hex : null, ratio: w is num && h is num && w > 0 && h > 0 ? w / h : null);
  }

  /// The smallest rendition that is still sharp in a space [pixels] wide (real pixels); the biggest one there is when none is enough.
  String? best(double pixels) {
    if (pixels <= 0) return url();
    String? pick;
    for (final size in _widths.entries) {
      if (!urls.containsKey(size.key)) continue;
      pick = size.key;
      if (size.value >= pixels * 0.85) break;
    }
    return url(preferred: pick ?? 'sm');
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
