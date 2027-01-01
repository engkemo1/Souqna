import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/product.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../util/format.dart';
import '../util/journey.dart';
import '../widgets/app_chrome.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';

typedef _Row = ({String title, String href, List<ProductCard> items});
typedef _Page = ({String name, String intro, List<int> budgets, List<_Row> rows});

/// «لبس رمضان» and «لبس العيد»: a budget first, then a row for each person or kind of clothes. The same rows as the website.
class OccasionScreen extends StatefulWidget {
  const OccasionScreen({super.key, required this.which});

  /// `ramadan` or `eid`.
  final String which;

  @override
  State<OccasionScreen> createState() => _OccasionScreenState();
}

class _OccasionScreenState extends State<OccasionScreen> {
  int _max = 0;
  _Page? _page;
  Object? _error;
  bool _busy = false;

  bool get _eid => widget.which == 'eid';

  @override
  void initState() {
    super.initState();
    Journey.page('/${widget.which}', _eid ? 'لبس العيد' : 'لبس رمضان');
    _load();
  }

  Future<void> _load() async {
    final max = _max;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final page = await context.read<Repository>().occasion(widget.which, max: max);
      if (mounted && max == _max) setState(() => _page = page);
    } catch (e) {
      if (mounted && max == _max) setState(() => _error = e);
    }
    if (mounted && max == _max) setState(() => _busy = false);
  }

  void _budget(int max) {
    _max = max;
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final page = _page;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: Text(_eid ? 'لبس العيد' : 'لبس رمضان'), actions: const [CartButton()]),
      body: page == null
          ? (_error != null ? ErrorView(message: errorText(_error), onRetry: _load) : const LoadingView())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.only(bottom: 32),
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(20),
                      child: AspectRatio(aspectRatio: 1376 / 768, child: Image.asset(_eid ? 'assets/brand/seasonal-eid.webp' : 'assets/brand/seasonal-ramadan.webp', fit: BoxFit.cover)),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                    child: Text(page.intro, style: const TextStyle(color: kMuted, height: 1.7)),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('ميزانيتك للقطعة؟', style: TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 8,
                          children: [
                            for (final b in [0, ...page.budgets]) ChoiceChip(label: Text(b == 0 ? 'كله' : 'لحد ${formatEgp(b)}'), selected: _max == b, onSelected: (_) => _budget(b)),
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (_busy) const Padding(padding: EdgeInsets.fromLTRB(16, 12, 16, 0), child: LinearProgressIndicator(minHeight: 3)),
                  if (_error != null)
                    Padding(padding: const EdgeInsets.only(top: 20), child: ErrorView(message: errorText(_error), onRetry: _load))
                  else if (page.rows.isEmpty)
                    EmptyState(icon: Icons.search_off_rounded, title: 'مفيش قطع في الميزانية دي دلوقتي', actionLabel: 'شوف كل الأسعار', onAction: () => _budget(0))
                  else
                    for (final r in page.rows) ..._row(r),
                ],
              ),
            ),
    );
  }

  List<Widget> _row(_Row r) => [
        SectionHeader(title: r.title, onSeeAll: () => openAppLink(context, r.href)),
        SizedBox(
          height: productTileHeight(context, 150),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: r.items.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (context, i) => SizedBox(width: 150, child: ProductTile(product: r.items[i], onTap: () => openProduct(context, r.items[i]))),
          ),
        ),
      ];
}
