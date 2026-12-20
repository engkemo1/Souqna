import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../state/session.dart';
import 'change_password_screen.dart';
import 'orders_tab.dart';
import 'overview_tab.dart';

/// Owner area: overview and orders, with account actions in the menu.
class OwnerHome extends StatefulWidget {
  const OwnerHome({super.key});

  @override
  State<OwnerHome> createState() => _OwnerHomeState();
}

class _OwnerHomeState extends State<OwnerHome> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final storeName = session.store?.name.pick() ?? 'لوحة المحل';
    return Scaffold(
      appBar: AppBar(
        title: Text(storeName),
        actions: [
          PopupMenuButton<String>(
            onSelected: (value) {
              if (value == 'password') {
                Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const ChangePasswordScreen()),
                );
              } else if (value == 'logout') {
                context.read<SessionState>().logout();
              }
            },
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'password', child: Text('تغيير الباسورد')),
              PopupMenuItem(value: 'logout', child: Text('تسجيل الخروج')),
            ],
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: const [OverviewTab(), OrdersTab()],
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
