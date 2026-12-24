import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'admin_product_edit_screen.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);

const _tabs = <String, String>{'issues': 'فيها مشاكل', 'needs_review': 'محتاجة مراجعة', 'unreviewed': 'لسه ما اتراجعتش', 'approved': 'معتمدة', 'flagged': 'موقوفة'};

const _sorts = <String, String>{'newest': 'الأحدث', 'issues_desc': 'الأكثر مشاكل', 'quality_asc': 'الأقل جودة', 'oldest': 'الأقدم', 'price_asc': 'الأرخص', 'price_desc': 'الأغلى'};

/// Moderation of the whole catalogue: products with a wrong department, weak photos, missing data. Approve, move or hide in one tap.
class AdminProductReviewScreen extends StatefulWidget {
  const AdminProductReviewScreen({super.key});

  @override
  State<AdminProductReviewScreen> createState() => _AdminProductReviewScreenState();
}

class _AdminProductReviewScreenState extends State<AdminProductReviewScreen> {
  final _items = <Map<String, dynamic>>[];
  Map<String, dynamic> _counts = {};
  String _tab = 'issues';
  String _term = '';
  int _page = 0;
  int _pages = 1;
  int _gen = 0;
  bool _loading = false;
  Object? _error;
  String _store = '';
  String _issue = '';
  String _sort = 'newest';
  List<Map<String, dynamic>> _stores = [];
  List<Map<String, dynamic>> _issueTypes = [];
  Map<String, dynamic> _issueCounts = {};
  final _sel = <int>{};
  bool _bulkBusy = false;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  Future<void> _load({bool reset = false}) async {
    if (!reset && _loading) return;
    final gen = ++_gen;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _items.clear();
        _page = 0;
        _pages = 1;
        _sel.clear();
      }
    });
    try {
      final r = await context.read<AdminRepository>().reviewProducts(tab: _tab, term: _term, page: reset ? 1 : _page + 1, store: _store, issue: _issue, sort: _sort);
      if (!mounted || gen != _gen) return;
      final list = r['items'];
      setState(() {
        if (list is List) _items.addAll(list.whereType<Map>().map((e) => Map<String, dynamic>.from(e)));
        _counts = r['counts'] is Map ? Map<String, dynamic>.from(r['counts'] as Map) : {};
        _issueCounts = r['issueCounts'] is Map ? Map<String, dynamic>.from(r['issueCounts'] as Map) : {};
        _issueTypes = (r['issueTypes'] is List ? r['issueTypes'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
        _stores = (r['stores'] is List ? r['stores'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).where((e) => _i(e['total_products']) > 0).toList();
        _page = _i(r['page']);
        _pages = _i(r['pages']);
        _loading = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  Future<void> _act(Map<String, dynamic> p, String action, {String? status, String done = 'تم'}) async {
    try {
      await context.read<AdminRepository>().bulkProducts([_i(p['id'])], action, status: status);
      if (!mounted) return;
      setState(() {
        _items.removeWhere((x) => x['id'] == p['id']);
        _sel.remove(_i(p['id']));
      });
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(done)));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  Future<void> _bulkApprove() async {
    if (_sel.isEmpty) return;
    final n = _sel.length;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('اعتماد $n منتج؟'),
        content: const Text('هيتعتمدوا كلهم مرة واحدة وتتشال عنهم ملاحظات المعاينة.'),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('اعتمد'))],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _bulkBusy = true);
    try {
      final ids = _sel.toList();
      await context.read<AdminRepository>().bulkProducts(ids, 'approve');
      if (!mounted) return;
      setState(() {
        _items.removeWhere((x) => ids.contains(_i(x['id'])));
        _sel.clear();
      });
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('اتعتمد $n منتج')));
      _load(reset: true);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (mounted) setState(() => _bulkBusy = false);
  }

  void _toggle(Map<String, dynamic> p) => setState(() {
        final id = _i(p['id']);
        if (!_sel.remove(id)) _sel.add(id);
      });

  Widget _pill(String label, bool active, List<PopupMenuEntry<String>> Function() entries, void Function(String) onPick) => PopupMenuButton<String>(
        onSelected: onPick,
        itemBuilder: (_) => entries(),
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          alignment: Alignment.center,
          decoration: BoxDecoration(color: active ? kNavy : Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: active ? kNavy : kLine)),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Text(label, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: active ? Colors.white : kNavy)),
            Icon(Icons.arrow_drop_down, size: 18, color: active ? Colors.white : kMuted),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final storeName = _store.isEmpty ? '' : _t(_stores.firstWhere((s) => _t(s['slug']) == _store, orElse: () => {'name_ar': _store})['name_ar']);
    final issueName = _issue.isEmpty ? '' : _t(_issueTypes.firstWhere((s) => _t(s['code']) == _issue, orElse: () => {'label': _issue})['label']);
    return Scaffold(
      appBar: navyAppBar(title: _sel.isEmpty ? 'مراجعة المنتجات' : 'اتحدد ${_sel.length}', subtitle: _sel.isEmpty ? 'الكتالوج كله' : 'اضغط على الكارت للتحديد'),
      bottomNavigationBar: _sel.isEmpty
          ? null
          : SafeArea(
              child: Container(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
                child: Row(children: [
                  TextButton(onPressed: () => setState(_sel.clear), child: const Text('إلغاء')),
                  TextButton(onPressed: () => setState(() => _sel.addAll(_items.map((x) => _i(x['id'])))), child: const Text('تحديد الكل')),
                  const Spacer(),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: kOk),
                    onPressed: _bulkBusy ? null : _bulkApprove,
                    icon: _bulkBusy ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.check_rounded, size: 18),
                    label: Text('اعتماد (${_sel.length})'),
                  ),
                ]),
              ),
            ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
            child: TextField(
              onSubmitted: (v) {
                _term = v.trim();
                _load(reset: true);
              },
              textInputAction: TextInputAction.search,
              decoration: const InputDecoration(hintText: 'ابحث باسم المنتج أو المحل', prefixIcon: Icon(Icons.search)),
            ),
          ),
          SizedBox(
            height: 50,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 8),
              children: [
                for (final e in _tabs.entries)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 7),
                    child: ChoiceChip(
                      label: Text(_counts[e.key] == null ? e.value : '${e.value} (${_counts[e.key]})'),
                      selected: _tab == e.key,
                      onSelected: (_) {
                        _tab = e.key;
                        _load(reset: true);
                      },
                    ),
                  ),
              ],
            ),
          ),
          SizedBox(
            height: 42,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 8),
              children: [
                _pill(storeName.isEmpty ? 'كل المحلات' : storeName, _store.isNotEmpty, () => [
                  const PopupMenuItem(value: '', child: Text('كل المحلات')),
                  for (final s in _stores) PopupMenuItem(value: _t(s['slug']), child: Text('${_t(s['name_ar'])} (${_i(s['issue_products'])} مشكلة)')),
                ], (v) {
                  _store = v;
                  _load(reset: true);
                }),
                _pill(issueName.isEmpty ? 'نوع المشكلة' : issueName, _issue.isNotEmpty, () => [
                  const PopupMenuItem(value: '', child: Text('كل المشاكل')),
                  for (final t in _issueTypes) PopupMenuItem(value: _t(t['code']), child: Text('${_t(t['label'])} (${_i(_issueCounts[_t(t['code'])])})')),
                ], (v) {
                  _issue = v;
                  _load(reset: true);
                }),
                _pill('ترتيب: ${_sorts[_sort]}', _sort != 'newest', () => [
                  for (final e in _sorts.entries) PopupMenuItem(value: e.key, child: Text(e.value)),
                ], (v) {
                  _sort = v;
                  _load(reset: true);
                }),
              ],
            ),
          ),
          Expanded(child: RefreshIndicator(onRefresh: () => _load(reset: true), child: _list())),
        ],
      ),
    );
  }

  Widget _list() {
    if (_items.isEmpty) {
      if (_loading) return scrollableState(context, const LoadingView());
      if (_error != null) return scrollableState(context, ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)));
      return scrollableState(context, const EmptyView(message: 'مفيش منتجات هنا. كله تمام.'));
    }
    return ListView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(12, 4, 12, 24),
      itemCount: _items.length + 1,
      itemBuilder: (context, i) {
        if (i < _items.length) {
          return _ReviewCard(product: _items[i], selected: _sel.contains(_i(_items[i]['id'])), selecting: _sel.isNotEmpty, onToggle: () => _toggle(_items[i]), onEdit: () async {
          final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => AdminProductEditScreen(productId: _i(_items[i]['id']))));
          if (changed == true) _load(reset: true);
        }, onAct: (a, {status, done = 'تم'}) => _act(_items[i], a, status: status, done: done));
        }
        if (_loading) return const Padding(padding: EdgeInsets.all(16), child: LoadingView());
        if (_error != null) return ErrorView(message: errorText(_error), onRetry: _load);
        return _page < _pages ? Padding(padding: const EdgeInsets.all(8), child: OutlinedButton(onPressed: _load, child: const Text('عرض المزيد'))) : const SizedBox(height: 12);
      },
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.product, required this.onAct, required this.onEdit, required this.selected, required this.selecting, required this.onToggle});

  final bool selected;
  final bool selecting;
  final VoidCallback onToggle;
  final VoidCallback onEdit;
  final Map<String, dynamic> product;
  final void Function(String action, {String? status, String done}) onAct;

  @override
  Widget build(BuildContext context) {
    final p = product;
    final mod = p['moderation'] is Map ? Map<String, dynamic>.from(p['moderation'] as Map) : <String, dynamic>{};
    final store = p['store'] is Map ? Map<String, dynamic>.from(p['store'] as Map) : <String, dynamic>{};
    final issues = mod['issues'] is List ? (mod['issues'] as List) : const [];
    final sugg = mod['suggestedDepartment'] is Map ? Map<String, dynamic>.from(mod['suggestedDepartment'] as Map) : null;
    final img = MediaImage.fromJson(p['image']);
    return GestureDetector(
      onLongPress: onToggle,
      onTap: selecting ? onToggle : null,
      child: Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: selected ? const Color(0xFFEAF3FF) : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: selected ? kNavy : kLine, width: selected ? 1.6 : 1)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (selecting) Padding(padding: const EdgeInsets.only(left: 8, top: 24), child: Icon(selected ? Icons.check_circle : Icons.radio_button_unchecked, color: selected ? kNavy : kMuted)),
              ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 64, height: 78, child: NetImage(url: img?.url(preferred: 'sm')))),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_t(p['name_ar']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, height: 1.3)),
                    const SizedBox(height: 3),
                    Text('${_t(store['name_ar'])} · ${formatEgp(_i(p['price']))}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                    if (_t(p['department_label']).isNotEmpty) Text('القسم: ${_t(p['department_label'])}', style: const TextStyle(color: kMuted, fontSize: 12.5)),
                  ],
                ),
              ),
            ],
          ),
          if (issues.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final it in issues.take(6))
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: const Color(0xFFFDECEC), borderRadius: BorderRadius.circular(8)),
                    child: Text(it is Map ? _t(it['label'] ?? it['message'] ?? it['ar'] ?? it['code']) : _t(it), style: const TextStyle(color: kSale, fontSize: 11.5, fontWeight: FontWeight.w700)),
                  ),
              ],
            ),
          ],
          if (sugg != null && _t(sugg['slug']).isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text('القسم المقترح: ${_t(sugg['label'] ?? sugg['name_ar'] ?? sugg['slug'])}', style: const TextStyle(color: kNavy, fontWeight: FontWeight.w700, fontSize: 12.5)),
            ),
          const SizedBox(height: 10),
          if (!selecting) Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: kOk, visualDensity: VisualDensity.compact),
                onPressed: () => onAct('approve', done: 'اتعتمد'),
                icon: const Icon(Icons.check_rounded, size: 18),
                label: const Text('اعتماد'),
              ),
              if (sugg != null && _t(sugg['slug']).isNotEmpty)
                FilledButton.tonalIcon(onPressed: () => onAct('apply_suggested_department', done: 'اتنقل للقسم المقترح'), icon: const Icon(Icons.swap_horiz_rounded, size: 18), label: const Text('طبّق القسم المقترح')),
              OutlinedButton.icon(onPressed: onEdit, icon: const Icon(Icons.edit_outlined, size: 18), label: const Text('تعديل')),
              OutlinedButton(onPressed: () => onAct('set_status', status: 'draft', done: 'اتحوّل لمسودة'), child: const Text('إخفاء (مسودة)')),
            ],
          ),
          if (!selecting) Padding(padding: const EdgeInsets.only(top: 6), child: Text('اضغط مطوّلًا على الكارت لتحديد كذا منتج', style: TextStyle(color: kMuted.withValues(alpha: .8), fontSize: 11))),
        ],
      ),
    ));
  }
}
