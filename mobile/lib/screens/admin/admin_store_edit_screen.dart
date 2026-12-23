import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../util/app_links.dart';
import '../../widgets/app_states.dart';

String _t(Object? v) => v == null ? '' : v.toString();

/// Edit a store's own details from the admin app: name, phone, visibility, delivery mode, status.
class AdminStoreEditScreen extends StatefulWidget {
  const AdminStoreEditScreen({super.key, required this.slug});

  final String slug;

  @override
  State<AdminStoreEditScreen> createState() => _AdminStoreEditScreenState();
}

class _AdminStoreEditScreenState extends State<AdminStoreEditScreen> {
  late Future<Map<String, dynamic>> _future = _load();
  final _form = GlobalKey<FormState>();
  final _nameAr = TextEditingController();
  final _nameEn = TextEditingController();
  final _phone = TextEditingController();
  final _zone = TextEditingController();
  final _sort = TextEditingController();
  Map<String, dynamic> _orig = {};
  String _status = 'active';
  String _delivery = 'store';
  bool _hidden = false;
  bool _featured = false;
  bool _showEmpty = false;
  bool _busy = false;
  String? _error;
  final _ownRate = TextEditingController();
  final _defRate = TextEditingController();
  String _defaultRate = '';
  bool _commissionLoaded = false;

  Future<void> _loadCommission() async {
    if (_commissionLoaded) return;
    _commissionLoaded = true;
    try {
      final r = await context.read<AdminRepository>().commission();
      final settings = r['settings'] is Map ? Map<String, dynamic>.from(r['settings'] as Map) : <String, dynamic>{};
      final over = (r['overrides'] is List ? r['overrides'] as List : const []).whereType<Map>().where((o) => _t(o['slug']) == widget.slug).toList();
      if (!mounted) return;
      setState(() {
        _defaultRate = _t(settings['defaultRate']);
        _defRate.text = _defaultRate;
        _ownRate.text = over.isEmpty ? '' : _t(over.first['rate']);
      });
    } catch (_) {}
  }

  Future<void> _saveRate() async {
    final raw = _ownRate.text.trim();
    final v = raw.isEmpty ? null : num.tryParse(raw);
    if (raw.isNotEmpty && (v == null || v < 0 || v > 100)) return _snack('النسبة بين 0 و100');
    try {
      await context.read<AdminRepository>().saveStoreCommission(widget.slug, v);
      _snack(v == null ? 'المحل بقى على النسبة العامة' : 'اتحفظت نسبة المحل');
    } catch (e) {
      _snack(errorText(e));
    }
  }

  Future<void> _saveDefaultRate() async {
    final v = num.tryParse(_defRate.text.trim());
    if (v == null || v < 0 || v > 100) return _snack('النسبة بين 0 و100');
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('تغيير النسبة العامة؟'),
        content: const Text('بتأثر على كل المحلات اللي مالهاش نسبة خاصة.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('احفظ'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().saveCommissionSettings(defaultRate: v);
      setState(() => _defaultRate = _defRate.text.trim());
      _snack('اتحفظت النسبة العامة');
    } catch (e) {
      _snack(errorText(e));
    }
  }

