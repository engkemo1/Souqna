import 'dart:async';
import 'owner_questions_screen.dart';
import 'reviews_screen.dart';
import 'order_detail_screen.dart';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../state/session.dart';
import '../../data/repository.dart';
import '../../widgets/notification_bell.dart';
import '../../push/push_service.dart';
import '../../widgets/push_banner.dart';
import '../../widgets/app_chrome.dart';
import 'orders_tab.dart';
import 'overview_tab.dart';
import 'owner_more_tab.dart';
import 'products_tab.dart';

/// Owner area: overview, orders, products and a "more" page (reviews, customers, account).
class OwnerHome extends StatefulWidget {
  const OwnerHome({super.key, this.embedded = false});

  /// True when the platform admin opened this shop's panel: no push alerts for this phone.
  final bool embedded;

  @override
  State<OwnerHome> createState() => _OwnerHomeState();
}

class _OwnerHomeState extends State<OwnerHome> {
  int _index = 0;
  StreamSubscription<RemoteMessage>? _msgSub;
  StreamSubscription<RemoteMessage>? _openSub;
  bool _disposed = false;

  @override
  void initState() {
    super.initState();
    if (widget.embedded) return;
    final push = context.read<PushService>();
    push.listen((m) {
      if (mounted) showPushBanner(context, m);
    }).then((s) => _disposed ? s?.cancel() : _msgSub = s);
    // Tapping an alert opens the tab it is about (orders by default).
    push.listenOpened((m) {
      if (!mounted) return;
      if ('${m.data['app'] ?? ''}' == 'admin') return; // a platform-admin alert that reached this phone: not ours to open
      final url = '${m.data['url'] ?? ''}';
      // stock alerts → products, the evening summary / weekly report → overview, everything else (orders, reviews) → orders
      final keys = _tabKeys(context.read<SessionState>().staffPerm);
      final want = url.startsWith('/dashboard/products') ? 'products' : (url == '/dashboard' || url == '/dashboard/') ? 'overview' : 'orders';
      setState(() => _index = keys.contains(want) ? keys.indexOf(want) : 0);
      final id = int.tryParse(RegExp(r'/dashboard/orders/(\d+)').firstMatch('${m.data['url'] ?? ''}')?.group(1) ?? '');
      if (id != null) Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => OrderDetailScreen(orderId: id)));
      if (url.startsWith('/dashboard/questions')) Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OwnerQuestionsScreen()));
      if (id == null && '${m.data['url'] ?? ''}'.startsWith('/dashboard/reviews')) Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OwnerReviewsScreen()));
    }).then((s) => _disposed ? s?.cancel() : _openSub = s);
  }

  @override
  void dispose() {
    _disposed = true;
    _msgSub?.cancel();
    _openSub?.cancel();
    super.dispose();
  }

  /// Tabs this account may open: the overview (sales figures) is for the owner and managers; orders / catalog staff get their own tab only.
  static List<String> _tabKeys(String? perm) => perm == 'orders' ? ['orders', 'more'] : perm == 'catalog' ? ['products', 'more'] : ['overview', 'orders', 'products', 'more'];
  static const _titles = {'overview': 'نظرة عامة', 'orders': 'الطلبات', 'products': 'المنتجات', 'more': 'المزيد'};

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final storeName = session.store?.name.pick() ?? 'لوحة المحل';
    final keys = _tabKeys(session.staffPerm);
    final index = _index < keys.length ? _index : 0;
    final page = <String, Widget>{'overview': const OverviewTab(), 'orders': const OrdersTab(), 'products': const ProductsTab(), 'more': OwnerMoreTab(storeName: storeName)};
    const nav = {
      'overview': ChromeNavItem('نظرة عامة', Icons.insights_outlined, Icons.insights_rounded),
      'orders': ChromeNavItem('الطلبات', Icons.receipt_long_outlined, Icons.receipt_long_rounded),
      'products': ChromeNavItem('المنتجات', Icons.inventory_2_outlined, Icons.inventory_2_rounded),
      'more': ChromeNavItem('المزيد', Icons.grid_view_outlined, Icons.grid_view_rounded),
    };
    return Scaffold(
      appBar: navyAppBar(
        title: keys[index] == 'overview' ? storeName : _titles[keys[index]]!,
        subtitle: keys[index] == 'overview' ? 'لوحة المحل' : storeName,
        actions: [
          NotificationBell(
            load: () => context.read<Repository>().ownerInbox(),
            markRead: () => context.read<Repository>().ownerInboxRead(),
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: IndexedStack(
              index: index,
              children: [for (final k in keys) page[k]!],
            ),
          ),
        ],
      ),
      bottomNavigationBar: FloatingNavBar(
        index: index,
        onTap: (i) => setState(() => _index = i),
        items: [for (final k in keys) nav[k]!],
      ),
    );
  }
}
