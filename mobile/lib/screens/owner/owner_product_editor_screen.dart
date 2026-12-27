import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

// The same starting colours and sizes as the website's product editor.
const _presetColors = <(String, String, String)>[
  ('#1C1C1E', 'أسود', 'Black'), ('#F4F3EF', 'أبيض', 'White'), ('#8E9096', 'رمادي', 'Grey'), ('#1F2B4D', 'كحلي', 'Navy'), ('#30558F', 'أزرق', 'Blue'),
  ('#B3343A', 'أحمر', 'Red'), ('#6E2433', 'نبيتي', 'Burgundy'), ('#3F7A55', 'أخضر', 'Green'), ('#4E5A3A', 'زيتي', 'Olive'), ('#D9C6A5', 'بيج', 'Beige'),
  ('#7A5634', 'بني', 'Brown'), ('#E2C044', 'أصفر', 'Yellow'), ('#E07A3A', 'برتقالي', 'Orange'), ('#6C4E8C', 'بنفسجي', 'Purple'), ('#E8A5B5', 'بينك', 'Pink'),
];
const _presetSizes = <String>['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '36', '38', '40', '42', '44', '46', 'Free size'];
const _fits = <(String, String)>[('small', 'ضيق'), ('true', 'مظبوط'), ('large', 'واسع')];

String _s(Object? v) => v == null ? '' : v.toString();
num _n(Object? v) => v is num ? v : (num.tryParse(_s(v)) ?? 0);
Map? _m(Object? v) => v is Map ? v : null;
List _l(Object? v) => v is List ? v : const [];
String _key(String? hex, String? size) => '${hex == null || hex.isEmpty ? '-' : hex.toUpperCase()}|${size == null || size.isEmpty ? '-' : size}';

Color _color(String hex) {
  final h = hex.replaceFirst('#', '');
  return RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(h) ? Color(int.parse('FF$h', radix: 16)) : kLine;
}

/// Common colour names a shop types (and the spellings they use) that are not in the presets: gold, silver, champagne...
const _namedColors = <String, String>{
  'ذهبي': '#C9A227', 'دهبي': '#C9A227', 'دهب': '#C9A227', 'ذهب': '#C9A227', 'جولد': '#C9A227', 'جولدن': '#C9A227', 'gold': '#C9A227', 'golden': '#C9A227',
  'شامبين': '#E0CFA0', 'شامبانيا': '#E0CFA0', 'champagne': '#E0CFA0',
  'فضي': '#B8BCC2', 'سيلفر': '#B8BCC2', 'سيلڤر': '#B8BCC2', 'سلفر': '#B8BCC2', 'سيلفير': '#B8BCC2', 'فضه': '#B8BCC2', 'فضى': '#B8BCC2', 'silver': '#B8BCC2',
  'برونزي': '#A9743B', 'bronze': '#A9743B', 'نحاسي': '#B87333', 'copper': '#B87333', 'روز جولد': '#D9A08C', 'رزجولد': '#D9A08C',
  'وردي': '#F2A6B8', 'فوشيا': '#C2185B', 'تركواز': '#1AA6A6', 'سماوي': '#7EC8E3', 'لبني': '#7EC8E3', 'لافندر': '#B39DDB', 'موف': '#9B68B0', 'موفي': '#9B68B0',
  'هافان': '#8B5A3C', 'هفان': '#8B5A3C', 'هافانا': '#8B5A3C', 'عنابي': '#7B1E3A', 'كاكي': '#A39A6B', 'جملي': '#B5793D', 'رصاصي': '#5E636B', 'كريمي': '#F1E6C8',
  'كافيه': '#8B6B4A', 'قهوه': '#5C3A21', 'قهوة': '#5C3A21', 'كشمير': '#C8B6A6', 'بترولي': '#1F5F6B', 'جينز': '#4A6FA5', 'خردلي': '#C9A227', 'نيلي': '#2E3A8C',
};

String _normName(String v) => v.toLowerCase().replaceAll(RegExp('[\u064B-\u0652]'), '').replaceAll(RegExp('[أإآ]'), 'ا').replaceAll('ة', 'ه').replaceAll('ى', 'ي').replaceAll(RegExp(r'\s+'), ' ').trim();

/// The colour for a typed name when it is a known one (spelling-insensitive), made unique among [taken] (a colour is keyed by its hex).
String? _knownHex(String name, Set<String> taken) {
  final key = _normName(name);
  String? hex;
  _namedColors.forEach((k, v) {
    if (hex == null && _normName(k) == key) hex = v;
  });
  var value = hex;
  if (value == null) return null;
  var n = int.parse(value.substring(1), radix: 16);
  while (taken.contains('#${n.toRadixString(16).padLeft(6, '0').toUpperCase()}')) {
    n = (n + 3) & 0xFFFFFF;
  }
  return '#${n.toRadixString(16).padLeft(6, '0').toUpperCase()}';
}

/// A tint for a colour typed by name that is not in the presets: stable per name, soft, and editable afterwards.
String _tintFor(String name, Set<String> taken) {
  var h = 0;
  for (final r in name.runes) {
    h = (h * 31 + r) & 0x7fffffff;
  }
  for (var i = 0; i < 360; i++) {
    final c = HSLColor.fromAHSL(1, ((h + i * 37) % 360).toDouble(), 0.38, 0.55).toColor();
    final hex = '#${(c.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase()}';
    if (!taken.contains(hex)) return hex;
  }
  return '#888888';
}

class _Photo {
  _Photo({this.id, this.url, this.file, this.colorHex});

  int? id;
  String? url;
  XFile? file;
  String? colorHex;
}

/// One editor for adding and changing a product, with what the website editor has:
/// photos (order, main photo, colour of each), names and descriptions in both languages, type and section,
/// price, sale with an end date, cost, sizes and colours, stock per colour and size, codes, tags, SEO, visibility, and archive.
class OwnerProductEditorScreen extends StatefulWidget {
  const OwnerProductEditorScreen({super.key, this.productId});

  /// null = a new product.
  final int? productId;

  @override
  State<OwnerProductEditorScreen> createState() => _OwnerProductEditorScreenState();
}

class _OwnerProductEditorScreenState extends State<OwnerProductEditorScreen> {
  final _picker = ImagePicker();
  final _nameAr = TextEditingController();
  final _nameEn = TextEditingController();
  final _descAr = TextEditingController();
  final _descEn = TextEditingController();
  final _price = TextEditingController();
  final _compare = TextEditingController();
  final _cost = TextEditingController();
  final _sku = TextEditingController();
  final _barcode = TextEditingController();
  final _material = TextEditingController();
  final _care = TextEditingController();
  final _badge = TextEditingController();
  String _styleLevel = '';
  int _step = 0;
  final _scroll = ScrollController();
  String _badgeTone = 'brand';
  final _stock = TextEditingController(text: '10');
  final _lowStock = TextEditingController(text: '5');
  final _seoTitle = TextEditingController();
  final _seoDesc = TextEditingController();
  final _customSize = TextEditingController();
  final _typedColor = TextEditingController();
  final _cells = <String, TextEditingController>{};

  Object? _loadError;
  bool _loading = true;
  bool _busy = false;
  // offers linked to the product (applied right after it is saved)
  List<Map<String, dynamic>> _offers = [];
  final Set<int> _offerIds = {};
  int? _quickPct;
  int _quickDays = 7;
  bool _aiBusy = false;
  Map<String, dynamic>? _aiSug;
  String? _error;

  final _photos = <_Photo>[];
  final _sizes = <String>[];
  final _colors = <Map<String, String>>[]; // {name_ar, name_en, hex}
  final _variantIds = <String, int>{};
  final _variantCodes = <String, Map<String, dynamic>>{};
  DateTime? _saleEnds;
  int? _categoryId;
  String _audience = '';
  String _typeKey = '';
  String _department = '';
  bool _deptTouched = false;
  Map<String, dynamic> _attrs = {};
  List<Map<String, dynamic>> _deptDefs = [];
  String _status = 'active';
  String _sizeFit = '';
  bool _trackStock = true;
  bool _featured = false;
  bool _isNew = true;
  bool _noReturn = false;
  bool _trySizes = false;

  List<Map<String, dynamic>> _categories = [];
  Map<String, dynamic>? _tree;

  bool get _editing => widget.productId != null;

  @override
  void initState() {
    super.initState();
    _init();
    _loadOffers();
  }

  @override
  void dispose() {
    for (final c in [_nameAr, _nameEn, _descAr, _descEn, _price, _compare, _cost, _sku, _barcode, _material, _care, _badge, _stock, _lowStock, _seoTitle, _seoDesc, _customSize, _typedColor, ..._cells.values]) {
      c.dispose();
    }
    _scroll.dispose();
    super.dispose();
  }

  TextEditingController _cell(String key, [String initial = '0']) => _cells.putIfAbsent(key, () => TextEditingController(text: initial));

  Future<void> _init() async {
    final repo = context.read<Repository>();
    try {
      final results = await Future.wait<Object?>([
        repo.ownerCategories().catchError((_) => <Map<String, dynamic>>[]),
        repo.ownerProductTypes().catchError((_) => <String, dynamic>{}),
        repo.departmentsWithAttrs().catchError((_) => <Map<String, dynamic>>[]),
        if (_editing) repo.ownerProductFull(widget.productId!),
      ]);
      _categories = (results[0] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
      final tree = results[1] as Map<String, dynamic>;
      _tree = tree.isEmpty ? null : tree;
      _deptDefs = (results[2] as List).whereType<Map>().map((x) => Map<String, dynamic>.from(x)).toList();
      if (_editing) _fill(results[3] as Map<String, dynamic>);
      if (mounted) setState(() => _loading = false);
    } catch (e) {
      if (mounted) {
        setState(() {
          _loadError = e;
          _loading = false;
        });
      }
    }
  }

  void _fill(Map<String, dynamic> p) {
    _department = _s(p['department']);
    final a = _m(p['attrs']);
    _attrs = a == null ? <String, dynamic>{} : Map<String, dynamic>.from(a);
    _nameAr.text = _s(_m(p['name'])?['ar']);
    final en = _s(_m(p['name'])?['en']);
    _nameEn.text = en == _nameAr.text ? '' : en;
    _descAr.text = _s(_m(p['description'])?['ar']);
    _descEn.text = _s(_m(p['description'])?['en']);
    _price.text = _n(p['price']).round().toString();
    _compare.text = _n(p['compareAt']) > 0 ? _n(p['compareAt']).round().toString() : '';
    final ends = _n(p['saleEndsAt']).toInt();
    if (ends > 0) _saleEnds = DateTime.fromMillisecondsSinceEpoch(ends);
    _cost.text = p['cost'] == null ? '' : _n(p['cost']).round().toString();
    _sku.text = _s(p['sku']);
    _barcode.text = _s(p['barcode']);
    _material.text = _s(p['material']);
    _care.text = _s(p['care']);
    _badge.text = _s(p['badgeText']);
    _styleLevel = _s(p['styleLevel']);
    _badgeTone = _s(p['badgeTone']).isEmpty ? 'brand' : _s(p['badgeTone']);
    _categoryId = _n(p['categoryId']) > 0 ? _n(p['categoryId']).toInt() : null;
    _audience = _s(p['audience']).isEmpty ? _s(p['suggestedAudience']) : _s(p['audience']);
    _typeKey = _s(p['modaKey']).isEmpty ? _s(p['suggestedModaKey']) : _s(p['modaKey']);
    _status = const ['active', 'draft', 'archived'].contains(p['status']) ? _s(p['status']) : 'active';
    _sizeFit = _s(p['sizeFit']);
    _trackStock = p['trackStock'] != false;
    _featured = p['featured'] == true;
    _isNew = p['isNewFlag'] == true;
    _noReturn = p['noReturn'] == true;
    _trySizes = p['trySizes'] == true;
    _stock.text = '${_n(p['stockCount']).toInt()}';
    _lowStock.text = '${p['lowStockAt'] ?? 5}';
    final seo = _m(p['seo']);
    _seoTitle.text = _s(seo?['title']);
    _seoDesc.text = _s(seo?['description']);
    _sizes
      ..clear()
      ..addAll(_l(p['sizes']).map(_s));
    _colors.clear();
    for (final c in _l(p['colors'])) {
      if (c is Map) _colors.add({'name_ar': _s(c['name_ar'] ?? _m(c['name'])?['ar']), 'name_en': _s(c['name_en'] ?? _m(c['name'])?['en']), 'hex': _s(c['hex']).toUpperCase()});
    }
    for (final v in _l(p['variants'])) {
      if (v is! Map) continue;
      final k = _key(_s(v['color']), _s(v['size']));
      if (v['id'] is num) _variantIds[k] = (v['id'] as num).toInt();
      _variantCodes[k] = {'sku': v['sku'], 'barcode': v['barcode']};
      _cell(k, '${_n(v['stock']).toInt()}').text = '${_n(v['stock']).toInt()}';
    }
    _photos.clear();
    for (final m in _l(p['media'])) {
      if (m is Map && m['id'] is num) {
        _photos.add(_Photo(id: (m['id'] as num).toInt(), url: MediaImage.fromJson(m)?.url(preferred: 'thumb'), colorHex: _s(m['colorHex']).isEmpty ? null : _s(m['colorHex']).toUpperCase()));
      }
    }
  }

  // ------------------------------------------------------------ photos

  Future<void> _addPhotos({required bool camera}) async {
    try {
      if (camera) {
        final f = await _picker.pickImage(source: ImageSource.camera, maxWidth: 2000, imageQuality: 88);
        if (f != null) setState(() => _photos.add(_Photo(file: f)));
      } else {
        final list = await _picker.pickMultiImage(maxWidth: 2000, imageQuality: 88, limit: 10);
        if (list.isNotEmpty) setState(() => _photos.addAll(list.take(math.max(0, 12 - _photos.length)).map((f) => _Photo(file: f))));
      }
    } catch (_) {
      if (mounted) setState(() => _error = 'مقدرناش نفتح الصور. اتأكد من الصلاحيات.');
    }
  }

  List<String> get _colorsWithoutPhoto => [
        for (final c in _colors)
          if (!_photos.any((p) => p.colorHex?.toUpperCase() == c['hex']!.toUpperCase())) c['name_ar']!,
      ];

  /// [matching] = only the photo and its colour, without the delete and order buttons.
  Widget _photoTile(int i, {bool matching = false}) {
    final ph = _photos[i];
    final hexes = _colors.map((c) => c['hex']!.toUpperCase()).toSet();
    final tag = ph.colorHex != null && hexes.contains(ph.colorHex!.toUpperCase()) ? ph.colorHex! : null;
    return SizedBox(
      width: 104,
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Stack(children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Container(
              width: 104,
              height: 104,
              color: kSurface,
              child: ph.file != null ? FutureBuilder(future: ph.file!.readAsBytes(), builder: (c, s) => s.hasData ? Image.memory(s.data!, fit: BoxFit.cover) : const SizedBox()) : NetImage(url: ph.url),
            ),
          ),
          if (i == 0)
            PositionedDirectional(bottom: 6, start: 6, child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(8)), child: const Text('الأساسية', style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800)))),
          if (!matching) PositionedDirectional(top: 4, end: 4, child: InkWell(onTap: () => setState(() => _photos.removeAt(i)), child: Container(padding: const EdgeInsets.all(4), decoration: const BoxDecoration(color: Colors.black54, shape: BoxShape.circle), child: const Icon(LucideIcons.x, size: 13, color: Colors.white)))),
        ]),
        if (matching) const SizedBox(height: 6) else Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          IconButton(visualDensity: VisualDensity.compact, tooltip: 'قدّم', onPressed: i == 0 ? null : () => setState(() => _photos.insert(i - 1, _photos.removeAt(i))), icon: const Icon(Icons.chevron_right, size: 20)),
          IconButton(visualDensity: VisualDensity.compact, tooltip: 'أخّر', onPressed: i == _photos.length - 1 ? null : () => setState(() => _photos.insert(i + 1, _photos.removeAt(i))), icon: const Icon(Icons.chevron_left, size: 20)),
        ]),
        if (_colors.length >= 2)
          PopupMenuButton<String>(
            tooltip: 'لون الصورة',
            onSelected: (v) => setState(() => ph.colorHex = v.isEmpty ? null : v),
            itemBuilder: (_) => [
              const PopupMenuItem(value: '', child: Text('صورة عامة')),
              for (final c in _colors) PopupMenuItem(value: c['hex']!, child: Row(children: [CircleAvatar(radius: 8, backgroundColor: _color(c['hex']!)), const SizedBox(width: 8), Text(c['name_ar']!)])),
            ],
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(border: Border.all(color: kLine), borderRadius: BorderRadius.circular(20)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                if (tag != null) Padding(padding: const EdgeInsetsDirectional.only(end: 5), child: CircleAvatar(radius: 6, backgroundColor: _color(tag))),
                Flexible(child: Text(tag == null ? 'لونها إيه؟' : (_colors.firstWhere((c) => c['hex']!.toUpperCase() == tag.toUpperCase())['name_ar'] ?? ''), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: kMuted))),
              ]),
            ),
          ),
      ]),
    );
  }

  // ------------------------------------------------------------ colours and sizes

  void _toggleColor((String, String, String) p) {
    final i = _colors.indexWhere((c) => c['hex']!.toUpperCase() == p.$1.toUpperCase());
    setState(() {
      if (i >= 0) {
        _colors.removeAt(i);
      } else if (_colors.length < 12) {
        _colors.add({'hex': p.$1, 'name_ar': p.$2, 'name_en': p.$3});
      }
    });
  }

  void _addTypedColors() {
    final names = _typedColor.text.split(RegExp(r'[,،;\n]')).map((e) => e.trim()).where((e) => e.isNotEmpty);
    setState(() {
      final taken = _colors.map((c) => c['hex']!.toUpperCase()).toSet();
      for (final n in names) {
        if (_colors.length >= 12) break;
        if (_colors.any((c) => c['name_ar'] == n || c['name_en'] == n)) continue;
        final preset = _presetColors.where((p) => p.$2 == n || p.$3.toLowerCase() == n.toLowerCase() && !taken.contains(p.$1)).toList();
        final hex = preset.isNotEmpty ? preset.first.$1 : (_knownHex(n, taken) ?? _tintFor(n, taken));
        taken.add(hex.toUpperCase());
        _colors.add({'hex': hex, 'name_ar': n.length > 30 ? n.substring(0, 30) : n, 'name_en': preset.isNotEmpty ? preset.first.$3 : (n.length > 30 ? n.substring(0, 30) : n)});
      }
      _typedColor.clear();
    });
  }

  Future<void> _editColor(int i) async {
    final c = _colors[i];
    final name = TextEditingController(text: c['name_ar']);
    final hex = TextEditingController(text: c['hex']);
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => StatefulBuilder(
        builder: (d, setD) => AlertDialog(
          title: const Text('تعديل اللون'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: name, maxLength: 30, decoration: const InputDecoration(labelText: 'اسم اللون')),
            TextField(
              controller: hex,
              maxLength: 7,
              textDirection: TextDirection.ltr,
              onChanged: (_) => setD(() {}),
              decoration: InputDecoration(labelText: 'كود اللون مثال #8B5A3C', prefixIcon: Padding(padding: const EdgeInsets.all(12), child: CircleAvatar(radius: 8, backgroundColor: _color(hex.text)))),
            ),
            Wrap(spacing: 6, children: [for (final p in _presetColors) InkWell(onTap: () => setD(() => hex.text = p.$1), child: CircleAvatar(radius: 12, backgroundColor: _color(p.$1)))]),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')),
            FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('تمام')),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final h = hex.text.trim().toUpperCase();
    if (!RegExp(r'^#[0-9A-F]{6}$').hasMatch(h)) return setState(() => _error = 'كود اللون لازم يكون زي #8B5A3C.');
    if (_colors.indexWhere((x) => x['hex']!.toUpperCase() == h) >= 0 && _colors[i]['hex']!.toUpperCase() != h) return setState(() => _error = 'اللون ده مستخدم قبل كده.');
    setState(() {
      final old = _colors[i]['hex']!.toUpperCase();
      for (final p in _photos) {
        if (p.colorHex?.toUpperCase() == old) p.colorHex = h;
      }
      _colors[i] = {'hex': h, 'name_ar': name.text.trim().isEmpty ? c['name_ar']! : name.text.trim(), 'name_en': name.text.trim().isEmpty ? c['name_en']! : name.text.trim()};
      _error = null;
    });
  }

  void _addCustomSize() {
    final s = _customSize.text.trim();
    if (s.isEmpty || s.length > 12 || _sizes.contains(s) || _sizes.length >= 30) return;
    setState(() {
      _sizes.add(s);
      _customSize.clear();
    });
  }

  // ------------------------------------------------------------ save

  Future<void> _pickSaleEnd() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: _saleEnds ?? now.add(const Duration(days: 7)), firstDate: now, lastDate: now.add(const Duration(days: 390)));
    if (d != null) setState(() => _saleEnds = DateTime(d.year, d.month, d.day, 23, 59));
  }

  Map<String, dynamic>? _payload(List<int> mediaIds) {
    final price = int.tryParse(_price.text.trim()) ?? 0;
    final compare = int.tryParse(_compare.text.trim()) ?? 0;
    final colors = _colors.isEmpty ? <Map<String, String>?>[null] : _colors;
    final sizes = _sizes.isEmpty ? <String?>[null] : _sizes;
    final variants = (_colors.isNotEmpty || _sizes.isNotEmpty)
        ? [
            for (final c in colors)
              for (final s in sizes)
                () {
                  final k = _key(c?['hex'], s);
                  final codes = _variantCodes[k];
                  return {
                    'id': _variantIds[k],
                    'color': c?['hex'],
                    'size': s,
                    'stock': int.tryParse(_cells[k]?.text.trim() ?? '') ?? 0,
                    if (codes != null) 'sku': codes['sku'],
                    if (codes != null) 'barcode': codes['barcode'],
                  };
                }(),
          ]
        : <Map<String, dynamic>>[];
    return {
      'name_ar': _nameAr.text.trim(),
      'name_en': _nameEn.text.trim(),
      'description_ar': _descAr.text.trim(),
      'description_en': _descEn.text.trim(),
      'care': _care.text.trim().isEmpty ? null : _care.text.trim(),
      'material': _material.text.trim().isEmpty ? null : _material.text.trim(),
      'price': price,
      'compare_at_price': compare > 0 ? compare : null,
      'sale_ends_at': compare > 0 && _saleEnds != null ? _saleEnds!.millisecondsSinceEpoch : null,
      'cost': _cost.text.trim().isEmpty ? null : int.tryParse(_cost.text.trim()),
      'sku': _sku.text.trim().isEmpty ? null : _sku.text.trim(),
      'barcode': _barcode.text.trim().isEmpty ? null : _barcode.text.trim(),
      'category_id': _categoryId,
      if (_department.isNotEmpty && (_deptTouched || _editing)) 'department': _department,
      'attrs': _attrs,
      'audience': _audience.isEmpty ? null : _audience,
      'moda_key': _typeKey.isEmpty ? null : _typeKey,
      'style_level': _styleLevel.isEmpty ? null : _styleLevel,
      'badge_text': _badge.text.trim().isEmpty ? null : _badge.text.trim(),
      'badge_tone': _badgeTone,
      'status': _status,
      'featured': _featured,
      'is_new': _isNew,
      'no_return': _noReturn,
      'try_sizes': _trySizes,
      'size_fit': _sizeFit.isEmpty ? null : _sizeFit,
      'colors': _colors,
      'sizes': _sizes,
      'variants': variants,
      'track_stock': _trackStock,
      'stock': int.tryParse(_stock.text.trim()) ?? 0,
      'low_stock_at': int.tryParse(_lowStock.text.trim()) ?? 5,
      'media': mediaIds,
      'media_colors': {for (var i = 0; i < _photos.length; i++) if (i < mediaIds.length) '${mediaIds[i]}': _photos[i].colorHex},
      'primary_media_id': mediaIds.isEmpty ? null : mediaIds.first,
      'seo_title': _seoTitle.text.trim().isEmpty ? null : _seoTitle.text.trim(),
      'seo_description': _seoDesc.text.trim().isEmpty ? null : _seoDesc.text.trim(),
    };
  }

  String? _validate() {
    if (_nameAr.text.trim().length < 2) return 'اكتب اسم المنتج.';
    final price = int.tryParse(_price.text.trim()) ?? 0;
    if (price < 1) return 'اكتب سعر صحيح.';
    final compare = int.tryParse(_compare.text.trim()) ?? 0;
    if (compare > 0 && compare <= price) return 'السعر قبل الخصم لازم يكون أكبر من السعر.';
    if (compare > 0 && _saleEnds != null && !_saleEnds!.isAfter(DateTime.now())) return 'نهاية الخصم لازم تكون في المستقبل.';
    if (_photos.isEmpty) return 'ضيف صورة واحدة على الأقل.';
    return null;
  }

  Future<void> _save() async {
    final err = _validate();
    if (err != null) return setState(() => _error = err);
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = context.read<Repository>();
    try {
      final fresh = _photos.where((p) => p.file != null).toList();
      if (fresh.isNotEmpty) {
        final files = <MapEntry<String, List<int>>>[];
        for (var i = 0; i < fresh.length; i++) {
          files.add(MapEntry(fresh[i].file!.name.isEmpty ? 'photo$i.jpg' : fresh[i].file!.name, await fresh[i].file!.readAsBytes()));
        }
        final ids = await repo.uploadOwnerPhotos(files);
        if (ids.length < fresh.length) throw StateError('upload');
        for (var i = 0; i < fresh.length; i++) {
          fresh[i].id = ids[i];
        }
      }
      final mediaIds = [for (final p in _photos) p.id!];
      final body = _payload(mediaIds)!;
      int? savedId = widget.productId;
      if (_editing) {
        await repo.saveOwnerProductFull(widget.productId!, body);
      } else {
        savedId = await repo.createOwnerProduct(body);
      }
      final warn = await _applyOffers(repo, savedId);
      if (warn != null && mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(warn)));
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = e is StateError ? 'الصور ماترفعتش. حاول تاني.' : errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _loadOffers() async {
    try {
      final list = await context.read<Repository>().ownerPromotionList();
      if (!mounted) return;
      setState(() => _offers = list.where((o) => !const ['expired', 'ended'].contains(_s(o['state']))).toList());
    } catch (_) {/* offers are optional */}
  }

  String _offerName(Map<String, dynamic> o) {
    final n = o['name'];
    if (n is Map) return _s(n['ar']).isNotEmpty ? _s(n['ar']) : _s(n['en']);
    return _s(n);
  }

  /// Links the chosen offers and the quick percent-off offer to the saved product. Never blocks the save.
  Future<String?> _applyOffers(Repository repo, int? productId) async {
    if (productId == null) return (_offerIds.isNotEmpty || _quickPct != null) ? 'المنتج اتحفظ لكن ماقدرناش نربط العروض. اربطها من صفحة العروض.' : null;
    var failed = false;
    if (_offerIds.isNotEmpty) {
      try {
        await repo.addProductToOffers(productId, _offerIds.toList());
      } catch (_) {
        failed = true;
      }
    }
    if (_quickPct != null) {
      try {
        await repo.createQuickOffer(productId, _quickPct!, _quickDays == 0 ? null : _quickDays, _nameAr.text.trim());
      } catch (_) {
        failed = true;
      }
    }
    return failed ? 'المنتج اتحفظ لكن في عرض ماتربطش. راجعه من صفحة العروض.' : null;
  }

  Future<void> _aiFill() async {
    final id = _photos.where((p) => p.id != null).map((p) => p.id).firstOrNull;
    final fresh = _photos.where((p) => p.file != null && p.id == null).toList();
    setState(() {
      _aiBusy = true;
      _error = null;
    });
    final repo = context.read<Repository>();
    try {
      var mediaId = id;
      if (mediaId == null && fresh.isNotEmpty) {
        final f = fresh.first;
        final ids = await repo.uploadOwnerPhotos([MapEntry(f.file!.name.isEmpty ? 'photo.jpg' : f.file!.name, await f.file!.readAsBytes())]);
        if (ids.isNotEmpty) {
          f.id = ids.first;
          mediaId = ids.first;
        }
      }
      if (mediaId == null) throw StateError('no photo');
      final sug = await repo.aiProductSuggest(mediaId, hint: _nameAr.text.trim());
      if (mounted) setState(() => _aiSug = sug);
    } catch (e) {
      if (mounted) setState(() => _error = e is StateError ? 'ضيف صورة الأول.' : errorText(e));
    } finally {
      if (mounted) setState(() => _aiBusy = false);
    }
  }

  void _applyAi() {
    final a = _aiSug;
    if (a == null) return;
    setState(() {
      if (_s(a['name_ar']).isNotEmpty) _nameAr.text = _s(a['name_ar']);
      if (_s(a['name_en']).isNotEmpty) _nameEn.text = _s(a['name_en']);
      if (_descAr.text.trim().isEmpty && _s(a['description_ar']).isNotEmpty) _descAr.text = _s(a['description_ar']);
      if (_descEn.text.trim().isEmpty && _s(a['description_en']).isNotEmpty) _descEn.text = _s(a['description_en']);
      _aiSug = null;
    });
  }

  Widget _aiBox() {
    final a = _aiSug;
    return Container(
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: const Color(0xFFFFF7F0), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFFFD9BD))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(LucideIcons.sparkles, size: 18, color: Color(0xFFE8590C)),
          const SizedBox(width: 8),
          const Expanded(child: Text('اقتراح تلقائي من الصورة', style: TextStyle(fontWeight: FontWeight.w800))),
          if (_aiBusy) const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
        ]),
        const SizedBox(height: 4),
        const Text('هنقترح اسم ووصف من الصورة. راجعهم قبل ما تنشر.', style: TextStyle(fontSize: 12, color: kMuted)),
        if (a != null) ...[
          const SizedBox(height: 8),
          if (_s(a['name_ar']).isNotEmpty) Text(_s(a['name_ar']), style: const TextStyle(fontWeight: FontWeight.w700)),
          if (_s(a['name_en']).isNotEmpty) Text(_s(a['name_en']), style: const TextStyle(fontSize: 12, color: kMuted)),
          const SizedBox(height: 8),
          Row(children: [
            FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _applyAi, child: const Text('استخدمه')),
            const SizedBox(width: 8),
            TextButton(onPressed: () => setState(() => _aiSug = null), child: const Text('تجاهل')),
          ]),
        ] else
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: OutlinedButton.icon(onPressed: _aiBusy || _photos.isEmpty ? null : _aiFill, icon: const Icon(LucideIcons.sparkles, size: 16), label: Text(_photos.isEmpty ? 'ضيف صورة الأول' : 'اقترح من الصورة')),
          ),
      ]),
    );
  }

  Widget _offersCard() {
    return _card('عروض على المنتج (اختياري)', hint: 'اربط المنتج بعروض موجودة، أو اعمل خصم سريع بنسبة.', [
      const Text('خصم سريع', style: TextStyle(fontWeight: FontWeight.w700)),
      const SizedBox(height: 6),
      Wrap(spacing: 8, runSpacing: 4, children: [
        for (final pc in const [10, 20, 30, 50]) ChoiceChip(label: Text('$pc%'), selected: _quickPct == pc, onSelected: (v) => setState(() => _quickPct = v ? pc : null)),
      ]),
      if (_quickPct != null) ...[
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final d in const [(3, '٣ أيام'), (7, '٧ أيام'), (30, '٣٠ يوم'), (0, 'من غير نهاية')]) ChoiceChip(label: Text(d.$2), selected: _quickDays == d.$1, onSelected: (_) => setState(() => _quickDays = d.$1)),
        ]),
      ],
      if (_offers.isNotEmpty) ...[
        const SizedBox(height: 12),
        const Text('عروضك الحالية', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final o in _offers)
            FilterChip(
              label: Text(_offerName(o), overflow: TextOverflow.ellipsis),
              selected: _offerIds.contains((o['id'] as num).toInt()),
              onSelected: (v) => setState(() => v ? _offerIds.add((o['id'] as num).toInt()) : _offerIds.remove((o['id'] as num).toInt())),
            ),
        ]),
      ],
    ]);
  }

  Future<void> _archive() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حذف المنتج؟'),
        content: const Text('هيتشال من المتجر وبيتحفظ في الأرشيف. تقدر ترجّعه بعدين من القايمة.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('احذف')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await context.read<Repository>().archiveOwnerProduct(widget.productId!);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // ------------------------------------------------------------ type picker

  List<Map<String, dynamic>> get _currentAttrDefs {
    for (final d in _deptDefs) {
      if (_s(d['slug']) == _department) return _l(d['attrs']).whereType<Map>().map((x) => Map<String, dynamic>.from(x)).where((x) => _s(x['key']).isNotEmpty).toList();
    }
    return const [];
  }

  String _deptLabel() {
    if (_department.isEmpty) return '';
    for (final d in _deptDefs) {
      if (_s(d['slug']) == _department) return _s(_m(d['name'])?['ar']).isEmpty ? _s(d['name_ar']) : _s(_m(d['name'])?['ar']);
    }
    return _department;
  }

  /// Search the shop's sections (with suggestions from the product name) and pick the one this product belongs to.
  Future<void> _pickDepartment() async {
    Map<String, dynamic> data = {};
    try {
      data = await context.read<Repository>().ownerCategoryPicker(name: _nameAr.text);
    } catch (_) {}
    if (!mounted) return;
    final all = _l(data['departments']).whereType<Map>().where((d) => d['leaf'] == true || d['self'] == true).map((d) => Map<String, dynamic>.from(d)).toList();
    final suggestions = _l(data['suggestions']).whereType<Map>().map((d) => Map<String, dynamic>.from(d)).toList();
    final recent = _l(data['recent']).whereType<Map>().map((d) => Map<String, dynamic>.from(d)).toList();
    String crumb(Map d) => _l(d['breadcrumb']).whereType<Map>().map((x) => _s(x['ar'])).where((x) => x.isNotEmpty).join(' › ');
    final picked = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) {
        var q = '';
        return StatefulBuilder(
          builder: (ctx, setS) {
            Widget row(Map<String, dynamic> d) => ListTile(
                  dense: true,
                  title: Text(_s(_m(d['name'])?['ar'])),
                  subtitle: crumb(d).isEmpty ? null : Text(crumb(d), style: const TextStyle(fontSize: 11.5)),
                  trailing: _s(d['slug']) == _department ? const Icon(Icons.check, color: kOrange) : null,
                  onTap: () => Navigator.pop(ctx, _s(d['slug'])),
                );
            final needle = q.trim();
            final shown = needle.isEmpty ? all : all.where((d) => (_s(_m(d['name'])?['ar']) + crumb(d) + _s(_m(d['name'])?['en'])).toLowerCase().contains(needle.toLowerCase())).toList();
            return SizedBox(
              height: MediaQuery.sizeOf(ctx).height * 0.8,
              child: Column(children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                  child: TextField(autofocus: false, decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'ابحث: فستان، شنطة، عطر…'), onChanged: (v) => setS(() => q = v)),
                ),
                Expanded(
                  child: ListView(children: [
                    if (needle.isEmpty && suggestions.isNotEmpty) ...[
                      const Padding(padding: EdgeInsets.fromLTRB(16, 4, 16, 2), child: Text('مقترح من اسم المنتج', style: TextStyle(fontWeight: FontWeight.w800, color: kOrange))),
                      for (final d in suggestions) row(d),
                    ],
                    if (needle.isEmpty && recent.isNotEmpty) ...[
                      const Padding(padding: EdgeInsets.fromLTRB(16, 8, 16, 2), child: Text('استخدمتها قبل كده', style: TextStyle(fontWeight: FontWeight.w800, color: kMuted))),
                      for (final d in recent) row(d),
                    ],
                    const Padding(padding: EdgeInsets.fromLTRB(16, 8, 16, 2), child: Text('كل الأقسام', style: TextStyle(fontWeight: FontWeight.w800, color: kMuted))),
                    for (final d in shown) row(d),
                  ]),
                ),
              ]),
            );
          },
        );
      },
    );
    if (picked != null && picked != _department) {
      setState(() {
        _department = picked;
        _deptTouched = true;
        _attrs = <String, dynamic>{};
      });
    }
  }

  /// Extra fields the chosen section asks for (material, fit, season...).
  List<Widget> _attrFields() {
    final defs = _currentAttrDefs.where((d) => _s(d['type']) != 'select' && _s(d['type']) != 'multi' || _l(d['options']).isNotEmpty).toList();
    if (_department.isEmpty || defs.isEmpty) return const [];
    return [
      const SizedBox(height: 4),
      for (final d in defs)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${_s(d['ar'])}${d['required'] == true ? ' *' : ''}', style: const TextStyle(color: kMuted, fontSize: 12.5, fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            if (_s(d['type']) == 'select')
              Wrap(spacing: 8, runSpacing: 6, children: [
                for (final o in _l(d['options']).whereType<Map>())
                  ChoiceChip(
                    label: Text(_s(o['ar']).isEmpty ? _s(o['v']) : _s(o['ar'])),
                    selected: _attrs[_s(d['key'])] == _s(o['v']),
                    onSelected: (on) => setState(() => on ? _attrs[_s(d['key'])] = _s(o['v']) : _attrs.remove(_s(d['key']))),
                  ),
              ])
            else if (_s(d['type']) == 'multi')
              Wrap(spacing: 8, runSpacing: 6, children: [
                for (final o in _l(d['options']).whereType<Map>())
                  FilterChip(
                    label: Text(_s(o['ar']).isEmpty ? _s(o['v']) : _s(o['ar'])),
                    selected: _l(_attrs[_s(d['key'])]).contains(_s(o['v'])),
                    onSelected: (on) => setState(() {
                      final cur = _l(_attrs[_s(d['key'])]).map((x) => x.toString()).toList();
                      on ? cur.add(_s(o['v'])) : cur.remove(_s(o['v']));
                      if (cur.isEmpty) {
                        _attrs.remove(_s(d['key']));
                      } else {
                        _attrs[_s(d['key'])] = cur;
                      }
                    }),
                  ),
              ])
            else if (_s(d['type']) == 'boolean')
              Wrap(spacing: 8, children: [
                ChoiceChip(label: const Text('نعم'), selected: _attrs[_s(d['key'])] == true, onSelected: (_) => setState(() => _attrs[_s(d['key'])] = true)),
                ChoiceChip(label: const Text('لا'), selected: _attrs[_s(d['key'])] == false, onSelected: (_) => setState(() => _attrs[_s(d['key'])] = false)),
              ])
            else
              TextFormField(
                key: ValueKey('attr_${_department}_${_s(d['key'])}'),
                initialValue: _s(_attrs[_s(d['key'])]),
                keyboardType: _s(d['type']) == 'number' ? TextInputType.number : null,
                maxLength: 60,
                decoration: const InputDecoration(counterText: ''),
                onChanged: (v) => v.trim().isEmpty ? _attrs.remove(_s(d['key'])) : _attrs[_s(d['key'])] = v.trim(),
              ),
          ]),
        ),
    ];
  }

  List<Map<String, dynamic>> get _audiences => _l(_tree?['audiences']).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();

  String _typeName() {
    for (final f in _l(_tree?['families'])) {
      for (final t in _l(_m(f)?['types'])) {
        if (_m(t)?['key'] == _typeKey) return _s(_m(t)?['ar']);
      }
    }
    return '';
  }

  Future<void> _pickType() async {
    var q = '';
    final picked = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setS) {
          final rows = <Widget>[];
          for (final f in _l(_tree?['families'])) {
            final fam = _m(f);
            final types = _l(fam?['types']).whereType<Map>().where((t) {
              final auds = _l(t['audiences']).map(_s);
              return (_audience.isEmpty || auds.contains(_audience)) && (q.isEmpty || _s(t['ar']).contains(q));
            }).toList();
            if (types.isEmpty) continue;
            rows.add(Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 4), child: Text(_s(fam?['ar']), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy))));
            for (final t in types) {
              rows.add(ListTile(dense: true, title: Text(_s(t['ar'])), trailing: t['key'] == _typeKey ? const Icon(Icons.check, color: kOrange) : null, onTap: () => Navigator.pop(sheet, _s(t['key']))));
            }
          }
          return SizedBox(
            height: MediaQuery.sizeOf(sheet).height * 0.8,
            child: Column(children: [
              Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 8), child: TextField(onChanged: (v) => setS(() => q = v.trim()), decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر: قميص، فستان، هاف بوت…'))),
              Expanded(child: rows.isEmpty ? const Center(child: Text('مفيش نتايج.', style: TextStyle(color: kMuted))) : ListView(children: rows)),
            ]),
          );
        },
      ),
    );
    if (picked != null) setState(() => _typeKey = picked);
  }

  // ------------------------------------------------------------ ui

  static const _stepTitles = ['الصور', 'القسم', 'الاسم', 'السعر والمخزون', 'نشر'];

  int _stepOf(String title) {
    switch (title) {
      case 'الصور':
        return 0;
      case 'النوع والقسم':
        return 1;
      case 'الاسم والوصف':
        return 2;
      case 'السعر':
      case 'المقاسات':
      case 'الألوان':
      case 'صورة كل لون':
      case 'المخزون':
        return 3;
      default:
        return 4;
    }
  }

  void _go(int step) {
    setState(() => _step = step);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  /// New product only: each step checks the one thing it needs before moving on.
  void _next() {
    String? problem;
    if (_step == 0 && _photos.isEmpty) problem = 'ضيف صورة واحدة على الأقل';
    if (_step == 1 && _department.isEmpty && _typeKey.isEmpty) problem = 'اختار المنتج في أنهي قسم';
    if (_step == 2 && _nameAr.text.trim().length < 2) problem = 'اكتب اسم المنتج';
    if (_step == 3 && (int.tryParse(_price.text.trim()) ?? 0) <= 0) problem = 'اكتب سعر صحيح';
    if (problem != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problem)));
      return;
    }
    _go(_step + 1);
  }

  Widget _stepHeader() => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            for (var i = 0; i < _stepTitles.length; i++) ...[
              Expanded(child: Container(height: 5, decoration: BoxDecoration(color: i <= _step ? kOrange : kLine, borderRadius: BorderRadius.circular(5)))),
              if (i < _stepTitles.length - 1) const SizedBox(width: 5),
            ],
          ]),
          const SizedBox(height: 10),
          Text('خطوة ${_step + 1} من ${_stepTitles.length}: ${_stepTitles[_step]}', style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
        ]),
      );

  Widget _card(String title, List<Widget> children, {String? hint}) => !_editing && _stepOf(title) != _step ? const SizedBox.shrink() : Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
          if (hint != null) Padding(padding: const EdgeInsets.only(top: 3), child: Text(hint, style: const TextStyle(color: kMuted, fontSize: 12))),
          const SizedBox(height: 12),
          ...children,
        ]),
      );

  Widget _field(TextEditingController c, String label, {int lines = 1, int? max, TextInputType? type, ValueChanged<String>? onChanged}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: TextField(controller: c, minLines: lines, maxLines: lines == 1 ? 1 : lines + 3, maxLength: max, keyboardType: type, onChanged: onChanged, decoration: InputDecoration(labelText: label, counterText: '')),
      );

  Widget _switch(String title, bool v, ValueChanged<bool> on, {String? sub}) => SwitchListTile(contentPadding: EdgeInsets.zero, dense: true, title: Text(title), subtitle: sub == null ? null : Text(sub, style: const TextStyle(fontSize: 12)), value: v, activeThumbColor: kOrange, onChanged: on);

  String _fillText = '';

  /// «How many of each?»: fills every size nobody typed a number for, while typing; colours and sizes picked afterwards take the same number.
  Widget _fillField() => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Row(children: [
          const Expanded(child: Text('كام قطعة من كل واحد؟', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
          SizedBox(
            width: 96,
            child: TextFormField(
              initialValue: _fillText,
              keyboardType: TextInputType.number,
              textAlign: TextAlign.center,
              decoration: const InputDecoration(hintText: '0', isDense: true),
              onChanged: (v) {
                final next = v.replaceAll(RegExp(r'[^0-9]'), '');
                setState(() {
                  for (final c in _colors.isEmpty ? <Map<String, String>?>[null] : _colors) {
                    for (final s in _sizes.isEmpty ? <String?>[null] : _sizes) {
                      final cell = _cell(_key(c?['hex'], s), '0');
                      final now = cell.text.trim();
                      if (now.isEmpty || now == '0' || now == _fillText) cell.text = next.isEmpty ? '0' : next;
                    }
                  }
                  _fillText = next;
                });
              },
            ),
          ),
        ]),
      );

  Widget _matrix() {
    final colors = _colors.isEmpty ? <Map<String, String>?>[null] : _colors;
    final sizes = _sizes.isEmpty ? <String?>[null] : _sizes;
    if (_colors.isEmpty && _sizes.isEmpty) {
      return _field(_stock, 'الكمية المتاحة', type: TextInputType.number);
    }
    var total = 0;
    final blocks = <Widget>[_fillField()];
    for (final c in colors) {
      final cells = <Widget>[];
      for (final s in sizes) {
        final k = _key(c?['hex'], s);
        final ctl = _cell(k, _fillText.isEmpty ? '0' : _fillText);
        total += int.tryParse(ctl.text.trim()) ?? 0;
        cells.add(SizedBox(
          width: 84,
          child: TextField(controller: ctl, keyboardType: TextInputType.number, textAlign: TextAlign.center, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: s ?? 'الكمية', isDense: true)),
        ));
      }
      blocks.add(Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (c != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(children: [CircleAvatar(radius: 8, backgroundColor: _color(c['hex']!)), const SizedBox(width: 8), Text(c['name_ar']!, style: const TextStyle(fontWeight: FontWeight.w700))])),
          Wrap(spacing: 8, runSpacing: 8, children: cells),
        ]),
      ));
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [...blocks, Text('الإجمالي: $total قطعة', style: const TextStyle(color: kMuted, fontWeight: FontWeight.w700))]);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return Scaffold(backgroundColor: kBg, appBar: navyAppBar(title: _editing ? 'تعديل المنتج' : 'منتج جديد'), body: const LoadingView());
    if (_loadError != null) {
      return Scaffold(
        backgroundColor: kBg,
        appBar: navyAppBar(title: 'تعديل المنتج'),
        body: ErrorView(message: errorText(_loadError), onRetry: () {
          setState(() {
            _loading = true;
            _loadError = null;
          });
          _init();
        }),
      );
    }
    final saleOn = (int.tryParse(_compare.text.trim()) ?? 0) > 0;
    final tops = _categories.where((c) => c['parentId'] == null).toList();
    final catItems = <DropdownMenuItem<int?>>[
      const DropdownMenuItem<int?>(value: null, child: Text('من غير قسم')),
      for (final t in tops) ...[
        DropdownMenuItem<int?>(value: (t['id'] as num).toInt(), child: Text(_s(_m(t['name'])?['ar']))),
        for (final s in _categories.where((c) => c['parentId'] == t['id'])) DropdownMenuItem<int?>(value: (s['id'] as num).toInt(), child: Text('   › ${_s(_m(s['name'])?['ar'])}')),
      ],
    ];
    final catValue = catItems.any((i) => i.value == _categoryId) ? _categoryId : null;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: _editing ? 'تعديل المنتج' : 'منتج جديد'),
      body: ListView(
        controller: _scroll,
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
        children: [
          if (!_editing) _stepHeader(),
          _card('الصور', hint: 'أول صورة هي الأساسية. لو عندك أكتر من لون اربط كل صورة بلونها.', [
            SizedBox(
              height: _colors.length >= 2 ? 200 : 170,
              child: ListView(scrollDirection: Axis.horizontal, children: [
                for (var i = 0; i < _photos.length; i++) Padding(padding: const EdgeInsetsDirectional.only(end: 10), child: _photoTile(i)),
                if (_photos.length < 12)
                  Column(children: [
                    InkWell(onTap: () => _addPhotos(camera: false), child: Container(width: 104, height: 104, decoration: BoxDecoration(color: const Color(0xFFFFF1E8), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFF8C9A8))), child: const Icon(LucideIcons.imagePlus, color: kOrangeInk))),
                    const SizedBox(height: 6),
                    TextButton.icon(onPressed: () => _addPhotos(camera: true), icon: const Icon(LucideIcons.camera, size: 16), label: const Text('كاميرا')),
                  ]),
              ]),
            ),
            _aiBox(),
          ]),
          _card('الاسم والوصف', [
            _field(_nameAr, 'اسم المنتج بالعربي', max: 120),
            _field(_nameEn, 'اسم المنتج بالإنجليزي (اختياري)', max: 120),
            _field(_descAr, 'الوصف بالعربي', lines: 3, max: 4000),
            _field(_descEn, 'الوصف بالإنجليزي (اختياري)', lines: 3, max: 4000),
          ]),
          _card('النوع والقسم', [
            OutlinedButton.icon(onPressed: _pickDepartment, icon: const Icon(Icons.category_outlined), label: Text(_department.isEmpty ? 'المنتج في أنهي قسم؟ (ابحث واختار)' : 'القسم: ${_deptLabel()}')),
            const SizedBox(height: 10),
            ..._attrFields(),
            if (_tree != null) ...[
              const Text('المنتج لمين؟', style: TextStyle(color: kMuted, fontSize: 12.5)),
              const SizedBox(height: 6),
              Wrap(spacing: 8, children: [for (final a in _audiences) ChoiceChip(label: Text(_s(a['ar'])), selected: _audience == a['key'], onSelected: (_) => setState(() => _audience = _s(a['key'])))]),
              const SizedBox(height: 10),
              OutlinedButton.icon(onPressed: _audience.isEmpty ? null : _pickType, icon: const Icon(LucideIcons.tag), label: Text(_typeKey.isEmpty ? (_audience.isEmpty ? 'اختار الفئة الأول' : 'اختار نوع المنتج') : (_typeName().isEmpty ? _typeKey : _typeName()))),
              const SizedBox(height: 10),
            ],
            if (_categories.isNotEmpty) DropdownButtonFormField<int?>(key: ValueKey(catValue), initialValue: catValue, isExpanded: true, decoration: const InputDecoration(labelText: 'قسم في متجرك'), items: catItems, onChanged: (v) => setState(() => _categoryId = v)),
          ]),
          _card('السعر', [
            _field(_price, 'السعر (ج.م)', type: TextInputType.number, onChanged: (_) => setState(() {})),
            _field(_compare, 'السعر قبل الخصم (اختياري)', type: TextInputType.number, onChanged: (_) => setState(() {})),
            if (saleOn)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(children: [
                  Expanded(child: OutlinedButton.icon(onPressed: _pickSaleEnd, icon: const Icon(LucideIcons.calendar), label: Text(_saleEnds == null ? 'الخصم لحد إمتى؟ (اختياري)' : 'الخصم لحد ${_saleEnds!.year}-${_saleEnds!.month.toString().padLeft(2, '0')}-${_saleEnds!.day.toString().padLeft(2, '0')}'))),
                  if (_saleEnds != null) IconButton(onPressed: () => setState(() => _saleEnds = null), icon: const Icon(LucideIcons.x)),
                ]),
              ),
            _field(_cost, 'تكلفة القطعة عليك (اختياري، مش بتظهر للعميل)', type: TextInputType.number),
          ]),
          _card('المقاسات', [
            Wrap(spacing: 8, runSpacing: 4, children: [
              for (final s in {..._presetSizes, ..._sizes})
                FilterChip(label: Text(s), selected: _sizes.contains(s), onSelected: (v) => setState(() => v ? (_sizes.length < 30 ? _sizes.add(s) : null) : _sizes.remove(s))),
            ]),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: TextField(controller: _customSize, maxLength: 12, onSubmitted: (_) => _addCustomSize(), decoration: const InputDecoration(labelText: 'مقاس تاني (مثال 50 مل أو 3-4Y)', counterText: ''))),
              const SizedBox(width: 8),
              FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _addCustomSize, child: const Text('ضيف')),
            ]),
          ]),
          _card('الألوان', hint: 'اضغط اللون عشان تضيفه. اللي بتكتبه بالاسم بياخد لون مناسب وتقدر تظبطه.', [
            Wrap(spacing: 10, runSpacing: 10, children: [
              for (final p in _presetColors)
                InkWell(
                  onTap: () => _toggleColor(p),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(color: _color(p.$1), shape: BoxShape.circle, border: Border.all(color: _colors.any((c) => c['hex']!.toUpperCase() == p.$1.toUpperCase()) ? kOrange : kLine, width: _colors.any((c) => c['hex']!.toUpperCase() == p.$1.toUpperCase()) ? 3 : 1)),
                      child: _colors.any((c) => c['hex']!.toUpperCase() == p.$1.toUpperCase()) ? Icon(LucideIcons.check, size: 18, color: p.$1 == '#F4F3EF' ? kNavy : Colors.white) : null,
                    ),
                    const SizedBox(height: 3),
                    Text(p.$2, style: const TextStyle(fontSize: 10.5, color: kMuted)),
                  ]),
                ),
            ]),
            const SizedBox(height: 12),
            Row(children: [
              Expanded(child: TextField(controller: _typedColor, onSubmitted: (_) => _addTypedColors(), decoration: const InputDecoration(labelText: 'اكتب ألوان تانية، افصل بفاصلة: هافان، موف'))),
              const SizedBox(width: 8),
              FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: _addTypedColors, child: const Text('ضيف')),
            ]),
            if (_colors.isNotEmpty) ...[
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 6, children: [
                for (var i = 0; i < _colors.length; i++)
                  InputChip(
                    avatar: CircleAvatar(backgroundColor: _color(_colors[i]['hex']!)),
                    label: Text(_colors[i]['name_ar']!),
                    onPressed: () => _editColor(i),
                    onDeleted: () => setState(() {
                      final hex = _colors[i]['hex']!.toUpperCase();
                      for (final p in _photos) {
                        if (p.colorHex?.toUpperCase() == hex) p.colorHex = null;
                      }
                      _colors.removeAt(i);
                    }),
                  ),
              ]),
              const Padding(padding: EdgeInsets.only(top: 4), child: Text('اضغط على اللون لتغيير اسمه أو كوده.', style: TextStyle(color: kMuted, fontSize: 11.5))),
            ],
          ]),
          // when adding, the photos were chosen three steps back: the colours are known only now, so they are matched here
          if (!_editing && _colors.length >= 2 && _photos.length >= 2)
            _card('صورة كل لون', hint: 'اختار تحت كل صورة لونها، عشان لما العميل يختار اللون الصورة تتغير. (اختياري)', [
              Wrap(spacing: 10, runSpacing: 12, children: [for (var i = 0; i < _photos.length; i++) _photoTile(i, matching: true)]),
              if (_colorsWithoutPhoto.isNotEmpty && _photos.any((p) => p.colorHex != null))
                Padding(padding: const EdgeInsets.only(top: 10), child: Text('لسه من غير صورة: ${_colorsWithoutPhoto.join('، ')}', style: const TextStyle(color: kOrangeInk, fontSize: 12.5, fontWeight: FontWeight.w700))),
            ]),
          _card('المخزون', [
            _switch('تتبع المخزون', _trackStock, (v) => setState(() => _trackStock = v), sub: 'لو مقفول المنتج دايماً متاح'),
            if (_trackStock) ...[
              _matrix(),
              const SizedBox(height: 10),
              _field(_lowStock, 'نبّهني لما الكمية تقل عن', type: TextInputType.number),
            ],
          ]),
          _card('الأكواد', [
            _field(_sku, 'كود المنتج SKU', max: 60),
            _field(_barcode, 'الباركود', max: 60),
          ]),
          _card('تفاصيل', [
            _field(_material, 'الخامة', max: 80),
            _field(_care, 'تعليمات الغسيل والعناية', lines: 2, max: 300),
            _field(_badge, 'شارة على المنتج (مثال: جديد، الأكثر مبيعاً)', max: 24, onChanged: (_) => setState(() {})),
            if (_badge.text.trim().isNotEmpty)
              Wrap(spacing: 8, children: [
                for (final t in const [('brand', 'لون المحل', kNavy), ('sale', 'أحمر', kSale), ('dark', 'أسود', Color(0xFF111111)), ('gold', 'ذهبي', Color(0xFFB7791F)), ('green', 'أخضر', kOk)])
                  ChoiceChip(
                    avatar: CircleAvatar(radius: 6, backgroundColor: t.$3),
                    label: Text(t.$2),
                    selected: _badgeTone == t.$1,
                    onSelected: (_) => setState(() => _badgeTone = t.$1),
                  ),
              ]),
            const SizedBox(height: 12),
            const Text('مناسب لإيه؟ (بيساعد تويلا ترشّحه للمناسبة الصح)', style: TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, runSpacing: 6, children: [
              for (final t in const [('', 'تلقائي'), ('1', 'بيتي'), ('2', 'كاجوال'), ('3', 'شيك'), ('4', 'رسمي'), ('5', 'سواريه')])
                ChoiceChip(label: Text(t.$2), selected: _styleLevel == t.$1, onSelected: (_) => setState(() => _styleLevel = t.$1)),
            ]),
            const Text('المقاس بيطلع إزاي؟', style: TextStyle(color: kMuted, fontSize: 12.5)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, children: [
              ChoiceChip(label: const Text('مش محدد'), selected: _sizeFit.isEmpty, onSelected: (_) => setState(() => _sizeFit = '')),
              for (final f in _fits) ChoiceChip(label: Text(f.$2), selected: _sizeFit == f.$1, onSelected: (_) => setState(() => _sizeFit = f.$1)),
            ]),
            const SizedBox(height: 6),
            _switch('العميل يقدر يطلب مقاسين يجرّب', _trySizes, (v) => setState(() => _trySizes = v)),
            _switch('مفيش استرجاع للمنتج ده', _noReturn, (v) => setState(() => _noReturn = v)),
          ]),
          _offersCard(),
          _card('الظهور', [
            Wrap(spacing: 8, children: [
              ChoiceChip(label: const Text('ظاهر'), selected: _status == 'active', onSelected: (_) => setState(() => _status = 'active')),
              ChoiceChip(label: const Text('مسودة'), selected: _status == 'draft', onSelected: (_) => setState(() => _status = 'draft')),
              ChoiceChip(label: const Text('مؤرشف'), selected: _status == 'archived', onSelected: (_) => setState(() => _status = 'archived')),
            ]),
            _switch('منتج جديد', _isNew, (v) => setState(() => _isNew = v)),
            _switch('منتج مميز (يظهر الأول)', _featured, (v) => setState(() => _featured = v)),
          ]),
          _card('محركات البحث (اختياري)', [
            _field(_seoTitle, 'عنوان الصفحة', max: 70),
            _field(_seoDesc, 'وصف الصفحة', lines: 2, max: 170),
          ]),
          if (_error != null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
              child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
            ),
          if (!_editing && _step < 4)
            Row(children: [if (_step > 0) ...[Expanded(child: OutlinedButton(onPressed: () => _go(_step - 1), child: const Text('رجوع'))), const SizedBox(width: 10)], Expanded(flex: 2, child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)), onPressed: _next, child: const Text('التالي')))])
          else ...[
          if (!_editing && _step > 0) Padding(padding: const EdgeInsets.only(bottom: 10), child: OutlinedButton(onPressed: () => _go(_step - 1), child: const Text('رجوع'))),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
            onPressed: _busy ? null : _save,
            child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : Text(_editing ? 'احفظ التعديل' : 'انشر المنتج'),
          ),
          ],
          if (_editing) ...[
            const SizedBox(height: 10),
            OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: kSale, minimumSize: const Size.fromHeight(48)), onPressed: _busy ? null : _archive, icon: const Icon(LucideIcons.trash2, size: 18), label: const Text('احذف المنتج')),
          ],
        ],
      ),
    );
  }
}
