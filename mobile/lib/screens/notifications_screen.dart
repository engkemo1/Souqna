import 'package:flutter/material.dart';
import '../widgets/app_chrome.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../data/repository.dart';
import '../state/buyer.dart';
import '../theme.dart';
import '../util/app_links.dart';
import '../widgets/app_states.dart';
import 'buyer_auth_screen.dart';

/// Shopper notifications: order updates, price drops and back-in-stock alerts.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  Future<List<Map<String, dynamic>>>? _future;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    if (!context.read<BuyerState>().signedIn) return;
    final repo = context.read<Repository>();
    _future = repo.buyerNotifications().then((list) {
      repo.buyerNotificationsRead().catchError((_) {});
      return list;
    });
  }

  IconData _icon(String kind) {
    if (kind.contains('order')) return LucideIcons.package;
    if (kind.contains('price') || kind.contains('sale')) return LucideIcons.tag;
    if (kind.contains('stock')) return LucideIcons.bellRing;
    return LucideIcons.bell;
  }

  String _ago(dynamic v) {
    final d = DateTime.tryParse('${v ?? ''}')?.toLocal();
    if (d == null) return '';
    final diff = DateTime.now().difference(d);
    if (diff.inMinutes < 1) return 'دلوقتي';
    if (diff.inMinutes < 60) return 'من ${diff.inMinutes} دقيقة';
    if (diff.inHours < 24) return 'من ${diff.inHours} ساعة';
    return 'من ${diff.inDays} يوم';
  }

  @override
  Widget build(BuildContext context) {
    final signedIn = context.watch<BuyerState>().signedIn;
    return Scaffold(
      backgroundColor: kBg,
      appBar: brandAppBar(title: const Text('الإشعارات')),
      body: !signedIn
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 84,
                      height: 84,
                      decoration: const BoxDecoration(color: Color(0xFFFFF0E4), shape: BoxShape.circle),
                      child: const Icon(LucideIcons.bellRing, size: 38, color: kOrange),
                    ),
                    const SizedBox(height: 18),
                    const Text('سجّل دخولك عشان توصلك الإشعارات', textAlign: TextAlign.center, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: kNavy)),
                    const SizedBox(height: 8),
                    const Text('هتعرف أول بأول حالة طلبك، ونزول أسعار منتجاتك المفضلة، ورجوع المقاسات الخلصانة.', textAlign: TextAlign.center, style: TextStyle(color: kMuted, height: 1.6)),
                    const SizedBox(height: 22),
                    FilledButton(
                      onPressed: () async {
                        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BuyerAuthScreen()));
                        if (mounted) setState(_load);
                      },
                      child: const Text('تسجيل الدخول'),
                    ),
                  ],
                ),
              ),
            )
          : FutureBuilder<List<Map<String, dynamic>>>(
              future: _future,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) return const LoadingView();
                if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: () => setState(_load));
                final items = snap.data ?? const [];
                if (items.isEmpty) {
                  return const Center(
                    child: Padding(
                      padding: EdgeInsets.all(32),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Image(image: AssetImage('assets/brand/st-notifications.webp'), width: 190),
                          SizedBox(height: 8),
                          Text('مفيش إشعارات لسه', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kNavy)),
                          SizedBox(height: 6),
                          Text('أي تحديث على طلباتك هيظهر هنا.', style: TextStyle(color: kMuted)),
                        ],
                      ),
                    ),
                  );
                }
                return RefreshIndicator(
                  onRefresh: () async {
                    setState(_load);
                    await _future;
                  },
                  child: ListView.separated(
                    padding: const EdgeInsets.all(14),
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, i) {
                      final n = items[i];
                      final unread = n['read'] != true;
                      final url = '${n['url'] ?? ''}';
                      return InkWell(
                        borderRadius: BorderRadius.circular(18),
                        onTap: url.startsWith('/') ? () => openAppLink(context, url) : null,
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: unread ? const Color(0xFFFFF8F2) : Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: unread ? const Color(0xFFF8C9A8) : kLine),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 42,
                                height: 42,
                                decoration: const BoxDecoration(color: kNavy, shape: BoxShape.circle),
                                child: Icon(_icon('${n['kind'] ?? ''}'), size: 19, color: Colors.white),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text('${n['title'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                                    if ('${n['body'] ?? ''}'.isNotEmpty)
                                      Padding(
                                        padding: const EdgeInsets.only(top: 3),
                                        child: Text('${n['body']}', style: const TextStyle(color: kMuted, height: 1.5, fontSize: 13)),
                                      ),
                                    const SizedBox(height: 6),
                                    Text(_ago(n['createdAt']), style: const TextStyle(color: Color(0xFF8A94A6), fontSize: 11.5)),
                                  ],
                                ),
                              ),
                              if (unread) const Icon(Icons.circle, size: 9, color: kOrange),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
    );
  }
}
