import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner.dart';
import '../../models/order.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_tile.dart';
import 'order_detail_screen.dart';

/// Owner dashboard: today's numbers, last-7-day KPIs, status counts, recent orders and low stock.
class OverviewTab extends StatefulWidget {
  const OverviewTab({super.key});

  @override
  State<OverviewTab> createState() => _OverviewTabState();
}

class _OverviewTabState extends State<OverviewTab> {
  late Future<OwnerOverview> _future;

  @override
  void initState() {
    super.initState();
    _future = context.read<Repository>().overview();
  }

  Future<void> _refresh() async {
    setState(() {
      _future = context.read<Repository>().overview();
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<OwnerOverview>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return scrollableState(context, const LoadingView());
          }
          if (snapshot.hasError) {
            return scrollableState(
              context,
              ErrorView(message: errorText(snapshot.error), onRetry: _refresh),
            );
          }
          return _content(context, snapshot.requireData);
        },
      ),
    );
  }

  Widget _content(BuildContext context, OwnerOverview o) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        const _Heading('اليوم'),
        Row(
          children: [
            Expanded(child: _Stat(label: 'طلبات', value: '${o.todayOrders}')),
            const SizedBox(width: 10),
            Expanded(child: _Stat(label: 'مبيعات', value: formatEgp(o.todaySales))),
            const SizedBox(width: 10),
            Expanded(child: _Stat(label: 'جديد', value: '${o.pending}', highlight: o.pending > 0)),
          ],
        ),
        const SizedBox(height: 20),
        const _Heading('آخر 7 أيام'),
        Row(
          children: [
            Expanded(
              child: _Stat(
                label: 'المبيعات',
                value: formatEgp(o.salesValue),
                delta: o.salesDelta,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _Stat(
                label: 'الطلبات',
                value: '${o.ordersValue}',
                delta: o.ordersDelta,
              ),
            ),
          ],
        ),
        if (o.statusCounts.isNotEmpty) ...[
          const SizedBox(height: 20),
          const _Heading('حالة الطلبات'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final entry in o.statusCounts.entries)
                Chip(
                  backgroundColor: Colors.white,
                  label: Text('${statusLabel(entry.key)}: ${entry.value}'),
                ),
            ],
          ),
        ],
        const SizedBox(height: 20),
        const _Heading('آخر الطلبات'),
        if (o.recent.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 12),
            child: Text('لسه مفيش طلبات', style: TextStyle(color: kMuted)),
          )
        else
          for (final order in o.recent) ...[
            OrderTile(order: order, onTap: () => _openOrder(context, order)),
            const SizedBox(height: 10),
          ],
        if (o.lowStock.isNotEmpty) ...[
          const SizedBox(height: 10),
          const _Heading('مخزون قليل'),
          for (final item in o.lowStock)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(item.name.pick()),
              trailing: Text(
                'متبقي ${item.stock}',
                style: const TextStyle(color: kSale, fontWeight: FontWeight.w700),
              ),
            ),
        ],
      ],
    );
  }

  Future<void> _openOrder(BuildContext context, OwnerOrderCard order) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: order.id)),
    );
    if (changed == true) await _refresh();
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Text(text, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
      );
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value, this.delta, this.highlight = false});

  final String label;
  final String value;
  final num? delta;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final d = delta;
    final positive = d != null && d >= 0;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: highlight ? kInk : Colors.white,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: TextStyle(color: highlight ? Colors.white70 : kMuted, fontSize: 12)),
          const SizedBox(height: 6),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 16,
              color: highlight ? Colors.white : kInk,
            ),
          ),
          if (d != null)
            Text(
              formatDelta(d),
              style: TextStyle(
                color: positive ? kOk : kSale,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
        ],
      ),
    );
  }
}
