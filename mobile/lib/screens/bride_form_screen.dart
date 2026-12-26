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
import '../widgets/qty_stepper.dart';
import '../widgets/request_form.dart';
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
  String _tab = 'home';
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
    saveBrideDraft({'items': [for (final l in _lines) l.toJson()], 'budget': _budget.text, 'sizes': _sizes.text, 'notes': _notes.text, 'month': _month});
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
    _change(() => _lines.add(_Line(_tab, name, 1)));
    _own.clear();
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _note(_Line l) async {
    final c = TextEditingController(text: l.note);
    final text = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text('ملاحظة على ${l.name}'),
        content: TextField(controller: c, autofocus: true, maxLength: 200, decoration: const InputDecoration(hintText: 'اللون، الخامة، المقاس…')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(dialog, c.text.trim()), child: const Text('حفظ')),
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
    return Scaffold(
      appBar: brandAppBar(title: const Text('جهاز العروسة')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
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
                      Text('جهازك من مكانك', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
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
          for (final m in _mine.take(3))
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Material(
                color: const Color(0xFFFFF3EB),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kOrange)),
                clipBehavior: Clip.antiAlias,
                child: ListTile(
                  onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => BrideBoxScreen(token: m.token))),
                  leading: const Icon(Icons.diamond_outlined, color: kOrange),
                  title: const Text('افتحي جهازك', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                  subtitle: Text([m.number, if (m.status.isNotEmpty) brideStatusForHer[m.status] ?? ''].join(' · ')),
                  trailing: const Icon(Icons.chevron_right),
                ),
              ),
            ),
          const SizedBox(height: 20),
          FormSection(
            number: 1,
            title: 'محتاجة إيه في جهازك؟',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_lines.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: OutlinedButton.icon(
                      onPressed: () => _change(() => _lines.addAll([for (final s in brideStarter) _Line(s.$1, s.$2, s.$3)])),
                      icon: const Icon(Icons.playlist_add_check),
                      label: const Text('ابدأي بقايمة جاهزة'),
                    ),
                  ),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final g in brideSuggestions.keys)
                        Padding(
                          padding: const EdgeInsetsDirectional.only(end: 8),
                          child: ChoiceChip(label: Text(brideGroups[g] ?? g), selected: _tab == g, showCheckmark: false, onSelected: (_) => setState(() => _tab = g)),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    for (final s in brideSuggestions[_tab] ?? const <(String, int)>[])
                      FilterChip(
                        label: Text(s.$1),
                        selected: _lines.any((l) => l.name == s.$1),
                        onSelected: (on) => _change(() => on ? _lines.add(_Line(_tab, s.$1, s.$2)) : _lines.removeWhere((l) => l.name == s.$1)),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(child: TextField(controller: _own, maxLength: 80, onSubmitted: (_) => _addOwn(), decoration: const InputDecoration(hintText: 'حاجة تانية؟ اكتبيها', counterText: ''))),
                    const SizedBox(width: 8),
                    FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(0, 50)), onPressed: _addOwn, child: const Text('ضيفيها')),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FormSection(
            number: 2,
            title: _lines.isEmpty ? 'قايمتك' : 'قايمتك · ${_lines.length} حاجة · $pieces قطعة',
            child: _lines.isEmpty
                ? const Text('اختاري من فوق وهتلاقي كل حاجة هنا، تظبطي عددها وتكتبي ملاحظتك.', style: TextStyle(color: kMuted))
                : Container(
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                    child: Column(
                      children: [
                        for (final l in _lines)
                          Padding(
                            padding: const EdgeInsetsDirectional.only(start: 14, end: 2, top: 4, bottom: 4),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(l.name, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                                      if (l.note.isNotEmpty) Text(l.note, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                                    ],
                                  ),
                                ),
                                QtyStepper(value: l.qty, onChanged: (v) => _change(() => l.qty = v)),
                                IconButton(visualDensity: VisualDensity.compact, tooltip: 'ملاحظة', onPressed: () => _note(l), icon: Icon(Icons.edit_note, color: l.note.isEmpty ? kMuted : kOrange)),
                                IconButton(visualDensity: VisualDensity.compact, tooltip: 'شيليها', onPressed: () => _change(() => _lines.remove(l)), icon: const Icon(Icons.close, size: 20, color: kMuted)),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
          ),
          const SizedBox(height: 20),
          FormSection(
            number: 3,
            title: 'الميزانية والتفاصيل',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(controller: _budget, keyboardType: TextInputType.number, onChanged: (_) => _keep(), decoration: const InputDecoration(labelText: 'ميزانيتك للحاجات دي كلها (ج.م)', helperText: 'هنحاول نجيبلك كل حاجة على قدها أو قريب منها.')),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: [
                    for (final b in const [10000, 20000, 30000, 50000, 80000]) ActionChip(label: Text('${b ~/ 1000} ألف'), onPressed: () => _change(() => _budget.text = '$b')),
                  ],
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: months.contains(_month) ? _month : '',
                  decoration: const InputDecoration(labelText: 'الفرح إمتى؟'),
                  items: [const DropdownMenuItem(value: '', child: Text('لسه متحددش')), for (final m in months) DropdownMenuItem(value: m, child: Text(brideMonth(m)))],
                  onChanged: (v) => _change(() => _month = v ?? ''),
                ),
                const SizedBox(height: 12),
                TextField(controller: _sizes, onChanged: (_) => _keep(), maxLength: 300, decoration: const InputDecoration(labelText: 'مقاساتك (اختياري)', hintText: 'لبس L، جزمة 38', counterText: '')),
                const SizedBox(height: 12),
                TextField(controller: _notes, onChanged: (_) => _keep(), minLines: 2, maxLines: 4, maxLength: 1500, decoration: const InputDecoration(labelText: 'ذوقك وألوانك (اختياري)', hintText: 'بحب الأوف وايت، ومش بحب الستان', counterText: '')),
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
                                ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(_photos[i], fit: BoxFit.cover, cacheWidth: 280)),
                                PositionedDirectional(
                                  top: 0,
                                  end: 0,
                                  child: IconButton(
                                    tooltip: 'شيل الصورة',
                                    onPressed: () => setState(() => _photos.removeAt(i)),
                                    icon: const CircleAvatar(radius: 12, backgroundColor: Colors.black54, child: Icon(Icons.close, size: 15, color: Colors.white)),
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FormSection(
            number: 4,
            title: 'نوصلك إزاي؟',
            child: Column(
              children: [
                TextField(controller: _name, decoration: const InputDecoration(labelText: 'اسمك')),
                const SizedBox(height: 10),
                TextField(controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'رقم الموبايل', hintText: '01XXXXXXXXX')),
              ],
            ),
          ),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w600))),
          const SizedBox(height: 18),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
            onPressed: _busy ? null : _submit,
            child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('ابعتي الطلب', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          ),
          const SizedBox(height: 8),
          const Text('مفيش دفع دلوقتي ولا التزام. بتشوفي وتختاري الأول.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, fontSize: 12.5)),
        ],
      ),
    );
  }
}
