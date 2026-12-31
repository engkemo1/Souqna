import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../widgets/hours_editor.dart';
import '../../models/media.dart';

/// The shop's profile: name, contact numbers, shipping and return rules, and same-day delivery.
class StoreSettingsScreen extends StatefulWidget {
  const StoreSettingsScreen({super.key});

  @override
  State<StoreSettingsScreen> createState() => _StoreSettingsScreenState();
}

class _StoreSettingsScreenState extends State<StoreSettingsScreen> {
  late Future<Map<String, dynamic>> _future = context.read<Repository>().ownerStore();
  Map<String, dynamic>? _store;
  final _nameAr = TextEditingController();
  final _taglineAr = TextEditingController();
  final _descAr = TextEditingController();
  final _address = TextEditingController();
  final _phone = TextEditingController();
  final _whatsapp = TextEditingController();
  final _instagram = TextEditingController();
  final _facebook = TextEditingController();
  final _tiktok = TextEditingController();
  final _fee = TextEditingController();
  final _freeOver = TextEditingController();
  final _days = TextEditingController();
  final _returns = TextEditingController();
  final _nameEn = TextEditingController();
  final _taglineEn = TextEditingController();
  final _descEn = TextEditingController();
  final _addressEn = TextEditingController();
  final _reserve = TextEditingController();
  final _badgeAr = TextEditingController();
  final _badgeEn = TextEditingController();
  final _mapUrl = TextEditingController();
  final _lat = TextEditingController();
  final _lng = TextEditingController();
  final _initials = TextEditingController();
  final _logoColor = TextEditingController();
  final _contacts = <(TextEditingController, TextEditingController)>[]; // label, phone
  final _branches = <List<TextEditingController>>[]; // name, address, phone, map
  Map<String, dynamic>? _hours; // weekly opening hours + holidays (null = not set)
  String _heroMode = 'auto';
  String _photoStyle = 'white';
  MediaImage? _logo;
  MediaImage? _cover;
  String? _imageBusy;
  bool _sameDay = false;
  bool _busy = false;

  List<TextEditingController> get _all => [_nameAr, _taglineAr, _descAr, _address, _phone, _whatsapp, _instagram, _facebook, _tiktok, _fee, _freeOver, _days, _returns, _nameEn, _taglineEn, _descEn, _addressEn, _reserve, _badgeAr, _badgeEn, _mapUrl, _lat, _lng, _initials, _logoColor, for (final c in _contacts) ...[c.$1, c.$2], for (final b in _branches) ...b];

  @override
  void dispose() {
    for (final c in _all) {
      c.dispose();
    }
    super.dispose();
  }

  String _ar(Object? v) => v is Map ? (v['ar'] ?? '').toString() : '';
  String _en(Object? v) => v is Map ? (v['en'] ?? '').toString() : '';

