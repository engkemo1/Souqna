import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/product.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/brand.dart';
import '../widgets/cart_button.dart';
import '../widgets/dept_face.dart';
import '../widgets/product_tile.dart';
import '../widgets/section_header.dart';
import 'search_screen.dart';

class _Data {
  const _Data(this.home, this.covers);

  final MarketHome home;
  final Map<String, String> covers;
}

/// "الأقسام": pick a main section, see its sub-sections as round pictures, then a taste of its products
/// (same flow as the website's sections page).
class DepartmentsScreen extends StatefulWidget {
  const DepartmentsScreen({super.key});

  @override
  State<DepartmentsScreen> createState() => _DepartmentsScreenState();
}

class _DepartmentsScreenState extends State<DepartmentsScreen> {
  late Future<_Data> _future = _load();
  String? _active;
  Future<ProductPage>? _products;

  Future<_Data> _load() async {
    final repo = context.read<Repository>();
    final home = await repo.marketHome();
    Map<String, String> covers = const {};
    try {
      covers = await repo.departmentCovers();
    } catch (_) {
      // Pictures are optional: icons are shown instead.
    }
    return _Data(home, covers);
  }

  Future<void> _reload() async {
    setState(() {
      _future = _load();
      _products = null;
    });
    await _future;
  }

  void _select(Department d) {
    setState(() {
      _active = d.slug;
      _products = context.read<Repository>().search(department: d.slug);
    });
  }

  void _openDept(Department d) => Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => SearchScreen(title: d.name.pick(), department: d.slug)),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('الأقسام'),
        leading: const Padding(padding: EdgeInsets.all(10), child: BrandMark()),
        actions: const [CartButton()],
      ),
      body: FutureBuilder<_Data>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _reload);
          final data = snap.data!;
          final mains = data.home.topDepartments;
          if (mains.isEmpty) {
            return const EmptyView(message: 'مفيش أقسام دلوقتي', icon: Icons.grid_view_outlined);
          }
          final active = mains.firstWhere((d) => d.slug == _active, orElse: () => mains.first);
          _products ??= context.read<Repository>().search(department: active.slug);
          final subs = data.home.departments.where((d) => d.parent == active.slug && d.products > 0).toList();
          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                Container(
                  color: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: SizedBox(
                    height: 96,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      itemCount: mains.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 12),
                      itemBuilder: (context, i) {
                        final d = mains[i];
                        final on = d.slug == active.slug;
                        return InkWell(
                          borderRadius: BorderRadius.circular(16),
                          onTap: () => _select(d),
                          child: SizedBox(
                            width: 74,
                            child: Column(
                              children: [
                                DeptFace(department: d, cover: data.covers[d.slug], size: 66, selected: on),
                                const SizedBox(height: 4),
                                Text(
                                  d.name.pick(),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: on ? FontWeight.w800 : FontWeight.w600,
                                    color: on ? kOrangeInk : kNavy,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ),
                Container(
                  margin: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: kLine),
                  ),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'أقسام ${active.name.pick()}',
                              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy),
                            ),
                          ),
                          TextButton(onPressed: () => _openDept(active), child: const Text('شوف الكل')),
                        ],
                      ),
                      const SizedBox(height: 6),
                      GridView.count(
                        crossAxisCount: 4,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        mainAxisSpacing: 14,
                        crossAxisSpacing: 6,
                        childAspectRatio: 0.78,
                        children: [
                          _AllTile(onTap: () => _openDept(active)),
                          for (final c in subs)
                            InkWell(
                              borderRadius: BorderRadius.circular(14),
                              onTap: () => _openDept(c),
                              child: Column(
                                children: [
                                  DeptFace(department: c, cover: data.covers[c.slug], size: 62),
                                  const SizedBox(height: 4),
                                  Text(
                                    c.name.pick(),
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, height: 1.25, color: kNavy),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                SectionHeader(title: 'من ${active.name.pick()}', onSeeAll: () => _openDept(active)),
                FutureBuilder<ProductPage>(
                  future: _products,
                  builder: (context, ps) {
                    if (ps.connectionState != ConnectionState.done) {
                      return const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()));
                    }
                    final items = (ps.data?.items ?? const <ProductCard>[]).take(8).toList();
                    if (items.isEmpty) return const SizedBox.shrink();
                    return GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(12, 0, 12, 24),
                      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 2,
                        mainAxisSpacing: 14,
                        crossAxisSpacing: 12,
                        childAspectRatio: 0.52,
                      ),
                      itemCount: items.length,
                      itemBuilder: (context, i) => ProductTile(
                        product: items[i],
                        onTap: () => openProduct(context, items[i]),
                      ),
                    );
                  },
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _AllTile extends StatelessWidget {
  const _AllTile({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: const Column(
        children: [
          SizedBox(
            width: 62,
            height: 62,
            child: DecoratedBox(
              decoration: BoxDecoration(color: kNavy, shape: BoxShape.circle),
              child: Icon(Icons.grid_view_rounded, color: Colors.white, size: 26),
            ),
          ),
          SizedBox(height: 4),
          Text('الكل', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: kNavy)),
        ],
      ),
    );
  }
}
