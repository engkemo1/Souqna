import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../widgets/product_look.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List _l(Object? v) => v is List ? v : const [];

/// The platform admin's full product editor, like the website's: names, description, price and sale, status, section and type,
/// photos (remove / main), colours and sizes with stock (rename, add, remove), a review note, approve / flag, photo enhancement, and delete.
class AdminProductEditScreen extends StatefulWidget {
  const AdminProductEditScreen({super.key, required this.productId});

  final int productId;

  @override
  State<AdminProductEditScreen> createState() => _AdminProductEditScreenState();
}

class _Var {
  _Var({this.id, String size = '', this.color, String stock = '0'})
      : size = TextEditingController(text: size),
        stock = TextEditingController(text: stock);

  final int? id; // null = added now
  final TextEditingController size;
  final TextEditingController stock;
  String? color;
  bool removed = false;
}

/// A colour being edited; [was] = the code it had when the page opened (null = added now).
class _Col {
  _Col(this.hex, this.name, {this.was});

  String hex;
  String name;
  final String? was;
}

class _AdminProductEditScreenState extends State<AdminProductEditScreen> {
  final _nameAr = TextEditingController();
  final _nameEn = TextEditingController();
  final _desc = TextEditingController();
  final _price = TextEditingController();
  final _compare = TextEditingController();
  final _stock = TextEditingController();
  final _note = TextEditingController();
  final _vars = <_Var>[];
  final _removedMedia = <int>{};
  final _cols = <_Col>[];
  final _photoCol = <int, String?>{}; // photo id -> the colour it shows (null = a general photo)

