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
import '../widgets/contact_bubbles.dart';
import '../widgets/page_hero.dart';
import '../widgets/request_form.dart';
import '../widgets/step_flow.dart';

/// What people ask for, as one tap above the box: key, name, the kind the team sees. Nobody has to choose. The same list as the website's.
const _types = <(String, String, String)>[
  ('dress', 'فستان', 'dress'),
  ('suit', 'بدلة', 'suit'),
  ('tshirt', 'تيشيرت أو هودي', 'other'),
  ('company', 'يونيفورم', 'company'),
  ('baby', 'طقم سبوع', 'baby'),
  ('graduation', 'دفعة تخرّج', 'graduation'),
];
const _printKinds = {'graduation', 'company', 'restaurant', 'team', 'event'};
const _hint = {
  'dress': 'مثلاً: فستان خطوبة موف بكم طويل ودانتيل من فوق',
  'suit': 'مثلاً: بدلة كحلي سليم فيت 3 قطع للفرح',
  'baby': 'مثلاً: طقم سبوع ولد أبيض وذهبي، 3 شهور، ومكتوب عليه اسم المولود',
  'tshirt': 'مثلاً: هودي أسود مقاس XL، وعليه اسمي على الضهر بخط أبيض',
  'company': 'مثلاً: 30 بولو كحلي بلوجو الشركة على الصدر',
  'graduation': 'مثلاً: 80 تيشيرت أسود عليهم اسم الدفعة قدّام واسم كل واحد على الضهر',
  '': 'مثلاً: فستان خطوبة موف بكم طويل ودانتيل من فوق، مقاس 40',
};
const _colors = <(String, Color)>[
  ('أسود', Color(0xFF16181D)),
  ('أبيض', Color(0xFFFFFFFF)),
  ('كحلي', Color(0xFF12264F)),
  ('رمادي', Color(0xFF9AA1AC)),
  ('بيج', Color(0xFFDCC7A6)),
  ('بني', Color(0xFF6B4630)),
  ('أحمر', Color(0xFFC8202F)),
  ('وردي', Color(0xFFF2A7BE)),
  ('موف', Color(0xFF8C6BB8)),
  ('أزرق', Color(0xFF2F6FD6)),
  ('زيتي', Color(0xFF5B6236)),
  ('أخضر', Color(0xFF1F8A54)),
];
const _fabrics = ['على ذوقكم', 'قطن', 'ميلتون', 'كتان', 'جينز', 'ستان', 'دانتيل', 'شيفون'];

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
  final _details = TextEditingController();
  final _qty = TextEditingController();
  final _budget = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  late String _type = _types.any((t) => t.$1 == widget.kind) ? widget.kind! : '';
  final _size = TextEditingController();
  String _color = '';
  String _fabric = '';
  String _open = ''; // the one small question that is open
  final _photos = <Uint8List>[];
  String _when = '';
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
    setState(() {
      _photos.addAll(more);
      _error = null;
    });
    if (files.length > room) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('بناخد لحد 5 صور.')));
  }

  @override
  void dispose() {
    for (final c in [_details, _qty, _size, _budget, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    final said = _details.text.trim();
    final problem = said.length < 5 && _photos.isEmpty
        ? 'اكتب سطر واحد أو ضيف صورة'
        : _name.text.trim().length < 2 ? 'اكتب اسمك' : phoneError(_latin(_phone.text));
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final type = _types.where((t) => t.$1 == _type).firstOrNull;
    // the small questions go to the team under the customer's own words, one on a line (as the website sends them)
    final answers = [
      if (_size.text.trim().isNotEmpty) 'المقاس: ${_size.text.trim()}',
      if (_color.isNotEmpty) 'اللون: $_color',
      if (_fabric.isNotEmpty) 'الخامة: $_fabric',
    ].join('\n');
    final words = said.length >= 5 ? said : 'زي الصور المرفقة. $said'.trim();
    final body = <String, String>{
      'name': _name.text.trim(),
      'phone': _latin(_phone.text.trim()),
      'kind': type?.$3 ?? 'other',
      if (_type == 'tshirt') 'item': type!.$2,
      'details': answers.isEmpty ? words : '$words\n\n$answers',
      'contact_pref': 'whatsapp',
      if (_qty.text.trim().isNotEmpty) 'qty': _latin(_qty.text.trim()),
      if (_budget.text.trim().isNotEmpty) 'budget': _latin(_budget.text.trim()),
      if (_when.isNotEmpty) 'needed_by': _when,
    };
    try {
      final r = await context.read<Repository>().sendCustomRequest(body, photos: _photos);
      final sent = MyCustomRequest(number: r.number, token: r.token, title: type?.$2 ?? 'تصميم خاص');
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

  /// Write it, add a photo, send: one page. Drawing the piece is there for who wants it, never in the way.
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
    final draw = _printKinds.contains(widget.kind) ? '?kind=${widget.kind}' : '';
    final count = int.tryParse(_latin(_qty.text)) ?? 0;
    final about = _types.where((t) => t.$1 == _type).map((t) => t.$2).firstOrNull ?? '';
    return Scaffold(
      appBar: brandAppBar(title: const Text('تصميم خاص')),
      floatingActionButton: MediaQuery.viewInsetsOf(context).bottom > 0 ? null : ContactBubbles(
        intro: 'عاوز أعمل تصميم خاص',
        ask: 'ممكن أعرف السعر؟',
        said: _details.text,
        answers: [('النوع', about), ('الكمية', _qty.text), ('المقاس', _size.text), ('اللون', _color), ('الخامة', _fabric), ('الميعاد', _when), ('الميزانية', _budget.text.isEmpty ? '' : '${_budget.text} ج.م')],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 150), // the last button stays clear of the round ones
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          const PageHero(tone: HeroTone.navy, title: 'قولنا عاوز إيه', sub: 'اكتب سطر أو ابعت صورة، ونبعتلك السعر. بس كده.', art: 'art-design'),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22), border: Border.all(color: kLine)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _details,
                  minLines: 3,
                  maxLines: 8,
                  maxLength: 1000,
                  onChanged: (_) => setState(() => _error = null),
                  decoration: InputDecoration(hintText: _hint[_type] ?? _hint[''], hintMaxLines: 3, counterText: ''),
                ),
                const SizedBox(height: 10),
                _PhotoRow(photos: _photos, onAdd: _addPhotos, onRemove: (i) => setState(() => _photos.removeAt(i))),
                const SizedBox(height: 16),
                const Text('عاوز تزوّد حاجة؟ (اختياري)', style: TextStyle(color: kMuted, fontSize: 13)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _extra('qty', 'الكمية', _qty.text),
                    _extra('size', 'المقاس', _size.text.trim()),
                    _extra('color', 'اللون', _color),
                    _extra('fabric', 'الخامة', _fabric),
                    _extra('when', 'الميعاد', _when),
                    _extra('budget', 'الميزانية', _budget.text.isEmpty ? '' : '${_budget.text} ج.م'),
                  ],
                ),
                if (_open.isNotEmpty)
                  Container(
                    margin: const EdgeInsets.only(top: 12),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
                    child: _answer(count),
                  ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _name,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(labelText: 'اسمك'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _phone,
                        keyboardType: TextInputType.phone,
                        textDirection: TextDirection.ltr,
                        decoration: const InputDecoration(labelText: 'رقم الواتساب'),
                      ),
                    ),
                  ],
                ),
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700)),
                  ),
                const SizedBox(height: 14),
                FilledButton(
                  onPressed: _busy ? null : _submit,
                  child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('ابعت واعرف السعر'),
                ),
                const SizedBox(height: 6),
                const Text('مفيش دفع دلوقتي. بتوافق على السعر الأول.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 12.5)),
              ],
            ),
          ),
          const SizedBox(height: 4),
          TextButton.icon(
            onPressed: () => openAppLink(context, '/custom-design/new$draw'),
            icon: const Icon(Icons.draw_outlined, size: 19),
            label: const Text('أو صمّم تيشيرت أو هودي بنفسك'),
          ),
          if (_mine.isNotEmpty) ...[
            const SizedBox(height: 10),
            const Text('طلباتك', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5)),
            const SizedBox(height: 8),
            _MyRequests(_mine),
          ],
        ],
      ),
    );
  }

  /// A small button that opens one question, and shows its answer once there is one.
  Widget _extra(String key, String name, String said) => StepChip(
    said.isEmpty ? name : '$name: ${said.length > 18 ? '${said.substring(0, 18)}…' : said}',
    icon: said.isNotEmpty ? null : (_open == key ? Icons.remove : Icons.add),
    on: said.isNotEmpty,
    onTap: () => setState(() => _open = _open == key ? '' : key),
  );

  Widget _choices(List<String> list, String now, ValueChanged<String> pick) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      for (final v in list)
        StepChip(
          v,
          on: now == v,
          onTap: () => setState(() {
            pick(now == v ? '' : v);
            _open = '';
          }),
        ),
    ],
  );

  Widget _answer(int count) => switch (_open) {
    'qty' => Row(
      children: [
        IconButton.outlined(tooltip: 'زوّد', onPressed: () => _setQty(count + 1), icon: const Icon(Icons.add)),
        const SizedBox(width: 8),
        Expanded(child: _number(_qty, 'كام قطعة؟')),
        const SizedBox(width: 8),
        IconButton.outlined(tooltip: 'قلّل', onPressed: count > 0 ? () => _setQty(count - 1) : null, icon: const Icon(Icons.remove)),
      ],
    ),
    'size' => TextField(
      controller: _size,
      maxLength: 120,
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(hintText: count > 1 ? 'مثلاً: 3 لارج و2 إكس لارج' : 'مثلاً: XL، أو طولك ووزنك', counterText: ''),
    ),
    'color' => Wrap(
      spacing: 10,
      runSpacing: 10,
      children: [
        for (final c in _colors)
          Semantics(
            button: true,
            selected: _color == c.$1,
            label: c.$1,
            child: GestureDetector(
              onTap: () => setState(() {
                _color = _color == c.$1 ? '' : c.$1;
                _open = '';
              }),
              child: Container(
                width: 44,
                height: 44,
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _color == c.$1 ? kOrange : Colors.transparent, width: 3)),
                child: DecoratedBox(decoration: BoxDecoration(shape: BoxShape.circle, color: c.$2, border: Border.all(color: Colors.black12))),
              ),
            ),
          ),
      ],
    ),
    'fabric' => _choices(_fabrics, _fabric, (v) => _fabric = v),
    'when' => _choices(_whens, _when, (v) => _when = v),
    _ => _number(_budget, 'مثلاً: 1500 ج.م'),
  };

  void _setQty(int n) => setState(() => _qty.text = n > 0 ? '$n' : '');

  Widget _number(TextEditingController c, String hint) => TextField(
    controller: c,
    keyboardType: TextInputType.number,
    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9٠-٩]')), LengthLimitingTextInputFormatter(6)],
    onChanged: (_) => setState(() {}),
    decoration: InputDecoration(hintText: hint),
  );
}

