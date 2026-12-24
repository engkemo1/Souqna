import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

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
    _primaryId = media.where((m) => m['is_primary'] == true).map((m) => _i(m['id'])).firstOrNull ?? (media.isEmpty ? null : _i(media.first['id']));
    for (final v in _vars) {
      v.size.dispose();
      v.stock.dispose();
    }
    _vars
      ..clear()
      ..addAll(_l(p['variants']).map(_m).map((v) => _Var(id: _i(v['id']), size: _t(v['size']), color: _t(v['color']).isEmpty ? null : _t(v['color']), stock: '${_i(v['stock'])}')));
  }

  Color _hex(String? h) {
    final s = (h ?? '').replaceFirst('#', '');
    return RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(s) ? Color(int.parse('FF$s', radix: 16)) : kLine;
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
    final adds = kept.where((v) => v.id == null && v.size.text.trim().isNotEmpty).toList();
    final origById = {for (final v in _l(_p['variants']).map(_m)) _i(v['id']): v};
    final renames = [
      for (final v in existing)
        if (_t(origById[v.id]?['size']).trim() != v.size.text.trim() || (_t(origById[v.id]?['color']).isEmpty ? null : _t(origById[v.id]?['color'])) != v.color) {'id': v.id, 'size': v.size.text.trim(), 'color': v.color},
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
      if (removed.isNotEmpty || renames.isNotEmpty || adds.isNotEmpty)
        'variants_edit': {
          if (removed.isNotEmpty) 'remove': removed,
          if (renames.isNotEmpty) 'rename': renames,
          if (adds.isNotEmpty) 'add': [for (final v in adds) {'size': v.size.text.trim(), 'color': v.color, 'stock': int.tryParse(v.stock.text.trim()) ?? 0}],
        },
      if (existing.isNotEmpty) 'variants_stock': [for (final v in existing) {'id': v.id, 'stock': int.tryParse(v.stock.text.trim()) ?? 0}],
      if (existing.isEmpty && adds.isEmpty) 'stock': int.tryParse(_stock.text.trim()) ?? 0,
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
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('احذف')),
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
              height: 128,
              child: ListView(scrollDirection: Axis.horizontal, children: [
                for (final m in media)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 10),
                    child: Stack(children: [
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
                  ),
              ]),
            ),
            const SizedBox(height: 6),
            const Text('اضغط على صورة عشان تبقى الأساسية. X لحذفها (بيتنفذ مع الحفظ).', style: TextStyle(color: kMuted, fontSize: 11.5)),
            const SizedBox(height: 8),
            OutlinedButton.icon(onPressed: busy ? null : _enhance, icon: _busy == 'enhance' ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(LucideIcons.sparkles, size: 18), label: const Text('تحسين إضاءة وجودة الصور تلقائياً')),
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
                  if (v.color != null) Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: CircleAvatar(radius: 10, backgroundColor: _hex(v.color))),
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
            TextButton.icon(onPressed: () => setState(() => _vars.add(_Var())), icon: const Icon(Icons.add), label: const Text('ضيف مقاس')),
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
