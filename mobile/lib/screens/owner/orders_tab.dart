import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/order.dart';
import '../../models/owner.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_tile.dart';
import 'order_detail_screen.dart';

const _filters = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

/// Owner order list with status filters, pull-to-refresh and endless paging.
class OrdersTab extends StatefulWidget {
  const OrdersTab({super.key});

  @override
  State<OrdersTab> createState() => _OrdersTabState();
}

class _OrdersTabState extends State<OrdersTab> {
  final _scroll = ScrollController();
  final List<OwnerOrderCard> _items = [];
  Map<String, int> _counts = {};
  String _status = 'all';
  String _term = '';
  Timer? _debounce;
  int _page = 0;
  int _pages = 1;
  bool _loading = true;
  bool _loadingMore = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    _fetch(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scroll.hasClients) return;
    if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 300) {
      _fetch(reset: false);
    }
  }

  Future<void> _fetch({required bool reset}) async {
    if (!reset && (_loadingMore || _loading || _page >= _pages)) return;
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
      final OwnerOrdersPage result = await context
          .read<Repository>()
          .ownerOrders(status: _status, term: _term, page: nextPage);
      if (!mounted) return;
      setState(() {
        if (reset) _items.clear();
        _items.addAll(result.items);
        _page = result.page;
        _pages = result.pages;
        _counts = result.counts;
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

  void _setStatus(String status) {
    if (status == _status) return;
    setState(() => _status = status);
    _fetch(reset: true);
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), () {
      _term = v.trim();
      _fetch(reset: true);
    });
  }

  String _filterLabel(String key) {
    if (key == 'all') return 'الكل';
    return statusLabel(key);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          child: TextField(
            onChanged: _onSearch,
            decoration: const InputDecoration(hintText: 'رقم الطلب أو اسم العميل أو الموبايل', prefixIcon: Icon(Icons.search)),
          ),
        ),
        SizedBox(
          height: 52,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            children: [
              for (final key in _filters)
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: ChoiceChip(
                    label: Text('${_filterLabel(key)} (${_counts[key] ?? 0})'),
                    selected: _status == key,
                    onSelected: (_) => _setStatus(key),
                    selectedColor: kInk,
                    labelStyle: TextStyle(color: _status == key ? Colors.white : kInk),
                    backgroundColor: Colors.white,
                    side: BorderSide.none,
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
    if (_error != null && _items.isEmpty) {
      return ErrorView(message: _error!, onRetry: () => _fetch(reset: true));
    }
    if (_items.isEmpty) {
      return EmptyView(message: _term.isEmpty ? 'مفيش طلبات في الحالة دي' : 'مفيش طلبات بالبحث ده', icon: Icons.receipt_long_outlined);
    }
    return RefreshIndicator(
      onRefresh: () => _fetch(reset: true),
      child: ListView.separated(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
        itemCount: _items.length + (_loadingMore ? 1 : 0),
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          if (i >= _items.length) {
            return const Padding(
              padding: EdgeInsets.all(12),
              child: Center(child: CircularProgressIndicator()),
            );
          }
          final order = _items[i];
          return OrderTile(order: order, onTap: () => _open(order));
        },
      ),
    );
  }

  Future<void> _open(OwnerOrderCard order) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: order.id)),
    );
    if (changed == true) await _fetch(reset: true);
  }
}
