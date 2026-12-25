import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/qr_share_sheet.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import '../../widgets/product_look.dart';
import 'add_product_screen.dart';
import 'edit_product_screen.dart';
import 'owner_restock_screen.dart';

const _filters = <(String, String, String?)>[
  ('all', 'الكل', null),
  ('active', 'ظاهر', null),
  ('draft', 'مخفي', null),
  ('low', 'مخزون قليل', 'low'),
  ('out', 'خلصان', 'out'),
  ('slow', 'واقف من شهر', 'slow'),
  ('weak', 'صور ضعيفة', null),
  ('flagged', 'ملاحظات الأدمن', null),
];

/// The shop's products: search, filter, and quick edit of price, stock and visibility.
class ProductsTab extends StatefulWidget {
  const ProductsTab({super.key, this.initial = 'all'});

  /// The filter it opens on.
  final String initial;

  @override
  State<ProductsTab> createState() => _ProductsTabState();
}

class _ProductsTabState extends State<ProductsTab> {
  final _sel = <int>{};
  bool _bulkBusy = false;

  void _toggle(OwnerProduct p) => setState(() => _sel.contains(p.id) ? _sel.remove(p.id) : _sel.add(p.id));

  Future<void> _bulk(String action, String done, {int? percent, int? endsAt, String? status}) async {
    setState(() => _bulkBusy = true);
    try {
      final r = await context.read<Repository>().bulkOwnerProducts(_sel.toList(), action, percent: percent, endsAt: endsAt, status: status);
      if (!mounted) return;
      final skipped = r['skipped'] is List ? (r['skipped'] as List).length : 0;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$done${skipped > 0 ? ' · اتخطّى $skipped' : ''}')));
      setState(_sel.clear);
      _fetch(reset: true);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _bulkBusy = false);
    }
  }

  Future<void> _discount() async {
    final pct = TextEditingController(text: '20');
    DateTime? ends;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => StatefulBuilder(
        builder: (d, setD) => AlertDialog(
          title: Text('خصم على ${_sel.length} منتج'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: pct, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'نسبة الخصم % (1 لـ 90)')),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () async {
                final now = DateTime.now();
                final x = await showDatePicker(context: d, initialDate: ends ?? now.add(const Duration(days: 7)), firstDate: now.add(const Duration(days: 1)), lastDate: now.add(const Duration(days: 390)));
                if (x != null) setD(() => ends = DateTime(x.year, x.month, x.day, 23, 59));
              },
              icon: const Icon(Icons.event),
              label: Text(ends == null ? 'ينتهي إمتى؟ (اختياري)' : '${ends!.year}-${ends!.month.toString().padLeft(2, '0')}-${ends!.day.toString().padLeft(2, '0')}'),
            ),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('طبّق'))],
        ),
      ),
    );
    final p = int.tryParse(pct.text.trim()) ?? 0;
    if (ok != true || p < 1 || p > 90 || !mounted) return;
    await _bulk('discount', 'اتطبّق الخصم', percent: p, endsAt: ends?.millisecondsSinceEpoch);
  }

  /// Raise or lower the price itself (not shown as a discount), rounded to the nearest 5 by the server.
  Future<void> _price() async {
    final pct = TextEditingController(text: '10');
    var up = true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => StatefulBuilder(
        builder: (d, setD) => AlertDialog(
          title: Text('سعر ${_sel.length} منتج'),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Wrap(spacing: 8, children: [
              ChoiceChip(label: const Text('ارفع'), selected: up, onSelected: (_) => setD(() => up = true)),
              ChoiceChip(label: const Text('نزّل'), selected: !up, onSelected: (_) => setD(() => up = false)),
            ]),
            const SizedBox(height: 10),
            TextField(controller: pct, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: up ? 'بنسبة كام % (1 لـ 100)' : 'بنسبة كام % (1 لـ 50)')),
            const SizedBox(height: 8),
            const Text('ده بيغيّر السعر نفسه ومش بيظهر كخصم. بيتقرّب لأقرب 5 جنيه.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('غيّر السعر'))],
        ),
      ),
    );
    final p = int.tryParse(pct.text.trim()) ?? 0;
    if (ok != true || !mounted) return;
    if (p < 1 || p > (up ? 100 : 50)) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(up ? 'اكتب نسبة من 1 لـ 100.' : 'اكتب نسبة من 1 لـ 50.')));
      return;
    }
    await _bulk('price', 'اتغيّر السعر', percent: up ? p : -p);
  }

  Widget _bulkBar() => Material(
        elevation: 8,
        color: Colors.white,
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Row(children: [
                IconButton(onPressed: () => setState(_sel.clear), icon: const Icon(Icons.close)),
                Expanded(child: Text('${_sel.length} متحدد', style: const TextStyle(fontWeight: FontWeight.w800))),
                TextButton(onPressed: () => setState(() => _sel.addAll(_items.map((e) => e.id))), child: const Text('حدّد الكل')),
              ]),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  for (final a in <(String, IconData, VoidCallback)>[
                    ('خصم', Icons.percent, _discount),
                    ('عروض', Icons.local_offer_outlined, _offers),
                    ('السعر', Icons.price_change_outlined, _price),
                    ('شيل الخصم', Icons.money_off, () => _bulk('clear_discount', 'اتشال الخصم')),
                    ('إظهار', Icons.visibility_outlined, () => _bulk('status', 'اتظهروا', status: 'active')),
                    ('إخفاء', Icons.visibility_off_outlined, () => _bulk('status', 'اتخفّوا', status: 'draft')),
                  ])
                    Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: OutlinedButton.icon(onPressed: _bulkBusy ? null : a.$3, icon: Icon(a.$2, size: 18), label: Text(a.$1))),
                ]),
              ),
            ]),
          ),
        ),
      );

  final _scroll = ScrollController();
  final _search = TextEditingController();
  final List<OwnerProduct> _items = [];
  Map<String, int> _counts = {};
  late String _filter = widget.initial;
  String _term = '';
  String _sort = 'newest';
  bool _grid = false;
  String _slug = '';
  String _storeName = '';
  int? _category;
  List<Map<String, dynamic>> _cats = [];
  static const _sorts = [('newest', 'الأحدث'), ('best', 'الأكتر مبيعًا'), ('price_asc', 'السعر: الأقل'), ('price_desc', 'السعر: الأعلى'), ('stock', 'المخزون: الأقل')];
  int _page = 0;
  int _pages = 1;
  bool _loading = true;
  bool _loadingMore = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.hasClients && _scroll.position.pixels > _scroll.position.maxScrollExtent - 300) _fetch(reset: false);
    });
    _fetch(reset: true);
    context.read<Repository>().ownerStore().then((st) {
      if (!mounted) return;
      final n = st['name'];
      setState(() {
        _slug = '${st['slug'] ?? ''}';
        _storeName = n is Map ? '${n['ar'] ?? n['en'] ?? ''}' : '${n ?? ''}';
      });
    }).catchError((_) {});
    context.read<Repository>().ownerCategories().then((c) {
      if (mounted) setState(() => _cats = c);
    }).catchError((_) {});
  }

  void _qr(OwnerProduct p) {
    if (_slug.isEmpty || p.slug.isEmpty) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('استنى ثانية وحاول تاني.'))); return; }
    showQrShare(context, kind: 'product', url: 'https://twistegy.com/s/$_slug/p/${p.slug}', name: p.name.pick(), price: p.price, storeName: _storeName);
  }

  Future<void> _delete(OwnerProduct p) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('حذف المنتج؟'),
        content: Text('«${p.name.pick()}» هيتشال من المتجر وبيتحفظ في الأرشيف.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kSale), onPressed: () => Navigator.pop(d, true), child: const Text('احذف')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<Repository>().archiveOwnerProduct(p.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتحذف المنتج')));
      _fetch(reset: true);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  void _note(OwnerProduct p) => showDialog<void>(
        context: context,
        builder: (d) => AlertDialog(title: const Text('ملاحظة من فريق Twist'), content: Text(p.adminNote), actions: [FilledButton(onPressed: () => Navigator.pop(d), child: const Text('تمام'))]),
      );

  Future<void> _offers() async {
    List<Map<String, dynamic>> list = [];
    try {
      list = (await context.read<Repository>().ownerPromotionList()).where((o) => !const ['expired', 'ended'].contains('${o['state']}')).toList();
    } catch (_) {}
    if (!mounted) return;
    final pick = <int>{};
    final pct = TextEditingController();
    final res = await showDialog<bool>(
      context: context,
      builder: (d) => StatefulBuilder(
        builder: (d, setD) => AlertDialog(
          title: Text('عروض لـ ${_sel.length} منتج'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('عرض جديد بنسبة خصم', style: TextStyle(fontWeight: FontWeight.w700)),
              TextField(controller: pct, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'نسبة الخصم % (اختياري)')),
              if (list.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text('أو ضيفهم لعروض موجودة', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Wrap(spacing: 8, runSpacing: 4, children: [
                  for (final o in list)
                    FilterChip(
                      label: Text(o['name'] is Map ? '${(o['name'] as Map)['ar'] ?? ''}' : '${o['name']}'),
                      selected: pick.contains((o['id'] as num).toInt()),
                      onSelected: (v) => setD(() => v ? pick.add((o['id'] as num).toInt()) : pick.remove((o['id'] as num).toInt())),
                    ),
                ]),
              ],
            ]),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('طبّق'))],
        ),
      ),
    );
    if (res != true || !mounted) return;
    final p = int.tryParse(pct.text.trim());
    if ((p == null || p < 1 || p > 90) && pick.isEmpty) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اكتب نسبة من 1 لـ 90 أو اختار عرض.'))); return; }
    setState(() => _bulkBusy = true);
    try {
      await context.read<Repository>().bulkAddToOffers(_sel.toList(), pick.toList(), newPercent: (p != null && p >= 1 && p <= 90) ? p : null);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اتضافوا للعرض')));
      setState(_sel.clear);
      _fetch(reset: true);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _bulkBusy = false);
    }
  }

  Widget _menu(OwnerProduct p) => PopupMenuButton<String>(
        padding: EdgeInsets.zero,
        icon: const Icon(Icons.more_vert, size: 20, color: kMuted),
        onSelected: (v) {
          switch (v) {
            case 'qr':
              _qr(p);
            case 'sell':
              _sell(p);
            case 'note':
              _note(p);
            case 'delete':
              _delete(p);
          }
        },
        itemBuilder: (_) => [
          const PopupMenuItem(value: 'qr', child: ListTile(dense: true, contentPadding: EdgeInsets.zero, leading: Icon(Icons.qr_code_2), title: Text('QR ومشاركة وطباعة'))),
          if (p.trackStock && p.variantCount == 0 && p.stock > 0) const PopupMenuItem(value: 'sell', child: ListTile(dense: true, contentPadding: EdgeInsets.zero, leading: Icon(Icons.sell_outlined), title: Text('بعت قطعة من المحل'))),
          if (p.adminNote.isNotEmpty) const PopupMenuItem(value: 'note', child: ListTile(dense: true, contentPadding: EdgeInsets.zero, leading: Icon(Icons.flag_outlined, color: kSale), title: Text('ملاحظة من Twist'))),
          const PopupMenuItem(value: 'delete', child: ListTile(dense: true, contentPadding: EdgeInsets.zero, leading: Icon(Icons.delete_outline, color: kSale), title: Text('حذف المنتج', style: TextStyle(color: kSale)))),
        ],
      );

  Future<void> _sell(OwnerProduct p) async {
    try {
      await context.read<Repository>().sellOwnerProduct(p.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(p.stock - 1 <= 0 ? 'اتباعت. المنتج خلص.' : 'اتسجّل بيع قطعة. باقي ${p.stock - 1}')));
      _fetch(reset: true);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _search.dispose();
    super.dispose();
  }

  Future<void> _fetch({required bool reset}) async {
    if (!reset && (_loadingMore || _loading || _page >= _pages)) return;
    final next = reset ? 1 : _page + 1;
    setState(() {
      if (reset) {
        _loading = true;
      } else {
        _loadingMore = true;
      }
      _error = null;
    });
    try {
      final f = _filters.firstWhere((e) => e.$1 == _filter);
      final r = await context.read<Repository>().ownerProducts(
            term: _term,
            status: (_filter == 'active' || _filter == 'draft') ? _filter : null,
            stock: f.$3,
            sort: _sort,
            category: _category,
            special: (_filter == 'weak' || _filter == 'flagged') ? _filter : null,
            page: next,
          );
      if (!mounted) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(r.items);
        _page = r.page;
        _pages = r.pages;
        _counts = r.counts;
        _loading = false;
        _loadingMore = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = errorText(e);
      });
    }
  }

  int? _count(String key) => switch (key) {
        'all' => _counts['all'],
        'active' => _counts['active'],
        'draft' => _counts['draft'],
        'low' => _counts['low'],
        'out' => _counts['out'],
        'slow' => _counts['slow'],
        'weak' => _counts['weak'],
        'flagged' => _counts['adminFlagged'],
        _ => null,
      };

  Future<void> _edit(OwnerProduct p) async {
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => EditProductScreen(productId: p.id)));
    if (changed == true) _fetch(reset: true);
  }

  Future<void> _add() async {
    final ok = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const AddProductScreen()));
    if (ok == true) _fetch(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      Positioned.fill(child: _list()),
      if (_sel.isNotEmpty) Positioned(bottom: 0, left: 0, right: 0, child: _bulkBar()),
      if (_sel.isEmpty) Positioned(
        bottom: 16,
        left: 16,
        child: FloatingActionButton.extended(
          heroTag: 'addProduct',
          onPressed: _add,
          backgroundColor: kOrange,
          foregroundColor: Colors.white,
          icon: const Icon(Icons.add_rounded),
          label: const Text('منتج جديد', style: TextStyle(fontWeight: FontWeight.w800)),
        ),
      ),
    ]);
  }

  Widget _list() {
    return Column(
      children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          child: TextField(
            controller: _search,
            textInputAction: TextInputAction.search,
            onSubmitted: (v) {
              _term = v.trim();
              _fetch(reset: true);
            },
            decoration: const InputDecoration(hintText: 'ابحث باسم المنتج أو الكود', prefixIcon: Icon(Icons.search, color: kMuted)),
          ),
        ),
        SizedBox(
          height: 52,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            children: [
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 8),
                child: ActionChip(avatar: Icon(_grid ? Icons.view_list_rounded : Icons.grid_view_rounded, size: 18), label: Text(_grid ? 'قايمة' : 'شبكة'), onPressed: () => setState(() => _grid = !_grid)),
              ),
              PopupMenuButton<String>(
                onSelected: (v) {
                  setState(() => _sort = v);
                  _fetch(reset: true);
                },
                itemBuilder: (_) => [for (final o in _sorts) CheckedPopupMenuItem(value: o.$1, checked: _sort == o.$1, child: Text(o.$2))],
                child: Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: Chip(avatar: const Icon(Icons.swap_vert, size: 18), label: Text(_sorts.firstWhere((o) => o.$1 == _sort).$2))),
              ),
              if (_cats.isNotEmpty)
                PopupMenuButton<int>(
                  onSelected: (v) {
                    setState(() => _category = v == 0 ? null : v);
                    _fetch(reset: true);
                  },
                  itemBuilder: (_) => [
                    CheckedPopupMenuItem(value: 0, checked: _category == null, child: const Text('كل الأقسام')),
                    for (final c in _cats) CheckedPopupMenuItem(value: (c['id'] as num).toInt(), checked: _category == (c['id'] as num).toInt(), child: Text('${(c['name'] as Map?)?['ar'] ?? ''}')),
                  ],
                  child: Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: Chip(
                      avatar: const Icon(Icons.category_outlined, size: 18),
                      label: Text(_category == null ? 'القسم' : '${(_cats.firstWhere((c) => (c['id'] as num).toInt() == _category, orElse: () => {'name': {'ar': 'القسم'}})['name'] as Map?)?['ar'] ?? 'القسم'}'),
                    ),
                  ),
                ),
              for (final f in _filters)
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: ChoiceChip(
                    label: Text('${f.$2}${_count(f.$1) == null ? '' : ' (${_count(f.$1)})'}'),
                    selected: _filter == f.$1,
                    onSelected: (_) {
                      setState(() => _filter = f.$1);
                      _fetch(reset: true);
                    },
                  ),
                ),
            ],
          ),
        ),
        if (const ['low', 'out'].contains(_filter))
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(42)),
              onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OwnerRestockScreen())),
              icon: const Icon(Icons.inventory_rounded, size: 18),
              label: const Text('النواقص: بيتباع كام وهات كام'),
            ),
          ),
        if (_filter == 'slow' && _items.isNotEmpty)
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Text('معروضة من أكتر من شهر ومتباعش منها ولا قطعة في 30 يوم. دوس مطوّل على المنتج، واعمل خصم على كذا واحد مع بعض.', style: TextStyle(color: kMuted, fontSize: 12.5, height: 1.5)),
          ),
        Expanded(child: _body()),
      ],
    );
  }

  Widget _body() {
    if (_loading && _items.isEmpty) return const LoadingView();
    if (_error != null && _items.isEmpty) return ErrorView(message: _error!, onRetry: () => _fetch(reset: true));
    if (_items.isEmpty) {
      return const EmptyState(icon: Icons.inventory_2_outlined, title: 'مفيش منتجات هنا', body: 'دوس على "منتج جديد" وضيف أول منتج بصوره.');
    }
    if (_grid) {
      return RefreshIndicator(
        onRefresh: () => _fetch(reset: true),
        child: GridView.builder(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 90),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 10, mainAxisSpacing: 10, childAspectRatio: 0.68),
          itemCount: _items.length,
          itemBuilder: (context, i) {
            final p = _items[i];
            final picked = _sel.contains(p.id);
            return InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: _sel.isEmpty ? () => _edit(p) : () => _toggle(p),
              onLongPress: () => _toggle(p),
              child: Container(
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: picked ? kOrange : kLine, width: picked ? 2 : 1)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(
                    child: Stack(children: [
                      Positioned.fill(child: ClipRRect(borderRadius: const BorderRadius.vertical(top: Radius.circular(15)), child: NetImage(url: p.image?.url(preferred: 'md')))),
                      PositionedDirectional(
                        top: 4,
                        end: 4,
                        child: CircleAvatar(radius: 16, backgroundColor: Colors.white, child: _menu(p)),
                      ),
                      if (!p.active) const PositionedDirectional(top: 8, start: 8, child: _Tag('مخفي', kMuted)),
                      if (p.colors.isNotEmpty)
                        PositionedDirectional(
                          bottom: 6,
                          start: 6,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                            decoration: BoxDecoration(color: const Color(0xE6FFFFFF), borderRadius: BorderRadius.circular(12)),
                            child: Row(mainAxisSize: MainAxisSize.min, children: [
                              for (final c in p.colors.take(5)) Padding(padding: const EdgeInsetsDirectional.only(end: 3), child: ColorSwatchDot(c.hex)),
                              if (p.colors.length > 5) Text('+${p.colors.length - 5}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700)),
                            ]),
                          ),
                        ),
                    ]),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(p.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy, fontSize: 13)),
                      const SizedBox(height: 2),
                      Row(children: [
                        Text(formatEgp(p.price), style: const TextStyle(fontWeight: FontWeight.w900, color: kNavy)),
                        const Spacer(),
                        if (p.trackStock) Text(p.stock <= 0 ? 'خلصان' : 'باقي ${p.stock}', style: TextStyle(fontSize: 11.5, color: p.stock <= 0 ? kSale : kMuted)),
                      ]),
                    ]),
                  ),
                ]),
              ),
            );
          },
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: () => _fetch(reset: true),
      child: ListView.separated(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(12, 4, 12, 90),
        itemCount: _items.length + (_loadingMore ? 1 : 0),
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          if (i >= _items.length) return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()));
          final p = _items[i];
          return _ProductRow(product: p, menu: _menu(p), selected: _sel.contains(p.id), onLongPress: () => _toggle(p), onTap: _sel.isEmpty ? () => _edit(p) : () => _toggle(p));
        },
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  const _ProductRow({required this.product, required this.onTap, required this.menu, this.onLongPress, this.selected = false});

  final OwnerProduct product;
  final VoidCallback onTap;
  final Widget menu;
  final VoidCallback? onLongPress;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final p = product;
    final out = p.trackStock && p.stock <= 0;
    final low = p.trackStock && p.stock > 0 && p.stockStatus == 'low';
    return Container(
      decoration: BoxDecoration(color: selected ? const Color(0xFFFFF1E8) : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: selected ? kOrange : kLine, width: selected ? 2 : 1)),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        onLongPress: onLongPress,
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(width: 64, height: 78, child: NetImage(url: p.image?.url(preferred: 'thumb'))),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.name.pick(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Text(formatEgp(p.price), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                        if (p.compareAt != null) ...[
                          const SizedBox(width: 6),
                          Text(formatEgp(p.compareAt!), style: const TextStyle(color: kMuted, decoration: TextDecoration.lineThrough, fontSize: 12)),
                        ],
                      ],
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      children: [
                        _Tag(p.active ? 'ظاهر' : 'مخفي', p.active ? kOk : kMuted),
                        if (out) const _Tag('خلصان', kSale) else if (low) _Tag('باقي ${p.stock}', kOrangeInk) else if (p.trackStock) _Tag('مخزون ${p.stock}', kNavy),
                        if (p.sold > 0) _Tag('اتباع ${p.sold}', kNavy),
                        if (p.adminNote.isNotEmpty) const _Tag('ملاحظة من Twist', kSale),
                      ],
                    ),
                    LookStrip(colors: p.colors, photos: p.photos, photoCount: p.photoCount),
                  ],
                ),
              ),
              if (!selected) menu,
              Icon(selected ? Icons.check_circle : Icons.edit_outlined, color: selected ? kOrange : kMuted, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, this.color);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
        child: Text(text, style: TextStyle(color: color, fontSize: 11.5, fontWeight: FontWeight.w700)),
      );
}

