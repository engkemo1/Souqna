import 'dart:typed_data';

import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/request_form.dart';
import '../util/egypt_areas.dart';

/// «مش لاقيها؟ نوفرهالك»: ask Twist to find an item that is not in the Banha shops.
/// Price and availability are confirmed before anything is ordered.
class SourcingScreen extends StatefulWidget {
  const SourcingScreen({super.key, this.title = ''});

  final String title;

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
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _governorate = TextEditingController(text: 'القليوبية');
  final _city = TextEditingController();
  final _address = TextEditingController();
  final _picker = ImagePicker();
  Uint8List? _photo;
  bool _busy = false;
  String? _error;
  String? _number;

  @override
  void initState() {
    super.initState();
    final saved = context.read<SavedState>().customer;
    if (saved != null) {
      _name.text = saved.name;
      _phone.text = saved.phone;
      if (saved.governorate.isNotEmpty) _governorate.text = govName(saved.governorate); // checkout saves the code (Cairo)
      _city.text = saved.city;
      _address.text = saved.address;
    }
  }

  @override
  void dispose() {
    for (final c in [_title, _details, _link, _size, _color, _budget, _name, _phone, _governorate, _city, _address]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickPhoto() async {
    final file = await _picker.pickImage(source: ImageSource.gallery, maxWidth: 1400, imageQuality: 82);
    if (file == null) return;
    final bytes = await file.readAsBytes();
    if (mounted) setState(() => _photo = bytes);
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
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
      if (_budget.text.trim().isNotEmpty) 'budget': _budget.text.trim(),
    };
    try {
      final number = await context.read<Repository>().sendSourcing(fields, photo: _photo);
      if (!mounted) return;
      setState(() {
        _number = number;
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
    if (_number != null) {
      return Scaffold(
        appBar: brandAppBar(title: const Text('مش لاقيها؟ نوفرهالك')),
        body: RequestSent(
          number: _number!,
          message: 'هنراجع طلبك ونكلمك نأكد السعر والتوافر قبل أي طلب. مفيش دفع دلوقتي.',
          onDone: () => Navigator.of(context).pop(),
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
            const SizedBox(height: 18),
            FormSection(
              number: 1,
              title: 'عاوز إيه؟',
              child: Column(
                children: [
                  TextFormField(
                    controller: _title,
                    maxLength: 120,
                    decoration: const InputDecoration(labelText: 'اسم المنتج', hintText: 'مثلاً: جاكيت جلد أسود'),
                    validator: (v) => (v ?? '').trim().length < 3 ? 'اكتب اسم المنتج' : null,
                  ),
                  TextFormField(
                    controller: _details,
                    minLines: 2,
                    maxLines: 4,
                    maxLength: 800,
                    decoration: const InputDecoration(labelText: 'تفاصيل (اختياري)'),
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
                  TextFormField(
                    controller: _budget,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'الميزانية (ج.م) - اختياري'),
                  ),
                  const SizedBox(height: 10),
                  if (_photo != null)
                    Stack(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(14),
                          child: Image.memory(_photo!, height: 150, width: double.infinity, fit: BoxFit.cover),
                        ),
                        PositionedDirectional(
                          top: 6,
                          end: 6,
                          child: IconButton.filled(
                            style: IconButton.styleFrom(backgroundColor: Colors.black54),
                            onPressed: () => setState(() => _photo = null),
                            icon: const Icon(Icons.close, size: 18),
                          ),
                        ),
                      ],
                    )
                  else
                    OutlinedButton.icon(
                      onPressed: _pickPhoto,
                      icon: const Icon(Icons.add_photo_alternate_outlined),
                      label: const Text('أضف صورة (اختياري)'),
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
