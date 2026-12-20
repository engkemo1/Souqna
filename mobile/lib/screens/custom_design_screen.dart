import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/request_form.dart';

const _kinds = <(String, String)>[
  ('graduation', 'تخرّج / مناقشة مشروع'),
  ('company', 'شركة / موظفين'),
  ('restaurant', 'مطعم / كافيه'),
  ('team', 'مدرسة / فريق / نادي'),
  ('baby', 'طقم سبوع للأطفال'),
  ('dress', 'فستان بتصميمك'),
  ('suit', 'بدلة بتصميمك'),
  ('event', 'مناسبة (خطوبة · فرح · عيد ميلاد)'),
  ('other', 'أي حاجة تانية'),
];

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
    for (final c in [_details, _item, _qty, _budget, _neededBy, _name, _phone]) {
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
      'phone': _phone.text.trim(),
      'kind': _kind,
      'details': _details.text.trim(),
      'contact_pref': _contact,
      if (_item.text.trim().isNotEmpty) 'item': _item.text.trim(),
      if (_qty.text.trim().isNotEmpty) 'qty': _qty.text.trim(),
      if (_budget.text.trim().isNotEmpty) 'budget': _budget.text.trim(),
      if (_neededBy.text.trim().isNotEmpty) 'needed_by': _neededBy.text.trim(),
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
        appBar: AppBar(title: const Text('تصميم خاص')),
        body: RequestSent(
          number: _number == '-' ? '' : _number!,
          message: 'خدمة العملاء هتكلمك ${_contact == 'whatsapp' ? 'على واتساب' : 'تليفون'} قريب عشان نتفق على التفاصيل والسعر.',
          onDone: () => Navigator.of(context).pop(),
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('تصميم خاص')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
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
              title: 'الطلب لمين؟',
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final k in _kinds)
                    ChoiceChip(
                      label: Text(k.$2),
                      selected: _kind == k.$1,
                      showCheckmark: false,
                      onSelected: (_) => setState(() => _kind = _kind == k.$1 ? 'other' : k.$1),
                    ),
                ],
              ),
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
                    validator: phoneError,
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
              child: _busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : const Text('ابعت الطلب'),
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
