/// Known colours of the shops (same table as the website's `colorName.js`).
const _table = <(String, int)>[
  ('أسود', 0x111111), ('أسود', 0x1C1C1E), ('أبيض', 0xFFFFFF), ('أبيض', 0xF4F3EF),
  ('رمادي', 0x808080), ('رمادي', 0x8E9096), ('كحلي', 0x1F2A44), ('كحلي', 0x1F2B4D),
  ('أزرق', 0x2980B9), ('أزرق', 0x30558F), ('لبني', 0xA7C7E7), ('سماوي', 0x87CEEB),
  ('أحمر', 0xC0392B), ('أحمر', 0xB3343A), ('نبيتي', 0x6D1A36), ('نبيتي', 0x6E2433),
  ('أخضر', 0x2E7D32), ('أخضر', 0x3F7A55), ('زيتي', 0x556B2F), ('زيتي', 0x4E5A3A),
  ('بيج', 0xD8C3A5), ('بيج', 0xD9C6A5), ('بني', 0x6B4423), ('بني', 0x7A5634),
  ('جملي', 0xC19A6B), ('أصفر', 0xF1C40F), ('أصفر', 0xE2C044), ('برتقالي', 0xE67E22),
  ('برتقالي', 0xE07A3A), ('بنفسجي', 0x8E6BBF), ('بنفسجي', 0x6C4E8C), ('بينك', 0xF4A6C0),
  ('بينك', 0xE8A5B5), ('روز', 0xE8A0BF), ('أوف وايت', 0xF5F5DC), ('ذهبي', 0xD4AF37),
  ('فضي', 0xC0C0C0), ('كافيه', 0x8B6B4A), ('هافان', 0xA0714F), ('كشمير', 0xC8B6A6),
  ('بترولي', 0x1F5F6B), ('مينت', 0xA8D8C0), ('ليموني', 0xBFD630), ('جينز', 0x4A6FA5),
];

final _hex = RegExp(r'^#?([0-9a-fA-F]{6})$');

/// Arabic name of a hex colour: the closest known one, or '' when nothing is close enough (or [value] is not a hex).
String colorNameOf(String? value) {
  final m = _hex.firstMatch((value ?? '').trim());
  if (m == null) return '';
  final c = int.parse(m[1]!, radix: 16);
  var best = '';
  var bestDistance = 60 * 60 + 1; // further than this is not the same colour
  for (final (name, known) in _table) {
    final r = ((c >> 16) & 255) - ((known >> 16) & 255);
    final g = ((c >> 8) & 255) - ((known >> 8) & 255);
    final b = (c & 255) - (known & 255);
    final d = r * r + g * g + b * b;
    if (d < bestDistance) {
      bestDistance = d;
      best = name;
    }
  }
  return best;
}
