import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/market.dart';
import '../models/product.dart';
import '../theme.dart';
import '../widgets/app_states.dart';
import '../widgets/dept_face.dart';
import '../widgets/product_tile.dart';
import '../widgets/scroll_top_button.dart';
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
  String? _sub; // the chosen sub-section: filters the products below without leaving the page
  // the products under the sections: ALL of them, loaded page by page as the person scrolls (not just the first few)
  List<ProductCard> _items = [];
  int _page = 0;
  int _total = 0;
  bool _hasMore = true;
  bool _loadingProducts = false;
  bool _loadingMore = false;
  Object? _prodError;
  String? _prodDept; // the department the list on screen belongs to
  int _gen = 0; // bumps on every new department so a late answer for an old one is ignored
  final _scroll = ScrollController();
  bool _railOpen = true;
  final _subScroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
  }

  void _onScroll() {
    if (!_scroll.hasClients) return;
    if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 600) _loadProducts(_prodDept, more: true);
  }

  /// First page of a department (more: false) or the next page of the one on screen (more: true).
  Future<void> _loadProducts(String? dept, {bool more = false}) async {
    if (dept == null) return;
    if (more && (!_hasMore || _loadingMore || _loadingProducts || _prodDept != dept)) return;
    final gen = more ? _gen : ++_gen;
    final next = more ? _page + 1 : 1;
    if (!more) {
      setState(() {
        _prodDept = dept;
        _items = [];
        _page = 0;
        _total = 0;
        _hasMore = true;
        _prodError = null;
        _loadingProducts = true;
        _loadingMore = false;
      });
    } else {
      setState(() => _loadingMore = true);
    }
    try {
      final r = await context.read<Repository>().search(department: dept, page: next);
      if (!mounted || gen != _gen) return;
      setState(() {
        final seen = _items.map((e) => e.id).toSet();
        _items = [..._items, ...r.items.where((e) => !seen.contains(e.id))];
        _page = next;
        _total = r.total;
        _hasMore = next < r.pages;
        _loadingProducts = false;
        _loadingMore = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _prodError = e;
        _loadingProducts = false;
        _loadingMore = false;
      });
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _subScroll.dispose();
    super.dispose();
  }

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
      _prodDept = null;
    });
    await _future;
  }

  void _select(Department d) {
    if (_subScroll.hasClients) _subScroll.jumpTo(0);
    setState(() {
      _active = d.slug;
      _sub = null;
    });
    _loadProducts(d.slug);
  }

  /// Tap a sub-section to filter the products on this page; tap it again (or "الكل") to go back to the whole section.
  void _pickSub(String parent, Department? d) {
    setState(() {
      final same = d != null && d.slug == _sub;
      _sub = (d == null || same) ? null : d.slug;
    });
    _loadProducts(_sub ?? parent);
  }

  void _openDept(Department d) => Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => SearchScreen(title: d.name.pick(), department: d.slug)),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: kBg,
      floatingActionButton: ScrollTopButton(controller: _scroll, bottomInset: 84),
      floatingActionButtonLocation: FloatingActionButtonLocation.startFloat,
      appBar: tabAppBar(
        extra: [
          IconButton(
            tooltip: 'بحث',
            icon: const Icon(LucideIcons.search, color: kNavy),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SearchScreen(autofocus: true))),
          ),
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
          if (_prodDept == null) {
            _prodDept = active.slug; // claimed now so the build does not schedule it twice
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _loadProducts(active.slug);
            });
          }
          final subs = data.home.departments.where((d) => d.parent == active.slug && d.products > 0).toList();
          Department? chosen;
          for (final d in subs) {
            if (d.slug == _sub) chosen = d;
          }
          final rtl = Directionality.of(context) == TextDirection.rtl;
          return GestureDetector(
            behavior: HitTestBehavior.translucent,
            // drag the page toward the rail to fold it away, away from it to bring it back
            onHorizontalDragEnd: (e) {
              final v = e.primaryVelocity ?? 0;
              if (v.abs() < 250) return;
              final towardRail = rtl ? v > 0 : v < 0;
              if (towardRail && _railOpen) setState(() => _railOpen = false);
              if (!towardRail && !_railOpen) setState(() => _railOpen = true);
            },
            child: Stack(
              children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // the department rail
              AnimatedContainer(
                duration: const Duration(milliseconds: 240),
                curve: Curves.easeOutCubic,
                width: _railOpen ? 88 : 0,
                clipBehavior: Clip.hardEdge,
                decoration: BoxDecoration(color: Colors.white, border: Border(left: BorderSide(color: _railOpen ? kLine : Colors.transparent))),
                child: OverflowBox(
                  minWidth: 88,
                  maxWidth: 88,
                  alignment: AlignmentDirectional.centerStart,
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
              ),
              // the chosen department
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _reload,
                  child: ListView(
                    controller: _scroll,
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(14, 14, 14, 120),
                    children: [
                      Row(
                        children: [
                          InkWell(
                            onTap: () => setState(() => _railOpen = !_railOpen),
                            borderRadius: BorderRadius.circular(12),
                            child: Container(
                              width: 38,
                              height: 38,
                              margin: const EdgeInsetsDirectional.only(end: 10),
                              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: kLine)),
                              child: Icon(_railOpen ? Icons.menu_open_rounded : Icons.menu_rounded, size: 21, color: kNavy),
                            ),
                          ),
                          Expanded(child: Text(active.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: kNavy))),
                          const SizedBox(width: 8),
                          InkWell(
                            onTap: () => _openDept(chosen ?? active),
                            borderRadius: BorderRadius.circular(20),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                              decoration: BoxDecoration(color: kOrange, borderRadius: BorderRadius.circular(20)),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text('شوف الكل', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12.5)),
                                  SizedBox(width: 4),
                                  Icon(LucideIcons.chevronLeft, size: 14, color: Colors.white),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                      if (subs.isNotEmpty) ...[
                        const SizedBox(height: 18),
                        Row(
                          children: [
                            const Expanded(child: Text('الأقسام الفرعية', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: kMuted))),
                            if (subs.length > 2) ...[
                              const Text('اسحب للمزيد', style: TextStyle(fontSize: 11.5, color: kMuted)),
                              const SizedBox(width: 3),
                              const Icon(Icons.swipe_rounded, size: 16, color: kMuted),
                            ],
                          ],
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          height: 98,
                          child: ListenableBuilder(
                            listenable: _subScroll,
                            builder: (context, _) {
                              final has = _subScroll.hasClients && _subScroll.position.hasContentDimensions;
                              final off = has ? _subScroll.offset : 0.0;
                              final max = has ? _subScroll.position.maxScrollExtent : 1.0;
                              final arrows = subs.length > 2;
                              // a small round arrow beside the row (not over it), level with the pictures
                              Widget arrow(IconData icon, bool visible, double by) => SizedBox(
                                    width: visible ? 30 : 6, // an arrow that is not shown takes no room (it left a gap beside «الكل»)
                                    child: Align(
                                      alignment: Alignment.topCenter,
                                      child: Padding(
                                        padding: const EdgeInsets.only(top: 16),
                                        child: AnimatedOpacity(
                                          duration: const Duration(milliseconds: 150),
                                          opacity: visible ? 1 : 0,
                                          child: GestureDetector(
                                            behavior: HitTestBehavior.opaque,
                                            onTap: visible ? () => _subScroll.animateTo((off + by).clamp(0.0, max), duration: const Duration(milliseconds: 300), curve: Curves.easeOut) : null,
                                            child: Container(
                                              width: 28,
                                              height: 28,
                                              decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle, border: Border.all(color: kLine), boxShadow: const [BoxShadow(color: Color(0x1A03244D), blurRadius: 6, offset: Offset(0, 2))]),
                                              child: Icon(icon, size: 17, color: kNavy),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  );
                              return Row(
                                children: [
                                  if (arrows) arrow(LucideIcons.chevronRight, off > 4, -180),
                                  Expanded(
                                    child: ListView.separated(
                                  controller: _subScroll,
                                  scrollDirection: Axis.horizontal,
                                  itemCount: subs.length + 1,
                                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                                  itemBuilder: (context, i) {
                                    final Department? d = i == 0 ? null : subs[i - 1];
                                    final on = d == null ? chosen == null : chosen?.slug == d.slug;
                                    return InkWell(
                                      borderRadius: BorderRadius.circular(14),
                                      onTap: () => _pickSub(active.slug, d),
                                      child: SizedBox(
                                        width: 74,
                                        child: Column(
                                          children: [
                                            if (d == null)
                                              AnimatedContainer(
                                                duration: const Duration(milliseconds: 180),
                                                width: 62,
                                                height: 62,
                                                decoration: BoxDecoration(
                                                  shape: BoxShape.circle,
                                                  gradient: const LinearGradient(colors: [Color(0xFFEAF0F8), Color(0xFFFFF3EB)]),
                                                  border: Border.all(color: on ? kOrange : Colors.transparent, width: 2.5),
                                                ),
                                                child: const Icon(Icons.apps_rounded, size: 26, color: kNavy),
                                              )
                                            else
                                              DeptFace(department: d, cover: data.covers[d.slug], size: 62, selected: on),
                                            const SizedBox(height: 6),
                                            Text(
                                              d == null ? 'الكل' : d.name.pick(),
                                              maxLines: 2,
                                              overflow: TextOverflow.ellipsis,
                                              textAlign: TextAlign.center,
                                              style: TextStyle(fontSize: 11.5, height: 1.25, fontWeight: on ? FontWeight.w800 : FontWeight.w700, color: on ? const Color(0xFFB03A00) : kNavy),
                                            ),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                )
                                  ),
                                  if (arrows) arrow(LucideIcons.chevronLeft, !has || off < max - 4, 180),
                                ],
                              );
                            },
                          ),
                        ),
                      ],
                      const SizedBox(height: 22),
                      Text(chosen != null ? chosen.name.pick() : 'الأكثر طلباً في ${active.name.pick()}', style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w900, color: kNavy)),
                      const SizedBox(height: 12),
                      Builder(
                        builder: (context) {
                          if (_loadingProducts || (_prodDept != null && _items.isEmpty && _prodError == null && _page == 0)) {
                            return const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()));
                          }
                          if (_prodError != null && _items.isEmpty) {
                            return Padding(
                              padding: const EdgeInsets.symmetric(vertical: 24),
                              child: Column(
                                children: [
                                  Text(errorText(_prodError), textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontWeight: FontWeight.w600)),
                                  const SizedBox(height: 10),
                                  OutlinedButton(onPressed: () => _loadProducts(_prodDept), child: const Text('جرّب تاني')),
                                ],
                              ),
                            );
                          }
                          final items = _items;
                          if (items.isEmpty) {
                            return const Padding(
                              padding: EdgeInsets.symmetric(vertical: 28),
                              child: Center(child: Text('مفيش منتجات هنا دلوقتي', style: TextStyle(color: kMuted, fontWeight: FontWeight.w600))),
                            );
                          }
                          // two cards across on a phone, three on a wide screen; the card height follows its width
                          return Column(
                            children: [
                              if (_total > 0)
                                Align(
                                  alignment: AlignmentDirectional.centerStart,
                                  child: Padding(
                                    padding: const EdgeInsets.only(bottom: 10),
                                    child: Text('$_total منتج', style: const TextStyle(fontSize: 12.5, color: kMuted, fontWeight: FontWeight.w600)),
                                  ),
                                ),
                              LayoutBuilder(
                                builder: (context, box) {
                                  const gap = 10.0;
                                  final cols = box.maxWidth >= 540 ? 3 : 2;
                                  final w = (box.maxWidth - gap * (cols - 1)) / cols;
                                  return GridView.builder(
                                    shrinkWrap: true,
                                    physics: const NeverScrollableScrollPhysics(),
                                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                                      crossAxisCount: cols,
                                      mainAxisSpacing: gap,
                                      crossAxisSpacing: gap,
                                      mainAxisExtent: productTileHeight(context, w),
                                    ),
                                    itemCount: items.length,
                                    itemBuilder: (context, i) => ProductTile(
                                      product: items[i],
                                      onTap: () => openProduct(context, items[i]),
                                    ),
                                  );
                                },
                              ),
                              if (_loadingMore)
                                const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)))
                              else if (_hasMore)
                                Padding(
                                  padding: const EdgeInsets.only(top: 14),
                                  child: OutlinedButton(onPressed: () => _loadProducts(_prodDept, more: true), child: const Text('عرض المزيد')),
                                ),
                            ],
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
                // a small tab on the rail's edge: shows there is something to fold, tap or drag it
                AnimatedPositionedDirectional(
                  duration: const Duration(milliseconds: 240),
                  curve: Curves.easeOutCubic,
                  start: _railOpen ? 88 : 0,
                  top: 0,
                  bottom: 0,
                  child: Center(
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => setState(() => _railOpen = !_railOpen),
                      child: Container(
                        width: 20,
                        height: 62,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          border: Border.all(color: kLine),
                          borderRadius: const BorderRadiusDirectional.horizontal(end: Radius.circular(14)),
                          boxShadow: const [BoxShadow(color: Color(0x1A03244D), blurRadius: 8, offset: Offset(0, 2))],
                        ),
                        child: Icon(
                          (_railOpen == rtl) ? Icons.chevron_right_rounded : Icons.chevron_left_rounded,
                          size: 20,
                          color: kOrange,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

