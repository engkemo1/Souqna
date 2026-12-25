import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../data/repository.dart';
import '../../models/order.dart';
import '../../models/owner.dart';
import '../../state/session.dart';
import '../../theme.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_tile.dart';
import 'order_detail_screen.dart';

const _filters = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

/// Owner order list with status filters, pull-to-refresh and endless paging.
class OrdersTab extends StatefulWidget {
  const OrdersTab({super.key, this.initial = 'all'});

  /// The filter it opens on: a status, or 'late'.
  final String initial;

  @override
  State<OrdersTab> createState() => _OrdersTabState();
}

class _OrdersTabState extends State<OrdersTab> {
  final _scroll = ScrollController();
  final List<OwnerOrderCard> _items = [];
  Map<String, int> _counts = {};
  late String _status = widget.initial;
  String _period = 'all';
  String _delivery = '';
  final _sel = <int>{};
  bool _busy = false;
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
          .ownerOrders(status: _status, term: _term, page: nextPage, from: _day(_periods[_period]!.$2), to: _day(_periods[_period]!.$3), delivery: _delivery);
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

  static const _periods = <String, (String, int?, int?)>{
    'all': ('كل الأيام', null, null),
    'today': ('النهاردة', 0, 0),
    'yesterday': ('امبارح', 1, 1),
    'week': ('آخر 7 أيام', 6, 0),
    'month': ('آخر 30 يوم', 29, 0),
  };
  static const _deliveries = {'': 'كل التوصيل', 'platform': 'توصيل تويست', 'store': 'توصيل المحل', 'pickup': 'قياس في المحل'};

  /// Cairo day [back] days ago, as the server filters it.
  String? _day(int? back) => back == null ? null : DateTime.now().toUtc().add(const Duration(hours: 3)).subtract(Duration(days: back)).toIso8601String().substring(0, 10);

  static const _reasons = {'invalid_transition': 'حالته اتغيّرت', 'platform_delivers': 'تويست هي اللي بتوصّله', 'swap_open': 'مستني العميل يختار بديل'};

  void _pick(int id) => setState(() => _sel.contains(id) ? _sel.remove(id) : _sel.add(id));

