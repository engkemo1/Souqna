import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../util/app_links.dart';
import '../util/my_custom_requests.dart';
import '../widgets/app_chrome.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/request_form.dart';

const _kinds = <(String, String, IconData)>[
  ('graduation', 'تخرّج / مناقشة مشروع', Icons.school_outlined),
  ('company', 'شركة / موظفين', Icons.business_center_outlined),
  ('restaurant', 'مطعم / كافيه', Icons.restaurant_outlined),
  ('team', 'مدرسة / فريق / نادي', Icons.groups_outlined),
  ('baby', 'طقم سبوع للأطفال', Icons.child_care_outlined),
  ('dress', 'فستان بتصميمك', Icons.checkroom_outlined),
  ('suit', 'بدلة بتصميمك', Icons.style_outlined),
  ('event', 'مناسبة (خطوبة · فرح)', Icons.celebration_outlined),
  ('other', 'براند أو حاجة تانية', Icons.edit_note_rounded),
];

/// Arabic-Indic digits -> western, so "٠١٢٣" works in the phone and number fields.
String _latin(String v) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  final b = StringBuffer();
  for (final r in v.runes) {
    final c = String.fromCharCode(r);
    final i = ar.indexOf(c);
    b.write(i >= 0 ? '$i' : c);
  }
  return b.toString();
}

const _maxPhotos = 5;
const _whens = ['خلال أسبوع', 'خلال أسبوعين', 'خلال شهر', 'براحتكم'];

/// «تصميم خاص» / تصنيع للغير: tell Twist what you want made, with photos. The price comes back on the request's own page. No payment here.
class CustomDesignScreen extends StatefulWidget {
  const CustomDesignScreen({super.key, this.kind});

  final String? kind;

  @override
  State<CustomDesignScreen> createState() => _CustomDesignScreenState();
}

class _CustomDesignScreenState extends State<CustomDesignScreen> {
  final _formKey = GlobalKey<FormState>();
  final _details = TextEditingController();
  final _item = TextEditingController();
  final _qty = TextEditingController();
  final _budget = TextEditingController();
  final _link = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  late String _kind = _kinds.any((k) => k.$1 == widget.kind) ? widget.kind! : 'other';
  final _photos = <Uint8List>[];
  String _when = '';
  String _contact = 'whatsapp';
  List<MyCustomRequest> _mine = const [];
  bool _busy = false;
  String? _error;
  MyCustomRequest? _sent;

  @override
  void initState() {
    super.initState();
    final saved = context.read<SavedState>().customer;
    _name.text = saved?.name ?? '';
    _phone.text = saved?.phone ?? '';
    _loadMine();
  }

  /// This phone's requests at once, then the account's own (with their state) when they arrive.
  Future<void> _loadMine() async {
    final repo = context.read<Repository>();
    final local = await loadMyCustomRequests();
    if (mounted) setState(() => _mine = local);
    try {
      final account = (await repo.customRequests()).map(MyCustomRequest.tryFromJson).whereType<MyCustomRequest>().toList();
      if (mounted && account.isNotEmpty) setState(() => _mine = [...account, ...local.where((x) => !account.any((y) => y.token == x.token))]);
    } catch (_) {
      // the list on the phone is enough
    }
  }

