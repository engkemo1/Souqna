import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/product.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/cart_button.dart';
import '../widgets/dept_face.dart';
import '../widgets/product_tile.dart';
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
      backgroundColor: kBg,
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('الأقسام'),
        actions: [
          IconButton(
            tooltip: 'بحث',
            icon: const Icon(LucideIcons.search, color: kNavy),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SearchScreen(autofocus: true))),
          ),
          const CartButton(),
          const SizedBox(width: 6),
        ],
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
          return Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // the department rail
              Container(
                width: 88,
                decoration: const BoxDecoration(color: Colors.white, border: Border(left: BorderSide(color: kLine))),
                child: ListView.builder(
                  padding: const EdgeInsets.only(top: 8, bottom: 120),
                  itemCount: mains.length,
                  itemBuilder: (context, i) {
                    final d = mains[i];
                    final on = d.slug == active.slug;
                    return InkWell(
                      onTap: () => _select(d),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        decoration: BoxDecoration(
                          color: on ? const Color(0xFFFFF4EC) : Colors.transparent,
                          border: Border(right: BorderSide(color: on ? kOrange : Colors.transparent, width: 4)),
                        ),
                        child: Column(
                          children: [
                            DeptFace(department: d, cover: data.covers[d.slug], size: 52, selected: on),
                            const SizedBox(height: 5),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 4),
                              child: Text(
                                d.name.pick(),
                                maxLines: 2,
                                textAlign: TextAlign.center,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 11.5, height: 1.25, fontWeight: on ? FontWeight.w800 : FontWeight.w600, color: on ? const Color(0xFFB03A00) : kNavy),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
              // the chosen department
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _reload,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 12, 12, 120),
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(active.name.pick(), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: kNavy))),
                          InkWell(
                            onTap: () => _openDept(active),
                            borderRadius: BorderRadius.circular(20),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                              decoration: BoxDecoration(color: kNavy, borderRadius: BorderRadius.circular(20)),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text('شوف الكل', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 12)),
                                  SizedBox(width: 4),
                                  Icon(LucideIcons.chevronLeft, size: 14, color: Colors.white),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                      if (subs.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
                          child: GridView.count(
                            crossAxisCount: 3,
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            mainAxisSpacing: 10,
                            crossAxisSpacing: 4,
                            childAspectRatio: 0.82,
                            children: [
                              for (final c in subs)
                                InkWell(
                                  borderRadius: BorderRadius.circular(14),
                                  onTap: () => _openDept(c),
                                  child: Column(
                                    children: [
                                      DeptFace(department: c, cover: data.covers[c.slug], size: 56),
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
                        ),
                      ],
                      const SizedBox(height: 16),
                      Text('الأكثر طلباً في ${active.name.pick()}', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: kNavy)),
                      const SizedBox(height: 10),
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
                            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 2,
                              mainAxisSpacing: 12,
                              crossAxisSpacing: 10,
                              childAspectRatio: 0.54,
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
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

