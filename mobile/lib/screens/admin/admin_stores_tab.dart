import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import 'admin_products_screen.dart';
import 'admin_store_edit_screen.dart';

const _flagLabels = <String, (String, Color)>{
  'overdue': ('طلبات متأخرة', kSale),
  'slow': ('بطيء في التأكيد', kOrangeInk),
  'cancels': ('إلغاءات كتير', kSale),
  'quiet': ('من غير طلبات', kMuted),
};

/// The platform's shops: sales, cancellations, speed of confirmation and who needs attention.
class AdminStoresTab extends StatefulWidget {
  const AdminStoresTab({super.key});

  @override
  State<AdminStoresTab> createState() => _AdminStoresTabState();
}

class _AdminStoresTabState extends State<AdminStoresTab> {
  int _days = 30;
  String _term = '';
  late Future<AdminStoresReport> _future = _load();

  Future<AdminStoresReport> _load() => context.read<AdminRepository>().storesReport(days: _days);

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _refresh,
      child: FutureBuilder<AdminStoresReport>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
          if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
          final r = snap.requireData;
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(12),
            children: [
              Row(
                children: [
                  for (final d in const [7, 30, 90])
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: ChoiceChip(
                        label: Text('$d يوم'),
                        selected: _days == d,
                        onSelected: (_) {
                          setState(() => _days = d);
                          _refresh();
                        },
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  _Kpi('الطلبات', '${r.orders}'),
                  _Kpi('المبيعات', formatEgp(r.revenue)),
                  _Kpi('الإلغاء', '${r.cancelRate}%'),
                  _Kpi('محتاج متابعة', '${r.needAttention}', alert: r.needAttention > 0),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر باسم المحل أو صاحبه أو رقمه', isDense: true),
                onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
              ),
              const SizedBox(height: 12),
              for (final s in r.items.where((s) => _term.isEmpty || '${s.name} ${s.owner} ${s.phone} ${s.slug}'.toLowerCase().contains(_term))) _StoreCard(store: s),
            ],
          );
        },
      ),
    );
  }
}

class _Kpi extends StatelessWidget {
  const _Kpi(this.label, this.value, {this.alert = false});

  final String label;
  final String value;
  final bool alert;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 3),
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: kLine)),
          child: Column(
            children: [
              FittedBox(child: Text(value, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: alert ? kSale : kNavy))),
              const SizedBox(height: 2),
              Text(label, textAlign: TextAlign.center, style: const TextStyle(color: kMuted, fontSize: 11)),
            ],
          ),
        ),
      );
}

class _StoreCard extends StatelessWidget {
  const _StoreCard({required this.store});

  final AdminStoreRow store;

  @override
  Widget build(BuildContext context) {
    final s = store;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5, color: kNavy))),
              if (s.phone.isNotEmpty)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  tooltip: 'اتصل',
                  onPressed: () => openAppLink(context, 'tel:${s.phone}', external: true),
                  icon: const Icon(Icons.phone_outlined, size: 20, color: kNavy),
                ),
            ],
          ),
          if (s.owner.isNotEmpty) Text(s.owner, style: const TextStyle(color: kMuted, fontSize: 12.5)),
          const SizedBox(height: 8),
          Row(
            children: [
              _Stat('${s.orders}', 'طلب'),
              _Stat(formatEgp(s.revenue), 'مبيعات'),
              _Stat('${s.cancelRate}%', 'إلغاء'),
              _Stat(s.confirmMinutes == null ? '-' : '${s.confirmMinutes} د', 'تأكيد'),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              TextButton.icon(
                onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AdminStoreProductsScreen(slug: s.slug, name: s.name))),
                icon: const Icon(Icons.inventory_2_outlined, size: 18),
                label: const Text('المنتجات'),
              ),
              TextButton.icon(
                onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AdminStoreEditScreen(slug: s.slug))),
                icon: const Icon(Icons.edit_outlined, size: 18),
                label: const Text('تعديل المحل'),
              ),
            ],
          ),
          if (s.flags.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              children: [
                for (final f in s.flags)
                  if (_flagLabels[f] != null)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(color: _flagLabels[f]!.$2.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
                      child: Text(
                        f == 'overdue' ? '${_flagLabels[f]!.$1} (${s.overdue})' : _flagLabels[f]!.$1,
                        style: TextStyle(color: _flagLabels[f]!.$2, fontSize: 11.5, fontWeight: FontWeight.w700),
                      ),
                    ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label);

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Column(
          children: [
            FittedBox(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w800))),
            Text(label, style: const TextStyle(color: kMuted, fontSize: 11.5)),
          ],
        ),
      );
}
