import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

/// Smart offers (the promotions engine): percentage, fixed amount, buy X get Y, group price and quantity tiers.
/// Bundles, gifts and custom rules are still edited on the web dashboard.
const _kTypes = <String, String>{
  'percentage': 'خصم نسبة ٪',
  'fixed_amount': 'خصم مبلغ ثابت',
  'buy_x_get_y': 'اشتري X واحصل على Y',
  'group_price': 'سعر مجموعة (٣ بـ ٥٠٠)',
  'buy_more_save_more': 'كل ما تشتري أكتر توفّر أكتر',
};

Future<dynamic> _call(BuildContext c, String method, String path, {Object? body, Map<String, String>? query}) =>
    c.read<Repository>().ownerPromo(method, path, body: body, query: query);

class OwnerPromotionsScreen extends StatefulWidget {
  const OwnerPromotionsScreen({super.key});

  @override
  State<OwnerPromotionsScreen> createState() => _OwnerPromotionsScreenState();
}

class _OwnerPromotionsScreenState extends State<OwnerPromotionsScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() async {
    final j = await _call(context, 'GET', '');
    final items = (j is Map ? j['items'] : null);
    if (items is! List) return [];
    return items.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _say(Object e) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));

  String _name(Map<String, dynamic> o) {
    final n = o['name'];
    return n is Map ? (n['ar'] ?? '').toString() : '${n ?? ''}';
  }

  String _desc(Map<String, dynamic> o) {
    final t = o['text'];
    if (t is Map) return (t['ar'] ?? t['summary'] ?? '').toString();
    return t == null ? '' : '$t';
  }

  Future<void> _edit([int? id]) async {
    Map<String, dynamic>? full;
    if (id != null) {
      try {
        final j = await _call(context, 'GET', '/$id');
        full = j is Map && j['offer'] is Map ? Map<String, dynamic>.from(j['offer'] as Map) : null;
      } catch (e) {
        if (mounted) _say(e);
        return;
      }
      if (!mounted) return;
    }
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _PromoEditor(offer: full),
    );
    if (saved == true) _refresh();
  }

  Future<void> _setStatus(Map<String, dynamic> o, bool on) async {
    try {
      await _call(context, 'PATCH', '/${o['id']}/status', body: {'status': on ? 'active' : 'paused'});
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  Future<void> _delete(Map<String, dynamic> o) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('مسح العرض؟'),
        content: Text('هيتمسح «${_name(o)}» نهائي.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('امسح')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await _call(context, 'DELETE', '/${o['id']}');
      _refresh();
    } catch (e) {
      if (mounted) _say(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'العروض الذكية'),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: kOrange,
        foregroundColor: Colors.white,
        onPressed: () => _edit(),
        icon: const Icon(LucideIcons.plus),
        label: const Text('عرض جديد'),
      ),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final items = snap.requireData;
          if (items.isEmpty) {
            return const EmptyState(icon: Icons.auto_awesome_outlined, title: 'مفيش عروض', body: 'اعمل عرض زي «اشتري ٢ والتالت ببلاش» واضغط «عرض جديد».');
          }
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final o = items[i];
                final active = o['status'] == 'active';
                final live = o['live'] == true;
                final desc = _desc(o);
                final count = o['productCount'];
                return Container(
                  padding: const EdgeInsets.fromLTRB(14, 12, 6, 12),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
                  child: Row(
                    children: [
                      Expanded(
                        child: InkWell(
                          onTap: () => _edit((o['id'] as num).toInt()),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(_name(o), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: kNavy)),
                              if (desc.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(desc, style: const TextStyle(color: kMuted, fontSize: 12.5))),
                              const SizedBox(height: 4),
                              Text(
                                '${live ? 'شغال دلوقتي' : (active ? 'متفعّل' : 'موقوف')}${count is num ? ' · $count منتج' : ''}',
                                style: TextStyle(color: live ? kOk : kMuted, fontSize: 12, fontWeight: FontWeight.w700),
                              ),
                            ],
                          ),
                        ),
                      ),
                      Switch(value: active, activeThumbColor: kOrange, onChanged: (v) => _setStatus(o, v)),
                      IconButton(icon: const Icon(LucideIcons.trash2, size: 19, color: kSale), tooltip: 'مسح', onPressed: () => _delete(o)),
                    ],
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}

