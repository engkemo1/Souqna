import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'admin_product_edit_screen.dart';
import 'admin_store_edit_screen.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);

/// Step 1: pick a store (searchable). Step 2: its products, with quick editing.
class AdminProductsScreen extends StatefulWidget {
  const AdminProductsScreen({super.key});

  @override
  State<AdminProductsScreen> createState() => _AdminProductsScreenState();
}

class _AdminProductsScreenState extends State<AdminProductsScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  String _term = '';

  Future<List<Map<String, dynamic>>> _load() => context.read<AdminRepository>().adminStoreList();

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'المنتجات', subtitle: 'اختار المحل'),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
            child: TextField(
              onChanged: (v) => setState(() => _term = v.trim()),
              decoration: const InputDecoration(hintText: 'ابحث باسم المحل', prefixIcon: Icon(Icons.search)),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _refresh,
              child: FutureBuilder<List<Map<String, dynamic>>>(
                future: _future,
                builder: (context, snap) {
                  if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
                  if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
                  final stores = snap.requireData.where((s) => _term.isEmpty || _t(s['name_ar']).contains(_term) || _t(s['slug']).contains(_term.toLowerCase())).toList();
                  if (stores.isEmpty) return scrollableState(context, const EmptyView(message: 'مفيش محلات بالاسم ده.'));
                  return ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 6, 12, 24),
                    itemCount: stores.length,
                    itemBuilder: (context, i) {
                      final s = stores[i];
                      final active = _t(s['status']) == 'active';
                      return Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                        child: ListTile(
                          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AdminStoreProductsScreen(slug: _t(s['slug']), name: _t(s['name_ar'])))),
                          leading: CircleAvatar(backgroundColor: kNavy, child: Text(_t(s['name_ar']).isEmpty ? '؟' : _t(s['name_ar']).characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
                          title: Text(_t(s['name_ar']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                          subtitle: Text('${_i(s['products_count'])} منتج${active ? '' : ' · غير نشط'}', style: TextStyle(color: active ? kMuted : kSale, fontSize: 12.5)),
                          trailing: IconButton(
                            tooltip: 'تعديل بيانات المحل',
                            icon: const Icon(Icons.edit_outlined, color: kNavy),
                            onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AdminStoreEditScreen(slug: _t(s['slug'])))).then((_) => _refresh()),
                          ),
                        ),
                      );
                    },
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}

const _statuses = <String, String>{'active': 'نشط', 'draft': 'مسودة', 'archived': 'مؤرشف'};

/// All products of one store: search, status filter, tap to edit price / stock / status / featured.
class AdminStoreProductsScreen extends StatefulWidget {
  const AdminStoreProductsScreen({super.key, required this.slug, required this.name});

  final String slug;
  final String name;

  @override
  State<AdminStoreProductsScreen> createState() => _AdminStoreProductsScreenState();
}

class _AdminStoreProductsScreenState extends State<AdminStoreProductsScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();
  String _term = '';
  String _status = 'all';

  Future<List<Map<String, dynamic>>> _load() => context.read<AdminRepository>().storeProducts(widget.slug);

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  Future<void> _pin(Map<String, dynamic> p) async {
    final on = p['featured'] != true;
    try {
      await context.read<AdminRepository>().pinStoreProduct(widget.slug, _i(p['id']), on);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(on ? 'اتثبّت في أول صفحة المحل' : 'اتشال التثبيت')));
      _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _edit(Map<String, dynamic> p) async {
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => AdminProductEditScreen(productId: _i(p['id']))));
    if (changed == true) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: widget.name.isEmpty ? 'المنتجات' : widget.name, subtitle: 'المنتجات'),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          final items = all.where((p) {
            if (_status != 'all' && _t(p['status']) != _status) return false;
            return _term.isEmpty || _t(p['name_ar']).contains(_term) || _t(p['name_en']).toLowerCase().contains(_term.toLowerCase());
          }).toList();
          final out = all.where((p) => _i(p['stock']) <= 0 && _t(p['status']) == 'active').length;
          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
                child: TextField(
                  onChanged: (v) => setState(() => _term = v.trim()),
                  decoration: InputDecoration(hintText: 'ابحث في ${all.length} منتج', prefixIcon: const Icon(Icons.search)),
                ),
              ),
              SizedBox(
                height: 48,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  children: [
                    for (final e in {'all': 'الكل', ..._statuses}.entries)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                        child: ChoiceChip(
                          label: Text(e.key == 'all' ? 'الكل (${all.length})' : '${e.value} (${all.where((p) => _t(p['status']) == e.key).length})'),
                          selected: _status == e.key,
                          onSelected: (_) => setState(() => _status = e.key),
                        ),
                      ),
                  ],
                ),
              ),
              if (out > 0)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.fromLTRB(12, 0, 12, 6),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
                  child: Text('$out منتج نشط مخزونه خلص', style: const TextStyle(color: kSale, fontWeight: FontWeight.w700, fontSize: 12.5)),
                ),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _refresh,
                  child: items.isEmpty
                      ? scrollableState(context, const EmptyView(message: 'مفيش منتجات بالفلتر ده.'))
                      : ListView.builder(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(12, 4, 12, 24),
                          itemCount: items.length,
                          itemBuilder: (context, i) => _ProductRow(product: items[i], onTap: () => _edit(items[i]), onPin: () => _pin(items[i])),
                        ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  const _ProductRow({required this.product, required this.onTap, required this.onPin});

  final Map<String, dynamic> product;
  final VoidCallback onTap;
  final VoidCallback onPin;

  @override
  Widget build(BuildContext context) {
    final p = product;
    final stock = _i(p['stock']);
    final status = _t(p['status']);
    final hasVariants = _i(p['variants']) > 0;
    final stockColor = stock <= 0 ? kSale : (stock <= 5 ? kOrangeInk : kOk);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        if (p['featured'] == true) const Padding(padding: EdgeInsetsDirectional.only(end: 4), child: Icon(Icons.star_rounded, size: 17, color: kOrange)),
                        Expanded(child: Text(_t(p['name_ar']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, height: 1.3))),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        _chip(stock <= 0 ? 'خلص' : (hasVariants ? 'المخزون $stock (متغيّرات)' : 'المخزون $stock'), stockColor),
                        if (status != 'active') _chip(_statuses[status] ?? status, kMuted),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Text(formatEgp(_i(p['price'])), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
              IconButton(visualDensity: VisualDensity.compact, tooltip: p['featured'] == true ? 'شيل التثبيت' : 'ثبّت في أول المحل', onPressed: onPin, icon: Icon(p['featured'] == true ? Icons.push_pin : Icons.push_pin_outlined, size: 20, color: p['featured'] == true ? kOrange : kMuted)),
              const Icon(Icons.edit_outlined, size: 18, color: kMuted),
            ],
          ),
        ),
      ),
    );
  }

  Widget _chip(String text, Color c) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(color: c, fontSize: 11.5, fontWeight: FontWeight.w700)),
      );
}

