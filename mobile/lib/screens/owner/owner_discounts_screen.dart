import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner_catalog.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/net_image.dart';

/// Put a discount on several products at once, or take it off. Pick products, pick a percentage, done.
class OwnerDiscountsScreen extends StatefulWidget {
  const OwnerDiscountsScreen({super.key});

  @override
  State<OwnerDiscountsScreen> createState() => _OwnerDiscountsScreenState();
}

class _OwnerDiscountsScreenState extends State<OwnerDiscountsScreen> {
  final List<OwnerProduct> _items = [];
  final Set<int> _picked = {};
  bool _loading = true;
  bool _busy = false;
  Object? _error;
  int _percent = 20;
  int? _days = 7;
  String _q = '';
  bool _onlyDiscounted = false;

  bool _hasSale(OwnerProduct p) => p.compareAt != null && p.compareAt! > p.price;
  List<OwnerProduct> get _shown => _items.where((p) => (!_onlyDiscounted || _hasSale(p)) && (_q.isEmpty || p.name.pick().contains(_q))).toList();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final repo = context.read<Repository>();
      final all = <OwnerProduct>[];
      var page = 1;
      while (page <= 8) {
        final r = await repo.ownerProducts(status: 'active', page: page);
        all.addAll(r.items);
        if (page >= r.pages) break;
        page++;
      }
      _items
        ..clear()
        ..addAll(all);
    } catch (e) {
      _error = e;
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _apply(bool clear) async {
    if (_picked.isEmpty) return;
    setState(() => _busy = true);
    try {
      final n = await context.read<Repository>().bulkDiscount(_picked.toList(), percent: clear ? null : _percent, days: _days);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(clear ? 'اتشال الخصم من $n منتج' : 'اتطبّق خصم $_percent٪ على $n منتج')));
      _picked.clear();
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = _shown;
    final allPicked = list.isNotEmpty && list.every((e) => _picked.contains(e.id));
    return Scaffold(
      backgroundColor: kBg,
      appBar: navyAppBar(title: 'خصومات على المنتجات'),
      body: _loading
          ? const LoadingView()
          : _error != null
              ? ErrorView(message: errorText(_error), onRetry: _load)
              : Column(children: [
                  Container(
                    color: Colors.white,
                    padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('نسبة الخصم', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                      const SizedBox(height: 6),
                      Wrap(spacing: 8, children: [
                        for (final p in [10, 20, 30, 40, 50])
                          ChoiceChip(label: Text('$p٪'), selected: _percent == p, onSelected: (_) => setState(() => _percent = p)),
                      ]),
                      const SizedBox(height: 8),
                      const Text('مدة الخصم', style: TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                      const SizedBox(height: 6),
                      Wrap(spacing: 8, children: [
                        for (final d in [1, 3, 7, 14])
                          ChoiceChip(label: Text(d == 1 ? 'يوم' : '$d أيام'), selected: _days == d, onSelected: (_) => setState(() => _days = d)),
                        ChoiceChip(label: const Text('من غير نهاية'), selected: _days == null, onSelected: (_) => setState(() => _days = null)),
                      ]),
                    ]),
                  ),
                  Container(
                    color: Colors.white,
                    padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
                    child: Row(children: [
                      Expanded(
                        child: TextField(
                          onChanged: (v) => setState(() => _q = v.trim()),
                          decoration: InputDecoration(isDense: true, hintText: 'دوّر على منتج', prefixIcon: const Icon(Icons.search_rounded), border: OutlineInputBorder(borderRadius: BorderRadius.circular(14))),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilterChip(label: const Text('عليها خصم'), selected: _onlyDiscounted, onSelected: (v) => setState(() => _onlyDiscounted = v)),
                    ]),
                  ),
                  CheckboxListTile(
                    value: allPicked,
                    activeColor: kOrange,
                    title: Text('اختار الكل (${list.length})', style: const TextStyle(fontWeight: FontWeight.w700)),
                    onChanged: (v) => setState(() {
                      if (v == true) {
                        _picked.addAll(list.map((e) => e.id));
                      } else {
                        _picked.removeAll(list.map((e) => e.id));
                      }
                    }),
                  ),
                  const Divider(height: 1),
                  Expanded(
                    child: ListView.builder(
                      padding: const EdgeInsets.only(bottom: 130),
                      itemCount: list.length,
                      itemBuilder: (context, i) {
                        final p = list[i];
                        return CheckboxListTile(
                          value: _picked.contains(p.id),
                          activeColor: kOrange,
                          secondary: ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 46, height: 56, child: NetImage(url: p.image?.url(preferred: 'thumb')))),
                          title: Text(p.name.pick(), maxLines: 1, overflow: TextOverflow.ellipsis),
                          subtitle: Text(_hasSale(p) ? '${formatEgp(p.price)} (بدل ${formatEgp(p.compareAt!)}) · عليه خصم' : '${formatEgp(p.price)}  ←  ${formatEgp((p.price * (100 - _percent) / 100).roundToDouble())} بعد خصم $_percent٪'),
                          onChanged: (v) => setState(() => v == true ? _picked.add(p.id) : _picked.remove(p.id)),
                        );
                      },
                    ),
                  ),
                ]),
      bottomNavigationBar: _picked.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
                child: Row(children: [
                  Expanded(flex: 2, child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: _busy ? null : () => _apply(false), child: Text('خصم $_percent٪ على ${_picked.length}'))),
                  const SizedBox(width: 10),
                  Expanded(child: OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: _busy ? null : () => _apply(true), child: const Text('شيل الخصم'))),
                ]),
              ),
            ),
    );
  }
}