class _PromoEditor extends StatefulWidget {
  const _PromoEditor({this.offer});

  final Map<String, dynamic>? offer;

  @override
  State<_PromoEditor> createState() => _PromoEditorState();
}

class _PromoEditorState extends State<_PromoEditor> {
  final _name = TextEditingController();
  final _a = TextEditingController(); // percent / amount / buy / qty
  final _b = TextEditingController(); // get / group price
  final _c = TextEditingController(); // reward percent
  final List<List<TextEditingController>> _tiers = [];
  String _type = 'percentage';
  bool _allProducts = true;
  bool _active = true;
  bool _saving = false;
  bool _editable = true;
  String? _error;
  List<int> _products = [];
  List<int> _categories = [];
  final Map<int, String> _names = {};
  final Map<int, String> _catNames = {};

  @override
  void initState() {
    super.initState();
    _tiers.addAll([
      [TextEditingController(text: '2'), TextEditingController(text: '10')],
      [TextEditingController(text: '3'), TextEditingController(text: '15')],
    ]);
    _c.text = '100';
    final o = widget.offer;
    if (o != null) _fill(o);
  }

  @override
  void dispose() {
    _name.dispose();
    _a.dispose();
    _b.dispose();
    _c.dispose();
    for (final t in _tiers) {
      for (final c in t) {
        c.dispose();
      }
    }
    super.dispose();
  }

  static int? _i(Object? v) => v is num ? v.toInt() : int.tryParse('${v ?? ''}');

  void _fill(Map<String, dynamic> o) {
    final n = o['name'];
    _name.text = n is Map ? (n['ar'] ?? '').toString() : '${n ?? ''}';
    _active = o['status'] == 'active';
    final type = '${o['type']}';
    final def = o['def'] is Map ? Map<String, dynamic>.from(o['def'] as Map) : <String, dynamic>{};
    final eff = def['effect'] is Map ? Map<String, dynamic>.from(def['effect'] as Map) : <String, dynamic>{};
    _editable = _kTypes.containsKey(type) && eff['kind'] != 'multi' && def['when'] == null && def['reward'] == null;
    if (_kTypes.containsKey(type)) _type = type;
    final q = def['qualify'] is Map ? Map<String, dynamic>.from(def['qualify'] as Map) : <String, dynamic>{};
    _allProducts = q['all'] == true;
    _products = (q['products'] is List ? q['products'] as List : []).map(_i).whereType<int>().toList();
    _categories = (q['categories'] is List ? q['categories'] as List : []).map(_i).whereType<int>().toList();
    switch (eff['kind']) {
      case 'percent_off':
        _a.text = '${eff['percent'] ?? ''}';
        break;
      case 'fixed_off':
        _a.text = '${eff['amount'] ?? ''}';
        break;
      case 'buy_x_get_y':
        _a.text = '${eff['buy'] ?? ''}';
        _b.text = '${eff['get'] ?? ''}';
        _c.text = '${eff['reward_value'] ?? 100}';
        break;
      case 'group_price':
        _a.text = '${eff['qty'] ?? ''}';
        _b.text = '${eff['price'] ?? ''}';
        break;
      case 'tiers':
        final list = eff['tiers'] is List ? eff['tiers'] as List : [];
        if (list.isNotEmpty) {
          for (final t in _tiers) {
            for (final c in t) {
              c.dispose();
            }
          }
          _tiers
            ..clear()
            ..addAll(list.whereType<Map>().map((t) => [TextEditingController(text: '${t['qty'] ?? ''}'), TextEditingController(text: '${t['value'] ?? ''}')]));
        }
        break;
    }
    _loadNames();
  }

