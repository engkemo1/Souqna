import 'dart:typed_data';

import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/admin_extra.dart' show sourcingAudienceLabels, sourcingKindLabels;
import '../state/saved.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/request_form.dart';
import '../util/app_links.dart';
import '../util/egypt_areas.dart';
import '../util/my_custom_requests.dart';

const _maxPhotos = 4;

/// «مش لاقيها؟ نوفرهالك»: ask Twist to find an item that is not in the Banha shops.
/// Price and availability are confirmed before anything is ordered.
class SourcingScreen extends StatefulWidget {
  const SourcingScreen({super.key, this.title = '', this.photo});

  final String title;

  /// A photo already chosen on the photo-search page.
  final Uint8List? photo;

  @override
  State<SourcingScreen> createState() => _SourcingScreenState();
}

class _SourcingScreenState extends State<SourcingScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _title = TextEditingController(text: widget.title);
  final _details = TextEditingController();
  final _link = TextEditingController();
  final _size = TextEditingController();
  final _color = TextEditingController();
  final _budget = TextEditingController();
  final _brand = TextEditingController();
  final _qty = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _governorate = TextEditingController(text: 'القليوبية');
  final _city = TextEditingController();
  final _address = TextEditingController();
  final _picker = ImagePicker();
  final _photos = <Uint8List>[];
  final _proofKey = GlobalKey();
  String _kind = '';
  String _audience = '';
  bool _needsProof = false;
  List<MyCustomRequest> _mine = const [];
  bool _busy = false;
  String? _error;
  MyCustomRequest? _sent;

  @override
  void initState() {
    super.initState();
    if (widget.photo != null) _photos.add(widget.photo!);
    final saved = context.read<SavedState>().customer;
    if (saved != null) {
      _name.text = saved.name;
      _phone.text = saved.phone;
      if (saved.governorate.isNotEmpty) _governorate.text = govName(saved.governorate); // checkout saves the code (Cairo)
      _city.text = saved.city;
      _address.text = saved.address;
    }
    loadMySourcing().then((mine) {
      if (mounted) setState(() => _mine = mine);
    });
  }

  @override
  void dispose() {
    for (final c in [_title, _details, _link, _size, _color, _budget, _brand, _qty, _name, _phone, _governorate, _city, _address]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickPhoto() async {
    final files = await _picker.pickMultiImage(maxWidth: 1400, imageQuality: 82);
    final more = [for (final f in files.take(_maxPhotos - _photos.length)) await f.readAsBytes()];
    if (!mounted) return;
    setState(() => _photos.addAll(more.take(_maxPhotos - _photos.length)));
  }

  Future<void> _submit() async {
    // A name alone («جاكيت») cannot be found by anybody: a photo, a link or a description has to say which one.
    final unclear = _photos.isEmpty && _link.text.trim().isEmpty && _details.text.trim().length < 8;
    setState(() => _needsProof = unclear);
    if (!_formKey.currentState!.validate()) return;
    if (unclear) {
      final at = _proofKey.currentContext;
      if (at != null) await Scrollable.ensureVisible(at, duration: const Duration(milliseconds: 300), alignment: 0.2);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final fields = <String, String>{
      'title': _title.text.trim(),
      'name': _name.text.trim(),
      'phone': _phone.text.trim(),
      'governorate': _governorate.text.trim(),
      'city': _city.text.trim(),
      'address': _address.text.trim(),
      'source': 'app',
      if (_details.text.trim().isNotEmpty) 'details': _details.text.trim(),
      if (_link.text.trim().isNotEmpty) 'link': _link.text.trim(),
      if (_size.text.trim().isNotEmpty) 'size': _size.text.trim(),
      if (_color.text.trim().isNotEmpty) 'color': _color.text.trim(),
      if (_digits(_budget.text).isNotEmpty) 'budget': _digits(_budget.text),
      if (_brand.text.trim().isNotEmpty) 'brand': _brand.text.trim(),
      if ((int.tryParse(_digits(_qty.text)) ?? 0) > 0) 'qty': _digits(_qty.text),
      if (_kind.isNotEmpty) 'kind': _kind,
      if (_audience.isNotEmpty && _kind != 'beauty') 'audience': _audience,
    };
    try {
      final r = await context.read<Repository>().sendSourcing(fields, photos: _photos);
      final sent = MyCustomRequest(number: r.number, token: r.token, title: _title.text.trim());
      if (r.token.isNotEmpty) await rememberSourcing(sent);
      if (!mounted) return;
      setState(() {
        _sent = sent;
        _busy = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = errorText(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final sent = _sent;
    if (sent != null) {
      return Scaffold(
        appBar: brandAppBar(title: const Text('مش لاقيها؟ نوفرهالك')),
        body: RequestSent(
          number: sent.number,
          message: 'السعر هيوصلك على صفحة طلبك: توافق عليه أو تطلب تعديل، وتكلمنا أو تبعت صور تانية من نفس الصفحة. مفيش دفع دلوقتي.',
          onDone: () => Navigator.of(context).pop(),
          extra: sent.token.isEmpty
              ? null
              : FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(50)),
                  onPressed: () => openAppLink(context, '/request/${sent.token}'),
                  icon: const Icon(Icons.receipt_long_outlined, size: 20),
                  label: const Text('تابع طلبك', style: TextStyle(fontWeight: FontWeight.w800)),
                ),
        ),
      );
    }
    return Scaffold(
      appBar: brandAppBar(title: const Text('مش لاقيها؟ نوفرهالك')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Image.asset('assets/brand/card-request.webp', height: 100, fit: BoxFit.contain),
            const SizedBox(height: 10),
            const Text(
              'ابعت اللي بتدوّر عليه',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy),
            ),
            const SizedBox(height: 6),
            const Text(
              'الاسم أو الصورة أو اللينك، ونأكد لك السعر والتوافر قبل أي طلب. بتدفع بعد ما تستلم وتجرّب.',
              textAlign: TextAlign.center,
              style: TextStyle(color: kMuted, height: 1.6),
            ),
            if (_mine.isNotEmpty) ...[
              const SizedBox(height: 14),
              Material(
                color: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
                clipBehavior: Clip.antiAlias,
                child: Column(
                  children: [
                    for (final r in _mine.take(5))
                      ListTile(
                        onTap: () => openAppLink(context, '/request/${r.token}'),
                        leading: const Icon(Icons.receipt_long_outlined, color: kOrange),
                        title: Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 14.5)),
                        subtitle: const Text('شوف السعر والرد', style: TextStyle(fontSize: 12.5)),
                        trailing: const Icon(Icons.chevron_right),
                      ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 18),
            FormSection(
              number: 1,
              title: 'عاوز إيه؟',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextFormField(
                    controller: _title,
                    maxLength: 120,
                    decoration: const InputDecoration(labelText: 'اسم المنتج', hintText: 'مثلاً: جاكيت جلد أسود'),
                    validator: (v) => (v ?? '').trim().length < 3 ? 'اكتب اسم المنتج' : null,
                  ),
                  _Choices(title: 'نوعه', options: sourcingKindLabels, value: _kind, onChanged: (v) => setState(() => _kind = v)),
                  if (_kind != 'beauty') _Choices(title: 'لمين؟', options: sourcingAudienceLabels, value: _audience, onChanged: (v) => setState(() => _audience = v)),
                  Text('صور المنتج', key: _proofKey, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                  const SizedBox(height: 2),
                  const Text('سكرين شوت من النت ينفع. وصورة الماركة أو التيكت بتفرق.', style: TextStyle(color: kMuted, fontSize: 13)),
                  if (_needsProof && _photos.isEmpty)
                    const Padding(
                      padding: EdgeInsets.only(top: 6),
                      child: Text('عشان نجيب نفس الحاجة: ضيف صورة، أو لينك، أو اكتب وصفها.', style: TextStyle(color: kSale, fontWeight: FontWeight.w600)),
                    ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final (i, p) in _photos.indexed)
                        SizedBox(
                          width: 84,
                          height: 84,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.memory(p, fit: BoxFit.cover)),
                              PositionedDirectional(
                                top: 0,
                                end: 0,
                                child: IconButton.filled(
                                  tooltip: 'شيل الصورة',
                                  constraints: const BoxConstraints.tightFor(width: 34, height: 34),
                                  padding: EdgeInsets.zero,
                                  style: IconButton.styleFrom(backgroundColor: Colors.black54, minimumSize: const Size(34, 34), tapTargetSize: MaterialTapTargetSize.shrinkWrap),
                                  onPressed: () => setState(() {
                                    _photos.removeAt(i);
                                  }),
                                  icon: const Icon(Icons.close, size: 18, color: Colors.white),
                                ),
                              ),
                            ],
                          ),
                        ),
                      if (_photos.length < _maxPhotos)
                        OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 84)),
                          onPressed: _pickPhoto,
                          icon: const Icon(Icons.add_photo_alternate_outlined),
                          label: Text(_photos.isEmpty ? 'ضيف صور' : 'كمان'),
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: _details,
                    minLines: 2,
                    maxLines: 4,
                    maxLength: 800,
                    decoration: const InputDecoration(labelText: 'تفاصيل (اختياري)', hintText: 'الخامة، الموديل، شفته فين'),
                  ),
                  const SizedBox(height: 8),
                  TextFormField(
                    controller: _link,
                    keyboardType: TextInputType.url,
                    textDirection: TextDirection.ltr,
                    decoration: const InputDecoration(labelText: 'لينك المنتج (اختياري)'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(child: TextFormField(controller: _size, decoration: const InputDecoration(labelText: 'المقاس'))),
                      const SizedBox(width: 10),
                      Expanded(child: TextFormField(controller: _color, decoration: const InputDecoration(labelText: 'اللون'))),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(child: TextFormField(controller: _brand, decoration: const InputDecoration(labelText: 'الماركة'))),
                      const SizedBox(width: 10),
                      Expanded(child: TextFormField(controller: _qty, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'كام قطعة', hintText: '1'))),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _budget,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'الميزانية (ج.م) - اختياري'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),
            FormSection(
              number: 2,
              title: 'نوصلها فين؟',
              child: Column(
                children: [
                  TextFormField(
                    controller: _name,
                    decoration: const InputDecoration(labelText: 'اسمك'),
                    validator: (v) => (v ?? '').trim().length < 2 ? 'اكتب اسمك' : null,
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _phone,
                    keyboardType: TextInputType.phone,
                    textDirection: TextDirection.ltr,
                    decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01XXXXXXXXX'),
                    validator: phoneError,
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(child: TextFormField(controller: _governorate, decoration: const InputDecoration(labelText: 'المحافظة'))),
                      const SizedBox(width: 10),
                      Expanded(child: TextFormField(controller: _city, decoration: const InputDecoration(labelText: 'المدينة'))),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _address,
                    decoration: const InputDecoration(labelText: 'العنوان بالتفصيل'),
                    validator: (v) => (v ?? '').trim().length < 6 ? 'اكتب العنوان بالتفصيل' : null,
                  ),
                ],
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: kSale)),
            ],
            const SizedBox(height: 18),
            FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : const Text('ابعت الطلب'),
            ),
          ],
        ),
      ),
    );
  }
}

String _digits(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return v.split('').map((c) => ar.contains(c) ? '${ar.indexOf(c)}' : c).join().replaceAll(RegExp(r'[^0-9]'), '');
}

/// One tap instead of typing. Tapping the chosen one again clears it.
class _Choices extends StatelessWidget {
  const _Choices({required this.title, required this.options, required this.value, required this.onChanged});

  final String title;
  final Map<String, String> options;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final e in options.entries)
                ChoiceChip(
                  label: Text(e.value, style: TextStyle(color: value == e.key ? Colors.white : kNavy)),
                  selected: value == e.key,
                  onSelected: (on) => onChanged(on ? e.key : ''),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
