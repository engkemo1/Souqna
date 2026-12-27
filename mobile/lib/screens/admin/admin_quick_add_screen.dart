import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

int _n(Object? v) => v is num ? v.toInt() : 0;
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

/// «45 ث» or «2 د 5 ث»; a dash when nothing was timed yet.
String quickAddTime(Object? v) {
  if (v is! num) return '—';
  final s = v.toInt();
  if (s < 60) return '$s ث';
  return s % 60 == 0 ? '${s ~/ 60} د' : '${s ~/ 60} د ${s % 60} ث';
}

/// Opens «إضافة سريعة» for chosen shops, shows how long adding a product really takes, and what is wrong with the sections.
/// The same as the website's /admin/quick-add.
class AdminQuickAddScreen extends StatefulWidget {
  const AdminQuickAddScreen({super.key});

  @override
  State<AdminQuickAddScreen> createState() => _AdminQuickAddScreenState();
}

class _AdminQuickAddScreenState extends State<AdminQuickAddScreen> {
  Map<String, dynamic>? _data;
  Object? _error;
  String _mode = 'off';
  Set<int> _on = {};
  String _term = '';
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Set<int> get _savedStores => {for (final x in (_data?['stores'] is List ? _data!['stores'] as List : const [])) if (x is num) x.toInt()};

  bool get _dirty {
    if (_data == null) return false;
    final saved = _savedStores;
    return _mode != '${_data!['mode']}' || saved.length != _on.length || !saved.containsAll(_on);
  }

  void _show(Map<String, dynamic> d) {
    _data = d;
    _mode = '${d['mode'] ?? 'off'}';
    _on = _savedStores;
  }

  Future<void> _load() async {
    try {
      final d = await context.read<AdminRepository>().quickAdd();
      if (!mounted) return;
      setState(() {
        _error = null;
        if (_dirty) {
          _data = {...d, 'mode': _data!['mode'], 'stores': _data!['stores']}; // a refresh does not throw away picks that are not saved yet
        } else {
          _show(d);
        }
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    String message;
    try {
      final d = await context.read<AdminRepository>().saveQuickAdd(_mode, _on.toList());
      if (!mounted) return;
      setState(() => _show(d));
      message = 'اتحفظ';
    } catch (e) {
      message = errorText(e);
    }
    if (!mounted) return;
    setState(() => _saving = false);
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Widget _box({required Widget child}) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: child,
      );

  Widget _fact(String label, String value) => Expanded(
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(children: [
            FittedBox(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: kNavy))),
            const SizedBox(height: 2),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ]),
        ),
      );