  Future<void> _loadNames() async {
    try {
      if (_products.isNotEmpty) {
        final j = await _call(context, 'GET', '/products/search', query: {'ids': _products.join(','), 'limit': '100'});
        if (j is Map && j['items'] is List) {
          for (final p in (j['items'] as List).whereType<Map>()) {
            final id = _i(p['id']);
            final nm = p['name'];
            if (id != null) _names[id] = nm is Map ? (nm['ar'] ?? '').toString() : '$nm';
          }
        }
      }
      if (_categories.isNotEmpty) await _loadCats();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<List<Map<String, dynamic>>> _loadCats() async {
    final j = await _call(context, 'GET', '/categories');
    final out = <Map<String, dynamic>>[];
    if (j is Map && j['items'] is List) {
      for (final c in (j['items'] as List).whereType<Map>()) {
        final id = _i(c['id']);
        final nm = c['name'];
        if (id == null) continue;
        final label = nm is Map ? (nm['ar'] ?? '').toString() : '$nm';
        _catNames[id] = label;
        out.add({'id': id, 'name': label});
      }
    }
    return out;
  }

  int? _num(TextEditingController c) => int.tryParse(c.text.trim().replaceAll(RegExp(r'[^0-9]'), ''));

  Map<String, dynamic>? _effect() {
    switch (_type) {
      case 'percentage':
        final p = _num(_a);
        if (p == null || p < 1 || p > 100) return null;
        return {'kind': 'percent_off', 'percent': p, 'apply_to': 'all'};
      case 'fixed_amount':
        final v = _num(_a);
        if (v == null || v < 1) return null;
        return {'kind': 'fixed_off', 'amount': v, 'per': 'cart'};
      case 'buy_x_get_y':
        final b = _num(_a), g = _num(_b), r = _num(_c);
        if (b == null || g == null || b < 1 || g < 1 || r == null || r < 1 || r > 100) return null;
        return {'kind': 'buy_x_get_y', 'buy': b, 'get': g, 'reward_pick': 'cheapest', 'reward_mode': 'percent', 'reward_value': r};
      case 'group_price':
        final qn = _num(_a), pr = _num(_b);
        if (qn == null || pr == null || qn < 2 || pr < 1) return null;
        return {'kind': 'group_price', 'qty': qn, 'price': pr, 'pick': 'most_expensive'};
      default:
        final tiers = <Map<String, int>>[];
        for (final t in _tiers) {
          final qn = _num(t[0]), v = _num(t[1]);
          if (qn == null || v == null || qn < 1 || v < 1 || v > 100) return null;
          tiers.add({'qty': qn, 'value': v});
        }
        if (tiers.isEmpty) return null;
        return {'kind': 'tiers', 'mode': 'percent', 'tiers': tiers};
    }
  }

  Future<void> _save() async {
    final name = _name.text.trim();
    if (name.length < 2) return setState(() => _error = 'اكتب اسم للعرض.');
    final eff = _effect();
    if (eff == null) return setState(() => _error = 'راجع الأرقام: لازم تكون كاملة وصحيحة (النسبة من ١ لـ ١٠٠).');
    if (!_allProducts && _products.isEmpty && _categories.isEmpty) return setState(() => _error = 'اختار منتجات أو أقسام، أو خلّي العرض على كل المنتجات.');
    setState(() {
      _saving = true;
      _error = null;
    });
    final body = {
      'name_ar': name,
      'type': _type,
      'status': _active ? 'active' : 'draft',
      'def': {
        'v': 1,
        'qualify': {'all': _allProducts, 'products': _allProducts ? <int>[] : _products, 'categories': _allProducts ? <int>[] : _categories},
        'effect': eff,
      },
    };
    try {
      final id = widget.offer?['id'];
      if (id == null) {
        await _call(context, 'POST', '', body: body);
      } else {
        await _call(context, 'PUT', '/$id', body: body);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = errorText(e);
        });
      }
    }
  }