  Future<void> _addPhotos() async {
    final files = await ImagePicker().pickMultiImage(maxWidth: 1400, imageQuality: 82);
    final room = _maxPhotos - _photos.length;
    final more = [for (final f in files.take(room)) await f.readAsBytes()];
    if (!mounted) return;
    setState(() => _photos.addAll(more));
    if (files.length > room) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('بناخد لحد 5 صور.')));
  }

  @override
  void dispose() {
    for (final c in [_details, _item, _qty, _budget, _link, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = <String, String>{
      'name': _name.text.trim(),
      'phone': _latin(_phone.text.trim()),
      'kind': _kind,
      'details': _details.text.trim(),
      'contact_pref': _contact,
      if (_item.text.trim().isNotEmpty) 'item': _item.text.trim(),
      if (_qty.text.trim().isNotEmpty) 'qty': _latin(_qty.text.trim()),
      if (_budget.text.trim().isNotEmpty) 'budget': _latin(_budget.text.trim()),
      if (_when.isNotEmpty) 'needed_by': _when,
      if (_link.text.trim().isNotEmpty) 'link': _link.text.trim(),
    };
    try {
      final r = await context.read<Repository>().sendCustomRequest(body, photos: _photos);
      final item = _item.text.trim();
      final sent = MyCustomRequest(number: r.number, token: r.token, title: item.isNotEmpty ? item : _kinds.firstWhere((k) => k.$1 == _kind).$2);
      if (sent.token.isNotEmpty) await rememberCustomRequest(sent);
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
        appBar: brandAppBar(title: const Text('تصميم خاص')),
        body: RequestSent(
          number: sent.number,
          message: 'هنبعتلك عرض السعر على صفحة طلبك. تقدر توافق عليه أو تطلب تعديل، وتكلمنا أو تبعت صور تانية من نفس الصفحة.',
          onDone: () => Navigator.of(context).pop(),
          extra: sent.token.isEmpty
              ? null
              : FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: kOrange, minimumSize: const Size.fromHeight(50)),
                  onPressed: () => openAppLink(context, sent.link),
                  icon: const Icon(Icons.receipt_long_outlined, size: 20),
                  label: const Text('تابع طلبك', style: TextStyle(fontWeight: FontWeight.w800)),
                ),
        ),
      );
    }
    return Scaffold(
      appBar: brandAppBar(title: const Text('تصميم خاص')),
      body: Form(
        key: _formKey,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          children: [
            Image.asset('assets/brand/card-design.webp', height: 100, fit: BoxFit.contain),
            const SizedBox(height: 10),
            const Text(
              'اللي في دماغك.. بيتنفّذ',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy),
            ),
            const SizedBox(height: 6),
            const Text(
              'يونيفورم، دفعة تخرّج، فستان، براند بتاعك، أو قطعة واحدة ليك. ابعت الفكرة وهيوصلك عرض بالسعر.',
              textAlign: TextAlign.center,
              style: TextStyle(color: kMuted, height: 1.6),
            ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
              child: const Column(
                children: [
                  _Point(Icons.send_outlined, 'ابعت فكرتك مجانًا'),
                  _Point(Icons.verified_outlined, 'يوصلك السعر وتوافق أو تعدّل'),
                  _Point(Icons.checkroom_outlined, 'ننفّذ وتتابع كل خطوة'),
                ],
              ),
            ),
            if (_mine.isNotEmpty) ...[const SizedBox(height: 14), _MyRequests(_mine)],
            const SizedBox(height: 18),
            FormSection(
              number: 1,
              title: 'بتعمل إيه؟',
              child: LayoutBuilder(builder: (context, c) {
                final w = (c.maxWidth - 8) / 2;
                return Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final k in _kinds)
                      SizedBox(
                        width: w,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => setState(() => _kind = _kind == k.$1 ? 'other' : k.$1),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                            decoration: BoxDecoration(
                              color: _kind == k.$1 ? kNavy : Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: _kind == k.$1 ? kNavy : kLine, width: 1.5),
                            ),
                            child: Row(
                              children: [
                                Icon(k.$3, size: 20, color: _kind == k.$1 ? kOrange : kNavy),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(k.$2, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, height: 1.25, color: _kind == k.$1 ? Colors.white : kNavy)),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                );
              }),
            ),
            const SizedBox(height: 18),
            FormSection(
              number: 2,
              title: 'ورّينا التصميم',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_kind != 'dress' && _kind != 'suit') ...[
                    _DrawIt(onTap: () => openAppLink(context, '/custom-design/new?kind=$_kind')),
                    const SizedBox(height: 12),
                  ],
                  _PhotoRow(photos: _photos, onAdd: _addPhotos, onRemove: (i) => setState(() => _photos.removeAt(i))),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _details,
                    minLines: 4,
                    maxLines: 6,
                    maxLength: 1500,
                    decoration: InputDecoration(
                      hintText: _kind == 'baby'
                          ? 'مثلاً: طقم سبوع ولد أبيض وذهبي، مقاس 3 شهور، ومكتوب عليه اسم المولود'
                          : 'مثلاً: 80 تيشيرت أسود عليهم لوجو الشركة، مقاسات مختلفة',
                    ),
                    validator: (v) => (v ?? '').trim().length < 5 ? 'اكتب وصف للي عاوزه' : null,
                  ),
                  ExpansionTile(
                    tilePadding: EdgeInsets.zero,
                    title: const Text('تفاصيل زيادة (اختياري)', style: TextStyle(fontWeight: FontWeight.w600)),
                    children: [
                      Row(
                        children: [
                          Expanded(child: _field(_item, 'القطعة', hint: 'تيشيرت، فستان، بدلة…')),
                          const SizedBox(width: 10),
                          Expanded(child: _field(_qty, 'العدد', number: true)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(child: _field(_budget, 'الميزانية (ج.م)', number: true)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _link,
                        keyboardType: TextInputType.url,
                        textDirection: TextDirection.ltr,
                        decoration: const InputDecoration(labelText: 'رابط صورة أو تصميم عجبك', hintText: 'https://...'),
                        validator: (v) {
                          final t = (v ?? '').trim();
                          if (t.isEmpty) return null;
                          final u = Uri.tryParse(t);
                          return (u != null && (u.scheme == 'http' || u.scheme == 'https') && u.host.contains('.')) ? null : 'اكتب رابط صحيح أو سيبه فاضي';
                        },
                      ),
                      const SizedBox(height: 8),
                    ],
                  ),
                  const SizedBox(height: 6),
                  const Text('محتاجه إمتى؟', style: TextStyle(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    children: [
                      for (final w in _whens) ChoiceChip(label: Text(w), selected: _when == w, showCheckmark: false, onSelected: (on) => setState(() => _when = on ? w : '')),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            FormSection(
              number: 3,
              title: 'نوصلك إزاي؟',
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
                    validator: (v) => phoneError(_latin(v ?? '')),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: ChoiceChip(
                          label: const Text('كلّموني تليفون'),
                          selected: _contact == 'call',
                          showCheckmark: false,
                          onSelected: (_) => setState(() => _contact = 'call'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ChoiceChip(
                          label: const Text('كلّموني واتساب'),
                          selected: _contact == 'whatsapp',
                          showCheckmark: false,
                          onSelected: (_) => setState(() => _contact = 'whatsapp'),
                        ),
                      ),
                    ],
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
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : const Text('ابعت الطلب', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            ),
            const SizedBox(height: 8),
            const Text(
              'مفيش دفع دلوقتي ولا التزام. بتوافق على السعر الأول.',
              textAlign: TextAlign.center,
              style: TextStyle(color: kMuted, fontSize: 12.5),
            ),
          ],
        ),
      ),
    );
  }

  Widget _field(TextEditingController c, String label, {String? hint, bool number = false}) {
    return TextFormField(
      controller: c,
      keyboardType: number ? TextInputType.number : TextInputType.text,
      inputFormatters: number ? [FilteringTextInputFormatter.allow(RegExp(r'[0-9٠-٩]'))] : null,
      decoration: InputDecoration(labelText: label, hintText: hint),
    );
  }
}

class _Point extends StatelessWidget {
  const _Point(this.icon, this.text);

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 19, color: kNavy),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 13.5, color: kNavy))),
        ],
      ),
    );
  }
}