  /// Every order goes to ITS next step, so orders in different states can move together.
  Future<void> _move(List<OwnerOrderCard> orders) async {
    final movable = orders.where((o) => o.next != null).toList();
    if (movable.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('الطلبات دي مالهاش خطوة عندك دلوقتي.')));
      return;
    }
    final steps = <String, int>{};
    for (final o in movable) {
      steps[nextStepLabel(o)] = (steps[nextStepLabel(o)] ?? 0) + 1;
    }
    final one = movable.length == 1 && orders.length == 1;
    final rest = orders.length - movable.length;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text(one ? '${nextStepLabel(movable.first)}؟' : 'انقل كل طلب لخطوته الجاية؟'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (one) Text('طلب ${movable.first.number} · ${movable.first.customer}') else for (final e in steps.entries) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('${e.key}: ${e.value}')),
          if (rest > 0) Text('$rest طلب مالهمش خطوة عندك وهيفضلوا زي ما هما.', style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 6),
          Text(one ? 'العميل هيوصله إشعار.' : 'كل عميل هيوصله إشعار بحالة طلبه.', style: const TextStyle(color: kMuted, fontSize: 12.5)),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => Navigator.pop(d, true), child: const Text('أيوه'))],
      ),
    );
    if (ok != true || !mounted) return;
    final repo = context.read<Repository>();
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    var done = 0;
    final skipped = <String>[];
    try {
      final groups = <String, List<int>>{};
      for (final o in movable) {
        groups.putIfAbsent(o.next!, () => []).add(o.id);
      }
      for (final g in groups.entries) {
        for (var i = 0; i < g.value.length; i += 50) {
          final r = await repo.bulkOrderStatus(g.value.skip(i).take(50).toList(), g.key);
          done += r['done'] is num ? (r['done'] as num).toInt() : 0;
          for (final x in (r['skipped'] is List ? r['skipped'] as List : const []).whereType<Map>()) {
            skipped.add('${x['number'] ?? ''}: ${_reasons[x['reason']] ?? 'مش متاح دلوقتي'}');
          }
        }
      }
      messenger.showSnackBar(SnackBar(content: Text([if (done > 0) 'اتحرّك $done طلب', if (skipped.isNotEmpty) 'متحرّكش ${skipped.length}. ${skipped.take(3).join(' · ')}'].join(' · '))));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _sel.clear();
    });
    await _fetch(reset: true);
  }

  Future<void> _export() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final from = _day(_periods[_period]!.$2);
      final to = _day(_periods[_period]!.$3);
      final f = await context.read<Repository>().ownerExport('/owner/orders/export', {if (_status != 'all' && _status != 'late') 'status': _status, if (from != null) 'from': from, if (to != null) 'to': to});
      await Share.shareXFiles([XFile.fromData(Uint8List.fromList(utf8.encode(f.csv)), mimeType: 'text/csv', name: f.name)], text: '${f.rows} طلب');
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    }
  }

  void _setStatus(String status) {
    if (status == _status) return;
    setState(() {
      _status = status;
      _sel.clear();
    });
    _fetch(reset: true);
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), () {
      _term = v.trim();
      _fetch(reset: true);
    });
  }

  Widget _filterChip(String key) {
    final on = _status == key;
    final st = key == 'late' ? (ink: kSale, tint: const Color(0xFFFDE8E8), icon: Icons.schedule_rounded) : orderStatusStyle(key);
    final color = key == 'all' ? kNavy : st.ink;
    return GestureDetector(
      onTap: () => _setStatus(key),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(color: on ? color : Colors.white, borderRadius: BorderRadius.circular(22), border: Border.all(color: on ? color : kLine)),
        child: Row(children: [
          Icon(key == 'all' ? Icons.apps_rounded : st.icon, size: 16, color: on ? Colors.white : color),
          const SizedBox(width: 6),
          Text(_filterLabel(key), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: on ? Colors.white : kNavy)),
          const SizedBox(width: 6),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
            decoration: BoxDecoration(color: on ? const Color(0x33FFFFFF) : (key == 'all' ? kSurface : st.tint), borderRadius: BorderRadius.circular(12)),
            child: Text('${_counts[key] ?? 0}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 11.5, color: on ? Colors.white : color)),
          ),
        ]),
      ),
    );
  }

  String _filterLabel(String key) {
    if (key == 'all') return 'الكل';
    if (key == 'late') return 'متأخرة';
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
              for (final key in [if ((_counts['late'] ?? 0) > 0 || _status == 'late') 'late', ..._filters])
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: _filterChip(key),
                ),
            ],
          ),
        ),
        _tools(),
        Expanded(child: _body()),
        if (_sel.isNotEmpty) _bulkBar(),
      ],
    );
  }

  Widget _menuChip(IconData icon, String value, Map<String, String> options, void Function(String) onPick, {required bool active}) => PopupMenuButton<String>(
        onSelected: (v) {
          onPick(v);
          _fetch(reset: true);
        },
        itemBuilder: (_) => [for (final e in options.entries) CheckedPopupMenuItem(value: e.key, checked: e.key == value, child: Text(e.value))],
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
          decoration: BoxDecoration(color: active ? const Color(0xFFFFF1E8) : Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: active ? kOrange : kLine)),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(icon, size: 16, color: active ? kOrangeInk : kMuted),
            const SizedBox(width: 5),
            Text(options[value] ?? '', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: active ? kOrangeInk : kNavy)),
          ]),
        ),
      );

  Widget _tools() {
    final staff = context.watch<SessionState>().staffPerm;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
      child: Row(children: [
        _menuChip(Icons.event_rounded, _period, {for (final e in _periods.entries) e.key: e.value.$1}, (v) => _period = v, active: _period != 'all'),
        const SizedBox(width: 8),
        _menuChip(Icons.local_shipping_outlined, _delivery, _deliveries, (v) => _delivery = v, active: _delivery.isNotEmpty),
        const SizedBox(width: 8),
        if (staff != 'orders')
          ActionChip(visualDensity: VisualDensity.compact, avatar: const Icon(Icons.ios_share_rounded, size: 16, color: kNavy), label: const Text('إكسل', style: TextStyle(fontSize: 12.5)), onPressed: _export),
      ]),
    );
  }

  Widget _bulkBar() => Material(
        elevation: 8,
        color: Colors.white,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 8, 12, 8),
          child: Row(children: [
            IconButton(tooltip: 'إلغاء التحديد', onPressed: () => setState(_sel.clear), icon: const Icon(Icons.close_rounded)),
            Expanded(child: Text('${_sel.length} محدد', style: const TextStyle(fontWeight: FontWeight.w800))),
            TextButton(onPressed: () => setState(() => _sel.addAll(_items.map((o) => o.id))), child: const Text('الكل')),
            const SizedBox(width: 6),
            FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
              onPressed: _busy ? null : () => _move(_items.where((o) => _sel.contains(o.id)).toList()),
              child: const Text('الخطوة الجاية'),
            ),
          ]),
        ),
      );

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
          return OrderTile(
            order: order,
            selected: _sel.contains(order.id),
            busy: _busy,
            onTap: _sel.isEmpty ? () => _open(order) : () => _pick(order.id),
            onLongPress: () => _pick(order.id),
            onNext: _sel.isEmpty && order.next != null ? () => _move([order]) : null,
          );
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
