import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import '../widgets/cart_button.dart';
import '../widgets/product_tile.dart';
import '../widgets/scroll_top_button.dart';

const _sortLabels = <String, String>{
  'relevance': 'الأكثر ملاءمة',
  'newest': 'الأحدث',
  'best': 'الأكثر مبيعاً',
  'price_asc': 'السعر: من الأقل',
  'price_desc': 'السعر: من الأعلى',
  'discount': 'أعلى خصم',
};

/// Search across every shop, or browse one department / the offers.
class SearchScreen extends StatefulWidget {
  const SearchScreen({
    super.key,
    this.title,
    this.department,
    this.query = '',
    this.sale = false,
    this.sort = 'relevance',
    this.autofocus = false,
  });

  final String? title;
  final String? department;
  final String query;
  final bool sale;
  final String sort;
  final bool autofocus;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _scroll = ScrollController();
  late final TextEditingController _search = TextEditingController(text: widget.query);
  final List<ProductCard> _items = [];

  String? _error;
  bool _loading = true;
  bool _loadingMore = false;
  bool _hasMore = true;
  int _page = 0;
  int _total = 0;
  late String _sort = _sortLabels.containsKey(widget.sort) ? widget.sort : 'relevance';
  late String _query = widget.query;
  _Filters _filters = const _Filters();
  List<String> _recent = const [];

  static const _recentKey = 'recent_searches';
  static const _popular = ['فستان', 'تيشيرت', 'جينز', 'حذاء رياضي', 'شنطة', 'عباية', 'جاكيت', 'طقم'];

  /// A plain search with nothing typed yet shows ideas (recent and popular) instead of every product.
  bool get _ideasMode => widget.autofocus && widget.department == null && !widget.sale && _query.isEmpty;

  Future<void> _loadRecent() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted) setState(() => _recent = prefs.getStringList(_recentKey) ?? const []);
  }

  Future<void> _remember(String term) async {
    if (term.isEmpty) return;
    final list = [term, ..._recent.where((e) => e != term)].take(8).toList();
    setState(() => _recent = list);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_recentKey, list);
  }

  Future<void> _clearRecent() async {
    setState(() => _recent = const []);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_recentKey);
  }

  void _pick(String term) {
    _search.text = term;
    _submit(term);
    setState(() {});
  }

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _loadRecent();
    if (_ideasMode) {
      _loading = false;
    } else {
      _fetch(reset: true);
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _search.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scroll.hasClients) return;
    if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 400) {
      _fetch(reset: false);
    }
  }

  Future<void> _fetch({required bool reset}) async {
    if (!reset && (!_hasMore || _loadingMore || _loading)) return;
    final nextPage = reset ? 1 : _page + 1;
    setState(() {
      if (reset) {
        _loading = true;
      } else {
        _loadingMore = true;
      }
      _error = null;
    });
    try {
      final result = await context.read<Repository>().search(
            query: _query,
            department: widget.department,
            sale: widget.sale,
            sort: _sort,
            page: nextPage,
            filters: _filters.toQuery(),
          );
      if (!mounted) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(result.items);
        _page = nextPage;
        _total = result.total;
        _hasMore = nextPage < result.pages;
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

  Future<void> _openFilters() async {
    final result = await showModalBottomSheet<_Filters>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _FilterSheet(initial: _filters),
    );
    if (result == null) return;
    setState(() => _filters = result);
    _fetch(reset: true);
  }

  void _submit(String value) {
    final term = value.trim();
    if (term == _query && _items.isNotEmpty) return;
    _query = term;
    if (_ideasMode) {
      setState(() => _items.clear());
      return;
    }
    _remember(term);
    _fetch(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.title ?? (widget.sale ? 'العروض' : 'البحث');
    return Scaffold(
      floatingActionButton: ScrollTopButton(controller: _scroll),
      floatingActionButtonLocation: FloatingActionButtonLocation.startFloat,
      appBar: brandAppBar(title: Text(title), actions: const [CartButton()]),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
            child: TextField(
              controller: _search,
              autofocus: widget.autofocus,
              textInputAction: TextInputAction.search,
              onSubmitted: _submit,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: kNavy, height: 1.3),
              cursorColor: kOrange,
              textAlignVertical: TextAlignVertical.center,
              decoration: InputDecoration(
                hintText: 'ابحث عن منتج أو محل',
                hintStyle: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, color: kMuted),
                filled: true,
                fillColor: kSurface,
                isDense: true,
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                prefixIcon: const Icon(LucideIcons.search, color: kMuted, size: 20),
                suffixIcon: _search.text.isEmpty
                    ? null
                    : IconButton(
                        icon: const Icon(LucideIcons.x, size: 18, color: kMuted),
                        onPressed: () {
                          _search.clear();
                          _submit('');
                          setState(() {});
                        },
                      ),
              ),
              onChanged: (_) => setState(() {}),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 2),
            child: Row(
              children: [
                Text(
                  _loading || _ideasMode ? '' : '$_total منتج',
                  style: const TextStyle(color: kMuted, fontSize: 13),
                ),
                const Spacer(),
                TextButton.icon(
                  onPressed: _openFilters,
                  icon: Badge(
                    isLabelVisible: _filters.count > 0,
                    label: Text('${_filters.count}'),
                    backgroundColor: kOrange,
                    child: const Icon(Icons.tune_rounded, size: 20),
                  ),
                  label: const Text('تصفية'),
                ),
                DropdownButton<String>(
                  value: _sort,
                  underline: const SizedBox.shrink(),
                  icon: const Icon(Icons.expand_more, size: 20),
                  style: const TextStyle(fontFamily: kFont, color: kNavy, fontWeight: FontWeight.w600),
                  items: [
                    for (final e in _sortLabels.entries)
                      DropdownMenuItem(value: e.key, child: Text(e.value)),
                  ],
                  onChanged: (v) {
                    if (v == null) return;
                    setState(() => _sort = v);
                    _fetch(reset: true);
                  },
                ),
              ],
            ),
          ),
          Expanded(child: _body()),
        ],
      ),
    );
  }

  Widget _ideas() {
    Widget chip(String t, {IconData? icon}) => ActionChip(
          avatar: icon == null ? null : Icon(icon, size: 15, color: kMuted),
          label: Text(t),
          onPressed: () => _pick(t),
        );
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_recent.isNotEmpty) ...[
          Row(
            children: [
              const Expanded(child: Text('عمليات بحث سابقة', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy))),
              TextButton(onPressed: _clearRecent, child: const Text('مسح')),
            ],
          ),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final t in _recent) chip(t, icon: LucideIcons.history)]),
          const SizedBox(height: 22),
        ],
        const Text('الأكثر بحثاً', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [for (final t in _popular) chip(t, icon: LucideIcons.trendingUp)]),
      ],
    );
  }

  Widget _body() {
    if (_ideasMode) return _ideas();
    if (_loading && _items.isEmpty) return const LoadingView();
    if (_error != null && _items.isEmpty) {
      return ErrorView(message: _error!, onRetry: () => _fetch(reset: true));
    }
    if (_items.isEmpty) {
      return EmptyState(
        icon: Icons.search_off_rounded,
        title: 'مفيش منتجات مطابقة',
        body: _filters.count > 0 ? 'جرّب تشيل بعض الفلاتر.' : 'جرّب كلمة تانية أو ابحث بصورة من الرئيسية.',
        actionLabel: _filters.count > 0 ? 'امسح الفلاتر' : null,
        onAction: _filters.count > 0
            ? () {
                setState(() => _filters = const _Filters());
                _fetch(reset: true);
              }
            : null,
      );
    }
    return RefreshIndicator(
      onRefresh: () => _fetch(reset: true),
      child: CustomScrollView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(12, 6, 12, 12),
            sliver: SliverGrid(
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 14,
                crossAxisSpacing: 12,
                mainAxisExtent: productTileHeight(context, (MediaQuery.sizeOf(context).width - 36) / 2),
              ),
              delegate: SliverChildBuilderDelegate(
                (context, i) => ProductTile(
                  product: _items[i],
                  onTap: () => openProduct(context, _items[i]),
                ),
                childCount: _items.length,
              ),
            ),
          ),
          if (_loadingMore)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Center(child: CircularProgressIndicator()),
              ),
            ),
        ],
      ),
    );
  }
}

