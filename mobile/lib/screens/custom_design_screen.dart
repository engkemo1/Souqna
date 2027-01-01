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
import '../widgets/step_flow.dart';

/// The start page: what is it? The pieces with a logo or words are drawn on the website's design tool, inside the app.
const _paths = <(String, String, String, IconData)>[
  ('dress', 'فستان', 'بالشكل والقماش اللي تحبيه', Icons.checkroom_outlined),
  ('suit', 'بدلة', 'مقاسك ولونك وقصّتك', Icons.style_outlined),
  ('baby', 'طقم سبوع', 'باسم المولود', Icons.child_care_outlined),
  ('other', 'حاجة تانية', 'براند أو فكرة مختلفة', Icons.auto_fix_high_outlined),
];
const _printKinds = {'graduation', 'company', 'restaurant', 'team', 'event'};
const _ask = {'dress': 'احكيلنا عن الفستان', 'suit': 'احكيلنا عن البدلة', 'baby': 'احكيلنا عن طقم السبوع', 'other': 'احكيلنا عن فكرتك'};
const _hint = {
  'dress': 'مثلاً: فستان خطوبة موف بكم طويل ودانتيل من فوق',
  'suit': 'مثلاً: بدلة كحلي سليم فيت 3 قطع للفرح',
  'baby': 'مثلاً: طقم سبوع ولد أبيض وذهبي، 3 شهور، ومكتوب عليه اسم المولود',
  'other': 'مثلاً: عاوز أعمل براند هوديز، 50 قطعة بلوجو بتاعي',
};
const _qtys = ['1', '10', '20', '50', '100'];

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
  late String _kind = _paths.any((k) => k.$1 == widget.kind) ? widget.kind! : 'other';
  late int _step = _paths.any((k) => k.$1 == widget.kind) ? 1 : 0; // 0 = the start page
  bool _money = false;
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
    setState(() {
      _photos.addAll(more);
      _error = null;
    });
    if (files.length > room) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('بناخد لحد 5 صور.')));
  }

  @override
  void dispose() {
    for (final c in [_details, _qty, _budget, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    final said = _details.text.trim();
    final problem = _name.text.trim().length < 2 ? 'اكتب اسمك' : phoneError(_latin(_phone.text));
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final body = <String, String>{
      'name': _name.text.trim(),
      'phone': _latin(_phone.text.trim()),
      'kind': _kind,
      'details': said.length >= 5 ? said : 'زي الصور المرفقة. $said'.trim(),
      'contact_pref': _contact,
      if (!_tailored && _qty.text.trim().isNotEmpty) 'qty': _latin(_qty.text.trim()),
      if (_money && _budget.text.trim().isNotEmpty) 'budget': _latin(_budget.text.trim()),
      if (_when.isNotEmpty) 'needed_by': _when,
    };
    try {
      final r = await context.read<Repository>().sendCustomRequest(body, photos: _photos);
      final sent = MyCustomRequest(number: r.number, token: r.token, title: _kind == 'other' ? 'تصميم خاص' : _titleOf(_kind));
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

  bool get _tailored => _kind == 'dress' || _kind == 'suit';
  String _titleOf(String kind) => _paths.firstWhere((k) => k.$1 == kind).$2;

  void _go(int step) {
    FocusScope.of(context).unfocus();
    setState(() {
      _step = step;
      _error = null;
    });
  }

  void _next() {
    if (_step == 1 && _details.text.trim().length < 5 && _photos.isEmpty) {
      setState(() => _error = 'اكتب سطر واحد أو ارفع صورة');
      return;
    }
    _go(_step + 1);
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
    if (_step == 0) return _start(context);
    const labels = ['التصميم', 'التفاصيل', 'الإرسال'];
    if (_step == 1) {
      return StepFlow(
        name: 'تصميم خاص',
        labels: labels,
        step: 1,
        onBack: () => _go(0),
        title: _ask[_kind] ?? 'احكيلنا عن فكرتك',
        hint: 'صورة لحاجة شبهها، أو سطر واحد. أي حاجة منهم تكفي.',
        button: 'التالي',
        onNext: _next,
        error: _error,
        children: [
          StepAsk(
            'صور',
            child: _PhotoRow(photos: _photos, onAdd: _addPhotos, onRemove: (i) => setState(() => _photos.removeAt(i))),
          ),
          StepAsk(
            'اكتب عاوز إيه',
            child: TextField(
              controller: _details,
              minLines: 4,
              maxLines: 7,
              maxLength: 1500,
              onChanged: (_) {
                if (_error != null) setState(() => _error = null);
              },
              decoration: InputDecoration(hintText: _hint[_kind], hintMaxLines: 3, counterText: ''),
            ),
          ),
        ],
      );
    }
    if (_step == 2) {
      final other = _qtys.contains(_latin(_qty.text)) ? '' : _qty.text;
      return StepFlow(
        name: 'تصميم خاص',
        labels: labels,
        step: 2,
        onBack: () => _go(1),
        title: 'كام سؤال سريع',
        hint: 'عشان السعر يطلع مظبوط. اللي مش عارفه عدّيه.',
        button: 'التالي',
        onNext: _next,
        children: [
          if (!_tailored)
            StepAsk(
              'كام قطعة؟',
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final n in _qtys) StepChip(n, on: _latin(_qty.text) == n, onTap: () => setState(() => _qty.text = n)),
                  StepChip(other.isEmpty ? 'عدد تاني' : other, on: other.isNotEmpty, icon: Icons.edit_outlined, onTap: _askQty),
                ],
              ),
            ),
          StepAsk(
            'محتاجه إمتى؟',
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [for (final w in _whens) StepChip(w, on: _when == w, onTap: () => setState(() => _when = _when == w ? '' : w))],
            ),
          ),
          if (_money)
            StepAsk('ميزانيتك كام؟', optional: true, child: _number(_budget, 'مثلاً: 1500', suffix: 'ج.م'))
          else
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(onPressed: () => setState(() => _money = true), icon: const Icon(Icons.add, size: 18), label: const Text('حاطط ميزانية معيّنة؟')),
            ),
        ],
      );
    }
    return StepFlow(
      name: 'تصميم خاص',
      labels: labels,
      step: 3,
      onBack: () => _go(2),
      title: 'نبعتلك السعر فين؟',
      button: 'ابعت واعرف السعر',
      onNext: _submit,
      busy: _busy,
      error: _error,
      under: 'مفيش دفع دلوقتي. بتوافق على السعر الأول.',
      children: [
        StepSummary(
          icon: _paths.firstWhere((k) => k.$1 == _kind).$4,
          title: _kind == 'other' ? 'تصميم خاص' : _titleOf(_kind),
          text: [
            if (!_tailored && _qty.text.isNotEmpty) 'العدد: ${_qty.text}',
            if (_when.isNotEmpty) _when,
            if (_photos.isNotEmpty) 'الصور: ${_photos.length}',
            if (_details.text.trim().isNotEmpty) _details.text.trim(),
          ].join(' · '),
          edit: 'عدّل',
          onEdit: () => _go(1),
        ),
        TextField(
          controller: _name,
          textInputAction: TextInputAction.next,
          decoration: const InputDecoration(labelText: 'اسمك'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _phone,
          keyboardType: TextInputType.phone,
          textDirection: TextDirection.ltr,
          decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01XXXXXXXXX'),
        ),
        const SizedBox(height: 22),
        StepAsk(
          'تحب نكلمك إزاي؟',
          child: Wrap(
            spacing: 8,
            children: [
              StepChip('واتساب', icon: Icons.chat_outlined, on: _contact == 'whatsapp', onTap: () => setState(() => _contact = 'whatsapp')),
              StepChip('مكالمة', icon: Icons.phone_outlined, on: _contact == 'call', onTap: () => setState(() => _contact = 'call')),
            ],
          ),
        ),
      ],
    );
  }

  Widget _number(TextEditingController c, String hint, {String? suffix, bool autofocus = false}) => TextField(
    controller: c,
    autofocus: autofocus,
    keyboardType: TextInputType.number,
    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9٠-٩]')), LengthLimitingTextInputFormatter(6)],
    decoration: InputDecoration(hintText: hint, suffixText: suffix),
  );

  Future<void> _askQty() async {
    final c = TextEditingController(text: _qtys.contains(_latin(_qty.text)) ? '' : _qty.text);
    final n = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('كام قطعة؟'),
        content: _number(c, 'اكتب العدد', autofocus: true),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('رجوع')),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: () => Navigator.pop(dialog, _latin(c.text.trim())),
            child: const Text('تمام'),
          ),
        ],
      ),
    );
    if (n != null && mounted) setState(() => _qty.text = (int.tryParse(n) ?? 0) > 0 ? '${int.parse(n)}' : '');
  }

  Widget _start(BuildContext context) {
    final kind = _printKinds.contains(widget.kind) ? '?kind=${widget.kind}' : '';
    return Scaffold(
      appBar: brandAppBar(title: const Text('تصميم خاص')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
        children: [
          const Text(
            'عاوز تعمل إيه؟',
            style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: kNavy),
          ),
          const Text('اختار، ورّينا فكرتك، ويوصلك السعر. مفيش دفع دلوقتي.', style: TextStyle(color: kMuted, height: 1.7)),
          const SizedBox(height: 16),
          _DrawIt(onTap: () => openAppLink(context, '/custom-design/new$kind')),
          const SizedBox(height: 12),
          for (final p in _paths)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Material(
                color: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                  side: const BorderSide(color: kLine),
                ),
                clipBehavior: Clip.antiAlias,
                child: ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                  onTap: () {
                    _kind = p.$1;
                    _go(1);
                  },
                  leading: Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(color: const Color(0xFFFFF3EB), borderRadius: BorderRadius.circular(14)),
                    child: Icon(p.$4, color: kOrange),
                  ),
                  title: Text(
                    p.$2,
                    style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5),
                  ),
                  subtitle: Text(p.$3, style: const TextStyle(color: kMuted, fontSize: 13)),
                  trailing: const Icon(Icons.chevron_right, color: kMuted),
                ),
              ),
            ),
          if (_mine.isNotEmpty) ...[
            const SizedBox(height: 10),
            const Text(
              'طلباتك',
              style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15.5),
            ),
            const SizedBox(height: 8),
            _MyRequests(_mine),
          ],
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
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: kOrange),
      ),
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
                    Text(
                      'صمّم تيشيرت أو هودي',
                      style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 14.5),
                    ),
                    SizedBox(height: 2),
                    Text('حط لوجو أو كلام وشوف شكلها. قطعة واحدة أو مية.', style: TextStyle(fontSize: 12.5, color: kMuted, height: 1.4)),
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
