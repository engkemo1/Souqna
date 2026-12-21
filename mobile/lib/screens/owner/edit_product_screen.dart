import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

/// Full product editor: name, description, price and sale, stock per variant, material/care, status and visibility.
/// Photos, colours, sizes and every other setting are sent back untouched, so nothing is lost.
class EditProductScreen extends StatefulWidget {
  const EditProductScreen({super.key, required this.productId});

  final int productId;

  @override
  State<EditProductScreen> createState() => _EditProductScreenState();
}

class _EditProductScreenState extends State<EditProductScreen> {
  Map<String, dynamic>? _p;
  Object? _loadError;
  bool _saving = false;
  String? _error;

  final _name = TextEditingController();
  final _desc = TextEditingController();
  final _price = TextEditingController();
  final _compare = TextEditingController();
  final _stock = TextEditingController();
  final _material = TextEditingController();
  final _care = TextEditingController();
  final _badge = TextEditingController();
  final Map<int, TextEditingController> _variantStock = {};
  String _status = 'active';
  bool _featured = false;
  bool _isNew = false;
  bool _noReturn = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [_name, _desc, _price, _compare, _stock, _material, _care, _badge, ..._variantStock.values]) {
      c.dispose();
    }
    super.dispose();
  }

  Map? _m(Object? v) => v is Map ? v : null;
  List _l(Object? v) => v is List ? v : const [];

  Future<void> _load() async {
    setState(() {
      _p = null;
      _loadError = null;
    });
    try {
      final p = await context.read<Repository>().ownerProductFull(widget.productId);
      _name.text = (_m(p['name'])?['ar'] ?? '').toString();
      _desc.text = (_m(p['description'])?['ar'] ?? '').toString();
      _price.text = ((p['price'] as num?) ?? 0).round().toString();
      _compare.text = p['compareAt'] is num ? (p['compareAt'] as num).round().toString() : '';
      _stock.text = '${p['stockCount'] ?? 0}';
      _material.text = (p['material'] ?? '').toString();
      _care.text = (p['care'] ?? '').toString();
      _badge.text = (p['badgeText'] ?? '').toString();
      for (final v in _l(p['variants'])) {
        if (v is Map && v['id'] is num) _variantStock[(v['id'] as num).toInt()] = TextEditingController(text: '${v['stock'] ?? 0}');
      }
      _status = ['active', 'draft', 'archived'].contains(p['status']) ? p['status'] as String : 'active';
      _featured = p['featured'] == true;
      _isNew = p['isNewFlag'] == true;
      _noReturn = p['noReturn'] == true;
      if (mounted) setState(() => _p = p);
    } catch (e) {
      if (mounted) setState(() => _loadError = e);
    }
  }

  Future<void> _save() async {
    final p = _p!;
    final name = _name.text.trim();
    final price = int.tryParse(_price.text.trim()) ?? 0;
    final compare = int.tryParse(_compare.text.trim());
    if (name.length < 2) return setState(() => _error = 'اكتب اسم المنتج.');
    if (price < 1) return setState(() => _error = 'اكتب سعر صحيح.');
    if (compare != null && compare > 0 && compare <= price) return setState(() => _error = 'السعر قبل الخصم لازم يكون أكبر من السعر.');
    final variants = [
      for (final v in _l(p['variants']))
        if (v is Map)
          {
            'id': v['id'],
            'color': v['color'],
            'size': v['size'],
            'sku': v['sku'],
            'barcode': v['barcode'],
            'stock': int.tryParse(_variantStock[(v['id'] as num?)?.toInt()]?.text.trim() ?? '') ?? (v['stock'] ?? 0),
          }
    ];
    final body = <String, dynamic>{
      'name_ar': name,
      'name_en': (_m(p['name'])?['en'] ?? '').toString(),
      'description_ar': _desc.text.trim(),
      'description_en': (_m(p['description'])?['en'] ?? '').toString(),
      'price': price,
      'compare_at_price': (compare != null && compare > 0) ? compare : null,
      'sale_ends_at': (compare != null && compare > 0) ? p['saleEndsAt'] : null,
      'cost': p['cost'],
      'sku': p['sku'],
      'category_id': p['categoryId'],
      'department': (p['department'] ?? '').toString().isEmpty ? null : p['department'],
      'audience': (p['audience'] ?? '').toString().isEmpty ? null : p['audience'],
      'moda_key': (p['modaKey'] ?? '').toString().isEmpty ? null : p['modaKey'],
      'style_level': p['styleLevel'],
      'attrs': p['attrs'] ?? {},
      'material': _material.text.trim(),
      'care': _care.text.trim(),
      'badge_text': _badge.text.trim().isEmpty ? null : _badge.text.trim(),
      'badge_tone': (p['badgeTone'] ?? '').toString().isEmpty ? null : p['badgeTone'],
      'status': _status,
      'featured': _featured,
      'is_new': _isNew,
      'no_return': _noReturn,
      'colors': _l(p['colors']),
      'sizes': _l(p['sizes']).map((e) => e.toString()).toList(),
      'variants': variants,
      'track_stock': p['trackStock'] == true,
      'stock': int.tryParse(_stock.text.trim()) ?? 0,
      'low_stock_at': p['lowStockAt'] ?? 5,
      'media': [for (final m in _l(p['media'])) if (m is Map && m['id'] is num) (m['id'] as num).toInt()],
      'primary_media_id': () {
        for (final m in _l(p['media'])) {
          if (m is Map && m['primary'] == true && m['id'] is num) return (m['id'] as num).toInt();
        }
        return null;
      }(),
    };
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<Repository>().saveOwnerProductFull(widget.productId, body);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _saving = false);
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

  @override
  Widget build(BuildContext context) {
    final p = _p;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'تعديل المنتج'),
      body: _loadError != null
          ? ErrorView(message: errorText(_loadError), onRetry: _load)
          : p == null
              ? const LoadingView()
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 120),
                  children: [
                    if (_l(p['media']).isNotEmpty)
                      SizedBox(
                        height: 92,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: _l(p['media']).length,
                          separatorBuilder: (_, __) => const SizedBox(width: 8),
                          itemBuilder: (_, i) {
                            final m = _l(p['media'])[i];
                            final url = MediaImage.fromJson(m)?.url(preferred: 'thumb');
                            return ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: SizedBox(width: 74, height: 92, child: url == null ? Container(color: kSurface) : NetImage(url: url)),
                            );
                          },
                        ),
                      ),
                    const SizedBox(height: 12),
                    _card('البيانات الأساسية', [
                      TextField(controller: _name, decoration: const InputDecoration(labelText: 'اسم المنتج')),
                      const SizedBox(height: 10),
                      TextField(controller: _desc, minLines: 3, maxLines: 6, decoration: const InputDecoration(labelText: 'الوصف')),
                      const SizedBox(height: 10),
                      TextField(controller: _badge, decoration: const InputDecoration(labelText: 'شارة على المنتج (اختياري)')),
                    ]),
                    _card('السعر', [
                      Row(children: [
                        Expanded(child: TextField(controller: _price, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'السعر ج.م'))),
                        const SizedBox(width: 10),
                        Expanded(child: TextField(controller: _compare, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'قبل الخصم (اختياري)'))),
                      ]),
                    ]),
                    _card('المخزون', [
                      if (_variantStock.isEmpty)
                        TextField(controller: _stock, keyboardType: TextInputType.number, enabled: p['trackStock'] == true, decoration: InputDecoration(labelText: 'الكمية المتاحة', helperText: p['trackStock'] == true ? null : 'المخزون مش متتبّع لالمنتج ده'))
                      else
                        for (final v in _l(p['variants']))
                          if (v is Map && v['id'] is num)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: Row(children: [
                                Expanded(child: Text([v['color'], v['size']].where((e) => e != null && e.toString().isNotEmpty).join(' · '), style: const TextStyle(fontWeight: FontWeight.w700))),
                                SizedBox(width: 96, child: TextField(controller: _variantStock[(v['id'] as num).toInt()], keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'كمية'))),
                              ]),
                            ),
                    ]),
                    _card('تفاصيل', [
                      TextField(controller: _material, decoration: const InputDecoration(labelText: 'الخامة')),
                      const SizedBox(height: 10),
                      TextField(controller: _care, minLines: 1, maxLines: 3, decoration: const InputDecoration(labelText: 'تعليمات الغسيل والعناية')),
                    ]),
                    _card('العرض', [
                      SegmentedButton<String>(
                        segments: const [ButtonSegment(value: 'active', label: Text('ظاهر')), ButtonSegment(value: 'draft', label: Text('مخفي')), ButtonSegment(value: 'archived', label: Text('مؤرشف'))],
                        selected: {_status},
                        onSelectionChanged: (s) => setState(() => _status = s.first),
                      ),
                      SwitchListTile(contentPadding: EdgeInsets.zero, value: _featured, activeThumbColor: kOrange, onChanged: (v) => setState(() => _featured = v), title: const Text('منتج مميّز')),
                      SwitchListTile(contentPadding: EdgeInsets.zero, value: _isNew, activeThumbColor: kOrange, onChanged: (v) => setState(() => _isNew = v), title: const Text('جديد')),
                      SwitchListTile(contentPadding: EdgeInsets.zero, value: _noReturn, activeThumbColor: kOrange, onChanged: (v) => setState(() => _noReturn = v), title: const Text('مفيش استرجاع')),
                    ]),
                    if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
                    FilledButton.icon(
                      onPressed: _saving ? null : _save,
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
                      icon: const Icon(LucideIcons.check, size: 20),
                      label: Text(_saving ? 'بيتحفظ…' : 'حفظ التعديلات', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                    ),
                  ],
                ),
    );
  }
}
