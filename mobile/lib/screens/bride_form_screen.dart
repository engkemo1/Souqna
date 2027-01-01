import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/bride.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import '../util/my_custom_requests.dart';
import '../util/phone.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/qty_stepper.dart';
import '../widgets/request_form.dart';
import '../widgets/step_flow.dart';
import 'bride_box_screen.dart';

class _Line {
  _Line(this.group, this.name, this.qty, [this.note = '']);

  final String group;
  final String name;
  int qty;
  String note;

  Map<String, dynamic> toJson() => {'group': group, 'name': name, 'qty': qty, if (note.trim().isNotEmpty) 'note': note.trim()};
}

/// «جهاز العروسة»: she writes everything she needs and her budget. The choices come back on her own page.
class BrideFormScreen extends StatefulWidget {
  const BrideFormScreen({super.key});

  @override
  State<BrideFormScreen> createState() => _BrideFormScreenState();
}

class _BrideFormScreenState extends State<BrideFormScreen> {
  final _own = TextEditingController();
  final _budget = TextEditingController();
  final _sizes = TextEditingController();
  final _notes = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _lines = <_Line>[];
  final _photos = <Uint8List>[];
  List<MyCustomRequest> _mine = const [];
  int _step = 0; // 0 = the start page
  bool _more = false;
  String _month = '';
  bool _busy = false;
  bool _sent = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final saved = context.read<SavedState>().customer;
    _name.text = saved?.name ?? '';
    _phone.text = saved?.phone ?? '';
    _restore();
  }

  Future<void> _restore() async {
    final repo = context.read<Repository>();
    final draft = await loadBrideDraft();
    var mine = await loadMyBrides();
    if (!mounted) return;
    setState(() {
      _mine = mine;
      final items = draft?['items'];
      if (items is List && _lines.isEmpty) {
        for (final e in items.whereType<Map>()) {
          _lines.add(_Line('${e['group'] ?? 'other'}', '${e['name'] ?? ''}', e['qty'] is num ? (e['qty'] as num).toInt() : 1, '${e['note'] ?? ''}'));
        }
      }
      _budget.text = '${draft?['budget'] ?? ''}';
      _sizes.text = '${draft?['sizes'] ?? ''}';
      _notes.text = '${draft?['notes'] ?? ''}';
      _month = '${draft?['month'] ?? ''}';
      _more = _sizes.text.isNotEmpty || _notes.text.isNotEmpty;
    });
    try {
      final account = (await repo.myBrides()).map(MyCustomRequest.tryFromJson).whereType<MyCustomRequest>().toList();
      mine = [...account, ...mine.where((x) => !account.any((y) => y.token == x.token))];
      if (mounted) setState(() => _mine = mine);
    } catch (_) {
      // the list on the phone is enough
    }
  }

  void _keep() {
    if (_sent) return;
    saveBrideDraft({
      'items': [for (final l in _lines) l.toJson()],
      'budget': _budget.text,
      'sizes': _sizes.text,
      'notes': _notes.text,
      'month': _month,
    });
  }

  void _change(VoidCallback f) {
    setState(f);
    _keep();
  }

  @override
  void dispose() {
    _keep();
    for (final c in [_own, _budget, _sizes, _notes, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  void _addOwn() {
    final name = _own.text.trim();
    if (name.length < 2) return;
    if (_lines.any((l) => l.name == name)) {
      _say('مكتوبة عندك في القايمة');
      return;
    }
    _change(() => _lines.add(_Line('other', name, 1)));
    _own.clear();
  }

  void _go(int step) {
    FocusScope.of(context).unfocus();
    setState(() {
      _step = step;
      _error = null;
    });
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _note(_Line l) async {
    final c = TextEditingController(text: l.note);
    final text = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text('ملاحظة على ${l.name}'),
        content: TextField(
          controller: c,
          autofocus: true,
          maxLength: 200,
          decoration: const InputDecoration(hintText: 'اللون، الخامة، المقاس…'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('رجوع')),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
            onPressed: () => Navigator.pop(dialog, c.text.trim()),
            child: const Text('حفظ'),
          ),
        ],
      ),
    );
    if (text != null && mounted) _change(() => l.note = text);
  }

  Future<void> _addPhotos() async {
    final files = await ImagePicker().pickMultiImage(maxWidth: 1400, imageQuality: 82);
    final more = [for (final f in files.take(5 - _photos.length)) await f.readAsBytes()];
    if (mounted) setState(() => _photos.addAll(more));
  }

  Future<void> _submit() async {
    final phone = cleanPhone(_phone.text);
    final problem = _lines.isEmpty
        ? 'اختاري حاجة واحدة على الأقل'
        : _name.text.trim().length < 2
        ? 'اكتبي اسمك'
        : phoneError(phone);
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final budget = cleanPhone(_budget.text);
    try {
      final r = await context.read<Repository>().createBride({
        'name': _name.text.trim(),
        'phone': phone,
        'items': jsonEncode([for (final l in _lines) l.toJson()]),
        if (budget.isNotEmpty) 'budget': budget,
        if (_month.isNotEmpty) 'wedding_date': _month,
        if (_sizes.text.trim().isNotEmpty) 'sizes': _sizes.text.trim(),
        if (_notes.text.trim().isNotEmpty) 'notes': _notes.text.trim(),
      }, photos: _photos);
      _sent = true;
      await saveBrideDraft(null);
      await rememberBride(number: r.number, token: r.token); // also asks for the alerts of this page
      if (!mounted) return;
      Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => BrideBoxScreen(token: r.token, fresh: true)));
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
    final now = DateTime.now();
    final months = [for (var i = 0; i < 24; i++) DateTime(now.year, now.month + i)].map((d) => '${d.year}-${d.month.toString().padLeft(2, '0')}').toList();
    final pieces = _lines.fold<int>(0, (s, l) => s + l.qty);
    const labels = ['اختاري', 'العدد', 'الميزانية', 'الإرسال'];
    if (_step > 1 && _lines.isEmpty) _step = 1; // the last line was taken off
    if (_step == 0) {
      return Scaffold(
        appBar: brandAppBar(title: const Text('جهاز العروسة')),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(22)),
              child: Row(
                children: [
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'جهازك من مكانك',
                          style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800),
                        ),
                        SizedBox(height: 6),
                        Text('اكتبي اللي محتاجاه وميزانيتك، وإحنا نجهّزلك اختيارات على قدها وانتي تختاري.', style: TextStyle(color: Color(0xFFD5E0F0), height: 1.6, fontSize: 13.5)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Image.asset('assets/brand/bride-art.webp', width: 104, height: 92, fit: BoxFit.contain),
                ],
              ),
            ),
            const SizedBox(height: 14),
            if (_lines.isNotEmpty)
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: kOrange),
                onPressed: () => _go(1),
                child: Text('كمّلي قايمتك (${_lines.length} حاجة)'),
              )
            else ...[
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: kOrange),
                onPressed: () {
                  _change(() => _lines.addAll([for (final s in brideStarter) _Line(s.$1, s.$2, s.$3)]));
                  _go(1);
                },
                child: const Text('ابدأي بقايمة جاهزة'),
              ),
              const SizedBox(height: 10),
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                onPressed: () => _go(1),
                child: const Text('هختار بنفسي'),
              ),
            ],
            for (final m in _mine.take(3))
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Material(
                  color: const Color(0xFFFFF3EB),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                    side: const BorderSide(color: kOrange),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: ListTile(
                    onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => BrideBoxScreen(token: m.token))),
                    leading: const Icon(Icons.diamond_outlined, color: kOrange),
                    title: const Text(
                      'افتحي جهازك',
                      style: TextStyle(fontWeight: FontWeight.w800, color: kNavy),
                    ),
                    subtitle: Text([m.number, if (m.status.isNotEmpty) brideStatusForHer[m.status] ?? ''].join(' · ')),
                    trailing: const Icon(Icons.chevron_right),
                  ),
                ),
              ),
            const SizedBox(height: 22),
            const _How(Icons.checklist_rounded, '1. تكتبي قايمتك وميزانيتك'),
            const _How(Icons.photo_library_outlined, '2. نبعتلك اختيارات بالصور والأسعار'),
            const _How(Icons.touch_app_outlined, '3. تختاري اللي يعجبك، وإحنا نكمّل'),
          ],
        ),
      );
    }
    if (_step == 1) {
      final extra = _lines.where((l) => !(brideSuggestions[l.group] ?? const <(String, int)>[]).any((s) => s.$1 == l.name)).toList();
      return StepFlow(
        name: 'جهاز العروسة',
        labels: labels,
        step: 1,
        onBack: () => _go(0),
        title: 'محتاجة إيه في جهازك؟',
        hint: 'دوسي على كل حاجة محتاجاها. العدد بعدين.',
        button: _lines.isEmpty ? 'اختاري حاجة واحدة على الأقل' : 'التالي (${_lines.length} حاجة)',
        onNext: _lines.isEmpty ? null : () => _go(2),
        children: [
          for (final g in brideSuggestions.entries)
            StepAsk(
              brideGroups[g.key] ?? g.key,
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final s in g.value)
                    () {
                      final on = _lines.any((l) => l.name == s.$1);
                      return StepChip(
                        s.$1,
                        on: on,
                        icon: on ? Icons.check : Icons.add,
                        onTap: () => _change(() => on ? _lines.removeWhere((l) => l.name == s.$1) : _lines.add(_Line(g.key, s.$1, s.$2))),
                      );
                    }(),
                ],
              ),
            ),
          StepAsk(
            'حاجة مش مكتوبة هنا؟',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (extra.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [for (final l in extra) StepChip(l.name, on: true, icon: Icons.close, onTap: () => _change(() => _lines.remove(l)))],
                    ),
                  ),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _own,
                        maxLength: 80,
                        onSubmitted: (_) => _addOwn(),
                        decoration: const InputDecoration(hintText: 'اكتبيها هنا', counterText: ''),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton.tonal(
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 50)),
                      onPressed: _addOwn,
                      child: const Text('ضيفيها'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      );
    }
    if (_step == 2) {
      return StepFlow(
        name: 'جهاز العروسة',
        labels: labels,
        step: 2,
        onBack: () => _go(1),
        title: 'ظبطي العدد',
        hint: '${_lines.length} حاجة، $pieces قطعة. حطّينالك أعداد مناسبة، غيّريها زي ما تحبي.',
        button: 'التالي',
        onNext: () => _go(3),
        children: [
          for (final g in brideGroups.entries)
            if (_lines.any((l) => l.group == g.key))
              StepAsk(
                g.value,
                child: Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: kLine),
                  ),
                  child: Column(
                    children: [
                      for (final l in _lines.where((l) => l.group == g.key))
                        Padding(
                          padding: const EdgeInsetsDirectional.only(start: 14, end: 2, top: 6, bottom: 6),
                          child: Row(
                            children: [
                              Expanded(
                                child: InkWell(
                                  onTap: () => _note(l),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        l.name,
                                        style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy),
                                      ),
                                      Text(
                                        l.note.isEmpty ? 'لون أو مقاس؟' : l.note,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(color: l.note.isEmpty ? kMuted : kOrangeInk, fontSize: 12.5, height: 1.7),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              QtyStepper(value: l.qty, onChanged: (v) => _change(() => l.qty = v)),
                              IconButton(
                                tooltip: 'شيليها',
                                onPressed: () => _change(() => _lines.remove(l)),
                                icon: const Icon(Icons.close, size: 20, color: kMuted),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
        ],
      );
    }
    if (_step == 3) {
      return StepFlow(
        name: 'جهاز العروسة',
        labels: labels,
        step: 3,
        onBack: () => _go(2),
        title: 'ميزانيتك كام للحاجات دي؟',
        hint: 'هنجيبلك كل حاجة على قدها أو قريب منها.',
        button: 'التالي',
        onNext: () => _go(4),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final b in const [10000, 20000, 30000, 50000, 80000])
                StepChip('${b ~/ 1000} ألف', on: cleanPhone(_budget.text) == '$b', onTap: () => _change(() => _budget.text = cleanPhone(_budget.text) == '$b' ? '' : '$b')),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _budget,
            keyboardType: TextInputType.number,
            onChanged: (_) => _change(() {}),
            decoration: const InputDecoration(hintText: 'أو اكتبي مبلغ تاني', suffixText: 'ج.م'),
          ),
          const SizedBox(height: 24),
          StepAsk(
            'الفرح إمتى؟',
            child: DropdownButtonFormField<String>(
              initialValue: months.contains(_month) ? _month : '',
              items: [
                const DropdownMenuItem(value: '', child: Text('لسه متحددش')),
                for (final m in months) DropdownMenuItem(value: m, child: Text(brideMonth(m))),
              ],
              onChanged: (v) => _change(() => _month = v ?? ''),
            ),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            onTap: () => setState(() => _more = !_more),
            title: const Text(
              'مقاساتك وذوقك وصور عجبتك',
              style: TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 15),
            ),
            subtitle: const Text('اختياري', style: TextStyle(color: kMuted, fontSize: 12.5)),
            trailing: Icon(_more ? Icons.expand_less : Icons.expand_more),
          ),
          if (_more) ...[
            const SizedBox(height: 8),
            TextField(
              controller: _sizes,
              onChanged: (_) => _keep(),
              maxLength: 300,
              decoration: const InputDecoration(labelText: 'مقاساتك', hintText: 'لبس L، جزمة 38', counterText: ''),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _notes,
              onChanged: (_) => _keep(),
              minLines: 2,
              maxLines: 4,
              maxLength: 1500,
              decoration: const InputDecoration(labelText: 'ذوقك وألوانك', hintText: 'بحب الأوف وايت، ومش بحب الستان', counterText: ''),
            ),
            const SizedBox(height: 12),
            if (_photos.length < 5)
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: _addPhotos,
                icon: const Icon(Icons.add_photo_alternate_outlined),
                label: const Text('صور لحاجات عجبتك (لحد 5)'),
              ),
            if (_photos.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (var i = 0; i < _photos.length; i++)
                      SizedBox(
                        width: 80,
                        height: 80,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: Image.memory(_photos[i], fit: BoxFit.cover, cacheWidth: 280),
                            ),
                            PositionedDirectional(
                              top: 0,
                              end: 0,
                              child: IconButton(
                                tooltip: 'شيل الصورة',
                                onPressed: () => setState(() => _photos.removeAt(i)),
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
                  ],
                ),
              ),
          ],
        ],
      );
    }
    final budget = int.tryParse(cleanPhone(_budget.text));
    return StepFlow(
      name: 'جهاز العروسة',
      labels: labels,
      step: 4,
      onBack: () => _go(3),
      title: 'نبعتلك الاختيارات فين؟',
      button: 'ابعتي القايمة',
      onNext: _submit,
      busy: _busy,
      error: _error,
      under: 'مفيش دفع دلوقتي. بتشوفي وتختاري الأول.',
      children: [
        StepSummary(
          icon: Icons.diamond_outlined,
          title: '${_lines.length} حاجة، $pieces قطعة',
          text: [if (budget != null && budget > 0) 'الميزانية ${formatEgp(budget)}' else 'من غير ميزانية محددة', if (_month.isNotEmpty) 'الفرح ${brideMonth(_month)}'].join(' · '),
          edit: 'عدّلي',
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
      ],
    );
  }
}

class _How extends StatelessWidget {
  const _How(this.icon, this.text);

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(color: const Color(0xFFFFF3EB), borderRadius: BorderRadius.circular(14)),
            child: Icon(icon, color: kOrange, size: 22),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy),
            ),
          ),
        ],
      ),
    );
  }
}