  Map<String, dynamic> _p = {};
  List<Map<String, dynamic>> _departments = [];
  Object? _loadError;
  bool _loading = true;
  String? _busy;
  String? _error;
  String _status = 'active';
  bool _featured = false;
  String? _department;
  int? _categoryId;
  int? _primaryId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [_nameAr, _nameEn, _desc, _price, _compare, _stock, _note]) {
      c.dispose();
    }
    for (final v in _vars) {
      v.size.dispose();
      v.stock.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _loadError = null;
    });
    try {
      final repo = context.read<AdminRepository>();
      final r = await Future.wait<Object?>([repo.adminProduct(widget.productId), repo.departments().catchError((_) => <Map<String, dynamic>>[])]);
      _departments = (r[1] as List).map(_m).toList();
      _fill(r[0] as Map<String, dynamic>);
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
    _p = p;
    _nameAr.text = _t(p['name_ar']);
    _nameEn.text = _t(p['name_en']) == _t(p['name_ar']) ? '' : _t(p['name_en']);
    _desc.text = _t(p['description_ar']);
    _price.text = '${_i(p['price'])}';
    _compare.text = _i(p['compare_at_price']) > 0 ? '${_i(p['compare_at_price'])}' : '';
    _stock.text = '${_i(p['stock'])}';
    _note.text = _t(p['review_note']);
    _status = const ['active', 'draft', 'archived'].contains(p['status']) ? _t(p['status']) : 'active';
    _featured = p['featured'] == true;
    _department = _t(p['department']).isEmpty ? null : _t(p['department']);
    _categoryId = _i(p['category_id']) > 0 ? _i(p['category_id']) : null;
    _removedMedia.clear();
    final media = _l(p['media']).map(_m).toList();
    _cols
      ..clear()
      ..addAll(ProductColor.listFrom(p['colors']).map((c) => _Col(c.hex, c.name, was: c.hex)));
    _photoCol
      ..clear()
      ..addAll({for (final m in media) _i(m['id']): _t(m['color_hex']).isEmpty ? null : _t(m['color_hex'])});
    _primaryId = media.where((m) => m['is_primary'] == true).map((m) => _i(m['id'])).firstOrNull ?? (media.isEmpty ? null : _i(media.first['id']));
    for (final v in _vars) {
      v.size.dispose();
      v.stock.dispose();
    }
    _vars
      ..clear()
      ..addAll(_l(p['variants']).map(_m).map((v) => _Var(id: _i(v['id']), size: _t(v['size']), color: _t(v['color']).isEmpty ? null : _t(v['color']), stock: '${_i(v['stock'])}')));
  }

  List<ProductColor> get _colorList => [for (final c in _cols) ProductColor(c.hex, c.name)];
  String _colorName(String? hex) => _cols.where((c) => sameHex(c.hex, hex)).map((c) => c.name).firstOrNull ?? '';

  /// A new colour gets a stock row for every size (0 until someone types the quantity); the first colour takes the stock that has no colour yet.
  Future<void> _addColor() async {
    final c = await pickProductColor(context, taken: _colorList);
    if (c == null || !mounted) return;
    setState(() {
      final kept = _vars.where((v) => !v.removed).toList();
      final plain = kept.where((v) => v.color == null).toList();
      if (_cols.isEmpty && plain.isNotEmpty) {
        for (final v in plain) {
          v.color = c.hex;
        }
      } else {
        final sizes = {for (final v in kept) v.size.text.trim()};
        for (final size in sizes.isEmpty ? {''} : sizes) {
          _vars.add(_Var(size: size, color: c.hex, stock: kept.isEmpty ? _stock.text : '0'));
        }
      }
      _cols.add(_Col(c.hex, c.name));
    });
  }

  Future<void> _editColor(_Col col) async {
    final c = await pickProductColor(context, current: ProductColor(col.hex, col.name), taken: _colorList);
    if (c == null || !mounted) return;
    setState(() {
      for (final v in _vars.where((v) => sameHex(v.color, col.hex))) {
        v.color = c.hex;
      }
      for (final id in _photoCol.keys.toList()) {
        if (sameHex(_photoCol[id], col.hex)) _photoCol[id] = c.hex;
      }
      col
        ..hex = c.hex
        ..name = c.name;
    });
  }

  /// The colour leaves with its own stock rows. When it is the last one, the sizes stay and the server adds up their stock.
  void _removeColor(_Col col) => setState(() {
        _cols.remove(col);
        for (final id in _photoCol.keys.toList()) {
          if (sameHex(_photoCol[id], col.hex)) _photoCol[id] = null;
        }
        if (_cols.isEmpty) return;
        _vars.removeWhere((v) => v.id == null && sameHex(v.color, col.hex));
        for (final v in _vars.where((v) => sameHex(v.color, col.hex))) {
          v.removed = true;
        }
      });

  bool get _colorsChanged {
    final before = ProductColor.listFrom(_p['colors']);
    if (before.length != _cols.length) return true;
    for (var i = 0; i < before.length; i++) {
      if (before[i].hex != _cols[i].hex || before[i].name != _cols[i].name) return true;
    }
    return false;
  }

  bool get _photosChanged => _l(_p['media']).map(_m).any((m) => (_t(m['color_hex']).isEmpty ? null : _t(m['color_hex'])) != _photoCol[_i(m['id'])]);

  /// New photos go up at once (after saving what is typed here, so nothing is lost by the reload).
  Future<void> _addPhotos({required bool camera}) async {
    final repo = context.read<AdminRepository>();
    final messenger = ScaffoldMessenger.of(context);
    final err = _validate();
    if (err != null) return setState(() => _error = err);
    final picker = ImagePicker();
    final files = <XFile>[];
    try {
      if (camera) {
        final f = await picker.pickImage(source: ImageSource.camera, maxWidth: 2400, imageQuality: 92);
        if (f != null) files.add(f);
      } else {
        files.addAll((await picker.pickMultiImage(maxWidth: 2400, imageQuality: 92)).take(6));
      }
    } catch (_) {
      messenger.showSnackBar(const SnackBar(content: Text('مقدرتش أفتح الصور. راجع إذن الصور والكاميرا.')));
    }
    if (files.isEmpty || !mounted) return;
    setState(() {
      _busy = 'upload';
      _error = null;
    });
    try {
      final bytes = [for (final f in files) MapEntry(f.name, await f.readAsBytes())];
      await repo.patchAdminProduct(widget.productId, _body('save'));
      await repo.addProductPhotos(widget.productId, bytes);
      final p = await repo.adminProduct(widget.productId);
      if (mounted) setState(() => _fill(p));
      messenger.showSnackBar(SnackBar(content: Text(files.length == 1 ? 'اتضافت الصورة' : 'اتضافت ${files.length} صور')));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  String? _validate() {
    if (_nameAr.text.trim().length < 2) return 'اكتب اسم المنتج.';
    final price = int.tryParse(_price.text.trim()) ?? 0;
    if (price < 1) return 'اكتب سعر صحيح.';
    final compare = int.tryParse(_compare.text.trim()) ?? 0;
    if (compare > 0 && compare <= price) return 'السعر قبل الخصم لازم يكون أكبر من السعر.';
    return null;
  }

  Map<String, dynamic> _body(String mode) {
    final compare = int.tryParse(_compare.text.trim()) ?? 0;
    final kept = _vars.where((v) => !v.removed).toList();
    final existing = kept.where((v) => v.id != null).toList();
    final adds = kept.where((v) => v.id == null && (v.size.text.trim().isNotEmpty || v.color != null)).toList();
    final lastColorGone = _colorsChanged && _cols.isEmpty; // the server adds up the stock of each size
    final origById = {for (final v in _l(_p['variants']).map(_m)) _i(v['id']): v};
    final renames = [
      for (final v in existing)
        // a changed colour code travels with «colors»; only a row that had no colour takes one here
        if (_t(origById[v.id]?['size']).trim() != v.size.text.trim() || (_t(origById[v.id]?['color']).isEmpty && v.color != null))
          {'id': v.id, 'size': v.size.text.trim(), if (_t(origById[v.id]?['color']).isEmpty && v.color != null) 'color': v.color},
    ];
    final removed = [for (final v in _vars) if (v.removed && v.id != null) v.id];
    return {
      'name_ar': _nameAr.text.trim(),
      'name_en': _nameEn.text.trim().isEmpty ? _nameAr.text.trim() : _nameEn.text.trim(),
      'description_ar': _desc.text.trim(),
      'price': int.parse(_price.text.trim()),
      'compare_at_price': compare > 0 ? compare : null,
      'status': mode == 'flag_hide' ? 'draft' : _status,
      'featured': _featured,
      'department': _department,
      'category_id': _categoryId,
      'review_note': _note.text.trim().isEmpty ? null : _note.text.trim(),
      if (mode == 'approve') 'admin_flags': <String>[],
      if (_removedMedia.isNotEmpty) 'remove_media_ids': _removedMedia.toList(),
      'primary_media_id': _primaryId,
      if (_colorsChanged) 'colors': [for (final c in _cols) {'hex': c.hex, 'name_ar': c.name, if (c.was != null && !sameHex(c.was, c.hex)) 'was': c.was}],
      if (_photosChanged) 'media_colors': {for (final e in _photoCol.entries) if (!_removedMedia.contains(e.key)) '${e.key}': e.value},
      if (removed.isNotEmpty || renames.isNotEmpty || adds.isNotEmpty)
        'variants_edit': {
          if (removed.isNotEmpty) 'remove': removed,
          if (renames.isNotEmpty) 'rename': renames,
          if (adds.isNotEmpty) 'add': [for (final v in adds) {'size': v.size.text.trim(), 'color': v.color, 'stock': int.tryParse(v.stock.text.trim()) ?? 0}],
        },
      if (existing.isNotEmpty && !lastColorGone) 'variants_stock': [for (final v in existing) {'id': v.id, 'stock': int.tryParse(v.stock.text.trim()) ?? 0}],
      if (existing.isEmpty && adds.isEmpty && !lastColorGone) 'stock': int.tryParse(_stock.text.trim()) ?? 0,
      if (mode == 'approve') 'review_status': 'approved',
      if (mode == 'flag' || mode == 'flag_hide') 'review_status': 'flagged',
    };
  }

  Future<void> _save(String mode) async {
    final err = _validate();
    if (err != null) return setState(() => _error = err);
    setState(() {
      _busy = mode;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().patchAdminProduct(widget.productId, _body(mode));
      if (!mounted) return;
      if (mode == 'approve' || mode == 'flag_hide') return Navigator.of(context).pop(true);
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحفظت التعديلات')));
      final r = await context.read<AdminRepository>().adminProduct(widget.productId);
      if (mounted) setState(() => _fill(r));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _enhance() async {
    setState(() => _busy = 'enhance');
    try {
      final r = await context.read<AdminRepository>().enhanceProductPhotos(widget.productId);
      if (!mounted) return;
      final n = _i(r['enhanced']);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(n == 0 ? 'مفيش صورة اتحسّنت: الصور جودتها كويسة أو الأصل مش متاح.' : 'اتحسّنت $n صورة. الأصول محفوظة.')));
      final p = await context.read<AdminRepository>().adminProduct(widget.productId);
      if (mounted) setState(() => _fill(p));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _smartFix() async {
    setState(() => _busy = 'fix');
    try {
      await context.read<AdminRepository>().smartFixProduct(widget.productId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتطبّق الإصلاح الذكي')));
      final p = await context.read<AdminRepository>().adminProduct(widget.productId);
      if (mounted) setState(() => _fill(p));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _delete() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حذف المنتج؟'),
        content: const Text('المنتج هيتشال من المتجر. لو عليه طلبات قديمة بيتأرشف وبيتخفي.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale, minimumSize: const Size(96, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('احذف')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = 'delete');
    try {
      await context.read<AdminRepository>().deleteAdminProduct(widget.productId);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Widget _card(String title, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
          const SizedBox(height: 12),
          ...children,
        ]),
      );

  Widget _field(TextEditingController c, String label, {int lines = 1, TextInputType? type, int? max}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: TextField(controller: c, minLines: lines, maxLines: lines == 1 ? 1 : lines + 3, keyboardType: type, maxLength: max, decoration: InputDecoration(labelText: label, counterText: '')),
      );

  int _photosOf(_Col c) => _photoCol.entries.where((e) => !_removedMedia.contains(e.key) && sameHex(e.value, c.hex)).length;

  /// Under a photo: which colour it shows.
  Widget _photoColor(int id) {
    final hex = _photoCol[id];
    final name = _colorName(hex);
    return PopupMenuButton<String>(
      tooltip: 'لون الصورة',
      onSelected: (v) => setState(() => _photoCol[id] = v.isEmpty ? null : v),
      itemBuilder: (_) => [
        const PopupMenuItem(value: '', child: Text('صورة عامة')),
        for (final c in _cols) PopupMenuItem(value: c.hex, child: Row(children: [ColorSwatchDot(c.hex, size: 18), const SizedBox(width: 8), Text(c.name)])),
      ],
      child: Container(
        width: 100,
        margin: const EdgeInsets.only(top: 6),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        decoration: BoxDecoration(color: name.isEmpty ? const Color(0xFFFFF7E6) : Colors.white, border: Border.all(color: kLine), borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          if (name.isNotEmpty) ...[ColorSwatchDot(hex), const SizedBox(width: 5)],
          Expanded(child: Text(name.isEmpty ? 'لونها إيه؟' : name, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: name.isEmpty ? kOrangeInk : kNavy))),
          const Icon(Icons.expand_more_rounded, size: 15, color: kMuted),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return Scaffold(backgroundColor: kBg, appBar: navyAppBar(title: 'تعديل المنتج'), body: const LoadingView());
    if (_loadError != null) return Scaffold(backgroundColor: kBg, appBar: navyAppBar(title: 'تعديل المنتج'), body: ErrorView(message: errorText(_loadError), onRetry: _load));
    final media = _l(_p['media']).map(_m).where((m) => !_removedMedia.contains(_i(m['id']))).toList();
    final store = _m(_p['store']);
    final cats = _l(_p['store_categories']).map(_m).toList();
    final deptSlugs = <String>{..._l(_p['store_departments']).map(_t), if (_department != null) _department!};
    String deptName(String slug) {
      final d = _departments.where((x) => _t(x['slug']) == slug).firstOrNull;
      return d == null ? slug : _t(d['name_ar'] ?? d['name'] ?? d['label'] ?? slug);
    }

    final busy = _busy != null;
    final hasVars = _vars.any((v) => !v.removed);
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'تعديل المنتج', subtitle: _t(store['name_ar'])),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
        children: [
          _card('الصور', [
            if (media.isEmpty) const Text('مفيش صور.', style: TextStyle(color: kMuted)),
            SizedBox(
              height: _cols.isEmpty ? 128 : 166,
              child: ListView(scrollDirection: Axis.horizontal, children: [
                for (final m in media)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 10),
                    child: Column(children: [Stack(children: [
                      GestureDetector(
                        onTap: () => setState(() => _primaryId = _i(m['id'])),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: Container(
                            width: 100,
                            height: 120,
                            decoration: BoxDecoration(border: Border.all(color: _primaryId == _i(m['id']) ? kOrange : kLine, width: _primaryId == _i(m['id']) ? 3 : 1), borderRadius: BorderRadius.circular(12)),
                            child: NetImage(url: MediaImage.fromJson(m)?.url(preferred: 'thumb'), fit: BoxFit.cover),
                          ),
                        ),
                      ),
                      if (_primaryId == _i(m['id'])) PositionedDirectional(bottom: 6, start: 6, child: Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2), decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(8)), child: const Text('الأساسية', style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w800)))),
                      PositionedDirectional(top: 4, end: 4, child: InkWell(onTap: () => setState(() => _removedMedia.add(_i(m['id']))), child: Container(padding: const EdgeInsets.all(4), decoration: const BoxDecoration(color: Colors.black54, shape: BoxShape.circle), child: const Icon(LucideIcons.x, size: 13, color: Colors.white)))),
                    ]),
                    if (_cols.isNotEmpty) _photoColor(_i(m['id'])),
                    ]),
                  ),
              ]),
            ),
            const SizedBox(height: 6),
            Text('اضغط على صورة عشان تبقى الأساسية. X لحذفها (بيتنفذ مع الحفظ).${_cols.isEmpty ? '' : ' اختار لون كل صورة من تحتها.'}', style: const TextStyle(color: kMuted, fontSize: 11.5)),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: OutlinedButton.icon(onPressed: busy ? null : () => _addPhotos(camera: false), icon: _busy == 'upload' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.add_photo_alternate_outlined, size: 18), label: const Text('ضيف صور'))),
              const SizedBox(width: 10),
              Expanded(child: OutlinedButton.icon(onPressed: busy ? null : () => _addPhotos(camera: true), icon: const Icon(Icons.photo_camera_outlined, size: 18), label: const Text('كاميرا'))),
            ]),
            const SizedBox(height: 8),
            OutlinedButton.icon(onPressed: busy ? null : _enhance, icon: _busy == 'enhance' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(LucideIcons.sparkles, size: 18), label: const Text('تحسين إضاءة وجودة الصور تلقائياً')),
          ]),
          _card('الألوان', [
            if (_cols.isEmpty) const Padding(padding: EdgeInsets.only(bottom: 10), child: Text('المنتج مالوش ألوان متسجّلة.', style: TextStyle(color: kMuted, fontSize: 13))),
            for (final c in _cols)
              ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                leading: ColorSwatchDot(c.hex, size: 32),
                title: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14)),
                subtitle: Text(_photosOf(c) == 0 ? 'من غير صورة' : '${_photosOf(c)} صورة', style: TextStyle(fontSize: 12, color: _photosOf(c) == 0 ? kOrangeInk : kMuted)),
                onTap: () => _editColor(c),
                trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                  IconButton(tooltip: 'تعديل', onPressed: () => _editColor(c), icon: const Icon(Icons.edit_outlined, size: 19, color: kMuted)),
                  IconButton(tooltip: 'شيل اللون', onPressed: () => _removeColor(c), icon: const Icon(LucideIcons.trash2, size: 18, color: kSale)),
                ]),
              ),
            if (_cols.length < 12) OutlinedButton.icon(onPressed: _addColor, icon: const Icon(Icons.palette_outlined, size: 18), label: const Text('ضيف لون')),
          ]),
          _card('الاسم والوصف', [
            _field(_nameAr, 'الاسم بالعربي', max: 120),
            _field(_nameEn, 'الاسم بالإنجليزي', max: 120),
            _field(_desc, 'الوصف', lines: 4, max: 4000),
          ]),
          _card('السعر والظهور', [
            _field(_price, 'السعر', type: TextInputType.number),
            _field(_compare, 'السعر قبل الخصم (اختياري)', type: TextInputType.number),
            Wrap(spacing: 8, children: [
              ChoiceChip(label: const Text('ظاهر'), selected: _status == 'active', onSelected: (_) => setState(() => _status = 'active')),
              ChoiceChip(label: const Text('مسودة'), selected: _status == 'draft', onSelected: (_) => setState(() => _status = 'draft')),
              ChoiceChip(label: const Text('مؤرشف'), selected: _status == 'archived', onSelected: (_) => setState(() => _status = 'archived')),
            ]),
            SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('منتج مميز'), value: _featured, activeThumbColor: kOrange, onChanged: (v) => setState(() => _featured = v)),
          ]),
          _card('القسم', [
            DropdownButtonFormField<String?>(
              initialValue: deptSlugs.contains(_department) ? _department : null,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'قسم المنصة'),
              items: [const DropdownMenuItem<String?>(value: null, child: Text('من غير قسم')), for (final s in deptSlugs) DropdownMenuItem<String?>(value: s, child: Text(deptName(s)))],
              onChanged: (v) => setState(() => _department = v),
            ),
            const SizedBox(height: 10),
            if (cats.isNotEmpty)
              DropdownButtonFormField<int?>(
                initialValue: cats.any((c) => _i(c['id']) == _categoryId) ? _categoryId : null,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'قسم في المحل'),
                items: [const DropdownMenuItem<int?>(value: null, child: Text('من غير قسم')), for (final c in cats) DropdownMenuItem<int?>(value: _i(c['id']), child: Text(_t(c['name_ar'])))],
                onChanged: (v) => setState(() => _categoryId = v),
              ),
            if (_t(_p['moda_label']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text('نوع القطعة: ${_t(_p['moda_label'])}', style: const TextStyle(color: kMuted, fontSize: 12.5))),
          ]),
          _card('المقاسات والألوان والمخزون', [
            if (!hasVars) _field(_stock, 'الكمية المتاحة', type: TextInputType.number),
            for (final v in _vars.where((v) => !v.removed))
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(children: [
                  if (v.color != null && _cols.isNotEmpty)
                    SizedBox(
                      width: 74,
                      child: Row(children: [
                        ColorSwatchDot(v.color, size: 18),
                        const SizedBox(width: 5),
                        Expanded(child: Text(_colorName(v.color), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700))),
                      ]),
                    ),
                  Expanded(flex: 3, child: TextField(controller: v.size, decoration: const InputDecoration(labelText: 'المقاس', isDense: true))),
                  const SizedBox(width: 8),
                  Expanded(flex: 2, child: TextField(controller: v.stock, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'الكمية', isDense: true))),
                  IconButton(onPressed: () => setState(() {
                        if (v.id == null) {
                          _vars.remove(v);
                        } else {
                          v.removed = true;
                        }
                      }), icon: const Icon(LucideIcons.trash2, size: 18, color: kSale)),
                ]),
              ),
            TextButton.icon(onPressed: () => setState(() {
                  // one row for each colour, so no colour is left without the new size
                  if (_cols.isEmpty) {
                    _vars.add(_Var());
                  } else {
                    _vars.addAll([for (final c in _cols) _Var(color: c.hex)]);
                  }
                }), icon: const Icon(Icons.add), label: const Text('ضيف مقاس')),
          ]),
          _card('المراجعة', [
            _field(_note, 'ملاحظة للمراجعة (داخلية)', lines: 2, max: 500),
            Row(children: [
              Expanded(child: OutlinedButton(onPressed: busy ? null : () => _save('flag_hide'), child: const Text('علّم وخبّيه'))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton(style: FilledButton.styleFrom(backgroundColor: kOk), onPressed: busy ? null : () => _save('approve'), child: const Text('احفظ واعتمد'))),
            ]),
            const SizedBox(height: 8),
            OutlinedButton.icon(onPressed: busy ? null : _smartFix, icon: const Icon(Icons.auto_fix_high, size: 18), label: Text(_busy == 'fix' ? 'جارٍ الإصلاح…' : 'إصلاح ذكي للبيانات')),
          ]),
          if (_error != null)
            Container(margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)), onPressed: busy ? null : () => _save('save'), child: _busy == 'save' ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('احفظ التعديلات')),
          const SizedBox(height: 10),
          OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: kSale, minimumSize: const Size.fromHeight(48)), onPressed: busy ? null : _delete, icon: const Icon(LucideIcons.trash2, size: 18), label: const Text('احذف المنتج')),
        ],
      ),
    );
  }
}
