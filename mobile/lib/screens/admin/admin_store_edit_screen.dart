import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import 'admin_open_store_panel.dart';
import 'admin_products_screen.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../util/app_links.dart';
import '../../widgets/qr_share_sheet.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../models/media.dart';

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
  final _slug = TextEditingController();
  final _ini = TextEditingController();
  final _logoHex = TextEditingController();
  final _lat = TextEditingController();
  final _lng = TextEditingController();
  MediaImage? _logoImg;
  MediaImage? _coverImg;
  String? _imgBusy;
  final _mapLink = TextEditingController();
  bool _autoWa = false;
  bool _ownerOff = false;
  List<String> _depts = [];
  List<Map<String, dynamic>> _deptList = [];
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
  final _subRate = TextEditingController();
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
        _subRate.text = settings['subscribedRate'] == null ? '' : _t(settings['subscribedRate']);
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
    final subRaw = _subRate.text.trim();
    final sub = subRaw.isEmpty ? null : num.tryParse(subRaw);
    if (subRaw.isNotEmpty && (sub == null || sub < 0 || sub > 100)) return _snack('نسبة المشتركين بين 0 و100');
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
      await context.read<AdminRepository>().saveCommissionSettings(defaultRate: v, subscribedRate: sub);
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
    final repo = context.read<AdminRepository>();
    _loadCommission();
    final all = await repo.adminStoreList();
    final s = all.firstWhere((e) => _t(e['slug']) == widget.slug, orElse: () => <String, dynamic>{});
    if (s.isEmpty) throw StateError('store_missing');
    _orig = s;
    _nameAr.text = _t(s['name_ar']);
    _nameEn.text = _t(s['name_en']);
    _phone.text = _t(s['phone']);
    _zone.text = _t(s['delivery_zone']);
    _sort.text = _t(s['sort_order']);
    _status = _t(s['status']).isEmpty ? 'active' : _t(s['status']); // a waiting shop keeps its status: saving its details is not an approval
    _delivery = _t(s['delivery_mode']) == 'platform' ? 'platform' : 'store';
    _hidden = s['hidden'] == true;
    _featured = s['featured'] == true;
    _showEmpty = s['show_when_empty'] == true;
    _slug.text = _t(s['slug']);
    _ini.text = _t(s['logo_initials']).isNotEmpty ? _t(s['logo_initials']) : _t(s['name_ar']).replaceAll(RegExp(r'\s+'), '').characters.take(2).toString();
    _logoHex.text = _t(s['logo_color']).isNotEmpty ? _t(s['logo_color']) : '#1B1B1B';
    _lat.text = _t(s['lat']);
    _lng.text = _t(s['lng']);
    _autoWa = s['auto_whatsapp'] == true;
    _ownerOff = s['owner_disabled'] == true;
    _depts = (s['departments'] is List ? s['departments'] as List : const []).map((x) => x.toString()).toList();
    try {
      _deptList = await repo.departments();
    } catch (_) {}
    try {
      final me = await repo.storeMe(widget.slug);
      _logoImg = MediaImage.fromJson(me['logo']);
      _coverImg = MediaImage.fromJson(me['cover']);
    } catch (_) {}
    return s;
  }

  @override
  void dispose() {
    for (final c in [_nameAr, _nameEn, _phone, _zone, _sort, _ownRate, _defRate, _subRate, _slug, _ini, _logoHex, _lat, _lng, _mapLink]) {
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
    final slug = _slug.text.trim().toLowerCase();
    if (slug != _t(_orig['slug'])) {
      if (!RegExp(r'^[a-z0-9]+(-[a-z0-9]+)*$').hasMatch(slug) || slug.length < 2) return _snack('الرابط: حروف إنجليزية وأرقام وشرطات بس');
      body['slug'] = slug;
    }
    if (_ini.text.trim() != _t(_orig['logo_initials'])) body['logo_initials'] = _ini.text.trim();
    final hex = _logoHex.text.trim();
    if (hex != _t(_orig['logo_color'])) {
      if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex)) return _snack('لون الشعار لازم يكون زي #1B1B1B');
      body['logo_color'] = hex;
    }
    final la = _lat.text.trim(), ln = _lng.text.trim();
    if (la != _t(_orig['lat']) || ln != _t(_orig['lng'])) {
      final a = la.isEmpty ? null : double.tryParse(la), b = ln.isEmpty ? null : double.tryParse(ln);
      if ((la.isNotEmpty && a == null) || (ln.isNotEmpty && b == null)) return _snack('خط العرض والطول أرقام');
      body['lat'] = a;
      body['lng'] = b;
    }
    if ((_orig['auto_whatsapp'] == true) != _autoWa) body['auto_whatsapp'] = _autoWa;
    if ((_orig['owner_disabled'] == true) != _ownerOff) body['owner_disabled'] = _ownerOff;
    final origDepts = (_orig['departments'] is List ? _orig['departments'] as List : const []).map((x) => x.toString()).toList()..sort();
    if (_depts.join(',') != (List<String>.from(_depts)..sort()).join(',') || (List<String>.from(_depts)..sort()).join(',') != origDepts.join(',')) {
      if (_depts.isEmpty) return _snack('اختار قسم واحد على الأقل');
      body['departments'] = _depts;
    }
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

  Widget _sec(String title, IconData icon, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Container(width: 32, height: 32, decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(10)), child: Icon(icon, size: 18, color: kNavy)),
            const SizedBox(width: 10),
            Text(title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: kNavy)),
          ]),
          const SizedBox(height: 12),
          ...children,
        ]),
      );

  Widget _stat(String label, String value) => Expanded(
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 3),
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
          decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
          child: Column(children: [
            FittedBox(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy))),
            const SizedBox(height: 2),
            Text(label, style: const TextStyle(color: kMuted, fontSize: 11)),
          ]),
        ),
      );

  Future<void> _pickImage(String slot) async {
    final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2400, imageQuality: 90);
    if (f == null || !mounted) return;
    setState(() => _imgBusy = slot);
    try {
      final r = await context.read<AdminRepository>().uploadStoreImage(widget.slug, slot, f.name.isEmpty ? '$slot.jpg' : f.name, await f.readAsBytes());
      final m = MediaImage.fromJson(r['media']);
      if (!mounted) return;
      setState(() => slot == 'logo' ? _logoImg = m : _coverImg = m);
      _snack(slot == 'logo' ? 'اللوجو اتحدّث' : 'الغلاف اتحدّث');
    } catch (e) {
      if (mounted) _snack(errorText(e));
    } finally {
      if (mounted) setState(() => _imgBusy = null);
    }
  }

  Future<void> _removeImage(String slot) async {
    setState(() => _imgBusy = slot);
    try {
      await context.read<AdminRepository>().deleteStoreImage(widget.slug, slot);
      if (mounted) setState(() => slot == 'logo' ? _logoImg = null : _coverImg = null);
    } catch (e) {
      if (mounted) _snack(errorText(e));
    } finally {
      if (mounted) setState(() => _imgBusy = null);
    }
  }

  Widget _imageSlot(String slot, String label, MediaImage? m, {required bool round}) => Expanded(
        child: Column(children: [
          Container(
            height: 90,
            width: round ? 90 : double.infinity,
            decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(round ? 45 : 14), border: Border.all(color: kLine)),
            clipBehavior: Clip.antiAlias,
            child: _imgBusy == slot ? const Center(child: CircularProgressIndicator(strokeWidth: 2.5)) : (m == null ? const Icon(Icons.image_outlined, color: kMuted) : NetImage(url: m.url(preferred: 'md'), fit: slot == 'cover' ? BoxFit.contain : BoxFit.cover)),
          ),
          const SizedBox(height: 6),
          Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            TextButton(onPressed: _imgBusy != null ? null : () => _pickImage(slot), child: Text(m == null ? 'ارفع' : 'غيّر')),
            if (m != null) TextButton(onPressed: _imgBusy != null ? null : () => _removeImage(slot), child: const Text('شيل', style: TextStyle(color: kSale))),
          ]),
        ]),
      );

  /// Pulls latitude/longitude out of a pasted Google Maps link (@lat,lng  or  ?q=lat,lng  or  !3dlat!4dlng).
  void _readMapLink() {
    final t = _mapLink.text.trim();
    final m = RegExp(r'@(-?\d+\.\d+),(-?\d+\.\d+)').firstMatch(t) ?? RegExp(r'[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)').firstMatch(t) ?? RegExp(r'!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)').firstMatch(t) ?? RegExp(r'^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$').firstMatch(t);
    if (m == null) return _snack('مش لاقي إحداثيات في اللينك ده. افتح المكان في جوجل ماب وانسخ اللينك الطويل أو الصق «خط العرض, خط الطول»');
    setState(() {
      _lat.text = m.group(1)!;
      _lng.text = m.group(2)!;
    });
    _snack('اتحدد المكان. افتحه على الخريطة وتأكد قبل الحفظ');
  }

  Color _hexColor() {
    final h = _logoHex.text.trim();
    if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(h)) return kNavy;
    return Color(int.parse('FF${h.substring(1)}', radix: 16));
  }

  String _deptName(String slug) {
    for (final d in _deptList) {
      if (_t(d['slug']) == slug) return _t(d['name_ar']).isEmpty ? slug : _t(d['name_ar']);
    }
    return slug;
  }

  Future<void> _pickDepts() async {
    final chosen = {..._depts};
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => SafeArea(
          child: SizedBox(
            height: MediaQuery.sizeOf(ctx).height * 0.75,
            child: Column(children: [
              const Padding(padding: EdgeInsets.all(8), child: Text('أقسام المحل', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
              Expanded(
                child: ListView(children: [
                  for (final d in _deptList)
                    CheckboxListTile(
                      dense: true,
                      value: chosen.contains(_t(d['slug'])),
                      title: Text(_t(d['name_ar']).isEmpty ? _t(d['slug']) : _t(d['name_ar'])),
                      onChanged: (v) => setS(() => v == true ? chosen.add(_t(d['slug'])) : chosen.remove(_t(d['slug']))),
                    ),
                ]),
              ),
              Padding(padding: const EdgeInsets.all(12), child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: () => Navigator.pop(ctx, true), child: const Text('تمام'))),
            ]),
          ),
        ),
      ),
    );
    if (ok == true) setState(() => _depts = chosen.toList());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'تعديل المحل', subtitle: widget.slug),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(() { _future = _load(); }));
          return Form(
            key: _form,
            autovalidateMode: AutovalidateMode.onUserInteraction,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 40),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              children: [
                Row(children: [
                  _stat('طلبات', _t(_orig['orders_count'])),
                  _stat('مبيعات', _t(_orig['revenue']).isEmpty ? '0' : (num.tryParse(_t(_orig['revenue'])) ?? 0).round().toString()),
                  _stat('منتجات', _t(_orig['products_count'])),
                ]),
                const SizedBox(height: 14),
                Row(children: [
                  Expanded(child: OutlinedButton.icon(onPressed: () => openAppLink(context, '/s/${widget.slug}'), icon: const Icon(Icons.open_in_new, size: 17), label: const Text('صفحة المحل'))),
                  const SizedBox(width: 8),
                  Expanded(child: OutlinedButton.icon(onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => AdminStoreProductsScreen(slug: widget.slug, name: _nameAr.text.trim()))), icon: const Icon(Icons.inventory_2_outlined, size: 17), label: const Text('المنتجات'))),
                  const SizedBox(width: 8),
                  Expanded(child: OutlinedButton.icon(onPressed: () => showQrShare(context, kind: 'store', url: 'https://twistegy.com/s/${widget.slug}', name: _nameAr.text.trim().isEmpty ? widget.slug : _nameAr.text.trim()), icon: const Icon(Icons.qr_code_2, size: 17), label: const Text('QR'))),
                ]),
                const SizedBox(height: 8),
                FilledButton.icon(onPressed: () => openStorePanel(context, widget.slug), icon: const Icon(Icons.storefront_outlined, size: 18), label: const Text('افتح لوحة المحل (من غير تسجيل دخول)')),
                const SizedBox(height: 14),
                _sec('البيانات الأساسية', Icons.badge_outlined, [
                  TextFormField(controller: _nameAr, decoration: const InputDecoration(labelText: 'اسم المحل (عربي)'), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب اسم المحل' : null),
                  const SizedBox(height: 12),
                  TextFormField(controller: _nameEn, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'اسم المحل (إنجليزي)'), validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب الاسم بالإنجليزي' : null),
                  const SizedBox(height: 12),
                  TextFormField(controller: _slug, textDirection: TextDirection.ltr, decoration: InputDecoration(labelText: 'رابط المتجر', helperText: 'twistegy.com/s/${_slug.text.trim()} — الرابط القديم بيحوّل للجديد'), onChanged: (_) => setState(() {})),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _phone,
                    keyboardType: TextInputType.phone,
                    textDirection: TextDirection.ltr,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    decoration: const InputDecoration(labelText: 'موبايل المحل', hintText: '01XXXXXXXXX'),
                    validator: (v) => RegExp(r'^01[0125][0-9]{8}$').hasMatch((v ?? '').trim()) ? null : 'اكتب رقم موبايل مصري صحيح',
                  ),
                  const SizedBox(height: 8),
                  Row(children: [
                    Expanded(child: OutlinedButton.icon(onPressed: () => openAppLink(context, 'tel:${_phone.text.trim()}', external: true), icon: const Icon(Icons.call_outlined, size: 17), label: const Text('اتصال'))),
                    const SizedBox(width: 8),
                    Expanded(child: OutlinedButton.icon(onPressed: () => openAppLink(context, 'https://wa.me/2${_phone.text.trim()}', external: true), icon: const Icon(Icons.chat_outlined, size: 17), label: const Text('واتساب'))),
                  ]),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _sort,
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    decoration: const InputDecoration(labelText: 'ترتيب الظهور', helperText: 'الأصغر يظهر الأول'),
                    validator: (v) => int.tryParse((v ?? '').trim()) == null ? 'اكتب رقم' : null,
                  ),
                ]),
                _sec('شعار بالحروف', Icons.palette_outlined, [
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(width: 52, height: 52, alignment: Alignment.center, decoration: BoxDecoration(color: _hexColor(), shape: BoxShape.circle), child: Text(_ini.text, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18))),
                    const SizedBox(width: 12),
                    Expanded(child: TextFormField(controller: _ini, maxLength: 2, decoration: const InputDecoration(labelText: 'أول حرفين', counterText: ''), onChanged: (_) => setState(() {}))),
                    const SizedBox(width: 12),
                    Expanded(child: TextFormField(controller: _logoHex, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'اللون', hintText: '#1B1B1B'), onChanged: (_) => setState(() {}))),
                  ]),
                  const SizedBox(height: 6),
                  Wrap(spacing: 8, children: [
                    for (final c in const ['#1B1B1B', '#03244D', '#F8620A', '#157337', '#C62828', '#6B21A8', '#0F766E', '#B45309'])
                      GestureDetector(
                        onTap: () => setState(() => _logoHex.text = c),
                        child: Container(width: 30, height: 30, decoration: BoxDecoration(color: Color(int.parse('FF${c.substring(1)}', radix: 16)), shape: BoxShape.circle, border: Border.all(color: _logoHex.text.toUpperCase() == c ? kOrange : Colors.transparent, width: 3))),
                      ),
                  ]),
                  const SizedBox(height: 6),
                  const Text('بيظهر لو مفيش صورة لوجو مرفوعة. صورة اللوجو والغلاف بترفعها من «افتح لوحة المحل» > بيانات المحل.', style: TextStyle(color: kMuted, fontSize: 12)),
                ]),
                _sec('صور المحل', Icons.photo_library_outlined, [Row(crossAxisAlignment: CrossAxisAlignment.start, children: [_imageSlot('logo', 'اللوجو', _logoImg, round: true), const SizedBox(width: 12), _imageSlot('cover', 'الغلاف', _coverImg, round: false)])]),
                _sec('الأقسام والمكان', Icons.category_outlined, [
                  OutlinedButton.icon(onPressed: _deptList.isEmpty ? null : _pickDepts, icon: const Icon(Icons.edit_outlined, size: 17), label: const Text('اختار أقسام المحل')),
                  const SizedBox(height: 6),
                  Wrap(spacing: 6, runSpacing: 6, children: [for (final d in _depts) Chip(label: Text(_deptName(d)), visualDensity: VisualDensity.compact)]),
                  const SizedBox(height: 12),
                  TextFormField(controller: _zone, decoration: const InputDecoration(labelText: 'منطقة استلام الطلبات', helperText: 'نفس المنطقة للمحلات القريبة عشان المندوب يجمعها في جولة واحدة')),
                  const SizedBox(height: 12),
                  Row(children: [
                    Expanded(child: TextFormField(controller: _lat, textDirection: TextDirection.ltr, keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true), decoration: const InputDecoration(labelText: 'خط العرض'))),
                    const SizedBox(width: 10),
                    Expanded(child: TextFormField(controller: _lng, textDirection: TextDirection.ltr, keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true), decoration: const InputDecoration(labelText: 'خط الطول'))),
                  ]),
                  const SizedBox(height: 10),
                  TextField(controller: _mapLink, textDirection: TextDirection.ltr, decoration: InputDecoration(labelText: 'الصق لينك جوجل ماب لمكان المحل', suffixIcon: IconButton(onPressed: _readMapLink, icon: const Icon(Icons.pin_drop_outlined)))),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(onPressed: () { final la = _lat.text.trim(), ln = _lng.text.trim(); if (la.isEmpty || ln.isEmpty) { _snack('اكتب أو الصق المكان الأول'); return; } openAppLink(context, 'https://www.google.com/maps?q=$la,$ln', external: true); }, icon: const Icon(Icons.map_outlined, size: 17), label: const Text('افتح المكان على الخريطة')),
                ]),
                _sec('الحالة والتوصيل', Icons.tune_rounded, [
                  const Text('الحالة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                  const SizedBox(height: 8),
                  if (_status == 'pending' || _status == 'rejected')
                    const Text('لسه مستني الموافقة. راجع طلبه من «طلبات الانضمام».', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700))
                  else Wrap(spacing: 8, children: [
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
                  SwitchListTile(contentPadding: EdgeInsets.zero, value: _featured, onChanged: (v) => setState(() => _featured = v), title: const Text('محل مميّز ★'), subtitle: const Text('بيظهر في المقدمة')),
                  SwitchListTile(contentPadding: EdgeInsets.zero, value: !_hidden, onChanged: (v) => setState(() => _hidden = !v), title: const Text('ظاهر في الصفحة الرئيسية')),
                  SwitchListTile(contentPadding: EdgeInsets.zero, value: _showEmpty, onChanged: (v) => setState(() => _showEmpty = v), title: const Text('يظهر حتى لو من غير منتجات')),
                  SwitchListTile(contentPadding: EdgeInsets.zero, value: _autoWa, onChanged: (v) => setState(() => _autoWa = v), title: const Text('إشعار واتساب تلقائي للمحل')),
                  SwitchListTile(contentPadding: EdgeInsets.zero, value: _ownerOff, onChanged: (v) => setState(() => _ownerOff = v), title: const Text('تعطيل دخول صاحب المحل')),
                ]),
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
                const SizedBox(height: 8),
                TextField(controller: _subRate, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'نسبة المحلات المشتركة % (فاضي = زي العامة)', isDense: true)),
                const Padding(padding: EdgeInsets.only(top: 4), child: Text('بتتحفظ مع النسبة العامة بزرار «حفظ» اللي فوق.', style: TextStyle(color: kMuted, fontSize: 12))),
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
