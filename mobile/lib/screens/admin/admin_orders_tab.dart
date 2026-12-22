import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/admin_repository.dart';
import '../../widgets/app_states.dart';
import 'admin_order_sheet.dart';

/// Every order on the platform: status filter, search by number / name / phone, load more.
class AdminOrdersTab extends StatefulWidget {
  const AdminOrdersTab({super.key});

  @override
  State<AdminOrdersTab> createState() => _AdminOrdersTabState();
}

class _AdminOrdersTabState extends State<AdminOrdersTab> {
  final _items = <AdminOrder>[];
  final _search = TextEditingController();
  Map<String, int> _counts = {};
  String _status = 'all';
  String _term = '';
  int _page = 0;
  int _pages = 1;
  int _gen = 0; // a newer request makes older answers irrelevant
  bool _loading = false;
  Object? _error;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _load(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load({bool reset = false}) async {
    if (!reset && _loading) return;
    final gen = ++_gen;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _items.clear();
        _page = 0;
        _pages = 1;
      }
    });
    try {
      final result = await context
          .read<AdminRepository>()
          .orders(status: _status, term: _term, page: reset ? 1 : _page + 1);
      if (!mounted || gen != _gen) return;
      setState(() {
        _items.addAll(result.items);
        _counts = result.counts;
        _page = result.page;
        _pages = result.pages;
        _loading = false;
      });
    } catch (e) {
      if (!mounted || gen != _gen) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  Future<void> _export(int days) async {
    try {
      final bytes = await context.read<AdminRepository>().exportCsv('orders', days);
      await Share.shareXFiles(
        [XFile.fromData(Uint8List.fromList(bytes), mimeType: 'text/csv', name: 'twist-orders.csv')],
        fileNameOverrides: ['twist-orders-${days}d.csv'],
      );
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  void _onSearch(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), () {
      _term = value.trim();
      _load(reset: true);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
          child: Row(children: [
            Expanded(
              child: TextField(
                controller: _search,
                onChanged: _onSearch,
                decoration: const InputDecoration(
                  hintText: 'رقم الطلب أو اسم العميل أو الموبايل',
                  prefixIcon: Icon(Icons.search),
                ),
              ),
            ),
            PopupMenuButton<int>(
              tooltip: 'تصدير الطلبات CSV',
              icon: const Icon(Icons.ios_share_rounded),
              onSelected: _export,
              itemBuilder: (_) => const [
                PopupMenuItem(value: 7, child: Text('تصدير آخر 7 أيام')),
                PopupMenuItem(value: 30, child: Text('تصدير آخر 30 يوم')),
                PopupMenuItem(value: 90, child: Text('تصدير آخر 90 يوم')),
              ],
            ),
          ]),
        ),
        SizedBox(
          height: 48,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 8),
            children: [
              for (final entry in adminStatusLabels.entries)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
                  child: ChoiceChip(
                    label: Text(
                      _counts.containsKey(entry.key)
                          ? '${entry.value} (${_counts[entry.key]})'
                          : entry.value,
                    ),
                    selected: _status == entry.key,
                    onSelected: (_) {
                      _status = entry.key;
                      _load(reset: true);
                    },
                  ),
                ),
            ],
          ),
        ),
        Expanded(child: RefreshIndicator(onRefresh: () => _load(reset: true), child: _list())),
      ],
    );
  }

  Widget _list() {
    if (_items.isEmpty) {
      if (_loading) return scrollableState(context, const LoadingView());
      if (_error != null) {
        return scrollableState(
          context,
          ErrorView(message: errorText(_error), onRetry: () => _load(reset: true)),
        );
      }
      return scrollableState(context, const EmptyView(message: 'مفيش طلبات بالفلتر ده.', icon: Icons.receipt_long_outlined));
    }
    final more = _page < _pages;
    return ListView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      itemCount: _items.length + 1,
      itemBuilder: (context, i) {
        if (i < _items.length) return AdminOrderTile(order: _items[i]);
        if (_loading) {
          return const Padding(padding: EdgeInsets.all(16), child: LoadingView());
        }
        if (_error != null) {
          return Padding(
            padding: const EdgeInsets.all(8),
            child: ErrorView(message: errorText(_error), onRetry: _load),
          );
        }
        return more
            ? Padding(
                padding: const EdgeInsets.all(12),
                child: OutlinedButton(onPressed: _load, child: const Text('عرض المزيد')),
              )
            : const SizedBox(height: 16);
      },
    );
  }
}
