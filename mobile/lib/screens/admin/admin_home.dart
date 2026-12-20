import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../push/admin_push.dart';
import '../../state/admin_session.dart';
import 'admin_orders_tab.dart';
import 'admin_overview_tab.dart';

/// Admin area: overview and orders. Alerts that arrive while the app is open show as a banner.
class AdminHome extends StatefulWidget {
  const AdminHome({super.key});

  @override
  State<AdminHome> createState() => _AdminHomeState();
}

class _AdminHomeState extends State<AdminHome> {
  int _index = 0;
  StreamSubscription<RemoteMessage>? _sub;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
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
    super.dispose();
  }

  void _onMessage(RemoteMessage message) {
    final n = message.notification;
    if (n == null || !mounted) return;
    final text = [n.title, n.body].where((e) => e != null && e.isNotEmpty).join('\n');
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(text), duration: const Duration(seconds: 8)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Twist Admin'),
        actions: [
          IconButton(
            tooltip: 'تسجيل الخروج',
            icon: const Icon(Icons.logout),
            onPressed: () => context.read<AdminSession>().logout(),
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: const [AdminOverviewTab(), AdminOrdersTab()],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.insights_outlined),
            selectedIcon: Icon(Icons.insights),
            label: 'نظرة عامة',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            selectedIcon: Icon(Icons.receipt_long),
            label: 'الطلبات',
          ),
        ],
      ),
    );
  }
}
