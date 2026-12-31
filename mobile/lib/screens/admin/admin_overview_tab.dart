import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'admin_abandoned_card.dart';
import 'admin_confirm_card.dart';
import 'admin_wa_cost_card.dart';
import 'admin_order_sheet.dart';
import 'admin_joins_card.dart';
import 'admin_shipping_card.dart';
import 'admin_swaps_card.dart';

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
    setState(() {
      _future = context.read<AdminRepository>().overview();
    });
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
    final cards = <(String, String, IconData, Color, Color)>[
      ('طلبات النهارده', '${o.total('ordersToday').toInt()}', Icons.shopping_bag_outlined, const Color(0xFFE8F0FE), const Color(0xFF1A56C4)),
      ('مستنية رد', '${o.total('pending').toInt()}', Icons.hourglass_top_rounded, const Color(0xFFFFF0E4), const Color(0xFFB03A00)),
      ('توصيل Twist مفتوح', '${o.total('deliveriesOpen').toInt()}', Icons.local_shipping_outlined, const Color(0xFFF3E8FF), const Color(0xFF7B3FC4)),
      ('كاش للتحصيل', formatEgp(o.total('cashToCollect')), Icons.account_balance_wallet_outlined, const Color(0xFFE6F6EC), kOk),
      ('طلبات خدمات جديدة', '${o.total('servicesNew').toInt()}', Icons.design_services_outlined, const Color(0xFFFDEBEB), kSale),
      ('محلات نشطة', '${o.total('stores').toInt()}', Icons.storefront_outlined, const Color(0xFFE8F0FE), const Color(0xFF1A56C4)),
      ('منتجات نشطة', '${o.total('products').toInt()}', Icons.inventory_2_outlined, const Color(0xFFE6F6EC), kOk),
    ];
    final tile = (MediaQuery.sizeOf(context).width - 42) / 2;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
      children: [
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(colors: [Color(0xFF03244D), Color(0xFF0A3A75)], begin: Alignment.topRight, end: Alignment.bottomLeft),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('مبيعات النهارده على المنصة', style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 13)),
              const SizedBox(height: 4),
              Text(formatEgp(o.total('revenueToday')), style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        const AdminJoinsCard(),
        const AdminShippingCard(),
        const AdminAbandonedCard(),
        const AdminSwapsCard(),
        const AdminConfirmCard(),
        const SizedBox(height: 14),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (final c in cards)
              SizedBox(width: tile, child: KpiCard(label: c.$1, value: c.$2, icon: c.$3, tint: c.$4, ink: c.$5)),
          ],
        ),
        if (o.topStores.isNotEmpty) ...[
          const SizedBox(height: 14),
          const DashHeading('أعلى المحلات (آخر 14 يوم)'),
          for (var i = 0; i < o.topStores.length; i++)
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
              child: Row(
                children: [
                  Container(
                    width: 30,
                    height: 30,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: i == 0 ? kOrange : kSurface, shape: BoxShape.circle),
                    child: Text('${i + 1}', style: TextStyle(fontWeight: FontWeight.w800, color: i == 0 ? Colors.white : kNavy)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(o.topStores[i].name, style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy)),
                        Text('${o.topStores[i].orders} طلب', style: const TextStyle(color: kMuted, fontSize: 12)),
                      ],
                    ),
                  ),
                  Text(formatEgp(o.topStores[i].revenue), style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                ],
              ),
            ),
        ],
        const SizedBox(height: 8),
        const DashHeading('آخر الطلبات'),
        if (o.recent.isEmpty)
          const Padding(padding: EdgeInsets.all(24), child: EmptyView(message: 'مفيش طلبات لسه.'))
        else
          for (final order in o.recent) AdminOrderTile(order: order),
        const AdminWaCostCard(),
      ],
    );
  }
}
