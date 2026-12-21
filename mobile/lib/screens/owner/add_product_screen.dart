import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

const _sizePresets = <String>['S', 'M', 'L', 'XL', 'XXL', '36', '38', '40', '42', '44', '46', 'Free'];

const _colorPresets = <(String, String, String)>[
  ('أسود', 'Black', '#111111'),
  ('أبيض', 'White', '#FFFFFF'),
  ('بيج', 'Beige', '#D9C7A5'),
  ('رمادي', 'Gray', '#8E8E8E'),
  ('كحلي', 'Navy', '#03244D'),
  ('أحمر', 'Red', '#C62828'),
  ('وردي', 'Pink', '#F29AB2'),
  ('أخضر', 'Green', '#2E7D32'),
  ('أزرق', 'Blue', '#1E6FD9'),
  ('بني', 'Brown', '#7A4E2D'),
];

/// Add a new product: photos, name, price, sizes, colours and stock.
class AddProductScreen extends StatefulWidget {
  const AddProductScreen({super.key});

  @override
  State<AddProductScreen> createState() => _AddProductScreenState();
}

class _AddProductScreenState extends State<AddProductScreen> {
  final _form = GlobalKey<FormState>();
  final _picker = ImagePicker();
  final _name = TextEditingController();
  final _desc = TextEditingController();
  final _price = TextEditingController();
  final _old = TextEditingController();
  final _stock = TextEditingController(text: '10');
  final _photos = <XFile>[];
  final _sizes = <String>{};
  final _colors = <int>{};
  bool _isNew = true;
  bool _visible = true;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _desc, _price, _old, _stock]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pick({required bool camera}) async {
    try {
      if (camera) {
        final f = await _picker.pickImage(source: ImageSource.camera, maxWidth: 2000, imageQuality: 88);
        if (f != null) setState(() => _photos.add(f));
      } else {
        final list = await _picker.pickMultiImage(maxWidth: 2000, imageQuality: 88, limit: 10);
        if (list.isNotEmpty) setState(() => _photos.addAll(list.take(12 - _photos.length)));
      }
    } catch (_) {
      if (mounted) setState(() => _error = 'مقدرناش نفتح الصور. اتأكد من الصلاحيات.');
    }
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    if (_photos.isEmpty) {
      setState(() => _error = 'ضيف صورة واحدة على الأقل.');
      return;
    }
    final price = int.tryParse(_price.text.trim()) ?? 0;
    final old = int.tryParse(_old.text.trim()) ?? 0;
    if (old != 0 && old <= price) {
      setState(() => _error = 'السعر قبل الخصم لازم يكون أكبر من السعر الحالي.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = context.read<Repository>();
    try {
      final files = <MapEntry<String, List<int>>>[];
      for (var i = 0; i < _photos.length; i++) {
        final name = _photos[i].name.isEmpty ? 'photo$i.jpg' : _photos[i].name;
        files.add(MapEntry(name, await _photos[i].readAsBytes()));
      }
      final ids = await repo.uploadOwnerPhotos(files);
      if (ids.isEmpty) throw StateError('upload');
      await repo.createOwnerProduct({
        'name_ar': _name.text.trim(),
        'description_ar': _desc.text.trim(),
        'price': price,
        if (old > 0) 'compare_at_price': old,
        'sizes': _sizes.toList(),
        'colors': [
          for (final i in _colors)
            {'name_ar': _colorPresets[i].$1, 'name_en': _colorPresets[i].$2, 'hex': _colorPresets[i].$3},
        ],
        'stock': int.tryParse(_stock.text.trim()) ?? 0,
        'track_stock': true,
        'status': _visible ? 'active' : 'draft',
        'is_new': _isNew,
        'media': ids,
        'primary_media_id': ids.first,
      });
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = e is StateError ? 'الصور ماترفعتش. حاول تاني.' : errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _label(String t) => Padding(
        padding: const EdgeInsets.only(bottom: 8, top: 18),
        child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: kNavy)),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'منتج جديد', subtitle: 'الصور والسعر والمقاسات'),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 120),
          children: [
            _label('صور المنتج'),
            SizedBox(
              height: 104,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: [
                  _AddTile(icon: LucideIcons.image, label: 'المعرض', onTap: _photos.length >= 12 ? null : () => _pick(camera: false)),
                  const SizedBox(width: 10),
                  _AddTile(icon: LucideIcons.camera, label: 'كاميرا', onTap: _photos.length >= 12 ? null : () => _pick(camera: true)),
                  for (var i = 0; i < _photos.length; i++) ...[
                    const SizedBox(width: 10),
                    _Thumb(
                      file: _photos[i],
                      main: i == 0,
                      onRemove: () => setState(() => _photos.removeAt(i)),
                    ),
                  ],
                ],
              ),
            ),
            const Padding(
              padding: EdgeInsets.only(top: 6),
              child: Text('أول صورة هي صورة المنتج الأساسية. بنظبط الخلفية تلقائياً.', style: TextStyle(color: kMuted, fontSize: 12)),
            ),
            _label('اسم المنتج'),
            TextFormField(
              controller: _name,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(hintText: 'مثلاً: عباية كريب سوداء'),
              validator: (v) => (v == null || v.trim().length < 2) ? 'اكتب اسم المنتج' : null,
            ),
            _label('الوصف (اختياري)'),
            TextFormField(
              controller: _desc,
              maxLines: 3,
              decoration: const InputDecoration(hintText: 'الخامة، التفصيل، أي حاجة تهم العميل'),
            ),
            _label('السعر'),
            Row(
              children: [
                Expanded(
                  child: TextFormField(
                    controller: _price,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'السعر (جنيه)'),
                    validator: (v) => (int.tryParse((v ?? '').trim()) ?? 0) < 1 ? 'اكتب السعر' : null,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextFormField(
                    controller: _old,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'قبل الخصم (اختياري)'),
                  ),
                ),
              ],
            ),
            _label('المقاسات'),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in _sizePresets)
                  FilterChip(
                    label: Text(s),
                    selected: _sizes.contains(s),
                    showCheckmark: false,
                    selectedColor: const Color(0xFFFFE6D6),
                    onSelected: (v) => setState(() => v ? _sizes.add(s) : _sizes.remove(s)),
                  ),
              ],
            ),
            _label('الألوان'),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                for (var i = 0; i < _colorPresets.length; i++)
                  GestureDetector(
                    onTap: () => setState(() => _colors.contains(i) ? _colors.remove(i) : _colors.add(i)),
                    child: Column(
                      children: [
                        Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: Color(int.parse('FF${_colorPresets[i].$3.substring(1)}', radix: 16)),
                            border: Border.all(color: _colors.contains(i) ? kOrange : kLine, width: _colors.contains(i) ? 3 : 1),
                          ),
                          child: _colors.contains(i)
                              ? Icon(LucideIcons.check, size: 18, color: i == 1 ? kNavy : Colors.white)
                              : null,
                        ),
                        const SizedBox(height: 3),
                        Text(_colorPresets[i].$1, style: const TextStyle(fontSize: 11, color: kMuted)),
                      ],
                    ),
                  ),
              ],
            ),
            _label('الكمية المتاحة'),
            TextFormField(
              controller: _stock,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'إجمالي المخزون'),
            ),
            const SizedBox(height: 10),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _isNew,
              onChanged: (v) => setState(() => _isNew = v),
              title: const Text('علّم عليه "جديد"', style: TextStyle(fontWeight: FontWeight.w700)),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _visible,
              onChanged: (v) => setState(() => _visible = v),
              title: const Text('يظهر للعملاء دلوقتي', style: TextStyle(fontWeight: FontWeight.w700)),
              subtitle: const Text('لو قفلته هيتحفظ مسودة', style: TextStyle(fontSize: 12)),
            ),
            if (_error != null)
              Container(
                margin: const EdgeInsets.only(top: 8),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(12)),
                child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600)),
              ),
          ],
        ),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: SizedBox(
            height: 54,
            child: FilledButton(
              onPressed: _busy ? null : _submit,
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('حفظ المنتج', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            ),
          ),
        ),
      ),
    );
  }
}