  Future<void> _pickImage(String slot) async {
    final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2400, imageQuality: 90);
    if (f == null || !mounted) return;
    setState(() => _imageBusy = slot);
    try {
      final r = await context.read<Repository>().uploadStoreImage(slot, f.name.isEmpty ? '$slot.jpg' : f.name, await f.readAsBytes());
      final m = MediaImage.fromJson(r['media']);
      if (mounted) {
        setState(() {
          if (slot == 'logo') {
            _logo = m;
          } else {
            _cover = m;
          }
        });
        _msg(slot == 'logo' ? 'اللوجو اتحدّث' : 'الغلاف اتحدّث');
      }
    } catch (e) {
      if (mounted) _msg(errorText(e));
    } finally {
      if (mounted) setState(() => _imageBusy = null);
    }
  }

  Future<void> _removeImage(String slot) async {
    setState(() => _imageBusy = slot);
    try {
      await context.read<Repository>().deleteStoreImage(slot);
      if (mounted) {
        setState(() {
          if (slot == 'logo') {
            _logo = null;
          } else {
            _cover = null;
          }
        });
      }
    } catch (e) {
      if (mounted) _msg(errorText(e));
    } finally {
      if (mounted) setState(() => _imageBusy = null);
    }
  }

  /// A few ready choices instead of a bare number box (the website does the same).
  Widget _choice(String title, String hint, TextEditingController c, List<(String, String)> options) {
    final current = c.text.trim();
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 4),
        Text(hint, style: const TextStyle(color: kMuted, fontSize: 12.5, height: 1.4)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 6, children: [
          for (final o in options)
            ChoiceChip(label: Text(o.$2), selected: current == o.$1, onSelected: (_) => setState(() => c.text = o.$1)),
        ]),
      ]),
    );
  }

  Widget _imageSlot(String slot, String label, MediaImage? m, {required bool round}) => Expanded(
        child: Column(children: [
          Container(
            height: 90,
            width: round ? 90 : double.infinity,
            decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(round ? 45 : 14), border: Border.all(color: kLine)),
            clipBehavior: Clip.antiAlias,
            child: _imageBusy == slot ? const Center(child: CircularProgressIndicator(strokeWidth: 2.5)) : (m == null ? const Icon(Icons.image_outlined, color: kMuted) : NetImage(url: m.url(preferred: 'md'), fit: slot == 'cover' ? BoxFit.contain : BoxFit.cover)),
          ),
          const SizedBox(height: 6),
          Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            TextButton(onPressed: _imageBusy != null ? null : () => _pickImage(slot), child: Text(m == null ? 'ارفع' : 'غيّر')),
            if (m != null) TextButton(onPressed: _imageBusy != null ? null : () => _removeImage(slot), child: const Text('شيل', style: TextStyle(color: kSale))),
          ]),
        ]),
      );

  void _fill(Map<String, dynamic> s) {
    _store = s;
    _nameAr.text = _ar(s['name']);
    _taglineAr.text = _ar(s['tagline']);
    _descAr.text = _ar(s['description']);
    _address.text = _ar(s['address']);
    _phone.text = (s['phone'] ?? '').toString();
    _whatsapp.text = (s['whatsapp'] ?? '').toString();
    _instagram.text = (s['instagram'] ?? '').toString();
    _facebook.text = (s['facebook'] ?? '').toString();
    _tiktok.text = (s['tiktok'] ?? '').toString();
    _fee.text = (s['shippingFee'] ?? 0).toString();
    _freeOver.text = (s['freeShippingOver'] ?? 0).toString();
    _days.text = (s['deliveryDays'] ?? 1).toString();
    _returns.text = (s['returnDays'] ?? 3).toString();
    _sameDay = s['sameDaySet'] == true;
    _nameEn.text = _en(s['name']) == _ar(s['name']) ? '' : _en(s['name']);
    _taglineEn.text = _en(s['tagline']) == 'Welcome to our store' ? '' : _en(s['tagline']);
    if (_taglineAr.text == 'أهلاً بيك في متجرنا') _taglineAr.text = '';
    _descEn.text = _en(s['description']);
    _addressEn.text = _en(s['address']);
    _reserve.text = (s['reserveHours'] ?? 24).toString();
    _badgeAr.text = _ar(s['offerBadge']);
    _badgeEn.text = _en(s['offerBadge']);
    _mapUrl.text = (s['mapUrl'] ?? '').toString();
    _lat.text = (s['lat'] ?? '').toString();
    _lng.text = (s['lng'] ?? '').toString();
    _initials.text = (s['logoInitials'] ?? '').toString();
    _logoColor.text = (s['logoColor'] ?? '#1B1B1B').toString();
    _hours = scheduleFromStore(s['hours']);
    _heroMode = const ['auto', 'cover', 'slider'].contains(s['heroMode']) ? s['heroMode'].toString() : 'auto';
    _photoStyle = const ['white', 'cream', 'original'].contains(s['photoStyle']) ? s['photoStyle'].toString() : 'white';
    _logo = MediaImage.fromJson(s['logo']);
    _cover = MediaImage.fromJson(s['cover']);
    _contacts
      ..clear()
      ..addAll([for (final c in (s['contacts'] is List ? s['contacts'] as List : const []).whereType<Map>()) (TextEditingController(text: (c['label'] ?? '').toString()), TextEditingController(text: (c['phone'] ?? '').toString()))]);
    _branches
      ..clear()
      ..addAll([for (final b in (s['branches'] is List ? s['branches'] as List : const []).whereType<Map>()) [for (final k in ['name', 'address', 'phone', 'map_url']) TextEditingController(text: (b[k] ?? '').toString())]]);
  }

  void _msg(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _save() async {
    if (_nameAr.text.trim().length < 2) {
      _msg('اكتب اسم المحل');
      return;
    }
    final nameEn = _nameEn.text.trim();
    final hex = _logoColor.text.trim();
    if (hex.isNotEmpty && !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex)) {
      _msg('لون اللوجو لازم يكون زي #1B1B1B');
      return;
    }
    if (_mapUrl.text.trim().isNotEmpty && !_mapUrl.text.trim().startsWith('https://')) {
      _msg('رابط الخريطة لازم يبدأ بـ https://');
      return;
    }
    setState(() => _busy = true);
    try {
      final repo = context.read<Repository>();
      await repo.saveOwnerStore({
        'name_ar': _nameAr.text.trim(),
        'name_en': nameEn.trim().length >= 2 ? nameEn.trim() : _nameAr.text.trim(),
        'tagline_ar': _taglineAr.text.trim(),
        'tagline_en': _taglineEn.text.trim(),
        'description_en': _descEn.text.trim(),
        'address_en': _addressEn.text.trim(),
        'reserve_hours': (int.tryParse(_reserve.text.trim()) ?? 24).clamp(0, 72),
        'offer_badge_ar': _badgeAr.text.trim().isEmpty ? null : _badgeAr.text.trim(),
        'offer_badge_en': _badgeEn.text.trim().isEmpty ? null : _badgeEn.text.trim(),
        'map_url': _mapUrl.text.trim(),
        'lat': double.tryParse(_lat.text.trim()),
        'lng': double.tryParse(_lng.text.trim()),
        'hero_mode': _heroMode,
        'hours': _hours,
        'photo_style': _photoStyle,
        if (_initials.text.trim().isNotEmpty) 'logo_initials': _initials.text.trim(),
        if (hex.isNotEmpty) 'logo_color': hex,
        'contacts': [for (final c in _contacts) {'label': c.$1.text.trim(), 'phone': c.$2.text.trim()}],
        'branches': [for (final b in _branches) {'name': b[0].text.trim(), 'address': b[1].text.trim(), 'phone': b[2].text.trim(), 'map_url': b[3].text.trim()}],
        'description_ar': _descAr.text.trim(),
        'address_ar': _address.text.trim(),
        'phone': _phone.text.trim(),
        'whatsapp': _whatsapp.text.trim(),
        'instagram': _instagram.text.trim(),
        'facebook': _facebook.text.trim(),
        'tiktok': _tiktok.text.trim(),
        'shipping_fee': int.tryParse(_fee.text.trim()) ?? 0,
        'free_shipping_over': int.tryParse(_freeOver.text.trim()) ?? 0,
        'delivery_days': (int.tryParse(_days.text.trim()) ?? 1).clamp(1, 7),
        'return_days': int.tryParse(_returns.text.trim()) ?? 3,
      });
      if (!mounted) return;
      _msg('اتحفظت بيانات المحل');
      Navigator.pop(context);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        _msg(errorText(e));
      }
    }
  }

  Future<void> _toggleSameDay(bool on) async {
    setState(() => _sameDay = on);
    try {
      await context.read<Repository>().setSameDay(on);
      _msg(on ? 'توصيل النهاردة شغّال لحد آخر النهار' : 'توصيل النهاردة اتقفل');
    } catch (e) {
      if (mounted) setState(() => _sameDay = !on);
      _msg(errorText(e));
    }
  }

  Widget _field(TextEditingController c, String label, {bool number = false, bool ltr = false, int lines = 1, String? hint}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: TextField(
          controller: c,
          maxLines: lines,
          keyboardType: number ? TextInputType.number : (ltr ? TextInputType.phone : TextInputType.text),
          textDirection: ltr ? TextDirection.ltr : null,
          decoration: InputDecoration(labelText: label, hintText: hint),
        ),
      );

  Widget _card(String title, IconData icon, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              Icon(icon, size: 20, color: kOrange),
              const SizedBox(width: 8),
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
            ]),
            const SizedBox(height: 12),
            ...children,
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'بيانات المحل'),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) {
            return ErrorView(message: errorText(snap.error), onRetry: () => setState(() {
              _future = context.read<Repository>().ownerStore();
            }));
          }
          if (_store == null) _fill(snap.requireData);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              _card('توصيل النهاردة', Icons.bolt_outlined, [
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _sameDay,
                  onChanged: _toggleSameDay,
                  title: const Text('جهّز طلبات النهاردة'),
                  subtitle: const Text('بيتقفل لوحده آخر اليوم، والمتابعين بيوصلهم إشعار.'),
                ),
              ]),
              _card('عن المحل', Icons.storefront_outlined, [
                _field(_nameAr, 'اسم المحل'),
                _field(_taglineAr, 'سطر تعريفي'),
                _field(_descAr, 'وصف المحل', lines: 3),
                _field(_address, 'العنوان'),
              ]),
              _card('اللوجو والغلاف', Icons.image_outlined, [
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [_imageSlot('logo', 'اللوجو', _logo, round: true), const SizedBox(width: 12), _imageSlot('cover', 'الغلاف', _cover, round: false)]),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: _field(_initials, 'حروف اللوجو (حرفين)')),
                  const SizedBox(width: 10),
                  Expanded(child: _field(_logoColor, 'لون اللوجو', ltr: true)),
                ]),
                const Text('شكل الغلاف في الصفحة الرئيسية', style: TextStyle(color: kMuted, fontSize: 12.5)),
                Wrap(spacing: 8, children: [for (final e in const {'auto': 'تلقائي', 'cover': 'صورة الغلاف', 'slider': 'سلايدر'}.entries) ChoiceChip(label: Text(e.value), selected: _heroMode == e.key, onSelected: (_) => setState(() => _heroMode = e.key))]),
                const SizedBox(height: 10),
                const Text('خلفية صور المنتجات الجديدة', style: TextStyle(color: kMuted, fontSize: 12.5)),
                Wrap(spacing: 8, children: [for (final e in const {'white': 'أبيض', 'cream': 'كريمي', 'original': 'الأصلية'}.entries) ChoiceChip(label: Text(e.value), selected: _photoStyle == e.key, onSelected: (_) => setState(() => _photoStyle = e.key))]),
              ]),
              _card('بالإنجليزي (اختياري)', Icons.translate, [
                _field(_nameEn, 'اسم المحل'),
                _field(_taglineEn, 'السطر التعريفي'),
                _field(_descEn, 'الوصف', lines: 3),
                _field(_addressEn, 'العنوان'),
                _field(_badgeAr, 'شارة العروض بالعربي (30 حرف)'),
                _field(_badgeEn, 'شارة العروض بالإنجليزي'),
              ]),
              _card('الموقع والفروع', Icons.place_outlined, [
                _field(_mapUrl, 'رابط خريطة جوجل (https://…)', ltr: true),
                Row(children: [
                  Expanded(child: _field(_lat, 'خط العرض', ltr: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _field(_lng, 'خط الطول', ltr: true)),
                ]),
                for (var i = 0; i < _branches.length; i++)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(12)),
                    child: Column(children: [
                      Row(children: [Expanded(child: Text('فرع ${i + 1}', style: const TextStyle(fontWeight: FontWeight.w800))), IconButton(onPressed: () => setState(() => _branches.removeAt(i)), icon: const Icon(Icons.delete_outline, color: kSale))]),
                      _field(_branches[i][0], 'اسم الفرع'),
                      _field(_branches[i][1], 'العنوان'),
                      _field(_branches[i][2], 'تليفون الفرع', ltr: true),
                      _field(_branches[i][3], 'رابط الخريطة', ltr: true),
                    ]),
                  ),
                if (_branches.length < 12) TextButton.icon(onPressed: () => setState(() => _branches.add([for (var k = 0; k < 4; k++) TextEditingController()])), icon: const Icon(Icons.add), label: const Text('ضيف فرع')),
              ]),
              _card('التواصل', Icons.phone_outlined, [
                _field(_phone, 'التليفون', ltr: true),
                _field(_whatsapp, 'واتساب', ltr: true),
                _field(_instagram, 'انستجرام'),
                _field(_facebook, 'فيسبوك'),
                _field(_tiktok, 'تيك توك'),
                for (var i = 0; i < _contacts.length; i++)
                  Row(children: [
                    Expanded(flex: 2, child: _field(_contacts[i].$1, 'الاسم (مبيعات…)')),
                    const SizedBox(width: 8),
                    Expanded(flex: 3, child: _field(_contacts[i].$2, 'رقم إضافي', ltr: true)),
                    IconButton(onPressed: () => setState(() => _contacts.removeAt(i)), icon: const Icon(Icons.delete_outline, color: kSale)),
                  ]),
                if (_contacts.length < 6) TextButton.icon(onPressed: () => setState(() => _contacts.add((TextEditingController(), TextEditingController()))), icon: const Icon(Icons.add), label: const Text('ضيف رقم')),
              ]),
              _card('مواعيد العمل والإجازات', Icons.schedule_outlined, [
                HoursEditor(value: _hours, onChanged: (h) => setState(() => _hours = h)),
              ]),
              _card('الشحن والإرجاع', Icons.local_shipping_outlined, [
                _field(_fee, 'سعر الشحن ج.م', number: true),
                _field(_freeOver, 'شحن مجاني لما الطلب يعدّي ج.م (0 = مفيش)', number: true),
                _choice('مدة التوصيل', 'العميل بيشوفها في صفحة المنتج وفي تتبّع الطلب. اختار المدة اللي تقدر تلتزم بيها.', _days, const [('1', 'خلال يوم'), ('2', 'يومين'), ('3', '3 أيام'), ('5', '5 أيام'), ('7', 'أسبوع')]),
                _field(_returns, 'أيام الإرجاع (0 = مفيش إرجاع)', number: true),
                _choice('احجزها وجرّبها في المحل', 'العميل يحجز القطعة من الموقع وتشيلها له، ييجي يقيسها ويدفع عندك. لو ماجاش الحجز بيتلغي لوحده. لازم يكون عنوان المحل أو مكانه على الخريطة مكتوب.', _reserve, const [('0', 'مقفول'), ('6', '6 ساعات'), ('12', '12 ساعة'), ('24', 'يوم'), ('48', 'يومين')]),
              ]),
              FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'بيتحفظ...' : 'حفظ')),
              const SizedBox(height: 24),
            ],
          );
        },
      ),
    );
  }
}
