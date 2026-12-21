import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/net_image.dart';
import 'add_product_screen.dart';
import 'edit_product_screen.dart';

const _filters = <(String, String, String?)>[
  ('all', 'الكل', null),
  ('active', 'ظاهر', null),
  ('draft', 'مخفي', null),
  ('low', 'مخزون قليل', 'low'),
  ('out', 'خلصان', 'out'),
];

/// The shop's products: search, filter, and quick edit of price, stock and visibility.
class ProductsTab extends StatefulWidget {
  const ProductsTab({super.key});

  @override
  State<ProductsTab> createState() => _ProductsTabState();
}

class _ProductsTabState extends State<ProductsTab> {
  final _scroll = ScrollController();
  final _search = TextEditingController();
  final List<OwnerProduct> _items = [];
  Map<String, int> _counts = {};
  String _filter = 'all';
  String _term = '';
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
      Positioned(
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
          return _ProductRow(product: _items[i], onTap: () => _edit(_items[i]));
        },
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  const _ProductRow({required this.product, required this.onTap});

  final OwnerProduct product;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = product;
    final out = p.trackStock && p.stock <= 0;
    final low = p.trackStock && p.stock > 0 && p.stockStatus == 'low';
    return Container(
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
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
                      ],
                    ),
                  ],
                ),
              ),
              const Icon(Icons.edit_outlined, color: kMuted, size: 20),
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
