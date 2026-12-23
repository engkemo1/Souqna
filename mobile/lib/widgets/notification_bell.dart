import 'package:flutter/material.dart';

import '../theme.dart';
import 'app_states.dart';

/// Bell for the app bar: shows how many alerts are unread and opens the list.
class NotificationBell extends StatefulWidget {
  const NotificationBell({super.key, required this.load, required this.markRead});

  /// Returns `{items: [{id,title,body,url,read,createdAt}], unread: n}`.
  final Future<Map<String, dynamic>> Function() load;
  final Future<void> Function() markRead;

  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> with WidgetsBindingObserver {
  int _unread = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh();
  }

  Future<void> _refresh() async {
    try {
      final j = await widget.load();
      final n = j['unread'];
      if (mounted) setState(() => _unread = n is num ? n.toInt() : 0);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'الإشعارات',
      onPressed: () async {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => NotificationsInboxScreen(load: widget.load, markRead: widget.markRead)));
        _refresh();
      },
      icon: Badge(
        isLabelVisible: _unread > 0,
        label: Text(_unread > 99 ? '99+' : '$_unread'),
        backgroundColor: kOrange,
        child: const Icon(Icons.notifications_none_rounded, color: Colors.white),
      ),
    );
  }
}

/// The list of alerts the phone was told about, grouped by day, with an icon that says what each one is about.
class NotificationsInboxScreen extends StatefulWidget {
  const NotificationsInboxScreen({super.key, required this.load, required this.markRead});

  final Future<Map<String, dynamic>> Function() load;
  final Future<void> Function() markRead;

  @override
  State<NotificationsInboxScreen> createState() => _NotificationsInboxScreenState();
}

class _NotificationsInboxScreenState extends State<NotificationsInboxScreen> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final j = await widget.load();
      final list = j['items'] is List ? (j['items'] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
      if (!mounted) return;
      setState(() {
        _items = list;
        _loading = false;
      });
      if (list.any((e) => e['read'] == 0 || e['read'] == false)) {
        try {
          await widget.markRead();
        } catch (_) {}
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = errorText(e);
        });
      }
    }
  }

  DateTime? _when(Object? v) {
    final s = '${v ?? ''}'.trim();
    if (s.isEmpty) return null;
    final iso = s.contains('T') ? s : '${s.replaceFirst(' ', 'T')}Z';
    return DateTime.tryParse(iso)?.toLocal();
  }

  String _day(DateTime d) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final that = DateTime(d.year, d.month, d.day);
    final diff = today.difference(that).inDays;
    if (diff == 0) return 'النهاردة';
    if (diff == 1) return 'امبارح';
    return '${d.day}/${d.month}/${d.year}';
  }

  String _time(DateTime d) {
    final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
    return '$h:${d.minute.toString().padLeft(2, '0')} ${d.hour >= 12 ? 'م' : 'ص'}';
  }

  ({IconData icon, Color color}) _look(String t) {
    if (t.contains('❌') || t.contains('لغ')) return (icon: Icons.cancel_outlined, color: kSale);
    if (t.contains('✅') || t.contains('وافق') || t.contains('أكد')) return (icon: Icons.check_circle_outline, color: const Color(0xFF1B8A4B));
    if (t.contains('توصيل') || t.contains('🚚')) return (icon: Icons.local_shipping_outlined, color: kNavy);
    if (t.contains('طلب') || t.contains('🛍')) return (icon: Icons.shopping_bag_outlined, color: kOrange);
    if (t.contains('تقييم') || t.contains('★')) return (icon: Icons.star_outline_rounded, color: const Color(0xFFD99A00));
    if (t.contains('مخزون') || t.contains('📦')) return (icon: Icons.inventory_2_outlined, color: kNavy);
    if (t.contains('خدمة') || t.contains('🛎')) return (icon: Icons.room_service_outlined, color: kNavy);
    if (t.contains('محل جديد')) return (icon: Icons.storefront_outlined, color: kNavy);
    return (icon: Icons.notifications_none_rounded, color: kMuted);
  }

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    String? lastDay;
    for (final n in _items) {
      final d = _when(n['createdAt']);
      final day = d == null ? '' : _day(d);
      if (day != lastDay) {
        lastDay = day;
        rows.add(Padding(padding: const EdgeInsets.fromLTRB(4, 14, 4, 6), child: Text(day, style: const TextStyle(fontWeight: FontWeight.w800, color: kMuted, fontSize: 13))));
      }
      final title = '${n['title'] ?? ''}';
      final body = '${n['body'] ?? ''}';
      final look = _look('$title $body');
      final unread = n['read'] == 0 || n['read'] == false;
      rows.add(Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: unread ? const Color(0xFFFFF6EF) : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: unread ? kOrange.withValues(alpha: 0.35) : kLine)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          CircleAvatar(radius: 19, backgroundColor: look.color.withValues(alpha: 0.12), child: Icon(look.icon, color: look.color, size: 21)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5, color: kNavy)),
              if (body.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(body, style: const TextStyle(fontSize: 13, height: 1.5, color: Color(0xFF3B4558)))),
              if (d != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_time(d), style: const TextStyle(fontSize: 11.5, color: kMuted))),
            ]),
          ),
          if (unread) Container(margin: const EdgeInsets.only(top: 4), width: 9, height: 9, decoration: const BoxDecoration(color: kOrange, shape: BoxShape.circle)),
        ]),
      ));
    }
    return Scaffold(
      backgroundColor: kBg,
      appBar: AppBar(backgroundColor: kNavy, foregroundColor: Colors.white, title: const Text('الإشعارات')),
      body: _loading
          ? const LoadingView()
          : _error != null
              ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [Text(_error!), const SizedBox(height: 10), FilledButton(onPressed: _load, child: const Text('جرّب تاني'))])))
              : _items.isEmpty
                  ? const Center(child: Padding(padding: EdgeInsets.all(30), child: Text('مفيش إشعارات لسه. أول ما يحصل جديد هتلاقيه هنا.', textAlign: TextAlign.center, style: TextStyle(color: kMuted))))
                  : RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(14), children: rows)),
    );
  }
}
