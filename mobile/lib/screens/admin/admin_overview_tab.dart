import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import 'admin_order_sheet.dart';

/// Platform numbers: today, what needs attention, top stores, latest orders.
class AdminOverviewTab extends StatefulWidget {
  const AdminOverviewTab({super.key});

  @override
  State<AdminOverviewTab> createState() => _AdminOverviewTabState();
}

class _AdminOverviewTabState extends State<AdminOverviewTab> {
  late Future<AdminOverview> _future;

  @override
  void initState() {
    super.initState();
    _future = context.read<AdminRepository>().overview();
  }

  Future<void> _refresh() async {
    setState(() => _future = context.read<AdminRepository>().overview());
    try {
      await _future;
    } catch (_) {
      // The error is shown by the builder.
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<AdminOverview>(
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
          return _content(snapshot.requireData);
        },
      ),
    );
  }

  Widget _content(AdminOverview o) {
    final cards = <(String, String)>[
      ('طلبات النهارده', '${o.total('ordersToday').toInt()}'),
      ('مبيعات النهارده', formatEgp(o.total('revenueToday'))),
      ('مستنية رد', '${o.total('pending').toInt()}'),
      ('توصيل Twist مفتوح', '${o.total('deliveriesOpen').toInt()}'),
      ('كاش للتحصيل', formatEgp(o.total('cashToCollect'))),
      ('طلبات خدمات جديدة', '${o.total('servicesNew').toInt()}'),
      ('محلات نشطة', '${o.total('stores').toInt()}'),
      ('منتجات نشطة', '${o.total('products').toInt()}'),
    ];
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.symmetric(vertical: 12),
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final c in cards)
                SizedBox(
                  width: (MediaQuery.sizeOf(context).width - 32) / 2,
                  child: Card(
                    margin: EdgeInsets.zero,
                    elevation: 0,
                    color: Colors.white,
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(c.$1, style: const TextStyle(color: kMuted, fontSize: 12)),
                          const SizedBox(height: 6),
                          Text(c.$2, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
        if (o.topStores.isNotEmpty) ...[
          const _Heading('أعلى المحلات (آخر 14 يوم)'),
          for (final s in o.topStores)
            ListTile(
              dense: true,
              title: Text(s.name),
              subtitle: Text('${s.orders} طلب'),
              trailing: Text(formatEgp(s.revenue), style: const TextStyle(fontWeight: FontWeight.w700)),
            ),
        ],
        const _Heading('آخر الطلبات'),
        if (o.recent.isEmpty)
          const Padding(padding: EdgeInsets.all(24), child: EmptyView(message: 'مفيش طلبات لسه.'))
        else
          for (final order in o.recent) AdminOrderTile(order: order),
      ],
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 8),
        child: Text(text, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
      );
}
