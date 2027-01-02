import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/product.dart';
import '../models/search.dart';
import '../theme.dart';
import '../util/journey.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/filter_sheet.dart';
import '../widgets/product_tile.dart';
import '../widgets/scroll_top_button.dart';
import 'sourcing_screen.dart';
import 'store_screen.dart';

const _sortLabels = <String, String>{
  'relevance': 'الأكثر ملاءمة',
  'newest': 'الأحدث',
  'best': 'الأكثر مبيعاً',
  'price_asc': 'السعر: من الأقل',
  'price_desc': 'السعر: من الأعلى',
  'discount': 'أعلى خصم',
};

/// Search across every shop, or browse one department / the offers: suggestions while typing, one-tap size / colour / price
/// filters, sub-sections, spelling help, and a way out («نوفرهالك») when nothing matches.
class SearchScreen extends StatefulWidget {
  const SearchScreen({
    super.key,
    this.title,
    this.department,
    this.query = '',
    this.sale = false,
    this.sort = 'relevance',
    this.autofocus = false,
    this.kind = '',
  });

  /// One kind of the section («بيجامات» inside «بيجامات وملابس بيت»), from a link like /c/<section>/<kind>.
  final String kind;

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
  static const _recentKey = 'recent_searches';
  static const _fallbackPopular = ['فستان', 'تيشيرت', 'جينز', 'حذاء رياضي', 'شنطة', 'عباية', 'جاكيت', 'طقم'];

  final _scroll = ScrollController();
  final _focus = FocusNode();
  late final TextEditingController _search = TextEditingController(text: widget.query);

  late String _query = widget.query.trim();
  late String? _dept = widget.department;

  /// The section this page is about (an old link can lead to a section that has moved).
  late String? _base = widget.department;

  /// Asked for once: the answer says which filter it is, and from then on it is a normal filter.
  late String _kind = widget.kind;
  late String _sort = _sortLabels.containsKey(widget.sort) ? widget.sort : 'relevance';
  SearchFilters _filters = const SearchFilters();

  final List<ProductCard> _items = [];
  SearchPage? _head; // the newest first page: total, filters, spelling, matched shop
  int _page = 0;
  bool _hasMore = true;
  bool _loading = true;
  bool _loadingMore = false;
  bool _prefix = false; // the word matched only as the START of a word
  String? _error;
  int _gen = 0; // a late answer for an older search is ignored

  Timer? _typing;
  SearchSuggestions? _suggestions;
  int _suggestGen = 0;
  List<String> _recent = const [];
  List<String> _popular = _fallbackPopular;
  List<Department> _departments = const [];

  /// A plain search with nothing typed yet shows ideas (recent and popular) instead of every product.
  bool get _ideasMode => widget.autofocus && widget.department == null && !widget.sale && _query.isEmpty;