class _AddTile extends StatelessWidget {
  const _AddTile({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          width: 96,
          decoration: BoxDecoration(
            color: const Color(0xFFFFF1E8),
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: const Color(0xFFF8C9A8)),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: const Color(0xFFB03A00)),
              const SizedBox(height: 6),
              Text(label, style: const TextStyle(color: Color(0xFFB03A00), fontWeight: FontWeight.w700, fontSize: 12.5)),
            ],
          ),
        ),
      );
}

class _Thumb extends StatelessWidget {
  const _Thumb({required this.file, required this.main, required this.onRemove});
  final XFile file;
  final bool main;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) => Stack(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: FutureBuilder(
              future: file.readAsBytes(),
              builder: (_, snap) => Container(
                width: 96,
                height: 104,
                color: kSurface,
                child: snap.hasData ? Image.memory(snap.data!, fit: BoxFit.cover, cacheWidth: 300) : null,
              ),
            ),
          ),
          Positioned(
            top: 4,
            left: 4,
            child: GestureDetector(
              onTap: onRemove,
              child: Container(
                padding: const EdgeInsets.all(4),
                decoration: const BoxDecoration(color: Colors.black54, shape: BoxShape.circle),
                child: const Icon(LucideIcons.x, size: 14, color: Colors.white),
              ),
            ),
          ),
          if (main)
            Positioned(
              bottom: 4,
              right: 4,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(10)),
                child: const Text('أساسية', style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w700)),
              ),
            ),
        ],
      );
}