/// Opens the design tool of the website inside the app: the piece, its colour, the logo and the words, seen as they will look.
class _DrawIt extends StatelessWidget {
  const _DrawIt({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: const Color(0xFFFFF3EB),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kOrange)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(12)),
                child: const Icon(Icons.draw_outlined, color: Colors.white),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('صمّمها دلوقتي وشوف شكلها', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14.5)),
                    SizedBox(height: 2),
                    Text('تيشيرت، هودي، بولو، كاب.. حط اللوجو والكلام بنفسك', style: TextStyle(fontSize: 12.5, color: kMuted, height: 1.4)),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: kOrangeInk),
            ],
          ),
        ),
      ),
    );
  }
}

class _PhotoRow extends StatelessWidget {
  const _PhotoRow({required this.photos, required this.onAdd, required this.onRemove});

  final List<Uint8List> photos;
  final VoidCallback onAdd;
  final ValueChanged<int> onRemove;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) {
      return OutlinedButton.icon(
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54)),
        onPressed: onAdd,
        icon: const Icon(Icons.add_photo_alternate_outlined),
        label: const Text('ارفع صور لشكل شبه اللي في دماغك'),
      );
    }
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (var i = 0; i < photos.length; i++)
          SizedBox(
            width: 86,
            height: 86,
            child: Stack(
              fit: StackFit.expand,
              children: [
                ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.memory(photos[i], fit: BoxFit.cover, cacheWidth: 300)),
                PositionedDirectional(
                  top: 0,
                  end: 0,
                  child: IconButton(
                    tooltip: 'شيل الصورة',
                    onPressed: () => onRemove(i),
                    icon: const CircleAvatar(radius: 12, backgroundColor: Colors.black54, child: Icon(Icons.close, size: 15, color: Colors.white)),
                  ),
                ),
              ],
            ),
          ),
        if (photos.length < _maxPhotos)
          InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: onAdd,
            child: Container(
              width: 86,
              height: 86,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine, width: 1.5)),
              child: const Icon(Icons.add_photo_alternate_outlined, color: kOrange, semanticLabel: 'كمان صورة'),
            ),
          ),
      ],
    );
  }
}

/// Requests sent before: a tap opens the private page (offer, messages, sizes).
class _MyRequests extends StatelessWidget {
  const _MyRequests(this.items);

  final List<MyCustomRequest> items;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          for (final r in items.take(5))
            ListTile(
              onTap: () => openAppLink(context, r.link),
              leading: const Icon(Icons.checkroom_outlined, color: kOrange),
              title: Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 14.5)),
              subtitle: Text([r.number, customStepLabels[r.status] ?? 'شوف العرض والرد'].join(' · '), style: const TextStyle(fontSize: 12.5)),
              trailing: const Icon(Icons.chevron_right),
            ),
        ],
      ),
    );
  }
}