  void _snack(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<void> _deleteStore() async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حذف المحل نهائيًا؟'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('هيتمسح المحل بكل منتجاته وطلباته وصوره وحساب صاحبه. مفيش رجوع.', style: TextStyle(color: kSale)),
          const SizedBox(height: 10),
          Text('اكتب ${widget.slug} للتأكيد'),
          TextField(controller: c, textDirection: TextDirection.ltr),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('احذف نهائي'))],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AdminRepository>().deleteStore(widget.slug, c.text.trim());
      if (!mounted) return;
      _snack('اتحذف المحل');
      Navigator.of(context).popUntil((r) => r.isFirst);
    } catch (e) {
      _snack(errorText(e));
    }
  }

  Future<Map<String, dynamic>> _load() async {
    _loadCommission();
    final all = await context.read<AdminRepository>().adminStoreList();
    final s = all.firstWhere((e) => _t(e['slug']) == widget.slug, orElse: () => <String, dynamic>{});
    if (s.isEmpty) throw StateError('store_missing');
    _orig = s;
    _nameAr.text = _t(s['name_ar']);
    _nameEn.text = _t(s['name_en']);
    _phone.text = _t(s['phone']);
    _zone.text = _t(s['delivery_zone']);
    _sort.text = _t(s['sort_order']);
    _status = _t(s['status']) == 'suspended' ? 'suspended' : 'active';
    _delivery = _t(s['delivery_mode']) == 'platform' ? 'platform' : 'store';
    _hidden = s['hidden'] == true;
    _featured = s['featured'] == true;
    _showEmpty = s['show_when_empty'] == true;
    return s;
  }

  @override
  void dispose() {
    for (final c in [_nameAr, _nameEn, _phone, _zone, _sort, _ownRate, _defRate]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final body = <String, dynamic>{};
    void put(String k, Object? now) {
      if (_t(_orig[k]) != _t(now)) body[k] = now;
    }

    put('name_ar', _nameAr.text.trim());
    put('name_en', _nameEn.text.trim());
    put('phone', _phone.text.trim());
    put('delivery_zone', _zone.text.trim());
    if (_t(_orig['sort_order']) != _sort.text.trim()) body['sort_order'] = int.parse(_sort.text.trim());
    put('status', _status);
    put('delivery_mode', _delivery);
    if ((_orig['hidden'] == true) != _hidden) body['hidden'] = _hidden;
    if ((_orig['featured'] == true) != _featured) body['featured'] = _featured;
    if ((_orig['show_when_empty'] == true) != _showEmpty) body['show_when_empty'] = _showEmpty;
    if (body.isEmpty) {
      Navigator.pop(context, false);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AdminRepository>().updateStore(widget.slug, body);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحفظت بيانات المحل')));
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  /// Shows credentials / a link once, with copy and a WhatsApp button to the store's phone.
  Future<void> _share({required String title, required String body}) async {
    final phone = _phone.text.trim();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SelectableText(body, textDirection: TextDirection.ltr, style: const TextStyle(height: 1.6)),
        actions: [
          TextButton(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: body));
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتنسخت')));
            },
            child: const Text('نسخ'),
          ),
          if (RegExp(r'^01[0-9]{9}$').hasMatch(phone))
            TextButton(
              onPressed: () => openAppLink(context, 'https://wa.me/2$phone?text=${Uri.encodeComponent(body)}', external: true),
              child: const Text('ابعت واتساب'),
            ),
          FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('تمام')),
        ],
      ),
    );
  }

  Future<void> _resetPassword() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('كلمة مرور جديدة؟'),
        content: const Text('هتتولّد كلمة مرور جديدة لصاحب المحل، وهيتسجّل خروجه من كل الأجهزة. الكلمة القديمة مش هتشتغل تاني.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('أيوه، ولّد')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    try {
      final c = await context.read<AdminRepository>().resetStorePassword(widget.slug);
      if (!mounted) return;
      await _share(title: 'بيانات دخول المحل', body: 'الإيميل: ${_t(c['email'])}\nكلمة المرور: ${_t(c['password'])}\nرابط الدخول: ${_t(c['loginUrl'])}');
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _setupLink() async {
    try {
      final c = await context.read<AdminRepository>().storeSetupLink(widget.slug);
      if (!mounted) return;
      await _share(title: 'رابط إعداد الحساب', body: 'افتح الرابط ده واختار كلمة مرورك (صالح 7 أيام):\n${_t(c['url'])}');
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'تعديل المحل', subtitle: widget.slug),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(() => _future = _load()));
          return Form(
            key: _form,
            autovalidateMode: AutovalidateMode.onUserInteraction,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 40),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              children: [
                TextFormField(controller: _nameAr, decoration: const InputDecoration(labelText: 'اسم المحل (عربي)'), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب اسم المحل' : null),
                const SizedBox(height: 12),
                TextFormField(controller: _nameEn, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'اسم المحل (إنجليزي)'), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب الاسم بالإنجليزي' : null),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  textDirection: TextDirection.ltr,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  decoration: const InputDecoration(labelText: 'موبايل المحل', hintText: '01XXXXXXXXX'),
                  validator: (v) => RegExp(r'^01[0125][0-9]{8}$').hasMatch((v ?? '').trim()) ? null : 'اكتب رقم موبايل مصري صحيح',
                ),
                const SizedBox(height: 12),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: TextFormField(controller: _zone, decoration: const InputDecoration(labelText: 'منطقة الاستلام'))),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _sort,
                        keyboardType: TextInputType.number,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        decoration: const InputDecoration(labelText: 'الترتيب', helperText: 'الأصغر يظهر الأول'),
                        validator: (v) => int.tryParse((v ?? '').trim()) == null ? 'اكتب رقم' : null,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                const Text('الحالة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 8),
                Wrap(spacing: 8, children: [
                  ChoiceChip(label: const Text('نشط'), selected: _status == 'active', onSelected: (_) => setState(() => _status = 'active')),
                  ChoiceChip(label: const Text('موقوف'), selected: _status == 'suspended', onSelected: (_) => setState(() => _status = 'suspended')),
                ]),
                const SizedBox(height: 14),
                const Text('التوصيل', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 8),
                Wrap(spacing: 8, children: [
                  ChoiceChip(label: const Text('المحل بيوصّل'), selected: _delivery == 'store', onSelected: (_) => setState(() => _delivery = 'store')),
                  ChoiceChip(label: const Text('Twist بيوصّل'), selected: _delivery == 'platform', onSelected: (_) => setState(() => _delivery = 'platform')),
                ]),
                const SizedBox(height: 8),
                SwitchListTile(contentPadding: EdgeInsets.zero, value: _featured, onChanged: (v) => setState(() => _featured = v), title: const Text('محل مميّز'), subtitle: const Text('بيظهر في المقدمة')),
                SwitchListTile(contentPadding: EdgeInsets.zero, value: _hidden, onChanged: (v) => setState(() => _hidden = v), title: const Text('مخفي من السوق'), subtitle: const Text('العميل ميشوفوش في الرئيسية والبحث')),
                SwitchListTile(contentPadding: EdgeInsets.zero, value: _showEmpty, onChanged: (v) => setState(() => _showEmpty = v), title: const Text('يظهر حتى لو من غير منتجات')),
                if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
                const SizedBox(height: 18),
                const Text('حساب صاحب المحل', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: OutlinedButton.icon(onPressed: _setupLink, icon: const Icon(Icons.link_rounded, size: 18), label: const Text('رابط إعداد'))),
                    const SizedBox(width: 10),
                    Expanded(child: OutlinedButton.icon(onPressed: _resetPassword, icon: const Icon(Icons.lock_reset_rounded, size: 18), label: const Text('كلمة مرور جديدة'))),
                  ],
                ),
                const SizedBox(height: 18),
                const Text('عمولة تويست', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                const SizedBox(height: 4),
                Text(_defaultRate.isEmpty ? '' : 'النسبة العامة الحالية: $_defaultRate% من سعر المنتجات بعد خصم المحل.', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(child: TextField(controller: _ownRate, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'نسبة خاصة بالمحل % (فاضي = العامة)', isDense: true))),
                  const SizedBox(width: 8),
                  OutlinedButton(onPressed: _saveRate, child: const Text('حفظ')),
                ]),
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(child: TextField(controller: _defRate, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'النسبة العامة % (كل المحلات)', isDense: true))),
                  const SizedBox(width: 8),
                  OutlinedButton(onPressed: _saveDefaultRate, child: const Text('حفظ')),
                ]),
                const SizedBox(height: 18),
                FilledButton(
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                  onPressed: _busy ? null : _save,
                  child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('حفظ التعديلات', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: kSale, minimumSize: const Size.fromHeight(48)), onPressed: _deleteStore, icon: const Icon(Icons.delete_forever_outlined, size: 18), label: const Text('حذف المحل نهائيًا')),
              ],
            ),
          );
        },
      ),
    );
  }
}
