import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../theme.dart';
import '../../widgets/app_chrome.dart';
import '../../widgets/app_states.dart';
import 'admin_applications_screen.dart';
import 'admin_brides_screen.dart';
import 'admin_deliveries_screen.dart';
import 'admin_departments_screen.dart';
import 'admin_product_review_screen.dart';
import 'admin_requests_screen.dart';
import 'admin_services_screen.dart';

int _i(Object? v) => v is num ? v.toInt() : (int.tryParse('${v ?? ''}') ?? 0);

/// Everything that needs the admin's attention right now, each row opens the screen that fixes it.
class AdminAlertsScreen extends StatefulWidget {
  const AdminAlertsScreen({super.key});

  @override
  State<AdminAlertsScreen> createState() => _AdminAlertsScreenState();
}

class _AdminAlertsScreenState extends State<AdminAlertsScreen> {
  late Future<_Alerts> _future = _load();

  Future<_Alerts> _load() async {
    final repo = context.read<AdminRepository>();
    final Future<Map<String, dynamic>?> deliveriesOrNull = repo.deliveries().then<Map<String, dynamic>?>((v) => v).catchError((Object _) => null);
    final results = await Future.wait<Object?>([repo.alerts(), deliveriesOrNull]);
    final n = results[0] as Map<String, dynamic>;
    final d = results[1] as Map<String, dynamic>?;
    var late = 0;
    var noCourier = 0;
    if (d != null && d['orders'] is List) {
      final runs = <String, List<Map<String, dynamic>>>{};
      for (final o in (d['orders'] as List).whereType<Map>()) {
        final m = Map<String, dynamic>.from(o);
        runs.putIfAbsent('${m['delivery_route_id'] ?? m['id']}', () => []).add(m);
      }
      late = runs.values.where((r) => r.any(isLateRun)).length;
      noCourier = runs.values.where((r) => r.first['delivery_person_id'] == null).length;
    }
    return _Alerts(
      openDeliveries: _i(n['open']),
      lateDeliveries: late,
      noCourier: noCourier,
      productIssues: _i(n['productsIssues']),
      depts: _i(n['deptsPending']),
      sourcing: _i(n['sourcingNew']),
      custom: _i(n['customNew']),
      brides: _i(n['bridesNew']),
      joins: _i(n['applicationsNew']),
      services: _i(n['servicesNew']),
    );
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _open(Widget page) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => page)).then((_) => _refresh());

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'التنبيهات', subtitle: 'اللي محتاج تصرّف منك'),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<_Alerts>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return scrollableState(context, const LoadingView());
            if (snap.hasError) return scrollableState(context, ErrorView(message: errorText(snap.error), onRetry: _refresh));
            final a = snap.requireData;
            final rows = <Widget>[
              if (a.lateDeliveries > 0) _row(Icons.timer_off_outlined, 'توصيلات متأخرة', 'عدّت 24 ساعة أو فات ميعادها', a.lateDeliveries, kSale, () => _open(const AdminDeliveriesScreen())),
              if (a.noCourier > 0) _row(Icons.two_wheeler_outlined, 'توصيلات من غير مندوب', 'عيّن مندوب لكل واحدة', a.noCourier, kSale, () => _open(const AdminDeliveriesScreen())),
              if (a.joins > 0) _row(Icons.how_to_reg_rounded, 'محلات مستنية موافقتك', 'مش بيقدروا يضيفوا حاجة غير لما توافق', a.joins, kOrangeInk, () => _open(const AdminApplicationsScreen())),
              if (a.productIssues > 0) _row(Icons.inventory_2_outlined, 'منتجات فيها مشاكل', 'قسم غلط، صور ضعيفة، بيانات ناقصة', a.productIssues, kOrangeInk, () => _open(const AdminProductReviewScreen())),
              if (a.depts > 0) _row(Icons.category_outlined, 'أقسام جديدة مستنية موافقة', 'وافق أو ارفض', a.depts, kOrangeInk, () => _open(const AdminDepartmentsScreen())),
              if (a.custom > 0) _row(Icons.checkroom_outlined, 'طلبات تصميم خاص جديدة', 'كلّم العميل وحدّد السعر', a.custom, kOrangeInk, () => _open(const AdminRequestsScreen())),
              if (a.brides > 0) _row(Icons.diamond_outlined, 'جهاز العروسة', 'طلب جديد أو رد مستنيك', a.brides, kOrangeInk, () => _open(const AdminBridesScreen())),
              if (a.sourcing > 0) _row(Icons.search, 'طلبات «مش لاقيها»', 'دوّر على المنتج وابعت السعر', a.sourcing, kOrangeInk, () => _open(const AdminRequestsScreen())),
              if (a.services > 0) _row(Icons.build_outlined, 'طلبات خدمات من المحلات', 'تصوير وتصميم بنر وغلاف', a.services, kOrangeInk, () => _open(const AdminServicesScreen())),
            ];
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(12, 14, 12, 24),
              children: [
                _row(Icons.local_shipping_outlined, 'توصيلات شغّالة دلوقتي', 'كل اللي مع مناديب Twist', a.openDeliveries, kNavy, () => _open(const AdminDeliveriesScreen())),
                if (rows.isEmpty)
                  const Padding(padding: EdgeInsets.only(top: 60), child: EmptyView(message: 'كل حاجة تمام. مفيش حاجة محتاجة تصرّف.'))
                else
                  ...rows,
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _row(IconData icon, String title, String sub, int n, Color c, VoidCallback? onTap) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
        child: ListTile(
          onTap: onTap,
          leading: Container(width: 42, height: 42, decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(12)), child: Icon(icon, color: c)),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
          subtitle: Text(sub, style: const TextStyle(fontSize: 12.5)),
          trailing: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
            decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(20)),
            child: Text('$n', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
          ),
        ),
      );
}

class _Alerts {
  const _Alerts({
    required this.openDeliveries,
    required this.lateDeliveries,
    required this.noCourier,
    required this.productIssues,
    required this.depts,
    required this.sourcing,
    required this.custom,
    required this.brides,
    required this.joins,
    required this.services,
  });

  final int openDeliveries;
  final int lateDeliveries;
  final int noCourier;
  final int productIssues;
  final int depts;
  final int sourcing;
  final int custom;
  final int brides;
  final int joins;
  final int services;
}
