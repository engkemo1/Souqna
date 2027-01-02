import 'dart:typed_data';

import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/contact_bubbles.dart';
import '../widgets/page_hero.dart';
import '../widgets/quick_form.dart';
import '../widgets/request_form.dart';
import '../util/app_links.dart';
import '../util/my_custom_requests.dart';

const _maxPhotos = 4;

/// «مش لاقيها؟ نوفرهالك»: ask Twist to find an item that no shop here has. One screen: write it or add its photo, and a number.
/// The price comes first; the address is asked for when he accepts it.
class SourcingScreen extends StatefulWidget {
  const SourcingScreen({super.key, this.title = '', this.photo});

  final String title;

  /// A photo already chosen on the photo-search page.
  final Uint8List? photo;

  @override
  State<SourcingScreen> createState() => _SourcingScreenState();
}

class _SourcingScreenState extends State<SourcingScreen> {
  late final _text = TextEditingController(text: widget.title);
  final _link = TextEditingController();
  final _size = TextEditingController();
  final _color = TextEditingController();
  final _budget = TextEditingController();
  final _brand = TextEditingController();
  final _qty = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _picker = ImagePicker();
  final _photos = <Uint8List>[];
  String _open = ''; // the one small question that is open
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
    }
    loadMySourcing().then((mine) {
      if (mounted) setState(() => _mine = mine);
    });
  }

  @override
  void dispose() {
    for (final c in [_text, _link, _size, _color, _budget, _brand, _qty, _name, _phone]) {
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
    final said = _text.text.trim();
    final link = _link.text.trim();
    // A name alone («جاكيت») cannot be found by anybody: a photo, a link or a few words have to say which one.
    final problem = _photos.isEmpty && link.isEmpty && said.length < 8
        ? (said.isEmpty ? 'اكتب عاوز إيه أو ضيف صورته' : 'اكتب كمان شوية: شكلها أو لونها، أو ضيف صورتها')
        : _name.text.trim().length < 2
        ? 'اكتب اسمك'
        : phoneError(_digits(_phone.text));
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final first = said.split('\n').first.trim();
    final title = first.length >= 3 ? (first.length > 120 ? first.substring(0, 120) : first) : (_photos.isNotEmpty ? 'زي الصورة' : 'زي اللينك');
    final fields = <String, String>{
      'title': title,
      'name': _name.text.trim(),
      'phone': _digits(_phone.text),
      'source': 'app',
      if (said.length >= 8) 'details': said,
      if (link.isNotEmpty) 'link': link,
      if (_size.text.trim().isNotEmpty) 'size': _size.text.trim(),
      if (_color.text.trim().isNotEmpty) 'color': _color.text.trim(),
      if (_digits(_budget.text).isNotEmpty) 'budget': _digits(_budget.text),
      if (_brand.text.trim().isNotEmpty) 'brand': _brand.text.trim(),
      if ((int.tryParse(_digits(_qty.text)) ?? 0) > 0) 'qty': _digits(_qty.text),
    };
    try {
      final r = await context.read<Repository>().sendSourcing(fields, photos: _photos);
      final sent = MyCustomRequest(number: r.number, token: r.token, title: title);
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
    Widget field(TextEditingController c, String hint, {int max = 60, TextInputType? type}) => TextField(
      controller: c,
      keyboardType: type,
      maxLength: max,
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(hintText: hint, counterText: ''),
    );
    final budget = _digits(_budget.text);
    final extras = [
      Extra('size', 'المقاس', _size.text.trim(), field(_size, 'مثلاً: L أو 42', max: 30)),
      Extra('color', 'اللون', _color.text.trim(), field(_color, 'مثلاً: أسود', max: 40)),
      Extra('qty', 'الكمية', _digits(_qty.text), field(_qty, '1', max: 3, type: TextInputType.number)),
      Extra('brand', 'الماركة', _brand.text.trim(), field(_brand, 'مثلاً: زارا')),
      Extra('budget', 'الميزانية', budget.isEmpty ? '' : '$budget ج.م', field(_budget, 'مثلاً: 500 ج.م', max: 6, type: TextInputType.number)),
      Extra('link', 'لينك', _link.text.trim().isEmpty ? '' : 'اتضاف', field(_link, 'https://', max: 400, type: TextInputType.url)),
    ];
    return Scaffold(
      appBar: brandAppBar(title: const Text('مش لاقيها؟ نوفرهالك')),
      floatingActionButton: MediaQuery.viewInsetsOf(context).bottom > 0
          ? null
          : ContactBubbles(
              intro: 'بدوّر على حاجة ومش لاقيها',
              ask: 'ممكن توفّروهالي وبكام؟',
              said: _text.text,
              answers: [for (final e in extras) (e.name, e.key == 'link' ? _link.text : e.said)],
            ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          const PageHero(tone: HeroTone.navy, title: 'مش لاقيها؟', sub: 'ابعت صورتها أو اكتب اسمها، ونقولك السعر ونوفرهالك.', art: 'art-request'),
          const SizedBox(height: 14),
          QuickCard(
            children: [
              TextField(
                controller: _text,
                minLines: 3,
                maxLines: 8,
                maxLength: 800,
                onChanged: (_) => setState(() => _error = null),
                decoration: const InputDecoration(hintText: 'مثلاً: جاكيت جلد أسود حريمي قصير، زي اللي في الصورة', hintMaxLines: 3, counterText: ''),
              ),
              const SizedBox(height: 10),
              PhotoBar(label: 'ضيف صورة أو سكرين شوت', photos: _photos, max: _maxPhotos, onAdd: _pickPhoto, onRemove: (i) => setState(() => _photos.removeAt(i))),
              Extras(title: 'عاوز تزوّد حاجة؟ (اختياري)', items: extras, open: _open, onOpen: (k) => setState(() => _open = k)),
              QuickSend(name: _name, phone: _phone, button: 'ابعت واعرف السعر', note: 'مفيش دفع دلوقتي. بتوافق على السعر الأول.', busy: _busy, error: _error, onSend: _submit),
            ],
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
        ],
      ),
    );
  }
}

String _digits(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return v.split('').map((c) => ar.contains(c) ? '${ar.indexOf(c)}' : c).join().replaceAll(RegExp(r'[^0-9]'), '');
}
