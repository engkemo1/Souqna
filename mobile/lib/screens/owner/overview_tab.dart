import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repository.dart';
import '../../models/owner.dart';
import '../../models/order.dart';
import '../../theme.dart';
import '../../util/format.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import '../../widgets/order_tile.dart';
import '../../widgets/setup_card.dart';
import 'order_detail_screen.dart';
import 'overview_extras.dart';
import 'owner_desk_card.dart';
import 'owner_offers_screen.dart';
import 'owner_quick_add_screen.dart';
import 'owner_stories_screen.dart';
import '../../state/session.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

/// Owner dashboard: today's numbers, last-7-day KPIs, status counts, recent orders and low stock.
class OverviewTab extends StatefulWidget {
  const OverviewTab({super.key});

  @override
  State<OverviewTab> createState() => _OverviewTabState();
}

class _OverviewTabState extends State<OverviewTab> {
  late Future<Map<String, dynamic>> _future;
  int _range = 7;
  int _deskVersion = 0; // a pull to refresh reloads the «needs you now» card too

  @override
  void initState() {
    super.initState();
    context.read<Repository>().loadQuickAddOn();
    _future = context.read<Repository>().overviewRaw(range: _range);
  }

  Future<void> _refresh() async {
    setState(() {
      _deskVersion++;
      _future = context.read<Repository>().overviewRaw(range: _range);
    });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<Map<String, dynamic>>(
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
          return _content(context, OwnerOverview.fromJson(snapshot.requireData), snapshot.requireData);
        },
      ),
    );
  }

  Widget _content(BuildContext context, OwnerOverview o, Map<String, dynamic> raw) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
      children: [
        // Today at a glance: the sales number first, like the website's dashboard.
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(colors: [Color(0xFF03244D), Color(0xFF0A3A75)], begin: Alignment.topRight, end: Alignment.bottomLeft),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('مبيعات النهاردة', style: TextStyle(color: Color(0xFFC2CAD6), fontSize: 13)),
              const SizedBox(height: 4),
              Text(formatEgp(o.todaySales), style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
              const SizedBox(height: 14),
              Row(
                children: [
                  _Pill('${o.todayOrders} طلب النهاردة', Icons.shopping_bag_outlined),
                  const SizedBox(width: 8),
                  if (o.pending > 0) _Pill('${o.pending} جديد محتاج رد', Icons.notifications_active_outlined, hot: true),
                ],
              ),
            ],
          ),
        ),
        SetupCard(key: ValueKey('setup-$_deskVersion')),
        OwnerDeskCard(key: ValueKey(_deskVersion)),
        const SizedBox(height: 16),
        const DashHeading('اعمل بسرعة'),
        Row(
          children: [
            _Quick(LucideIcons.plus, 'منتج جديد', () => openAddProduct(context)),
            const SizedBox(width: 10),
            _Quick(LucideIcons.sparkles, 'ستوري', () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const OwnerStoriesScreen()))),
            const SizedBox(width: 10),
            _Quick(LucideIcons.ticketPercent, 'كوبون', () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const OwnerOffersScreen()))),
            const SizedBox(width: 10),
            _Quick(LucideIcons.share2, 'شارك محلك', () {
              final slug = context.read<SessionState>().store?.slug;
              if (slug == null) return;
              launchUrl(Uri.parse('https://wa.me/?text=${Uri.encodeComponent('تعالى شوف محلنا على تويست: https://twistegy.com/s/$slug')}'), mode: LaunchMode.externalApplication);
            }),
          ],
        ),
        const SizedBox(height: 18),
        DashHeading('آخر $_range يوم'),
        RangeBar(value: _range, onChanged: (v) {
          if (v == _range) return;
          _range = v;
          _refresh();
        }),
        const SizedBox(height: 10),
        KpiGrid(kpis: raw['kpis'] is Map ? Map<String, dynamic>.from(raw['kpis'] as Map) : <String, dynamic>{}),
        const SizedBox(height: 12),
        SalesChart(
          series: (raw['series'] is List ? raw['series'] as List : const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList(),
          previous: (raw['previousSeries'] is List ? raw['previousSeries'] as List : const []).map((e) => e is num ? e : 0).toList(),
        ),
        if (o.statusCounts.isNotEmpty) ...[
          const SizedBox(height: 16),
          const DashHeading('حالة الطلبات'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final entry in o.statusCounts.entries)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: kLine)),
                  child: Text('${statusLabel(entry.key)} · ${entry.value}', style: const TextStyle(fontWeight: FontWeight.w700, color: kNavy, fontSize: 13)),
                ),
            ],
          ),
        ],
        const SizedBox(height: 16),
        const DashHeading('آخر الطلبات'),
        if (o.recent.isEmpty)
          Container(
            padding: const EdgeInsets.all(22),
            alignment: Alignment.center,
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: kLine)),
            child: const Text('لسه مفيش طلبات. أول طلب هيظهر هنا.', style: TextStyle(color: kMuted)),
          )
        else
          for (final order in o.recent) ...[
            OrderTile(order: order, onTap: () => _openOrder(context, order)),
            const SizedBox(height: 10),
          ],
        if ((raw['topProducts'] is List ? raw['topProducts'] as List : const []).isNotEmpty) ...[
          const SizedBox(height: 8),
          DashHeading('الأكتر مبيعًا (آخر $_range يوم)'),
          TopProducts(items: (raw['topProducts'] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()),
        ],
        if (o.lowStock.isNotEmpty) ...[
          const SizedBox(height: 8),
          const DashHeading('مخزون قليل'),
          for (final item in o.lowStock)
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
              child: Row(
                children: [
                  const Icon(Icons.warning_amber_rounded, color: kSale, size: 20),
                  const SizedBox(width: 10),
                  Expanded(child: Text(item.name.pick(), style: const TextStyle(fontWeight: FontWeight.w600, color: kNavy))),
                  Text('متبقي ${item.stock}', style: const TextStyle(color: kSale, fontWeight: FontWeight.w800)),
                ],
              ),
            ),
        ],
        DataGapsCard(gaps: raw['dataGaps'] is Map ? Map<String, dynamic>.from(raw['dataGaps'] as Map) : <String, dynamic>{}),
        const BenchmarkCard(),
        const StoreHealthCard(),
        const WeeklyReportCard(),
        const DemandCard(),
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

class _Pill extends StatelessWidget {
  const _Pill(this.text, this.icon, {this.hot = false});

  final String text;
  final IconData icon;
  final bool hot;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
      decoration: BoxDecoration(color: hot ? kOrange : const Color(0x24FFFFFF), borderRadius: BorderRadius.circular(20)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: Colors.white),
          const SizedBox(width: 5),
          Text(text, style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w700)),
        ],
      ),
    );
  }
}

class _Quick extends StatelessWidget {
  const _Quick(this.icon, this.label, this.onTap);

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
          child: Column(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(color: const Color(0xFFFFF0E4), borderRadius: BorderRadius.circular(12)),
                child: Icon(icon, size: 19, color: kOrange),
              ),
              const SizedBox(height: 6),
              Text(label, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: kNavy)),
            ],
          ),
        ),
      ),
    );
  }
}