  Future<void> _pickProducts() async {
    final res = await showModalBottomSheet<Map<int, String>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _ProductPicker(selected: {for (final id in _products) id: _names[id] ?? '#$id'}),
    );
    if (res == null) return;
    setState(() {
      _products = res.keys.toList();
      _names.addAll(res);
    });
  }

  Future<void> _pickCategories() async {
    List<Map<String, dynamic>> cats;
    try {
      cats = await _loadCats();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
      return;
    }
    if (!mounted) return;
    final chosen = {..._categories};
    final res = await showModalBottomSheet<Set<int>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => StatefulBuilder(
        builder: (ctx, set) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('اختار الأقسام', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kNavy)),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final c in cats)
                      CheckboxListTile(
                        value: chosen.contains(c['id']),
                        title: Text('${c['name']}'),
                        onChanged: (v) => set(() => v == true ? chosen.add(c['id'] as int) : chosen.remove(c['id'])),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: FilledButton(onPressed: () => Navigator.pop(ctx, chosen), child: const Text('تمام')),
              ),
            ],
          ),
        ),
      ),
    );
    if (res != null) setState(() => _categories = res.toList());
  }

  Widget _num_(TextEditingController c, String label, {String? suffix}) => TextField(
        controller: c,
        keyboardType: TextInputType.number,
        decoration: InputDecoration(labelText: label, suffixText: suffix),
      );

  Widget _params() {
    switch (_type) {
      case 'percentage':
        return _num_(_a, 'نسبة الخصم', suffix: '٪');
      case 'fixed_amount':
        return _num_(_a, 'مبلغ الخصم', suffix: 'ج.م');
      case 'buy_x_get_y':
        return Column(children: [
          Row(children: [
            Expanded(child: _num_(_a, 'اشتري (عدد)')),
            const SizedBox(width: 10),
            Expanded(child: _num_(_b, 'واحصل على (عدد)')),
          ]),
          const SizedBox(height: 10),
          _num_(_c, 'خصم القطع المكافأة (١٠٠ = ببلاش)', suffix: '٪'),
        ]);
      case 'group_price':
        return Row(children: [
          Expanded(child: _num_(_a, 'عدد القطع')),
          const SizedBox(width: 10),
          Expanded(child: _num_(_b, 'السعر الإجمالي', suffix: 'ج.م')),
        ]);
      default:
        return Column(children: [
          for (var i = 0; i < _tiers.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(children: [
                Expanded(child: _num_(_tiers[i][0], 'لما يشتري (عدد)')),
                const SizedBox(width: 10),
                Expanded(child: _num_(_tiers[i][1], 'خصم', suffix: '٪')),
                IconButton(
                  icon: const Icon(LucideIcons.x, size: 18),
                  onPressed: _tiers.length > 1
                      ? () => setState(() {
                            final t = _tiers.removeAt(i);
                            for (final c in t) {
                              c.dispose();
                            }
                          })
                      : null,
                ),
              ]),
            ),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              onPressed: _tiers.length >= 12 ? null : () => setState(() => _tiers.add([TextEditingController(), TextEditingController()])),
              icon: const Icon(LucideIcons.plus, size: 16),
              label: const Text('شريحة جديدة'),
            ),
          ),
        ]);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom;
    if (!_editable) {
      return const Padding(
        padding: EdgeInsets.fromLTRB(20, 10, 20, 40),
        child: Text('العرض ده معقّد (باقة / هدية / شروط مخصصة). عدّله من لوحة التحكم على الويب عشان منبوّظش إعداداته.', style: TextStyle(height: 1.6)),
      );
    }
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(18, 4, 18, 18 + bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.offer == null ? 'عرض جديد' : 'تعديل العرض', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: kNavy)),
            const SizedBox(height: 14),
            TextField(controller: _name, decoration: const InputDecoration(labelText: 'اسم العرض (بيظهر للعميل)')),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _type,
              decoration: const InputDecoration(labelText: 'نوع العرض'),
              items: [for (final e in _kTypes.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
              onChanged: widget.offer == null ? (v) => setState(() => _type = v ?? _type) : null,
            ),
            const SizedBox(height: 12),
            _params(),
            const SizedBox(height: 14),
            const Text('بيطبّق على', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _allProducts,
              activeThumbColor: kOrange,
              title: const Text('كل منتجات المحل'),
              onChanged: (v) => setState(() => _allProducts = v),
            ),
            if (!_allProducts) ...[
              Wrap(spacing: 8, runSpacing: 6, children: [
                for (final id in _products)
                  InputChip(label: Text(_names[id] ?? '#$id'), onDeleted: () => setState(() => _products.remove(id))),
                for (final id in _categories)
                  InputChip(avatar: const Icon(Icons.folder_outlined, size: 16), label: Text(_catNames[id] ?? 'قسم #$id'), onDeleted: () => setState(() => _categories.remove(id))),
              ]),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: OutlinedButton.icon(onPressed: _pickProducts, icon: const Icon(LucideIcons.package, size: 16), label: const Text('منتجات'))),
                const SizedBox(width: 10),
                Expanded(child: OutlinedButton.icon(onPressed: _pickCategories, icon: const Icon(LucideIcons.folder, size: 16), label: const Text('أقسام'))),
              ]),
            ],
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: _active,
              activeThumbColor: kOrange,
              title: const Text('شغّل العرض دلوقتي'),
              onChanged: (v) => setState(() => _active = v),
            ),
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale, fontWeight: FontWeight.w700))),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('حفظ العرض'),
            ),
          ],
        ),
      ),
    );
  }
}

