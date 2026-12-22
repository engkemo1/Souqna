import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
import '../widgets/empty_state.dart';
import 'track_screen.dart';

String _two(int n) => n.toString().padLeft(2, '0');

String _dayTime(DateTime d) => '${_two(d.day)}/${_two(d.month)} ${_two(d.hour)}:${_two(d.minute)}';

/// "طلباتي": the orders placed on this device, with their current status.
class MyOrdersScreen extends StatefulWidget {
  const MyOrdersScreen({super.key});

  @override
  State<MyOrdersScreen> createState() => _MyOrdersScreenState();
}

class _MyOrdersScreenState extends State<MyOrdersScreen> {
  Future<List<TrackedOrder>>? _future;
  String _term = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<List<TrackedOrder>> _load() async {
    final saved = context.read<SavedState>();
    final tokens = saved.tokens;
    if (tokens.isEmpty) return const <TrackedOrder>[];
    final orders = await context.read<Repository>().trackBatch(tokens);
    // The server answered, so tokens it did not return are gone for good: drop them from this device.
    final found = orders.map((o) => o.token).toSet();
    await saved.forgetTokens(tokens.where((t) => !found.contains(t)));
    return orders;
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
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
              title: 'مفيش طلبات على الموبايل ده',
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
                          itemBuilder: (context, i) => _OrderTile(order: shown[i]),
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
  const _OrderTile({required this.order});

  final TrackedOrder order;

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
                    if (meta.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(meta, style: const TextStyle(color: kMuted, fontSize: 12)),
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
