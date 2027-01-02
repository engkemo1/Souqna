import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/bride.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/my_custom_requests.dart';
import '../util/phone.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/contact_bubbles.dart';
import '../widgets/page_hero.dart';
import '../widgets/quick_form.dart';
import '../widgets/request_form.dart';
import '../widgets/step_flow.dart';
import 'bride_box_screen.dart';

/// «جهاز العروسة», on one screen: her list as she would write it on paper (or its photo), and a number. The choices come back on her own page.
class BrideFormScreen extends StatefulWidget {
  const BrideFormScreen({super.key});

  @override
  State<BrideFormScreen> createState() => _BrideFormScreenState();
}

class _BrideFormScreenState extends State<BrideFormScreen> {
  final _list = TextEditingController();
  final _budget = TextEditingController();
  final _sizes = TextEditingController();
  final _notes = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _photos = <Uint8List>[];
  List<MyCustomRequest> _mine = const [];
  String _open = ''; // the one small question that is open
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
      final items = draft?['items']; // a list from before this page was one box
      _list.text = draft?['text'] is String
          ? '${draft?['text']}'
          : items is List
          ? writeBrideList([for (final e in items.whereType<Map>()) ('${e['name'] ?? ''}', e['qty'] is num ? (e['qty'] as num).toInt() : 1)])
          : '';
      _budget.text = '${draft?['budget'] ?? ''}';
      _sizes.text = '${draft?['sizes'] ?? ''}';
      _notes.text = '${draft?['notes'] ?? ''}';
      _month = '${draft?['month'] ?? ''}';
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
      'text': _list.text,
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
    for (final c in [_list, _budget, _sizes, _notes, _name, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  void _toggle(String name, int qty) {
    final now = readBrideList(_list.text);
    final on = now.any((l) => l.name == name);
    _change(() {
      _list.text = writeBrideList([
        for (final l in now)
          if (l.name != name) (l.note.isEmpty ? l.name : '${l.name} ${l.note}', l.qty),
        if (!on) (name, qty),
      ]);
      _error = null;
    });
  }

  Future<void> _addPhotos() async {
    final files = await ImagePicker().pickMultiImage(maxWidth: 1400, imageQuality: 82);
    final more = [for (final f in files.take(5 - _photos.length)) await f.readAsBytes()];
    if (mounted) setState(() => _photos.addAll(more));
  }

  Future<void> _submit() async {
    final phone = cleanPhone(_phone.text);
    final lines = readBrideList(_list.text);
    final problem = lines.isEmpty && _photos.isEmpty
        ? 'اكتبي حاجة واحدة على الأقل، أو صوّري قايمتك'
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
        'items': jsonEncode([
          for (final l in lines) {'group': l.group, 'name': l.name, 'qty': l.qty, if (l.note.isNotEmpty) 'note': l.note},
          if (lines.isEmpty) {'group': 'other', 'name': 'زي القايمة اللي في الصورة', 'qty': 1},
        ]),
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
    final lines = readBrideList(_list.text);
    final pieces = lines.fold<int>(0, (s, l) => s + l.qty);
    final budget = cleanPhone(_budget.text);
    bool has(String name) => lines.any((l) => l.name == name);
    final groups = [
      for (final g in brideSuggestions.entries)
        Extra(
          g.key,
          brideGroups[g.key] ?? g.key,
          g.value.any((s) => has(s.$1)) ? '${g.value.where((s) => has(s.$1)).length}' : '',
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final s in g.value) StepChip(s.$1, on: has(s.$1), onTap: () => _toggle(s.$1, s.$2))],
          ),
        ),
    ];
    final extras = [
      Extra(
        'budget',
        'الميزانية',
        budget.isEmpty ? '' : '$budget ج.م',
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final b in const [10000, 20000, 30000, 50000, 80000])
                  StepChip(
                    '${b ~/ 1000} ألف',
                    on: budget == '$b',
                    onTap: () => _change(() {
                      _budget.text = budget == '$b' ? '' : '$b';
                      _open = '';
                    }),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _budget,
              keyboardType: TextInputType.number,
              onChanged: (_) => _change(() {}),
              decoration: const InputDecoration(hintText: 'أو اكتبي مبلغ تاني'),
            ),
          ],
        ),
      ),
      Extra(
        'when',
        'ميعاد الفرح',
        _month.isEmpty ? '' : brideMonth(_month),
        DropdownButtonFormField<String>(
          initialValue: months.contains(_month) ? _month : '',
          items: [
            const DropdownMenuItem(value: '', child: Text('لسه متحددش')),
            for (final m in months) DropdownMenuItem(value: m, child: Text(brideMonth(m))),
          ],
          onChanged: (v) => _change(() {
            _month = v ?? '';
            _open = '';
          }),
        ),
      ),
      Extra(
        'sizes',
        'مقاساتك',
        _sizes.text.trim(),
        TextField(
          controller: _sizes,
          onChanged: (_) => _change(() {}),
          maxLength: 300,
          decoration: const InputDecoration(hintText: 'لبس L، جزمة 38', counterText: ''),
        ),
      ),
      Extra(
        'notes',
        'ذوقك',
        _notes.text.trim(),
        TextField(
          controller: _notes,
          onChanged: (_) => _change(() {}),
          minLines: 2,
          maxLines: 4,
          maxLength: 1500,
          decoration: const InputDecoration(hintText: 'بحب الأوف وايت، ومش بحب الستان', counterText: ''),
        ),
      ),
    ];
    return Scaffold(
      appBar: brandAppBar(title: const Text('جهاز العروسة')),
      floatingActionButton: MediaQuery.viewInsetsOf(context).bottom > 0
          ? null
          : ContactBubbles(
              intro: 'عاوزة أجهّز جهاز العروسة',
              ask: 'ممكن تبعتولي اختيارات بالصور والأسعار؟',
              said: _list.text,
              answers: [for (final e in extras) (e.name, e.said)],
            ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          const PageHero(tone: HeroTone.navy, title: 'جهاز العروسة', sub: 'اكتبي قايمتك أو صوّريها، ونبعتلك اختيارات بالصور والأسعار.', art: 'bride-art'),
          const SizedBox(height: 14),
          QuickCard(
            children: [
              TextField(
                controller: _list,
                minLines: 4,
                maxLines: 12,
                maxLength: 4000,
                onChanged: (_) => _change(() => _error = null),
                decoration: const InputDecoration(hintText: 'كل حاجة في سطر، مثلاً:\n6 بيجامات\n12 فوطة\nلحاف', hintMaxLines: 4, counterText: ''),
              ),
              if (lines.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Text('${lines.length} حاجة، $pieces قطعة', style: const TextStyle(color: kOrangeInk, fontSize: 13, fontWeight: FontWeight.w700)),
                )
              else
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton.icon(
                    onPressed: () => _change(() => _list.text = writeBrideList([for (final s in brideStarter) (s.$2, s.$3)])),
                    icon: const Icon(Icons.checklist_rounded, size: 20),
                    label: const Text('مش عارفة تبدئي؟ حطّيلي قايمة جاهزة'),
                  ),
                ),
              PhotoBar(label: 'صوّري قايمتك أو حاجات عجبتك', photos: _photos, max: 5, onAdd: _addPhotos, onRemove: (i) => setState(() => _photos.removeAt(i))),
              Extras(title: 'أو اختاري من هنا، وتتكتب لوحدها', items: groups, open: _open, onOpen: (k) => setState(() => _open = k)),
              Extras(title: 'عاوزة تزوّدي حاجة؟ (اختياري)', items: extras, open: _open, onOpen: (k) => setState(() => _open = k)),
              QuickSend(name: _name, phone: _phone, button: 'ابعتي القايمة', note: 'مفيش دفع دلوقتي. بتشوفي وتختاري الأول.', busy: _busy, error: _error, onSend: _submit),
            ],
          ),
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
        ],
      ),
    );
  }
}
