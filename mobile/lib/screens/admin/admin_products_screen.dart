import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/media.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';
import '../../widgets/product_look.dart';
import 'admin_product_edit_screen.dart';
import 'admin_product_preview.dart';

String _t(Object? v) => v == null ? '' : v.toString();
int _i(Object? v) => v is num ? v.toInt() : (int.tryParse(_t(v)) ?? 0);
Map<String, dynamic> _m(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Map<String, dynamic>> _l(Object? v) => v is List ? [for (final e in v) if (e is Map) Map<String, dynamic>.from(e)] : const [];

const _tabs = <String, String>{'all': 'الكل', 'issues': 'فيها مشاكل', 'unreviewed': 'لسه ما اتراجعتش', 'approved': 'معتمدة', 'flagged': 'موقوفة ومسودات'};
const _statuses = <String, String>{'all': 'كل الحالات', 'active': 'ظاهرة', 'out_of_stock': 'مخزونها خلص', 'draft': 'مسودة', 'archived': 'مؤرشفة'};
const _sorts = <String, String>{'newest': 'الأحدث', 'oldest': 'الأقدم', 'issues_desc': 'الأكثر مشاكل', 'quality_asc': 'أضعف صور', 'price_asc': 'الأرخص', 'price_desc': 'الأغلى'};

/// One shop's products: the same screen with the shop already chosen.
class AdminStoreProductsScreen extends StatelessWidget {
  const AdminStoreProductsScreen({super.key, required this.slug, required this.name});

  final String slug;
  final String name;

  @override
  Widget build(BuildContext context) => AdminProductsScreen(store: slug, storeName: name);
}

/// «المنتجات والمعاينة»: every product of every shop with its photo, filters, preview, review and bulk actions in one place.
class AdminProductsScreen extends StatefulWidget {
  const AdminProductsScreen({super.key, this.initialTab = 'all', this.store = '', this.storeName = ''});

  final String initialTab;
  final String store;
  final String storeName;

  @override
  State<AdminProductsScreen> createState() => _AdminProductsScreenState();
}

class _AdminProductsScreenState extends State<AdminProductsScreen> {
  final _items = <Map<String, dynamic>>[];
  final _search = TextEditingController();
  final _scroll = ScrollController();
  final _sel = <int>{};
  late String _tab = widget.initialTab;
  late String _store = widget.store;
  String _status = 'all';
  String _issue = '';
  String _sort = 'newest';
  String _term = '';
  Map<String, dynamic> _counts = {};
  Map<String, dynamic> _issueCounts = {};
  List<Map<String, dynamic>> _stores = [];
  List<Map<String, dynamic>> _issueTypes = [];
  int _page = 0;
  int _pages = 1;
  int _total = 0;
  int _gen = 0;
  bool _loading = false;
  bool _bulkBusy = false;
  Object? _error;
  Timer? _debounce;

  int get _filterCount => [_store.isNotEmpty && widget.store.isEmpty, _status != 'all', _issue.isNotEmpty, _sort != 'newest'].where((e) => e).length;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.hasClients && _scroll.position.pixels > _scroll.position.maxScrollExtent - 600 && !_loading && _page < _pages && _error == null) _load();
    });
    _load(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _toast(String m) => ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(m)));

  Map<String, String> _query({int page = 1}) => {
        'tab': _tab,
        'page': '$page',
        'limit': '20',
        'status': _status,
        'sort': _sort,
        if (_store.isNotEmpty) 'store': _store,
        if (_issue.isNotEmpty) 'issue': _issue,
        if (_term.isNotEmpty) 'q': _term,
      };

  Future<void> _load({bool reset = false}) async {
    if (!reset && _loading) return;
    final gen = ++_gen;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _items.clear();
        _sel.clear();
        _page = 0;
        _pages = 1;
      }
    });
    try {
      final r = _m(await context.read<AdminRepository>().adminCall('GET', '/products', query: _query(page: _page + 1)));
      if (!mounted || gen != _gen) return;
      setState(() {
        _items.addAll(_l(r['items']));
        _counts = _m(r['counts']);
        _issueCounts = _m(r['issueCounts']);
        _issueTypes = _l(r['issueTypes']);
        _stores = _l(r['stores']).where((s) => _i(s['total_products']) > 0).toList();
        _total = _i(r['total']);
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

  void _toggle(int id) => setState(() {
        if (!_sel.remove(id)) _sel.add(id);
      });

  /// Every product the current filter matches, not only the ones already on screen.
  Future<void> _selectAll() async {
    setState(() => _bulkBusy = true);
    try {
      final r = _m(await context.read<AdminRepository>().adminCall('GET', '/products', query: {..._query(), 'ids_only': '1'}));
      if (!mounted) return;
      setState(() => _sel.addAll([for (final id in (r['ids'] as List? ?? const [])) _i(id)]));
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _bulkBusy = false);
    }
  }

  Future<void> _bulk(String action, String title, String done, {String? status, int chunk = 200, bool danger = false}) async {
    final n = _sel.length;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(title),
        content: Text('هيتطبّق على $n منتج.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('رجوع')),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(96, 44), backgroundColor: danger ? kSale : null), onPressed: () => Navigator.pop(d, true), child: const Text('تمام')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final repo = context.read<AdminRepository>();
    final ids = _sel.toList();
    setState(() => _bulkBusy = true);
    try {
      // the server takes a limited number per call
      for (var i = 0; i < ids.length; i += chunk) {
        await repo.bulkProducts(ids.sublist(i, i + chunk > ids.length ? ids.length : i + chunk), action, status: status);
      }
      if (!mounted) return;
      _toast('$done ($n)');
      await _load(reset: true);
    } catch (e) {
      if (mounted) _toast(errorText(e));
    } finally {
      if (mounted) setState(() => _bulkBusy = false);
    }
  }

  Future<void> _bulkMenu() async {
    final pick = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (s) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('${_sel.length} منتج متحدد', style: const TextStyle(fontWeight: FontWeight.w800))),
          for (final a in const [
            ('approve', Icons.check_circle_outline, 'اعتماد'),
            ('show', Icons.visibility_outlined, 'إظهار للعملاء'),
            ('hide', Icons.visibility_off_outlined, 'إخفاء (مسودة)'),
            ('suggested', Icons.swap_horiz_rounded, 'نقل للقسم المقترح'),
            ('fix', Icons.auto_fix_high_outlined, 'إصلاح ذكي'),
            ('nophoto', Icons.hide_image_outlined, 'إخفاء اللي من غير صور'),
            ('archive', Icons.archive_outlined, 'أرشفة'),
          ])
            ListTile(leading: Icon(a.$2), title: Text(a.$3), onTap: () => Navigator.pop(s, a.$1)),
        ]),
      ),
    );
    if (pick == null || !mounted) return;
    switch (pick) {
      case 'approve':
        await _bulk('approve', 'تعتمد المنتجات دي؟', 'اتعتمدوا');
      case 'show':
        await _bulk('set_status', 'تظهرهم للعملاء؟', 'ظهروا', status: 'active');
      case 'hide':
        await _bulk('set_status', 'تخفيهم عن العملاء؟', 'اتخفّوا', status: 'draft');
      case 'suggested':
        await _bulk('apply_suggested_department', 'تنقلهم للقسم المقترح؟', 'اتنقل اللي ليه قسم مقترح');
      case 'fix':
        await _bulk('smart_fix', 'إصلاح ذكي للاسم والقسم والبيانات؟', 'اتصلّحوا', chunk: 20);
      case 'nophoto':
        await _bulk('draft_no_photo', 'تخفي اللي من غير صور بس؟', 'اتخفى اللي من غير صور');
      case 'archive':
        await _bulk('set_status', 'تأرشفهم؟', 'اتأرشفوا', status: 'archived', danger: true);
    }
  }

  Future<void> _filters() async {
    var store = _store;
    var status = _status;
    var issue = _issue;
    var sort = _sort;
    final apply = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (s) => StatefulBuilder(builder: (s, setS) {
        Widget title(String t) => Padding(padding: const EdgeInsets.only(top: 14, bottom: 6), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)));
        Widget chips(Map<String, String> options, String value, void Function(String) pick) => Wrap(spacing: 8, runSpacing: 2, children: [
              for (final e in options.entries) ChoiceChip(showCheckmark: false, label: Text(e.value), selected: value == e.key, onSelected: (_) => setS(() => pick(e.key))),
            ]);
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(s).height * 0.8),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
                const Text('فلترة وترتيب', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: kNavy)),
                if (widget.store.isEmpty) ...[
                  title('المحل'),
                  DropdownButtonFormField<String>(
                    initialValue: _stores.any((x) => _t(x['slug']) == store) ? store : '',
                    isExpanded: true,
                    items: [
                      const DropdownMenuItem(value: '', child: Text('كل المحلات')),
                      for (final x in _stores) DropdownMenuItem(value: _t(x['slug']), child: Text('${_t(x['name_ar'])} (${_i(x['total_products'])})', overflow: TextOverflow.ellipsis)),
                    ],
                    onChanged: (v) => setS(() => store = v ?? ''),
                  ),
                ],
                title('الحالة'),
                chips(_statuses, status, (v) => status = v),
                title('نوع المشكلة'),
                chips({'': 'الكل', for (final x in _issueTypes) _t(x['code']): '${_t(x['label'])} (${_i(_issueCounts[_t(x['code'])])})'}, issue, (v) => issue = v),
                title('الترتيب'),
                chips(_sorts, sort, (v) => sort = v),
                const SizedBox(height: 18),
                Row(children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () {
                        store = widget.store;
                        status = 'all';
                        issue = '';
                        sort = 'newest';
                        Navigator.pop(s, true);
                      },
                      child: const Text('مسح الفلاتر'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(flex: 2, child: FilledButton(onPressed: () => Navigator.pop(s, true), child: const Text('اعرض'))),
                ]),
              ]),
            ),
          ),
        );
      }),
    );
    if (apply != true || !mounted) return;
    _store = store;
    _status = status;
    _issue = issue;
    _sort = sort;
    _load(reset: true);
  }

  /// Opens the preview on this product; swiping there goes through the same list.
  Future<void> _preview(int index) async {
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => AdminProductPreview(items: List.of(_items), index: index)));
    if (changed == true && mounted) _load(reset: true);
  }

  Future<void> _edit(Map<String, dynamic> p) async {
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => AdminProductEditScreen(productId: _i(p['id']))));
    if (changed == true && mounted) _load(reset: true);
  }

  Widget _tag(String text, Color c) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
        decoration: BoxDecoration(color: c.withValues(alpha: .11), borderRadius: BorderRadius.circular(20)),
        child: Text(text, style: TextStyle(color: c, fontSize: 10.5, fontWeight: FontWeight.w800)),
      );

  Widget _row(int index) {
    final p = _items[index];
    final id = _i(p['id']);
    final picked = _sel.contains(id);
    final mod = _m(p['moderation']);
    final issues = _l(mod['issues']);
    final compare = _i(p['compare_at_price']);
    final price = _i(p['price']);
    final stock = _i(p['stock']);
    final tracked = p['track_stock'] == true;
    final status = _t(p['status']);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: picked ? const Color(0xFFFFF4EC) : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: picked ? kOrange : kLine, width: picked ? 1.6 : 1)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _sel.isEmpty ? _preview(index) : _toggle(id),
          onLongPress: () => _toggle(id),
          child: Padding(
            padding: const EdgeInsets.all(8),
            child: Row(children: [
              Stack(children: [
                ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 62, height: 78, child: NetImage(url: MediaImage.fromJson(p['image'])?.url(preferred: 'thumb')))),
                if (_sel.isNotEmpty) PositionedDirectional(top: 3, start: 3, child: Icon(picked ? Icons.check_circle : Icons.circle_outlined, size: 22, color: picked ? kOrange : Colors.white)),
                if (p['featured'] == true) const PositionedDirectional(bottom: 3, end: 3, child: Icon(Icons.push_pin, size: 15, color: kOrange)),
              ]),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(_t(p['name_ar']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13.5)),
                  Text(
                    [if (widget.store.isEmpty) _t(_m(p['store'])['name_ar']), _t(p['department_label'])].where((e) => e.isNotEmpty).join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: kMuted, fontSize: 11.5),
                  ),
                  const SizedBox(height: 3),
                  Row(children: [
                    Text(formatEgp(price), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy, fontSize: 13.5)),
                    if (compare > price) Padding(padding: const EdgeInsetsDirectional.only(start: 6), child: Text(formatEgp(compare), style: const TextStyle(color: kMuted, fontSize: 11.5, decoration: TextDecoration.lineThrough))),
                  ]),
                  const SizedBox(height: 4),
                  Wrap(spacing: 5, runSpacing: 4, children: [
                    if (status == 'active' && !['', 'active'].contains(_t(_m(p['store'])['status']))) _tag('مش ظاهر: المحل موقوف', kSale),
                    if (status == 'draft') _tag('مسودة', kMuted),
                    if (status == 'archived') _tag('مؤرشف', kMuted),
                    if (tracked) _tag(stock <= 0 ? 'خلص' : 'المخزون $stock', stock <= 0 ? kSale : (stock <= 5 ? kOrangeInk : kOk)),
                    if (issues.isNotEmpty) _tag(issues.length == 1 ? _t(issues.first['label']) : '${issues.length} مشاكل', kSale) else if (mod['reviewStatus'] == 'approved') _tag('معتمد', kOk),
                  ]),
                  LookStrip(colors: ProductColor.listFrom(p['colors']), photos: _l(p['photos']).map(MediaImage.fromJson).whereType<MediaImage>().toList(), photoCount: _i(p['photo_count'])),
                ]),
              ),
              if (_sel.isEmpty) IconButton(tooltip: 'تعديل', onPressed: () => _edit(p), icon: const Icon(Icons.edit_outlined, size: 20, color: kMuted)),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _list() {
    if (_items.isEmpty) {
      if (_loading) return scrollableState(context, const LoadingView());
      if (_error != null) return scrollableState(context, ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)));
      return scrollableState(context, EmptyView(message: _tab == 'issues' ? 'مفيش منتجات فيها مشاكل. كله تمام.' : 'مفيش منتجات بالفلتر ده.', icon: Icons.inventory_2_outlined));
    }
    return ListView.builder(
      controller: _scroll,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(12, 4, 12, 30),
      itemCount: _items.length + 1,
      itemBuilder: (context, i) {
        if (i < _items.length) return _row(i);
        if (_loading) return const Padding(padding: EdgeInsets.all(16), child: LoadingView());
        if (_error != null) return ErrorView(message: errorText(_error), onRetry: _load);
        return const SizedBox(height: 12);
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final storeName = widget.storeName.isNotEmpty ? widget.storeName : _t(_stores.firstWhere((s) => _t(s['slug']) == _store, orElse: () => const {})['name_ar']);
    return PopScope(
      canPop: _sel.isEmpty,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(_sel.clear);
      },
      child: Scaffold(
        backgroundColor: kBg,
        appBar: navyAppBar(
          title: _sel.isEmpty ? 'المنتجات والمعاينة' : '${_sel.length} متحدد',
          subtitle: _sel.isEmpty ? [if (storeName.isNotEmpty) storeName, '$_total منتج'].join(' · ') : 'اضغط على منتج تاني عشان تحدده',
        ),
        bottomNavigationBar: _sel.isEmpty
            ? null
            : SafeArea(
                child: Container(
                  padding: const EdgeInsets.fromLTRB(8, 8, 12, 8),
                  decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: kLine))),
                  child: Row(children: [
                    IconButton(tooltip: 'إلغاء التحديد', onPressed: () => setState(_sel.clear), icon: const Icon(Icons.close)),
                    TextButton(onPressed: _bulkBusy ? null : _selectAll, child: Text('كل الـ $_total')),
                    const Spacer(),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(minimumSize: const Size(130, 46)),
                      onPressed: _bulkBusy ? null : _bulkMenu,
                      icon: _bulkBusy ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.bolt_rounded, size: 18),
                      label: const Text('اعمل إيه؟'),
                    ),
                  ]),
                ),
              ),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 2),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _search,
                  decoration: const InputDecoration(hintText: 'اسم، محل، باركود، أو #رقم', prefixIcon: Icon(Icons.search), isDense: true),
                  onChanged: (v) {
                    _debounce?.cancel();
                    _debounce = Timer(const Duration(milliseconds: 450), () {
                      _term = v.trim();
                      _load(reset: true);
                    });
                  },
                ),
              ),
              const SizedBox(width: 6),
              Badge(
                isLabelVisible: _filterCount > 0,
                label: Text('$_filterCount'),
                child: IconButton.filledTonal(tooltip: 'فلترة وترتيب', onPressed: _filters, icon: const Icon(Icons.tune_rounded)),
              ),
            ]),
          ),
          SizedBox(
            height: 48,
            child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8), children: [
              for (final e in _tabs.entries)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                  child: ChoiceChip(
                    showCheckmark: false,
                    label: Text(_counts[e.key] == null ? e.value : '${e.value} (${_i(_counts[e.key])})'),
                    selected: _tab == e.key,
                    onSelected: (_) {
                      _tab = e.key;
                      _load(reset: true);
                    },
                  ),
                ),
            ]),
          ),
          Expanded(child: RefreshIndicator(onRefresh: () => _load(reset: true), child: _list())),
        ]),
      ),
    );
  }
}
