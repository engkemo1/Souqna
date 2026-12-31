import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../state/buyer.dart';
import '../state/cart.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import 'cart_screen.dart';
import 'track_screen.dart';

String _two(int n) => n.toString().padLeft(2, '0');

String _dayTime(DateTime d) => '${_two(d.day)}/${_two(d.month)} ${_two(d.hour)}:${_two(d.minute)}';

/// "طلباتي": the orders placed on this device, plus (signed in) the account's orders from any device, with their current status.
class MyOrdersScreen extends StatefulWidget {
  const MyOrdersScreen({super.key});

  @override
  State<MyOrdersScreen> createState() => _MyOrdersScreenState();
}

class _MyOrdersScreenState extends State<MyOrdersScreen> {
  static const _batch = 40; // the most tokens the server takes in one request

  Future<List<TrackedOrder>>? _future;
  String _term = '';
  Set<String> _accountTokens = const {}; // orders linked to the account: the only ones the server can re-order
  String? _reordering; // number of the order being added to the basket

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<List<TrackedOrder>> _load() async {
    final saved = context.read<SavedState>();
    final repo = context.read<Repository>();
    final signedIn = context.read<BuyerState>().signedIn;
    final onDevice = saved.tokens;
    var fromAccount = const <String>[];
    if (signedIn) {
      try {
        fromAccount = await repo.buyerOrderTokens();
      } catch (_) {
        // Nothing on this device either: show the error instead of a false "no orders".
        if (onDevice.isEmpty) rethrow;
      }
    }
    _accountTokens = fromAccount.toSet();
    // The account's orders are only shown, never saved here, so they disappear from the phone on sign-out.
    final tokens = <String>{...onDevice, ...fromAccount}.toList();
    if (tokens.isEmpty) return const <TrackedOrder>[];
    final orders = <TrackedOrder>[];
    for (var i = 0; i < tokens.length; i += _batch) {
      orders.addAll(await repo.trackBatch(tokens.skip(i).take(_batch).toList()));
    }
    // The server answered, so tokens it did not return are gone for good: drop them from this device.
    final found = orders.map((o) => o.token).toSet();
    await saved.forgetTokens(onDevice.where((t) => !found.contains(t)));
    final epoch = DateTime.fromMillisecondsSinceEpoch(0);
    orders.sort((a, b) => (b.createdAt ?? epoch).compareTo(a.createdAt ?? epoch));
    return orders;
  }

  Future<void> _reorder(TrackedOrder order) async {
    if (_reordering != null) return;
    final messenger = ScaffoldMessenger.of(context);
    final cart = context.read<CartState>();
    setState(() => _reordering = order.number);
    try {
      final res = await context.read<Repository>().buyerReorder(order.number);
      if (!mounted) return;
      final lines = cartLinesFromReorder(res);
      if (lines.isEmpty) {
        messenger.showSnackBar(const SnackBar(content: Text('المنتجات دي مش متاحة دلوقتي.')));
        return;
      }
      cart.addLines(lines);
      final skipped = res['skipped'];
      if (skipped is List && skipped.isNotEmpty) {
        messenger.showSnackBar(SnackBar(content: Text('${skipped.length} منتج مش متاح دلوقتي وماتضافش.')));
      }
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CartScreen()));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _reordering = null);
    }
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {
      // the error is shown by the FutureBuilder
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: brandAppBar(title: const Text('طلباتي')),
      body: FutureBuilder<List<TrackedOrder>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const LoadingView();
          }
          if (snapshot.hasError) {
            return ErrorView(message: errorText(snapshot.error), onRetry: _refresh);
          }
          final orders = snapshot.data ?? const <TrackedOrder>[];
          if (orders.isEmpty) {
            return EmptyState(
              icon: Icons.receipt_long_outlined,
              title: context.watch<BuyerState>().signedIn ? 'لسه مفيش طلبات' : 'مفيش طلبات على الموبايل ده',
              body: 'أول ما تطلب هتلاقي طلبك هنا وتتابع حالته.',
              actionLabel: 'ابدأ التسوق',
              onAction: () => Navigator.of(context).popUntil((r) => r.isFirst),
            );
          }
          final shown = _term.isEmpty ? orders : orders.where((o) => '${o.number} ${o.storeName}'.toLowerCase().contains(_term)).toList();
          return Column(
            children: [
              if (orders.length >= 5)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  child: TextField(
                    decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر برقم الطلب أو اسم المحل', isDense: true),
                    onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
                  ),
                ),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _refresh,
                  child: shown.isEmpty
                      ? ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [Padding(padding: EdgeInsets.all(40), child: Center(child: Text('مفيش نتيجة للبحث ده.', style: TextStyle(color: kMuted))))])
                      : ListView.separated(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
                          itemCount: shown.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 10),
                          itemBuilder: (context, i) => _OrderTile(
                            order: shown[i],
                            busy: _reordering == shown[i].number,
                            onReorder: _accountTokens.contains(shown[i].token) && !shown[i].isCancelled && !shown[i].isPickup
                                ? () => _reorder(shown[i])
                                : null,
                          ),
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

Color _statusColor(String s) {
  switch (s) {
    case 'delivered':
      return kOk;
    case 'cancelled':
    case 'returned':
      return kSale;
    case 'shipped':
    case 'out_for_delivery':
      return kOrangeInk;
    default:
      return kNavy;
  }
}

IconData _statusIcon(String s) {
  switch (s) {
    case 'delivered':
      return Icons.check_circle_rounded;
    case 'cancelled':
    case 'returned':
      return Icons.cancel_rounded;
    case 'shipped':
    case 'out_for_delivery':
      return Icons.local_shipping_rounded;
    default:
      return Icons.schedule_rounded;
  }
}

class _OrderTile extends StatelessWidget {
  const _OrderTile({required this.order, this.onReorder, this.busy = false});

  final TrackedOrder order;
  final VoidCallback? onReorder;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final status = trackStatusLabels[order.status] ?? order.status;
    final color = _statusColor(order.status);
    final meta = [
      if (order.storeName.isNotEmpty) order.storeName,
      if (order.createdAt != null) _dayTime(order.createdAt!),
    ].join(' · ');
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: kLine),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => TrackScreen(token: order.token)),
        ),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(color: color.withValues(alpha: 0.12), shape: BoxShape.circle),
                child: Icon(_statusIcon(order.status), color: color),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('طلب ${order.number}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                    const SizedBox(height: 3),
                    Text(status, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 13)),
                    if (order.swaps.isNotEmpty) const Text('قطعة خلصت: اختار بديلها', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w800, fontSize: 12.5)),
                    if (meta.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(meta, style: const TextStyle(color: kMuted, fontSize: 12)),
                      ),
                    if (onReorder != null)
                      TextButton.icon(
                        onPressed: busy ? null : onReorder,
                        style: TextButton.styleFrom(padding: EdgeInsets.zero),
                        icon: const Icon(Icons.replay_rounded, size: 18),
                        label: Text(busy ? 'بيتضاف…' : 'اطلب تاني'),
                      ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(formatEgp(order.total), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                  const SizedBox(height: 6),
                  const Text('تتبّع', style: TextStyle(color: kOrangeInk, fontWeight: FontWeight.w700, fontSize: 12.5)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
