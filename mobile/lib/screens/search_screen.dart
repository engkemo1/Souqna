import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/product_tile.dart';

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

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _fetch(reset: true);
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

  void _submit(String value) {
    final term = value.trim();
    if (term == _query && _items.isNotEmpty) return;
    _query = term;
    _fetch(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.title ?? (widget.sale ? 'العروض' : 'البحث');
    return Scaffold(
      appBar: AppBar(title: Text(title), actions: const [CartButton()]),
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
              decoration: InputDecoration(
                hintText: 'ابحث عن منتج أو محل',
                prefixIcon: const Icon(Icons.search, color: kMuted),
                suffixIcon: _search.text.isEmpty
                    ? null
                    : IconButton(
                        icon: const Icon(Icons.close, size: 20),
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
                  _loading ? '' : '$_total منتج',
                  style: const TextStyle(color: kMuted, fontSize: 13),
                ),
                const Spacer(),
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

  Widget _body() {
    if (_loading && _items.isEmpty) return const LoadingView();
    if (_error != null && _items.isEmpty) {
      return ErrorView(message: _error!, onRetry: () => _fetch(reset: true));
    }
    if (_items.isEmpty) {
      return const EmptyView(message: 'مفيش منتجات مطابقة', icon: Icons.search_off);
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
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 14,
                crossAxisSpacing: 12,
                childAspectRatio: 0.52,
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
