import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';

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
  bool _sameDay = false;
  bool _busy = false;

  List<TextEditingController> get _all => [_nameAr, _taglineAr, _descAr, _address, _phone, _whatsapp, _instagram, _facebook, _tiktok, _fee, _freeOver, _days, _returns];

  @override
  void dispose() {
    for (final c in _all) {
      c.dispose();
    }
    super.dispose();
  }

  String _ar(Object? v) => v is Map ? (v['ar'] ?? '').toString() : '';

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
  }

  void _msg(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _save() async {
    final s = _store!;
    if (_nameAr.text.trim().length < 2) {
      _msg('اكتب اسم المحل');
      return;
    }
    final nameEn = (s['name'] is Map ? (s['name'] as Map)['en'] : null)?.toString() ?? '';
    setState(() => _busy = true);
    try {
      final repo = context.read<Repository>();
      await repo.saveOwnerStore({
        'name_ar': _nameAr.text.trim(),
        'name_en': nameEn.trim().length >= 2 ? nameEn.trim() : _nameAr.text.trim(),
        'tagline_ar': _taglineAr.text.trim(),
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
            return ErrorView(message: errorText(snap.error), onRetry: () => setState(() => _future = context.read<Repository>().ownerStore()));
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
              _card('التواصل', Icons.phone_outlined, [
                _field(_phone, 'التليفون', ltr: true),
                _field(_whatsapp, 'واتساب', ltr: true),
                _field(_instagram, 'انستجرام'),
                _field(_facebook, 'فيسبوك'),
                _field(_tiktok, 'تيك توك'),
              ]),
              _card('الشحن والإرجاع', Icons.local_shipping_outlined, [
                _field(_fee, 'سعر الشحن ج.م', number: true),
                _field(_freeOver, 'شحن مجاني لما الطلب يعدّي ج.م (0 = مفيش)', number: true),
                _field(_days, 'أيام التجهيز والتوصيل (1 لـ 7)', number: true),
                _field(_returns, 'أيام الإرجاع (0 = مفيش إرجاع)', number: true),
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