class _ProductPicker extends StatefulWidget {
  const _ProductPicker({required this.selected});

  final Map<int, String> selected;

  @override
  State<_ProductPicker> createState() => _ProductPickerState();
}

class _ProductPickerState extends State<_ProductPicker> {
  late final Map<int, String> _sel = {...widget.selected};
  final _q = TextEditingController();
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  String? _error;
  int _gen = 0;

  @override
  void initState() {
    super.initState();
    _search();
  }

  @override
  void dispose() {
    _q.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final gen = ++_gen;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final j = await _call(context, 'GET', '/products/search', query: {'q': _q.text.trim(), 'limit': '40'});
      if (!mounted || gen != _gen) return;
      final list = j is Map && j['items'] is List ? (j['items'] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
      setState(() {
        _items = list;
        _loading = false;
      });
    } catch (e) {
      if (mounted && gen == _gen) {
        setState(() {
          _loading = false;
          _error = errorText(e);
        });
      }
    }
  }

  String _nm(Map<String, dynamic> p) {
    final n = p['name'];
    return n is Map ? (n['ar'] ?? '').toString() : '${n ?? ''}';
  }

  @override
  Widget build(BuildContext context) {
    final h = MediaQuery.of(context).size.height * 0.8;
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
        child: SizedBox(
          height: h,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: TextField(
                  controller: _q,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) => _search(),
                  decoration: InputDecoration(
                    hintText: 'دوّر بالاسم أو الكود',
                    prefixIcon: const Icon(LucideIcons.search, size: 18),
                    suffixIcon: IconButton(icon: const Icon(LucideIcons.arrowLeft, size: 18), onPressed: _search),
                  ),
                ),
              ),
              Expanded(
                child: _loading
                    ? const LoadingView()
                    : _error != null
                        ? ErrorView(message: _error!, onRetry: _search)
                        : ListView(
                            children: [
                              for (final p in _items)
                                CheckboxListTile(
                                  value: _sel.containsKey((p['id'] as num).toInt()),
                                  title: Text(_nm(p)),
                                  subtitle: Text('${p['price'] ?? ''} ج.م'),
                                  onChanged: (v) => setState(() {
                                    final id = (p['id'] as num).toInt();
                                    if (v == true) {
                                      _sel[id] = _nm(p);
                                    } else {
                                      _sel.remove(id);
                                    }
                                  }),
                                ),
                            ],
                          ),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: SizedBox(width: double.infinity, child: FilledButton(onPressed: () => Navigator.pop(context, _sel), child: Text('تمام (${_sel.length})'))),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
