import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../config/contact.dart';
import '../util/app_links.dart';
import '../widgets/app_chrome.dart';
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
  ('other', 'أي حاجة تانية', Icons.edit_note_rounded),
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

/// «تصميم خاص» / تصنيع للغير: tell Twist what you want made; customer service calls back. No payment.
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
  final _neededBy = TextEditingController();
  final _link = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  late String _kind = _kinds.any((k) => k.$1 == widget.kind) ? widget.kind! : 'other';
  String _contact = 'call';
  bool _busy = false;
  String? _error;
  String? _number;

  @override
  void initState() {
    super.initState();
    final saved = context.read<SavedState>().customer;
    _name.text = saved?.name ?? '';
    _phone.text = saved?.phone ?? '';
  }

  @override
  void dispose() {
    for (final c in [_details, _item, _qty, _budget, _neededBy, _link, _name, _phone]) {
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
    final body = <String, dynamic>{
      'name': _name.text.trim(),
      'phone': _latin(_phone.text.trim()),
      'kind': _kind,
      'details': _details.text.trim(),
      'contact_pref': _contact,
      if (_item.text.trim().isNotEmpty) 'item': _item.text.trim(),
      if (_qty.text.trim().isNotEmpty) 'qty': _latin(_qty.text.trim()),
      if (_budget.text.trim().isNotEmpty) 'budget': _latin(_budget.text.trim()),
      if (_neededBy.text.trim().isNotEmpty) 'needed_by': _neededBy.text.trim(),
      if (_link.text.trim().isNotEmpty) 'link': _link.text.trim(),
    };
    try {
      final number = await context.read<Repository>().sendCustomRequest(body);
      if (!mounted) return;
      setState(() {
        _number = number.isEmpty ? '-' : number;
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
        appBar: brandAppBar(title: const Text('تصميم خاص')),
        body: RequestSent(
          number: _number == '-' ? '' : _number!,
          message: 'خدمة العملاء هتكلمك ${_contact == 'whatsapp' ? 'على واتساب' : 'تليفون'} قريب عشان نتفق على التفاصيل والسعر.',
          onDone: () => Navigator.of(context).pop(),
          extra: OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFF1FA855), minimumSize: const Size.fromHeight(46)),
            onPressed: () => openAppLink(context, Contact.whatsappLink('أهلاً، ده طلب التصميم رقم ${_number == '-' ? '' : _number}. هبعتلكم صور التصميم اللي في دماغي.'), external: true),
            icon: const Icon(Icons.photo_camera_outlined, size: 19),
            label: const Text('ابعت صور التصميم على واتساب'),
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
              'أي تصميم ملابس في دماغك.. بيتنفّذ لك',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: kNavy),
            ),
            const SizedBox(height: 6),
            const Text(
              'لطفلك، لشركتك، لمطعمك، لمدرستك، للتخرّج أو أي مناسبة: ملابس، يونيفورم، فساتين، بدل، وأي حاجة تانية. قولنا اللي عاوزه وهنكلمك.',
              textAlign: TextAlign.center,
              style: TextStyle(color: kMuted, height: 1.6),
            ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: kSurface, borderRadius: BorderRadius.circular(16)),
              child: const Column(
                children: [
                  _Point(Icons.chat_bubble_outline, 'ابعت الطلب من غير ما تدفع حاجة'),
                  _Point(Icons.phone_in_talk_outlined, 'خدمة العملاء بتكلمك وتتفق معاك على التصميم والسعر'),
                  _Point(Icons.groups_outlined, 'بننفّذ مع محلات وورش شغالين معانا في بنها'),
                ],
              ),
            ),
            const SizedBox(height: 18),
            FormSection(
              number: 1,
              title: 'الطلب لمين؟ (اختياري)',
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
              title: 'عاوز إيه بالظبط؟',
              child: Column(
                children: [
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
                          const SizedBox(width: 10),
                          Expanded(child: _field(_neededBy, 'محتاجه إمتى', hint: 'آخر الشهر')),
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
                ],
              ),
            ),
            const SizedBox(height: 10),
            FormSection(
              number: 3,
              title: 'نكلمك على إيه؟',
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
              'مفيش دفع ولا التزام. هنتفق على السعر والتفاصيل في المكالمة.',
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
