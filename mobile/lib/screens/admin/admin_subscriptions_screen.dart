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
    setState(() {
      _future = next;
    });
    try {
      await next;
    } catch (_) {}
  }

  void _toast(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _run(Future<void> Function() f, String done) async {
    try {
      await f();
      if (!mounted) return;
      _toast(done);
      _refresh();
    } catch (e) {
      if (mounted) _toast(errorText(e));
    }
  }

  Future<void> _settings() async {
    final all = await _future;
    if (!mounted) return;
    final fee = TextEditingController(text: '${all.monthlyFee.round()}');
    final days = TextEditingController(text: '${all.reminderDays}');
    final tpl = TextEditingController(text: all.template);
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('إعدادات الاشتراك'),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: fee, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'سعر الاشتراك الشهري (ج.م)')),
            TextField(controller: days, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'نفكّر قبل التجديد بكام يوم')),
            TextField(controller: tpl, maxLines: 4, decoration: const InputDecoration(labelText: 'رسالة التذكير', helperText: '{store} {amount} {due_date}')),
          ]),
        ),
        actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('احفظ'))],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(() => context.read<AdminRepository>().saveSubscriptionSettings(int.tryParse(fee.text.trim()) ?? 0, int.tryParse(days.text.trim()) ?? 0, tpl.text.trim()), 'اتحفظت الإعدادات');
  }

  Future<void> _actions(AdminSubscription s) async {
    final pick = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(padding: const EdgeInsets.only(bottom: 6), child: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: kNavy))),
          ListTile(leading: const Icon(Icons.payments_outlined), title: const Text('سجّل دفعة'), onTap: () => Navigator.pop(c, 'pay')),
          ListTile(leading: const Icon(Icons.card_giftcard), title: const Text('شهور هدية'), onTap: () => Navigator.pop(c, 'free')),
          ListTile(leading: const Icon(Icons.sell_outlined), title: Text(s.feeOverride == null ? 'سعر خاص للمحل ده' : 'سعر خاص: ${s.feeOverride!.round()} ج.م (تغيير)'), onTap: () => Navigator.pop(c, 'fee')),
        ]),
      ),
    );
    if (pick == null || !mounted || s.slug.isEmpty) return;
    final repo = context.read<AdminRepository>();
    if (pick == 'pay') {
      final months = TextEditingController(text: '1');
      final amount = TextEditingController();
      final note = TextEditingController();
      var method = 'cash';
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => StatefulBuilder(
          builder: (d, setD) => AlertDialog(
            title: Text('دفعة من ${s.name}'),
            content: SingleChildScrollView(
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                TextField(controller: months, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'عدد الشهور')),
                TextField(controller: amount, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: 'المبلغ (فاضي = ${s.fee.round()} × الشهور)')),
                const SizedBox(height: 10),
                Wrap(spacing: 6, children: [for (final m in const [('cash', 'كاش'), ('bank_transfer', 'تحويل بنكي'), ('wallet', 'محفظة'), ('instapay', 'إنستاباي'), ('other', 'تاني')]) ChoiceChip(label: Text(m.$2), selected: method == m.$1, onSelected: (_) => setD(() => method = m.$1))]),
                TextField(controller: note, decoration: const InputDecoration(labelText: 'ملاحظة (اختياري)')),
              ]),
            ),
            actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('سجّل'))],
          ),
        ),
      );
      if (ok != true || !mounted) return;
      await _run(() => repo.recordSubscriptionPayment(s.slug, (int.tryParse(months.text.trim()) ?? 1).clamp(1, 24).toInt(), method, amount: int.tryParse(amount.text.trim()), note: note.text.trim()), 'اتسجّلت الدفعة');
    } else if (pick == 'free') {
      final months = TextEditingController(text: '1');
      final note = TextEditingController();
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: Text('شهور هدية لـ ${s.name}'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: months, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'عدد الشهور (1 لـ 24)')),
            TextField(controller: note, decoration: const InputDecoration(labelText: 'السبب (اختياري)')),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('اديه'))],
        ),
      );
      if (ok != true || !mounted) return;
      await _run(() => repo.giveFreeMonths(s.slug, (int.tryParse(months.text.trim()) ?? 1).clamp(1, 24).toInt(), note.text.trim()), 'اتضافت الشهور');
    } else {
      final fee = TextEditingController(text: s.feeOverride == null ? '' : '${s.feeOverride!.round()}');
      final ok = await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(
          title: Text('سعر ${s.name}'),
          content: TextField(controller: fee, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'السعر الشهري (فاضي = سعر المنصة)')),
          actions: [TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('إلغاء')), FilledButton(onPressed: () => Navigator.pop(d, true), child: const Text('احفظ'))],
        ),
      );
      if (ok != true || !mounted) return;
      await _run(() => repo.setSubscriptionFee(s.slug, int.tryParse(fee.text.trim())), 'اتحفظ السعر');
    }
  }

  String _message(AdminSubscriptions all, AdminSubscription s) {
    final base = all.template.isNotEmpty ? all.template : 'أهلاً {store}، اشتراك Twist مستحق بمبلغ {amount} ج.م. موعد التجديد {due_date}.';
    return base.replaceAll('{store}', s.name).replaceAll('{amount}', s.fee.round().toString()).replaceAll('{due_date}', s.dueDate ?? '');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: navyAppBar(title: 'اشتراكات المحلات', actions: [IconButton(tooltip: 'إعدادات الاشتراك', onPressed: _settings, icon: const Icon(Icons.tune))]),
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
                return InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => _actions(s),
                  child: Container(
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
                        FilledButton.tonalIcon(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), 
                          onPressed: () => openAppLink(context, 'https://wa.me/${_wa(s.phone!)}?text=${Uri.encodeComponent(_message(all, s))}', external: true),
                          icon: const Icon(Icons.chat_outlined, size: 18, color: Color(0xFF1FA855)),
                          label: const Text('فكّره'),
                        ),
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
            return ErrorView(message: errorText(snap.error), onRetry: () => setState(() {
              _future = context.read<AdminRepository>().couriers();
            }));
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