class _PhotoRow extends StatelessWidget {
  const _PhotoRow({required this.photos, required this.onAdd, required this.onRemove});

  final List<Uint8List> photos;
  final VoidCallback onAdd;
  final ValueChanged<int> onRemove;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) {
      return Material(
        color: const Color(0xFFFFF8F3),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: kOrange, width: 1.5),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onAdd,
          child: const Padding(
            padding: EdgeInsets.symmetric(vertical: 15, horizontal: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.photo_camera_outlined, color: kOrange, size: 25),
                SizedBox(width: 10),
                Text('ضيف صورة', style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800, color: kOrangeInk)),
              ],
            ),
          ),
        ),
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
                ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: Image.memory(photos[i], fit: BoxFit.cover, cacheWidth: 300),
                ),
                PositionedDirectional(
                  top: 0,
                  end: 0,
                  child: IconButton(
                    tooltip: 'شيل الصورة',
                    onPressed: () => onRemove(i),
                    icon: const CircleAvatar(
                      radius: 12,
                      backgroundColor: Colors.black54,
                      child: Icon(Icons.close, size: 15, color: Colors.white),
                    ),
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
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: kLine, width: 1.5),
              ),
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
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: kLine),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          for (final r in items.take(5))
            ListTile(
              onTap: () => openAppLink(context, r.link),
              leading: const Icon(Icons.checkroom_outlined, color: kOrange),
              title: Text(
                r.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 14.5),
              ),
              subtitle: Text([r.number, customStepLabels[r.status] ?? 'شوف العرض والرد'].join(' · '), style: const TextStyle(fontSize: 12.5)),
              trailing: const Icon(Icons.chevron_right),
            ),
        ],
      ),
    );
  }
}
