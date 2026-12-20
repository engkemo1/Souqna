import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../models/store.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/product_tile.dart';
import 'product_screen.dart';

const _sortLabels = <String, String>{
  'featured': 'الأكثر ملاءمة',
  'newest': 'الأحدث',
  'best': 'الأكثر مبيعاً',
  'price_asc': 'السعر: من الأقل',
  'price_desc': 'السعر: من الأعلى',
};

/// One shop: search, category chips, sort, and an endless product grid.
class StoreScreen extends StatefulWidget {
  const StoreScreen({super.key, required this.slug, this.fallbackName = ''});

  final String slug;
  final String fallbackName;

  @override
  State<StoreScreen> createState() => _StoreScreenState();
}

class _StoreScreenState extends State<StoreScreen> {
  final _scroll = ScrollController();
  final _search = TextEditingController();
  final List<ProductCard> _items = [];

  StoreHome? _home;
  String? _error;
  bool _loading = true;
  bool _loadingMore = false;
  bool _hasMore = true;
  int _page = 0;
  String? _category;
  String _sort = 'featured';
  String _query = '';

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _bootstrap();
  }

  @override
  void dispose() {
    _scroll.dispose();
    _search.dispose();
    super.dispose();
  }

  Repository get _repo => context.read<Repository>();

  Future<void> _bootstrap() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final home = await _repo.storeHome(widget.slug);
      if (!mounted) return;
      _home = home;
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = errorText(e);
      });
      return;
    }
    await _fetch(reset: true);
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
      final result = await _repo.products(
        widget.slug,
        page: nextPage,
        sort: _sort,
        category: _category,
        search: _query,
      );
      if (!mounted) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(result.items);
        _page = nextPage;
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

  void _setCategory(String? slug) {
    setState(() => _category = slug);
    _fetch(reset: true);
  }

  void _setSort(String sort) {
    setState(() => _sort = sort);
    _fetch(reset: true);
  }

  void _submitSearch(String value) {
    final term = value.trim();
    if (term == _query) return;
    setState(() => _query = term);
    _fetch(reset: true);
  }

  void _openProduct(ProductCard product) {
    final home = _home;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ProductScreen(
          storeSlug: widget.slug,
          storeName: home?.store.name.pick() ?? widget.fallbackName,
          productSlug: product.slug,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _home?.store.name.pick() ?? widget.fallbackName;
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: const [CartButton()]),
      body: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading && _items.isEmpty && _error == null) return const LoadingView();
    if (_error != null && _items.isEmpty) {
      return ErrorView(message: _error!, onRetry: _bootstrap);
    }
    final categories = _home?.categories ?? const <StoreCategory>[];
    return RefreshIndicator(
      onRefresh: () => _fetch(reset: true),
      child: CustomScrollView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
              child: TextField(
                controller: _search,
                textInputAction: TextInputAction.search,
                onSubmitted: _submitSearch,
                decoration: const InputDecoration(
                  hintText: 'ابحث في المحل',
                  prefixIcon: Icon(Icons.search),
                ),
              ),
            ),
          ),
          if (categories.isNotEmpty)
            SliverToBoxAdapter(
              child: SizedBox(
                height: 52,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  children: [
                    _chip('الكل', _category == null, () => _setCategory(null)),
                    for (final c in categories)
                      _chip(
                        '${c.name.pick()} (${c.count})',
                        _category == c.slug,
                        () => _setCategory(c.slug),
                      ),
                  ],
                ),
              ),
            ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              child: Row(
                children: [
                  const Text('ترتيب:', style: TextStyle(color: kMuted)),
                  const SizedBox(width: 8),
                  DropdownButton<String>(
                    value: _sort,
                    underline: const SizedBox.shrink(),
                    items: [
                      for (final entry in _sortLabels.entries)
                        DropdownMenuItem(value: entry.key, child: Text(entry.value)),
                    ],
                    onChanged: (value) {
                      if (value != null) _setSort(value);
                    },
                  ),
                ],
              ),
            ),
          ),
          if (_items.isEmpty)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: EmptyView(message: 'مفيش منتجات مطابقة', icon: Icons.search_off),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.all(12),
              sliver: SliverGrid(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 14,
                  crossAxisSpacing: 12,
                  childAspectRatio: 0.54,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, i) => ProductTile(
                    product: _items[i],
                    onTap: () => _openProduct(_items[i]),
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

  Widget _chip(String label, bool selected, VoidCallback onTap) {
    return Padding(
      padding: const EdgeInsets.only(left: 8),
      child: ChoiceChip(
        label: Text(label),
        selected: selected,
        onSelected: (_) => onTap(),
        selectedColor: kInk,
        labelStyle: TextStyle(color: selected ? Colors.white : kInk),
        backgroundColor: Colors.white,
        side: BorderSide.none,
      ),
    );
  }
}
