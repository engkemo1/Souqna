import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../models/admin_extra.dart';
import '../../widgets/app_chrome.dart';
import '../../theme.dart';
import '../../util/app_links.dart';
import '../../util/format.dart';
import '../../widgets/app_states.dart';
import '../../widgets/empty_state.dart';

Color _color(String status) {
  switch (status) {
    case 'paid':
    case 'free':
      return kOk;
    case 'overdue':
      return kSale;
    case 'due':
      return kOrangeInk;
    default:
      return kMuted;
  }
}

String _wa(String phone) {
  final d = phone.replaceAll(RegExp(r'\D'), '');
  if (d.startsWith('20')) return d;
  if (d.startsWith('0')) return '2$d';
  return d;
}

/// Shops' monthly subscriptions: who is paid, due or late, and a one-tap WhatsApp reminder.
class AdminSubscriptionsScreen extends StatefulWidget {
  const AdminSubscriptionsScreen({super.key});

  @override
  State<AdminSubscriptionsScreen> createState() => _AdminSubscriptionsScreenState();
}

class _AdminSubscriptionsScreenState extends State<AdminSubscriptionsScreen> {
  String _term = '';
  late Future<AdminSubscriptions> _future = context.read<AdminRepository>().subscriptions();

  Future<void> _refresh() async {
    final next = context.read<AdminRepository>().subscriptions();
    setState(() => _future = next);
    try {
      await next;
    } catch (_) {}
  }

  String _message(AdminSubscriptions all, AdminSubscription s) {
    final base = all.template.isNotEmpty ? all.template : 'أهلاً {store}، اشتراك Twist مستحق بمبلغ {amount} ج.م. موعد التجديد {due_date}.';
    return base.replaceAll('{store}', s.name).replaceAll('{amount}', s.fee.round().toString()).replaceAll('{due_date}', s.dueDate ?? '');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'اشتراكات المحلات'),
      body: FutureBuilder<AdminSubscriptions>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) return ErrorView(message: errorText(snap.error), onRetry: _refresh);
          final all = snap.requireData;
          if (all.items.isEmpty) return const EmptyState(icon: Icons.payments_outlined, title: 'مفيش محلات');
          final order = {'overdue': 0, 'due': 1, 'unregistered': 2, 'paid': 3, 'free': 4};
          final items = [...all.items.where((x) => _term.isEmpty || '${x.name} ${x.phone ?? ''}'.toLowerCase().contains(_term))]..sort((a, b) => (order[a.status] ?? 9).compareTo(order[b.status] ?? 9));
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(12),
              itemCount: items.length + 1,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                if (i == 0) {
                  return TextField(
                    decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'دوّر باسم المحل أو رقمه', isDense: true),
                    onChanged: (v) => setState(() => _term = v.trim().toLowerCase()),
                  );
                }
                i -= 1;
                final s = items[i];
                final late = s.status == 'overdue' || s.status == 'due';
                return Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: late ? _color(s.status) : kLine)),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                            const SizedBox(height: 2),
                            Text(s.label, style: TextStyle(color: _color(s.status), fontWeight: FontWeight.w700, fontSize: 12.5)),
                            Text(
                              [
                                'الاشتراك ${formatEgp(s.fee)}',
                                if (s.coveredThrough != null) 'مغطّى لحد ${s.coveredThrough}',
                                if (s.dueDate != null && late) 'استحقاق ${s.dueDate}',
                              ].join(' · '),
                              style: const TextStyle(color: kMuted, fontSize: 12),
                            ),
                          ],
                        ),
                      ),
                      if (late && (s.phone ?? '').isNotEmpty)
                        FilledButton.tonalIcon(
                          onPressed: () => openAppLink(context, 'https://wa.me/${_wa(s.phone!)}?text=${Uri.encodeComponent(_message(all, s))}', external: true),
                          icon: const Icon(Icons.chat_outlined, size: 18, color: Color(0xFF1FA855)),
                          label: const Text('فكّره'),
                        ),
                    ],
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

/// Delivery couriers and their phone numbers.
class AdminCouriersScreen extends StatefulWidget {
  const AdminCouriersScreen({super.key});

  @override
  State<AdminCouriersScreen> createState() => _AdminCouriersScreenState();
}

class _AdminCouriersScreenState extends State<AdminCouriersScreen> {
  late Future<List<AdminCourier>> _future = context.read<AdminRepository>().couriers();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'المناديب'),
      body: FutureBuilder<List<AdminCourier>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const LoadingView();
          if (snap.hasError) {
            return ErrorView(message: errorText(snap.error), onRetry: () => setState(() => _future = context.read<AdminRepository>().couriers()));
          }
          final items = snap.requireData;
          if (items.isEmpty) return const EmptyState(icon: Icons.two_wheeler_outlined, title: 'مفيش مناديب', body: 'ضيف المناديب من لوحة الأدمن على الموقع.');
          return ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, i) {
              final c = items[i];
              return Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: kLine)),
                child: Row(
                  children: [
                    CircleAvatar(backgroundColor: c.active ? kNavy : kMuted, child: const Icon(Icons.two_wheeler_outlined, color: Colors.white)),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(c.name, style: const TextStyle(fontWeight: FontWeight.w800, color: kNavy)),
                          Text('${c.phone}${c.active ? '' : ' · موقوف'}', textDirection: TextDirection.ltr, style: const TextStyle(color: kMuted, fontSize: 12.5)),
                        ],
                      ),
                    ),
                    IconButton(onPressed: () => openAppLink(context, 'tel:${c.phone}', external: true), icon: const Icon(Icons.phone_outlined, color: kNavy)),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }
}
