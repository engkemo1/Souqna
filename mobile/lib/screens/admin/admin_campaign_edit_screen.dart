import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';

num _n(Object? v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
List<int> _ints(Object? v) => v is List ? v.map((e) => _n(e).toInt()).toList() : <int>[];
String _two(int v) => v.toString().padLeft(2, '0');
String _stamp(DateTime d) => '${d.year}-${_two(d.month)}-${_two(d.day)}  ${_two(d.hour)}:${_two(d.minute)}';

/// Full editor for a sale campaign: dates, percent per department, which shops take part, budget, coupons.
/// [campaign] null = a new one. Everything a draft needs can be set here; the shape (colours, banners) stays as the website set it.
class AdminCampaignEditScreen extends StatefulWidget {
  const AdminCampaignEditScreen({super.key, this.campaign});

  final Map<String, dynamic>? campaign;

  @override
  State<AdminCampaignEditScreen> createState() => _AdminCampaignEditScreenState();
}

class _AdminCampaignEditScreenState extends State<AdminCampaignEditScreen> {
  late final Future<Map<String, dynamic>> _options = context.read<AdminRepository>().campaignOptions();

  final _name = TextEditingController();
  final _headline = TextEditingController();
  final _sub = TextEditingController();
  final _percent = TextEditingController(text: '20');
  final _minSub = TextEditingController(text: '0');
  final _budget = TextEditingController(text: '0');
  final _deptCtl = <String, TextEditingController>{};

  String _kind = 'discount';
  String _mode = 'best';
  bool _coupons = true;
  bool _respectExcl = true;
  late DateTime _start;
  late DateTime _end;
  Set<int> _include = {};
  Set<int> _exclude = {};
  String _status = 'draft';
  bool _busy = false;
  String? _error;

  bool get _editing => widget.campaign != null;
  int? get _id => widget.campaign == null ? null : _n(widget.campaign!['id']).toInt();

  @override
  void initState() {
    super.initState();
    final c = widget.campaign;
    final now = DateTime.now();
    _start = now;
    _end = now.add(const Duration(days: 3));
    if (c != null) {
      _kind = '${c['kind'] ?? 'discount'}';
      _name.text = '${c['name'] ?? ''}';
      _headline.text = '${c['headline'] ?? ''}';
      _sub.text = '${c['sub'] ?? ''}';
      _percent.text = '${_n(c['percent']).toInt()}';
      _minSub.text = '${_n(c['minSubtotal']).toInt()}';
      _budget.text = '${_n(c['budget']).toInt()}';
      _mode = const ['best', 'skip', 'override', 'stack'].contains(c['mode']) ? '${c['mode']}' : 'best';
      _coupons = c['allowCoupons'] != false;
      _respectExcl = c['respectExcl'] != false;
      _status = '${c['status'] ?? 'draft'}';
      final s = _n(c['startsAt']).toInt();
      final e = _n(c['endsAt']).toInt();
      if (s > 0) _start = DateTime.fromMillisecondsSinceEpoch(s);
      if (e > 0) _end = DateTime.fromMillisecondsSinceEpoch(e);
      _include = _ints(c['storeIds']).toSet();
      _exclude = _ints(c['excludeStoreIds']).toSet();
      final dp = c['deptPercent'];
      if (dp is Map) {
        dp.forEach((k, v) => _deptCtl['$k'] = TextEditingController(text: _n(v) > 0 ? '${_n(v).toInt()}' : ''));
      }
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _headline, _sub, _percent, _minSub, _budget, ..._deptCtl.values]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<DateTime?> _pick(DateTime initial) async {
    final d = await showDatePicker(context: context, initialDate: initial, firstDate: DateTime.now().subtract(const Duration(days: 365)), lastDate: DateTime.now().add(const Duration(days: 730)));
    if (d == null || !mounted) return null;
    final t = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(initial));
    if (t == null) return null;
    return DateTime(d.year, d.month, d.day, t.hour, t.minute);
  }

  Map<String, dynamic>? _body(String status) {
    final name = _name.text.trim();
    if (name.length < 2) {
      setState(() => _error = 'اكتب اسم للحملة.');
      return null;
    }
    if (!_end.isAfter(_start)) {
      setState(() => _error = 'وقت النهاية لازم يكون بعد البداية.');
      return null;
    }
    final dept = <String, num>{};
    _deptCtl.forEach((k, c) {
      final v = int.tryParse(c.text.trim()) ?? 0;
      if (v > 0) dept[k] = v.clamp(1, 90);
    });
    final percent = (int.tryParse(_percent.text.trim()) ?? 0).clamp(0, 90);
    if (_kind == 'discount' && percent < 1 && dept.isEmpty) {
      setState(() => _error = 'اكتب نسبة الخصم (عامة أو لقسم).');
      return null;
    }
    setState(() => _error = null);
    return {
      'kind': _kind,
      'name': name,
      'status': status,
      'startsAt': _start.millisecondsSinceEpoch,
      'endsAt': _end.millisecondsSinceEpoch,
      if (_kind == 'discount') 'percent': percent,
      if (_kind == 'discount') 'deptPercent': dept,
      'minSubtotal': int.tryParse(_minSub.text.trim()) ?? 0,
      'mode': _mode,
      'allowCoupons': _coupons,
      'respectExcl': _respectExcl,
      'budget': int.tryParse(_budget.text.trim()) ?? 0,
      'storeIds': _include.toList(),
      'excludeStoreIds': _exclude.toList(),
      'headline': _headline.text.trim(),
      'sub': _sub.text.trim(),
    };
  }

  Future<void> _save(String status) async {
    final body = _body(status);
    if (body == null) return;
    setState(() => _busy = true);
    try {
      await context.read<AdminRepository>().saveCampaign(body, id: _id);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _estimate() async {
    final body = _body(_status == 'active' ? 'active' : 'draft');
    if (body == null) return;
    setState(() => _busy = true);
    try {
      final r = await context.read<AdminRepository>().estimateCampaign(body);
      if (!mounted) return;
      final t = r['totals'] is Map ? Map<String, dynamic>.from(r['totals'] as Map) : <String, dynamic>{};
      final up = r['uplift'] is List ? (r['uplift'] as List).whereType<Map>().toList() : <Map>[];
      final budget = _n(r['budget']);
      await showDialog<void>(
        context: context,
        builder: (d) => AlertDialog(
          title: const Text('تقدير تكلفة الحملة'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${_n(t['stores']).toInt()} محل · ${_n(t['products']).toInt()} منتج · ${_n(t['affected']).toInt()} داخل في الحملة'),
              const SizedBox(height: 6),
              Text('متوسط تكلفة الأوردر: ${formatEgp(_n(t['avgPerOrder']))}', style: const TextStyle(fontWeight: FontWeight.w700)),
              if (t['maxExposure'] != null) Text('أقصى تعرّض (لو كل المخزون اتباع): ${formatEgp(_n(t['maxExposure']))}'),
              if (budget > 0) Text('الميزانية: ${formatEgp(budget)}'),
              const SizedBox(height: 10),
              const Text('لو الطلبات زادت عن المعتاد:', style: TextStyle(color: kMuted, fontSize: 12.5)),
              for (final u in up) Text('×${_n(u['x'])}  ≈ ${_n(u['orders']).toInt()} أوردر  ←  ${formatEgp(_n(u['cost']))}'),
              const SizedBox(height: 8),
              Text('${r['note'] ?? ''}', style: const TextStyle(color: kMuted, fontSize: 11.5)),
            ]),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(d), child: const Text('تمام'))],
        ),
      );
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _report() async {
    final id = _id;
    if (id == null) return;
    try {
      final r = await context.read<AdminRepository>().campaignReport(id);
      if (!mounted) return;
      final spent = r['spent'] is Map ? Map<String, dynamic>.from(r['spent'] as Map) : <String, dynamic>{};
      final stores = r['stores'] is List ? (r['stores'] as List).whereType<Map>().toList() : <Map>[];
      await showDialog<void>(
        context: context,
        builder: (d) => AlertDialog(
          title: const Text('تقرير الحملة'),
          content: SizedBox(
            width: double.maxFinite,
            child: ListView(shrinkWrap: true, children: [
              Text('إجمالي اللي اتصرف: ${formatEgp(_n(spent['total']))}', style: const TextStyle(fontWeight: FontWeight.w800)),
              if (r['budgetLeft'] != null) Text('المتبقي من الميزانية: ${formatEgp(_n(r['budgetLeft']))}'),
              Text('أوردرات اتلغت: ${_n(r['cancelled']).toInt()}', style: const TextStyle(color: kMuted)),
              const Divider(height: 18),
              if (stores.isEmpty) const Text('لسه مفيش أوردرات على الحملة.', style: TextStyle(color: kMuted)),
              for (final s in stores)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(children: [
                    Expanded(child: Text('${s['name']}', maxLines: 1, overflow: TextOverflow.ellipsis)),
                    Text('${_n(s['orders']).toInt()} أوردر · ${formatEgp(_n(s['discount']) + _n(s['shipping']))}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  ]),
                ),
            ]),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(d), child: const Text('تمام'))],
        ),
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<Set<int>?> _pickStores(String title, List<Map<String, dynamic>> stores, Set<int> selected) {
    final chosen = {...selected};
    var q = '';
    return showModalBottomSheet<Set<int>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setS) {
          final shown = stores.where((s) => q.isEmpty || '${s['name']}'.contains(q)).toList();
          return SizedBox(
            height: MediaQuery.sizeOf(sheet).height * 0.8,
            child: Column(children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Row(children: [
                  Expanded(child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900, color: kNavy))),
                  TextButton(onPressed: () => setS(chosen.clear), child: const Text('مسح الكل')),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: TextField(onChanged: (v) => setS(() => q = v.trim()), decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر على محل')),
              ),
              Expanded(
                child: ListView(children: [
                  for (final s in shown)
                    CheckboxListTile(
                      dense: true,
                      value: chosen.contains(_n(s['id']).toInt()),
                      title: Text('${s['name']}'),
                      onChanged: (v) => setS(() => v == true ? chosen.add(_n(s['id']).toInt()) : chosen.remove(_n(s['id']).toInt())),
                    ),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: () => Navigator.pop(sheet, chosen), child: Text('تمام (${chosen.length})')),
              ),
            ]),
          );
        },
      ),
    );
  }

  Widget _section(String title, List<Widget> children) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 15)),
          const SizedBox(height: 10),
          ...children,
        ]),
      );

  Widget _num(TextEditingController c, String label) => TextField(controller: c, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: label));

  Widget _when(String label, DateTime value, ValueChanged<DateTime> onPick) => OutlinedButton(
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), alignment: AlignmentDirectional.centerStart),
        onPressed: () async {
          final d = await _pick(value);
          if (d != null) onPick(d);
        },
        child: Text('$label  ${_stamp(value)}'),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: _editing ? 'تعديل الحملة' : 'حملة جديدة', actions: [
        if (_editing && _status != 'draft') IconButton(tooltip: 'التقرير', onPressed: _report, icon: const Icon(Icons.bar_chart_rounded)),
      ]),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _options,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          final opt = snap.data ?? <String, dynamic>{};
          final stores = opt['stores'] is List ? (opt['stores'] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
          final depts = opt['departments'] is List ? (opt['departments'] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
          final nameOf = {for (final s in stores) _n(s['id']).toInt(): '${s['name']}'};
          return ListView(
            padding: const EdgeInsets.fromLTRB(14, 14, 14, 40),
            children: [
              _section('الأساسيات', [
                Wrap(spacing: 8, children: [
                  ChoiceChip(label: const Text('خصم'), selected: _kind == 'discount', onSelected: _editing ? null : (_) => setState(() => _kind = 'discount')),
                  ChoiceChip(label: const Text('شحن مجاني'), selected: _kind == 'shipping', onSelected: _editing ? null : (_) => setState(() => _kind = 'shipping')),
                ]),
                const SizedBox(height: 10),
                TextField(controller: _name, decoration: const InputDecoration(labelText: 'اسم الحملة')),
                const SizedBox(height: 10),
                TextField(controller: _headline, decoration: const InputDecoration(labelText: 'العنوان اللي بيظهر للعميل')),
                const SizedBox(height: 10),
                TextField(controller: _sub, decoration: const InputDecoration(labelText: 'سطر توضيحي (اختياري)')),
              ]),
              _section('الميعاد', [
                _when('البداية', _start, (d) => setState(() => _start = d)),
                const SizedBox(height: 8),
                _when('النهاية', _end, (d) => setState(() => _end = d)),
              ]),
              if (_kind == 'discount')
                _section('نسبة الخصم', [
                  _num(_percent, 'نسبة عامة ٪ (من 1 لـ 90)'),
                  if (depts.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    ExpansionTile(
                      tilePadding: EdgeInsets.zero,
                      title: const Text('نسبة مختلفة لكل قسم (اختياري)', style: TextStyle(fontWeight: FontWeight.w700)),
                      children: [
                        for (final d in depts)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(children: [
                              Expanded(child: Text('${d['name']}')),
                              SizedBox(
                                width: 90,
                                child: TextField(
                                  controller: _deptCtl.putIfAbsent('${d['slug']}', () => TextEditingController()),
                                  keyboardType: TextInputType.number,
                                  decoration: const InputDecoration(suffixText: '٪', isDense: true),
                                ),
                              ),
                            ]),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    initialValue: _mode,
                    decoration: const InputDecoration(labelText: 'لو المنتج عليه خصم أصلاً'),
                    items: const [
                      DropdownMenuItem(value: 'best', child: Text('الأكبر منهم')),
                      DropdownMenuItem(value: 'skip', child: Text('سيبه زي ما هو')),
                      DropdownMenuItem(value: 'override', child: Text('خصم الحملة بدله')),
                      DropdownMenuItem(value: 'stack', child: Text('يتجمعوا مع بعض')),
                    ],
                    onChanged: (v) => setState(() => _mode = v ?? 'best'),
                  ),
                ])
              else
                _section('الشحن المجاني', [_num(_minSub, 'الحد الأدنى للسلة (ج.م) — 0 = بدون حد')]),
              _section('مين يشارك', [
                OutlinedButton.icon(
                  onPressed: () async {
                    final r = await _pickStores('المحلات المشاركة', stores, _include);
                    if (r != null) setState(() => _include = r);
                  },
                  icon: const Icon(Icons.storefront_outlined),
                  label: Text(_include.isEmpty ? 'كل المحلات' : '${_include.length} محل مختار'),
                ),
                if (_include.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(_include.map((i) => nameOf[i] ?? '#$i').join('، '), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
                  ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () async {
                    final r = await _pickStores('محلات مستثناة', stores, _exclude);
                    if (r != null) setState(() => _exclude = r);
                  },
                  icon: const Icon(Icons.block_outlined),
                  label: Text(_exclude.isEmpty ? 'مفيش محلات مستثناة' : '${_exclude.length} محل مستثنى'),
                ),
                if (_exclude.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(_exclude.map((i) => nameOf[i] ?? '#$i').join('، '), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kMuted, fontSize: 12)),
                  ),
              ]),
              _section('الحدود', [
                _num(_budget, 'ميزانية الحملة (ج.م) — 0 = بدون حد'),
                SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('الكوبونات تشتغل مع الحملة'), value: _coupons, onChanged: (v) => setState(() => _coupons = v)),
                SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('استبعد المنتجات اللي المحل مستثنيها من العروض'), value: _respectExcl, onChanged: (v) => setState(() => _respectExcl = v)),
              ]),
              if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                onPressed: _busy ? null : _estimate,
                icon: const Icon(Icons.calculate_outlined),
                label: const Text('احسب التكلفة المتوقعة'),
              ),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                    onPressed: _busy ? null : () => _save(_status == 'active' ? 'active' : 'draft'),
                    child: Text(_status == 'active' ? 'احفظ التعديل' : 'احفظ مسودة'),
                  ),
                ),
                if (_status != 'active') ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                      onPressed: _busy ? null : () => _save('active'),
                      child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('احفظ وشغّل'),
                    ),
                  ),
                ],
              ]),
            ],
          );
        },
      ),
    );
  }
}