  bool get _suggesting => _focus.hasFocus && _suggestions != null && _search.text.trim().length >= 2 && _search.text.trim() != _query;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _focus.addListener(_onFocus);
    _loadRecent();
    _loadHelpers();
    Journey.page((widget.department ?? '').isEmpty ? '/search' : '/c/${widget.department}');
    if (_ideasMode) {
      _loading = false;
    } else {
      _fetch(reset: true);
    }
  }

  @override
  void dispose() {
    _typing?.cancel();
    _scroll.dispose();
    _focus.dispose();
    _search.dispose();
    super.dispose();
  }

  void _onFocus() {
    if (mounted) setState(() {});
  }

  void _onScroll() {
    if (_scroll.hasClients && _scroll.position.pixels > _scroll.position.maxScrollExtent - 1400) _fetch(reset: false);
  }

  // ---- data ------------------------------------------------------------------

  Future<void> _loadHelpers() async {
    final repo = context.read<Repository>();
    try {
      final d = await repo.departments();
      if (mounted) setState(() => _departments = d);
    } catch (_) {
      // Without the names the sub-section row is simply not shown.
    }
    if (!widget.autofocus) return;
    try {
      final p = await repo.popularSearches();
      if (mounted && p.length >= 3) setState(() => _popular = p);
    } catch (_) {
      // The built-in list stays.
    }
  }

  Future<void> _fetch({required bool reset}) async {
    if (!reset && (!_hasMore || _loadingMore || _loading || _ideasMode)) return;
    final gen = reset ? ++_gen : _gen;
    final page = reset ? 1 : _page + 1;
    final repo = context.read<Repository>();
    setState(() {
      if (reset) {
        _loading = true;
        _loadingMore = false;
      } else {
        _loadingMore = true;
      }
      _error = null;
    });
    Future<SearchPage> ask({required bool prefix}) =>
        repo.searchPage(query: _query, department: _dept, sale: widget.sale, sort: _sort, page: page, filters: _filters, prefix: prefix, kind: _kind);
    try {
      var prefix = !reset && _prefix;
      var result = await ask(prefix: prefix);
      if (!mounted || gen != _gen) return;
      if (reset && result.total == 0 && _query.length >= 3 && _dept == null && _filters.count == 0) {
        final wider = await ask(prefix: true); // «ترن» finds «ترنج»
        if (!mounted || gen != _gen) return;
        if (wider.total > 0) {
          result = wider;
          prefix = true;
        }
      }
      if (reset) Journey.search(_query, result.total);
      if (reset && _scroll.hasClients) _scroll.jumpTo(0);
      setState(() {
        if (reset) {
          _items.clear();
          _head = result;
          final moved = result.moved;
          final asked = _kind.isNotEmpty;
          _kind = '';
          if (moved != null && (moved.department != _dept || asked)) {
            // the answer is already filtered: only show what is chosen, so it can be changed or removed
            _dept = moved.department;
            _base = moved.department;
            _filters = _filters.copyWith(attrs: {for (final e in moved.attrs.entries) e.key: {e.value}}, audience: moved.audience.isEmpty ? null : moved.audience);
          }
          _prefix = prefix;
        }
        final seen = _items.map((e) => e.id).toSet();
        _items.addAll(result.items.where((e) => !seen.contains(e.id)));
        _page = page;
        _hasMore = page < result.pages;
        _loading = false;
        _loadingMore = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = errorText(e);
      });
      if (_items.isNotEmpty) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text(errorText(e))));
      }
    }
  }

  // ---- typing ------------------------------------------------------------------

  void _onChanged(String value) {
    setState(() {});
    _typing?.cancel();
    if (value.trim().length < 2) {
      _suggestions = null;
      return;
    }
    _typing = Timer(const Duration(milliseconds: 250), _suggest);
  }

  Future<void> _suggest() async {
    final gen = ++_suggestGen;
    try {
      final s = await context.read<Repository>().searchSuggestions(_search.text.trim());
      if (mounted && gen == _suggestGen) setState(() => _suggestions = s);
    } catch (_) {
      // Suggestions are a help: the shopper can always press search.
    }
  }

  void _submit(String value) {
    final term = value.trim();
    _typing?.cancel();
    _suggestGen++;
    _suggestions = null;
    _focus.unfocus();
    if (term == _query && _items.isNotEmpty) {
      setState(() {});
      return;
    }
    _query = term;
    _dept = _base;
    _filters = const SearchFilters(); // a new word starts clean: the old size may not exist for it
    if (_ideasMode) {
      _gen++;
      setState(() {
        _items.clear();
        _head = null;
        _loading = false;
      });
      return;
    }
    _remember(term);
    _fetch(reset: true);
  }

  void _pick(String term) {
    _search.value = TextEditingValue(text: term, selection: TextSelection.collapsed(offset: term.length));
    _submit(term);
  }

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

  // ---- filters ------------------------------------------------------------------

  Future<void> _openFilters(FilterSection section) async {
    _focus.unfocus();
    final result = await showFilterSheet(context, initial: _filters, facets: _head?.facets ?? const SearchFacets(), section: section);
    if (result == null || !mounted) return;
    _setFilters(result);
  }

  void _setFilters(SearchFilters f) {
    setState(() => _filters = f);
    _fetch(reset: true);
  }

  void _setDept(String? slug) {
    if (slug == _dept) return;
    setState(() {
      _kind = '';
      _dept = slug;
      _filters = _filters.copyWith(attrs: const {}); // the extra filters belong to the old section
    });
    _fetch(reset: true);
  }

  /// The sections worth offering: the open section's own sub-sections, or the main sections a typed word was found in.
  List<Department> _subSections() {
    final counts = _head?.facets.departments ?? const <String, int>{};
    final list = _departments.where((d) => d.parent == _base && ((counts[d.slug] ?? 0) > 0 || d.slug == _dept)).toList();
    return list.length < 2 && _dept == _base ? const [] : list;
  }

  /// What the open section is made of («النوع»: قميص، تيشيرت…), one tap away when it has no sections under it.
  AttrFacet? _kinds() {
    if (_dept == null) return null;
    final attrs = _head?.facets.attrs ?? const <AttrFacet>[];
    AttrFacet? pick;
    for (final a in attrs) {
      if (a.key == 'kind') pick = a;
    }
    for (final a in attrs) {
      if (a.name == 'النوع') pick ??= a;
    }
    return pick != null && pick.options.where((o) => o.count > 0).length > 1 ? pick : null;
  }

  void _setKind(String key, String? value) {
    final attrs = {..._filters.attrs}..remove(key);
    if (value != null) attrs[key] = {value};
    _setFilters(_filters.copyWith(attrs: attrs));
  }

  // ---- build ------------------------------------------------------------------

  void _open(Widget screen) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final title = widget.title ?? (widget.sale ? 'العروض' : 'البحث');
    final showBars = !_ideasMode && !_suggesting;
    return Scaffold(
      floatingActionButton: ScrollTopButton(controller: _scroll),
      floatingActionButtonLocation: FloatingActionButtonLocation.startFloat,
      appBar: brandAppBar(title: Text(title), actions: const [CartButton()]),
      body: Column(
        children: [
          Container(color: Colors.white, padding: const EdgeInsets.fromLTRB(16, 4, 16, 10), child: _field()),
          if (showBars) _filterBar(),
          SizedBox(height: 2, child: _loading && _items.isNotEmpty ? const LinearProgressIndicator(color: kOrange, backgroundColor: kLine) : null),
          Expanded(child: _suggesting ? _suggestionList(_suggestions!) : _body()),
        ],
      ),
    );
  }

  Widget _field() => TextField(
        controller: _search,
        focusNode: _focus,
        autofocus: widget.autofocus,
        textInputAction: TextInputAction.search,
        onSubmitted: _submit,
        onChanged: _onChanged,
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
                  tooltip: 'مسح',
                  icon: const Icon(LucideIcons.x, size: 18, color: kMuted),
                  onPressed: () {
                    _search.clear();
                    _submit('');
                    _focus.requestFocus();
                  },
                ),
        ),
      );

  Widget _filterBar() {
    Widget button(String label, {required bool on, required VoidCallback onTap, IconData? icon}) => Padding(
          padding: const EdgeInsetsDirectional.only(end: 8),
          child: ActionChip(
            visualDensity: VisualDensity.compact,
            avatar: icon == null ? null : Icon(icon, size: 17, color: on ? Colors.white : kNavy),
            label: Row(
              mainAxisSize: MainAxisSize.min,
              children: [Text(label), if (icon == null) Icon(Icons.expand_more_rounded, size: 17, color: on ? Colors.white : kMuted)],
            ),
            backgroundColor: on ? kNavy : Colors.white,
            labelStyle: TextStyle(fontFamily: kFont, fontSize: 13, fontWeight: FontWeight.w700, color: on ? Colors.white : kNavy),
            onPressed: onTap,
          ),
        );
    String counted(String name, int n) => n == 0 ? name : '$name ($n)';
    final f = _filters;
    final subs = _subSections();
    final kinds = subs.isEmpty || _dept != _base ? _kinds() : null;
    final chosen = kinds == null ? const <String>{} : (f.attrs[kinds.key] ?? const <String>{});
    return Container(
      color: Colors.white,
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(
        children: [
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                button(counted('تصفية', f.count), on: f.count > 0, icon: Icons.tune_rounded, onTap: () => _openFilters(FilterSection.all)),
                button(counted('المقاس', f.sizes.length), on: f.sizes.isNotEmpty, onTap: () => _openFilters(FilterSection.size)),
                button(counted('اللون', f.colors.length), on: f.colors.isNotEmpty, onTap: () => _openFilters(FilterSection.color)),
                button('السعر', on: f.hasPrice, onTap: () => _openFilters(FilterSection.price)),
                button(_sort == 'relevance' ? 'الترتيب' : _sortLabels[_sort]!, on: _sort != 'relevance', onTap: _openSort),
              ],
            ),
          ),
          if (subs.isNotEmpty)
            SizedBox(
              height: 42,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  _section('الكل', _dept == _base, () => _setDept(_base)),
                  for (final d in subs) _section(d.name.pick(), _dept == d.slug, () => _setDept(d.slug)),
                ],
              ),
            ),
          if (kinds != null)
            SizedBox(
              height: 42,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  _section('كل الأنواع', chosen.isEmpty, () => _setKind(kinds.key, null)),
                  for (final o in kinds.options)
                    if (o.count > 0 || chosen.contains(o.key)) _section(o.label, chosen.contains(o.key), () => _setKind(kinds.key, chosen.contains(o.key) ? null : o.key)),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _section(String label, bool on, VoidCallback onTap) => InkWell(
        onTap: onTap,
        child: Container(
          alignment: Alignment.center,
          margin: const EdgeInsetsDirectional.only(end: 18),
          decoration: BoxDecoration(border: Border(bottom: BorderSide(color: on ? kOrange : Colors.transparent, width: 2.5))),
          child: Text(label, style: TextStyle(fontSize: 13.5, fontWeight: on ? FontWeight.w800 : FontWeight.w600, color: on ? kNavy : kMuted)),
        ),
      );

  Future<void> _openSort() async {
    _focus.unfocus();
    final v = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final e in _sortLabels.entries)
              ListTile(
                title: Text(e.value, style: TextStyle(fontWeight: e.key == _sort ? FontWeight.w800 : FontWeight.w500, color: kNavy)),
                trailing: e.key == _sort ? const Icon(Icons.check_rounded, color: kOrange) : null,
                onTap: () => Navigator.pop(ctx, e.key),
              ),
          ],
        ),
      ),
    );
    if (v == null || v == _sort || !mounted) return;
    setState(() => _sort = v);
    _fetch(reset: true);
  }

  Widget _suggestionList(SearchSuggestions s) {
    final typed = _search.text.trim();
    Widget row(IconData icon, String text, VoidCallback onTap, {String? note, Color color = kMuted}) => ListTile(
          dense: true,
          leading: Icon(icon, size: 19, color: color),
          title: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: kNavy)),
          trailing: note == null ? null : Text(note, style: const TextStyle(color: kMuted, fontSize: 12)),
          onTap: onTap,
        );
    return ListView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      children: [
        if (s.didYouMean != null) row(LucideIcons.sparkles, 'قصدك «${s.didYouMean}»؟', () => _pick(s.didYouMean!), color: kOrange),
        row(LucideIcons.search, 'ابحث عن «$typed»', () => _pick(typed), color: kOrange),
        for (final d in s.departments) row(LucideIcons.layoutGrid, d.name, () => _open(SearchScreen(title: d.name, department: d.slug)), note: 'قسم'),
        for (final m in s.stores) row(LucideIcons.store, m.name, () => _open(StoreScreen(slug: m.slug, fallbackName: m.name)), note: 'محل'),
        for (final p in s.products) row(LucideIcons.search, p, () => _pick(p)),
      ],
    );
  }

  Widget _ideas() {
    Widget chip(String t, IconData icon) => ActionChip(avatar: Icon(icon, size: 15, color: kMuted), label: Text(t), onPressed: () => _pick(t));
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
          Wrap(spacing: 8, runSpacing: 8, children: [for (final t in _recent) chip(t, LucideIcons.history)]),
          const SizedBox(height: 22),
        ],
        const Text('الأكثر بحثاً', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [for (final t in _popular) chip(t, LucideIcons.trendingUp)]),
      ],
    );
  }

  Widget _body() {
    if (_ideasMode) return _ideas();
    if (_loading && _items.isEmpty) return const _GridSkeleton();
    if (_error != null && _items.isEmpty) return ErrorView(message: _error!, onRetry: () => _fetch(reset: true));
    if (_items.isEmpty) return _nothing();
    final head = _head;
    return RefreshIndicator(
      onRefresh: () {
        context.read<Repository>().forget();
        return _fetch(reset: true);
      },
      child: CustomScrollView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          if (head != null)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 2),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (head.store != null) _storeCard(head.store!),
                    if (head.didYouMean != null) _didYouMean(head.didYouMean!),
                    Text('${head.total} منتج', style: const TextStyle(color: kMuted, fontSize: 13)),
                    if (head.note != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(head.note!, style: const TextStyle(color: kNavy, fontSize: 13, fontWeight: FontWeight.w600)),
                      ),
                  ],
                ),
              ),
            ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(12, 6, 12, 12),
            sliver: SliverGrid(
              gridDelegate: _grid(context),
              delegate: SliverChildBuilderDelegate(
                (context, i) => ProductTile(product: _items[i], onTap: () => openProduct(context, _items[i])),
                childCount: _items.length,
              ),
            ),
          ),
          if (_loadingMore)
            const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()))),
        ],
      ),
    );
  }

  Widget _storeCard(({String slug, String name}) s) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        child: Material(
          color: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: kLine)),
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            leading: const CircleAvatar(backgroundColor: kNavy, child: Icon(LucideIcons.store, color: Colors.white, size: 19)),
            title: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
            subtitle: const Text('بتدوّر على المحل ده؟'),
            trailing: const Text('زيارة المحل', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700)),
            onTap: () => _open(StoreScreen(slug: s.slug, fallbackName: s.name)),
          ),
        ),
      );

  Widget _didYouMean(String word) => TextButton.icon(
        style: TextButton.styleFrom(padding: EdgeInsets.zero),
        onPressed: () => _pick(word),
        icon: const Icon(LucideIcons.sparkles, size: 17),
        label: Text('قصدك «$word»؟'),
      );

  Widget _nothing() {
    final filtered = _filters.count > 0;
    final word = _head?.didYouMean;
    final store = _head?.store;
    return ListView(
      padding: const EdgeInsets.only(bottom: 24),
      children: [
        if (store != null) Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: _storeCard(store)),
        SizedBox(
          height: 440,
          child: EmptyState(
            icon: Icons.search_off_rounded,
            title: 'مفيش منتجات مطابقة',
            body: filtered ? 'جرّب تشيل بعض الفلاتر.' : 'مش لاقيها؟ ابعتلنا اسمها أو صورتها ونوفرهالك.',
            actionLabel: filtered ? 'امسح الفلاتر' : (_query.isEmpty ? null : 'اطلب نوفرهالك'),
            onAction: filtered ? () => _setFilters(const SearchFilters()) : (_query.isEmpty ? null : () => _open(SourcingScreen(title: _query))),
          ),
        ),
        if (word != null) Center(child: _didYouMean(word)),
      ],
    );
  }
}

SliverGridDelegate _grid(BuildContext context) {
  final width = MediaQuery.sizeOf(context).width;
  final columns = width >= 600 ? 3 : 2; // tablets and unfolded phones
  return SliverGridDelegateWithFixedCrossAxisCount(
    crossAxisCount: columns,
    mainAxisSpacing: 14,
    crossAxisSpacing: 12,
    mainAxisExtent: productTileHeight(context, (width - 24 - 12 * (columns - 1)) / columns),
  );
}

/// Grey cards while the first results load, so the page does not jump.
class _GridSkeleton extends StatelessWidget {
  const _GridSkeleton();

  @override
  Widget build(BuildContext context) => GridView.builder(
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.all(12),
        gridDelegate: _grid(context),
        itemCount: 6,
        itemBuilder: (_, __) => DecoratedBox(decoration: BoxDecoration(color: kPlaceholder, borderRadius: BorderRadius.circular(20))),
      );
}