/// The filters the server understands: price range, minimum discount, in stock, new, rating.
class _Filters {
  const _Filters({this.min = '', this.max = '', this.discount = 0, this.inStock = false, this.isNew = false, this.rating4 = false});

  final String min;
  final String max;
  final int discount;
  final bool inStock;
  final bool isNew;
  final bool rating4;

  int get count =>
      (min.isNotEmpty ? 1 : 0) + (max.isNotEmpty ? 1 : 0) + (discount > 0 ? 1 : 0) + (inStock ? 1 : 0) + (isNew ? 1 : 0) + (rating4 ? 1 : 0);

  Map<String, String> toQuery() => {
        if (min.isNotEmpty) 'min': min,
        if (max.isNotEmpty) 'max': max,
        if (discount > 0) 'discount': '$discount',
        if (inStock) 'in_stock': '1',
        if (isNew) 'new': '1',
        if (rating4) 'rating': '4',
      };
}

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({required this.initial});

  final _Filters initial;

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late final _min = TextEditingController(text: widget.initial.min);
  late final _max = TextEditingController(text: widget.initial.max);
  late int _discount = widget.initial.discount;
  late bool _inStock = widget.initial.inStock;
  late bool _isNew = widget.initial.isNew;
  late bool _rating4 = widget.initial.rating4;

  @override
  void dispose() {
    _min.dispose();
    _max.dispose();
    super.dispose();
  }

  _Filters _current() => _Filters(
        min: _min.text.trim(),
        max: _max.text.trim(),
        discount: _discount,
        inStock: _inStock,
        isNew: _isNew,
        rating4: _rating4,
      );

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Text('تصفية النتائج', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: kNavy)),
                const Spacer(),
                TextButton(onPressed: () => Navigator.pop(context, const _Filters()), child: const Text('مسح الكل')),
              ],
            ),
            const SizedBox(height: 12),
            const Text('السعر (ج.م)', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _min,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(hintText: 'من'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _max,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(hintText: 'إلى'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            const Text('الخصم', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                for (final d in const [20, 30, 50, 70])
                  ChoiceChip(
                    label: Text('$d%+'),
                    selected: _discount == d,
                    onSelected: (on) => setState(() => _discount = on ? d : 0),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('المتاح في المخزون بس'),
              value: _inStock,
              onChanged: (v) => setState(() => _inStock = v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('وصل حديثاً'),
              value: _isNew,
              onChanged: (v) => setState(() => _isNew = v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('تقييم 4 نجوم أو أكتر'),
              value: _rating4,
              onChanged: (v) => setState(() => _rating4 = v),
            ),
            const SizedBox(height: 8),
            FilledButton(onPressed: () => Navigator.pop(context, _current()), child: const Text('عرض النتائج')),
          ],
        ),
      ),
    );
  }
}
