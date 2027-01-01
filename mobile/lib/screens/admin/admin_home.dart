import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../push/admin_push.dart';
import '../../state/admin_session.dart';
import 'admin_brides_screen.dart';
import 'admin_questions_screen.dart';
import 'admin_requests_screen.dart';
import 'admin_more_tab.dart';
import 'admin_order_sheet.dart';
import 'admin_deliveries_screen.dart';
import 'admin_orders_tab.dart';
import 'admin_services_screen.dart';
import 'admin_departments_screen.dart';
import 'admin_overview_tab.dart';
import 'admin_reports_screen.dart';
import 'admin_applications_screen.dart';
import 'admin_stores_tab.dart';
import '../../data/admin_repository.dart';
import '../../widgets/notification_bell.dart';
import '../../widgets/push_banner.dart';
import '../../widgets/app_chrome.dart';

/// Admin area: overview and orders. Alerts that arrive while the app is open show as a banner.
class AdminHome extends StatefulWidget {
  const AdminHome({super.key});

  @override
  State<AdminHome> createState() => _AdminHomeState();
}

class _AdminHomeState extends State<AdminHome> {
  int _index = 0;
  StreamSubscription<RemoteMessage>? _sub;
  StreamSubscription<RemoteMessage>? _openSub;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    // Tapping an alert opens the orders tab (the tab list can differ for staff, so only when it exists).
    context.read<AdminPush>().listenOpened(_onOpened).then((s) => _disposed ? s?.cancel() : _openSub = s);
    context.read<AdminPush>().listen(_onMessage).then((sub) {
      if (_disposed) {
        sub?.cancel();
      } else {
        _sub = sub;
      }
    });
  }

  @override
  void dispose() {
    _disposed = true;
    _sub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  /// Tapped an alert: go straight to that order (`/admin/orders/<id>`), otherwise just the orders tab.
  Future<void> _onOpened(RemoteMessage m) async {
    if (!mounted) return;
    if ('${m.data['app'] ?? ''}' == 'owner') return; // a shop alert that reached this phone: not ours to open
    final url = '${m.data['url'] ?? ''}';
    final id = int.tryParse(RegExp(r'/admin/orders/(\d+)').firstMatch(url)?.group(1) ?? '');
    final bride = int.tryParse(RegExp(r'/admin/brides/(\d+)').firstMatch(url)?.group(1) ?? '');
    if (bride != null || url.startsWith('/admin/custom-requests')) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => bride != null ? AdminBrideScreen(id: bride) : const AdminRequestsScreen()));
      return;
    }
    final Widget? screen = url.startsWith('/admin/questions')
        ? const AdminQuestionsScreen()
        : url.startsWith('/admin/applications')
        ? const AdminApplicationsScreen()
        : url.startsWith('/admin/deliveries')
            ? const AdminDeliveriesScreen()
            : url.startsWith('/admin/services')
                ? const AdminServicesScreen()
                : url.startsWith('/admin/departments')
                    ? const AdminDepartmentsScreen()
                    : url.startsWith('/admin/reports')
                        ? const AdminReportsScreen()
                        : null;
    if (screen != null) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
      return;
    }
    setState(() => _index = 1);
    if (id == null) return;
    try {
      final d = await context.read<AdminRepository>().orderDetail(id);
      final o = d['order'];
      if (!mounted || o is! Map) return;
      await showAdminOrderSheet(context, AdminOrder.fromJson(Map<String, dynamic>.from(o)));
    } catch (_) {}
  }

  void _onMessage(RemoteMessage message) {
    if (mounted) showPushBanner(context, message);
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<AdminSession>();
    // Tabs a staff member may not open are left out (the server refuses them anyway).
    final tabs = <({String title, String nav, String section, IconData icon, IconData active, Widget page})>[
      (title: 'نظرة على المنصة', nav: 'نظرة عامة', section: 'home', icon: Icons.insights_outlined, active: Icons.insights_rounded, page: const AdminOverviewTab()),
      (title: 'الطلبات', nav: 'الطلبات', section: 'orders', icon: Icons.receipt_long_outlined, active: Icons.receipt_long_rounded, page: const AdminOrdersTab()),
      (title: 'المحلات', nav: 'المحلات', section: 'stores', icon: Icons.storefront_outlined, active: Icons.storefront_rounded, page: const AdminStoresTab()),
      (title: 'المزيد', nav: 'المزيد', section: '*', icon: Icons.grid_view_outlined, active: Icons.grid_view_rounded, page: const AdminMoreTab()),
    ].where((t) => t.section == '*' || session.can(t.section)).toList();
    final index = _index.clamp(0, tabs.length - 1);
    return Scaffold(
      appBar: navyAppBar(
        title: tabs[index].title,
        subtitle: session.isStaff && session.displayName.isNotEmpty ? 'Twist Admin · ${session.displayName}' : 'Twist Admin',
        actions: [
          NotificationBell(
            load: () => context.read<AdminRepository>().inbox(),
            markRead: () => context.read<AdminRepository>().inboxRead(),
          ),
          IconButton(
            tooltip: 'تسجيل الخروج',
            icon: const Icon(Icons.logout_rounded, color: Colors.white),
            onPressed: () => context.read<AdminSession>().logout(),
          ),
        ],
      ),
      body: IndexedStack(index: index, children: [for (final t in tabs) t.page]),
      bottomNavigationBar: FloatingNavBar(
        index: index,
        onTap: (i) => setState(() => _index = i),
        items: [for (final t in tabs) ChromeNavItem(t.nav, t.icon, t.active)],
      ),
    );
  }
}
