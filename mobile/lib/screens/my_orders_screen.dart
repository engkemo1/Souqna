import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../models/tracking.dart';
import '../state/saved.dart';
import '../theme.dart';
import '../util/format.dart';
import '../widgets/app_states.dart';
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
      appBar: AppBar(title: const Text('طلباتي')),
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
            return const EmptyView(
              message: 'مفيش طلبات متسجلة على الجهاز ده',
              icon: Icons.receipt_long_outlined,
            );
          }
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              itemCount: orders.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) => _OrderTile(order: orders[i]),
            ),
          );
        },
      ),
    );
  }
}

class _OrderTile extends StatelessWidget {
  const _OrderTile({required this.order});

  final TrackedOrder order;

  @override
  Widget build(BuildContext context) {
    final status = trackStatusLabels[order.status] ?? order.status;
    final meta = [
      if (order.storeName.isNotEmpty) order.storeName,
      if (order.createdAt != null) _dayTime(order.createdAt!),
    ].join(' · ');
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => TrackScreen(token: order.token)),
        ),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(order.number, style: const TextStyle(fontWeight: FontWeight.w800)),
                    if (meta.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(meta, style: const TextStyle(color: kMuted, fontSize: 12)),
                      ),
                    const SizedBox(height: 4),
                    Text(status),
                  ],
                ),
              ),
              Text(formatEgp(order.total), style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(width: 6),
              const Icon(Icons.chevron_left, color: kMuted),
            ],
          ),
        ),
      ),
    );
  }
}