class _EditSheet extends StatefulWidget {
  const _EditSheet({required this.product});

  final OwnerProduct product;

  @override
  State<_EditSheet> createState() => _EditSheetState();
}

class _EditSheetState extends State<_EditSheet> {
  late final _price = TextEditingController(text: widget.product.price.round().toString());
  late final _stock = TextEditingController(text: widget.product.stock.toString());
  late bool _active = widget.product.active;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _price.dispose();
    _stock.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final p = widget.product;
    final price = int.tryParse(_price.text.trim());
    if (price == null || price < 1) {
      setState(() => _error = 'اكتب سعر صحيح');
      return;
    }
    final changes = <String, dynamic>{};
    if (price != p.price.round()) changes['price'] = price;
    final hasVariants = p.variantCount > 0;
    final stock = int.tryParse(_stock.text.trim());
    if (!hasVariants && p.trackStock && stock != null && stock != p.stock) changes['stock'] = stock;
    if (_active != p.active) changes['status'] = _active ? 'active' : 'draft';
    if (changes.isEmpty) {
      Navigator.pop(context, false);
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await context.read<Repository>().updateOwnerProduct(p.id, changes);
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = errorText(e);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(p.name.pick(), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
            const SizedBox(height: 14),
            TextField(
              controller: _price,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'السعر (ج.م)'),
            ),
            const SizedBox(height: 12),
            if (p.trackStock)
              TextField(
                controller: _stock,
                enabled: p.variantCount == 0,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: 'المخزون',
                  helperText: p.variantCount > 0 ? 'المنتج له مقاسات وألوان، عدّل المخزون من الموقع.' : null,
                ),
              ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('ظاهر للعملاء'),
              value: _active,
              onChanged: (v) => setState(() => _active = v),
            ),
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: kSale))),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Text('حفظ'),
            ),
          ],
        ),
      ),
    );
  }
}