class _ProductEditor extends StatefulWidget {
  const _ProductEditor({required this.slug, required this.product});

  final String slug;
  final Map<String, dynamic> product;

  @override
  State<_ProductEditor> createState() => _ProductEditorState();
}

class _ProductEditorState extends State<_ProductEditor> {
  final _form = GlobalKey<FormState>();
  late final _price = TextEditingController(text: '${_i(widget.product['price'])}');
  late final _stock = TextEditingController(text: '${_i(widget.product['stock'])}');
  late String _status = _statuses.containsKey(_t(widget.product['status'])) ? _t(widget.product['status']) : 'active';
  late bool _featured = widget.product['featured'] == true;
  bool _busy = false;
  String? _error;

  bool get _hasVariants => _i(widget.product['variants']) > 0;

  @override
  void dispose() {
    _price.dispose();
    _stock.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final p = widget.product;
    final body = <String, dynamic>{};
    final price = int.parse(_price.text.trim());
    if (price != _i(p['price'])) body['price'] = price;
    if (!_hasVariants) {
      final stock = int.parse(_stock.text.trim());
      if (stock != _i(p['stock'])) body['stock'] = stock;
    }
    if (_status != _t(p['status'])) body['status'] = _status;
    if (_featured != (p['featured'] == true)) body['featured'] = _featured;
    if (body.isEmpty) {
      Navigator.pop(context, false);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().updateStoreProduct(widget.slug, _i(p['id']), body);
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  String? _digits(String? v, {required int min, required int max, required String label}) {
    final n = int.tryParse((v ?? '').trim());
    if (n == null) return 'اكتب $label';
    if (n < min || n > max) return '$label لازم بين $min و$max';
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + inset),
      child: Form(
        key: _form,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_t(widget.product['name_ar']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: kNavy)),
              const SizedBox(height: 14),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _price,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: const InputDecoration(labelText: 'السعر (ج.م)'),
                      validator: (v) => _digits(v, min: 1, max: 1000000, label: 'السعر'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: TextFormField(
                      controller: _stock,
                      enabled: !_hasVariants,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: InputDecoration(labelText: 'المخزون', helperText: _hasVariants ? 'بيتعدّل لكل متغيّر من المحل' : null),
                      validator: (v) => _hasVariants ? null : _digits(v, min: 0, max: 100000, label: 'المخزون'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const Text('الحالة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                children: [
                  for (final e in _statuses.entries)
                    ChoiceChip(label: Text(e.value), selected: _status == e.key, onSelected: (_) => setState(() => _status = e.key)),
                ],
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _featured,
                onChanged: (v) => setState(() => _featured = v),
                title: const Text('منتج مميّز', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                subtitle: const Text('بيظهر الأول في صفحة المحل'),
              ),
              if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: _busy ? null : _save,
                child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('حفظ', style: TextStyle(fontWeight: FontWeight.w900)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