  Widget _choice(String value, String label) => Expanded(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 3),
          child: ChoiceChip(
            showCheckmark: false,
            label: SizedBox(width: double.infinity, child: Text(label, textAlign: TextAlign.center)),
            labelStyle: TextStyle(fontFamily: kFont, fontSize: 13, fontWeight: FontWeight.w700, color: _mode == value ? Colors.white : kNavy),
            selected: _mode == value,
            onSelected: (_) => setState(() => _mode = value),
          ),
        ),
      );

  String _storeLine(Map<String, dynamic> s) {
    final products = '${_n(s['products'])} منتج';
    if (_n(s['added']) > 0) return '$products · ضاف بيها ${_n(s['added'])} · ${quickAddTime(s['seconds'])} للمنتج';
    return _n(s['opens']) > 0 ? '$products · فتحها ولسه ماضافش' : products;
  }

  Widget _shops() {
    final term = _term.trim().toLowerCase();
    final saved = _savedStores;
    final list = _l(_data!['items']).where((s) => term.isEmpty || '${s['name']} ${s['slug']}'.toLowerCase().contains(term)).toList()
      ..sort((a, b) {
        final picked = (saved.contains(_n(b['id'])) ? 1 : 0) - (saved.contains(_n(a['id'])) ? 1 : 0); // by what is saved: a row does not jump while it is being switched
        return picked != 0 ? picked : _n(b['added']) - _n(a['added']);
      });
    return Column(children: [
      TextField(decoration: const InputDecoration(prefixIcon: Icon(Icons.search_rounded), hintText: 'دوّر على محل'), onChanged: (v) => setState(() => _term = v)),
      const SizedBox(height: 10),
      Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
        clipBehavior: Clip.antiAlias,
        child: Column(children: [
          if (list.isEmpty) const Padding(padding: EdgeInsets.all(18), child: Text('مفيش محل بالاسم ده.', style: TextStyle(color: kMuted))),
          for (final s in list)
            SwitchListTile(
              value: _on.contains(_n(s['id'])),
              onChanged: (v) => setState(() => _on = v ? {..._on, _n(s['id'])} : ({..._on}..remove(_n(s['id'])))),
              title: Text('${s['name'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5)),
              subtitle: Text(_storeLine(s), style: const TextStyle(color: kMuted, fontSize: 12)),
            ),
        ]),
      ),
      const SizedBox(height: 14),
    ]);
  }

  Widget _sections(Map<String, dynamic> h) {
    String names(Object? list) => _l(list).map((s) => '${s['path'] ?? ''}'.isEmpty ? '${s['name']}' : '${s['name']} (${s['path']})').join('، ');
    final twins = h['twins'] is List ? h['twins'] as List : const [];
    final blocked = _l(h['blocked']);
    final empty = _l(h['empty']);
    Widget title(String t) => Padding(padding: const EdgeInsets.only(top: 12, bottom: 4), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)));
    const body = TextStyle(color: kMuted, fontSize: 13, height: 1.7);
    return _box(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('حالة الأقسام', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, color: kNavy)),
        const SizedBox(height: 4),
        Text('${_n(h['leaves'])} قسم المحل بيختار منهم: ${empty.length} فاضي، و${_n(h['thin'])} فيه أقل من ${_n(h['min'])} منتجات.', style: body),
        if (twins.isNotEmpty) ...[
          title('أقسام مكررة'),
          for (final g in twins) Text(_l(g).map((s) => '${s['name']} (${_n(s['n'])})').join('  =  '), style: body),
        ],
        if (blocked.isNotEmpty) ...[
          title('أقسام فيها منتجات واتضاف تحتها قسم فرعي'),
          Text(names(blocked), style: body),
        ],
        if (empty.isNotEmpty) ...[
          title('الأقسام الفاضية'),
          Text(names(empty), style: body),
        ],
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    final Widget body;
    if (d == null) {
      body = _error == null ? const LoadingView() : ErrorView(message: errorText(_error), onRetry: _load);
    } else {
      body = RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 24),
          children: [
            const Text('المحل اللي تفتحهاله، «إضافة منتج» عنده بتبقى الشاشة القصيرة بدل القديمة. اقفلها ترجع القديمة فورًا.', style: TextStyle(color: kMuted, fontSize: 13)),
            const SizedBox(height: 12),
            Row(children: [_choice('off', 'مقفولة'), _choice('some', 'محلات محددة'), _choice('all', 'كل المحلات')]),
            const SizedBox(height: 12),
            Row(children: [
              _fact('منتجات اتضافت بيها', '${_n(d['added'])}'),
              const SizedBox(width: 8),
              _fact('وقت المنتج الواحد', quickAddTime(d['seconds'])),
              const SizedBox(width: 8),
              _fact('مرات الفتح', '${_n(d['opens'])}'),
            ]),
            const SizedBox(height: 14),
            if (_mode == 'some') _shops(),
            if (d['sections'] is Map) _sections(Map<String, dynamic>.from(d['sections'] as Map)),
          ],
        ),
      );
    }
    final empty = _mode == 'some' && _on.isEmpty;
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'الإضافة السريعة'),
      body: body,
      bottomNavigationBar: d == null || !_dirty
          ? null
          : SafeArea(
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
                child: FilledButton(
                  onPressed: _saving || empty ? null : _save,
                  child: _saving
                      ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.6, color: Colors.white))
                      : Text(empty ? 'اختار محل واحد على الأقل' : _mode == 'some' ? 'احفظ (${_on.length} محل)' : 'احفظ'),
                ),
              ),
            ),
    );
  }
}
